
(()=>{'use strict';
const UI4='iCAD 3.2 F1 UI Polish v4';
function importDroppedRecipe(file){
 if(!file)return;
 const name=String(file.name||'recipe.json');
 if(!/\.json$/i.test(name)){log('AD: 請使用 Recipe JSON');return;}
 const r=new FileReader();
 r.onload=ev=>{try{
   const data=JSON.parse(String(ev.target.result||''));
   if(window.iCADAutoDrawingSDK?.importRecipe) window.iCADAutoDrawingSDK.importRecipe(data,{mode:'REPLACE'});
   else if(typeof importPosterRecipeObject==='function') importPosterRecipeObject(data,name,'REPLACE');
   else throw new Error('Auto Drawing importer unavailable');
   closeAdDialog();
 }catch(err){log('AD: '+err.message)}};
 r.readAsText(file);
}
function ensureAdDialog(){
 let d=document.getElementById('ICAD_AD_DIALOG');if(d)return d;
 d=document.createElement('div');d.id='ICAD_AD_DIALOG';d.innerHTML=`<div class="ad-card" role="dialog" aria-modal="true" aria-label="Auto Drawing"><div class="ad-head">Auto Drawing｜匯入 Recipe<button type="button" id="ICAD_AD_CLOSE">×</button></div><div class="ad-body"><div id="ICAD_AD_DROP">拖曳 Recipe JSON 到此處<br>工作畫面不會被中斷</div><div class="ad-actions"><button type="button" id="ICAD_AD_BROWSE">選擇檔案</button><button type="button" id="ICAD_AD_CANCEL">取消</button></div><div class="ad-note">提示：可拖曳 Recipe JSON 到此處，或使用檔案選擇器。</div></div></div>`;
 document.body.appendChild(d);
 const drop=d.querySelector('#ICAD_AD_DROP');
 ['dragenter','dragover'].forEach(t=>drop.addEventListener(t,e=>{e.preventDefault();drop.classList.add('drag')}));
 ['dragleave','drop'].forEach(t=>drop.addEventListener(t,e=>{e.preventDefault();drop.classList.remove('drag')}));
 drop.addEventListener('drop',e=>importDroppedRecipe(e.dataTransfer?.files?.[0]));
 d.querySelector('#ICAD_AD_CLOSE').onclick=closeAdDialog;
 d.querySelector('#ICAD_AD_CANCEL').onclick=closeAdDialog;
 d.querySelector('#ICAD_AD_BROWSE').onclick=()=>{pendingRecipeAction='IMPORT';pendingRecipeImportMode='REPLACE';recipeFile.value='';recipeFile.click()};
 d.addEventListener('click',e=>{if(e.target===d)closeAdDialog()});
 return d;
}
function openAdDialog(){ensureAdDialog().classList.add('open');log('AD: 拖曳 Recipe JSON 或選擇檔案')}
function closeAdDialog(){document.getElementById('ICAD_AD_DIALOG')?.classList.remove('open')}
function patchUi4(){
 const ad=document.getElementById('TOP_AD_BUTTON');if(ad){ad.onclick=e=>{e.preventDefault();e.stopPropagation();openAdDialog()};ad.dataset.tip='Auto Drawing｜匯入 Recipe'}
}
window.__iCADRegisterTopbarEnsure('ui-v4',patchUi4);
patchUi4();
__iCADInputRouter.register('legacy-key-12173',e=>{if(e.key==='Escape'&&document.getElementById('ICAD_AD_DIALOG')?.classList.contains('open')){e.stopPropagation();closeAdDialog()}},'capture',1000);
const title=document.querySelector('.doc-title');if(title)title.textContent='iCAD 3.2　F1 Professional Fill System｜UI Polish v4';
const badge=document.querySelector('.badge');if(badge)badge.textContent='3.2: F1 UI4';
document.title='iCAD 3.2 | F1 Professional Fill System | UI Polish v4';
window.__iCAD_UI_POLISH_V4__={version:UI4,openAdDialog,closeAdDialog};log(UI4+' ready');
})();
