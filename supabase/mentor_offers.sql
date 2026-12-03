-- 제안서: 고객 탭에서 편집하는 일정·프로그램 제안 + 멘토 프로필 탭.
-- 문서는 /mentoring/offer/<token> 주소로 열린다 (토큰을 아는 사람만)
begin;

create table if not exists public.mentor_offers (
  id uuid primary key,
  mentor text not null,
  title text not null default '' check (char_length(title) <= 120),
  data jsonb not null default '{}',
  profiles text[] not null default '{}',
  token text not null unique check (char_length(token) between 16 and 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mentor_offers_mentor_idx on public.mentor_offers (mentor, updated_at desc);

alter table public.mentor_offers enable row level security;
revoke all on table public.mentor_offers from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_offers to service_role;

commit;
