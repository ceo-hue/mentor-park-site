-- 보낼 서류: 관리 화면 '설정' 탭에 미리 올려 두고, '고객' 탭 '고객에게 보내기 → 서류'에서 골라 메일에 첨부한다
-- 파일 내용은 base64 (한 개 4MB까지 → base64 약 5.6MB)
begin;

create table if not exists public.mentor_documents (
  id uuid primary key,
  mentor text not null,
  name text not null check (char_length(name) between 1 and 180),
  mime text not null,
  size integer not null check (size > 0 and size <= 4194304),
  content text not null check (char_length(content) <= 5600000),
  created_at timestamptz not null default now()
);

create index if not exists mentor_documents_mentor_idx on public.mentor_documents (mentor, created_at);

alter table public.mentor_documents enable row level security;
revoke all on table public.mentor_documents from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_documents to service_role;

commit;

notify pgrst, 'reload schema';
