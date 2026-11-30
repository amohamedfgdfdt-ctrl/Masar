/* Pure prayer-notification schedule logic (no Capacitor/DOM imports, unit-testable in Node).
   Builds deterministic notification entries from prayer times; the native wrapper
   (native-notifications.js) turns them into LocalNotifications.schedule calls. */
export var PNAMES = ['الفجر', 'الظهر', 'العصر', 'المغرب', 'العشاء'];
export var PKEYS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
export var DAYS_AHEAD = 30; // 30 days of exact one-shot alarms per prayer (150 max, under Android's 500-alarm cap). No repeating fallbacks: inaccurate times must never silently replace correct ones.

export function t12(t) { var p = t.split(':'), h = +p[0]; return ((h % 12) || 12) + ':' + p[1] + ' ' + (h < 12 ? 'ص' : 'م'); }

var TZ = 'Africa/Cairo';
var dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
var hmFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/* Cairo calendar date of an instant: the prayer day the app schedules against.
   Device-timezone independent, so ids and instants are stable when the user travels. */
export function cairoParts(date) {
  var p = dayFmt.formatToParts(date), o = {};
  for (var i = 0; i < p.length; i++) if (p[i].type !== 'literal') o[p[i].type] = +p[i].value;
  return o;
}
/* Serial day number of a Cairo calendar date (UTC midnight of that y/m/d). */
export function daySerial(y, m, d) { return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }
/* Serial of the Cairo calendar date containing `d`. */
export function dayEpoch(d) { var c = cairoParts(d); return daySerial(c.year, c.month, c.day); }
/* Deterministic notification id per (Cairo day, prayer): dedupe/reschedule safe, fits int32. */
export function notifId(d, i) { return (dayEpoch(d) % 100000) * 10 + i + 1; }
/* HH:mm wall-clock of an instant in Africa/Cairo (display string; alarms use the instant). */
export function hmCairo(date) { return hmFmt.format(date); }

/* Build the wanted schedule.
   opts: { now:Date, days:int, timesFor(date)->[Date instants x5]|null, enabled:{Fajr:true..}, globalEnabled:bool }
   timesFor receives a noon-UTC probe of the Cairo calendar day and must return the true
   absolute instants of that day's prayers. Alarms fire at the instant; only the displayed
   body time is Cairo wall-clock. Returns [{id, title, body, at:Date, prayer}] (past skipped). */
export function buildSchedule(opts) {
  var now = opts.now, out = [];
  if (!opts.globalEnabled) return out;
  var en = opts.enabled || {};
  var c0 = cairoParts(now), serial0 = daySerial(c0.year, c0.month, c0.day);
  for (var dOff = 0; dOff < (opts.days || DAYS_AHEAD); dOff++) {
    var serial = serial0 + dOff;
    var probe = new Date(serial * 86400000 + 12 * 3600000);
    var times = opts.timesFor(probe);
    if (!times) continue;
    for (var i = 0; i < 5; i++) {
      if (en[PKEYS[i]] === false) continue;
      var at = times[i];
      if (!(at instanceof Date) || isNaN(at.getTime()) || at.getTime() <= now.getTime()) continue;
      var ca = cairoParts(at);
      if (daySerial(ca.year, ca.month, ca.day) !== serial) continue; // instant must belong to this Cairo day
      out.push({
        id: (serial % 100000) * 10 + i + 1,
        title: 'حان الآن وقت صلاة ' + PNAMES[i],
        body: PNAMES[i] + ' ' + t12(hmCairo(at)) + ' · مَسَار',
        at: at,
        prayer: PKEYS[i]
      });
    }
  }
  return out;
}

/* Diff pending native ids against wanted entries: cancel stale, keep valid, add missing.
   Only ids in our deterministic range are managed; foreign ids are left alone. */
export function isOurId(id) { return id >= 1 && id < 1000010; }
export function diffSchedule(pendingIds, wanted) {
  var wantedIds = {}, i;
  for (i = 0; i < wanted.length; i++) wantedIds[wanted[i].id] = true;
  var cancel = pendingIds.filter(function (id) { return isOurId(id) && !wantedIds[id]; });
  return { cancel: cancel, add: wanted };
}
