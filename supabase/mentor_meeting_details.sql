-- 대면 장소와 비대면 접속 링크
-- 1) 멘토가 멘토 관리에서 등록하는 기본값 (멘토별 한 줄)
create table if not exists public.mentor_meeting_defaults (
  mentor text primary key,
  place text not null default '',
  link text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.mentor_meeting_defaults enable row level security;

-- 2) 신청마다 붙는 값 (신청 때 기본값을 복사, 확정 때 멘토가 바꿀 수 있음)
alter table public.bookings
  add column if not exists meeting_place text not null default '',
  add column if not exists meeting_link text not null default '';
