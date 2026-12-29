-- 커뮤니티: 글, 답, 공감, 신고, 별명과 붙인 사진 · 영상.
-- 사이트 서버(service_role)만 읽고 쓴다. owner는 이메일이 아닌 해시된 계정 키.
begin;

create table if not exists public.talk_people (
  owner text primary key,
  name text not null check (char_length(name) between 1 and 12)
);
create unique index if not exists talk_people_name on public.talk_people (lower(name));

create table if not exists public.talk_posts (
  id text primary key,
  owner text not null,
  board smallint not null check (board between 0 and 20),
  status text not null default 'public' check (status in ('public', 'hidden')),
  name text not null default '',
  role text check (role in ('mentor', 'admin')),
  title text not null check (char_length(title) between 1 and 80),
  body text not null default '' check (char_length(body) <= 5000),
  media jsonb not null default '[]'::jsonb,
  links jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index if not exists talk_posts_new on public.talk_posts (created_at desc);
create index if not exists talk_posts_owner on public.talk_posts (owner, created_at desc);

create table if not exists public.talk_replies (
  id text primary key,
  post text not null references public.talk_posts (id) on delete cascade,
  "to" text references public.talk_replies (id) on delete set null,
  owner text not null,
  status text not null default 'public' check (status in ('public', 'hidden', 'gone')),
  name text not null default '',
  role text check (role in ('mentor', 'admin')),
  text text not null default '' check (char_length(text) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists talk_replies_post on public.talk_replies (post, created_at);
create index if not exists talk_replies_owner on public.talk_replies (owner, created_at desc);
create index if not exists talk_replies_to on public.talk_replies ("to");

create table if not exists public.talk_likes (
  post text not null references public.talk_posts (id) on delete cascade,
  owner text not null,
  created_at timestamptz not null default now(),
  primary key (post, owner)
);
create index if not exists talk_likes_owner on public.talk_likes (owner, created_at desc);

create table if not exists public.talk_reports (
  target text not null check (target in ('post', 'reply')),
  id text not null,
  owner text not null,
  created_at timestamptz not null default now(),
  primary key (target, id, owner)
);

create table if not exists public.talk_files (
  id text primary key,
  owner text not null,
  post text references public.talk_posts (id) on delete set null,
  mime text not null,
  size bigint not null check (size > 0),
  ready boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists talk_files_post on public.talk_files (post);
create index if not exists talk_files_loose on public.talk_files (owner, created_at) where post is null;

-- 목록: 답, 공감, 신고 수를 함께 센다
create or replace view public.talk_list with (security_invoker = true) as
select p.*, p.title || ' ' || p.body as words,
  (select count(*) from public.talk_replies r where r.post = p.id and r.status = 'public') as replies,
  (select count(*) from public.talk_likes l where l.post = p.id) as likes,
  (select count(*) from public.talk_reports x where x.target = 'post' and x.id = p.id) as reports
from public.talk_posts p;

create or replace view public.talk_reported_replies with (security_invoker = true) as
select r.*, (select count(*) from public.talk_reports x where x.target = 'reply' and x.id = r.id) as reports
from public.talk_replies r
where r.status = 'hidden' or exists (select 1 from public.talk_reports x where x.target = 'reply' and x.id = r.id);

alter table public.talk_people enable row level security;
alter table public.talk_posts enable row level security;
alter table public.talk_replies enable row level security;
alter table public.talk_likes enable row level security;
alter table public.talk_reports enable row level security;
alter table public.talk_files enable row level security;
revoke all on table public.talk_people, public.talk_posts, public.talk_replies, public.talk_likes, public.talk_reports, public.talk_files, public.talk_list, public.talk_reported_replies from public, anon, authenticated;
grant select, insert, update, delete on table public.talk_people, public.talk_posts, public.talk_replies, public.talk_likes, public.talk_reports, public.talk_files to service_role;
grant select on table public.talk_list, public.talk_reported_replies to service_role;

-- 사진과 영상을 두는 비공개 상자. 한 파일 50MB까지
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('talk', 'talk', false, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

commit;

notify pgrst, 'reload schema';
