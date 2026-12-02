/* Habits: validation, completion log, scheduling, streaks and statistics. Pure functions over plain data.
   habit: {id,n,desc,ic,cat,fr:{t:'daily'|'days'|'weekly',days:[0-6],n:1-7},sd,paused,pz:[[from,to|null]],created}
   log:   {habitId: ['YYYY-MM-DD', ...]} (sorted, unique) */
import { isDate, addDays, diffDays, weekday, weekStart, monthStart } from './dateutil.js';

export var HABIT_ICONS = ['pin', 'book', 'gym', 'coffee', 'mosque', 'target', 'pen', 'bolt'];
export var HABIT_CATS = ['worship', 'health', 'study', 'work', 'life'];
export var HABIT_CAT_LABELS = { worship: 'عبادة', health: 'صحة', study: 'تعلّم', work: 'عمل', life: 'حياة' };
function isStr(x) { return typeof x === 'string'; }
export function newId(prefix, seed) { return prefix + (seed || Date.now()).toString(36) + Math.floor(Math.random() * 1679616).toString(36); }

export function validateHabit(h) {
  var e = [];
  if (!h || typeof h !== 'object') return ['not an object'];
  if (!isStr(h.id) || !h.id) e.push('id');
  if (!isStr(h.n) || !h.n.trim() || h.n.length > 80) e.push('name');
  if (h.desc !== undefined && (!isStr(h.desc) || h.desc.length > 300)) e.push('desc');
  if (h.ic !== undefined && HABIT_ICONS.indexOf(h.ic) === -1) e.push('icon');
  if (h.cat !== undefined && HABIT_CATS.indexOf(h.cat) === -1) e.push('cat');
  if (!isDate(h.sd)) e.push('start');
  var f = h.fr;
  if (!f || ['daily', 'days', 'weekly'].indexOf(f.t) === -1) e.push('freq');
  else if (f.t === 'days') { if (!Array.isArray(f.days) || !f.days.length || f.days.some(function (d) { return typeof d !== 'number' || d < 0 || d > 6 || Math.floor(d) !== d; })) e.push('days'); }
  else if (f.t === 'weekly') { if (typeof f.n !== 'number' || f.n < 1 || f.n > 7 || Math.floor(f.n) !== f.n) e.push('weekly n'); }
  if (typeof h.paused !== 'boolean') e.push('paused');
  if (h.pz !== undefined) {
    if (!Array.isArray(h.pz)) e.push('pz');
    else h.pz.forEach(function (p) { if (!Array.isArray(p) || !isDate(p[0]) || (p[1] !== null && !isDate(p[1]))) e.push('pz item'); });
  }
  return e;
}
export function makeHabit(input, today, id) {
  var h = {
    id: id || newId('h'), n: String(input.n || '').trim(), desc: String(input.desc || '').trim(),
    ic: HABIT_ICONS.indexOf(input.ic) !== -1 ? input.ic : 'pin', cat: HABIT_CATS.indexOf(input.cat) !== -1 ? input.cat : 'life',
    fr: input.fr && input.fr.t === 'days' ? { t: 'days', days: uniqSorted(input.fr.days) } : input.fr && input.fr.t === 'weekly' ? { t: 'weekly', n: +input.fr.n || 1 } : { t: 'daily' },
    sd: isDate(input.sd) ? input.sd : today, paused: false, pz: [], created: today
  };
  var e = validateHabit(h);
  return e.length ? { ok: false, errors: e } : { ok: true, habit: h };
}
function uniqSorted(a) { return (a || []).filter(function (x, i, r) { return r.indexOf(x) === i; }).sort(function (x, y) { return x - y; }); }
/* edit never touches id, created or the completion log */
export function editHabit(h, patch, today) {
  var c = Object.assign({}, h);
  ['n', 'desc', 'ic', 'cat', 'sd'].forEach(function (k) { if (patch[k] !== undefined) c[k] = typeof patch[k] === 'string' ? patch[k].trim() : patch[k]; });
  if (patch.fr) c.fr = patch.fr.t === 'days' ? { t: 'days', days: uniqSorted(patch.fr.days) } : patch.fr.t === 'weekly' ? { t: 'weekly', n: +patch.fr.n || 1 } : { t: 'daily' };
  var e = validateHabit(c);
  return e.length ? { ok: false, errors: e } : { ok: true, habit: c };
}
export function setPaused(h, paused, today) {
  if (!!h.paused === !!paused) return h;
  var c = Object.assign({}, h, { paused: !!paused }), pz = (h.pz || []).map(function (p) { return p.slice(); });
  if (paused) pz.push([today, null]);
  else if (pz.length && pz[pz.length - 1][1] === null) pz[pz.length - 1][1] = addDays(today, -1);
  c.pz = pz;
  return c;
}
export function inPause(h, date) {
  var pz = h.pz || [], i;
  for (i = 0; i < pz.length; i++) if (date >= pz[i][0] && (pz[i][1] === null || date <= pz[i][1])) return true;
  return false;
}
/* ---------- completion log (no duplicates, ever) ---------- */
export function isDone(log, id, date) { var a = log[id]; return !!a && a.indexOf(date) !== -1; }
export function setDone(log, id, date, on) {
  if (!isDate(date)) return log;
  var cur = log[id] || [], has = cur.indexOf(date) !== -1;
  if (on === has) return log;
  var next = on ? cur.concat([date]).sort() : cur.filter(function (d) { return d !== date; }), out = Object.assign({}, log);
  if (next.length) out[id] = next; else delete out[id];
  return out;
}
export function cleanLog(log) { /* dedupe + sort defensively (used on load/restore) */
  var out = {}; Object.keys(log || {}).forEach(function (id) { var a = (log[id] || []).filter(isDate).filter(function (d, i, r) { return r.indexOf(d) === i; }).sort(); if (a.length) out[id] = a; });
  return out;
}
/* ---------- scheduling ---------- */
export function isScheduled(h, date) {
  if (date < h.sd || inPause(h, date)) return false;
  if (h.fr.t === 'days') return h.fr.days.indexOf(weekday(date)) !== -1;
  return true; /* daily, and weekly-n (any day counts toward the weekly target) */
}
/* 'paused' | 'notScheduled' | 'done' | 'pending' */
export function todayStatus(h, log, today) {
  if (h.paused && inPause(h, today)) return 'paused';
  if (today < h.sd) return 'notScheduled';
  if (isDone(log, h.id, today)) return 'done';
  if (!isScheduled(h, today)) return 'notScheduled';
  return 'pending';
}
function weekCount(log, id, ws) { var a = log[id] || [], we = addDays(ws, 6), c = 0; a.forEach(function (d) { if (d >= ws && d <= we) c++; }); return c; }
/* ---------- streaks ---------- */
export function streaks(h, log, today) {
  var best = 0, cur = 0, run = 0, d, ws, n, first;
  if (h.fr.t === 'weekly') {
    n = h.fr.n; first = weekStart(h.sd); ws = first;
    var thisWs = weekStart(today);
    for (; ws <= thisWs; ws = addDays(ws, 7)) {
      var met = weekCount(log, h.id, ws) >= n;
      if (met) { run++; if (run > best) best = run; }
      else if (ws < thisWs) run = 0; /* current week still in progress: neither counts nor breaks */
    }
    run = 0;
    for (ws = thisWs; ws >= first; ws = addDays(ws, -7)) {
      if (weekCount(log, h.id, ws) >= n) run++; else if (ws < thisWs) break;
    }
    return { current: run, best: best, unit: 'week' };
  }
  for (d = h.sd; d <= today; d = addDays(d, 1)) {
    if (isDone(log, h.id, d)) { run++; if (run > best) best = run; }
    else if (isScheduled(h, d) && d < today) run = 0;
  }
  for (d = today; d >= h.sd; d = addDays(d, -1)) {
    if (isDone(log, h.id, d)) cur++;
    else if (isScheduled(h, d) && d < today) break;
  }
  return { current: cur, best: best, unit: 'day' };
}
/* ---------- statistics ---------- */
/* done / scheduled over [from, to], clipped to the habit's start and today. Unscheduled and paused days are not counted
   as missed. For weekly-n habits the "scheduled" amount is n per elapsed week (the current week only counts once met). */
export function rangeStats(h, log, from, to, today) {
  var end = to > today ? today : to, d, sched = 0, done = 0, ws, we, cnt;
  if (from < h.sd) from = h.sd;
  if (end < from) return { done: 0, scheduled: 0, rate: null };
  if (h.fr.t === 'weekly') {
    for (ws = weekStart(from); ws <= end; ws = addDays(ws, 7)) {
      we = addDays(ws, 6); cnt = weekCount(log, h.id, ws);
      var ended = we < today;
      if (ended || cnt >= h.fr.n) { sched += h.fr.n; done += Math.min(cnt, h.fr.n); }
    }
  } else {
    for (d = from; d <= end; d = addDays(d, 1)) {
      var s = isScheduled(h, d), c = isDone(log, h.id, d);
      if (s) { sched++; if (c) done++; } else if (c) { sched++; done++; } /* a bonus completion counts as done, never as a miss */
    }
  }
  return { done: done, scheduled: sched, rate: sched ? Math.round(done / sched * 100) : null };
}
export function habitStats(h, log, today) {
  var all = log[h.id] || [], ws = weekStart(today), st = streaks(h, log, today);
  var k30 = rangeStats(h, log, addDays(today, -29), today, today), wk = rangeStats(h, log, ws, addDays(ws, 6), today), mo = rangeStats(h, log, monthStart(today), today, today);
  var cons = [], i;
  for (i = 3; i >= 0; i--) { var w0 = addDays(ws, -7 * i); cons.push(rangeStats(h, log, w0, addDays(w0, 6), today).rate); }
  return { total: all.length, rate: k30.rate, week: wk, month: mo, weeklyConsistency: cons, current: st.current, best: st.best, unit: st.unit };
}
/* summary of all habits for one day (dashboard): paused / unscheduled habits are excluded from the denominator */
export function daySummary(habits, log, today) {
  var sch = 0, done = 0, paused = 0, off = 0;
  habits.forEach(function (h) {
    var s = todayStatus(h, log, today);
    if (s === 'paused') paused++; else if (s === 'notScheduled') { if (isDone(log, h.id, today)) { sch++; done++; } else off++; } else { sch++; if (s === 'done') done++; }
  });
  return { scheduled: sch, done: done, paused: paused, notScheduled: off, pct: sch ? Math.round(done / sch * 100) : 0 };
}
