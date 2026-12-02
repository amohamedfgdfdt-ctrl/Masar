/* Backup / restore / undo UI (Phase 1.1 logic kept; format 3 via core). */
import * as MC from '../core/index.js';
import { S, $, sv, bn, esc, ea, ds, fdate } from '../store.js';
import { showSheet, closeSheet } from '../ui/sheets.js';

export function bkUI(){var el=$('bks');if(!el)return;var bad=!S.STOK,h='';
  h+='<b>آخر نسخة احتياطية:</b> '+(S.LASTX?fdate(S.LASTX):'لسه ما عملتش')+'<br>';
  h+='<b>التخزين:</b> '+(bad?'<span class="bkw">مش شغال، بياناتك مش بتتحفظ</span>':S.PERS==='yes'?'محفوظ بشكل دائم على جهازك':S.PERS==='no'?'على جهازك (ممكن المتصفح يمسحه لو المساحة قلّت)':'على جهازك');
  h+='<br>بياناتك على جهازك بس. الأفضل تصدّر نسخة من وقت للتاني.';
  el.innerHTML=h;var ai=MC.autoBackupInfo(S.ST);$('bku').hidden=!ai;if(ai)$('bku').textContent='تراجع عن آخر استعادة'+(ai.savedAt?' ('+fdate(ai.savedAt)+')':'');
  var mm=migMsg(S.MIG);$('bkm').hidden=!mm;if(mm)$('bkmt').textContent=mm;$('bkr').hidden=!(S.MIG&&!S.MIG.ok&&S.MIG.reason!=='newer'&&S.MIG.reason!=='no-storage')}
export function migMsg(r){if(!r||r.ok)return '';
  if(r.reason==='safety-copy')return 'ما قدرناش نحفظ نسخة أمان قبل تجهيز بياناتك للتحديث (غالبًا المساحة ممتلئة). بياناتك سليمة ومتغيرتش. صدّر نسخة احتياطية أو فضّي مساحة، وبعدين اضغط "حاول تاني".';
  if(r.reason==='write')return 'ما قدرناش نكمّل تجهيز بياناتك للتحديث. بياناتك سليمة ومتغيرتش. اضغط "حاول تاني".';
  if(r.reason==='read')return 'ما قدرناش نقرا بياناتك من المتصفح. ما تضيفش بيانات جديدة قبل ما تتأكد إن التخزين شغال.';
  if(r.reason==='newer')return 'بياناتك من إصدار أحدث من التطبيق. ما تعدّلش حاجة قبل ما تحدّث التطبيق.';
  if(r.reason==='no-storage')return 'التخزين في المتصفح مش شغال، بياناتك مش هتتحفظ.';
  return 'حصلت مشكلة في تجهيز بياناتك للتحديث. بياناتك سليمة ومتغيرتش.'}
$('bke').onclick=function(){
  if(!S.STOK){bn('التخزين مش شغال، مفيش بيانات تتصدّر');return}
  try{var b=MC.buildBackup(S.ST),blob=new Blob([JSON.stringify(b,null,1)],{type:'application/json'}),u=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=u;a.download='masar-backup-'+ds(new Date())+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u)},4000);
    S.LASTX=new Date().toISOString();sv('last_export',S.LASTX);bkUI();var vv=MC.validateBackup(JSON.parse(JSON.stringify(b)));
    bn(vv.ok?'تم تصدير النسخة الاحتياطية: '+b.data.tasks.length+' مهمة و '+b.data.notes.length+' ملاحظة و '+b.data.habits.length+' عادة و '+b.data.goals.length+' هدف. احتفظ بالملف في مكان آمن.':'تم تصدير الملف، لكن في جزء من بياناتك مش سليم وممكن الاستعادة منه تترفض. صدّر تاني بعد ما تراجع بياناتك.')}
  catch(e){bn('فشل التصدير. حاول تاني.')}};
$('bki').onclick=function(){$('bkf').value='';$('bkf').click()};
$('bkf').onchange=function(){var f=this.files&&this.files[0];if(!f)return;
  if(f.size>MC.MAX_FILE_BYTES){restoreErr(['الملف كبير جدًا']);return}
  var fr=new FileReader();fr.onerror=function(){restoreErr(['مقدرتش أقرا الملف'])};
  fr.onload=function(){var text=String(fr.result),v=MC.validateBackupText(text);
    if(!v.ok){restoreErr(v.errors);return}
    var m=v.summary;
    showSheet('استعادة نسخة احتياطية','<div class="rs"><div><span>المهام</span><b>'+m.tasks+'</b></div><div><span>الملاحظات</span><b>'+m.notes+'</b></div><div><span>العادات</span><b>'+m.habits+'</b></div><div><span>الأهداف</span><b>'+m.goals+'</b></div><div><span>مهام متكررة</span><b>'+m.recurring+'</b></div><div><span>أيام الصلاة المسجلة</span><b>'+m.prayerDays+'</b></div><div><span>تاريخ النسخة</span><b>'+(m.exportedAt?fdate(m.exportedAt):'غير معروف')+'</b></div></div>'+(v.legacy?'<p class="rs-n">دي نسخة من الإصدار القديم. الأقسام اللي مش فيها ('+esc(v.missing.map(function(x){return MC.LABELS[x]||x}).join('، '))+') هتبقى فاضية بعد الاستعادة.</p>':'')+'<p class="rs-n">الاستعادة بتستبدل <b>كل</b> بياناتك الحالية بالنسخة دي، ومفيش حاجة قديمة هتتخلط معاها. هنحفظ نسخة من بياناتك الحالية الأول، وتقدر تتراجع مرة واحدة بعدها.</p><button class="btn" id="bkc" style="width:100%;margin-top:12px">استعادة</button>');
    $('bkc').onclick=function(){var r=MC.importBackup(S.ST,text);
      if(!r.ok){restoreErr(r.errors);return}
      closeSheet();bn('تمت الاستعادة بنجاح. بيعيد تحميل التطبيق...');setTimeout(function(){location.reload()},1300)}};
  fr.readAsText(f)};
export function restoreErr(errs){showSheet('تعذّرت الاستعادة','<ul class="rs-e">'+errs.slice(0,6).map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul><p class="rs-n">بياناتك الحالية ما اتغيّرتش.</p>')}
$('bku').onclick=function(){var b=this;if(b.dataset.busy)return;b.dataset.busy='1';var r=MC.restoreAutoBackup(S.ST);
  if(r.ok){b.hidden=true;bkUI();bn('تم التراجع. رجّعنا بياناتك لما قبل الاستعادة. بيعيد التحميل...');setTimeout(function(){location.reload()},1300);return}
  delete b.dataset.busy;bkUI();
  bn(r.reason==='write'||r.reason==='consume'?'فشل التراجع. بياناتك الحالية ما اتغيّرتش.':'مفيش نسخة أمان صالحة للتراجع.')};
$('bkr').onclick=function(){S.MIG=MC.migrate(S.ST);bkUI();bn(S.MIG.ok?'تم تجهيز بياناتك بنجاح.':migMsg(S.MIG))};
if(navigator.storage&&navigator.storage.persist){try{navigator.storage.persisted().then(function(p){if(p){S.PERS='yes';bkUI();return}return navigator.storage.persist().then(function(g){S.PERS=g?'yes':'no';bkUI()})}).catch(function(){})}catch(e){}}
export function startupChecks(){var m=[];
  if(!S.STOK)m.push(migMsg({ok:false,reason:'no-storage'}));
  else if(S.MIG&&!S.MIG.ok)m.push(migMsg(S.MIG));
  if(S.CORR.length)m.push('لقينا بيانات تالفة ('+S.CORR.length+') وحفظنا نسخة منها بدل ما نمسحها.');
  if(m.length)bn(m.join(' '));bkUI()}
