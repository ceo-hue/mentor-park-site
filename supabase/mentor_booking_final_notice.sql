-- 멘토가 '일정 최종 확인' 안내 메일을 보낸 시각 (신청 관리에서 안내 전/완료를 구분한다)
alter table public.bookings add column if not exists final_notified_at timestamptz;
