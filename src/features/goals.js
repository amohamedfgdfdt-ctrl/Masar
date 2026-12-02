/* Goals page: active / completed / archived lists, progress, milestones, create/edit/complete/archive/delete. */
import { S, $, svv, bn, esc, ea, I, fdate } from '../store.js';
import * as MC from '../core/index.js';
import { showSheet, closeSheet } from '../ui/sheets.js';
import { chips, chipVal, field, confirmSheet, onChip } from '../ui/forms.js';

var GL = MC.GL;
var TYPE_TXT = { short: 'قصير المدى', long: 'طويل المدى' };
function find(id) { return S.GL.filter(function (g) { return g.id === id; })[0]; }
function put(g) { var old = S.GL; S.GL = S.GL.map(function (x) { return x.id === g.id ? g : x; }); if (!svv('goals', S.GL)) { S.GL = old; return false; } return true; }
function nextMs(g) { var m = g.pm === 'milestones' && g.ms.filter(function (x) { return !x.done; })[0]; return m ? '<small class="nms">الجاي: ' + esc(m.n) + '</small>' : ''; }
function valTxt(g) { return GL.isMeasurable(g) ? g.cur + ' / ' + g.target + (g.unit ? ' ' + esc(g.unit) : '') : (g.pm === 'milestones' && g.ms.length ? g.ms.filter(function (m) { return m.done; }).length + ' / ' + g.ms.length + ' مراحل' : 'تقدّم يدوي'); }
function card(g) {
  var p = GL.progress(g), late = GL.isLate(g, S.today);
  return '<button class="gcard' + (g.st !== 'active' ? ' dim' : '') + '" data-gdo="' + ea(g.id) + '"><div class="gtop"><b>' + esc(g.n) + '</b><em class="bdg">' + TYPE_TXT[g.type] + '</em></div>' +
    '<div class="sbar"><i style="width:' + p + '%"></i></div>' + nextMs(g) + '<div class="gbot"><span>' + p + '% · ' + valTxt(g) + '</span><small>' + (g.td ? (late ? '<span class="od">فات الموعد ' + esc(fdate(g.td)) + '</span>' : 'الموعد ' + esc(fdate(g.td))) : 'من غير موعد') + '</small></div></button>';
}
export function renderGoals() {
  var L = $('gl-list'); if (!L) return;
  var gr = GL.group(S.GL), tab = S.gtab || 'active', list = gr[tab], ov = GL.overall(S.GL);
  $('gl-sum').innerHTML = gr.active.length ? '<div class="hsum"><b>' + ov.pct + '%</b><span>متوسط تقدّم الأهداف النشطة (' + ov.count + ')</span></div><div class="sbar"><i style="width:' + ov.pct + '%"></i></div>' : '';
  [].forEach.call(document.querySelectorAll('[data-gtab]'), function (b) { var on = b.dataset.gtab === tab; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.textContent = { active: 'النشطة', completed: 'المكتملة', archived: 'المؤرشفة' }[b.dataset.gtab] + ' (' + gr[b.dataset.gtab].length + ')'; });
  L.innerHTML = list.length ? list.map(card).join('') : '<div class="empty"><i>' + I('target') + '</i><p>' + (tab === 'active' ? 'مفيش أهداف نشطة.' : tab === 'completed' ? 'لسه ما خلّصتش أي هدف.' : 'مفيش أهداف مؤرشفة.') + '</p>' + (tab === 'active' ? '<small>حدّد هدف واضح وقسّمه لمراحل صغيرة.</small>' : '') + '</div>';
}
function detail(id) {
  var g = find(id); if (!g) return;
  var p = GL.progress(g), upd = '';
  if (GL.isMeasurable(g)) upd = '<div class="row stp"><button class="add" data-gstep="' + ea(id + '|-1') + '" aria-label="ناقص واحد">−</button><button class="add" data-gstep="' + ea(id + '|1') + '" aria-label="زائد واحد">+</button></div><div class="row"><input class="in" id="gu" type="number" min="0" step="any" value="' + g.cur + '" aria-label="القيمة الحالية"><button class="btn" data-gupd="' + ea(id) + '">تحديث القيمة</button></div>';
  else if (g.pm === 'manual') upd = '<div class="row"><input class="in" id="gu" type="number" min="0" max="100" value="' + g.pr + '" aria-label="نسبة التقدّم"><button class="btn" data-gupd="' + ea(id) + '">تحديث النسبة %</button></div>';
  var ms = g.ms.map(function (m) { return '<div class="sbx' + (m.done ? ' d' : '') + '"><button class="ck' + (m.done ? ' on' : '') + '" data-gms="' + ea(id + '|' + m.id) + '" aria-pressed="' + m.done + '">' + I('check') + '</button><span>' + esc(m.n) + '</span><button data-gmx="' + ea(id + '|' + m.id) + '" style="color:var(--mu)" aria-label="حذف المرحلة">×</button></div>'; }).join('');
  showSheet(g.n, '<div class="rs"><div><span>التقدّم</span><b>' + p + '%</b></div><div><span>النوع</span><b>' + TYPE_TXT[g.type] + '</b></div><div><span>الحالة</span><b>' + { active: 'نشط', completed: 'مكتمل', archived: 'مؤرشف' }[g.st] + '</b></div><div><span>الموعد</span><b>' + (g.td ? esc(fdate(g.td)) : '-') + '</b></div></div>' +
    '<div class="sbar" style="margin:12px 0"><i style="width:' + p + '%"></i></div>' + (GL.isLate(g, S.today) ? '<p class="rs-n od">فات موعد الهدف، لكن لسه نشط. كمّله أو عدّل الموعد.</p>' : '') + (g.desc ? '<p class="rs-n">' + esc(g.desc) + '</p>' : '') + upd +
    '<div class="sec" style="margin-top:12px">المراحل</div>' + (ms || '<p class="rs-n" style="margin:0 0 6px">مفيش مراحل لسه.</p>') + '<div class="row"><input class="in" id="gmn" maxlength="120" placeholder="مرحلة جديدة"><button class="btn" data-gma="' + ea(id) + '">+</button></div>' +
    '<div class="row">' + (g.st === 'completed' ? '' : '<button class="btn" data-gst="' + ea(id) + '|completed">تم إنجازه</button>') + '<button class="add" data-gst="' + ea(id) + '|' + (g.st === 'active' ? 'archived' : 'active') + '">' + (g.st === 'active' ? 'أرشفة' : 'إعادة تفعيل') + '</button></div>' +
    '<div class="row"><button class="add" data-ged="' + ea(id) + '">تعديل</button><button class="add dgx" data-gdx="' + ea(id) + '">حذف</button></div>');
}
function form(g) {
  var meas = g && GL.isMeasurable(g);
  showSheet(g ? 'تعديل الهدف' : 'هدف جديد',
    field('العنوان', '<input class="in" id="gf-n" maxlength="120" autocomplete="off" value="' + ea(g ? g.n : '') + '">') +
    field('وصف (اختياري)', '<input class="in" id="gf-d" maxlength="600" autocomplete="off" value="' + ea(g ? g.desc || '' : '') + '">') +
    '<div class="frl"><div class="fl">النوع</div>' + chips('type', [['short', 'قصير المدى'], ['long', 'طويل المدى']], g ? g.type : 'short') + '</div>' +
    '<div class="fl">التصنيف</div>' + chips('cat', GL.GOAL_CATS.map(function (c) { return [c, GL.GOAL_CAT_LABELS[c]]; }), g ? g.cat : 'life') +
    '<div class="row"><div style="flex:1">' + field('تاريخ البداية', '<input class="in" id="gf-sd" type="date" value="' + (g ? g.sd : S.today) + '">') + '</div><div style="flex:1">' + field('الموعد المستهدف', '<input class="in" id="gf-td" type="date" value="' + (g && g.td ? g.td : '') + '">') + '</div></div>' +
    '<div class="row"><div style="flex:1">' + field('هدف رقمي (اختياري)', '<input class="in" id="gf-t" type="number" min="0" step="any" placeholder="مثال: 12" value="' + (meas ? g.target : '') + '">') + '</div><div style="flex:1">' + field('الوحدة', '<input class="in" id="gf-u" maxlength="20" placeholder="كتاب، كجم..." value="' + ea(g ? g.unit || '' : '') + '">') + '</div></div>' +
    '<div class="frl"><div class="fl">التقدّم (لو من غير رقم)</div>' + chips('pm', [['manual', 'يدوي'], ['milestones', 'المراحل']], g ? g.pm : 'manual') + '</div>' +
    '<p class="fe" id="gf-e" role="alert"></p><button class="btn" id="gf-s" style="width:100%;margin-top:6px">' + (g ? 'حفظ التعديل' : 'إضافة الهدف') + '</button>');
  var sh = $('shb'); onChip(function () {});
  $('gf-s').onclick = function () {
    var inp = { n: $('gf-n').value, desc: $('gf-d').value, type: chipVal(sh, 'type'), cat: chipVal(sh, 'cat'), sd: $('gf-sd').value, td: $('gf-td').value, target: $('gf-t').value, unit: $('gf-u').value, pm: chipVal(sh, 'pm') };
    if (!inp.n.trim()) { $('gf-e').textContent = 'اكتب عنوان الهدف'; $('gf-n').focus(); return; }
    if (inp.td && inp.sd && inp.td < inp.sd) { $('gf-e').textContent = 'الموعد لازم يكون بعد البداية'; return; }
    if (inp.target !== '' && !(+inp.target > 0)) { $('gf-e').textContent = 'الرقم المستهدف لازم يكون أكبر من صفر'; return; }
    var r = g ? GL.editGoal(g, inp) : GL.makeGoal(inp, S.today);
    if (!r.ok) { $('gf-e').textContent = 'بيانات غير صالحة (' + r.errors.join('، ') + ')'; return; }
    var old = S.GL; S.GL = g ? S.GL.map(function (x) { return x.id === g.id ? r.goal : x; }) : S.GL.concat([r.goal]);
    if (!svv('goals', S.GL)) { S.GL = old; return; }
    closeSheet(); renderGoals(); S.hooks.render();
  };
  setTimeout(function () { $('gf-n').focus(); }, 380);
}
export function openGoalForm() { form(null); }
document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-gdo],[data-gtab],[data-gadd],[data-gupd],[data-gms],[data-gmx],[data-gma],[data-gst],[data-ged],[data-gdx],[data-gstep]'); if (!t) return;
  var d = t.dataset, g, r, p;
  if (d.gadd !== undefined) { form(null); return; }
  if (d.gtab) { S.gtab = d.gtab; renderGoals(); return; }
  if (d.gdo) { detail(d.gdo); return; }
  if (d.gupd) { g = find(d.gupd); r = GL.isMeasurable(g) ? GL.setCurrent(g, $('gu').value) : GL.setManual(g, $('gu').value); if (!r.ok) { bn('القيمة مش صالحة'); return; } if (put(r.goal)) { detail(g.id); renderGoals(); S.hooks.render(); } return; }
  if (d.gstep) { p = d.gstep.split('|'); g = find(p[0]); if (!g) return; r = GL.setCurrent(g, Math.max(0, +g.cur + +p[1])); if (r.ok && put(r.goal)) { detail(g.id); renderGoals(); S.hooks.render(); } return; }
  if (d.gma) { g = find(d.gma); r = GL.addMilestone(g, $('gmn').value); if (!r.ok) { $('gmn').focus(); return; } if (put(r.goal)) { detail(g.id); renderGoals(); S.hooks.render(); } return; }
  if (d.gms || d.gmx) { p = (d.gms || d.gmx).split('|'); g = find(p[0]); if (!g) return; r = d.gms ? GL.toggleMilestone(g, p[1], S.today) : { ok: true, goal: GL.removeMilestone(g, p[1]) }; if (r.ok && put(r.goal)) { detail(g.id); renderGoals(); S.hooks.render(); } return; }
  if (d.gst) { p = d.gst.split('|'); g = find(p[0]); if (g && put(GL.setStatus(g, p[1], S.today))) { closeSheet(); renderGoals(); S.hooks.render(); bn(p[1] === 'completed' ? 'مبروك! الهدف اتسجّل كمكتمل' : p[1] === 'archived' ? 'اتأرشف الهدف' : 'رجع الهدف نشط'); } return; }
  if (d.ged) { form(find(d.ged)); return; }
  if (d.gdx) { g = find(d.gdx); if (g) confirmSheet('حذف الهدف', 'هيتحذف الهدف "' + g.n + '" ومراحله. مفيش تراجع. تأكّد؟', 'حذف نهائي', function () { var old = S.GL; S.GL = S.GL.filter(function (x) { return x.id !== g.id; }); if (!svv('goals', S.GL)) { S.GL = old; return; } renderGoals(); S.hooks.render(); }); }
});
