cadFile?.addEventListener('change',e=>{
  const f=e.target.files&&e.target.files[0]; if(!f)return;
  const reader=new FileReader();reader.onload=ev=>loadDraftJSONText(String(ev.target.result||''));reader.readAsText(f);
});

const POSTER_RECIPE_SCHEMA_VERSION='0.2';
let pendingRecipeImportMode='APPEND';
let pendingRecipeAction='IMPORT';
let lastRecipePreflight={status:'NONE',name:'',schemaVersion:'',objects:0,typeCounts:{},duplicateIds:[],missingIds:[],unsupportedTypes:[],warnings:[],errors:[],timestamp:''};
let lastRecipeData=null;
let lastRecipeImport={status:'NONE',name:'',mode:'APPEND',schemaVersion:'',imported:0,updated:0,replaced:0,skipped:0,warnings:[],errors:[],objectIds:[],timestamp:'',canvas:null};
let lastRecipeRepair={status:'NONE',name:'',fixedIds:0,fixedDuplicates:0,fixedTypes:0,fixedGeometry:0,warnings:[],timestamp:'',data:null};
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
function normalizePosterRecipeData(data,name='poster_recipe.json'){const check=validatePosterRecipe(data),flat=check.objects||[],used=new Set(),stats={fixedIds:0,fixedDuplicates:0,fixedTypes:0,fixedGeometry:0};const objects=flat.map((o,i)=>normalizeRecipeObject(o,i,used,stats));const c=data?.canvas||{};const normalized={schemaVersion:POSTER_RECIPE_SCHEMA_VERSION,metadata:{...(data?.metadata||{}),normalizedBy:'iCAD V1.30',normalizedAt:new Date().toISOString(),sourceFile:name},canvas:{coordinateSpace:String(c.coordinateSpace||c.coordinates||'absolute').toLowerCase(),size:String(c.size||paper.name||'A4').toUpperCase(),width:Math.abs(recipeNum(c.width,paper.w)),height:Math.abs(recipeNum(c.height,paper.h)),orientation:String(c.orientation||paper.orientation||'PORTRAIT').toUpperCase(),background:recipeColor(c.background,paper.bg)},layers:Array.isArray(data?.layers)?data.layers.map(l=>({name:String(l.name||l.id||'RECIPE'),color:recipeColor(l.color,'#ffffff'),visible:l.visible!==false,locked:!!l.locked})):[],objects};return {data:normalized,stats,warnings:check.warnings||[]}}
function repairRecipeObject(data,name='poster_recipe.json'){const r=normalizePosterRecipeData(data,name);lastRecipeData=r.data;lastRecipeRepair={status:'READY',name,fixedIds:r.stats.fixedIds,fixedDuplicates:r.stats.fixedDuplicates,fixedTypes:r.stats.fixedTypes,fixedGeometry:r.stats.fixedGeometry,warnings:r.warnings,timestamp:new Date().toISOString(),data:r.data};downloadJSON(r.data,name.replace(/\.json$/i,'')+'_normalized_v0.2.json');recipeRepairPanel();log('REPAIRRECIPE: normalized '+r.data.objects.length+' object(s)');return true}
function startRecipeRepair(){if(!recipeFile){log('REPAIRRECIPE: file input unavailable');return}pendingRecipeAction='REPAIR';recipeFile.value='';recipeFile.click();log('REPAIRRECIPE: choose Poster Recipe JSON')}
function exportNormalizedLastRecipe(){if(!lastRecipeData){log('NORMALIZERECIPE: no recipe loaded');return}repairRecipeObject(lastRecipeData,'last_recipe.json')}
function recipeRepairPanel(){const r=lastRecipeRepair;showHelpPanel('Poster Recipe Normalize / Repair',[{heading:'Result',lines:[`Status: ${r.status}`,`File: ${r.name||'none'}`,`Generated IDs: ${r.fixedIds}`,`Renamed duplicate IDs: ${r.fixedDuplicates}`,`Mapped type aliases: ${r.fixedTypes}`,`Geometry repairs: ${r.fixedGeometry}`]},{heading:'Warnings',lines:r.warnings?.length?r.warnings:['None']},{heading:'Output',lines:['A normalized Schema v0.2 JSON was downloaded.','The original file is never modified.','Use `IMPORTRECIPE UPDATE` after reviewing stable IDs.']}])}

function recipeNum(v,fallback=0){const n=Number(v);return Number.isFinite(n)?n:fallback}
function recipeColor(v,fallback='BYLAYER'){if(v==null||v==='')return fallback;const s=String(v).trim();if(/^#[0-9a-fA-F]{3,8}$/.test(s)||/^rgba?\(/i.test(s)||s.toUpperCase()==='BYLAYER'||s.toLowerCase()==='none')return s;return fallback}
function recipePoint(p,ctx){if(Array.isArray(p))p={x:p[0],y:p[1]};p=p||{};let x=recipeNum(p.x),y=recipeNum(p.y);if(ctx.normalized){x*=ctx.w;y*=ctx.h}return {x:ctx.ox+x,y:ctx.oy+y}}
function recipeSize(v,total,normalized){const n=recipeNum(v);return normalized?n*total:n}
function rotatePt(p,c,a){const cs=Math.cos(a),sn=Math.sin(a),dx=p.x-c.x,dy=p.y-c.y;return {x:c.x+dx*cs-dy*sn,y:c.y+dx*sn+dy*cs}}
function recipeStyle(src,base={}){const st=src.style||src;return {...base,color:recipeColor(st.stroke??src.stroke??base.color,'BYLAYER'),fill:recipeColor(st.fill??src.fill??base.fill,'none'),lw:Math.max(.01,recipeNum(st.strokeWidth??src.strokeWidth??base.lw,1)),linetype:String(st.linetype??src.linetype??base.linetype??'BYLAYER'),opacity:Math.max(0,Math.min(1,recipeNum(st.opacity??src.opacity??base.opacity,1))),layer:String(src.layer||base.layer||'RECIPE'),groupId:src.groupId||src.group||base.groupId||'',sourceRecipeId:String(src.id||base.sourceRecipeId||'')};}
function ensureRecipeLayer(name,color='#ffffff'){const key=String(name||'RECIPE').trim()||'RECIPE';if(!layers.items[key])layers.items[key]={name:key,color:recipeColor(color,'#ffffff'),visible:true,locked:false};return key}
function recipeArcFromCenter(src,ctx,style){const c=recipePoint(src.center||src.c,ctx),r=recipeSize(src.radius??src.r,Math.min(ctx.w,ctx.h),ctx.normalized);let a0=recipeNum(src.startAngleDeg??src.startAngle??src.start??0),a1=recipeNum(src.endAngleDeg??src.endAngle??src.end??90);const unit=String(src.angleUnit||src.angleUnits||((src.startAngleDeg!=null||src.endAngleDeg!=null)?'deg':'auto')).toLowerCase();if(unit==='deg'||(unit==='auto'&&(Math.abs(a0)>Math.PI*2+0.01||Math.abs(a1)>Math.PI*2+0.01))){a0*=Math.PI/180;a1*=Math.PI/180}const ccw=src.ccw!=null?src.ccw!==false:(src.clockwiseScreen!=null?src.clockwiseScreen!==false:true);let sweep=a1-a0;if(ccw&&sweep<0)sweep+=Math.PI*2;if(!ccw&&sweep>0)sweep-=Math.PI*2;const am=a0+sweep/2;return applyDefaults({...style,type:'arc',a:{x:c.x+r*Math.cos(a0),y:c.y+r*Math.sin(a0)},m:{x:c.x+r*Math.cos(am),y:c.y+r*Math.sin(am)},b:{x:c.x+r*Math.cos(a1),y:c.y+r*Math.sin(a1)}})}
function recipeEntity(src,ctx){const type=String(src.type||src.kind||'').toLowerCase();const style=recipeStyle(src);style.layer=ensureRecipeLayer(style.layer,src.layerColor||src.stroke||'#ffffff');const rot=recipeNum(src.rotation,0)*Math.PI/180;
  if(type==='line'||type==='thick_bar'){let a=recipePoint(src.a||src.start||{x:src.x1,y:src.y1},ctx),b=recipePoint(src.b||src.end||{x:src.x2,y:src.y2},ctx);return applyDefaults({...style,type:'line',a,b,lw:type==='thick_bar'?Math.max(style.lw,recipeSize(src.width??src.thickness??.02,Math.min(ctx.w,ctx.h),ctx.normalized)):style.lw})}
  if(type==='rectangle'||type==='rect'){const x=recipePoint({x:src.x??src.left??0,y:src.y??src.top??0},ctx),w=recipeSize(src.width??src.w,ctx.w,ctx.normalized),h=recipeSize(src.height??src.h,ctx.h,ctx.normalized),c={x:x.x+w/2,y:x.y+h/2};if(rot){const pts=[{x:x.x,y:x.y},{x:x.x+w,y:x.y},{x:x.x+w,y:x.y+h},{x:x.x,y:x.y+h}].map(p=>rotatePt(p,c,rot));return applyDefaults({...style,type:'polygon',pts,closed:true})}return applyDefaults({...style,type:'rect',a:x,b:{x:x.x+w,y:x.y+h}})}
  if(type==='circle'){const c=recipePoint(src.center||src.c||{x:src.cx??src.x,y:src.cy??src.y},ctx),r=recipeSize(src.radius??src.r,Math.min(ctx.w,ctx.h),ctx.normalized);return applyDefaults({...style,type:'circle',c,r:Math.abs(r)})}
  if(type==='ellipse'){const c=recipePoint(src.center||src.c||{x:src.cx??src.x,y:src.cy??src.y},ctx),rx=Math.abs(recipeSize(src.rx??(src.width??src.w)/2,ctx.w,ctx.normalized)),ry=Math.abs(recipeSize(src.ry??(src.height??src.h)/2,ctx.h,ctx.normalized));if(rot){const pts=[];for(let i=0;i<48;i++){const a=i/48*Math.PI*2;pts.push(rotatePt({x:c.x+rx*Math.cos(a),y:c.y+ry*Math.sin(a)},c,rot))}return applyDefaults({...style,type:'polygon',pts,closed:true})}return applyDefaults({...style,type:'ellipse',c,rx,ry})}
  if(type==='polyline'||type==='pline'||type==='polygon'){const pts=(src.points||src.pts||[]).map(p=>recipePoint(p,ctx));return applyDefaults({...style,type:type==='polygon'?'polygon':'pline',pts,closed:type==='polygon'||!!src.closed})}
  if(type==='arc'){if(src.center||src.c||src.radius!=null||src.r!=null)return recipeArcFromCenter(src,ctx,style);return applyDefaults({...style,type:'arc',a:recipePoint(src.a||src.start,ctx),m:recipePoint(src.m||src.mid,ctx),b:recipePoint(src.b||src.end,ctx)})}
  if(type==='spline'){const sourcePoints=src.points||src.pts||[src.p0,src.p1,src.p2,src.p3].filter(Boolean);const pts=(sourcePoints||[]).map(p=>recipePoint(p,ctx));return applyDefaults({...style,type:'spline',pts,closed:!!src.closed,degree:Math.max(1,Math.floor(recipeNum(src.degree,Math.min(3,Math.max(1,pts.length-1)))))})}
  if(type==='text'||type==='mtext'){const p=recipePoint(src.position||src.p||{x:src.x,y:src.y},ctx);return applyDefaults({...style,type:type==='mtext'?'mtext':'text',p,text:String(src.text??src.value??''),size:recipeSize(src.fontSize??src.size??12,ctx.h,ctx.normalized),font:String(src.font||src.fontFamily||'Arial'),align:String(src.align||src.textAlign||'left').toLowerCase(),rotation:rot})}
  if(type==='point'){return applyDefaults({...style,type:'point',p:recipePoint(src.position||src.p||src,ctx)})}
  throw new Error('Unsupported type: '+type);
}
function recipeMergeStyle(parent,child){return {...(parent||{}),...(child||{}),style:{...((parent||{}).style||{}),...((child||{}).style||{})}}}
function recipeTransformPointRaw(p,tr={}){if(Array.isArray(p))p={x:p[0],y:p[1]};p={...(p||{})};let x=recipeNum(p.x),y=recipeNum(p.y),sx=recipeNum(tr.scaleX??tr.scale,1),sy=recipeNum(tr.scaleY??tr.scale,1),a=recipeNum(tr.rotation,0)*Math.PI/180;x*=sx;y*=sy;const cs=Math.cos(a),sn=Math.sin(a),rx=x*cs-y*sn,ry=x*sn+y*cs;return {x:rx+recipeNum(tr.x??tr.translateX,0),y:ry+recipeNum(tr.y??tr.translateY,0)}}
function recipeApplyContainerTransform(o,tr={}){const r={...o};const pointKeys=['a','b','m','c','center','start','end','mid','position','p'];for(const k of pointKeys)if(r[k]!=null)r[k]=recipeTransformPointRaw(r[k],tr);if(Array.isArray(r.points))r.points=r.points.map(p=>recipeTransformPointRaw(p,tr));if(Array.isArray(r.pts))r.pts=r.pts.map(p=>recipeTransformPointRaw(p,tr));if(r.x!=null||r.y!=null){const p=recipeTransformPointRaw({x:r.x,y:r.y},tr);r.x=p.x;r.y=p.y}r.rotation=recipeNum(r.rotation,0)+recipeNum(tr.rotation,0);const sx=Math.abs(recipeNum(tr.scaleX??tr.scale,1)),sy=Math.abs(recipeNum(tr.scaleY??tr.scale,1));if(r.width!=null)r.width=recipeNum(r.width)*sx;if(r.w!=null)r.w=recipeNum(r.w)*sx;if(r.height!=null)r.height=recipeNum(r.height)*sy;if(r.h!=null)r.h=recipeNum(r.h)*sy;if(r.radius!=null)r.radius=recipeNum(r.radius)*(sx+sy)/2;if(r.r!=null)r.r=recipeNum(r.r)*(sx+sy)/2;if(r.rx!=null)r.rx=recipeNum(r.rx)*sx;if(r.ry!=null)r.ry=recipeNum(r.ry)*sy;return r}
function flattenRecipeObjects(data){const roots=data?.objects||data?.entities||data?.scene?.objects||[];const out=[];function walk(list,parentStyle={},parentGroup='',parentTransform={}){for(const raw of list||[]){if(!raw||typeof raw!=='object'){out.push(raw);continue}const type=String(raw.type||raw.kind||'').toLowerCase(),groupId=String(raw.groupId||raw.group||raw.id||parentGroup||'');const merged=recipeMergeStyle(parentStyle,raw);const tr={x:recipeNum(parentTransform.x,0)+recipeNum(raw.transform?.x??raw.transform?.translateX,0),y:recipeNum(parentTransform.y,0)+recipeNum(raw.transform?.y??raw.transform?.translateY,0),rotation:recipeNum(parentTransform.rotation,0)+recipeNum(raw.transform?.rotation,0),scaleX:recipeNum(parentTransform.scaleX??parentTransform.scale,1)*recipeNum(raw.transform?.scaleX??raw.transform?.scale,1),scaleY:recipeNum(parentTransform.scaleY??parentTransform.scale,1)*recipeNum(raw.transform?.scaleY??raw.transform?.scale,1)};if(type==='group'||Array.isArray(raw.children)||Array.isArray(raw.objects)){walk(raw.children||raw.objects,merged,groupId,tr);continue}let item=recipeApplyContainerTransform({...merged,groupId:raw.groupId||raw.group||parentGroup},parentTransform);out.push(item)}}walk(roots);return out}
function validatePosterRecipe(data){const warnings=[],errors=[];if(!data||typeof data!=='object')errors.push('Root must be a JSON object');const ver=String(data?.schemaVersion||data?.schema_version||data?.metadata?.schemaVersion||'');if(ver&&ver!==POSTER_RECIPE_SCHEMA_VERSION&&ver!=='0.1')warnings.push('Schema version '+ver+' differs from supported '+POSTER_RECIPE_SCHEMA_VERSION);const arr=flattenRecipeObjects(data);if(!Array.isArray(data?.objects||data?.entities||data?.scene?.objects))errors.push('objects[] is required');const ids=new Set();arr.forEach((o,i)=>{if(!o||typeof o!=='object'){warnings.push('Object '+i+' is not an object');return}if(!o.type&&!o.kind)warnings.push('Object '+i+' has no type');if(o.id){if(ids.has(String(o.id)))warnings.push('Duplicate id: '+o.id);ids.add(String(o.id))}if(o.visible===false)warnings.push('Object '+(o.id||i)+' is hidden and will be imported hidden')});return {warnings,errors,objects:arr}}
function recipeCanvasContext(data){const c=data.canvas||data.document||{};const normalized=String(c.coordinateSpace||data.coordinateSpace||'normalized').toLowerCase()!=='absolute';let w=recipeNum(c.width,normalized?1:paper.w),h=recipeNum(c.height,normalized?1:paper.h);if(c.size&&paperSizes[String(c.size).toUpperCase()]){const s=paperSizes[String(c.size).toUpperCase()];w=s[0];h=s[1]}if(String(c.orientation||'').toUpperCase()==='LANDSCAPE'&&h>w)[w,h]=[h,w];if(normalized){w=paper.w;h=paper.h}return {w,h,ox:recipeNum(c.origin?.x,0),oy:recipeNum(c.origin?.y,0),normalized,canvas:c}}
function importPosterRecipeObject(data,name='poster_recipe.json',mode='APPEND'){
  recipePreflightObject(data,name);
  mode=String(mode||'APPEND').toUpperCase();if(!['APPEND','REPLACE','UPDATE'].includes(mode))mode='APPEND';
  const check=validatePosterRecipe(data),ctx=recipeCanvasContext(data);lastRecipeData=data;lastRecipeImport={status:'VALIDATING',name,mode,schemaVersion:String(data.schemaVersion||data.schema_version||data.metadata?.schemaVersion||''),imported:0,updated:0,replaced:0,skipped:0,warnings:[...check.warnings],errors:[...check.errors],objectIds:[],timestamp:new Date().toISOString(),canvas:ctx.canvas};if(check.errors.length){lastRecipeImport.status='FAILED';recipeQaPanel();return false}
  historyPrepare('Import Poster Recipe '+mode);
  if(mode==='REPLACE'){const before=objects.length;objects=objects.filter(o=>!o.sourceRecipeId);lastRecipeImport.replaced=before-objects.length}
  const existingById=new Map();objects.forEach((o,i)=>{if(o.sourceRecipeId)existingById.set(String(o.sourceRecipeId),i)});
  const c=data.canvas||{};if(c.size&&paperSizes[String(c.size).toUpperCase()]){paper.name=String(c.size).toUpperCase();paper.w=ctx.w;paper.h=ctx.h}if(c.background)paper.bg=recipeColor(c.background,paper.bg);if(c.orientation)paper.orientation=String(c.orientation).toUpperCase();
  (data.layers||[]).forEach(l=>ensureRecipeLayer(l.name||l.id,l.color));
  const ordered=check.objects.map((o,i)=>({o,i,z:recipeNum(o.zIndex??o.z??i,i)})).sort((a,b)=>a.z-b.z||a.i-b.i);
  for(const item of ordered){try{const ent=recipeEntity(item.o,ctx);ent.zIndex=item.z;ent.visible=item.o.visible!==false;ent.locked=!!item.o.locked;const id=String(ent.sourceRecipeId||'');if(mode==='UPDATE'&&id&&existingById.has(id)){objects[existingById.get(id)]=ent;lastRecipeImport.updated++}else{objects.push(ent);lastRecipeImport.imported++}lastRecipeImport.objectIds.push(id)}catch(err){lastRecipeImport.skipped++;lastRecipeImport.warnings.push('Object '+item.i+': '+err.message)}}
  historyCommit();lastRecipeImport.status=lastRecipeImport.errors.length?'FAILED':(lastRecipeImport.skipped?'PARTIAL':'OK');selected.clear();resetTransient();setMode('SELECT');draw();zoomExtents();log(`IMPORTRECIPE ${mode}: ${lastRecipeImport.imported} new, ${lastRecipeImport.updated} updated, ${lastRecipeImport.skipped} skipped`);return true
}
function startRecipeImport(mode='APPEND'){if(!recipeFile){log('IMPORTRECIPE: file input unavailable');return}pendingRecipeAction='IMPORT';pendingRecipeImportMode=['REPLACE','UPDATE'].includes(String(mode).toUpperCase())?String(mode).toUpperCase():'APPEND';recipeFile.value='';recipeFile.click();log('IMPORTRECIPE '+pendingRecipeImportMode+': choose Poster Recipe JSON')}
function startRecipePreflight(){if(!recipeFile){log('PREFLIGHTRECIPE: file input unavailable');return}pendingRecipeAction='PREFLIGHT';recipeFile.value='';recipeFile.click();log('PREFLIGHTRECIPE: choose Poster Recipe JSON')}
function recipePreflightObject(data,name='poster_recipe.json'){
  const check=validatePosterRecipe(data),arr=check.objects||[],typeCounts={},ids=new Set(),duplicateIds=[],missingIds=[],unsupportedTypes=[];
  const supported=new Set(['rectangle','rect','circle','ellipse','line','thick_bar','polyline','pline','polygon','arc','text','mtext','point']);
  arr.forEach((o,i)=>{const type=String(o?.type||o?.kind||'unknown').toLowerCase();typeCounts[type]=(typeCounts[type]||0)+1;if(!supported.has(type)&&!unsupportedTypes.includes(type))unsupportedTypes.push(type);const id=String(o?.id||'').trim();if(!id)missingIds.push(i);else if(ids.has(id)&&!duplicateIds.includes(id))duplicateIds.push(id);else ids.add(id)});
  const warnings=[...check.warnings];if(missingIds.length)warnings.push(missingIds.length+' object(s) have no stable id; UPDATE roundtrip will be limited');if(unsupportedTypes.length)warnings.push('Unsupported types: '+unsupportedTypes.join(', '));
  lastRecipeData=data;lastRecipePreflight={status:check.errors.length?'FAILED':(warnings.length?'WARNING':'PASS'),name,schemaVersion:String(data.schemaVersion||data.schema_version||data.metadata?.schemaVersion||''),objects:arr.length,typeCounts,duplicateIds,missingIds,unsupportedTypes,warnings,errors:[...check.errors],timestamp:new Date().toISOString()};recipeMapPanel();log('PREFLIGHTRECIPE: '+lastRecipePreflight.status+' / '+arr.length+' object(s)');return !check.errors.length
}
let lastAutoDrawReport={status:'NOT RUN',scope:'RECIPE',before:0,after:0,removedInvalid:0,removedDuplicates:0,simplified:0,joinedChains:0,convertedRects:0,timestamp:''};
function sameAutoStyle(a,b){return (a.layer||'0')===(b.layer||'0')&&(a.color||'BYLAYER')===(b.color||'BYLAYER')&&(a.fill||'none')===(b.fill||'none')&&Math.abs((a.lw||1)-(b.lw||1))<1e-9}
function autoRectFromPline(o,tol){if(!o||!['pline','polygon'].includes(o.type)||!Array.isArray(o.pts))return null;let p=o.pts.slice();if(p.length===5&&dist(p[0],p[4])<=tol)p=p.slice(0,4);if(p.length!==4)return null;const xs=[...new Set(p.map(q=>Math.round(q.x/tol)*tol))],ys=[...new Set(p.map(q=>Math.round(q.y/tol)*tol))];if(xs.length!==2||ys.length!==2)return null;const corners=new Set(p.map(q=>`${Math.round(q.x/tol)},${Math.round(q.y/tol)}`));if(corners.size!==4)return null;return {...o,type:'rect',a:{x:Math.min(...p.map(q=>q.x)),y:Math.min(...p.map(q=>q.y))},b:{x:Math.max(...p.map(q=>q.x)),y:Math.max(...p.map(q=>q.y))},closed:true,pts:undefined}}
function autoGeometryOptimize(scope='RECIPE'){
  scope=String(scope||'RECIPE').toUpperCase();const all=['ALL','DRAWING','GLOBAL'].includes(scope),tol=Math.max(joinTolerance,geometryTolerance,.001);const before=objects.length;historyPrepare('Auto Geometry Optimize');
  let removedInvalid=0,removedDuplicates=0,simplified=0,joinedChains=0,convertedRects=0;
  const isTarget=o=>all||!!o?.sourceRecipeId;
  for(let i=objects.length-1;i>=0;i--){const o=objects[i];if(isTarget(o)&&isZeroObject(o,tol/20)){objects.splice(i,1);removedInvalid++;continue}if(isTarget(o)&&simplifyObjectGeometry(o,tol/20))simplified++}
  const seen=new Map();for(let i=objects.length-1;i>=0;i--){const o=objects[i];if(!isTarget(o))continue;const k=duplicateKey(o);if(!k)continue;if(seen.has(k)){objects.splice(i,1);removedDuplicates++}else seen.set(k,i)}
  const used=new Set(),remove=new Set(),add=[];
  for(let i=0;i<objects.length;i++){if(used.has(i)||!isTarget(objects[i])||objects[i]?.type!=='line')continue;let base=objects[i],pts=[cloneObj(base.a),cloneObj(base.b)],chain=[i];used.add(i);let grown=true;while(grown){grown=false;for(let j=0;j<objects.length;j++){const l=objects[j];if(used.has(j)||!isTarget(l)||l?.type!=='line'||!sameAutoStyle(base,l))continue;if(endpointNear(pts[pts.length-1],l.a,tol)){pts.push(cloneObj(l.b));used.add(j);chain.push(j);grown=true;break}if(endpointNear(pts[pts.length-1],l.b,tol)){pts.push(cloneObj(l.a));used.add(j);chain.push(j);grown=true;break}if(endpointNear(pts[0],l.b,tol)){pts.unshift(cloneObj(l.a));used.add(j);chain.push(j);grown=true;break}if(endpointNear(pts[0],l.a,tol)){pts.unshift(cloneObj(l.b));used.add(j);chain.push(j);grown=true;break}}}
    if(chain.length>1){const clean=simplifyPts(pts,tol/20),closed=clean.length>2&&dist(clean[0],clean[clean.length-1])<=tol;let neo={...base,type:'pline',pts:clean,closed};const rect=autoRectFromPline(neo,tol);if(rect){neo=rect;convertedRects++}add.push(neo);chain.forEach(x=>remove.add(x));joinedChains++}}
  [...remove].sort((a,b)=>b-a).forEach(i=>objects.splice(i,1));objects.push(...add);
  for(let i=0;i<objects.length;i++){if(!isTarget(objects[i]))continue;const r=autoRectFromPline(objects[i],tol);if(r){objects[i]=r;convertedRects++}}
  selected.clear();historyCommit();resetTransient();setMode('SELECT');draw();zoomExtents();lastAutoDrawReport={status:'OK',scope:all?'ALL':'RECIPE',before,after:objects.length,removedInvalid,removedDuplicates,simplified,joinedChains,convertedRects,timestamp:new Date().toISOString()};log(`AUTOOPTIMIZE ${lastAutoDrawReport.scope}: ${before} → ${objects.length}, invalid ${removedInvalid}, duplicate ${removedDuplicates}, joined ${joinedChains}, rect ${convertedRects}`);autoDrawQaPanel();return lastAutoDrawReport
}
function startAutoDrawImport(mode='APPEND'){if(!recipeFile){log('AUTODRAW: file input unavailable');return}pendingRecipeAction='AUTODRAW';pendingRecipeImportMode=['REPLACE','UPDATE'].includes(String(mode).toUpperCase())?String(mode).toUpperCase():'APPEND';recipeFile.value='';recipeFile.click();log('AUTODRAW '+pendingRecipeImportMode+': choose Recipe JSON; import and geometry optimization will run automatically')}
function autoDrawQaPanel(){const r=lastAutoDrawReport;showHelpPanel('iCAD V1.30 Auto Drawing / Geometry Optimizer',[{heading:'Last Optimization',lines:[`Status: ${r.status}`,`Scope: ${r.scope}`,`Objects: ${r.before} → ${r.after}`,`Invalid removed: ${r.removedInvalid}`,`Duplicates removed: ${r.removedDuplicates}`,`Polyline simplifications: ${r.simplified}`,`Line chains joined: ${r.joinedChains}`,`Rectangles recognized: ${r.convertedRects}`]},{heading:'Commands',lines:['`AUTODRAW APPEND` imports a Recipe then optimizes imported geometry.','`AUTODRAW REPLACE` replaces the previous imported scene then optimizes.','`AUTODRAW UPDATE` updates stable IDs then optimizes.','`AUTOOPTIMIZE RECIPE` cleans only Recipe-origin geometry.','`AUTOOPTIMIZE ALL` cleans the entire drawing.','The optimizer is recorded as an Undo transaction.']},{heading:'Current Boundary',lines:['PosterLad generation remains paused.','This version focuses on clean editable CAD geometry after automated import.']}])}
recipeFile?.addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];if(!f)return;const r=new FileReader();r.onload=ev=>{try{const data=JSON.parse(String(ev.target.result||''));if(pendingRecipeAction==='PREFLIGHT')recipePreflightObject(data,f.name);else if(pendingRecipeAction==='REPAIR')repairRecipeObject(data,f.name);else if(pendingRecipeAction==='AUTODRAW'){importPosterRecipeObject(data,f.name,pendingRecipeImportMode);autoGeometryOptimize('RECIPE')}else importPosterRecipeObject(data,f.name,pendingRecipeImportMode)}catch(err){if(pendingRecipeAction==='PREFLIGHT'){lastRecipePreflight={status:'FAILED',name:f.name,schemaVersion:'',objects:0,typeCounts:{},duplicateIds:[],missingIds:[],unsupportedTypes:[],warnings:[],errors:[err.message],timestamp:new Date().toISOString()};recipeMapPanel()}else{lastRecipeImport={status:'FAILED',name:f.name,mode:pendingRecipeImportMode,imported:0,updated:0,replaced:0,skipped:0,warnings:[],errors:[err.message],objectIds:[],timestamp:new Date().toISOString(),canvas:null};log('IMPORTRECIPE: '+err.message);recipeQaPanel()}}};r.readAsText(f)});
function recipeObjectToJson(o,i){const base={id:o.sourceRecipeId||('icad_'+(i+1)),type:o.type,layer:o.layer||'0',groupId:o.groupId||'',zIndex:recipeNum(o.zIndex,i),style:{stroke:o.color||'BYLAYER',fill:o.fill||'none',strokeWidth:o.lw||1,linetype:o.linetype||'BYLAYER',opacity:o.opacity??1},visible:o.visible!==false,locked:!!o.locked};if(o.type==='line')return {...base,start:o.a,end:o.b};if(o.type==='rect')return {...base,type:'rectangle',x:Math.min(o.a.x,o.b.x),y:Math.min(o.a.y,o.b.y),width:Math.abs(o.b.x-o.a.x),height:Math.abs(o.b.y-o.a.y)};if(o.type==='circle')return {...base,center:o.c,radius:o.r};if(o.type==='ellipse')return {...base,center:o.c,rx:o.rx,ry:o.ry};if(['pline','polygon'].includes(o.type))return {...base,type:o.type==='pline'?'polyline':'polygon',points:o.pts||[],closed:!!o.closed};if(o.type==='spline')return {...base,type:'spline',points:o.pts||[],closed:!!o.closed,degree:Math.max(1,Math.floor(recipeNum(o.degree,Math.min(3,Math.max(1,(o.pts||[]).length-1)))))};if(o.type==='arc'){const ad=arcData(o);if(ad){const deg=a=>{let v=a*180/Math.PI;while(v<0)v+=360;while(v>=360)v-=360;return v},start=deg(ad.aa),end=deg(ad.ba),clockwiseScreen=!!ad.ccw,sweepDeg=clockwiseScreen?(end-start+360)%360:(start-end+360)%360;return {...base,type:'arc',center:ad.c,radius:ad.r,startAngleDeg:start,endAngleDeg:end,sweepDeg,clockwiseScreen,angleUnit:'deg'}}return {...base,type:'arc',a:o.a,m:o.m,b:o.b}}if(['text','mtext'].includes(o.type))return {...base,type:o.type,position:o.p,text:o.text||'',fontSize:o.size||12,font:o.font||'Arial',align:o.align||'left',rotation:(o.rotation||0)*180/Math.PI};if(o.type==='point')return {...base,position:o.p};return null}
function exportPosterRecipe(){const arr=objects.map(recipeObjectToJson).filter(Boolean);const data={schemaVersion:POSTER_RECIPE_SCHEMA_VERSION,metadata:{generator:'iCAD',exportedAt:new Date().toISOString()},canvas:{coordinateSpace:'absolute',size:paper.name,width:paper.w,height:paper.h,orientation:paper.orientation,background:paper.bg},layers:Object.values(layers.items||{}).map(l=>({name:l.name,color:l.color,visible:l.visible!==false,locked:!!l.locked})),objects:arr};downloadJSON(data,'iCAD_Poster_Recipe_'+new Date().toISOString().slice(0,10)+'.json');log('EXPORTRECIPE: '+arr.length+' object(s)')}
function selectRecipeSource(query=''){const q=String(query||'').trim();selected.clear();objects.forEach((o,i)=>{if(!q||(o.sourceRecipeId&&String(o.sourceRecipeId).includes(q))||(o.groupId&&String(o.groupId).includes(q)))selected.add(i)});rememberSelection();draw();log('RECIPESELECT: '+selected.size+' object(s)')}
function clearRecipeObjects(){historyPrepare('Clear Recipe Objects');const n=objects.length;objects=objects.filter(o=>!o.sourceRecipeId);historyCommit();selected.clear();draw();log('RECIPECLEAR: '+(n-objects.length)+' removed')}
function recipeQaPanel(){const r=lastRecipeImport;showHelpPanel('Poster Recipe Import QA',[{heading:'Status',lines:[`Status: ${r.status}`,`Mode: ${r.mode||'APPEND'}`,`File: ${r.name||'none'}`,`Schema: ${r.schemaVersion||'unspecified'} / supported ${POSTER_RECIPE_SCHEMA_VERSION}`,`Imported: ${r.imported}`,`Updated: ${r.updated||0}`,`Replaced old: ${r.replaced||0}`,`Skipped: ${r.skipped}`,`Warnings: ${r.warnings.length}`,`Errors: ${r.errors.length}`]},{heading:'Warnings',lines:r.warnings.length?r.warnings:['None']},{heading:'Errors',lines:r.errors.length?r.errors:['None']},{heading:'Commands',lines:['`IMPORTRECIPE APPEND` adds objects.','`IMPORTRECIPE REPLACE` replaces earlier recipe objects.','`IMPORTRECIPE UPDATE` updates matching source IDs.','`EXPORTRECIPE` exports current editable geometry.','`RECIPESELECT id-or-group` selects imported objects.','`RECIPECLEAR` removes imported recipe objects.','Each import is one Undo transaction.']}])}
function recipeInfoPanel(){recipeQaPanel()}

function recipeMapPanel(){const r=lastRecipePreflight;const typeLines=Object.keys(r.typeCounts||{}).length?Object.entries(r.typeCounts).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k}: ${v}`):['None'];showHelpPanel('Poster Recipe Preflight / Mapping',[{heading:'Summary',lines:[`Status: ${r.status}`,`File: ${r.name||'none'}`,`Schema: ${r.schemaVersion||'unspecified'} / supported ${POSTER_RECIPE_SCHEMA_VERSION}`,`Objects: ${r.objects||0}`,`Stable IDs: ${Math.max(0,(r.objects||0)-(r.missingIds||[]).length)}`,`Missing IDs: ${(r.missingIds||[]).length}`,`Duplicate IDs: ${(r.duplicateIds||[]).length}`,`Unsupported types: ${(r.unsupportedTypes||[]).length}`]},{heading:'Object Type Map',lines:typeLines},{heading:'Update Readiness',lines:[(r.missingIds||[]).length?'WARNING: objects without IDs cannot be reliably updated.':'PASS: all objects have stable IDs.',(r.duplicateIds||[]).length?'WARNING: duplicate IDs: '+r.duplicateIds.join(', '):'PASS: no duplicate IDs.',(r.unsupportedTypes||[]).length?'WARNING: unsupported: '+r.unsupportedTypes.join(', '):'PASS: all object types supported.']},{heading:'Commands',lines:['`PREFLIGHTRECIPE` validates without drawing.','`REPAIRRECIPE` downloads a normalized copy with stable IDs and repaired geometry.','`IMPORTRECIPE APPEND` adds a new scene.','`IMPORTRECIPE REPLACE` replaces imported scene objects.','`IMPORTRECIPE UPDATE` updates matching stable IDs.','`RECIPEERRORS` shows warnings and errors only.']}])}
function recipeIssuesPanel(){const p=lastRecipePreflight,r=lastRecipeImport;showHelpPanel('Poster Recipe Issues',[{heading:'Preflight Warnings',lines:p.warnings?.length?p.warnings:['None']},{heading:'Preflight Errors',lines:p.errors?.length?p.errors:['None']},{heading:'Import Warnings',lines:r.warnings?.length?r.warnings:['None']},{heading:'Import Errors',lines:r.errors?.length?r.errors:['None']}])}


function exportPNG(){
  try{
    const url=canvas.toDataURL('image/png');
    const a=document.createElement('a');a.href=url;a.download='iCAD_view_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.png';document.body.appendChild(a);a.click();a.remove();
    log('EXPORTPNG: current canvas view downloaded');
  }catch(err){log('EXPORTPNG: '+err.message)}
}
function svgEsc(v){return String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[m]))}
function drawingBBox(){
  const visible=objects.filter(o=>isObjectVisible(o)&&o.type!=='xline');
  if(!visible.length)return {minx:-100,miny:-100,maxx:100,maxy:100};
  return visible.map(bbox).reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)}));
}
function xlineClipToBox(o,b){const dx=o.b.x-o.a.x,dy=o.b.y-o.a.y,L=Math.hypot(dx,dy);if(!(L>geometryTolerance))return[o.a,o.b];const out=[],push=(x,y)=>{if(Number.isFinite(x)&&Number.isFinite(y)&&x>=b.minx-1e-9&&x<=b.maxx+1e-9&&y>=b.miny-1e-9&&y<=b.maxy+1e-9&&!out.some(p=>Math.hypot(p.x-x,p.y-y)<1e-7))out.push({x,y})};if(Math.abs(dx)>1e-12){for(const x of [b.minx,b.maxx]){const t=(x-o.a.x)/dx;push(x,o.a.y+t*dy)}}if(Math.abs(dy)>1e-12){for(const y of [b.miny,b.maxy]){const t=(y-o.a.y)/dy;push(o.a.x+t*dx,y)}}if(out.length>=2){let best=[out[0],out[1]],bd=-1;for(let i=0;i<out.length;i++)for(let j=i+1;j<out.length;j++){const d=dist(out[i],out[j]);if(d>bd){bd=d;best=[out[i],out[j]]}}return best}const m=Math.max(200,b.maxx-b.minx,b.maxy-b.miny)*2,u={x:dx/L,y:dy/L};return[{x:o.a.x-u.x*m,y:o.a.y-u.y*m},{x:o.a.x+u.x*m,y:o.a.y+u.y*m}]}
function svgObj(o){
  applyDefaults(o); const col=objectColor(o), lw=resolveLineweight(o), dash=lineTypeDash(resolveLineType(o),1).join(' '), common=`stroke="${svgEsc(col)}" stroke-width="${lw}" fill="none" vector-effect="non-scaling-stroke"${dash?` stroke-dasharray="${dash}"`:''}`;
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
  if(o.type==='text'||o.type==='mtext'){const anchor=(o.align==='center'?'middle':o.align==='right'?'end':'start');return `<text x="${o.p.x}" y="${o.p.y}" fill="${svgEsc(col)}" font-size="${o.size||22}" font-family="${svgEsc(o.font||state.textFont||'Arial')}, sans-serif" text-anchor="${anchor}">${svgEsc(o.text||'TEXT')}</text>`}
  if(o.type==='dimension'){const b=dimensionBBox(o);return `<g ${common}><rect x="${b.minx}" y="${b.miny}" width="${b.maxx-b.minx}" height="${b.maxy-b.miny}" stroke-dasharray="3 3"/><text x="${(b.minx+b.maxx)/2}" y="${b.miny-3}" fill="${svgEsc(col)}" font-size="${o.size||state.textSize||22}" text-anchor="middle">${svgEsc(o.text||o.dim||'DIM')}</text></g>`}
  if(o.type==='block'){const body=blockWorldObjects(o).map(svgObj).join('\n');return `<g data-icad-block="${svgEsc(o.name||'BLOCK')}">${body}</g>`}
  if(o.type==='leader')return `<g ${common}><polyline points="${o.a.x},${o.a.y} ${o.b.x},${o.b.y} ${o.b.x+(o.size||22)*2},${o.b.y}"/><text x="${o.b.x+(o.size||22)*2.2}" y="${o.b.y}" fill="${svgEsc(col)}" font-size="${o.size||22}">${svgEsc(o.text||'NOTE')}</text></g>`;
  if(o.type==='centermark')return `<g ${common}><line x1="${o.c.x-(o.r||20)*.25}" y1="${o.c.y}" x2="${o.c.x+(o.r||20)*.25}" y2="${o.c.y}"/><line x1="${o.c.x}" y1="${o.c.y-(o.r||20)*.25}" x2="${o.c.x}" y2="${o.c.y+(o.r||20)*.25}"/></g>`
  if(o.type==='image'&&o.src){const x=Math.min(o.a.x,o.b.x),y=Math.min(o.a.y,o.b.y),w=Math.abs(o.b.x-o.a.x),h=Math.abs(o.b.y-o.a.y);return `<image x="${x}" y="${y}" width="${w}" height="${h}" opacity="${Number.isFinite(o.opacity)?o.opacity:bitmapDefaultOpacity}" href="${svgEsc(o.src)}"/>`}
  return `<!-- unsupported ${svgEsc(o.type)} -->`;
}
function exportSVG(){
  const b=drawingBBox(), pad=20, minx=b.minx-pad, miny=b.miny-pad, w=Math.max(1,b.maxx-b.minx+pad*2), h=Math.max(1,b.maxy-b.miny+pad*2);
  const body=objects.filter(isObjectVisible).map(svgObj).join('\n  ');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${minx} ${miny} ${w} ${h}">\n  <rect x="${minx}" y="${miny}" width="${w}" height="${h}" fill="black"/>\n  ${body}\n</svg>\n`;
  downloadText('iCAD_export_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.svg',svg,'image/svg+xml');
  log('EXPORTSVG: vector draft downloaded');
}


function dxfPair(code,value){return String(code)+'\n'+String(value)+'\n'}
function dxfHeader(){return '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n'}
function dxfFooter(){return '0\nENDSEC\n0\nEOF\n'}
function dxfLayer(o){return (o&&o.type==='image')?'REF':(o&&o.layer?o.layer:ensureObjectLayer(o))}
function dxfLineEnt(a,b,o){return '0\nLINE\n8\n'+dxfLayer(o)+'\n10\n'+a.x+'\n20\n'+a.y+'\n30\n0\n11\n'+b.x+'\n21\n'+b.y+'\n31\n0\n'}
function dxfCircleEnt(c,r,o){return '0\nCIRCLE\n8\n'+dxfLayer(o)+'\n10\n'+c.x+'\n20\n'+c.y+'\n30\n0\n40\n'+r+'\n'}
function dxfPointEnt(p,o){return '0\nPOINT\n8\n'+dxfLayer(o)+'\n10\n'+p.x+'\n20\n'+p.y+'\n30\n0\n'}
function dxfTextEnt(o){return '0\nTEXT\n8\n'+dxfLayer(o)+'\n10\n'+o.p.x+'\n20\n'+o.p.y+'\n30\n0\n40\n'+(o.size||22)+'\n1\n'+String(o.text||'TEXT').replace(/\r?\n/g,' ')+'\n'}
function dxfPolylineEnt(pts,o){let out='0\nPOLYLINE\n8\n'+dxfLayer(o)+'\n66\n1\n70\n0\n';for(const p of pts||[])out+='0\nVERTEX\n8\n'+dxfLayer(o)+'\n10\n'+p.x+'\n20\n'+p.y+'\n30\n0\n';return out+'0\nSEQEND\n'}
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
  if(o.type==='block')return blockWorldObjects(o).map(dxfObj).join('');
  if(o.type==='image'){let b=bbox(o);let pts=[{x:b.minx,y:b.miny},{x:b.maxx,y:b.miny},{x:b.maxx,y:b.maxy},{x:b.minx,y:b.maxy},{x:b.minx,y:b.miny}];return dxfPolylineEnt(pts,{...o,locked:true})}
  if(o.type==='block'){let b=bbox(o);let pts=[{x:b.minx,y:b.miny},{x:b.maxx,y:b.miny},{x:b.maxx,y:b.maxy},{x:b.minx,y:b.maxy},{x:b.minx,y:b.miny}];return dxfPolylineEnt(pts,o)}
  if(o.type==='dimension'||o.type==='leader'||o.type==='centermark'){let b=bbox(o);let pts=[{x:b.minx,y:b.miny},{x:b.maxx,y:b.miny},{x:b.maxx,y:b.maxy},{x:b.minx,y:b.maxy},{x:b.minx,y:b.miny}];return dxfPolylineEnt(pts,o)}
  return '';
}
function ellipseApproxPoints(o,n=64){let pts=[];for(let i=0;i<=n;i++){let a=i*Math.PI*2/n;pts.push({x:o.c.x+Math.cos(a)*(o.rx||0),y:o.c.y+Math.sin(a)*(o.ry||0)})}return pts}
function arcApproxPoints(o,n=32){let ad=arcData(o);if(!ad)return [o.a,o.m,o.b];let start=ad.aa,end=ad.ba;if(ad.ccw&&end<start)end+=Math.PI*2;if(!ad.ccw&&end>start)end-=Math.PI*2;let pts=[];for(let i=0;i<=n;i++){let a=start+(end-start)*i/n;pts.push({x:ad.c.x+Math.cos(a)*ad.r,y:ad.c.y+Math.sin(a)*ad.r})}return pts}
function exportDXF(){
  try{
    const body=objects.filter(isObjectVisible).map(dxfObj).join('');
    downloadText('iCAD_export_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.dxf',dxfHeader()+body+dxfFooter(),'application/dxf');
    log('EXPORTDXF: DXF R12-style draft downloaded');
  }catch(err){log('EXPORTDXF: '+err.message)}
}
function autosavePayload(){
  const data=drawingPayload();
  data.version='V0.98';data.autosavedAt=new Date().toISOString();
  data.objects=(data.objects||[]).map(o=>{if(o&&o.type==='image'&&o.src&&String(o.src).length>500000){return {...o,src:'',srcOmitted:true,needsRelink:true}}return o});
  return data;
}
function autosaveDraft(reason='timer'){
  if(!autosaveEnabled)return;
  try{
    const txt=JSON.stringify(autosavePayload());
    const sig=String(objects.length)+'|'+txt.length+'|'+(objects[objects.length-1]?.type||'');
    if(sig===lastAutosaveHash&&reason==='timer')return;
    icadStorage.setItem(autosaveKey,txt);
    lastAutosaveHash=sig;
    if(reason!=='timer')log('AUTOSAVE: backup saved');
  }catch(err){console.warn('iCAD autosave failed',err);if(reason!=='timer')log('AUTOSAVE: storage failed, image data may be too large')}
}
function handleAutosaveCommand(arg){
  const a=String(arg||'STATUS').toUpperCase();
  if(['ON','1','TRUE'].includes(a)){autosaveEnabled=true;icadStorage.setItem(storageKeys.autosaveEnabled,'true');startAutosaveTimer();autosaveDraft('manual');log('AUTOSAVE ON');return}
  if(['OFF','0','FALSE'].includes(a)){autosaveEnabled=false;icadStorage.setItem(storageKeys.autosaveEnabled,'false');if(autosaveTimer)clearInterval(autosaveTimer);log('AUTOSAVE OFF');return}
  if(['NOW','SAVE'].includes(a)){autosaveDraft('manual');return}
  const raw=icadStorage.getItem(autosaveKey)||icadStorage.getItem(storageKeys.legacyAutosave);log(`AUTOSAVE ${autosaveEnabled?'ON':'OFF'}${raw?': backup exists':': no backup'}`);
}
function recoverAutosaveDraft(force=false){
  const raw=icadStorage.getItem(autosaveKey)||icadStorage.getItem(storageKeys.legacyAutosave);if(!raw){log('RECOVER: no autosave backup');return false}
  if(!force){if(typeof showAutosaveRecoveryNotice==='function')showAutosaveRecoveryNotice();else log('RECOVER: autosave backup available');return false}
  loadDraftJSONText(raw);log('RECOVER: autosave backup loaded');return true;
}
function clearAutosaveDraft(){icadStorage.removeItem(autosaveKey);icadStorage.removeItem(storageKeys.legacyAutosave);lastAutosaveHash='';log('CLEARAUTOSAVE: backup removed')}
function startAutosaveTimer(){if(autosaveTimer)clearInterval(autosaveTimer);if(autosaveEnabled)autosaveTimer=setInterval(()=>autosaveDraft('timer'),15000)}
function checkAutosaveOnStartup(){
  const raw=icadStorageGet(autosaveKey,icadStorageGet(storageKeys.legacyAutosave,''));if(!raw)return;
  try{const data=JSON.parse(raw);if(data&&Array.isArray(data.objects)&&data.objects.length&&!objects.length){setTimeout(()=>{const ctl=window.__ICAD_DXF_WORKFILE_V1__;if(ctl&&typeof ctl.startupRecoveryCheck==='function')ctl.startupRecoveryCheck(raw);else recoverAutosaveDraft(false)},600)}}catch(e){}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)autosaveDraft('hidden')});
window.addEventListener('beforeunload',()=>autosaveDraft('unload'));


function ensureObjectLayer(o){
  if(!o)return '0';
  if(!o.layer)o.layer=(o.type==='image')?'REF':(layers.current||'0');
  if(!layers.items[o.layer])layers.items[o.layer]={name:o.layer,color:o.color||state.color||'#ffffff',visible:true,locked:false};
  return o.layer;
}
function isObjectVisible(o){const l=layerRecord(ensureObjectLayer(o));return l.visible!==false}
function isObjectLocked(o){const l=layerRecord(ensureObjectLayer(o));return !!(o&&o.locked)||!!(l&&l.locked)}
function layerInfo(){
  const counts={};objects.forEach(o=>{const l=ensureObjectLayer(o);counts[l]=(counts[l]||0)+1});
  const parts=Object.keys(layers.items).map(k=>{const l=layers.items[k],n=counts[k]||0;return `${k}${l.visible===false?' off':''}${l.locked?' locked':''} ${l.color||'#fff'}:${n}`});
  log(`LAYER current ${layers.current} | ${parts.join(' | ')}`);
}
function handleLayerCommand(args,rest){
  const name=(args[0]||'').toUpperCase();
  const second=(args[1]||'').toUpperCase();
  const third=args[2];
  if(!name||['INFO','LIST','?'].includes(name)){layerInfo();return}
  if(['NEW','MAKE'].includes(name)){
    const target=(second||prompt('New layer name','LAYER1')||'').toUpperCase();
    if(!target){log('LAYER NEW: enter name');return}
    if(!layers.items[target])layers.items[target]={name:target,color:resolveColor(state.color),visible:true,locked:false};
    layers.current=target;log('LAYER NEW/current: '+target);return;
  }
  if(['COLOR','COLOUR'].includes(name)){
    const target=(second||layers.current||'0').toUpperCase(), c=normalizeColor(third||args[1]);
    if(!layers.items[target])layers.items[target]={name:target,color:'#ffffff',visible:true,locked:false};
    if(!c||c==='BYLAYER'){log('LAYER COLOR: use LAYER COLOR layerName RED / #336699');return}
    layers.items[target].color=c;draw();updateTopbarProps();log(`LAYER ${target} color ${c}`);return;
  }
  if(['ON','OFF','LOCK','UNLOCK'].includes(name)){
    const target=(second||layers.current||'0').toUpperCase();
    if(!layers.items[target])layers.items[target]={name:target,color:resolveColor(state.color),visible:true,locked:false};
    if(name==='ON')layers.items[target].visible=true;
    if(name==='OFF')layers.items[target].visible=false;
    if(name==='LOCK')layers.items[target].locked=true;
    if(name==='UNLOCK')layers.items[target].locked=false;
    draw();log(`LAYER ${target} ${name}`);return
  }
  if(!layers.items[name])layers.items[name]={name,color:resolveColor(state.color),visible:true,locked:false};
  layers.current=name;updateTopbarProps();log('LAYER current: '+name);
}
function paperDims(){let w=paper.w,h=paper.h;if(paper.orientation==='LANDSCAPE'&&h>w)[w,h]=[h,w];if(paper.orientation==='PORTRAIT'&&w>h)[w,h]=[h,w];return {w,h}}
function clonePaperState(){return JSON.parse(JSON.stringify(paper))}
function syncActiveLayoutPaper(){const lay=getActiveLayout();lay.paper=clonePaperState();return lay.paper}
function applyActiveLayoutPaper(){const lay=getActiveLayout();if(lay.paper)paper={...paper,...JSON.parse(JSON.stringify(lay.paper))};else lay.paper=clonePaperState();return paper}
function layoutNames(){return Object.keys(layouts.items||{})}
function sanitizeLayoutName(name){let s=String(name||'').trim().replace(/[^\w\-一-龥]/g,'_');return s||('Layout'+(layoutNames().length+1))}
function getActiveLayout(){
  if(!layouts.items)layouts.items={};
  if(!layouts.current)layouts.current='A4';
  if(!layouts.items[layouts.current])layouts.items[layouts.current]={name:layouts.current,paper:clonePaperState(),viewports:[],layoutObjects:[],titleFields:{...titleBlockDefaults}};
  const lay=layouts.items[layouts.current];
  if(!Array.isArray(lay.viewports))lay.viewports=[];
  if(!Array.isArray(lay.layoutObjects))lay.layoutObjects=[];
  if(!lay.titleFields)lay.titleFields={...titleBlockDefaults};
  lay.titleFields={...titleBlockDefaults,...lay.titleFields};
  if(!lay.name)lay.name=layouts.current;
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
  const lay=getActiveLayout();
  if(!Array.isArray(lay.viewports))lay.viewports=[];
  if(!lay.viewports.length)lay.viewports.push(defaultViewport());
  activeViewportIndex=Math.max(0,Math.min(activeViewportIndex,lay.viewports.length-1));
  return lay.viewports[activeViewportIndex];
}
function resetDefaultViewport(){
  const lay=getActiveLayout(); lay.viewports=[defaultViewport()]; activeViewportIndex=0; updateSpaceTabs(); draw(); log('VPORT: default viewport reset');
}
function currentViewport(){return ensureDefaultViewport()}
function layoutScr(p){return{x:p.x*layoutView.s+layoutView.x,y:p.y*layoutView.s+layoutView.y}}
function layoutWrd(x,y){return{x:(x-layoutView.x)/layoutView.s,y:(y-layoutView.y)/layoutView.s}}
function viewportModelScr(p,vp=currentViewport()){const lp={x:vp.x+p.x*vp.view.s+vp.view.x,y:vp.y+p.y*vp.view.s+vp.view.y};return layoutScr(lp)}
function viewportModelWrd(x,y,vp=currentViewport()){const lp=layoutWrd(x,y);return{x:(lp.x-vp.x-vp.view.x)/vp.view.s,y:(lp.y-vp.y-vp.view.y)/vp.view.s}}
function viewportScreenRect(vp=currentViewport()){const a=layoutScr({x:vp.x,y:vp.y}),b=layoutScr({x:vp.x+vp.w,y:vp.y+vp.h});return{x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(b.x-a.x),h:Math.abs(b.y-a.y)}}
function pointInViewport(p,vp){return p.x>=vp.x&&p.x<=vp.x+vp.w&&p.y>=vp.y&&p.y<=vp.y+vp.h}
function viewportAtPoint(p){const lay=getActiveLayout();ensureDefaultViewport();for(let i=lay.viewports.length-1;i>=0;i--)if(pointInViewport(p,lay.viewports[i]))return i;return -1}
function updateSpaceTabs(){
  const tm=$('#TAB_MODEL'),tl=$('#TAB_LAYOUT');
  if(tm)tm.classList.toggle('active',currentSpace==='MODEL'&&!viewportEdit);
  if(tl){tl.textContent=(layouts.current||'Layout');tl.classList.toggle('active',currentSpace==='LAYOUT');}
  const modelSpace=currentSpace==='MODEL';
  const paperSpace=currentSpace==='LAYOUT'&&!viewportEdit;
  const viewportSpace=currentSpace==='LAYOUT'&&viewportEdit;
  wrap.classList.toggle('icad-model-space',modelSpace);
  wrap.classList.toggle('icad-paper-space',paperSpace);
  wrap.classList.toggle('icad-viewport-edit',viewportSpace);
  const label=viewportEdit?'MSPACE':currentSpace;
  note.dataset.space=label;
  window.__iCAD_LAYOUT_PAPER_SPACE_V01__?.renderTabs?.();
}
function cancelInquiryForSpaceTransition(reason='Space transition'){
  const C=window.__iCAD_COMMAND_INTERACTION_V05__,I=window.__iCAD_INQUIRY_MEASURE_V01__,st=C?.state,cmd=String(st?.session?.command||'').toUpperCase(),stage=String(st?.session?.stage||'').toUpperCase(),attributeWorkflow=cmd==='ATTDEF'||cmd==='EATTEDIT'||cmd==='ATTSYNC'||cmd==='BATTMAN'||cmd==='BURST'||(cmd==='INSERT'&&stage.startsWith('INSERT_ATTR'));
  if(st?.active&&(I?.isCommand?.(cmd)||attributeWorkflow))C.cancel(reason);
}
function switchToModelSpace(){cancelInquiryForSpaceTransition('MODEL switch');selectedViewportIndex=-1;currentSpace='MODEL';viewportEdit=false;view=modelView;selected.clear();resetTransient();updateSpaceTabs();draw();log('MODEL: full model space, paper guides hidden')}
function switchToLayoutSpace(doFit=false){cancelInquiryForSpaceTransition('LAYOUT switch');currentSpace='LAYOUT';viewportEdit=false;view=layoutView;selected.clear();resetTransient();ensureDefaultViewport();updateSpaceTabs();if(doFit)zoomPaper();else{draw();log('LAYOUT: paper space / viewport ready')}}
function enterViewportEdit(idx=activeViewportIndex){cancelInquiryForSpaceTransition('MSPACE switch');selectedViewportIndex=-1;currentSpace='LAYOUT';ensureDefaultViewport();activeViewportIndex=Math.max(0,Math.min(idx,getActiveLayout().viewports.length-1));viewportEdit=true;view=currentViewport().view;selected.clear();resetTransient();updateSpaceTabs();draw();log('MSPACE: editing model through viewport. Esc / PSPACE returns to layout')}
function exitViewportEdit(){if(!viewportEdit)return false;cancelInquiryForSpaceTransition('PSPACE switch');selectedViewportIndex=-1;viewportEdit=false;view=layoutView;selected.clear();resetTransient();updateSpaceTabs();if(typeof u1RefreshTop==='function')u1RefreshTop(true);draw();log('PSPACE: returned to layout / selection cleared');return true}
function fitActiveViewportToModel(){
  ensureDefaultViewport(); const vp=currentViewport();
  const visible=objects.filter(isObjectVisible);
  if(!visible.length){vp.view={x:vp.w/2,y:vp.h/2,s:1}; if(viewportEdit)view=vp.view; draw(); log('VPORTFIT: empty model centered'); return;}
  const b=visible.map(bbox).reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)}));
  const bw=Math.max(1,b.maxx-b.minx),bh=Math.max(1,b.maxy-b.miny),pad=Math.max(4,Math.min(vp.w,vp.h)*.05);
  vp.view.s=Math.max(.001,Math.min(200,Math.min((vp.w-pad*2)/bw,(vp.h-pad*2)/bh)));
  vp.view.x=vp.w/2-((b.minx+b.maxx)/2)*vp.view.s;
  vp.view.y=vp.h/2-((b.miny+b.maxy)/2)*vp.view.s;
  if(viewportEdit)view=vp.view; draw(); log('VPORTFIT: model fitted inside viewport');
}

const ICAD_TABLE_V01={version:'iCAD TABLE Core v0.1',defaultCols:3,defaultRows:3};
function icadTableGridLines(o){if(!o||o.type!=='table'||!o.a||!o.b)return[];const cols=Math.max(1,Math.floor(Number(o.cols)||3)),rows=Math.max(1,Math.floor(Number(o.rows)||3)),minx=Math.min(o.a.x,o.b.x),maxx=Math.max(o.a.x,o.b.x),miny=Math.min(o.a.y,o.b.y),maxy=Math.max(o.a.y,o.b.y),out=[];for(let i=0;i<=cols;i++){const x=minx+(maxx-minx)*i/cols;out.push({type:'line',a:{x,y:miny},b:{x,y:maxy},layer:o.layer,color:o.color,lw:o.lw,linetype:o.linetype,tableSourceId:o.entityId||null})}for(let j=0;j<=rows;j++){const y=miny+(maxy-miny)*j/rows;out.push({type:'line',a:{x:minx,y},b:{x:maxx,y},layer:o.layer,color:o.color,lw:o.lw,linetype:o.linetype,tableSourceId:o.entityId||null})}return out}
function icadTableCreate(a,b,opts={}){if(!a||!b||![a.x,a.y,b.x,b.y].every(Number.isFinite)){log('TABLE: invalid point');return false}if(Math.abs(a.x-b.x)<=geometryTolerance||Math.abs(a.y-b.y)<=geometryTolerance){log('TABLE: table window must have non-zero width and height');return false}const lr=layerRecord(layers.current);if(lr?.locked||lr?.frozen){log(`TABLE: current layer ${layers.current} is ${lr.locked?'locked':'frozen'}`);return false}const arr=activeEditObjects();historyPrepare('TABLE');const o=applyDefaults({type:'table',tableVersion:1,tableMode:'WINDOW',a:cloneObj(a),b:cloneObj(b),cols:3,rows:3,cells:[],layer:layers.current,color:state.color,lw:state.lw,linetype:state.linetype,...(opts.paperSpace?{paperSpace:true,layout:layouts.current}:{})});arr.push(o);if(typeof v300EnsureStableIds==='function')v300EnsureStableIds(arr);selected.clear();selected.add(arr.length-1);lastCreatedIndex=arr.length-1;hoverIndex=-1;historyCommit();draw();log(`${opts.paperSpace?'LAYOUT ':''}TABLE placed · ${o.cols}x${o.rows}`);return true}
ICAD_TABLE_V01.gridLines=icadTableGridLines;ICAD_TABLE_V01.create=icadTableCreate;window.__iCAD_TABLE_V01__=ICAD_TABLE_V01;
function layoutPushObject(o){const arr=currentLayoutObjects();arr.push(applyDefaults({...o,paperSpace:true,layout:layouts.current,layer:o.layer||layers.current}));selected.clear();selected.add(arr.length-1);hoverIndex=-1;draw();return arr.length-1}
function cloneLayoutObject(o){return cloneObj(o)}
function paperDrawingObjectFromTemp(){return temp?cloneLayoutObject(temp):null}
function isLayoutDrawingMode(m){return ['LINE','XLINE','RECT','CIRCLE','DONUT','ELLIPSE','ELLIPSEARC','POLYGON','POINT','TEXT','MTEXT','TABLE','HATCH','GRADIENT','PLINE','SPLINE','REVISION','SKETCH'].includes(m)||isDimensionMode(m)}
function hitLayoutObject(p,tol=7/(layoutView.s||1)){
  const arr=currentLayoutObjects();
  for(let i=arr.length-1;i>=0;i--){const o=arr[i];if(!o||!isObjectVisible(o))continue;
    if(o.type==='line'){if(pointSegDist(p,o.a,o.b)<tol)return i}if(o.type==='xline'){const dx=o.b.x-o.a.x,dy=o.b.y-o.a.y,L=Math.hypot(dx,dy);if(L>geometryTolerance&&Math.abs((p.x-o.a.x)*dy-(p.y-o.a.y)*dx)/L<tol)return i}
    if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){for(let j=1;j<(o.pts||[]).length;j++){if(pointSegDist(p,o.pts[j-1],o.pts[j])<tol)return i}}
    if(o.type==='arc'){if(pointSegDist(p,o.a,o.m)<tol||pointSegDist(p,o.m,o.b)<tol)return i;let ad=arcData(o);if(ad&&Math.abs(dist(p,ad.c)-ad.r)<tol)return i}
    if(o.type==='rect'||o.type==='table'||o.type==='image'||o.type==='wipeout'||o.type==='block'){let b=bbox(o);if(p.x>=b.minx-tol&&p.x<=b.maxx+tol&&p.y>=b.miny-tol&&p.y<=b.maxy+tol)return i}
    if(o.type==='circle'&&Math.abs(dist(p,o.c)-o.r)<tol)return i;
    if(o.type==='ellipse'||o.type==='ellipsearc'){let v=Math.pow((p.x-o.c.x)/(o.rx||1),2)+Math.pow((p.y-o.c.y)/(o.ry||1),2);if(Math.abs(v-1)<tol/Math.max(1,Math.min(Math.abs(o.rx),Math.abs(o.ry))))return i}
    if((o.type==='text'||o.type==='mtext')&&dist(p,o.p)<tol*3)return i;
    if(o.type==='point'&&dist(p,o.p)<tol*1.5)return i;
    if((o.type==='dimension'||o.type==='leader'||o.type==='centermark')&&hitDimension(o,p,tol))return i;
  }
  return -1;
}
function drawLayoutObjects(){const arr=currentLayoutObjects();arr.forEach((o,i)=>drawObj(o,!viewportEdit&&(selected.has(i)||i===hoverIndex)));if(!viewportEdit&&temp)drawObj(temp,true);if(!viewportEdit)drawGhost();if(!viewportEdit)drawLayoutGrips()}
function drawLayoutGrips(){if(viewportEdit)return;const arr=currentLayoutObjects();for(const i of selected){const o=arr[i];if(!o||!isObjectVisible(o))continue;for(const g of layoutObjectGripPoints(o)){let s=layoutScr(g.p),d=document.createElement('div');d.className='grip';d.style.left=s.x+'px';d.style.top=s.y+'px';d.dataset.kind=g.kind||'';wrap.appendChild(d);d.style.display='block'}}}
function layoutObjectGripPoints(o){
  const pts=[];if(!o)return pts;
  const add=(p,kind,key,index)=>{if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))pts.push({p,kind,key,index})};
  if(o.type==='line'){add(o.a,'point','a');add(o.b,'point','b');add({x:(o.a.x+o.b.x)/2,y:(o.a.y+o.b.y)/2},'move')}
  else if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){(o.pts||[]).forEach((p,i)=>add(p,'vertex','pts',i))}
  else if(o.type==='arc'){add(o.a,'point','a');add(o.m,'point','m');add(o.b,'point','b')}
  else if(o.type==='rect'||o.type==='table'||o.type==='image'||o.type==='wipeout'){let b=bbox(o);add({x:b.minx,y:b.miny},'rect-tl');add({x:b.maxx,y:b.miny},'rect-tr');add({x:b.maxx,y:b.maxy},'rect-br');add({x:b.minx,y:b.maxy},'rect-bl');add({x:(b.minx+b.maxx)/2,y:(b.miny+b.maxy)/2},'move')}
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
  if(currentSpace!=='LAYOUT'||viewportEdit||!selected.size)return null;
  const arr=currentLayoutObjects(),tol=8/Math.max(.001,layoutView.s);
  for(const i of [...selected].reverse()){
    const o=arr[i];if(!o||!isObjectVisible(o)||isObjectLocked(o))continue;
    for(const g of layoutObjectGripPoints(o)){if(dist(p,g.p)<=tol)return {index:i,grip:g}}
  }
  return null;
}
function startLayoutGripDrag(hit,p){layoutGripDrag={index:hit.index,grip:hit.grip,start:cloneObj(p),original:cloneObj(currentLayoutObjects()[hit.index])};log(`GRIP: editing Layout object ${hit.index+1} (${hit.grip.kind})`)}
function updateLayoutGripDrag(p){
  if(!layoutGripDrag)return;const arr=currentLayoutObjects();let o=cloneObj(layoutGripDrag.original),g=layoutGripDrag.grip,dx=p.x-layoutGripDrag.start.x,dy=p.y-layoutGripDrag.start.y;
  if(g.kind==='move'){moveObj(o,dx,dy)}
  else if(g.kind==='point'&&g.key&&o[g.key]){o[g.key]=cloneObj(p)}
  else if(g.kind==='vertex'&&o.pts&&Number.isFinite(g.index)){o.pts[g.index]=cloneObj(p)}
  else if(String(g.kind).startsWith('rect-')){const b=bbox(layoutGripDrag.original);let minx=b.minx,miny=b.miny,maxx=b.maxx,maxy=b.maxy;if(g.kind==='rect-tl'){minx=p.x;miny=p.y}else if(g.kind==='rect-tr'){maxx=p.x;miny=p.y}else if(g.kind==='rect-br'){maxx=p.x;maxy=p.y}else if(g.kind==='rect-bl'){minx=p.x;maxy=p.y}o.a={x:minx,y:miny};o.b={x:maxx,y:maxy}}
  else if(g.kind==='radius'){o.r=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='radius1'){o.r1=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='radius2'){o.r2=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='ellipse-rx'){o.rx=p.x-o.c.x}
  else if(g.kind==='ellipse-ry'){o.ry=p.y-o.c.y}
  arr[layoutGripDrag.index]=o;
}

const gripInteractionConfig={visualPx:7,acquirePx:11,releasePx:15};
function hitModelGrip(p){
  if(!gripSettings.model||!selected.size)return null;
  const raw=snapMagnetState?.raw||p,arr=objects,tol=gripInteractionConfig.acquirePx/Math.max(.001,view.s),release=gripInteractionConfig.releasePx/Math.max(.001,view.s);let best=null,bd=tol;
  if(modelGripHover&&selected.has(modelGripHover.index)&&dist(raw,modelGripHover.grip.p)<=release)return {index:modelGripHover.index,grip:cloneObj(modelGripHover.grip),distance:dist(raw,modelGripHover.grip.p),held:true};
  for(const i of [...selected].reverse()){
    const o=arr[i];if(!o||!isObjectVisible(o)||isObjectLocked(o))continue;
    for(const g of v31GripPoints(o)){const d=dist(raw,g.p);if(d<=bd){bd=d;best={index:i,grip:g,distance:d}}}
  }
  return best;
}
function startModelGripDrag(hit,p){modelGripDrag={index:hit.index,grip:hit.grip,start:cloneObj(p),original:cloneObj(objects[hit.index])};log(`MGRIP: editing Model object ${hit.index+1} (${hit.grip.kind})`)}
function updateModelGripDrag(p){
  if(!modelGripDrag)return;let o=cloneObj(modelGripDrag.original),g=modelGripDrag.grip,dx=p.x-modelGripDrag.start.x,dy=p.y-modelGripDrag.start.y;
  if(g.kind==='move'){moveObj(o,dx,dy)}
  else if(g.kind==='point'&&g.key&&o[g.key]){o[g.key]=cloneObj(p)}
  else if(g.kind==='vertex'&&o.pts&&Number.isFinite(g.index)){o.pts[g.index]=cloneObj(p)}
  else if(String(g.kind).startsWith('rect-')){const b=bbox(modelGripDrag.original);let minx=b.minx,miny=b.miny,maxx=b.maxx,maxy=b.maxy;if(g.kind==='rect-tl'){minx=p.x;miny=p.y}else if(g.kind==='rect-tr'){maxx=p.x;miny=p.y}else if(g.kind==='rect-br'){maxx=p.x;maxy=p.y}else if(g.kind==='rect-bl'){minx=p.x;maxy=p.y}o.a={x:minx,y:miny};o.b={x:maxx,y:maxy}}
  else if(g.kind==='radius'){o.r=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='radius1'){o.r1=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='radius2'){o.r2=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='ellipse-rx'){o.rx=p.x-o.c.x}
  else if(g.kind==='ellipse-ry'){o.ry=p.y-o.c.y}
  objects[modelGripDrag.index]=o;
}
function modelGripQaStatus(){const modelSel=[...selected].filter(i=>objects[i]).length;log(`MODELGRIPQA V0.98: model grip editing ${gripSettings.model?'ON':'OFF'}, selected ${modelSel}, hot ${gripSettings.hot}px; drag blue grips in Model Space or MSPACE`)}

function hitViewportFrame(sx,sy,tol=6){
  if(currentSpace!=='LAYOUT'||viewportEdit)return -1;const lay=getActiveLayout();
  for(let i=lay.viewports.length-1;i>=0;i--){const r=viewportScreenRect(lay.viewports[i]);
    const inside=sx>=r.x-tol&&sx<=r.x+r.w+tol&&sy>=r.y-tol&&sy<=r.y+r.h+tol;
    const near=inside&&(Math.abs(sx-r.x)<=tol||Math.abs(sx-(r.x+r.w))<=tol||Math.abs(sy-r.y)<=tol||Math.abs(sy-(r.y+r.h))<=tol);
    if(near)return i;
  }return -1;
}
function viewportGripPoints(index=selectedViewportIndex){
  const lay=getActiveLayout(),vp=lay.viewports[index];if(!vp)return [];
  const r=viewportScreenRect(vp),mx=r.x+r.w/2,my=r.y+r.h/2;
  return [
   ['tl',r.x,r.y],['top',mx,r.y],['tr',r.x+r.w,r.y],['right',r.x+r.w,my],
   ['br',r.x+r.w,r.y+r.h],['bottom',mx,r.y+r.h],['bl',r.x,r.y+r.h],['left',r.x,my],
   ['move',mx,my]
  ].map(([kind,x,y])=>({kind,x,y}));
}
function drawViewportSelectionGrips(){
  if(currentSpace!=='LAYOUT'||viewportEdit||selectedViewportIndex<0)return;
  const lay=getActiveLayout();if(!lay.viewports[selectedViewportIndex])return;
  viewportGripPoints().forEach(g=>{const d=document.createElement('div');d.className='grip viewport-frame-grip'+(g.kind==='move'?' viewport-move-grip':'');d.style.left=g.x+'px';d.style.top=g.y+'px';d.dataset.kind=g.kind;wrap.appendChild(d);d.style.display='block'});
}
function hitViewportGrip(sx,sy){
  if(currentSpace!=='LAYOUT'||viewportEdit||selectedViewportIndex<0)return null;const tol=8;
  for(const g of viewportGripPoints(selectedViewportIndex))if(Math.hypot(sx-g.x,sy-g.y)<=tol)return {index:selectedViewportIndex,kind:g.kind};
  return null;
}
function startViewportGripDrag(hit){
  const lay=getActiveLayout();activeViewportIndex=hit.index;selectedViewportIndex=hit.index;
  const lp=layoutWrd(mouse.x,mouse.y);
  viewportGripDrag={index:hit.index,kind:hit.kind,start:cloneObj(lp),original:cloneObj(lay.viewports[hit.index])};
  viewportGripHot=true;draw();log(`VPGRIP: ${hit.kind} grip active — move pointer, click to accept, Esc to cancel`)
}
function commitViewportGripEdit(){
  if(!viewportGripDrag)return false;
  viewportGripDrag=null;viewportGripHot=false;historyCommit?.();draw();log('VPGRIP: viewport frame edit accepted');return true
}
function cancelViewportGripEdit(){
  if(!viewportGripDrag)return false;
  const lay=getActiveLayout(),d=viewportGripDrag;
  if(lay.viewports[d.index])Object.assign(lay.viewports[d.index],cloneObj(d.original));
  viewportGripDrag=null;viewportGripHot=false;historyRollback?.();draw();log('VPGRIP: viewport frame edit cancelled');return true
}
function updateViewportGripDrag(){
  if(!viewportGripDrag)return;const lay=getActiveLayout(),vp=lay.viewports[viewportGripDrag.index];if(!vp)return;const p=layoutWrd(mouse.x,mouse.y),o=viewportGripDrag.original,dx=p.x-viewportGripDrag.start.x,dy=p.y-viewportGripDrag.start.y,min=8;let x=o.x,y=o.y,w=o.w,h=o.h,k=viewportGripDrag.kind;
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
  if(mode==='CENTERMARK'){const i=hitLayoutObject(p),o=arr[i];if(i<0||!o||!['circle','arc'].includes(o.type)){log('CENTERMARK: select layout circle / arc');return}const ad=o.type==='arc'?arcData(o):null,c=o.type==='circle'?o.c:ad?.c,r=o.type==='circle'?o.r:ad?.r;if(!c){log('CENTERMARK: invalid arc');return}layoutPushObject({type:'centermark',c:cloneObj(c),r,color:state.color,lw:state.lw,linetype:state.linetype,layer:layers.current});log('CENTERMARK placed in Layout');return}
  if(mode==='DIMRADIUS'||mode==='DIMDIAMETER'){const i=hitLayoutObject(p),o=arr[i];if(i<0||!o||!['circle','arc'].includes(o.type)){log(`${mode}: select layout circle / arc`);return}const ad=o.type==='arc'?arcData(o):null,c=o.type==='circle'?o.c:ad?.c,r=o.type==='circle'?o.r:ad?.r;if(!c){log(`${mode}: invalid arc`);return}const pp={x:c.x+r*.92,y:c.y-r*.38};layoutPushObject({type:'dimension',dim:mode==='DIMDIAMETER'?'diameter':'radius',c:cloneObj(c),r,p:pp,color:state.color,lw:state.lw,linetype:state.linetype,size:state.textSize||22,layer:layers.current});log(`${mode} placed in Layout`);return}
  if(!dimPoints)dimPoints=[];dimPoints.push(cloneObj(p));
  if(mode==='DIMLINEAR'||mode==='DIMALIGNED'){if(dimPoints.length===1){log(`${mode}: specify second extension point`);return}if(dimPoints.length===2){log(`${mode}: specify dimension line location`);return}const a=dimPoints[0],b=dimPoints[1],q=dimPoints[2],axis=Math.abs(b.x-a.x)>=Math.abs(b.y-a.y)?'H':'V';layoutPushObject(makeDimObject(mode==='DIMLINEAR'?'linear':'aligned',a,b,q,{axis,paperSpace:true,layout:layouts.current}));dimPoints=null;temp=null;log(`${mode} placed in Layout`);return}
  if(mode==='DIMANGULAR'){if(dimPoints.length===1){log('DIMANGULAR: specify first arm point');return}if(dimPoints.length===2){log('DIMANGULAR: specify second arm point');return}const v=dimPoints[0],a=dimPoints[1],b=dimPoints[2],p3={x:v.x+(a.x-v.x+b.x-v.x)/2,y:v.y+(a.y-v.y+b.y-v.y)/2};layoutPushObject(makeDimObject('angle',a,b,p3,{v:cloneObj(v),a:cloneObj(a),b:cloneObj(b),paperSpace:true,layout:layouts.current}));dimPoints=null;temp=null;log('DIMANGULAR placed in Layout');return}
  if(mode==='LEADER'){if(dimPoints.length===1){log('LEADER: specify landing point');return}const txt=prompt('Leader text','NOTE')||'NOTE';layoutPushObject({type:'leader',a:cloneObj(dimPoints[0]),b:cloneObj(dimPoints[1]),text:txt,color:state.color,lw:state.lw,linetype:state.linetype,size:state.textSize||22,layer:layers.current});dimPoints=null;temp=null;log('LEADER placed in Layout');return}
}
function handleLayoutMouseDown(e,p){
  if(viewportEdit)return false;
  const arr=currentLayoutObjects();
  if(mode==='SELECT'){
    const li=hitLayoutObject(p);
    if(li>=0){selectedViewportIndex=-1;if(!e.shiftKey)selected.clear();addSelectionWithGroup(li);draw();log(`Layout object selected ${selected.size}. Paper Space annotation active`);return true}
    const vi=hitViewportFrame(mouse.x,mouse.y);
    if(vi>=0){activeViewportIndex=vi;selectedViewportIndex=vi;selected.clear();draw();log('Viewport frame selected. Drag grips to resize/move; double-click inside or type MSPACE to edit model');return true}
    if(!e.shiftKey){selected.clear();selectedViewportIndex=-1}draw();log('LAYOUT: paper space. Click viewport border to select frame; double-click inside / MSPACE edits model');return false;
  }
  if(mode==='ZOOMW')return false;
  if(isDimensionMode(mode)){layoutDimensionAtPoint(p);return true}
  if(['LINE','XLINE','RECT','CIRCLE','DONUT','ELLIPSE','ELLIPSEARC','POLYGON'].includes(mode)){
    if(!basePoint){basePoint=p;log('LAYOUT '+mode+': specify next point');return true}
    if(temp)layoutPushObject(temp);if(mode==='LINE')basePoint=temp?.b||p;else basePoint=null;temp=null;log('LAYOUT '+mode+' placed');return true
  }
  if(mode==='IMAGEATTACH'||mode==='IMAGE'){
    if(!bitmapPendingData){bitmapFile?.click();log('PAPERIMAGE: choose bitmap / logo');return true}
    if(!basePoint){basePoint=p;temp=null;log('PAPERIMAGE: specify opposite paper-space corner');return true}
    layoutPushObject({type:'image',a:cloneObj(basePoint),b:cloneObj(p),src:bitmapPendingData,name:bitmapPendingName||'paper image',opacity:bitmapDefaultOpacity,locked:false,color:state.color,lw:1,externalRef:true,fit:bitmapFitMode,naturalW:bitmapPendingNatural.w||0,naturalH:bitmapPendingNatural.h||0,layer:'REF'});
    basePoint=null;temp=null;log('PAPERIMAGE placed in Layout');return true
  }
  if(mode==='POINT'){layoutPushObject({type:'point',p,color:state.color,lw:state.lw,linetype:state.linetype});log('POINT placed in Layout');return true}
  if(mode==='MTEXT'){
    if(!basePoint){basePoint=cloneObj(p);temp=null;log('LAYOUT MTEXT: specify opposite corner [Height/Justify/Line spacing/Rotation/Style/Width]');return true}
    const a=cloneObj(basePoint),b=cloneObj(p),r=icadMTextWorldRect(a,b);basePoint=null;temp=null;if(Math.abs(a.x-b.x)<=geometryTolerance||Math.abs(a.y-b.y)<=geometryTolerance){log('LAYOUT MTEXT: text window must have non-zero width and height');return true}const lr=layerRecord(layers.current);if(lr?.locked||lr?.frozen){log(`LAYOUT MTEXT: current layer ${layers.current} is ${lr.locked?'locked':'frozen'}`);return true}const w=Math.max(20,r.maxx-r.minx),h=Math.max((state.textSize||22)*2,r.maxy-r.miny),rect={minx:r.minx,miny:r.miny,maxx:r.minx+w,maxy:r.miny+h};
    icadOpenMTextEditor(rect,{text:'',font:state.textFont||'Arial',size:state.textSize||22,align:state.textAlign||'left',lineSpacing:1.25,color:state.color,byLayer:true},fmt=>{historyPrepare('MTEXT');layoutPushObject({type:'mtext',p:{x:rect.minx,y:rect.miny+(fmt.size||22)},text:fmt.text,size:fmt.size,font:fmt.font,align:fmt.align,lineSpacing:fmt.lineSpacing,mtextWidth:w,bold:fmt.bold,italic:fmt.italic,underline:fmt.underline,color:fmt.color,lw:state.lw||1,linetype:state.linetype,layer:layers.current});if(typeof v300EnsureStableIds==='function')v300EnsureStableIds(currentLayoutObjects());historyCommit();draw();log('MTEXT placed in Layout')},()=>log('MTEXT cancelled'));return true
  }
  if(mode==='TEXT'){
    const t=prompt('Text','TEXT');if(t){layoutPushObject({type:'text',p,text:t,size:state.textSize||22,font:state.textFont||'Arial',align:state.textAlign||'left',color:state.color,lw:state.lw||1,linetype:state.linetype});log('TEXT placed in Layout')}return true
  }
  if(mode==='TABLE'){if(!basePoint){basePoint=p;log('LAYOUT TABLE: specify opposite corner');return true}else{const a=basePoint;basePoint=null;icadTableCreate(a,p,{paperSpace:true});return true}}
  if(mode==='BOUNDARY'||mode==='HATCH'||mode==='GRADIENT'){const i=hitLayoutObject(p);if(i>-1){selected.clear();selected.add(i);if(mode==='BOUNDARY'&&window.__iCAD_P1__?.makeBoundary){const n=window.__iCAD_P1__.makeBoundary('SELECTED');if(n>0)log('BOUNDARY created in Layout');else log('BOUNDARY: selected Layout object must form a valid closed boundary')}else if(mode==='HATCH'&&window.__iCAD_P1__?.applyHatch){const n=window.__iCAD_P1__.applyHatch();if(n>0)log('HATCH created in Layout');else log('HATCH: selected Layout object must form a valid closed boundary')}else if(mode==='GRADIENT'&&window.__iCAD_P1__?.applyGradient){const n=window.__iCAD_P1__.applyGradient();if(n>0)log('GRADIENT created in Layout');else log('GRADIENT: selected Layout object must form a valid closed boundary')}else log(mode+': drafting boundary/fill authority unavailable')}else log(mode+': select layout closed object');return true}
  if(mode==='ERASE'){eraseSelectHit(hitLayoutObject(p));return true}
  if(mode==='MOVE'||mode==='COPY'||mode==='STRETCH'){
    if(!selected.size){let i=hitLayoutObject(p);if(i>-1){selected.add(i);draw();log(mode+': specify base point for Layout object')}else log(mode+': select Layout object first');return true}
    if(!opBase){opBase=p;ghost=null;log(mode+': specify second point');return true}
    let dx=p.x-opBase.x,dy=p.y-opBase.y;if(mode==='MOVE'||mode==='STRETCH'){selected.forEach(i=>moveObj(arr[i],dx,dy));log(mode+' Layout done')}else{let added=[];selected.forEach(i=>{let o=cloneLayoutObject(arr[i]);moveObj(o,dx,dy);arr.push(o);added.push(arr.length-1)});selected.clear();added.forEach(i=>selected.add(i));log('COPY Layout done')}opBase=null;ghost=null;draw();return true
  }
  if(mode==='ROTATE'||mode==='SCALE'){
    if(!selected.size){let i=hitLayoutObject(p);if(i>-1){selected.add(i);draw();log(mode+': specify base point for Layout object')}else log(mode+': select Layout object first');return true}
    if(!opBase){opBase=p;ghost=null;log(mode+': specify action point');return true}
    if(mode==='ROTATE'){let ang=Math.atan2(p.y-opBase.y,p.x-opBase.x);selected.forEach(i=>{arr[i]=rotateObj(arr[i],opBase,ang)});log('ROTATE Layout done')}
    else{let f=Math.max(.05,dist(opBase,p)/(grid*3));selected.forEach(i=>{arr[i]=scaleObj(arr[i],opBase,f)});log('SCALE Layout done '+f.toFixed(2))}
    opBase=null;ghost=null;draw();return true
  }
  if(mode==='MATCHPROP'){let i=hitLayoutObject(p);if(i<0){log('MATCHPROP: select Layout source or target');return true}if(matchSource===null){matchSource=i;selected.clear();selected.add(i);draw();log('MATCHPROP: select Layout target object')}else{copyProps(arr[matchSource],arr[i]);selected.clear();selected.add(i);matchSource=null;draw();log('MATCHPROP Layout done')}return true}
  if(['OFFSET','TRIM','EXTEND','JOIN','BREAK','BREAKPOINT'].includes(mode)){log('LAYOUT: this geometry edit remains Model-space only. Use MSPACE for model geometry.');return true}
  return false;
}


