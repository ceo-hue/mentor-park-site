-- 연결 기록: 운영자 · 멘토가 직접 적는 소개 기록 + PMF 회원의 '연결 기록 공개' 동의.
-- 나머지 연결 기록(행사 신청 · 멘토링 · 프로젝트 · 고객관리 · PMF 인터뷰)은 이미 있는 표에서 계산한다.

create table if not exists public.mentor_network_links (
  id uuid primary key,
  -- 사람은 소문자 이메일, 멘토는 'mentor:<slug>'
  a text not null check (char_length(a) between 3 and 160),
  b text not null check (char_length(b) between 3 and 160),
  -- 소개한 사람: 이메일 · 'mentor:<slug>' · 또는 이름 (없으면 빈칸)
  via text not null default '' check (char_length(via) <= 160),
  note text not null default '' check (char_length(note) <= 500),
  -- 적은 사람: 'admin' 또는 멘토 slug
  by text not null check (char_length(by) between 1 and 80),
  created_at timestamptz not null default now(),
  check (a <> b)
);
create index if not exists mentor_network_links_a_idx on public.mentor_network_links (a);
create index if not exists mentor_network_links_b_idx on public.mentor_network_links (b);

alter table public.mentor_network_links enable row level security;
revoke all on table public.mentor_network_links from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_network_links to service_role;

-- 회원끼리 연결 기록을 보여 줄지 (본인이 켠다, 처음에는 끔)
alter table public.mentor_pmf_members add column if not exists share_history boolean not null default false;

notify pgrst, 'reload schema';
