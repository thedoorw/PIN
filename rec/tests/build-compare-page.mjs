import {createRequire} from 'module';
import {execFileSync} from 'child_process';
import {writeFileSync} from 'fs';
const req=createRequire(import.meta.url);
const base='/home/hatch/workspace/REC/v0.1-integration/js/';
globalThis.RECGeometry=req(base+'rec-current-geometry.js');
globalThis.RECLayerComponents=req(base+'rec-current-layer.js');
globalThis.RECComposition=req(base+'rec-current-composition.js');
const Adapter=req(base+'rec-engine-adapter.js');
const State=req(base+'analysis-state.js');
const G=globalThis.RECGeometry;
const TYPE_COLOR={CIRCLE:'#c0392b',ELLIPSE:'#e67e22',RECTANGLE:'#2471a3',
 ROUNDED_RECTANGLE:'#2e86c1',RING:'#8e44ad',ARC_BAND:'#16a085',
 ARC_SECTOR:'#1abc9c',LINE_SEGMENT:'#7d6608',STROKE_PATH:'#b7950b',
 POLYGON:'#616a6b',FREEFORM:'#aab7b8'};
const PIECES=[
 {designer:'PosterLad',site:'https://posterlad.com/collections/open-edition',
  title:'Basics',file:'v0.1-integration/regression-data/posterlad-75/PL-050_Basics.webp'},
 {designer:'PosterLad',site:'https://posterlad.com/collections/open-edition',
  title:'United',file:'v0.1-integration/regression-data/posterlad-75/PL-055_United.webp'},
 {designer:'PosterLad',site:'https://posterlad.com/collections/open-edition',
  title:'Fortuna',file:'v0.1-integration/regression-data/posterlad-75/PL-034_Fortuna.webp'},
 {designer:'Tony Sjöman',site:'https://tonysjoman.com/',
  title:'48×48 Wood 2017（面板裁切）',file:'research-data/crops/TS-01-circle-panel.jpg'},
 {designer:'Tony Sjöman',site:'https://tonysjoman.com/',
  title:'60×60 NYC 2018（裁切）',file:'research-data/crops/TS-02-painting.jpg'},
 {designer:'Tony Sjöman',site:'https://tonysjoman.com/',
  title:'Amex Card 2019（裁切）',file:'research-data/crops/TS-04-amex-card.jpg'},
 {designer:'Evan Hecox',site:'https://www.evanhecox.com/home-1',
  title:'Poster（裁切）',file:'research-data/crops/EH-01-poster.jpg'},
 {designer:'Evan Hecox',site:'https://www.evanhecox.com/home-1',
  title:'Borough（裁切）',file:'research-data/crops/EH-03-borough.jpg'},
 {designer:'Evan Hecox',site:'https://www.evanhecox.com/home-1',
  title:'Santurce（裁切）',file:'research-data/crops/EH-04-santurce.jpg'},
];
function analyze(file){
 const env={...process.env,REC_TEXTURE_MASK:'auto'};
 const out=execFileSync('python3',['tests/extract-contours.py',file],
  {maxBuffer:64*1024*1024,env}).toString();
 const {contours,width,height}=JSON.parse(out);
 const filtered=contours.filter(x=>{
  const xs=x.points.map(p=>p.x),ys=x.points.map(p=>p.y);
  const tb=Math.min(...xs)<=1||Math.min(...ys)<=1||
   Math.max(...xs)>=width-2||Math.max(...ys)>=height-2;
  return !(tb&&x.area>0.15*width*height);});
 const state=State.create();State.begin(state,{name:file});
 Adapter.analyzeContours(state,filtered.map((x,i)=>({id:'c'+i,...x})),{width,height});
 return {state,width,height,count:filtered.length};
}
let cards='';
for(const p of PIECES){
 const {state,width,height,count}=analyze(p.file);
 const shapes=state.primitives.shapes;
 const repro=shapes.map(s=>G.shapeToSvg(s)).join('');
 const decomp=shapes.map(s=>G.shapeToSvg(s)
  .replace(/fill="[^"]*"/g,`fill="none" stroke="${TYPE_COLOR[s.type]||'#333'}" stroke-width="1.5"`)).join('');
 const types={};for(const s of shapes)types[s.type]=(types[s.type]||0)+1;
 const g=state.grammar.posterlad||{};
 const fields=(state.grammar.metrics.fieldCount.value||0)+
  (g.typeBlocks?.length||0)+(g.massingFields?.length||0)+(g.glyphFields?.length||0);
 cards+=`<section class="card"><h2>${p.designer} — ${p.title}</h2>
<p><a href="${p.site}" target="_blank" rel="noopener">原圖見設計師官網 ↗</a></p>
<div class="pair">
<figure><svg viewBox="0 0 ${width} ${height}">${decomp}</svg><figcaption>分解（依形狀型別描邊）</figcaption></figure>
<figure><svg viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#fff"/>${repro}</svg><figcaption>重現（參數重建）</figcaption></figure>
</div>
<table>
<tr><th>IoU</th><td>${state.primitives.metrics.meanIou.value}</td>
<th>語意取代</th><td>${state.primitives.metrics.replacedCount.value}/${count}</td></tr>
<tr><th>像素 agreement</th><td>${state.difference.pixelAgreement}</td>
<th>重組 agreement</th><td>${state.difference.recompositeAgreement}</td></tr>
<tr><th>產生場</th><td>${fields}</td>
<th>形狀型別</th><td>${Object.entries(types).map(([k,v])=>k+'×'+v).join('、')}</td></tr>
</table></section>\n`;
 console.log(p.designer,p.title,'iou',state.primitives.metrics.meanIou.value);
}
const html=`<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>REC 三位設計師 分解→重現對照</title>
<style>body{font-family:system-ui,sans-serif;margin:24px;background:#f7f7f5;color:#222}
.card{background:#fff;border:1px solid #ddd;border-radius:12px;padding:16px;margin:0 0 20px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:16px}
figure{margin:0}svg{width:100%;height:auto;border:1px solid #eee;background:#fff}
figcaption{text-align:center;color:#666;font-size:13px;margin-top:6px}
table{border-collapse:collapse;margin-top:12px}th,td{border:1px solid #eee;padding:6px 10px;text-align:left;font-size:14px}
@media(max-width:640px){.pair{grid-template-columns:1fr}}</style></head><body>
<h1>REC 三位設計師 分解→重現對照</h1>
<p>原圖不公開散布，請點各卡連結至設計師官網對照。分解圖依形狀型別描邊；
重現圖由 REC 參數重建。數字為本機量測（2026-12-31）。</p>
${cards}</body></html>`;
writeFileSync('v0.1-integration/compare.html',html);
console.log('bytes',html.length);
