(function(global){
'use strict';
const D={};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const round=(v,d=4)=>Number.isFinite(v)?+v.toFixed(d):null;
const claim=(value,method,confidence,status='inferred',source='reader+design-analyzer')=>({value,source,method,confidence:round(clamp(confidence,0,1)),status});
function unionBoxes(boxes){if(!boxes.length)return{x:0,y:0,w:0,h:0};let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity;for(const b of boxes){x1=Math.min(x1,b.x);y1=Math.min(y1,b.y);x2=Math.max(x2,b.x+b.w);y2=Math.max(y2,b.y+b.h);}return{x:x1,y:y1,w:x2-x1,h:y2-y1};}
function clusterLines(values,tol){const sorted=values.slice().sort((a,b)=>a-b),groups=[];for(const v of sorted){const g=groups.find(x=>Math.abs(x.mean-v)<=tol);if(g){g.values.push(v);g.mean=g.values.reduce((a,n)=>a+n,0)/g.values.length;}else groups.push({mean:v,values:[v]});}return groups.filter(g=>g.values.length>=2).map(g=>({position:round(g.mean),support:g.values.length}));}
function scoreGrid(models,w,h,cols,rows){if(!models.length)return 0;let error=0,count=0;for(const m of models){const b=m.bbox,pts=[b.x,b.x+b.w/2,b.x+b.w];for(const x of pts){const u=x/w,nearest=Math.round(u*cols)/cols;error+=Math.abs(u-nearest);count++;}const ys=[b.y,b.y+b.h/2,b.y+b.h];for(const y of ys){const v=y/h,nearest=Math.round(v*rows)/rows;error+=Math.abs(v-nearest);count++;}}const mean=error/Math.max(1,count);return clamp(1-mean/.08,0,1);}
function colorRoles(seg){const active=seg.clusters.filter(c=>!c.isBackgroundLike&&c.pixelCount>0),total=seg.width*seg.height,sorted=active.slice().sort((a,b)=>b.pixelCount-a.pixelCount);return sorted.map((c,i)=>({clusterId:c.id,hex:c.hex,areaRatio:round(c.pixelCount/total),role:c.isBackground?'background':i===1?'main':i===2?'secondary':ReaderSegmentation.luma(c.color)<45?'structure':'accent',source:'reader',method:'area-rank+luma-heuristic',confidence:round(c.isBackground?.94:Math.max(.48,.82-i*.08)),status:'inferred'}));}
D.analyze=function(seg,fit){
 const w=seg.width,h=seg.height,models=fit.models||[],canvasArea=w*h,sourceAspect=w/h,a4Portrait=210/297,a4Landscape=297/210,isPortrait=h>=w,targetAspect=isPortrait?a4Portrait:a4Landscape,aspectError=Math.abs(sourceAspect-targetAspect)/targetAspect,a4Confidence=clamp(1-aspectError/.22,0,1);
 const occupied=unionBoxes(models.map(m=>m.bbox)),margins={left:occupied.x/w,right:(w-(occupied.x+occupied.w))/w,top:occupied.y/h,bottom:(h-(occupied.y+occupied.h))/h};
 const totalWeight=models.reduce((a,m)=>a+Math.max(1,m.area||m.bbox.w*m.bbox.h),0)||1,cx=models.reduce((a,m)=>a+(m.bbox.x+m.bbox.w/2)*Math.max(1,m.area||1),0)/totalWeight,cy=models.reduce((a,m)=>a+(m.bbox.y+m.bbox.h/2)*Math.max(1,m.area||1),0)/totalWeight;
 const modelArea=models.reduce((a,m)=>a+Math.max(0,m.area||0),0),occupancy=clamp(modelArea/canvasArea,0,1);
 const xvals=[],yvals=[];for(const m of models){xvals.push(m.bbox.x,m.bbox.x+m.bbox.w/2,m.bbox.x+m.bbox.w);yvals.push(m.bbox.y,m.bbox.y+m.bbox.h/2,m.bbox.y+m.bbox.h);}const xLines=clusterLines(xvals,Math.max(2,w*.012)),yLines=clusterLines(yvals,Math.max(2,h*.012));
 const grids=[];for(const [cols,rows] of [[2,3],[3,4],[4,6],[5,7],[6,8],[8,12]]){const s=scoreGrid(models,w,h,cols,rows);grids.push({columns:cols,rows,confidence:round(s),source:'design-analyzer',method:'edge-center-grid-residual',status:s>=.72?'inferred':'candidate'});}grids.sort((a,b)=>b.confidence-a.confidence);
 const main=models.slice().sort((a,b)=>(b.area||0)-(a.area||0))[0],mainRatio=main?main.area/canvasArea:0,centerDist=main?Math.hypot((main.bbox.x+main.bbox.w/2)/w-.5,(main.bbox.y+main.bbox.h/2)/h-.5):1;
 const comp=[];const add=(id,score,method)=>comp.push({id,confidence:round(clamp(score,0,1)),source:'design-analyzer',method,status:score>=.72?'inferred':'candidate'});
 add('central_mass',mainRatio>.25?(1-centerDist/.45)*.7+clamp(mainRatio/.55,0,1)*.3:.15,'main-area+center-distance');
 add('left_right_offset',clamp(Math.abs(cx/w-.5)/.22,0,1)*.8+(models.length>=3?.15:0),'visual-centroid-offset');
 add('top_bottom_weight',clamp(Math.abs(cy/h-.5)/.25,0,1)*.85,'vertical-centroid-offset');
 add('mosaic_grid',clamp((models.length-8)/28,0,1)*.55+(grids[0]?.confidence||0)*.45,'unit-count+grid-fit');
 const angles=[];for(const m of models)if(m.bbox.w>m.bbox.h*2||m.bbox.h>m.bbox.w*2)angles.push(m.bbox.w>=m.bbox.h?0:90);add('rhythm_bands',clamp(angles.length/Math.max(4,models.length*.5),0,1)*.7+(models.length>6?.15:0),'elongated-unit-repetition');
 comp.sort((a,b)=>b.confidence-a.confidence);
 const repetitions=[];const typeCounts={};for(const m of models)typeCounts[m.geometryType]=(typeCounts[m.geometryType]||0)+1;for(const [type,count] of Object.entries(typeCounts))if(count>=2)repetitions.push({type,count,source:'reader+design-analyzer',method:'geometry-type-frequency',confidence:round(clamp(.5+count*.06,0,1)),status:'inferred'});
 return{
   pageNormalization:{sourceAspectRatio:round(sourceAspect,6),targetPaper:'A4',targetAspectRatio:round(targetAspect,6),orientation:isPortrait?'PORTRAIT':'LANDSCAPE',scaleToMillimeters:{x:round(210/w,6),y:round(297/h,6)},confidence:round(a4Confidence),status:a4Confidence>=.82?'inferred':'candidate',source:'design-analyzer',method:'aspect-ratio-normalization'},
   margins:{left:round(margins.left),right:round(margins.right),top:round(margins.top),bottom:round(margins.bottom),occupiedBoundsNormalized:{x:round(occupied.x/w),y:round(occupied.y/h),w:round(occupied.w/w),h:round(occupied.h/h)},source:'reader-geometry',method:'union-of-visible-model-bounds',confidence:round(models.length?.82:0),status:models.length?'inferred':'unresolved'},
   safeArea:{candidate:{x:round(Math.max(0,margins.left*.65)),y:round(Math.max(0,margins.top*.65)),w:round(1-Math.max(0,margins.left*.65)-Math.max(0,margins.right*.65)),h:round(1-Math.max(0,margins.top*.65)-Math.max(0,margins.bottom*.65))},source:'design-analyzer',method:'margin-derived-candidate',confidence:.46,status:'candidate'},
   gridCandidates:grids.slice(0,3),
   compositionCandidates:comp.slice(0,4),
   visualWeight:{centroidNormalized:{x:round(cx/w),y:round(cy/h)},offsetFromCenter:round(Math.hypot(cx/w-.5,cy/h-.5)),dominantObjectId:main?.id||null,dominantAreaRatio:round(mainRatio),source:'reader-geometry',method:'visible-area-weighted-centroid',confidence:round(models.length?.78:0),status:models.length?'inferred':'unresolved'},
   density:{visibleForegroundRatio:round(occupancy),modelCount:models.length,classification:occupancy<.18?'low':occupancy<.4?'medium':'high',source:'reader',method:'visible-model-area-ratio',confidence:.8,status:'inferred'},
   alignments:{vertical:xLines.slice(0,12),horizontal:yLines.slice(0,12),source:'design-analyzer',method:'bbox-edge-center-clustering',confidence:round(clamp((xLines.length+yLines.length)/8,0,1)),status:(xLines.length+yLines.length)?'inferred':'unresolved'},
   repetitions,
   rhythm:{repetitionCount:repetitions.reduce((a,r)=>a+r.count,0),source:'design-analyzer',method:'repeated-geometry-count',confidence:repetitions.length?.62:.2,status:repetitions.length?'candidate':'unresolved'},
   colorRoles:colorRoles(seg),
   cropAndBleed:{touchingCanvasModels:models.filter(m=>m.bbox.x<=1||m.bbox.y<=1||m.bbox.x+m.bbox.w>=w-1||m.bbox.y+m.bbox.h>=h-1).map(m=>m.id),source:'reader-geometry',method:'canvas-edge-contact',confidence:.9,status:'inferred'},
   claims:[claim({a4Compatible:a4Confidence>=.82},'aspect-ratio-comparison',a4Confidence,a4Confidence>=.82?'inferred':'candidate'),claim({visualCentroid:{x:round(cx/w),y:round(cy/h)}},'visible-area-weighted-centroid',models.length?.78:0,models.length?'inferred':'unresolved'),claim({topGrid:grids[0]||null},'edge-center-grid-residual',grids[0]?.confidence||0,grids[0]?.confidence>=.72?'inferred':'candidate')]
 };
};
global.ReaderDesignAnalysis=D;
})(window);
