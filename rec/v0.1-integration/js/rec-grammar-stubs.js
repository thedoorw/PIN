// REC grammar stubs merged (v0.1-整理)
// ---- js/posterlad-grammar-engine.js
(function(global){
'use strict';
const G={VERSION:'RECPosterLadGrammar/1.1'};
const cx=m=>m.center?.x??m.bbox.x+m.bbox.w/2,cy=m=>m.center?.y??m.bbox.y+m.bbox.h/2;
const near=(a,b,t)=>Math.abs(a-b)<=t;
function group(id,type,members,confidence,parameters={}){return{id,type,members:members.map(m=>m.id),confidence:+confidence.toFixed(3),parameters,evidenceState:confidence>=.82?'measured':confidence>=.62?'inferred':'unresolved'};}
G.analyze=function(models,topology,opts={}){models=models||[];const groups=[],used=new Set();let seq=1;
 const circles=models.filter(m=>['circle','circle-ring','ring'].includes(m.geometryType));for(let i=0;i<circles.length;i++){const seed=circles[i],set=circles.filter(m=>near(cx(m),cx(seed),opts.centerTolerance||4)&&near(cy(m),cy(seed),opts.centerTolerance||4));if(set.length>=2&&!set.every(m=>used.has(m.id))){groups.push(group(`grammar_${seq++}`,'concentric-group',set,.9,{center:{x:cx(seed),y:cy(seed)},count:set.length}));set.forEach(m=>used.add(m.id));}}
 const linear=models.filter(m=>m.points?.length>=2||['rectangle','rounded-rectangle'].includes(m.geometryType));for(const axis of ['x','y']){const sorted=[...linear].sort((a,b)=>(axis==='x'?cx(a):cy(a))-(axis==='x'?cx(b):cy(b)));if(sorted.length>=3){const gaps=[];for(let i=1;i<sorted.length;i++)gaps.push((axis==='x'?cx(sorted[i]):cy(sorted[i]))-(axis==='x'?cx(sorted[i-1]):cy(sorted[i-1])));const mean=gaps.reduce((a,b)=>a+b,0)/gaps.length,variance=gaps.reduce((a,b)=>a+Math.abs(b-mean),0)/gaps.length;if(mean>0&&variance/mean<.18)groups.push(group(`grammar_${seq++}`,'parallel-group',sorted,Math.max(.62,.9-variance/mean),{axis,pitch:+mean.toFixed(3),count:sorted.length}));}}
 const curves=models.filter(m=>['bezier','spline','u-stroke','inverted-u-stroke','u-ring','inverted-u-ring'].includes(m.geometryType));if(curves.length>=2)groups.push(group(`grammar_${seq++}`,'curve-band',curves,.76,{count:curves.length}));
 const mirrored=[];for(let i=0;i<models.length;i++)for(let j=i+1;j<models.length;j++){const a=models[i],b=models[j];if(a.geometryType===b.geometryType&&near(a.bbox.w,b.bbox.w,3)&&near(a.bbox.h,b.bbox.h,3)&&Math.abs(cy(a)-cy(b))<5)mirrored.push(a,b);}const uniq=[...new Map(mirrored.map(m=>[m.id,m])).values()];if(uniq.length>=2)groups.push(group(`grammar_${seq++}`,'mirror-group',uniq,.72,{axis:'vertical-candidate'}));
 const stripeCandidates=models.filter(m=>['rectangle','rectangle-frame','polyline','polygon'].includes(m.geometryType));if(stripeCandidates.length>=3)groups.push(group(`grammar_${seq++}`,'stripe-group',stripeCandidates,.7,{count:stripeCandidates.length}));
 const polygons=models.filter(m=>['polygon','contour-polygon'].includes(m.geometryType));if(polygons.length>=2)groups.push(group(`grammar_${seq++}`,'polygon-group',polygons,.68,{count:polygons.length}));
 const rotated=models.filter(m=>Math.abs(m.rotation||0)>0.01);if(rotated.length>=2)groups.push(group(`grammar_${seq++}`,'rotation-group',rotated,.7,{count:rotated.length}));
 const repeats=[];for(let i=0;i<models.length;i++)for(let j=i+1;j<models.length;j++){const a=models[i],b=models[j];if(a.geometryType===b.geometryType&&near(a.bbox.w,b.bbox.w,2)&&near(a.bbox.h,b.bbox.h,2))repeats.push(a,b);}const repeatUniq=[...new Map(repeats.map(m=>[m.id,m])).values()];if(repeatUniq.length>=3)groups.push(group(`grammar_${seq++}`,'repeated-motif',repeatUniq,.74,{count:repeatUniq.length}));
 const occlusionMembers=models.filter(m=>m.occlusionCompleted||m.splitFrom||m.topology?.occludedBy?.length);if(occlusionMembers.length)groups.push(group(`grammar_${seq++}`,'layer-occlusion-grammar',occlusionMembers,.77,{count:occlusionMembers.length}));
 const holes=models.filter(m=>(m.topology?.holeCount||0)>0);if(holes.length)groups.push(group(`grammar_${seq++}`,'compound-hole-grammar',holes,.88,{holeCount:holes.reduce((s,m)=>s+(m.topology?.holeCount||0),0)}));
 const membership={};for(const g of groups)for(const id of g.members)(membership[id]||(membership[id]=[])).push(g.id);
 return{version:G.VERSION,status:groups.length?'PASS':'REVIEW',groups,membership,compression:{inputObjects:models.length,grammarGroups:groups.length,compressionRatio:models.length?+(groups.reduce((s,g)=>s+Math.max(0,g.members.length-1),0)/models.length).toFixed(4):0},unresolved:groups.filter(g=>g.evidenceState==='unresolved').map(g=>g.id),topologyRelationCount:topology?.relations?.length||0};};
global.RECPosterLadGrammarEngine=G;
})(window);

// ---- js/rec-grammar-candidate-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
generate(objects){const out=[];if(objects.length>1)out.push({id:'translation-array',type:'Repeat',members:objects.map(o=>o.id),score:0.5});const circles=objects.filter(o=>o.type==='circle'||o.type==='ring');if(circles.length>2)out.push({id:'concentric',type:'Concentric',members:circles.map(o=>o.id),score:0.7});return out;}
};
Object.freeze(api);
global.RECGrammarCandidateEngine=api;
})(window);

// ---- js/rec-grammar-composition-engine.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
compose(candidates){return {type:'GrammarProgram',nodes:(candidates||[]).map((c,i)=>({id:'g'+i,op:c.type,parameters:c,members:c.members})),errors:[]};}
};
Object.freeze(api);
global.RECGrammarCompositionEngine=api;
})(window);

// ---- js/rec-organic-grammar-v2.js
(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
compile(skeleton){return{type:'OrganicGrammar',operations:[{op:'Path',points:skeleton.centerline},{op:'BindWidthProfile',profile:skeleton.widthProfile}],status:skeleton.errors?.length?'PARTIAL':'VALIDATION REQUIRED'};}
};
Object.freeze(api);
global.RECOrganicGrammarV2=api;
})(window);

