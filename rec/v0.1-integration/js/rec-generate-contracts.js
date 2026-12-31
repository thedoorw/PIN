(function(root,factory){
'use strict';
const api=factory(root);
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.RECGenerateContracts=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(global){
'use strict';
const C={VERSION:'RECGenerateContracts/0.8.x-dev'};
const STATES=['measured','corrected','inferred','unresolved'];
function clone(v){return v==null?v:JSON.parse(JSON.stringify(v));}
function stable(v){
 if(v===null||typeof v!=='object')return JSON.stringify(v);
 if(Array.isArray(v))return'['+v.map(stable).join(',')+']';
 return'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
}
function hash(v){const s=stable(v);let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return('00000000'+(h>>>0).toString(16)).slice(-8);}
function deepFreeze(v){if(v&&typeof v==='object'&&!Object.isFrozen(v)){Object.freeze(v);for(const x of Object.values(v))deepFreeze(x);}return v;}
function num(v,d=6){return Number.isFinite(Number(v))?+Number(v).toFixed(d):null;}
function evidenceState(o){
 const vals=[o?.evidenceState,o?.readerEvidenceState,o?.readerFittingResult?.evidenceState,o?.evidence?.state,o?.sourceTrace?.evidenceState];
 for(const v of vals){const s=String(v||'').toLowerCase();if(STATES.includes(s))return s;}
 const st=String(o?.readerDecisionStatus||o?.selectionStatus||o?.status||'').toLowerCase();
 return st==='unresolved'?'unresolved':'unknown';
}
function decisionStatus(o){return String(o?.readerDecisionStatus||o?.readerSelectionStatus||o?.selectionStatus||o?.status||'unknown').toLowerCase();}
function eligible(o){const e=evidenceState(o),s=decisionStatus(o);return e!=='unresolved'&&s!=='unresolved'&&s!=='rejected'&&o?.visible!==false;}
function getPoint(v){return Array.isArray(v)?{x:Number(v[0]),y:Number(v[1])}:v&&Number.isFinite(Number(v.x))&&Number.isFinite(Number(v.y))?{x:Number(v.x),y:Number(v.y)}:null;}
function setPoint(target,key,p){if(Array.isArray(target[key]))target[key]=[p.x,p.y];else target[key]={x:p.x,y:p.y};}
function center(o){
 const c=getPoint(o?.center);if(c)return c;
 if(Number.isFinite(Number(o?.x))&&Number.isFinite(Number(o?.y))){return{x:Number(o.x)+(Number(o.width)||0)/2,y:Number(o.y)+(Number(o.height)||0)/2};}
 const a=getPoint(o?.a),b=getPoint(o?.b);if(a&&b)return{x:(a.x+b.x)/2,y:(a.y+b.y)/2};
 const pts=Array.isArray(o?.points)?o.points.map(getPoint).filter(Boolean):[];
 if(pts.length)return{x:pts.reduce((s,p)=>s+p.x,0)/pts.length,y:pts.reduce((s,p)=>s+p.y,0)/pts.length};
 return null;
}
function setCenter(o,p){
 const old=center(o);if(!old)return false;const dx=p.x-old.x,dy=p.y-old.y;
 if(getPoint(o.center)){setPoint(o,'center',p);return true;}
 if(Number.isFinite(Number(o.x))&&Number.isFinite(Number(o.y))){o.x=Number(o.x)+dx;o.y=Number(o.y)+dy;return true;}
 for(const k of ['a','b','m','position']){const q=getPoint(o[k]);if(q)setPoint(o,k,{x:q.x+dx,y:q.y+dy});}
 if(Array.isArray(o.points))o.points=o.points.map(v=>{const q=getPoint(v);return Array.isArray(v)?[q.x+dx,q.y+dy]:{x:q.x+dx,y:q.y+dy};});
 if(Array.isArray(o.contours))for(const c of o.contours||[])if(Array.isArray(c.points))c.points=c.points.map(v=>{const q=getPoint(v);return Array.isArray(v)?[q.x+dx,q.y+dy]:{x:q.x+dx,y:q.y+dy};});
 return true;
}
function radius(o){if(Number.isFinite(Number(o?.radius)))return Number(o.radius);if(Number.isFinite(Number(o?.outerRadius)))return Number(o.outerRadius);if(Number.isFinite(Number(o?.rx))&&Number.isFinite(Number(o?.ry)))return(Math.abs(Number(o.rx))+Math.abs(Number(o.ry)))/2;return null;}
function angle(o){
 const a=getPoint(o?.a),b=getPoint(o?.b);if(a&&b)return Math.atan2(b.y-a.y,b.x-a.x);
 const pts=Array.isArray(o?.points)?o.points.map(getPoint).filter(Boolean):[];if(pts.length>1)return Math.atan2(pts[pts.length-1].y-pts[0].y,pts[pts.length-1].x-pts[0].x);
 return Number.isFinite(Number(o?.rotation))?Number(o.rotation)*Math.PI/180:null;
}
function bbox(o){
 if(Number.isFinite(Number(o?.x))&&Number.isFinite(Number(o?.y))&&Number.isFinite(Number(o?.width))&&Number.isFinite(Number(o?.height)))return{x:Number(o.x),y:Number(o.y),w:Math.abs(Number(o.width)),h:Math.abs(Number(o.height))};
 const c=center(o),r=radius(o);if(c&&r!=null)return{x:c.x-r,y:c.y-r,w:2*r,h:2*r};
 const pts=[];for(const k of ['a','b','m','position']){const p=getPoint(o?.[k]);if(p)pts.push(p);}for(const p of o?.points||[]){const q=getPoint(p);if(q)pts.push(q);}for(const ct of o?.contours||[])for(const p of ct.points||[]){const q=getPoint(p);if(q)pts.push(q);}
 if(!pts.length)return{x:0,y:0,w:0,h:0};const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);return{x:Math.min(...xs),y:Math.min(...ys),w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)};
}
function readPath(obj,path){let p=obj;for(const k of String(path||'').split('.')){if(p==null)return undefined;p=p[k];}return p;}
function writePath(obj,path,value){const keys=String(path||'').split('.');let p=obj;for(let i=0;i<keys.length-1;i++){p[keys[i]]=p[keys[i]]&&typeof p[keys[i]]==='object'?p[keys[i]]:{};p=p[keys[i]];}p[keys[keys.length-1]]=value;return obj;}
function identityInvariantCanonicalPayload(c){return{designSystem:c?.designSystem||{},parameters:(c?.parameters||[]).map(p=>({...p,value:num(p.value),defaultValue:num(p.defaultValue)})),constraints:c?.constraints||[],blockedElements:c?.blockedElements||[]};}
C.STATES=STATES;C.clone=clone;C.stableStringify=stable;C.hash=hash;C.deepFreeze=deepFreeze;C.num=num;C.evidenceState=evidenceState;C.decisionStatus=decisionStatus;C.eligible=eligible;C.getPoint=getPoint;C.center=center;C.setCenter=setCenter;C.radius=radius;C.angle=angle;C.bbox=bbox;C.readPath=readPath;C.writePath=writePath;C.identityInvariantCanonicalPayload=identityInvariantCanonicalPayload;
C.canonicalHash=c=>hash(identityInvariantCanonicalPayload(c));
C.variantHash=v=>hash({parentCanonicalRecipeId:v?.parentCanonicalRecipeId,parameterOverrides:v?.parameterOverrides||{},releasedConstraints:v?.releasedConstraints||[],preservedConstraints:v?.preservedConstraints||[],objects:v?.objects||[],validation:v?.validation||{}});
C.download=function(data,name){if(!global?.document)return false;const b=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name||'rec-generate.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),500);return true;};
return C;
});
