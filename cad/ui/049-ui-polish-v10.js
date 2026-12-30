
(()=>{'use strict';
const UI10='iCAD 3.2 F1 UI Polish v10';
function freezeTopbarControl(el){
 if(!el||el.dataset.ui10Static==='1')return;
 const cs=getComputedStyle(el);
 el.style.setProperty('--ui10-bg',cs.background);
 el.style.setProperty('--ui10-border',cs.borderColor);
 el.style.setProperty('--ui10-color',cs.color);
 el.style.setProperty('--ui10-shadow',cs.boxShadow);
 el.dataset.ui10Static='1';
}
function patchTopbar(){
 const top=document.getElementById('topbar');if(!top)return;
 top.querySelectorAll('button,select').forEach(freezeTopbarControl);
 const load=top.querySelector('.icad-ad-load');if(load){load.textContent='';load.setAttribute('aria-label','載入 Recipe');load.dataset.tip='載入 Recipe'}
}
// New sessions start with GRID off; saved drawings may still restore their own flag later.
flags.GRID=false;
if(typeof updateStatusToggles==='function')updateStatusToggles();
if(typeof draw==='function')draw();
patchTopbar();
window.__iCADRegisterTopbarEnsure('ui-v10',patchTopbar);
const title=document.querySelector('.doc-title');if(title)title.textContent='iCAD 3.2　F1 Professional Fill System｜UI Polish v10';
const badge=document.querySelector('.badge');if(badge)badge.textContent='3.2: F1 UI10';
document.title='iCAD 3.2 | F1 Professional Fill System | UI Polish v10';
window.__iCAD_UI_POLISH_V10__={version:UI10,patchTopbar,cassetteIcon:true,gridDefault:false,autoDrawingLeavesSelection:false,state:()=>({grid:flags.GRID,selected:selected.size,mode,objects:objects.length})};
log(UI10+' ready · static toolbar · grid off · cassette Recipe icon · Auto Drawing unselected');
})();
