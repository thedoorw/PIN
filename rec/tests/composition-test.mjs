import {createRequire} from 'module';
const req=createRequire(import.meta.url);
globalThis.RECGeometry=req('../preview/rec/runtime/geometry_replacement_engine.js');
const C=req('../preview/rec/runtime/composition_engine.js');
// 1. red half-circle (visible) occluded by blue rect
const shapes1=[
 {id:'red',type:'ARC_SECTOR',fill:'#c00',parameters:{center:{x:200,y:200},outerRadius:120,innerRadius:0,startAngleDeg:90,endAngleDeg:270,spanDeg:180}},
 {id:'blue',type:'RECTANGLE',fill:'#00c',parameters:{center:{x:280,y:200},width:160,height:240,angleDeg:0}}];
console.log('case1',JSON.stringify(C.analyzeComposition(shapes1),null,1));
// 2. ring band occluded by circle
const shapes2=[
 {id:'ring',type:'ARC_BAND',fill:'#0a0',parameters:{center:{x:180,y:200},outerRadius:110,innerRadius:80,startAngleDeg:60,endAngleDeg:300,spanDeg:240}},
 {id:'disc',type:'CIRCLE',fill:'#fa0',parameters:{center:{x:280,y:200},radius:70}}];
const r2=C.analyzeComposition(shapes2);
console.log('case2 order',r2.layerOrder,'agreement',r2.recompositeAgreement,JSON.stringify(r2.layers.map(l=>[l.id,l.finalType,l.completed,l.occludedRatio])));
// 3. concentric induction
const rings=[40,70,100].map((r,i)=>({id:'r'+i,type:'RING',fill:'#123',parameters:{center:{x:200,y:200},outerRadius:r+6,innerRadius:r-6}}));
console.log('concentric',JSON.stringify(C.induceConcentric(rings)));
// 4. no occluder: arc alone must not complete
const r4=C.analyzeComposition([shapes1[0]]);
console.log('case4 no-occluder completed?',r4.layers[0].completed);
// 5. end-to-end from raster: red circle behind blue rect + concentric rings behind disc
import {rasterize,outerContour} from './mask-contour.mjs';
const G=globalThis.RECGeometry;
function visibleShape(id,fill,mask){
  const contour=outerContour(mask,400,400);
  const cls=G.classifyContour(contour);
  return {id,fill,type:cls.type,parameters:cls.parameters,iou:cls.iou};
}
const redMask=rasterize(400,400,(x,y)=>Math.hypot(x-200,y-200)<=120 && !(x>=200&&x<360&&y>=80&&y<320));
const blueMask=rasterize(400,400,(x,y)=>x>=200&&x<360&&y>=80&&y<320);
const s5=[visibleShape('red','#c00',redMask),visibleShape('blue','#00c',blueMask)];
console.log('case5 visible',s5.map(s=>[s.id,s.type,s.iou]));
const r5=C.analyzeComposition(s5);
console.log('case5 order',r5.layerOrder,'agreement',r5.recompositeAgreement,JSON.stringify(r5.layers.map(l=>[l.id,l.visibleType,'->',l.finalType,l.occludedRatio])));
// 6. stripe / grid / array induction
const stripes=Array.from({length:6},(_,i)=>({id:'st'+i,type:'LINE_SEGMENT',fill:'#111',
  parameters:{start:{x:60,y:80+i*36},end:{x:340,y:80+i*36},width:14}}));
console.log('stripes',JSON.stringify(C.induceStripeField(stripes)));
const cells=[];
for(const [cx,cy] of [[115,115],[265,115],[115,265],[340,340]])
  cells.push({id:'c'+cells.length,type:'RECTANGLE',fill:'#111',
    parameters:{center:{x:cx,y:cy},width:150,height:150,angleDeg:0}});
cells.push({id:'c4',type:'RECTANGLE',fill:'#111',parameters:{center:{x:340,y:115},width:40,height:150,angleDeg:0}});
console.log('grid',JSON.stringify(C.induceGrid(cells)));
const dots=Array.from({length:5},(_,i)=>({id:'d'+i,type:'CIRCLE',fill:'#111',
  parameters:{center:{x:60+i*70,y:200},radius:18}}));
console.log('array',JSON.stringify(C.induceArray(dots)));
