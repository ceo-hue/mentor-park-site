-- 온에어플래닛 멘토링 예약 (Supabase SQL Editor에서 한 번 실행)
-- 서버만 service_role 키로 접근한다. RLS를 켜고 정책을 두지 않아 브라우저(anon 키)로는 읽고 쓸 수 없다.
-- mentor 열은 src/content/mentors.ts의 slug와 같다 (예: park-yonggeun)

-- 멘토가 열어 둔 시간 칸: 멘토 + 날짜 + 시작 시각(09~21시, 종료 22시)
create table if not exists public.availability (
  mentor text not null,
  date date not null,
  hour smallint not null check (hour between 0 and 23),
  created_at timestamptz not null default now(),
  primary key (mentor, date, hour)
);

-- 멘티의 매칭 신청
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,            -- 멘티 확인 링크용
  mentor text not null,
  date date not null,
  hour smallint not null,
  name text not null,
  org text not null,
  email text not null,
  phone text not null,
  message text not null default '',
  status text not null default 'requested' check (status in ('requested', 'confirmed', 'declined', 'cancelled')),
  mentor_note text not null default '',
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

-- 한 멘토의 한 칸에는 진행 중(신청·확정)인 신청이 하나만
create unique index if not exists bookings_one_active_per_slot
  on public.bookings (mentor, date, hour)
  where status in ('requested', 'confirmed');

alter table public.availability enable row level security;
alter table public.bookings enable row level security;

-- 처음 열어 둘 시간 칸: 박용근 멘토 · 2026-12-04, 08, 15, 16, 18 · 14~18시
insert into public.availability (mentor, date, hour)
select 'park-yonggeun', d::date, h
from unnest(array['2026-12-04', '2026-12-08', '2026-12-15', '2026-12-16', '2026-12-18']) as d,
     unnest(array[14, 15, 16, 17]) as h
on conflict do nothing;
