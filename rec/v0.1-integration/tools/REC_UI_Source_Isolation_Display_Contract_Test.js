'use strict';
const fs=require('fs');
const path=require('path');
const root=path.resolve(__dirname,'..');
const modules=[
  ['analysis-workspace-renderer',require(path.join(root,'js','analysis-workspace-renderer.js'))],
  ['reconstruction-workspace-renderer',require(path.join(root,'js','reconstruction-workspace-renderer.js'))]
];
const cases=[
  ['sourcePixelsUsed true',{status:'PASS',sourcePixelsUsed:true},'FAIL'],
  ['sourcePixelsUsed false',{status:'PASS',sourcePixelsUsed:false},'PASS'],
  ['sourcePixelLeakDetected true',{status:'PASS',sourcePixelLeakDetected:true},'FAIL'],
  ['sourcePixelLeakDetected false',{status:'PASS',sourcePixelLeakDetected:false},'PASS'],
  ['sourcePixelIsolationPassed true',{status:'PASS',sourcePixelIsolationPassed:true},'PASS'],
  ['sourcePixelIsolationPassed false',{status:'PASS',sourcePixelIsolationPassed:false},'FAIL'],
  ['field missing',{status:'PASS'},'NOT TESTED'],
  ['module unavailable',{status:'UNAVAILABLE'},'UNAVAILABLE'],
  ['module missing',null,'UNAVAILABLE'],
  ['conflict',{status:'PASS',sourcePixelsUsed:false,sourcePixelIsolationPassed:false},'VALIDATION REQUIRED']
];
const checks=[];
for(const [moduleName,api] of modules){
  for(const [name,runtimeResult,expected] of cases){
    const actual=api.sourceIsolationStatus({runtimeResult});
    checks.push({module:moduleName,name,expected,actual,pass:actual===expected});
  }
}
const report={kind:'REC_UI_Source_Isolation_Display_Contract_Test',status:checks.every(x=>x.pass)?'PASS':'FAIL',checks};
const output=process.argv[2];
if(output)fs.writeFileSync(output,JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
process.exit(report.status==='PASS'?0:1);
