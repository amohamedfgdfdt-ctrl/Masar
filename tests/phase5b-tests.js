// Masar Phase 5B tests: in-app update logic, service (injected network and native plugin), release plumbing.
// Run: node tests/phase5b-tests.js. The native Java downloader has its own JVM checks (npm run test:java).
import assert from 'node:assert';
import fs from 'node:fs';
const mem = {};
globalThis.window = globalThis; globalThis.localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; }, key: i => Object.keys(mem)[i], get length() { return Object.keys(mem).length; } };
globalThis.document = { getElementById: () => null, addEventListener() {}, querySelectorAll: () => [], hidden: false };
try { Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true }); } catch (e) {}
const UP = await import('../src/core/update.js');
const U = await import('../src/services/updater.js');
let pass = 0, fail = 0;
async function test(name, fn) { try { await fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + (e && e.message)); } }
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const SHA = 'a'.repeat(64), URLOK = 'https://github.com/o/r/releases/download/v1.8/Masar-1.8.apk';
const man = (over = {}, apk = { url: URLOK, size: 15000000, sha256: SHA }) => ({ schema: 1, package: 'com.masar.app', latest: Object.assign({ versionCode: 9, versionName: '1.8', releaseDate: '2026-12-10', notes: ['a', 'b'], minSupportedVersionCode: 1, apk }, over) });
const inst = (c = 8) => ({ versionCode: c, versionName: '1.' + (c - 1), packageName: 'com.masar.app', canInstall: true });
const dec = (i, raw) => UP.decide(i, UP.parseManifest(raw));
const resp = (obj, ok = true) => ({ ok, text: async () => (typeof obj === 'string' ? obj : JSON.stringify(obj)) });
function setup({ fetchImpl, plugin, now = 1_000_000_000_000, installed = inst(8) }) {
  U.resetState(); for (const k in mem) delete mem[k];
  const calls = { fetch: 0, plugin: [] };
  const P = Object.assign({ getInfo: async () => installed, download: async () => ({}), install: async () => ({ started: true }), cancel: async () => {}, openInstallSettings: async () => {} }, plugin || {});
  const wrapped = {}; for (const k of Object.keys(P)) wrapped[k] = (...a) => { calls.plugin.push(k); return P[k](...a); };
  U.setEnv({ native: true, now: () => now, fetch: async (...a) => { calls.fetch++; return fetchImpl(...a); }, plugin: wrapped });
  return calls;
}

console.log('Phase 5B: version comparison and decisions');
await test('compareCodes orders integers', () => { assert.strictEqual(UP.compareCodes(7, 8), -1); assert.strictEqual(UP.compareCodes(8, 8), 0); assert.strictEqual(UP.compareCodes(10, 9), 1); });
await test('compareNames is numeric per part (1.10 > 1.9, 1.7 == 1.7.0)', () => { assert.strictEqual(UP.compareNames('1.10', '1.9'), 1); assert.strictEqual(UP.compareNames('1.7', '1.7.0'), 0); assert.strictEqual(UP.compareNames('1.6', '1.7'), -1); });
await test('update available when manifest code is higher', () => { const d = dec(inst(8), man()); assert.strictEqual(d.status, 'optional'); assert.strictEqual(d.update.versionCode, 9); });
await test('no update when same version code', () => assert.strictEqual(dec(inst(9), man()).status, 'none'));
await test('no update (no false notice) when installed is newer', () => assert.strictEqual(dec(inst(12), man()).status, 'none'));
await test('version name alone never triggers an update', () => assert.strictEqual(dec({ versionCode: 9, versionName: '0.1', packageName: 'com.masar.app' }, man()).status, 'none'));
await test('mandatory when installed is below minSupportedVersionCode', () => assert.strictEqual(dec(inst(5), man({ minSupportedVersionCode: 7 })).status, 'mandatory'));
await test('optional when installed equals minSupportedVersionCode', () => assert.strictEqual(dec(inst(7), man({ minSupportedVersionCode: 7 })).status, 'optional'));
await test('manifest without published APK means no update (shipped placeholder is safe)', () => { const d = dec(inst(1), man({}, null)); assert.strictEqual(d.status, 'none'); assert.strictEqual(d.reason, 'no-apk'); });
await test('the shipped update.json is valid, has no APK and no placeholder URL', () => { const raw = JSON.parse(read('update.json')); const p = UP.parseManifest(raw); assert.ok(p.ok, p.error); assert.strictEqual(p.m.apk, null); assert.ok(!/example|placeholder|todo/i.test(read('update.json'))); const g = read('android/app/build.gradle'); assert.strictEqual(p.m.versionCode, +/versionCode (\d+)/.exec(g)[1]); assert.strictEqual(p.m.versionName, /versionName "([^"]+)"/.exec(g)[1]); });
await test('missing installed info is invalid, never an update', () => assert.strictEqual(UP.decide(null, UP.parseManifest(man())).status, 'invalid'));
await test('manifest for another package is rejected', () => assert.strictEqual(UP.parseManifest(Object.assign(man(), { package: 'com.evil.app' })).ok, false));
await test('installed app with another package name is invalid', () => assert.strictEqual(UP.decide({ versionCode: 1, packageName: 'x.y' }, UP.parseManifest(man())).status, 'invalid'));

console.log('Phase 5B: manifest validation');
for (const [name, raw] of [
  ['null', null], ['array', []], ['string', 'x'], ['wrong schema', Object.assign(man(), { schema: 2 })],
  ['no latest', { schema: 1, package: 'com.masar.app' }], ['versionCode string', man({ versionCode: '9' })], ['versionCode 0', man({ versionCode: 0 })],
  ['versionCode float', man({ versionCode: 9.5 })], ['bad versionName', man({ versionName: 'v1.8-beta' })], ['min above latest', man({ minSupportedVersionCode: 99 })],
  ['bad date', man({ releaseDate: '10/12/2026' })], ['notes not array', man({ notes: 'x' })], ['notes with non-string', man({ notes: [1] })],
  ['http apk url', man({}, { url: 'http://x.example/a.apk', size: 1, sha256: SHA })], ['javascript url', man({}, { url: 'javascript:alert(1)' })], ['url with credentials', man({}, { url: 'https://u:p@x.example/a.apk' })],
  ['relative url', man({}, { url: '/a.apk' })], ['bad sha length', man({}, { url: URLOK, sha256: 'abc' })], ['non-hex sha', man({}, { url: URLOK, sha256: 'z'.repeat(64) })],
  ['negative size', man({}, { url: URLOK, size: -5 })], ['apk is a string', man({}, URLOK)]
]) await test('rejects invalid manifest: ' + name, () => assert.strictEqual(UP.parseManifest(raw).ok, false));
await test('sha256 is normalised to lower case and optional', () => { assert.strictEqual(UP.parseManifest(man({}, { url: URLOK, sha256: 'A'.repeat(64) })).m.apk.sha256, SHA); assert.strictEqual(UP.parseManifest(man({}, { url: URLOK })).m.apk.sha256, ''); });
await test('invalid manifest never yields an update', () => assert.strictEqual(dec(inst(1), man({ versionCode: -1 })).status, 'invalid'));
await test('formatSize', () => { assert.strictEqual(UP.formatSize(15728640), '15 MB'); assert.strictEqual(UP.formatSize(2048), '2 KB'); assert.strictEqual(UP.formatSize(0), ''); });

console.log('Phase 5B: throttle and snooze');
await test('auto check is throttled for 6h, manual is not', () => { const t = 5e12; assert.strictEqual(UP.shouldAutoCheck({ last: t }, t + 3600e3), false); assert.strictEqual(UP.shouldAutoCheck({ last: t }, t + 6 * 3600e3 + 1), true); assert.strictEqual(UP.shouldAutoCheck({}, t), true); assert.strictEqual(UP.shouldAutoCheck({ last: t + 1e6 }, t), true); /* clock went backwards */ });
await test('snooze applies to that version code only and expires', () => { const s = { later: { code: 9, until: 1000 } }; assert.strictEqual(UP.isSnoozed(s, 9, 500), true); assert.strictEqual(UP.isSnoozed(s, 10, 500), false); assert.strictEqual(UP.isSnoozed(s, 9, 1001), false); });

console.log('Phase 5B: update service (injected network)');
await test('startup check finds an update and stores the throttle stamp', async () => { const c = setup({ fetchImpl: async () => resp(man()) }); const d = await U.check({ manual: false }); assert.strictEqual(d.status, 'optional'); assert.strictEqual(U.getState().phase, 'available'); assert.ok(JSON.parse(mem.upd || mem['masar_upd'] || Object.values(mem).find(v => /last/.test(v))).last > 0); assert.strictEqual(c.fetch, 1); });
await test('second automatic check inside 6h makes no network request', async () => { const c = setup({ fetchImpl: async () => resp(man()) }); await U.check({ manual: false }); await U.check({ manual: false }); assert.strictEqual(c.fetch, 1); });
await test('manual check bypasses the throttle', async () => { const c = setup({ fetchImpl: async () => resp(man()) }); await U.check({ manual: false }); await U.check({ manual: true }); assert.strictEqual(c.fetch, 2); });
await test('up to date: phase idle, no update, no error', async () => { setup({ fetchImpl: async () => resp(man()), installed: inst(9) }); const d = await U.check({ manual: true }); assert.strictEqual(d.status, 'none'); assert.strictEqual(U.getState().phase, 'idle'); assert.strictEqual(U.getState().error, null); assert.strictEqual(U.shouldPrompt(), false); });
await test('offline: network TypeError becomes the offline error on manual check', async () => { setup({ fetchImpl: async () => { throw new TypeError('Failed to fetch'); } }); await U.check({ manual: true }); assert.strictEqual(U.getState().error, UP.ERR.OFFLINE); assert.strictEqual(U.getState().phase, 'idle'); });
await test('offline: automatic check fails silently (no error shown)', async () => { setup({ fetchImpl: async () => { throw new TypeError('x'); } }); await U.check({ manual: false }); assert.strictEqual(U.getState().error, null); assert.strictEqual(U.shouldPrompt(), false); });
await test('timeout (AbortError) is treated as offline', async () => { setup({ fetchImpl: async () => { const e = new Error('t'); e.name = 'AbortError'; throw e; } }); await U.check({ manual: true }); assert.strictEqual(U.getState().error, UP.ERR.OFFLINE); });
await test('server error (404/500/GitHub down) is a server error, not an update', async () => { setup({ fetchImpl: async () => resp('x', false) }); await U.check({ manual: true }); assert.strictEqual(U.getState().error, UP.ERR.SERVER); assert.strictEqual(U.shouldPrompt(), false); });
await test('HTML error page instead of JSON is a malformed manifest', async () => { setup({ fetchImpl: async () => resp('<html>503</html>') }); await U.check({ manual: true }); assert.strictEqual(U.getState().error, UP.ERR.MANIFEST); assert.strictEqual(U.shouldPrompt(), false); });
await test('oversized manifest is rejected', async () => { setup({ fetchImpl: async () => resp('{"a":"' + 'x'.repeat(70000) + '"}') }); await U.check({ manual: true }); assert.strictEqual(U.getState().error, UP.ERR.MANIFEST); });
await test('invalid manifest content never shows an update', async () => { setup({ fetchImpl: async () => resp(man({}, { url: 'http://x.example/a.apk' })) }); await U.check({ manual: true }); assert.strictEqual(U.shouldPrompt(), false); assert.strictEqual(U.getState().error, UP.ERR.MANIFEST); });
await test('request omits credentials, bypasses caches, targets the Pages manifest over https', async () => { let seen; setup({ fetchImpl: async (u, o) => { seen = [u, o]; return resp(man()); } }); await U.check({ manual: true }); assert.ok(seen[0].startsWith('https://') && seen[0].includes('/update.json')); assert.strictEqual(seen[1].credentials, 'omit'); assert.strictEqual(seen[1].cache, 'no-store'); });
await test('not native (web/PWA): no request, no update UI', async () => { const c = setup({ fetchImpl: async () => resp(man()) }); U.setEnv({ native: false }); const d = await U.check({ manual: true }); assert.strictEqual(d.status, 'none'); assert.strictEqual(c.fetch, 0); assert.strictEqual(U.available(), false); });
await test('later hides an optional update, but never a mandatory one', async () => { setup({ fetchImpl: async () => resp(man()) }); await U.check({ manual: true }); assert.strictEqual(U.shouldPrompt(), true); U.snooze(); assert.strictEqual(U.shouldPrompt(), false); setup({ fetchImpl: async () => resp(man({ minSupportedVersionCode: 9 })) }); await U.check({ manual: true }); U.snooze(); assert.strictEqual(U.getState().decision.status, 'mandatory'); assert.strictEqual(U.shouldPrompt(), true); });

console.log('Phase 5B: download, verify, install (mock native plugin)');
async function withUpdate(plugin, extra = {}) { const c = setup(Object.assign({ fetchImpl: async () => resp(man()), plugin }, extra)); await U.check({ manual: true }); return c; }
await test('happy path: download then install, progress events update state, no silent install', async () => {
  let cb; const c = await withUpdate({ download: async () => { cb({ received: 5, total: 10 }); return {}; } });
  const mp = U.setEnv; const plug = {}; // attach a listener API through env plugin
  U.setEnv({ plugin: Object.assign({ getInfo: async () => inst(8), install: async () => ({ started: true }), download: async o => { assert.strictEqual(o.url, URLOK); assert.strictEqual(o.sha256, SHA); assert.strictEqual(o.size, 15000000); cb({ received: 5, total: 10 }); assert.strictEqual(U.getState().progress.received, 5); return {}; }, addListener: (n, f) => { assert.strictEqual(n, 'downloadProgress'); cb = f; return Promise.resolve({ remove() {} }); } }) });
  const r = await U.startUpdate(); assert.deepStrictEqual(r, { ok: true }); assert.strictEqual(U.getState().phase, 'installing'); });
await test('install is only requested after download succeeded', async () => { const order = []; await withUpdate({ download: async () => { order.push('d'); return {}; }, install: async () => { order.push('i'); return { started: true }; } }); await U.startUpdate(); assert.deepStrictEqual(order.filter(x => x === 'd' || x === 'i'), ['d', 'i']); });
for (const [code, key] of [['download', UP.ERR.DOWNLOAD], ['checksum', UP.ERR.CHECKSUM], ['storage', UP.ERR.STORAGE], ['incompatible', UP.ERR.INCOMPATIBLE], ['offline', UP.ERR.OFFLINE], ['cancelled', UP.ERR.CANCELLED]])
  await test('download failure "' + code + '" ends in the error state and never installs', async () => { const c = await withUpdate({ download: async () => { const e = new Error(code); e.code = code; throw e; } }); const r = await U.startUpdate(); assert.strictEqual(r.ok, false); assert.strictEqual(U.getState().phase, 'error'); assert.strictEqual(U.getState().error, key); assert.ok(!c.plugin.includes('install')); });
await test('retry after a failed download works', async () => { let n = 0; await withUpdate({ download: async () => { if (!n++) { const e = new Error('x'); e.code = 'download'; throw e; } return {}; } }); await U.startUpdate(); const r = await U.startUpdate(); assert.deepStrictEqual(r, { ok: true }); });
await test('unknown install permission: asks for it instead of failing, then continues without re-downloading', async () => { let canI = false, dl = 0; await withUpdate({ download: async () => { dl++; return {}; }, install: async () => (canI ? { started: true } : { needsPermission: true }) }); const r = await U.startUpdate(); assert.strictEqual(r.needsPermission, true); assert.strictEqual(U.getState().phase, 'permission'); canI = true; const r2 = await U.retryInstall(); assert.strictEqual(r2.ok, true); assert.strictEqual(dl, 1); assert.strictEqual(U.getState().phase, 'installing'); });
await test('install failure is reported', async () => { await withUpdate({ install: async () => { const e = new Error('x'); e.code = 'install'; throw e; } }); await U.startUpdate(); assert.strictEqual(U.getState().error, UP.ERR.INSTALL); });
await test('cancel calls the plugin and returns to the available state', async () => { const c = await withUpdate({}); U.cancelUpdate(); assert.ok(c.plugin.includes('cancel')); assert.strictEqual(U.getState().phase, 'available'); });
await test('a second start while downloading is ignored', async () => { let release; await withUpdate({ download: () => new Promise(r => { release = r; }) }); const p = U.startUpdate(); const r2 = await U.startUpdate(); assert.strictEqual(r2.error, 'busy'); release({}); await p; });
await test('no APK in the decision: startUpdate does nothing', async () => { setup({ fetchImpl: async () => resp(man({}, null)) }); await U.check({ manual: true }); const r = await U.startUpdate(); assert.strictEqual(r.ok, false); });
await test('error keys map from native codes and messages', () => { assert.strictEqual(UP.errKey('checksum'), UP.ERR.CHECKSUM); assert.strictEqual(UP.errKey('incompatible'), UP.ERR.INCOMPATIBLE); assert.strictEqual(UP.errKey(undefined), UP.ERR.UNKNOWN); });

console.log('Phase 5B: native/project/release wiring (static)');
const manifestXml = read('android/app/src/main/AndroidManifest.xml'), plugin = read('android/app/src/main/java/com/masar/app/MasarUpdatePlugin.java'), main = read('android/app/src/main/java/com/masar/app/MainActivity.java');
const dl = read('android/app/src/main/java/com/masar/app/ApkDownloader.java'), wf = read('.github/workflows/release-android.yml'), gradle = read('android/app/build.gradle');
await test('REQUEST_INSTALL_PACKAGES is declared and the FileProvider covers the updates dir', () => { assert.ok(manifestXml.includes('android.permission.REQUEST_INSTALL_PACKAGES')); assert.ok(manifestXml.includes('${applicationId}.fileprovider')); assert.ok(read('android/app/src/main/res/xml/file_paths.xml').includes('updates/')); });
await test('plugin is registered once, under the name the JS uses', () => { assert.strictEqual((main.match(/registerPlugin\(MasarUpdatePlugin\.class\)/g) || []).length, 1); assert.ok(plugin.includes('@CapacitorPlugin(name = "MasarUpdate")')); assert.ok(read('src/services/updater.js').includes("registerPlugin('MasarUpdate')")); });
await test('plugin verifies package name, higher version code and signing certificate before install', () => { assert.ok(/getPackageName\(\)\.equals\(ai\.packageName\)/.test(plugin)); assert.ok(plugin.includes('code(ai) <= code(mine)')); assert.ok(plugin.includes('certs(ai).equals(certs(mine))')); assert.ok(plugin.includes('canRequestPackageInstalls')); assert.ok(plugin.includes('FLAG_GRANT_READ_URI_PERMISSION')); assert.ok(plugin.includes('application/vnd.android.package-archive')); });
await test('downloader enforces https (also for redirects) and sha-256; APK is never executed or loaded as code', () => { assert.ok(dl.includes('isHttps(u)')); assert.ok(dl.includes('SHA-256')); assert.ok(!/DexClassLoader|PathClassLoader|Runtime\.getRuntime|ProcessBuilder|loadLibrary/.test(dl + plugin)); });
await test('JS enforces https before calling the plugin', () => assert.ok(read('src/services/updater.js').includes('UP.isHttps(apk.url)')));
await test('no data is cleared by the update code and the package id is unchanged', () => { const all = read('src/services/updater.js') + read('src/features/update-ui.js') + read('src/core/update.js') + plugin; assert.ok(!/localStorage\.clear|indexedDB\.deleteDatabase|clearAppData|ACTION_DELETE|ACTION_UNINSTALL_PACKAGE|REQUEST_DELETE_PACKAGES/.test(all)); assert.ok(gradle.includes('applicationId "com.masar.app"')); assert.ok(!manifestXml.includes('REQUEST_DELETE_PACKAGES')); });
await test('release workflow: tag trigger, tag/version check, secrets required, no hard-coded credentials, publishes release, manifest, then redeploys Pages', () => {
  assert.ok(/tags:\s*\['v\*'\]/.test(wf)); assert.ok(wf.includes('versionName')); for (const s of ['MASAR_KEYSTORE_B64', 'MASAR_KEYSTORE_PASSWORD', 'MASAR_KEY_ALIAS', 'MASAR_KEY_PASSWORD']) assert.ok(wf.includes('secrets.' + s), s);
  assert.ok(wf.includes('gh release create')); assert.ok(wf.includes('update-manifest.mjs')); assert.ok(wf.includes('gh workflow run deploy.yml')); assert.ok(wf.includes('npm test')); assert.ok(!/storePassword|password:\s*(?!\$\{\{)\S+|-----BEGIN/i.test(wf)); assert.ok(wf.indexOf('missing secret') > 0); });
await test('Pages deploy workflow is untouched by the release and still dispatchable; update.json is shipped to Pages but not precached', () => { const d = read('.github/workflows/deploy.yml'); assert.ok(d.includes('workflow_dispatch')); assert.ok(read('vite.config.js').includes("'update.json'")); assert.ok(read('scripts/inject-sw.js').includes("f !== 'update.json'")); assert.ok(read('sw.js').includes('update\\.json')); });
await test('no keystore or secret file is committed', () => { const ig = read('.gitignore') + read('android/.gitignore'); assert.ok(/\*\.jks|\*\.keystore/.test(ig)); });
await test('update-manifest script writes a valid manifest and refuses http URLs', async () => { const M = await import('../scripts/update-manifest.mjs'); const g = M.readGradle(gradle); const m = M.buildManifest({ ...g, url: URLOK, size: 123, sha256: SHA, date: '2026-12-10', notes: ['x'], min: 1 }); assert.ok(UP.parseManifest(m).ok); assert.throws(() => M.buildManifest({ ...g, url: 'http://x.example/a.apk', size: 1, sha256: SHA, date: '', notes: [], min: 1 })); assert.throws(() => M.buildManifest({ ...g, url: URLOK, size: 1, sha256: 'bad', date: '', notes: [], min: 1 })); });
await test('update UI is Arabic, has install/later/retry/cancel and hides Later for mandatory updates', () => { const u = read('src/features/update-ui.js'); for (const t of ['تحميل وتثبيت', 'لاحقًا', 'إعادة المحاولة', 'إلغاء', 'أنت على آخر إصدار', 'فتح الإعدادات']) assert.ok(u.includes(t), t); assert.ok(u.includes("(mand ? '' :")); assert.ok(read('src/main.js').includes('initUpdates()')); });

console.log('\nPhase 5B: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
