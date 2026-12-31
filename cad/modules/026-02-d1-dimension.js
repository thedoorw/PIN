// 026-02 D1 dimension subsystem, QA, sysvars, registration, init.
// Split from 026-a1-text-annotation.js (statements 83-166 of A1 IIFE, order preserved).
import {
  __ICAD_CMD_PASS,
  __iCADRegisterCommandModule,
  activeEditObjects,
  arcData,
  arrowHead,
  cloneObj,
  ctx,
  dist,
  geometryTolerance,
  historyPrepare,
  log,
  mirrorPoint,
  objectColor,
  rotatePoint,
  scalePoint,
  scr,
  showHelpPanel
} from '../platform/core/core.js';
import {
  G,
  R,
  S
} from '../platform/core/state.js';
import {
  AX
} from './026-00-context.js';
import {
  A1_VERSION,
  a1,
  a1ApplyDimStyle,
  a1ApplyTextStyle,
  a1Associate,
  a1Clone,
  a1CurrentDim,
  a1DecodeText,
  a1DimProps,
  a1DimStyleCommand,
  a1DrawDimText,
  a1FormatNumber,
  a1MTextCommand,
  a1NormalizeDimStyle,
  a1NormalizeStyles,
  a1Num,
  a1ParseTables,
  a1TextEdit,
  a1TextProps,
  a1TextStyleCommand
} from './026-01-a1-styles-text-dxf.js';

/* iCAD Dimension Subsystem v0.1 — canonical annotation geometry on existing A1 lifecycle */
const D1_VERSION = 'iCAD Dimension Subsystem v0.1';
const D1_EPS = Math.max(typeof geometryTolerance === 'number' ? geometryTolerance : 1e-6, 1e-7);
const D1_G = window.__iCAD_CURVE_GEOMETRY_V05__;
if (S.state.dimAssoc == null) S.state.dimAssoc = 2;
if (S.state.dimContinueMode == null) S.state.dimContinueMode = 1;
if (!S.state.dimOrdinateDatum) S.state.dimOrdinateDatum = {
  x: 0,
  y: 0
};
const d1Runtime = {
  lastDimensionId: null,
  created: 0,
  synced: 0
};
const d1Clone = v => cloneObj(v);
const d1Pt = p => p && Number.isFinite(+p.x) && Number.isFinite(+p.y) ? {
  x: +p.x,
  y: +p.y
} : null;
const d1V = (a, b) => ({
  x: b.x - a.x,
  y: b.y - a.y
});
const d1Add = (a, b) => ({
  x: a.x + b.x,
  y: a.y + b.y
});
const d1Mul = (a, k) => ({
  x: a.x * k,
  y: a.y * k
});
const d1Dot = (a, b) => a.x * b.x + a.y * b.y;
const d1Len = v => Math.hypot(v.x, v.y);
const d1Unit = v => {
  const l = d1Len(v);
  return l > D1_EPS ? {
    x: v.x / l,
    y: v.y / l
  } : null
};
const d1Norm = a => {
  a %= Math.PI * 2;
  if (a < 0) a += Math.PI * 2;
  return a
};
const d1CCW = (a, b) => {
  a = d1Norm(a);
  b = d1Norm(b);
  let d = b - a;
  if (d < 0) d += Math.PI * 2;
  return d
};
const d1AngleWithin = (x, a, span) => d1CCW(a, x) <= span + 1e-9;

function d1Style(styleName) {
  a1NormalizeStyles();
  const s = S.dimStyles.items[styleName || S.dimStyles.current] || a1CurrentDim();
  const textSize = a1Num(s.textSize, 22, .1, 500);
  return {
    ...a1DimProps(s.name),
    baselineSpacing: a1Num(s.baselineSpacing, Math.max(textSize * 1.5, 3.75), 0, 100000),
    extOffset: a1Num(s.extOffset, Math.max(textSize * .08, .625), 0, 100000),
    extExtend: a1Num(s.extExtend, Math.max(textSize * .12, 1.25), 0, 100000),
    textGap: a1Num(s.textGap, 2, 0, 100000)
  }
}

function d1ObjectStore() {
  try {
    return typeof activeEditObjects === 'function' ? activeEditObjects() : S.objects
  } catch (_) {
    window.__iCAD_ERROR_CHANNEL_V1__?.report('026-02 d1ObjectStore 失敗，退回 model 物件', _);
    return S.objects
  }
}

function d1FindById(id) {
  const arr = d1ObjectStore();
  return id ? arr.find(o => o?.entityId === id) : null
}

function d1PointRef(p) {
  if (!p) return null;
  const arr = d1ObjectStore();
  G.v300EnsureStableIds(arr);
  const tol = Math.max(D1_EPS * 20, 1e-4);
  for (const o of arr) {
    if (!o?.entityId || o.type === 'dimension') continue;
    if (o.type === 'line') {
      if (dist(o.a, p) <= tol) return {
        entityId: o.entityId,
        pointRole: 'a'
      };
      if (dist(o.b, p) <= tol) return {
        entityId: o.entityId,
        pointRole: 'b'
      }
    }
    if ((o.type === 'pline' || o.type === 'polygon') && Array.isArray(o.pts)) {
      for (let i = 0; i < o.pts.length; i++)
        if (dist(o.pts[i], p) <= tol) return {
          entityId: o.entityId,
          pointRole: 'vertex',
          index: i
        }
    }
    if (o.type === 'circle' && dist(o.c, p) <= tol) return {
      entityId: o.entityId,
      pointRole: 'center'
    };
    if (o.type === 'arc') {
      if (dist(o.a, p) <= tol) return {
        entityId: o.entityId,
        pointRole: 'a'
      };
      if (dist(o.b, p) <= tol) return {
        entityId: o.entityId,
        pointRole: 'b'
      };
      const ad = arcData(o);
      if (ad && dist(ad.c, p) <= tol) return {
        entityId: o.entityId,
        pointRole: 'center'
      }
    }
    if (o.type === 'rect') {
      const pts = [
        ['a', o.a],
        ['b', o.b],
        ['tr', {
          x: o.b.x,
          y: o.a.y
        }],
        ['bl', {
          x: o.a.x,
          y: o.b.y
        }]
      ];
      for (const [role, q] of pts)
        if (dist(q, p) <= tol) return {
          entityId: o.entityId,
          pointRole: role
        }
    }
  }
  return null
}

function d1ResolvePointRef(ref) {
  const o = d1FindById(ref?.entityId);
  if (!o) return null;
  const r = ref.pointRole;
  if (r === 'a' || r === 'b' || r === 'c' || r === 'p') return d1Pt(o[r]);
  if (r === 'center') {
    if (o.type === 'circle') return d1Pt(o.c);
    if (o.type === 'arc') return d1Pt(arcData(o)?.c)
  }
  if (r === 'vertex' && Array.isArray(o.pts) && Number.isInteger(ref.index)) return d1Pt(o.pts[ref.index]);
  if (o.type === 'rect') {
    if (r === 'tr') return {
      x: o.b.x,
      y: o.a.y
    };
    if (r === 'bl') return {
      x: o.a.x,
      y: o.b.y
    }
  }
  return null
}

function d1EntityRef(o, kind, role = 'source') {
  if (!o) return null;
  G.v300EnsureStableIds(d1ObjectStore());
  return {
    entityId: o.entityId,
    kind,
    role
  }
}

function d1CenterMark(src, opts = {}) {
  if (!src || !['circle', 'arc'].includes(src.type)) return null;
  const ad = src.type === 'arc' ? arcData(src) : null,
    c = src.type === 'circle' ? src.c : ad?.c,
    r = src.type === 'circle' ? src.r : ad?.r;
  if (!c || !(r > D1_EPS)) return null;
  G.v300EnsureStableIds(d1ObjectStore());
  const ref = d1EntityRef(src, 'centerMark');
  return R.applyDefaults({
    type: 'centermark',
    centerMarkVersion: 'D1',
    sourceEntityId: src.entityId,
    references: [ref],
    associative: opts.associative !== false,
    assocStatus: 'ok',
    c: d1Pt(c),
    r: Number(r),
    layer: opts.layer || S.layers.current,
    color: opts.color ?? S.state.color,
    lw: opts.lw ?? S.state.lw,
    linetype: opts.linetype ?? S.state.linetype
  })
}

function d1RecomputeCenterMark(o, syncRef = true) {
  if (!o || o.type !== 'centermark' || o.centerMarkVersion !== 'D1') return o;
  if (!syncRef || o.associative === false) return o;
  const id = o.sourceEntityId || o.references?.find(r => r?.kind === 'centerMark')?.entityId,
    src = d1FindById(id);
  if (!src || !['circle', 'arc'].includes(src.type)) {
    o.assocStatus = 'missing';
    return o
  }
  const ad = src.type === 'arc' ? arcData(src) : null,
    c = src.type === 'circle' ? src.c : ad?.c,
    r = src.type === 'circle' ? src.r : ad?.r;
  if (!c || !(r > D1_EPS)) {
    o.assocStatus = 'missing';
    return o
  }
  o.sourceEntityId = src.entityId;
  o.c = d1Pt(c);
  o.r = Number(r);
  o.assocStatus = 'ok';
  return o
}

function d1Base(kind, definition = {}, opts = {}) {
  const style = d1Style(opts.dimStyle);
  const o = R.applyDefaults({
    type: 'dimension',
    dim: kind,
    dimensionVersion: 'D1',
    definition: d1Clone(definition),
    dimStyle: style.dimStyle,
    ...style,
    text: opts.text ?? '',
    textOverride: opts.textOverride ?? '',
    textPosition: d1Pt(opts.textPosition),
    textAngle: opts.textAngle !== null && opts.textAngle !== undefined && Number.isFinite(+opts.textAngle) ? +opts.textAngle : null,
    associative: opts.associative ?? Number(S.state.dimAssoc) === 2,
    references: d1Clone(opts.references || []),
    assocStatus: 'ok',
    chainRole: opts.chainRole || '',
    chainBaseId: opts.chainBaseId || null,
    baselineIndex: opts.baselineIndex || 0,
    layer: opts.layer || S.layers.current
  });
  d1Recompute(o, false);
  return o
}

function d1Linear(p1, p2, location, opts = {}) {
  if (!p1 || !p2 || dist(p1, p2) <= D1_EPS) return null;
  const axis = String(opts.axis || 'AUTO').toUpperCase();
  let rotation = Number(opts.rotation);
  if (axis === 'H') rotation = 0;
  else if (axis === 'V') rotation = Math.PI / 2;
  else if (!Number.isFinite(rotation)) {
    const loc = d1Pt(location),
      m = {
        x: (p1.x + p2.x) / 2,
        y: (p1.y + p2.y) / 2
      };
    if (loc) {
      const dx = Math.abs(loc.x - m.x),
        dy = Math.abs(loc.y - m.y);
      rotation = dy >= dx ? 0 : Math.PI / 2
    } else {
      const d = d1V(p1, p2);
      rotation = Math.abs(d.x) >= Math.abs(d.y) ? 0 : Math.PI / 2
    }
  }
  const refs = opts.references || [d1PointRef(p1), d1PointRef(p2)].filter(Boolean).map((r, i) => ({
    ...r,
    role: i ? 'p2' : 'p1'
  }));
  return d1Base('linear', {
    p1: d1Pt(p1),
    p2: d1Pt(p2),
    location: d1Pt(location || p2),
    rotation
  }, {
    ...opts,
    references: refs
  })
}

function d1Aligned(p1, p2, location, opts = {}) {
  if (!p1 || !p2 || dist(p1, p2) <= D1_EPS) return null;
  const refs = opts.references || [d1PointRef(p1), d1PointRef(p2)].filter(Boolean).map((r, i) => ({
    ...r,
    role: i ? 'p2' : 'p1'
  }));
  return d1Base('aligned', {
    p1: d1Pt(p1),
    p2: d1Pt(p2),
    location: d1Pt(location || p2)
  }, {
    ...opts,
    references: refs
  })
}

function d1LineIntersection(a, b) {
  const r = d1V(a.a, a.b),
    s = d1V(b.a, b.b),
    den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) <= D1_EPS) return null;
  const q = d1V(a.a, b.a),
    t = (q.x * s.y - q.y * s.x) / den;
  return {
    x: a.a.x + r.x * t,
    y: a.a.y + r.y * t
  }
}

function d1LineRayPoint(line, vertex, pick) {
  const ds = [line.a, line.b].map(p => ({
    p,
    d: dist(p, pick || vertex)
  })).sort((x, y) => x.d - y.d);
  let p = ds[0].p;
  if (dist(p, vertex) <= D1_EPS) p = ds[1]?.p || p;
  return d1Pt(p)
}

function d1AngularLines(line1, line2, pick1, pick2, location, opts = {}) {
  const s1 = d1AngularLineSource(line1, pick1, 'line1'),
    s2 = d1AngularLineSource(line2, pick2, 'line2');
  if (!s1 || !s2) return null;
  const v = d1LineIntersection(s1.geom, s2.geom);
  if (!v) return null;
  const p1 = d1LineRayPoint(s1.geom, v, pick1),
    p2 = d1LineRayPoint(s2.geom, v, pick2);
  if (!p1 || !p2) return null;
  const refs = opts.references || [s1.ref, s2.ref].filter(Boolean);
  return d1Base('angle', {
    mode: 'two-lines',
    forceMinor: true,
    vertex: v,
    p1,
    p2,
    location: d1Pt(location || d1Add(v, {
      x: 20,
      y: 20
    })),
    pick1: d1Pt(pick1),
    pick2: d1Pt(pick2)
  }, {
    ...opts,
    references: refs
  })
}

function d1Angular3(vertex, p1, p2, location, opts = {}) {
  if (!vertex || !p1 || !p2 || dist(vertex, p1) <= D1_EPS || dist(vertex, p2) <= D1_EPS) return null;
  return d1Base('angle', {
    mode: 'three-point',
    vertex: d1Pt(vertex),
    p1: d1Pt(p1),
    p2: d1Pt(p2),
    location: d1Pt(location || p1)
  }, opts)
}

function d1AngularArc(src, location, opts = {}) {
  let geom = null,
    ref = null;
  if (src?.type === 'arc') {
    geom = src;
    ref = d1EntityRef(src, 'angularArc')
  } else if (['pline', 'polygon'].includes(src?.type)) {
    const row = d1NearestTypedSegment(src, opts.pickPoint || location, ['arc']);
    if (row) {
      geom = row.seg;
      ref = {
        ...d1EntityRef(src, 'angularArcSegment'),
        segmentIndex: row.index
      }
    }
  }
  if (!geom) return null;
  const ad = arcData(geom);
  if (!ad) return null;
  const refs = opts.references || [ref].filter(Boolean),
    common = /** @type {any} */ ({
      ...opts
    });
  delete common.pickPoint;
  return d1Base('angle', {
    mode: 'arc',
    vertex: d1Pt(ad.c),
    p1: d1Pt(geom.a),
    p2: d1Pt(geom.b),
    location: d1Pt(location || geom.m)
  }, {
    ...common,
    references: refs
  })
}

function d1AngularCircle(src, pick, second, location, opts = {}) {
  if (src?.type !== 'circle' || !second) return null;
  const first = D1_G?.closestPoint?.(src, pick)?.q || {
    x: src.c.x + src.r,
    y: src.c.y
  };
  const refs = opts.references || [d1EntityRef(src, 'angularCircle')].filter(Boolean);
  return d1Base('angle', {
    mode: 'circle',
    vertex: d1Pt(src.c),
    p1: d1Pt(first),
    p2: d1Pt(second),
    location: d1Pt(location || second)
  }, {
    ...opts,
    references: refs
  })
}

function d1Radial(kind, src, location, opts = {}) {
  if (!['radius', 'diameter'].includes(kind) || !src) return null;
  let geom = src,
    ref = null;
  if (['pline', 'polygon'].includes(src.type)) {
    const row = d1NearestTypedSegment(src, opts.pickPoint || location, ['arc']);
    if (!row) return null;
    geom = row.seg;
    ref = {
      ...d1EntityRef(src, kind + 'Segment'),
      segmentIndex: row.index
    }
  } else if (!['circle', 'arc'].includes(src.type)) return null;
  const ad = geom.type === 'arc' ? arcData(geom) : null,
    c = geom.type === 'circle' ? geom.c : ad?.c,
    r = geom.type === 'circle' ? geom.r : ad?.r;
  if (!c || !(r > D1_EPS)) return null;
  if (!ref) ref = d1EntityRef(src, kind);
  const refs = opts.references || [ref].filter(Boolean),
    definition = {
      sourceType: src.type,
      center: d1Pt(c),
      radius: r,
      location: d1Pt(location || {
        x: c.x + r,
        y: c.y
      })
    };
  if (geom.type === 'arc') {
    definition.arcStart = d1Pt(geom.a);
    definition.arcMid = d1Pt(geom.m);
    definition.arcEnd = d1Pt(geom.b)
  }
  const common = /** @type {any} */ ({
    ...opts
  });
  delete common.pickPoint;
  return d1Base(kind, definition, {
    ...common,
    references: refs
  })
}

function d1ArcLength(src, location, opts = {}) {
  if (src?.type !== 'arc') return null;
  const ad = arcData(src);
  if (!ad) return null;
  const refs = opts.references || [d1EntityRef(src, 'arcLength')].filter(Boolean);
  return d1Base('arcLength', {
    center: d1Pt(ad.c),
    radius: ad.r,
    startPoint: d1Pt(src.a),
    endPoint: d1Pt(src.b),
    midPoint: d1Pt(src.m),
    location: d1Pt(location || src.m),
    ccw: !!ad.ccw
  }, {
    ...opts,
    references: refs
  })
}

function d1Ordinate(feature, leaderEnd, axis = 'AUTO', opts = {}) {
  if (!feature || !leaderEnd) return null;
  axis = String(axis || 'AUTO').toUpperCase();
  if (axis === 'AUTO') axis = Math.abs(leaderEnd.y - feature.y) > Math.abs(leaderEnd.x - feature.x) ? 'X' : 'Y';
  if (!['X', 'Y'].includes(axis)) return null;
  const datum = d1Pt(opts.datum || S.state.dimOrdinateDatum || {
    x: 0,
    y: 0
  });
  const ref = d1PointRef(feature),
    refs = opts.references || (ref ? [{
      ...ref,
      role: 'feature'
    }] : []);
  return d1Base('ordinate', {
    feature: d1Pt(feature),
    leaderEnd: d1Pt(leaderEnd),
    axis,
    datum
  }, {
    ...opts,
    references: refs
  })
}

function d1LinearSegments(src) {
  if (!src || !['pline', 'polygon'].includes(src.type)) return [];
  if (Array.isArray(src.plineSegments) && src.plineSegments.length) return src.plineSegments.map((seg, index) => ({
    seg,
    index
  }));
  const pts = Array.isArray(src.pts) ? src.pts : [],
    out = [];
  for (let i = 0; i + 1 < pts.length; i++)
    if (dist(pts[i], pts[i + 1]) > D1_EPS) out.push({
      seg: {
        type: 'line',
        kind: 'LINE',
        a: pts[i],
        b: pts[i + 1]
      },
      index: i
    });
  const closed = !!src.closed || src.type === 'polygon';
  if (closed && pts.length > 2 && dist(pts.at(-1), pts[0]) > D1_EPS) out.push({
    seg: {
      type: 'line',
      kind: 'LINE',
      a: pts.at(-1),
      b: pts[0]
    },
    index: pts.length - 1
  });
  return out
}

function d1NearestLinearSegment(src, pick) {
  const rows = d1LinearSegments(src);
  if (!rows.length) return null;
  let best = null,
    bd = Infinity;
  for (const row of rows) {
    const q = D1_G?.closestPoint?.(row.seg, pick)?.q || row.seg.a,
      d = dist(q, pick);
    if (d < bd) {
      bd = d;
      best = row
    }
  }
  return best
}

function d1SegmentType(seg) {
  const t = String(seg?.type || seg?.kind || '').toLowerCase();
  return t === 'arc' ? 'arc' : t === 'line' ? 'line' : ''
}

function d1NearestTypedSegment(src, pick, types = ['line', 'arc']) {
  const allow = new Set(types.map(x => String(x).toLowerCase())),
    rows = d1LinearSegments(src);
  let best = null,
    bd = Infinity;
  for (const row of rows) {
    if (!allow.has(d1SegmentType(row.seg))) continue;
    const q = D1_G?.closestPoint?.(row.seg, pick)?.q || row.seg.a,
      d = dist(q, pick);
    if (d < bd) {
      bd = d;
      best = row
    }
  }
  return best
}

function d1AngularLineSource(src, pick, role) {
  if (src?.type === 'line') return {
    geom: src,
    ref: d1EntityRef(src, 'angularLine', role)
  };
  if (!['pline', 'polygon'].includes(src?.type)) return null;
  const row = d1NearestTypedSegment(src, pick, ['line']);
  if (!row) return null;
  return {
    geom: {
      type: 'line',
      a: d1Pt(row.seg.a),
      b: d1Pt(row.seg.b)
    },
    ref: {
      ...d1EntityRef(src, 'angularLineSegment', role),
      segmentIndex: row.index
    }
  }
}

function d1AngularLineFromRef(ref) {
  const src = d1FindById(ref?.entityId);
  if (ref?.kind === 'angularLine' && src?.type === 'line') return src;
  if (ref?.kind === 'angularLineSegment' && ['pline', 'polygon'].includes(src?.type)) {
    const row = d1LinearSegments(src).find(x => x.index === ref.segmentIndex);
    if (row && d1SegmentType(row.seg) === 'line') return {
      type: 'line',
      a: d1Pt(row.seg.a),
      b: d1Pt(row.seg.b)
    }
  }
  return null
}

function d1ArcSegmentFromRef(ref) {
  const src = d1FindById(ref?.entityId);
  if (!['pline', 'polygon'].includes(src?.type)) return null;
  const row = d1LinearSegments(src).find(x => x.index === ref.segmentIndex);
  return row && d1SegmentType(row.seg) === 'arc' ? row.seg : null
}

function d1CircleDiameter(src, pick) {
  if (src?.type !== 'circle' || !(src.r > D1_EPS)) return null;
  const raw = d1V(src.c, pick || {
      x: src.c.x + src.r,
      y: src.c.y
    }),
    u = d1Unit(raw) || {
      x: 1,
      y: 0
    };
  return {
    p1: {
      x: src.c.x + u.x * src.r,
      y: src.c.y + u.y * src.r
    },
    p2: {
      x: src.c.x - u.x * src.r,
      y: src.c.y - u.y * src.r
    },
    angle: Math.atan2(u.y, u.x),
    axis: Math.abs(u.y) >= Math.abs(u.x) ? 'H' : 'V'
  }
}

function d1SourceObjectDimension(src, kind, location, opts = {}) {
  if (!src || !['linear', 'aligned'].includes(kind)) return null;
  const pick = d1Pt(opts.pickPoint) || d1Pt(location),
    common = /** @type {any} */ ({
      ...opts
    });
  delete common.pickPoint;
  let p1 = null,
    p2 = null,
    refs = [],
    axis = common.axis || 'AUTO';
  if (src.type === 'line' || src.type === 'arc') {
    p1 = d1Pt(src.a);
    p2 = d1Pt(src.b);
    refs = [{
      ...d1EntityRef(src, 'linearObject'),
      sourceType: src.type
    }]
  } else if (src.type === 'circle') {
    const d = d1CircleDiameter(src, pick);
    if (!d) return null;
    p1 = d.p1;
    p2 = d.p2;
    refs = [{
      ...d1EntityRef(src, 'linearCircle'),
      pickAngle: d.angle
    }];
    if (kind === 'linear' && String(axis).toUpperCase() === 'AUTO') axis = d.axis
  } else if (src.type === 'pline' || src.type === 'polygon') {
    const row = d1NearestLinearSegment(src, pick);
    if (!row) return null;
    p1 = d1Pt(row.seg.a);
    p2 = d1Pt(row.seg.b);
    refs = [{
      ...d1EntityRef(src, 'linearSegment'),
      segmentIndex: row.index,
      sourceType: row.seg.type || String(row.seg.kind || 'LINE').toLowerCase()
    }]
  }
  if (!p1 || !p2 || dist(p1, p2) <= D1_EPS) return null;
  const options = {
    ...common,
    references: refs
  };
  return kind === 'linear' ? d1Linear(p1, p2, location, {
    ...options,
    axis
  }) : d1Aligned(p1, p2, location, options)
}

function d1Recompute(o, syncRefs = true) {
  if (!o || o.type !== 'dimension') return o;
  R.applyDefaults(o);
  const d = o.definition || (o.definition = {});
  if (syncRefs && o.associative !== false && Array.isArray(o.references) && o.references.length) {
    let missing = false;
    const pointRefs = o.references.filter(r => ['p1', 'p2', 'feature'].includes(r.role));
    for (const r of pointRefs) {
      const p = d1ResolvePointRef(r);
      if (!p) {
        missing = true;
        continue
      }
      if (r.role === 'p1') d.p1 = p;
      else if (r.role === 'p2') d.p2 = p;
      else d.feature = p
    }
    const objRef = o.references.find(r => ['lineObject', 'linearObject', 'linearCircle', 'linearSegment'].includes(r.kind));
    if (objRef) {
      const s = d1FindById(objRef.entityId);
      if (objRef.kind === 'lineObject') {
        if (s?.type === 'line') {
          d.p1 = d1Pt(s.a);
          d.p2 = d1Pt(s.b)
        } else missing = true
      } else if (objRef.kind === 'linearObject') {
        if (s && ['line', 'arc'].includes(s.type)) {
          d.p1 = d1Pt(s.a);
          d.p2 = d1Pt(s.b)
        } else missing = true
      } else if (objRef.kind === 'linearCircle') {
        if (s?.type === 'circle') {
          const a = Number(objRef.pickAngle) || 0;
          d.p1 = {
            x: s.c.x + Math.cos(a) * s.r,
            y: s.c.y + Math.sin(a) * s.r
          };
          d.p2 = {
            x: s.c.x - Math.cos(a) * s.r,
            y: s.c.y - Math.sin(a) * s.r
          }
        } else missing = true
      } else if (objRef.kind === 'linearSegment') {
        const row = d1LinearSegments(s).find(x => x.index === objRef.segmentIndex);
        if (row) {
          d.p1 = d1Pt(row.seg.a);
          d.p2 = d1Pt(row.seg.b)
        } else missing = true
      }
    }
    const l1 = o.references.find(r => r.role === 'line1'),
      l2 = o.references.find(r => r.role === 'line2');
    if (l1 && l2) {
      const a = d1AngularLineFromRef(l1),
        b = d1AngularLineFromRef(l2);
      if (a && b) {
        const v = d1LineIntersection(a, b);
        if (v) {
          d.vertex = v;
          d.p1 = d1LineRayPoint(a, v, d.pick1);
          d.p2 = d1LineRayPoint(b, v, d.pick2)
        } else missing = true
      } else missing = true
    }
    const ar = o.references.find(r => ['angularArc', 'angularArcSegment', 'angularCircle', 'radius', 'diameter', 'radiusSegment', 'diameterSegment', 'arcLength'].includes(r.kind));
    if (ar) {
      const s = d1FindById(ar.entityId),
        seg = /Segment$/.test(ar.kind) ? d1ArcSegmentFromRef(ar) : null,
        target = seg || s;
      if (!target) missing = true;
      else if ((ar.kind === 'angularArc' || ar.kind === 'angularArcSegment') && target.type === 'arc') {
        const ad = arcData(target);
        if (ad) {
          d.vertex = d1Pt(ad.c);
          d.p1 = d1Pt(target.a);
          d.p2 = d1Pt(target.b)
        } else missing = true
      } else if (ar.kind === 'angularCircle' && s?.type === 'circle') {
        d.vertex = d1Pt(s.c);
        const a = Math.atan2((d.p1?.y ?? s.c.y) - s.c.y, (d.p1?.x ?? s.c.x + s.r) - s.c.x);
        d.p1 = {
          x: s.c.x + Math.cos(a) * s.r,
          y: s.c.y + Math.sin(a) * s.r
        }
      } else if (['radius', 'diameter', 'radiusSegment', 'diameterSegment'].includes(ar.kind) && ['circle', 'arc'].includes(target.type)) {
        const ad = target.type === 'arc' ? arcData(target) : null,
          c = target.type === 'circle' ? target.c : ad?.c,
          r = target.type === 'circle' ? target.r : ad?.r;
        if (c && r) {
          d.center = d1Pt(c);
          d.radius = r;
          if (target.type === 'arc') {
            d.arcStart = d1Pt(target.a);
            d.arcMid = d1Pt(target.m);
            d.arcEnd = d1Pt(target.b)
          } else {
            delete d.arcStart;
            delete d.arcMid;
            delete d.arcEnd
          }
        } else missing = true
      } else if (ar.kind === 'arcLength' && s?.type === 'arc') {
        const ad = arcData(s);
        if (ad) {
          d.center = d1Pt(ad.c);
          d.radius = ad.r;
          d.startPoint = d1Pt(s.a);
          d.endPoint = d1Pt(s.b);
          d.midPoint = d1Pt(s.m);
          d.ccw = !!ad.ccw
        } else missing = true
      } else missing = true
    }
    o.assocStatus = missing ? 'missing' : 'ok';
  }
  if (o.dim === 'linear') {
    const p1 = d.p1 || o.a,
      p2 = d.p2 || o.b,
      loc = d.location || o.p || p2,
      rot = Number.isFinite(+d.rotation) ? +d.rotation : (o.axis === 'V' ? Math.PI / 2 : 0);
    if (p1 && p2) {
      o.a = d1Pt(p1);
      o.b = d1Pt(p2);
      o.p = d1Pt(loc);
      o.axis = Math.abs(Math.sin(rot)) > Math.abs(Math.cos(rot)) ? 'V' : 'H';
      o.rotation = rot;
      const u = {
        x: Math.cos(rot),
        y: Math.sin(rot)
      };
      o.measurement = Math.abs(d1Dot(d1V(p1, p2), u))
    }
  } else if (o.dim === 'aligned') {
    const p1 = d.p1 || o.a,
      p2 = d.p2 || o.b,
      loc = d.location || o.p || p2;
    if (p1 && p2) {
      o.a = d1Pt(p1);
      o.b = d1Pt(p2);
      o.p = d1Pt(loc);
      o.measurement = dist(p1, p2)
    }
  } else if (o.dim === 'angle') {
    const v = d.vertex || o.v,
      p1 = d.p1 || o.a,
      p2 = d.p2 || o.b,
      loc = d.location || o.p || p1;
    if (v && p1 && p2) {
      o.v = d1Pt(v);
      o.a = d1Pt(p1);
      o.b = d1Pt(p2);
      o.p = d1Pt(loc);
      const aa = Math.atan2(p1.y - v.y, p1.x - v.x),
        bb = Math.atan2(p2.y - v.y, p2.x - v.x),
        la = Math.atan2(loc.y - v.y, loc.x - v.x),
        ccw = d1CCW(aa, bb);
      o.angularStart = aa;
      if (d.mode === 'two-lines' || d.forceMinor) {
        const cw = Math.PI * 2 - ccw;
        o.angularCCW = ccw <= cw;
        o.angularSpan = Math.min(ccw, cw)
      } else {
        const useCCW = d1AngleWithin(la, aa, ccw);
        o.angularSpan = useCCW ? ccw : (Math.PI * 2 - ccw);
        o.angularCCW = useCCW
      }
      o.measurement = o.angularSpan * 180 / Math.PI
    }
  } else if (o.dim === 'radius' || o.dim === 'diameter') {
    const c = d.center || o.c,
      r = Number(d.radius ?? o.r),
      loc = d.location || o.p;
    if (c && r > D1_EPS) {
      o.c = d1Pt(c);
      o.r = r;
      o.p = d1Pt(loc || {
        x: c.x + r,
        y: c.y
      });
      o.measurement = o.dim === 'diameter' ? 2 * r : r
    }
  } else if (o.dim === 'arcLength') {
    const c = d.center,
      r = Number(d.radius),
      a = d.startPoint,
      b = d.endPoint,
      m = d.midPoint,
      loc = d.location || m;
    if (c && r > D1_EPS && a && b) {
      o.c = d1Pt(c);
      o.a = d1Pt(a);
      o.b = d1Pt(b);
      o.m = d1Pt(m);
      o.p = d1Pt(loc);
      const ad = arcData({
        type: 'arc',
        a: o.a,
        m: o.m || {
          x: c.x + r,
          y: c.y
        },
        b: o.b
      });
      let span = ad ? Math.abs(ad.ba - ad.aa) : d1CCW(Math.atan2(a.y - c.y, a.x - c.x), Math.atan2(b.y - c.y, b.x - c.x));
      if (ad) {
        if (ad.ccw && span < 0) span += Math.PI * 2;
        if (!ad.ccw && span > 0) span = 2 * Math.PI - span;
        span = Math.abs(span)
      }
      o.arcSpan = span;
      o.measurement = r * span
    }
  } else if (o.dim === 'ordinate') {
    const f = d.feature || o.a,
      l = d.leaderEnd || o.p,
      datum = d.datum || S.state.dimOrdinateDatum || {
        x: 0,
        y: 0
      };
    if (f && l) {
      o.a = d1Pt(f);
      o.p = d1Pt(l);
      o.ordinateAxis = d.axis || 'X';
      o.datum = d1Pt(datum);
      o.measurement = o.ordinateAxis === 'X' ? f.x - datum.x : f.y - datum.y
    }
  }
  return o
}

function d1Measurement(o) {
  d1Recompute(o, true);
  return Number(o?.measurement) || 0
}
const d1OldDimLabel = AX.a1DimLabel;
AX.a1DimLabel = function (o) {
  if (!o || o.type !== 'dimension') return d1OldDimLabel(o);
  d1Recompute(o, true);
  if (o.textOverride) return a1DecodeText(o.textOverride).replace(/<>/g, a1FormatNumber(o.measurement * (o.dimScale || 1), o));
  if (o.text) return a1DecodeText(o.text);
  const v = o.measurement * (o.dimScale || 1);
  if (o.dim === 'angle') return `${a1FormatNumber(v,o)}°`;
  if (o.dim === 'radius') return `R${a1FormatNumber(v,o)}`;
  if (o.dim === 'diameter') return `Ø${a1FormatNumber(v,o)}`;
  if (o.dim === 'arcLength') return `⌒${a1FormatNumber(v,o)}`;
  return a1FormatNumber(v, o)
};

function d1ArrowArc(tip, center, ccw, atStart, arrow) {
  const a = Math.atan2(tip.y - center.y, tip.x - center.x),
    sign = (ccw ? 1 : -1) * (atStart ? -1 : 1),
    q = {
      x: tip.x + Math.cos(a + sign * Math.PI / 2) * Math.max(arrow / S.view.s, 1),
      y: tip.y + Math.sin(a + sign * Math.PI / 2) * Math.max(arrow / S.view.s, 1)
    };
  arrowHead(ctx, scr(tip), scr(q), arrow)
}

function d1DrawExtension(origin, end, o) {
  const st = d1Style(o.dimStyle),
    v = d1Unit(d1V(origin, end));
  if (!v) return;
  const a = d1Add(origin, d1Mul(v, st.extOffset)),
    b = d1Add(end, d1Mul(v, st.extExtend)),
    A = scr(a),
    B = scr(b);
  ctx.moveTo(A.x, A.y);
  ctx.lineTo(B.x, B.y)
}

function d1DrawRadialArcExtension(o, c, r, u) {
  const d = o?.definition;
  if (!d?.arcStart || !d?.arcMid || !d?.arcEnd) return;
  const ad = arcData({
    type: 'arc',
    a: d.arcStart,
    m: d.arcMid,
    b: d.arcEnd
  });
  if (!ad) return;
  const ang = Math.atan2(u.y, u.x),
    span = ad.ccw ? d1CCW(ad.aa, ad.ba) : d1CCW(ad.ba, ad.aa),
    inside = ad.ccw ? d1AngleWithin(ang, ad.aa, span) : d1AngleWithin(ang, ad.ba, span);
  if (inside) return;
  const signed = (from, to) => {
      let q = d1Norm(to) - d1Norm(from);
      if (q > Math.PI) q -= Math.PI * 2;
      if (q < -Math.PI) q += Math.PI * 2;
      return q
    },
    dA = signed(ad.aa, ang),
    dB = signed(ad.ba, ang),
    start = Math.abs(dA) <= Math.abs(dB) ? ad.aa : ad.ba,
    delta = Math.abs(dA) <= Math.abs(dB) ? dA : dB,
    C = scr(c);
  ctx.beginPath();
  ctx.arc(C.x, C.y, r * S.view.s, start, start + delta, delta < 0);
  ctx.stroke()
}

function d1Draw(o, hi = false) {
  d1Recompute(o, true);
  const col = hi ? '#66aeea' : objectColor(o),
    lw = Math.max(.5, R.resolveLineweight(o) * S.view.s),
    sz = (o.size || 22) * S.view.s,
    arrow = Math.max(2, (o.arrowSize || 6) * S.view.s),
    gap = (o.textGap || 2) * S.view.s,
    label = AX.a1DimLabel(o);
  ctx.save();
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = lw;
  ctx.setLineDash([]);
  if (o.dim === 'linear' || o.dim === 'aligned') {
    const a = o.a,
      b = o.b,
      p = o.p || b;
    let u, n, A0, B0;
    if (o.dim === 'aligned') {
      u = d1Unit(d1V(a, b));
      if (!u) {
        ctx.restore();
        return
      }
      n = {
        x: -u.y,
        y: u.x
      };
      const off = d1Dot(d1V(a, p), n);
      A0 = d1Add(a, d1Mul(n, off));
      B0 = d1Add(b, d1Mul(n, off))
    } else {
      const rot = Number.isFinite(o.rotation) ? o.rotation : (o.axis === 'V' ? Math.PI / 2 : 0);
      u = {
        x: Math.cos(rot),
        y: Math.sin(rot)
      };
      n = {
        x: -u.y,
        y: u.x
      };
      A0 = d1Add(a, d1Mul(n, d1Dot(d1V(a, p), n)));
      B0 = d1Add(b, d1Mul(n, d1Dot(d1V(b, p), n)))
    }
    const A = scr(A0),
      B = scr(B0);
    ctx.beginPath();
    d1DrawExtension(a, A0, o);
    d1DrawExtension(b, B0, o);
    ctx.moveTo(A.x, A.y);
    ctx.lineTo(B.x, B.y);
    ctx.stroke();
    arrowHead(ctx, A, B, arrow);
    arrowHead(ctx, B, A, arrow);
    const tp = o.textPosition ? scr(o.textPosition) : {
        x: (A.x + B.x) / 2 + n.x * (sz * .55 + gap),
        y: (A.y + B.y) / 2 + n.y * (sz * .55 + gap)
      },
      ta = Number.isFinite(o.textAngle) ? o.textAngle : Math.atan2(B.y - A.y, B.x - A.x);
    a1DrawDimText(label, tp, o, ta)
  } else if (o.dim === 'angle') {
    const v = o.v,
      a = o.a,
      b = o.b,
      p = o.p || a,
      r = Math.max(8, dist(v, p)),
      start = o.angularStart ?? Math.atan2(a.y - v.y, a.x - v.x),
      span = Math.max(1e-9, o.angularSpan || d1CCW(start, Math.atan2(b.y - v.y, b.x - v.x))),
      ccw = o.angularCCW !== false,
      end = ccw ? start + span : start - span,
      A = {
        x: v.x + Math.cos(start) * r,
        y: v.y + Math.sin(start) * r
      },
      B = {
        x: v.x + Math.cos(end) * r,
        y: v.y + Math.sin(end) * r
      };
    ctx.beginPath();
    d1DrawExtension(a, A, o);
    d1DrawExtension(b, B, o);
    const V = scr(v);
    ctx.arc(V.x, V.y, r * S.view.s, start, end, !ccw);
    ctx.stroke();
    d1ArrowArc(A, v, ccw, true, arrow);
    d1ArrowArc(B, v, ccw, false, arrow);
    const mid = ccw ? start + span / 2 : start - span / 2,
      tp = o.textPosition ? scr(o.textPosition) : {
        x: V.x + Math.cos(mid) * (r * S.view.s + sz * .8 + gap),
        y: V.y + Math.sin(mid) * (r * S.view.s + sz * .8 + gap)
      };
    a1DrawDimText(label, tp, o, Number.isFinite(o.textAngle) ? o.textAngle : 0)
  } else if (o.dim === 'radius' || o.dim === 'diameter') {
    const c = o.c,
      r = o.r,
      loc = o.p || {
        x: c.x + r,
        y: c.y
      },
      u = d1Unit(d1V(c, loc)) || {
        x: 1,
        y: 0
      },
      ta = Number.isFinite(o.textAngle) ? o.textAngle : 0;
    d1DrawRadialArcExtension(o, c, r, u);
    if (o.dim === 'radius') {
      const edge = d1Add(c, d1Mul(u, r)),
        C = scr(c),
        E = scr(edge);
      ctx.beginPath();
      ctx.moveTo(C.x, C.y);
      ctx.lineTo(E.x, E.y);
      ctx.stroke();
      arrowHead(ctx, E, C, arrow);
      const tp = o.textPosition ? scr(o.textPosition) : scr(d1Add(edge, d1Mul(u, Math.max(8, (o.size || 22) * .7))));
      a1DrawDimText(label, tp, o, ta, 'left')
    } else {
      const e1 = d1Add(c, d1Mul(u, -r)),
        e2 = d1Add(c, d1Mul(u, r)),
        E1 = scr(e1),
        E2 = scr(e2);
      ctx.beginPath();
      ctx.moveTo(E1.x, E1.y);
      ctx.lineTo(E2.x, E2.y);
      ctx.stroke();
      arrowHead(ctx, E1, E2, arrow);
      arrowHead(ctx, E2, E1, arrow);
      const tp = o.textPosition ? scr(o.textPosition) : scr(d1Add(e2, d1Mul(u, Math.max(8, (o.size || 22) * .7))));
      a1DrawDimText(label, tp, o, ta, 'left')
    }
  } else if (o.dim === 'arcLength') {
    const c = o.c,
      r = o.r || o.definition?.radius,
      a = o.a,
      b = o.b,
      loc = o.p || o.m,
      ra = Math.max(D1_EPS, dist(c, loc)),
      aa = Math.atan2(a.y - c.y, a.x - c.x),
      bb = Math.atan2(b.y - c.y, b.x - c.x),
      ad = arcData({
        type: 'arc',
        a: o.a,
        m: o.m || o.definition?.midPoint,
        b: o.b
      });
    let ccw = ad ? !!ad.ccw : true,
      span = ad ? Math.abs(ad.ba - ad.aa) : d1CCW(aa, bb);
    if (span > Math.PI * 2) span %= Math.PI * 2;
    const end = ccw ? aa + span : aa - span,
      A = {
        x: c.x + Math.cos(aa) * ra,
        y: c.y + Math.sin(aa) * ra
      },
      B = {
        x: c.x + Math.cos(end) * ra,
        y: c.y + Math.sin(end) * ra
      };
    ctx.beginPath();
    d1DrawExtension(a, A, o);
    d1DrawExtension(b, B, o);
    const C = scr(c);
    ctx.arc(C.x, C.y, ra * S.view.s, aa, end, !ccw);
    ctx.stroke();
    d1ArrowArc(A, c, ccw, true, arrow);
    d1ArrowArc(B, c, ccw, false, arrow);
    const mid = ccw ? aa + span / 2 : aa - span / 2,
      tp = o.textPosition ? scr(o.textPosition) : {
        x: C.x + Math.cos(mid) * (ra * S.view.s + sz * .7 + gap),
        y: C.y + Math.sin(mid) * (ra * S.view.s + sz * .7 + gap)
      };
    a1DrawDimText(label, tp, o)
  } else if (o.dim === 'ordinate') {
    const f = o.a,
      l = o.p,
      axis = o.ordinateAxis || 'X',
      elbow = axis === 'X' ? {
        x: f.x,
        y: l.y
      } : {
        x: l.x,
        y: f.y
      },
      F = scr(f),
      E = scr(elbow),
      L = scr(l);
    ctx.beginPath();
    ctx.moveTo(F.x, F.y);
    ctx.lineTo(E.x, E.y);
    ctx.lineTo(L.x, L.y);
    ctx.stroke();
    arrowHead(ctx, F, E, arrow);
    const tp = o.textPosition ? scr(o.textPosition) : {
      x: L.x + (axis === 'X' ? sz * .3 : 0),
      y: L.y - (axis === 'Y' ? sz * .3 : sz * .25)
    };
    a1DrawDimText(label, tp, o, 0, axis === 'X' ? 'left' : 'center')
  }
  ctx.restore()
}
R.drawDimensionObject = function (o, hi = false) {
  return d1Draw(o, hi)
};
const d1BBoxBase = R.dimensionBBox;
R.dimensionBBox = function (o) {
  if (o?.type !== 'dimension') return d1BBoxBase(o);
  d1Recompute(o, true);
  const pts = [];
  ['a', 'b', 'p', 'c', 'v', 'm', 'textPosition'].forEach(k => {
    if (d1Pt(o[k])) pts.push(o[k])
  });
  if (o.definition) {
    for (const k of ['p1', 'p2', 'location', 'vertex', 'feature', 'leaderEnd', 'datum', 'startPoint', 'endPoint', 'midPoint', 'center'])
      if (d1Pt(o.definition[k])) pts.push(o.definition[k])
  }
  if ((o.dim === 'radius' || o.dim === 'diameter' || o.dim === 'arcLength') && o.c && o.r) {
    pts.push({
      x: o.c.x - o.r,
      y: o.c.y - o.r
    }, {
      x: o.c.x + o.r,
      y: o.c.y + o.r
    })
  }
  if (!pts.length) return {
    minx: 0,
    miny: 0,
    maxx: 0,
    maxy: 0
  };
  const pad = Math.max(10, Number(o.size) || 22);
  return {
    minx: Math.min(...pts.map(p => p.x)) - pad,
    miny: Math.min(...pts.map(p => p.y)) - pad,
    maxx: Math.max(...pts.map(p => p.x)) + pad,
    maxy: Math.max(...pts.map(p => p.y)) + pad
  }
};
const d1SyncBase = AX.a1SyncAssociative;
AX.a1SyncAssociative = function () {
  let n = 0,
    arr = d1ObjectStore();
  if (arr === S.objects) try {
    n += Number(d1SyncBase?.() || 0)
  } catch (_) {
    /* 合理忽略：可選同步，失敗下次重算 */
  }
  for (const o of arr) {
    if (o?.type === 'centermark' && o.centerMarkVersion === 'D1' && o.associative !== false) {
      const before = JSON.stringify([o.c, o.r, o.assocStatus]);
      d1RecomputeCenterMark(o, true);
      const after = JSON.stringify([o.c, o.r, o.assocStatus]);
      if (before !== after) n++;
      continue
    }
    if (o?.type !== 'dimension' || o.dimensionVersion !== 'D1' || o.associative === false) continue;
    const before = JSON.stringify([o.a, o.b, o.p, o.c, o.v, o.r, o.measurement, o.assocStatus]);
    d1Recompute(o, true);
    const after = JSON.stringify([o.a, o.b, o.p, o.c, o.v, o.r, o.measurement, o.assocStatus]);
    if (before !== after) n++
  }
  d1Runtime.synced = n;
  a1.lastSync = n;
  return n
};

function d1Commit(o, label = 'Dimension') {
  if (!o) return {
    ok: false,
    error: 'Invalid dimension geometry.'
  };
  const arr = d1ObjectStore();
  historyPrepare(label);
  const start = arr.length;
  arr.push(R.applyDefaults(o));
  G.v300EnsureStableIds(arr);
  R.historyCommit();
  const q = arr[start];
  S.selected.clear();
  S.selected.add(start);
  S.lastCreatedIndex = start;
  if (q.type === 'dimension') d1Runtime.lastDimensionId = q.entityId;
  d1Runtime.created++;
  R.draw();
  return {
    ok: true,
    index: start,
    object: q
  }
}

function d1LastDimension() {
  const arr = d1ObjectStore();
  if (d1Runtime.lastDimensionId) {
    const o = d1FindById(d1Runtime.lastDimensionId);
    if (o?.type === 'dimension') return o
  }
  for (let i = arr.length - 1; i >= 0; i--)
    if (arr[i]?.type === 'dimension') return arr[i];
  return null
}

function d1ChainCandidate(base, nextPoint, kind = 'continue', index = 1) {
  if (!base || base.type !== 'dimension' || !nextPoint) return null;
  d1Recompute(base, true);
  const st = d1Style(base.dimStyle);
  const common = {
    dimStyle: Number(S.state.dimContinueMode) === 1 ? base.dimStyle : S.dimStyles.current,
    associative: Number(S.state.dimAssoc) === 2,
    chainRole: kind,
    chainBaseId: base.entityId,
    baselineIndex: index
  };
  if (base.dim === 'linear') {
    const origin = kind === 'continue' ? base.b : base.a,
      loc = kind === 'continue' ? base.p : d1Add(base.p || base.b, d1Mul({
        x: -Math.sin(base.rotation || 0),
        y: Math.cos(base.rotation || 0)
      }, st.baselineSpacing * index));
    return d1Linear(origin, nextPoint, loc, {
      ...common,
      axis: 'ROTATED',
      rotation: base.rotation || 0
    })
  }
  if (base.dim === 'aligned') {
    const origin = kind === 'continue' ? base.b : base.a,
      u = d1Unit(d1V(base.a, base.b)) || {
        x: 1,
        y: 0
      },
      n = {
        x: -u.y,
        y: u.x
      },
      loc = kind === 'continue' ? base.p : d1Add(base.p || base.b, d1Mul(n, st.baselineSpacing * index));
    return d1Aligned(origin, nextPoint, loc, common)
  }
  if (base.dim === 'ordinate') {
    const origin = nextPoint,
      lead = d1Add(nextPoint, d1V(base.a, base.p));
    return d1Ordinate(origin, lead, base.ordinateAxis, {
      ...common,
      datum: base.datum
    })
  }
  if (base.dim === 'angle') {
    const v = base.v || base.definition?.vertex,
      p1 = kind === 'continue' ? (base.b || base.definition?.p2) : (base.a || base.definition?.p1);
    if (!v || !p1 || dist(v, nextPoint) <= D1_EPS) return null;
    let rr = Math.max(D1_EPS, dist(v, base.p || base.definition?.location || p1));
    if (kind === 'baseline') rr += st.baselineSpacing * index;
    const a1 = Math.atan2(p1.y - v.y, p1.x - v.x),
      a2 = Math.atan2(nextPoint.y - v.y, nextPoint.x - v.x),
      span = d1CCW(a1, a2),
      mid = a1 + span / 2,
      loc = {
        x: v.x + Math.cos(mid) * rr,
        y: v.y + Math.sin(mid) * rr
      };
    return d1Angular3(v, p1, nextPoint, loc, common)
  }
  return null
}

function d1UpdateTextPosition(index, p) {
  const o = S.objects[index];
  if (!o || o.type !== 'dimension' || !p) return false;
  historyPrepare('Dimension Text Move');
  o.textPosition = d1Pt(p);
  R.historyCommit();
  R.draw();
  return true
}

function d1EditDefinitionPoint(index, key, p) {
  const o = S.objects[index];
  if (!o || o.type !== 'dimension' || !p) return false;
  historyPrepare('Dimension Grip Edit');
  o.associative = false;
  o.assocStatus = 'detached';
  if (key === 'p') o.definition.location = d1Pt(p);
  else if (key === 'a') {
    if (o.dim === 'ordinate') o.definition.feature = d1Pt(p);
    else o.definition.p1 = d1Pt(p)
  } else if (key === 'b') o.definition.p2 = d1Pt(p);
  else if (key === 'v') o.definition.vertex = d1Pt(p);
  else if (key === 'c') o.definition.center = d1Pt(p);
  d1Recompute(o, false);
  R.historyCommit();
  R.draw();
  return true
}

function d1GripEditObject(o, key, p) {
  if (!o || o.type !== 'dimension' || !p) return o;
  o.definition = o.definition || {};
  o.associative = false;
  o.assocStatus = 'detached';
  if (key === 'textPosition') o.textPosition = d1Pt(p);
  else if (key === 'p') {
    if (o.dim === 'ordinate') o.definition.leaderEnd = d1Pt(p);
    else o.definition.location = d1Pt(p)
  } else if (key === 'a') {
    if (o.dim === 'ordinate') o.definition.feature = d1Pt(p);
    else if (o.dim === 'arcLength') o.definition.startPoint = d1Pt(p);
    else o.definition.p1 = d1Pt(p)
  } else if (key === 'b') {
    if (o.dim === 'arcLength') o.definition.endPoint = d1Pt(p);
    else o.definition.p2 = d1Pt(p)
  } else if (key === 'm') o.definition.midPoint = d1Pt(p);
  else if (key === 'v') o.definition.vertex = d1Pt(p);
  else if (key === 'c') o.definition.center = d1Pt(p);
  d1Recompute(o, false);
  return o
}

function d1MapDefinitionPoints(o, map, {
  placementOnly = false
} = {}) {
  if (!o || o.type !== 'dimension' || typeof map !== 'function') return o;
  o.definition = o.definition || {};
  const all = ['p1', 'p2', 'location', 'vertex', 'feature', 'leaderEnd', 'datum', 'startPoint', 'endPoint', 'midPoint', 'center'];
  const placement = new Set(['location', 'leaderEnd']);
  for (const k of all) {
    if (!o.definition[k] || placementOnly && !placement.has(k)) continue;
    const q = map(o.definition[k]);
    if (q) o.definition[k] = d1Pt(q)
  }
  if (o.textPosition) {
    const q = map(o.textPosition);
    if (q) o.textPosition = d1Pt(q)
  }
  return o
}

function d1TransformObject(o, kind, args = {}) {
  if (!o || o.type !== 'dimension') return o;
  kind = String(kind || '').toUpperCase();
  const assoc = o.associative !== false;
  if (kind === 'MOVE') {
    const dx = Number(args.dx) || 0,
      dy = Number(args.dy) || 0;
    d1MapDefinitionPoints(o, p => ({
      x: p.x + dx,
      y: p.y + dy
    }), {
      placementOnly: assoc
    });
    d1Recompute(o, assoc);
    return o
  }
  const center = d1Pt(args.center) || {
    x: 0,
    y: 0
  };
  o.associative = false;
  o.assocStatus = 'detached';
  if (kind === 'ROTATE') {
    const a = Number(args.angle) || 0;
    d1MapDefinitionPoints(o, p => rotatePoint(p, center, a));
    if (o.dim === 'linear' && Number.isFinite(+o.definition.rotation)) o.definition.rotation += a;
    if (Number.isFinite(o.textAngle)) o.textAngle += a
  } else if (kind === 'SCALE') {
    const f = Number(args.factor);
    if (!Number.isFinite(f) || Math.abs(f) < D1_EPS) return o;
    d1MapDefinitionPoints(o, p => scalePoint(p, center, f));
    if (Number.isFinite(+o.definition.radius)) o.definition.radius = Math.abs(o.definition.radius * f)
  } else if (kind === 'MIRROR') {
    const a = d1Pt(args.a),
      b = d1Pt(args.b);
    if (!a || !b) return o;
    d1MapDefinitionPoints(o, p => mirrorPoint(p, a, b));
    if (o.dim === 'linear' && Number.isFinite(+o.definition.rotation)) {
      const u = {
          x: Math.cos(o.definition.rotation),
          y: Math.sin(o.definition.rotation)
        },
        q0 = mirrorPoint(center, a, b),
        q1 = mirrorPoint({
          x: center.x + u.x,
          y: center.y + u.y
        }, a, b);
      o.definition.rotation = Math.atan2(q1.y - q0.y, q1.x - q0.x)
    }
    if (Number.isFinite(o.textAngle)) {
      const u = {
          x: Math.cos(o.textAngle),
          y: Math.sin(o.textAngle)
        },
        q0 = mirrorPoint(center, a, b),
        q1 = mirrorPoint({
          x: center.x + u.x,
          y: center.y + u.y
        }, a, b);
      o.textAngle = Math.atan2(q1.y - q0.y, q1.x - q0.x)
    }
  }
  d1Recompute(o, false);
  return o
}

function d1Qa() {
  const cases = [],
    add = (name, pass, details = {}) => cases.push({
      name,
      pass: !!pass,
      details
    });
  const save = cloneObj(S.objects),
    sel = [...S.selected],
    h = R.historyState(),
    u = S.undoStack.slice(),
    r = S.redoStack.slice(),
    pending = S.historyPending;
  try {
    S.objects = [];
    S.selected.clear();
    S.undoStack = [];
    S.redoStack = [];
    S.historyPending = null;
    const l1 = R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 100,
          y: 0
        }
      }),
      l2 = R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 0,
          y: 80
        }
      }),
      c = R.applyDefaults({
        type: 'circle',
        c: {
          x: 50,
          y: 50
        },
        r: 20
      }),
      ar = R.applyDefaults({
        type: 'arc',
        a: {
          x: 100,
          y: 0
        },
        m: {
          x: 120,
          y: 20
        },
        b: {
          x: 100,
          y: 40
        }
      });
    S.objects.push(l1, l2, c, ar);
    G.v300EnsureStableIds(S.objects);
    const dl = d1Linear(l1.a, l1.b, {
      x: 50,
      y: 20
    }, {
      axis: 'H'
    });
    add('DIMLINEAR horizontal measurement', dl && Math.abs(dl.measurement - 100) < 1e-9, dl);
    const dv = d1Linear({
      x: 0,
      y: 0
    }, {
      x: 0,
      y: 80
    }, {
      x: 20,
      y: 40
    }, {
      axis: 'V'
    });
    add('DIMLINEAR vertical measurement', dv && Math.abs(dv.measurement - 80) < 1e-9, dv);
    const dr = d1Linear({
      x: 0,
      y: 0
    }, {
      x: 10,
      y: 10
    }, {
      x: 0,
      y: 20
    }, {
      axis: 'ROTATED',
      rotation: Math.PI / 4
    });
    add('DIMLINEAR rotated measurement', dr && Math.abs(dr.measurement - Math.sqrt(200)) < 1e-7, dr);
    const da = d1Aligned({
      x: 0,
      y: 0
    }, {
      x: 30,
      y: 40
    }, {
      x: 10,
      y: 20
    });
    add('DIMALIGNED true length', da && Math.abs(da.measurement - 50) < 1e-9, da);
    const ang = d1AngularLines(l1, l2, {
      x: 80,
      y: 0
    }, {
      x: 0,
      y: 60
    }, {
      x: 30,
      y: 30
    });
    add('DIMANGULAR two-line geometry', ang && Math.abs(ang.measurement - 90) < 1e-7, ang);
    const rad = d1Radial('radius', c, {
        x: 80,
        y: 50
      }),
      dia = d1Radial('diameter', c, {
        x: 80,
        y: 50
      });
    add('DIMRADIUS and DIMDIAMETER values', rad?.measurement === 20 && dia?.measurement === 40, {
      rad: rad?.measurement,
      dia: dia?.measurement
    });
    const al = d1ArcLength(ar, {
      x: 130,
      y: 20
    });
    add('DIMARC arc length is not angle', al && al.measurement > 0 && al.dim === 'arcLength', al);
    const ord = d1Ordinate({
      x: -12,
      y: 7
    }, {
      x: -12,
      y: 30
    }, 'X', {
      datum: {
        x: 0,
        y: 0
      }
    });
    add('DIMORDINATE signed datum value', ord && ord.measurement === -12, ord);
    const qr = d1Commit(dl, 'D1 QA');
    const id = qr.object.entityId;
    R.moveObj(l1, 10, 5);
    AX.a1SyncAssociative();
    add('Associative source move keeps dimension ID and updates endpoints', qr.object.entityId === id && qr.object.a.x === 10 && qr.object.b.x === 110, {
      id: qr.object.entityId,
      a: qr.object.a,
      b: qr.object.b
    });
    R.cadUndo();
    R.cadRedo();
    add('Dimension commit Undo/Redo exact identity', S.objects.some(o => o.entityId === id), S.objects.map(o => o.entityId));
    const payload = JSON.stringify(R.drawingPayload()),
      before = qr.object.entityId;
    R.loadDraftJSONText(payload);
    const q2 = S.objects.find(o => o.entityId === before);
    add('Dimension native persistence retains identity and canonical definition', !!q2?.definition && q2.entityId === before, q2);
    const dxf = R.v300DxfExportString(),
      parsed = R.v300ParseDxf(dxf);
    add('Current supported DXF DIMENSION round-trip retained', /0\nDIMENSION\n/.test(dxf) && parsed.entities.some(o => o.type === 'dimension'), {
      types: parsed.types
    });
  } catch (e) {
    add('Dimension subsystem probe execution', false, {
      error: e.message,
      stack: e.stack
    })
  } finally {
    S.historyPending = null;
    S.objects = save;
    S.selected = new Set(sel);
    R.restoreHistoryState(h);
    S.undoStack = u;
    S.redoStack = r;
    S.historyPending = pending;
    R.draw()
  }
  return {
    version: D1_VERSION,
    status: cases.every(x => x.pass) ? 'PASS' : 'FAIL',
    passed: cases.filter(x => x.pass).length,
    total: cases.length,
    cases
  }
}
window.__iCAD_DIMENSION_V01__ = {
  version: D1_VERSION,
  createCenterMark: d1CenterMark,
  recomputeCenterMark: d1RecomputeCenterMark,
  createLinear: d1Linear,
  createAligned: d1Aligned,
  createAngularLines: d1AngularLines,
  createAngular3: d1Angular3,
  createAngularArc: d1AngularArc,
  createAngularCircle: d1AngularCircle,
  createRadial: d1Radial,
  createArcLength: d1ArcLength,
  createOrdinate: d1Ordinate,
  fromObject: d1SourceObjectDimension,
  sourceSegment: (src, pick, types) => d1NearestTypedSegment(src, pick, types),
  recompute: d1Recompute,
  measurement: d1Measurement,
  format: AX.a1DimLabel,
  style: d1Style,
  commit: d1Commit,
  last: d1LastDimension,
  chainCandidate: d1ChainCandidate,
  moveText: d1UpdateTextPosition,
  editPoint: d1EditDefinitionPoint,
  gripEditObject: d1GripEditObject,
  transformObject: d1TransformObject,
  pointRef: d1PointRef,
  sync: AX.a1SyncAssociative,
  systemVariable: a1DimensionSysvar,
  qa: d1Qa,
  state: d1Runtime
};

function a1RunQa() {
  const saved = {
      h: R.historyState(),
      u: S.undoStack.slice(),
      r: S.redoStack.slice(),
      p: S.historyPending
    },
    cases = [],
    add = (name, pass, details = {}) => cases.push({
      name,
      pass: !!pass,
      details
    });
  try {
    a1NormalizeStyles();
    S.objects = [];
    S.selected.clear();
    S.undoStack = [];
    S.redoStack = [];
    a1TextStyleCommand(['NEW', 'QA_TEXT', 'Arial', '18', '0.8', '12', 'center', '1.4', '90']);
    add('Text style stores font, height, width factor, oblique and alignment', S.textStyles.items.QA_TEXT?.widthFactor === .8 && S.textStyles.items.QA_TEXT?.oblique === 12 && S.textStyles.items.QA_TEXT?.align === 'center', a1Clone(S.textStyles.items.QA_TEXT));
    S.objects = [R.applyDefaults({
      type: 'text',
      p: {
        x: 0,
        y: 0
      },
      text: 'A'
    }), R.applyDefaults({
      type: 'mtext',
      p: {
        x: 10,
        y: 0
      },
      text: 'A\\PB'
    })];
    S.selected = new Set([0, 1]);
    a1TextStyleCommand(['APPLY', 'QA_TEXT']);
    add('Text style applies to TEXT and MTEXT', S.objects.every(o => o.textStyle === 'QA_TEXT' && o.widthFactor === .8), S.objects.map(a1Clone));
    R.cadUndo();
    add('Text style application is undoable', S.objects.every(o => o.textStyle !== 'QA_TEXT' || o.widthFactor !== .8), S.objects.map(a1Clone));
    R.cadRedo();
    S.selected = new Set([1]);
    a1TextEdit(1, {
      text: 'One\\PTwo',
      width: 60,
      align: 'right',
      lineSpacing: 1.6,
      backgroundMask: true
    });
    add('MText edit preserves multiline, width, alignment, spacing and mask', S.objects[1].text.includes('\n') && S.objects[1].mtextWidth === 60 && S.objects[1].align === 'right' && S.objects[1].backgroundMask === true, a1Clone(S.objects[1]));
    R.cadUndo();
    add('MText edit is atomic and undoable', S.objects[1].mtextWidth !== 60, a1Clone(S.objects[1]));
    R.cadRedo();
    a1DimStyleCommand(['NEW', 'QA_DIM', '3', '14', '5', '#00FFFF', '2', '[', ']', '2', 'Arial']);
    const line = R.applyDefaults({
      type: 'line',
      a: {
        x: 0,
        y: 0
      },
      b: {
        x: 100,
        y: 0
      }
    });
    S.objects = [line];
    G.v300EnsureStableIds();
    const dim = R.makeDimObject('aligned', line.a, line.b, {
      x: 50,
      y: 20
    });
    S.objects.push(dim);
    S.selected = new Set([1]);
    a1DimStyleCommand(['APPLY', 'QA_DIM']);
    add('Dimension style applies precision, text, arrow, scale, prefix and suffix', dim.dimStyle === 'QA_DIM' && dim.precision === 3 && dim.arrowSize === 5 && dim.dimScale === 2 && dim.prefix === '[' && dim.suffix === ']', a1Clone(dim));
    add('Linear/aligned dimension auto-associates to matching line endpoints', dim.assoc?.sourceEntityId === line.entityId, a1Clone(dim.assoc));
    R.moveObj(line, 10, 5);
    AX.a1SyncAssociative();
    add('Associated dimension updates after source geometry moves', dim.a.x === 10 && dim.a.y === 5 && dim.b.x === 110 && dim.b.y === 5, {
      a: dim.a,
      b: dim.b
    });
    const payload = JSON.stringify(R.drawingPayload());
    S.textStyles = {
      current: 'Standard',
      items: {
        Standard: {
          name: 'Standard'
        }
      }
    };
    S.dimStyles = {
      current: 'Standard',
      items: {
        Standard: {
          name: 'Standard'
        }
      }
    };
    S.objects = [];
    R.loadDraftJSONText(payload);
    add('SAVE/OPEN preserves styles, formatted MText and association', !!S.textStyles.items.QA_TEXT && !!S.dimStyles.items.QA_DIM && S.objects.some(o => o.assoc?.sourceEntityId), {
      text: Object.keys(S.textStyles.items),
      dim: Object.keys(S.dimStyles.items),
      objects: S.objects.length
    });
    S.objects.push(R.applyDefaults({
      type: 'text',
      p: {
        x: 0,
        y: 20
      },
      text: 'DXF TEXT',
      textStyle: 'QA_TEXT'
    }), R.applyDefaults({
      type: 'mtext',
      p: {
        x: 0,
        y: 40
      },
      text: 'DXF\\P MTEXT',
      textStyle: 'QA_TEXT',
      mtextWidth: 80
    }));
    const dxf = R.v300DxfExportString(),
      parsed = R.v300ParseDxf(dxf),
      tables = a1ParseTables(dxf);
    add('DXF exports STYLE and DIMSTYLE tables', /2\nSTYLE\n/.test(dxf) && /2\nDIMSTYLE\n/.test(dxf) && !!tables.texts.QA_TEXT && !!tables.dims.QA_DIM, {
      tables
    });
    add('DXF practical round-trip preserves styled annotations', parsed.entities.some(o => o.type === 'dimension' && o.dimStyle === 'QA_DIM') && parsed.entities.some(o => o.type === 'text' || o.type === 'mtext'), {
      types: parsed.types,
      entities: parsed.entities.map(o => ({
        type: o.type,
        style: o.textStyle || o.dimStyle
      }))
    });
    S.layers.items.LOCKTXT = G.v300LayerDefaults({
      name: 'LOCKTXT',
      locked: true
    });
    S.objects = [R.applyDefaults({
      type: 'text',
      p: {
        x: 0,
        y: 0
      },
      text: 'LOCK',
      layer: 'LOCKTXT',
      textStyle: 'Standard'
    })];
    S.selected = new Set([0]);
    const before = {
      style: S.objects[0].textStyle,
      width: S.objects[0].widthFactor
    };
    a1TextStyleCommand(['APPLY', 'QA_TEXT']);
    add('Locked annotations are protected from style application', S.objects[0].textStyle === before.style && S.objects[0].widthFactor === before.width, a1Clone(S.objects[0]));
    add('A1 style state participates in history snapshots', !!R.historyState().textStyles && !!R.historyState().dimStyles, Object.keys(R.historyState()));
  } catch (e) {
    add('A1 probe execution', false, {
      error: e.message,
      stack: e.stack
    })
  } finally {
    S.historyPending = null;
    R.restoreHistoryState(saved.h);
    S.undoStack = saved.u;
    S.redoStack = saved.r;
    S.historyPending = saved.p;
    R.draw()
  }
  return {
    version: A1_VERSION,
    status: cases.every(x => x.pass) ? 'PASS' : 'FAIL',
    passed: cases.filter(x => x.pass).length,
    total: cases.length,
    cases,
    stats: a1Clone(a1.stats),
    timestamp: new Date().toISOString()
  }
}

function a1DimensionSysvar(head, args = []) {
  const key = String(head || '').toUpperCase(),
    raw = args[0];
  const map = {
    DIMTXT: ['textSize', .1, 500],
    DIMASZ: ['arrowSize', .1, 200],
    DIMEXO: ['extOffset', 0, 100000],
    DIMEXE: ['extExtend', 0, 100000],
    DIMDLI: ['baselineSpacing', 0, 100000],
    DIMGAP: ['textGap', 0, 100],
    DIMDEC: ['precision', 0, 6]
  };
  if (key === 'DIMASSOC') {
    if (raw == null || raw === '') {
      log(`DIMASSOC = ${S.state.dimAssoc}`);
      return true
    }
    const n = Math.trunc(Number(raw));
    if (n === 0) {
      log('DIMASSOC 0 is DEFERRED in the current canonical Dimension object scope; use 1 or 2.');
      return true
    }
    if (![1, 2].includes(n)) {
      log('DIMASSOC: enter 1 (non-associative) or 2 (associative).');
      return true
    }
    S.state.dimAssoc = n;
    log(`DIMASSOC = ${n}`);
    return true
  }
  if (key === 'DIMCONTINUEMODE') {
    if (raw == null || raw === '') {
      log(`DIMCONTINUEMODE = ${S.state.dimContinueMode??1}`);
      return true
    }
    const n = Math.trunc(Number(raw));
    if (![0, 1].includes(n)) {
      log('DIMCONTINUEMODE: enter 0 or 1.');
      return true
    }
    S.state.dimContinueMode = n;
    log(`DIMCONTINUEMODE = ${n}`);
    return true
  }
  const spec = map[key];
  if (!spec) return false;
  const s = a1CurrentDim();
  if (raw == null || raw === '') {
    log(`${key} = ${s[spec[0]]}`);
    return true
  }
  let n = Number(raw);
  if (!Number.isFinite(n) || n < spec[1] || n > spec[2]) {
    log(`${key}: value must be ${spec[1]}..${spec[2]}.`);
    return true
  }
  if (key === 'DIMDEC') n = Math.round(n);
  S.dimStyles.items[s.name] = a1NormalizeDimStyle({
    ...s,
    [spec[0]]: n
  }, s.name);
  a1ApplyDimStyle(s.name, false);
  R.draw();
  log(`${key} = ${n}`);
  return true;
}
__iCADRegisterCommandModule('a1CmdBase', function (raw) {
  const text = String(raw || '').trim(),
    parts = text.split(/\s+/),
    head = String(parts[0] || '').toUpperCase(),
    args = parts.slice(1),
    rest = text.slice(parts[0]?.length || 0).trim();
  if (head === 'TEXTSTYLE') {
    a1TextStyleCommand(args);
    return
  }
  if (head === 'DIMSTYLE') {
    a1DimStyleCommand(args);
    return
  }
  if (['MTEXTEDIT', 'MTEXTWIDTH', 'MTEXTALIGN', 'MTEXTLINE', 'MTEXTMASK'].includes(head)) {
    a1MTextCommand(head, args, text);
    return
  }
  if (['DIMASSOC', 'DIMCONTINUEMODE', 'DIMTXT', 'DIMASZ', 'DIMEXO', 'DIMEXE', 'DIMDLI', 'DIMGAP', 'DIMDEC'].includes(head)) {
    a1DimensionSysvar(head, args);
    return
  }
  if (head === 'DIMUPDATE') {
    const n = AX.a1SyncAssociative();
    R.draw();
    log(`DIMUPDATE: ${n} associated annotation(s)`);
    return
  }
  if (['A1QA', 'ANNOTATIONQA', 'TEXTDIMQA'].includes(head)) {
    const r = a1RunQa();
    showHelpPanel('iCAD 3.1 A1 Annotation QA', [{
      heading: 'Result',
      lines: [`Status: ${r.status}`, `Passed: ${r.passed}/${r.total}`]
    }, {
      heading: 'Cases',
      lines: r.cases.map(x => `${x.pass?'PASS':'FAIL'} · ${x.name}`)
    }]);
    return
  }
  return __ICAD_CMD_PASS;
});
a1NormalizeStyles();
a1ApplyTextStyle(S.textStyles.current);
a1ApplyDimStyle(S.dimStyles.current);
AX.a1SyncAssociative();
const title = document.querySelector('.doc-title');
if (title) title.textContent = 'iCAD 3.1　A1 Text & Annotation Styles｜U1 Property Toolbar';
const badge = document.querySelector('.badge');
if (badge) badge.textContent = '3.1: A1 Annotation';
document.title = 'iCAD 3.1 | A1 Text & Annotation Styles | U1 AutoCAD Property Toolbar | Selection Core';
window.__iCAD_A1__ = {
  version: A1_VERSION,
  state: a1,
  normalize: a1NormalizeStyles,
  applyTextStyle: a1ApplyTextStyle,
  applyDimStyle: a1ApplyDimStyle,
  textStyleCommand: a1TextStyleCommand,
  dimStyleCommand: a1DimStyleCommand,
  textProps: a1TextProps,
  dimProps: a1DimProps,
  editMText: a1TextEdit,
  associate: a1Associate,
  sync: AX.a1SyncAssociative,
  parseTables: a1ParseTables,
  formatDim: AX.a1DimLabel,
  decodeText: a1DecodeText,
  runQa: a1RunQa
};
log(A1_VERSION + ' ready · Text Style · MText · Dimension Style · associative subset · DXF STYLE/DIMSTYLE');
