// Synthetic proxy compositions for the seven simple PosterLad test pieces.
// These are NOT the original artworks: each proxy only exercises the same
// geometry family (grid+rings, perspective frames, fragments, stripes,
// maze walls, minimal shapes, type) so contour capture and geometry
// replacement can be measured without publishing original images.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.RECProxyCases = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const circ = (cx, cy, r, n = 72, a0 = 0, a1 = 360) =>
    Array.from({ length: n }, (_, i) => {
      const a = (a0 + (a1 - a0) * i / (n - 1)) * Math.PI / 180;
      return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
    });
  const ring = (cx, cy, ro, ri) => [...circ(cx, cy, ro), ...circ(cx, cy, ri).reverse()];
  const band = (cx, cy, ro, ri, a0, a1) =>
    [...circ(cx, cy, ro, 48, a0, a1), ...circ(cx, cy, ri, 48, a0, a1).reverse()];
  const rect = (x, y, w, h) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
  const frame = (outer, inner) => [...outer, ...[...inner].reverse()];
  const trap = (cx, cy, wTop, wBot, h) => [
    { x: cx - wTop / 2, y: cy - h / 2 }, { x: cx + wTop / 2, y: cy - h / 2 },
    { x: cx + wBot / 2, y: cy + h / 2 }, { x: cx - wBot / 2, y: cy + h / 2 }];
  const shape = (fill, points) => ({ fill, points });

  const cases = [
    { id: 'balanza', name: 'Balanza', family: 'grid cells + concentric rings/arcs',
      shapes: [
        shape('#111111', rect(40, 40, 150, 150)),
        shape('#111111', rect(230, 230, 130, 130)),
        shape('#e8e2d4', ring(115, 115, 62, 48)),
        shape('#e8e2d4', ring(115, 115, 38, 26)),
        shape('#111111', band(295, 115, 78, 62, -90, 90)),
        shape('#111111', band(295, 115, 50, 36, -90, 90)),
        shape('#c8432b', circ(115, 295, 44))
      ] },
    { id: 'perspektiva', name: 'Perspektiva', family: 'perspective trapezoid frames',
      shapes: [0, 1, 2, 3].map(i => shape(i % 2 ? '#c8432b' : '#111111',
        frame(trap(200, 200, 90 + i * 70, 150 + i * 70, 110 + i * 75),
              trap(200, 200, 66 + i * 70, 126 + i * 70, 86 + i * 75)))) },
    { id: 'fragments', name: 'Fragments', family: 'scattered polygon fragments',
      shapes: [
        shape('#111111', [{ x: 60, y: 300 }, { x: 130, y: 90 }, { x: 190, y: 300 }]),
        shape('#c8432b', [{ x: 210, y: 320 }, { x: 300, y: 120 }, { x: 360, y: 320 }, { x: 285, y: 255 }]),
        shape('#2456a6', [{ x: 70, y: 70 }, { x: 170, y: 45 }, { x: 150, y: 130 }, { x: 60, y: 120 }]),
        shape('#e0a100', [{ x: 250, y: 60 }, { x: 350, y: 80 }, { x: 320, y: 150 }])
      ] },
    { id: 'concerto-ii', name: 'Concerto II', family: 'stripes + accent circle/sector',
      shapes: [
        ...[0, 1, 2, 3, 4, 5].map(i => shape('#111111', rect(40, 50 + i * 52, 320, 20))),
        shape('#e8720c', circ(290, 120, 52)),
        shape('#2456a6', [{ x: 110, y: 330 }, ...circ(110, 330, 58, 48, 180, 360)])
      ] },
    { id: 'maze', name: 'Maze', family: 'maze wall segments',
      shapes: [
        shape('#111111', rect(40, 40, 320, 18)), shape('#111111', rect(40, 40, 18, 240)),
        shape('#111111', rect(40, 262, 200, 18)), shape('#111111', rect(222, 120, 18, 160)),
        shape('#111111', rect(110, 110, 190, 18)), shape('#111111', rect(110, 110, 18, 110)),
        shape('#111111', rect(342, 40, 18, 320)), shape('#111111', rect(180, 342, 180, 18)),
        shape('#c8432b', circ(290, 300, 26))
      ] },
    { id: 'nothing', name: 'Nothing', family: 'minimal circle + rectangle',
      shapes: [
        shape('#111111', circ(200, 185, 95)),
        shape('#c8432b', rect(160, 320, 80, 14))
      ] },
    // Arial is drawn as real canvas text in the browser self-test; glyph
    // outlines have no polygon proxy here, so Node measurement skips it.
    { id: 'arial', name: 'Arial', family: 'type glyphs (browser text)', text: 'Arial', shapes: [] }
  ];
  return { SIZE: 400, cases };
});
