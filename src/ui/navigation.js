/* View navigation, dock pill, floating action button. */
import { S, $ } from '../store.js';
import { notes } from '../features/notes.js';
import { dk } from '../features/adhkar.js';

export function go(v,f){[].forEach.call(document.querySelectorAll('.view'),function(x){x.classList.toggle('on',x.id==='v-'+v)});[].forEach.call(document.querySelectorAll('.tab'),function(b){b.setAttribute('aria-selected',b.dataset.go===v)});scrollTo({top:0});if(v==='notes')notes();if(v==='home'||v==='habits'||v==='goals')S.hooks.render();if(v==='adhkar')dk();pill();if(f)setTimeout(function(){$(f).focus()},60)}
export function pill(){var a=document.querySelector('.tab[aria-selected=true]'),p=$('pl2');if(!a){p.style.opacity=0;return}var r=a.getBoundingClientRect(),q=$('nav').getBoundingClientRect();p.style.opacity=1;p.style.width=r.width+'px';p.style.transform='translate3d('+(r.left-q.left)+'px,0,0)'}
export function fab(o){$('fm').classList.toggle('on',o);$('fab').classList.toggle('on',o);$('fab').setAttribute('aria-expanded',o)}
$('fab').onclick=function(){fab(!$('fm').classList.contains('on'))};
document.addEventListener('click',function(e){if(!e.target.closest('#fab,#fm'))fab(false)});
