/* Tasks: find/filter, daily stats, the tasks page list with filters, overdue handling and recurring series. */
import { S, $, sv, svv, bn, esc, ea, I, fdate } from '../store.js';
import * as MC from '../core/index.js';
import { pd, PN } from './prayers.js';
import { showSheet, closeSheet } from '../ui/sheets.js';
import { chips, chipVal, field, confirmSheet, onChip } from '../ui/forms.js';

var RC = MC.RC, DU = MC.DU;
export function find(id){return S.T.filter(function(t){return t.id===id})[0]}
export function tt(){return S.T.filter(function(t){return t.d===S.today&&!t.x}).sort(function(a,b){return String(a.id)<String(b.id)?-1:1})}
export function icon(n){return I(/gym|جيم|رياضة|تمرين/i.test(n)?'gym':/راحة|استراحة/.test(n)?'coffee':/مذاك|مدرس|رياض|فيز|كيم|انجليز|مراجع|درس|قراء/.test(n)?'book':'pin')}
export function fmt(t){return t.t?(t.e?t.t+' - '+t.e:t.t):'--:--'}
var FILTERS=[['today','اليوم'],['upcoming','القادمة'],['overdue','متأخرة'],['completed','المكتملة'],['recurring','المتكررة']];
var EMPTY={today:'لسه مفيش مهام لليوم.',upcoming:'مفيش مهام قادمة.',overdue:'مفيش مهام متأخرة. ممتاز.',completed:'لسه مفيش مهام مكتملة.',recurring:'مفيش مهام متكررة. أضف مهمة وحدد تكرارها من زر "تفاصيل".'};
/* Create today's/next occurrences of recurring tasks. Idempotent; saves only when something changed. */
export function quickDates(){var b=$('qdb');if(!b)return;b.innerHTML=[[0,'اليوم'],[1,'بكره'],[7,'بعد أسبوع']].map(function(x){return '<button class="chip'+(S.qd===x[0]?' on':'')+'" data-qd="'+x[0]+'" aria-pressed="'+(S.qd===x[0])+'">'+x[1]+'</button>'}).join('')}
export function ensureRecurring(){
  if(!S.RC.length)return false;
  var r=RC.materialize(S.RC,S.T,S.today),changed=false;
  if(r.tasks.length){S.T=S.T.concat(r.tasks);changed=true}
  if(r.series.some(function(s,i){return s!==S.RC[i]})){S.RC=r.series;sv('rec',S.RC);changed=true}
  return changed}
function dueLabel(t){
  var b=RC.dueBadge(t,S.today);
  if(!b){return (t.done||t.x)&&t.d!==S.today?'<small class="bd">'+esc(fdate(t.c||t.d))+'</small>':''}
  if(b.kind==='late')return '<small class="bd od">متأخرة '+(b.days===1?'يوم':b.days+' يوم')+'</small>';
  return '<small class="bd">'+(b.days===1?'بكره':fdate(b.date))+'</small>'}
export function tasks(){
  var L=$('tl'),f=S.tf||'today',a=RC.filterTasks(S.T,f,S.today),od=RC.overdueCount(S.T,S.today);
  var bar=$('tfb');if(bar&&bar.dataset.s!==f+'|'+od){bar.dataset.s=f+'|'+od;bar.innerHTML=FILTERS.map(function(x){return '<button class="chip'+(x[0]===f?' on':'')+(x[0]==='overdue'&&od?' warn':'')+'" data-tf="'+x[0]+'" aria-pressed="'+(x[0]===f)+'">'+x[1]+(x[0]==='overdue'&&od?' ('+od+')':'')+'</button>'}).join('')}
  L.innerHTML=a.length?'':'<p style="color:var(--mu);font-size:14px;margin:8px 4px">'+EMPTY[f]+'</p>';
  a.forEach(function(t){var i=t.id,e=document.createElement('div'),od1=RC.isOverdue(t,S.today);e.className='tk'+(t.done?' done':'')+(t.x?' cx':'')+(od1?' late':'')+(S.open[i]?' open':'');
    e.innerHTML='<div class="th" data-open="'+ea(i)+'"><button class="ck'+(t.done?' on':'')+'" data-tg="'+ea(i)+'">'+I('check')+'</button>'+(S.ed[i]?'<input class="in nmi" data-en="'+ea(i)+'" value="'+ea(t.n)+'" aria-label="اسم المهمة">':'<span class="nm">'+esc(t.n)+(t.rid?' <i class="rp" title="متكررة" aria-label="متكررة">↻</i>':'')+(t.x?' <small class="bd">ملغاة</small>':'')+'</span>')+(t.p==='h'?'<small class="bd pr">عالية</small>':'')+(f==='today'?'':dueLabel(t))+'<button class="dl" data-del="'+ea(i)+'" aria-label="حذف المهمة">'+I('trash')+'</button></div><div class="subw"><div>'+(t.s||[]).map(function(x,j){return '<div class="sbx'+(x.done?' d':'')+'"><button class="ck'+(x.done?' on':'')+'" data-sub="'+ea(i)+':'+j+'">'+I('check')+'</button>'+(S.ed[i]?'<input class="in" data-es="'+ea(i)+':'+j+'" value="'+ea(x.n)+'" aria-label="المهمة الفرعية">':'<span>'+esc(x.n)+'</span>')+'<button data-xs="'+ea(i)+':'+j+'" style="color:var(--mu)">×</button></div>'}).join('')+''+prChips(t)+'<div class="row"><input class="in" id="ni'+ea(i)+'" placeholder="مهمة فرعية"><button class="btn" data-as="'+ea(i)+'">+</button><button class="sw'+(S.ed[i]?' on':'')+'" data-ed="'+ea(i)+'" aria-pressed="'+(S.ed[i]?'true':'false')+'" aria-label="تعديل المهمة"><svg class="i"><use href="#i-pen"/></svg><span>تعديل</span></button></div>'+(t.x?'<div class="row"><button class="add" data-tcx="'+ea(i)+'">إعادة تفعيل</button></div>':(t.done?'':'<div class="row"><button class="add" data-trs="'+ea(i)+'">تأجيل / تغيير الموعد</button><button class="add" data-tcx="'+ea(i)+'">إلغاء المهمة</button></div>'))+(t.rid?'<div class="row"><button class="add" data-trm="'+ea(t.rid)+'">إدارة التكرار</button></div>':'')+'</div></div>';L.appendChild(e)})}
function prChips(t){var c=t.p||'n';return '<div class="prs" role="group" aria-label="الأولوية"><span>الأولوية</span>'+[['h','عالية'],['n','عادية'],['l','منخفضة']].map(function(x){return '<button class="chip'+(c===x[0]?' on':'')+'" data-tp="'+ea(t.id+'|'+x[0])+'" aria-pressed="'+(c===x[0])+'">'+x[1]+'</button>'}).join('')+'</div>'}
export function stats(){var a=tt(),dn=a.filter(function(t){return t.done}).length,p=PN.filter(function(n){return pd()[n]}).length;return{a:a,dn:dn,p:p,pct:a.length?Math.round(dn/a.length*100):0}}

/* ---------- sheets: detailed add, reschedule, recurrence management ---------- */
var RULE_OPTS=[['none','مرة واحدة'],['daily','كل يوم'],['weekly','كل أسبوع'],['days','أيام محددة'],['monthly','كل شهر']];
var DAYS=[[6,'سبت'],[0,'أحد'],[1,'اثنين'],[2,'ثلاثاء'],[3,'أربعاء'],[4,'خميس'],[5,'جمعة']];
function ruleFrom(sh){
  var k=chipVal(sh,'rt');if(!k||k==='none')return null;
  var n=Math.max(1,Math.min(365,Math.floor(+$('tn-n').value)||1));
  if(k==='days')return{t:'days',days:chipVal(sh,'rd'),n:n};
  return{t:k,n:n}}
export function ruleText(r){
  var n=r.n||1;
  return r.t==='daily'?(n===1?'كل يوم':'كل '+n+' يوم'):r.t==='weekly'?(n===1?'كل أسبوع':'كل '+n+' أسابيع'):r.t==='monthly'?(n===1?'كل شهر':'كل '+n+' شهور'):'أيام محددة'+(n>1?' كل '+n+' أسابيع':'')}
function recForm(s){
  var r=s?s.r:null,k=r?r.t:'none';
  return field('كرر', '')+chips('rt',RULE_OPTS,k)+'<div id="tn-days" '+(k==='days'?'':'hidden')+'>'+chips('rd',DAYS,r&&r.days||[],true)+'</div>'+
    '<div id="tn-iv" '+(k==='none'?'hidden':'')+'>'+field('كل كام (فترة التكرار)','<input class="in" id="tn-n" type="number" min="1" max="365" value="'+(r&&r.n||1)+'">')+'</div>'}
function bindRec(sh){onChip(function(e){if(e.target.dataset.chips==='rt'){var v=chipVal(sh,'rt');$('tn-days').hidden=v!=='days';$('tn-iv').hidden=v==='none'}})}
export function openTaskForm(){
  showSheet('مهمة بتفاصيل',field('العنوان','<input class="in" id="tn-t" maxlength="120" autocomplete="off">')+field('التاريخ','<input class="in" id="tn-d" type="date" value="'+S.today+'">')+'<div class="fl">الأولوية</div>'+chips('pr',[['h','عالية'],['n','عادية'],['l','منخفضة']],'n')+recForm(null)+'<p class="fe" id="tn-e" role="alert"></p><button class="btn" id="tn-s" style="width:100%;margin-top:6px">أضف</button>');
  var sh=$('shb');bindRec(sh);
  $('tn-s').onclick=function(){
    var n=$('tn-t').value.trim(),d=$('tn-d').value,rule=ruleFrom(sh);
    if(!n){$('tn-e').textContent='اكتب عنوان المهمة';return}
    if(!DU.isDate(d)){$('tn-e').textContent='التاريخ مش صالح';return}
    if(rule&&!RC.validateRule(rule)){$('tn-e').textContent='اختار يوم واحد على الأقل';return}
    var oT=S.T,oR=S.RC;
    var pr=chipVal(sh,'pr');pr=pr==='h'||pr==='l'?pr:null;
    if(rule){var sid=MC.HB.newId('r'),ns={id:sid,n:n,r:rule,sd:d,s:[]};if(pr)ns.p=pr;S.RC=S.RC.concat([ns]);if(!svv('rec',S.RC)){S.RC=oR;return};ensureRecurring()}
    else{var nt={id:MC.HB.newId('t'),n:n,d:d,done:false,s:[]};if(pr)nt.p=pr;S.T=S.T.concat([nt])}
    if(!svv('tasks',S.T)){S.T=oT;S.RC=oR;return}
    closeSheet();S.hooks.render()};
  setTimeout(function(){$('tn-t').focus()},380)}
function reschedForm(id){
  var t=find(id);if(!t)return;
  showSheet('تأجيل المهمة',field('الموعد الجديد','<input class="in" id="tr-d" type="date" value="'+(t.d<S.today?S.today:t.d)+'">')+'<div class="row"><button class="add" data-trq="'+ea(id)+'|'+S.today+'">النهارده</button><button class="add" data-trq="'+ea(id)+'|'+DU.addDays(S.today,1)+'">بكره</button><button class="add" data-trq="'+ea(id)+'|'+DU.addDays(S.today,7)+'">بعد أسبوع</button></div><p class="fe" id="tr-e" role="alert"></p><button class="btn" id="tr-s" style="width:100%">حفظ الموعد</button>');
  $('tr-s').onclick=function(){doResched(id,$('tr-d').value)}}
function doResched(id,d){
  var t=find(id),n=RC.reschedule(t,d);
  if(!n){var e=$('tr-e');if(e)e.textContent='التاريخ مش صالح';return}
  var o=S.T;S.T=S.T.map(function(x){return x.id===id?n:x});
  if(!svv('tasks',S.T)){S.T=o;return}
  closeSheet();S.hooks.render();bn('اتغيّر الموعد')}
function manageSeries(rid){
  var s=S.RC.filter(function(x){return x.id===rid})[0];
  if(!s){showSheet('المهمة المتكررة','<p class="rs-n" style="margin-top:0">التكرار ده اتحذف. المهام المنجزة منه لسه محفوظة.</p>');return}
  var nx=RC.nextAfter(s,S.today),done=S.T.filter(function(t){return t.rid===rid&&t.done}).length;
  showSheet('إدارة التكرار',field('العنوان','<input class="in" id="tm-t" maxlength="120" value="'+ea(s.n)+'">')+'<p class="rs-n" style="margin:0 0 8px">'+ruleText(s.r)+' · بدأ '+esc(fdate(s.sd))+(nx?' · الجاي '+esc(fdate(nx)):'')+' · منجزة '+done+'</p>'+'<div class="fl">الأولوية</div>'+chips('pr',[['h','عالية'],['n','عادية'],['l','منخفضة']],s.p||'n')+recForm(s)+'<p class="rs-n">التعديل بيأثر على المهام الجاية بس. المهام المنجزة والقديمة ما بتتغيّرش.</p><p class="fe" id="tm-e" role="alert"></p><button class="btn" id="tm-s" style="width:100%">حفظ</button><div class="row"><button class="add" data-tmp="'+ea(rid)+'">'+(s.paused?'استئناف التكرار':'إيقاف التكرار مؤقتًا')+'</button><button class="add dgx" data-tmx="'+ea(rid)+'">حذف التكرار</button></div>');
  var sh=$('shb');bindRec(sh);
  $('tm-s').onclick=function(){
    var n=$('tm-t').value.trim(),rule=ruleFrom(sh);
    if(!n){$('tm-e').textContent='اكتب عنوان';return}
    if(!rule||!RC.validateRule(rule)){$('tm-e').textContent='اختار نوع تكرار صالح (لو عايزه مرة واحدة احذف التكرار)';return}
    var patch={n:n},pv=chipVal(sh,'pr');patch.p=pv==='h'||pv==='l'?pv:undefined;if(JSON.stringify(rule)!==JSON.stringify(s.r))patch.r=rule;
    var r=RC.applyEdit(s,patch,S.T,S.today),oT=S.T,oR=S.RC;
    S.T=r.tasks;S.RC=S.RC.map(function(x){return x.id===rid?r.series:x});
    if(!svv('rec',S.RC)||!svv('tasks',S.T)){S.T=oT;S.RC=oR;return}
    ensureRecurring();closeSheet();S.hooks.render()}}
document.addEventListener('click',function(e){
  var t=e.target.closest('[data-tf],[data-tcx],[data-trs],[data-trq],[data-trm],[data-tmp],[data-tmx],[data-tnew],[data-tp],[data-qd]');if(!t)return;
  var d=t.dataset,k;
  if(d.tnew!==undefined){openTaskForm();return}
  if(d.qd!==undefined){S.qd=+d.qd;quickDates();return}
  if(d.tp){var qp=d.tp.split('|');k=find(qp[0]);if(!k)return;if(qp[1]==='n')delete k.p;else k.p=qp[1];S.hooks.render();return}
  if(d.tf){S.tf=d.tf;tasks();return}
  if(d.trs){reschedForm(d.trs);return}
  if(d.trq){var q=d.trq.split('|');doResched(q[0],q[1]);return}
  if(d.trm){manageSeries(d.trm);return}
  if(d.tcx){k=find(d.tcx);if(!k)return;k.x=!k.x;if(k.x){k.done=false;delete k.c}S.hooks.render();return}
  if(d.tmp){var o=S.RC;S.RC=S.RC.map(function(x){return x.id===d.tmp?Object.assign({},x,{paused:!x.paused}):x});if(!svv('rec',S.RC)){S.RC=o;return}ensureRecurring();closeSheet();S.hooks.render();return}
  if(d.tmx)confirmSheet('حذف التكرار','هيتحذف التكرار والمهام الجاية اللي لسه ما اتعملتش. المهام المنجزة والقديمة هتفضل محفوظة. تأكّد؟','حذف التكرار',function(){
    var r=RC.removeSeries(S.RC,d.tmx,S.T,S.today),oT=S.T,oR=S.RC;S.RC=r.series;S.T=r.tasks;
    if(!svv('rec',S.RC)||!svv('tasks',S.T)){S.T=oT;S.RC=oR;return}S.hooks.render()})});
