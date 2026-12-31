import {createRequire} from 'module';
const G=createRequire(import.meta.url)('../preview/rec/runtime/geometry_replacement_engine.js');
const circ=(cx,cy,r,n=72,a0=0,a1=360)=>Array.from({length:n},(_,i)=>{const a=(a0+(a1-a0)*i/n)*Math.PI/180;return{x:cx+r*Math.cos(a),y:cy+r*Math.sin(a)}});
const ring=(cx,cy,ro,ri)=>[...circ(cx,cy,ro,72),...circ(cx,cy,ri,72).reverse()];
const band=(cx,cy,ro,ri,a0,a1)=>[...circ(cx,cy,ro,48,a0,a1),...circ(cx,cy,ri,48,a0,a1).reverse()];
const ell=(cx,cy,rx,ry,deg=0,n=72)=>Array.from({length:n},(_,i)=>{const a=i/n*2*Math.PI,c=Math.cos(deg*Math.PI/180),s=Math.sin(deg*Math.PI/180);const x=rx*Math.cos(a),y=ry*Math.sin(a);return{x:cx+x*c-y*s,y:cy+x*s+y*c}});
const rect=(cx,cy,w,h,deg=0)=>{const c=Math.cos(deg*Math.PI/180),s=Math.sin(deg*Math.PI/180);return[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(([x,y])=>({x:cx+x*c-y*s,y:cy+x*s+y*c}))};
const cases={
 circle:circ(100,100,60), ellipse:ell(100,100,80,40), ellipseRot:ell(100,100,80,35,30),
 rect:rect(100,100,140,80), rectRot:rect(100,100,140,70,25), square:rect(100,100,90,90),
 ring:ring(100,100,70,45), band:band(100,100,80,55,-90,90), sector:[{x:100,y:100},...circ(100,100,80,48,-90,90)],
 stripe:rect(100,100,180,14,20), triangle:[{x:20,y:180},{x:100,y:20},{x:190,y:170}],
 blob:Array.from({length:60},(_,i)=>{const a=i/60*2*Math.PI,r=60+22*Math.sin(3*a)+10*Math.cos(5*a);return{x:100+r*Math.cos(a),y:100+r*Math.sin(a)}})
};
for(const [name,pts] of Object.entries(cases)){
 const r=G.classifyContour(pts);
 console.log(name.padEnd(11),r.type.padEnd(13),'IoU',r.iou,'replaced',r.replaced,JSON.stringify(r.parameters).slice(0,130));
}
// SVG parse test (VTracer-like cubic circle approx + rect path)
const svg='<svg><path d="M10 10 L110 10 L110 60 L10 60 Z" fill="#f00"/><path d="M200 50 C200 22 222 0 250 0 C278 0 300 22 300 50 C300 78 278 100 250 100 C222 100 200 78 200 50 Z" fill="#00f"/></svg>';
const cs=G.parseSvgContours(svg); console.log('parsed',cs.length,cs.map(c=>c.points.length));
console.log(JSON.stringify(G.replaceContours(cs).summary));
console.log(G.shapesToSvg(G.replaceContours(cs).shapes,320,120).slice(0,200));
console.log('band candidates',G.classifyContour(cases.band).candidates);
console.log('band fit',G.fitCircle(cases.band));
console.log('sector candidates',G.classifyContour(cases.sector).candidates);
console.log('sector fit',G.fitCircle(cases.sector));
