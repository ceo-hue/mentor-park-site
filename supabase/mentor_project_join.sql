-- 프로젝트 참가 방식: roster(명단 전용) / open(공개 참가: 비밀번호를 아는 누구나 참가 등록, 명단에 자동 추가)
-- 비어 있으면 예전처럼 명단이 있으면 명단 전용, 없으면 공개 참가로 본다
alter table public.mentor_projects add column if not exists join_mode text check (join_mode in ('roster', 'open'));

notify pgrst, 'reload schema';
