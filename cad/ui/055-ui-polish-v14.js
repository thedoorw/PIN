
(()=>{'use strict';
const UI14='iCAD 3.2 F1 UI Polish v14';
function patchAdWindow14(){
 const sel=document.querySelector('#topbar .icad-ad-select');if(!sel)return;
 const recipes=window.__iCAD_UI_POLISH_V7__?.recipes||[];
 const empty=!recipes.length;
 sel.hidden=false;sel.removeAttribute('hidden');sel.setAttribute('aria-hidden','false');
 if(empty){
  if(sel.options.length!==1||sel.options[0].textContent!==''||sel.options[0].value!=='__EMPTY__')sel.innerHTML='<option value="__EMPTY__"></option>';
  sel.disabled=true;sel.classList.add('icad-ad-empty');sel.setAttribute('aria-label','尚未載入 Recipe');
 }else{
  sel.disabled=false;sel.classList.remove('icad-ad-empty');sel.setAttribute('aria-label','已載入 Recipe');
 }
}
function ensure14(){patchAdWindow14()}
window.__iCADRegisterTopbarEnsure('ui-v14-ad',ensure14);ensure14();
const title14=document.querySelector('.doc-title');if(title14)title14.textContent='iCAD 3.2　F1 Professional Fill System｜UI Polish v14';
const badge14=document.querySelector('.badge');if(badge14)badge14.textContent='3.2: F1 UI14';
document.title='iCAD 3.2 | F1 Professional Fill System | UI Polish v14';
window.__iCAD_UI_POLISH_V14__={version:UI14,fullscreenRetired:true,patchAdWindow:patchAdWindow14,state:()=>({fullscreenRetired:true,adVisible:!!document.querySelector('.icad-ad-select')&&!document.querySelector('.icad-ad-select').hidden,adEmpty:document.querySelector('.icad-ad-select')?.classList.contains('icad-ad-empty')||false})};
log(UI14+' ready · fullscreen retired · blank AD window retained');
})();
