import {createRequire} from 'module';
import {execFileSync} from 'child_process';
import fs from 'fs';
const req=createRequire(import.meta.url);
const base='/home/hatch/workspace/REC/v0.1-integration/js/';
globalThis.RECGeometry=req(base+'rec-current-geometry.js');
globalThis.RECLayerComponents=req(base+'rec-current-layer.js');
globalThis.RECComposition=req(base+'rec-current-composition.js');
const Adapter=req(base+'rec-engine-adapter.js');
const State=req(base+'analysis-state.js');
const manifest=JSON.parse(fs.readFileSync(
 '/home/hatch/workspace/REC/v0.1-integration/regression-data/standard-10/manifest.standard10.json','utf8'));
const results=[];
for(const c of manifest.cases){
  const img='/home/hatch/workspace/REC/v0.1-integration/'+c.imagePath;
  if(!fs.existsSync(img)){console.log(c.id,c.name,'IMAGE MISSING');continue;}
  const out=execFileSync('python3',
    ['/home/hatch/workspace/REC/tests/extract-contours.py',img],
    {maxBuffer:64*1024*1024}).toString();
  const {contours,width,height}=JSON.parse(out);
  // drop dominant background contour (largest, near full canvas)
  const filtered=contours.filter(x=>{
    const xs=x.points.map(p=>p.x),ys=x.points.map(p=>p.y);
    const touchesBorder=Math.min(...xs)<=1||Math.min(...ys)<=1||
      Math.max(...xs)>=498||Math.max(...ys)>=498;
    return !(touchesBorder&&x.area>37500); // background region >15% canvas
  });
  const state=State.create(); State.begin(state,{id:c.id,name:c.name});
  const t=Date.now();
  Adapter.analyzeContours(state,filtered.map((x,i)=>({id:'c'+i,...x})),{width,height});
  const types={};
  for(const s of state.primitives.shapes) types[s.type]=(types[s.type]||0)+1;
  const row={id:c.id,name:c.name,contours:filtered.length,
    replaced:state.primitives.metrics.replacedCount.value,
    meanIou:state.primitives.metrics.meanIou.value,types,
    components:state.topology.metrics.componentCount.value,
    completed:state.topology.metrics.completedCount.value,
    grammarFields:state.grammar.metrics.fieldCount.value,
    fill:state.fill.summary,agreement:state.difference.recompositeAgreement,
    ms:Date.now()-t};
  results.push(row);
  console.log(c.id,c.name,'contours',row.contours,'replaced',row.replaced,
    'iou',row.meanIou,'components',row.components,'completed',row.completed,
    'grammar',row.grammarFields,'agreement',row.agreement,row.ms+'ms',
    JSON.stringify(types));
}
fs.writeFileSync('/home/hatch/workspace/REC/v0.1-integration/STANDARD10-RESULTS.json',
  JSON.stringify(results,null,2));
