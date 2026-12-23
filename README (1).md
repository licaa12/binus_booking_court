# BINUS Multifunction Court

Student project prototype. **Not an official BINUS or BINUSMAYA service**, and no integration exists.

## Run
    python3 -m http.server 8000   # open http://localhost:8000
    # or just open index.html

It is a static site (`index.html`, `style.css`, `script.js`) with no build step, so it can be deployed as-is
to GitHub Pages or Vercel (import the repository, framework preset "Other", no build command, output directory = repository root).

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
- **Dashboard** (`#/d`) — clickable stat cards, today's daily booking allowance, facility cards, upcoming bookings
- **Book a Facility** (`#/book`) — daily allowance + progress bar, hourly time slots, sports & Other Activities form
- **Booking Calendar** (`#/cal`) — daily / weekly / monthly views, free hourly slots
- **My Bookings** (`#/my`) — active + upcoming, cancel before start, **Extend Booking** during the last 30 minutes, admin-cancelled bookings with their reason
- **Booking History** (`#/hist`) — all your bookings with filter chips (All, Upcoming, Approved, Pending, Checked-in, Completed, Cancelled, Rejected, No-show), extension history and cancellation reasons
- **Notifications** (`#/nt`) — All / Unread filter, Mark Read, Mark All as Read; expiry reminders are orange
- **My Profile** (`#/pf`) — edit Name / Phone / Department; protected: ID, email, type, role

## Admin pages
- **Dashboard** (`#/ad`) — clickable stat cards (stats incl. Completed, Extended, Cancelled by admin, booked time today), check-in overview, pending requests, facility usage
- **Booking Requests** (`#/ab`) — approve / reject / **cancel with mandatory reason** / verify arrival; shows reasons and extensions
- **Check-in Monitor** (`#/ac`) — awaiting / checked-in (with end time + extension) / completed / No-show + audit log
- **Manage Facilities** (`#/af`) — shared schedule, edit facilities and operating hours
- **Reports** (`#/ar`) — filter, duration / extension / cancellation columns, CSV export

## Booking rules (new in v6)

**One physical court.** Basketball, Futsal, Volleyball, Badminton, Other sport and the Multifunction Court all share one schedule.
A booking in any category blocks the same time in every other category. Pending Approval, Approved and Checked-in bookings occupy the court;
Completed, Rejected, Cancelled and No-show bookings do not. The same check is used for new bookings and for extensions.

**Sports bookings** (every facility that does not need approval): exactly **1 hour**, hourly start times only (e.g. 07:00–08:00).
The end time is calculated automatically. Sports bookings stay automatically approved. You can make several separate bookings.

**Multifunction Court (Other Activities):** **1, 2 or 3 consecutive whole hours** for an initial booking; the end time is calculated automatically.
Longer requests are refused with *"Multifunction Court bookings are limited to 3 hours per booking."* (sports: *"Sports bookings are limited to 1 hour per booking."*)
The activity name / description / purpose fields, admin approval and the 1-hour hold with automatic approval are unchanged.

**Operating hours** come from each facility's own opening/closing time (editable under Manage Facilities); nothing is hardcoded.
Slots are on the hour, so if a facility opens at 08:30 the first slot is 09:00.

**Daily limit: 5 hours (300 minutes) per account per calendar day (Asia/Jakarta).**
- Applies to Students, Lecturers and Staff, across Sports and Multifunction Court bookings combined.
- Counts Pending Approval, Approved, Checked-in and Completed bookings, including extensions.
- Does not count Rejected, No-show or unused Cancelled bookings. A booking cancelled after check-in keeps the time actually used.
- Calculated on the **booking date** (not the date the reservation was made). A new calendar date starts with a fresh allowance.
- Checked when you choose a slot (live message), when you review the booking, again at confirmation, and for every extension.
- Message: *"You have reached the maximum booking limit of 5 hours per day."*

## Admin cancellation
Cancelling a booking as an administrator opens a modal with the booking details and a required **Cancellation Reason** text area.
**Confirm Cancellation** stays disabled until a real reason is typed (empty or whitespace-only reasons are refused, also if the button is bypassed).
On confirmation the booking becomes **Cancelled**, the remaining time is released immediately, the reason / administrator ID / timestamp are stored,
an audit-log entry is written and the user gets a notification, e.g.
*"Your booking for Basketball Court on December 21, from 10:00 to 11:00 WIB, has been cancelled by the administrator. Reason: ..."*.
The reason is shown in My Bookings, Booking History, Booking Requests, the booking details and Reports/CSV.
User cancellation (before the start time) and admin rejection of pending requests work as before.

## Expiry reminder and extensions
- **30 minutes before the end** of a **checked-in** booking the user gets a notification (orange, saved on the Notifications page) and a pop-up
  **"Your Booking Is Ending Soon"** on whatever page they are viewing: facility, Booking ID, current time and end time, live countdown, remaining daily allowance,
  and the buttons **Extend Booking** / **No, Finish on Time**.
- It appears **once per scheduled end time** (it is not re-opened every second, not after a refresh) and never for cancelled, rejected, completed or no-show bookings.
  After a successful extension it appears again 30 minutes before the *new* end time. If another dialog is open it waits instead of replacing it.
- **Extend Booking** (also available on the booking row during the final 30 minutes): only the owner of a checked-in booking, only while it is running and in its last 30 minutes.
  The extension must start exactly when the booking ends (no skipped slots). Sports: +1 hour per extension. Multifunction Court: +1, 2 or 3 hours.
  It must fit the remaining daily allowance, the facility's operating hours and the shared court (no overlap with anyone else's booking).
- The slot modal shows upcoming hours as **green** (available), **red** (already booked), **gray** (closed / limit reached / not consecutive), **blue** (selected); the banner is **orange**.
  Unavailable hours are shown but cannot be selected. Messages for each blocked case are shown (next slot reserved / daily limit / closing time).
- A confirmation modal lists Booking ID, facility, original time, additional duration, updated time, total duration and remaining allowance (**Confirm Extension** / **Back**).
  Availability is re-validated when you confirm. A double click cannot extend twice.
- The **same booking record** is updated: Booking ID and start time stay, status stays Checked-in, **no new check-in**, no duplicate booking.
  The audit log records the original end, updated end, extension duration and time. All pages read the same data, so they update immediately.

## Completion
When a checked-in booking reaches its final end time it becomes **Completed** automatically, moves to Booking History, the extension button is disabled,
the duration and extension history are kept, the time still counts toward the daily limit, the following hours become free, and the user is notified:
*"Your booking has ended. Thank you for using BINUS Multifunction Court."*

## Real-time validation (v7)
Every form validates while you type or choose, not only on submit:
- The message appears **in red directly under the field**, the field gets a **red border**, and the submit button is **disabled** until everything is valid (a short hint next to the button says why). The message disappears by itself once the value is corrected, and nothing you typed is ever cleared.
- Forms covered: booking form (participants, date, time slot, activity fields), sign in, register, profile, facility editor, admin reject dialog and admin cancel dialog.
- Examples: *"Maximum capacity for this facility is 10 participants."* (the number comes from the facility's real capacity, never hardcoded), *"This time slot is unavailable. Please select another time."*, *"You have reached the maximum booking limit of 5 hours per day."*, *"Sports bookings are limited to 1 hour per booking."*, *"Multifunction Court bookings are limited to 3 hours per booking."*, *"This field is required."*, *"Please provide a cancellation reason."*, *"Something went wrong. Please try again."*
- If a slot is taken by someone else while you are filling in the form (or between the review step and confirmation), the error appears next to the time field, the form stays as you left it, and a red notification is shown.
- The same rules run again in `validate()` / `confirmBooking()` (front end) and in the database trigger and functions (backend).

## Clickable dashboards (v7)
Every stat card is fully clickable (keyboard too: Tab, then Enter or Space), has a pointer cursor and a hover effect.

| User card | Action |
|---|---|
| Total bookings | Booking History, all of your bookings |
| Approved / Pending approval | Booking History filtered to that status |
| Available facilities | Smooth scroll to the courts section |

| Admin card | Action |
|---|---|
| Total, Pending, Approved, Checked in, Rejected, No-show, Completed | Booking Requests filtered by that status |
| Extended bookings | Booking Requests, bookings that were extended |
| Cancelled by admin | Booking Requests, with the cancellation reasons (cancelled-by-user is kept separate and available in the status filter) |
| Available facilities | Manage Facilities (availability summary, maintenance list, scrolls to the facility list) |
| Booked time today | Reports for today |
| Awaiting / Upcoming / Successful check-ins, Automatic cancellations | Check-in Monitor, scrolled to the matching table |

The active filter is shown (highlighted chip or banner with the result count) with a **Show all bookings / Reset filters** button, and empty results show a message such as *"You do not have any pending bookings."* Users can only ever list their own bookings.
The card number and the filtered list use the same condition and are computed from the stored records on every render, so they always match and update after bookings are created, approved, rejected, cancelled (user or admin) or completed. The other open tab of the same browser refreshes through the `storage` event.

## Buttons and notifications (v7)
- Buttons that save something (confirm booking, approve, reject, admin cancel, check-in, verify arrival, extend, profile, facility, register) show a **loading spinner**, are disabled while working, and ignore repeated clicks.
- Success → **green** notification. Failure or refusal → **red** notification.
- Saving failures (for example storage full), unexpected script errors and pages that fail to draw show *"Something went wrong. Please try again."*; the last saved data is restored so nothing is half-saved, and the page offers *Try again*.

## Booking confirmation flow
1. User fills the form → validation runs (hourly rules, daily limit, shared court).
2. A **Review & Confirm** modal appears (facility, category, activity, date, time, duration, participants, status, allowance left, and for sports the check-in window).
3. User clicks **Confirm Booking** (sports) or **Submit Request** (Other Activities); everything is validated again.
4. A **Booking Confirmed** / **Request Submitted** modal shows the details.
5. Close → navigates to **My Bookings**.

## Check-in
- Opens 30 min before start, closes 30 min after start.
- Red → blue → green button states.
- Auto No-show at start+30m if not checked in.
- Remaining future time released only if ≥ 30 min.
- Unchanged by v6; extension does not require another check-in.

## Notifications
- **Not** auto-marked as read when you open the page; use **Mark Read** or **Mark All as Read**.
- Unread count appears in the sidebar next to **Notifications**.

## Colors
- Red `#DC2626` — rejected, cancelled, No-show, unavailable, errors
- Green `#16A34A` — approved, available, checked-in, success
- Orange `#F59E0B` — pending approval, waiting for check-in, reminders, **booking-ending warning**
- Blue `#2563EB` — information, check-in available, **selected slot**, completed
- Gray — disabled, expired, inactive, **closed / outside operating hours**

## Data migration (localStorage)
Existing data is kept. On first load the script adds the new fields to old bookings (`origEnd`, `extensions`, cancellation fields …),
and silently marks old *Checked-in* bookings whose end time has passed as *Completed* (no notification spam). Users, bookings, notifications and the audit log are not deleted.
Old 30-minute or 5-hour bookings stay visible and are counted with their real length; the new duration rules apply to **new** bookings and extensions only.

## Supabase (optional, not connected)
`supabase-setup.sql` contains the PostgreSQL schema and functions for a real backend. **The website does not use it and is not connected to any Supabase project.**

Setup: enable `pg_cron` (Database → Extensions), run the whole file in the SQL editor (it can be re-run), create an admin user in Supabase Auth and promote it:
`update profiles set role = 'admin' where email = 'you@binus.ac.id';`
(`phone` and `department` columns are now created by the file itself.)

What the database enforces, regardless of the client:
- **Shared court:** a GiST exclusion constraint on `tstzrange(starts_at, ends_at)` for Pending Approval / Approved / Checked-in bookings across all facilities. Extensions are `UPDATE`s of `end_time`, so the same constraint covers them atomically.
- **Duration + daily limit:** the `bookings_guard` BEFORE INSERT/UPDATE trigger checks hourly slots, sports = 60 min, Multifunction Court = 60–180 min, extension size, operating hours and the 300-minute daily limit (`counted_minutes()`), taking a per-user-per-date advisory lock so concurrent requests are serialised.
- **Dashboard data:** `user_dashboard_stats()`, `admin_dashboard_stats()`, `my_bookings(filter)` and `admin_bookings(filter)` all use one predicate (`booking_matches`), so every card equals its list; users only get their own rows, admin functions check the role.
- **Validation messages** (capacity, required fields, slot taken, 1-hour / 3-hour limits, daily limit, cancellation / rejection reason) are raised by the database with the same wording as the UI.
- **Functions (security definer):** `request_booking`, `approve_booking`, `reject_booking`, `cancel_booking_admin` (mandatory reason, admin only), `cancel_my_booking`, `check_in`, `manual_verify`, `extend_booking` (owner only, checked-in, final 30 minutes, row-locked), plus `my_daily_allowance(date)` and `court_schedule(date)` for the UI.
- **No direct writes:** `INSERT/UPDATE/DELETE` on `bookings` and `audit_log` are revoked for `anon`/`authenticated`; notifications can only be marked read; profiles can only change name, phone and department. The trigger also stops a start time / owner / facility change, reopening closed bookings and out-of-rule end-time changes by any writer.
- **Scheduled job** `process_bookings()` (every minute): auto-approve after the 1-hour hold, check-in notifications, No-show, **30-minute ending reminder (once per `ends_at`)** and **automatic Completed**. The pop-up itself is a client feature; the database stores the reminder as a notification of kind `expiry`.
- New tables/columns: `booking_extensions`, `original_end_time`, `extension_count`, `cancellation_reason`, `cancelled_by`, `cancelled_at`, `completed_at`, `ending_notified_for`, `notifications.kind`, status `Completed`.

## Testing
The localStorage app was run in jsdom with a controllable clock (353 automated checks: booking rules, extensions, reminders, validation, dashboards, filters, loading/duplicate-click handling, storage-failure handling and a dead-button audit of every page). The SQL was executed on a local PostgreSQL 16 with a stub for Supabase's `auth` schema and `pg_cron` (87 checks plus concurrent-session race tests).
It has **not** been run against a real Supabase project, and the UI has not been checked visually in real desktop/mobile browsers.

## Limitations (demo)
- Data lives in `localStorage`, not shared between users or devices; two people cannot really compete for a slot unless they use the same browser profile.
- Deadlines, reminders and completion are processed on the next open or every second while a tab is open (not when the browser is closed).
- The browser clock is trusted (the real backend uses the server clock).
- The ending-soon pop-up and the reminder notification are created by the open page, so they appear when the owner has the site open (or opens it again inside the last 30 minutes).
- `supabase-setup.sql` is **not connected** to the website. It was tested only on a local PostgreSQL with stubs, not on a live Supabase project.
- Booking Calendar shows other users' names (intended for a shared facility view).
- No payment features and no separate physical courts, by design.
