begin;

create table if not exists public.mentor_login_attempts (
  mentor text primary key,
  window_started_at timestamptz not null,
  failures smallint not null check (failures between 0 and 5)
);

alter table public.mentor_login_attempts enable row level security;
revoke all on table public.mentor_login_attempts from public, anon, authenticated;
grant select, insert, update on table public.mentor_login_attempts to service_role;

create or replace function public.allow_mentor_login_attempt(p_mentor text, p_valid boolean)
returns boolean
language sql
set search_path = ''
as $$
  with allowed as (
    insert into public.mentor_login_attempts as existing (mentor, window_started_at, failures)
    values (p_mentor, now(), case when p_valid then 0 else 1 end)
    on conflict (mentor) do update
      set window_started_at = case
            when p_valid or existing.window_started_at <= excluded.window_started_at - interval '15 minutes'
              then excluded.window_started_at
            else existing.window_started_at
          end,
          failures = case
            when p_valid then 0
            when existing.window_started_at <= excluded.window_started_at - interval '15 minutes' then 1
            else existing.failures + 1
          end
      where existing.failures < 5 or existing.window_started_at <= excluded.window_started_at - interval '15 minutes'
    returning 1
  )
  select exists (select 1 from allowed);
$$;

revoke all on function public.allow_mentor_login_attempt(text, boolean) from public, anon, authenticated;
grant execute on function public.allow_mentor_login_attempt(text, boolean) to service_role;

commit;
