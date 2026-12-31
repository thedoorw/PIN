(function(root,factory){
'use strict';const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.RECCompositionMetrics=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(global){
'use strict';
const M={VERSION:'RECCompositionMetrics/1.0.0'};const C=()=>global.RECDesignAnalysisContract;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));const round=(v,d=5)=>Number.isFinite(Number(v))?+Number(v).toFixed(d):null;
function boxOf(m){const b=m?.bbox||{};return{x:Number(b.x)||0,y:Number(b.y)||0,w:Math.max(0,Number(b.w)||0),h:Math.max(0,Number(b.h)||0)};}
function area(m){const b=boxOf(m);return Math.max(1,Number(m?.area)||b.w*b.h||1);}
function union(boxes){if(!boxes.length)return{x:0,y:0,w:0,h:0};let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity;for(const b of boxes){x1=Math.min(x1,b.x);y1=Math.min(y1,b.y);x2=Math.max(x2,b.x+b.w);y2=Math.max(y2,b.y+b.h);}return{x:x1,y:y1,w:Math.max(0,x2-x1),h:Math.max(0,y2-y1)};}
function median(a){if(!a.length)return 0;const s=a.slice().sort((x,y)=>x-y),m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2;}
function coefficientVariation(a){if(a.length<2)return 1;const mean=a.reduce((s,v)=>s+v,0)/a.length||1,sd=Math.sqrt(a.reduce((s,v)=>s+(v-mean)**2,0)/a.length);return sd/mean;}
function sourceIds(models){return models.map(m=>m.id).filter(Boolean);}
M.analyze=function(state){
 const seg=state.seg||{},w=Number(seg.width)||1,h=Number(seg.height)||1,models=state.fit?.models||[],ids=sourceIds(models),boxes=models.map(boxOf),occupied=union(boxes),canvasArea=w*h,total=models.reduce((s,m)=>s+area(m),0)||1;
 const weighted=models.reduce((a,m)=>{const b=boxOf(m),q=area(m);a.x+=(b.x+b.w/2)*q;a.y+=(b.y+b.h/2)*q;return a;},{x:0,y:0});const wc={x:weighted.x/total,y:weighted.y/total};
 const centers=models.map(m=>{const b=boxOf(m);return{id:m.id,x:b.x+b.w/2,y:b.y+b.h/2,area:area(m),bbox:b};});const vc=centers.length?{x:centers.reduce((s,p)=>s+p.x,0)/centers.length,y:centers.reduce((s,p)=>s+p.y,0)/centers.length}:{x:w/2,y:h/2};
 const sorted=models.slice().sort((a,b)=>area(b)-area(a)),largest=area(sorted[0]||{});const hierarchy=sorted.map((m,i)=>{const r=area(m)/(largest||1);return C().item(`scale-${m.id}`,'scale-hierarchy',{rank:i+1,area:round(area(m)),areaRatio:round(area(m)/canvasArea),relativeToLargest:round(r),level:r>=.66?'primary':r>=.25?'secondary':'tertiary'},{sourceIds:[m.id],affectedObjectIds:[m.id],confidence:.88,residual:0,status:'VALIDATION REQUIRED',evidenceState:'measured',method:'visible-area-order'});});
 const xSorted=centers.slice().sort((a,b)=>a.x-b.x),ySorted=centers.slice().sort((a,b)=>a.y-b.y),xGaps=xSorted.slice(1).map((p,i)=>p.x-xSorted[i].x).filter(v=>v>1),yGaps=ySorted.slice(1).map((p,i)=>p.y-ySorted[i].y).filter(v=>v>1);const rhythms=[];
 if(xGaps.length>=2)rhythms.push(C().item('rhythm-x','rhythm',{axis:'x',sequence:xGaps.map(v=>round(v)),unit:round(median(xGaps)),variation:round(coefficientVariation(xGaps))},{sourceIds:xSorted.map(x=>x.id),confidence:clamp(1-coefficientVariation(xGaps)),residual:coefficientVariation(xGaps),status:'VALIDATION REQUIRED',evidenceState:'inferred',method:'center-spacing-sequence'}));
 if(yGaps.length>=2)rhythms.push(C().item('rhythm-y','rhythm',{axis:'y',sequence:yGaps.map(v=>round(v)),unit:round(median(yGaps)),variation:round(coefficientVariation(yGaps))},{sourceIds:ySorted.map(x=>x.id),confidence:clamp(1-coefficientVariation(yGaps)),residual:coefficientVariation(yGaps),status:'VALIDATION REQUIRED',evidenceState:'inferred',method:'center-spacing-sequence'}));
 const left=clamp(occupied.x,0,w),right=clamp(w-(occupied.x+occupied.w),0,w),top=clamp(occupied.y,0,h),bottom=clamp(h-(occupied.y+occupied.h),0,h),negative=[
  ['negative-left',{x:0,y:0,w:left,h}],['negative-right',{x:occupied.x+occupied.w,y:0,w:right,h}],['negative-top',{x:left,y:0,w:Math.max(0,w-left-right),h:top}],['negative-bottom',{x:left,y:occupied.y+occupied.h,w:Math.max(0,w-left-right),h:bottom}]
 ].filter(x=>x[1].w*x[1].h>canvasArea*.002).map(([id,b])=>C().item(id,'negative-space',{bbox:b,areaRatio:round(b.w*b.h/canvasArea)},{sourceIds:ids,confidence:.78,residual:0,status:'VALIDATION REQUIRED',evidenceState:'inferred',method:'canvas-minus-occupied-envelope'}));
 let xx=0,yy=0,xy=0;for(const p of centers){const dx=p.x-vc.x,dy=p.y-vc.y;xx+=dx*dx;yy+=dy*dy;xy+=dx*dy;}const theta=.5*Math.atan2(2*xy,xx-yy),flowAngle=round(theta*180/Math.PI,3),directional=[C().item('direction-primary','directionality',{angleDeg:flowAngle,vector:{x:round(Math.cos(theta)),y:round(Math.sin(theta))},anisotropy:round(Math.abs(xx-yy)/(xx+yy+1))},{sourceIds:ids,confidence:clamp(Math.abs(xx-yy)/(xx+yy+1)+.35),residual:round(1-clamp(Math.abs(xx-yy)/(xx+yy+1))),status:'VALIDATION REQUIRED',evidenceState:'inferred',method:'center-pca'})];
 const palette=(seg.clusters||[]).filter(c=>!c.isBackgroundLike&&c.pixelCount>0).slice().sort((a,b)=>b.pixelCount-a.pixelCount).map((c,i)=>C().item(`color-role-${c.id}`,'color-role',{clusterId:c.id,color:c.hex,areaRatio:round(c.pixelCount/canvasArea),role:i===0?'primary-fill':i===1?'secondary-fill':i===2?'accent':'supporting'},{sourceIds:ids,confidence:clamp(.9-i*.08,.45,.9),residual:0,status:'VALIDATION REQUIRED',evidenceState:'measured',method:'area-ranked-palette'}));
 return{
  version:M.VERSION,
  canvasFrame:C().item('canvas-frame','canvas-frame',{x:0,y:0,width:w,height:h,orientation:h>=w?'PORTRAIT':'LANDSCAPE',aspectRatio:round(w/h)},{sourceIds:state.observation?.fragments?.map(f=>f.id)||[],confidence:1,residual:0,status:'PASS',evidenceState:'measured',method:'source-canvas'}),
  occupiedBounds:occupied,
  visualCenter:C().item('visual-center','visual-center',{x:round(vc.x),y:round(vc.y),normalized:{x:round(vc.x/w),y:round(vc.y/h)},offsetFromCanvasCenter:round(Math.hypot(vc.x/w-.5,vc.y/h-.5))},{sourceIds:ids,confidence:models.length?.82:0,residual:0,status:models.length?'VALIDATION REQUIRED':'UNRESOLVED',evidenceState:'measured',method:'object-center-mean'}),
  weightedCenter:C().item('area-weighted-center','weighted-center',{x:round(wc.x),y:round(wc.y),normalized:{x:round(wc.x/w),y:round(wc.y/h)},massDifference:{horizontal:round((wc.x/w-.5)*2),vertical:round((wc.y/h-.5)*2)}},{sourceIds:ids,confidence:models.length?.9:0,residual:0,status:models.length?'VALIDATION REQUIRED':'UNRESOLVED',evidenceState:'measured',method:'visible-area-weighted-centroid'}),
  scaleHierarchy:hierarchy,negativeSpace:negative,rhythm:rhythms,directionalFlow:directional,colorRoles:palette,
  summary:{modelCount:models.length,foregroundAreaRatio:round(models.reduce((s,m)=>s+area(m),0)/canvasArea),occupiedAreaRatio:round(occupied.w*occupied.h/canvasArea),visualMassDifference:round(Math.hypot(wc.x/w-.5,wc.y/h-.5)),rhythmCount:rhythms.length,negativeSpaceRegionCount:negative.length}
 };
};
M.selfTest=function(){const state={seg:{width:100,height:100,clusters:[]},fit:{models:[{id:'a',bbox:{x:10,y:10,w:20,h:20},area:400},{id:'b',bbox:{x:60,y:60,w:20,h:20},area:400}]},observation:{fragments:[]}};const r=M.analyze(state);return{version:M.VERSION,status:r.canvasFrame&&r.visualCenter&&r.weightedCenter?'PASS':'FAIL',summary:r.summary};};
return M;
});
