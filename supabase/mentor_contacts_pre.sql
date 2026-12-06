-- 고객 구분에 예비창업(pre)을 더한다
alter table public.mentor_contacts drop constraint if exists mentor_contacts_kind_check;
alter table public.mentor_contacts add constraint mentor_contacts_kind_check check (kind in ('org', 'company', 'pre'));

notify pgrst, 'reload schema';
