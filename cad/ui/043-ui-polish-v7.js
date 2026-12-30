
(()=>{'use strict';
const UI7='iCAD 3.2 F1 UI Polish v7';
const adRecipes=[];let adActive=-1;
const commandHistory=[];let commandCursor=0;let lastExecuted='';
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function runCommandText(text){const t=String(text||'').trim();if(!t)return false;if(commandHistory.at(-1)!==t){commandHistory.push(t);if(commandHistory.length>5)commandHistory.shift()}commandCursor=commandHistory.length;lastExecuted=t;cmd(t);return true}
function patchCommandLine(){
 const input=document.getElementById('cmd');if(!input||input.dataset.ui7Bound)return;input.dataset.ui7Bound='1';
 input.addEventListener('keydown',e=>{
  if(e.key==='ArrowUp'){e.preventDefault();e.stopImmediatePropagation();if(commandHistory.length){commandCursor=Math.max(0,commandCursor-1);input.value=commandHistory[commandCursor]||''}return}
  if(e.key==='ArrowDown'){e.preventDefault();e.stopImmediatePropagation();if(commandHistory.length){commandCursor=Math.min(commandHistory.length,commandCursor+1);input.value=commandCursor===commandHistory.length?'':(commandHistory[commandCursor]||'')}return}
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();input.value='';cancelActiveCommandToSelect?.('ESC: command cancelled');return}
  if(e.key==='Enter'||(e.key===' '&&!input.value.trim())){e.preventDefault();e.stopImmediatePropagation();const t=input.value.trim()||lastExecuted||commandHistory.at(-1)||'';input.value='';if(t)runCommandText(t);return}
 },true);
}
function fileButton(label,tip,action,key=''){const b=document.createElement('button');b.className='icad-top-btn square';b.textContent=label;b.dataset.tip=tip;if(key)b.dataset.uiKey=key;b.setAttribute('aria-label',tip);b.onclick=e=>{e.preventDefault();e.stopPropagation();action()};return b}
function patchFileTools(){
 const top=document.getElementById('topbar');if(!top)return;let q=top.querySelector('.icad-top-group.quick');if(!q)return;
 if(q.dataset.ui7==='1')return;q.dataset.ui7='1';q.classList.add('icad-file-quick');q.innerHTML='';
 q.append(fileButton('＋','新增 / NEW',()=>cmd('NEW'),'FILE_NEW'));
 q.append(fileButton('◫','開啟 / OPEN',()=>cmd('OPEN'),'FILE_OPEN'));
 q.append(fileButton('▣','儲存 / SAVE',()=>cmd('SAVE'),'FILE_SAVE'));
 q.append(fileButton('▤','另存新檔 / SAVEAS',()=>cmd('SAVEAS'),'FILE_SAVEAS'));
 q.append(fileButton('▧','出圖 / PLOT',()=>cmd('PLOT'),'FILE_PLOT'));
}
function renderAd(){const top=document.getElementById('topbar'),sel=top?.querySelector('.icad-ad-select'),play=top?.querySelector('.icad-ad-play');if(!sel||!play)return;sel.innerHTML=adRecipes.length?adRecipes.map((r,i)=>`<option value="${i}"${i===adActive?' selected':''}>${esc(r.name)}</option>`).join(''):'<option value="">Recipe</option>';play.disabled=adActive<0}
function loadAdFile(file){if(!file)return;const r=new FileReader();r.onload=e=>{try{const data=JSON.parse(String(e.target.result||''));const found=adRecipes.findIndex(x=>x.name===file.name);if(found>=0){adRecipes[found]={name:file.name,data};adActive=found}else{adRecipes.push({name:file.name,data});adActive=adRecipes.length-1}renderAd();log('AD LOAD: '+file.name)}catch(err){log('AD LOAD: '+err.message)}};r.readAsText(file)}
function playAd(){
 const item=adRecipes[adActive];if(!item)return;
 try{
  let report;
  if(window.iCADAutoDrawingSDK?.importRecipe)report=window.iCADAutoDrawingSDK.importRecipe(item.data,{mode:'REPLACE'});
  else if(typeof importPosterRecipeObject==='function'){
   report=importPosterRecipeObject(item.data,item.name,'REPLACE');
   if(typeof autoGeometryOptimize==='function')autoGeometryOptimize('RECIPE');
  }else throw new Error('Auto Drawing importer unavailable');
  // UI Polish v10: Auto Drawing completes in a neutral, unselected state.
  selected.clear();
  if(typeof rememberSelection==='function')rememberSelection();
  if(typeof setMode==='function')setMode('SELECT');
  else if(typeof resetTransient==='function')resetTransient();
  if(typeof draw==='function')draw();
  if(report&&typeof report==='object')report.selected=0;
  log('AD PLAY: '+item.name);
 }catch(err){log('AD PLAY: '+err.message)}
}
function patchAdTools(){
 const top=document.getElementById('topbar');if(!top||top.querySelector('.icad-ad-inline'))return;
 const lw=document.getElementById('TOP_LW_SELECT')?.closest('.u1-property-group');if(!lw)return;
 const shell=document.createElement('span');shell.className='icad-top-group icad-ad-inline';shell.innerHTML='<button class="icad-ad-load" type="button" data-tip="載入 Recipe" aria-label="載入 Recipe">📂</button><select class="icad-ad-select" aria-label="已載入 Recipe"><option value="">Recipe</option></select><button class="icad-ad-play" type="button" data-tip="執行 Auto Drawing" aria-label="執行 Auto Drawing" disabled></button><input class="icad-ad-file" type="file" accept="application/json,.json" hidden>';
 lw.after(shell);const f=shell.querySelector('.icad-ad-file');shell.querySelector('.icad-ad-load').onclick=()=>{f.value='';f.click()};f.onchange=e=>loadAdFile(e.target.files?.[0]);shell.querySelector('.icad-ad-select').onchange=e=>{adActive=Number(e.target.value);renderAd()};shell.querySelector('.icad-ad-play').onclick=playAd;renderAd();
}
function ensure(){patchFileTools();patchAdTools();patchCommandLine()}
window.__iCADRegisterTopbarEnsure('ui-v7',ensure);ensure();
const title=document.querySelector('.doc-title');if(title)title.textContent='iCAD 3.2　F1 Professional Fill System｜UI Polish v7';const badge=document.querySelector('.badge');if(badge)badge.textContent='3.2: F1 UI7';document.title='iCAD 3.2 | F1 Professional Fill System | UI Polish v7';
window.__iCAD_UI_POLISH_V7__={version:UI7,recipes:adRecipes,play:playAd,history:commandHistory,ensure};log(UI7+' ready');
})();
