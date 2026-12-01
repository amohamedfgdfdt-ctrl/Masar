/* Native Android prayer notifications (Capacitor Local Notifications).
   Web/PWA behaviour is untouched: every entry point no-ops unless the app runs
   as a native Android app. Scheduling is done by Android itself (AlarmManager
   through the plugin); the app does NOT need to stay open, and the plugin's
   boot receiver restores scheduled notifications after a device restart.
   Android force-stop (from system settings) still blocks delivery until the
   app is opened again - that is an Android platform rule, not bypassed here. */
import { Capacitor } from '@capacitor/core';
import { S, sv, ld, bn } from '../store.js';
import { PNAMES, PKEYS, DAYS_AHEAD, buildSchedule, diffSchedule } from './notif-schedule.js';

var nativeOverride = null;
export function setNativeOverride(v) { nativeOverride = v; } // test seam only; production never calls this
export function isNative() {
  if (nativeOverride !== null) return nativeOverride;
  try { return !!(Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()); } catch (e) { return false; }
}
/* The Capacitor plugin proxy is thenable-shaped: resolving a promise with it makes the
   promise machinery call proxy.then(), which is a plugin-method wrapper that never settles.
   Always wrap it in a plain object so plugin calls reach real method promises instead. */
function LN() { return import('@capacitor/local-notifications').then(function (m) { return { p: m.LocalNotifications }; }); }

/* settings (stored keys survive app updates, like every other MASAR setting) */
export function npnOn() { return !!ld('npn', false); }                     // global toggle
export function npnPer() { var p = ld('npnp', {}), o = {}; PKEYS.forEach(function (k) { o[k] = p[k] !== false; }); return o; }
export function npnSound() { return ld('npsnd', 'default'); }              // 'default' | 'silent'
export function setNpn(on) { sv('npn', !!on); }
export function setNpnPer(k, v) { var p = ld('npnp', {}); p[k] = !!v; sv('npnp', p); }
export function setNpnSound(v) { sv('npsnd', (v === 'silent' || v === 'takbir') ? v : 'default'); }

/* 'prayers-takbir-alarm-v4' is versioned: channel sound attributes lock at creation, so the
   alarm-usage channel gets a fresh id instead of overwriting any earlier channel. */
var CH = { default: 'prayers-default', silent: 'prayers-silent', takbir: 'prayers-takbir-alarm-v4' };
function channelId() { var s = npnSound(); return s === 'takbir' ? CH.takbir : (s === 'silent' ? CH.silent : CH.default); }

var CH_DEFAULT = { id: CH.default, name: 'تنبيهات الصلاة', description: 'إشعارات مواقيت الصلاة بصوت التنبيه الافتراضي', importance: 5, visibility: 1, vibration: true };
var CH_SILENT = { id: CH.silent, name: 'تنبيهات الصلاة (صامت)', description: 'إشعارات مواقيت الصلاة باهتزاز فقط بدون صوت', importance: 3, visibility: 1, vibration: true, sound: null };
/* Takbir channel: plays the bundled res/raw/takbir clip through the notification stream
   (ringer volume; honors silent/DND unless the user exempts the app in system settings).
   Channel sound is fixed at creation, so it gets its own channel id. */
var CH_TAKBIR = { id: CH.takbir, name: 'تنبيهات الصلاة (تكبير)', description: 'إشعارات مواقيت الصلاة بصوت التكبير', importance: 5, visibility: 1, vibration: true, sound: 'takbir' };

export function ensureChannels() {
  if (!isNative()) return Promise.resolve(false);
  return LN().then(function (c) { var L = c.p;
    return L.createChannel(CH_DEFAULT).then(function () { return L.createChannel(CH_SILENT); }).then(function () { return L.createChannel(CH_TAKBIR); }).then(function () { return true; }).catch(function () { return true; });
  }).catch(function () { return false; });
}

export function permStatus() {
  if (!isNative()) return Promise.resolve({ display: 'unavailable', exact: 'unavailable' });
  return LN().then(function (c) { var L = c.p;
    return L.checkPermissions().then(function (p) {
      var exact = Promise.resolve({ exact_alarm: 'unavailable' });
      if (L.checkExactNotificationSetting) exact = L.checkExactNotificationSetting().catch(function () { return { exact_alarm: 'unavailable' }; });
      return exact.then(function (x) { return { display: p.display, exact: x.exact_alarm }; });
    });
  }).catch(function () { return { display: 'unavailable', exact: 'unavailable' }; });
}

export function requestPerms() {
  if (!isNative()) return Promise.resolve({ display: 'denied' });
  return LN().then(function (c) { var L = c.p;
    return L.requestPermissions().then(function (p) {
      if (p.display === 'granted' && L.checkExactNotificationSetting && L.changeExactNotificationSetting) {
        return L.checkExactNotificationSetting().then(function (x) {
          if (x.exact_alarm !== 'granted') return L.changeExactNotificationSetting().catch(function () {}).then(function () { return p; });
          return p;
        });
      }
      return p;
    });
  }).catch(function () { return { display: 'denied' }; });
}

/* Mirror settings into native SharedPreferences (through the MasarSettings plugin)
   so the native reschedule receiver can recompute date-correct times while the app
   is closed: boot, timezone/date change, and app update all re-arm the same set. */
function mirrorSettings(coordsFn) {
  try {
    var P = Capacitor.Plugins && Capacitor.Plugins.MasarSettings;
    if (!P || !P.sync || !coordsFn) return;
    var c = coordsFn();
    var per = npnPer(), o = { enabled: npnOn(), lat: c.lat, lon: c.lon, sound: npnSound() };
    var adj = ld('padj', {});
    PKEYS.forEach(function (k) { o['adj_' + k] = adj[k] || 0; o['en_' + k] = per[k]; });
    P.sync({ settings: o }).catch(function () {});
  } catch (e) {}
}

/* Core sync: recompute the wanted window and converge the native pending set.
   timesFor(date) -> ['HH:MM' x5] | null, coordsFn() -> {lat, lon} (features/prayers). */
export function syncSchedule(timesFor, coordsFn) {
  if (!isNative() || !npnOn()) return Promise.resolve({ ok: false, reason: 'off' });
  mirrorSettings(coordsFn);
  return LN().then(function (c) { var L = c.p;
    return ensureChannels().then(function () {
      return L.getPending().then(function (pend) {
        var wanted = buildSchedule({
          now: new Date(), days: DAYS_AHEAD, timesFor: timesFor,
          enabled: npnPer(), globalEnabled: true
        });
        var diff = diffSchedule((pend.notifications || []).map(function (n) { return n.id; }), wanted);
        var note = wanted.map(function (n) {
          return {
            id: n.id, title: n.title, body: n.body, channelId: channelId(),
            schedule: { at: n.at, allowWhileIdle: true }
          };
        });
        var done = Promise.resolve();
        if (diff.cancel.length) done = L.cancel({ notifications: diff.cancel.map(function (id) { return { id: id }; }) });
        return done.then(function () {
          if (!note.length) return { ok: true, scheduled: 0 };
          return L.schedule({ notifications: note }).then(function () { sv('nptz', curTz()); sv('npsync', Date.now()); return { ok: true, scheduled: note.length }; });
        });
      });
    });
  }).catch(function () { return { ok: false, reason: 'error' }; });
}

export function cancelAll(coordsFn) {
  if (!isNative()) return Promise.resolve();
  mirrorSettings(coordsFn); // persist enabled=false so the native receiver stays off too
  return LN().then(function (c) { var L = c.p;
    return L.getPending().then(function (pend) {
      var ours = (pend.notifications || []).filter(function (n) { return n.id >= 1 && n.id < 1000010; });
      if (ours.length) return L.cancel({ notifications: ours.map(function (n) { return { id: n.id }; }) });
    });
  }).catch(function () {});
}

/* One-shot self test: fires ~10s after the user taps "test". */
export function testNotification() {
  if (!isNative()) return Promise.resolve(false);
  return LN().then(function (c) { var L = c.p;
    return ensureChannels().then(function () {
      return L.schedule({ notifications: [{
        id: 999999, title: 'تجربة إشعارات مَسَار',
        body: 'لو شوفت الإشعار ده، تنبيهات الصلاة شغالة على جهازك',
        channelId: channelId(), schedule: { at: new Date(Date.now() + 10000), allowWhileIdle: true }
      }] }).then(function () { return true; });
    });
  }).catch(function () { return false; });
}

/* Reschedule triggers: app start, return to foreground, timezone change,
   midnight rollover, and (via callers) city/method/adjustment changes. */
function curTz() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } }
export function initNativeNotifications(timesFor, coordsFn) {
  if (!isNative()) return;
  var kick = function () {
    if (ld('nptz', curTz()) !== curTz()) sv('nptz', curTz()); // timezone changed while away
    syncSchedule(timesFor, coordsFn);
  };
  kick();
  document.addEventListener('visibilitychange', function () { if (!document.hidden) kick(); });
  addEventListener('pageshow', kick);
  if (S.hooks) { var prev = S.hooks.dayRoll; S.hooks.dayRoll = function () { if (prev) prev(); syncSchedule(timesFor, coordsFn); }; }
}
