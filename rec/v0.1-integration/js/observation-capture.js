(function(root,factory){
'use strict';
const api=factory(root);
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.RECObservationCapture=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(global){
'use strict';
const O={VERSION:'RECObservationCapture/1.1.0'};
const finite=v=>Number.isFinite(Number(v));
const n=v=>finite(v)?+Number(v).toFixed(6):null;
const clone=v=>v==null?v:JSON.parse(JSON.stringify(v));
const point=p=>p&&finite(p.x)&&finite(p.y)?{x:n(p.x),y:n(p.y)}:null;
const kernel=()=>global.RECGeometryKernel||null;
function stable(value){const k=kernel();if(k?.stableStringify)return k.stableStringify(value);if(value===null||typeof value!=='object')return JSON.stringify(value);if(Array.isArray(value))return'['+value.map(stable).join(',')+']';return'{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+stable(value[key])).join(',')+'}';}
function hash(value){const k=kernel();if(k?.hash)return k.hash(value);const s=stable(value);let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return('00000000'+(h>>>0).toString(16)).slice(-8);}
function deepFreeze(value){if(!value||typeof value!=='object'||Object.isFrozen(value))return value;Object.freeze(value);for(const key of Object.keys(value))deepFreeze(value[key]);return value;}
function tangent(points,atStart=true){if(!Array.isArray(points)||points.length<2)return null;const a=atStart?points[0]:points[points.length-2],b=atStart?points[1]:points[points.length-1],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;return{x:n(dx/len),y:n(dy/len),angleDeg:n(Math.atan2(dy,dx)*180/Math.PI)};}
function touchesCanvas(bbox,canvas,tol=1){if(!bbox||!canvas)return[];const out=[];if(bbox.x<=tol)out.push('left');if(bbox.y<=tol)out.push('top');if(bbox.x+bbox.w>=canvas.width-tol)out.push('right');if(bbox.y+bbox.h>=canvas.height-tol)out.push('bottom');return out;}
function bboxFromPoints(pts=[]){if(kernel()?.bbox)return kernel().bbox(pts);let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity;for(const p of pts){x1=Math.min(x1,p.x);y1=Math.min(y1,p.y);x2=Math.max(x2,p.x);y2=Math.max(y2,p.y);}return Number.isFinite(x1)?{x:x1,y:y1,w:x2-x1,h:y2-y1}:null;}
function fragmentFrom(component,index,canvas){
 const raw=component?.contour||component?.points||component?.outer||[];
 const pts=(raw||[]).map(point).filter(Boolean),first=pts[0]||null,last=pts[pts.length-1]||null,gap=first&&last?Math.hypot(first.x-last.x,first.y-last.y):null;
 const bbox=component?.bbox?{x:n(component.bbox.x),y:n(component.bbox.y),w:n(component.bbox.w),h:n(component.bbox.h)}:bboxFromPoints(pts);
 return{id:component?.id||`fragment_${String(index+1).padStart(3,'0')}`,pointCount:pts.length,points:pts,bbox,pixelArea:n(component?.pixelArea??component?.area),contourArea:n(component?.contourArea),perimeter:n(component?.perimeter),orientation:component?.orientation||null,reportedClosed:component?.closed===true,endpointGap:n(gap),endpoints:first&&last?[first,last]:[],endpointTangents:first&&last?[tangent(pts,true),tangent(pts,false)]:[],canvasContacts:touchesCanvas(bbox,canvas),measurementState:'measured',uncertainty:{positionPx:1,endpointGapPx:gap==null?null:n(Math.max(1,gap*.05))}};
}
function cleanHoles(holes=[]){return(holes||[]).map(h=>(h||[]).map(point).filter(Boolean)).filter(h=>h.length>=3);}

function contourFromModel(model){const direct=model?.outer||model?.points||model?.contour||[];if(Array.isArray(direct)&&direct.length)return direct.map(point).filter(Boolean);const t=model?.geometryType||model?.type||'',b=model?.bbox||{},x=Number(model?.x??b.x),y=Number(model?.y??b.y),w=Number(model?.width??b.w??b.width),h=Number(model?.height??b.h??b.height);if(['rectangle','rounded-rectangle','gradient-capsule','gradient-opening'].includes(t)&&[x,y,w,h].every(Number.isFinite))return[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];const c=model?.center||{},cx=Number(c.x??model?.cx??(Number.isFinite(x)&&Number.isFinite(w)?x+w/2:NaN)),cy=Number(c.y??model?.cy??(Number.isFinite(y)&&Number.isFinite(h)?y+h/2:NaN)),rx=Number(model?.rx??model?.radius??(Number.isFinite(w)?w/2:NaN)),ry=Number(model?.ry??model?.radius??(Number.isFinite(h)?h/2:rx));if(['circle','ellipse','circle-ring','ring','annulus'].includes(t)&&[cx,cy,rx,ry].every(Number.isFinite)&&rx>0&&ry>0)return Array.from({length:48},(_,i)=>{const a=i*Math.PI*2/48;return{x:cx+rx*Math.cos(a),y:cy+ry*Math.sin(a)}});return[];}
function holesFromModel(model){const direct=cleanHoles(model?.holes||[]);if(direct.length)return direct;const t=model?.geometryType||model?.type||'',c=model?.center||{},cx=Number(c.x??model?.cx),cy=Number(c.y??model?.cy),r=Number(model?.innerRadius);if(['circle-ring','ring','annulus'].includes(t)&&[cx,cy,r].every(Number.isFinite)&&r>0)return[Array.from({length:48},(_,i)=>{const a=i*Math.PI*2/48;return{x:cx+r*Math.cos(a),y:cy+r*Math.sin(a)}})];return[];}
function regionFromModel(model,index){
 const contour=contourFromModel(model),holes=holesFromModel(model),bbox=model?.bbox?{x:n(model.bbox.x),y:n(model.bbox.y),w:n(model.bbox.w??model.bbox.width),h:n(model.bbox.h??model.bbox.height)}:bboxFromPoints(contour);
 return{id:model?.id||`region_${index+1}`,sourceModelId:model?.id||null,layer:model?.layer||null,color:model?.color||null,bbox,contour,holes,holeCount:holes.length||Number(model?.topology?.holeCount)||0,zIndex:finite(model?.zIndex)?n(model.zIndex):index,measurementState:model?.evidenceState==='inferred'?'inferred':'measured',source:'reader-model-region'};
}
function regionsFromSegmentation(seg={}){const out=[];let z=0;for(const cluster of seg.clusters||[]){if(cluster.isBackground||cluster.isBackgroundLike)continue;for(const comp of cluster.components||[]){const contour=(comp.outer||comp.contour||[]).map(point).filter(Boolean);if(contour.length<3)continue;const holes=cleanHoles(comp.holes||[]),bbox=comp.bbox?{x:n(comp.bbox.x),y:n(comp.bbox.y),w:n(comp.bbox.w),h:n(comp.bbox.h)}:bboxFromPoints(contour);out.push({id:comp.id||`seg_region_${out.length+1}`,sourceModelId:null,layer:cluster.id||null,color:cluster.hex||null,bbox,contour,holes,holeCount:holes.length,zIndex:z++,measurementState:'measured',source:'segmentation-component'});}}return out;}
function uniqueRegions(regions=[],cap=120){const byId=new Map();for(const r of regions){if(!r?.id||!r.contour?.length)continue;const prev=byId.get(r.id),area=Math.abs((r.bbox?.w||0)*(r.bbox?.h||0));if(!prev||area>Math.abs((prev.bbox?.w||0)*(prev.bbox?.h||0)))byId.set(r.id,r);}return[...byId.values()].sort((a,b)=>((b.bbox?.w||0)*(b.bbox?.h||0))-((a.bbox?.w||0)*(a.bbox?.h||0))).slice(0,Math.max(1,cap));}
O.capture=function(input={}){
 const boundary=input.boundary||{},boundaryRecipe=input.boundaryRecipe||{},seg=input.segmentation||input.seg||{},canvas={width:Number(boundaryRecipe?.canvas?.width??boundary.width??seg.width??0),height:Number(boundaryRecipe?.canvas?.height??boundary.height??seg.height??0)};
 const components=boundaryRecipe.components||boundary.components||[],fragments=components.map((c,i)=>fragmentFrom(c,i,canvas));
 const explicit=(input.regions||[]).map(regionFromModel),legacy=(input.legacyModels||[]).map(regionFromModel),segmentation=regionsFromSegmentation(seg),regionSource=explicit.length?'explicit':legacy.length?'legacy-models':'segmentation-components',regions=uniqueRegions(explicit.length?explicit:legacy.length?legacy:segmentation,input.regionCap??120);
 const nested=boundary.nestedRoundedRects?{status:boundary.nestedRoundedRects.status,grammarCandidate:boundary.nestedRoundedRects.grammar,centerX:n(boundary.nestedRoundedRects.centerX),pitch:n(boundary.nestedRoundedRects.pitch),spacingCV:n(boundary.nestedRoundedRects.spacingCV),artworkBounds:clone(boundary.nestedRoundedRects.artworkBounds||null),opening:boundary.nestedRoundedRects.opening?{id:boundary.nestedRoundedRects.opening.id,bbox:clone(boundary.nestedRoundedRects.opening.bbox),radius:n(boundary.nestedRoundedRects.opening.radius),measurementState:boundary.nestedRoundedRects.opening.evidence||'inferred'}:null,objects:(boundary.nestedRoundedRects.objects||[]).map(o=>({id:o.id,bbox:clone(o.bbox),radius:n(o.radius),measurementState:o.evidence||'measured'}))}:null;
 const payload={version:O.VERSION,canvas,fragments,regions,globalMeasurements:{edgeDensity:n(boundary.density),edgePixels:n(boundary.edgePixels),profileType:seg.profile?.type||null,nestedRoundedRectSignal:nested},provenance:{sourcePixelsUsed:true,sourceIdentityUsedForGeometry:false,measurementOnly:true,regionSource,regionCap:input.regionCap??120},createdAt:new Date().toISOString()};
 const hashPayload={version:payload.version,canvas:payload.canvas,fragments:payload.fragments,regions:payload.regions,globalMeasurements:payload.globalMeasurements};
 payload.observationHash=hash(hashPayload);payload.summary={fragmentCount:fragments.length,regionCount:regions.length,regionSource,closedReportedCount:fragments.filter(f=>f.reportedClosed).length,canvasContactCount:fragments.filter(f=>f.canvasContacts.length).length,embeddedHoleCount:regions.reduce((s,r)=>s+(r.holes?.length||0),0)};
 return deepFreeze(payload);
};
O.clone=clone;O.deepFreeze=deepFreeze;O.hash=hash;
return O;
});
