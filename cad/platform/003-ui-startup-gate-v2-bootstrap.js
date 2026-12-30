
(()=>{
 const root=document.documentElement,start=performance.now();
 let released=false,failed=false,releasedAt=0,failedAt=0,reason='pending',settling=false,mutationCount=0,stableFramesAtRelease=0,quiescent=false;
 const frame=()=>new Promise(r=>requestAnimationFrame(r));
 const app=()=>document.querySelector('.app');
 let observer=null;
 function ensureObserver(){
  if(observer)return observer;
  observer=new MutationObserver(list=>{mutationCount+=list.length});
  const target=app();if(target)observer.observe(target,{childList:true,subtree:true,attributes:true,characterData:true});
  return observer
 }
 function pipelinePending(){
  const ui=window.__iCAD_UI_PIPELINE_V1__?.state?.();
  const render=window.__iCAD_CORE_V1__?.render?.state?.();
  return !!(ui?.scheduled||ui?.running||render?.pending||render?.depth)
 }
 function readiness(){
  const core=window.__iCAD_CORE_V1__,qa=core?.toolbar?.qa?.();
  const missing=qa?.missingSideIcons||[];
  return{
   core:!!core,iconRegistry:!!window.__iCAD_ICON_REGISTRY_V1__,
   topButtons:qa?.topButtons??document.querySelectorAll('#topbar button').length,
   leftTools:qa?.leftTools??document.querySelectorAll('#leftTools .tool').length,
   rightTools:qa?.rightTools??document.querySelectorAll('#rightTools .tool').length,
   buttonSvg:qa?.buttonSvg??document.querySelectorAll('button svg').length,
   toolSvg:qa?.toolSvg??document.querySelectorAll('.side .tool svg').length,
   missingSideIcons:[...missing],pending:pipelinePending()
  }
 }
 function complete(r){return !!(r.core&&r.iconRegistry&&r.topButtons===15&&r.leftTools===38&&r.rightTools===24&&r.buttonSvg>=81&&r.toolSvg>=62&&!r.missingSideIcons.length&&!r.pending)}
 async function waitForQuiescence(stableNeeded=4,maxFrames=90){
  ensureObserver();let stable=0,last=mutationCount;
  for(let i=0;i<maxFrames;i++){
   await frame();const now=mutationCount,r=readiness();
   if(now===last&&complete(r))stable++;else stable=0;
   last=now;if(stable>=stableNeeded){stableFramesAtRelease=stable;return true}
  }
  stableFramesAtRelease=stable;return false
 }
 async function settle(why='runtime-ready'){
  if(released||failed||settling)return false;settling=true;ensureObserver();
  try{
   try{window.__iCAD_UI_PIPELINE_V1__?.run?.()}catch(e){console.error('[iCAD startup gate UI pipeline]',e)}
   try{window.__iCAD_CORE_V1__?.toolbar?.hydrateAll?.()}catch(e){console.error('[iCAD startup gate hydrate]',e)}
   quiescent=await waitForQuiescence(4,90);
   if(!quiescent)return fail('quiescence-timeout');
   // A final pre-paint frame keeps the reveal atomic: all hidden assembly has settled first.
   await frame();return release(why)
  }finally{settling=false}
 }
 function release(why='manual'){
  if(released||failed)return false;
  const ready=readiness();
  if(!quiescent||!complete(ready))return false;
  released=true;reason=String(why||'ready');releasedAt=performance.now();
  root.classList.remove('icad-ui-starting','icad-ui-startup-failed');root.classList.add('icad-ui-ready');
  try{observer?.disconnect()}catch(e){}
  window.dispatchEvent(new CustomEvent('icad-ui-ready',{detail:{reason,elapsedMs:releasedAt-start,atomic:true,quiescent,stableFrames:stableFramesAtRelease,readiness:ready}}));
  return true
 }
 function fail(why='startup-failed'){
  if(released||failed)return false;
  failed=true;reason=String(why||'startup-failed');failedAt=performance.now();
  root.classList.remove('icad-ui-starting','icad-ui-ready');root.classList.add('icad-ui-startup-failed');
  try{observer?.disconnect()}catch(e){}
  window.dispatchEvent(new CustomEvent('icad-ui-startup-failed',{detail:{reason,elapsedMs:failedAt-start,atomic:true,quiescent:false,stableFrames:stableFramesAtRelease,readiness:readiness()}}));
  return true
 }
 function state(){
  return{version:'iCAD Atomic UI Startup Gate v2.2',released,failed,reason,atomic:true,leakProof:true,quiescent,stableFrames:stableFramesAtRelease,mutationCount,elapsedMs:released?(releasedAt-start):failed?(failedAt-start):(performance.now()-start),starting:root.classList.contains('icad-ui-starting'),ready:root.classList.contains('icad-ui-ready'),failedClass:root.classList.contains('icad-ui-startup-failed'),appVisibility:getComputedStyle(app()||document.body).visibility,appOpacity:getComputedStyle(app()||document.body).opacity,readiness:readiness()}
 }
 const gate=Object.freeze({settle,release,state,readiness});
 window.__iCAD_UI_STARTUP_GATE_V2__=gate;
 window.__iCAD_UI_STARTUP_GATE_V1__=gate; // compatibility alias; v2 is the SSOT.
 setTimeout(()=>{if(!released)settle('safety-timeout')},1800);
})();
