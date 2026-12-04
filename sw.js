/* مَسَار service worker. Scope: the folder it is served from (/Masar/ on GitHub Pages).
   VERSION and PRECACHE are filled in by scripts/inject-sw.js after `vite build`. */
var VERSION = 'dev';
var PRECACHE = []; /*__PRECACHE__*/
var CACHE = 'masar-' + VERSION;
var BASE = self.registration.scope;

self.addEventListener('install', function (e) {
  /* First install: activate right away. Later updates wait for the user to approve (SKIP_WAITING message). */
  if (!self.registration.active) self.skipWaiting();
  var urls = ['./', './index.html', './manifest.json'].concat(PRECACHE);
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(urls.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () {}); }));
  }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('masar-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('message', function (e) { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });

function sameOrigin(u) { return u.indexOf(BASE) === 0; }
function put(req, res) {
  if (!res || !res.ok || res.type !== 'basic') return res;
  var copy = res.clone();
  caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
  return res;
}
self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET' || !sameOrigin(r.url) || /(\.apk|update\.json)(\?|$)/i.test(r.url)) return; /* never touch Aladhan or any external request */
  if (r.mode === 'navigate') {
    e.respondWith(
      new Promise(function (resolve, reject) {
        var t = setTimeout(reject, 4000);
        fetch(r).then(function (res) { clearTimeout(t); resolve(put(new Request(BASE + 'index.html'), res) || res); }, function (er) { clearTimeout(t); reject(er); });
      }).catch(function () { return caches.match('./index.html').then(function (m) { return m || caches.match('./'); }); })
    );
    return;
  }
  /* Assets: cache first, refresh in the background. Failed responses are never stored. */
  e.respondWith(caches.match(r).then(function (hit) {
    var net = fetch(r).then(function (res) { return put(r, res); }).catch(function () { return hit; });
    return hit || net;
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(function (l) {
    for (var i = 0; i < l.length; i++) { if ('focus' in l[i]) return l[i].focus(); }
    return self.clients.openWindow('./');
  }));
});
