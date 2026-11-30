/* Notes page. */
import { S, $, sv, I } from '../store.js';

export function notes(){var L=$('nl');L.innerHTML=S.N.length?'':'<p style="color:var(--mu)">لسه مفيش ملاحظات.</p>';
  S.N.slice().reverse().forEach(function(n){var e=document.createElement('div');e.className='nt';e.innerHTML=I('pin').replace('class="i"','class="i pin"')+'<button class="xx" aria-label="حذف">×</button><div contenteditable="true" spellcheck="false"></div>';var edt=e.querySelector('[contenteditable]');edt.textContent=n.x;edt.oninput=function(){n.x=edt.textContent;sv('notes',S.N)};e.querySelector('.xx').onclick=function(){S.N.splice(S.N.indexOf(n),1);notes();S.hooks.render()};L.appendChild(e)})}
