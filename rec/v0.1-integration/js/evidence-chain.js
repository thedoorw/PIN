(function(global){
'use strict';
const E={VERSION:'RECEvidenceChain/3.2.0',STATES:['measured','corrected','inferred','unresolved']};
const n=v=>Number.isFinite(Number(v))?+Number(v).toFixed(6):null;
function stateFor(m,r){
 if(m.reviewStatus==='confirmed')return'corrected';
 if(m.selectionStatus==='rejected'||m.selectionStatus==='unresolved'||r?.selectionStatus==='rejected'||r?.selectionStatus==='unresolved')return'unresolved';
 if(r?.evidenceState&&E.STATES.includes(r.evidenceState))return r.evidenceState;
 const e=Number(r?.normalizedRmse),c=Number(r?.confidence??m.fitConfidence??0);
 if(Number.isFinite(e)&&e<=.025&&c>=.82)return'measured';
 if(c>=.58)return'inferred';
 return'unresolved';
}
E.build=function(models,ctx={}){
 const membership=ctx.grammar?.membership||{},relations=ctx.topology?.relations||[],pipelineDecisions=ctx.geometryReasoning?.decisions||[],modelDecisions=ctx.geometryReasoning?.modelGate?.decisions||[],reasoningDecisions=[...pipelineDecisions,...modelDecisions],reasoningByGroup=Object.fromEntries(reasoningDecisions.map(d=>[d.groupId,d])),reasoningByModel=Object.fromEntries(modelDecisions.map(d=>[d.modelId,d])),reasoningByHash=Object.fromEntries([...(ctx.geometryReasoning?.trace||pipelineDecisions),...modelDecisions].filter(d=>d.decisionHash).map(d=>[d.decisionHash,d]));
 const objects=(models||[]).map(m=>{
  const r=m.fittingResult||null,confidence=n(r?.confidence??m.fitConfidence??0),decision=reasoningByModel[m.id]||reasoningByHash[m.boundaryDecisionHash]||reasoningByGroup[`model:${m.id}`]||null,evidenceState=decision?.status==='unresolved'?'unresolved':stateFor(m,r),sourceContour=m.outer||m.points||null;
  return{
   objectId:m.id,
   sourceContourId:`contour:${m.id}`,
   sourceContourPointCount:Array.isArray(sourceContour)?sourceContour.length:0,
   sourceRegion:m.layer||null,
   fittingMethod:r?.method||m.readerSemantic||m.geometryType||'generic-contour-fit',
   candidateType:r?.type||m.readerGeometryCandidate||m.geometryType||null,
   geometryError:{rmsePixels:n(r?.rmsePixels),normalizedRmse:n(r?.normalizedRmse),coverage:n(r?.coverage)},
   fittingScores:r?{complexity:n(r.complexity),topology:n(r.topologyScore),editability:n(r.editabilityScore),grammar:n(r.grammarScore),runtime:n(r.runtimeScore),total:n(r.totalScore)}:null,
   confidence,
   evidenceState,
   selectionStatus:decision?.status==='unresolved'?'unresolved':(m.selectionStatus||r?.selectionStatus||'selected'),
   geometryDecision:decision?{status:decision.status,selectedType:decision.selectedType||decision.geometryType,recipeEligible:decision.recipeEligible,reason:decision.reason,decisionHash:decision.decisionHash}:null,
   rejectionReasons:[...(r?.rejectionReasons||[]),...(m.candidateCompetition?.rejectionReasons||[])],
   candidateRanking:(m.candidateCompetition?.candidates||[]).slice(0,8).map(c=>({type:c.type,totalScore:n(c.totalScore),normalizedRmse:n(c.normalizedRmse),valid:c.valid!==false,method:c.method})),
   topologyRelations:relations.filter(x=>x.from===m.id||x.to===m.id),
   grammarMembership:membership[m.id]||[],
   contourInvariant:m.contourInvariant||null,
   analysisRunId:ctx.analysisRunId||null
  };
 });
 return{version:E.VERSION,objects,summary:E.summarize(objects),status:objects.some(o=>o.evidenceState==='unresolved')?'REVIEW':'PASS',geometryReasoning:{status:ctx.geometryReasoning?.status||'NOT_RUN',decisionSetHash:ctx.geometryReasoning?.decisionSetHash||null}};
};
E.summarize=function(objects){
 const counts={measured:0,corrected:0,inferred:0,unresolved:0},selection={selected:0,partial:0,rejected:0,unresolved:0};let rmse=0,rmseN=0;
 for(const o of objects||[]){counts[o.evidenceState]=(counts[o.evidenceState]||0)+1;selection[o.selectionStatus]=(selection[o.selectionStatus]||0)+1;if(Number.isFinite(o.geometryError?.normalizedRmse)){rmse+=o.geometryError.normalizedRmse;rmseN++;}}
 return{objectCount:(objects||[]).length,counts,selection,meanNormalizedRmse:rmseN?n(rmse/rmseN):null,traceable:(objects||[]).every(o=>o.sourceContourId&&o.fittingMethod&&o.analysisRunId),reasoningDecisionCount:(objects||[]).filter(o=>o.geometryDecision).length,reasoningTraceable:(objects||[]).length>0&&(objects||[]).every(o=>o.evidenceState==='unresolved'||!!o.geometryDecision?.decisionHash)};
};
E.attachToRecipe=function(recipe,chain){
 const byId=Object.fromEntries((chain?.objects||[]).map(o=>[o.objectId,o]));
 for(const o of recipe?.objects||[]){const e=byId[o.readerSourceModelId||o.id];if(e)o.readerEvidence={sourceContourId:e.sourceContourId,sourceContourPointCount:e.sourceContourPointCount,sourceRegion:e.sourceRegion,fittingMethod:e.fittingMethod,candidateType:e.candidateType,geometryError:e.geometryError,fittingScores:e.fittingScores,confidence:e.confidence,evidenceState:e.evidenceState,selectionStatus:e.selectionStatus,geometryDecision:e.geometryDecision,rejectionReasons:e.rejectionReasons,candidateRanking:e.candidateRanking,topologyRelations:e.topologyRelations,grammarMembership:e.grammarMembership,contourInvariant:e.contourInvariant,analysisRunId:e.analysisRunId};}
 if(recipe?.metadata)recipe.metadata.evidenceChain={version:chain?.version,status:chain?.status,summary:chain?.summary};return recipe;
};
global.RECEvidenceChain=E;
})(window);
