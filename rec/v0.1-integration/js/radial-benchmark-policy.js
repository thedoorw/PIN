(function(global){
'use strict';
const round=(v,d=6)=>Number.isFinite(v)?+v.toFixed(d):null;
function evaluate(benchmark,image,radial){
 const t=benchmark?.radialTruth;if(!t||!radial)return{status:'NOT_APPLICABLE',checks:[],reasons:[]};
 const checks=[],reasons=[];const add=(name,pass,actual,target)=>{checks.push({name,pass,actual,target});if(!pass)reasons.push(`${name}: ${JSON.stringify(actual)} / ${JSON.stringify(target)}`);};
 if(!t.expectedSubject){const pass=!radial.subjectDetected||radial.subjectConfidence<=(t.maxSubjectConfidence??.48);add('negative-subject-rejection',pass,{detected:radial.subjectDetected,confidence:radial.subjectConfidence},{detected:false,maxConfidence:t.maxSubjectConfidence??.48});return{status:pass?'PASS':'FAIL',checks,reasons,category:t.category};}
 add('subject-detected',!!radial.subjectDetected,radial.subjectDetected,true);
 const ex=[t.centerPx[0]/image.naturalWidth,t.centerPx[1]/image.naturalHeight],ac=radial.center.normalized,centerError=Math.hypot(ex[0]-ac[0],ex[1]-ac[1]);
 const centerTol=t.category==='projective'?.085:t.category==='affine-ellipse'?.075:.065;add('center-normalized-error',centerError<=centerTol,round(centerError),`<=${centerTol}`);
 const expectedRadius=(t.semiMajorPx+t.semiMinorPx)/2/Math.min(image.naturalWidth,image.naturalHeight),actualRadius=radial.outer.radiusNormalized,radiusError=Math.abs(actualRadius-expectedRadius)/Math.max(.001,expectedRadius),radiusTol=(t.category==='projective'||t.category==='offset-uniform-border')?.16:.11;add('outer-radius-relative-error',radiusError<=radiusTol,round(radiusError),`<=${radiusTol}`);
 add('axis-count',radial.radial.axisCount===t.axisCount,radial.radial.axisCount,t.axisCount);
 if(t.category==='affine-ellipse'){
  add('ellipse-evidence',radial.perspective.ellipseRatio>=1.15,radial.perspective.ellipseRatio,'>=1.15');
  add('affine-correction-recommended',!!radial.perspective.applyRecommended,radial.perspective.applyRecommended,true);
  const core=checks.every(c=>c.pass);
  return{status:core?'REVIEW':'FAIL',checks,reasons,category:t.category,metrics:{centerError:round(centerError),radiusError:round(radiusError)},note:'coarse affine rectification only; full planar verification remains unresolved'};
 }
 if(t.category==='projective'){
  const v=radial.perspective.validation||{};
  add('four-point-planar-homography',radial.perspective.fullPlanarHomography===true,radial.perspective.fullPlanarHomography,true);
  add('projective-validation',v.status==='PASS',v.status||'NOT_RUN','PASS');
  add('projective-edge-convergence',(v.projectiveStrengthDeg||0)>=5,v.projectiveStrengthDeg||0,'>=5deg');
  add('post-warp-axis-stability',v.axisStable===true,{raw:v.rawAxisCount,corrected:v.correctedAxisCount,stable:v.axisStable},{stable:true,axisCount:t.axisCount});
  const pass=checks.every(c=>c.pass);
  return{status:pass?'PASS':'FAIL',checks,reasons,category:t.category,metrics:{centerError:round(centerError),radiusError:round(radiusError),projectiveStrengthDeg:v.projectiveStrengthDeg||null,ellipseErrorImprovement:v.ellipseErrorImprovement??null},note:'four-point plane homography accepted only after independent boundary and post-warp radial checks'};
 }
 const pass=checks.every(c=>c.pass);return{status:pass?'PASS':'FAIL',checks,reasons,category:t.category,metrics:{centerError:round(centerError),radiusError:round(radiusError)}};
}
global.ReaderRadialBenchmarkPolicy={evaluate};
})(window);
