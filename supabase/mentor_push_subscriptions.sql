-- 스마트폰 알림: 멘토 관리 앱에서 '알림 켜기'를 누른 기기 (새 신청·문의가 오면 이 기기들로 알림을 보낸다)
-- 같은 기기가 여러 멘토를 받을 수 있다 (관리자). 기기가 알림을 끄면 다음 발송 때 지운다
begin;

create table if not exists public.mentor_push_subscriptions (
  mentor text not null,
  endpoint text not null check (char_length(endpoint) between 10 and 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  -- 어떤 기기인지 (예: 'iPhone · 홈 화면 앱')
  device text not null default '' check (char_length(device) <= 80),
  created_at timestamptz not null default now(),
  primary key (mentor, endpoint)
);

alter table public.mentor_push_subscriptions enable row level security;
revoke all on table public.mentor_push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_push_subscriptions to service_role;

commit;

notify pgrst, 'reload schema';
