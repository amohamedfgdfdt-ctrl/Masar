/* Backup validation, export, import (full replacement), undo, and schema migration.
   Phase 1.1 safety semantics kept exactly; Phase 2 adds the city and padj sections (backup_format 3). */
import {
  DV_VERSION, BACKUP_FORMAT, CORE_V1, BACKUP_KEYS, BACKUP_KEYS_V2, DEFAULTS, LABELS,
  PREFIX, APP_ID, MAX_FILE_BYTES, RE_DATE, PRAYER_EN, log, clone
} from './constants.js';
import { storageAvailable, safeLoad } from './storage.js';

function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
function isStr(x) { return typeof x === 'string'; }
function isNum(x) { return typeof x === 'number' && isFinite(x); }
function badKey(k) { return k === '__proto__' || k === 'constructor' || k === 'prototype'; }

/* ---------- validation ---------- */
export function validateData(key, v, errs) {
  var i, k, t, p;
  function bad(msg) { errs.push('قسم ' + (LABELS[key] || key) + ' فيه بيانات غير صالحة'); }
  switch (key) {
    case 'tasks':
      if (!Array.isArray(v)) return bad('must be a list');
      if (v.length > 50000) return bad('too many items');
      for (i = 0; i < v.length; i++) {
        t = v[i];
        if (!isObj(t)) return bad('item ' + i + ' is not an object');
        if (!(isStr(t.id) || isNum(t.id)) || !isStr(t.n) || !isStr(t.d) || !RE_DATE.test(t.d) || typeof t.done !== 'boolean') return bad('item ' + i + ' has wrong fields');
        if (t.s !== undefined) {
          if (!Array.isArray(t.s)) return bad('item ' + i + ' subtasks invalid');
          for (p = 0; p < t.s.length; p++) if (!isObj(t.s[p]) || !isStr(t.s[p].n) || typeof t.s[p].done !== 'boolean') return bad('item ' + i + ' subtask ' + p + ' invalid');
        }
        if (t.w !== undefined && !isStr(t.w)) return bad('item ' + i + ' bad link');
      }
      return;
    case 'notes':
      if (!Array.isArray(v)) return bad('must be a list');
      if (v.length > 50000) return bad('too many items');
      for (i = 0; i < v.length; i++) if (!isObj(v[i]) || !isStr(v[i].x)) return bad('item ' + i + ' invalid');
      return;
    case 'pr':
    case 'ad':
    case 'wm':
      if (!isObj(v)) return bad('must be an object');
      for (k in v) {
        if (badKey(k) || !RE_DATE.test(k) || !isObj(v[k])) return bad('bad entry ' + k);
        for (p in v[k]) if (badKey(p)) return bad('bad entry ' + k);
        if (key === 'ad') for (p in v[k]) if (!isNum(v[k][p])) return bad('bad counter at ' + k);
      }
      return;
    case 'hist':
      if (!isObj(v)) return bad('must be an object');
      for (k in v) if (badKey(k) || !RE_DATE.test(k) || !isNum(v[k]) || v[k] < 0 || v[k] > 100) return bad('bad entry ' + k);
      return;
    case 'goal':
      if (!isStr(v) || v.length > 1000) return bad('must be text');
      return;
    case 'wk':
      if (!isObj(v)) return bad('must be an object');
      for (k in v) {
        if (!/^[0-6]$/.test(k) || !Array.isArray(v[k])) return bad('bad day ' + k);
        for (i = 0; i < v[k].length; i++) {
          t = v[k][i];
          if (!isObj(t) || !isStr(t.id) || !isStr(t.n)) return bad('bad item in day ' + k);
          if (t.s !== undefined) {
            if (!Array.isArray(t.s)) return bad('bad subtasks in day ' + k);
            for (p = 0; p < t.s.length; p++) if (!isStr(t.s[p])) return bad('bad subtask in day ' + k);
          }
        }
      }
      return;
    case 'loc':
      if (v === null) return;
      if (!isObj(v) || !isNum(v.lat) || !isNum(v.lon) || v.lat < -90 || v.lat > 90 || v.lon < -180 || v.lon > 180) return bad('bad coordinates');
      return;
    case 'nen':
      if (v !== null && typeof v !== 'boolean') return bad('must be true/false');
      return;
    case 'city':
      if (!isStr(v) || v.length > 60) return bad('must be text');
      return;
    case 'padj':
      if (!isObj(v)) return bad('must be an object');
      for (k in v) {
        if (PRAYER_EN.indexOf(k) === -1) return bad('unknown prayer ' + k);
        if (!isNum(v[k]) || Math.floor(v[k]) !== v[k] || v[k] < -60 || v[k] > 60) return bad('adjustment out of range at ' + k);
      }
      return;
  }
}

/* text: raw JSON text of a backup file. Returns {ok, errors[], backup?, legacy?, missing?, summary?} */
export function validateBackupText(text) {
  var obj;
  if (!isStr(text) || !text.length) return { ok: false, errors: ['الملف فاضي'] };
  if (text.length > MAX_FILE_BYTES) return { ok: false, errors: ['الملف كبير جدًا'] };
  try { obj = JSON.parse(text); } catch (e) { return { ok: false, errors: ['الملف مش بصيغة JSON سليمة'] }; }
  return validateBackup(obj);
}
function labelList(keys) { return keys.map(function (k) { return LABELS[k] || k; }).join('، '); }
/* On success, backup is always the NORMALIZED full backup (current format): every section present.
   Sections an older file did not carry are filled with empty defaults, and listed in `missing`. */
export function validateBackup(obj) {
  var errs = [], i, k, data, fmt, required, miss = [], present = {}, out = {}, absent = [];
  if (!isObj(obj)) return { ok: false, errors: ['شكل الملف غير صحيح'] };
  if (obj.app !== APP_ID) return { ok: false, errors: ['الملف ده مش نسخة احتياطية من مَسَار'] };
  if (typeof obj.dv_version !== 'number' || Math.floor(obj.dv_version) !== obj.dv_version || obj.dv_version < 1) return { ok: false, errors: ['رقم إصدار البيانات غير صالح'] };
  if (obj.dv_version > DV_VERSION) return { ok: false, errors: ['النسخة دي من إصدار أحدث من التطبيق. حدّث التطبيق الأول'] };
  fmt = obj.backup_format === undefined ? 1 : obj.backup_format;
  if (typeof fmt !== 'number' || Math.floor(fmt) !== fmt || fmt < 1) return { ok: false, errors: ['صيغة النسخة غير صالحة'] };
  if (fmt > BACKUP_FORMAT) return { ok: false, errors: ['النسخة دي بصيغة أحدث من التطبيق. حدّث التطبيق الأول'] };
  if (!isObj(obj.data)) return { ok: false, errors: ['بيانات النسخة مفقودة'] };
  data = obj.data;
  for (i = 0; i < BACKUP_KEYS.length; i++) { k = BACKUP_KEYS[i]; present[k] = Object.prototype.hasOwnProperty.call(data, k); }
  required = fmt >= 3 ? BACKUP_KEYS : fmt === 2 ? BACKUP_KEYS_V2 : CORE_V1;
  for (i = 0; i < required.length; i++) if (!present[required[i]]) miss.push(required[i]);
  if (miss.length) return { ok: false, errors: ['النسخة ناقصة. الأقسام الناقصة: ' + labelList(miss)] };
  for (i = 0; i < BACKUP_KEYS.length; i++) { k = BACKUP_KEYS[i]; if (present[k]) validateData(k, data[k], errs); }
  if (errs.length) return { ok: false, errors: errs };
  for (i = 0; i < BACKUP_KEYS.length; i++) {
    k = BACKUP_KEYS[i];
    if (present[k]) out[k] = clone(data[k]); else { out[k] = clone(DEFAULTS[k]); absent.push(k); }
  }
  var nb = { app: APP_ID, dv_version: obj.dv_version, backup_format: BACKUP_FORMAT, exported_at: isStr(obj.exported_at) ? obj.exported_at : null, data: out };
  return { ok: true, errors: [], backup: nb, legacy: fmt < BACKUP_FORMAT, missing: absent, summary: summarize(nb) };
}
export function summarize(b) {
  var d = b.data || {}, n = 0, k;
  for (k in (d.pr || {})) n++;
  return {
    tasks: Array.isArray(d.tasks) ? d.tasks.length : 0,
    notes: Array.isArray(d.notes) ? d.notes.length : 0,
    prayerDays: n,
    historyDays: d.hist ? Object.keys(d.hist).length : 0,
    goal: !!(d.goal && d.goal.length),
    exportedAt: b.exported_at || null
  };
}

/* ---------- export ---------- */
/* Always writes every section (current format), using the empty default when a section was never stored. */
export function buildBackup(st, now) {
  var data = {}, i, k, r, corrupt = [];
  for (i = 0; i < BACKUP_KEYS.length; i++) {
    k = BACKUP_KEYS[i];
    r = safeLoad(st, k, undefined);
    if (r.corrupt) corrupt.push(k);
    data[k] = r.value === undefined ? clone(DEFAULTS[k]) : r.value;
  }
  if (corrupt.length) log('export-corrupt-sections', corrupt.join(','));
  return { app: APP_ID, dv_version: DV_VERSION, backup_format: BACKUP_FORMAT, exported_at: (now || new Date()).toISOString(), data: data };
}

/* ---------- low level helpers for whole-dataset writes ---------- */
export function rawSnapshot(st) {
  var snap = {}, i, k;
  for (i = 0; i < BACKUP_KEYS.length; i++) {
    k = BACKUP_KEYS[i];
    try { snap[k] = st.getItem(PREFIX + k); } catch (e) { snap[k] = null; }
  }
  return snap;
}
function rollback(st, snap) {
  var k;
  for (k in snap) {
    try { if (snap[k] === null) st.removeItem(PREFIX + k); else st.setItem(PREFIX + k, snap[k]); } catch (e) { log('rollback-failed', k + ':' + (e && e.name)); }
  }
}
/* writes one stored value (a raw string, or null = remove) and checks it by reading it back */
function putRaw(st, k, str) {
  if (str === null) { st.removeItem(PREFIX + k); if (st.getItem(PREFIX + k) !== null) throw new Error('verify'); return; }
  st.setItem(PREFIX + k, str);
  if (st.getItem(PREFIX + k) !== str) throw new Error('verify');
}
function errName(e) { return (e && (e.name || e.message)) || 'error'; }

/* ---------- import: full replacement, with automatic safety copy and rollback ---------- */
/* Policy: a restore REPLACES the whole user dataset (all sections). Nothing from the old device data survives
   except device-only caches (prayer-time cache, notification flags, last-export date). */
export function importBackup(st, text, now) {
  var v = validateBackupText(text), snap, k, i, d, val, str, rec;
  if (!v.ok) return { ok: false, stage: 'validate', errors: v.errors };
  if (!storageAvailable(st)) return { ok: false, stage: 'storage', errors: ['التخزين في المتصفح مش شغال'] };
  snap = rawSnapshot(st);
  rec = JSON.stringify({ app: APP_ID, dv_version: DV_VERSION, saved_at: (now || new Date()).toISOString(), consumed: false, raw: snap });
  try {
    st.setItem(PREFIX + 'autobackup', rec);
    if (st.getItem(PREFIX + 'autobackup') !== rec) throw new Error('verify');
  } catch (e) {
    log('import-safety-copy-failed', errName(e));
    return { ok: false, stage: 'safety-copy', errors: ['مقدرتش أحفظ نسخة أمان من بياناتك الحالية، فمستعدتش حاجة'] };
  }
  d = v.backup.data;
  try {
    for (i = 0; i < BACKUP_KEYS.length; i++) {
      k = BACKUP_KEYS[i]; val = d[k];
      str = ((k === 'loc' || k === 'nen') && val === null) ? null : JSON.stringify(val);
      putRaw(st, k, str);
    }
    st.setItem(PREFIX + 'version', String(DV_VERSION));
  } catch (e) {
    log('import-write-failed', k + ':' + errName(e));
    rollback(st, snap);
    return { ok: false, stage: 'write', errors: ['حصل خطأ أثناء الكتابة، رجّعنا بياناتك زي ما كانت'] };
  }
  return { ok: true, summary: v.summary, legacy: v.legacy, missing: v.missing };
}

/* ---------- undo of the last restore (safety copy), usable exactly once ---------- */
export function readAutoBackup(st) {
  var raw, o, k, i, errs = [], p;
  try { raw = st.getItem(PREFIX + 'autobackup'); } catch (e) { return { state: 'none' }; }
  if (!raw) return { state: 'none' };
  try { o = JSON.parse(raw); } catch (e) { return { state: 'invalid' }; }
  if (!isObj(o) || o.app !== APP_ID) return { state: 'invalid' };
  if (o.consumed === true) return { state: 'consumed' };
  if (!isObj(o.raw)) return { state: 'invalid' };
  for (i = 0; i < BACKUP_KEYS.length; i++) {
    k = BACKUP_KEYS[i];
    if (!Object.prototype.hasOwnProperty.call(o.raw, k)) {
      /* copies made by Phase 1/1.1 predate the city/padj sections: treat them as absent (removed on undo) */
      if (BACKUP_KEYS_V2.indexOf(k) !== -1) return { state: 'invalid' };
      o.raw[k] = null;
      continue;
    }
    if (o.raw[k] === null) continue;
    if (!isStr(o.raw[k])) return { state: 'invalid' };
    try { p = JSON.parse(o.raw[k]); } catch (e) { return { state: 'invalid' }; }
    validateData(k, p, errs);
  }
  if (errs.length) return { state: 'invalid' };
  return { state: 'ok', rec: o };
}
export function hasAutoBackup(st) { return readAutoBackup(st).state === 'ok'; }
export function autoBackupInfo(st) { var r = readAutoBackup(st); return r.state === 'ok' ? { savedAt: r.rec.saved_at || null } : null; }
/* returns {ok:true} or {ok:false, reason:'none'|'consumed'|'invalid'|'write'|'consume'} */
export function restoreAutoBackup(st, now) {
  var r = readAutoBackup(st), cur, k, i, mark;
  if (r.state !== 'ok') return { ok: false, reason: r.state };
  cur = rawSnapshot(st);
  try {
    for (i = 0; i < BACKUP_KEYS.length; i++) { k = BACKUP_KEYS[i]; putRaw(st, k, r.rec.raw[k]); }
  } catch (e) {
    log('undo-write-failed', k + ':' + errName(e));
    rollback(st, cur);
    return { ok: false, reason: 'write' };
  }
  /* mark consumed (drops the stored copy so it cannot be applied twice). If that cannot be done, undo the undo. */
  mark = JSON.stringify({ app: APP_ID, consumed: true, saved_at: r.rec.saved_at || null, consumed_at: (now || new Date()).toISOString() });
  try { st.setItem(PREFIX + 'autobackup', mark); if (st.getItem(PREFIX + 'autobackup') !== mark) throw new Error('verify'); }
  catch (e) {
    try { st.removeItem(PREFIX + 'autobackup'); } catch (e2) {}
    if (readAutoBackup(st).state === 'ok') { log('undo-consume-failed', errName(e)); rollback(st, cur); return { ok: false, reason: 'consume' }; }
  }
  return { ok: true };
}

/* ---------- schema version / migration ---------- */
/* Data written before Phase 1 has no dv_version. Its structure equals version 1, so nothing is converted.
   A verified full safety copy is stored first on every attempt; if that copy cannot be saved, the version is NOT
   recorded (the migration does not proceed), the data is left untouched, and the caller gets a reason to show.
   Returns {ok, migrated, reason?, error?}. reason: no-storage | read | newer | safety-copy | write */
export function migrate(st) {
  if (!st) { log('migrate-no-storage', ''); return { ok: false, migrated: false, reason: 'no-storage' }; }
  var cur, snap, any = false, k, str;
  try { cur = st.getItem(PREFIX + 'version'); } catch (e) { log('migrate-read-failed', errName(e)); return { ok: false, migrated: false, reason: 'read', error: errName(e) }; }
  if (cur !== null && isNaN(+cur)) cur = null;
  if (cur !== null && +cur === DV_VERSION) return { ok: true, migrated: false };
  if (cur !== null && +cur > DV_VERSION) { log('migrate-newer', String(cur)); return { ok: false, migrated: false, reason: 'newer' }; }
  snap = rawSnapshot(st);
  for (k in snap) if (snap[k] !== null) any = true;
  if (any) {
    str = JSON.stringify({ app: APP_ID, from: cur === null ? 0 : +cur, saved_at: new Date().toISOString(), raw: snap });
    try { st.setItem(PREFIX + 'premigrate', str); if (st.getItem(PREFIX + 'premigrate') !== str) throw new Error('verify'); }
    catch (e) { log('premigrate-failed', errName(e)); return { ok: false, migrated: false, reason: 'safety-copy', error: errName(e) }; }
  }
  try { st.setItem(PREFIX + 'version', String(DV_VERSION)); if (st.getItem(PREFIX + 'version') !== String(DV_VERSION)) throw new Error('verify'); }
  catch (e) { log('migrate-version-write-failed', errName(e)); return { ok: false, migrated: false, reason: 'write', error: errName(e) }; }
  return { ok: true, migrated: true, hadData: any };
}
