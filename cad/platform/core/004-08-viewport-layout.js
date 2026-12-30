// iCAD core sub-module 8/10: 004-08-viewport-layout (split from core.js
// by tools/split-core-esm.mjs; evaluation order preserved, see core.js).
import { S, R, C } from './state.js';
import { bitmapFile, ctx, geometryTolerance, menuPopup } from './004-01-state-history-grammar-data.js';
import { activeEditObjects, activeSelectedObjects, activeSelectionLabel, applyLineType, arrowHead, closeMenuPopup, currentLayoutObjects, dimFmt, dist, drawTextAt, isLayoutObjectEditing, layerRecord, log, namedColors, objectColor, perpUnit, resolveColor, scr, spaceLabel } from './004-02-grammar-shell-mode.js';
import { arcData, updateUCS } from './004-03-dxf-command-kernel.js';
import { bitmapImage } from './004-04-array-image-svg.js';
import { downloadText } from './004-06-poster-production.js';
import { applyActiveLayoutPaper, clonePaperState, currentViewport, defaultViewport, ensureDefaultViewport, ensureObjectLayer, fitActiveViewportToModel, layoutScr, paperDims, resetDefaultViewport, sanitizeLayoutName, syncActiveLayoutPaper, updateSpaceTabs } from './004-07-file-recipe.js';
C.setViewportTiling = setViewportTiling;
C.addViewport = addViewport;
C.deleteActiveViewport = deleteActiveViewport;
C.setActiveViewportLock = setActiveViewportLock;
C.setViewportFrame = setViewportFrame;
C.setActiveViewportScale = setActiveViewportScale;
C.handleViewportCommand = handleViewportCommand;
C.layoutInfo = layoutInfo;
C.switchLayoutByName = switchLayoutByName;
C.handleLayoutCommand = handleLayoutCommand;
C.plotStyleSummary = plotStyleSummary;
C.handlePlotStyle = handlePlotStyle;
C.layerManagerPanel = layerManagerPanel;
C.layerQaStatus = layerQaStatus;
C.selectByLayer = selectByLayer;
C.objectListPanel = objectListPanel;
C.sheetReportPanel = sheetReportPanel;
C.duplicateKey = duplicateKey;
C.overkillDuplicates = overkillDuplicates;
C.exportAllLayoutsPNG = exportAllLayoutsPNG;
C.argsToRest = argsToRest;
C.managerHubPanel = managerHubPanel;
C.propertyManagerPanel = propertyManagerPanel;
C.handleTextStyle = handleTextStyle;
C.handleDimStyle = handleDimStyle;
C.titleTemplateManager = titleTemplateManager;
C.sheetSetPanel = sheetSetPanel;
C.batchExportReport = batchExportReport;
C.preflightReport = preflightReport;
C.exportManifestJson = exportManifestJson;
C.isZeroObject = isZeroObject;
C.simplifyPts = simplifyPts;
C.simplifyObjectGeometry = simplifyObjectGeometry;
C.geometryRepair = geometryRepair;
C.endpointNear = endpointNear;
C.joinAllLines = joinAllLines;
C.closeGaps = closeGaps;
C.simplifyPolylines = simplifyPolylines;
C.flattenDrawing = flattenDrawing;
C.setGripMode = setGripMode;
C.setPlotPreview = setPlotPreview;
C.setCropMarks = setCropMarks;
C.setRegistrationMarks = setRegistrationMarks;
C.plotQaStatus = plotQaStatus;
C.boolFromArg = boolFromArg;
C.handleTitleFields = handleTitleFields;
C.updateTitleBlockObjects = updateTitleBlockObjects;
C.startPaperImageAttach = startPaperImageAttach;
C.cycleViewport = cycleViewport;
C.selectViewport = selectViewport;
C.gripQaStatus = gripQaStatus;
C.layoutObjectsInfo = layoutObjectsInfo;
C.clearLayoutObjects = clearLayoutObjects;
C.addTitleBlock = addTitleBlock;
C.addPlotStamp = addPlotStamp;
C.applyPlotPreset = applyPlotPreset;
C.moveActiveViewport = moveActiveViewport;
C.sizeActiveViewport = sizeActiveViewport;
C.fitViewportFrameToSafe = fitViewportFrameToSafe;
C.layoutManagerInfo = layoutManagerInfo;
C.setPaperOrientation = setPaperOrientation;
C.setPaperBleed = setPaperBleed;
C.setPaperMargin = setPaperMargin;
C.setPaperBackground = setPaperBackground;
C.setPaperGrid = setPaperGrid;
C.paperInfo = paperInfo;
C.handlePaperPngCommand = handlePaperPngCommand;
C.handlePaperJpgCommand = handlePaperJpgCommand;
R.renderPaperObject = renderPaperObject;
C.exportPaperPNG = exportPaperPNG;
C.exportPaperJPG = exportPaperJPG;
C.zoomPaper = zoomPaper;
C.qaStatus = qaStatus;
C.setJoinTolerance = setJoinTolerance;
C.cleanPolylinePoints = cleanPolylinePoints;
C.cleanSelectedPolylines = cleanSelectedPolylines;
C.geometryQaReport = geometryQaReport;
C.geometryQaStatus = geometryQaStatus;
C.showHelpPanel = showHelpPanel;
C.showQuickHelp = showQuickHelp;
C.showReleaseInfo = showReleaseInfo;
C.showDeliveryRules = showDeliveryRules;
C.releaseCheck = releaseCheck;
R.drawPattern = drawPattern;
C.__iCADBaseDraw = __iCADBaseDraw;
// ===== platform/core/004-08-viewport-layout.js =====
function makeViewport(x,y,w,h,name='Viewport',auto=false){return {type:'viewport',name,x,y,w:Math.max(8,w),h:Math.max(8,h),view:{x:Math.max(8,w)/2,y:Math.max(8,h)/2,s:1},locked:false,auto}}
function setViewportTiling(count=1){
  count=Math.max(1,Math.min(4,parseInt(count)||1));
  const lay=R.getActiveLayout(),d=paperDims(),m=Math.max(8,Math.min(20,d.w*.08,d.h*.08)),gap=Math.max(4,Math.min(d.w,d.h)*.025);
  const area={x:m,y:m,w:Math.max(20,d.w-m*2),h:Math.max(20,d.h-m*2)};
  let vps=[];
  if(count===1)vps=[makeViewport(area.x,area.y,area.w,area.h,'Viewport 1',true)];
  if(count===2){const w=(area.w-gap)/2;vps=[makeViewport(area.x,area.y,w,area.h,'Viewport 1',true),makeViewport(area.x+w+gap,area.y,w,area.h,'Viewport 2',true)]}
  if(count===3){const w=(area.w-gap)/2,h=(area.h-gap)/2;vps=[makeViewport(area.x,area.y,w,h,'Viewport 1',true),makeViewport(area.x+w+gap,area.y,w,h,'Viewport 2',true),makeViewport(area.x,area.y+h+gap,area.w,h,'Viewport 3',true)]}
  if(count===4){const w=(area.w-gap)/2,h=(area.h-gap)/2;vps=[makeViewport(area.x,area.y,w,h,'Viewport 1',true),makeViewport(area.x+w+gap,area.y,w,h,'Viewport 2',true),makeViewport(area.x,area.y+h+gap,w,h,'Viewport 3',true),makeViewport(area.x+w+gap,area.y+h+gap,w,h,'Viewport 4',true)]}
  lay.viewports=vps;S.activeViewportIndex=0;lay.viewports.forEach((_,i)=>{S.activeViewportIndex=i;fitActiveViewportToModel()});S.activeViewportIndex=0;updateSpaceTabs();R.draw();log(`VPORT ${count}: tiled viewport layout created`)
}
function addViewport(){
  const lay=R.getActiveLayout(),d=paperDims(),n=lay.viewports.length+1,m=Math.max(8,Math.min(18,d.w*.07,d.h*.07));
  const w=Math.max(35,d.w*.42),h=Math.max(35,d.h*.36),x=Math.min(d.w-w-m,m+(n-1)*8),y=Math.min(d.h-h-m,m+(n-1)*8);
  lay.viewports.push(makeViewport(Math.max(m,x),Math.max(m,y),w,h,'Viewport '+n,false));S.activeViewportIndex=lay.viewports.length-1;fitActiveViewportToModel();updateSpaceTabs();R.draw();log('VPORTADD: viewport added')
}
function deleteActiveViewport(){
  const lay=R.getActiveLayout();ensureDefaultViewport();if(lay.viewports.length<=1){log('VPORTDEL: keep at least one viewport');return}
  lay.viewports.splice(S.activeViewportIndex,1);S.activeViewportIndex=Math.max(0,Math.min(S.activeViewportIndex,lay.viewports.length-1));S.selectedViewportIndex=-1;S.viewportEdit=false;S.view=S.layoutView;updateSpaceTabs();R.draw();log('VPORTDEL: active viewport deleted')
}
function setActiveViewportLock(v){const vp=currentViewport();vp.locked=!!v;R.draw();log(`VPLOCK ${vp.locked?'ON':'OFF'}`)}
function setViewportFrame(v){S.plotSettings.viewportFrame=!!v;R.draw();log(`VPORTFRAME ${S.plotSettings.viewportFrame?'ON':'OFF'}`)}
function setActiveViewportScale(v){const n=parseFloat(v);if(!Number.isFinite(n)||n<=0){log(`VPSCALE ${currentViewport().view.s.toFixed(4)}. Use VPSCALE 1 or 0.5`);return}const vp=currentViewport();vp.view.s=Math.max(.001,Math.min(200,n));if(S.viewportEdit)S.view=vp.view;R.draw();log(`VPSCALE ${vp.view.s}`)}
function handleViewportCommand(args=[]){
  const a=String(args[0]||'').toUpperCase(),b=args[1];
  if(['2','3','4'].includes(a)){setViewportTiling(parseInt(a));return}
  if(['ADD','NEW','CREATE'].includes(a)){addViewport();return}
  if(['DEL','DELETE','REMOVE'].includes(a)){deleteActiveViewport();return}
  if(['LOCK','L'].includes(a)){setActiveViewportLock(!(String(b||'ON').toUpperCase()==='OFF'));return}
  if(['UNLOCK','U'].includes(a)){setActiveViewportLock(false);return}
  if(['SCALE','S'].includes(a)){setActiveViewportScale(b);return}
  if(['FRAME'].includes(a)){setViewportFrame(!['OFF','0','FALSE'].includes(String(b||'ON').toUpperCase()));return}
  resetDefaultViewport();fitActiveViewportToModel();
}
function layoutInfo(){const names=R.layoutNames();const details=names.map(n=>`${n}${n===S.layouts.current?'*':''}:${(S.layouts.items[n].viewports||[]).length}vp/${(S.layouts.items[n].layoutObjects||[]).length}lo`).join(' | ');log(`LAYOUTLIST: ${details}`)}
function switchLayoutByName(name){syncActiveLayoutPaper();const key=sanitizeLayoutName(name);if(!S.layouts.items[key]){log('LAYOUT SET: not found. Use LAYOUT NEW '+key);return}S.layouts.current=key;applyActiveLayoutPaper();S.activeViewportIndex=0;ensureDefaultViewport();R.switchToLayoutSpace(true);log('LAYOUT SET: '+key)}
function handleLayoutCommand(args=[]){
  const a=String(args[0]||'').toUpperCase();
  if(!a){R.switchToLayoutSpace(true);return}
  if(['LIST','INFO','?'].includes(a)){layoutInfo();return}
  if(['NEW','CREATE'].includes(a)){syncActiveLayoutPaper();const key=sanitizeLayoutName(args[1]);S.layouts.items[key]={name:key,paper:clonePaperState(),viewports:[defaultViewport()],layoutObjects:[],titleFields:{...S.titleBlockDefaults,sheet:key+'-01'}};S.layouts.current=key;applyActiveLayoutPaper();S.activeViewportIndex=0;R.switchToLayoutSpace(true);log('LAYOUT NEW: '+key);return}
  if(['SET','GO','CURRENT'].includes(a)){switchLayoutByName(args[1]);return}
  if(['DUP','DUPLICATE','COPY'].includes(a)){syncActiveLayoutPaper();const key=sanitizeLayoutName(args[1]||((S.layouts.current||'Layout')+'_copy'));S.layouts.items[key]=JSON.parse(JSON.stringify(R.getActiveLayout()));S.layouts.items[key].name=key;S.layouts.current=key;applyActiveLayoutPaper();S.activeViewportIndex=0;R.switchToLayoutSpace(true);log('LAYOUT DUP: '+key);return}
  if(['RENAME','REN'].includes(a)){const key=sanitizeLayoutName(args[1]);if(!key){log('LAYOUT RENAME: enter new name');return}syncActiveLayoutPaper();S.layouts.items[key]=R.getActiveLayout();S.layouts.items[key].name=key;delete S.layouts.items[S.layouts.current];S.layouts.current=key;updateSpaceTabs();R.draw();log('LAYOUT RENAME: '+key);return}
  if(['DELETE','DEL'].includes(a)){const names=R.layoutNames();if(names.length<=1){log('LAYOUT DELETE: keep at least one layout');return}const old=S.layouts.current;delete S.layouts.items[old];S.layouts.current=R.layoutNames()[0];applyActiveLayoutPaper();S.activeViewportIndex=0;R.switchToLayoutSpace(true);log('LAYOUT DELETE: '+old);return}
  switchLayoutByName(args[0]);
}

function colorToRgbValue(c){
  c=String(c||'').trim();
  if(c.toUpperCase()==='BYLAYER')c=resolveColor(c);
  if(namedColors[c.toUpperCase()])c=namedColors[c.toUpperCase()];
  const hex=c.match(/^#?([0-9a-f]{6})$/i);
  if(hex){const n=parseInt(hex[1],16);return {r:(n>>16)&255,g:(n>>8)&255,b:n&255}}
  const rgb=c.match(/rgba?\(([^)]+)\)/i);
  if(rgb){const a=rgb[1].split(',').map(x=>parseFloat(x));return {r:Math.max(0,Math.min(255,a[0]||0)),g:Math.max(0,Math.min(255,a[1]||0)),b:Math.max(0,Math.min(255,a[2]||0))}}
  return {r:255,g:255,b:255};
}
function rgbHex(r,g,b){const h=n=>Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,'0');return '#'+h(r)+h(g)+h(b)}
function grayFromColor(c){const v=colorToRgbValue(c),g=v.r*.299+v.g*.587+v.b*.114;return rgbHex(g,g,g)}
function plotStrokeColor(o){
  const col=objectColor(o);
  const mode=String(S.plotStyle.mode||'COLOR').toUpperCase();
  if(S.plotStyle.monochrome||mode==='MONO'||mode==='MONOCHROME')return (S.paper.bg==='#ffffff'||S.paper.bg==='transparent')?'#000000':'#ffffff';
  if(S.plotStyle.grayscale||mode==='GRAY'||mode==='GREY'||mode==='GRAYSCALE')return grayFromColor(col);
  return col;
}
function plotLineweight(o,s){
  const scale=Number.isFinite(S.plotStyle.lineweightScale)?S.plotStyle.lineweightScale:1;
  const minlw=Number.isFinite(S.plotStyle.minLineweight)?S.plotStyle.minLineweight:0.12;
  let lw=R.resolveLineweight(o)*scale*s;
  if(S.plotStyle.hairline)lw=Math.max(.5,0.08*s);
  return Math.max(.5,minlw*s,lw);
}
function plotStyleSummary(){return `${S.plotStyle.mode||'COLOR'} / ${S.plotStyle.profile||'SCREEN'} / lw×${S.plotStyle.lineweightScale} / min ${S.plotStyle.minLineweight}mm / hairline ${S.plotStyle.hairline?'ON':'OFF'}`}
function handlePlotStyle(args=[]){
  const a=String(args[0]||'INFO').toUpperCase(),b=args[1];
  if(['INFO','?','LIST'].includes(a)){showHelpPanel('iCAD V0.98 Plot Style',[
    {heading:'Current Plot Style',lines:[plotStyleSummary(),`Viewport frame: ${S.plotSettings.viewportFrame?'ON':'OFF'}`,`Crop marks: ${S.plotSettings.cropMarks?'ON':'OFF'}`,`Registration marks: ${S.plotSettings.registrationMarks?'ON':'OFF'}`]},
    {heading:'Commands',lines:['`PLOTSTYLE COLOR` original object / layer colors.','`PLOTSTYLE MONO` black/white construction export.','`PLOTSTYLE GRAY` grayscale export.','`PLOTSTYLE HAIRLINE ON / OFF` force thin technical line output.','`PLOTSTYLE LWSCALE 0.75` scale lineweights for print.','`PLOTSTYLE MINLW 0.12` set minimum plotted lineweight in mm.','`PLOTSTYLE RESET` restore safe defaults.']}
  ]);log('PLOTSTYLE: '+plotStyleSummary());return}
  if(['COLOR','COLOUR'].includes(a)){S.plotStyle.mode='COLOR';S.plotStyle.monochrome=false;S.plotStyle.grayscale=false;S.plotStyle.hairline=false;S.plotStyle.profile='COLOR';R.draw();log('PLOTSTYLE COLOR');return}
  if(['MONO','BLACK','MONOCHROME','BW'].includes(a)){S.plotStyle.mode='MONO';S.plotStyle.monochrome=true;S.plotStyle.grayscale=false;S.plotStyle.profile='MONO';R.draw();log('PLOTSTYLE MONO: export strokes become black/white');return}
  if(['GRAY','GREY','GRAYSCALE','GREYSCALE'].includes(a)){S.plotStyle.mode='GRAY';S.plotStyle.monochrome=false;S.plotStyle.grayscale=true;S.plotStyle.profile='GRAY';R.draw();log('PLOTSTYLE GRAY: export strokes become grayscale');return}
  if(['HAIRLINE','HAIR'].includes(a)){S.plotStyle.hairline=boolFromArg(b,!S.plotStyle.hairline);R.draw();log(`PLOTSTYLE HAIRLINE ${S.plotStyle.hairline?'ON':'OFF'}`);return}
  if(['LWSCALE','LINEWEIGHTSCALE','SCALE'].includes(a)){const n=parseFloat(b);if(!Number.isFinite(n)||n<=0){log(`PLOTSTYLE LWSCALE current ${S.plotStyle.lineweightScale}`);return}S.plotStyle.lineweightScale=Math.max(.05,Math.min(20,n));R.draw();log(`PLOTSTYLE LWSCALE ${S.plotStyle.lineweightScale}`);return}
  if(['MINLW','MINLINEWEIGHT','MIN'].includes(a)){const n=parseFloat(b);if(!Number.isFinite(n)||n<0){log(`PLOTSTYLE MINLW current ${S.plotStyle.minLineweight}mm`);return}S.plotStyle.minLineweight=Math.max(0,Math.min(5,n));R.draw();log(`PLOTSTYLE MINLW ${S.plotStyle.minLineweight}mm`);return}
  if(['INK','INKLIMIT'].includes(a)){const n=parseFloat(b);if(!Number.isFinite(n)||n<=0){log(`PLOTSTYLE INKLIMIT current ${S.plotStyle.inkLimit}%`);return}S.plotStyle.inkLimit=Math.max(10,Math.min(400,n));log(`PLOTSTYLE INKLIMIT ${S.plotStyle.inkLimit}%`);return}
  if(['RESET','DEFAULT'].includes(a)){S.plotStyle={mode:'COLOR',profile:'SCREEN',monochrome:false,grayscale:false,hairline:false,minLineweight:0.12,lineweightScale:1,inkLimit:100,strokeOverprint:false};R.draw();log('PLOTSTYLE RESET');return}
  log('PLOTSTYLE: use COLOR / MONO / GRAY / HAIRLINE / LWSCALE / MINLW / RESET');
}
function layerObjectCounts(){const counts={};S.objects.forEach(o=>{const l=ensureObjectLayer(o);counts[l]=(counts[l]||0)+1});currentLayoutObjects().forEach(o=>{const l=ensureObjectLayer(o);counts[l]=(counts[l]||0)+1});return counts}
function layerManagerPanel(){
  const counts=layerObjectCounts();
  const rows=Object.keys(S.layers.items).sort().map(k=>{const l=S.layers.items[k];return `\`${k}\` color ${l.color||'#fff'} / ${l.visible===false?'OFF':'ON'} / ${l.locked?'LOCK':'UNLOCK'} / ${counts[k]||0} obj`});
  showHelpPanel('iCAD V0.98 Layer Manager',[
    {heading:'Current Layer',lines:[`Current: ${S.layers.current}`,`Active edit target: ${activeSelectionLabel()}`,`Model objects: ${S.objects.length}`,`Layout objects: ${currentLayoutObjects().length}`]},
    {heading:'Layers',lines:rows.length?rows:['No layers']},
    {heading:'Commands',lines:['`LAYER NEW name` 建立並切換圖層。','`LAYER COLOR name RED` 設定圖層顏色。','`LAYER LOCK name` / `LAYER UNLOCK name` 鎖定或解鎖。','`LAYER OFF name` / `LAYER ON name` 隱藏或顯示。','`SELECTLAYER DIM` 選取目前編輯空間中該圖層的物件。','`LAYERQA` 檢查圖層狀態。']}
  ]);
  log('LAYMAN: Layer Manager panel opened');
}
function layerQaStatus(){
  const counts=layerObjectCounts(), names=Object.keys(S.layers.items), off=names.filter(k=>S.layers.items[k].visible===false), locked=names.filter(k=>S.layers.items[k].locked), empty=names.filter(k=>!counts[k]&&k!=='0');
  log(`LAYERQA V0.98: layers ${names.length}, current ${S.layers.current}, off ${off.length?off.join('/'):'none'}, locked ${locked.length?locked.join('/'):'none'}, empty ${empty.length?empty.join('/'):'none'}`)
}
function selectByLayer(name){
  const target=String(name||S.layers.current||'0').trim().toUpperCase();
  const arr=activeEditObjects(); S.selected.clear();
  arr.forEach((o,i)=>{if(ensureObjectLayer(o).toUpperCase()===target)S.selected.add(i)});
  R.draw(); log(`SELECTLAYER ${target}: ${S.selected.size} ${activeSelectionLabel()}(s) selected`);
}
function objectListPanel(){
  const arr=activeEditObjects();
  const lines=arr.slice(0,35).map((o,i)=>{const b=R.bbox(o);return `#${i} ${o.type} / layer ${ensureObjectLayer(o)} / ${objectColor(o)} / bbox ${dimFmt(b.minx)},${dimFmt(b.miny)}-${dimFmt(b.maxx)},${dimFmt(b.maxy)}${S.selected.has(i)?' / SELECTED':''}`});
  showHelpPanel('iCAD V0.98 Object List',[
    {heading:'Active Object List',lines:lines.length?lines:['No active objects in this edit space.']},
    {heading:'Scope',lines:[`Space: ${spaceLabel()}`,`List target: ${isLayoutObjectEditing()?'Layout objects':'Model objects'}`,`Total shown: ${Math.min(35,arr.length)} / ${arr.length}`]}
  ]);
  log('OBJECTLIST: panel opened');
}
function sheetReportPanel(){
  syncActiveLayoutPaper();
  const lines=R.layoutNames().map(n=>{const lay=S.layouts.items[n],pp=lay.paper||S.paper;const d=(pp.orientation==='LANDSCAPE'&&pp.h>pp.w)?{w:pp.h,h:pp.w}:{w:pp.w,h:pp.h};return `\`${n}\` ${pp.name||'Paper'} ${pp.orientation||'PORTRAIT'} ${d.w}×${d.h}mm / ${(lay.viewports||[]).length} vp / ${(lay.layoutObjects||[]).length} paper obj`});
  showHelpPanel('iCAD V0.98 Sheet Report',[
    {heading:'Layouts',lines},
    {heading:'Plot',lines:[`Preset: ${plotStyleSummary()}`,`Paper bg: ${S.paper.bg}`,`DPI: ${S.paper.dpi}`,`Bleed: ${S.paper.bleed}mm`, `Viewport frame: ${S.plotSettings.viewportFrame?'ON':'OFF'}`,`Crop / Reg: ${S.plotSettings.cropMarks?'ON':'OFF'} / ${S.plotSettings.registrationMarks?'ON':'OFF'}`]},
    {heading:'Export',lines:['`PLOTQA` 檢查目前 Layout。','`PNGALL300` 逐張輸出所有 Layout 的 PNG。','`PLOTSTYLE MONO` 或 `PLOTSTYLE GRAY` 可在不改原物件色彩下套用輸出樣式。']}
  ]);
  log('SHEETREPORT: panel opened');
}
function duplicateKey(o){
  if(!o)return null; const q=n=>Math.round(Number(n||0)*1000)/1000;
  if(o.type==='line'){const a=[q(o.a.x),q(o.a.y)],b=[q(o.b.x),q(o.b.y)],s1=a.join(','),s2=b.join(',');return 'line:'+[s1,s2].sort().join('|')}
  if(o.type==='rect')return `rect:${q(Math.min(o.a.x,o.b.x))},${q(Math.min(o.a.y,o.b.y))},${q(Math.max(o.a.x,o.b.x))},${q(Math.max(o.a.y,o.b.y))}`;
  if(o.type==='circle')return `circle:${q(o.c.x)},${q(o.c.y)},${q(o.r)}`;
  if(o.type==='text'||o.type==='mtext')return `${o.type}:${q(o.p.x)},${q(o.p.y)}:${String(o.text||'')}`;
  return null;
}
function overkillDuplicates(){
  const arr=activeEditObjects(),seen=new Map(),remove=[];
  arr.forEach((o,i)=>{const k=duplicateKey(o);if(!k)return;if(seen.has(k))remove.push(i);else seen.set(k,i)});
  for(const i of remove.reverse())arr.splice(i,1);
  S.selected.clear();R.draw();log(`OVERKILL V0.98: removed ${remove.length} duplicate ${activeSelectionLabel()}(s)`)
}
function exportAllLayoutsPNG(dpi=300){
  dpi=Number.isFinite(dpi)?dpi:300;
  syncActiveLayoutPaper(); const old=S.layouts.current; let count=0;
  for(const name of R.layoutNames()){
    S.layouts.current=name; applyActiveLayoutPaper(); ensureDefaultViewport(); const r=paperRasterCanvas(dpi,{includeBleed:false}); if(!r)continue;
    const a=document.createElement('a'); a.href=r.canvas.toDataURL('image/png'); a.download=`iCAD_${name}_${S.paper.name}_${S.paper.orientation}_trim_${r.spec.dpi}dpi_${r.spec.pxW}x${r.spec.pxH}.png`; document.body.appendChild(a); a.click(); a.remove(); count++;
  }
  S.layouts.current=old; applyActiveLayoutPaper(); updateSpaceTabs(); R.draw(); log(`PNGALL${dpi}: exported ${count} layout PNG file(s)`);
}


function argsToRest(args){return (args||[]).join(' ').trim()}
function managerHubPanel(){
  showHelpPanel('iCAD V0.98 Manager Hub',[
    {heading:'Core Managers',lines:['`LAYMAN` Layer Manager。','`PROPMAN` Property Manager。','`LMAN` Layout Manager。','`TEXTSTYLE` Text Style Manager。','`DIMSTYLE` Dimension Style Manager。','`TITLETEMPLATE` Title Block Template Manager。','`SHEETSET` Sheet Set Manager。']},
    {heading:'CAD Core QA',lines:['`GEOMQA` 幾何檢查。','`GEOMREPAIR` 修復零長度與無效物件。','`JOINALL` 合併端點相接的線段。','`CLOSEGAPS 1` 關閉小間隙。','`POLYSIMPLIFY` 清理 polyline 重複與共線點。','`PREFLIGHT` 輸出前完整檢查。']},
    {heading:'Direct Editing',lines:['`MODELGRIPQA` 檢查 Model grip editing。','`GRIPMODE MODEL ON/OFF` 控制 Model grips。','Layout 與 Viewport grips 延續 V0.70，可直接拖曳紙空間物件與 viewport frame。']},
    {heading:'Batch Output',lines:['`SHEETREPORT` 查看 Layout 報告。','`BATCHQA` 檢查多 Layout 批次輸出。','`PNGALL300` 批次輸出所有 Layout。','`EXPORTMANIFEST` 匯出 JSON manifest。']}
  ]);
  log('MANAGER V0.98: hub opened');
}
function propertyManagerPanel(){
  const sel=activeSelectedObjects();
  const rows=sel.slice(0,20).map((o,i)=>`#${i+1} ${o.type} / layer ${ensureObjectLayer(o)} / color ${o.color||'BYLAYER'} → ${objectColor(o)} / lw ${o.lw||'BYLAYER'} / lt ${o.linetype||'BYLAYER'}`);
  showHelpPanel('iCAD V0.98 Property Manager',[
    {heading:'Current Properties',lines:[`Layer: ${S.layers.current}`,`Color: ${S.state.color}`,`Lineweight: ${S.state.lw}`,`Linetype: ${S.state.linetype}`,`Fill: ${S.state.fill}`,`Text: ${S.state.textFont} / ${S.state.textSize} / ${S.state.textAlign}`]},
    {heading:'Selection',lines:rows.length?rows:['No selected object. Use SELECT, then PROPMAN.']},
    {heading:'Commands',lines:['`COLOR RED` / `COLOR #336699` / `COLOR BYLAYER`。','`LW 2` / `LT DASHED` 設定目前性質。','`APPLYPROP` 套到選取物件。','`MATCHPROP` 複製性質。','`FILL #cfe2f3` / `NOFILL` 管理填色。']}
  ]);
  log('PROPMAN: Property Manager panel opened');
}
function handleTextStyle(args=[],rest=''){
  const a=String(args[0]||'INFO').toUpperCase();
  if(['INFO','LIST','?'].includes(a)){
    const rows=Object.keys(S.textStyles.items).map(k=>{const s=S.textStyles.items[k];return `\`${k}\` font ${s.font} / size ${s.size} / align ${s.align}${k===S.textStyles.current?' / CURRENT':''}`});
    showHelpPanel('iCAD V0.98 Text Style Manager',[{heading:'Text Styles',lines:rows},{heading:'Commands',lines:['`TEXTSTYLE SET Title` 套用文字樣式。','`TEXTSTYLE NEW Label Arial 18 left` 新增樣式。','`TEXTSTYLE UPDATE Standard` 以目前文字設定更新樣式。','`TEXTSIZE 18` / `TEXTFONT Arial` / `TEXTALIGN CENTER` 仍可直接操作。']}]);
    log(`TEXTSTYLE current ${S.textStyles.current}`);return;
  }
  if(['SET','CURRENT','USE'].includes(a)){
    const name=args[1]||S.textStyles.current, s=S.textStyles.items[name]||S.textStyles.items[String(name).toLowerCase()]||null;
    if(!s){log('TEXTSTYLE SET: style not found');return}
    S.textStyles.current=s.name;S.state.textFont=s.font;S.state.textSize=s.size;S.state.textAlign=s.align;log(`TEXTSTYLE SET ${s.name}`);return;
  }
  if(['NEW','CREATE'].includes(a)){
    const name=args[1]||prompt('Text style name','Label'); if(!name){log('TEXTSTYLE NEW: enter name');return}
    const font=args[2]||S.state.textFont||'Arial', size=parseFloat(args[3]||S.state.textSize||22), align=(args[4]||S.state.textAlign||'left').toLowerCase();
    S.textStyles.items[name]={name,font,size:Number.isFinite(size)?size:22,align:['left','center','right'].includes(align)?align:'left'}; S.textStyles.current=name;
    S.state.textFont=font;S.state.textSize=S.textStyles.items[name].size;S.state.textAlign=S.textStyles.items[name].align;log(`TEXTSTYLE NEW ${name}`);return;
  }
  if(['UPDATE','SAVE'].includes(a)){
    const name=args[1]||S.textStyles.current||'Standard';S.textStyles.items[name]={name,font:S.state.textFont||'Arial',size:S.state.textSize||22,align:S.state.textAlign||'left'};S.textStyles.current=name;log(`TEXTSTYLE UPDATE ${name}`);return;
  }
  log('TEXTSTYLE: use LIST / SET name / NEW name font size align / UPDATE name');
}
function handleDimStyle(args=[],rest=''){
  const a=String(args[0]||'INFO').toUpperCase();
  if(['INFO','LIST','?'].includes(a)){
    const rows=Object.keys(S.dimStyles.items).map(k=>{const s=S.dimStyles.items[k];return `\`${k}\` precision ${s.precision} / text ${s.textSize} / arrow ${s.arrowSize} / color ${s.color}${k===S.dimStyles.current?' / CURRENT':''}`});
    showHelpPanel('iCAD V0.98 Dimension Style Manager',[{heading:'DimStyles',lines:rows},{heading:'Commands',lines:['`DIMSTYLE SET Poster` 套用標註樣式。','`DIMSTYLE NEW Detail 3 12 4` 新增 precision/text/arrow 樣式。','`DIMSTYLE UPDATE Standard` 以目前標註設定更新。','`DIMPREC 2` 仍可直接設定標註精度。']}]);
    log(`DIMSTYLE current ${S.dimStyles.current}`);return;
  }
  if(['SET','CURRENT','USE'].includes(a)){
    const name=args[1]||S.dimStyles.current, s=S.dimStyles.items[name]; if(!s){log('DIMSTYLE SET: style not found');return}
    S.dimStyles.current=s.name;S.state.dimPrecision=s.precision;S.state.textSize=s.textSize;S.state.color=s.color||S.state.color;log(`DIMSTYLE SET ${s.name}`);return;
  }
  if(['NEW','CREATE'].includes(a)){
    const name=args[1]||prompt('Dim style name','Detail');if(!name){log('DIMSTYLE NEW: enter name');return}
    const precision=parseInt(args[2]||S.state.dimPrecision||2), textSize=parseFloat(args[3]||S.state.textSize||22), arrowSize=parseFloat(args[4]||6);
    S.dimStyles.items[name]={name,precision:Number.isFinite(precision)?precision:2,textSize:Number.isFinite(textSize)?textSize:22,arrowSize:Number.isFinite(arrowSize)?arrowSize:6,color:S.state.color||'BYLAYER'};S.dimStyles.current=name;S.state.dimPrecision=S.dimStyles.items[name].precision;S.state.textSize=S.dimStyles.items[name].textSize;log(`DIMSTYLE NEW ${name}`);return;
  }
  if(['UPDATE','SAVE'].includes(a)){
    const name=args[1]||S.dimStyles.current||'Standard';S.dimStyles.items[name]={name,precision:S.state.dimPrecision??2,textSize:S.state.textSize||22,arrowSize:6,color:S.state.color||'BYLAYER'};S.dimStyles.current=name;log(`DIMSTYLE UPDATE ${name}`);return;
  }
  log('DIMSTYLE: use LIST / SET name / NEW name precision textSize arrowSize / UPDATE name');
}
function titleTemplateManager(args=[],rest=''){
  const a=String(args[0]||'INFO').toUpperCase();
  if(['INFO','LIST','?'].includes(a)){
    showHelpPanel('iCAD V0.98 Title Block Template',[{heading:'Current Fields',lines:Object.keys(S.titleBlockDefaults).map(k=>`${k}: ${S.titleBlockDefaults[k]}`)},{heading:'Commands',lines:['`TITLEFIELDS PROJECT My Project` 設定欄位。','`TITLEBLOCK` 建立 field-aware title block。','`TBUPDATE` 更新既有 title block 文字。','`TITLETEMPLATE RESET` 重設預設欄位。']}]);
    log('TITLETEMPLATE: field template panel opened');return;
  }
  if(['RESET','DEFAULT'].includes(a)){S.titleBlockDefaults={project:'PROJECT',date:new Date().toISOString().slice(0,10),scale:'VIEWPORT',revision:'A',author:'iCAD',sheet:'A4-01',status:'PLOT READY'};log('TITLETEMPLATE RESET');return}
  log('TITLETEMPLATE: use INFO / RESET; edit fields with TITLEFIELDS');
}
function sheetSetPanel(args=[],rest=''){
  const a=String(args[0]||'INFO').toUpperCase();
  if(['NAME','TITLE'].includes(a)){S.sheetSet.name=args.slice(1).join(' ')||rest||S.sheetSet.name;log(`SHEETSET NAME ${S.sheetSet.name}`);return}
  if(['REV','REVISION'].includes(a)){S.sheetSet.revision=args[1]||S.sheetSet.revision;S.titleBlockDefaults.revision=S.sheetSet.revision;log(`SHEETSET REVISION ${S.sheetSet.revision}`);return}
  const rows=R.layoutNames().map((n,i)=>{const lay=S.layouts.items[n];return `${i+1}. ${n} / ${(lay.viewports||[]).length} viewport(s) / ${(lay.layoutObjects||[]).length} paper obj`});
  showHelpPanel('iCAD V0.98 Sheet Set Manager',[{heading:'Sheet Set',lines:[`Name: ${S.sheetSet.name}`,`Revision: ${S.sheetSet.revision}`,`Layouts: ${R.layoutNames().length}`]},{heading:'Sheets',lines:rows},{heading:'Commands',lines:['`SHEETSET NAME Project Name` 設定 sheet set 名稱。','`SHEETSET REVISION B` 更新 revision 並同步 Title Fields。','`SHEETREPORT` 顯示輸出報告。','`PNGALL300` 批次輸出所有 Layout。','`EXPORTMANIFEST` 匯出 manifest JSON。']}]);
  log('SHEETSET: panel opened');
}
function batchExportReport(){
  const rows=R.layoutNames().map(n=>{const lay=S.layouts.items[n],pp=lay.paper||S.paper;return `${n}: ${(lay.viewports||[]).length} viewport(s), ${(lay.layoutObjects||[]).length} layout obj, ${pp.name||S.paper.name} ${pp.orientation||S.paper.orientation}`});
  showHelpPanel('iCAD V0.98 Batch Export QA',[{heading:'Batch Targets',lines:rows},{heading:'Output Settings',lines:[`DPI ${S.paper.dpi}`,`Bleed ${S.paper.bleed}mm`,plotStyleSummary(),`Crop ${S.plotSettings.cropMarks?'ON':'OFF'} / Reg ${S.plotSettings.registrationMarks?'ON':'OFF'}`]},{heading:'Commands',lines:['`PNGALL300` export all layouts as trim PNG.','`PLOTPRESET PRESS` set press-ready guides.','`EXPORTMANIFEST` save sheet set manifest.']}]);
  log(`BATCHQA: ${R.layoutNames().length} layout(s), ready for PNGALL${S.paper.dpi||300}`);
}
function preflightReport(){
  const g=geometryReport(), off=Object.keys(S.layers.items).filter(k=>S.layers.items[k].visible===false), locked=Object.keys(S.layers.items).filter(k=>S.layers.items[k].locked), issues=[];
  if(g.invalid)issues.push(`${g.invalid} invalid object(s)`); if(g.zeroLen)issues.push(`${g.zeroLen} zero-length object(s)`); if(!R.getActiveLayout().viewports.length)issues.push('no viewport'); if(off.length)issues.push(`hidden layers: ${off.join('/')}`); if(S.plotSettings.cropMarks&&S.paper.bleed<2)issues.push('crop marks with low bleed');
  showHelpPanel('iCAD V0.98 Preflight QA',[{heading:'Result',lines:[issues.length?`Needs review: ${issues.join('; ')}`:'Ready: no critical issues detected.']},{heading:'Geometry',lines:[`Objects ${g.objects}`,`Lines ${g.lines}`,`Polylines ${g.plines}`,`Zero ${g.zeroLen}`,`Invalid ${g.invalid}`,`Join tolerance ${g.joinTolerance}`]},{heading:'Output',lines:[`Paper ${S.paper.name} ${S.paper.orientation}`,`DPI ${S.paper.dpi}`,`Bleed ${S.paper.bleed}mm`,plotStyleSummary()]},{heading:'Fix Commands',lines:['`GEOMREPAIR` remove invalid / zero-length objects.','`OVERKILL` remove duplicates.','`JOINALL` join connected linework.','`PLOTQA` check current layout.']}]);
  log(`PREFLIGHT V0.98: ${issues.length?issues.join('; '):'ready'}`);
}
function exportManifestJson(){
  syncActiveLayoutPaper();
  const manifest={app:'iCAD',version:'V0.98',createdAt:new Date().toISOString(),sheetSet: S.sheetSet,plotStyle: S.plotStyle,paper: S.paper,layouts:R.layoutNames().map(n=>{const lay=S.layouts.items[n],pp=lay.paper||S.paper;return {name:n,paper:pp.name,orientation:pp.orientation,viewports:(lay.viewports||[]).length,layoutObjects:(lay.layoutObjects||[]).length}})};
  downloadText('iCAD_manifest_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.json',JSON.stringify(manifest,null,2),'application/json');
  log('EXPORTMANIFEST: sheet set manifest downloaded');
}
function isBadPoint(p){return !p||!Number.isFinite(p.x)||!Number.isFinite(p.y)}
function isZeroObject(o,tol=geometryTolerance){
  if(!o)return true;
  if(o.type==='line'||o.type==='xline')return isBadPoint(o.a)||isBadPoint(o.b)||dist(o.a,o.b)<=tol;
  if(o.type==='rect'||o.type==='image'||o.type==='wipeout'||o.type==='table')return isBadPoint(o.a)||isBadPoint(o.b)||Math.abs(o.a.x-o.b.x)<=tol||Math.abs(o.a.y-o.b.y)<=tol;
  if(o.type==='circle')return isBadPoint(o.c)||!Number.isFinite(o.r)||o.r<=tol;
  if(o.type==='ellipse'||o.type==='ellipsearc')return isBadPoint(o.c)||Math.abs(o.rx||0)<=tol||Math.abs(o.ry||0)<=tol;
  if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region')return !(o.pts&&o.pts.length>=2);
  return false;
}
function simplifyPts(pts,tol=geometryTolerance){
  if(!Array.isArray(pts))return [];
  const out=[]; for(const p of pts){if(isBadPoint(p))continue;if(!out.length||dist(out[out.length-1],p)>tol)out.push(C.cloneObj(p));}
  let changed=true; while(changed&&out.length>2){changed=false; for(let i=1;i<out.length-1;i++){const a=out[i-1],b=out[i],c=out[i+1]; const area=Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)); const len=Math.max(tol,dist(a,c)); if(area/len<=tol){out.splice(i,1);changed=true;break}}}
  return out;
}
function simplifyObjectGeometry(o,tol=geometryTolerance){
  if(!o)return false; let changed=false;
  if(o.pts){const n=simplifyPts(o.pts,tol);changed=n.length!==o.pts.length;o.pts=n;}
  return changed;
}
function geometryRepair(all=false){
  const arr=activeEditObjects(); let removed=0, simplified=0;
  for(let i=arr.length-1;i>=0;i--){const o=arr[i]; if(isZeroObject(o,Math.max(geometryTolerance,.001))){arr.splice(i,1);removed++;continue} if(simplifyObjectGeometry(o,Math.max(geometryTolerance,.001)))simplified++;}
  S.selected.clear();R.draw();log(`GEOMREPAIR V0.98: removed ${removed}, simplified ${simplified} ${activeSelectionLabel()}(s)`);
}
function endpointNear(a,b,tol){return dist(a,b)<=tol}
function joinAllLines(tol){tol=Number.isFinite(tol)&&tol>0?tol:S.joinTolerance; const arr=activeEditObjects(); const used=new Set(); let made=0;
  for(let i=0;i<arr.length;i++){
    if(used.has(i)||!arr[i]||arr[i].type!=='line')continue; let pts=[C.cloneObj(arr[i].a),C.cloneObj(arr[i].b)]; used.add(i); let grown=true;
    while(grown){grown=false; for(let j=0;j<arr.length;j++){if(used.has(j)||!arr[j]||arr[j].type!=='line')continue; const l=arr[j];
      if(endpointNear(pts[pts.length-1],l.a,tol)){pts.push(C.cloneObj(l.b));used.add(j);grown=true;break}
      if(endpointNear(pts[pts.length-1],l.b,tol)){pts.push(C.cloneObj(l.a));used.add(j);grown=true;break}
      if(endpointNear(pts[0],l.b,tol)){pts.unshift(C.cloneObj(l.a));used.add(j);grown=true;break}
      if(endpointNear(pts[0],l.a,tol)){pts.unshift(C.cloneObj(l.b));used.add(j);grown=true;break}
    }}
    if(pts.length>2){arr[i]={...arr[i],type:'pline',pts:simplifyPts(pts,tol/10),closed:dist(pts[0],pts[pts.length-1])<=tol};made++;}
  }
  const remove=[...used].filter(i=>arr[i]&&arr[i].type==='line').sort((a,b)=>b-a); for(const i of remove){arr.splice(i,1)} S.selected.clear();R.draw();log(`JOINALL V0.98: made ${made} polyline(s), removed ${remove.length} source line(s), tol ${tol}`);
}
function closeGaps(tol){tol=Number.isFinite(tol)&&tol>0?tol:S.joinTolerance; const arr=activeEditObjects(); let fixed=0; arr.forEach(o=>{if(o&&o.pts&&o.pts.length>2&&dist(o.pts[0],o.pts[o.pts.length-1])<=tol){o.pts[o.pts.length-1]=C.cloneObj(o.pts[0]);o.closed=true;fixed++}}); R.draw();log(`CLOSEGAPS V0.98: closed ${fixed} near-closed polyline(s), tol ${tol}`)}
function simplifyPolylines(all=false){const arr=activeEditObjects();let n=0;arr.forEach((o,i)=>{if(o&&o.pts&&(all||S.selected.has(i)||!S.selected.size)){if(simplifyObjectGeometry(o,Math.max(geometryTolerance,.001)))n++}});R.draw();log(`POLYSIMPLIFY V0.98: simplified ${n} polyline-like object(s)`)}
function flattenDrawing(){const arr=activeEditObjects();let n=0;arr.forEach(o=>{if(!o)return;['a','b','c','m','p','v'].forEach(k=>{if(o[k]&&'z' in o[k]){delete o[k].z;n++}});if(Array.isArray(o.pts))o.pts.forEach(p=>{if(p&&'z' in p){delete p.z;n++}})});R.draw();log(`FLATTEN V0.98: removed ${n} z-value(s), drawing remains 2D`)}
function setGripMode(rest=''){
  const parts=String(rest||'').trim().split(/\s+/); const target=(parts[0]||'INFO').toUpperCase(), val=parts[1];
  if(['MODEL','M'].includes(target))S.gripSettings.model=boolFromArg(val,!S.gripSettings.model);
  else if(['LAYOUT','PAPER','L'].includes(target))S.gripSettings.layout=boolFromArg(val,!S.gripSettings.layout);
  else if(['VIEWPORT','VP','VPORT'].includes(target))S.gripSettings.viewport=boolFromArg(val,!S.gripSettings.viewport);
  else {log(`GRIPMODE model ${S.gripSettings.model?'ON':'OFF'}, layout ${S.gripSettings.layout?'ON':'OFF'}, viewport ${S.gripSettings.viewport?'ON':'OFF'}, hot ${S.gripSettings.hot}px`);return}
  R.draw();log(`GRIPMODE ${target} ${String(val||'').toUpperCase()||'TOGGLE'}`);
}

function setPlotPreview(v){S.plotSettings.preview=!!v;R.draw();log(`PLOTPREVIEW ${S.plotSettings.preview?'ON':'OFF'}`)}
function setCropMarks(v){S.plotSettings.cropMarks=!!v;R.draw();log(`CROPMARKS ${S.plotSettings.cropMarks?'ON':'OFF'}`)}
function setRegistrationMarks(v){S.plotSettings.registrationMarks=!!v;R.draw();log(`REGMARKS ${S.plotSettings.registrationMarks?'ON':'OFF'}`)}
function plotQaStatus(){
  ensureDefaultViewport();const d=paperDims(),lay=R.getActiveLayout(),vps=lay.viewports||[],issues=[];
  if(!vps.length)issues.push('no viewport');
  if(S.plotSettings.cropMarks&&(!S.paper.bleed||S.paper.bleed<2))issues.push('crop marks usually need bleed');
  if(S.objects.length&&!S.objects.some(R.isObjectVisible))issues.push('all objects hidden');
  const pxW=Math.round(d.w/25.4*(S.paper.dpi||300)),pxH=Math.round(d.h/25.4*(S.paper.dpi||300));
  log(`PLOTQA V0.98: layout ${S.layouts.current}, paper ${S.paper.name} ${d.w}x${d.h}mm, ${vps.length} viewport(s), ${currentLayoutObjects().length} layout object(s), frame ${S.plotSettings.viewportFrame?'ON':'OFF'}, crop ${S.plotSettings.cropMarks?'ON':'OFF'}, bg ${S.paper.bg}, plotStyle ${plotStyleSummary()}, PNG${S.paper.dpi||300} ${pxW}x${pxH}, ${issues.length?'issues '+issues.join('; '):'ready'}`)
}
function boolFromArg(arg,def=true){const a=String(arg||'').toUpperCase();if(['OFF','0','FALSE','NO'].includes(a))return false;if(['ON','1','TRUE','YES'].includes(a))return true;return def}


function getTitleFields(){const lay=R.getActiveLayout();if(!lay.titleFields)lay.titleFields={...S.titleBlockDefaults};lay.titleFields={...S.titleBlockDefaults,...lay.titleFields};return lay.titleFields}
function titleFieldsInfo(){const f=getTitleFields();log(`TITLEFIELDS ${S.layouts.current}: project=${f.project}, date=${f.date}, scale=${f.scale}, revision=${f.revision}, author=${f.author}, sheet=${f.sheet}, status=${f.status}`)}
function handleTitleFields(args=[],rest=''){
  const key=String(args[0]||'').toLowerCase();
  const aliases={proj:'project',project:'project',date:'date',scale:'scale',rev:'revision',revision:'revision',author:'author',sheet:'sheet',status:'status'};
  if(!key||['info','list','?'].includes(key)){titleFieldsInfo();return}
  const k=aliases[key];
  if(!k){log('TITLEFIELDS: use PROJECT / DATE / SCALE / REVISION / AUTHOR / SHEET / STATUS');return}
  const value=String(args.slice(1).join(' ')||prompt('Title field '+k,getTitleFields()[k]||'')||'').trim();
  if(!value){log('TITLEFIELDS: unchanged');return}
  getTitleFields()[k]=value;
  updateTitleBlockObjects(false);
  log(`TITLEFIELDS ${k.toUpperCase()} = ${value}`);
}
function titleTextForField(field){const f=getTitleFields();return f[field]||S.titleBlockDefaults[field]||''}
function updateTitleBlockObjects(verbose=true){
  const arr=currentLayoutObjects();let n=0;
  arr.forEach(o=>{if(o&&o.titleField){o.text=titleTextForField(o.titleField);n++}});
  R.draw(); if(verbose)log(`TBUPDATE: ${n} title block field object(s) refreshed`);
}
function startPaperImageAttach(){
  R.switchToLayoutSpace();
  R.setMode('IMAGEATTACH');
  log(S.bitmapPendingData?'PAPERIMAGE: specify first paper-space corner':'PAPERIMAGE: choose bitmap / logo, then place on Layout');
  if(!S.bitmapPendingData)setTimeout(()=>bitmapFile?.click(),0);
}
function cycleViewport(){const lay=R.getActiveLayout();ensureDefaultViewport();S.activeViewportIndex=(S.activeViewportIndex+1)%lay.viewports.length;R.draw();log(`VPCYCLE: active viewport ${S.activeViewportIndex+1}/${lay.viewports.length}`)}
function selectViewport(n){const lay=R.getActiveLayout();ensureDefaultViewport();if(!Number.isFinite(n)||n<1||n>lay.viewports.length){log(`VPSELECT: use 1-${lay.viewports.length}`);return}S.activeViewportIndex=n-1;R.draw();log(`VPSELECT ${n}`)}
function gripQaStatus(){const arr=currentLayoutObjects(),vp=R.getActiveLayout().viewports.length;log(`GRIPQA V0.98: layout grips ready for ${arr.length} paper object(s); viewport frame grips ready for ${vp} viewport(s); drag selected object grip or viewport frame in Layout Space`)}

function layoutObjectsInfo(){const arr=currentLayoutObjects();const counts={};arr.forEach(o=>{counts[o.type]=(counts[o.type]||0)+1});const detail=Object.keys(counts).map(k=>`${k}:${counts[k]}`).join(' | ')||'empty';log(`LOBJECTS ${S.layouts.current}: ${arr.length} paper-space object(s) | ${detail}`)}
function clearLayoutObjects(){const arr=currentLayoutObjects();if(!arr.length){log('LAYOUTCLEAR: no paper-space objects');return}if(confirm(`Clear ${arr.length} Layout object(s) on ${S.layouts.current}?`)){arr.length=0;S.selected.clear();R.draw();log('LAYOUTCLEAR: paper-space objects cleared')}}
function addTitleBlock(label=''){
  if(S.currentSpace!=='LAYOUT')R.switchToLayoutSpace(true);const arr=currentLayoutObjects(),d=paperDims(),m=Math.max(6,S.paper.margin||10),h=Math.max(18,Math.min(32,d.h*.09)),y=d.h-m-h,x=m,w=Math.max(40,d.w-m*2),col=S.state.color||'BYLAYER';
  const f=getTitleFields(); if(label)f.project=String(label).trim();
  const line=(a,b)=>({type:'line',a,b,color:col,lw:S.state.lw,linetype:S.state.linetype,layer:'DIM'});
  const text=(field,p,size,align='left')=>({type:'text',p,text:titleTextForField(field),titleField:field,size,font:S.state.textFont||'Arial',align,color:col,lw:S.state.lw,layer:'DIM'});
  const objs=[
    {type:'rect',a:{x,y},b:{x:x+w,y:y+h},color:col,lw:S.state.lw,linetype:S.state.linetype,layer:'DIM',titleBlock:true},
    line({x:x+w*.58,y},{x:x+w*.58,y:y+h}),line({x:x+w*.78,y},{x:x+w*.78,y:y+h}),line({x:x+w*.58,y:y+h/2},{x:x+w,y:y+h/2}),
    text('project',{x:x+4,y:y+h*.42},Math.max(4,Math.min(9,h*.32))),
    text('sheet',{x:x+w*.60,y:y+h*.34},Math.max(3.5,Math.min(7,h*.25))),
    text('date',{x:x+w*.60,y:y+h*.78},Math.max(3.5,Math.min(7,h*.25))),
    text('scale',{x:x+w*.80,y:y+h*.34},Math.max(3.5,Math.min(7,h*.25))),
    text('revision',{x:x+w*.80,y:y+h*.58},Math.max(3.5,Math.min(7,h*.25))),
    text('status',{x:x+w*.80,y:y+h*.82},Math.max(3.5,Math.min(7,h*.25)))
  ];
  objs.forEach(o=>arr.push(R.applyDefaults({...o,paperSpace:true,layout:S.layouts.current,titleBlock:o.titleBlock||!!o.titleField})));
  S.selected.clear();for(let i=arr.length-objs.length;i<arr.length;i++)S.selected.add(i);R.draw();log(`TITLEBLOCK V0.98: ${objs.length} field-aware paper-space object(s) added`)
}
function addPlotStamp(label=''){
  if(S.currentSpace!=='LAYOUT')R.switchToLayoutSpace(true);const d=paperDims(),m=Math.max(4,S.paper.margin||8),txt=String(label||`iCAD ${S.paper.name} / ${S.paper.dpi}dpi / ${new Date().toISOString().slice(0,10)}`).trim();R.layoutPushObject({type:'text',p:{x:m,y:d.h-m},text:txt,size:Math.max(3.5,Math.min(7,(S.paper.margin||10)*.55)),font:S.state.textFont||'Arial',align:'left',color:S.state.color,lw:S.state.lw,linetype:S.state.linetype,layer:'DIM'});log('PLOTSTAMP: stamp added')
}
function applyPlotPreset(name){const key=String(name||'INFO').toUpperCase();if(['INFO','?'].includes(key)){log('PLOTPRESET: SCREEN / PRINT / PRESS / TRANSPARENT / PRESENTATION');return}S.plotStyle.profile=key;if(key==='SCREEN'){S.paper.dpi=150;S.plotSettings.cropMarks=false;S.plotSettings.registrationMarks=false;S.plotSettings.viewportFrame=true;S.paper.bg=S.paper.bg||'#000000'}else if(key==='PRINT'){S.paper.dpi=300;S.plotSettings.cropMarks=false;S.plotSettings.registrationMarks=false;S.plotSettings.viewportFrame=false;if(S.paper.bg==='transparent')S.paper.bg='#ffffff'}else if(key==='PRESS'){S.paper.dpi=300;S.paper.bleed=Math.max(3,S.paper.bleed||0);S.plotSettings.cropMarks=true;S.plotSettings.registrationMarks=true;S.plotSettings.viewportFrame=false;if(S.paper.bg==='transparent')S.paper.bg='#ffffff'}else if(key==='TRANSPARENT'){S.paper.bg='transparent';S.plotSettings.cropMarks=false;S.plotSettings.registrationMarks=false;S.plotSettings.viewportFrame=false}else if(key==='PRESENTATION'){S.paper.dpi=200;S.plotSettings.cropMarks=false;S.plotSettings.registrationMarks=false;S.plotSettings.viewportFrame=true}else{log('PLOTPRESET: use SCREEN / PRINT / PRESS / TRANSPARENT / PRESENTATION');return}syncActiveLayoutPaper();R.draw();log(`PLOTPRESET ${key}: dpi ${S.paper.dpi}, bg ${S.paper.bg}, crop ${S.plotSettings.cropMarks?'ON':'OFF'}, reg ${S.plotSettings.registrationMarks?'ON':'OFF'}, vpframe ${S.plotSettings.viewportFrame?'ON':'OFF'}`)}
function moveActiveViewport(dx,dy){const vp=currentViewport();if(!Number.isFinite(dx)||!Number.isFinite(dy)){log('VPMOVE: use VPMOVE dx dy, e.g. VPMOVE 5 0');return}vp.x+=dx;vp.y+=dy;R.draw();log(`VPMOVE ${dx}, ${dy}`)}
function sizeActiveViewport(w,h){const vp=currentViewport();if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0){log(`VPSIZE current ${vp.w.toFixed(1)} x ${vp.h.toFixed(1)}. Use VPSIZE width height`);return}vp.w=Math.max(8,w);vp.h=Math.max(8,h);R.draw();log(`VPSIZE ${vp.w} x ${vp.h}`)}
function fitViewportFrameToSafe(){const vp=currentViewport(),d=paperDims(),m=Math.max(0,S.paper.margin||0);vp.x=m;vp.y=m;vp.w=Math.max(8,d.w-m*2);vp.h=Math.max(8,d.h-m*2);fitActiveViewportToModel();R.draw();log('VPFITFRAME: viewport frame fitted to safe area')}
function layoutManagerInfo(){
  const lay=R.getActiveLayout(),names=R.layoutNames(),fields=getTitleFields();
  showHelpPanel('iCAD V0.98 Layout Manager / Sheet Report',[
    {heading:'Current Layout',lines:[`Layout: ${S.layouts.current}`,`Paper: ${S.paper.name} ${S.paper.orientation} ${paperDims().w}×${paperDims().h}mm`,`Viewports: ${(lay.viewports||[]).length} / Layout objects: ${(lay.layoutObjects||[]).length}`]},
    {heading:'Layouts',lines:names.map(n=>`\`${n===S.layouts.current?'* ':''}${n}\`  ${(S.layouts.items[n].viewports||[]).length} viewport(s), ${(S.layouts.items[n].layoutObjects||[]).length} object(s)`)},
    {heading:'Direct Editing',lines:['Drag a selected Layout object grip to reshape it.','Drag a Viewport frame edge or corner to resize it.','Use `GRIPQA` to confirm grip editing status.','Use `VPCYCLE` / `VPSELECT 2` to choose the active viewport.']},
    {heading:'Title Block Fields',lines:[`Project: ${fields.project}`,`Date: ${fields.date}`,`Scale: ${fields.scale}`,`Revision: ${fields.revision}`,`Author: ${fields.author}`,`Sheet: ${fields.sheet}`,`Status: ${fields.status}`,'`TITLEFIELDS PROJECT My Poster` changes a field.','`TBUPDATE` refreshes existing field-aware title blocks.']},
    {heading:'Paper Logo / Bitmap',lines:['`PAPERIMAGE` / `PAPERLOGO` attaches a bitmap directly in Layout Space.','Layout bitmap is saved with JSON and exported with PNG/JPG paper export.']}
  ]);
  log('LAYOUTMANAGER V0.98: panel opened')
}
function setPaperOrientation(o){S.paper.orientation=(String(o).toUpperCase()==='LANDSCAPE')?'LANDSCAPE':'PORTRAIT';syncActiveLayoutPaper();const lay=R.getActiveLayout();if(!lay.viewports.length||lay.viewports.every(v=>v.auto))lay.viewports=[defaultViewport()];paperInfo();R.draw()}
function setPaperBleed(v){
  if(v===undefined||v===''){log(`BLEED ${S.paper.bleed||0} mm`);return}
  let n=parseFloat(v);if(!Number.isFinite(n)||n<0){log('BLEED: enter 0 / 3 / 5 mm');return}
  S.paper.bleed=Math.min(100,n);syncActiveLayoutPaper();R.draw();log(`BLEED ${S.paper.bleed} mm`)
}
function setPaperMargin(v){
  if(v===undefined||v===''){log(`MARGIN ${S.paper.margin||0} mm`);return}
  let n=parseFloat(v);if(!Number.isFinite(n)||n<0){log('MARGIN: enter safe area in mm');return}
  S.paper.margin=Math.min(300,n);syncActiveLayoutPaper();R.draw();log(`MARGIN / SAFE AREA ${S.paper.margin} mm`)
}
function setPaperBackground(v){
  let s=String(v||'').trim();if(!s){log(`PAPERBG ${S.paper.bg||'#000000'}`);return}
  const u=s.toUpperCase();
  if(u==='TRANSPARENT'||u==='NONE')S.paper.bg='transparent';
  else if(u==='BLACK')S.paper.bg='#000000';
  else if(u==='WHITE')S.paper.bg='#ffffff';
  else S.paper.bg=s;
  syncActiveLayoutPaper();R.draw();log(`PAPERBG ${S.paper.bg}`)
}
function setPaperGrid(args){
  const a=(args[0]||'').toUpperCase();
  if(!a){log(`GRIDPAPER ${S.paper.gridVisible?'ON':'OFF'} ${S.paper.gridCols} x ${S.paper.gridRows}, gap ${S.paper.gridGap} mm`);return}
  if(['ON','1','TRUE'].includes(a)){S.paper.gridVisible=true;syncActiveLayoutPaper();R.draw();log('GRIDPAPER ON');return}
  if(['OFF','0','FALSE'].includes(a)){S.paper.gridVisible=false;syncActiveLayoutPaper();R.draw();log('GRIDPAPER OFF');return}
  let cols=parseInt(args[0]),rows=parseInt(args[1]),gap=parseFloat(args[2]||S.paper.gridGap||0);
  if(!Number.isFinite(cols)||!Number.isFinite(rows)||cols<1||rows<1){log('GRIDPAPER: use ON/OFF or cols rows gap, e.g. GRIDPAPER 6 8 5');return}
  S.paper.gridCols=Math.min(48,Math.max(1,cols));S.paper.gridRows=Math.min(48,Math.max(1,rows));S.paper.gridGap=Math.max(0,Math.min(100,Number.isFinite(gap)?gap:0));S.paper.gridVisible=true;syncActiveLayoutPaper();R.draw();
  log(`GRIDPAPER ${S.paper.gridCols} x ${S.paper.gridRows}, gap ${S.paper.gridGap} mm`)
}
function paperInfo(){const d=paperDims();const bleed=Math.max(0,S.paper.bleed||0), outW=d.w+bleed*2,outH=d.h+bleed*2;log(`PAPER ${S.paper.name} ${S.paper.orientation}: trim ${d.w} x ${d.h} mm | bleed ${bleed} | safe ${S.paper.margin||0} | ${Math.round(d.w/25.4*S.paper.dpi)} x ${Math.round(d.h/25.4*S.paper.dpi)} px @${S.paper.dpi}`)}
function drawGuideRect(x,y,w,h,stroke,dash,label){
  const a=layoutScr({x,y}),b=layoutScr({x:x+w,y:y+h});
  ctx.save();ctx.strokeStyle=stroke;ctx.lineWidth=1;if(dash)ctx.setLineDash(dash);ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);ctx.setLineDash([]);
  if(label){ctx.fillStyle=stroke.replace(/rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/,'rgba($1,$2,$3,.9)');ctx.font='12px Arial';ctx.fillText(label,a.x+6,a.y+16)}ctx.restore();
}
function drawPaperGrid(){
  if(!S.paper.gridVisible)return;
  const d=paperDims(), m=Math.max(0,S.paper.margin||0), gap=Math.max(0,S.paper.gridGap||0), cols=Math.max(1,S.paper.gridCols||1), rows=Math.max(1,S.paper.gridRows||1);
  const x0=m,y0=m,w=Math.max(1,d.w-2*m),h=Math.max(1,d.h-2*m), cw=(w-gap*(cols-1))/cols, rh=(h-gap*(rows-1))/rows;
  if(cw<=0||rh<=0)return;
  ctx.save();ctx.strokeStyle='rgba(102,174,234,.23)';ctx.lineWidth=1;ctx.setLineDash([2,5]);
  for(let c=0;c<cols;c++){for(let r=0;r<rows;r++){let x=x0+c*(cw+gap),y=y0+r*(rh+gap),a=layoutScr({x,y}),b=layoutScr({x:x+cw,y:y+rh});ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y)}}
  ctx.setLineDash([]);ctx.restore();
}
function drawPaperArtboard(){
  if(!S.paper.visible)return;
  const d=paperDims();
  const a=layoutScr({x:0,y:0}),b=layoutScr({x:d.w,y:d.h});
  const x0=Math.round(Math.min(a.x,b.x)),y0=Math.round(Math.min(a.y,b.y));
  const x1=Math.round(Math.max(a.x,b.x)),y1=Math.round(Math.max(a.y,b.y));
  const w=Math.max(1,x1-x0),h=Math.max(1,y1-y0);
  ctx.save();
  /* ACAD-like paper space: neutral workspace, crisp integer paper edge, shadow as a separate shape. */
  ctx.fillStyle='#8e8e8e';ctx.fillRect(0,0,S.W,S.H);
  ctx.fillStyle='rgba(0,0,0,.22)';ctx.fillRect(x0+2,y0+2,w,h);
  ctx.fillStyle='#ffffff';ctx.fillRect(x0,y0,w,h);
  ctx.lineWidth=1;ctx.strokeStyle='#d3d3d3';ctx.strokeRect(x0+.5,y0+.5,Math.max(0,w-1),Math.max(0,h-1));
  ctx.restore();
  drawPaperGrid();
}
function paperExportSpec(dpi=300,includeBleed=false){
  dpi=Math.max(36,Math.min(600,Number(dpi)||300));S.paper.dpi=dpi;
  const d=paperDims(), bleed=includeBleed?Math.max(0,S.paper.bleed||0):0, outW=d.w+bleed*2, outH=d.h+bleed*2;
  const pxW=Math.round(outW/25.4*dpi), pxH=Math.round(outH/25.4*dpi);
  return {dpi,d,bleed,outW,outH,pxW,pxH,origin:{x:-bleed,y:-bleed},scale:pxW/outW};
}
function parseRasterArgs(args){
  let includeBleed=S.paper.exportBleed||false,dpi=S.paper.dpi||300,transparent=false;
  for(const raw of args||[]){const a=String(raw).toUpperCase();const n=parseInt(a);if(Number.isFinite(n))dpi=n;if(['BLEED','FULL','WITHBLEED'].includes(a))includeBleed=true;if(['TRIM','NOBLEED'].includes(a))includeBleed=false;if(['TRANSPARENT','CLEAR'].includes(a))transparent=true}
  return {dpi,includeBleed,transparent};
}
function handlePaperPngCommand(args){const o=parseRasterArgs(args);exportPaperPNG(o.dpi,o)}
function handlePaperJpgCommand(args){const o=parseRasterArgs(args);exportPaperJPG(o.dpi,o)}
function measureAtPoint(p){
  if(!S.basePoint){S.basePoint=p;S.temp=null;log('MEASURE: specify second point');return}
  const a=S.basePoint,b=p,dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),ang=Math.atan2(dy,dx)*180/Math.PI;
  S.basePoint=null;S.temp=null;R.draw();
  log(`DIST ${d.toFixed(3)} | ΔX ${dx.toFixed(3)} | ΔY ${dy.toFixed(3)} | angle ${ang.toFixed(2)}°`);
}
function polygonArea(pts){let a=0;for(let i=0;i<pts.length;i++){let p=pts[i],q=pts[(i+1)%pts.length];a+=p.x*q.y-q.x*p.y}return a/2}
function areaAtPoint(p){let i=C.hit(p);if(i<0){log('AREA: select closed polyline / rect / circle');return}let o=S.objects[i], area=null, peri=null;if(o.type==='rect'){let b=R.bbox(o);area=(b.maxx-b.minx)*(b.maxy-b.miny);peri=2*((b.maxx-b.minx)+(b.maxy-b.miny))}else if(o.type==='circle'){area=Math.PI*o.r*o.r;peri=2*Math.PI*o.r}else if(o.type==='pline'||o.type==='polygon'){let pts=o.pts||[];if(pts.length>2){area=Math.abs(polygonArea(pts));peri=0;for(let j=1;j<pts.length;j++)peri+=dist(pts[j-1],pts[j]);if(dist(pts[0],pts[pts.length-1])>1e-6)peri+=dist(pts[0],pts[pts.length-1])}}if(area===null){log('AREA: unsupported object');return}S.selected.clear();S.selected.add(i);R.draw();log(`AREA ${area.toFixed(3)} | perimeter ${peri.toFixed(3)}`)}
function renderPaperObject(rc,o,s,origin={x:0,y:0}){
  if(!R.isObjectVisible(o))return;
  R.applyDefaults(o); const col=plotStrokeColor(o), lw=plotLineweight(o,s);
  function P(p){return {x:(p.x-origin.x)*s,y:(p.y-origin.y)*s}}
  function maybeFill(){if(f1HasFill(o)){rc.save();f1SetCanvasFill(rc,o,R.bbox(o),P);rc.fill();rc.restore();}}
  rc.save();rc.strokeStyle=col;rc.fillStyle=col;rc.lineWidth=lw;applyLineType(rc,o,s);rc.beginPath();
  if(R.isObjectLocked(o)){rc.globalAlpha=.55;rc.setLineDash([6,4])}
  if(o.type==='line'){let a=P(o.a),b=P(o.b);rc.moveTo(a.x,a.y);rc.lineTo(b.x,b.y);rc.stroke()}else if(o.type==='xline'){let a=P(o.a),b=P(o.b),dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy)||1,M=Math.max(rc.canvas?.width||1000,rc.canvas?.height||1000)*2;dx/=L;dy/=L;rc.moveTo(a.x-dx*M,a.y-dy*M);rc.lineTo(a.x+dx*M,a.y+dy*M);rc.stroke()}
  else if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){let pts=o.pts||[];if(pts.length){let p0=P(pts[0]);rc.moveTo(p0.x,p0.y);for(let i=1;i<pts.length;i++){let p=P(pts[i]);rc.lineTo(p.x,p.y)}if(o.type==='polygon'||o.closed||o.fillColor||o.fill){rc.closePath();maybeFill()}rc.stroke()}}
  else if(o.type==='block'){for(const child of R.blockWorldObjects(o))R.renderPaperObject(rc,child,s,origin)}
  else if(o.type==='image'){let a=P(o.a),b=P(o.b),x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),w=Math.abs(b.x-a.x),h=Math.abs(b.y-a.y);const img=bitmapImage(o.src);if(img&&img.complete&&img.naturalWidth){rc.save();rc.globalAlpha=Number.isFinite(o.opacity)?o.opacity:S.bitmapDefaultOpacity;rc.drawImage(img,x,y,w,h);rc.restore()}rc.strokeRect(x,y,w,h)}
  else if(o.type==='table'){let a=P(o.a),b=P(o.b),cols=Math.max(1,Math.floor(Number(o.cols)||3)),rows=Math.max(1,Math.floor(Number(o.rows)||3)),minx=Math.min(a.x,b.x),maxx=Math.max(a.x,b.x),miny=Math.min(a.y,b.y),maxy=Math.max(a.y,b.y);rc.beginPath();for(let i=0;i<=cols;i++){const x=minx+(maxx-minx)*i/cols;rc.moveTo(x,miny);rc.lineTo(x,maxy)}for(let j=0;j<=rows;j++){const y=miny+(maxy-miny)*j/rows;rc.moveTo(minx,y);rc.lineTo(maxx,y)}rc.stroke()} else if(o.type==='rect'||o.type==='wipeout'){let a=P(o.a),b=P(o.b),x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),w=Math.abs(b.x-a.x),h=Math.abs(b.y-a.y);rc.beginPath();rc.rect(x,y,w,h);maybeFill();rc.stroke()}
  else if(o.type==='circle'){let c=P(o.c);rc.arc(c.x,c.y,o.r*s,0,Math.PI*2);maybeFill();rc.stroke()}
  else if(o.type==='ellipse'||o.type==='ellipsearc'){let c=P(o.c);rc.ellipse(c.x,c.y,Math.abs(o.rx)*s,Math.abs(o.ry)*s,0,0,Math.PI*2);maybeFill();rc.stroke()}
  else if(o.type==='arc'){let ad=arcData(o);if(ad){let c=P(ad.c);rc.arc(c.x,c.y,ad.r*s,ad.aa,ad.ba,!ad.ccw);rc.stroke()}else{let a=P(o.a),m=P(o.m),b=P(o.b);rc.moveTo(a.x,a.y);rc.lineTo(m.x,m.y);rc.lineTo(b.x,b.y);rc.stroke()}}
  else if(o.type==='point'){let p=P(o.p),r=4;rc.moveTo(p.x-r,p.y);rc.lineTo(p.x+r,p.y);rc.moveTo(p.x,p.y-r);rc.lineTo(p.x,p.y+r);rc.stroke()}
  else if(o.type==='text'||o.type==='mtext'){let p=P(o.p),sz=(o.size||S.state.textSize||22)*s;rc.font=`${sz}px ${o.font||S.state.textFont||'Arial'}`;rc.textAlign=o.align||S.state.textAlign||'left';String(o.text||'TEXT').split('\n').forEach((line,i)=>rc.fillText(line,p.x,p.y+i*sz*1.25));rc.textAlign='left'}
  else if(o.type==='dimension'){const sz=(o.size||S.state.textSize||22)*s,arrow=Math.max(4,Math.min(10,sz*.45));rc.font=`${sz}px ${o.font||S.state.textFont||'Arial'}`;if(o.dim==='linear'){const a=o.a,b=o.b,p=o.p||b,axis=o.axis||((Math.abs(b.x-a.x)>=Math.abs(b.y-a.y))?'H':'V');let A,B;if(axis==='H'){A=P({x:a.x,y:p.y});B=P({x:b.x,y:p.y});let SA=P(a),SB=P(b);rc.beginPath();rc.moveTo(SA.x,SA.y);rc.lineTo(A.x,A.y);rc.moveTo(SB.x,SB.y);rc.lineTo(B.x,B.y);rc.moveTo(A.x,A.y);rc.lineTo(B.x,B.y);rc.stroke();arrowHead(rc,A,B,arrow);arrowHead(rc,B,A,arrow);drawTextAt(rc,o.text||dimFmt(Math.abs(b.x-a.x)),{x:(A.x+B.x)/2,y:A.y-sz*.65},sz,col,'center',o.font||S.state.textFont)}else{A=P({x:p.x,y:a.y});B=P({x:p.x,y:b.y});let SA=P(a),SB=P(b);rc.beginPath();rc.moveTo(SA.x,SA.y);rc.lineTo(A.x,A.y);rc.moveTo(SB.x,SB.y);rc.lineTo(B.x,B.y);rc.moveTo(A.x,A.y);rc.lineTo(B.x,B.y);rc.stroke();arrowHead(rc,A,B,arrow);arrowHead(rc,B,A,arrow);drawTextAt(rc,o.text||dimFmt(Math.abs(b.y-a.y)),{x:A.x+sz*.65,y:(A.y+B.y)/2},sz,col,'center',o.font||S.state.textFont,-Math.PI/2)}}else if(o.dim==='aligned'){const a=o.a,b=o.b,p=o.p||b,u=perpUnit(a,b),off=(p.x-a.x)*u.nx+(p.y-a.y)*u.ny,d1={x:a.x+u.nx*off,y:a.y+u.ny*off},d2={x:b.x+u.nx*off,y:b.y+u.ny*off};let A=P(d1),B=P(d2),SA=P(a),SB=P(b);rc.beginPath();rc.moveTo(SA.x,SA.y);rc.lineTo(A.x,A.y);rc.moveTo(SB.x,SB.y);rc.lineTo(B.x,B.y);rc.moveTo(A.x,A.y);rc.lineTo(B.x,B.y);rc.stroke();arrowHead(rc,A,B,arrow);arrowHead(rc,B,A,arrow);drawTextAt(rc,o.text||dimFmt(u.l),{x:(A.x+B.x)/2,y:(A.y+B.y)/2-sz*.55},sz,col,'center',o.font||S.state.textFont,Math.atan2(B.y-A.y,B.x-A.x))}else if(o.dim==='radius'||o.dim==='diameter'){const c=o.c||o.a,r=o.r||dist(c,o.p||o.b),pp=o.p||{x:c.x+r,y:c.y},C=P(c),PP=P(pp);rc.beginPath();rc.moveTo(C.x,C.y);rc.lineTo(PP.x,PP.y);rc.stroke();arrowHead(rc,PP,C,arrow);drawTextAt(rc,o.text||(o.dim==='diameter'?`Ø${dimFmt(r*2)}`:`R${dimFmt(r)}`),{x:(C.x+PP.x)/2+sz*.25,y:(C.y+PP.y)/2-sz*.25},sz,col,'left',o.font||S.state.textFont)}else if(o.dim==='angle'){let b=R.dimensionBBox(o),a=P({x:b.minx,y:b.miny}),c=P({x:b.maxx,y:b.maxy});rc.setLineDash([4,4]);rc.strokeRect(a.x,a.y,c.x-a.x,c.y-a.y);rc.setLineDash([]);drawTextAt(rc,o.text||'ANGLE',{x:(a.x+c.x)/2,y:a.y-4},sz,col,'center',o.font||S.state.textFont)}}
  else if(o.type==='leader'){let a=P(o.a),b=P(o.b),sz=(o.size||S.state.textSize||22)*s;rc.beginPath();rc.moveTo(a.x,a.y);rc.lineTo(b.x,b.y);rc.lineTo(b.x+sz*2,b.y);rc.stroke();arrowHead(rc,a,b,Math.max(5,sz*.42));rc.font=`${sz}px ${o.font||S.state.textFont||'Arial'}`;rc.fillText(o.text||'NOTE',b.x+sz*2.2,b.y)}
  else if(o.type==='centermark'){let c=P(o.c),r=Math.max(5,Math.min(16,(o.r||20)*s*.25));rc.moveTo(c.x-r,c.y);rc.lineTo(c.x+r,c.y);rc.moveTo(c.x,c.y-r);rc.lineTo(c.x,c.y+r);rc.stroke()}
  rc.restore();
}
function cloneObjectTransformed(o,fn,scale=1){
  const c=C.cloneObj(o);
  ['a','b','c','m','p','v'].forEach(k=>{if(c[k])c[k]=fn(c[k])});
  if(c.pts)c.pts=c.pts.map(fn);
  if(Number.isFinite(c.r))c.r*=scale;
  if(Number.isFinite(c.r1))c.r1*=scale;
  if(Number.isFinite(c.r2))c.r2*=scale;
  if(Number.isFinite(c.rx))c.rx*=scale;
  if(Number.isFinite(c.ry))c.ry*=scale;
  return c;
}
function renderPaperLayoutForExport(rc,spec){
  ensureDefaultViewport();
  const lay=R.getActiveLayout();
  for(const vp of lay.viewports){
    const x=(vp.x-spec.origin.x)*spec.scale,y=(vp.y-spec.origin.y)*spec.scale,w=vp.w*spec.scale,h=vp.h*spec.scale;
    rc.save();rc.beginPath();rc.rect(x,y,w,h);rc.clip();
    S.objects.forEach(o=>{
      if(!R.isObjectVisible(o))return;
      const fn=p=>({x:vp.x+p.x*vp.view.s+vp.view.x,y:vp.y+p.y*vp.view.s+vp.view.y});
      R.renderPaperObject(rc,cloneObjectTransformed(o,fn,vp.view.s),spec.scale,spec.origin);
    });
    rc.restore();
    /* Viewport frame is screen-only/non-plot presentation: never emit it into paper raster/PDF export. */
  }
  currentLayoutObjects().forEach(o=>{if(R.isObjectVisible(o))R.renderPaperObject(rc,o,spec.scale,spec.origin)});
}

function drawExportPlotMarks(rc,spec){
  if(!S.plotSettings.cropMarks&&!S.plotSettings.registrationMarks)return;
  const d=paperDims(),s=spec.scale,o=spec.origin,len=6,gap=2;
  function P(x,y){return {x:(x-o.x)*s,y:(y-o.y)*s}}
  rc.save();rc.strokeStyle=S.paper.bg==='#ffffff'?'#000':'#fff';rc.lineWidth=Math.max(1,s*.12);rc.setLineDash([]);
  if(S.plotSettings.cropMarks){
    const xs=[0,d.w],ys=[0,d.h];
    for(const x of xs)for(const y of ys){const sx=x===0?-1:1,sy=y===0?-1:1;let a=P(x+sx*gap,y),b=P(x+sx*(gap+len),y),c=P(x,y+sy*gap),e=P(x,y+sy*(gap+len));rc.beginPath();rc.moveTo(a.x,a.y);rc.lineTo(b.x,b.y);rc.moveTo(c.x,c.y);rc.lineTo(e.x,e.y);rc.stroke()}
  }
  if(S.plotSettings.registrationMarks){
    const marks=[P(d.w/2,-Math.max(4,S.paper.bleed||6)),P(d.w/2,d.h+Math.max(4,S.paper.bleed||6)),P(-Math.max(4,S.paper.bleed||6),d.h/2),P(d.w+Math.max(4,S.paper.bleed||6),d.h/2)];
    for(const m of marks){rc.beginPath();rc.arc(m.x,m.y,Math.max(3,s*1.5),0,Math.PI*2);rc.moveTo(m.x-Math.max(6,s*3),m.y);rc.lineTo(m.x+Math.max(6,s*3),m.y);rc.moveTo(m.x,m.y-Math.max(6,s*3));rc.lineTo(m.x,m.y+Math.max(6,s*3));rc.stroke()}
  }
  rc.restore();
}

function paperRasterCanvas(dpi=300,opts={}){
  const spec=paperExportSpec(dpi,!!opts.includeBleed), limit=180000000;
  if(spec.pxW*spec.pxH>limit){log(`PAPER RASTER: ${spec.pxW}x${spec.pxH} too large; use lower dpi`);return null}
  const c=document.createElement('canvas');c.width=spec.pxW;c.height=spec.pxH;const rc=c.getContext('2d');
  const bg=opts.bg || (opts.transparent?'transparent':(S.paper.bg||'#000000'));
  if(bg==='transparent'){rc.clearRect(0,0,spec.pxW,spec.pxH)}else{rc.fillStyle=bg;rc.fillRect(0,0,spec.pxW,spec.pxH)}
  renderPaperLayoutForExport(rc,spec);
  drawExportPlotMarks(rc,spec);
  return {canvas:c,spec};
}
function exportPaperPNG(dpi=300,opts={}){
  const r=paperRasterCanvas(dpi,opts);if(!r)return;
  const tag=opts.includeBleed?'_with-bleed':'_trim';
  const trans=opts.transparent||S.paper.bg==='transparent'?'_transparent':'';
  const a=document.createElement('a');a.href=r.canvas.toDataURL('image/png');a.download=`iCAD_${S.paper.name}_${S.paper.orientation}${tag}${trans}_${r.spec.dpi}dpi_${r.spec.pxW}x${r.spec.pxH}.png`;document.body.appendChild(a);a.click();a.remove();
  log(`EXPORTPAPERPNG: ${S.paper.name} ${r.spec.dpi}dpi ${r.spec.pxW}x${r.spec.pxH}${opts.includeBleed?' with bleed':' trim'} downloaded`)
}
function exportPaperJPG(dpi=300,opts={}){
  const r=paperRasterCanvas(dpi,{...opts,transparent:false,bg:(S.paper.bg==='transparent'?'#ffffff':S.paper.bg)});if(!r)return;
  const tag=opts.includeBleed?'_with-bleed':'_trim';
  const a=document.createElement('a');a.href=r.canvas.toDataURL('image/jpeg',.92);a.download=`iCAD_${S.paper.name}_${S.paper.orientation}${tag}_${r.spec.dpi}dpi_${r.spec.pxW}x${r.spec.pxH}.jpg`;document.body.appendChild(a);a.click();a.remove();
  log(`EXPORTPAPERJPG: ${S.paper.name} ${r.spec.dpi}dpi ${r.spec.pxW}x${r.spec.pxH}${opts.includeBleed?' with bleed':' trim'} downloaded`)
}
function zoomPaper(){
  if(S.currentSpace!=='LAYOUT'){S.currentSpace='LAYOUT';S.viewportEdit=false;S.view=S.layoutView;ensureDefaultViewport();updateSpaceTabs();}
  const d=paperDims(), bleed=Math.max(0,S.paper.bleed||0), r={minx:-bleed,miny:-bleed,maxx:d.w+bleed,maxy:d.h+bleed};
  S.previousView={...S.layoutView};
  const w=Math.max(1,r.maxx-r.minx),h=Math.max(1,r.maxy-r.miny);
  S.layoutView.s=Math.max(.05,Math.min(80,Math.min((S.W-40)/w,(S.H-40)/h)));
  S.layoutView.x=S.W/2-((r.minx+r.maxx)/2)*S.layoutView.s;S.layoutView.y=S.H/2-((r.miny+r.maxy)/2)*S.layoutView.s;S.view=S.layoutView;R.draw();
  log('PAPERFIT: layout paper fitted to view');
}
function qaStatus(){
  let hidden=0, lockedLayer=0;
  S.objects.forEach(o=>{const l=layerRecord(ensureObjectLayer(o));if(l.visible===false)hidden++;if(l.locked)lockedLayer++});
  const d=paperDims(), trimPxW=Math.round(d.w/25.4*(S.paper.dpi||300)), trimPxH=Math.round(d.h/25.4*(S.paper.dpi||300));
  const g=geometryQaReport();
  const legacyName='Draft'+'CAD';
  const hasDraftCAD=(document.title+document.body.innerText).includes(legacyName);
  const dimCount=S.objects.filter(o=>o&&['dimension','leader','centermark'].includes(o.type)).length;
  const loCount=currentLayoutObjects().length;
  log(`QA V0.98: space ${spaceLabel()}, viewports ${R.getActiveLayout().viewports.length}, layoutObjects ${loCount}, vpframe ${S.plotSettings.viewportFrame?'ON':'OFF'}, crop ${S.plotSettings.cropMarks?'ON':'OFF'}, plotStyle ${plotStyleSummary()}, dimensions ${dimCount}, props color ${S.state.color}/lw ${S.state.lw}/lt ${S.state.linetype}, objects ${S.objects.length}, layers ${Object.keys(S.layers.items).length}, hidden ${hidden}, locked-layer objs ${lockedLayer}, paper ${S.paper.name} ${d.w}x${d.h}mm, PNG${S.paper.dpi||300} ${trimPxW}x${trimPxH}, geom zero ${g.zeroLen}, invalid ${g.invalid}, legacy name ${hasDraftCAD?'found':'clean'}`);
}

function setJoinTolerance(v){
  if(v===undefined||v===''){log(`JOINTOL ${S.joinTolerance} mm`);return}
  const n=parseFloat(v);
  if(!Number.isFinite(n)||n<0){log('JOINTOL: enter tolerance in drawing units / mm');return}
  S.joinTolerance=Math.min(100,n);
  log(`JOINTOL ${S.joinTolerance} mm`);
}
function polylineLength(pts){let n=0;for(let i=1;i<(pts||[]).length;i++)n+=dist(pts[i-1],pts[i]);return n}
function cleanPolylinePoints(pts,closed=false,tol=geometryTolerance){
  if(!pts||pts.length<2)return pts||[];
  let src=pts.map(C.cloneObj);
  if(closed&&dist(src[0],src[src.length-1])<tol)src.pop();
  let out=[];
  for(const p of src){if(!out.length||dist(out[out.length-1],p)>tol)out.push(p)}
  // Remove nearly collinear middle points; keeps geometry visually same while improving Join/Trim stability.
  for(let i=out.length-2;i>0;i--){
    const a=out[i-1],b=out[i],c=out[i+1];
    const area=Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x));
    const base=Math.max(dist(a,c),tol);
    if(area/base<tol){out.splice(i,1)}
  }
  if(closed&&out.length>2)out.push(C.cloneObj(out[0]));
  return out;
}
function cleanSelectedPolylines(all=false){
  const targets=[];
  S.objects.forEach((o,i)=>{if((all||S.selected.has(i))&&o&&(o.type==='pline'||o.type==='polygon')&&R.isObjectVisible(o)&&!R.isObjectLocked(o))targets.push(i)});
  if(!targets.length){log('POLYCLEAN: select editable polyline or use POLYCLEAN ALL');return}
  let changed=0, removedPts=0;
  for(const i of targets){
    const o=S.objects[i], before=o.pts.length, closed=!!o.closed||dist(o.pts[0],o.pts[o.pts.length-1])<geometryTolerance;
    o.pts=cleanPolylinePoints(o.pts,closed,geometryTolerance);
    o.closed=closed;
    removedPts+=Math.max(0,before-o.pts.length);
    changed++;
  }
  S.selected.clear();targets.forEach(i=>S.selected.add(i));R.draw();log(`POLYCLEAN: ${changed} polyline(s), removed ${removedPts} redundant point(s)`);
}
function geometryQaReport(){
  let zeroLen=0, shortSeg=0, openClosedFlags=0, invalid=0, hidden=0, locked=0, plines=0, lines=0;
  const tol=Math.max(geometryTolerance,1e-9);
  S.objects.forEach(o=>{
    if(!o)return;
    if(!R.isObjectVisible(o))hidden++;
    if(R.isObjectLocked(o))locked++;
    if(o.type==='line'){
      lines++;
      const d=dist(o.a,o.b); if(!Number.isFinite(d)||d<=tol)zeroLen++; else if(d<tol*10)shortSeg++;
    }
    if(o.type==='pline'||o.type==='polygon'){
      plines++;
      if(!o.pts||o.pts.length<2){invalid++;return}
      const closedGeom=dist(o.pts[0],o.pts[o.pts.length-1])<=tol;
      if(!!o.closed!==closedGeom&&o.pts.length>2)openClosedFlags++;
      for(let i=1;i<o.pts.length;i++){const d=dist(o.pts[i-1],o.pts[i]);if(!Number.isFinite(d)||d<=tol)zeroLen++; else if(d<tol*10)shortSeg++}
    }
    if(o.type==='circle'&&(!Number.isFinite(o.r)||o.r<=tol))invalid++;
    if((o.type==='ellipse'||o.type==='ellipsearc')&&(!Number.isFinite(o.rx)||!Number.isFinite(o.ry)||Math.abs(o.rx)<=tol||Math.abs(o.ry)<=tol))invalid++;
  });
  return {objects:S.objects.length,lines,plines,zeroLen,shortSeg,openClosedFlags,invalid,hidden,locked,tol,joinTolerance: S.joinTolerance};
}
function geometryQaStatus(){
  const r=geometryQaReport();S.lastGeomReport=r;
  log(`GEOMQA V1.10: obj ${r.objects}, line ${r.lines}, pline ${r.plines}, zero ${r.zeroLen}, short ${r.shortSeg}, closed-flag ${r.openClosedFlags}, invalid ${r.invalid}, hidden ${r.hidden}, locked ${r.locked}, tol ${r.tol}, jointol ${r.joinTolerance}`);
}
function showHelpPanel(title,sections){
  if(!menuPopup)return;
  document.querySelectorAll('.menubar span').forEach(x=>x.classList.remove('menu-active'));
  menuPopup.classList.add('help');
  menuPopup.innerHTML='';
  const t=document.createElement('div');t.className='menu-title';t.textContent=title;menuPopup.appendChild(t);
  for(const sec of sections){
    const box=document.createElement('div');box.className='help-section';
    if(sec.heading){const h=document.createElement('div');h.className='help-heading';h.textContent=sec.heading;box.appendChild(h)}
    for(const line of sec.lines||[]){const p=document.createElement('div');p.className='help-line';p.innerHTML=String(line).replace(/`([^`]+)`/g,'<span class="help-code">$1</span>');box.appendChild(p)}
    menuPopup.appendChild(box);
  }
  const close=document.createElement('button');close.textContent='Close';close.addEventListener('click',closeMenuPopup);menuPopup.appendChild(close);
  menuPopup.style.left='8px';menuPopup.style.top='46px';menuPopup.style.display='block';
  const mw=menuPopup.offsetWidth||520,mh=menuPopup.offsetHeight||520;
  menuPopup.style.left=Math.max(4,Math.min(8,window.innerWidth-mw-6))+'px';
  menuPopup.style.top=Math.max(4,Math.min(46,window.innerHeight-mh-6))+'px';
}
function showQuickHelp(){
  showHelpPanel('iCAD V0.98 快速指令表',[
    {heading:'日常檔案',lines:['`SAVE` 儲存 JSON 草稿；`OPEN` 開啟 JSON 草稿；V0.98 會保存 Dimensions / Text / Properties / Layout Objects / Title Fields / Block Definitions / SVG Import settings。','`PNG300` 輸出圖紙裁切版 300dpi；`PNGBLEED300` 輸出含出血。','`JPG300` 輸出圖紙 JPG；`SVGIMPORT` 匯入 SVG；`EXPORTSVG` / `DXFOUT` 匯出交換格式。']},
    {heading:'圖紙 / 海報',lines:['`PAPER A4 / A3 / A2 / A1 / A0` 設定圖紙。','`LANDSCAPE` / `PORTRAIT` 切換橫直式。','`BLEED 3`、`MARGIN 10`、`GRIDPAPER 6 8 5` 設定出血、安全邊界與版面格線。','`PAPERFIT` 將 Layout 圖紙置中顯示；`PAPERINFO` 顯示輸出像素。']},
    {heading:'Classic Toolbar / Properties / Poster Finish',lines:['`MODEL` 進入完整模型空間；`LAYOUT` / `PSPACE` 回到配置空間。','`MSPACE` 或雙擊 Viewport 進入模型；`Esc` 或雙擊 Viewport 外部返回配置。','`VPORT` 重建預設 Viewport；`VPORTFIT` 將模型置入目前 Viewport。`VPCYCLE` / `VPSELECT 2` 選取 Viewport；可直接拖曳 Viewport frame 邊與角。']},
    {heading:'CAD 繪製與修改',lines:['`L` 線、`PL` 聚合線、`REC` 矩形、`C` 圓、`A` 弧、`MTEXT` 多行文字。','`O` Offset、`TR ALL` 修剪、`EX ALL` 延伸、`BR` 切斷、`J` 接合。','`POLYCLEAN` 清理選取 polyline；`GEOMQA` 檢查圖形；`GEOMCOREQA` 檢查 V1.00 幾何核心。']},
    {heading:'Classic Toolbar / 性質',lines:['`COLOR RED / #336699 / BYLAYER` 設定目前顏色。','`LW 0.5 / 1 / 2` 設定目前線寬；`LT DASHED / CENTER` 設定線型。','`PROPERTIES` 顯示目前或選取物件性質；`APPLYPROP` 套用目前性質到選取物件。','`LAYER NEW name`、`LAYER COLOR name RED` 管理圖層。']},
    {heading:'Poster Finish',lines:['`ALIGNLEFT / ALIGNCENTER / ALIGNRIGHT / ALIGNTOP / ALIGNMIDDLE / ALIGNBOTTOM` 對齊選取物件。','`DISTH / DISTV` 水平/垂直分散 3 個以上物件。','`GROUP / UNGROUP` 群組與解群組。','`FILL RED / NOFILL` 設定或清除填色；`PALETTE POSTER / PAPER / MUSEUM` 切換海報色盤。']},
    {heading:'標註 / 文字',lines:['`DIMLINEAR / DIMALIGNED / DIMANGULAR` 建立線性、對齊與角度標註。','`DIMRADIUS / DIMDIAMETER / CENTERMARK` 對圓與弧建立半徑、直徑與中心標記。','`LEADER` 建立引線註記。','`TEXTSIZE / TEXTALIGN / TEXTFONT / TEXTEDIT / DIMPREC` 控制文字與標註顯示。']},
    {heading:'V0.98 PosterLad First / Grammar Database',lines:['`STYLEPAUSE` 查看非 PosterLad 風格暫停狀態；目前主線只保留 PosterLad。','`GRAMMAR POSTERLAD` 回到基準；非 PosterLad 風格暫停，不作為目前主線。','`PLAD` 套用 PosterLad 快速開始。','`POSTERDB` 開啟可見資料庫面板；`PLADDBQA` 檢查 Appendix A 匯入映射；`PLADCONTROL` 調整強度、重心、密度與 motif。','`PLADGENQA` 檢查目前生成規則；`PLADRATIOQA` 比對輸出與資料庫目標。','`PLADPALETTE LIST` / `PLADPALETTE BAUHAUS_CLEAN` 查看或套用色盤。','`PLADCOMPOSITION LIST` / `PLADCOMPOSITION POSTERLAD_MOSAIC_GRID` 查看或套用構圖。','`PLADMOTIF LIST` 查看幾何母題。','`PLADINTENSITY QUIET / BOLD`、`PLADBALANCE LEFT / UPPER_RIGHT` 可在成像前快速調整。','`PLADBOARD 12` 可快速建立 12 張變體與接觸表。','`PLADIMPORTV01` 重載內建 Appendix A v0.1；`EXPORTPOSTERDB` 匯出資料庫 JSON；`IMPORTPOSTERDB` 貼上分析視窗回傳資料。']},
    {heading:'V0.98 Grammar Smoke Test',lines:['`GRAMMARSMOKE` 檢查多風格資料庫註冊、active grammar、quickStart、palette / composition / motif 是否可被 MAKEPOSTER 使用。','`GRAMMAR ACTIVE` 顯示目前 active grammar 的 counts 與 readiness。','`GRAMMARSMOKE CLONE` 建立非藝術風格的 `SMOKE_TEST_STYLE`，用來測試多風格切換，不代表 Bauhaus / Swiss / Japanese Minimal 的正式資料庫。','`EXPORTACTIVEGRAMMAR` 只匯出目前 active grammar，方便 Style Grammar Template Builder 回收測試。']},
    {heading:'V0.98 Poster Generate / Variant / Curation',lines:['`MAKEPOSTER` 依目前 active grammar DB 的色盤、構圖 rules 與 motif layer 產生海報。','`VARIATE` 產生下一張變體。','`POSTERSET 12` 建立 12 張 Layout 變體。','`CONTACTSHEET` 建立接觸表。','`RATEVARIANT 3 5` 將第 3 張評為 5 星。','Production / Release / Archive 指令仍保留，但目前從主工具列退到暫藏區。']},
    {heading:'V0.98 SVG / Vector Import',lines:['`SVGIMPORT / SVGIN` 匯入 SVG 檔；`SVGPASTE` 從剪貼簿匯入 SVG 文字。','`SVGOPTIONS SCALE / LAYER / CLEANUP` 設定匯入倍率、圖層與自動清理。','`SVGCLEAN` 清理零長度線與 polyline 重複點；`SVGQA / VECTORQA` 顯示匯入報告。','`VECTORMAN` 開啟 SVG Import Manager；`SVGFIT` 將選取 Layout vectors 貼齊 Safe Area。']},
    {heading:'V0.98 CAD Core / Managers / Export QA',lines:['`PLOTSTYLE` 開啟輸出樣式面板；`PLOTSTYLE MONO / GRAY / COLOR` 不改物件色彩只改輸出。','`LAYMAN` 開啟 Layer Manager；`LAYERQA` 檢查圖層；`SELECTLAYER DIM` 選取指定圖層。','`SHEETREPORT` 顯示多 Layout / 輸出報告；`OBJECTLIST` 顯示目前編輯空間物件清單。','`OVERKILL` 清除重複線、矩形、圓與文字；`PNGALL300` 批次輸出所有 Layout。']},
    {heading:'V0.98 Layout Manager / Grip Editing',lines:['`LMAN` 開啟 Layout Manager 面板。','`GRIPQA` 檢查 Layout Object / Viewport grip editing。','`TITLEFIELDS PROJECT name`、`TITLEFIELDS REVISION B` 設定標題欄欄位；`TBUPDATE` 更新既有標題欄。','`PAPERIMAGE` / `PAPERLOGO` 在紙空間放置 Logo / bitmap。']},
    {heading:'排版輔助',lines:['`MATCHPROP / MA` 複製性質。','`DIST / MEASURE` 兩點距離與角度。','`AREA` 面積初版。','`LAYER INFO`、`LAYER REF`、`LAYER LOCK / UNLOCK / ON / OFF` 管理圖層。']},
    {heading:'V0.98 交付 / 交接規則',lines:['`DELIVERYRULES` / `HANDOFFRULES` 顯示 iCAD 後續交付規則。','後續改版不在 ChatGPT 對話中顯示 HTML preview；只交付 ZIP 與文件下載。','HTML 檔仍會包含在 package zip 內，避免單獨預覽造成視窗卡頓。']},
    {heading:'視窗與穩定',lines:['`MODEL` / `LAYOUT` 切換模型與配置；`MSPACE` / `PSPACE` 進出 viewport。`VPORT 2 / VPORT 4 / VPORTADD / VPORTDEL / VPLOCK / VPSCALE` 管理 viewport。`PLOTQA` 輸出檢查；`CROPMARKS ON` / `REGMARKS ON` 完稿標記。`COMPACT AUTO / ON / ULTRA / OFF` 工具列密度。','`QA` 綜合檢查；`RECOVER` 恢復自動備份；`AUTOSAVE STATUS` 查看自動備份。']}
  ]);
  log('HELP: quick command guide opened');
}
function showReleaseInfo(){
  showHelpPanel('iCAD V0.98 Grammar Mainline Resume / Built-in Style Pack Pass',[
    {heading:'定位',lines:['iCAD 是 Precision Graphic CAD / Poster Grammar CAD。','V0.98 接續 V0.96 browser-safe toolbar pass，回到 Grammar 主線。','本版加入 Bauhaus / Swiss Poster / Japanese Minimal 三個內建 starter grammar packs，可直接做多風格切換與 MAKEPOSTER smoke test。']},
    {heading:'新指令',lines:['`CADSTABLEQA` 檢查 V0.98 工具列密度與 CAD 穩定狀態。','`PLADWORKFLOW` 開啟 PosterLad 功能操作方式與作品關係。','`STYLEPAUSE` 顯示非 PosterLad 風格暫停狀態。','`MAKEPOSTER` / `PLADBOARD 12` 目前以 PosterLad 為主線。']},
    {heading:'交付規則',lines:['後續 iCAD 改版不在 ChatGPT 對話中顯示 HTML preview。','交付以 package zip 與 markdown 文件為主；HTML 放在 zip 內。','畫面檢查由使用者下載到本機瀏覽器測試，再回傳截圖或問題點。']}
  ]);
  log('RELEASEINFO: iCAD V0.98 built-in style grammar packs active');
}
function showDeliveryRules(){
  showHelpPanel('iCAD V0.98 Delivery / Handoff Rules',[
    {heading:'Core Rule',lines:['不要在 ChatGPT 對話中顯示或嵌入 HTML preview。','只提供下載檔案：package zip、Checklist、Quick Command Guide、Test Report、Handoff Rules。','HTML 檔仍保留在 zip 中，但不單獨作為預覽檔展示。']},
    {heading:'Why',lines:['iCAD 是單一大型 HTML，內含大量 JS / CSS / grammar database。','反覆在 ChatGPT 對話內預覽會讓視窗與上下文越來越重。','本機瀏覽器測試更準確，也更接近實際使用。']},
    {heading:'Next Window Must Follow',lines:['先讀取最新 package / checklist / quick command guide / handoff rules。','不得主動開啟 HTML preview。','除非使用者明確要求，否則不截圖、不嵌入預覽、不貼完整 HTML。']}
  ]);
  log('DELIVERYRULES V0.98: package-only / no-preview handoff rule active');
}function releaseCheck(){
  const d=paperDims(), g=geometryQaReport();
  const visible=S.objects.filter(o=>R.isObjectVisible(o)).length;
  const layersCount=Object.keys(S.layers.items).length;
  const ok=(layersCount>=4 && d.w>0 && d.h>0 && g.invalid===0);
  log(`RELEASECHECK V0.98: ${ok?'ready':'needs QA'}; Grammar DB smoke workflow active, visible ${visible}/${S.objects.length}, paper ${S.paper.name} ${d.w}x${d.h}mm, viewports ${R.getActiveLayout().viewports.length}, layers ${layersCount}, geom invalid ${g.invalid}, zero ${g.zeroLen}`);
}

function pathForObj(o){
  ctx.beginPath();
  if(o.type==='rect'){let a=scr(o.a),b=scr(o.b);ctx.rect(a.x,a.y,b.x-a.x,b.y-a.y);return true}
  if(o.type==='circle'){let c=scr(o.c);ctx.arc(c.x,c.y,o.r*S.view.s,0,Math.PI*2);return true}
  if(o.type==='ellipse'){let c=scr(o.c);ctx.ellipse(c.x,c.y,Math.abs(o.rx)*S.view.s,Math.abs(o.ry)*S.view.s,0,0,Math.PI*2);return true}
  if(o.type==='polygon'||o.type==='pline'){if(!o.pts||o.pts.length<3)return false;let p0=scr(o.pts[0]);ctx.moveTo(p0.x,p0.y);for(let i=1;i<o.pts.length;i++){let p=scr(o.pts[i]);ctx.lineTo(p.x,p.y)}ctx.closePath();return true}
  return false;
}
function drawPattern(o){
  let b=R.bbox(o); ctx.save();
  if(!pathForObj(o)){ctx.restore();return}
  ctx.clip();
  const a=scr({x:b.minx,y:b.miny}), c=scr({x:b.maxx,y:b.maxy});
  if(o.fillColor){ctx.globalAlpha=o.posterSolid?1:.62;ctx.fillStyle=resolveColor(o.fillColor,o);ctx.fillRect(Math.min(a.x,c.x)-20,Math.min(a.y,c.y)-20,Math.abs(c.x-a.x)+40,Math.abs(c.y-a.y)+40);ctx.globalAlpha=1}
  else if(o.fill){ctx.fillStyle='rgba(255,255,255,.08)';ctx.fillRect(Math.min(a.x,c.x)-20,Math.min(a.y,c.y)-20,Math.abs(c.x-a.x)+40,Math.abs(c.y-a.y)+40)}
  if(o.gradient){let g=ctx.createLinearGradient(a.x,a.y,c.x,c.y);g.addColorStop(0,'rgba(255,255,255,.28)');g.addColorStop(1,'rgba(255,255,255,.02)');ctx.fillStyle=g;ctx.fillRect(Math.min(a.x,c.x)-20,Math.min(a.y,c.y)-20,Math.abs(c.x-a.x)+40,Math.abs(c.y-a.y)+40)}
  if(o.hatch){ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1;let x0=Math.min(a.x,c.x)-80,x1=Math.max(a.x,c.x)+80,y0=Math.min(a.y,c.y)-80,y1=Math.max(a.y,c.y)+80;for(let x=x0-(y1-y0);x<x1+80;x+=10){ctx.beginPath();ctx.moveTo(x,y1);ctx.lineTo(x+(y1-y0),y0);ctx.stroke()}}
  ctx.restore();
}
function __iCADBaseDraw(){
  document.querySelectorAll('.grip').forEach(x=>x.remove());
  ctx.clearRect(0,0,S.W,S.H);ctx.fillStyle='#000';ctx.fillRect(0,0,S.W,S.H);
  if(S.currentSpace==='LAYOUT')C.drawLayoutSpace();
  else{R.drawGrid();updateUCS();S.objects.forEach((o,i)=>R.drawObj(o,S.selected.has(i)||i===S.hoverIndex));if(S.temp)R.drawObj(S.temp,true);C.drawGhost();R.drawGrips();}
}


export { __iCADBaseDraw, areaAtPoint, cleanPolylinePoints, cloneObjectTransformed, colorToRgbValue, drawExportPlotMarks, drawGuideRect, drawPaperArtboard, drawPaperGrid, geometryQaReport, getTitleFields, grayFromColor, handleLayoutCommand, isBadPoint, layerObjectCounts, makeViewport, measureAtPoint, paperExportSpec, paperRasterCanvas, parseRasterArgs, pathForObj, plotLineweight, plotStrokeColor, polygonArea, polylineLength, renderPaperLayoutForExport, rgbHex, showHelpPanel, titleFieldsInfo, titleTextForField };
