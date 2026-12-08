-- 캘린더 연동: 멘토 일정(확정·확인 대기 예약, 그룹 일정, 개인 일정)을 아이폰·구글 캘린더가 구독하는 주소의 비밀 열쇠
-- 멘토당 한 줄. 주소를 새로 만들면 열쇠가 바뀌어 예전 주소는 열리지 않고, 끄면 줄을 지운다
begin;

create table if not exists public.mentor_calendar_feeds (
  mentor text primary key,
  key text not null check (char_length(key) between 20 and 100),
  created_at timestamptz not null default now()
);

alter table public.mentor_calendar_feeds enable row level security;
revoke all on table public.mentor_calendar_feeds from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_calendar_feeds to service_role;

commit;

notify pgrst, 'reload schema';
