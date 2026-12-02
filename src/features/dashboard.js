/* Home dashboard summary: one compact card, four numbers, each opens its page. */
import { S, $ } from '../store.js';
import * as MC from '../core/index.js';

export function renderDash() {
  var el = $('dash'); if (!el) return;
  var td = S.T.filter(function (t) { return t.d === S.today && !t.x; }), tdDone = td.filter(function (t) { return t.done; }).length;
  var od = MC.RC.overdueCount(S.T, S.today), hs = MC.HB.daySummary(S.HB, S.HL, S.today), gs = MC.GL.overall(S.GL);
  var h = '<button data-go="tasks" data-tf="today"><b>' + tdDone + '/' + td.length + '</b><small>مهام اليوم</small></button>' +
    '<button data-go="tasks" data-tf="overdue"' + (od ? ' class="warn"' : '') + '><b>' + od + '</b><small>متأخرة</small></button>' +
    '<button data-go="habits"><b>' + hs.done + '/' + hs.scheduled + '</b><small>عادات اليوم</small></button>' +
    '<button data-go="goals"><b>' + (gs.count ? gs.pct + '%' : '-') + '</b><small>' + gs.count + ' أهداف نشطة</small></button>';
  if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
}
