// Optional browser check (not part of npm test): the update UI with a MOCKED native plugin and fetch.
// This is a simulation in headless Chrome, not a device. Chrome must run with --remote-debugging-port=9333 --remote-allow-origins='*'.
const PORT = process.argv[2] || '8773', sleep = ms => new Promise(r => setTimeout(r, ms));
const targets = await (await fetch('http://127.0.0.1:9333/json')).json();
const ws = new WebSocket(targets.find(x => x.type === 'page').webSocketDebuggerUrl);
let id = 0; const pend = new Map(); const errors = [];
await new Promise(r => ws.onopen = r);
ws.onmessage = m => { const d = JSON.parse(m.data);
  if (d.method === 'Runtime.exceptionThrown') errors.push('EXC ' + JSON.stringify(d.params.exceptionDetails).slice(0, 300));
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push('CONSOLE.ERROR ' + JSON.stringify(d.params.args.map(a => a.value || a.description)).slice(0, 200));
  if (d.id && pend.has(d.id)) pend.get(d.id)(d); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (!r.result || !r.result.result) return 'NORESULT ' + JSON.stringify(r).slice(0, 150); return r.result.exceptionDetails ? 'ERR ' + JSON.stringify(r.result.exceptionDetails).slice(0, 200) : r.result.result.value; };
let pass = 0, fail = 0; const ck = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + x)); };
const click = s => ev(`(()=>{const e=document.querySelector(${JSON.stringify(s)});if(!e)return 'MISSING';e.click();return 'ok'})()`);
const MOCK = `(()=>{
  window.__calls=[]; window.__perm=false; window.__mand=false;
  const listeners={};
  window.__masarUpdateTest=new Proxy({},{get:(t,k)=>{ if(k==='then')return undefined;
      return (...a)=>{ window.__calls.push('MasarUpdate.'+String(k));
          if(k==='getInfo')return Promise.resolve({versionCode:8,versionName:'1.7',packageName:'com.masar.app',canInstall:window.__perm});
          if(k==='addListener'){listeners[a[0]]=a[1];return Promise.resolve({remove(){}});}
          if(k==='download')return new Promise(r=>{let p=0;const t=setInterval(()=>{p+=25;listeners.downloadProgress&&listeners.downloadProgress({received:p*150000,total:15000000});if(p>=100){clearInterval(t);r({});}},120);});
          if(k==='install')return Promise.resolve(window.__perm?{started:true}:{needsPermission:true});
          return Promise.resolve({});
      };}});
  const of=window.fetch.bind(window);
  window.fetch=(u,o)=>{ if(String(u).includes('update.json')){ window.__calls.push('fetch:update.json');
    const apk={url:'https://github.com/o/r/releases/download/v1.8/Masar-1.8.apk',size:15000000,sha256:'a'.repeat(64)};
    return Promise.resolve({ok:true,text:async()=>JSON.stringify({schema:1,package:'com.masar.app',latest:{versionCode:9,versionName:'1.8',releaseDate:'2026-12-10',notes:['ميزة جديدة','إصلاحات'],minSupportedVersionCode:window.__mand?9:1,apk}})}); }
    return of(u,o); };
})()`;
await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); await send('Network.setBypassServiceWorker', { bypass: true });
await send('Page.addScriptToEvaluateOnNewDocument', { source: MOCK });
for (const w of [390, 320]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: 740, deviceScaleFactor: 2, mobile: true });
  await ev('localStorage.clear()');
  await send('Page.navigate', { url: 'http://localhost:' + PORT + '/Masar/index.html' }); await sleep(1800);
  ck(w + ': startup is not delayed (no manifest request in the first 2s)', !(await ev('window.__calls.includes("fetch:update.json")')));
  await sleep(3500);
  ck(w + ': startup check ran once, quietly', (await ev('window.__calls.filter(c=>c==="fetch:update.json").length')) === 1);
  ck(w + ': dashboard card for the optional update', await ev(`!!document.querySelector('.dupd') && document.querySelector('.dupd').innerText.includes('1.8')`));
  ck(w + ': card does not overflow', await ev(`(()=>{const r=document.querySelector('.dupd').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&document.documentElement.scrollWidth<=innerWidth})()`));
  await click('.dupd'); await sleep(300);
  const t1 = await ev(`document.getElementById('shb').innerText.replace(/\\s+/g,' ')`);
  ck(w + ': sheet shows installed, new version, notes, size, Install and Later', /1\.7/.test(t1) && /1\.8/.test(t1) && /ميزة جديدة/.test(t1) && /MB/.test(t1) && /تحميل وتثبيت/.test(t1) && /لاحقًا/.test(t1), t1);
  ck(w + ': sheet fits the viewport', await ev(`(()=>{const r=document.getElementById('sh').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0})()`));
  if (w === 390) await send('Page.captureScreenshot', { format: 'png' }).then(r => import('node:fs').then(f => f.writeFileSync('/tmp/upd-sheet.png', Buffer.from(r.result.data, 'base64'))));
  await click('[data-updgo]'); await sleep(350);
  ck(w + ': progress bar shown while downloading', await ev(`!!document.querySelector('#shb [role=progressbar]') && /%/.test(document.getElementById('shb').innerText)`));
  await sleep(900);
  const t2 = await ev(`document.getElementById('shb').innerText.replace(/\\s+/g,' ')`);
  ck(w + ': install permission step offered (no silent install)', /فتح الإعدادات/.test(t2) && /كمّل التثبيت/.test(t2), t2);
  await ev('window.__perm=true'); await click('[data-updretry]'); await sleep(300);
  ck(w + ': installer launched after permission', await ev(`window.__calls.includes('MasarUpdate.install')`) && /شاشة التثبيت/.test(await ev(`document.getElementById('shb').innerText`)));
  await click('#shx'); await sleep(400);
  // settings row + manual check
  await click('.gear'); await sleep(350);
  ck(w + ': settings has the updates row with installed version', await ev(`document.getElementById('shb').innerText.includes('فحص التحديث')`) && /1\.7/.test(await ev(`document.getElementById('upv').textContent`)));
  await click('[data-updcheck]'); await sleep(500);
  ck(w + ': manual check hits the network again', (await ev('window.__calls.filter(c=>c==="fetch:update.json").length')) >= 2);
  await click('#shx');
}
// mandatory: opens by itself, no Later button
await send('Page.navigate', { url: 'about:blank' });
await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: '1' }).catch(() => {});
await send('Page.addScriptToEvaluateOnNewDocument', { source: MOCK.replace('window.__mand=false', 'window.__mand=true') });
await send('Page.navigate', { url: 'http://localhost:' + PORT + '/Masar/index.html' }); await ev('localStorage.clear()'); await send('Page.navigate', { url: 'http://localhost:' + PORT + '/Masar/index.html' }); await sleep(6500);
const mt = await ev(`document.getElementById('shb').innerText.replace(/\\s+/g,' ')`);
ck('mandatory update opens the sheet by itself, without a Later button', /تحميل وتثبيت/.test(mt) && !/لاحقًا/.test(mt) && await ev(`document.getElementById('sh').classList.contains('on')`), mt);
// web (not native): no UI, no request
await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: '2' }).catch(() => {});
console.log('errors:', errors.length, errors.slice(0, 5));
ck('no console errors / exceptions', errors.length === 0);
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
