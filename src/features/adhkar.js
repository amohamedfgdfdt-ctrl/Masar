/* Adhkar counters. */
import { S, $, sv, esc } from '../store.js';
import { AK } from '../data/adhkar.js';

export function hm(){var a=S.AD[S.today]||{};if(!$('ha'))return;$('ha').innerHTML=AK.map(function(x,k){var c=x.i.filter(function(y,j){return (a[k+'-'+j]||0)>=y[1]}).length;return '<div class="har" data-gs="'+k+'"><span>'+x.n+'</span><div class="sbar"><i style="width:'+(c/x.i.length*100)+'%"></i></div><small>'+c+'/'+x.i.length+'</small></div>'}).join('')}
export function dkUp(i){var c=document.querySelector('[data-dk="'+i+'"]'),a=S.AD[S.today]||{},n=AK[S.cs].i[i][1],v=Math.min(a[S.cs+'-'+i]||0,n);c.classList.toggle('d',v>=n);c.querySelector('.dkb').textContent=v+'/'+n}
export function dk(){var a=S.AD[S.today]||{},x=AK[S.cs];
  $('pls').innerHTML=AK.map(function(y,k){return '<button data-set="'+k+'" class="'+(k===S.cs?'on':'')+'">'+y.n+'</button>'}).join('');$('dkh').textContent=x.h;
  $('dkl').innerHTML=x.i.map(function(y,j){var v=Math.min(a[S.cs+'-'+j]||0,y[1]);return '<div class="dkc'+(v>=y[1]?' d':'')+'" data-dk="'+j+'"><div class="dkt">'+esc(y[0])+'</div><div class="dkm"><span>'+(y[2]?esc(y[2]):'')+'</span><button class="dkb">'+v+'/'+y[1]+'</button></div></div>'}).join('')}
$('dkr').onclick=function(){var a=S.AD[S.today]||(S.AD[S.today]={});AK[S.cs].i.forEach(function(y,j){delete a[S.cs+'-'+j]});sv('ad',S.AD);dk();hm()};
