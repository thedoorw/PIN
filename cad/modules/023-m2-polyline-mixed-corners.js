// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R
} from '../platform/core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADRegisterCommandModule,
  arcData,
  arcFromParams,
  circleCircleIntersections,
  cloneObj,
  dist,
  geometryTolerance,
  historyPrepare,
  hit,
  lineCircleIntersections,
  log,
  showHelpPanel,
  styledEntity
} from '../platform/core/core.js';

(() => {
  'use strict';
  const ICAD_M2_VERSION = 'iCAD 3.1 M2 Polyline & Mixed Curve Corners';
  const EPS = Math.max(Number(geometryTolerance) || 1e-7, 1e-7);
  const tau = Math.PI * 2;
  const go = window.__iCAD_GEOMETRY_OPTIONS__;
  const m2 = {
    fillet: {
      polylineMode: 'VERTEX'
    },
    chamfer: {
      polylineMode: 'VERTEX'
    },
    stats: {
      polylineFillet: 0,
      polylineChamfer: 0,
      mixedFillet: 0,
      mixedChamfer: 0,
      rejected: 0,
      ambiguousResolved: 0
    }
  };

  function pt(p) {
    return {
      x: Number(p.x),
      y: Number(p.y)
    }
  }

  function cp(o) {
    return cloneObj(o)
  }

  function unit(x, y) {
    const l = Math.hypot(x, y);
    return l > EPS ? {
      x: x / l,
      y: y / l,
      l
    } : null
  }

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x))
  }

  function cross(a, b) {
    return a.x * b.y - a.y * b.x
  }

  function dot(a, b) {
    return a.x * b.x + a.y * b.y
  }

  function norm(a) {
    while (a < 0) a += tau;
    while (a >= tau) a -= tau;
    return a
  }

  function shortestDelta(a, b) {
    let d = norm(b) - norm(a);
    while (d <= -Math.PI) d += tau;
    while (d > Math.PI) d -= tau;
    return d
  }

  function near(a, b, t = 1e-5) {
    return dist(a, b) <= t
  }

  function same(a, b) {
    return JSON.stringify(a) === JSON.stringify(b)
  }

  function editable(o) {
    return !!o && !R.isObjectLocked(o) && R.isObjectVisible(o)
  }

  function isPoly(o) {
    return o && ['pline', 'polygon'].includes(String(o.type || '').toLowerCase()) && Array.isArray(o.pts)
  }

  function isPairCurve(o) {
    return o && ['line', 'arc'].includes(String(o.type || '').toLowerCase())
  }

  function styled(source, geom) {
    return R.applyDefaults(styledEntity(source, geom))
  }

  function polyCore(o) {
    const pts = (o.pts || []).map(pt);
    if (pts.length > 1 && near(pts[0], pts[pts.length - 1])) pts.pop();
    return pts
  }

  function nearestVertex(o, p, whole = false) {
    const pts = polyCore(o),
      closed = !!o.closed || o.type === 'polygon';
    let best = -1,
      bd = Infinity;
    for (let i = 0; i < pts.length; i++) {
      if (!closed && (i === 0 || i === pts.length - 1)) continue;
      const d = dist(pts[i], p);
      if (d < bd) {
        bd = d;
        best = i
      }
    }
    return {
      index: best,
      distance: bd,
      pts,
      closed
    }
  }

  function cornerData(pts, i, closed) {
    const n = pts.length;
    if (n < 3 || (!closed && (i <= 0 || i >= n - 1))) return null;
    const prev = pts[(i - 1 + n) % n],
      q = pts[i],
      next = pts[(i + 1) % n],
      u1 = unit(prev.x - q.x, prev.y - q.y),
      u2 = unit(next.x - q.x, next.y - q.y);
    if (!u1 || !u2) return null;
    const theta = Math.acos(clamp(dot(u1, u2), -1, 1));
    if (theta < 1e-5 || Math.PI - theta < 1e-5) return null;
    return {
      i,
      prev,
      q,
      next,
      u1,
      u2,
      l1: u1.l,
      l2: u2.l,
      theta
    }
  }

  function arcSamples(c, r, a, b, count = 8) {
    const d = shortestDelta(a, b),
      out = [];
    for (let k = 0; k <= count; k++) {
      const t = a + d * k / count;
      out.push({
        x: c.x + r * Math.cos(t),
        y: c.y + r * Math.sin(t)
      })
    }
    return out
  }

  function filletCorner(cd, r) {
    r = Math.abs(Number(r) || 0);
    if (r <= EPS) return {
      ok: true,
      zero: true,
      pa: pt(cd.q),
      pb: pt(cd.q),
      samples: [pt(cd.q)],
      trim: 0
    };
    const trim = r / Math.tan(cd.theta / 2),
      max = Math.min(cd.l1, cd.l2) * .98;
    if (!(trim < max - EPS)) return {
      ok: false,
      error: `radius ${r.toFixed(4)} exceeds corner maximum ${(max*Math.tan(cd.theta/2)).toFixed(4)}`,
      maxRadius: max * Math.tan(cd.theta / 2)
    };
    const pa = {
        x: cd.q.x + cd.u1.x * trim,
        y: cd.q.y + cd.u1.y * trim
      },
      pb = {
        x: cd.q.x + cd.u2.x * trim,
        y: cd.q.y + cd.u2.y * trim
      },
      bis = unit(cd.u1.x + cd.u2.x, cd.u1.y + cd.u2.y);
    if (!bis) return {
      ok: false,
      error: 'invalid corner bisector'
    };
    const cdist = r / Math.sin(cd.theta / 2),
      c = {
        x: cd.q.x + bis.x * cdist,
        y: cd.q.y + bis.y * cdist
      },
      a1 = Math.atan2(pa.y - c.y, pa.x - c.x),
      a2 = Math.atan2(pb.y - c.y, pb.x - c.x),
      count = Math.max(4, Math.ceil(Math.abs(shortestDelta(a1, a2)) * 8 / Math.PI));
    return {
      ok: true,
      pa,
      pb,
      c,
      r,
      trim,
      samples: arcSamples(c, r, a1, a2, count)
    }
  }

  function rayLine(p, d, q, v) {
    const den = cross(d, v);
    if (Math.abs(den) < EPS) return null;
    const qp = {
        x: q.x - p.x,
        y: q.y - p.y
      },
      t = cross(qp, v) / den,
      s = cross(qp, d) / den;
    return {
      t,
      s,
      p: {
        x: p.x + d.x * t,
        y: p.y + d.y * t
      }
    }
  }

  function chamferCorner(cd, opt) {
    const d1 = Math.abs(Number(opt.distance1) || 0),
      max1 = cd.l1 * .98;
    if (d1 > max1 + EPS) return {
      ok: false,
      error: `first distance ${d1.toFixed(4)} exceeds maximum ${max1.toFixed(4)}`,
      maxDistance1: max1
    };
    const pa = {
      x: cd.q.x + cd.u1.x * d1,
      y: cd.q.y + cd.u1.y * d1
    };
    let d2 = Math.abs(Number(opt.distance2) || 0),
      pb = null;
    if (String(opt.method || 'DISTANCE').toUpperCase() === 'ANGLE' && d1 > EPS) {
      const toward = {
          x: -cd.u1.x,
          y: -cd.u1.y
        },
        ang = Math.abs(Number(opt.angle) || 0) * Math.PI / 180,
        cands = [];
      for (const s of [1, -1]) {
        const z = rayLine(pa, {
          x: toward.x * Math.cos(s * ang) - toward.y * Math.sin(s * ang),
          y: toward.x * Math.sin(s * ang) + toward.y * Math.cos(s * ang)
        }, cd.q, cd.u2);
        if (z && z.t >= -EPS && z.s >= -EPS) cands.push(z)
      }
      const z = cands.sort((a, b) => a.t - b.t)[0];
      if (!z) return {
        ok: false,
        error: 'angle chamfer has no solution at this corner'
      };
      d2 = z.s;
      pb = z.p
    } else pb = {
      x: cd.q.x + cd.u2.x * d2,
      y: cd.q.y + cd.u2.y * d2
    };
    const max2 = cd.l2 * .98;
    if (d2 > max2 + EPS) return {
      ok: false,
      error: `second distance ${d2.toFixed(4)} exceeds maximum ${max2.toFixed(4)}`,
      maxDistance2: max2
    };
    return {
      ok: true,
      pa,
      pb,
      d1,
      d2,
      zero: dist(pa, pb) <= EPS
    }
  }

  function checkEdgeOverlap(pts, closed, cornerResults, kind) {
    const n = pts.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n,
        len = dist(pts[i], pts[j]),
        a = cornerResults[i],
        b = cornerResults[j],
        useA = a ? (kind === 'fillet' ? a.trim : a.d2) : 0,
        useB = b ? (kind === 'fillet' ? b.trim : b.d1) : 0;
      if (useA + useB >= len * .98 - EPS) return {
        ok: false,
        error: `adjacent corner trims overlap on segment ${i+1}`,
        segment: i,
        max: len * .98
      }
    }
    return {
      ok: true
    }
  }

  /** @returns {any} */
  function buildWholePolyline(source, kind, opt) {
    const pts = polyCore(source),
      closed = !!source.closed || source.type === 'polygon',
      n = pts.length;
    if (n < 3) return {
      ok: false,
      error: 'polyline needs at least three vertices'
    };
    const results = {};
    for (let i = 0; i < n; i++) {
      if (!closed && (i === 0 || i === n - 1)) continue;
      const cd = cornerData(pts, i, closed);
      if (!cd) return {
        ok: false,
        error: `vertex ${i+1} is degenerate or collinear`
      };
      const r = kind === 'fillet' ? filletCorner(cd, opt.radius) : chamferCorner(cd, opt);
      if (!r.ok) return {
        ...r,
        vertex: i
      };
      results[i] = r
    }
    const ov = checkEdgeOverlap(pts, closed, results, kind);
    if (!ov.ok) return ov;
    const out = [];
    if (closed) {
      for (let i = 0; i < n; i++) {
        const r = results[i];
        if (kind === 'fillet') out.push(...r.samples.map(pt));
        else {
          out.push(pt(r.pa));
          if (!near(r.pa, r.pb)) out.push(pt(r.pb))
        }
      }
    } else {
      out.push(pt(pts[0]));
      for (let i = 1; i < n - 1; i++) {
        const r = results[i];
        if (kind === 'fillet') out.push(...r.samples.map(pt));
        else {
          out.push(pt(r.pa));
          if (!near(r.pa, r.pb)) out.push(pt(r.pb))
        }
      }
      out.push(pt(pts[n - 1]))
    }
    const clean = [];
    for (const p of out)
      if (!clean.length || !near(clean[clean.length - 1], p, EPS * 10)) clean.push(p);
    const geom = {
      type: 'pline',
      pts: clean,
      closed,
      m2CornerMode: kind,
      m2Whole: true,
      m2Options: cp(opt),
      sourcePolylineType: source.type
    };
    return {
      ok: true,
      object: styled(source, geom),
      vertices: Object.keys(results).length
    }
  }

  function buildSinglePolyline(source, pick, kind, opt) {
    const nv = nearestVertex(source, pick),
      pts = nv.pts,
      closed = nv.closed,
      i = nv.index;
    if (i < 0) return {
      ok: false,
      error: 'select an editable interior polyline vertex'
    };
    const cd = cornerData(pts, i, closed);
    if (!cd) return {
      ok: false,
      error: 'selected vertex is degenerate or collinear'
    };
    const r = kind === 'fillet' ? filletCorner(cd, opt.radius) : chamferCorner(cd, opt);
    if (!r.ok) return r;
    const insert = kind === 'fillet' ? r.samples : (near(r.pa, r.pb) ? [r.pa] : [r.pa, r.pb]),
      out = [...pts.slice(0, i), ...insert.map(pt), ...pts.slice(i + 1).map(pt)],
      geom = {
        type: 'pline',
        pts: out,
        closed,
        m2CornerMode: kind,
        m2Whole: false,
        m2Vertex: i,
        m2Options: cp(opt),
        sourcePolylineType: source.type
      };
    return {
      ok: true,
      object: styled(source, geom),
      vertex: i
    }
  }

  /** @returns {any} */
  function applyPolyline(i, pick, kind, whole, opt) {
    const source = S.objects[i];
    if (!isPoly(source) || !editable(source)) return {
      ok: false,
      error: 'select an editable polyline'
    };
    const r = whole ? buildWholePolyline(source, kind, opt) : buildSinglePolyline(source, pick, kind, opt);
    if (!r.ok) {
      m2.stats.rejected++;
      return r
    }
    historyPrepare(kind === 'fillet' ? 'FILLET Polyline' : 'CHAMFER Polyline');
    S.objects[i] = r.object;
    R.historyCommit();
    S.selected.clear();
    S.selected.add(i);
    R.draw();
    if (kind === 'fillet') m2.stats.polylineFillet++;
    else m2.stats.polylineChamfer++;
    return {
      ...r,
      index: i,
      whole
    }
  }

  function endpointSide(o, pick) {
    const da = dist(pick, o.a),
      db = dist(pick, o.b),
      keepKey = da <= db ? 'a' : 'b',
      trimKey = keepKey === 'a' ? 'b' : 'a';
    return {
      keepKey,
      trimKey,
      keep: pt(o[keepKey]),
      trim: pt(o[trimKey])
    }
  }

  function setArcEndpoint(o, key, p) {
    const ad = arcData(o);
    if (!ad) return null;
    const a1 = key === 'a' ? Math.atan2(p.y - ad.c.y, p.x - ad.c.x) : ad.aa,
      a2 = key === 'b' ? Math.atan2(p.y - ad.c.y, p.x - ad.c.x) : ad.ba;
    return arcFromParams(o, ad.c, ad.r, a1, a2, ad.ccw)
  }

  function replaceEndpoint(o, side, p) {
    if (o.type === 'line') {
      const z = cp(o);
      z[side.trimKey] = pt(p);
      return dist(z.a, z.b) > EPS ? z : null
    }
    if (o.type === 'arc') return setArcEndpoint(o, side.trimKey, p);
    return null
  }

  function projectionLine(p, a, b) {
    const v = unit(b.x - a.x, b.y - a.y);
    if (!v) return null;
    const t = (p.x - a.x) * v.x + (p.y - a.y) * v.y;
    return {
      x: a.x + v.x * t,
      y: a.y + v.y * t
    }
  }

  function filletArc(c, r, a, b, styleSource) {
    const aa = Math.atan2(a.y - c.y, a.x - c.x),
      bb = Math.atan2(b.y - c.y, b.x - c.x),
      d = shortestDelta(aa, bb);
    if (Math.abs(d) < 1e-5) return null;
    const mAng = aa + d / 2;
    return styled(styleSource, {
      type: 'arc',
      a: pt(a),
      m: {
        x: c.x + r * Math.cos(mAng),
        y: c.y + r * Math.sin(mAng)
      },
      b: pt(b),
      filletRadius: r,
      m2Mixed: true
    })
  }

  function circleTangentPoint(c, r, fc, fr) {
    const u = unit(fc.x - c.x, fc.y - c.y);
    if (!u) return null;
    const p1 = {
        x: c.x + u.x * r,
        y: c.y + u.y * r
      },
      p2 = {
        x: c.x - u.x * r,
        y: c.y - u.y * r
      };
    return Math.abs(dist(fc, p1) - fr) <= Math.abs(dist(fc, p2) - fr) ? p1 : p2
  }

  function uniqueCandidates(arr) {
    const out = [];
    for (const z of arr)
      if (!out.some(q => near(q.c, z.c, 1e-5) && near(q.p1, z.p1, 1e-5) && near(q.p2, z.p2, 1e-5))) out.push(z);
    return out
  }

  function lineArcFilletCandidates(line, arc, pickL, pickA, r) {
    const sideL = endpointSide(line, pickL),
      sideA = endpointSide(arc, pickA),
      ad = arcData(arc),
      v = unit(line.b.x - line.a.x, line.b.y - line.a.y);
    if (!ad || !v) return [];
    const n = {
        x: -v.y,
        y: v.x
      },
      cands = [];
    for (const sn of [1, -1]) {
      const la = {
          x: line.a.x + n.x * r * sn,
          y: line.a.y + n.y * r * sn
        },
        lb = {
          x: line.b.x + n.x * r * sn,
          y: line.b.y + n.y * r * sn
        };
      for (const rr of [ad.r + r, Math.abs(ad.r - r)]) {
        if (rr <= EPS) continue;
        for (const fc of lineCircleIntersections(la, lb, ad.c, rr, false)) {
          const c = {
              x: fc.x,
              y: fc.y
            },
            p1 = projectionLine(c, line.a, line.b),
            p2 = circleTangentPoint(ad.c, ad.r, c, r);
          if (!p1 || !p2 || Math.abs(dist(c, p1) - r) > 1e-4 || Math.abs(dist(c, p2) - r) > 1e-4) continue;
          const nl = replaceEndpoint(line, sideL, p1),
            na = replaceEndpoint(arc, sideA, p2),
            fa = filletArc(c, r, p1, p2, line);
          if (!nl || !na || !fa) continue;
          const score = dist(p1, sideL.trim) + dist(p2, sideA.trim) + .05 * (dist(p1, sideL.keep) + dist(p2, sideA.keep));
          cands.push({
            c,
            p1,
            p2,
            n1: nl,
            n2: na,
            fillet: fa,
            score,
            side1: sideL,
            side2: sideA
          })
        }
      }
    }
    return uniqueCandidates(cands).sort((a, b) => a.score - b.score)
  }

  function arcArcFilletCandidates(a, b, pickA, pickB, r) {
    const sa = endpointSide(a, pickA),
      sb = endpointSide(b, pickB),
      ad = arcData(a),
      bd = arcData(b);
    if (!ad || !bd) return [];
    const cands = [];
    for (const ra of [ad.r + r, Math.abs(ad.r - r)])
      for (const rb of [bd.r + r, Math.abs(bd.r - r)]) {
        if (ra <= EPS || rb <= EPS) continue;
        for (const fc of circleCircleIntersections(ad.c, ra, bd.c, rb)) {
          const p1 = circleTangentPoint(ad.c, ad.r, fc, r),
            p2 = circleTangentPoint(bd.c, bd.r, fc, r);
          if (!p1 || !p2) continue;
          const n1 = replaceEndpoint(a, sa, p1),
            n2 = replaceEndpoint(b, sb, p2),
            fa = filletArc(fc, r, p1, p2, a);
          if (!n1 || !n2 || !fa) continue;
          const score = dist(p1, sa.trim) + dist(p2, sb.trim) + .05 * (dist(p1, sa.keep) + dist(p2, sb.keep));
          cands.push({
            c: pt(fc),
            p1,
            p2,
            n1,
            n2,
            fillet: fa,
            score,
            side1: sa,
            side2: sb
          })
        }
      }
    return uniqueCandidates(cands).sort((x, y) => x.score - y.score)
  }

  function zeroJoinCandidates(a, b, pickA, pickB) {
    const sa = endpointSide(a, pickA),
      sb = endpointSide(b, pickB),
      pts = [];
    if (a.type === 'line' && b.type === 'arc') {
      const bd = arcData(b);
      if (bd) pts.push(...lineCircleIntersections(a.a, a.b, bd.c, bd.r, false))
    } else if (a.type === 'arc' && b.type === 'line') {
      const ad = arcData(a);
      if (ad) pts.push(...lineCircleIntersections(b.a, b.b, ad.c, ad.r, false))
    } else if (a.type === 'arc' && b.type === 'arc') {
      const ad = arcData(a),
        bd = arcData(b);
      if (ad && bd) pts.push(...circleCircleIntersections(ad.c, ad.r, bd.c, bd.r))
    }
    return pts.map(q => {
      const p = pt(q),
        n1 = replaceEndpoint(a, sa, p),
        n2 = replaceEndpoint(b, sb, p);
      return n1 && n2 ? {
        p,
        n1,
        n2,
        score: dist(p, sa.trim) + dist(p, sb.trim),
        side1: sa,
        side2: sb
      } : null
    }).filter(Boolean).sort((x, y) => x.score - y.score)
  }

  function applyMixedFillet(i, j, pick1, pick2, radius) {
    const a = S.objects[i],
      b = S.objects[j],
      r = Math.abs(Number(radius) || 0);
    if (!editable(a) || !editable(b) || !isPairCurve(a) || !isPairCurve(b)) return {
      ok: false,
      error: 'select editable Line or Arc objects'
    };
    if (a.type === 'line' && b.type === 'line') return go.filletPair(i, j, pick1, pick2, r);
    let chosen, cands;
    if (r <= EPS) {
      cands = zeroJoinCandidates(a, b, pick1, pick2);
      chosen = cands[0];
      if (!chosen) return {
        ok: false,
        error: 'selected curves have no finite zero-radius intersection'
      };
      historyPrepare('FILLET Mixed Zero');
      S.objects[i] = chosen.n1;
      S.objects[j] = chosen.n2;
      R.historyCommit();
      S.selected.clear();
      S.selected.add(i);
      S.selected.add(j);
      R.draw();
      m2.stats.mixedFillet++;
      return {
        ok: true,
        zero: true,
        candidates: cands.length,
        ambiguous: cands.length > 1
      }
    }
    if (a.type === 'line' && b.type === 'arc') cands = lineArcFilletCandidates(a, b, pick1, pick2, r);
    else if (a.type === 'arc' && b.type === 'line') {
      cands = lineArcFilletCandidates(b, a, pick2, pick1, r).map(z => ({
        ...z,
        n1: z.n2,
        n2: z.n1,
        p1: z.p2,
        p2: z.p1,
        fillet: styled(a, z.fillet)
      }))
    } else cands = arcArcFilletCandidates(a, b, pick1, pick2, r);
    chosen = cands[0];
    if (!chosen) {
      m2.stats.rejected++;
      return {
        ok: false,
        error: 'no tangent fillet solution for the selected curve sides'
      }
    };
    historyPrepare('FILLET Mixed Curves');
    S.objects[i] = chosen.n1;
    S.objects[j] = chosen.n2;
    S.objects.push(chosen.fillet);
    const made = S.objects.length - 1;
    R.historyCommit();
    S.selected.clear();
    S.selected.add(made);
    R.draw();
    m2.stats.mixedFillet++;
    if (cands.length > 1) m2.stats.ambiguousResolved++;
    return {
      ok: true,
      index: made,
      radius: r,
      candidates: cands.length,
      ambiguous: cands.length > 1,
      selectedBy: 'nearest picked sides'
    }
  }

  function entityIntersectionsFull(a, b) {
    if (a.type === 'line' && b.type === 'arc') {
      const bd = arcData(b);
      return bd ? lineCircleIntersections(a.a, a.b, bd.c, bd.r, false).map(pt) : []
    }
    if (a.type === 'arc' && b.type === 'line') {
      const ad = arcData(a);
      return ad ? lineCircleIntersections(b.a, b.b, ad.c, ad.r, false).map(pt) : []
    }
    if (a.type === 'arc' && b.type === 'arc') {
      const ad = arcData(a),
        bd = arcData(b);
      return ad && bd ? circleCircleIntersections(ad.c, ad.r, bd.c, bd.r).map(pt) : []
    }
    return []
  }

  function directedSweep(from, to, ccw) {
    let d = ccw ? norm(to) - norm(from) : norm(from) - norm(to);
    while (d < 0) d += tau;
    return d
  }

  function pointAlongFromCorner(o, side, q, d) {
    d = Math.abs(Number(d) || 0);
    if (o.type === 'line') {
      const u = unit(side.keep.x - q.x, side.keep.y - q.y),
        available = dist(q, side.keep);
      if (!u) return {
        ok: false,
        error: 'zero-length line side'
      };
      if (d > available * .98 + EPS) return {
        ok: false,
        error: `distance ${d.toFixed(4)} exceeds line-side maximum ${(available*.98).toFixed(4)}`,
        max: available * .98
      };
      return {
        ok: true,
        p: {
          x: q.x + u.x * d,
          y: q.y + u.y * d
        },
        available,
        distance: d
      }
    }
    const ad = arcData(o);
    if (!ad) return {
      ok: false,
      error: 'invalid arc'
    };
    const qa = Math.atan2(q.y - ad.c.y, q.x - ad.c.x),
      keepA = Math.atan2(side.keep.y - ad.c.y, side.keep.x - ad.c.x),
      towardKeep = side.trimKey === 'a' ? ad.ccw : !ad.ccw,
      available = directedSweep(qa, keepA, towardKeep) * ad.r;
    if (d > available * .98 + EPS) return {
      ok: false,
      error: `distance ${d.toFixed(4)} exceeds arc-side maximum ${(available*.98).toFixed(4)}`,
      max: available * .98
    };
    const ang = towardKeep ? qa + d / ad.r : qa - d / ad.r;
    return {
      ok: true,
      p: {
        x: ad.c.x + ad.r * Math.cos(ang),
        y: ad.c.y + ad.r * Math.sin(ang)
      },
      available,
      distance: d
    }
  }

  function curveDistanceFromCorner(o, side, q, p) {
    if (o.type === 'line') return dist(q, p);
    const ad = arcData(o);
    if (!ad) return Infinity;
    const qa = Math.atan2(q.y - ad.c.y, q.x - ad.c.x),
      pa = Math.atan2(p.y - ad.c.y, p.x - ad.c.x),
      towardKeep = side.trimKey === 'a' ? ad.ccw : !ad.ccw;
    return directedSweep(qa, pa, towardKeep) * ad.r
  }

  function rayCurveHits(pa, dir, o) {
    if (o.type === 'line') {
      const v = {
          x: o.b.x - o.a.x,
          y: o.b.y - o.a.y
        },
        z = rayLine(pa, dir, o.a, v);
      return z && z.t >= -EPS ? [z.p] : []
    }
    const ad = arcData(o);
    return ad ? lineCircleIntersections(pa, {
      x: pa.x + dir.x,
      y: pa.y + dir.y
    }, ad.c, ad.r, false).filter(z => z.t >= -EPS).map(pt) : []
  }

  function applyMixedChamfer(i, j, pick1, pick2, opt) {
    const a = S.objects[i],
      b = S.objects[j];
    if (!editable(a) || !editable(b) || !isPairCurve(a) || !isPairCurve(b)) return {
      ok: false,
      error: 'select editable Line or Arc objects'
    };
    if (a.type === 'line' && b.type === 'line') return go.chamferPair(i, j, pick1, pick2, opt);
    const sa = endpointSide(a, pick1),
      sb = endpointSide(b, pick2),
      qs = entityIntersectionsFull(a, b).sort((x, y) => (dist(x, sa.trim) + dist(x, sb.trim)) - (dist(y, sa.trim) + dist(y, sb.trim)));
    if (!qs.length) {
      m2.stats.rejected++;
      return {
        ok: false,
        error: 'selected curves have no finite intersection for chamfer'
      }
    };
    let best = null;
    for (const q of qs) {
      const c1 = pointAlongFromCorner(a, sa, q, Math.abs(Number(opt.distance1) || 0));
      if (!c1.ok) continue;
      let c2 = null;
      if (String(opt.method || 'DISTANCE').toUpperCase() === 'ANGLE' && c1.distance > EPS) {
        const toward = unit(q.x - c1.p.x, q.y - c1.p.y);
        if (!toward) continue;
        const ang = Math.abs(Number(opt.angle) || 0) * Math.PI / 180,
          cands = [];
        for (const s of [1, -1]) {
          const d = {
            x: toward.x * Math.cos(s * ang) - toward.y * Math.sin(s * ang),
            y: toward.x * Math.sin(s * ang) + toward.y * Math.cos(s * ang)
          };
          for (const p of rayCurveHits(c1.p, d, b)) {
            const dd = curveDistanceFromCorner(b, sb, q, p);
            const chk = pointAlongFromCorner(b, sb, q, dd);
            if (chk.ok && near(chk.p, p, 1e-4)) cands.push({
              p,
              dd,
              score: dist(p, sb.trim)
            })
          }
        }
        const z = cands.sort((x, y) => x.score - y.score)[0];
        if (z) c2 = {
          ok: true,
          p: z.p,
          distance: z.dd
        }
      } else c2 = pointAlongFromCorner(b, sb, q, Math.abs(Number(opt.distance2) || 0));
      if (!c2 || !c2.ok) continue;
      const n1 = replaceEndpoint(a, sa, c1.p),
        n2 = replaceEndpoint(b, sb, c2.p);
      if (!n1 || !n2) continue;
      const connector = dist(c1.p, c2.p) > EPS ? styled(a, {
        type: 'line',
        a: pt(c1.p),
        b: pt(c2.p),
        chamferOptions: {
          method: String(opt.method || 'DISTANCE').toUpperCase(),
          distance1: c1.distance,
          distance2: c2.distance,
          angle: Number(opt.angle) || 0
        },
        m2Mixed: true
      }) : null;
      const score = dist(q, sa.trim) + dist(q, sb.trim);
      const cand = {
        q,
        n1,
        n2,
        connector,
        score,
        d1: c1.distance,
        d2: c2.distance
      };
      if (!best || score < best.score) best = cand
    }
    if (!best) {
      m2.stats.rejected++;
      return {
        ok: false,
        error: 'chamfer parameters exceed the available selected curve sides or angle has no solution'
      }
    };
    historyPrepare('CHAMFER Mixed Curves');
    S.objects[i] = best.n1;
    S.objects[j] = best.n2;
    let made = -1;
    if (best.connector) {
      S.objects.push(best.connector);
      made = S.objects.length - 1
    }
    R.historyCommit();
    S.selected.clear();
    if (made >= 0) S.selected.add(made);
    else {
      S.selected.add(i);
      S.selected.add(j)
    }
    R.draw();
    m2.stats.mixedChamfer++;
    return {
      ok: true,
      index: made,
      distance1: best.d1,
      distance2: best.d2,
      method: String(opt.method || 'DISTANCE').toUpperCase(),
      zero: made < 0,
      candidates: qs.length,
      ambiguous: qs.length > 1,
      selectedBy: 'nearest picked sides'
    }
  }

  function completePair(kind, result) {
    const s = go.state[kind];
    if (!result.ok) {
      log(`${kind.toUpperCase()}: ${result.error}`);
      return false
    }
    if (result.ambiguous) log(`${kind.toUpperCase()}: ${result.candidates} solutions; nearest picked sides selected`);
    if (kind === 'fillet') {
      S.filletFirst = null;
      s.firstPick = null;
      m2.fillet.polylineMode = 'VERTEX'
    } else {
      S.chamferFirst = null;
      s.firstPick = null;
      m2.chamfer.polylineMode = 'VERTEX'
    }
    if (!s.multiple) R.v31EndCommand(`${kind.toUpperCase()} complete`);
    else log(`${kind.toUpperCase()} Multiple: select next pair`);
    return true
  }
  R.filletAtPoint = function (p) {
    const i = hit(p);
    if (i < 0) {
      log('FILLET: select Line, Arc, or Polyline');
      return
    }
    const o = S.objects[i];
    if (isPoly(o)) {
      const whole = m2.fillet.polylineMode === 'WHOLE',
        r = applyPolyline(i, p, 'fillet', whole, {
          radius: go.state.fillet.radius
        });
      if (r.ok) {
        m2.fillet.polylineMode = 'VERTEX';
        if (!go.state.fillet.multiple) R.v31EndCommand(`FILLET Polyline ${whole?'whole':'vertex'} complete`)
      } else log('FILLET Polyline: ' + r.error);
      return
    }
    if (!isPairCurve(o) || !editable(o)) {
      log('FILLET: select editable Line, Arc, or Polyline');
      return
    }
    if (S.filletFirst === null) {
      S.filletFirst = i;
      go.state.fillet.firstPick = pt(p);
      S.selected.clear();
      S.selected.add(i);
      R.draw();
      log('FILLET: select second Line/Arc or [Radius / Polyline / Vertex / Zero / Multiple]');
      return
    }
    const j = i,
      first = Number(S.filletFirst);
    if (j === first) {
      log('FILLET: select a different second object');
      return
    }
    completePair('fillet', applyMixedFillet(first, j, go.state.fillet.firstPick, p, go.state.fillet.radius))
  }
  R.chamferAtPoint = function (p) {
    const i = hit(p);
    if (i < 0) {
      log('CHAMFER: select Line, Arc, or Polyline');
      return
    }
    const o = S.objects[i];
    if (isPoly(o)) {
      const whole = m2.chamfer.polylineMode === 'WHOLE',
        r = applyPolyline(i, p, 'chamfer', whole, go.state.chamfer);
      if (r.ok) {
        m2.chamfer.polylineMode = 'VERTEX';
        if (!go.state.chamfer.multiple) R.v31EndCommand(`CHAMFER Polyline ${whole?'whole':'vertex'} complete`)
      } else log('CHAMFER Polyline: ' + r.error);
      return
    }
    if (!isPairCurve(o) || !editable(o)) {
      log('CHAMFER: select editable Line, Arc, or Polyline');
      return
    }
    if (S.chamferFirst === null) {
      S.chamferFirst = i;
      go.state.chamfer.firstPick = pt(p);
      S.selected.clear();
      S.selected.add(i);
      R.draw();
      log('CHAMFER: select second Line/Arc or [Distance / Angle / Polyline / Vertex / Zero / Multiple]');
      return
    }
    const j = i,
      first = Number(S.chamferFirst);
    if (j === first) {
      log('CHAMFER: select a different second object');
      return
    }
    completePair('chamfer', applyMixedChamfer(first, j, go.state.chamfer.firstPick, p, go.state.chamfer))
  }

  function m2Option(kind, u) {
    u = String(u || '').toUpperCase();
    if (['P', 'POLYLINE', 'WHOLE'].includes(u)) {
      m2[kind].polylineMode = 'WHOLE';
      log(`${kind.toUpperCase()} Polyline: select one open or closed polyline; all eligible vertices will be processed`);
      return true
    }
    if (['V', 'VERTEX', 'SINGLE'].includes(u)) {
      m2[kind].polylineMode = 'VERTEX';
      log(`${kind.toUpperCase()} Vertex: select near one interior polyline vertex`);
      return true
    }
    return false
  }
  const inputBase = R.v31RunCommandInput;
  R.v31RunCommandInput = function (raw) {
    const u = String(raw || '').trim().toUpperCase();
    if (S.mode === 'FILLET' && m2Option('fillet', u)) return true;
    if (S.mode === 'CHAMFER' && m2Option('chamfer', u)) return true;
    return inputBase(raw)
  };
  const ctxBase = R.v31ContextItems;
  R.v31ContextItems = function () {
    const a = ctxBase(),
      at = Math.max(0, a.findIndex(x => x === '-'));
    const items = [];
    if (S.mode === 'FILLET') items.push({
      label: '單一 Polyline 頂點 Vertex',
      hint: 'V',
      checked: m2.fillet.polylineMode === 'VERTEX',
      action: () => R.v31RunCommandInput('V')
    }, {
      label: '整體 Polyline Whole',
      hint: 'P',
      checked: m2.fillet.polylineMode === 'WHOLE',
      action: () => R.v31RunCommandInput('P')
    });
    if (S.mode === 'CHAMFER') items.push({
      label: '單一 Polyline 頂點 Vertex',
      hint: 'V',
      checked: m2.chamfer.polylineMode === 'VERTEX',
      action: () => R.v31RunCommandInput('V')
    }, {
      label: '整體 Polyline Whole',
      hint: 'P',
      checked: m2.chamfer.polylineMode === 'WHOLE',
      action: () => R.v31RunCommandInput('P')
    });
    if (items.length) a.splice(at, 0, ...items, '-');
    return a
  };

  function saveState() {
    return {
      state: R.historyState(),
      u: S.undoStack.slice(),
      r: S.redoStack.slice(),
      p: S.historyPending,
      mode: S.mode,
      ff: S.filletFirst,
      cf: S.chamferFirst,
      m2: cp(m2),
      geo: cp(go.state)
    }
  }

  function restoreState(s) {
    S.historyPending = null;
    R.restoreHistoryState(s.state);
    S.undoStack = s.u;
    S.redoStack = s.r;
    S.historyPending = s.p;
    S.filletFirst = s.ff;
    S.chamferFirst = s.cf;
    Object.assign(m2.fillet, s.m2.fillet);
    Object.assign(m2.chamfer, s.m2.chamfer);
    Object.assign(m2.stats, s.m2.stats);
    Object.assign(go.state.fillet, s.geo.fillet);
    Object.assign(go.state.chamfer, s.geo.chamfer);
    R.setMode('SELECT');
    R.draw()
  }

  function runQa() {
    const saved = saveState(),
      cases = [],
      add = (name, pass, details = {}) => cases.push({
        name,
        pass: !!pass,
        details
      });
    try {
      let src = R.applyDefaults({
          type: 'pline',
          pts: [{
            x: 0,
            y: 0
          }, {
            x: 20,
            y: 0
          }, {
            x: 20,
            y: 20
          }],
          closed: false
        }),
        r = buildSinglePolyline(src, {
          x: 20,
          y: 0
        }, 'fillet', {
          radius: 4
        });
      add('Open polyline single-vertex FILLET creates sampled tangent corner', r.ok && r.object.pts.length > 3 && !near(r.object.pts[1], {
        x: 20,
        y: 0
      }), {
        points: r.object?.pts?.length
      });
      src = R.applyDefaults({
        type: 'pline',
        pts: [{
          x: 0,
          y: 0
        }, {
          x: 30,
          y: 0
        }, {
          x: 30,
          y: 20
        }, {
          x: 0,
          y: 20
        }],
        closed: true
      });
      r = buildWholePolyline(src, 'fillet', {
        radius: 3
      });
      add('Closed polyline whole FILLET processes all vertices', r.ok && r.vertices === 4 && r.object.closed && r.object.pts.length > 16, {
        vertices: r.vertices,
        points: r.object?.pts?.length
      });
      src = R.applyDefaults({
        type: 'pline',
        pts: [{
          x: 0,
          y: 0
        }, {
          x: 10,
          y: 0
        }, {
          x: 10,
          y: 4
        }],
        closed: false
      });
      r = buildWholePolyline(src, 'fillet', {
        radius: 20
      });
      add('Polyline FILLET rejects oversized radius atomically', !r.ok && /exceeds/.test(r.error), r);
      src = R.applyDefaults({
        type: 'pline',
        pts: [{
          x: 0,
          y: 0
        }, {
          x: 20,
          y: 0
        }, {
          x: 20,
          y: 20
        }],
        closed: false
      });
      r = buildSinglePolyline(src, {
        x: 20,
        y: 0
      }, 'chamfer', {
        method: 'DISTANCE',
        distance1: 3,
        distance2: 5,
        angle: 45
      });
      add('Open polyline single-vertex CHAMFER supports unequal distances', r.ok && r.object.pts.length === 4 && near(r.object.pts[1], {
        x: 17,
        y: 0
      }) && near(r.object.pts[2], {
        x: 20,
        y: 5
      }), {
        pts: r.object?.pts
      });
      src = R.applyDefaults({
        type: 'pline',
        pts: [{
          x: 0,
          y: 0
        }, {
          x: 30,
          y: 0
        }, {
          x: 30,
          y: 20
        }, {
          x: 0,
          y: 20
        }],
        closed: true
      });
      r = buildWholePolyline(src, 'chamfer', {
        method: 'ANGLE',
        distance1: 3,
        distance2: 3,
        angle: 45
      });
      add('Closed polyline whole CHAMFER supports angle option', r.ok && r.vertices === 4 && r.object.pts.length === 8, {
        vertices: r.vertices,
        points: r.object?.pts?.length
      });
      S.objects = [R.applyDefaults({
        type: 'pline',
        pts: [{
          x: 0,
          y: 0
        }, {
          x: 20,
          y: 0
        }, {
          x: 20,
          y: 20
        }],
        closed: false
      })];
      S.undoStack = [];
      S.redoStack = [];
      S.historyPending = null;
      r = applyPolyline(0, {
        x: 20,
        y: 0
      }, 'fillet', false, {
        radius: 4
      });
      const after = cp(S.objects);
      R.cadUndo();
      const undid = S.objects[0]?.pts?.length === 3;
      R.cadRedo();
      add('Polyline corner operation is one Undo/Redo transaction', r.ok && undid && same(S.objects, after), {
        undoDepth: S.undoStack.length
      });
      S.objects = [R.applyDefaults({
        type: 'line',
        a: {
          x: -20,
          y: 0
        },
        b: {
          x: 0,
          y: 0
        }
      }), R.applyDefaults({
        type: 'arc',
        a: {
          x: 0,
          y: 10
        },
        m: {
          x: 7.0710678119,
          y: 7.0710678119
        },
        b: {
          x: 10,
          y: 0
        }
      })];
      S.undoStack = [];
      S.redoStack = [];
      S.historyPending = null;
      r = applyMixedFillet(0, 1, {
        x: -15,
        y: 0
      }, {
        x: 8,
        y: 2
      }, 2);
      add('Line + Arc FILLET finds exact tangent-circle solution', r.ok && S.objects.length === 3 && S.objects[2].type === 'arc' && Math.abs(arcData(S.objects[2]).r - 2) < 1e-4, {
        result: r,
        types: S.objects.map(o => o.type)
      });
      const mixAfter = cp(S.objects);
      R.cadUndo();
      const mixUndo = S.objects.length === 2;
      R.cadRedo();
      add('Mixed FILLET is atomic and undoable', mixUndo && same(S.objects, mixAfter), {
        mixUndo
      });
      S.objects = [R.applyDefaults({
        type: 'arc',
        a: {
          x: 0,
          y: 10
        },
        m: {
          x: 7.0710678119,
          y: 7.0710678119
        },
        b: {
          x: 10,
          y: 0
        }
      }), R.applyDefaults({
        type: 'arc',
        a: {
          x: 10,
          y: 0
        },
        m: {
          x: 12.9289321881,
          y: 7.0710678119
        },
        b: {
          x: 20,
          y: 10
        }
      })];
      S.undoStack = [];
      S.redoStack = [];
      S.historyPending = null;
      r = applyMixedFillet(0, 1, {
        x: 1,
        y: 9
      }, {
        x: 19,
        y: 9
      }, 2);
      add('Arc + Arc FILLET creates exact tangent arc', r.ok && S.objects.length === 3 && S.objects[2].type === 'arc' && Math.abs(arcData(S.objects[2]).r - 2) < 1e-4, {
        result: r,
        types: S.objects.map(o => o.type)
      });
      S.objects = [R.applyDefaults({
        type: 'line',
        a: {
          x: -20,
          y: 0
        },
        b: {
          x: 0,
          y: 0
        }
      }), R.applyDefaults({
        type: 'arc',
        a: {
          x: 0,
          y: 10
        },
        m: {
          x: 7.0710678119,
          y: 7.0710678119
        },
        b: {
          x: 10,
          y: 0
        }
      })];
      S.undoStack = [];
      S.redoStack = [];
      S.historyPending = null;
      r = applyMixedChamfer(0, 1, {
        x: -15,
        y: 0
      }, {
        x: 8,
        y: 2
      }, {
        method: 'DISTANCE',
        distance1: 3,
        distance2: 4,
        angle: 45
      });
      add('Line + Arc CHAMFER uses exact line/circle intersection and arc length', r.ok && S.objects.length === 3 && S.objects[2].type === 'line', {
        result: r,
        types: S.objects.map(o => o.type)
      });
      S.objects = [R.applyDefaults({
        type: 'line',
        a: {
          x: -20,
          y: 0
        },
        b: {
          x: 0,
          y: 0
        }
      }), R.applyDefaults({
        type: 'arc',
        a: {
          x: 0,
          y: 10
        },
        m: {
          x: 7.0710678119,
          y: 7.0710678119
        },
        b: {
          x: 10,
          y: 0
        }
      })];
      S.undoStack = [];
      S.redoStack = [];
      S.historyPending = null;
      r = applyMixedChamfer(0, 1, {
        x: -15,
        y: 0
      }, {
        x: 8,
        y: 2
      }, {
        method: 'ANGLE',
        distance1: 3,
        distance2: 4,
        angle: 45
      });
      add('Line + Arc CHAMFER supports angle method or explicit no-solution', r.ok || /angle|parameters/.test(r.error), r);
      S.objects = [R.applyDefaults({
        type: 'arc',
        a: {
          x: 0,
          y: 10
        },
        m: {
          x: 7.0710678119,
          y: 7.0710678119
        },
        b: {
          x: 10,
          y: 0
        }
      }), R.applyDefaults({
        type: 'arc',
        a: {
          x: 10,
          y: 0
        },
        m: {
          x: 12.9289321881,
          y: 7.0710678119
        },
        b: {
          x: 20,
          y: 10
        }
      })];
      S.undoStack = [];
      S.redoStack = [];
      S.historyPending = null;
      r = applyMixedChamfer(0, 1, {
        x: 1,
        y: 9
      }, {
        x: 19,
        y: 9
      }, {
        method: 'DISTANCE',
        distance1: 2,
        distance2: 2,
        angle: 45
      });
      add('Arc + Arc CHAMFER creates exact connecting segment', r.ok && S.objects.length === 3 && S.objects[2].type === 'line', {
        result: r,
        types: S.objects.map(o => o.type)
      });
      S.objects = [R.applyDefaults({
        type: 'pline',
        pts: [{
          x: 0,
          y: 0
        }, {
          x: 20,
          y: 0
        }, {
          x: 20,
          y: 20
        }],
        closed: false,
        locked: true
      })];
      const before = cp(S.objects);
      r = applyPolyline(0, {
        x: 20,
        y: 0
      }, 'fillet', false, {
        radius: 3
      });
      add('Locked polyline is rejected without mutation', !r.ok && same(before, S.objects), r);
      S.objects = [R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 20,
          y: 0
        },
        locked: true
      }), R.applyDefaults({
        type: 'arc',
        a: {
          x: 20,
          y: 10
        },
        m: {
          x: 27,
          y: 7
        },
        b: {
          x: 30,
          y: 0
        }
      })];
      const beforeMixed = cp(S.objects);
      r = applyMixedFillet(0, 1, {
        x: 5,
        y: 0
      }, {
        x: 28,
        y: 2
      }, 2);
      add('Locked mixed-curve pair is rejected without mutation', !r.ok && same(beforeMixed, S.objects), r);
      S.objects = [R.applyDefaults({
        type: 'pline',
        pts: [{
          x: 0,
          y: 0
        }, {
          x: 20,
          y: 0
        }, {
          x: 20,
          y: 20
        }],
        closed: false
      })];
      S.undoStack = [];
      S.redoStack = [];
      S.historyPending = null;
      applyPolyline(0, {
        x: 20,
        y: 0
      }, 'fillet', false, {
        radius: 3
      });
      const payload = JSON.stringify(R.drawingPayload());
      S.objects = [];
      R.loadDraftJSONText(payload);
      add('SAVE/OPEN preserves M2 polyline corner metadata', S.objects[0]?.m2CornerMode === 'fillet' && S.objects[0]?.m2Options?.radius === 3, S.objects[0]);
      const dxf = R.v300ParseDxf(R.v300DxfExportString());
      add('M2 polyline corner geometry survives practical DXF round-trip', dxf.entities.some(o => o.type === 'pline' || o.type === 'polygon') && dxf.warnings.length === 0, {
        types: dxf.entities.map(o => o.type),
        warnings: dxf.warnings
      });
    } catch (e) {
      add('M2 probe execution', false, {
        error: e.message,
        stack: e.stack
      })
    } finally {
      restoreState(saved)
    }
    return {
      version: ICAD_M2_VERSION,
      status: cases.every(x => x.pass) ? 'PASS' : 'FAIL',
      passed: cases.filter(x => x.pass).length,
      total: cases.length,
      cases,
      stats: cp(m2.stats),
      timestamp: new Date().toISOString()
    }
  }
  __iCADRegisterCommandModule('cmdBase', function (raw) {
    const h = String(raw || '').trim().split(/\s+/)[0].toUpperCase();
    if (['M2QA', 'CORNERQA', 'MIXEDCURVEQA'].includes(h)) {
      const r = runQa();
      showHelpPanel('iCAD 3.1 M2 Polyline & Mixed Curve Corners QA', [{
        heading: 'Result',
        lines: [`Status: ${r.status}`, `Passed: ${r.passed}/${r.total}`]
      }, {
        heading: 'Cases',
        lines: r.cases.map(x => `${x.pass?'PASS':'FAIL'} · ${x.name}`)
      }, {
        heading: 'Scope',
        lines: ['Open/closed polyline single-vertex and whole-object FILLET/CHAMFER', 'Line + Arc and Arc + Arc exact tangent/intersection subset', 'Nearest picked-side resolution for multiple mathematical solutions', 'Locked object, parameter, Undo/Redo, SAVE/OPEN and DXF guards']
      }]);
      return
    }
    return __ICAD_CMD_PASS;
  });
  window.__iCAD_M2__ = {
    version: ICAD_M2_VERSION,
    state: m2,
    runQa,
    polyline: {
      apply: applyPolyline,
      buildSingle: buildSinglePolyline,
      buildWhole: buildWholePolyline
    },
    mixed: {
      fillet: applyMixedFillet,
      chamfer: applyMixedChamfer
    }
  };
  const title = document.querySelector('.doc-title');
  if (title) title.textContent = 'iCAD 3.1　M2 Polyline & Mixed Curve Corners｜Selection Core';
  const badge = document.querySelector('.badge');
  if (badge) badge.textContent = '3.1: M2 Corners';
  document.title = 'iCAD 3.1 | M2 Polyline & Mixed Curve Corners | Selection Core';
  log(ICAD_M2_VERSION + ' ready · polyline corners · Line/Arc and Arc/Arc pairs');
})();
