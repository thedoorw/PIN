/* iCAD Core Consolidation: one render entry with ordered middleware. */
const __iCADDrawModules=[];
function __iCADRegisterDrawModule(name,fn){
 if(typeof fn!=='function')throw Error('draw module requires function');
 __iCADDrawModules.push({name:String(name||('draw-'+__iCADDrawModules.length)),fn});
 return fn;
}
function __iCADDispatchDraw(args,count=__iCADDrawModules.length){
 const limit=Math.min(count,__iCADDrawModules.length);
 const run=(i,a)=>i<0?__iCADBaseDraw(...a):__iCADDrawModules[i].fn((...nextArgs)=>run(i-1,nextArgs.length?nextArgs:a),...a);
 return run(limit-1,args);
}
function __iCADDrawSnapshot(){const count=__iCADDrawModules.length;return (...args)=>__iCADDispatchDraw(args,count)}
function draw(...args){return __iCADDispatchDraw(args)}
window.__iCAD_LEGACY_DRAW_REGISTRY__={list:()=>__iCADDrawModules.map(x=>x.name),count:()=>__iCADDrawModules.length,snapshot:__iCADDrawSnapshot};

function drawLayoutSpace(){
  ensureDefaultViewport();
  drawPaperArtboard();
  drawPosterGrammarGuides();
  drawLayoutViewports();
  drawViewportSelectionGrips();
  drawLayoutObjects();
  drawLayoutPlotPreview();
  updateUCS();
  if(viewportEdit)drawGrips();
}
function drawLayoutViewports(){
  const lay=getActiveLayout();
  lay.viewports.forEach((vp,vi)=>{
    const r=viewportScreenRect(vp);
    const isActive=vi===activeViewportIndex;
    const showFrame=viewportEdit||plotSettings.viewportFrame;
    const viewportBg=(viewportEdit&&isActive)?'rgba(0,0,0,.92)':'#ffffff';
    ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.w,r.h);ctx.clip();ctx.fillStyle=viewportBg;ctx.fillRect(r.x,r.y,r.w,r.h);
    viewportRenderTarget=vp;
    objects.forEach((o,i)=>drawObj(o,viewportEdit&&isActive&&(selected.has(i)||i===hoverIndex)));
    if(viewportEdit&&isActive){if(temp)drawObj(temp,true);drawGhost();}
    viewportRenderTarget=null;ctx.restore();
    if(showFrame){ctx.save();ctx.lineWidth=viewportEdit&&isActive?2:1;ctx.strokeStyle=viewportEdit&&isActive?'rgba(148,154,160,.98)':'rgba(168,174,180,.78)';ctx.setLineDash(vp.locked?[6,4]:[]);ctx.strokeRect(r.x,r.y,r.w,r.h);ctx.setLineDash([]);if(viewportEdit&&isActive){ctx.fillStyle='rgba(176,182,188,.96)';ctx.font='12px Arial';ctx.fillText('MSPACE '+(vi+1)+(vp.locked?' LOCK':''),r.x+6,r.y+16);}ctx.restore();}
  });
}


function drawLayoutPlotPreview(){
  if(!plotSettings.preview&&!plotSettings.cropMarks&&!plotSettings.registrationMarks)return;
  const d=paperDims(),bleed=Math.max(0,paper.bleed||0),len=6,gap=2;
  ctx.save();ctx.strokeStyle='rgba(255,214,96,.82)';ctx.lineWidth=1;ctx.setLineDash([]);
  function L(a,b){const A=layoutScr(a),B=layoutScr(b);ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.stroke()}
  if(plotSettings.cropMarks){for(const x of [0,d.w])for(const y of [0,d.h]){const sx=x===0?-1:1,sy=y===0?-1:1;L({x:x+sx*gap,y},{x:x+sx*(gap+len),y});L({x,y:y+sy*gap},{x,y:y+sy*(gap+len)})}}
  if(plotSettings.registrationMarks){const r=Math.max(2,layoutView.s*1.5),marks=[{x:d.w/2,y:-Math.max(4,bleed||6)},{x:d.w/2,y:d.h+Math.max(4,bleed||6)},{x:-Math.max(4,bleed||6),y:d.h/2},{x:d.w+Math.max(4,bleed||6),y:d.h/2}];for(const p of marks){const s=layoutScr(p);ctx.beginPath();ctx.arc(s.x,s.y,r,0,Math.PI*2);ctx.moveTo(s.x-r*2,s.y);ctx.lineTo(s.x+r*2,s.y);ctx.moveTo(s.x,s.y-r*2);ctx.lineTo(s.x,s.y+r*2);ctx.stroke()}}
  if(plotSettings.preview){ctx.fillStyle='rgba(255,214,96,.88)';ctx.font='12px Arial';const p=layoutScr({x:0,y:-Math.max(10,bleed+8)});ctx.fillText(`PLOT PREVIEW ${layouts.current} / ${paper.name} / ${paper.dpi}dpi`,p.x,p.y)}
  ctx.restore();
}

function drawGhost(){if(!ghost)return;ctx.save();ctx.setLineDash([6,4]);ctx.globalAlpha=.72;const arr=Array.isArray(ghost)?ghost:[ghost];arr.forEach(o=>drawObj(o,true));ctx.restore()}
function bbox(o){if(window.__iCAD_BLOCK_ATTRIBUTE_V01__?.isStandalone?.(o)){const q=window.__iCAD_BLOCK_ATTRIBUTE_V01__.boundsStandalone(o);if(q)return q}if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)){const q=window.__iCAD_ANNOTATION_V01__.bounds(o);if(q)return q}if(o?.type==='array'&&window.__iCAD_ARRAY_V01__)return icadArrayBBox(o);if((o?.type==='hatch'||o?.type==='revcloud')&&window.__iCAD_HATCH_REVCLOUD_V04__){const b=window.__iCAD_HATCH_REVCLOUD_V04__.bbox(o);if(b)return b}if(o.type==='dimension'||o.type==='leader'||o.type==='centermark')return dimensionBBox(o);if(o.type==='line')return{minx:Math.min(o.a.x,o.b.x),miny:Math.min(o.a.y,o.b.y),maxx:Math.max(o.a.x,o.b.x),maxy:Math.max(o.a.y,o.b.y)};if(o.type==='pline'||o.type==='polygon'){let xs=o.pts.map(p=>p.x),ys=o.pts.map(p=>p.y);return{minx:Math.min(...xs),miny:Math.min(...ys),maxx:Math.max(...xs),maxy:Math.max(...ys)}}if(o.type==='arc'){let xs=[o.a.x,o.m.x,o.b.x],ys=[o.a.y,o.m.y,o.b.y];let ad=arcData(o);if(ad){xs.push(ad.c.x-ad.r,ad.c.x+ad.r);ys.push(ad.c.y-ad.r,ad.c.y+ad.r)}return{minx:Math.min(...xs),miny:Math.min(...ys),maxx:Math.max(...xs),maxy:Math.max(...ys)}}if(o.type==='rect')return{minx:Math.min(o.a.x,o.b.x),miny:Math.min(o.a.y,o.b.y),maxx:Math.max(o.a.x,o.b.x),maxy:Math.max(o.a.y,o.b.y)};if(o.type==='circle')return{minx:o.c.x-o.r,miny:o.c.y-o.r,maxx:o.c.x+o.r,maxy:o.c.y+o.r};if(o.type==='ellipse'||o.type==='ellipsearc'){const q=window.__iCAD_CURVE_GEOMETRY_V05__?.bbox?.(o);if(q)return q;}if(o.type==='table')return{minx:Math.min(o.a.x,o.b.x),miny:Math.min(o.a.y,o.b.y),maxx:Math.max(o.a.x,o.b.x),maxy:Math.max(o.a.y,o.b.y)};if(o.type==='point')return{minx:o.p.x-3,miny:o.p.y-3,maxx:o.p.x+3,maxy:o.p.y+3};if(o.type==='xline')return{minx:Math.min(o.a.x,o.b.x)-1e6,miny:Math.min(o.a.y,o.b.y)-1e6,maxx:Math.max(o.a.x,o.b.x)+1e6,maxy:Math.max(o.a.y,o.b.y)+1e6};if(o.type==='spline'){const q=window.__iCAD_CURVE_GEOMETRY_V05__?.bbox?.(o);if(q)return q}if(o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){let xs=o.pts.map(p=>p.x),ys=o.pts.map(p=>p.y);return{minx:Math.min(...xs),miny:Math.min(...ys),maxx:Math.max(...xs),maxy:Math.max(...ys)}}if(o.type==='donut')return{minx:o.c.x-o.r2,miny:o.c.y-o.r2,maxx:o.c.x+o.r2,maxy:o.c.y+o.r2};if(o.type==='image'||o.type==='wipeout')return{minx:Math.min(o.a.x,o.b.x),miny:Math.min(o.a.y,o.b.y),maxx:Math.max(o.a.x,o.b.x),maxy:Math.max(o.a.y,o.b.y)};if(o.type==='block'){const def=getBlockDefinition(o.name);if(def&&def.objects&&def.objects.length){const bb=blockWorldObjects(o).map(bbox).reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)}));return bb}return{minx:o.p.x-(o.w||50)/2,miny:o.p.y-(o.h||35)/2,maxx:o.p.x+(o.w||50)/2,maxy:o.p.y+(o.h||35)/2};}return{minx:o.p.x,miny:o.p.y-24,maxx:o.p.x+Math.max(80,String(o.text||'').length*12),maxy:o.p.y+40}}
function pointSegDist(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy;if(!l2)return dist(p,a);let t=((p.x-a.x)*dx+(p.y-a.y)*dy)/l2;t=Math.max(0,Math.min(1,t));return dist(p,{x:a.x+t*dx,y:a.y+t*dy})}
function hit(p,tol=7/view.s){
  let imageFallback=-1;
  for(let i=objects.length-1;i>=0;i--){
    const o=objects[i];if(!isObjectVisible(o))continue;if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)&&window.__iCAD_ANNOTATION_V01__.hit(o,p,tol))return i;if(o.type==='array'&&window.__iCAD_ARRAY_V01__?.hit?.(o,p,tol))return i;if((o.type==='hatch'||o.type==='revcloud')&&window.__iCAD_HATCH_REVCLOUD_V04__?.hit?.(o,p,tol))return i;if((o.type==='dimension'||o.type==='leader'||o.type==='centermark')&&hitDimension(o,p,tol))return i;
    if(o.type==='line'){if(pointSegDist(p,o.a,o.b)<tol)return i}
    if(o.type==='pline'||o.type==='polygon'){for(let j=1;j<o.pts.length;j++){if(pointSegDist(p,o.pts[j-1],o.pts[j])<tol)return i}}
    if(o.type==='arc'){if(pointSegDist(p,o.a,o.m)<tol||pointSegDist(p,o.m,o.b)<tol)return i;let ad=arcData(o);if(ad&&Math.abs(dist(p,ad.c)-ad.r)<tol)return i}
    if(o.type==='rect'){let b=bbox(o);if(p.x>=b.minx-tol&&p.x<=b.maxx+tol&&p.y>=b.miny-tol&&p.y<=b.maxy+tol)return i}
    if(o.type==='circle'&&Math.abs(dist(p,o.c)-o.r)<tol)return i;
    if(o.type==='ellipse'||o.type==='ellipsearc'){const q=window.__iCAD_CURVE_GEOMETRY_V05__?.closestPoint?.(o,p);if(q&&q.d<tol)return i}
    if((o.type==='text'||o.type==='mtext')&&dist(p,o.p)<tol*2)return i;
    if(o.type==='point'&&dist(p,o.p)<tol*1.5)return i;
    if(o.type==='xline'){const dx=o.b.x-o.a.x,dy=o.b.y-o.a.y,L=Math.hypot(dx,dy);if(L>geometryTolerance&&Math.abs((p.x-o.a.x)*dy-(p.y-o.a.y)*dx)/L<tol)return i}
    if(o.type==='spline'){const q=window.__iCAD_CURVE_GEOMETRY_V05__?.closestPoint?.(o,p);if(q&&q.d<tol)return i}if(o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){for(let j=1;j<o.pts.length;j++){if(pointSegDist(p,o.pts[j-1],o.pts[j])<tol)return i}}
    if(o.type==='donut'&&(Math.abs(dist(p,o.c)-o.r1)<tol||Math.abs(dist(p,o.c)-o.r2)<tol))return i;
    if(o.type==='image'||o.type==='wipeout'||o.type==='block'){
      let b=bbox(o);
      if(p.x>=b.minx-tol&&p.x<=b.maxx+tol&&p.y>=b.miny-tol&&p.y<=b.maxy+tol){
        if(o.type==='image'&&o.locked){if(imageFallback<0)imageFallback=i;continue}
        return i;
      }
    }
    if(o.type==='table'){let b=bbox(o);if(p.x>=b.minx-tol&&p.x<=b.maxx+tol&&p.y>=b.miny-tol&&p.y<=b.maxy+tol)return i}
  }
  return imageFallback;
}
const snapMagnetConfig={acquirePx:12,releasePx:18,maxEntities:256,maxSegments:160,maxCandidates:640,lockBiasPx:3};
let snapMagnetState={raw:null,effective:null,locked:null,candidates:[],lastReason:'init'};
const snapPriority={END:0,MID:1,CEN:2,INT:3,PERP:4,QUAD:5,NODE:6,INS:7,GCE:8,TAN:9,EXT:10,NEA:11,APP:12,PAR:13};
function snapModeAllowed(type){const k=osnapTypeMap[type]||type;if(osnapMode==='PERSISTENT')return osnapSettingAllows(type);return osnapMode==='ALL'||osnapMode===type||osnapMode===k}
function snapCandidateId(c){return `${c.type}|${c.entity??''}|${c.entity2??''}|${c.subentityId??''}|${c.pt.x.toFixed(6)}|${c.pt.y.toFixed(6)}`}
function clearSnapMagnet(reason='clear'){snapMagnetState.raw=null;snapMagnetState.effective=null;snapMagnetState.locked=null;snapMagnetState.candidates=[];snapMagnetState.lastReason=reason}
function snapEntityNearPointer(o,p,range){const b=bbox(o);if(!b||![b.minx,b.miny,b.maxx,b.maxy].every(Number.isFinite))return true;return p.x>=b.minx-range&&p.x<=b.maxx+range&&p.y>=b.miny-range&&p.y<=b.maxy+range}

function draftingReferencePoint(){
  if(typeof session!=='undefined'&&session?.base&&Number.isFinite(session.base.x)&&Number.isFinite(session.base.y))return session.base;
  if(opBase&&Number.isFinite(opBase.x)&&Number.isFinite(opBase.y))return opBase;
  if(basePoint&&Number.isFinite(basePoint.x)&&Number.isFinite(basePoint.y))return basePoint;
  if(mirrorP1&&Number.isFinite(mirrorP1.x)&&Number.isFinite(mirrorP1.y))return mirrorP1;
  if(Array.isArray(dimPoints)&&dimPoints.length){const q=dimPoints[dimPoints.length-1];if(q&&Number.isFinite(q.x)&&Number.isFinite(q.y))return q}
  return null
}
function draftingArcPoint(ad,a){return{x:ad.c.x+Math.cos(a)*ad.r,y:ad.c.y+Math.sin(a)*ad.r}}
function draftingNormAngle(a){const t=Math.PI*2;while(a<0)a+=t;while(a>=t)a-=t;return a}
function draftingArcMidpoint(ad){let a=draftingNormAngle(ad.aa),b=draftingNormAngle(ad.ba),delta;if(ad.ccw){delta=b-a;if(delta<0)delta+=Math.PI*2}else{delta=a-b;if(delta<0)delta+=Math.PI*2;delta=-delta}return draftingArcPoint(ad,a+delta/2)}
function draftingPolygonCentroid(pts){
  const a=(pts||[]).filter(q=>q&&Number.isFinite(q.x)&&Number.isFinite(q.y));if(a.length<3)return null;let A=0,cx=0,cy=0;for(let i=0;i<a.length;i++){const p=a[i],q=a[(i+1)%a.length],z=p.x*q.y-q.x*p.y;A+=z;cx+=(p.x+q.x)*z;cy+=(p.y+q.y)*z}if(Math.abs(A)<1e-12)return null;return{x:cx/(3*A),y:cy/(3*A)}
}
function draftingTangentPoints(ref,c,r){const dx=ref.x-c.x,dy=ref.y-c.y,d=Math.hypot(dx,dy);if(!(d>r+Math.max(geometryTolerance,1e-9)))return[];const a=Math.atan2(dy,dx),b=Math.acos(r/d);return[draftingArcPoint({c,r},a+b),draftingArcPoint({c,r},a-b)]}
function draftingCurveRelationRoots(o,ref,relation='TANGENT',samples=160){
  const G=window.__iCAD_CURVE_GEOMETRY_V05__,N=Math.max(48,Math.min(320,Number(samples)||160)),eps=Math.max(geometryTolerance*10,1e-8);if(!o||!ref||typeof G?.pointAt!=='function'||typeof G?.tangentAt!=='function')return[];
  const evalAt=t=>{const q=G.pointAt(o,Math.max(0,Math.min(1,t))),u=G.tangentAt(o,Math.max(0,Math.min(1,t)));if(!q||!u)return null;const vx=ref.x-q.x,vy=ref.y-q.y,vm=Math.hypot(vx,vy),um=Math.hypot(u.x,u.y);if(!(vm>eps&&um>eps))return null;const ux=u.x/um,uy=u.y/um,vx1=vx/vm,vy1=vy/vm,value=relation==='PERP'?ux*vx1+uy*vy1:ux*vy1-uy*vx1;return{t,q,value}};
  const roots=[],push=r=>{if(!r?.q||!Number.isFinite(r.value))return;if(Math.abs(r.value)>2e-5)return;if(!roots.some(x=>draftingSamePoint(x.q,r.q,Math.max(eps*50,1e-5))))roots.push(r)};
  let prev=evalAt(0);if(prev&&Math.abs(prev.value)<=2e-5)push(prev);
  for(let i=1;i<=N;i++){const cur=evalAt(i/N);if(!cur){prev=cur;continue}if(Math.abs(cur.value)<=2e-5)push(cur);if(prev&&Number.isFinite(prev.value)&&prev.value*cur.value<0){let lo=prev.t,hi=cur.t,fl=prev.value,best=Math.abs(prev.value)<=Math.abs(cur.value)?prev:cur;for(let k=0;k<42;k++){const mid=(lo+hi)/2,m=evalAt(mid);if(!m)break;if(Math.abs(m.value)<Math.abs(best.value))best=m;if(Math.abs(m.value)<=1e-10){best=m;break}if(fl*m.value<=0)hi=mid;else{lo=mid;fl=m.value}}push(best)}prev=cur}
  return roots
}
function draftingClearTransient(reason='clear'){
  const keepOsnapModifier=reason==='otrack-off';
  if(!keepOsnapModifier&&typeof v312RestoreOsnapOverride==='function')v312RestoreOsnapOverride('drafting-'+reason);
  draftingTransient.cycleOffset=0;draftingTransient.lastCandidateSignature='';draftingTransient.extensionSources=[];draftingTransient.parallelSources=[];draftingTransient.lastResolved=null;draftingTransient.temporaryTrackingArmed=false;draftingTransient.temporaryTrackingPoint=null;if(!keepOsnapModifier)draftingTransient.fromOverride={active:false,stage:'BASE',base:null};osnapTrackPoints=[];clearSnapMagnet?.('drafting-'+reason);showTrackGuides?.(null);
  if(snapmark)snapmark.style.display='none';if(snaplabel)snaplabel.style.display='none'
}
function draftingRegisterExtensionSource(c){if(!c?.sourceGeometry||c.type!=='END')return;const sg=c.sourceGeometry,key=`${c.entity}|${c.subentityId??''}`;let row=null;if(sg.kind==='segment'&&sg.a&&sg.b)row={key,kind:'segment',a:{...sg.a},b:{...sg.b},entity:c.entity,subentityId:c.subentityId,at:Date.now()};else if(sg.kind==='arc'&&sg.object?.a&&sg.object?.m&&sg.object?.b)row={key,kind:'arc',object:{type:'arc',a:{...sg.object.a},m:{...sg.object.m},b:{...sg.object.b}},endpoint:sg.endpoint==='B'?'B':'A',entity:c.entity,subentityId:c.subentityId,at:Date.now()};if(!row)return;draftingTransient.extensionSources=draftingTransient.extensionSources.filter(x=>x.key!==key);draftingTransient.extensionSources.push(row);if(draftingTransient.extensionSources.length>8)draftingTransient.extensionSources.shift()}
function draftingRegisterParallelSource(sg){if(!sg?.a||!sg?.b)return false;const dx=sg.b.x-sg.a.x,dy=sg.b.y-sg.a.y,L=Math.hypot(dx,dy);if(!(L>Math.max(geometryTolerance,1e-9)))return false;let ux=dx/L,uy=dy/L;if(ux<0||(Math.abs(ux)<=1e-12&&uy<0)){ux=-ux;uy=-uy}const key=`${sg.entity}|${sg.subentityId??''}`,row={key,dir:{x:ux,y:uy},entity:sg.entity,subentityId:sg.subentityId,at:Date.now(),metadata:{...(sg.metadata||{})}};draftingTransient.parallelSources=draftingTransient.parallelSources.filter(x=>x.key!==key);draftingTransient.parallelSources.push(row);if(draftingTransient.parallelSources.length>8)draftingTransient.parallelSources.shift();return true}
function draftingSamePoint(a,b,tol=Math.max(geometryTolerance*10,1e-7)){return!!a&&!!b&&Math.hypot(a.x-b.x,a.y-b.y)<=tol}
function draftingEllipseArcAngleEligible(o,a){
  if(!o||o.type!=='ellipsearc')return true;const G=window.__iCAD_CURVE_GEOMETRY_V05__,iv=G?.ellipseInterval?.(o);if(!iv)return false;const TAU=Math.PI*2,n=x=>{x=Number(x)||0;return((x%TAU)+TAU)%TAU},start=n(iv.start),target=n(a),sweep=Math.max(0,Math.min(TAU,Number(iv.sweep)||0)),d=iv.ccw?n(target-start):n(start-target);return d<=sweep+Math.max(geometryTolerance*10,1e-9)
}
function snapCandidateProvider(p,rangePx=snapMagnetConfig.releasePx,context=null){
  if(!flags.OSNAP)return [];
  const screenScale=Math.max(.001,view.s),range=rangePx/screenScale,out=[],scannedEntities=[],segs=[],circles=[],arcs=[],geomEntities=[];let scanned=0;
  const ref=context?.referencePoint||draftingReferencePoint();
  const add=(pt,type,entity=-1,entity2=-1,meta={})=>{if(!pt||!Number.isFinite(pt.x)||!Number.isFinite(pt.y)||!snapModeAllowed(type)||out.length>=snapMagnetConfig.maxCandidates)return;const d=dist(p,pt);if(d>range)return;const c={pt:{x:pt.x,y:pt.y},pointWCS:{x:pt.x,y:pt.y},type,entity,entityId:typeof entity==='number'?(objects[entity]?.entityId||objects[entity]?.id||entity):entity,entity2,subentityId:meta.subentityId??null,priority:snapPriority[type]??50,distance:d,screenDistance:d*screenScale,sourceGeometry:meta.sourceGeometry||null,metadata:meta.metadata||{}};if(!out.some(x=>x.type===c.type&&x.entity===c.entity&&x.entity2===c.entity2&&draftingSamePoint(x.pt,c.pt)))out.push(c)};
  const addSeg=(a,b,entity,subentityId,metadata={})=>{if(a&&b&&segs.length<snapMagnetConfig.maxSegments)segs.push({a,b,entity,subentityId,sourceGeometry:{kind:'segment',a:{...a},b:{...b}},metadata})};
  const pushGeom=(o,entity,prefix='',metadata={})=>{if(!o||geomEntities.length>=96)return;geomEntities.push({object:o,entity,prefix,metadata})};
  const scanGeometry=(o,entity,prefix='',metadata={})=>{
    if(!o)return;
    const sid=x=>prefix?`${prefix}${x}`:x;
    const attrApi=window.__iCAD_BLOCK_ATTRIBUTE_V01__,attrMeasure=attrApi?.measureEntity?.(o);
    if(attrMeasure?.supported&&attrMeasure.point){if(o.invisible!==true)add(attrMeasure.point,'INS',entity,-1,{subentityId:sid(`ATTR:${String(o.tag||o.type||'').toUpperCase()}:INS`),metadata:{...metadata,attribute:true,attributeType:String(o.type||'').toUpperCase(),attributeTag:String(o.tag||'').toUpperCase(),attributeEntityId:o.entityId||null,attributeDefinitionId:o.definitionId||o.attributeDefinitionId||null}});pushGeom(o,entity,prefix,{...metadata,attribute:true});return}
    if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)){for(const q of window.__iCAD_ANNOTATION_V01__.snapPoints(o)||[])add(q.pt,q.type,entity,-1,{subentityId:sid(q.subentityId||q.type||''),metadata:{...metadata,annotation:true}});if(o.type==='leader'&&snapModeAllowed('MID')&&Array.isArray(o.pts))for(let j=1;j<o.pts.length;j++){const a=o.pts[j-1],b=o.pts[j],sg={kind:'segment',a,b};add({x:(a.x+b.x)/2,y:(a.y+b.y)/2},'MID',entity,-1,{subentityId:sid(`LEADER:S${j-1}`),sourceGeometry:sg,metadata:{...metadata,annotation:true}})}pushGeom(o,entity,prefix,metadata);return}
    if(o.type==='line'){
      const sg={kind:'segment',a:o.a,b:o.b};add(o.a,'END',entity,-1,{subentityId:sid('A'),sourceGeometry:sg,metadata});add(o.b,'END',entity,-1,{subentityId:sid('B'),sourceGeometry:sg,metadata});add({x:(o.a.x+o.b.x)/2,y:(o.a.y+o.b.y)/2},'MID',entity,-1,{subentityId:sid('SEG0'),sourceGeometry:sg,metadata});addSeg(o.a,o.b,entity,sid('SEG0'),metadata);pushGeom(o,entity,prefix,metadata);return
    }
    if(o.type==='pline'||o.type==='polygon'){
      const pts=o.pts||[];for(let j=0;j<pts.length;j++)add(pts[j],'END',entity,-1,{subentityId:sid(`V${j}`),metadata});for(let j=1;j<pts.length;j++){const sg={kind:'segment',a:pts[j-1],b:pts[j]};add({x:(pts[j-1].x+pts[j].x)/2,y:(pts[j-1].y+pts[j].y)/2},'MID',entity,-1,{subentityId:sid(`S${j-1}`),sourceGeometry:sg,metadata});addSeg(pts[j-1],pts[j],entity,sid(`S${j-1}`),metadata)}
      const closed=o.type==='polygon'||o.closed===true||(pts.length>2&&draftingSamePoint(pts[0],pts[pts.length-1]));if(closed&&pts.length>2&&!draftingSamePoint(pts[0],pts[pts.length-1])){const sg={kind:'segment',a:pts[pts.length-1],b:pts[0]};add({x:(sg.a.x+sg.b.x)/2,y:(sg.a.y+sg.b.y)/2},'MID',entity,-1,{subentityId:sid('SCLOSE'),sourceGeometry:sg,metadata});addSeg(sg.a,sg.b,entity,sid('SCLOSE'),metadata)}
      if(snapModeAllowed('GCE')&&closed){const c=draftingPolygonCentroid(pts);if(c)add(c,'GCE',entity,-1,{subentityId:sid('GCE'),metadata})}pushGeom(o,entity,prefix,metadata);return
    }
    if(o.type==='arc'){
      const ad=arcData(o);if(ad){const arcSource={type:'arc',a:{...o.a},m:{...o.m},b:{...o.b}};add(o.a,'END',entity,-1,{subentityId:sid('A'),sourceGeometry:{kind:'arc',object:arcSource,endpoint:'A'},metadata});add(o.b,'END',entity,-1,{subentityId:sid('B'),sourceGeometry:{kind:'arc',object:arcSource,endpoint:'B'},metadata});add(draftingArcMidpoint(ad),'MID',entity,-1,{subentityId:sid('MID'),metadata});add(ad.c,'CEN',entity,-1,{subentityId:sid('CEN'),metadata});for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){const q=draftingArcPoint(ad,a);if(angleOnArc(q,ad))add(q,'QUAD',entity,-1,{subentityId:sid(`Q${a}`),metadata})}arcs.push({...ad,entity,object:o,subentityId:sid('ARC'),metadata})}else{addSeg(o.a,o.m,entity,sid('A-M'),metadata);addSeg(o.m,o.b,entity,sid('M-B'),metadata)}pushGeom(o,entity,prefix,metadata);return
    }
    if(o.type==='rect'||o.type==='table'||o.type==='image'){
      const pts=[o.a,{x:o.b.x,y:o.a.y},o.b,{x:o.a.x,y:o.b.y}];for(let j=0;j<4;j++){const q=pts[j],r=pts[(j+1)%4],sg={kind:'segment',a:q,b:r};add(q,'END',entity,-1,{subentityId:sid(`V${j}`),sourceGeometry:sg,metadata});add({x:(q.x+r.x)/2,y:(q.y+r.y)/2},'MID',entity,-1,{subentityId:sid(`S${j}`),sourceGeometry:sg,metadata});if(o.type!=='image')addSeg(q,r,entity,sid(`S${j}`),metadata)}
      if(snapModeAllowed('GCE')&&o.type==='rect')add({x:(o.a.x+o.b.x)/2,y:(o.a.y+o.b.y)/2},'GCE',entity,-1,{subentityId:sid('GCE'),metadata});if(o.type!=='image')pushGeom(o,entity,prefix,metadata);return
    }
    if(o.type==='circle'){
      add(o.c,'CEN',entity,-1,{subentityId:sid('CEN'),metadata});for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5])add({x:o.c.x+Math.cos(a)*o.r,y:o.c.y+Math.sin(a)*o.r},'QUAD',entity,-1,{subentityId:sid(`Q${a}`),metadata});circles.push({c:o.c,r:o.r,entity,object:o,subentityId:sid('CIRCLE'),metadata});pushGeom(o,entity,prefix,metadata);return
    }
    if(o.type==='ellipse'||o.type==='ellipsearc'){
      const G=window.__iCAD_CURVE_GEOMETRY_V05__;add(o.c,'CEN',entity,-1,{subentityId:sid('CEN'),metadata});for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){const q=G?.ellipsePoint?.(o,a);if(o.type!=='ellipsearc'||draftingEllipseArcAngleEligible(o,a))add(q,'QUAD',entity,-1,{subentityId:sid(`Q${a}`),metadata})}if(o.type==='ellipsearc'){add(G?.ellipsePoint?.(o,o.start),'END',entity,-1,{subentityId:sid('A'),metadata});add(G?.ellipsePoint?.(o,o.end),'END',entity,-1,{subentityId:sid('B'),metadata});add(G?.pointAt?.(o,.5),'MID',entity,-1,{subentityId:sid('MID'),metadata})}pushGeom(o,entity,prefix,metadata);return
    }
    if(o.type==='spline'){
      const G=window.__iCAD_CURVE_GEOMETRY_V05__;add(G?.pointAt?.(o,0),'END',entity,-1,{subentityId:sid('A'),metadata});add(G?.pointAt?.(o,1),'END',entity,-1,{subentityId:sid('B'),metadata});const gl=Number(G?.length?.(o)),gm=Number.isFinite(gl)&&gl>0&&typeof G?.pointAtLength==='function'?G.pointAtLength(o,gl/2):G?.pointAt?.(o,.5);add(gm,'MID',entity,-1,{subentityId:sid('MID'),metadata:{...metadata,sharedCurveGeometry:true}});if(o.closed&&snapModeAllowed('GCE')){const c=draftingPolygonCentroid(G?.sample?.(o,48)||[]);if(c)add(c,'GCE',entity,-1,{subentityId:sid('GCE'),metadata})}pushGeom(o,entity,prefix,metadata);return
    }
    if(o.type==='dimension'){const dimNodes=[];const collect=(q,key)=>{if(q&&Number.isFinite(q.x)&&Number.isFinite(q.y))dimNodes.push({q,key})};for(const k of ['a','b','p','c','v','m','textPosition'])collect(o[k],k);if(o.definition)for(const k of ['p1','p2','location','vertex','feature','leaderEnd','datum','startPoint','endPoint','midPoint','center'])collect(o.definition[k],`definition.${k}`);for(const n of dimNodes)add(n.q,'NODE',entity,-1,{subentityId:sid(`DIM:${n.key}`),metadata:{...metadata,dimension:true}});pushGeom(o,entity,prefix,metadata);return}
    if(o.type==='point'){add(o.p,'NODE',entity,-1,{subentityId:sid('NODE'),metadata});pushGeom(o,entity,prefix,metadata);return}
    if(o.type==='text'||o.type==='mtext'){add(o.p,'INS',entity,-1,{subentityId:sid('INS'),metadata});pushGeom(o,entity,prefix,metadata);return}
    pushGeom(o,entity,prefix,metadata)
  };
  for(let entity=0;entity<objects.length&&scanned<snapMagnetConfig.maxEntities;entity++){
    const o=objects[entity];if(!o||!isObjectVisible(o)||!snapEntityNearPointer(o,p,range))continue;scanned++;scannedEntities.push(entity);
    if(o.type==='block'){
      add(o.p,'INS',entity,-1,{subentityId:'INS',metadata:{blockReference:true,blockName:o.name,definitionId:o.definitionId||null}});
      const attrApi=window.__iCAD_BLOCK_ATTRIBUTE_V01__,def=typeof getBlockDefinition==='function'?getBlockDefinition(o.name):null;
      if(attrApi?.worldAttribute&&Array.isArray(def?.attributes)){for(const a of def.attributes){const tag=String(a?.tag||'').toUpperCase();if(!tag)continue;let ref=null,item=a;if(!a?.constant){ref=(o.attributeRefs||[]).find(r=>r?.definitionId===a?.id||String(r?.tag||'').toUpperCase()===tag)||null;if(!ref)continue;item=ref}let aw=null;try{aw=attrApi.worldAttribute(o,item)}catch(_){aw=null}if(!aw?.p||aw.invisible)continue;add(aw.p,'INS',entity,-1,{subentityId:`ATTR:${tag}:INS`,metadata:{blockReference:true,blockName:o.name,definitionId:o.definitionId||null,attribute:true,attributeType:a?.constant?'ATTRIB_CONSTANT':'ATTRIB',attributeTag:tag,attributeEntityId:ref?.entityId||null,attributeDefinitionId:a?.id||ref?.definitionId||null}})}}
      let leaves=[];try{leaves=typeof blockWorldObjects==='function'?(blockWorldObjects(o)||[]):[]}catch(_){leaves=[]}
      for(let bi=0;bi<leaves.length&&bi<256;bi++){const child=leaves[bi];if(!child||!snapEntityNearPointer(child,p,range))continue;scanGeometry(child,entity,`B${bi}:`,{blockReference:true,blockName:o.name,definitionId:o.definitionId||null,childIndex:bi,childEntityId:child.entityId||null})}
      continue
    }
    scanGeometry(o,entity)
  }
  if(snapModeAllowed('INT')||snapModeAllowed('APP')){
    const geoms=geomEntities.slice(0,72);for(let a=0;a<geoms.length;a++)for(let b=a+1;b<geoms.length;b++){if(out.length>=snapMagnetConfig.maxCandidates)break;const A=geoms[a],B=geoms[b],r=typeof v240EntityIntersections==='function'?v240EntityIntersections(A.object,B.object):(typeof v230EntityIntersections==='function'?v230EntityIntersections(A.object,B.object):{points:[],supported:false});if(!r?.supported)continue;for(const q of r.points||[]){const meta={sharedIntersection:true,approximate:!!r.approximate,sourceA:A.metadata,sourceB:B.metadata};if(snapModeAllowed('INT'))add(q,'INT',A.entity,B.entity,{subentityId:`${A.prefix||''}×${B.prefix||''}`,metadata:meta});if(snapModeAllowed('APP'))add(q,'APP',A.entity,B.entity,{subentityId:`${A.prefix||''}×${B.prefix||''}`,metadata:{...meta,planarApparent:true}})}}
  }
  if(snapModeAllowed('EXT')){
    const now=Date.now(),G=window.__iCAD_CURVE_GEOMETRY_V05__;draftingTransient.extensionSources=draftingTransient.extensionSources.filter(x=>now-x.at<18000);for(const sg of draftingTransient.extensionSources){if(sg.kind==='arc'&&sg.object&&typeof G?.curveParameterCandidates==='function'&&typeof G?.pointAtExtended==='function'){const vals=(G.curveParameterCandidates(sg.object,p)||[]).filter(Number.isFinite),tol=Math.max(geometryTolerance*10,1e-7),eligible=sg.endpoint==='A'?vals.filter(t=>t<-tol):vals.filter(t=>t>1+tol);if(eligible.length){const t=sg.endpoint==='A'?Math.max(...eligible):Math.min(...eligible),q=G.pointAtExtended(sg.object,t);add(q,'EXT',sg.entity,-1,{subentityId:sg.subentityId,sourceGeometry:{kind:'arc',object:sg.object,endpoint:sg.endpoint},metadata:{acquired:true,sharedCurveGeometry:true,extensionEndpoint:sg.endpoint}})}continue}if(sg.kind!=='segment'||!sg.a||!sg.b)continue;const dx=sg.b.x-sg.a.x,dy=sg.b.y-sg.a.y,l2=dx*dx+dy*dy;if(l2<=1e-18)continue;const t=((p.x-sg.a.x)*dx+(p.y-sg.a.y)*dy)/l2;if(t<0||t>1)add({x:sg.a.x+t*dx,y:sg.a.y+t*dy},'EXT',sg.entity,-1,{subentityId:sg.subentityId,sourceGeometry:{kind:'segment',a:sg.a,b:sg.b},metadata:{acquired:true}})}
  }
  if(ref&&snapModeAllowed('PERP')){
    for(const sg of segs){const dx=sg.b.x-sg.a.x,dy=sg.b.y-sg.a.y,l2=dx*dx+dy*dy;if(l2<=1e-18)continue;const t=((ref.x-sg.a.x)*dx+(ref.y-sg.a.y)*dy)/l2;if(t>=-geometryTolerance&&t<=1+geometryTolerance)add({x:sg.a.x+t*dx,y:sg.a.y+t*dy},'PERP',sg.entity,-1,{subentityId:sg.subentityId,sourceGeometry:sg.sourceGeometry,metadata:{...sg.metadata,referencePoint:{...ref}}})}
    for(const c of circles){const vx=ref.x-c.c.x,vy=ref.y-c.c.y,ll=Math.hypot(vx,vy);if(ll>1e-12){for(const sign of [1,-1])add({x:c.c.x+sign*vx/ll*c.r,y:c.c.y+sign*vy/ll*c.r},'PERP',c.entity,-1,{subentityId:c.subentityId,metadata:{...c.metadata,referencePoint:{...ref}}})}}
    for(const ad of arcs){const vx=ref.x-ad.c.x,vy=ref.y-ad.c.y,ll=Math.hypot(vx,vy);if(ll>1e-12)for(const sign of [1,-1]){const q={x:ad.c.x+sign*vx/ll*ad.r,y:ad.c.y+sign*vy/ll*ad.r};if(angleOnArc(q,ad))add(q,'PERP',ad.entity,-1,{subentityId:ad.subentityId,metadata:{...ad.metadata,referencePoint:{...ref}}})}}
    for(const ge of geomEntities){const o=ge.object;if(!o||!['ellipse','ellipsearc','spline'].includes(o.type))continue;for(const r of draftingCurveRelationRoots(o,ref,'PERP'))add(r.q,'PERP',ge.entity,-1,{subentityId:`${ge.prefix||''}PERP`,metadata:{...ge.metadata,referencePoint:{...ref},sharedCurveGeometry:true,boundedRelationRoot:true}})}
  }
  if(ref&&snapModeAllowed('TAN')){
    for(const c of circles)for(const q of draftingTangentPoints(ref,c.c,c.r))add(q,'TAN',c.entity,-1,{subentityId:c.subentityId,metadata:{...c.metadata,referencePoint:{...ref},analytic:true}});
    for(const ad of arcs)for(const q of draftingTangentPoints(ref,ad.c,ad.r))if(angleOnArc(q,ad))add(q,'TAN',ad.entity,-1,{subentityId:ad.subentityId,metadata:{...ad.metadata,referencePoint:{...ref},analytic:true}});
    for(const ge of geomEntities){const o=ge.object;if(!o||!['ellipse','ellipsearc','spline'].includes(o.type))continue;for(const r of draftingCurveRelationRoots(o,ref,'TANGENT'))add(r.q,'TAN',ge.entity,-1,{subentityId:`${ge.prefix||''}TAN`,metadata:{...ge.metadata,referencePoint:{...ref},sharedCurveGeometry:true,boundedRelationRoot:true}})}
  }
  if(ref&&snapModeAllowed('PAR')&&!flags.ORTHO){
    const now=Date.now(),tol=Math.max(geometryTolerance*10,1e-9);draftingTransient.parallelSources=draftingTransient.parallelSources.filter(x=>now-x.at<18000);for(const sg of segs){const dx=sg.b.x-sg.a.x,dy=sg.b.y-sg.a.y,l2=dx*dx+dy*dy;if(!(l2>tol*tol))continue;const t=Math.max(0,Math.min(1,((p.x-sg.a.x)*dx+(p.y-sg.a.y)*dy)/l2)),q={x:sg.a.x+t*dx,y:sg.a.y+t*dy};if(dist(p,q)<=range)draftingRegisterParallelSource(sg)}for(const ps of draftingTransient.parallelSources){const vx=p.x-ref.x,vy=p.y-ref.y,t=vx*ps.dir.x+vy*ps.dir.y,q={x:ref.x+ps.dir.x*t,y:ref.y+ps.dir.y*t};add(q,'PAR',ps.entity,-1,{subentityId:ps.subentityId,metadata:{...ps.metadata,acquired:true,parallelDirection:{...ps.dir},parallelOrigin:{...ref},sharedTrackingAuthority:true}})}
  }
  if(snapModeAllowed('NEA')){
    const G=window.__iCAD_CURVE_GEOMETRY_V05__;for(const ge of geomEntities){const o=ge.object;if(!o)continue;let q=null;if(typeof G?.closestPoint==='function')q=G.closestPoint(o,p);if(q?.q)add(q.q,'NEA',ge.entity,-1,{subentityId:`${ge.prefix||''}NEA`,metadata:{...ge.metadata,sharedCurveGeometry:true}});else if(o.type==='point')add(o.p,'NEA',ge.entity,-1,{subentityId:`${ge.prefix||''}NEA`,metadata:ge.metadata})}
  }
  return out
}
function snapCandidateContextPenalty(c){if(['MOVE','COPY','ROTATE','SCALE'].includes(mode)&&opBase&&c.type==='NEA')return 2;if(['LINE','PLINE','POLYGON'].includes(mode)&&['END','INT','MID'].includes(c.type))return -1;return 0}
function snapCandidateTier(c){if(['END','MID','CEN','INT','QUAD','NODE','INS','GCE'].includes(c.type))return 0;if(['PERP','TAN'].includes(c.type))return 1;return 2}
function rankSnapCandidates(candidates){return candidates.slice().sort((a,b)=>{const at=snapCandidateTier(a),bt=snapCandidateTier(b);if(at!==bt)return at-bt;const ad=a.screenDistance,bd=b.screenDistance;if(Math.abs(ad-bd)>.25)return ad-bd;const ap=(snapPriority[a.type]??50)+snapCandidateContextPenalty(a),bp=(snapPriority[b.type]??50)+snapCandidateContextPenalty(b);if(ap!==bp)return ap-bp;return snapCandidateId(a).localeCompare(snapCandidateId(b))})}
function resolveSnapMagnet(p,context=null){
  snapMagnetConfig.acquirePx=Math.max(1,Math.min(50,Number(draftingAppSettings.aperturePx)||12));snapMagnetConfig.releasePx=Math.max(snapMagnetConfig.acquirePx+4,Math.round(snapMagnetConfig.acquirePx*1.5));
  snapMagnetState.raw={x:p.x,y:p.y};if(!flags.OSNAP){clearSnapMagnet('osnap-off');return null}
  const candidates=snapCandidateProvider(p,snapMagnetConfig.releasePx,context),ranked=rankSnapCandidates(candidates),sig=ranked.map(snapCandidateId).join(';');snapMagnetState.candidates=candidates;
  if(sig!==draftingTransient.lastCandidateSignature){draftingTransient.lastCandidateSignature=sig;draftingTransient.cycleOffset=0}
  const locked=snapMagnetState.locked;if(locked&&draftingTransient.cycleOffset===0){const same=candidates.find(c=>snapCandidateId(c)===locked.id);if(same&&same.screenDistance<=snapMagnetConfig.releasePx){snapMagnetState.effective=cloneObj(same.pt);snapMagnetState.locked={...same,id:locked.id};snapMagnetState.lastReason='hysteresis-hold';draftingTransient.lastResolved=snapMagnetState.locked;return snapMagnetState.locked}snapMagnetState.locked=null}
  const eligible=ranked.filter(c=>c.screenDistance<=snapMagnetConfig.acquirePx);if(!eligible.length){snapMagnetState.effective={x:p.x,y:p.y};snapMagnetState.lastReason='no-candidate';draftingTransient.lastResolved=null;return null}
  const idx=((draftingTransient.cycleOffset%eligible.length)+eligible.length)%eligible.length,best={...eligible[idx]};best.id=snapCandidateId(best);snapMagnetState.locked=best;snapMagnetState.effective=cloneObj(best.pt);snapMagnetState.lastReason=idx?'cycled':'acquired';draftingTransient.lastResolved=best;return best
}
function osnap(p){return resolveSnapMagnet(p)}
function cursor(e){const r=wrap.getBoundingClientRect();mouse.x=e.clientX-r.left;mouse.y=e.clientY-r.top;let p=wrd(mouse.x,mouse.y),g=snapGrid(p),s=osnap(p),track=null,polar=null;if(s){g=s.pt;rememberOsnapTrack(s)}else{track=applyObjectTrack(g);if(track){g=track.pt}else{polar=applyPolarTrack(g);if(polar)g=polar.pt}}if(s||track||polar){let info=s||track||polar,sp=scr(g);snapmark.style.left=sp.x+'px';snapmark.style.top=sp.y+'px';snapmark.className='snapmark '+(info.type==='CEN'?'center':'');snapmark.style.display='block';snaplabel.textContent=info.type;snaplabel.style.left=sp.x+'px';snaplabel.style.top=sp.y+'px';snaplabel.style.display='block';showTrackGuides(track||(s?.type==='PAR'&&s.metadata?.parallelDirection?{axis:'parallel',origin:s.metadata.parallelOrigin||s.pt,direction:s.metadata.parallelDirection}:null))}else{snapmark.style.display=snaplabel.style.display='none';showTrackGuides(null)}mouse.w=g;coord.textContent=`${spaceLabel()} ${g.x.toFixed(1)}, ${g.y.toFixed(1)} | ${Math.round(view.s*100)}%`;cx.style.left=(mouse.x-52)+'px';cx.style.top=mouse.y+'px';cy.style.left=mouse.x+'px';cy.style.top=(mouse.y-52)+'px';pick.style.left=mouse.x+'px';pick.style.top=mouse.y+'px';cx.style.display=cy.style.display='block';pick.style.display=((!drawModes.has(mode)||mode==='MTEXT')&&!selectFirst&&mode!=='PAN')?'block':'none';if(mode==='MTEXT'){pick.classList.add('mtext-active');wrap.classList.add('icad-mtext-command-active')}else{pick.classList.remove('mtext-active');wrap.classList.remove('icad-mtext-command-active')}return g}
function updateSelectPreview(p){
  if(!selectFirst)return;
  const dx=mouse.x-selectFirst.sx;
  selbox.style.display='block';
  selbox.classList.toggle('cross',dx<0);
  selbox.style.left=Math.min(selectFirst.sx,mouse.x)+'px';
  selbox.style.top=Math.min(selectFirst.sy,mouse.y)+'px';
  selbox.style.width=Math.abs(dx)+'px';
  selbox.style.height=Math.abs(mouse.y-selectFirst.sy)+'px';
  log(dx<0?'Crossing preview':'Window preview');
}
let cadDrawFramePending=false;
function requestCadDrawFrame(){
 if(cadDrawFramePending)return;
 cadDrawFramePending=true;
 const raf=window.requestAnimationFrame||((fn)=>setTimeout(fn,16));
 raf(()=>{cadDrawFramePending=false;draw()});
}
function finishSelectionBox(p,e={shiftKey:false}){
  if(!selectFirst)return;
  const dx=mouse.x-selectFirst.sx, dy=mouse.y-selectFirst.sy;
  if(Math.hypot(dx,dy)<3){selectFirst=null;selbox.style.display='none';draw();return;}
  const a=selectFirst.sw,b=p,r={minx:Math.min(a.x,b.x),miny:Math.min(a.y,b.y),maxx:Math.max(a.x,b.x),maxy:Math.max(a.y,b.y)},cross=dx<0;
  if(mode==='ZOOMW'){zoomToRect(r);selectFirst=null;selbox.style.display='none';setMode('SELECT');return;}
  if(!e.shiftKey)selected.clear();
  const arr=activeEditObjects();arr.forEach((o,i)=>{if(!o||!isObjectVisible(o))return;let bb=bbox(o);let ok=cross?!(bb.maxx<r.minx||bb.minx>r.maxx||bb.maxy<r.miny||bb.miny>r.maxy):(bb.minx>=r.minx&&bb.maxx<=r.maxx&&bb.miny>=r.miny&&bb.maxy<=r.maxy);if(ok)selected.add(i)});
  log(`${cross?'Crossing':'Window'} selected ${selected.size}`);
  selectFirst=null;selbox.style.display='none';draw();
}

wrap.addEventListener('mousemove',e=>{let p=cursor(e);if(pan){if(viewportEdit){if(currentViewport().locked){pan=null;log('VPLOCK: viewport locked; unlock to pan/zoom');return}view.x=pan.vx+(mouse.x-pan.x)/Math.max(.001,layoutView.s);view.y=pan.vy+(mouse.y-pan.y)/Math.max(.001,layoutView.s)}else{view.x=pan.vx+(mouse.x-pan.x);view.y=pan.vy+(mouse.y-pan.y)}requestCadDrawFrame();return}if(viewportGripDrag){updateViewportGripDrag();requestCadDrawFrame();return}if(layoutGripDrag){updateLayoutGripDrag(mouse.w);requestCadDrawFrame();return}if(modelGripDrag){modelGripHover=null;updateModelGripDrag(mouse.w);requestCadDrawFrame();return}const __gripHoverNow=(mode==='SELECT'&&!(currentSpace==='LAYOUT'&&!viewportEdit))?hitModelGrip(mouse.w):null;const __gripHoverChanged=(modelGripHover?.index!==__gripHoverNow?.index)||(modelGripHover?.grip?.kind!==__gripHoverNow?.grip?.kind)||(modelGripHover?.grip?.key!==__gripHoverNow?.grip?.key)||(modelGripHover?.grip?.index!==__gripHoverNow?.grip?.index)||(modelGripHover?.grip?.segment!==__gripHoverNow?.grip?.segment);if(__gripHoverChanged){modelGripHover=__gripHoverNow?{index:__gripHoverNow.index,grip:cloneObj(__gripHoverNow.grip)}:null;requestCadDrawFrame()}let h=(typeof v312PointInputPhase==='function'&&v312PointInputPhase())?-1:((currentSpace==='LAYOUT'&&!viewportEdit)?hitLayoutObject(mouse.w):hit(mouse.w));if(h!==hoverIndex){hoverIndex=h;requestCadDrawFrame()}if(selectFirst){updateSelectPreview(p);return}if((mode==='MOVE'||mode==='COPY'||mode==='STRETCH')&&opBase&&selected.size){let dx=p.x-opBase.x,dy=p.y-opBase.y;{const arr=activeEditObjects();ghost=[...selected].map(i=>{let o=cloneObj(arr[i]);moveObj(o,dx,dy);return o});requestCadDrawFrame();return}}if(false&&mode==='ARRAY'&&opBase&&selected.size){return}if(false&&mode==='ARRAYPOLAR'&&opBase&&selected.size){return}if(mode==='ALIGN'&&opBase&&selected.size){let dx=p.x-opBase.x,dy=p.y-opBase.y;const arr=activeEditObjects();ghost=[...selected].filter(i=>arr[i]).map(i=>{let o=cloneObj(arr[i]);moveObj(o,dx,dy);return o});requestCadDrawFrame();return}if(mode==='ROTATE'&&opBase&&selected.size){let ang=Math.atan2(p.y-opBase.y,p.x-opBase.x);const arr=activeEditObjects();ghost=[...selected].filter(i=>arr[i]).map(i=>rotateObj(cloneObj(arr[i]),opBase,ang));requestCadDrawFrame();return}if(mode==='MIRROR'&&mirrorP1&&selected.size){ghost=[...selected].map(i=>mirrorObj(cloneObj(objects[i]),mirrorP1,p));requestCadDrawFrame();return}if(mode==='SCALE'&&opBase&&selected.size){let f=Math.max(.05,dist(opBase,p)/(grid*3));const arr=activeEditObjects();ghost=[...selected].filter(i=>arr[i]).map(i=>scaleObj(cloneObj(arr[i]),opBase,f));requestCadDrawFrame();log('SCALE factor '+f.toFixed(2));return}if(mode==='OFFSET'&&offsetTarget!==null){ghost=offsetObj(objects[offsetTarget],p);requestCadDrawFrame();return}if(isDimensionMode(mode)&&dimPoints&&dimPoints.length){updateDimensionPreview(p);return}if(basePoint){let q=p;if(flags.ORTHO){if(typeof navOrthoPoint==='function')q=navOrthoPoint(basePoint,q);else if(Math.abs(q.x-basePoint.x)>Math.abs(q.y-basePoint.y))q.y=basePoint.y;else q.x=basePoint.x}if(mode==='MEASURE')temp={type:'line',a:basePoint,b:q,color:'#ffd660',lw:1};if(mode==='LINE')temp={type:'line',a:basePoint,b:q,color:state.color,lw:state.lw};if(mode==='XLINE')temp={type:'xline',a:basePoint,b:q,color:state.color,lw:state.lw};if(mode==='PLINE')temp={type:'pline',pts:[...(polyPoints||[basePoint]),q],color:state.color,lw:state.lw};if(mode==='SPLINE'||mode==='REVISION'||mode==='SKETCH')temp={type:mode.toLowerCase(),pts:[...(polyPoints||[basePoint]),q],color:state.color,lw:state.lw};if(mode==='RECT')temp={type:'rect',a:basePoint,b:q,color:state.color,lw:state.lw};if(mode==='MTEXT')temp={type:'rect',a:basePoint,b:q,color:'#dce6ef',lw:1};if(mode==='IMAGE'||mode==='WIPEOUT')temp={type:mode.toLowerCase(),a:basePoint,b:q,color:state.color,lw:state.lw};if(mode==='IMAGEATTACH')temp={type:'image',a:basePoint,b:q,src:bitmapPendingData,name:bitmapPendingName||'bitmap reference',opacity:bitmapDefaultOpacity,locked:true,color:state.color,lw:1,externalRef:true,fit:bitmapFitMode,naturalW:bitmapPendingNatural.w||0,naturalH:bitmapPendingNatural.h||0};if(mode==='CIRCLE')temp={type:'circle',c:basePoint,r:dist(basePoint,q),color:state.color,lw:state.lw};if(mode==='DONUT')temp={type:'donut',c:basePoint,r1:Math.max(2,dist(basePoint,q)*.45),r2:Math.max(4,dist(basePoint,q)),color:state.color,lw:state.lw};if(mode==='ELLIPSE')temp={type:'ellipse',c:basePoint,rx:q.x-basePoint.x,ry:q.y-basePoint.y,color:state.color,lw:state.lw};if(mode==='ELLIPSEARC')temp={type:'ellipsearc',c:basePoint,rx:q.x-basePoint.x,ry:q.y-basePoint.y,start:0,end:Math.PI*1.5,color:state.color,lw:state.lw};if(mode==='ARC'&&arcPoints&&arcPoints.length===1)temp={type:'line',a:arcPoints[0],b:q,color:state.color,lw:state.lw};if(mode==='ARC'&&arcPoints&&arcPoints.length===2)temp={type:'arc',a:arcPoints[0],m:arcPoints[1],b:q,color:state.color,lw:state.lw};if(mode==='POLYGON')temp=polygonPreviewObject(q);requestCadDrawFrame()}});
wrap.addEventListener('mouseleave',()=>{cx.style.display=cy.style.display=pick.style.display=snapmark.style.display=snaplabel.style.display='none';if(trackx)trackx.style.display='none';if(tracky)tracky.style.display='none'});
wrap.addEventListener('mousedown',e=>{cursor(e);if(e.button===0&&draftingTransient.temporaryTrackingArmed){acceptTemporaryTrackingPoint(mouse.w);e.preventDefault();e.stopImmediatePropagation();return}const consumeTT=e.button===0&&!!draftingTransient.temporaryTrackingPoint&&temporaryTrackingCanArm();if(consumeTT)setTimeout(()=>clearTemporaryTrackingPoint('point-accepted'),0);if(!['SELECT','PAN','ZOOMW','MEASURE','ZOOMCENTER','UCSORIGIN','UCSOBJECT'].includes(mode)){historyPrepare(mode);setTimeout(historyCommit,0)}if(e.button===1){e.preventDefault();e.stopPropagation();let now=Date.now();if(now-lastMiddleClick<420){pan=null;zoomExtents();lastMiddleClick=0;return}lastMiddleClick=now;navPushView?.('PAN');pan={x:mouse.x,y:mouse.y,vx:view.x,vy:view.y};log('PAN: middle button drag / double click = Zoom Extents');return}if(e.buttons===4||e.altKey||mode==='PAN'){e.preventDefault();navPushView?.('PAN');pan={x:mouse.x,y:mouse.y,vx:view.x,vy:view.y};return}let p=mouse.w;if(currentSpace==='LAYOUT'&&!viewportEdit&&mode==='SELECT'){
  if(viewportGripDrag&&viewportGripHot){e.preventDefault();commitViewportGripEdit();return}
  const vg=hitViewportGrip(mouse.x,mouse.y);if(vg){e.preventDefault();historyPrepare('Viewport Grip Edit');startViewportGripDrag(vg);return}
  const lg=hitLayoutGrip(p);if(lg){startLayoutGripDrag(lg,p);return}
}if(mode==='SELECT'&&!(currentSpace==='LAYOUT'&&!viewportEdit)){const mg=hitModelGrip(p);if(mg){startModelGripDrag(mg,p);return}if(typeof v313ClearHot==='function'&&v313State?.hotGrips?.length){v313ClearHot();draw()}}if(currentSpace==='LAYOUT'&&!viewportEdit&&handleLayoutMouseDown(e,p))return;if(typeof navAcceptPoint==='function'&&navAcceptPoint(p)){return}if(mode==='SELECT'||mode==='ZOOMW'){if(selectFirst){finishSelectionBox(p,e);return}let i=(mode==='SELECT'&&!(currentSpace==='LAYOUT'&&!viewportEdit))?cyclePick(p):-1;if(i>-1){rememberSelection();if(!e.shiftKey)selected.clear();addSelectionWithGroup(i);draw();if(typeof u1RefreshTop==='function')u1RefreshTop(true);log(`Pick selected ${selected.size}${selectionCycle.indices.length>1?' / cycle '+(selectionCycle.cursor+1)+' of '+selectionCycle.indices.length:''}`);return}selectFirst={sx:mouse.x,sy:mouse.y,sw:p};log((mode==='ZOOMW'?'ZOOM WINDOW':'SELECT')+': specify opposite corner / Esc cancel');return}if(mode==='MEASURE'){measureAtPoint(p);return}
if(mode==='AREA'){areaAtPoint(p);return}
if(isDimensionMode(mode)){dimensionAtPoint(p);return}
if(mode==='IMAGEATTACH'){placeBitmapAtPoint(p);return}
if(mode==='POLYGON'){const s=polygonCommandState;if(s.stage==='CENTER'){s.center=cloneObj(p);basePoint=cloneObj(p);s.stage='MODE';temp=null;draw();log('POLYGON: choose Inscribed [I] or Circumscribed [C]');v31UpdateDyn?.();return}if(s.stage==='RADIUS'){const candidate=polygonPreviewObject(p);if(!candidate){temp=null;draw();log('POLYGON: radius must be greater than 0');return}historyPrepare('POLYGON');temp=candidate;objects.push(applyDefaults(temp));lastCreatedIndex=objects.length-1;s.orientation=temp.orientation;s.radius=temp.radius;temp=null;historyCommit();draw();v31EndCommand(`POLYGON ${s.sideCount} ${s.mode} complete`);return}log(s.stage==='SIDES'?'POLYGON: enter number of sides (3 or greater)':'POLYGON: choose Inscribed [I] or Circumscribed [C]');return}if(mode==='LINE'||mode==='XLINE'||mode==='RECT'||mode==='CIRCLE'||mode==='DONUT'||mode==='ELLIPSE'||mode==='ELLIPSEARC'||mode==='IMAGE'||mode==='WIPEOUT'){if(!basePoint){basePoint=p;log(mode+': specify next point')}else{if(temp)objects.push(applyDefaults(temp));lastCreatedIndex=objects.length-1;if(mode==='LINE')basePoint=temp.b;else basePoint=null;temp=null;draw();log(mode+(mode==='LINE'?': specify next point / Enter end':' done'))}return}if(mode==='ARC'){if(!arcPoints){arcPoints=[p];basePoint=p;temp=null;log('ARC: specify second point')}else if(arcPoints.length===1){arcPoints.push(p);basePoint=p;temp=null;log('ARC: specify end point')}else{objects.push({type:'arc',a:arcPoints[0],m:arcPoints[1],b:p,color:state.color,lw:state.lw});lastCreatedIndex=objects.length-1;arcPoints=null;basePoint=null;temp=null;draw();log('ARC done')}return}if(mode==='PLINE'||mode==='SPLINE'||mode==='REVISION'||mode==='SKETCH'){if(!polyPoints){polyPoints=[p];basePoint=p;temp=null;log(mode+': specify next point')}else{polyPoints.push(p);basePoint=p;temp={type:mode.toLowerCase(),pts:polyPoints.slice(),color:state.color,lw:state.lw};draw();log(mode+': specify next point / Enter end')}return}if(mode==='HATCH'||mode==='GRADIENT'){let i=hit(p);if(i>-1){selected.clear();selected.add(i);if(mode==='HATCH'&&window.__iCAD_P1__?.applyHatch){const n=window.__iCAD_P1__.applyHatch();if(n>0){lastCreatedIndex=objects.length-1;log('HATCH created')}else log('HATCH: selected object must form a valid closed boundary')}else if(mode==='GRADIENT'&&window.__iCAD_P1__?.applyGradient){const n=window.__iCAD_P1__.applyGradient();if(n>0){lastCreatedIndex=objects.length-1;log('GRADIENT created')}else log('GRADIENT: selected object must form a valid closed boundary')}else log(mode+': drafting fill authority unavailable')}else log(mode+': select closed object');return}if(mode==='POINT'){objects.push({type:'point',p,color:state.color,lw:state.lw});selected.clear();selected.add(objects.length-1);draw();log('POINT placed');return}if(mode==='MTEXT'){if(!basePoint){basePoint=cloneObj(p);temp=null;log('MTEXT: specify opposite corner [Height/Justify/Line spacing/Rotation/Style/Width]');return}const a=cloneObj(basePoint),b=cloneObj(p),r=icadMTextWorldRect(a,b);basePoint=null;temp=null;if(Math.abs(a.x-b.x)<=geometryTolerance||Math.abs(a.y-b.y)<=geometryTolerance){log('MTEXT: text window must have non-zero width and height');return}const lr=layerRecord(layers.current);if(lr?.locked||lr?.frozen){log(`MTEXT: current layer ${layers.current} is ${lr.locked?'locked':'frozen'}`);return}const w=Math.max(20,r.maxx-r.minx),h=Math.max((state.textSize||22)*2,r.maxy-r.miny),rect={minx:r.minx,miny:r.miny,maxx:r.minx+w,maxy:r.miny+h};icadOpenMTextEditor(rect,{text:'',font:state.textFont||'Arial',size:state.textSize||22,align:state.textAlign||'left',lineSpacing:1.25,color:state.color,byLayer:true},fmt=>{historyPrepare('MTEXT');const o=applyDefaults({type:'mtext',p:{x:rect.minx,y:rect.miny+(fmt.size||22)},text:fmt.text,size:fmt.size,font:fmt.font,align:fmt.align,lineSpacing:fmt.lineSpacing,mtextWidth:w,bold:fmt.bold,italic:fmt.italic,underline:fmt.underline,color:fmt.color,lw:state.lw||1,linetype:state.linetype,layer:layers.current});objects.push(o);if(typeof v300EnsureStableIds==='function')v300EnsureStableIds(objects);selected.clear();selected.add(objects.length-1);historyCommit();draw();log('MTEXT placed')},()=>{log('MTEXT cancelled')});return}if(mode==='TABLE'){if(!basePoint){basePoint=p;log('TABLE: specify opposite corner')}else{const a=basePoint;basePoint=null;icadTableCreate(a,p,{paperSpace:false})}return}if(mode==='BLOCK'){let i=selected.size?[...selected][0]:hit(p);if(i>-1&&!selected.size)selected.add(i);if(selected.size){const def=createBlockDefinitionFromSelection(blockDefinitions.current||'BLOCK_1');if(def){insertBlockReference(def.name,p,1)}draw()}else log('BLOCK: select source object or use BMAKE name');return}if(mode==='INSERT'){insertBlockReference(pendingBlockInsertName||blockDefinitions.current,p,1);return}if(mode==='BOUNDARY'){let i=hit(p);if(i>-1&&window.__iCAD_P1__?.makeBoundary){selected.clear();selected.add(i);const n=window.__iCAD_P1__.makeBoundary('SELECTED');if(n<=0)log('BOUNDARY: selected object must form a valid closed boundary')}else log('BOUNDARY: select closed object');return}if(mode==='REGION'){let i=hit(p);if(i>-1){let o=cloneObj(objects[i]);let b=bbox(o);let pts=o.pts||[ {x:b.minx,y:b.miny},{x:b.maxx,y:b.miny},{x:b.maxx,y:b.maxy},{x:b.minx,y:b.maxy},{x:b.minx,y:b.miny} ];objects.push({type:'region',pts,color:state.color,lw:state.lw,fill:'rgba(255,255,255,.12)'});selected.clear();selected.add(objects.length-1);draw();log('REGION created')}else log('REGION: select closed area');return}if(mode==='MATCHPROP'){let i=hit(p);if(i<0){log('MATCHPROP: select source or target');return}if(matchSource===null){matchSource=i;selected.clear();selected.add(i);draw();log('MATCHPROP: select target object')}else{copyProps(objects[matchSource],objects[i]);selected.clear();selected.add(i);matchSource=null;draw();log('MATCHPROP done')}return}if(false&&(mode==='ARRAY'||mode==='ARRAYPOLAR')){if(!selected.size){let i=hit(p);if(i>-1){selected.add(i);draw();log((mode==='ARRAYPOLAR'?'ARRAYPOLAR':'ARRAY')+': specify spacing point / center')}else log('ARRAY: select object first');return}if(!opBase){opBase=p;ghost=null;log((mode==='ARRAYPOLAR'?'ARRAYPOLAR':'ARRAY')+': specify spacing point / center');return}let arr=(mode==='ARRAYPOLAR')?polarArrayPreview(opBase,p):arrayPreview(opBase,p);objects.push(...arr);selected.clear();for(let k=objects.length-arr.length;k<objects.length;k++)selected.add(k);opBase=null;ghost=null;draw();log(mode==='ARRAYPOLAR'?'Polar Array done':'Array done 3 x 3');return}if(mode==='ALIGN'){if(!selected.size){let i=hit(p);if(i>-1){selected.add(i);draw();log('ALIGN: specify source point')}else log('ALIGN: select object first');return}if(!opBase){opBase=p;ghost=null;log('ALIGN: specify destination point');return}let dx=p.x-opBase.x,dy=p.y-opBase.y;selected.forEach(i=>moveObj(objects[i],dx,dy));opBase=null;ghost=null;draw();log('ALIGN done');return}if(mode==='TEXT'){let t=prompt('Text','TEXT');if(t){objects.push({type:'text',p,text:t,size:state.textSize||22,font:state.textFont||'Arial',align:state.textAlign||'left',color:state.color,lw:state.lw||1,linetype:state.linetype});draw()}return}if(mode==='ERASE'){eraseSelectHit(hit(p));return}if(mode==='MOVE'||mode==='COPY'||mode==='STRETCH'){if(!selected.size){let i=hit(p);if(i>-1){selected.add(i);draw();log(mode+': specify base point')}else log(mode+': select object first');return}if(!opBase){opBase=p;ghost=null;log(mode+': specify second point');return}let dx=p.x-opBase.x,dy=p.y-opBase.y;if(mode==='MOVE'||mode==='STRETCH'){selected.forEach(i=>moveObj(objects[i],dx,dy));log(mode+' done')}else{let added=[];selected.forEach(i=>{let o=cloneObj(objects[i]);moveObj(o,dx,dy);objects.push(o);added.push(objects.length-1)});selected.clear();added.forEach(i=>selected.add(i));log('COPY done')}opBase=null;ghost=null;draw();return}if(mode==='ROTATE'){if(!selected.size){let i=hit(p);if(i>-1){selected.add(i);draw();log('ROTATE: specify base point')}else log('ROTATE: select object first');return}if(!opBase){opBase=p;ghost=null;log('ROTATE: specify rotation angle point');return}let ang=Math.atan2(p.y-opBase.y,p.x-opBase.x);selected.forEach(i=>{objects[i]=rotateObj(objects[i],opBase,ang)});opBase=null;ghost=null;draw();log('ROTATE done');return}if(mode==='SCALE'){if(!selected.size){let i=hit(p);if(i>-1){selected.add(i);draw();log('SCALE: specify base point')}else log('SCALE: select object first');return}if(!opBase){opBase=p;ghost=null;log('SCALE: specify scale point')}else{let f=Math.max(.05,dist(opBase,p)/(grid*3));selected.forEach(i=>{objects[i]=scaleObj(objects[i],opBase,f)});opBase=null;ghost=null;draw();log('SCALE done '+f.toFixed(2))}return}if(mode==='MIRROR'){if(!selected.size){let i=hit(p);if(i>-1){selected.add(i);draw();log('MIRROR: specify first point of mirror line')}else log('MIRROR: select object first');return}if(!mirrorP1){mirrorP1=p;ghost=null;log('MIRROR: specify second point of mirror line');return}selected.forEach(i=>{objects[i]=mirrorObj(objects[i],mirrorP1,p)});mirrorP1=null;ghost=null;draw();log('MIRROR done');return}if(mode==='TRIM'){trimAtPoint(p);draw();return}if(mode==='EXTEND'){extendAtPoint(p);draw();return}if(mode==='FILLET'){filletAtPoint(p);draw();return}if(mode==='CHAMFER'){chamferAtPoint(p);draw();return}if(mode==='LENGTHEN'){lengthenAtPoint(p);draw();return}if(mode==='BREAK'||mode==='BREAKPOINT'){breakAtPoint(p);draw();return}if(mode==='DRAWORDER'){let i=activeHit(p);if(i>-1){selected.clear();selected.add(i);bringFront();}else log('DRAWORDER: select object');draw();return}if(mode==='JOIN'){joinSelectionOrHit(p);draw();return}if(mode==='EXPLODE'){explodeSelectionOrHit(p);draw();return}if(mode==='BLEND'){blendAtPoint(p);draw();return}if(mode==='DIVIDE'){divideAtPoint(p);draw();return}if(mode==='OFFSET'){offsetAtPoint(p);return}log(mode+' 尚未點亮')});
window.addEventListener('mouseup',e=>{if(e.button===1){e.preventDefault();e.stopPropagation();}if(layoutGripDrag){layoutGripDrag=null;draw();log('GRIP: Layout object grip edit done')}if(viewportGripDrag&&!viewportGripHot){viewportGripDrag=null;draw();log('VPGRIP: viewport frame edit done')}if(modelGripDrag){modelGripDrag=null;draw();log('MGRIP: Model object grip edit done')}pan=null});
wrap.addEventListener('auxclick',e=>{if(e.button===1){e.preventDefault();e.stopPropagation();}});
wrap.addEventListener('contextmenu',e=>{if(e.button===1||e.buttons===4)e.preventDefault();});
wrap.addEventListener('dblclick',e=>{
  cursor(e);
  if(currentSpace==='LAYOUT'&&!viewportEdit){const lp=layoutWrd(mouse.x,mouse.y),li=hitLayoutObject(lp),lo=currentLayoutObjects()[li];if(li>=0&&lo?.type==='mtext'){selected.clear();selected.add(li);draw();editSelectedText();return}const vi=viewportAtPoint(lp);if(vi>=0)enterViewportEdit(vi);return}
  const p=mouse.w,i=hit(p),o=objects[i];if(i>=0&&o?.type==='mtext'){selected.clear();selected.add(i);draw();editSelectedText();return}
  if(currentSpace==='LAYOUT'&&viewportEdit){const lp=layoutWrd(mouse.x,mouse.y),vp=currentViewport();if(!pointInViewport(lp,vp))exitViewportEdit()}
});
wrap.addEventListener('wheel',e=>{e.preventDefault();cursor(e);let k=e.deltaY<0?1.12:.89;if(viewportEdit){const vp=currentViewport();if(vp.locked){log('VPLOCK: viewport locked; unlock to zoom');return}navPushView?.('WHEEL',true);const before=viewportModelWrd(mouse.x,mouse.y,vp),lp=layoutWrd(mouse.x,mouse.y);view.s=Math.max(.001,Math.min(200,view.s*k));view.x=lp.x-vp.x-before.x*view.s;view.y=lp.y-vp.y-before.y*view.s;requestCadDrawFrame('wheel');return}navPushView?.('WHEEL',true);let before=wrd(mouse.x,mouse.y);view.s=Math.max(.05,Math.min(60,view.s*k));view.x=mouse.x-before.x*view.s;view.y=mouse.y-before.y*view.s;requestCadDrawFrame('wheel')},{passive:false});
function cloneObj(o){return JSON.parse(JSON.stringify(o))}
function v05MapCurveArrays(o,fn){for(const k of ['controlPoints','fitPoints'])if(Array.isArray(o?.[k]))o[k]=o[k].map(fn)}
function moveObj(o,dx,dy){if(isObjectLocked(o))return;if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)){window.__iCAD_ANNOTATION_V01__.transform(o,'MOVE',{dx,dy});return;}if(o?.type==='array'&&window.__iCAD_ARRAY_V01__){icadArrayTransform(o,'MOVE',dx,dy);return;}if(o?.type==='dimension'&&window.__iCAD_DIMENSION_V01__?.transformObject){window.__iCAD_DIMENSION_V01__.transformObject(o,'MOVE',{dx,dy});return;}['a','b','c','m','p','v'].forEach(k=>{if(o[k]){o[k].x+=dx;o[k].y+=dy}});if(o.pts)o.pts.forEach(p=>{p.x+=dx;p.y+=dy});v05MapCurveArrays(o,p=>({x:p.x+dx,y:p.y+dy}))}
function rotatePoint(p,c,a){let x=p.x-c.x,y=p.y-c.y,ca=Math.cos(a),sa=Math.sin(a);return{x:c.x+x*ca-y*sa,y:c.y+x*sa+y*ca}}
function rectToPline(o){return{type:'pline',pts:[o.a,{x:o.b.x,y:o.a.y},o.b,{x:o.a.x,y:o.b.y},o.a],color:o.color,lw:o.lw}}
function rotateObj(o,c,a){if(isObjectLocked(o))return o;if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o))return window.__iCAD_ANNOTATION_V01__.transform(o,'ROTATE',{center:c,angle:a});if(o?.type==='array'&&window.__iCAD_ARRAY_V01__)return icadArrayTransform(o,'ROTATE',c,a);if(o?.type==='dimension'&&window.__iCAD_DIMENSION_V01__?.transformObject)return window.__iCAD_DIMENSION_V01__.transformObject(o,'ROTATE',{center:c,angle:a});if(o?.type==='block'){o.p=rotatePoint(o.p,c,a);o.rotation=(Number(o.rotation)||0)+a;return o}if(o.type==='rect')o=rectToPline(o);['a','b','c','m','p','v'].forEach(k=>{if(o[k])o[k]=rotatePoint(o[k],c,a)});if(o.pts)o.pts=o.pts.map(pt=>rotatePoint(pt,c,a));v05MapCurveArrays(o,p=>rotatePoint(p,c,a));if(o.type==='ellipse'||o.type==='ellipsearc')o.rotation=(Number(o.rotation)||0)+a;return o}
function mirrorPoint(p,a,b){let dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy;if(!l2)return{x:p.x,y:p.y};let t=((p.x-a.x)*dx+(p.y-a.y)*dy)/l2;let q={x:a.x+t*dx,y:a.y+t*dy};return{x:2*q.x-p.x,y:2*q.y-p.y}}
function mirrorObj(o,a,b){if(isObjectLocked(o))return o;if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o))return window.__iCAD_ANNOTATION_V01__.transform(o,'MIRROR',{a,b});if(o?.type==='dimension'&&window.__iCAD_DIMENSION_V01__?.transformObject)return window.__iCAD_DIMENSION_V01__.transformObject(o,'MIRROR',{a,b,center:o.p||o.a||{x:0,y:0}});if(o?.type==='block'){const phi=Math.atan2(b.y-a.y,b.x-a.x),old=Number(o.rotation)||0;o.p=mirrorPoint(o.p,a,b);o.rotation=2*phi-old;o.scaleY=-(Number.isFinite(Number(o.scaleY))?Number(o.scaleY):(Number(o.scale)||1));return o}if(o.type==='rect')o=rectToPline(o);let oldC=o.c?cloneObj(o.c):null,oldRot=Number(o.rotation)||0,oldStart=o.start,oldEnd=o.end;['a','b','c','m','p','v'].forEach(k=>{if(o[k])o[k]=mirrorPoint(o[k],a,b)});if(o.pts)o.pts=o.pts.map(pt=>mirrorPoint(pt,a,b));v05MapCurveArrays(o,p=>mirrorPoint(p,a,b));if((o.type==='ellipse'||o.type==='ellipsearc')&&oldC){const major=mirrorPoint({x:oldC.x+Math.cos(oldRot)*Math.abs(o.rx||1),y:oldC.y+Math.sin(oldRot)*Math.abs(o.rx||1)},a,b);o.rotation=Math.atan2(major.y-o.c.y,major.x-o.c.x);if(o.type==='ellipsearc'&&Number.isFinite(oldStart)&&Number.isFinite(oldEnd)){const G=window.__iCAD_CURVE_GEOMETRY_V05__,sp=mirrorPoint(G.ellipsePoint({c:oldC,rx:o.rx,ry:o.ry,rotation:oldRot},oldStart),a,b),ep=mirrorPoint(G.ellipsePoint({c:oldC,rx:o.rx,ry:o.ry,rotation:oldRot},oldEnd),a,b);o.start=G.ellipseParam(o,sp);o.end=G.ellipseParam(o,ep);o.ccw=!(o.ccw!==false)}}return o}


function scalePoint(p,c,f){return{x:c.x+(p.x-c.x)*f,y:c.y+(p.y-c.y)*f}}
function scaleObj(o,c,f){if(isObjectLocked(o))return o;if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o))return window.__iCAD_ANNOTATION_V01__.transform(o,'SCALE',{center:c,factor:f});if(o?.type==='array'&&window.__iCAD_ARRAY_V01__)return icadArrayTransform(o,'SCALE',c,f);if(o?.type==='dimension'&&window.__iCAD_DIMENSION_V01__?.transformObject)return window.__iCAD_DIMENSION_V01__.transformObject(o,'SCALE',{center:c,factor:f});if(o?.type==='block'){const sx=Number(o.scale)||1,sy=Number.isFinite(Number(o.scaleY))?Number(o.scaleY):sx;o.p=scalePoint(o.p,c,f);o.scale=sx*f;o.scaleY=sy*f;o.w=Math.abs((Number(o.w)||0)*f);o.h=Math.abs((Number(o.h)||0)*f);return o}if(o.type==='rect')o=rectToPline(o);['a','b','m','p','v'].forEach(k=>{if(o[k])o[k]=scalePoint(o[k],c,f)});if(o.c){o.c=scalePoint(o.c,c,f); if(o.r)o.r=Math.max(.000001,Math.abs(o.r*f)); if(o.rx)o.rx*=Math.abs(f); if(o.ry)o.ry*=Math.abs(f)}if(o.pts)o.pts=o.pts.map(pt=>scalePoint(pt,c,f));v05MapCurveArrays(o,p=>scalePoint(p,c,f));return o}
function objPath(o){if(o.type==='line')return [cloneObj(o.a),cloneObj(o.b)];if(o.type==='pline')return o.pts.map(cloneObj);return []}
function reversePath(path){return path.slice().reverse()}
function joinSelectionOrHit(p){const i=hit(p);if(i>=0&&!isObjectLocked(objects[i]))selected.add(i);cmd('JOIN');return true}
function explodeSelectionOrHit(p){if(!selected.size){let i=hit(p);if(i>-1)selected.add(i)}let arr=[...selected].sort((a,b)=>b-a), made=[];for(const i of arr){let o=objects[i];if(!o)continue;if(o.type==='array'&&window.__iCAD_ARRAY_V01__){const parts=icadArrayMaterialize(o);objects.splice(i,1);for(const part of parts){objects.push(applyDefaults(part));made.push(objects.length-1)}continue}let parts=[];if(o.type==='pline'||o.type==='polygon'){for(let j=1;j<o.pts.length;j++)parts.push({type:'line',a:o.pts[j-1],b:o.pts[j],color:o.color,lw:o.lw})}else if(o.type==='rect'){let pts=[o.a,{x:o.b.x,y:o.a.y},o.b,{x:o.a.x,y:o.b.y},o.a];for(let j=1;j<pts.length;j++)parts.push({type:'line',a:pts[j-1],b:pts[j],color:o.color,lw:o.lw})}else if(o.type==='table'){parts=icadTableGridLines(o)}else if(o.type==='arc'){parts.push({type:'line',a:o.a,b:o.m,color:o.color,lw:o.lw},{type:'line',a:o.m,b:o.b,color:o.color,lw:o.lw})}else if(o.type==='block'){parts=blockWorldObjects(o)}if(parts.length){objects.splice(i,1);for(const part of parts){objects.push(applyDefaults(part));made.push(objects.length-1)}}}selected.clear();made.forEach(i=>selected.add(i));log(made.length?'EXPLODE done':'EXPLODE: unsupported')}


function circleSegments(o,n=64){let seg=[];for(let i=0;i<n;i++){let a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n;seg.push({a:{x:o.c.x+Math.cos(a)*o.r,y:o.c.y+Math.sin(a)*o.r},b:{x:o.c.x+Math.cos(b)*o.r,y:o.c.y+Math.sin(b)*o.r},kind:'circle'})}return seg}
function arcSegments(o,n=24){let ad=arcData(o);if(!ad)return [{a:o.a,b:o.m,kind:'arc'},{a:o.m,b:o.b,kind:'arc'}];let start=ad.aa,end=ad.ba;if(ad.ccw&&end<start)end+=Math.PI*2;if(!ad.ccw&&end>start)end-=Math.PI*2;let seg=[];for(let i=1;i<=n;i++){let a=start+(end-start)*(i-1)/n,b=start+(end-start)*i/n;seg.push({a:{x:ad.c.x+Math.cos(a)*ad.r,y:ad.c.y+Math.sin(a)*ad.r},b:{x:ad.c.x+Math.cos(b)*ad.r,y:ad.c.y+Math.sin(b)*ad.r},kind:'arc'})}return seg}
function objSegments(o){
  if(!o)return [];
  if(o.type==='line')return [{a:o.a,b:o.b,kind:'line'}];
  if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){let seg=[];for(let i=1;i<o.pts.length;i++)seg.push({a:o.pts[i-1],b:o.pts[i],kind:'pline',idx:i-1});if((o.closed||o.type==='polygon')&&o.pts.length>2&&dist(o.pts.at(-1),o.pts[0])>1e-9)seg.push({a:o.pts.at(-1),b:o.pts[0],kind:'pline',idx:o.pts.length-1});return seg}
  if(o.type==='rect'){let pts=[o.a,{x:o.b.x,y:o.a.y},o.b,{x:o.a.x,y:o.b.y},o.a];let seg=[];for(let i=1;i<pts.length;i++)seg.push({a:pts[i-1],b:pts[i],kind:'rect'});return seg}
  if(o.type==='circle')return circleSegments(o);
  if(o.type==='arc')return arcSegments(o);
  return [];
}
function entityStyleFrom(o){
  const keys=['color','lw','linetype','layer','fill','fillOpacity','group','locked','opacity'];
  const st={};for(const k of keys)if(o&&o[k]!==undefined)st[k]=cloneObj(o[k]);return st;
}
function styledEntity(o,geom){return Object.assign(geom,entityStyleFrom(o))}
function lineInt(a,b,c,d,finiteA=true,finiteB=true){
  let r={x:b.x-a.x,y:b.y-a.y}, s={x:d.x-c.x,y:d.y-c.y};
  let den=r.x*s.y-r.y*s.x; if(Math.abs(den)<1e-9)return null;
  let qp={x:c.x-a.x,y:c.y-a.y};
  let t=(qp.x*s.y-qp.y*s.x)/den, u=(qp.x*r.y-qp.y*r.x)/den;
  if(finiteA&&(t<-1e-6||t>1+1e-6))return null;
  if(finiteB&&(u<-1e-6||u>1+1e-6))return null;
  return {x:a.x+t*r.x,y:a.y+t*r.y,t,u};
}
function lineCircleIntersections(a,b,c,r,finiteA=true){
  const dx=b.x-a.x,dy=b.y-a.y,fx=a.x-c.x,fy=a.y-c.y;
  const A=dx*dx+dy*dy,B=2*(fx*dx+fy*dy),C=fx*fx+fy*fy-r*r;
  const disc=B*B-4*A*C;if(disc<-1e-9||!A)return [];
  const root=Math.sqrt(Math.max(0,disc)), vals=[(-B-root)/(2*A),(-B+root)/(2*A)];
  return vals.filter((t,i)=>!i||Math.abs(t-vals[0])>1e-7).filter(t=>!finiteA||(t>=-1e-6&&t<=1+1e-6)).map(t=>({x:a.x+dx*t,y:a.y+dy*t,t}));
}
function circleCircleIntersections(c1,r1,c2,r2){
  const dx=c2.x-c1.x,dy=c2.y-c1.y,d=Math.hypot(dx,dy);
  if(d<1e-9||d>r1+r2+1e-6||d<Math.abs(r1-r2)-1e-6)return [];
  const a=(r1*r1-r2*r2+d*d)/(2*d), h2=r1*r1-a*a;
  if(h2<-1e-6)return [];
  const h=Math.sqrt(Math.max(0,h2)), xm=c1.x+a*dx/d, ym=c1.y+a*dy/d, rx=-dy*h/d, ry=dx*h/d;
  const p1={x:xm+rx,y:ym+ry}, p2={x:xm-rx,y:ym-ry};
  return dist(p1,p2)<1e-7?[p1]:[p1,p2];
}
function normAng(a){while(a<0)a+=Math.PI*2;while(a>=Math.PI*2)a-=Math.PI*2;return a}
function angleOnArc(pt,ad){
  let a=normAng(Math.atan2(pt.y-ad.c.y,pt.x-ad.c.x)), s=normAng(ad.aa), e=normAng(ad.ba);
  if(ad.ccw){if(e<s)e+=Math.PI*2;if(a<s)a+=Math.PI*2;return a>=s-1e-6&&a<=e+1e-6}
  if(s<e)s+=Math.PI*2;if(a> s)a-=Math.PI*2;return a<=s+1e-6&&a>=e-1e-6;
}
function boundaryIndexes(targetIndex,allFlag,boundaryIndex){if(allFlag||boundaryIndex==='ALL')return objects.map((o,i)=>i).filter(i=>i!==targetIndex&&isObjectVisible(objects[i]));return boundaryIndex===null?[]:[boundaryIndex].filter(i=>i!==targetIndex&&isObjectVisible(objects[i]))}
function pickedSegment(o,p){let segs=objSegments(o), best=null;for(const s of segs){let d=pointSegDist(p,s.a,s.b);if(!best||d<best.d)best={...s,d}}return best}
function boundaryHits(seg,bo,bi,allowTargetExtend=false){
  const G=window.__iCAD_CURVE_GEOMETRY_V05__;if(G?.intersectionsDetailed){return G.intersectionsDetailed({type:'line',a:seg.a,b:seg.b},bo,{extendA:!!allowTargetExtend,extendB:false,tolerance:Math.max(geometryTolerance,1e-7)}).map(q=>({pt:cloneObj(q.point),t:q.tA,boundary:bi,classification:q.classification,method:q.method}))}
  if(bo.type==='circle')return lineCircleIntersections(seg.a,seg.b,bo.c,bo.r,!allowTargetExtend).map(q=>({pt:{x:q.x,y:q.y},t:q.t,boundary:bi}));
  if(bo.type==='arc'){let ad=arcData(bo);if(ad)return lineCircleIntersections(seg.a,seg.b,ad.c,ad.r,!allowTargetExtend).filter(q=>angleOnArc(q,ad)).map(q=>({pt:{x:q.x,y:q.y},t:q.t,boundary:bi}))}
  let found=[];for(const bs of objSegments(bo)){let q=lineInt(seg.a,seg.b,bs.a,bs.b,!allowTargetExtend,true);if(q)found.push({pt:{x:q.x,y:q.y},t:q.t,boundary:bi})}return found;
}
function segmentIntersectionsWithBoundaries(seg,boundaries,allowTargetExtend=false,endpointHint=null){
  let found=[];
  for(const bi of boundaries){for(const q of boundaryHits(seg,objects[bi],bi,allowTargetExtend)){if(endpointHint==='a'&&q.t>-1e-6)continue;if(endpointHint==='b'&&q.t<1+1e-6)continue;found.push(q)}}
  return found;
}
function paramOnSegment(a,b,p){let dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy||1;return ((p.x-a.x)*dx+(p.y-a.y)*dy)/l2}
function uniqueHits(hits){
  return hits.sort((a,b)=>a.t-b.t).filter((h,i,arr)=>!i||Math.abs(h.t-arr[i-1].t)>1e-6||dist(h.pt,arr[i-1].pt)>1e-4);
}
function nearestIntersectionWithBoundary(target,targetIndex,boundaries,p,allowTargetExtend=false){
  let seg=pickedSegment(target,p); if(!seg)return null;
  let hint=null;if(allowTargetExtend){hint=dist(p,seg.a)<dist(p,seg.b)?'a':'b'}
  let hits=segmentIntersectionsWithBoundaries(seg,boundaries,allowTargetExtend,hint);
  if(!hits.length&&allowTargetExtend)hits=segmentIntersectionsWithBoundaries(seg,boundaries,true,null);
  if(!hits.length)return null;
  let near=hint==='a'?seg.a:hint==='b'?seg.b:p;
  hits.sort((u,v)=>dist(u.pt,near)-dist(v.pt,near));
  return {pt:hits[0].pt,seg,t:hits[0].t};
}
function trimLineAtPoint(i,boundaries,p){
  const o=objects[i], seg={a:o.a,b:o.b};
  let hits=uniqueHits(segmentIntersectionsWithBoundaries(seg,boundaries,false,null)).filter(h=>h.t>=-1e-6&&h.t<=1+1e-6);
  if(!hits.length)return false;
  const pickT=Math.max(0,Math.min(1,paramOnSegment(o.a,o.b,p)));
  if(hits.length>=2){
    let left=null,right=null;
    for(const h of hits){if(h.t<pickT)left=h;else if(h.t>pickT&&!right)right=h}
    if(left&&right){
      const parts=[];
      if(dist(o.a,left.pt)>1e-6)parts.push(styledEntity(o,{type:'line',a:cloneObj(o.a),b:cloneObj(left.pt)}));
      if(dist(right.pt,o.b)>1e-6)parts.push(styledEntity(o,{type:'line',a:cloneObj(right.pt),b:cloneObj(o.b)}));
      if(parts.length){objects.splice(i,1,...parts);selected.clear();for(let k=0;k<parts.length;k++)selected.add(i+k);log('TRIM split line between intersections');return true}
    }
    if(!left&&right){o.a=cloneObj(right.pt);selected.clear();selected.add(i);log('TRIM line start');return true}
    if(left&&!right){o.b=cloneObj(left.pt);selected.clear();selected.add(i);log('TRIM line end');return true}
  }
  const h=hits.sort((a,b)=>dist(a.pt,p)-dist(b.pt,p))[0];
  if(dist(p,o.a)<dist(p,o.b))o.a=cloneObj(h.pt);else o.b=cloneObj(h.pt);
  selected.clear();selected.add(i);log('TRIM done');return true;
}
function trimPolylineAtPoint(i,boundaries,p){
  const o=objects[i];
  if(!o.pts||o.pts.length<2)return false;
  let bestSeg=0,bd=1e99;
  for(let k=1;k<o.pts.length;k++){let d=pointSegDist(p,o.pts[k-1],o.pts[k]);if(d<bd){bd=d;bestSeg=k-1}}
  const a=o.pts[bestSeg], b=o.pts[bestSeg+1], seg={a,b};
  let hits=uniqueHits(segmentIntersectionsWithBoundaries(seg,boundaries,false,null)).filter(h=>h.t>=-1e-6&&h.t<=1+1e-6).sort((u,v)=>u.t-v.t);
  if(!hits.length)return false;
  const pickT=Math.max(0,Math.min(1,paramOnSegment(a,b,p)));
  let left=null,right=null;
  for(const h of hits){if(h.t<pickT)left=h;else if(h.t>pickT&&!right)right=h}
  if(left&&right){
    const partA=o.pts.slice(0,bestSeg+1).concat([cloneObj(left.pt)]);
    const partB=[cloneObj(right.pt)].concat(o.pts.slice(bestSeg+1));
    const parts=[];
    if(partA.length>1&&dist(partA[0],partA[partA.length-1])>1e-6)parts.push(styledEntity(o,{type:'pline',pts:partA,closed:false}));
    if(partB.length>1&&dist(partB[0],partB[partB.length-1])>1e-6)parts.push(styledEntity(o,{type:'pline',pts:partB,closed:false}));
    if(parts.length){objects.splice(i,1,...parts);selected.clear();for(let k=0;k<parts.length;k++)selected.add(i+k);log('TRIM polyline split between intersections');return true}
  }
  const h=hits.sort((u,v)=>dist(u.pt,p)-dist(v.pt,p))[0];
  o.pts[dist(p,a)<dist(p,b)?bestSeg:bestSeg+1]=cloneObj(h.pt);
  selected.clear();selected.add(i);log('TRIM polyline endpoint');return true;
}

function arcSweepData(ad){
  const tau=Math.PI*2, start=normAng(ad.aa), end=normAng(ad.ba);
  let sweep;
  if(ad.ccw){sweep=end-start;if(sweep<0)sweep+=tau}
  else{sweep=start-end;if(sweep<0)sweep+=tau}
  return {start,sweep,ccw:ad.ccw};
}
function arcParamForPoint(pt,ad){
  const sw=arcSweepData(ad), a=normAng(Math.atan2(pt.y-ad.c.y,pt.x-ad.c.x));
  let d=sw.ccw?a-sw.start:sw.start-a;
  while(d<0)d+=Math.PI*2;while(d>=Math.PI*2)d-=Math.PI*2;
  return sw.sweep>geometryTolerance?d/sw.sweep:0;
}
function pointOnCircleAngle(c,r,a){return{x:c.x+Math.cos(a)*r,y:c.y+Math.sin(a)*r}}
function arcFromParams(source,c,r,startAngle,endAngle,ccw){
  const tau=Math.PI*2;
  let sweep=ccw?endAngle-startAngle:startAngle-endAngle;
  while(sweep<0)sweep+=tau;while(sweep>=tau)sweep-=tau;
  if(sweep<=geometryTolerance)return null;
  const midAngle=ccw?startAngle+sweep/2:startAngle-sweep/2;
  return styledEntity(source,{type:'arc',a:pointOnCircleAngle(c,r,startAngle),m:pointOnCircleAngle(c,r,midAngle),b:pointOnCircleAngle(c,r,endAngle)});
}
function curveBoundaryIntersections(target,boundaries){
  const ad=target.type==='arc'?arcData(target):null;
  const c=target.type==='circle'?target.c:ad&&ad.c, r=target.type==='circle'?target.r:ad&&ad.r;
  if(!c||!Number.isFinite(r))return [];
  let pts=[];
  for(const bi of boundaries){
    const bo=objects[bi];
    if(!bo)continue;
    if(bo.type==='circle'||bo.type==='arc'){
      const bd=bo.type==='circle'?{c:bo.c,r:bo.r}:arcData(bo);if(!bd)continue;
      for(const q of circleCircleIntersections(c,r,bd.c,bd.r)){
        if(target.type==='arc'&&!angleOnArc(q,ad))continue;
        if(bo.type==='arc'&&!angleOnArc(q,bd))continue;
        pts.push({pt:q,boundary:bi});
      }
    }else{
      for(const seg of objSegments(bo)){
        for(const q of lineCircleIntersections(seg.a,seg.b,c,r,true)){
          const pt={x:q.x,y:q.y};if(target.type==='arc'&&!angleOnArc(pt,ad))continue;
          pts.push({pt,boundary:bi});
        }
      }
    }
  }
  return pts.filter((h,i,a)=>a.findIndex(x=>dist(x.pt,h.pt)<geometryTolerance*10)===i);
}
function trimCircleAtPoint(i,boundaries,p){
  const o=objects[i], hits=curveBoundaryIntersections(o,boundaries);
  if(hits.length<2)return false;
  const tau=Math.PI*2, pick=normAng(Math.atan2(p.y-o.c.y,p.x-o.c.x));
  const list=hits.map(h=>({...h,a:normAng(Math.atan2(h.pt.y-o.c.y,h.pt.x-o.c.x))})).sort((u,v)=>u.a-v.a);
  let left=list[list.length-1],right=list[0];
  for(let k=0;k<list.length;k++){const cur=list[k],nxt=list[(k+1)%list.length];let a=cur.a,b=nxt.a,pp=pick;if(k===list.length-1)b+=tau;if(pp<a)pp+=tau;if(pp>=a-1e-9&&pp<=b+1e-9){left=cur;right=nxt;break}}
  const keepStart=right.a,keepEnd=left.a;
  const arc=arcFromParams(o,o.c,o.r,keepStart,keepEnd,true);if(!arc)return false;
  objects.splice(i,1,arc);selected.clear();selected.add(i);log('TRIM circle converted to remaining arc');return true;
}
function trimArcAtPoint(i,boundaries,p){
  const o=objects[i],ad=arcData(o);if(!ad)return false;
  let hits=curveBoundaryIntersections(o,boundaries).map(h=>({...h,t:arcParamForPoint(h.pt,ad)})).filter(h=>h.t>geometryTolerance&&h.t<1-geometryTolerance).sort((u,v)=>u.t-v.t);
  if(!hits.length)return false;
  const pickT=Math.max(0,Math.min(1,arcParamForPoint(p,ad))), sw=arcSweepData(ad);
  let left=null,right=null;for(const h of hits){if(h.t<pickT)left=h;else if(h.t>pickT&&!right)right=h}
  const angleAt=t=>sw.ccw?sw.start+sw.sweep*t:sw.start-sw.sweep*t;
  const parts=[];
  if(left&&right){
    const a1=arcFromParams(o,ad.c,ad.r,angleAt(0),angleAt(left.t),sw.ccw);if(a1)parts.push(a1);
    const a2=arcFromParams(o,ad.c,ad.r,angleAt(right.t),angleAt(1),sw.ccw);if(a2)parts.push(a2);
  }else if(!left&&right){const a=arcFromParams(o,ad.c,ad.r,angleAt(right.t),angleAt(1),sw.ccw);if(a)parts.push(a)}
  else if(left&&!right){const a=arcFromParams(o,ad.c,ad.r,angleAt(0),angleAt(left.t),sw.ccw);if(a)parts.push(a)}
  if(!parts.length)return false;
  objects.splice(i,1,...parts);selected.clear();for(let k=0;k<parts.length;k++)selected.add(i+k);log(parts.length>1?'TRIM arc split between intersections':'TRIM arc endpoint');return true;
}

function trimAtPoint(p){
  if(trimBoundary===null&&!trimAll){let i=hit(p);if(i>-1){trimBoundary=i;selected.clear();selected.add(i);log('TRIM: select object to trim / type TR ALL for all edges');}else log('TRIM: select cutting edge');return}
  let i=hit(p); if(i<0||i===trimBoundary){log('TRIM: select object to trim');return}
  if(isObjectLocked(objects[i])){log('TRIM: target object or layer locked');return}
  let boundaries=boundaryIndexes(i,trimAll,trimBoundary), o=objects[i];
  if(o.type==='circle'){if(trimCircleAtPoint(i,boundaries,p))return;log('TRIM circle: two intersections required');return}
  if(o.type==='arc'){if(trimArcAtPoint(i,boundaries,p))return;log('TRIM arc: no usable intersection');return}
  let inter=nearestIntersectionWithBoundary(o,i,boundaries,p,false);
  if(!inter){log('TRIM: no intersection');return}
  if(o.type==='line'){
    if(trimLineAtPoint(i,boundaries,p))return;
  }
  if(o.type==='pline'||o.type==='polygon'){
    if(trimPolylineAtPoint(i,boundaries,p))return;
    let bestSeg=inter.seg.idx??0, a=o.pts[bestSeg], c=o.pts[bestSeg+1];
    o.pts[dist(p,a)<dist(p,c)?bestSeg:bestSeg+1]=cloneObj(inter.pt);
    selected.clear();selected.add(i);log('TRIM polyline done');return;
  }
  log('TRIM: type not supported yet');
}
function polylineEndpointExtension(o,p,boundaries){
  const pts=o.pts||[];if(pts.length<2)return null;
  const atStart=dist(p,pts[0])<=dist(p,pts[pts.length-1]);
  const seg=atStart?{a:pts[1],b:pts[0],idx:0,endpoint:'start'}:{a:pts[pts.length-2],b:pts[pts.length-1],idx:pts.length-2,endpoint:'end'};
  // The segment direction always points toward the endpoint being extended; only t > 1 is valid.
  let hits=[];
  for(const bi of boundaries){
    for(const q of boundaryHits(seg,objects[bi],bi,true)){
      if(q.t>1+1e-6)hits.push(q);
    }
  }
  hits=uniqueHits(hits);
  if(!hits.length)return null;
  const ep=seg.b;hits.sort((a,b)=>dist(a.pt,ep)-dist(b.pt,ep));
  return {pt:hits[0].pt,endpoint:seg.endpoint,boundary:hits[0].boundary};
}
function extendAtPoint(p){
  if(extendBoundary===null&&!extendAll){let i=hit(p);if(i>-1){extendBoundary=i;selected.clear();selected.add(i);log('EXTEND: select object to extend / type EX ALL for all edges');}else log('EXTEND: select boundary edge');return}
  let i=hit(p); if(i<0||i===extendBoundary){log('EXTEND: select object to extend');return}
  if(isObjectLocked(objects[i])){log('EXTEND: target object or layer locked');return}
  let boundaries=boundaryIndexes(i,extendAll,extendBoundary), o=objects[i];
  if(!boundaries.length){log('EXTEND: no boundary selected');return}
  if(o.type==='pline'&&(o.closed||dist(o.pts[0],o.pts[o.pts.length-1])<1e-6)){log('EXTEND: closed polyline cannot be extended');return}
  if(o.type==='line'){
    const nearA=dist(p,o.a)<=dist(p,o.b), seg=nearA?{a:o.b,b:o.a}:{a:o.a,b:o.b};
    let hits=[];for(const bi of boundaries){for(const q of boundaryHits(seg,objects[bi],bi,true)){if(q.t>1+1e-6)hits.push(q)}}
    hits=uniqueHits(hits);if(!hits.length){log('EXTEND: no outward extension found');return}
    hits.sort((u,v)=>dist(u.pt,seg.b)-dist(v.pt,seg.b));
    if(nearA)o.a=cloneObj(hits[0].pt);else o.b=cloneObj(hits[0].pt);
    selected.clear();selected.add(i);draw();log('EXTEND line done to nearest outward boundary');return;
  }
  if(o.type==='pline'){
    const ex=polylineEndpointExtension(o,p,boundaries);if(!ex){log('EXTEND: no outward polyline extension found');return}
    if(ex.endpoint==='start')o.pts[0]=cloneObj(ex.pt);else o.pts[o.pts.length-1]=cloneObj(ex.pt);
    o.pts=cleanPolylinePoints(o.pts,false,geometryTolerance);
    selected.clear();selected.add(i);draw();log('EXTEND polyline endpoint done to nearest outward boundary');return;
  }
  log('EXTEND: type not supported yet');
}

function lineEndpointNearestIndex(o,p){return dist(p,o.a)<dist(p,o.b)?'a':'b'}
function adjustLineEnd(o,near,newpt){o[near]={x:newpt.x,y:newpt.y}}
function filletAtPoint(p){if(filletFirst===null){let i=hit(p);if(i>-1&&objects[i].type==='line'){filletFirst=i;selected.clear();selected.add(i);log('FILLET: select second line')}else log('FILLET: select first line');return}let j=hit(p);if(j<0||j===filletFirst||objects[j].type!=='line'){log('FILLET: select second line');return}let a=objects[filletFirst],b=objects[j],q=lineInt(a.a,a.b,b.a,b.b,false,false);if(!q){log('FILLET: no corner');return}let ea=lineEndpointNearestIndex(a,q), eb=lineEndpointNearestIndex(b,q);function cutPoint(o){let far=dist(q,o.a)>dist(q,o.b)?o.a:o.b;let L=dist(q,far)||1;return{x:q.x+(far.x-q.x)*Math.min(filletRadius,L*.45)/L,y:q.y+(far.y-q.y)*Math.min(filletRadius,L*.45)/L}}let pa=cutPoint(a),pb=cutPoint(b);adjustLineEnd(a,ea,pa);adjustLineEnd(b,eb,pb);objects.push({type:'arc',a:pa,m:q,b:pb,color:state.color,lw:state.lw});selected.clear();selected.add(objects.length-1);filletFirst=null;log('FILLET done')}
function chamferAtPoint(p){const C=window.__iCAD_COMMAND_INTERACTION_V05__;if(C?.start&&C?.acceptPoint){if(!C.state?.active)C.start('CHAMFER','legacy-pointer');return C.acceptPoint(p,'legacy-pointer')}log('CHAMFER: command controller unavailable');return false}
function reorderSelectedToEdge(edge){
 const front=edge==='FRONT',label=front?'Bring Front':'Send Back',arr=activeEditObjects();
 const ids=[...new Set([...selected].map(Number).filter(i=>Number.isInteger(i)&&i>=0&&i<arr.length))].sort((a,b)=>a-b);
 if(!ids.length){log(label+': select object');return false}
 const picked=new Set(ids),moved=ids.map(i=>arr[i]),keep=arr.filter((_,i)=>!picked.has(i)),next=front?keep.concat(moved):moved.concat(keep);
 const changed=next.some((o,i)=>o!==arr[i]),offset=front?arr.length-moved.length:0;
 if(changed){historyPrepare(front?'DRAWORDER Front':'DRAWORDER Back');arr.splice(0,arr.length,...next)}
 selected.clear();for(let i=0;i<moved.length;i++)selected.add(offset+i);
 if(changed)historyCommit();
 draw();log(label);return changed
}
function bringFront(){return reorderSelectedToEdge('FRONT')}
function sendBack(){return reorderSelectedToEdge('BACK')}
__iCADRegisterCommandModule('drawOrderFrontBackV01',function(raw){
 const h=String(raw||'').trim().split(/\s+/)[0].toUpperCase();
 if(h==='FRONT'){bringFront();return}
 if(h==='BACK'){sendBack();return}
 return __ICAD_CMD_PASS
});
function reorderSelectedOneStep(direction){const arr=activeEditObjects(),ids=[...selected].filter(i=>Number.isInteger(i)&&i>=0&&i<arr.length);if(!ids.length){log(direction==='FORWARD'?'Bring Forward: select object':'Send Backward: select object');return false}let changed=false;historyPrepare(direction==='FORWARD'?'DRAWORDER Forward':'DRAWORDER Backward');if(direction==='FORWARD'){for(const i of ids.sort((a,b)=>b-a)){if(i<arr.length-1&&!selected.has(i+1)){[arr[i],arr[i+1]]=[arr[i+1],arr[i]];selected.delete(i);selected.add(i+1);changed=true}}}else{for(const i of ids.sort((a,b)=>a-b)){if(i>0&&!selected.has(i-1)){[arr[i],arr[i-1]]=[arr[i-1],arr[i]];selected.delete(i);selected.add(i-1);changed=true}}}if(changed)historyCommit();else historyRollback();draw();log(direction==='FORWARD'?'Bring Forward':'Send Backward');return changed}
function bringForward(){return reorderSelectedOneStep('FORWARD')}
function sendBackward(){return reorderSelectedOneStep('BACKWARD')}
function toggleLockSelected(){const arr=activeEditObjects(),ids=[...selected].filter(i=>Number.isInteger(i)&&i>=0&&i<arr.length);if(!ids.length){log('LOCK: select object first');return false}const next=ids.some(i=>!arr[i].locked);historyPrepare(next?'Object Lock':'Object Unlock');for(const i of ids)arr[i].locked=next;historyCommit();draw();log(next?'Locked selected':'Unlocked selected');return true}
function zoomToRect(r,reason='ZOOM_WINDOW'){if(typeof navFitRect==='function')return navFitRect(r,reason);let w=Math.max(1,r.maxx-r.minx),h=Math.max(1,r.maxy-r.miny);if(viewportEdit){const vp=currentViewport();view.s=Math.max(.001,Math.min(200,Math.min((vp.w-8)/w,(vp.h-8)/h)));view.x=vp.w/2-((r.minx+r.maxx)/2)*view.s;view.y=vp.h/2-((r.miny+r.maxy)/2)*view.s;draw();return}view.s=Math.max(.05,Math.min(80,Math.min((W-40)/w,(H-40)/h)));view.x=W/2-((r.minx+r.maxx)/2)*view.s;view.y=H/2-((r.miny+r.maxy)/2)*view.s;draw()}
function zoomExtents(){return typeof navZoomExtents==='function'?navZoomExtents():undefined}
function zoomPrevious(){return typeof navZoomPrevious==='function'?navZoomPrevious():undefined}

function geometryKernelQa(){
  const eps=1e-6;
  const li=lineInt({x:0,y:0},{x:10,y:0},{x:5,y:-5},{x:5,y:5},true,true);
  const lc=lineCircleIntersections({x:-10,y:0},{x:10,y:0},{x:0,y:0},5,true);
  const cc=circleCircleIntersections({x:0,y:0},5,{x:8,y:0},5);
  const base={type:'line',a:{x:0,y:0},b:{x:10,y:0},color:'#123456',lw:2,layer:'QA'};
  const arc={type:'arc',a:{x:5,y:0},m:{x:0,y:5},b:{x:-5,y:0},color:'#654321',lw:2,layer:'QA'};
  const oldThrough=offsetThrough,oldDist=offsetDistance;offsetThrough=false;offsetDistance=3;
  const off=offsetObj(base,{x:0,y:5}), arcOff=offsetObj(arc,{x:0,y:8});offsetThrough=oldThrough;offsetDistance=oldDist;
  const arcDataOff=arcOff?arcData(arcOff):null;
  const pass=!!li&&Math.abs(li.x-5)<eps&&lc.length===2&&cc.length===2&&off&&Math.abs(off.a.y-3)<eps&&off.layer==='QA'&&off.lw===2&&arcDataOff&&Math.abs(arcDataOff.r-8)<eps&&arcOff.layer==='QA';
  log(`GEOMCOREQA V1.02: ${pass?'PASS':'FAIL'} | line-line ${li?'OK':'FAIL'} | line-circle ${lc.length} | circle-circle ${cc.length} | line-offset ${off&&off.layer==='QA'?'OK':'FAIL'} | arc-offset ${arcDataOff&&Math.abs(arcDataOff.r-8)<eps?'OK':'FAIL'}`);
  return pass;
}
function offsetObj(o,through){
  const copy=cloneObj(o);
  function sideAndDistance(a,b,pt){let vx=b.x-a.x,vy=b.y-a.y,len=Math.hypot(vx,vy)||1,nx=-vy/len,ny=vx/len,signed=(pt.x-a.x)*nx+(pt.y-a.y)*ny,side=signed>=0?1:-1,d=offsetThrough?Math.abs(signed):offsetDistance;return{x:nx*d*side,y:ny*d*side,d,side,nx,ny}}
  if(o.type==='line'){let n=sideAndDistance(o.a,o.b,through);copy.a.x+=n.x;copy.a.y+=n.y;copy.b.x+=n.x;copy.b.y+=n.y;return copy}
  if(o.type==='pline'&&o.pts.length>1)return offsetPolyline(o,through);
  if(o.type==='circle'){
    let r=offsetThrough?dist(through,o.c):(o.r+offsetDistance*(dist(through,o.c)>=o.r?1:-1));
    if(r<=geometryTolerance){log('OFFSET: resulting circle radius is zero or negative');return null}
    copy.r=r;return copy
  }
  if(o.type==='arc'){
    const ad=arcData(o);if(!ad){log('OFFSET: degenerate arc cannot be offset');return null}
    const pickedRadius=dist(through,ad.c);
    const r=offsetThrough?pickedRadius:(ad.r+offsetDistance*(pickedRadius>=ad.r?1:-1));
    if(r<=geometryTolerance){log('OFFSET: resulting arc radius is zero or negative');return null}
    const radial=pt=>{const a=Math.atan2(pt.y-ad.c.y,pt.x-ad.c.x);return{x:ad.c.x+Math.cos(a)*r,y:ad.c.y+Math.sin(a)*r}};
    return styledEntity(o,{type:'arc',a:radial(o.a),m:radial(o.m),b:radial(o.b)});
  }
  if(o.type==='rect'){return offsetPolyline(rectToPline(o),through)}
  log('OFFSET: object type not supported yet'); return null;
}
function offsetAtPoint(p){
  if(offsetTarget===null){
    let i=hit(p);
    if(i>-1){if(isObjectLocked(objects[i])){log('OFFSET: object or layer locked');return}offsetTarget=i;selected.clear();selected.add(i);ghost=null;draw();log(offsetThrough?'OFFSET Through: specify through point':'OFFSET: specify side point');}
    else log(`OFFSET: select object / distance ${offsetDistance}`);
    return;
  }
  let o=offsetObj(objects[offsetTarget],p);
  if(o){objects.push(o);selected.clear();selected.add(objects.length-1);log(offsetThrough?'OFFSET Through done: select next object / Esc end':`OFFSET ${offsetDistance} done: select next object / Esc end`)}
  offsetTarget=null;ghost=null;draw();
}
function offsetPolyline(o,through){
  let pts=o.pts.map(cloneObj);if(pts.length<2)return null;
  let closed=dist(pts[0],pts[pts.length-1])<1e-6||o.closed;
  if(closed&&dist(pts[0],pts[pts.length-1])<1e-6)pts.pop();
  let segs=[];for(let i=0;i<pts.length-(closed?0:1);i++){let a=pts[i],b=pts[(i+1)%pts.length],vx=b.x-a.x,vy=b.y-a.y,len=Math.hypot(vx,vy)||1,nx=-vy/len,ny=vx/len;segs.push({a,b,nx,ny,len})}
  if(!segs.length)return null;
  let pick=segs.map((s,i)=>({i,d:pointSegDist(through,s.a,s.b)})).sort((a,b)=>a.d-b.d)[0], ps=segs[pick.i], signed=(through.x-ps.a.x)*ps.nx+(through.y-ps.a.y)*ps.ny, side=signed>=0?1:-1, d=offsetThrough?Math.abs(signed):offsetDistance;
  let shifted=segs.map(s=>({a:{x:s.a.x+s.nx*d*side,y:s.a.y+s.ny*d*side},b:{x:s.b.x+s.nx*d*side,y:s.b.y+s.ny*d*side}}));
  let out=[], miterLimit=Math.max(Math.abs(d)*4,grid*2);
  if(!closed)out.push(shifted[0].a);
  for(let i=0;i<shifted.length-(closed?0:1);i++){
    let cur=shifted[i],next=shifted[(i+1)%shifted.length],q=lineInt(cur.a,cur.b,next.a,next.b,false,false);
    let cand=q?{x:q.x,y:q.y}:null;
    let bad=!cand||dist(cand,cur.b)>miterLimit||dist(cand,next.a)>miterLimit;
    if(bad){
      out.push(cloneObj(cur.b));
      if(closed&&dist(cur.b,next.a)>1e-6)out.push(cloneObj(next.a));
    }else out.push(cand);
  }
  if(!closed)out.push(shifted[shifted.length-1].b); else out.push(cloneObj(out[0]));
  out=cleanupPolyline(out,closed);
  if(closed)out=removeSelfIntersectionSpikes(out);
  return styledEntity(o,{type:'pline',pts:out,closed,offsetMiterLimit:miterLimit});
}

function removeSelfIntersectionSpikes(pts){
  // Conservative QA pass: keep the shape valid and avoid deleting user geometry aggressively.
  // The miter-limit fallback above already removes the most visible concave offset spikes.
  if(!pts||pts.length<5)return pts;
  const closed=dist(pts[0],pts[pts.length-1])<1e-6;
  let out=pts.slice();
  // Remove repeated near-duplicates created by bevel fallback around concave corners.
  for(let i=out.length-2;i>1;i--){
    if(dist(out[i-1],out[i+1])<.001){out.splice(i,1)}
  }
  if(closed&&dist(out[0],out[out.length-1])>1e-6)out.push(cloneObj(out[0]));
  return out;
}
function cleanupPolyline(pts,closed=false,tol=.001){
  let out=[];for(const p of pts){if(!out.length||dist(out[out.length-1],p)>tol)out.push(p)}
  if(closed&&out.length>2){if(dist(out[0],out[out.length-1])>tol)out.push(cloneObj(out[0]));else out[out.length-1]=cloneObj(out[0])}
  return out.filter((p,i,a)=>i===0||i===a.length-1||dist(a[i-1],p)>tol||dist(p,a[i+1])>tol);
}

function lengthenAtPoint(p){
  let i=hit(p); if(i<0){log('LENGTHEN: select line / polyline');return}
  let o=objects[i];
  if(o.type==='line'){
    let da=dist(p,o.a), db=dist(p,o.b), fixed=da<db?o.b:o.a, end=da<db?o.a:o.b;
    let vx=end.x-fixed.x, vy=end.y-fixed.y; end.x=fixed.x+vx*1.25; end.y=fixed.y+vy*1.25; selected.clear(); selected.add(i); log('LENGTHEN done'); return;
  }
  if(o.type==='pline'&&o.pts.length>1){
    let end=o.pts[o.pts.length-1], prev=o.pts[o.pts.length-2], vx=end.x-prev.x, vy=end.y-prev.y; end.x=prev.x+vx*1.25; end.y=prev.y+vy*1.25; selected.clear(); selected.add(i); log('LENGTHEN done'); return;
  }
  log('LENGTHEN: object type not supported yet');
}
function breakAtPoint(p){
  const C=window.__iCAD_COMMAND_INTERACTION_V05__,target=mode==='BREAKPOINT'?'BREAKATPOINT':'BREAK';
  if(!C?.start||!C?.acceptPoint){log(`${target}: formal command controller unavailable`);return false}
  if(!C.state?.active||C.state?.session?.command!==target)C.start(target,'legacy-toolbar-delegate');
  return C.acceptPoint(p,'legacy-toolbar-delegate');
}
function drawGrips(){
  document.querySelectorAll('.grip').forEach(x=>x.remove());
  if(!gripSettings.model)return;
  for(const i of selected){
    const o=objects[i];if(!o||!isObjectVisible(o))continue;
    for(const g of layoutObjectGripPoints(o)){
      let s=scr(g.p),d=document.createElement('div');d.className='grip';d.style.left=s.x+'px';d.style.top=s.y+'px';d.dataset.kind=g.kind||'';wrap.appendChild(d);d.style.display='block'
    }
  }
}



function breakAtPickedPointOnLine(o,p,gap=false){
  const dx=o.b.x-o.a.x,dy=o.b.y-o.a.y,l2=dx*dx+dy*dy||1;
  let t=((p.x-o.a.x)*dx+(p.y-o.a.y)*dy)/l2;t=Math.max(0.02,Math.min(0.98,t));
  let q={x:o.a.x+dx*t,y:o.a.y+dy*t};
  if(!gap)return [{type:'line',a:cloneObj(o.a),b:q,color:o.color,lw:o.lw},{type:'line',a:q,b:cloneObj(o.b),color:o.color,lw:o.lw}];
  const g=Math.min(.08,12/Math.sqrt(l2));
  let q1={x:o.a.x+dx*Math.max(.01,t-g),y:o.a.y+dy*Math.max(.01,t-g)};
  let q2={x:o.a.x+dx*Math.min(.99,t+g),y:o.a.y+dy*Math.min(.99,t+g)};
  return [{type:'line',a:cloneObj(o.a),b:q1,color:o.color,lw:o.lw},{type:'line',a:q2,b:cloneObj(o.b),color:o.color,lw:o.lw}];
}
function divideAtPoint(p){
  let i=hit(p); if(i<0){log('DIVIDE: select line / circle / polyline');return}
  let o=objects[i], pts=[];
  if(o.type==='line')for(let k=1;k<5;k++)pts.push({x:o.a.x+(o.b.x-o.a.x)*k/5,y:o.a.y+(o.b.y-o.a.y)*k/5});
  else if(o.type==='circle')for(let k=0;k<5;k++){let a=k*Math.PI*2/5;pts.push({x:o.c.x+Math.cos(a)*o.r,y:o.c.y+Math.sin(a)*o.r})}
  else if(o.type==='pline'&&o.pts.length>1){for(let j=1;j<o.pts.length;j++){let a=o.pts[j-1],b=o.pts[j];pts.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2})}}
  else {log('DIVIDE: object type not supported yet');return}
  pts.forEach(pt=>objects.push({type:'point',p:pt,color:state.color,lw:1}));selected.clear();for(let k=objects.length-pts.length;k<objects.length;k++)selected.add(k);log('DIVIDE done: nodes placed');
}
function nearestEndpoint(o,p){
  let pts=[]; if(o.type==='line')pts=[o.a,o.b]; else if(o.pts&&o.pts.length)pts=[o.pts[0],o.pts[o.pts.length-1]]; else return null;
  return pts.sort((a,b)=>dist(a,p)-dist(b,p))[0];
}
function blendAtPoint(p){
  const C=window.__iCAD_COMMAND_INTERACTION_V05__;
  if(!C?.start||!C?.acceptPoint){log('BLEND: formal command controller unavailable');return false}
  if(!C.state?.active||C.state?.session?.command!=='BLEND')C.start('BLEND','legacy-toolbar-delegate');
  return C.acceptPoint(p,'legacy-toolbar-delegate');
}


function copyProps(src,tgt){const a=window.__iCAD_PROPERTIES_ADAPTER_V01__||window.__iCAD_OBJECT_MANAGEMENT_V01__?.propertiesAdapter;if(!a?.copyBasic){log('MATCHPROP: canonical PropertiesAdapter unavailable');return false}const r=a.copyBasic(src,tgt);if(!r.ok)log('MATCHPROP: '+r.error);return !!r.ok}
/* V2.10 Selection & OSNAP Completion Layer
   - atomic history for high-risk Modify commands
   - geometry integrity guard and purge
   - command-state reset and consolidated QA
   - keeps UI metrics, PosterLad pause, Recipe bridge and exchange features unchanged */
