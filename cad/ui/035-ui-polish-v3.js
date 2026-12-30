
(()=>{'use strict';
const UI3='iCAD 3.2 F1 UI Polish v3';
function ensureUi3(){
 const top=document.getElementById('topbar');if(!top)return;
 const manager=document.getElementById('TOP_LTYPE_MANAGER');
 if(manager){manager.classList.add('small');if(manager.textContent!=='≋')manager.textContent='≋';if(manager.dataset.tip!=='線型管理員 / LINETYPE')manager.dataset.tip='線型管理員 / LINETYPE';}
 const lw=document.getElementById('TOP_LW_SELECT')?.closest('.u1-property-group');
 if(lw){
  let shell=top.querySelector('.ui-ad-button-shell');
  if(!shell){
   shell=document.createElement('span');shell.className='icad-top-group ui-ad-button-shell';
   const b=document.createElement('button');b.id='TOP_AD_BUTTON';b.className='icad-top-btn square';b.textContent='AD';
   b.dataset.tip='自動繪圖 / ADIMPORT';b.setAttribute('aria-label','自動繪圖 / ADIMPORT');
   b.onclick=()=>{try{cmd('ADIMPORT REPLACE')}catch(e){try{cmd('AUTODRAW REPLACE')}catch(_){log('AD: '+e.message)}}};
   shell.appendChild(b);
  }
  if(lw.nextElementSibling!==shell)lw.after(shell);
 }
}
window.__iCADRegisterTopbarEnsure('ui-v3',ensureUi3);
ensureUi3();
const oldTitle=document.querySelector('.doc-title');if(oldTitle)oldTitle.textContent='iCAD 3.2　F1 Professional Fill System｜UI Polish v3';
const badge=document.querySelector('.badge');if(badge)badge.textContent='3.2: F1 UI3';
document.title='iCAD 3.2 | F1 Professional Fill System | UI Polish v3';
window.__iCAD_UI_POLISH_V3__={version:UI3,ensure:ensureUi3};log(UI3+' ready');
})();
