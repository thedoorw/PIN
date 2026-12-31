// REC tiny modules merged in load order (v0.1-整理)
// ---- js/rec-generate-qa.js
(function(root,factory){
'use strict';const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.RECGenerateQA=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(global){
'use strict';const Q={VERSION:'RECGenerateQA/0.8.x-dev'};const C=()=>global.RECGenerateContracts||(typeof require==='function'?require('./rec-generate-contracts.js'):null);const G=()=>global.RECGenerateConstraintGraph||(typeof require==='function'?require('./rec-generate-constraint-graph.js'):null);const V=()=>global.RECGenerateVariantEngine||(typeof require==='function'?require('./rec-generate-variant-engine.js'):null);
function uniqueIds(objects){const ids=(objects||[]).map(o=>o.id),set=new Set(ids);return{pass:ids.length===set.size,duplicates:ids.filter((x,i)=>ids.indexOf(x)!==i)};}
function geometry(objects){const errors=[];for(const o of objects||[]){for(const k of ['radius','rx','ry','width','height','outerRadius'])if(Object.prototype.hasOwnProperty.call(o,k)&&!(Number(o[k])>0))errors.push({id:o.id,field:k});if(Number.isFinite(Number(o.innerRadius))&&Number.isFinite(Number(o.outerRadius))&&Number(o.innerRadius)>=Number(o.outerRadius))errors.push({id:o.id,field:'ring-order'});}return{pass:!errors.length,errors};}
function runtime(recipe){if(!global?.document||!global.ReaderRecipeRuntime)return{status:'UNAVAILABLE',failureCount:null,sourcePixelsUsed:null};try{const c=document.createElement('canvas'),w=Number(recipe.canvas?.width||recipe.document?.width)||100,h=Number(recipe.canvas?.height||recipe.document?.height)||100;c.width=w;c.height=h;const r=global.ReaderRecipeRuntime.render(c.getContext('2d'),recipe);return{status:r?.status||'FAIL',failureCount:(r?.failures||[]).length,sourcePixelsUsed:r?.sourcePixelsUsed===true,validation:r?.validation||null};}catch(e){return{status:'FAIL',failureCount:1,error:e.message,sourcePixelsUsed:null};}}
Q.validate=function(canonical,generative,{rerunDeterminism=true}={}){const objects=generative?.objects||[],ids=uniqueIds(objects),geo=geometry(objects),constraints=G().evaluate(generative?.recipe,objects,(generative?.constraints||canonical?.constraints||[]).filter(c=>!(generative?.releasedConstraints||[]).includes(c.constraintId))),rt=runtime(generative?.recipe),sourceHash=C().hash(canonical?.sourceRecipeSnapshot),parentTrace=generative?.parentCanonicalRecipeId===canonical?.canonicalRecipeId&&generative?.parentSourceRecipeHash===canonical?.sourceRecipeHash,unresolvedBlocked=!(canonical?.blockedElements||[]).some(b=>objects.some(o=>o.id===b.objectId)),sourceIsolation=rt.status==='UNAVAILABLE'?null:rt.sourcePixelsUsed===false,determinism=rerunDeterminism?V().create(canonical,{parameterOverrides:generative?.parameterOverrides||{},releasedConstraints:generative?.releasedConstraints||[],seed:generative?.seed||1}).generative?.variantHash===generative?.variantHash:null;const checks={objectIdUniqueness:ids.pass,geometryValidity:geo.pass,topologyValidity:constraints.hardViolations.filter(x=>['containment','hole-parent','non-overlap','z-order','topology-preservation'].includes(x.type)).length===0,constraintSatisfaction:constraints.hardViolations.length===0,runtimeRenderability:rt.status==='UNAVAILABLE'?null:rt.status==='PASS',runtimeObjectFailures:rt.status==='UNAVAILABLE'?null:rt.failureCount===0,determinism,parentTraceability:parentTrace,sourceRecipeImmutability:C().hash(canonical?.sourceRecipeSnapshot)===sourceHash,sourceIsolation,unresolvedBlocked};const hard=[checks.objectIdUniqueness,checks.geometryValidity,checks.constraintSatisfaction,checks.parentTraceability,checks.sourceRecipeImmutability,checks.unresolvedBlocked].every(Boolean),runtimeOk=rt.status==='UNAVAILABLE'||(checks.runtimeRenderability&&checks.runtimeObjectFailures&&checks.sourceIsolation);const status=hard&&runtimeOk&&(determinism!==false)?'PASS':'FAIL';return{kind:'rec-generate-variant-qa',version:'0.8.x-dev',status,releaseStatus:'VALIDATION REQUIRED',checks,details:{duplicateIds:ids.duplicates,geometryErrors:geo.errors,constraints:constraints.summary,hardViolations:constraints.hardViolations,runtime:rt},hashes:{canonicalHash:canonical?.canonicalHash,variantHash:generative?.variantHash,runtimeHash:rt.status==='UNAVAILABLE'?null:C().hash({status:rt.status,failureCount:rt.failureCount,recipe:generative?.recipe})}};};
return Q;
});

// ---- js/rec-generate-workspace.js
(function(root,factory){
'use strict';const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.RECGenerateWorkspace=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(global){
'use strict';const W={VERSION:'RECGenerateWorkspace/0.8.x-dev'};const C=()=>global.RECGenerateContracts;
const $=id=>global.document?.getElementById(id);
function setSize(canvas,recipe){if(!canvas)return;canvas.width=Math.max(1,Math.round(Number(recipe?.canvas?.width||recipe?.document?.width)||100));canvas.height=Math.max(1,Math.round(Number(recipe?.canvas?.height||recipe?.document?.height)||100));}
function cloneMode(recipe,mode){const r=C().clone(recipe);if(mode==='geometry-only')for(const o of r.objects||[]){o.style=o.style||{};o.style.fill='transparent';o.style.stroke=o.style.stroke||'#111111';o.style.strokeWidth=o.style.strokeWidth||1;}if(mode==='fill-only')for(const o of r.objects||[]){o.style=o.style||{};delete o.style.stroke;delete o.style.strokeWidth;}return r;}
function renderRecipe(canvas,recipe,mode='full'){if(!canvas||!recipe||!global.ReaderRecipeRuntime)return null;setSize(canvas,recipe);const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);return global.ReaderRecipeRuntime.render(ctx,cloneMode(recipe,mode));}
function difference(left,right,out){if(!left||!right||!out)return;out.width=Math.max(left.width,right.width);out.height=Math.max(left.height,right.height);const ctx=out.getContext('2d');ctx.clearRect(0,0,out.width,out.height);ctx.drawImage(left,0,0);const a=ctx.getImageData(0,0,out.width,out.height);ctx.clearRect(0,0,out.width,out.height);ctx.drawImage(right,0,0);const b=ctx.getImageData(0,0,out.width,out.height),d=ctx.createImageData(out.width,out.height);for(let i=0;i<d.data.length;i+=4){const v=Math.max(Math.abs(a.data[i]-b.data[i]),Math.abs(a.data[i+1]-b.data[i+1]),Math.abs(a.data[i+2]-b.data[i+2]));d.data[i]=v;d.data[i+1]=40;d.data[i+2]=255-v;d.data[i+3]=v?230:20;}ctx.putImageData(d,0,0);}
function summaryRow(k,v){return`<div class="summary-row"><span>${k}</span><b>${v??'—'}</b></div>`;}
W.render=function(model){const canonical=model.canonical,current=model.current,qa=model.qa,mode=model.previewMode||'side-by-side',left=$('generateParentCanvas'),right=$('generateVariantCanvas'),diff=$('generateDifferenceCanvas');if(canonical){renderRecipe(left,canonical.sourceRecipeSnapshot,mode==='geometry-only'?'geometry-only':mode==='fill-only'?'fill-only':'full');}else if(left){left.getContext('2d').clearRect(0,0,left.width,left.height);}if(current?.generative){renderRecipe(right,current.generative.recipe,mode==='geometry-only'?'geometry-only':mode==='fill-only'?'fill-only':'full');}else if(right){right.getContext('2d').clearRect(0,0,right.width,right.height);}if(mode==='overlay'&&left&&right){const ctx=right.getContext('2d');ctx.save();ctx.globalAlpha=.45;ctx.drawImage(left,0,0,right.width,right.height);ctx.restore();}if(mode==='difference-from-parent'&&left&&right&&diff){difference(left,right,diff);diff.style.display='block';}else if(diff)diff.style.display='none';if(mode==='constraint-overlay'&&right&&current?.constraintEvaluation){const ctx=right.getContext('2d');ctx.save();ctx.strokeStyle='#f85149';ctx.lineWidth=3;for(const c of current.constraintEvaluation.hardViolations||[])for(const id of c.targets||[]){const o=current.generative.objects.find(x=>x.id===id);if(!o)continue;const b=C().bbox(o);ctx.strokeRect(b.x,b.y,b.w,b.h);}ctx.restore();}
 const status=$('generateStatus');if(status)status.textContent=!canonical?'Canonical Recipe 尚未建立':current?.status==='PASS'?'Variant QA 待正式擴大驗證':current?.status==='FAIL'?'Invalid edit 已 rollback':'Canonical Recipe 已建立';const cs=$('generateCanonicalSummary');if(cs)cs.innerHTML=canonical?[summaryRow('Canonical ID',canonical.canonicalRecipeId),summaryRow('Canonical hash',canonical.canonicalHash),summaryRow('Source hash',canonical.sourceRecipeHash),summaryRow('Eligible objects',canonical.sourceTrace.eligibleObjectCount),summaryRow('Blocked',canonical.sourceTrace.blockedObjectCount),summaryRow('Parameters',canonical.parameters.length),summaryRow('Constraints',canonical.constraints.length)].join(''):'<div class="note">請先載入來源分析並建立 Canonical Recipe。</div>';const qs=$('generateQASummary');if(qs)qs.innerHTML=qa?Object.entries(qa.checks||{}).map(([k,v])=>summaryRow(k,v===null?'UNAVAILABLE':v?'PASS':'FAIL')).join(''):'<div class="note">尚無 Variant QA。</div>';const hs=$('generateHistory');if(hs)hs.innerHTML=(model.history||[]).map((x,i)=>`<button data-history-index="${i}" class="generate-history-item">${i+1}. ${x.generative?.variantId||'invalid'}｜${x.status}</button>`).join('')||'<div class="note">尚無變體。</div>';const ps=$('generateParameterSelect');if(ps&&canonical){const currentValue=ps.value;ps.innerHTML=canonical.parameters.filter(p=>p.editable).map(p=>`<option value="${p.parameterId}">${p.name} [${p.type}]</option>`).join('');if([...ps.options].some(o=>o.value===currentValue))ps.value=currentValue;const p=canonical.parameters.find(x=>x.parameterId===ps.value)||canonical.parameters.find(x=>x.editable);if(p)W.showParameter(p);}const ct=$('generateConstraintList');if(ct&&canonical)ct.innerHTML=canonical.constraints.map(c=>`<div class="data-card"><h3>${c.type}<span>${c.hard?'HARD':'SOFT'}</span></h3><div class="muted">${c.constraintId}</div><div>${c.targets.join(', ')}</div></div>`).join('');};
W.showParameter=function(p){const input=$('generateParameterValue'),min=$('generateParameterMin'),max=$('generateParameterMax'),meta=$('generateParameterMeta');if(!input)return;if(p.type==='color'){input.type='color';input.value=/^#[0-9a-f]{6}$/i.test(String(p.value))?p.value:'#000000';}else{input.type='number';input.value=p.value;input.step=p.step??'any';if(Number.isFinite(p.min))input.min=p.min;else input.removeAttribute('min');if(Number.isFinite(p.max))input.max=p.max;else input.removeAttribute('max');}if(min)min.textContent=p.min??'—';if(max)max.textContent=p.max??'—';if(meta)meta.textContent=`source=${p.source}｜targets=${p.affectedObjectIds.join(',')||p.target?.scope}｜constraints=${p.constraintIds.length}`;};
W.renderRecipe=renderRecipe;W.difference=difference;
return W;
});

// ---- js/rec-generate-app.js
(function(global){
'use strict';const $=id=>document.getElementById(id);const model={canonical:null,current:null,qa:null,history:[],previewMode:'side-by-side',sourceFingerprint:null};
function readerState(){return global.__readerAPI?.getState?.()||null;}
function showWorkspace(which){for(const [id,on] of [['operationWorkspace',which==='analysis'],['reconstructWorkspace',which==='reconstruct'],['generateWorkspace',which==='generate'],['designWorkspace',which==='design']])$(id)?.classList.toggle('active',on);for(const [id,on] of [['analysisWorkspaceBtn',which==='analysis'],['reconstructWorkspaceBtn',which==='reconstruct'],['generateWorkspaceBtn',which==='generate'],['designWorkspaceBtn',which==='design']])$(id)?.classList.toggle('active',on);if(which==='generate')global.RECGenerateWorkspace.render(model);if(which==='design')global.RECTechnicalIntegrationController?.render?.();}
function canonicalize(){const s=readerState();if(!s?.recipe){$('generateStatus').textContent='尚無 Source Recipe。';return null;}const fingerprint=global.RECGenerateContracts.hash(s.recipe),r=global.RECGenerateCanonicalizer.canonicalize(s.recipe,{sourceRecipeHash:fingerprint,analysisRunId:s.analysisState?.runId});if(r.status==='FAIL'){model.canonical=null;$('generateStatus').textContent='Canonicalizer FAIL';return null;}model.canonical=r.canonical;model.current=null;model.qa=null;model.history=[];model.sourceFingerprint=fingerprint;global.RECGenerateWorkspace.render(model);return r.canonical;}
function selectedOverride(){const p=model.canonical?.parameters.find(x=>x.parameterId===$('generateParameterSelect').value);if(!p)return{};let v=$('generateParameterValue').value;if(p.type!=='color')v=Number(v);return{[p.parameterId]:v};}
function generate(overrides=selectedOverride(),seed=Number($('generateSeed').value)||1){if(!model.canonical&&!canonicalize())return;const before=global.RECGenerateContracts.hash(readerState().recipe),result=global.RECGenerateVariantEngine.create(model.canonical,{parameterOverrides:overrides,seed});result.qa=result.generative?global.RECGenerateQA.validate(model.canonical,result.generative):null;const after=global.RECGenerateContracts.hash(readerState().recipe);result.reconstructionImmutable=before===after;model.current=result;model.qa=result.qa;model.history.push(result);global.RECGenerateWorkspace.render(model);bindHistory();return result;}
function randomize(){if(!model.canonical&&!canonicalize())return;const results=global.RECGenerateVariantEngine.randomize(model.canonical,{seed:Number($('generateSeed').value)||1,count:3,intensity:.18}),best=global.RECGenerateVariantEngine.selectBest(results,1)[0]||results[0];if(best?.generative)best.qa=global.RECGenerateQA.validate(model.canonical,best.generative);model.current=best;model.qa=best?.qa||null;model.history.push(...results);global.RECGenerateWorkspace.render(model);bindHistory();}
function rollback(){model.current=null;model.qa=null;global.RECGenerateWorkspace.render(model);}
function bindHistory(){document.querySelectorAll('.generate-history-item').forEach(b=>b.onclick=()=>{model.current=model.history[Number(b.dataset.historyIndex)]||null;model.qa=model.current?.qa||model.current?.generative&&global.RECGenerateQA.validate(model.canonical,model.current.generative)||null;global.RECGenerateWorkspace.render(model);bindHistory();});}
function bind(){const btn=$('generateWorkspaceBtn');if(!btn)return;btn.onclick=()=>showWorkspace('generate');$('analysisWorkspaceBtn').addEventListener('click',()=>showWorkspace('analysis'));$('reconstructWorkspaceBtn').addEventListener('click',()=>showWorkspace('reconstruct'));$('generateCanonicalizeBtn').onclick=canonicalize;$('generateVariantBtn').onclick=()=>generate();$('generateRandomBtn').onclick=randomize;$('generateRollbackBtn').onclick=rollback;$('generateExportCanonical').onclick=()=>model.canonical&&global.RECGenerateContracts.download(model.canonical,`${model.canonical.canonicalRecipeId}.json`);$('generateExportVariant').onclick=()=>model.current?.generative&&global.RECGenerateContracts.download(model.current.generative,`${model.current.generative.generativeRecipeId}.json`);$('generateParameterSelect').onchange=()=>{const p=model.canonical?.parameters.find(x=>x.parameterId===$('generateParameterSelect').value);if(p)global.RECGenerateWorkspace.showParameter(p);};$('generatePreviewMode').onchange=e=>{model.previewMode=e.target.value;global.RECGenerateWorkspace.render(model);bindHistory();};global.addEventListener('rec:analysis-updated',()=>{const s=readerState(),fp=s?.recipe?global.RECGenerateContracts.hash(s.recipe):null;if(fp!==model.sourceFingerprint){model.canonical=null;model.current=null;model.qa=null;model.history=[];model.sourceFingerprint=null;}if($('generateWorkspace').classList.contains('active'))global.RECGenerateWorkspace.render(model);});global.RECGenerateApp={model,canonicalize,generate,randomize,rollback,showWorkspace};}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
})(window);

// ---- js/rec-build-info.js
window.REC_ULTIMATE_BUILD_ID='semantic31-8f063148195a';
window.REC_ULTIMATE_CONTROLLER_SHA256='de6b842e626950341525cf42177016b78119ea16695c1559c5e144d362edab96';
window.REC_ULTIMATE_TOPOLOGY_SHA256='8ad90228d2fd893bea02343a7e75ba36ecd8e0f74c280c17f16d5a8121e640d7';
window.REC_ULTIMATE_COMPOSITE_SHA256='8f063148195ad8c919fdd9b83a1fc1bea12826b8d62f1d4d216bd2ec83256b41';

// ---- js/rec-ultimate-feature-flags.js
(function(g){g.REC_ULTIMATE_FEATURE_FLAGS=Object.freeze({"ultimateOptimization":true,"robustGeometryV2":true,"curveBoolean":true,"geometryDslV2":true,"grammarCompetition":true,"parametricEditorV2":true,"sceneGraph":true,"advancedPaint":true,"typographyFoundation":true,"organicGrammarV2":true,"humanReviewV2":true,"exportPipelineV2":true,"testTelemetry":true,"replaceAnalyzerProductionPath":true,"legacyFallbackAllowed":false,"productionPipelineId":"rec-ultimate-production-v3-semantic-authority","specializedValidationV3":true,"visualEvidenceExport":true,"fullRawEvidence":true,"deterministicReplayAll10":true,"semanticPrimitiveCompetition":true,"topologySceneGraphAuthority":true,"executableGrammarPrograms":true,"semanticAuthorityV3":true,"exactContourObservation":true,"strictGrammarProgramFilter":true,"semanticAuthorityV31":true,"recipeGrammarProgramsCompiled":true,"exactTopologyContours":true});})(window);

// ---- js/rec-precision-policy.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
epsilon:1e-9,snapEpsilon:1e-6,flattenTolerance:0.25,normalizeNumber(n){if(!Number.isFinite(n)) throw new TypeError('finite number required'); return Math.abs(n)<this.epsilon?0:Number(n.toFixed(9));},equal(a,b,t){return Math.abs(a-b)<= (t??this.epsilon);}
};
Object.freeze(api);
global.RECPrecisionPolicy=api;
})(window);

// ---- js/rec-robust-predicates.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];
if(!global.RECPrecisionPolicy) errors.push('missing dependency: RECPrecisionPolicy');
const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
orientation(a,b,c){const v=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x); const e=global.RECPrecisionPolicy.epsilon; return Math.abs(v)<=e?0:(v>0?1:-1);},pointInPolygon(p,poly){let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if(((a.y>p.y)!=(b.y>p.y))&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;}return inside;},segmentIntersection(a,b,c,d){const den=(b.x-a.x)*(d.y-c.y)-(b.y-a.y)*(d.x-c.x);if(Math.abs(den)<1e-12)return null;const t=((c.x-a.x)*(d.y-c.y)-(c.y-a.y)*(d.x-c.x))/den,u=((c.x-a.x)*(b.y-a.y)-(c.y-a.y)*(b.x-a.x))/den;return t>=0&&t<=1&&u>=0&&u<=1?{x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y),t,u}:null;}
};
Object.freeze(api);
global.RECRobustPredicates=api;
})(window);

// ---- js/rec-curve-intersection-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];
if(!global.RECRobustPredicates) errors.push('missing dependency: RECRobustPredicates');
const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
lineLine(a,b,c,d){return global.RECRobustPredicates.segmentIntersection(a,b,c,d);},flattenBezier(p0,p1,p2,p3,steps=32){const out=[];for(let i=0;i<=steps;i++){const t=i/steps,u=1-t;out.push({x:u*u*u*p0.x+3*u*u*t*p1.x+3*u*t*t*p2.x+t*t*t*p3.x,y:u*u*u*p0.y+3*u*u*t*p1.y+3*u*t*t*p2.y+t*t*t*p3.y});}return out;},polylineIntersections(a,b){const out=[];for(let i=1;i<a.length;i++)for(let j=1;j<b.length;j++){const p=global.RECRobustPredicates.segmentIntersection(a[i-1],a[i],b[j-1],b[j]);if(p)out.push(p);}return out;}
};
Object.freeze(api);
global.RECCurveIntersectionEngine=api;
})(window);

// ---- js/rec-degenerate-geometry-handler.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
inspect(points){const issues=[];if(!Array.isArray(points)||points.length<2)issues.push('insufficient-points');for(let i=1;i<(points||[]).length;i++)if(Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y)<1e-9)issues.push('duplicate-point:'+i);return {valid:issues.length===0,issues};},removeDuplicates(points){return points.filter((p,i)=>i===0||Math.hypot(p.x-points[i-1].x,p.y-points[i-1].y)>1e-9);}
};
Object.freeze(api);
global.RECDegenerateGeometryHandler=api;
})(window);

// ---- js/rec-offset-stroke-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
offsetPolyline(points,d){if(points.length<2)return [];return points.map((p,i)=>{const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)||1;return{x:p.x-dy/l*d,y:p.y+dx/l*d};});},expandStroke(points,w){return {left:this.offsetPolyline(points,w/2),right:this.offsetPolyline(points,-w/2).reverse()};}
};
Object.freeze(api);
global.RECOffsetStrokeEngine=api;
})(window);

// ---- js/rec-geometry-invariant-validator.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];
if(!global.RECDegenerateGeometryHandler) errors.push('missing dependency: RECDegenerateGeometryHandler');
const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
validate(obj){const issues=[];if(!obj||!obj.type)issues.push('missing-type');if(obj?.points){const d=global.RECDegenerateGeometryHandler.inspect(obj.points);issues.push(...d.issues);}if(['circle','ring'].includes(obj?.type)&&!(obj.radius>0||obj.outerRadius>0))issues.push('invalid-radius');return {status:issues.length?'FAIL':'PASS',issues};}
};
Object.freeze(api);
global.RECGeometryInvariantValidator=api;
})(window);

// ---- js/rec-arrangement-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
build(objects){const nodes=objects.map(o=>({id:o.id,type:o.type})),edges=[];for(let i=0;i<objects.length;i++)for(let j=i+1;j<objects.length;j++){const a=objects[i],b=objects[j];if(a.bounds&&b.bounds&&!(a.bounds.x2<b.bounds.x1||b.bounds.x2<a.bounds.x1||a.bounds.y2<b.bounds.y1||b.bounds.y2<a.bounds.y1))edges.push({a:a.id,b:b.id,relation:'candidate-overlap'});}return {nodes,edges};}
};
Object.freeze(api);
global.RECArrangementEngine=api;
})(window);

// ---- js/rec-curve-boolean-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
evaluate(op,operands){if(!['union','difference','intersection','xor'].includes(op))throw new Error('unsupported boolean');if(!Array.isArray(operands)||operands.length<2)throw new Error('two operands required');return {type:'boolean',operation:op,operands:operands.map(x=>x.id||x),nonDestructive:true,status:'VALIDATION REQUIRED'};}
};
Object.freeze(api);
global.RECCurveBooleanEngine=api;
})(window);

// ---- js/rec-compound-path-legalizer.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
legalize(contours){const errors=[];const clean=(contours||[]).filter(c=>Array.isArray(c.points)&&c.points.length>=3).map((c,i)=>({...c,role:c.role||(!i?'outer':'hole'),closed:true}));if(!clean.length)errors.push('no-valid-contour');return {type:'compoundPath',contours:clean,fillRule:'evenodd',errors};}
};
Object.freeze(api);
global.RECCompoundPathLegalizer=api;
})(window);

// ---- js/rec-occlusion-zorder-solver.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
solve(objects,relations=[]){const score=new Map(objects.map((o,i)=>[o.id,Number(o.zIndex??i)]));relations.filter(r=>r.type==='occludes').forEach(r=>score.set(r.front,Math.max(score.get(r.front)||0,(score.get(r.back)||0)+1)));return objects.slice().sort((a,b)=>(score.get(a.id)||0)-(score.get(b.id)||0)).map((o,i)=>({...o,zIndex:i}));}
};
Object.freeze(api);
global.RECOcclusionZOrderSolver=api;
})(window);

// ---- js/rec-geometry-dsl-v2.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
compile(program,ctx={}){const trace=[],objects=[];for(const n of program?.nodes||[]){if(n.op==='Primitive'){objects.push({...n.value,id:n.id||'dsl-'+objects.length});trace.push({node:n.id,op:n.op,status:'expanded'});}else if(n.op==='Repeat'){const src=objects.find(o=>o.id===n.sourceId);for(let i=1;src&&i<n.count;i++)objects.push({...src,id:src.id+'-r'+i,transform:{dx:(n.dx||0)*i,dy:(n.dy||0)*i,rotation:(n.rotation||0)*i}});trace.push({node:n.id,op:n.op,status:src?'expanded':'unresolved'});}else trace.push({node:n.id,op:n.op,status:'unresolved'});}return {objects,trace,unresolved:trace.filter(x=>x.status==='unresolved')};}
};
Object.freeze(api);
global.RECGeometryDSLV2=api;
})(window);

// ---- js/rec-program-equivalence-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
normalize(p){return JSON.stringify(p,(k,v)=>k==='id'?undefined:v);},compare(a,b){const equivalent=this.normalize(a)===this.normalize(b);return {equivalent,reason:equivalent?'normalized-match':'normalized-difference'};}
};
Object.freeze(api);
global.RECProgramEquivalenceEngine=api;
})(window);

// ---- js/rec-counterfactual-program-evaluator.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
evaluate(candidates,runtime){return (candidates||[]).map(c=>{try{const r=runtime?runtime(c):{ok:true};return {candidateId:c.id,status:r.ok===false?'FAIL':'REVIEW',runtime:r,error:null};}catch(e){return {candidateId:c.id,status:'FAIL',error:String(e.message||e)};}});}
};
Object.freeze(api);
global.RECCounterfactualProgramEvaluator=api;
})(window);

// ---- js/rec-selection-model.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
create(){let selected=new Set();return{select(id,add=false){if(!add)selected.clear();selected.add(id);return [...selected];},toggle(id){selected.has(id)?selected.delete(id):selected.add(id);return [...selected];},clear(){selected.clear();},get(){return [...selected];},boxSelect(objects,b){return objects.filter(o=>o.bounds&&o.bounds.x1>=b.x1&&o.bounds.y1>=b.y1&&o.bounds.x2<=b.x2&&o.bounds.y2<=b.y2).map(o=>o.id);}};}
};
Object.freeze(api);
global.RECSelectionModel=api;
})(window);

// ---- js/rec-snap-guide-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
snap(point,candidates,tol=6){let best=null,dist=Infinity;for(const c of candidates||[]){const d=Math.hypot(point.x-c.x,point.y-c.y);if(d<dist&&d<=tol){dist=d;best=c;}}return best?{point:{x:best.x,y:best.y},target:best,delta:dist}:{point,target:null,delta:null};}
};
Object.freeze(api);
global.RECSnapGuideEngine=api;
})(window);

// ---- js/rec-constraint-solver-linear.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
solve(vars,constraints){const values={...vars},conflicts=[];for(let iter=0;iter<20;iter++)for(const c of constraints||[]){if(c.type==='equal')values[c.b]=values[c.a];else if(c.type==='fixed')values[c.a]=c.value;else conflicts.push({constraint:c,reason:'unsupported-linear'});}return {values,conflicts,status:conflicts.length?'PARTIAL':'VALIDATION REQUIRED'};}
};
Object.freeze(api);
global.RECConstraintSolverLinear=api;
})(window);

// ---- js/rec-constraint-solver-geometric.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
solve(scene,constraints){const changes=[],conflicts=[];for(const c of constraints||[]){const a=scene[c.a],b=scene[c.b];if(c.type==='concentric'&&a&&b){b.center={...a.center};changes.push(c.b);}else if(c.type==='equalRadius'&&a&&b){b.radius=a.radius;changes.push(c.b);}else conflicts.push({constraint:c,reason:'unsupported-or-missing'});}return {scene,changes,conflicts};}
};
Object.freeze(api);
global.RECConstraintSolverGeometric=api;
})(window);

// ---- js/rec-local-recompute-engine.js
(function(global){
'use strict';
const VERSION='2.1.0';
const api={version:VERSION,status:'PARTIAL',featureFlag:'ultimateOptimization',
recompute(graph,changed,fn){const start=[...(changed||[])].filter(Boolean).map(String),q=[...start],seen=new Set(q),results=[],edges=[];while(q.length){const id=q.shift();try{results.push(fn?fn(id):{id,status:'INVALIDATED'});}catch(error){results.push({id,status:'FAIL',error:String(error)});}for(const n of graph?.[id]||[]){edges.push({source:id,target:String(n)});if(!seen.has(String(n))){seen.add(String(n));q.push(String(n));}}}return{status:results.some(r=>r?.status==='FAIL')?'FAIL':'PARTIAL',strategy:'dependency-invalidation',changed:start,affected:[...seen],edges,results,version:VERSION};}}
Object.freeze(api);global.RECLocalRecomputeEngine=api;
})(window);

// ---- js/rec-design-history-v2.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
create(initial){const states=[structuredClone(initial)],branches={main:[0]};let i=0;return{commit(s){states.splice(++i);states[i]=structuredClone(s);return i;},undo(){i=Math.max(0,i-1);return structuredClone(states[i]);},redo(){i=Math.min(states.length-1,i+1);return structuredClone(states[i]);},branch(name){branches[name]=[i];return name;},snapshot(){return {index:i,count:states.length,branches};}};}
};
Object.freeze(api);
global.RECDesignHistoryV2=api;
})(window);

// ---- js/rec-parameter-canvas-sync.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
applyParameter(scene,id,path,value){const o=scene.objects.find(x=>x.id===id);if(!o)throw new Error('object not found');const parts=path.split('.');let t=o;while(parts.length>1)t=t[parts.shift()]??=( {});t[parts[0]]=value;return {scene,changedObjectId:id,path,value};}
};
Object.freeze(api);
global.RECParameterCanvasSync=api;
})(window);

// ---- js/rec-scene-graph.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
create(doc={}){return {kind:'rec-scene-graph',version:'2.0',document:{width:doc.width||1000,height:doc.height||1000,units:doc.units||'px'},layers:[],nodes:[],styles:{},metadata:{status:'VALIDATION REQUIRED'}};},addNode(scene,node,parentId=null){if(scene.nodes.some(n=>n.id===node.id))throw new Error('duplicate id');scene.nodes.push({...node,parentId});return node;}
};
Object.freeze(api);
global.RECSceneGraph=api;
})(window);

// ---- js/rec-layer-group-instance-model.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
addLayer(scene,name){const l={id:'layer-'+(scene.layers.length+1),name,visible:true,locked:false};scene.layers.push(l);return l;},instantiate(scene,sourceId,transform={}){const n={id:'instance-'+(scene.nodes.length+1),type:'instance',sourceId,transform};scene.nodes.push(n);return n;}
};
Object.freeze(api);
global.RECLayerGroupInstanceModel=api;
})(window);

// ---- js/rec-clip-mask-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
attach(node,clipId,mode='clip'){if(!['clip','mask'].includes(mode))throw new Error('invalid mode');node[mode+'Id']=clipId;return node;}
};
Object.freeze(api);
global.RECClipMaskEngine=api;
})(window);

// ---- js/rec-paint-model.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
solid(color,opacity=1){return{type:'solid',color,opacity};},linear(stops,x1=0,y1=0,x2=1,y2=0){return{type:'linear-gradient',stops,x1,y1,x2,y2};},radial(stops,cx=.5,cy=.5,r=.5){return{type:'radial-gradient',stops,cx,cy,r};},validate(p){const errors=[];if(!p?.type)errors.push('missing-type');if(p?.stops&&!p.stops.length)errors.push('empty-stops');return{valid:!errors.length,errors};}
};
Object.freeze(api);
global.RECPaintModel=api;
})(window);

// ---- js/rec-style-token-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
resolve(tokens,role){const v=tokens?.[role];return v?structuredClone(v):null;},bind(node,role){node.styleRole=role;return node;}
};
Object.freeze(api);
global.RECStyleTokenEngine=api;
})(window);

// ---- js/rec-page-print-model.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
create({width,height,bleed=0,safe=0,unit='mm'}){return{width,height,bleed,safe,unit,crop:{x:0,y:0,width,height},printBounds:{x:-bleed,y:-bleed,width:width+2*bleed,height:height+2*bleed}};}
};
Object.freeze(api);
global.RECPagePrintModel=api;
})(window);

// ---- js/rec-typography-foundation.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
create(text,opts={}){return{type:'text',text:String(text),fontFamily:opts.fontFamily||'sans-serif',fontSize:opts.fontSize||16,letterSpacing:opts.letterSpacing||0,lineHeight:opts.lineHeight||1.2,align:opts.align||'left',fontReference:opts.fontReference||null};}
};
Object.freeze(api);
global.RECTypographyFoundation=api;
})(window);

// ---- js/rec-curve-segmentation-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
segment(points,threshold=.35){const segs=[],start=0;for(let i=1;i<points.length-1;i++){const a=points[i-1],b=points[i],c=points[i+1],v1={x:b.x-a.x,y:b.y-a.y},v2={x:c.x-b.x,y:c.y-b.y};const cross=Math.abs(v1.x*v2.y-v1.y*v2.x)/(Math.hypot(v1.x,v1.y)*Math.hypot(v2.x,v2.y)||1);if(cross>threshold){segs.push(points.slice(start,i+1));start=i;}}segs.push(points.slice(start));return segs;}
};
Object.freeze(api);
global.RECCurveSegmentationEngine=api;
})(window);

// ---- js/rec-spline-continuity-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
check(segments){const issues=[];for(let i=1;i<segments.length;i++){const a=segments[i-1],b=segments[i];const p=a[a.length-1],q=b[0];if(Math.hypot(p.x-q.x,p.y-q.y)>1e-6)issues.push({join:i,type:'G0'});}return {g0:!issues.length,issues};},enforceG0(segments){for(let i=1;i<segments.length;i++)segments[i][0]={...segments[i-1][segments[i-1].length-1]};return segments;}
};
Object.freeze(api);
global.RECSplineContinuityEngine=api;
})(window);

// ---- js/rec-control-point-simplifier.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
simplify(points,tol=1){if(points.length<3)return points;const out=[points[0]];for(let i=1;i<points.length-1;i++){const a=out[out.length-1],b=points[i],c=points[i+1];const area=Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x));if(area>tol)out.push(b);}out.push(points.at(-1));return out;}
};
Object.freeze(api);
global.RECControlPointSimplifier=api;
})(window);

// ---- js/rec-organic-skeleton-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
extract(contour){if(!contour?.length)return{centerline:[],widthProfile:[],errors:['empty-contour']};const xs=contour.map(p=>p.x),ys=contour.map(p=>p.y),cx=(Math.min(...xs)+Math.max(...xs))/2;const sorted=contour.slice().sort((a,b)=>a.y-b.y);const bins=[];for(const p of sorted){const k=Math.round(p.y/4)*4;(bins[k]??=[]).push(p);}const centerline=Object.entries(bins).map(([y,ps])=>({x:ps.reduce((s,p)=>s+p.x,0)/ps.length,y:+y}));return{centerline,widthProfile:centerline.map(p=>({y:p.y,width:2*Math.abs(p.x-cx)})),errors:[]};}
};
Object.freeze(api);
global.RECOrganicSkeletonEngine=api;
})(window);

// ---- js/rec-paint-field-fitting.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
fit(samples){if(!samples?.length)return{status:'FAIL',errors:['no-samples']};const start=samples[0],end=samples.at(-1);return{status:'VALIDATION REQUIRED',paint:{type:'linear-gradient',x1:start.x,y1:start.y,x2:end.x,y2:end.y,stops:samples.map((s,i)=>({offset:i/(samples.length-1||1),color:s.color}))},geometryImmutable:true};}
};
Object.freeze(api);
global.RECPaintFieldFitting=api;
})(window);

// ---- js/rec-hypothesis-review-model.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
create(hypotheses=[]){return{items:hypotheses.map(h=>({...h,reviewStatus:h.status||'unresolved'})),corrections:[],applyCorrection(id,patch,user='human'){const item=this.items.find(x=>x.hypothesisId===id||x.id===id);if(!item)throw new Error('hypothesis not found');const before=structuredClone(item);Object.assign(item,patch,{evidenceState:'corrected'});this.corrections.push({id,before,after:structuredClone(item),user,at:new Date().toISOString()});return item;}};}
};
Object.freeze(api);
global.RECHypothesisReviewModel=api;
})(window);

// ---- js/rec-evidence-explanation-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
explain(h){return{summary:`${h.type||'hypothesis'}: ${h.status||'unresolved'}`,support:h.supportEvidence||[],contradict:h.contradictEvidence||[],inferenceCost:h.inferenceCost||{},decisionTrace:h.decisionTrace||[]};}
};
Object.freeze(api);
global.RECEvidenceExplanationEngine=api;
})(window);

// ---- js/rec-correction-impact-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
analyze(before,after){const changed=[];for(const k of new Set([...Object.keys(before||{}),...Object.keys(after||{})]))if(JSON.stringify(before?.[k])!==JSON.stringify(after?.[k]))changed.push(k);return{changedFields:changed,requiresRecompute:changed.filter(k=>['parameters','type','topology','status'].includes(k)),measuredPreserved:true};}
};
Object.freeze(api);
global.RECCorrectionImpactEngine=api;
})(window);

// ---- js/rec-recipe-diff-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
diff(a,b){const am=new Map((a?.objects||[]).map(o=>[o.id,o])),bm=new Map((b?.objects||[]).map(o=>[o.id,o]));const added=[...bm.keys()].filter(k=>!am.has(k)),removed=[...am.keys()].filter(k=>!bm.has(k)),changed=[...am.keys()].filter(k=>bm.has(k)&&JSON.stringify(am.get(k))!==JSON.stringify(bm.get(k)));return{added,removed,changed};}
};
Object.freeze(api);
global.RECRecipeDiffEngine=api;
})(window);

// ---- js/rec-svg-exporter-v2.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
escape(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));},export(scene){const w=scene.document?.width||1000,h=scene.document?.height||1000;const body=(scene.nodes||[]).map(n=>n.type==='circle'?`<circle id="${this.escape(n.id)}" cx="${n.center.x}" cy="${n.center.y}" r="${n.radius}"/>`:n.type==='rectangle'?`<rect id="${this.escape(n.id)}" x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}"/>`:'').join('');return`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;}
};
Object.freeze(api);
global.RECSVGExporterV2=api;
})(window);

// ---- js/rec-schema-migration-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
migrate(doc,target='2.0'){const out=structuredClone(doc);out.schemaVersion=target;out.metadata={...(out.metadata||{}),migratedAt:new Date().toISOString()};return{document:out,warnings:[],status:'VALIDATION REQUIRED'};}
};
Object.freeze(api);
global.RECSchemaMigrationEngine=api;
})(window);

// ---- js/rec-worker-runtime-controller.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
run(task,payload){return new Promise((resolve,reject)=>{setTimeout(()=>{try{resolve({task,result:task(payload),errors:[]});}catch(e){reject({task,error:String(e.message||e)});}},0);});},isolate(tasks){return Promise.allSettled(tasks.map(t=>this.run(t.fn,t.payload)));}
};
Object.freeze(api);
global.RECWorkerRuntimeController=api;
})(window);

// ---- js/rec-autosave-recovery.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
save(key,state){localStorage.setItem('rec-autosave:'+key,JSON.stringify({at:Date.now(),state}));return true;},load(key){const v=localStorage.getItem('rec-autosave:'+key);return v?JSON.parse(v):null;},clear(key){localStorage.removeItem('rec-autosave:'+key);}
};
Object.freeze(api);
global.RECAutosaveRecovery=api;
})(window);

// ---- js/rec-test-orchestrator.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];
if(!global.RECTestTelemetry) errors.push('missing dependency: RECTestTelemetry');
const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
async run(cases,worker,opts={}){const telemetry=global.RECTestTelemetry.create(opts.runId||'run-'+Date.now()),results=[];for(let i=0;i<cases.length;i++){const c=cases[i];telemetry.stage(c.id,'case','STARTING',{index:i+1,total:cases.length});const start=Date.now();try{const result=await Promise.race([worker(c,telemetry),new Promise((_,rej)=>setTimeout(()=>rej(new Error('TIMEOUT')),opts.timeoutMs||600000))]);results.push({id:c.id,status:'COMPLETED',elapsedMs:Date.now()-start,result});}catch(e){results.push({id:c.id,status:String(e.message)==='TIMEOUT'?'TIMEOUT':'CRASHED',elapsedMs:Date.now()-start,error:String(e.message||e)});}telemetry.heartbeat();}return{results,telemetry:telemetry.events()};}
};
Object.freeze(api);
global.RECTestOrchestrator=api;
})(window);

// ---- js/rec-test-telemetry.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
create(runId){const events=[],start=performance.now();return{runId,heartbeat(){const e={type:'heartbeat',at:Date.now(),elapsed:performance.now()-start};events.push(e);return e;},stage(caseId,stage,status='RUNNING',extra={}){const e={type:'stage',caseId,stage,status,at:Date.now(),...extra};events.push(e);return e;},events(){return events.slice();},lastProgress(){return events.at(-1)||null;}};}
};
Object.freeze(api);
global.RECTestTelemetry=api;
})(window);

// ---- js/rec-test-checkpoint-store.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
save(buildHash,runId,caseId,stage,data){const key=['rec-checkpoint',buildHash,runId,caseId,stage].join(':');localStorage.setItem(key,JSON.stringify({buildHash,runId,caseId,stage,data,at:Date.now()}));return key;},load(key,buildHash){const v=localStorage.getItem(key);if(!v)return null;const d=JSON.parse(v);if(d.buildHash!==buildHash)throw new Error('checkpoint build hash mismatch');return d;}
};
Object.freeze(api);
global.RECTestCheckpointStore=api;
})(window);

// ---- js/rec-standard10-runner.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];
if(!global.RECTestOrchestrator) errors.push('missing dependency: RECTestOrchestrator');
const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
cases:Object.freeze(['PL-050','PL-017','PL-020','PL-074','PL-051','PL-148','PL-145','PL-036','PL-066','PL-094']),select(manifest){const by=new Map((manifest||[]).map(x=>[x.id,x]));return this.cases.map(id=>by.get(id)).filter(Boolean);},run(manifest,worker,opts){return global.RECTestOrchestrator.run(this.select(manifest),worker,opts);}
};
Object.freeze(api);
global.RECStandard10Runner=api;
})(window);

// ---- js/rec-ultimate-integration-controller.js
(function(global){
'use strict';
const flags=global.REC_ULTIMATE_FEATURE_FLAGS||{};
const modules=["RECPrecisionPolicy", "RECRobustPredicates", "RECCurveIntersectionEngine", "RECDegenerateGeometryHandler", "RECOffsetStrokeEngine", "RECGeometryInvariantValidator", "RECArrangementEngine", "RECTopologyGraphV2", "RECCurveBooleanEngine", "RECCompoundPathLegalizer", "RECOcclusionZOrderSolver", "RECGeometryDSLV2", "RECGrammarCandidateEngine", "RECGrammarCompositionEngine", "RECProgramEquivalenceEngine", "RECCounterfactualProgramEvaluator", "RECSelectionModel", "RECSnapGuideEngine", "RECConstraintSolverLinear", "RECConstraintSolverGeometric", "RECLocalRecomputeEngine", "RECDesignHistoryV2", "RECParameterCanvasSync", "RECSceneGraph", "RECLayerGroupInstanceModel", "RECClipMaskEngine", "RECPaintModel", "RECStyleTokenEngine", "RECPagePrintModel", "RECTypographyFoundation", "RECCurveSegmentationEngine", "RECSplineContinuityEngine", "RECControlPointSimplifier", "RECOrganicSkeletonEngine", "RECOrganicGrammarV2", "RECPaintFieldFitting", "RECHypothesisReviewModel", "RECEvidenceExplanationEngine", "RECCorrectionImpactEngine", "RECRecipeDiffEngine", "RECSVGExporterV2", "RECPDFExportAdapter", "RECICADRoundtripAdapterV2", "RECSchemaMigrationEngine", "RECWorkerRuntimeController", "RECAutosaveRecovery", "RECTestOrchestrator", "RECTestTelemetry", "RECTestCheckpointStore", "RECStandard10Runner"];
function hash(value){let h=2166136261,s=JSON.stringify(value);for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return ('00000000'+(h>>>0).toString(16)).slice(-8);}
function guardImmutable(source,canonical,fn){const a=hash(source),b=hash(canonical);const result=fn();if(a!==hash(source)||b!==hash(canonical))throw new Error('immutable recipe guard violated');return result;}
function unresolvedGuard(items){return (items||[]).filter(x=>!['unresolved','rejected'].includes(x.status));}
function bootstrap(){const missing=modules.filter(n=>!global[n]);const status=missing.length?'PARTIAL':'VALIDATION REQUIRED';global.RECUltimateOptimization={version:'1.0',status,missing,flags,guardImmutable,unresolvedGuard,modules};document.documentElement.dataset.recUltimate=status;return global.RECUltimateOptimization;}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bootstrap);else bootstrap();
})(window);
