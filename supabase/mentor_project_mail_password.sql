-- 안내 메일에 넣을 시트 비밀번호 (서버 비밀값으로 암호화한 값, 서버만 읽는다)
alter table public.mentor_projects add column if not exists mail_password text;
