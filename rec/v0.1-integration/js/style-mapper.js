(function(global){
'use strict';
const S={};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const round=v=>Number.isFinite(v)?+v.toFixed(4):null;
const geoMap={
 'circle':'circle','ellipse':'circle','circle-ring':'concentric_circle','capsule':'capsule','capsule-ring':'capsule','rectangle':'rectangle_block','rounded-rectangle':'rectangle_block','u-stroke':'arc_window','inverted-u-stroke':'arc_window','compound-arch':'arc_window','wave-ribbon':'wave_ribbon','wave-ribbon-path':'wave_ribbon'
};
function hexRgb(hex){const s=(hex||'').replace('#','');if(s.length!==6)return[0,0,0];return[parseInt(s.slice(0,2),16),parseInt(s.slice(2,4),16),parseInt(s.slice(4,6),16)];}
function dist(a,b){return Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);}
function paletteScore(colors,preset){if(!colors.length)return 0;const p=[preset.background,...preset.colors].map(hexRgb);let sum=0;for(const c of colors){const rgb=hexRgb(c);sum+=Math.min(...p.map(x=>dist(rgb,x)));}return clamp(1-(sum/colors.length)/155,0,1);}
S.map=function(seg,fit,design,profile=global.POSTERLAD_STYLE_PROFILE){
  profile=profile||{vocabulary:{},paletteDefinitions:[]};
  const unitMappings=fit.models.map(m=>{const candidate=geoMap[m.geometryType]||((m.semanticClass==='simple-contour')?'rectangle_block':null),confidence=clamp((m.fitConfidence||.4)*(candidate?1:.55),0,1);return{objectId:m.id,geometryType:m.geometryType,candidate,source:'reader+style-profile',method:candidate?'geometry-crosswalk':'no-strong-crosswalk',confidence:round(confidence),status:candidate&&confidence>=.72?'inferred':candidate?'candidate':'unresolved'};});
  const compositionMappings=(design.compositionCandidates||[]).map(c=>({...c,source:'design-analyzer+posterlad-style-profile',method:`${c.method}+grammar-vocabulary`,status:c.confidence>=.72?'inferred':'candidate'}));
  const counts={};for(const u of unitMappings)if(u.candidate)counts[u.candidate]=(counts[u.candidate]||0)+1;
  const motifs=[];function add(id,score,method){motifs.push({id,confidence:round(clamp(score,0,1)),source:'style-mapper',method,status:score>=.72?'inferred':'candidate'});}
  if((counts.concentric_circle||0)>=1)add('TARGET_DOT',.58+Math.min(.3,(counts.concentric_circle||0)*.1),'concentric-circle-count');
  if((counts.arc_window||0)>=1)add('ARC_WINDOW',.58+Math.min(.28,(counts.arc_window||0)*.1),'arch-unit-count');
  if((counts.capsule||0)>=3)add('CAPSULE_BURST',.58+Math.min(.25,(counts.capsule||0)*.04),'capsule-count');
  if((design.repetitions||[]).some(r=>['rectangle','thick_bar'].includes(r.type)))add('RHYTHM_BARS',.62,'repeated-elongated-units');
  if((counts.circle||0)>=3)add('CIRCLE_STACK',.55+Math.min(.25,(counts.circle||0)*.04),'circle-count');
  motifs.sort((a,b)=>b.confidence-a.confidence);
  const visibleColors=seg.clusters.filter(c=>!c.isBackgroundLike&&c.pixelCount>0).map(c=>c.hex),paletteMappings=(profile.paletteDefinitions||[]).map(p=>({id:p.id,confidence:round(paletteScore(visibleColors,p)),source:'reader-color+style-profile',method:'nearest-preset-color-distance',status:'candidate'})).sort((a,b)=>b.confidence-a.confidence).slice(0,3);if(paletteMappings[0]?.confidence>=.76)paletteMappings[0].status='inferred';
  const compositionConfidence=compositionMappings[0]?.confidence||0,unitConfidence=unitMappings.length?unitMappings.reduce((a,u)=>a+u.confidence,0)/unitMappings.length:0,paletteConfidence=paletteMappings[0]?.confidence||0,styleConfidence=clamp(compositionConfidence*.35+unitConfidence*.45+paletteConfidence*.2,0,1);
  return{
    styleProfileCandidates:[{styleProfileId:profile.styleProfileId||'posterlad-complete-v1.0',name:profile.identity?.name||'PosterLad',source:'configured-style-profile',method:'explicit-profile-selection',confidence:1,status:'selected'}],
    compositionMappings,
    unitMappings,
    motifMappings:motifs,
    paletteMappings,
    styleConfidence:round(styleConfidence),
    status:styleConfidence>=.75?'inferred':'candidate',
    limitations:['Style mapping is a soft prior and cannot override geometry evidence.','Similarity does not establish authorship.','Motif and composition candidates require review before formal Recipe use.'],
    claims:[
      {value:{topComposition:compositionMappings[0]?.id||null},source:'style-mapper',method:'design-candidate-crosswalk',confidence:round(compositionConfidence),status:compositionConfidence>=.72?'inferred':'candidate'},
      {value:{mappedUnits:unitMappings.filter(x=>x.candidate).length,totalUnits:unitMappings.length},source:'style-mapper',method:'geometry-vocabulary-crosswalk',confidence:round(unitConfidence),status:unitConfidence>=.72?'inferred':'candidate'},
      {value:{topPalette:paletteMappings[0]?.id||null},source:'style-mapper',method:'nearest-preset-color-distance',confidence:round(paletteConfidence),status:paletteConfidence>=.76?'inferred':'candidate'}
    ]
  };
};
global.ReaderStyleMapper=S;
})(window);
