-- 자료함 구분: 설정 탭 자료함을 '개인자료'(이력서·회사 소개서·사업자등록증)와
-- '멘토 콘텐츠'(가이드·템플릿·강의 자료)로 나눈다. 예전 서류는 모두 개인자료가 된다.
-- mentor_documents.sql 다음에 실행한다. 여러 번 실행해도 된다.
begin;

alter table public.mentor_documents
  add column if not exists kind text not null default 'personal';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'mentor_documents_kind_check') then
    alter table public.mentor_documents add constraint mentor_documents_kind_check check (kind in ('personal', 'content'));
  end if;
end $$;

create index if not exists mentor_documents_mentor_kind_idx on public.mentor_documents (mentor, kind, created_at);

commit;

notify pgrst, 'reload schema';
