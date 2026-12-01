-- 프로젝트별 메일 문구 (멘토 관리에서 편집, 없으면 기본 문구)
alter table public.mentor_projects add column if not exists mail jsonb;
