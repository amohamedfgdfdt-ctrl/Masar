/* Small shared UI helpers for the Phase 3 sheets: chips, confirmation dialog (no alert/confirm). */
import { $, esc, ea } from '../store.js';
import { showSheet, closeSheet } from './sheets.js';

export function chips(name, opts, sel, multi) {
  return '<div class="chips" data-chips="' + name + '" data-multi="' + (multi ? 1 : 0) + '">' + opts.map(function (o) {
    var on = multi ? (sel || []).indexOf(o[0]) !== -1 : sel === o[0];
    return '<button type="button" class="chip' + (on ? ' on' : '') + '" data-v="' + o[0] + '" aria-pressed="' + on + '">' + esc(o[1]) + '</button>';
  }).join('') + '</div>';
}
export function chipVal(root, name) {
  var el = root.querySelector('[data-chips="' + name + '"]'), v = [];
  if (!el) return null;
  [].forEach.call(el.querySelectorAll('.chip.on'), function (b) { v.push(isNaN(+b.dataset.v) || b.dataset.v === '' ? b.dataset.v : +b.dataset.v); });
  return el.dataset.multi === '1' ? v : (v.length ? v[0] : null);
}
/* one delegated listener, installed once */
document.addEventListener('click', function (e) {
  var b = e.target.closest('.chip'); if (!b) return;
  var g = b.parentNode, multi = g.dataset.multi === '1';
  if (multi) { b.classList.toggle('on'); b.setAttribute('aria-pressed', b.classList.contains('on')); }
  else { [].forEach.call(g.querySelectorAll('.chip'), function (x) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); }); b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); }
  g.dispatchEvent(new CustomEvent('chipchange', { bubbles: true }));
});
var chipFn=null;
export function onChip(fn){chipFn=fn}
document.addEventListener('chipchange',function(e){if(chipFn)chipFn(e)});
export function field(label, html) { return '<label class="fld"><span>' + label + '</span>' + html + '</label>'; }
export function confirmSheet(title, msg, okLabel, onOk) {
  showSheet(title, '<p class="rs-n" style="margin-top:0">' + esc(msg) + '</p><div class="row"><button class="btn dg" id="cfok" style="flex:1">' + esc(okLabel) + '</button><button class="add" id="cfno" style="flex:1">إلغاء</button></div>');
  $('cfok').onclick = function () { closeSheet(); onOk(); };
  $('cfno').onclick = function () { closeSheet(); };
}
export function errText(errs) { return 'راجع الحقول: ' + (errs || []).slice(0, 3).join('، '); }
