(function(global){
'use strict';
const VERSION='RECRadialMotifQA/0.5.9';
const n=(v,d=5)=>Number.isFinite(Number(v))?+Number(v).toFixed(d):null;
function evaluate(input={}){
 const acceptance=input.acceptance||{},motif=input.motif||{},checks=[],reasons=[];
 const add=(id,pass,actual,target,severity='hard')=>{checks.push({id,pass:!!pass,actual,target,severity});if(!pass)reasons.push(id);};
 if(acceptance.status==='REJECTED'){
  add('negative-remains-rejected',motif.status==='NOT_APPLICABLE',motif.status,'NOT_APPLICABLE');
  add('negative-has-no-motif-objects',Number(input.motifObjectCount||0)===0,input.motifObjectCount||0,0);
  return{version:VERSION,status:checks.every(x=>x.pass)?'PASS':'FAIL',checks,reasons,metrics:{candidateCount:0,selectedComponentCount:0,medianSectorSimilarity:null}};
 }
 add('source-sector-sampling',motif.sourceDerived===true,motif.sourceDerived,true);
 add('no-default-template',motif.defaultTemplateUsed===false,motif.defaultTemplateUsed,false);
 add('sector-alignment-tested',Array.isArray(motif.phaseCandidates)&&motif.phaseCandidates.length>=2,motif.phaseCandidates?.length||0,'>=2');
 add('motif-candidate-exists',(motif.candidateCount||0)>=1,motif.candidateCount||0,'>=1');
 add('cross-sector-support',Number(motif.medianSectorSimilarity||0)>=.45,n(motif.medianSectorSimilarity||0),'>=0.45','review');
 add('selected-components',(motif.selectedComponentCount||0)>=1,motif.selectedComponentCount||0,'>=1');
 add('polar-topology',input.polarTopologyStatus==='PARTIAL'||input.polarTopologyStatus==='PASS',input.polarTopologyStatus,'PARTIAL|PASS');
 add('materialization',Number(input.motifObjectCount||0)>0,input.motifObjectCount||0,'>0');
 add('runtime-compatible-mode',['radialArray','expanded-inverse-mapped'].includes(motif.materializationMode),motif.materializationMode,'radialArray|expanded-inverse-mapped');
 add('no-inferred-default-geometry',Number(motif.inferredDefaultObjectCount||0)===0,motif.inferredDefaultObjectCount||0,0);
 const hardFail=checks.some(x=>x.severity==='hard'&&!x.pass),review=checks.some(x=>x.severity==='review'&&!x.pass);
 return{version:VERSION,status:hardFail?'FAIL':review?'REVIEW':'PASS',checks,reasons,metrics:{candidateCount:motif.candidateCount||0,selectedComponentCount:motif.selectedComponentCount||0,medianSectorSimilarity:n(motif.medianSectorSimilarity),phaseOffset:n(motif.selectedPhaseOffset),representativeSector:motif.representativeSector??null,materializationMode:motif.materializationMode||null,motifObjectCount:input.motifObjectCount||0}};
}
global.RECRadialMotifQA={VERSION,evaluate};
})(window);
