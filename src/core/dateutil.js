/* Calendar-date arithmetic on 'YYYY-MM-DD' strings. Uses UTC day numbers only, so DST and the device timezone
   never shift a date. "Today" is always passed in by the caller (the local date string). */
export var RE_D = /^\d{4}-\d{2}-\d{2}$/;
function p2(n) { return ('0' + n).slice(-2); }
export function isDate(s) {
  if (typeof s !== 'string' || !RE_D.test(s)) return false;
  var y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10);
  return m >= 1 && m <= 12 && d >= 1 && d <= dim(y, m);
}
export function dim(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
export function toNum(s) { return Math.round(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86400000); }
export function fromNum(n) { var d = new Date(n * 86400000); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()); }
export function addDays(s, n) { return fromNum(toNum(s) + n); }
export function diffDays(a, b) { return toNum(a) - toNum(b); }
export function weekday(s) { return ((toNum(s) % 7) + 11) % 7; } /* 0=Sunday ... 6=Saturday (1970-01-01 was a Thursday) */
/* Egypt week: Saturday first. */
export function weekStart(s) { return addDays(s, -((weekday(s) + 1) % 7)); }
export function addMonths(s, n, dom) {
  var y = +s.slice(0, 4), m = +s.slice(5, 7) - 1 + n, d = dom || +s.slice(8, 10);
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  return y + '-' + p2(m + 1) + '-' + p2(Math.min(d, dim(y, m + 1)));
}
export function monthStart(s) { return s.slice(0, 8) + '01'; }
export function monthKey(s) { return s.slice(0, 7); }
export function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
