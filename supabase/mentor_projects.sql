-- 멘토링 프로젝트: 프로젝트마다 시트(비밀번호)와 팀당 회차를 두고, 멘토가 완료한다
create table if not exists public.mentor_projects (
  id text primary key,
  mentor text not null,
  name text not null,
  sessions integer not null check (sessions between 1 and 20),
  color integer not null default 0,
  status text not null default 'active' check (status in ('active', 'completed')),
  password_hash text not null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists mentor_projects_mentor_idx on public.mentor_projects (mentor, created_at);
alter table public.mentor_projects enable row level security;

-- 열린 시간이 어느 시트 것인지 (null = 기본 멘토링 일정)
alter table public.availability add column if not exists project text;

-- 예약의 프로젝트와 회차, 회차 진행 완료 체크
alter table public.bookings
  add column if not exists project text,
  add column if not exists session_no integer,
  add column if not exists session_done boolean not null default false;

-- 역제안도 프로젝트 시트에서 올 수 있다
alter table public.mentor_proposals add column if not exists project text;
