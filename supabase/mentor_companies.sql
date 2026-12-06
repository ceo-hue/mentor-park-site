-- 기업 화면(/mentoring/company): 멘토링에 참여한 기업이 직접 적는 기업 정보 (이메일당 한 줄)
-- 로그인 링크 발송 간격은 PMF 네트워크와 같은 표(mentor_pmf_links)에 'company:' 를 붙여 기록한다
begin;

create table if not exists public.mentor_companies (
  email text primary key check (char_length(email) <= 120),
  company text not null default '' check (char_length(company) <= 80),
  person text not null default '' check (char_length(person) <= 40),
  title text not null default '' check (char_length(title) <= 40),
  phone text not null default '' check (char_length(phone) <= 30),
  item text not null default '' check (char_length(item) <= 200),
  target text not null default '' check (char_length(target) <= 200),
  website text not null default '' check (char_length(website) <= 200),
  intro text not null default '' check (char_length(intro) <= 1000),
  updated_at timestamptz not null default now()
);

alter table public.mentor_companies enable row level security;
revoke all on table public.mentor_companies from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_companies to service_role;

commit;

notify pgrst, 'reload schema';
