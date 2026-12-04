/* Update service (Phase 5B): fetches the manifest, decides, and drives the native download/install.
   Network and the native plugin are injectable so every path is unit-tested without a device. */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { ld, sv } from '../store.js';
import * as UP from '../core/update.js';

export var MANIFEST_URL = 'https://amohamedfgdfdt-ctrl.github.io/Masar/update.json';
var FETCH_TIMEOUT_MS = 10000;
var env = { fetch: null, plugin: null, now: null, native: null };
export function setEnv(o) { for (var k in o) env[k] = o[k]; }   // test seam only
function testHook() { try { return typeof window !== 'undefined' && window.__masarUpdateTest || null; } catch (e) { return null; } }  // browser smoke test only (tests/update-ui-smoke.mjs); never set by the app
function isNativeApp() { if (env.native !== null) return env.native; if (testHook()) return true; try { return !!(Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()); } catch (e) { return false; } }
var _plugin = null;
function plugin() { if (env.plugin) return env.plugin; if (testHook()) return testHook(); if (!_plugin) _plugin = registerPlugin('MasarUpdate'); return _plugin; }
function now() { return env.now ? env.now() : Date.now(); }
function doFetch(u, opt) { return (env.fetch || fetch)(u, opt); }

var state = { phase: 'idle', info: null, decision: null, installed: null, progress: { received: 0, total: 0 }, error: null };
var listeners = [];
export function getState() { return state; }
export function subscribe(fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; }
function set(p) { for (var k in p) state[k] = p[k]; listeners.slice().forEach(function (f) { try { f(state); } catch (e) {} }); }
export function available() { return isNativeApp(); }

export function installedInfo() {
  if (!isNativeApp()) return Promise.resolve(null);
  return plugin().getInfo().then(function (r) { return { versionCode: +r.versionCode, versionName: String(r.versionName || ''), packageName: String(r.packageName || ''), canInstall: !!r.canInstall }; });
}

function fetchManifest() {
  var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, timer = ctl ? setTimeout(function () { ctl.abort(); }, FETCH_TIMEOUT_MS) : null;
  // cache-bust so a CDN-cached copy never hides a fresh release; credentials are never sent
  return doFetch(MANIFEST_URL + '?t=' + Math.floor(now() / 60000), { cache: 'no-store', credentials: 'omit', signal: ctl ? ctl.signal : undefined }).then(function (r) {
    if (timer) clearTimeout(timer);
    if (!r || !r.ok) { var e = new Error('http'); e.kind = UP.ERR.SERVER; throw e; }
    return r.text();
  }).then(function (txt) {
    if (txt.length > 65536) { var e = new Error('big'); e.kind = UP.ERR.MANIFEST; throw e; }
    var j; try { j = JSON.parse(txt); } catch (x) { var e2 = new Error('json'); e2.kind = UP.ERR.MANIFEST; throw e2; }
    return j;
  }).catch(function (e) {
    if (timer) clearTimeout(timer);
    if (e && e.kind) throw e;
    var off = (typeof navigator !== 'undefined' && navigator.onLine === false) || (e && (e.name === 'TypeError' || e.name === 'AbortError'));
    var er = new Error('net'); er.kind = off ? UP.ERR.OFFLINE : UP.ERR.SERVER; throw er;
  });
}

function storeLast(extra) { var s = ld('upd', {}) || {}; for (var k in extra) s[k] = extra[k]; sv('upd', s); return s; }
export function updState() { var s = ld('upd', {}); return s && typeof s === 'object' ? s : {}; }

/* check({manual}) -> resolves the decision; never rejects. Automatic checks are throttled and silent on errors. */
export function check(opt) {
  var manual = !!(opt && opt.manual);
  if (!isNativeApp()) return Promise.resolve({ status: 'none', reason: 'web' });
  if (state.phase === 'downloading' || state.phase === 'verifying') return Promise.resolve(state.decision || { status: 'none', reason: 'busy' });
  if (!manual && !UP.shouldAutoCheck(updState(), now())) return Promise.resolve(state.decision || { status: 'none', reason: 'throttled' });
  set({ phase: 'checking', error: null });
  return installedInfo().then(function (inst) {
    return fetchManifest().then(function (raw) {
      var d = UP.decide(inst, UP.parseManifest(raw));
      storeLast({ last: now() });
      if (d.status === 'invalid') { set({ phase: 'idle', installed: inst, decision: d, error: manual ? UP.ERR.MANIFEST : null }); return d; }
      set({ phase: d.status === 'none' ? 'idle' : 'available', installed: inst, decision: d, error: null });
      return d;
    });
  }).catch(function (e) {
    var k = e && e.kind ? e.kind : UP.ERR.UNKNOWN;
    set({ phase: 'idle', error: manual ? k : null, decision: { status: 'invalid', reason: k } });
    return state.decision;
  });
}

export function snooze() { var d = state.decision; if (d && d.update) storeLast({ later: { code: d.update.versionCode, until: now() + UP.LATER_FOR_MS } }); }
export function shouldPrompt() {
  var d = state.decision; if (!d || !d.update) return false;
  if (d.status === 'mandatory') return true;
  return d.status === 'optional' && !UP.isSnoozed(updState(), d.update.versionCode, now());
}

var progressHandle = null;
function cleanupProgress() { if (progressHandle && progressHandle.remove) { try { progressHandle.remove(); } catch (e) {} } progressHandle = null; }

/* Download, verify (native: size, sha-256, package, signing certificate), then open the system installer. */
export function startUpdate() {
  var d = state.decision;
  if (!d || !d.update || !d.update.apk) return Promise.resolve({ ok: false, error: UP.ERR.MANIFEST });
  if (state.phase === 'downloading' || state.phase === 'verifying' || state.phase === 'installing') return Promise.resolve({ ok: false, error: 'busy' });
  var apk = d.update.apk, P = plugin();
  if (!UP.isHttps(apk.url)) { set({ phase: 'error', error: UP.ERR.MANIFEST }); return Promise.resolve({ ok: false, error: UP.ERR.MANIFEST }); }
  set({ phase: 'downloading', error: null, progress: { received: 0, total: apk.size || 0 } });
  var sub = P.addListener ? P.addListener('downloadProgress', function (e) {
    if (state.phase === 'downloading') set({ progress: { received: +e.received || 0, total: +e.total || apk.size || 0 } });
  }) : null;
  Promise.resolve(sub).then(function (h) { progressHandle = h; });
  return P.download({ url: apk.url, sha256: apk.sha256 || '', size: apk.size || 0, versionCode: d.update.versionCode }).then(function () {
    cleanupProgress(); set({ phase: 'verifying' });
    return P.install();
  }).then(function (r) {
    if (r && r.needsPermission) { set({ phase: 'permission', error: UP.ERR.PERMISSION }); return { ok: false, error: UP.ERR.PERMISSION, needsPermission: true }; }
    set({ phase: 'installing', error: null });
    return { ok: true };
  }).catch(function (e) {
    cleanupProgress();
    var k = UP.errKey(e && (e.code || e.kind || e.message)); set({ phase: 'error', error: k });
    return { ok: false, error: k };
  });
}
export function cancelUpdate() { try { plugin().cancel(); } catch (e) {} cleanupProgress(); set({ phase: 'available', error: null, progress: { received: 0, total: 0 } }); }
export function openInstallSettings() { return plugin().openInstallSettings().catch(function () {}); }
/* After the user granted "install unknown apps" and came back: retry the installer step only (file is already verified). */
export function retryInstall() {
  set({ phase: 'verifying', error: null });
  return plugin().install().then(function (r) {
    if (r && r.needsPermission) { set({ phase: 'permission', error: UP.ERR.PERMISSION }); return { ok: false, needsPermission: true }; }
    set({ phase: 'installing' }); return { ok: true };
  }).catch(function (e) { var k = UP.errKey(e && (e.code || e.message)); set({ phase: 'error', error: k }); return { ok: false, error: k }; });
}
/* The user came back from Android's installer without installing (cancelled): offer the install again, the file is already verified. */
export function backFromInstaller() { if (state.phase === 'installing') set({ phase: 'available' }); }
export function resetState() { state = { phase: 'idle', info: null, decision: null, installed: null, progress: { received: 0, total: 0 }, error: null }; listeners = []; }
