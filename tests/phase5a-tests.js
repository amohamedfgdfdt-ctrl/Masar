// Masar Phase 5A tests: Android project consistency and notification schedule invariants.
// Run: node tests/phase5a-tests.js   (no Android SDK needed; the APK itself is inspected by the build steps)
import assert from 'node:assert';
import fs from 'node:fs';
import { buildSchedule, diffSchedule, PKEYS } from '../src/services/notif-schedule.js';
let pass = 0, fail = 0; const failures = [];
function test(name, fn) { try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; failures.push(name); console.log('  FAIL ' + name + '\n       ' + (e && e.message)); } }
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

console.log('Phase 5A: Capacitor and Android project');
const cap = JSON.parse(read('capacitor.config.json'));
const pkg = JSON.parse(read('package.json'));
const gradle = read('android/app/build.gradle');
const manifest = read('android/app/src/main/AndroidManifest.xml');
test('capacitor config points at the Vite output and keeps the app identity', () => {
  assert.strictEqual(cap.appId, 'com.masar.app'); assert.strictEqual(cap.appName, 'مَسَار'); assert.strictEqual(cap.webDir, 'dist');
  assert.ok(/outDir:\s*'dist'/.test(read('vite.config.js')));
});
test('gradle application id and namespace match the Capacitor app id', () => {
  assert.ok(gradle.includes('applicationId "com.masar.app"')); assert.ok(gradle.includes('namespace = "com.masar.app"'));
});
test('version code is a positive integer and version name is set (bumped past v1.5 / code 6)', () => {
  const code = +/versionCode (\d+)/.exec(gradle)[1], name = /versionName "([^"]+)"/.exec(gradle)[1];
  assert.ok(code >= 7, 'versionCode ' + code); assert.ok(/^\d+\.\d+/.test(name), name);
});
test('Capacitor packages share one major version and include local notifications', () => {
  const d = pkg.dependencies; assert.ok(d['@capacitor/local-notifications']);
  const maj = v => v.replace(/[^\d.]/g, '').split('.')[0];
  assert.strictEqual(maj(d['@capacitor/core']), maj(d['@capacitor/android'])); assert.strictEqual(maj(d['@capacitor/core']), maj(d['@capacitor/cli']));
});
test('manifest has launcher activity, RTL support, boot/update reschedule receiver, and no unneeded permissions', () => {
  assert.ok(manifest.includes('android.intent.action.MAIN')); assert.ok(manifest.includes('supportsRtl="true"'));
  ['BOOT_COMPLETED', 'MY_PACKAGE_REPLACED', 'TIMEZONE_CHANGED', 'TIME_SET'].forEach(a => assert.ok(manifest.includes(a), a));
  assert.ok(!/FOREGROUND_SERVICE|SYSTEM_ALERT_WINDOW|USE_FULL_SCREEN_INTENT|READ_EXTERNAL|WRITE_EXTERNAL|ACCESS_FINE_LOCATION|CAMERA|RECORD_AUDIO/.test(manifest));
});
test('no signing secrets in the repository files', () => {
  assert.ok(!/storePassword\s+['"][^'"]+['"]/.test(gradle) && !/keyPassword\s+['"][^'"]+['"]/.test(gradle));
  assert.ok(gradle.includes('MASAR_KEYSTORE'));
});
test('Android theme and resources referenced by the manifest exist', () => {
  assert.ok(fs.existsSync(new URL('../android/app/src/main/res/values/colors.xml', import.meta.url)));
  assert.ok(fs.existsSync(new URL('../android/app/src/main/res/drawable/splash.png', import.meta.url)));
  assert.ok(fs.existsSync(new URL('../android/app/src/main/java/com/masar/app/MainActivity.java', import.meta.url)));
});
test('web build keeps the GitHub Pages base by default and the APK build uses a relative base', () => {
  assert.ok(read('vite.config.js').includes("process.env.VITE_BASE || '/Masar/'"));
  assert.ok(pkg.scripts['build:android'].startsWith('VITE_BASE=./'));
});

console.log('Phase 5A: prayer notification schedule invariants');
// fixed instants: five prayers per Cairo day, 3 hours apart starting 02:00 UTC (not real prayer times: the test is about scheduling structure)
const timesFor = probe => { const d0 = Date.UTC(probe.getUTCFullYear(), probe.getUTCMonth(), probe.getUTCDate()); return [3, 6, 9, 12, 15].map(h => new Date(d0 + h * 3600000)); };
const NOW = new Date('2026-03-10T00:30:00Z');
const sched = o => buildSchedule(Object.assign({ now: NOW, days: 30, timesFor, enabled: {}, globalEnabled: true }, o || {}));
test('five prayers per day for 30 days with unique ids and future instants', () => {
  const s = sched(); assert.strictEqual(s.length, 150);
  assert.strictEqual(new Set(s.map(x => x.id)).size, 150); assert.ok(s.every(x => x.at > NOW));
});
test('rebuilding the schedule is deterministic (no duplicates on repeated sync)', () => {
  assert.deepStrictEqual(sched().map(x => x.id), sched().map(x => x.id));
  const d = diffSchedule(sched().map(x => x.id), sched()); assert.strictEqual(d.cancel.length, 0);
});
test('disabling a prayer or the whole feature removes its entries and cancels stale ones', () => {
  const off = sched({ enabled: { Fajr: false } }); assert.strictEqual(off.length, 120); assert.ok(off.every(x => x.prayer !== 'Fajr'));
  assert.strictEqual(sched({ globalEnabled: false }).length, 0);
  const d = diffSchedule(sched().map(x => x.id), off); assert.strictEqual(d.cancel.length, 30);
});
test('changed prayer times (city or adjustment) change instants but keep ids, and stale ids are cancelled when days drop', () => {
  const shifted = sched({ timesFor: p => timesFor(p).map(t => new Date(t.getTime() + 600000)) });
  assert.deepStrictEqual(shifted.map(x => x.id), sched().map(x => x.id)); assert.notStrictEqual(shifted[0].at.getTime(), sched()[0].at.getTime());
  const later = buildSchedule({ now: new Date('2026-03-20T00:30:00Z'), days: 30, timesFor, enabled: {}, globalEnabled: true });
  assert.ok(diffSchedule(sched().map(x => x.id), later).cancel.length > 0);
});
test('foreign notification ids are never cancelled', () => {
  assert.strictEqual(diffSchedule([5000000, 999999999], sched()).cancel.length, 0);
});
test('schedule does not depend on the device timezone', () => {
  const a = sched().map(x => x.id + ':' + x.at.toISOString()).join();
  const old = process.env.TZ; process.env.TZ = 'Pacific/Auckland'; const b = sched().map(x => x.id + ':' + x.at.toISOString()).join(); process.env.TZ = old;
  assert.strictEqual(a, b); assert.strictEqual(PKEYS.length, 5);
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) { console.log('Failed: ' + failures.join('; ')); process.exit(1); }
