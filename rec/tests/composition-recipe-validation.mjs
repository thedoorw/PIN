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
const G=globalThis.RECGeometry, C=globalThis.RECComposition;
let fail=0; const check=(name,ok,detail='')=>{console.log((ok?'PASS':'FAIL'),name,detail);if(!ok)fail++;};

// 1. Synthetic occlusion: arc sector (circle behind rect) + rect front
const shapes=[
 {id:'back',type:'ARC_SECTOR',fill:'#ff0000',area:40000,parameters:{center:{x:200,y:200},outerRadius:140,innerRadius:0,startAngleDeg:90,endAngleDeg:270,spanDeg:180}},
 {id:'front',type:'RECTANGLE',fill:'#0000ff',area:56000,parameters:{center:{x:280,y:200},width:160,height:350}}
];
const comp=C.analyzeComposition(shapes);
const back=comp.layers.find(l=>l.id==='back');
check('occlusion completion',back.completed&&back.finalType==='CIRCLE',JSON.stringify(back));
check('occlusion order front first',comp.layerOrder[0]==='front',comp.layerOrder.join(','));
check('recomposite agreement',comp.recompositeAgreement>=0.99,String(comp.recompositeAgreement));

// 2. TYPE_BLOCK synthetic
const glyphs=[];
for(let i=0;i<8;i++)glyphs.push({id:'g'+i,type:'POLYGON',fill:'#111111',area:700,parameters:{points:[{x:50+i*45,y:160},{x:78+i*45,y:160},{x:78+i*45,y:200},{x:50+i*45,y:200}]}});
const tb=C.induceTypeBlocks(glyphs);
check('type block induction',tb.length===1&&tb[0].glyphCount===8&&tb[0].lineHeight===40,JSON.stringify(tb[0]||null));

// 3. Recipe roundtrip on PL-050 local contours
const data=JSON.parse(fs.readFileSync('/home/hatch/workspace/REC/v0.1-integration/data/pl050-contours.json','utf8'));
const contours=data.contours||data;
const state=State.create();State.begin(state,{name:'PL-050'});
Adapter.analyzeContours(state,contours.map((x,i)=>({id:'c'+i,...x})),{width:500,height:500});
const recipe=Adapter.exportRecipe(state);
check('recipe export',recipe.kind==='REC_RECIPE'&&recipe.shapes.length>0,`${recipe.shapes.length} shapes fields=${Object.keys(recipe.fields).join('/')}`);
const variant=Adapter.generateVariant(recipe,{scale:2,palette:['#101010','#e0e0e0']});
// variant shape at (2x,2y) must match original at (x,y) for sampled points
let agree=0,total=0;
for(let i=0;i<recipe.shapes.length;i++){
  const o=recipe.shapes[i],v=variant.shapes[i];
  for(let y=10;y<500;y+=17)for(let x=10;x<500;x+=17){
    total++;
    if(G.shapeContains(o,x,y)===G.shapeContains(v,x*2,y*2))agree++;
  }
}
check('variant scale fidelity',agree/total>=0.999,`${(agree/total).toFixed(4)}`);
check('variant palette',variant.shapes.every(s=>['#101010','#e0e0e0'].includes(s.fill)));
console.log(fail?`${fail} FAIL`:'ALL PASS');
process.exit(fail?1:0);
// appended checks run via separate invocation below
