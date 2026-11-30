/* Dates and prayer-time pure logic. */
import { RE_TIME } from './constants.js';

export function pad(n) { return ('0' + n).slice(-2); }
export function ds(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
export function dayChanged(todayStr, now) { return ds(now || new Date()) !== todayStr; }
export function tomorrowOf(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12, 0, 0); return x; }
/* times: 5 "HH:MM" strings for today. tomorrowFajr: "HH:MM" or null.
   Returns {index, tomorrow, time, approx}. After the last prayer passes, the next prayer is tomorrow's Fajr. */
export function nextPrayer(now, times, tomorrowFajr) {
  var nw = pad(now.getHours()) + ':' + pad(now.getMinutes()), i;
  for (i = 0; i < 5; i++) if (RE_TIME.test(times[i]) && times[i] >= nw) return { index: i, tomorrow: false, time: times[i], approx: false };
  if (tomorrowFajr && RE_TIME.test(tomorrowFajr)) return { index: 0, tomorrow: true, time: tomorrowFajr, approx: false };
  return { index: 0, tomorrow: true, time: times[0], approx: true };
}
/* Aladhan returns "05:01 (EET)". Keep HH:MM only, or null if it is not a valid time. */
export function cleanTime(s) {
  if (typeof s !== 'string') return null;
  var m = /^\s*(\d{1,2}):(\d{2})/.exec(s);
  if (!m) return null;
  var t = pad(+m[1]) + ':' + m[2];
  return RE_TIME.test(t) ? t : null;
}
/* "HH:MM" plus minutes, wrapped within the day. Returns null on bad input. */
export function addMinutes(hhmm, mins) {
  if (!RE_TIME.test(hhmm || '') || typeof mins !== 'number' || !isFinite(mins)) return null;
  var p = hhmm.split(':'), t = (+p[0]) * 60 + (+p[1]) + Math.round(mins);
  t = ((t % 1440) + 1440) % 1440;
  return pad(Math.floor(t / 60)) + ':' + pad(t % 60);
}
