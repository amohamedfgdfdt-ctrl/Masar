/* Shared app state and small helpers. Features import from here; nothing here imports features. */
import * as MC from './core/index.js';

export var $=function(i){return document.getElementById(i)};
var ST=MC.getStorage(window);
export var S={ST:ST,CORR:[],stLast:0,PERS:'',hooks:{}};
export function warnSave(e){bn(e==='unavailable'?'التخزين في المتصفح مش شغال. بياناتك مش بتتحفظ. صدّر نسخة احتياطية من صفحة الإحصائيات.':'تعذّر حفظ بياناتك على الجهاز (المساحة ممتلئة أو التخزين محظور). صدّر نسخة احتياطية دلوقتي من صفحة الإحصائيات.');if(S.hooks.bkUI)S.hooks.bkUI()}
export function ld(k,d){var r=MC.safeLoad(ST,k,d);if(r.corrupt)S.CORR.push(k);return r.value}
export function sv(k,v){var r=MC.safeSave(ST,k,v);if(!r.ok){var n=Date.now();if(n-S.stLast>30000){S.stLast=n;warnSave(r.error)}}return r.ok}
S.MIG=MC.migrate(ST);S.STOK=MC.storageAvailable(ST);
export function ds(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
export function pad(n){return ('0'+n).slice(-2)}
export function ea(s){return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')}
export function esc(s){var e=document.createElement('div');e.textContent=s;return e.innerHTML}
S.today=ds(new Date());S.T=ld('tasks',[]);S.N=ld('notes',[]);S.PR=ld('pr',{});S.H=ld('hist',{});S.G=ld('goal','');S.TM=ld('ptm',['04:50','11:55','15:20','17:45','19:10']);S.open={};S.ed={};
S.AD=ld('ad',{});S.cs=0;S.LOC=ld('loc',{lat:30.0131,lon:31.2089});S.CAL=ld('cal',null);S.NT=ld('nt',{});
S.CALN=ld('cal_next',null);
S.WK=ld('wk',{});S.WM=ld('wm',{});
S.LASTX=ld('last_export',null);
/* Phase 3 data. Loaded through the shared schema validator: an invalid stored value is copied to dv_corrupt_<key> and
   replaced by an empty default in memory only, so the original is never overwritten silently. */
export function ldv(k,d){var v=ld(k,d),e=[];MC.validateData(k,v,e);if(e.length){S.CORR.push(k);try{if(S.ST&&S.ST.getItem('dv_corrupt_'+k)===null)S.ST.setItem('dv_corrupt_'+k,JSON.stringify(v))}catch(x){}return d}return v}
/* Validate, then save. Returns false (and tells the user) instead of writing data the schema would reject. */
export function svv(k,v){var e=[];MC.validateData(k,v,e);if(e.length){bn('تعذّر الحفظ: البيانات مش صالحة. ما اتغيّرش حاجة.');return false}return sv(k,v)}
S.HB=ldv('habits',[]);S.HL=MC.HB.cleanLog(ldv('hlog',{}));S.GL=ldv('goals',[]);S.RC=ldv('rec',[]);S.tf='today';
S.CITY=ld('city','');S.PADJ=ld('padj',{});S.CALTS=ld('cal_ts',null);S.TMSRC='approx';
export function I(n,c){return '<svg class="i"><use href="#i-'+n+'"/></svg>'}
export function bn(t){var a=$('al');a.textContent=t;a.classList.add('on');setTimeout(function(){a.classList.remove('on')},9000);a.onclick=function(){a.classList.remove('on')};try{navigator.vibrate&&navigator.vibrate([200,100,200])}catch(e){}}
export function fdate(iso){try{return new Date(iso).toLocaleDateString('ar-EG',{day:'numeric',month:'long',year:'numeric'})}catch(e){return ''}}

S.PF=MC.PF.sanitize(ld('prefs',null));S.hbm='';S.qd=0;
try{document.documentElement.classList.toggle('rm',MC.PF.reducedMotion(S.PF,window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches))}catch(e){}
