/* Settings sheet: only options that control real behaviour. Stored on this device (dv_prefs). */
import { S, $, sv, bn } from '../store.js';
import * as MC from '../core/index.js';
import { showSheet } from '../ui/sheets.js';
import { chips, chipVal, onChip, field } from '../ui/forms.js';
import { isNative } from '../services/native-notifications.js';
import { settingsRow, fillSettingsVersion } from './update-ui.js';

var SEC_LABELS = { prayer: 'الصلاة القادمة', actions: 'أزرار الإضافة السريعة', habits: 'عادات اليوم', goals: 'الأهداف النشطة' };
export function applyPrefs() {
  var os = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
  document.documentElement.classList.toggle('rm', MC.PF.reducedMotion(S.PF, os));
}
export function openSettings() {
  var on = MC.PF.SECTIONS.filter(function (k) { return S.PF.sections[k]; });
  showSheet('الإعدادات',
    '<div class="fl">الحركة</div>' + chips('motion', [['auto', 'زي إعدادات الجهاز'], ['reduce', 'تقليل الحركة']], S.PF.motion) +
    '<div class="fl">أقسام الصفحة الرئيسية</div>' + chips('sections', MC.PF.SECTIONS.map(function (k) { return [k, SEC_LABELS[k]]; }), on, true) +
    '<div class="fl">حذف المهام</div>' + chips('cdel', [['1', 'اطلب تأكيد'], ['0', 'احذف مع تراجع']], S.PF.confirmDelete ? '1' : '0') +
    '<div class="fl">إشعارات الصلاة</div><p class="rs-n" style="margin:0">' + (isNative() ? 'من زر تفعيل تنبيه الصلاة في صفحة الصلوات.' : 'إشعارات الصلاة شغّالة في تطبيق أندرويد فقط. نسخة الويب ما بتبعتش إشعارات.') + '</p>' +
    settingsRow() +
    '<p class="rs-n">الإعدادات دي محفوظة على الجهاز ده بس وما بتدخلش في النسخ الاحتياطي.</p>');
  fillSettingsVersion();
  var sh = $('shb');
  onChip(function (e) {
    var n = e.target.dataset.chips; if (!n) return;
    var p = MC.PF.sanitize(S.PF);
    p.motion = chipVal(sh, 'motion') || 'auto';
    var secs = chipVal(sh, 'sections') || []; MC.PF.SECTIONS.forEach(function (k) { p.sections[k] = secs.indexOf(k) !== -1; });
    p.confirmDelete = String(chipVal(sh, 'cdel')) !== '0';
    S.PF = p; sv('prefs', p); applyPrefs(); S.hooks.render();
    if (n === 'motion') bn('اتحفظ. الحركة الكاملة بتتطبق بعد إعادة فتح التطبيق.');
  });
}
document.addEventListener('click', function (e) { if (e.target.closest('[data-setopen]')) openSettings(); });
