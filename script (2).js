/* BINUS Multifunction Court — DEMO MODE (localStorage).
   Data is stored only in this browser and is never shared between users.
   v6: hourly booking rules, 5-hour daily limit, shared court, expiry reminder, extensions,
   automatic completion and mandatory admin cancellation reasons.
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
const RELEASE_MIN = 1800000;          /* No-show: remaining time is released only if it is >= 30 min */
const DAILY_LIMIT_MIN = 300;          /* 5 hours per account per calendar day (WIB) */
const EXT_WINDOW = 1800000;           /* expiry reminder + extension window: final 30 minutes */
const SPORT_MINS = 60, HALL_MIN_MINS = 60, HALL_MAX_MINS = 180;
const LIMIT_MSG = `You have reached the maximum booking limit of ${DAILY_LIMIT_MIN / 60} hours per day.`;
const SLOT_TAKEN_MSG = 'This time slot is unavailable. Please select another time.';
const capMsg = f => `Maximum capacity for this facility is ${f.cap} participants.`;
const EXT_BOOKED_MSG = 'Your booking cannot be extended because the next time slot has already been reserved.';
const EXT_LIMIT_MSG = 'You have reached your maximum daily booking limit of 5 hours. Your booking cannot be extended.';
const EXT_HOURS_MSG = "Your booking cannot be extended beyond the facility's operating hours.";
const toMin = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
const hhmm = m => m >= 1440 ? '24:00' : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const fmtDur = m => { m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60), r = m % 60, p = []; if (h || !r) p.push(h + (h === 1 ? ' hour' : ' hours')); if (r) p.push(r + ' min'); return p.join(' '); };
const fmtDay = d => { const [y, m, dd] = d.split('-').map(Number); return new Intl.DateTimeFormat('en-US', {timeZone: 'UTC', month: 'long', day: 'numeric'}).format(new Date(Date.UTC(y, m - 1, dd))); };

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
    v3: 1, v4: 1, v5: 1, v6: 1, hold: 0,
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
/* v6 safe migration: hourly rules, daily limit, extensions, completion, admin cancellation reasons.
   Only missing fields are added. Existing users, bookings, notifications and the audit log are kept. */
if (!db.v6) {
  db.v6 = 1;
  db.bookings.forEach(b => {
    b.origEnd = b.origEnd || b.end;
    b.extensions = Array.isArray(b.extensions) ? b.extensions : [];
    b.endNoteFor = b.endNoteFor ?? null;
    b.endModalFor = b.endModalFor ?? null;
    b.notifiedCompleted = b.notifiedCompleted ?? false;
    b.completedAt = b.completedAt ?? null;
    b.cancelReason = b.cancelReason ?? '';
    b.cancelledBy = b.cancelledBy ?? null;
    b.cancelledAt = b.cancelledAt ?? null;
    if (b.status === 'Checked-in' && ts(b.date, b.end) <= Date.now()) {
      b.status = 'Completed'; b.completedAt = ts(b.date, b.end); b.notifiedCompleted = true;
    }
  });
}
const GENERIC_ERR = 'Something went wrong. Please try again.';
const REQ = 'This field is required.';
/* Persistence: save() reports success; commit() throws so an action can never fail silently. */
let saveFailAt = 0;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch (e) { if (Date.now() - saveFailAt > 30000) { saveFailAt = Date.now(); try { toast(GENERIC_ERR, 'err'); } catch (x) {} } return false; } };
const commit = () => { if (!save()) throw new Error('Could not save data'); };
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
const notify = (u, msg, kind) => db.notes.push({id: uid(), uid: u, msg, at: Date.now(), read: false, kind: kind || 'info'});

/* Daily allowance. Statuses that count: Pending Approval, Approved, Checked-in, Completed.
   Rejected / No-show / unused Cancelled bookings do not count. A booking cancelled after check-in
   keeps the time that was actually used. Extensions count because they change b.end. */
const COUNTED = [PEND, 'Approved', 'Checked-in', 'Completed'];
const bmins = b => Math.max(0, Math.round((ts(b.date, b.end) - ts(b.date, b.start)) / 60000));
function countedMin(b) {
  if (COUNTED.includes(b.status)) return bmins(b);
  if (b.status === 'Cancelled' && b.checkedInAt) {
    const s = ts(b.date, b.start), e = ts(b.date, b.end);
    return Math.max(0, Math.round((Math.min(e, b.cancelledAt || e) - s) / 60000));
  }
  return 0;
}
const dailyUsed = (userId, date, ignore) => db.bookings.filter(b => b.uid === userId && b.date === date && b.id !== ignore).reduce((a, b) => a + countedMin(b), 0);
/* One physical court: any booking that occupies the court blocks every category. */
const conflict = (date, a, z, ignore) => db.bookings.some(x => x.id !== ignore && x.date === date && occupies(x) && a < toMin(x.end) && z > toMin(x.start));
const canAdminCancel = b => (b.status === PEND || b.status === 'Approved' || b.status === 'Checked-in') && ts(b.date, b.end) > Date.now();
const REASON_OK = r => String(r || '').replace(/\s+/g, '').length >= 3;
const ACT_MS = 250;     /* short processing delay so the loading state is visible and double clicks are ignored */
function toast(m, kind) { const t = $('#toast'); t.textContent = m; t.className = 'toast show ' + (kind || 'err'); clearTimeout(toast.t); toast.t = setTimeout(() => t.className = 'toast', 3200); }

/* Any unexpected error: restore the last saved data, tell the user in red, redraw. */
let failing = false;
function fail(e) {
  if (failing) return; failing = true;
  try { console.error(e); try { reload(); } catch (x) {} toast(GENERIC_ERR, 'err'); if (me) render(); } catch (x) {} finally { failing = false; }
}
window.addEventListener('error', ev => fail(ev.error || ev.message));
window.addEventListener('unhandledrejection', ev => fail(ev.reason));

/* Run a button action with a loading state; a second click while busy is ignored. */
function act(btn, fn) {
  if (btn && btn.dataset && btn.dataset.busy) return;
  if (btn && btn.dataset) { btn.dataset.busy = '1'; btn.classList.add('loading'); btn.setAttribute('aria-busy', 'true'); btn.disabled = true; }
  setTimeout(() => {
    try { fn(); } catch (e) { fail(e); }
    finally { if (btn && btn.dataset && btn.isConnected) { delete btn.dataset.busy; btn.classList.remove('loading'); btn.removeAttribute('aria-busy'); btn.disabled = false; const f = btn.form; if (f && f.dataset && f.dataset.v) validateForm(f, false); } }
  }, ACT_MS);
}

/* Real-time field validation: a message in red under the field, red border, submit disabled while invalid. */
const RULES = {};
function fieldErr(el, msg) {
  if (!el) return;
  let box = el.nextElementSibling && el.nextElementSibling.classList.contains('field-error') ? el.nextElementSibling : null;
  if (msg) {
    if (!box) { box = document.createElement('div'); box.className = 'field-error'; box.setAttribute('role', 'alert'); el.insertAdjacentElement('afterend', box); }
    box.id = 'fe-' + ((el.form && el.form.dataset.v) || 'f') + '-' + (el.name || el.id);
    box.textContent = msg; el.classList.add('invalid'); el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', box.id);
  } else { if (box) box.remove(); el.classList.remove('invalid'); el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); }
}
function validateForm(form, all) {
  const rule = RULES[form.dataset.v]; if (!rule) return true;
  const errs = rule(form), t = form._t || (form._t = {});
  [...form.elements].forEach(el => { if (el.name) fieldErr(el, (all || t[el.name]) ? (errs[el.name] || '') : ''); });
  const bad = Object.keys(errs).filter(k => errs[k]);
  const btn = form.querySelector('[data-submit]'); if (btn && !btn.dataset.busy) btn.disabled = bad.length > 0;
  const hint = form.querySelector('.form-hint');
  if (hint) hint.textContent = bad.length ? (all || bad.some(k => t[k]) ? 'Please correct the highlighted fields to continue.' : 'Complete the required fields to continue.') : '';
  return !bad.length;
}
const focusInvalid = f => { const e = f.querySelector('.invalid'); if (e) e.focus(); };
const markTouched = el => { const f = el.form; if (f && f.dataset && f.dataset.v && el.name) { (f._t || (f._t = {}))[el.name] = true; return f; } return null; };
document.addEventListener('input', e => { const f = markTouched(e.target); if (f) validateForm(f, false); }, true);
document.addEventListener('change', e => { const f = markTouched(e.target); if (f && f.dataset.v !== 'book') validateForm(f, false); }, true);   /* the booking form revalidates in bookChange() after refreshing its slots */
document.addEventListener('focusout', e => { const f = markTouched(e.target); if (f && f.dataset.v !== 'book') validateForm(f, false); else if (f) validateForm(f, false); }, true);
const go = h => { if (location.hash === h) { render(); window.scrollTo(0, 0); } else location.hash = h; };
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
        if (end - now >= RELEASE_MIN) { b.releasedFrom = now; b.releasedTo = end; released = true; }
        notify(b.uid, `Your booking "${b.title}" (${b.date}, ${b.start}–${b.end}) has been cancelled because you did not check in within the allowed 30-minute period.` + (released ? ` The remaining time ${fmtT(b.releasedFrom)}–${b.end} WIB has been released for other bookings.` : ''));
        db.audit.push({id: uid(), at: now, by: null, action: 'no-show', bid: b.id, detail: 'Automatically cancelled at the check-in deadline'});
      }
    }
    if (b.status === 'Checked-in') {
      const end = ts(b.date, b.end);
      if (now >= end) {
        b.status = 'Completed'; b.completedAt = end; b.notifiedCompleted = true; ch = true;
        notify(b.uid, 'Your booking has ended. Thank you for using BINUS Multifunction Court.', 'info');
        const n = (b.extensions || []).length;
        db.audit.push({id: uid(), at: now, by: null, action: 'complete', bid: b.id, detail: `Completed automatically at ${b.end} WIB. Total duration ${fmtDur(bmins(b))}${n ? `, extended ${n} time${n > 1 ? 's' : ''}` : ''}.`});
      } else if (now >= end - EXT_WINDOW && b.endNoteFor !== end) {
        /* one reminder per scheduled end time; a new end time after an extension re-arms it */
        b.endNoteFor = end; ch = true;
        notify(b.uid, `Your booking for ${fname(b.fid)} (${bid(b)}, ${b.start}–${b.end} WIB) will end in 30 minutes. You can extend it from My Bookings if the next time slot is available.`, 'expiry');
      }
    }
  });
  if (ch) save();
  return ch;
}

/* Slot rules shared by the live slot check, the review step and the final confirmation. */
/* Slot rules shared by live validation, the review step and the final confirmation.
   Returns {field, msg}; msg is '' when the slot is valid. All numbers come from facility data / constants. */
function validateSlotEx(fid, date, s, e, userId, ignore) {
  const R = (field, msg) => ({field, msg});
  const f = db.facilities.find(x => x.id === fid);
  if (!f) return R('fid', 'Select a facility.');
  if (!f.available) return R('fid', `${f.name} is currently closed for booking.`);
  if (!date) return R('date', REQ);
  if (!s || !e) return R('start', REQ);
  const startMs = ts(date, s), endMs = ts(date, e);
  if (endMs <= startMs) return R('start', 'End time must be after start time.');
  const mins = Math.round((endMs - startMs) / 60000);
  if (toMin(s) % 60 || toMin(e) % 60) return R('start', 'Bookings must start and end on the hour. Custom or 30-minute durations are not allowed.');
  if (!f.hall) { if (mins !== SPORT_MINS) return R('dur', `Sports bookings are limited to ${SPORT_MINS / 60} hour per booking.`); }
  else if (mins > HALL_MAX_MINS) return R('dur', `${f.name} bookings are limited to ${HALL_MAX_MINS / 60} hours per booking.`);
  else if (mins < HALL_MIN_MINS) return R('dur', `${f.name} bookings must be at least ${HALL_MIN_MINS / 60} hour.`);
  if (date < today()) return R('date', 'Booking date cannot be in the past.');
  if (startMs < Date.now()) return R('start', 'Start time must be in the future.');
  if (s < f.open || e > f.close) return R('start', `${f.name} operates ${f.open}–${f.close}.`);
  if (userId && dailyUsed(userId, date, ignore) + mins > DAILY_LIMIT_MIN) return R('start', LIMIT_MSG);
  if (conflict(date, toMin(s), toMin(e), ignore)) return R('start', SLOT_TAKEN_MSG);
  return R('', '');
}
const validateSlot = (...a) => validateSlotEx(...a).msg;

function validate(fid, date, s, e, n, ignore, userId) {
  const err = validateSlot(fid, date, s, e, userId === undefined ? (me && me.id) : userId, ignore);
  if (err) return err;
  const f = db.facilities.find(x => x.id === fid);
  if (!(n >= 1) || !Number.isInteger(+n)) return 'Enter a whole number of at least 1.';
  if (n > f.cap) return capMsg(f);
  return '';
}

/* Real-time rules of the booking form (field name → message). */
RULES.book = form => {
  const E = {}, g = n => form.elements[n], val = n => g(n) ? String(g(n).value || '').trim() : '';
  const f = db.facilities.find(x => x.id === g('fid').value) || {};
  if (f.hall) for (const n of ['title', 'desc', 'purpose']) if (!val(n)) E[n] = REQ;
  const n = val('n');
  if (!n) E.n = REQ;
  else if (!/^\d+$/.test(n) || +n < 1) E.n = 'Enter a whole number of at least 1.';
  else if (+n > f.cap) E.n = capMsg(f);
  const date = val('date');
  if (!date) E.date = REQ; else if (date < today()) E.date = 'Booking date cannot be in the past.';
  const s = g('start').value;
  if (!s) E.start = REQ;
  else if (!E.date) {
    const r = validateSlotEx(f.id, date, s, hhmm(toMin(s) + curDur(form) * 60), me && me.id);
    if (r.msg) E[r.field === 'dur' && g('dur') ? 'dur' : r.field === 'date' ? 'date' : 'start'] = r.msg;
  }
  return E;
};

/* Pre-submission confirmation. Validation happens here, then a modal is shown.
   The actual insert only happens in confirmBooking() after the user clicks Confirm. */
function book(ev) {
  ev.preventDefault(); const form = ev.target;
  process(); fillSlots(form);
  if (!validateForm(form, true)) { focusInvalid(form); return; }
  const f = Object.fromEntries(new FormData(form)); f.start = form.elements.start.value;
  const fid = f.fid, n = +f.n, fac = db.facilities.find(x => x.id === fid) || {}, other = !!fac.hall;
  /* The end time is always calculated here; the value shown in the form is never trusted. */
  const mins = other ? (+f.dur || 0) * 60 : SPORT_MINS, end = hhmm(toMin(f.start) + mins);
  const err = validate(fid, f.date, f.start, end, n, null, me.id);
  if (err) { toast(err, 'err'); return; }
  S.pendingBooking = {fid, date: f.date, start: f.start, end, n,
    title: f.title || '', desc: f.desc || '', purpose: f.purpose || '', other};
  showBookingConfirm(other);
}

function showBookingConfirm(other) {
  const p = S.pendingBooking; if (!p) return;
  const fac = db.facilities.find(x => x.id === p.fid); if (!fac) return;
  const start = ts(p.date, p.start), openAt = start - CHECKIN_OPEN_BEFORE, deadline = start + CHECKIN_DEADLINE_AFTER;
  const mins = toMin(p.end) - toMin(p.start);
  const left = Math.max(0, DAILY_LIMIT_MIN - dailyUsed(me.id, p.date) - mins);
  const checkinRows = other ? '' : `<div>Check-in opens <b>${fmtT(openAt)} WIB</b></div><div>Check-in deadline <b>${fmtT(deadline)} WIB</b></div>`;
  openDlg(`<h3>Review &amp; Confirm Booking</h3>
    <div class="confirmation-details">
      <div>Facility <b>${esc(fac.name)}</b></div>
      <div>Category <b>${other ? 'Other Activities' : 'Sports'}</b></div>
      <div>Activity <b>${esc(other ? p.title : fac.name)}</b></div>
      <div>Date <b>${p.date}</b></div>
      <div>Time <b>${p.start}–${p.end}</b></div>
      <div>Duration <b>${fmtDur(mins)}</b></div>
      <div>Participants <b>${p.n}</b></div>
      <div>Status on Submit <b>${other ? 'Pending Approval' : 'Approved'}</b></div>
      <div>Daily allowance left after this booking <b>${fmtDur(left)}</b></div>
      ${checkinRows}
    </div>
    <button class="p" onclick="act(this,confirmBooking)">${other ? 'Submit Request' : 'Confirm Booking'}</button>
    <button type="button" class="s" onclick="$('#dlg').close(); S.pendingBooking=null;">Cancel</button>`);
}

/* The booking form is still on screen behind the dialog: show the problem there and keep what the user typed. */
function bookingFail(msg) {
  toast(msg, 'err');
  const form = document.querySelector('#view form[data-v="book"]');
  if (form) { bookChange(form); validateForm(form, true); focusInvalid(form); } else render();
}
function confirmBooking() {
  const p = S.pendingBooking; S.pendingBooking = null;
  if (!p) return;
  $('#dlg').close();
  process(); const NOW = Date.now();
  const err = validate(p.fid, p.date, p.start, p.end, p.n, null, me.id);   /* re-validated: slot, hourly rules, capacity, daily limit */
  if (err) { bookingFail(err); return; }
  const b = {
    id: uid(), uid: me.id, fid: p.fid, cat: p.other ? 'Other Activities' : 'Sports',
    title: p.other ? p.title : fname(p.fid), desc: p.desc || '', purpose: p.purpose || '',
    n: p.n, date: p.date, start: p.start, end: p.end, created: NOW, reason: '',
    status: p.other ? PEND : 'Approved', hold: p.other ? NOW + HOLD_MS : null,
    checkedInAt: null, checkinMethod: null, verifiedBy: null, verifiedAt: null,
    noShowAt: null, releasedFrom: null, releasedTo: null,
    notifiedOpen: false, notifiedReminder: false, notifiedNoShow: false, auto: false,
    origEnd: p.end, extensions: [], endNoteFor: null, endModalFor: null,
    notifiedCompleted: false, completedAt: null, cancelReason: '', cancelledBy: null, cancelledAt: null, cancelledByRole: ''
  };
  db.bookings.push(b);
  notify(me.id, p.other
    ? `Request "${b.title}" submitted. Status: Pending Approval. The slot is held for you. An administrator has 1 hour to decide; with no decision it is approved automatically.`
    : `Booking approved automatically: ${fname(p.fid)} on ${b.date}, ${b.start}–${b.end}.`);
  commit();
  toast(p.other ? 'Request submitted. The slot is held for 1 hour.' : 'Booking approved automatically.', 'ok');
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
      <div>Duration <b>${fmtDur(bmins(b))}</b></div>
      <div>Status <b>${b.status}</b></div>
      ${extra}
    </div>
    <button class="secondary-btn" onclick="$('#dlg').close(); location.hash='#/my';">Close</button>`);
}

function cancel(id) {
  process();
  const b = db.bookings.find(x => x.id === id);
  if (me.role === 'admin') {
    if (!b || !canAdminCancel(b)) { render(); return toast('This booking can no longer be cancelled.'); }
    return cancelDlg(id);   /* administrators must give a reason */
  }
  if (!b || b.uid !== me.id || !active(b) || ts(b.date, b.start) < Date.now()) return toast('This booking can no longer be cancelled.');
  if (!confirm('Cancel this booking? The time slot will be released.')) return;
  b.status = 'Cancelled'; b.cancelledBy = me.id; b.cancelledAt = Date.now(); b.cancelledByRole = 'user';
  notify(b.uid, `Booking "${b.title}" (${b.date}, ${b.start}–${b.end}) was cancelled.`);
  db.audit.push({id: uid(), at: Date.now(), by: me.id, action: 'cancel', bid: b.id, detail: 'Cancelled by the user before the start time'});
  commit(); render(); toast('Booking cancelled.', 'ok');
}

/* Admin cancellation: details, mandatory reason, confirm button disabled until a valid reason is typed. */
RULES.cancel = f => { const t = f.elements.r.value.replace(/\s+/g, ''); return {r: !t ? 'Please provide a cancellation reason.' : t.length < 3 ? 'Please describe the reason in at least 3 characters.' : ''}; };
function cancelDlg(id) {
  const b = db.bookings.find(x => x.id === id); if (!b) return;
  openDlg(`<h3>Cancel Booking</h3>
  <p class="muted">You are cancelling this booking as an administrator. The remaining reserved time is released immediately and the user is notified.</p>
  <div class="confirmation-details">
    <div>Booking ID <b>${bid(b)}</b></div>
    <div>Booked by <b>${esc(uname(b.uid))}</b></div>
    <div>Facility <b>${esc(fname(b.fid))}</b></div>
    <div>Activity <b>${esc(b.title)}</b></div>
    <div>Date <b>${b.date}</b></div>
    <div>Time <b>${b.start}–${b.end} WIB</b></div>
    <div>Status <b>${b.status}</b></div>
  </div>
  <form data-v="cancel" novalidate onsubmit="adminCancel(event,'${b.id}')">
    <label for="cxr">Cancellation Reason</label>
    <textarea id="cxr" name="r" rows="3" maxlength="500" placeholder="Explain why this booking is being cancelled (required)"></textarea>
    <button class="d" id="cxBtn" data-submit disabled>Confirm Cancellation</button> <button type="button" class="s" onclick="$('#dlg').close()">Keep Booking</button>
    <div class="form-hint" aria-live="polite"></div>
  </form>`);
}
function adminCancel(ev, id) {
  ev.preventDefault();
  if (!me || me.role !== 'admin') return;
  const form = ev.target; (form._t || (form._t = {})).r = true;
  if (!validateForm(form, true)) { focusInvalid(form); return; }
  const reason = form.elements.r.value.trim();
  act(ev.submitter || form.querySelector('[data-submit]'), () => doAdminCancel(id, reason));
}
function doAdminCancel(id, reason) {
  process();
  const b = db.bookings.find(x => x.id === id);
  if (!b || !canAdminCancel(b)) { $('#dlg').close(); render(); return toast('This booking can no longer be cancelled.', 'err'); }
  const now = Date.now(), start = ts(b.date, b.start), end = ts(b.date, b.end), prev = b.status;
  b.status = 'Cancelled'; b.hold = null;
  b.cancelReason = reason; b.cancelledBy = me.id; b.cancelledAt = now; b.cancelledByRole = 'admin';
  b.releasedFrom = Math.max(now, start); b.releasedTo = end;      /* remaining reserved time is free immediately */
  notify(b.uid, `Your booking for ${fname(b.fid)} on ${fmtDay(b.date)}, from ${b.start} to ${b.end} WIB, has been cancelled by the administrator.\n\nReason: ${reason}`);
  db.audit.push({id: uid(), at: now, by: me.id, action: 'admin-cancel', bid: b.id, detail: `Cancelled by administrator (was ${prev}). Reason: ${reason}. Released ${fmtT(b.releasedFrom)}–${b.end} WIB.`});
  commit(); $('#dlg').close(); render(); toast('Booking cancelled. The time slot has been released.', 'ok');
}

/* ---------- Expiry reminder + extension ---------- */
function extInfo(b) {
  const f = db.facilities.find(x => x.id === b.fid) || {};
  const maxPer = f.hall ? 3 : 1, endMin = toMin(b.end), closeMin = f.close ? toMin(f.close) : 0;
  const remaining = Math.max(0, DAILY_LIMIT_MIN - dailyUsed(b.uid, b.date));
  const slots = []; let chain = true, maxExt = 0;
  for (let k = 1; k <= maxPer; k++) {
    const a = endMin + (k - 1) * 60, z = endMin + k * 60;
    let state, label, reason;
    if (!f.available || z > closeMin) { state = 'gray'; label = 'Closed'; reason = 'hours'; }
    else if (conflict(b.date, a, z, b.id)) { state = 'red'; label = 'Booked'; reason = 'booked'; }
    else if (k * 60 > remaining) { state = 'gray'; label = 'Limit reached'; reason = 'limit'; }
    else if (!chain) { state = 'gray'; label = 'Not consecutive'; reason = 'gap'; }
    else { state = 'green'; label = 'Available'; reason = ''; maxExt = k; }
    if (state !== 'green') chain = false;      /* slots can never be skipped */
    slots.push({k, from: hhmm(a), to: hhmm(z), state, label, reason});
  }
  let msg = '';
  if (!maxExt) msg = remaining < 60 ? EXT_LIMIT_MSG : slots[0].reason === 'hours' ? EXT_HOURS_MSG : EXT_BOOKED_MSG;
  return {f, slots, maxExt, remaining, msg};
}
function extCheck(b, x) {
  if (!b || !me || b.uid !== me.id) return 'Only the owner of an active, checked-in booking can extend it.';
  if (b.status !== 'Checked-in') return 'Only an active, checked-in booking can be extended.';
  const end = ts(b.date, b.end), now = Date.now();
  if (now >= end) return 'This booking has already ended and can no longer be extended.';
  if (now < end - EXT_WINDOW) return `Extensions can only be requested during the final 30 minutes of a booking (from ${fmtT(end - EXT_WINDOW)} WIB).`;
  if (x && x.endAt && x.endAt !== end) return 'This booking was changed in the meantime. Please review the updated end time and try again.';
  if (x && x.sel) { const i = extInfo(b); if (x.sel > i.maxExt) return i.msg || 'The selected time slots are no longer available.'; }
  return '';
}
function extendStart(id) {
  process();
  const b = db.bookings.find(x => x.id === id), err = extCheck(b, null);
  if (err) { if ($('#dlg').open) $('#dlg').close(); render(); return toast(err); }
  S.endDlg = null; S.ext = {id, sel: 0, endAt: ts(b.date, b.end)};
  showExtModal();
}
function extPick(k) { if (!S.ext) return; S.ext.sel = k; showExtModal(); }
function showExtModal() {
  const x = S.ext; if (!x) return;
  const b = db.bookings.find(y => y.id === x.id); if (!b) return;
  const i = extInfo(b), end = ts(b.date, b.end);
  openDlg(`<div class="exp-banner">⏰ Booking ends at <b>${b.end} WIB</b> · <b class="cd" data-dl="${end}">${cdText(end)}</b> left</div>
  <h3>Extend Your Booking</h3>
  <div class="confirmation-details">
    <div>Booking ID <b>${bid(b)}</b></div>
    <div>Facility <b>${esc(fname(b.fid))}</b></div>
    <div>Current booking time <b>${b.start}–${b.end} WIB</b></div>
    <div>Remaining daily booking allowance <b>${fmtDur(i.remaining)}</b></div>
  </div>
  <p class="m">${i.f.hall ? 'Choose 1, 2 or 3 consecutive hours.' : 'Sports bookings can be extended by 1 hour per extension.'} Extensions start right after your current booking ends and no time slot can be skipped.</p>
  <div class="slot-grid">${i.slots.map(s => {
    const c = s.state === 'green' && s.k <= x.sel ? 'blue' : s.state;
    return `<button type="button" class="slot slot-${c}" ${s.state === 'green' ? `onclick="extPick(${s.k})" aria-pressed="${s.k <= x.sel}"` : 'disabled'}>${s.from}–${s.to}<small>${c === 'blue' ? 'Selected' : s.label}</small></button>`;
  }).join('')}</div>
  <div class="slot-legend"><span><i class="dot g"></i>Available</span><span><i class="dot r"></i>Already booked</span><span><i class="dot x"></i>Disabled / closed</span><span><i class="dot b"></i>Selected</span></div>
  ${i.msg ? `<div class="info-strip warn" role="alert">${i.msg}</div>` : ''}
  <button class="p" ${x.sel ? '' : 'disabled'} onclick="extReview()">Continue</button> <button type="button" class="s" onclick="$('#dlg').close()">Close</button>`);
}
function extReview() {
  const x = S.ext; if (!x || !x.sel) return;
  process();
  const b = db.bookings.find(y => y.id === x.id), err = extCheck(b, x);
  if (err) { toast(err); if (b && b.status === 'Checked-in') showExtModal(); else { $('#dlg').close(); render(); } return; }
  const i = extInfo(b), add = x.sel * 60, newEnd = hhmm(toMin(b.end) + add);
  openDlg(`<h3>Confirm Booking Extension</h3>
  <div class="confirmation-details">
    <div>Booking ID <b>${bid(b)}</b></div>
    <div>Facility <b>${esc(fname(b.fid))}</b></div>
    <div>Original booking time <b>${b.start}–${b.end} WIB</b></div>
    <div>Additional duration <b>${fmtDur(add)}</b></div>
    <div>Updated booking time <b>${b.start}–${newEnd} WIB</b></div>
    <div>Total booking duration <b>${fmtDur(bmins(b) + add)}</b></div>
    <div>Remaining daily booking allowance <b>${fmtDur(i.remaining - add)}</b></div>
  </div>
  <button class="p" onclick="act(this,extConfirm)">Confirm Extension</button> <button type="button" class="s" onclick="showExtModal()">Back</button>`);
}
function extConfirm() {
  const x = S.ext; if (!x || !x.sel) return;
  S.ext = null;                       /* a second click can never apply the extension twice */
  process();                          /* reload + revalidate against the latest data */
  const b = db.bookings.find(y => y.id === x.id), err = extCheck(b, x);
  if (err) { toast(err); $('#dlg').close(); render(); return; }
  const now = Date.now(), oldEnd = ts(b.date, b.end), add = x.sel * 60, prevEnd = b.end;
  b.end = hhmm(toMin(b.end) + add);   /* same booking record, same Booking ID, same start time, no new check-in */
  b.extensions = b.extensions || [];
  b.extensions.push({at: now, from: oldEnd, to: ts(b.date, b.end), mins: add, by: me.id});
  notify(b.uid, `Booking extended: ${fname(b.fid)} (${bid(b)}) now runs ${b.start}–${b.end} WIB. Your Booking ID remains unchanged.`);
  db.audit.push({id: uid(), at: now, by: me.id, action: 'extend', bid: b.id, detail: `Original end ${prevEnd} WIB → updated end ${b.end} WIB. Extension ${fmtDur(add)}. Extended at ${fmtDT(now)}.`});
  commit(); render();
  openDlg(`<div class="modal-icon" style="margin:0 auto 12px">✓</div><h3 style="text-align:center">Booking Extended Successfully</h3>
  <p class="muted" style="text-align:center">Your booking has been extended until ${b.end} WIB. Your Booking ID remains unchanged.</p>
  <div class="confirmation-details">
    <div>Booking ID <b>${bid(b)}</b></div>
    <div>Facility <b>${esc(fname(b.fid))}</b></div>
    <div>Updated booking time <b>${b.start}–${b.end} WIB</b></div>
    <div>Total booking duration <b>${fmtDur(bmins(b))}</b></div>
    <div>Remaining daily booking allowance <b>${fmtDur(Math.max(0, DAILY_LIMIT_MIN - dailyUsed(b.uid, b.date)))}</b></div>
  </div>
  <button class="secondary-btn" onclick="$('#dlg').close()">Close</button>`);
}

/* Pop-up shown once per scheduled end time, on whatever page the owner is viewing. */
function expiryModal() {
  if (!me || $('#dlg').open) return;      /* never replace another open dialog; try again on the next tick */
  const now = Date.now();
  const b = db.bookings.find(x => { const e = ts(x.date, x.end); return x.uid === me.id && x.status === 'Checked-in' && now < e && now >= e - EXT_WINDOW && x.endModalFor !== e; });
  if (!b) return;
  b.endModalFor = ts(b.date, b.end); save();
  showEndingModal(b.id);
}
function showEndingModal(id) {
  const b = db.bookings.find(x => x.id === id); if (!b) return;
  const end = ts(b.date, b.end);
  S.endDlg = b.id;
  openDlg(`<div class="exp-head"><span class="exp-icon">⏰</span><h3>Your Booking Is Ending Soon</h3></div>
  <p class="exp-msg">Your booking will end in 30 minutes. Would you like to extend your booking?</p>
  <div class="confirmation-details">
    <div>Facility <b>${esc(fname(b.fid))}</b></div>
    <div>Booking ID <b>${bid(b)}</b></div>
    <div>Current booking time <b>${b.start}–${b.end} WIB</b></div>
    <div>Current end time <b>${b.end} WIB</b></div>
    <div>Remaining time <b class="cd" data-dl="${end}">${cdText(end)}</b></div>
    <div>Remaining daily booking allowance <b>${fmtDur(Math.max(0, DAILY_LIMIT_MIN - dailyUsed(b.uid, b.date)))}</b></div>
  </div>
  <button class="p exp" onclick="extendStart('${b.id}')">Extend Booking</button> <button type="button" class="s" onclick="$('#dlg').close()">No, Finish on Time</button>`);
}
/* Close an extension / reminder dialog if its booking ends or changes underneath it. */
function guardDlg() {
  const d = $('#dlg'); if (!d.open) return;
  const id = S.endDlg || (S.ext && S.ext.id); if (!id) return;
  const b = db.bookings.find(x => x.id === id);
  if (!b || b.status !== 'Checked-in' || ts(b.date, b.end) <= Date.now()) { d.close(); toast('This booking has ended, so it can no longer be extended.', 'info'); }
}

function approve(id) {
  if (!me || me.role !== 'admin') return;
  process(); const b = db.bookings.find(x => x.id === id);
  if (!b || b.status !== PEND) { render(); return toast('This request is no longer pending (it may have expired).'); }
  b.status = 'Approved'; b.hold = null; b.decidedAt = Date.now();
  notify(b.uid, `Approved: "${b.title}" on ${b.date}, ${b.start}–${b.end}.`);
  db.audit.push({id: uid(), at: Date.now(), by: me.id, action: 'approve', bid: b.id, detail: 'Request approved by administrator'});
  commit(); render(); toast('Request approved.', 'ok');
}

RULES.reject = f => ({r: f.elements.r.value.trim() ? '' : 'Please provide a rejection reason.'});
function rejectDlg(id) {
  openDlg(`<h3>Reject request</h3><form data-v="reject" novalidate onsubmit="reject(event,'${id}')"><label for="rjr">Rejection reason</label><textarea id="rjr" name="r" rows="3"></textarea>
  <button class="d" data-submit disabled>Reject request</button> <button type="button" class="s" onclick="$('#dlg').close()">Keep pending</button><div class="form-hint" aria-live="polite"></div></form>`);
}
function reject(ev, id) {
  ev.preventDefault();
  if (!me || me.role !== 'admin') return;
  const form = ev.target; (form._t || (form._t = {})).r = true;
  if (!validateForm(form, true)) { focusInvalid(form); return; }
  const reason = form.elements.r.value.trim();
  act(ev.submitter || form.querySelector('[data-submit]'), () => doReject(id, reason));
}
function doReject(id, reason) {
  process(); const b = db.bookings.find(x => x.id === id);
  if (b && b.status === PEND) {
    b.status = 'Rejected'; b.hold = null; b.reason = reason;
    notify(b.uid, `Rejected: "${b.title}". Reason: ${b.reason}. The time slot was released.`);
    db.audit.push({id: uid(), at: Date.now(), by: me.id, action: 'reject', bid: b.id, detail: b.reason});
    commit(); toast('Request rejected, slot released.', 'ok');
  } else toast('This request is no longer pending.', 'err');
  $('#dlg').close(); render();
}

/* Check-in */
function extBtn(b) {
  if (!me || b.uid !== me.id) return '';
  const end = ts(b.date, b.end), now = Date.now();
  if (b.status === 'Checked-in' && now < end) {
    if (now >= end - EXT_WINDOW) return `<br><button class="ci ci-orange" onclick="extendStart('${b.id}')">⏰ Extend Booking</button>`;
    return `<br><button class="ci ci-gray" disabled>Extend Booking</button><br><span class="m">Available from ${fmtT(end - EXT_WINDOW)} WIB</span>`;
  }
  if (b.status === 'Completed') return `<br><button class="ci ci-gray" disabled>Extend Booking</button>`;
  return '';
}
function checkinBtn(b) {
  if (b.status === 'Checked-in') {
    const when = b.checkedInAt ? fmtDT(b.checkedInAt) : '';
    return `<button class="ci ci-green" disabled>✓ Check-in Successful</button>${when ? `<br><span class="m">${when}${b.checkinMethod === 'admin' ? ' · admin verified' : ''}</span>` : ''}${extBtn(b)}`;
  }
  if (b.status === 'Completed') {
    return `<button class="ci ci-gray" disabled>Booking Completed</button>${b.completedAt ? `<br><span class="m">${fmtDT(b.completedAt)}</span>` : ''}${extBtn(b)}`;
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
  <button class="p" onclick="act(this,()=>doCheckin('${b.id}'))">Confirm check-in</button> <button type="button" class="s" onclick="$('#dlg').close()">Cancel</button>`);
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
  commit(); render(); toast('Check-in successful.', 'ok');
}
function verifyDlg(id) {
  if (!me || me.role !== 'admin') return;
  const b = db.bookings.find(x => x.id === id); if (!b) return;
  openDlg(`<h3>Verify student arrival</h3><p class="muted">Booking: <b>${esc(b.title)}</b><br>${b.date}, ${b.start}–${b.end} WIB<br>Student: ${esc(uname(b.uid))}</p>
  <p class="m">This will mark the booking as Checked-in and record your identity and the verification time.</p>
  <button class="p" onclick="act(this,()=>manualVerify('${b.id}'))">Verify arrival</button> <button type="button" class="s" onclick="$('#dlg').close()">Cancel</button>`);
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
  commit(); render(); toast('Arrival verified and booking marked as Checked-in.', 'ok');
}

/* Auth */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
RULES.login = f => { const e = f.elements.email.value.trim(), p = f.elements.pw.value; return {email: !e ? REQ : !EMAIL_RE.test(e) ? 'Enter a valid email address.' : '', pw: p ? '' : REQ}; };
RULES.register = f => {
  const n = f.elements.name.value.trim(), e = f.elements.email.value.trim().toLowerCase(), p = f.elements.pw.value;
  return {name: n ? '' : REQ, email: !e ? REQ : !EMAIL_RE.test(e) ? 'Enter a valid email address.' : db.users.some(x => x.email === e) ? 'This email is already registered.' : '', pw: !p ? REQ : p.length < 6 ? 'Password must be at least 6 characters.' : ''};
};
function authSubmit(ev) {
  ev.preventDefault(); const form = ev.target;
  if (!validateForm(form, true)) { focusInvalid(form); return; }
  const f = Object.fromEntries(new FormData(form)), em = f.email.trim().toLowerCase();
  if (S.auth === 'login') {
    const u = db.users.find(x => x.email === em && x.pw === f.pw);
    if (!u) { fieldErr(form.elements.pw, 'Email or password is incorrect.'); form.elements.pw.focus(); return; }
    sessionStorage.setItem('u', u.id); location.hash = u.role === 'admin' ? '#/ad' : '#/d'; render();
  } else act(ev.submitter || form.querySelector('[data-submit]'), () => {
    reload();
    if (db.users.some(x => x.email === em)) { fieldErr(form.elements.email, 'This email is already registered.'); return; }
    const u = {id: uid(), sid: 'U' + Date.now().toString().slice(-6), name: f.name.trim(), email: em, pw: f.pw, role: 'user', type: f.type, phone: '', department: ''};
    db.users.push(u); commit(); sessionStorage.setItem('u', u.id); location.hash = '#/d'; render(); toast('Account created. Welcome!', 'ok');
  });
}
const logout = () => { sessionStorage.removeItem('u'); location.hash = '#/'; render(); };
const authView = () => { const lg = S.auth === 'login'; return `<form class="login-card" data-v="${lg ? 'login' : 'register'}" novalidate onsubmit="authSubmit(event)">
<p class="eyebrow purple">${lg ? 'WELCOME BACK' : 'JOIN THE SYSTEM'}</p><h2>${lg ? 'Sign in to your account' : 'Create an account'}</h2>
<p class="muted">${lg ? 'Use a demo account or create your own.' : 'Register as a student, lecturer or staff member.'}</p>
${lg ? '' : `<label>Full name</label><input name="name"><label>I am a</label><select name="type"><option>Student</option><option>Lecturer</option><option>Staff</option></select>`}
<label>Email</label><input name="email" type="email" autocomplete="username"><label>Password</label><input name="pw" type="password" autocomplete="${lg ? 'current-password' : 'new-password'}">
<div id="err" class="form-error" role="alert"></div><button class="primary-btn full" data-submit disabled>${lg ? 'Sign in' : 'Register'}</button><div class="form-hint" aria-live="polite"></div>
<button type="button" class="secondary-btn full" onclick="S.auth='${lg ? 'register' : 'login'}';render()">${lg ? 'Create an account' : 'I already have an account'}</button>
${lg ? `<div class="demo-box"><strong>Demo accounts (click to fill)</strong>${DEMO.slice(0, 4).map(d => `<button type="button" class="demo-account" onclick="demoFill('${d.email}','${d.pw}')"><span>${d.type}</span><small>${d.email}</small></button>`).join('')}</div>` : ''}
<p class="tiny-note">Prototype only. Do not enter real BINUS credentials.</p></form>`; };
const demoFill = (e, p) => { const f = document.querySelector('.login-card'); f.elements.email.value = e; f.elements.pw.value = p; f._t = {email: true, pw: true}; validateForm(f, false); };

/* Shared view helpers */
const tbl = (h, rows) => rows.length ? `<div class="tw"><table><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '<div class="card empty">Nothing to show yet.</div>';
const stat = (n, l, i = '▤', c = 'lavender', go = '') => go
  ? `<article class="stat-card clickable" role="button" tabindex="0" aria-label="${l}: ${n}. Select to view." onclick="${go}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();${go}}"><div class="stat-icon ${c}">${i}</div><p>${l}</p><strong>${n}</strong></article>`
  : `<article class="stat-card"><div class="stat-icon ${c}">${i}</div><p>${l}</p><strong>${n}</strong></article>`;
const sel = (name, opts, v, js) => `<select ${js ? `onchange="${js}"` : `name="${name}"`}>${opts.map(o => `<option value="${esc(o[0])}" ${o[0] === v ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
const fopts = (all) => (all ? [['', 'All facilities']] : []).concat(db.facilities.map(f => [f.id, f.name]));
const sopts = [['', 'All statuses'], [PEND, PEND], ['Approved', 'Approved'], ['Checked-in', 'Checked-in'], ['Completed', 'Completed'], ['No-show', 'No-show'], ['Rejected', 'Rejected'], ['Cancelled', 'Cancelled'], ['cancelled-admin', 'Cancelled by admin'], ['cancelled-user', 'Cancelled by user'], ['extended', 'Extended bookings'], ['Expired', 'Expired']];
const copts = [['', 'All categories'], ['Sports', 'Sports'], ['Other Activities', 'Other Activities']];
const slot = b => `${b.date}<br><span class="m">${b.start}–${b.end} · ${fmtDur(bmins(b))}${(b.extensions || []).length ? ' · extended' : ''}</span>`;
const stCell = b => {
  let s = badge(b.status);
  if (b.status === PEND) s += `<br><span class="m">Auto-approves in <b class="cd" data-dl="${b.hold || 0}">${b.hold ? cdText(b.hold) : '—'}</b></span>`;
  if (b.auto) s += '<br><span class="m">Auto-approved after 1 hour</span>';
  if (b.reason) s += `<br><span class="m">Reason: ${esc(b.reason)}</span>`;
  if (b.cancelReason) s += `<br><span class="m ci-text-red">Cancelled by administrator · Cancellation reason: ${esc(b.cancelReason)}</span>`;
  if (b.status === 'Approved') {
    const start = ts(b.date, b.start), openAt = start - CHECKIN_OPEN_BEFORE, deadline = start + CHECKIN_DEADLINE_AFTER, now = Date.now();
    if (now < openAt) s += `<br><span class="m">Check-in opens ${fmtT(openAt)} WIB</span>`;
    else if (now <= deadline) s += `<br><span class="m ci-text-blue">Check-in available until ${fmtT(deadline)} WIB</span>`;
  }
  if (b.status === 'Checked-in') {
    if (b.checkedInAt) s += `<br><span class="m">Checked in ${fmtDT(b.checkedInAt)}${b.checkinMethod === 'admin' ? ' · verified by admin' : ''}</span>`;
    s += `<br><span class="m">Ends ${b.end} WIB</span>`;
  }
  if (b.status === 'Completed' && b.completedAt) s += `<br><span class="m">Completed ${fmtDT(b.completedAt)}</span>`;
  if ((b.extensions || []).length) s += `<br><span class="m ci-text-orange">Extended ${b.extensions.length}× · original end ${b.origEnd || b.extensions[0] && fmtT(b.extensions[0].from)}</span>`;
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
<div class="stats-grid">${stat(mine.length, 'Total bookings', '▤', 'st-blue', "goHist('')")}${stat(mine.filter(hfDef('Approved')[2]).length, 'Approved', '✓', 'st-green', "goHist('Approved')")}${stat(mine.filter(hfDef(PEND)[2]).length, 'Pending approval', '◷', 'st-orange', `goHist('${PEND}')`)}${stat(db.facilities.filter(f => f.available).length, 'Available facilities', '⌂', 'st-green', 'scrollCourts()')}</div>
<div class="card allowance-card">${allowanceHTML(me.id, today())}</div>
<div class="section-heading"><div><h2>Book a facility</h2><p class="muted">Select a card to open its booking form.</p></div></div>
<div class="facility-grid" id="courts" tabindex="-1">${ORDER.map(id => db.facilities.find(f => f.id === id)).filter(Boolean).map(fcard).join('')}</div>
<div class="section-heading"><h2>Upcoming bookings</h2><a class="text-btn" href="#/my">See all →</a></div>
${tbl(['Activity', 'Facility', 'Date and time', 'Status', 'Check-in'], up.slice(0, 5).map(b => `<tr><td><button class="small-btn" onclick="detail('${b.id}')">${esc(b.title)}</button></td><td>${esc(fname(b.fid))}</td><td>${slot(b)}</td><td>${stCell(b)}</td><td>${checkinBtn(b)}</td></tr>`))}
<div class="section-heading"><h2>Recent booking activity</h2><a class="text-btn" href="#/hist">History →</a></div>
${tbl(['Booked on', 'Facility', 'Activity', 'Status'], mine.slice().sort((a, b) => b.created - a.created).slice(0, 5).map(b => `<tr><td>${fmtDT(b.created)}</td><td>${esc(fname(b.fid))}</td><td>${esc(b.title)}</td><td>${badge(b.status)}</td></tr>`))}`;
}

const bid = b => 'BSF-' + b.id.toUpperCase();
const bars = a => { const m = Math.max(1, ...a.map(x => x[1])); return a.map(([l, n]) => `<div class="bar-row"><span>${esc(l)}</span><div class="bar-track"><div class="bar-fill" style="width:${n / m * 100}%"></div></div><b>${n}</b></div>`).join(''); };

function detail(id) {
  const b = db.bookings.find(x => x.id === id); if (!b) return;
  if (!me || (me.role !== 'admin' && b.uid !== me.id)) return;   /* users only open their own bookings */
  const r = (l, v) => v ? `<div>${l} <b>${esc(v)}</b></div>` : '';
  const start = ts(b.date, b.start), openAt = start - CHECKIN_OPEN_BEFORE, deadline = start + CHECKIN_DEADLINE_AFTER;
  let extra = '';
  if (['Approved', 'Checked-in', 'No-show', 'Completed'].includes(b.status)) {
    extra += r('Check-in opens', fmtT(openAt) + ' WIB');
    extra += r('Check-in deadline', fmtT(deadline) + ' WIB');
  }
  if (b.checkedInAt) extra += r('Checked in at', fmtDT(b.checkedInAt));
  if (b.checkinMethod) extra += r('Check-in method', b.checkinMethod === 'admin' ? 'Verified by administrator' : 'Self check-in');
  if (b.verifiedBy) extra += r('Verified by', uname(b.verifiedBy));
  if (b.noShowAt) extra += r('No-show at', fmtDT(b.noShowAt));
  if (b.releasedFrom) extra += r('Released remaining time', `${fmtT(b.releasedFrom)}–${b.end} WIB`);
  if ((b.extensions || []).length) {
    extra += r('Original end time', (b.origEnd || b.end) + ' WIB');
    b.extensions.forEach((x, i) => { extra += r(`Extension ${i + 1}`, `${fmtT(x.from)} → ${fmtT(x.to)} WIB (+${fmtDur(x.mins)}), ${fmtDT(x.at)}`); });
  }
  if (b.completedAt) extra += r('Completed at', fmtDT(b.completedAt));
  if (b.cancelReason) {
    extra += r('Cancelled by', (b.cancelledBy ? uname(b.cancelledBy) + ' ' : '') + '(administrator)');
    extra += r('Cancellation reason', b.cancelReason) + r('Cancelled at', b.cancelledAt ? fmtDT(b.cancelledAt) : '');
  }
  const own = b.uid === me.id;
  openDlg(`<h3>${esc(b.title)}</h3><div class="confirmation-details">
    ${r('Booking ID', bid(b))}${r('Status', b.status)}${r('Facility', fname(b.fid))}${r('Category', b.cat)}
    ${r('Date', b.date)}${r('Time', b.start + '–' + b.end)}${r('Duration', fmtDur(bmins(b)))}${r('Participants', b.n)}${r('Booked by', uname(b.uid))}
    ${r('Description', b.desc)}${r('Purpose', b.purpose)}${extra}
    ${r('Approval', b.auto ? 'Automatically after 1 hour' : '')}${r('Rejection reason', b.reason)}
    ${r('Created', fmtDT(b.created))}
  </div>${own ? `<div style="margin-bottom:12px">${checkinBtn(b)}</div>` : ''}<button class="secondary-btn" onclick="$('#dlg').close()">Close</button>`);
}

function allowanceHTML(userId, date) {
  const used = dailyUsed(userId, date), rem = Math.max(0, DAILY_LIMIT_MIN - used), pct = Math.min(100, used / DAILY_LIMIT_MIN * 100);
  const c = used >= DAILY_LIMIT_MIN ? 'full' : used >= DAILY_LIMIT_MIN * 0.8 ? 'high' : '';
  return `<div class="allow-head"><b>Daily Booking Allowance</b><span class="m">${date}</span></div>
    <div class="allow-grid"><div><span>Daily Booking Limit</span><b>5 hours</b></div><div><span>Reserved Time</span><b>${fmtDur(used)}</b></div><div><span>Remaining Allowance</span><b>${fmtDur(rem)}</b></div></div>
    <div class="progress ${c}" role="progressbar" aria-label="Daily booking usage" aria-valuemin="0" aria-valuemax="300" aria-valuenow="${Math.min(used, 300)}"><div style="width:${pct}%"></div></div>
    <p class="m allow-note">${Math.round(pct)}% of this day's allowance is reserved. Sports and Multifunction Court bookings, extensions and completed time all count. The allowance resets every calendar day (WIB).</p>`;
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

/* Hourly slot list for the chosen facility + date (+ duration for the Multifunction Court). */
function curDur(form) { const f = db.facilities.find(x => x.id === form.elements.fid.value); return f && f.hall && form.elements.dur ? (+form.elements.dur.value || 1) : 1; }
function fillSlots(form) {
  const f = db.facilities.find(x => x.id === form.elements.fid.value), st = form.elements.start; if (!f || !st) return;
  const date = form.elements.date.value, dur = curDur(form), prev = st.value;
  if (!date) { st.innerHTML = '<option value="">Select a date first</option>'; form.elements.endShow.value = ''; return; }
  const now = Date.now(), opts = [];
  for (let m = Math.ceil(toMin(f.open) / 60) * 60; m + dur * 60 <= toMin(f.close); m += 60) {
    const s = hhmm(m), e = hhmm(m + dur * 60);
    const why = ts(date, s) < now ? 'passed' : conflict(date, m, m + dur * 60) ? (dur > 1 ? 'unavailable' : 'booked') : '';
    opts.push({s, e, why});
  }
  st.innerHTML = '<option value="">Select a time slot</option>' + opts.map(o => `<option value="${o.s}" ${o.why ? 'disabled' : ''}>${o.s}–${o.e}${o.why ? ' · ' + o.why : ''}</option>`).join('');
  /* a slot that was chosen and has become unavailable stays selected so the error can be shown next to it */
  if (prev && opts.some(o => o.s === prev)) st.value = prev;
  form.elements.endShow.value = st.value ? hhmm(toMin(st.value) + dur * 60) : '';
}
function bookChange(form) {
  if (!form || !form.isConnected || !form.elements.start) return;
  fillSlots(form); hint(form);
  const date = form.elements.date.value || today();
  const al = document.getElementById('allowance'); if (al) al.innerHTML = allowanceHTML(me.id, date);
  validateForm(form, false);
}

function bookView() {
  const av = db.facilities.filter(f => f.available), f = av.find(x => x.id === S.pick) || av[0];
  if (!f) return '<h1>Book a facility</h1><div class="card empty">No facilities are open for booking right now.</div>';
  S.pick = f.id; const o = f.hall;
  const intro = o
    ? `Non-sports activities only. Choose a start time and a duration of ${HALL_MIN_MINS / 60} to ${HALL_MAX_MINS / 60} hours; the end time is calculated for you. Your request stays Pending Approval and the slot is held. An administrator has 1 hour to approve or reject; with no decision it is approved automatically. Check-in opens 30 minutes before the start time and closes 30 minutes after it.`
    : `Sports booking. Each booking is exactly ${SPORT_MINS / 60} hour: pick an hourly time slot and the end time is calculated for you. It is approved automatically when the slot is available. Check-in opens 30 minutes before the start time and closes 30 minutes after it. You can make more bookings as long as you stay within the ${DAILY_LIMIT_MIN / 60}-hour daily limit.`;
  const durOpts = [1, 2, 3].filter(h => h * 60 >= HALL_MIN_MINS && h * 60 <= HALL_MAX_MINS).map(h => `<option value="${h}">${h} hour${h > 1 ? 's' : ''}</option>`).join('');
  return `<h1>Book ${esc(f.name)}</h1><p class="muted">${intro}</p>
<div class="card allowance-card" id="allowance">${allowanceHTML(me.id, today())}</div>
<div class="card booking-form"><form data-v="book" novalidate onchange="bookChange(this)" onsubmit="book(event)">
<label>Facility</label><select name="fid" onchange="pick(this.value)">${av.map(x => `<option value="${x.id}" ${x.id === f.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
${o ? `<label>Activity name</label><input name="title"><label>Activity description</label><textarea name="desc" rows="3" placeholder="Describe the intended activity"></textarea><label>Booking purpose</label><input name="purpose">` : `<label>Notes (optional)</label><textarea name="desc" rows="2"></textarea>`}
<div class="row"><div><label>Number of participants</label><input name="n" type="number" min="1" max="${f.cap}" inputmode="numeric"></div><div><label>Booking date</label><input name="date" type="date" min="${today()}" value="${today()}"></div></div>
<div class="row"><div><label>Start time</label><select name="start"></select></div>${o ? `<div><label>Duration</label><select name="dur">${durOpts}</select></div>` : ''}<div><label>End time (automatic)</label><input name="endShow" readonly tabindex="-1" placeholder="Calculated automatically"></div></div>
<p class="m">Capacity ${f.cap} · Open ${f.open}–${f.close} · ${o ? `Duration ${HALL_MIN_MINS / 60}–${HALL_MAX_MINS / 60} hours` : 'Fixed 1-hour slots'} · Hourly start times only · Maximum ${DAILY_LIMIT_MIN / 60} hours per day</p><div id="hint" class="info-strip"></div><p id="err" class="err"></p>
<button class="p" data-submit disabled>${o ? 'Review & Submit Request' : 'Review & Book Now'}</button><span class="form-hint" aria-live="polite"></span></form></div>`;
}

S.hf = '';
/* Booking History filters. The same predicates drive the dashboard card counts and the filtered list. */
const HFILT = [
  ['', 'All', () => true, 'bookings'],
  ['upcoming', 'Upcoming', b => occupies(b) && ts(b.date, b.end) >= Date.now(), 'upcoming'],
  ['Approved', 'Approved', b => b.status === 'Approved', 'approved'],
  [PEND, 'Pending', b => b.status === PEND, 'pending'],
  ['Checked-in', 'Checked-in', b => b.status === 'Checked-in', 'checked-in'],
  ['Completed', 'Completed', b => b.status === 'Completed', 'completed'],
  ['Cancelled', 'Cancelled', b => b.status === 'Cancelled', 'cancelled'],
  ['Rejected', 'Rejected', b => b.status === 'Rejected', 'rejected'],
  ['No-show', 'No-show', b => b.status === 'No-show', 'no-show']
];
const hfDef = k => HFILT.find(x => x[0] === k) || HFILT[0];
const myBookings = () => db.bookings.filter(b => me && b.uid === me.id);   /* a user only ever sees their own records */
function goHist(k) { S.hf = k; go('#/hist'); }
function setHf(k) { S.hf = k; render(); }
function scrollCourts() {
  const el = document.getElementById('courts'); if (!el) return;
  el.scrollIntoView({behavior: 'smooth', block: 'start'}); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1600);
}
function listView(hist) {
  const mine = myBookings(), fd = hist ? hfDef(S.hf) : HFILT[0];
  const l = (hist ? mine.filter(fd[2]) : mine.filter(b => (occupies(b) || (b.status === 'Cancelled' && b.cancelReason)) && ts(b.date, b.end) >= Date.now()))
    .sort((a, b) => hist ? b.created - a.created : ts(a.date, a.start) - ts(b.date, b.start));
  const chips = hist ? `<div class="chips" role="group" aria-label="Filter bookings">${HFILT.map(h => `<button type="button" class="chip ${h[0] === S.hf ? 'on' : ''}" aria-pressed="${h[0] === S.hf}" onclick="setHf('${h[0]}')">${h[1]} <span>${mine.filter(h[2]).length}</span></button>`).join('')}</div>
    ${S.hf ? `<div class="filter-banner" role="status"><span>Active filter: <b>${fd[1]}</b> · ${l.length} booking${l.length === 1 ? '' : 's'}</span><button type="button" class="s" onclick="setHf('')">Show all bookings</button></div>` : ''}` : '';
  const empty = hist
    ? (mine.length ? `You do not have any ${fd[3]} bookings.` : 'You have not made any bookings yet.')
    : 'You have no active or upcoming bookings.';
  const emptyBtn = hist && S.hf ? '<br><button type="button" class="s" onclick="setHf(\'\')">Show all bookings</button>' : '<br><a class="text-btn" href="#/book">Book a facility →</a>';
  return `<h1>${hist ? 'Booking history' : 'My bookings'}</h1><p class="muted">${hist ? 'All your previous and current reservations. Select a filter, or use the cards on your dashboard.' : 'Your active and upcoming reservations. You can cancel before the start time, and extend a checked-in booking during its final 30 minutes. Bookings cancelled by an administrator stay visible here with the reason.'}</p>
${chips}
${l.length ? tbl(['ID', 'Date and time', 'Facility', 'Activity', 'Category', 'Status', 'Check-in', ''], l.map(b => `<tr><td>${bid(b)}</td><td>${slot(b)}</td><td>${esc(fname(b.fid))}</td><td>${esc(b.title)}</td><td>${b.cat}</td><td>${stCell(b)}</td><td>${checkinBtn(b)}</td>
<td><button class="s" onclick="detail('${b.id}')">Details</button>${active(b) && ts(b.date, b.start) > Date.now() ? `<button class="d" onclick="act(this,()=>cancel('${b.id}'))">Cancel</button>` : ''}</td></tr>`)) : `<div class="card empty" role="status">${empty}${emptyBtn}</div>`}`;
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
    ${l.length ? l.map(n => `<div class="note ${n.read ? '' : 'new'} ${n.kind === 'expiry' ? 'expiry' : ''}">
      <span class="nmsg">${n.kind === 'expiry' ? '⏰ ' : ''}${esc(n.msg)}</span>
      <br><span class="m">${fmtDT(n.at)}</span>
      ${!n.read ? ` <button class="small-btn" onclick="markRead('${n.id}')">Mark Read</button>` : ''}
    </div>`).join('') : '<div class="card empty">No notifications yet.</div>'}`;
}
function markRead(id) {
  const n = db.notes.find(x => x.id === id);
  if (n) { n.read = true; commit(); render(); }
}
function markAllRead() {
  db.notes.filter(n => n.uid === me.id && !n.read).forEach(n => n.read = true);
  commit(); render(); toast('All notifications marked as read.', 'ok');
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
/* Free hourly slots for the shared court, built from the facilities' own operating hours. */
function courtHours(fid) {
  const l = fid ? db.facilities.filter(x => x.id === fid) : db.facilities.filter(x => x.available);
  const fs = l.length ? l : db.facilities;
  return {open: fs.reduce((m, x) => x.open < m ? x.open : m, '23:59'), close: fs.reduce((m, x) => x.close > m ? x.close : m, '00:00')};
}
function freeHours(date, open, close) {
  const now = Date.now(), out = [];
  for (let m = Math.ceil(toMin(open) / 60) * 60; m + 60 <= toMin(close); m += 60) {
    if (ts(date, hhmm(m)) < now || conflict(date, m, m + 60)) continue;
    const last = out[out.length - 1];
    if (last && last[1] === m) last[1] = m + 60; else out.push([m, m + 60]);
  }
  return out.map(([a, z]) => `${hhmm(a)}–${hhmm(z)}`);
}
function calDayView(date, fid) {
  const all = db.bookings.filter(b => b.date === date && (!fid || b.fid === fid))
    .sort((a, b) => a.start < b.start ? -1 : 1);
  const {open, close} = courtHours(fid), free = freeHours(date, open, close);
  return `<div class="card">
    <h2 style="margin-top:0">${date} · ${open}–${close} WIB</h2>
    ${all.length ? tbl(['Time', 'Activity', 'Facility', 'User', 'Status'], all.map(b => `<tr>
      <td>${b.start}–${b.end}</td>
      <td><b>${esc(b.title)}</b></td>
      <td>${esc(fname(b.fid))}</td>
      <td>${esc(uname(b.uid))}</td>
      <td>${stCell(b)}</td>
    </tr>`)) : '<div class="empty" style="padding:20px;text-align:center;color:var(--muted)">No bookings on this date.</div>'}
    <p class="m"><b>Available hourly slots (shared by every category):</b> ${free.join(', ') || 'none'}</p>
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
      <form data-v="profile" novalidate onsubmit="profileSave(event)">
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
        <button class="p" data-submit>Save Profile Changes</button><span class="form-hint" aria-live="polite"></span>
      </form>
    </div>`;
}
RULES.profile = f => { const n = f.elements.name.value.trim(), p = f.elements.phone.value.trim(); return {name: n ? '' : REQ, phone: p && !/^[0-9+\-\s()]{6,20}$/.test(p) ? 'Enter a valid phone number.' : ''}; };
function profileSave(ev) {
  ev.preventDefault();
  if (!me) return;
  const form = ev.target;
  if (!validateForm(form, true)) { focusInvalid(form); return; }
  const f = Object.fromEntries(new FormData(form));
  act(ev.submitter || form.querySelector('[data-submit]'), () => {
    me.name = f.name.trim(); me.phone = (f.phone || '').trim(); me.department = (f.department || '').trim();
    commit(); render(); toast('Profile updated successfully.', 'ok');
  });
}

/* Admin views */
function adView() {
  const bs = db.bookings, c = s => bs.filter(b => b.status === s).length;
  const now = Date.now();
  const awaiting = bs.filter(b => b.status === 'Approved' && now >= ts(b.date, b.start) - CHECKIN_OPEN_BEFORE).length;
  return `<div class="welcome-row">
    <div><p class="eyebrow purple">ADMINISTRATION</p><h1>Admin dashboard</h1><p class="muted">Overview of every facility booking.</p></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <a class="primary-btn" href="#/ab" onclick="S.af=blankAf()">All Bookings</a>
      <a class="secondary-btn" href="#/ac">Check-in Monitor</a>
    </div>
  </div>
  <div class="stats-grid">${stat(bs.length, 'Total bookings', '▤', 'st-blue', "adGo('')")}${stat(c(PEND), 'Pending', '◷', 'st-orange', `adGo('${PEND}')`)}${stat(c('Approved'), 'Approved', '✓', 'st-blue', "adGo('Approved')")}${stat(c('Checked-in'), 'Checked in', '✓', 'st-green', "adGo('Checked-in')")}</div>
  <div class="stats-grid">${stat(c('Rejected'), 'Rejected', '✕', 'st-red', "adGo('Rejected')")}${stat(c('No-show'), 'No-show', '✕', 'st-red', "adGo('No-show')")}${stat(db.facilities.filter(f => f.available).length, 'Available facilities', '⌂', 'st-green', 'adFacilities()')}</div>
  <div class="stats-grid">${stat(c('Completed'), 'Completed', '✓', 'st-blue', "adGo('Completed')")}${stat(bs.filter(b => (b.extensions || []).length).length, 'Extended bookings', '⏰', 'st-orange', "adGo('extended')")}${stat(bs.filter(b => cancelKind(b) === 'admin').length, 'Cancelled by admin', '✕', 'st-red', "adGo('cancelled-admin')")}${stat(fmtDur(bs.filter(b => b.date === today() && (occupies(b) || b.status === 'Completed')).reduce((a, b) => a + bmins(b), 0)), 'Booked time today', '◔', 'st-blue', 'adToday()')}</div>
  <div class="section-heading"><h2>Check-in overview</h2><a class="text-btn" href="#/ac">Open check-in monitor →</a></div>
  <div class="stats-grid">${stat(awaiting, 'Awaiting check-in now', '◷', 'st-orange', "adSection('sec-await')")}${stat(Math.max(0, c('Approved') - awaiting), 'Upcoming check-ins', '◔', 'st-blue', "adSection('sec-upcoming')")}${stat(c('Checked-in'), 'Successful check-ins', '✓', 'st-green', "adSection('sec-checked')")}${stat(c('No-show'), 'Automatic cancellations', '✕', 'st-red', "adSection('sec-noshow')")}</div>
  <div class="section-heading"><h2>Pending Multifunction Court requests</h2><a class="text-btn" href="#/ab" onclick="S.af=blankAf()">All requests →</a></div>${pendTbl()}
  <div class="panel card" style="margin-top:20px"><h2 style="margin-top:0">Facility usage (approved, checked-in and completed bookings)</h2>${bars(db.facilities.map(f => [f.name, bs.filter(b => b.fid === f.id && ['Approved', 'Checked-in', 'Completed'].includes(b.status)).length]))}</div>
  <div class="section-heading"><h2>Recent booking requests</h2><a class="text-btn" href="#/ab" onclick="S.af=blankAf()">View all →</a></div>
  ${tbl(['Date and time', 'User', 'Facility', 'Activity', 'Status'], bs.slice().sort((a, b) => b.created - a.created).slice(0, 6).map(b => `<tr><td>${slot(b)}</td><td>${esc(uname(b.uid))}</td><td>${esc(fname(b.fid))}</td><td>${esc(b.title)}</td><td>${stCell(b)}</td></tr>`))}
  <div class="section-heading"><h2>Quick access</h2></div><div class="grid">${[['ab', 'Booking requests', 'Approve or reject'], ['ac', 'Check-in monitor', 'Verify arrivals and view No-shows'], ['af', 'Facilities', 'Add, edit, set capacity'], ['ar', 'Reports', 'Filter and export CSV']].map(q => `<a class="card qa" href="#/${q[0]}"><b>${q[1]}</b><span class="muted">${q[2]}</span></a>`).join('')}</div>`;
}

function filt(list, f, dateTest) { return list.filter(b => dateTest(b) && (!f.fid || b.fid === f.fid) && (!f.cat || b.cat === f.cat) && stMatch(b, f.st)); }

/* Admin dashboard cards → filtered booking management / pages. Counts and lists share the same predicates. */
const cancelKind = b => {
  if (b.status !== 'Cancelled') return '';
  if (b.cancelledByRole) return b.cancelledByRole;
  if (b.cancelledBy) { const u = db.users.find(x => x.id === b.cancelledBy); return u && u.role === 'admin' ? 'admin' : 'user'; }
  return b.cancelReason ? 'admin' : '';       /* very old records without details stay in the general "Cancelled" filter only */
};
const stMatch = (b, st) => !st || (st === 'cancelled-admin' ? cancelKind(b) === 'admin' : st === 'cancelled-user' ? cancelKind(b) === 'user' : st === 'extended' ? (b.extensions || []).length > 0 : b.status === st);
const blankAf = () => ({date: '', fid: '', cat: '', st: ''});
function adGo(st) { if (!me || me.role !== 'admin') return; S.af = Object.assign(blankAf(), {st}); go('#/ab'); }
function adSection(id) { if (!me || me.role !== 'admin') return; S.scrollTo = id; go('#/ac'); }
function adFacilities() { if (!me || me.role !== 'admin') return; S.scrollTo = 'facilities-list'; go('#/af'); }
function adToday() { if (!me || me.role !== 'admin') return; S.rep = {per: 'day', val: today(), fid: '', cat: '', st: ''}; go('#/ar'); }
const scrollSec = id => { const el = document.getElementById(id); if (el) { el.scrollIntoView({behavior: 'smooth', block: 'start'}); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1600); } };
function afLabel(f) {
  const bits = [];
  if (f.st) bits.push('Status: ' + ((sopts.find(o => o[0] === f.st) || [])[1] || f.st));
  if (f.date) bits.push('Date: ' + f.date);
  if (f.fid) bits.push('Facility: ' + fname(f.fid));
  if (f.cat) bits.push('Category: ' + f.cat);
  return bits;
}
function abView() {
  const f = S.af, l = filt(db.bookings, f, b => !f.date || b.date === f.date).sort((a, b) => ts(b.date, b.start) - ts(a.date, a.start));
  const act2 = afLabel(f);
  const banner = act2.length ? `<div class="filter-banner" role="status"><span>Active filter: <b>${esc(act2.join(' · '))}</b> · ${l.length} booking${l.length === 1 ? '' : 's'}</span><button type="button" class="s" onclick="S.af=blankAf();render()">Reset filters</button></div>` : '';
  const empty = `<div class="card empty" role="status">${act2.length ? 'No bookings match the current filters.' : 'There are no bookings yet.'}${act2.length ? '<br><button type="button" class="s" onclick="S.af=blankAf();render()">Reset filters</button>' : ''}</div>`;
  return `<h1>Booking management</h1><div class="filters"><input type="date" value="${f.date}" onchange="S.af.date=this.value;render()" aria-label="Date">${sel('', fopts(1), f.fid, 'S.af.fid=this.value;render()')}${sel('', copts, f.cat, 'S.af.cat=this.value;render()')}${sel('', sopts, f.st, 'S.af.st=this.value;render()')}</div>
${banner}
${l.length ? tbl(['Date and time', 'User', 'Submitted', 'Facility', 'Activity', 'People', 'Status', 'Actions'], l.map(b => `<tr><td>${slot(b)}</td><td>${esc(uname(b.uid))}</td><td>${fmtDT(b.created)}</td><td>${esc(fname(b.fid))}<br><span class="m">${b.cat}</span></td>
<td><button class="small-btn" onclick="detail('${b.id}')">${esc(b.title)}</button>${b.desc ? `<br><span class="m">${esc(b.desc)}</span>` : ''}${b.purpose ? `<br><span class="m">Purpose: ${esc(b.purpose)}</span>` : ''}</td><td>${b.n}</td><td>${stCell(b)}</td>
<td>${b.status === PEND ? `<button class="p" onclick="act(this,()=>approve('${b.id}'))">Approve</button><button class="d" onclick="rejectDlg('${b.id}')">Reject</button>` : canAdminCancel(b) ? `<button class="d" onclick="cancel('${b.id}')">Cancel</button>` : ''}${b.status === 'Approved' ? `<button class="s" onclick="verifyDlg('${b.id}')">Verify arrival</button>` : ''}</td></tr>`)) : empty}`;
}

function awaitTbl(list, now) {
  return tbl(['Student', 'Activity', 'Date and time', 'Check-in window', 'Deadline', 'Actions'], list.map(b => {
    const st = ts(b.date, b.start), oa = st - CHECKIN_OPEN_BEFORE, dl = st + CHECKIN_DEADLINE_AFTER;
    return `<tr><td>${esc(uname(b.uid))}</td><td><b>${esc(b.title)}</b><br><span class="m">${esc(fname(b.fid))}</span></td><td>${slot(b)}</td><td>${fmtT(oa)}–${fmtT(dl)} WIB<br><span class="m">${now < oa ? 'Not open yet' : 'Open now'}</span></td><td>${fmtT(dl)} WIB</td><td><button class="s" onclick="detail('${b.id}')">Details</button><button class="p" onclick="verifyDlg('${b.id}')">Verify arrival</button></td></tr>`;
  }));
}
function acView() {
  const now = Date.now();
  const approved = db.bookings.filter(b => b.status === 'Approved').sort((a, b) => ts(a.date, a.start) - ts(b.date, b.start));
  const waiting = approved.filter(b => now >= ts(b.date, b.start) - CHECKIN_OPEN_BEFORE);
  const upcoming = approved.filter(b => now < ts(b.date, b.start) - CHECKIN_OPEN_BEFORE);
  const checked = db.bookings.filter(b => b.status === 'Checked-in').sort((a, b) => (b.checkedInAt || 0) - (a.checkedInAt || 0));
  const noshow = db.bookings.filter(b => b.status === 'No-show').sort((a, b) => (b.noShowAt || 0) - (a.noShowAt || 0));
  const audit = (db.audit || []).slice().sort((a, b) => b.at - a.at);
  const done = db.bookings.filter(b => b.status === 'Completed').sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  return `<h1>Check-in monitoring</h1><p class="muted">Monitor student check-ins, verify arrivals manually, and review automatic No-show cancellations. All times are shown in Asia/Jakarta (WIB).</p>
<div class="stats-grid">${stat(checked.length, 'Checked in', '✓', 'st-green', "scrollSec('sec-checked')")}${stat(waiting.length, 'Awaiting check-in now', '◷', 'st-orange', "scrollSec('sec-await')")}${stat(upcoming.length, 'Upcoming (window not open)', '◔', 'st-blue', "scrollSec('sec-upcoming')")}${stat(noshow.length, 'No-show / auto-cancelled', '✕', 'st-red', "scrollSec('sec-noshow')")}</div>
<div class="section-heading" id="sec-await" tabindex="-1"><h2>Awaiting check-in now</h2></div>
${awaitTbl(waiting, now)}
<div class="section-heading" id="sec-upcoming" tabindex="-1"><h2>Upcoming check-ins</h2></div>
${awaitTbl(upcoming, now)}
<div class="section-heading" id="sec-checked" tabindex="-1"><h2>Checked in</h2></div><div class="section-heading"><h2>Checked in</h2></div>
${tbl(['Student', 'Activity', 'Date and time', 'Checked in at', 'Method', 'Verified by', 'Ends'], checked.map(b => `<tr><td>${esc(uname(b.uid))}</td><td>${esc(b.title)}</td><td>${slot(b)}</td><td>${b.checkedInAt ? fmtDT(b.checkedInAt) : '—'}</td><td>${b.checkinMethod === 'admin' ? 'Admin verification' : 'Self check-in'}</td><td>${b.verifiedBy ? esc(uname(b.verifiedBy)) : '—'}</td><td>${b.end} WIB${(b.extensions || []).length ? `<br><span class="m ci-text-orange">Extended ${b.extensions.length}× from ${b.origEnd}</span>` : ''}</td></tr>`))}
<div class="section-heading" id="sec-noshow" tabindex="-1"><h2>No-show / automatic cancellation history</h2></div>
${tbl(['Student', 'Activity', 'Date and time', 'No-show at', 'Released time', 'Notification'], noshow.map(b => `<tr><td>${esc(uname(b.uid))}</td><td>${esc(b.title)}</td><td>${slot(b)}</td><td>${b.noShowAt ? fmtDT(b.noShowAt) : '—'}</td><td>${b.releasedFrom ? `${fmtT(b.releasedFrom)}–${b.end} WIB` : 'None (remaining time shorter than 30 minutes)'}</td><td>Sent to student</td></tr>`))}
<div class="section-heading"><h2>Completed bookings</h2></div>
${tbl(['Student', 'Activity', 'Date and time', 'Completed at', 'Extensions'], done.map(b => `<tr><td>${esc(uname(b.uid))}</td><td>${esc(b.title)}</td><td>${slot(b)}</td><td>${b.completedAt ? fmtDT(b.completedAt) : '—'}</td><td>${(b.extensions || []).length ? `${b.extensions.length}× (original end ${b.origEnd})` : 'None'}</td></tr>`))}
<div class="section-heading"><h2>Audit log</h2></div>
${tbl(['Time', 'Administrator / user', 'Action', 'Booking', 'Detail'], audit.map(a => {
  const bk = db.bookings.find(x => x.id === a.bid);
  return `<tr><td>${fmtDT(a.at)}</td><td>${a.by ? esc(uname(a.by)) : 'System'}</td><td>${esc(a.action)}</td><td>${bk ? esc(bk.title) : '—'}</td><td>${esc(a.detail || '')}</td></tr>`;
}))}`;
}

RULES.fac = f => {
  const el = f.elements, name = el.name.value.trim(), cap = el.cap.value.trim(), o = el.open.value, c = el.close.value;
  const dup = db.facilities.some(x => x.id !== S.edit && x.name.toLowerCase() === name.toLowerCase());
  return {name: !name ? REQ : dup ? 'A facility with this name already exists.' : '', cap: !cap ? REQ : (!/^\d+$/.test(cap) || +cap < 1) ? 'Capacity must be a whole number of at least 1.' : '',
    open: o ? '' : REQ, close: !c ? REQ : (o && c <= o) ? 'Closing time must be after opening time.' : ''};
};
function facSave(ev) {
  ev.preventDefault(); const form = ev.target;
  if (!validateForm(form, true)) { focusInvalid(form); return; }
  const f = Object.fromEntries(new FormData(form));
  const o = {name: f.name.trim(), icon: f.icon || '🏟️', desc: f.desc, cap: +f.cap, open: f.open, close: f.close, available: f.status === 'Available'};
  act(ev.submitter || form.querySelector('[data-submit]'), () => {
    if (S.edit && S.edit !== 'new') Object.assign(db.facilities.find(x => x.id === S.edit), o);
    else db.facilities.push({id: uid(), hall: false, ...o});
    S.edit = null; commit(); render(); toast('Facility saved.', 'ok');
  });
}

function calView() {
  const d = S.fdate;
  const all = db.bookings.filter(b => b.date === d).sort((a, b) => a.start < b.start ? -1 : 1);
  const {open, close} = courtHours(''), free = freeHours(d, open, close);
  return `<div class="card"><h2 style="margin-top:0">Shared court schedule</h2><p class="muted">One physical court: every activity uses this single calendar. Pending Approval, Approved and Checked-in bookings occupy the court; Completed, Rejected, Cancelled, No-show and Expired ones are shown for reference only. Cancelled and No-show bookings release their remaining future time.</p>
<div class="filters"><div><label>Date</label><input type="date" value="${d}" onchange="S.fdate=this.value||today();render()"></div></div>
${tbl(['Time', 'Activity', 'Booked by', 'Status', ''], all.map(b => `<tr><td>${b.start}–${b.end}</td><td><b>${esc(b.title)}</b><br><span class="m">${esc(fname(b.fid))}</span></td><td>${esc(uname(b.uid))}</td><td>${stCell(b)}</td><td><button class="s" onclick="detail('${b.id}')">Details</button></td></tr>`))}
<p><b>Free hourly slots from now (${open}–${close}):</b> ${free.join(', ') || 'none'}</p></div>`;
}

function afView() {
  const e = S.edit === 'new' ? {name: '', icon: '', desc: '', cap: 20, open: '07:00', close: '21:00', available: true} : db.facilities.find(x => x.id === S.edit);
  return `<h1>Facility management</h1>
${calView()}
<h2 id="facilities-list" tabindex="-1">Facilities</h2><p class="muted" role="status">${db.facilities.filter(f => f.available).length} of ${db.facilities.length} facilities are currently available for booking${db.facilities.some(f => !f.available) ? '. Under maintenance: ' + db.facilities.filter(f => !f.available).map(f => esc(f.name)).join(', ') : ''}.</p>${tbl(['Facility', 'Capacity', 'Operating hours', 'Booking', ''], db.facilities.map(f => `<tr><td>${f.icon} ${esc(f.name)}</td><td>${f.cap}</td><td>${f.open}–${f.close}</td><td><span class="status ${f.available ? '' : 'maintenance'}">${f.available ? 'Available' : 'Maintenance'}</span></td><td><button class="s" onclick="S.edit='${f.id}';render()">Edit</button></td></tr>`))}
<p><button class="p" onclick="S.edit='new';render()">Add facility</button></p>
${e ? `<div class="card" id="facform"><h3>${S.edit === 'new' ? 'Add facility' : 'Edit facility'}</h3><form data-v="fac" novalidate onsubmit="facSave(event)"><div class="row"><div><label>Name</label><input name="name" required value="${esc(e.name)}"></div><div><label>Icon (emoji)</label><input name="icon" value="${esc(e.icon)}" maxlength="4"></div><div><label>Capacity</label><input name="cap" type="number" min="1" required value="${e.cap}"></div>
<div><label>Opens</label><input name="open" type="time" required value="${e.open}"></div><div><label>Closes</label><input name="close" type="time" required value="${e.close}"></div></div>
<label>Description</label><textarea name="desc" rows="2">${esc(e.desc)}</textarea><label>Operational status</label><select name="status"><option ${e.available ? 'selected' : ''}>Available</option><option ${e.available ? '' : 'selected'}>Maintenance</option></select>
<button class="p" data-submit>Save facility</button><span class="form-hint" aria-live="polite"></span> <button type="button" class="s" onclick="S.edit=null;render()">Close</button></form></div>` : ''}`;
}

function repRows() {
  const r = S.rep; return filt(db.bookings, r, b => b.date.startsWith(r.val)).sort((a, b) => a.date < b.date ? -1 : 1);
}
function csv() {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`, rows = repRows();
  const out = [['Date', 'Start', 'End', 'Duration (min)', 'Original End', 'Extensions', 'Facility', 'Category', 'Activity', 'User', 'Participants', 'Status', 'Reason', 'Cancellation Reason', 'Cancelled By', 'Cancelled At']
    .join(',')]
    .concat(rows.map(b => [b.date, b.start, b.end, bmins(b), b.origEnd || b.end, (b.extensions || []).length, fname(b.fid), b.cat, b.title, uname(b.uid), b.n, b.status, b.reason, b.cancelReason, b.cancelledBy ? uname(b.cancelledBy) : '', b.cancelledAt ? fmtDT(b.cancelledAt) : ''].map(q).join(',')));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + out.join('\n')], {type: 'text/csv'})); a.download = `bookings-${S.rep.val}.csv`; a.click();
}
function arView() {
  const r = S.rep, l = repRows(), type = {day: 'date', month: 'month', year: 'number'}[r.per];
  const counted = b => occupies(b) || b.status === 'Completed';
  return `<h1>Reports</h1><div class="filters">${sel('', [['day', 'Daily'], ['month', 'Monthly'], ['year', 'Yearly']], r.per, `S.rep.per=this.value;S.rep.val=today().slice(0,{day:10,month:7,year:4}[this.value]);render()`)}
<input type="${type}" value="${r.val}" ${type === 'number' ? 'min="2000" max="2100"' : ''} onchange="S.rep.val=this.value;render()" aria-label="Period">${sel('', fopts(1), r.fid, 'S.rep.fid=this.value;render()')}${sel('', copts, r.cat, 'S.rep.cat=this.value;render()')}${sel('', sopts, r.st, 'S.rep.st=this.value;render()')}</div>
<div class="grid">${stat(l.length, 'Bookings in report', '▤', 'st-blue')}${stat(l.filter(b => b.status === 'Approved').length, 'Approved', '✓', 'st-green')}${stat(l.filter(b => b.status === PEND).length, 'Pending approval', '◷', 'st-orange')}${stat(l.filter(b => b.status === 'Completed').length, 'Completed', '✓', 'st-blue')}${stat(l.filter(b => (b.extensions || []).length).length, 'Extended bookings', '⏰', 'st-orange')}${stat(l.filter(b => b.status === 'Cancelled').length, 'Cancelled', '✕', 'st-red')}${stat(fmtDur(l.filter(counted).reduce((a, b) => a + bmins(b), 0)), 'Booked time (active + completed)', '◔', 'st-blue')}</div>
<div class="card"><h2 style="margin-top:0">Facility utilization</h2>${bars(db.facilities.map(f => [f.name, l.filter(b => b.fid === f.id && counted(b)).length]))}</div><p><button class="p" onclick="csv()">Export CSV</button></p>${tbl(['Date', 'Time', 'Duration', 'Facility', 'Category', 'Activity', 'User', 'People', 'Status'], l.map(b => `<tr><td>${b.date}</td><td>${b.start}–${b.end}${(b.extensions || []).length ? `<br><span class="m ci-text-orange">extended from ${b.origEnd}</span>` : ''}</td><td>${fmtDur(bmins(b))}</td><td>${esc(fname(b.fid))}</td><td>${b.cat}</td><td>${esc(b.title)}</td><td>${esc(uname(b.uid))}</td><td>${b.n}</td><td>${badge(b.status)}${b.cancelReason ? `<br><span class="m">Reason: ${esc(b.cancelReason)}</span>` : ''}</td></tr>`))}`;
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
  if (!me) { $('#authPanel').innerHTML = authView(); const lf = document.querySelector('.login-card'); if (lf) validateForm(lf, false); return; }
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
  try { $('#view').innerHTML = R[key][2](); }
  catch (e) { console.error(e); $('#view').innerHTML = `<div class="card empty" role="alert">${GENERIC_ERR}<br><button class="p" onclick="render()">Try again</button></div>`; }
  if (key === 'book') bookChange($('#view form'));
  document.querySelectorAll('#view form[data-v]:not([data-v="book"])').forEach(f => validateForm(f, false));
  if (S.scrollTo) { const id = S.scrollTo; S.scrollTo = null; setTimeout(() => scrollSec(id), 80); }
  if (S.edit) { const e = $('#facform'); if (e) e.scrollIntoView({behavior: 'smooth', block: 'center'}); }
}

window.addEventListener('hashchange', () => { S.edit = null; $('#profile').classList.add('hidden'); render(); window.scrollTo(0, 0); });
document.addEventListener('click', e => { if (!e.target.closest('#profile,#topAvatar')) $('#profile').classList.add('hidden'); });

function tick() {
  const changed = process();
  if (!me) { const lf = document.querySelector('.login-card'); if (lf) validateForm(lf, false); return; }   /* also catches browser autofill */
  document.querySelectorAll('.cd').forEach(e => { e.textContent = cdText(+e.dataset.dl); });   /* live countdowns, also inside dialogs */
  guardDlg();
  expiryModal();
  const route = location.hash.replace('#/', '');
  if (me.role !== 'admin' && (route === 'book' || route === 'pf')) {      /* never redraw a form the user may be filling in */
    if (changed && route === 'book' && !document.activeElement.matches('input,textarea,select')) bookChange(document.querySelector('#view form[data-v="book"]'));
    return;
  }
  const blocked = S.edit || $('#dlg').open || document.activeElement.matches('input,textarea,select');
  if (blocked) { if (changed) S.stale = true; return; }
  let due = S.stale; S.stale = false;
  document.querySelectorAll('#view .cd').forEach(e => { if (+e.dataset.dl <= Date.now()) due = true; });
  if (changed || due) render();
}

/* Re-render other tabs of the same browser when data changes, and clean up dialogs when they close. */
window.addEventListener('storage', e => { if (e.key === KEY && me && !$('#dlg').open && !S.edit && !['book', 'pf'].includes(location.hash.replace('#/', '')) && !document.activeElement.matches('input,textarea,select')) render(); });
$('#dlg').addEventListener('close', () => {
  const d = $('#dlg'); if (d.open) return;             /* a new dialog was opened straight after close() */
  d.innerHTML = ''; S.endDlg = null; S.ext = null;
  if (S.stale) { S.stale = false; render(); }
});

render();
setInterval(tick, 1000);
