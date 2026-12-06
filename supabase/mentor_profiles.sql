-- 멘토 프로필 편집: 관리 화면 '프로필' 탭에서 고친 내용과 올린 사진 (멘토마다 한 줄)
-- data 가 비어 있으면 사이트 코드에 적힌 기본 프로필을 보여 준다
begin;

create table if not exists public.mentor_profiles (
  mentor text primary key,
  data jsonb,
  photo text check (photo is null or char_length(photo) <= 1500000),
  photo_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.mentor_profiles enable row level security;
revoke all on table public.mentor_profiles from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_profiles to service_role;

commit;

notify pgrst, 'reload schema';
