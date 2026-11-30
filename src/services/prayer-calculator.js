/* Local prayer-time calculation (adhan-js, Egyptian General Authority of Survey = Aladhan method 5).
   Works fully offline. Times are HH:MM wall-clock in Africa/Cairo (all supported cities are Egyptian),
   independent of the device timezone. */
import * as A from '../vendor/adhan.esm.js';
var TZ = 'Africa/Cairo';
var dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
var timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function hm(d) { return timeFmt.format(d); }
export function calcDay(lat, lon, date) {
  try {
    // Resolve the intended calendar day in Africa/Cairo, then hand adhan-js a Date whose
    // LOCAL components equal that day (adhan reads y/m/d via local getters), so results
    // do not depend on the device timezone.
    var p0 = dayFmt.formatToParts(date), y = 0, m = 0, d = 0, i;
    for (i = 0; i < p0.length; i++) {
      if (p0[i].type === 'year') y = +p0[i].value;
      else if (p0[i].type === 'month') m = +p0[i].value;
      else if (p0[i].type === 'day') d = +p0[i].value;
    }
    var day = new Date(y, m - 1, d, 12, 0, 0);
    var p = A.CalculationMethod.Egyptian();
    var t = new A.PrayerTimes(new A.Coordinates(lat, lon), day, p);
    var out = [t.fajr, t.dhuhr, t.asr, t.maghrib, t.isha].map(hm);
    return out.every(function (x) { return /^\d\d:\d\d$/.test(x); }) ? out : null;
  } catch (e) { return null; }
}
