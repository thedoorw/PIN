// REC layer components: semantic shapes -> editable layer components that can
// be rearranged (move / scale / rotate / recolor / reorder / hide / duplicate).
// Grouping heuristics, in priority order:
//   CONCENTRIC  shapes sharing a center (rings, arc bands, circles)
//   STRIPE_FIELD parallel line segments with regular pitch
//   GRID_CELLS  axis-aligned rectangles sharing grid coordinates
//   CLUSTER     same fill and touching/near bounding boxes
//   SINGLE      everything else
// Transforms are stored per component and applied to member shape parameters,
// so rearrangement exports parameters, not a flattened trace.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.RECLayerComponents = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSION = '1.0';
  const round = (v, d = 3) => Number(Number(v).toFixed(d));
  const clone = v => JSON.parse(JSON.stringify(v));

  function shapeBBox(shape) {
    if (shape.bbox) {
      const b = shape.bbox;
      return { minX: b.x, minY: b.y, maxX: b.x + b.width, maxY: b.y + b.height,
        width: b.width, height: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
    }
    const p = shape.parameters;
    if (p.center) {
      const r = Math.max(p.radius || 0, p.outerRadius || 0, p.radiusX || 0, p.radiusY || 0,
        (p.width || 0) / 2, (p.height || 0) / 2);
      return { minX: p.center.x - r, minY: p.center.y - r, maxX: p.center.x + r, maxY: p.center.y + r,
        width: r * 2, height: r * 2, cx: p.center.x, cy: p.center.y };
    }
    const pts = p.points || [p.start, p.end].filter(Boolean);
    const xs = pts.map(q => q.x), ys = pts.map(q => q.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY,
      cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
  }
  function unionBBox(boxes) {
    const minX = Math.min(...boxes.map(b => b.minX)), minY = Math.min(...boxes.map(b => b.minY));
    const maxX = Math.max(...boxes.map(b => b.maxX)), maxY = Math.max(...boxes.map(b => b.maxY));
    return { x: round(minX), y: round(minY), width: round(maxX - minX), height: round(maxY - minY),
      cx: round((minX + maxX) / 2), cy: round((minY + maxY) / 2) };
  }

  function groupShapes(shapes, options = {}) {
    const centerTol = options.centerTol ?? 6;
    const nearGap = options.nearGap ?? 8;
    const used = new Set();
    const groups = [];
    const take = (kind, members, evidence) => {
      members.forEach(m => used.add(m.id));
      groups.push({ kind, memberIds: members.map(m => m.id), evidence });
    };

    // CONCENTRIC: shared center among center-bearing shapes.
    const centered = shapes.filter(s => s.parameters.center &&
      ['CIRCLE', 'RING', 'ARC_BAND', 'ARC_SECTOR', 'ELLIPSE'].includes(s.type));
    const centerClusters = [];
    for (const s of centered) {
      const c = s.parameters.center;
      const cluster = centerClusters.find(k => Math.hypot(k.center.x - c.x, k.center.y - c.y) <= centerTol);
      if (cluster) cluster.members.push(s);
      else centerClusters.push({ center: { ...c }, members: [s] });
    }
    for (const cluster of centerClusters) {
      if (cluster.members.length >= 2) {
        take('CONCENTRIC', cluster.members,
          { center: { x: round(cluster.center.x), y: round(cluster.center.y) },
            radii: cluster.members.map(m => round(m.parameters.outerRadius || m.parameters.radius || m.parameters.radiusX || 0)) });
      }
    }

    // STRIPE_FIELD: parallel line segments, similar width, regular pitch.
    const lines = shapes.filter(s => !used.has(s.id) && s.type === 'LINE_SEGMENT');
    const angleOf = s => Math.atan2(s.parameters.end.y - s.parameters.start.y,
      s.parameters.end.x - s.parameters.start.x) * 180 / Math.PI;
    const stripeGroups = [];
    for (const s of lines) {
      const a = ((angleOf(s) % 180) + 180) % 180;
      const group = stripeGroups.find(g => Math.abs(g.angle - a) < 3 &&
        Math.abs(g.width - s.parameters.width) <= Math.max(2, g.width * 0.25));
      if (group) group.members.push(s);
      else stripeGroups.push({ angle: a, width: s.parameters.width, members: [s] });
    }
    for (const group of stripeGroups) {
      if (group.members.length >= 3) {
        const rad = group.angle * Math.PI / 180, nx = -Math.sin(rad), ny = Math.cos(rad);
        const offsets = group.members.map(m => m.parameters.start.x * nx + m.parameters.start.y * ny)
          .sort((a, b) => a - b);
        const pitches = offsets.slice(1).map((v, i) => round(v - offsets[i], 2));
        const mean = pitches.reduce((a, b) => a + b, 0) / pitches.length;
        const cv = mean > 0 ? Math.sqrt(pitches.reduce((a, b) => a + (b - mean) ** 2, 0) / pitches.length) / mean : 1;
        if (cv > 0.15) continue; // irregular spacing: not a stripe field (e.g. maze walls)
        take('STRIPE_FIELD', group.members,
          { angleDeg: round(group.angle, 2), width: round(group.width, 2), pitches });
      }
    }

    // GRID_CELLS: axis-aligned rectangles sharing x or y coordinates.
    const rects = shapes.filter(s => !used.has(s.id) && s.type === 'RECTANGLE' &&
      Math.abs(((s.parameters.angleDeg || 0) % 90)) < 1.5);
    if (rects.length >= 3) {
      const xs = new Set(), ys = new Set();
      rects.forEach(r => {
        xs.add(round(r.parameters.center.x - r.parameters.width / 2));
        xs.add(round(r.parameters.center.x + r.parameters.width / 2));
        ys.add(round(r.parameters.center.y - r.parameters.height / 2));
        ys.add(round(r.parameters.center.y + r.parameters.height / 2));
      });
      const shared = rects.filter(r => {
        const x0 = round(r.parameters.center.x - r.parameters.width / 2);
        const y0 = round(r.parameters.center.y - r.parameters.height / 2);
        return rects.some(o => o !== r &&
          (Math.abs(round(o.parameters.center.x - o.parameters.width / 2) - x0) <= 2 ||
           Math.abs(round(o.parameters.center.y - o.parameters.height / 2) - y0) <= 2));
      });
      if (shared.length >= 3) {
        take('GRID_CELLS', shared, { x: [...xs].sort((a, b) => a - b), y: [...ys].sort((a, b) => a - b) });
      }
    }

    // CLUSTER: same fill, touching or near bounding boxes (union-find).
    const rest = shapes.filter(s => !used.has(s.id));
    const parent = new Map(rest.map(s => [s.id, s.id]));
    const find = id => parent.get(id) === id ? id : (parent.set(id, find(parent.get(id))), parent.get(id));
    for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) {
      const a = rest[i], b = rest[j];
      if (a.fill !== b.fill) continue;
      const ba = shapeBBox(a), bb = shapeBBox(b);
      const overlap = ba.minX - nearGap <= bb.maxX && bb.minX - nearGap <= ba.maxX &&
                      ba.minY - nearGap <= bb.maxY && bb.minY - nearGap <= ba.maxY;
      if (overlap) parent.set(find(a.id), find(b.id));
    }
    const clusters = new Map();
    for (const s of rest) {
      const rootId = find(s.id);
      if (!clusters.has(rootId)) clusters.set(rootId, []);
      clusters.get(rootId).push(s);
    }
    for (const members of clusters.values()) {
      if (members.length >= 2) take('CLUSTER', members, { fill: members[0].fill });
      else take('SINGLE', members, { type: members[0].type });
    }

    const byId = new Map(shapes.map(s => [s.id, s]));
    const orderOf = id => shapes.findIndex(s => s.id === id);
    const components = groups.map((g, i) => {
      const members = g.memberIds.map(id => byId.get(id));
      return {
        id: `layer-${String(i + 1).padStart(2, '0')}`,
        kind: g.kind,
        name: `${g.kind} ${i + 1}`,
        memberIds: g.memberIds,
        fills: [...new Set(members.map(m => m.fill))],
        types: [...new Set(members.map(m => m.type))],
        bbox: unionBBox(members.map(shapeBBox)),
        evidence: g.evidence,
        order: Math.min(...g.memberIds.map(orderOf)),
        transform: { dx: 0, dy: 0, scale: 1, rotateDeg: 0, fill: null, hidden: false }
      };
    }).sort((a, b) => a.order - b.order);
    components.forEach((c, i) => {
      c.order = i;
      c.id = `layer-${String(i + 1).padStart(2, '0')}`;
      c.name = `${c.kind} ${i + 1}`;
    });
    return {
      kind: 'rec-layer-components', version: VERSION,
      classification: 'CANDIDATE_COMPONENTS_REQUIRES_REVIEW',
      components,
      summary: {
        shapeCount: shapes.length, componentCount: components.length,
        kindCounts: components.reduce((acc, c) => (acc[c.kind] = (acc[c.kind] || 0) + 1, acc), {})
      }
    };
  }

  // ---------- shape transforms ----------
  function transformPoint(p, center, t) {
    let x = (p.x - center.x) * t.scale, y = (p.y - center.y) * t.scale;
    const a = (t.rotateDeg || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return { x: round(center.x + x * c - y * s + (t.dx || 0)),
             y: round(center.y + x * s + y * c + (t.dy || 0)) };
  }
  function transformShape(shape, center, t) {
    const out = clone(shape);
    const p = out.parameters;
    const scale = t.scale ?? 1, rot = t.rotateDeg || 0;
    if (p.center) p.center = transformPoint(p.center, center, t);
    if (p.start) p.start = transformPoint(p.start, center, t);
    if (p.end) p.end = transformPoint(p.end, center, t);
    if (p.origin) p.origin = transformPoint(p.origin, center, t);
    if (Array.isArray(p.points)) p.points = p.points.map(q => transformPoint(q, center, t));
    if (Array.isArray(p.segments)) p.segments = p.segments.map(seg => ({
      start: transformPoint(seg.start, center, t),
      end: transformPoint(seg.end, center, t),
      ...(seg.width ? { width: round(seg.width * scale) } : {})
    }));
    if (Array.isArray(p.holes)) p.holes = p.holes.map(h => h.map(q => transformPoint(q, center, t)));
    for (const key of ['radius', 'outerRadius', 'innerRadius', 'radiusX', 'radiusY', 'width', 'height']) {
      if (typeof p[key] === 'number') p[key] = round(p[key] * scale);
    }
    if (typeof p.angleDeg === 'number') p.angleDeg = round(p.angleDeg + rot);
    if (typeof p.startAngleDeg === 'number') p.startAngleDeg = round(p.startAngleDeg + rot);
    if (typeof p.endAngleDeg === 'number') p.endAngleDeg = round(p.endAngleDeg + rot);
    if (t.fill) out.fill = t.fill;
    if (out.bbox) {
      const corners = [
        { x: out.bbox.x, y: out.bbox.y }, { x: out.bbox.x + out.bbox.width, y: out.bbox.y },
        { x: out.bbox.x, y: out.bbox.y + out.bbox.height },
        { x: out.bbox.x + out.bbox.width, y: out.bbox.y + out.bbox.height }
      ].map(q => transformPoint(q, center, t));
      const xs = corners.map(q => q.x), ys = corners.map(q => q.y);
      out.bbox = { x: round(Math.min(...xs)), y: round(Math.min(...ys)),
        width: round(Math.max(...xs) - Math.min(...xs)),
        height: round(Math.max(...ys) - Math.min(...ys)) };
    }
    if (typeof out.area === 'number') out.area = round(out.area * scale * scale, 1);
    return out;
  }

  // Apply component transforms; returns rearranged shapes in layer order.
  function applyComponents(shapes, components) {
    const byId = new Map(shapes.map(s => [s.id, s]));
    const out = [];
    const sorted = [...components].sort((a, b) => a.order - b.order);
    for (const component of sorted) {
      if (component.transform.hidden) continue;
      const center = { x: component.bbox.cx, y: component.bbox.cy };
      for (const id of component.memberIds) {
        const shape = byId.get(id);
        if (!shape) continue;
        const moved = transformShape(shape, center, component.transform);
        moved.componentId = component.id;
        out.push(moved);
      }
    }
    return out;
  }

  function duplicateComponent(component, newId) {
    const copy = clone(component);
    copy.id = newId;
    copy.name = component.name + ' copy';
    copy.transform = { ...copy.transform, dx: (copy.transform.dx || 0) + 24, dy: (copy.transform.dy || 0) + 24 };
    copy.order = component.order + 0.5;
    return copy;
  }

  return { VERSION, shapeBBox, unionBBox, groupShapes, transformShape, applyComponents, duplicateComponent };
});
export default globalThis.RECLayerComponents;
