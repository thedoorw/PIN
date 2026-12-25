/** SPECTRUM CORE v0.1 — pluggable evidence, deterministic fusion and view templates. */
export class SpectrumCore {
  #modules = new Map();

  register(module) {
    if (!module?.id || typeof module.run !== "function") throw new TypeError("Module needs id and run(theme)");
    if (this.#modules.has(module.id)) throw new Error(`Module already registered: ${module.id}`);
    this.#modules.set(module.id, module);
    return () => this.#modules.delete(module.id);
  }

  listModules() { return [...this.#modules.values()].map(({ id, stage, label }) => ({ id, stage, label })); }

  async generate(theme, options = {}) {
    const results = await Promise.allSettled([...this.#modules.values()]
      .filter(m => m.stage === "evidence")
      .map(async m => ({ id: m.id, label: m.label ?? m.id, authority: m.authority ?? 1, colors: await m.run(theme) })));
    const sources = results.filter(r => r.status === "fulfilled").map(r => r.value);
    if (!sources.length) throw new AggregateError(results.filter(r => r.status === "rejected").map(r => r.reason), "No color evidence module returned a palette");
    const result = fuseSources(theme, sources, options);
    result.moduleErrors = results.filter(r => r.status === "rejected").map(r => String(r.reason?.message ?? r.reason));
    return result;
  }
}

const clamp01 = n => Math.max(0, Math.min(1, n));

export function hexToOklab(hex) {
  const s = hex.replace("#", "");
  if (!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) throw new TypeError(`Invalid HEX color: ${hex}`);
  const full = s.length === 3 ? [...s].map(c => c + c).join("") : s;
  const [r8, g8, b8] = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) / 255);
  const lin = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  const r = lin(r8), g = lin(g8), b = lin(b8);
  const l = Math.cbrt(0.4122214708*r + 0.5363325363*g + 0.0514459929*b);
  const m = Math.cbrt(0.2119034982*r + 0.6806995451*g + 0.1073969566*b);
  const s2 = Math.cbrt(0.0883024619*r + 0.2817188376*g + 0.6299787005*b);
  return [0.2104542553*l + 0.793617785*m - 0.0040720468*s2,
    1.9779984951*l - 2.428592205*m + 0.4505937099*s2,
    0.0259040371*l + 0.7827717662*m - 0.808675766*s2];
}

export function oklabToHex([L, a, b]) {
  const l = (L + 0.3963377774*a + 0.2158037573*b) ** 3;
  const m = (L - 0.1055613458*a - 0.0638541728*b) ** 3;
  const s = (L - 0.0894841775*a - 1.291485548*b) ** 3;
  const channels = [
    4.0767416621*l - 3.3077115913*m + 0.2309699292*s,
    -1.2684380046*l + 2.6097574011*m - 0.3413193965*s,
    -0.0041960863*l - 0.7034186147*m + 1.707614701*s
  ].map(c => {
    c = c <= 0.0031308 ? 12.92*c : 1.055*Math.pow(Math.max(c, 0), 1/2.4)-0.055;
    return Math.round(clamp01(c)*255).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

function normalizeSource(source) {
  const colors = source.colors.map(c => ({
    hex: c.hex.toLowerCase(), lab: hexToOklab(c.hex),
    share: Math.max(0, Number(c.share ?? 1)), confidence: Math.max(0, Number(c.confidence ?? 1))
  }));
  const total = colors.reduce((sum, c) => sum + c.share, 0) || 1;
  return colors.map(c => ({ ...c, share: c.share / total }));
}

/** Equal source authority by default; within-source shares retain model proportions.
 * Nearby colors are fused by weighted OKLab centroid, then ordered around hue. */
export function fuseSources(theme, sources, { mergeDistance = 0.085 } = {}) {
  const usable = sources.filter(s => Array.isArray(s.colors) && s.colors.length);
  const authorityTotal = usable.reduce((n, s) => n + Math.max(0, s.authority), 0) || 1;
  const points = usable.flatMap(source => normalizeSource(source).map(c => ({
    ...c, sourceId: source.id, sourceLabel: source.label,
    weight: Math.max(0, source.authority) / authorityTotal * c.share * c.confidence
  })));
  const clusters = [];
  for (const p of points) {
    let nearest = null, nearestDistance = Infinity;
    for (const cluster of clusters) {
      const d = Math.hypot(...p.lab.map((v, i) => v - cluster.lab[i]));
      if (d < nearestDistance) { nearest = cluster; nearestDistance = d; }
    }
    if (nearest && nearestDistance <= mergeDistance) {
      const nw = nearest.weight + p.weight;
      nearest.lab = nearest.lab.map((v, i) => (v*nearest.weight + p.lab[i]*p.weight) / nw);
      nearest.weight = nw;
      nearest.evidence.push({ source: p.sourceId, hex: p.hex, share: p.share });
    } else clusters.push({ lab: [...p.lab], weight: p.weight, evidence: [{ source: p.sourceId, hex: p.hex, share: p.share }] });
  }
  const sum = clusters.reduce((n, c) => n + c.weight, 0) || 1;
  const palette = clusters.map(c => ({
    hex: oklabToHex(c.lab), share: c.weight / sum, lab: c.lab,
    evidence: c.evidence
  }));
  palette.sort((x, y) => {
    const hx = Math.atan2(x.lab[2], x.lab[1]), hy = Math.atan2(y.lab[2], y.lab[1]);
    return hx - hy || x.lab[0] - y.lab[0];
  });
  return { version: "0.1", theme, palette, sources: usable.map(s => ({ id: s.id, label: s.label, colors: s.colors.length })) };
}
