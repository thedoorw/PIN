(function(root,factory){
'use strict';const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.RECQualityReleaseGate=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const Q={VERSION:'RECQualityReleaseGate/1.2.0'};
const num=v=>Number.isFinite(Number(v))?Number(v):0;
Q.evaluate=function(ctx={}){
 const reasons=[],hard=[],policy=ctx.policyStatus||'UNAVAILABLE',runtime=ctx.runtimeResult||{},validation=runtime.validation||ctx.runtimeValidation||{},reasoning=ctx.reasoning||{},authority=ctx.reasoningAuthority||reasoning.runtimeAuthority||null,summary=reasoning.summary||{},topology=ctx.topology||{},recipe=ctx.recipe||{},fit=ctx.fit||{},radial=ctx.radialSolver||null;
 const unresolved=num(summary.unresolvedCount||summary.modelUnresolvedCount||reasoning.modelGate?.summary?.unresolvedCount),partialDrawable=num(summary.modelPartialDrawableCount||reasoning.modelGate?.summary?.partialDrawableCount),modelCount=(fit.models||[]).length,relationCount=num(summary.topologyRelationCount??topology.summary?.relationCount??topology.relations?.length),objects=(recipe.objects||[]).filter(o=>!o.readerLayoutGuide),traceMissingObservation=objects.filter(o=>!Array.isArray(o.readerObservationIds)||!o.readerObservationIds.length).length,traceMissingDecision=objects.filter(o=>!(o.readerDecisionHash||o.readerGeometryDecisionHash)).length;
 if(authority?.status==='UNRESOLVED')hard.push('reasoning-authority-unresolved');
 if(authority?.status==='DECIDED'&&authority?.reasoningAvailable!==true&&authority?.domainPrimary!==true)hard.push('reasoning-decision-without-complete-evidence');
 if(authority?.status==='DECIDED'&&authority?.domainPrimary===true&&authority?.domainDecision?.validationStatus!=='PASS')hard.push('domain-decision-without-validation-pass');
 if(reasoning?.provenance?.counterfactualRuntimeValidation!==true)hard.push('counterfactual-runtime-not-proven');
 if(reasoning?.provenance?.primitiveFittingAfterBoundaryDecision!==true)hard.push('primitive-fitting-bypassed-boundary-decision');
 if(reasoning?.provenance?.modelRecipeGateUsed!==true)hard.push('model-recipe-gate-not-used');
 if(authority?.status==='FALLBACK_USED')reasons.push(`reasoning-controlled-fallback:${authority.selectedCandidateId||'unknown'}`);
 if(ctx.runtimeErrors>0)hard.push('browser-runtime-errors');
 if(ctx.selfTest?.status==='FAIL')hard.push('geometry-self-test-fail');
 if(topology.status==='FAIL')hard.push('topology-validation-fail');
 if(runtime.status==='FAIL'||validation.status==='FAIL'||(runtime.failures||[]).length)hard.push('recipe-runtime-fail');
 if(runtime.sourcePixelsUsed===true)hard.push('source-pixel-isolation-fail');
 if(radial?.validation?.status==='FAIL')hard.push('radial-hard-constraint-fail');
 if(traceMissingObservation)hard.push(`missing-observation-trace:${traceMissingObservation}`);
 if(traceMissingDecision)hard.push(`missing-decision-trace:${traceMissingDecision}`);
 if(recipe.options?.exportBlocked)reasons.push('recipe-export-blocked');
 if(unresolved>0)reasons.push(`unresolved:${unresolved}`);
 if(partialDrawable>0)reasons.push(`partial-drawable:${partialDrawable}`);
 if(modelCount>0&&objects.length===0)reasons.push('no-drawable-recipe-objects');
 if(modelCount>0&&relationCount>Math.max(24,modelCount*4))reasons.push(`topology-density-review:${relationCount}/${modelCount}`);
 if(radial&&radial.status!=='REJECTED'&&(radial.status!=='PASS'||(radial.provenance?.unresolved||[]).length))reasons.push('radial-review-required');
 if((fit.diagnostics?.primitiveCoverage||0)<.25&&modelCount>=5)reasons.push('primitive-coverage-low');
 let status=policy;
 if(hard.length)status='FAIL';
 else if(policy==='FAIL')status='FAIL';
 else if(reasons.length){status=policy==='PASS'?'REVIEW':(['UNAVAILABLE','NOT_APPLICABLE'].includes(policy)?'REVIEW':policy);if(status==='PASS')status='REVIEW';}
 else if(policy==='PASS'&&validation.status==='PASS'&&runtime.status==='PASS'&&runtime.sourcePixelsUsed===false)status='PASS';
 else if(policy==='PASS')status='REVIEW';
 return{version:Q.VERSION,status,policyStatus:policy,hardFailures:hard,reviewReasons:reasons,metrics:{unresolved,partialDrawable,modelCount,recipeObjectCount:objects.length,topologyRelationCount:relationCount,traceMissingObservation,traceMissingDecision,primitiveCoverage:num(fit.diagnostics?.primitiveCoverage),reasoningAuthorityStatus:authority?.status||'UNAVAILABLE'},formalPassEligible:status==='PASS'&&!hard.length&&!reasons.length};
};
return Q;
});
