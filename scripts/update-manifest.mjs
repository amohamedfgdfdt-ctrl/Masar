/* Writes update.json for a REAL published APK. Usage:
   node scripts/update-manifest.mjs --apk <file> --url <https url of the published asset> [--notes release-notes/<v>.txt] [--min <code>] [--out update.json]
   versionName/versionCode come from android/app/build.gradle; size and sha256 are computed from the file. */
import fs from 'node:fs';
import crypto from 'node:crypto';

export function readGradle(txt) {
  var c = /versionCode\s+(\d+)/.exec(txt), n = /versionName\s+"([^"]+)"/.exec(txt);
  if (!c || !n) throw new Error('versionCode/versionName not found in build.gradle');
  return { versionCode: +c[1], versionName: n[1] };
}
export function buildManifest(o) {
  if (!/^https:\/\/[^\s/]+\/\S+$/.test(o.url)) throw new Error('--url must be an https URL of the published APK');
  if (!/^[0-9a-f]{64}$/.test(o.sha256)) throw new Error('bad sha256');
  if (!(o.size > 0)) throw new Error('bad size');
  return { schema: 1, package: 'com.masar.app', latest: { versionCode: o.versionCode, versionName: o.versionName, releaseDate: o.date, notes: o.notes, minSupportedVersionCode: o.min, apk: { url: o.url, size: o.size, sha256: o.sha256 } } };
}
function arg(k, d) { var i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; }
if (process.argv[1] && process.argv[1].endsWith('update-manifest.mjs')) {
  var apk = arg('apk'), url = arg('url');
  if (!apk || !url) { console.error('usage: --apk FILE --url HTTPS_URL [--notes FILE] [--min CODE] [--out update.json]'); process.exit(2); }
  var g = readGradle(fs.readFileSync('android/app/build.gradle', 'utf8'));
  var buf = fs.readFileSync(apk), notesFile = arg('notes', 'release-notes/' + g.versionName + '.txt');
  var notes = fs.existsSync(notesFile) ? fs.readFileSync(notesFile, 'utf8').split('\n').map(function (s) { return s.trim(); }).filter(Boolean) : [];
  var prev = {}; try { prev = JSON.parse(fs.readFileSync(arg('out', 'update.json'), 'utf8')).latest || {}; } catch (e) {}
  var min = arg('min') !== undefined ? +arg('min') : (prev.minSupportedVersionCode || 1);
  var m = buildManifest({ ...g, url: url, size: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), date: new Date().toISOString().slice(0, 10), notes: notes, min: min });
  fs.writeFileSync(arg('out', 'update.json'), JSON.stringify(m, null, 2) + '\n');
  console.log('wrote', arg('out', 'update.json'), g.versionName, g.versionCode, buf.length, 'bytes');
}
