'use strict';
const path=require('path');
const root=path.resolve(__dirname,'..');
function load(name){return require(path.join(root,'js',name));}
global.RECGenerateContracts=load('rec-generate-contracts.js');
global.RECGenerateParameterModel=load('rec-generate-parameter-model.js');
global.RECGenerateConstraintGraph=load('rec-generate-constraint-graph.js');
global.RECGenerateCanonicalizer=load('rec-generate-canonicalizer.js');
global.RECGenerateVariantEngine=load('rec-generate-variant-engine.js');
global.RECGenerateQA=load('rec-generate-qa.js');
const C=global.RECGenerateContracts,Z=global.RECGenerateCanonicalizer,V=global.RECGenerateVariantEngine,G=global.RECGenerateConstraintGraph,Q=global.RECGenerateQA;
const source={
 kind:'icad-auto-drawing-recipe',schemaVersion:'2.0',recipeId:'source-unit',revision:1,producer:{name:'REC',version:'0.8.1'},metadata:{qaStatus:'PARTIAL',sourceName:'unit.png'},
 document:{id:'d',units:'px',coordinateSpace:'absolute',width:240,height:180},canvas:{width:240,height:180,background:'#ffffff'},
 objects:[
  {id:'c1',type:'circle',center:{x:60,y:70},radius:18,groupId:'rings',readerEvidenceState:'measured',readerDecisionStatus:'selected',style:{fill:'#111111'}},
  {id:'c2',type:'circle',center:{x:60,y:70},radius:32,groupId:'rings',readerEvidenceState:'measured',readerDecisionStatus:'selected',style:{fill:'#eeeeee'}},
  {id:'l1',type:'line',a:{x:130,y:30},b:{x:200,y:30},groupId:'lines',readerEvidenceState:'measured',readerDecisionStatus:'selected',style:{stroke:'#222222',strokeWidth:2}},
  {id:'l2',type:'line',a:{x:130,y:55},b:{x:200,y:55},groupId:'lines',readerEvidenceState:'measured',readerDecisionStatus:'selected',style:{stroke:'#222222',strokeWidth:2}},
  {id:'l3',type:'line',a:{x:130,y:80},b:{x:200,y:80},groupId:'lines',readerEvidenceState:'measured',readerDecisionStatus:'selected',style:{stroke:'#222222',strokeWidth:2}},
  {id:'u1',type:'circle',center:{x:210,y:150},radius:8,readerEvidenceState:'unresolved',readerDecisionStatus:'unresolved',style:{fill:'#ff0000'}}
 ]
};
const checks=[];const check=(name,pass,detail=null)=>checks.push({name,pass:!!pass,detail});
const sourceHash=C.hash(source);const canResult=Z.canonicalize(source,{sourceRecipeHash:'source-sha-placeholder'}),can=canResult.canonical;
check('canonicalizer-pass',canResult.status==='PASS');
check('source-recipe-immutable',C.hash(source)===sourceHash);
check('source-trace-preserved',can.sourceRecipeId===source.recipeId&&can.sourceRecipeHash==='source-sha-placeholder');
check('unresolved-blocked',can.blockedElements.some(x=>x.objectId==='u1')&&!can.designSystem.primitives.some(x=>x.sourceObjectId==='u1'));
check('parameters-have-targets',can.parameters.every(p=>p.affectedObjectIds.length||p.target.scope==='canvas'));
check('concentric-family',can.designSystem.grammars.some(g=>g.family==='Concentric'));
check('parallel-family',can.designSystem.grammars.some(g=>g.family==='Parallel'));
check('constraint-graph-built',can.constraints.some(c=>c.type==='concentric')&&can.constraints.some(c=>c.type==='parallel'));
const renamed=C.clone(source);renamed.recipeId='different-recipe-id';renamed.metadata.sourceName='different-file.webp';const canRenamed=Z.canonicalize(renamed,{sourceRecipeHash:'different-parent-hash'}).canonical;
check('filename-title-invariant',can.canonicalHash===canRenamed.canonicalHash,{a:can.canonicalHash,b:canRenamed.canonicalHash});
const radiusParam=can.parameters.find(p=>p.target.objectId==='c1'&&p.target.path==='radius');
const fillParam=can.parameters.find(p=>p.target.objectId==='c1'&&p.target.path==='style.fill');
const ringCount=can.parameters.find(p=>p.target.scope==='grammar'&&p.target.path==='count'&&p.affectedGrammarIds.some(id=>can.designSystem.grammars.find(g=>g.grammarId===id)?.family==='Concentric'));
const variant=V.create(can,{parameterOverrides:{[radiusParam.parameterId]:20,[fillParam.parameterId]:'#123456',[ringCount.parameterId]:3},seed:44});
check('variant-created',variant.status==='PASS',variant.constraintEvaluation?.summary);
check('parent-canonical-immutable',variant.canonicalImmutable===true);
check('parent-source-immutable',variant.sourceImmutable===true&&C.hash(can.sourceRecipeSnapshot)===C.hash(source));
check('unresolved-not-generated',!variant.generative.objects.some(o=>o.id==='u1'));
check('grammar-count-expanded',variant.generative.objects.filter(o=>o.id==='c1'||o.id==='c2'||String(o.id).startsWith('c1__gen')).length>=3);
check('palette-change-does-not-change-other-geometry',variant.generative.objects.find(o=>o.id==='c2').radius===source.objects.find(o=>o.id==='c2').radius);
check('parent-traceability',variant.generative.parentCanonicalRecipeId===can.canonicalRecipeId&&variant.generative.parentSourceRecipeId===can.sourceRecipeId);
const same=V.create(can,{parameterOverrides:{[radiusParam.parameterId]:20,[fillParam.parameterId]:'#123456',[ringCount.parameterId]:3},seed:44});
check('variant-hash-stable',same.generative.variantHash===variant.generative.variantHash);
const r1=V.randomize(can,{seed:99,count:4}),r2=V.randomize(can,{seed:99,count:4});
check('seed-determinism',r1.map(x=>x.generative?.variantHash).join('|')===r2.map(x=>x.generative?.variantHash).join('|'));
const invalid=V.create(can,{parameterOverrides:{[radiusParam.parameterId]:-999},seed:1});
check('invalid-range-rejected',invalid.status==='FAIL'&&invalid.rolledBack===true,invalid.errors);
const solved=G.solve(can.sourceRecipeSnapshot,C.clone(can.sourceRecipeSnapshot.objects.filter(o=>o.id!=='u1')),can.constraints);
check('constraint-solver-terminates',!!solved&&['PASS','REVIEW','FAIL'].includes(solved.status));
const qa=Q.validate(can,variant.generative);
check('variant-qa-technical-pass',qa.status==='PASS',qa);
check('variant-release-remains-validation-required',qa.releaseStatus==='VALIDATION REQUIRED');
const zs=Z.selfTest(),vs=V.selfTest();check('canonicalizer-self-test',zs.status==='PASS',zs);check('variant-engine-self-test',vs.status==='PASS',vs);
const report={kind:'rec-generate-unit-test',version:'0.8.x-dev',status:checks.every(x=>x.pass)?'PASS':'FAIL',checks,summary:{total:checks.length,passed:checks.filter(x=>x.pass).length,failed:checks.filter(x=>!x.pass).length},hashes:{sourceHash,canonicalHash:can.canonicalHash,variantHash:variant.generative?.variantHash}};
console.log(JSON.stringify(report,null,2));
if(report.status!=='PASS')process.exit(1);
