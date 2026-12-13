-- 사이트 관리에서 정한 멘토 로그인 비밀번호. 원래 글자는 없고 scrypt로 바꾼 값만 둔다.
-- 여기 값이 있으면 Vercel 설정(MENTOR_LOGIN_PASSWORD_…)보다 먼저 쓴다. 서버(service_role)만 읽고 쓴다. 여러 번 실행해도 된다.
begin;

create table if not exists public.mentor_passwords (
  mentor text primary key check (char_length(mentor) <= 80),
  hash text not null check (char_length(hash) <= 200),
  updated_at timestamptz not null default now()
);

alter table public.mentor_passwords enable row level security;
revoke all on table public.mentor_passwords from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_passwords to service_role;

commit;

notify pgrst, 'reload schema';
