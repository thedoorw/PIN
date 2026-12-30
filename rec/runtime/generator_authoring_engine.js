(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.RAGeneratorAuthoring=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';

const VERSION='1.0';
const TYPES=Object.freeze([
  'CONCENTRIC_ARC_FIELD','PARALLEL_PATH_FIELD','OFFSET',
  'ARRAY','MIRROR','ROTATION','RADIUS_SEQUENCE',
  // PosterLad-oriented generators added with the geometry-replacement layer:
  // grid cells (Balanza/Perspektiva), maze path (Maze), scattered fragments
  // (Fragments), parallel stripes (Concerto/Vibes), type block (Arial).
  'RECTILINEAR_GRID','MAZE_PATH','FRAGMENT_FIELD','STRIPE_FIELD','TYPE_BLOCK'
]);
const clone=value=>JSON.parse(JSON.stringify(value));
const round=(value,digits=6)=>Number(Number(value).toFixed(digits));
const finite=value=>Number.isFinite(Number(value));

function canonical(value){
  if(Array.isArray(value))return `[${value.map(canonical).join(',')}]`;
  if(value&&typeof value==='object'){
    return `{${Object.keys(value).sort().map(key=>`${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function hash(text){
  let value=0x811c9dc5;
  for(let index=0;index<text.length;index++){
    value^=text.charCodeAt(index);
    value=Math.imul(value,0x01000193)>>>0;
  }
  return value.toString(16).padStart(8,'0');
}

function stableId(type,sourceIds,parameters){
  return `gen-${type.toLowerCase().replaceAll('_','-')}-${hash(`${type}|${[...sourceIds].sort().join('|')}|${canonical(parameters)}`)}`;
}

function validatePoint(point,label='point'){
  if(!point||!finite(point.x)||!finite(point.y))throw new Error(`${label} must contain finite x/y.`);
  return {x:Number(point.x),y:Number(point.y)};
}

function validatePrimitive(primitive){
  if(!primitive?.type&&!primitive?.candidateType)throw new Error('Primitive type is required.');
  if(!primitive.id)throw new Error('Primitive id is required.');
  return primitive;
}

function primitiveType(primitive){
  return String(primitive.type||primitive.candidateType).toUpperCase();
}

function parametersOf(primitive){
  return primitive.parameters||primitive;
}

function offsetPrimitive(primitive,distance){
  validatePrimitive(primitive);
  if(!finite(distance))throw new Error('Offset distance must be finite.');
  const output=clone(primitive),parameters=parametersOf(output),type=primitiveType(output);
  if(type==='LINE'){
    const start=validatePoint(parameters.start,'LINE start');
    const end=validatePoint(parameters.end,'LINE end');
    const dx=end.x-start.x,dy=end.y-start.y,length=Math.hypot(dx,dy);
    if(length<1e-9)throw new Error('Cannot offset a degenerate LINE.');
    const normal={x:-dy/length,y:dx/length};
    parameters.start={x:round(start.x+normal.x*distance),y:round(start.y+normal.y*distance)};
    parameters.end={x:round(end.x+normal.x*distance),y:round(end.y+normal.y*distance)};
  }else if(['CIRCLE','ARC'].includes(type)){
    const radius=Number(parameters.radius);
    if(!finite(radius)||radius+Number(distance)<=0)throw new Error('Offset radius must stay positive.');
    parameters.radius=round(radius+Number(distance));
  }else if(type==='ELLIPSE'){
    if(parameters.radiusX+Number(distance)<=0||parameters.radiusY+Number(distance)<=0)throw new Error('Offset radii must stay positive.');
    parameters.radiusX=round(parameters.radiusX+Number(distance));
    parameters.radiusY=round(parameters.radiusY+Number(distance));
  }else if(type==='RING'||type==='ARC_BAND'||type==='ARC_SECTOR'){
    if(parameters.outerRadius+Number(distance)<=0)throw new Error('Offset outer radius must stay positive.');
    parameters.outerRadius=round(parameters.outerRadius+Number(distance));
    if(parameters.innerRadius)parameters.innerRadius=round(Math.max(0,parameters.innerRadius-Number(distance)));
  }else if(type==='RECTANGLE'){
    if(parameters.width+2*Number(distance)<=0||parameters.height+2*Number(distance)<=0)throw new Error('Offset rectangle must stay positive.');
    parameters.width=round(parameters.width+2*Number(distance));
    parameters.height=round(parameters.height+2*Number(distance));
  }else if(type==='LINE_SEGMENT'){
    if(parameters.width+2*Number(distance)<=0)throw new Error('Offset line width must stay positive.');
    parameters.width=round(parameters.width+2*Number(distance));
  }else{
    throw new Error(`Exact Offset is not implemented for ${type}; keep the Generator unresolved.`);
  }
  return output;
}

function translatePrimitive(primitive,dx,dy){
  const output=clone(primitive),parameters=parametersOf(output);
  const translate=point=>({x:round(Number(point.x)+dx),y:round(Number(point.y)+dy)});
  if(parameters.start)parameters.start=translate(parameters.start);
  if(parameters.end)parameters.end=translate(parameters.end);
  if(parameters.center)parameters.center=translate(parameters.center);
  if(parameters.origin)parameters.origin=translate(parameters.origin);
  if(Array.isArray(parameters.points))parameters.points=parameters.points.map(translate);
  for(const key of ['p0','p1','p2','p3'])if(parameters[key])parameters[key]=translate(parameters[key]);
  return output;
}

function mirrorPoint(point,axis){
  const value=Number(axis.value);
  if(axis.kind==='vertical')return {x:round(2*value-point.x),y:round(point.y)};
  if(axis.kind==='horizontal')return {x:round(point.x),y:round(2*value-point.y)};
  throw new Error('Mirror axis must be vertical or horizontal.');
}

function mirrorPrimitive(primitive,axis){
  const output=clone(primitive),parameters=parametersOf(output);
  const apply=point=>mirrorPoint(validatePoint(point),axis);
  if(parameters.start)parameters.start=apply(parameters.start);
  if(parameters.end)parameters.end=apply(parameters.end);
  if(parameters.center)parameters.center=apply(parameters.center);
  if(parameters.origin)parameters.origin=apply(parameters.origin);
  if(Array.isArray(parameters.points))parameters.points=parameters.points.map(apply);
  if(finite(parameters.angleDeg))parameters.angleDeg=round(axis.kind==='vertical'?180-Number(parameters.angleDeg):-Number(parameters.angleDeg));
  for(const key of ['p0','p1','p2','p3'])if(parameters[key])parameters[key]=apply(parameters[key]);
  if(finite(parameters.startAngleDeg)){
    const transform=angle=>axis.kind==='vertical'?180-Number(angle):-Number(angle);
    parameters.startAngleDeg=round(transform(parameters.startAngleDeg));
    parameters.endAngleDeg=round(transform(parameters.endAngleDeg));
    if(finite(parameters.sweepDeg))parameters.sweepDeg=round(-Number(parameters.sweepDeg));
  }
  return output;
}

function rotatePoint(point,center,angleDeg){
  const angle=Number(angleDeg)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  const dx=point.x-center.x,dy=point.y-center.y;
  return {x:round(center.x+dx*c-dy*s),y:round(center.y+dx*s+dy*c)};
}

function rotatePrimitive(primitive,center,angleDeg){
  const output=clone(primitive),parameters=parametersOf(output);
  const apply=point=>rotatePoint(validatePoint(point),center,angleDeg);
  if(parameters.start)parameters.start=apply(parameters.start);
  if(parameters.end)parameters.end=apply(parameters.end);
  if(parameters.center)parameters.center=apply(parameters.center);
  if(parameters.origin)parameters.origin=apply(parameters.origin);
  if(Array.isArray(parameters.points))parameters.points=parameters.points.map(apply);
  if(finite(parameters.angleDeg))parameters.angleDeg=round(axis.kind==='vertical'?180-Number(parameters.angleDeg):-Number(parameters.angleDeg));
  for(const key of ['p0','p1','p2','p3'])if(parameters[key])parameters[key]=apply(parameters[key]);
  for(const key of ['angleDeg','startAngleDeg','endAngleDeg'])if(finite(parameters[key]))parameters[key]=round(Number(parameters[key])+Number(angleDeg));
  return output;
}

function validate(type,parameters){
  if(!TYPES.includes(type))throw new Error(`Unsupported Generator type: ${type}`);
  if(!parameters||typeof parameters!=='object')throw new Error('Generator parameters are required.');
  if(['CONCENTRIC_ARC_FIELD','RADIUS_SEQUENCE'].includes(type)){
    const centers=parameters.centers||[parameters.center];
    if(!centers.length)throw new Error(`${type} requires at least one center.`);
    centers.forEach((point,index)=>validatePoint(point,`center ${index}`));
    const radius=parameters.radius||{};
    if(!finite(radius.start)||!finite(radius.step)||!Number.isInteger(radius.count)||radius.count<1)throw new Error('Radius sequence requires finite start/step and positive integer count.');
    if(Number(radius.start)<=0||Number(radius.start)+Number(radius.step)*(radius.count-1)<=0)throw new Error('All generated radii must stay positive.');
  }else if(type==='PARALLEL_PATH_FIELD'){
    if(!Array.isArray(parameters.basePath)||!parameters.basePath.length)throw new Error('ParallelPathField requires basePath primitives.');
    parameters.basePath.forEach(validatePrimitive);
    if(!Array.isArray(parameters.offsets)||!parameters.offsets.length||!parameters.offsets.every(finite))throw new Error('ParallelPathField requires finite offsets.');
  }else if(type==='OFFSET'){
    validatePrimitive(parameters.primitive);
    if(!finite(parameters.distance))throw new Error('Offset requires a finite distance.');
  }else if(type==='ARRAY'){
    if(!Array.isArray(parameters.primitives)||!parameters.primitives.length)throw new Error('Array requires primitives.');
    parameters.primitives.forEach(validatePrimitive);
    if(parameters.mode==='grid'){
      if(!Number.isInteger(parameters.rows)||parameters.rows<1||!Number.isInteger(parameters.columns)||parameters.columns<1)throw new Error('Grid Array requires positive rows and columns.');
    }else if(!Number.isInteger(parameters.count)||parameters.count<1||!finite(parameters.dx)||!finite(parameters.dy)){
      throw new Error('Translation Array requires count, dx and dy.');
    }
  }else if(type==='MIRROR'){
    if(!Array.isArray(parameters.primitives)||!parameters.primitives.length)throw new Error('Mirror requires primitives.');
    parameters.primitives.forEach(validatePrimitive);
    if(!['vertical','horizontal'].includes(parameters.axis?.kind)||!finite(parameters.axis?.value))throw new Error('Mirror requires a finite vertical/horizontal axis.');
  }else if(type==='ROTATION'){
    if(!Array.isArray(parameters.primitives)||!parameters.primitives.length)throw new Error('Rotation requires primitives.');
    parameters.primitives.forEach(validatePrimitive);
    validatePoint(parameters.center,'rotation center');
    if(!Number.isInteger(parameters.count)||parameters.count<1||!finite(parameters.angleStepDeg))throw new Error('Rotation requires count and angleStepDeg.');
  }else if(type==='RECTILINEAR_GRID'){
    if(!Array.isArray(parameters.x)||parameters.x.length<2||!parameters.x.every(finite))throw new Error('RectilinearGrid requires at least two finite x coordinates.');
    if(!Array.isArray(parameters.y)||parameters.y.length<2||!parameters.y.every(finite))throw new Error('RectilinearGrid requires at least two finite y coordinates.');
    if(parameters.selectedCells!==undefined&&!Array.isArray(parameters.selectedCells))throw new Error('RectilinearGrid selectedCells must be an array of [column,row] pairs.');
    for(const cell of parameters.selectedCells||[]){
      if(!Array.isArray(cell)||cell.length!==2||!Number.isInteger(cell[0])||!Number.isInteger(cell[1])||
         cell[0]<0||cell[0]>=parameters.x.length-1||cell[1]<0||cell[1]>=parameters.y.length-1)
        throw new Error('RectilinearGrid selectedCells entries must be in-range [column,row] pairs.');
    }
  }else if(type==='MAZE_PATH'){
    if(!Array.isArray(parameters.points)||parameters.points.length<2)throw new Error('MazePath requires at least two points.');
    parameters.points.forEach((point,index)=>validatePoint(point,`maze point ${index}`));
    if(!finite(parameters.width)||Number(parameters.width)<=0)throw new Error('MazePath requires a positive width.');
  }else if(type==='FRAGMENT_FIELD'){
    if(Array.isArray(parameters.fragments)&&parameters.fragments.length){
      for(const fragment of parameters.fragments){
        if(!Array.isArray(fragment?.points)||fragment.points.length<3)throw new Error('FragmentField fragments each require at least three points.');
        fragment.points.forEach((point,index)=>validatePoint(point,`fragment point ${index}`));
      }
    }else{
      if(!Number.isInteger(parameters.count)||parameters.count<1)throw new Error('FragmentField requires fragments or a positive integer count.');
      validatePoint(parameters.bounds?.min,'fragment bounds min');validatePoint(parameters.bounds?.max,'fragment bounds max');
      if(!finite(parameters.size)||Number(parameters.size)<=0)throw new Error('FragmentField requires a positive size.');
    }
  }else if(type==='STRIPE_FIELD'){
    validatePoint(parameters.origin,'stripe origin');
    if(!Number.isInteger(parameters.count)||parameters.count<1)throw new Error('StripeField requires a positive integer count.');
    if(!finite(parameters.pitch)||!finite(parameters.length)||Number(parameters.length)<=0||!finite(parameters.width)||Number(parameters.width)<=0)
      throw new Error('StripeField requires finite pitch and positive length/width.');
    if(parameters.angleDeg!==undefined&&!finite(parameters.angleDeg))throw new Error('StripeField angleDeg must be finite.');
  }else if(type==='TYPE_BLOCK'){
    if(typeof parameters.text!=='string'||!parameters.text.length)throw new Error('TypeBlock requires non-empty text.');
    validatePoint(parameters.origin,'type origin');
    if(!finite(parameters.fontSize)||Number(parameters.fontSize)<=0)throw new Error('TypeBlock requires a positive fontSize.');
  }
  return true;
}

function reviewEnvelope(type,id,sourceIds,parameters){
  return {
    id,kind:'GENERATOR',generatorType:type,sourceIds:[...new Set(sourceIds)].sort(),
    parameters:clone(parameters),revision:1,
    reviewState:'AUTO_PROPOSED',decisionState:'unresolved',
    recipeEligible:false,formalPromotionBlocked:true,requiresAIReview:true,requiresRescore:true,
    provenance:{
      sourceKind:'semantic-authoring',
      algorithm:'RA Generator Authoring Engine',
      algorithmVersion:VERSION
    }
  };
}

function propose(type,parameters,sourceIds=[]){
  validate(type,parameters);
  const inferred=sourceIds.length?sourceIds:collectSourceIds(parameters);
  return reviewEnvelope(type,stableId(type,inferred,parameters),inferred,parameters);
}

function collectSourceIds(value){
  const ids=[];
  const visit=item=>{
    if(Array.isArray(item))return item.forEach(visit);
    if(!item||typeof item!=='object')return;
    if(item.id&&item.type)ids.push(item.id);
    Object.values(item).forEach(visit);
  };
  visit(value);
  return [...new Set(ids)].sort();
}

function edit(generator,patch){
  if(!generator||generator.kind!=='GENERATOR')throw new Error('Generator proposal is required.');
  const parameters={...clone(generator.parameters),...clone(patch)};
  validate(generator.generatorType,parameters);
  return {
    ...clone(generator),
    parameters,
    revision:Number(generator.revision||1)+1,
    reviewState:'AUTO_PROPOSED',
    decisionState:'unresolved',
    recipeEligible:false,
    formalPromotionBlocked:true,
    requiresAIReview:true,
    requiresRescore:true,
    previousReviewInvalidated:true
  };
}

function tagPrimitive(primitive,generator,index,instance={}){
  return {
    ...clone(primitive),
    id:`${generator.id}-primitive-${String(index+1).padStart(4,'0')}`,
    generatorProvenance:{
      generatorId:generator.id,
      generatorRevision:generator.revision,
      instanceIndex:index,
      ...instance
    },
    formalEligible:false
  };
}

function seededFragments(parameters){
  // Deterministic LCG so expansion/collapse round-trips exactly.
  let state=(Number(parameters.seed||1)>>>0)||1;
  const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const {min,max}=parameters.bounds,size=Number(parameters.size),fragments=[];
  for(let index=0;index<parameters.count;index++){
    const cx=min.x+rand()*(max.x-min.x),cy=min.y+rand()*(max.y-min.y);
    const sides=3+Math.floor(rand()*3),points=[];
    for(let side=0;side<sides;side++){
      const angle=side/sides*Math.PI*2+rand()*0.6,radius=size*(0.5+rand()*0.7);
      points.push({x:round(cx+radius*Math.cos(angle)),y:round(cy+radius*Math.sin(angle))});
    }
    fragments.push({points});
  }
  return fragments;
}

function expand(generator){
  validate(generator.generatorType,generator.parameters);
  const parameters=generator.parameters,primitives=[];
  if(['CONCENTRIC_ARC_FIELD','RADIUS_SEQUENCE'].includes(generator.generatorType)){
    const centers=parameters.centers||[parameters.center],sequence=parameters.radius;
    for(let centerIndex=0;centerIndex<centers.length;centerIndex++)for(let index=0;index<sequence.count;index++){
      const value=round(Number(sequence.start)+Number(sequence.step)*index);
      const type=String(parameters.primitive||'CIRCLE').toUpperCase();
      const primitive={
        type,
        parameters:type==='RING'?{
          center:clone(centers[centerIndex]),
          outerRadius:round(value+Number(parameters.width||0)/2),
          innerRadius:round(Math.max(0,value-Number(parameters.width||0)/2))
        }:{
          center:clone(centers[centerIndex]),
          radius:value,
          ...(type==='ARC'?{
            startAngleDeg:Number(parameters.startAngleDeg??0),
            endAngleDeg:Number(parameters.endAngleDeg??180),
            clockwiseScreen:Boolean(parameters.clockwiseScreen)
          }:{})
        }
      };
      primitives.push(tagPrimitive(primitive,generator,primitives.length,{centerIndex,radiusIndex:index}));
    }
  }else if(generator.generatorType==='PARALLEL_PATH_FIELD'){
    for(let offsetIndex=0;offsetIndex<parameters.offsets.length;offsetIndex++){
      const distance=Number(parameters.offsets[offsetIndex]);
      for(let pathIndex=0;pathIndex<parameters.basePath.length;pathIndex++){
        const value=offsetPrimitive(parameters.basePath[pathIndex],distance);
        primitives.push(tagPrimitive(value,generator,primitives.length,{offsetIndex,pathIndex,distance}));
      }
    }
  }else if(generator.generatorType==='OFFSET'){
    primitives.push(tagPrimitive(offsetPrimitive(parameters.primitive,Number(parameters.distance)),generator,0,{distance:Number(parameters.distance)}));
  }else if(generator.generatorType==='ARRAY'){
    if(parameters.mode==='grid'){
      for(let row=0;row<parameters.rows;row++)for(let column=0;column<parameters.columns;column++)for(const primitive of parameters.primitives){
        const value=translatePrimitive(primitive,column*Number(parameters.dx||0),row*Number(parameters.dy||0));
        primitives.push(tagPrimitive(value,generator,primitives.length,{row,column}));
      }
    }else{
      for(let instance=0;instance<parameters.count;instance++)for(const primitive of parameters.primitives){
        const value=translatePrimitive(primitive,instance*Number(parameters.dx),instance*Number(parameters.dy));
        primitives.push(tagPrimitive(value,generator,primitives.length,{instance}));
      }
    }
  }else if(generator.generatorType==='MIRROR'){
    const source=parameters.includeSource===false?[]:parameters.primitives.map(clone);
    for(const primitive of [...source,...parameters.primitives.map(value=>mirrorPrimitive(value,parameters.axis))]){
      primitives.push(tagPrimitive(primitive,generator,primitives.length,{axis:clone(parameters.axis)}));
    }
  }else if(generator.generatorType==='RECTILINEAR_GRID'){
    const cells=parameters.selectedCells?.length?parameters.selectedCells:
      parameters.y.slice(0,-1).flatMap((_,row)=>parameters.x.slice(0,-1).map((__,column)=>[column,row]));
    for(const [column,row] of cells){
      const x0=Number(parameters.x[column]),x1=Number(parameters.x[column+1]);
      const y0=Number(parameters.y[row]),y1=Number(parameters.y[row+1]);
      primitives.push(tagPrimitive({type:'RECTANGLE',parameters:{
        center:{x:round((x0+x1)/2),y:round((y0+y1)/2)},
        width:round(Math.abs(x1-x0)),height:round(Math.abs(y1-y0)),angleDeg:0}},
        generator,primitives.length,{column,row}));
    }
  }else if(generator.generatorType==='MAZE_PATH'){
    for(let index=0;index<parameters.points.length-1;index++){
      primitives.push(tagPrimitive({type:'LINE_SEGMENT',parameters:{
        start:clone(parameters.points[index]),end:clone(parameters.points[index+1]),
        width:Number(parameters.width)}},generator,primitives.length,{segmentIndex:index}));
    }
  }else if(generator.generatorType==='FRAGMENT_FIELD'){
    const fragments=parameters.fragments?.length?parameters.fragments:seededFragments(parameters);
    fragments.forEach((fragment,index)=>{
      primitives.push(tagPrimitive({type:'POLYGON',parameters:{
        points:clone(fragment.points),...(fragment.fill?{fill:fragment.fill}:{})}},
        generator,primitives.length,{fragmentIndex:index}));
    });
  }else if(generator.generatorType==='STRIPE_FIELD'){
    const angle=Number(parameters.angleDeg||0)*Math.PI/180;
    const ux=Math.cos(angle),uy=Math.sin(angle),nx=-uy,ny=ux;
    for(let index=0;index<parameters.count;index++){
      const ox=Number(parameters.origin.x)+nx*Number(parameters.pitch)*index;
      const oy=Number(parameters.origin.y)+ny*Number(parameters.pitch)*index;
      primitives.push(tagPrimitive({type:'LINE_SEGMENT',parameters:{
        start:{x:round(ox),y:round(oy)},
        end:{x:round(ox+ux*Number(parameters.length)),y:round(oy+uy*Number(parameters.length))},
        width:Number(parameters.width)}},generator,primitives.length,{stripeIndex:index}));
    }
  }else if(generator.generatorType==='TYPE_BLOCK'){
    // Type is stored as parameters only; glyph outlines are not decomposed.
    primitives.push(tagPrimitive({type:'TEXT',parameters:{
      text:parameters.text,origin:clone(parameters.origin),
      fontSize:Number(parameters.fontSize),
      fontFamily:parameters.fontFamily||'Arial, sans-serif',
      letterSpacing:Number(parameters.letterSpacing||0),
      angleDeg:Number(parameters.angleDeg||0)}},generator,0,{}));
  }else if(generator.generatorType==='ROTATION'){
    const center=validatePoint(parameters.center);
    for(let instance=0;instance<parameters.count;instance++)for(const primitive of parameters.primitives){
      const angle=instance*Number(parameters.angleStepDeg);
      primitives.push(tagPrimitive(rotatePrimitive(primitive,center,angle),generator,primitives.length,{instance,angleDeg:angle}));
    }
  }
  const digest=hash(canonical(primitives));
  return {
    kind:'ra-generator-expansion',
    version:VERSION,
    generatorId:generator.id,
    generatorRevision:generator.revision,
    primitiveCount:primitives.length,
    primitives,
    digest,
    formalEligible:false
  };
}

function collapse(generator,expansion){
  if(expansion?.generatorId!==generator?.id||expansion?.generatorRevision!==generator?.revision)throw new Error('Expansion provenance does not match Generator revision.');
  const expected=expand(generator);
  if(expected.digest!==expansion.digest||canonical(expected.primitives)!==canonical(expansion.primitives))throw new Error('Expansion was modified and cannot collapse deterministically.');
  return clone(generator);
}

function comparePrograms(programs){
  if(!Array.isArray(programs)||programs.length<2)throw new Error('Program comparison requires at least two candidates.');
  const ranked=programs.map(program=>{
    if(program.hardGatePassed===false)return {...clone(program),eligible:false,complexityScore:Infinity,rejectionReason:'Hard Gate failed.'};
    const primitiveCount=Number(program.primitiveCount??Infinity);
    const freeParameterCount=Number(program.freeParameterCount??Infinity);
    const sharedParameterCount=Number(program.sharedParameterCount??0);
    const complexityScore=primitiveCount*4+freeParameterCount*2-sharedParameterCount;
    return {...clone(program),eligible:true,complexityScore:round(complexityScore)};
  }).sort((a,b)=>a.complexityScore-b.complexityScore||String(a.id).localeCompare(String(b.id)));
  const selected=ranked.find(program=>program.eligible)||null;
  return {
    selectedId:selected?.id||null,
    ranked,
    reason:selected?'Lowest complexity among Hard-Gate-valid programs.':'No program passed Hard Gate.'
  };
}

function buildDocument(caseId,generators=[],expansions={}){
  const sorted=[...generators].sort((a,b)=>a.id.localeCompare(b.id));
  return {
    kind:'ra-generator-authoring-document',
    version:VERSION,
    caseId,
    generatorCandidates:clone(sorted),
    workingExpansions:clone(expansions),
    summary:{
      generatorCount:sorted.length,
      expandedPrimitiveCount:Object.values(expansions).reduce((sum,value)=>sum+Number(value?.primitiveCount||0),0),
      pendingAIReviewCount:sorted.filter(item=>item.reviewState!=='FORMAL_COMPILED').length,
      formalReadyCount:0
    }
  };
}

return {
  VERSION,TYPES,canonical,stableId,validate,collectSourceIds,propose,edit,
  offsetPrimitive,translatePrimitive,mirrorPrimitive,rotatePrimitive,
  expand,collapse,comparePrograms,buildDocument
};
});
