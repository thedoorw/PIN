(function(global){
'use strict';
const Seg={};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
Seg.clamp=clamp;
Seg.rgbToHex=c=>'#'+c.slice(0,3).map(v=>clamp(Math.round(v),0,255).toString(16).padStart(2,'0')).join('').toUpperCase();
Seg.colorDistance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
Seg.luma=c=>0.2126*c[0]+0.7152*c[1]+0.0722*c[2];
Seg.connectedComponents=function(mask,w,h,minArea=1){
  const seen=new Uint8Array(w*h),labels=new Int32Array(w*h),components=[],stack=[];let label=0;
  for(let i=0;i<w*h;i++){
    if(!mask[i]||seen[i])continue;label++;stack.push(i);seen[i]=1;
    let area=0,minX=w,minY=h,maxX=0,maxY=0,sx=0,sy=0,perimeter=0;
    while(stack.length){
      const q=stack.pop(),x=q%w,y=(q/w)|0;labels[q]=label;area++;sx+=x;sy+=y;
      if(x<minX)minX=x;if(y<minY)minY=y;if(x>maxX)maxX=x;if(y>maxY)maxY=y;
      const ns=[[x-1,y],[x+1,y],[x,y-1],[x,y+1]];
      for(const [nx,ny] of ns){
        if(nx<0||ny<0||nx>=w||ny>=h){perimeter++;continue;}
        const ni=ny*w+nx;if(!mask[ni]){perimeter++;continue;}
        if(!seen[ni]){seen[ni]=1;stack.push(ni);}
      }
    }
    if(area>=minArea)components.push({label,area,perimeter,bbox:{x:minX,y:minY,w:maxX-minX+1,h:maxY-minY+1},centroid:{x:sx/area,y:sy/area}});
  }
  const keep=new Set(components.map(c=>c.label));
  if(keep.size!==label)for(let i=0;i<labels.length;i++)if(labels[i]&&!keep.has(labels[i]))labels[i]=0;
  components.sort((a,b)=>b.area-a.area);return{components,labels};
};
function cornerMean(imageData){
  const {width:w,height:h,data}=imageData,s=Math.max(4,Math.round(Math.min(w,h)*.035));let r=0,g=0,b=0,n=0;
  const boxes=[[0,0],[w-s,0],[0,h-s],[w-s,h-s]];
  for(const [x0,y0] of boxes)for(let y=y0;y<y0+s;y++)for(let x=x0;x<x0+s;x++){const i=(y*w+x)*4;r+=data[i];g+=data[i+1];b+=data[i+2];n++;}
  return[r/n,g/n,b/n];
}
Seg.detectFrame=function(imageData){
  const {width:w,height:h,data}=imageData,bg=cornerMean(imageData),mask=new Uint8Array(w*h);
  for(let p=0,i=0;p<mask.length;p++,i+=4)if(Seg.colorDistance([data[i],data[i+1],data[i+2]],bg)>24)mask[p]=1;
  const cc=Seg.connectedComponents(mask,w,h,Math.max(80,Math.round(w*h*.0008))).components;
  const candidates=cc.filter(c=>{const ba=c.bbox.w*c.bbox.h,ar=c.bbox.w/c.bbox.h;return ba>w*h*.18&&ar>.35&&ar<2.2;}).sort((a,b)=>b.bbox.w*b.bbox.h-a.bbox.w*a.bbox.h);
  const frame=candidates[0];
  if(!frame)return{x:0,y:0,w,h,method:'full-image',confidence:0};
  const b=frame.bbox,nearFull=b.w>w*.94&&b.h>h*.94;
  if(nearFull)return{x:0,y:0,w,h,method:'full-image',confidence:.6};
  const inset=Math.max(0,Math.round(Math.min(b.w,b.h)*.048));
  const box={x:clamp(b.x+inset,0,w-1),y:clamp(b.y+inset,0,h-1),w:clamp(b.w-inset*2,1,w-b.x-inset),h:clamp(b.h-inset*2,1,h-b.y-inset),method:'largest-frame-bbox',confidence:.72};
  // Generic framed-poster refinement: separate the main artwork from a lower caption/footer
  // when a sustained background-colour gutter exists near the bottom of the framed region.
  const rowRatios=[];
  for(let yy=box.y;yy<box.y+box.h;yy++){let hits=0;for(let xx=box.x;xx<box.x+box.w;xx+=2){const i=(yy*w+xx)*4;if(Seg.colorDistance([data[i],data[i+1],data[i+2]],bg)>24)hits++;}rowRatios.push(hits/Math.max(1,Math.ceil(box.w/2)));}
  const start=Math.floor(box.h*.68),minRun=Math.max(8,Math.round(box.h*.018));let cut=-1,run=0;
  for(let y=start;y<box.h;y++){if(rowRatios[y]<.035){run++;if(run>=minRun){cut=y-run+1;break;}}else run=0;}
  if(cut>box.h*.68&&cut<box.h*.96){let laterInk=0;for(let y=cut+minRun;y<box.h;y++)if(rowRatios[y]>.06)laterInk++;if(laterInk>=3){box.h=Math.max(1,cut);box.method='largest-frame-artwork-gutter';box.confidence=.84;}}
  return box;
};
Seg.cropImageData=(ctx,box)=>ctx.getImageData(box.x,box.y,box.w,box.h);
function histogramSeeds(imageData,maxColors){
  const {width:w,height:h,data}=imageData,bins=new Map(),step=Math.max(1,Math.floor(Math.sqrt((w*h)/35000)));
  for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){const i=(y*w+x)*4,r=data[i],g=data[i+1],b=data[i+2],key=((r>>5)<<6)|((g>>5)<<3)|(b>>5);let v=bins.get(key);if(!v)v=[0,0,0,0];v[0]+=r;v[1]+=g;v[2]+=b;v[3]++;bins.set(key,v);}
  const ranked=[...bins.values()].sort((a,b)=>b[3]-a[3]),seeds=[];
  for(const v of ranked){const c=[v[0]/v[3],v[1]/v[3],v[2]/v[3]];if(seeds.every(s=>Seg.colorDistance(s,c)>30))seeds.push(c);if(seeds.length>=maxColors)break;}
  while(seeds.length<2)seeds.push([seeds.length?0:255,seeds.length?0:255,seeds.length?0:255]);return seeds;
}
function kmeans(imageData,maxColors){
  const {width:w,height:h,data}=imageData;let centers=histogramSeeds(imageData,maxColors),step=Math.max(1,Math.floor(Math.sqrt((w*h)/50000)));
  for(let iter=0;iter<8;iter++){
    const sums=centers.map(()=>[0,0,0,0]);
    for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){const i=(y*w+x)*4,p=[data[i],data[i+1],data[i+2]];let bi=0,bd=Infinity;for(let k=0;k<centers.length;k++){const d=Seg.colorDistance(p,centers[k]);if(d<bd){bd=d;bi=k;}}const s=sums[bi];s[0]+=p[0];s[1]+=p[1];s[2]+=p[2];s[3]++;}
    let shift=0;centers=centers.map((c,k)=>{const s=sums[k];if(!s[3])return c;const n=[s[0]/s[3],s[1]/s[3],s[2]/s[3]];shift+=Seg.colorDistance(c,n);return n;});if(shift<1)break;
  }
  const assignments=new Uint8Array(w*h),counts=new Uint32Array(centers.length),borderCounts=new Uint32Array(centers.length),residuals=new Float64Array(centers.length);
  let totalResidual=0;
  for(let p=0,i=0;p<assignments.length;p++,i+=4){const c=[data[i],data[i+1],data[i+2]];let bi=0,bd=Infinity;for(let k=0;k<centers.length;k++){const d=Seg.colorDistance(c,centers[k]);if(d<bd){bd=d;bi=k;}}assignments[p]=bi;counts[bi]++;residuals[bi]+=bd;totalResidual+=bd;const x=p%w,y=(p/w)|0;if(x<3||y<3||x>=w-3||y>=h-3)borderCounts[bi]++;}
  return{centers,assignments,counts,borderCounts,residuals,totalResidual};
}
function cleanup(mask,w,h){
  let src=mask,dst=src.slice();
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const p=y*w+x;if(src[p])continue;let n=0;for(let yy=-1;yy<=1;yy++)for(let xx=-1;xx<=1;xx++)if(xx||yy)n+=src[p+yy*w+xx];if(n>=6)dst[p]=1;}
  src=dst;dst=src.slice();
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const p=y*w+x;if(!src[p])continue;let n=0;n+=src[p-1]+src[p+1]+src[p-w]+src[p+w];if(n===0)dst[p]=0;}
  return dst;
}
function edgeKey(x,y){return x+','+y;}
function traceLoops(labels,label,w,h,bbox){
  const edges=[],x0=Math.max(0,bbox.x),y0=Math.max(0,bbox.y),x1=Math.min(w,bbox.x+bbox.w),y1=Math.min(h,bbox.y+bbox.h);
  const same=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&labels[y*w+x]===label;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(same(x,y)){
    if(!same(x,y-1))edges.push({sx:x,sy:y,ex:x+1,ey:y});
    if(!same(x+1,y))edges.push({sx:x+1,sy:y,ex:x+1,ey:y+1});
    if(!same(x,y+1))edges.push({sx:x+1,sy:y+1,ex:x,ey:y+1});
    if(!same(x-1,y))edges.push({sx:x,sy:y+1,ex:x,ey:y});
  }
  const map=new Map();edges.forEach((e,i)=>{const k=edgeKey(e.sx,e.sy);if(!map.has(k))map.set(k,[]);map.get(k).push(i);});
  const used=new Uint8Array(edges.length),loops=[];
  for(let start=0;start<edges.length;start++){
    if(used[start])continue;const loop=[];let idx=start,guard=0;
    while(idx!=null&&!used[idx]&&guard++<edges.length+5){const e=edges[idx];used[idx]=1;loop.push({x:e.sx,y:e.sy});const arr=map.get(edgeKey(e.ex,e.ey))||[];idx=arr.find(j=>!used[j]);if(e.ex===edges[start].sx&&e.ey===edges[start].sy)break;}
    if(loop.length>=4)loops.push(loop);
  }
  return loops.sort((a,b)=>Math.abs(Seg.signedArea(b))-Math.abs(Seg.signedArea(a)));
}
Seg.signedArea=function(points){let a=0;for(let i=0,j=points.length-1;i<points.length;j=i++)a+=points[j].x*points[i].y-points[i].x*points[j].y;return a/2;};
function pointLineDistance(p,a,b){const dx=b.x-a.x,dy=b.y-a.y;if(!dx&&!dy)return Math.hypot(p.x-a.x,p.y-a.y);const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy),0,1),x=a.x+t*dx,y=a.y+t*dy;return Math.hypot(p.x-x,p.y-y);}
function rdp(points,eps){if(points.length<3)return points.slice();let max=0,index=0;for(let i=1;i<points.length-1;i++){const d=pointLineDistance(points[i],points[0],points[points.length-1]);if(d>max){max=d;index=i;}}if(max>eps){const a=rdp(points.slice(0,index+1),eps),b=rdp(points.slice(index),eps);return a.slice(0,-1).concat(b);}return[points[0],points[points.length-1]];}
Seg.simplifyClosed=function(points,eps){
  if(points.length<5)return points.slice();const clean=[];for(let i=0;i<points.length;i++){const a=points[(i-1+points.length)%points.length],b=points[i],c=points[(i+1)%points.length];if((b.x-a.x)*(c.y-b.y)!==(b.y-a.y)*(c.x-b.x))clean.push(b);}if(clean.length<4)return clean;
  const open=clean.concat([clean[0]]),out=rdp(open,eps);if(out.length>1&&out[0].x===out[out.length-1].x&&out[0].y===out[out.length-1].y)out.pop();return out;
};
function radialStats(points,center){
  if(!points.length)return{mean:0,cv:1};let sum=0,sum2=0;for(const p of points){const d=Math.hypot(p.x-center.x,p.y-center.y);sum+=d;sum2+=d*d;}const mean=sum/points.length,variance=Math.max(0,sum2/points.length-mean*mean);return{mean,cv:mean?Math.sqrt(variance)/mean:1};
}
function imageProfile(imageData,km,clusters){
  const {width:w,height:h,data}=imageData,step=Math.max(1,Math.floor(Math.sqrt((w*h)/70000))),bins=new Map();let smooth=0,hard=0,stable=0,pairs=0,edge=0;
  function px(x,y){const i=(y*w+x)*4;return[data[i],data[i+1],data[i+2]];}
  for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){const c=px(x,y),key=((c[0]>>4)<<8)|((c[1]>>4)<<4)|(c[2]>>4);bins.set(key,(bins.get(key)||0)+1);if(x+step<w){const d=Seg.colorDistance(c,px(x+step,y));pairs++;if(d<2)stable++;else if(d<=28)smooth++;else{hard++;if(d>45)edge++;}}if(y+step<h){const d=Seg.colorDistance(c,px(x,y+step));pairs++;if(d<2)stable++;else if(d<=28)smooth++;else{hard++;if(d>45)edge++;}}}
  const significant=[...bins.values()].filter(v=>v>=Math.max(2,Math.round((w*h)/(step*step)*.00008))).length;
  const residualMean=km.totalResidual/Math.max(1,w*h),smoothRatio=smooth/Math.max(1,pairs),edgeDensity=edge/Math.max(1,pairs),quantizedComplexity=clamp((significant-12)/120,0,1);
  const comps=clusters.flatMap(c=>c.isBackground||c.isBackgroundLike?[]:c.components),thinCount=comps.filter(c=>c.metrics.fillRatio<.38||Math.min(c.bbox.w,c.bbox.h)<=3).length,thinComponentRatio=thinCount/Math.max(1,comps.length);
  const gradientScore=clamp((residualMean-3)/18*.5+smoothRatio*2.1+quantizedComplexity*.45,0,1);
  let type='flat-color';
  if(edgeDensity>.14&&residualMean<12)type='line-art';
  else if(residualMean>8||smoothRatio>.30)type='gradient-heavy';
  else if(significant>110&&residualMean>5)type='complex-color';
  return{type,gradientScore:+gradientScore.toFixed(4),paletteResidual:+residualMean.toFixed(3),smoothTransitionRatio:+smoothRatio.toFixed(4),edgeDensity:+edgeDensity.toFixed(4),quantizedColorBins:significant,thinComponentRatio:+thinComponentRatio.toFixed(4),recommendedMaxColors:type==='gradient-heavy'?10:type==='line-art'?4:7};
}

// Dedicated low-palette line-art segmentation.  The generic K-means path
// creates separate gray anti-alias clusters and then breaks one-pixel curves
// into hundreds of fragments.  This path measures the page/background from
// the corners, keeps near-background pixels transparent, and maps every other
// pixel to a small set of actual ink colors.  Anti-alias shades therefore stay
// attached to their black/colored geometry instead of becoming noise.
Seg.segmentLineArt=function(imageData,options={}){
  const {width:w,height:h,data}=imageData,bg=Array.isArray(options.backgroundColor)?options.backgroundColor:cornerMean(imageData),bgHex=Seg.rgbToHex(bg);
  const distanceThreshold=Number.isFinite(+options.backgroundDistance)?Math.max(4,+options.backgroundDistance):11;
  const maxInkColors=clamp(Number.isFinite(+options.maxInkColors)?+options.maxInkColors:4,1,8);
  const simplifyTolerance=Number.isFinite(+options.simplifyTolerance)?Math.max(.05,+options.simplifyTolerance):.3;
  const minComponentArea=Number.isFinite(+options.minComponentArea)?Math.max(2,Math.round(+options.minComponentArea)):4;
  const bins=new Map(),step=Math.max(1,Math.floor(Math.sqrt((w*h)/90000)));
  for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){
    const i=(y*w+x)*4,c=[data[i],data[i+1],data[i+2]],d=Seg.colorDistance(c,bg);if(d<=distanceThreshold)continue;
    const max=Math.max(...c),min=Math.min(...c),sat=max?((max-min)/max):0;
    // All achromatic ink shades share one dark bin; this reconnects antialiasing.
    const key=sat<.13?'dark':`${c[0]>>5},${c[1]>>5},${c[2]>>5}`;
    let v=bins.get(key);if(!v)v=[0,0,0,0];v[0]+=c[0];v[1]+=c[1];v[2]+=c[2];v[3]++;bins.set(key,v);
  }
  const ranked=[...bins.entries()].sort((a,b)=>b[1][3]-a[1][3]);
  let centers=[];
  for(const [key,v] of ranked){
    let c=[v[0]/v[3],v[1]/v[3],v[2]/v[3]];
    if(key==='dark'){
      // Use the darkest representative, not the average gray edge shade.
      c=[18,18,18];
    }
    if(centers.every(q=>Seg.colorDistance(q,c)>38))centers.push(c);
    if(centers.length>=maxInkColors)break;
  }
  if(!centers.length)centers=[[18,18,18]];
  const masks=centers.map(()=>new Uint8Array(w*h)),counts=new Uint32Array(centers.length);
  const bgMask=new Uint8Array(w*h);let bgCount=0;
  for(let p=0,i=0;p<w*h;p++,i+=4){
    const c=[data[i],data[i+1],data[i+2]],dBg=Seg.colorDistance(c,bg);
    if(dBg<=distanceThreshold){bgMask[p]=1;bgCount++;continue;}
    const max=Math.max(...c),min=Math.min(...c),sat=max?((max-min)/max):0;
    let best=0,bd=Infinity;
    for(let k=0;k<centers.length;k++){
      let d=Seg.colorDistance(c,centers[k]);
      // Achromatic edge pixels should remain with the dark ink cluster.
      if(sat<.13&&Seg.luma(centers[k])<80)d*=.35;
      if(d<bd){bd=d;best=k;}
    }
    masks[best][p]=1;counts[best]++;
  }
  const clusters=[{id:'C00',index:-1,color:bg,hex:bgHex,pixelCount:bgCount,borderCount:0,isBackground:true,isBackgroundLike:false,mask:bgMask,labels:new Int32Array(w*h),components:[]}];
  let componentCounter=0;
  for(let k=0;k<centers.length;k++){
    const mask=masks[k],cc=Seg.connectedComponents(mask,w,h,minComponentArea),components=[];
    for(const c of cc.components){
      const loops=traceLoops(cc.labels,c.label,w,h,c.bbox);if(!loops.length)continue;
      const contours=loops.map(p=>Seg.simplifyClosed(p,simplifyTolerance)).filter(p=>p.length>=3);if(!contours.length)continue;
      const outer=contours[0],holes=contours.slice(1).filter(h=>Math.abs(Seg.signedArea(h))>=3),bboxArea=c.bbox.w*c.bbox.h,aspect=c.bbox.w/c.bbox.h,circularity=4*Math.PI*c.area/Math.max(1,c.perimeter*c.perimeter),center={x:c.centroid.x,y:c.centroid.y},radial=radialStats(outer,center);
      const touchesCanvas=c.bbox.x<=1||c.bbox.y<=1||c.bbox.x+c.bbox.w>=w-1||c.bbox.y+c.bbox.h>=h-1;
      components.push({...c,id:`component_${String(++componentCounter).padStart(3,'0')}`,outer,holes,metrics:{fillRatio:c.area/bboxArea,aspect,circularity,holeCount:holes.length,radialCV:radial.cv,contourPoints:outer.length,touchesCanvas}});
    }
    clusters.push({id:`C${String(k+1).padStart(2,'0')}`,index:k,color:centers[k],hex:Seg.rgbToHex(centers[k]),pixelCount:counts[k],borderCount:0,isBackground:false,isBackgroundLike:false,mask,labels:cc.labels,components});
  }
  clusters.sort((a,b)=>(a.isBackground?-1:0)-(b.isBackground?-1:0)||b.pixelCount-a.pixelCount);
  const profile={type:'line-art',gradientScore:0,paletteResidual:0,smoothTransitionRatio:0,edgeDensity:0,quantizedColorBins:centers.length+1,thinComponentRatio:1,recommendedMaxColors:centers.length+1,lineArtMethod:'background-aware-ink-quantization-v1'};
  return{width:w,height:h,clusters,background:clusters.find(c=>c.isBackground),profile,assignmentMap:null,sourceRGBA:imageData.data,options:{lineArt:true,distanceThreshold,maxInkColors,simplifyTolerance,minComponentArea}};
};

Seg.segmentCrop=function(imageData,options={}){
  const {width:w,height:h}=imageData;
  const maxColors=clamp(Number.isFinite(+options.maxColors)?+options.maxColors:7,2,32);
  const minAreaRatio=Number.isFinite(+options.minAreaRatio)?Math.max(0,+options.minAreaRatio):.001;
  const simplifyTolerance=Number.isFinite(+options.simplifyTolerance)?Math.max(.01,+options.simplifyTolerance):1.5;
  const preserveThin=!!options.preserveThin;
  const minComponentArea=Number.isFinite(+options.minComponentArea)?Math.max(1,Math.round(+options.minComponentArea)):12;
  const km=kmeans(imageData,maxColors),borderTotal=2*w*3+2*Math.max(0,h-6)*3;let bgIndex=0,bgScore=-1;
  for(let k=0;k<km.centers.length;k++){const score=km.borderCounts[k]/Math.max(1,borderTotal)+km.counts[k]/(w*h)*.15;if(score>bgScore){bgScore=score;bgIndex=k;}}
  const clusters=[];let componentCounter=0;
  for(let k=0;k<km.centers.length;k++){
    const raw=new Uint8Array(w*h);for(let p=0;p<raw.length;p++)if(km.assignments[p]===k)raw[p]=1;
    // Thin line posters lose their geometry when the generic cleanup removes isolated
    // anti-aliased pixels.  In preserveThin mode the raw classified mask is the
    // measured evidence and component filtering is reduced to a few pixels.
    const mask=preserveThin?raw:cleanup(raw,w,h);
    const componentFloor=Math.max(minComponentArea,Math.round(w*h*minAreaRatio));
    const cc=Seg.connectedComponents(mask,w,h,componentFloor),components=[];
    for(const c of cc.components){
      const loops=traceLoops(cc.labels,c.label,w,h,c.bbox);if(!loops.length)continue;const contours=loops.map(p=>Seg.simplifyClosed(p,simplifyTolerance)).filter(p=>p.length>=3);if(!contours.length)continue;
      const holeFloor=preserveThin?Math.max(3,c.area*.0015):Math.max(24,c.area*.012);
      const outer=contours[0],holes=contours.slice(1).filter(h=>Math.abs(Seg.signedArea(h))>=holeFloor),bboxArea=c.bbox.w*c.bbox.h,aspect=c.bbox.w/c.bbox.h,circularity=4*Math.PI*c.area/Math.max(1,c.perimeter*c.perimeter),center={x:c.centroid.x,y:c.centroid.y},radial=radialStats(outer,center);
      const touchesCanvas=c.bbox.x<=1||c.bbox.y<=1||c.bbox.x+c.bbox.w>=w-1||c.bbox.y+c.bbox.h>=h-1;
      components.push({...c,id:`component_${String(++componentCounter).padStart(3,'0')}`,outer,holes,metrics:{fillRatio:c.area/bboxArea,aspect,circularity,holeCount:holes.length,radialCV:radial.cv,contourPoints:outer.length,touchesCanvas}});
    }
    clusters.push({id:`C${String(k+1).padStart(2,'0')}`,index:k,color:km.centers[k],hex:Seg.rgbToHex(km.centers[k]),pixelCount:km.counts[k],borderCount:km.borderCounts[k],isBackground:k===bgIndex,isBackgroundLike:false,mask,labels:cc.labels,components});
  }
  const bgCluster=clusters.find(c=>c.isBackground);for(const c of clusters)if(!c.isBackground&&bgCluster&&Seg.colorDistance(c.color,bgCluster.color)<14)c.isBackgroundLike=true;clusters.sort((a,b)=>(a.isBackground?-1:0)-(b.isBackground?-1:0)||b.pixelCount-a.pixelCount);
  const profile=imageProfile(imageData,km,clusters);
  return{width:w,height:h,clusters,background:clusters.find(c=>c.isBackground)||clusters[0],profile,assignmentMap:km.assignments,sourceRGBA:imageData.data,options:{maxColors,minAreaRatio,simplifyTolerance,preserveThin,minComponentArea}};
};
global.ReaderSegmentation=Seg;
})(window);
