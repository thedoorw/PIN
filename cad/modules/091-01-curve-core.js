// Split part of 091-curve-geometry-v05.js (health close-out, statement order preserved).
import {
  arcData,
  geometryTolerance
} from '../platform/core/core.js';

export const EPS = Math.max(Number(geometryTolerance) || 1e-7, 1e-8),
  TAU = Math.PI * 2;
export const P = p => p ? {
  x: Number(p.x) || 0,
  y: Number(p.y) || 0
} : null;
export const add = (a, b) => ({
    x: a.x + b.x,
    y: a.y + b.y
  }),
  sub = (a, b) => ({
    x: a.x - b.x,
    y: a.y - b.y
  }),
  mul = (a, s) => ({
    x: a.x * s,
    y: a.y * s
  });
export const dot = (a, b) => a.x * b.x + a.y * b.y,
  cross = (a, b) => a.x * b.y - a.y * b.x,
  len = a => Math.hypot(a.x, a.y),
  unit = a => {
    const l = len(a);
    return l > EPS ? mul(a, 1 / l) : null
  };
export const lerp = (a, b, t) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t
});
export const norm = a => {
  a %= TAU;
  if (a < 0) a += TAU;
  return a
};
export const rot = (p, c, a) => {
  const x = p.x - c.x,
    y = p.y - c.y,
    co = Math.cos(a),
    si = Math.sin(a);
  return {
    x: c.x + x * co - y * si,
    y: c.y + x * si + y * co
  }
};
export const dist2 = (a, b) => {
  const x = a.x - b.x,
    y = a.y - b.y;
  return x * x + y * y
};
export function lineIntersection(a, b, c, d, extendA = true, extendB = true) {
  const r = sub(b, a),
    s = sub(d, c),
    den = cross(r, s);
  if (Math.abs(den) < EPS) return null;
  const q = sub(c, a),
    t = cross(q, s) / den,
    u = cross(q, r) / den;
  if (!extendA && (t < -EPS || t > 1 + EPS)) return null;
  if (!extendB && (u < -EPS || u > 1 + EPS)) return null;
  return {
    x: a.x + r.x * t,
    y: a.y + r.y * t,
    t,
    u
  }
}
export function circumcircle(a, b, c) {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < EPS) return null;
  const aa = a.x * a.x + a.y * a.y,
    bb = b.x * b.x + b.y * b.y,
    cc = c.x * c.x + c.y * c.y;
  const x = (aa * (b.y - c.y) + bb * (c.y - a.y) + cc * (a.y - b.y)) / d,
    y = (aa * (c.x - b.x) + bb * (a.x - c.x) + cc * (b.x - a.x)) / d,
    r = Math.hypot(a.x - x, a.y - y);
  return r > EPS ? {
    c: {
      x,
      y
    },
    r
  } : null
}

function angleOnSweep(a, a0, a1, ccw) {
  a = norm(a);
  a0 = norm(a0);
  a1 = norm(a1);
  if (ccw) {
    let s = norm(a1 - a0),
      d = norm(a - a0);
    return d <= s + 1e-9
  }
  let s = norm(a0 - a1),
    d = norm(a0 - a);
  return d <= s + 1e-9
}
export function arcSweepData(o) {
  let ad = null;
  try {
    ad = arcData?.(o)
  } catch (_) {
    /* 合理忽略：幾何探測，失敗走 fallback */
  }
  if (ad?.c && Number.isFinite(ad.r)) {
    let a0 = Number(ad.aa),
      a1 = Number(ad.ba),
      ccw = !!ad.ccw,
      sweep = ccw ? norm(a1 - a0) : norm(a0 - a1);
    if (sweep < EPS) sweep = TAU;
    return {
      c: P(ad.c),
      r: Number(ad.r),
      a0,
      a1,
      ccw,
      sweep
    }
  }
  if (o?.c && Number.isFinite(o.r) && Number.isFinite(o.start) && Number.isFinite(o.end)) {
    const ccw = o.ccw !== false,
      a0 = o.start,
      a1 = o.end,
      sweep = ccw ? norm(a1 - a0) : norm(a0 - a1);
    return {
      c: P(o.c),
      r: Number(o.r),
      a0,
      a1,
      ccw,
      sweep
    }
  }
  return null
}
export function arcFromCenterAngles(c, r, a0, a1, ccw = true) {
  r = Math.abs(Number(r) || 0);
  if (!(r > EPS)) return null;
  let sweep = ccw ? norm(a1 - a0) : norm(a0 - a1);
  if (sweep < EPS) sweep = TAU;
  const am = ccw ? a0 + sweep / 2 : a0 - sweep / 2;
  return {
    type: 'arc',
    a: {
      x: c.x + r * Math.cos(a0),
      y: c.y + r * Math.sin(a0)
    },
    m: {
      x: c.x + r * Math.cos(am),
      y: c.y + r * Math.sin(am)
    },
    b: {
      x: c.x + r * Math.cos(a1),
      y: c.y + r * Math.sin(a1)
    }
  }
}
export function arcFrom3Points(a, m, b) {
  const q = circumcircle(a, m, b);
  if (!q) return null;
  const a0 = Math.atan2(a.y - q.c.y, a.x - q.c.x),
    am = Math.atan2(m.y - q.c.y, m.x - q.c.x),
    a1 = Math.atan2(b.y - q.c.y, b.x - q.c.x);
  const ccw = angleOnSweep(am, a0, a1, true);
  return arcFromCenterAngles(q.c, q.r, a0, a1, ccw)
}
export function arcFromStartCenterEnd(a, c, b) {
  const r = Math.hypot(a.x - c.x, a.y - c.y);
  if (!(r > EPS)) return null;
  const a0 = Math.atan2(a.y - c.y, a.x - c.x),
    a1 = Math.atan2(b.y - c.y, b.x - c.x);
  return arcFromCenterAngles(c, r, a0, a1, true)
}
export function arcFromStartCenterAngle(a, c, deg) {
  const r = Math.hypot(a.x - c.x, a.y - c.y),
    a0 = Math.atan2(a.y - c.y, a.x - c.x),
    d = Number(deg) * Math.PI / 180;
  if (!(r > EPS) || Math.abs(d) < EPS) return null;
  return arcFromCenterAngles(c, r, a0 + d * 0, a0 + d, d >= 0)
}
export function arcFromStartCenterLength(a, c, chord) {
  const raw = Number(chord),
    r = Math.hypot(a.x - c.x, a.y - c.y),
    L = Math.abs(raw || 0);
  if (!(r > EPS) || !(L > EPS) || L > 2 * r + EPS) return null;
  const minor = 2 * Math.asin(Math.min(1, L / (2 * r))),
    sweep = raw < 0 ? TAU - minor : minor,
    a0 = Math.atan2(a.y - c.y, a.x - c.x);
  return arcFromCenterAngles(c, r, a0, a0 + sweep, true)
}
export function arcFromStartEndRadius(a, b, r, side = null) {
  const raw = Number(r),
    R = Math.abs(raw || 0),
    chord = Math.hypot(b.x - a.x, b.y - a.y);
  if (!(R > EPS) || chord > 2 * R + EPS || chord < EPS) return null;
  const m = lerp(a, b, .5),
    u = unit(sub(b, a)),
    h = Math.sqrt(Math.max(0, R * R - chord * chord / 4)),
    n = {
      x: -u.y,
      y: u.x
    },
    sg = side === null ? (raw < 0 ? -1 : 1) : (side >= 0 ? 1 : -1),
    c = add(m, mul(n, h * sg)),
    a0 = Math.atan2(a.y - c.y, a.x - c.x),
    a1 = Math.atan2(b.y - c.y, b.x - c.x);
  if (side === null) return arcFromCenterAngles(c, R, a0, a1, true);
  const ccw = cross(sub(a, c), sub(b, c)) >= 0;
  return arcFromCenterAngles(c, R, a0, a1, ccw)
}
export function arcFromStartEndAngle(a, b, deg) {
  const th = Number(deg) * Math.PI / 180,
    mag = Math.abs(th),
    ch = Math.hypot(b.x - a.x, b.y - a.y);
  if (!(ch > EPS) || !(mag > EPS) || mag >= TAU - EPS || Math.abs(Math.sin(mag / 2)) < EPS) return null;
  const r = ch / (2 * Math.sin(mag / 2)),
    m = lerp(a, b, .5),
    u = unit(sub(b, a)),
    n = {
      x: -u.y,
      y: u.x
    },
    h = ch / (2 * Math.tan(mag / 2)),
    c = add(m, mul(n, h * (th >= 0 ? 1 : -1))),
    a0 = Math.atan2(a.y - c.y, a.x - c.x),
    a1 = Math.atan2(b.y - c.y, b.x - c.x);
  return arcFromCenterAngles(c, r, a0, a1, th >= 0)
}
export function arcFromStartEndDirection(a, b, dirDeg) {
  const v = {
      x: Math.cos(Number(dirDeg) * Math.PI / 180),
      y: Math.sin(Number(dirDeg) * Math.PI / 180)
    },
    ch = sub(b, a),
    n = {
      x: -v.y,
      y: v.x
    };
  const den = 2 * dot(ch, n);
  if (Math.abs(den) < EPS) return null;
  const k = dot(ch, ch) / den,
    c = add(a, mul(n, k)),
    a0 = Math.atan2(a.y - c.y, a.x - c.x),
    a1 = Math.atan2(b.y - c.y, b.x - c.x);
  return arcFromCenterAngles(c, Math.abs(k), a0, a1, cross(sub(a, c), sub(b, c)) >= 0)
}
export function ellipsePoint(o, t) {
  const a = Number(o.rx) || 0,
    b = Number(o.ry) || 0,
    r = Number(o.rotation) || 0,
    c = o.c || {
      x: 0,
      y: 0
    },
    co = Math.cos(t),
    si = Math.sin(t),
    cr = Math.cos(r),
    sr = Math.sin(r);
  return {
    x: c.x + a * co * cr - b * si * sr,
    y: c.y + a * co * sr + b * si * cr
  }
}
export function ellipseTangent(o, t) {
  const a = Number(o.rx) || 0,
    b = Number(o.ry) || 0,
    r = Number(o.rotation) || 0,
    cr = Math.cos(r),
    sr = Math.sin(r),
    x = -a * Math.sin(t),
    y = b * Math.cos(t),
    q = {
      x: x * cr - y * sr,
      y: x * sr + y * cr
    };
  return unit(q) || {
    x: 1,
    y: 0
  }
}
export function ellipseParam(o, p) {
  const r = -(Number(o.rotation) || 0),
    q = rot(p, o.c || {
      x: 0,
      y: 0
    }, r),
    x = (q.x - o.c.x) / (Math.abs(o.rx) > EPS ? o.rx : 1),
    y = (q.y - o.c.y) / (Math.abs(o.ry) > EPS ? o.ry : 1);
  return Math.atan2(y, x)
}
export function ellipseInterval(o) {
  if (o.type !== 'ellipsearc') return {
    start: 0,
    end: TAU,
    ccw: true,
    sweep: TAU
  };
  const a0 = Number.isFinite(o.start) ? Number(o.start) : 0,
    a1 = Number.isFinite(o.end) ? Number(o.end) : 0,
    ccw = o.ccw !== false,
    sweep = ccw ? norm(a1 - a0) : norm(a0 - a1);
  return {
    start: a0,
    end: a1,
    ccw,
    sweep: sweep < EPS ? TAU : sweep
  }
}
export function ellipseAt(o, u) {
  const q = ellipseInterval(o),
    t = q.ccw ? q.start + q.sweep * u : q.start - q.sweep * u;
  return ellipsePoint(o, t)
}
export function bsplineKnots(n, p) {
  const m = n + p + 1,
    k = [];
  for (let i = 0; i <= m; i++) k.push(i <= p ? 0 : i >= m - p ? 1 : (i - p) / (m - 2 * p));
  return k
}

function deBoor(ctrl, degree, t, knots) {
  const n = ctrl.length - 1,
    p = Math.max(1, Math.min(degree, n));
  if (n < 1) return P(ctrl[0] || {
    x: 0,
    y: 0
  });
  t = Math.max(0, Math.min(1, t));
  const U = knots?.length === n + p + 2 ? knots : bsplineKnots(n, p);
  let k = p;
  if (t >= 1) k = n;
  else
    for (let i = p; i <= n; i++)
      if (t >= U[i] && t < U[i + 1]) {
        k = i;
        break
      } const d = [];
  for (let j = 0; j <= p; j++) d[j] = P(ctrl[k - p + j]);
  for (let r = 1; r <= p; r++)
    for (let j = p; j >= r; j--) {
      const i = k - p + j,
        den = U[i + p - r + 1] - U[i],
        a = Math.abs(den) < EPS ? 0 : (t - U[i]) / den;
      d[j] = lerp(d[j - 1], d[j], a)
    }
  return d[p]
}

function catmull(fit, t, closed = false) {
  const a = fit || [];
  if (a.length < 2) return P(a[0] || {
    x: 0,
    y: 0
  });
  const segs = closed ? a.length : a.length - 1,
    x = Math.max(0, Math.min(1, t)) * segs,
    i = Math.min(segs - 1, Math.floor(x)),
    u = x - i,
    idx = j => closed ? (j + a.length) % a.length : Math.max(0, Math.min(a.length - 1, j));
  const p0 = a[idx(i - 1)],
    p1 = a[idx(i)],
    p2 = a[idx(i + 1)],
    p3 = a[idx(i + 2)],
    u2 = u * u,
    u3 = u2 * u;
  return {
    x: .5 * ((2 * p1.x) + (-p0.x + p2.x) * u + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3),
    y: .5 * ((2 * p1.y) + (-p0.y + p2.y) * u + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3)
  }
}
export function splinePoint(o, t) {
  const method = String(o.splineMethod || o.method || 'FIT').toUpperCase();
  if (method === 'CV') {
    const c = o.controlPoints || o.cv || o.pts || [];
    return deBoor(c, Number(o.degree) || Math.min(3, c.length - 1), t, o.knots)
  }
  const f = o.fitPoints || o.pts || [];
  return catmull(f, t, !!o.closed)
}
export function splineTangent(o, t) {
  const h = 1e-5,
    a = splinePoint(o, Math.max(0, t - h)),
    b = splinePoint(o, Math.min(1, t + h));
  return unit(sub(b, a)) || {
    x: 1,
    y: 0
  }
}
export function sample(o, count) {
  count = Math.max(8, Math.min(1024, Number(count) || 128));
  if (!o) return [];
  if (o.type === 'line') return [P(o.a), P(o.b)];
  if (o.type === 'circle') {
    const n = Math.max(48, count),
      out = [];
    for (let i = 0; i <= n; i++) {
      const t = TAU * i / n;
      out.push({
        x: o.c.x + o.r * Math.cos(t),
        y: o.c.y + o.r * Math.sin(t)
      })
    }
    return out
  }
  if (o.type === 'arc') {
    const q = arcSweepData(o);
    if (!q) return [P(o.a), P(o.m), P(o.b)];
    const n = Math.max(12, Math.ceil(count * q.sweep / TAU)),
      out = [];
    for (let i = 0; i <= n; i++) {
      const a = q.ccw ? q.a0 + q.sweep * i / n : q.a0 - q.sweep * i / n;
      out.push({
        x: q.c.x + q.r * Math.cos(a),
        y: q.c.y + q.r * Math.sin(a)
      })
    }
    return out
  }
  if (o.type === 'ellipse' || o.type === 'ellipsearc') {
    const q = ellipseInterval(o),
      n = Math.max(32, Math.ceil(count * q.sweep / TAU)),
      out = [];
    for (let i = 0; i <= n; i++) out.push(ellipseAt(o, i / n));
    return out
  }
  if (o.type === 'spline') {
    const n = Math.max(64, count),
      out = [];
    for (let i = 0; i <= n; i++) out.push(splinePoint(o, i / n));
    return out
  }
  if ((o.type === 'pline' || o.type === 'polygon') && Array.isArray(o.plineSegments) && o.plineSegments.length) {
    const out = [];
    for (const seg of o.plineSegments) {
      const q = seg.kind === 'ARC' ? sample({
        type: 'arc',
        a: seg.a,
        m: seg.m,
        b: seg.b
      }, 32) : [P(seg.a), P(seg.b)];
      if (out.length) q.shift();
      out.push(...q)
    }
    if (o.closed && out.length && dist2(out[0], out[out.length - 1]) > EPS * EPS) out.push(P(out[0]));
    return out
  }
  if (Array.isArray(o.pts)) return o.pts.map(P);
  return []
}
export function cumulative(o, count = 256) {
  const pts = sample(o, count),
    cum = [0];
  for (let i = 1; i < pts.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return {
    pts,
    cum,
    total: cum[cum.length - 1] || 0
  }
}
export function curveLength(o) {
  if (o?.type === 'line') return Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y);
  if (o?.type === 'circle') return TAU * Math.abs(o.r);
  if (o?.type === 'arc') {
    const q = arcSweepData(o);
    return q ? q.r * q.sweep : 0
  }
  return cumulative(o, 512).total
}
export function pointAt(o, t) {
  t = Math.max(0, Math.min(1, Number(t) || 0));
  if (o?.type === 'line') return lerp(o.a, o.b, t);
  if (o?.type === 'circle') {
    const a = TAU * t;
    return {
      x: o.c.x + o.r * Math.cos(a),
      y: o.c.y + o.r * Math.sin(a)
    }
  }
  if (o?.type === 'arc') {
    const q = arcSweepData(o);
    if (q) {
      const a = q.ccw ? q.a0 + q.sweep * t : q.a0 - q.sweep * t;
      return {
        x: q.c.x + q.r * Math.cos(a),
        y: q.c.y + q.r * Math.sin(a)
      }
    }
  }
  if (o?.type === 'ellipse' || o?.type === 'ellipsearc') return ellipseAt(o, t);
  if (o?.type === 'spline') return splinePoint(o, t);
  const q = cumulative(o, 256);
  if (!q.total) return q.pts[0] || null;
  return pointAtLengthData(q, q.total * t)
}

function pointAtLengthData(q, d) {
  d = Math.max(0, Math.min(q.total, d));
  let lo = 0,
    hi = q.cum.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (q.cum[m] < d) lo = m + 1;
    else hi = m
  }
  const i = Math.max(1, lo),
    a = q.pts[i - 1],
    b = q.pts[i],
    den = q.cum[i] - q.cum[i - 1],
    t = den > EPS ? (d - q.cum[i - 1]) / den : 0;
  return lerp(a, b, t)
}
export function pointAtLength(o, d) {
  return pointAtLengthData(cumulative(o, 512), d)
}
export function tangentAt(o, t) {
  t = Math.max(0, Math.min(1, Number(t) || 0));
  if (o?.type === 'line') return unit(sub(o.b, o.a)) || {
    x: 1,
    y: 0
  };
  if (o?.type === 'circle') {
    const a = TAU * t;
    return {
      x: -Math.sin(a),
      y: Math.cos(a)
    }
  }
  if (o?.type === 'arc') {
    const q = arcSweepData(o);
    if (q) {
      const a = q.ccw ? q.a0 + q.sweep * t : q.a0 - q.sweep * t,
        s = q.ccw ? 1 : -1;
      return {
        x: -Math.sin(a) * s,
        y: Math.cos(a) * s
      }
    }
  }
  if (o?.type === 'ellipse' || o?.type === 'ellipsearc') {
    const q = ellipseInterval(o),
      a = q.ccw ? q.start + q.sweep * t : q.start - q.sweep * t,
      v = ellipseTangent(o, a);
    return q.ccw ? v : mul(v, -1)
  }
  if (o?.type === 'spline') return splineTangent(o, t);
  const h = 1e-4,
    a = pointAt(o, Math.max(0, t - h)),
    b = pointAt(o, Math.min(1, t + h));
  return unit(sub(b, a)) || {
    x: 1,
    y: 0
  }
}
export function closestPoint(o, p) {
  if (!o) return null;
  if (o.type === 'line') {
    const v = sub(o.b, o.a),
      l2 = dot(v, v),
      t = l2 > EPS ? Math.max(0, Math.min(1, dot(sub(p, o.a), v) / l2)) : 0,
      q = lerp(o.a, o.b, t);
    return {
      q,
      t,
      d: Math.sqrt(dist2(q, p)),
      method: 'ANALYTIC_LINE'
    }
  }
  if (o.type === 'xline') {
    const v = sub(o.b, o.a),
      l2 = dot(v, v);
    if (!(l2 > EPS)) return null;
    const t = dot(sub(p, o.a), v) / l2,
      q = lerp(o.a, o.b, t);
    return {
      q,
      t,
      d: Math.sqrt(dist2(q, p)),
      method: 'ANALYTIC_XLINE'
    }
  }
  if (o.type === 'circle') {
    const v = unit(sub(p, o.c)) || {
        x: 1,
        y: 0
      },
      q = add(o.c, mul(v, o.r)),
      a = norm(Math.atan2(q.y - o.c.y, q.x - o.c.x));
    return {
      q,
      t: a / TAU,
      d: Math.sqrt(dist2(q, p)),
      method: 'ANALYTIC_CIRCLE'
    }
  }
  if (o.type === 'arc') {
    const a = arcSweepData(o);
    if (!a) return null;
    const ang = norm(Math.atan2(p.y - a.c.y, p.x - a.c.x)),
      dAng = a.ccw ? norm(ang - a.a0) : norm(a.a0 - ang);
    let t = dAng / a.sweep;
    if (t > 1 + EPS * 20) {
      const q0 = pointAt(o, 0),
        q1 = pointAt(o, 1);
      t = dist2(p, q0) <= dist2(p, q1) ? 0 : 1
    } else t = Math.max(0, Math.min(1, t));
    const q = pointAt(o, t);
    return q ? {
      q,
      t,
      d: Math.sqrt(dist2(q, p)),
      method: 'ANALYTIC_ARC'
    } : null
  }
  if (o.type === 'pline' && teIsLinearPline(o)) {
    const segs = tePlineSegments(o),
      total = segs[0]?.total || 0;
    if (!(total > EPS)) return null;
    let best = null;
    for (const sg of segs) {
      const v = sub(sg.b, sg.a),
        l2 = dot(v, v),
        u = l2 > EPS ? Math.max(0, Math.min(1, dot(sub(p, sg.a), v) / l2)) : 0,
        q = lerp(sg.a, sg.b, u),
        d2 = dist2(q, p),
        at = sg.start + sg.len * u;
      if (!best || d2 < best.d2) best = {
        q,
        t: at / total,
        d2,
        segment: sg.index
      }
    }
    return best ? {
      q: best.q,
      t: best.t,
      d: Math.sqrt(best.d2),
      segment: best.segment,
      method: 'ANALYTIC_LINEAR_PLINE'
    } : null
  }
  if (o.type === 'ellipse' || o.type === 'ellipsearc') {
    let t0 = o.type === 'ellipse' ? norm(ellipseParam(o, p)) / TAU : 0,
      best = null;
    for (let pass = 0; pass < 3; pass++) {
      const step = pass === 0 ? 1 / 64 : pass === 1 ? 1 / 512 : 1 / 4096,
        range = pass === 0 ? 1 : 8 * step,
        from = pass === 0 ? 0 : Math.max(0, t0 - range),
        to = pass === 0 ? 1 : Math.min(1, t0 + range);
      for (let t = from; t <= to + step / 2; t += step) {
        const q = pointAt(o, t),
          d = dist2(q, p);
        if (!best || d < best.d2) {
          best = {
            q,
            t,
            d2: d
          };
          t0 = t
        }
      }
    }
    return best ? {
      q: best.q,
      t: best.t,
      d: Math.sqrt(best.d2),
      method: 'BOUNDED_ELLIPSE_PROJECTION',
      approximate: true
    } : null
  }
  const pts = sample(o, 256);
  let best = null,
    total = 0,
    cum = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i],
      v = sub(b, a),
      l2 = dot(v, v),
      u = l2 > EPS ? Math.max(0, Math.min(1, dot(sub(p, a), v) / l2)) : 0,
      q = lerp(a, b, u),
      d = dist2(q, p),
      seg = Math.sqrt(l2);
    if (!best || d < best.d2) best = {
      q,
      d2: d,
      lengthAt: cum + seg * u
    };
    cum += seg
  }
  total = cum;
  return best ? {
    q: best.q,
    t: total > EPS ? best.lengthAt / total : 0,
    d: Math.sqrt(best.d2),
    method: 'SAMPLED_FALLBACK',
    approximate: true
  } : null
}
export function bbox(o) {
  const pts = sample(o, 256);
  if (!pts.length) return null;
  const xs = pts.map(p => p.x),
    ys = pts.map(p => p.y);
  return {
    minx: Math.min(...xs),
    miny: Math.min(...ys),
    maxx: Math.max(...xs),
    maxy: Math.max(...ys)
  }
}

function segmentIntersections(a, b, c, d) {
  const q = lineIntersection(a, b, c, d, false, false);
  return q ? [{
    x: q.x,
    y: q.y
  }] : []
}
export function teCurveType(o) {
  return String(o?.type || '').toLowerCase()
}
export function teIsLinearPline(o) {
  return teCurveType(o) === 'pline' && !o?.hasArcSegments && Array.isArray(o?.pts) && o.pts.length >= 2
}
/** @returns {any[]} */
export function tePlineSegments(o) {
  if (!teIsLinearPline(o)) return [];
  const pts = o.pts.map(P),
    /** @type {any[]} */
    out = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const L = len(sub(pts[i], pts[i - 1]));
    if (L > EPS) {
      out.push({
        a: pts[i - 1],
        b: pts[i],
        index: i - 1,
        start: total,
        len: L
      });
      total += L
    }
  }
  if (o.closed && pts.length > 2 && dist2(pts[0], pts[pts.length - 1]) > EPS * EPS) {
    const L = len(sub(pts[0], pts[pts.length - 1]));
    if (L > EPS) {
      out.push({
        a: pts[pts.length - 1],
        b: pts[0],
        index: pts.length - 1,
        start: total,
        len: L
      });
      total += L
    }
  }
  for (const q of out) q.total = total;
  return out
}
export function teParamCandidates(o, p) {
  const t = teCurveType(o);
  if (t === 'line') {
    const v = sub(o.b, o.a),
      d = dot(v, v);
    return [d > EPS ? dot(sub(p, o.a), v) / d : 0]
  }
  if (t === 'circle') {
    return [norm(Math.atan2(p.y - o.c.y, p.x - o.c.x)) / TAU]
  }
  if (t === 'arc') {
    const q = arcSweepData(o);
    if (!q) return [];
    const a = norm(Math.atan2(p.y - q.c.y, p.x - q.c.x)),
      base = norm(q.a0);
    let d = q.ccw ? norm(a - base) : norm(base - a),
      u = d / q.sweep,
      period = TAU / q.sweep;
    return [u - period, u, u + period]
  }
  if (t === 'ellipse') {
    return [norm(ellipseParam(o, p)) / TAU]
  }
  if (t === 'ellipsearc') {
    const q = ellipseInterval(o),
      a = norm(ellipseParam(o, p)),
      base = norm(q.start);
    let d = q.ccw ? norm(a - base) : norm(base - a),
      u = d / q.sweep,
      period = TAU / q.sweep;
    return [u - period, u, u + period]
  }
  return []
}
export function teParam(o, p, preferFinite = true) {
  const c = teParamCandidates(o, p);
  if (!c.length) {
    const q = closestPoint(o, p);
    return q ? Number(q.t) : NaN
  }
  if (!preferFinite) return c.slice().sort((a, b) => Math.min(Math.abs(a), Math.abs(a - 1)) - Math.min(Math.abs(b), Math.abs(b - 1)))[0];
  const f = c.filter(t => t >= -EPS * 20 && t <= 1 + EPS * 20);
  return f.length ? f.sort((a, b) => Math.abs(a - .5) - Math.abs(b - .5))[0] : c.slice().sort((a, b) => Math.min(Math.abs(a), Math.abs(a - 1)) - Math.min(Math.abs(b), Math.abs(b - 1)))[0]
}

function teOnDomain(o, t, extend = false) {
  const k = teCurveType(o);
  if (extend) return true;
  if (k === 'line' || k === 'arc' || k === 'ellipsearc') return t >= -EPS * 20 && t <= 1 + EPS * 20;
  if (k === 'circle' || k === 'ellipse') return true;
  return t >= -EPS * 20 && t <= 1 + EPS * 20
}
export function tePointExtended(o, t) {
  const k = teCurveType(o);
  if (k === 'line') return add(o.a, mul(sub(o.b, o.a), t));
  if (k === 'circle') {
    const a = TAU * t;
    return {
      x: o.c.x + o.r * Math.cos(a),
      y: o.c.y + o.r * Math.sin(a)
    }
  }
  if (k === 'arc') {
    const q = arcSweepData(o);
    if (!q) return null;
    const a = q.ccw ? q.a0 + q.sweep * t : q.a0 - q.sweep * t;
    return {
      x: q.c.x + q.r * Math.cos(a),
      y: q.c.y + q.r * Math.sin(a)
    }
  }
  if (k === 'ellipse') {
    return ellipsePoint(o, TAU * t)
  }
  if (k === 'ellipsearc') {
    const q = ellipseInterval(o),
      a = q.ccw ? q.start + q.sweep * t : q.start - q.sweep * t;
    return ellipsePoint(o, a)
  }
  return pointAt(o, t)
}
export function teTangentExtended(o, t) {
  const k = teCurveType(o);
  if (k === 'line') return unit(sub(o.b, o.a)) || {
    x: 1,
    y: 0
  };
  if (k === 'circle') {
    const a = TAU * t;
    return {
      x: -Math.sin(a),
      y: Math.cos(a)
    }
  }
  if (k === 'arc') {
    const q = arcSweepData(o);
    if (!q) return {
      x: 1,
      y: 0
    };
    const a = q.ccw ? q.a0 + q.sweep * t : q.a0 - q.sweep * t,
      v = {
        x: -Math.sin(a),
        y: Math.cos(a)
      };
    return q.ccw ? v : mul(v, -1)
  }
  if (k === 'ellipse') {
    return ellipseTangent(o, TAU * t)
  }
  if (k === 'ellipsearc') {
    const q = ellipseInterval(o),
      a = q.ccw ? q.start + q.sweep * t : q.start - q.sweep * t,
      v = ellipseTangent(o, a);
    return q.ccw ? v : mul(v, -1)
  }
  return tangentAt(o, Math.max(0, Math.min(1, t)))
}

function teImplicitEllipse(o, p) {
  const q = rot(p, o.c, -(Number(o.rotation) || 0)),
    rx = Math.abs(Number(o.rx) || 0),
    ry = Math.abs(Number(o.ry) || 0);
  if (rx <= EPS || ry <= EPS) return NaN;
  const x = (q.x - o.c.x) / rx,
    y = (q.y - o.c.y) / ry;
  return x * x + y * y - 1
}

function teLineEllipse(a, b, ell, finiteLine) {
  const p0 = rot(a, ell.c, -(Number(ell.rotation) || 0)),
    p1 = rot(b, ell.c, -(Number(ell.rotation) || 0)),
    rx = Math.abs(Number(ell.rx) || 0),
    ry = Math.abs(Number(ell.ry) || 0);
  if (rx <= EPS || ry <= EPS) return [];
  const x0 = (p0.x - ell.c.x) / rx,
    y0 = (p0.y - ell.c.y) / ry,
    dx = (p1.x - p0.x) / rx,
    dy = (p1.y - p0.y) / ry,
    A = dx * dx + dy * dy,
    B = 2 * (x0 * dx + y0 * dy),
    C = x0 * x0 + y0 * y0 - 1,
    D = B * B - 4 * A * C;
  if (!(A > EPS) || D < -EPS * 100) return [];
  const root = Math.sqrt(Math.max(0, D)),
    vals = [(-B - root) / (2 * A), (-B + root) / (2 * A)],
    out = [];
  for (const t of vals) {
    if (finiteLine && (t < -EPS * 20 || t > 1 + EPS * 20)) continue;
    if (out.some(q => Math.abs(q.t - t) <= EPS * 50)) continue;
    out.push({
      point: add(a, mul(sub(b, a), t)),
      t,
      tangent: Math.abs(D) <= EPS * 100
    })
  }
  return out
}

function teCircleCircle(a, b) {
  const c1 = a.c,
    r1 = Math.abs(a.r),
    c2 = b.c,
    r2 = Math.abs(b.r),
    v = sub(c2, c1),
    d = len(v);
  if (d <= EPS || d > r1 + r2 + EPS * 20 || d < Math.abs(r1 - r2) - EPS * 20) return [];
  const x = (r1 * r1 - r2 * r2 + d * d) / (2 * d),
    h2 = r1 * r1 - x * x;
  if (h2 < -EPS * 20) return [];
  const h = Math.sqrt(Math.max(0, h2)),
    u = mul(v, 1 / d),
    n = {
      x: -u.y,
      y: u.x
    },
    m = add(c1, mul(u, x)),
    p1 = add(m, mul(n, h)),
    p2 = add(m, mul(n, -h)),
    tan = h <= EPS * 20;
  return tan || dist2(p1, p2) <= EPS * EPS * 100 ? [{
    point: p1,
    tangent: true
  }] : [{
    point: p1,
    tangent: false
  }, {
    point: p2,
    tangent: false
  }]
}

function teUnderlyingCircle(o) {
  const k = teCurveType(o);
  if (k === 'circle') return {
    c: P(o.c),
    r: Number(o.r)
  };
  if (k === 'arc') {
    const q = arcSweepData(o);
    return q ? {
      c: q.c,
      r: q.r
    } : null
  }
  return null
}

function teUnderlyingEllipse(o) {
  const k = teCurveType(o);
  return (k === 'ellipse' || k === 'ellipsearc') ? o : null
}

function teDedupe(rows, tol) {
  const d2 = Math.max(tol, EPS * 20) ** 2;
  const out = [];
  for (const r of rows) {
    const prior = out.find(q => dist2(q.point, r.point) <= d2);
    if (!prior) out.push(r);
    else if (r.method === 'ANALYTIC' && prior.method !== 'ANALYTIC') Object.assign(prior, r)
  }
  return out
}

function teClassify(row, a, b) {
  const ta = teTangentExtended(a, row.tA),
    tb = teTangentExtended(b, row.tB),
    ua = unit(ta),
    ub = unit(tb),
    c = ua && ub ? Math.abs(cross(ua, ub)) : 1;
  row.classification = (row.tangent || c <= 1e-6) ? 'TANGENT' : 'CROSSING';
  delete row.tangent;
  return row
}

function teNumericFallback(a, b, opt) {
  const maxSamples = Math.max(32, Math.min(256, Number(opt.maxSamples) || 160)),
    f = p => {
      const cb = teUnderlyingCircle(b);
      if (cb) return dist2(p, cb.c) - cb.r * cb.r;
      const eb = teUnderlyingEllipse(b);
      if (eb) return teImplicitEllipse(eb, p);
      return NaN
    },
    rows = [];
  let prevT = 0,
    prevP = tePointExtended(a, 0),
    prevF = f(prevP);
  for (let i = 1; i <= maxSamples; i++) {
    const t = i / maxSamples,
      p = tePointExtended(a, t),
      fv = f(p);
    if (!Number.isFinite(prevF) || !Number.isFinite(fv)) {
      prevT = t;
      prevP = p;
      prevF = fv;
      continue
    }
    let root = null,
      tangent = false;
    if (Math.abs(fv) <= 1e-7) {
      root = t;
      tangent = true
    } else if (prevF === 0 || prevF * fv < 0) {
      let lo = prevT,
        hi = t,
        fl = prevF;
      for (let k = 0; k < 36; k++) {
        const m = (lo + hi) / 2,
          mp = tePointExtended(a, m),
          fm = f(mp);
        if (Math.abs(fm) < 1e-12) {
          lo = hi = m;
          break
        }
        if (fl * fm <= 0) hi = m;
        else {
          lo = m;
          fl = fm
        }
      }
      root = (lo + hi) / 2
    }
    if (root !== null) {
      const q = tePointExtended(a, root),
        cb = teUnderlyingCircle(b),
        eb = teUnderlyingEllipse(b),
        tB = teParam(b, q, true);
      if (teOnDomain(a, root, opt.extendA) && teOnDomain(b, tB, opt.extendB)) rows.push({
        point: q,
        tA: root,
        tB,
        onA: teOnDomain(a, root, false),
        onB: teOnDomain(b, tB, false),
        domainA: opt.extendA ? 'EXTENDED' : 'FINITE',
        domainB: opt.extendB ? 'EXTENDED' : 'FINITE',
        tangent,
        method: 'SAMPLED_FALLBACK',
        samplingCap: maxSamples
      })
    }
    prevT = t;
    prevP = p;
    prevF = fv
  }
  return rows
}
export function intersectionsDetailed(a, b, opt = {}) {
  const tol = Math.max(EPS * 20, Number(opt.tolerance) || EPS * 100),
    extendA = !!opt.extendA,
    extendB = !!opt.extendB,
    A = teCurveType(a),
    B = teCurveType(b),
    rows = [];
  if (!a || !b) return [];
  const push = (point, tA, tB, tangent = false, method = 'ANALYTIC', extra = {}) => {
    if (!point || !Number.isFinite(tA) || !Number.isFinite(tB)) return;
    if (!teOnDomain(a, tA, extendA) || !teOnDomain(b, tB, extendB)) return;
    rows.push({
      point: P(point),
      tA,
      tB,
      onA: teOnDomain(a, tA, false),
      onB: teOnDomain(b, tB, false),
      domainA: extendA ? 'EXTENDED' : 'FINITE',
      domainB: extendB ? 'EXTENDED' : 'FINITE',
      tangent,
      method,
      ...extra
    })
  };
  if (teIsLinearPline(a)) {
    const segs = tePlineSegments(a);
    for (const sg of segs) {
      for (const r of intersectionsDetailed({
          type: 'line',
          a: sg.a,
          b: sg.b
        }, b, {
          ...opt,
          extendA: false
        })) {
        const tA = sg.total > EPS ? (sg.start + r.tA * sg.len) / sg.total : 0;
        push(r.point, tA, r.tB, r.classification === 'TANGENT', r.method, {
          segmentA: sg.index,
          localTA: r.tA,
          samplingCap: r.samplingCap
        })
      }
    }
    return teDedupe(rows, tol).map(r => teClassify(r, a, b))
  }
  if (teIsLinearPline(b)) {
    const segs = tePlineSegments(b);
    for (const sg of segs) {
      for (const r of intersectionsDetailed(a, {
          type: 'line',
          a: sg.a,
          b: sg.b
        }, {
          ...opt,
          extendB: !!opt.extendB
        })) {
        const tB = sg.total > EPS ? (sg.start + r.tB * sg.len) / sg.total : 0;
        push(r.point, r.tA, tB, r.classification === 'TANGENT', r.method, {
          segmentB: sg.index,
          localTB: r.tB,
          samplingCap: r.samplingCap
        })
      }
    }
    return teDedupe(rows, tol).map(r => teClassify(r, a, b))
  }
  if (A === 'line' && B === 'line') {
    const q = lineIntersection(a.a, a.b, b.a, b.b, extendA, extendB);
    if (q) push(q, q.t, q.u, false, 'ANALYTIC')
  } else if (A === 'line' && teUnderlyingCircle(b)) {
    const c = teUnderlyingCircle(b),
      v = sub(a.b, a.a),
      f = sub(a.a, c.c),
      AA = dot(v, v),
      BB = 2 * dot(f, v),
      CC = dot(f, f) - c.r * c.r,
      D = BB * BB - 4 * AA * CC;
    if (AA > EPS && D >= -tol) {
      const root = Math.sqrt(Math.max(0, D));
      for (const t of [(-BB - root) / (2 * AA), (-BB + root) / (2 * AA)]) {
        const q = add(a.a, mul(v, t)),
          tb = teParam(b, q, true);
        push(q, t, tb, Math.abs(D) <= tol, 'ANALYTIC')
      }
    }
  } else if (B === 'line' && teUnderlyingCircle(a)) {
    for (const r of intersectionsDetailed(b, a, {
        ...opt,
        extendA: extendB,
        extendB: extendA
      })) {
      push(r.point, r.tB, r.tA, r.classification === 'TANGENT', r.method, {
        samplingCap: r.samplingCap
      })
    }
  } else if (A === 'line' && teUnderlyingEllipse(b)) {
    for (const r of teLineEllipse(a.a, a.b, b, !extendA)) {
      const tb = teParam(b, r.point, true);
      push(r.point, r.t, tb, r.tangent, 'ANALYTIC')
    }
  } else if (B === 'line' && teUnderlyingEllipse(a)) {
    for (const r of intersectionsDetailed(b, a, {
        ...opt,
        extendA: extendB,
        extendB: extendA
      })) {
      push(r.point, r.tB, r.tA, r.classification === 'TANGENT', r.method, {
        samplingCap: r.samplingCap
      })
    }
  } else if (teUnderlyingCircle(a) && teUnderlyingCircle(b)) {
    for (const r of teCircleCircle(teUnderlyingCircle(a), teUnderlyingCircle(b))) {
      push(r.point, teParam(a, r.point, true), teParam(b, r.point, true), r.tangent, 'ANALYTIC')
    }
  } else if ((teUnderlyingCircle(a) || teUnderlyingEllipse(a)) && (teUnderlyingCircle(b) || teUnderlyingEllipse(b))) {
    rows.push(...teNumericFallback(a, b, {
      ...opt,
      maxSamples: Math.min(192, Number(opt.maxSamples) || 160)
    }))
  }
  return teDedupe(rows, tol).map(r => teClassify(r, a, b))
}
export function intersections(a, b) {
  return intersectionsDetailed(a, b, {
    extendA: false,
    extendB: false
  }).map(r => P(r.point))
}
export function split(o, t) {
  t = Math.max(0, Math.min(1, t));
  if (t <= EPS || t >= 1 - EPS) return null;
  if (o.type === 'line') return [{
    ...o,
    b: pointAt(o, t)
  }, {
    ...o,
    a: pointAt(o, t)
  }];
  if (o.type === 'arc') {
    const q = arcSweepData(o),
      m = pointAt(o, t);
    if (!q) return null;
    const left = arcFromCenterAngles(q.c, q.r, q.a0, q.ccw ? q.a0 + q.sweep * t : q.a0 - q.sweep * t, q.ccw),
      right = arcFromCenterAngles(q.c, q.r, q.ccw ? q.a0 + q.sweep * t : q.a0 - q.sweep * t, q.a1, q.ccw);
    return [left, right]
  }
  if (o.type === 'ellipsearc') {
    const iv = ellipseInterval(o),
      mid = iv.ccw ? iv.start + iv.sweep * t : iv.start - iv.sweep * t;
    return [{
      ...o,
      end: mid
    }, {
      ...o,
      start: mid
    }]
  }
  if (o.type === 'spline') {
    const N = 96,
      a = [],
      b = [];
    for (let i = 0; i <= N; i++) {
      const u = t * i / N;
      a.push(pointAt(o, u));
      const v = t + (1 - t) * i / N;
      b.push(pointAt(o, v))
    }
    return [{
      ...o,
      splineMethod: 'FIT',
      fitPoints: a,
      pts: a,
      controlPoints: undefined,
      knots: undefined
    }, {
      ...o,
      splineMethod: 'FIT',
      fitPoints: b,
      pts: b,
      controlPoints: undefined,
      knots: undefined
    }]
  }
  return null
}
export function lineOffset(o, d) {
  const u = unit(sub(o.b, o.a));
  if (!u) return null;
  const n = {
    x: -u.y,
    y: u.x
  };
  return {
    type: o.type === 'xline' ? 'xline' : 'line',
    a: add(o.a, mul(n, d)),
    b: add(o.b, mul(n, d))
  }
}
export const OFFSET_SAMPLE_CAP = 160,
  OFFSET_MITER_FACTOR = 100000,
  OFFSET_PLINE_SEGMENT_CAP = 256;

function offsetLeftNormal(v) {
  const u = unit(v);
  return u ? {
    x: -u.y,
    y: u.x
  } : null
}

function offsetSegmentProjection(p, a, b) {
  const v = sub(b, a),
    l2 = dot(v, v);
  if (!(l2 > EPS)) return null;
  const t = dot(sub(p, a), v) / l2,
    q = add(a, mul(v, t)),
    tc = Math.max(0, Math.min(1, t)),
    qc = add(a, mul(v, tc));
  return {
    t,
    q,
    tc,
    qc,
    d2: dist2(p, qc)
  }
}

function offsetPlineData(o) {
  if (!teIsLinearPline(o)) return null;
  let pts = o.pts.map(P);
  const closed = !!o.closed;
  if (closed && pts.length > 2 && dist2(pts[0], pts[pts.length - 1]) <= EPS * EPS * 100) pts = pts.slice(0, -1);
  if (pts.length < (closed ? 3 : 2)) return null;
  const segs = [];
  for (let i = 0; i < (closed ? pts.length : pts.length - 1); i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length],
      v = sub(b, a),
      L = len(v),
      u = unit(v);
    if (!(L > EPS) || !u) return null;
    segs.push({
      a,
      b,
      u,
      L,
      index: i
    })
  }
  return {
    pts,
    segs,
    closed
  }
}

function offsetSignedArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i],
      q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y
  }
  return a / 2
}

function offsetSelfIntersections(pts, closed) {
  if (!pts || pts.length < 4) return 0;
  const n = closed ? pts.length : pts.length - 1,
    rows = [];
  for (let i = 0; i < n; i++) rows.push({
    a: pts[i],
    b: pts[(i + 1) % pts.length],
    i
  });
  let found = 0;
  for (let i = 0; i < rows.length; i++)
    for (let j = i + 1; j < rows.length; j++) {
      if (j === i + 1 || (closed && i === 0 && j === rows.length - 1)) continue;
      const q = lineIntersection(rows[i].a, rows[i].b, rows[j].a, rows[j].b, false, false);
      if (q && dist2(q, rows[i].a) > EPS * EPS * 100 && dist2(q, rows[i].b) > EPS * EPS * 100 && dist2(q, rows[j].a) > EPS * EPS * 100 && dist2(q, rows[j].b) > EPS * EPS * 100) found++
    }
  return found
}

function offsetPlineNearest(data, p) {
  let best = null;
  for (const sg of data.segs) {
    const pr = offsetSegmentProjection(p, sg.a, sg.b);
    if (!pr) continue;
    const signed = cross(sg.u, sub(p, sg.a));
    if (!best || pr.d2 < best.d2) best = {
      ...pr,
      signed,
      seg: sg,
      d2: pr.d2
    }
  }
  return best
}
export function offsetLinearPolyline(o, signedDistance, opt = {}) {
  const data = offsetPlineData(o);
  if (!data) return {
    ok: false,
    code: 'UNSUPPORTED_POLYLINE',
    error: 'Only linear 2D polylines are supported.'
  };
  if (data.segs.length > OFFSET_PLINE_SEGMENT_CAP) return {
    ok: false,
    code: 'PLINE_COMPLEXITY_LIMIT',
    error: `Polyline exceeds the bounded OFFSET segment limit (${OFFSET_PLINE_SEGMENT_CAP}).`
  };
  if (offsetSelfIntersections(data.pts, data.closed) > 0) return {
    ok: false,
    code: 'SOURCE_SELF_INTERSECTION',
    error: 'Self-intersecting source polylines are not offset in the current safe scope.'
  };
  const gapType = Math.max(0, Math.min(2, Number(opt.gapType) || 0));
  if (gapType !== 0) return {
    ok: false,
    code: 'OFFSETGAPTYPE_PARTIAL',
    error: `OFFSETGAPTYPE ${gapType} is not implemented in the current linear-polyline scope.`
  };
  if (!(Math.abs(signedDistance) > EPS)) return {
    ok: false,
    code: 'ZERO_OFFSET',
    error: 'Offset distance must be greater than zero.'
  };
  const shifted = data.segs.map(sg => {
      const n = offsetLeftNormal(sg.u),
        dv = mul(n, signedDistance);
      return {
        a: add(sg.a, dv),
        b: add(sg.b, dv),
        source: sg
      }
    }),
    join = (prev, next) => {
      const q = lineIntersection(prev.a, prev.b, next.a, next.b, true, true);
      if (!q) {
        if (dist2(prev.b, next.a) <= EPS * EPS * 400) return lerp(prev.b, next.a, .5);
        return null
      }
      const pt = {
          x: q.x,
          y: q.y
        },
        scale = Math.max(prev.source.L, next.source.L, Math.abs(signedDistance), 1);
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y) || Math.hypot(pt.x - prev.b.x, pt.y - prev.b.y) > scale * OFFSET_MITER_FACTOR) return null;
      return pt
    };
  let out = [];
  if (data.closed) {
    for (let i = 0; i < shifted.length; i++) {
      const prev = shifted[(i - 1 + shifted.length) % shifted.length],
        next = shifted[i],
        q = join(prev, next);
      if (!q) return {
        ok: false,
        code: 'DEGENERATE_JOIN',
        error: 'Polyline offset corner cannot be resolved safely.'
      };
      out.push(q)
    }
  } else {
    out = [P(shifted[0].a)];
    for (let i = 1; i < shifted.length; i++) {
      const q = join(shifted[i - 1], shifted[i]);
      if (!q) return {
        ok: false,
        code: 'DEGENERATE_JOIN',
        error: 'Polyline offset corner cannot be resolved safely.'
      };
      out.push(q)
    }
    out.push(P(shifted[shifted.length - 1].b))
  }
  for (let i = 0; i < (data.closed ? out.length : out.length - 1); i++)
    if (dist2(out[i], out[(i + 1) % out.length]) <= EPS * EPS * 100) return {
      ok: false,
      code: 'SEGMENT_COLLAPSE',
      error: 'Offset collapses a polyline segment.'
    };
  if (offsetSelfIntersections(out, data.closed) > 0) return {
    ok: false,
    code: 'SELF_INTERSECTION',
    error: 'Offset would create a self-intersecting polyline.'
  };
  if (data.closed) {
    const a0 = offsetSignedArea(data.pts),
      a1 = offsetSignedArea(out);
    if (Math.abs(a1) <= EPS * EPS * 100 || Math.sign(a0) !== Math.sign(a1)) return {
      ok: false,
      code: 'TOPOLOGY_INVERSION',
      error: 'Offset collapses or inverts the closed polyline.'
    };
    const inward = a0 * signedDistance > 0;
    if (inward && Math.abs(a1) >= Math.abs(a0) - EPS) return {
      ok: false,
      code: 'INWARD_TOPOLOGY',
      error: 'Inward offset did not produce a valid smaller loop.'
    };
    if (!inward && Math.abs(a1) <= Math.abs(a0) + EPS) return {
      ok: false,
      code: 'OUTWARD_TOPOLOGY',
      error: 'Outward offset did not produce a valid larger loop.'
    }
  }
  const geometry = {
    type: 'pline',
    pts: out.map(P),
    closed: data.closed,
    hasArcSegments: false,
    offsetMetadata: {
      method: 'ANALYTIC_LINEAR_SEGMENTS',
      gapType,
      signedDistance
    }
  };
  return {
    ok: true,
    geometry,
    method: 'ANALYTIC_LINEAR_SEGMENTS',
    signedDistance,
    gapType
  }
}
export function offsetEllipseFamily(o, signedDistance, opt = {}) {
  if (!(Math.abs(signedDistance) > EPS)) return {
    ok: false,
    code: 'ZERO_OFFSET',
    error: 'Offset distance must be greater than zero.'
  };
  const full = o.type === 'ellipse',
    n = Math.max(48, Math.min(OFFSET_SAMPLE_CAP, Number(opt.samples) || 128)),
    params = [];
  for (let i = 0; i <= (full ? n - 1 : n); i++) params.push(full ? i / n : i / n);
  if (Number.isFinite(opt.throughT)) {
    let t = Math.max(0, Math.min(1, opt.throughT));
    if (full && t >= 1 - EPS) t = 0;
    params.push(t);
    params.sort((a, b) => a - b)
  }
  const unique = params.filter((t, i, a) => !i || Math.abs(t - a[i - 1]) > 1e-8),
    pts = [];
  for (const t of unique) {
    const q = pointAt(o, t),
      tan = tangentAt(o, t),
      normal = offsetLeftNormal(tan);
    if (!q || !normal) return {
      ok: false,
      code: 'DEGENERATE_NORMAL',
      error: 'Curve normal is undefined.'
    };
    let z = add(q, mul(normal, signedDistance));
    if (Number.isFinite(opt.throughT) && Math.abs(t - opt.throughT) <= 1e-8 && opt.throughPoint) z = P(opt.throughPoint);
    pts.push(z)
  }
  if (pts.length < 4) return {
    ok: false,
    code: 'OFFSET_SAMPLING',
    error: 'Insufficient offset samples.'
  };
  if (offsetSelfIntersections(pts, full) > 0) return {
    ok: false,
    code: 'SELF_INTERSECTION',
    error: 'Ellipse-family offset would self-intersect.'
  };
  const geometry = {
    type: 'spline',
    splineMethod: 'FIT',
    fitPoints: pts.map(P),
    pts: pts.map(P),
    closed: full,
    degree: 3,
    approximateOffsetOf: o.type,
    offsetRepresentation: 'APPROXIMATED_OFFSET',
    offsetMetadata: {
      method: 'APPROXIMATED_OFFSET',
      sourceType: o.type,
      signedDistance,
      sampleCount: pts.length,
      sampleCap: OFFSET_SAMPLE_CAP
    }
  };
  return {
    ok: true,
    geometry,
    method: 'APPROXIMATED_OFFSET',
    approximate: true,
    signedDistance,
    sampleCount: pts.length,
    sampleCap: OFFSET_SAMPLE_CAP
  }
}
export function offsetCurve(o, opt = {}) {
  if (!o || !opt.sidePoint) return {
    ok: false,
    code: 'INVALID_INPUT',
    error: 'Offset source and side/through point are required.'
  };
  const p = P(opt.sidePoint),
    through = !!opt.through,
    d = Math.abs(Number(opt.distance) || 0),
    gapType = Math.max(0, Math.min(2, Number(opt.gapType) || 0)),
    type = teCurveType(o);
  if (!through && !(d > EPS)) return {
    ok: false,
    code: 'ZERO_OFFSET',
    error: 'Offset distance must be greater than zero.'
  };
  if (type === 'line' || type === 'xline') {
    const u = unit(sub(o.b, o.a));
    if (!u) return {
      ok: false,
      code: 'DEGENERATE_LINE',
      error: 'Line direction is undefined.'
    };
    const signed = cross(u, sub(p, o.a)),
      sd = through ? signed : (Math.sign(signed) || 0) * d;
    if (!(Math.abs(sd) > EPS)) return {
      ok: false,
      code: 'AMBIGUOUS_SIDE',
      error: 'Specify a point clearly on one side of the source.'
    };
    return {
      ok: true,
      geometry: lineOffset(o, sd),
      method: 'ANALYTIC',
      signedDistance: sd
    }
  }
  if (type === 'circle') {
    const rp = len(sub(p, o.c)),
      side = rp - o.r,
      nr = through ? rp : o.r + (Math.sign(side) || 0) * d;
    if (!(Math.abs(side) > EPS) && !through) return {
      ok: false,
      code: 'AMBIGUOUS_SIDE',
      error: 'Specify inside or outside the circle.'
    };
    if (!(nr > EPS)) return {
      ok: false,
      code: 'INVALID_RADIUS',
      error: 'Offset would produce a zero or negative circle radius.'
    };
    return {
      ok: true,
      geometry: {
        type: 'circle',
        c: P(o.c),
        r: nr
      },
      method: 'ANALYTIC',
      signedDistance: nr - o.r
    }
  }
  if (type === 'arc') {
    const q = arcSweepData(o);
    if (!q) return {
      ok: false,
      code: 'DEGENERATE_ARC',
      error: 'Arc geometry is invalid.'
    };
    const rp = len(sub(p, q.c)),
      side = rp - q.r,
      nr = through ? rp : q.r + (Math.sign(side) || 0) * d;
    if (!(Math.abs(side) > EPS) && !through) return {
      ok: false,
      code: 'AMBIGUOUS_SIDE',
      error: 'Specify inside or outside the arc.'
    };
    if (!(nr > EPS)) return {
      ok: false,
      code: 'INVALID_RADIUS',
      error: 'Offset would produce a zero or negative arc radius.'
    };
    const geom = arcFromCenterAngles(q.c, nr, q.a0, q.a1, q.ccw);
    return geom ? {
      ok: true,
      geometry: geom,
      method: 'ANALYTIC',
      signedDistance: nr - q.r
    } : {
      ok: false,
      code: 'ARC_BUILD',
      error: 'Offset arc could not be constructed.'
    }
  }
  if (type === 'pline') {
    const data = offsetPlineData(o);
    if (!data) return {
      ok: false,
      code: 'UNSUPPORTED_POLYLINE',
      error: 'Only linear 2D polylines are supported.'
    };
    const near = offsetPlineNearest(data, p);
    if (!near || Math.abs(near.signed) <= EPS) return {
      ok: false,
      code: 'AMBIGUOUS_SIDE',
      error: 'Specify a point clearly on one side of the polyline.'
    };
    if (through && (near.tc <= EPS || near.tc >= 1 - EPS) && Math.abs(near.t - near.tc) > EPS * 20) return {
      ok: false,
      code: 'THROUGH_CORNER_AMBIGUOUS',
      error: 'For Through on a polyline, specify a point near the interior of a segment.'
    };
    const sd = through ? near.signed : Math.sign(near.signed) * d,
      r = offsetLinearPolyline(o, sd, {
        gapType
      });
    if (r.ok) r.throughExact = through;
    return r
  }
  if (type === 'ellipse' || type === 'ellipsearc') {
    const near = closestPoint(o, p);
    if (!near) return {
      ok: false,
      code: 'CURVE_PROJECTION',
      error: 'Unable to resolve the ellipse normal.'
    };
    const tan = tangentAt(o, near.t),
      normal = offsetLeftNormal(tan),
      v = sub(p, near.q),
      signed = normal ? dot(v, normal) : 0,
      tangentResidual = Math.abs(dot(v, tan));
    if (!(Math.abs(signed) > EPS)) return {
      ok: false,
      code: 'AMBIGUOUS_SIDE',
      error: 'Specify a point clearly on one side of the curve.'
    };
    if (through && tangentResidual > Math.max(EPS * 100, Math.abs(signed) * 1e-3)) return {
      ok: false,
      code: 'THROUGH_NOT_NORMAL',
      error: 'Through point does not resolve to a stable curve normal.'
    };
    const sd = through ? signed : Math.sign(signed) * d;
    return offsetEllipseFamily(o, sd, {
      samples: opt.samples,
      throughT: through ? near.t : NaN,
      throughPoint: through ? p : null
    })
  }
  return {
    ok: false,
    code: 'UNSUPPORTED_TYPE',
    error: `OFFSET does not support ${String(o.type||'this object').toUpperCase()} in the current scope.`
  }
}
