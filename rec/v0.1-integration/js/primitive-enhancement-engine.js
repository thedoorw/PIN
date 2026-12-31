(function(global){
'use strict';
const P={VERSION:'RECPrimitiveEnhancement/2.0'};
const n=v=>Number.isFinite(Number(v))?+Number(v).toFixed(6):null;
function fromCompetition(m){
 const c=m.candidateCompetition;if(!c?.candidates?.length)return[];
 return c.candidates.map(x=>({modelId:m.id,type:x.type,valid:x.valid!==false,method:x.method,rmsePixels:n(x.rmsePixels),normalizedRmse:n(x.normalizedRmse),coverage:n(x.coverage),complexity:n(x.complexity),topologyScore:n(x.topologyScore),editabilityScore:n(x.editabilityScore),grammarScore:n(x.grammarScore),runtimeScore:n(x.runtimeScore),totalScore:n(x.totalScore),confidence:n(x.confidence),selectionStatus:x===c.selected?c.status:'candidate',rejectionReasons:x.rejectionReasons||[],source:'central-candidate-competition'}));
}
P.analyze=function(models){
 const candidates=[],bestByModel={},selectionCounts={selected:0,partial:0,rejected:0,unresolved:0};
 for(const m of models||[]){const list=fromCompetition(m);candidates.push(...list);const selected=list.find(x=>x.selectionStatus!=='candidate')||list[0]||null;if(selected)bestByModel[m.id]=selected;const st=m.selectionStatus||'selected';selectionCounts[st]=(selectionCounts[st]||0)+1;}
 const ranked=[...candidates].sort((a,b)=>(b.totalScore||0)-(a.totalScore||0));
 return{version:P.VERSION,status:(models||[]).some(m=>['rejected','unresolved'].includes(m.selectionStatus))?'REVIEW':'PASS',candidates,ranked,bestByModel,selectionCounts,counts:candidates.reduce((a,c)=>(a[c.type]=(a[c.type]||0)+1,a),{}),selectionPolicy:['normalized-rmse','coverage','topology','complexity','editability','grammar-compression','runtime-renderability'],centralCompetition:true};
};
global.RECPrimitiveEnhancementEngine=P;
})(window);
