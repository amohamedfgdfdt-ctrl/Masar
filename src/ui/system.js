/* PWA system UI: service worker registration, update notice (user-approved), install guidance, offline badge. */
import { $, bn } from '../store.js';
import { isNative } from '../services/native-notifications.js';
import { isOnline, onNetworkChange } from '../services/network.js';
import { setStatus } from '../features/prayers.js';

var deferred = null, waiting = null;
export function offlineBadge() {
  var b = $('net'); if (!b) return;
  b.classList.toggle('on', !isOnline());
  b.textContent = isOnline() ? '' : 'أوفلاين · كل ميزات التطبيق شغالة';
  setStatus();
}
function showUpdate(reg) {
  waiting = reg.waiting; var u = $('upd'); if (!u || !waiting) return;
  u.classList.add('on');
  $('updgo').onclick = function () { u.classList.remove('on'); waiting.postMessage({ type: 'SKIP_WAITING' }); };
  $('updlater').onclick = function () { u.classList.remove('on'); };
}
export function registerSW() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  var reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', function () { if (reloading || !waiting) return; reloading = true; location.reload(); });
  navigator.serviceWorker.register('./sw.js', { scope: './' }).then(function (reg) {
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg);
    reg.addEventListener('updatefound', function () {
      var w = reg.installing; if (!w) return;
      w.addEventListener('statechange', function () { if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(reg); });
    });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) reg.update().catch(function () {}); });
  }).catch(function () {});
}
function standalone() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
export function installUI() {
  var box = $('inst'); if (!box) return;
  if (standalone() || isNative()) { box.style.display = 'none'; return; } // native APK has its own notifications, no install prompt
  var ua = navigator.userAgent, ios = /iphone|ipad|ipod/i.test(ua), android = /android/i.test(ua);
  var btn = $('instbtn');
  if (android) {
    $('insttxt').textContent = 'تطبيق مَسَار لأندرويد — نزّله وثبّته على موبايلك.';
    btn.textContent = 'تنزيل التطبيق';
    btn.style.display = '';
    btn.onclick = function () { window.location.href = './masar-debug.apk'; };
    return;
  }
  var txt = ios ? 'على الآيفون: افتح الموقع في Safari، اضغط زر المشاركة، ثم "إضافة إلى الشاشة الرئيسية".'
    : 'على أندرويد (كروم): اضغط قائمة النقاط الثلاث، ثم "تثبيت التطبيق" أو "إضافة إلى الشاشة الرئيسية".';
  $('insttxt').textContent = txt;
  btn.style.display = 'none';
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; btn.style.display = ''; });
  btn.onclick = function () { if (!deferred) return; deferred.prompt(); deferred.userChoice.then(function () { deferred = null; btn.style.display = 'none'; }); };
  addEventListener('appinstalled', function () { box.style.display = 'none'; bn('تم تثبيت مَسَار'); });
}
export function initSystem() { onNetworkChange(offlineBadge); offlineBadge(); registerSW(); installUI(); }
