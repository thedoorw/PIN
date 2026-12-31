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
    // Composite shapes (e.g. RECTANGLE minus occluding holes): a point in
    // any hole is outside. POLYGON/FREEFORM handle holes via even-odd below.
    if (p.holes?.length && shape.type !== 'POLYGON' && shape.type !== 'FREEFORM') {
      for (const hole of p.holes) if (pointInPolygon({ x, y }, hole)) return false;
    }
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
      case 'ELLIPSE_BAND': {
        const dx = x - p.center.x, dy = y - p.center.y;
        if ((dx / p.radiusX) ** 2 + (dy / p.radiusY) ** 2 > 1) return false;
        const ix = x - p.innerCenter.x, iy = y - p.innerCenter.y;
        return (ix / p.innerRadiusX) ** 2 + (iy / p.innerRadiusY) ** 2 > 1;
      }
      case 'ELLIPSE_BAND': return `<path fill-rule="evenodd" d="M${f(p.center.x - p.radiusX)} ${f(p.center.y)} a${f(p.radiusX)} ${f(p.radiusY)} 0 1 0 ${f(2 * p.radiusX)} 0 a${f(p.radiusX)} ${f(p.radiusY)} 0 1 0 ${f(-2 * p.radiusX)} 0 M${f(p.innerCenter.x - p.innerRadiusX)} ${f(p.innerCenter.y)} a${f(p.innerRadiusX)} ${f(p.innerRadiusY)} 0 1 0 ${f(2 * p.innerRadiusX)} 0 a${f(p.innerRadiusX)} ${f(p.innerRadiusY)} 0 1 0 ${f(-2 * p.innerRadiusX)} 0" fill="${fill}"/>`;
      case 'ELLIPSE_SECTOR': {
        const dx = x - p.center.x, dy = y - p.center.y;
        if ((dx / p.radiusX) ** 2 + (dy / p.radiusY) ** 2 > 1) return false;
        const deg = Math.atan2(dy / p.radiusY, dx / p.radiusX) * 180 / Math.PI;
        return angleInSpan(deg, p.startAngleDeg, p.spanDeg);
      }
      case 'RECTANGLE': {
        const a = (p.angleDeg || 0) * Math.PI / 180, c = Math.cos(-a), s = Math.sin(-a);
        const dx = x - p.center.x, dy = y - p.center.y;
        return Math.abs(dx * c - dy * s) <= p.width / 2 && Math.abs(dx * s + dy * c) <= p.height / 2;
      }
      case 'ROUNDED_RECTANGLE': {
        const dx = x - p.center.x, dy = y - p.center.y;
        const cr = p.cornerRadii;
        const r = cr
          ? (dx < 0 ? (dy < 0 ? cr.tl : cr.bl) : (dy < 0 ? cr.tr : cr.br))
          : p.radius;
        const ex = Math.abs(dx) - (p.width / 2 - r);
        const ey = Math.abs(dy) - (p.height / 2 - r);
        if (ex <= 0 && ey <= 0) return true;
        if (ex > r || ey > r) return false;
        return Math.hypot(Math.max(ex, 0), Math.max(ey, 0)) <= r;
      }
      case 'ARC_BAND': case 'ARC_SECTOR': {
        if (p.clip && (x < p.clip.minX || x > p.clip.maxX ||
            y < p.clip.minY || y > p.clip.maxY)) return false;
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
      case 'STROKE_PATH': {
        for (const seg of p.segments) {
          const half = (seg.width || p.width) / 2;
          const dx = seg.end.x - seg.start.x, dy = seg.end.y - seg.start.y;
          const len2 = dx * dx + dy * dy || 1e-9;
          const t = clamp(((x - seg.start.x) * dx + (y - seg.start.y) * dy) / len2, 0, 1);
          if (Math.hypot(x - (seg.start.x + t * dx), y - (seg.start.y + t * dy)) <= half) return true;
        }
        return false;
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

  // ---------- stroke decomposition (skeletonization) ----------
  // Mature route for connected walls (Maze) and glyph outlines (Arial):
  // Zhang-Suen thinning -> skeleton graph -> simplified stroke segments,
  // width from the distance transform (stroke-width estimation). The result
  // is editable centerline parameters, not a traced outline.
  function distanceTransform(mask, nx, ny) {
    const dist = new Float32Array(nx * ny);
    const INF = 1e6;
    for (let i = 0; i < mask.length; i++) dist[i] = mask[i] ? INF : 0;
    const d1 = 1, d2 = Math.SQRT2;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = y * nx + x;
      if (!mask[i]) continue;
      let m = dist[i];
      if (x > 0) m = Math.min(m, dist[i - 1] + d1);
      if (y > 0) m = Math.min(m, dist[i - nx] + d1);
      if (x > 0 && y > 0) m = Math.min(m, dist[i - nx - 1] + d2);
      if (x < nx - 1 && y > 0) m = Math.min(m, dist[i - nx + 1] + d2);
      dist[i] = m;
    }
    for (let y = ny - 1; y >= 0; y--) for (let x = nx - 1; x >= 0; x--) {
      const i = y * nx + x;
      if (!mask[i]) continue;
      let m = dist[i];
      if (x < nx - 1) m = Math.min(m, dist[i + 1] + d1);
      if (y < ny - 1) m = Math.min(m, dist[i + nx] + d1);
      if (x < nx - 1 && y < ny - 1) m = Math.min(m, dist[i + nx + 1] + d2);
      if (x > 0 && y < ny - 1) m = Math.min(m, dist[i + nx - 1] + d2);
      dist[i] = m;
    }
    return dist;
  }
  function thinZhangSuen(mask, nx, ny) {
    const img = Uint8Array.from(mask);
    const neighbours = (x, y) => {
      // P2..P9 clockwise from north
      return [img[(y - 1) * nx + x], img[(y - 1) * nx + x + 1], img[y * nx + x + 1],
        img[(y + 1) * nx + x + 1], img[(y + 1) * nx + x], img[(y + 1) * nx + x - 1],
        img[y * nx + x - 1], img[(y - 1) * nx + x - 1]];
    };
    let changed = true, guard = 0;
    while (changed && guard++ < 200) {
      changed = false;
      for (let step = 0; step < 2; step++) {
        const remove = [];
        for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
          const i = y * nx + x;
          if (!img[i]) continue;
          const p = neighbours(x, y);
          const count = p.reduce((a, b) => a + b, 0);
          if (count < 2 || count > 6) continue;
          let transitions = 0;
          for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) % 8]) transitions++;
          if (transitions !== 1) continue;
          if (step === 0) {
            if (p[0] * p[2] * p[4]) continue;
            if (p[2] * p[4] * p[6]) continue;
          } else {
            if (p[0] * p[2] * p[6]) continue;
            if (p[0] * p[4] * p[6]) continue;
          }
          remove.push(i);
        }
        if (remove.length) { changed = true; remove.forEach(i => { img[i] = 0; }); }
      }
    }
    return img;
  }
  const SKEL_DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  function skeletonDegree(skel, nx, ny, x, y) {
    let degree = 0;
    for (const [dx, dy] of SKEL_DIRS) {
      const px = x + dx, py = y + dy;
      if (px >= 0 && py >= 0 && px < nx && py < ny && skel[py * nx + px]) degree++;
    }
    return degree;
  }
  // Crossing number: 0->1 transitions around the pixel. Diagonal staircase
  // pixels have raw degree 3 but crossing number 2 (not a branch).
  function crossingNumber(skel, nx, ny, x, y) {
    const ring = SKEL_DIRS.map(([dx, dy]) => {
      const px = x + dx, py = y + dy;
      return (px >= 0 && py >= 0 && px < nx && py < ny && skel[py * nx + px]) ? 1 : 0;
    });
    let transitions = 0;
    for (let k = 0; k < 8; k++) if (!ring[k] && ring[(k + 1) % 8]) transitions++;
    return transitions;
  }
  function pruneSpurs(skel, nx, ny, maxLength) {
    // Remove endpoint branches shorter than maxLength (corner spurs).
    let changed = true, guard = 0;
    while (changed && guard++ < 20) {
      changed = false;
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        if (!skel[y * nx + x] || skeletonDegree(skel, nx, ny, x, y) !== 1) continue;
        const path = [[x, y]];
        let cx = x, cy = y, px = -1, py = -1;
        while (path.length <= maxLength) {
          let next = null;
          for (const [dx, dy] of SKEL_DIRS) {
            const qx = cx + dx, qy = cy + dy;
            if (qx === px && qy === py) continue;
            if (qx >= 0 && qy >= 0 && qx < nx && qy < ny && skel[qy * nx + qx]) { next = [qx, qy]; break; }
          }
          if (!next) break;
          px = cx; py = cy; cx = next[0]; cy = next[1];
          if (crossingNumber(skel, nx, ny, cx, cy) >= 3) {
            if (path.length <= maxLength) {
              path.forEach(([qx, qy]) => { skel[qy * nx + qx] = 0; });
              changed = true;
            }
            break;
          }
          path.push([cx, cy]);
        }
      }
    }
    return skel;
  }
  function traceSkeletonPaths(skel, nx, ny) {
    const visited = new Set();
    const visitedPixels = new Set();
    const key = (x, y) => y * nx + x;
    const paths = [];
    const isNode = (x, y) => crossingNumber(skel, nx, ny, x, y) !== 2;
    const walk = (sx, sy, firstX, firstY) => {
      const path = [[sx, sy], [firstX, firstY]];
      visitedPixels.add(key(sx, sy)); visitedPixels.add(key(firstX, firstY));
      visited.add(key(sx, sy) + '>' + key(firstX, firstY));
      visited.add(key(firstX, firstY) + '>' + key(sx, sy));
      let px = sx, py = sy, cx = firstX, cy = firstY;
      let guard = nx * ny;
      while (!isNode(cx, cy) && guard-- > 0) {
        let next = null, bestScore = -Infinity;
        const vx = cx - px, vy = cy - py;
        for (const [dx, dy] of SKEL_DIRS) {
          const qx = cx + dx, qy = cy + dy;
          if (qx === px && qy === py) continue;
          if (qx < 0 || qy < 0 || qx >= nx || qy >= ny || !skel[qy * nx + qx]) continue;
          // Skip triangle shortcuts: pixels adjacent to the previous pixel
          // are the same step, not the next one (unless they are a node).
          if (Math.abs(qx - px) <= 1 && Math.abs(qy - py) <= 1 && !isNode(qx, qy)) continue;
          const score = (dx * vx + dy * vy) / (Math.hypot(dx, dy) * (Math.hypot(vx, vy) || 1));
          if (score > bestScore) { bestScore = score; next = [qx, qy]; }
        }
        if (!next) break;
        visited.add(key(cx, cy) + '>' + key(next[0], next[1]));
        visited.add(key(next[0], next[1]) + '>' + key(cx, cy));
        path.push(next);
        visitedPixels.add(key(next[0], next[1]));
        px = cx; py = cy; cx = next[0]; cy = next[1];
      }
      return path;
    };
    // Neighbor groups around a node: consecutive ring pixels are one branch
    // direction (diagonal clusters), take one representative per group.
    const neighborReps = (x, y) => {
      const ring = SKEL_DIRS.map(([dx, dy]) => {
        const qx = x + dx, qy = y + dy;
        return (qx >= 0 && qy >= 0 && qx < nx && qy < ny && skel[qy * nx + qx]) ? [qx, qy] : null;
      });
      const reps = [];
      for (let k = 0; k < 8; k++) {
        if (ring[k] && !ring[(k + 7) % 8]) {
          const group = [];
          let j = k;
          while (ring[j % 8]) { group.push(ring[j % 8]); j++; }
          reps.push(group[Math.floor(group.length / 2)]);
        }
      }
      return reps;
    };
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      if (!skel[y * nx + x] || !isNode(x, y)) continue;
      for (const [qx, qy] of neighborReps(x, y)) {
        if (visited.has(key(x, y) + '>' + key(qx, qy))) continue;
        paths.push(walk(x, y, qx, qy));
      }
      if (skeletonDegree(skel, nx, ny, x, y) === 0) paths.push([[x, y]]);
    }
    // Pure cycles (no nodes): trace any unvisited skeleton pixel loop.
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      if (!skel[y * nx + x] || visitedPixels.has(key(x, y))) continue;
      const hasUnvisited = SKEL_DIRS.some(([dx, dy]) => {
        const qx = x + dx, qy = y + dy;
        return qx >= 0 && qy >= 0 && qx < nx && qy < ny && skel[qy * nx + qx] &&
          !visited.has(key(x, y) + '>' + key(qx, qy));
      });
      if (!hasUnvisited) continue;
      for (const [dx, dy] of SKEL_DIRS) {
        const qx = x + dx, qy = y + dy;
        if (qx >= 0 && qy >= 0 && qx < nx && qy < ny && skel[qy * nx + qx] &&
            !visited.has(key(x, y) + '>' + key(qx, qy))) {
          paths.push(walk(x, y, qx, qy));
          break;
        }
      }
    }
    // Drop duplicate walks (adjacent branch-node clusters start the same
    // branch several times): keep longest first, require majority-new pixels.
    const covered = new Set();
    const unique = [];
    for (const path of [...paths].sort((a, b) => b.length - a.length)) {
      const fresh = path.filter(([x, y]) => !covered.has(key(x, y))).length;
      if (path.length > 2 && fresh / path.length < 0.5) continue;
      path.forEach(([x, y]) => covered.add(key(x, y)));
      unique.push(path);
    }
    return unique;
  }
  function decomposeStroke(points, holes, maskInfo) {
    const bbox = bboxOf(points);
    const maxDim = Math.max(bbox.width, bbox.height);
    if (maxDim < 12) return { error: 'too small' };
    const resolution = Math.round(clamp(maxDim, 64, 256));
    const hi = buildMask(points, resolution, holes);
    const { mask, nx, ny } = hi;
    const cell = hi.w / nx;
    const dist = distanceTransform(mask, nx, ny);
    let skel = thinZhangSuen(mask, nx, ny);
    const skelDistances = [];
    for (let i = 0; i < skel.length; i++) if (skel[i]) skelDistances.push(dist[i]);
    if (skelDistances.length < 8) return { error: 'skeleton too small' };
    skelDistances.sort((a, b) => a - b);
    const medianDist = percentile(skelDistances, 0.5);
    const widthCells = Math.max(1, medianDist * 2 - 1);
    skel = pruneSpurs(skel, nx, ny, Math.max(3, Math.round(widthCells * 1.3)));
    const paths = traceSkeletonPaths(skel, nx, ny);
    const toPoint = ([x, y]) => ({
      x: hi.minX + (x + 0.5) * (hi.w / nx),
      y: hi.minY + (y + 0.5) * (hi.h / ny)
    });
    const epsilon = Math.max(1.2 * cell, widthCells * cell * 0.10);
    const segments = [];
    let skeletonLength = 0;
    for (const path of paths) {
      const pts = path.map(toPoint);
      for (let i = 1; i < pts.length; i++) skeletonLength += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      const simplified = pts.length > 2 ? simplify(pts, epsilon) : pts;
      for (let i = 1; i < simplified.length; i++) {
        const start = simplified[i - 1], end = simplified[i];
        if (Math.hypot(end.x - start.x, end.y - start.y) < cell * 0.8) continue;
        // Per-segment width from the distance transform at its midpoint
        // (junctions and terminals differ from the median stroke width).
        const midX = clamp(Math.round(((start.x + end.x) / 2 - hi.minX) / hi.w * nx - 0.5), 0, nx - 1);
        const midY = clamp(Math.round(((start.y + end.y) / 2 - hi.minY) / hi.h * ny - 0.5), 0, ny - 1);
        const localWidth = Math.max(1, dist[midY * nx + midX] * 2 - 1) * cell;
        segments.push({ start, end, width: localWidth });
      }
    }
    if (!segments.length || segments.length > 96) return { error: `segments=${segments.length} paths=${paths.length} widthCells=${widthCells.toFixed(1)} cell=${cell.toFixed(2)} eps=${epsilon.toFixed(2)}` };
    // Width statistics along the skeleton (consistency gate).
    const widths = skelDistances.map(d => Math.max(0.5, d * 2 - 1) * cell);
    const meanWidth = widths.reduce((a, b) => a + b, 0) / widths.length;
    const widthCV = meanWidth > 0
      ? Math.sqrt(widths.reduce((a, b) => a + (b - meanWidth) ** 2, 0) / widths.length) / meanWidth : 1;
    const baseWidth = widthCells * cell;
    for (const seg of segments) {
      seg.width = clamp(seg.width, baseWidth * 0.55, baseWidth * 1.6);
    }
    // Calibrate width scale by reconstruction IoU on the classification mask.
    let best = null;
    for (const scale of [0.8, 0.9, 1.0, 1.1, 1.2, 1.3]) {
      const shape = { type: 'STROKE_PATH', parameters: {
        segments: segments.map(seg => ({ ...seg, width: seg.width * scale })),
        width: baseWidth * scale } };
      const iou = maskIoU(maskInfo, shape);
      if (!best || iou > best.iou) best = { iou, width: baseWidth * scale, scale };
    }
    // Orthogonality decides Maze-like vs glyph-like strokes.
    let orthoLength = 0, totalLength = 0;
    for (const s of segments) {
      const len = Math.hypot(s.end.x - s.start.x, s.end.y - s.start.y);
      const angle = Math.abs(Math.atan2(s.end.y - s.start.y, s.end.x - s.start.x) * 180 / Math.PI) % 90;
      totalLength += len;
      if (angle < 7 || angle > 83) orthoLength += len;
    }
    const orthogonalRatio = totalLength ? orthoLength / totalLength : 0;
    return {
      type: 'STROKE_PATH',
      parameters: {
        kind: orthogonalRatio > 0.72 ? 'MAZE' : 'GLYPH',
        segments: segments.map(s => ({ start: { x: round(s.start.x), y: round(s.start.y) },
          end: { x: round(s.end.x), y: round(s.end.y) }, width: round(s.width * best.scale) })),
        width: round(best.width),
        orthogonalRatio: round(orthogonalRatio, 3)
      },
      iou: round(best.iou, 4),
      widthCV: round(widthCV, 3),
      skeletonLength: round(skeletonLength, 1),
      segmentCount: segments.length
    };
  }

  // ---------- candidate generation ----------
  function candidatesFor(points, mom, bbox, holes = [], outerPoints = points) {
    const out = [];
    const add = (type, parameters) => out.push({ type,
      parameters: holes.length ? { ...parameters, holes } : parameters });
    const diag = Math.hypot(bbox.width, bbox.height) || 1;

    // RECTANGLE: axis-aligned bbox + minimum-area rotated rect.
    add('RECTANGLE', { center: { x: bbox.cx, y: bbox.cy }, width: bbox.width, height: bbox.height, angleDeg: 0 });
    const mar = minAreaRect(points);
    if (mar && Math.abs(((mar.angleDeg % 90) + 90) % 90) > 1.5) {
      add('RECTANGLE', { center: mar.center, width: mar.width, height: mar.height, angleDeg: mar.angleDeg });
    }

    // ROUNDED_RECTANGLE: bbox + corner radius variants, only when the
    // outer outline fills most of its bbox (rounded field, not a blob).
    const outerFill = Math.abs(signedArea(outerPoints)) /
      Math.max(1, bbox.width * bbox.height);
    if (outerPoints.length > 8 && outerFill > 0.72 && outerFill < 0.995 &&
        Math.max(bbox.width, bbox.height) / Math.max(1, Math.min(bbox.width, bbox.height)) < 3) {
      for (let f = 0.04; f <= 0.501; f += 0.02) {
        add('ROUNDED_RECTANGLE', { center: { x: bbox.cx, y: bbox.cy },
          width: bbox.width, height: bbox.height,
          radius: Math.min(bbox.width, bbox.height) * f });
      }
      // Arch variants (Tony Sjöman / Evan Hecox doorways): semicircle
      // cap on one side, square corners on the other, via cornerRadii.
      const hw = bbox.width / 2, hh = bbox.height / 2;
      for (const [kind, radii] of [
        ['ARCH_TOP', { tl: hw, tr: hw, br: 0, bl: 0 }],
        ['ARCH_BOTTOM', { tl: 0, tr: 0, br: hw, bl: hw }],
        ['ARCH_LEFT', { tl: hh, tr: 0, br: 0, bl: hh }],
        ['ARCH_RIGHT', { tl: 0, tr: hh, br: hh, bl: 0 }]
      ]) {
        add('ROUNDED_RECTANGLE', { center: { x: bbox.cx, y: bbox.cy },
          width: bbox.width, height: bbox.height,
          radius: Math.max(...Object.values(radii)), cornerRadii: radii, kind });
      }
      // Per-corner radii fitted from corner arc points (United field:
      // tl/br ~96, tr/bl ~76; uniform radius caps IoU at 0.968).
      const fitCorner = (sx, sy) => {
        const pts = outerPoints.filter(q => {
          const inX = sx < 0 ? q.x < bbox.cx : q.x > bbox.cx;
          const inY = sy < 0 ? q.y < bbox.cy : q.y > bbox.cy;
          const edgeX = sx < 0 ? q.x <= bbox.minX + 2 : q.x >= bbox.maxX - 2;
          const edgeY = sy < 0 ? q.y <= bbox.minY + 2 : q.y >= bbox.maxY - 2;
          return inX && inY && !edgeX && !edgeY;
        });
        if (pts.length < 3) return null;
        let best = null;
        const rMax = Math.min(bbox.width, bbox.height) / 2;
        for (let r = 3; r <= rMax; r += 1) {
          const cx = sx < 0 ? bbox.minX + r : bbox.maxX - r;
          const cy = sy < 0 ? bbox.minY + r : bbox.maxY - r;
          const err = pts.reduce((a, q) =>
            a + Math.abs(Math.hypot(q.x - cx, q.y - cy) - r), 0) / pts.length;
          if (!best || err < best.err) best = { err, r };
        }
        return best;
      };
      const corners = { tl: fitCorner(-1, -1), tr: fitCorner(1, -1),
                        br: fitCorner(1, 1), bl: fitCorner(-1, 1) };
      if (Object.values(corners).every(Boolean)) {
        const radii = Object.fromEntries(
          Object.entries(corners).map(([k, v]) => [k, v.r]));
        const spread = Math.max(...Object.values(radii)) -
                       Math.min(...Object.values(radii));
        if (spread >= 4) {
          add('ROUNDED_RECTANGLE', { center: { x: bbox.cx, y: bbox.cy },
            width: bbox.width, height: bbox.height,
            radius: Math.max(...Object.values(radii)), cornerRadii: radii });
        }
      }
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
    if (fit && fit.radius < diag * 12) {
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
    // Degenerate thin contours: a 1-2px strip (anti-alias edge, hairline)
    // traces as collinear points, so its polygon area/mask are ~0 and every
    // candidate scores IoU 0. It is a LINE_SEGMENT; width from pixel area.
    const minDim = Math.min(bbox.width, bbox.height);
    const maxDim = Math.max(bbox.width, bbox.height);
    if (!holes.length && minDim <= 2.5 && maxDim >= 24) {
      const horiz = bbox.width >= bbox.height;
      const width = clamp(options.area ? options.area / maxDim : minDim + 1, 1, 4);
      return {
        type: 'LINE_SEGMENT',
        parameters: roundParams({
          start: horiz ? { x: bbox.minX, y: bbox.cy } : { x: bbox.cx, y: bbox.minY },
          end: horiz ? { x: bbox.maxX, y: bbox.cy } : { x: bbox.cx, y: bbox.maxY },
          width
        }),
        iou: 0.95, replaced: true,
        reason: `thin strip ${round(maxDim, 1)}x${round(width, 2)} as line segment`,
        pointCount: points.length,
        area: round(options.area || maxDim * width, 1),
        bbox: roundParams({ x: bbox.minX, y: bbox.minY, width: bbox.width, height: bbox.height }),
        candidates: [{ type: 'LINE_SEGMENT', iou: 0.95 }]
      };
    }
    // Degenerate frame contours: a thin rectangular border traces as a
    // self-intersecting outline (outer+inner perimeter in one loop), polygon
    // area ~0. Points hug the bbox perimeter => STROKE_PATH frame segments.
    const polyArea = Math.abs(signedArea(points));
    if (!holes.length && bbox.width > 40 && bbox.height > 40 &&
        polyArea < 0.05 * bbox.width * bbox.height) {
      const nearEdge = points.filter(p =>
        Math.min(p.x - bbox.minX, bbox.maxX - p.x,
                 p.y - bbox.minY, bbox.maxY - p.y) <= 4).length;
      // Curved strokes also hug the bbox (United arc bands, orth ratio
      // 0.57); only orthogonal traces are frames.
      let orthLen = 0, totalLen = 0;
      for (let i = 0; i < points.length; i++) {
        const a = points[i], b = points[(i + 1) % points.length];
        const l = Math.hypot(b.x - a.x, b.y - a.y);
        totalLen += l;
        if (Math.abs(b.x - a.x) <= 3 || Math.abs(b.y - a.y) <= 3) orthLen += l;
      }
      if (nearEdge / points.length >= 0.75 && orthLen / Math.max(1, totalLen) >= 0.8) {
        // Rebuild the orthogonal stroke from point order (L/U/frame), not a
        // presumed 4-sided frame: consecutive points sharing x or y are a
        // segment; dedupe overlapping collinear segments by key.
        const rawSegs = [], diagSegs = [];
        for (let i = 0; i < points.length; i++) {
          const a = points[i], b = points[(i + 1) % points.length];
          if (Math.hypot(b.x - a.x, b.y - a.y) < 8) continue;
          if (Math.abs(b.x - a.x) > 3 && Math.abs(b.y - a.y) > 3) {
            diagSegs.push({ start: a, end: b, width: null });
            continue;
          }
          rawSegs.push({ start: a, end: b });
        }
        const segLen = s => Math.hypot(s.end.x - s.start.x, s.end.y - s.start.y);
        // Merge paired outer/inner edges into centerline segments:
        // parallel segments within 10px are the two sides of one stroke
        // (Fortuna frames); width = side distance, center = midpoint.
        const mergeParallel = (segs, horiz) => {
          const coord = s => horiz ? (s.start.y + s.end.y) / 2
                                   : (s.start.x + s.end.x) / 2;
          const sorted = [...segs].sort((a, b) => coord(a) - coord(b));
          const out = [];
          for (let i = 0; i < sorted.length; i++) {
            const a = sorted[i], b = sorted[i + 1];
            if (b && Math.abs(coord(b) - coord(a)) <= 10 &&
                Math.abs(coord(b) - coord(a)) >= 0.5) {
              const c = (coord(a) + coord(b)) / 2;
              const wdt = clamp(Math.abs(coord(b) - coord(a)), 1, 12);
              if (horiz) {
                const x0 = Math.min(a.start.x, a.end.x, b.start.x, b.end.x);
                const x1 = Math.max(a.start.x, a.end.x, b.start.x, b.end.x);
                out.push({ start: { x: x0, y: c }, end: { x: x1, y: c }, width: wdt });
              } else {
                const y0 = Math.min(a.start.y, a.end.y, b.start.y, b.end.y);
                const y1 = Math.max(a.start.y, a.end.y, b.start.y, b.end.y);
                out.push({ start: { x: c, y: y0 }, end: { x: c, y: y1 }, width: wdt });
              }
              i++;
            } else {
              out.push({ ...a, width: null });
            }
          }
          return out;
        };
        const horizSegs = rawSegs.filter(s2 => Math.abs(s2.end.y - s2.start.y) <= 3);
        const vertSegs = rawSegs.filter(s2 => Math.abs(s2.end.y - s2.start.y) > 3);
        // Dedupe near-identical edges first (same side traced twice).
        const dedupe = (segs, horiz) => {
          const byKey = new Map();
          for (const s2 of segs) {
            const key = horiz
              ? `h${Math.round((s2.start.y + s2.end.y) / 2)}`
              : `v${Math.round((s2.start.x + s2.end.x) / 2)}`;
            const prev = byKey.get(key);
            if (!prev || segLen(s2) > segLen(prev)) byKey.set(key, s2);
          }
          return [...byKey.values()];
        };
        const uniqueSegs = [
          ...mergeParallel(dedupe(horizSegs, true), true),
          ...mergeParallel(dedupe(vertSegs, false), false),
          // Diagonal spurs (Fortuna frame tips) kept as-is, deduped by
          // rounded endpoints (trace goes out and back).
          ...diagSegs.filter((s2, i) => diagSegs.findIndex(o =>
            Math.abs(o.start.x - s2.end.x) < 4 && Math.abs(o.start.y - s2.end.y) < 4 &&
            Math.abs(o.end.x - s2.start.x) < 4 && Math.abs(o.end.y - s2.start.y) < 4) > i ||
            !diagSegs.some((o, j) => j < i &&
              Math.abs(o.start.x - s2.start.x) < 4 && Math.abs(o.start.y - s2.start.y) < 4 &&
              Math.abs(o.end.x - s2.end.x) < 4 && Math.abs(o.end.y - s2.end.y) < 4))
        ];
        const strokeLength = uniqueSegs.reduce((a, s2) => a + segLen(s2), 0);
        if (!uniqueSegs.length || strokeLength < 40) {
          // fall through to normal classification
        } else {
        const fallbackWidth = clamp(options.area ? options.area / strokeLength : 1, 1, 6);
        const segments = uniqueSegs.map(s2 => ({ start: s2.start, end: s2.end,
          width: Math.max(s2.width || 0, fallbackWidth) }));
        const width = round(segments.reduce((a, s2) => a + s2.width, 0) /
          segments.length, 2);
        const frameArea = segments.reduce((a, s2) => a + segLen(s2) * s2.width, 0);
        // Degenerate hairline traces have zero polygon area, so mask IoU
        // is inapplicable (measures a correct stroke as ~0). Score =
        // contour-point coverage by segments x area ratio, no cap.
        const distToSeg = (q, s2) => {
          const dx = s2.end.x - s2.start.x, dy = s2.end.y - s2.start.y;
          const len2 = dx * dx + dy * dy || 1e-9;
          const t = clamp(((q.x - s2.start.x) * dx +
            (q.y - s2.start.y) * dy) / len2, 0, 1);
          return Math.hypot(q.x - (s2.start.x + t * dx),
                            q.y - (s2.start.y + t * dy));
        };
        const coverage = points.filter(q =>
          segments.some(s2 => distToSeg(q, s2) <= s2.width / 2 + 1.5)
        ).length / points.length;
        const areaRatio = options.area
          ? Math.min(options.area, frameArea) / Math.max(options.area, frameArea)
          : 0.9;
        const iou = round(clamp(coverage * areaRatio, 0, 0.99), 4);
        return {
          type: 'STROKE_PATH',
          parameters: roundParams({ kind: 'FRAME', segments, width,
            orthogonalRatio: 1 }),
          iou, replaced: iou >= 0.65,
          reason: `rectangular frame stroke, width ${round(width, 2)}`,
          pointCount: points.length,
          area: round(options.area || frameArea, 1),
          bbox: roundParams({ x: bbox.minX, y: bbox.minY, width: bbox.width, height: bbox.height }),
          candidates: [{ type: 'STROKE_PATH', iou }]
        };
        }
      }
    }
    const maskInfo = buildMask(points, options.resolution || 160, holes);
    const scored = candidatesFor(holes.length ? [...points, ...holes.flat()] : points, mom, bbox, holes, points)
      .map(c => ({ ...c, iou: round(maskIoU(maskInfo, c), 4) }))
      .sort((a, b) => b.iou - a.iou);

    // Polygon fallback: fewest vertices that still explain the contour,
    // within a vertex budget (32) so the result stays editable parameters
    // rather than a traced outline. Target IoU 0.99, not 0.97: stopping at
    // 0.97 left Rhythm/Rotations arc composites measurably under-fit.
    const diag = Math.hypot(bbox.width, bbox.height) || 1;
    let polygon = null, outline = null, outlineCapped = null;
    for (const epsFactor of [0.02, 0.01, 0.005, 0.0025]) {
      const pts = simplify(points, diag * epsFactor);
      if (pts.length < 3) continue;
      const shape = { type: 'POLYGON', parameters: { points: pts,
        ...(holes.length ? { holes: holes.map(h => simplify(h, diag * epsFactor)) } : {}) } };
      const iou = maskIoU(maskInfo, shape);
      outline = { ...shape, iou: round(iou, 4) };
      if (pts.length <= 48) outlineCapped = outline;
      // Budget polygon: editable semantic candidate. Outline keeps full
      // fidelity for FREEFORM fallback (Parallela field: coarse budget
      // polygon IoU 0.85 vs outline 0.985 -- budget must not degrade it).
      if (pts.length <= 32) polygon = outline;
      if (polygon && polygon.iou >= 0.99) break;
    }
    if (!polygon) polygon = outline;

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
    // Stroke decomposition for connected walls / glyph outlines that no
    // primitive explains (or that a many-vertex polygon only approximates).
    let stroke = null;
    const polygonVertices = polygon ? polygon.parameters.points.length : 0;
    if ((!best || best.iou < threshold) || (polygonVertices >= 12 && polygon.iou < 0.99)) {
      try { stroke = decomposeStroke(points, holes, maskInfo); } catch (e) { stroke = null; }
      if (stroke && (stroke.error || stroke.iou < 0.88 || stroke.widthCV > 0.45 ||
          stroke.skeletonLength / Math.max(1, stroke.parameters.width) < 2.5)) stroke = null;
    }
    let chosen, replaced, reason;
    // A compact polygon that explains the contour far better than the
    // semantic/stroke fit wins (e.g. Reflections band: polygon IoU 0.999
    // vs stroke 0.886); semantic preference only applies near ties.
    const polygonClearlyBetter = polygon && polygon.iou >= 0.97 &&
      polygon.parameters.points.length <= 20 &&
      !(outline && polygon.iou < 0.98 && outline.iou > polygon.iou + 0.02) &&
      polygon.iou > Math.max(best?.iou || 0, stroke?.iou || 0) +
        (polygon.iou >= 0.99 ? 0.025 : 0.04);
    const outlineClearlyBetter = outlineCapped && best && best.iou < 0.95 &&
      outlineCapped.iou >= 0.97 && outlineCapped.iou > best.iou + 0.04;
    if (outlineClearlyBetter && !polygonClearlyBetter) {
      chosen = { type: 'FREEFORM', parameters: outlineCapped.parameters, iou: outlineCapped.iou };
      replaced = false;
      reason = 'outline clearly better than weak semantic fit; kept simplified outline';
    } else if (polygonClearlyBetter) {
      chosen = polygon; replaced = true;
      reason = 'polygon vertices explain contour (clearly better than semantic/stroke fit)';
    } else if (best && best.iou >= threshold && !(stroke && polygonVertices >= 12 && stroke.iou >= best.iou - 0.02)) {
      chosen = best; replaced = true; reason = `semantic match IoU ${best.iou} >= ${threshold}`;
    } else if (stroke && (polygonVertices > 8 || stroke.iou >= (polygon ? polygon.iou - 0.03 : 0))) {
      chosen = stroke; replaced = true;
      reason = `stroke decomposition (${stroke.parameters.kind}) IoU ${stroke.iou}, ${stroke.segmentCount} segments, width ${stroke.parameters.width}`;
    } else if (polygon && polygon.iou >= 0.95 && polygon.parameters.points.length <= 20 &&
        !(outline && polygon.iou < 0.98 && outline.iou > polygon.iou + 0.02)) {
      chosen = polygon; replaced = true; reason = 'polygon vertices explain contour';
    } else {
      chosen = { type: 'FREEFORM', parameters: outline ? outline.parameters : { points },
        iou: outline ? outline.iou : 0 };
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
      const result = classifyContour(contour.points,
        { ...options, holes: contour.holes || [], area: contour.area });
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
    if (p.holes?.length && shape.type !== 'POLYGON' && shape.type !== 'FREEFORM') {
      const id = 'holemask-' + Math.abs(Math.round(
        (p.center?.x || 0) * 131 + (p.center?.y || 0) * 17 +
        p.holes.flat().reduce((a, q) => a + q.x + q.y, 0)));
      const holePolys = p.holes.map(h =>
        `<polygon points="${h.map(pt => `${f(pt.x)},${f(pt.y)}`).join(' ')}" fill="#000"/>`).join('');
      const inner = shapeToSvg({ ...shape,
        parameters: { ...p, holes: undefined } });
      return `<mask id="${id}"><rect x="-9999" y="-9999" width="19998" height="19998" fill="#fff"/>${holePolys}</mask>` +
        `<g mask="url(#${id})">${inner}</g>`;
    }
    switch (shape.type) {
      case 'CIRCLE': return `<circle cx="${f(p.center.x)}" cy="${f(p.center.y)}" r="${f(p.radius)}" fill="${fill}"/>`;
      case 'ELLIPSE': return `<ellipse cx="${f(p.center.x)}" cy="${f(p.center.y)}" rx="${f(p.radiusX)}" ry="${f(p.radiusY)}" transform="rotate(${f(p.angleDeg || 0)} ${f(p.center.x)} ${f(p.center.y)})" fill="${fill}"/>`;
      case 'RECTANGLE': return `<rect x="${f(p.center.x - p.width / 2)}" y="${f(p.center.y - p.height / 2)}" width="${f(p.width)}" height="${f(p.height)}" transform="rotate(${f(p.angleDeg || 0)} ${f(p.center.x)} ${f(p.center.y)})" fill="${fill}"/>`;
      case 'ROUNDED_RECTANGLE': {
        if (!p.cornerRadii) return `<rect x="${f(p.center.x - p.width / 2)}" y="${f(p.center.y - p.height / 2)}" width="${f(p.width)}" height="${f(p.height)}" rx="${f(p.radius)}" fill="${fill}"/>`;
        const x0 = p.center.x - p.width / 2, y0 = p.center.y - p.height / 2;
        const x1 = x0 + p.width, y1 = y0 + p.height, c = p.cornerRadii;
        return `<path d="M${f(x0 + c.tl)} ${f(y0)} H${f(x1 - c.tr)} A${f(c.tr)} ${f(c.tr)} 0 0 1 ${f(x1)} ${f(y0 + c.tr)} V${f(y1 - c.br)} A${f(c.br)} ${f(c.br)} 0 0 1 ${f(x1 - c.br)} ${f(y1)} H${f(x0 + c.bl)} A${f(c.bl)} ${f(c.bl)} 0 0 1 ${f(x0)} ${f(y1 - c.bl)} V${f(y0 + c.tl)} A${f(c.tl)} ${f(c.tl)} 0 0 1 ${f(x0 + c.tl)} ${f(y0)} Z" fill="${fill}"/>`;
      }
      case 'RING': return `<path d="${ringPath(p)}" fill="${fill}" fill-rule="evenodd"/>`;
      case 'ARC_BAND': case 'ARC_SECTOR': return `<path d="${arcPath(p)}" fill="${fill}"/>`;
      case 'ELLIPSE_BAND': {
        const dx = x - p.center.x, dy = y - p.center.y;
        if ((dx / p.radiusX) ** 2 + (dy / p.radiusY) ** 2 > 1) return false;
        const ix = x - p.innerCenter.x, iy = y - p.innerCenter.y;
        return (ix / p.innerRadiusX) ** 2 + (iy / p.innerRadiusY) ** 2 > 1;
      }
      case 'ELLIPSE_SECTOR': {
        const pt = deg => { const a = deg * Math.PI / 180;
          return `${f(p.center.x + p.radiusX * Math.cos(a))} ${f(p.center.y + p.radiusY * Math.sin(a))}`; };
        const large = p.spanDeg > 180 ? 1 : 0;
        return `<path d="M${f(p.center.x)} ${f(p.center.y)} L${pt(p.startAngleDeg)} A${f(p.radiusX)} ${f(p.radiusY)} 0 ${large} 1 ${pt(p.startAngleDeg + p.spanDeg)} Z" fill="${fill}"/>`;
      }
      case 'LINE_SEGMENT': return `<line x1="${f(p.start.x)}" y1="${f(p.start.y)}" x2="${f(p.end.x)}" y2="${f(p.end.y)}" stroke="${fill}" stroke-width="${f(p.width)}"/>`;
      case 'STROKE_PATH': return p.segments.map(seg =>
        `<line x1="${f(seg.start.x)}" y1="${f(seg.start.y)}" x2="${f(seg.end.x)}" y2="${f(seg.end.y)}" stroke="${fill}" stroke-width="${f(seg.width || p.width)}" stroke-linecap="round"/>`).join('');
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
    classifyContour, decomposeStroke, thinZhangSuen, traceSkeletonPaths, crossingNumber, parseSvgContours, parsePathData, replaceContours, shapeToSvg, shapesToSvg };
});
