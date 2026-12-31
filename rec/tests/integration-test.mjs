import {createRequire} from 'module';
const req=createRequire(import.meta.url);
const base='/home/hatch/workspace/REC/v0.1-integration/js/';
globalThis.RECGeometry=req(base+'rec-current-geometry.js');
globalThis.RECLayerComponents=req(base+'rec-current-layer.js');
globalThis.RECComposition=req(base+'rec-current-composition.js');
const Adapter=req(base+'rec-engine-adapter.js');
const State=req(base+'analysis-state.js');
const {cases}=req('/home/hatch/workspace/REC/preview/rec/selftest/proxy-cases.js');
for(const c of cases){
  if(!c.shapes||!c.shapes.length){console.log(c.name,'SKIP no shapes');continue;}
  const state=State.create(); State.begin(state,{name:c.name});
  const contours=c.shapes.map((s,i)=>({id:'c'+i,fill:s.fill,points:s.points,holes:s.holes||[]}));
  Adapter.analyzeContours(state,contours);
  console.log(c.name,
    'boundary',state.boundary.contourCount,
    'primitive',state.primitives.metrics.replacedCount.value+'/'+state.primitives.metrics.shapeCount.value,
    'iou',state.primitives.metrics.meanIou.value,
    'topology',state.topology.metrics?.componentCount.value,
    'grammarFields',state.grammar.metrics?.fieldCount.value,
    'fill',state.fill.status,
    'agreement',state.difference.recompositeAgreement);
}
