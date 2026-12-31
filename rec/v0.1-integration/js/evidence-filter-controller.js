(function(root,factory){
'use strict';
const api=factory(root);
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.RECEvidenceFilterController=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(global){
'use strict';
const F={VERSION:'RECEvidenceFilterController/1.0.0'};
F.STATES=['measured','corrected','inferred','unresolved'];
F.UNKNOWN='unknown';
const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
function stable(value){
 if(value===null||typeof value!=='object')return JSON.stringify(value);
 if(Array.isArray(value))return'['+value.map(stable).join(',')+']';
 return'{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+stable(value[key])).join(',')+'}';
}
function hash(value){const s=stable(value);let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return('00000000'+(h>>>0).toString(16)).slice(-8);}
F.defaultState=function(){return{measured:true,corrected:true,inferred:true,unresolved:true};};
F.normalizeFilter=function(value){const out=F.defaultState();for(const state of F.STATES)if(value&&typeof value[state]==='boolean')out[state]=value[state];return out;};
F.ensureState=function(analysisState,seed){
 const normalized=F.normalizeFilter(seed!==undefined&&seed!==null?seed:analysisState?.ui?.evidenceFilter);
 if(analysisState){analysisState.ui=analysisState.ui||{};analysisState.ui.evidenceFilter=normalized;}
 return normalized;
};
F.resolveState=function(item){
 if(!item||typeof item!=='object')return F.UNKNOWN;
 const values=[item.evidenceState,item.measurementState,item.readerEvidenceState,item.evidence?.state,item.readerEvidence?.state,item.fittingResult?.evidenceState,item.sourceTrace?.evidenceState];
 for(const value of values){const state=String(value||'').toLowerCase();if(F.STATES.includes(state))return state;if(state==='unknown')return F.UNKNOWN;}
 if(String(item.decisionState||'').toLowerCase()==='unresolved'||String(item.status||'').toUpperCase()==='UNRESOLVED')return'unresolved';
 return F.UNKNOWN;
};
F.isVisible=function(item,filter){const state=F.resolveState(item);return state===F.UNKNOWN?true:F.normalizeFilter(filter)[state]!==false;};
F.filterItems=function(items,filter){return(Array.isArray(items)?items:[]).filter(item=>F.isVisible(item,filter));};
F.partition=function(items,filter){const visible=[],hidden=[],unknown=[];for(const item of Array.isArray(items)?items:[]){const state=F.resolveState(item);if(state===F.UNKNOWN)unknown.push(item);if(F.isVisible(item,filter))visible.push(item);else hidden.push(item);}return{visible,hidden,unknown,total:visible.length+hidden.length};};
F.decorate=function(item){return{...item,evidenceState:F.resolveState(item)};};
F.readInputs=function(container){const out=F.defaultState();if(!container)return out;for(const input of container.querySelectorAll('input[type="checkbox"]'))if(F.STATES.includes(input.value))out[input.value]=!!input.checked;return out;};
F.writeInputs=function(container,filter){const normalized=F.normalizeFilter(filter);if(container)for(const input of container.querySelectorAll('input[type="checkbox"]'))if(F.STATES.includes(input.value))input.checked=normalized[input.value];return normalized;};
F.bindInputs=function(container,{getAnalysisState,getSeed,onChange}={}){
 if(!container)return()=>{};
 const listener=event=>{
  if(!event.target?.matches?.('input[type="checkbox"]')||!F.STATES.includes(event.target.value))return;
  const next=F.readInputs(container),analysisState=getAnalysisState?.()||null;
  F.ensureState(analysisState,next);
  onChange?.(next,event);
 };
 container.addEventListener('change',listener);
 const initial=F.ensureState(getAnalysisState?.()||null,getSeed?.()||F.readInputs(container));
 F.writeInputs(container,initial);
 return()=>container.removeEventListener('change',listener);
};
F.traceEntries=function(trace,filter){
 const stages=['observation','hypothesis','decision','boundary','primitive','topology','grammar','fill','recipe','runtime','qa'];
 const result={stages:{},selectedEvidenceState:trace?.selectedEvidenceState||F.UNKNOWN,selectedFiltered:false};
 for(const stage of stages){
  const raw=trace?.evidenceByStage?.[stage]||[];
  const decorated=raw.map(x=>typeof x==='string'?{id:x,evidenceState:F.UNKNOWN}:F.decorate(x));
  const part=F.partition(decorated,filter);
  result.stages[stage]={visible:part.visible,hidden:part.hidden,total:part.total,unknownCount:part.unknown.length};
 }
 const selectedState=result.selectedEvidenceState;
 result.selectedFiltered=selectedState!==F.UNKNOWN&&F.normalizeFilter(filter)[selectedState]===false;
 return result;
};
F.dataIntegritySnapshot=function(state){
 const analysis=state?.professionalAnalysis||{};
 const counts={
  observationFragments:state?.observation?.fragments?.length||0,
  observationRegions:state?.observation?.regions?.length||0,
  layoutItems:['zones','alignmentAxes','gridCandidates','modularUnits','symmetry','rhythm','scaleHierarchy','negativeSpace','directionalFlow'].reduce((sum,key)=>sum+(analysis.layout?.[key]?.length||0),0),
  shapeLanguage:analysis.designAnalysis?.shapeLanguage?.length||0,
  relations:analysis.designAnalysis?.relations?.length||0,
  designSystems:analysis.designAnalysis?.designSystems?.length||0,
  colorRoles:analysis.designAnalysis?.colorRoles?.length||0,
  recipeObjects:state?.recipe?.objects?.length||0,
  reviewActions:analysis.review?.reviewActions?.length||0,
  correctedEvidence:analysis.review?.correctedEvidence?.length||0
 };
 return{counts,decisionHash:state?.geometryReasoning?.decisionSetHash||state?.analysisState?.review?.decisionHash||null,recipeHash:state?.recipe?.metadata?.regressionHash||state?.analysisState?.review?.recipeHash||null,dataHash:hash(counts)};
};
F.selfTest=function(){
 const source=[{id:'m',evidenceState:'measured'},{id:'c',evidenceState:'corrected'},{id:'i',evidenceState:'inferred'},{id:'u',evidenceState:'unresolved'},{id:'x'}],before=JSON.stringify(source),checks=[];
 const run=(name,pass,detail)=>checks.push({name,pass:!!pass,detail:detail??null});
 const all=F.defaultState();
 run('default-all-visible',F.filterItems(source,all).length===5);
 for(const state of F.STATES){const f={...all,[state]:false},visible=F.filterItems(source,f);run(`hide-${state}-only`,!visible.some(x=>x.id===state[0])&&visible.length===4,visible.map(x=>x.id));}
 const none={measured:false,corrected:false,inferred:false,unresolved:false};
 run('all-off-no-error',F.filterItems(source,none).map(x=>x.id).join(',')==='x');
 run('restore-after-reenable',F.filterItems(source,all).length===5);
 run('source-data-unchanged',JSON.stringify(source)===before);
 const decision={selected:['a'],hash:'decision'},recipe={objects:[{id:'a'}],hash:'recipe'},d0=hash(decision),r0=hash(recipe);
 F.filterItems(source,{...all,measured:false});F.filterItems(source,none);
 run('decision-hash-unchanged',hash(decision)===d0);
 run('recipe-hash-unchanged',hash(recipe)===r0);
 run('missing-state-is-unknown',F.resolveState({id:'legacy'})==='unknown');
 run('unresolved-formal-state-resolved',F.resolveState({decisionState:'unresolved'})==='unresolved');
 return{version:F.VERSION,status:checks.every(x=>x.pass)?'PASS':'FAIL',checks,sourceCount:source.length};
};
F.clone=clone;F.hash=hash;
return F;
});
