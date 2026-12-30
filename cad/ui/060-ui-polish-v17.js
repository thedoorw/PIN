
(()=>{'use strict';
const UI17='iCAD 3.2 F1 UI Polish v17';
const menu17={version:UI17};
function runInput17(value){return typeof v31RunCommandInput==='function'?v31RunCommandInput(value):cmd(value)}
function state312(){return typeof v312State!=='undefined'?v312State:null}
function state313(){return typeof v313State!=='undefined'?v313State:null}
function stateM2(){return window.__iCAD_M2__?.state||null}
function stateGeo(){return window.__iCAD_GEOMETRY_OPTIONS__?.state||null}
function activeItems17(){
  const m=String(mode||'SELECT').toUpperCase(),g=stateGeo(),s2=state312(),s3=state313(),cm=stateM2();
  const items=[
    {label:'完成 '+m,hint:'Enter',action:()=>v31FinishCurrent('right-click')},
    {label:'取消 '+m,hint:'Esc',action:()=>cancelActiveCommandToSelect('Cancel')},
    '-'
  ];
  if(['PLINE','SPLINE','REVISION','SKETCH'].includes(m))items.push({label:'閉合 Close',hint:'C',action:()=>{closePolylineFromCommand();v31EndCommand(m+' closed')}});
  if(['LINE','PLINE','SPLINE','REVISION','SKETCH'].includes(m))items.push({label:'復原上一點 Undo',hint:'U',action:undoOpenDrawVertex});
  if(m==='LINE'&&basePoint&&s2?.lineStart)items.push({label:'閉合至第一點',hint:'C',action:()=>v312CloseLine()});
  if(m==='CIRCLE'&&basePoint)items.push({label:'直徑 Diameter',hint:'D',checked:!!s2?.circleDiameter,action:()=>runInput17('D')});
  if(m==='ARC'){
    const points=g?.arc?.points||[],method=g?.arc?.method||'3P';
    if(!points.length)items.push(
      {label:'中心－起點－終點',hint:'C',action:()=>runInput17('C')},
      {label:'起點－中心－終點',hint:'SCE',action:()=>runInput17('SCE')},
      {label:'起點－中心－角度',hint:'SCA',action:()=>runInput17('SCA')},
      {label:'起點－終點－角度',hint:'SEA',action:()=>runInput17('SEA')}
    );
    if(points.length>=2&&['CENTER_START_END','START_CENTER_END'].includes(method))items.push(
      {label:'夾角 Angle',hint:'A',action:()=>runInput17('A')},
      {label:'弦長 Chord',hint:'L',action:()=>runInput17('L')}
    );
  }
  if(m==='RECT'&&g)items.push(
    {label:`倒角 Chamfer ${g.rect.chamfer1},${g.rect.chamfer2}`,hint:'C',action:()=>runInput17('C')},
    {label:`圓角 Fillet ${g.rect.fillet}`,hint:'F',action:()=>runInput17('F')},
    {label:`寬度 Width ${g.rect.width}`,hint:'W',action:()=>runInput17('W')},
    {label:'尺寸 Dimensions',hint:'D',action:()=>runInput17('D')},
    {label:'面積 Area',hint:'A',action:()=>runInput17('A')}
  );
  if(m==='FILLET'&&g)items.push(
    {label:`半徑 Radius ${g.fillet.radius}`,hint:'R',action:()=>runInput17('R')},
    {label:'半徑歸零 Zero',hint:'Z',action:()=>runInput17('Z')},
    {label:'單一 Polyline 頂點 Vertex',hint:'V',checked:cm?.fillet?.polylineMode==='VERTEX',action:()=>runInput17('V')},
    {label:'整體 Polyline Whole',hint:'P',checked:cm?.fillet?.polylineMode==='WHOLE',action:()=>runInput17('P')},
    {label:'連續 Multiple',hint:'M',checked:!!g.fillet.multiple,action:()=>runInput17('M')}
  );
  if(m==='CHAMFER'&&g)items.push(
    {label:`距離 Distance ${g.chamfer.distance1},${g.chamfer.distance2}`,hint:'D',action:()=>runInput17('D')},
    {label:`角度 Angle ${g.chamfer.angle}°`,hint:'A',action:()=>runInput17('A')},
    {label:'距離歸零 Zero',hint:'Z',action:()=>runInput17('Z')},
    {label:'單一 Polyline 頂點 Vertex',hint:'V',checked:cm?.chamfer?.polylineMode==='VERTEX',action:()=>runInput17('V')},
    {label:'整體 Polyline Whole',hint:'P',checked:cm?.chamfer?.polylineMode==='WHOLE',action:()=>runInput17('P')},
    {label:'連續 Multiple',hint:'M',checked:!!g.chamfer.multiple,action:()=>runInput17('M')}
  );
  if(m==='OFFSET')items.push(
    {label:'通過點 Through',hint:'T',action:()=>runInput17('T')},
    {label:'刪除來源 Erase source',checked:!!s3?.offsetErase,action:()=>{if(s3){s3.offsetErase=!s3.offsetErase;log('OFFSET Erase '+(s3.offsetErase?'Yes':'No'))}}},
    {label:'圖層 Layer: '+(s3?.offsetLayer||'SOURCE'),action:()=>{if(s3){s3.offsetLayer=s3.offsetLayer==='SOURCE'?'CURRENT':'SOURCE';log('OFFSET Layer '+s3.offsetLayer)}}}
  );
  if(m==='TRIM')items.push({label:'全部作為切割邊',hint:'ALL',action:()=>cmd('TRIM ALL')},{label:'切換至 Extend',hint:'E',action:()=>runInput17('E')});
  if(m==='EXTEND')items.push({label:'全部作為邊界',hint:'ALL',action:()=>cmd('EXTEND ALL')},{label:'切換至 Trim',hint:'T',action:()=>runInput17('T')});
  if(m==='MIRROR')items.push({label:'保留來源物件',hint:'C',checked:!!s2?.mirrorCopy,action:()=>runInput17(s2?.mirrorCopy?'N':'C')});
  if(!['FILLET','CHAMFER'].includes(m))items.push({label:'連續 Multiple',checked:v31MultipleCommand===m,action:()=>{v31MultipleCommand=v31MultipleCommand===m?null:m;log('MULTIPLE '+(v31MultipleCommand||'OFF'))}});
  return items;
}
const contextBase17=v31ContextItems;
v31ContextItems=function(){if(v31GripSession)return[];return String(mode||'SELECT').toUpperCase()==='SELECT'?contextBase17():activeItems17()};
const menuBase17=v31Menu;
v31Menu=function(items,title,x,y){const out=menuBase17(items,title,x,y),popup=document.getElementById('menupopup');if(popup)popup.classList.toggle('icad-command-context-v17',String(title||'').endsWith('選項'));return out};
function diagnosticState17(){
  const labels=[...(menuDefs?.['檔案(F)']||[]),...(menuDefs?.['工具(T)']||[])].flat().map(String).join('|').toUpperCase();
  return {commandOnly:['DXFREPORT','DXFROUNDTRIP','DWGSTATUS'].every(c=>!labels.includes(c)),commands:['DXFREPORT','DXFROUNDTRIP','DWGSTATUS'],linetypeManagerButton:!!document.getElementById('TOP_LTYPE_MANAGER'),linetypeManagerCommand:true};
}
Object.assign(menu17,{activeItems:activeItems17,contextItems:()=>v31ContextItems(),diagnosticState:diagnosticState17,state:()=>({mode:String(mode),labels:v31ContextItems().filter(x=>x&&typeof x==='object').map(x=>x.label),diagnostics:diagnosticState17()})});
window.__iCAD_UI_POLISH_V17__=menu17;
const title17=document.querySelector('.doc-title');if(title17)title17.textContent='iCAD 3.2　F1 Professional Fill System｜UI Polish v17';
const badge17=document.querySelector('.badge');if(badge17)badge17.textContent='3.2: F1 UI17';
document.title='iCAD 3.2 | F1 Professional Fill System | UI Polish v17';
log(UI17+' ready · command-aware shortcut menus restored · diagnostics remain command-only');
})();
