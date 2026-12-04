/* In-app update logic (Phase 5B). Pure: no DOM, no network, no Capacitor. Fully unit-tested.
   The update manifest (update.json on GitHub Pages) describes the newest published APK.
   Rule: an update is only ever reported when the manifest is valid, points to an https APK,
   names this app's package, and its version code is strictly higher than the installed one. */
export var APP_ID = 'com.masar.app';
export var MANIFEST_SCHEMA = 1;
export var CHECK_EVERY_MS = 6 * 3600 * 1000;   // automatic checks at most every 6 hours
export var LATER_FOR_MS = 24 * 3600 * 1000;    // "later" hides the optional prompt for a day

function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
function isInt(v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= 0; }
function str(v) { return typeof v === 'string' ? v.trim() : ''; }

export function isHttps(u) {
  if (typeof u !== 'string' || u.length > 2048) return false;
  try { var p = new URL(u); return p.protocol === 'https:' && !!p.hostname && !p.username && !p.password; } catch (e) { return false; }
}
export function isSha256(s) { return typeof s === 'string' && /^[0-9a-fA-F]{64}$/.test(s); }

/* Numeric compare of dotted versions ('1.10' > '1.9'). Used for display only; decisions use version codes. */
export function compareNames(a, b) {
  var x = String(a).split('.'), y = String(b).split('.'), n = Math.max(x.length, y.length), i, p, q;
  for (i = 0; i < n; i++) { p = parseInt(x[i] || '0', 10) || 0; q = parseInt(y[i] || '0', 10) || 0; if (p !== q) return p < q ? -1 : 1; }
  return 0;
}
export function compareCodes(a, b) { return a === b ? 0 : (a < b ? -1 : 1); }

/* Validate and normalise a parsed manifest. Returns {ok:true, m} or {ok:false, error}.
   A manifest without a published APK is valid (nothing to install yet) and has m.apk === null. */
export function parseManifest(raw) {
  if (!isObj(raw)) return { ok: false, error: 'not-object' };
  if (raw.schema !== MANIFEST_SCHEMA) return { ok: false, error: 'schema' };
  if (raw.package !== APP_ID) return { ok: false, error: 'package' };
  var l = raw.latest;
  if (!isObj(l)) return { ok: false, error: 'latest' };
  if (!isInt(l.versionCode) || l.versionCode < 1) return { ok: false, error: 'versionCode' };
  var name = str(l.versionName); if (!/^\d+(\.\d+){0,3}$/.test(name)) return { ok: false, error: 'versionName' };
  var min = l.minSupportedVersionCode === undefined ? 0 : l.minSupportedVersionCode;
  if (!isInt(min) || min > l.versionCode) return { ok: false, error: 'minSupported' };
  var date = l.releaseDate === undefined || l.releaseDate === null ? '' : str(l.releaseDate);
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: 'releaseDate' };
  var notes = [];
  if (l.notes !== undefined && l.notes !== null) {
    if (!Array.isArray(l.notes) || l.notes.length > 30) return { ok: false, error: 'notes' };
    for (var i = 0; i < l.notes.length; i++) { if (typeof l.notes[i] !== 'string') return { ok: false, error: 'notes' }; var t = l.notes[i].trim(); if (t) notes.push(t.slice(0, 300)); }
  }
  var apk = null;
  if (l.apk !== undefined && l.apk !== null) {
    var a = l.apk;
    if (!isObj(a) || !isHttps(a.url)) return { ok: false, error: 'apk-url' };
    if (a.size !== undefined && a.size !== null && (!isInt(a.size) || a.size < 1)) return { ok: false, error: 'apk-size' };
    if (a.sha256 !== undefined && a.sha256 !== null && !isSha256(a.sha256)) return { ok: false, error: 'apk-sha256' };
    apk = { url: a.url, size: a.size || 0, sha256: a.sha256 ? a.sha256.toLowerCase() : '' };
  }
  return { ok: true, m: { versionName: name, versionCode: l.versionCode, releaseDate: date, notes: notes, minSupportedVersionCode: min, apk: apk } };
}

/* Decide what to tell the user. installed = {versionCode, versionName, packageName}.
   status: 'none' | 'optional' | 'mandatory' | 'invalid'. 'none' covers: up to date, newer than manifest,
   no APK published yet. A mandatory flag without a downloadable APK is shown as 'none' (never a dead end). */
export function decide(installed, parsed) {
  if (!parsed || !parsed.ok) return { status: 'invalid', reason: parsed ? parsed.error : 'missing' };
  if (!installed || !isInt(installed.versionCode)) return { status: 'invalid', reason: 'installed' };
  if (installed.packageName && installed.packageName !== APP_ID) return { status: 'invalid', reason: 'package' };
  var m = parsed.m;
  if (!m.apk) return { status: 'none', reason: 'no-apk' };
  if (compareCodes(installed.versionCode, m.versionCode) >= 0) return { status: 'none', reason: 'up-to-date' };
  var mandatory = installed.versionCode < m.minSupportedVersionCode;
  return { status: mandatory ? 'mandatory' : 'optional', update: m };
}

/* Throttle automatic checks. state = {last:number|0, later:{code,until}|null}. */
export function shouldAutoCheck(state, now) {
  var last = state && isInt(state.last) ? state.last : 0;
  return !(last && now >= last && now - last < CHECK_EVERY_MS);
}
export function isSnoozed(state, versionCode, now) {
  var l = state && state.later;
  return !!(l && l.code === versionCode && isInt(l.until) && l.until > now);
}
export function formatSize(n) {
  if (!isInt(n) || n <= 0) return '';
  var mb = n / 1048576; return mb >= 1 ? (Math.round(mb * 10) / 10) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
}
/* Map native/network error codes to stable keys the UI translates. */
export var ERR = { OFFLINE: 'offline', SERVER: 'server', MANIFEST: 'manifest', DOWNLOAD: 'download', CHECKSUM: 'checksum', STORAGE: 'storage', INCOMPATIBLE: 'incompatible', PERMISSION: 'permission', CANCELLED: 'cancelled', INSTALL: 'install', UNKNOWN: 'unknown' };
export function errKey(code) { var k = String(code || '').toLowerCase(); for (var n in ERR) if (ERR[n] === k) return k; return ERR.UNKNOWN; }
