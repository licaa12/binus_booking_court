/* BINUS Multifunction Court — DEMO MODE (localStorage).
   Data is stored only in this browser and is never shared between users.
   All displayed dates and times use Asia/Jakarta (WIB). */
const $ = s => document.querySelector(s), KEY = 'binusFbsDemo';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const SPORTS = ['Basketball', 'Futsal', 'Volleyball', 'Badminton', 'Other sport'];
const PEND = 'Pending Approval';
const cls = s => s.split(' ')[0];
const badge = s => `<span class="b ${cls(s)}">${s}</span>`;

/* WIB time helpers */
const WIB = 'Asia/Jakarta', WIB_OFFSET = 7 * 3600000;
const today = () => new Intl.DateTimeFormat('en-CA', {timeZone: WIB, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date());
const ts = (d, t) => { const [y, m, dd] = d.split('-').map(Number), [hh, mm] = t.split(':').map(Number); return Date.UTC(y, m - 1, dd, hh, mm) - WIB_OFFSET; };
const fmtT = ms => new Intl.DateTimeFormat('en-GB', {timeZone: WIB, hour: '2-digit', minute: '2-digit', hour12: false}).format(new Date(ms));
const fmtDT = ms => new Intl.DateTimeFormat('en-GB', {timeZone: WIB, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false}).format(new Date(ms)) + ' WIB';
const cdText = d => { const r = Math.max(0, Math.ceil((d - Date.now()) / 1000)), p = n => String(n).padStart(2, '0'); return `${p(Math.floor(r / 3600))}:${p(Math.floor(r % 3600 / 60))}:${p(r % 60)}`; };

const HOLD_MS = 3600000;
const CHECKIN_OPEN_BEFORE = 1800000;
const CHECKIN_DEADLINE_AFTER = 1800000;
const REMINDER_BEFORE = 600000;
const MIN_DURATION = 1800000;

const DEMO = [
  {id: 'u1', sid: 'S240001', name: 'Alex Student', email: 'student@binus.ac.id', pw: 'student123', role: 'user', type: 'Student', phone: '0812-0000-0001', department: 'Computer Science'},
  {id: 'u2', sid: 'L100021', name: 'Taylor Lecturer', email: 'lecturer@binus.ac.id', pw: 'lecturer123', role: 'user', type: 'Lecturer', phone: '0812-0000-0002', department: 'Faculty of Computing'},
  {id: 'u3', sid: 'ST0081', name: 'Jordan Staff', email: 'staff@binus.ac.id', pw: 'staff123', role: 'user', type: 'Staff', phone: '0812-0000-0003', department: 'Facility Management'},
  {id: 'a2', sid: 'A0001', name: 'Morgan Admin', email: 'admin@binus.ac.id', pw: 'admin123', role: 'admin', type: 'Administrator', phone: '0812-0000-0010', department: 'Administration'},
  {id: 'a1', sid: 'A0000', name: 'Administrator', email: 'admin@binus.demo', pw: 'admin123', role: 'admin', type: 'Administrator', phone: '', department: ''}
];

function seed() {
  const f = (id, name, icon, cap, desc, hall) => ({id, name, icon, cap, desc, open: '07:00', close: '21:00', available: true, hall: !!hall});
  return {
    v3: 1, v4: 1, v5: 1, hold: 0,
    users: DEMO.map(d => ({...d})),
    facilities: [
      f('f1', 'Basketball Court', '🏀', 30, 'Indoor full-size court with spectator seating.'),
      f('f2', 'Futsal Court', '⚽', 20, 'Synthetic-floor futsal court with goals provided.'),
      f('f3', 'Volleyball Court', '🏐', 24, 'Competition-size court with adjustable net.'),
      f('f4', 'Badminton Court', '🏸', 8, 'Marked badminton court with net and posts.'),
      f('f5', 'Multifunction Court', '🎭', 100, 'Space for non-sports campus activities: dance, music, rehearsals and organization events. Needs admin approval.', true)
    ],
    bookings: [], notes: [], audit: []
  };
}
let db; try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
db = db || seed();
db.audit = db.audit || []; db.notes = db.notes || []; db.bookings = db.bookings || []; db.facilities = db.facilities || []; db.users = db.users || [];
DEMO.forEach(d => { if (!db.users.some(u => u.email === d.email)) db.users.push({...d}); });
db.users.forEach(u => {
  u.phone = u.phone || '';
  u.department = u.department || '';
  u.sid = u.sid || (u.role === 'admin' ? 'A' : 'U') + u.id.toUpperCase().slice(0, 5);
  u.type = u.type || (u.role === 'admin' ? 'Administrator' : 'Student');
});
if (!db.v3) {
  db.v3 = 1; db.hold = 0;
  db.facilities.forEach(f => { if (f.id === 'f5') { Object.assign(f, {name: 'Multifunction Court', icon: '🎭', hall: true, desc: 'Space for non-sports campus activities: dance, music, rehearsals and organization events. Needs admin approval.'}); } });
  db.bookings.forEach(b => { if (b.status === 'Confirmed') b.status = 'Approved'; });
}
if (!db.v4) { db.v4 = 1; db.bookings.forEach(b => { if (b.status === PEND) b.hold = b.created + HOLD_MS; }); }
if (!db.v5) {
  db.v5 = 1;
  db.bookings.forEach(b => {
    b.checkedInAt = b.checkedInAt ?? null;
    b.checkinMethod = b.checkinMethod ?? null;
    b.verifiedBy = b.verifiedBy ?? null;
    b.verifiedAt = b.verifiedAt ?? null;
    b.noShowAt = b.noShowAt ?? null;
    b.releasedFrom = b.releasedFrom ?? null;
    b.releasedTo = b.releasedTo ?? null;
    b.notifiedOpen = b.notifiedOpen ?? false;
    b.notifiedReminder = b.notifiedReminder ?? false;
    b.notifiedNoShow = b.notifiedNoShow ?? false;
    b.auto = b.auto ?? false;
  });
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
save();

let me = null;
const S = {
  tab: 'sports', auth: 'login', fdate: today(), edit: null, pick: null,
  af: {date: '', fid: '', cat: '', st: ''},
  rep: {per: 'month', val: today().slice(0, 7), fid: '', cat: '', st: ''},
  cal: {view: 'day', date: today(), fid: ''},
  ntFilter: 'all',
  pendingBooking: null
};

const fname = id => (db.facilities.find(f => f.id === id) || {}).name || '(removed)';
const uname = id => (db.users.find(u => u.id === id) || {}).name || '?';
const active = b => b.status === PEND || b.status === 'Approved';
const occupies = b => active(b) || b.status === 'Checked-in';
const notify = (u, msg) => db.notes.push({id: uid(), uid: u, msg, at: Date.now(), read: false});
function toast(m) { const t = $('#toast'); t.textContent = m; t.className = 'toast show'; clearTimeout(toast.t); toast.t = setTimeout(() => t.className = 'toast', 3200); }
function openDlg(html) { const d = $('#dlg'); d.innerHTML = html; if (!d.open) d.showModal(); }

function reload() { try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && x.bookings) db = x; } catch (e) {} }

function process() {
  reload();
  let ch = false;
  const now = Date.now();
  db.bookings.forEach(b => {
    if (b.status === PEND && b.hold && b.hold <= now) {
      b.status = 'Approved'; b.auto = true; b.decidedAt = b.hold; b.hold = null; ch = true;
      notify(b.uid, `Approved automatically: "${b.title}" (${b.date}, ${b.start}–${b.end}) had no administrator decision within 1 hour.`);
    }
    if (b.status === 'Approved') {
      const start = ts(b.date, b.start), end = ts(b.date, b.end);
      const openAt = start - CHECKIN_OPEN_BEFORE, deadline = start + CHECKIN_DEADLINE_AFTER;

      if (!b.notifiedOpen && now >= openAt && now < deadline) {
        b.notifiedOpen = true; ch = true;
        notify(b.uid, `Check-in is now open for "${b.title}" (${b.date}, ${b.start}–${b.end}). Please check in before ${fmtT(deadline)} WIB.`);
      }
      if (!b.notifiedReminder && now >= deadline - REMINDER_BEFORE && now < deadline) {
        b.notifiedReminder = true; ch = true;
        notify(b.uid, `Reminder: check-in for "${b.title}" closes at ${fmtT(deadline)} WIB. If you do not check in, the booking will be cancelled automatically.`);
      }
      if (now >= deadline) {
        b.status = 'No-show'; b.noShowAt = now; b.notifiedNoShow = true; ch = true;
        let released = false;
        if (end - now >= MIN_DURATION) { b.releasedFrom = now; b.releasedTo = end; released = true; }
        notify(b.uid, `Your booking "${b.title}" (${b.date}, ${b.start}–${b.end}) has been cancelled because you did not check in within the allowed 30-minute period.` + (released ? ` The remaining time ${fmtT(b.releasedFrom)}–${b.end} WIB has been released for other bookings.` : ''));
        db.audit.push({id: uid(), at: now, by: null, action: 'no-show', bid: b.id, detail: 'Automatically cancelled at the check-in deadline'});
      }
    }
  });
  if (ch) save();
  return ch;
}

function validate(fid, date, s, e, n, ignore) {
  const f = db.facilities.find(x => x.id === fid);
  if (!f) return 'Select a facility.';
  if (!f.available) return `${f.name} is currently closed for booking.`;
  if (!date || !s || !e) return 'Select a date, start time and end time.';
  const startMs = ts(date, s), endMs = ts(date, e);
  if (endMs <= startMs) return 'End time must be after start time.';
  if (startMs < Date.now()) return 'Start time must be in the future.';
  if (s < f.open || e > f.close) return `${f.name} operates ${f.open}–${f.close}.`;
  if (endMs - startMs < MIN_DURATION) return 'Minimum booking duration is 30 minutes.';
  if (!(n >= 1)) return 'Enter the number of participants.';
  if (n > f.cap) return `Participants (${n}) exceed the capacity of ${f.cap} set for ${f.name}.`;
  const c = db.bookings.find(b => b.id !== ignore && b.date === date && occupies(b) && s < b.end && e > b.start);
  if (c) return 'This time slot is unavailable because the court has already been reserved.';
  return '';
}

/* v5: pre-submission confirmation. Validation happens, then a modal is shown.
   The actual insert only happens in confirmBooking() after the user clicks Confirm. */
function book(ev) {
  ev.preventDefault(); process();
  const f = Object.fromEntries(new FormData(ev.target));
  const fid = f.fid, n = +f.n;
  const other = !!(db.facilities.find(x => x.id === fid) || {}).hall;
  const err = validate(fid, f.date, f.start, f.end, n);
  if (err) { $('#err').textContent = err; return; }
  if (other) {
    if (!f.title || !f.title.trim()) { $('#err').textContent = 'Activity name is required.'; return; }
    if (!f.desc || !f.desc.trim()) { $('#err').textContent = 'Activity description is required.'; return; }
    if (!f.purpose || !f.purpose.trim()) { $('#err').textContent = 'Booking purpose is required.'; return; }
  }
  $('#err').textContent = '';
  S.pendingBooking = {fid, date: f.date, start: f.start, end: f.end, n,
    title: f.title || '', desc: f.desc || '', purpose: f.purpose || '', other};
  showBookingConfirm(other);
}

function showBookingConfirm(other) {
  const p = S.pendingBooking; if (!p) return;
  const fac = db.facilities.find(x => x.id === p.fid); if (!fac) return;
  const start = ts(p.date, p.start), openAt = start - CHECKIN_OPEN_BEFORE, deadline = start + CHECKIN_DEADLINE_AFTER;
  const checkinRows = other ? '' : `<div>Check-in opens <b>${fmtT(openAt)} WIB</b></div><div>Check-in deadline <b>${fmtT(deadline)} WIB</b></div>`;
  openDlg(`<h3>Review &amp; Confirm Booking</h3>
    <div class="confirmation-details">
      <div>Facility <b>${esc(fac.name)}</b></div>
      <div>Category <b>${other ? 'Other Activities' : 'Sports'}</b></div>
      <div>Activity <b>${esc(other ? p.title : fac.name)}</b></div>
      <div>Date <b>${p.date}</b></div>
      <div>Time <b>${p.start}–${p.end}</b></div>
      <div>Participants <b>${p.n}</b></div>
      <div>Status on Submit <b>${other ? 'Pending Approval' : 'Approved'}</b></div>
      ${checkinRows}
    </div>
    <button class="p" onclick="confirmBooking()">${other ? 'Submit Request' : 'Confirm Booking'}</button>
    <button type="button" class="s" onclick="$('#dlg').close(); S.pendingBooking=null;">Cancel</button>`);
}

function confirmBooking() {
  const p = S.pendingBooking; S.pendingBooking = null;
  if (!p) return;
  $('#dlg').close();
  process(); const NOW = Date.now();
  const err = validate(p.fid, p.date, p.start, p.end, p.n);
  if (err) { toast(err); return; }
  const b = {
    id: uid(), uid: me.id, fid: p.fid, cat: p.other ? 'Other Activities' : 'Sports',
    title: p.other ? p.title : fname(p.fid), desc: p.desc || '', purpose: p.purpose || '',
    n: p.n, date: p.date, start: p.start, end: p.end, created: NOW, reason: '',
    status: p.other ? PEND : 'Approved', hold: p.other ? NOW + HOLD_MS : null,
    checkedInAt: null, checkinMethod: null, verifiedBy: null, verifiedAt: null,
    noShowAt: null, releasedFrom: null, releasedTo: null,
    notifiedOpen: false, notifiedReminder: false, notifiedNoShow: false, auto: false
  };
  db.bookings.push(b);
  notify(me.id, p.other
    ? `Request "${b.title}" submitted. Status: Pending Approval. The slot is held for you. An administrator has 1 hour to decide; with no decision it is approved automatically.`
    : `Booking approved automatically: ${fname(p.fid)} on ${b.date}, ${b.start}–${b.end}.`);
  save();
  toast(p.other ? 'Request submitted. The slot is held for 1 hour.' : 'Booking approved automatically.');
  showBookingSuccess(b, p.other);
}

function showBookingSuccess(b, other) {
  const start = ts(b.date, b.start), openAt = start - CHECKIN_OPEN_BEFORE, deadline = start + CHECKIN_DEADLINE_AFTER;
  const extra = other
    ? `<div>Hold expires <b>${b.hold ? fmtDT(b.hold) : '—'}</b></div>`
    : `<div>Check-in opens <b>${fmtT(openAt)} WIB</b></div><div>Check-in deadline <b>${fmtT(deadline)} WIB</b></div>`;
  openDlg(`<h3>${other ? 'Request Submitted' : 'Booking Confirmed'}</h3>
    <div class="confirmation-details">
      <div>Booking ID <b>${bid(b)}</b></div>
      <div>Facility <b>${esc(fname(b.fid))}</b></div>
      <div>Date <b>${b.date}</b></div>
      <div>Time <b>${b.start}–${b.end}</b></div>
      <div>Status <b>${b.status}</b></div>
      ${extra}
    </div>
    <button class="secondary-btn" onclick="$('#dlg').close(); location.hash='#/my';">Close</button>`);
}

function cancel(id) {
  process();
  const b = db.bookings.find(x => x.id === id);
  if (!b || !active(b) || (me.role !== 'admin' && ts(b.date, b.start) < Date.now())) return toast('This booking can no longer be cancelled.');
  if (!confirm('Cancel this booking? The time slot will be released.')) return;
  b.status = 'Cancelled';
  notify(b.uid, `Booking "${b.title}" (${b.date}, ${b.start}–${b.end}) was cancelled${me.role === 'admin' ? ' by an administrator' : ''}.`);
  save(); render(); toast('Booking cancelled.');
}

function approve(id) {
  if (!me || me.role !== 'admin') return;
  process(); const b = db.bookings.find(x => x.id === id);
  if (!b || b.status !== PEND) { render(); return toast('This request is no longer pending (it may have expired).'); }
  b.status = 'Approved'; b.hold = null; b.decidedAt = Date.now();
  notify(b.uid, `Approved: "${b.title}" on ${b.date}, ${b.start}–${b.end}.`);
  db.audit.push({id: uid(), at: Date.now(), by: me.id, action: 'approve', bid: b.id, detail: 'Request approved by administrator'});
  save(); render(); toast('Request approved.');
}

function rejectDlg(id) {
  openDlg(`<h3>Reject request</h3><form onsubmit="reject(event,'${id}')"><label>Rejection reason</label><textarea name="r" required rows="3"></textarea>
  <button class="p">Reject request</button> <button type="button" class="s" onclick="$('#dlg').close()">Keep pending</button></form>`);
}
function reject(ev, id) {
  if (!me || me.role !== 'admin') return;
  ev.preventDefault(); process(); const b = db.bookings.find(x => x.id === id);
  if (b && b.status === PEND) {
    b.status = 'Rejected'; b.hold = null; b.reason = new FormData(ev.target).get('r');
    notify(b.uid, `Rejected: "${b.title}". Reason: ${b.reason}. The time slot was released.`);
    db.audit.push({id: uid(), at: Date.now(), by: me.id, action: 'reject', bid: b.id, detail: b.reason});
    save(); toast('Request rejected, slot released.');
  } else toast('This request is no longer pending.');
  $('#dlg').close(); render();
}

/* Check-in */
function checkinBtn(b) {
  if (b.status === 'Checked-in') {
    const when = b.checkedInAt ? fmtDT(b.checkedInAt) : '';
    return `<button class="ci ci-green" disabled>✓ Check-in Successful</button>${when ? `<br><span class="m">${when}${b.checkinMethod === 'admin' ? ' · admin verified' : ''}</span>` : ''}`;
  }
  if (b.status === 'No-show') {
    return `<button class="ci ci-red" disabled>No-show</button>${b.noShowAt ? `<br><span class="m">${fmtDT(b.noShowAt)}</span>` : ''}`;
  }
  if (b.status === 'Approved') {
    const start = ts(b.date, b.start), openAt = start - CHECKIN_OPEN_BEFORE, deadline = start + CHECKIN_DEADLINE_AFTER, now = Date.now();
    if (now < openAt) return `<button class="ci ci-red" onclick="checkinAttempt('${b.id}')">Check-in Unavailable</button><br><span class="m">Opens ${fmtT(openAt)} WIB</span>`;
    if (now <= deadline) return `<button class="ci ci-blue" onclick="checkinAttempt('${b.id}')">Check In Now</button><br><span class="m">Open until ${fmtT(deadline)} WIB</span>`;
    return `<button class="ci ci-gray" disabled>Check-in Closed</button>`;
  }
  if (b.status === PEND) return `<span class="m">Awaiting approval</span>`;
  return `<span class="m">—</span>`;
}
function checkinAttempt(id) {
  process();
  const b = db.bookings.find(x => x.id === id); if (!b) return;
  if (me.role !== 'admin' && b.uid !== me.id) return toast('You can only check in your own bookings.');
  if (b.status === 'Checked-in') return toast('This booking is already checked in.');
  if (b.status !== 'Approved') return toast('Only approved bookings can be checked in.');
  const start = ts(b.date, b.start), openAt = start - CHECKIN_OPEN_BEFORE, deadline = start + CHECKIN_DEADLINE_AFTER, now = Date.now();
  if (now < openAt) return toast(`Check-in is not available yet. You can check in starting at ${fmtT(openAt)} WIB.`);
  if (now > deadline) { process(); render(); return toast('The check-in window has closed. This booking is being marked as No-show.'); }
  openDlg(`<h3>Confirm check-in</h3><p class="muted">Booking: <b>${esc(b.title)}</b><br>${b.date}, ${b.start}–${b.end} WIB<br>${esc(fname(b.fid))}</p>
  <button class="p" onclick="doCheckin('${b.id}')">Confirm check-in</button> <button type="button" class="s" onclick="$('#dlg').close()">Cancel</button>`);
}
function doCheckin(id) {
  $('#dlg').close(); process();
  const b = db.bookings.find(x => x.id === id); if (!b) return;
  if (me.role !== 'admin' && b.uid !== me.id) return toast('You can only check in your own bookings.');
  if (b.status === 'Checked-in') return toast('This booking is already checked in.');
  if (b.status !== 'Approved') return toast('Only approved bookings can be checked in.');
  const start = ts(b.date, b.start), deadline = start + CHECKIN_DEADLINE_AFTER, now = Date.now();
  if (now < start - CHECKIN_OPEN_BEFORE) return toast(`Check-in is not available yet. You can check in starting at ${fmtT(start - CHECKIN_OPEN_BEFORE)} WIB.`);
  if (now > deadline) { process(); render(); return toast('The check-in window has closed.'); }
  b.status = 'Checked-in'; b.checkedInAt = now; b.checkinMethod = 'self';
  db.audit.push({id: uid(), at: now, by: me.id, action: 'check-in', bid: b.id, detail: 'Student self check-in'});
  notify(b.uid, `Check-in successful for "${b.title}" (${b.date}, ${b.start}–${b.end}).`);
  save(); render(); toast('Check-in successful.');
}
function verifyDlg(id) {
  if (!me || me.role !== 'admin') return;
  const b = db.bookings.find(x => x.id === id); if (!b) return;
  openDlg(`<h3>Verify student arrival</h3><p class="muted">Booking: <b>${esc(b.title)}</b><br>${b.date}, ${b.start}–${b.end} WIB<br>Student: ${esc(uname(b.uid))}</p>
  <p class="m">This will mark the booking as Checked-in and record your identity and the verification time.</p>
  <button class="p" onclick="manualVerify('${b.id}')">Verify arrival</button> <button type="button" class="s" onclick="$('#dlg').close()">Cancel</button>`);
}
function manualVerify(id) {
  if (!me || me.role !== 'admin') return;
  $('#dlg').close(); process();
  const b = db.bookings.find(x => x.id === id); if (!b) return;
  if (b.status === 'Checked-in') return toast('This booking has already been checked in.');
  if (b.status !== 'Approved') return toast('Only approved bookings awaiting check-in can be verified.');
  const now = Date.now();
  b.status = 'Checked-in'; b.checkedInAt = now; b.checkinMethod = 'admin'; b.verifiedBy = me.id; b.verifiedAt = now;
  db.audit.push({id: uid(), at: now, by: me.id, action: 'manual-checkin', bid: b.id, detail: `Arrival verified by ${me.name}`});
  notify(b.uid, `Your attendance for "${b.title}" (${b.date}, ${b.start}–${b.end}) was verified by an administrator.`);
  save(); render(); toast('Arrival verified and booking marked as Checked-in.');
}

/* Auth */
function authSubmit(ev) {
  ev.preventDefault(); const f = Object.fromEntries(new FormData(ev.target)), em = f.email.trim().toLowerCase(), err = $('#err');
  if (S.auth === 'login') {
    const u = db.users.find(x => x.email === em && x.pw === f.pw);
    if (!u) return err.textContent = 'Email or password is incorrect.';
    sessionStorage.setItem('u', u.id); location.hash = u.role === 'admin' ? '#/ad' : '#/d'; render();
  } else {
    if (f.pw.length < 6) return err.textContent = 'Password must be at least 6 characters.';
    if (db.users.some(x => x.email === em)) return err.textContent = 'This email is already registered.';
    const u = {id: uid(), sid: 'U' + Date.now().toString().slice(-6), name: f.name.trim(), email: em, pw: f.pw, role: 'user', type: f.type, phone: '', department: ''};
    db.users.push(u); save(); sessionStorage.setItem('u', u.id); location.hash = '#/d'; render(); toast('Account created. Welcome!');
  }
}
const logout = () => { sessionStorage.removeItem('u'); location.hash = '#/'; render(); };
const authView = () => { const lg = S.auth === 'login'; return `<form class="login-card" onsubmit="authSubmit(event)">
<p class="eyebrow purple">${lg ? 'WELCOME BACK' : 'JOIN THE SYSTEM'}</p><h2>${lg ? 'Sign in to your account' : 'Create an account'}</h2>
<p class="muted">${lg ? 'Use a demo account or create your own.' : 'Register as a student, lecturer or staff member.'}</p>
${lg ? '' : `<label>Full name</label><input name="name" required><label>I am a</label><select name="type"><option>Student</option><option>Lecturer</option><option>Staff</option></select>`}
<label>Email</label><input name="email" type="email" required autocomplete="username"><label>Password</label><input name="pw" type="password" required autocomplete="current-password">
<div id="err" class="form-error" role="alert"></div><button class="primary-btn full">${lg ? 'Sign in' : 'Register'}</button>
<button type="button" class="secondary-btn full" onclick="S.auth='${lg ? 'register' : 'login'}';render()">${lg ? 'Create an account' : 'I already have an account'}</button>
${lg ? `<div class="demo-box"><strong>Demo accounts (click to fill)</strong>${DEMO.slice(0, 4).map(d => `<button type="button" class="demo-account" onclick="demoFill('${d.email}','${d.pw}')"><span>${d.type}</span><small>${d.email}</small></button>`).join('')}</div>` : ''}
<p class="tiny-note">Prototype only. Do not enter real BINUS credentials.</p></form>`; };
const demoFill = (e, p) => { const f = document.querySelector('.login-card'); f.elements.email.value = e; f.elements.pw.value = p; };

/* Shared view helpers */
const tbl = (h, rows) => rows.length ? `<div class="tw"><table><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '<div class="card empty">Nothing to show yet.</div>';
const stat = (n, l, i = '▤', c = 'lavender') => `<article class="stat-card"><div class="stat-icon ${c}">${i}</div><p>${l}</p><strong>${n}</strong></article>`;
const sel = (name, opts, v, js) => `<select ${js ? `onchange="${js}"` : `name="${name}"`}>${opts.map(o => `<option value="${esc(o[0])}" ${o[0] === v ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
const fopts = (all) => (all ? [['', 'All facilities']] : []).concat(db.facilities.map(f => [f.id, f.name]));
const sopts = [['', 'All statuses'], [PEND, PEND], ['Approved', 'Approved'], ['Checked-in', 'Checked-in'], ['No-show', 'No-show'], ['Rejected', 'Rejected'], ['Cancelled', 'Cancelled'], ['Expired', 'Expired']];
const copts = [['', 'All categories'], ['Sports', 'Sports'], ['Other Activities', 'Other Activities']];
const slot = b => `${b.date}<br><span class="m">${b.start}–${b.end}</span>`;
const stCell = b => {
  let s = badge(b.status);
  if (b.status === PEND) s += `<br><span class="m">Auto-approves in <b class="cd" data-dl="${b.hold || 0}">${b.hold ? cdText(b.hold) : '—'}</b></span>`;
  if (b.auto) s += '<br><span class="m">Auto-approved after 1 hour</span>';
  if (b.reason) s += `<br><span class="m">Reason: ${esc(b.reason)}</span>`;
  if (b.status === 'Approved') {
    const start = ts(b.date, b.start), openAt = start - CHECKIN_OPEN_BEFORE, deadline = start + CHECKIN_DEADLINE_AFTER, now = Date.now();
    if (now < openAt) s += `<br><span class="m">Check-in opens ${fmtT(openAt)} WIB</span>`;
    else if (now <= deadline) s += `<br><span class="m ci-text-blue">Check-in available until ${fmtT(deadline)} WIB</span>`;
  }
  if (b.status === 'Checked-in' && b.checkedInAt) s += `<br><span class="m">Checked in ${fmtDT(b.checkedInAt)}${b.checkinMethod === 'admin' ? ' · verified by admin' : ''}</span>`;
  if (b.status === 'No-show') {
    if (b.noShowAt) s += `<br><span class="m">No-show at ${fmtDT(b.noShowAt)}</span>`;
    if (b.releasedFrom) s += `<br><span class="m">Released ${fmtT(b.releasedFrom)}–${b.end} WIB</span>`;
  }
  return s;
};

/* User views */
const ORDER = ['f1', 'f3', 'f2', 'f4', 'f5'], ART = {f1: 'basketball', f2: 'futsal', f3: 'volleyball', f4: 'badminton', f5: 'hall'};
const fcard = f => `<article class="facility-card" onclick="pick('${f.id}')"><div class="facility-art art-${ART[f.id] || 'hall'}">${f.icon}</div><div class="facility-info"><h3>${esc(f.name)}</h3><p>${esc(f.desc)}</p><p class="cap">Capacity ${f.cap} · ${f.hall ? 'Admin approval required' : 'Approved instantly'}</p><div class="facility-bottom"><span class="status ${f.available ? '' : 'maintenance'}">${f.available ? 'Available' : 'Maintenance'}</span><button class="small-btn">Book now</button></div></div></article>`;
function pick(id) {
  const f = db.facilities.find(x => x.id === id);
  if (!f || !f.available) return toast((f ? f.name : 'This facility') + ' is currently unavailable for booking.');
  S.pick = id; location.hash = '#/book'; render();
}
const pendTbl = () => tbl(['Activity', 'Requested by', 'Date and time', 'People', 'Time left', 'Actions'], db.bookings.filter(b => b.status === PEND).sort((a, b) => a.created - b.created).map(b => `<tr><td><b>${esc(b.title)}</b><br><span class="m">${esc(b.desc)}</span></td><td>${esc(uname(b.uid))}</td><td>${slot(b)}</td><td>${b.n}</td><td><b class="cd" data-dl="${b.hold || 0}">${b.hold ? cdText(b.hold) : '—'}</b></td><td><button class="p" onclick="approve('${b.id}')">Approve</button><button class="d" onclick="rejectDlg('${b.id}')">Reject</button><button class="s" onclick="detail('${b.id}')">Details</button></td></tr>`));

function dView() {
  const mine = db.bookings.filter(b => b.uid === me.id), c = s => mine.filter(b => b.status === s).length;
  const up = mine.filter(b => occupies(b) && ts(b.date, b.end) >= Date.now()).sort((a, b) => ts(a.date, a.start) - ts(b.date, b.start));
  return `<div class="welcome-row"><div><p class="eyebrow purple">YOUR BOOKING SPACE</p><h1>Good day, ${esc(me.name.split(' ')[0])} 👋</h1><p class="muted">Choose a facility to start a booking.</p></div></div>
<div class="stats-grid">${stat(mine.length, 'Total bookings', '▤', 'st-blue')}${stat(c('Approved'), 'Approved', '✓', 'st-green')}${stat(c(PEND), 'Pending approval', '◷', 'st-orange')}${stat(db.facilities.filter(f => f.available).length, 'Available facilities', '⌂', 'st-green')}</div>
<div class="section-heading"><div><h2>Book a facility</h2><p class="muted">Select a card to open its booking form.</p></div></div>
<div class="facility-grid">${ORDER.map(id => db.facilities.find(f => f.id === id)).filter(Boolean).map(fcard).join('')}</div>
<div class="section-heading"><h2>Upcoming bookings</h2><a class="text-btn" href="#/my">See all →</a></div>
${tbl(['Activity', 'Facility', 'Date and time', 'Status', 'Check-in'], up.slice(0, 5).map(b => `<tr><td><button class="small-btn" onclick="detail('${b.id}')">${esc(b.title)}</button></td><td>${esc(fname(b.fid))}</td><td>${slot(b)}</td><td>${stCell(b)}</td><td>${checkinBtn(b)}</td></tr>`))}
<div class="section-heading"><h2>Recent booking activity</h2><a class="text-btn" href="#/hist">History →</a></div>
${tbl(['Booked on', 'Facility', 'Activity', 'Status'], mine.slice().sort((a, b) => b.created - a.created).slice(0, 5).map(b => `<tr><td>${fmtDT(b.created)}</td><td>${esc(fname(b.fid))}</td><td>${esc(b.title)}</td><td>${badge(b.status)}</td></tr>`))}`;
}

const bid = b => 'BSF-' + b.id.toUpperCase();
const bars = a => { const m = Math.max(1, ...a.map(x => x[1])); return a.map(([l, n]) => `<div class="bar-row"><span>${esc(l)}</span><div class="bar-track"><div class="bar-fill" style="width:${n / m * 100}%"></div></div><b>${n}</b></div>`).join(''); };

function detail(id) {
  const b = db.bookings.find(x => x.id === id); if (!b) return;
  const r = (l, v) => v ? `<div>${l} <b>${esc(v)}</b></div>` : '';
  const start = ts(b.date, b.start), openAt = start - CHECKIN_OPEN_BEFORE, deadline = start + CHECKIN_DEADLINE_AFTER;
  let extra = '';
  if (b.status === 'Approved' || b.status === 'Checked-in' || b.status === 'No-show') {
    extra += r('Check-in opens', fmtT(openAt) + ' WIB');
    extra += r('Check-in deadline', fmtT(deadline) + ' WIB');
  }
  if (b.checkedInAt) extra += r('Checked in at', fmtDT(b.checkedInAt));
  if (b.checkinMethod) extra += r('Check-in method', b.checkinMethod === 'admin' ? 'Verified by administrator' : 'Self check-in');
  if (b.verifiedBy) extra += r('Verified by', uname(b.verifiedBy));
  if (b.noShowAt) extra += r('No-show at', fmtDT(b.noShowAt));
  if (b.releasedFrom) extra += r('Released remaining time', `${fmtT(b.releasedFrom)}–${b.end} WIB`);
  const own = b.uid === me.id;
  openDlg(`<h3>${esc(b.title)}</h3><div class="confirmation-details">
    ${r('Booking ID', bid(b))}${r('Status', b.status)}${r('Facility', fname(b.fid))}${r('Category', b.cat)}
    ${r('Date', b.date)}${r('Time', b.start + '–' + b.end)}${r('Participants', b.n)}${r('Booked by', uname(b.uid))}
    ${r('Description', b.desc)}${r('Purpose', b.purpose)}${extra}
    ${r('Approval', b.auto ? 'Automatically after 1 hour' : '')}${r('Rejection reason', b.reason)}
    ${r('Created', fmtDT(b.created))}
  </div>${own ? `<div style="margin-bottom:12px">${checkinBtn(b)}</div>` : ''}<button class="secondary-btn" onclick="$('#dlg').close()">Close</button>`);
}

function hint(f) {
  if (!f || !f.isConnected) return;
  const d = f.elements.date.value;
  const el = document.getElementById('hint');
  if (!el) return;
  const l = d ? db.bookings.filter(x => x.date === d && occupies(x)).sort((a, c) => a.start < c.start ? -1 : 1) : [];
  el.className = 'info-strip' + (l.length ? ' warn' : '');
  el.innerHTML = d ? `<b>Court already reserved on ${d}:</b> ` + (l.length ? l.map(x => `${x.start}–${x.end}${x.status === PEND ? ' (held)' : x.status === 'Checked-in' ? ' (checked in)' : ''}`).join(', ') : 'nothing, fully available') : '';
}

function bookView() {
  const av = db.facilities.filter(f => f.available), f = av.find(x => x.id === S.pick) || av[0];
  if (!f) return '<h1>Book a facility</h1><div class="card empty">No facilities are open for booking right now.</div>';
  S.pick = f.id; const o = f.hall;
  return `<h1>Book ${esc(f.name)}</h1><p class="muted">${o ? 'Non-sports activities only. Your request stays Pending Approval and the slot is held. An administrator has 1 hour to approve or reject; with no decision it is approved automatically. Check-in opens 30 minutes before the start time and closes 30 minutes after it.' : 'Sports booking. It is approved automatically when the time slot is available. Check-in opens 30 minutes before the start time and closes 30 minutes after it.'}</p>
<div class="card booking-form"><form onchange="hint(this)" onsubmit="book(event)">
<label>Facility</label><select name="fid" onchange="pick(this.value)">${av.map(x => `<option value="${x.id}" ${x.id === f.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
${o ? `<label>Activity name</label><input name="title" required><label>Activity description</label><textarea name="desc" rows="3" required placeholder="Describe the intended activity"></textarea><label>Booking purpose</label><input name="purpose" required>` : `<label>Notes (optional)</label><textarea name="desc" rows="2"></textarea>`}
<div class="row"><div><label>Number of participants</label><input name="n" type="number" min="1" required></div><div><label>Booking date</label><input name="date" type="date" min="${today()}" required></div><div><label>Start time</label><input name="start" type="time" required></div><div><label>End time</label><input name="end" type="time" required></div></div>
<p class="m">Capacity ${f.cap} · Open ${f.open}–${f.close} · Minimum duration 30 minutes</p><div id="hint" class="info-strip"></div><p id="err" class="err"></p>
<button class="p">${o ? 'Review & Submit Request' : 'Review & Book Now'}</button></form></div>`;
}

function listView(hist) {
  const l = db.bookings.filter(b => b.uid === me.id && (hist || (occupies(b) && ts(b.date, b.end) >= Date.now()))).sort((a, b) => hist ? b.created - a.created : ts(a.date, a.start) - ts(b.date, b.start));
  return `<h1>${hist ? 'Booking history' : 'My bookings'}</h1><p class="muted">${hist ? 'All your previous and current reservations.' : 'Your active and upcoming reservations. You can cancel before the start time.'}</p>
${tbl(['ID', 'Date and time', 'Facility', 'Activity', 'Category', 'Status', 'Check-in', ''], l.map(b => `<tr><td>${bid(b)}</td><td>${slot(b)}</td><td>${esc(fname(b.fid))}</td><td>${esc(b.title)}</td><td>${b.cat}</td><td>${stCell(b)}</td><td>${checkinBtn(b)}</td>
<td><button class="s" onclick="detail('${b.id}')">Details</button>${active(b) && ts(b.date, b.start) > Date.now() ? `<button class="d" onclick="cancel('${b.id}')">Cancel</button>` : ''}</td></tr>`))}`;
}

/* v5: Notifications with explicit Mark Read / Mark All / All-Unread filter.
   Notifications are NO LONGER auto-marked as read when viewing the page. */
function ntView() {
  const filter = S.ntFilter || 'all';
  const all = db.notes.filter(n => n.uid === me.id).sort((a, b) => b.at - a.at);
  const unread = all.filter(n => !n.read).length;
  const l = filter === 'unread' ? all.filter(n => !n.read) : all;
  return `<h1>Notifications</h1>
    <div class="filters" style="grid-template-columns:1fr">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <button class="small-btn" style="${filter === 'all' ? 'background:var(--purple);color:#fff;' : ''}" onclick="S.ntFilter='all';render()">All</button>
        <button class="small-btn" style="${filter === 'unread' ? 'background:var(--purple);color:#fff;' : ''}" onclick="S.ntFilter='unread';render()">Unread${unread ? ' (' + unread + ')' : ''}</button>
        <button class="small-btn" onclick="markAllRead()" ${unread ? '' : 'disabled'}>Mark All as Read</button>
      </div>
    </div>
    ${l.length ? l.map(n => `<div class="note ${n.read ? '' : 'new'}">
      ${esc(n.msg)}
      <br><span class="m">${fmtDT(n.at)}</span>
      ${!n.read ? ` <button class="small-btn" onclick="markRead('${n.id}')">Mark Read</button>` : ''}
    </div>`).join('') : '<div class="card empty">No notifications yet.</div>'}`;
}
function markRead(id) {
  const n = db.notes.find(x => x.id === id);
  if (n) { n.read = true; save(); render(); }
}
function markAllRead() {
  db.notes.filter(n => n.uid === me.id && !n.read).forEach(n => n.read = true);
  save(); render(); toast('All notifications marked as read.');
}

/* v5: Booking Calendar page for users */
function calPageView() {
  const c = S.cal;
  const fOpts = [['', 'All facilities']].concat(db.facilities.map(f => [f.id, f.name]));
  let html = `<h1>Booking Calendar</h1>
    <p class="muted">View the shared court schedule. Only Pending Approval, Approved and Checked-in bookings occupy the court.</p>
    <div class="filters">
      <div><label>View</label>${sel('', [['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly']], c.view, "S.cal.view=this.value;render()")}</div>
      <div><label>Date</label><input type="date" value="${c.date}" onchange="S.cal.date=this.value||today();render()"></div>
      <div><label>Facility</label>${sel('', fOpts, c.fid, "S.cal.fid=this.value;render()")}</div>
    </div>`;
  if (c.view === 'day') html += calDayView(c.date, c.fid);
  else if (c.view === 'week') html += calWeekView(c.date, c.fid);
  else html += calMonthView(c.date, c.fid);
  return html;
}
function calDayView(date, fid) {
  const all = db.bookings.filter(b => b.date === date && (!fid || b.fid === fid))
    .sort((a, b) => a.start < b.start ? -1 : 1);
  const open = '07:00', close = '21:00';
  const now = Date.now();
  const act = all.filter(occupies);
  const free = [];
  let cur = ts(date, open);
  const endAll = ts(date, close);
  if (date === today() && cur < now) cur = now;
  act.forEach(b => {
    const bs = ts(b.date, b.start), be = ts(b.date, b.end);
    if (bs > cur && bs - cur >= MIN_DURATION) free.push(`${fmtT(cur)}–${fmtT(bs)}`);
    if (be > cur) cur = be;
  });
  if (cur < endAll && endAll - cur >= MIN_DURATION) free.push(`${fmtT(cur)}–${fmtT(endAll)}`);
  return `<div class="card">
    <h2 style="margin-top:0">${date} · ${open}–${close} WIB</h2>
    ${all.length ? tbl(['Time', 'Activity', 'Facility', 'User', 'Status'], all.map(b => `<tr>
      <td>${b.start}–${b.end}</td>
      <td><b>${esc(b.title)}</b></td>
      <td>${esc(fname(b.fid))}</td>
      <td>${esc(uname(b.uid))}</td>
      <td>${stCell(b)}</td>
    </tr>`)) : '<div class="empty" style="padding:20px;text-align:center;color:var(--muted)">No bookings on this date.</div>'}
    <p class="m"><b>Available slots (min 30 min):</b> ${free.join(', ') || 'none'}</p>
  </div>`;
}
function calWeekView(date, fid) {
  const d = new Date(date + 'T00:00:00');
  const day = d.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  const monday = new Date(d); monday.setDate(d.getDate() + offset);
  const days = [];
  for (let i = 0; i < 7; i++) {
    const dd = new Date(monday); dd.setDate(monday.getDate() + i);
    const iso = new Intl.DateTimeFormat('en-CA', {timeZone: WIB, year: 'numeric', month: '2-digit', day: '2-digit'}).format(dd);
    days.push(iso);
  }
  const rows = days.map(iso => {
    const all = db.bookings.filter(b => b.date === iso && (!fid || b.fid === fid));
    const act = all.filter(occupies);
    return `<tr>
      <td><b>${iso}</b>${iso === today() ? ' <span class="b Approved">Today</span>' : ''}</td>
      <td>${act.length} active</td>
      <td>${all.length ? all.map(b => `<span class="b ${cls(b.status)}">${b.start}–${b.end} ${b.status}</span>`).join(' ') : '<span class="m">Free</span>'}</td>
    </tr>`;
  });
  return `<div class="card">
    <h2 style="margin-top:0">Week of ${days[0]} – ${days[6]}</h2>
    ${tbl(['Day', 'Active', 'Bookings'], rows)}
  </div>`;
}
function calMonthView(date, fid) {
  const [y, m] = date.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const last = new Date(y, m, 0);
  const startPad = first.getDay() === 0 ? 6 : first.getDay() - 1;
  const totalDays = last.getDate();
  const cells = [];
  for (let i = 0; i < startPad; i++) cells.push(null);
  for (let i = 1; i <= totalDays; i++) cells.push(i);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const monthName = first.toLocaleDateString('en-GB', {month: 'long', year: 'numeric'});
  const grid = weeks.map(w => `<tr>${w.map(day => {
    if (day === null) return '<td></td>';
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const all = db.bookings.filter(b => b.date === iso && (!fid || b.fid === fid));
    const dots = all.map(b => `<span class="b ${cls(b.status)}" style="font-size:9px;padding:2px 5px">${b.start}</span>`).join('');
    return `<td style="${iso === today() ? 'background:#F0F9FF' : ''}">
      <div style="font-weight:700;margin-bottom:4px">${day}</div>
      <div style="display:flex;flex-wrap:wrap;gap:2px">${dots || '<span class="m">—</span>'}</div>
    </td>`;
  }).join('')}</tr>`).join('');
  return `<div class="card">
    <h2 style="margin-top:0">${monthName}</h2>
    <div class="tw cal-month"><table style="min-width:500px">
      <thead><tr><th>Mon</th><th>Tue</th><th>Wed</th><th>Thu</th><th>Fri</th><th>Sat</th><th>Sun</th></tr></thead>
      <tbody>${grid}</tbody>
    </table></div>
  </div>`;
}

/* v5: My Profile page */
function profilePageView() {
  return `<h1>My Profile</h1>
    <p class="muted">Update your profile information. Student ID and access role cannot be changed here.</p>
    <div class="card">
      <form onsubmit="profileSave(event)">
        <h3>Personal Information</h3>
        <div class="row">
          <div><label>Full Name</label><input name="name" required value="${esc(me.name)}"></div>
          <div><label>Phone Number</label><input name="phone" value="${esc(me.phone || '')}" placeholder="e.g. 0812-0000-0000"></div>
          <div><label>Department / Major / Unit</label><input name="department" value="${esc(me.department || '')}" placeholder="e.g. Computer Science"></div>
        </div>
        <h3 style="margin-top:22px">Protected Information</h3>
        <div class="row">
          <div><label>User / Student ID</label><input value="${esc(me.sid)}" disabled></div>
          <div><label>Email</label><input value="${esc(me.email)}" disabled></div>
          <div><label>Member Type</label><input value="${esc(me.type)}" disabled></div>
          <div><label>Access Role</label><input value="${esc(me.role === 'admin' ? 'Administrator' : 'User')}" disabled></div>
        </div>
        <button class="p">Save Profile Changes</button>
      </form>
    </div>`;
}
function profileSave(ev) {
  ev.preventDefault();
  if (!me) return;
  const f = Object.fromEntries(new FormData(ev.target));
  const name = f.name.trim();
  if (!name) return toast('Full name is required.');
  const phone = (f.phone || '').trim();
  if (phone && !/^[0-9+\-\s()]{6,20}$/.test(phone)) return toast('Enter a valid phone number.');
  me.name = name;
  me.phone = phone;
  me.department = (f.department || '').trim();
  save();
  render();
  toast('Profile updated successfully.');
}

/* Admin views */
function adView() {
  const bs = db.bookings, c = s => bs.filter(b => b.status === s).length;
  const now = Date.now();
  const awaiting = bs.filter(b => b.status === 'Approved' && now >= ts(b.date, b.start) - CHECKIN_OPEN_BEFORE).length;
  return `<div class="welcome-row">
    <div><p class="eyebrow purple">ADMINISTRATION</p><h1>Admin dashboard</h1><p class="muted">Overview of every facility booking.</p></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <a class="primary-btn" href="#/ab">All Bookings</a>
      <a class="secondary-btn" href="#/ac">Check-in Monitor</a>
    </div>
  </div>
  <div class="stats-grid">${stat(bs.length, 'Total bookings', '▤', 'st-blue')}${stat(c(PEND), 'Pending', '◷', 'st-orange')}${stat(c('Approved'), 'Approved', '✓', 'st-blue')}${stat(c('Checked-in'), 'Checked in', '✓', 'st-green')}</div>
  <div class="stats-grid">${stat(c('Rejected'), 'Rejected', '✕', 'st-red')}${stat(c('No-show'), 'No-show', '✕', 'st-red')}${stat(db.facilities.filter(f => f.available).length, 'Available facilities', '⌂', 'st-green')}</div>
  <div class="section-heading"><h2>Check-in overview</h2><a class="text-btn" href="#/ac">Open check-in monitor →</a></div>
  <div class="stats-grid">${stat(awaiting, 'Awaiting check-in now', '◷', 'st-orange')}${stat(Math.max(0, c('Approved') - awaiting), 'Upcoming check-ins', '◔', 'st-blue')}${stat(c('Checked-in'), 'Successful check-ins', '✓', 'st-green')}${stat(c('No-show'), 'Automatic cancellations', '✕', 'st-red')}</div>
  <div class="section-heading"><h2>Pending Multifunction Court requests</h2><a class="text-btn" href="#/ab">All requests →</a></div>${pendTbl()}
  <div class="panel card" style="margin-top:20px"><h2 style="margin-top:0">Facility usage (approved bookings)</h2>${bars(db.facilities.map(f => [f.name, bs.filter(b => b.fid === f.id && b.status === 'Approved').length]))}</div>
  <div class="section-heading"><h2>Recent booking requests</h2><a class="text-btn" href="#/ab">View all →</a></div>
  ${tbl(['Date and time', 'User', 'Facility', 'Activity', 'Status'], bs.slice().sort((a, b) => b.created - a.created).slice(0, 6).map(b => `<tr><td>${slot(b)}</td><td>${esc(uname(b.uid))}</td><td>${esc(fname(b.fid))}</td><td>${esc(b.title)}</td><td>${stCell(b)}</td></tr>`))}
  <div class="section-heading"><h2>Quick access</h2></div><div class="grid">${[['ab', 'Booking requests', 'Approve or reject'], ['ac', 'Check-in monitor', 'Verify arrivals and view No-shows'], ['af', 'Facilities', 'Add, edit, set capacity'], ['ar', 'Reports', 'Filter and export CSV']].map(q => `<a class="card qa" href="#/${q[0]}"><b>${q[1]}</b><span class="muted">${q[2]}</span></a>`).join('')}</div>`;
}

function filt(list, f, dateTest) { return list.filter(b => dateTest(b) && (!f.fid || b.fid === f.fid) && (!f.cat || b.cat === f.cat) && (!f.st || b.status === f.st)); }

function abView() {
  const f = S.af, l = filt(db.bookings, f, b => !f.date || b.date === f.date).sort((a, b) => ts(b.date, b.start) - ts(a.date, a.start));
  return `<h1>Booking management</h1><div class="filters"><input type="date" value="${f.date}" onchange="S.af.date=this.value;render()" aria-label="Date">${sel('', fopts(1), f.fid, 'S.af.fid=this.value;render()')}${sel('', copts, f.cat, 'S.af.cat=this.value;render()')}${sel('', sopts, f.st, 'S.af.st=this.value;render()')}</div>
${tbl(['Date and time', 'User', 'Submitted', 'Facility', 'Activity', 'People', 'Status', 'Actions'], l.map(b => `<tr><td>${slot(b)}</td><td>${esc(uname(b.uid))}</td><td>${fmtDT(b.created)}</td><td>${esc(fname(b.fid))}<br><span class="m">${b.cat}</span></td>
<td><button class="small-btn" onclick="detail('${b.id}')">${esc(b.title)}</button>${b.desc ? `<br><span class="m">${esc(b.desc)}</span>` : ''}${b.purpose ? `<br><span class="m">Purpose: ${esc(b.purpose)}</span>` : ''}</td><td>${b.n}</td><td>${stCell(b)}</td>
<td>${b.status === PEND ? `<button class="p" onclick="approve('${b.id}')">Approve</button><button class="d" onclick="rejectDlg('${b.id}')">Reject</button>` : active(b) ? `<button class="d" onclick="cancel('${b.id}')">Cancel</button>` : ''}${b.status === 'Approved' ? `<button class="s" onclick="verifyDlg('${b.id}')">Verify arrival</button>` : ''}</td></tr>`))}`;
}

function acView() {
  const now = Date.now();
  const approved = db.bookings.filter(b => b.status === 'Approved').sort((a, b) => ts(a.date, a.start) - ts(b.date, b.start));
  const waiting = approved.filter(b => now >= ts(b.date, b.start) - CHECKIN_OPEN_BEFORE);
  const upcoming = approved.filter(b => now < ts(b.date, b.start) - CHECKIN_OPEN_BEFORE);
  const checked = db.bookings.filter(b => b.status === 'Checked-in').sort((a, b) => (b.checkedInAt || 0) - (a.checkedInAt || 0));
  const noshow = db.bookings.filter(b => b.status === 'No-show').sort((a, b) => (b.noShowAt || 0) - (a.noShowAt || 0));
  const audit = (db.audit || []).slice().sort((a, b) => b.at - a.at);
  return `<h1>Check-in monitoring</h1><p class="muted">Monitor student check-ins, verify arrivals manually, and review automatic No-show cancellations. All times are shown in Asia/Jakarta (WIB).</p>
<div class="stats-grid">${stat(checked.length, 'Checked in', '✓', 'st-green')}${stat(waiting.length, 'Awaiting check-in now', '◷', 'st-orange')}${stat(upcoming.length, 'Upcoming (window not open)', '◔', 'st-blue')}${stat(noshow.length, 'No-show / auto-cancelled', '✕', 'st-red')}</div>
<div class="section-heading"><h2>Awaiting check-in</h2></div>
${tbl(['Student', 'Activity', 'Date and time', 'Check-in window', 'Deadline', 'Actions'], waiting.concat(upcoming).map(b => {
  const st = ts(b.date, b.start), oa = st - CHECKIN_OPEN_BEFORE, dl = st + CHECKIN_DEADLINE_AFTER;
  return `<tr><td>${esc(uname(b.uid))}</td><td><b>${esc(b.title)}</b><br><span class="m">${esc(fname(b.fid))}</span></td><td>${slot(b)}</td><td>${fmtT(oa)}–${fmtT(dl)} WIB<br><span class="m">${now < oa ? 'Not open yet' : 'Open now'}</span></td><td>${fmtT(dl)} WIB</td><td><button class="s" onclick="detail('${b.id}')">Details</button><button class="p" onclick="verifyDlg('${b.id}')">Verify arrival</button></td></tr>`;
}))}
<div class="section-heading"><h2>Checked in</h2></div>
${tbl(['Student', 'Activity', 'Date and time', 'Checked in at', 'Method', 'Verified by'], checked.map(b => `<tr><td>${esc(uname(b.uid))}</td><td>${esc(b.title)}</td><td>${slot(b)}</td><td>${b.checkedInAt ? fmtDT(b.checkedInAt) : '—'}</td><td>${b.checkinMethod === 'admin' ? 'Admin verification' : 'Self check-in'}</td><td>${b.verifiedBy ? esc(uname(b.verifiedBy)) : '—'}</td></tr>`))}
<div class="section-heading"><h2>No-show / automatic cancellation history</h2></div>
${tbl(['Student', 'Activity', 'Date and time', 'No-show at', 'Released time', 'Notification'], noshow.map(b => `<tr><td>${esc(uname(b.uid))}</td><td>${esc(b.title)}</td><td>${slot(b)}</td><td>${b.noShowAt ? fmtDT(b.noShowAt) : '—'}</td><td>${b.releasedFrom ? `${fmtT(b.releasedFrom)}–${b.end} WIB` : 'None (remaining time shorter than 30 minutes)'}</td><td>Sent to student</td></tr>`))}
<div class="section-heading"><h2>Audit log</h2></div>
${tbl(['Time', 'Administrator / user', 'Action', 'Booking', 'Detail'], audit.map(a => {
  const bk = db.bookings.find(x => x.id === a.bid);
  return `<tr><td>${fmtDT(a.at)}</td><td>${a.by ? esc(uname(a.by)) : 'System'}</td><td>${esc(a.action)}</td><td>${bk ? esc(bk.title) : '—'}</td><td>${esc(a.detail || '')}</td></tr>`;
}))}`;
}

function facSave(ev) {
  ev.preventDefault(); const f = Object.fromEntries(new FormData(ev.target));
  const o = {name: f.name.trim(), icon: f.icon || '🏟️', desc: f.desc, cap: +f.cap, open: f.open, close: f.close, available: f.status === 'Available'};
  if (o.close <= o.open) return toast('Closing time must be after opening time.');
  if (S.edit && S.edit !== 'new') Object.assign(db.facilities.find(x => x.id === S.edit), o);
  else db.facilities.push({id: uid(), hall: false, ...o});
  S.edit = null; save(); render(); toast('Facility saved.');
}

function calView() {
  const d = S.fdate;
  const all = db.bookings.filter(b => b.date === d).sort((a, b) => a.start < b.start ? -1 : 1);
  const act = all.filter(occupies);
  const open = db.facilities.reduce((m, f) => f.open < m ? f.open : m, '23:59');
  const close = db.facilities.reduce((m, f) => f.close > m ? f.close : m, '00:00');
  const now = Date.now();
  let cur = ts(d, open); const endAll = ts(d, close);
  if (cur < now) cur = now;
  const free = [];
  const addFree = (a, b) => { if (b - a >= MIN_DURATION) free.push(`${fmtT(a)}–${fmtT(b)}`); };
  act.forEach(b => {
    const bs = ts(b.date, b.start), be = ts(b.date, b.end);
    if (bs > cur) addFree(cur, bs);
    if (be > cur) cur = be;
  });
  if (cur < endAll) addFree(cur, endAll);
  return `<div class="card"><h2 style="margin-top:0">Shared court schedule</h2><p class="muted">One physical court: every activity uses this single calendar. Pending Approval, Approved and Checked-in bookings occupy the court; Rejected, Cancelled, No-show and Expired ones are shown for reference only. No-show bookings release only their remaining future time.</p>
<div class="filters"><div><label>Date</label><input type="date" value="${d}" onchange="S.fdate=this.value||today();render()"></div></div>
${tbl(['Time', 'Activity', 'Booked by', 'Status', ''], all.map(b => `<tr><td>${b.start}–${b.end}</td><td><b>${esc(b.title)}</b><br><span class="m">${esc(fname(b.fid))}</span></td><td>${esc(uname(b.uid))}</td><td>${stCell(b)}</td><td><button class="s" onclick="detail('${b.id}')">Details</button></td></tr>`))}
<p><b>Free slots from now (${open}–${close}, minimum 30 minutes):</b> ${free.join(', ') || 'none'}</p></div>`;
}

function afView() {
  const e = S.edit === 'new' ? {name: '', icon: '', desc: '', cap: 20, open: '07:00', close: '21:00', available: true} : db.facilities.find(x => x.id === S.edit);
  return `<h1>Facility management</h1>
${calView()}
<h2>Facilities</h2>${tbl(['Facility', 'Capacity', 'Operating hours', 'Booking', ''], db.facilities.map(f => `<tr><td>${f.icon} ${esc(f.name)}</td><td>${f.cap}</td><td>${f.open}–${f.close}</td><td><span class="status ${f.available ? '' : 'maintenance'}">${f.available ? 'Available' : 'Maintenance'}</span></td><td><button class="s" onclick="S.edit='${f.id}';render()">Edit</button></td></tr>`))}
<p><button class="p" onclick="S.edit='new';render()">Add facility</button></p>
${e ? `<div class="card" id="facform"><h3>${S.edit === 'new' ? 'Add facility' : 'Edit facility'}</h3><form onsubmit="facSave(event)"><div class="row"><div><label>Name</label><input name="name" required value="${esc(e.name)}"></div><div><label>Icon (emoji)</label><input name="icon" value="${esc(e.icon)}" maxlength="4"></div><div><label>Capacity</label><input name="cap" type="number" min="1" required value="${e.cap}"></div>
<div><label>Opens</label><input name="open" type="time" required value="${e.open}"></div><div><label>Closes</label><input name="close" type="time" required value="${e.close}"></div></div>
<label>Description</label><textarea name="desc" rows="2">${esc(e.desc)}</textarea><label>Operational status</label><select name="status"><option ${e.available ? 'selected' : ''}>Available</option><option ${e.available ? '' : 'selected'}>Maintenance</option></select>
<button class="p">Save facility</button> <button type="button" class="s" onclick="S.edit=null;render()">Close</button></form></div>` : ''}`;
}

function repRows() {
  const r = S.rep; return filt(db.bookings, r, b => b.date.startsWith(r.val)).sort((a, b) => a.date < b.date ? -1 : 1);
}
function csv() {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`, rows = repRows();
  const out = [['Date', 'Start', 'End', 'Facility', 'Category', 'Activity', 'User', 'Participants', 'Status', 'Reason'].join(',')]
    .concat(rows.map(b => [b.date, b.start, b.end, fname(b.fid), b.cat, b.title, uname(b.uid), b.n, b.status, b.reason].map(q).join(',')));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + out.join('\n')], {type: 'text/csv'})); a.download = `bookings-${S.rep.val}.csv`; a.click();
}
function arView() {
  const r = S.rep, l = repRows(), type = {day: 'date', month: 'month', year: 'number'}[r.per];
  return `<h1>Reports</h1><div class="filters">${sel('', [['day', 'Daily'], ['month', 'Monthly'], ['year', 'Yearly']], r.per, `S.rep.per=this.value;S.rep.val=today().slice(0,{day:10,month:7,year:4}[this.value]);render()`)}
<input type="${type}" value="${r.val}" ${type === 'number' ? 'min="2000" max="2100"' : ''} onchange="S.rep.val=this.value;render()" aria-label="Period">${sel('', fopts(1), r.fid, 'S.rep.fid=this.value;render()')}${sel('', copts, r.cat, 'S.rep.cat=this.value;render()')}${sel('', sopts, r.st, 'S.rep.st=this.value;render()')}</div>
<div class="grid">${stat(l.length, 'Bookings in report', '▤', 'st-blue')}${stat(l.filter(b => b.status === 'Approved').length, 'Approved', '✓', 'st-green')}${stat(l.filter(b => b.status === PEND).length, 'Pending approval', '◷', 'st-orange')}</div>
<div class="card"><h2 style="margin-top:0">Facility utilization</h2>${bars(db.facilities.map(f => [f.name, l.filter(b => b.fid === f.id && occupies(b)).length]))}</div><p><button class="p" onclick="csv()">Export CSV</button></p>${tbl(['Date', 'Time', 'Facility', 'Category', 'Activity', 'User', 'People', 'Status'], l.map(b => `<tr><td>${b.date}</td><td>${b.start}–${b.end}</td><td>${esc(fname(b.fid))}</td><td>${b.cat}</td><td>${esc(b.title)}</td><td>${esc(uname(b.uid))}</td><td>${b.n}</td><td>${badge(b.status)}</td></tr>`))}`;
}

/* Router */
const UR = {
  d: ['Dashboard', '▦', dView],
  book: ['Book a Facility', '＋', bookView],
  cal: ['Booking Calendar', '▦', calPageView],
  my: ['My Bookings', '▤', () => listView(0)],
  hist: ['Booking History', '◷', () => listView(1)],
  nt: ['Notifications', '🔔', ntView],
  pf: ['My Profile', '👤', profilePageView]
};
const AR = {ad: ['Dashboard', '▦', adView], ab: ['Booking Requests', '▤', abView], ac: ['Check-in Monitor', '✓', acView], af: ['Manage Facilities', '⚙', afView], ar: ['Reports', '▥', arView]};

function render() {
  process();
  me = db.users.find(u => u.id === sessionStorage.getItem('u')) || null;
  $('#loginScreen').classList.toggle('hidden', !!me);
  $('#app').classList.toggle('hidden', !me);
  if (!me) { $('#authPanel').innerHTML = authView(); return; }
  const adm = me.role === 'admin', R = adm ? AR : UR;
  const k = location.hash.replace('#/', ''), key = R[k] ? k : Object.keys(R)[0];
  const role = adm ? 'Administrator' : me.type;
  const ini = me.name.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase();
  const unread = db.notes.filter(n => n.uid === me.id && !n.read).length;
  $('#nav').innerHTML = `<p class="nav-label">${adm ? 'ADMINISTRATION' : 'WORKSPACE'}</p>` + Object.entries(R).map(([id, v]) => `<a class="nav-link ${id === key ? 'active' : ''}" href="#/${id}"><span>${v[1]}</span> ${v[0]}${id === 'nt' && unread && key !== 'nt' ? ` (${unread})` : ''}</a>`).join('');
  $('#topAvatar').textContent = ini;
  $('#crumb').textContent = R[key][0];
  $('#profile').innerHTML = `<div class="head"><div class="avatar big">${ini}</div><div><strong>${esc(me.name)}</strong><br><small>${role}</small></div></div><dl><dt>Email</dt><dd>${esc(me.email)}</dd><dt>User ID</dt><dd>${esc(me.sid)}</dd><dt>Role</dt><dd>${role}</dd><dt>Account</dt><dd>${DEMO.some(d => d.email === me.email) ? 'Demo account' : 'Registered account'} · stored in this browser</dd></dl><button class="primary-btn full" onclick="logout()">Sign out</button>`;
  $('#sidebar').classList.remove('open');
  $('#view').innerHTML = R[key][2]();
  if (S.edit) { const e = $('#facform'); if (e) e.scrollIntoView({behavior: 'smooth', block: 'center'}); }
}

window.addEventListener('hashchange', () => { S.edit = null; $('#profile').classList.add('hidden'); render(); window.scrollTo(0, 0); });
document.addEventListener('click', e => { if (!e.target.closest('#profile,#topAvatar')) $('#profile').classList.add('hidden'); });

function tick() {
  const changed = process();
  if (!me) return;
  if (S.edit || $('#dlg').open || document.activeElement.matches('input,textarea,select')) return;
  let due = false;
  document.querySelectorAll('.cd').forEach(e => {
    const d = +e.dataset.dl;
    e.textContent = cdText(d);
    if (d <= Date.now()) due = true;
  });
  if (changed || due) render();
}

render();
setInterval(tick, 1000);
