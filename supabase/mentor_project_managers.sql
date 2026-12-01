-- 프로젝트 진행 현황을 보는 기관 담당자 (이름·이메일·기관, 담당자별 보고서 링크 키)
alter table public.mentor_projects add column if not exists managers jsonb;
