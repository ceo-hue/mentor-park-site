-- 고객 관리: 거래처(기관 담당자)와 멘토링 받은 기업.
-- 자동으로 모인 사람에 멘토가 적은 만난 곳·주요 특징·기록(날짜별)을 저장한다
begin;

create table if not exists public.mentor_contacts (
  id uuid primary key,
  mentor text not null,
  kind text not null check (kind in ('org', 'company', 'pre')),
  email text not null check (char_length(email) between 3 and 120),
  org text not null default '' check (char_length(org) <= 120),
  person text not null default '' check (char_length(person) <= 60),
  title text not null default '' check (char_length(title) <= 30),
  phone text not null default '' check (char_length(phone) <= 30),
  item text not null default '' check (char_length(item) <= 120),
  tags text[] not null default '{}',
  met text not null default '' check (char_length(met) <= 200),
  traits text not null default '' check (char_length(traits) <= 2000),
  relation text not null default '' check (char_length(relation) <= 100),
  logs jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (mentor, email)
);

alter table public.mentor_contacts enable row level security;
revoke all on table public.mentor_contacts from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_contacts to service_role;

commit;
