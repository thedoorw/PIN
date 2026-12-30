// iCAD core sub-module 7/10: 004-07-file-recipe (split from core.js
// by tools/split-core-esm.mjs; evaluation order preserved, see core.js).
import { S, R, G, C } from './state.js';
import { $, autosaveKey, bitmapFile, cadFile, canvas, ctx, geometryTolerance, historyPrepare, historyRollback, icadStorage, icadStorageGet, mouse, note, paperSizes, recipeFile, rememberSelection, storageKeys, wrap } from './004-01-state-history-grammar-data.js';
import { activeEditObjects, addSelectionWithGroup, currentLayoutObjects, dist, eraseSelectHit, hitDimension, isDimensionMode, layerRecord, lineTypeDash, log, normalizeColor, objectColor, resolveColor } from './004-02-grammar-shell-mode.js';
import { arcData } from './004-03-dxf-command-kernel.js';
import { downloadText } from './004-06-poster-production.js';
C.startRecipeRepair = startRecipeRepair;
C.exportNormalizedLastRecipe = exportNormalizedLastRecipe;
C.ensureRecipeLayer = ensureRecipeLayer;
R.recipeEntity = recipeEntity;
C.startRecipeImport = startRecipeImport;
C.startRecipePreflight = startRecipePreflight;
C.autoGeometryOptimize = autoGeometryOptimize;
C.startAutoDrawImport = startAutoDrawImport;
C.autoDrawQaPanel = autoDrawQaPanel;
C.exportPosterRecipe = exportPosterRecipe;
C.selectRecipeSource = selectRecipeSource;
C.clearRecipeObjects = clearRecipeObjects;
C.recipeQaPanel = recipeQaPanel;
C.recipeInfoPanel = recipeInfoPanel;
C.recipeMapPanel = recipeMapPanel;
C.recipeIssuesPanel = recipeIssuesPanel;
R.exportPNG = exportPNG;
C.svgEsc = svgEsc;
C.exportSVG = exportSVG;
R.dxfLayer = dxfLayer;
R.exportDXF = exportDXF;
C.autosavePayload = autosavePayload;
C.handleAutosaveCommand = handleAutosaveCommand;
C.recoverAutosaveDraft = recoverAutosaveDraft;
C.clearAutosaveDraft = clearAutosaveDraft;
C.ensureObjectLayer = ensureObjectLayer;
R.isObjectVisible = isObjectVisible;
R.isObjectLocked = isObjectLocked;
C.handleLayerCommand = handleLayerCommand;
C.paperDims = paperDims;
C.clonePaperState = clonePaperState;
C.syncActiveLayoutPaper = syncActiveLayoutPaper;
C.applyActiveLayoutPaper = applyActiveLayoutPaper;
R.layoutNames = layoutNames;
C.sanitizeLayoutName = sanitizeLayoutName;
R.getActiveLayout = getActiveLayout;
C.ensureDefaultViewport = ensureDefaultViewport;
C.currentViewport = currentViewport;
C.layoutScr = layoutScr;
C.viewportModelScr = viewportModelScr;
C.viewportModelWrd = viewportModelWrd;
R.pointInViewport = pointInViewport;
C.updateSpaceTabs = updateSpaceTabs;
R.switchToModelSpace = switchToModelSpace;
R.switchToLayoutSpace = switchToLayoutSpace;
R.enterViewportEdit = enterViewportEdit;
R.exitViewportEdit = exitViewportEdit;
C.fitActiveViewportToModel = fitActiveViewportToModel;
R.layoutPushObject = layoutPushObject;
C.hitLayoutObject = hitLayoutObject;
R.layoutObjectGripPoints = layoutObjectGripPoints;
R.startLayoutGripDrag = startLayoutGripDrag;
R.updateLayoutGripDrag = updateLayoutGripDrag;
R.startModelGripDrag = startModelGripDrag;
R.updateModelGripDrag = updateModelGripDrag;
C.modelGripQaStatus = modelGripQaStatus;
R.startViewportGripDrag = startViewportGripDrag;
R.handleLayoutMouseDown = handleLayoutMouseDown;
// ===== platform/core/004-07-file-recipe.js =====
cadFile?.addEventListener('change',e=>{
  const f=e.target.files&&e.target.files[0]; if(!f)return;
  const reader=new FileReader();reader.onload=ev=>R.loadDraftJSONText(String(ev.target.result||''));reader.readAsText(f);
});

const POSTER_RECIPE_SCHEMA_VERSION='0.2';
S.pendingRecipeImportMode = 'APPEND';
S.pendingRecipeAction = 'IMPORT';
S.lastRecipePreflight = {status:'NONE',name:'',schemaVersion:'',objects:0,typeCounts:{},duplicateIds:[],missingIds:[],unsupportedTypes:[],warnings:[],errors:[],timestamp:''};
S.lastRecipeData = null;
S.lastRecipeImport = {status:'NONE',name:'',mode:'APPEND',schemaVersion:'',imported:0,updated:0,replaced:0,skipped:0,warnings:[],errors:[],objectIds:[],timestamp:'',canvas:null};
S.lastRecipeRepair = {status:'NONE',name:'',fixedIds:0,fixedDuplicates:0,fixedTypes:0,fixedGeometry:0,warnings:[],timestamp:'',data:null};
const RECIPE_TYPE_ALIASES={box:'rectangle',square:'rectangle',disc:'circle',oval:'ellipse',segment:'line',bar:'thick_bar',path:'polyline',poly:'polygon',label:'text',paragraph:'mtext',dot:'point'};
function recipeStableId(raw,i,used){let id=String(raw?.id||'').trim();if(!id)id='obj_'+String(i+1).padStart(4,'0');let base=id,n=2;while(used.has(id))id=base+'_'+n++;used.add(id);return id}
function normalizeRecipePointValue(p){if(Array.isArray(p))return {x:recipeNum(p[0]),y:recipeNum(p[1])};return {x:recipeNum(p?.x),y:recipeNum(p?.y)}}
function normalizeRecipeObject(raw,i,used,stats){const o=JSON.parse(JSON.stringify(raw||{}));let type=String(o.type||o.kind||'').toLowerCase();if(RECIPE_TYPE_ALIASES[type]){type=RECIPE_TYPE_ALIASES[type];stats.fixedTypes++}o.type=type||'point';delete o.kind;const oldId=String(o.id||'').trim();o.id=recipeStableId(o,i,used);if(!oldId)stats.fixedIds++;else if(o.id!==oldId)stats.fixedDuplicates++;
  o.zIndex=recipeNum(o.zIndex??o.z??i,i);delete o.z;o.visible=o.visible!==false;o.locked=!!o.locked;
  o.style=o.style&&typeof o.style==='object'?o.style:{};if(o.stroke!=null&&o.style.stroke==null)o.style.stroke=o.stroke;if(o.fill!=null&&o.style.fill==null)o.style.fill=o.fill;if(o.strokeWidth!=null&&o.style.strokeWidth==null)o.style.strokeWidth=o.strokeWidth;if(o.opacity!=null&&o.style.opacity==null)o.style.opacity=o.opacity;
  o.style.stroke=recipeColor(o.style.stroke,'BYLAYER');o.style.fill=recipeColor(o.style.fill,'none');o.style.strokeWidth=Math.max(.01,recipeNum(o.style.strokeWidth,1));o.style.opacity=Math.max(0,Math.min(1,recipeNum(o.style.opacity,1)));o.layer=String(o.layer||'RECIPE');
  if(type==='rectangle'||type==='rect'){let x=recipeNum(o.x??o.left),y=recipeNum(o.y??o.top),w=recipeNum(o.width??o.w),h=recipeNum(o.height??o.h);if(w<0){x+=w;w=Math.abs(w);stats.fixedGeometry++}if(h<0){y+=h;h=Math.abs(h);stats.fixedGeometry++}o.type='rectangle';o.x=x;o.y=y;o.width=w;o.height=h}
  else if(type==='circle'){o.center=normalizeRecipePointValue(o.center||o.c||{x:o.cx??o.x,y:o.cy??o.y});o.radius=Math.abs(recipeNum(o.radius??o.r));if(recipeNum(o.radius??o.r)<0)stats.fixedGeometry++}
  else if(type==='ellipse'){o.center=normalizeRecipePointValue(o.center||o.c||{x:o.cx??o.x,y:o.cy??o.y});o.rx=Math.abs(recipeNum(o.rx??(o.width??o.w)/2));o.ry=Math.abs(recipeNum(o.ry??(o.height??o.h)/2))}
  else if(type==='line'||type==='thick_bar'){o.a=normalizeRecipePointValue(o.a||o.start||{x:o.x1,y:o.y1});o.b=normalizeRecipePointValue(o.b||o.end||{x:o.x2,y:o.y2})}
  else if(['polyline','pline','polygon'].includes(type)){o.type=type==='pline'?'polyline':type;o.points=(o.points||o.pts||[]).map(normalizeRecipePointValue);o.closed=o.type==='polygon'||!!o.closed}
  else if(type==='arc'){if(o.center||o.c||o.radius!=null||o.r!=null){o.center=normalizeRecipePointValue(o.center||o.c);o.radius=Math.abs(recipeNum(o.radius??o.r));o.startAngle=recipeNum(o.startAngle??o.start,0);o.endAngle=recipeNum(o.endAngle??o.end,90)}else{o.a=normalizeRecipePointValue(o.a||o.start);o.m=normalizeRecipePointValue(o.m||o.mid);o.b=normalizeRecipePointValue(o.b||o.end)}}
  else if(type==='text'||type==='mtext'){o.position=normalizeRecipePointValue(o.position||o.p||{x:o.x,y:o.y});o.text=String(o.text??o.value??'');o.fontSize=Math.max(.01,recipeNum(o.fontSize??o.size,12))}
  else if(type==='point'){o.position=normalizeRecipePointValue(o.position||o.p||o)}
  return o}
function normalizePosterRecipeData(data,name='poster_recipe.json'){const check=validatePosterRecipe(data),flat=check.objects||[],used=new Set(),stats={fixedIds:0,fixedDuplicates:0,fixedTypes:0,fixedGeometry:0};const objects=flat.map((o,i)=>normalizeRecipeObject(o,i,used,stats));const c=data?.canvas||{};const normalized={schemaVersion:POSTER_RECIPE_SCHEMA_VERSION,metadata:{...(data?.metadata||{}),normalizedBy:'iCAD V1.30',normalizedAt:new Date().toISOString(),sourceFile:name},canvas:{coordinateSpace:String(c.coordinateSpace||c.coordinates||'absolute').toLowerCase(),size:String(c.size||S.paper.name||'A4').toUpperCase(),width:Math.abs(recipeNum(c.width,S.paper.w)),height:Math.abs(recipeNum(c.height,S.paper.h)),orientation:String(c.orientation||S.paper.orientation||'PORTRAIT').toUpperCase(),background:recipeColor(c.background,S.paper.bg)},layers:Array.isArray(data?.layers)?data.layers.map(l=>({name:String(l.name||l.id||'RECIPE'),color:recipeColor(l.color,'#ffffff'),visible:l.visible!==false,locked:!!l.locked})):[],objects};return {data:normalized,stats,warnings:check.warnings||[]}}
function repairRecipeObject(data,name='poster_recipe.json'){const r=normalizePosterRecipeData(data,name);S.lastRecipeData=r.data;S.lastRecipeRepair={status:'READY',name,fixedIds:r.stats.fixedIds,fixedDuplicates:r.stats.fixedDuplicates,fixedTypes:r.stats.fixedTypes,fixedGeometry:r.stats.fixedGeometry,warnings:r.warnings,timestamp:new Date().toISOString(),data:r.data};downloadJSON(r.data,name.replace(/\.json$/i,'')+'_normalized_v0.2.json');recipeRepairPanel();log('REPAIRRECIPE: normalized '+r.data.objects.length+' object(s)');return true}
function startRecipeRepair(){if(!recipeFile){log('REPAIRRECIPE: file input unavailable');return}S.pendingRecipeAction='REPAIR';recipeFile.value='';recipeFile.click();log('REPAIRRECIPE: choose Poster Recipe JSON')}
function exportNormalizedLastRecipe(){if(!S.lastRecipeData){log('NORMALIZERECIPE: no recipe loaded');return}repairRecipeObject(S.lastRecipeData,'last_recipe.json')}
function recipeRepairPanel(){const r=S.lastRecipeRepair;C.showHelpPanel('Poster Recipe Normalize / Repair',[{heading:'Result',lines:[`Status: ${r.status}`,`File: ${r.name||'none'}`,`Generated IDs: ${r.fixedIds}`,`Renamed duplicate IDs: ${r.fixedDuplicates}`,`Mapped type aliases: ${r.fixedTypes}`,`Geometry repairs: ${r.fixedGeometry}`]},{heading:'Warnings',lines:r.warnings?.length?r.warnings:['None']},{heading:'Output',lines:['A normalized Schema v0.2 JSON was downloaded.','The original file is never modified.','Use `IMPORTRECIPE UPDATE` after reviewing stable IDs.']}])}

function recipeNum(v,fallback=0){const n=Number(v);return Number.isFinite(n)?n:fallback}
function recipeColor(v,fallback='BYLAYER'){if(v==null||v==='')return fallback;const s=String(v).trim();if(/^#[0-9a-fA-F]{3,8}$/.test(s)||/^rgba?\(/i.test(s)||s.toUpperCase()==='BYLAYER'||s.toLowerCase()==='none')return s;return fallback}
function recipePoint(p,ctx){if(Array.isArray(p))p={x:p[0],y:p[1]};p=p||{};let x=recipeNum(p.x),y=recipeNum(p.y);if(ctx.normalized){x*=ctx.w;y*=ctx.h}return {x:ctx.ox+x,y:ctx.oy+y}}
function recipeSize(v,total,normalized){const n=recipeNum(v);return normalized?n*total:n}
function rotatePt(p,c,a){const cs=Math.cos(a),sn=Math.sin(a),dx=p.x-c.x,dy=p.y-c.y;return {x:c.x+dx*cs-dy*sn,y:c.y+dx*sn+dy*cs}}
function recipeStyle(src,base={}){const st=src.style||src;return {...base,color:recipeColor(st.stroke??src.stroke??base.color,'BYLAYER'),fill:recipeColor(st.fill??src.fill??base.fill,'none'),lw:Math.max(.01,recipeNum(st.strokeWidth??src.strokeWidth??base.lw,1)),linetype:String(st.linetype??src.linetype??base.linetype??'BYLAYER'),opacity:Math.max(0,Math.min(1,recipeNum(st.opacity??src.opacity??base.opacity,1))),layer:String(src.layer||base.layer||'RECIPE'),groupId:src.groupId||src.group||base.groupId||'',sourceRecipeId:String(src.id||base.sourceRecipeId||'')};}
function ensureRecipeLayer(name,color='#ffffff'){const key=String(name||'RECIPE').trim()||'RECIPE';if(!S.layers.items[key])S.layers.items[key]={name:key,color:recipeColor(color,'#ffffff'),visible:true,locked:false};return key}
function recipeArcFromCenter(src,ctx,style){const c=recipePoint(src.center||src.c,ctx),r=recipeSize(src.radius??src.r,Math.min(ctx.w,ctx.h),ctx.normalized);let a0=recipeNum(src.startAngleDeg??src.startAngle??src.start??0),a1=recipeNum(src.endAngleDeg??src.endAngle??src.end??90);const unit=String(src.angleUnit||src.angleUnits||((src.startAngleDeg!=null||src.endAngleDeg!=null)?'deg':'auto')).toLowerCase();if(unit==='deg'||(unit==='auto'&&(Math.abs(a0)>Math.PI*2+0.01||Math.abs(a1)>Math.PI*2+0.01))){a0*=Math.PI/180;a1*=Math.PI/180}const ccw=src.ccw!=null?src.ccw!==false:(src.clockwiseScreen!=null?src.clockwiseScreen!==false:true);let sweep=a1-a0;if(ccw&&sweep<0)sweep+=Math.PI*2;if(!ccw&&sweep>0)sweep-=Math.PI*2;const am=a0+sweep/2;return R.applyDefaults({...style,type:'arc',a:{x:c.x+r*Math.cos(a0),y:c.y+r*Math.sin(a0)},m:{x:c.x+r*Math.cos(am),y:c.y+r*Math.sin(am)},b:{x:c.x+r*Math.cos(a1),y:c.y+r*Math.sin(a1)}})}
function recipeEntity(src,ctx){const type=String(src.type||src.kind||'').toLowerCase();const style=recipeStyle(src);style.layer=ensureRecipeLayer(style.layer,src.layerColor||src.stroke||'#ffffff');const rot=recipeNum(src.rotation,0)*Math.PI/180;
  if(type==='line'||type==='thick_bar'){let a=recipePoint(src.a||src.start||{x:src.x1,y:src.y1},ctx),b=recipePoint(src.b||src.end||{x:src.x2,y:src.y2},ctx);return R.applyDefaults({...style,type:'line',a,b,lw:type==='thick_bar'?Math.max(style.lw,recipeSize(src.width??src.thickness??.02,Math.min(ctx.w,ctx.h),ctx.normalized)):style.lw})}
  if(type==='rectangle'||type==='rect'){const x=recipePoint({x:src.x??src.left??0,y:src.y??src.top??0},ctx),w=recipeSize(src.width??src.w,ctx.w,ctx.normalized),h=recipeSize(src.height??src.h,ctx.h,ctx.normalized),c={x:x.x+w/2,y:x.y+h/2};if(rot){const pts=[{x:x.x,y:x.y},{x:x.x+w,y:x.y},{x:x.x+w,y:x.y+h},{x:x.x,y:x.y+h}].map(p=>rotatePt(p,c,rot));return R.applyDefaults({...style,type:'polygon',pts,closed:true})}return R.applyDefaults({...style,type:'rect',a:x,b:{x:x.x+w,y:x.y+h}})}
  if(type==='circle'){const c=recipePoint(src.center||src.c||{x:src.cx??src.x,y:src.cy??src.y},ctx),r=recipeSize(src.radius??src.r,Math.min(ctx.w,ctx.h),ctx.normalized);return R.applyDefaults({...style,type:'circle',c,r:Math.abs(r)})}
  if(type==='ellipse'){const c=recipePoint(src.center||src.c||{x:src.cx??src.x,y:src.cy??src.y},ctx),rx=Math.abs(recipeSize(src.rx??(src.width??src.w)/2,ctx.w,ctx.normalized)),ry=Math.abs(recipeSize(src.ry??(src.height??src.h)/2,ctx.h,ctx.normalized));if(rot){const pts=[];for(let i=0;i<48;i++){const a=i/48*Math.PI*2;pts.push(rotatePt({x:c.x+rx*Math.cos(a),y:c.y+ry*Math.sin(a)},c,rot))}return R.applyDefaults({...style,type:'polygon',pts,closed:true})}return R.applyDefaults({...style,type:'ellipse',c,rx,ry})}
  if(type==='polyline'||type==='pline'||type==='polygon'){const pts=(src.points||src.pts||[]).map(p=>recipePoint(p,ctx));return R.applyDefaults({...style,type:type==='polygon'?'polygon':'pline',pts,closed:type==='polygon'||!!src.closed})}
  if(type==='arc'){if(src.center||src.c||src.radius!=null||src.r!=null)return recipeArcFromCenter(src,ctx,style);return R.applyDefaults({...style,type:'arc',a:recipePoint(src.a||src.start,ctx),m:recipePoint(src.m||src.mid,ctx),b:recipePoint(src.b||src.end,ctx)})}
  if(type==='spline'){const sourcePoints=src.points||src.pts||[src.p0,src.p1,src.p2,src.p3].filter(Boolean);const pts=(sourcePoints||[]).map(p=>recipePoint(p,ctx));return R.applyDefaults({...style,type:'spline',pts,closed:!!src.closed,degree:Math.max(1,Math.floor(recipeNum(src.degree,Math.min(3,Math.max(1,pts.length-1)))))})}
  if(type==='text'||type==='mtext'){const p=recipePoint(src.position||src.p||{x:src.x,y:src.y},ctx);return R.applyDefaults({...style,type:type==='mtext'?'mtext':'text',p,text:String(src.text??src.value??''),size:recipeSize(src.fontSize??src.size??12,ctx.h,ctx.normalized),font:String(src.font||src.fontFamily||'Arial'),align:String(src.align||src.textAlign||'left').toLowerCase(),rotation:rot})}
  if(type==='point'){return R.applyDefaults({...style,type:'point',p:recipePoint(src.position||src.p||src,ctx)})}
  if(type==='hatch'){const loops=(src.loops||src.boundaryLoops||(src.points?[src.points]:[])).map((l,i)=>{const pts=(Array.isArray(l)?l:(l.points||l.pts||[])).map(p=>recipePoint(p,ctx));return {pts,depth:Array.isArray(l)?(i?1:0):Math.max(0,Math.floor(recipeNum(l.depth,i?1:0))),role:Array.isArray(l)?(i?'HOLE':'OUTER'):String(l.role||(i?'HOLE':'OUTER')).toUpperCase(),sourceRefs:[]}}).filter(l=>l.pts.length>=3);const pattern=String(src.pattern||'ANSI31').toUpperCase();return R.applyDefaults({...style,type:'hatch',pts:loops[0]?.pts||[],closed:true,pattern,hatchPattern:pattern,patternType:String(src.patternType||(pattern==='SOLID'?'SOLID':pattern==='GRADIENT'?'GRADIENT':'PREDEFINED')).toUpperCase(),angle:recipeNum(src.angle,45),hatchAngle:recipeNum(src.angle,45),scale:Math.max(.001,recipeNum(src.scale,1)),hatchScale:Math.max(.001,recipeNum(src.scale,1)),spacing:Math.max(.001,recipeNum(src.spacing,10)),origin:recipePoint(src.origin||{x:0,y:0},ctx),hatchOrigin:recipePoint(src.origin||{x:0,y:0},ctx),gradientColor2:recipeColor(src.gradientColor2,'#FFFFFF'),transparency:Math.max(0,Math.min(90,recipeNum(src.transparency,0))),associative:false,boundaryLoops:loops,hatchLoops:loops.map(l=>l.pts),islandMode:String(src.islandMode||'NORMAL').toUpperCase(),sourceBoundaryRefs:[],sourceEntityIds:[],assocStatus:'detached',hatchMetadata:{schema:'iCAD-HATCH-v0.4',createdAt:new Date().toISOString()}})}
  if(type==='array'){const sources=(Array.isArray(src.sources)?src.sources:[]).map((so,i)=>{const raw=so?.object||so;const ent=recipeEntity(raw,ctx);delete ent.entityId;return {sourceKey:String(so?.sourceKey||('S'+i)),sourceEntityId:'',object:ent}});const params={...(src.params||{})};if(params.center)params.center=recipePoint(params.center,ctx);if(params.pathSnapshot)params.pathSnapshot=recipeEntity(params.pathSnapshot,ctx);return R.applyDefaults({...style,type:'array',arrayVersion:1,arrayType:String(src.arrayType||'RECT').toUpperCase(),associative:src.associative!==false,basePoint:recipePoint(src.basePoint||src.base||{x:0,y:0},ctx),params,sources,memberIdentityStrategy:'ARRAY_STABLE_ID/POSITION/SOURCE_KEY',dxfPolicy:'EXPLODE_ON_EXPORT'})}
  if(type==='dimension'){const ent={...style,type:'dimension',dim:String(src.dim||src.dimKind||'linear'),dimStyle:String(src.dimStyle||'Standard'),text:String(src.text??''),textOverride:String(src.textOverride??''),size:Math.max(.01,recipeSize(src.size??src.fontSize??22,ctx.h,ctx.normalized)),arrowSize:Math.max(0,recipeNum(src.arrowSize,6)),precision:Math.max(0,Math.floor(recipeNum(src.precision,2))),associative:false,references:[],assocStatus:'detached'};if(src.definition&&typeof src.definition==='object'){ent.dimensionVersion='D1';ent.definition=JSON.parse(JSON.stringify(src.definition))}for(const k of ['a','b','p','c','v','textPosition'])if(src[k])ent[k]=recipePoint(src[k],ctx);if(src.r!=null)ent.r=Math.abs(recipeNum(src.r));if(src.measurement!=null)ent.measurement=recipeNum(src.measurement);if(src.axis)ent.axis=String(src.axis).toUpperCase();const out=R.applyDefaults(ent);try{window.__iCAD_DIMENSION_V01__?.recompute?.(out,false)}catch(e){window.__iCAD_ERROR_CHANNEL_V1__?.report('recipe-dimension-recompute',e)}return out}
  if(type==='leader'){const pts=(src.points||src.pts||[src.a,src.b].filter(Boolean)).map(p=>recipePoint(p,ctx));const h=Math.max(.01,recipeSize(src.height??src.size??22,ctx.h,ctx.normalized));const ent=R.applyDefaults({...style,type:'leader',pts,a:pts[0],b:pts[pts.length-1],text:String(src.text??''),height:h,size:h,arrowSize:Math.max(0,recipeNum(src.arrowSize,6)),arrowEnabled:src.arrowEnabled!==false,leaderPathType:String(src.leaderPathType||'STRAIGHT').toUpperCase(),landingLength:Math.max(0,recipeNum(src.landingLength,0)),dimStyle:String(src.dimStyle||'Standard')});return window.__iCAD_ANNOTATION_V01__?.normalize?.(ent)||ent}
  throw new Error('Unsupported type: '+type);
}
function recipeMergeStyle(parent,child){return {...(parent||{}),...(child||{}),style:{...((parent||{}).style||{}),...((child||{}).style||{})}}}
function recipeTransformPointRaw(p,tr={}){if(Array.isArray(p))p={x:p[0],y:p[1]};p={...(p||{})};let x=recipeNum(p.x),y=recipeNum(p.y),sx=recipeNum(tr.scaleX??tr.scale,1),sy=recipeNum(tr.scaleY??tr.scale,1),a=recipeNum(tr.rotation,0)*Math.PI/180;x*=sx;y*=sy;const cs=Math.cos(a),sn=Math.sin(a),rx=x*cs-y*sn,ry=x*sn+y*cs;return {x:rx+recipeNum(tr.x??tr.translateX,0),y:ry+recipeNum(tr.y??tr.translateY,0)}}
function recipeApplyContainerTransform(o,tr={}){const r={...o};const pointKeys=['a','b','m','c','center','start','end','mid','position','p'];for(const k of pointKeys)if(r[k]!=null)r[k]=recipeTransformPointRaw(r[k],tr);if(Array.isArray(r.points))r.points=r.points.map(p=>recipeTransformPointRaw(p,tr));if(Array.isArray(r.pts))r.pts=r.pts.map(p=>recipeTransformPointRaw(p,tr));if(r.x!=null||r.y!=null){const p=recipeTransformPointRaw({x:r.x,y:r.y},tr);r.x=p.x;r.y=p.y}r.rotation=recipeNum(r.rotation,0)+recipeNum(tr.rotation,0);const sx=Math.abs(recipeNum(tr.scaleX??tr.scale,1)),sy=Math.abs(recipeNum(tr.scaleY??tr.scale,1));if(r.width!=null)r.width=recipeNum(r.width)*sx;if(r.w!=null)r.w=recipeNum(r.w)*sx;if(r.height!=null)r.height=recipeNum(r.height)*sy;if(r.h!=null)r.h=recipeNum(r.h)*sy;if(r.radius!=null)r.radius=recipeNum(r.radius)*(sx+sy)/2;if(r.r!=null)r.r=recipeNum(r.r)*(sx+sy)/2;if(r.rx!=null)r.rx=recipeNum(r.rx)*sx;if(r.ry!=null)r.ry=recipeNum(r.ry)*sy;return r}
function flattenRecipeObjects(data){const roots=data?.objects||data?.entities||data?.scene?.objects||[];const out=[];function walk(list,parentStyle={},parentGroup='',parentTransform={}){for(const raw of list||[]){if(!raw||typeof raw!=='object'){out.push(raw);continue}const type=String(raw.type||raw.kind||'').toLowerCase(),groupId=String(raw.groupId||raw.group||raw.id||parentGroup||'');const merged=recipeMergeStyle(parentStyle,raw);const tr={x:recipeNum(parentTransform.x,0)+recipeNum(raw.transform?.x??raw.transform?.translateX,0),y:recipeNum(parentTransform.y,0)+recipeNum(raw.transform?.y??raw.transform?.translateY,0),rotation:recipeNum(parentTransform.rotation,0)+recipeNum(raw.transform?.rotation,0),scaleX:recipeNum(parentTransform.scaleX??parentTransform.scale,1)*recipeNum(raw.transform?.scaleX??raw.transform?.scale,1),scaleY:recipeNum(parentTransform.scaleY??parentTransform.scale,1)*recipeNum(raw.transform?.scaleY??raw.transform?.scale,1)};if(type==='group'||Array.isArray(raw.children)||Array.isArray(raw.objects)){walk(raw.children||raw.objects,merged,groupId,tr);continue}let item=recipeApplyContainerTransform({...merged,groupId:raw.groupId||raw.group||parentGroup},parentTransform);out.push(item)}}walk(roots);return out}
function validatePosterRecipe(data){const warnings=[],errors=[];if(!data||typeof data!=='object')errors.push('Root must be a JSON object');const ver=String(data?.schemaVersion||data?.schema_version||data?.metadata?.schemaVersion||'');if(ver&&ver!==POSTER_RECIPE_SCHEMA_VERSION&&ver!=='0.1')warnings.push('Schema version '+ver+' differs from supported '+POSTER_RECIPE_SCHEMA_VERSION);const arr=flattenRecipeObjects(data);if(!Array.isArray(data?.objects||data?.entities||data?.scene?.objects))errors.push('objects[] is required');const ids=new Set();arr.forEach((o,i)=>{if(!o||typeof o!=='object'){warnings.push('Object '+i+' is not an object');return}if(!o.type&&!o.kind)warnings.push('Object '+i+' has no type');if(o.id){if(ids.has(String(o.id)))warnings.push('Duplicate id: '+o.id);ids.add(String(o.id))}if(o.visible===false)warnings.push('Object '+(o.id||i)+' is hidden and will be imported hidden')});return {warnings,errors,objects:arr}}
function recipeCanvasContext(data){const c=data.canvas||data.document||{};const normalized=String(c.coordinateSpace||data.coordinateSpace||'normalized').toLowerCase()!=='absolute';let w=recipeNum(c.width,normalized?1:S.paper.w),h=recipeNum(c.height,normalized?1:S.paper.h);if(c.size&&paperSizes[String(c.size).toUpperCase()]){const s=paperSizes[String(c.size).toUpperCase()];w=s[0];h=s[1]}if(String(c.orientation||'').toUpperCase()==='LANDSCAPE'&&h>w)[w,h]=[h,w];if(normalized){w=S.paper.w;h=S.paper.h}return {w,h,ox:recipeNum(c.origin?.x,0),oy:recipeNum(c.origin?.y,0),normalized,canvas:c}}
function importPosterRecipeObject(data,name='poster_recipe.json',mode='APPEND'){
  recipePreflightObject(data,name);
  mode=String(mode||'APPEND').toUpperCase();if(!['APPEND','REPLACE','UPDATE'].includes(mode))mode='APPEND';
  const check=validatePosterRecipe(data),ctx=recipeCanvasContext(data);S.lastRecipeData=data;S.lastRecipeImport={status:'VALIDATING',name,mode,schemaVersion:String(data.schemaVersion||data.schema_version||data.metadata?.schemaVersion||''),imported:0,updated:0,replaced:0,skipped:0,warnings:[...check.warnings],errors:[...check.errors],objectIds:[],timestamp:new Date().toISOString(),canvas:ctx.canvas};if(check.errors.length){S.lastRecipeImport.status='FAILED';recipeQaPanel();return false}
  historyPrepare('Import Poster Recipe '+mode);
  if(mode==='REPLACE'){const before=S.objects.length;S.objects=S.objects.filter(o=>!o.sourceRecipeId);S.lastRecipeImport.replaced=before-S.objects.length}
  const existingById=new Map();S.objects.forEach((o,i)=>{if(o.sourceRecipeId)existingById.set(String(o.sourceRecipeId),i)});
  const c=data.canvas||{};if(c.size&&paperSizes[String(c.size).toUpperCase()]){S.paper.name=String(c.size).toUpperCase();S.paper.w=ctx.w;S.paper.h=ctx.h}if(c.background)S.paper.bg=recipeColor(c.background,S.paper.bg);if(c.orientation)S.paper.orientation=String(c.orientation).toUpperCase();
  (data.layers||[]).forEach(l=>ensureRecipeLayer(l.name||l.id,l.color));
  const ordered=check.objects.map((o,i)=>({o,i,z:recipeNum(o.zIndex??o.z??i,i)})).sort((a,b)=>a.z-b.z||a.i-b.i);
  for(const item of ordered){try{const ent=R.recipeEntity(item.o,ctx);ent.zIndex=item.z;ent.visible=item.o.visible!==false;ent.locked=!!item.o.locked;const id=String(ent.sourceRecipeId||'');if(mode==='UPDATE'&&id&&existingById.has(id)){S.objects[existingById.get(id)]=ent;S.lastRecipeImport.updated++}else{S.objects.push(ent);S.lastRecipeImport.imported++}S.lastRecipeImport.objectIds.push(id)}catch(err){S.lastRecipeImport.skipped++;S.lastRecipeImport.warnings.push('Object '+item.i+': '+err.message)}}
  R.historyCommit();S.lastRecipeImport.status=S.lastRecipeImport.errors.length?'FAILED':(S.lastRecipeImport.skipped?'PARTIAL':'OK');S.selected.clear();R.resetTransient();R.setMode('SELECT');R.draw();C.zoomExtents();log(`IMPORTRECIPE ${mode}: ${S.lastRecipeImport.imported} new, ${S.lastRecipeImport.updated} updated, ${S.lastRecipeImport.skipped} skipped`);return true
}
function startRecipeImport(mode='APPEND'){if(!recipeFile){log('IMPORTRECIPE: file input unavailable');return}S.pendingRecipeAction='IMPORT';S.pendingRecipeImportMode=['REPLACE','UPDATE'].includes(String(mode).toUpperCase())?String(mode).toUpperCase():'APPEND';recipeFile.value='';recipeFile.click();log('IMPORTRECIPE '+S.pendingRecipeImportMode+': choose Poster Recipe JSON')}
function startRecipePreflight(){if(!recipeFile){log('PREFLIGHTRECIPE: file input unavailable');return}S.pendingRecipeAction='PREFLIGHT';recipeFile.value='';recipeFile.click();log('PREFLIGHTRECIPE: choose Poster Recipe JSON')}
function recipePreflightObject(data,name='poster_recipe.json'){
  const check=validatePosterRecipe(data),arr=check.objects||[],typeCounts={},ids=new Set(),duplicateIds=[],missingIds=[],unsupportedTypes=[];
  const supported=new Set(['rectangle','rect','circle','ellipse','line','thick_bar','polyline','pline','polygon','arc','text','mtext','point','hatch','array','dimension','leader','spline','blockref','block_ref','insert']);
  arr.forEach((o,i)=>{const type=String(o?.type||o?.kind||'unknown').toLowerCase();typeCounts[type]=(typeCounts[type]||0)+1;if(!supported.has(type)&&!unsupportedTypes.includes(type))unsupportedTypes.push(type);const id=String(o?.id||'').trim();if(!id)missingIds.push(i);else if(ids.has(id)&&!duplicateIds.includes(id))duplicateIds.push(id);else ids.add(id)});
  const warnings=[...check.warnings];if(missingIds.length)warnings.push(missingIds.length+' object(s) have no stable id; UPDATE roundtrip will be limited');if(unsupportedTypes.length)warnings.push('Unsupported types: '+unsupportedTypes.join(', '));
  S.lastRecipeData=data;S.lastRecipePreflight={status:check.errors.length?'FAILED':(warnings.length?'WARNING':'PASS'),name,schemaVersion:String(data.schemaVersion||data.schema_version||data.metadata?.schemaVersion||''),objects:arr.length,typeCounts,duplicateIds,missingIds,unsupportedTypes,warnings,errors:[...check.errors],timestamp:new Date().toISOString()};recipeMapPanel();log('PREFLIGHTRECIPE: '+S.lastRecipePreflight.status+' / '+arr.length+' object(s)');return !check.errors.length
}
S.lastAutoDrawReport = {status:'NOT RUN',scope:'RECIPE',before:0,after:0,removedInvalid:0,removedDuplicates:0,simplified:0,joinedChains:0,convertedRects:0,timestamp:''};
function sameAutoStyle(a,b){return (a.layer||'0')===(b.layer||'0')&&(a.color||'BYLAYER')===(b.color||'BYLAYER')&&(a.fill||'none')===(b.fill||'none')&&Math.abs((a.lw||1)-(b.lw||1))<1e-9}
function autoRectFromPline(o,tol){if(!o||!['pline','polygon'].includes(o.type)||!Array.isArray(o.pts))return null;let p=o.pts.slice();if(p.length===5&&dist(p[0],p[4])<=tol)p=p.slice(0,4);if(p.length!==4)return null;const xs=[...new Set(p.map(q=>Math.round(q.x/tol)*tol))],ys=[...new Set(p.map(q=>Math.round(q.y/tol)*tol))];if(xs.length!==2||ys.length!==2)return null;const corners=new Set(p.map(q=>`${Math.round(q.x/tol)},${Math.round(q.y/tol)}`));if(corners.size!==4)return null;return {...o,type:'rect',a:{x:Math.min(...p.map(q=>q.x)),y:Math.min(...p.map(q=>q.y))},b:{x:Math.max(...p.map(q=>q.x)),y:Math.max(...p.map(q=>q.y))},closed:true,pts:undefined}}
function autoGeometryOptimize(scope='RECIPE'){
  scope=String(scope||'RECIPE').toUpperCase();const all=['ALL','DRAWING','GLOBAL'].includes(scope),tol=Math.max(S.joinTolerance,geometryTolerance,.001);const before=S.objects.length;historyPrepare('Auto Geometry Optimize');
  let removedInvalid=0,removedDuplicates=0,simplified=0,joinedChains=0,convertedRects=0;
  const isTarget=o=>all||!!o?.sourceRecipeId;
  for(let i=S.objects.length-1;i>=0;i--){const o=S.objects[i];if(isTarget(o)&&C.isZeroObject(o,tol/20)){S.objects.splice(i,1);removedInvalid++;continue}if(isTarget(o)&&C.simplifyObjectGeometry(o,tol/20))simplified++}
  const seen=new Map();for(let i=S.objects.length-1;i>=0;i--){const o=S.objects[i];if(!isTarget(o))continue;const k=C.duplicateKey(o);if(!k)continue;if(seen.has(k)){S.objects.splice(i,1);removedDuplicates++}else seen.set(k,i)}
  const used=new Set(),remove=new Set(),add=[];
  for(let i=0;i<S.objects.length;i++){if(used.has(i)||!isTarget(S.objects[i])||S.objects[i]?.type!=='line')continue;let base=S.objects[i],pts=[C.cloneObj(base.a),C.cloneObj(base.b)],chain=[i];used.add(i);let grown=true;while(grown){grown=false;for(let j=0;j<S.objects.length;j++){const l=S.objects[j];if(used.has(j)||!isTarget(l)||l?.type!=='line'||!sameAutoStyle(base,l))continue;if(C.endpointNear(pts[pts.length-1],l.a,tol)){pts.push(C.cloneObj(l.b));used.add(j);chain.push(j);grown=true;break}if(C.endpointNear(pts[pts.length-1],l.b,tol)){pts.push(C.cloneObj(l.a));used.add(j);chain.push(j);grown=true;break}if(C.endpointNear(pts[0],l.b,tol)){pts.unshift(C.cloneObj(l.a));used.add(j);chain.push(j);grown=true;break}if(C.endpointNear(pts[0],l.a,tol)){pts.unshift(C.cloneObj(l.b));used.add(j);chain.push(j);grown=true;break}}}
    if(chain.length>1){const clean=C.simplifyPts(pts,tol/20),closed=clean.length>2&&dist(clean[0],clean[clean.length-1])<=tol;let neo={...base,type:'pline',pts:clean,closed};const rect=autoRectFromPline(neo,tol);if(rect){neo=rect;convertedRects++}add.push(neo);chain.forEach(x=>remove.add(x));joinedChains++}}
  [...remove].sort((a,b)=>b-a).forEach(i=>S.objects.splice(i,1));S.objects.push(...add);
  for(let i=0;i<S.objects.length;i++){if(!isTarget(S.objects[i]))continue;const r=autoRectFromPline(S.objects[i],tol);if(r){S.objects[i]=r;convertedRects++}}
  S.selected.clear();R.historyCommit();R.resetTransient();R.setMode('SELECT');R.draw();C.zoomExtents();S.lastAutoDrawReport={status:'OK',scope:all?'ALL':'RECIPE',before,after:S.objects.length,removedInvalid,removedDuplicates,simplified,joinedChains,convertedRects,timestamp:new Date().toISOString()};log(`AUTOOPTIMIZE ${S.lastAutoDrawReport.scope}: ${before} → ${S.objects.length}, invalid ${removedInvalid}, duplicate ${removedDuplicates}, joined ${joinedChains}, rect ${convertedRects}`);autoDrawQaPanel();return S.lastAutoDrawReport
}
function startAutoDrawImport(mode='APPEND'){if(!recipeFile){log('AUTODRAW: file input unavailable');return}S.pendingRecipeAction='AUTODRAW';S.pendingRecipeImportMode=['REPLACE','UPDATE'].includes(String(mode).toUpperCase())?String(mode).toUpperCase():'APPEND';recipeFile.value='';recipeFile.click();log('AUTODRAW '+S.pendingRecipeImportMode+': choose Recipe JSON; import and geometry optimization will run automatically')}
function autoDrawQaPanel(){const r=S.lastAutoDrawReport;C.showHelpPanel('iCAD V1.30 Auto Drawing / Geometry Optimizer',[{heading:'Last Optimization',lines:[`Status: ${r.status}`,`Scope: ${r.scope}`,`Objects: ${r.before} → ${r.after}`,`Invalid removed: ${r.removedInvalid}`,`Duplicates removed: ${r.removedDuplicates}`,`Polyline simplifications: ${r.simplified}`,`Line chains joined: ${r.joinedChains}`,`Rectangles recognized: ${r.convertedRects}`]},{heading:'Commands',lines:['`AUTODRAW APPEND` imports a Recipe then optimizes imported geometry.','`AUTODRAW REPLACE` replaces the previous imported scene then optimizes.','`AUTODRAW UPDATE` updates stable IDs then optimizes.','`AUTOOPTIMIZE RECIPE` cleans only Recipe-origin geometry.','`AUTOOPTIMIZE ALL` cleans the entire drawing.','The optimizer is recorded as an Undo transaction.']},{heading:'Current Boundary',lines:['PosterLad generation remains paused.','This version focuses on clean editable CAD geometry after automated import.']}])}
recipeFile?.addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];if(!f)return;const r=new FileReader();r.onload=ev=>{try{const data=JSON.parse(String(ev.target.result||''));if(S.pendingRecipeAction==='PREFLIGHT')recipePreflightObject(data,f.name);else if(S.pendingRecipeAction==='REPAIR')repairRecipeObject(data,f.name);else if(S.pendingRecipeAction==='AUTODRAW'){importPosterRecipeObject(data,f.name,S.pendingRecipeImportMode);autoGeometryOptimize('RECIPE')}else importPosterRecipeObject(data,f.name,S.pendingRecipeImportMode)}catch(err){if(S.pendingRecipeAction==='PREFLIGHT'){S.lastRecipePreflight={status:'FAILED',name:f.name,schemaVersion:'',objects:0,typeCounts:{},duplicateIds:[],missingIds:[],unsupportedTypes:[],warnings:[],errors:[err.message],timestamp:new Date().toISOString()};recipeMapPanel()}else{S.lastRecipeImport={status:'FAILED',name:f.name,mode:S.pendingRecipeImportMode,imported:0,updated:0,replaced:0,skipped:0,warnings:[],errors:[err.message],objectIds:[],timestamp:new Date().toISOString(),canvas:null};log('IMPORTRECIPE: '+err.message);recipeQaPanel()}}};r.readAsText(f)});
function recipeObjectToJson(o,i){const base={id:o.sourceRecipeId||('icad_'+(i+1)),type:o.type,layer:o.layer||'0',groupId:o.groupId||'',zIndex:recipeNum(o.zIndex,i),style:{stroke:o.color||'BYLAYER',fill:o.fill||'none',strokeWidth:o.lw||1,linetype:o.linetype||'BYLAYER',opacity:o.opacity??1},visible:o.visible!==false,locked:!!o.locked};if(o.type==='line')return {...base,start:o.a,end:o.b};if(o.type==='rect')return {...base,type:'rectangle',x:Math.min(o.a.x,o.b.x),y:Math.min(o.a.y,o.b.y),width:Math.abs(o.b.x-o.a.x),height:Math.abs(o.b.y-o.a.y)};if(o.type==='circle')return {...base,center:o.c,radius:o.r};if(o.type==='ellipse')return {...base,center:o.c,rx:o.rx,ry:o.ry};if(['pline','polygon'].includes(o.type))return {...base,type:o.type==='pline'?'polyline':'polygon',points:o.pts||[],closed:!!o.closed};if(o.type==='spline')return {...base,type:'spline',points:o.pts||[],closed:!!o.closed,degree:Math.max(1,Math.floor(recipeNum(o.degree,Math.min(3,Math.max(1,(o.pts||[]).length-1)))))};if(o.type==='arc'){const ad=arcData(o);if(ad){const deg=a=>{let v=a*180/Math.PI;while(v<0)v+=360;while(v>=360)v-=360;return v},start=deg(ad.aa),end=deg(ad.ba),clockwiseScreen=!!ad.ccw,sweepDeg=clockwiseScreen?(end-start+360)%360:(start-end+360)%360;return {...base,type:'arc',center:ad.c,radius:ad.r,startAngleDeg:start,endAngleDeg:end,sweepDeg,clockwiseScreen,angleUnit:'deg'}}return {...base,type:'arc',a:o.a,m:o.m,b:o.b}}if(['text','mtext'].includes(o.type))return {...base,type:o.type,position:o.p,text:o.text||'',fontSize:o.size||12,font:o.font||'Arial',align:o.align||'left',rotation:(o.rotation||0)*180/Math.PI};if(o.type==='point')return {...base,position:o.p};if(o.type==='hatch'){const loops=(o.boundaryLoops?.length?o.boundaryLoops:(o.hatchLoops||[o.pts||[]]).map((pts,i)=>({pts,role:i?'HOLE':'OUTER',depth:i?1:0}))).map(l=>({points:l.pts||l.points||[],role:l.role||'OUTER',depth:l.depth||0}));return {...base,type:'hatch',loops,pattern:o.pattern||o.hatchPattern||'ANSI31',patternType:o.patternType||'PREDEFINED',angle:o.angle??o.hatchAngle??45,scale:o.scale??o.hatchScale??1,spacing:o.spacing??10,origin:o.origin||o.hatchOrigin||{x:0,y:0},gradientColor2:o.gradientColor2||'#FFFFFF',transparency:o.transparency||0,islandMode:o.islandMode||'NORMAL'}}if(o.type==='array'){const params=JSON.parse(JSON.stringify(o.params||{}));if(params.pathSnapshot){const ps=recipeObjectToJson(params.pathSnapshot,0);if(ps)params.pathSnapshot=ps;else delete params.pathSnapshot}return {...base,type:'array',arrayType:o.arrayType||'RECT',associative:o.associative!==false,basePoint:o.basePoint||{x:0,y:0},params,sources:(o.sources||[]).map((so,i)=>({sourceKey:so.sourceKey||('S'+i),object:recipeObjectToJson(so.object,i)})).filter(x=>x.object)}}if(o.type==='dimension'){const out={...base,type:'dimension',dim:o.dim||'linear',dimStyle:o.dimStyle||'Standard',text:o.text||'',textOverride:o.textOverride||'',size:o.size||22,arrowSize:o.arrowSize??6,precision:o.precision??2};if(o.definition)out.definition=JSON.parse(JSON.stringify(o.definition));for(const k of ['a','b','p','c','v','textPosition'])if(o[k])out[k]=o[k];if(o.r!=null)out.r=o.r;if(o.measurement!=null)out.measurement=o.measurement;if(o.axis)out.axis=o.axis;return out}if(o.type==='leader')return {...base,type:'leader',points:o.pts||[o.a,o.b].filter(Boolean),text:o.text||'',height:o.height||o.size||22,arrowSize:o.arrowSize??6,arrowEnabled:o.arrowEnabled!==false,leaderPathType:o.leaderPathType||'STRAIGHT',landingLength:o.landingLength||0,dimStyle:o.dimStyle||'Standard'};return null}
function exportPosterRecipe(){const arr=S.objects.map(recipeObjectToJson).filter(Boolean);const data={schemaVersion:POSTER_RECIPE_SCHEMA_VERSION,metadata:{generator:'iCAD',exportedAt:new Date().toISOString()},canvas:{coordinateSpace:'absolute',size:S.paper.name,width:S.paper.w,height:S.paper.h,orientation:S.paper.orientation,background:S.paper.bg},layers:Object.values(S.layers.items||{}).map(l=>({name:l.name,color:l.color,visible:l.visible!==false,locked:!!l.locked})),objects:arr};downloadJSON(data,'iCAD_Poster_Recipe_'+new Date().toISOString().slice(0,10)+'.json');log('EXPORTRECIPE: '+arr.length+' object(s)')}
function selectRecipeSource(query=''){const q=String(query||'').trim();S.selected.clear();S.objects.forEach((o,i)=>{if(!q||(o.sourceRecipeId&&String(o.sourceRecipeId).includes(q))||(o.groupId&&String(o.groupId).includes(q)))S.selected.add(i)});rememberSelection();R.draw();log('RECIPESELECT: '+S.selected.size+' object(s)')}
function clearRecipeObjects(){historyPrepare('Clear Recipe Objects');const n=S.objects.length;S.objects=S.objects.filter(o=>!o.sourceRecipeId);R.historyCommit();S.selected.clear();R.draw();log('RECIPECLEAR: '+(n-S.objects.length)+' removed')}
function recipeQaPanel(){const r=S.lastRecipeImport;C.showHelpPanel('Poster Recipe Import QA',[{heading:'Status',lines:[`Status: ${r.status}`,`Mode: ${r.mode||'APPEND'}`,`File: ${r.name||'none'}`,`Schema: ${r.schemaVersion||'unspecified'} / supported ${POSTER_RECIPE_SCHEMA_VERSION}`,`Imported: ${r.imported}`,`Updated: ${r.updated||0}`,`Replaced old: ${r.replaced||0}`,`Skipped: ${r.skipped}`,`Warnings: ${r.warnings.length}`,`Errors: ${r.errors.length}`]},{heading:'Warnings',lines:r.warnings.length?r.warnings:['None']},{heading:'Errors',lines:r.errors.length?r.errors:['None']},{heading:'Commands',lines:['`IMPORTRECIPE APPEND` adds objects.','`IMPORTRECIPE REPLACE` replaces earlier recipe objects.','`IMPORTRECIPE UPDATE` updates matching source IDs.','`EXPORTRECIPE` exports current editable geometry.','`RECIPESELECT id-or-group` selects imported objects.','`RECIPECLEAR` removes imported recipe objects.','Each import is one Undo transaction.']}])}
function recipeInfoPanel(){recipeQaPanel()}

function recipeMapPanel(){const r=S.lastRecipePreflight;const typeLines=Object.keys(r.typeCounts||{}).length?Object.entries(r.typeCounts).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k}: ${v}`):['None'];C.showHelpPanel('Poster Recipe Preflight / Mapping',[{heading:'Summary',lines:[`Status: ${r.status}`,`File: ${r.name||'none'}`,`Schema: ${r.schemaVersion||'unspecified'} / supported ${POSTER_RECIPE_SCHEMA_VERSION}`,`Objects: ${r.objects||0}`,`Stable IDs: ${Math.max(0,(r.objects||0)-(r.missingIds||[]).length)}`,`Missing IDs: ${(r.missingIds||[]).length}`,`Duplicate IDs: ${(r.duplicateIds||[]).length}`,`Unsupported types: ${(r.unsupportedTypes||[]).length}`]},{heading:'Object Type Map',lines:typeLines},{heading:'Update Readiness',lines:[(r.missingIds||[]).length?'WARNING: objects without IDs cannot be reliably updated.':'PASS: all objects have stable IDs.',(r.duplicateIds||[]).length?'WARNING: duplicate IDs: '+r.duplicateIds.join(', '):'PASS: no duplicate IDs.',(r.unsupportedTypes||[]).length?'WARNING: unsupported: '+r.unsupportedTypes.join(', '):'PASS: all object types supported.']},{heading:'Commands',lines:['`PREFLIGHTRECIPE` validates without drawing.','`REPAIRRECIPE` downloads a normalized copy with stable IDs and repaired geometry.','`IMPORTRECIPE APPEND` adds a new scene.','`IMPORTRECIPE REPLACE` replaces imported scene objects.','`IMPORTRECIPE UPDATE` updates matching stable IDs.','`RECIPEERRORS` shows warnings and errors only.']}])}
function recipeIssuesPanel(){const p=S.lastRecipePreflight,r=S.lastRecipeImport;C.showHelpPanel('Poster Recipe Issues',[{heading:'Preflight Warnings',lines:p.warnings?.length?p.warnings:['None']},{heading:'Preflight Errors',lines:p.errors?.length?p.errors:['None']},{heading:'Import Warnings',lines:r.warnings?.length?r.warnings:['None']},{heading:'Import Errors',lines:r.errors?.length?r.errors:['None']}])}


function exportPNG(){
  try{
    const url=canvas.toDataURL('image/png');
    const a=document.createElement('a');a.href=url;a.download='iCAD_view_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.png';document.body.appendChild(a);a.click();a.remove();
    log('EXPORTPNG: current canvas view downloaded');
  }catch(err){log('EXPORTPNG: '+err.message)}
}
function svgEsc(v){return String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[m]))}
function drawingBBox(){
  const visible=S.objects.filter(o=>R.isObjectVisible(o)&&o.type!=='xline');
  if(!visible.length)return {minx:-100,miny:-100,maxx:100,maxy:100};
  return visible.map(R.bbox).reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)}));
}
function xlineClipToBox(o,b){const dx=o.b.x-o.a.x,dy=o.b.y-o.a.y,L=Math.hypot(dx,dy);if(!(L>geometryTolerance))return[o.a,o.b];const out=[],push=(x,y)=>{if(Number.isFinite(x)&&Number.isFinite(y)&&x>=b.minx-1e-9&&x<=b.maxx+1e-9&&y>=b.miny-1e-9&&y<=b.maxy+1e-9&&!out.some(p=>Math.hypot(p.x-x,p.y-y)<1e-7))out.push({x,y})};if(Math.abs(dx)>1e-12){for(const x of [b.minx,b.maxx]){const t=(x-o.a.x)/dx;push(x,o.a.y+t*dy)}}if(Math.abs(dy)>1e-12){for(const y of [b.miny,b.maxy]){const t=(y-o.a.y)/dy;push(o.a.x+t*dx,y)}}if(out.length>=2){let best=[out[0],out[1]],bd=-1;for(let i=0;i<out.length;i++)for(let j=i+1;j<out.length;j++){const d=dist(out[i],out[j]);if(d>bd){bd=d;best=[out[i],out[j]]}}return best}const m=Math.max(200,b.maxx-b.minx,b.maxy-b.miny)*2,u={x:dx/L,y:dy/L};return[{x:o.a.x-u.x*m,y:o.a.y-u.y*m},{x:o.a.x+u.x*m,y:o.a.y+u.y*m}]}
function svgObj(o){
  R.applyDefaults(o); const col=objectColor(o), lw=R.resolveLineweight(o), dash=lineTypeDash(R.resolveLineType(o),1).join(' '), common=`stroke="${svgEsc(col)}" stroke-width="${lw}" fill="none" vector-effect="non-scaling-stroke"${dash?` stroke-dasharray="${dash}"`:''}`;
  if(o.type==='line')return `<line x1="${o.a.x}" y1="${o.a.y}" x2="${o.b.x}" y2="${o.b.y}" ${common}/>`;
  if(o.type==='xline'){const [a,b]=xlineClipToBox(o,drawingBBox());return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" ${common} stroke-dasharray="6 4"/>`}
  if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){
    const pts=(o.pts||[]).map(p=>`${p.x},${p.y}`).join(' ');return `<polyline points="${pts}" ${common}/>`;
  }
  if(o.type==='rect'){const x=Math.min(o.a.x,o.b.x),y=Math.min(o.a.y,o.b.y),w=Math.abs(o.b.x-o.a.x),h=Math.abs(o.b.y-o.a.y);return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${common}/>`}
  if(o.type==='circle')return `<circle cx="${o.c.x}" cy="${o.c.y}" r="${o.r}" ${common}/>`;
  if(o.type==='ellipse')return `<ellipse cx="${o.c.x}" cy="${o.c.y}" rx="${Math.abs(o.rx)}" ry="${Math.abs(o.ry)}" ${common}/>`;
  if(o.type==='arc'){const ad=arcData(o);if(ad){const large=Math.abs(ad.ba-ad.aa)>Math.PI?1:0,sweep=ad.ccw?1:0;return `<path d="M ${o.a.x} ${o.a.y} A ${ad.r} ${ad.r} 0 ${large} ${sweep} ${o.b.x} ${o.b.y}" ${common}/>`}return `<polyline points="${o.a.x},${o.a.y} ${o.m.x},${o.m.y} ${o.b.x},${o.b.y}" ${common}/>`}
  if(o.type==='point')return `<g ${common}><line x1="${o.p.x-3}" y1="${o.p.y}" x2="${o.p.x+3}" y2="${o.p.y}"/><line x1="${o.p.x}" y1="${o.p.y-3}" x2="${o.p.x}" y2="${o.p.y+3}"/></g>`;
  if(o.type==='text'||o.type==='mtext'){const anchor=(o.align==='center'?'middle':o.align==='right'?'end':'start');return `<text x="${o.p.x}" y="${o.p.y}" fill="${svgEsc(col)}" font-size="${o.size||22}" font-family="${svgEsc(o.font||S.state.textFont||'Arial')}, sans-serif" text-anchor="${anchor}">${svgEsc(o.text||'TEXT')}</text>`}
  if(o.type==='dimension'){const b=R.dimensionBBox(o);return `<g ${common}><rect x="${b.minx}" y="${b.miny}" width="${b.maxx-b.minx}" height="${b.maxy-b.miny}" stroke-dasharray="3 3"/><text x="${(b.minx+b.maxx)/2}" y="${b.miny-3}" fill="${svgEsc(col)}" font-size="${o.size||S.state.textSize||22}" text-anchor="middle">${svgEsc(o.text||o.dim||'DIM')}</text></g>`}
  if(o.type==='block'){const body=R.blockWorldObjects(o).map(svgObj).join('\n');return `<g data-icad-block="${svgEsc(o.name||'BLOCK')}">${body}</g>`}
  if(o.type==='leader')return `<g ${common}><polyline points="${o.a.x},${o.a.y} ${o.b.x},${o.b.y} ${o.b.x+(o.size||22)*2},${o.b.y}"/><text x="${o.b.x+(o.size||22)*2.2}" y="${o.b.y}" fill="${svgEsc(col)}" font-size="${o.size||22}">${svgEsc(o.text||'NOTE')}</text></g>`;
  if(o.type==='centermark')return `<g ${common}><line x1="${o.c.x-(o.r||20)*.25}" y1="${o.c.y}" x2="${o.c.x+(o.r||20)*.25}" y2="${o.c.y}"/><line x1="${o.c.x}" y1="${o.c.y-(o.r||20)*.25}" x2="${o.c.x}" y2="${o.c.y+(o.r||20)*.25}"/></g>`
  if(o.type==='image'&&o.src){const x=Math.min(o.a.x,o.b.x),y=Math.min(o.a.y,o.b.y),w=Math.abs(o.b.x-o.a.x),h=Math.abs(o.b.y-o.a.y);return `<image x="${x}" y="${y}" width="${w}" height="${h}" opacity="${Number.isFinite(o.opacity)?o.opacity:S.bitmapDefaultOpacity}" href="${svgEsc(o.src)}"/>`}
  return `<!-- unsupported ${svgEsc(o.type)} -->`;
}
function exportSVG(){
  const b=drawingBBox(), pad=20, minx=b.minx-pad, miny=b.miny-pad, w=Math.max(1,b.maxx-b.minx+pad*2), h=Math.max(1,b.maxy-b.miny+pad*2);
  const body=S.objects.filter(R.isObjectVisible).map(svgObj).join('\n  ');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${minx} ${miny} ${w} ${h}">\n  <rect x="${minx}" y="${miny}" width="${w}" height="${h}" fill="black"/>\n  ${body}\n</svg>\n`;
  downloadText('iCAD_export_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.svg',svg,'image/svg+xml');
  log('EXPORTSVG: vector draft downloaded');
}


function dxfPair(code,value){return String(code)+'\n'+String(value)+'\n'}
function dxfHeader(){return '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n'}
function dxfFooter(){return '0\nENDSEC\n0\nEOF\n'}
function dxfLayer(o){return (o&&o.type==='image')?'REF':(o&&o.layer?o.layer:ensureObjectLayer(o))}
function dxfLineEnt(a,b,o){return '0\nLINE\n8\n'+R.dxfLayer(o)+'\n10\n'+a.x+'\n20\n'+a.y+'\n30\n0\n11\n'+b.x+'\n21\n'+b.y+'\n31\n0\n'}
function dxfCircleEnt(c,r,o){return '0\nCIRCLE\n8\n'+R.dxfLayer(o)+'\n10\n'+c.x+'\n20\n'+c.y+'\n30\n0\n40\n'+r+'\n'}
function dxfPointEnt(p,o){return '0\nPOINT\n8\n'+R.dxfLayer(o)+'\n10\n'+p.x+'\n20\n'+p.y+'\n30\n0\n'}
function dxfTextEnt(o){return '0\nTEXT\n8\n'+R.dxfLayer(o)+'\n10\n'+o.p.x+'\n20\n'+o.p.y+'\n30\n0\n40\n'+(o.size||22)+'\n1\n'+String(o.text||'TEXT').replace(/\r?\n/g,' ')+'\n'}
function dxfPolylineEnt(pts,o){let out='0\nPOLYLINE\n8\n'+R.dxfLayer(o)+'\n66\n1\n70\n0\n';for(const p of pts||[])out+='0\nVERTEX\n8\n'+R.dxfLayer(o)+'\n10\n'+p.x+'\n20\n'+p.y+'\n30\n0\n';return out+'0\nSEQEND\n'}
function dxfObj(o){
  if(!o)return '';
  if(o.type==='line'||o.type==='xline')return dxfLineEnt(o.a,o.b,o);
  if(o.type==='rect'){let pts=[o.a,{x:o.b.x,y:o.a.y},o.b,{x:o.a.x,y:o.b.y},o.a];return dxfPolylineEnt(pts,o)}
  if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region')return dxfPolylineEnt(o.pts||[],o);
  if(o.type==='circle')return dxfCircleEnt(o.c,o.r,o);
  if(o.type==='ellipse')return dxfPolylineEnt(ellipseApproxPoints(o,64),o);
  if(o.type==='arc'){let ad=arcData(o);return ad?dxfPolylineEnt(arcApproxPoints(o,32),o):dxfPolylineEnt([o.a,o.m,o.b],o)}
  if(o.type==='point')return dxfPointEnt(o.p,o);
  if(o.type==='text'||o.type==='mtext')return dxfTextEnt(o);
  if(o.type==='block')return R.blockWorldObjects(o).map(dxfObj).join('');
  if(o.type==='image'){let b=R.bbox(o);let pts=[{x:b.minx,y:b.miny},{x:b.maxx,y:b.miny},{x:b.maxx,y:b.maxy},{x:b.minx,y:b.maxy},{x:b.minx,y:b.miny}];return dxfPolylineEnt(pts,{...o,locked:true})}
  if(o.type==='block'){let b=R.bbox(o);let pts=[{x:b.minx,y:b.miny},{x:b.maxx,y:b.miny},{x:b.maxx,y:b.maxy},{x:b.minx,y:b.maxy},{x:b.minx,y:b.miny}];return dxfPolylineEnt(pts,o)}
  if(o.type==='dimension'||o.type==='leader'||o.type==='centermark'){let b=R.bbox(o);let pts=[{x:b.minx,y:b.miny},{x:b.maxx,y:b.miny},{x:b.maxx,y:b.maxy},{x:b.minx,y:b.maxy},{x:b.minx,y:b.miny}];return dxfPolylineEnt(pts,o)}
  return '';
}
function ellipseApproxPoints(o,n=64){let pts=[];for(let i=0;i<=n;i++){let a=i*Math.PI*2/n;pts.push({x:o.c.x+Math.cos(a)*(o.rx||0),y:o.c.y+Math.sin(a)*(o.ry||0)})}return pts}
function arcApproxPoints(o,n=32){let ad=arcData(o);if(!ad)return [o.a,o.m,o.b];let start=ad.aa,end=ad.ba;if(ad.ccw&&end<start)end+=Math.PI*2;if(!ad.ccw&&end>start)end-=Math.PI*2;let pts=[];for(let i=0;i<=n;i++){let a=start+(end-start)*i/n;pts.push({x:ad.c.x+Math.cos(a)*ad.r,y:ad.c.y+Math.sin(a)*ad.r})}return pts}
function exportDXF(){
  try{
    const body=S.objects.filter(R.isObjectVisible).map(dxfObj).join('');
    downloadText('iCAD_export_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.dxf',dxfHeader()+body+dxfFooter(),'application/dxf');
    log('EXPORTDXF: DXF R12-style draft downloaded');
  }catch(err){log('EXPORTDXF: '+err.message)}
}
function autosavePayload(){
  const data=R.drawingPayload();
  data.version='V0.98';data.autosavedAt=new Date().toISOString();
  data.objects=(data.objects||[]).map(o=>{if(o&&o.type==='image'&&o.src&&String(o.src).length>500000){return {...o,src:'',srcOmitted:true,needsRelink:true}}return o});
  return data;
}
function autosaveDraft(reason='timer'){
  if(!S.autosaveEnabled)return;
  try{
    const txt=JSON.stringify(autosavePayload());
    const sig=String(S.objects.length)+'|'+txt.length+'|'+(S.objects[S.objects.length-1]?.type||'');
    if(sig===S.lastAutosaveHash&&reason==='timer')return;
    icadStorage.setItem(autosaveKey,txt);
    S.lastAutosaveHash=sig;
    if(reason!=='timer')log('AUTOSAVE: backup saved');
  }catch(err){console.warn('iCAD autosave failed',err);if(reason!=='timer')log('AUTOSAVE: storage failed, image data may be too large')}
}
function handleAutosaveCommand(arg){
  const a=String(arg||'STATUS').toUpperCase();
  if(['ON','1','TRUE'].includes(a)){S.autosaveEnabled=true;icadStorage.setItem(storageKeys.autosaveEnabled,'true');startAutosaveTimer();autosaveDraft('manual');log('AUTOSAVE ON');return}
  if(['OFF','0','FALSE'].includes(a)){S.autosaveEnabled=false;icadStorage.setItem(storageKeys.autosaveEnabled,'false');if(S.autosaveTimer)clearInterval(S.autosaveTimer);log('AUTOSAVE OFF');return}
  if(['NOW','SAVE'].includes(a)){autosaveDraft('manual');return}
  const raw=icadStorage.getItem(autosaveKey)||icadStorage.getItem(storageKeys.legacyAutosave);log(`AUTOSAVE ${S.autosaveEnabled?'ON':'OFF'}${raw?': backup exists':': no backup'}`);
}
function recoverAutosaveDraft(force=false){
  const raw=icadStorage.getItem(autosaveKey)||icadStorage.getItem(storageKeys.legacyAutosave);if(!raw){log('RECOVER: no autosave backup');return false}
  if(!force){if(typeof G.showAutosaveRecoveryNotice==='function')G.showAutosaveRecoveryNotice();else log('RECOVER: autosave backup available');return false}
  R.loadDraftJSONText(raw);log('RECOVER: autosave backup loaded');return true;
}
function clearAutosaveDraft(){icadStorage.removeItem(autosaveKey);icadStorage.removeItem(storageKeys.legacyAutosave);S.lastAutosaveHash='';log('CLEARAUTOSAVE: backup removed')}
function startAutosaveTimer(){if(S.autosaveTimer)clearInterval(S.autosaveTimer);if(S.autosaveEnabled)S.autosaveTimer=setInterval(()=>autosaveDraft('timer'),15000)}
function checkAutosaveOnStartup(){
  const raw=icadStorageGet(autosaveKey,icadStorageGet(storageKeys.legacyAutosave,''));if(!raw)return;
  try{const data=JSON.parse(raw);if(data&&Array.isArray(data.objects)&&data.objects.length&&!S.objects.length){setTimeout(()=>{const ctl=G.__ICAD_DXF_WORKFILE_V1__;if(ctl&&typeof ctl.startupRecoveryCheck==='function')ctl.startupRecoveryCheck(raw);else recoverAutosaveDraft(false)},600)}}catch(e){window.__iCAD_ERROR_CHANNEL_V1__?.report('004-07-file-recipe:289 自動備份復原檢查失敗',e,{notify:true})}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)autosaveDraft('hidden')});
window.addEventListener('beforeunload',()=>autosaveDraft('unload'));


function ensureObjectLayer(o){
  if(!o)return '0';
  if(!o.layer)o.layer=(o.type==='image')?'REF':(S.layers.current||'0');
  if(!S.layers.items[o.layer])S.layers.items[o.layer]={name:o.layer,color:o.color||S.state.color||'#ffffff',visible:true,locked:false};
  return o.layer;
}
function isObjectVisible(o){const l=layerRecord(ensureObjectLayer(o));return l.visible!==false}
function isObjectLocked(o){const l=layerRecord(ensureObjectLayer(o));return !!(o&&o.locked)||!!(l&&l.locked)}
function layerInfo(){
  const counts={};S.objects.forEach(o=>{const l=ensureObjectLayer(o);counts[l]=(counts[l]||0)+1});
  const parts=Object.keys(S.layers.items).map(k=>{const l=S.layers.items[k],n=counts[k]||0;return `${k}${l.visible===false?' off':''}${l.locked?' locked':''} ${l.color||'#fff'}:${n}`});
  log(`LAYER current ${S.layers.current} | ${parts.join(' | ')}`);
}
function handleLayerCommand(args,rest){
  const name=(args[0]||'').toUpperCase();
  const second=(args[1]||'').toUpperCase();
  const third=args[2];
  if(!name||['INFO','LIST','?'].includes(name)){layerInfo();return}
  if(['NEW','MAKE'].includes(name)){
    const target=(second||prompt('New layer name','LAYER1')||'').toUpperCase();
    if(!target){log('LAYER NEW: enter name');return}
    if(!S.layers.items[target])S.layers.items[target]={name:target,color:resolveColor(S.state.color),visible:true,locked:false};
    S.layers.current=target;log('LAYER NEW/current: '+target);return;
  }
  if(['COLOR','COLOUR'].includes(name)){
    const target=(second||S.layers.current||'0').toUpperCase(), c=normalizeColor(third||args[1]);
    if(!S.layers.items[target])S.layers.items[target]={name:target,color:'#ffffff',visible:true,locked:false};
    if(!c||c==='BYLAYER'){log('LAYER COLOR: use LAYER COLOR layerName RED / #336699');return}
    S.layers.items[target].color=c;R.draw();R.updateTopbarProps();log(`LAYER ${target} color ${c}`);return;
  }
  if(['ON','OFF','LOCK','UNLOCK'].includes(name)){
    const target=(second||S.layers.current||'0').toUpperCase();
    if(!S.layers.items[target])S.layers.items[target]={name:target,color:resolveColor(S.state.color),visible:true,locked:false};
    if(name==='ON')S.layers.items[target].visible=true;
    if(name==='OFF')S.layers.items[target].visible=false;
    if(name==='LOCK')S.layers.items[target].locked=true;
    if(name==='UNLOCK')S.layers.items[target].locked=false;
    R.draw();log(`LAYER ${target} ${name}`);return
  }
  if(!S.layers.items[name])S.layers.items[name]={name,color:resolveColor(S.state.color),visible:true,locked:false};
  S.layers.current=name;R.updateTopbarProps();log('LAYER current: '+name);
}
function paperDims(){let w=S.paper.w,h=S.paper.h;if(S.paper.orientation==='LANDSCAPE'&&h>w)[w,h]=[h,w];if(S.paper.orientation==='PORTRAIT'&&w>h)[w,h]=[h,w];return {w,h}}
function clonePaperState(){return JSON.parse(JSON.stringify(S.paper))}
function syncActiveLayoutPaper(){const lay=R.getActiveLayout();lay.paper=clonePaperState();return lay.paper}
function applyActiveLayoutPaper(){const lay=R.getActiveLayout();if(lay.paper)S.paper={...S.paper,...JSON.parse(JSON.stringify(lay.paper))};else lay.paper=clonePaperState();return S.paper}
function layoutNames(){return Object.keys(S.layouts.items||{})}
function sanitizeLayoutName(name){let s=String(name||'').trim().replace(/[^\w\-一-龥]/g,'_');return s||('Layout'+(R.layoutNames().length+1))}
function getActiveLayout(){
  if(!S.layouts.items)S.layouts.items={};
  if(!S.layouts.current)S.layouts.current='A4';
  if(!S.layouts.items[S.layouts.current])S.layouts.items[S.layouts.current]={name:S.layouts.current,paper:clonePaperState(),viewports:[],layoutObjects:[],titleFields:{...S.titleBlockDefaults}};
  const lay=S.layouts.items[S.layouts.current];
  if(!Array.isArray(lay.viewports))lay.viewports=[];
  if(!Array.isArray(lay.layoutObjects))lay.layoutObjects=[];
  if(!lay.titleFields)lay.titleFields={...S.titleBlockDefaults};
  lay.titleFields={...S.titleBlockDefaults,...lay.titleFields};
  if(!lay.name)lay.name=S.layouts.current;
  return lay;
}
function defaultViewport(){
  const d=paperDims();
  const w=Math.max(80,Math.round(d.w*0.72));
  const h=Math.max(110,Math.round(d.h*0.66));
  const x=Math.round((d.w-w)/2);
  const y=Math.round((d.h-h)/2);
  return {type:'viewport',name:'Viewport 1',x,y,w,h,view:{x:w/2,y:h/2,s:1},locked:false,auto:true};
}
function ensureDefaultViewport(){
  const lay=R.getActiveLayout();
  if(!Array.isArray(lay.viewports))lay.viewports=[];
  if(!lay.viewports.length)lay.viewports.push(defaultViewport());
  S.activeViewportIndex=Math.max(0,Math.min(S.activeViewportIndex,lay.viewports.length-1));
  return lay.viewports[S.activeViewportIndex];
}
function resetDefaultViewport(){
  const lay=R.getActiveLayout(); lay.viewports=[defaultViewport()]; S.activeViewportIndex=0; updateSpaceTabs(); R.draw(); log('VPORT: default viewport reset');
}
function currentViewport(){return ensureDefaultViewport()}
function layoutScr(p){return{x:p.x*S.layoutView.s+S.layoutView.x,y:p.y*S.layoutView.s+S.layoutView.y}}
function layoutWrd(x,y){return{x:(x-S.layoutView.x)/S.layoutView.s,y:(y-S.layoutView.y)/S.layoutView.s}}
function viewportModelScr(p,vp=currentViewport()){const lp={x:vp.x+p.x*vp.view.s+vp.view.x,y:vp.y+p.y*vp.view.s+vp.view.y};return layoutScr(lp)}
function viewportModelWrd(x,y,vp=currentViewport()){const lp=layoutWrd(x,y);return{x:(lp.x-vp.x-vp.view.x)/vp.view.s,y:(lp.y-vp.y-vp.view.y)/vp.view.s}}
function viewportScreenRect(vp=currentViewport()){const a=layoutScr({x:vp.x,y:vp.y}),b=layoutScr({x:vp.x+vp.w,y:vp.y+vp.h});return{x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(b.x-a.x),h:Math.abs(b.y-a.y)}}
function pointInViewport(p,vp){return p.x>=vp.x&&p.x<=vp.x+vp.w&&p.y>=vp.y&&p.y<=vp.y+vp.h}
function viewportAtPoint(p){const lay=R.getActiveLayout();ensureDefaultViewport();for(let i=lay.viewports.length-1;i>=0;i--)if(R.pointInViewport(p,lay.viewports[i]))return i;return -1}
function updateSpaceTabs(){
  const tm=$('#TAB_MODEL'),tl=$('#TAB_LAYOUT');
  if(tm)tm.classList.toggle('active',S.currentSpace==='MODEL'&&!S.viewportEdit);
  if(tl){tl.textContent=(S.layouts.current||'Layout');tl.classList.toggle('active',S.currentSpace==='LAYOUT');}
  const modelSpace=S.currentSpace==='MODEL';
  const paperSpace=S.currentSpace==='LAYOUT'&&!S.viewportEdit;
  const viewportSpace=S.currentSpace==='LAYOUT'&&S.viewportEdit;
  wrap.classList.toggle('icad-model-space',modelSpace);
  wrap.classList.toggle('icad-paper-space',paperSpace);
  wrap.classList.toggle('icad-viewport-edit',viewportSpace);
  const label=S.viewportEdit?'MSPACE':S.currentSpace;
  note.dataset.space=label;
  window.__iCAD_LAYOUT_PAPER_SPACE_V01__?.renderTabs?.();
}
function cancelInquiryForSpaceTransition(reason='Space transition'){
  const C=window.__iCAD_COMMAND_INTERACTION_V05__,I=window.__iCAD_INQUIRY_MEASURE_V01__,st=C?.state,cmd=String(st?.session?.command||'').toUpperCase(),stage=String(st?.session?.stage||'').toUpperCase(),attributeWorkflow=cmd==='ATTDEF'||cmd==='EATTEDIT'||cmd==='ATTSYNC'||cmd==='BATTMAN'||cmd==='BURST'||(cmd==='INSERT'&&stage.startsWith('INSERT_ATTR'));
  if(st?.active&&(I?.isCommand?.(cmd)||attributeWorkflow))C.cancel(reason);
}
function switchToModelSpace(){cancelInquiryForSpaceTransition('MODEL switch');S.selectedViewportIndex=-1;S.currentSpace='MODEL';S.viewportEdit=false;S.view=S.modelView;S.selected.clear();R.resetTransient();updateSpaceTabs();R.draw();log('MODEL: full model space, paper guides hidden')}
function switchToLayoutSpace(doFit=false){cancelInquiryForSpaceTransition('LAYOUT switch');S.currentSpace='LAYOUT';S.viewportEdit=false;S.view=S.layoutView;S.selected.clear();R.resetTransient();ensureDefaultViewport();updateSpaceTabs();if(doFit)C.zoomPaper();else{R.draw();log('LAYOUT: paper space / viewport ready')}}
function enterViewportEdit(idx=S.activeViewportIndex){cancelInquiryForSpaceTransition('MSPACE switch');S.selectedViewportIndex=-1;S.currentSpace='LAYOUT';ensureDefaultViewport();S.activeViewportIndex=Math.max(0,Math.min(idx,R.getActiveLayout().viewports.length-1));S.viewportEdit=true;S.view=currentViewport().view;S.selected.clear();R.resetTransient();updateSpaceTabs();R.draw();log('MSPACE: editing model through viewport. Esc / PSPACE returns to layout')}
function exitViewportEdit(){if(!S.viewportEdit)return false;cancelInquiryForSpaceTransition('PSPACE switch');S.selectedViewportIndex=-1;S.viewportEdit=false;S.view=S.layoutView;S.selected.clear();R.resetTransient();updateSpaceTabs();if(typeof u1RefreshTop==='function')u1RefreshTop(true);R.draw();log('PSPACE: returned to layout / selection cleared');return true}
function fitActiveViewportToModel(){
  ensureDefaultViewport(); const vp=currentViewport();
  const visible=S.objects.filter(R.isObjectVisible);
  if(!visible.length){vp.view={x:vp.w/2,y:vp.h/2,s:1}; if(S.viewportEdit)S.view=vp.view; R.draw(); log('VPORTFIT: empty model centered'); return;}
  const b=visible.map(R.bbox).reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)}));
  const bw=Math.max(1,b.maxx-b.minx),bh=Math.max(1,b.maxy-b.miny),pad=Math.max(4,Math.min(vp.w,vp.h)*.05);
  vp.view.s=Math.max(.001,Math.min(200,Math.min((vp.w-pad*2)/bw,(vp.h-pad*2)/bh)));
  vp.view.x=vp.w/2-((b.minx+b.maxx)/2)*vp.view.s;
  vp.view.y=vp.h/2-((b.miny+b.maxy)/2)*vp.view.s;
  if(S.viewportEdit)S.view=vp.view; R.draw(); log('VPORTFIT: model fitted inside viewport');
}

const ICAD_TABLE_V01={version:'iCAD TABLE Core v0.1',defaultCols:3,defaultRows:3};
function icadTableGridLines(o){if(!o||o.type!=='table'||!o.a||!o.b)return[];const cols=Math.max(1,Math.floor(Number(o.cols)||3)),rows=Math.max(1,Math.floor(Number(o.rows)||3)),minx=Math.min(o.a.x,o.b.x),maxx=Math.max(o.a.x,o.b.x),miny=Math.min(o.a.y,o.b.y),maxy=Math.max(o.a.y,o.b.y),out=[];for(let i=0;i<=cols;i++){const x=minx+(maxx-minx)*i/cols;out.push({type:'line',a:{x,y:miny},b:{x,y:maxy},layer:o.layer,color:o.color,lw:o.lw,linetype:o.linetype,tableSourceId:o.entityId||null})}for(let j=0;j<=rows;j++){const y=miny+(maxy-miny)*j/rows;out.push({type:'line',a:{x:minx,y},b:{x:maxx,y},layer:o.layer,color:o.color,lw:o.lw,linetype:o.linetype,tableSourceId:o.entityId||null})}return out}
function icadTableCreate(a,b,opts={}){if(!a||!b||![a.x,a.y,b.x,b.y].every(Number.isFinite)){log('TABLE: invalid point');return false}if(Math.abs(a.x-b.x)<=geometryTolerance||Math.abs(a.y-b.y)<=geometryTolerance){log('TABLE: table window must have non-zero width and height');return false}const lr=layerRecord(S.layers.current);if(lr?.locked||lr?.frozen){log(`TABLE: current layer ${S.layers.current} is ${lr.locked?'locked':'frozen'}`);return false}const arr=activeEditObjects();historyPrepare('TABLE');const o=R.applyDefaults({type:'table',tableVersion:1,tableMode:'WINDOW',a:C.cloneObj(a),b:C.cloneObj(b),cols:3,rows:3,cells:[],layer:S.layers.current,color:S.state.color,lw:S.state.lw,linetype:S.state.linetype,...(opts.paperSpace?{paperSpace:true,layout:S.layouts.current}:{})});arr.push(o);if(typeof G.v300EnsureStableIds==='function')G.v300EnsureStableIds(arr);S.selected.clear();S.selected.add(arr.length-1);S.lastCreatedIndex=arr.length-1;S.hoverIndex=-1;R.historyCommit();R.draw();log(`${opts.paperSpace?'LAYOUT ':''}TABLE placed · ${o.cols}x${o.rows}`);return true}
ICAD_TABLE_V01.gridLines=icadTableGridLines;ICAD_TABLE_V01.create=icadTableCreate;window.__iCAD_TABLE_V01__=ICAD_TABLE_V01;
function layoutPushObject(o){const arr=currentLayoutObjects();arr.push(R.applyDefaults({...o,paperSpace:true,layout:S.layouts.current,layer:o.layer||S.layers.current}));S.selected.clear();S.selected.add(arr.length-1);S.hoverIndex=-1;R.draw();return arr.length-1}
function cloneLayoutObject(o){return C.cloneObj(o)}
function paperDrawingObjectFromTemp(){return S.temp?cloneLayoutObject(S.temp):null}
function isLayoutDrawingMode(m){return ['LINE','XLINE','RECT','CIRCLE','DONUT','ELLIPSE','ELLIPSEARC','POLYGON','POINT','TEXT','MTEXT','TABLE','HATCH','GRADIENT','PLINE','SPLINE','REVISION','SKETCH'].includes(m)||isDimensionMode(m)}
function hitLayoutObject(p,tol=7/(S.layoutView.s||1)){
  const arr=currentLayoutObjects();
  for(let i=arr.length-1;i>=0;i--){const o=arr[i];if(!o||!R.isObjectVisible(o))continue;
    if(o.type==='line'){if(C.pointSegDist(p,o.a,o.b)<tol)return i}if(o.type==='xline'){const dx=o.b.x-o.a.x,dy=o.b.y-o.a.y,L=Math.hypot(dx,dy);if(L>geometryTolerance&&Math.abs((p.x-o.a.x)*dy-(p.y-o.a.y)*dx)/L<tol)return i}
    if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){for(let j=1;j<(o.pts||[]).length;j++){if(C.pointSegDist(p,o.pts[j-1],o.pts[j])<tol)return i}}
    if(o.type==='arc'){if(C.pointSegDist(p,o.a,o.m)<tol||C.pointSegDist(p,o.m,o.b)<tol)return i;let ad=arcData(o);if(ad&&Math.abs(dist(p,ad.c)-ad.r)<tol)return i}
    if(o.type==='rect'||o.type==='table'||o.type==='image'||o.type==='wipeout'||o.type==='block'){let b=R.bbox(o);if(p.x>=b.minx-tol&&p.x<=b.maxx+tol&&p.y>=b.miny-tol&&p.y<=b.maxy+tol)return i}
    if(o.type==='circle'&&Math.abs(dist(p,o.c)-o.r)<tol)return i;
    if(o.type==='ellipse'||o.type==='ellipsearc'){let v=Math.pow((p.x-o.c.x)/(o.rx||1),2)+Math.pow((p.y-o.c.y)/(o.ry||1),2);if(Math.abs(v-1)<tol/Math.max(1,Math.min(Math.abs(o.rx),Math.abs(o.ry))))return i}
    if((o.type==='text'||o.type==='mtext')&&dist(p,o.p)<tol*3)return i;
    if(o.type==='point'&&dist(p,o.p)<tol*1.5)return i;
    if((o.type==='dimension'||o.type==='leader'||o.type==='centermark')&&hitDimension(o,p,tol))return i;
  }
  return -1;
}
function drawLayoutObjects(){const arr=currentLayoutObjects();arr.forEach((o,i)=>R.drawObj(o,!S.viewportEdit&&(S.selected.has(i)||i===S.hoverIndex)));if(!S.viewportEdit&&S.temp)R.drawObj(S.temp,true);if(!S.viewportEdit)C.drawGhost();if(!S.viewportEdit)drawLayoutGrips()}
function drawLayoutGrips(){if(S.viewportEdit)return;const arr=currentLayoutObjects();for(const i of S.selected){const o=arr[i];if(!o||!R.isObjectVisible(o))continue;for(const g of R.layoutObjectGripPoints(o)){let s=layoutScr(g.p),d=document.createElement('div');d.className='grip';d.style.left=s.x+'px';d.style.top=s.y+'px';d.dataset.kind=g.kind||'';wrap.appendChild(d);d.style.display='block'}}}
function layoutObjectGripPoints(o){
  const pts=[];if(!o)return pts;
  const add=(p,kind,key,index)=>{if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))pts.push({p,kind,key,index})};
  if(o.type==='line'){add(o.a,'point','a');add(o.b,'point','b');add({x:(o.a.x+o.b.x)/2,y:(o.a.y+o.b.y)/2},'move')}
  else if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){(o.pts||[]).forEach((p,i)=>add(p,'vertex','pts',i))}
  else if(o.type==='arc'){add(o.a,'point','a');add(o.m,'point','m');add(o.b,'point','b')}
  else if(o.type==='rect'||o.type==='table'||o.type==='image'||o.type==='wipeout'){let b=R.bbox(o);add({x:b.minx,y:b.miny},'rect-tl');add({x:b.maxx,y:b.miny},'rect-tr');add({x:b.maxx,y:b.maxy},'rect-br');add({x:b.minx,y:b.maxy},'rect-bl');add({x:(b.minx+b.maxx)/2,y:(b.miny+b.maxy)/2},'move')}
  else if(o.type==='circle'){add(o.c,'point','c');add({x:o.c.x+o.r,y:o.c.y},'radius');add({x:o.c.x-o.r,y:o.c.y},'radius');add({x:o.c.x,y:o.c.y+o.r},'radius');add({x:o.c.x,y:o.c.y-o.r},'radius')}
  else if(o.type==='donut'){add(o.c,'point','c');add({x:o.c.x+o.r2,y:o.c.y},'radius2');add({x:o.c.x+o.r1,y:o.c.y},'radius1')}
  else if(o.type==='ellipse'||o.type==='ellipsearc'){add(o.c,'point','c');add({x:o.c.x+o.rx,y:o.c.y},'ellipse-rx');add({x:o.c.x-o.rx,y:o.c.y},'ellipse-rx');add({x:o.c.x,y:o.c.y+o.ry},'ellipse-ry');add({x:o.c.x,y:o.c.y-o.ry},'ellipse-ry')}
  else if(o.type==='text'||o.type==='mtext'||o.type==='point'||o.type==='block'){add(o.p,'point','p')}
  else if(o.type==='dimension'){['a','b','p','c','v'].forEach(k=>add(o[k],'point',k))}
  else if(o.type==='leader'){add(o.a,'point','a');add(o.b,'point','b')}
  else if(o.type==='centermark'){add(o.c,'point','c')}
  return pts;
}
function hitLayoutGrip(p){
  if(S.currentSpace!=='LAYOUT'||S.viewportEdit||!S.selected.size)return null;
  const arr=currentLayoutObjects(),tol=8/Math.max(.001,S.layoutView.s);
  for(const i of [...S.selected].reverse()){
    const o=arr[i];if(!o||!R.isObjectVisible(o)||R.isObjectLocked(o))continue;
    for(const g of R.layoutObjectGripPoints(o)){if(dist(p,g.p)<=tol)return {index:i,grip:g}}
  }
  return null;
}
function startLayoutGripDrag(hit,p){S.layoutGripDrag={index:C.hit.index,grip:C.hit.grip,start:C.cloneObj(p),original:C.cloneObj(currentLayoutObjects()[C.hit.index])};log(`GRIP: editing Layout object ${C.hit.index+1} (${C.hit.grip.kind})`)}
function updateLayoutGripDrag(p){
  if(!S.layoutGripDrag)return;const arr=currentLayoutObjects();let o=C.cloneObj(S.layoutGripDrag.original),g=S.layoutGripDrag.grip,dx=p.x-S.layoutGripDrag.start.x,dy=p.y-S.layoutGripDrag.start.y;
  if(g.kind==='move'){R.moveObj(o,dx,dy)}
  else if(g.kind==='point'&&g.key&&o[g.key]){o[g.key]=C.cloneObj(p)}
  else if(g.kind==='vertex'&&o.pts&&Number.isFinite(g.index)){o.pts[g.index]=C.cloneObj(p)}
  else if(String(g.kind).startsWith('rect-')){const b=R.bbox(S.layoutGripDrag.original);let minx=b.minx,miny=b.miny,maxx=b.maxx,maxy=b.maxy;if(g.kind==='rect-tl'){minx=p.x;miny=p.y}else if(g.kind==='rect-tr'){maxx=p.x;miny=p.y}else if(g.kind==='rect-br'){maxx=p.x;maxy=p.y}else if(g.kind==='rect-bl'){minx=p.x;maxy=p.y}o.a={x:minx,y:miny};o.b={x:maxx,y:maxy}}
  else if(g.kind==='radius'){o.r=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='radius1'){o.r1=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='radius2'){o.r2=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='ellipse-rx'){o.rx=p.x-o.c.x}
  else if(g.kind==='ellipse-ry'){o.ry=p.y-o.c.y}
  arr[S.layoutGripDrag.index]=o;
}

const gripInteractionConfig={visualPx:7,acquirePx:11,releasePx:15};
function hitModelGrip(p){
  if(!S.gripSettings.model||!S.selected.size)return null;
  const raw=C.snapMagnetState?.raw||p,arr=S.objects,tol=gripInteractionConfig.acquirePx/Math.max(.001,S.view.s),release=gripInteractionConfig.releasePx/Math.max(.001,S.view.s);let best=null,bd=tol;
  if(S.modelGripHover&&S.selected.has(S.modelGripHover.index)&&dist(raw,S.modelGripHover.grip.p)<=release)return {index:S.modelGripHover.index,grip:C.cloneObj(S.modelGripHover.grip),distance:dist(raw,S.modelGripHover.grip.p),held:true};
  for(const i of [...S.selected].reverse()){
    const o=arr[i];if(!o||!R.isObjectVisible(o)||R.isObjectLocked(o))continue;
    for(const g of v31GripPoints(o)){const d=dist(raw,g.p);if(d<=bd){bd=d;best={index:i,grip:g,distance:d}}}
  }
  return best;
}
function startModelGripDrag(hit,p){S.modelGripDrag={index:C.hit.index,grip:C.hit.grip,start:C.cloneObj(p),original:C.cloneObj(S.objects[C.hit.index])};log(`MGRIP: editing Model object ${C.hit.index+1} (${C.hit.grip.kind})`)}
function updateModelGripDrag(p){
  if(!S.modelGripDrag)return;let o=C.cloneObj(S.modelGripDrag.original),g=S.modelGripDrag.grip,dx=p.x-S.modelGripDrag.start.x,dy=p.y-S.modelGripDrag.start.y;
  if(g.kind==='move'){R.moveObj(o,dx,dy)}
  else if(g.kind==='point'&&g.key&&o[g.key]){o[g.key]=C.cloneObj(p)}
  else if(g.kind==='vertex'&&o.pts&&Number.isFinite(g.index)){o.pts[g.index]=C.cloneObj(p)}
  else if(String(g.kind).startsWith('rect-')){const b=R.bbox(S.modelGripDrag.original);let minx=b.minx,miny=b.miny,maxx=b.maxx,maxy=b.maxy;if(g.kind==='rect-tl'){minx=p.x;miny=p.y}else if(g.kind==='rect-tr'){maxx=p.x;miny=p.y}else if(g.kind==='rect-br'){maxx=p.x;maxy=p.y}else if(g.kind==='rect-bl'){minx=p.x;maxy=p.y}o.a={x:minx,y:miny};o.b={x:maxx,y:maxy}}
  else if(g.kind==='radius'){o.r=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='radius1'){o.r1=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='radius2'){o.r2=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='ellipse-rx'){o.rx=p.x-o.c.x}
  else if(g.kind==='ellipse-ry'){o.ry=p.y-o.c.y}
  S.objects[S.modelGripDrag.index]=o;
}
function modelGripQaStatus(){const modelSel=[...S.selected].filter(i=>S.objects[i]).length;log(`MODELGRIPQA V0.98: model grip editing ${S.gripSettings.model?'ON':'OFF'}, selected ${modelSel}, hot ${S.gripSettings.hot}px; drag blue grips in Model Space or MSPACE`)}

function hitViewportFrame(sx,sy,tol=6){
  if(S.currentSpace!=='LAYOUT'||S.viewportEdit)return -1;const lay=R.getActiveLayout();
  for(let i=lay.viewports.length-1;i>=0;i--){const r=viewportScreenRect(lay.viewports[i]);
    const inside=sx>=r.x-tol&&sx<=r.x+r.w+tol&&sy>=r.y-tol&&sy<=r.y+r.h+tol;
    const near=inside&&(Math.abs(sx-r.x)<=tol||Math.abs(sx-(r.x+r.w))<=tol||Math.abs(sy-r.y)<=tol||Math.abs(sy-(r.y+r.h))<=tol);
    if(near)return i;
  }return -1;
}
function viewportGripPoints(index=S.selectedViewportIndex){
  const lay=R.getActiveLayout(),vp=lay.viewports[index];if(!vp)return [];
  const r=viewportScreenRect(vp),mx=r.x+r.w/2,my=r.y+r.h/2;
  return [
   ['tl',r.x,r.y],['top',mx,r.y],['tr',r.x+r.w,r.y],['right',r.x+r.w,my],
   ['br',r.x+r.w,r.y+r.h],['bottom',mx,r.y+r.h],['bl',r.x,r.y+r.h],['left',r.x,my],
   ['move',mx,my]
  ].map(([kind,x,y])=>({kind,x,y}));
}
function drawViewportSelectionGrips(){
  if(S.currentSpace!=='LAYOUT'||S.viewportEdit||S.selectedViewportIndex<0)return;
  const lay=R.getActiveLayout();if(!lay.viewports[S.selectedViewportIndex])return;
  viewportGripPoints().forEach(g=>{const d=document.createElement('div');d.className='grip viewport-frame-grip'+(g.kind==='move'?' viewport-move-grip':'');d.style.left=g.x+'px';d.style.top=g.y+'px';d.dataset.kind=g.kind;wrap.appendChild(d);d.style.display='block'});
}
function hitViewportGrip(sx,sy){
  if(S.currentSpace!=='LAYOUT'||S.viewportEdit||S.selectedViewportIndex<0)return null;const tol=8;
  for(const g of viewportGripPoints(S.selectedViewportIndex))if(Math.hypot(sx-g.x,sy-g.y)<=tol)return {index:S.selectedViewportIndex,kind:g.kind};
  return null;
}
function startViewportGripDrag(hit){
  const lay=R.getActiveLayout();S.activeViewportIndex=C.hit.index;S.selectedViewportIndex=C.hit.index;
  const lp=layoutWrd(mouse.x,mouse.y);
  S.viewportGripDrag={index:C.hit.index,kind:C.hit.kind,start:C.cloneObj(lp),original:C.cloneObj(lay.viewports[C.hit.index])};
  S.viewportGripHot=true;R.draw();log(`VPGRIP: ${C.hit.kind} grip active — move pointer, click to accept, Esc to cancel`)
}
function commitViewportGripEdit(){
  if(!S.viewportGripDrag)return false;
  S.viewportGripDrag=null;S.viewportGripHot=false;R.historyCommit?.();R.draw();log('VPGRIP: viewport frame edit accepted');return true
}
function cancelViewportGripEdit(){
  if(!S.viewportGripDrag)return false;
  const lay=R.getActiveLayout(),d=S.viewportGripDrag;
  if(lay.viewports[d.index])Object.assign(lay.viewports[d.index],C.cloneObj(d.original));
  S.viewportGripDrag=null;S.viewportGripHot=false;historyRollback?.();R.draw();log('VPGRIP: viewport frame edit cancelled');return true
}
function updateViewportGripDrag(){
  if(!S.viewportGripDrag)return;const lay=R.getActiveLayout(),vp=lay.viewports[S.viewportGripDrag.index];if(!vp)return;const p=layoutWrd(mouse.x,mouse.y),o=S.viewportGripDrag.original,dx=p.x-S.viewportGripDrag.start.x,dy=p.y-S.viewportGripDrag.start.y,min=8;let x=o.x,y=o.y,w=o.w,h=o.h,k=S.viewportGripDrag.kind;
  if(k==='move'){x=o.x+dx;y=o.y+dy}
  else{
   if(k==='left'||k==='tl'||k==='bl'){x=o.x+dx;w=o.w-dx} if(k==='right'||k==='tr'||k==='br'){w=o.w+dx}
   if(k==='top'||k==='tl'||k==='tr'){y=o.y+dy;h=o.h-dy} if(k==='bottom'||k==='bl'||k==='br'){h=o.h+dy}
   if(w<min){if(k==='left'||k==='tl'||k==='bl')x=o.x+o.w-min;w=min}
   if(h<min){if(k==='top'||k==='tl'||k==='tr')y=o.y+o.h-min;h=min}
  }
  vp.x=x;vp.y=y;vp.w=w;vp.h=h;
}
function layoutDimensionAtPoint(p){const arr=currentLayoutObjects();
  if(S.mode==='CENTERMARK'){const i=hitLayoutObject(p),o=arr[i];if(i<0||!o||!['circle','arc'].includes(o.type)){log('CENTERMARK: select layout circle / arc');return}const ad=o.type==='arc'?arcData(o):null,c=o.type==='circle'?o.c:ad?.c,r=o.type==='circle'?o.r:ad?.r;if(!c){log('CENTERMARK: invalid arc');return}R.layoutPushObject({type:'centermark',c:C.cloneObj(c),r,color:S.state.color,lw:S.state.lw,linetype:S.state.linetype,layer:S.layers.current});log('CENTERMARK placed in Layout');return}
  if(S.mode==='DIMRADIUS'||S.mode==='DIMDIAMETER'){const i=hitLayoutObject(p),o=arr[i];if(i<0||!o||!['circle','arc'].includes(o.type)){log(`${S.mode}: select layout circle / arc`);return}const ad=o.type==='arc'?arcData(o):null,c=o.type==='circle'?o.c:ad?.c,r=o.type==='circle'?o.r:ad?.r;if(!c){log(`${S.mode}: invalid arc`);return}const pp={x:c.x+r*.92,y:c.y-r*.38};R.layoutPushObject({type:'dimension',dim:S.mode==='DIMDIAMETER'?'diameter':'radius',c:C.cloneObj(c),r,p:pp,color:S.state.color,lw:S.state.lw,linetype:S.state.linetype,size:S.state.textSize||22,layer:S.layers.current});log(`${S.mode} placed in Layout`);return}
  if(!S.dimPoints)S.dimPoints=[];S.dimPoints.push(C.cloneObj(p));
  if(S.mode==='DIMLINEAR'||S.mode==='DIMALIGNED'){if(S.dimPoints.length===1){log(`${S.mode}: specify second extension point`);return}if(S.dimPoints.length===2){log(`${S.mode}: specify dimension line location`);return}const a=S.dimPoints[0],b=S.dimPoints[1],q=S.dimPoints[2],axis=Math.abs(b.x-a.x)>=Math.abs(b.y-a.y)?'H':'V';R.layoutPushObject(R.makeDimObject(S.mode==='DIMLINEAR'?'linear':'aligned',a,b,q,{axis,paperSpace:true,layout:S.layouts.current}));S.dimPoints=null;S.temp=null;log(`${S.mode} placed in Layout`);return}
  if(S.mode==='DIMANGULAR'){if(S.dimPoints.length===1){log('DIMANGULAR: specify first arm point');return}if(S.dimPoints.length===2){log('DIMANGULAR: specify second arm point');return}const v=S.dimPoints[0],a=S.dimPoints[1],b=S.dimPoints[2],p3={x:v.x+(a.x-v.x+b.x-v.x)/2,y:v.y+(a.y-v.y+b.y-v.y)/2};R.layoutPushObject(R.makeDimObject('angle',a,b,p3,{v:C.cloneObj(v),a:C.cloneObj(a),b:C.cloneObj(b),paperSpace:true,layout:S.layouts.current}));S.dimPoints=null;S.temp=null;log('DIMANGULAR placed in Layout');return}
  if(S.mode==='LEADER'){if(S.dimPoints.length===1){log('LEADER: specify landing point');return}const txt=prompt('Leader text','NOTE')||'NOTE';R.layoutPushObject({type:'leader',a:C.cloneObj(S.dimPoints[0]),b:C.cloneObj(S.dimPoints[1]),text:txt,color:S.state.color,lw:S.state.lw,linetype:S.state.linetype,size:S.state.textSize||22,layer:S.layers.current});S.dimPoints=null;S.temp=null;log('LEADER placed in Layout');return}
}
function handleLayoutMouseDown(e,p){
  if(S.viewportEdit)return false;
  const arr=currentLayoutObjects();
  if(S.mode==='SELECT'){
    const li=hitLayoutObject(p);
    if(li>=0){S.selectedViewportIndex=-1;if(!e.shiftKey)S.selected.clear();addSelectionWithGroup(li);R.draw();log(`Layout object selected ${S.selected.size}. Paper Space annotation active`);return true}
    const vi=hitViewportFrame(mouse.x,mouse.y);
    if(vi>=0){S.activeViewportIndex=vi;S.selectedViewportIndex=vi;S.selected.clear();R.draw();log('Viewport frame selected. Drag grips to resize/move; double-click inside or type MSPACE to edit model');return true}
    if(!e.shiftKey){S.selected.clear();S.selectedViewportIndex=-1}R.draw();log('LAYOUT: paper space. Click viewport border to select frame; double-click inside / MSPACE edits model');return false;
  }
  if(S.mode==='ZOOMW')return false;
  if(isDimensionMode(S.mode)){layoutDimensionAtPoint(p);return true}
  if(['LINE','XLINE','RECT','CIRCLE','DONUT','ELLIPSE','ELLIPSEARC','POLYGON'].includes(S.mode)){
    if(!S.basePoint){S.basePoint=p;log('LAYOUT '+S.mode+': specify next point');return true}
    if(S.temp)R.layoutPushObject(S.temp);if(S.mode==='LINE')S.basePoint=S.temp?.b||p;else S.basePoint=null;S.temp=null;log('LAYOUT '+S.mode+' placed');return true
  }
  if(S.mode==='IMAGEATTACH'||S.mode==='IMAGE'){
    if(!S.bitmapPendingData){bitmapFile?.click();log('PAPERIMAGE: choose bitmap / logo');return true}
    if(!S.basePoint){S.basePoint=p;S.temp=null;log('PAPERIMAGE: specify opposite paper-space corner');return true}
    R.layoutPushObject({type:'image',a:C.cloneObj(S.basePoint),b:C.cloneObj(p),src:S.bitmapPendingData,name:S.bitmapPendingName||'paper image',opacity:S.bitmapDefaultOpacity,locked:false,color:S.state.color,lw:1,externalRef:true,fit:S.bitmapFitMode,naturalW:S.bitmapPendingNatural.w||0,naturalH:S.bitmapPendingNatural.h||0,layer:'REF'});
    S.basePoint=null;S.temp=null;log('PAPERIMAGE placed in Layout');return true
  }
  if(S.mode==='POINT'){R.layoutPushObject({type:'point',p,color:S.state.color,lw:S.state.lw,linetype:S.state.linetype});log('POINT placed in Layout');return true}
  if(S.mode==='MTEXT'){
    if(!S.basePoint){S.basePoint=C.cloneObj(p);S.temp=null;log('LAYOUT MTEXT: specify opposite corner [Height/Justify/Line spacing/Rotation/Style/Width]');return true}
    const a=C.cloneObj(S.basePoint),b=C.cloneObj(p),r=G.icadMTextWorldRect(a,b);S.basePoint=null;S.temp=null;if(Math.abs(a.x-b.x)<=geometryTolerance||Math.abs(a.y-b.y)<=geometryTolerance){log('LAYOUT MTEXT: text window must have non-zero width and height');return true}const lr=layerRecord(S.layers.current);if(lr?.locked||lr?.frozen){log(`LAYOUT MTEXT: current layer ${S.layers.current} is ${lr.locked?'locked':'frozen'}`);return true}const w=Math.max(20,r.maxx-r.minx),h=Math.max((S.state.textSize||22)*2,r.maxy-r.miny),rect={minx:r.minx,miny:r.miny,maxx:r.minx+w,maxy:r.miny+h};
    G.icadOpenMTextEditor(rect,{text:'',font:S.state.textFont||'Arial',size:S.state.textSize||22,align:S.state.textAlign||'left',lineSpacing:1.25,color:S.state.color,byLayer:true},fmt=>{historyPrepare('MTEXT');R.layoutPushObject({type:'mtext',p:{x:rect.minx,y:rect.miny+(fmt.size||22)},text:fmt.text,size:fmt.size,font:fmt.font,align:fmt.align,lineSpacing:fmt.lineSpacing,mtextWidth:w,bold:fmt.bold,italic:fmt.italic,underline:fmt.underline,color:fmt.color,lw:S.state.lw||1,linetype:S.state.linetype,layer:S.layers.current});if(typeof G.v300EnsureStableIds==='function')G.v300EnsureStableIds(currentLayoutObjects());R.historyCommit();R.draw();log('MTEXT placed in Layout')},()=>log('MTEXT cancelled'));return true
  }
  if(S.mode==='TEXT'){
    const t=prompt('Text','TEXT');if(t){R.layoutPushObject({type:'text',p,text:t,size:S.state.textSize||22,font:S.state.textFont||'Arial',align:S.state.textAlign||'left',color:S.state.color,lw:S.state.lw||1,linetype:S.state.linetype});log('TEXT placed in Layout')}return true
  }
  if(S.mode==='TABLE'){if(!S.basePoint){S.basePoint=p;log('LAYOUT TABLE: specify opposite corner');return true}else{const a=S.basePoint;S.basePoint=null;icadTableCreate(a,p,{paperSpace:true});return true}}
  if(S.mode==='BOUNDARY'||S.mode==='HATCH'||S.mode==='GRADIENT'){const i=hitLayoutObject(p);if(i>-1){S.selected.clear();S.selected.add(i);if(S.mode==='BOUNDARY'&&window.__iCAD_P1__?.makeBoundary){const n=window.__iCAD_P1__.makeBoundary('SELECTED');if(n>0)log('BOUNDARY created in Layout');else log('BOUNDARY: selected Layout object must form a valid closed boundary')}else if(S.mode==='HATCH'&&window.__iCAD_P1__?.applyHatch){const n=window.__iCAD_P1__.applyHatch();if(n>0)log('HATCH created in Layout');else log('HATCH: selected Layout object must form a valid closed boundary')}else if(S.mode==='GRADIENT'&&window.__iCAD_P1__?.applyGradient){const n=window.__iCAD_P1__.applyGradient();if(n>0)log('GRADIENT created in Layout');else log('GRADIENT: selected Layout object must form a valid closed boundary')}else log(S.mode+': drafting boundary/fill authority unavailable')}else log(S.mode+': select layout closed object');return true}
  if(S.mode==='ERASE'){eraseSelectHit(hitLayoutObject(p));return true}
  if(S.mode==='MOVE'||S.mode==='COPY'||S.mode==='STRETCH'){
    if(!S.selected.size){let i=hitLayoutObject(p);if(i>-1){S.selected.add(i);R.draw();log(S.mode+': specify base point for Layout object')}else log(S.mode+': select Layout object first');return true}
    if(!S.opBase){S.opBase=p;S.ghost=null;log(S.mode+': specify second point');return true}
    let dx=p.x-S.opBase.x,dy=p.y-S.opBase.y;if(S.mode==='MOVE'||S.mode==='STRETCH'){S.selected.forEach(i=>R.moveObj(arr[i],dx,dy));log(S.mode+' Layout done')}else{let added=[];S.selected.forEach(i=>{let o=cloneLayoutObject(arr[i]);R.moveObj(o,dx,dy);arr.push(o);added.push(arr.length-1)});S.selected.clear();added.forEach(i=>S.selected.add(i));log('COPY Layout done')}S.opBase=null;S.ghost=null;R.draw();return true
  }
  if(S.mode==='ROTATE'||S.mode==='SCALE'){
    if(!S.selected.size){let i=hitLayoutObject(p);if(i>-1){S.selected.add(i);R.draw();log(S.mode+': specify base point for Layout object')}else log(S.mode+': select Layout object first');return true}
    if(!S.opBase){S.opBase=p;S.ghost=null;log(S.mode+': specify action point');return true}
    if(S.mode==='ROTATE'){let ang=Math.atan2(p.y-S.opBase.y,p.x-S.opBase.x);S.selected.forEach(i=>{arr[i]=R.rotateObj(arr[i],S.opBase,ang)});log('ROTATE Layout done')}
    else{let f=Math.max(.05,dist(S.opBase,p)/(S.grid*3));S.selected.forEach(i=>{arr[i]=R.scaleObj(arr[i],S.opBase,f)});log('SCALE Layout done '+f.toFixed(2))}
    S.opBase=null;S.ghost=null;R.draw();return true
  }
  if(S.mode==='MATCHPROP'){let i=hitLayoutObject(p);if(i<0){log('MATCHPROP: select Layout source or target');return true}if(S.matchSource===null){S.matchSource=i;S.selected.clear();S.selected.add(i);R.draw();log('MATCHPROP: select Layout target object')}else{R.copyProps(arr[S.matchSource],arr[i]);S.selected.clear();S.selected.add(i);S.matchSource=null;R.draw();log('MATCHPROP Layout done')}return true}
  if(['OFFSET','TRIM','EXTEND','JOIN','BREAK','BREAKPOINT'].includes(S.mode)){log('LAYOUT: this geometry edit remains Model-space only. Use MSPACE for model geometry.');return true}
  return false;
}


export { ICAD_TABLE_V01, POSTER_RECIPE_SCHEMA_VERSION, RECIPE_TYPE_ALIASES, applyActiveLayoutPaper, arcApproxPoints, autoRectFromPline, autosaveDraft, cancelInquiryForSpaceTransition, cancelViewportGripEdit, checkAutosaveOnStartup, cloneLayoutObject, clonePaperState, commitViewportGripEdit, currentViewport, defaultViewport, drawLayoutGrips, drawLayoutObjects, drawViewportSelectionGrips, drawingBBox, dxfCircleEnt, dxfFooter, dxfHeader, dxfLineEnt, dxfObj, dxfPair, dxfPointEnt, dxfPolylineEnt, dxfTextEnt, ellipseApproxPoints, ensureDefaultViewport, ensureObjectLayer, ensureRecipeLayer, fitActiveViewportToModel, flattenRecipeObjects, gripInteractionConfig, hitLayoutGrip, hitLayoutObject, hitModelGrip, hitViewportFrame, hitViewportGrip, icadTableCreate, icadTableGridLines, importPosterRecipeObject, isLayoutDrawingMode, layerInfo, layoutDimensionAtPoint, layoutScr, layoutWrd, normalizePosterRecipeData, normalizeRecipeObject, normalizeRecipePointValue, paperDims, paperDrawingObjectFromTemp, recipeApplyContainerTransform, recipeArcFromCenter, recipeCanvasContext, recipeColor, recipeMergeStyle, recipeNum, recipeObjectToJson, recipePoint, recipePreflightObject, recipeRepairPanel, recipeSize, recipeStableId, recipeStyle, recipeTransformPointRaw, repairRecipeObject, resetDefaultViewport, rotatePt, sameAutoStyle, sanitizeLayoutName, startAutosaveTimer, svgObj, syncActiveLayoutPaper, updateSpaceTabs, updateViewportGripDrag, validatePosterRecipe, viewportAtPoint, viewportGripPoints, viewportModelWrd, viewportScreenRect, xlineClipToBox };
