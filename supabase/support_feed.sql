-- 정부지원사업 자동 갱신: 매일 기업마당·K-Startup에서 받아 온 공고 묶음 (한 줄)
-- 사이트는 기본 목록(public/support/programs.json) 뒤에 이 묶음을 더해 보여 준다.
begin;

create table if not exists public.support_feed (
  id text primary key check (id = 'current'),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.support_feed enable row level security;
revoke all on table public.support_feed from public, anon, authenticated;
grant select, insert, update, delete on table public.support_feed to service_role;

commit;

notify pgrst, 'reload schema';
