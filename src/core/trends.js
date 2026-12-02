/* Statistics helpers (Phase 4). Pure functions; counts only, no invented scores. */
import { addDays, weekStart, monthStart, dim, diffDays, isDate } from './dateutil.js';
import { isScheduled, isDone, rangeStats } from './habits.js';

/* tasks completed per week (Saturday start) for the last n weeks, oldest first. A task counts on its completion date c, or its date d for legacy data. */
export function weeklyTasks(tasks, today, n) {
  var ws = weekStart(today), out = [], i, map = {};
  tasks.forEach(function (t) { if (!t.done || t.x) return; var d = isDate(t.c) ? t.c : t.d; if (!isDate(d)) return; var w = weekStart(d); map[w] = (map[w] || 0) + 1; });
  for (i = n - 1; i >= 0; i--) { var w = addDays(ws, -7 * i); out.push({ from: w, count: map[w] || 0, current: i === 0 }); }
  return out;
}
/* completed / total planned per day for the last n days (planned = tasks dated that day, not cancelled) */
export function dailyTasks(tasks, today, n) {
  var out = [], i, by = {};
  tasks.forEach(function (t) { if (t.x || !isDate(t.d)) return; var o = by[t.d] || (by[t.d] = { total: 0, done: 0 }); o.total++; if (t.done) o.done++; });
  for (i = n - 1; i >= 0; i--) { var d = addDays(today, -i), o = by[d] || { total: 0, done: 0 }; out.push({ date: d, total: o.total, done: o.done }); }
  return out;
}
/* 30-day consistency per habit; rate is null when nothing was scheduled (never a fake 0%) */
export function habitConsistency(habits, log, today, days) {
  return habits.map(function (h) { var r = rangeStats(h, log, addDays(today, -(days - 1)), today, today); return { id: h.id, n: h.n, done: r.done, scheduled: r.scheduled, rate: r.rate }; });
}
/* month grid for a habit: rows of 7 cells starting Saturday. mk = 'YYYY-MM'. */
export function monthGrid(h, log, mk, today) {
  var first = mk + '-01', last = mk + '-' + (dim(+mk.slice(0, 4), +mk.slice(5, 7)) < 10 ? '0' : '') + dim(+mk.slice(0, 4), +mk.slice(5, 7));
  var d = weekStart(first), cells = [];
  while (d <= last || cells.length % 7 !== 0) {
    var inM = d >= first && d <= last;
    cells.push({ date: d, inMonth: inM, done: inM && isDone(log, h.id, d), scheduled: inM && isScheduled(h, d), future: d > today, before: d < h.sd });
    d = addDays(d, 1);
  }
  return cells;
}
export function shiftMonth(mk, delta) {
  var y = +mk.slice(0, 4), m = +mk.slice(5, 7) - 1 + delta;
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  return y + '-' + (m + 1 < 10 ? '0' : '') + (m + 1);
}
export function monthOf(date) { return date.slice(0, 7); }
export function percent(a, b) { return b ? Math.round(a / b * 100) : null; }
/* tasks completed per calendar month for the last n months, oldest first */
export function monthlyTasks(tasks, today, n) {
  var map = {}, out = [], i, cur = today.slice(0, 7);
  tasks.forEach(function (t) { if (!t.done || t.x) return; var d = isDate(t.c) ? t.c : t.d; if (!isDate(d)) return; var k = d.slice(0, 7); map[k] = (map[k] || 0) + 1; });
  for (i = n - 1; i >= 0; i--) { var k = shiftMonth(cur, -i); out.push({ month: k, count: map[k] || 0, current: i === 0 }); }
  return out;
}
