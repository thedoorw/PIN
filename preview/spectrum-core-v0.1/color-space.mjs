const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
export { clamp };

export function hexToOklab(hex) {
  const s = String(hex).replace("#", "");
  if (!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) throw new TypeError(`Invalid HEX color: ${hex}`);
  const full = s.length === 3 ? [...s].map(c => c + c).join("") : s;
  const [r8,g8,b8] = [0,2,4].map(i => parseInt(full.slice(i,i+2),16)/255);
  const lin = c => c <= 0.04045 ? c/12.92 : ((c+0.055)/1.055)**2.4;
  const r=lin(r8),g=lin(g8),b=lin(b8);
  const l=Math.cbrt(0.4122214708*r+0.5363325363*g+0.0514459929*b);
  const m=Math.cbrt(0.2119034982*r+0.6806995451*g+0.1073969566*b);
  const s2=Math.cbrt(0.0883024619*r+0.2817188376*g+0.6299787005*b);
  return [0.2104542553*l+0.793617785*m-0.0040720468*s2,
    1.9779984951*l-2.428592205*m+0.4505937099*s2,
    0.0259040371*l+0.7827717662*m-0.808675766*s2];
}

export function oklabToHex([L,a,b]) {
  const l=(L+0.3963377774*a+0.2158037573*b)**3;
  const m=(L-0.1055613458*a-0.0638541728*b)**3;
  const s=(L-0.0894841775*a-1.291485548*b)**3;
  const channels=[
    4.0767416621*l-3.3077115913*m+0.2309699292*s,
    -1.2684380046*l+2.6097574011*m-0.3413193965*s,
    -0.0041960863*l-0.7034186147*m+1.707614701*s
  ].map(c=>{
    c=c<=0.0031308?12.92*c:1.055*Math.pow(Math.max(c,0),1/2.4)-0.055;
    return Math.round(clamp(c)*255).toString(16).padStart(2,"0");
  });
  return `#${channels.join("")}`;
}

export const distanceOklab = (a,b) => Math.hypot(...a.map((v,i)=>v-b[i]));

export function normalizePalette(palette) {
  if (!Array.isArray(palette) || !palette.length) throw new TypeError("A palette layer must return at least one color.");
  const normalized=palette.map(color=>{
    const hex=String(color.hex).startsWith("#")?String(color.hex).toLowerCase():`#${String(color.hex).toLowerCase()}`;
    const lab=hexToOklab(hex);
    const share=Number(color.share);
    if (!Number.isFinite(share) || share<0) throw new TypeError(`Invalid share for ${hex}`);
    return {...color,hex,lab,share,evidence:Array.isArray(color.evidence)?color.evidence:[]};
  });
  const total=normalized.reduce((sum,c)=>sum+c.share,0);
  if (total<=0) normalized.forEach(c=>c.share=1/normalized.length);
  else normalized.forEach(c=>c.share/=total);
  return normalized;
}

export function sortPaletteByHue(palette) {
  return [...palette].sort((x,y)=>{
    const hx=Math.atan2(x.lab?.[2]??hexToOklab(x.hex)[2],x.lab?.[1]??hexToOklab(x.hex)[1]);
    const hy=Math.atan2(y.lab?.[2]??hexToOklab(y.hex)[2],y.lab?.[1]??hexToOklab(y.hex)[1]);
    return hx-hy || (x.lab?.[0]??hexToOklab(x.hex)[0])-(y.lab?.[0]??hexToOklab(y.hex)[0]);
  });
}

