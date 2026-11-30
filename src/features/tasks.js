/* Tasks: find/filter, daily stats, and the tasks page list. */
import { S, $, sv, esc, ea, I } from '../store.js';
import { pd, PN } from './prayers.js';

export function find(id){return S.T.filter(function(t){return t.id===id})[0]}
export function tt(){return S.T.filter(function(t){return t.d===S.today}).sort(function(a,b){return a.id-b.id})}
export function icon(n){return I(/gym|جيم|رياضة|تمرين/i.test(n)?'gym':/راحة|استراحة/.test(n)?'coffee':/مذاك|مدرس|رياض|فيز|كيم|انجليز|مراجع|درس|قراء/.test(n)?'book':'pin')}
export function fmt(t){return t.t?(t.e?t.t+' - '+t.e:t.t):'--:--'}
export function tasks(){
  var L=$('tl'),a=stats().a;L.innerHTML=a.length?'':'<p style="color:var(--mu);font-size:14px;margin:8px 4px">لسه مفيش مهام لليوم.</p>';
  a.forEach(function(t){var i=t.id,e=document.createElement('div');e.className='tk'+(t.done?' done':'')+(S.open[i]?' open':'');
    e.innerHTML='<div class="th" data-open="'+i+'"><button class="ck'+(t.done?' on':'')+'" data-tg="'+i+'">'+I('check')+'</button>'+(S.ed[i]?'<input class="in nmi" data-en="'+i+'" value="'+ea(t.n)+'" aria-label="اسم المهمة">':'<span class="nm">'+esc(t.n)+'</span>')+'<button class="dl" data-del="'+i+'" aria-label="حذف المهمة">'+I('trash')+'</button></div><div class="subw"><div>'+(t.s||[]).map(function(x,j){return '<div class="sbx'+(x.done?' d':'')+'"><button class="ck'+(x.done?' on':'')+'" data-sub="'+i+':'+j+'">'+I('check')+'</button>'+(S.ed[i]?'<input class="in" data-es="'+i+':'+j+'" value="'+ea(x.n)+'" aria-label="المهمة الفرعية">':'<span>'+esc(x.n)+'</span>')+'<button data-xs="'+i+':'+j+'" style="color:var(--mu)">×</button></div>'}).join('')+'<div class="row"><input class="in" id="ni'+i+'" placeholder="مهمة فرعية"><button class="btn" data-as="'+i+'">+</button><button class="sw'+(S.ed[i]?' on':'')+'" data-ed="'+i+'" aria-pressed="'+(S.ed[i]?'true':'false')+'" aria-label="تعديل المهمة"><svg class="i"><use href="#i-pen"/></svg><span>تعديل</span></button></div></div></div>';L.appendChild(e)})}
export function stats(){var a=tt(),dn=a.filter(function(t){return t.done}).length,p=PN.filter(function(n){return pd()[n]}).length;return{a:a,dn:dn,p:p,pct:a.length?Math.round(dn/a.length*100):0}}
