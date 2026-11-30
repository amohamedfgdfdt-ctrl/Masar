/* Safe storage access. Never throws. */
import { PREFIX } from './constants.js';

export function getStorage(win) {
  try { var s = (win || (typeof window !== 'undefined' ? window : {})).localStorage; return s || null; } catch (e) { return null; }
}
export function storageAvailable(st) {
  if (!st) return false;
  try {
    var k = PREFIX + '__probe';
    st.setItem(k, '1');
    var ok = st.getItem(k) === '1';
    st.removeItem(k);
    return ok;
  } catch (e) { return false; }
}
/* returns {ok:boolean, error?:string}. Never throws. */
export function safeSave(st, key, value) {
  if (!st) return { ok: false, error: 'unavailable' };
  try { st.setItem(PREFIX + key, JSON.stringify(value)); return { ok: true }; }
  catch (e) { return { ok: false, error: (e && e.name) || 'error' }; }
}
/* returns {value, corrupt}. A corrupt value is copied to dv_corrupt_<key> before the default is used,
   so the next save can never destroy the only copy. */
export function safeLoad(st, key, def) {
  if (!st) return { value: def, corrupt: false };
  var raw = null;
  try { raw = st.getItem(PREFIX + key); } catch (e) { return { value: def, corrupt: false }; }
  if (raw === null || raw === '') return { value: def, corrupt: false };
  try {
    var v = JSON.parse(raw);
    return { value: v === null || v === undefined ? def : v, corrupt: false };
  } catch (e) {
    try { if (st.getItem(PREFIX + 'corrupt_' + key) === null) st.setItem(PREFIX + 'corrupt_' + key, raw); } catch (e2) {}
    return { value: def, corrupt: true };
  }
}
