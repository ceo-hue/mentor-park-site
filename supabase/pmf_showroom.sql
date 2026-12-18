-- PMF 쇼룸: 창업자가 올린 아이디어 상세페이지와, 회원이 PMF 세 질문에 답한 경험 응답.
-- 사이트 서버(service_role)만 읽고 쓴다. owner는 이메일이 아닌 해시된 계정 키.
begin;

create table if not exists public.pmf_show_posts (
  id text primary key,
  owner text not null,
  status text not null default 'pending' check (status in ('pending', 'public', 'hidden')),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pmf_show_posts_owner on public.pmf_show_posts (owner);

create table if not exists public.pmf_show_responses (
  post text not null references public.pmf_show_posts (id) on delete cascade,
  owner text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (post, owner)
);

alter table public.pmf_show_posts enable row level security;
alter table public.pmf_show_responses enable row level security;
revoke all on table public.pmf_show_posts, public.pmf_show_responses from public, anon, authenticated;
grant select, insert, update, delete on table public.pmf_show_posts, public.pmf_show_responses to service_role;

commit;

notify pgrst, 'reload schema';
