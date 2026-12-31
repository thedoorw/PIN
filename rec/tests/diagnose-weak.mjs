import {createRequire} from 'module';
import {execFileSync} from 'child_process';
const req=createRequire(import.meta.url);
const base='/home/hatch/workspace/REC/v0.1-integration/js/';
globalThis.RECGeometry=req(base+'rec-current-geometry.js');
globalThis.RECLayerComponents=req(base+'rec-current-layer.js');
globalThis.RECComposition=req(base+'rec-current-composition.js');
globalThis.RECAIOcclusion=req(base+'rec-ai-occlusion.js');
const Adapter=req(base+'rec-engine-adapter.js');
const State=req(base+'analysis-state.js');
const dir='/home/hatch/workspace/REC/v0.1-integration/regression-data/posterlad-75/';
for(const f of process.argv.slice(2)){
  const out=execFileSync('python3',['/home/hatch/workspace/REC/tests/extract-contours.py',dir+f],{maxBuffer:64*1024*1024}).toString();
  const {contours,width,height}=JSON.parse(out);
  const filtered=contours.filter(x=>{
    const xs=x.points.map(p=>p.x),ys=x.points.map(p=>p.y);
    const tb=Math.min(...xs)<=1||Math.min(...ys)<=1||Math.max(...xs)>=498||Math.max(...ys)>=498;
    return !(tb&&x.area>37500);
  });
  const state=State.create(); State.begin(state,{name:f});
  const t0=Date.now();
  Adapter.analyzeContours(state,filtered.map((x,i)=>({id:'c'+i,...x})),{width,height});
  console.log(`\n${f} ${width}x${height} contours=${filtered.length} ms=${Date.now()-t0} iou=${state.primitives.metrics.meanIou.value} replaced=${state.primitives.metrics.replacedCount.value} pixelAgreement=${state.difference.pixelAgreement} coverage=${state.difference.coverageAgreement} recomposite=${state.difference.recompositeAgreement} grammar=${state.grammar.metrics.fieldCount.value}`);
  const shapes=[...state.primitives.shapes].sort((a,b)=>(b.area||0)*(1-(b.iou||0))-(a.area||0)*(1-(a.iou||0)));
  for(const s of shapes.slice(0,12)){
    const c=filtered[Number(s.id.slice(1))];
    const xs=c.points.map(p=>p.x),ys=c.points.map(p=>p.y);
    console.log(` ${s.id} ${s.type} replaced=${s.replaced} iou=${s.iou} area=${s.area} fill=${s.fill} pts=${c.points.length} bbox=${Math.min(...xs)},${Math.min(...ys)}-${Math.max(...xs)},${Math.max(...ys)} loss=${Math.round((s.area||0)*(1-(s.iou||0)))} reason=${s.reason}`);
  }
}
