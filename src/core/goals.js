/* Goals: validation, progress, milestones, status changes. Pure functions.
   goal: {id,n,desc,type:'short'|'long',cat,sd,td,unit,target,cur,pr,pm:'manual'|'milestones',ms:[{id,n,done,at}],st:'active'|'completed'|'archived',created,doneAt} */
import { isDate } from './dateutil.js';
import { newId } from './habits.js';

export var GOAL_TYPES = ['short', 'long'];
export var GOAL_CATS = ['worship', 'health', 'study', 'work', 'life', 'money'];
export var GOAL_CAT_LABELS = { worship: 'عبادة', health: 'صحة', study: 'تعلّم', work: 'عمل', life: 'حياة', money: 'مال' };
export var STATUSES = ['active', 'completed', 'archived'];
function isStr(x) { return typeof x === 'string'; }
function isNum(x) { return typeof x === 'number' && isFinite(x); }

export function validateGoal(g) {
  var e = [], i;
  if (!g || typeof g !== 'object') return ['not an object'];
  if (!isStr(g.id) || !g.id) e.push('id');
  if (!isStr(g.n) || !g.n.trim() || g.n.length > 120) e.push('title');
  if (g.desc !== undefined && (!isStr(g.desc) || g.desc.length > 600)) e.push('desc');
  if (GOAL_TYPES.indexOf(g.type) === -1) e.push('type');
  if (g.cat !== undefined && GOAL_CATS.indexOf(g.cat) === -1) e.push('cat');
  if (!isDate(g.sd)) e.push('start');
  if (g.td !== null && g.td !== undefined && !isDate(g.td)) e.push('target date');
  if (isDate(g.sd) && isDate(g.td) && g.td < g.sd) e.push('target before start');
  if (g.target !== null && g.target !== undefined && (!isNum(g.target) || g.target <= 0)) e.push('target');
  if (!isNum(g.cur) || g.cur < 0) e.push('current');
  if (!isNum(g.pr) || g.pr < 0 || g.pr > 100) e.push('manual progress');
  if (g.pm !== 'manual' && g.pm !== 'milestones') e.push('progress mode');
  if (!Array.isArray(g.ms) || g.ms.length > 200) e.push('milestones');
  else { var seen = {}; for (i = 0; i < g.ms.length; i++) { var m = g.ms[i]; if (!m || !isStr(m.id) || !isStr(m.n) || !m.n.trim() || typeof m.done !== 'boolean' || seen[m.id]) { e.push('milestone ' + i); break; } seen[m.id] = 1; } }
  if (STATUSES.indexOf(g.st) === -1) e.push('status');
  return e;
}
export function makeGoal(input, today, id) {
  var tgt = input.target === '' || input.target === null || input.target === undefined ? null : +input.target;
  var g = {
    id: id || newId('g'), n: String(input.n || '').trim(), desc: String(input.desc || '').trim(),
    type: input.type === 'long' ? 'long' : 'short', cat: GOAL_CATS.indexOf(input.cat) !== -1 ? input.cat : 'life',
    sd: isDate(input.sd) ? input.sd : today, td: isDate(input.td) ? input.td : null,
    unit: String(input.unit || '').trim().slice(0, 20), target: tgt, cur: input.cur ? +input.cur : 0, pr: 0,
    pm: input.pm === 'milestones' ? 'milestones' : 'manual', ms: [], st: 'active', created: today, doneAt: null
  };
  var e = validateGoal(g);
  return e.length ? { ok: false, errors: e } : { ok: true, goal: g };
}
export function editGoal(g, patch) {
  var c = Object.assign({}, g);
  ['n', 'desc', 'type', 'cat', 'sd', 'td', 'unit', 'pm'].forEach(function (k) { if (patch[k] !== undefined) c[k] = typeof patch[k] === 'string' ? patch[k].trim() : patch[k]; });
  if (patch.target !== undefined) c.target = patch.target === '' || patch.target === null ? null : +patch.target;
  if (patch.td === '') c.td = null;
  var e = validateGoal(c);
  return e.length ? { ok: false, errors: e } : { ok: true, goal: c };
}
export function isMeasurable(g) { return typeof g.target === 'number' && g.target > 0; }
/* 0..100. Measurable: cur/target (capped at 100, never negative). Otherwise: milestones ratio or the manual value. */
export function progress(g) {
  if (isMeasurable(g)) return Math.max(0, Math.min(100, Math.round(g.cur / g.target * 100)));
  if (g.pm === 'milestones' && g.ms.length) return Math.round(g.ms.filter(function (m) { return m.done; }).length / g.ms.length * 100);
  return Math.max(0, Math.min(100, Math.round(g.pr || 0)));
}
export function setCurrent(g, v) { var n = +v; if (!isFinite(n) || n < 0) return { ok: false }; return { ok: true, goal: Object.assign({}, g, { cur: n }) }; }
export function setManual(g, v) { var n = +v; if (!isFinite(n) || n < 0 || n > 100) return { ok: false }; return { ok: true, goal: Object.assign({}, g, { pr: Math.round(n) }) }; }
export function addMilestone(g, name, id) {
  name = String(name || '').trim(); if (!name || g.ms.length >= 200) return { ok: false };
  return { ok: true, goal: Object.assign({}, g, { ms: g.ms.concat([{ id: id || newId('m'), n: name.slice(0, 120), done: false, at: null }]) }) };
}
export function toggleMilestone(g, mid, today) {
  var found = false, ms = g.ms.map(function (m) { if (m.id !== mid) return m; found = true; return Object.assign({}, m, { done: !m.done, at: !m.done ? today : null }); });
  return found ? { ok: true, goal: Object.assign({}, g, { ms: ms }) } : { ok: false };
}
export function removeMilestone(g, mid) { return Object.assign({}, g, { ms: g.ms.filter(function (m) { return m.id !== mid; }) }); }
export function setStatus(g, st, today) {
  if (STATUSES.indexOf(st) === -1) return g;
  return Object.assign({}, g, { st: st, doneAt: st === 'completed' ? today : null });
}
/* A passed target date only flags the goal as late. It never completes it. */
export function isLate(g, today) { return g.st === 'active' && !!g.td && g.td < today; }
export function group(goals) {
  return { active: goals.filter(function (g) { return g.st === 'active'; }), completed: goals.filter(function (g) { return g.st === 'completed'; }), archived: goals.filter(function (g) { return g.st === 'archived'; }) };
}
export function overall(goals) {
  var a = goals.filter(function (g) { return g.st === 'active'; });
  return { count: a.length, pct: a.length ? Math.round(a.reduce(function (s, g) { return s + progress(g); }, 0) / a.length) : 0 };
}
