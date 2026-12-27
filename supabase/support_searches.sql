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
