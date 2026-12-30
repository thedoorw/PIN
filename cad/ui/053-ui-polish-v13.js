
(()=>{'use strict';
const UI12='iCAD 3.2 F1 UI Polish v13';
const canvasWrap12=document.querySelector('.canvasWrap');
let zoomSession12=null,lastMeasure12=null;
const copiedProperties12={
 common:['圖層','顏色','線型','線寬','透明度'],
 fill:['Hatch','Gradient','填色','填色顏色','Fill Style','Gradient Stops','Gradient Type'],
 text:['字高','字型','對齊'],
 image:['透明度','適配方式'],
 excluded:['鎖定狀態','物件 ID','幾何尺寸','座標']
};
const fillTypes12=new Set(['rect','circle','ellipse','ellipsearc','polygon','pline','region','boundary','wipeout','table','donut']);
const textTypes12=new Set(['text','mtext']);
function clone12(v){return typeof cloneObj==='function'?cloneObj(v):JSON.parse(JSON.stringify(v))}
function copyOwn12(src,tgt,key){if(Object.prototype.hasOwnProperty.call(src,key))tgt[key]=clone12(src[key])}
const copyPropsBefore12=copyProps; copyProps=function(src,tgt){const a=window.__iCAD_PROPERTIES_ADAPTER_V01__||window.__iCAD_OBJECT_MANAGEMENT_V01__?.propertiesAdapter;if(!a?.copyBasic){log('MATCHPROP: canonical PropertiesAdapter unavailable');return false}const r=a.copyBasic(src,tgt);if(!r.ok)log('MATCHPROP: '+r.error);return !!r.ok}; function setDirectClasses12(){
 if(!canvasWrap12)return;
 canvasWrap12.classList.toggle('ui11-zoomrt',mode==='ZOOMRT');
 canvasWrap12.classList.toggle('ui11-matchprop',mode==='MATCHPROP');
 canvasWrap12.classList.toggle('ui12-measure',mode==='MEASURE');
}
const setModeBefore12=__iCADModeSnapshot();__iCADRegisterModeModule('setModeBefore12',function(next,__nextMode){
 const n=String(next||'SELECT').toUpperCase();
 if(mode==='ZOOMRT'&&n!=='ZOOMRT')zoomSession12=null;
 if(mode==='MATCHPROP'&&n!=='MATCHPROP')matchSource=null;
 if(mode==='MEASURE'&&n!=='MEASURE'){basePoint=null;temp=null}
 const r=__nextMode(n);setDirectClasses12();return r
});
const cancelBefore12=cancelActiveCommandToSelect;
cancelActiveCommandToSelect=function(msg='Cancel'){
 zoomSession12=null;matchSource=null;basePoint=null;temp=null;
 const r=cancelBefore12(msg);setDirectClasses12();return r
};
function patchMatchTip12(){
 const b=document.querySelector('#topbar .ui11-match');if(!b)return;
 b.dataset.tip='複製性質 / MATCHPROP';b.setAttribute('aria-label','複製性質 / MATCHPROP');
}
function adHasRecipes12(sel){return !!sel&&[...sel.options].some(o=>String(o.value)!=='')}
function patchAdEmpty12(){
 const sel=document.querySelector('#topbar .icad-ad-select');if(!sel)return;
 const has=adHasRecipes12(sel);
 if(!has){sel.innerHTML='';sel.hidden=true;sel.setAttribute('aria-hidden','true')}
 else{sel.hidden=false;sel.removeAttribute('aria-hidden')}
}
function patchUi12(){patchMatchTip12();patchAdEmpty12();setDirectClasses12()}
function eventPoint12(e){
 if(!canvasWrap12)return null;
 const r=canvasWrap12.getBoundingClientRect();
 const x=e.clientX-r.left,y=e.clientY-r.top;
 if(x<0||y<0||x>r.width||y>r.height)return null;
 if(typeof cursor==='function'){cursor(e);return mouse.w}
 return wrd(x,y)
}
function activeArray12(){return typeof activeEditObjects==='function'?activeEditObjects():objects}
function activeHit12(p){return typeof activeHit==='function'?activeHit(p):(currentSpace==='LAYOUT'&&!viewportEdit?hitLayoutObject(p):hit(p))}
function cancelDirect12(label='ESC: command cancelled'){
 zoomSession12=null;matchSource=null;basePoint=null;temp=null;
 cancelActiveCommandToSelect(label);setDirectClasses12();log(label)
}
function finishDirect12(label){
 zoomSession12=null;matchSource=null;basePoint=null;temp=null;
 if(typeof setMode==='function')setMode('SELECT');else mode='SELECT';
 if(typeof draw==='function')draw();log(label);setDirectClasses12()
}
__iCADInputRouter.register('legacy-key-12872',e=>{
 const active=['ZOOMRT','MATCHPROP','MEASURE'].includes(String(mode||'').toUpperCase());
 if(e.key==='Escape'&&active){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();cancelDirect12('ESC: command cancelled');return}
 if(e.key==='Enter'&&mode==='MATCHPROP'){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();return}
 if(e.key==='Enter'&&mode==='ZOOMRT'){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();finishDirect12('ZOOM REALTIME: complete');return}
 if(e.key==='Enter'&&mode==='MEASURE'){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();finishDirect12('DIST: cancelled');return}
},'capture',2000);
window.addEventListener('mousedown',e=>{
 if(!canvasWrap12?.contains(e.target))return;
 if(mode==='ZOOMRT'){
  if(e.button===2){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();finishDirect12('ZOOM REALTIME: complete');return}
  if(e.button!==0)return;
  if(viewportEdit&&currentViewport?.()?.locked){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();zoomSession12=null;log('VPLOCK: viewport locked; unlock to realtime zoom');return}
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  const r=canvasWrap12.getBoundingClientRect(),sx=e.clientX-r.left,sy=e.clientY-r.top;
  navPushView?.('ZOOM_REALTIME');zoomSession12={startY:e.clientY,startScale:view.s,sx,sy,anchor:wrd(sx,sy)};return
 }
 if(mode==='MATCHPROP'&&e.button===0){
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  const p=eventPoint12(e);if(!p)return;const arr=activeArray12(),i=activeHit12(p);
  if(i<0){log(matchSource===null?'MATCHPROP: select source object':'MATCHPROP: select target object / Esc cancel');return}
  if(matchSource===null){matchSource=i;selected.clear();selected.add(i);draw();log('MATCHPROP: source selected; select target object(s) / Esc cancel');return}
  if(i===matchSource){log('MATCHPROP: source object cannot be its own target');return}
  const target=arr[i];if(!target){log('MATCHPROP: invalid target');return}
  if(typeof isObjectLocked==='function'&&isObjectLocked(target)){log('MATCHPROP: target object or layer is locked');return}
  if(typeof historyPrepare==='function')historyPrepare('MATCHPROP');copyProps(arr[matchSource],target);if(typeof historyCommit==='function')historyCommit();
  selected.clear();selected.add(i);draw();log('MATCHPROP: properties applied; select next target / Esc cancel');return
 }
 if(mode==='MEASURE'&&e.button===0){
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  const p=eventPoint12(e);if(!p)return;
  if(!basePoint){basePoint=clone12(p);temp=null;log('DIST: specify second point / Esc cancel');return}
  const a=basePoint,b=p,dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),ang=Math.atan2(dy,dx)*180/Math.PI;
  lastMeasure12={distance:d,dx,dy,angle:ang,a:clone12(a),b:clone12(b)};
  basePoint=null;temp=null;if(typeof setMode==='function')setMode('SELECT');if(typeof draw==='function')draw();
  log(`DIST = ${d.toFixed(3)} | ΔX = ${dx.toFixed(3)} | ΔY = ${dy.toFixed(3)} | angle = ${ang.toFixed(2)}°`);return
 }
},true);
window.addEventListener('mousemove',e=>{
 if(!zoomSession12||mode!=='ZOOMRT')return;
 e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
 const k=Math.exp((zoomSession12.startY-e.clientY)*0.012),max=viewportEdit?200:80,min=viewportEdit?0.001:0.05;
 view.s=Math.max(min,Math.min(max,zoomSession12.startScale*k));view.x=zoomSession12.sx-zoomSession12.anchor.x*view.s;view.y=zoomSession12.sy-zoomSession12.anchor.y*view.s;requestCadDrawFrame()
},true);
window.addEventListener('mouseup',e=>{if(!zoomSession12)return;zoomSession12=null;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();log('ZOOM REALTIME: ready / Esc or Enter complete')},true);
window.__iCADRegisterTopbarEnsure('ui-v13',patchUi12);
patchUi12();
const title12=document.querySelector('.doc-title');if(title12)title12.textContent='iCAD 3.2　F1 Professional Fill System｜UI Polish v13';
const badge12=document.querySelector('.badge');if(badge12)badge12.textContent='3.2: F1 UI13';
document.title='iCAD 3.2 | F1 Professional Fill System | UI Polish v13';
window.__iCAD_UI_POLISH_V13__={version:UI12,copiedProperties:copiedProperties12,state:()=>({mode,matchSource,basePoint,lastMeasure:lastMeasure12,view:{...view},adSelectHidden:document.querySelector('.icad-ad-select')?.hidden??null})};
log(UI12+' ready · CAD command lifecycle audit');
})();
