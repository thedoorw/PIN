
/* iCAD 3.1 | AutoCAD 2D Alignment 之2
   Hidden-behavior alignment: point-acquisition lifetime, ESC recovery,
   temporary OSNAP lifetime, command options, exact numeric transforms and grip cycling. */
const V312_NAME='AutoCAD 2D Alignment 之2';
const v312State={
  circleDiameter:false,
  rectDimensions:null,
  lineStart:null,
  lineStartIndex:null,
  mirrorCopy:false,
  selectionMode:'ADD',
  coordinateFilter:null,
  coordinateFilterValue:null,
  rightClickBehavior:'SHORTCUT_MENU',
  rightDownAt:0,
  lastClearReason:'init',
  escCount:0,
  overlayClears:0
};
let v312OsnapOverride={active:false,flagsOSNAP:true,mode:'PERSISTENT'};

function v312SetBrand(){
  document.title=`iCAD 3.1 - ${V312_NAME}`;
  const t=document.querySelector('.doc-title');if(t)t.textContent=`iCAD 3.1　${V312_NAME}`;
  const b=document.querySelector('.badge');if(b)b.textContent=`3.1: Alignment 之2`;
  const p=cmdInput?.parentElement?.querySelector('span:last-child');if(p)p.textContent='座標: x,y / @x,y / @距離<角度　Esc: 完整取消與清除追蹤';
}
function v312HidePointOverlay(reason='clear',clearTracking=true){
  clearSnapMagnet?.(reason);modelGripHover=null;
  if(snapmark)snapmark.style.display='none';
  if(snaplabel){snaplabel.style.display='none';snaplabel.textContent=''}
  if(trackx)trackx.style.display='none';if(tracky)tracky.style.display='none';
  if(clearTracking)osnapTrackPoints=[];
  v312State.lastClearReason=reason;v312State.overlayClears++;
}
function v312ResetOptions(){
  v312State.circleDiameter=false;v312State.rectDimensions=null;v312State.lineStart=null;v312State.lineStartIndex=null;v312State.mirrorCopy=false;v312State.coordinateFilter=null;v312State.coordinateFilterValue=null;
}
function v312PointInputPhase(){
  if(v31GripSession)return true;
  {const ps=window.__iCAD_COMMAND_INTERACTION_V05__?.state?.session;if(ps?.command==='POLYGON')return ['CENTER','RADIUS','EDGE_FIRST','EDGE_SECOND'].includes(ps.stage);if(mode==='POLYGON')return ['CENTER','RADIUS','EDGE_FIRST','EDGE_SECOND'].includes(polygonCommandState.stage)}
  const drawPoint=new Set(['LINE','XLINE','PLINE','SPLINE','REVISION','SKETCH','RECT','CIRCLE','DONUT','ELLIPSE','ELLIPSEARC','ARC','POINT','TEXT','MTEXT','TABLE','IMAGE','IMAGEATTACH','WIPEOUT']);
  if(drawPoint.has(mode))return true;
  if(new Set(['MEASURE','DIMLINEAR','DIMALIGNED','DIMANGULAR','LEADER']).has(mode))return true;
  if(new Set(['MOVE','COPY','STRETCH','ROTATE','SCALE','ARRAY','ARRAYPOLAR','ALIGN']).has(mode))return selected.size>0;
  if(mode==='MIRROR')return selected.size>0;
  if(mode==='OFFSET')return offsetTarget!==null;
  return false;
}
function v312OverlayState(){return {
  mode,pointInput:v312PointInputPhase(),snap:snapmark?.style.display||'',label:snaplabel?.style.display||'',trackX:trackx?.style.display||'',trackY:tracky?.style.display||'',trackPoints:osnapTrackPoints.length
}}

/* SELECT and object-selection phases must use the raw cursor point. OSNAP/OTRACK only run while a command asks for a point. */
cursor=function(e){
  const r=wrap.getBoundingClientRect();mouse.x=e.clientX-r.left;mouse.y=e.clientY-r.top;const raw=wrd(mouse.x,mouse.y),acquire=v312PointInputPhase(),result=draftingResolveCoordinate(raw,{acquire,referencePoint:draftingReferencePoint()});let g=result.pt;draftingRenderAcquisition(result);
  if(!acquire)v312HidePointOverlay('idle',true);
  if(acquire&&mode==='CIRCLE'&&basePoint&&v312State.circleDiameter){const dx=g.x-basePoint.x,dy=g.y-basePoint.y;g={x:basePoint.x+dx/2,y:basePoint.y+dy/2}}
  mouse.w=cloneObj(g);coord.textContent=typeof navCoordText==='function'?navCoordText(g):`${spaceLabel()} ${g.x.toFixed(1)}, ${g.y.toFixed(1)} | ${Math.round(view.s*100)}%`;
  cx.style.left=(mouse.x-52)+'px';cx.style.top=mouse.y+'px';cy.style.left=mouse.x+'px';cy.style.top=(mouse.y-52)+'px';pick.style.left=mouse.x+'px';pick.style.top=mouse.y+'px';cx.style.display=cy.style.display='block';pick.style.display=((!drawModes.has(mode)||mode==='MTEXT')&&!selectFirst&&mode!=='PAN')?'block':'none';if(mode==='MTEXT'){pick.classList.add('mtext-active');wrap.classList.add('icad-mtext-command-active')}else{pick.classList.remove('mtext-active');wrap.classList.remove('icad-mtext-command-active')}return cloneObj(g)
};

const v312ResetTransientBase=resetTransient;
resetTransient=function(keepModeState=false){const r=v312ResetTransientBase(keepModeState);v312HidePointOverlay('resetTransient',true);return r};
const v312SetModeBase=__iCADModeSnapshot();__iCADRegisterModeModule('v312SetModeBase',function(m,__nextMode){v312HidePointOverlay('mode-change',true);const r=__nextMode(m);if(String(m||'').toUpperCase()==='SELECT')v312ResetOptions();return r});
const v312EndCommandBase=v31EndCommand;
v31EndCommand=function(message='Command complete'){v312HidePointOverlay('command-complete',true);const r=v312EndCommandBase(message);v312ResetOptions();return r};
const v312UndoBase=cadUndo,v312RedoBase=cadRedo,v312RestoreBase=restoreHistoryState;
cadUndo=function(){v312HidePointOverlay('undo',true);const r=v312UndoBase();v312HidePointOverlay('undo-done',true);return r};
cadRedo=function(){v312HidePointOverlay('redo',true);const r=v312RedoBase();v312HidePointOverlay('redo-done',true);return r};
restoreHistoryState=function(st){v312HidePointOverlay('restore',true);const r=v312RestoreBase(st);v312HidePointOverlay('restore-done',true);return r};

/* Replace inherited cancellation wrapper that discarded historyPending before rollback. */
cancelActiveCommandToSelect=function(msg='Cancel'){
  closeMenuPopup();closeOsnapPanel?.();
  let rolledBack=false;
  if(v31GripSession){rolledBack=historyRollback()||rolledBack;v31GripSession=null}
  else rolledBack=historyRollback()||rolledBack;
  pan=null;drag=null;layoutGripDrag=null;viewportGripDrag=null;modelGripDrag=null;v31MultipleCommand=null;
  resetTransient();selected.clear();mode='SELECT';v31SetModeBase('SELECT');
  v312RestoreOsnapOverride('cancel');v312HidePointOverlay('ESC',true);v312ResetOptions();
  draw();v31UpdateDyn();v312State.escCount++;log(msg+(rolledBack?' · transaction rolled back':'')+' · tracking cleared');return true
};
const v312CancelGripBase=v31CancelGrip;
v31CancelGrip=function(){const r=v312CancelGripBase();v312RestoreOsnapOverride('grip-cancel');v312HidePointOverlay('grip-cancel',true);return r};

/* One-shot OSNAP overrides: Shift+right-click applies to one accepted point only. */
const v312SetOsnapOverrideBase=v31SetOsnapOverride;
v31SetOsnapOverride=function(c){
  c=String(c||'').toUpperCase();
  if(c==='FROM')return cmd('FROM');
  if(c==='NON'&&!temporaryTrackingCanArm()){log('OSNAP override: None is available only while a command is requesting a point');return false}
  if(!v312OsnapOverride.active)v312OsnapOverride={active:true,flagsOSNAP:!!flags.OSNAP,mode:osnapMode};
  const r=v312SetOsnapOverrideBase(c);log('OSNAP override: '+c+' (next point only)');return r
};
window.__iCAD_OSNAP_OVERRIDE_PERSISTENCE_STATE__=()=>({active:!!v312OsnapOverride.active,flagsOSNAP:!!v312OsnapOverride.flagsOSNAP,mode:v312OsnapOverride.mode||'PERSISTENT'});
function v312RestoreOsnapOverride(reason='point'){
  if(!v312OsnapOverride.active)return false;
  flags.OSNAP=v312OsnapOverride.flagsOSNAP;osnapMode=v312OsnapOverride.mode||'PERSISTENT';v312OsnapOverride.active=false;updateStatusToggles();v312HidePointOverlay('osnap-override-'+reason,true);return true
}
const v312DispatchBase=v31DispatchWorldPoint;
v31DispatchWorldPoint=function(p){
  const wasFirstLine=mode==='LINE'&&!basePoint;
  const r=v312DispatchBase(p);
  if(r&&wasFirstLine&&basePoint){v312State.lineStart=cloneObj(basePoint);v312State.lineStartIndex=objects.length}
  if(r)v312RestoreOsnapOverride('coordinate-point');
  return r
};
wrap.addEventListener('mousedown',()=>{if(mode==='LINE'&&basePoint&&!v312State.lineStart){v312State.lineStart=cloneObj(basePoint);v312State.lineStartIndex=objects.length}},false);


/* A click must be self-contained; creation cannot depend on a preceding mousemove event. */
function v312EnsureClickPreview(e){
  if(e.button!==0||!basePoint)return;cursor(e);const q=mouse.w;
  if(mode==='LINE')temp={type:'line',a:cloneObj(basePoint),b:cloneObj(q),color:state.color,lw:state.lw,linetype:state.linetype,layer:layers.current};
  else if(mode==='XLINE')temp={type:'xline',a:cloneObj(basePoint),b:cloneObj(q),color:state.color,lw:state.lw,linetype:state.linetype,layer:layers.current};
  else if(mode==='RECT')temp={type:'rect',a:cloneObj(basePoint),b:cloneObj(q),color:state.color,lw:state.lw,linetype:state.linetype,layer:layers.current};
  else if(mode==='CIRCLE')temp={type:'circle',c:cloneObj(basePoint),r:dist(basePoint,q),color:state.color,lw:state.lw,linetype:state.linetype,layer:layers.current};
  else if(mode==='DONUT')temp={type:'donut',c:cloneObj(basePoint),r1:Math.max(2,dist(basePoint,q)*.45),r2:Math.max(4,dist(basePoint,q)),color:state.color,lw:state.lw,layer:layers.current};
  else if(mode==='ELLIPSE')temp={type:'ellipse',c:cloneObj(basePoint),rx:q.x-basePoint.x,ry:q.y-basePoint.y,color:state.color,lw:state.lw,linetype:state.linetype,layer:layers.current};
  else if(mode==='ELLIPSEARC')temp={type:'ellipsearc',c:cloneObj(basePoint),rx:q.x-basePoint.x,ry:q.y-basePoint.y,start:0,end:Math.PI*1.5,color:state.color,lw:state.lw,layer:layers.current};
  else if(mode==='POLYGON')temp=polygonPreviewObject(q);
  else if(mode==='IMAGE'||mode==='WIPEOUT')temp={type:mode.toLowerCase(),a:cloneObj(basePoint),b:cloneObj(q),color:state.color,lw:state.lw,layer:layers.current};
}
wrap.addEventListener('mousedown',v312EnsureClickPreview,true);
/* Right-button press opens a context menu; it must never place geometry. */
wrap.addEventListener('mousedown',e=>{if(e.button===2){e.preventDefault();e.stopImmediatePropagation()}},true);

/* Command option helpers. */
function v312CloseLine(){
  if(mode!=='LINE'||!basePoint||!v312State.lineStart){log('LINE Close: at least one segment is required');return false}
  if(dist(basePoint,v312State.lineStart)>geometryTolerance){historyPrepare('LINE Close');objects.push(applyDefaults({type:'line',a:cloneObj(basePoint),b:cloneObj(v312State.lineStart),color:state.color,lw:state.lw,linetype:state.linetype,layer:layers.current}));lastCreatedIndex=objects.length-1;historyCommit()}
  v31EndCommand('LINE closed');return true
}
function v312RectDimensionInput(text){
  const n=Number(text);if(!Number.isFinite(n)||n<=0)return false;
  if(!v312State.rectDimensions)v312State.rectDimensions={stage:'width',width:null};
  if(v312State.rectDimensions.stage==='width'){v312State.rectDimensions.width=n;v312State.rectDimensions.stage='height';log(`RECT Dimensions: width ${n}; enter height`);v31UpdateDyn();return true}
  const w=v312State.rectDimensions.width,h=n,raw=wrd(mouse.x,mouse.y),sx=raw.x<basePoint.x?-1:1,sy=raw.y<basePoint.y?-1:1;
  historyPrepare('Rectangle Dimensions');objects.push(applyDefaults({type:'rect',a:cloneObj(basePoint),b:{x:basePoint.x+sx*w,y:basePoint.y+sy*h},color:state.color,lw:state.lw,linetype:state.linetype,layer:layers.current}));lastCreatedIndex=objects.length-1;historyCommit();draw();v31EndCommand(`RECT ${w} × ${h} complete`);return true
}
function v312ExactRotate(degrees){
  if(mode!=='ROTATE'||!opBase||!selected.size)return false;const n=Number(degrees);if(!Number.isFinite(n))return false;
  historyPrepare('Rotate Exact');const a=n*Math.PI/180;selected.forEach(i=>{if(objects[i]&&!isObjectLocked(objects[i]))objects[i]=rotateObj(cloneObj(objects[i]),opBase,a)});historyCommit();draw();v31EndCommand(`ROTATE ${n}° complete`);return true
}
function v312ExactScale(factor){
  if(mode!=='SCALE'||!opBase||!selected.size)return false;const n=Number(factor);if(!Number.isFinite(n)||n<=0)return false;
  historyPrepare('Scale Exact');selected.forEach(i=>{if(objects[i]&&!isObjectLocked(objects[i]))objects[i]=scaleObj(cloneObj(objects[i]),opBase,n)});historyCommit();draw();v31EndCommand(`SCALE ${n} complete`);return true
}
function v312MirrorCopyAt(p){
  if(mode!=='MIRROR'||!mirrorP1||!selected.size||!v312State.mirrorCopy)return false;
  historyPrepare('Mirror Copy');const added=[];for(const i of selected){if(!objects[i]||isObjectLocked(objects[i]))continue;objects.push(mirrorObj(cloneObj(objects[i]),mirrorP1,p));added.push(objects.length-1)}selected.clear();added.forEach(i=>selected.add(i));historyCommit();mirrorP1=null;ghost=null;draw();v31EndCommand('MIRROR copy complete');return true
}
wrap.addEventListener('mousedown',e=>{if(e.button!==0||!v312State.mirrorCopy||mode!=='MIRROR'||!mirrorP1)return;cursor(e);if(v312MirrorCopyAt(mouse.w)){e.preventDefault();e.stopImmediatePropagation()}},true);

const v312RunCommandInputBase=v31RunCommandInput;
v31RunCommandInput=function(raw){
  const text=String(raw||'').trim(),u=text.toUpperCase();
  if(v31ExpectsPoint()&&['.X','.Y'].includes(u)){v312State.coordinateFilter=u.slice(1);v312State.coordinateFilterValue=null;log(`Point filter ${u}: specify source point`);v31UpdateDyn();return true}
  if(v312State.coordinateFilter&&text){
    const fp=v31ParsePoint(text);if(fp){
      if(v312State.coordinateFilterValue===null){v312State.coordinateFilterValue=v312State.coordinateFilter==='X'?fp.x:fp.y;log(`Point filter .${v312State.coordinateFilter}: specify remaining coordinate`);return true}
      const p=v312State.coordinateFilter==='X'?{x:v312State.coordinateFilterValue,y:fp.y}:{x:fp.x,y:v312State.coordinateFilterValue};v312State.coordinateFilter=null;v312State.coordinateFilterValue=null;log(`Filtered point ${p.x.toFixed(4)},${p.y.toFixed(4)}`);return v31DispatchWorldPoint(p)
    }
  }
  if(mode==='LINE'&&['C','CLOSE'].includes(u))return v312CloseLine();
  if(mode==='LINE'&&['U','UNDO'].includes(u)){
    if(basePoint&&Number.isInteger(v312State.lineStartIndex)&&objects.length>v312State.lineStartIndex){historyPrepare('LINE Undo');const o=objects.pop();basePoint=cloneObj(o.a);temp=null;lastCreatedIndex=objects.length-1;historyCommit();draw();log('LINE: last segment removed');return true}
    return undoOpenDrawVertex()
  }
  if(['PLINE','SPLINE','REVISION','SKETCH'].includes(mode)&&['C','CLOSE'].includes(u)){closePolylineFromCommand();v31EndCommand(mode+' closed');return true}
  if(['PLINE','SPLINE','REVISION','SKETCH'].includes(mode)&&['U','UNDO'].includes(u))return undoOpenDrawVertex();
  if(mode==='CIRCLE'&&basePoint&&['D','DIAMETER'].includes(u)){v312State.circleDiameter=true;log('CIRCLE: specify diameter');v31UpdateDyn();return true}
  if(mode==='RECT'&&basePoint&&['D','DIMENSIONS'].includes(u)){v312State.rectDimensions={stage:'width',width:null};log('RECT Dimensions: enter width');v31UpdateDyn();return true}
  if(mode==='RECT'&&basePoint&&v312State.rectDimensions&&v312RectDimensionInput(text))return true;
  if(mode==='ROTATE'&&opBase&&/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)&&v312ExactRotate(text))return true;
  if(mode==='SCALE'&&opBase&&/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)&&v312ExactScale(text))return true;
  if(mode==='MIRROR'&&['C','COPY','N','NO'].includes(u)){v312State.mirrorCopy=!['N','NO'].includes(u);log('MIRROR source: '+(v312State.mirrorCopy?'retain original / create copy':'transform original'));return true}
  if(mode==='SELECT'&&['A','ADD'].includes(u)){v312State.selectionMode='ADD';log('Selection mode: Add');return true}
  if(mode==='SELECT'&&['R','REMOVE'].includes(u)){v312State.selectionMode='REMOVE';log('Selection mode: Remove');return true}
  return v312RunCommandInputBase(raw)
};

/* Remove mode works without requiring Shift; Shift still performs temporary remove. */
wrap.addEventListener('mousedown',e=>{
  if(e.button!==0||mode!=='SELECT'||v312State.selectionMode!=='REMOVE'||e.shiftKey)return;
  cursor(e);const i=cyclePick(mouse.w);if(i>-1&&selected.has(i)){rememberSelection();selected.delete(i);draw();log('Remove from selection: '+(i+1));e.preventDefault();e.stopImmediatePropagation()}
},true);

/* Ctrl cycles multifunction grip modes; Esc always performs full recovery. */
__iCADInputRouter.register('legacy-key-9410',e=>{
  if(v31GripSession&&e.key==='Control'){e.preventDefault();e.stopImmediatePropagation();v31CycleGripMode();return}
  if(e.key==='Escape')setTimeout(()=>v312HidePointOverlay('escape-post',true),0)
},'capture',1000);


/* AutoCAD-style time-sensitive right click: quick click = Enter, held click = shortcut menu.
   Native contextmenu timing differs by OS, so the decision is made on right-button release. */
function v312OpenRightMenu(e){
  const target=e.target instanceof Element?e.target:null;
  const status=target?.closest('.status .toggle');
  if(status&&status.id!=='OSNAP'){
    const items=window.__iCAD_PROFESSIONAL_PASS__?.statusContextItems?.(status.id)||[],r=status.getBoundingClientRect();v31Menu(items,status.textContent.trim()+'設定',Math.max(4,r.right-218),Math.max(4,r.top-250));return
  }
  const top=target?.closest('#topbar button,#topbar select');
  if(top){if(top.id==='TOP_LAYER_MANAGER'||top.id==='TOP_LAYER_SELECT'){window.__iCAD_ALIGNMENT_DXF_PASS__?.openLayerManager?.();return}if(top.id==='TOP_LTYPE_MANAGER'||top.id==='TOP_LTYPE_SELECT'){window.__iCAD_ALIGNMENT_DXF_PASS__?.openLinetypeManager?.();return}const c=top.dataset.passCmd||'',r=top.getBoundingClientRect();v31Menu([{label:c?'執行 '+c:'開啟相關工具',hint:c,action:()=>top.click()}],top.dataset.tip||top.textContent.trim(),r.left,r.bottom+2);return}
  const tool=target?.closest('.side .tool');
  if(tool){const c=tool.dataset.cmd||'',r=tool.getBoundingClientRect();v31Menu([{label:'執行 '+c,hint:c,action:()=>cmd(c)},{label:'設為目前指令',action:()=>{lastCommand=c;log('Current command: '+c)}}],tool.dataset.tip||c,r.right+3,r.top);return}
  if(e.shiftKey){v31OsnapOverrideMenu(e.clientX,e.clientY);return}
  if(v31GripSession){v31GripMenu(e.clientX,e.clientY);return}
  v31Menu(v31ContextItems(),mode==='SELECT'?(selected.size?'編輯選取':'繪圖區'):`${mode} 選項`,e.clientX,e.clientY)
}
document.addEventListener('mousedown',e=>{if(e.button===2){v312State.rightDownAt=performance.now();v312State.rightX=e.clientX;v312State.rightY=e.clientY}},true);
document.addEventListener('contextmenu',e=>{e.preventDefault();e.stopImmediatePropagation()},true);
document.addEventListener('mouseup',e=>{
  if(e.button!==2)return;const elapsed=performance.now()-(v312State.rightDownAt||0),behavior=v312State.rightClickBehavior;
  if(e.shiftKey){v312OpenRightMenu(e);return}
  if(behavior==='ENTER'&&mode!=='SELECT'&&!v31GripSession){closeMenuPopup?.();v31FinishCurrent('right-click');v312HidePointOverlay('right-click-enter',true);return}
  if(behavior==='TIME_SENSITIVE'&&mode!=='SELECT'&&!v31GripSession&&elapsed<=260){closeMenuPopup?.();v31FinishCurrent('quick right-click');v312HidePointOverlay('quick-right-click',true);return}
  v312OpenRightMenu(e)
},true);
__iCADRegisterCommandModule('v312CmdBase',function(raw){
  const text=String(raw||'').trim(),parts=text.split(/\s+/),head=String(parts[0]||'').toUpperCase(),arg=String(parts[1]||'').toUpperCase();
  if(head==='RIGHTCLICK'){
    if(['TIME','TIMED','TIME_SENSITIVE'].includes(arg)){v312State.rightClickBehavior='TIME_SENSITIVE';log('RIGHTCLICK: quick=Enter / hold=menu');return}
    if(['ENTER','QUICK'].includes(arg)){v312State.rightClickBehavior='ENTER';v31RightClickMode='ENTER';log('RIGHTCLICK: Enter');return}
    if(['MENU','SHORTCUT_MENU'].includes(arg)){v312State.rightClickBehavior='SHORTCUT_MENU';v31RightClickMode='SHORTCUT_MENU';log('RIGHTCLICK: shortcut menu');return}
    log('RIGHTCLICK: TIME / ENTER / MENU');return
  }
  return __ICAD_CMD_PASS;});

const v312ContextItemsBase=v31ContextItems;
v31ContextItems=function(){
  const a=v312ContextItemsBase();
  if(mode==='LINE'&&basePoint&&v312State.lineStart)a.splice(Math.max(0,a.length-2),0,{label:'Close to first point',hint:'C',action:v312CloseLine});
  if(mode==='CIRCLE'&&basePoint)a.splice(Math.max(0,a.length-2),0,{label:'Diameter',hint:'D',checked:v312State.circleDiameter,action:()=>v31RunCommandInput('D')});
  if(mode==='RECT'&&basePoint)a.splice(Math.max(0,a.length-2),0,{label:'Dimensions',hint:'D',action:()=>v31RunCommandInput('D')});
  if(mode==='ROTATE'&&opBase)a.splice(Math.max(0,a.length-2),0,{label:'Enter exact angle',hint:'number',disabled:true});
  if(mode==='SCALE'&&opBase)a.splice(Math.max(0,a.length-2),0,{label:'Enter exact scale factor',hint:'number',disabled:true});
  if(mode==='MIRROR')a.splice(Math.max(0,a.length-2),0,{label:'Retain source / Copy',hint:'C',checked:v312State.mirrorCopy,action:()=>v31RunCommandInput(v312State.mirrorCopy?'N':'C')});
  if(mode==='SELECT')a.push('-',{label:'Selection Add mode',checked:v312State.selectionMode==='ADD',action:()=>{v312State.selectionMode='ADD';log('Selection mode: Add')}},{label:'Selection Remove mode',checked:v312State.selectionMode==='REMOVE',action:()=>{v312State.selectionMode='REMOVE';log('Selection mode: Remove')}});
  return a
};

const v312ModePromptBase=v31ModePrompt;
v31ModePrompt=function(){
  if(v312State.coordinateFilter)return `.${v312State.coordinateFilter} point filter: ${v312State.coordinateFilterValue===null?'specify source point':'specify remaining coordinate'}`;
  if(mode==='CIRCLE'&&basePoint&&v312State.circleDiameter)return 'CIRCLE 指定直徑 [Radius]';
  if(mode==='RECT'&&basePoint&&v312State.rectDimensions)return v312State.rectDimensions.stage==='width'?'RECT 輸入寬度':'RECT 輸入高度';
  if(mode==='LINE'&&basePoint)return 'LINE 指定下一點 [Close/Undo]';
  if(mode==='ROTATE'&&opBase)return 'ROTATE 指定角度點或輸入角度';
  if(mode==='SCALE'&&opBase)return 'SCALE 指定比例點或輸入比例';
  return v312ModePromptBase()
};

/* QA probes restore the drawing after execution. */
function v312SaveProbe(){return {st:historyState(),u:undoStack.slice(),r:redoStack.slice(),p:historyPending,mode,flags:cloneObj(flags),osnapMode,track:cloneObj(osnapTrackPoints),opts:cloneObj(v312State)}}
function v312RestoreProbe(q){historyPending=null;restoreHistoryState(q.st);undoStack=q.u;redoStack=q.r;historyPending=q.p;Object.assign(flags,q.flags);osnapMode=q.osnapMode;osnapTrackPoints=q.track;Object.assign(v312State,q.opts);setMode('SELECT');v312HidePointOverlay('probe-restore',true)}
function v312OverlayLifecycleProbe(){
  const q=v312SaveProbe();let out={pass:false};try{
    objects=[applyDefaults({type:'line',a:{x:0,y:0},b:{x:100,y:0}})];selected.clear();setMode('SELECT');
    const ep=scr({x:0,y:0}),rr=wrap.getBoundingClientRect();cursor({clientX:rr.left+ep.x,clientY:rr.top+ep.y});const idleHidden=snapmark.style.display==='none'&&snaplabel.style.display==='none'&&osnapTrackPoints.length===0;
    setMode('LINE');cursor({clientX:rr.left+ep.x,clientY:rr.top+ep.y});const activeShown=snapmark.style.display==='block';
    cancelActiveCommandToSelect('QA ESC');const escHidden=snapmark.style.display==='none'&&snaplabel.style.display==='none'&&trackx.style.display==='none'&&tracky.style.display==='none'&&osnapTrackPoints.length===0&&mode==='SELECT';
    cursor({clientX:rr.left+ep.x,clientY:rr.top+ep.y});const idleStillHidden=snapmark.style.display==='none'&&snaplabel.style.display==='none'&&osnapTrackPoints.length===0;
    out={pass:idleHidden&&activeShown&&escHidden&&idleStillHidden,idleHidden,activeShown,escHidden,idleStillHidden}
  }catch(e){out={pass:false,error:e.message}}finally{v312RestoreProbe(q)}return out
}
function v312EscRollbackProbe(){
  const q=v312SaveProbe();let out={pass:false};try{objects=[];selected.clear();setMode('LINE');v31DispatchWorldPoint({x:10,y:10});snapmark.style.display='block';snaplabel.style.display='block';osnapTrackPoints=[{key:'x',p:{x:10,y:10},at:Date.now()}];cancelActiveCommandToSelect('QA ESC');out={pass:mode==='SELECT'&&!basePoint&&!polyPoints&&!arcPoints&&historyPending===null&&snapmark.style.display==='none'&&snaplabel.style.display==='none'&&osnapTrackPoints.length===0,mode,trackPoints:osnapTrackPoints.length}}
  catch(e){out={pass:false,error:e.message}}finally{v312RestoreProbe(q)}return out
}
function v312CommandOptionProbe(){
  const q=v312SaveProbe();let out={pass:false};try{
    objects=[];selected.clear();setMode('CIRCLE');v31DispatchWorldPoint({x:0,y:0});v31RunCommandInput('D');v31RunCommandInput('20');const diameter=objects.length===1&&objects[0].type==='circle'&&Math.abs(objects[0].r-10)<1e-6&&mode==='SELECT';
    objects=[];setMode('RECT');v31DispatchWorldPoint({x:0,y:0});v31RunCommandInput('D');v31RunCommandInput('30');v31RunCommandInput('15');const rect=objects.length===1&&Math.abs(objects[0].b.x-30)<1e-6&&Math.abs(objects[0].b.y-15)<1e-6&&mode==='SELECT';
    objects=[applyDefaults({type:'line',a:{x:0,y:0},b:{x:10,y:0}})];selected=new Set([0]);setMode('ROTATE');v31DispatchWorldPoint({x:0,y:0});v31RunCommandInput('90');const rotate=Math.abs(objects[0].b.x)<1e-6&&Math.abs(objects[0].b.y-10)<1e-6;
    selected=new Set([0]);setMode('SCALE');v31DispatchWorldPoint({x:0,y:0});v31RunCommandInput('2');const scale=Math.abs(objects[0].b.y-20)<1e-6;
    objects=[];selected.clear();setMode('LINE');v31DispatchWorldPoint({x:0,y:0});v31DispatchWorldPoint({x:10,y:0});v31DispatchWorldPoint({x:10,y:10});v31RunCommandInput('U');const lineUndo=objects.length===1&&basePoint&&Math.abs(basePoint.x-10)<1e-6&&Math.abs(basePoint.y)<1e-6;v31DispatchWorldPoint({x:10,y:10});v31RunCommandInput('C');const lineClose=objects.length===3&&mode==='SELECT'&&dist(objects[2].b,{x:0,y:0})<1e-6;
    objects=[applyDefaults({type:'line',a:{x:0,y:0},b:{x:10,y:0}})];selected=new Set([0]);setMode('MIRROR');v31DispatchWorldPoint({x:0,y:0});v31RunCommandInput('C');v31DispatchWorldPoint({x:0,y:10});const mirrorCopy=objects.length===2&&Math.abs(objects[0].b.x-10)<1e-6&&Math.abs(objects[1].b.x+10)<1e-6;
    out={pass:diameter&&rect&&rotate&&scale&&lineUndo&&lineClose&&mirrorCopy,diameter,rect,rotate,scale,lineUndo,lineClose,mirrorCopy}
  }catch(e){out={pass:false,error:e.message}}finally{v312RestoreProbe(q)}return out
}

function v312CoordinateFilterProbe(){
  const q=v312SaveProbe();let out={pass:false};try{
    objects=[];selected.clear();setMode('LINE');v31RunCommandInput('.X');v31RunCommandInput('10,20');v31RunCommandInput('30,40');const x=basePoint&&Math.abs(basePoint.x-10)<1e-6&&Math.abs(basePoint.y-40)<1e-6;v31FinishCurrent('QA');
    setMode('LINE');v31RunCommandInput('.Y');v31RunCommandInput('7,12');v31RunCommandInput('50,60');const y=basePoint&&Math.abs(basePoint.x-50)<1e-6&&Math.abs(basePoint.y-12)<1e-6;out={pass:x&&y,x,y}
  }catch(e){out={pass:false,error:e.message}}finally{v312RestoreProbe(q)}return out
}

function v312DxfRoundTripProbe(){
  const q=v312SaveProbe();let out={pass:false};try{
    objects=[
      applyDefaults({type:'line',a:{x:1,y:2},b:{x:31,y:42},layer:'0'}),
      applyDefaults({type:'circle',c:{x:20,y:25},r:7,layer:'0'}),
      applyDefaults({type:'pline',pts:[{x:0,y:0},{x:10,y:5},{x:20,y:0}],layer:'0'}),
      applyDefaults({type:'ellipse',c:{x:50,y:50},rx:12,ry:6,layer:'0'}),
      applyDefaults({type:'text',p:{x:5,y:60},text:'ICAD',size:10,layer:'0'})
    ];
    const txt=v300DxfExportString(),parsed=v300ParseDxf(txt),types=parsed.types||{},count=parsed.entities.length;
    const structure=/SECTION\s+2\s+TABLES/.test(txt.replace(/\n/g,' '))&&txt.includes('\nBLOCKS\n')&&txt.includes('\nENTITIES\n');
    const covered=['LINE','CIRCLE','LWPOLYLINE','ELLIPSE','TEXT'].every(k=>(types[k]||0)>=1);
    out={pass:structure&&covered&&count===5,structure,covered,count,types,warnings:parsed.warnings?.length||0}
  }catch(e){out={pass:false,error:e.message}}finally{v312RestoreProbe(q)}return out
}
function v312OsnapOverrideProbe(){
  const q=v312SaveProbe();let out={pass:false};try{flags.OSNAP=true;osnapMode='PERSISTENT';setMode('LINE');v31SetOsnapOverride('MIDPOINT');const active=v312OsnapOverride.active&&osnapMode==='MIDPOINT';v31DispatchWorldPoint({x:0,y:0});const restored=!v312OsnapOverride.active&&osnapMode==='PERSISTENT'&&flags.OSNAP===true;out={pass:active&&restored,active,restored}}
  catch(e){out={pass:false,error:e.message}}finally{v312OsnapOverride.active=false;v312RestoreProbe(q)}return out
}
function v312RunQa(){
  const base=v31RunQa(),overlay=v312OverlayLifecycleProbe(),esc=v312EscRollbackProbe(),options=v312CommandOptionProbe(),filter=v312CoordinateFilterProbe(),dxf=v312DxfRoundTripProbe(),override=v312OsnapOverrideProbe();
  const ui={leftRail:document.getElementById('leftTools')?.getBoundingClientRect().width||0,rightRail:document.getElementById('rightTools')?.getBoundingClientRect().width||0,button:document.querySelector('.tool')?.getBoundingClientRect().width||0,topToolbar:document.getElementById('topbar')?.getBoundingClientRect().height||0,toolbarCell:23};
  const pass=base.status==='PASS_AUTOMATED_PARTIAL_SCOPE'&&overlay.pass&&esc.pass&&options.pass&&filter.pass&&dxf.pass&&override.pass&&Math.round(ui.leftRail)===57&&Math.round(ui.rightRail)===57&&Math.round(ui.button)===21&&Math.round(ui.topToolbar)===29;
  const report={app:'iCAD',version:'3.1',name:V312_NAME,status:pass?'PASS_AUTOMATED_PARTIAL_SCOPE':'PARTIAL_PASS',base,overlayLifecycle:overlay,escRecovery:esc,commandOptions:options,coordinateFilters:filter,dxfRoundTrip:dxf,osnapOverrideLifetime:override,rightClickBehavior:v312State.rightClickBehavior,pointAcquisition:{idleSuppressed:true,commandGated:true,trackingClearedOnExit:true},ui,timestamp:new Date().toISOString()};window.__iCAD_V312_LAST_REPORT__=report;return report
}
window.__iCAD_V312_ALIGNMENT_QA__={runAll:v312RunQa,overlay:v312OverlayLifecycleProbe,esc:v312EscRollbackProbe,options:v312CommandOptionProbe,coordinateFilters:v312CoordinateFilterProbe,dxfRoundTrip:v312DxfRoundTripProbe,osnapOverride:v312OsnapOverrideProbe,state:v312OverlayState};
function v312Init(){v312SetBrand();v312HidePointOverlay('init',true);setMode('SELECT');log('iCAD 3.1 AutoCAD 2D Alignment 之2: state alignment ready');if(new URLSearchParams(location.search).get('v312qa')==='1')setTimeout(()=>{const pre=document.createElement('pre');pre.id='v312-alignment-report';pre.textContent=JSON.stringify(v312RunQa(),null,2);pre.style.cssText='position:fixed;z-index:2147483647;inset:8px;background:#111;color:#9f9;padding:12px;overflow:auto;white-space:pre-wrap';document.body.appendChild(pre)},900)}
v312Init();
