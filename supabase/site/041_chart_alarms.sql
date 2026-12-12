begin;

create table public.chart_alarms (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 100),
  config jsonb not null check (jsonb_typeof(config) = 'object' and octet_length(config::text) <= 4096),
  market text generated always as (config->>'symbol') stored not null,
  revision integer not null default 1,
  enabled boolean not null default true,
  deleted boolean not null default false,
  count integer not null default 0,
  last_at timestamptz,
  last_price double precision,
  starts_at timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);
create index chart_alarms_active on public.chart_alarms (market) where enabled and not deleted;
create table public.chart_alarm_markets (
  market text primary key, checked_at timestamptz not null, quote_at timestamptz, price double precision
);
create table public.chart_alarm_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device uuid not null, subscription jsonb not null,
  endpoint text generated always as (subscription->>'endpoint') stored unique not null,
  visible_at timestamptz, updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, device)
);
create table public.chart_alarm_events (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  market text not null, title text not null, message text not null, sound text not null,
  volume double precision not null, created_at timestamptz not null default clock_timestamp()
);
create index chart_alarm_events_owner_time on public.chart_alarm_events (user_id, created_at);
create table public.chart_alarm_delivery (
  event_id uuid not null references public.chart_alarm_events(id) on delete cascade,
  user_id uuid not null, device uuid not null, due_at timestamptz not null,
  attempt integer not null default 0, state text not null default 'pending',
  primary key (event_id, device)
);
create index chart_alarm_delivery_due on public.chart_alarm_delivery (due_at) where state in ('pending', 'claimed');

alter table public.chart_alarms enable row level security;
alter table public.chart_alarm_markets enable row level security;
alter table public.chart_alarm_devices enable row level security;
alter table public.chart_alarm_events enable row level security;
alter table public.chart_alarm_delivery enable row level security;
revoke all on public.chart_alarms, public.chart_alarm_markets, public.chart_alarm_devices,
  public.chart_alarm_events, public.chart_alarm_delivery from public, anon, authenticated;
grant select on public.chart_alarms, public.chart_alarm_events to authenticated;
create policy chart_alarms_owner on public.chart_alarms for select to authenticated using (user_id = auth.uid());
create policy chart_alarm_events_owner on public.chart_alarm_events for select to authenticated using (user_id = auth.uid());

create function public.chart_alarm_change(p_changes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := auth.uid(); item jsonb; cfg jsonb; action text; alarm_id text;
  expected integer;
begin
  if owner is null or jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) > 100 then
    raise exception 'invalid alarm request';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner::text, 41));
  for item in select value from jsonb_array_elements(p_changes) loop
    action := item->>'action'; cfg := item->'config'; alarm_id := item->>'id'; expected := (item->>'revision')::integer;
    if action in ('delete', 'pause', 'resume') then
      update public.chart_alarms set deleted = action = 'delete', enabled = action = 'resume',
        count = case when action = 'resume' and ((config->>'repeat' = 'once' and count > 0) or
          (config->>'repeat' = 'three' and count >= 3)) then 0 else count end,
        starts_at = case when action = 'resume' then clock_timestamp() else starts_at end,
        last_at = case when action = 'resume' then null else last_at end,
        revision = revision + 1
      where user_id = owner and id = alarm_id and revision = expected and not deleted;
      if not found then raise sqlstate '40001' using message = 'alarm revision conflict'; end if;
      continue;
    end if;
    if action not in ('import', 'save') or action is null or
       not coalesce(cfg->>'symbol' ~ '^[A-Z0-9._:!/=+-]{2,48}$' and
         cfg->>'cond' in ('above','below','crossAbove','crossBelow','pctUp','pctDown') and
         cfg->>'repeat' in ('once','three','always') and
         (cfg->>'price')::numeric between 0.000000000001 and 1000000000000 and
         (cfg->>'basePrice')::numeric between 0.000000000001 and 1000000000000 and
         (cfg->>'pct')::numeric between 0.01 and 100 and
         (cfg->>'volume')::numeric between 0 and 1, false) then
      raise exception 'invalid alarm configuration';
    end if;
    -- Delivery URLs and any legacy webhook credentials stay local.
    cfg := jsonb_build_object('symbol', cfg->>'symbol', 'price', cfg->'price', 'basePrice', cfg->'basePrice',
      'pct', cfg->'pct', 'cond', cfg->>'cond', 'repeat', cfg->>'repeat', 'name', left(cfg->>'name', 80),
      'note', left(cfg->>'note', 120), 'sound', left(cfg->>'sound', 20), 'volume', cfg->'volume');
    if action = 'import' or expected is null then
      if exists (select 1 from public.chart_alarms where user_id = owner and id = alarm_id) then
        if action = 'import' then continue; end if;
        raise sqlstate '40001' using message = 'alarm revision conflict';
      end if;
      if (select count(*) from public.chart_alarms where user_id = owner and not deleted) >= 100 then
        raise exception 'alarm limit exceeded';
      end if;
      insert into public.chart_alarms(user_id,id,config,enabled,count,last_at,last_price)
      values (owner, alarm_id,cfg,coalesce((item->>'enabled')::boolean,true),
        case when action = 'import' then greatest(0,least(1000000,coalesce((item->>'count')::integer,0))) else 0 end,
        case when action = 'import' and (item->>'lastAt')::numeric > 0 then
          least(clock_timestamp(),to_timestamp((item->>'lastAt')::double precision / 1000)) end,
        case when action = 'import' then (item->>'triggerPrice')::double precision end);
    else
      update public.chart_alarms set config = cfg, revision = revision + 1, starts_at = clock_timestamp()
      where user_id = owner and id = alarm_id and revision = expected and not deleted;
      if not found then raise sqlstate '40001' using message = 'alarm revision conflict'; end if;
    end if;
  end loop;
end $$;

create function public.chart_alarm_device(p_device uuid, p_subscription jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare owner uuid := auth.uid(); addr text := p_subscription->>'endpoint';
begin
  if owner is null then raise exception 'authentication required'; end if;
  if p_subscription is null then
    delete from public.chart_alarm_devices where user_id = owner and device = p_device;
    return;
  end if;
  if not coalesce(char_length(addr) <= 2048 and addr ~
      '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[^[:space:]]+$' and
      p_subscription #>> '{keys,p256dh}' ~ '^[A-Za-z0-9_-]{87}$' and
      p_subscription #>> '{keys,auth}' ~ '^[A-Za-z0-9_-]{22}$', false) then
    raise exception 'unsupported push subscription';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner::text, 41));
  if not exists (select 1 from public.chart_alarm_devices where user_id = owner and device = p_device)
    and (select count(*) from public.chart_alarm_devices where user_id = owner) >= 8 then
    raise exception 'notification device limit exceeded';
  end if;
  delete from public.chart_alarm_devices where endpoint = addr and (user_id, device) <> (owner, p_device);
  insert into public.chart_alarm_devices(user_id,device,subscription) values (owner,p_device,p_subscription)
  on conflict(user_id,device) do update set subscription = excluded.subscription, updated_at = clock_timestamp();
end $$;

create function public.chart_alarm_snapshot(p_device uuid, p_since timestamptz, p_visible boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare owner uuid := auth.uid(); boundary timestamptz; entries jsonb := '[]';
begin
  if owner is null then raise exception 'authentication required'; end if;
  -- Serialize observation and event creation for this owner, so an event
  -- cannot commit behind a cursor already returned to the browser.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner::text, 41));
  boundary := clock_timestamp();
  if p_visible then
    update public.chart_alarm_devices set visible_at = boundary where user_id = owner and device = p_device;
  end if;
  if p_visible and p_since is not null then
    with foreground as (
      update public.chart_alarm_delivery d set state = 'foreground'
      from public.chart_alarm_events e
      where d.event_id = e.id and d.user_id = owner and d.device = p_device and d.state = 'pending'
        and e.created_at > greatest(p_since, boundary - interval '15 minutes') and e.created_at <= boundary
      returning d.event_id
    )
    select coalesce(jsonb_agg(to_jsonb(e) - 'user_id' order by e.created_at), '[]') into entries
    from public.chart_alarm_events e
    where e.user_id = owner and e.created_at > greatest(p_since, boundary - interval '15 minutes') and e.created_at <= boundary
    and (e.id in (select event_id from foreground) or not exists (
      select 1 from public.chart_alarm_delivery d where d.event_id = e.id and d.device = p_device
    ));
  end if;
  return jsonb_build_object('at',boundary,'events',entries,'alarms',coalesce(
    (select jsonb_agg(to_jsonb(a) - 'user_id' - 'starts_at' - 'market' order by a.id)
       from public.chart_alarms a where a.user_id = owner and not a.deleted), '[]'));
end $$;

create function public.chart_alarm_markets_due(p_limit integer) returns setof text
language sql security definer set search_path = '' as $$
  insert into public.chart_alarm_markets(market,checked_at)
  select active.market, statement_timestamp() from (
    select distinct a.market from public.chart_alarms a where a.enabled and not a.deleted
      and (a.config->>'repeat' = 'always' or a.count < case when a.config->>'repeat' = 'three' then 3 else 1 end)
  ) active left join public.chart_alarm_markets m on m.market = active.market
  where m.checked_at is null or m.checked_at < statement_timestamp() - interval '50 seconds'
  order by m.checked_at nulls first, active.market limit greatest(1,least(8,p_limit))
  on conflict(market) do update set checked_at = excluded.checked_at
    where chart_alarm_markets.checked_at < statement_timestamp() - interval '50 seconds'
  returning market;
$$;

create function public.chart_alarm_prices(p_quotes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  q jsonb; sample_at timestamptz; sample_price double precision; old public.chart_alarm_markets;
  a public.chart_alarms; owner uuid; cfg jsonb; level double precision; fired boolean; event uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(410041);
  for q in select value from jsonb_array_elements(p_quotes) order by value->>'market' loop
    sample_at := to_timestamp((q->>'at')::double precision / 1000);
    sample_price := (q->>'price')::double precision;
    if sample_at > clock_timestamp() + interval '1 minute' or sample_price <= 0 then continue; end if;
    select * into old from public.chart_alarm_markets where market = q->>'market' for update;
    if not found or old.quote_at >= sample_at then continue; end if;
    update public.chart_alarm_markets set price = sample_price, quote_at = sample_at where market = old.market;
    -- Ordered, per-owner serialization also prevents deadlocks with batch edits.
    for owner in select distinct user_id from public.chart_alarms where market = old.market and enabled and not deleted order by user_id loop
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner::text, 41));
      for a in select * from public.chart_alarms
        where user_id = owner and market = old.market and enabled and not deleted for update loop
        cfg := a.config;
        if (cfg->>'repeat' = 'once' and a.count >= 1) or (cfg->>'repeat' = 'three' and a.count >= 3)
           or a.starts_at > sample_at or a.last_at > clock_timestamp() - interval '30 seconds' then continue; end if;
        level := (cfg->>'price')::double precision;
        if cfg->>'cond' in ('pctUp','pctDown') then
          level := (cfg->>'basePrice')::double precision * (1 + (cfg->>'pct')::double precision / 100 *
            case when cfg->>'cond' = 'pctUp' then 1 else -1 end);
        end if;
        fired := case cfg->>'cond'
          when 'crossAbove' then old.quote_at >= a.starts_at and old.price < level and sample_price >= level
          when 'crossBelow' then old.quote_at >= a.starts_at and old.price > level and sample_price <= level
          when 'above' then sample_price >= level when 'pctUp' then sample_price >= level
          when 'below' then sample_price <= level when 'pctDown' then sample_price <= level else false end;
        if fired is not true then continue; end if;
        update public.chart_alarms set count = count + 1, last_at = clock_timestamp(), last_price = sample_price
          where user_id = owner and id = a.id;
        insert into public.chart_alarm_events(user_id,market,title,message,sound,volume)
          values (owner,old.market,coalesce(nullif(cfg->>'name',''),'Fiyat alarmı'),
            old.market || ' · Eşik ' || round(level::numeric,8)::text || ' · Fiyat ' || round(sample_price::numeric,8)::text ||
              coalesce(' · ' || nullif(cfg->>'note',''),''),
            coalesce(cfg->>'sound','bip'),(cfg->>'volume')::double precision)
          returning id into event;
        insert into public.chart_alarm_delivery(event_id,user_id,device,due_at)
          select event,owner,device,clock_timestamp() +
            case when visible_at > clock_timestamp() - interval '25 seconds' then interval '18 seconds' else interval '0 seconds' end
          from public.chart_alarm_devices where user_id = owner;
      end loop;
    end loop;
  end loop;
end $$;

create function public.chart_alarm_push_claim(p_limit integer) returns setof jsonb
language sql security definer set search_path = '' as $$
  with due as (
    select d.event_id,d.device from public.chart_alarm_delivery d
    where d.state in ('pending','claimed') and d.attempt < 3 and d.due_at <= clock_timestamp()
      and exists (select 1 from public.chart_alarm_devices s where (s.user_id,s.device) = (d.user_id,d.device))
    order by d.due_at limit greatest(1,least(8,p_limit)) for update skip locked
  ), claimed as (
    update public.chart_alarm_delivery d set state = 'claimed', attempt = attempt + 1, due_at = clock_timestamp() + interval '3 minutes'
    from due where (d.event_id,d.device) = (due.event_id,due.device)
    returning d.*
  )
  select jsonb_build_object('event',to_jsonb(e) - 'sound' - 'volume','device',c.device,
    'attempt',c.attempt,'subscription',s.subscription)
  from claimed c join public.chart_alarm_events e on e.id = c.event_id
    join public.chart_alarm_devices s on (s.user_id,s.device) = (c.user_id,c.device);
$$;

create function public.chart_alarm_push_finish(p_event uuid, p_device uuid, p_attempt integer, p_status integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_status in (404,410) then
    delete from public.chart_alarm_devices s using public.chart_alarm_delivery d
    where d.event_id = p_event and d.device = p_device and d.attempt = p_attempt
      and (s.user_id,s.device) = (d.user_id,d.device) and s.updated_at < d.due_at - interval '3 minutes';
  end if;
  update public.chart_alarm_delivery set state = case when p_status between 200 and 299 then 'sent'
    when p_attempt >= 3 or p_status in (400,401,403,404,410,413) then 'failed' else 'claimed' end
    where event_id = p_event and device = p_device and attempt = p_attempt and state = 'claimed';
end $$;

create function public.chart_alarm_prune() returns void
language sql security definer set search_path = '' as $$
  delete from public.chart_alarm_events where created_at < clock_timestamp() - interval '7 days';
$$;

revoke execute on function public.chart_alarm_change(jsonb),public.chart_alarm_device(uuid,jsonb),
  public.chart_alarm_snapshot(uuid,timestamptz,boolean),public.chart_alarm_markets_due(integer),
  public.chart_alarm_prices(jsonb),public.chart_alarm_push_claim(integer),
  public.chart_alarm_push_finish(uuid,uuid,integer,integer),public.chart_alarm_prune() from public, anon, authenticated;
grant execute on function public.chart_alarm_change(jsonb),public.chart_alarm_device(uuid,jsonb),
  public.chart_alarm_snapshot(uuid,timestamptz,boolean) to authenticated;
grant execute on function public.chart_alarm_markets_due(integer),public.chart_alarm_prices(jsonb),
  public.chart_alarm_push_claim(integer),public.chart_alarm_push_finish(uuid,uuid,integer,integer),
  public.chart_alarm_prune() to service_role;
notify pgrst,'reload schema';
commit;
