-- 회차별 그룹: 신청 한도를 묶음마다 센다.
--   팀(그룹에 round가 없음): 1인당 group_pick개 (예전 방식 그룹도 여기에 든다)
--   회차 시간대 그룹(round = 회차 번호): 그 회차에서 1인당 하나
-- 정원·중복 확인은 그대로다. mentor_group_mentoring.sql 다음에 실행한다.
create or replace function public.mentor_group_signup_check() returns trigger
language plpgsql as $$
declare
  p public.mentor_projects%rowtype;
  cap integer;
  r text;
  lim integer;
  taken integer;
  mine integer;
begin
  if new.status <> 'confirmed' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'confirmed' and old.group_id = new.group_id then
    return new;
  end if;
  select * into p from public.mentor_projects where id = new.project for update;
  if not found then
    raise exception 'mentoring_group_missing';
  end if;
  select (g ->> 'capacity')::integer, coalesce(g ->> 'round', '') into cap, r
    from jsonb_array_elements(coalesce(p.groups, '[]'::jsonb)) g
    where g ->> 'id' = new.group_id;
  if cap is null then
    raise exception 'mentoring_group_missing';
  end if;
  if exists (
    select 1 from public.mentor_group_signups
    where project = new.project and group_id = new.group_id and lower(email) = lower(new.email) and status = 'confirmed' and id <> new.id
  ) then
    raise exception 'mentoring_group_dup';
  end if;
  select count(*) into taken from public.mentor_group_signups
    where project = new.project and group_id = new.group_id and status = 'confirmed' and id <> new.id;
  if taken >= cap then
    raise exception 'mentoring_group_full';
  end if;
  lim := case when r = '' then p.group_pick else 1 end;
  select count(*) into mine from public.mentor_group_signups s
    where s.project = new.project and lower(s.email) = lower(new.email) and s.status = 'confirmed' and s.id <> new.id
      and coalesce((
        select g2 ->> 'round' from jsonb_array_elements(coalesce(p.groups, '[]'::jsonb)) g2 where g2 ->> 'id' = s.group_id
      ), '') = r;
  if mine >= lim then
    raise exception 'mentoring_group_limit';
  end if;
  return new;
end;
$$;
