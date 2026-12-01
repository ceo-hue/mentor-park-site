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
