// Formatting helpers. All dates are displayed in Asia/Karachi regardless of
// the viewer's machine, per the brief: DD/MM/YYYY, 12-hour AM/PM, PKR.

const KHI_TZ = 'Asia/Karachi';

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d)) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: KHI_TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d)) return '—';
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: KHI_TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: KHI_TZ,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(d);
  return `${date}, ${time}`;
}

export function formatMoney(value) {
  const n = Number(value) || 0;
  return 'Rs ' + n.toLocaleString('en-PK', { maximumFractionDigits: 0 });
}

// YYYY-MM for the current month, in Karachi local time (not UTC — matters
// near midnight for users near the date line from UTC's perspective).
export function currentMonthKarachi() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: KHI_TZ,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());
  const year = parts.find((p) => p.type === 'year').value;
  const month = parts.find((p) => p.type === 'month').value;
  return `${year}-${month}`;
}

// Returns [startIsoInclusive, endIsoExclusive) for a 'YYYY-MM' month,
// anchored at Asia/Karachi midnight (+05:00, no DST).
export function monthRangeKarachi(yyyyMm) {
  const [y, m] = yyyyMm.split('-').map(Number);
  const start = new Date(`${yyyyMm}-01T00:00:00+05:00`);
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;
  const end = new Date(`${nextYear}-${String(nextMonth).padStart(2, '0')}-01T00:00:00+05:00`);
  return [start.toISOString(), end.toISOString()];
}

export const PAYMENT_METHOD_LABELS = {
  cash: 'Cash',
  card: 'Card',
  bank_transfer: 'Bank Transfer',
};

export const APPOINTMENT_STATUS_LABELS = {
  scheduled: 'Scheduled',
  in_progress: 'In Progress',
  fulfilled: 'Fulfilled',
  cancelled: 'Cancelled',
};

export const EXPENSE_CATEGORY_LABELS = {
  general: 'General',
  salary: 'Salary',
  utility: 'Utility Bills',
  miscellaneous: 'Miscellaneous',
  doctors_share: "Doctor's Share",
  lab: 'Lab',
  material: 'Material',
  card_fee: 'Card Fee', // auto-derived from card payments, never stored (see billing.js)
};

// Normalizes a Pakistani phone number into the digits-only international
// form wa.me needs (e.g. "0333 2268732" -> "923332268732"). Returns null
// when there's nothing usable to build a link from.
export function toWhatsAppNumber(phone) {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('92')) return digits;
  if (digits.startsWith('0')) return '92' + digits.slice(1);
  if (digits.length === 10) return '92' + digits; // local number missing its leading 0
  return digits;
}

// 'YYYY-MM-DD' for "today" in Asia/Karachi, regardless of the viewer's machine.
export function todayKarachi() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: KHI_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

// 'YYYY-MM-DD' of any timestamp, as the calendar day it falls on in Asia/Karachi.
export function ymdKarachi(isoValue) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: KHI_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(isoValue));
}

// 'YYYY-MM-DD' for the first day of the current month, in Asia/Karachi.
export function startOfMonthKarachi() {
  return `${currentMonthKarachi()}-01`;
}

// Last n calendar months including the current one, oldest first, as
// [{ yyyyMm: '2026-08', label: 'Aug 2026' }, ...], anchored on Asia/Karachi.
export function lastNMonthsKarachi(n) {
  const [yStr, mStr] = currentMonthKarachi().split('-');
  let y = Number(yStr);
  let m = Number(mStr);
  const months = [];
  for (let i = n - 1; i >= 0; i--) {
    let my = y, mm = m - i;
    while (mm <= 0) { mm += 12; my -= 1; }
    const yyyyMm = `${my}-${String(mm).padStart(2, '0')}`;
    const label = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(new Date(`${yyyyMm}-01T12:00:00Z`));
    months.push({ yyyyMm, label });
  }
  return months;
}

// '9:05 AM' in Asia/Karachi.
export function formatTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(d)) return '—';
  return new Intl.DateTimeFormat('en-US', { timeZone: KHI_TZ, hour: 'numeric', minute: '2-digit', hour12: true }).format(d);
}

// '<1 min', '23 min', '1 h 05 min' from a millisecond span.
export function formatDuration(ms) {
  const mins = Math.max(0, Math.floor(ms / 60000));
  if (mins < 1) return '<1 min';
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  return `${h} h ${String(mins % 60).padStart(2, '0')} min`;
}

// [startIsoInclusive, endIsoExclusive) for a 'YYYY-MM-DD' day, anchored at
// Asia/Karachi midnight (+05:00, no DST).
export function karachiDayRange(yyyyMmDd) {
  const start = new Date(`${yyyyMmDd}T00:00:00+05:00`);
  return [start.toISOString(), new Date(start.getTime() + 86400000).toISOString()];
}
