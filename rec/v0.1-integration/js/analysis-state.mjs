(function(root,factory){
'use strict';
const api=factory(root);
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.ReaderAnalysisState=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(global){
'use strict';
const A={VERSION:'RECAnalysisState/3.0.0'};
const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
const now=()=>new Date().toISOString();
function base(seed={}){
 return Object.assign({
  version:A.VERSION,runId:null,stage:'idle',source:null,
  observation:null,hypotheses:null,decisions:null,geometryReasoning:null,humanCorrections:[],decisionTrace:[],
  segmentation:null,boundary:null,boundaryRecipe:null,boundaryGrammar:null,highLevelBoundaryRecipe:null,
  geometryKernel:null,geometrySelfTest:null,geometryDeterminism:null,primitives:null,topology:null,grammar:null,
  pageLayout:null,layoutDesign:null,layout:null,designAnalysis:null,review:{selectedObjectId:null,selectedHypothesisId:null,selectedGrammarId:null,correctedEvidence:[],reviewActions:[],reviewStatus:'unreviewed',decisionRevision:0,decisionHash:null,recipeHash:null},difference:null,traceIndex:{},professionalValidation:null,radial:null,fit:null,design:null,style:null,recipe:null,runtime:null,
  evidence:[],confidence:{},unresolved:[],warnings:[],errors:[],timestamps:{createdAt:now()}
 },seed);
}
A.create=function(seed={}){return base(seed);};
A.begin=function(state,source){
 const fresh=base();
 for(const key of Object.keys(fresh))if(!['timestamps'].includes(key))state[key]=fresh[key];
 state.version=A.VERSION;state.runId=`reader-run-${Date.now()}`;state.stage='source';state.source=clone(source);state.timestamps={createdAt:state.timestamps?.createdAt||now(),startedAt:now()};return state;
};
A.commit=function(state,stage,payload,evidence=[]){
 state.stage=stage;state[stage]=payload;state.timestamps[stage]=now();
 for(const e of evidence||[])state.evidence.push(Object.assign({stage,time:now()},clone(e)));
 return payload;
};
A.setObservation=function(state,observation){
 state.observation=observation;state.stage='observation';state.timestamps.observation=now();
 return observation;
};
A.setHypotheses=function(state,hypotheses){
 state.hypotheses=hypotheses;state.stage='hypotheses';state.timestamps.hypotheses=now();
 return hypotheses;
};
A.setDecisions=function(state,decisions){
 state.decisions=decisions;state.geometryReasoning=decisions;state.stage='decisions';state.timestamps.decisions=now();
 state.decisionTrace=clone(decisions?.trace||decisions?.decisions||[]);
 state.unresolved=clone(decisions?.unresolved||[]);
 return decisions;
};
A.addHumanCorrection=function(state,correction={}){
 const record={id:correction.id||`correction-${state.humanCorrections.length+1}`,targetId:correction.targetId||null,claim:clone(correction.claim||correction.value||null),reason:correction.reason||null,evidenceState:'corrected',createdAt:correction.createdAt||now()};
 state.humanCorrections.push(record);return record;
};
A.fail=function(state,stage,error){state.stage='failed';state.errors.push({stage,message:String(error?.message||error),time:now()});return state;};
A.snapshot=function(state){return JSON.parse(JSON.stringify(state,(k,v)=>k==='mask'||k==='imageData'?undefined:v));};
A.summary=function(state){return{version:state.version,runId:state.runId,stage:state.stage,observationHash:state.observation?.observationHash||null,hypothesisCount:state.hypotheses?.summary?.hypothesisCount||0,decisionCount:state.decisions?.summary?.decisionCount||((state.decisions?.summary?.boundaryDecisionCount||0)+(state.decisions?.summary?.primitiveDecisionCount||0)),unresolvedCount:state.decisions?.summary?.unresolvedCount||state.unresolved?.length||0,errorCount:state.errors.length,warningCount:state.warnings.length,professionalStatus:state.professionalValidation?.status||'NOT TESTED',selectedObjectId:state.review?.selectedObjectId||null};};
return A;
});
export default globalThis.ReaderAnalysisState;
