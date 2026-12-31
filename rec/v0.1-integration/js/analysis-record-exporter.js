(function(global){
'use strict';
const A={};
const n=v=>Number.isFinite(v)?+v.toFixed(4):0;
function modelParameters(m){
 const base={bbox:{x:n(m.bbox.x),y:n(m.bbox.y),w:n(m.bbox.w),h:n(m.bbox.h)}};
 if(m.center)base.center={x:n(m.center.x),y:n(m.center.y)};
 for(const k of ['radius','rx','ry','rotation','strokeWidth','x','y','width','height'])if(Number.isFinite(m[k]))base[k]=n(m[k]);
 if(m.points)base.points=m.points.map(p=>({x:n(p.x),y:n(p.y)}));
 if(m.islands)base.islands=m.islands.map(i=>({id:i.id,outerPointCount:i.outer.length,holeCount:(i.holes||[]).length}));
 return base;
}
A.build=function(seg,fit,design,style,recipe,scores,meta={}){
 const sourceId=meta.sourceId||'uploaded-image',qa=scores.qaPolicy||{status:scores.qaStatus,reasons:scores.qaReasons||[],checks:[]};
 const geometryObjects=fit.models.map(m=>({
   id:m.id,evidenceRefs:[`region:${m.layer}`,`contour:${m.id}`],
   candidates:(m.candidateCompetition?.candidates||[m.fittingResult].filter(Boolean)).map(c=>({type:c.type||m.geometryType,parameters:c.parameters||modelParameters(m),fitMetrics:{fitConfidence:n(c.confidence??m.fitConfidence??0),rmsePixels:n(c.rmsePixels),normalizedRmse:n(c.normalizedRmse),coverage:n(c.coverage),totalScore:n(c.totalScore),visibleMaskIoU:n(scores.perCluster?.[m.layer]||0),vertexCount:m.vertexCount||0},source:'reader-geometry-kernel',method:c.method||m.readerSemantic||'generic-contour-fit',confidence:n(c.confidence??m.fitConfidence??0),status:c===m.candidateCompetition?.selected?(m.selectionStatus||'selected'):'candidate',rejectionReasons:c.rejectionReasons||[]})),
   selectedCandidate:m.fittingResult?.type||m.geometryType,status:m.reviewStatus==='confirmed'?'corrected':m.selectionStatus||m.fittingResult?.evidenceState||'unresolved',style:{fill:m.color,layer:m.layer},review:{status:m.reviewStatus||'unreviewed',source:m.reviewSource||'reader',truthId:m.truthId||null,grammarUnit:m.grammarUnit||null,groupId:m.groupId||null,notes:m.reviewNotes||''},topology:m.topology||{outerContourCount:1,holeCount:0},relations:fit.occlusionGraph.filter(r=>r.above===m.id||r.below===m.id)
 }));
 const issues=[];
 for(const r of qa.reasons||[])issues.push({id:`qa-${issues.length+1}`,severity:'error',message:r,source:'benchmark-policy'});
 for(const r of scores.qaReasons||[])if(!issues.some(x=>x.message===r))issues.push({id:`algorithm-${issues.length+1}`,severity:'warning',message:r,source:'reader-metrics'});
 for(const l of style.limitations||[])issues.push({id:`style-${issues.length+1}`,severity:'info',message:l,source:'style-mapper'});
 const overall=qa.status==='PASS'?'candidate':qa.status==='PARTIAL'?'partial':'failed';
 return{
   kind:'icad-visual-analysis-record',schemaVersion:'1.0',analysisId:`analysis-${sourceId}-v070`,revision:1,
   producer:{name:'REC',version:'0.7.0',mode:'reasoning-authority'},
   sourceAsset:{id:sourceId,mediaType:meta.mediaType||'image/unknown',uri:meta.uri||'',title:meta.sourceName||sourceId,creator:meta.creator||'',collection:meta.collection||'',sha256:meta.sha256||'',rights:meta.rights||'unknown'},
   canvas:{pixelWidth:seg.width,pixelHeight:seg.height,normalizedWidth:1,normalizedHeight:n(seg.height/seg.width),targetPaper:'A4',orientation:seg.height>seg.width?'PORTRAIT':seg.width>seg.height?'LANDSCAPE':'SQUARE',coordinateOrigin:'top-left'},
   provenance:{createdAt:new Date().toISOString(),software:[{name:'REC',version:'0.7.0'},{name:'PosterLad Style Profile',version:'1.0'}],sourceNotes:meta.sourceNotes||'',architecture:'REC Geometry Reasoning Brain + Controlled Fallback Runtime v0.7'},
   readerEvidence:{
     backgroundCandidates:[{clusterId:seg.background.id,hex:seg.background.hex,source:'reader',method:'border-frequency+area',confidence:.88,status:'observed'}],
     colorClusters:seg.clusters.map(c=>({id:c.id,hex:c.hex,pixelCount:c.pixelCount,isBackground:c.isBackground,isBackgroundLike:c.isBackgroundLike,componentCount:c.components.length,source:'reader',method:'kmeans+connected-components',confidence:.82,status:'observed'})),
     regions:seg.clusters.flatMap(c=>c.components.map(x=>({id:x.id,clusterId:c.id,area:x.area,bbox:x.bbox,source:'reader',method:'connected-components',confidence:.9,status:'observed'}))),
     contours:fit.models.map(m=>({id:`contour:${m.id}`,objectId:m.id,vertexCount:m.vertexCount||0,source:'reader',method:'pixel-boundary-trace+RDP',confidence:n(m.fitConfidence||.5),status:'observed'})),
     holes:fit.models.filter(m=>(m.topology?.holeCount||0)>0).map(m=>({objectId:m.id,count:m.topology.holeCount,source:'reader',method:'closed-loop-topology',confidence:.86,status:'observed'})),
     topologyGraph:fit.topologyGraph||null,
     occlusionCues:(fit.occlusionGraph||[]).map(x=>({...x,source:'reader',method:x.reason||'bbox-overlap',status:'inferred'})),
     antiAliasProfile:seg.profile,evidenceArtifacts:['sourceCanvas','differenceCanvas','topologyCanvas']
   },
   geometry:{objects:geometryObjects,method:fit.method,diagnostics:fit.diagnostics,reasoningAuthority:recipe.metadata?.reasoningAuthority||null,kernel:recipe.metadata?.geometryKernel||null,topology:recipe.metadata?.boundaryTree||null,evidence:recipe.metadata?.evidenceChain||null},
   perspectiveRadial:meta.radialAnalysis||null,
   structuralRelations:{zOrderCandidates:fit.occlusionGraph,posterladCompletion:recipe.metadata?.posterladCompletion||null,groups:fit.models.filter(m=>m.geometryType==='multi-contour').map(m=>({id:m.id,members:m.islands.map(i=>i.id),source:'reader',method:'occlusion-fragment-grouping',confidence:n(m.fitConfidence),status:'inferred'})),alignments:design.alignments,tangencies:[],repetitions:design.repetitions,symmetryCandidates:[]},
   designAnalysis:design,
   styleAnalysis:style,
   review:{overallState:overall,decisions:[{id:'automatic-output-status',decision:'Candidate Analysis / Candidate Recipe only',source:'pipeline',method:'architecture-gate',confidence:1,status:'confirmed'},{id:'benchmark-policy',decision:qa.status,checks:qa.checks||[],source:'pipeline',method:'golden-benchmark-policy',confidence:1,status:'confirmed'}],issues,manualReviewRequired:true,reviewMode:fit.reviewMode||'automatic'},
   recipeCompilation:{recipeId:recipe.recipeId,schemaVersion:recipe.schemaVersion,objectCount:recipe.objects.length,status:'candidate',compiler:global.ReaderRecipeExporter?.VERSION||'RECRecipeExporter/6.0-reasoning-authority',allowPartial:recipe.options.allowPartial,formalRecipe:false,formalGates:{geometryReviewed:false,visualReviewed:false,icadReceiveTested:false}},
   validation:{algorithmicStatus:scores.algorithmicStatus||scores.qaStatus,benchmarkStatus:qa.status,foregroundIoU:n(scores.foregroundIoU),meanClusterIoU:n(scores.overall),semanticScore:n(scores.semanticScore),primitiveCoverage:n(scores.primitiveCoverage),editableCoverage:n(scores.editableCoverage),qaReasons:scores.qaReasons||[],benchmarkChecks:qa.checks||[],runtimeErrors:global.__runtimeErrors||0}
 };
};
A.download=function(record){const b=new Blob([JSON.stringify(record,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=`${record.analysisId}.analysis.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500);};
global.ReaderAnalysisRecordExporter=A;
})(window);
