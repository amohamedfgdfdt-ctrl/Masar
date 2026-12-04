/* Update interface (Phase 5B): dashboard card, update sheet, startup check. Native Android only. */
import { S, $, esc } from '../store.js';
import * as UP from '../core/update.js';
import * as U from '../services/updater.js';
import { showSheet, closeSheet } from '../ui/sheets.js';

var TITLE = 'تحديث مَسَار';
var MSG = {
  offline: 'مفيش اتصال بالإنترنت. اتأكد من الشبكة وجرّب تاني.',
  server: 'تعذّر الوصول لخادم التحديثات دلوقتي. جرّب بعد شوية.',
  manifest: 'بيانات التحديث غير صالحة. جرّب بعدين.',
  download: 'التحميل اتقطع. جرّب تاني.',
  checksum: 'الملف اللي اتحمّل مش مطابق للمتوقع واتمسح. جرّب تاني.',
  storage: 'مفيش مساحة كفاية على الجهاز. فضّي مساحة وجرّب تاني.',
  incompatible: 'التحديث ده مش متوافق مع التطبيق المثبّت (اسم الحزمة أو التوقيع)، فمش هيتثبّت. بياناتك ما اتمسّتش.',
  permission: 'لازم تسمح لمَسَار بتثبيت التطبيقات من إعدادات الجهاز.',
  cancelled: 'اتلغى التحميل.',
  install: 'تعذّر فتح شاشة التثبيت. جرّب تاني.',
  unknown: 'حصل خطأ غير متوقع. جرّب تاني.'
};
function mb(n) { return UP.formatSize(n); }
function verLine(v) { return esc(v.versionName) + ' (' + v.versionCode + ')'; }
function notes(m) { return m.notes.length ? '<div class="fl">الجديد</div><ul class="upn">' + m.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>' : ''; }

function body() {
  var st = U.getState(), d = st.decision, inst = st.installed, ph = st.phase;
  if (ph === 'checking') return '<p class="rs-n" style="margin-top:0">جاري البحث عن تحديث...</p>';
  if (st.error && ph !== 'error' && ph !== 'permission' && !(d && d.update)) return '<p class="rs-n upe" style="margin-top:0">' + MSG[st.error] + '</p><button class="btn" data-updcheck style="width:100%">إعادة المحاولة</button>';
  if (!d || !d.update) return '<p class="rs-n" style="margin-top:0">أنت على آخر إصدار' + (inst ? ' (' + verLine(inst) + ')' : '') + '.</p>';
  var m = d.update, mand = d.status === 'mandatory';
  var head = '<div class="rs"><div><span>المثبّت</span><b>' + (inst ? verLine(inst) : '-') + '</b></div><div><span>الجديد</span><b>' + verLine(m) + '</b></div>' +
    (m.apk && m.apk.size ? '<div><span>الحجم</span><b dir="ltr">' + mb(m.apk.size) + '</b></div>' : '') + (m.releaseDate ? '<div><span>التاريخ</span><b>' + esc(m.releaseDate) + '</b></div>' : '') + '</div>';
  if (ph === 'downloading') {
    var p = st.progress, pct = p.total ? Math.min(100, Math.round(p.received / p.total * 100)) : 0;
    return head + '<div class="fl">جاري التحميل</div><div class="sbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div>' +
      '<p class="rs-n upp">' + (p.total ? pct + '% · ' + mb(p.received) + ' من ' + mb(p.total) : mb(p.received) || '...') + '</p><button class="add" data-updcancel style="width:100%">إلغاء</button>';
  }
  if (ph === 'verifying') return head + '<p class="rs-n">اتحمّل وبنتأكد من الملف...</p>';
  if (ph === 'installing') return head + '<p class="rs-n">فتحنا شاشة التثبيت بتاعة أندرويد. اضغط «تثبيت» هناك. بياناتك هتفضل زي ما هي.</p><button class="add" data-updclose style="width:100%">تمام</button>';
  if (ph === 'permission') return head + '<p class="rs-n upe">' + MSG.permission + '</p><p class="rs-n">هتتفتح صفحة الإعدادات: فعّل «السماح من هذا المصدر» لمَسَار، وارجع للتطبيق وكمّل.</p>' +
    '<div class="row"><button class="btn" data-updsettings style="flex:1">فتح الإعدادات</button><button class="add" data-updretry style="flex:1">كمّل التثبيت</button></div>';
  if (ph === 'error') return head + '<p class="rs-n upe">' + MSG[st.error || 'unknown'] + '</p><div class="row"><button class="btn" data-updgo style="flex:1">إعادة المحاولة</button>' + '<button class="add" data-updclose style="flex:1">إغلاق</button></div>';
  return head + notes(m) + (mand ? '<p class="rs-n upe">التحديث ده لازم عشان التطبيق يكمّل شغل مضبوط.</p>' : '') +
    '<div class="row"><button class="btn" data-updgo style="flex:1">تحميل وتثبيت</button>' + (mand ? '' : '<button class="add" data-updlater style="flex:1">لاحقًا</button>') + '</div>';
}
var open = false;
function sheetOn() { return !!($('sh') && $('sh').classList.contains('on') && $('sht') && $('sht').textContent === TITLE); }
function paint() { if (sheetOn()) $('shb').innerHTML = body(); }
export function openUpdate() { open = true; showSheet(TITLE, body()); }
U.subscribe(function () { if (sheetOn()) paint(); else if (S.hooks && S.hooks.render) S.hooks.render(); });

export function updCard() {
  if (!U.available() || !U.shouldPrompt()) return '';
  var m = U.getState().decision.update;
  return '<button class="dupd" data-updopen><span><small>تحديث جديد متاح</small><b>مَسَار ' + esc(m.versionName) + '</b></span><em>' + (U.getState().decision.status === 'mandatory' ? 'مطلوب' : 'عرض') + '</em></button>';
}
export function settingsRow() {
  if (!U.available()) return '';
  var st = U.getState(), v = st.installed;
  return '<div class="fl">التحديثات</div><div class="row"><span class="rs-n" style="flex:1;margin:0" id="upv">' + (v ? 'الإصدار المثبّت: ' + esc(v.versionName) + ' (' + v.versionCode + ')' : '') + '</span><button class="add" data-updcheck>فحص التحديث</button></div>';
}
export function fillSettingsVersion() { if (!U.available()) return; U.installedInfo().then(function (v) { var e = $('upv'); if (e && v) e.textContent = 'الإصدار المثبّت: ' + v.versionName + ' (' + v.versionCode + ')'; }).catch(function () {}); }

document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-updopen],[data-updcheck],[data-updgo],[data-updlater],[data-updcancel],[data-updclose],[data-updsettings],[data-updretry]'); if (!t) return;
  var d = t.dataset;
  if (d.updopen !== undefined) { openUpdate(); return; }
  if (d.updcheck !== undefined) { openUpdate(); U.check({ manual: true }); return; }
  if (d.updgo !== undefined) { U.startUpdate(); return; }
  if (d.updlater !== undefined) { U.snooze(); open = false; closeSheet(); if (S.hooks.render) S.hooks.render(); return; }
  if (d.updcancel !== undefined) { U.cancelUpdate(); return; }
  if (d.updclose !== undefined) { open = false; closeSheet(); return; }
  if (d.updsettings !== undefined) { U.openInstallSettings(); return; }
  if (d.updretry !== undefined) { U.retryInstall(); }
});
document.addEventListener('click', function (e) { if (e.target.id === 'shx') open = false; });

/* Startup: check quietly after the app is up (never delays launch). Mandatory updates open the sheet; optional ones show the card. */
export function initUpdates() {
  if (!U.available()) return;
  setTimeout(function () {
    U.check({ manual: false }).then(function (d) {
      if (d && d.status === 'mandatory') openUpdate();
      else if (S.hooks && S.hooks.render) S.hooks.render();
    });
  }, 4000);
  document.addEventListener('visibilitychange', function () { if (document.hidden) return; U.backFromInstaller(); if (U.getState().phase === 'idle') U.check({ manual: false }); });
}
