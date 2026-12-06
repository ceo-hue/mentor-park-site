-- 그룹 멘토링: 프로젝트마다 그룹(그룹 A·B…)과 정원을 두고, 참가자가 그룹을 골라 신청한다.
-- 그룹마다 프로젝트 멘토진에서 담당 멘토를 배정한다. 1:1 회차 예약과 함께 쓸 수 있다.
alter table public.mentor_projects
  -- 1:1 회차 예약도 받는지 (false면 그룹 멘토링만)
  add column if not exists one_on_one boolean not null default true,
  -- 그룹 방식: session = 그룹마다 날짜·시간이 있는 한 번의 모임, team = 프로젝트 내내 같은 팀. null이면 그룹 없음
  add column if not exists group_mode text check (group_mode in ('session', 'team')),
  -- [{ id, name, capacity, mentors: [멘토진 id], date?, start?, end?, mode?, place?, note? }]
  add column if not exists groups jsonb,
  -- 한 사람이 신청할 수 있는 그룹 수
  add column if not exists group_pick integer not null default 1 check (group_pick between 1 and 20),
  -- 프로젝트 멘토진 [{ id, name, org?, email?, phone? }]
  add column if not exists crew jsonb;

-- 그룹 신청 (정원까지 바로 확정)
create table if not exists public.mentor_group_signups (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  mentor text not null,
  project text not null references public.mentor_projects (id) on delete cascade,
  group_id text not null,
  name text not null,
  email text not null,
  phone text not null default '',
  company text not null default '',
  item text not null default '',
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  mail_log jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz
);
create index if not exists mentor_group_signups_project_idx on public.mentor_group_signups (mentor, project, group_id);
-- 같은 사람(이메일)은 한 그룹에 한 번만
create unique index if not exists mentor_group_signups_once on public.mentor_group_signups (project, group_id, lower(email)) where status = 'confirmed';
alter table public.mentor_group_signups enable row level security;
revoke all on table public.mentor_group_signups from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_group_signups to service_role;

-- 정원·1인당 그룹 수 확인: 프로젝트 행을 잠가 동시에 신청해도 정원을 넘지 않는다
create or replace function public.mentor_group_signup_check() returns trigger
language plpgsql as $$
declare
  p public.mentor_projects%rowtype;
  cap integer;
  taken integer;
  mine integer;
begin
  if new.status <> 'confirmed' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'confirmed' and old.group_id = new.group_id then
    return new;
  end if;
  select * into p from public.mentor_projects where id = new.project for update;
  if not found then
    raise exception 'mentoring_group_missing';
  end if;
  select (g ->> 'capacity')::integer into cap
    from jsonb_array_elements(coalesce(p.groups, '[]'::jsonb)) g
    where g ->> 'id' = new.group_id;
  if cap is null then
    raise exception 'mentoring_group_missing';
  end if;
  if exists (
    select 1 from public.mentor_group_signups
    where project = new.project and group_id = new.group_id and lower(email) = lower(new.email) and status = 'confirmed' and id <> new.id
  ) then
    raise exception 'mentoring_group_dup';
  end if;
  select count(*) into taken from public.mentor_group_signups
    where project = new.project and group_id = new.group_id and status = 'confirmed' and id <> new.id;
  if taken >= cap then
    raise exception 'mentoring_group_full';
  end if;
  select count(*) into mine from public.mentor_group_signups
    where project = new.project and lower(email) = lower(new.email) and status = 'confirmed' and id <> new.id;
  if mine >= p.group_pick then
    raise exception 'mentoring_group_limit';
  end if;
  return new;
end;
$$;

drop trigger if exists mentor_group_signup_check on public.mentor_group_signups;
create trigger mentor_group_signup_check
  before insert or update of status, group_id on public.mentor_group_signups
  for each row execute function public.mentor_group_signup_check();

-- API(PostgREST)가 새 열과 표를 바로 알아보게 한다
notify pgrst, 'reload schema';
