-- 문의함: 멘토링 요청과 프로젝트 문의 (새로 만들거나, 예전 표에 열을 더한다)
begin;

create table if not exists public.mentor_inquiries (
  id uuid primary key,
  mentor text not null,
  name text not null check (char_length(name) between 1 and 60),
  organization text not null default '' check (char_length(organization) <= 100),
  email text not null check (char_length(email) between 1 and 120),
  phone text not null check (char_length(phone) between 1 and 30),
  message text not null check (char_length(message) between 1 and 2000),
  status text not null default 'requested',
  created_at timestamptz not null default now()
);

alter table public.mentor_inquiries add column if not exists kind text not null default 'mentoring';
alter table public.mentor_inquiries add column if not exists details jsonb;
alter table public.mentor_inquiries add column if not exists note text not null default '';

alter table public.mentor_inquiries drop constraint if exists mentor_inquiries_status_check;
alter table public.mentor_inquiries add constraint mentor_inquiries_status_check check (status in ('requested', 'reviewed', 'done'));
alter table public.mentor_inquiries drop constraint if exists mentor_inquiries_kind_check;
alter table public.mentor_inquiries add constraint mentor_inquiries_kind_check check (kind in ('mentoring', 'project'));
alter table public.mentor_inquiries drop constraint if exists mentor_inquiries_note_check;
alter table public.mentor_inquiries add constraint mentor_inquiries_note_check check (char_length(note) <= 2000);

create index if not exists mentor_inquiries_mentor_created_at
  on public.mentor_inquiries (mentor, created_at desc);

alter table public.mentor_inquiries enable row level security;
revoke all on table public.mentor_inquiries from public, anon, authenticated;
grant select, insert, update on table public.mentor_inquiries to service_role;

commit;
