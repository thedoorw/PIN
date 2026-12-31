// Split part of 091-curve-geometry-v05.js (health close-out, statement order preserved).
import {
  active
} from './091-00-context.js';
import {
  EPS,
  OFFSET_PLINE_SEGMENT_CAP,
  OFFSET_SAMPLE_CAP,
  P,
  TAU,
  add,
  arcFrom3Points,
  arcFromCenterAngles,
  arcFromStartCenterAngle,
  arcFromStartCenterEnd,
  arcFromStartCenterLength,
  arcFromStartEndAngle,
  arcFromStartEndDirection,
  arcFromStartEndRadius,
  arcSweepData,
  bbox,
  bsplineKnots,
  circumcircle,
  closestPoint,
  cross,
  cumulative,
  curveLength,
  dist2,
  dot,
  ellipseAt,
  ellipseInterval,
  ellipseParam,
  ellipsePoint,
  ellipseTangent,
  intersections,
  intersectionsDetailed,
  len,
  lerp,
  lineIntersection,
  lineOffset,
  mul,
  norm,
  offsetCurve,
  offsetEllipseFamily,
  offsetLinearPolyline,
  pointAt,
  pointAtLength,
  rot,
  sample,
  splinePoint,
  splineTangent,
  split,
  sub,
  tangentAt,
  teCurveType,
  teIsLinearPline,
  teParam,
  teParamCandidates,
  tePlineSegments,
  tePointExtended,
  teTangentExtended,
  unit
} from './091-01-curve-core.js';

// FILLET tangent construction is part of the canonical Curve Geometry Service.
function filletDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function filletNear(a, b, tol = Math.max(EPS * 100, 1e-7)) {
  return !!a && !!b && filletDistance(a, b) <= tol
}

function filletProjectionLine(p, o) {
  const v = unit(sub(o.b, o.a));
  if (!v) return null;
  const t = dot(sub(p, o.a), v);
  return add(o.a, mul(v, t))
}

function filletEndpointSide(o, pick, tangentPoint = null) {
  if (!o?.a || !o?.b || !pick) return null;
  let keepKey;
  if (teCurveType(o) === 'line' && tangentPoint) {
    const v = sub(pick, tangentPoint),
      sa = dot(sub(o.a, tangentPoint), v),
      sb = dot(sub(o.b, tangentPoint), v);
    keepKey = sa >= sb ? 'a' : 'b'
  } else {
    const da = filletDistance(pick, o.a),
      db = filletDistance(pick, o.b);
    keepKey = da <= db ? 'a' : 'b'
  }
  const trimKey = keepKey === 'a' ? 'b' : 'a';
  return {
    keepKey,
    trimKey,
    keep: P(o[keepKey]),
    trim: P(o[trimKey])
  }
}

function filletReplaceEndpoint(o, pick, p) {
  const k = teCurveType(o);
  if (k === 'circle') return {
    ...o,
    c: P(o.c),
    r: Number(o.r)
  };
  const side = filletEndpointSide(o, pick, p);
  if (!side) return null;
  if (k === 'line') {
    const z = {
      ...o,
      a: P(o.a),
      b: P(o.b)
    };
    z[side.trimKey] = P(p);
    if (!(filletDistance(z.a, z.b) > EPS)) return null;
    const q = filletProjectionLine(pick, o),
      v = sub(z[side.trimKey], z[side.keepKey]),
      l2 = dot(v, v),
      t = q && l2 > EPS ? dot(sub(q, z[side.keepKey]), v) / l2 : NaN;
    return Number.isFinite(t) && t >= -1e-6 && t <= 1 + 1e-6 ? z : null
  }
  if (k === 'arc') {
    const q = arcSweepData(o);
    if (!q) return null;
    const a0 = side.trimKey === 'a' ? Math.atan2(p.y - q.c.y, p.x - q.c.x) : q.a0,
      a1 = side.trimKey === 'b' ? Math.atan2(p.y - q.c.y, p.x - q.c.x) : q.a1,
      z = arcFromCenterAngles(q.c, q.r, a0, a1, q.ccw);
    return z ? {
      ...o,
      ...z
    } : null
  }
  return null
}

function filletCircleData(o) {
  const k = teCurveType(o);
  if (k === 'circle') return {
    c: P(o.c),
    r: Math.abs(Number(o.r) || 0),
    closed: true
  };
  if (k === 'arc') {
    const q = arcSweepData(o);
    return q ? {
      c: q.c,
      r: q.r,
      closed: false
    } : null
  }
  return null
}

function filletCircleTangentPoint(data, fc, r) {
  const u = unit(sub(fc, data.c));
  if (!u) return null;
  const p1 = add(data.c, mul(u, data.r)),
    p2 = add(data.c, mul(u, -data.r));
  return Math.abs(filletDistance(fc, p1) - r) <= Math.abs(filletDistance(fc, p2) - r) ? p1 : p2
}

function filletArcGeometry(c, r, a, b) {
  if (!(r > EPS) || !c || !a || !b) return null;
  const aa = Math.atan2(a.y - c.y, a.x - c.x),
    bb = Math.atan2(b.y - c.y, b.x - c.x);
  let d = norm(bb - aa);
  if (d > Math.PI) d -= TAU;
  if (Math.abs(d) <= EPS * 20) return null;
  const mid = aa + d / 2;
  return {
    type: 'arc',
    a: P(a),
    m: {
      x: c.x + r * Math.cos(mid),
      y: c.y + r * Math.sin(mid)
    },
    b: P(b),
    filletRadius: r,
    curveServiceFillet: true
  }
}

function filletLoci(o, r) {
  const k = teCurveType(o);
  if (k === 'line') {
    const u = unit(sub(o.b, o.a));
    if (!u) return [];
    const n = {
      x: -u.y,
      y: u.x
    };
    return [1, -1].map(s => ({
      type: 'line',
      a: add(o.a, mul(n, r * s)),
      b: add(o.b, mul(n, r * s)),
      _filletLocus: 'LINE'
    }))
  }
  const d = filletCircleData(o);
  if (!d) return [];
  const radii = [d.r + r, Math.abs(d.r - r)],
    out = [];
  for (const rr of radii)
    if (rr > EPS && !out.some(q => Math.abs(q.r - rr) <= EPS * 20)) out.push({
      type: 'circle',
      c: P(d.c),
      r: rr,
      _filletLocus: 'CIRCLE'
    });
  return out
}

function filletTangentPoint(o, fc, r) {
  const k = teCurveType(o);
  if (k === 'line') return filletProjectionLine(fc, o);
  const d = filletCircleData(o);
  return d ? filletCircleTangentPoint(d, fc, r) : null
}

function filletCandidateKey(z) {
  const f = n => Number(n).toFixed(7);
  return [f(z.c.x), f(z.c.y), f(z.p1.x), f(z.p1.y), f(z.p2.x), f(z.p2.y)].join('|')
}

function filletUnique(arr) {
  const seen = new Set(),
    out = [];
  for (const z of arr) {
    const k = filletCandidateKey(z);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(z)
    }
  }
  return out
}

function filletZeroPair(a, b, pickA, pickB) {
  const hits = intersectionsDetailed(a, b, {
      extendA: true,
      extendB: true,
      tolerance: Math.max(EPS * 100, 1e-7)
    }),
    cands = [];
  for (const h of hits) {
    const p = P(h.point),
      n1 = filletReplaceEndpoint(a, pickA, p),
      n2 = filletReplaceEndpoint(b, pickB, p);
    if (!n1 || !n2) continue;
    cands.push({
      p,
      n1,
      n2,
      connector: null,
      zero: true,
      score: filletDistance(p, pickA) + filletDistance(p, pickB),
      intersectionMethod: h.method
    })
  }
  cands.sort((x, y) => x.score - y.score);
  return cands[0] || null
}

function filletParallelLineRound(a, b, pickA, pickB) {
  const ua = unit(sub(a.b, a.a)),
    ub = unit(sub(b.b, b.a));
  if (!ua || !ub || Math.abs(cross(ua, ub)) > Math.max(EPS * 100, 1e-8)) return null;
  const n = {
      x: -ua.y,
      y: ua.x
    },
    signedGap = dot(sub(b.a, a.a), n),
    gap = Math.abs(signedGap);
  if (!(gap > EPS)) return null;
  const ta = dot(sub(pickA, a.a), ua),
    tb = dot(sub(pickB, a.a), ua),
    t = (ta + tb) / 2,
    p1 = add(a.a, mul(ua, t)),
    p2 = add(p1, mul(n, signedGap)),
    radius = gap / 2,
    c = lerp(p1, p2, .5);
  const side = filletDistance(pickA, a.b) <= filletDistance(pickA, a.a) ? 1 : -1,
    m = add(c, mul(ua, radius * side));
  const trimNear = (o, pick, p) => {
    const z = {
        ...o,
        a: P(o.a),
        b: P(o.b)
      },
      key = filletDistance(pick, o.a) <= filletDistance(pick, o.b) ? 'a' : 'b';
    z[key] = P(p);
    return filletDistance(z.a, z.b) > EPS ? z : null
  };
  const n1 = trimNear(a, pickA, p1),
    n2 = trimNear(b, pickB, p2);
  if (!n1 || !n2) return null;
  return {
    ok: true,
    c,
    p1,
    p2,
    n1,
    n2,
    connector: {
      type: 'arc',
      a: P(p1),
      m: P(m),
      b: P(p2),
      filletRadius: radius,
      curveServiceFillet: true,
      parallelRound: true
    },
    radius,
    requestedRadius: null,
    parallel: true,
    method: 'PARALLEL_LINE_ROUND'
  }
}

function filletPair(a, b, pickA, pickB, r) {
  const A = teCurveType(a),
    B = teCurveType(b),
    supported = new Set(['line', 'arc', 'circle']);
  if (!a || !b || !supported.has(A) || !supported.has(B)) return {
    ok: false,
    code: 'UNSUPPORTED_TYPE',
    error: 'FILLET pair supports LINE, ARC, and CIRCLE in the current analytic scope.'
  };
  r = Number(r);
  if (!Number.isFinite(r) || r < 0) return {
    ok: false,
    code: 'INVALID_RADIUS',
    error: 'FILLET radius must be finite and non-negative.'
  };
  pickA = P(pickA || pointAt(a, .5));
  pickB = P(pickB || pointAt(b, .5));
  if (A === 'line' && B === 'line') {
    const par = filletParallelLineRound(a, b, pickA, pickB);
    if (par) {
      par.requestedRadius = r;
      return par
    }
  }
  if (r <= EPS) {
    const z = filletZeroPair(a, b, pickA, pickB);
    return z ? {
      ok: true,
      ...z
    } : {
      ok: false,
      code: 'NO_ZERO_INTERSECTION',
      error: 'Selected curves have no finite zero-radius intersection.'
    }
  }
  const cands = [];
  for (const la of filletLoci(a, r))
    for (const lb of filletLoci(b, r)) {
      for (const h of intersectionsDetailed(la, lb, {
          extendA: true,
          extendB: true,
          tolerance: Math.max(EPS * 100, 1e-7)
        })) {
        const c = P(h.point),
          p1 = filletTangentPoint(a, c, r),
          p2 = filletTangentPoint(b, c, r);
        if (!p1 || !p2 || Math.abs(filletDistance(c, p1) - r) > 1e-5 || Math.abs(filletDistance(c, p2) - r) > 1e-5) continue;
        const n1 = filletReplaceEndpoint(a, pickA, p1),
          n2 = filletReplaceEndpoint(b, pickB, p2),
          connector = filletArcGeometry(c, r, p1, p2);
        if (!n1 || !n2 || !connector) continue;
        const score = filletDistance(p1, pickA) + filletDistance(p2, pickB);
        cands.push({
          c,
          p1,
          p2,
          n1,
          n2,
          connector,
          score,
          intersectionMethod: h.method
        })
      }
    }
  const rows = filletUnique(cands).sort((x, y) => x.score - y.score);
  const z = rows[0];
  return z ? {
    ok: true,
    ...z,
    radius: r,
    candidates: rows.length,
    method: 'ANALYTIC_OFFSET_LOCUS'
  } : {
    ok: false,
    code: 'NO_TANGENT_SOLUTION',
    error: 'No tangent fillet solution for the selected curve sides.'
  }
}

function filletPlineArcRecord(arc, r) {
  const q = arcSweepData(arc);
  return q ? {
    kind: 'ARC',
    a: P(arc.a),
    m: P(arc.m),
    b: P(arc.b),
    center: P(q.c),
    radius: r,
    ccw: q.ccw
  } : null
}

function filletPlineFallback(segs, start) {
  const out = [];
  for (const sg of segs) {
    let pts = sg.kind === 'ARC' ? sample({
      type: 'arc',
      a: sg.a,
      m: sg.m,
      b: sg.b
    }, 24) : [P(sg.a), P(sg.b)];
    if (out.length && pts.length && filletNear(out[out.length - 1], pts[0])) pts = pts.slice(1);
    out.push(...pts)
  }
  if (!out.length && start) out.push(P(start));
  return out
}

function filletLinearPolyline(source, r, opt = {}) {
  if (!teIsLinearPline(source) || !Array.isArray(source.pts) || source.pts.length < 3) return {
    ok: false,
    code: 'UNSUPPORTED_POLYLINE',
    error: 'FILLET Polyline currently requires a linear 2D polyline with at least three vertices.'
  };
  r = Number(r);
  if (!Number.isFinite(r) || r < 0) return {
    ok: false,
    code: 'INVALID_RADIUS',
    error: 'FILLET radius must be finite and non-negative.'
  };
  let pts = source.pts.map(P),
    closed = !!source.closed;
  if (closed && pts.length > 2 && filletNear(pts[0], pts[pts.length - 1])) pts.pop();
  if (pts.length < 3) return {
    ok: false,
    code: 'DEGENERATE_POLYLINE',
    error: 'Polyline needs at least three distinct vertices.'
  };
  const corners = {};
  for (let i = 0; i < pts.length; i++) {
    if (!closed && (i === 0 || i === pts.length - 1)) continue;
    const prev = pts[(i - 1 + pts.length) % pts.length],
      q = pts[i],
      next = pts[(i + 1) % pts.length],
      u1 = unit(sub(prev, q)),
      u2 = unit(sub(next, q));
    if (!u1 || !u2) return {
      ok: false,
      code: 'DEGENERATE_VERTEX',
      error: `Vertex ${i+1} is degenerate.`
    };
    const co = Math.max(-1, Math.min(1, dot(u1, u2))),
      theta = Math.acos(co);
    if (theta < 1e-7 || Math.PI - theta < 1e-7) return {
      ok: false,
      code: 'COLLINEAR_VERTEX',
      error: `Vertex ${i+1} is collinear.`
    };
    const t = r <= EPS ? 0 : r / Math.tan(theta / 2),
      pa = add(q, mul(u1, t)),
      pb = add(q, mul(u2, t));
    let arc = null;
    if (r > EPS) {
      const bis = unit(add(u1, u2));
      if (!bis) return {
        ok: false,
        code: 'INVALID_BISECTOR',
        error: `Cannot construct fillet at vertex ${i+1}.`
      };
      const c = add(q, mul(bis, r / Math.sin(theta / 2)));
      arc = filletArcGeometry(c, r, pa, pb);
      if (!arc) return {
        ok: false,
        code: 'ARC_BUILD',
        error: `Cannot construct fillet at vertex ${i+1}.`
      }
    }
    corners[i] = {
      pa,
      pb,
      arc,
      t
    }
  }
  // Adjacent fillets may not consume or reverse a source segment.
  for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
    const j = (i + 1) % pts.length,
      L = filletDistance(pts[i], pts[j]);
    if (!(L > EPS)) return {
      ok: false,
      code: 'ZERO_SEGMENT',
      error: `Segment ${i+1} has zero length.`
    };
    const left = corners[i]?.t || 0,
      right = corners[j]?.t || 0;
    if (left + right > L - EPS * 20) return {
      ok: false,
      code: 'RADIUS_TOO_LARGE',
      error: `Radius is too large for segment ${i+1}.`
    }
  }
  const segs = [];
  if (!closed) {
    let cur = P(pts[0]);
    for (let i = 1; i < pts.length - 1; i++) {
      const c = corners[i];
      if (filletDistance(cur, c.pa) > EPS) segs.push({
        kind: 'LINE',
        a: P(cur),
        b: P(c.pa)
      });
      if (c.arc) {
        const ar = filletPlineArcRecord(c.arc, r);
        if (ar) segs.push(ar)
      }
      cur = P(c.pb)
    }
    if (filletDistance(cur, pts[pts.length - 1]) > EPS) segs.push({
      kind: 'LINE',
      a: P(cur),
      b: P(pts[pts.length - 1])
    })
  } else {
    for (let i = 0; i < pts.length; i++) {
      const c = corners[i],
        next = corners[(i + 1) % pts.length];
      if (c.arc) {
        const ar = filletPlineArcRecord(c.arc, r);
        if (ar) segs.push(ar)
      }
      if (filletDistance(c.pb, next.pa) > EPS) segs.push({
        kind: 'LINE',
        a: P(c.pb),
        b: P(next.pa)
      })
    }
  }
  const fallback = filletPlineFallback(segs, segs[0]?.a || pts[0]);
  if (fallback.length < 2) return {
    ok: false,
    code: 'NO_RESULT',
    error: 'FILLET produced no usable polyline.'
  };
  return {
    ok: true,
    object: {
      ...source,
      type: 'pline',
      pts: fallback,
      closed,
      plineSegments: segs,
      hasArcSegments: segs.some(x => x.kind === 'ARC'),
      curveServiceFillet: true,
      filletRadius: r
    },
    segs,
    method: 'ANALYTIC_LINEAR_PLINE',
    openEndClosure: false
  }
}

function chamferLineBranch(o, pick, q) {
  if (!o || o.type !== 'line' || !o.a || !o.b) return null;
  const dv = sub(o.b, o.a),
    u = unit(dv);
  if (!u) return null;
  const sp = dot(sub(P(pick || lerp(o.a, o.b, .5)), q), u),
    sa = dot(sub(o.a, q), u),
    sb = dot(sub(o.b, q), u);
  let sign = Math.abs(sp) > EPS ? (sp > 0 ? 1 : -1) : 0;
  if (!sign) {
    const aa = Math.abs(sa),
      bb = Math.abs(sb);
    const z = aa >= bb ? sa : sb;
    if (Math.abs(z) <= EPS) return null;
    sign = z > 0 ? 1 : -1
  }
  const dir = mul(u, sign),
    da = dot(sub(o.a, q), dir),
    db = dot(sub(o.b, q), dir),
    keepKey = da >= db ? 'a' : 'b',
    trimKey = keepKey === 'a' ? 'b' : 'a';
  return {
    dir,
    keepKey,
    trimKey,
    keep: P(o[keepKey]),
    trim: P(o[trimKey]),
    pickSigned: sp
  };
}

function chamferReplaceLine(o, branch, p) {
  const z = {
    ...o,
    a: P(o.a),
    b: P(o.b)
  };
  z[branch.trimKey] = P(p);
  return len(sub(z.b, z.a)) > EPS ? z : null
}

function chamferLinePair(a, b, pickA, pickB, opt = {}) {
  if (!a || !b || a.type !== 'line' || b.type !== 'line') return {
    ok: false,
    code: 'UNSUPPORTED_TYPE',
    error: 'CHAMFER pair currently supports two LINE objects.'
  };
  const q0 = lineIntersection(a.a, a.b, b.a, b.b, true, true);
  if (!q0) return {
    ok: false,
    code: 'PARALLEL_OR_COINCIDENT',
    error: 'Lines are parallel, coincident, or have no finite corner.'
  };
  const q = {
      x: q0.x,
      y: q0.y
    },
    A = chamferLineBranch(a, pickA, q),
    B = chamferLineBranch(b, pickB, q);
  if (!A || !B) return {
    ok: false,
    code: 'AMBIGUOUS_PICK',
    error: 'Unable to determine the selected line branches.'
  };
  const d1 = Number(opt.distance1),
    rawD2 = Number(opt.distance2),
    method = String(opt.method || 'DISTANCE').toUpperCase();
  if (!Number.isFinite(d1) || d1 < 0 || !Number.isFinite(rawD2) || rawD2 < 0) return {
    ok: false,
    code: 'INVALID_DISTANCE',
    error: 'Chamfer distances must be finite and non-negative.'
  };
  const co = Math.max(-1, Math.min(1, dot(A.dir, B.dir))),
    phi = Math.acos(co);
  if (phi <= EPS || Math.PI - phi <= EPS) return {
    ok: false,
    code: 'DEGENERATE_CORNER',
    error: 'Selected branches do not form a finite chamfer corner.'
  };
  let d2 = rawD2,
    alpha = null;
  if (method === 'ANGLE') {
    alpha = Number(opt.angle) * Math.PI / 180;
    if (!Number.isFinite(alpha) || !(alpha >= 0 && alpha < Math.PI - EPS)) return {
      ok: false,
      code: 'INVALID_ANGLE',
      error: 'Chamfer angle must be finite, zero or greater, and less than 180 degrees.'
    };
    if (phi + alpha >= Math.PI - EPS) return {
      ok: false,
      code: 'ANGLE_NO_SOLUTION',
      error: 'Chamfer angle has no finite solution for the selected branches.'
    };
    d2 = d1 <= EPS ? 0 : d1 * Math.sin(alpha) / Math.sin(phi + alpha);
    if (!Number.isFinite(d2) || d2 < 0) return {
      ok: false,
      code: 'ANGLE_NO_SOLUTION',
      error: 'Chamfer angle produced no finite second distance.'
    };
  }
  const p1 = add(q, mul(A.dir, d1)),
    p2 = add(q, mul(B.dir, d2)),
    n1 = chamferReplaceLine(a, A, p1),
    n2 = chamferReplaceLine(b, B, p2);
  if (!n1 || !n2) return {
    ok: false,
    code: 'INVALID_RESULT',
    error: 'Chamfer would create degenerate source geometry.'
  };
  const connector = len(sub(p2, p1)) > EPS ? {
    type: 'line',
    a: P(p1),
    b: P(p2),
    chamferOptions: {
      method,
      distance1: d1,
      distance2: d2,
      angle: Number(opt.angle) || 0
    },
    curveServiceChamfer: true
  } : null;
  return {
    ok: true,
    q,
    p1,
    p2,
    n1,
    n2,
    connector,
    distance1: d1,
    distance2: d2,
    zero: !connector,
    method: method === 'ANGLE' ? 'ANGLE' : 'DISTANCE',
    pickOrderPreserved: true
  };
}

function chamferLinearPolyline(source, opt = {}) {
  if (!teIsLinearPline(source) || !Array.isArray(source.pts) || source.pts.length < 3) return {
    ok: false,
    code: 'UNSUPPORTED_POLYLINE',
    error: 'CHAMFER Polyline currently requires a linear 2D polyline with at least three vertices.'
  };
  let pts = source.pts.map(P),
    closed = !!source.closed;
  if (closed && pts.length > 2 && dist2(pts[0], pts[pts.length - 1]) <= EPS * EPS) pts.pop();
  if (pts.length < 3) return {
    ok: false,
    code: 'DEGENERATE_POLYLINE',
    error: 'Polyline needs at least three distinct vertices.'
  };
  const method = String(opt.method || 'DISTANCE').toUpperCase(),
    d1 = Number(opt.distance1),
    rawD2 = Number(opt.distance2),
    alpha = Number(opt.angle) * Math.PI / 180;
  if (!Number.isFinite(d1) || d1 < 0 || !Number.isFinite(rawD2) || rawD2 < 0) return {
    ok: false,
    code: 'INVALID_DISTANCE',
    error: 'Chamfer distances must be finite and non-negative.'
  };
  if (method === 'ANGLE' && (!Number.isFinite(alpha) || !(alpha >= 0 && alpha < Math.PI - EPS))) return {
    ok: false,
    code: 'INVALID_ANGLE',
    error: 'Chamfer angle must be finite, zero or greater, and less than 180 degrees.'
  };
  const corners = {};
  for (let i = 0; i < pts.length; i++) {
    if (!closed && (i === 0 || i === pts.length - 1)) continue;
    const prev = pts[(i - 1 + pts.length) % pts.length],
      q = pts[i],
      next = pts[(i + 1) % pts.length],
      u1 = unit(sub(prev, q)),
      u2 = unit(sub(next, q));
    if (!u1 || !u2) return {
      ok: false,
      code: 'DEGENERATE_VERTEX',
      error: `Vertex ${i+1} is degenerate.`
    };
    const phi = Math.acos(Math.max(-1, Math.min(1, dot(u1, u2))));
    if (phi <= EPS || Math.PI - phi <= EPS) continue;
    let d2 = rawD2;
    if (method === 'ANGLE') {
      if (phi + alpha >= Math.PI - EPS) continue;
      d2 = d1 <= EPS ? 0 : d1 * Math.sin(alpha) / Math.sin(phi + alpha);
      if (!Number.isFinite(d2) || d2 < 0) continue
    }
    corners[i] = {
      p1: add(q, mul(u1, d1)),
      p2: add(q, mul(u2, d2)),
      d1,
      d2,
      valid: true
    };
  }
  // AutoCAD leaves vertices untouched when a source segment is too short. Disable both adjacent chamfers on such a segment.
  let changed = true;
  while (changed) {
    changed = false;
    const segN = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < segN; i++) {
      const j = (i + 1) % pts.length,
        L = len(sub(pts[j], pts[i]));
      if (!(L > EPS)) return {
        ok: false,
        code: 'ZERO_SEGMENT',
        error: `Segment ${i+1} has zero length.`
      };
      const left = corners[i]?.valid ? corners[i].d2 : 0,
        right = corners[j]?.valid ? corners[j].d1 : 0;
      if (left + right > L - EPS * 20) {
        if (corners[i]?.valid) {
          corners[i].valid = false;
          changed = true
        }
        if (corners[j]?.valid) {
          corners[j].valid = false;
          changed = true
        }
      }
    }
  }
  const out = [],
    connectors = [];
  const push = q => {
    if (!out.length || dist2(out[out.length - 1], q) > EPS * EPS) out.push(P(q))
  };
  if (!closed) push(pts[0]);
  for (let i = 0; i < pts.length; i++) {
    const c = corners[i];
    if (!c || !c.valid) {
      if (closed || (!closed && i > 0 && i < pts.length - 1)) push(pts[i]);
      continue
    }
    push(c.p1);
    if (dist2(c.p1, c.p2) > EPS * EPS) {
      connectors.push({
        type: 'line',
        a: P(c.p1),
        b: P(c.p2),
        chamferOptions: {
          method,
          distance1: c.d1,
          distance2: c.d2,
          angle: Number(opt.angle) || 0
        },
        curveServiceChamfer: true
      });
      push(c.p2)
    } else push(pts[i]);
  }
  if (!closed) push(pts[pts.length - 1]);
  if (out.length < 2) return {
    ok: false,
    code: 'NO_RESULT',
    error: 'CHAMFER produced no usable polyline.'
  };
  const same = out.length === pts.length && out.every((q, i) => dist2(q, pts[i]) <= EPS * EPS);
  return {
    ok: true,
    object: {
      ...source,
      type: 'pline',
      pts: out,
      closed,
      plineSegments: undefined,
      hasArcSegments: false,
      curveServiceChamfer: true,
      chamferOptions: {
        method,
        distance1: d1,
        distance2: rawD2,
        angle: Number(opt.angle) || 0
      }
    },
    connectors,
    changed: !same,
    skippedVertices: Object.values(corners).filter(c => c && !c.valid).length,
    method: 'ANALYTIC_LINEAR_PLINE'
  };
}
// BREAK / BREAKATPOINT projection and split semantics belong to the canonical Curve Geometry Service.
function breakProject(o, p) {
  const type = teCurveType(o);
  if (!o || !p) return {
    ok: false,
    code: 'INVALID_INPUT',
    error: 'Curve and break point are required.'
  };
  if (type === 'spline') return {
    ok: false,
    code: 'SPLINE_DEFERRED',
    error: 'SPLINE BREAK is deferred until exact canonical spline subcurve reconstruction is available.'
  };
  if (type === 'pline' && !teIsLinearPline(o)) return {
    ok: false,
    code: 'PLINE_ARC_SEGMENTS_DEFERRED',
    error: 'BREAK on arc-segment POLYLINE is deferred in the current safe scope.'
  };
  if (!['line', 'arc', 'circle', 'pline', 'ellipse', 'ellipsearc'].includes(type)) return {
    ok: false,
    code: 'UNSUPPORTED_TYPE',
    error: `BREAK does not support ${String(o.type||'this object').toUpperCase()} in the current scope.`
  };
  const q = closestPoint(o, p);
  if (!q || !q.q || !Number.isFinite(q.t)) return {
    ok: false,
    code: 'PROJECTION_FAILED',
    error: 'Break point could not be projected to the selected curve.'
  };
  return {
    ok: true,
    q: P(q.q),
    t: Math.max(0, Math.min(1, Number(q.t))),
    distance: Number(q.d) || 0,
    method: q.method || 'CURVE_CLOSEST_POINT',
    approximate: !!q.approximate
  };
}

function breakPlinePointAt(data, d) {
  d = Math.max(0, Math.min(data.total, d));
  let sg = data.segs[data.segs.length - 1];
  for (const q of data.segs) {
    if (d <= q.start + q.len + EPS * 20) {
      sg = q;
      break
    }
  }
  const u = sg.len > EPS ? Math.max(0, Math.min(1, (d - sg.start) / sg.len)) : 0;
  return lerp(sg.a, sg.b, u)
}

function breakPlineData(o) {
  if (!teIsLinearPline(o)) return null;
  const segs = tePlineSegments(o),
    total = segs[0]?.total || 0;
  return total > EPS ? {
    segs,
    total,
    closed: !!o.closed
  } : null
}

function breakPlineSub(o, data, d0, d1) {
  if (!data || d1 - d0 <= EPS * 20) return null;
  const out = [breakPlinePointAt(data, d0)];
  for (const sg of data.segs) {
    const e = sg.start + sg.len;
    if (e > d0 + EPS * 20 && e < d1 - EPS * 20) out.push(P(sg.b))
  }
  out.push(breakPlinePointAt(data, d1));
  const clean = [];
  for (const q of out)
    if (!clean.length || dist2(clean[clean.length - 1], q) > EPS * EPS * 100) clean.push(P(q));
  return clean.length >= 2 ? {
    type: 'pline',
    pts: clean,
    closed: false,
    hasArcSegments: false
  } : null
}

function breakPlineClosedRemainder(o, data, startD, endD) {
  if (!data || !(data.total > EPS)) return null;
  const T = data.total,
    at = d => breakPlinePointAt(data, ((d % T) + T) % T);
  while (startD < 0) startD += T;
  while (startD >= T) startD -= T;
  while (endD < 0) endD += T;
  while (endD >= T) endD -= T;
  if (endD <= startD + EPS * 20) endD += T;
  if (endD - startD >= T - EPS * 20) return null;
  const cuts = [];
  for (const sg of data.segs) {
    const e = sg.start + sg.len;
    for (const k of [e, e + T])
      if (k > startD + EPS * 20 && k < endD - EPS * 20) cuts.push(k)
  }
  cuts.sort((a, b) => a - b);
  const pts = [at(startD), ...cuts.map(at), at(endD)],
    clean = [];
  for (const q of pts)
    if (!clean.length || dist2(clean[clean.length - 1], q) > EPS * EPS * 100) clean.push(P(q));
  return clean.length >= 2 ? {
    type: 'pline',
    pts: clean,
    closed: false,
    hasArcSegments: false
  } : null
}

function breakOpenPiece(o, t0, t1) {
  if (t1 - t0 <= EPS * 20) return null;
  const type = teCurveType(o);
  if (type === 'line') return {
    type: 'line',
    a: pointAt(o, t0),
    b: pointAt(o, t1)
  };
  if (type === 'arc') {
    const q = arcSweepData(o);
    if (!q) return null;
    const a0 = q.ccw ? q.a0 + q.sweep * t0 : q.a0 - q.sweep * t0,
      a1 = q.ccw ? q.a0 + q.sweep * t1 : q.a0 - q.sweep * t1;
    return arcFromCenterAngles(q.c, q.r, a0, a1, q.ccw)
  }
  if (type === 'pline') {
    const data = breakPlineData(o);
    return data ? breakPlineSub(o, data, t0 * data.total, t1 * data.total) : null
  }
  if (type === 'ellipsearc') {
    const iv = ellipseInterval(o),
      start = iv.ccw ? iv.start + iv.sweep * t0 : iv.start - iv.sweep * t0,
      end = iv.ccw ? iv.start + iv.sweep * t1 : iv.start - iv.sweep * t1;
    return {
      type: 'ellipsearc',
      c: P(o.c),
      rx: Number(o.rx),
      ry: Number(o.ry),
      rotation: Number(o.rotation) || 0,
      start,
      end,
      ccw: iv.ccw
    }
  }
  return null
}

function breakCurve(o, p1, p2) {
  const A = breakProject(o, p1);
  if (!A.ok) return A;
  const B = breakProject(o, p2);
  if (!B.ok) return B;
  const type = teCurveType(o),
    same = Math.abs(A.t - B.t) <= 1e-9 || dist2(A.q, B.q) <= EPS * EPS * 100;
  if (type === 'circle') {
    if (same) return {
      ok: false,
      code: 'CLOSED_SINGLE_POINT',
      error: 'A closed CIRCLE cannot be split at a single point.'
    };
    const g = arcFromCenterAngles(P(o.c), Math.abs(Number(o.r) || 0), TAU * B.t, TAU * A.t, true);
    return g ? {
      ok: true,
      replacements: [g],
      first: A,
      second: B,
      same: false,
      closedDirection: 'REMOVE_FIRST_TO_SECOND_CCW'
    } : {
      ok: false,
      code: 'INVALID_CIRCLE',
      error: 'Circle break result is invalid.'
    }
  }
  if (type === 'ellipse') {
    if (same) return {
      ok: false,
      code: 'CLOSED_SINGLE_POINT',
      error: 'A closed ELLIPSE cannot be split at a single point.'
    };
    const g = {
      type: 'ellipsearc',
      c: P(o.c),
      rx: Number(o.rx),
      ry: Number(o.ry),
      rotation: Number(o.rotation) || 0,
      start: TAU * B.t,
      end: TAU * A.t,
      ccw: true
    };
    return {
      ok: true,
      replacements: [g],
      first: A,
      second: B,
      same: false,
      approximateProjection: true,
      closedDirection: 'REMOVE_FIRST_TO_SECOND_CCW'
    }
  }
  if (type === 'pline' && o.closed) {
    if (same) return {
      ok: false,
      code: 'CLOSED_SINGLE_POINT',
      error: 'A closed POLYLINE cannot be split at a single point.'
    };
    const data = breakPlineData(o),
      g = data ? breakPlineClosedRemainder(o, data, B.t * data.total, A.t * data.total) : null;
    return g ? {
      ok: true,
      replacements: [g],
      first: A,
      second: B,
      same: false
    } : {
      ok: false,
      code: 'PLINE_COLLAPSE',
      error: 'Break points would remove the entire closed polyline.'
    }
  }
  let t1 = Math.min(A.t, B.t),
    t2 = Math.max(A.t, B.t),
    replacements = [];
  if (same) {
    const a = breakOpenPiece(o, 0, A.t),
      b = breakOpenPiece(o, A.t, 1);
    if (a) replacements.push(a);
    if (b) replacements.push(b);
    if (replacements.length !== 2) return {
      ok: false,
      code: 'ENDPOINT_SINGLE_POINT',
      error: 'A single-point break must be inside the open object.'
    };
    return {
      ok: true,
      replacements,
      first: A,
      second: B,
      same: true
    }
  }
  const left = breakOpenPiece(o, 0, t1),
    right = breakOpenPiece(o, t2, 1);
  if (left) replacements.push(left);
  if (right) replacements.push(right);
  return {
    ok: true,
    replacements,
    first: A,
    second: B,
    same: false,
    removedAll: replacements.length === 0
  };
}

function breakAtPointCurve(o, p) {
  const type = teCurveType(o);
  if (type === 'circle' || type === 'ellipse' || (type === 'pline' && o?.closed)) return {
    ok: false,
    code: 'CLOSED_UNSUPPORTED',
    error: 'BREAKATPOINT supports only open 2D objects in the current scope.'
  };
  if (!['line', 'arc', 'pline'].includes(type)) return {
    ok: false,
    code: type === 'spline' ? 'SPLINE_DEFERRED' : 'UNSUPPORTED_TYPE',
    error: type === 'spline' ? 'SPLINE BREAKATPOINT is deferred.' : 'BREAKATPOINT supports LINE, ARC, and open linear POLYLINE in the current scope.'
  };
  const A = breakProject(o, p);
  if (!A.ok) return A;
  const left = breakOpenPiece(o, 0, A.t),
    right = breakOpenPiece(o, A.t, 1);
  if (!left || !right) return {
    ok: false,
    code: 'ENDPOINT_SINGLE_POINT',
    error: 'BREAKATPOINT requires an interior point that produces two non-zero objects.'
  };
  return {
    ok: true,
    replacements: [left, right],
    point: A,
    same: true
  };
}
// JOIN compatibility / concatenation belongs to the canonical Curve Geometry Service.
function joinAngleDelta(a, b) {
  let d = (b - a) % TAU;
  if (d < 0) d += TAU;
  return d
}

function joinLine(source, members = [], tol = EPS * 10) {
  const src = [source, ...members];
  if (!source || source.type !== 'line' || src.some(o => o?.type !== 'line')) return {
    ok: false,
    code: 'LINE_ONLY',
    error: 'A LINE source can join only LINE objects.'
  };
  const u = unit(sub(source.b, source.a));
  if (!u) return {
    ok: false,
    code: 'DEGENERATE_SOURCE',
    error: 'JOIN source LINE has zero length.'
  };
  let lo = 0,
    hi = len(sub(source.b, source.a));
  for (const o of src) {
    if (!o?.a || !o?.b || len(sub(o.b, o.a)) <= tol) return {
      ok: false,
      code: 'ZERO_MEMBER',
      error: 'JOIN contains a zero-length LINE.'
    };
    for (const q of [o.a, o.b]) {
      const v = sub(q, source.a);
      if (Math.abs(cross(u, v)) > tol) return {
        ok: false,
        code: 'NON_COLLINEAR',
        error: 'LINE objects must be collinear.'
      };
      const t = dot(v, u);
      lo = Math.min(lo, t);
      hi = Math.max(hi, t)
    }
  }
  return hi - lo > tol ? {
    ok: true,
    object: {
      type: 'line',
      a: add(source.a, mul(u, lo)),
      b: add(source.a, mul(u, hi))
    },
    family: 'LINE',
    gapsAllowed: true
  } : {
    ok: false,
    code: 'NO_SPAN',
    error: 'JOIN produced no usable LINE span.'
  };
}

function joinArc(source, members = [], opt = {}) {
  const tol = Math.max(Number(opt.tolerance) || EPS * 10, EPS * 10),
    src = [source, ...members];
  if (!source || source.type !== 'arc' || src.some(o => o?.type !== 'arc')) return {
    ok: false,
    code: 'ARC_ONLY',
    error: 'An ARC source can join only ARC objects.'
  };
  const b = arcSweepData(source);
  if (!b) return {
    ok: false,
    code: 'INVALID_SOURCE',
    error: 'JOIN source ARC is invalid.'
  };
  const rows = [];
  for (const o of src) {
    const q = arcSweepData(o);
    if (!q || len(sub(q.c, b.c)) > tol || Math.abs(q.r - b.r) > tol) return {
      ok: false,
      code: 'INCOMPATIBLE_ARC',
      error: 'ARC objects must have the same center and radius.'
    };
    rows.push(q)
  }
  if (opt.close) return {
    ok: true,
    object: {
      type: 'circle',
      c: P(b.c),
      r: b.r
    },
    family: 'CIRCLE',
    closed: true
  };
  const start = b.a0,
    cover = [];
  for (const q of rows) {
    const span = Math.min(TAU, Math.max(0, q.sweep)),
      s = joinAngleDelta(start, q.ccw ? q.a0 : q.a1);
    if (span >= TAU - tol) return {
      ok: true,
      object: {
        type: 'circle',
        c: P(b.c),
        r: b.r
      },
      family: 'CIRCLE',
      closed: true
    };
    const e = s + span;
    if (e <= TAU + tol) cover.push([Math.max(0, s), Math.min(TAU, e)]);
    else {
      cover.push([s, TAU]);
      cover.push([0, e - TAU])
    }
  }
  cover.sort((u, v) => u[0] - v[0] || u[1] - v[1]);
  if (cover.length && cover[0][0] <= tol) {
    let hi = cover[0][1],
      complete = hi >= TAU - tol;
    for (let i = 1; i < cover.length && !complete; i++) {
      const r = cover[i];
      if (r[0] > hi + tol) break;
      hi = Math.max(hi, r[1]);
      complete = hi >= TAU - tol
    }
    if (complete) return {
      ok: true,
      object: {
        type: 'circle',
        c: P(b.c),
        r: b.r
      },
      family: 'CIRCLE',
      closed: true
    }
  }
  let sweep = joinAngleDelta(start, b.a1);
  for (const q of rows) sweep = Math.max(sweep, joinAngleDelta(start, q.a0), joinAngleDelta(start, q.a1))
  if (!(sweep > tol)) return {
    ok: false,
    code: 'NO_SPAN',
    error: 'JOIN produced no usable ARC span.'
  };
  if (sweep >= TAU - tol) return {
    ok: true,
    object: {
      type: 'circle',
      c: P(b.c),
      r: b.r
    },
    family: 'CIRCLE',
    closed: true
  };
  const g = arcFromCenterAngles(P(b.c), b.r, start, start + sweep, true);
  return g ? {
    ok: true,
    object: g,
    family: 'ARC',
    gapsAllowed: true,
    counterclockwise: true
  } : {
    ok: false,
    code: 'INVALID_RESULT',
    error: 'JOIN ARC result is invalid.'
  };
}

function joinEllipseArc(source, members = [], opt = {}) {
  const tol = Math.max(Number(opt.tolerance) || EPS * 10, EPS * 10),
    src = [source, ...members];
  if (!source || source.type !== 'ellipsearc' || src.some(o => o?.type !== 'ellipsearc')) return {
    ok: false,
    code: 'ELLIPSEARC_ONLY',
    error: 'An ELLIPSEARC source can join only ELLIPSEARC objects.'
  };
  const same = o => o && len(sub(o.c, source.c)) <= tol && Math.abs(Number(o.rx) - Number(source.rx)) <= tol && Math.abs(Number(o.ry) - Number(source.ry)) <= tol && Math.abs(norm((Number(o.rotation) || 0) - (Number(source.rotation) || 0))) <= 1e-7;
  if (src.some(o => !same(o))) return {
    ok: false,
    code: 'INCOMPATIBLE_ELLIPSEARC',
    error: 'ELLIPSEARC objects must share center, axes, and rotation.'
  };
  if (opt.close) return {
    ok: true,
    object: {
      type: 'ellipse',
      c: P(source.c),
      rx: Number(source.rx),
      ry: Number(source.ry),
      rotation: Number(source.rotation) || 0
    },
    family: 'ELLIPSE',
    closed: true,
    partial: true
  };
  const iv = ellipseInterval(source),
    start = iv.start;
  let sweep = iv.sweep;
  for (const o of src) {
    const q = ellipseInterval(o);
    sweep = Math.max(sweep, joinAngleDelta(start, q.start), joinAngleDelta(start, q.end))
  }
  if (!(sweep > tol)) return {
    ok: false,
    code: 'NO_SPAN',
    error: 'JOIN produced no usable ELLIPSEARC span.'
  };
  if (sweep >= TAU - tol) return {
    ok: true,
    object: {
      type: 'ellipse',
      c: P(source.c),
      rx: Number(source.rx),
      ry: Number(source.ry),
      rotation: Number(source.rotation) || 0
    },
    family: 'ELLIPSE',
    closed: true,
    partial: true
  };
  return {
    ok: true,
    object: {
      type: 'ellipsearc',
      c: P(source.c),
      rx: Number(source.rx),
      ry: Number(source.ry),
      rotation: Number(source.rotation) || 0,
      start,
      end: start + sweep,
      ccw: true
    },
    family: 'ELLIPSEARC',
    gapsAllowed: true,
    counterclockwise: true,
    partial: true
  };
}

function joinPathSegments(o) {
  if (!o || o.closed) return null;
  if (o.type === 'line') {
    if (!o.a || !o.b || len(sub(o.b, o.a)) <= EPS) return null;
    return [{
      kind: 'LINE',
      type: 'line',
      a: P(o.a),
      b: P(o.b)
    }]
  }
  if (o.type === 'arc') {
    const q = arcSweepData(o);
    if (!q) return null;
    return [{
      kind: 'ARC',
      type: 'arc',
      a: P(o.a),
      m: P(o.m),
      b: P(o.b)
    }]
  }
  if (o.type !== 'pline') return null;
  if (Array.isArray(o.plineSegments) && o.plineSegments.length) return o.plineSegments.map(seg => seg.kind === 'ARC' ? {
    kind: 'ARC',
    type: 'arc',
    a: P(seg.a),
    m: P(seg.m),
    b: P(seg.b)
  } : {
    kind: 'LINE',
    type: 'line',
    a: P(seg.a),
    b: P(seg.b)
  });
  const pts = o.pts || [],
    out = [];
  for (let i = 1; i < pts.length; i++) {
    if (len(sub(pts[i], pts[i - 1])) <= EPS) return null;
    out.push({
      kind: 'LINE',
      type: 'line',
      a: P(pts[i - 1]),
      b: P(pts[i])
    })
  }
  return out.length ? out : null
}

function reverseJoinSegments(segs) {
  return segs.slice().reverse().map(seg => seg.kind === 'ARC' ? {
    kind: 'ARC',
    type: 'arc',
    a: P(seg.b),
    m: P(seg.m),
    b: P(seg.a)
  } : {
    kind: 'LINE',
    type: 'line',
    a: P(seg.b),
    b: P(seg.a)
  })
}

function joinPolyline(source, members = [], opt = {}) {
  const tol = Math.max(Number(opt.tolerance) || EPS * 10, EPS * 10),
    items = [source, ...members].filter(Boolean),
    paths = items.map(joinPathSegments);
  if (!items.length || paths.some(q => !q)) return {
    ok: false,
    code: 'UNSUPPORTED_MEMBER',
    error: 'POLYLINE JOIN requires open LINE, ARC, or POLYLINE members.'
  };
  // Detect branches before ordering. Endpoint clusters may have degree <= 2 only.
  const ends = /** @type {any[]} */ (paths.map((q, i) => ({
      i,
      a: q[0].a,
      b: q[q.length - 1].b
    }))),
    clusters = [];
  const cluster = p => {
    let k = clusters.findIndex(c => len(sub(c.p, p)) <= tol);
    if (k < 0) {
      clusters.push({
        p: P(p),
        degree: 0
      });
      k = clusters.length - 1
    }
    clusters[k].degree++;
    return k
  };
  for (const e of ends) {
    e.ca = cluster(e.a);
    e.cb = cluster(e.b)
  }
  if (clusters.some(c => c.degree > 2)) return {
    ok: false,
    code: 'BRANCHING_TOPOLOGY',
    error: 'POLYLINE JOIN rejects branching topology.'
  };
  // Connectivity check on item graph.
  const seen = new Set([0]),
    queue = [0];
  while (queue.length) {
    const i = queue.shift(),
      e = ends[i];
    for (const f of ends) {
      if (seen.has(f.i)) continue;
      if (e.ca === f.ca || e.ca === f.cb || e.cb === f.ca || e.cb === f.cb) {
        seen.add(f.i);
        queue.push(f.i)
      }
    }
  }
  if (seen.size !== items.length) return {
    ok: false,
    code: 'NON_CONTIGUOUS',
    error: 'POLYLINE JOIN members must be contiguous.'
  };
  let chain = paths[0].map(x => ({
      ...x
    })),
    remain = paths.slice(1).map(q => q.map(x => ({
      ...x
    })));
  while (remain.length) {
    const ca = chain[0].a,
      cb = chain[chain.length - 1].b;
    let found = -1,
      prepend = false,
      rev = false;
    for (let i = 0; i < remain.length; i++) {
      const q = remain[i],
        qa = q[0].a,
        qb = q[q.length - 1].b;
      if (len(sub(cb, qa)) <= tol) {
        found = i;
        break
      }
      if (len(sub(cb, qb)) <= tol) {
        found = i;
        rev = true;
        break
      }
      if (len(sub(ca, qb)) <= tol) {
        found = i;
        prepend = true;
        break
      }
      if (len(sub(ca, qa)) <= tol) {
        found = i;
        prepend = true;
        rev = true;
        break
      }
    }
    if (found < 0) return {
      ok: false,
      code: 'ORDER_FAILED',
      error: 'POLYLINE JOIN path ordering failed.'
    };
    let q = remain.splice(found, 1)[0];
    if (rev) q = reverseJoinSegments(q);
    chain = prepend ? [...q, ...chain] : [...chain, ...q]
  }
  const closed = len(sub(chain[0].a, chain[chain.length - 1].b)) <= tol,
    pts = [P(chain[0].a), ...chain.map(seg => P(seg.b))];
  if (closed && pts.length > 1 && len(sub(pts[0], pts[pts.length - 1])) <= tol) pts.pop();
  return {
    ok: true,
    object: {
      type: 'pline',
      pts,
      closed,
      plineSegments: chain,
      hasArcSegments: chain.some(seg => seg.kind === 'ARC'),
      v05CanonicalJoin: true
    },
    family: 'PLINE',
    contiguous: true
  };
}

function joinMultiple(items = [], opt = {}) {
  const key = o => String(o?.entityId || '') || JSON.stringify(o),
    src = items.filter(Boolean).slice().sort((a, b) => key(a).localeCompare(key(b)));
  if (src.length < 2) return {
    ok: false,
    code: 'NEED_MULTIPLE',
    error: 'JOIN requires at least two objects for multiple-at-once workflow.'
  };
  if (src.some(o => o.closed || ['circle', 'ellipse', 'xline', 'ray'].includes(o.type))) return {
    ok: false,
    code: 'CLOSED_OR_INFINITE',
    error: 'Closed objects, RAY, and XLINE cannot be joined.'
  };
  if (src.some(o => o.type === 'spline' || o.type === 'ellipsearc')) return {
    ok: false,
    code: 'SPLINE_RESULT_DEFERRED',
    error: 'Multiple-at-once JOIN requiring a SPLINE result is deferred in the current 2D scope.'
  };
  if (src.every(o => o.type === 'line')) {
    const r = joinLine(src[0], src.slice(1), opt.tolerance);
    if (r.ok) return r
  }
  if (src.every(o => o.type === 'arc')) {
    const r = joinArc(src[0], src.slice(1), opt);
    if (r.ok) return r
  }
  if (src.every(o => ['line', 'arc', 'pline'].includes(o.type))) return joinPolyline(src[0], src.slice(1), opt);
  return {
    ok: false,
    code: 'UNSUPPORTED_MIX',
    error: 'Selected objects do not form a supported current 2D JOIN result.'
  };
}

function circleThrough3Lines(lines, picks = []) {
  if (lines.length !== 3 || lines.some(o => o?.type !== 'line')) return null;
  const A = lineIntersection(lines[0].a, lines[0].b, lines[1].a, lines[1].b, true, true),
    B = lineIntersection(lines[1].a, lines[1].b, lines[2].a, lines[2].b, true, true),
    C = lineIntersection(lines[2].a, lines[2].b, lines[0].a, lines[0].b, true, true);
  if (!A || !B || !C) return null;
  const a = {
      x: A.x,
      y: A.y
    },
    b = {
      x: B.x,
      y: B.y
    },
    c = {
      x: C.x,
      y: C.y
    },
    la = Math.hypot(b.x - c.x, b.y - c.y),
    lb = Math.hypot(c.x - a.x, c.y - a.y),
    lc = Math.hypot(a.x - b.x, a.y - b.y),
    s = la + lb + lc;
  if (s < EPS) return null;
  const center = {
      x: (la * a.x + lb * b.x + lc * c.x) / s,
      y: (la * a.y + lb * b.y + lc * c.y) / s
    },
    area = Math.abs(cross(sub(b, a), sub(c, a))) / 2,
    r = 2 * area / s;
  return r > EPS ? {
    type: 'circle',
    c: center,
    r
  } : null
}
// BLEND endpoint differential / G1-G2 spline construction belongs to the canonical Curve Geometry Service.
function blendEligible(o) {
  const t = teCurveType(o);
  if (t === 'line') return len(sub(o?.b || {
    x: 0,
    y: 0
  }, o?.a || {
    x: 0,
    y: 0
  })) > EPS;
  if (t === 'arc') {
    const q = arcSweepData(o);
    return !!q && q.r > EPS && q.sweep > EPS && q.sweep < TAU - EPS
  }
  if (t === 'ellipsearc') {
    const q = ellipseInterval(o);
    return Math.abs(Number(o?.rx) || 0) > EPS && Math.abs(Number(o?.ry) || 0) > EPS && q.sweep > EPS && q.sweep < TAU - EPS
  }
  if (t === 'pline') return !o?.closed && teIsLinearPline(o) && tePlineSegments(o).length > 0;
  return false;
}

function blendNativeCurvature(o, t) {
  const type = teCurveType(o);
  t = t <= .5 ? 0 : 1;
  if (type === 'line' || type === 'pline') return 0;
  if (type === 'arc') {
    const q = arcSweepData(o);
    return q && q.r > EPS ? (q.ccw ? 1 : -1) / q.r : null
  }
  if (type === 'ellipsearc') {
    const q = ellipseInterval(o),
      rx = Math.abs(Number(o.rx) || 0),
      ry = Math.abs(Number(o.ry) || 0);
    if (!(rx > EPS && ry > EPS)) return null;
    const a = q.ccw ? q.start + q.sweep * t : q.start - q.sweep * t,
      sa = Math.sin(a),
      ca = Math.cos(a),
      den = Math.pow(rx * rx * sa * sa + ry * ry * ca * ca, 1.5);
    if (!(den > EPS)) return null;
    return (q.ccw ? 1 : -1) * (rx * ry / den);
  }
  return null;
}

function blendEndpoint(o, p, role = 'FIRST') {
  if (!blendEligible(o)) return null;
  const a = pointAt(o, 0),
    b = pointAt(o, 1);
  if (!a || !b) return null;
  const t = dist2(p || a, a) <= dist2(p || b, b) ? 0 : 1,
    q = t === 0 ? a : b,
    native = tangentAt(o, t),
    k0 = blendNativeCurvature(o, t);
  if (!native || !Number.isFinite(k0)) return null;
  let dir, k;
  if (String(role).toUpperCase() === 'FIRST') {
    dir = t === 0 ? mul(native, -1) : native;
    k = t === 0 ? -k0 : k0
  } else {
    dir = t === 0 ? native : mul(native, -1);
    k = t === 0 ? k0 : -k0
  }
  dir = unit(dir);
  if (!dir) return null;
  return {
    point: P(q),
    parameter: t,
    tangent: dir,
    curvature: k,
    nativeTangent: P(native),
    nativeCurvature: k0,
    endpoint: t === 0 ? 'START' : 'END'
  };
}

function blendControlFinite(a) {
  return Array.isArray(a) && a.length >= 4 && a.every(p => p && Number.isFinite(p.x) && Number.isFinite(p.y))
}

function blendBezierSpline(first, second, continuity = 'TANGENT') {
  const kind = String(continuity || 'TANGENT').toUpperCase() === 'SMOOTH' ? 'SMOOTH' : 'TANGENT',
    A = first?.point,
    B = second?.point,
    T0 = unit(first?.tangent || {}),
    T1 = unit(second?.tangent || {});
  if (!A || !B || !T0 || !T1) return {
    ok: false,
    code: 'INVALID_ENDPOINT_DIFFERENTIAL',
    error: 'Blend endpoint differential is invalid.'
  };
  const chord = sub(B, A),
    L = len(chord);
  if (!(L > EPS * 10)) return {
    ok: false,
    code: 'COINCIDENT_ENDPOINTS',
    error: 'Blend endpoints must be distinct.'
  };
  const speed = L;
  let degree, ctrl;
  if (kind === 'TANGENT') {
    degree = 3;
    const v0 = mul(T0, speed),
      v1 = mul(T1, speed);
    ctrl = [P(A), add(A, mul(v0, 1 / 3)), sub(B, mul(v1, 1 / 3)), P(B)];
  } else {
    degree = 5;
    const k0 = Number(first.curvature),
      k1 = Number(second.curvature);
    if (!Number.isFinite(k0) || !Number.isFinite(k1)) return {
      ok: false,
      code: 'CURVATURE_UNAVAILABLE',
      error: 'Endpoint curvature is unavailable for Smooth blend.'
    };
    const v0 = mul(T0, speed),
      v1 = mul(T1, speed),
      n0 = {
        x: -T0.y,
        y: T0.x
      },
      n1 = {
        x: -T1.y,
        y: T1.x
      },
      a0 = mul(n0, k0 * speed * speed),
      a1 = mul(n1, k1 * speed * speed),
      C = degree * (degree - 1);
    const p1 = add(A, mul(v0, 1 / degree)),
      p2 = add(add(mul(a0, 1 / C), mul(p1, 2)), mul(A, -1)),
      p4 = sub(B, mul(v1, 1 / degree)),
      p3 = add(add(mul(a1, 1 / C), mul(p4, 2)), mul(B, -1));
    ctrl = [P(A), p1, p2, p3, p4, P(B)];
  }
  if (!blendControlFinite(ctrl)) return {
    ok: false,
    code: 'NONFINITE_SPLINE',
    error: 'Blend construction produced invalid control vertices.'
  };
  const o = {
    type: 'spline',
    splineMethod: 'CV',
    degree,
    controlPoints: ctrl,
    knots: bsplineKnots(ctrl.length - 1, degree),
    closed: false,
    blendContinuity: kind,
    blendMetadata: {
      schema: 'iCAD-BLEND-v0.1',
      continuity: kind,
      degree,
      endpointA: {
        parameter: first.parameter,
        endpoint: first.endpoint,
        curvature: first.curvature
      },
      endpointB: {
        parameter: second.parameter,
        endpoint: second.endpoint,
        curvature: second.curvature
      }
    }
  };
  o.pts = sample(o, 192);
  if (!blendControlFinite(o.pts)) return {
    ok: false,
    code: 'NONFINITE_SAMPLE',
    error: 'Blend spline sampling failed.'
  };
  return {
    ok: true,
    object: o,
    degree,
    continuity: kind
  };
}

function blendCurve(o1, p1, o2, p2, continuity = 'TANGENT') {
  if (o1 === o2) return {
    ok: false,
    code: 'SAME_OBJECT',
    error: 'Select two different objects.'
  };
  if (!blendEligible(o1) || !blendEligible(o2)) return {
    ok: false,
    code: 'UNSUPPORTED_SOURCE',
    error: 'BLEND supports LINE, ARC, ELLIPTICAL ARC, and open linear POLYLINE in the current scope. SPLINE source is deferred.'
  };
  const a = blendEndpoint(o1, p1, 'FIRST'),
    b = blendEndpoint(o2, p2, 'SECOND');
  if (!a || !b) return {
    ok: false,
    code: 'ENDPOINT_EVALUATION',
    error: 'Unable to evaluate a valid open-curve endpoint.'
  };
  const r = blendBezierSpline(a, b, continuity);
  if (!r.ok) return r;
  return {
    ...r,
    first: a,
    second: b
  };
}

function splineBlendEndpointDifferential(o, t) {
  if (o?.type !== 'spline' || String(o.splineMethod || '').toUpperCase() !== 'CV') return null;
  const c = o.controlPoints || [],
    p = Math.max(1, Math.floor(Number(o.degree) || 0));
  if (c.length !== p + 1 || p < 2) return null;
  const end = t >= .5 ? 1 : 0;
  if (!end) {
    const v = mul(sub(c[1], c[0]), p),
      a = mul(add(add(c[2], mul(c[1], -2)), c[0]), p * (p - 1)),
      s = len(v);
    if (!(s > EPS)) return null;
    return {
      point: P(c[0]),
      first: v,
      second: a,
      tangent: unit(v),
      curvature: cross(v, a) / (s * s * s)
    }
  }
  const v = mul(sub(c[p], c[p - 1]), p),
    a = mul(add(add(c[p], mul(c[p - 1], -2)), c[p - 2]), p * (p - 1)),
    s = len(v);
  if (!(s > EPS)) return null;
  return {
    point: P(c[p]),
    first: v,
    second: a,
    tangent: unit(v),
    curvature: cross(v, a) / (s * s * s)
  };
}
if (active) {
  window.__iCAD_CURVE_GEOMETRY_V05__ = {
    version: 'iCAD Curve Geometry Service v0.5.7 TRIM_EXTEND_OFFSET_FILLET_CHAMFER_BREAK_JOIN_BLEND',
    EPS,
    TAU,
    P,
    add,
    sub,
    mul,
    dot,
    cross,
    len,
    unit,
    lerp,
    norm,
    rot,
    lineIntersection,
    circumcircle,
    arcSweepData,
    arcFrom3Points,
    arcFromCenterAngles,
    arcFromStartCenterEnd,
    arcFromStartCenterAngle,
    arcFromStartCenterLength,
    arcFromStartEndRadius,
    arcFromStartEndAngle,
    arcFromStartEndDirection,
    ellipsePoint,
    ellipseTangent,
    ellipseParam,
    ellipseInterval,
    ellipseAt,
    splinePoint,
    splineTangent,
    sample,
    cumulative,
    length: curveLength,
    pointAt,
    pointAtLength,
    tangentAt,
    closestPoint,
    bbox,
    intersections,
    intersectionsDetailed,
    curveParameter: teParam,
    curveParameterCandidates: teParamCandidates,
    pointAtExtended: tePointExtended,
    tangentAtExtended: teTangentExtended,
    isLinearPolyline: teIsLinearPline,
    linearPolylineSegments: tePlineSegments,
    split,
    lineOffset,
    offsetLinearPolyline,
    offsetEllipseFamily,
    offsetCurve,
    filletPair,
    filletLinearPolyline,
    chamferLinePair,
    chamferLinearPolyline,
    breakProject,
    breakCurve,
    breakAtPoint: breakAtPointCurve,
    joinLine,
    joinArc,
    joinEllipseArc,
    joinPolyline,
    joinMultiple,
    blendEligible,
    blendEndpoint,
    blendNativeCurvature,
    blendBezierSpline,
    blendCurve,
    splineBlendEndpointDifferential,
    circleThrough3Lines,
    qa() {
      return {
        bounded: true,
        noListeners: true,
        curveFamilies: ['LINE', 'CIRCLE', 'ARC', 'ELLIPSE', 'ELLIPSEARC', 'SPLINE', 'PLINE'],
        services: ['pointAt', 'tangentAt', 'closestPoint', 'length', 'bbox', 'intersection-detailed-analytic-first', 'split', 'offset-curve', 'fillet-tangent-analytic', 'fillet-linear-polyline', 'chamfer-line-analytic', 'chamfer-linear-polyline', 'break-project', 'break-curve', 'break-at-point', 'join-line', 'join-arc', 'join-ellipsearc', 'join-polyline', 'join-multiple', 'arc-construction'],
        intersectionPolicy: {
          analytic: ['LINE-LINE', 'LINE-CIRCLE', 'LINE-ARC', 'LINE-ELLIPSE', 'LINE-ELLIPSEARC', 'CIRCLE-CIRCLE', 'ARC-ARC', 'CIRCLE-ARC'],
          sampledFallback: ['CIRCLE-ELLIPSE', 'ARC-ELLIPSE', 'ELLIPSE-ELLIPSE'],
          samplingCap: 192
        },
        offsetPolicy: {
          analytic: ['LINE', 'XLINE', 'CIRCLE', 'ARC', 'LINEAR_PLINE_GAPTYPE_0'],
          approximated: ['ELLIPSE_TO_SPLINE', 'ELLIPSEARC_TO_SPLINE'],
          deferred: ['SPLINE', 'PLINE_ARC_SEGMENTS'],
          ellipseSampleCap: OFFSET_SAMPLE_CAP,
          polylineSegmentCap: OFFSET_PLINE_SEGMENT_CAP,
          polylineGapTypes: [0]
        },
        filletPolicy: {
          analyticPairs: ['LINE-LINE', 'LINE-ARC', 'LINE-CIRCLE', 'ARC-ARC', 'ARC-CIRCLE', 'CIRCLE-CIRCLE'],
          polyline: ['LINEAR_PLINE'],
          deferred: ['ELLIPSE', 'ELLIPSEARC', 'SPLINE', 'RAY', 'XLINE', 'PLINE_ARC_SEGMENTS', 'OPEN_PLINE_FIRST_LAST_CLOSURE']
        },
        chamferPolicy: {
          analyticPairs: ['LINE-LINE'],
          polyline: ['LINEAR_PLINE'],
          deferred: ['RAY', 'XLINE', 'PLINE_SEGMENT_PICK', 'OPEN_PLINE_ENDPOINT_CLOSURE', 'ARC_SEPARATED_PLINE_SEGMENTS']
        },
        breakPolicy: {
          analytic: ['LINE', 'ARC', 'CIRCLE', 'LINEAR_PLINE'],
          partial: ['ELLIPSE', 'ELLIPSEARC'],
          breakAtPoint: ['LINE', 'ARC', 'OPEN_LINEAR_PLINE'],
          deferred: ['SPLINE', 'PLINE_ARC_SEGMENTS']
        },
        joinPolicy: {
          source: {
            line: 'COLLINEAR_GAPS_ALLOWED',
            arc: 'SAME_CENTER_RADIUS_CCW_GAPS_ALLOWED',
            ellipsearc: 'SAME_AXES_CCW_GAPS_ALLOWED_PARTIAL',
            pline: 'CONTIGUOUS_LINE_ARC_PLINE'
          },
          multiple: ['LINE', 'ARC_OR_CIRCLE', 'CONTIGUOUS_2D_PLINE'],
          deferred: ['SPLINE_RESULT', 'RAY', 'XLINE', 'CLOSED_SOURCE']
        },
        blendPolicy: {
          result: 'CANONICAL_CV_SPLINE',
          tangent: {
            degree: 3,
            continuity: 'G1'
          },
          smooth: {
            degree: 5,
            continuity: 'G2'
          },
          analyticSources: ['LINE', 'ARC', 'OPEN_LINEAR_PLINE'],
          partial: ['ELLIPSEARC_G1_G2_ANALYTIC_PARAMETERIZATION'],
          deferred: ['SPLINE_SOURCE', 'HELIX', 'ARC_SEGMENT_PLINE'],
          closedUnsupported: ['CIRCLE', 'ELLIPSE', 'CLOSED_PLINE']
        }
      }
    }
  };
}
