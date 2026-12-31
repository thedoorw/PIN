(function(global){
'use strict';
const catalog=global.POSTERLAD_BENCHMARK_CATALOG||{cases:[]};
const map=new Map((catalog.cases||[]).map(x=>[x.id,x]));
for(const [id,b] of Object.entries(global.READER_BENCHMARKS||{})){const c=map.get(id)||{};b.tier=c.tier||'golden';b.testPurpose=c.testPurpose||[];b.expected=c.expected||{};b.rights=c.rights||'embedded test asset';}
function inventory(models){const out={};for(const m of models||[])out[m.geometryType]=(out[m.geometryType]||0)+1;return out;}
global.ReaderBenchmarkPolicy={
 get(id){return map.get(id)||null;},
 evaluate(id,base){
  const c=map.get(id),truth=(global.READER_GOLDEN_TRUTHS||{})[id],expected={...(c?.expected||{}),...(truth?.expected||{})},reasons=[],checks=[];
  const add=(name,pass,actual,target)=>{checks.push({name,pass,actual,target});if(!pass)reasons.push(`${name}: ${JSON.stringify(actual)} / ${JSON.stringify(target)}`);};
  if(Number.isFinite(expected.minimumForegroundIoU))add('foreground-iou',base.foregroundIoU+1e-9>=expected.minimumForegroundIoU,+base.foregroundIoU.toFixed(6),expected.minimumForegroundIoU);
  const objectTarget=Number.isFinite(expected.objectCount)?expected.objectCount:expected.models;
  if(Number.isFinite(objectTarget))add('object-count',base.models===objectTarget,base.models,objectTarget);
  if(Number.isFinite(expected.holes))add('hole-count',base.holes===expected.holes,base.holes,expected.holes);
  if(Number.isFinite(expected.minimumHoles))add('minimum-holes',base.holes>=expected.minimumHoles,base.holes,`>=${expected.minimumHoles}`);
  const inv=base.typeInventory||inventory(base.modelList);
  for(const [type,count] of Object.entries(expected.typeInventory||{}))add(`type:${type}`,(inv[type]||0)===count,inv[type]||0,count);
  const strict=c?.tier==='golden'||!!truth;
  let status=base.algorithmicStatus;
  if(strict)status=checks.length&&checks.every(x=>x.pass)&&base.algorithmicStatus==='PASS'?'PASS':'FAIL';
  return{status,strict,tier:c?.tier||(truth?'golden':'unregistered'),checks,reasons,expected,baselineLabel:expected.noRegressionFrom||'Golden Truth v1.0',typeInventory:inv};
 }
};
})(window);
