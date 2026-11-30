-- 대면 장소와 비대면 접속 링크 (멘토가 등록, 멘티가 신청 상태 페이지와 메일에서 확인)
alter table public.bookings
  add column if not exists meeting_place text not null default '',
  add column if not exists meeting_link text not null default '';
