-- 온에어플래닛 멘토링: 새 Supabase 프로젝트 한 번에 설정 (SQL Editor에 붙여 넣고 Run)
-- 아래 파일들을 순서대로 합친 것입니다. 초기 시간 칸은 넣지 않습니다 (멘토 관리에서 직접 엽니다).

-- ===== schema.sql =====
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

-- ===== mentor_schedule_passwords.sql =====
begin;

create table if not exists public.mentor_schedule_passwords (
  mentor text primary key,
  password_hash text not null
);

alter table public.mentor_schedule_passwords enable row level security;
revoke all on table public.mentor_schedule_passwords from anon, authenticated;
grant select, insert, update on table public.mentor_schedule_passwords to service_role;

commit;

-- ===== mentor_login.sql =====
begin;

create table if not exists public.mentor_login_attempts (
  mentor text primary key,
  window_started_at timestamptz not null,
  failures smallint not null check (failures between 0 and 5)
);

alter table public.mentor_login_attempts enable row level security;
revoke all on table public.mentor_login_attempts from public, anon, authenticated;
grant select, insert, update on table public.mentor_login_attempts to service_role;

create or replace function public.allow_mentor_login_attempt(p_mentor text, p_valid boolean)
returns boolean
language sql
set search_path = ''
as $$
  with allowed as (
    insert into public.mentor_login_attempts as existing (mentor, window_started_at, failures)
    values (p_mentor, now(), case when p_valid then 0 else 1 end)
    on conflict (mentor) do update
      set window_started_at = case
            when p_valid or existing.window_started_at <= excluded.window_started_at - interval '15 minutes'
              then excluded.window_started_at
            else existing.window_started_at
          end,
          failures = case
            when p_valid then 0
            when existing.window_started_at <= excluded.window_started_at - interval '15 minutes' then 1
            else existing.failures + 1
          end
      where existing.failures < 5 or existing.window_started_at <= excluded.window_started_at - interval '15 minutes'
    returning 1
  )
  select exists (select 1 from allowed);
$$;

revoke all on function public.allow_mentor_login_attempt(text, boolean) from public, anon, authenticated;
grant execute on function public.allow_mentor_login_attempt(text, boolean) to service_role;

commit;

-- ===== mentor_meeting_modes.sql =====
begin;

alter table public.availability
  add column if not exists in_person boolean not null default false,
  add column if not exists remote boolean not null default false;

alter table public.bookings
  add column if not exists meeting_mode text check (meeting_mode in ('in_person', 'remote'));

-- Recheck availability with the slot locked until the booking is saved.
create or replace function public.verify_mentoring_booking_mode()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  slot public.availability%rowtype;
begin
  select a.* into slot
    from public.availability as a
    where a.mentor = new.mentor and a.date = new.date and a.hour = new.hour
    for share;

  if not found or (case new.meeting_mode
    when 'in_person' then not slot.in_person
    when 'remote' then not slot.remote
    else slot.in_person or slot.remote
  end) then
    raise exception using errcode = '23514', message = 'mentoring_slot_changed';
  end if;
  return new;
end;
$$;

drop trigger if exists verify_mentoring_booking_mode on public.bookings;
create trigger verify_mentoring_booking_mode
  before insert on public.bookings
  for each row execute function public.verify_mentoring_booking_mode();

commit;

-- ===== mentor_meeting_details.sql =====
-- 대면 장소와 비대면 접속 링크
-- 1) 멘토가 멘토 관리에서 등록하는 기본값 (멘토별 한 줄)
create table if not exists public.mentor_meeting_defaults (
  mentor text primary key,
  place text not null default '',
  link text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.mentor_meeting_defaults enable row level security;

-- 2) 신청마다 붙는 값 (신청 때 기본값을 복사, 확정 때 멘토가 바꿀 수 있음)
alter table public.bookings
  add column if not exists meeting_place text not null default '',
  add column if not exists meeting_link text not null default '';

-- ===== mentor_proposals.sql =====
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

-- ===== mentor_projects.sql =====
-- 멘토링 프로젝트: 프로젝트마다 시트(비밀번호)와 팀당 회차를 두고, 멘토가 완료한다
create table if not exists public.mentor_projects (
  id text primary key,
  mentor text not null,
  name text not null,
  sessions integer not null check (sessions between 1 and 20),
  color integer not null default 0,
  status text not null default 'active' check (status in ('active', 'completed')),
  password_hash text not null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists mentor_projects_mentor_idx on public.mentor_projects (mentor, created_at);
alter table public.mentor_projects enable row level security;

-- 열린 시간이 어느 시트 것인지 (null = 기본 멘토링 일정)
alter table public.availability add column if not exists project text;

-- 예약의 프로젝트와 회차, 회차 진행 완료 체크
alter table public.bookings
  add column if not exists project text,
  add column if not exists session_no integer,
  add column if not exists session_done boolean not null default false;

-- 역제안도 프로젝트 시트에서 올 수 있다
alter table public.mentor_proposals add column if not exists project text;

-- ===== 서버(service_role)만 표에 접근 =====
-- 새 프로젝트에서 "Grant API access to new tables automatically"를 끈 경우에도 서버가 읽고 쓸 수 있게 한다.
-- 브라우저용 anon·authenticated 키에는 권한을 주지 않는다 (RLS도 켜져 있음).
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
revoke all on all tables in schema public from anon, authenticated;

-- ===== mentor_project_roster.sql =====
-- 프로젝트 참가자 명단·회차 계획·즉시 확정 (IR 컨설팅처럼 정해진 참가자가 이름을 골라 바로 신청하는 프로그램)
alter table public.mentor_projects
  add column if not exists roster jsonb,
  add column if not exists plan jsonb,
  add column if not exists instant boolean not null default false,
  add column if not exists intro text not null default '';

-- ===== mentor_project_mail.sql =====
-- 프로젝트별 메일 문구 (멘토 관리에서 편집, 없으면 기본 문구)
alter table public.mentor_projects add column if not exists mail jsonb;

-- ===== mentor_availability_save.sql =====
begin;

-- A batch can move a slot to another project, so verify the sheet under the same lock.
create or replace function public.verify_mentoring_booking_mode()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  slot public.availability%rowtype;
begin
  select a.* into slot
    from public.availability as a
    where a.mentor = new.mentor and a.date = new.date and a.hour = new.hour
    for share;

  if not found or slot.project is distinct from new.project or (case new.meeting_mode
    when 'in_person' then not slot.in_person
    when 'remote' then not slot.remote
    else slot.in_person or slot.remote
  end) then
    raise exception using errcode = '23514', message = 'mentoring_slot_changed';
  end if;
  return new;
end;
$$;

-- Apply all edits together. The booking trigger takes a share lock on the same slot.
create or replace function public.save_mentoring_availability(p_mentor text, p_changes jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  change record;
  saved jsonb;
  project_id text;
begin
  for change in
    select (item->>'date')::date as slot_date, (item->>'hour')::smallint as slot_hour,
      item->'before' as previous_settings, item->'after' as next_settings
    from jsonb_array_elements(p_changes) as items(item)
    order by 1, 2
  loop
    select jsonb_build_object('project', a.project, 'in_person', a.in_person, 'remote', a.remote)
      into saved
      from public.availability as a
      where a.mentor = p_mentor and a.date = change.slot_date and a.hour = change.slot_hour
      for update;
    saved := coalesce(saved, 'null'::jsonb);

    if saved = change.next_settings then
      continue;
    end if;
    if saved is distinct from change.previous_settings or exists (
      select 1 from public.bookings as b
      where b.mentor = p_mentor and b.date = change.slot_date and b.hour = change.slot_hour
        and b.status in ('requested', 'confirmed')
    ) then
      raise exception using errcode = '23514', message = 'mentoring_slot_changed';
    end if;

    project_id := change.next_settings->>'project';
    if project_id is not null and project_id is distinct from (saved->>'project') then
      perform 1 from public.mentor_projects as p
        where p.id = project_id and p.mentor = p_mentor and p.status = 'active'
        for share;
      if not found then
        raise exception using errcode = '23514', message = 'mentoring_slot_changed';
      end if;
    end if;

    if change.next_settings = 'null'::jsonb then
      delete from public.availability
        where mentor = p_mentor and date = change.slot_date and hour = change.slot_hour;
    elsif saved = 'null'::jsonb then
      insert into public.availability (mentor, date, hour, project, in_person, remote)
        values (p_mentor, change.slot_date, change.slot_hour, project_id,
          (change.next_settings->>'in_person')::boolean, (change.next_settings->>'remote')::boolean);
    else
      update public.availability
        set project = project_id, in_person = (change.next_settings->>'in_person')::boolean,
          remote = (change.next_settings->>'remote')::boolean
        where mentor = p_mentor and date = change.slot_date and hour = change.slot_hour;
    end if;
  end loop;
end;
$$;

revoke all on function public.save_mentoring_availability(text, jsonb) from public, anon, authenticated;
grant execute on function public.save_mentoring_availability(text, jsonb) to service_role;

commit;

-- ===== mentor_participant_materials.sql =====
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

-- ===== mentor_session_logs.sql =====
-- 멘토링 일지: 회차마다 다룬 내용과 다음 할 일. 저장하면 그 참가자의 MY에 쌓인다.
-- 멘토만 보는 메모(mentor_participant_notes)와는 표부터 따로 둔다. 여러 번 실행해도 안전
begin;

create table if not exists public.mentor_session_logs (
  project text not null references public.mentor_projects(id) on delete cascade,
  participant_key text not null check (participant_key ~ '^[a-f0-9]{64}$'),
  -- 회차 번호. 0은 회차 없이 진행한 그룹 멘토링 전체
  session_no integer not null check (session_no between 0 and 20),
  covered text not null default '' check (char_length(covered) <= 3000),
  next_step text not null default '' check (char_length(next_step) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (project, participant_key, session_no)
);

alter table public.mentor_session_logs enable row level security;
revoke all on public.mentor_session_logs from public, anon, authenticated;
grant select, insert, update, delete on public.mentor_session_logs to service_role;

commit;

-- ===== mentor_project_managers.sql =====
-- 프로젝트 진행 현황을 보는 기관 담당자 (이름·이메일·기관, 담당자별 보고서 링크 키)
alter table public.mentor_projects add column if not exists managers jsonb;

-- ===== mentor_project_mail_password.sql =====
-- 안내 메일에 넣을 시트 비밀번호 (서버 비밀값으로 암호화한 값, 서버만 읽는다)
alter table public.mentor_projects add column if not exists mail_password text;

-- ===== mentor_inquiries.sql =====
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

-- ===== mentor_booking_final_notice.sql =====
-- 멘토가 '일정 최종 확인' 안내 메일을 보낸 시각 (신청 관리에서 안내 전/완료를 구분한다)
alter table public.bookings add column if not exists final_notified_at timestamptz;

-- ===== mentor_contacts.sql =====
-- 고객 관리: 거래처(기관 담당자)와 멘토링 받은 기업.
-- 자동으로 모인 사람에 멘토가 적은 만난 곳·주요 특징·기록(날짜별)을 저장한다
begin;

create table if not exists public.mentor_contacts (
  id uuid primary key,
  mentor text not null,
  kind text not null check (kind in ('org', 'company', 'pre')),
  email text not null check (char_length(email) between 3 and 120),
  org text not null default '' check (char_length(org) <= 120),
  person text not null default '' check (char_length(person) <= 60),
  title text not null default '' check (char_length(title) <= 30),
  phone text not null default '' check (char_length(phone) <= 30),
  item text not null default '' check (char_length(item) <= 120),
  tags text[] not null default '{}',
  met text not null default '' check (char_length(met) <= 200),
  traits text not null default '' check (char_length(traits) <= 2000),
  relation text not null default '' check (char_length(relation) <= 100),
  logs jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (mentor, email)
);

alter table public.mentor_contacts enable row level security;
revoke all on table public.mentor_contacts from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_contacts to service_role;

commit;

-- ===== mentor_contacts_card.sql =====
-- 고객 명함 정보(주소·전문분야·내선번호)와 수신거부
alter table public.mentor_contacts add column if not exists address text not null default '';
alter table public.mentor_contacts add column if not exists expertise text not null default '';
alter table public.mentor_contacts add column if not exists extension text not null default '';
alter table public.mentor_contacts add column if not exists unsubscribed_at timestamptz;

-- ===== mentor_offers.sql =====
-- 제안서: 고객 탭에서 편집하는 일정·프로그램 제안 + 멘토 프로필 탭.
-- 문서는 /mentoring/offer/<token> 주소로 열린다 (토큰을 아는 사람만)
begin;

create table if not exists public.mentor_offers (
  id uuid primary key,
  mentor text not null,
  title text not null default '' check (char_length(title) <= 120),
  data jsonb not null default '{}',
  profiles text[] not null default '{}',
  token text not null unique check (char_length(token) between 16 and 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mentor_offers_mentor_idx on public.mentor_offers (mentor, updated_at desc);

alter table public.mentor_offers enable row level security;
revoke all on table public.mentor_offers from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_offers to service_role;

commit;

-- ===== mentor_profiles.sql =====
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

-- ===== mentor_companies.sql =====
-- 기업 화면(/mentoring/company): 멘토링에 참여한 기업이 직접 적는 기업 정보 (이메일당 한 줄)
-- 로그인 링크 발송 간격은 PMF 네트워크와 같은 표(mentor_pmf_links)에 'company:' 를 붙여 기록한다
begin;

create table if not exists public.mentor_companies (
  email text primary key check (char_length(email) <= 120),
  company text not null default '' check (char_length(company) <= 80),
  person text not null default '' check (char_length(person) <= 40),
  title text not null default '' check (char_length(title) <= 40),
  phone text not null default '' check (char_length(phone) <= 30),
  item text not null default '' check (char_length(item) <= 200),
  target text not null default '' check (char_length(target) <= 200),
  website text not null default '' check (char_length(website) <= 200),
  intro text not null default '' check (char_length(intro) <= 1000),
  updated_at timestamptz not null default now()
);

alter table public.mentor_companies enable row level security;
revoke all on table public.mentor_companies from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_companies to service_role;

commit;

notify pgrst, 'reload schema';

-- ===== mentor_project_join.sql =====
-- 프로젝트 참가 방식: roster(명단 전용) / open(공개 참가: 비밀번호를 아는 누구나 참가 등록, 명단에 자동 추가)
-- 비어 있으면 예전처럼 명단이 있으면 명단 전용, 없으면 공개 참가로 본다
alter table public.mentor_projects add column if not exists join_mode text check (join_mode in ('roster', 'open'));

notify pgrst, 'reload schema';

-- ===== mentor_documents.sql =====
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

-- ===== mentor_contacts_old_emails.sql =====
-- 고객 이메일 바꾸기: 바꾸기 전 주소들을 남겨, 명단·예약·문의에 남은 예전 주소의 기록도 같은 고객으로 모은다
alter table public.mentor_contacts add column if not exists old_emails text[] not null default '{}';

notify pgrst, 'reload schema';

-- ===== mentor_personal_events.sql =====
-- 개인 일정: 멘토링 밖의 강의·중요한 일정을 일정 탭 달력 '개인 일정' 시트에 적어 둔다
-- 멘토만 본다 (고객 예약 화면에는 보이지 않는다)
begin;

create table if not exists public.mentor_personal_events (
  id uuid primary key,
  mentor text not null,
  date date not null,
  -- HH:MM, 비우면 하루 종일
  start_time text not null default '' check (start_time = '' or start_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  end_time text not null default '' check (end_time = '' or end_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  kind text not null default 'other' check (kind in ('lecture', 'important', 'other')),
  title text not null check (char_length(title) between 1 and 80),
  place text not null default '' check (char_length(place) <= 120),
  memo text not null default '' check (char_length(memo) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mentor_personal_events_mentor_idx on public.mentor_personal_events (mentor, date);

alter table public.mentor_personal_events enable row level security;
revoke all on table public.mentor_personal_events from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_personal_events to service_role;

commit;

notify pgrst, 'reload schema';

-- ===== mentor_personal_events_kinds.sql =====
-- 개인 일정 구분: '멘토링'을 더하고, 구분을 여러 개(예: 강의 + 멘토링) 고를 수 있게 한다
-- mentor_personal_events.sql 다음에 실행한다. 여러 번 실행해도 된다
begin;

alter table public.mentor_personal_events drop constraint if exists mentor_personal_events_kind_check;
alter table public.mentor_personal_events add constraint mentor_personal_events_kind_check
  check (kind in ('lecture', 'mentoring', 'important', 'other'));

alter table public.mentor_personal_events add column if not exists kinds text[] not null default '{}';
-- 예전 기록은 구분 하나를 그대로 옮긴다
update public.mentor_personal_events set kinds = array[kind] where cardinality(kinds) = 0;

alter table public.mentor_personal_events drop constraint if exists mentor_personal_events_kinds_check;
alter table public.mentor_personal_events add constraint mentor_personal_events_kinds_check
  check (kinds <@ array['lecture', 'mentoring', 'important', 'other']::text[] and cardinality(kinds) <= 4);

commit;

notify pgrst, 'reload schema';

-- ===== mentor_push_subscriptions.sql =====
-- 스마트폰 알림: 멘토 관리 앱에서 '알림 켜기'를 누른 기기 (새 신청·문의가 오면 이 기기들로 알림을 보낸다)
-- 같은 기기가 여러 멘토를 받을 수 있다 (관리자). 기기가 알림을 끄면 다음 발송 때 지운다
begin;

create table if not exists public.mentor_push_subscriptions (
  mentor text not null,
  endpoint text not null check (char_length(endpoint) between 10 and 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  -- 어떤 기기인지 (예: 'iPhone · 홈 화면 앱')
  device text not null default '' check (char_length(device) <= 80),
  created_at timestamptz not null default now(),
  primary key (mentor, endpoint)
);

alter table public.mentor_push_subscriptions enable row level security;
revoke all on table public.mentor_push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_push_subscriptions to service_role;

commit;

notify pgrst, 'reload schema';

-- ===== mentor_calendar_feeds.sql =====
-- 캘린더 연동: 멘토 일정(확정·확인 대기 예약, 그룹 일정, 개인 일정)을 아이폰·구글 캘린더가 구독하는 주소의 비밀 열쇠
-- 멘토당 한 줄. 주소를 새로 만들면 열쇠가 바뀌어 예전 주소는 열리지 않고, 끄면 줄을 지운다
begin;

create table if not exists public.mentor_calendar_feeds (
  mentor text primary key,
  key text not null check (char_length(key) between 20 and 100),
  created_at timestamptz not null default now()
);

alter table public.mentor_calendar_feeds enable row level security;
revoke all on table public.mentor_calendar_feeds from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_calendar_feeds to service_role;

commit;

notify pgrst, 'reload schema';

-- ===== mentor_slot_capacity.sql =====
-- 동시 신청: 한 시간 칸에 여러 명(최대 10명)이 함께 신청할 수 있게 한다
-- 멘토가 일정 탭에서 칸마다 '동시 신청'을 체크하고 인원을 고른다. 체크하지 않은 칸은 예전처럼 1:1이다.
-- 새 앱 버전을 배포하기 전에 실행한다. 다시 실행해도 된다.
begin;

alter table public.availability
  add column if not exists capacity smallint not null default 1;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'availability_capacity_range') then
    alter table public.availability add constraint availability_capacity_range check (capacity between 1 and 10);
  end if;
end;
$$;

-- '한 칸에 진행 중인 신청 하나' 규칙을 정원 검사(아래 트리거)로 바꾼다
drop index if exists public.bookings_one_active_per_slot;
-- 같은 사람(이메일)이 같은 칸을 두 번 잡지는 못한다
create unique index if not exists bookings_one_active_per_person_slot
  on public.bookings (mentor, date, hour, lower(email))
  where status in ('requested', 'confirmed');

-- 신청을 저장하기 전에 칸을 잠그고 확인한다
-- 1) 새 신청: 열린 칸인지, 프로젝트와 방식이 맞는지
-- 2) 진행 중이 되는 신청(새 신청, 취소했던 신청 되살리기, 시간 옮기기): 정원이 남았는지
create or replace function public.verify_mentoring_booking_mode()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  slot public.availability%rowtype;
  taken integer;
begin
  if tg_op = 'UPDATE' and (
    new.status not in ('requested', 'confirmed')
    or (old.status in ('requested', 'confirmed') and old.mentor = new.mentor and old.date = new.date and old.hour = new.hour)
  ) then
    return new;
  end if;

  select a.* into slot
    from public.availability as a
    where a.mentor = new.mentor and a.date = new.date and a.hour = new.hour
    for update;

  if tg_op = 'INSERT' and (not found or slot.project is distinct from new.project or (case new.meeting_mode
    when 'in_person' then not slot.in_person
    when 'remote' then not slot.remote
    else slot.in_person or slot.remote
  end)) then
    raise exception using errcode = '23514', message = 'mentoring_slot_changed';
  end if;

  if new.status in ('requested', 'confirmed') then
    select count(*) into taken
      from public.bookings as b
      where b.mentor = new.mentor and b.date = new.date and b.hour = new.hour
        and b.status in ('requested', 'confirmed') and b.id is distinct from new.id;
    if taken >= coalesce(slot.capacity, 1) then
      raise exception using errcode = '23505', message = 'mentoring_slot_full';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists verify_mentoring_booking_mode on public.bookings;
create trigger verify_mentoring_booking_mode
  before insert or update of status, mentor, date, hour on public.bookings
  for each row execute function public.verify_mentoring_booking_mode();

-- 시간 편성 저장: 동시 신청 인원도 함께 저장한다.
-- 1:1 칸은 capacity를 넣지 않고 비교해서, 예전 앱이 보낸 값과도 그대로 맞는다
create or replace function public.save_mentoring_availability(p_mentor text, p_changes jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  change record;
  saved jsonb;
  project_id text;
  next_capacity smallint;
begin
  for change in
    select (item->>'date')::date as slot_date, (item->>'hour')::smallint as slot_hour,
      item->'before' as previous_settings, item->'after' as next_settings
    from jsonb_array_elements(p_changes) as items(item)
    order by 1, 2
  loop
    select jsonb_build_object('project', a.project, 'in_person', a.in_person, 'remote', a.remote)
        || case when a.capacity > 1 then jsonb_build_object('capacity', a.capacity) else '{}'::jsonb end
      into saved
      from public.availability as a
      where a.mentor = p_mentor and a.date = change.slot_date and a.hour = change.slot_hour
      for update;
    saved := coalesce(saved, 'null'::jsonb);

    if saved = change.next_settings then
      continue;
    end if;
    if saved is distinct from change.previous_settings or exists (
      select 1 from public.bookings as b
      where b.mentor = p_mentor and b.date = change.slot_date and b.hour = change.slot_hour
        and b.status in ('requested', 'confirmed')
    ) then
      raise exception using errcode = '23514', message = 'mentoring_slot_changed';
    end if;

    project_id := change.next_settings->>'project';
    if project_id is not null and project_id is distinct from (saved->>'project') then
      perform 1 from public.mentor_projects as p
        where p.id = project_id and p.mentor = p_mentor and p.status = 'active'
        for share;
      if not found then
        raise exception using errcode = '23514', message = 'mentoring_slot_changed';
      end if;
    end if;

    next_capacity := least(10, greatest(1, coalesce((change.next_settings->>'capacity')::smallint, 1)));

    if change.next_settings = 'null'::jsonb then
      delete from public.availability
        where mentor = p_mentor and date = change.slot_date and hour = change.slot_hour;
    elsif saved = 'null'::jsonb then
      insert into public.availability (mentor, date, hour, project, in_person, remote, capacity)
        values (p_mentor, change.slot_date, change.slot_hour, project_id,
          (change.next_settings->>'in_person')::boolean, (change.next_settings->>'remote')::boolean, next_capacity);
    else
      update public.availability
        set project = project_id, in_person = (change.next_settings->>'in_person')::boolean,
          remote = (change.next_settings->>'remote')::boolean, capacity = next_capacity
        where mentor = p_mentor and date = change.slot_date and hour = change.slot_hour;
    end if;
  end loop;
end;
$$;

revoke all on function public.save_mentoring_availability(text, jsonb) from public, anon, authenticated;
grant execute on function public.save_mentoring_availability(text, jsonb) to service_role;

commit;

-- ===== mentor_slot_split.sql =====
-- 1:1 시간 나누기: 한 시간 칸을 30분×2 · 20분×3 · 15분×4로 나눠 한 사람씩 받는다
-- 멘토가 일정 탭에서 칸마다 '진행'을 고른다: 1:1 한 시간 / 1:1 나누기 / 그룹(동시 진행)
-- mentor_slot_capacity.sql 다음에 실행한다. 새 앱 버전을 배포하기 전에 실행하고, 다시 실행해도 된다.
begin;

alter table public.availability
  add column if not exists split smallint not null default 1;
alter table public.bookings
  add column if not exists minute smallint not null default 0,
  add column if not exists minutes smallint not null default 60;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'availability_split_range') then
    alter table public.availability add constraint availability_split_range check (split between 1 and 4);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'bookings_minute_range') then
    alter table public.bookings add constraint bookings_minute_range check (minute between 0 and 59 and minutes between 5 and 60 and minute + minutes <= 60);
  end if;
end;
$$;

-- 신청을 저장하기 전에 칸을 잠그고 확인한다
-- 1) 새 신청: 열린 칸인지, 프로젝트와 방식이 맞는지, 나눈 칸이면 시작 분·길이가 맞는지
-- 2) 진행 중이 되는 신청: 나눈 칸이면 그 시간이 비었는지, 아니면 정원이 남았는지
create or replace function public.verify_mentoring_booking_mode()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  slot public.availability%rowtype;
  taken integer;
  parts smallint;
begin
  if tg_op = 'UPDATE' and (
    new.status not in ('requested', 'confirmed')
    or (old.status in ('requested', 'confirmed') and old.mentor = new.mentor and old.date = new.date and old.hour = new.hour and old.minute = new.minute)
  ) then
    return new;
  end if;

  select a.* into slot
    from public.availability as a
    where a.mentor = new.mentor and a.date = new.date and a.hour = new.hour
    for update;

  if tg_op = 'INSERT' and (not found or slot.project is distinct from new.project or (case new.meeting_mode
    when 'in_person' then not slot.in_person
    when 'remote' then not slot.remote
    else slot.in_person or slot.remote
  end)) then
    raise exception using errcode = '23514', message = 'mentoring_slot_changed';
  end if;

  parts := coalesce(slot.split, 1);
  -- 나눈 칸: 시작 분이 나눈 경계에 있고 길이가 맞아야 한다. 나누지 않은 칸은 정각 한 시간
  if found and tg_op = 'INSERT' and (
    (parts > 1 and (new.minutes <> 60 / parts or new.minute % (60 / parts) <> 0))
    or (parts <= 1 and (new.minute <> 0 or new.minutes <> 60))
  ) then
    raise exception using errcode = '23514', message = 'mentoring_slot_changed';
  end if;

  if new.status in ('requested', 'confirmed') then
    if parts > 1 then
      perform 1 from public.bookings as b
        where b.mentor = new.mentor and b.date = new.date and b.hour = new.hour and b.minute = new.minute
          and b.status in ('requested', 'confirmed') and b.id is distinct from new.id;
      if found then
        raise exception using errcode = '23505', message = 'mentoring_slot_full';
      end if;
    else
      select count(*) into taken
        from public.bookings as b
        where b.mentor = new.mentor and b.date = new.date and b.hour = new.hour
          and b.status in ('requested', 'confirmed') and b.id is distinct from new.id;
      if taken >= coalesce(slot.capacity, 1) then
        raise exception using errcode = '23505', message = 'mentoring_slot_full';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists verify_mentoring_booking_mode on public.bookings;
create trigger verify_mentoring_booking_mode
  before insert or update of status, mentor, date, hour, minute on public.bookings
  for each row execute function public.verify_mentoring_booking_mode();

-- 시간 편성 저장: 그룹 인원과 1:1 나누기 칸 수도 함께 저장한다.
-- 기본값(1)은 넣지 않고 비교해서, 예전 앱이 보낸 값과도 그대로 맞는다
create or replace function public.save_mentoring_availability(p_mentor text, p_changes jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  change record;
  saved jsonb;
  project_id text;
  next_capacity smallint;
  next_split smallint;
begin
  for change in
    select (item->>'date')::date as slot_date, (item->>'hour')::smallint as slot_hour,
      item->'before' as previous_settings, item->'after' as next_settings
    from jsonb_array_elements(p_changes) as items(item)
    order by 1, 2
  loop
    select jsonb_build_object('project', a.project, 'in_person', a.in_person, 'remote', a.remote)
        || case when a.capacity > 1 then jsonb_build_object('capacity', a.capacity) else '{}'::jsonb end
        || case when a.split > 1 then jsonb_build_object('split', a.split) else '{}'::jsonb end
      into saved
      from public.availability as a
      where a.mentor = p_mentor and a.date = change.slot_date and a.hour = change.slot_hour
      for update;
    saved := coalesce(saved, 'null'::jsonb);

    if saved = change.next_settings then
      continue;
    end if;
    if saved is distinct from change.previous_settings or exists (
      select 1 from public.bookings as b
      where b.mentor = p_mentor and b.date = change.slot_date and b.hour = change.slot_hour
        and b.status in ('requested', 'confirmed')
    ) then
      raise exception using errcode = '23514', message = 'mentoring_slot_changed';
    end if;

    project_id := change.next_settings->>'project';
    if project_id is not null and project_id is distinct from (saved->>'project') then
      perform 1 from public.mentor_projects as p
        where p.id = project_id and p.mentor = p_mentor and p.status = 'active'
        for share;
      if not found then
        raise exception using errcode = '23514', message = 'mentoring_slot_changed';
      end if;
    end if;

    next_split := least(4, greatest(1, coalesce((change.next_settings->>'split')::smallint, 1)));
    -- 나눈 칸은 한 사람씩이라 그룹 인원을 쓰지 않는다
    next_capacity := case when next_split > 1 then 1
      else least(10, greatest(1, coalesce((change.next_settings->>'capacity')::smallint, 1))) end;

    if change.next_settings = 'null'::jsonb then
      delete from public.availability
        where mentor = p_mentor and date = change.slot_date and hour = change.slot_hour;
    elsif saved = 'null'::jsonb then
      insert into public.availability (mentor, date, hour, project, in_person, remote, capacity, split)
        values (p_mentor, change.slot_date, change.slot_hour, project_id,
          (change.next_settings->>'in_person')::boolean, (change.next_settings->>'remote')::boolean, next_capacity, next_split);
    else
      update public.availability
        set project = project_id, in_person = (change.next_settings->>'in_person')::boolean,
          remote = (change.next_settings->>'remote')::boolean, capacity = next_capacity, split = next_split
        where mentor = p_mentor and date = change.slot_date and hour = change.slot_hour;
    end if;
  end loop;
end;
$$;

revoke all on function public.save_mentoring_availability(text, jsonb) from public, anon, authenticated;
grant execute on function public.save_mentoring_availability(text, jsonb) to service_role;

commit;

-- ===== mentor_slot_place.sql =====
-- 시간별 대면 장소: 멘토가 일정 탭에서 시간을 열 때 대면 장소도 고른다 (14일은 A, 15일은 B처럼)
-- 참가자는 그 시간을 고르면 그 장소로 안내받는다. 정하지 않은 시간은 회차 장소나 참가자 선택을 따른다.
-- mentor_slot_split.sql 다음에 실행한다. 새 앱 버전을 배포하기 전에 실행하고, 다시 실행해도 된다.
begin;

alter table public.availability
  add column if not exists place text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'availability_place_length') then
    alter table public.availability add constraint availability_place_length check (place is null or char_length(place) <= 120);
  end if;
end;
$$;

-- 시간 편성 저장: 그룹 인원, 1:1 나누기 칸 수, 시간별 대면 장소도 함께 저장한다.
-- 기본값(1)은 넣지 않고 비교해서, 예전 앱이 보낸 값과도 그대로 맞는다
create or replace function public.save_mentoring_availability(p_mentor text, p_changes jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  change record;
  saved jsonb;
  project_id text;
  next_capacity smallint;
  next_split smallint;
  next_place text;
begin
  for change in
    select (item->>'date')::date as slot_date, (item->>'hour')::smallint as slot_hour,
      item->'before' as previous_settings, item->'after' as next_settings
    from jsonb_array_elements(p_changes) as items(item)
    order by 1, 2
  loop
    select jsonb_build_object('project', a.project, 'in_person', a.in_person, 'remote', a.remote)
        || case when a.capacity > 1 then jsonb_build_object('capacity', a.capacity) else '{}'::jsonb end
        || case when a.split > 1 then jsonb_build_object('split', a.split) else '{}'::jsonb end
        || case when a.in_person and nullif(btrim(a.place), '') is not null then jsonb_build_object('place', a.place) else '{}'::jsonb end
      into saved
      from public.availability as a
      where a.mentor = p_mentor and a.date = change.slot_date and a.hour = change.slot_hour
      for update;
    saved := coalesce(saved, 'null'::jsonb);

    if saved = change.next_settings then
      continue;
    end if;
    if saved is distinct from change.previous_settings or exists (
      select 1 from public.bookings as b
      where b.mentor = p_mentor and b.date = change.slot_date and b.hour = change.slot_hour
        and b.status in ('requested', 'confirmed')
    ) then
      raise exception using errcode = '23514', message = 'mentoring_slot_changed';
    end if;

    project_id := change.next_settings->>'project';
    if project_id is not null and project_id is distinct from (saved->>'project') then
      perform 1 from public.mentor_projects as p
        where p.id = project_id and p.mentor = p_mentor and p.status = 'active'
        for share;
      if not found then
        raise exception using errcode = '23514', message = 'mentoring_slot_changed';
      end if;
    end if;

    next_split := least(4, greatest(1, coalesce((change.next_settings->>'split')::smallint, 1)));
    -- 나눈 칸은 한 사람씩이라 그룹 인원을 쓰지 않는다
    next_capacity := case when next_split > 1 then 1
      else least(10, greatest(1, coalesce((change.next_settings->>'capacity')::smallint, 1))) end;
    -- 대면 장소는 대면이 열린 칸에만, 120자까지
    next_place := case when (change.next_settings->>'in_person')::boolean
      then left(nullif(btrim(change.next_settings->>'place'), ''), 120) end;

    if change.next_settings = 'null'::jsonb then
      delete from public.availability
        where mentor = p_mentor and date = change.slot_date and hour = change.slot_hour;
    elsif saved = 'null'::jsonb then
      insert into public.availability (mentor, date, hour, project, in_person, remote, capacity, split, place)
        values (p_mentor, change.slot_date, change.slot_hour, project_id,
          (change.next_settings->>'in_person')::boolean, (change.next_settings->>'remote')::boolean, next_capacity, next_split, next_place);
    else
      update public.availability
        set project = project_id, in_person = (change.next_settings->>'in_person')::boolean,
          remote = (change.next_settings->>'remote')::boolean, capacity = next_capacity, split = next_split,
          place = next_place
        where mentor = p_mentor and date = change.slot_date and hour = change.slot_hour;
    end if;
  end loop;
end;
$$;

revoke all on function public.save_mentoring_availability(text, jsonb) from public, anon, authenticated;
grant execute on function public.save_mentoring_availability(text, jsonb) to service_role;

commit;

-- ===== mentor_documents_kind.sql =====
-- 자료함 구분: 설정 탭 자료함을 '개인자료'(이력서·회사 소개서·사업자등록증)와
-- '멘토 콘텐츠'(가이드·템플릿·강의 자료)로 나눈다. 예전 서류는 모두 개인자료가 된다.
-- mentor_documents.sql 다음에 실행한다. 여러 번 실행해도 된다.
begin;

alter table public.mentor_documents
  add column if not exists kind text not null default 'personal';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'mentor_documents_kind_check') then
    alter table public.mentor_documents add constraint mentor_documents_kind_check check (kind in ('personal', 'content'));
  end if;
end $$;

create index if not exists mentor_documents_mentor_kind_idx on public.mentor_documents (mentor, kind, created_at);

commit;

notify pgrst, 'reload schema';

-- ===== site_admin.sql =====
begin;

create table if not exists public.site_visits (
  id bigint generated always as identity primary key,
  visitor text not null check (char_length(visitor) <= 40),
  who text check (char_length(who) <= 160),
  path text not null check (char_length(path) <= 300),
  referrer text not null default '' check (char_length(referrer) <= 200),
  device text not null default '' check (char_length(device) <= 40),
  country text not null default '' check (char_length(country) <= 8),
  created_at timestamptz not null default now()
);

create index if not exists site_visits_created_idx on public.site_visits (created_at desc);
create index if not exists site_visits_visitor_idx on public.site_visits (visitor, created_at desc);

alter table public.site_visits enable row level security;
revoke all on table public.site_visits from public, anon, authenticated;
grant select, insert, update, delete on table public.site_visits to service_role;

-- 멘토 숨김, 행사 숨김·안내 기간 (코드에 적힌 값 위에 덮어쓴다), 관리자가 기업 정보를 고친 때
create table if not exists public.site_overrides (
  kind text not null check (kind in ('mentor', 'event', 'company')),
  key text not null check (char_length(key) <= 160),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (kind, key)
);

alter table public.site_overrides enable row level security;
revoke all on table public.site_overrides from public, anon, authenticated;
grant select, insert, update, delete on table public.site_overrides to service_role;

commit;

notify pgrst, 'reload schema';

-- 방문 기록은 90일만 둔다 (현황판은 최근 30일만 본다). 매일 새벽 3시 17분(UTC)에 지운다.
-- 같은 이름으로 다시 실행하면 일정만 바뀐다.
create extension if not exists pg_cron;
select cron.schedule('site-visits-cleanup', '17 3 * * *', $$ delete from public.site_visits where created_at < now() - interval '90 days' $$);

-- ===== event_survey.sql =====
-- 행사 설문 (사이트에서 직접 받는 답). 행사 · 브라우저(익명 번호)마다 한 줄, 다시 보내면 고친다.
-- 이름 · 연락처는 묻지 않는다. 서버(service_role)만 읽고 쓴다. 여러 번 실행해도 된다.
begin;

create table if not exists public.event_survey_responses (
  event text not null check (char_length(event) <= 120),
  visitor text not null check (char_length(visitor) <= 40),
  answers jsonb not null default '{}'::jsonb check (pg_column_size(answers) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event, visitor)
);

create index if not exists event_survey_responses_updated_idx on public.event_survey_responses (updated_at desc);

alter table public.event_survey_responses enable row level security;
revoke all on table public.event_survey_responses from public, anon, authenticated;
grant select, insert, update, delete on table public.event_survey_responses to service_role;

commit;

notify pgrst, 'reload schema';

-- ===== mentor_passwords.sql =====
-- 사이트 관리에서 정한 멘토 로그인 비밀번호. 원래 글자는 없고 scrypt로 바꾼 값만 둔다.
-- 여기 값이 있으면 Vercel 설정(MENTOR_LOGIN_PASSWORD_…)보다 먼저 쓴다. 서버(service_role)만 읽고 쓴다. 여러 번 실행해도 된다.
begin;

create table if not exists public.mentor_passwords (
  mentor text primary key check (char_length(mentor) <= 80),
  hash text not null check (char_length(hash) <= 200),
  updated_at timestamptz not null default now()
);

alter table public.mentor_passwords enable row level security;
revoke all on table public.mentor_passwords from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_passwords to service_role;

commit;

notify pgrst, 'reload schema';

-- ===== mentor_network.sql =====
-- 연결 기록: 운영자 · 멘토가 직접 적는 소개 기록 + PMF 회원의 '연결 기록 공개' 동의.
-- 나머지 연결 기록(행사 신청 · 멘토링 · 프로젝트 · 고객관리 · PMF 인터뷰)은 이미 있는 표에서 계산한다.

create table if not exists public.mentor_network_links (
  id uuid primary key,
  -- 사람은 소문자 이메일, 멘토는 'mentor:<slug>'
  a text not null check (char_length(a) between 3 and 160),
  b text not null check (char_length(b) between 3 and 160),
  -- 소개한 사람: 이메일 · 'mentor:<slug>' · 또는 이름 (없으면 빈칸)
  via text not null default '' check (char_length(via) <= 160),
  note text not null default '' check (char_length(note) <= 500),
  -- 적은 사람: 'admin' 또는 멘토 slug
  by text not null check (char_length(by) between 1 and 80),
  created_at timestamptz not null default now(),
  check (a <> b)
);
create index if not exists mentor_network_links_a_idx on public.mentor_network_links (a);
create index if not exists mentor_network_links_b_idx on public.mentor_network_links (b);

alter table public.mentor_network_links enable row level security;
revoke all on table public.mentor_network_links from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_network_links to service_role;

-- 회원끼리 연결 기록을 보여 줄지 (본인이 켠다, 처음에는 끔)
alter table public.mentor_pmf_members add column if not exists share_history boolean not null default false;

-- 정부지원사업 자동 갱신 (supabase/support_feed.sql)
create table if not exists public.support_feed (
  id text primary key check (id = 'current'),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.support_feed enable row level security;
revoke all on table public.support_feed from public, anon, authenticated;
grant select, insert, update, delete on table public.support_feed to service_role;

notify pgrst, 'reload schema';

-- PMF 쇼룸: 창업자가 올린 아이디어 상세페이지와, 회원이 PMF 세 질문에 답한 경험 응답.
-- 사이트 서버(service_role)만 읽고 쓴다. owner는 이메일이 아닌 해시된 계정 키.
begin;

create table if not exists public.pmf_show_posts (
  id text primary key,
  owner text not null,
  status text not null default 'pending' check (status in ('pending', 'public', 'hidden')),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pmf_show_posts_owner on public.pmf_show_posts (owner);

create table if not exists public.pmf_show_responses (
  post text not null references public.pmf_show_posts (id) on delete cascade,
  owner text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (post, owner)
);

alter table public.pmf_show_posts enable row level security;
alter table public.pmf_show_responses enable row level security;
revoke all on table public.pmf_show_posts, public.pmf_show_responses from public, anon, authenticated;
grant select, insert, update, delete on table public.pmf_show_posts, public.pmf_show_responses to service_role;

commit;

notify pgrst, 'reload schema';

-- 행사 멘토 신청. 기존 행과 번호를 그대로 두고, 변경 시에만 번호와 배정 상태를 기록한다.
begin;
create index if not exists mentor_inquiries_event_order
  on public.mentor_inquiries ((details->>'event'), created_at, id);

create or replace function public.commit_event_requests(p_event text, p_before jsonb, p_changes jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  snapshot jsonb;
  expected jsonb;
  item public.mentor_inquiries;
begin
  if nullif(p_event, '') is null or jsonb_typeof(p_before) is distinct from 'array'
     or jsonb_typeof(p_changes) is distinct from 'array' then
    raise exception 'Invalid event request';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_event, 0));
  perform 1 from public.mentor_inquiries where details->>'event' = p_event for update;
  select jsonb_agg(to_jsonb(q) order by q.id) into snapshot
    from public.mentor_inquiries q where details->>'event' = p_event;
  select jsonb_agg(to_jsonb(q) order by q.id) into expected
    from jsonb_populate_recordset(null::public.mentor_inquiries, p_before) q;
  if snapshot is distinct from expected then return false; end if;

  for item in select * from jsonb_populate_recordset(null::public.mentor_inquiries, p_changes) loop
    if (item.details->>'event') is distinct from p_event then raise exception 'Event mismatch'; end if;
    update public.mentor_inquiries set mentor = item.mentor, status = item.status,
      details = item.details, note = item.note
      where id = item.id and details->>'event' = p_event
        and (details->>'ticket' is null or details->>'ticket' = item.details->>'ticket');
    if not found then
      insert into public.mentor_inquiries (id, mentor, kind, name, organization, email, phone, message, status, created_at, details, note)
        values (item.id, item.mentor, item.kind, item.name, item.organization, item.email,
          item.phone, item.message, item.status, item.created_at, item.details, item.note);
    end if;
  end loop;
  return true;
end;
$$;
revoke all on function public.commit_event_requests(text,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.commit_event_requests(text,jsonb,jsonb) to service_role;
commit;

-- 지원사업 검색 기록: 날짜와 검색어마다 한 줄. 결과 수와 횟수만 센다.
-- 누가 찾았는지는 남기지 않는다 (방문자 번호 · 로그인 · IP · 시각 없음).
begin;

create table if not exists public.support_searches (
  day date not null,
  words text not null check (char_length(words) between 1 and 40),
  found integer not null check (found >= 0),
  times integer not null default 1 check (times > 0),
  primary key (day, words)
);

alter table public.support_searches enable row level security;
revoke all on table public.support_searches from public, anon, authenticated;
grant select, insert, update, delete on table public.support_searches to service_role;

create or replace function public.record_support_search(p_words text, p_found integer)
returns void language sql security invoker set search_path = '' as $$
  insert into public.support_searches as s (day, words, found)
  values ((now() at time zone 'Asia/Seoul')::date, p_words, p_found)
  on conflict (day, words) do update set times = s.times + 1, found = excluded.found;
$$;
revoke all on function public.record_support_search(text, integer) from public, anon, authenticated;
grant execute on function public.record_support_search(text, integer) to service_role;

commit;

notify pgrst, 'reload schema';

-- 90일만 둔다. 매일 새벽 3시 27분(UTC)에 지운다. 같은 이름으로 다시 실행하면 일정만 바뀐다.
create extension if not exists pg_cron;
select cron.schedule('support-searches-cleanup', '27 3 * * *', $$ delete from public.support_searches where day < (now() at time zone 'Asia/Seoul')::date - 90 $$);

-- 콘텐츠 조회수: 지원사업, 투자사, 프로그램, 커뮤니티 글, 멘토마다 한 줄.
-- 같은 브라우저가 같은 날 같은 것을 다시 열면 세지 않는다. 그 표시는 되돌릴 수 없는 값으로만 이틀 동안 둔다.
begin;

create table if not exists public.content_views (
  item text primary key check (char_length(item) between 3 and 80),
  views integer not null default 0 check (views >= 0)
);
create table if not exists public.content_view_marks (
  mark text primary key check (char_length(mark) = 43),
  day date not null default (now() at time zone 'Asia/Seoul')::date
);
create index if not exists content_view_marks_day on public.content_view_marks (day);

alter table public.content_views enable row level security;
alter table public.content_view_marks enable row level security;
revoke all on table public.content_views, public.content_view_marks from public, anon, authenticated;
grant select, insert, update, delete on table public.content_views, public.content_view_marks to service_role;

-- 처음 여는 것이면 1을 더하고, 지금까지의 조회수를 돌려준다
create or replace function public.record_content_view(p_item text, p_mark text)
returns integer language plpgsql security invoker set search_path = '' as $$
declare total integer;
begin
  insert into public.content_view_marks (mark) values (p_mark) on conflict do nothing;
  if found then
    insert into public.content_views as v (item, views) values (p_item, 1)
    on conflict (item) do update set views = v.views + 1 returning v.views into total;
  else
    select v.views into total from public.content_views v where v.item = p_item;
  end if;
  return coalesce(total, 0);
end;
$$;
revoke all on function public.record_content_view(text, text) from public, anon, authenticated;
grant execute on function public.record_content_view(text, text) to service_role;

commit;

notify pgrst, 'reload schema';

-- 표시는 이틀만 둔다. 매일 새벽 3시 37분(UTC)에 지운다. 같은 이름으로 다시 실행하면 일정만 바뀐다.
create extension if not exists pg_cron;
select cron.schedule('content-view-marks-cleanup', '37 3 * * *', $$ delete from public.content_view_marks where day < (now() at time zone 'Asia/Seoul')::date - 1 $$);
