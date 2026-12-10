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
