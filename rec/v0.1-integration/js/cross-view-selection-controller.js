(function(root,factory){'use strict';const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.RECCrossViewSelectionController=api;})(typeof globalThis!=='undefined'?globalThis:this,function(global){
'use strict';
const X={VERSION:'RECCrossViewSelectionController/1.1.0'};
function arr(v){return Array.isArray(v)?v:[];}
function uniq(v){return[...new Set(v.filter(Boolean).map(String))];}
function includesId(value,id){if(value==null)return false;if(typeof value==='string')return value===id;if(Array.isArray(value))return value.some(x=>includesId(x,id));if(typeof value==='object')return Object.values(value).some(x=>includesId(x,id));return false;}
function stateOf(item){return global.RECEvidenceFilterController?.resolveState(item)||item?.evidenceState||item?.measurementState||'unknown';}
function entry(id,item){return{id:String(id),evidenceState:stateOf(item)};}
X.build=function(state){
 const trace={},models=state.fit?.models||[],recipe=state.recipe||{},observation=state.observation||{},hyp=state.geometryHypotheses||{},dec=state.geometryReasoning||{},topology=state.modelTopology||{},grammar=state.posterladGrammar||{},boundary=state.boundary||{},fill=state.fillSeparation||{};
 const fragments=arr(observation.fragments),hypotheses=[...arr(hyp.groups),...arr(hyp.hypotheses)],decisions=[...arr(dec.decisions),...arr(dec.trace)],topologyRelations=[...arr(topology.relations),...arr(topology.edges)],grammarItems=[...arr(grammar.families),...arr(grammar.groups),...arr(state.geometryReasoning?.integrated?.grammarPromotion?.families)],boundaryItems=[...arr(boundary.contours),...arr(boundary.fragments),...arr(boundary.components)],fillItems=[...arr(fill.items),...arr(fill.objects)];
 for(const model of models){
  const id=String(model.id),sourceObservationIds=uniq([...(model.sourceObservationIds||[]),...(model.readerSourceObservationIds||[]),...(model.sourceContourIds||[])]);
  if(!sourceObservationIds.length)for(const f of fragments)if(includesId(f,id))sourceObservationIds.push(f.id);
  const observationRecords=sourceObservationIds.map(oid=>entry(oid,fragments.find(f=>String(f.id)===String(oid))||{measurementState:'unknown'}));
  const hypothesisRecords=hypotheses.filter(x=>includesId(x,id)||sourceObservationIds.some(s=>includesId(x,s))).map(x=>entry(x.id||x.hypothesisId||x.groupId,x));
  const decisionRecords=decisions.filter(x=>includesId(x,id)||sourceObservationIds.some(s=>includesId(x,s))).map(x=>entry(x.id||x.decisionId||x.groupId,x));
  const boundaryRecords=boundaryItems.filter(x=>includesId(x,id)||sourceObservationIds.some(s=>includesId(x,s))).map(x=>entry(x.id||x.contourId||x.componentId,x));
  const topologyRecords=topologyRelations.filter(r=>includesId(r,id)).map(r=>entry(r.id||`${r.type||r.relation}:${r.a||r.sourceId||''}:${r.b||r.targetId||''}`,r));
  const grammarRecords=grammarItems.filter(g=>includesId(g,id)).map(g=>entry(g.id||g.grammarId||g.type,g));
  const fillRecords=fillItems.filter(f=>includesId(f,id)).map(f=>entry(f.id||f.objectId||f.modelId,f));
  if(!fillRecords.length&&model.layer)fillRecords.push(entry(model.layer,model));
  const recipeObjects=arr(recipe.objects).filter(o=>o.readerSourceModelId===id||o.sourceModelId===id||includesId(o.readerEvidence,id));
  const recipeRecords=recipeObjects.map(o=>entry(o.id,o));
  const qa=state.scores?.differenceDiagnostics||{},qaRecord={id:`qa-${id}`,evidenceState:stateOf(model)};
  const primitiveRecord=entry(id,model);
  trace[id]={
   objectId:id,selectedEvidenceState:stateOf(model),
   observationIds:uniq(observationRecords.map(x=>x.id)),hypothesisIds:uniq(hypothesisRecords.map(x=>x.id)),decisionIds:uniq(decisionRecords.map(x=>x.id)),boundaryIds:uniq(boundaryRecords.map(x=>x.id)),primitiveIds:uniq([id,model.readerGeometryCandidate]),topologyIds:uniq(topologyRecords.map(x=>x.id)),grammarIds:uniq(grammarRecords.map(x=>x.id)),fillIds:uniq(fillRecords.map(x=>x.id)),recipeObjectIds:uniq(recipeRecords.map(x=>x.id)),runtimeObjectIds:uniq(recipeRecords.map(x=>x.id)),
   evidenceByStage:{observation:observationRecords,hypothesis:hypothesisRecords,decision:decisionRecords,boundary:boundaryRecords,primitive:[primitiveRecord],topology:topologyRecords,grammar:grammarRecords,fill:fillRecords,recipe:recipeRecords,runtime:recipeRecords,qa:[qaRecord]},
   qa:{fitConfidence:model.fitConfidence??null,boundaryMismatch:qa.ratios?.boundaryMismatch??null,holeMismatch:qa.ratios?.holeMismatch??null,colorMismatch:qa.ratios?.colorMismatch??null},status:model.reviewStatus||'unreviewed'
  };
 }
 return trace;
};
X.select=function(state,objectId,source='professional-ui'){if(!state)return null;state.selectedModelId=objectId||null;if(state.analysisState){state.analysisState.review=state.analysisState.review||{};state.analysisState.review.selectedObjectId=state.selectedModelId;state.analysisState.review.selectionSource=source;}global.dispatchEvent?.(new CustomEvent('rec:selection-changed',{detail:{objectId:state.selectedModelId,source}}));return state.selectedModelId;};
X.trace=function(state,objectId){return state?.professionalAnalysis?.traceIndex?.[objectId]||X.build(state)[objectId]||null;};
return X;
});
