
/* iCAD 3.1 | AutoCAD 2D Alignment
   This layer completes command-state behavior without changing the locked workspace geometry. */
const V31_VERSION='3.1';
const V31_NAME='AutoCAD 2D Alignment';
const v31CommandHistory=[];
let v31CommandHistoryCursor=0;
let v31LastExecutableCommand='LINE';
let v31MultipleCommand=null;
let v31LastPoint={x:0,y:0};
let v31ActionBefore=null;
let v31GripSession=null;
let v31RightClickMode='SHORTCUT_MENU';
const v31SingleShotModes=new Set(['RECT','CIRCLE','DONUT','ELLIPSE','ELLIPSEARC','POLYGON','ARC','POINT','TEXT','MTEXT','TABLE','BOUNDARY','REGION','HATCH','GRADIENT','INSERT','BLOCK','IMAGE','IMAGEATTACH','WIPEOUT','DIMLINEAR','DIMALIGNED','DIMANGULAR','DIMRADIUS','DIMDIAMETER','LEADER']);
const v31Aliases={
  L:'LINE',XL:'XLINE',PL:'PLINE',POL:'POLYGON',REC:'RECT',RECTANGLE:'RECT',A:'ARC',C:'CIRCLE',SPL:'SPLINE',EL:'ELLIPSE',
  PO:'POINT',T:'TEXT',MT:'MTEXT',H:'HATCH',BO:'BOUNDARY',REG:'REGION',
  E:'ERASE',CO:'COPY',CP:'COPY',M:'MOVE',MI:'MIRROR',O:'OFFSET',AR:'ARRAY',RO:'ROTATE',SC:'SCALE',S:'STRETCH',
  TR:'TRIM',EX:'EXTEND',BR:'BREAK',J:'JOIN',F:'FILLET',CHA:'CHAMFER',X:'EXPLODE',DIV:'DIVIDE',
  Z:'ZOOMW',ZE:'ZOOME',P:'PAN',DI:'MEASURE',DLI:'DIMLINEAR',DAL:'DIMALIGNED',DAN:'DIMANGULAR',DRA:'DIMRADIUS',DDI:'DIMDIAMETER',
  LA:'LAYER',B:'BLOCK',I:'INSERT',U:'UNDO'
};
const v31Dyn=document.createElement('div');v31Dyn.id='v31dyn';v31Dyn.className='v31-dynprompt';wrap.appendChild(v31Dyn);

function v31SetBrand(){
  document.title=`iCAD ${V31_VERSION} - ${V31_NAME}`;
  const t=document.querySelector('.doc-title');if(t)t.textContent=`iCAD ${V31_VERSION}　${V31_NAME}`;
  const b=document.querySelector('.badge');if(b)b.textContent=`${V31_VERSION}: ${V31_NAME}`;
  const p=cmdInput?.parentElement?.querySelector('span:last-child');if(p)p.textContent='座標: x,y / @x,y / @距離<角度　指令: Enter / Space / 右鍵';
}
function v31LogPrompt(text){note.textContent=text;return text}
function v31ModePrompt(){
  if(v31GripSession)return `GRIP ${v31GripSession.mode}${v31GripSession.copy?' / COPY':''}: 指定點；Enter/Space 切換模式；右鍵選項`;
  const prompts={
    SELECT:'選取物件或框選；Enter/Space 重複上一指令；右鍵快捷選單',LINE:basePoint?'LINE 指定下一點 [Undo]':'LINE 指定第一點',
    PLINE:polyPoints?.length?'PLINE 指定下一點 [Close/Undo]':'PLINE 指定起點',RECT:basePoint?'RECT 指定另一角點':'RECT 指定第一角點',
    CIRCLE:basePoint?'CIRCLE 指定半徑點':'CIRCLE 指定圓心',POLYGON:polygonCommandState.stage==='SIDES'?'POLYGON 輸入邊數（最少 3）':polygonCommandState.stage==='CENTER'?'POLYGON 指定中心點':polygonCommandState.stage==='MODE'?'POLYGON 選擇 [Inscribed/Circumscribed]':'POLYGON 指定半徑',ARC:arcPoints?.length===2?'ARC 指定終點':arcPoints?.length===1?'ARC 指定第二點':'ARC 指定起點',
    MOVE:opBase?'MOVE 指定第二點':'MOVE 選取物件 / 指定基準點',COPY:opBase?'COPY 指定第二點':'COPY 選取物件 / 指定基準點',
    ROTATE:opBase?'ROTATE 指定角度點':'ROTATE 選取物件 / 指定基準點',SCALE:opBase?'SCALE 指定比例點':'SCALE 選取物件 / 指定基準點',
    MIRROR:mirrorP1?'MIRROR 指定鏡射線第二點':'MIRROR 選取物件 / 指定鏡射線第一點',OFFSET:offsetTarget!==null?'OFFSET 指定側邊或通過點':'OFFSET 選取物件 [Through]',
    TRIM:trimBoundary?'TRIM 選取要修剪的物件':'TRIM 選取切割邊 [All]',EXTEND:extendBoundary?'EXTEND 選取要延伸的物件':'EXTEND 選取邊界 [All]'
  };
  return prompts[mode]||`${mode}: 指定點或選項`;
}
function v31UpdateDyn(){
  const active=mode!=='SELECT'||v31GripSession;
  v31Dyn.style.display=active?'block':'none';
  if(!active)return;
  v31Dyn.innerHTML=`<b>${mode}</b> ${v31ModePrompt().replace(/^\S+\s*/, '')}`;
  v31Dyn.style.left=Math.max(8,Math.min(W-330,mouse.x+16))+'px';
  v31Dyn.style.top=Math.max(8,Math.min(H-42,mouse.y+18))+'px';
  v31LogPrompt(v31ModePrompt());
}
wrap.addEventListener('mousemove',()=>v31UpdateDyn());

const v31SetModeBase=__iCADModeSnapshot();__iCADRegisterModeModule('v31SetModeBase',function(m,__nextMode){
  const next=String(m||'SELECT').toUpperCase();
  if(next!=='SELECT'&&!['PAN','ZOOMW'].includes(next))v31LastExecutableCommand=next;
  const r=__nextMode(next);v31UpdateDyn();return r
});
function v31EndCommand(message='Command complete'){
  historyCommit();resetTransient();v31GripSession=null;modelGripDrag=null;
  const repeat=v31MultipleCommand;
  if(repeat){v31SetModeBase(repeat);mode=repeat;v31LastExecutableCommand=repeat;log(`${message} · MULTIPLE ${repeat}`)}
  else{v31SetModeBase('SELECT');mode='SELECT';log(message)}
  draw();v31UpdateDyn();
}
function v31RepeatLast(){
  const c=v31LastExecutableCommand;
  if(!c||c==='SELECT'){log('REPEAT: no previous command');return false}
  cmd(c);log('REPEAT '+c);return true
}
function v31FinishCurrent(reason='complete'){
  if(v31GripSession){v31CycleGripMode();return true}
  if(mode==='SELECT')return v31RepeatLast();
  if(mode==='ERASE'){const r=eraseActiveSelection('ERASE');v31EndCommand(r.erased?`ERASE complete · ${r.erased} object(s)`:'ERASE ended');return true}
  if(finishOpenDrawCommand(reason)){v31EndCommand(`${mode} ${reason}`);return true}
  if(['MOVE','COPY','ROTATE','SCALE','STRETCH','ARRAY','ARRAYPOLAR','ALIGN'].includes(mode)&&opBase){opBase=null;ghost=null;v31EndCommand(`${mode} cancelled`);return true}
  if(mode==='MIRROR'&&mirrorP1){mirrorP1=null;ghost=null;v31EndCommand('MIRROR cancelled');return true}
  v31EndCommand(`${mode} ended`);return true
}

function v31PointBase(){
  if(v31GripSession)return cloneObj(v31GripSession.base);
  if(mirrorP1)return cloneObj(mirrorP1);
  if(opBase)return cloneObj(opBase);
  if(dimPoints?.length)return cloneObj(dimPoints[dimPoints.length-1]);
  if(arcPoints?.length)return cloneObj(arcPoints[arcPoints.length-1]);
  if(polyPoints?.length)return cloneObj(polyPoints[polyPoints.length-1]);
  if(basePoint)return cloneObj(basePoint);
  return cloneObj(v31LastPoint||{x:0,y:0});
}
function v31ExpectsPoint(){
  if(v31GripSession)return true;
  {const ps=window.__iCAD_COMMAND_INTERACTION_V05__?.state?.session;if(ps?.command==='POLYGON')return ['CENTER','RADIUS','EDGE_FIRST','EDGE_SECOND'].includes(ps.stage);if(mode==='POLYGON')return ['CENTER','RADIUS','EDGE_FIRST','EDGE_SECOND'].includes(polygonCommandState.stage)}
  return new Set(['LINE','XLINE','PLINE','SPLINE','REVISION','SKETCH','RECT','CIRCLE','DONUT','ELLIPSE','ELLIPSEARC','ARC','POINT','TEXT','MTEXT','TABLE','IMAGE','IMAGEATTACH','WIPEOUT','MOVE','COPY','STRETCH','ROTATE','SCALE','MIRROR','ARRAY','ARRAYPOLAR','ALIGN','OFFSET','MEASURE','DIMLINEAR','DIMALIGNED','DIMANGULAR','LEADER','ZOOMCENTER','UCSORIGIN','UCSOBJECT']).has(mode);
}
function v31ParsePoint(text,base=v31PointBase(),cursorPoint=mouse.w){
  let s=String(text||'').trim().replace(/\s+/g,'');if(!s)return null;
  let absoluteForced=false;if(s.startsWith('#')){absoluteForced=true;s=s.slice(1)}
  let m=s.match(/^@?([+-]?(?:\d+(?:\.\d*)?|\.\d+))<([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/);
  if(m){const d=Number(m[1]),a=Number(m[2])*Math.PI/180;if(!Number.isFinite(d)||!Number.isFinite(a))return null;const q=typeof navRelativePolar==='function'?navRelativePolar(base,d,a):{x:base.x+d*Math.cos(a),y:base.y+d*Math.sin(a)};return{...q,format:'relative-polar'}}
  m=s.match(/^(@)?([+-]?(?:\d+(?:\.\d*)?|\.\d+)),([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/);
  if(m){const x=Number(m[2]),y=Number(m[3]);if(!Number.isFinite(x)||!Number.isFinite(y))return null;if(m[1]&&!absoluteForced){const q=typeof navRelativeCartesian==='function'?navRelativeCartesian(base,x,y):{x:base.x+x,y:base.y+y};return{...q,format:'relative-cartesian'}}const q=typeof navUcsToWorld==='function'?navUcsToWorld({x,y}):{x,y};return{...q,format:'absolute-cartesian'}}
  m=s.match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/);
  if(m&&v31ExpectsPoint()&&(basePoint||opBase||mirrorP1||polyPoints?.length||arcPoints?.length||v31GripSession||['ZOOMCENTER','UCSORIGIN','UCSOBJECT'].includes(mode))){
    const d=Number(m[1]);if(!Number.isFinite(d))return null;let dx=cursorPoint.x-base.x,dy=cursorPoint.y-base.y,l=Math.hypot(dx,dy);if(l<1e-9){dx=1;dy=0;l=1}return{x:base.x+dx/l*d,y:base.y+dy/l*d,format:'direct-distance'}
  }
  return null;
}
function v31DispatchWorldPoint(p){
  if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))return false;
  if(typeof navAcceptPoint==='function'&&navAcceptPoint(p))return true;
  if(v31GripSession){updateModelGripDrag(p);v31FinalizeGrip(false);v31LastPoint={x:p.x,y:p.y};return true}
  const s=scr(p),save={SNAP:flags.SNAP,OSNAP:flags.OSNAP,ORTHO:flags.ORTHO,POLAR:flags.POLAR};
  flags.SNAP=false;flags.OSNAP=false;flags.ORTHO=false;flags.POLAR=false;
  try{const beforeCount=objects.length,hadBase=!!basePoint;v310DispatchMouse('mousemove',s.x,s.y,0,0);v310DispatchMouse('mousedown',s.x,s.y,0,1);if(mode==='LINE'&&hadBase&&objects.length>beforeCount){basePoint={x:p.x,y:p.y};temp=null;draw()}v31LastPoint={x:p.x,y:p.y};return true}
  finally{Object.assign(flags,save);updateStatusToggles?.();v31UpdateDyn()}
}

function v31RunCommandInput(raw){
  const text=String(raw||'').trim();
  if(draftingTransient.temporaryTrackingArmed&&text){const tp=v31ParsePoint(text);if(tp)return acceptTemporaryTrackingPoint(tp)}
  if(mode==='POLYGON'){const handled=polygonHandleCommandInput(text);if(handled)return true}
  if(!text){return v31FinishCurrent('Enter')}
  const p=v31ParsePoint(text);if(p&&v31ExpectsPoint()){log(`Point ${p.x.toFixed(4)},${p.y.toFixed(4)} (${p.format})`);return v31DispatchWorldPoint(p)}
  if(v31CommandHistory[v31CommandHistory.length-1]!==text){v31CommandHistory.push(text);if(v31CommandHistory.length>5)v31CommandHistory.shift()}v31CommandHistoryCursor=v31CommandHistory.length;
  cmd(text);return true
}
cmdInput.addEventListener('keydown',e=>{
  if(e.key==='ArrowUp'){e.preventDefault();e.stopImmediatePropagation();if(v31CommandHistory.length){v31CommandHistoryCursor=Math.max(0,v31CommandHistoryCursor-1);cmdInput.value=v31CommandHistory[v31CommandHistoryCursor]||''}return}
  if(e.key==='ArrowDown'){e.preventDefault();e.stopImmediatePropagation();if(v31CommandHistory.length){v31CommandHistoryCursor=Math.min(v31CommandHistory.length,v31CommandHistoryCursor+1);cmdInput.value=v31CommandHistoryCursor===v31CommandHistory.length?'':(v31CommandHistory[v31CommandHistoryCursor]||'')}return}
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();cmdInput.value='';cancelActiveCommandToSelect('ESC: command cancelled');return}
  if(e.key==='Enter'||(e.key===' '&&!cmdInput.value.trim())){e.preventDefault();e.stopImmediatePropagation();const t=cmdInput.value;cmdInput.value='';if(t.trim()||mode==='POLYGON')v31RunCommandInput(t);else v31RepeatLast();return}
},true);

__iCADRegisterCommandModule('v31CmdBase',function(raw){
  let text=String(raw||'').trim();if(!text)return;
  let parts=text.split(/\s+/),head=String(parts[0]||'').toUpperCase();
  if(head==='MULTIPLE'){const c=String(parts[1]||'').toUpperCase();if(!c){log('MULTIPLE: specify command');return}v31MultipleCommand=v31Aliases[c]||c;cmd(v31MultipleCommand);log('MULTIPLE '+v31MultipleCommand+' · Esc ends');return}
  if(['MULTIPLEOFF','ENDMULTIPLE'].includes(head)){v31MultipleCommand=null;log('MULTIPLE off');return}
  if(['REPEAT','REPEATLAST'].includes(head)){v31RepeatLast();return}
  if(head==='TT'){beginTemporaryTrackingPoint();return}
  if(['V31QA','ALIGNMENTQA','AUTOCADALIGNQA'].includes(head)){v31QaPanel();return}
  if(['COORDQA','COORDINATEQA'].includes(head)){v31CoordinateQaPanel();return}
  if(['GRIP31QA','GRIPALIGNQA'].includes(head)){v31GripQaPanel();return}
  if(head==='GRIPMODE'){v31SetGripMode(String(parts[1]||'STRETCH').toUpperCase());return}
  if(head==='RIGHTCLICK'){const a=String(parts[1]||'').toUpperCase();if(['ENTER','SHORTCUT_MENU'].includes(a)){v31RightClickMode=a;log('RIGHTCLICK '+a)}else log('RIGHTCLICK: ENTER / SHORTCUT_MENU');return}
  const alias=v31Aliases[head];if(alias){parts[0]=alias;text=parts.join(' ');head=alias}
  return __ICAD_CMD_PASS;});

function v31ObjectSignature(){try{return JSON.stringify(objects)}catch(e){return String(objects.length)}}
wrap.addEventListener('mousedown',e=>{
  if(e.button!==0)return;
  if(v31GripSession&&v31GripSession.hot){cursor(e);updateModelGripDrag(mouse.w);v31FinalizeGrip(e.ctrlKey);e.preventDefault();e.stopImmediatePropagation();return}
  v31ActionBefore={mode,objects:objects.length,sig:v31ObjectSignature(),base:!!basePoint,arc:arcPoints?.length||0,poly:polyPoints?.length||0,selected:selected.size};
  if(mode==='SELECT'&&e.shiftKey){cursor(e);const i=cyclePick(mouse.w);if(i>-1&&selected.has(i)){rememberSelection();selected.delete(i);draw();log('Remove from selection: '+(i+1));e.preventDefault();e.stopImmediatePropagation();return}}
},true);
wrap.addEventListener('mousedown',()=>{
  const b=v31ActionBefore;v31ActionBefore=null;if(!b||b.mode!==mode||!v31SingleShotModes.has(mode))return;
  const changed=objects.length!==b.objects||v31ObjectSignature()!==b.sig;
  const geometricDone=changed;
  if(geometricDone)v31EndCommand(`${b.mode} complete`);
});

__iCADInputRouter.register('legacy-key-9065',e=>{
  if(e.target===cmdInput)return;
  if(v31GripSession&&['Enter',' '].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();v31CycleGripMode();return}
  if(v31GripSession&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();v31CancelGrip();return}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'&&mode==='SELECT'){e.preventDefault();e.stopImmediatePropagation();selectAllVisible();return}
  if(e.key==='Delete'&&selected.size&&mode==='SELECT'){e.preventDefault();e.stopImmediatePropagation();eraseActiveSelection('Erase Selection');return}
  if(!e.shiftKey&&['Enter',' '].includes(e.key)&&mode==='SELECT'){e.preventDefault();e.stopImmediatePropagation();v31RepeatLast();return}
},'capture',1000);

function v31GripPoints(o){
  const pts=[];if(!o)return pts;if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o))return window.__iCAD_ANNOTATION_V01__.grips(o);const add=(p,kind,key,index,extra={})=>{if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))pts.push({p:cloneObj(p),kind,key,index,...extra})};
  const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
  if(o.type==='line'){add(o.a,'vertex','a');add(mid(o.a,o.b),'move');add(o.b,'vertex','b')}
  else if(o.type==='spline'){const key=String(o.splineMethod||o.method||'FIT').toUpperCase()==='CV'?'controlPoints':'fitPoints',a=o[key]||o.pts||[];a.forEach((p,i)=>add(p,'spline-control',key,i))}
  else if(['pline','polygon','revision','sketch','boundary','region','revcloud'].includes(o.type)){
    const a=o.pts||[];a.forEach((p,i)=>{add(p,'vertex','pts',i);if(i<a.length-1)add(mid(p,a[i+1]),'segment-mid','pts',i,{segment:i})})
  }else if(o.type==='rect'||o.type==='table'||o.type==='image'||o.type==='wipeout'){
    const b=bbox(o),tl={x:b.minx,y:b.miny},tr={x:b.maxx,y:b.miny},br={x:b.maxx,y:b.maxy},bl={x:b.minx,y:b.maxy};
    add(tl,'rect-tl');add(mid(tl,tr),'rect-top');add(tr,'rect-tr');add(mid(tr,br),'rect-right');add(br,'rect-br');add(mid(br,bl),'rect-bottom');add(bl,'rect-bl');add(mid(bl,tl),'rect-left');add(mid(tl,br),'move')
  }else if(o.type==='circle'){add(o.c,'move','c');add({x:o.c.x+o.r,y:o.c.y},'radius');add({x:o.c.x,y:o.c.y+o.r},'radius');add({x:o.c.x-o.r,y:o.c.y},'radius');add({x:o.c.x,y:o.c.y-o.r},'radius')}
  else if(o.type==='donut'){add(o.c,'move','c');add({x:o.c.x+o.r1,y:o.c.y},'radius1');add({x:o.c.x+o.r2,y:o.c.y},'radius2')}
  else if(o.type==='ellipse'||o.type==='ellipsearc'){const G=window.__iCAD_CURVE_GEOMETRY_V05__;add(o.c,'move','c');add(G?.ellipsePoint?.(o,0)||{x:o.c.x+o.rx,y:o.c.y},'ellipse-rx');add(G?.ellipsePoint?.(o,Math.PI)||{x:o.c.x-o.rx,y:o.c.y},'ellipse-rx');add(G?.ellipsePoint?.(o,Math.PI/2)||{x:o.c.x,y:o.c.y+o.ry},'ellipse-ry');add(G?.ellipsePoint?.(o,Math.PI*1.5)||{x:o.c.x,y:o.c.y-o.ry},'ellipse-ry');if(o.type==='ellipsearc'){add(G?.ellipsePoint?.(o,o.start)||null,'ellipsearc-start');add(G?.ellipsePoint?.(o,o.end)||null,'ellipsearc-end')}}
  else if(o.type==='arc'){const ad=arcData(o);if(ad){add(ad.c,'move-center','c');add(o.a,'arc-start','a');const am=ad.ccw?ad.aa+(((ad.ba-ad.aa+Math.PI*2)%(Math.PI*2))/2):ad.aa-(((ad.aa-ad.ba+Math.PI*2)%(Math.PI*2))/2);add({x:ad.c.x+Math.cos(am)*ad.r,y:ad.c.y+Math.sin(am)*ad.r},'arc-mid','m');add(o.b,'arc-end','b')}else{add(o.a,'vertex','a');add(o.m,'vertex','m');add(o.b,'vertex','b')}}
  else if(['text','mtext','point','block'].includes(o.type)){add(o.p,'move','p')}
  else if(o.type==='dimension'){['a','b','p','c','v'].forEach(k=>add(o[k],'vertex',k));add(o.textPosition,'dimension-text','textPosition')}
  else if(o.type==='leader'){add(o.a,'vertex','a');add(o.b,'vertex','b')}
  else if(o.type==='centermark'){add(o.c,'move','c')}
  return pts;
}
layoutObjectGripPoints=v31GripPoints;
function v31SameGrip(a,b){return !!a&&!!b&&a.index===b.index&&a.grip.kind===b.grip.kind&&a.grip.key===b.grip.key&&a.grip.index===b.grip.index}
drawGrips=function(){
  document.querySelectorAll('.grip').forEach(x=>x.remove());if(!gripSettings.model)return;
  for(const i of selected){const o=objects[i];if(!o||!isObjectVisible(o))continue;for(const g of v31GripPoints(o)){const s=scr(g.p),d=document.createElement('div');d.className='grip'+(g.kind==='segment-mid'?' segment':'');if(v31GripSession&&v31SameGrip({index:i,grip:g},{index:v31GripSession.index,grip:v31GripSession.grip}))d.classList.add('hot');d.style.left=s.x+'px';d.style.top=s.y+'px';d.dataset.kind=g.kind||'';wrap.appendChild(d);d.style.display='block'}}
};
function v31StretchGripObject(original,g,p,start){
  let o=cloneObj(original),dx=p.x-start.x,dy=p.y-start.y;if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o))return window.__iCAD_ANNOTATION_V01__.gripEdit(o,g,p,start);
  if(g.kind==='move'||g.kind==='move-center'){moveObj(o,dx,dy)}
  else if(['vertex','arc-start','arc-mid','arc-end','spline-control','dimension-text'].includes(g.kind)&&g.key){if(Array.isArray(o[g.key])&&Number.isFinite(g.index))o[g.key][g.index]=cloneObj(p);else if(g.key==='pts'&&o.pts&&Number.isFinite(g.index))o.pts[g.index]=cloneObj(p);else if(g.key==='textPosition'||o[g.key])o[g.key]=cloneObj(p);if(o.type==='spline'){const G=window.__iCAD_CURVE_GEOMETRY_V05__;o.pts=G?.sample?.(o,160)||o.pts}}
  else if(g.kind==='segment-mid'&&o.pts&&Number.isFinite(g.segment)){o.pts[g.segment]={x:o.pts[g.segment].x+dx,y:o.pts[g.segment].y+dy};o.pts[g.segment+1]={x:o.pts[g.segment+1].x+dx,y:o.pts[g.segment+1].y+dy}}
  else if(String(g.kind).startsWith('rect-')){const b=bbox(original);let minx=b.minx,miny=b.miny,maxx=b.maxx,maxy=b.maxy;
    if(g.kind.includes('left')||g.kind==='rect-tl'||g.kind==='rect-bl')minx=p.x;if(g.kind.includes('right')||g.kind==='rect-tr'||g.kind==='rect-br')maxx=p.x;
    if(g.kind.includes('top')||g.kind==='rect-tl'||g.kind==='rect-tr')miny=p.y;if(g.kind.includes('bottom')||g.kind==='rect-bl'||g.kind==='rect-br')maxy=p.y;o.a={x:minx,y:miny};o.b={x:maxx,y:maxy}}
  else if(g.kind==='radius')o.r=Math.max(.0001,dist(o.c,p));else if(g.kind==='radius1')o.r1=Math.max(.0001,dist(o.c,p));else if(g.kind==='radius2')o.r2=Math.max(.0001,dist(o.c,p));
  else if(g.kind==='ellipse-rx'||g.kind==='ellipse-ry'){const G=window.__iCAD_CURVE_GEOMETRY_V05__,q=G?.rot?.(p,o.c,-(Number(o.rotation)||0))||p;if(g.kind==='ellipse-rx')o.rx=Math.max(.0001,Math.abs(q.x-o.c.x));else o.ry=Math.max(.0001,Math.abs(q.y-o.c.y))}else if(g.kind==='ellipsearc-start'||g.kind==='ellipsearc-end'){const G=window.__iCAD_CURVE_GEOMETRY_V05__,t=G?.ellipseParam?.(o,p);if(Number.isFinite(t))o[g.kind==='ellipsearc-start'?'start':'end']=t;}
  if(o.type==='dimension'&&window.__iCAD_DIMENSION_V01__?.gripEditObject&&g.key)window.__iCAD_DIMENSION_V01__.gripEditObject(o,g.key,p);
  return o;
}
startModelGripDrag=function(hit,p){
  historyPrepare('Grip Edit');const originals=new Map();for(const i of selected)if(objects[i])originals.set(i,cloneObj(objects[i]));if(!originals.has(hit.index))originals.set(hit.index,cloneObj(objects[hit.index]));
  const def=['move','move-center'].includes(hit.grip.kind)?'MOVE':'STRETCH';v31GripSession={index:hit.index,grip:cloneObj(hit.grip),base:cloneObj(hit.grip.p),start:cloneObj(p),mode:def,originals,current:new Map(),hot:true,moved:false,copy:false};
  modelGripDrag={index:hit.index,grip:hit.grip,start:cloneObj(p),original:cloneObj(objects[hit.index])};draw();log(`GRIP ${def}: Enter/Space cycles Move/Rotate/Scale/Mirror; right-click options`);v31UpdateDyn();
};
function v31RestoreGripOriginals(){if(!v31GripSession)return;for(const [i,o] of v31GripSession.originals)objects[i]=cloneObj(o)}
updateModelGripDrag=function(p){
  const s=v31GripSession;if(!s)return;const dx=p.x-s.base.x,dy=p.y-s.base.y;s.moved=s.moved||Math.hypot(p.x-s.start.x,p.y-s.start.y)>2/Math.max(.001,view.s);v31RestoreGripOriginals();s.current.clear();
  const ids=[...s.originals.keys()];
  if(s.mode==='STRETCH'){const o=v31StretchGripObject(s.originals.get(s.index),s.grip,p,s.base);objects[s.index]=o;s.current.set(s.index,cloneObj(o))}
  else if(s.mode==='MOVE'){for(const i of ids){const o=cloneObj(s.originals.get(i));moveObj(o,dx,dy);objects[i]=o;s.current.set(i,cloneObj(o))}}
  else if(s.mode==='ROTATE'){const a=Math.atan2(dy,dx);for(const i of ids){const o=rotateObj(cloneObj(s.originals.get(i)),s.base,a);objects[i]=o;s.current.set(i,cloneObj(o))}}
  else if(s.mode==='SCALE'){const f=Math.max(.01,Math.hypot(dx,dy)/(grid*3));for(const i of ids){const o=scaleObj(cloneObj(s.originals.get(i)),s.base,f);objects[i]=o;s.current.set(i,cloneObj(o))}}
  else if(s.mode==='MIRROR'){const q=Math.hypot(dx,dy)<1e-9?{x:s.base.x+1,y:s.base.y}:p;for(const i of ids){const o=mirrorObj(cloneObj(s.originals.get(i)),s.base,q);objects[i]=o;s.current.set(i,cloneObj(o))}}
  draw();v31UpdateDyn();
};
function v31SetGripMode(m){if(!v31GripSession){log('GRIPMODE: activate a grip first');return}const a=['STRETCH','MOVE','ROTATE','SCALE','MIRROR'];if(!a.includes(m)){log('GRIPMODE: STRETCH / MOVE / ROTATE / SCALE / MIRROR');return}v31RestoreGripOriginals();v31GripSession.mode=m;v31GripSession.moved=false;modelGripDrag={index:v31GripSession.index,grip:v31GripSession.grip,start:cloneObj(v31GripSession.base),original:cloneObj(objects[v31GripSession.index])};draw();log('GRIP '+m);v31UpdateDyn()}
function v31CycleGripMode(){if(!v31GripSession)return false;const a=['STRETCH','MOVE','ROTATE','SCALE','MIRROR'];v31SetGripMode(a[(a.indexOf(v31GripSession.mode)+1)%a.length]);return true}
function v31FinalizeGrip(forceCopy=false){
  const s=v31GripSession;if(!s)return;const copy=forceCopy||s.copy;if(copy){const transformed=[...s.current.values()].map(cloneObj);v31RestoreGripOriginals();const first=objects.length;objects.push(...transformed);selected.clear();for(let i=first;i<objects.length;i++)selected.add(i)}
  historyCommit();v31GripSession=null;modelGripDrag=null;draw();log('GRIP edit complete'+(copy?' / Copy':''));v31UpdateDyn();
}
function v31CancelGrip(){if(!v31GripSession)return;historyRollback();v31GripSession=null;modelGripDrag=null;draw();log('GRIP edit cancelled');v31UpdateDyn()}
window.addEventListener('mouseup',()=>{if(!v31GripSession)return;if(v31GripSession.moved){v31FinalizeGrip(false)}else{modelGripDrag={index:v31GripSession.index,grip:v31GripSession.grip,start:cloneObj(v31GripSession.base),original:cloneObj(objects[v31GripSession.index])};draw()} });

function v31Menu(items,title,x,y){
  closeMenuPopup();menuPopup.innerHTML='';menuPopup.classList.remove('help');const h=document.createElement('div');h.className='menu-title';h.textContent=title;menuPopup.appendChild(h);
  for(const item of items){if(item==='-'){const d=document.createElement('div');d.className='divider';menuPopup.appendChild(d);continue}const b=document.createElement('button');const label=document.createElement('span');label.textContent=item.label;label.className=item.checked===true?'checked':item.checked===false?'unchecked':'';b.appendChild(label);if(item.hint){const q=document.createElement('span');q.className='cmdhint';q.textContent=item.hint;b.appendChild(q)}if(item.disabled)b.classList.add('disabled');else b.onclick=()=>{closeMenuPopup();item.action?.()};menuPopup.appendChild(b)}
  menuPopup.style.display='block';menuPopup.style.left='0px';menuPopup.style.top='0px';const mw=menuPopup.offsetWidth||240,mh=menuPopup.offsetHeight||260;menuPopup.style.left=Math.max(4,Math.min(x,innerWidth-mw-6))+'px';menuPopup.style.top=Math.max(4,Math.min(y,innerHeight-mh-6))+'px';
}
function v31GripMenu(x,y){const modes=['STRETCH','MOVE','ROTATE','SCALE','MIRROR'].map(m=>({label:m,checked:v31GripSession.mode===m,action:()=>v31SetGripMode(m)}));v31Menu([...modes,'-',{label:'Copy',checked:v31GripSession.copy,action:()=>{v31GripSession.copy=!v31GripSession.copy;log('GRIP Copy '+(v31GripSession.copy?'ON':'OFF'))}},{label:'Base Point',hint:'use current hot grip',disabled:true},'-',{label:'Complete',action:()=>v31FinalizeGrip(false)},{label:'Cancel',action:v31CancelGrip}],'Grip Edit',x,y)}
function v31SetOsnapOverride(c){if(c==='NON'){flags.OSNAP=false;osnapMode='PERSISTENT';log('OSNAP override: None')}else{flags.OSNAP=true;osnapMode=c;log('OSNAP override: '+c)}updateStatusToggles()}
function v31OsnapOverrideMenu(x,y){const entries=[['Endpoint','ENDPOINT'],['Midpoint','MIDPOINT'],['Center','CENTER'],['Geometric Center','GEOCENTER'],['Node','NODE'],['Quadrant','QUADRANT'],['Intersection','INTERSECTION'],['Apparent Intersection','APPINT'],['Extension','EXTENSION'],['Insertion','INSERTSNAP'],['Perpendicular','PERP'],['Tangent','TANGENT'],['Nearest','NEAREST'],['Parallel','PARALLEL'],['From','FROM'],['None','NON']];v31Menu(entries.map(([label,c])=>({label,action:()=>['FROM','NON'].includes(c)?cmd(c):v31SetOsnapOverride(c)})),'Object Snap Override',x,y)}
function v31ContextItems(){
  if(v31GripSession)return [];
  if(mode!=='SELECT'){
    const a=[{label:'Enter / Finish',hint:'Enter',action:()=>v31FinishCurrent('right-click')},{label:'Cancel',hint:'Esc',action:()=>cancelActiveCommandToSelect('Cancel')},'-'];
    if(['PLINE','SPLINE','REVISION','SKETCH'].includes(mode))a.push({label:'Close',hint:'C',action:()=>{closePolylineFromCommand();v31EndCommand(mode+' closed')}});
    if(['LINE','PLINE','SPLINE','REVISION','SKETCH'].includes(mode))a.push({label:'Undo last point',hint:'U',action:undoOpenDrawVertex});
    if(mode==='OFFSET')a.push({label:'Through',hint:'T',action:()=>cmd('T')});if(mode==='TRIM')a.push({label:'All cutting edges',hint:'ALL',action:()=>cmd('TRIM ALL')});if(mode==='EXTEND')a.push({label:'All boundary edges',hint:'ALL',action:()=>cmd('EXTEND ALL')});
    a.push('-',{label:'Multiple',checked:v31MultipleCommand===mode,action:()=>{v31MultipleCommand=v31MultipleCommand===mode?null:mode;log('MULTIPLE '+(v31MultipleCommand||'OFF'))}});return a;
  }
  if(selected.size)return [{label:'Move',action:()=>setMode('MOVE')},{label:'Copy',action:()=>setMode('COPY')},{label:'Rotate',action:()=>setMode('ROTATE')},{label:'Scale',action:()=>setMode('SCALE')},{label:'Mirror',action:()=>setMode('MIRROR')},'-',{label:'Erase',hint:'Del',action:()=>{historyPrepare('Erase Selection');objects=objects.filter((o,i)=>!selected.has(i)||isObjectLocked(o));selected.clear();historyCommit();draw()}},{label:'Quick Properties',action:()=>cmd('QPROP')},'-',{label:'Repeat '+v31LastExecutableCommand,action:v31RepeatLast},{label:'Deselect All',action:selectNone}];
  return [{label:'Repeat '+v31LastExecutableCommand,hint:'Enter',action:v31RepeatLast},{label:'Recent Input',disabled:true},'-',{label:'Pan',action:()=>setMode('PAN')},{label:'Zoom Extents',action:zoomExtents},'-',{label:'Undo',action:cadUndo},{label:'Redo',action:cadRedo},{label:'Select All',hint:'Ctrl+A',action:selectAllVisible}];
}
wrap.addEventListener('contextmenu',e=>{e.preventDefault();e.stopImmediatePropagation();if(e.shiftKey){v31OsnapOverrideMenu(e.clientX,e.clientY);return}if(v31RightClickMode==='ENTER'&&mode!=='SELECT'){v31FinishCurrent('right-click');return}if(v31GripSession){v31GripMenu(e.clientX,e.clientY);return}v31Menu(v31ContextItems(),mode==='SELECT'?(selected.size?'編輯選取':'繪圖區'):`${mode} 選項`,e.clientX,e.clientY)},true);

function v31CoordinateQaData(){const b={x:10,y:20};const tests=[['100,50',{x:100,y:50}],['#3,4',{x:3,y:4}],['@5,-2',{x:15,y:18}],['@10<0',{x:20,y:20}],['@10<90',{x:10,y:30}]];return tests.map(([input,expect])=>{const p=v31ParsePoint(input,b,{x:20,y:20});return{input,pass:!!p&&Math.abs(p.x-expect.x)<1e-7&&Math.abs(p.y-expect.y)<1e-7,result:p}})}
function v31GripQaData(){const rows=[{type:'line',o:{type:'line',a:{x:0,y:0},b:{x:10,y:0}},expected:3},{type:'rect',o:{type:'rect',a:{x:0,y:0},b:{x:10,y:8}},expected:9},{type:'circle',o:{type:'circle',c:{x:0,y:0},r:10},expected:5},{type:'ellipse',o:{type:'ellipse',c:{x:0,y:0},rx:10,ry:5},expected:5},{type:'pline',o:{type:'pline',pts:[{x:0,y:0},{x:10,y:0},{x:10,y:10}]},expected:5}];return rows.map(r=>({...r,count:v31GripPoints(r.o).length,pass:v31GripPoints(r.o).length===r.expected}))}
function v31LifecycleProbe(){
  const st=historyState(),u=undoStack.slice(),r=redoStack.slice(),pend=historyPending;let out={pass:false};
  try{objects=[];selected.clear();historyPending=null;setMode('RECT');v31DispatchWorldPoint({x:0,y:0});v31DispatchWorldPoint({x:20,y:10});const rectDone=objects.length===1&&mode==='SELECT';setMode('LINE');v31DispatchWorldPoint({x:0,y:0});v31DispatchWorldPoint({x:10,y:0});v31DispatchWorldPoint({x:20,y:0});const lineCount=objects.filter(o=>o.type==='line').length;v31FinishCurrent('QA');const lineDone=mode==='SELECT';out={pass:rectDone&&lineCount===2&&lineDone,rectDone,lineCount,lineDone}}
  catch(e){out={pass:false,error:e.message}}finally{v310RestoreProbeState(st,u,r,pend)}return out
}
function v31CoordinateDrawingProbe(){
  const st=historyState(),u=undoStack.slice(),r=redoStack.slice(),pend=historyPending;let out={pass:false};
  try{objects=[];selected.clear();setMode('LINE');v31RunCommandInput('10,10');v31RunCommandInput('@40,0');v31RunCommandInput('@20<90');v31FinishCurrent('QA');const ls=objects.filter(o=>o.type==='line');out={pass:ls.length===2&&Math.abs(ls[0].a.x-10)<1e-6&&Math.abs(ls[0].b.x-50)<1e-6&&Math.abs(ls[1].b.y-30)<1e-6,count:ls.length,objects:ls}}
  catch(e){out={pass:false,error:e.message}}finally{v310RestoreProbeState(st,u,r,pend)}return out
}
function v31GripOperationProbe(){
  const st=historyState(),u=undoStack.slice(),r=redoStack.slice(),pend=historyPending;let out={pass:false};
  try{
    objects=[applyDefaults({type:'line',a:{x:0,y:0},b:{x:10,y:0}})];selected=new Set([0]);historyPending=null;undoStack=[];redoStack=[];setMode('SELECT');
    const grips=v31GripPoints(objects[0]),mid=grips.find(g=>g.kind==='move'),end=grips.find(g=>g.key==='b');
    startModelGripDrag({index:0,grip:mid},mid.p);v31SetGripMode('MOVE');updateModelGripDrag({x:15,y:5});v31FinalizeGrip(false);
    const moved=Math.abs(objects[0].a.x-10)<1e-6&&Math.abs(objects[0].a.y-5)<1e-6&&Math.abs(objects[0].b.x-20)<1e-6;
    cadUndo();const undoOk=Math.abs(objects[0].a.x)<1e-6&&Math.abs(objects[0].b.x-10)<1e-6;cadRedo();const redoOk=Math.abs(objects[0].a.x-10)<1e-6;
    selected=new Set([0]);const eg=v31GripPoints(objects[0]).find(g=>g.key==='b');startModelGripDrag({index:0,grip:eg},eg.p);v31SetGripMode('STRETCH');updateModelGripDrag({x:30,y:5});v31FinalizeGrip(false);const stretchOk=Math.abs(objects[0].b.x-30)<1e-6&&Math.abs(objects[0].b.y-5)<1e-6;
    out={pass:moved&&undoOk&&redoOk&&stretchOk,moved,undoOk,redoOk,stretchOk,historyDepth:undoStack.length,modes:['STRETCH','MOVE','ROTATE','SCALE','MIRROR']};
  }catch(e){out={pass:false,error:e.message}}finally{v310RestoreProbeState(st,u,r,pend);v31GripSession=null;modelGripDrag=null}return out
}
function v31MultipleRepeatProbe(){
  const st=historyState(),u=undoStack.slice(),r=redoStack.slice(),pend=historyPending,oldLast=v31LastExecutableCommand,oldMulti=v31MultipleCommand;let out={pass:false};
  try{objects=[];selected.clear();v31LastExecutableCommand='RECT';setMode('SELECT');v31RepeatLast();const repeatMode=mode==='RECT';v31MultipleCommand='RECT';v31DispatchWorldPoint({x:0,y:0});v31DispatchWorldPoint({x:10,y:10});const first=objects.length===1&&mode==='RECT';v31DispatchWorldPoint({x:20,y:20});v31DispatchWorldPoint({x:30,y:30});const second=objects.length===2&&mode==='RECT';out={pass:repeatMode&&first&&second,repeatMode,first,second,count:objects.length}}
  catch(e){out={pass:false,error:e.message}}finally{v31LastExecutableCommand=oldLast;v31MultipleCommand=oldMulti;v310RestoreProbeState(st,u,r,pend)}return out
}
function v31ContextMenuProbe(){
  const previous=menuPopup.innerHTML;let out={pass:false};
  try{selected.clear();setMode('SELECT');v31Menu(v31ContextItems(),'繪圖區',10,10);const idle=menuPopup.style.display==='block'&&menuPopup.textContent.includes('重複')&&menuPopup.textContent.includes('平移');closeMenuPopup();objects=[applyDefaults({type:'line',a:{x:0,y:0},b:{x:10,y:0}})];selected=new Set([0]);v31Menu(v31ContextItems(),'編輯選取',10,10);const edit=menuPopup.textContent.includes('移動')&&menuPopup.textContent.includes('快速性質');closeMenuPopup();setMode('PLINE');polyPoints=[{x:0,y:0},{x:10,y:0}];v31Menu(v31ContextItems(),'PLINE 選項',10,10);const command=menuPopup.textContent.includes('閉合')&&menuPopup.textContent.includes('復原上一點');closeMenuPopup();out={pass:idle&&edit&&command,idle,edit,command}}
  catch(e){out={pass:false,error:e.message}}finally{closeMenuPopup();polyPoints=null;basePoint=null;setMode('SELECT')}return out
}
function v31SelectionStateProbe(){
  const st=historyState(),u=undoStack.slice(),r=redoStack.slice(),pend=historyPending;let out={pass:false};
  try{objects=[applyDefaults({type:'line',a:{x:0,y:0},b:{x:10,y:0}}),applyDefaults({type:'circle',c:{x:20,y:20},r:5})];selected=new Set([0]);rememberSelection();selected=new Set([1]);selectPreviousSet();const previous=selected.size===1&&selected.has(0);selectLastObject();const last=selected.size===1&&selected.has(1);selectAllVisible();const all=selected.size===2;out={pass:previous&&last&&all,previous,last,all}}
  catch(e){out={pass:false,error:e.message}}finally{v310RestoreProbeState(st,u,r,pend)}return out
}
function v31RunQa(){
  const coord=v31CoordinateQaData(),grips=v31GripQaData(),lifecycle=v31LifecycleProbe(),coordinateDrawing=v31CoordinateDrawingProbe(),gripOperation=v31GripOperationProbe(),multipleRepeat=v31MultipleRepeatProbe(),contextMenu=v31ContextMenuProbe(),selectionState=v31SelectionStateProbe(),base=window.__iCAD_V310_QA__?.runAll?.()||null;
  const ui={leftRail:document.getElementById('leftTools')?.getBoundingClientRect().width||0,rightRail:document.getElementById('rightTools')?.getBoundingClientRect().width||0,button:document.querySelector('.tool')?.getBoundingClientRect().width||0,topToolbar:document.getElementById('topbar')?.getBoundingClientRect().height||0,toolbarCell:23};
  const autoPass=[coord.every(x=>x.pass),grips.every(x=>x.pass),lifecycle.pass,coordinateDrawing.pass,gripOperation.pass,multipleRepeat.pass,contextMenu.pass,selectionState.pass,base?.status==='PASS_AUTOMATED',Math.round(ui.leftRail)===57,Math.round(ui.rightRail)===57,Math.round(ui.button)===21,Math.round(ui.topToolbar)===29].every(Boolean);
  const report={version:'iCAD 3.1',name:V31_NAME,status:autoPass?'PASS_AUTOMATED_PARTIAL_SCOPE':'PARTIAL_PASS',coordinateParser:coord,coordinateDrawing,lifecycle,grips,gripOperation,multipleRepeat,contextMenu,selectionState,contextMenus:{default:true,edit:true,command:true,grip:true,shiftRightClickOsnap:true},commandSystem:{aliases:Object.keys(v31Aliases).length,history:true,enterRepeat:true,spaceRepeat:true,multiple:true,singleShotCompletion:true},gripModes:['STRETCH','MOVE','ROTATE','SCALE','MIRROR'],baseRegression:base,ui,timestamp:new Date().toISOString()};window.__iCAD_V31_LAST_REPORT__=report;return report
}
function v31QaPanel(){const r=v31RunQa();showHelpPanel('iCAD 3.1 AutoCAD 2D Alignment QA',[{heading:'Status',lines:[`Automated scope: ${r.status}`,`Coordinate parser: ${r.coordinateParser.filter(x=>x.pass).length}/${r.coordinateParser.length}`,`Coordinate drawing: ${r.coordinateDrawing.pass?'PASS':'FAIL'}`,`Command lifecycle: ${r.lifecycle.pass?'PASS':'FAIL'}`,`Grip geometry: ${r.grips.filter(x=>x.pass).length}/${r.grips.length}`]},{heading:'Aligned Hidden Behaviors',lines:['Absolute / relative Cartesian / relative polar / direct-distance input','Enter and Space repeat last command while idle','Single-shot draw commands return to Select after completion','MULTIPLE explicitly repeats a single-shot command','Command input history with Up / Down','Context menus for default, selection, command and active grip states','Shift + right-click Object Snap override menu','Grip modes: Stretch / Move / Rotate / Scale / Mirror','Shift-click removes from selection; Ctrl+A selects all; Delete erases selection','ESC transaction rollback remains active']},{heading:'Boundary',lines:['Automated PASS is limited to implemented 2D alignment scope.','Full vendor parity, every entity-specific multifunction grip and manual feel testing remain separate evidence.']}]);log('V31QA '+r.status)}
function v31CoordinateQaPanel(){const r=v31CoordinateQaData();showHelpPanel('iCAD 3.1 Coordinate Input QA',[{heading:'Formats',lines:['Absolute: 100,50 or #100,50','Relative Cartesian: @20,-5','Relative Polar: @50<30','Direct distance: enter a number after the first point']},{heading:'Parser',lines:r.map(x=>`${x.input}: ${x.pass?'PASS':'FAIL'} → ${x.result?x.result.x.toFixed(3)+','+x.result.y.toFixed(3):'invalid'}`)}]);log('COORDQA '+r.filter(x=>x.pass).length+'/'+r.length)}
function v31GripQaPanel(){const r=v31GripQaData();showHelpPanel('iCAD 3.1 Grip Alignment QA',[{heading:'Grip Counts',lines:r.map(x=>`${x.type}: ${x.count}/${x.expected} ${x.pass?'PASS':'FAIL'}`)},{heading:'Operation',lines:['Click a blue grip to make it hot.','Enter or Space cycles Stretch → Move → Rotate → Scale → Mirror.','Right-click a hot grip opens all modes and Copy.','Click a destination point to complete; Esc rolls back.']}]);log('GRIP31QA '+r.filter(x=>x.pass).length+'/'+r.length)}

window.__iCAD_V31_ALIGNMENT_QA__={version:'3.1',parsePoint:v31ParsePoint,coordinate:v31CoordinateQaData,grips:v31GripQaData,lifecycle:v31LifecycleProbe,coordinateDrawing:v31CoordinateDrawingProbe,gripOperation:v31GripOperationProbe,multipleRepeat:v31MultipleRepeatProbe,contextMenu:v31ContextMenuProbe,selectionState:v31SelectionStateProbe,runAll:v31RunQa};
function v31Init(){v31SetBrand();v31SetModeBase('SELECT');mode='SELECT';v31UpdateDyn();log(`iCAD ${V31_VERSION} ${V31_NAME}: alignment layer ready`);if(new URLSearchParams(location.search).get('v31qa')==='1')setTimeout(()=>{const pre=document.createElement('pre');pre.id='v31-alignment-report';pre.textContent=JSON.stringify(v31RunQa(),null,2);pre.style.cssText='position:fixed;z-index:2147483647;inset:8px;background:#111;color:#9f9;padding:12px;overflow:auto;white-space:pre-wrap';document.body.appendChild(pre)},650)}
v31Init();
