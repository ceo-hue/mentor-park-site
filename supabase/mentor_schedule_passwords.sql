begin;

create table if not exists public.mentor_schedule_passwords (
  mentor text primary key,
  password_hash text not null
);

alter table public.mentor_schedule_passwords enable row level security;
revoke all on table public.mentor_schedule_passwords from anon, authenticated;
grant select, insert, update on table public.mentor_schedule_passwords to service_role;

commit;
