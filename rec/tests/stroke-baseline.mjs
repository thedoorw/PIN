import {createRequire} from 'module';
import {rasterize,outerContour,distToSeg} from './mask-contour.mjs';
const G=createRequire(import.meta.url)('../preview/rec/runtime/geometry_replacement_engine.js');
// Maze connected walls: union of wall rects (same as proxy, touching)
const walls=[[40,40,320,18],[40,40,18,240],[40,262,200,18],[222,120,18,160],[110,110,190,18],[110,110,18,110],[342,40,18,320],[180,342,180,18]];
const mazeMask=rasterize(400,400,(x,y)=>walls.some(([rx,ry,rw,rh])=>x>=rx&&x<rx+rw&&y>=ry&&y<ry+rh));
const mazeContour=outerContour(mazeMask,400,400);
console.log('maze contour pts',mazeContour.length, JSON.stringify(G.classifyContour(mazeContour),null,1).slice(0,400));
// Glyph-like thick strokes: letter A + R as stroke polylines width 16
const strokesA=[[{x:60,y:320},{x:140,y:80}],[{x:140,y:80},{x:220,y:320}],[{x:95,y:230},{x:185,y:230}]];
const maskA=rasterize(400,400,(x,y)=>strokesA.some(([a,b])=>distToSeg(x,y,a,b)<=8));
const contourA=outerContour(maskA,400,400);
console.log('glyph A contour pts',contourA.length, JSON.stringify(G.classifyContour(contourA)).slice(0,300));
const strokesR=[[{x:80,y:320},{x:80,y:80}],[{x:80,y:80},{x:180,y:80}],[{x:180,y:80},{x:180,y:190}],[{x:180,y:190},{x:80,y:190}],[{x:140,y:190},{x:210,y:320}]];
const maskR=rasterize(400,400,(x,y)=>strokesR.some(([a,b])=>distToSeg(x,y,a,b)<=8));
console.log('glyph R',JSON.stringify(G.classifyContour(outerContour(maskR,400,400))).slice(0,300));
for(const [name,contour] of [['maze',mazeContour],['A',contourA]]){
  const mask=G.buildMask(contour,160,[]);
  const d=G.decomposeStroke(contour,[],mask);
  console.log(name,'stroke:',d);
  const cls=G.classifyContour(contour);
  console.log(name,'classify:',cls.type,cls.iou,cls.reason,'candidates',cls.candidates);
}
// Glyph A with counter hole (as VTracer would emit)
const holeA=[{x:140,y:145},{x:172,y:222},{x:108,y:222}];
const maskAh=G.buildMask(contourA,160,[holeA]);
console.log('A+hole stroke:',G.decomposeStroke(contourA,[holeA],maskAh));
const clsAh=G.classifyContour(contourA,{holes:[holeA]});
console.log('A+hole classify:',clsAh.type,clsAh.iou,clsAh.reason);
// Clean A outline polygon (as VTracer would emit) + counter hole
const cleanA=[{x:140,y:72},{x:228,y:328},{x:192,y:328},{x:176,y:262},{x:104,y:262},{x:88,y:328},{x:52,y:328}];
const cleanHole=[{x:140,y:150},{x:162,y:232},{x:118,y:232}];
const clsClean=G.classifyContour(cleanA,{holes:[cleanHole]});
console.log('clean A classify:',clsClean.type,clsClean.iou,clsClean.reason);
console.log('clean A stroke:',G.decomposeStroke(cleanA,[cleanHole],G.buildMask(cleanA,160,[cleanHole])));
// Clean R-ish glyph: vertical + bowl + leg as outline
const cleanR=[{x:72,y:72},{x:176,y:72},{x:196,y:96},{x:196,y:176},{x:176,y:200},{x:150,y:200},{x:214,y:328},{x:176,y:328},{x:118,y:214},{x:104,y:214},{x:104,y:328},{x:72,y:328}];
const holeR=[{x:104,y:104},{x:164,y:104},{x:164,y:168},{x:104,y:168}];
const clsR=G.classifyContour(cleanR,{holes:[holeR]});
console.log('clean R classify:',clsR.type,clsR.iou,clsR.reason);
