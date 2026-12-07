-- 개인 일정: 멘토링 밖의 강의·중요한 일정을 일정 탭 달력 '개인 일정' 시트에 적어 둔다
-- 멘토만 본다 (고객 예약 화면에는 보이지 않는다)
begin;

create table if not exists public.mentor_personal_events (
  id uuid primary key,
  mentor text not null,
  date date not null,
  -- HH:MM, 비우면 하루 종일
  start_time text not null default '' check (start_time = '' or start_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  end_time text not null default '' check (end_time = '' or end_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  kind text not null default 'other' check (kind in ('lecture', 'important', 'other')),
  title text not null check (char_length(title) between 1 and 80),
  place text not null default '' check (char_length(place) <= 120),
  memo text not null default '' check (char_length(memo) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mentor_personal_events_mentor_idx on public.mentor_personal_events (mentor, date);

alter table public.mentor_personal_events enable row level security;
revoke all on table public.mentor_personal_events from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_personal_events to service_role;

commit;

notify pgrst, 'reload schema';
