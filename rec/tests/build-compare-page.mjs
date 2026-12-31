import {createRequire} from 'module';
import {execFileSync} from 'child_process';
import {writeFileSync,readdirSync} from 'fs';
const req=createRequire(import.meta.url);
const base='/home/hatch/workspace/REC/v0.1-integration/js/';
globalThis.RECGeometry=req(base+'rec-current-geometry.js');
globalThis.RECLayerComponents=req(base+'rec-current-layer.js');
globalThis.RECComposition=req(base+'rec-current-composition.js');
globalThis.RECAIOcclusion=req(base+'rec-ai-occlusion.js');
const Adapter=req(base+'rec-engine-adapter.js');
const State=req(base+'analysis-state.js');
const G=globalThis.RECGeometry;
const TYPE_COLOR={CIRCLE:'#c0392b',ELLIPSE:'#e67e22',RECTANGLE:'#2471a3',
 ROUNDED_RECTANGLE:'#2e86c1',RING:'#8e44ad',ARC_BAND:'#16a085',
 ARC_SECTOR:'#1abc9c',LINE_SEGMENT:'#7d6608',STROKE_PATH:'#b7950b',
 POLYGON:'#616a6b',FREEFORM:'#aab7b8'};
const PL=readdirSync('v0.1-integration/regression-data/posterlad-75')
 .filter(f=>f.endsWith('.webp')).sort().map(f=>({
  designer:'PosterLad',site:'https://posterlad.com/collections/open-edition',
  title:f.replace(/^PL-\d+_/,'').replace(/\.webp$/,'').replace(/-/g,' '),
  file:'v0.1-integration/regression-data/posterlad-75/'+f}));
const PIECES=[...PL,
 {designer:'Tony Sjöman',site:'https://tonysjoman.com/',title:'48×48 Wood（裁切）',file:'research-data/crops/TS-01-circle-panel.jpg'},
 {designer:'Tony Sjöman',site:'https://tonysjoman.com/',title:'60×60 NYC（裁切）',file:'research-data/crops/TS-02-painting.jpg'},
 {designer:'Tony Sjöman',site:'https://tonysjoman.com/',title:'Amex Card（裁切）',file:'research-data/crops/TS-04-amex-card.jpg'},
 {designer:'Tony Sjöman',site:'https://tonysjoman.com/',title:'Hoboken Mural（裁切）',file:'research-data/crops/TS-06-hoboken-mural.jpg'},
 {designer:'Evan Hecox',site:'https://www.evanhecox.com/home-1',title:'Poster（裁切）',file:'research-data/crops/EH-01-poster.jpg'},
 {designer:'Evan Hecox',site:'https://www.evanhecox.com/home-1',title:'Poster II（裁切）',file:'research-data/crops/EH-02-poster.jpg'},
 {designer:'Evan Hecox',site:'https://www.evanhecox.com/home-1',title:'Borough（裁切）',file:'research-data/crops/EH-03-borough.jpg'},
 {designer:'Evan Hecox',site:'https://www.evanhecox.com/home-1',title:'Santurce（裁切）',file:'research-data/crops/EH-04-santurce.jpg'},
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
let cards='',lastDesigner='';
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
 if(p.designer!==lastDesigner){if(lastDesigner)cards+='</div>';cards+=`<h2 class="group">${p.designer} <a href="${p.site}" target="_blank" rel="noopener">官網 ↗</a></h2><div class="wall">`;lastDesigner=p.designer;}
 cards+=`<button class="cell" data-title="${p.designer} — ${p.title}"
  data-stats="IoU ${state.primitives.metrics.meanIou.value}｜語意取代 ${state.primitives.metrics.replacedCount.value}/${count}｜像素 ${state.difference.pixelAgreement}｜重組 ${state.difference.recompositeAgreement}｜產生場 ${fields}｜${Object.entries(types).map(([k,v])=>k+'×'+v).join('、')}">
 <span class="pair"><svg viewBox="0 0 ${width} ${height}">${decomp}</svg><svg viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#fff"/>${repro}</svg></span>
 <span class="cap">${p.title} · ${state.primitives.metrics.meanIou.value}</span></button>\n`;
 console.log(p.designer,p.title,state.primitives.metrics.meanIou.value);
}
cards+='</div>';
const html=`<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>REC 三位設計師 分解→重現索引牆</title>
<style>body{font-family:system-ui,sans-serif;margin:20px;background:#f7f7f5;color:#222}
.group{margin:28px 0 10px}.group a{font-size:14px}
.wall{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px;align-items:start}
.cell{background:#fff;border:1px solid #ddd;border-radius:8px;padding:6px;cursor:pointer;text-align:center;aspect-ratio:4/3.4;display:flex;flex-direction:column}
.cell:hover{border-color:#999}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:2px;flex:1;min-height:0}
.pair svg{width:100%;height:100%;background:#fff;display:block}
.cap{display:block;font-size:11px;color:#555;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
dialog{border:1px solid #ccc;border-radius:12px;max-width:min(920px,94vw);padding:20px}
dialog .pair svg{height:auto;max-height:62vh}
dialog::backdrop{background:rgba(0,0,0,.45)}
.stats{font-size:14px;line-height:1.7}</style></head><body>
<h1>REC 三位設計師 分解→重現索引牆</h1>
<p>一件一格，左分解（型別描邊）右重現（參數重建），點開放大看數字。
原圖不公開散布，請點設計師官網對照。PosterLad 75 件、Tony Sjöman 4 件、
Evan Hecox 4 件，本機量測 2026-12-31。</p>
${cards}
<dialog id="dlg"><h2 id="dlg-title"></h2><div class="pair" id="dlg-pair"></div>
<p class="stats" id="dlg-stats"></p>
<form method="dialog"><button>關閉</button></form></dialog>
<script>
const dlg=document.getElementById('dlg');
document.querySelectorAll('.cell').forEach(c=>c.addEventListener('click',()=>{
 document.getElementById('dlg-title').textContent=c.dataset.title;
 document.getElementById('dlg-stats').textContent=c.dataset.stats;
 const pair=document.getElementById('dlg-pair');pair.innerHTML='';
 c.querySelectorAll('svg').forEach(s=>pair.appendChild(s.cloneNode(true)));
 dlg.showModal();
}));
</script></body></html>`;
writeFileSync('v0.1-integration/compare.html',html);
console.log('bytes',html.length,'pieces',PIECES.length);
