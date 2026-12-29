import {hexToOklab, oklabToHex, distanceOklab, sortPaletteByHue} from "./color-space.mjs";

const positive=(value,fallback=1)=>Number.isFinite(Number(value))&&Number(value)>0?Number(value):fallback;

function normalizeSource(source) {
  const colors=source.colors.map(c=>({
    ...c,
    hex:String(c.hex).startsWith("#")?String(c.hex).toLowerCase():`#${String(c.hex).toLowerCase()}`,
    lab:hexToOklab(c.hex),
    share:Math.max(0,Number(c.share??1)),
    confidence:Math.max(0,Number(c.confidence??1))
  }));
  const total=colors.reduce((sum,c)=>sum+(Number.isFinite(c.share)?c.share:0),0);
  return colors.map(c=>({...c,share:total>0?c.share/total:1/colors.length}));
}

export function fuseSources(theme,sources,{mergeDistance=0.085}={}) {
  const usable=sources.filter(s=>Array.isArray(s.colors)&&s.colors.length);
  if (!usable.length) throw new AggregateError([], "No color evidence module returned a palette.");
  const authority=usable.map(s=>positive(s.authority,1));
  const authorityTotal=authority.reduce((a,b)=>a+b,0);
  const points=usable.flatMap((source,index)=>normalizeSource(source).map(c=>({
    ...c,sourceId:source.id,sourceLabel:source.label,
    weight:authority[index]/authorityTotal*c.share*c.confidence
  })));
  let weightTotal=points.reduce((n,p)=>n+p.weight,0);
  if (weightTotal<=0) {
    points.forEach(p=>p.weight=1/points.length);
    weightTotal=1;
  }
  const clusters=[];
  for (const p of points) {
    let nearest=null,nearestDistance=Infinity;
    for(const cluster of clusters) {
      const distance=distanceOklab(p.lab,cluster.lab);
      if(distance<nearestDistance){nearest=cluster;nearestDistance=distance;}
    }
    if(nearest&&nearestDistance<=mergeDistance) {
      const oldWeight=nearest.weight,newWeight=oldWeight+p.weight;
      nearest.lab=nearest.lab.map((v,i)=>(v*oldWeight+p.lab[i]*p.weight)/newWeight);
      nearest.weight=newWeight;
      nearest.evidence.push({source:p.sourceId,hex:p.hex,share:p.share,confidence:p.confidence});
    } else clusters.push({lab:[...p.lab],weight:p.weight,evidence:[{source:p.sourceId,hex:p.hex,share:p.share,confidence:p.confidence}]});
  }
  const total=clusters.reduce((n,c)=>n+c.weight,0)||1;
  let palette=sortPaletteByHue(clusters.map(c=>({
    hex:oklabToHex(c.lab),lab:c.lab,share:c.weight/total,evidence:c.evidence,
    origin:c.evidence.length>1?"fused":"source",derived:c.evidence.length>1,derivedFrom:c.evidence.length>1?c.evidence.map(e=>e.hex):[],shareBasis:"source-fusion"
  })));
  if(usable.length===1){
    const source=usable[0];
    palette=normalizeSource(source).map(color=>({
      ...color,
      evidence:[{source:source.id,hex:color.hex,share:color.share,confidence:color.confidence}],
      origin:color.origin??"source",
      derived:false,
      shareBasis:"source-palette"
    }));
  }
  return {schema:"t001.spec.palette/v0.1",toolCode:"T001",toolName:"SPEC",version:"0.1",theme,palette,
    sources:usable.map(s=>({id:s.id,label:s.label,colors:s.colors.length,nativeCount:s.nativeCount??{mode:"variable"}}))};
}

