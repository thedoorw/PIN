
(()=>{'use strict';
const UI5='iCAD 3.2 F1 UI Polish v5';
const LOAD='__ICAD_LOAD_LTYPE__', MANAGE='__ICAD_MANAGE_LTYPE__';
function solidHome(){
 const b=document.getElementById('BRANDHOME');if(!b)return;
 b.innerHTML="<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><defs><linearGradient id=\"icadGradIc\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"0%\"><stop offset=\"0%\" stop-color=\"#eef4f8\"/><stop offset=\"100%\" stop-color=\"#5fc2ff\"/></linearGradient></defs><circle class=\"i\" cx=\"12\" cy=\"12\" r=\"9\" /><path class=\"i\" d=\"M6.8 17.5L8.2 6L12 13L15.8 6L17.2 17.5\" /><path class=\"i\" d=\"M11.8 12.5c1.4 1.6 2.1 3 0 5.2-2-2.2-1.3-3.7 0-5.2\" /></svg>";
 b.dataset.tip='回首頁 / iCAD Home';b.setAttribute('aria-label','回首頁');
}
function configureAD(){
 const b=document.getElementById('TOP_AD_BUTTON');if(!b)return;
 b.textContent='';b.dataset.tip='自動繪圖 / ADIMPORT';b.setAttribute('aria-label','自動繪圖 / ADIMPORT');
}
function addLinetypeCommands(){
 const lt=document.getElementById('TOP_LTYPE_SELECT');if(!lt)return;
 const manager=document.getElementById('TOP_LTYPE_MANAGER');if(manager)manager.remove();
 document.querySelectorAll('#topbar .ui-ltype-manager-standalone').forEach(x=>x.remove());
 if(!lt.querySelector(`option[value="${LOAD}"]`)){
   const sep=document.createElement('option');sep.disabled=true;sep.textContent='────────';lt.appendChild(sep);
   const load=document.createElement('option');load.value=LOAD;load.textContent='載入線型…';lt.appendChild(load);
   const manage=document.createElement('option');manage.value=MANAGE;manage.textContent='線型管理員…';lt.appendChild(manage);
 }
 if(!lt.dataset.ui5Bound){
   const previous=lt.onchange;
   lt.onchange=function(e){
     const v=lt.value;
     if(v===LOAD||v===MANAGE){
       const restore=String(state?.linetype||'BYLAYER').toUpperCase();
       lt.value=[...lt.options].some(o=>o.value===restore)?restore:'BYLAYER';
       window.__iCAD_ALIGNMENT_DXF_PASS__?.openLinetypeManager?.();
       log(v===LOAD?'LINETYPE: open manager to load/select linetype':'LINETYPE MANAGER opened');
       return;
     }
     if(typeof previous==='function')previous.call(this,e);
     else if(typeof u1ApplyProperty==='function')u1ApplyProperty('linetype',v);
   };
   lt.dataset.ui5Bound='1';
 }
}
function alignStrip(){
 const top=document.getElementById('topbar');if(!top)return;
 const layer=document.getElementById('TOP_LAYER_SELECT')?.closest('.u1-property-group');
 const color=document.getElementById('TOP_COLOR_SELECT')?.closest('.u1-property-group');
 const lt=document.getElementById('TOP_LTYPE_SELECT')?.closest('.u1-property-group');
 const lw=document.getElementById('TOP_LW_SELECT')?.closest('.u1-property-group');
 const ad=top.querySelector('.ui-ad-button-shell');
 if(layer&&color&&lt&&lw){
   if(layer.nextElementSibling!==color)layer.after(color);
   if(color.nextElementSibling!==lt)color.after(lt);
   if(lt.nextElementSibling!==lw)lt.after(lw);
   if(ad&&lw.nextElementSibling!==ad)lw.after(ad);
   [color,lt,lw].forEach(g=>g.classList.add('ui-equal-property'));
 }
}
function ensureUI5(){solidHome();configureAD();addLinetypeCommands();alignStrip()}
window.__iCADRegisterTopbarEnsure('ui-v5',ensureUI5);
ensureUI5();
const title=document.querySelector('.doc-title');if(title)title.textContent='iCAD 3.2　F1 Professional Fill System｜UI Polish v5';
const badge=document.querySelector('.badge');if(badge)badge.textContent='3.2: F1 UI5';
document.title='iCAD 3.2 | F1 Professional Fill System | UI Polish v5';
window.__iCAD_UI_POLISH_V5__={version:UI5,ensure:ensureUI5};log(UI5+' ready');
})();
