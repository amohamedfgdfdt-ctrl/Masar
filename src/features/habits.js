/* Habits page: list, today toggle, details with history and statistics, create/edit/pause/delete. */
import { S, $, svv, bn, esc, ea, I } from '../store.js';
import * as MC from '../core/index.js';
import { showSheet, closeSheet } from '../ui/sheets.js';
import { chips, chipVal, field, confirmSheet, onChip } from '../ui/forms.js';
import { TR } from '../core/index.js';

var HB = MC.HB, DU = MC.DU;
var DAYS = [[6, 'سبت'], [0, 'أحد'], [1, 'اثنين'], [2, 'ثلاثاء'], [3, 'أربعاء'], [4, 'خميس'], [5, 'جمعة']];
var DAYN = { 0: 'الأحد', 1: 'الاثنين', 2: 'الثلاثاء', 3: 'الأربعاء', 4: 'الخميس', 5: 'الجمعة', 6: 'السبت' };
var ICON_OPTS = HB.HABIT_ICONS.map(function (k) { return [k, { pin: 'عام', book: 'قراءة', gym: 'رياضة', coffee: 'راحة', mosque: 'عبادة', target: 'هدف', pen: 'كتابة', bolt: 'طاقة' }[k]]; });
export function freqLabel(h) {
  if (h.fr.t === 'daily') return 'يوميًا';
  if (h.fr.t === 'weekly') return h.fr.n + ' مرات في الأسبوع';
  return h.fr.days.slice().sort(function (a, b) { return ((a + 1) % 7) - ((b + 1) % 7); }).map(function (d) { return DAYN[d]; }).join('، ');
}
function save() { return svv('habits', S.HB) && svv('hlog', S.HL); }
export function habitSummary() { return HB.daySummary(S.HB, S.HL, S.today); }
var STATUS_TXT = { done: 'تم النهارده', pending: 'لسه النهارده', notScheduled: 'مش مجدولة النهارده', paused: 'موقوفة' };
/* last 7 days at a glance: filled = done, ring = scheduled and missed, faint = not scheduled */
export function weekDots(h) {
  var i, o = '';
  for (i = 6; i >= 0; i--) {
    var d = DU.addDays(S.today, -i), done = HB.isDone(S.HL, h.id, d), sch = HB.isScheduled(h, d);
    o += '<i class="wdt ' + (done ? 'on' : (sch && d < S.today && h.fr.t !== 'weekly' ? 'miss' : (sch ? 'due' : 'off'))) + '"></i>';
  }
  return '<span class="wk7" aria-hidden="true">' + o + '</span>';
}
export function renderHabits() {
  var L = $('hb-list'); if (!L) return;
  var sm = habitSummary(), act = S.HB.filter(function (h) { return !h.paused; }), ps = S.HB.filter(function (h) { return h.paused; });
  $('hb-sum').innerHTML = S.HB.length ? '<div class="hsum"><b>' + sm.done + '/' + sm.scheduled + '</b><span>مكتملة من المجدولة النهارده</span></div><div class="sbar"><i style="width:' + sm.pct + '%"></i></div>' + (sm.notScheduled || sm.paused ? '<small class="mu">' + (sm.notScheduled ? sm.notScheduled + ' مش مجدولة النهارده' : '') + (sm.notScheduled && sm.paused ? ' · ' : '') + (sm.paused ? sm.paused + ' موقوفة' : '') + '</small>' : '') : '';
  if (!S.HB.length) { L.innerHTML = '<div class="empty"><i>' + I('target') + '</i><p>لسه مفيش عادات.</p><small>ابدأ بعادة واحدة صغيرة وكمّل عليها كل يوم.</small></div>'; return; }
  function row(h) {
    var st = HB.todayStatus(h, S.HL, S.today), sk = HB.streaks(h, S.HL, S.today), canTick = st === 'pending' || st === 'done' || (st === 'notScheduled' && h.sd <= S.today && !h.paused);
    return '<div class="hbr ' + st + '"><button class="ck' + (st === 'done' ? ' on' : '') + '" data-hbt="' + ea(h.id) + '"' + (canTick ? '' : ' disabled') + ' aria-label="' + ea('تسجيل ' + h.n) + '" aria-pressed="' + (st === 'done') + '">' + I('check') + '</button>' +
      '<button class="hbm" data-hbo="' + ea(h.id) + '"><i class="hbi">' + I(h.ic || 'pin') + '</i><span class="hbn"><b>' + esc(h.n) + '</b><small>' + esc(freqLabel(h)) + ' · ' + STATUS_TXT[st] + '</small>' + weekDots(h) + '</span><em class="stk2">' + (sk.current ? sk.current + (sk.unit === 'week' ? ' أسبوع' : ' يوم') : '') + '</em></button></div>';
  }
  L.innerHTML = act.map(row).join('') + (ps.length ? '<div class="sec">موقوفة</div>' + ps.map(row).join('') : '');
}
function toggleDay(id, date) {
  var on = !HB.isDone(S.HL, id, date), next = HB.setDone(S.HL, id, date, on);
  if (next === S.HL) return;
  var old = S.HL; S.HL = next;
  if (!svv('hlog', S.HL)) S.HL = old;
}
function detail(id) {
  var h = S.HB.filter(function (x) { return x.id === id; })[0]; if (!h) return;
  var st = HB.habitStats(h, S.HL, S.today), cells = '', unit = st.unit === 'week' ? 'أسبوع' : 'يوم';
  var mk = S.hbm || TR.monthOf(S.today), cur = TR.monthOf(S.today), first = TR.monthOf(h.sd);
  TR.monthGrid(h, S.HL, mk, S.today).forEach(function (c) {
    if (!c.inMonth) { cells += '<span class="hd2 blank"></span>'; return; }
    var cls = c.done ? 'on' : (c.scheduled && h.fr.t !== 'weekly' && c.date < S.today ? 'miss' : '');
    cells += '<button class="hd2 ' + cls + (c.scheduled ? '' : ' off') + '" data-hbd="' + ea(id + '|' + c.date) + '" aria-label="' + c.date + (c.done ? ' مكتملة' : '') + '" aria-pressed="' + c.done + '"' + (c.future || c.before ? ' disabled' : '') + '><small>' + (+c.date.slice(8)) + '</small></button>';
  });
  var mname = new Date(+mk.slice(0, 4), +mk.slice(5, 7) - 1, 1).toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
  var mnav = '<div class="mnav"><button class="add" data-hbmn="' + ea(id + '|' + TR.shiftMonth(mk, -1)) + '"' + (mk <= first ? ' disabled' : '') + ' aria-label="الشهر اللي قبله">‹</button><b>' + mname + '</b><button class="add" data-hbmn="' + ea(id + '|' + TR.shiftMonth(mk, 1)) + '"' + (mk >= cur ? ' disabled' : '') + ' aria-label="الشهر اللي بعده">›</button></div>';
  var cons = st.weeklyConsistency.map(function (r, k) { return '<div class="cw"><i style="height:' + Math.max(4, (r || 0) * .6) + 'px"></i><small>' + (r === null ? '-' : r + '%') + '</small></div>'; }).join('');
  showSheet(h.n, '<div class="rs hst"><div><span>معدل الإنجاز (30 يوم)</span><b>' + (st.rate === null ? '-' : st.rate + '%') + '</b></div><div><span>السلسلة الحالية</span><b>' + st.current + ' ' + unit + '</b></div><div><span>أفضل سلسلة</span><b>' + st.best + ' ' + unit + '</b></div><div><span>هذا الأسبوع</span><b>' + st.week.done + '/' + st.week.scheduled + '</b></div><div><span>هذا الشهر</span><b>' + st.month.done + '/' + st.month.scheduled + '</b></div><div><span>إجمالي مرات الإنجاز</span><b>' + st.total + '</b></div></div>' +
    '<div class="sec" style="margin-top:14px">آخر 4 أسابيع (انتظام)</div><div class="cws">' + cons + '</div>' +
    '<div class="sec">السجل الشهري (اضغط على يوم لتسجيله أو تراجع عنه)</div>' + mnav + '<div class="hgrid hdn"><em>س</em><em>ح</em><em>ن</em><em>ث</em><em>ر</em><em>خ</em><em>ج</em></div><div class="hgrid">' + cells + '</div>' +
    (h.desc ? '<p class="rs-n">' + esc(h.desc) + '</p>' : '') +
    '<div class="row"><button class="add" data-hbe="' + ea(id) + '">تعديل</button><button class="add" data-hbp="' + ea(id) + '">' + (h.paused ? 'استئناف' : 'إيقاف مؤقت') + '</button><button class="add dgx" data-hbx="' + ea(id) + '">حذف</button></div>');
}
function form(h) {
  var f = h ? h.fr : { t: 'daily', days: [], n: 3 };
  showSheet(h ? 'تعديل العادة' : 'عادة جديدة',
    field('الاسم', '<input class="in" id="hf-n" maxlength="80" autocomplete="off" value="' + ea(h ? h.n : '') + '">') +
    field('وصف (اختياري)', '<input class="in" id="hf-d" maxlength="300" autocomplete="off" value="' + ea(h ? h.desc || '' : '') + '">') +
    '<div class="fl">الأيقونة</div>' + chips('ic', ICON_OPTS, h ? h.ic : 'pin') +
    '<div class="fl">التصنيف</div>' + chips('cat', HB.HABIT_CATS.map(function (c) { return [c, HB.HABIT_CAT_LABELS[c]]; }), h ? h.cat : 'life') +
    '<div class="fl">التكرار</div>' + chips('ft', [['daily', 'يوميًا'], ['days', 'أيام محددة'], ['weekly', 'عدد مرات أسبوعيًا']], f.t) +
    '<div id="hf-days" ' + (f.t === 'days' ? '' : 'hidden') + '>' + chips('days', DAYS, f.days || [], true) + '</div>' +
    '<div id="hf-wk" ' + (f.t === 'weekly' ? '' : 'hidden') + '>' + field('كم مرة في الأسبوع', '<input class="in" id="hf-n2" type="number" min="1" max="7" value="' + (f.n || 3) + '">') + '</div>' +
    field('تاريخ البداية', '<input class="in" id="hf-sd" type="date" value="' + (h ? h.sd : S.today) + '">') +
    '<p class="fe" id="hf-e" role="alert"></p><button class="btn" id="hf-s" style="width:100%;margin-top:6px">' + (h ? 'حفظ التعديل' : 'إضافة العادة') + '</button>');
  var sh = $('shb');
  onChip(function (e) { if (e.target.dataset.chips === 'ft') { var v = chipVal(sh, 'ft'); $('hf-days').hidden = v !== 'days'; $('hf-wk').hidden = v !== 'weekly'; } });
  $('hf-s').onclick = function () {
    var ft = chipVal(sh, 'ft') || 'daily', fr = ft === 'days' ? { t: 'days', days: chipVal(sh, 'days') } : ft === 'weekly' ? { t: 'weekly', n: +$('hf-n2').value } : { t: 'daily' };
    var inp = { n: $('hf-n').value, desc: $('hf-d').value, ic: chipVal(sh, 'ic'), cat: chipVal(sh, 'cat'), fr: fr, sd: $('hf-sd').value };
    if (!inp.n.trim()) { $('hf-e').textContent = 'اكتب اسم العادة'; $('hf-n').focus(); return; }
    if (ft === 'days' && !fr.days.length) { $('hf-e').textContent = 'اختار يوم واحد على الأقل'; return; }
    var r = h ? HB.editHabit(h, inp, S.today) : HB.makeHabit(inp, S.today);
    if (!r.ok) { $('hf-e').textContent = 'بيانات غير صالحة (' + r.errors.join('، ') + ')'; return; }
    var old = S.HB;
    S.HB = h ? S.HB.map(function (x) { return x.id === h.id ? r.habit : x; }) : S.HB.concat([r.habit]);
    if (!svv('habits', S.HB)) { S.HB = old; return; }
    closeSheet(); renderHabits(); S.hooks.render();
  };
  setTimeout(function () { $('hf-n').focus(); }, 380);
}
export function openHabitForm() { form(null); }
document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-hbt],[data-hbo],[data-hbd],[data-hbe],[data-hbp],[data-hbx],[data-hbadd],[data-hbmn]'); if (!t) return;
  var d = t.dataset, id, h;
  if (d.hbadd !== undefined) { form(null); return; }
  if (d.hbt) { toggleDay(d.hbt, S.today); renderHabits(); S.hooks.render(); return; }
  if (d.hbmn) { var q = d.hbmn.split('|'); S.hbm = q[1]; detail(q[0]); return; }
  if (d.hbo) { S.hbm = ''; detail(d.hbo); return; }
  if (d.hbd) { var p = d.hbd.split('|'); toggleDay(p[0], p[1]); detail(p[0]); renderHabits(); S.hooks.render(); return; }
  id = d.hbe || d.hbp || d.hbx; h = S.HB.filter(function (x) { return x.id === id; })[0]; if (!h) return;
  if (d.hbe) { form(h); return; }
  if (d.hbp) { var old = S.HB; S.HB = S.HB.map(function (x) { return x.id === id ? HB.setPaused(x, !x.paused, S.today) : x; }); if (!svv('habits', S.HB)) { S.HB = old; return; } closeSheet(); renderHabits(); S.hooks.render(); bn(h.paused ? 'رجّعنا العادة' : 'العادة موقوفة. الأيام اللي هتتوقف فيها مش هتتحسب غياب.'); return; }
  if (d.hbx) confirmSheet('حذف العادة', 'هتتحذف العادة "' + h.n + '" وكل سجل إنجازها. مفيش تراجع. تأكّد؟', 'حذف نهائي', function () {
    var oh = S.HB, ol = S.HL; S.HB = S.HB.filter(function (x) { return x.id !== id; }); var nl = Object.assign({}, S.HL); delete nl[id]; S.HL = nl;
    if (!save()) { S.HB = oh; S.HL = ol; return; } renderHabits(); S.hooks.render();
  });
});
