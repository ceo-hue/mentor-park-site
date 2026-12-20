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
