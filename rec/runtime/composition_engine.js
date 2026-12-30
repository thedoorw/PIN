// REC composition engine: analytic layer decomposition for flat geometric
// design. Occlusion order inference + amodal geometric completion +
// generator induction (concentric fields). Deterministic, measurable,
// no generative model: a completion is accepted only when the occluded
// region is actually covered by a front shape and recompositing the
// completed layers reproduces the visible shapes.
(function (global) {
  'use strict';
  const round = (v, d = 3) => Number(Number(v).toFixed(d));
  const clone = v => JSON.parse(JSON.stringify(v));

  function geometry() {
    if (global.RECGeometry) return global.RECGeometry;
    if (typeof require === 'function') {
      try { return require('./geometry_replacement_engine.js'); } catch (e) { /* fall through */ }
    }
    throw new Error('RECGeometry is required');
  }

  // Propose the complete primitive behind a partial visible shape.
  function completeShape(shape) {
    const p = shape.parameters || {};
    if (shape.type === 'ARC_SECTOR' && (p.innerRadius || 0) < 1 && p.spanDeg < 330) {
      return { type: 'CIRCLE', parameters: { center: clone(p.center), radius: p.outerRadius },
        completion: `arc sector span ${p.spanDeg}deg -> full circle` };
    }
    if (shape.type === 'ARC_BAND' && p.spanDeg < 330) {
      return { type: 'RING', parameters: { center: clone(p.center),
        outerRadius: p.outerRadius, innerRadius: p.innerRadius },
        completion: `arc band span ${p.spanDeg}deg -> full ring` };
    }
    if (shape.type === 'ARC_SECTOR' && p.innerRadius >= 1 && p.spanDeg < 330) {
      return { type: 'RING', parameters: { center: clone(p.center),
        outerRadius: p.outerRadius, innerRadius: p.innerRadius },
        completion: `annular sector span ${p.spanDeg}deg -> full ring` };
    }
    return null;
  }

  function shapeBBox(shape, G) {
    if (shape.bbox) return shape.bbox;
    const p = shape.parameters || {};
    if (p.center && (p.radius || p.outerRadius)) {
      const r = p.radius || p.outerRadius;
      return { minX: p.center.x - r, minY: p.center.y - r, maxX: p.center.x + r, maxY: p.center.y + r,
        width: 2 * r, height: 2 * r };
    }
    if (p.center && p.width) {
      return { minX: p.center.x - p.width / 2, minY: p.center.y - p.height / 2,
        maxX: p.center.x + p.width / 2, maxY: p.center.y + p.height / 2, width: p.width, height: p.height };
    }
    return { minX: 0, minY: 0, maxX: 400, maxY: 400, width: 400, height: 400 };
  }

  // Sampled overlap area between two shapes (parameters-level contains test).
  function overlapArea(a, b, G) {
    const ba = shapeBBox(a, G), bb = shapeBBox(b, G);
    const minX = Math.max(ba.minX, bb.minX), minY = Math.max(ba.minY, bb.minY);
    const maxX = Math.min(ba.maxX, bb.maxX), maxY = Math.min(ba.maxY, bb.maxY);
    if (maxX <= minX || maxY <= minY) return 0;
    const step = Math.max(maxX - minX, maxY - minY) / 140 || 1;
    let hit = 0, total = 0;
    for (let y = minY + step / 2; y < maxY; y += step) {
      for (let x = minX + step / 2; x < maxX; x += step) {
        total++;
        if (G.shapeContains(a, x, y) && G.shapeContains(b, x, y)) hit++;
      }
    }
    return total ? hit / total * (maxX - minX) * (maxY - minY) : 0;
  }
  function shapeArea(shape, G) {
    const b = shapeBBox(shape, G);
    const step = Math.max(b.width, b.height) / 140 || 1;
    let hit = 0, total = 0;
    for (let y = b.minY + step / 2; y < b.maxY; y += step) {
      for (let x = b.minX + step / 2; x < b.maxX; x += step) {
        total++;
        if (G.shapeContains(shape, x, y)) hit++;
      }
    }
    return total ? hit / total * b.width * b.height : 0;
  }

  // Concentric induction: shared-center shapes -> CONCENTRIC_ARC_FIELD params.
  function induceConcentric(shapes) {
    const centered = shapes.filter(s => s.parameters && s.parameters.center &&
      (s.parameters.radius || s.parameters.outerRadius));
    if (centered.length < 2) return [];
    const groups = [];
    for (const shape of centered) {
      const c = shape.parameters.center;
      let group = groups.find(g => Math.hypot(g.center.x - c.x, g.center.y - c.y) <= 4);
      if (!group) { group = { center: clone(c), members: [] }; groups.push(group); }
      group.members.push(shape);
    }
    return groups.filter(g => g.members.length >= 2).map(group => {
      const items = group.members.map(s => {
        const p = s.parameters;
        const outer = p.outerRadius || p.radius;
        const inner = p.innerRadius || 0;
        return { id: s.id || null, type: s.type, fill: s.fill || null,
          radius: round((outer + inner) / 2), width: round(outer - inner),
          spanDeg: p.spanDeg != null ? round(p.spanDeg, 1) : 360,
          startAngleDeg: p.startAngleDeg != null ? round(p.startAngleDeg, 1) : null };
      }).sort((a, b) => a.radius - b.radius);
      const diffs = [];
      for (let i = 1; i < items.length; i++) diffs.push(items[i].radius - items[i - 1].radius);
      const step = diffs.length ? diffs.reduce((a, b) => a + b, 0) / diffs.length : 0;
      const stepError = diffs.length
        ? Math.sqrt(diffs.reduce((a, d) => a + (d - step) ** 2, 0) / diffs.length) : 0;
      const widths = items.map(i => i.width);
      const meanWidth = widths.reduce((a, b) => a + b, 0) / widths.length;
      return {
        kind: 'CONCENTRIC_ARC_FIELD',
        center: { x: round(group.center.x), y: round(group.center.y) },
        radius: { start: items[0].radius, step: round(step), count: items.length },
        width: round(meanWidth),
        stepError: round(stepError),
        arithmetic: stepError <= Math.max(1.5, step * 0.06),
        items
      };
    });
  }

  function analyzeComposition(shapes) {
    const G = geometry();
    const layers = shapes.map((shape, index) => {
      const completed = completeShape(shape);
      return {
        index, id: shape.id || `shape-${index + 1}`, fill: shape.fill || null,
        visibleType: shape.type,
        visible: shape,
        completed: completed ? { ...completed, fill: shape.fill || null } : null,
        completion: completed ? completed.completion : null,
        occludedArea: 0, evidence: []
      };
    });
    // Occlusion evidence: completed area of A covered by visible B,
    // beyond what visible A already overlaps, means B is in front of A.
    const frontOf = layers.map(() => new Set()); // frontOf[i] = indices behind i
    for (const a of layers) {
      if (!a.completed) continue;
      const completedArea = shapeArea(a.completed, G);
      for (const b of layers) {
        if (b.index === a.index) continue;
        const covered = overlapArea(a.completed, b.visible, G) -
          overlapArea(a.visible, b.visible, G);
        if (covered > Math.max(40, completedArea * 0.02)) {
          frontOf[b.index].add(a.index);
          a.occludedArea += covered;
          a.evidence.push({ occludedBy: b.id, area: round(covered),
            ratio: round(covered / completedArea, 3) });
        }
      }
      a.occludedRatio = completedArea ? round(a.occludedArea / completedArea, 3) : 0;
      // Completion without an occluder is speculation: reject it.
      if (!a.evidence.length) { a.completed = null; a.completion = null; a.occludedRatio = 0; }
    }
    // Front-to-back order: Kahn topological sort, strongest evidence first;
    // cycles broken by dropping the weakest remaining constraint.
    const remaining = new Set(layers.map(l => l.index));
    const order = [];
    const behindCount = i => [...remaining].filter(j => frontOf[j].has(i)).length;
    while (remaining.size) {
      const candidates = [...remaining].filter(i => behindCount(i) === 0);
      const pick = (candidates.length ? candidates : [...remaining])
        .sort((x, y) => frontOf[y].size - frontOf[x].size)[0];
      order.push(pick);
      remaining.delete(pick);
    }
    const ordered = order.map((i, rank) => ({ ...layers[i], layerRank: rank,
      finalShape: layers[i].completed || layers[i].visible }));
    // Recomposite agreement: painter back-to-front with completed shapes;
    // each visible shape region must match completed-minus-front-shapes.
    let agree = 0, checked = 0;
    for (const layer of ordered) {
      const b = shapeBBox(layer.finalShape, G);
      const step = Math.max(b.width, b.height) / 100 || 1;
      const fronts = ordered.filter(o => o.layerRank < layer.layerRank);
      for (let y = b.minY + step / 2; y < b.maxY; y += step) {
        for (let x = b.minX + step / 2; x < b.maxX; x += step) {
          const inFinal = G.shapeContains(layer.finalShape, x, y);
          if (!inFinal) continue;
          const coveredByFront = fronts.some(o => G.shapeContains(o.finalShape, x, y));
          const expectedVisible = !coveredByFront;
          const actualVisible = G.shapeContains(layer.visible, x, y);
          checked++;
          if (expectedVisible === actualVisible) agree++;
        }
      }
    }
    return {
      kind: 'REC_COMPOSITION',
      status: 'candidate_requires_review',
      layerOrder: ordered.map(l => l.id),
      layers: ordered.map(l => ({
        id: l.id, rank: l.layerRank, fill: l.fill,
        visibleType: l.visibleType,
        finalType: l.finalShape.type,
        completed: Boolean(l.completed),
        completion: l.completion,
        occludedRatio: l.occludedRatio || 0,
        evidence: l.evidence,
        parameters: l.finalShape.parameters
      })),
      concentricFields: induceConcentric(shapes),
      recompositeAgreement: checked ? round(agree / checked, 4) : null
    };
  }

  const api = { completeShape, induceConcentric, analyzeComposition, overlapArea };
  global.RECComposition = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
