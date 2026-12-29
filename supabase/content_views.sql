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
