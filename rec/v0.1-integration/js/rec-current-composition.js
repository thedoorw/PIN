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
    if (global.RECGeometry || global.RAGeometryReplacement) return global.RECGeometry || global.RAGeometryReplacement;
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
    if (p.center && p.radiusX) {
      const r = Math.max(p.radiusX, p.radiusY || 0);
      return { minX: p.center.x - r, minY: p.center.y - r,
        maxX: p.center.x + r, maxY: p.center.y + r, width: 2 * r, height: 2 * r };
    }
    const pts = p.points || (p.segments
      ? p.segments.flatMap(seg => [seg.start, seg.end])
      : (p.start && p.end ? [p.start, p.end] : null));
    if (pts && pts.length) {
      const xs = pts.map(q => q.x), ys = pts.map(q => q.y);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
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

  // Stripe induction: parallel equal line segments -> STRIPE_FIELD params.
  function induceStripeField(shapes) {
    const lines = shapes.filter(s => s.type === 'LINE_SEGMENT' && s.parameters.start);
    if (lines.length < 3) return [];
    const angleOf = s => Math.atan2(s.parameters.end.y - s.parameters.start.y,
      s.parameters.end.x - s.parameters.start.x);
    const groups = [];
    for (const line of lines) {
      const angle = angleOf(line);
      let group = groups.find(g => {
        let d = Math.abs(g.angle - angle) % Math.PI;
        if (d > Math.PI / 2) d = Math.PI - d;
        return d < 0.06 && Math.abs(g.width - line.parameters.width) <=
          Math.max(2, g.width * 0.2);
      });
      if (!group) { group = { angle, width: line.parameters.width, members: [] }; groups.push(group); }
      group.members.push(line);
    }
    return groups.filter(g => g.members.length >= 3).map(group => {
      const ux = Math.cos(group.angle), uy = Math.sin(group.angle);
      const nx = -uy, ny = ux;
      const items = group.members.map(s => {
        const mid = { x: (s.parameters.start.x + s.parameters.end.x) / 2,
          y: (s.parameters.start.y + s.parameters.end.y) / 2 };
        return { id: s.id || null, fill: s.fill || null, mid,
          offset: mid.x * nx + mid.y * ny,
          length: Math.hypot(s.parameters.end.x - s.parameters.start.x,
            s.parameters.end.y - s.parameters.start.y) };
      }).sort((a, b) => a.offset - b.offset);
      const diffs = [];
      for (let i = 1; i < items.length; i++) diffs.push(items[i].offset - items[i - 1].offset);
      const pitch = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      const pitchError = Math.sqrt(diffs.reduce((a, d) => a + (d - pitch) ** 2, 0) / diffs.length);
      const first = group.members[0].parameters;
      const originLine = items[0];
      const origin = { x: originLine.mid.x - ux * originLine.length / 2,
        y: originLine.mid.y - uy * originLine.length / 2 };
      return {
        kind: 'STRIPE_FIELD',
        origin: { x: round(origin.x), y: round(origin.y) },
        count: items.length, pitch: round(pitch), pitchError: round(pitchError),
        regular: pitchError <= Math.max(1.5, pitch * 0.06),
        length: round(items.reduce((a, i) => a + i.length, 0) / items.length),
        width: round(group.width),
        angleDeg: round(group.angle * 180 / Math.PI, 1),
        items: items.map(i => ({ id: i.id, fill: i.fill, offset: round(i.offset) }))
      };
    });
  }

  // Grid induction: axis-aligned rectangles sharing coordinates ->
  // RECTILINEAR_GRID params (x/y coordinate lines + selected cells).
  function induceGrid(shapes) {
    const rects = shapes.filter(s => s.type === 'RECTANGLE' && s.parameters.center &&
      Math.abs(((s.parameters.angleDeg || 0) % 90)) < 2);
    if (rects.length < 3) return [];
    const clusterCoords = values => {
      const sorted = [...values].sort((a, b) => a - b);
      const clusters = [];
      for (const v of sorted) {
        const last = clusters[clusters.length - 1];
        if (last && Math.abs(v - last.mean) <= 3) {
          last.values.push(v);
          last.mean = last.values.reduce((a, b) => a + b, 0) / last.values.length;
        } else clusters.push({ mean: v, values: [v] });
      }
      return clusters.map(c => round(c.mean));
    };
    const xs = clusterCoords(rects.flatMap(s => [
      s.parameters.center.x - s.parameters.width / 2,
      s.parameters.center.x + s.parameters.width / 2]));
    const ys = clusterCoords(rects.flatMap(s => [
      s.parameters.center.y - s.parameters.height / 2,
      s.parameters.center.y + s.parameters.height / 2]));
    if (xs.length < 3 || ys.length < 3) return [];
    const nearest = (coords, v) => coords.reduce((best, c, i) =>
      Math.abs(c - v) < Math.abs(coords[best] - v) ? i : best, 0);
    const cells = [];
    let snapped = 0;
    for (const s of rects) {
      const x0 = nearest(xs, s.parameters.center.x - s.parameters.width / 2);
      const x1 = nearest(xs, s.parameters.center.x + s.parameters.width / 2);
      const y0 = nearest(ys, s.parameters.center.y - s.parameters.height / 2);
      const y1 = nearest(ys, s.parameters.center.y + s.parameters.height / 2);
      if (x1 > x0 && y1 > y0) {
        for (let cx = x0; cx < x1; cx++) for (let cy = y0; cy < y1; cy++) cells.push([cx, cy]);
        snapped++;
      }
    }
    if (snapped < 3) return [];
    return [{ kind: 'RECTILINEAR_GRID', x: xs, y: ys, selectedCells: cells,
      snapped, total: rects.length }];
  }

  // Array induction: same type/size shapes at regular translation steps.
  function induceArray(shapes) {
    const sized = shapes.filter(s => s.parameters && s.parameters.center &&
      (s.parameters.radius || s.parameters.width));
    const groups = [];
    for (const shape of sized) {
      const bucket = v => Math.round(v / 4) * 4;
      const sizeKey = shape.type + ':' + bucket(shape.parameters.radius ||
        shape.parameters.width) + 'x' + bucket(shape.parameters.height ||
        shape.parameters.radius || 0);
      let group = groups.find(g => g.sizeKey === sizeKey);
      if (!group) { group = { sizeKey, type: shape.type, members: [] }; groups.push(group); }
      group.members.push(shape);
    }
    const results = [];
    for (const group of groups.filter(g => g.members.length >= 3)) {
      const centers = group.members.map(s => s.parameters.center)
        .sort((a, b) => a.x - b.x || a.y - b.y);
      const dxs = [], dys = [];
      for (let i = 1; i < centers.length; i++) {
        dxs.push(centers[i].x - centers[i - 1].x);
        dys.push(centers[i].y - centers[i - 1].y);
      }
      const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
      const sd = a => Math.sqrt(mean(a.map(v => (v - mean(a)) ** 2)));
      if (sd(dxs) <= 2 && sd(dys) <= 2 && (Math.abs(mean(dxs)) > 4 || Math.abs(mean(dys)) > 4)) {
        results.push({ kind: 'ARRAY', primitiveType: group.type,
          origin: { x: round(centers[0].x), y: round(centers[0].y) },
          dx: round(mean(dxs)), dy: round(mean(dys)), count: centers.length,
          stepError: round(Math.max(sd(dxs), sd(dys))) });
        continue;
      }
      // 2D grid array (Parallela 2x2 circles): centers cluster on shared
      // x and y lines with regular pitch.
      const cluster = values => {
        const sorted = [...values].sort((a, b) => a - b), out = [];
        for (const v of sorted) {
          const last = out[out.length - 1];
          if (last && Math.abs(v - last.mean) <= 4) {
            last.values.push(v);
            last.mean = last.values.reduce((a, b) => a + b, 0) / last.values.length;
          } else out.push({ mean: v, values: [v] });
        }
        return out.map(c => c.mean);
      };
      const xs = cluster(centers.map(c => c.x)), ys = cluster(centers.map(c => c.y));
      if (xs.length >= 2 && ys.length >= 2 &&
          centers.length >= Math.min(xs.length * ys.length, 4)) {
        const pitch = coords => coords.length > 1
          ? (coords[coords.length - 1] - coords[0]) / (coords.length - 1) : 0;
        results.push({ kind: 'ARRAY_GRID', primitiveType: group.type,
          origin: { x: round(xs[0]), y: round(ys[0]) },
          dx: round(pitch(xs)), dy: round(pitch(ys)),
          cols: xs.length, rows: ys.length, count: centers.length });
      }
    }
    return results;
  }

  // Band field: >=3 wide shapes of similar width stacked across the canvas
  // (Rainbow Ribbon bands) -> BAND_FIELD params with palette sequence.
  function induceBandField(shapes) {
    const G = geometry();
    const wide = shapes.map(s => ({ s, b: shapeBBox(s, G) }))
      .filter(x => x.b.width >= 160 && x.b.width / Math.max(1, x.b.height) >= 1.4);
    if (wide.length < 3) return [];
    const widths = wide.map(x => x.b.width).sort((a, b) => a - b);
    const median = widths[Math.floor(widths.length / 2)];
    const members = wide.filter(x => Math.abs(x.b.width - median) <= median * 0.25)
      .sort((a, b) => (a.b.minY + a.b.maxY) - (b.b.minY + b.b.maxY));
    if (members.length < 3) return [];
    return [{ kind: 'BAND_FIELD', count: members.length,
      width: round(median),
      items: members.map(x => ({ id: x.s.id || null, fill: x.s.fill || null,
        y: round((x.b.minY + x.b.maxY) / 2), height: round(x.b.height) })) }];
  }

  // Scatter field: organic spots/blobs with varied sizes and a small
  // palette, no repeated-size rule explaining them (Spots). Strict gates
  // so ordinary posters do not trivially qualify: >=6 blob shapes,
  // >=60% polygon/freeform/circle/ellipse, palette <=5, area spread
  // >=3x, and no type+size group of >=3 (that would be an array/repeat).
  function induceScatterField(shapes) {
    const G = geometry();
    const blobs = shapes.filter(s =>
      ['POLYGON', 'FREEFORM', 'CIRCLE', 'ELLIPSE'].includes(s.type) &&
      s.area > 200);
    if (blobs.length < 6 || blobs.length / shapes.length < 0.6) return [];
    const palette = [...new Set(blobs.map(s => s.fill))];
    if (palette.length > 5) return [];
    const areas = blobs.map(s => s.area).sort((a, b) => a - b);
    if (areas[areas.length - 1] / areas[0] < 3) return [];
    const sizeGroups = {};
    for (const s of blobs) {
      const b = shapeBBox(s, G);
      const key = s.type + ':' + Math.round(Math.max(b.width, b.height) / 8);
      sizeGroups[key] = (sizeGroups[key] || 0) + 1;
    }
    if (Object.values(sizeGroups).some(n => n >= 3)) return [];
    const centers = blobs.map(s => {
      const b = shapeBBox(s, G);
      return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
    });
    return [{ kind: 'SCATTER_FIELD', count: blobs.length, palette,
      area: { min: round(areas[0]), median: round(areas[Math.floor(areas.length / 2)]),
              max: round(areas[areas.length - 1]) },
      spread: { x: round(Math.max(...centers.map(c => c.x)) - Math.min(...centers.map(c => c.x))),
                y: round(Math.max(...centers.map(c => c.y)) - Math.min(...centers.map(c => c.y))) },
      items: blobs.map(s => ({ id: s.id || null, fill: s.fill || null,
        area: round(s.area) })) }];
  }


  // TYPE_BLOCK induction: glyph-like shapes in aligned rows -> text block
  // parameters (bbox, line height, baseline, glyph count, palette).
  // Glyphs are NOT parsed (REC principle); the block is the parameter.
  function induceTypeBlocks(shapes) {
    const G = geometry();
    const cand = shapes.map(s => ({ s, b: shapeBBox(s, G) })).filter(({ s, b }) =>
      b.height >= 8 && b.height <= 180 && b.width >= 3 && b.width <= 180 &&
      b.width / b.height >= 0.12 && b.width / b.height <= 1.9 &&
      (s.area || 0) > 40 &&
      !['LINE_SEGMENT', 'STROKE_PATH', 'RING', 'ARC_BAND'].includes(s.type));
    cand.sort((a, b2) => a.b.maxY - b2.b.maxY || a.b.minX - b2.b.minX);
    const lines = [];
    for (const c of cand) {
      let best = null;
      for (const line of lines) {
        const medH = line.heights.slice().sort((a, b2) => a - b2)[Math.floor(line.heights.length / 2)];
        const baseDiff = Math.abs(c.b.maxY - line.baseline);
        const gap = c.b.minX - line.maxX;
        if (baseDiff <= Math.max(4, medH * 0.3) &&
            c.b.height / medH >= 0.5 && c.b.height / medH <= 2 &&
            gap >= -medH * 0.6 && gap <= medH * 3) {
          if (!best || baseDiff < best.baseDiff) best = { line, baseDiff };
        }
      }
      if (best) {
        const line = best.line;
        line.items.push(c); line.heights.push(c.b.height);
        line.baseline = line.items.reduce((a, i) => a + i.b.maxY, 0) / line.items.length;
        line.maxX = Math.max(line.maxX, c.b.maxX);
        line.minX = Math.min(line.minX, c.b.minX);
      } else {
        lines.push({ items: [c], heights: [c.b.height], baseline: c.b.maxY,
          minX: c.b.minX, maxX: c.b.maxX });
      }
    }
    const blocks = [];
    for (const line of lines) {
      if (line.items.length < 4) continue;
      const medH = line.heights.slice().sort((a, b2) => a - b2)[Math.floor(line.heights.length / 2)];
      if (line.maxX - line.minX < medH * 3) continue;
      const palette = [...new Set(line.items.map(i => i.s.fill))];
      if (palette.length > 4) continue;
      const baseStd = Math.sqrt(line.items.reduce((a, i) =>
        a + (i.b.maxY - line.baseline) ** 2, 0) / line.items.length);
      blocks.push({ kind: 'TYPE_BLOCK',
        bbox: { minX: round(line.minX), minY: round(Math.min(...line.items.map(i => i.b.minY))),
          maxX: round(line.maxX), maxY: round(Math.max(...line.items.map(i => i.b.maxY))) },
        lineHeight: round(medH), baseline: round(line.baseline),
        glyphCount: line.items.length, palette,
        confidence: round(Math.max(0, 1 - baseStd / Math.max(4, medH * 0.3)), 3),
        items: line.items.map(i => i.s.id || null) });
    }
    return blocks.sort((a, b2) => a.bbox.minY - b2.bbox.minY);
  }


  // MASSING_FIELD induction (Tony Sjöman): architectural volumes sharing
  // a baseline, varying heights/caps -> skyline generator parameters.
  function induceMassingField(shapes) {
    const G = geometry();
    const cand = shapes.map(s => ({ s, b: shapeBBox(s, G) })).filter(({ s, b }) =>
      b.height >= 40 && b.width >= 18 && b.width <= 240 &&
      b.height / b.width >= 0.45 &&
      (s.area || 0) > 800 && (s.area || 0) <= 22000 &&
      ['RECTANGLE', 'ROUNDED_RECTANGLE', 'POLYGON', 'FREEFORM'].includes(s.type));
    cand.sort((a, b2) => a.b.maxY - b2.b.maxY || a.b.minX - b2.b.minX);
    const groups = [];
    for (const c of cand) {
      let g = groups.find(g2 => Math.abs(c.b.maxY - g2.baseline) <= 14 &&
        c.b.minX <= g2.maxX + 60 && c.b.maxX >= g2.minX - 60);
      if (!g) { g = { items: [], baseline: c.b.maxY, minX: c.b.minX, maxX: c.b.maxX }; groups.push(g); }
      g.items.push(c);
      g.baseline = g.items.reduce((a, i) => a + i.b.maxY, 0) / g.items.length;
      g.minX = Math.min(g.minX, c.b.minX); g.maxX = Math.max(g.maxX, c.b.maxX);
    }
    const fields = [];
    for (const g of groups) {
      if (g.items.length < 3 || g.maxX - g.minX < 140) continue;
      const heights = g.items.map(i => i.b.height);
      const caps = g.items.map(i => i.s.parameters?.kind || i.s.type);
      if (Math.max(...heights) / Math.min(...heights) < 1.2 &&
          new Set(caps).size < 2) continue;
      const units = g.items.slice().sort((a, b2) => a.b.minX - b2.b.minX).map(i => ({
        id: i.s.id || null, x: round(i.b.minX), width: round(i.b.width),
        height: round(i.b.height), cap: i.s.parameters?.kind || i.s.type,
        fill: i.s.fill || null }));
      fields.push({ kind: 'MASSING_FIELD', baseline: round(g.baseline),
        span: round(g.maxX - g.minX), unitCount: units.length,
        palette: [...new Set(units.map(u => u.fill))], units });
    }
    return fields;
  }

  // LETTERFORM_FIELD induction (Evan Hecox): geometric glyph units
  // (circle/semicircle/arch/triangle/bar) in an aligned row -> sequence.
  function induceGlyphField(shapes) {
    const G = geometry();
    const semantic = ['CIRCLE', 'ARC_SECTOR', 'ROUNDED_RECTANGLE', 'RECTANGLE', 'ELLIPSE', 'POLYGON'];
    const cand = shapes.map(s => ({ s, b: shapeBBox(s, G) })).filter(({ s, b }) =>
      b.height >= 28 && b.height <= 220 && b.width >= 14 && b.width <= 220 &&
      (s.area || 0) > 300 && semantic.includes(s.type));
    cand.sort((a, b2) => a.b.maxY - b2.b.maxY || a.b.minX - b2.b.minX);
    const rows = [];
    for (const c of cand) {
      let row = rows.find(r => Math.abs(c.b.maxY - r.baseline) <= Math.max(6, r.medH * 0.25) &&
        c.b.height / r.medH >= 0.55 && c.b.height / r.medH <= 1.8 &&
        c.b.minX - r.maxX >= -r.medH * 0.5 && c.b.minX - r.maxX <= r.medH * 2.5);
      if (!row) { row = { items: [], baseline: c.b.maxY, medH: c.b.height, maxX: c.b.maxX }; rows.push(row); }
      row.items.push(c);
      row.baseline = row.items.reduce((a, i) => a + i.b.maxY, 0) / row.items.length;
      const hs = row.items.map(i => i.b.height).sort((a, b2) => a - b2);
      row.medH = hs[Math.floor(hs.length / 2)];
      row.maxX = Math.max(row.maxX, c.b.maxX);
    }
    return rows.filter(r => r.items.length >= 3 && r.medH >= 36).map(r => {
      const units = r.items.slice().sort((a, b2) => a.b.minX - b2.b.minX).map(i => ({
        id: i.s.id || null,
        unit: i.s.parameters?.kind ||
          (i.s.type === 'ARC_SECTOR' ? 'SEMICIRCLE_OR_SECTOR' : i.s.type),
        x: round(i.b.minX), width: round(i.b.width), height: round(i.b.height),
        fill: i.s.fill || null }));
      return { kind: 'LETTERFORM_FIELD', baseline: round(r.baseline),
        unitHeight: round(r.medH), unitCount: units.length,
        sequence: units.map(u => u.unit),
        palette: [...new Set(units.map(u => u.fill))], units };
    });
  }


  // MAZE_FIELD: many axis-aligned line segments = path/wall system.
  function inducePathField(shapes) {
    const segs = shapes.filter(s => s.type === 'LINE_SEGMENT' ||
      s.type === 'STROKE_PATH');
    if (segs.length < 8) return [];
    let horiz = 0, vert = 0;
    for (const s of segs) {
      const list = s.type === 'STROKE_PATH' ? s.parameters.segments
        : [s.parameters];
      for (const seg of list) {
        if (Math.abs(seg.end.y - seg.start.y) <= 2) horiz++;
        else if (Math.abs(seg.end.x - seg.start.x) <= 2) vert++;
      }
    }
    if (horiz + vert < 8) return [];
    return [{ kind: 'MAZE_FIELD', segmentCount: segs.length,
      horizontal: horiz, vertical: vert,
      palette: [...new Set(segs.map(s => s.fill))] }];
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
    // Mutual occlusion claims (Basics: two facing semicircles each
    // "complete" into the other) are design, not occlusion: reject both.
    for (const a of layers) {
      if (!a.completed) continue;
      const mutual = a.evidence.some(e => {
        const b = layers.find(l => l.id === e.occludedBy);
        return b && b.completed &&
          b.evidence.some(e2 => e2.occludedBy === a.id);
      });
      if (mutual) { a.completed = null; a.completion = null; a.occludedRatio = 0; a.evidence = []; }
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
      stripeFields: induceStripeField(shapes),
      gridFields: induceGrid(shapes),
      arrays: induceArray(shapes),
      bandFields: induceBandField(shapes),
      scatterFields: induceScatterField(shapes),
      typeBlocks: induceTypeBlocks(shapes),
      massingFields: induceMassingField(shapes),
      glyphFields: induceGlyphField(shapes),
      pathFields: inducePathField(shapes),
      recompositeAgreement: checked ? round(agree / checked, 4) : null
    };
  }

  const api = { completeShape, induceConcentric, induceStripeField, induceGrid, induceArray, induceBandField, induceScatterField, induceTypeBlocks, induceMassingField, induceGlyphField, inducePathField, analyzeComposition, overlapArea };
  global.RECComposition = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
