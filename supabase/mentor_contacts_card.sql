-- 고객 명함 정보(주소·전문분야·내선번호)와 수신거부
alter table public.mentor_contacts add column if not exists address text not null default '';
alter table public.mentor_contacts add column if not exists expertise text not null default '';
alter table public.mentor_contacts add column if not exists extension text not null default '';
alter table public.mentor_contacts add column if not exists unsubscribed_at timestamptz;
