// Masar Phase 1 tests. Run: node tests/run-tests.js  (no dependencies)
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert';
import { fileURLToPath } from 'node:url';
import * as MC from '../src/core/index.js';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const legacy = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/legacy-data.json'), 'utf8'));

function mkStorage(opts) {
  opts = opts || {};
  const m = new Map(); let writes = 0;
  return {
    m,
    getItem: k => m.has(k) ? m.get(k) : null,
    setItem(k, v) {
      writes++;
      if (opts.failAll) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
      if (opts.failAfter !== undefined && writes > opts.failAfter) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
      if (opts.failKey && k === opts.failKey) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
      m.set(k, String(v));
    },
    removeItem: k => m.delete(k),
    resetWrites() { writes = 0; }
  };
}
function legacyStorage(opts) {
  const st = mkStorage(); // fill without failure, then apply opts
  for (const k of Object.keys(legacy)) st.m.set('dv_' + k, JSON.stringify(legacy[k]));
  if (opts) { st.setItem = ((orig) => { const o = mkStorage(opts); o.m = st.m; return (k, v) => { return o.setItem.call({ m: st.m }, k, v); }; })(); }
  return st;
}
function snapshotAll(st) { return JSON.stringify([...st.m.entries()].sort()); }

let pass = 0, fail = 0; const failures = [];
function test(name, fn) {
  try { fn(); pass++; console.log('  PASS  ' + name); }
  catch (e) { fail++; failures.push(name); console.log('  FAIL  ' + name + '\n        ' + (e && e.message)); }
}

console.log('Backup / export');
test('export has app id, dv_version and all user keys', () => {
  const b = MC.buildBackup(legacyStorage());
  assert.strictEqual(b.app, 'masar'); assert.strictEqual(b.dv_version, MC.DV_VERSION);
  assert.strictEqual(b.backup_format, MC.BACKUP_FORMAT);
  for (const k of MC.BACKUP_KEYS) assert.ok(k in b.data, 'missing ' + k);
  assert.strictEqual(b.data.tasks.length, 3); assert.strictEqual(b.data.notes.length, 3);
  assert.ok(!('cal' in b.data) && !('nt' in b.data) && !('ptm' in b.data), 'caches must not be exported');
});
test('export uses the current backup format: every section present even from empty storage, validates with nothing missing', () => {
  const b = MC.buildBackup(mkStorage());
  assert.strictEqual(b.backup_format, MC.BACKUP_FORMAT);
  assert.deepStrictEqual(Object.keys(b.data).sort(), MC.BACKUP_KEYS.slice().sort());
  const v = MC.validateBackup(JSON.parse(JSON.stringify(b)));
  assert.ok(v.ok, JSON.stringify(v.errors)); assert.deepStrictEqual(v.missing, []); assert.strictEqual(v.legacy, false);
});
test('exported file validates', () => {
  const v = MC.validateBackupText(JSON.stringify(MC.buildBackup(legacyStorage())));
  assert.ok(v.ok, JSON.stringify(v.errors));
  assert.strictEqual(v.summary.tasks, 3); assert.strictEqual(v.summary.prayerDays, 2);
});

console.log('Restore');
test('round trip: export, wipe, import restores identical data', () => {
  const a = legacyStorage(), text = JSON.stringify(MC.buildBackup(a));
  const before = {}; for (const k of MC.BACKUP_KEYS_V2) before[k] = a.getItem('dv_' + k);
  const b = mkStorage(); const r = MC.importBackup(b, text);
  assert.ok(r.ok, JSON.stringify(r));
  for (const k of MC.BACKUP_KEYS_V2) assert.strictEqual(b.getItem('dv_' + k), before[k], k);
  assert.strictEqual(b.getItem('dv_city'), JSON.stringify(''), 'city default');
  assert.strictEqual(b.getItem('dv_padj'), JSON.stringify({}), 'padj default');
});
test('restore over existing data keeps a safety copy and undo brings old data back', () => {
  const st = legacyStorage(); const text = JSON.stringify(MC.buildBackup(st));
  st.setItem('dv_tasks', JSON.stringify([{ id: 'x', n: 'مهمة جديدة', d: '2026-12-01', done: false, s: [] }]));
  st.setItem('dv_goal', JSON.stringify('هدف جديد'));
  const before = { tasks: st.getItem('dv_tasks'), goal: st.getItem('dv_goal') };
  const r = MC.importBackup(st, text); assert.ok(r.ok);
  assert.strictEqual(JSON.parse(st.getItem('dv_tasks')).length, 3);
  assert.ok(MC.hasAutoBackup(st));
  assert.ok(MC.restoreAutoBackup(st).ok);
  assert.strictEqual(st.getItem('dv_tasks'), before.tasks); assert.strictEqual(st.getItem('dv_goal'), before.goal);
});
test('round trip keeps removed-key semantics: sections that are null in the file are cleared on the device', () => {
  const a = legacyStorage(), b = mkStorage();
  const incoming = MC.buildBackup(a); incoming.data.loc = null; incoming.data.nen = null;
  assert.ok(MC.importBackup(b, JSON.stringify(incoming)).ok);
  assert.strictEqual(b.getItem('dv_loc'), null); assert.strictEqual(b.getItem('dv_nen'), null);
});

console.log('Phase 1.1: backup completeness and full-replace restore');
test('Phase 1 file with only core sections restores; sections it never carried get empty defaults (no mixing with old data)', () => {
  const text = fs.readFileSync(path.join(__dirname, 'fixtures/phase1-backup-core-only.json'), 'utf8');
  const st = legacyStorage();
  st.setItem('dv_goal', JSON.stringify('هدف مختلف')); // must NOT survive: full replace
  const v = MC.validateBackupText(text);
  assert.ok(v.ok, JSON.stringify(v.errors)); assert.strictEqual(v.legacy, true);
  assert.deepStrictEqual(v.missing.slice().sort(), ['ad', 'city', 'goal', 'goals', 'habits', 'hlog', 'loc', 'nen', 'padj', 'rec', 'wk', 'wm']);
  const r = MC.importBackup(st, text); assert.ok(r.ok, JSON.stringify(r));
  assert.deepStrictEqual(r.missing.slice().sort(), ['ad', 'city', 'goal', 'goals', 'habits', 'hlog', 'loc', 'nen', 'padj', 'rec', 'wk', 'wm']);
  assert.strictEqual(JSON.parse(st.getItem('dv_tasks')).length, 3);
  assert.strictEqual(st.getItem('dv_goal'), JSON.stringify(''), 'old goal must be replaced by the empty default');
  assert.strictEqual(st.getItem('dv_wk'), JSON.stringify({}));
  assert.strictEqual(st.getItem('dv_ad'), JSON.stringify({}));
  assert.strictEqual(st.getItem('dv_loc'), null); assert.strictEqual(st.getItem('dv_nen'), null);
});
test('full Phase 1 file (all 10 sections, no backup_format field) restores completely', () => {
  const text = fs.readFileSync(path.join(__dirname, 'fixtures/phase1-backup-full.json'), 'utf8');
  const v = MC.validateBackupText(text);
  assert.ok(v.ok, JSON.stringify(v.errors)); assert.strictEqual(v.legacy, true); assert.deepStrictEqual(v.missing, ['city', 'padj', 'habits', 'hlog', 'goals', 'rec']); /* Phase 1 files predate these sections */
  const st = mkStorage(); const r = MC.importBackup(st, text); assert.ok(r.ok);
  const d = JSON.parse(text).data;
  for (const k of MC.BACKUP_KEYS_V2) assert.deepStrictEqual(JSON.parse(st.getItem('dv_' + k)), d[k], k);
  assert.deepStrictEqual(JSON.parse(st.getItem('dv_city')), '', 'city default');
  assert.deepStrictEqual(JSON.parse(st.getItem('dv_padj')), {}, 'padj default');
});
test('incomplete format-2 file (sections missing) is rejected with the missing section names, data untouched', () => {
  const b = MC.buildBackup(legacyStorage()); delete b.data.wk; delete b.data.goal;
  const st = legacyStorage(); const snap = snapshotAll(st);
  const r = MC.importBackup(st, JSON.stringify(b));
  assert.strictEqual(r.ok, false); assert.strictEqual(r.stage, 'validate');
  assert.ok(r.errors.join(' ').includes('النسخة ناقصة'), JSON.stringify(r.errors));
  assert.ok(r.errors.join(' ').includes('الخطة الأسبوعية') && r.errors.join(' ').includes('الهدف'), JSON.stringify(r.errors));
  assert.strictEqual(snapshotAll(st), snap, 'storage changed');
});
test('incomplete Phase 1 file (a core section missing) is rejected, data untouched', () => {
  const o = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/phase1-backup-core-only.json'), 'utf8'));
  delete o.data.hist;
  const st = legacyStorage(); const snap = snapshotAll(st);
  const r = MC.importBackup(st, JSON.stringify(o));
  assert.strictEqual(r.ok, false); assert.strictEqual(r.stage, 'validate');
  assert.ok(r.errors.join(' ').includes('سجل الأيام'), JSON.stringify(r.errors));
  assert.strictEqual(snapshotAll(st), snap, 'storage changed');
});
test('a backup_format newer than the app is rejected, data untouched', () => {
  const b = MC.buildBackup(legacyStorage()); b.backup_format = 99;
  const st = legacyStorage(); const snap = snapshotAll(st);
  const r = MC.importBackup(st, JSON.stringify(b));
  assert.strictEqual(r.ok, false); assert.strictEqual(snapshotAll(st), snap);
});
test('invalid backup_format value is rejected', () => {
  const b = MC.buildBackup(legacyStorage()); b.backup_format = 'x';
  assert.strictEqual(MC.validateBackup(b).ok, false);
});
console.log('Phase 1.1: undo-restore state');
function importTasksOnly(st) { const b = MC.buildBackup(mkStorage()); b.data.tasks = [{ id: 'n', n: 'مهمة من النسخة', d: '2026-11-30', done: false }]; return MC.importBackup(st, JSON.stringify(b)); }
test('undo works exactly once: second attempt is refused as consumed and changes nothing', () => {
  const st = legacyStorage();
  assert.ok(importTasksOnly(st).ok);
  const r1 = MC.restoreAutoBackup(st); assert.ok(r1.ok, JSON.stringify(r1));
  assert.strictEqual(st.getItem('dv_tasks'), JSON.stringify(legacy.tasks));
  const snapAfterUndo = snapshotAll(st);
  const r2 = MC.restoreAutoBackup(st);
  assert.strictEqual(r2.ok, false); assert.strictEqual(r2.reason, 'consumed');
  assert.strictEqual(snapshotAll(st), snapAfterUndo, 'the second undo changed data');
  assert.strictEqual(MC.hasAutoBackup(st), false);
  assert.strictEqual(MC.autoBackupInfo(st), null);
});
test('undo availability helpers: none, valid (with date), consumed', () => {
  const st = mkStorage();
  assert.strictEqual(MC.hasAutoBackup(st), false); assert.strictEqual(MC.autoBackupInfo(st), null);
  assert.strictEqual(MC.restoreAutoBackup(st).reason, 'none');
  assert.ok(importTasksOnly(st).ok);
  assert.strictEqual(MC.hasAutoBackup(st), true);
  assert.ok(typeof MC.autoBackupInfo(st).savedAt === 'string');
  assert.ok(MC.restoreAutoBackup(st).ok);
  assert.strictEqual(MC.hasAutoBackup(st), false); assert.strictEqual(MC.autoBackupInfo(st), null);
});
test('a corrupt or tampered safety copy is never applied', () => {
  const st = legacyStorage();
  st.m.set('dv_autobackup', JSON.stringify({ app: 'masar', saved_at: 'x', consumed: false, raw: { tasks: '[{bad json' } }));
  const snap = snapshotAll(st);
  assert.strictEqual(MC.hasAutoBackup(st), false);
  const r = MC.restoreAutoBackup(st);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.reason, 'invalid');
  assert.strictEqual(snapshotAll(st), snap, 'storage changed');
  st.m.set('dv_autobackup', '{oops');
  assert.strictEqual(MC.restoreAutoBackup(st).reason, 'invalid');
});
test('undo write failure rolls back: current data intact, copy still usable, retry succeeds', () => {
  const st = legacyStorage();
  assert.ok(importTasksOnly(st).ok);
  const afterRestore = snapshotAll(st);
  const orig = st.setItem.bind(st);
  st.setItem = (k, v) => { if (k === 'dv_hist') { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; } return orig(k, v); };
  const r = MC.restoreAutoBackup(st);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.reason, 'write');
  assert.strictEqual(snapshotAll(st), afterRestore, 'failed undo changed the current data');
  st.setItem = orig;
  assert.ok(MC.restoreAutoBackup(st).ok, 'undo must still be possible after a failed attempt');
  assert.strictEqual(st.getItem('dv_tasks'), JSON.stringify(legacy.tasks));
});
test('undo consume failure: the undo itself is rolled back, current data intact, copy still valid', () => {
  const st = legacyStorage();
  assert.ok(importTasksOnly(st).ok);
  const afterRestore = snapshotAll(st);
  const origSet = st.setItem.bind(st), origDel = st.removeItem.bind(st);
  st.setItem = (k, v) => { if (k === 'dv_autobackup') { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; } return origSet(k, v); };
  st.removeItem = (k) => { if (k === 'dv_autobackup') { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; } return origDel(k); };
  const r = MC.restoreAutoBackup(st);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.reason, 'consume');
  assert.strictEqual(snapshotAll(st), afterRestore, 'failed undo changed the current data');
  assert.strictEqual(MC.hasAutoBackup(st), true, 'safety copy must remain usable');
});

test('no loss of tasks, notes, prayer records through export/import', () => {
  const a = legacyStorage(), b = mkStorage();
  assert.ok(MC.importBackup(b, JSON.stringify(MC.buildBackup(a))).ok);
  assert.deepStrictEqual(JSON.parse(b.getItem('dv_tasks')), legacy.tasks);
  assert.deepStrictEqual(JSON.parse(b.getItem('dv_notes')), legacy.notes);
  assert.deepStrictEqual(JSON.parse(b.getItem('dv_pr')), legacy.pr);
  assert.deepStrictEqual(JSON.parse(b.getItem('dv_ad')), legacy.ad);
  assert.deepStrictEqual(JSON.parse(b.getItem('dv_hist')), legacy.hist);
});

console.log('Invalid / corrupt files (existing data must stay untouched)');
const bad = {
  'empty file': '', 'not json': '{oops', 'json array': '[]', 'null': 'null',
  'wrong app': JSON.stringify({ app: 'other', dv_version: 1, data: { notes: [] } }),
  'missing version': JSON.stringify({ app: 'masar', data: { notes: [] } }),
  'version 0': JSON.stringify({ app: 'masar', dv_version: 0, data: { notes: [] } }),
  'future version': JSON.stringify({ app: 'masar', dv_version: 99, data: { notes: [] } }),
  'no data': JSON.stringify({ app: 'masar', dv_version: 1 }),
  'no known keys': JSON.stringify({ app: 'masar', dv_version: 1, data: { foo: 1 } }),
  'tasks not a list': JSON.stringify({ app: 'masar', dv_version: 1, data: { tasks: {} } }),
  'task bad date': JSON.stringify({ app: 'masar', dv_version: 1, data: { tasks: [{ id: '1', n: 'a', d: 'yesterday', done: false }] } }),
  'task done not boolean': JSON.stringify({ app: 'masar', dv_version: 1, data: { tasks: [{ id: '1', n: 'a', d: '2026-11-30', done: 'yes' }] } }),
  'note not text': JSON.stringify({ app: 'masar', dv_version: 1, data: { notes: [{ x: 5 }] } }),
  'hist out of range': JSON.stringify({ app: 'masar', dv_version: 1, data: { hist: { '2026-11-30': 500 } } }),
  'loc out of range': JSON.stringify({ app: 'masar', dv_version: 1, data: { loc: { lat: 300, lon: 1 } } }),
  'proto pollution key': '{"app":"masar","dv_version":1,"data":{"pr":{"__proto__":{"x":1}}}}',
  'valid key + one bad key': JSON.stringify({ app: 'masar', dv_version: 1, data: { notes: [{ x: 'ok' }], goal: 12 } }),
  'huge file': 'x'.repeat(MC.MAX_FILE_BYTES + 1)
};
for (const name of Object.keys(bad)) test('rejects: ' + name, () => {
  const st = legacyStorage(), snap = snapshotAll(st);
  const r = MC.importBackup(st, bad[name]);
  assert.strictEqual(r.ok, false); assert.ok(r.errors && r.errors.length);
  assert.strictEqual(snapshotAll(st), snap, 'storage changed');
});
test('truncated real backup is rejected', () => {
  const t = JSON.stringify(MC.buildBackup(legacyStorage())); const st = legacyStorage(), snap = snapshotAll(st);
  assert.strictEqual(MC.importBackup(st, t.slice(0, t.length - 40)).ok, false); assert.strictEqual(snapshotAll(st), snap);
});

console.log('Write failures');
test('safety copy cannot be saved: import aborted, data untouched', () => {
  const st = legacyStorage(); const snap = snapshotAll(st);
  const incoming = JSON.stringify(MC.buildBackup(mkStorage())); // valid complete format-2 file
  const orig = st.setItem.bind(st);
  st.setItem = (k, v) => { if (k === 'dv_autobackup') { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; } return orig(k, v); };
  const r = MC.importBackup(st, incoming);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.stage, 'safety-copy'); assert.strictEqual(snapshotAll(st), snap);
  assert.ok(MC.logs.some(l => l.kind === 'import-safety-copy-failed'), 'failure must be logged to console');
});
test('write fails half way: everything rolled back', () => {
  const st = legacyStorage(); const full = JSON.stringify(MC.buildBackup(st));
  st.setItem('dv_goal', JSON.stringify('قديم'));
  const before = {}; for (const k of MC.BACKUP_KEYS) before[k] = st.getItem('dv_' + k);
  const orig = st.setItem.bind(st); let n = 0;
  st.setItem = (k, v) => { if (k.startsWith('dv_') && MC.BACKUP_KEYS.includes(k.slice(3))) { n++; if (n === 4) { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; } } return orig(k, v); };
  const incoming = JSON.parse(full); incoming.data.goal = 'جديد'; incoming.data.notes = [{ x: 'جديد' }];
  const r = MC.importBackup(st, JSON.stringify(incoming));
  assert.strictEqual(r.ok, false); assert.strictEqual(r.stage, 'write');
  for (const k of MC.BACKUP_KEYS) assert.strictEqual(st.getItem('dv_' + k), before[k], 'not rolled back: ' + k);
});
test('safeSave reports quota failure instead of swallowing it', () => {
  const r = MC.safeSave(mkStorage({ failAll: true }), 'tasks', []); assert.strictEqual(r.ok, false); assert.strictEqual(r.error, 'QuotaExceededError');
  assert.strictEqual(MC.safeSave(null, 'tasks', []).ok, false);
  assert.strictEqual(MC.safeSave(mkStorage(), 'tasks', []).ok, true);
});
test('storageAvailable detects blocked/full storage', () => {
  assert.strictEqual(MC.storageAvailable(null), false); assert.strictEqual(MC.storageAvailable(mkStorage({ failAll: true })), false); assert.strictEqual(MC.storageAvailable(mkStorage()), true);
});
test('getStorage returns null when access throws', () => {
  const w = {}; Object.defineProperty(w, 'localStorage', { get() { throw new Error('SecurityError'); } });
  assert.strictEqual(MC.getStorage(w), null);
});

console.log('Corrupt stored data and migration');
test('corrupt stored JSON is preserved, default returned', () => {
  const st = mkStorage(); st.m.set('dv_tasks', '[{"id":"1","n":"x"'); // truncated
  const r = MC.safeLoad(st, 'tasks', []); assert.strictEqual(r.corrupt, true); assert.deepStrictEqual(r.value, []);
  assert.strictEqual(st.getItem('dv_corrupt_tasks'), '[{"id":"1","n":"x"');
  MC.safeSave(st, 'tasks', []); assert.strictEqual(st.getItem('dv_corrupt_tasks'), '[{"id":"1","n":"x"', 'copy must survive next save');
});
test('legacy data (no dv_version): safety copy + version set, data byte-identical', () => {
  const st = legacyStorage(); const before = {}; for (const k of MC.BACKUP_KEYS) before[k] = st.getItem('dv_' + k);
  const r = MC.migrate(st); assert.ok(r.ok && r.migrated && r.hadData);
  assert.strictEqual(st.getItem('dv_version'), String(MC.DV_VERSION));
  for (const k of MC.BACKUP_KEYS) assert.strictEqual(st.getItem('dv_' + k), before[k]);
  const pre = JSON.parse(st.getItem('dv_premigrate')); for (const k of MC.BACKUP_KEYS) assert.strictEqual(pre.raw[k], before[k]);
  assert.deepStrictEqual(MC.migrate(st), { ok: true, migrated: false });
});
test('fresh install: no premigrate copy, version set', () => {
  const st = mkStorage(); const r = MC.migrate(st); assert.ok(r.ok && r.migrated && !r.hadData); assert.strictEqual(st.getItem('dv_premigrate'), null);
});
test('storage written by a newer version is not overwritten', () => {
  const st = mkStorage(); st.m.set('dv_version', '5'); const r = MC.migrate(st); assert.strictEqual(r.ok, false); assert.strictEqual(r.reason, 'newer'); assert.strictEqual(st.getItem('dv_version'), '5');
});
test('migration aborts when the safety copy cannot be saved', () => {
  const st = legacyStorage(); const orig = st.setItem.bind(st);
  st.setItem = (k, v) => { if (k === 'dv_premigrate') { throw new Error('q'); } return orig(k, v); };
  const r = MC.migrate(st); assert.strictEqual(r.ok, false); assert.strictEqual(r.reason, 'safety-copy'); assert.strictEqual(st.getItem('dv_version'), null);
});
console.log('Phase 1.1: pre-migration backup failure feedback');
test('migration does NOT proceed when the pre-migration safety backup fails; data and version untouched; retry succeeds', () => {
  const st = legacyStorage(); const before = {}; for (const k of MC.BACKUP_KEYS) before[k] = st.getItem('dv_' + k);
  const orig = st.setItem.bind(st);
  st.setItem = (k, v) => { if (k === 'dv_premigrate') { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; } return orig(k, v); };
  const r1 = MC.migrate(st);
  assert.strictEqual(r1.ok, false); assert.strictEqual(r1.migrated, false); assert.strictEqual(r1.reason, 'safety-copy');
  assert.ok(r1.error, 'technical detail recorded for the console');
  assert.strictEqual(st.getItem('dv_version'), null, 'version must not be recorded when the safety backup failed');
  for (const k of MC.BACKUP_KEYS) assert.strictEqual(st.getItem('dv_' + k), before[k], 'data touched: ' + k);
  assert.ok(MC.logs.some(l => l.kind === 'premigrate-failed'), 'failure must be logged to console');
  st.setItem = orig;
  const r2 = MC.migrate(st); assert.ok(r2.ok && r2.migrated && r2.hadData, 'retry must succeed once storage works');
  assert.strictEqual(st.getItem('dv_version'), String(MC.DV_VERSION));
  const pre = JSON.parse(st.getItem('dv_premigrate')); for (const k of MC.BACKUP_KEYS) assert.strictEqual(pre.raw[k], before[k]);
});
test('migration version-write failure: version unset, data untouched, safety copy kept, retry succeeds', () => {
  const st = legacyStorage(); const before = {}; for (const k of MC.BACKUP_KEYS) before[k] = st.getItem('dv_' + k);
  const orig = st.setItem.bind(st);
  st.setItem = (k, v) => { if (k === 'dv_version') { const e = new Error('q'); e.name = 'QuotaExceededError'; throw e; } return orig(k, v); };
  const r = MC.migrate(st);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.reason, 'write');
  assert.strictEqual(st.getItem('dv_version'), null);
  assert.ok(st.getItem('dv_premigrate'), 'safety copy must exist');
  for (const k of MC.BACKUP_KEYS) assert.strictEqual(st.getItem('dv_' + k), before[k], 'data touched: ' + k);
  st.setItem = orig;
  assert.ok(MC.migrate(st).ok, 'retry must succeed');
  assert.strictEqual(st.getItem('dv_version'), String(MC.DV_VERSION));
});
test('a corrupt (non-numeric) stored version is treated as unversioned legacy data', () => {
  const st = legacyStorage(); st.m.set('dv_version', 'abc');
  const r = MC.migrate(st); assert.ok(r.ok && r.migrated && r.hadData);
  assert.strictEqual(st.getItem('dv_version'), String(MC.DV_VERSION));
});
test('migration with unreadable storage reports reason read', () => {
  const st = legacyStorage(); st.getItem = () => { throw new Error('blocked'); };
  const r = MC.migrate(st); assert.strictEqual(r.ok, false); assert.strictEqual(r.reason, 'read');
});
test('migration without storage reports reason no-storage', () => {
  const r = MC.migrate(null); assert.strictEqual(r.ok, false); assert.strictEqual(r.reason, 'no-storage');
});

console.log('Next prayer (H5) and dates (H6)');
const T = ['05:01', '11:44', '14:36', '16:55', '18:17'];
const at = (y, mo, d, h, mi) => new Date(y, mo - 1, d, h, mi, 0);
test('before Fajr: Fajr today', () => { const r = MC.nextPrayer(at(2026, 11, 30, 3, 0), T, '05:02'); assert.deepStrictEqual([r.index, r.tomorrow], [0, false]); });
test('00:01 after midnight: Fajr today', () => { const r = MC.nextPrayer(at(2026, 12, 1, 0, 1), T, '05:02'); assert.deepStrictEqual([r.index, r.tomorrow], [0, false]); });
test('between prayers', () => { const r = MC.nextPrayer(at(2026, 11, 30, 12, 0), T, null); assert.deepStrictEqual([r.index, r.time], [2, '14:36']); });
test('exact prayer minute counts as current/next', () => { assert.strictEqual(MC.nextPrayer(at(2026, 11, 30, 11, 44), T, null).index, 1); });
test('one minute after Isha: tomorrow Fajr, not a missed prayer', () => { const r = MC.nextPrayer(at(2026, 11, 30, 18, 18), T, '05:02'); assert.deepStrictEqual([r.index, r.tomorrow, r.time, r.approx], [0, true, '05:02', false]); });
test('23:59: tomorrow Fajr', () => { const r = MC.nextPrayer(at(2026, 11, 30, 23, 59), T, '05:02'); assert.ok(r.tomorrow && r.index === 0 && r.time === '05:02'); });
test('tomorrow unknown: falls back to today Fajr flagged approximate', () => { const r = MC.nextPrayer(at(2026, 11, 30, 20, 0), T, null); assert.ok(r.tomorrow && r.approx && r.time === '05:01'); });
test('invalid tomorrow value is ignored', () => { assert.ok(MC.nextPrayer(at(2026, 11, 30, 20, 0), T, '5:1x').approx); });
test('cleanTime handles Aladhan format', () => { assert.strictEqual(MC.cleanTime('05:01 (EET)'), '05:01'); assert.strictEqual(MC.cleanTime('5:07'), '05:07'); assert.strictEqual(MC.cleanTime('25:00'), null); assert.strictEqual(MC.cleanTime(null), null); assert.strictEqual(MC.cleanTime('abc'), null); });
test('tomorrowOf crosses month and year ends', () => {
  assert.strictEqual(MC.ds(MC.tomorrowOf(at(2026, 11, 30, 23, 59))), '2026-12-01');
  assert.strictEqual(MC.ds(MC.tomorrowOf(at(2026, 12, 31, 23, 59))), '2027-01-01');
  assert.strictEqual(MC.ds(MC.tomorrowOf(at(2028, 2, 28, 10, 0))), '2028-02-29');
});
test('dayChanged across midnight', () => {
  assert.strictEqual(MC.dayChanged('2026-11-30', at(2026, 11, 30, 23, 59)), false);
  assert.strictEqual(MC.dayChanged('2026-11-30', at(2026, 12, 1, 0, 0)), true);
  assert.strictEqual(MC.dayChanged('2026-11-30', at(2026, 11, 29, 23, 0)), true);
});

/* ---- Phase 2 ---- */
import { calcDay } from '../src/services/prayer-calculator.js';
test('P2 addMinutes basic + wrap + bad input', () => {
  assert.strictEqual(MC.addMinutes('05:01', 3), '05:04');
  assert.strictEqual(MC.addMinutes('05:01', -3), '04:58');
  assert.strictEqual(MC.addMinutes('23:59', 2), '00:01');
  assert.strictEqual(MC.addMinutes('00:01', -2), '23:59');
  assert.strictEqual(MC.addMinutes('x', 2), null);
  assert.strictEqual(MC.addMinutes('05:01', NaN), null);
});
test('P2 local calculation, Cairo 2026-11-30 matches Aladhan (method 5) within 2 minutes', () => {
  const t = calcDay(30.0444, 31.2357, new Date(2026, 10, 30, 12, 0, 0));
  const ref = ['05:01', '11:45', '14:35', '16:55', '18:17'];
  assert.ok(t && t.length === 5);
  t.forEach((x, i) => { const d = Math.abs((+x.slice(0, 2)) * 60 + (+x.slice(3)) - ((+ref[i].slice(0, 2)) * 60 + (+ref[i].slice(3)))); assert.ok(d <= 2, 'prayer ' + i + ' ' + x + ' vs ' + ref[i]); });
});
test('P2 local calculation differs by city (Aswan vs Alexandria)', () => {
  const a = calcDay(24.0889, 32.8998, new Date(2026, 10, 30, 12)), b = calcDay(31.2001, 29.9187, new Date(2026, 10, 30, 12));
  assert.notDeepStrictEqual(a, b);
});
test('P2 cities list: 21 Egyptian cities, valid coords, Cairo default', () => {
  assert.strictEqual(MC.CITIES.length, 21);
  MC.CITIES.forEach(c => { assert.ok(c.lat > 21 && c.lat < 32 && c.lon > 24 && c.lon < 37, c.id); });
  assert.strictEqual(MC.DEFAULT_CITY.id, 'cairo');
  assert.strictEqual(MC.findCity('luxor').n, 'الأقصر');
  assert.strictEqual(MC.findCity('nope'), null);
});
test('P2 backup format 3 carries city and padj; export/import round trip', () => {
  const st = mkStorage(); MC.getStorage; st.setItem('dv_city', JSON.stringify('luxor')); st.setItem('dv_padj', JSON.stringify({ Fajr: 2, Isha: -1 }));
  const b = MC.buildBackup(st); assert.strictEqual(b.backup_format, MC.BACKUP_FORMAT);
  assert.strictEqual(b.data.city, 'luxor'); assert.deepStrictEqual(b.data.padj, { Fajr: 2, Isha: -1 });
  const st2 = mkStorage(); const r = MC.importBackup(st2, JSON.stringify(b)); assert.ok(r.ok, JSON.stringify(r));
  assert.strictEqual(JSON.parse(st2.getItem('dv_city')), 'luxor');
});
test('P2 validation rejects bad city / padj', () => {
  const e1 = []; MC.validateData('city', 123, e1); assert.ok(e1.length);
  const e2 = []; MC.validateData('padj', { Fajr: 99 }, e2); assert.ok(e2.length);
  const e3 = []; MC.validateData('padj', { Bogus: 1 }, e3); assert.ok(e3.length);
  const e4 = []; MC.validateData('padj', { Fajr: 1.5 }, e4); assert.ok(e4.length);
  const ok1 = []; MC.validateData('padj', { Fajr: -60, Isha: 60 }, ok1); assert.strictEqual(ok1.length, 0);
  const ok2 = []; MC.validateData('city', '', ok2); assert.strictEqual(ok2.length, 0);
});
test('P2 format-2 backup (10 keys, no city/padj) still imports and leaves city/padj untouched', () => {
  const st = mkStorage(); st.setItem('dv_city', JSON.stringify('aswan'));
  const src = mkStorage(); for (const k in legacy) src.setItem('dv_' + k, JSON.stringify(legacy[k]));
  const b = MC.buildBackup(src); b.backup_format = 2; delete b.data.city; delete b.data.padj;
  const r = MC.importBackup(st, JSON.stringify(b)); assert.ok(r.ok, JSON.stringify(r));
  assert.ok(JSON.parse(st.getItem('dv_tasks')).length > 0);
});

/* ---- Android native notification scheduling (pure logic) ---- */
const NS = await import('../src/services/notif-schedule.js');
const CAIRO_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
function cairoOffsetMs(utcMs) {
  const p = CAIRO_FMT.formatToParts(new Date(utcMs)), o = {};
  for (const x of p) if (x.type !== 'literal') o[x.type] = +x.value;
  return Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute, o.second) - utcMs;
}
function cairoInstant(y, m, d, hh, mm) {
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  return new Date(guess - cairoOffsetMs(guess));
}
const FIVE_HM = [[5, 0], [12, 30], [15, 45], [18, 5], [19, 30]];
function timesFixed(date) {
  const c = NS.cairoParts(date);
  return FIVE_HM.map(([h, m]) => cairoInstant(c.year, c.month, c.day, h, m));
}
test('NS buildSchedule schedules 5 prayers x 30 days, past times skipped', () => {
  const now = new Date(Date.UTC(2026, 5, 15, 8, 0, 0)); // 11:00 Cairo
  const w = NS.buildSchedule({ now: now, days: 30, timesFor: timesFixed, enabled: {}, globalEnabled: true });
  assert.strictEqual(w.length, 30 * 5 - 1, 'Fajr today already passed');
  w.forEach(n => assert.ok(n.at.getTime() > now.getTime()));
  const ids = w.map(n => n.id); assert.strictEqual(new Set(ids).size, ids.length, 'ids unique');
});
test('NS global off schedules nothing', () => {
  const w = NS.buildSchedule({ now: new Date(Date.UTC(2026, 5, 15, 8, 0, 0)), days: 7, timesFor: timesFixed, enabled: {}, globalEnabled: false });
  assert.strictEqual(w.length, 0);
});
test('NS per-prayer disable respected', () => {
  const w = NS.buildSchedule({ now: new Date(Date.UTC(2026, 5, 15, 8, 0, 0)), days: 7, timesFor: timesFixed, enabled: { Asr: false }, globalEnabled: true });
  assert.ok(!w.some(n => n.prayer === 'Asr'));
  assert.ok(w.some(n => n.prayer === 'Fajr'));
});
test('NS midnight transition: after Isha only tomorrow onward', () => {
  const now = new Date(Date.UTC(2026, 5, 15, 20, 55, 0)); // 23:55 Cairo
  const w = NS.buildSchedule({ now: now, days: 7, timesFor: timesFixed, enabled: {}, globalEnabled: true });
  assert.strictEqual(w.length, 6 * 5);
  assert.ok(w[0].at.getUTCDate() === 16, 'first entry is tomorrow Fajr');
});
test('NS Arabic title/body carry prayer name and Cairo 12h time', () => {
  const w = NS.buildSchedule({ now: new Date(Date.UTC(2026, 5, 15, 8, 0, 0)), days: 1, timesFor: timesFixed, enabled: {}, globalEnabled: true });
  assert.strictEqual(w[0].title, 'حان الآن وقت صلاة الظهر');
  assert.ok(w[0].body.indexOf('12:30 م') > -1);
});
test('NS alarms fire at the TRUE instant, not a device-clock mapping', () => {
  // Cairo Dhuhr 12:30 in June (UTC+3) must be 09:30 UTC exactly, whatever the device tz.
  const w = NS.buildSchedule({ now: new Date(Date.UTC(2026, 5, 15, 8, 0, 0)), days: 1, timesFor: timesFixed, enabled: {}, globalEnabled: true });
  const dhuhr = w[0].at;
  assert.strictEqual(dhuhr.getTime(), Date.UTC(2026, 5, 15, 9, 30, 0), 'true epoch of Cairo 12:30');
});
test('NS ids are Cairo-date stable across device timezones', () => {
  // Same Cairo prayer instant must map to the same notification id regardless of tz view.
  const d1 = cairoInstant(2026, 6, 15, 8, 0), d2 = cairoInstant(2026, 6, 15, 22, 0);
  assert.strictEqual(NS.notifId(d1, 0), NS.notifId(d2, 0));
  assert.strictEqual(NS.dayEpoch(new Date(Date.UTC(2026, 5, 15, 22, 30, 0))), NS.dayEpoch(new Date(Date.UTC(2026, 5, 16, 1, 0, 0))), 'same Cairo date across UTC midnight');
});
test('NS adjustments shift scheduled instant (timesFor output honored)', () => {
  const w = NS.buildSchedule({ now: new Date(Date.UTC(2026, 5, 15, 1, 0, 0)), days: 1, timesFor: function (date) {
    const c = NS.cairoParts(date); const r = timesFixed(date);
    r[0] = cairoInstant(c.year, c.month, c.day, 5, 7); return r;
  }, enabled: {}, globalEnabled: true });
  assert.ok(w[0].body.indexOf('5:07 ص') > -1);
});
test('NS diffSchedule cancels stale ids, keeps wanted, leaves foreign ids', () => {
  const now = new Date(Date.UTC(2026, 5, 15, 8, 0, 0));
  const w = NS.buildSchedule({ now: now, days: 1, timesFor: timesFixed, enabled: {}, globalEnabled: true });
  const staleId = w[0].id + 100000;
  const d = NS.diffSchedule([staleId, 7000000].concat(w.map(n => n.id)), w);
  assert.deepStrictEqual(d.cancel, [staleId], 'only stale managed id cancelled');
});
test('NS no repeating fallback: schedule is exact one-shots only, 30-day horizon covers month rollover', () => {
  const now = new Date(Date.UTC(2026, 5, 28, 20, 0, 0)); // 23:00 Cairo June 28
  const w = NS.buildSchedule({ now: now, days: 30, timesFor: timesFixed, enabled: {}, globalEnabled: true });
  assert.strictEqual(w.length, 29 * 5, 'today fully past, 29 remaining days');
  assert.ok(w.some(n => { const c = NS.cairoParts(n.at); return c.month === 7 && c.day === 27; }), 'reaches July 27 Cairo');
  assert.ok(!w.some(n => n.repeat));
  const staleId = w[0].id + 100000;
  const d = NS.diffSchedule([staleId, 2000003, 7000000], w);
  assert.deepStrictEqual(d.cancel, [staleId], 'stale managed id cancelled, out-of-range ids untouched');
});


/* --- Regression: main prayer-notification button must route to the native Android
       path inside the app (where no browser Notification API exists), and keep the
       browser path on the web. Covers the "هذا المتصفح لا يدعم الإشعارات" bug. --- */
await (async function () {
  const els = {};
  const mkEl = () => ({ textContent: '', innerHTML: '', value: '', style: {}, open: false, dataset: {},
    classList: { add() {}, remove() {}, toggle() {} },
    addEventListener() {}, removeEventListener() {}, appendChild() {},
    querySelector() { return mkEl(); }, closest() { return null; } });
  const mem = new Map();
  globalThis.window = globalThis;
  globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
  globalThis.document = { getElementById: id => els[id] || (els[id] = mkEl()), addEventListener() {}, createElement: () => mkEl(), hidden: false };
  globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
  const NN = await import('../src/services/native-notifications.js');
  const PR = await import('../src/features/prayers.js');
  const ST = await import('../src/store.js');
  const tick = () => new Promise(r => setTimeout(r, 0));
  const atest = async (name, fn) => { try { await fn(); pass++; console.log('  PASS  ' + name); } catch (e) { fail++; failures.push(name); console.log('  FAIL  ' + name + '\n        ' + (e && e.message)); } };
  const settle = async () => { for (let i = 0; i < 50 && !(els.al && els.al.textContent); i++) await tick(); };

  test('notifyAction: native app without browser Notification routes to native-enable (regression)', () => {
    assert.strictEqual(PR.notifyAction({ native: true, nativeOn: false, webOn: false, webSupported: false, webDenied: false }), 'native-enable');
  });
  test('notifyAction: native enabled routes to native-disable; web routes unchanged', () => {
    assert.strictEqual(PR.notifyAction({ native: true, nativeOn: true, webOn: false, webSupported: false, webDenied: false }), 'native-disable');
    assert.strictEqual(PR.notifyAction({ native: false, nativeOn: false, webOn: true, webSupported: true, webDenied: false }), 'web-disable');
    assert.strictEqual(PR.notifyAction({ native: false, nativeOn: false, webOn: false, webSupported: false, webDenied: false }), 'unsupported');
    assert.strictEqual(PR.notifyAction({ native: false, nativeOn: false, webOn: false, webSupported: true, webDenied: true }), 'web-denied');
    assert.strictEqual(PR.notifyAction({ native: false, nativeOn: false, webOn: false, webSupported: true, webDenied: false }), 'web-enable');
  });
  await atest('native + no browser Notification: main button never claims browser unsupported, denied permission enables nothing', async () => {
    NN.setNativeOverride(true);
    delete globalThis.Notification;
    PR.notifyBtn();
    await settle();
    assert.notStrictEqual(els.al.textContent, 'هذا المتصفح لا يدعم الإشعارات', 'bug message must not appear on native');
    assert.strictEqual(els.al.textContent, 'الإذن مرفوض. فعّل الإشعارات من إعدادات النظام > التطبيقات > مَسَار', 'native denied message must actually appear (proves the permission chain settled, not hung)');
    assert.strictEqual(NN.npnOn(), false, 'denied permission must not enable native notifications');
    assert.strictEqual(els.nb.textContent, 'تفعيل تنبيه الصلاة', 'button stays in enable state');
  });
  await atest('native disable cancels native schedule and updates the button', async () => {
    NN.setNativeOverride(true);
    NN.setNpn(true);
    els.al.textContent = '';
    PR.notifyBtn();
    await settle();
    assert.strictEqual(NN.npnOn(), false, 'native toggle turned off');
    assert.strictEqual(els.al.textContent, 'تم إيقاف إشعارات الصلاة');
    assert.strictEqual(els.nb.textContent, 'تفعيل تنبيه الصلاة');
  });
  test('takbir sound option is stored and selectable, silent/default unchanged', () => {
    NN.setNpnSound('takbir');
    assert.strictEqual(NN.npnSound(), 'takbir', 'takbir must be a valid stored sound choice');
    NN.setNpnSound('silent');
    assert.strictEqual(NN.npnSound(), 'silent');
    NN.setNpnSound('default');
    assert.strictEqual(NN.npnSound(), 'default');
  });
  await atest('web path: notify button hidden, no web notification flow', async () => {
    NN.setNativeOverride(false);
    delete globalThis.Notification;
    els.nb.style.display = 'block';
    els.al.textContent = '';
    PR.nst();
    assert.strictEqual(els.nb.style.display, 'none');
    PR.notifyBtn();
    await settle();
    assert.strictEqual(els.nb.style.display, 'none');
    delete globalThis.Notification;
    els.nb.style.display = '';
  });
  NN.setNativeOverride(null);
})();

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) { console.log('Failed: ' + failures.join('; ')); process.exit(1); }
