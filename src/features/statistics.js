/* Statistics page + habit chain. */
import { S, $, ds } from '../store.js';
import { PN } from './prayers.js';

export function stat(){var tot=S.T.filter(function(t){return t.done}).length,pr=0;Object.keys(S.PR).forEach(function(k){PN.forEach(function(n){if(S.PR[k][n])pr++})});
  var st=0,d=new Date();if((S.H[ds(d)]||0)<50)d.setDate(d.getDate()-1);while((S.H[ds(d)]||0)>=50){st++;d.setDate(d.getDate()-1)}
  $('s1').textContent=tot;$('s2').textContent=pr;$('s3').textContent=st;
  var b=$('bars'),l=$('lab');b.innerHTML='';l.innerHTML='';
  for(var i=6;i>=0;i--){var x=new Date();x.setDate(x.getDate()-i);var e=document.createElement('div');e.style.height=Math.max(4,(S.H[ds(x)]||0)*1.2)+'px';e.style.setProperty('--k',6-i);b.appendChild(e);var s=document.createElement('span');s.textContent=x.toLocaleDateString('ar-EG',{weekday:'short'});l.appendChild(s)}}
var chSig='';
export function lit(k){var p=S.PR[k],a=S.AD[k],o=false,n;if(p)for(n in p)if(p[n])o=true;if(a)for(n in a)if(a[n]>0)o=true;return o}
export function chain(){var ks=[],i,d,h='',c=0,j;for(i=13;i>=0;i--){d=new Date();d.setDate(d.getDate()-i);ks.push(ds(d))}
  var sg=ks.map(function(k){return lit(k)?1:0}).join('');if(sg!==chSig){chSig=sg;ks.forEach(function(k,x){var L=sg[x]==='1';h+=(x?'<i class="lk'+(L&&sg[x-1]==='1'?' on':'')+'"></i>':'')+'<b class="dd'+(L?' on':'')+(x===13?' td':'')+'" title="'+k+'"></b>'});$('chain').innerHTML=h}
  j=13;if(sg[13]!=='1')j--;while(j>=0&&sg[j]==='1'){c++;j--}$('chn').textContent=c?'سلسلة '+c+' يوم متتالي':'سجّل أي عادة (صلاة أو ذكر) لتبدأ السلسلة'}
