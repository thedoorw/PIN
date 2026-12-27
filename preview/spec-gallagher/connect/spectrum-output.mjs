const pct=n=>`${(n*100).toFixed(2)}%`;

export function paletteJSON(result) {
  return JSON.stringify({
    schema:result.schema??"t001.spec.palette/v0.1",
    toolCode:"T001",toolName:"SPEC",version:"0.1",
    theme:result.theme,
    palette:result.palette.map(({hex,share,evidence,origin,derived,derivedFrom,derivation,sourceShare,shareBasis})=>({hex,share,evidence,origin,derived,derivedFrom,derivation,sourceShare,shareBasis})),
    sources:result.sources,
    countPlan:result.countPlan??null,
    layers:result.layerTrace??[]
  },null,2);
}

export function paletteCSS(result) {
  const lines=[":root {"];
  result.palette.forEach((color,index)=>{
    const token=String(index+1).padStart(2,"0");
    lines.push(`  --spec-color-${token}: ${color.hex};`);
    lines.push(`  --spec-share-${token}: ${pct(color.share)};`);
    lines.push(`  --spec-origin-${token}: ${color.origin??"source"};`);
  });
  lines.push("}");
  return lines.join("\n");
}

