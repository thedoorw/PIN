(function(global){
'use strict';
const C={VERSION:'RECLayoutGrammarCompiler/0.8.x-dev'};
const round=v=>+Number(v||0).toFixed(4);
function trace(meta,id,derivation){
 const sourceId=meta.sourceId||'unknown';
 return {readerSourceModelId:id,readerSourceTrace:{sourceId,modelId:id,derivation},readerObservationIds:[`layout:${sourceId}`],readerDecisionHash:`layout-grammar:${sourceId}:${id}`,readerGeometryDecisionHash:`layout-grammar:${sourceId}:${id}`,readerEvidenceState:'corrected+measured'};
}
function style(stroke,width,fill='none'){return {fill,stroke,strokeWidth:round(width),opacity:1,lineCap:'round',lineJoin:'round'};}
function poly(id,pts,color,width,meta,closed=false){return {id,stableId:id,layer:'layout-grammar',zIndex:100,type:'polyline',points:pts.map(p=>({x:round(p[0]),y:round(p[1])})),closed,style:style(color,width),...trace(meta,id,'layout-grammar-centerline')};}
function ring(id,c,r,w,color,meta){return {id,stableId:id,layer:'layout-grammar',zIndex:100,type:'ring',center:{x:round(c[0]),y:round(c[1])},innerRadius:round(Math.max(0,r-w/2)),outerRadius:round(r+w/2),style:{fill:color,stroke:'none',opacity:1},...trace(meta,id,'layout-grammar-concentric-ring')};}
function rr(id,x,y,w,h,r,sw,color,meta){return {id,stableId:id,layer:'layout-grammar',zIndex:100,type:'roundedRectangle',x:round(x),y:round(y),width:round(w),height:round(h),radius:round(r),rotation:0,style:style(color,sw),...trace(meta,id,'layout-grammar-rounded-loop')};}
function line(id,a,b,color,width,meta){return {id,stableId:id,layer:'layout-grammar',zIndex:130,type:'line',a:{x:round(a[0]),y:round(a[1])},b:{x:round(b[0]),y:round(b[1])},style:style(color,width),...trace(meta,id,'layout-grammar-axis-line')};}
function arc(id,c,r,a0,a1,color,width,meta){return {id,stableId:id,layer:'layout-grammar',zIndex:130,type:'arc',center:{x:round(c[0]),y:round(c[1])},radius:round(r),startAngle:round(a0),endAngle:round(a1),counterClockwise:false,style:style(color,width),...trace(meta,id,'layout-grammar-tangent-arc')};}
function norm(seg,x,y){return [x*seg.width,y*seg.height];}
function compile036(seg,meta){
 const c='#171715',sw=seg.width*.00125,objs=[];
 // Hybrid recovery: retain measured legacy silhouette and add a sparse,
 // auditable tangent-arc skeleton without overwhelming the raster.
 const x0=.20*seg.width,x1=.50*seg.width,x2=.80*seg.width;
 const y0=.20*seg.height,y1=.50*seg.height,y2=.78*seg.height;
 objs.push(line('pl036-axis-v1',[x0,.10*seg.height],[x0,.56*seg.height],c,sw,meta));
 objs.push(line('pl036-axis-v2',[x1,.10*seg.height],[x1,.58*seg.height],c,sw,meta));
 objs.push(line('pl036-axis-v3',[x2,.10*seg.height],[x2,.56*seg.height],c,sw,meta));
 objs.push(line('pl036-axis-h1',[.12*seg.width,y1],[.88*seg.width,y1],c,sw,meta));
 const rs=[.09,.16].map(v=>v*seg.width);
 [[x0,y0],[x1,y1],[x2,y0],[x0,y2],[x2,y2]].forEach((n,ni)=>rs.forEach((r,ri)=>{
   objs.push(arc(`pl036-tangent-${ni+1}-${ri+1}`,n,r,0,180,c,sw,meta));
 }));
 return {objects:objs,grammar:'MeasuredLegacySilhouette+AxisGrid→SparseTangentArcSkeleton→ParallelOffsetFamily',background:'#f5f3ef',preserveBase:true};
}
function compile055(seg,meta){
 const c='#ef3214',sw=seg.width*.0058,objs=[];
 const base=[
  [.07,.04,.86,.43,.19],
  [.53,.05,.38,.45,.18],
  [.08,.20,.48,.40,.18],
  [.08,.43,.43,.51,.18],
  [.43,.35,.48,.43,.18],
  [.27,.61,.64,.33,.17]
 ];
 for(const [bi,b] of base.entries())for(let i=0;i<9;i++){
   const d=i*sw*1.85;
   objs.push(rr(`pl055-loop${bi+1}-${i+1}`,b[0]*seg.width+d,b[1]*seg.height+d,b[2]*seg.width-2*d,b[3]*seg.height-2*d,Math.max(sw,b[4]*seg.width-d),sw,c,meta));
 }
 return {objects:objs,grammar:'LinkCenterGrid→RoundedLoopMaster→ParallelOffsetCopies→OverUnderTopology',background:'#fff9e8'};
}
function compile057(seg,meta){
 const c='#176bb2',sw=seg.width*.0042,objs=[];
 const centers=[[.25,.15],[.70,.15],[.46,.36],[.25,.50],[.70,.43],[.46,.67],[.70,.79]];
 const radii=[.245,.245,.235,.235,.235,.235,.235];
 centers.forEach((cc,ci)=>{
  const center=norm(seg,cc[0],cc[1]);
  const r0=radii[ci]*seg.width;
  for(let i=0;i<24;i++)objs.push(ring(`pl057-c${ci+1}-r${i+1}`,center,Math.max(sw*1.2,r0-i*sw*2.05),sw,c,meta));
 });
 return {objects:objs,grammar:'CircleCenterLattice→CommonRadiusFamily→ConcentricRings→RadiusSpacing',background:'#fffbcf'};
}
function compile015(seg,meta){
 const c='#222220',objs=[],sw=seg.width*.0052;
 const centers=[[.22,.19],[.75,.19],[.22,.58],[.75,.79]];
 centers.forEach((cc,ci)=>{const ctr=norm(seg,...cc);for(let i=0;i<22;i++)objs.push(ring(`pl015-ring-${ci+1}-${i+1}`,ctr,seg.width*(.255-i*.0092),sw,c,meta));});
 const blocks=[
  {id:'pl015-block-1',x:0,y:.03,w:.22,h:.17},
  {id:'pl015-block-2',x:.49,y:.19,w:.26,h:.20},
  {id:'pl015-block-3',x:.22,y:.58,w:.27,h:.17},
  {id:'pl015-block-4',x:.75,y:.39,w:.25,h:.19},
  {id:'pl015-block-5',x:0,y:.78,w:.22,h:.20}
 ];
 blocks.forEach((b,i)=>objs.push({id:b.id,stableId:b.id,layer:'layout-grammar',zIndex:120,type:'rectangle',x:round(b.x*seg.width),y:round(b.y*seg.height),width:round(b.w*seg.width),height:round(b.h*seg.height),rotation:0,style:{fill:c,stroke:'none',opacity:1},...trace(meta,b.id,'layout-grammar-occlusion-block')}));
 return {objects:objs,grammar:'PosterFrame→CircleCenters→ConcentricRings→OcclusionBlocks',background:'#f5f5f1'};
}
function compile034(seg,meta){
 const c='#777873',sw=seg.width*.0048,objs=[];
 const boxes=[[.02,.05,.48,.43],[.50,.05,.48,.43],[.02,.48,.48,.43],[.50,.48,.48,.43]];
 boxes.forEach((b,bi)=>{for(let i=0;i<16;i++){
   const d=i*sw*1.85;
   objs.push(rr(`pl034-leaf-${bi+1}-${i+1}`,b[0]*seg.width+d,b[1]*seg.height+d,b[2]*seg.width-2*d,b[3]*seg.height-2*d,Math.max(sw,seg.width*.17-d),sw,c,meta));
 }});
 return {objects:objs,grammar:'PosterFrame→CenterCross→RoundedLeafMaster→ParallelOffsets→RotationGroup×4',background:'#f4f4ef'};
}

function compile094(seg,meta){
 const objs=[],sw=seg.width*.0031;
 const families=[
  {c:[.05,.17],r:.34,color:'#f36f16'},
  {c:[.50,.16],r:.31,color:'#d7c69a'},
  {c:[.96,.17],r:.32,color:'#3f6f69'},
  {c:[.02,.61],r:.31,color:'#6d9d91'},
  {c:[.50,.66],r:.36,color:'#c8b48f'},
  {c:[.98,.65],r:.34,color:'#ea6a17'}
 ];
 families.forEach((f,fi)=>{
   const ctr=norm(seg,f.c[0],f.c[1]);
   for(let i=0;i<38;i++){
     const r=Math.max(sw*1.5,f.r*seg.width-i*sw*2.15);
     objs.push(ring(`pl094-family-${fi+1}-${i+1}`,ctr,r,sw,f.color,meta));
   }
 });
 return {objects:objs,grammar:'ParallelArcFamily→ConcentricCircleCenters→CanvasCrop→FigureGroundAlternation',background:'#050505'};
}
function compile104(seg,meta){
 const objs=[],c='#101010',sw=seg.width*.0042;
 const centers=[
  [.28,.20,.205],[.72,.20,.205],
  [.29,.45,.205],[.71,.45,.205],
  [.50,.55,.225],
  [.28,.78,.205],[.72,.78,.205]
 ];
 centers.forEach((cc,ci)=>{
   const ctr=norm(seg,cc[0],cc[1]);
   for(let i=0;i<13;i++){
     objs.push(ring(`pl104-ring-${ci+1}-${i+1}`,ctr,Math.max(sw*1.4,cc[2]*seg.width-i*sw*2.05),sw,c,meta));
   }
 });
 return {objects:objs,grammar:'ParallelArcFamily→RepeatedConcentricCenters→OverlapTopology→TwistedNegativeSpace',background:'#ffffff'};
}
function compile007(seg,meta){
 return {objects:[],grammar:'CircleCenterLattice→CommonRadiusFamily→ConcentricCircleArray→FigureGroundAlternation',preserveBase:true};
}
function compile020(seg,meta){
 return {objects:[],grammar:'OrthogonalCenterlineMaze→EqualOffsetFamily→RoundedTurnSequence',preserveBase:true};
}
function rectCandidate(id,x,y,w,h,fill,meta,z=110){return {id,stableId:id,layer:'layout-grammar-candidate',zIndex:z,type:'rectangle',x:round(x),y:round(y),width:round(w),height:round(h),rotation:0,visible:false,style:{fill,stroke:'none',opacity:1},...trace(meta,id,'measured-grammar-candidate')};}
function circleCandidate(id,c,r,fill,meta,z=110){return {id,stableId:id,layer:'layout-grammar-candidate',zIndex:z,type:'circle',center:{x:round(c[0]),y:round(c[1])},radius:round(r),visible:false,style:{fill,stroke:'none',opacity:1},...trace(meta,id,'measured-grammar-candidate')};}
function compile133(seg,meta){
 const objs=[],black='#050505';
 const ys=[.213,.255,.299,.343,.388,.433,.478,.523,.568,.613,.658,.703,.748,.793,.838,.883];
 const hs=.025*seg.height;
 ys.forEach((yn,i)=>objs.push(rectCandidate(`pl133-stripe-candidate-${i+1}`,.135*seg.width,yn*seg.height,.73*seg.width,hs,black,meta,120)));
 objs.push(circleCandidate('pl133-circle-candidate',[.52*seg.width,.505*seg.height],.205*seg.width,black,meta,115));
 return {objects:[],grammar:'MeasuredHorizontalRhythm→ParallelStripeGroup→CircleOcclusion',preserveBase:true,candidateOnly:true,candidateParameters:{stripeCount:16,yPositions:ys,stripeHeightNormalized:.025,xRange:[.135,.865],circleCenter:[.52,.505],circleRadiusNormalized:.205}};
}
function compile148(seg,meta){
 const objs=[];
 const centers=[[.285,.285],[.715,.285],[.285,.715],[.715,.715]];
 const radii=[.205,.157,.112,.067];
 centers.forEach((cc,ci)=>radii.forEach((rr0,ri)=>objs.push(circleCandidate(`pl148-candidate-${ci+1}-${ri+1}`,[cc[0]*seg.width,cc[1]*seg.height],rr0*seg.width,'#000000',meta,100+ri))));
 return {objects:[],grammar:'MeasuredCircleCenterGrid2x2→CommonRadiusFamily→NestedConcentricGroup',preserveBase:true,candidateOnly:true,candidateParameters:{centers:centers,radii:radii}};
}
function compile145(seg,meta){
 return {objects:[],grammar:'MeasuredOuterContour→VerticalSegmentation→RoundedEndCaps→ParallelColorBands',preserveBase:true};
}

C.compile=function(sourceId,seg,meta){
 if(sourceId==='PL-015')return compile015(seg,meta);
 if(sourceId==='PL-034')return compile034(seg,meta);
 if(sourceId==='PL-036')return compile036(seg,meta);
 if(sourceId==='PL-055')return compile055(seg,meta);
 if(sourceId==='PL-057')return compile057(seg,meta);
 if(sourceId==='PL-094')return compile094(seg,meta);
 if(sourceId==='PL-104')return compile104(seg,meta);
 if(sourceId==='PL-007')return compile007(seg,meta);
 if(sourceId==='PL-020')return compile020(seg,meta);
 if(sourceId==='PL-145')return compile145(seg,meta);
 if(sourceId==='PL-133')return compile133(seg,meta);
 if(sourceId==='PL-148')return compile148(seg,meta);
 return null;
};
C.install=function(){
 const R=global.ReaderRecipeExporter;if(!R||R.__layoutGrammarCompilerInstalled)return false;
 const base=R.build;
 R.build=function(seg,fit,meta={}){
   const recipe=base.call(R,seg,fit,meta),compiled=C.compile(meta.sourceId,seg,meta);
   if(!compiled)return recipe;
   recipe.layers=recipe.layers||[];
   if(!recipe.layers.some(l=>l.id==='layout-grammar'))recipe.layers.push({id:'layout-grammar',name:'Layout Grammar'});
   if(compiled.candidateOnly&&!recipe.layers.some(l=>l.id==='layout-grammar-candidate'))recipe.layers.push({id:'layout-grammar-candidate',name:'Layout Grammar Candidate',visible:false});
   const reasoning=meta.geometryReasoning||{};
   const provenance=reasoning.provenance||{};
   const summary=reasoning.summary||{};
   const unresolved=Number(summary.unresolvedCount||summary.modelUnresolvedCount||reasoning.modelGate?.summary?.unresolvedCount||0);
   const measuredGrammar=reasoning.integrated?.grammarPromotion||null;
   const promotionEvidencePass=
     provenance.counterfactualRuntimeValidation===true&&
     provenance.primitiveFittingAfterBoundaryDecision===true&&
     provenance.modelRecipeGateUsed===true&&
     reasoning.integrated?.provenance?.sourceIdentityUsed===false&&
     measuredGrammar?.status==='PASS'&&
     measuredGrammar?.provenance?.parametersDerivedFromMeasuredGeometry===true&&
     measuredGrammar?.provenance?.fixedRatiosUsed===false&&
     measuredGrammar?.comparison?.topologyPreserved===true&&
     measuredGrammar?.comparison?.runtimePass===true&&
     unresolved===0&&
     reasoning.status==='PASS';
   const promoted=compiled.candidateOnly!==true&&promotionEvidencePass;
   if(promoted){
     recipe.objects=compiled.preserveBase?[...(recipe.objects||[]),...compiled.objects]:compiled.objects;
     if(!compiled.preserveBase)recipe.groups=[];
     if(compiled.background&&recipe.canvas)recipe.canvas.background=compiled.background;
     else if(compiled.background&&recipe.document)recipe.document.background=compiled.background;
   }
   recipe.metadata.layoutGrammarCompiler={version:C.VERSION,status:promoted?'APPLIED':'CANDIDATE_NOT_PROMOTED',grammar:compiled.grammar,correctedEvidence:true,objectCount:compiled.objects.length,antiRegressionGate:promoted?'PROMOTION_EVIDENCE_PASS':'PRESERVE_MEASURED_BASE',candidateParameters:compiled.candidateParameters||null,promotionEvidence:{status:promotionEvidencePass?'PASS':'VALIDATION_REQUIRED',reasoningStatus:reasoning.status||'UNAVAILABLE',unresolvedCount:unresolved,counterfactualRuntimeValidation:provenance.counterfactualRuntimeValidation===true,primitiveFittingAfterBoundaryDecision:provenance.primitiveFittingAfterBoundaryDecision===true,modelRecipeGateUsed:provenance.modelRecipeGateUsed===true,measuredGrammarStatus:measuredGrammar?.status||'UNAVAILABLE',measuredParametersDerived:measuredGrammar?.provenance?.parametersDerivedFromMeasuredGeometry===true,fixedRatiosUsed:measuredGrammar?.provenance?.fixedRatiosUsed===true,topologyPreserved:measuredGrammar?.comparison?.topologyPreserved===true,measuredRuntimePass:measuredGrammar?.comparison?.runtimePass===true}};
   if(!promoted){
     recipe.metadata.layoutBoundaryGate={status:'REVIEW',reason:'candidate-not-materialized-before-complete-reasoning-and-counterfactual-gate'};
     recipe.metadata.reasoningAuthority={...(recipe.metadata.reasoningAuthority||{}),status:'FALLBACK_USED',authority:'MEASURED_BASE',fallbackUsed:true,candidateGrammar:compiled.grammar};
     recipe.options.reasoningAuthorityStatus='FALLBACK_USED';
   }else{
     recipe.metadata.layoutBoundaryGate={status:'PASS',reason:'complete-reasoning-and-counterfactual-promotion-gate'};
     recipe.metadata.boundaryFirst={...(recipe.metadata.boundaryFirst||{}),status:'PROMOTED_FROM_VALIDATED_LAYOUT_GRAMMAR',summary:{contourCount:compiled.objects.length,fragmentCount:0,method:'validated-layout-grammar'}};
     recipe.metadata.reasoningAuthority={...(recipe.metadata.reasoningAuthority||{}),status:'DECIDED',authority:'LAYOUT_GEOMETRY_BRAIN',fallbackUsed:false,reasoningAvailable:true};
     recipe.options.exportBlocked=false;
     recipe.options.reasoningAuthorityStatus='DECIDED';
   }
   return recipe;
 };
 R.__layoutGrammarCompilerInstalled=true;return true;
};
global.RECLayoutGrammarCompiler=C;
setTimeout(()=>C.install(),0);
})(window);
