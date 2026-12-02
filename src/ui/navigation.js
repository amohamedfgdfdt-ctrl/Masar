/* View navigation, dock pill, floating action button. */
import { S, $ } from '../store.js';
import { notes } from '../features/notes.js';
import { dk } from '../features/adhkar.js';
import { sheetJustClosed } from './sheets.js';

/* Pages reached from the home tiles. They get a back button, and the home tab stays highlighted. */
var SUB=['prayers','planner','adhkar','habits','goals'],pushed=false,silent=false;
export function curView(){var e=document.querySelector('.view.on');return e?e.id.slice(2):'home'}
function show(v,f){[].forEach.call(document.querySelectorAll('.view'),function(x){x.classList.toggle('on',x.id==='v-'+v)});[].forEach.call(document.querySelectorAll('.tab'),function(b){b.setAttribute('aria-selected',b.dataset.go===(SUB.indexOf(v)!==-1?'home':v))});scrollTo({top:0});if(v==='notes')notes();if(v==='home'||v==='habits'||v==='goals'||v==='tasks'||v==='stats')S.hooks.render();if(v==='adhkar')dk();pill();if(f)setTimeout(function(){$(f).focus()},60)}
export function go(v,f){
  if(SUB.indexOf(v)!==-1){if(!pushed){try{history.pushState({nv:v},'');pushed=true}catch(x){}}}
  else if(v==='home'&&pushed){pushed=false;silent=true;try{history.back()}catch(x){silent=false}}
  show(v,f)}
export function back(){if(pushed){history.back()}else go('home')}
addEventListener('popstate',function(){setTimeout(function(){
  if(silent){silent=false;return}
  if(sheetJustClosed())return;
  if(pushed){pushed=false;show('home')}},0)});
SUB.forEach(function(v){var h=document.querySelector('#v-'+v+' .vb');if(!h||h.querySelector('.bkb'))return;var b=document.createElement('button');b.className='bkb';b.setAttribute('data-back','');b.setAttribute('aria-label','رجوع');b.innerHTML='<svg class="i"><use href="#i-chev"/></svg>';h.appendChild(b)});
document.addEventListener('click',function(e){if(e.target.closest('[data-back]')){e.preventDefault();back()}});
export function pill(){var a=document.querySelector('.tab[aria-selected=true]'),p=$('pl2');if(!a){p.style.opacity=0;return}var r=a.getBoundingClientRect(),q=$('nav').getBoundingClientRect();p.style.opacity=1;p.style.width=r.width+'px';p.style.transform='translate3d('+(r.left-q.left)+'px,0,0)'}
export function fab(o){$('fm').classList.toggle('on',o);$('fab').classList.toggle('on',o);$('fab').setAttribute('aria-expanded',o)}
$('fab').onclick=function(){fab(!$('fm').classList.contains('on'))};
document.addEventListener('click',function(e){if(!e.target.closest('#fab,#fm'))fab(false)});
