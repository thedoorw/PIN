import { hexToOklab, oklabToHex } from "./spectrum-core.mjs";

const distance2 = (a, b) => a.reduce((sum, value, i) => sum + (value - b[i]) ** 2, 0);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/**
 * Quantize RGBA image pixels into perceptual representative colors.
 * Deterministic weighted k-means in OKLab; no image-generation or network calls.
 * Returns [{hex, share, confidence}] where share is measured pixel occupancy.
 */
export function quantizeRgba(data, { width, height, colors = 5, maxSamples = 12000, iterations = 12 } = {}) {
  if (!data || typeof data.length !== "number" || data.length % 4) throw new TypeError("Expected flat RGBA pixel data.");
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width * height * 4 !== data.length)
    throw new TypeError("Pixel dimensions do not match RGBA data.");
  if (!Number.isInteger(colors) || colors < 1) throw new RangeError("colors must be a positive integer.");

  const total = width * height;
  const stride = Math.max(1, Math.ceil(total / maxSamples));
  const histogram = new Map();
  for (let pixel = 0; pixel < total; pixel += stride) {
    const i = pixel * 4;
    if (data[i + 3] < 128) continue;
    const r = clamp(Math.round(data[i]), 0, 255), g = clamp(Math.round(data[i + 1]), 0, 255), b = clamp(Math.round(data[i + 2]), 0, 255);
    const hex = "#" + [r,g,b].map(v => v.toString(16).padStart(2,"0")).join("");
    const found = histogram.get(hex);
    if (found) found.weight++;
    else histogram.set(hex, { hex, weight: 1, lab: hexToOklab(hex) });
  }
  const points = [...histogram.values()];
  if (!points.length) throw new Error("Image has no visible pixels.");
  const k = Math.min(colors, points.length);
  const centers = [[...points.reduce((best, p) => p.weight > best.weight ? p : best).lab]];
  while (centers.length < k) {
    let farthest = null, score = -1;
    for (const p of points) {
      const nearest = Math.min(...centers.map(c => distance2(p.lab, c)));
      const weighted = nearest * p.weight;
      if (weighted > score) { score = weighted; farthest = p; }
    }
    centers.push([...farthest.lab]);
  }

  let groups;
  for (let step = 0; step < iterations; step++) {
    groups = centers.map(() => ({ weight: 0, sum: [0,0,0] }));
    for (const p of points) {
      let nearest = 0, d = Infinity;
      for (let j = 0; j < centers.length; j++) {
        const next = distance2(p.lab, centers[j]);
        if (next < d) { d = next; nearest = j; }
      }
      const group = groups[nearest];
      group.weight += p.weight;
      for (let c = 0; c < 3; c++) group.sum[c] += p.lab[c] * p.weight;
    }
    for (let j = 0; j < centers.length; j++) {
      if (groups[j].weight) centers[j] = groups[j].sum.map(v => v / groups[j].weight);
    }
  }
  groups = centers.map(() => ({ weight: 0, sum: [0,0,0] }));
  for (const p of points) {
    let nearest = 0, d = Infinity;
    for (let j = 0; j < centers.length; j++) {
      const next = distance2(p.lab, centers[j]);
      if (next < d) { d = next; nearest = j; }
    }
    const group = groups[nearest];
    group.weight += p.weight;
    for (let c = 0; c < 3; c++) group.sum[c] += p.lab[c] * p.weight;
  }
  const sampleCount = groups.reduce((sum, g) => sum + g.weight, 0);
  return groups.filter(g => g.weight).map(g => ({
    hex: oklabToHex(g.sum.map(v => v / g.weight)),
    share: g.weight / sampleCount,
    confidence: 1
  })).sort((a,b) => b.share - a.share);
}
