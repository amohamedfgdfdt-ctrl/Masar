/* Statistics page + habit chain. */
import { S, $, ds } from '../store.js';
import { PN } from './prayers.js';
import * as MC from '../core/index.js';
import { esc } from '../store.js';

export function stat(){trends();var tot=S.T.filter(function(t){return t.done}).length,pr=0;Object.keys(S.PR).forEach(function(k){PN.forEach(function(n){if(S.PR[k][n])pr++})});
  var st=0,d=new Date();if((S.H[ds(d)]||0)<50)d.setDate(d.getDate()-1);while((S.H[ds(d)]||0)>=50){st++;d.setDate(d.getDate()-1)}
  $('s1').textContent=tot;$('s2').textContent=pr;$('s3').textContent=st;
  var b=$('bars'),l=$('lab');b.innerHTML='';l.innerHTML='';
  for(var i=6;i>=0;i--){var x=new Date();x.setDate(x.getDate()-i);var e=document.createElement('div');e.style.height=Math.max(4,(S.H[ds(x)]||0)*1.2)+'px';e.style.setProperty('--k',6-i);b.appendChild(e);var s=document.createElement('span');s.textContent=x.toLocaleDateString('ar-EG',{weekday:'short'});l.appendChild(s)}}
function bars(items,max){return '<div class="tbars">'+items.map(function(x){return '<div class="tb'+(x.cur?' cur':'')+'"><b>'+x.v+'</b><i style="height:'+(max?Math.max(x.v?6:2,Math.round(x.v/max*100)):2)+'px"></i><small>'+x.l+'</small></div>'}).join('')+'</div>'}
function arDay(d){return new Date(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10)).toLocaleDateString('ar-EG',{day:'numeric',month:'short'})}
export function trends(){
  var box=$('st-tr');if(!box)return;var m=S.stm||'w',h='';
  var items=m==='m'?MC.TR.monthlyTasks(S.T,S.today,6).map(function(x){return{v:x.count,cur:x.current,l:new Date(+x.month.slice(0,4),+x.month.slice(5,7)-1,1).toLocaleDateString('ar-EG',{month:'short'})}}):MC.TR.weeklyTasks(S.T,S.today,8).map(function(x){return{v:x.count,cur:x.current,l:arDay(x.from)}});
  var mx=Math.max.apply(null,items.map(function(x){return x.v}).concat([1])),tot=items.reduce(function(a,x){return a+x.v},0);
  h+='<div class="chips" role="group" aria-label="المدة"><button class="chip'+(m==='w'?' on':'')+'" data-stm="w" aria-pressed="'+(m==='w')+'">8 أسابيع</button><button class="chip'+(m==='m'?' on':'')+'" data-stm="m" aria-pressed="'+(m==='m')+'">6 شهور</button></div>';
  h+=tot?bars(items,mx)+'<p class="mu">المهام المنجزة '+(m==='m'?'كل شهر':'كل أسبوع (من السبت)')+'. المجموع '+tot+'.</p>':'<div class="empty"><p>لسه مفيش مهام منجزة في المدة دي.</p></div>';
  box.innerHTML=h;
  var hb=$('st-hb');if(hb){var cs=MC.TR.habitConsistency(S.HB.filter(function(x){return !x.paused}),S.HL,S.today,30);
    hb.innerHTML=cs.length?cs.map(function(c){return '<div class="hrow"><span class="nm">'+esc(c.n)+'</span><em>'+(c.rate===null?'لسه ما اتجدولتش':c.rate+'% · '+c.done+'/'+c.scheduled)+'</em><div class="sbar"><i style="width:'+(c.rate||0)+'%"></i></div></div>'}).join('')+'<p class="mu">آخر 30 يوم، الأيام المجدولة بس.</p>':'<div class="empty"><p>مفيش عادات لسه.</p></div>'}
  var gl=$('st-gl');if(gl){var gr=MC.GL.group(S.GL);
    gl.innerHTML=gr.active.length?gr.active.map(function(g){var p=MC.GL.progress(g);return '<div class="hrow"><span class="nm">'+esc(g.n)+'</span><em>'+p+'%</em><div class="sbar"><i style="width:'+p+'%"></i></div></div>'}).join('')+'<p class="mu">'+gr.completed.length+' هدف مكتمل · '+gr.archived.length+' مؤرشف</p>':'<div class="empty"><p>مفيش أهداف نشطة.</p><small>'+gr.completed.length+' مكتمل · '+gr.archived.length+' مؤرشف</small></div>'}}
document.addEventListener('click',function(e){var b=e.target.closest('[data-stm]');if(b){S.stm=b.dataset.stm;trends()}});
var chSig='';
export function lit(k){var p=S.PR[k],a=S.AD[k],o=false,n;if(p)for(n in p)if(p[n])o=true;if(a)for(n in a)if(a[n]>0)o=true;return o}
export function chain(){var ks=[],i,d,h='',c=0,j;for(i=13;i>=0;i--){d=new Date();d.setDate(d.getDate()-i);ks.push(ds(d))}
  var sg=ks.map(function(k){return lit(k)?1:0}).join('');if(sg!==chSig){chSig=sg;ks.forEach(function(k,x){var L=sg[x]==='1';h+=(x?'<i class="lk'+(L&&sg[x-1]==='1'?' on':'')+'"></i>':'')+'<b class="dd'+(L?' on':'')+(x===13?' td':'')+'" title="'+k+'"></b>'});$('chain').innerHTML=h}
  j=13;if(sg[13]!=='1')j--;while(j>=0&&sg[j]==='1'){c++;j--}$('chn').textContent=c?'سلسلة '+c+' يوم متتالي':'سجّل أي عادة (صلاة أو ذكر) لتبدأ السلسلة'}
