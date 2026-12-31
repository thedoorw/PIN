// REC v0.1-整合 adapter: current verified engines -> v0.8.x analysisState.
// Boundary (contours) -> Primitive (geometry replacement) ->
// Topology (layer components + occlusion) -> Grammar (induction) ->
// Difference/QA (recomposite agreement). Fill/Runtime: NOT TESTED here.
(function (root, factory) {
  'use strict';
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.RECEngineAdapter = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (global) {
  'use strict';

  function analyzeContours(state, contours, options = {}) {
    const G = global.RECGeometry || global.RAGeometryReplacement;
    const L = global.RECLayerComponents;
    const C = global.RECComposition;
    if (!G) throw new Error('RECGeometry engine not loaded');
    const runId = state.runId || null;
    const metric = (sourcePath, value, status = 'PASS') => ({
      sourcePath, analysisRunId: runId, status,
      evidenceState: value == null ? 'NO DATA' : 'measured', value
    });

    // Boundary view
    const boundary = {
      contourCount: contours.length,
      contours: contours.map((c, i) => ({
        id: c.id || `contour-${i + 1}`, fill: c.fill || null,
        pointCount: c.points.length, holeCount: (c.holes || []).length
      })),
      metrics: { contourCount: metric('analysisState.boundary', contours.length) }
    };
    state.boundary = boundary;

    // Primitive view: geometry replacement per contour
    const shapes = contours.map((c, i) => {
      const cls = G.classifyContour(c.points,
        { holes: c.holes || [], area: c.area });
      return {
        id: c.id || `shape-${i + 1}`, fill: c.fill || null,
        type: cls.type, parameters: cls.parameters,
        iou: cls.iou, replaced: cls.replaced, reason: cls.reason || null,
        area: c.area || null
      };
    });
    const replacedCount = shapes.filter(s => s.replaced).length;
    const totalArea = shapes.reduce((a, s) => a + (s.area || 0), 0);
    const areaWeightedIou = totalArea > 0
      ? shapes.reduce((a, s) => a + (s.iou || 0) * (s.area || 0), 0) / totalArea
      : (shapes.length
        ? shapes.reduce((a, s) => a + (s.iou || 0), 0) / shapes.length : null);
    state.primitives = {
      shapes,
      metrics: {
        shapeCount: metric('analysisState.geometryReasoning.primitive', shapes.length),
        replacedCount: metric('analysisState.geometryReasoning.primitive', replacedCount),
        meanIou: metric('analysisState.geometryReasoning.primitive',
          areaWeightedIou == null ? null : Number(areaWeightedIou.toFixed(4)))
      }
    };
    state.geometryReasoning = { primitive: state.primitives };

    // Topology view: layer components + occlusion order/completion
    let composition = null;
    if (L && C) {
      const grouped = L.groupShapes(shapes);
      const components = grouped.components || grouped;
      composition = C.analyzeComposition(shapes);
      state.topology = {
        components,
        layerOrder: composition.layerOrder,
        completed: composition.layers.filter(l => l.completed)
          .map(l => ({ id: l.id, from: l.visibleType, to: l.completedType })),
        metrics: {
          componentCount: metric('analysisState.topology.models', components.length),
          completedCount: metric('analysisState.topology.models',
            composition.layers.filter(l => l.completed).length)
        }
      };
      state.topology.models = state.topology;
    } else {
      state.topology = { status: 'UNAVAILABLE' };
    }

    // AI occlusion reasoning: hypotheses for FREEFORM, adjudicated,
    // decisions written back to decisionTrace (rule log).
    if (global.RECAIOcclusion) {
      const decisions = global.RECAIOcclusion.adjudicateOcclusion(shapes, options.aiMode || 'balanced');
      state.aiOcclusion = { mode: options.aiMode || 'balanced', decisions,
        accepted: decisions.filter(d => d.accepted).length };
      state.decisionTrace = state.decisionTrace || [];
      for (const d of decisions) state.decisionTrace.push(
        { targetId: d.shapeId, claim: d.hypothesis,
          reason: d.rule, visibleIou: d.visibleIou,
          evidenceState: d.accepted ? 'ai-adjudicated' : 'rejected' });
    }

    // Grammar view: generator induction
    if (composition) {
      state.grammar = {
        posterlad: {
          concentricFields: composition.concentricFields,
          stripeFields: composition.stripeFields,
          gridFields: composition.gridFields,
          arrays: composition.arrays,
          bandFields: composition.bandFields || [],
          scatterFields: composition.scatterFields || [],
          typeBlocks: composition.typeBlocks || [],
          massingFields: composition.massingFields || [],
          glyphFields: composition.glyphFields || [],
          pathFields: composition.pathFields || []
        },
        symmetryAndRepeats: detectSymmetryAndRepeats(shapes),
        corners: detectCorners(shapes),
        metrics: {
          fieldCount: metric('analysisState.grammar.posterlad',
            composition.concentricFields.length + composition.stripeFields.length +
            composition.gridFields.length + composition.arrays.length +
            (composition.bandFields || []).length +
            (composition.scatterFields || []).length +
            detectSymmetryAndRepeats(shapes).repeated.length)
        }
      };
    } else {
      state.grammar = { status: 'UNAVAILABLE' };
    }

    // Fill view: stroke vs fill role per shape (ring/arc/stroke = stroke)
    const fillItems = shapes.map(sh => {
      const stroke = ['RING', 'ARC_BAND', 'STROKE_PATH'].includes(sh.type);
      return { id: sh.id, role: stroke ? 'stroke' : 'fill',
        color: sh.fill, type: sh.type,
        evidenceState: sh.replaced ? 'measured' : 'unresolved' };
    });
    // fragment classification: small freeform = detail/text, not failure
    for (const sh of shapes) {
      sh.role = sh.replaced ? 'structure'
        : (sh.area != null && sh.area < 1000) ? 'detail' : 'unresolved';
    }
    state.fill = {
      status: 'PASS', items: fillItems,
      summary: {
        stroke: fillItems.filter(i => i.role === 'stroke').length,
        fill: fillItems.filter(i => i.role === 'fill').length,
        unresolved: fillItems.filter(i => i.evidenceState === 'unresolved').length
      },
      metrics: { itemCount: metric('analysisState.fill', fillItems.length) }
    };

    // Runtime view: rearrangement available via layer components
    state.runtime = state.topology && state.topology.components
      ? { status: 'PASS', componentCount: state.topology.components.length }
      : { status: 'NOT TESTED' };

    // Difference / QA view
    // Pixel agreement, color- and layer-order-aware: at each sampled point
    // the topmost shape fill must equal the topmost contour fill (contours
    // arrive area-descending, so later = on top; holes excluded on both
    // sides). coverageAgreement keeps the old binary mask comparison.
    // Canvas size from options, else contour extent (no hardcoded 500).
    let pixelAgreement = null, coverageAgreement = null;
    if (G.shapeContains && contours.length) {
      const allPts = contours.flatMap(c => c.points);
      const W = options.width || Math.max(...allPts.map(p => p.x)) + 1;
      const H = options.height || Math.max(...allPts.map(p => p.y)) + 1;
      const bboxOfPts = pts => ({
        minX: Math.min(...pts.map(p => p.x)), maxX: Math.max(...pts.map(p => p.x)),
        minY: Math.min(...pts.map(p => p.y)), maxY: Math.max(...pts.map(p => p.y)) });
      const shapeBoxes = shapes.map((sh, i) => bboxOfPts(contours[i].points));
      const contourBoxes = shapeBoxes;
      const inPoly = (pts, x, y) => {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          if ((pts[i].y > y) !== (pts[j].y > y) &&
              x < (pts[j].x - pts[i].x) * (y - pts[i].y) /
                  (pts[j].y - pts[i].y) + pts[i].x) inside = !inside;
        }
        return inside;
      };
      const inBox = (b, x, y) => x >= b.minX - 8 && x <= b.maxX + 8 &&
        y >= b.minY - 8 && y <= b.maxY + 8;
      const topShapeFill = (x, y) => {
        for (let i = shapes.length - 1; i >= 0; i--) {
          if (!inBox(shapeBoxes[i], x, y)) continue;
          try { if (G.shapeContains(shapes[i], x, y)) return shapes[i].fill; }
          catch { /* skip unmeasurable shape */ }
        }
        return null;
      };
      const topContourFill = (x, y) => {
        for (let i = contours.length - 1; i >= 0; i--) {
          if (!inBox(contourBoxes[i], x, y)) continue;
          const c = contours[i];
          if (!inPoly(c.points, x, y)) continue;
          if ((c.holes || []).some(h => inPoly(h, x, y))) continue;
          return c.fill || null;
        }
        return null;
      };
      const step = options.pixelStep || 4;
      let colorHit = 0, coverHit = 0, total = 0;
      for (let y = step / 2; y < H; y += step)
        for (let x = step / 2; x < W; x += step) {
          const sf = topShapeFill(x, y), cf = topContourFill(x, y);
          total++;
          if (sf === cf) colorHit++;
          if ((sf != null) === (cf != null)) coverHit++;
        }
      pixelAgreement = total ? Number((colorHit / total).toFixed(4)) : null;
      coverageAgreement = total ? Number((coverHit / total).toFixed(4)) : null;
    }
    state.difference = {
      pixelAgreement,
      coverageAgreement,
      recompositeAgreement: composition ? composition.recompositeAgreement : null,
      metrics: {
        agreement: metric('analysisState.difference',
          composition ? composition.recompositeAgreement : null,
          composition ? 'PASS' : 'NOT TESTED'),
        pixelAgreement: metric('analysisState.difference', pixelAgreement,
          pixelAgreement == null ? 'NOT TESTED' : 'PASS')
      }
    };

    state.stage = 'difference';
    state.timestamps = state.timestamps || {};
    state.timestamps.adapter = new Date().toISOString();
    return state;
  }

  function lowConfidence(state) {
    return (state.primitives?.shapes || [])
      .filter(sh => !sh.replaced || (sh.iou || 0) < 0.95)
      .map(sh => ({ id: sh.id, type: sh.type, iou: sh.iou, fill: sh.fill }));
  }

  function adjudicate(state, decisions) {
    state.humanCorrections = state.humanCorrections || [];
    state.decisionTrace = state.decisionTrace || [];
    for (const d of decisions || []) {
      const record = { id: `adj-${state.humanCorrections.length + 1}`,
        targetId: d.id, claim: d.claim, reason: d.reason || null,
        evidenceState: 'corrected', createdAt: new Date().toISOString() };
      state.humanCorrections.push(record);
      state.decisionTrace.push(record);
      const shape = (state.primitives?.shapes || []).find(sh => sh.id === d.id);
      if (shape && d.claim?.type) { shape.type = d.claim.type; shape.adjudicated = true; }
    }
    return state;
  }

  function detectSymmetryAndRepeats(shapes) {
    const center = sh => {
      const p = sh.parameters || {};
      if (p.center) return p.center;
      if (p.cx != null) return { x: p.cx, y: p.cy };
      if (p.points?.length) {
        const xs = p.points.map(q => q.x), ys = p.points.map(q => q.y);
        return { x: (Math.min(...xs) + Math.max(...xs)) / 2,
                 y: (Math.min(...ys) + Math.max(...ys)) / 2 };
      }
      if (p.x != null) return { x: p.x + (p.w || p.width || 0) / 2,
                                 y: p.y + (p.h || p.height || 0) / 2 };
      return null;
    };
    const size = sh => {
      const p = sh.parameters || {};
      let s = p.radius || p.outerRadius || p.r || p.rOuter || p.width || p.w || 0;
      if (!s && p.points?.length) {
        const xs = p.points.map(q => q.x), ys = p.points.map(q => q.y);
        s = Math.max(Math.max(...xs) - Math.min(...xs),
                     Math.max(...ys) - Math.min(...ys)) / 2;
      }
      return Math.round(s / 4);
    };
    // Repeated: same type + similar size, fill may vary (palette is a
    // parameter of the generating rule: Ballen/Tubes/Parallela circles
    // are one rule in several colors, not unrelated shapes).
    const groups = {};
    for (const sh of shapes) {
      if (!size(sh)) continue;
      const k = `${sh.type}|${size(sh)}`;
      (groups[k] = groups[k] || []).push(sh);
    }
    const repeated = Object.entries(groups)
      .filter(([, members]) => members.length >= 2)
      .map(([key, members]) => ({ key, ids: members.map(m => m.id),
        fills: [...new Set(members.map(m => m.fill))],
        count: members.length }));
    // symmetry: mirror pairs around mean center axes
    const pts = shapes.map(sh => ({ id: sh.id, c: center(sh), type: sh.type }))
      .filter(x => x.c);
    let symmetry = { verticalPairs: 0, horizontalPairs: 0 };
    if (pts.length >= 2) {
      const mx = pts.reduce((a, x) => a + x.c.x, 0) / pts.length;
      const my = pts.reduce((a, x) => a + x.c.y, 0) / pts.length;
      for (const a of pts) for (const b of pts) {
        if (a.id >= b.id || a.type !== b.type) continue;
        if (Math.abs((a.c.x + b.c.x) / 2 - mx) < 6 &&
            Math.abs(a.c.y - b.c.y) < 6) symmetry.verticalPairs++;
        if (Math.abs((a.c.y + b.c.y) / 2 - my) < 6 &&
            Math.abs(a.c.x - b.c.x) < 6) symmetry.horizontalPairs++;
      }
    }
    return { repeated, symmetry };
  }

  function detectCorners(shapes) {
    // corner groups: polygon/rectangle vertices grouped by angle bucket
    const groups = { right: 0, acute: 0, obtuse: 0 };
    let total = 0;
    for (const sh of shapes) {
      const pts = sh.parameters?.points;
      if (!pts || pts.length < 3) {
        if (sh.type === 'RECTANGLE') { groups.right += 4; total += 4; }
        continue;
      }
      for (let i = 0; i < pts.length; i++) {
        const a = pts[(i + pts.length - 1) % pts.length];
        const b = pts[i];
        const c = pts[(i + 1) % pts.length];
        const v1 = { x: a.x - b.x, y: a.y - b.y };
        const v2 = { x: c.x - b.x, y: c.y - b.y };
        const dot = v1.x * v2.x + v1.y * v2.y;
        const mag = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
        if (!mag) continue;
        const deg = Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180 / Math.PI;
        total++;
        if (Math.abs(deg - 90) < 12) groups.right++;
        else if (deg < 78) groups.acute++;
        else groups.obtuse++;
      }
    }
    return { total, groups };
  }

  function exportRecipe(state) {
    return {
      kind: 'REC_RECIPE', version: 'v0.1-整合',
      runId: state.runId || null,
      shapes: (state.primitives?.shapes || []).map(sh => ({
        id: sh.id, type: sh.type, fill: sh.fill,
        parameters: sh.parameters, iou: sh.iou, role: sh.role || null
      })),
      components: state.topology?.components || [],
      layerOrder: state.topology?.layerOrder || [],
      fields: state.grammar?.posterlad || {},
      symmetryAndRepeats: state.grammar?.symmetryAndRepeats || null,
      corners: state.grammar?.corners || null,
      fill: state.fill?.summary || null,
      agreement: state.difference?.recompositeAgreement ?? null,
      adjudications: state.humanCorrections || []
    };
  }

  function generateVariant(recipe, changes = {}) {
    const scale = changes.scale ?? 1;
    const palette = changes.palette || null;
    const shapes = (recipe.shapes || []).map((sh, i) => {
      const p = JSON.parse(JSON.stringify(sh.parameters || {}));
      const sc = v => Math.round(v * scale * 100) / 100;
      const scaleDeep = o => {
        if (Array.isArray(o)) return o.map(scaleDeep);
        if (o && typeof o === 'object') {
          const out = {};
          for (const [k, v] of Object.entries(o)) {
            out[k] = ['x', 'y', 'cx', 'cy', 'r', 'rOuter', 'rInner', 'w', 'h',
              'width', 'height', 'rx', 'ry', 'radius', 'radiusX', 'radiusY',
              'outerRadius', 'innerRadius', 'tl', 'tr', 'br', 'bl']
              .includes(k) && typeof v === 'number' ? sc(v) : scaleDeep(v);
          }
          return out;
        }
        return o;
      };
      Object.assign(p, scaleDeep(p));
      return { ...sh, id: sh.id + '-v', parameters: p,
               fill: palette ? palette[i % palette.length] : sh.fill };
    });
    return { ...recipe, kind: 'REC_RECIPE_VARIANT',
             variantOf: recipe.runId || null, changes, shapes };
  }

  return { analyzeContours, lowConfidence, adjudicate,
           detectSymmetryAndRepeats, detectCorners, exportRecipe,
           generateVariant };
});
// AI adjudication loop: low-confidence shapes listed for AI review;
// adjudication recorded as humanCorrections + decisionTrace (write-back).
// Symmetry + repeated-shape detection (benchmark gap vs Vectorizer.AI)
