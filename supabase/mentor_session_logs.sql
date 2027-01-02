-- 멘토링 일지: 회차마다 다룬 내용과 다음 할 일. 저장하면 그 참가자의 MY에 쌓인다.
-- 멘토만 보는 메모(mentor_participant_notes)와는 표부터 따로 둔다. 여러 번 실행해도 안전
begin;

create table if not exists public.mentor_session_logs (
  project text not null references public.mentor_projects(id) on delete cascade,
  participant_key text not null check (participant_key ~ '^[a-f0-9]{64}$'),
  -- 회차 번호. 0은 회차 없이 진행한 그룹 멘토링 전체
  session_no integer not null check (session_no between 0 and 20),
  covered text not null default '' check (char_length(covered) <= 3000),
  next_step text not null default '' check (char_length(next_step) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (project, participant_key, session_no)
);

alter table public.mentor_session_logs enable row level security;
revoke all on public.mentor_session_logs from public, anon, authenticated;
grant select, insert, update, delete on public.mentor_session_logs to service_role;

commit;
