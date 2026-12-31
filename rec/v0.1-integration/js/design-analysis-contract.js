(function(root,factory){
'use strict';
const api=factory();
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.RECDesignAnalysisContract=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const C={VERSION:'RECDesignAnalysisContract/1.0.0'};
C.STATUSES=['PASS','PARTIAL','REVIEW','FAIL','VALIDATION REQUIRED','NOT TESTED','UNAVAILABLE','UNRESOLVED'];
C.DECISIONS=['selected','rejected','unresolved','candidate','measured-fallback'];
const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));
const round=(v,d=5)=>Number.isFinite(Number(v))?+Number(v).toFixed(d):null;
C.item=function(id,family,parameters={},options={}){
 return{
  id:String(id||family||'item'),family:String(family||'unclassified'),parameters:clone(parameters),
  sourceIds:[...new Set((options.sourceIds||[]).filter(Boolean).map(String))],
  confidence:round(options.confidence??0),residual:round(options.residual??null),
  status:C.STATUSES.includes(options.status)?options.status:'VALIDATION REQUIRED',
  decisionState:C.DECISIONS.includes(options.decisionState)?options.decisionState:'candidate',
  evidenceState:options.evidenceState||'unknown',hardConstraints:clone(options.hardConstraints||[]),
  rejectionReason:options.rejectionReason||null,method:options.method||null,affectedObjectIds:[...new Set((options.affectedObjectIds||options.sourceIds||[]).filter(Boolean).map(String))]
 };
};
C.empty=function(){return{
 version:C.VERSION,status:'VALIDATION REQUIRED',
 layout:{canvasFrame:null,safeArea:null,cropBoundary:null,zones:[],alignmentAxes:[],gridCandidates:[],selectedGrid:null,modularUnits:[],visualCenter:null,weightedCenter:null,symmetry:[],rhythm:[],scaleHierarchy:[],negativeSpace:[],directionalFlow:[],cropStrategy:null,observations:null,hypotheses:null,decisions:null},
 designAnalysis:{shapeLanguage:[],relations:[],designSystems:[],colorRoles:[],metrics:{}},
 review:{selectedObjectId:null,selectedHypothesisId:null,selectedGrammarId:null,correctedEvidence:[],reviewActions:[],reviewStatus:'unreviewed',decisionRevision:0,decisionHash:null,recipeHash:null},
 difference:{status:'NOT TESTED',geometry:null,topology:null,appearance:null,objectLevel:[]},
 traceIndex:{},validation:{status:'VALIDATION REQUIRED',checks:[],errors:[],warnings:[]}
};};
C.validate=function(value){
 const errors=[],warnings=[],checks=[];const add=(name,pass,detail)=>{checks.push({name,pass:!!pass,detail:detail??null});if(!pass)errors.push(name);};
 add('single-analysis-state',!!value&&!!value.layout&&!!value.designAnalysis&&!!value.review&&!!value.difference);
 const layout=value?.layout||{};
 for(const key of ['canvasFrame','safeArea','cropBoundary','zones','alignmentAxes','gridCandidates','modularUnits','visualCenter','weightedCenter','symmetry','rhythm','scaleHierarchy','negativeSpace','directionalFlow','cropStrategy'])add(`layout-field:${key}`,Object.prototype.hasOwnProperty.call(layout,key));
 const items=[];for(const key of ['zones','alignmentAxes','gridCandidates','modularUnits','symmetry','rhythm','scaleHierarchy','negativeSpace','directionalFlow'])if(Array.isArray(layout[key]))items.push(...layout[key]);for(const key of ['canvasFrame','safeArea','cropBoundary','visualCenter','weightedCenter','cropStrategy','selectedGrid'])if(layout[key])items.push(layout[key]);
 for(const item of items){if(!Array.isArray(item.sourceIds))warnings.push(`missing-source-ids:${item.id||'unknown'}`);if(item.status&&!C.STATUSES.includes(item.status))errors.push(`invalid-status:${item.id||'unknown'}:${item.status}`);}
 add('formal-layout-decisions',!!layout.decisions&&Array.isArray(layout.decisions.selected)&&Array.isArray(layout.decisions.rejected)&&Array.isArray(layout.decisions.unresolved));
 add('object-trace-index',value?.traceIndex&&typeof value.traceIndex==='object');
 const status=errors.length?'FAIL':warnings.length?'PARTIAL':'PASS';return{status,checks,errors:[...new Set(errors)],warnings:[...new Set(warnings)]};
};
C.snapshot=clone;
return C;
});
