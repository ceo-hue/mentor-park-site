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
