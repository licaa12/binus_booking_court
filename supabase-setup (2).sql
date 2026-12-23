-- BINUS Multifunction Court — Supabase / PostgreSQL setup (v7)
-- NOT connected to the demo front end. The localStorage demo does not use this file.
-- Run in the Supabase SQL editor. Enable pg_cron first: Database > Extensions.
-- All times are Asia/Jakarta (WIB). Server-side timestamps use now().
--
-- What v6 adds (all enforced in the database, not only in the browser):
--   * Sports bookings are exactly 1 hour; Multifunction Court bookings are 1-3 whole hours.
--   * Maximum 300 minutes (5 hours) per account per calendar date (WIB), incl. extensions and completed time.
--   * One shared court: a GiST exclusion constraint blocks overlapping active bookings across ALL facilities.
--   * Mandatory admin cancellation reason (cancel_booking_admin).
--   * Booking extensions for the owner of a checked-in booking (extend_booking) + extension history.
--   * 'Completed' status, 30-minute "ending soon" reminder and automatic completion (process_bookings).
--   * v7: user-facing validation messages (capacity, required, slot taken, limits) are raised by the database too,
--     and dashboard statistics / filtered lists come from the same predicate (booking_matches), so cards and lists agree.
--   * Direct writes to bookings are revoked; every change goes through security-definer functions,
--     and a BEFORE trigger re-checks the rules for any writer (defence in depth).

create extension if not exists pgcrypto;
create extension if not exists pg_cron;

-- ---------------------------------------------------------------------------
-- Tables (safe to re-run; existing data is kept)
-- ---------------------------------------------------------------------------

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  role text not null default 'user' check (role in ('user','admin')),
  user_type text not null default 'Student' check (user_type in ('Student','Lecturer','Staff','Administrator')),
  student_id text,
  created_at timestamptz not null default now()
);
alter table profiles add column if not exists phone text;
alter table profiles add column if not exists department text;

create table if not exists facilities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  icon text,
  description text,
  capacity int not null check (capacity > 0),
  opens time not null default '07:00',
  closes time not null default '21:00',
  available boolean not null default true,
  requires_approval boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  facility_id uuid not null references facilities(id),
  category text not null check (category in ('Sports','Other Activities')),
  title text not null,
  description text,
  purpose text,
  participants int not null check (participants > 0),
  booking_date date not null,
  start_time time not null,
  end_time time not null,
  starts_at timestamptz generated always as ((booking_date + start_time) at time zone 'Asia/Jakarta') stored,
  ends_at timestamptz generated always as ((booking_date + end_time) at time zone 'Asia/Jakarta') stored,
  status text not null default 'Approved',
  hold_expires_at timestamptz,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references profiles(id),
  rejection_reason text,
  checked_in_at timestamptz,
  checkin_method text check (checkin_method in ('self','admin')),
  verified_by uuid references profiles(id),
  no_show_at timestamptz,
  released_from timestamptz,
  notified_open boolean not null default false,
  notified_reminder boolean not null default false,
  notified_noshow boolean not null default false,
  check (end_time > start_time)
);

-- v6 columns
alter table bookings add column if not exists original_end_time time;
alter table bookings add column if not exists extension_count int not null default 0;
alter table bookings add column if not exists cancellation_reason text;
alter table bookings add column if not exists cancelled_by uuid references profiles(id);
alter table bookings add column if not exists cancelled_at timestamptz;
alter table bookings add column if not exists released_to timestamptz;
alter table bookings add column if not exists completed_at timestamptz;
alter table bookings add column if not exists ending_notified_for timestamptz;   -- the ends_at value the 30-min reminder was sent for
alter table bookings add column if not exists notified_completed boolean not null default false;
update bookings set original_end_time = end_time where original_end_time is null;

-- 'Completed' status
alter table bookings drop constraint if exists bookings_status_check;
alter table bookings add constraint bookings_status_check
  check (status in ('Pending Approval','Approved','Rejected','Cancelled','Expired','Checked-in','No-show','Completed'));

create index if not exists bookings_user_idx on bookings(user_id);
create index if not exists bookings_date_idx on bookings(booking_date);
create index if not exists bookings_status_idx on bookings(status);
create index if not exists bookings_user_date_idx on bookings(user_id, booking_date);

-- One physical court: no two active bookings may overlap, whatever the facility/category.
-- This also covers extensions (an extension is an UPDATE of end_time and is checked by the same constraint).
-- Completed / Cancelled / Rejected / No-show bookings no longer block the court.
alter table bookings drop constraint if exists bookings_no_overlap;
alter table bookings add constraint bookings_no_overlap
  exclude using gist (tstzrange(starts_at, ends_at, '[)') with &&)
  where (status in ('Pending Approval','Approved','Checked-in'));

create table if not exists booking_extensions (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id) on delete cascade,
  extended_by uuid not null references profiles(id),
  original_end time not null,
  new_end time not null,
  minutes int not null check (minutes > 0),
  created_at timestamptz not null default now()
);
create index if not exists booking_extensions_booking_idx on booking_extensions(booking_id);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now(),
  read boolean not null default false
);
alter table notifications add column if not exists kind text not null default 'info';   -- 'info' | 'expiry'

create table if not exists audit_log (
  id uuid primary key default gen_random_uuid(),
  actor uuid references profiles(id),
  action text not null,
  booking_id uuid references bookings(id) on delete set null,
  detail text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, email, role, user_type)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    'user',
    coalesce(new.raw_user_meta_data->>'user_type', 'Student')
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function handle_new_user();

-- Prevent role escalation by non-admins.
create or replace function prevent_role_escalation() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role <> old.role and not is_admin() then
    raise exception 'Only administrators can change roles';
  end if;
  return new;
end $$;

drop trigger if exists profiles_protect on profiles;
create trigger profiles_protect before update on profiles
for each row execute function prevent_role_escalation();

-- Minutes of a user's day that count toward the 300-minute allowance.
--   counts: Pending Approval, Approved, Checked-in, Completed (extensions are part of end_time)
--   a Cancelled booking that had been checked in keeps the time that was actually used
--   does not count: Rejected, Expired, No-show and unused Cancelled bookings
-- Intentionally NOT stable: it must see rows committed by a concurrent transaction after the advisory lock is granted.
create or replace function counted_minutes(p_user uuid, p_date date, p_ignore uuid default null)
returns int language sql security definer set search_path = public as $$
  select coalesce(sum(
    case
      when status in ('Pending Approval','Approved','Checked-in','Completed')
        then extract(epoch from (ends_at - starts_at)) / 60
      when status = 'Cancelled' and checked_in_at is not null
        then greatest(0, extract(epoch from (least(ends_at, coalesce(cancelled_at, ends_at)) - starts_at)) / 60)
      else 0
    end), 0)::int
  from bookings
  where user_id = p_user and booking_date = p_date and (p_ignore is null or id <> p_ignore);
$$;

-- Daily allowance of the signed-in user (for the booking page progress bar).
create or replace function my_daily_allowance(p_date date)
returns table (limit_minutes int, reserved_minutes int, remaining_minutes int)
language sql security definer set search_path = public as $$
  select 300, counted_minutes(auth.uid(), p_date), greatest(0, 300 - counted_minutes(auth.uid(), p_date));
$$;

-- Shared court schedule for one date (every signed-in user may see availability; no private details).
create or replace function court_schedule(p_date date)
returns table (booking_id uuid, facility_name text, start_time time, end_time time, status text, booked_by text)
language sql stable security definer set search_path = public as $$
  select b.id, f.name, b.start_time, b.end_time, b.status, p.full_name
  from bookings b join facilities f on f.id = b.facility_id join profiles p on p.id = b.user_id
  where auth.uid() is not null and b.booking_date = p_date
    and b.status in ('Pending Approval','Approved','Checked-in')
  order by b.start_time;
$$;

-- ---------------------------------------------------------------------------
-- Rule guard: runs for EVERY insert/update on bookings, whoever the writer is.
-- ---------------------------------------------------------------------------

create or replace function bookings_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  f facilities;
  v_mins int;
  v_max int;
begin
  select * into f from facilities where id = new.facility_id;

  if tg_op = 'INSERT' then
    if new.status not in ('Pending Approval','Approved') then
      raise exception 'New bookings must start as Pending Approval or Approved';
    end if;
    if new.participants > f.capacity then
      raise exception 'Maximum capacity for this facility is % participants.', f.capacity;
    end if;
    new.original_end_time := new.end_time;
    new.extension_count := 0;
    if extract(minute from new.start_time) <> 0 or extract(second from new.start_time) <> 0
       or extract(minute from new.end_time) <> 0 or extract(second from new.end_time) <> 0 then
      raise exception 'Bookings must start and end on the hour. Custom or 30-minute durations are not allowed.';
    end if;
    v_mins := (extract(epoch from (new.end_time - new.start_time)) / 60)::int;
    if not f.requires_approval then
      if v_mins <> 60 then raise exception 'Sports bookings are limited to 1 hour per booking.'; end if;
    else
      if v_mins > 180 then raise exception '% bookings are limited to 3 hours per booking.', f.name; end if;
      if v_mins < 60 then raise exception '% bookings must be at least 1 hour.', f.name; end if;
    end if;
    -- Serialise every booking of this user on this date, so two concurrent requests cannot both pass the limit.
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text || new.booking_date::text, 0));
    if counted_minutes(new.user_id, new.booking_date, null) + v_mins > 300 then
      raise exception 'You have reached the maximum booking limit of 5 hours per day.';
    end if;
    return new;
  end if;

  -- UPDATE ------------------------------------------------------------------
  if new.user_id <> old.user_id or new.facility_id <> old.facility_id or new.booking_date <> old.booking_date
     or new.start_time <> old.start_time or new.category <> old.category then
    raise exception 'The owner, facility, date and start time of a booking cannot be changed';
  end if;
  if old.status in ('Rejected','Cancelled','Expired','No-show','Completed') and new.status <> old.status then
    raise exception 'A % booking cannot be reopened', old.status;
  end if;

  if new.end_time <> old.end_time then
    -- Only an extension of a checked-in booking may change the end time.
    if not (old.status = 'Checked-in' and new.status = 'Checked-in') then
      raise exception 'Only the end time of a checked-in booking can be extended';
    end if;
    if new.end_time <= old.end_time then raise exception 'A booking cannot be shortened'; end if;
    v_mins := (extract(epoch from (new.end_time - old.end_time)) / 60)::int;
    v_max := case when f.requires_approval then 180 else 60 end;
    if v_mins % 60 <> 0 or v_mins > v_max then
      raise exception 'Sports bookings can be extended by 1 hour per extension; Multifunction Court bookings by 1, 2 or 3 hours.';
    end if;
    if new.end_time > f.closes or not f.available then
      raise exception 'Your booking cannot be extended beyond the facility''s operating hours.';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text || new.booking_date::text, 0));
    if counted_minutes(new.user_id, new.booking_date, old.id)
       + (extract(epoch from (new.end_time - new.start_time)) / 60)::int > 300 then
      raise exception 'You have reached your maximum daily booking limit of 5 hours. Your booking cannot be extended.';
    end if;
    -- the shared-court overlap is enforced atomically by the bookings_no_overlap exclusion constraint
  end if;
  return new;
end $$;

drop trigger if exists bookings_guard on bookings;
create trigger bookings_guard before insert or update on bookings
for each row execute function bookings_guard();

-- ---------------------------------------------------------------------------
-- Booking functions (the only way clients change bookings)
-- ---------------------------------------------------------------------------

create or replace function request_booking(
  p_facility uuid,
  p_title text,
  p_description text,
  p_purpose text,
  p_participants int,
  p_date date,
  p_start time,
  p_end time
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  f facilities;
  v_starts timestamptz;
  v_ends timestamptz;
  v_id uuid;
  v_status text;
  v_hold timestamptz;
  v_category text;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;

  select * into f from facilities where id = p_facility;
  if not found then raise exception 'Facility not found'; end if;
  if not f.available then raise exception 'Facility is currently closed for booking'; end if;

  v_starts := (p_date + p_start) at time zone 'Asia/Jakarta';
  v_ends := (p_date + p_end) at time zone 'Asia/Jakarta';

  if v_ends <= v_starts then raise exception 'End time must be after start time'; end if;
  if v_starts < now() then raise exception 'Start time must be in the future'; end if;
  if p_start < f.opens or p_end > f.closes then raise exception 'Outside operating hours'; end if;
  if p_participants is null then raise exception 'This field is required.'; end if;
  if p_participants < 1 then raise exception 'Enter a whole number of at least 1.'; end if;
  if p_participants > f.capacity then raise exception 'Maximum capacity for this facility is % participants.', f.capacity; end if;
  if f.requires_approval and (p_title is null or length(trim(p_title)) = 0
       or p_description is null or length(trim(p_description)) = 0
       or p_purpose is null or length(trim(p_purpose)) = 0) then
    raise exception 'This field is required.';
  end if;

  if f.requires_approval then
    v_status := 'Pending Approval'; v_hold := now() + interval '1 hour'; v_category := 'Other Activities';
  else
    v_status := 'Approved'; v_hold := null; v_category := 'Sports';
  end if;

  -- Duration rules and the 5-hour daily limit are enforced by bookings_guard (under an advisory lock).
  begin
    insert into bookings (
      user_id, facility_id, category, title, description, purpose, participants,
      booking_date, start_time, end_time, status, hold_expires_at
    ) values (
      auth.uid(), p_facility, v_category, coalesce(nullif(trim(p_title), ''), f.name), p_description, p_purpose, p_participants,
      p_date, p_start, p_end, v_status, v_hold
    ) returning id into v_id;
  exception when exclusion_violation then
    raise exception 'This time slot is unavailable. Please select another time.';
  end;

  if v_status = 'Pending Approval' then
    insert into notifications (user_id, message)
    values (auth.uid(), format('Request "%s" submitted. Status: Pending Approval. The slot is held for 1 hour.', p_title));
  else
    insert into notifications (user_id, message)
    values (auth.uid(), format('Booking approved automatically: %s on %s, %s–%s.', f.name, p_date, p_start, p_end));
  end if;

  return v_id;
end $$;

create or replace function approve_booking(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  if not is_admin() then raise exception 'Administrator access required'; end if;
  select * into b from bookings where id = p_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.status <> 'Pending Approval' then raise exception 'This request is no longer pending'; end if;
  if b.hold_expires_at is not null and b.hold_expires_at <= now() then
    raise exception 'The hold period has expired';
  end if;
  update bookings set status = 'Approved', decided_at = now(), decided_by = auth.uid(), hold_expires_at = null where id = p_id;
  insert into notifications (user_id, message)
  values (b.user_id, format('Approved: "%s" on %s, %s–%s.', b.title, b.booking_date, b.start_time, b.end_time));
  insert into audit_log (actor, action, booking_id)
  values (auth.uid(), 'approve', p_id);
end $$;

create or replace function reject_booking(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  if not is_admin() then raise exception 'Administrator access required'; end if;
  if p_reason is null or length(trim(p_reason)) = 0 then raise exception 'Please provide a rejection reason.'; end if;
  select * into b from bookings where id = p_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.status <> 'Pending Approval' then raise exception 'This request is no longer pending'; end if;
  update bookings set status = 'Rejected', decided_at = now(), decided_by = auth.uid(),
    rejection_reason = p_reason, hold_expires_at = null where id = p_id;
  insert into notifications (user_id, message)
  values (b.user_id, format('Rejected: "%s". Reason: %s. The time slot was released.', b.title, p_reason));
  insert into audit_log (actor, action, booking_id, detail)
  values (auth.uid(), 'reject', p_id, p_reason);
end $$;

-- Administrator cancellation: reason is mandatory (whitespace-only is rejected).
create or replace function cancel_booking_admin(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; v_reason text; v_fac text;
begin
  if not is_admin() then raise exception 'Administrator access required'; end if;
  v_reason := trim(coalesce(p_reason, ''));
  if length(regexp_replace(v_reason, '\s', '', 'g')) < 3 then
    raise exception 'Please provide a cancellation reason.';
  end if;
  select * into b from bookings where id = p_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.status not in ('Pending Approval','Approved','Checked-in') or b.ends_at <= now() then
    raise exception 'This booking can no longer be cancelled';
  end if;
  select name into v_fac from facilities where id = b.facility_id;
  -- leaving the exclusion-constraint statuses releases the remaining time immediately
  update bookings set status = 'Cancelled', cancellation_reason = v_reason, cancelled_by = auth.uid(),
    cancelled_at = now(), hold_expires_at = null,
    released_from = greatest(now(), b.starts_at), released_to = b.ends_at
  where id = p_id;
  insert into notifications (user_id, message)
  values (b.user_id, format(E'Your booking for %s on %s, from %s to %s WIB, has been cancelled by the administrator.\n\nReason: %s',
    v_fac, trim(to_char(b.booking_date, 'FMMonth FMDD')), to_char(b.start_time, 'HH24:MI'), to_char(b.end_time, 'HH24:MI'), v_reason));
  insert into audit_log (actor, action, booking_id, detail)
  values (auth.uid(), 'admin-cancel', p_id, format('Cancelled by administrator (was %s). Reason: %s', b.status, v_reason));
end $$;

-- A user may cancel their own pending/approved booking before it starts.
create or replace function cancel_my_booking(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select * into b from bookings where id = p_id for update;
  if not found or b.user_id <> auth.uid() then raise exception 'Booking not found'; end if;
  if b.status not in ('Pending Approval','Approved') or b.starts_at <= now() then
    raise exception 'This booking can no longer be cancelled';
  end if;
  update bookings set status = 'Cancelled', cancelled_by = auth.uid(), cancelled_at = now(), hold_expires_at = null where id = p_id;
  insert into notifications (user_id, message)
  values (b.user_id, format('Booking "%s" (%s, %s–%s) was cancelled.', b.title, b.booking_date, b.start_time, b.end_time));
  insert into audit_log (actor, action, booking_id, detail)
  values (auth.uid(), 'cancel', p_id, 'Cancelled by the user before the start time');
end $$;

create or replace function check_in(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select * into b from bookings where id = p_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.user_id <> auth.uid() then raise exception 'You can only check in your own bookings'; end if;
  if b.status = 'Checked-in' then raise exception 'This booking is already checked in'; end if;
  if b.status <> 'Approved' then raise exception 'Only approved bookings can be checked in'; end if;
  if now() < b.starts_at - interval '30 minutes' then
    raise exception 'Check-in is not available yet. You can check in starting at %',
      to_char((b.starts_at - interval '30 minutes') at time zone 'Asia/Jakarta', 'HH24:MI');
  end if;
  if now() > b.starts_at + interval '30 minutes' then
    raise exception 'The check-in window has closed';
  end if;
  update bookings set status = 'Checked-in', checked_in_at = now(), checkin_method = 'self' where id = p_id;
  insert into notifications (user_id, message)
  values (b.user_id, format('Check-in successful for "%s" (%s, %s–%s).', b.title, b.booking_date, b.start_time, b.end_time));
  insert into audit_log (actor, action, booking_id)
  values (auth.uid(), 'check-in', p_id);
end $$;

create or replace function manual_verify(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  if not is_admin() then raise exception 'Administrator access required'; end if;
  select * into b from bookings where id = p_id for update;
  if not found then raise exception 'Booking not found'; end if;
  if b.status = 'Checked-in' then raise exception 'This booking has already been checked in'; end if;
  if b.status <> 'Approved' then raise exception 'Only approved bookings awaiting check-in can be verified'; end if;
  update bookings set status = 'Checked-in', checked_in_at = now(),
    checkin_method = 'admin', verified_by = auth.uid() where id = p_id;
  insert into notifications (user_id, message)
  values (b.user_id, format('Your attendance for "%s" (%s, %s–%s) was verified by an administrator.', b.title, b.booking_date, b.start_time, b.end_time));
  insert into audit_log (actor, action, booking_id, detail)
  values (auth.uid(), 'manual-checkin', p_id, 'Arrival verified by administrator');
end $$;

-- Extend an active, checked-in booking. Same row, same id, no new check-in, no duplicate record.
--   p_hours: 1 for sports; 1, 2 or 3 for the Multifunction Court.
-- The extension starts exactly at the current end time, so slots can never be skipped.
create or replace function extend_booking(p_id uuid, p_hours int) returns void
language plpgsql security definer set search_path = public as $$
declare
  b bookings;
  f facilities;
  v_new_end time;
  v_old_end time;
  v_max int;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select * into b from bookings where id = p_id for update;          -- row lock: one extension at a time per booking
  if not found then raise exception 'Booking not found'; end if;
  if b.user_id <> auth.uid() then raise exception 'Only the owner of an active, checked-in booking can extend it.'; end if;
  if b.status <> 'Checked-in' then raise exception 'Only an active, checked-in booking can be extended.'; end if;
  if now() >= b.ends_at then raise exception 'This booking has already ended and can no longer be extended.'; end if;
  if now() < b.ends_at - interval '30 minutes' then
    raise exception 'Extensions can only be requested during the final 30 minutes of a booking.';
  end if;
  select * into f from facilities where id = b.facility_id;
  v_max := case when f.requires_approval then 3 else 1 end;
  if p_hours is null or p_hours < 1 or p_hours > v_max then
    raise exception 'Sports bookings can be extended by 1 hour per extension; Multifunction Court bookings by 1, 2 or 3 hours.';
  end if;
  v_old_end := b.end_time;
  v_new_end := b.end_time + make_interval(hours => p_hours);
  if v_new_end <= v_old_end or v_new_end > f.closes or not f.available then      -- (<= catches wrap-around past midnight)
    raise exception 'Your booking cannot be extended beyond the facility''s operating hours.';
  end if;

  begin
    -- bookings_guard checks the 5-hour daily limit under an advisory lock;
    -- bookings_no_overlap rejects any overlap with another user's booking atomically.
    update bookings set end_time = v_new_end, extension_count = extension_count + 1 where id = p_id;
  exception when exclusion_violation then
    raise exception 'Your booking cannot be extended because the next time slot has already been reserved.';
  end;

  insert into booking_extensions (booking_id, extended_by, original_end, new_end, minutes)
  values (p_id, auth.uid(), v_old_end, v_new_end, p_hours * 60);
  insert into notifications (user_id, message)
  values (b.user_id, format('Booking extended: %s now runs %s–%s WIB. Your Booking ID remains unchanged.',
    f.name, to_char(b.start_time, 'HH24:MI'), to_char(v_new_end, 'HH24:MI')));
  insert into audit_log (actor, action, booking_id, detail)
  values (auth.uid(), 'extend', p_id, format('Original end %s WIB -> updated end %s WIB. Extension %s min. Extended at %s.',
    to_char(v_old_end, 'HH24:MI'), to_char(v_new_end, 'HH24:MI'), p_hours * 60,
    to_char(now() at time zone 'Asia/Jakarta', 'YYYY-MM-DD HH24:MI:SS')));
end $$;

-- ---------------------------------------------------------------------------
-- Automatic processing (run every minute by pg_cron)
-- ---------------------------------------------------------------------------

create or replace function process_bookings() returns void
language plpgsql security definer set search_path = public as $$
declare
  b record;
  v_now timestamptz := now();
begin
  -- Auto-approve expired 1-hour holds.
  for b in
    select * from bookings
    where status = 'Pending Approval' and hold_expires_at is not null and hold_expires_at <= v_now
    for update skip locked
  loop
    update bookings set status = 'Approved', decided_at = b.hold_expires_at, hold_expires_at = null where id = b.id;
    insert into notifications (user_id, message)
    values (b.user_id, format('Approved automatically: "%s" (%s, %s–%s) had no administrator decision within 1 hour.', b.title, b.booking_date, b.start_time, b.end_time));
    insert into audit_log (actor, action, booking_id, detail)
    values (null, 'auto-approve', b.id, 'Approved automatically after 1 hour');
  end loop;

  -- Check-in window opened.
  for b in
    select * from bookings
    where status = 'Approved' and notified_open = false
      and v_now >= starts_at - interval '30 minutes' and v_now < starts_at + interval '30 minutes'
    for update skip locked
  loop
    update bookings set notified_open = true where id = b.id;
    insert into notifications (user_id, message)
    values (b.user_id, format('Check-in is now open for "%s" (%s, %s–%s). Please check in before %s WIB.',
      b.title, b.booking_date, b.start_time, b.end_time,
      to_char((b.starts_at + interval '30 minutes') at time zone 'Asia/Jakarta', 'HH24:MI')));
  end loop;

  -- Reminder 10 minutes before the No-show deadline.
  for b in
    select * from bookings
    where status = 'Approved' and notified_reminder = false
      and v_now >= starts_at + interval '20 minutes' and v_now < starts_at + interval '30 minutes'
    for update skip locked
  loop
    update bookings set notified_reminder = true where id = b.id;
    insert into notifications (user_id, message)
    values (b.user_id, format('Reminder: check-in for "%s" closes at %s WIB. If you do not check in, the booking will be cancelled automatically.',
      b.title, to_char((b.starts_at + interval '30 minutes') at time zone 'Asia/Jakarta', 'HH24:MI')));
  end loop;

  -- Automatic No-show at start + 30 minutes.
  for b in
    select * from bookings
    where status = 'Approved' and notified_noshow = false and v_now >= starts_at + interval '30 minutes'
    for update skip locked
  loop
    update bookings set
      status = 'No-show', no_show_at = v_now, notified_noshow = true,
      released_from = case when ends_at - v_now >= interval '30 minutes' then v_now else null end,
      released_to = case when ends_at - v_now >= interval '30 minutes' then ends_at else null end
    where id = b.id;
    insert into notifications (user_id, message)
    values (b.user_id, format('Your booking "%s" (%s, %s–%s) has been cancelled because you did not check in within the allowed 30-minute period.',
      b.title, b.booking_date, b.start_time, b.end_time));
    insert into audit_log (actor, action, booking_id, detail)
    values (null, 'no-show', b.id, 'Automatically cancelled at the check-in deadline');
  end loop;

  -- 30-minute "ending soon" reminder: once per scheduled end time, checked-in bookings only.
  -- After an extension ends_at changes, so the reminder fires again for the new end time.
  -- (The pop-up itself is shown by the client; this row is what it listens for / the Notifications page lists.)
  for b in
    select * from bookings
    where status = 'Checked-in'
      and v_now >= ends_at - interval '30 minutes' and v_now < ends_at
      and ending_notified_for is distinct from ends_at
    for update skip locked
  loop
    update bookings set ending_notified_for = b.ends_at where id = b.id;
    insert into notifications (user_id, message, kind)
    values (b.user_id, format('Your booking for %s (%s–%s WIB) will end in 30 minutes. You can extend it if the next time slot is available.',
      (select name from facilities where id = b.facility_id), to_char(b.start_time, 'HH24:MI'), to_char(b.end_time, 'HH24:MI')), 'expiry');
  end loop;

  -- Automatic completion at the final end time. Completed time keeps counting toward the daily limit.
  for b in
    select * from bookings
    where status = 'Checked-in' and v_now >= ends_at
    for update skip locked
  loop
    update bookings set status = 'Completed', completed_at = b.ends_at, notified_completed = true where id = b.id;
    insert into notifications (user_id, message)
    values (b.user_id, 'Your booking has ended. Thank you for using BINUS Multifunction Court.');
    insert into audit_log (actor, action, booking_id, detail)
    values (null, 'complete', b.id, format('Completed automatically at %s WIB', to_char(b.end_time, 'HH24:MI')));
  end loop;
end $$;

do $$ begin
  perform cron.unschedule('process-bookings');
exception when others then null;
end $$;

select cron.schedule('process-bookings', '* * * * *', 'select process_bookings();');


-- ---------------------------------------------------------------------------
-- Dashboard statistics and filtered lists (v7)
-- Every card number and every filtered list uses booking_matches(), so they cannot disagree.
-- Filter keys: '' (all), upcoming, any status ('Approved', 'Pending Approval', ...), cancelled-admin, cancelled-user, extended.
-- ---------------------------------------------------------------------------

create or replace function booking_matches(b bookings, f text) returns boolean
language sql stable security definer set search_path = public as $$
  select case coalesce(f, '')
    when '' then true
    when 'upcoming' then b.status in ('Pending Approval','Approved','Checked-in') and b.ends_at >= now()
    when 'cancelled-admin' then b.status = 'Cancelled' and exists (select 1 from profiles p where p.id = b.cancelled_by and p.role = 'admin')
    when 'cancelled-user' then b.status = 'Cancelled' and not exists (select 1 from profiles p where p.id = b.cancelled_by and p.role = 'admin')
    when 'extended' then b.extension_count > 0
    else b.status = f
  end;
$$;

-- The signed-in user's own bookings only.
create or replace function my_bookings(p_filter text default '') returns setof bookings
language sql stable security definer set search_path = public as $$
  select b.* from bookings b where b.user_id = auth.uid() and auth.uid() is not null and booking_matches(b, p_filter) order by b.created_at desc;
$$;

create or replace function user_dashboard_stats()
returns table (total int, approved int, pending int, upcoming int, completed int, cancelled int, rejected int, available_facilities int)
language sql stable security definer set search_path = public as $$
  select count(*)::int,
         (count(*) filter (where booking_matches(b, 'Approved')))::int,
         (count(*) filter (where booking_matches(b, 'Pending Approval')))::int,
         (count(*) filter (where booking_matches(b, 'upcoming')))::int,
         (count(*) filter (where booking_matches(b, 'Completed')))::int,
         (count(*) filter (where booking_matches(b, 'Cancelled')))::int,
         (count(*) filter (where booking_matches(b, 'Rejected')))::int,
         (select count(*)::int from facilities where available)
  from bookings b where b.user_id = auth.uid() and auth.uid() is not null;
$$;

create or replace function admin_bookings(p_filter text default '') returns setof bookings
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Administrator access required'; end if;
  return query select b.* from bookings b where booking_matches(b, p_filter) order by b.starts_at desc;
end $$;

create or replace function admin_dashboard_stats()
returns table (total int, pending int, approved int, checked_in int, rejected int, no_show int, completed int, extended int,
               cancelled_by_admin int, cancelled_by_user int, available_facilities int, booked_minutes_today int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Administrator access required'; end if;
  return query
  select count(*)::int,
         (count(*) filter (where booking_matches(b, 'Pending Approval')))::int,
         (count(*) filter (where booking_matches(b, 'Approved')))::int,
         (count(*) filter (where booking_matches(b, 'Checked-in')))::int,
         (count(*) filter (where booking_matches(b, 'Rejected')))::int,
         (count(*) filter (where booking_matches(b, 'No-show')))::int,
         (count(*) filter (where booking_matches(b, 'Completed')))::int,
         (count(*) filter (where booking_matches(b, 'extended')))::int,
         (count(*) filter (where booking_matches(b, 'cancelled-admin')))::int,
         (count(*) filter (where booking_matches(b, 'cancelled-user')))::int,
         (select count(*)::int from facilities where available),
         (coalesce(sum(extract(epoch from (b.ends_at - b.starts_at)) / 60) filter (
            where b.booking_date = (now() at time zone 'Asia/Jakarta')::date
              and b.status in ('Pending Approval','Approved','Checked-in','Completed')), 0))::int
  from bookings b;
end $$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table profiles enable row level security;
alter table facilities enable row level security;
alter table bookings enable row level security;
alter table booking_extensions enable row level security;
alter table notifications enable row level security;
alter table audit_log enable row level security;

drop policy if exists profiles_select on profiles;
create policy profiles_select on profiles for select using (auth.uid() = id or is_admin());
drop policy if exists profiles_update on profiles;
create policy profiles_update on profiles for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists facilities_select on facilities;
create policy facilities_select on facilities for select using (auth.uid() is not null);
drop policy if exists facilities_admin on facilities;
create policy facilities_admin on facilities for all using (is_admin()) with check (is_admin());

drop policy if exists bookings_select on bookings;
create policy bookings_select on bookings for select using (user_id = auth.uid() or is_admin());

drop policy if exists booking_extensions_select on booking_extensions;
create policy booking_extensions_select on booking_extensions for select
  using (is_admin() or exists (select 1 from bookings b where b.id = booking_id and b.user_id = auth.uid()));

drop policy if exists notifications_select on notifications;
create policy notifications_select on notifications for select using (user_id = auth.uid());
drop policy if exists notifications_update on notifications;
create policy notifications_update on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists audit_select on audit_log;
create policy audit_select on audit_log for select using (is_admin());

-- ---------------------------------------------------------------------------
-- Privileges: users cannot write bookings directly (no policy AND no grant).
-- ---------------------------------------------------------------------------

revoke all on bookings, booking_extensions, audit_log from anon, authenticated;
grant select on bookings, booking_extensions, audit_log to authenticated;

revoke all on notifications from anon, authenticated;
grant select on notifications to authenticated;
grant update (read) on notifications to authenticated;          -- mark as read only; message/user cannot be edited

revoke update on profiles from anon, authenticated;
grant select on profiles to authenticated;
grant update (full_name, phone, department) on profiles to authenticated;   -- role, email, type, student_id stay protected

-- Functions: signed-in users only. counted_minutes is internal (called by triggers/functions running as owner).
revoke all on function counted_minutes(uuid, date, uuid) from public, anon, authenticated;
revoke all on function bookings_guard() from public, anon, authenticated;
revoke all on function process_bookings() from public, anon, authenticated;
revoke all on function booking_matches(bookings, text) from public, anon, authenticated;
revoke all on function my_bookings(text), user_dashboard_stats(), admin_bookings(text), admin_dashboard_stats() from public, anon;
revoke all on function approve_booking(uuid) from public, anon;
revoke all on function reject_booking(uuid, text) from public, anon;
revoke all on function cancel_booking_admin(uuid, text) from public, anon;
revoke all on function cancel_my_booking(uuid) from public, anon;
revoke all on function check_in(uuid) from public, anon;
revoke all on function manual_verify(uuid) from public, anon;
revoke all on function extend_booking(uuid, int) from public, anon;
revoke all on function request_booking(uuid, text, text, text, int, date, time, time) from public, anon;
revoke all on function my_daily_allowance(date) from public, anon;
revoke all on function court_schedule(date) from public, anon;
grant execute on function approve_booking(uuid), reject_booking(uuid, text), cancel_booking_admin(uuid, text),
  cancel_my_booking(uuid), check_in(uuid), manual_verify(uuid), extend_booking(uuid, int),
  request_booking(uuid, text, text, text, int, date, time, time), my_daily_allowance(date), court_schedule(date),
  my_bookings(text), user_dashboard_stats(), admin_bookings(text), admin_dashboard_stats()
  to authenticated;

-- ---------------------------------------------------------------------------
-- Seed data
-- ---------------------------------------------------------------------------

insert into facilities (name, icon, description, capacity, opens, closes, available, requires_approval) values
  ('Basketball Court', '🏀', 'Indoor full-size court with spectator seating.', 30, '07:00', '21:00', true, false),
  ('Futsal Court', '⚽', 'Synthetic-floor futsal court with goals provided.', 20, '07:00', '21:00', true, false),
  ('Volleyball Court', '🏐', 'Competition-size court with adjustable net.', 24, '07:00', '21:00', true, false),
  ('Badminton Court', '🏸', 'Marked badminton court with net and posts.', 8, '07:00', '21:00', true, false),
  ('Multifunction Court', '🎭', 'Space for non-sports campus activities: dance, music, rehearsals and organization events. Needs admin approval.', 100, '07:00', '21:00', true, true)
on conflict (name) do nothing;

-- After creating an admin account in Supabase Auth, promote it:
-- update profiles set role = 'admin' where email = 'you@binus.ac.id';
