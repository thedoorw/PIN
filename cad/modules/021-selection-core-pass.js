
(()=>{
'use strict';
const SELECTION_CORE_VERSION='iCAD 3.1 Professional Selection Core Pass 1';
const selectionCoreState={commandStart:null,spaceSets:new Map(),cycleTimer:0};
function selectionScopeKey(){return (currentSpace==='MODEL'||viewportEdit)?'MODEL':`LAYOUT:${layouts.current||'Layout'}`}
function validSelectionForActive(list){const arr=activeEditObjects();return new Set((list||[]).filter(i=>Number.isInteger(i)&&i>=0&&i<arr.length&&arr[i]&&isObjectVisible(arr[i])))}
function saveScopeSelection(key=selectionScopeKey()){selectionCoreState.spaceSets.set(key,[...selected])}
function restoreScopeSelection(key=selectionScopeKey()){selected=validSelectionForActive(selectionCoreState.spaceSets.get(key)||[]);draw()}
saveScopeSelection();

/* Command cancellation restores the pre-command selection. Successful commands keep result selection. */
const selectionSetModeBase=__iCADModeSnapshot();__iCADRegisterModeModule('selectionSetModeBase',function(m,__nextMode){const next=String(m||'SELECT').toUpperCase();if(mode==='SELECT'&&next!=='SELECT'&&!['PAN','ZOOMW'].includes(next))selectionCoreState.commandStart=[...selected];return __nextMode(next)});
const selectionCancelBase=cancelActiveCommandToSelect;
cancelActiveCommandToSelect=function(msg='Cancel'){
  const wasCommand=mode!=='SELECT',before=wasCommand&&selectionCoreState.commandStart?[...selectionCoreState.commandStart]:null;
  const r=selectionCancelBase(msg);
  if(before){selected=validSelectionForActive(before);draw();log(`${msg} · selection restored (${selected.size})`)}
  selectionCoreState.commandStart=null;saveScopeSelection();return r
};
const selectionEndBase=v31EndCommand;
v31EndCommand=function(message='Command complete'){const r=selectionEndBase(message);selectionCoreState.commandStart=null;saveScopeSelection();return r};
const selectionUndoBase=cadUndo,selectionRedoBase=cadRedo;
cadUndo=function(){const r=selectionUndoBase();saveScopeSelection();return r};cadRedo=function(){const r=selectionRedoBase();saveScopeSelection();return r};

/* Model and each Layout retain independent selection sets. */
const switchModelBase=switchToModelSpace,switchLayoutBase=switchToLayoutSpace,enterVpBase=enterViewportEdit,exitVpBase=exitViewportEdit;
switchToModelSpace=function(){saveScopeSelection();const r=switchModelBase();restoreScopeSelection('MODEL');log(`MODEL: selection restored ${selected.size}`);return r};
switchToLayoutSpace=function(doFit=false){saveScopeSelection();const r=switchLayoutBase(doFit);restoreScopeSelection(`LAYOUT:${layouts.current||'Layout'}`);log(`LAYOUT: selection restored ${selected.size}`);return r};
enterViewportEdit=function(idx=activeViewportIndex){saveScopeSelection();const r=enterVpBase(idx);restoreScopeSelection('MODEL');log(`MSPACE: model selection restored ${selected.size}`);return r};
exitViewportEdit=function(){if(!viewportEdit)return false;saveScopeSelection('MODEL');const r=exitVpBase();selected.clear();selectedViewportIndex=-1;if(typeof u1RefreshTop==='function')u1RefreshTop(true);draw();log('PSPACE: clean return / selection cleared');return r};
const tabModel=document.getElementById('TAB_MODEL'),tabLayout=document.getElementById('TAB_LAYOUT');
if(tabModel)tabModel.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();switchToModelSpace()},true);
if(tabLayout)tabLayout.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();switchToLayoutSpace(true)},true);

/* Locked layers remain selectable, but grips are visibly locked and cannot start editing. */
drawGrips=function(){
  document.querySelectorAll('.grip').forEach(x=>x.remove());if(!gripSettings.model)return;
  const active=v31GripSession?.hotGrips||v313State.hotGrips;
  for(const i of selected){const o=objects[i];if(!o||!isObjectVisible(o))continue;const locked=isObjectLocked(o);for(const g of v31GripPoints(o)){
    const s=scr(g.p),d=document.createElement('div');d.className='grip'+(g.kind==='segment-mid'?' segment':'')+(locked?' locked':'');
    if(!locked&&active?.some(h=>v313GripId(h)===v313GripId({index:i,grip:g})))d.classList.add('hot','v313-multihot');
    if(!locked&&modelGripHover&&v313GripId(modelGripHover)===v313GripId({index:i,grip:g}))d.classList.add('hover-captured');
    d.style.left=s.x+'px';d.style.top=s.y+'px';d.dataset.index=String(i);d.dataset.gid=v313GripId({index:i,grip:g});d.dataset.kind=g.kind||'';d.dataset.locked=locked?'1':'0';
    d.removeAttribute('data-tip');wrap.appendChild(d);d.style.display='block'
  }}
};
const startGripSelectionBase=startModelGripDrag;
startModelGripDrag=function(hit,p){const o=objects[hit?.index];if(!o)return false;if(isObjectLocked(o)){log(`GRIP: ${ensureObjectLayer(o)} layer locked; editing unavailable`);draw();return false}return startGripSelectionBase(hit,p)};

/* Selection cycling prompt/list and Shift+Space cycling. */
const cycleBox=document.createElement('div');cycleBox.id='icadSelectionCycle';wrap.appendChild(cycleBox);
function objectCycleLabel(i){const o=objects[i]||{};return `${String(o.type||'OBJECT').toUpperCase()} · ${ensureObjectLayer(o)}`}
function hideCycleBox(){cycleBox.style.display='none';clearTimeout(selectionCoreState.cycleTimer)}
function chooseCycleIndex(pos){if(!selectionCycle.indices.length)return;selectionCycle.cursor=((pos%selectionCycle.indices.length)+selectionCycle.indices.length)%selectionCycle.indices.length;const i=selectionCycle.indices[selectionCycle.cursor];rememberSelection();selected.clear();addSelectionWithGroup(i);draw();showCycleBox();log(`Selection cycling ${selectionCycle.cursor+1}/${selectionCycle.indices.length}: ${objectCycleLabel(i)}`)}
function showCycleBox(){
  if(!selectionCycle.indices||selectionCycle.indices.length<2){hideCycleBox();return}
  cycleBox.innerHTML=`<div class="sc-head"><strong>重疊物件</strong><span>${selectionCycle.cursor+1}/${selectionCycle.indices.length}</span></div>${selectionCycle.indices.map((i,n)=>`<button class="sc-row ${n===selectionCycle.cursor?'current':''}" data-cycle-pos="${n}"><span class="sc-no">${n+1}</span><span>${objectCycleLabel(i)}</span></button>`).join('')}<div class="sc-foot">Shift+Space 循環；點選清單指定物件</div>`;
  cycleBox.querySelectorAll('[data-cycle-pos]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();chooseCycleIndex(Number(b.dataset.cyclePos))});
  const w=cycleBox.offsetWidth||230,h=cycleBox.offsetHeight||90;cycleBox.style.left=Math.max(5,Math.min(W-w-5,mouse.x+14))+'px';cycleBox.style.top=Math.max(5,Math.min(H-h-5,mouse.y+14))+'px';cycleBox.style.display='block';clearTimeout(selectionCoreState.cycleTimer);selectionCoreState.cycleTimer=setTimeout(hideCycleBox,4500)
}
const cyclePickSelectionBase=cyclePick;
cyclePick=function(p){const i=cyclePickSelectionBase(p);if(selectionCycle.indices.length>1)showCycleBox();else hideCycleBox();return i};
__iCADInputRouter.register('legacy-key-10513',e=>{if(e.key===' '&&e.shiftKey&&mode==='SELECT'&&selectionCycle.indices?.length>1){e.preventDefault();e.stopImmediatePropagation();chooseCycleIndex(selectionCycle.cursor+1)}},'capture',1000);
wrap.addEventListener('mouseleave',()=>{if(!selectionCycle.indices?.length)hideCycleBox()});

/* Exact geometry tests for Window/Crossing selection. */
const eps=1e-7;
function pointInSelectionRect(p,r){return p.x>=r.minx-eps&&p.x<=r.maxx+eps&&p.y>=r.miny-eps&&p.y<=r.maxy+eps}
function rectCorners(r){return[{x:r.minx,y:r.miny},{x:r.maxx,y:r.miny},{x:r.maxx,y:r.maxy},{x:r.minx,y:r.maxy}]}
function orient(a,b,c){return(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)}
function onSeg(a,b,p){return Math.abs(orient(a,b,p))<eps&&p.x>=Math.min(a.x,b.x)-eps&&p.x<=Math.max(a.x,b.x)+eps&&p.y>=Math.min(a.y,b.y)-eps&&p.y<=Math.max(a.y,b.y)+eps}
function segmentsMeet(a,b,c,d){const o1=orient(a,b,c),o2=orient(a,b,d),o3=orient(c,d,a),o4=orient(c,d,b);if(((o1>eps&&o2<-eps)||(o1<-eps&&o2>eps))&&((o3>eps&&o4<-eps)||(o3<-eps&&o4>eps)))return true;return onSeg(a,b,c)||onSeg(a,b,d)||onSeg(c,d,a)||onSeg(c,d,b)}
function segmentMeetsRect(a,b,r){if(pointInSelectionRect(a,r)||pointInSelectionRect(b,r))return true;const c=rectCorners(r);return segmentsMeet(a,b,c[0],c[1])||segmentsMeet(a,b,c[1],c[2])||segmentsMeet(a,b,c[2],c[3])||segmentsMeet(a,b,c[3],c[0])}
function ellipsePoint(o,t){return window.__iCAD_CURVE_GEOMETRY_V05__?.ellipsePoint?.(o,t)||{x:o.c.x+(o.rx||0)*Math.cos(t),y:o.c.y+(o.ry||0)*Math.sin(t)} }
function arcSamplePoints(o,n=48){const ad=arcData(o);if(!ad)return[o.a,o.m,o.b].filter(Boolean);const sw=arcSweepData(ad),pts=[];for(let i=0;i<=n;i++){const t=sw.ccw?sw.start+sw.sweep*i/n:sw.start-sw.sweep*i/n;pts.push({x:ad.c.x+ad.r*Math.cos(t),y:ad.c.y+ad.r*Math.sin(t)})}return pts}
function ellipseSamplePoints(o,n=64){return window.__iCAD_CURVE_GEOMETRY_V05__?.sample?.(o,n)||[]}
function linePairs(pts,closed=false){const out=[];for(let i=1;i<pts.length;i++)out.push([pts[i-1],pts[i]]);if(closed&&pts.length>2&&dist(pts[0],pts[pts.length-1])>eps)out.push([pts[pts.length-1],pts[0]]);return out}
function objectSelectionSegments(o){
  if(!o)return[];if(o.type==='line')return[[o.a,o.b]];if(o.type==='xline'){const dx=o.b.x-o.a.x,dy=o.b.y-o.a.y,len=Math.hypot(dx,dy)||1,s=1e6;return[[{x:o.a.x-dx/len*s,y:o.a.y-dy/len*s},{x:o.a.x+dx/len*s,y:o.a.y+dy/len*s}]]}
  if(o.type==='spline')return linePairs(window.__iCAD_CURVE_GEOMETRY_V05__?.sample?.(o,96)||o.pts||[],!!o.closed);if(o.type==='pline'||o.type==='polygon'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region')return linePairs(o.pts||[],!!o.closed||o.type==='polygon'||o.type==='region');
  if(o.type==='rect'||o.type==='table'||o.type==='image'||o.type==='wipeout'){const b=bbox(o),p=rectCorners(b);return[[p[0],p[1]],[p[1],p[2]],[p[2],p[3]],[p[3],p[0]]]}
  if(o.type==='arc')return linePairs(arcSamplePoints(o));if(o.type==='ellipse'||o.type==='ellipsearc')return linePairs(ellipseSamplePoints(o),o.type==='ellipse');
  if(o.type==='circle'){const pts=[];for(let i=0;i<=64;i++){const t=Math.PI*2*i/64;pts.push({x:o.c.x+o.r*Math.cos(t),y:o.c.y+o.r*Math.sin(t)})}return linePairs(pts,true)}
  if(o.type==='donut'){const out=[];for(const rr of [o.r1,o.r2]){const pts=[];for(let i=0;i<=64;i++){const t=Math.PI*2*i/64;pts.push({x:o.c.x+rr*Math.cos(t),y:o.c.y+rr*Math.sin(t)})}out.push(...linePairs(pts,true))}return out}
  if(o.type==='block'){try{return blockWorldObjects(o).flatMap(objectSelectionSegments)}catch(e){}}
  const b=bbox(o),p=rectCorners(b);return[[p[0],p[1]],[p[1],p[2]],[p[2],p[3]],[p[3],p[0]]]
}
function circleCurveMeetsRect(c,radius,r){const x=Math.max(r.minx,Math.min(c.x,r.maxx)),y=Math.max(r.miny,Math.min(c.y,r.maxy)),minD=Math.hypot(c.x-x,c.y-y),maxD=Math.max(...rectCorners(r).map(p=>dist(c,p)));return minD<=radius+eps&&maxD>=radius-eps}
function objectInsideSelectionRect(o,r){
  if(!o)return false;if(o.type==='point')return pointInSelectionRect(o.p,r);if(o.type==='circle')return pointInSelectionRect({x:o.c.x-o.r,y:o.c.y-o.r},r)&&pointInSelectionRect({x:o.c.x+o.r,y:o.c.y+o.r},r);if(o.type==='donut')return pointInSelectionRect({x:o.c.x-o.r2,y:o.c.y-o.r2},r)&&pointInSelectionRect({x:o.c.x+o.r2,y:o.c.y+o.r2},r);if(o.type==='ellipse'||o.type==='ellipsearc'||o.type==='spline'){const b=window.__iCAD_CURVE_GEOMETRY_V05__?.bbox?.(o);return !!b&&pointInSelectionRect({x:b.minx,y:b.miny},r)&&pointInSelectionRect({x:b.maxx,y:b.maxy},r)};
  const segs=objectSelectionSegments(o);if(segs.length)return segs.every(s=>pointInSelectionRect(s[0],r)&&pointInSelectionRect(s[1],r));const b=bbox(o);return b.minx>=r.minx&&b.maxx<=r.maxx&&b.miny>=r.miny&&b.maxy<=r.maxy
}
function objectCrossesSelectionRect(o,r){
  if(!o)return false;if(objectInsideSelectionRect(o,r))return true;if(o.type==='point')return pointInSelectionRect(o.p,r);if(o.type==='circle')return circleCurveMeetsRect(o.c,o.r,r);if(o.type==='donut')return circleCurveMeetsRect(o.c,o.r1,r)||circleCurveMeetsRect(o.c,o.r2,r);if(o.type==='block'){try{return blockWorldObjects(o).some(x=>objectCrossesSelectionRect(x,r))}catch(e){}}
  return objectSelectionSegments(o).some(s=>segmentMeetsRect(s[0],s[1],r))
}
function objectCrossesSelectionFence(o,pts){
  if(!o||!Array.isArray(pts)||pts.length<2)return false;const fence=[];for(let i=1;i<pts.length;i++)fence.push([pts[i-1],pts[i]]);if(o.type==='point')return fence.some(f=>onSeg(f[0],f[1],o.p));if(o.type==='block'){try{return blockWorldObjects(o).some(x=>objectCrossesSelectionFence(x,pts))}catch(e){}}return objectSelectionSegments(o).some(s=>fence.some(f=>segmentsMeet(s[0],s[1],f[0],f[1])))
}
finishSelectionBox=function(p,e={shiftKey:false}){
  if(!selectFirst)return;const dx=mouse.x-selectFirst.sx,dy=mouse.y-selectFirst.sy;if(Math.hypot(dx,dy)<3){selectFirst=null;selbox.style.display='none';draw();return}
  const a=selectFirst.sw,b=p,r={minx:Math.min(a.x,b.x),miny:Math.min(a.y,b.y),maxx:Math.max(a.x,b.x),maxy:Math.max(a.y,b.y)},cross=dx<0;
  if(mode==='ZOOMW'){zoomToRect(r);selectFirst=null;selbox.style.display='none';setMode('SELECT');return}
  const remove=!!e.shiftKey||(typeof v312State!=='undefined'&&v312State.selectionMode==='REMOVE'),add=typeof v312State!=='undefined'&&v312State.selectionMode==='ADD';rememberSelection();if(!remove&&!add)selected.clear();
  const arr=activeEditObjects(),hits=[];arr.forEach((o,i)=>{if(!o||!isObjectVisible(o))return;const ok=cross?objectCrossesSelectionRect(o,r):objectInsideSelectionRect(o,r);if(ok)hits.push(i)});for(const i of hits){if(remove)selected.delete(i);else addSelectionWithGroup(i)}
  saveScopeSelection();log(`${cross?'Crossing geometry':'Window geometry'} ${remove?'removed':'selected'} ${hits.length}; total ${selected.size}`);selectFirst=null;selbox.style.display='none';draw()
};

window.__iCAD_SELECTION_CORE__={version:SELECTION_CORE_VERSION,state:selectionCoreState,scopeKey:selectionScopeKey,saveScope:saveScopeSelection,restoreScope:restoreScopeSelection,inside:objectInsideSelectionRect,crosses:objectCrossesSelectionRect,fence:objectCrossesSelectionFence,showCycle:showCycleBox,chooseCycle:chooseCycleIndex};
const title=document.querySelector('.doc-title');if(title)title.textContent='iCAD 3.1　Professional Selection Core｜DXF 穩定版';const badge=document.querySelector('.badge');if(badge)badge.textContent='3.1: Selection Core';document.title='iCAD 3.1 | Professional Selection Core 完成版';log(SELECTION_CORE_VERSION+' ready');
})();
