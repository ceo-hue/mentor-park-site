-- 멘티 역제안: 열린 시간이 맞지 않을 때 원하는 시간을 최대 3개 제안
create table if not exists public.mentor_proposals (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  mentor text not null,
  options jsonb not null,
  meeting_mode text check (meeting_mode in ('in_person', 'remote')),
  name text not null,
  org text not null,
  email text not null,
  phone text not null,
  message text not null default '',
  status text not null default 'requested' check (status in ('requested', 'accepted', 'declined')),
  mentor_note text not null default '',
  booking_token text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists mentor_proposals_mentor_idx on public.mentor_proposals (mentor, created_at desc);
alter table public.mentor_proposals enable row level security;
