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
const dir='/home/hatch/workspace/REC/v0.1-integration/regression-data/posterlad-75/';
const files=fs.readdirSync(dir).filter(f=>f.endsWith('.webp')).sort();
const results=[];
for(const f of files){
  try{
    const out=execFileSync('python3',
      ['/home/hatch/workspace/REC/tests/extract-contours.py',dir+f],
      {maxBuffer:64*1024*1024}).toString();
    const {contours,width,height}=JSON.parse(out);
    const filtered=contours.filter(x=>{
      const xs=x.points.map(p=>p.x),ys=x.points.map(p=>p.y);
      const tb=Math.min(...xs)<=1||Math.min(...ys)<=1||
        Math.max(...xs)>=498||Math.max(...ys)>=498;
      return !(tb&&x.area>37500);
    });
    const state=State.create(); State.begin(state,{name:f});
    Adapter.analyzeContours(state,filtered.map((x,i)=>({id:'c'+i,...x})),{width,height});
    results.push({file:f,contours:filtered.length,
      replaced:state.primitives.metrics.replacedCount.value,
      iou:state.primitives.metrics.meanIou.value,
      components:state.topology.metrics.componentCount.value,
      grammar:state.grammar.metrics.fieldCount.value,
      agreement:state.difference.recompositeAgreement,pixelAgreement:state.difference.pixelAgreement});
  }catch(e){ results.push({file:f,error:String(e.message).slice(0,80)}); }
}
const ok=results.filter(r=>r.iou!=null);
const ious=ok.map(r=>r.iou).sort((a,b)=>a-b);
console.log('total',files.length,'ok',ok.length,
  'iou median',ious[Math.floor(ious.length/2)],
  'iou>=0.9',ok.filter(r=>r.iou>=0.9).length,
  'iou<0.8',ok.filter(r=>r.iou<0.8).length);
console.log('weakest:',[...ok].sort((a,b)=>a.iou-b.iou).slice(0,8)
  .map(r=>`${r.file} ${r.iou}`).join('\n'));
fs.writeFileSync('/home/hatch/workspace/REC/v0.1-integration/POSTERLAD75-RESULTS.json',
  JSON.stringify(results,null,2));
