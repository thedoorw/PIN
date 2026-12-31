(function(global){
'use strict';
const VERSION='RECRadialFoundationQA/0.5.9';
const n=(v,d=5)=>Number.isFinite(Number(v))?+Number(v).toFixed(d):null;
function evaluate(input={}){
 const acceptance=input.acceptance||{},centers=input.centerCandidates||[],boundaries=input.ringBoundaries||[],bands=input.ringBands||[],sectors=input.sectors||null,correction=input.correction||null;
 const checks=[],reasons=[];
 const add=(id,pass,actual,target,severity='hard')=>{checks.push({id,pass:!!pass,actual,target,severity});if(!pass)reasons.push(id);};
 if(acceptance.status==='REJECTED'){
  add('negative-radial-rejection',acceptance.status==='REJECTED',acceptance.status,'REJECTED');
  return{version:VERSION,status:reasons.length?'FAIL':'PASS',checks,reasons,metrics:{centerCandidateCount:centers.length,ringBoundaryCount:boundaries.length,ringBandCount:bands.length,sectorCount:sectors?.count||0}};
 }
 add('radial-subject-accepted',acceptance.status==='ACCEPTED',acceptance.status,'ACCEPTED');
 add('multiple-center-candidates',centers.length>=2,centers.length,'>=2','review');
 add('selected-center-measured',centers.some(x=>x.selected&&x.evidenceState==='measured'),centers.filter(x=>x.selected).map(x=>x.evidenceState),'measured');
 add('measured-ring-boundaries',boundaries.length>=3,boundaries.length,'>=3');
 add('monotonic-ring-boundaries',boundaries.every((x,i)=>i===0||x.radius>boundaries[i-1].radius),boundaries.map(x=>n(x.radius)),'strictly increasing');
 add('sector-supported',!!sectors&&[6,8,10,12,16].includes(sectors.count),sectors?.count||null,'6|8|10|12|16');
 add('sector-confidence',Number(sectors?.confidence||0)>=.35,n(sectors?.confidence||0),'>=0.35','review');
 add('correction-evidence',!!correction&&['source','affine','projective'].includes(correction.mode),correction?.mode||null,'source|affine|projective');
 add('no-default-motif',input.motifStatus==='NOT_IMPLEMENTED',input.motifStatus,'NOT_IMPLEMENTED');
 add('no-inferred-ring-widths-in-recipe',input.inferredRingWidthObjectCount===0,input.inferredRingWidthObjectCount,0);
 const hardFail=checks.some(x=>x.severity==='hard'&&!x.pass),review=checks.some(x=>x.severity==='review'&&!x.pass);
 return{version:VERSION,status:hardFail?'FAIL':review?'REVIEW':'PASS',checks,reasons,metrics:{centerCandidateCount:centers.length,selectedCenterSpreadPx:n(input.centerSpreadPx||0),ringBoundaryCount:boundaries.length,ringBandCount:bands.length,sectorCount:sectors?.count||0,sectorPhaseDeg:n(sectors?.phaseDeg),sectorConfidence:n(sectors?.confidence),correctionMode:correction?.mode||null}};
}
global.RECRadialFoundationQA={VERSION,evaluate};
})(window);
