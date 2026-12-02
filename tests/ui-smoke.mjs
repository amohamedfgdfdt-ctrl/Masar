// Optional browser check (not part of npm test). Needs google-chrome and a built dist served under /Masar/.
// Usage: node tests/ui-smoke.mjs <port>   (chrome must already run with --remote-debugging-port=9333 --remote-allow-origins='*')
const PORT = process.argv[2] || '8769', sleep = ms => new Promise(r => setTimeout(r, ms));
const targets = await (await fetch('http://127.0.0.1:9333/json')).json();
const ws = new WebSocket(targets.find(x => x.type === 'page').webSocketDebuggerUrl);
let id = 0; const pend = new Map(); const errors = [];
await new Promise(r => ws.onopen = r);
ws.onmessage = m => { const d = JSON.parse(m.data);
  if (d.method === 'Runtime.exceptionThrown') errors.push('EXC ' + JSON.stringify(d.params.exceptionDetails).slice(0, 200));
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push('CONSOLE.ERROR ' + JSON.stringify(d.params.args.map(a => a.value || a.description)).slice(0, 200));
  if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error' && !/favicon|404|navigator.vibrate/.test(d.params.entry.text + d.params.entry.url)) errors.push('LOG ' + d.params.entry.text.slice(0, 160));
  if (d.id && pend.has(d.id)) pend.get(d.id)(d); };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.text : r.result.result.value; };
let pass = 0, fail = 0; const ck = (n, c, extra) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + extra)); };
const click = async s => ev(`(()=>{const e=document.querySelector(${JSON.stringify(s)});if(!e)return 'MISSING';e.click();return 'ok'})()`);
const url = 'http://localhost:' + PORT + '/Masar/index.html';
await send('Runtime.enable'); await send('Page.enable'); await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
const today = await (async () => { await send('Page.navigate', { url }); await sleep(2500); return ev(`(()=>{const d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)})()`); })();
const addDays = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
await ev(`localStorage.clear();localStorage.setItem('dv_version','2');
localStorage.setItem('dv_tasks',JSON.stringify([{id:'a1',n:'Gym',d:'${addDays(today, -53)}',done:true,s:[]},{id:'a2',n:'قديمة مفتوحة',d:'${addDays(today, -3)}',done:false,s:[]},{id:'a3',n:'مهمة النهارده',d:'${today}',done:false,s:[]}]));
localStorage.setItem('dv_habits',JSON.stringify([{id:'h1',n:'قراءة',desc:'',ic:'book',cat:'study',fr:{t:'daily'},sd:'${addDays(today, -40)}',paused:false,pz:[],created:'${addDays(today, -40)}'}]));
localStorage.setItem('dv_hlog',JSON.stringify({h1:['${addDays(today, -1)}','${addDays(today, -2)}','${addDays(today, -35)}']}));
localStorage.setItem('dv_goals',JSON.stringify([{id:'g1',n:'اقرأ 12 كتاب',desc:'',type:'long',cat:'life',sd:'${addDays(today, -30)}',td:null,unit:'كتاب',target:12,cur:3,pr:0,pm:'manual',ms:[],st:'active',created:'${addDays(today, -30)}',doneAt:null},{id:'g2',n:'مشروع',desc:'',type:'short',cat:'work',sd:'${addDays(today, -5)}',td:null,unit:'',target:null,cur:0,pr:0,pm:'milestones',ms:[{id:'m1',n:'الخطوة الأولى',done:false}],st:'active',created:'${addDays(today, -5)}',doneAt:null}]));`);
await send('Page.navigate', { url: url + '?a=1' }); await sleep(3000);
// dashboard
const dash = await ev(`document.getElementById('dash').innerText.replace(/\\s+/g,' ')`);
ck('dashboard shows habits section and goals', /عادات اليوم/.test(dash) && /أهدافك النشطة/.test(dash), dash);
ck('dashboard shows overdue count 1 (completed old task not counted)', await ev(`document.querySelector('.dgrid [data-tf=overdue] b').textContent`) === '1');
ck('dashboard habit row ticks', (await click('.dhr [data-hbt]')) === 'ok' && await ev(`!!document.querySelector('.dhr.done')`));
ck('habit stored once', await ev(`JSON.parse(localStorage.getItem('dv_hlog')).h1.filter(d=>d==='${today}').length`) === 1);
await click('.dhr [data-hbt]'); ck('habit undo from dashboard', await ev(`JSON.parse(localStorage.getItem('dv_hlog')).h1.indexOf('${today}')`) === -1);
ck('quick action opens task sheet', (await click('.dact [data-sh=task]')) === 'ok' && await ev(`document.getElementById('sh').classList.contains('on')`));
await click('#shx'); await sleep(500);
// settings
await click('.gear'); await sleep(300);
ck('settings sheet opens', await ev(`document.getElementById('sht').textContent`) === 'الإعدادات');
await click('[data-chips=sections] [data-v=goals]'); await sleep(200);
ck('hiding goals section works and persists', await ev(`!/أهدافك النشطة/.test(document.getElementById('dash').innerText)&&JSON.parse(localStorage.getItem('dv_prefs')).sections.goals===false`));
await click('[data-chips=motion] [data-v=reduce]'); await sleep(200);
ck('reduced motion class applied', await ev(`document.documentElement.classList.contains('rm')`));
await click('[data-chips=sections] [data-v=goals]'); await click('#shx'); await sleep(500);
// navigation + history
await click('.tl2[data-go=habits]'); await sleep(300);
ck('habits page has back button and home tab highlighted', await ev(`!!document.querySelector('#v-habits .bkb')&&document.querySelector('.tab[data-go=home]').getAttribute('aria-selected')==='true'`));
await send('Runtime.evaluate', { expression: 'history.back()' }); await sleep(500);
ck('browser back from sub page returns home', await ev(`document.getElementById('v-home').classList.contains('on')`));
await click('.tl2[data-go=goals]'); await sleep(300); await click('#v-goals .bkb'); await sleep(500);
ck('in-app back button returns home', await ev(`document.getElementById('v-home').classList.contains('on')`));
await click('.tl2[data-go=habits]'); await sleep(300);
await click('[data-hbo]'); await sleep(400);
ck('habit sheet opens with month grid', await ev(`!!document.querySelector('.mnav')&&document.querySelectorAll('#shb .hgrid:not(.hdn) .hd2').length%7===0`));
await send('Runtime.evaluate', { expression: 'history.back()' }); await sleep(500);
ck('back closes the sheet and stays on habits page', await ev(`!document.getElementById('sh').classList.contains('on')&&document.getElementById('v-habits').classList.contains('on')`));
await click('[data-hbo]'); await sleep(300); await click('[data-hbmn]'); await sleep(200);
ck('month navigation changes month', await ev(`document.querySelector('.mnav b').textContent`) !== '');
ck('habit row shows 7-day strip', await ev(`document.querySelectorAll('.hbr .wk7 .wdt').length`) === 7);
await click('#shx'); await sleep(400); await click('.tab[data-go=home]'); await sleep(300);
// tasks
await click('.tab[data-go=tasks]'); await sleep(300);
await click('[data-tf=completed]');
ck('completed list has no late badge', await ev(`!/متأخرة/.test(document.getElementById('tl').innerText)`));
await click('[data-tf=today]'); await ev(`document.querySelector('#tl .th').click()`); await sleep(300);
await click('[data-tp$="|h"]'); await sleep(200);
ck('priority high saved', await ev(`JSON.parse(localStorage.getItem('dv_tasks')).some(t=>t.p==='h')`));
ck('priority badge shown', await ev(`/عالية/.test(document.getElementById('tl').innerText)`));
await click('[data-qd="1"]'); await ev(`document.getElementById('ti').value='بكره مهمة';document.getElementById('ta').click()`);
ck('quick add with tomorrow date', await ev(`JSON.parse(localStorage.getItem('dv_tasks')).some(t=>t.n==='بكره مهمة'&&t.d==='${addDays(today, 1)}')`));
// delete confirmation (pref default on)
await click('[data-del]'); await sleep(300);
ck('delete asks for confirmation', await ev(`document.getElementById('sht').textContent`) === 'حذف المهمة');
await click('#cfno'); await sleep(400);
// stats
await click('.tab[data-go=stats]'); await sleep(400);
ck('stats trends render', await ev(`document.querySelectorAll('#st-tr .tb').length`) === 8 && await ev(`document.querySelectorAll('#st-hb .hrow').length`) === 1 && await ev(`document.querySelectorAll('#st-gl .hrow').length`) === 2);
await click('[data-stm=m]'); ck('stats monthly switch', await ev(`document.querySelectorAll('#st-tr .tb').length`) === 6);
// overflow at several widths
for (const [w, h] of [[320, 640], [360, 740], [412, 915], [768, 1024], [1280, 800]]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
  await sleep(200);
  for (const v of ['home', 'tasks', 'habits', 'goals', 'stats', 'prayers']) {
    await ev(`document.querySelectorAll('.view').forEach(x=>x.classList.toggle('on',x.id==='v-${v}'))`); await sleep(80);
    const o = await ev(`(()=>{const de=document.documentElement;const over=[...document.querySelectorAll('.view.on *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+1||r.left<-1)&&!e.closest('.tfb')&&!e.classList.contains('bg')&&getComputedStyle(e).position!=='fixed'}).slice(0,3).map(e=>e.tagName+'.'+e.className);return JSON.stringify({sw:de.scrollWidth,iw:innerWidth,over})})()`);
    const j = JSON.parse(o); ck(`no horizontal overflow ${v} @${w}`, j.sw <= j.iw && j.over.length === 0, o);
  }
}
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
// small touch target audit (visible buttons on tasks page)
await ev(`document.querySelectorAll('.view').forEach(x=>x.classList.toggle('on',x.id==='v-home'))`); await sleep(1500);
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); (await import('node:fs')).writeFileSync('/tmp/p4-' + name + '.png', Buffer.from(r.result.data, 'base64')); };
await ev(`document.getElementById('sp')&&document.getElementById('sp').remove();document.querySelectorAll('.rv').forEach(e=>{e.style.animation='none';e.style.opacity=1})`);
await shot('home');
await ev(`document.querySelector('#v-home .vbody').scrollTop=420`); await sleep(300); await shot('home2');
await click('.tab[data-go=stats]'); await sleep(600); await ev(`document.querySelector('#v-stats .vbody').scrollTop=250`); await sleep(300); await shot('stats');
await click('.tl2[data-go=habits]'); await ev(`document.querySelectorAll('.view').forEach(x=>x.classList.toggle('on',x.id==='v-habits'))`); await sleep(300); await click('[data-hbo]'); await sleep(600); await shot('habit');
console.log('console/runtime errors:', errors.length, errors.slice(0, 5));
ck('no console errors', errors.length === 0, errors.join(' | '));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
