create table if not exists public.chart_profiles (
  owner uuid primary key references auth.users(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 2 and 24),
  nickname_changed boolean not null default false,
  avatar text check (avatar is null or (length(avatar) <= 90000 and avatar ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$'))
);

alter table public.chart_profiles enable row level security;
revoke all on public.chart_profiles from anon, authenticated;
grant select on public.chart_profiles to authenticated;
create policy chart_profile_read_self on public.chart_profiles for select to authenticated using (owner = auth.uid());

create or replace function public.init_chart_profile_on_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  nick text := btrim(new.raw_user_meta_data ->> 'chart_nickname');
begin
  if char_length(nick) between 2 and 24 and nick !~ '[[:cntrl:]]' then
    insert into public.chart_profiles (owner, nickname) values (new.id, nick) on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function public.init_chart_profile_on_signup() from public, anon, authenticated;

create trigger init_chart_profile_on_signup after insert on auth.users
for each row execute function public.init_chart_profile_on_signup();

create or replace function public.save_chart_profile(p_nickname text, p_avatar text)
returns public.chart_profiles language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  nick text := btrim(p_nickname);
  saved public.chart_profiles;
begin
  if uid is null then raise exception 'Oturum açın'; end if;
  if nick is null or char_length(nick) not between 2 and 24 or nick ~ '[[:cntrl:]]' then
    raise exception 'Takma ad 2–24 karakter olmalı';
  end if;
  insert into public.chart_profiles as profile (owner, nickname, avatar) values (uid, nick, p_avatar)
  on conflict (owner) do update set nickname = excluded.nickname, avatar = excluded.avatar,
    nickname_changed = profile.nickname_changed or profile.nickname <> excluded.nickname
  where not profile.nickname_changed or profile.nickname = excluded.nickname
  returning * into saved;
  if not found then raise exception 'Takma ad değiştirme hakkı kullanılmış'; end if;
  return saved;
end;
$$;

revoke all on function public.save_chart_profile(text, text) from public, anon;
grant execute on function public.save_chart_profile(text, text) to authenticated;
