// Masar Phase 4 tests (preferences, trends, priority). Run: node tests/phase4-tests.js
import assert from 'node:assert';
import * as MC from '../src/core/index.js';
const { PF, TR, HB, RC } = MC;
let pass = 0, fail = 0; const failures = [];
function test(name, fn) { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; failures.push(name); console.log('  FAIL ' + name + '\n       ' + (e && e.message)); } }
const habit = (id, sd) => HB.makeHabit({ n: 'عادة', fr: { t: 'daily' } }, sd || '2026-03-01', id).habit;
const rule = { t: 'daily' };

console.log('Phase 4: preferences');
test('sanitize gives full defaults for missing or garbage input', () => {
  for (const v of [null, undefined, 'x', 5, [], {}]) {
    const p = PF.sanitize(v);
    assert.strictEqual(p.motion, 'auto'); assert.strictEqual(p.confirmDelete, true);
    assert.deepStrictEqual(p.sections, { prayer: true, actions: true, habits: true, goals: true });
  }
});
test('sanitize repairs bad fields and keeps valid ones', () => {
  const p = PF.sanitize({ motion: 'fast', confirmDelete: false, sections: { goals: false, junk: 1, habits: 'no' } });
  assert.strictEqual(p.motion, 'auto'); assert.strictEqual(p.confirmDelete, false);
  assert.strictEqual(p.sections.goals, false); assert.strictEqual(p.sections.habits, true); assert.ok(!('junk' in p.sections));
  assert.strictEqual(PF.sanitize({ motion: 'reduce' }).motion, 'reduce');
});
test('toggleSection flips one section without mutating the input', () => {
  const a = PF.sanitize(null), b = PF.toggleSection(a, 'goals');
  assert.strictEqual(a.sections.goals, true); assert.strictEqual(b.sections.goals, false);
  assert.strictEqual(PF.toggleSection(b, 'goals').sections.goals, true);
  assert.deepStrictEqual(PF.toggleSection(a, 'nope'), a);
});
test('reducedMotion follows the setting or the OS', () => {
  assert.strictEqual(PF.reducedMotion(PF.sanitize(null), false), false);
  assert.strictEqual(PF.reducedMotion(PF.sanitize(null), true), true);
  assert.strictEqual(PF.reducedMotion(PF.sanitize({ motion: 'reduce' }), false), true);
});

console.log('Phase 4: trends');
test('weeklyTasks groups by Saturday week, prefers completion date, ignores cancelled and open', () => {
  const r = TR.weeklyTasks([{ done: true, c: '2026-03-10', d: '2026-03-01' }, { done: true, d: '2026-03-12' }, { done: false, d: '2026-03-12' }, { done: true, x: true, d: '2026-03-12' }], '2026-03-12', 2);
  assert.deepStrictEqual(r.map(x => [x.from, x.count, x.current]), [['2026-02-28', 0, false], ['2026-03-07', 2, true]]);
});
test('monthlyTasks crosses year boundary', () => {
  const r = TR.monthlyTasks([{ done: true, d: '2025-12-30' }, { done: true, d: '2026-01-02' }, { done: true, d: '2026-01-03' }], '2026-01-15', 3);
  assert.deepStrictEqual(r.map(x => [x.month, x.count]), [['2025-11', 0], ['2025-12', 1], ['2026-01', 2]]);
});
test('dailyTasks counts totals and done, excluding cancelled', () => {
  const r = TR.dailyTasks([{ done: true, d: '2026-03-12' }, { done: false, d: '2026-03-12' }, { x: true, d: '2026-03-12' }], '2026-03-12', 2);
  assert.deepStrictEqual(r[1], { date: '2026-03-12', total: 2, done: 1 }); assert.strictEqual(r[0].total, 0);
});
test('habitConsistency: rate and null rate when nothing was scheduled', () => {
  const h = habit('h1');
  assert.deepStrictEqual(TR.habitConsistency([h], { h1: ['2026-03-11'] }, '2026-03-12', 7)[0].rate, 14);
  const future = habit('h2', '2026-06-01');
  assert.strictEqual(TR.habitConsistency([future], {}, '2026-03-12', 7)[0].rate, null);
});
test('monthGrid: Saturday start, whole weeks, leap February', () => {
  const h = habit('h1', '2028-01-01');
  const g = TR.monthGrid(h, { h1: ['2028-02-10'] }, '2028-02', '2028-03-01');
  assert.strictEqual(g.length % 7, 0);
  assert.strictEqual(g.filter(c => c.inMonth).length, 29);
  assert.strictEqual(DUweekday(g[0].date), 6);
  assert.strictEqual(g.find(c => c.date === '2028-02-10').done, true);
  assert.strictEqual(TR.monthGrid(h, {}, '2027-02', '2028-03-01').filter(c => c.inMonth).length, 28);
});
function DUweekday(d) { return MC.DU.weekday(d); }
test('monthGrid marks future days and days before the habit existed', () => {
  const h = habit('h1', '2026-03-05');
  const g = TR.monthGrid(h, {}, '2026-03', '2026-03-10');
  assert.strictEqual(g.find(c => c.date === '2026-03-02').before, true);
  assert.strictEqual(g.find(c => c.date === '2026-03-20').future, true);
  assert.strictEqual(g.find(c => c.date === '2026-03-08').scheduled, true);
});
test('shiftMonth wraps years both ways', () => {
  assert.strictEqual(TR.shiftMonth('2026-12', 1), '2027-01'); assert.strictEqual(TR.shiftMonth('2026-01', -1), '2025-12');
  assert.strictEqual(TR.shiftMonth('2026-05', 0), '2026-05');
});

console.log('Phase 4: task priority');
test('backup validation accepts h/l priority and rejects anything else (tasks and series)', () => {
  const bad = (k, v) => { const e = []; MC.validateData(k, v, e); return e.length > 0; };
  const t = p => [{ id: 't1', n: 'a', d: '2026-03-10', done: false, p }];
  const s = p => [{ id: 's1', n: 'a', sd: '2026-03-10', r: rule, p }];
  for (const p of ['h', 'l', undefined]) { assert.ok(!bad('tasks', t(p)), 'task ' + p); assert.ok(!bad('rec', s(p)), 'series ' + p); }
  for (const p of ['x', 'high', 1, null]) { assert.ok(bad('tasks', t(p)), 'task ' + p); assert.ok(bad('rec', s(p)), 'series ' + p); }
});
test('urgencySort: date first, then priority, then time', () => {
  const l = [{ id: 'a', d: '2026-03-11', p: 'h' }, { id: 'b', d: '2026-03-10', p: 'l' }, { id: 'c', d: '2026-03-10' }, { id: 'd', d: '2026-03-10', p: 'h', t: '23:00' }, { id: 'e', d: '2026-03-10', p: 'h', t: '08:00' }];
  assert.deepStrictEqual(l.sort(RC.urgencySort).map(x => x.id), ['e', 'd', 'c', 'b', 'a']);
});
test('materialize copies series priority onto new occurrences', () => {
  const r = RC.materialize([{ id: 's1', n: 'x', sd: '2026-03-10', r: rule, p: 'h' }], [], '2026-03-10');
  assert.ok(r.tasks.length && r.tasks.every(t => t.p === 'h'));
});
test('applyEdit sets and clears priority on a series', () => {
  const s = { id: 's1', n: 'x', sd: '2026-03-10', r: rule, p: 'h' };
  assert.strictEqual(RC.applyEdit(s, { p: 'l' }, [], '2026-03-10').series.p, 'l');
  assert.ok(!('p' in RC.applyEdit(s, { p: null }, [], '2026-03-10').series));
});
test('backup round trip keeps priority', () => {
  const d = { tasks: [{ id: 't1', n: 'a', d: '2026-03-10', done: false, p: 'h' }], rec: [{ id: 's1', n: 'a', sd: '2026-03-10', r: rule, p: 'l' }] };
  const m = new Map(); const st = { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
  for (const k of Object.keys(d)) st.setItem('dv_' + k, JSON.stringify(d[k]));
  const b = JSON.parse(JSON.stringify(MC.buildBackup(st)));
  const v = MC.validateBackup(b); assert.ok(v.ok, JSON.stringify(v.errors || v));
  assert.strictEqual(b.data.tasks[0].p, 'h'); assert.strictEqual(b.data.rec[0].p, 'l');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) { console.log('Failed: ' + failures.join('; ')); process.exit(1); }
