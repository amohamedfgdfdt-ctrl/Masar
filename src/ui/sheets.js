/* Bottom sheets (slide up, back button closes). */
import { S, $, sv, ea } from '../store.js';
import * as MC from '../core/index.js';

var shOpen=false,noHist=false;
export function openSheet(k){var b=$('shb'),t=$('sht'),sv_;
  if(k==='task'){t.textContent='مهمة جديدة';b.innerHTML='<input class="in" id="shi" placeholder="عنوان المهمة" autocomplete="off"><button class="btn" id="shs" style="width:100%;margin-top:12px">أضف المهمة</button>';sv_=function(v){S.T.push({id:MC.HB.newId('t'),n:v,d:S.today,done:false,s:[]});S.hooks.render()}}
  else if(k==='goal'){t.textContent='هدفك دائماً';b.innerHTML='<input class="in" id="shi" maxlength="80" placeholder="اكتب هدفك" autocomplete="off" value="'+ea(S.G)+'"><button class="btn" id="shs" style="width:100%;margin-top:12px">حفظ الهدف</button>';sv_=function(v){S.G=v;sv('goal',S.G);$('gi').value=S.G;$('g2').textContent=S.G}}
  else{t.textContent='ملاحظة جديدة';b.innerHTML='<textarea class="in" id="shi" rows="4" placeholder="اكتب ملاحظتك" style="width:100%;resize:none"></textarea><button class="btn" id="shs" style="width:100%;margin-top:12px">حفظ الملاحظة</button>';sv_=function(v){S.N.push({x:v});S.hooks.render()}}
  $('shs').onclick=function(){var v=$('shi').value.trim();if(!v){$('shi').focus();return}sv_(v);closeSheet()};
  $('shi').onkeydown=function(e){if(e.key==='Enter'&&k!=='note')$('shs').click()};
  if(!shOpen){try{history.pushState({sh:1},'')}catch(x){noHist=true}}shOpen=true;$('sbk').classList.add('on');$('sh').classList.add('on');setTimeout(function(){$('shi').focus()},380)}
export function hideSheet(){shOpen=false;$('sbk').classList.remove('on');$('sh').classList.remove('on');try{document.activeElement.blur()}catch(e){}}
export function closeSheet(){if(!shOpen)return;if(noHist)hideSheet();else history.back()}
var popFlag=false;export function sheetJustClosed(){return popFlag}
addEventListener('popstate',function(){if(shOpen){hideSheet();popFlag=true;setTimeout(function(){popFlag=false},80)}});$('sbk').onclick=closeSheet;$('shx').onclick=closeSheet;
export function showSheet(title,body){$('sht').textContent=title;$('shb').innerHTML=body;if(!shOpen){try{history.pushState({sh:1},'')}catch(x){noHist=true}}shOpen=true;$('sbk').classList.add('on');$('sh').classList.add('on')}
