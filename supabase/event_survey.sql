-- 행사 설문 (사이트에서 직접 받는 답). 행사 · 브라우저(익명 번호)마다 한 줄, 다시 보내면 고친다.
-- 이름 · 연락처는 묻지 않는다. 서버(service_role)만 읽고 쓴다. 여러 번 실행해도 된다.
begin;

create table if not exists public.event_survey_responses (
  event text not null check (char_length(event) <= 120),
  visitor text not null check (char_length(visitor) <= 40),
  answers jsonb not null default '{}'::jsonb check (pg_column_size(answers) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event, visitor)
);

create index if not exists event_survey_responses_updated_idx on public.event_survey_responses (updated_at desc);

alter table public.event_survey_responses enable row level security;
revoke all on table public.event_survey_responses from public, anon, authenticated;
grant select, insert, update, delete on table public.event_survey_responses to service_role;

commit;

notify pgrst, 'reload schema';
