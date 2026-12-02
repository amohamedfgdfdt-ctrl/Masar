// Masar Phase 3 tests (habits, goals, recurring tasks, data integrity). Run: node tests/phase3-tests.js
import assert from 'node:assert';
import * as MC from '../src/core/index.js';
const { HB, GL, RC, DU } = MC;
let pass = 0, fail = 0; const failures = [];
function test(name, fn) { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; failures.push(name); console.log('  FAIL ' + name + '\n       ' + (e && e.message)); } }
function mkStorage(opts) {
  opts = opts || {}; const m = new Map();
  return { m, getItem: k => m.has(k) ? m.get(k) : null, removeItem: k => m.delete(k),
    setItem(k, v) { if (opts.failKey && k === opts.failKey) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; } m.set(k, String(v)); } };
}
const T0 = '2026-03-10';
const H = (input, today) => { const r = HB.makeHabit(input, today || T0, 'h1'); assert.ok(r.ok, JSON.stringify(r)); return r.habit; };

console.log('Phase 3: dates');
test('date math is calendar based (month, year, leap day)', () => {
  assert.strictEqual(DU.addDays('2026-12-31', 1), '2027-01-01');
  assert.strictEqual(DU.addDays('2028-02-28', 1), '2028-02-29');
  assert.strictEqual(DU.addDays('2026-02-28', 1), '2026-03-01');
  assert.strictEqual(DU.diffDays('2027-01-01', '2026-01-01'), 365);
  assert.strictEqual(DU.weekday('2026-03-10'), 2); /* Tuesday */
  assert.strictEqual(DU.weekStart('2026-03-10'), '2026-03-07'); /* Saturday */
  assert.ok(!DU.isDate('2026-02-30') && !DU.isDate('x') && DU.isDate('2028-02-29'));
});
test('date math does not depend on the process timezone or DST', () => {
  assert.strictEqual(DU.addDays('2026-03-28', 1), '2026-03-29'); /* Cairo DST change weekend */
  assert.strictEqual(DU.addDays('2026-10-30', 1), '2026-10-31');
  assert.strictEqual(DU.diffDays('2026-04-01', '2026-03-01'), 31);
});

console.log('Phase 3: habits');
test('create validates name, frequency and dates', () => {
  assert.ok(HB.makeHabit({ n: 'قراءة' }, T0).ok);
  assert.strictEqual(HB.makeHabit({ n: '   ' }, T0).ok, false);
  assert.strictEqual(HB.makeHabit({ n: 'x', fr: { t: 'days', days: [] } }, T0).ok, false);
  assert.strictEqual(HB.makeHabit({ n: 'x', fr: { t: 'weekly', n: 9 } }, T0).ok, false);
  assert.strictEqual(HB.makeHabit({ n: 'x'.repeat(200) }, T0).ok, false);
});
test('edit keeps id and the completion log', () => {
  const h = H({ n: 'a' }); let log = HB.setDone({}, h.id, T0, true);
  const r = HB.editHabit(h, { n: 'b', fr: { t: 'weekly', n: 3 } }, T0);
  assert.ok(r.ok); assert.strictEqual(r.habit.id, 'h1'); assert.strictEqual(r.habit.n, 'b'); assert.deepStrictEqual(log.h1, [T0]);
  assert.strictEqual(HB.editHabit(h, { n: '' }, T0).ok, false);
});
test('complete and undo, never a duplicate', () => {
  let log = {}; log = HB.setDone(log, 'h1', T0, true); log = HB.setDone(log, 'h1', T0, true); log = HB.setDone(log, 'h1', T0, true);
  assert.deepStrictEqual(log.h1, [T0]);
  log = HB.setDone(log, 'h1', T0, false); assert.strictEqual(log.h1, undefined);
  assert.deepStrictEqual(HB.cleanLog({ h1: [T0, T0, 'bad', '2026-03-09'] }).h1, ['2026-03-09', T0]);
});
test('daily streak counts consecutive days, a miss resets it, best is kept', () => {
  const h = H({ n: 'a', sd: '2026-03-01' }); let log = {};
  ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-05', '2026-03-06'].forEach(d => { log = HB.setDone(log, 'h1', d, true); });
  const s = HB.streaks(h, log, '2026-03-06'); assert.strictEqual(s.current, 2); assert.strictEqual(s.best, 3);
});
test('today not yet done does not break the streak', () => {
  const h = H({ n: 'a', sd: '2026-03-01' }); let log = {};
  ['2026-03-01', '2026-03-02', '2026-03-03'].forEach(d => { log = HB.setDone(log, 'h1', d, true); });
  assert.strictEqual(HB.streaks(h, log, '2026-03-04').current, 3);
  assert.strictEqual(HB.streaks(h, log, '2026-03-05').current, 0);
});
test('streak crosses month and year boundaries', () => {
  const h = H({ n: 'a', sd: '2026-12-29' }); let log = {};
  ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'].forEach(d => { log = HB.setDone(log, 'h1', d, true); });
  assert.strictEqual(HB.streaks(h, log, '2027-01-02').current, 5);
  const f = H({ n: 'a', sd: '2028-02-27' }); let l2 = {};
  ['2028-02-27', '2028-02-28', '2028-02-29', '2028-03-01'].forEach(d => { l2 = HB.setDone(l2, 'h1', d, true); });
  assert.strictEqual(HB.streaks(f, l2, '2028-03-01').current, 4);
});
test('specific days: unscheduled days are not misses', () => {
  const h = H({ n: 'a', sd: '2026-03-01', fr: { t: 'days', days: [1, 3] } }); /* Mon, Wed */
  assert.ok(HB.isScheduled(h, '2026-03-02') && !HB.isScheduled(h, '2026-03-03'));
  let log = {}; ['2026-03-02', '2026-03-04', '2026-03-09', '2026-03-11'].forEach(d => { log = HB.setDone(log, 'h1', d, true); });
  assert.strictEqual(HB.streaks(h, log, '2026-03-11').current, 4);
  const rs = HB.rangeStats(h, log, '2026-03-02', '2026-03-11', '2026-03-11'); assert.strictEqual(rs.scheduled, 4); assert.strictEqual(rs.rate, 100);
  assert.strictEqual(HB.todayStatus(h, log, '2026-03-10'), 'notScheduled');
});
test('weekly count habit: streak is per week, in-progress week does not break it', () => {
  const h = H({ n: 'a', sd: '2026-03-01', fr: { t: 'weekly', n: 2 } }); let log = {};
  ['2026-03-02', '2026-03-03', '2026-03-10', '2026-03-12'].forEach(d => { log = HB.setDone(log, 'h1', d, true); });
  assert.strictEqual(HB.streaks(h, log, '2026-03-13').unit, 'week');
  assert.ok(HB.streaks(h, log, '2026-03-13').current >= 1);
  assert.strictEqual(HB.streaks(h, log, '2026-03-13').best, 2);
});
test('pause: paused days are not scheduled and not penalised; resume works', () => {
  let h = H({ n: 'a', sd: '2026-03-01' }); let log = HB.setDone({}, 'h1', '2026-03-01', true);
  h = HB.setPaused(h, true, '2026-03-02'); assert.strictEqual(HB.todayStatus(h, log, '2026-03-04'), 'paused');
  h = HB.setPaused(h, false, '2026-03-06');
  log = HB.setDone(log, 'h1', '2026-03-06', true);
  assert.ok(!HB.isScheduled(h, '2026-03-04')); assert.ok(HB.isScheduled(h, '2026-03-07'));
  assert.strictEqual(HB.streaks(h, log, '2026-03-06').current, 2); /* the paused gap does not break it */
  assert.strictEqual(HB.setPaused(h, false, '2026-03-07'), h);
});
test('habit before its start date is not scheduled; daySummary counts only scheduled', () => {
  const a = H({ n: 'a', sd: '2026-03-20' }); const b = Object.assign({}, H({ n: 'b', sd: '2026-03-01' }), { id: 'h2' });
  const sm = HB.daySummary([a, b], { h2: [T0] }, T0);
  assert.deepStrictEqual([sm.scheduled, sm.done, sm.pct], [1, 1, 100]);
});

console.log('Phase 3: goals');
test('create / edit / validation', () => {
  const r = GL.makeGoal({ n: 'اقرأ 12 كتاب', type: 'long', target: 12, unit: 'كتاب', td: '2026-12-31' }, T0, 'g1');
  assert.ok(r.ok); assert.strictEqual(r.goal.type, 'long');
  assert.strictEqual(GL.makeGoal({ n: '' }, T0).ok, false);
  assert.strictEqual(GL.makeGoal({ n: 'x', target: -3 }, T0).ok, false);
  const e = GL.editGoal(r.goal, { n: 'جديد', target: 20 }); assert.ok(e.ok); assert.strictEqual(e.goal.id, 'g1'); assert.strictEqual(e.goal.target, 20);
});
test('progress from target/current, clamped 0..100', () => {
  let g = GL.makeGoal({ n: 'x', target: 10 }, T0, 'g1').goal;
  assert.strictEqual(GL.progress(g), 0);
  g = GL.setCurrent(g, 4).goal; assert.strictEqual(GL.progress(g), 40);
  g = GL.setCurrent(g, 25).goal; assert.strictEqual(GL.progress(g), 100);
  assert.strictEqual(GL.setCurrent(g, -1).ok, false); assert.strictEqual(GL.setCurrent(g, 'abc').ok, false);
});
test('goal without numeric target: manual percent', () => {
  let g = GL.makeGoal({ n: 'x' }, T0, 'g1').goal; assert.ok(!GL.isMeasurable(g));
  g = GL.setManual(g, 55).goal; assert.strictEqual(GL.progress(g), 55);
  assert.strictEqual(GL.setManual(g, 120).ok, false);
});
test('milestones drive progress, toggle, remove', () => {
  let g = GL.makeGoal({ n: 'x', pm: 'milestones' }, T0, 'g1').goal;
  g = GL.addMilestone(g, 'م1', 'a').goal; g = GL.addMilestone(g, 'م2', 'b').goal;
  assert.strictEqual(GL.progress(g), 0);
  g = GL.toggleMilestone(g, 'a', T0).goal; assert.strictEqual(GL.progress(g), 50);
  g = GL.toggleMilestone(g, 'a', T0).goal; assert.strictEqual(GL.progress(g), 0);
  g = GL.toggleMilestone(g, 'a', T0).goal; g = GL.removeMilestone(g, 'b'); assert.strictEqual(GL.progress(g), 100);
  assert.strictEqual(GL.addMilestone(g, '  ').ok, false);
});
test('complete, archive, reactivate; lists are separate', () => {
  const a = GL.makeGoal({ n: 'a' }, T0, 'a').goal, b = GL.makeGoal({ n: 'b' }, T0, 'b').goal, c = GL.makeGoal({ n: 'c' }, T0, 'c').goal;
  const gs = [a, GL.setStatus(b, 'completed', T0), GL.setStatus(c, 'archived', T0)];
  const gr = GL.group(gs); assert.deepStrictEqual([gr.active.length, gr.completed.length, gr.archived.length], [1, 1, 1]);
  assert.strictEqual(gs[1].doneAt, T0);
  assert.strictEqual(GL.setStatus(gs[2], 'active', T0).st, 'active');
  assert.strictEqual(GL.overall(gs).count, 1);
});
test('a passed target date does not complete the goal', () => {
  const g = GL.makeGoal({ n: 'x', target: 5, td: '2026-03-01' }, '2026-02-01', 'g1').goal;
  assert.ok(GL.isLate(g, '2026-04-01')); assert.strictEqual(g.st, 'active');
  assert.strictEqual(GL.group([g]).active.length, 1);
  assert.ok(!GL.isLate(GL.setStatus(g, 'completed', T0), '2026-04-01'));
});

console.log('Phase 3: recurring tasks');
const S1 = (r, sd, extra) => Object.assign({ id: 'r1', n: 'مهمة', r, sd, s: [] }, extra || {});
test('rule validation', () => {
  assert.ok(RC.validateRule({ t: 'daily' }) && RC.validateRule({ t: 'days', days: [1] }, 0));
  assert.ok(!RC.validateRule({ t: 'days', days: [] }) && !RC.validateRule({ t: 'daily', n: 0 }) && !RC.validateRule({ t: 'x' }) && !RC.validateRule(null));
});
test('daily / every n days', () => {
  assert.deepStrictEqual(RC.datesBetween(S1({ t: 'daily', n: 3 }, '2026-03-01'), '2026-03-01', '2026-03-10'), ['2026-03-01', '2026-03-04', '2026-03-07', '2026-03-10']);
});
test('weekly and selected weekdays', () => {
  assert.deepStrictEqual(RC.datesBetween(S1({ t: 'weekly' }, '2026-03-02'), '2026-03-01', '2026-03-24'), ['2026-03-02', '2026-03-09', '2026-03-16', '2026-03-23']);
  assert.deepStrictEqual(RC.datesBetween(S1({ t: 'days', days: [0, 4] }, '2026-03-01'), '2026-03-01', '2026-03-12'), ['2026-03-01', '2026-03-05', '2026-03-08', '2026-03-12']);
});
test('monthly: day 31 clamps to month end, year rollover', () => {
  assert.deepStrictEqual(RC.datesBetween(S1({ t: 'monthly' }, '2026-01-31'), '2026-01-01', '2026-04-30'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  assert.deepStrictEqual(RC.datesBetween(S1({ t: 'monthly' }, '2028-01-31'), '2028-02-01', '2028-02-29'), ['2028-02-29']);
  assert.deepStrictEqual(RC.datesBetween(S1({ t: 'monthly', n: 2 }, '2026-11-15'), '2026-11-01', '2027-03-31'), ['2026-11-15', '2027-01-15', '2027-03-15']);
});
test('materialize is idempotent and creates one task per date', () => {
  const s = [S1({ t: 'daily' }, '2026-03-08')];
  const a = RC.materialize(s, [], '2026-03-10'); assert.strictEqual(a.tasks.length, 4); /* 8,9,10 + next (11) */
  const t1 = a.tasks.filter(t => t.d <= '2026-03-10').length; assert.strictEqual(t1, 3);
  const b = RC.materialize(a.series, a.tasks, '2026-03-10'); assert.strictEqual(b.tasks.length, 0);
  const c = RC.materialize(s, a.tasks, '2026-03-10'); assert.strictEqual(c.tasks.length, 0); /* even with a stale series copy */
  assert.strictEqual(new Set(a.tasks.map(t => t.id)).size, a.tasks.length);
});
test('completing one occurrence does not complete the series or other occurrences', () => {
  const s = [S1({ t: 'daily' }, '2026-03-08')]; const a = RC.materialize(s, [], '2026-03-10');
  a.tasks[0].done = true; a.tasks[0].c = '2026-03-10';
  assert.strictEqual(a.tasks.filter(t => t.done).length, 1);
  const b = RC.materialize(a.series, a.tasks, '2026-03-11'); assert.ok(b.tasks.length >= 1);
  assert.ok(a.tasks[0].done); assert.strictEqual(s[0].done, undefined);
});
test('a deleted occurrence does not come back', () => {
  const s = [S1({ t: 'daily' }, '2026-03-08')]; const a = RC.materialize(s, [], '2026-03-10');
  const rest = a.tasks.filter(t => t.d !== '2026-03-09');
  const b = RC.materialize(a.series, rest, '2026-03-10'); assert.strictEqual(b.tasks.length, 0);
});
test('catch-up after a long absence is capped', () => {
  const a = RC.materialize([S1({ t: 'daily' }, '2025-01-01')], [], '2026-03-10');
  assert.ok(a.tasks.length <= RC.MAX_CATCHUP_DAYS + 2, String(a.tasks.length));
});
test('paused series creates nothing', () => {
  assert.strictEqual(RC.materialize([S1({ t: 'daily' }, '2026-03-01', { paused: true })], [], '2026-03-10').tasks.length, 0);
});
test('edit series: history and done occurrences untouched, future regenerated', () => {
  const s = S1({ t: 'daily' }, '2026-03-08'); const a = RC.materialize([s], [], '2026-03-10');
  const doneT = a.tasks.find(t => t.d === '2026-03-10'); doneT.done = true; doneT.c = '2026-03-10';
  const e = RC.applyEdit(a.series[0], { n: 'جديد', r: { t: 'weekly' } }, a.tasks, '2026-03-10');
  assert.ok(e.tasks.some(t => t.d === '2026-03-08' && t.n === 'مهمة'), 'old name kept in history');
  assert.ok(e.tasks.some(t => t.d === '2026-03-10' && t.done && t.n === 'مهمة'));
  assert.ok(!e.tasks.some(t => t.d === '2026-03-11'), 'future occurrence from old rule removed');
  const m = RC.materialize([e.series], e.tasks, '2026-03-10'); assert.ok(m.tasks.every(t => t.n === 'جديد'));
});
test('delete series keeps completed history', () => {
  const a = RC.materialize([S1({ t: 'daily' }, '2026-03-08')], [], '2026-03-10'); a.tasks[0].done = true;
  const r = RC.removeSeries(a.series, 'r1', a.tasks, '2026-03-10');
  assert.strictEqual(r.series.length, 0); assert.ok(r.tasks.some(t => t.done)); assert.ok(r.tasks.some(t => t.d < '2026-03-10'));
  assert.ok(!r.tasks.some(t => t.d >= '2026-03-10' && !t.done));
});
test('overdue logic and filters', () => {
  const T = [{ id: 'a', d: '2026-03-09', done: false }, { id: 'b', d: '2026-03-10', done: false }, { id: 'c', d: '2026-03-11', done: false },
    { id: 'd', d: '2026-03-01', done: true }, { id: 'e', d: '2026-03-02', done: false, x: true }, { id: 'f', d: '2026-03-11', done: false, rid: 'r1' }];
  assert.strictEqual(RC.overdueCount(T, '2026-03-10'), 1);
  const f = k => RC.filterTasks(T, k, '2026-03-10').map(t => t.id).join('');
  assert.strictEqual(f('today'), 'b'); assert.strictEqual(f('upcoming'), 'cf'); assert.strictEqual(f('overdue'), 'a');
  assert.strictEqual(f('completed'), 'ed'); assert.strictEqual(f('recurring'), 'f');
});
test('reschedule changes only the date; invalid date rejected', () => {
  const t = { id: 'a', n: 'x', d: '2026-03-09', done: false, s: [{ n: 'p', done: true }] };
  const n = RC.reschedule(t, '2026-03-12'); assert.strictEqual(n.d, '2026-03-12'); assert.deepStrictEqual(n.s, t.s); assert.strictEqual(t.d, '2026-03-09');
  assert.strictEqual(RC.reschedule(t, '2026-02-30'), null);
});

test('completed or cancelled tasks never get a late badge (legacy-shaped data, old dates)', () => {
  const today = '2026-12-02';
  const legacy = [{ id: '1', n: 'Gym', d: '2026-10-10', done: true, s: [] }, { id: '2', n: 'x', d: '2026-10-10', done: true, s: [{ n: 'a', done: true }] }, { id: '3', n: 'y', d: '2026-10-10', done: false, s: [], x: true }, { id: '4', n: 'z', d: '2026-10-10', done: false, s: [] }];
  assert.strictEqual(RC.dueBadge(legacy[0], today), null); assert.strictEqual(RC.dueBadge(legacy[1], today), null); assert.strictEqual(RC.dueBadge(legacy[2], today), null);
  assert.deepStrictEqual(RC.dueBadge(legacy[3], today), { kind: 'late', days: 53 });
  assert.strictEqual(RC.overdueCount(legacy, today), 1);
  assert.deepStrictEqual(RC.filterTasks(legacy, 'overdue', today).map(t => t.id), ['4']);
  assert.deepStrictEqual(RC.filterTasks(legacy, 'completed', today).map(t => t.id).sort(), ['1', '2', '3']);
  assert.strictEqual(RC.dueBadge({ id: '5', d: '2026-12-05', done: false }, today).kind, 'soon');
  assert.strictEqual(RC.dueBadge({ id: '6', d: today, done: false }, today), null);
});
test('migration keeps completed legacy tasks completed (done flag untouched, ids deduped only)', () => {
  const st = mkStorage(); st.m.set('dv_version', '1');
  st.m.set('dv_tasks', JSON.stringify([{ id: '7', n: 'Gym', d: '2026-10-10', done: true, s: [] }, { id: '7', n: 'Gym2', d: '2026-10-11', done: true, s: [] }]));
  assert.ok(MC.migrate(st).ok);
  const t = JSON.parse(st.getItem('dv_tasks')); assert.ok(t.every(x => x.done === true)); assert.strictEqual(RC.overdueCount(t, '2026-12-02'), 0);
});

console.log('Phase 3: data integrity');
function dataset() {
  const h = H({ n: 'عادة' }); const g = GL.makeGoal({ n: 'هدف', target: 5 }, T0, 'g1').goal;
  const a = RC.materialize([S1({ t: 'daily' }, '2026-03-08')], [], T0);
  return { habits: [h], hlog: { h1: [T0] }, goals: [g], rec: a.series, tasks: a.tasks };
}
test('validateData accepts good Phase 3 data and rejects bad data', () => {
  const d = dataset(), bad = (k, v) => { const e = []; MC.validateData(k, v, e); return e.length > 0; };
  for (const k of ['habits', 'hlog', 'goals', 'rec', 'tasks']) assert.ok(!bad(k, d[k]), k);
  assert.ok(bad('habits', [{ id: 'x' }])); assert.ok(bad('habits', 'no'));
  assert.ok(bad('hlog', { h1: ['nope'] })); assert.ok(bad('goals', [{ id: 'g', n: 'a', st: 'weird' }]));
  assert.ok(bad('rec', [{ id: 'r', n: 'a', r: { t: 'bad' }, sd: T0 }])); assert.ok(bad('goals', [null]));
});
test('backup round trip restores every Phase 3 section exactly', () => {
  const d = dataset(), a = mkStorage();
  for (const k of Object.keys(d)) a.setItem('dv_' + k, JSON.stringify(d[k]));
  const b1 = MC.buildBackup(a, new Date('2026-03-10T10:00:00Z'));
  assert.strictEqual(b1.backup_format, 4);
  const text = JSON.stringify(b1), v = MC.validateBackupText(text); assert.ok(v.ok, JSON.stringify(v.errors));
  const sm = MC.summarize(b1); assert.strictEqual(sm.habits, 1); assert.strictEqual(sm.goals, 1);
  const c = mkStorage(); const r = MC.importBackup(c, text); assert.ok(r.ok, JSON.stringify(r));
  for (const k of Object.keys(d)) assert.deepStrictEqual(JSON.parse(c.getItem('dv_' + k)), d[k], k);
});
test('restore replaces data and the safety copy can undo it, including Phase 3 keys', () => {
  const d = dataset(), a = mkStorage(); for (const k of Object.keys(d)) a.setItem('dv_' + k, JSON.stringify(d[k]));
  const text = JSON.stringify(MC.buildBackup(a));
  const c = mkStorage(); c.setItem('dv_habits', JSON.stringify([])); c.setItem('dv_goals', JSON.stringify([]));
  assert.ok(MC.importBackup(c, text).ok); assert.strictEqual(JSON.parse(c.getItem('dv_goals')).length, 1);
  const u = MC.restoreAutoBackup(c); assert.ok(u.ok, JSON.stringify(u));
  assert.deepStrictEqual(JSON.parse(c.getItem('dv_goals')), []); assert.deepStrictEqual(JSON.parse(c.getItem('dv_habits')), []);
});
test('invalid backups are rejected and change nothing', () => {
  const d = dataset(), a = mkStorage(); for (const k of Object.keys(d)) a.setItem('dv_' + k, JSON.stringify(d[k]));
  const b = MC.buildBackup(a); b.data.habits = [{ id: 'x' }];
  const c = mkStorage(); c.setItem('dv_goals', '[1]');
  const r = MC.importBackup(c, JSON.stringify(b)); assert.strictEqual(r.ok, false); assert.strictEqual(r.stage, 'validate');
  assert.strictEqual(c.getItem('dv_goals'), '[1]'); assert.strictEqual(MC.importBackup(c, '{not json').ok, false);
  const b2 = MC.buildBackup(a); delete b2.data.goals; assert.strictEqual(MC.importBackup(c, JSON.stringify(b2)).ok, false, 'format 4 requires all keys');
});
test('a format-3 backup (before Phase 3) still restores; new sections become empty', () => {
  const a = mkStorage(); a.setItem('dv_tasks', JSON.stringify([{ id: '1', n: 'قديمة', d: T0, done: false, s: [] }]));
  const b = MC.buildBackup(a); b.backup_format = 3; b.dv_version = 1; MC.BACKUP_KEYS_V3 && 0;
  for (const k of ['habits', 'hlog', 'goals', 'rec']) delete b.data[k];
  const c = mkStorage(); c.setItem('dv_goals', JSON.stringify(dataset().goals));
  const r = MC.importBackup(c, JSON.stringify(b)); assert.ok(r.ok, JSON.stringify(r));
  assert.strictEqual(JSON.parse(c.getItem('dv_tasks'))[0].n, 'قديمة'); assert.deepStrictEqual(JSON.parse(c.getItem('dv_goals')), []);
});
test('migration v1->v2: existing data kept, duplicate task ids made unique, new keys untouched', () => {
  const st = mkStorage(); st.m.set('dv_version', '1');
  st.m.set('dv_tasks', JSON.stringify([{ id: '5', n: 'a', d: T0, done: true, s: [] }, { id: '5', n: 'b', d: T0, done: false, s: [] }, { id: '6', n: 'c', d: T0, done: false, s: [] }]));
  st.m.set('dv_notes', JSON.stringify([{ x: 'ملاحظتي' }]));
  const r = MC.migrate(st); assert.ok(r.ok && r.migrated);
  const t = JSON.parse(st.getItem('dv_tasks')); assert.strictEqual(new Set(t.map(x => x.id)).size, 3);
  assert.strictEqual(t[0].id, '5'); assert.strictEqual(t[0].done, true); assert.strictEqual(t[1].n, 'b');
  assert.strictEqual(st.getItem('dv_notes'), JSON.stringify([{ x: 'ملاحظتي' }]));
  assert.strictEqual(st.getItem('dv_version'), String(MC.DV_VERSION)); assert.ok(st.getItem('dv_premigrate'));
  assert.deepStrictEqual(MC.migrate(st), { ok: true, migrated: false });
});
test('interrupted migration rolls back and leaves the old version so it can run again', () => {
  const st = mkStorage({ failKey: 'dv_version' }); st.m.set('dv_version', '1');
  const raw = JSON.stringify([{ id: '5', n: 'a', d: T0, done: false, s: [] }, { id: '5', n: 'b', d: T0, done: false, s: [] }]);
  st.m.set('dv_tasks', raw);
  const r = MC.migrate(st); assert.strictEqual(r.ok, false);
  assert.strictEqual(st.getItem('dv_tasks'), raw, 'tasks restored byte for byte'); assert.strictEqual(st.getItem('dv_version'), '1');
  const st2 = mkStorage({ failKey: 'dv_tasks' }); st2.m.set('dv_version', '1'); st2.m.set('dv_tasks', raw);
  const r2 = MC.migrate(st2); assert.strictEqual(r2.ok, false); assert.strictEqual(st2.getItem('dv_tasks'), raw); assert.strictEqual(st2.getItem('dv_version'), '1');
  st2.setItem = (k, v) => { st2.m.set(k, String(v)); }; assert.ok(MC.migrate(st2).ok, 'second run succeeds');
});
test('corrupt Phase 3 data on disk is reported by the loader, not silently lost', () => {
  const st = mkStorage(); st.m.set('dv_habits', '[{"id":"h');
  const r = MC.safeLoad(st, 'habits', []); assert.ok(r.corrupt); assert.deepStrictEqual(r.value, []); assert.strictEqual(st.getItem('dv_corrupt_habits'), '[{"id":"h');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) { console.log('Failed: ' + failures.join('; ')); process.exit(1); }
