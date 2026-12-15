-- BINUS Multifunction Court — Supabase / PostgreSQL setup
-- NOT connected to the demo front end. NOT tested against a live project.
-- Run in the Supabase SQL editor. Enable pg_cron first: Database > Extensions.
-- All times are Asia/Jakarta (WIB). Server-side timestamps use now().

create extension if not exists pgcrypto;
create extension if not exists pg_cron;

-- ---------------------------------------------------------------------------
-- Tables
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
  status text not null default 'Approved'
    check (status in ('Pending Approval','Approved','Rejected','Cancelled','Expired','Checked-in','No-show')),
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

create index if not exists bookings_user_idx on bookings(user_id);
create index if not exists bookings_date_idx on bookings(booking_date);
create index if not exists bookings_status_idx on bookings(status);

-- One physical court: no two active bookings may overlap.
alter table bookings drop constraint if exists bookings_no_overlap;
alter table bookings add constraint bookings_no_overlap
  exclude using gist (tstzrange(starts_at, ends_at, '[)') with &&)
  where (status in ('Pending Approval','Approved','Checked-in'));

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now(),
  read boolean not null default false
);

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

-- ---------------------------------------------------------------------------
-- Booking functions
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
  if v_ends - v_starts < interval '30 minutes' then raise exception 'Minimum booking duration is 30 minutes'; end if;
  if p_participants is null or p_participants < 1 then raise exception 'Enter the number of participants'; end if;
  if p_participants > f.capacity then raise exception 'Participants exceed the capacity of this facility'; end if;

  if f.requires_approval then
    v_status := 'Pending Approval';
    v_hold := now() + interval '1 hour';
    v_category := 'Other Activities';
  else
    v_status := 'Approved';
    v_hold := null;
    v_category := 'Sports';
  end if;

  begin
    insert into bookings (
      user_id, facility_id, category, title, description, purpose, participants,
      booking_date, start_time, end_time, status, hold_expires_at
    ) values (
      auth.uid(), p_facility, v_category, p_title, p_description, p_purpose, p_participants,
      p_date, p_start, p_end, v_status, v_hold
    ) returning id into v_id;
  exception when exclusion_violation then
    raise exception 'This time slot is unavailable because the court has already been reserved.';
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
  if p_reason is null or length(trim(p_reason)) = 0 then raise exception 'A rejection reason is required'; end if;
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
    where status = 'Pending Approval'
      and hold_expires_at is not null
      and hold_expires_at <= v_now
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
    where status = 'Approved'
      and notified_open = false
      and v_now >= starts_at - interval '30 minutes'
      and v_now <  starts_at + interval '30 minutes'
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
    where status = 'Approved'
      and notified_reminder = false
      and v_now >= starts_at + interval '20 minutes'
      and v_now <  starts_at + interval '30 minutes'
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
    where status = 'Approved'
      and notified_noshow = false
      and v_now >= starts_at + interval '30 minutes'
    for update skip locked
  loop
    update bookings set
      status = 'No-show',
      no_show_at = v_now,
      notified_noshow = true,
      released_from = case when ends_at - v_now >= interval '30 minutes' then v_now else null end
    where id = b.id;
    insert into notifications (user_id, message)
    values (b.user_id, format('Your booking "%s" (%s, %s–%s) has been cancelled because you did not check in within the allowed 30-minute period.',
      b.title, b.booking_date, b.start_time, b.end_time));
    insert into audit_log (actor, action, booking_id, detail)
    values (null, 'no-show', b.id, 'Automatically cancelled at the check-in deadline');
  end loop;
end $$;

do $$ begin
  perform cron.unschedule('process-bookings');
exception when others then null;
end $$;

select cron.schedule('process-bookings', '* * * * *', 'select process_bookings();');

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table profiles enable row level security;
alter table facilities enable row level security;
alter table bookings enable row level security;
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

drop policy if exists notifications_select on notifications;
create policy notifications_select on notifications for select using (user_id = auth.uid());
drop policy if exists notifications_update on notifications;
create policy notifications_update on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists audit_select on audit_log;
create policy audit_select on audit_log for select using (is_admin());

-- No direct insert policies exist for bookings, notifications or audit_log.
-- Writes happen through the security-definer functions above.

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
