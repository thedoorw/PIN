// REC geometry replacement layer: contour -> semantic geometry parameters.
// Input contours are polygons (sampled from VTracer SVG paths). Each contour is
// matched against CIRCLE / ELLIPSE / RECTANGLE / RING / ARC_BAND / ARC_SECTOR /
// LINE_SEGMENT / POLYGON candidates; the stored result is parameters, not a
// traced stroke. Fit quality is mask IoU against the original contour.
// Candidates remain evidence for AI review, not formal geometry.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.RAGeometryReplacement = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSION = '1.0';
  const SEMANTIC_THRESHOLD = 0.90;
  const round = (v, d = 3) => Number(Number(v).toFixed(d));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ---------- polygon basics ----------
  function cleanPoints(points) {
    const out = [];
    for (const p of points || []) {
      const x = Number(p.x), y = Number(p.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const last = out[out.length - 1];
      if (!last || Math.hypot(x - last.x, y - last.y) > 1e-6) out.push({ x, y });
    }
    if (out.length > 1) {
      const f = out[0], l = out[out.length - 1];
      if (Math.hypot(f.x - l.x, f.y - l.y) < 1e-6) out.pop();
    }
    return out;
  }
  function bboxOf(points) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of points) {
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
    }
    return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY,
      cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
  }
  function signedArea(points) {
    let a = 0;
    for (let i = 0; i < points.length; i++) {
      const p = points[i], q = points[(i + 1) % points.length];
      a += p.x * q.y - q.x * p.y;
    }
    return a / 2;
  }
  // Filled-polygon centroid and covariance (area moments).
  function moments(points) {
    let a = 0, cx = 0, cy = 0, ixx = 0, iyy = 0, ixy = 0;
    for (let i = 0; i < points.length; i++) {
      const p = points[i], q = points[(i + 1) % points.length];
      const cross = p.x * q.y - q.x * p.y;
      a += cross;
      cx += (p.x + q.x) * cross; cy += (p.y + q.y) * cross;
      ixx += (p.y * p.y + p.y * q.y + q.y * q.y) * cross;
      iyy += (p.x * p.x + p.x * q.x + q.x * q.x) * cross;
      ixy += (p.x * q.y + 2 * p.x * p.y + 2 * q.x * q.y + q.x * p.y) * cross;
    }
    a /= 2;
    if (Math.abs(a) < 1e-9) {
      const b = bboxOf(points);
      return { area: 0, centroid: { x: b.cx, y: b.cy }, cov: { xx: 0, yy: 0, xy: 0 } };
    }
    cx /= 6 * a; cy /= 6 * a;
    const exx = iyy / (12 * a), eyy = ixx / (12 * a), exy = ixy / (24 * a);
    return { area: Math.abs(a), centroid: { x: cx, y: cy },
      cov: { xx: exx - cx * cx, yy: eyy - cy * cy, xy: exy - cx * cy } };
  }
  function convexHull(points) {
    const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
    if (pts.length < 3) return pts;
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower = [], upper = [];
    for (const p of pts) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
      lower.push(p);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
      upper.push(p);
    }
    lower.pop(); upper.pop();
    return lower.concat(upper);
  }
  function minAreaRect(points) {
    const hull = convexHull(points);
    if (hull.length < 2) return null;
    let best = null;
    for (let i = 0; i < hull.length; i++) {
      const p = hull[i], q = hull[(i + 1) % hull.length];
      const angle = Math.atan2(q.y - p.y, q.x - p.x);
      const c = Math.cos(-angle), s = Math.sin(-angle);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const pt of hull) {
        const x = pt.x * c - pt.y * s, y = pt.x * s + pt.y * c;
        minX = Math.min(minX, x); minY = Math.min(minY, y);
        maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      }
      const area = (maxX - minX) * (maxY - minY);
      if (!best || area < best.area) {
        const cc = Math.cos(angle), ss = Math.sin(angle);
        const mx = (minX + maxX) / 2, my = (minY + maxY) / 2;
        best = { area, center: { x: mx * cc - my * ss, y: mx * ss + my * cc },
          width: maxX - minX, height: maxY - minY, angleDeg: angle * 180 / Math.PI };
      }
    }
    return best;
  }
  function simplify(points, epsilon) {
    if (points.length < 3) return points;
    const keep = new Uint8Array(points.length);
    keep[0] = keep[points.length - 1] = 1;
    const stack = [[0, points.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop();
      const pa = points[a], pb = points[b];
      const dx = pb.x - pa.x, dy = pb.y - pa.y, len = Math.hypot(dx, dy) || 1e-9;
      let maxD = 0, idx = -1;
      for (let i = a + 1; i < b; i++) {
        const d = Math.abs((points[i].x - pa.x) * dy - (points[i].y - pa.y) * dx) / len;
        if (d > maxD) { maxD = d; idx = i; }
      }
      if (maxD > epsilon && idx > 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
    }
    return points.filter((_, i) => keep[i]);
  }
  // Algebraic (Kasa) circle fit to boundary points.
  function fitCircle(points) {
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0, sz = 0;
    const n = points.length;
    for (const p of points) {
      const z = p.x * p.x + p.y * p.y;
      sx += p.x; sy += p.y; sxx += p.x * p.x; syy += p.y * p.y; sxy += p.x * p.y;
      sxz += p.x * z; syz += p.y * z; sz += z;
    }
    // Solve [sxx sxy sx; sxy syy sy; sx sy n] [A B C]^T = [sxz syz sz]
    const m = [[sxx, sxy, sx, sxz], [sxy, syy, sy, syz], [sx, sy, n, sz]];
    for (let col = 0; col < 3; col++) {
      let piv = col;
      for (let r = col + 1; r < 3; r++) if (Math.abs(m[r][col]) > Math.abs(m[piv][col])) piv = r;
      if (Math.abs(m[piv][col]) < 1e-12) return null;
      [m[col], m[piv]] = [m[piv], m[col]];
      for (let r = 0; r < 3; r++) {
        if (r === col) continue;
        const f = m[r][col] / m[col][col];
        for (let k = col; k < 4; k++) m[r][k] -= f * m[col][k];
      }
    }
    const A = m[0][3] / m[0][0], B = m[1][3] / m[1][1], C = m[2][3] / m[2][2];
    const center = { x: A / 2, y: B / 2 };
    const radius = Math.sqrt(Math.max(0, C + center.x ** 2 + center.y ** 2));
    if (!Number.isFinite(radius) || radius <= 0) return null;
    let residual = 0;
    for (const p of points) residual += Math.abs(Math.hypot(p.x - center.x, p.y - center.y) - radius);
    return { center, radius, meanResidual: residual / n };
  }
  function percentile(sorted, q) {
    if (!sorted.length) return 0;
    return sorted[clamp(Math.floor(q * sorted.length), 0, sorted.length - 1)];
  }
  // Angular span of points around a center: largest empty gap defines the ends.
  function angularSpan(points, center) {
    const angles = points.map(p => Math.atan2(p.y - center.y, p.x - center.x)).sort((a, b) => a - b);
    if (!angles.length) return null;
    let maxGap = -1, gapEnd = 0;
    for (let i = 0; i < angles.length; i++) {
      const next = angles[(i + 1) % angles.length] + (i === angles.length - 1 ? Math.PI * 2 : 0);
      const gap = next - angles[i];
      if (gap > maxGap) { maxGap = gap; gapEnd = i; }
    }
    const start = angles[(gapEnd + 1) % angles.length];
    const span = Math.PI * 2 - maxGap;
    return { startDeg: start * 180 / Math.PI, spanDeg: span * 180 / Math.PI,
      endDeg: (start + span) * 180 / Math.PI };
  }

  // ---------- mask IoU ----------
  function buildMask(points, resolution = 160, holes = []) {
    const b = bboxOf(points);
    const padX = Math.max(2, b.width * 0.08), padY = Math.max(2, b.height * 0.08);
    const minX = b.minX - padX, minY = b.minY - padY;
    const w = b.width + padX * 2, h = b.height + padY * 2;
    const step = Math.max(w, h) / resolution;
    const nx = Math.max(4, Math.round(w / step)), ny = Math.max(4, Math.round(h / step));
    const mask = new Uint8Array(nx * ny);
    let count = 0;
    for (let row = 0; row < ny; row++) {
      const y = minY + (row + 0.5) * (h / ny);
      const hits = [];
      for (let i = 0; i < points.length; i++) {
        const p = points[i], q = points[(i + 1) % points.length];
        if ((p.y <= y && q.y > y) || (q.y <= y && p.y > y)) {
          hits.push(p.x + (y - p.y) / (q.y - p.y) * (q.x - p.x));
        }
      }
      for (const hole of holes) {
        for (let i = 0; i < hole.length; i++) {
          const p = hole[i], q = hole[(i + 1) % hole.length];
          if ((p.y <= y && q.y > y) || (q.y <= y && p.y > y)) {
            hits.push(p.x + (y - p.y) / (q.y - p.y) * (q.x - p.x));
          }
        }
      }
      hits.sort((a, c) => a - c);
      // Cell-center sampling, same points candidate shapes are tested at,
      // so thin shapes are not inflated by span rounding.
      for (let col = 0; col < nx; col++) {
        const x = minX + (col + 0.5) * (w / nx);
        let inside = false;
        for (let k = 0; k + 1 < hits.length; k += 2) {
          if (x >= hits[k] && x < hits[k + 1]) { inside = true; break; }
        }
        if (inside) { mask[row * nx + col] = 1; count++; }
      }
    }
    return { mask, nx, ny, minX, minY, w, h, count, bbox: b };
  }
  function angleInSpan(deg, startDeg, spanDeg) {
    let d = (deg - startDeg) % 360;
    if (d < 0) d += 360;
    return d <= spanDeg;
  }
  function shapeContains(shape, x, y) {
    const p = shape.parameters;
    switch (shape.type) {
      case 'CIRCLE': return Math.hypot(x - p.center.x, y - p.center.y) <= p.radius;
      case 'RING': {
        const r = Math.hypot(x - p.center.x, y - p.center.y);
        return r <= p.outerRadius && r >= p.innerRadius;
      }
      case 'ELLIPSE': {
        const a = (p.angleDeg || 0) * Math.PI / 180, c = Math.cos(-a), s = Math.sin(-a);
        const dx = x - p.center.x, dy = y - p.center.y;
        const u = dx * c - dy * s, v = dx * s + dy * c;
        return (u / p.radiusX) ** 2 + (v / p.radiusY) ** 2 <= 1;
      }
      case 'RECTANGLE': {
        const a = (p.angleDeg || 0) * Math.PI / 180, c = Math.cos(-a), s = Math.sin(-a);
        const dx = x - p.center.x, dy = y - p.center.y;
        return Math.abs(dx * c - dy * s) <= p.width / 2 && Math.abs(dx * s + dy * c) <= p.height / 2;
      }
      case 'ARC_BAND': case 'ARC_SECTOR': {
        const r = Math.hypot(x - p.center.x, y - p.center.y);
        if (r > p.outerRadius || r < (p.innerRadius || 0)) return false;
        const deg = Math.atan2(y - p.center.y, x - p.center.x) * 180 / Math.PI;
        return angleInSpan(deg, p.startAngleDeg, p.spanDeg);
      }
      case 'LINE_SEGMENT': {
        const dx = p.end.x - p.start.x, dy = p.end.y - p.start.y;
        const len2 = dx * dx + dy * dy || 1e-9;
        const t = ((x - p.start.x) * dx + (y - p.start.y) * dy) / len2;
        if (t < 0 || t > 1) return false;
        const px = p.start.x + t * dx, py = p.start.y + t * dy;
        return Math.hypot(x - px, y - py) <= p.width / 2;
      }
      case 'POLYGON': case 'FREEFORM': {
        let inside = false;
        for (const pts of [p.points, ...(p.holes || [])]) {
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const a = pts[i], b = pts[j];
            if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside;
          }
        }
        return inside;
      }
      default: return false;
    }
  }
  function maskIoU(maskInfo, shape) {
    const { mask, nx, ny, minX, minY, w, h } = maskInfo;
    let inter = 0, union = 0;
    for (let row = 0; row < ny; row++) {
      const y = minY + (row + 0.5) * (h / ny);
      for (let col = 0; col < nx; col++) {
        const x = minX + (col + 0.5) * (w / nx);
        const a = mask[row * nx + col] === 1;
        const b = shapeContains(shape, x, y);
        if (a && b) inter++;
        if (a || b) union++;
      }
    }
    return union ? inter / union : 0;
  }

  // ---------- candidate generation ----------
  function candidatesFor(points, mom, bbox) {
    const out = [];
    const add = (type, parameters) => out.push({ type, parameters });
    const diag = Math.hypot(bbox.width, bbox.height) || 1;

    // RECTANGLE: axis-aligned bbox + minimum-area rotated rect.
    add('RECTANGLE', { center: { x: bbox.cx, y: bbox.cy }, width: bbox.width, height: bbox.height, angleDeg: 0 });
    const mar = minAreaRect(points);
    if (mar && Math.abs(((mar.angleDeg % 90) + 90) % 90) > 1.5) {
      add('RECTANGLE', { center: mar.center, width: mar.width, height: mar.height, angleDeg: mar.angleDeg });
    }

    // CIRCLE: bbox center and centroid variants.
    const rBox = (bbox.width + bbox.height) / 4;
    add('CIRCLE', { center: { x: bbox.cx, y: bbox.cy }, radius: rBox });
    add('CIRCLE', { center: { ...mom.centroid }, radius: Math.sqrt(mom.area / Math.PI) || rBox });

    // ELLIPSE: bbox axes + PCA axes from area moments.
    add('ELLIPSE', { center: { x: bbox.cx, y: bbox.cy }, radiusX: bbox.width / 2, radiusY: bbox.height / 2, angleDeg: 0 });
    const { xx, yy, xy } = mom.cov;
    const trace = xx + yy, det = Math.sqrt(Math.max(0, (xx - yy) ** 2 / 4 + xy * xy));
    const l1 = trace / 2 + det, l2 = Math.max(1e-9, trace / 2 - det);
    const pcaAngle = 0.5 * Math.atan2(2 * xy, xx - yy);
    if (l1 > 0) {
      add('ELLIPSE', { center: { ...mom.centroid }, radiusX: 2 * Math.sqrt(l1), radiusY: 2 * Math.sqrt(l2),
        angleDeg: pcaAngle * 180 / Math.PI });
    }

    // LINE_SEGMENT: PCA major axis, only when clearly elongated.
    if (l1 > 0 && Math.sqrt(l1 / l2) > 2.2) {
      const ux = Math.cos(pcaAngle), uy = Math.sin(pcaAngle);
      let tMin = Infinity, tMax = -Infinity, sMin = Infinity, sMax = -Infinity;
      for (const p of points) {
        const dx = p.x - mom.centroid.x, dy = p.y - mom.centroid.y;
        const t = dx * ux + dy * uy, s = -dx * uy + dy * ux;
        tMin = Math.min(tMin, t); tMax = Math.max(tMax, t);
        sMin = Math.min(sMin, s); sMax = Math.max(sMax, s);
      }
      const sMid = (sMin + sMax) / 2;
      add('LINE_SEGMENT', {
        start: { x: mom.centroid.x + tMin * ux - sMid * uy, y: mom.centroid.y + tMin * uy + sMid * ux },
        end: { x: mom.centroid.x + tMax * ux - sMid * uy, y: mom.centroid.y + tMax * uy + sMid * ux },
        width: Math.max(0.5, sMax - sMin)
      });
    }

    // RING / ARC_BAND / ARC_SECTOR from a circle fit to the boundary.
    // Refit on outer-arc points only: inner-arc and radial-edge points bias
    // the algebraic fit, while points exactly on one circle fit exactly.
    let fit = fitCircle(points);
    for (let iter = 0; fit && iter < 3; iter++) {
      const radii = points.map(p => Math.hypot(p.x - fit.center.x, p.y - fit.center.y));
      const rMax = percentile([...radii].sort((a, b) => a - b), 0.97);
      const outer = points.filter((_, idx) => radii[idx] > rMax * 0.92);
      if (outer.length < 5 || outer.length === points.length) break;
      const refit = fitCircle(outer);
      if (!refit) break;
      fit = refit;
    }
    if (fit && fit.radius < diag * 4) {
      const radii = points.map(p => Math.hypot(p.x - fit.center.x, p.y - fit.center.y)).sort((a, b) => a - b);
      const rOuter = percentile(radii, 0.97);
      const outerPts = points.filter(p => Math.hypot(p.x - fit.center.x, p.y - fit.center.y) > rOuter * 0.82);
      const span = angularSpan(outerPts.length >= 3 ? outerPts : points, fit.center);
      const innerCandidates = [percentile(radii, 0.03), percentile(radii, 0.25)]
        .filter(r => r > rOuter * 0.18 && r < rOuter * 0.92);
      if (span && span.spanDeg > 345) {
        for (const rInner of innerCandidates) {
          add('RING', { center: fit.center, outerRadius: rOuter, innerRadius: rInner });
        }
      } else if (span && span.spanDeg > 15) {
        for (const rInner of innerCandidates) {
          add('ARC_BAND', { center: fit.center, outerRadius: rOuter, innerRadius: rInner,
            startAngleDeg: span.startDeg, endAngleDeg: span.endDeg, spanDeg: span.spanDeg });
        }
        add('ARC_SECTOR', { center: fit.center, outerRadius: rOuter, innerRadius: 0,
          startAngleDeg: span.startDeg, endAngleDeg: span.endDeg, spanDeg: span.spanDeg });
      }
    }
    return out;
  }

  function roundParams(value) {
    if (Array.isArray(value)) return value.map(roundParams);
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value)) out[k] = roundParams(v);
      return out;
    }
    return typeof value === 'number' ? round(value) : value;
  }

  function classifyContour(rawPoints, options = {}) {
    const points = cleanPoints(rawPoints);
    const threshold = options.threshold ?? SEMANTIC_THRESHOLD;
    if (points.length < 3) {
      return { type: 'FREEFORM', parameters: { points }, iou: 0, replaced: false,
        pointCount: points.length, area: 0, candidates: [], reason: 'degenerate contour' };
    }
    const holes = (options.holes || []).map(cleanPoints).filter(h => h.length >= 3);
    const bbox = bboxOf(points);
    let mom = moments(points);
    if (holes.length) {
      // Combine area moments with holes subtracted.
      let area = mom.area, cx = mom.centroid.x * area, cy = mom.centroid.y * area;
      const parts = [{ ...mom, sign: 1 }];
      for (const hole of holes) {
        const hm = moments(hole);
        parts.push({ ...hm, sign: -1 });
        area -= hm.area; cx -= hm.centroid.x * hm.area; cy -= hm.centroid.y * hm.area;
      }
      if (area > 1e-9) {
        const centroid = { x: cx / area, y: cy / area };
        const cov = { xx: 0, yy: 0, xy: 0 };
        for (const part of parts) {
          const dx = part.centroid.x - centroid.x, dy = part.centroid.y - centroid.y;
          cov.xx += part.sign * part.area * (part.cov.xx + dx * dx);
          cov.yy += part.sign * part.area * (part.cov.yy + dy * dy);
          cov.xy += part.sign * part.area * (part.cov.xy + dx * dy);
        }
        cov.xx /= area; cov.yy /= area; cov.xy /= area;
        mom = { area, centroid, cov };
      }
    }
    const maskInfo = buildMask(points, options.resolution || 160, holes);
    const scored = candidatesFor(holes.length ? [...points, ...holes.flat()] : points, mom, bbox)
      .map(c => ({ ...c, iou: round(maskIoU(maskInfo, c), 4) }))
      .sort((a, b) => b.iou - a.iou);

    // Polygon fallback: fewest vertices that still explain the contour.
    const diag = Math.hypot(bbox.width, bbox.height) || 1;
    let polygon = null;
    for (const epsFactor of [0.02, 0.01, 0.005, 0.0025]) {
      const pts = simplify(points, diag * epsFactor);
      if (pts.length < 3) continue;
      const shape = { type: 'POLYGON', parameters: { points: pts,
        ...(holes.length ? { holes: holes.map(h => simplify(h, diag * epsFactor)) } : {}) } };
      const iou = maskIoU(maskInfo, shape);
      polygon = { ...shape, iou: round(iou, 4) };
      if (iou >= 0.97) break;
    }

    let best = scored[0];
    // Prefer the simpler / more semantic name when fits are near-tied:
    // a thin rectangle is a line segment, a near-round ellipse is a circle.
    if (best && best.iou >= threshold) {
      const near = scored.filter(c => c.iou >= best.iou - 0.015 && c.iou >= threshold);
      const line = near.find(c => c.type === 'LINE_SEGMENT');
      const circle = near.find(c => c.type === 'CIRCLE');
      if (line && best.type === 'RECTANGLE' &&
          Math.max(best.parameters.width, best.parameters.height) /
          Math.max(1e-9, Math.min(best.parameters.width, best.parameters.height)) > 6) best = line;
      else if (circle && best.type === 'ELLIPSE' &&
          Math.max(best.parameters.radiusX, best.parameters.radiusY) /
          Math.max(1e-9, Math.min(best.parameters.radiusX, best.parameters.radiusY)) < 1.08) best = circle;
    }
    let chosen, replaced, reason;
    if (best && best.iou >= threshold) {
      chosen = best; replaced = true; reason = `semantic match IoU ${best.iou} >= ${threshold}`;
    } else if (polygon && polygon.iou >= 0.95 && polygon.parameters.points.length <= 16) {
      chosen = polygon; replaced = true; reason = 'polygon vertices explain contour';
    } else {
      chosen = { type: 'FREEFORM', parameters: polygon ? polygon.parameters : { points },
        iou: polygon ? polygon.iou : 0 };
      replaced = false; reason = 'no semantic candidate above threshold; kept simplified outline';
    }
    return {
      type: chosen.type,
      parameters: roundParams(chosen.parameters),
      iou: chosen.iou,
      replaced,
      reason,
      pointCount: points.length,
      area: round(mom.area, 1),
      bbox: roundParams({ x: bbox.minX, y: bbox.minY, width: bbox.width, height: bbox.height }),
      candidates: scored.slice(0, 4).map(c => ({ type: c.type, iou: c.iou }))
    };
  }

  function pointInPolygon(point, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[i], b = polygon[j];
      if ((a.y > point.y) !== (b.y > point.y) &&
          point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }

  // ---------- SVG path parsing (VTracer output) ----------
  function parseSvgContours(svg) {
    const contours = [];
    const pathRe = /<path\b[^>]*\bd="([^"]+)"[^>]*>/g;
    let m;
    while ((m = pathRe.exec(svg))) {
      const tag = m[0];
      const fill = (tag.match(/\bfill="([^"]+)"/) || [])[1] || '#000000';
      const subs = parsePathData(m[1]).filter(sub => sub.length >= 3)
        .map(points => ({ points, area: Math.abs(signedArea(points)) }))
        .sort((a, b) => b.area - a.area);
      const placed = [];
      for (const sub of subs) {
        // A subpath inside an earlier (larger) subpath of the same path is a
        // hole (VTracer even-odd); disjoint subpaths are separate contours.
        const host = placed.find(c => pointInPolygon(sub.points[0], c.points) &&
          !(c.holes || []).some(h => pointInPolygon(sub.points[0], h)));
        if (host) (host.holes = host.holes || []).push(sub.points);
        else { const contour = { fill, points: sub.points }; placed.push(contour); contours.push(contour); }
      }
    }
    return contours;
  }
  function parsePathData(d) {
    const tokens = d.match(/[MLHVCSQTAZmlhvcsqtaz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
    const subpaths = [];
    let i = 0, cmd = '', cur = { x: 0, y: 0 }, start = null, pts = null, prevCtrl = null;
    const num = () => Number(tokens[i++]);
    const push = p => { pts.push(p); cur = p; };
    const cubic = (p1, p2, p3) => {
      const p0 = cur, steps = 16;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps, u = 1 - t;
        push({ x: u ** 3 * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t ** 3 * p3.x,
               y: u ** 3 * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t ** 3 * p3.y });
      }
      prevCtrl = p2;
    };
    const quad = (p1, p2) => {
      const p0 = cur, steps = 12;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps, u = 1 - t;
        push({ x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
               y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y });
      }
      prevCtrl = p1;
    };
    while (i < tokens.length) {
      if (/[A-Za-z]/.test(tokens[i])) { cmd = tokens[i++]; }
      const rel = cmd === cmd.toLowerCase();
      const C = cmd.toUpperCase();
      const pt = () => { const x = num(), y = num(); return rel ? { x: cur.x + x, y: cur.y + y } : { x, y }; };
      if (C === 'Z') {
        if (pts && pts.length) subpaths.push(pts);
        pts = null; if (start) cur = start; prevCtrl = null; cmd = '';
      } else if (C === 'M') {
        if (pts && pts.length) subpaths.push(pts);
        const p = pt(); pts = [p]; cur = p; start = p; prevCtrl = null; cmd = rel ? 'l' : 'L';
      } else if (C === 'L') { push(pt()); prevCtrl = null; }
      else if (C === 'H') { const x = num(); push({ x: rel ? cur.x + x : x, y: cur.y }); prevCtrl = null; }
      else if (C === 'V') { const y = num(); push({ x: cur.x, y: rel ? cur.y + y : y }); prevCtrl = null; }
      else if (C === 'C') { const p1 = pt(), p2 = pt(), p3 = pt(); cubic(p1, p2, p3); }
      else if (C === 'S') {
        const p1 = prevCtrl ? { x: 2 * cur.x - prevCtrl.x, y: 2 * cur.y - prevCtrl.y } : { ...cur };
        const p2 = pt(), p3 = pt(); cubic(p1, p2, p3);
      } else if (C === 'Q') { const p1 = pt(), p2 = pt(); quad(p1, p2); }
      else if (C === 'T') {
        const p1 = prevCtrl ? { x: 2 * cur.x - prevCtrl.x, y: 2 * cur.y - prevCtrl.y } : { ...cur };
        quad(p1, pt());
      } else if (C === 'A') {
        const rx = num(), ry = num(); num(); const large = num(), sweep = num();
        const p = pt();
        arcTo(pts, cur, rx, ry, large, sweep, p); cur = p; prevCtrl = null;
      } else { i++; }
    }
    if (pts && pts.length) subpaths.push(pts);
    return subpaths;
  }
  function arcTo(pts, from, rx, ry, large, sweep, to) {
    // Endpoint-to-center conversion (no x-axis rotation; VTracer emits cubics,
    // this covers hand-authored arcs).
    if (!rx || !ry) { pts.push(to); return; }
    rx = Math.abs(rx); ry = Math.abs(ry);
    const dx = (from.x - to.x) / 2, dy = (from.y - to.y) / 2;
    const lambda = dx * dx / (rx * rx) + dy * dy / (ry * ry);
    if (lambda > 1) { rx *= Math.sqrt(lambda); ry *= Math.sqrt(lambda); }
    const numv = rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx;
    const denv = rx * rx * dy * dy + ry * ry * dx * dx;
    const co = (large !== sweep ? 1 : -1) * Math.sqrt(Math.max(0, numv / denv));
    const cx = co * rx * dy / ry + (from.x + to.x) / 2;
    const cy = -co * ry * dx / rx + (from.y + to.y) / 2;
    const a0 = Math.atan2((from.y - cy) / ry, (from.x - cx) / rx);
    let a1 = Math.atan2((to.y - cy) / ry, (to.x - cx) / rx);
    let delta = a1 - a0;
    if (sweep && delta < 0) delta += Math.PI * 2;
    if (!sweep && delta > 0) delta -= Math.PI * 2;
    const steps = Math.max(4, Math.ceil(Math.abs(delta) / (Math.PI / 24)));
    for (let s = 1; s <= steps; s++) {
      const a = a0 + delta * s / steps;
      pts.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
    }
  }

  // ---------- batch replacement + rendering ----------
  function replaceContours(contours, options = {}) {
    const minArea = options.minArea ?? 4;
    const shapes = [];
    let skipped = 0;
    contours.forEach((contour, index) => {
      const result = classifyContour(contour.points, { ...options, holes: contour.holes || [] });
      if (result.area < minArea) { skipped++; return; }
      shapes.push({ id: `shape-${String(index + 1).padStart(3, '0')}`,
        fill: contour.fill || '#000000', ...result });
    });
    const typeCounts = {};
    let areaSum = 0, weighted = 0, iouSum = 0, replacedCount = 0;
    for (const s of shapes) {
      typeCounts[s.type] = (typeCounts[s.type] || 0) + 1;
      areaSum += s.area; weighted += s.area * s.iou; iouSum += s.iou;
      if (s.replaced) replacedCount++;
    }
    return {
      kind: 'rec-geometry-replacement', version: VERSION,
      classification: 'CANDIDATE_PARAMETERS_REQUIRES_REVIEW',
      shapes,
      summary: {
        contourCount: contours.length, shapeCount: shapes.length, skippedSmall: skipped,
        replacedCount, freeformCount: shapes.length - replacedCount,
        replacementRate: shapes.length ? round(replacedCount / shapes.length, 4) : 0,
        meanIoU: shapes.length ? round(iouSum / shapes.length, 4) : 0,
        areaWeightedIoU: areaSum ? round(weighted / areaSum, 4) : 0,
        typeCounts
      }
    };
  }
  function shapeToSvg(shape) {
    const p = shape.parameters, fill = shape.fill || '#000';
    const f = v => round(v, 2);
    switch (shape.type) {
      case 'CIRCLE': return `<circle cx="${f(p.center.x)}" cy="${f(p.center.y)}" r="${f(p.radius)}" fill="${fill}"/>`;
      case 'ELLIPSE': return `<ellipse cx="${f(p.center.x)}" cy="${f(p.center.y)}" rx="${f(p.radiusX)}" ry="${f(p.radiusY)}" transform="rotate(${f(p.angleDeg || 0)} ${f(p.center.x)} ${f(p.center.y)})" fill="${fill}"/>`;
      case 'RECTANGLE': return `<rect x="${f(p.center.x - p.width / 2)}" y="${f(p.center.y - p.height / 2)}" width="${f(p.width)}" height="${f(p.height)}" transform="rotate(${f(p.angleDeg || 0)} ${f(p.center.x)} ${f(p.center.y)})" fill="${fill}"/>`;
      case 'RING': return `<path d="${ringPath(p)}" fill="${fill}" fill-rule="evenodd"/>`;
      case 'ARC_BAND': case 'ARC_SECTOR': return `<path d="${arcPath(p)}" fill="${fill}"/>`;
      case 'LINE_SEGMENT': return `<line x1="${f(p.start.x)}" y1="${f(p.start.y)}" x2="${f(p.end.x)}" y2="${f(p.end.y)}" stroke="${fill}" stroke-width="${f(p.width)}"/>`;
      default: {
        if (p.holes?.length) {
          const d = [p.points, ...p.holes].map(ring =>
            'M' + ring.map(pt => `${f(pt.x)} ${f(pt.y)}`).join('L') + 'Z').join('');
          return `<path d="${d}" fill="${fill}" fill-rule="evenodd"/>`;
        }
        return `<polygon points="${p.points.map(pt => `${f(pt.x)},${f(pt.y)}`).join(' ')}" fill="${fill}"/>`;
      }
    }
  }
  function ringPath(p) {
    const { center: c, outerRadius: ro, innerRadius: ri } = p;
    return `M ${c.x - ro} ${c.y} a ${ro} ${ro} 0 1 0 ${ro * 2} 0 a ${ro} ${ro} 0 1 0 ${-ro * 2} 0 ` +
           `M ${c.x - ri} ${c.y} a ${ri} ${ri} 0 1 0 ${ri * 2} 0 a ${ri} ${ri} 0 1 0 ${-ri * 2} 0`;
  }
  function arcPath(p) {
    const a0 = p.startAngleDeg * Math.PI / 180, a1 = p.endAngleDeg * Math.PI / 180;
    const pt = (r, a) => `${round(p.center.x + r * Math.cos(a), 2)} ${round(p.center.y + r * Math.sin(a), 2)}`;
    const large = p.spanDeg > 180 ? 1 : 0, ri = p.innerRadius || 0;
    if (!ri) return `M ${round(p.center.x, 2)} ${round(p.center.y, 2)} L ${pt(p.outerRadius, a0)} A ${p.outerRadius} ${p.outerRadius} 0 ${large} 1 ${pt(p.outerRadius, a1)} Z`;
    return `M ${pt(p.outerRadius, a0)} A ${p.outerRadius} ${p.outerRadius} 0 ${large} 1 ${pt(p.outerRadius, a1)} L ${pt(ri, a1)} A ${ri} ${ri} 0 ${large} 0 ${pt(ri, a0)} Z`;
  }
  function shapesToSvg(shapes, width, height) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">` +
      shapes.map(shapeToSvg).join('') + '</svg>';
  }

  return { VERSION, SEMANTIC_THRESHOLD, cleanPoints, bboxOf, moments, convexHull,
    minAreaRect, simplify, fitCircle, angularSpan, buildMask, maskIoU, shapeContains,
    classifyContour, parseSvgContours, parsePathData, replaceContours, shapeToSvg, shapesToSvg };
});
