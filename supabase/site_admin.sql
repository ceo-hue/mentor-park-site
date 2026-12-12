-- 사이트 관리(/mentoring/site): 페이지 방문 기록(트래픽)과 멘토·행사 공개 설정
-- 방문 기록에는 IP를 남기지 않는다. visitor는 브라우저마다 둔 익명 번호, who는 로그인한 사람(멘토·관리자·기업)
begin;

create table if not exists public.site_visits (
  id bigint generated always as identity primary key,
  visitor text not null check (char_length(visitor) <= 40),
  who text check (char_length(who) <= 160),
  path text not null check (char_length(path) <= 300),
  referrer text not null default '' check (char_length(referrer) <= 200),
  device text not null default '' check (char_length(device) <= 40),
  country text not null default '' check (char_length(country) <= 8),
  created_at timestamptz not null default now()
);

create index if not exists site_visits_created_idx on public.site_visits (created_at desc);
create index if not exists site_visits_visitor_idx on public.site_visits (visitor, created_at desc);

alter table public.site_visits enable row level security;
revoke all on table public.site_visits from public, anon, authenticated;
grant select, insert, update, delete on table public.site_visits to service_role;

-- 멘토 숨김, 행사 숨김·안내 기간 (코드에 적힌 값 위에 덮어쓴다), 관리자가 기업 정보를 고친 때
create table if not exists public.site_overrides (
  kind text not null check (kind in ('mentor', 'event', 'company')),
  key text not null check (char_length(key) <= 160),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (kind, key)
);

alter table public.site_overrides enable row level security;
revoke all on table public.site_overrides from public, anon, authenticated;
grant select, insert, update, delete on table public.site_overrides to service_role;

commit;

notify pgrst, 'reload schema';

-- 방문 기록은 90일만 둔다 (현황판은 최근 30일만 본다). 매일 새벽 3시 17분(UTC)에 지운다.
-- 같은 이름으로 다시 실행하면 일정만 바뀐다.
create extension if not exists pg_cron;
select cron.schedule('site-visits-cleanup', '17 3 * * *', $$ delete from public.site_visits where created_at < now() - interval '90 days' $$);
