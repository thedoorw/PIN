// AI occlusion reasoning: for FREEFORM/low-confidence shapes, generate
// complete-shape hypotheses (ellipse/circle/rect), subtract occluding
// neighbors, score visible-region IoU, adjudicate, write back rule log.
(function (global) {
  'use strict';
  function geometry() { return global.RECGeometry; }
  const maskCache = new WeakMap();
  function visibleIoU(targetPts, hypothesis, occluders, resolution = 96) {
    const G = geometry();
    let perRes = maskCache.get(targetPts);
    if (!perRes) { perRes = {}; maskCache.set(targetPts, perRes); }
    if (!perRes[resolution]) perRes[resolution] = G.buildMask(targetPts, resolution, []);
    const mask = perRes[resolution];
    let inter = 0, union = 0;
    const nx = mask.nx, ny = mask.ny;
    for (let row = 0; row < ny; row++) {
      const y = mask.minY + (row + 0.5) * (mask.h / ny);
      for (let col = 0; col < nx; col++) {
        const x = mask.minX + (col + 0.5) * (mask.w / nx);
        const a = mask.mask[row * nx + col] === 1;
        let b;
        const hp = hypothesis.parameters;
        if (hypothesis.type === 'ELLIPSE') {
          const ang = (hp.angleDeg || 0) * Math.PI / 180;
          const dx = x - hp.center.x, dy = y - hp.center.y;
          const u = dx * Math.cos(ang) + dy * Math.sin(ang);
          const v = -dx * Math.sin(ang) + dy * Math.cos(ang);
          b = (u / hp.radiusX) ** 2 + (v / hp.radiusY) ** 2 <= 1;
        } else if (hypothesis.type === 'CIRCLE') {
          b = (x - hp.center.x) ** 2 + (y - hp.center.y) ** 2 <= hp.radius ** 2;
        } else b = G.shapeContains(hypothesis, x, y);
        if (b) for (const o of occluders) {
          if (G.shapeContains(o, x, y)) { b = false; break; }
        }
        if (a && b) inter++;
        if (a || b) union++;
      }
    }
    return union ? inter / union : 0;
  }
  function hypotheses(shape, dense = true) {
    const G = geometry();
    const pts = shape.parameters.points;
    const bb = G.bboxOf(pts), mom = G.moments(pts);
    const out = [];
    for (const cs of dense ? [0, -0.15, 0.15, -0.3, 0.3] : [0, -0.2, 0.2]) for (const rs of dense ? [1, 1.15, 1.35, 1.6, 1.9, 2.3] : [1, 1.35, 1.9]) {
      out.push({ type: 'ELLIPSE', parameters: {
        center: { x: bb.cx + cs * bb.width, y: bb.cy },
        radiusX: bb.width / 2 * rs, radiusY: bb.height / 2, angleDeg: 0 } });
      out.push({ type: 'ELLIPSE', parameters: {
        center: { x: bb.cx, y: bb.cy + cs * bb.height },
        radiusX: bb.width / 2, radiusY: bb.height / 2 * rs, angleDeg: 0 } });
    }
    const cov = mom.cov || { xx: 1, yy: 1, xy: 0 };
    const pca = Math.atan2(2 * cov.xy, cov.xx - cov.yy) / 2 * 180 / Math.PI;
    for (const ang of [pca, pca - 15, pca + 15, pca - 30, pca + 30])
      for (const rs of [1, 1.35, 1.9])
        out.push({ type: 'ELLIPSE', parameters: {
          center: { ...mom.centroid },
          radiusX: bb.width / 2 * rs, radiusY: bb.height / 2,
          angleDeg: Math.round(ang * 10) / 10 } });
    for (const rs of [1, 1.3, 1.7])
        out.push({ type: 'RECTANGLE', parameters: {
          center: { x: bb.cx, y: bb.cy },
          width: bb.width * rs, height: bb.height, angleDeg: 0 } });
    for (const rs of [1, 1.4, 1.9]) {
      out.push({ type: 'CIRCLE', parameters: {
        center: { ...mom.centroid },
        radius: Math.max(bb.width, bb.height) / 2 * rs } });
    }
    return out;
  }
  const MODES = {
    fast: { targets: 0, dense: false, resolution: 48 },
    balanced: { targets: 6, dense: false, resolution: 64 },
    deep: { targets: 12, dense: true, resolution: 96 },
    manual: { targets: 12, dense: false, resolution: 64, listOnly: true }
  };
  function adjudicateOcclusion(shapes, mode = 'balanced') {
    const cfg = MODES[mode] || MODES.balanced;
    const decisions = [];
    const targets = shapes.filter(s => s.type === 'FREEFORM' &&
      s.parameters?.points && (s.area || 0) > 800)
      .sort((a, b) => (b.area || 0) - (a.area || 0)).slice(0, cfg.targets);
    for (const shape of targets) {
      const G = geometry();
      const bb = G.bboxOf(shape.parameters.points);
      const occluders = shapes.filter(o => o !== shape &&
        o.parameters && (() => { try {
          const ob = o.parameters.points ? G.bboxOf(o.parameters.points)
            : null;
          return !ob || (ob.minX < bb.maxX && ob.maxX > bb.minX &&
            ob.minY < bb.maxY && ob.maxY > bb.minY);
        } catch { return true; } })());
      let best = null; const scored = [];
      for (const h of hypotheses(shape, cfg.dense)) {
        const iou = visibleIoU(shape.parameters.points, h, occluders, cfg.resolution);
        const entry = { ...h, iou: Math.round(iou * 10000) / 10000 };
        scored.push(entry);
        if (!best || iou > best.iou) best = entry;
      }
      if (best && best.type === 'ELLIPSE') {
        // coordinate-descent refinement of center/radii/angle
        let cur = JSON.parse(JSON.stringify(best)), curIou = best.iou;
        const steps = [0.08, 0.04, 0.02];
        for (const st of steps) {
          const bb2 = bb;
          const tries = [];
          for (const [k, d] of [['cx', st * bb2.width], ['cx', -st * bb2.width],
            ['cy', st * bb2.height], ['cy', -st * bb2.height],
            ['rx', st], ['rx', -st], ['ry', st], ['ry', -st],
            ['ang', st * 60], ['ang', -st * 60]]) {
            const h = JSON.parse(JSON.stringify(cur));
            if (k === 'cx') h.parameters.center.x += d;
            if (k === 'cy') h.parameters.center.y += d;
            if (k === 'rx') h.parameters.radiusX *= (1 + d);
            if (k === 'ry') h.parameters.radiusY *= (1 + d);
            if (k === 'ang') h.parameters.angleDeg += d;
            tries.push(h);
          }
          for (const h of tries) {
            const iou = visibleIoU(shape.parameters.points, h, occluders, cfg.resolution);
            if (iou > curIou) { cur = h; curIou = iou; }
          }
        }
        best = { ...cur, iou: Math.round(curIou * 10000) / 10000, refined: true };
      }
      if (best?.parameters?.center) {
        for (const o of occluders) {
          const oc = o.parameters?.center;
          if (!oc) continue;
          if (Math.abs(oc.x - best.parameters.center.x) < bb.width * 0.02)
            best.parameters.center.x = oc.x;
          if (Math.abs(oc.y - best.parameters.center.y) < bb.height * 0.02)
            best.parameters.center.y = oc.y;
        }
      }
      const threshold = best?.type === 'CIRCLE' ? 0.90 : 0.88;
      const accepted = !cfg.listOnly && best && best.iou >= threshold;
      decisions.push({ shapeId: shape.id, hypothesis: best?.type,
        visibleIou: best?.iou, accepted,
        uncertainty: best ? Math.round((1 - best.iou) * 10000) / 10000 : 1,
        alternatives: scored.sort((a,b)=>b.iou-a.iou).slice(0,3)
          .map(a=>({type:a.type,iou:a.iou})),
        threshold, refined: !!best?.refined,
        rule: accepted ? 'occlusion-completion-accepted'
          : 'occlusion-completion-rejected-below-0.88' });
      if (accepted) {
        shape.completedHypothesis = best;
        shape.adjudicated = true;
      }
    }
    return decisions;
  }
  function decomposeAlpha(overlap, top, bottom) {
    // overlap = alpha*top + (1-alpha)*bottom, solve alpha per channel
    const alphas = [0, 1, 2].map(i => {
      const d = top[i] - bottom[i];
      return Math.abs(d) < 1e-6 ? null : (overlap[i] - bottom[i]) / d;
    }).filter(a => a !== null);
    if (!alphas.length) return null;
    const alpha = alphas.reduce((a, b) => a + b, 0) / alphas.length;
    return { alpha: Math.round(alpha * 1000) / 1000,
      consistent: Math.max(...alphas) - Math.min(...alphas) < 0.05 };
  }
  const api = { hypotheses, visibleIoU, adjudicateOcclusion, MODES, decomposeAlpha };
  global.RECAIOcclusion = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
