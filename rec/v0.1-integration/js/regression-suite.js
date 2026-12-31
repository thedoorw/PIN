(function(global){
'use strict';
const STATUS={PASS:'PASS',PARTIAL:'PARTIAL',REVIEW:'REVIEW',FAIL:'FAIL',TIMEOUT:'TIMEOUT',UNAVAILABLE:'UNAVAILABLE'};
const RANK={PASS:4,PARTIAL:3,REVIEW:3,FAIL:2,UNAVAILABLE:1,TIMEOUT:0};
function summarize(cases){
 const counts={PASS:0,PARTIAL:0,REVIEW:0,FAIL:0,TIMEOUT:0,UNAVAILABLE:0};
 (cases||[]).forEach(c=>counts[c.status]=(counts[c.status]||0)+1);
 return{counts,total:(cases||[]).length,releaseBlocked:(counts.FAIL+counts.TIMEOUT+counts.UNAVAILABLE)>0,allRunnable:(counts.TIMEOUT+counts.UNAVAILABLE)===0};
}
function compareWithBaseline(current,baseline){
 const b=new Map((baseline||[]).map(x=>[x.id,x]));
 return(current||[]).map(c=>{const old=b.get(c.id),baselineStatus=c.baselineStatus||old?.status||null,regression=baselineStatus?((RANK[c.status]??-1)<(RANK[baselineStatus]??-1)):false;return Object.assign({},c,{baselineStatus,regression});});
}
function summarizeTriggers(cases){
 const curve=(cases||[]).filter(x=>x.gates?.curve?.triggered),gradient=(cases||[]).filter(x=>x.gates?.gradient?.triggered),parallel=(cases||[]).filter(x=>x.gates?.parallel?.status==='PASS');
 return{curveTriggeredIds:curve.map(x=>x.id),gradientTriggeredIds:gradient.map(x=>x.id),parallelGrammarIds:parallel.map(x=>x.id),negativeControlViolations:(cases||[]).filter(x=>x.controls?.curveGradientNegative&&(x.gates?.curve?.triggered||x.gates?.gradient?.triggered)).map(x=>x.id)};
}
global.ReaderRegressionSuite={STATUS,RANK,summarize,compareWithBaseline,summarizeTriggers};
})(window);
