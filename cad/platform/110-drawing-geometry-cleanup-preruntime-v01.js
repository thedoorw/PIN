// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from './core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADRegisterCommandModule,
  activeEditObjects,
  eraseObjectProtected,
  geometryTolerance,
  historyPrepare,
  log
} from './core/core.js';

(() => {
  'use strict';
  if (window.__iCAD_DRAWING_GEOMETRY_CLEANUP_PRERUNTIME_V01__) return;
  if (typeof __iCADRegisterCommandModule !== 'function') return;
  const VERSION = 'iCAD Drawing Geometry Cleanup Pre-Runtime v0.1';
  const V04 = window.__iCAD_HATCH_REVCLOUD_V04__;
  const V05 = window.__iCAD_CURVE_GEOMETRY_V05__;
  const TAU = Math.PI * 2;
  const deep = v => JSON.parse(JSON.stringify(v));
  const baseTol = () => Math.max(1e-7, Number(typeof geometryTolerance !== 'undefined' ? geometryTolerance : 0.001) || 0.001);
  const pt = (p) => ({
    x: Number(p?.x) || 0,
    y: Number(p?.y) || 0
  });
  const pd = (a, b) => Math.hypot((a?.x || 0) - (b?.x || 0), (a?.y || 0) - (b?.y || 0));
  const near = (a, b, t) => pd(a, b) <= t;
  const norm = a => {
    a %= TAU;
    if (a < 0) a += TAU;
    return a
  };
  const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

  function protectedSource(o) {
    try {
      return typeof eraseObjectProtected === 'function' ? !!eraseObjectProtected(o) : !!(typeof R.isObjectLocked === 'function' && R.isObjectLocked(o))
    } catch (_) {
      return true
    }
  }

  function styleKey(o) {
    return JSON.stringify([String(o?.layer ?? '0').toUpperCase(), String(o?.color ?? 'BYLAYER').toUpperCase(), String(o?.lw ?? 'BYLAYER'), String(o?.linetype ?? 'CONTINUOUS').toUpperCase(), String(o?.opacity ?? ''), String(o?.fill ?? ''), String(o?.fillColor ?? '')])
  }

  function sameStyle(a, b) {
    return styleKey(a) === styleKey(b)
  }

  function signedArea(pts) {
    let a = 0;
    for (let i = 0; i < (pts?.length || 0) - 1; i++) a += pts[i].x * pts[i + 1].y - pts[i + 1].x * pts[i].y;
    return a / 2
  }

  function onSeg(a, b, p, t) {
    return Math.abs(cross(a, b, p)) <= t * Math.max(1, pd(a, b)) && p.x >= Math.min(a.x, b.x) - t && p.x <= Math.max(a.x, b.x) + t && p.y >= Math.min(a.y, b.y) - t && p.y <= Math.max(a.y, b.y) + t
  }

  function segIntersects(a, b, c, d, t) {
    const r = {
        x: b.x - a.x,
        y: b.y - a.y
      },
      s = {
        x: d.x - c.x,
        y: d.y - c.y
      },
      den = r.x * s.y - r.y * s.x,
      qp = {
        x: c.x - a.x,
        y: c.y - a.y
      };
    if (Math.abs(den) > t * t) {
      const u = (qp.x * r.y - qp.y * r.x) / den,
        v = (qp.x * s.y - qp.y * s.x) / den;
      return v >= -t && v <= 1 + t && u >= -t && u <= 1 + t
    }
    return Math.abs(qp.x * r.y - qp.y * r.x) <= t * Math.max(1, Math.hypot(r.x, r.y)) && (onSeg(a, b, c, t) || onSeg(a, b, d, t) || onSeg(c, d, a, t) || onSeg(c, d, b, t))
  }

  function loopRejectReason(raw, tol = baseTol()) {
    const p = (raw || []).filter(q => Number.isFinite(q?.x) && Number.isFinite(q?.y)).map(pt);
    if (p.length < 4) return 'TOO_FEW_POINTS';
    if (!near(p[0], p[p.length - 1], tol)) return 'OPEN_LOOP';
    for (let i = 0; i < p.length - 1; i++)
      if (pd(p[i], p[i + 1]) <= tol) return 'ZERO_SEGMENT';
    const n = p.length - 1;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        if (j === i + 1 || (i === 0 && j === n - 1)) continue;
        if (segIntersects(p[i], p[i + 1], p[j], p[j + 1], tol)) return 'SELF_INTERSECTION';
      }
    if (Math.abs(signedArea(p)) <= tol * tol) return 'ZERO_AREA';
    return null
  }

  function regionStyle(source, pts) {
    return R.applyDefaults({
      type: 'region',
      pts: deep(pts),
      closed: true,
      fill: true,
      fillColor: source?.fillColor || ((typeof S.state !== 'undefined' && S.state.fill) || 'rgba(255,255,255,.12)'),
      layer: source?.layer || ((typeof S.layers !== 'undefined' && S.layers.current) || '0'),
      color: source?.color || ((typeof S.state !== 'undefined' && S.state.color) || 'BYLAYER'),
      lw: source?.lw || ((typeof S.state !== 'undefined' && S.state.lw) || 'BYLAYER'),
      linetype: source?.linetype || ((typeof S.state !== 'undefined' && S.state.linetype) || 'CONTINUOUS')
    })
  }

  function regionPlan(arr, ids, tol = baseTol(), engine = V04, protect = protectedSource) {
    const unique = [...new Set((ids || []).map(Number).filter(i => Number.isInteger(i) && i >= 0 && i < arr.length))],
      items = [],
      unsupported = [],
      protectedIds = [];
    if (!engine?.pathOf || !engine?.stitch || !engine?.classify) return {
      ok: false,
      error: 'BOUNDARY_AUTHORITY_UNAVAILABLE',
      regions: [],
      remove: [],
      rejected: [],
      unsupported: unique.slice(),
      protected: []
    };
    for (const i of unique) {
      const o = arr[i];
      if (protect(o)) {
        protectedIds.push(i);
        continue
      }
      const path = engine.pathOf(o);
      if (!path || path.length < 2) {
        unsupported.push(i);
        continue
      }
      items.push({
        object: o,
        sourceId: 'I:' + i,
        index: i
      })
    }
    const rows = engine.classify(engine.stitch(items, tol)) || [],
      regions = [],
      remove = new Set(),
      rejected = [];
    for (const row of rows) {
      const why = loopRejectReason(row?.pts, tol),
        refs = [...new Set((row?.sourceRefs || []).map(x => Number(String(x).replace(/^I:/, ''))).filter(i => Number.isInteger(i) && unique.includes(i)))];
      if (why || !refs.length) {
        rejected.push({
          reason: why || 'NO_SOURCE',
          sourceIndices: refs
        });
        continue
      }
      if (refs.some(i => protect(arr[i]))) {
        rejected.push({
          reason: 'PROTECTED_SOURCE',
          sourceIndices: refs
        });
        continue
      }
      const source = arr[refs[0]],
        region = regionStyle(source, row.pts);
      regions.push({
        object: region,
        sourceIndices: refs
      });
      refs.forEach(i => remove.add(i))
    }
    return {
      ok: true,
      regions,
      remove: [...remove].sort((a, b) => a - b),
      rejected,
      unsupported,
      protected: protectedIds
    }
  }

  function runRegion(scope = 'SELECTED') {
    const arr = activeEditObjects(),
      s = String(scope || 'SELECTED').toUpperCase(),
      ids = s === 'ALL' ? arr.map((_, i) => i) : [...S.selected].filter(i => arr[i]),
      tol = baseTol();
    if (!ids.length) {
      log('REGION: select closed planar curves or use REGION ALL');
      return {
        changed: false,
        created: 0,
        removed: 0
      }
    }
    const plan = regionPlan(arr, ids, tol);
    if (!plan.ok) {
      log('REGION: canonical boundary authority unavailable');
      return {
        changed: false,
        error: plan.error
      }
    }
    if (!plan.regions.length) {
      log('REGION: no valid non-self-intersecting closed loop; drawing unchanged');
      return {
        changed: false,
        created: 0,
        removed: 0,
        rejected: plan.rejected.length,
        unsupported: plan.unsupported.length,
        protected: plan.protected.length
      }
    }
    historyPrepare('REGION');
    for (const i of plan.remove.slice().sort((a, b) => b - a)) arr.splice(i, 1);
    const start = arr.length;
    for (const r of plan.regions) arr.push(r.object);
    G.v300EnsureStableIds(arr);
    R.historyCommit();
    S.selected.clear();
    for (let i = start; i < arr.length; i++) S.selected.add(i);
    S.lastCreatedIndex = arr.length - 1;
    R.draw();
    log('REGION: ' + plan.regions.length + ' region(s) created · ' + plan.remove.length + ' source object(s) deleted');
    return {
      changed: true,
      created: plan.regions.length,
      removed: plan.remove.length,
      rejected: plan.rejected.length,
      unsupported: plan.unsupported.length,
      protected: plan.protected.length
    }
  }

  function lineUnion(a, b, tol) {
    if (!a || !b || a.type !== 'line' || b.type !== 'line' || !sameStyle(a, b)) return null;
    const ax = a.a.x,
      ay = a.a.y,
      dx = a.b.x - ax,
      dy = a.b.y - ay,
      L = Math.hypot(dx, dy);
    if (!(L > tol)) return null;
    const ux = dx / L,
      uy = dy / L,
      perp = p => Math.abs((p.x - ax) * uy - (p.y - ay) * ux);
    if (perp(b.a) > tol || perp(b.b) > tol) return null;
    const tb0 = (b.a.x - ax) * ux + (b.a.y - ay) * uy,
      tb1 = (b.b.x - ax) * ux + (b.b.y - ay) * uy,
      b0 = Math.min(tb0, tb1),
      b1 = Math.max(tb0, tb1);
    if (Math.max(0, b0) > Math.min(L, b1) + tol) return null;
    const lo = Math.min(0, b0),
      hi = Math.max(L, b1),
      q = deep(a);
    q.a = {
      x: ax + ux * lo,
      y: ay + uy * lo
    };
    q.b = {
      x: ax + ux * hi,
      y: ay + uy * hi
    };
    return q
  }

  function cleanPolyline(o, tol) {
    if (!o || !['pline', 'polyline', 'polygon'].includes(String(o.type || '').toLowerCase()) || !Array.isArray(o.pts)) return null;
    if (Array.isArray(o.plineSegments) && o.plineSegments.some(s => String(s?.kind || s?.type || 'LINE').toUpperCase() !== 'LINE')) return null;
    const closed = !!o.closed || o.type === 'polygon',
      p = [];
    for (const q of o.pts)
      if (Number.isFinite(q?.x) && Number.isFinite(q?.y) && (!p.length || !near(p[p.length - 1], q, tol))) p.push(pt(q));
    if (closed && p.length > 1 && near(p[0], p[p.length - 1], tol)) p.pop();
    if ((closed && p.length < 3) || (!closed && p.length < 2)) return {
      remove: true,
      object: null,
      changed: true
    };
    const changed = p.length !== o.pts.length || p.some((q, i) => !near(q, o.pts[i], tol));
    if (!changed) return {
      remove: false,
      object: o,
      changed: false
    };
    const z = deep(o);
    z.pts = p;
    z.closed = closed;
    if (Array.isArray(z.plineSegments)) z.plineSegments = p.map((q, i) => {
      if (i >= p.length - 1 && !closed) return null;
      const b = p[(i + 1) % p.length];
      return {
        kind: 'LINE',
        type: 'line',
        a: pt(q),
        b: pt(b)
      }
    }).filter(Boolean);
    return {
      remove: false,
      object: z,
      changed: true
    }
  }

  function polySeq(o, tol) {
    const q = cleanPolyline(o, tol);
    if (!q || q.remove) return null;
    return {
      pts: q.object.pts,
      closed: !!q.object.closed || q.object.type === 'polygon',
      object: q.object
    }
  }

  function seqNear(a, b, tol) {
    return a.length === b.length && a.every((p, i) => near(p, b[i], tol))
  }

  function polyEquivalent(a, b, tol) {
    if (!sameStyle(a, b)) return false;
    const A = polySeq(a, tol),
      B = polySeq(b, tol);
    if (!A || !B || A.closed !== B.closed || A.pts.length !== B.pts.length) return false;
    const n = A.pts.length;
    if (!A.closed) return seqNear(A.pts, B.pts, tol) || seqNear(A.pts, B.pts.slice().reverse(), tol);
    for (let shift = 0; shift < n; shift++) {
      let ok = true,
        rev = true;
      for (let i = 0; i < n; i++) {
        if (!near(A.pts[i], B.pts[(i + shift) % n], tol)) ok = false;
        if (!near(A.pts[i], B.pts[(shift - i + n * 4) % n], tol)) rev = false
      }
      if (ok || rev) return true
    }
    return false
  }

  function circleEquivalent(a, b, tol) {
    return a?.type === 'circle' && b?.type === 'circle' && sameStyle(a, b) && near(a.c, b.c, tol) && Math.abs(Number(a.r) - Number(b.r)) <= tol
  }

  function rectEquivalent(a, b, tol) {
    if (a?.type !== 'rect' || b?.type !== 'rect' || !sameStyle(a, b)) return false;
    const A = [Math.min(a.a.x, a.b.x), Math.min(a.a.y, a.b.y), Math.max(a.a.x, a.b.x), Math.max(a.a.y, a.b.y)],
      B = [Math.min(b.a.x, b.b.x), Math.min(b.a.y, b.b.y), Math.max(b.a.x, b.b.x), Math.max(b.a.y, b.b.y)];
    return A.every((v, i) => Math.abs(v - B[i]) <= tol)
  }

  function textEquivalent(a, b, tol) {
    if (!a || !b || !['text', 'mtext'].includes(a.type) || a.type !== b.type || !sameStyle(a, b)) return false;
    return near(a.p, b.p, tol) && String(a.text || '') === String(b.text || '') && Math.abs(Number(a.size || 0) - Number(b.size || 0)) <= tol && Math.abs(Number(a.rotation || 0) - Number(b.rotation || 0)) <= 1e-8 && String(a.font || '') === String(b.font || '') && String(a.align || '') === String(b.align || '')
  }

  function arcCCWInterval(q) {
    if (!q || !Number.isFinite(q.sweep)) return null;
    const s = norm(q.ccw ? q.a0 : q.a1);
    return {
      s,
      e: s + Math.abs(q.sweep)
    }
  }

  function mergeIntervals(A, B, angTol) {
    let best = null;
    for (const k of [-1, 0, 1]) {
      const s = B.s + k * TAU,
        e = B.e + k * TAU;
      if (Math.max(A.s, s) <= Math.min(A.e, e) + angTol) {
        const q = {
          s: Math.min(A.s, s),
          e: Math.max(A.e, e)
        };
        q.span = q.e - q.s;
        if (!best || q.span < best.span) best = q
      }
    }
    return best
  }

  function arcUnion(a, b, tol) {
    if (!V05?.arcSweepData || !V05?.arcFromCenterAngles || a?.type !== 'arc' || b?.type !== 'arc' || !sameStyle(a, b)) return null;
    const A = V05.arcSweepData(a),
      B = V05.arcSweepData(b);
    if (!A || !B || !near(A.c, B.c, tol) || Math.abs(A.r - B.r) > tol) return null;
    const ia = arcCCWInterval(A),
      ib = arcCCWInterval(B),
      angTol = tol / Math.max(tol, A.r),
      u = mergeIntervals(ia, ib, angTol);
    if (!u || u.span >= TAU - angTol) return null;
    const geom = V05.arcFromCenterAngles(A.c, A.r, norm(u.s), norm(u.e), true);
    if (!geom) return null;
    const z = deep(a);
    z.a = geom.a;
    z.m = geom.m;
    z.b = geom.b;
    return z
  }

  function overkillPlan(arr, ids, tol = baseTol(), protect = protectedSource) {
    const scope = [...new Set((ids || []).map(Number).filter(i => Number.isInteger(i) && i >= 0 && i < arr.length))].sort((a, b) => a - b),
      remove = new Set(),
      replace = new Map(),
      protectedIds = [],
      unsupported = [];
    const cur = i => replace.get(i) || arr[i],
      editable = [];
    for (const i of scope) {
      const o = arr[i];
      if (protect(o)) {
        protectedIds.push(i);
        continue
      }
      editable.push(i)
    }
    for (const i of editable) {
      const o = cur(i),
        t = String(o?.type || '').toLowerCase();
      if (['pline', 'polyline', 'polygon'].includes(t)) {
        const q = cleanPolyline(o, tol);
        if (!q) {
          unsupported.push(i);
          continue
        }
        if (q.remove) {
          remove.add(i);
          continue
        }
        if (q.changed) replace.set(i, q.object)
      }
    }
    const lines = editable.filter(i => !remove.has(i) && cur(i)?.type === 'line');
    for (const i of lines) {
      if (remove.has(i)) continue;
      let a = cur(i);
      if (pd(a.a, a.b) <= tol) {
        remove.add(i);
        continue
      }
      let changed = true;
      while (changed) {
        changed = false;
        for (const j of lines) {
          if (j <= i || remove.has(j)) continue;
          const b = cur(j);
          if (pd(b.a, b.b) <= tol) {
            remove.add(j);
            changed = true;
            continue
          }
          const q = lineUnion(a, b, tol);
          if (q) {
            a = q;
            replace.set(i, q);
            remove.add(j);
            changed = true
          }
        }
      }
    }
    const polys = editable.filter(i => !remove.has(i) && ['pline', 'polyline', 'polygon'].includes(String(cur(i)?.type || '').toLowerCase()));
    for (let x = 0; x < polys.length; x++) {
      const i = polys[x];
      if (remove.has(i)) continue;
      for (let y = x + 1; y < polys.length; y++) {
        const j = polys[y];
        if (!remove.has(j) && polyEquivalent(cur(i), cur(j), tol)) remove.add(j)
      }
    }
    const circles = editable.filter(i => !remove.has(i) && cur(i)?.type === 'circle');
    for (let x = 0; x < circles.length; x++) {
      const i = circles[x];
      if (remove.has(i)) continue;
      const a = cur(i);
      if (!(Number(a.r) > tol)) {
        remove.add(i);
        continue
      }
      for (let y = x + 1; y < circles.length; y++) {
        const j = circles[y];
        if (!remove.has(j) && circleEquivalent(cur(i), cur(j), tol)) remove.add(j)
      }
    }
    const arcs = editable.filter(i => !remove.has(i) && cur(i)?.type === 'arc');
    for (const i of arcs) {
      if (remove.has(i)) continue;
      let a = cur(i),
        changed = true;
      while (changed) {
        changed = false;
        for (const j of arcs) {
          if (j <= i || remove.has(j)) continue;
          const q = arcUnion(a, cur(j), tol);
          if (q) {
            a = q;
            replace.set(i, q);
            remove.add(j);
            changed = true
          }
        }
      }
    }
    const rects = editable.filter(i => !remove.has(i) && cur(i)?.type === 'rect');
    for (let x = 0; x < rects.length; x++)
      for (let y = x + 1; y < rects.length; y++) {
        const i = rects[x],
          j = rects[y];
        if (!remove.has(i) && !remove.has(j) && rectEquivalent(cur(i), cur(j), tol)) remove.add(j)
      }
    const texts = editable.filter(i => !remove.has(i) && ['text', 'mtext'].includes(cur(i)?.type));
    for (let x = 0; x < texts.length; x++)
      for (let y = x + 1; y < texts.length; y++) {
        const i = texts[x],
          j = texts[y];
        if (!remove.has(i) && !remove.has(j) && textEquivalent(cur(i), cur(j), tol)) remove.add(j)
      }
    for (const i of editable) {
      const t = String(cur(i)?.type || '').toLowerCase();
      if (!['line', 'pline', 'polyline', 'polygon', 'circle', 'arc', 'rect', 'text', 'mtext'].includes(t) && !unsupported.includes(i)) unsupported.push(i)
    }
    for (const i of remove) replace.delete(i);
    return {
      remove: [...remove].sort((a, b) => a - b),
      replace: [...replace.entries()].sort((a, b) => a[0] - b[0]),
      protected: protectedIds,
      unsupported
    }
  }

  function runOverkill(tolerance) {
    const arr = activeEditObjects(),
      tol = Number.isFinite(Number(tolerance)) && Number(tolerance) >= 0 ? Math.max(1e-7, Number(tolerance)) : baseTol(),
      ids = S.selected.size ? [...S.selected] : arr.map((_, i) => i),
      plan = overkillPlan(arr, ids, tol);
    if (!plan.remove.length && !plan.replace.length) {
      log('OVERKILL: no cleanup required; drawing unchanged');
      return {
        changed: false,
        removed: 0,
        updated: 0,
        protected: plan.protected.length,
        unsupported: plan.unsupported.length,
        tolerance: tol
      }
    }
    historyPrepare('OVERKILL');
    for (const [i, q] of plan.replace) {
      const stable = arr[i]?.entityId;
      arr[i] = deep(q);
      if (stable) arr[i].entityId = stable
    }
    for (const i of plan.remove.slice().sort((a, b) => b - a)) arr.splice(i, 1);
    G.v300EnsureStableIds(arr);
    R.historyCommit();
    S.selected.clear();
    S.lastCreatedIndex = Math.min(S.lastCreatedIndex, arr.length - 1);
    R.draw();
    log('OVERKILL: removed ' + plan.remove.length + ' · updated ' + plan.replace.length + ' · tolerance ' + tol);
    return {
      changed: true,
      removed: plan.remove.length,
      updated: plan.replace.length,
      protected: plan.protected.length,
      unsupported: plan.unsupported.length,
      tolerance: tol
    }
  }

  function selfTest() {
    const rows = [],
      T = (id, fn) => {
        let pass = false,
          detail = '';
        try {
          pass = !!fn()
        } catch (e) {
          detail = e.message
        }
        rows.push({
          id,
          pass,
          detail
        })
      },
      t = 0.001,
      S = {
        layer: '0',
        color: 'BYLAYER',
        lw: 'BYLAYER',
        linetype: 'CONTINUOUS'
      };
    const sq = [{
        x: 0,
        y: 0
      }, {
        x: 10,
        y: 0
      }, {
        x: 10,
        y: 10
      }, {
        x: 0,
        y: 10
      }, {
        x: 0,
        y: 0
      }],
      bow = [{
        x: 0,
        y: 0
      }, {
        x: 10,
        y: 10
      }, {
        x: 0,
        y: 10
      }, {
        x: 10,
        y: 0
      }, {
        x: 0,
        y: 0
      }];
    T('R01-P01-CLOSED-VALID', () => loopRejectReason(sq, t) === null);
    T('R01-P02-SELF-REJECT', () => loopRejectReason(bow, t) === 'SELF_INTERSECTION');
    const mock = {
      pathOf: o => o.path || null,
      stitch: a => a.map(x => ({
        pts: x.object.path,
        sourceRefs: [x.sourceId]
      })),
      classify: a => a
    };
    T('R01-P03-MULTI-LOOP', () => regionPlan([{
      ...S,
      path: sq
    }, {
      ...S,
      path: sq.map(p => ({
        x: p.x + 20,
        y: p.y
      }))
    }], [0, 1], t, mock, () => false).regions.length === 2);
    T('R01-P04-PROTECTED-UNCHANGED', () => {
      const p = regionPlan([{
        ...S,
        path: sq,
        locked: true
      }], [0], t, mock, o => !!o.locked);
      return p.regions.length === 0 && p.protected.length === 1
    });
    T('R01-P05-INVALID-NO-MUTATION-PLAN', () => regionPlan([{
      ...S,
      path: bow
    }], [0], t, mock, () => false).remove.length === 0);
    const l = (a, b) => ({
      ...S,
      type: 'line',
      a,
      b
    });
    T('R17-P01-REVERSED-DUP-LINE', () => {
      const q = lineUnion(l({
        x: 0,
        y: 0
      }, {
        x: 10,
        y: 0
      }), l({
        x: 10,
        y: 0
      }, {
        x: 0,
        y: 0
      }), t);
      return q && near(q.a, {
        x: 0,
        y: 0
      }, t) && near(q.b, {
        x: 10,
        y: 0
      }, t)
    });
    T('R17-P02-OVERLAP-LINE', () => {
      const q = lineUnion(l({
        x: 0,
        y: 0
      }, {
        x: 10,
        y: 0
      }), l({
        x: 5,
        y: 0
      }, {
        x: 15,
        y: 0
      }), t);
      return q && Math.abs(q.b.x - 15) < t
    });
    T('R17-P03-CONTIGUOUS-LINE', () => !!lineUnion(l({
      x: 0,
      y: 0
    }, {
      x: 10,
      y: 0
    }), l({
      x: 10,
      y: 0
    }, {
      x: 20,
      y: 0
    }), t));
    T('R17-P04-GAPPED-LINE-NO-MERGE', () => !lineUnion(l({
      x: 0,
      y: 0
    }, {
      x: 10,
      y: 0
    }), l({
      x: 11,
      y: 0
    }, {
      x: 20,
      y: 0
    }), t));
    T('R17-P05-POLY-ZERO-SEGMENT', () => {
      const q = cleanPolyline({
        ...S,
        type: 'pline',
        pts: [{
          x: 0,
          y: 0
        }, {
          x: 0,
          y: 0
        }, {
          x: 5,
          y: 0
        }]
      }, t);
      return q.changed && q.object.pts.length === 2
    });
    T('R17-P06-POLY-REVERSE-DUP', () => polyEquivalent({
      ...S,
      type: 'pline',
      pts: [{
        x: 0,
        y: 0
      }, {
        x: 5,
        y: 0
      }, {
        x: 5,
        y: 5
      }]
    }, {
      ...S,
      type: 'pline',
      pts: [{
        x: 5,
        y: 5
      }, {
        x: 5,
        y: 0
      }, {
        x: 0,
        y: 0
      }]
    }, t));
    T('R17-P07-CLOSED-POLY-CYCLE-DUP', () => polyEquivalent({
      ...S,
      type: 'pline',
      closed: true,
      pts: [{
        x: 0,
        y: 0
      }, {
        x: 5,
        y: 0
      }, {
        x: 5,
        y: 5
      }]
    }, {
      ...S,
      type: 'pline',
      closed: true,
      pts: [{
        x: 5,
        y: 0
      }, {
        x: 5,
        y: 5
      }, {
        x: 0,
        y: 0
      }]
    }, t));
    T('R17-P08-CIRCLE-TOLERANCE-DUP', () => circleEquivalent({
      ...S,
      type: 'circle',
      c: {
        x: 0,
        y: 0
      },
      r: 10
    }, {
      ...S,
      type: 'circle',
      c: {
        x: .0004,
        y: 0
      },
      r: 10.0004
    }, t));
    T('R17-P09-ARC-SEAM-INTERVAL', () => {
      const q = mergeIntervals({
        s: 6.1,
        e: 6.4
      }, {
        s: .05,
        e: .3
      }, .02);
      return q && q.span < .6
    });
    T('R17-P10-STYLE-BOUNDARY', () => !sameStyle({
      ...S,
      type: 'line'
    }, {
      ...S,
      type: 'line',
      layer: 'X'
    }));
    return {
      pass: rows.every(x => x.pass),
      passed: rows.filter(x => x.pass).length,
      total: rows.length,
      rows
    }
  }
  __iCADRegisterCommandModule('drawing-geometry-cleanup-preruntime-v01', function (raw) {
    const text = String(raw || '').trim();
    if (!text) return __ICAD_CMD_PASS;
    const parts = text.split(/\s+/),
      head = String(parts.shift() || '').toUpperCase();
    if (head === 'REGIONMAKE') {
      runRegion(String(parts[0] || 'SELECTED').toUpperCase() === 'ALL' ? 'ALL' : 'SELECTED');
      return
    }
    if (['OVERKILL', 'CLEANUP', 'DUPCHECK'].includes(head)) {
      const n = parts.length ? Number(parts[0]) : NaN;
      runOverkill(Number.isFinite(n) ? n : undefined);
      return
    }
    return __ICAD_CMD_PASS
  });
  window.__iCAD_DRAWING_GEOMETRY_CLEANUP_PRERUNTIME_V01__ = {
    version: VERSION,
    region: {
      plan: regionPlan,
      run: runRegion,
      sourcePolicy: 'DELETE_SUPPORTED_SOURCES_ON_SUCCESS',
      reject: ['OPEN_LOOP', 'ZERO_SEGMENT', 'ZERO_AREA', 'SELF_INTERSECTION', 'PROTECTED_SOURCE']
    },
    overkill: {
      plan: overkillPlan,
      run: runOverkill,
      supported: ['LINE', 'PLINE', 'POLYLINE', 'POLYGON', 'CIRCLE', 'ARC', 'RECT', 'TEXT', 'MTEXT'],
      unsupportedPolicy: 'FAIL_CLOSED_PRESERVE'
    },
    selfTest,
    masterGridDelta: 0,
    geometryBrainDelta: 0,
    f11Policy: 'BROWSER_NATIVE_UNCHANGED'
  };
})();
