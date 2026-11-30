/* Online/offline status. Single place that knows about connectivity. */
var subs = [];
export function isOnline() { return navigator.onLine !== false; }
export function onNetworkChange(fn) { subs.push(fn); }
function fire() { subs.forEach(function (f) { try { f(isOnline()); } catch (e) {} }); }
addEventListener('online', fire);
addEventListener('offline', fire);
export function fetchJSON(url, ms) {
  var ctl = typeof AbortController === 'function' ? new AbortController() : null;
  var t = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 8000);
  return fetch(url, ctl ? { signal: ctl.signal, cache: 'no-store' } : { cache: 'no-store' })
    .then(function (r) { clearTimeout(t); if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
    .catch(function (e) { clearTimeout(t); throw e; });
}
