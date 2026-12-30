
(()=>{'use strict';
const UI6='iCAD 3.2 F1 UI Polish v6';
const recipes=[];let activeIndex=-1;
function entityArray(data){return Array.isArray(data?.entities)?data.entities:Array.isArray(data?.objects)?data.objects:[]}
function recipeSummary(item){
 if(!item)return '尚未載入 Recipe。';
 const d=item.data||{}, ents=entityArray(d), layers=Array.isArray(d.layers)?d.layers.length:0;
 const version=d.recipeVersion||d.schemaVersion||'—';
 const doc=d.documentId||d.document?.id||d.recipeId||'—';
 return `<strong>${escapeHtml(item.name)}</strong><br>Recipe ${escapeHtml(version)}　｜　${ents.length} entities　｜　${layers} layers<br>Document: ${escapeHtml(doc)}`;
}
function escapeHtml(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function ensurePlayer(){
 let d=document.getElementById('ICAD_AD_PLAYER');if(d)return d;
 d=document.createElement('div');d.id='ICAD_AD_PLAYER';
 d.innerHTML=`<div class="adp-card" role="dialog" aria-modal="true" aria-label="Auto Drawing Player"><div class="adp-head">Auto Drawing<button class="adp-close" type="button" aria-label="關閉">×</button></div><div class="adp-body"><div class="adp-row"><button class="adp-load" type="button">載入</button><select class="adp-recipe" aria-label="Recipe 文件"><option value="">尚未載入 Recipe</option></select><button class="adp-play" type="button" aria-label="Play Recipe" disabled></button></div><div class="adp-preview">尚未載入 Recipe。</div><div class="adp-status"></div><input class="adp-file" type="file" accept="application/json,.json" hidden></div></div>`;
 document.body.appendChild(d);
 const close=()=>d.classList.remove('open');
 d.querySelector('.adp-close').onclick=close;
 d.addEventListener('click',e=>{if(e.target===d)close()});
 d.querySelector('.adp-load').onclick=()=>{const f=d.querySelector('.adp-file');f.value='';f.click()};
 d.querySelector('.adp-file').onchange=e=>loadRecipeFile(e.target.files?.[0]);
 d.querySelector('.adp-recipe').onchange=e=>{activeIndex=Number(e.target.value);renderPlayer()};
 d.querySelector('.adp-play').onclick=playRecipe;
 return d;
}
function renderPlayer(status=''){
 const d=ensurePlayer(), sel=d.querySelector('.adp-recipe');
 sel.innerHTML=recipes.length?recipes.map((r,i)=>`<option value="${i}"${i===activeIndex?' selected':''}>${escapeHtml(r.name)}</option>`).join(''):'<option value="">尚未載入 Recipe</option>';
 d.querySelector('.adp-preview').innerHTML=recipeSummary(recipes[activeIndex]);
 d.querySelector('.adp-play').disabled=activeIndex<0||!recipes[activeIndex];
 d.querySelector('.adp-status').textContent=status;
}
function openPlayer(){ensurePlayer().classList.add('open');renderPlayer();log('AD PLAYER: ready')}
function loadRecipeData(name,data){
 const safe=String(name||'recipe.json');
 const found=recipes.findIndex(x=>x.name===safe);const item={name:safe,data};
 if(found>=0){recipes[found]=item;activeIndex=found}else{recipes.push(item);activeIndex=recipes.length-1}
 renderPlayer('已載入，確認後按 Play。');return item
}
function loadRecipeFile(file){
 if(!file)return;if(!/\.json$/i.test(file.name||'')){renderPlayer('請選擇 Recipe JSON。');return}
 const r=new FileReader();r.onload=e=>{try{loadRecipeData(file.name,JSON.parse(String(e.target.result||'')))}catch(err){renderPlayer('Recipe 無法解析：'+err.message)}};r.readAsText(file)
}
function playRecipe(){
 const item=recipes[activeIndex];if(!item)return;
 const d=ensurePlayer();d.querySelector('.adp-status').textContent='Play…';
 const t=performance.now();
 try{
  let report;
  if(window.iCADAutoDrawingSDK?.importRecipe)report=window.iCADAutoDrawingSDK.importRecipe(item.data,{mode:'REPLACE'});
  else if(typeof importPosterRecipeObject==='function'){report=importPosterRecipeObject(item.data,item.name,'REPLACE');if(typeof autoGeometryOptimize==='function')autoGeometryOptimize('RECIPE')}
  else throw new Error('Auto Drawing importer unavailable');
  const ms=performance.now()-t, ents=entityArray(item.data).length;
  d.querySelector('.adp-status').textContent=`完成｜${ents} entities｜${ms.toFixed(0)} ms`;
  log(`AD PLAY: ${item.name} / ${ents} entities / ${ms.toFixed(0)} ms`);
 }catch(err){d.querySelector('.adp-status').textContent='失敗｜'+err.message;log('AD PLAY: '+err.message)}
}
function filterPosterMenu(){
 if(typeof menuDefs==='undefined')return;
 menuDefs['海報(P)']=[
  ['PosterLad 快速開始','PLAD'],
  ['Auto Drawing Recipe','ADPLAYER'],
  ['Recipe 檢查','RECIPEQA'],'-',
  ['風格資料庫總管','GDB'],
  ['內建風格包','STYLEPACKS'],
  ['目前 Grammar 資訊','GRAMMAR ACTIVE'],
  ['PosterLad 資料庫面板','POSTERDB'],'-',
  ['生成控制面板','PLADCONTROL'],
  ['產生海報','MAKEPOSTER'],
  ['產生變體','VARIATE'],
  ['接觸表','CONTACTSHEET'],'-',
  ['匯出 PosterLad DB','EXPORTPOSTERDB'],
  ['匯出風格資料庫','EXPORTGRAMMARDB']
 ];
}
function patchAD(){
 const old=document.getElementById('ICAD_AD_DIALOG');if(old){old.classList.remove('open');old.style.display='none'}
 const b=document.getElementById('TOP_AD_BUTTON');if(b){b.onclick=e=>{e.preventDefault();e.stopPropagation();openPlayer()};b.dataset.tip='自動繪圖 / ADPLAYER';b.setAttribute('aria-label','自動繪圖 / ADPLAYER')}
}
__iCADRegisterCommandModule('previousCmd',function(raw){const h=String(raw||'').trim().split(/\s+/)[0].toUpperCase();if(h==='ADPLAYER'){openPlayer();return}return __ICAD_CMD_PASS;});
filterPosterMenu();patchAD();
window.__iCADRegisterTopbarEnsure('ui-v6-ad',patchAD);
__iCADInputRouter.register('legacy-key-12366',e=>{if(e.key==='Escape'&&document.getElementById('ICAD_AD_PLAYER')?.classList.contains('open')){e.stopPropagation();document.getElementById('ICAD_AD_PLAYER').classList.remove('open')}},'capture',1000);
const title=document.querySelector('.doc-title');if(title)title.textContent='iCAD 3.2　F1 Professional Fill System｜UI Polish v6';
const badge=document.querySelector('.badge');if(badge)badge.textContent='3.2: F1 UI6';
document.title='iCAD 3.2 | F1 Professional Fill System | UI Polish v6';
window.__iCAD_UI_POLISH_V6__={version:UI6,openPlayer,recipes,playRecipe,loadRecipeData};log(UI6+' ready');
})();
