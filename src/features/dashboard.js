/* Home dashboard: next prayer, today's numbers, quick actions, today's habits, active goals. Sections follow the user's prefs. */
import { S, $, esc, ea, I } from '../store.js';
import * as MC from '../core/index.js';
import { nextInfo } from './prayers.js';
import { updCard } from './update-ui.js';

function sec(k) { return S.PF.sections[k] !== false; }
function prayerStrip() {
  var n = nextInfo(); if (!n) return '';
  return '<button class="dpn" data-go="prayers"><i>' + I('mosque') + '</i><span><small>' + (n.tomorrow ? 'فجر بكرة' : 'الصلاة القادمة') + '</small><b>' + esc(n.name) + ' · ' + esc(n.time) + '</b></span><em id="dpr">' + esc(n.rem) + '</em></button>';
}
export function tickDash() { var e = $('dpr'), n = nextInfo(); if (e && n && e.textContent !== n.rem) e.textContent = n.rem; }
function habitsBlock() {
  var sm = MC.HB.daySummary(S.HB, S.HL, S.today);
  var due = S.HB.filter(function (h) { var s = MC.HB.todayStatus(h, S.HL, S.today); return s === 'pending' || s === 'done'; });
  if (!S.HB.length) return '<div class="dblk"><div class="dh"><b>عادات اليوم</b></div><button class="dempty" data-hbadd>ابدأ بعادة صغيرة تكررها كل يوم +</button></div>';
  if (!due.length) return '<div class="dblk"><div class="dh"><b>عادات اليوم</b><button data-go="habits">كل العادات</button></div><p class="mu">مفيش عادات مجدولة النهارده.</p></div>';
  due.sort(function (a, b) { return (MC.HB.todayStatus(a, S.HL, S.today) === 'done') - (MC.HB.todayStatus(b, S.HL, S.today) === 'done'); });
  var rows = due.slice(0, 5).map(function (h) {
    var done = MC.HB.todayStatus(h, S.HL, S.today) === 'done', sk = MC.HB.streaks(h, S.HL, S.today);
    return '<div class="dhr' + (done ? ' done' : '') + '"><button class="ck' + (done ? ' on' : '') + '" data-hbt="' + ea(h.id) + '" aria-pressed="' + done + '" aria-label="' + ea('تسجيل ' + h.n) + '">' + I('check') + '</button><span class="nm">' + esc(h.n) + '</span>' + (sk.current ? '<em class="stk2">' + sk.current + (sk.unit === 'week' ? ' أسبوع' : ' يوم') + '</em>' : '') + '</div>';
  }).join('');
  return '<div class="dblk"><div class="dh"><b>عادات اليوم <small>' + sm.done + '/' + sm.scheduled + '</small></b><button data-go="habits">' + (due.length > 5 ? 'كل العادات (' + due.length + ')' : 'كل العادات') + '</button></div><div class="sbar"><i style="width:' + sm.pct + '%"></i></div>' + rows + '</div>';
}
function goalsBlock() {
  var act = MC.GL.group(S.GL).active;
  if (!act.length) return '<div class="dblk"><div class="dh"><b>الأهداف</b></div><button class="dempty" data-gadd>حدّد هدفك الأول +</button></div>';
  act = act.slice().sort(function (a, b) { return (a.td || '9999') < (b.td || '9999') ? -1 : 1; }).slice(0, 3);
  return '<div class="dblk"><div class="dh"><b>أهدافك النشطة</b><button data-go="goals">كل الأهداف</button></div>' + act.map(function (g) {
    var p = MC.GL.progress(g);
    return '<button class="dgl" data-go="goals"><span class="nm">' + esc(g.n) + '</span><em>' + p + '%</em><div class="sbar"><i style="width:' + p + '%"></i></div></button>';
  }).join('') + '</div>';
}
export function renderDash() {
  var el = $('dash'); if (!el) return;
  var td = S.T.filter(function (t) { return t.d === S.today && !t.x; }), tdDone = td.filter(function (t) { return t.done; }).length;
  var od = MC.RC.overdueCount(S.T, S.today), hs = MC.HB.daySummary(S.HB, S.HL, S.today), gs = MC.GL.overall(S.GL);
  var h = updCard() + (sec('prayer') ? prayerStrip() : '') +
    '<div class="dgrid"><button data-go="tasks" data-tf="today"><b>' + tdDone + '/' + td.length + '</b><small>مهام اليوم</small></button>' +
    '<button data-go="tasks" data-tf="overdue"' + (od ? ' class="warn"' : '') + '><b>' + od + '</b><small>متأخرة</small></button>' +
    '<button data-go="habits"><b>' + hs.done + '/' + hs.scheduled + '</b><small>عادات اليوم</small></button>' +
    '<button data-go="goals"><b>' + (gs.count ? gs.pct + '%' : '-') + '</b><small>' + gs.count + ' أهداف نشطة</small></button></div>' +
    (sec('actions') ? '<div class="dact"><button data-sh="task">' + I('plus') + 'مهمة</button><button data-hbadd>' + I('plus') + 'عادة</button><button data-gadd>' + I('plus') + 'هدف</button><button data-sh="note">' + I('plus') + 'ملاحظة</button></div>' : '') +
    (sec('habits') ? habitsBlock() : '') + (sec('goals') ? goalsBlock() : '');
  if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
}
