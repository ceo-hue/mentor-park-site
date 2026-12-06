-- 고객 관리 1단계: 기관 영업 카드(영업 보드)와 고객별 '다음 연락'.

-- 고객마다 다음에 연락할 날짜와 할 일 (날짜가 되면 일정 탭 '처리할 일'에 뜬다)
alter table public.mentor_contacts add column if not exists next_at date;
alter table public.mentor_contacts add column if not exists next_text text not null default '';

-- 영업 카드: 관심 → 제안 → 협의 → 계약 → 진행 → 완료 (또는 무산)
create table if not exists public.mentor_deals (
  id uuid primary key,
  mentor text not null,
  title text not null check (char_length(title) between 1 and 120),
  org text not null default '' check (char_length(org) <= 120),
  -- 담당자 이메일 (고객 목록의 사람과 이어진다)
  contact text not null default '' check (char_length(contact) <= 120),
  stage text not null default 'lead' check (stage in ('lead', 'proposal', 'negotiation', 'won', 'running', 'done', 'lost')),
  -- 예상·계약 금액 (원)
  amount bigint check (amount is null or amount between 0 and 100000000000),
  -- 예상 시기 YYYY-MM
  expected text not null default '' check (expected = '' or expected ~ '^\d{4}-\d{2}$'),
  offer text,
  project text,
  note text not null default '' check (char_length(note) <= 2000),
  lost_reason text not null default '' check (char_length(lost_reason) <= 200),
  -- 단계가 바뀐 기록 [{ stage, at }]
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mentor_deals_mentor_idx on public.mentor_deals (mentor, updated_at desc);
alter table public.mentor_deals enable row level security;
revoke all on table public.mentor_deals from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_deals to service_role;

-- API(PostgREST)가 새 열과 표를 바로 알아보게 한다
notify pgrst, 'reload schema';
