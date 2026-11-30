/* Local prayer-time calculation (adhan-js, Egyptian General Authority of Survey = Aladhan method 5).
   Works fully offline. Times are HH:MM wall-clock in Africa/Cairo (all supported cities are Egyptian),
   independent of the device timezone. */
import * as A from '../vendor/adhan.esm.js';
var TZ = 'Africa/Cairo';
var dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
var timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function hm(d) { return timeFmt.format(d); }
/* Absolute prayer instants (Date objects) for the Africa/Cairo calendar date of `date`.
   The computation resolves the day in Cairo first, so the result does not depend on the
   device timezone: the same Cairo prayer always yields the same instant. */
export function calcDayInstants(lat, lon, date) {
  try {
    var p0 = dayFmt.formatToParts(date), y = 0, m = 0, d = 0, i;
    for (i = 0; i < p0.length; i++) {
      if (p0[i].type === 'year') y = +p0[i].value;
      else if (p0[i].type === 'month') m = +p0[i].value;
      else if (p0[i].type === 'day') d = +p0[i].value;
    }
    // adhan-js reads y/m/d via local getters: hand it a local-noon Date of the Cairo day.
    var day = new Date(y, m - 1, d, 12, 0, 0);
    var p = A.CalculationMethod.Egyptian();
    var t = new A.PrayerTimes(new A.Coordinates(lat, lon), day, p);
    var out = [t.fajr, t.dhuhr, t.asr, t.maghrib, t.isha];
    return out.every(function (x) { return x instanceof Date && !isNaN(x.getTime()); }) ? out : null;
  } catch (e) { return null; }
}
export function calcDay(lat, lon, date) {
  var r = calcDayInstants(lat, lon, date);
  if (!r) return null;
  var out = r.map(hm);
  return out.every(function (x) { return /^\d\d:\d\d$/.test(x); }) ? out : null;
}
