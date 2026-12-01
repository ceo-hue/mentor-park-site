-- 프로젝트 참가자 명단·회차 계획·즉시 확정 (IR 컨설팅처럼 정해진 참가자가 이름을 골라 바로 신청하는 프로그램)
alter table public.mentor_projects
  add column if not exists roster jsonb,
  add column if not exists plan jsonb,
  add column if not exists instant boolean not null default false,
  add column if not exists intro text not null default '';
