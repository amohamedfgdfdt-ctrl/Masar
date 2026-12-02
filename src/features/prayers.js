/* Prayers: times (Aladhan API -> local adhan-js -> approximate), city, adjustments, countdown, notifications. */
import * as MC from '../core/index.js';
import { S, $, ld, sv, bn, pad } from '../store.js';
import { calcDay, calcDayInstants } from '../services/prayer-calculator.js';
import { fetchMonth } from '../services/prayer-api.js';
import { isOnline } from '../services/network.js';
import { isNative, npnOn, npnPer, npnSound, setNpn, setNpnPer, setNpnSound, permStatus, requestPerms, syncSchedule, cancelAll, testNotification, ensureChannels } from '../services/native-notifications.js';

export var PN = ['الفجر', 'الظهر', 'العصر', 'المغرب', 'العشاء'];
var PS = [[50, 13], [85, 39], [71, 80], [29, 80], [15, 39]];
var KEYS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
export function pd() { return S.PR[S.today] || (S.PR[S.today] = {}); }
export function t12(t) { var p = t.split(':'), h = +p[0]; return ((h % 12) || 12) + ':' + p[1] + ' ' + (h < 12 ? 'ص' : 'م'); }

/* ---- location ---- */
export function coords() {
  var c = MC.findCity(S.CITY);
  if (c) return { lat: c.lat, lon: c.lon, label: c.n, kind: 'city' };
  var hasGps = false;
  try { hasGps = S.ST.getItem('loc') !== null; } catch (e) {}
  if (hasGps) return { lat: S.LOC.lat, lon: S.LOC.lon, label: 'موقعك (GPS)', kind: 'gps' };
  return { lat: MC.DEFAULT_CITY.lat, lon: MC.DEFAULT_CITY.lon, label: MC.DEFAULT_CITY.n + ' (افتراضي)', kind: 'default' };
}
function adj(t, i) { var m = S.PADJ && S.PADJ[KEYS[i]]; return m ? (MC.addMinutes(t, m) || t) : t; }
function applyAdj(list) { return list.map(adj); }
function apiDay(date, c) {
  var k = date.getFullYear() + '-' + (date.getMonth() + 1), L = [S.CAL, S.CALN], i, x;
  for (i = 0; i < 2; i++) {
    x = L[i];
    if (x && x.k === k && x.lat === c.lat && x.lon === c.lon && x.d && x.d[date.getDate()] && x.d[date.getDate()].Dhuhr)
      { var d = x.d[date.getDate()]; var r = KEYS.map(function (n) { return MC.cleanTime(d[n]); }); if (r.every(Boolean)) return r; }
  }
  return null;
}
/* Fills S.TM and S.TMSRC for today. */
export function computeToday() {
  var c = coords(), now = new Date(), a = apiDay(now, c), l;
  if (a) { S.TM = applyAdj(a); S.TMSRC = 'api'; }
  else if ((l = calcDay(c.lat, c.lon, now))) { S.TM = applyAdj(l); S.TMSRC = 'local'; }
  else { S.TM = applyAdj(ld('ptm', S.TM)); S.TMSRC = 'approx'; }
  sv('ptm', S.TM);
}
/* Adjusted five prayer times for any date (used by native notification scheduling). */
export function dayTimes(date) {
  var c = coords(), a = apiDay(date, c), l = a || calcDay(c.lat, c.lon, date);
  return l ? applyAdj(l) : null;
}
/* Absolute instants (Date) of the five prayers for the Cairo calendar date of `date`,
   with user minute adjustments applied. Used by native scheduling so alarms fire at the
   true prayer epoch regardless of the device timezone. */
export function dayInstants(date) {
  var c = coords(), l = calcDayInstants(c.lat, c.lon, date);
  if (!l) return null;
  return l.map(function (t, i) { var m = S.PADJ && S.PADJ[KEYS[i]]; return m ? new Date(t.getTime() + m * 60000) : t; });
}
function resyncNative() { if (isNative() && npnOn()) syncSchedule(dayInstants, coords); }
function tomorrowFajr() {
  var c = coords(), t = MC.tomorrowOf(new Date()), a = apiDay(t, c), l = a || calcDay(c.lat, c.lon, t);
  return l ? adj(l[0], 0) : null;
}
export function getCal(force) {
  var c = coords(), d = new Date(), k = d.getFullYear() + '-' + (d.getMonth() + 1);
  if (S.CALN && S.CALN.k === k && S.CALN.lat === c.lat && S.CALN.lon === c.lon && (!S.CAL || S.CAL.k !== k) && Object.keys(S.CALN.d).length >= 28) { S.CAL = S.CALN; sv('cal', S.CAL); }
  var fresh = S.CAL && S.CAL.k === k && S.CAL.lat === c.lat && S.CAL.lon === c.lon;
  computeToday(); prUp();
  if ((fresh && !force) || !isOnline()) { setStatus(); return; }
  fetchMonth(d.getFullYear(), d.getMonth() + 1, c.lat, c.lon).then(function (m) {
    S.CAL = m; S.CALTS = new Date().toISOString(); sv('cal', S.CAL); sv('cal_ts', S.CALTS);
    computeToday(); prUp(); setStatus();
  }).catch(function () { computeToday(); prUp(); setStatus(); });
}
var nxLast = 0;
function getNextCal() {
  if (!isOnline() || Date.now() - nxLast < 600000) return; nxLast = Date.now();
  var c = coords(), t = MC.tomorrowOf(new Date());
  if (t.getMonth() === new Date().getMonth()) return;
  fetchMonth(t.getFullYear(), t.getMonth() + 1, c.lat, c.lon).then(function (m) { S.CALN = m; sv('cal_next', m); prUp(); }).catch(function () {});
}

/* ---- orbit ---- */
export function buildOrbit() {
  var o = $('orb');
  PN.forEach(function (n, i) { var b = document.createElement('button'); b.className = 'pb'; b.id = 'pb' + i; b.style.left = PS[i][0] + '%'; b.style.top = PS[i][1] + '%'; b.dataset.pr = i; b.style.setProperty('--k', i); b.innerHTML = n + '<span></span>'; o.appendChild(b); });
}
var SRC = { api: 'من Aladhan (طريقة الهيئة المصرية)', local: 'حساب محلي على الجهاز (الهيئة المصرية)', approx: 'تقريبي (آخر مواقيت محفوظة)' };
function ago(iso) {
  if (!iso) return 'لم يتم تحديث من الإنترنت بعد';
  var m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'آخر تحديث: الآن';
  if (m < 60) return 'آخر تحديث: من ' + m + ' دقيقة';
  if (m < 1440) return 'آخر تحديث: من ' + Math.round(m / 60) + ' ساعة';
  return 'آخر تحديث: من ' + Math.round(m / 1440) + ' يوم';
}
export function setStatus() {
  var e = $('psrc'); if (!e) return;
  var c = coords();
  e.textContent = c.label + ' · ' + SRC[S.TMSRC] + ' · ' + ago(S.CALTS) + (isOnline() ? '' : ' · أنت أوفلاين');
}
export function nowMin() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
function mins(t) { var q = t.split(':'); return (+q[0]) * 60 + (+q[1]); }
/* A prayer is "missed" only when its window passed (next prayer time arrived) and it was not logged. */
export function isMissed(i, m) { if (i > 3 || pd()[PN[i]]) return false; return m >= mins(S.TM[i + 1]); }
export function prUp() {
  var tf = tomorrowFajr(), nx = MC.nextPrayer(new Date(), S.TM, tf), ix = nx.tomorrow ? -1 : nx.index, m = nowMin();
  var apx = nx.tomorrow && (nx.approx || !tf);
  if (nx.tomorrow && !apiDay(MC.tomorrowOf(new Date()), coords())) getNextCal();
  PN.forEach(function (n, k) {
    var b = $('pb' + k);
    b.className = 'pb' + (pd()[n] ? ' on' : '') + (k === ix ? ' next' : '') + (isMissed(k, m) ? ' missed' : '');
    b.querySelector('span').textContent = t12(S.TM[k]);
  });
  var c = PN.filter(function (n) { return pd()[n]; }).length;
  $('cn').textContent = PN[nx.index]; $('ct').textContent = t12(nx.time);
  $('cc').textContent = nx.tomorrow ? (apx ? 'فجر بكرة (تقريبي)' : 'فجر بكرة') : 'الصلاة القادمة';
  S.NEXT = nx;
  $('pp').textContent = 'صلواتك اليوم ' + c + ' / 5' + (c === 5 ? ' ما شاء الله' : '');
  $('t-p').textContent = c + '/5 مكتملة';
  setStatus(); tickCountdown();
}
/* Live countdown: recomputed from the clock every second, never from a stored counter. */
export function tickCountdown() {
  var e = $('pcd'), nx = S.NEXT; if (!e || !nx) return;
  var now = new Date(), q = nx.time.split(':'), t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (nx.tomorrow ? 1 : 0), +q[0], +q[1], 0);
  var s = Math.max(0, Math.round((t - now) / 1000)), h = Math.floor(s / 3600), mi = Math.floor((s % 3600) / 60), sc = s % 60;
  e.textContent = 'باقي ' + (h ? h + ' س ' : '') + mi + ' د ' + pad(sc) + ' ث';
}
/* Next prayer summary for the dashboard (same clock maths as tickCountdown). */
export function nextInfo() {
  var nx = S.NEXT; if (!nx) return null;
  var now = new Date(), q = nx.time.split(':'), t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (nx.tomorrow ? 1 : 0), +q[0], +q[1], 0);
  var s = Math.max(0, Math.round((t - now) / 1000)), h = Math.floor(s / 3600), mi = Math.floor((s % 3600) / 60);
  return { name: PN[nx.index], time: t12(nx.time), tomorrow: !!nx.tomorrow, rem: 'باقي ' + (h ? h + ' س ' : '') + mi + ' د' };
}
/* ---- notifications (unchanged behaviour) ---- */
export function nOn() { var v = ld('nen', null); return 'Notification' in window && Notification.permission === 'granted' && (v === null || v); }
/* Prayer notifications are a native-app feature only: the web/PWA build hides the
   toggle entirely instead of offering browser notifications. */
export function nst() { if (!isNative()) { $('nb').style.display = 'none'; return; } var g = npnOn(); $('nb').textContent = g ? 'تنبيه الصلاة مفعّل · اضغط للإلغاء' : 'تفعيل تنبيه الصلاة'; $('nb').style.color = g ? 'var(--gold)' : ''; }
/* Decide what the main prayer-notification button does. Native app always uses the
   native Android path (the WebView has no browser Notification API); web keeps the browser flow. */
export function notifyAction(o) {
  if (o.native) return o.nativeOn ? 'native-disable' : 'native-enable';
  if (o.webOn) return 'web-disable';
  if (!o.webSupported) return 'unsupported';
  if (o.webDenied) return 'web-denied';
  return 'web-enable';
}
export function notifyBtn() {
  var a = notifyAction({
    native: isNative(), nativeOn: npnOn(), webOn: nOn(),
    webSupported: 'Notification' in window,
    webDenied: 'Notification' in window && Notification.permission === 'denied'
  });
  if (a === 'native-disable') { setNpn(false); cancelAll(coords); nst(); bn('تم إيقاف إشعارات الصلاة'); renderSettings(); return; }
  if (a === 'native-enable') {
    requestPerms().then(function (p) {
      if (p.display === 'granted') { setNpn(true); ensureChannels().then(function () { syncSchedule(dayInstants, coords); }); bn('تم تفعيل إشعارات الصلاة'); }
      else bn('الإذن مرفوض. فعّل الإشعارات من إعدادات النظام > التطبيقات > مَسَار');
      nst(); renderSettings();
    });
    return;
  }
  if (a === 'web-disable') { sv('nen', false); nst(); bn('تم إلغاء تنبيهات الصلاة'); return; }
  if (a === 'unsupported') { bn('هذا المتصفح لا يدعم الإشعارات'); return; }
  if (a === 'web-denied') { bn('الإشعارات محظورة. اضغط على أيقونة القفل بجانب الرابط، ثم الإشعارات، ثم السماح'); return; }
  Notification.requestPermission().then(function () { if (Notification.permission === 'granted') { sv('nen', true); bn('تم تفعيل تنبيهات الصلاة'); } nst(); });
}
export function notify(t, b) { bn(t); try { if (!('Notification' in window) || Notification.permission !== 'granted') return; if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) { navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.showNotification(t, { body: b, tag: 'prayer' }); else try { new Notification(t, { body: b }); } catch (e) {} }); } else new Notification(t, { body: b }); } catch (e) {} }
export function chk() {
  var m = nowMin(), n = S.NT[S.today] || (S.NT[S.today] = {});
  PN.forEach(function (p, i) { var pm = mins(S.TM[i]); if (m >= pm && m - pm <= 5 && !n[i]) { n[i] = 1; sv('nt', S.NT); if (nOn()) notify('حان الآن وقت صلاة ' + p, t12(S.TM[i])); } });
  prUp();
}
/* ---- location + adjustments actions ---- */
export function setCity(id) { S.CITY = id || ''; sv('city', S.CITY); getCal(true); renderSettings(); resyncNative(); }
export function setAdj(key, v) {
  v = Math.max(-60, Math.min(60, Math.round(+v) || 0));
  if (v) S.PADJ[key] = v; else delete S.PADJ[key];
  sv('padj', S.PADJ); computeToday(); prUp(); renderSettings(); resyncNative();
}
export function askLoc() {
  if (!navigator.geolocation) { bn('المتصفح لا يدعم تحديد الموقع'); return; }
  bn('جاري طلب إذن الموقع...');
  navigator.geolocation.getCurrentPosition(function (p) {
    S.LOC = { lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4) }; sv('loc', S.LOC);
    S.CITY = ''; sv('city', ''); getCal(true); renderSettings(); bn('تم ضبط المواقيت على موقعك');
  }, function (e) { bn(e.code === 1 ? 'الموقع محظور على المتصفح. اضغط على أيقونة القفل بجانب الرابط، ثم إذن الموقع، ثم السماح، وبعدها اضغط موقعي تاني' : e.code === 3 ? 'استغرق تحديد الموقع وقتاً طويلاً، حاول مرة أخرى' : 'تعذّر تحديد موقعك الآن'); }, { enableHighAccuracy: false, timeout: 20000, maximumAge: 0 });
}
export function renderSettings() {
  var box = $('pset'); if (!box) return;
  var c = coords(), hasGps = c.kind === 'gps';
  var opts = (hasGps ? '<option value="">موقعي (GPS)</option>' : (S.CITY ? '' : '<option value="">' + MC.DEFAULT_CITY.n + ' (افتراضي)</option>')) +
    MC.CITIES.map(function (x) { return '<option value="' + x.id + '"' + (S.CITY === x.id ? ' selected' : '') + '>' + x.n + '</option>'; }).join('');
  var rows = PN.map(function (n, i) {
    var v = S.PADJ[KEYS[i]] || 0;
    return '<div class="padj"><span>' + n + '</span><button class="add" data-padj="' + KEYS[i] + ':-1" aria-label="تقليل دقيقة ' + n + '">−</button><b>' + (v > 0 ? '+' : '') + v + ' د</b><button class="add" data-padj="' + KEYS[i] + ':1" aria-label="زيادة دقيقة ' + n + '">+</button></div>';
  }).join('');
  box.innerHTML = '<label class="plb">المدينة</label><select id="pcity" class="pin">' + opts + '</select>' +
    '<button class="add" id="pgps" style="margin-top:8px">استخدم موقعي (GPS) - اختياري</button>' +
    '<p class="pnote">لو ضغطت على موقعي، إحداثيات جهازك بتتبعت لخدمة Aladhan عشان تجيب المواقيت. لو اخترت مدينة، إحداثيات المدينة هي اللي بتتبعت. لو أوفلاين أو الخدمة بطيئة، المواقيت بتتحسب على جهازك.</p>' +
    '<label class="plb">تعديل المواقيت بالدقائق</label>' + rows;
  $('pcity').onchange = function () { setCity(this.value); };
  $('pgps').onclick = askLoc;
  if (isNative()) renderNativeNotif(box);
}
/* ---- native Android notification settings (APK only; hidden on web/PWA) ---- */
function renderNativeNotif(box) {
  var per = npnPer(), g = npnOn();
  var prows = PN.map(function (n, i) {
    var k = KEYS[i], on = per[k];
    return '<div class="padj"><span>' + n + '</span><button class="add tgl' + (on ? ' on-gold' : '') + '" data-np="' + k + '">' + (on ? 'مفعّل' : 'مطفي') + '</button></div>';
  }).join('');
  var snd = npnSound();
  box.innerHTML += '<label class="plb" style="margin-top:14px">إشعارات الصلاة (أندرويد)</label>' +
    '<div class="padj"><span>تفعيل الإشعارات</span><button class="add tgl' + (g ? ' on-gold' : '') + '" id="npn-g">' + (g ? 'مفعّل' : 'مطفي') + '</button></div>' +
    prows +
    '<label class="plb">صوت التنبيه</label><select id="npn-snd" class="pin">' +
    '<option value="default"' + (snd === 'default' ? ' selected' : '') + '>صوت النظام الافتراضي</option>' +
    '<option value="takbir"' + (snd === 'takbir' ? ' selected' : '') + '>تكبير</option>' +
    '<option value="silent"' + (snd === 'silent' ? ' selected' : '') + '>صامت مع اهتزاز</option></select>' +
    '<button class="add" id="npn-test" style="margin-top:8px">تجربة إشعار بعد 10 ثواني</button>' +
    '<p class="pnote" id="npn-status"></p>' +
    '<p class="pnote">الإشعارات بتتجدول من نظام أندرويد نفسه، فبتوصل حتى لو التطبيق مقفول أو الشاشة مقفولة، وبترجع تتجدول بعد إعادة تشغيل الموبايل. لو قفلت التطبيق إجباري من إعدادات النظام، الإشعارات بتقف لحد ما تفتحه تاني. لو موبايلك بيقيّد التطبيقات في الخلفية (بطارية)، فعّل "بدون قيود" لمَسَار من إعدادات البطارية.</p>';
  var st = $('npn-status');
  permStatus().then(function (p) {
    if (!st) return;
    var t = p.display === 'granted' ? 'إذن الإشعارات: مسموح' : p.display === 'denied' ? 'إذن الإشعارات: مرفوض — فعّله من إعدادات النظام > التطبيقات > مَسَار > الإشعارات' : 'إذن الإشعارات: لم يُطلب بعد';
    t += ' · التنبيه الدقيق: ' + (p.exact === 'granted' ? 'مسموح' : p.exact === 'denied' ? 'غير مسموح (ممكن يتأخر دقائق)' : 'غير متاح');
    st.textContent = t;
  });
  $('npn-g').onclick = function () {
    if (npnOn()) { setNpn(false); cancelAll(coords); bn('تم إيقاف إشعارات الصلاة'); renderSettings(); return; }
    requestPerms().then(function (p) {
      if (p.display === 'granted') { setNpn(true); ensureChannels().then(function () { syncSchedule(dayInstants, coords); }); bn('تم تفعيل إشعارات الصلاة'); }
      else bn('الإذن مرفوض. فعّل الإشعارات من إعدادات النظام > التطبيقات > مَسَار');
      renderSettings();
    });
  };
  $('npn-snd').onchange = function () { setNpnSound(this.value); ensureChannels().then(function () { resyncNative(); }); bn('تم تغيير صوت التنبيه'); };
  $('npn-test').onclick = function () {
    if (!npnOn()) { bn('فعّل إشعارات الصلاة الأول'); return; }
    testNotification().then(function (ok) { bn(ok ? 'هيوصلك إشعار تجربة بعد 10 ثواني' : 'تعذّر جدولة إشعار التجربة'); });
  };
  box.addEventListener('click', function (e) {
    var b = e.target.closest('[data-np]'); if (!b) return;
    var k = b.dataset.np, on = !npnPer()[k];
    setNpnPer(k, on); resyncNative(); renderSettings();
  });
}
export function initPrayers() {
  buildOrbit(); computeToday(); renderSettings();
  $('nb').onclick = notifyBtn;
  $('loc').onclick = function () { var d = $('pset-wrap'); d.open = !d.open; };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-padj]'); if (!b) return;
    var p = b.dataset.padj.split(':'); setAdj(p[0], (S.PADJ[p[0]] || 0) + (+p[1]));
  });
}
