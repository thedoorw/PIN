import {createRequire} from 'module';
import fs from 'fs';
const req=createRequire(import.meta.url);
const base='/home/hatch/workspace/REC/v0.1-integration/js/';
globalThis.RECGeometry=req(base+'rec-current-geometry.js');
globalThis.RECLayerComponents=req(base+'rec-current-layer.js');
globalThis.RECComposition=req(base+'rec-current-composition.js');
const Adapter=req(base+'rec-engine-adapter.js');
const State=req(base+'analysis-state.js');
const circlePts=(cx,cy,r,n=48)=>Array.from({length:n},(_,i)=>{
  const a=i/n*2*Math.PI;return{x:cx+r*Math.cos(a),y:cy+r*Math.sin(a)};});
const synthetic=[
 {id:'ring1',fill:'#1a71af',points:circlePts(130,140,90),holes:[circlePts(130,140,72)]},
 {id:'ring2',fill:'#e74211',points:circlePts(130,140,55),holes:[circlePts(130,140,41)]},
 {id:'disc',fill:'#f8a90c',points:circlePts(290,120,55)},
 {id:'bar',fill:'#111111',points:[{x:250,y:220},{x:370,y:220},{x:370,y:245},{x:250,y:245}]},
 {id:'bar2',fill:'#111111',points:[{x:250,y:265},{x:370,y:265},{x:370,y:290},{x:250,y:290}]},
 {id:'bar3',fill:'#111111',points:[{x:250,y:310},{x:370,y:310},{x:370,y:335},{x:250,y:335}]}
];
function run(name,contours,opts){
  const st=State.create();State.begin(st,{name});
  Adapter.analyzeContours(st,contours,opts);
  return {name,contours,shapes:st.primitives.shapes,
    metrics:{replaced:st.primitives.metrics.replacedCount.value,
      total:st.primitives.metrics.shapeCount.value,
      iou:st.primitives.metrics.meanIou.value,
      components:st.topology.metrics.componentCount.value,
      grammar:st.grammar.metrics.fieldCount.value,
      pixel:st.difference.pixelAgreement,
      coverage:st.difference.coverageAgreement,
      recomposite:st.difference.recompositeAgreement}};
}
const pl050=JSON.parse(fs.readFileSync(
 '/home/hatch/workspace/REC/v0.1-integration/data/pl050-contours.json','utf8'));
const cs=pl050.contours.filter(c=>c.area<200000).map((c,i)=>({id:'c'+i,...c}));
const out=[run('synthetic-proxy',synthetic,{width:400,height:400}),
           run('PL-050-local',cs,{width:500,height:500})];
fs.writeFileSync('/tmp/eight-view-state.json',JSON.stringify(out));
for(const r of out)console.log(r.name,JSON.stringify(r.metrics));
