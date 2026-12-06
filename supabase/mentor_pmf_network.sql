-- PMF 인터뷰 네트워크: 참여에 동의한 멘토·멘티끼리 서로의 경력을 보고 인터뷰를 요청한다.
-- 연락처(이메일·휴대폰)는 요청을 수락한 두 사람에게만 보인다. 멘토가 관리하지 않는 부가 기능.

create table if not exists public.mentor_pmf_members (
  id uuid primary key,
  email text not null unique check (char_length(email) between 3 and 120),
  kind text not null check (kind in ('mentor', 'mentee')),
  name text not null check (char_length(name) between 1 and 40),
  company text not null default '' check (char_length(company) <= 80),
  title text not null default '' check (char_length(title) <= 30),
  item text not null default '' check (char_length(item) <= 120),
  target text not null default '' check (char_length(target) <= 200),
  career text not null default '' check (char_length(career) <= 3000),
  ask text not null default '' check (char_length(ask) <= 600),
  offer text not null default '' check (char_length(offer) <= 600),
  formats text[] not null default '{}',
  phone text not null default '' check (char_length(phone) <= 30),
  status text not null default 'active' check (status in ('active', 'paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.mentor_pmf_requests (
  id uuid primary key,
  from_email text not null,
  to_email text not null,
  message text not null check (char_length(message) between 1 and 1000),
  status text not null default 'requested' check (status in ('requested', 'accepted', 'declined', 'cancelled')),
  reply text not null default '' check (char_length(reply) <= 300),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (from_email <> to_email)
);
create index if not exists mentor_pmf_requests_from_idx on public.mentor_pmf_requests (from_email, created_at desc);
create index if not exists mentor_pmf_requests_to_idx on public.mentor_pmf_requests (to_email, created_at desc);
-- 같은 사람에게 답을 기다리는 요청은 하나만
create unique index if not exists mentor_pmf_requests_open on public.mentor_pmf_requests (from_email, to_email) where status = 'requested';

-- 로그인 링크 메일을 너무 자주 보내지 않도록 마지막 발송 시각
create table if not exists public.mentor_pmf_links (
  email text primary key,
  sent_at timestamptz not null default now()
);

alter table public.mentor_pmf_members enable row level security;
alter table public.mentor_pmf_requests enable row level security;
alter table public.mentor_pmf_links enable row level security;
revoke all on table public.mentor_pmf_members, public.mentor_pmf_requests, public.mentor_pmf_links from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_pmf_members, public.mentor_pmf_requests, public.mentor_pmf_links to service_role;

-- API(PostgREST)가 새 표를 바로 알아보게 한다
notify pgrst, 'reload schema';
