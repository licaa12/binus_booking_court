# BINUS Multifunction Court

Student project prototype. **Not an official BINUS or BINUSMAYA service**, and no integration exists.

## Run
    python3 -m http.server 8000   # open http://localhost:8000
    # or just open index.html

## Demo accounts
| Role | Email | Password |
|---|---|---|
| Student | student@binus.ac.id | student123 |
| Lecturer | lecturer@binus.ac.id | lecturer123 |
| Staff | staff@binus.ac.id | staff123 |
| Administrator | admin@binus.ac.id | admin123 |
| Administrator (previous) | admin@binus.demo | admin123 |

Passwords are stored in plain text in localStorage: demo only.

## User pages
- **Dashboard** (`#/d`) — stats + facility cards + upcoming bookings
- **Book a Facility** (`#/book`) — sports & Other Activities form
- **Booking Calendar** (`#/cal`) — daily / weekly / monthly views
- **My Bookings** (`#/my`) — active + upcoming, cancel before start
- **Booking History** (`#/hist`) — all previous bookings
- **Notifications** (`#/nt`) — All / Unread filter, Mark Read, Mark All as Read
- **My Profile** (`#/pf`) — edit Name / Phone / Department; protected: ID, email, type, role

## Admin pages
- **Dashboard** (`#/ad`) — 7+ stats, check-in overview, pending requests, facility usage
- **Booking Requests** (`#/ab`) — approve / reject / cancel / verify arrival
- **Check-in Monitor** (`#/ac`) — awaiting / checked-in / No-show + audit log
- **Manage Facilities** (`#/af`) — shared schedule, edit facilities
- **Reports** (`#/ar`) — filter + CSV export

## Booking confirmation flow
1. User fills the form → server-side-style validation runs.
2. A **Review & Confirm** modal appears showing Facility, Category, Activity, Date, Time, Participants, Status on Submit and (sports only) check-in open/deadline.
3. User clicks **Confirm Booking** (sports) or **Submit Request** (Other Activities).
4. On success, a **Booking Confirmed** / **Request Submitted** modal shows Booking ID, facility, date, time, status and check-in/hold info.
5. Close → navigates to **My Bookings**.

## Check-in
- Opens 30 min before start, closes 30 min after start.
- Red → blue → green button states.
- Auto No-show at start+30m if not checked in.
- Remaining future time released only if ≥ 30 min.

## Notifications
- **No longer auto-marked as read** when you open the page (needed for the Unread filter to work).
- Use **Mark Read** per notification, or **Mark All as Read**.
- Unread count appears in the sidebar next to **Notifications**.

## Colors
- Red `#DC2626` — rejected, cancelled, No-show, unavailable, errors
- Green `#16A34A` — approved, available, checked-in, success
- Orange `#F59E0B` — pending approval, waiting for check-in, reminders
- Blue `#2563EB` — information, check-in available
- Gray — disabled, expired, inactive

## Limitations (demo)
- Data lives in `localStorage`, not shared between users or devices.
- Deadlines processed on next open or every second while open.
- Browser clock is trusted.
- `supabase-setup.sql` is **not connected** and **not tested** against a live project.
- Booking Calendar shows other users' names (intended for a shared facility view).

## Supabase (optional, not connected)
Run `supabase-setup.sql` in the Supabase SQL editor (enable `pg_cron` first). Add:
```sql
alter table profiles add column if not exists phone text;
alter table profiles add column if not exists department text;
