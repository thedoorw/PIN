// Split part of 004-09-render-input.js (health close-out, statement order preserved).
import {
  geometryTolerance,
  historyPrepare,
  historyRollback,
  wrap
} from './004-01-state-history-grammar-data.js';
import {
  activeEditObjects,
  dist,
  log,
  scr
} from './004-02-grammar-shell-mode.js';
import {
  __ICAD_CMD_PASS,
  arcData
} from './004-03-dxf-command-kernel.js';
import {
  icadArrayMaterialize,
  icadArrayTransform
} from './004-04-array-image-svg.js';
import {
  currentViewport,
  icadTableGridLines
} from './004-07-file-recipe.js';
import {
  cleanPolylinePoints
} from './004-08-viewport-layout.js';
import {
  RI
} from './004-09-context.js';
import {
  hit,
  pointSegDist
} from './004-09a-render-snap-input.js';
import {
  C,
  G,
  R,
  S
} from './state.js';

C.cloneObj = cloneObj;
R.moveObj = moveObj;
C.rotatePoint = rotatePoint;
R.rotateObj = rotateObj;
C.scalePoint = scalePoint;
R.scaleObj = scaleObj;
C.objSegments = objSegments;
C.styledEntity = styledEntity;
C.lineInt = lineInt;
C.lineCircleIntersections = lineCircleIntersections;
C.circleCircleIntersections = circleCircleIntersections;
C.angleOnArc = angleOnArc;
R.boundaryHits = boundaryHits;
C.paramOnSegment = paramOnSegment;
R.trimAtPoint = trimAtPoint;
R.extendAtPoint = extendAtPoint;
R.filletAtPoint = filletAtPoint;
R.chamferAtPoint = chamferAtPoint;
C.bringFront = bringFront;
C.sendBack = sendBack;
C.bringForward = bringForward;
C.sendBackward = sendBackward;
C.toggleLockSelected = toggleLockSelected;
C.zoomExtents = zoomExtents;
C.zoomPrevious = zoomPrevious;
C.geometryKernelQa = geometryKernelQa;
R.offsetObj = offsetObj;
R.offsetAtPoint = offsetAtPoint;
R.drawGrips = drawGrips;
R.copyProps = copyProps;
// Perf (2026-12-31 bench): cloneObj runs ~80k times per 10k-object Recipe
// import; JSON round-trip costs ~0.5-1.3us even for a point. Hand clone
// with exact JSON semantics for plain data: undefined/function/symbol
// values dropped in objects and null in arrays, NaN/Infinity -> null,
// -0 -> 0, symbol/non-enumerable/inherited keys skipped, key order kept.
// Exotic values (class instances, Date/Map/Set/typed arrays, wrappers,
// toJSON) fall back to the JSON round-trip, and depth >200 does too (so
// circular input still throws TypeError from JSON). structuredClone was
// measured slower than JSON for these shapes and would change semantics
// (preserves NaN/undefined, throws on functions), so it is not used.
function clonePrim(v) {
  const t = typeof v;
  if (t === 'number') return Number.isFinite(v) ? (v === 0 ? 0 : v) : null;
  if (t === 'bigint') throw new TypeError('Do not know how to serialize a BigInt');
  return v === undefined || t === 'function' || t === 'symbol' ? null : v
}

/** @param {any} o @param {any} depth @returns {any} */
function cloneInner(o, depth) {
  if (depth > 200) return JSON.parse(JSON.stringify(o));
  if (Array.isArray(o)) {
    if (typeof (/** @type {any} */ (o)).toJSON === 'function') return JSON.parse(JSON.stringify(o));
    const a = new Array(o.length);
    for (let i = 0; i < o.length; i++) {
      const v = o[i];
      a[i] = v !== null && typeof v === 'object' ? cloneInner(v, depth + 1) : clonePrim(v)
    }
    return a
  }
  const proto = Object.getPrototypeOf(o);
  if ((proto !== Object.prototype && proto !== null) || typeof o.toJSON === 'function') return JSON.parse(JSON.stringify(o));
  const r = {};
  for (const k in o) {
    if (!Object.prototype.hasOwnProperty.call(o, k)) continue;
    const v = o[k],
      t = typeof v;
    if (v === undefined || t === 'function' || t === 'symbol') continue;
    const c = v !== null && t === 'object' ? cloneInner(v, depth + 1) : clonePrim(v);
    if (k === '__proto__') Object.defineProperty(r, k, {
      value: c,
      enumerable: true,
      writable: true,
      configurable: true
    });
    else r[k] = c
  }
  return r
}

export function cloneObj(o) {
  if (o !== null && typeof o === 'object') return cloneInner(o, 0);
  if (o === undefined || typeof o === 'function' || typeof o === 'symbol') return JSON.parse(JSON.stringify(o));
  return clonePrim(o)
}
RI.cloneObj = cloneObj;
export function v05MapCurveArrays(o, fn) {
  for (const k of ['controlPoints', 'fitPoints'])
    if (Array.isArray(o?.[k])) o[k] = o[k].map(fn)
}

function moveObj(o, dx, dy) {
  if (R.isObjectLocked(o)) return;
  if (window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)) {
    window.__iCAD_ANNOTATION_V01__.transform(o, 'MOVE', {
      dx,
      dy
    });
    return;
  }
  if (o?.type === 'array' && window.__iCAD_ARRAY_V01__) {
    icadArrayTransform(o, 'MOVE', dx, dy);
    return;
  }
  if (o?.type === 'dimension' && window.__iCAD_DIMENSION_V01__?.transformObject) {
    window.__iCAD_DIMENSION_V01__.transformObject(o, 'MOVE', {
      dx,
      dy
    });
    return;
  } ['a', 'b', 'c', 'm', 'p', 'v'].forEach(k => {
    if (o[k]) {
      o[k].x += dx;
      o[k].y += dy
    }
  });
  if (o.pts) o.pts.forEach(p => {
    p.x += dx;
    p.y += dy
  });
  v05MapCurveArrays(o, p => ({
    x: p.x + dx,
    y: p.y + dy
  }))
}

function rotatePoint(p, c, a) {
  let x = p.x - c.x,
    y = p.y - c.y,
    ca = Math.cos(a),
    sa = Math.sin(a);
  return {
    x: c.x + x * ca - y * sa,
    y: c.y + x * sa + y * ca
  }
}
export function rectToPline(o) {
  return {
    type: 'pline',
    pts: [o.a, {
      x: o.b.x,
      y: o.a.y
    }, o.b, {
      x: o.a.x,
      y: o.b.y
    }, o.a],
    color: o.color,
    lw: o.lw
  }
}

function rotateObj(o, c, a) {
  if (R.isObjectLocked(o)) return o;
  if (window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)) return window.__iCAD_ANNOTATION_V01__.transform(o, 'ROTATE', {
    center: c,
    angle: a
  });
  if (o?.type === 'array' && window.__iCAD_ARRAY_V01__) return icadArrayTransform(o, 'ROTATE', c, a);
  if (o?.type === 'dimension' && window.__iCAD_DIMENSION_V01__?.transformObject) return window.__iCAD_DIMENSION_V01__.transformObject(o, 'ROTATE', {
    center: c,
    angle: a
  });
  if (o?.type === 'block') {
    o.p = rotatePoint(o.p, c, a);
    o.rotation = (Number(o.rotation) || 0) + a;
    return o
  }
  if (o.type === 'rect') o = rectToPline(o);
  ['a', 'b', 'c', 'm', 'p', 'v'].forEach(k => {
    if (o[k]) o[k] = rotatePoint(o[k], c, a)
  });
  if (o.pts) o.pts = o.pts.map(pt => rotatePoint(pt, c, a));
  v05MapCurveArrays(o, p => rotatePoint(p, c, a));
  if (o.type === 'ellipse' || o.type === 'ellipsearc') o.rotation = (Number(o.rotation) || 0) + a;
  return o
}
export function mirrorPoint(p, a, b) {
  let dx = b.x - a.x,
    dy = b.y - a.y,
    l2 = dx * dx + dy * dy;
  if (!l2) return {
    x: p.x,
    y: p.y
  };
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  let q = {
    x: a.x + t * dx,
    y: a.y + t * dy
  };
  return {
    x: 2 * q.x - p.x,
    y: 2 * q.y - p.y
  }
}
export function mirrorObj(o, a, b) {
  if (R.isObjectLocked(o)) return o;
  if (window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)) return window.__iCAD_ANNOTATION_V01__.transform(o, 'MIRROR', {
    a,
    b
  });
  if (o?.type === 'dimension' && window.__iCAD_DIMENSION_V01__?.transformObject) return window.__iCAD_DIMENSION_V01__.transformObject(o, 'MIRROR', {
    a,
    b,
    center: o.p || o.a || {
      x: 0,
      y: 0
    }
  });
  if (o?.type === 'block') {
    const phi = Math.atan2(b.y - a.y, b.x - a.x),
      old = Number(o.rotation) || 0;
    o.p = mirrorPoint(o.p, a, b);
    o.rotation = 2 * phi - old;
    o.scaleY = -(Number.isFinite(Number(o.scaleY)) ? Number(o.scaleY) : (Number(o.scale) || 1));
    return o
  }
  if (o.type === 'rect') o = rectToPline(o);
  let oldC = o.c ? RI.cloneObj(o.c) : null,
    oldRot = Number(o.rotation) || 0,
    oldStart = o.start,
    oldEnd = o.end;
  ['a', 'b', 'c', 'm', 'p', 'v'].forEach(k => {
    if (o[k]) o[k] = mirrorPoint(o[k], a, b)
  });
  if (o.pts) o.pts = o.pts.map(pt => mirrorPoint(pt, a, b));
  v05MapCurveArrays(o, p => mirrorPoint(p, a, b));
  if ((o.type === 'ellipse' || o.type === 'ellipsearc') && oldC) {
    const major = mirrorPoint({
      x: oldC.x + Math.cos(oldRot) * Math.abs(o.rx || 1),
      y: oldC.y + Math.sin(oldRot) * Math.abs(o.rx || 1)
    }, a, b);
    o.rotation = Math.atan2(major.y - o.c.y, major.x - o.c.x);
    if (o.type === 'ellipsearc' && Number.isFinite(oldStart) && Number.isFinite(oldEnd)) {
      const G = window.__iCAD_CURVE_GEOMETRY_V05__,
        sp = mirrorPoint(G.ellipsePoint({
          c: oldC,
          rx: o.rx,
          ry: o.ry,
          rotation: oldRot
        }, oldStart), a, b),
        ep = mirrorPoint(G.ellipsePoint({
          c: oldC,
          rx: o.rx,
          ry: o.ry,
          rotation: oldRot
        }, oldEnd), a, b);
      o.start = G.ellipseParam(o, sp);
      o.end = G.ellipseParam(o, ep);
      o.ccw = !(o.ccw !== false)
    }
  }
  return o
}
RI.mirrorObj = mirrorObj;

function scalePoint(p, c, f) {
  return {
    x: c.x + (p.x - c.x) * f,
    y: c.y + (p.y - c.y) * f
  }
}

function scaleObj(o, c, f) {
  if (R.isObjectLocked(o)) return o;
  if (window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)) return window.__iCAD_ANNOTATION_V01__.transform(o, 'SCALE', {
    center: c,
    factor: f
  });
  if (o?.type === 'array' && window.__iCAD_ARRAY_V01__) return icadArrayTransform(o, 'SCALE', c, f);
  if (o?.type === 'dimension' && window.__iCAD_DIMENSION_V01__?.transformObject) return window.__iCAD_DIMENSION_V01__.transformObject(o, 'SCALE', {
    center: c,
    factor: f
  });
  if (o?.type === 'block') {
    const sx = Number(o.scale) || 1,
      sy = Number.isFinite(Number(o.scaleY)) ? Number(o.scaleY) : sx;
    o.p = scalePoint(o.p, c, f);
    o.scale = sx * f;
    o.scaleY = sy * f;
    o.w = Math.abs((Number(o.w) || 0) * f);
    o.h = Math.abs((Number(o.h) || 0) * f);
    return o
  }
  if (o.type === 'rect') o = rectToPline(o);
  ['a', 'b', 'm', 'p', 'v'].forEach(k => {
    if (o[k]) o[k] = scalePoint(o[k], c, f)
  });
  if (o.c) {
    o.c = scalePoint(o.c, c, f);
    if (o.r) o.r = Math.max(.000001, Math.abs(o.r * f));
    if (o.rx) o.rx *= Math.abs(f);
    if (o.ry) o.ry *= Math.abs(f)
  }
  if (o.pts) o.pts = o.pts.map(pt => scalePoint(pt, c, f));
  v05MapCurveArrays(o, p => scalePoint(p, c, f));
  return o
}
export function objPath(o) {
  if (o.type === 'line') return [RI.cloneObj(o.a), RI.cloneObj(o.b)];
  if (o.type === 'pline') return o.pts.map(RI.cloneObj);
  return []
}
export function reversePath(path) {
  return path.slice().reverse()
}
export function joinSelectionOrHit(p) {
  const i = hit(p);
  if (i >= 0 && !R.isObjectLocked(S.objects[i])) S.selected.add(i);
  R.cmd('JOIN');
  return true
}
RI.joinSelectionOrHit = joinSelectionOrHit;
export function explodeSelectionOrHit(p) {
  if (!S.selected.size) {
    let i = hit(p);
    if (i > -1) S.selected.add(i)
  }
  let arr = [...S.selected].sort((a, b) => b - a),
    made = [];
  for (const i of arr) {
    let o = S.objects[i];
    if (!o) continue;
    if (o.type === 'array' && window.__iCAD_ARRAY_V01__) {
      const parts = icadArrayMaterialize(o);
      S.objects.splice(i, 1);
      for (const part of parts) {
        S.objects.push(R.applyDefaults(part));
        made.push(S.objects.length - 1)
      }
      continue
    }
    let parts = [];
    if (o.type === 'pline' || o.type === 'polygon') {
      for (let j = 1; j < o.pts.length; j++) parts.push({
        type: 'line',
        a: o.pts[j - 1],
        b: o.pts[j],
        color: o.color,
        lw: o.lw
      })
    } else if (o.type === 'rect') {
      let pts = [o.a, {
        x: o.b.x,
        y: o.a.y
      }, o.b, {
        x: o.a.x,
        y: o.b.y
      }, o.a];
      for (let j = 1; j < pts.length; j++) parts.push({
        type: 'line',
        a: pts[j - 1],
        b: pts[j],
        color: o.color,
        lw: o.lw
      })
    } else if (o.type === 'table') {
      parts = icadTableGridLines(o)
    } else if (o.type === 'arc') {
      parts.push({
        type: 'line',
        a: o.a,
        b: o.m,
        color: o.color,
        lw: o.lw
      }, {
        type: 'line',
        a: o.m,
        b: o.b,
        color: o.color,
        lw: o.lw
      })
    } else if (o.type === 'block') {
      parts = R.blockWorldObjects(o)
    }
    if (parts.length) {
      S.objects.splice(i, 1);
      for (const part of parts) {
        S.objects.push(R.applyDefaults(part));
        made.push(S.objects.length - 1)
      }
    }
  }
  S.selected.clear();
  made.forEach(i => S.selected.add(i));
  log(made.length ? 'EXPLODE done' : 'EXPLODE: unsupported')
}
RI.explodeSelectionOrHit = explodeSelectionOrHit;
export function circleSegments(o, n = 64) {
  let seg = [];
  for (let i = 0; i < n; i++) {
    let a = i * Math.PI * 2 / n,
      b = (i + 1) * Math.PI * 2 / n;
    seg.push({
      a: {
        x: o.c.x + Math.cos(a) * o.r,
        y: o.c.y + Math.sin(a) * o.r
      },
      b: {
        x: o.c.x + Math.cos(b) * o.r,
        y: o.c.y + Math.sin(b) * o.r
      },
      kind: 'circle'
    })
  }
  return seg
}
export function arcSegments(o, n = 24) {
  let ad = arcData(o);
  if (!ad) return [{
    a: o.a,
    b: o.m,
    kind: 'arc'
  }, {
    a: o.m,
    b: o.b,
    kind: 'arc'
  }];
  let start = ad.aa,
    end = ad.ba;
  if (ad.ccw && end < start) end += Math.PI * 2;
  if (!ad.ccw && end > start) end -= Math.PI * 2;
  let seg = [];
  for (let i = 1; i <= n; i++) {
    let a = start + (end - start) * (i - 1) / n,
      b = start + (end - start) * i / n;
    seg.push({
      a: {
        x: ad.c.x + Math.cos(a) * ad.r,
        y: ad.c.y + Math.sin(a) * ad.r
      },
      b: {
        x: ad.c.x + Math.cos(b) * ad.r,
        y: ad.c.y + Math.sin(b) * ad.r
      },
      kind: 'arc'
    })
  }
  return seg
}
export function objSegments(o) {
  if (!o) return [];
  if (o.type === 'line') return [{
    a: o.a,
    b: o.b,
    kind: 'line'
  }];
  if (o.type === 'pline' || o.type === 'polygon' || o.type === 'spline' || o.type === 'revision' || o.type === 'sketch' || o.type === 'boundary' || o.type === 'region') {
    let seg = [];
    for (let i = 1; i < o.pts.length; i++) seg.push({
      a: o.pts[i - 1],
      b: o.pts[i],
      kind: 'pline',
      idx: i - 1
    });
    if ((o.closed || o.type === 'polygon') && o.pts.length > 2 && dist(o.pts.at(-1), o.pts[0]) > 1e-9) seg.push({
      a: o.pts.at(-1),
      b: o.pts[0],
      kind: 'pline',
      idx: o.pts.length - 1
    });
    return seg
  }
  if (o.type === 'rect') {
    let pts = [o.a, {
      x: o.b.x,
      y: o.a.y
    }, o.b, {
      x: o.a.x,
      y: o.b.y
    }, o.a];
    let seg = [];
    for (let i = 1; i < pts.length; i++) seg.push({
      a: pts[i - 1],
      b: pts[i],
      kind: 'rect'
    });
    return seg
  }
  if (o.type === 'circle') return circleSegments(o);
  if (o.type === 'arc') return arcSegments(o);
  return [];
}
export function entityStyleFrom(o) {
  const keys = ['color', 'lw', 'linetype', 'layer', 'fill', 'fillOpacity', 'group', 'locked', 'opacity'];
  const st = {};
  for (const k of keys)
    if (o && o[k] !== undefined) st[k] = RI.cloneObj(o[k]);
  return st;
}
export function styledEntity(o, geom) {
  return Object.assign(geom, entityStyleFrom(o))
}
export function lineInt(a, b, c, d, finiteA = true, finiteB = true) {
  let r = {
      x: b.x - a.x,
      y: b.y - a.y
    },
    s = {
      x: d.x - c.x,
      y: d.y - c.y
    };
  let den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-9) return null;
  let qp = {
    x: c.x - a.x,
    y: c.y - a.y
  };
  let t = (qp.x * s.y - qp.y * s.x) / den,
    u = (qp.x * r.y - qp.y * r.x) / den;
  if (finiteA && (t < -1e-6 || t > 1 + 1e-6)) return null;
  if (finiteB && (u < -1e-6 || u > 1 + 1e-6)) return null;
  return {
    x: a.x + t * r.x,
    y: a.y + t * r.y,
    t,
    u
  };
}

function lineCircleIntersections(a, b, c, r, finiteA = true) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    fx = a.x - c.x,
    fy = a.y - c.y;
  const A = dx * dx + dy * dy,
    B = 2 * (fx * dx + fy * dy),
    C = fx * fx + fy * fy - r * r;
  const disc = B * B - 4 * A * C;
  if (disc < -1e-9 || !A) return [];
  const root = Math.sqrt(Math.max(0, disc)),
    vals = [(-B - root) / (2 * A), (-B + root) / (2 * A)];
  return vals.filter((t, i) => !i || Math.abs(t - vals[0]) > 1e-7).filter(t => !finiteA || (t >= -1e-6 && t <= 1 + 1e-6)).map(t => ({
    x: a.x + dx * t,
    y: a.y + dy * t,
    t
  }));
}

function circleCircleIntersections(c1, r1, c2, r2) {
  const dx = c2.x - c1.x,
    dy = c2.y - c1.y,
    d = Math.hypot(dx, dy);
  if (d < 1e-9 || d > r1 + r2 + 1e-6 || d < Math.abs(r1 - r2) - 1e-6) return [];
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d),
    h2 = r1 * r1 - a * a;
  if (h2 < -1e-6) return [];
  const h = Math.sqrt(Math.max(0, h2)),
    xm = c1.x + a * dx / d,
    ym = c1.y + a * dy / d,
    rx = -dy * h / d,
    ry = dx * h / d;
  const p1 = {
      x: xm + rx,
      y: ym + ry
    },
    p2 = {
      x: xm - rx,
      y: ym - ry
    };
  return dist(p1, p2) < 1e-7 ? [p1] : [p1, p2];
}
export function normAng(a) {
  while (a < 0) a += Math.PI * 2;
  while (a >= Math.PI * 2) a -= Math.PI * 2;
  return a
}
export function angleOnArc(pt, ad) {
  let a = normAng(Math.atan2(pt.y - ad.c.y, pt.x - ad.c.x)),
    s = normAng(ad.aa),
    e = normAng(ad.ba);
  if (ad.ccw) {
    if (e < s) e += Math.PI * 2;
    if (a < s) a += Math.PI * 2;
    return a >= s - 1e-6 && a <= e + 1e-6
  }
  if (s < e) s += Math.PI * 2;
  if (a > s) a -= Math.PI * 2;
  return a <= s + 1e-6 && a >= e - 1e-6;
}
RI.angleOnArc = angleOnArc;
export function boundaryIndexes(targetIndex, allFlag, boundaryIndex) {
  if (allFlag || boundaryIndex === 'ALL') return S.objects.map((o, i) => i).filter(i => i !== targetIndex && R.isObjectVisible(S.objects[i]));
  return boundaryIndex === null ? [] : [boundaryIndex].filter(i => i !== targetIndex && R.isObjectVisible(S.objects[i]))
}
export function pickedSegment(o, p) {
  let segs = objSegments(o),
    best = null;
  for (const s of segs) {
    let d = pointSegDist(p, s.a, s.b);
    if (!best || d < best.d) best = {
      ...s,
      d
    }
  }
  return best
}

function boundaryHits(seg, bo, bi, allowTargetExtend = false) {
  const G = window.__iCAD_CURVE_GEOMETRY_V05__;
  if (G?.intersectionsDetailed) {
    return G.intersectionsDetailed({
      type: 'line',
      a: seg.a,
      b: seg.b
    }, bo, {
      extendA: !!allowTargetExtend,
      extendB: false,
      tolerance: Math.max(geometryTolerance, 1e-7)
    }).map(q => ({
      pt: RI.cloneObj(q.point),
      t: q.tA,
      boundary: bi,
      classification: q.classification,
      method: q.method
    }))
  }
  if (bo.type === 'circle') return lineCircleIntersections(seg.a, seg.b, bo.c, bo.r, !allowTargetExtend).map(q => ({
    pt: {
      x: q.x,
      y: q.y
    },
    t: q.t,
    boundary: bi
  }));
  if (bo.type === 'arc') {
    let ad = arcData(bo);
    if (ad) return lineCircleIntersections(seg.a, seg.b, ad.c, ad.r, !allowTargetExtend).filter(q => RI.angleOnArc(q, ad)).map(q => ({
      pt: {
        x: q.x,
        y: q.y
      },
      t: q.t,
      boundary: bi
    }))
  }
  let found = [];
  for (const bs of objSegments(bo)) {
    let q = lineInt(seg.a, seg.b, bs.a, bs.b, !allowTargetExtend, true);
    if (q) found.push({
      pt: {
        x: q.x,
        y: q.y
      },
      t: q.t,
      boundary: bi
    })
  }
  return found;
}
export function segmentIntersectionsWithBoundaries(seg, boundaries, allowTargetExtend = false, endpointHint = null) {
  let found = [];
  for (const bi of boundaries) {
    for (const q of R.boundaryHits(seg, S.objects[bi], bi, allowTargetExtend)) {
      if (endpointHint === 'a' && q.t > -1e-6) continue;
      if (endpointHint === 'b' && q.t < 1 + 1e-6) continue;
      found.push(q)
    }
  }
  return found;
}

function paramOnSegment(a, b, p) {
  let dx = b.x - a.x,
    dy = b.y - a.y,
    l2 = dx * dx + dy * dy || 1;
  return ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2
}
export function uniqueHits(hits) {
  return hits.sort((a, b) => a.t - b.t).filter((h, i, arr) => !i || Math.abs(h.t - arr[i - 1].t) > 1e-6 || dist(h.pt, arr[i - 1].pt) > 1e-4);
}
/** @returns {any} */
export function nearestIntersectionWithBoundary(target, targetIndex, boundaries, p, allowTargetExtend = false) {
  let seg = pickedSegment(target, p);
  if (!seg) return null;
  let hint = null;
  if (allowTargetExtend) {
    hint = dist(p, seg.a) < dist(p, seg.b) ? 'a' : 'b'
  }
  let hits = segmentIntersectionsWithBoundaries(seg, boundaries, allowTargetExtend, hint);
  if (!hits.length && allowTargetExtend) hits = segmentIntersectionsWithBoundaries(seg, boundaries, true, null);
  if (!hits.length) return null;
  let near = hint === 'a' ? seg.a : hint === 'b' ? seg.b : p;
  hits.sort((u, v) => dist(u.pt, near) - dist(v.pt, near));
  return {
    pt: hits[0].pt,
    seg,
    t: hits[0].t
  };
}
export function trimLineAtPoint(i, boundaries, p) {
  const o = S.objects[i],
    seg = {
      a: o.a,
      b: o.b
    };
  let hits = uniqueHits(segmentIntersectionsWithBoundaries(seg, boundaries, false, null)).filter(h => h.t >= -1e-6 && h.t <= 1 + 1e-6);
  if (!hits.length) return false;
  const pickT = Math.max(0, Math.min(1, paramOnSegment(o.a, o.b, p)));
  if (hits.length >= 2) {
    let left = null,
      right = null;
    for (const h of hits) {
      if (h.t < pickT) left = h;
      else if (h.t > pickT && !right) right = h
    }
    if (left && right) {
      const parts = [];
      if (dist(o.a, left.pt) > 1e-6) parts.push(styledEntity(o, {
        type: 'line',
        a: RI.cloneObj(o.a),
        b: RI.cloneObj(left.pt)
      }));
      if (dist(right.pt, o.b) > 1e-6) parts.push(styledEntity(o, {
        type: 'line',
        a: RI.cloneObj(right.pt),
        b: RI.cloneObj(o.b)
      }));
      if (parts.length) {
        S.objects.splice(i, 1, ...parts);
        S.selected.clear();
        for (let k = 0; k < parts.length; k++) S.selected.add(i + k);
        log('TRIM split line between intersections');
        return true
      }
    }
    if (!left && right) {
      o.a = RI.cloneObj(right.pt);
      S.selected.clear();
      S.selected.add(i);
      log('TRIM line start');
      return true
    }
    if (left && !right) {
      o.b = RI.cloneObj(left.pt);
      S.selected.clear();
      S.selected.add(i);
      log('TRIM line end');
      return true
    }
  }
  const h = hits.sort((a, b) => dist(a.pt, p) - dist(b.pt, p))[0];
  if (dist(p, o.a) < dist(p, o.b)) o.a = RI.cloneObj(h.pt);
  else o.b = RI.cloneObj(h.pt);
  S.selected.clear();
  S.selected.add(i);
  log('TRIM done');
  return true;
}
export function trimPolylineAtPoint(i, boundaries, p) {
  const o = S.objects[i];
  if (!o.pts || o.pts.length < 2) return false;
  let bestSeg = 0,
    bd = 1e99;
  for (let k = 1; k < o.pts.length; k++) {
    let d = pointSegDist(p, o.pts[k - 1], o.pts[k]);
    if (d < bd) {
      bd = d;
      bestSeg = k - 1
    }
  }
  const a = o.pts[bestSeg],
    b = o.pts[bestSeg + 1],
    seg = {
      a,
      b
    };
  let hits = uniqueHits(segmentIntersectionsWithBoundaries(seg, boundaries, false, null)).filter(h => h.t >= -1e-6 && h.t <= 1 + 1e-6).sort((u, v) => u.t - v.t);
  if (!hits.length) return false;
  const pickT = Math.max(0, Math.min(1, paramOnSegment(a, b, p)));
  let left = null,
    right = null;
  for (const h of hits) {
    if (h.t < pickT) left = h;
    else if (h.t > pickT && !right) right = h
  }
  if (left && right) {
    const partA = o.pts.slice(0, bestSeg + 1).concat([RI.cloneObj(left.pt)]);
    const partB = [RI.cloneObj(right.pt)].concat(o.pts.slice(bestSeg + 1));
    const parts = [];
    if (partA.length > 1 && dist(partA[0], partA[partA.length - 1]) > 1e-6) parts.push(styledEntity(o, {
      type: 'pline',
      pts: partA,
      closed: false
    }));
    if (partB.length > 1 && dist(partB[0], partB[partB.length - 1]) > 1e-6) parts.push(styledEntity(o, {
      type: 'pline',
      pts: partB,
      closed: false
    }));
    if (parts.length) {
      S.objects.splice(i, 1, ...parts);
      S.selected.clear();
      for (let k = 0; k < parts.length; k++) S.selected.add(i + k);
      log('TRIM polyline split between intersections');
      return true
    }
  }
  const h = hits.sort((u, v) => dist(u.pt, p) - dist(v.pt, p))[0];
  o.pts[dist(p, a) < dist(p, b) ? bestSeg : bestSeg + 1] = RI.cloneObj(h.pt);
  S.selected.clear();
  S.selected.add(i);
  log('TRIM polyline endpoint');
  return true;
}
export function arcSweepData(ad) {
  const tau = Math.PI * 2,
    start = normAng(ad.aa),
    end = normAng(ad.ba);
  let sweep;
  if (ad.ccw) {
    sweep = end - start;
    if (sweep < 0) sweep += tau
  } else {
    sweep = start - end;
    if (sweep < 0) sweep += tau
  }
  return {
    start,
    sweep,
    ccw: ad.ccw
  };
}
export function arcParamForPoint(pt, ad) {
  const sw = arcSweepData(ad),
    a = normAng(Math.atan2(pt.y - ad.c.y, pt.x - ad.c.x));
  let d = sw.ccw ? a - sw.start : sw.start - a;
  while (d < 0) d += Math.PI * 2;
  while (d >= Math.PI * 2) d -= Math.PI * 2;
  return sw.sweep > geometryTolerance ? d / sw.sweep : 0;
}
export function pointOnCircleAngle(c, r, a) {
  return {
    x: c.x + Math.cos(a) * r,
    y: c.y + Math.sin(a) * r
  }
}
export function arcFromParams(source, c, r, startAngle, endAngle, ccw) {
  const tau = Math.PI * 2;
  let sweep = ccw ? endAngle - startAngle : startAngle - endAngle;
  while (sweep < 0) sweep += tau;
  while (sweep >= tau) sweep -= tau;
  if (sweep <= geometryTolerance) return null;
  const midAngle = ccw ? startAngle + sweep / 2 : startAngle - sweep / 2;
  return styledEntity(source, {
    type: 'arc',
    a: pointOnCircleAngle(c, r, startAngle),
    m: pointOnCircleAngle(c, r, midAngle),
    b: pointOnCircleAngle(c, r, endAngle)
  });
}
export function curveBoundaryIntersections(target, boundaries) {
  const ad = target.type === 'arc' ? arcData(target) : null;
  const c = target.type === 'circle' ? target.c : ad && ad.c,
    r = target.type === 'circle' ? target.r : ad && ad.r;
  if (!c || !Number.isFinite(r)) return [];
  let pts = [];
  for (const bi of boundaries) {
    const bo = S.objects[bi];
    if (!bo) continue;
    if (bo.type === 'circle' || bo.type === 'arc') {
      const bd = bo.type === 'circle' ? {
        c: bo.c,
        r: bo.r
      } : arcData(bo);
      if (!bd) continue;
      for (const q of circleCircleIntersections(c, r, bd.c, bd.r)) {
        if (target.type === 'arc' && !RI.angleOnArc(q, ad)) continue;
        if (bo.type === 'arc' && !RI.angleOnArc(q, bd)) continue;
        pts.push({
          pt: q,
          boundary: bi
        });
      }
    } else {
      for (const seg of objSegments(bo)) {
        for (const q of lineCircleIntersections(seg.a, seg.b, c, r, true)) {
          const pt = {
            x: q.x,
            y: q.y
          };
          if (target.type === 'arc' && !RI.angleOnArc(pt, ad)) continue;
          pts.push({
            pt,
            boundary: bi
          });
        }
      }
    }
  }
  return pts.filter((h, i, a) => a.findIndex(x => dist(x.pt, h.pt) < geometryTolerance * 10) === i);
}
export function trimCircleAtPoint(i, boundaries, p) {
  const o = S.objects[i],
    hits = curveBoundaryIntersections(o, boundaries);
  if (hits.length < 2) return false;
  const tau = Math.PI * 2,
    pick = normAng(Math.atan2(p.y - o.c.y, p.x - o.c.x));
  const list = hits.map(h => ({
    ...h,
    a: normAng(Math.atan2(h.pt.y - o.c.y, h.pt.x - o.c.x))
  })).sort((u, v) => u.a - v.a);
  let left = list[list.length - 1],
    right = list[0];
  for (let k = 0; k < list.length; k++) {
    const cur = list[k],
      nxt = list[(k + 1) % list.length];
    let a = cur.a,
      b = nxt.a,
      pp = pick;
    if (k === list.length - 1) b += tau;
    if (pp < a) pp += tau;
    if (pp >= a - 1e-9 && pp <= b + 1e-9) {
      left = cur;
      right = nxt;
      break
    }
  }
  const keepStart = right.a,
    keepEnd = left.a;
  const arc = arcFromParams(o, o.c, o.r, keepStart, keepEnd, true);
  if (!arc) return false;
  S.objects.splice(i, 1, arc);
  S.selected.clear();
  S.selected.add(i);
  log('TRIM circle converted to remaining arc');
  return true;
}
export function trimArcAtPoint(i, boundaries, p) {
  const o = S.objects[i],
    ad = arcData(o);
  if (!ad) return false;
  let hits = curveBoundaryIntersections(o, boundaries).map(h => ({
    ...h,
    t: arcParamForPoint(h.pt, ad)
  })).filter(h => h.t > geometryTolerance && h.t < 1 - geometryTolerance).sort((u, v) => u.t - v.t);
  if (!hits.length) return false;
  const pickT = Math.max(0, Math.min(1, arcParamForPoint(p, ad))),
    sw = arcSweepData(ad);
  let left = null,
    right = null;
  for (const h of hits) {
    if (h.t < pickT) left = h;
    else if (h.t > pickT && !right) right = h
  }
  const angleAt = t => sw.ccw ? sw.start + sw.sweep * t : sw.start - sw.sweep * t;
  const parts = [];
  if (left && right) {
    const a1 = arcFromParams(o, ad.c, ad.r, angleAt(0), angleAt(left.t), sw.ccw);
    if (a1) parts.push(a1);
    const a2 = arcFromParams(o, ad.c, ad.r, angleAt(right.t), angleAt(1), sw.ccw);
    if (a2) parts.push(a2);
  } else if (!left && right) {
    const a = arcFromParams(o, ad.c, ad.r, angleAt(right.t), angleAt(1), sw.ccw);
    if (a) parts.push(a)
  } else if (left && !right) {
    const a = arcFromParams(o, ad.c, ad.r, angleAt(0), angleAt(left.t), sw.ccw);
    if (a) parts.push(a)
  }
  if (!parts.length) return false;
  S.objects.splice(i, 1, ...parts);
  S.selected.clear();
  for (let k = 0; k < parts.length; k++) S.selected.add(i + k);
  log(parts.length > 1 ? 'TRIM arc split between intersections' : 'TRIM arc endpoint');
  return true;
}

function trimAtPoint(p) {
  if (S.trimBoundary === null && !S.trimAll) {
    let i = hit(p);
    if (i > -1) {
      S.trimBoundary = i;
      S.selected.clear();
      S.selected.add(i);
      log('TRIM: select object to trim / type TR ALL for all edges');
    } else log('TRIM: select cutting edge');
    return
  }
  let i = hit(p);
  if (i < 0 || i === S.trimBoundary) {
    log('TRIM: select object to trim');
    return
  }
  if (R.isObjectLocked(S.objects[i])) {
    log('TRIM: target object or layer locked');
    return
  }
  let boundaries = boundaryIndexes(i, S.trimAll, S.trimBoundary),
    o = S.objects[i];
  if (o.type === 'circle') {
    if (trimCircleAtPoint(i, boundaries, p)) return;
    log('TRIM circle: two intersections required');
    return
  }
  if (o.type === 'arc') {
    if (trimArcAtPoint(i, boundaries, p)) return;
    log('TRIM arc: no usable intersection');
    return
  }
  let inter = nearestIntersectionWithBoundary(o, i, boundaries, p, false);
  if (!inter) {
    log('TRIM: no intersection');
    return
  }
  if (o.type === 'line') {
    if (trimLineAtPoint(i, boundaries, p)) return;
  }
  if (o.type === 'pline' || o.type === 'polygon') {
    if (trimPolylineAtPoint(i, boundaries, p)) return;
    let bestSeg = inter.seg.idx ?? 0,
      a = o.pts[bestSeg],
      c = o.pts[bestSeg + 1];
    o.pts[dist(p, a) < dist(p, c) ? bestSeg : bestSeg + 1] = RI.cloneObj(inter.pt);
    S.selected.clear();
    S.selected.add(i);
    log('TRIM polyline done');
    return;
  }
  log('TRIM: type not supported yet');
}
export function polylineEndpointExtension(o, p, boundaries) {
  const pts = o.pts || [];
  if (pts.length < 2) return null;
  const atStart = dist(p, pts[0]) <= dist(p, pts[pts.length - 1]);
  const seg = atStart ? {
    a: pts[1],
    b: pts[0],
    idx: 0,
    endpoint: 'start'
  } : {
    a: pts[pts.length - 2],
    b: pts[pts.length - 1],
    idx: pts.length - 2,
    endpoint: 'end'
  };
  // The segment direction always points toward the endpoint being extended; only t > 1 is valid.
  let hits = [];
  for (const bi of boundaries) {
    for (const q of R.boundaryHits(seg, S.objects[bi], bi, true)) {
      if (q.t > 1 + 1e-6) hits.push(q);
    }
  }
  hits = uniqueHits(hits);
  if (!hits.length) return null;
  const ep = seg.b;
  hits.sort((a, b) => dist(a.pt, ep) - dist(b.pt, ep));
  return {
    pt: hits[0].pt,
    endpoint: seg.endpoint,
    boundary: hits[0].boundary
  };
}

function extendAtPoint(p) {
  if (S.extendBoundary === null && !S.extendAll) {
    let i = hit(p);
    if (i > -1) {
      S.extendBoundary = i;
      S.selected.clear();
      S.selected.add(i);
      log('EXTEND: select object to extend / type EX ALL for all edges');
    } else log('EXTEND: select boundary edge');
    return
  }
  let i = hit(p);
  if (i < 0 || i === S.extendBoundary) {
    log('EXTEND: select object to extend');
    return
  }
  if (R.isObjectLocked(S.objects[i])) {
    log('EXTEND: target object or layer locked');
    return
  }
  let boundaries = boundaryIndexes(i, S.extendAll, S.extendBoundary),
    o = S.objects[i];
  if (!boundaries.length) {
    log('EXTEND: no boundary selected');
    return
  }
  if (o.type === 'pline' && (o.closed || dist(o.pts[0], o.pts[o.pts.length - 1]) < 1e-6)) {
    log('EXTEND: closed polyline cannot be extended');
    return
  }
  if (o.type === 'line') {
    const nearA = dist(p, o.a) <= dist(p, o.b),
      seg = nearA ? {
        a: o.b,
        b: o.a
      } : {
        a: o.a,
        b: o.b
      };
    let hits = [];
    for (const bi of boundaries) {
      for (const q of R.boundaryHits(seg, S.objects[bi], bi, true)) {
        if (q.t > 1 + 1e-6) hits.push(q)
      }
    }
    hits = uniqueHits(hits);
    if (!hits.length) {
      log('EXTEND: no outward extension found');
      return
    }
    hits.sort((u, v) => dist(u.pt, seg.b) - dist(v.pt, seg.b));
    if (nearA) o.a = RI.cloneObj(hits[0].pt);
    else o.b = RI.cloneObj(hits[0].pt);
    S.selected.clear();
    S.selected.add(i);
    R.draw();
    log('EXTEND line done to nearest outward boundary');
    return;
  }
  if (o.type === 'pline') {
    const ex = polylineEndpointExtension(o, p, boundaries);
    if (!ex) {
      log('EXTEND: no outward polyline extension found');
      return
    }
    if (ex.endpoint === 'start') o.pts[0] = RI.cloneObj(ex.pt);
    else o.pts[o.pts.length - 1] = RI.cloneObj(ex.pt);
    o.pts = cleanPolylinePoints(o.pts, false, geometryTolerance);
    S.selected.clear();
    S.selected.add(i);
    R.draw();
    log('EXTEND polyline endpoint done to nearest outward boundary');
    return;
  }
  log('EXTEND: type not supported yet');
}
export function lineEndpointNearestIndex(o, p) {
  return dist(p, o.a) < dist(p, o.b) ? 'a' : 'b'
}
export function adjustLineEnd(o, near, newpt) {
  o[near] = {
    x: newpt.x,
    y: newpt.y
  }
}

function filletAtPoint(p) {
  if (S.filletFirst === null) {
    let i = hit(p);
    if (i > -1 && S.objects[i].type === 'line') {
      S.filletFirst = i;
      S.selected.clear();
      S.selected.add(i);
      log('FILLET: select second line')
    } else log('FILLET: select first line');
    return
  }
  let j = hit(p);
  if (j < 0 || j === S.filletFirst || S.objects[j].type !== 'line') {
    log('FILLET: select second line');
    return
  }
  let a = S.objects[S.filletFirst],
    b = S.objects[j],
    q = lineInt(a.a, a.b, b.a, b.b, false, false);
  if (!q) {
    log('FILLET: no corner');
    return
  }
  let ea = lineEndpointNearestIndex(a, q),
    eb = lineEndpointNearestIndex(b, q);

  function cutPoint(o) {
    let far = dist(q, o.a) > dist(q, o.b) ? o.a : o.b;
    let L = dist(q, far) || 1;
    return {
      x: q.x + (far.x - q.x) * Math.min(S.filletRadius, L * .45) / L,
      y: q.y + (far.y - q.y) * Math.min(S.filletRadius, L * .45) / L
    }
  }
  let pa = cutPoint(a),
    pb = cutPoint(b);
  adjustLineEnd(a, ea, pa);
  adjustLineEnd(b, eb, pb);
  S.objects.push({
    type: 'arc',
    a: pa,
    m: q,
    b: pb,
    color: S.state.color,
    lw: S.state.lw
  });
  S.selected.clear();
  S.selected.add(S.objects.length - 1);
  S.filletFirst = null;
  log('FILLET done')
}

function chamferAtPoint(p) {
  const C = window.__iCAD_COMMAND_INTERACTION_V05__;
  if (C?.start && C?.acceptPoint) {
    if (!C.state?.active) C.start('CHAMFER', 'legacy-pointer');
    return C.acceptPoint(p, 'legacy-pointer')
  }
  log('CHAMFER: command controller unavailable');
  return false
}
export function reorderSelectedToEdge(edge) {
  const front = edge === 'FRONT',
    label = front ? 'Bring Front' : 'Send Back',
    arr = activeEditObjects();
  const ids = [...new Set([...S.selected].map(Number).filter(i => Number.isInteger(i) && i >= 0 && i < arr.length))].sort((a, b) => a - b);
  if (!ids.length) {
    log(label + ': select object');
    return false
  }
  const picked = new Set(ids),
    moved = ids.map(i => arr[i]),
    keep = arr.filter((_, i) => !picked.has(i)),
    next = front ? keep.concat(moved) : moved.concat(keep);
  const changed = next.some((o, i) => o !== arr[i]),
    offset = front ? arr.length - moved.length : 0;
  if (changed) {
    historyPrepare(front ? 'DRAWORDER Front' : 'DRAWORDER Back');
    arr.splice(0, arr.length, ...next)
  }
  S.selected.clear();
  for (let i = 0; i < moved.length; i++) S.selected.add(offset + i);
  if (changed) R.historyCommit();
  R.draw();
  log(label);
  return changed
}

function bringFront() {
  return reorderSelectedToEdge('FRONT')
}
RI.bringFront = bringFront;

function sendBack() {
  return reorderSelectedToEdge('BACK')
}
C.__iCADRegisterCommandModule('drawOrderFrontBackV01', function (raw) {
  const h = String(raw || '').trim().split(/\s+/)[0].toUpperCase();
  if (h === 'FRONT') {
    RI.bringFront();
    return
  }
  if (h === 'BACK') {
    sendBack();
    return
  }
  return __ICAD_CMD_PASS
});
export function reorderSelectedOneStep(direction) {
  const arr = activeEditObjects(),
    ids = [...S.selected].filter(i => Number.isInteger(i) && i >= 0 && i < arr.length);
  if (!ids.length) {
    log(direction === 'FORWARD' ? 'Bring Forward: select object' : 'Send Backward: select object');
    return false
  }
  let changed = false;
  historyPrepare(direction === 'FORWARD' ? 'DRAWORDER Forward' : 'DRAWORDER Backward');
  if (direction === 'FORWARD') {
    for (const i of ids.sort((a, b) => b - a)) {
      if (i < arr.length - 1 && !S.selected.has(i + 1)) {
        [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
        S.selected.delete(i);
        S.selected.add(i + 1);
        changed = true
      }
    }
  } else {
    for (const i of ids.sort((a, b) => a - b)) {
      if (i > 0 && !S.selected.has(i - 1)) {
        [arr[i], arr[i - 1]] = [arr[i - 1], arr[i]];
        S.selected.delete(i);
        S.selected.add(i - 1);
        changed = true
      }
    }
  }
  if (changed) R.historyCommit();
  else historyRollback();
  R.draw();
  log(direction === 'FORWARD' ? 'Bring Forward' : 'Send Backward');
  return changed
}

function bringForward() {
  return reorderSelectedOneStep('FORWARD')
}

function sendBackward() {
  return reorderSelectedOneStep('BACKWARD')
}

function toggleLockSelected() {
  const arr = activeEditObjects(),
    ids = [...S.selected].filter(i => Number.isInteger(i) && i >= 0 && i < arr.length);
  if (!ids.length) {
    log('LOCK: select object first');
    return false
  }
  const next = ids.some(i => !arr[i].locked);
  historyPrepare(next ? 'Object Lock' : 'Object Unlock');
  for (const i of ids) arr[i].locked = next;
  R.historyCommit();
  R.draw();
  log(next ? 'Locked selected' : 'Unlocked selected');
  return true
}
export function zoomToRect(r, reason = 'ZOOM_WINDOW') {
  if (typeof G.navFitRect === 'function') return G.navFitRect(r, reason);
  let w = Math.max(1, r.maxx - r.minx),
    h = Math.max(1, r.maxy - r.miny);
  if (S.viewportEdit) {
    const vp = currentViewport();
    S.view.s = Math.max(.001, Math.min(200, Math.min((vp.w - 8) / w, (vp.h - 8) / h)));
    S.view.x = vp.w / 2 - ((r.minx + r.maxx) / 2) * S.view.s;
    S.view.y = vp.h / 2 - ((r.miny + r.maxy) / 2) * S.view.s;
    R.draw();
    return
  }
  S.view.s = Math.max(.05, Math.min(80, Math.min((S.W - 40) / w, (S.H - 40) / h)));
  S.view.x = S.W / 2 - ((r.minx + r.maxx) / 2) * S.view.s;
  S.view.y = S.H / 2 - ((r.miny + r.maxy) / 2) * S.view.s;
  R.draw()
}
RI.zoomToRect = zoomToRect;

function zoomExtents() {
  return typeof G.navZoomExtents === 'function' ? G.navZoomExtents() : undefined
}
RI.zoomExtents = zoomExtents;

function zoomPrevious() {
  return typeof G.navZoomPrevious === 'function' ? G.navZoomPrevious() : undefined
}

function geometryKernelQa() {
  const eps = 1e-6;
  const li = lineInt({
    x: 0,
    y: 0
  }, {
    x: 10,
    y: 0
  }, {
    x: 5,
    y: -5
  }, {
    x: 5,
    y: 5
  }, true, true);
  const lc = lineCircleIntersections({
    x: -10,
    y: 0
  }, {
    x: 10,
    y: 0
  }, {
    x: 0,
    y: 0
  }, 5, true);
  const cc = circleCircleIntersections({
    x: 0,
    y: 0
  }, 5, {
    x: 8,
    y: 0
  }, 5);
  const base = {
    type: 'line',
    a: {
      x: 0,
      y: 0
    },
    b: {
      x: 10,
      y: 0
    },
    color: '#123456',
    lw: 2,
    layer: 'QA'
  };
  const arc = {
    type: 'arc',
    a: {
      x: 5,
      y: 0
    },
    m: {
      x: 0,
      y: 5
    },
    b: {
      x: -5,
      y: 0
    },
    color: '#654321',
    lw: 2,
    layer: 'QA'
  };
  const oldThrough = S.offsetThrough,
    oldDist = S.offsetDistance;
  S.offsetThrough = false;
  S.offsetDistance = 3;
  const off = R.offsetObj(base, {
      x: 0,
      y: 5
    }),
    arcOff = R.offsetObj(arc, {
      x: 0,
      y: 8
    });
  S.offsetThrough = oldThrough;
  S.offsetDistance = oldDist;
  const arcDataOff = arcOff ? arcData(arcOff) : null;
  const pass = !!li && Math.abs(li.x - 5) < eps && lc.length === 2 && cc.length === 2 && off && Math.abs(off.a.y - 3) < eps && off.layer === 'QA' && off.lw === 2 && arcDataOff && Math.abs(arcDataOff.r - 8) < eps && arcOff.layer === 'QA';
  log(`GEOMCOREQA V1.02: ${pass?'PASS':'FAIL'} | line-line ${li?'OK':'FAIL'} | line-circle ${lc.length} | circle-circle ${cc.length} | line-offset ${off&&off.layer==='QA'?'OK':'FAIL'} | arc-offset ${arcDataOff&&Math.abs(arcDataOff.r-8)<eps?'OK':'FAIL'}`);
  return pass;
}

function offsetObj(o, through) {
  const copy = RI.cloneObj(o);

  function sideAndDistance(a, b, pt) {
    let vx = b.x - a.x,
      vy = b.y - a.y,
      len = Math.hypot(vx, vy) || 1,
      nx = -vy / len,
      ny = vx / len,
      signed = (pt.x - a.x) * nx + (pt.y - a.y) * ny,
      side = signed >= 0 ? 1 : -1,
      d = S.offsetThrough ? Math.abs(signed) : S.offsetDistance;
    return {
      x: nx * d * side,
      y: ny * d * side,
      d,
      side,
      nx,
      ny
    }
  }
  if (o.type === 'line') {
    let n = sideAndDistance(o.a, o.b, through);
    copy.a.x += n.x;
    copy.a.y += n.y;
    copy.b.x += n.x;
    copy.b.y += n.y;
    return copy
  }
  if (o.type === 'pline' && o.pts.length > 1) return offsetPolyline(o, through);
  if (o.type === 'circle') {
    let r = S.offsetThrough ? dist(through, o.c) : (o.r + S.offsetDistance * (dist(through, o.c) >= o.r ? 1 : -1));
    if (r <= geometryTolerance) {
      log('OFFSET: resulting circle radius is zero or negative');
      return null
    }
    copy.r = r;
    return copy
  }
  if (o.type === 'arc') {
    const ad = arcData(o);
    if (!ad) {
      log('OFFSET: degenerate arc cannot be offset');
      return null
    }
    const pickedRadius = dist(through, ad.c);
    const r = S.offsetThrough ? pickedRadius : (ad.r + S.offsetDistance * (pickedRadius >= ad.r ? 1 : -1));
    if (r <= geometryTolerance) {
      log('OFFSET: resulting arc radius is zero or negative');
      return null
    }
    const radial = pt => {
      const a = Math.atan2(pt.y - ad.c.y, pt.x - ad.c.x);
      return {
        x: ad.c.x + Math.cos(a) * r,
        y: ad.c.y + Math.sin(a) * r
      }
    };
    return styledEntity(o, {
      type: 'arc',
      a: radial(o.a),
      m: radial(o.m),
      b: radial(o.b)
    });
  }
  if (o.type === 'rect') {
    return offsetPolyline(rectToPline(o), through)
  }
  log('OFFSET: object type not supported yet');
  return null;
}

function offsetAtPoint(p) {
  if (S.offsetTarget === null) {
    let i = hit(p);
    if (i > -1) {
      if (R.isObjectLocked(S.objects[i])) {
        log('OFFSET: object or layer locked');
        return
      }
      S.offsetTarget = i;
      S.selected.clear();
      S.selected.add(i);
      S.ghost = null;
      R.draw();
      log(S.offsetThrough ? 'OFFSET Through: specify through point' : 'OFFSET: specify side point');
    } else log(`OFFSET: select object / distance ${S.offsetDistance}`);
    return;
  }
  let o = R.offsetObj(S.objects[S.offsetTarget], p);
  if (o) {
    S.objects.push(o);
    S.selected.clear();
    S.selected.add(S.objects.length - 1);
    log(S.offsetThrough ? 'OFFSET Through done: select next object / Esc end' : `OFFSET ${S.offsetDistance} done: select next object / Esc end`)
  }
  S.offsetTarget = null;
  S.ghost = null;
  R.draw();
}
export function offsetPolyline(o, through) {
  let pts = o.pts.map(RI.cloneObj);
  if (pts.length < 2) return null;
  let closed = dist(pts[0], pts[pts.length - 1]) < 1e-6 || o.closed;
  if (closed && dist(pts[0], pts[pts.length - 1]) < 1e-6) pts.pop();
  let segs = [];
  for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
    let a = pts[i],
      b = pts[(i + 1) % pts.length],
      vx = b.x - a.x,
      vy = b.y - a.y,
      len = Math.hypot(vx, vy) || 1,
      nx = -vy / len,
      ny = vx / len;
    segs.push({
      a,
      b,
      nx,
      ny,
      len
    })
  }
  if (!segs.length) return null;
  let pick = segs.map((s, i) => ({
      i,
      d: pointSegDist(through, s.a, s.b)
    })).sort((a, b) => a.d - b.d)[0],
    ps = segs[pick.i],
    signed = (through.x - ps.a.x) * ps.nx + (through.y - ps.a.y) * ps.ny,
    side = signed >= 0 ? 1 : -1,
    d = S.offsetThrough ? Math.abs(signed) : S.offsetDistance;
  let shifted = segs.map(s => ({
    a: {
      x: s.a.x + s.nx * d * side,
      y: s.a.y + s.ny * d * side
    },
    b: {
      x: s.b.x + s.nx * d * side,
      y: s.b.y + s.ny * d * side
    }
  }));
  let out = [],
    miterLimit = Math.max(Math.abs(d) * 4, S.grid * 2);
  if (!closed) out.push(shifted[0].a);
  for (let i = 0; i < shifted.length - (closed ? 0 : 1); i++) {
    let cur = shifted[i],
      next = shifted[(i + 1) % shifted.length],
      q = lineInt(cur.a, cur.b, next.a, next.b, false, false);
    let cand = q ? {
      x: q.x,
      y: q.y
    } : null;
    let bad = !cand || dist(cand, cur.b) > miterLimit || dist(cand, next.a) > miterLimit;
    if (bad) {
      out.push(RI.cloneObj(cur.b));
      if (closed && dist(cur.b, next.a) > 1e-6) out.push(RI.cloneObj(next.a));
    } else out.push(cand);
  }
  if (!closed) out.push(shifted[shifted.length - 1].b);
  else out.push(RI.cloneObj(out[0]));
  out = cleanupPolyline(out, closed);
  if (closed) out = removeSelfIntersectionSpikes(out);
  return styledEntity(o, {
    type: 'pline',
    pts: out,
    closed,
    offsetMiterLimit: miterLimit
  });
}
export function removeSelfIntersectionSpikes(pts) {
  // Conservative QA pass: keep the shape valid and avoid deleting user geometry aggressively.
  // The miter-limit fallback above already removes the most visible concave offset spikes.
  if (!pts || pts.length < 5) return pts;
  const closed = dist(pts[0], pts[pts.length - 1]) < 1e-6;
  let out = pts.slice();
  // Remove repeated near-duplicates created by bevel fallback around concave corners.
  for (let i = out.length - 2; i > 1; i--) {
    if (dist(out[i - 1], out[i + 1]) < .001) {
      out.splice(i, 1)
    }
  }
  if (closed && dist(out[0], out[out.length - 1]) > 1e-6) out.push(RI.cloneObj(out[0]));
  return out;
}
export function cleanupPolyline(pts, closed = false, tol = .001) {
  let out = [];
  for (const p of pts) {
    if (!out.length || dist(out[out.length - 1], p) > tol) out.push(p)
  }
  if (closed && out.length > 2) {
    if (dist(out[0], out[out.length - 1]) > tol) out.push(RI.cloneObj(out[0]));
    else out[out.length - 1] = RI.cloneObj(out[0])
  }
  return out.filter((p, i, a) => i === 0 || i === a.length - 1 || dist(a[i - 1], p) > tol || dist(p, a[i + 1]) > tol);
}
export function lengthenAtPoint(p) {
  let i = hit(p);
  if (i < 0) {
    log('LENGTHEN: select line / polyline');
    return
  }
  let o = S.objects[i];
  if (o.type === 'line') {
    let da = dist(p, o.a),
      db = dist(p, o.b),
      fixed = da < db ? o.b : o.a,
      end = da < db ? o.a : o.b;
    let vx = end.x - fixed.x,
      vy = end.y - fixed.y;
    end.x = fixed.x + vx * 1.25;
    end.y = fixed.y + vy * 1.25;
    S.selected.clear();
    S.selected.add(i);
    log('LENGTHEN done');
    return;
  }
  if (o.type === 'pline' && o.pts.length > 1) {
    let end = o.pts[o.pts.length - 1],
      prev = o.pts[o.pts.length - 2],
      vx = end.x - prev.x,
      vy = end.y - prev.y;
    end.x = prev.x + vx * 1.25;
    end.y = prev.y + vy * 1.25;
    S.selected.clear();
    S.selected.add(i);
    log('LENGTHEN done');
    return;
  }
  log('LENGTHEN: object type not supported yet');
}
RI.lengthenAtPoint = lengthenAtPoint;
export function breakAtPoint(p) {
  const C = window.__iCAD_COMMAND_INTERACTION_V05__,
    target = S.mode === 'BREAKPOINT' ? 'BREAKATPOINT' : 'BREAK';
  if (!C?.start || !C?.acceptPoint) {
    log(`${target}: formal command controller unavailable`);
    return false
  }
  if (!C.state?.active || C.state?.session?.command !== target) C.start(target, 'legacy-toolbar-delegate');
  return C.acceptPoint(p, 'legacy-toolbar-delegate');
}
RI.breakAtPoint = breakAtPoint;

function drawGrips() {
  document.querySelectorAll('.grip').forEach(x => x.remove());
  if (!S.gripSettings.model) return;
  for (const i of S.selected) {
    const o = S.objects[i];
    if (!o || !R.isObjectVisible(o)) continue;
    for (const g of R.layoutObjectGripPoints(o)) {
      let s = scr(g.p),
        d = document.createElement('div');
      d.className = 'grip';
      d.style.left = s.x + 'px';
      d.style.top = s.y + 'px';
      d.dataset.kind = g.kind || '';
      wrap.appendChild(d);
      d.style.display = 'block'
    }
  }
}
export function breakAtPickedPointOnLine(o, p, gap = false) {
  const dx = o.b.x - o.a.x,
    dy = o.b.y - o.a.y,
    l2 = dx * dx + dy * dy || 1;
  let t = ((p.x - o.a.x) * dx + (p.y - o.a.y) * dy) / l2;
  t = Math.max(0.02, Math.min(0.98, t));
  let q = {
    x: o.a.x + dx * t,
    y: o.a.y + dy * t
  };
  if (!gap) return [{
    type: 'line',
    a: RI.cloneObj(o.a),
    b: q,
    color: o.color,
    lw: o.lw
  }, {
    type: 'line',
    a: q,
    b: RI.cloneObj(o.b),
    color: o.color,
    lw: o.lw
  }];
  const g = Math.min(.08, 12 / Math.sqrt(l2));
  let q1 = {
    x: o.a.x + dx * Math.max(.01, t - g),
    y: o.a.y + dy * Math.max(.01, t - g)
  };
  let q2 = {
    x: o.a.x + dx * Math.min(.99, t + g),
    y: o.a.y + dy * Math.min(.99, t + g)
  };
  return [{
    type: 'line',
    a: RI.cloneObj(o.a),
    b: q1,
    color: o.color,
    lw: o.lw
  }, {
    type: 'line',
    a: q2,
    b: RI.cloneObj(o.b),
    color: o.color,
    lw: o.lw
  }];
}
export function divideAtPoint(p) {
  let i = hit(p);
  if (i < 0) {
    log('DIVIDE: select line / circle / polyline');
    return
  }
  let o = S.objects[i],
    pts = [];
  if (o.type === 'line')
    for (let k = 1; k < 5; k++) pts.push({
      x: o.a.x + (o.b.x - o.a.x) * k / 5,
      y: o.a.y + (o.b.y - o.a.y) * k / 5
    });
  else if (o.type === 'circle')
    for (let k = 0; k < 5; k++) {
      let a = k * Math.PI * 2 / 5;
      pts.push({
        x: o.c.x + Math.cos(a) * o.r,
        y: o.c.y + Math.sin(a) * o.r
      })
    }
  else if (o.type === 'pline' && o.pts.length > 1) {
    for (let j = 1; j < o.pts.length; j++) {
      let a = o.pts[j - 1],
        b = o.pts[j];
      pts.push({
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2
      })
    }
  } else {
    log('DIVIDE: object type not supported yet');
    return
  }
  pts.forEach(pt => S.objects.push({
    type: 'point',
    p: pt,
    color: S.state.color,
    lw: 1
  }));
  S.selected.clear();
  for (let k = S.objects.length - pts.length; k < S.objects.length; k++) S.selected.add(k);
  log('DIVIDE done: nodes placed');
}
RI.divideAtPoint = divideAtPoint;
export function nearestEndpoint(o, p) {
  let pts = [];
  if (o.type === 'line') pts = [o.a, o.b];
  else if (o.pts && o.pts.length) pts = [o.pts[0], o.pts[o.pts.length - 1]];
  else return null;
  return pts.sort((a, b) => dist(a, p) - dist(b, p))[0];
}
export function blendAtPoint(p) {
  const C = window.__iCAD_COMMAND_INTERACTION_V05__;
  if (!C?.start || !C?.acceptPoint) {
    log('BLEND: formal command controller unavailable');
    return false
  }
  if (!C.state?.active || C.state?.session?.command !== 'BLEND') C.start('BLEND', 'legacy-toolbar-delegate');
  return C.acceptPoint(p, 'legacy-toolbar-delegate');
}
RI.blendAtPoint = blendAtPoint;

function copyProps(src, tgt) {
  const a = window.__iCAD_PROPERTIES_ADAPTER_V01__ || window.__iCAD_OBJECT_MANAGEMENT_V01__?.propertiesAdapter;
  if (!a?.copyBasic) {
    log('MATCHPROP: canonical PropertiesAdapter unavailable');
    return false
  }
  const r = a.copyBasic(src, tgt);
  if (!r.ok) log('MATCHPROP: ' + r.error);
  return !!r.ok
}
