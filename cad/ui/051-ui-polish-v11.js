
(()=>{'use strict';
const UI11='iCAD 3.2 F1 UI Polish v11';
const icon={
 viewport:'<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="3" width="14" height="14"/><path d="M6 10h8M10 6v8"/><path d="m6 7-2 3 2 3M14 7l2 3-2 3"/></svg>',
 match:'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 3.2 16.8 7.5 9.2 15.1 4.9 10.8z"/><path d="m5.5 11.4-2.3 2.3 3.1 3.1 2.3-2.3"/><path d="M13.7 4.4 15.6 2.5"/></svg>',
 zoom:'<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.4" cy="8.4" r="5.2"/><path d="m12.2 12.2 4.8 4.8M5.8 8.4H11M8.4 5.8V11"/></svg>',
 measure:'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m3 13.8 10.8-10.8 3.2 3.2L6.2 17z"/><path d="m6.2 12.6 1.6 1.6M8.5 10.3l1.2 1.2M10.8 8l1.6 1.6M13.1 5.7l1.2 1.2"/></svg>'
};
window.__iCAD_UI11_ICON_REGISTRY__=Object.freeze({...icon});
const matchProperties={common:['圖層','顏色','線型','線寬','鎖定狀態','Hatch','Gradient','填色','填色顏色','Fill Style','Gradient Stops','Gradient Type','Opacity'],text:['字高','字型','對齊'],image:['透明度','適配方式']};
function directButton(btn,kind,tip,action){
 if(!btn)return;
 btn.classList.remove('wide','medium');btn.classList.add('square','ui11-action-btn','ui11-'+kind);
 btn.closest('.icad-top-group')?.classList.add('ui11-action-group');
 btn.dataset.uiKey='TOP_'+kind.toUpperCase();btn.dataset.ui11Kind=kind;
 btn.removeAttribute('data-pass-menu');btn.removeAttribute('data-pass-cmd');
 if(!btn.querySelector('svg'))btn.innerHTML=icon[kind]||'';
 btn.dataset.tip=tip;btn.setAttribute('aria-label',tip);
 if(btn.dataset.ui11Bound!=='1'){
  btn.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();action()},true);btn.dataset.ui11Bound='1';
 }
}
function patchDirectTools(){
 const top=document.getElementById('topbar');if(!top)return;
 directButton(top.querySelector('[data-pass-menu="viewport"],.ui11-viewport'),'viewport','轉換物件到視埠 / VPORTFIT',()=>cmd('VPORTFIT'));
 directButton(top.querySelector('[data-pass-cmd="MATCHPROP"],[data-pass-cmd="MA"],.ui11-match'),'match','複製性質 / MATCHPROP｜'+matchProperties.common.concat(matchProperties.text,matchProperties.image).join('、'),()=>cmd('MATCHPROP'));
 directButton(top.querySelector('[data-pass-menu="zoom"],.ui11-zoom'),'zoom','即時縮放 / Realtime Zoom',()=>setMode('ZOOMRT'));
 directButton(top.querySelector('[data-pass-menu="measure"],.ui11-measure'),'measure','測量距離 / DIST',()=>cmd('MEASURE'));
}
let menusPatched11=false;
function patchMenus(){
 if(menusPatched11||typeof menuDefs==='undefined')return;menusPatched11=true;
 menuDefs['檢視(V)']=[
  ['重繪','REDRAWVIEW'],'-',
  ['即時縮放','ZOOMRT'],['視窗縮放','ZOOMW'],['全部顯示','ZOOME'],['上一視圖','ZOOMP'],['平移','PAN'],'-',
  ['模型空間','MODEL'],['配置空間','LAYOUT'],['進入視埠','MSPACE'],'-',
  ['轉換物件到視埠','VPORTFIT'],['循環視埠','VPCYCLE'],['重建視埠','VPORT'],['2 個視埠','VPORT 2'],['4 個視埠','VPORT 4'],['鎖定視埠','VPLOCK ON'],['解除視埠鎖定','VPLOCK OFF'],['圖紙置中','PAPERFIT'],'-',
  ['格線開','GRID ON'],['格線關','GRID OFF'],['影像邊框開','IMAGEFRAME ON'],['影像邊框關','IMAGEFRAME OFF']
 ];
 const tools=(menuDefs['工具(T)']||[]).filter(item=>item==='-'||!(Array.isArray(item)&&['MEASURE','AREA','DISTH','DISTV'].includes(String(item[1]||'').split(' ')[0])));
 let insert=tools.findIndex(item=>item==='-');if(insert<0)insert=tools.length;
 tools.splice(insert,0,['距離','MEASURE'],['面積','AREA'],['水平距離','DISTH'],['垂直距離','DISTV'],'-');
 menuDefs['工具(T)']=tools.filter((item,i,a)=>item!=='-'||i===0||a[i-1]!=='-');
}
function updateCursorMode(){const w=document.querySelector('.canvasWrap');if(!w)return;w.classList.toggle('ui11-zoomrt',mode==='ZOOMRT');w.classList.toggle('ui11-matchprop',mode==='MATCHPROP')}
const setModeBase11=__iCADModeSnapshot();__iCADRegisterModeModule('setModeBase11',function(m,__nextMode){const r=__nextMode(m);updateCursorMode();if(mode==='ZOOMRT')log('ZOOM REALTIME: 按住滑鼠左鍵，上移放大、下移縮小；Esc 結束');return r});
__iCADRegisterCommandModule('cmdBase11',function(raw){const text=String(raw||'').trim(),head=text.split(/\s+/)[0].toUpperCase();if(head==='ZOOMRT'||head==='ZOOMREALTIME'){setMode('ZOOMRT');return}if(head==='REDRAWVIEW'){draw();log('REDRAW: view refreshed');return}return __ICAD_CMD_PASS;});
let zoomDrag=null;
const canvasWrap=document.querySelector('.canvasWrap');
if(canvasWrap){
 canvasWrap.addEventListener('mousedown',e=>{if(mode!=='ZOOMRT'||e.button!==0)return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();const r=canvasWrap.getBoundingClientRect(),sx=e.clientX-r.left,sy=e.clientY-r.top;previousView={...view};zoomDrag={startY:e.clientY,startScale:view.s,sx,sy,anchor:wrd(sx,sy)}},true);
 canvasWrap.addEventListener('mousemove',e=>{if(!zoomDrag||mode!=='ZOOMRT')return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();const k=Math.exp((zoomDrag.startY-e.clientY)*0.012),max=viewportEdit?200:80,min=viewportEdit?0.001:0.05;view.s=Math.max(min,Math.min(max,zoomDrag.startScale*k));view.x=zoomDrag.sx-zoomDrag.anchor.x*view.s;view.y=zoomDrag.sy-zoomDrag.anchor.y*view.s;requestCadDrawFrame()},true);
}
window.addEventListener('mouseup',()=>{if(zoomDrag){zoomDrag=null;log('ZOOM REALTIME: ready')}},true);
function ensure(){patchDirectTools();patchMenus();updateCursorMode()}
window.__iCADRegisterTopbarEnsure('ui-v11',ensure);
ensure();
const title=document.querySelector('.doc-title');if(title)title.textContent='iCAD 3.2　F1 Professional Fill System｜UI Polish v11';
const badge=document.querySelector('.badge');if(badge)badge.textContent='3.2: F1 UI11';
document.title='iCAD 3.2 | F1 Professional Fill System | UI Polish v11';
window.__iCAD_UI_POLISH_V11__={version:UI11,ensure,matchProperties,state:()=>({mode,view:{...view},viewMenu:[...(menuDefs?.['檢視(V)']||[])],toolsMenu:[...(menuDefs?.['工具(T)']||[])]})};
log(UI11+' ready · compact direct view tools · AutoCAD-aligned View menu');
})();
