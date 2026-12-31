(function(root,factory){
'use strict';
const api=factory(root);
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.RECReasoningRuntimeController=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(global){
'use strict';

const C={
 VERSION:'RECReasoningRuntimeController/0.7.1',
 STATUS:Object.freeze({DECIDED:'DECIDED',FALLBACK_USED:'FALLBACK_USED',UNRESOLVED:'UNRESOLVED'})
};

const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));
const finite=v=>Number.isFinite(Number(v));
const clamp=v=>Math.max(0,Math.min(1,Number(v)||0));
const hash=v=>global.RECObservationCapture?.hash
 ?global.RECObservationCapture.hash(v)
 :String(JSON.stringify(v||{}).split('').reduce((a,c)=>((a*31)+c.charCodeAt(0))>>>0,2166136261));

function candidateScore(candidate){
 const fit=candidate?.fit||{},scores=candidate?.scores||{},e=candidate?.evidence||{};
 const models=Array.isArray(fit.models)?fit.models.length:0;
 if(!models)return-Infinity;
 const quality=finite(scores.geometryForegroundIoU)?Number(scores.geometryForegroundIoU):finite(scores.foregroundIoU)?Number(scores.foregroundIoU):finite(fit.diagnostics?.semanticScore)?Number(fit.diagnostics.semanticScore):0;
 const confidence=finite(e.confidence)?Number(e.confidence):finite(candidate.confidence)?Number(candidate.confidence):0;
 const priority=finite(candidate.priority)?Number(candidate.priority):0;
 const semantic=e.status==='PASS'?.12:0;
 return quality*100+confidence*20+priority+semantic+Math.min(8,Math.log2(models+1));
}

function summarizePipeline(pipeline){
 const materialized=pipeline?.primitive?.materialized||{},primitiveDecisions=pipeline?.primitive?.decisions||{},boundaryDecisions=pipeline?.boundary?.decisions||{};
 const modelCount=Number(materialized?.summary?.modelCount??materialized?.models?.length??0)||0;
 const grammarCount=Number(materialized?.summary?.grammarCount??materialized?.grammars?.length??0)||0;
 const primitiveSelected=Number(primitiveDecisions?.summary?.selectedCount)||0;
 const primitiveEligible=Number(primitiveDecisions?.summary?.recipeEligibleCount)||0;
 const boundarySelected=Number(boundaryDecisions?.summary?.selectedCount)||0;
 const unresolved=Number(pipeline?.summary?.unresolvedCount)||0;
 const decisionCount=(Number(pipeline?.summary?.boundaryDecisionCount)||0)+(Number(pipeline?.summary?.primitiveDecisionCount)||0);
 const trace=Array.isArray(pipeline?.trace)?pipeline.trace:[];
 const hasBoundaryTrace=trace.some(x=>x.phase==='boundary'||x.phase==='grouping');
 const hasPrimitiveTrace=trace.some(x=>x.phase==='primitive');
 const traceComplete=hasBoundaryTrace&&hasPrimitiveTrace&&!!pipeline?.decisionSetHash;
 const unresolvedRatio=decisionCount?clamp(unresolved/decisionCount):(unresolved?1:0);
 return{modelCount,grammarCount,primitiveSelected,primitiveEligible,boundarySelected,unresolved,decisionCount,traceCount:trace.length,traceComplete,unresolvedRatio,pipelineStatus:pipeline?.status||'UNAVAILABLE'};
}

C.evaluate=function(pipeline,candidates=[],opts={}){
 const summary=summarizePipeline(pipeline),fallbacks=(candidates||[]).filter(c=>Array.isArray(c?.fit?.models)&&c.fit.models.length>0).map(c=>({...c,controllerScore:candidateScore(c)})).sort((a,b)=>b.controllerScore-a.controllerScore),bestFallback=fallbacks[0]||null,domain=opts.domainDecision||null,domainAccepted=!!domain&&domain.accepted===true&&domain.validationStatus==='PASS'&&Number(domain.recipeObjectCount||0)>0;
 const minModels=Math.max(1,Number(opts.minReasonedModels)||1),maxUnresolvedRatio=finite(opts.maxUnresolvedRatio)?Number(opts.maxUnresolvedRatio):.35;
 const provenance=pipeline?.provenance||{};
 const hardConstraintEvidence=Array.isArray(pipeline?.boundary?.constraints?.results)||Array.isArray(pipeline?.primitive?.constraints?.results)||Number(pipeline?.boundary?.constraints?.summary?.evaluated||0)>0||Number(pipeline?.primitive?.constraints?.summary?.evaluated||0)>0;
 const counterfactualEvidence=provenance.counterfactualRuntimeValidation===true&&Number(pipeline?.counterfactual?.summary?.evaluated||0)>0;
 const topologyEvidence=provenance.booleanTopologyCompilerUsed===true&&provenance.topologyCompilationValidated===true;
 const groupingEvidence=provenance.globalGroupingDecisionEngineUsed===true&&provenance.globalGroupingDecisionEngineAuthoritative===true;
 const recipeGateEvidence=provenance.modelRecipeGateUsed===true;
 const reasoningAvailable=!!pipeline&&summary.modelCount>=minModels&&summary.primitiveSelected>0&&summary.traceComplete&&provenance.primitiveFittingAfterBoundaryDecision===true&&hardConstraintEvidence&&counterfactualEvidence&&groupingEvidence&&recipeGateEvidence;
 const reasoningStable=reasoningAvailable&&summary.unresolvedRatio<=maxUnresolvedRatio&&(summary.pipelineStatus==='PASS'||(summary.grammarCount>0&&topologyEvidence));
 const forceFallback=opts.forceFallback===true;
 let status,selectedCandidateId=null,reason;
 if(domainAccepted){status=C.STATUS.DECIDED;selectedCandidateId=domain.id||'domain-geometry-solver';reason=domain.reason||'domain-reasoning-accepted';}
 else if(reasoningStable&&!forceFallback){status=C.STATUS.DECIDED;selectedCandidateId='geometry-reasoning';reason=summary.pipelineStatus==='PASS'?'reasoning-chain-complete':'reasoning-chain-selected-with-bounded-review';}
 else if(bestFallback){status=C.STATUS.FALLBACK_USED;selectedCandidateId=bestFallback.id||'legacy-candidate';reason=forceFallback?(opts.forceFallbackReason||'reasoning-semantic-conflict'):(reasoningAvailable?'reasoning-confidence-insufficient':'reasoning-materialization-unavailable');}
 else{status=C.STATUS.UNRESOLVED;reason=forceFallback?'forced-fallback-candidate-unavailable':(!pipeline?'reasoning-pipeline-unavailable':'no-authoritative-drawable-candidate');}
 const trace=[
  {phase:'authority-observation',status:pipeline?.observationHash?'PASS':'UNAVAILABLE',observationHash:pipeline?.observationHash||null},
  {phase:'authority-reasoning-evaluation',status:domainAccepted||reasoningStable?'PASS':'REVIEW',reasoningAvailable,reasoningStable,evidence:{hardConstraintEvidence,counterfactualEvidence,topologyEvidence,groupingEvidence,recipeGateEvidence},summary},
  ...(domain?[{phase:'authority-domain-evaluation',status:domainAccepted?'PASS':'REVIEW',domain:{id:domain.id||null,type:domain.type||null,accepted:domain.accepted===true,validationStatus:domain.validationStatus||'UNAVAILABLE',recipeObjectCount:Number(domain.recipeObjectCount||0),confidence:finite(domain.confidence)?Number(domain.confidence):null}}]:[]),
  {phase:'authority-candidate-selection',status,selectedCandidateId,reason,fallbackRanking:fallbacks.map(c=>({id:c.id||'candidate',score:+c.controllerScore.toFixed(4),modelCount:c.fit.models.length,evidence:c.evidence||null}))}
 ];
 const result={version:C.VERSION,authority:'GEOMETRY_REASONING_BRAIN',status,selectedCandidateId,reason,reasoningAvailable,reasoningStable,domainPrimary:domainAccepted,domainDecision:domain?clone(domain):null,fallbackUsed:status===C.STATUS.FALLBACK_USED,unresolved:status===C.STATUS.UNRESOLVED,summary,policy:{minReasonedModels:minModels,maxUnresolvedRatio,forceFallback,requires:{hardConstraints:true,counterfactualRuntime:true,authoritativeGrouping:true,modelRecipeGate:true,validatedTopologyForReviewDecision:true}},trace};
 result.authorityDecisionHash=hash({observationHash:pipeline?.observationHash||null,decisionSetHash:pipeline?.decisionSetHash||null,status,selectedCandidateId,reason,summary,domain:result.domainDecision,ranking:trace[trace.length-1].fallbackRanking});
 return result;
};

function reasonedFit(pipeline,seg,authority){
 const materialized=pipeline?.primitive?.materialized||{},models=clone(materialized.models||[]),background=seg?.background?.hex||'#ffffff';
 const inheritedHash=pipeline?.primitive?.decisions?.decisions?.find(d=>d.recipeEligible)?.decisionHash||pipeline?.decisionSetHash||authority.authorityDecisionHash;
 const observationIds=[...new Set((pipeline?.boundary?.hypotheses?.groups||[]).flatMap(g=>g.sourceIds||[]))];
 for(const m of models){
  m.boundaryDecisionHash=m.boundaryDecisionHash||inheritedHash;
  m.sourceObservationIds=m.sourceObservationIds?.length?m.sourceObservationIds:observationIds;
  m.reasoningAuthorityHash=authority.authorityDecisionHash;
 }
 return{models,background,occlusionGraph:[],method:'geometry-reasoning-authoritative-v0.7',reviewMode:'automatic',reasoningPrimary:true,reasoningAuthority:authority,diagnostics:{profile:seg?.profile||null,reasoningPrimary:true,reasoningAuthorityStatus:authority.status,reasoningAuthorityHash:authority.authorityDecisionHash,reasoningMaterializedModelCount:models.length,reasoningMaterializedGrammarCount:materialized.grammars?.length||0}};
}

function fallbackFit(candidate,pipeline,authority){
 const fit=clone(candidate?.fit||{models:[]});
 fit.models=Array.isArray(fit.models)?fit.models:[];
 fit.reviewMode='automatic';
 fit.reasoningPrimary=false;
 fit.method=`geometry-reasoning-controlled-fallback:${candidate?.id||fit.method||'legacy'}`;
 fit.reasoningAuthority=authority;
 fit.diagnostics={...(fit.diagnostics||{}),reasoningPrimary:false,reasoningAuthorityStatus:authority.status,reasoningAuthorityHash:authority.authorityDecisionHash,fallbackCandidateId:candidate?.id||null,fallbackReason:authority.reason};
 const observationIds=[...new Set((pipeline?.boundary?.hypotheses?.groups||[]).flatMap(g=>g.sourceIds||[]))];
 for(const m of fit.models){
  m.reasoningAuthorityHash=authority.authorityDecisionHash;
  if(!m.sourceObservationIds?.length&&observationIds.length)m.sourceObservationIds=observationIds;
 }
 return fit;
}

function domainSupportFit(candidate,pipeline,authority,seg){
 const fit=clone(candidate?.fit||{models:[]});
 fit.models=Array.isArray(fit.models)?fit.models:[];
 fit.background=fit.background||seg?.background?.hex||'#ffffff';
 fit.reviewMode='automatic';
 fit.reasoningPrimary=false;
 fit.reasoningDomainPrimary=true;
 fit.method=`geometry-reasoning-domain-primary:${authority.domainDecision?.type||'domain'}:analysis-support:${candidate?.id||'none'}`;
 fit.reasoningAuthority=authority;
 fit.diagnostics={...(fit.diagnostics||{}),reasoningPrimary:false,reasoningDomainPrimary:true,reasoningAuthorityStatus:authority.status,reasoningAuthorityHash:authority.authorityDecisionHash,domainSolverId:authority.selectedCandidateId,analysisSupportCandidateId:candidate?.id||null};
 const observationIds=[...new Set((pipeline?.boundary?.hypotheses?.groups||[]).flatMap(g=>g.sourceIds||[]))];
 for(const m of fit.models){m.reasoningAuthorityHash=authority.authorityDecisionHash;if(!m.sourceObservationIds?.length&&observationIds.length)m.sourceObservationIds=observationIds;}
 return fit;
}

C.select=function({pipeline,segmentation,candidates=[],options={}}={}){
 const authority=C.evaluate(pipeline,candidates,options);
 let fit=null;
 if(authority.status===C.STATUS.DECIDED&&authority.domainPrimary){const support=[...candidates].filter(c=>Array.isArray(c?.fit?.models)&&c.fit.models.length).sort((a,b)=>candidateScore(b)-candidateScore(a))[0]||null;fit=domainSupportFit(support,pipeline,authority,segmentation);}
 else if(authority.status===C.STATUS.DECIDED)fit=reasonedFit(pipeline,segmentation,authority);
 else if(authority.status===C.STATUS.FALLBACK_USED){const selected=(candidates||[]).find(c=>(c.id||'legacy-candidate')===authority.selectedCandidateId)||[...candidates].filter(c=>Array.isArray(c?.fit?.models)&&c.fit.models.length).sort((a,b)=>candidateScore(b)-candidateScore(a))[0];fit=fallbackFit(selected,pipeline,authority);}
 else fit={models:[],background:segmentation?.background?.hex||'#ffffff',occlusionGraph:[],method:'geometry-reasoning-unresolved-v0.7',reviewMode:'automatic',reasoningPrimary:false,reasoningAuthority:authority,diagnostics:{profile:segmentation?.profile||null,reasoningAuthorityStatus:authority.status,reasoningAuthorityHash:authority.authorityDecisionHash}};
 if(pipeline){pipeline.runtimeAuthority=authority;pipeline.provenance={...(pipeline.provenance||{}),runtimeAuthorityControllerUsed:true,reasoningBrainAuthoritative:true,legacyCandidateDirectSelectionUsed:false,controlledFallbackUsed:authority.fallbackUsed};pipeline.summary={...(pipeline.summary||{}),runtimeAuthorityStatus:authority.status,runtimeAuthorityFallbackUsed:authority.fallbackUsed};}
 return{fit,authority,pipeline};
};

C.summarizePipeline=summarizePipeline;
C.candidateScore=candidateScore;
return C;
});
