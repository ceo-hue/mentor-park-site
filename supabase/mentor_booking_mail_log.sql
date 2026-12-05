-- 예약마다 멘티에게 보낸 메일 기록 (일정 탭 '예약 관리' 카드의 메일 기록)
-- 한 통마다 { at, kind, subject, note } 하나. kind: received · confirmed · declined · cancelled · updated · extra
alter table public.bookings add column if not exists mail_log jsonb not null default '[]'::jsonb;
