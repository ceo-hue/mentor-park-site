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
