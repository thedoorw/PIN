(function(global){
'use strict';
const L={VERSION:'RECLayoutComposer/1.2-a4-output-modes',A4:{PORTRAIT:{width:794,height:1123},LANDSCAPE:{width:1123,height:794}}};
const n=v=>Number.isFinite(+v)?+v:0,round=v=>Math.round(v*1000)/1000;
function point(p){return Array.isArray(p)?{x:n(p[0]),y:n(p[1])}:{x:n(p?.x),y:n(p?.y)};}
function scanPoint(b,p){p=point(p);b.minX=Math.min(b.minX,p.x);b.minY=Math.min(b.minY,p.y);b.maxX=Math.max(b.maxX,p.x);b.maxY=Math.max(b.maxY,p.y);}
function rotatePoint(p,c,degrees){const a=n(degrees)*Math.PI/180,cs=Math.cos(a),sn=Math.sin(a),dx=p.x-c.x,dy=p.y-c.y;return{x:c.x+dx*cs-dy*sn,y:c.y+dx*sn+dy*cs};}
function scanRectangle(b,x,y,w,h,rotation){const c={x:x+w/2,y:y+h/2};for(const p of [{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}])scanPoint(b,rotation?rotatePoint(p,c,rotation):p);}
function applySimpleTransform(p,t){if(!t)return point(p);let q=point(p),sx=Number.isFinite(+t.scaleX)?+t.scaleX:1,sy=Number.isFinite(+t.scaleY)?+t.scaleY:1;q={x:q.x*sx,y:q.y*sy};if(Number.isFinite(+t.rotation)&&+t.rotation!==0)q=rotatePoint(q,{x:0,y:0},+t.rotation);q.x+=n(t.x);q.y+=n(t.y);return q;}
function scanTransformed(b,p,t){scanPoint(b,applySimpleTransform(p,t));}
function objectBounds(o,b,recipe,seen=new Set()){
 if(!o||o.pageElement||seen.has(o.id))return;
 const next=new Set(seen);if(o.id)next.add(o.id);
 const tr=o.transform;
 const sp=p=>scanTransformed(b,p,tr);
 for(const k of ['a','b','m','center','position'])if(o[k])sp(o[k]);
 for(const p of o.points||[])sp(p);
 for(const c of o.contours||[])for(const p of c.points||[])sp(p);
 if(['rectangle','roundedRectangle'].includes(o.type)){
  const x=n(o.x),y=n(o.y),w=n(o.width),h=n(o.height),c={x:x+w/2,y:y+h/2};
  for(let p of [{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]){if(o.rotation)p=rotatePoint(p,c,o.rotation);sp(p);}
 }
 if(o.type==='circle'){
  const c=point(o.center),r=n(o.radius);for(let i=0;i<16;i++){const a=i*Math.PI/8;sp({x:c.x+Math.cos(a)*r,y:c.y+Math.sin(a)*r});}
 }
 if(o.type==='ellipse'){
  const c=point(o.center),rx=n(o.rx),ry=n(o.ry);for(let i=0;i<24;i++){const a=i*Math.PI/12;let p={x:c.x+Math.cos(a)*rx,y:c.y+Math.sin(a)*ry};if(o.rotation)p=rotatePoint(p,c,o.rotation);sp(p);}
 }
 if(['ring','annulus','ringSegment','sector','arc'].includes(o.type)&&o.center){const c=point(o.center),r=n(o.outerRadius||o.radius);for(let i=0;i<24;i++){const a=i*Math.PI/12;sp({x:c.x+Math.cos(a)*r,y:c.y+Math.sin(a)*r});}}
 if(o.type==='blockRef'){
  const block=(recipe?.blocks||[]).find(x=>x.id===o.blockId),base=point(block?.basePoint||{x:0,y:0}),pos=point(o.position||{x:0,y:0}),sx=Number.isFinite(+o.scaleX)?+o.scaleX:1,sy=Number.isFinite(+o.scaleY)?+o.scaleY:1,rot=n(o.rotation);
  if(block){const local={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};for(const child of block.objects||[])objectBounds(child,local,{...recipe,blocks:[]},next);if(Number.isFinite(local.minX)){for(let p of [{x:local.minX,y:local.minY},{x:local.maxX,y:local.minY},{x:local.maxX,y:local.maxY},{x:local.minX,y:local.maxY}]){p={x:(p.x-base.x)*sx,y:(p.y-base.y)*sy};if(rot)p=rotatePoint(p,{x:0,y:0},rot);p={x:p.x+pos.x,y:p.y+pos.y};sp(p);}}}
 }
 if(o.type==='radialArray'){
  const src=(recipe?.objects||[]).find(x=>x.id===o.sourceId),c=point(o.center||{x:0,y:0}),count=Math.max(1,Math.floor(n(o.count)||1)),step=Number.isFinite(+o.angleStep)?+o.angleStep:360/count,start=n(o.startAngle);
  if(src){const local={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};objectBounds(src,local,recipe,next);if(Number.isFinite(local.minX)){for(let i=0;i<count;i++)for(let p of [{x:local.minX,y:local.minY},{x:local.maxX,y:local.minY},{x:local.maxX,y:local.maxY},{x:local.minX,y:local.maxY}])sp(rotatePoint(p,c,start+step*i));}}
 }
 if(o.type==='group')for(const id of o.children||[]){const child=(recipe?.objects||[]).find(x=>x.id===id);if(child)objectBounds(child,b,recipe,next);}
 if(o.type==='boolean')for(const id of o.operands||[]){const child=(recipe?.objects||[]).find(x=>x.id===id);if(child)objectBounds(child,b,recipe,next);}
}
L.measure=function(recipe){const b={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};const referenced=new Set();for(const o of recipe?.objects||[]){if(o.type==='group')for(const id of o.children||[])referenced.add(id);if(o.type==='radialArray'&&o.sourceId)referenced.add(o.sourceId);if(o.type==='boolean')for(const id of o.operands||[])referenced.add(id);}const roots=(recipe?.objects||[]).filter(o=>!referenced.has(o.id)&&!o.parentId&&!o.arrayChild&&!o.booleanChild);for(const o of roots)objectBounds(o,b,recipe);if(!Number.isFinite(b.minX)){const c=recipe?.canvas||recipe?.document||{};return{x:0,y:0,width:n(c.width)||1,height:n(c.height)||1};}return{x:round(b.minX),y:round(b.minY),width:round(Math.max(1,b.maxX-b.minX)),height:round(Math.max(1,b.maxY-b.minY))};};
function tp(p,t){p=point(p);return{x:round(p.x*t.scale+t.tx),y:round(p.y*t.scale+t.ty)};}
function transformGradient(g,t){if(!g)return g;const q={...g};for(const pair of [['x1','y1'],['x2','y2'],['cx','cy'],['cx0','cy0'],['cx1','cy1']])if(q[pair[0]]!=null||q[pair[1]]!=null){const p=tp({x:n(q[pair[0]]),y:n(q[pair[1]])},t);q[pair[0]]=p.x;q[pair[1]]=p.y;}for(const k of ['r','r0','r1'])if(q[k]!=null)q[k]=round(n(q[k])*t.scale);return q;}
function composeSimpleObjectTransform(orig,t){return{...orig,x:round(n(orig?.x)*t.scale+t.tx),y:round(n(orig?.y)*t.scale+t.ty),scaleX:round((Number.isFinite(+orig?.scaleX)?+orig.scaleX:1)*t.scale),scaleY:round((Number.isFinite(+orig?.scaleY)?+orig.scaleY:1)*t.scale)};}
function transformObject(o,t,warnings){const q=JSON.parse(JSON.stringify(o));
 if(q.transform&&Array.isArray(q.transform.matrix)){warnings.push(`${q.id||q.type}:matrix-transform-preserved-uncomposed`);q.layoutTransformId='a4-primary-placement-unresolved';return q;}
 if(q.transform){q.transform=composeSimpleObjectTransform(q.transform,t);q.layoutTransformId='a4-primary-placement';return q;}
 if(q.type==='blockRef'){
  if(q.position)q.position=tp(q.position,t);
  q.scaleX=round((Number.isFinite(+q.scaleX)?+q.scaleX:1)*t.scale);
  q.scaleY=round((Number.isFinite(+q.scaleY)?+q.scaleY:1)*t.scale);
 }else{
  for(const k of ['a','b','m','center','position'])if(q[k])q[k]=tp(q[k],t);
  if(q.points)q.points=q.points.map(p=>tp(p,t));
  if(q.contours)q.contours=q.contours.map(c=>({...c,points:(c.points||[]).map(p=>tp(p,t))}));
  if(['rectangle','roundedRectangle'].includes(q.type)){q.x=round(n(q.x)*t.scale+t.tx);q.y=round(n(q.y)*t.scale+t.ty);q.width=round(n(q.width)*t.scale);q.height=round(n(q.height)*t.scale);if(q.radius!=null)q.radius=round(n(q.radius)*t.scale);}
  for(const k of ['radius','innerRadius','outerRadius','rx','ry','fontSize','lineHeight','maxWidth'])if(q[k]!=null)q[k]=round(n(q[k])*t.scale);
  if(q.style?.strokeWidth!=null)q.style.strokeWidth=round(n(q.style.strokeWidth)*t.scale);
  if(Array.isArray(q.style?.dash))q.style.dash=q.style.dash.map(v=>round(n(v)*t.scale));
  if(q.style?.dashOffset!=null)q.style.dashOffset=round(n(q.style.dashOffset)*t.scale);
  if(q.style?.gradient)q.style.gradient=transformGradient(q.style.gradient,t);
 }
 q.layoutTransformId='a4-primary-placement';return q;
}
function guides(page,margin,arm){const x1=margin,y1=margin,x2=page.width-margin,y2=page.height-margin,s={stroke:'#6b7280',fill:'none',strokeWidth:1.5,opacity:.85};const pts=[[[x1+arm,y1],[x1,y1],[x1,y1+arm]],[[x2-arm,y1],[x2,y1],[x2,y1+arm]],[[x1,y2-arm],[x1,y2],[x1+arm,y2]],[[x2-arm,y2],[x2,y2],[x2,y2-arm]]];return pts.map((p,i)=>({id:`page-guide-corner-${i+1}`,stableId:`page-guide-corner-${i+1}`,type:'polyline',points:p.map(([x,y])=>({x,y})),closed:false,layer:'PAGE_GUIDES',zIndex:-1000+i*.001,style:s,pageElement:true,pageRole:'corner-L',readerLayoutGuide:true,readerSourceModelId:'page-layout',readerSourceTrace:{sourceId:'page-layout',modelId:'page-layout',derivation:'layout-composer'}}));}
L.compose=function(recipe,opts={}){
 if(!recipe||!Array.isArray(recipe.objects))return recipe;
 const orientation=opts.orientation==='LANDSCAPE'?'LANDSCAPE':'PORTRAIT',page={...L.A4[orientation]},mode=opts.mode||'MAXIMIZE_CENTER',margin=Number.isFinite(+opts.margin)?+opts.margin:56,topBias=mode==='EXHIBITION_TOP'?0.42:0.5;
 const a4OutputMode=String(opts.a4OutputMode||opts.outputMode||'write-recipe');
 const bounds=L.measure(recipe),availW=page.width-margin*2,availH=page.height-margin*2,scale=Math.min(availW/bounds.width,availH/bounds.height),targetCx=page.width/2,targetCy=margin+availH*topBias,tx=targetCx-(bounds.x+bounds.width/2)*scale,ty=targetCy-(bounds.y+bounds.height/2)*scale,t={id:'a4-primary-placement',scale:round(scale),tx:round(tx),ty:round(ty)};
 const warnings=[],transformed=recipe.objects.filter(o=>!o.pageElement).map(o=>transformObject(o,t,warnings));
 const shouldIncludePageGuides=a4OutputMode==='write-recipe'||a4OutputMode==='icad-non-print-layer';
 const shouldIncludePageMetadata=a4OutputMode!=='none';
 const previewOnly=a4OutputMode==='display-only';
 const exportSuppressed=a4OutputMode==='none';
 const pageGuides=(opts.includeCornerMarks===false||!shouldIncludePageGuides)?[]:guides(page,margin,Math.max(24,Math.round(page.width*.045)));
 const pageLayerBase={id:'PAGE_GUIDES',name:'A4 Page Guides',color:'#6b7280',visible:true,locked:false,linetype:'continuous',lineweight:1.5,pageLayer:true};
 const pageLayer=a4OutputMode==='icad-non-print-layer'?{...pageLayerBase,plot:false,printable:false,nonPlot:true,icadPlot:false,icadPrintable:false,icadOutputRole:'non-print-guide'}:pageLayerBase;
 const layers=pageGuides.length?[...(recipe.layers||[]).filter(l=>l.id!=='PAGE_GUIDES'),pageLayer]:[...(recipe.layers||[]).filter(l=>l.id!=='PAGE_GUIDES')];
 const pageSettings=shouldIncludePageMetadata?{format:'A4',units:'px',width:page.width,height:page.height,orientation,margin,safeArea:{x:margin,y:margin,width:availW,height:availH},placementMode:mode,guideOutput:a4OutputMode,cornerMarksIncluded:pageGuides.length===4}:undefined;
 const baseMetadata={...(recipe.metadata||{}),layoutComposer:{version:L.VERSION,status:warnings.length?'COMPOSED_WITH_WARNINGS':'COMPOSED',pageFormat:'A4',orientation,mode,margin,contentBounds:bounds,placementTransform:t,cornerMarksIncluded:pageGuides.length===4,a4OutputMode,previewOnly,geometryPreserved:warnings.length===0,editableOutput:true,transformCoverage:{nativeGeometry:true,blockReference:true,dashPattern:true,gradientCoordinates:true,simpleObjectTransform:true,matrixTransform:false},warnings}};
 if(shouldIncludePageMetadata)baseMetadata.pageLayout={pageFormat:'A4',orientation,pageBoundary:{x:0,y:0,width:page.width,height:page.height},safeArea:{x:margin,y:margin,width:availW,height:availH},cornerMarks:pageGuides.map(g=>g.points),placementTransform:t,a4OutputMode};
 else delete baseMetadata.pageLayout;
 const composed={...recipe,recipeId:String(recipe.recipeId||'rec').replace(/-v\d+$/,'')+'-v052',producer:{...(recipe.producer||{}),version:'0.5.2'},metadata:baseMetadata,document:{...(recipe.document||{}),id:`${recipe.document?.id||'rec'}-a4`,name:`${recipe.document?.name||'REC'} A4 Layout`,units:'px',coordinateSpace:'absolute',width:page.width,height:page.height,orientation,origin:{x:0,y:0},background:recipe.document?.background,page:pageSettings,pageFormat:'A4'},canvas:{...(recipe.canvas||{}),coordinateSpace:'absolute',width:page.width,height:page.height,orientation,origin:{x:0,y:0},background:recipe.canvas?.background,pageFormat:'A4',page:pageSettings},layers,objects:[...transformed,...pageGuides],options:{...(recipe.options||{}),a4OutputMode,layoutComposed:true,layoutPreviewOnly:previewOnly,a4ExportSuppressed:exportSuppressed}};
 return composed;
};
L.applyA4OutputMode=function(recipe,opts={}){
 const mode=String(opts.a4OutputMode||opts.outputMode||'write-recipe');
 if(mode==='none')return {...recipe,metadata:{...(recipe.metadata||{}),layoutComposer:{version:L.VERSION,status:'SKIPPED',a4OutputMode:'none',exported:false,previewOnly:false,warnings:[]}},options:{...(recipe.options||{}),a4OutputMode:'none',layoutComposed:false,a4ExportSuppressed:true,layoutPreviewOnly:false}};
 return L.compose(recipe,{...opts,a4OutputMode:mode});
};
L.previewRecipe=function(recipe,opts={}){return L.compose(recipe,{...opts,a4OutputMode:opts.a4OutputMode||'display-only'});};
global.RECLayoutComposer=L;
})(window);
