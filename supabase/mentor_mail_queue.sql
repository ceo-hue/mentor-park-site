-- 예약 메일: 정한 시각에 나갈 메일과 멘토링 전날 알림.
-- 5분마다 사이트의 /api/mentoring/mail-tick 을 불러 때가 된 메일을 보낸다 (pg_cron + pg_net).

create table if not exists public.mentor_mail_queue (
  id uuid primary key,
  mentor text not null,
  source text not null check (source in ('invite', 'extra', 'report', 'notice', 'campaign', 'reminder')),
  label text not null default '' check (char_length(label) <= 200),
  to_email text not null check (char_length(to_email) between 3 and 200),
  subject text not null default '' check (char_length(subject) <= 300),
  -- 예약할 때 만든 메일 본문. 보낼 때 새로 만드는 메일(전날 알림·보고)은 비어 있다
  html text not null default '',
  attachments jsonb not null default '[]'::jsonb,
  reply_to text not null default '',
  send_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'sending', 'sent', 'failed', 'cancelled')),
  error text not null default '' check (char_length(error) <= 500),
  tries int not null default 0,
  -- 보낸 뒤 남길 기록 (예약 메일 기록, 고객 기록)
  effects jsonb not null default '[]'::jsonb,
  -- 보낼 때 최신 정보로 만드는 메일
  job jsonb,
  -- 같은 알림을 두 번 만들지 않게
  dedupe text unique,
  batch text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists mentor_mail_queue_due on public.mentor_mail_queue (send_at) where status = 'scheduled';
create index if not exists mentor_mail_queue_mentor on public.mentor_mail_queue (mentor, send_at desc);

-- 멘토별 자동 메일 설정 (멘토링 전날 알림)
create table if not exists public.mentor_mail_settings (
  mentor text primary key,
  reminder boolean not null default true,
  reminder_hour int not null default 9 check (reminder_hour between 6 and 22),
  sms boolean not null default true,
  updated_at timestamptz not null default now()
);

-- 예전에 만든 표에도 문자 켜기·끄기 열을 더한다
alter table public.mentor_mail_settings add column if not exists sms boolean not null default true;

alter table public.mentor_mail_queue enable row level security;
alter table public.mentor_mail_settings enable row level security;
revoke all on table public.mentor_mail_queue, public.mentor_mail_settings from public, anon, authenticated;
grant select, insert, update, delete on table public.mentor_mail_queue, public.mentor_mail_settings to service_role;

-- 5분마다 발송 확인 (같은 이름이면 바꿔 단다)
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('mentoring-mail-tick', '*/5 * * * *', $$ select net.http_get(url := 'https://onairplanet.com/api/mentoring/mail-tick', timeout_milliseconds := 60000) $$);

notify pgrst, 'reload schema';
