/* Runs after `vite build`: writes the precache list and a content-hash version into dist/sw.js. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
var dist = 'dist', files = [];
(function walk(d) {
  fs.readdirSync(d, { withFileTypes: true }).forEach(function (e) {
    var p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else files.push(p);
  });
})(dist);
var rel = files.map(function (f) { return path.relative(dist, f).split(path.sep).join('/'); })
  .filter(function (f) { return f !== 'sw.js' && f !== 'update.json' && !/\.apk$/i.test(f); }).sort();
var h = crypto.createHash('sha256');
rel.forEach(function (f) { h.update(f); h.update(fs.readFileSync(path.join(dist, f))); });
var ver = h.digest('hex').slice(0, 10);
var sw = fs.readFileSync(path.join(dist, 'sw.js'), 'utf8')
  .replace("var VERSION = 'dev';", "var VERSION = '" + ver + "';")
  .replace('var PRECACHE = []; /*__PRECACHE__*/', 'var PRECACHE = ' + JSON.stringify(rel.map(function (f) { return './' + f; })) + ';');
fs.writeFileSync(path.join(dist, 'sw.js'), sw);
console.log('sw.js: version', ver, '-', rel.length, 'files precached');
