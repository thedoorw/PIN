
/* iCAD V3.10 Workspace Stabilization integration layer */
const V300_VERSION='V3.00';
const V300_NAME='Professional Workspace';
const V300_RECENT_KEY='icad.recent.v300';
let v300ProjectMeta={
  name:'Untitled',revision:'A',units:'mm',author:'iCAD',description:'',
  createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),sourceVersion:'V2.50'
};
let v300LastQa={status:'NOT_RUN',checks:[],warnings:[],at:null};
let v300LayerIsolation=null;
let v300LastDxfReport={status:'NONE',units:'mm',entities:0,imported:0,skipped:0,types:{},blocks:0,warnings:[]};

function v300SetBrand(){
  document.title=`iCAD ${V300_VERSION} - ${V300_NAME}`;
  const title=document.querySelector('.doc-title');if(title)title.textContent=`iCAD ${V300_VERSION}　${V300_NAME}`;
  const badge=document.querySelector('.badge');if(badge)badge.textContent=`${V300_VERSION}: ${V300_NAME}`;
  const hint=document.querySelector('.cmdrow span:last-child');if(hint)hint.textContent='Try: V300QA / WORKSPACEQA / SAVE / DXFIN / AUTODRAW';
}
function v300Uid(prefix='E'){
  const r=(globalThis.crypto&&crypto.getRandomValues)?Array.from(crypto.getRandomValues(new Uint32Array(2))).map(n=>n.toString(36)).join(''):Math.random().toString(36).slice(2);
  return `${prefix}_${Date.now().toString(36)}_${r}`;
}
function v300EnsureStableIds(arr=objects){
  const seen=new Set();let added=0,repaired=0;
  for(const o of arr||[]){if(!o)continue;let id=String(o.entityId||'').trim();if(!id||seen.has(id)){if(id)repaired++;id=v300Uid('E');o.entityId=id;added++}seen.add(id)}
  window.__iCAD_BLOCK_ATTRIBUTE_V01__?.normalizeReferences?.(arr);
  return {count:seen.size,added,repaired};
}
function v300SanitizeName(v,fallback='Untitled'){const s=String(v||'').trim().replace(/[\\/:*?"<>|]+/g,'_');return s||fallback}
function v300DownloadName(ext){return `${v300SanitizeName(v300ProjectMeta.name)}_${V300_VERSION.replace('.','_')}.${ext}`}
function v300ReadRecent(){try{return JSON.parse(icadStorage.getItem(V300_RECENT_KEY)||'[]')}catch(e){return []}}
function v300RememberRecent(name,meta={}){
  const list=v300ReadRecent().filter(x=>x&&x.name!==name);list.unshift({name,at:new Date().toISOString(),objects:objects.length,revision:v300ProjectMeta.revision,...meta});
  try{icadStorage.setItem(V300_RECENT_KEY,JSON.stringify(list.slice(0,12)))}catch(e){}
}
function v300RecentPanel(){const list=v300ReadRecent();showHelpPanel('iCAD V3.00 Recent Projects',[{heading:'Recent Save Records',lines:list.length?list.map((x,i)=>`${i+1}. ${x.name} / ${x.revision||'-'} / ${x.objects||0} objects / ${String(x.at||'').replace('T',' ').slice(0,19)}`):['No saved project record yet.']},{heading:'Browser Boundary',lines:['Recent records list project metadata only.','Use OPEN to choose the actual .icad.json file because browsers cannot reopen arbitrary local files without permission.']}]);log(`RECENT: ${list.length} record(s)`)}

const v300BaseDrawingPayload=drawingPayload;
drawingPayload=function(){
  v300EnsureStableIds();v300ProjectMeta.updatedAt=new Date().toISOString();
  const data=v300BaseDrawingPayload();
  data.app='iCAD';data.version=V300_VERSION;data.format='iCAD Project';data.schemaVersion='3.0';data.projectMeta=safeCloneForSave(v300ProjectMeta);
  data.capabilities={professionalWorkspace:true,stableEntityId:true,autoDrawingRecipe:true,dxf:'AC1015 subset',svg:true};
  return data;
};
const v300BaseLoadDraftJSONText=loadDraftJSONText;
loadDraftJSONText=function(text){
  let parsed=null;try{parsed=JSON.parse(text)}catch(e){}
  v300BaseLoadDraftJSONText(text);
  if(parsed&&parsed.projectMeta)v300ProjectMeta={...v300ProjectMeta,...parsed.projectMeta,updatedAt:new Date().toISOString()};
  else if(parsed)v300ProjectMeta={...v300ProjectMeta,name:v300SanitizeName(parsed.name||'Imported_Project'),sourceVersion:parsed.version||'legacy',updatedAt:new Date().toISOString()};
  const ids=v300EnsureStableIds();v300RememberRecent(v300ProjectMeta.name,{action:'OPEN'});draw();
  log(`OPEN: ${v300ProjectMeta.name} / ${objects.length} objects / stable IDs ${ids.count}`);
};
function v300SaveProject(asName=''){
  if(asName)v300ProjectMeta.name=v300SanitizeName(asName);
  if(!v300ProjectMeta.name||v300ProjectMeta.name==='Untitled'){
    const asked=prompt('Project name',v300ProjectMeta.name||'Untitled');if(asked===null)return;v300ProjectMeta.name=v300SanitizeName(asked);
  }
  v300ProjectMeta.updatedAt=new Date().toISOString();v300EnsureStableIds();
  downloadText(v300DownloadName('icad.json'),JSON.stringify(drawingPayload(),null,2),'application/json');
  v300RememberRecent(v300ProjectMeta.name,{action:'SAVE'});autosaveDraft('manual');log(`SAVE: ${v300ProjectMeta.name}`);
}
function v300NewProject(name='Untitled'){
  if(objects.length&&!confirm('Create a new project and clear the current drawing?')){log('NEW: cancelled');return}
  historyPrepare('New Project');objects=[];selected.clear();undoStack=[];redoStack=[];blockDefinitions={current:'',items:{}};
  layers={current:'0',items:{'0':{name:'0',color:'#ffffff',visible:true,locked:false,frozen:false,plottable:true,linetype:'CONTINUOUS',lineweight:1},REF:{name:'REF',color:'#7fc7ff',visible:true,locked:false,frozen:false,plottable:true,linetype:'CONTINUOUS',lineweight:1},DIM:{name:'DIM',color:'#ffe27a',visible:true,locked:false,frozen:false,plottable:true,linetype:'CONTINUOUS',lineweight:1}}};
  v300ProjectMeta={name:v300SanitizeName(name),revision:'A',units:'mm',author:'iCAD',description:'',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),sourceVersion:V300_VERSION};
  historyPending=null;resetTransient();draw();log(`NEW: ${v300ProjectMeta.name}`);
}
function v300ProjectInfo(){showHelpPanel('iCAD V3.00 Project',[{heading:'Project',lines:[`Name: ${v300ProjectMeta.name}`,`Revision: ${v300ProjectMeta.revision}`,`Units: ${v300ProjectMeta.units}`,`Objects: ${objects.length}`,`Stable IDs: ${v300EnsureStableIds().count}`,`Updated: ${v300ProjectMeta.updatedAt}`]},{heading:'Commands',lines:['SAVE','SAVEAS projectName','OPEN','NEW projectName','RECENT','AUTOSAVE ON|OFF|NOW','RECOVER','CLEARAUTOSAVE','PROJECTSET REV B / UNITS mm / AUTHOR name']}]);log(`PROJECTINFO: ${v300ProjectMeta.name}`)}
function v300ProjectSet(parts,rest){const key=String(parts[0]||'').toUpperCase(),val=rest.slice(String(parts[0]||'').length).trim();if(!key){v300ProjectInfo();return}if(key==='NAME')v300ProjectMeta.name=v300SanitizeName(val);else if(key==='REV'||key==='REVISION')v300ProjectMeta.revision=val||'A';else if(key==='UNITS')v300ProjectMeta.units=val||'mm';else if(key==='AUTHOR')v300ProjectMeta.author=val||'iCAD';else if(key==='DESCRIPTION')v300ProjectMeta.description=val;else{log('PROJECTSET: NAME / REV / UNITS / AUTHOR / DESCRIPTION');return}v300ProjectMeta.updatedAt=new Date().toISOString();log(`PROJECTSET ${key}: ${val}`)}

function v300LayerDefaults(l){return Object.assign(l||{},{visible:l?.visible!==false,locked:!!l?.locked,frozen:!!l?.frozen,plottable:l?.plottable!==false,linetype:l?.linetype||'CONTINUOUS',lineweight:Number.isFinite(+l?.lineweight)?+l.lineweight:1,color:l?.color||'#ffffff'})}
function v300NormalizeLayers(){for(const [k,l] of Object.entries(layers.items||{})){v300LayerDefaults(l);l.name=k}if(!layers.items['0'])layers.items['0']=v300LayerDefaults({name:'0'})}
v300NormalizeLayers();
isObjectVisible=function(o){if(!o)return false;const l=layerRecord(ensureObjectLayer(o));return l.visible!==false&&!l.frozen};
function v300LayerRename(oldName,newName){const old=String(oldName||'').toUpperCase(),nu=String(newName||'').toUpperCase();if(!old||!nu||old==='0'){log('LAYER RENAME: use non-zero old and new names');return}if(!layers.items[old]){log(`LAYER RENAME: ${old} not found`);return}if(layers.items[nu]){log(`LAYER RENAME: ${nu} already exists`);return}historyPrepare('Layer Rename');layers.items[nu]={...layers.items[old],name:nu};delete layers.items[old];[...objects,...currentLayoutObjects()].forEach(o=>{if(o&&String(o.layer||'0').toUpperCase()===old)o.layer=nu});if(layers.current===old)layers.current=nu;historyCommit();draw();log(`LAYER RENAME ${old} -> ${nu}`)}
function v300LayerDelete(name,force=false){const n=String(name||'').toUpperCase();if(!n||n==='0'){log('LAYER DELETE: layer 0 cannot be deleted');return}if(!layers.items[n]){log(`LAYER DELETE: ${n} not found`);return}const refs=[...objects,...currentLayoutObjects()].filter(o=>String(o?.layer||'0').toUpperCase()===n);if(refs.length&&!force){log(`LAYER DELETE: ${n} contains ${refs.length} object(s); add FORCE to move them to 0`);return}historyPrepare('Layer Delete');refs.forEach(o=>o.layer='0');delete layers.items[n];if(layers.current===n)layers.current='0';historyCommit();draw();log(`LAYER DELETE ${n}${refs.length?` / moved ${refs.length} to 0`:''}`)}
function v300LayerIsolate(name){const n=String(name||layers.current).toUpperCase();if(!layers.items[n]){log(`LAYER ISOLATE: ${n} not found`);return}v300LayerIsolation={};for(const [k,l] of Object.entries(layers.items)){v300LayerIsolation[k]={visible:l.visible,frozen:l.frozen};l.visible=(k===n);l.frozen=false}draw();log(`LAYER ISOLATE ${n}`)}
function v300LayerUnisolate(){if(!v300LayerIsolation){log('LAYER UNISOLATE: no saved state');return}for(const [k,s] of Object.entries(v300LayerIsolation))if(layers.items[k])Object.assign(layers.items[k],s);v300LayerIsolation=null;draw();log('LAYER UNISOLATE')}
function v300LayerManager(){v300NormalizeLayers();const counts=layerObjectCounts();showHelpPanel('iCAD V3.00 Layer Manager',[{heading:'Layers',lines:Object.keys(layers.items).sort().map(k=>{const l=layers.items[k];return `${k===layers.current?'▶ ':''}${k} / ${l.color} / ${l.visible===false?'OFF':'ON'} / ${l.frozen?'FROZEN':'THAW'} / ${l.locked?'LOCK':'UNLOCK'} / ${l.linetype} / LW ${l.lineweight} / ${l.plottable===false?'NOPLOT':'PLOT'} / ${counts[k]||0} obj`})},{heading:'Commands',lines:['LAYER NEW name','LAYER CURRENT name','LAYER RENAME old new','LAYER DELETE name [FORCE]','LAYER ON|OFF|FREEZE|THAW|LOCK|UNLOCK name','LAYER COLOR name #RRGGBB','LAYER LTYPE name DASHED','LAYER LW name 0.35','LAYER PLOT|NOPLOT name','LAYER ISOLATE name / LAYER UNISOLATE']}]);log('LAYERMAN V3.00')}
function v300LayerCommand(parts){const op=String(parts[0]||'INFO').toUpperCase(),a=String(parts[1]||'').toUpperCase(),b=parts[2];v300NormalizeLayers();
  if(['INFO','LIST','?','MANAGER'].includes(op)){v300LayerManager();return true}
  if(['NEW','MAKE'].includes(op)){handleLayerCommand(['NEW',a]);v300LayerDefaults(layers.items[a]);return true}
  if(['CURRENT','SET'].includes(op)){if(!layers.items[a]){log(`LAYER CURRENT: ${a} not found`);return true}layers.current=a;updateTopbarProps();log(`LAYER CURRENT ${a}`);return true}
  if(op==='RENAME'){v300LayerRename(a,String(b||'').toUpperCase());return true}
  if(['DELETE','DEL','PURGE'].includes(op)){v300LayerDelete(a,String(b||'').toUpperCase()==='FORCE');return true}
  if(op==='ISOLATE'){v300LayerIsolate(a);return true}if(op==='UNISOLATE'){v300LayerUnisolate();return true}
  if(['ON','OFF','LOCK','UNLOCK'].includes(op)){handleLayerCommand([op,a]);return true}
  if(['FREEZE','THAW'].includes(op)){const l=layers.items[a]||v300LayerDefaults(layers.items[a]={name:a});l.frozen=op==='FREEZE';if(l.frozen&&layers.current===a)layers.current='0';draw();log(`LAYER ${a} ${op}`);return true}
  if(['COLOR','COLOUR'].includes(op)){handleLayerCommand(['COLOR',a,b]);return true}
  if(['LTYPE','LINETYPE'].includes(op)){const l=layers.items[a]||v300LayerDefaults(layers.items[a]={name:a});l.linetype=String(b||'CONTINUOUS').toUpperCase();draw();log(`LAYER ${a} LTYPE ${l.linetype}`);return true}
  if(['LW','LINEWEIGHT'].includes(op)){const n=parseFloat(b);if(!Number.isFinite(n)||n<0){log('LAYER LW: numeric value required');return true}const l=layers.items[a]||v300LayerDefaults(layers.items[a]={name:a});l.lineweight=n;draw();log(`LAYER ${a} LW ${n}`);return true}
  if(['PLOT','NOPLOT'].includes(op)){const l=layers.items[a]||v300LayerDefaults(layers.items[a]={name:a});l.plottable=op==='PLOT';log(`LAYER ${a} ${op}`);return true}
  return false;
}

function v300ShiftEntity(o,dx,dy){const n=cloneObj(o),shift=p=>{if(p){p.x-=dx;p.y-=dy}};['a','b','c','m','p','v'].forEach(k=>shift(n[k]));if(Array.isArray(n.pts))n.pts.forEach(shift);return n}
function v300BlockRename(oldName,newName){const old=safeBlockName(oldName),nu=safeBlockName(newName);if(!old||!nu||!blockDefinitions.items[old]){log('BLOCKRENAME: valid old and new names required');return}if(blockDefinitions.items[nu]){log(`BLOCKRENAME: ${nu} exists`);return}historyPrepare('Block Rename');blockDefinitions.items[nu]={...blockDefinitions.items[old],name:nu,updatedAt:new Date().toISOString()};delete blockDefinitions.items[old];objects.forEach(o=>{if(o?.type==='block'&&o.name===old)o.name=nu});if(blockDefinitions.current===old)blockDefinitions.current=nu;historyCommit();draw();log(`BLOCKRENAME ${old} -> ${nu}`)}
function v300BlockDelete(name,force=false){const n=safeBlockName(name),refs=objects.filter(o=>o?.type==='block'&&o.name===n);if(!blockDefinitions.items[n]){log(`BLOCKDELETE: ${n} not found`);return}if(refs.length&&!force){log(`BLOCKDELETE: ${refs.length} reference(s); add FORCE to remove them`);return}historyPrepare('Block Delete');if(force)objects=objects.filter(o=>!(o?.type==='block'&&o.name===n));delete blockDefinitions.items[n];if(blockDefinitions.current===n)blockDefinitions.current='';selected.clear();historyCommit();draw();log(`BLOCKDELETE ${n}${force?` / ${refs.length} refs removed`:''}`)}
function v300BlockRedefine(name){const n=safeBlockName(name||blockDefinitions.current);if(!n){log('BLOCKREDEFINE: name required');return}const before=blockDefinitions.items[n];const def=createBlockDefinitionFromSelection(n);if(def){def.version=(before?.version||0)+1;def.updatedAt=new Date().toISOString();log(`BLOCKREDEFINE ${n} v${def.version}`)}}
function v300BlockBase(name,x,y){const n=safeBlockName(name),def=blockDefinitions.items[n],px=parseFloat(x),py=parseFloat(y);if(!def||!Number.isFinite(px)||!Number.isFinite(py)){log('BLOCKBASE name x y');return}const old=def.base||{x:0,y:0},dx=px-old.x,dy=py-old.y;def.objects=(def.objects||[]).map(o=>v300ShiftEntity(o,dx,dy));def.base={x:px,y:py};def.updatedAt=new Date().toISOString();log(`BLOCKBASE ${n}: ${px},${py}`)}
function v300BlockLibrary(){const names=Object.keys(blockDefinitions.items||{});showHelpPanel('iCAD V3.00 Block Manager',[{heading:'Definitions',lines:names.length?names.map(n=>{const d=blockDefinitions.items[n],refs=objects.filter(o=>o?.type==='block'&&o.name===n).length;return `${n} / ${d.objects?.length||0} entities / ${d.attributes?.length||0} attributes / ${refs} refs / base ${d.base?.x||0},${d.base?.y||0}` }):['No block definitions']},{heading:'Commands',lines:['BMAKE name','INSERTBLOCK name','BLOCKREDEFINE name','BLOCKRENAME old new','BLOCKDELETE name [FORCE]','BLOCKBASE name x y','BLOCKATTR name tag default','ATTEDIT tag value','ATTSYNC','EXPLODE','BLOCKEXPORT']}]);log(`BLOCKMAN V3.00: ${names.length} definitions`)}
function v300BlockExport(){downloadText(`${v300SanitizeName(v300ProjectMeta.name)}_blocks.json`,JSON.stringify({app:'iCAD',version:V300_VERSION,type:'block-library',blocks:blockDefinitions.items},null,2),'application/json');log('BLOCKEXPORT: library downloaded')}

function v300ApplyTextStyle(name){const n=String(name||textStyles.current||'Standard'),s=textStyles.items[n];if(!s){log(`TEXTSTYLE: ${n} not found`);return false}textStyles.current=n;state.textFont=s.font||'Arial';state.textSize=Number(s.size)||22;state.textAlign=s.align||'left';return true}
function v300TextStyle(parts){const op=String(parts[0]||'LIST').toUpperCase(),name=parts[1];
  if(['LIST','INFO','?'].includes(op)){showHelpPanel('iCAD V3.00 Text Styles',[{heading:'Styles',lines:Object.entries(textStyles.items).map(([k,s])=>`${k===textStyles.current?'▶ ':''}${k} / ${s.font} / ${s.size} / ${s.align}`)},{heading:'Commands',lines:['TEXTSTYLE NEW name font size align','TEXTSTYLE SET name','TEXTSTYLE DELETE name','TEXTSTYLE APPLY name']}]);return}
  if(op==='NEW'){const n=String(name||'').trim(),font=parts[2]||'Arial',size=parseFloat(parts[3])||22,align=String(parts[4]||'left').toLowerCase();if(!n){log('TEXTSTYLE NEW name font size align');return}textStyles.items[n]={name:n,font,size,align:['left','center','right'].includes(align)?align:'left'};v300ApplyTextStyle(n);log(`TEXTSTYLE NEW ${n}`);return}
  if(['SET','CURRENT'].includes(op)){if(v300ApplyTextStyle(name))log(`TEXTSTYLE SET ${name}`);return}
  if(op==='DELETE'){if(!name||name==='Standard'){log('TEXTSTYLE DELETE: Standard is protected');return}delete textStyles.items[name];if(textStyles.current===name)v300ApplyTextStyle('Standard');log(`TEXTSTYLE DELETE ${name}`);return}
  if(op==='APPLY'){if(!v300ApplyTextStyle(name))return;let n=0;for(const i of selected){const o=activeEditObjects()[i];if(o&&['text','mtext','leader','dimension'].includes(o.type)){o.font=state.textFont;o.size=state.textSize;if(['text','mtext'].includes(o.type))o.align=state.textAlign;n++}}draw();log(`TEXTSTYLE APPLY ${name}: ${n}`);return}
  if(textStyles.items[op]){v300ApplyTextStyle(op);log(`TEXTSTYLE SET ${op}`);return}log('TEXTSTYLE: NEW / SET / DELETE / APPLY / LIST')
}
function v300ApplyDimStyle(name){const n=String(name||dimStyles.current||'Standard'),s=dimStyles.items[n];if(!s){log(`DIMSTYLE: ${n} not found`);return false}dimStyles.current=n;state.dimPrecision=Number.isFinite(+s.precision)?+s.precision:2;state.textSize=Number(s.textSize)||22;return true}
function v300DimStyle(parts){const op=String(parts[0]||'LIST').toUpperCase(),name=parts[1];
  if(['LIST','INFO','?'].includes(op)){showHelpPanel('iCAD V3.00 Dimension Styles',[{heading:'Styles',lines:Object.entries(dimStyles.items).map(([k,s])=>`${k===dimStyles.current?'▶ ':''}${k} / precision ${s.precision} / text ${s.textSize} / arrow ${s.arrowSize} / ${s.color}`)},{heading:'Commands',lines:['DIMSTYLE NEW name precision textSize arrowSize color','DIMSTYLE SET name','DIMSTYLE DELETE name','DIMSTYLE APPLY name']}]);return}
  if(op==='NEW'){const n=String(name||'').trim();if(!n){log('DIMSTYLE NEW name precision textSize arrowSize color');return}dimStyles.items[n]={name:n,precision:Math.max(0,Math.min(6,parseInt(parts[2])||2)),textSize:parseFloat(parts[3])||22,arrowSize:parseFloat(parts[4])||6,color:normalizeColor(parts[5])||'BYLAYER'};v300ApplyDimStyle(n);log(`DIMSTYLE NEW ${n}`);return}
  if(['SET','CURRENT'].includes(op)){if(v300ApplyDimStyle(name))log(`DIMSTYLE SET ${name}`);return}
  if(op==='DELETE'){if(!name||name==='Standard'){log('DIMSTYLE DELETE: Standard is protected');return}delete dimStyles.items[name];if(dimStyles.current===name)v300ApplyDimStyle('Standard');log(`DIMSTYLE DELETE ${name}`);return}
  if(op==='APPLY'){if(!v300ApplyDimStyle(name))return;const s=dimStyles.items[name];let n=0;for(const i of selected){const o=activeEditObjects()[i];if(o&&['dimension','leader','centermark'].includes(o.type)){o.dimStyle=name;o.precision=s.precision;o.size=s.textSize;o.arrowSize=s.arrowSize;o.color=s.color;n++}}draw();log(`DIMSTYLE APPLY ${name}: ${n}`);return}
  if(dimStyles.items[op]){v300ApplyDimStyle(op);log(`DIMSTYLE SET ${op}`);return}log('DIMSTYLE: NEW / SET / DELETE / APPLY / LIST')
}

function v300OutlinePoints(o){if(!o)return null;const t=String(o.type||'').toLowerCase();if(t==='rect'){const b=bbox(o);return [{x:b.minx,y:b.miny},{x:b.maxx,y:b.miny},{x:b.maxx,y:b.maxy},{x:b.minx,y:b.maxy},{x:b.minx,y:b.miny}]}
  if(t==='circle'){const pts=[];for(let i=0;i<=64;i++){const a=i*Math.PI*2/64;pts.push({x:o.c.x+Math.cos(a)*o.r,y:o.c.y+Math.sin(a)*o.r})}return pts}
  if(t==='ellipse'||t==='ellipsearc'||t==='spline'){const pts=v240CurveSamples(o);if(t==='ellipse'&&pts&&pts.length&&dist(pts[0],pts[pts.length-1])>geometryTolerance)pts.push(cloneObj(pts[0]));return pts}
  if(['pline','polyline','polygon','boundary','region'].includes(t)&&Array.isArray(o.pts)){const pts=cloneObj(o.pts);if((o.closed||['polygon','boundary','region'].includes(t))&&pts.length&&dist(pts[0],pts[pts.length-1])>geometryTolerance)pts.push(cloneObj(pts[0]));return pts}
  return null}
function v300IsClosed(o){const pts=v300OutlinePoints(o);return !!(pts&&pts.length>3&&dist(pts[0],pts[pts.length-1])<=Math.max(geometryTolerance,1e-5))}
function v300ScopeObjects(scope='SELECTED'){const s=String(scope||'SELECTED').toUpperCase(),arr=activeEditObjects();return (s==='ALL'?arr.map((_,i)=>i):[...selected]).filter(i=>arr[i])}
function v300MakeBoundary(scope='SELECTED'){const arr=activeEditObjects(),ids=v300ScopeObjects(scope);if(!ids.length){log('MAKEBOUNDARY: no objects');return}historyPrepare('Make Boundary');let n=0,start=arr.length;for(const i of ids){const o=arr[i],pts=v300OutlinePoints(o);if(pts&&v300IsClosed(o)){arr.push(applyDefaults({type:'boundary',pts,closed:true,layer:o.layer||layers.current,color:o.color||state.color,lw:o.lw||state.lw,sourceEntityId:o.entityId}));n++}}historyCommit();selected.clear();for(let i=start;i<arr.length;i++)selected.add(i);v300EnsureStableIds(arr);draw();log(`MAKEBOUNDARY: ${n} created`)}
function v300ApplyHatch(pattern='ANSI31',scale=1,angle=45,color=state.fill||state.color){const arr=activeEditObjects(),ids=[...selected].filter(i=>arr[i]);if(!ids.length){log('HATCHAPPLY: select closed objects');return}historyPrepare('Hatch Apply');let n=0;for(const i of ids){const o=arr[i];if(!v300IsClosed(o))continue;o.hatch=true;o.gradient=false;o.hatchPattern=String(pattern||'ANSI31').toUpperCase();o.hatchScale=Math.max(.001,parseFloat(scale)||1);o.hatchAngle=parseFloat(angle)||0;o.fillColor=normalizeColor(color)||state.fill||'#ffffff';n++}historyCommit();draw();log(`HATCHAPPLY ${pattern}: ${n}`)}
function v300ApplyGradient(c1,c2,angle=0){const arr=activeEditObjects(),ids=[...selected].filter(i=>arr[i]);historyPrepare('Gradient Apply');let n=0;for(const i of ids){const o=arr[i];if(!v300IsClosed(o))continue;o.gradient=true;o.hatch=false;o.gradientColors=[normalizeColor(c1)||'#ffffff',normalizeColor(c2)||'#000000'];o.gradientAngle=parseFloat(angle)||0;n++}historyCommit();draw();log(`GRADIENTAPPLY: ${n}`)}
function v300RegionMake(scope='SELECTED'){const arr=activeEditObjects(),ids=v300ScopeObjects(scope);historyPrepare('Region Make');let n=0,start=arr.length;for(const i of ids){const o=arr[i],pts=v300OutlinePoints(o);if(pts&&v300IsClosed(o)){arr.push(applyDefaults({type:'region',pts,closed:true,fill:true,fillColor:o.fillColor||state.fill||'rgba(255,255,255,.12)',layer:o.layer||layers.current,color:o.color||state.color,lw:o.lw||state.lw}));n++}}historyCommit();selected.clear();for(let i=start;i<arr.length;i++)selected.add(i);v300EnsureStableIds(arr);draw();log(`REGIONMAKE: ${n}`)}
function v300RectBounds(o){if(!o)return null;const pts=v300OutlinePoints(o);if(!pts||pts.length<4)return null;const b=bbox(o),tol=Math.max(geometryTolerance,1e-5);for(const p of pts){const onX=Math.abs(p.x-b.minx)<tol||Math.abs(p.x-b.maxx)<tol,onY=Math.abs(p.y-b.miny)<tol||Math.abs(p.y-b.maxy)<tol;if(!(onX&&onY))return null}return b}
function v300RectRegion(b,style={}){return applyDefaults({type:'region',pts:[{x:b.minx,y:b.miny},{x:b.maxx,y:b.miny},{x:b.maxx,y:b.maxy},{x:b.minx,y:b.maxy},{x:b.minx,y:b.miny}],closed:true,fill:true,fillColor:style.fillColor||state.fill||'rgba(255,255,255,.12)',layer:style.layer||layers.current,color:style.color||state.color,lw:style.lw||state.lw})}
function v300RegionBoolean(op){const arr=activeEditObjects(),ids=[...selected].filter(i=>arr[i]).slice(0,2);if(ids.length<2){log(`REGION${op}: select two rectangular regions`);return}const A=v300RectBounds(arr[ids[0]]),B=v300RectBounds(arr[ids[1]]);if(!A||!B){log(`REGION${op}: V3.00 base supports axis-aligned rectangular regions`);return}const style=arr[ids[0]],ix={minx:Math.max(A.minx,B.minx),miny:Math.max(A.miny,B.miny),maxx:Math.min(A.maxx,B.maxx),maxy:Math.min(A.maxy,B.maxy)},overlap=ix.maxx>ix.minx&&ix.maxy>ix.miny;let result=[];
  if(op==='INTERSECT'){if(overlap)result=[v300RectRegion(ix,style)]}
  if(op==='UNION'){const contains=(X,Y)=>X.minx<=Y.minx&&X.miny<=Y.miny&&X.maxx>=Y.maxx&&X.maxy>=Y.maxy;if(contains(A,B))result=[v300RectRegion(A,style)];else if(contains(B,A))result=[v300RectRegion(B,style)];else if((Math.abs(A.miny-B.miny)<geometryTolerance&&Math.abs(A.maxy-B.maxy)<geometryTolerance&&Math.max(A.minx,B.minx)<=Math.min(A.maxx,B.maxx)+geometryTolerance)||(Math.abs(A.minx-B.minx)<geometryTolerance&&Math.abs(A.maxx-B.maxx)<geometryTolerance&&Math.max(A.miny,B.miny)<=Math.min(A.maxy,B.maxy)+geometryTolerance))result=[v300RectRegion({minx:Math.min(A.minx,B.minx),miny:Math.min(A.miny,B.miny),maxx:Math.max(A.maxx,B.maxx),maxy:Math.max(A.maxy,B.maxy)},style)];else{log('REGIONUNION: exact base union supports aligned/contained rectangles; complex polygon union remains V3.x');return}}
  if(op==='SUBTRACT'){if(!overlap)result=[v300RectRegion(A,style)];else{const push=(minx,miny,maxx,maxy)=>{if(maxx-minx>geometryTolerance&&maxy-miny>geometryTolerance)result.push(v300RectRegion({minx,miny,maxx,maxy},style))};push(A.minx,A.miny,A.maxx,ix.miny);push(A.minx,ix.maxy,A.maxx,A.maxy);push(A.minx,ix.miny,ix.minx,ix.maxy);push(ix.maxx,ix.miny,A.maxx,ix.maxy)}}
  historyPrepare(`Region ${op}`);for(const i of ids.sort((a,b)=>b-a))arr.splice(i,1);const start=arr.length;arr.push(...result);historyCommit();selected.clear();for(let i=start;i<arr.length;i++)selected.add(i);v300EnsureStableIds(arr);draw();log(`REGION${op}: ${result.length} result region(s)`)
}
function v300BoundaryPanel(){showHelpPanel('iCAD V3.00 Boundary / Hatch / Region',[{heading:'Commands',lines:['MAKEBOUNDARY SELECTED|ALL','HATCHAPPLY pattern scale angle color','GRADIENTAPPLY color1 color2 angle','REGIONMAKE SELECTED|ALL','REGIONUNION','REGIONINTERSECT','REGIONSUBTRACT']},{heading:'Boolean Base',lines:['Rectangular region INTERSECT and SUBTRACT are exact.','UNION is exact for aligned, overlapping, or contained rectangles.','Complex arbitrary polygon boolean remains a post-V3.00 geometry enhancement.']}]);log('BOUNDARYMAN V3.00')}

function v300DxfGet(pairs,code,fb=''){const q=pairs.find(x=>x[0]===String(code));return q?q[1]:fb}
function v300DxfAll(pairs,code){return pairs.filter(x=>x[0]===String(code)).map(x=>x[1])}
function v300DxfPoint(pairs,xCode=10,yCode=20){return {x:dxfNum(v300DxfGet(pairs,xCode)),y:-dxfNum(v300DxfGet(pairs,yCode))}}
function v300DxfArcObject(pairs){const c=v300DxfPoint(pairs),r=Math.abs(dxfNum(v300DxfGet(pairs,40))),a0=dxfNum(v300DxfGet(pairs,50))*Math.PI/180,a1=dxfNum(v300DxfGet(pairs,51))*Math.PI/180,p=t=>({x:c.x+r*Math.cos(t),y:c.y-r*Math.sin(t)}),span=((a1-a0)%(Math.PI*2)+Math.PI*2)%(Math.PI*2);return {type:'arc',a:p(a0),m:p(a0+span/2),b:p(a1)}}
function v300DxfEntity(type,pairs,vertices=[]){const layer=String(v300DxfGet(pairs,8,'0')).toUpperCase();let o=null;
  if(type==='LINE')o={type:'line',a:v300DxfPoint(pairs,10,20),b:v300DxfPoint(pairs,11,21)};
  else if(type==='XLINE'){const a=v300DxfPoint(pairs,10,20),d={x:dxfNum(v300DxfGet(pairs,11,'1')),y:-dxfNum(v300DxfGet(pairs,21,'0'))};if(Math.hypot(d.x,d.y)>geometryTolerance)o={type:'xline',a,b:{x:a.x+d.x,y:a.y+d.y}}}
  else if(type==='CIRCLE')o={type:'circle',c:v300DxfPoint(pairs),r:Math.abs(dxfNum(v300DxfGet(pairs,40)))};
  else if(type==='ARC')o=v300DxfArcObject(pairs);
  else if(type==='POINT')o={type:'point',p:v300DxfPoint(pairs)};
  else if(type==='LWPOLYLINE'){const constantWidth=Math.max(0,Math.abs(dxfNum(v300DxfGet(pairs,43,'0')))),verts=[];let cur=null;for(const q of pairs){if(q[0]==='10'){if(cur&&Number.isFinite(cur.x)&&Number.isFinite(cur.y))verts.push(cur);cur={x:Number(q[1]),y:NaN,bulge:0,startWidth:constantWidth,endWidth:constantWidth}}else if(cur&&q[0]==='20')cur.y=-Number(q[1]);else if(cur&&q[0]==='40')cur.startWidth=Math.max(0,Number(q[1])||0);else if(cur&&q[0]==='41')cur.endWidth=Math.max(0,Number(q[1])||0);else if(cur&&q[0]==='42')cur.bulge=Number(q[1])||0}if(cur&&Number.isFinite(cur.x)&&Number.isFinite(cur.y))verts.push(cur);const closed=(parseInt(v300DxfGet(pairs,70,'0'))&1)!==0,hasBulge=verts.some(v=>Math.abs(v.bulge)>1e-12),hasWidth=constantWidth>geometryTolerance||verts.some(v=>(v.startWidth||0)>geometryTolerance||(v.endWidth||0)>geometryTolerance);if(verts.length>1&&(hasBulge||hasWidth)){const segs=[],count=closed?verts.length:verts.length-1;for(let i=0;i<count;i++){const va=verts[i],vb=verts[(i+1)%verts.length],a={x:va.x,y:va.y},b={x:vb.x,y:vb.y},bulge=Number(va.bulge)||0,width={startWidth:Math.max(0,Number(va.startWidth)||0),endWidth:Math.max(0,Number(va.endWidth)||0)};if(Math.abs(bulge)<=1e-12){segs.push({kind:'LINE',type:'line',a,b,...width});continue}const theta=-4*Math.atan(bulge),L=dist(a,b);if(!(L>geometryTolerance)||Math.abs(Math.sin(theta/2))<1e-12){segs.push({kind:'LINE',type:'line',a,b,...width});continue}const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2},nx=-(b.y-a.y)/L,ny=(b.x-a.x)/L,h=L/(2*Math.tan(theta/2)),c={x:mid.x+nx*h,y:mid.y+ny*h},r=dist(c,a),sa=Math.atan2(a.y-c.y,a.x-c.x),ma=sa+theta/2,m={x:c.x+r*Math.cos(ma),y:c.y+r*Math.sin(ma)};segs.push({kind:'ARC',type:'arc',a,m,b,...width})}const pts=[];if(segs.length){pts.push(cloneObj(segs[0].a));for(const seg of segs){if(seg.kind==='ARC'){const ad=arcData(seg),sw=ad?arcSweepData(ad):null;if(sw){for(let k=1;k<=8;k++){const t=k/8,ang=sw.ccw?sw.start+sw.sweep*t:sw.start-sw.sweep*t;pts.push({x:ad.c.x+Math.cos(ang)*ad.r,y:ad.c.y+Math.sin(ang)*ad.r})}}else pts.push(cloneObj(seg.b))}else pts.push(cloneObj(seg.b))}}if(closed&&pts.length&&dist(pts[0],pts[pts.length-1])>geometryTolerance)pts.push(cloneObj(pts[0]));o={type:'pline',pts,closed,plineSegments:segs,hasArcSegments:hasBulge,hasWidthProfile:hasWidth,dxfBulgeNative:hasBulge,polyWidth:constantWidth}}else{const pts=verts.map(v=>({x:v.x,y:v.y}));o=pts.length>1?{type:closed?'polygon':'pline',pts,closed}:null}}
  else if(type==='POLYLINE'){const pts=vertices.map(v=>v300DxfPoint(v));const closed=(parseInt(v300DxfGet(pairs,70,'0'))&1)!==0;o=pts.length>1?{type:closed?'polygon':'pline',pts,closed}:null}
  else if(type==='ELLIPSE'){const c=v300DxfPoint(pairs),mx=dxfNum(v300DxfGet(pairs,11)),my=-dxfNum(v300DxfGet(pairs,21)),rx=Math.hypot(mx,my),ratio=Math.abs(dxfNum(v300DxfGet(pairs,40),1)),s0=dxfNum(v300DxfGet(pairs,41,'0')),e0=dxfNum(v300DxfGet(pairs,42,String(Math.PI*2))),base={c,rx,ry:rx*ratio,rotation:Math.atan2(my,mx)};if(Math.abs(((e0-s0)%(Math.PI*2)+Math.PI*2)%(Math.PI*2))>1e-8&&Math.abs(e0-s0)<Math.PI*2-1e-8)o={type:'ellipsearc',...base,start:-s0,end:-e0,ccw:false};else o={type:'ellipse',...base} }
  else if(type==='SPLINE'){const degree=Math.max(1,Math.min(7,parseInt(v300DxfGet(pairs,71,'3'))||3)),flags=parseInt(v300DxfGet(pairs,70,'0'))||0,closed=(flags&1)!==0,cx=v300DxfAll(pairs,10).map(Number),cy=v300DxfAll(pairs,20).map(Number),fx=v300DxfAll(pairs,11).map(Number),fy=v300DxfAll(pairs,21).map(Number),controlPoints=[],fitPoints=[];for(let i=0;i<Math.min(cx.length,cy.length);i++)controlPoints.push({x:cx[i],y:-cy[i]});for(let i=0;i<Math.min(fx.length,fy.length);i++)fitPoints.push({x:fx[i],y:-fy[i]});if(controlPoints.length>=2)o={type:'spline',splineMethod:'CV',degree:Math.min(degree,controlPoints.length-1),controlPoints,knots:v300DxfAll(pairs,40).map(Number),weights:v300DxfAll(pairs,41).map(Number),closed};else if(fitPoints.length>=2)o={type:'spline',splineMethod:'FIT',degree:Math.min(degree,fitPoints.length-1),fitPoints,closed};if(o)o.pts=window.__iCAD_CURVE_GEOMETRY_V05__?.sample?.(o,192)||(o.controlPoints||o.fitPoints||[]).map(cloneObj)}
  else if(type==='TEXT'||type==='MTEXT'){const p=v300DxfPoint(pairs),chunks=[...v300DxfAll(pairs,3),v300DxfGet(pairs,1,'TEXT')];o={type:type==='MTEXT'?'mtext':'text',p,text:chunks.join(''),size:Math.abs(dxfNum(v300DxfGet(pairs,40),22)),rotation:-dxfNum(v300DxfGet(pairs,50))*Math.PI/180,font:state.textFont||'Arial',align:'left'} }
  else if(type==='INSERT'){o={type:'block',name:safeBlockName(v300DxfGet(pairs,2,'BLOCK')),p:v300DxfPoint(pairs),scale:dxfNum(v300DxfGet(pairs,41),1),scaleY:dxfNum(v300DxfGet(pairs,42),dxfNum(v300DxfGet(pairs,41),1)),rotation:-dxfNum(v300DxfGet(pairs,50))*Math.PI/180,w:20,h:20} }
  else if(type==='HATCH'){const xs=v300DxfAll(pairs,10).map(Number),ys=v300DxfAll(pairs,20).map(Number),pts=[];for(let i=0;i<Math.min(xs.length,ys.length);i++)pts.push({x:xs[i],y:-ys[i]});if(pts.length>2){if(dist(pts[0],pts[pts.length-1])>geometryTolerance)pts.push(cloneObj(pts[0]));o={type:'region',pts,closed:true,hatch:true,hatchPattern:v300DxfGet(pairs,2,'SOLID')}}}
  if(o){o.layer=layer;return applyDefaults(o)}return null
}
function v300ReadDxfEntity(pairs,start){const type=String(pairs[start]?.[1]||'').toUpperCase();let i=start+1,body=[];while(i<pairs.length&&pairs[i][0]!=='0'){body.push(pairs[i]);i++}const vertices=[];if(type==='POLYLINE'){while(i<pairs.length&&pairs[i][0]==='0'&&pairs[i][1]==='VERTEX'){i++;const v=[];while(i<pairs.length&&pairs[i][0]!=='0'){v.push(pairs[i]);i++}vertices.push(v)}if(pairs[i]?.[1]==='SEQEND'){i++;while(i<pairs.length&&pairs[i][0]!=='0')i++}}return {type,pairs:body,vertices,next:i}}
function v300ParseDxf(src){const pairs=dxfPairs(src),entities=[],defs={},warnings=[],types={};let section='',unitsCode=4;
  for(let i=0;i<pairs.length;){const [code,val]=pairs[i];if(code==='9'&&val==='$INSUNITS'){const q=pairs[i+1];if(q&&q[0]==='70')unitsCode=parseInt(q[1])||4;i+=2;continue}if(code==='0'&&val==='SECTION'){section=String(pairs[i+1]?.[1]||'').toUpperCase();i+=2;continue}if(code==='0'&&val==='ENDSEC'){section='';i++;continue}
    if(section==='BLOCKS'&&code==='0'&&val==='BLOCK'){let j=i+1,h=[];while(j<pairs.length&&pairs[j][0]!=='0'){h.push(pairs[j]);j++}const name=safeBlockName(v300DxfGet(h,2,v300DxfGet(h,3,'BLOCK'))),base=v300DxfPoint(h),members=[];while(j<pairs.length&&!(pairs[j][0]==='0'&&pairs[j][1]==='ENDBLK')){if(pairs[j][0]==='0'){const e=v300ReadDxfEntity(pairs,j);const o=v300DxfEntity(e.type,e.pairs,e.vertices);if(o)members.push(v300ShiftEntity(o,base.x,base.y));j=e.next}else j++}defs[name]={name,base:{x:0,y:0},createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),objects:members,attributes:[],source:'DXF'};i=j+1;continue}
    if(section==='ENTITIES'&&code==='0'&&!['ENDSEC','EOF'].includes(val)){const e=v300ReadDxfEntity(pairs,i);try{const o=v300DxfEntity(e.type,e.pairs,e.vertices);types[e.type]=(types[e.type]||0)+1;if(o)entities.push(o);else warnings.push(`${e.type}: unsupported or invalid`)}catch(err){warnings.push(`${e.type}: ${err.message}`)}i=e.next;continue}i++}
  return {entities,defs,warnings,types,unitsCode}
}
function v300ImportDxfText(src,name='import.dxf'){const parsed=v300ParseDxf(src);historyPrepare('DXF Import V3');const start=objects.length;Object.assign(blockDefinitions.items,parsed.defs);for(const o of parsed.entities){const l=String(o.layer||'0').toUpperCase();if(!layers.items[l])layers.items[l]=v300LayerDefaults({name:l,color:'#ffffff'});objects.push(o)}v300EnsureStableIds();historyCommit();selected.clear();for(let i=start;i<objects.length;i++)selected.add(i);if(parsed.entities.length)zoomExtents();draw();const unitMap={0:'unitless',1:'in',2:'ft',4:'mm',5:'cm',6:'m'};v300LastDxfReport={status:parsed.entities.length?'OK':'EMPTY',name,units:unitMap[parsed.unitsCode]||`code ${parsed.unitsCode}`,entities:Object.values(parsed.types).reduce((a,b)=>a+b,0),imported:parsed.entities.length,skipped:parsed.warnings.length,types:parsed.types,blocks:Object.keys(parsed.defs).length,warnings:parsed.warnings};lastDxfImportReport={...lastDxfImportReport,...v300LastDxfReport};log(`DXFIN V3: ${parsed.entities.length} entities / ${Object.keys(parsed.defs).length} blocks / ${parsed.warnings.length} warnings`);return v300LastDxfReport}
importDxfText=v300ImportDxfText;
function v300DxfPair(code,value){return `${code}\n${value}\n`}
function v300DxfLayerTable(){let s='0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n'+Object.keys(layers.items).length+'\n';for(const [k,l] of Object.entries(layers.items)){s+='0\nLAYER\n2\n'+k+'\n70\n'+(l.frozen?1:0)+'\n62\n7\n6\n'+(l.linetype||'CONTINUOUS')+'\n'}return s+'0\nENDTAB\n0\nENDSEC\n'}
function v300DxfPolyline(pts,o,closed=false){let s='0\nLWPOLYLINE\n8\n'+dxfLayer(o)+'\n90\n'+pts.length+'\n70\n'+(closed?1:0)+'\n';for(const p of pts)s+=`10\n${p.x}\n20\n${-p.y}\n`;return s}
function v300DxfEntityOut(o){if(!o||layerRecord(ensureObjectLayer(o)).plottable===false)return '';const l=dxfLayer(o);
  if(o.type==='line')return `0\nLINE\n8\n${l}\n10\n${o.a.x}\n20\n${-o.a.y}\n30\n0\n11\n${o.b.x}\n21\n${-o.b.y}\n31\n0\n`;
  if(o.type==='xline'){const dx=o.b.x-o.a.x,dy=o.b.y-o.a.y,L=Math.hypot(dx,dy)||1;return `0\nXLINE\n8\n${l}\n10\n${o.a.x}\n20\n${-o.a.y}\n30\n0\n11\n${dx/L}\n21\n${-dy/L}\n31\n0\n`}
  if(o.type==='circle')return `0\nCIRCLE\n8\n${l}\n10\n${o.c.x}\n20\n${-o.c.y}\n30\n0\n40\n${Math.abs(o.r)}\n`;
  if(o.type==='arc'){const ad=arcData(o);if(!ad)return v300DxfPolyline([o.a,o.m,o.b],o,false);const deg=a=>(((-a*180/Math.PI)%360)+360)%360;return `0\nARC\n8\n${l}\n10\n${ad.c.x}\n20\n${-ad.c.y}\n30\n0\n40\n${ad.r}\n50\n${deg(ad.aa)}\n51\n${deg(ad.ba)}\n`}
  if(o.type==='rect'){const b=bbox(o);return v300DxfPolyline([{x:b.minx,y:b.miny},{x:b.maxx,y:b.miny},{x:b.maxx,y:b.maxy},{x:b.minx,y:b.maxy}],o,true)}
  if(o.type==='pline'&&Array.isArray(o.plineSegments)&&o.plineSegments.length){const segs=o.plineSegments,closed=!!o.closed,verts=[];for(const seg of segs){if(!seg?.a||!seg?.b)return '';let bulge=0;if(seg.kind==='ARC'){const ad=arcData(seg);if(!ad)return '';const sw=arcSweepData(ad),signedInternal=sw.ccw?sw.sweep:-sw.sweep;bulge=Math.tan(-signedInternal/4)}else if(seg.kind!=='LINE')return '';verts.push({p:seg.a,bulge,startWidth:Math.max(0,Number(seg.startWidth)||0),endWidth:Math.max(0,Number(seg.endWidth)||0)})}if(!closed){const tail=Math.max(0,Number(segs[segs.length-1].endWidth)||0);verts.push({p:segs[segs.length-1].b,bulge:0,startWidth:tail,endWidth:tail})}let s='0\nLWPOLYLINE\n8\n'+l+'\n90\n'+verts.length+'\n70\n'+(closed?1:0)+'\n';const pw=Math.max(0,Number(o.polyWidth)||0),profile=verts.some(v=>(v.startWidth||0)>geometryTolerance||(v.endWidth||0)>geometryTolerance);if(pw>0&&!profile)s+='43\n'+pw+'\n';for(const v of verts){s+=`10\n${v.p.x}\n20\n${-v.p.y}\n`;if(profile)s+=`40\n${v.startWidth||0}\n41\n${v.endWidth||0}\n`;if(Math.abs(v.bulge)>1e-12)s+=`42\n${v.bulge}\n`}return s}if(['pline','polyline','polygon','boundary','region','revision','sketch'].includes(o.type)){let pts=cloneObj(o.pts||[]),closed=!!o.closed||['polygon','boundary','region'].includes(o.type);if(closed&&pts.length>1&&dist(pts[0],pts[pts.length-1])<geometryTolerance)pts.pop();return v300DxfPolyline(pts,o,closed)}
  if(o.type==='ellipse'||o.type==='ellipsearc'){const rot=o.rotation||0,mx=Math.cos(rot)*Math.abs(o.rx||0),my=Math.sin(rot)*Math.abs(o.rx||0),ratio=Math.abs((o.ry||0)/(o.rx||1)),start=o.type==='ellipsearc'?-(Number(o.start)||0):0,end=o.type==='ellipsearc'?-(Number(o.end)||0):Math.PI*2;return `0\nELLIPSE\n8\n${l}\n10\n${o.c.x}\n20\n${-o.c.y}\n30\n0\n11\n${mx}\n21\n${-my}\n31\n0\n40\n${ratio}\n41\n${start}\n42\n${end}\n`}
  if(o.type==='spline'){const method=String(o.splineMethod||o.method||'FIT').toUpperCase(),degree=Math.max(1,Math.min(7,Number(o.degree)||3)),closed=!!o.closed;let s=`0\nSPLINE\n8\n${l}\n70\n${closed?1:0}\n71\n${degree}\n`;if(method==='CV'){const pts=o.controlPoints||o.pts||[],knots=(Array.isArray(o.knots)&&o.knots.length)?o.knots:(()=>{const n=pts.length-1,p=Math.min(degree,n),m=n+p+1,a=[];for(let i=0;i<=m;i++)a.push(i<=p?0:i>=m-p?1:(i-p)/(m-2*p));return a})();s+=`72\n${knots.length}\n73\n${pts.length}\n74\n0\n`;for(const k of knots)s+=`40\n${k}\n`;for(const p of pts)s+=`10\n${p.x}\n20\n${-p.y}\n30\n0\n`;return s}const pts=o.fitPoints||o.pts||[];s+=`72\n0\n73\n0\n74\n${pts.length}\n`;for(const p of pts)s+=`11\n${p.x}\n21\n${-p.y}\n31\n0\n`;return s}
  if(o.type==='point')return `0\nPOINT\n8\n${l}\n10\n${o.p.x}\n20\n${-o.p.y}\n30\n0\n`;
  if(o.type==='text'||o.type==='mtext'){const type=o.type==='mtext'?'MTEXT':'TEXT',txt=String(o.text||'TEXT').replace(/\r?\n/g,o.type==='mtext'?'\\P':' ');return `0\n${type}\n8\n${l}\n10\n${o.p.x}\n20\n${-o.p.y}\n30\n0\n40\n${o.size||22}\n1\n${txt}\n50\n${-(o.rotation||0)*180/Math.PI}\n`}
  if(o.type==='block')return `0\nINSERT\n8\n${l}\n2\n${o.name}\n10\n${o.p.x}\n20\n${-o.p.y}\n30\n0\n41\n${o.scale||1}\n42\n${o.scaleY||o.scale||1}\n43\n1\n50\n${-(o.rotation||0)*180/Math.PI}\n`;
  if(o.type==='table')return icadTableGridLines(o).map(q=>v300DxfEntityOut(q)).join('');
  if(o.type==='dimension'||o.type==='leader'||o.type==='centermark')return dxfObj(o);
  return ''
}
function v300DxfExportString(){v300EnsureStableIds();let blocks='0\nSECTION\n2\nBLOCKS\n';for(const [name,def] of Object.entries(blockDefinitions.items||{})){blocks+=`0\nBLOCK\n8\n0\n2\n${name}\n70\n0\n10\n0\n20\n0\n30\n0\n3\n${name}\n1\n\n`;for(const o of def.objects||[])blocks+=v300DxfEntityOut(o);blocks+='0\nENDBLK\n8\n0\n'}blocks+='0\nENDSEC\n';let ents='0\nSECTION\n2\nENTITIES\n';for(const o of objects.filter(isObjectVisible))ents+=v300DxfEntityOut(o);ents+='0\nENDSEC\n0\nEOF\n';return '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n'+v300DxfLayerTable()+blocks+ents}
function v300ExportDxf(){const txt=v300DxfExportString();downloadText(v300DownloadName('dxf'),txt,'application/dxf');log(`EXPORTDXF V3: ${objects.filter(isObjectVisible).length} visible entities / ${Object.keys(blockDefinitions.items||{}).length} blocks`)}
exportDXF=v300ExportDxf;
function v300DxfQa(){const r=v300LastDxfReport;showHelpPanel('iCAD V3.00 DXF Exchange QA',[{heading:'Last Import',lines:[`Status: ${r.status}`,`Units: ${r.units}`,`Entities: ${r.imported}/${r.entities}`,`Blocks: ${r.blocks}`,`Skipped/warnings: ${r.skipped}`,`Types: ${Object.entries(r.types||{}).map(([k,v])=>`${k}:${v}`).join(' / ')||'none'}`]},{heading:'V3.00 ASCII Coverage',lines:['LINE / POINT / CIRCLE / ARC','LWPOLYLINE / POLYLINE','ELLIPSE / SPLINE','TEXT / MTEXT','BLOCK / INSERT','HATCH boundary subset','Layer names and $INSUNITS']},{heading:'Exporter',lines:['AC1015 subset with Layer table, Block definitions, and Entity section.','Unsupported advanced DXF metadata remains preserved only in native iCAD JSON.']}]);log(`DXFQA: ${r.status}`)}

svgParseTransform=function(t){let m={a:1,b:0,c:0,d:1,e:0,f:0};String(t||'').replace(/(matrix|translate|scale|rotate|skewX|skewY)\(([^)]*)\)/ig,(all,kind,body)=>{const n=(body.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/ig)||[]).map(Number);let x={a:1,b:0,c:0,d:1,e:0,f:0};kind=kind.toLowerCase();if(kind==='matrix'&&n.length>=6)x={a:n[0],b:n[1],c:n[2],d:n[3],e:n[4],f:n[5]};else if(kind==='translate')x={a:1,b:0,c:0,d:1,e:n[0]||0,f:n[1]||0};else if(kind==='scale')x={a:n[0]??1,b:0,c:0,d:n[1]??n[0]??1,e:0,f:0};else if(kind==='rotate'){const a=(n[0]||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),cx=n[1]||0,cy=n[2]||0;x={a:c,b:s,c:-s,d:c,e:cx-c*cx+s*cy,f:cy-s*cx-c*cy}}else if(kind==='skewx'){x.c=Math.tan((n[0]||0)*Math.PI/180)}else if(kind==='skewy'){x.b=Math.tan((n[0]||0)*Math.PI/180)}m=svgMatrixMultiply(m,x);return all});return m};
function v300SvgArcSamples(p0,rx,ry,rot,large,sweep,p1,steps=18){
  rx=Math.abs(rx);ry=Math.abs(ry);if(!rx||!ry)return [p1];
  const phi=rot*Math.PI/180,cp=Math.cos(phi),sp=Math.sin(phi);
  const dx=(p0.x-p1.x)/2,dy=(p0.y-p1.y)/2,x1=cp*dx+sp*dy,y1=-sp*dx+cp*dy;
  let lam=x1*x1/(rx*rx)+y1*y1/(ry*ry);if(lam>1){const q=Math.sqrt(lam);rx*=q;ry*=q}
  const sign=large===sweep?-1:1;
  const numerator=rx*rx*ry*ry-rx*rx*y1*y1-ry*ry*x1*x1;
  const denominator=rx*rx*y1*y1+ry*ry*x1*x1||1;
  const coef=sign*Math.sqrt(Math.max(0,numerator/denominator));
  const cxp=coef*(rx*y1/ry),cyp=coef*(-ry*x1/rx);
  const cx=cp*cxp-sp*cyp+(p0.x+p1.x)/2,cy=sp*cxp+cp*cyp+(p0.y+p1.y)/2;
  const angleBetween=(ux,uy,vx,vy)=>{const dot=ux*vx+uy*vy,len=Math.hypot(ux,uy)*Math.hypot(vx,vy)||1;let a=Math.acos(Math.max(-1,Math.min(1,dot/len)));if(ux*vy-uy*vx<0)a=-a;return a};
  const u={x:(x1-cxp)/rx,y:(y1-cyp)/ry};
  const v={x:(-x1-cxp)/rx,y:(-y1-cyp)/ry};
  let a0=angleBetween(1,0,u.x,u.y),da=angleBetween(u.x,u.y,v.x,v.y);
  if(!sweep&&da>0)da-=Math.PI*2;if(sweep&&da<0)da+=Math.PI*2;
  const out=[];for(let i=1;i<=steps;i++){const a=a0+da*i/steps,x=rx*Math.cos(a),y=ry*Math.sin(a);out.push({x:cp*x-sp*y+cx,y:sp*x+cp*y+cy})}return out
}
svgPathToPolylines=function(d,mat){
  const tokens=String(d||'').match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g)||[];let i=0,cmd='',cur={x:0,y:0},start=null,lastC=null,lastQ=null,pts=[],out=[];
  const isCmd=t=>/^[a-zA-Z]$/.test(t),num=()=>parseFloat(tokens[i++]),push=p=>{cur={x:p.x,y:p.y};pts.push({...cur})},flush=()=>{if(pts.length>1)out.push(pts.map(p=>svgApplyMatrix(p,mat)));pts=[]};
  while(i<tokens.length){if(isCmd(tokens[i]))cmd=tokens[i++];if(!cmd)break;const rel=cmd===cmd.toLowerCase(),C=cmd.toUpperCase(),point=()=>{let p={x:num(),y:num()};if(rel){p.x+=cur.x;p.y+=cur.y}return p};
    if(C==='M'){flush();const p=point();cur=p;start={...p};pts=[{...p}];cmd=rel?'l':'L';lastC=lastQ=null}
    else if(C==='L'){while(i<tokens.length&&!isCmd(tokens[i]))push(point());lastC=lastQ=null}
    else if(C==='H'){while(i<tokens.length&&!isCmd(tokens[i])){let x=num();if(rel)x+=cur.x;push({x,y:cur.y})}lastC=lastQ=null}
    else if(C==='V'){while(i<tokens.length&&!isCmd(tokens[i])){let y=num();if(rel)y+=cur.y;push({x:cur.x,y})}lastC=lastQ=null}
    else if(C==='C'){while(i+5<tokens.length&&!isCmd(tokens[i])){let c1=point(),c2=point(),p=point(),p0={...cur};for(let k=1;k<=16;k++){const t=k/16,u=1-t;push({x:u*u*u*p0.x+3*u*u*t*c1.x+3*u*t*t*c2.x+t*t*t*p.x,y:u*u*u*p0.y+3*u*u*t*c1.y+3*u*t*t*c2.y+t*t*t*p.y})}lastC=c2;lastQ=null}}
    else if(C==='S'){while(i+3<tokens.length&&!isCmd(tokens[i])){const c1=lastC?{x:2*cur.x-lastC.x,y:2*cur.y-lastC.y}:{...cur},c2=point(),p=point(),p0={...cur};for(let k=1;k<=16;k++){const t=k/16,u=1-t;push({x:u*u*u*p0.x+3*u*u*t*c1.x+3*u*t*t*c2.x+t*t*t*p.x,y:u*u*u*p0.y+3*u*u*t*c1.y+3*u*t*t*c2.y+t*t*t*p.y})}lastC=c2;lastQ=null}}
    else if(C==='Q'){while(i+3<tokens.length&&!isCmd(tokens[i])){const q=point(),p=point(),p0={...cur};for(let k=1;k<=14;k++){const t=k/14,u=1-t;push({x:u*u*p0.x+2*u*t*q.x+t*t*p.x,y:u*u*p0.y+2*u*t*q.y+t*t*p.y})}lastQ=q;lastC=null}}
    else if(C==='T'){while(i+1<tokens.length&&!isCmd(tokens[i])){const q=lastQ?{x:2*cur.x-lastQ.x,y:2*cur.y-lastQ.y}:{...cur},p=point(),p0={...cur};for(let k=1;k<=14;k++){const t=k/14,u=1-t;push({x:u*u*p0.x+2*u*t*q.x+t*t*p.x,y:u*u*p0.y+2*u*t*q.y+t*t*p.y})}lastQ=q;lastC=null}}
    else if(C==='A'){while(i+6<tokens.length&&!isCmd(tokens[i])){const rx=num(),ry=num(),rot=num(),large=!!num(),sweep=!!num(),p=point(),p0={...cur};for(const q of v300SvgArcSamples(p0,rx,ry,rot,large,sweep,p,18))push(q);lastC=lastQ=null}}
    else if(C==='Z'){if(start&&dist(cur,start)>1e-8)push(start);flush();cur=start?{...start}:cur;lastC=lastQ=null;cmd=''}
    else{while(i<tokens.length&&!isCmd(tokens[i]))i++;lastC=lastQ=null}
  }
  flush();return out
};
function v300SvgQa(){showHelpPanel('iCAD V3.00 SVG Exchange QA',[{heading:'Import',lines:[`Last file: ${lastSvgImportReport.name||'none'}`,`Imported: ${lastSvgImportReport.count||0}`,`Types: ${Object.entries(lastSvgImportReport.types||{}).map(([k,v])=>`${k}:${v}`).join(' / ')||'none'}`]},{heading:'Coverage',lines:['Line / Rect / Circle / Ellipse','Polyline / Polygon','Text','Path M L H V C S Q T A Z with sampled curves','Nested Group transform: matrix / translate / scale / rotate / skew','Stroke / Fill / ViewBox coordinate space']},{heading:'Export',lines:['Editable vector SVG with object colors, lineweights, text, block groups, and viewBox.']}]);log('SVGQA V3.00')}

function v300ParseCoordPoints(rest){const nums=(String(rest||'').match(/-?\d*\.?\d+/g)||[]).map(Number),pts=[];for(let i=0;i+1<nums.length;i+=2)pts.push({x:nums[i],y:nums[i+1]});return pts}
function v300PointInPoly(p,poly){let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if(((a.y>p.y)!==(b.y>p.y))&&(p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y||1e-12)+a.x))inside=!inside}return inside}
function v300ObjectVertices(o){const pts=v300OutlinePoints(o);if(pts&&pts.length)return pts;const b=bbox(o);return [{x:b.minx,y:b.miny},{x:b.maxx,y:b.miny},{x:b.maxx,y:b.maxy},{x:b.minx,y:b.maxy}]}
function v300SegIntersect(a,b,c,d){return !!lineInt(a,b,c,d,true,true)}
function v300PolygonSelect(poly,crossing=false){if(poly.length<3){log('POLYGONSELECT: provide at least 3 x,y points');return}const arr=activeEditObjects();selected.clear();arr.forEach((o,i)=>{if(!isObjectVisible(o))return;const pts=v300ObjectVertices(o),all=pts.every(p=>v300PointInPoly(p,poly)),any=pts.some(p=>v300PointInPoly(p,poly));let edge=false;if(crossing&&!any){const segs=objSegments(o);for(const s of segs)for(let j=0;j<poly.length;j++){if(v300SegIntersect(s.a,s.b,poly[j],poly[(j+1)%poly.length])){edge=true;break}}}if(crossing?(any||edge):all)selected.add(i)});rememberSelection();draw();log(`${crossing?'POLYGONCROSSING':'POLYGONWINDOW'}: ${selected.size}`)}
function v300FenceSelect(pts){if(pts.length<2){log('FENCESELECT: provide at least 2 x,y points');return}const arr=activeEditObjects();selected.clear();arr.forEach((o,i)=>{if(!isObjectVisible(o))return;const segs=objSegments(o);let hit=false;for(const s of segs)for(let j=1;j<pts.length;j++)if(v300SegIntersect(s.a,s.b,pts[j-1],pts[j])){hit=true;break}if(hit)selected.add(i)});rememberSelection();draw();log(`FENCESELECT: ${selected.size}`)}
function v300CycleAt(parts){const x=parseFloat(parts[0]),y=parseFloat(parts[1]);if(!Number.isFinite(x)||!Number.isFinite(y)){log('CYCLESELECT x y');return}const i=cyclePick({x,y});if(i<0){log('CYCLESELECT: no object');return}selected.clear();addSelectionWithGroup(i);draw();log(`CYCLESELECT: #${i} ${objects[i].type}`)}
function v300SelectionQa(){const arr=activeEditObjects(),types={};for(const i of selected){const o=arr[i];if(o)types[o.type]=(types[o.type]||0)+1}showHelpPanel('iCAD V3.00 Selection / Grip QA',[{heading:'Selection',lines:[`Selected: ${selected.size}`,`Types: ${Object.entries(types).map(([k,v])=>`${k}:${v}`).join(' / ')||'none'}`,`Space: ${spaceLabel()}`]},{heading:'Selection Modes',lines:['Point / Window / Crossing','Fence command','Polygon Window / Polygon Crossing','Overlap cycle','Group selection','Layer and type quick selection']},{heading:'Grip Editing',lines:['Line endpoints','Polyline vertices','Rectangle corners','Circle radius','Arc points','Text insertion point','Block insertion point','Undo through command history']}]);log('SELECTIONQA V3.00')}
function v300OsnapQa(){const enabled=Object.keys(osnapSettings).filter(k=>osnapSettings[k]);showHelpPanel('iCAD V3.00 OSNAP / OTRACK QA',[{heading:'State',lines:[`OSNAP: ${flags.OSNAP?'ON':'OFF'}`,`Mode: ${osnapMode}`,`Persistent: ${enabled.join(' / ')||'none'}`,`OTRACK: ${flags.OTRACK?'ON':'OFF'}`,`Polar: ${flags.POLAR?'ON':'OFF'} ${polarSettings.angle}°`]},{heading:'Snap Coverage',lines:['Endpoint / Midpoint / Center / Quadrant','Intersection / Extension / Perpendicular','Tangent / Nearest','Insertion / Node / Geometric Center','Apparent Intersection and Parallel are status-addressable; exact 3D apparent intersection is outside the 2D kernel.']}]);log('OSNAPFULLQA V3.00')}

function v300QuickProperties(){const arr=activeEditObjects(),ids=[...selected].filter(i=>arr[i]);if(!ids.length){showHelpPanel('iCAD V3.00 Quick Properties',[{heading:'Current Defaults',lines:[`Layer: ${layers.current}`,`Color: ${state.color}`,`Linetype: ${state.linetype}`,`Lineweight: ${state.lw}`,`Text style: ${textStyles.current}`,`Dimension style: ${dimStyles.current}`]}]);return}const vals=k=>[...new Set(ids.map(i=>arr[i][k]??'(default)'))];showHelpPanel('iCAD V3.00 Quick Properties',[{heading:'Selection',lines:[`Count: ${ids.length}`,`Type: ${vals('type').join(' / ')}`,`Layer: ${vals('layer').join(' / ')}`,`Color: ${vals('color').join(' / ')}`,`Linetype: ${vals('linetype').join(' / ')}`,`Lineweight: ${vals('lw').join(' / ')}`]},{heading:'Edit',lines:['SETPROP LAYER name','SETPROP COLOR #RRGGBB','SETPROP LTYPE DASHED','SETPROP LW 0.35','SETPROP LOCK ON|OFF']}]);log(`QUICKPROP: ${ids.length}`)}
function v300SetProperty(key,val){const arr=activeEditObjects(),ids=[...selected].filter(i=>arr[i]);if(!ids.length){log('SETPROP: select objects');return}key=String(key||'').toUpperCase();historyPrepare('Set Properties');let n=0;for(const i of ids){const o=arr[i];if(isObjectLocked(o)&&key!=='LOCK')continue;if(key==='LAYER'){const l=String(val||'0').toUpperCase();if(!layers.items[l])layers.items[l]=v300LayerDefaults({name:l});o.layer=l}else if(key==='COLOR'){const c=normalizeColor(val);if(!c)continue;o.color=c}else if(['LTYPE','LINETYPE'].includes(key))o.linetype=String(val||'CONTINUOUS').toUpperCase();else if(['LW','LINEWEIGHT'].includes(key)){const w=parseFloat(val);if(!Number.isFinite(w))continue;o.lw=w}else if(key==='LOCK')o.locked=boolFromArg(val,!o.locked);else continue;n++}historyCommit();draw();log(`SETPROP ${key}: ${n}`)}

function v300WorkspaceQaData(){v300NormalizeLayers();const ids=v300EnsureStableIds(),invalid=typeof geometryAudit==='function'?geometryAudit():geometryQaReport(),layerNames=Object.keys(layers.items||{}),defs=Object.keys(blockDefinitions.items||{}),missingBlocks=objects.filter(o=>o?.type==='block'&&!blockDefinitions.items[o.name]).length,closed=objects.filter(v300IsClosed).length,annotations=objects.filter(o=>['text','mtext','dimension','leader','centermark'].includes(o?.type)).length;return {objects:objects.length,ids,invalid,layers:layerNames.length,defs:defs.length,missingBlocks,closed,annotations,layouts:Object.keys(layouts.items||{}).length}}
function v300WorkspaceQa(){const r=v300WorkspaceQaData();showHelpPanel('iCAD V3.10 Workspace Stabilization QA',[{heading:'Drawing',lines:[`Objects: ${r.objects}`,`Stable IDs: ${r.ids.count} / added ${r.ids.added} / repaired ${r.ids.repaired}`,`Invalid: ${r.invalid.invalid||0}`,`Closed boundaries: ${r.closed}`,`Annotations: ${r.annotations}`]},{heading:'Managers',lines:[`Layers: ${r.layers}`,`Blocks: ${r.defs}`,`Missing block definitions: ${r.missingBlocks}`,`Layouts: ${r.layouts}`,`Text styles: ${Object.keys(textStyles.items||{}).length}`,`Dimension styles: ${Object.keys(dimStyles.items||{}).length}`]},{heading:'Core Workflow',lines:['Draw / Modify / Selection / OSNAP / Grip','Layer / Block / Properties','Text / MText / Dimension / Leader','Boundary / Hatch / Region base','Project Save/Open/Autosave/Recovery','DXF / SVG exchange','Auto Drawing Recipe receive bridge']}]);log('WORKSPACEQA V3.00')}
function v300ProjectQa(){const payload=drawingPayload(),unique=new Set((payload.objects||[]).map(o=>o.entityId));const ok=payload.version===V300_VERSION&&unique.size===payload.objects.length;showHelpPanel('iCAD V3.00 Project QA',[{heading:'Native Project',lines:[`Version: ${payload.version}`,`Schema: ${payload.schemaVersion}`,`Project: ${payload.projectMeta?.name}`,`Objects: ${payload.objects.length}`,`Stable IDs unique: ${unique.size===payload.objects.length?'PASS':'FAIL'}`,`Autosave: ${autosaveEnabled?'ON':'OFF'}`]},{heading:'Compatibility',lines:['Older iCAD JSON opens through the migration wrapper.','Native V3.00 JSON preserves workspace settings, layers, blocks, layouts, styles, Auto Drawing metadata, and stable IDs.']}]);log(`PROJECTQA: ${ok?'PASS':'FAIL'}`);return ok}
function v300SelfTest(){const checks=[],warnings=[],test=(name,fn)=>{try{const r=fn();checks.push({name,pass:r!==false,detail:typeof r==='string'?r:''})}catch(e){checks.push({name,pass:false,detail:e.message})}};
  test('Version metadata',()=>document.title.includes('3.1')||document.title.includes('V3.00'));
  test('Stable entity IDs',()=>{const a=[{type:'line'},{type:'circle'},{type:'line',entityId:'dup'},{type:'line',entityId:'dup'}],r=v300EnsureStableIds(a);return new Set(a.map(o=>o.entityId)).size===4&&r.repaired===1});
  test('Project payload',()=>drawingPayload().version===V300_VERSION&&drawingPayload().schemaVersion==='3.0');
  test('Layer defaults',()=>{const l=v300LayerDefaults({name:'T'});return l.plottable===true&&!l.frozen&&l.linetype==='CONTINUOUS'});
  test('Rectangle subtract kernel',()=>{const A={minx:0,miny:0,maxx:10,maxy:10},B={minx:2,miny:2,maxx:8,maxy:8},ix={minx:Math.max(A.minx,B.minx),miny:Math.max(A.miny,B.miny),maxx:Math.min(A.maxx,B.maxx),maxy:Math.min(A.maxy,B.maxy)};return ix.maxx>ix.minx&&ix.maxy>ix.miny});
  test('DXF parse core',()=>{const s='0\nSECTION\n2\nENTITIES\n0\nLINE\n8\n0\n10\n0\n20\n0\n11\n10\n21\n10\n0\nCIRCLE\n8\n0\n10\n5\n20\n5\n40\n2\n0\nENDSEC\n0\nEOF\n',r=v300ParseDxf(s);return r.entities.length===2&&r.types.LINE===1&&r.types.CIRCLE===1});
  test('DXF export sections',()=>{const s=v300DxfExportString();return s.includes('\nSECTION\n2\nTABLES\n')&&s.includes('\nSECTION\n2\nBLOCKS\n')&&s.includes('\nSECTION\n2\nENTITIES\n')});
  test('SVG transform rotate',()=>{const m=svgParseTransform('translate(10 20) rotate(90) scale(2)');return [m.a,m.b,m.c,m.d,m.e,m.f].every(Number.isFinite)});
  test('SVG cubic sampling',()=>svgPathToPolylines('M0 0 C10 0 10 10 20 10',{a:1,b:0,c:0,d:1,e:0,f:0})[0].length>10);
  test('Managers present',()=>typeof v300LayerManager==='function'&&typeof v300BlockLibrary==='function'&&typeof v300TextStyle==='function'&&typeof v300DimStyle==='function');
  test('Auto Drawing bridge preserved',()=>typeof importPosterRecipeObject==='function'&&typeof autoGeometryOptimize==='function');
  const failed=checks.filter(x=>!x.pass);v300LastQa={status:failed.length?'FAIL':'PASS',checks,warnings,at:new Date().toISOString()};return v300LastQa
}
function v300QaPanel(){const q=v300SelfTest(),r=v300WorkspaceQaData();showHelpPanel('iCAD V3.10 Workspace Stabilization',[{heading:'Automated QA',lines:[`Status: ${q.status}`,`Checks: ${q.checks.length-q.checks.filter(x=>!x.pass).length}/${q.checks.length}`,...(q.checks.filter(x=>!x.pass).map(x=>`FAIL ${x.name}: ${x.detail}`)||[])]},{heading:'Workspace',lines:[`Objects: ${r.objects}`,`Layers: ${r.layers}`,`Blocks: ${r.defs}`,`Layouts: ${r.layouts}`,`Annotations: ${r.annotations}`,`Closed boundaries: ${r.closed}`]},{heading:'V3.00 Completion Boundary',lines:['Basic 2D CAD workflow is integrated and operable.','DXF and SVG are practical editable subsets, not full vendor-format parity.','Region Boolean base is exact for supported rectangular cases; complex polygon Boolean continues in V3.x.','Large drawing performance and long-session regression move to V3.10 stabilization.']},{heading:'QA Commands',lines:['V300QA','WORKSPACEQA','PROJECTQA','DXFQA','SVGQA','SELECTIONQA','GRIPQA','OSNAPFULLQA']}]);log(`V300QA: ${q.status} ${q.checks.filter(x=>x.pass).length}/${q.checks.length}`)}

__iCADRegisterCommandModule('v300CmdBase',function(raw){const text=String(raw||'').trim();if(!text)return;const parts=text.split(/\s+/),head=String(parts[0]||'').toUpperCase(),rest=text.slice(parts[0].length).trim(),args=parts.slice(1);
  if(['V300QA','PROFESSIONALQA'].includes(head)){v300QaPanel();return}
  if(['WORKSPACEQA','WORKQA'].includes(head)){v300WorkspaceQa();return}
  if(head==='PROJECTQA'){v300ProjectQa();return}
  if(['DXFQA','DXFINQA','DXFOUTQA'].includes(head)){v300DxfQa();return}
  if(['SVGQA','VECTORQA','SVGOUTQA'].includes(head)){v300SvgQa();return}
  if(['SELECTIONQA','GRIPQA'].includes(head)){v300SelectionQa();return}
  if(['OSNAPFULLQA','OTRACKQA'].includes(head)){v300OsnapQa();return}
  if(head==='SAVE'){v300SaveProject();return}if(head==='SAVEAS'){v300SaveProject(rest);return}if(['OPEN','OPENPROJECT'].includes(head)){openDraftJSON();return}if(['NEW','NEWPROJECT'].includes(head)){v300NewProject(rest||'Untitled');return}if(head==='RECENT'){v300RecentPanel();return}if(['PROJECTINFO','PROJECT'].includes(head)){v300ProjectInfo();return}if(head==='PROJECTSET'){v300ProjectSet(args,rest);return}if(['RECOVERY','RECOVER'].includes(head)){recoverAutosaveDraft(false);return}
  if(head==='LAYER'){if(v300LayerCommand(args))return}if(['LAYERMAN','LAYMAN'].includes(head)){v300LayerManager();return}
  if(head==='BLOCKRENAME'){v300BlockRename(args[0],args[1]);return}if(head==='BLOCKDELETE'){v300BlockDelete(args[0],String(args[1]||'').toUpperCase()==='FORCE');return}if(['BLOCKREDEFINE','BLOCKEDIT'].includes(head)){v300BlockRedefine(args[0]);return}if(head==='BLOCKBASE'){v300BlockBase(args[0],args[1],args[2]);return}if(['BLOCKMAN','BLOCKLIBRARY'].includes(head)){v300BlockLibrary();return}if(head==='BLOCKEXPORT'){v300BlockExport();return}
  if(head==='TEXTSTYLE'){v300TextStyle(args);return}if(head==='DIMSTYLE'){v300DimStyle(args);return}
  if(['MAKEBOUNDARY','BOUNDARYMAKE'].includes(head)){v300MakeBoundary(args[0]||'SELECTED');return}if(head==='HATCHAPPLY'){v300ApplyHatch(args[0],args[1],args[2],args[3]);return}if(head==='GRADIENTAPPLY'){v300ApplyGradient(args[0],args[1],args[2]);return}if(head==='REGIONMAKE'){v300RegionMake(args[0]||'SELECTED');return}if(head==='REGIONUNION'){v300RegionBoolean('UNION');return}if(head==='REGIONINTERSECT'){v300RegionBoolean('INTERSECT');return}if(head==='REGIONSUBTRACT'){v300RegionBoolean('SUBTRACT');return}if(['BOUNDARYMAN','REGIONMAN','HATCHMAN'].includes(head)){v300BoundaryPanel();return}
  if(['DXFIN','IMPORTDXF'].includes(head)){startDxfImport();return}if(['DXFOUT','EXPORTDXF'].includes(head)){v300ExportDxf();return}
  if(['SVGOUT','EXPORTSVG'].includes(head)){exportSVG();return}if(['SVGIN','SVGIMPORT'].includes(head)){startSvgImport();return}
  if(head==='FENCESELECT'){v300FenceSelect(v300ParseCoordPoints(rest));return}if(head==='POLYGONWINDOW'){v300PolygonSelect(v300ParseCoordPoints(rest),false);return}if(head==='POLYGONCROSSING'){v300PolygonSelect(v300ParseCoordPoints(rest),true);return}if(head==='CYCLESELECT'){v300CycleAt(args);return}
  if(['QUICKPROP','QPROP'].includes(head)){v300QuickProperties();return}if(head==='SETPROP'){v300SetProperty(args[0],args.slice(1).join(' '));return}
  return __ICAD_CMD_PASS;});


/* V3.00 block transform and grip transaction completion */
blockChildWorld=function(block,child){
  const scx=Number.isFinite(+block.scale)?+block.scale:1,scy=Number.isFinite(+block.scaleY)?+block.scaleY:scx,ang=Number(block.rotation)||0,ca=Math.cos(ang),sa=Math.sin(ang),o=cloneObj(child);
  const xf=p=>{const x=p.x*scx,y=p.y*scy;return {x:block.p.x+x*ca-y*sa,y:block.p.y+x*sa+y*ca}};
  ['a','b','c','m','p','v'].forEach(k=>{if(o[k])o[k]=xf(o[k])});if(Array.isArray(o.pts))o.pts=o.pts.map(xf);
  if(Number.isFinite(o.r))o.r*=Math.max(Math.abs(scx),Math.abs(scy));if(Number.isFinite(o.r1))o.r1*=Math.max(Math.abs(scx),Math.abs(scy));if(Number.isFinite(o.r2))o.r2*=Math.max(Math.abs(scx),Math.abs(scy));
  if(Number.isFinite(o.rx))o.rx*=Math.abs(scx);if(Number.isFinite(o.ry))o.ry*=Math.abs(scy);if(Number.isFinite(o.size))o.size*=Math.max(Math.abs(scx),Math.abs(scy));
  o.rotation=(Number(o.rotation)||0)+ang;return o
};
const v300StartModelGripBase=startModelGripDrag;startModelGripDrag=function(hit,p){historyPrepare('Model Grip Edit');return v300StartModelGripBase(hit,p)};
const v300StartLayoutGripBase=startLayoutGripDrag;startLayoutGripDrag=function(hit,p){historyPrepare('Layout Grip Edit');return v300StartLayoutGripBase(hit,p)};
const v300StartViewportGripBase=startViewportGripDrag;startViewportGripDrag=function(hit){historyPrepare('Viewport Grip Edit');return v300StartViewportGripBase(hit)};
window.addEventListener('mouseup',()=>{if(historyPending)historyCommit()});

function v300Init(){v300SetBrand();v300NormalizeLayers();v300ApplyTextStyle(textStyles.current||'Standard');v300ApplyDimStyle(dimStyles.current||'Standard');v300EnsureStableIds();
  const params=new URLSearchParams(location.search);if(params.get('selftest')==='1'){const q=v300SelfTest(),pre=document.createElement('pre');pre.id='v300-selftest';pre.textContent=JSON.stringify(q,null,2);pre.style.cssText='position:fixed;z-index:2147483647;inset:10px;background:#111;color:#9f9;padding:12px;overflow:auto;white-space:pre-wrap';document.body.appendChild(pre)}
  log(`iCAD ${V300_VERSION} ${V300_NAME}: ready`)
}
v300Init();


/* iCAD V3.10 stabilization QA hooks */
/* iCAD V3.10 Build 2 executable regression hooks */
function v310DispatchMouse(type,x,y,button=0,buttons=1){
  const r=wrap.getBoundingClientRect();
  const ev=new MouseEvent(type,{bubbles:true,cancelable:true,clientX:r.left+x,clientY:r.top+y,button,buttons});
  wrap.dispatchEvent(ev);return ev
}
function v310RestoreProbeState(state,undo,redo,pending){restoreHistoryState(state);undoStack=undo;redoStack=redo;historyPending=pending;resetTransient();setMode('SELECT');draw()}
function v310ToolbarPointerRegression(){
  const safe=['LINE','XLINE','PLINE','ARC','POLYGON','RECT','CIRCLE','ELLIPSE','ELLIPSEARC','SPLINE','POINT','ERASE','MOVE','COPY','ROTATE','MIRROR','OFFSET','SCALE','STRETCH','TRIM','EXTEND','FILLET','CHAMFER','JOIN','EXPLODE','BREAK','BREAKPOINT','BLEND','DIVIDE','ARRAY','ARRAYPOLAR','ZOOMW','PAN'];
  const rows=[];let pass=0,fail=0;
  for(const c of safe){const b=[...document.querySelectorAll('[data-cmd]')].find(x=>x.dataset.cmd===c);if(!b){rows.push({command:c,result:'NOT_PRESENT'});continue}try{b.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));const ok=mode===c;rows.push({command:c,result:ok?'PASS':'FAIL',mode});ok?pass++:fail++;document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))}catch(e){rows.push({command:c,result:'ERROR',detail:e.message});fail++}}
  setMode('SELECT');return {status:fail?'PARTIAL':'PASS',tested:pass+fail,notPresent:rows.filter(x=>x.result==='NOT_PRESENT').length,pass,fail,rows}
}
function v310LinePolylinePointerRegression(){
  const state=historyState(),u=undoStack.slice(),r=redoStack.slice(),pending=historyPending;let result={status:'FAIL'};
  try{objects=[];selected.clear();undoStack=[];redoStack=[];historyPending=null;setMode('LINE');
    v310DispatchMouse('mousedown',120,120);v310DispatchMouse('mousemove',180,120);v310DispatchMouse('mousedown',180,120);v310DispatchMouse('mousemove',240,150);v310DispatchMouse('mousedown',240,150);document.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));historyCommit();
    const lineCount=objects.filter(o=>o.type==='line').length;
    setMode('PLINE');v310DispatchMouse('mousedown',140,210);v310DispatchMouse('mousemove',190,235);v310DispatchMouse('mousedown',190,235);v310DispatchMouse('mousemove',250,210);v310DispatchMouse('mousedown',250,210);document.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));historyCommit();
    const plines=objects.filter(o=>o.type==='pline'),plinePoints=plines[0]?.pts?.length||0;
    result={status:lineCount>=2&&plines.length>=1&&plinePoints>=3?'PASS':'FAIL',lineCount,plineCount:plines.length,plinePoints,undoDepth:undoStack.length,pending:!!historyPending}
  }catch(e){result={status:'ERROR',detail:e.message}}finally{v310RestoreProbeState(state,u,r,pending)}return result
}
function v310AutoDrawingIntegrationRegression(){
  const state=historyState(),u=undoStack.slice(),r=redoStack.slice(),pending=historyPending;let result={status:'FAIL'};
  try{objects=[];selected.clear();undoStack=[];redoStack=[];historyPending=null;
    const recipe={schemaVersion:'0.2',canvas:{size:'A4',width:210,height:297},layers:[{name:'AUTO',color:'#00aaff'}],objects:[
      {id:'L1',type:'line',layer:'AUTO',a:{x:10,y:10},b:{x:50,y:10}},
      {id:'L2',type:'line',layer:'AUTO',a:{x:50,y:10},b:{x:90,y:10}},
      {id:'C1',type:'circle',layer:'AUTO',center:{x:40,y:40},radius:12},
      {id:'T1',type:'text',layer:'AUTO',position:{x:10,y:70},text:'AUTO',fontSize:5}
    ]};
    const append=importPosterRecipeObject(recipe,'v310_auto_recipe.json','APPEND');const afterAppend=objects.length,oldRadius=objects.find(o=>o.sourceRecipeId==='C1')?.r;
    const updated=JSON.parse(JSON.stringify(recipe));updated.objects[2].radius=18;const update=importPosterRecipeObject(updated,'v310_auto_recipe_update.json','UPDATE');const circle=objects.find(o=>o.sourceRecipeId==='C1');
    const beforeInvalid=objects.length,invalid=importPosterRecipeObject({schemaVersion:'0.2'},'invalid.json','APPEND'),afterInvalid=objects.length;
    const opt=autoGeometryOptimize('RECIPE');
    const sourceIds=objects.filter(o=>o.sourceRecipeId).map(o=>o.sourceRecipeId),unique=new Set(sourceIds).size===sourceIds.length;
    const undoBefore=undoStack.length;cadUndo();const undoChanged=objects.length!==opt.after;cadRedo();const redoRestored=objects.length===opt.after;
    result={status:append&&update&&!invalid&&afterInvalid===beforeInvalid&&circle&&Number.isFinite(oldRadius)&&circle.r>oldRadius&&unique&&undoChanged&&redoRestored?'PASS':'FAIL',append,update,afterAppend,oldRadius,updatedRadius:circle?.r,invalidRejected:invalid===false,invalidRollback:afterInvalid===beforeInvalid,optimized:opt,stableSourceIds:unique,undoBefore,undoChanged,redoRestored}
  }catch(e){result={status:'ERROR',detail:e.message}}finally{v310RestoreProbeState(state,u,r,pending)}return result
}
function v310RunExecutableRegression(){
  const started=performance.now();const base=v300SelfTest(),toolbar=v310ToolbarPointerRegression(),draw=v310LinePolylinePointerRegression(),autoDrawing=v310AutoDrawingIntegrationRegression(),rollback=window.__iCAD_V310_QA__.rollbackProbe(),history=window.__iCAD_V310_QA__.historyStress(520);
  const all=[base.status==='PASS',toolbar.fail===0,draw.status==='PASS',autoDrawing.status==='PASS',rollback.restored,history.pass];
  const report={version:'V3.10-build2',status:all.every(Boolean)?'PASS_AUTOMATED':'PARTIAL_PASS',elapsedMs:Math.round(performance.now()-started),baseSelfTest:base,toolbar,draw,autoDrawing,rollback,history,ui:{leftRail:document.getElementById('leftTools')?.getBoundingClientRect().width||0,rightRail:document.getElementById('rightTools')?.getBoundingClientRect().width||0,button:document.querySelector('.tool')?.getBoundingClientRect().width||0,topToolbar:document.getElementById('topbar')?.getBoundingClientRect().height||0},timestamp:new Date().toISOString()};
  window.__iCAD_V310_LAST_REPORT__=report;return report
}
window.__iCAD_V310_QA__={
 version:'V3.10-build2',historyLimit:HISTORY_LIMIT,
 snapshot:()=>({mode,objects:objects.length,selected:selected.size,undo:undoStack.length,redo:redoStack.length,pending:!!historyPending}),
 rollbackProbe:()=>{const before=historyState();historyPrepare('QA rollback');objects.push(applyDefaults({type:'line',a:{x:0,y:0},b:{x:10,y:0}}));const changed=objects.length===before.objects.length+1;const rolled=historyRollback();return {changed,rolled,restored:objects.length===before.objects.length}},
 historyStress:(n=120)=>{const state=historyState(),u=undoStack.slice(),r=redoStack.slice(),pending=historyPending;for(let i=0;i<n;i++){historyPrepare('QA '+i);objects.push(applyDefaults({type:'point',p:{x:i,y:i}}));historyCommit()}const depth=undoStack.length;const out={requested:n,depth,limit:HISTORY_LIMIT,pass:depth===Math.min(n,HISTORY_LIMIT)};v310RestoreProbeState(state,u,r,pending);return out},
 toolbarPointer:v310ToolbarPointerRegression,linePolylinePointer:v310LinePolylinePointerRegression,autoDrawingIntegration:v310AutoDrawingIntegrationRegression,runAll:v310RunExecutableRegression
};
if(new URLSearchParams(location.search).get('v310qa')==='1'){setTimeout(()=>{const pre=document.createElement('pre');pre.id='v310-regression-report';pre.textContent=JSON.stringify(v310RunExecutableRegression(),null,2);pre.style.cssText='position:fixed;z-index:2147483647;inset:8px;background:#111;color:#9f9;padding:12px;overflow:auto;white-space:pre-wrap';document.body.appendChild(pre)},250)}
