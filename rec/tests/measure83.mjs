import {createRequire} from 'module';
import {execFileSync} from 'child_process';
import {readdirSync,writeFileSync} from 'fs';
const req=createRequire(import.meta.url);
const base='/home/hatch/workspace/REC/v0.1-integration/js/';
globalThis.RECGeometry=req(base+'rec-current-geometry.js');
globalThis.RECLayerComponents=req(base+'rec-current-layer.js');
globalThis.RECComposition=req(base+'rec-current-composition.js');
globalThis.RECAIOcclusion=req(base+'rec-ai-occlusion.js');
const Adapter=req(base+'rec-engine-adapter.js');
const State=req(base+'analysis-state.js');
const PL=readdirSync('v0.1-integration/regression-data/posterlad-75')
 .filter(f=>f.endsWith('.webp')).sort().map(f=>({title:f,file:'v0.1-integration/regression-data/posterlad-75/'+f}));
const PIECES=[...PL,
 ...['TS-01-circle-panel','TS-02-painting','TS-04-amex-card','TS-06-hoboken-mural'].map(n=>({title:n,file:'research-data/crops/'+n+'.jpg'})),
 ...['EH-01-poster','EH-02-poster','EH-03-borough','EH-04-santurce'].map(n=>({title:n,file:'research-data/crops/'+n+'.jpg'}))];
const shard=Number(process.argv[2]||0),shards=Number(process.argv[3]||1);
const out=[];
PIECES.forEach((p,i)=>{if(i%shards!==shard)return;
 const t0=Date.now();
 const raw=execFileSync('python3',['tests/extract-contours.py',p.file],
  {maxBuffer:64*1024*1024,env:{...process.env,REC_TEXTURE_MASK:'auto'}}).toString();
 const {contours,width,height}=JSON.parse(raw);
 const filtered=contours.filter(x=>{const xs=x.points.map(q=>q.x),ys=x.points.map(q=>q.y);
  const tb=Math.min(...xs)<=1||Math.min(...ys)<=1||Math.max(...xs)>=width-2||Math.max(...ys)>=height-2;
  return !(tb&&x.area>0.15*width*height);});
 const state=State.create();State.begin(state,{name:p.file});
 Adapter.analyzeContours(state,filtered.map((x,j)=>({id:'c'+j,...x})),{width,height,aiMode:process.env.REC_AI_MODE||'balanced'});
 const types={};for(const s of state.primitives.shapes)types[s.type]=(types[s.type]||0)+1;
 const g=state.grammar.posterlad||{};
 const fields=(state.grammar.metrics.fieldCount.value||0)+(g.typeBlocks?.length||0)+
  (g.massingFields?.length||0)+(g.glyphFields?.length||0)+(g.pathFields?.length||0);
 out.push({title:p.title,iou:state.primitives.metrics.meanIou.value,
  replaced:state.primitives.metrics.replacedCount.value,count:filtered.length,
  pixel:state.difference.pixelAgreement,recomp:state.difference.recompositeAgreement,
  fields,freeform:types.FREEFORM||0,aiAccepted:state.aiOcclusion?.accepted||0,ms:Date.now()-t0});
});
writeFileSync(`/tmp/measure83-${shard}.json`,JSON.stringify(out));
console.log(shard,out.length);
