
(()=>{'use strict';
const UI18='iCAD 3.2 R3 UI Polish v18';
const HINT_KEY18='icad.uiHints.v18';
const defaults18={commandPrompt:false,snapText:true,referenceHighlight:false,localSnapGuide:true};
let saved18={};try{saved18=JSON.parse(localStorage.getItem(HINT_KEY18)||'{}')||{}}catch(e){}
const hints18=Object.assign({},defaults18,saved18);
function saveHints18(){try{localStorage.setItem(HINT_KEY18,JSON.stringify(hints18))}catch(e){}}

/* Keep numeric Dynamic Input available; hide only floating command prose by default. */
const updateDynBase18=typeof v31UpdateDyn==='function'?v31UpdateDyn:null;
if(updateDynBase18){
  v31UpdateDyn=function(){
    if(!hints18.commandPrompt){
      if(typeof v31Dyn!=='undefined'&&v31Dyn)v31Dyn.style.display='none';
      if(note)note.style.display='none';
      return;
    }
    if(note)note.style.display='block';
    return updateDynBase18();
  };
}
if(typeof v31Dyn!=='undefined'&&v31Dyn)v31Dyn.style.display='none';
if(note)note.style.display=hints18.commandPrompt?'block':'none';
if(typeof v313State!=='undefined'&&v313State)v313State.dynamicInput=true;

/* A short local reference segment is retained for trial; full target-object hover is suppressed during point acquisition. */
let snapguide18=document.getElementById('snapguideV18');
if(!snapguide18){snapguide18=document.createElement('div');snapguide18.id='snapguideV18';snapguide18.className='snapguide-v18';wrap.appendChild(snapguide18)}
function segments18(){
  const out=[],add=(a,b)=>{if(a&&b)out.push({a,b})};
  for(const o of objects){
    if(typeof isObjectVisible==='function'&&!isObjectVisible(o))continue;
    if(o.type==='line'||o.type==='xline')add(o.a,o.b);
    else if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){
      for(let i=1;i<(o.pts||[]).length;i++)add(o.pts[i-1],o.pts[i]);
      if((o.type==='polygon'||o.closed)&&(o.pts||[]).length>2)add(o.pts[o.pts.length-1],o.pts[0]);
    }else if(o.type==='rect'||o.type==='table'){
      const pts=[o.a,{x:o.b.x,y:o.a.y},o.b,{x:o.a.x,y:o.b.y},o.a];for(let i=1;i<pts.length;i++)add(pts[i-1],pts[i]);
    }
  }
  return out
}
function nearestSegment18(p){
  let best=null,bd=Infinity;
  for(const sg of segments18()){
    const dx=sg.b.x-sg.a.x,dy=sg.b.y-sg.a.y,l2=dx*dx+dy*dy;if(!l2)continue;
    let t=((p.x-sg.a.x)*dx+(p.y-sg.a.y)*dy)/l2;t=Math.max(0,Math.min(1,t));
    const q={x:sg.a.x+t*dx,y:sg.a.y+t*dy},d=dist(p,q);if(d<bd){bd=d;best=sg}
  }
  return best
}
function hideGuide18(){snapguide18.style.display='none'}
function showPerpGuide18(worldPoint,screenPoint){
  if(!hints18.localSnapGuide){hideGuide18();return}
  const sg=nearestSegment18(worldPoint);if(!sg){hideGuide18();return}
  const a=scr(sg.a),b=scr(sg.b),ang=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
  snapguide18.style.left=screenPoint.x+'px';snapguide18.style.top=screenPoint.y+'px';
  snapguide18.style.transform=`translate(-50%,-50%) rotate(${ang}deg)`;snapguide18.style.display='block';
}
const cursorBase18=cursor;
cursor=function(e){
  const g=cursorBase18(e),type=String(snaplabel?.textContent||draftingTransient?.lastResolved?.info?.type||'').toUpperCase(),bits=Number(draftingAppSettings?.autosnapBits??63);
  if(snaplabel)snaplabel.style.display=hints18.snapText&&(bits&2)&&draftingTransient?.lastResolved?.info?'block':'none';
  if(snapmark&&snapmark.style.display!=='none'){
    if(type==='PERP'){
      snapmark.className='snapmark perp dp-perp';snapmark.textContent='';snapmark.style.display=(bits&1)?'block':'none';
      if(bits&1)showPerpGuide18(g,{x:parseFloat(snapmark.style.left)||mouse.x,y:parseFloat(snapmark.style.top)||mouse.y});else hideGuide18();
    }else{
      snapmark.textContent='';snapmark.classList.remove('perp','dp-perp');if(!(bits&1))snapmark.style.display='none';hideGuide18();
    }
  }else hideGuide18();
  return g
};
const hideOverlayBase18=typeof v312HidePointOverlay==='function'?v312HidePointOverlay:null;
if(hideOverlayBase18){v312HidePointOverlay=function(reason='clear',clearTracking=true){hideGuide18();return hideOverlayBase18(reason,clearTracking)}}
wrap.addEventListener('mouseleave',hideGuide18);

/* UI19: Right-title Fullscreen / Clean Screen control and Ctrl+0 behavior removed by user decision. */


function setHint18(key,value){if(!(key in hints18))return false;hints18[key]=!!value;saveHints18();if(key==='commandPrompt')v31UpdateDyn?.();if(key==='snapText'&&!value&&snaplabel)snaplabel.style.display='none';if(key==='localSnapGuide'&&!value)hideGuide18();return true}
window.__iCAD_AUTOSNAP_MAGNET_V01__={
  version:'0.1',config:snapMagnetConfig,gripConfig:gripInteractionConfig,
  state:()=>({raw:cloneObj(snapMagnetState.raw),effective:cloneObj(snapMagnetState.effective),locked:snapMagnetState.locked?{...snapMagnetState.locked}:null,candidateCount:snapMagnetState.candidates.length,reason:snapMagnetState.lastReason,gripHover:modelGripHover?cloneObj(modelGripHover):null,gripActive:!!v31GripSession}),
  clear:reason=>clearSnapMagnet(reason||'qa-clear'),
  candidates:p=>snapCandidateProvider(p),rank:p=>rankSnapCandidates(snapCandidateProvider(p)),resolve:p=>resolveSnapMagnet(p)
};
window.__iCAD_UI_POLISH_V18__={
  version:UI18,hints:hints18,setHint:setHint18,
  state:()=>({cleanScreen:false,commandPrompt:hints18.commandPrompt,snapText:hints18.snapText,referenceHighlight:hints18.referenceHighlight,localSnapGuide:hints18.localSnapGuide,perpMarker:snapmark?.classList.contains('perp')||false,localGuide:snapguide18.style.display})
};
const title18=document.querySelector('.doc-title');if(title18)title18.textContent='iCAD 3.2 R3｜RA Recipe v1.1｜UI18';
const badge18=document.querySelector('.badge');if(badge18)badge18.textContent='3.2: R3 RA1.1 UI18';
document.title='iCAD 3.2 R3 | RA Recipe v1.1 | UI18';
v31UpdateDyn?.();
log(UI18+' ready · PERP symbol only · prompt text defaults off');
})();
