/* Entry point: wires modules together. */
import * as MC from './core/index.js';
import { S, $, ds, sv, ld, esc, I } from './store.js';
import { PN, pd, getCal, prUp, chk, nst, initPrayers, tickCountdown, dayTimes, dayInstants, coords } from './features/prayers.js';
import { initNativeNotifications } from './services/native-notifications.js';
import { find, tasks, stats, icon, ensureRecurring } from './features/tasks.js';
import { renderHabits, habitSummary } from './features/habits.js';
import { renderGoals } from './features/goals.js';
import { renderDash, tickDash } from './features/dashboard.js';
import './features/prefs-ui.js';
import { initUpdates } from './features/update-ui.js';
import { confirmSheet } from './ui/forms.js';
import { quickDates } from './features/tasks.js';
import { notes } from './features/notes.js';
import { stat, chain } from './features/statistics.js';
import { wkMat, wkRender, wo, wso } from './features/planner.js';
import { hm, dk, dkUp } from './features/adhkar.js';
import { AK } from './data/adhkar.js';
import { startupChecks, bkUI } from './features/backup.js';
import { go, fab } from './ui/navigation.js';
import { openSheet } from './ui/sheets.js';
import { ringUp, coreUp } from './ui/motion.js';
import { initSystem } from './ui/system.js';
import './ui/navigation.js';

export function setDt(){$('dt').textContent=new Date().toLocaleDateString('ar-EG',{weekday:'long',day:'numeric',month:'long'})}setDt();
var SAY=[[0,'يوم جديد. ابدأ بأول خطوة.'],[1,'كمّل. كل خطوة بتفرق.'],[20,'بداية حلوة. حافظ على الزخم.'],[40,'عدّيت النص. خليك ثابت.'],[60,'شغال تمام. ما توقفش دلوقتي.'],[80,'قربت تخلص. كمّل للآخر.'],[100,'يوم مثالي. تستاهل.']],last='';
function sayUp(p){var t=SAY[0][1];SAY.forEach(function(x){if(p>=x[0])t=x[1]});if(t===last)return;last=t;var e=$('say');e.classList.remove('sw');void e.offsetWidth;e.textContent=t;e.classList.add('sw')}
function render(){
  ensureRecurring();var s=stats();S.H[S.today]=s.pct;sv('hist',S.H);sv('tasks',S.T);sv('pr',S.PR);sv('notes',S.N);
  ringUp(s.pct);sayUp(s.pct);
  $('pm').textContent=(s.dn)+' من '+s.a.length+' مهمة';$('t-t').textContent=s.a.length+' مهام اليوم';$('t-n').textContent=S.N.length+' ملاحظات';
  $('g2').textContent=S.G||'اكتب هدفك من الرئيسية';
  if($('hs'))$('hs').innerHTML=s.a.length?s.a.slice(0,6).map(function(t){return '<div class="it'+(t.done?' done':'')+'"><span class="nm">'+esc(t.n)+'</span><i class="ic">'+icon(t.n)+'</i><button class="dl" data-del="'+t.id+'" aria-label="حذف المهمة">'+I('trash')+'</button><button class="ck'+(t.done?' on':'')+'" data-tg="'+t.id+'" aria-label="تم">'+I('check')+'</button></div>'}).join(''):'<p style="color:var(--mu);font-size:14px;margin-bottom:10px">مفيش مهام لليوم</p>';
  var ft=null;s.a.concat(S.T).forEach(function(t){if(!ft&&t.s&&t.s.length&&!t.done)ft=t});
  if(ft&&$('hf')){var dn=ft.s.filter(function(x){return x.done}).length;$('hf').innerHTML='<b style="font-size:15px">'+esc(ft.n)+'</b><div class="sbar"><i style="width:'+(dn/ft.s.length*100)+'%"></i></div><small style="color:var(--mu)">'+dn+'/'+ft.s.length+'</small>'+ft.s.map(function(x,j){return '<div class="sbx'+(x.done?' d':'')+'"><span>'+esc(x.n)+'</span><button class="ck'+(x.done?' on':'')+'" data-sub="'+ft.id+':'+j+'">'+I('check')+'</button></div>'}).join('');if($('t-s'))$('t-s').textContent=dn+'/'+ft.s.length}
  else if($('hf')){$('hf').innerHTML='<p style="color:var(--mu);font-size:14px">أضف مهام فرعية من صفحة المهام</p>';if($('t-s'))$('t-s').textContent='لا يوجد'}
  if($('hn'))$('hn').innerHTML=S.N.length?S.N.slice(-3).reverse().map(function(n){return '<div class="nt" data-go="notes">'+I('pin').replace('class="i"','class="i pin"')+'<div>'+esc(n.x||'ملاحظة فاضية')+'</div></div>'}).join(''):'<p style="color:var(--mu);font-size:14px">لسه مفيش ملاحظات</p>';
  prUp();tasks();stat();chain();coreUp(s.pct);
  sv('hlog',S.HL);renderHabits();renderGoals();renderDash();var hs=habitSummary(),ga=MC.GL.group(S.GL).active.length;if($('t-h'))$('t-h').textContent=hs.scheduled?hs.done+' من '+hs.scheduled+' اليوم':'لا عادات اليوم';if($('t-gl'))$('t-gl').textContent=ga+' نشطة';
}
var lastDel=null,utT;
document.addEventListener('click',function(e){if(e.target.closest('input'))return;var t=e.target.closest('[data-go],[data-tg],[data-pr],[data-sub],[data-open],[data-as],[data-del],[data-xs],[data-undo],[data-ed],[data-gs],[data-set],[data-dk],[data-sh],[data-wd],[data-wa],[data-wx],[data-wt],[data-wsa],[data-wsx]');if(!t)return;var d=t.dataset,k;
  if(d.gs!==undefined){S.cs=+d.gs;go('adhkar');return}
  if(d.set!==undefined){S.cs=+d.set;dk();return}
  if(d.dk!==undefined){var a=S.AD[S.today]||(S.AD[S.today]={}),kk=S.cs+'-'+d.dk,nn=AK[S.cs].i[+d.dk][1];if((a[kk]||0)<nn){a[kk]=(a[kk]||0)+1;sv('ad',S.AD);try{navigator.vibrate&&navigator.vibrate(12)}catch(x){}dkUp(+d.dk);hm()}return}
  if(d.sh){fab(false);openSheet(d.sh);return}
  if(d.wt){wso[d.wt]=!wso[d.wt];t.parentNode.classList.toggle('open',!!wso[d.wt]);return}
  if(d.wsa){var wq=d.wsa.split(':'),wit=S.WK[wq[0]][+wq[1]],wsi=$('ws'+wit.id),wsv=wsi.value.trim();if(!wsv){wsi.focus();return}(wit.s=wit.s||[]).push(wsv);var wtk=S.T.filter(function(z){return z.w===wit.id&&z.d===S.today})[0];if(wtk)wtk.s.push({n:wsv,done:false});sv('wk',S.WK);wso[wit.id]=1;wo[wq[0]]=1;wkRender();render();$('ws'+wit.id).focus();return}
  if(d.wsx){var wr=d.wsx.split(':'),wi2=S.WK[wr[0]][+wr[1]];wi2.s.splice(+wr[2],1);sv('wk',S.WK);wso[wi2.id]=1;wkRender();return}
  if(d.wd!==undefined){wo[d.wd]=!wo[d.wd];t.parentNode.classList.toggle('open',!!wo[d.wd]);t.setAttribute('aria-expanded',!!wo[d.wd]);return}
  if(d.wa!==undefined){var wi=$('wi'+d.wa),wv=wi.value.trim();if(!wv){wi.focus();return}(S.WK[d.wa]=S.WK[d.wa]||[]).push({id:'w'+Date.now()+Math.floor(Math.random()*1e4),n:wv});sv('wk',S.WK);wo[d.wa]=1;wkRender();wkMat();render();$('wi'+d.wa).focus();return}
  if(d.wx!==undefined){var wp=d.wx.split(':');S.WK[wp[0]].splice(+wp[1],1);sv('wk',S.WK);wo[wp[0]]=1;wkRender();return}
  if(d.ed){S.ed[d.ed]=!S.ed[d.ed];S.open[d.ed]=1;render();return}
  if(d.tg){k=find(d.tg);if(!k)return;k.done=!k.done;if(k.done)k.c=S.today;else delete k.c;render();return}
  if(d.pr!==undefined){var n=PN[+d.pr];pd()[n]=!pd()[n];render();return}
  if(d.sub){var p=d.sub.split(':');k=find(p[0]);k.s[+p[1]].done=!k.s[+p[1]].done;if(k.s.every(function(x){return x.done})){k.done=true;k.c=S.today}render();return}
  if(d.xs){var q=d.xs.split(':');find(q[0]).s.splice(+q[1],1);S.open[q[0]]=1;render();return}
  if(d.as){var i=$('ni'+d.as);if(i.value.trim()){var f=find(d.as);(f.s=f.s||[]).push({n:i.value.trim(),done:false});S.open[d.as]=1;render()}return}
  if(d.undo!==undefined){if(lastDel){S.T.splice(lastDel.i,0,lastDel.t);lastDel=null;$('ut').classList.remove('on');render()}return}
  if(d.del){var dk0=find(d.del);if(!dk0)return;var doDel=function(){var ix=S.T.indexOf(find(d.del));if(ix<0)return;lastDel={t:S.T[ix],i:ix};S.T.splice(ix,1);render();var u=$('ut');u.classList.add('on');clearTimeout(utT);utT=setTimeout(function(){u.classList.remove('on')},5000)};if(S.PF.confirmDelete)confirmSheet('حذف المهمة','هتتحذف المهمة "'+dk0.n+'". تقدر تتراجع عنها لثواني بعد الحذف. تكمّل؟','حذف',doDel);else doDel();return}
  if(d.open){if(e.target.closest('.ck'))return;S.open[d.open]=!S.open[d.open];t.parentNode.classList.toggle('open',!!S.open[d.open]);return}
  if(d.go)go(d.go,d.focus)});
document.addEventListener('input',function(e){var i=e.target,v=i.value,k,p;
  if(i.dataset.en){k=find(i.dataset.en);if(k&&v.trim()){k.n=v;sv('tasks',S.T)}}
  else if(i.dataset.es){p=i.dataset.es.split(':');k=find(p[0]);if(k&&v.trim()){k.s[+p[1]].n=v;sv('tasks',S.T)}}});
$('ta').onclick=function(){var n=$('ti').value.trim();if(!n){$('ti').focus();return}S.T.push({id:MC.HB.newId('t'),n:n,d:MC.DU.addDays(S.today,S.qd||0),done:false,s:[]});$('ti').value='';S.qd=0;quickDates();render()};
$('ti').onkeydown=function(e){if(e.key==='Enter')$('ta').click()};
$('na').onclick=function(){S.N.push({x:''});render();notes();var c=document.querySelector('#nl [contenteditable]');if(c)c.focus()};
$('gi').value=S.G;$('gi').oninput=function(){S.G=this.value;sv('goal',S.G);$('g2').textContent=S.G||'اكتب هدفك من الرئيسية'};
$('ge').onclick=function(){$('gi').focus()};

$('sp').addEventListener('animationend',function(e){if(e.target===this)this.remove()});
function am(t){var a=$('al');a.textContent='تذكير: '+t;a.classList.add('on');setTimeout(function(){a.classList.remove('on')},10000);a.onclick=function(){a.classList.remove('on')};try{if('Notification' in window&&Notification.permission==='granted')new Notification('مَسَار',{body:t})}catch(x){}}
function rollDay(){if(!MC.dayChanged(S.today))return;S.today=ds(new Date());setDt();wkMat();getCal();render();hm();if($('v-adhkar').classList.contains('on'))dk();chk();if(S.hooks.dayRoll)S.hooks.dayRoll()}
document.addEventListener('visibilitychange',function(){if(!document.hidden)rollDay()});addEventListener('pageshow',rollDay);addEventListener('focus',rollDay);
S.hooks.render=render;
setInterval(function(){rollDay();chk()},20000);
initUpdates();setInterval(tickCountdown,1000);setInterval(tickDash,15000);quickDates();
try{document.documentElement.style.setProperty('--hdr','url("'+document.querySelector('.hd .bg').src+'")')}catch(e){}
initPrayers();
wkMat();wkRender();getCal();nst();hm();render();chk();startupChecks();initSystem();
initNativeNotifications(dayInstants, coords);
