import { defineConfig } from 'vite';
import fs from 'node:fs';

/* Files that must keep their exact name and URL (manifest, service worker, PWA icons). */
function copyStatic() {
  return {
    name: 'masar-copy-static',
    apply: 'build',
    transformIndexHtml: { order: 'post', handler(html) { return html.replace(/(<link rel="manifest" href=")[^"]*(")/, '$1' + (process.env.VITE_BASE || '/Masar/') + 'manifest.json$2'); } },
    closeBundle() {
      fs.readdirSync('dist/assets').filter(function (f) { return /^manifest-.*\.json$/.test(f); }).forEach(function (f) { fs.unlinkSync('dist/assets/' + f); });
      var webFiles = ['manifest.json', 'update.json', 'sw.js']; if ((process.env.VITE_BASE || '/Masar/') !== './') webFiles.push('masar-debug.apk'); webFiles.forEach(function (f) { if (fs.existsSync(f)) fs.copyFileSync(f, 'dist/' + f); });
      fs.cpSync('icons', 'dist/icons', { recursive: true });
    }
  };
}

/* GitHub Pages serves this project at /Masar/. Override with VITE_BASE if the repo is renamed. */
export default defineConfig({
  base: process.env.VITE_BASE || '/Masar/',
  publicDir: false,
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2019', assetsInlineLimit: 0 },
  plugins: [copyStatic()]
});
