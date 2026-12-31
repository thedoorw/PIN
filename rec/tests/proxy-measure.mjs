// Measure geometry replacement per proxy piece (Node simulation):
// ground-truth proxy polygons are pixel-quantized (rounded to the 400px
// grid) to approximate raster + VTracer contour error, then classified.
// Browser self-test (rec/selftest/) measures the true VTracer end-to-end.
import { createRequire } from 'module';
import { writeFileSync, mkdirSync } from 'fs';
const require = createRequire(import.meta.url);
const G = require('../preview/rec/runtime/geometry_replacement_engine.js');
const Gen = require('../preview/rec/runtime/generator_authoring_engine.js');
const { cases } = require('../preview/rec/selftest/proxy-cases.js');

mkdirSync(new URL('../posterlad-archive/cases/', import.meta.url), { recursive: true });
const rows = [];
for (const c of cases) {
  if (!c.shapes.length) {
    rows.push({ id: c.id, name: c.name, note: 'browser-only (canvas text glyphs)' });
    continue;
  }
  const contours = c.shapes.map(s => ({
    fill: s.fill,
    points: s.points.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }))
  }));
  const result = G.replaceContours(contours);
  const record = {
    id: c.id, name: c.name, family: c.family, proxy: 'synthetic, not the original artwork',
    measurement: 'Node: pixel-quantized proxy polygons -> classifyContour mask IoU',
    summary: result.summary,
    shapes: result.shapes.map(s => ({ id: s.id, fill: s.fill, type: s.type, iou: s.iou,
      replaced: s.replaced, parameters: s.parameters }))
  };
  writeFileSync(new URL(`../posterlad-archive/cases/${c.id}.json`, import.meta.url),
    JSON.stringify(record, null, 2));
  rows.push({ id: c.id, name: c.name, ...result.summary });
  console.log(c.name.padEnd(12), 'shapes', result.summary.shapeCount,
    'replaced', `${result.summary.replacedCount}/${result.summary.shapeCount}`,
    'wIoU', result.summary.areaWeightedIoU, JSON.stringify(result.summary.typeCounts));
}

// Generator expansion checks tied to the same pieces.
const genChecks = [
  ['RECTILINEAR_GRID', { x: [40, 190, 360], y: [40, 190, 360], selectedCells: [[0, 0], [1, 1]] }],
  ['MAZE_PATH', { points: [{ x: 40, y: 49 }, { x: 351, y: 49 }, { x: 351, y: 351 }], width: 18 }],
  ['FRAGMENT_FIELD', { seed: 7, count: 4, bounds: { min: { x: 40, y: 40 }, max: { x: 360, y: 360 } }, size: 60 }],
  ['STRIPE_FIELD', { origin: { x: 40, y: 60 }, count: 6, pitch: 52, length: 320, width: 20, angleDeg: 0 }],
  ['TYPE_BLOCK', { text: 'Arial', origin: { x: 60, y: 240 }, fontSize: 120 }]
].map(([type, params]) => {
  const g = Gen.propose(type, params);
  const e = Gen.expand(g);
  return { type, primitives: e.primitiveCount, collapseOk: Gen.collapse(g, e).id === g.id };
});
console.log('generators', JSON.stringify(genChecks));
writeFileSync(new URL('../posterlad-archive/cases/summary-node.json', import.meta.url),
  JSON.stringify({ rows, genChecks }, null, 2));
