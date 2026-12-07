-- 고객 이메일 바꾸기: 바꾸기 전 주소들을 남겨, 명단·예약·문의에 남은 예전 주소의 기록도 같은 고객으로 모은다
alter table public.mentor_contacts add column if not exists old_emails text[] not null default '{}';

notify pgrst, 'reload schema';
