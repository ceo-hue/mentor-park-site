begin;

create table if not exists public.mentor_participant_notes (
  project text not null references public.mentor_projects(id) on delete cascade,
  participant_key text not null check (participant_key ~ '^[a-f0-9]{64}$'),
  note text not null default '' check (char_length(note) <= 2000),
  primary key (project, participant_key)
);

create table if not exists public.mentor_participant_materials (
  id uuid primary key,
  project text not null references public.mentor_projects(id) on delete cascade,
  participant_key text not null check (participant_key ~ '^[a-f0-9]{64}$'),
  name text not null check (char_length(name) between 1 and 180),
  mime text not null check (mime in ('application/pdf', 'image/png', 'image/jpeg', 'application/octet-stream')),
  size integer not null check (size between 1 and 4194304),
  content text not null check (char_length(content) = ((size + 2) / 3) * 4),
  shared boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists mentor_participant_materials_project_idx
  on public.mentor_participant_materials (project, participant_key, created_at desc);

alter table public.mentor_participant_notes enable row level security;
alter table public.mentor_participant_materials enable row level security;
revoke all on public.mentor_participant_notes, public.mentor_participant_materials from public, anon, authenticated;
grant select, insert, update on public.mentor_participant_notes, public.mentor_participant_materials to service_role;

commit;
