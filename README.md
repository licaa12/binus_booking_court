# BINUS Multifunction Court

Student project prototype. **Not an official BINUS or BINUSMAYA service**, and no integration exists.

## Run
    python3 -m http.server 8000   # open http://localhost:8000
    # or just open index.html

GitHub Pages: upload `index.html`, `style.css`, `script.js`, then Settings → Pages → deploy from branch `main` / root.

## Demo accounts
| Role | Email | Password |
|---|---|---|
| Student | student@binus.ac.id | student123 |
| Lecturer | lecturer@binus.ac.id | lecturer123 |
| Staff | staff@binus.ac.id | staff123 |
| Administrator | admin@binus.ac.id | admin123 |
| Administrator (previous version) | admin@binus.demo | admin123 |

You can also register your own Student/Lecturer/Staff account. Passwords are stored in plain text in localStorage: demo only, never reuse a real password.

## One physical court, one shared calendar
Basketball, Volleyball, Futsal, Badminton and Multifunction Court are five activity options for the **same single court**. Every booking is checked against all existing bookings of every activity, using `newStart < existingEnd AND newEnd > existingStart`. Back-to-back slots (11:00 end, 11:00 start) are allowed.

Bookings in **Pending Approval**, **Approved** and **Checked-in** occupy the court. **Rejected**, **Cancelled**, **Expired** and **No-show** do not occupy the whole court.

## Booking rules
- **Sports activities:** approved automatically if the court is free.
- **Multifunction Court:** non-sports only. The slot is held immediately as Pending Approval for **exactly 1 hour from submission**. An admin can Approve or Reject (reason required). With no decision, the request becomes **Approved automatically** at the deadline.
- **Minimum booking duration:** 30 minutes.
- **Timezone:** all displayed dates and times use **Asia/Jakarta (WIB)**.

## Check-in system
Check-in opens **30 minutes before** the booking start time and closes **30 minutes after** it.

Example for a 14:00–15:00 booking:
- Check-in opens: 13:30
- Check-in deadline: 14:30

Button states:
- **Red — Check-in Unavailable** before the window opens. Clicking shows the exact opening time and does not change the booking.
- **Blue — Check In Now** while the window is open. A confirmation dialog is shown before processing.
- **Green — Check-in Successful** after check-in. The button is disabled and the check-in timestamp is recorded.
- **Gray — Check-in Closed** only if the deadline was missed before the No-show pass has run.

## Automatic No-show and remaining time release
At **start time + 30 minutes**, an Approved booking that was not checked in becomes **No-show**:
- the original booking record is preserved;
- the cancellation timestamp is stored;
- the student is notified;
- check-in is blocked;
- only the **remaining future time** is released, and only if the remaining time is at least 30 minutes.

Example: 14:00–15:00, no check-in. At 14:30 the booking becomes No-show and only 14:30–15:00 may be booked by another student.

## Notifications
Stored per user in the browser:
1. Check-in window opened.
2. Reminder 10 minutes before the No-show deadline.
3. Automatic No-show cancellation.
4. Successful check-in.
5. Existing approval / rejection / submission notifications.

## Admin check-in monitor
Admins have a **Check-in Monitor** page with:
- students awaiting check-in;
- successful check-ins and timestamps;
- No-show / automatic cancellation history;
- released remaining time;
- manual **Verify arrival** action with administrator identity, timestamp and audit log;
- audit log of approvals, rejections, self check-ins and manual verifications.

## Standardized colors
- **Red `#DC2626`** — rejected, cancelled, No-show, errors, unavailable slots, check-in unavailable.
- **Green `#16A34A`** — approved, available, checked-in, successful operations.
- **Orange `#F59E0B`** — pending approval, waiting for check-in, reminders.
- **Blue `#2563EB`** — information, instructions, check-in available.
- **Gray** — disabled, expired, inactive.

## Limitations (important)
This is still a **browser-only demo**:
- Data lives in `localStorage` and is **not shared between users or devices**.
- A browser cannot run code while the site is closed. The 1-hour hold, check-in window and No-show deadline are stored as timestamps and processed **on the next open** or every second while open.
- The clock is the browser clock, not a trusted server clock.
- Notifications are in-app only; no email is sent.
- Manual verification and admin actions are protected only by the local demo login.
- The included `supabase-setup.sql` is **not connected** to this front end and **has not been tested against a live project**.

## Supabase / backend setup
A `supabase-setup.sql` file is included for real server-side behavior. It provides:
- tables for profiles, facilities, bookings, notifications and audit log;
- an exclusion constraint that prevents overlapping active bookings;
- server-side 1-hour hold, check-in window, reminder and No-show logic;
- `pg_cron` scheduling;
- admin-only approve/reject and manual verification functions;
- row-level security.

To use it:
1. Create a Supabase project.
2. Enable `pg_cron` in Database → Extensions.
3. Run `supabase-setup.sql` in the SQL editor.
4. Create admin users in Authentication, then run:
   `update profiles set role = 'admin' where email = 'you@binus.ac.id';`
5. Replace the localStorage reads/writes in `script.js` with Supabase client calls using only the public anon key.

Environment variables required only after connecting Supabase:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`

Never put a service-role key in the browser. The current files do **not** use Supabase yet.

## Manual testing checklist
1. Student login/logout; admin login/logout.
2. Sports booking auto-approves when the slot is free.
3. Overlapping sports booking is rejected.
4. Multifunction request becomes Pending Approval and shows a live 1-hour countdown.
5. Admin Approve / Reject (reject requires reason).
6. Check-in button is red before start − 30 min; clicking shows the exact opening time.
7. At start − 30 min the button turns blue and opens a confirmation dialog.
8. After confirm, the button turns green, status is Checked-in and the timestamp remains after refresh.
9. Duplicate check-in is prevented.
10. Reminder notification appears 10 minutes before the No-show deadline.
11. At start + 30 min, an Approved booking becomes No-show automatically.
12. No-show booking remains in history and shows the cancellation timestamp.
13. Remaining time is released only if it is at least 30 minutes.
14. A second student can book the released remaining time and cannot overlap it.
15. Admin Check-in Monitor lists awaiting, checked-in and No-show bookings.
16. Admin manual verification records the admin, timestamp and audit entry.
17. All displayed times use WIB.
18. Layout works on desktop and mobile.

## Vercel deployment
This is a static site, so no build step is needed:
1. Push `index.html`, `style.css`, `script.js`, `README.md` (and optionally `supabase-setup.sql`) to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Framework preset: **Other**; root directory: **./**; build command: none; output directory: **./**.
4. Deploy. Vercel will serve `index.html` at the project URL.
5. If Supabase is later connected, add `SUPABASE_URL` and `SUPABASE_ANON_KEY` in Vercel Project Settings → Environment Variables, and redeploy.

Do not claim the Supabase features work until the SQL has been run and the front end has actually been switched from localStorage to Supabase.
