-- 개인 일정 구분: '멘토링'을 더하고, 구분을 여러 개(예: 강의 + 멘토링) 고를 수 있게 한다
-- mentor_personal_events.sql 다음에 실행한다. 여러 번 실행해도 된다
begin;

alter table public.mentor_personal_events drop constraint if exists mentor_personal_events_kind_check;
alter table public.mentor_personal_events add constraint mentor_personal_events_kind_check
  check (kind in ('lecture', 'mentoring', 'important', 'other'));

alter table public.mentor_personal_events add column if not exists kinds text[] not null default '{}';
-- 예전 기록은 구분 하나를 그대로 옮긴다
update public.mentor_personal_events set kinds = array[kind] where cardinality(kinds) = 0;

alter table public.mentor_personal_events drop constraint if exists mentor_personal_events_kinds_check;
alter table public.mentor_personal_events add constraint mentor_personal_events_kinds_check
  check (kinds <@ array['lecture', 'mentoring', 'important', 'other']::text[] and cardinality(kinds) <= 4);

commit;

notify pgrst, 'reload schema';
