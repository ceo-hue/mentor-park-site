-- 멘토별 문자 켜기·끄기 (예약 안내·전날 알림을 문자로도 보낼지). 기본은 켜짐
alter table public.mentor_mail_settings add column if not exists sms boolean not null default true;

notify pgrst, 'reload schema';
