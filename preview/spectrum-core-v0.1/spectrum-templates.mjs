function colorName(hex,index) { return `色彩 ${String(index+1).padStart(2,"0")} · ${hex}`; }

export function renderPalette(container,palette,template="band",doc=container.ownerDocument) {
  container.replaceChildren();
  if(template==="band") {
    const band=doc.createElement("div");
    band.className="band";
    band.setAttribute("role","img");
    band.setAttribute("aria-label",`色彩光譜，共 ${palette.length} 色`);
    for(const [index,color] of palette.entries()) {
      const segment=doc.createElement("span");
      segment.style.flex=`${color.share} 1 0`;
      segment.style.backgroundColor=color.hex;
      segment.title=`${color.hex} · ${(color.share*100).toFixed(1)}%`;
      segment.setAttribute("aria-label",colorName(color.hex,index));
      band.append(segment);
    }
    container.append(band);
    return;
  }
  if(template==="cards") {
    const cards=doc.createElement("div");
    cards.className="cards";
    for(const [index,color] of palette.entries()) {
      const card=doc.createElement("article");
      card.className="card";
      card.style.backgroundColor=color.hex;
      card.setAttribute("aria-label",colorName(color.hex,index));
      const code=doc.createElement("b");
      code.textContent=color.hex;
      const share=doc.createElement("small");
      share.textContent=`${(color.share*100).toFixed(1)}%`;
      card.append(code,share);
      cards.append(card);
    }
    container.append(cards);
    return;
  }
  throw new RangeError(`Unknown view template: ${template}`);
}

