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
