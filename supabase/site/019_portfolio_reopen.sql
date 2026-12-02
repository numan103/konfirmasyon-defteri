-- Admin-only reversal of exactly one sale. No client-supplied portfolio document.
-- Does not change any portfolio data when installed.
begin;
do $migration$
declare definition text;
begin
  select pg_get_functiondef('public.portfolio_guard_version()'::regprocedure) into definition;
  if position('and action_name <> ''reopen_position''' in definition) = 0 then
    if position('if not ((new.data->''sells'') @> (old.data->''sells'')) then' in definition) = 0 then
      raise exception 'portfolio guard changed: review migration before applying';
    end if;
    definition := replace(definition,
      'if not ((new.data->''sells'') @> (old.data->''sells'')) then',
      'if not ((new.data->''sells'') @> (old.data->''sells'')) and action_name <> ''reopen_position'' then');
    execute definition;
  end if;
end;
$migration$;

create or replace function public.portfolio_reopen(p_revision timestamptz, p_sale_id text, p_actor uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  current_row public.edu_shared%rowtype;
  sale jsonb; restored jsonb; existing jsonb; next_data jsonb; remaining jsonb;
  quantity numeric; entry_cost numeric; exit_price numeric; profit numeric; delta numeric;
  lev numeric; direction text; position_id text; cash numeric; next_revision timestamptz; version_id bigint;
begin
  if p_sale_id is null or p_sale_id !~ '^[a-zA-Z0-9_-]{1,120}$' or p_actor is null then
    raise exception using errcode='23514', message='portfolio_invalid_sale';
  end if;
  select * into current_row from public.edu_shared where id='alfa_portfoy_public' for update;
  if not found then raise exception 'portfolio_missing'; end if;
  if p_revision is null or current_row.updated_at <> p_revision then
    raise exception 'portfolio_conflict';
  end if;
  if (select count(*) from jsonb_array_elements(current_row.data->'sells') s where s->>'id'=p_sale_id) <> 1 then
    raise exception using errcode='23514', message='portfolio_sale_missing';
  end if;
  select s into sale from jsonb_array_elements(current_row.data->'sells') s where s->>'id'=p_sale_id;
  quantity := (sale->>'qty')::numeric; entry_cost := (sale->>'cost')::numeric;
  exit_price := (sale->>'price')::numeric;
  profit := coalesce(nullif(sale->>'pnl',''),nullif(sale->>'profit',''))::numeric;
  if quantity is null or entry_cost is null or exit_price is null or profit is null
    or quantity <= 0 or entry_cost <= 0 or exit_price <= 0
    or quantity::text in ('NaN','Infinity','-Infinity') or entry_cost::text in ('NaN','Infinity','-Infinity')
    or exit_price::text in ('NaN','Infinity','-Infinity') or profit::text in ('NaN','Infinity','-Infinity') then
    raise exception using errcode='23514', message='portfolio_reopen_invalid_sale';
  end if;
  direction := coalesce(sale->>'side',sale->'positionSnapshot'->>'side');
  delta := quantity * (exit_price-entry_cost);
  if direction is null then
    -- Legacy sales omitted side. Only infer when the recorded P/L unambiguously matches.
    if abs(delta) <= 0.005 then
      raise exception using errcode='23514', message='portfolio_reopen_side_ambiguous';
    elsif abs(profit-delta) <= 0.005 then direction := 'LONG';
    elsif abs(profit+delta) <= 0.005 then direction := 'SHORT';
    end if;
  end if;
  if direction is null or direction not in ('LONG','SHORT')
    or abs(profit-(case when direction='SHORT' then -delta else delta end)) > 0.005 then
    raise exception using errcode='23514', message='portfolio_reopen_side_ambiguous';
  end if;
  lev := coalesce(sale->>'leverage',sale->'positionSnapshot'->>'leverage','1')::numeric;
  if lev <= 0 or lev > 1000 or lev::text in ('NaN','Infinity','-Infinity') then
    raise exception using errcode='23514', message='portfolio_reopen_invalid_leverage';
  end if;
  position_id := sale->>'posId';
  if coalesce(length(position_id),0) not between 1 and 120 then
    raise exception using errcode='23514', message='portfolio_reopen_invalid_position';
  end if;
  restored := (coalesce(sale->'positionSnapshot','{}'::jsonb) - array['lim','filled']) ||
    jsonb_build_object('id',position_id,'symbol',sale->>'symbol','type',coalesce(sale->>'type','kripto'),
      'side',direction,'leverage',lev,'qty',quantity,'cost',entry_cost,'price',exit_price,
      'date',coalesce(sale->>'posDate',sale->'positionSnapshot'->>'date'));
  select p into existing from jsonb_array_elements(current_row.data->'positions') p where p->>'id'=position_id;
  if found then
    if existing->>'symbol' is distinct from restored->>'symbol'
      or coalesce(existing->>'side','LONG') <> direction
      or (existing->>'cost')::numeric <> entry_cost
      or coalesce(existing->>'leverage','1')::numeric <> lev
      or (coalesce((existing->>'lim')::boolean,false) and existing->>'filled' is null) then
      raise exception using errcode='23514', message='portfolio_reopen_position_conflict';
    end if;
    restored := existing || jsonb_build_object('qty',round((existing->>'qty')::numeric + quantity,8));
  end if;
  select coalesce(jsonb_agg(p),'[]'::jsonb) into remaining
    from jsonb_array_elements(current_row.data->'positions') p where p->>'id' <> position_id;
  next_data := jsonb_set(current_row.data,'{positions}',remaining || jsonb_build_array(restored));
  select coalesce(jsonb_agg(s),'[]'::jsonb) into remaining
    from jsonb_array_elements(current_row.data->'sells') s where s->>'id' is distinct from p_sale_id;
  next_data := jsonb_set(next_data,'{sells}',remaining);
  select (next_data->>'startBalance')::numeric
    - coalesce((select sum(case when coalesce(p->>'leverage','1')::numeric > 1
        then round((p->>'qty')::numeric*(p->>'cost')::numeric/(p->>'leverage')::numeric,2)
        else (p->>'qty')::numeric*(p->>'cost')::numeric end)
      from jsonb_array_elements(next_data->'positions') p
      where not (coalesce((p->>'lim')::boolean,false) and p->>'filled' is null)),0)
    + coalesce((select sum(coalesce(nullif(s->>'pnl',''),nullif(s->>'profit',''),'0')::numeric)
      from jsonb_array_elements(next_data->'sells') s),0) into cash;
  next_data := next_data || jsonb_build_object('cash',round(cash,2),'lastUpdate',clock_timestamp());
  perform set_config('alfa.portfolio_action','reopen_position',true);
  perform set_config('alfa.portfolio_actor',p_actor::text,true);
  update public.edu_shared set data=next_data where id='alfa_portfoy_public' returning updated_at into next_revision;
  select id into version_id from public.portfolio_versions where revision=next_revision;
  return jsonb_build_object('revision',next_revision,'versionId',version_id,'backedUp',true,'cash',round(cash,2));
end;
$$;
revoke all on function public.portfolio_reopen(timestamptz,text,uuid) from public,anon,authenticated;
grant execute on function public.portfolio_reopen(timestamptz,text,uuid) to service_role;
notify pgrst, 'reload schema';
commit;
