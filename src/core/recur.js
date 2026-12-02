/* Recurring tasks. A series is the rule; each occurrence is an ordinary task {id: rid_YYYY-MM-DD, rid, d, ...}.
   Completed occurrences are never touched by edits, so history stays intact. Pure functions, no storage. */
import { isDate, addDays, diffDays, weekday, weekStart, dim, cmp } from './dateutil.js';

var RULE_T = ['daily', 'weekly', 'days', 'monthly'];
/* rule: {t:'daily', n} every n days | {t:'weekly', n} every n weeks on the start weekday |
         {t:'days', days:[0-6], n} selected weekdays, every n weeks | {t:'monthly', n} every n months on the start day */
export function validateRule(r) {
  if (!r || typeof r !== 'object' || RULE_T.indexOf(r.t) === -1) return false;
  if (r.n !== undefined && (typeof r.n !== 'number' || r.n < 1 || r.n > 365 || Math.floor(r.n) !== r.n)) return false;
  if (r.t === 'days') {
    if (!Array.isArray(r.days) || !r.days.length || r.days.length > 7) return false;
    for (var i = 0; i < r.days.length; i++) if (typeof r.days[i] !== 'number' || r.days[i] < 0 || r.days[i] > 6 || Math.floor(r.days[i]) !== r.days[i]) return false;
  }
  return true;
}
export function matches(rule, sd, date, ed) {
  if (date < sd || (ed && date > ed)) return false;
  var n = rule.n || 1, k, ys, ms, dy, dd, mm, months, day;
  switch (rule.t) {
    case 'daily': return diffDays(date, sd) % n === 0;
    case 'weekly': return diffDays(date, sd) % (7 * n) === 0;
    case 'days':
      if (rule.days.indexOf(weekday(date)) === -1) return false;
      return Math.round(diffDays(weekStart(date), weekStart(sd)) / 7) % n === 0;
    case 'monthly':
      months = (+date.slice(0, 4) - +sd.slice(0, 4)) * 12 + (+date.slice(5, 7) - +sd.slice(5, 7));
      if (months < 0 || months % n !== 0) return false;
      day = +date.slice(8, 10);
      var want = Math.min(+sd.slice(8, 10), dim(+date.slice(0, 4), +date.slice(5, 7)));
      return day === want;
  }
  return false;
}
/* all occurrence dates in [from, to] inclusive (to - from is capped at 800 days) */
export function datesBetween(series, from, to) {
  var out = [], d = from, c = 0;
  if (series.paused) return out;
  while (d <= to && c++ < 800) { if (matches(series.r, series.sd, d, series.ed)) out.push(d); d = addDays(d, 1); }
  return out;
}
export function nextAfter(series, date) {
  var d = addDays(date, 1), c = 0;
  if (series.paused) return null;
  while (c++ < 800) { if (series.ed && d > series.ed) return null; if (matches(series.r, series.sd, d, series.ed)) return d; d = addDays(d, 1); }
  return null;
}
export function occId(rid, d) { return rid + '_' + d; }
export var MAX_CATCHUP_DAYS = 60;
/* Returns {tasks:[new occurrence tasks], series:[series with updated lg]}. Idempotent: an occurrence whose id exists is
   never created twice, and lg (generated-through date) stops a deleted occurrence from coming back. */
export function materialize(seriesList, tasks, today) {
  var have = {}, add = [], i, s, from, ds, j, nx, outS = [];
  tasks.forEach(function (t) { have[t.id] = 1; });
  for (i = 0; i < seriesList.length; i++) {
    s = seriesList[i];
    if (s.paused) { outS.push(s); continue; }
    var lg = s.lg && isDate(s.lg) ? s.lg : addDays(s.sd, -1);
    from = addDays(lg, 1);
    var cap = addDays(today, -MAX_CATCHUP_DAYS); if (from < cap) from = cap;
    ds = datesBetween(s, from, today);
    nx = nextAfter(s, today);
    if (nx && nx > lg && ds.indexOf(nx) === -1) ds.push(nx);
    for (j = 0; j < ds.length; j++) {
      var id = occId(s.id, ds[j]);
      if (have[id]) continue;
      have[id] = 1;
      add.push({ id: id, n: s.n, d: ds[j], done: false, s: (s.s || []).map(function (x) { return { n: x, done: false }; }), rid: s.id });
      if (s.p === 'h' || s.p === 'l') add[add.length - 1].p = s.p;
    }
    var newLg = nx ? (nx > lg ? nx : lg) : (today > lg ? today : lg);
    outS.push(newLg === s.lg ? s : Object.assign({}, s, { lg: newLg }));
  }
  return { tasks: add, series: outS };
}
/* Edit a series. History (done or past occurrences) is never changed. Future, not-done, not-cancelled occurrences that were
   generated from the series are rewritten (name/subtasks) or dropped and regenerated (rule/start change). */
export function applyEdit(series, patch, tasks, today) {
  var ruleChanged = patch.r !== undefined || patch.sd !== undefined || patch.ed !== undefined;
  var ns = Object.assign({}, series, patch);
  if (ns.p === undefined || ns.p === null) delete ns.p;
  var out = tasks.filter(function (t) {
    if (t.rid !== series.id) return true;
    if (t.done || t.x || t.d < today) return true; /* history stays; today and later not-done occurrences are regenerated from the new rule */
    return !ruleChanged;
  }).map(function (t) {
    if (t.rid === series.id && !t.done && !t.x && t.d >= today && (patch.n !== undefined || patch.s !== undefined || 'p' in patch)) {
      var c = Object.assign({}, t);
      if (patch.n !== undefined) c.n = patch.n;
      if ('p' in patch) { if (patch.p === 'h' || patch.p === 'l') c.p = patch.p; else delete c.p; }
      if (patch.s !== undefined && !(t.s || []).some(function (x) { return x.done; })) c.s = patch.s.map(function (x) { return { n: x, done: false }; });
      return c;
    }
    return t;
  });
  if (ruleChanged) ns.lg = addDays(today, -1) < addDays(ns.sd, -1) ? addDays(ns.sd, -1) : addDays(today, -1);
  return { series: ns, tasks: out };
}
/* Delete a series: future not-done occurrences go, history stays (it just stops being linked to a live rule). */
export function removeSeries(seriesList, id, tasks, today) {
  return {
    series: seriesList.filter(function (s) { return s.id !== id; }),
    tasks: tasks.filter(function (t) { return t.rid !== id || t.done || t.x || t.d < today; })
  };
}
/* ---------- overdue / filters ---------- */
export function isOverdue(t, today) { return !!t && !t.done && !t.x && typeof t.d === 'string' && t.d < today; }
/* What the due badge on a task row may say. Completed or cancelled tasks never get a late/upcoming badge. */
export function dueBadge(t, today) {
  if (!t || t.done || t.x || !isDate(t.d) || t.d === today) return null;
  var n = diffDays(t.d, today);
  return n < 0 ? { kind: 'late', days: -n } : { kind: 'soon', days: n, date: t.d };
}
export function overdueCount(tasks, today) { return tasks.filter(function (t) { return isOverdue(t, today); }).length; }
var PRANK = { h: 0, l: 2 };
export function prank(t) { return PRANK[t && t.p] === undefined ? 1 : PRANK[t.p]; }
export function urgencySort(a, b) { return cmp(a.d, b.d) || (prank(a) - prank(b)) || cmp(a.t || '99:99', b.t || '99:99') || cmp(String(a.id), String(b.id)); }
export function filterTasks(tasks, f, today) {
  var r;
  switch (f) {
    case 'overdue': r = tasks.filter(function (t) { return isOverdue(t, today); }).sort(urgencySort); break;
    case 'upcoming': r = tasks.filter(function (t) { return !t.done && !t.x && t.d > today; }).sort(urgencySort); break;
    case 'completed': r = tasks.filter(function (t) { return t.done || t.x; }).sort(function (a, b) { return cmp(b.d, a.d); }); break;
    case 'recurring': r = tasks.filter(function (t) { return !!t.rid; }).sort(function (a, b) { return cmp(a.d, b.d); }); break;
    default: r = tasks.filter(function (t) { return t.d === today && !t.x; }).sort(urgencySort);
  }
  return r;
}
export function reschedule(t, newDate) {
  if (!isDate(newDate)) return null;
  return Object.assign({}, t, { d: newDate });
}
