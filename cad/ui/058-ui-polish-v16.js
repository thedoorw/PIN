
(()=>{'use strict';
const UI16='iCAD 3.2 F1 UI Polish v16';
const viewItems16=[
 ['重繪','REDRAWVIEW'],
 ['重生成','REGENVIEW'],
 ['全部重生成','REGENALLVIEW'],
 '-',
 ['縮放','','›'],
 ['平移','','›'],
 '-',
 ['視埠','','›'],
 ['顯示','','›'],
 '-',];
const viewCascade16={
 '縮放':[
  {label:'即時縮放',hint:'ZOOMRT',command:'ZOOMRT'},
  {label:'視窗縮放',hint:'ZOOMW',command:'ZOOMW'},
  {label:'全部顯示',hint:'ZOOME',command:'ZOOME'},
  {label:'上一視圖',hint:'ZOOMP',command:'ZOOMP'}
 ],
 '平移':[
  {label:'即時平移',hint:'PAN',command:'PAN'}
 ],
 '視埠':[
  {label:'模型空間',hint:'MODEL',command:'MODEL'},
  {label:'配置空間',hint:'LAYOUT',command:'LAYOUT'},
  {label:'進入視埠',hint:'MSPACE',command:'MSPACE'},
  '-',
  {label:'轉換物件到視埠',hint:'VPORTFIT',command:'VPORTFIT'},
  {label:'循環視埠',hint:'VPCYCLE',command:'VPCYCLE'},
  {label:'重建視埠',hint:'VPORT',command:'VPORT'},
  {label:'2 個視埠',hint:'VPORT 2',command:'VPORT 2'},
  {label:'4 個視埠',hint:'VPORT 4',command:'VPORT 4'},
  '-',
  {label:'鎖定視埠',hint:'VPLOCK ON',command:'VPLOCK ON'},
  {label:'解除視埠鎖定',hint:'VPLOCK OFF',command:'VPLOCK OFF'},
  {label:'圖紙置中',hint:'PAPERFIT',command:'PAPERFIT'}
 ],
 '顯示':[
  {label:'格線開',hint:'GRID ON',command:'GRID ON'},
  {label:'格線關',hint:'GRID OFF',command:'GRID OFF'},
  '-',
  {label:'影像邊框開',hint:'IMAGEFRAME ON',command:'IMAGEFRAME ON'},
  {label:'影像邊框關',hint:'IMAGEFRAME OFF',command:'IMAGEFRAME OFF'}
 ]
};
function applyViewMenu16(){
 if(typeof menuDefs!=='undefined')menuDefs['檢視(V)']=viewItems16.map(x=>Array.isArray(x)?[...x]:x);
 const v9=window.__iCAD_UI_POLISH_V9__;
 if(v9?.cascadeDefs)Object.assign(v9.cascadeDefs,viewCascade16);
}
function bindViewCascade16(){
 const popup=document.getElementById('menupopup');
 const v9=window.__iCAD_UI_POLISH_V9__;
 if(!popup?.classList.contains('icad-view-menu-v16')||!v9)return;
 [...popup.querySelectorAll('button')].forEach(btn=>{
  const label=btn.dataset.menuLabel||'';
  btn.onmouseenter=()=>{if(viewCascade16[label])v9.renderCascade(btn,label);else v9.hideCascade()};
  if(viewCascade16[label])btn.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();v9.renderCascade(btn,label)},true);
 });
}
applyViewMenu16();
window.__iCAD_MENU_LIFECYCLE_V1__?.register('ui-v16-view-cascade',{
 beforeOpen(){window.__iCAD_UI_POLISH_V9__?.hideCascade?.()},
 afterOpen({label,popup}){if(popup){popup.classList.toggle('icad-view-menu-v16',label==='檢視(V)');if(label==='檢視(V)')bindViewCascade16()}}
});
const viewRegenState16={version:'iCAD View Regeneration v0.1',displayRefreshes:0,regenGeneration:0,views:{},last:null};
function viewRegenKey16(){
 if(currentSpace==='MODEL')return 'MODEL';
 const lay=layouts?.items?.[layouts.current],lid=lay?.layoutId||layouts.current||'Layout';
 if(viewportEdit){const vp=lay?.viewports?.[activeViewportIndex];return `VP:${lid}:${vp?.viewportId||activeViewportIndex}`}
 return `LAYOUT:${lid}`
}
function viewRegenKeys16(){
 const keys=['MODEL'];
 for(const [name,lay] of Object.entries(layouts?.items||{})){const lid=lay?.layoutId||name;keys.push(`LAYOUT:${lid}`);for(let i=0;i<(lay?.viewports||[]).length;i++){const vp=lay.viewports[i];keys.push(`VP:${lid}:${vp?.viewportId||i}`)}}
 return [...new Set(keys)]
}
function viewRegenObjects16(key){
 if(key==='MODEL'||String(key).startsWith('VP:'))return objects||[];
 if(String(key).startsWith('LAYOUT:')){const id=String(key).slice(7);for(const [name,lay] of Object.entries(layouts?.items||{}))if(String(lay?.layoutId||name)===id)return lay?.layoutObjects||[]}
 return[]
}
function viewRegenExtents16(key){
 let out=null;
 for(const o of viewRegenObjects16(key)){if(!o)continue;let b=null;try{b=bbox(o)}catch(_){}if(!b||![b.minx,b.miny,b.maxx,b.maxy].every(Number.isFinite))continue;out=out?{minx:Math.min(out.minx,b.minx),miny:Math.min(out.miny,b.miny),maxx:Math.max(out.maxx,b.maxx),maxy:Math.max(out.maxy,b.maxy)}:{minx:b.minx,miny:b.miny,maxx:b.maxx,maxy:b.maxy}}
 return out
}
function runViewRefresh16(kind){
 const k=String(kind||'').toUpperCase();
 if(k==='REDRAWVIEW'){viewRegenState16.displayRefreshes++;viewRegenState16.last={kind:'REDRAW',keys:[],generation:viewRegenState16.regenGeneration};draw();log('REDRAW: display refreshed · database/extents generation unchanged');return true}
 const keys=k==='REGENALLVIEW'?viewRegenKeys16():[viewRegenKey16()],touched=[];
 for(const key of keys){const generation=++viewRegenState16.regenGeneration,extents=viewRegenExtents16(key);viewRegenState16.views[key]={generation,extents};touched.push(key)}
 viewRegenState16.displayRefreshes++;viewRegenState16.last={kind:k==='REGENALLVIEW'?'REGENALL':'REGEN',keys:touched.slice(),generation:viewRegenState16.regenGeneration};draw();
 log(k==='REGENALLVIEW'?(`REGENALL: regenerated ${touched.length} active-drawing view(s)`):(`REGEN: regenerated ${touched[0]||'current view'}`));return true
}
window.__iCAD_VIEW_REGEN_V01__={version:viewRegenState16.version,refresh:runViewRefresh16,currentKey:viewRegenKey16,allKeys:viewRegenKeys16,state:()=>JSON.parse(JSON.stringify(viewRegenState16)),masterGridDelta:0,geometryBrainDelta:0};
__iCADRegisterCommandModule('cmdBase16',function(raw){
 const parts=String(raw||'').trim().split(/\s+/),head=(parts[0]||'').toUpperCase(),arg=(parts[1]||'').toUpperCase();
 if(['REDRAWVIEW','REGENVIEW','REGENALLVIEW'].includes(head))return runViewRefresh16(head);
 if(head==='GRID'){if(typeof draftingGridCommand==='function')return draftingGridCommand(parts.slice(1));if(arg==='ON'||arg==='OFF'){flags.GRID=arg==='ON';updateStatusToggles?.();draw();log('GRID '+arg);return}}
 return __ICAD_CMD_PASS;
});const title16=document.querySelector('.doc-title');if(title16)title16.textContent='iCAD 3.2　F1 Professional Fill System｜UI Polish v16';
const badge16=document.querySelector('.badge');if(badge16)badge16.textContent='3.2: F1 UI16';
document.title='iCAD 3.2 | F1 Professional Fill System | UI Polish v16';
window.__iCAD_UI_POLISH_V16__={version:UI16,viewItems:viewItems16,viewCascade:viewCascade16,applyViewMenu:applyViewMenu16,bindViewCascade:bindViewCascade16,state:()=>({viewMenu:[...(menuDefs?.['檢視(V)']||[])],fullscreen:!!document.fullscreenElement})};
log(UI16+' ready · compact cascading View menu · native fullscreen retained');
})();
