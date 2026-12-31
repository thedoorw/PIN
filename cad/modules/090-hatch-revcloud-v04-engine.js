// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  arcData,
  ctx,
  geometryTolerance,
  normalizeColor,
  objectColor,
  pointSegDist,
  resolveColor,
  scr
} from '../platform/core/core.js';

(() => {
  'use strict';
  if (window.__iCAD_HATCH_REVCLOUD_V04__) return;
  const EPS = 1e-7,
    MAX_BOUNDARY_ENTITIES = 512,
    MAX_HATCH_LINES = 4200,
    MAX_FREEHAND_POINTS = 768,
    TAU = Math.PI * 2;
  const cp = p => ({
      x: Number(p.x),
      y: Number(p.y)
    }),
    deep = v => JSON.parse(JSON.stringify(v));

  function near(a, b, t = 1e-5) {
    return !!a && !!b && Math.hypot(a.x - b.x, a.y - b.y) <= t
  }

  function closeLoop(a) {
    const q = (a || []).filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.y)).map(cp);
    if (q.length < 3) return null;
    if (!near(q[0], q[q.length - 1])) q.push(cp(q[0]));
    else q[q.length - 1] = cp(q[0]);
    return q.length >= 4 ? q : null
  }

  function area(poly) {
    let a = 0;
    for (let i = 0; i < poly.length - 1; i++) a += poly[i].x * poly[i + 1].y - poly[i + 1].x * poly[i].y;
    return a / 2
  }

  function centroid(poly) {
    let x = 0,
      y = 0,
      n = Math.max(1, poly.length - 1);
    for (let i = 0; i < n; i++) {
      x += poly[i].x;
      y += poly[i].y
    }
    return {
      x: x / n,
      y: y / n
    }
  }

  function pip(p, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i],
        b = poly[j];
      if (((a.y > p.y) !== (b.y > p.y)) && (p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y || 1e-12) + a.x)) c = !c
    }
    return c
  }

  function bboxPts(pts) {
    if (!pts?.length) return null;
    let minx = Infinity,
      miny = Infinity,
      maxx = -Infinity,
      maxy = -Infinity;
    for (const p of pts) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      minx = Math.min(minx, p.x);
      miny = Math.min(miny, p.y);
      maxx = Math.max(maxx, p.x);
      maxy = Math.max(maxy, p.y)
    }
    return Number.isFinite(minx) ? {
      minx,
      miny,
      maxx,
      maxy
    } : null
  }

  function bboxLoops(loops) {
    let b = null;
    for (const l of loops || []) {
      const q = bboxPts(l.pts || l);
      if (!q) continue;
      b = b ? {
        minx: Math.min(b.minx, q.minx),
        miny: Math.min(b.miny, q.miny),
        maxx: Math.max(b.maxx, q.maxx),
        maxy: Math.max(b.maxy, q.maxy)
      } : q
    }
    return b
  }

  function pathOf(o) {
    if (!o || ['hatch', 'revcloud', 'image', 'wipeout', 'text', 'mtext', 'dimension', 'leader', 'centermark', 'point', 'block', 'xline'].includes(o.type)) return null;
    if (o.type === 'line') return [cp(o.a), cp(o.b)];
    if (o.type === 'arc') {
      const ad = arcData(o);
      if (!ad) return [cp(o.a), cp(o.m), cp(o.b)];
      let a = ad.aa,
        z = ad.ba;
      if (ad.ccw) {
        while (z < a) z += TAU
      } else
        while (z > a) z -= TAU;
      const span = z - a,
        n = Math.max(12, Math.min(96, Math.ceil(Math.abs(span) * 20 / Math.PI))),
        out = [];
      for (let i = 0; i <= n; i++) {
        const t = a + span * i / n;
        out.push({
          x: ad.c.x + ad.r * Math.cos(t),
          y: ad.c.y + ad.r * Math.sin(t)
        })
      }
      return out
    }
    if (o.type === 'rect') {
      return closeLoop([o.a, {
        x: o.b.x,
        y: o.a.y
      }, o.b, {
        x: o.a.x,
        y: o.b.y
      }])
    }
    if (o.type === 'circle') {
      const out = [],
        n = 72;
      for (let i = 0; i < n; i++) {
        const a = TAU * i / n;
        out.push({
          x: o.c.x + o.r * Math.cos(a),
          y: o.c.y + o.r * Math.sin(a)
        })
      }
      return closeLoop(out)
    }
    if (o.type === 'ellipse') {
      const out = [],
        n = 72;
      for (let i = 0; i < n; i++) {
        const a = TAU * i / n;
        out.push({
          x: o.c.x + o.rx * Math.cos(a),
          y: o.c.y + o.ry * Math.sin(a)
        })
      }
      return closeLoop(out)
    }
    if (['pline', 'polygon', 'spline', 'boundary', 'region'].includes(o.type) && o.pts?.length) {
      const q = o.pts.map(cp);
      return (o.closed || o.type === 'polygon' || o.type === 'boundary' || o.type === 'region') ? closeLoop(q) : q
    }
    return null
  }

  function stitch(items, tol = Math.max(1e-5, Number(geometryTolerance) || 1e-5)) {
    const loops = [],
      open = [];
    for (const it of items || []) {
      const pts = pathOf(it.object || it);
      if (!pts || pts.length < 2) continue;
      const id = it.sourceId || it.object?.entityId || it.entityId || null;
      if (near(pts[0], pts[pts.length - 1], tol)) {
        const q = closeLoop(pts);
        if (q) loops.push({
          pts: q,
          sourceRefs: id ? [id] : []
        })
      } else open.push({
        pts: pts.map(cp),
        sourceRefs: id ? [id] : []
      })
    }
    while (open.length) {
      let cur = open.shift(),
        pts = cur.pts.slice(),
        refs = cur.sourceRefs.slice(),
        progress = true;
      while (progress && open.length) {
        progress = false;
        for (let i = 0; i < open.length; i++) {
          const q = open[i],
            a = pts[0],
            b = pts[pts.length - 1],
            c = q.pts[0],
            d = q.pts[q.pts.length - 1];
          if (near(b, c, tol)) {
            pts.push(...q.pts.slice(1));
            refs.push(...q.sourceRefs);
            open.splice(i, 1);
            progress = true;
            break
          }
          if (near(b, d, tol)) {
            pts.push(...q.pts.slice(0, -1).reverse());
            refs.push(...q.sourceRefs);
            open.splice(i, 1);
            progress = true;
            break
          }
          if (near(a, d, tol)) {
            pts = q.pts.slice(0, -1).concat(pts);
            refs.push(...q.sourceRefs);
            open.splice(i, 1);
            progress = true;
            break
          }
          if (near(a, c, tol)) {
            pts = q.pts.slice(1).reverse().concat(pts);
            refs.push(...q.sourceRefs);
            open.splice(i, 1);
            progress = true;
            break
          }
        }
        if (near(pts[0], pts[pts.length - 1], tol)) break
      }
      const q = closeLoop(pts);
      if (q) loops.push({
        pts: q,
        sourceRefs: [...new Set(refs.filter(Boolean))]
      })
    }
    return loops
  }

  function classify(recs) {
    const rows = (recs || []).map(r => ({
      ...r,
      area: Math.abs(area(r.pts)),
      centroid: centroid(r.pts),
      depth: 0,
      parent: -1
    })).filter(r => r.area > EPS).sort((a, b) => b.area - a.area);
    for (let i = 0; i < rows.length; i++) {
      let best = -1,
        bestArea = Infinity;
      for (let j = 0; j < i; j++)
        if (rows[j].area < bestArea && pip(rows[i].centroid, rows[j].pts)) {
          best = j;
          bestArea = rows[j].area
        } rows[i].parent = best;
      rows[i].depth = best < 0 ? 0 : rows[best].depth + 1
    }
    return rows
  }

  function ensureIds() {
    try {
      G.v300EnsureStableIds(S.objects)
    } catch (_) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('090-hatch-revcloud-v04-engine:19', _)
    }
  }

  function resolveObjects(indices) {
    ensureIds();
    const items = [];
    for (const i of indices || []) {
      const o = S.objects[i];
      if (o && R.isObjectVisible(o) && pathOf(o)) items.push({
        object: o,
        sourceId: o.entityId,
        index: i
      })
    }
    return classify(stitch(items))
  }

  function descendants(rows, rootIndex) {
    const root = rows[rootIndex],
      out = [];
    for (let i = rootIndex; i < rows.length; i++) {
      let p = i,
        inside = i === rootIndex;
      while (!inside && rows[p]?.parent >= 0) {
        p = rows[p].parent;
        if (p === rootIndex) inside = true
      }
      if (inside) out.push({
        ...rows[i],
        depth: rows[i].depth - root.depth
      })
    }
    return out
  }

  function resolvePick(point) {
    ensureIds();
    const cand = [];
    for (let i = 0; i < S.objects.length && cand.length < MAX_BOUNDARY_ENTITIES; i++) {
      const o = S.objects[i];
      if (!o || !R.isObjectVisible(o)) continue;
      const p = pathOf(o);
      if (p) cand.push({
        object: o,
        sourceId: o.entityId,
        index: i
      })
    }
    const rows = classify(stitch(cand));
    const containing = [];
    for (let i = 0; i < rows.length; i++)
      if (pip(point, rows[i].pts)) containing.push(i);
    if (!containing.length) return {
      ok: false,
      error: 'No closed boundary found around the picked point.',
      rows: []
    };
    const rootIndex = containing.sort((a, b) => rows[b].depth - rows[a].depth || rows[a].area - rows[b].area)[0],
      sub = descendants(rows, rootIndex);
    return {
      ok: true,
      rows: sub,
      seed: cp(point),
      sourceBoundaryRefs: [...new Set(sub.flatMap(r => r.sourceRefs || []))]
    }
  }

  function rowsToLoops(rows) {
    return (rows || []).map((r, i) => ({
      pts: deep(r.pts),
      depth: Number(r.depth) || 0,
      role: (Number(r.depth) || 0) % 2 ? 'HOLE' : 'OUTER',
      sourceRefs: [...new Set(r.sourceRefs || [])],
      area: Number(r.area) || Math.abs(area(r.pts))
    }))
  }

  function normalizeLoops(o) {
    if (Array.isArray(o?.boundaryLoops) && o.boundaryLoops.length) return o.boundaryLoops.map((l, i) => ({
      pts: closeLoop(l.pts || l) || [],
      depth: Number(l.depth ?? (i ? 1 : 0)),
      role: l.role || ((Number(l.depth ?? i) || 0) % 2 ? 'HOLE' : 'OUTER'),
      sourceRefs: deep(l.sourceRefs || [])
    })).filter(l => l.pts.length >= 4);
    if (Array.isArray(o?.hatchLoops)) return o.hatchLoops.map((pts, i) => ({
      pts: closeLoop(pts) || [],
      depth: i ? 1 : 0,
      role: i ? 'HOLE' : 'OUTER',
      sourceRefs: []
    })).filter(l => l.pts.length >= 4);
    return o?.pts ? [{
      pts: closeLoop(o.pts) || [],
      depth: 0,
      role: 'OUTER',
      sourceRefs: []
    }] : []
  }

  function activeLoops(o) {
    const all = normalizeLoops(o),
      mode = String(o.islandMode || 'NORMAL').toUpperCase();
    if (mode === 'IGNORE') return all.filter(l => l.depth === 0);
    if (mode === 'OUTER') return all.filter(l => l.depth <= 1);
    return all
  }

  function boundarySig(refs, byId) {
    const a = [];
    for (const id of refs || []) {
      const o = byId.get(id);
      if (!o) return null;
      const p = pathOf(o);
      if (!p) return null;
      a.push(id + ':' + p.map(q => q.x.toFixed(5) + ',' + q.y.toFixed(5)).join(';'))
    }
    return a.join('|')
  }

  function refreshAssociative(h, byId = new Map(S.objects.filter(o => o?.entityId).map(o => [o.entityId, o]))) {
    if (h?.type !== 'hatch' || !h.associative) return false;
    const refs = h.sourceBoundaryRefs || h.sourceEntityIds || [];
    if (!refs.length) return false;
    const sig = boundarySig(refs, byId);
    if (!sig) {
      h.assocStatus = 'missing';
      return false
    }
    if (sig === h._assocSignature) return false;
    const indices = refs.map(id => S.objects.indexOf(byId.get(id))).filter(i => i >= 0),
      rows = resolveObjects(indices);
    if (!rows.length) {
      h.assocStatus = 'open';
      return false
    }
    h.boundaryLoops = rowsToLoops(rows);
    h.pts = deep(h.boundaryLoops[0].pts);
    h.hatchLoops = h.boundaryLoops.map(l => deep(l.pts));
    h._assocSignature = sig;
    h.assocStatus = 'ok';
    return true
  }

  function makeHatch(rowsOrLoops, refs, opt = {}) {
    let loops;
    if (rowsOrLoops?.[0]?.pts) loops = rowsToLoops(rowsOrLoops);
    else loops = (rowsOrLoops || []).map((pts, i) => ({
      pts: closeLoop(pts),
      depth: i ? 1 : 0,
      role: i ? 'HOLE' : 'OUTER',
      sourceRefs: []
    })).filter(l => l.pts);
    const pattern = String(opt.pattern || 'ANSI31').toUpperCase(),
      ptype = String(opt.patternType || (pattern === 'SOLID' ? 'SOLID' : pattern === 'GRADIENT' ? 'GRADIENT' : pattern === 'USER' ? 'USER' : 'PREDEFINED')).toUpperCase(),
      origin = cp(opt.origin || {
        x: 0,
        y: 0
      }),
      r = [...new Set(refs || loops.flatMap(l => l.sourceRefs || []))];
    const o = R.applyDefaults({
      type: 'hatch',
      pts: deep(loops[0]?.pts || []),
      closed: true,
      pattern,
      patternType: ptype,
      angle: Number(opt.angle ?? 45) || 0,
      scale: Math.max(.001, Number(opt.scale ?? 1) || 1),
      spacing: Math.max(.001, Number(opt.spacing ?? 10) || 10),
      color: opt.color || S.state.fill || S.state.color || '#FFFFFF',
      gradientColor2: opt.gradientColor2 || '#FFFFFF',
      transparency: Math.max(0, Math.min(90, Number(opt.transparency) || 0)),
      associative: opt.associative !== false,
      boundaryLoops: loops,
      islandMode: String(opt.islandMode || 'NORMAL').toUpperCase(),
      origin,
      drawOrder: Number(opt.drawOrder) || 0,
      sourceBoundaryRefs: r,
      assocStatus: 'ok',
      layer: S.layers.current,
      lw: S.state.lw,
      linetype: S.state.linetype,
      hatchMetadata: {
        schema: 'iCAD-HATCH-v0.4',
        createdAt: new Date().toISOString()
      }
    });
    o.hatchLoops = loops.map(l => deep(l.pts));
    o.hatchPattern = pattern;
    o.hatchScale = o.scale;
    o.hatchAngle = o.angle;
    o.hatchOrigin = deep(origin);
    o.sourceEntityIds = deep(r);
    return o
  }

  function createHatchFromLoops(loops, refs, opt = {}) {
    return makeHatch(loops, refs, opt)
  }

  function syncCompat(o) {
    if (o?.type !== 'hatch') return;
    o.hatchLoops = normalizeLoops(o).map(l => deep(l.pts));
    o.pts = deep(o.hatchLoops[0] || []);
    o.hatchPattern = o.pattern;
    o.hatchScale = o.scale;
    o.hatchAngle = o.angle;
    o.hatchOrigin = deep(o.origin || {
      x: 0,
      y: 0
    });
    o.sourceEntityIds = deep(o.sourceBoundaryRefs || [])
  }

  function traceClip(loops) {
    ctx.beginPath();
    for (const l of loops) {
      const a = l.pts || l;
      if (!a?.length) continue;
      let q = scr(a[0]);
      ctx.moveTo(q.x, q.y);
      for (let i = 1; i < a.length; i++) {
        q = scr(a[i]);
        ctx.lineTo(q.x, q.y)
      }
      ctx.closePath()
    }
  }

  function rgbaColor(c, alpha) {
    const col = normalizeColor?.(c) || c || '#FFFFFF';
    ctx.globalAlpha = alpha;
    return resolveColor?.(col, {
      color: col
    }) || col
  }

  function patternAngles(o) {
    const p = String(o.pattern || 'ANSI31').toUpperCase(),
      base = (Number(o.angle) || 0) * Math.PI / 180;
    if (p === 'ANSI31') return [base + Math.PI / 4];
    if (p === 'USER') return [base];
    return [base]
  }

  function drawHatch(o, hi = false) {
    if (!o) return;
    syncCompat(o);
    const loops = activeLoops(o),
      b = bboxLoops(loops);
    if (!b) return;
    ctx.save();
    traceClip(loops);
    ctx.clip('evenodd');
    const alpha = (1 - Math.max(0, Math.min(90, Number(o.transparency) || 0)) / 100) * (hi ? .82 : 1),
      ptype = String(o.patternType || '').toUpperCase(),
      pat = String(o.pattern || 'ANSI31').toUpperCase();
    if (ptype === 'GRADIENT' || pat === 'GRADIENT') {
      const a = scr({
          x: b.minx,
          y: b.miny
        }),
        z = scr({
          x: b.maxx,
          y: b.maxy
        }),
        ang = (Number(o.angle) || 0) * Math.PI / 180,
        cx = (a.x + z.x) / 2,
        cy = (a.y + z.y) / 2,
        L = Math.hypot(z.x - a.x, z.y - a.y) / 2 || 1,
        ux = Math.cos(ang),
        uy = Math.sin(ang),
        g = ctx.createLinearGradient(cx - ux * L, cy - uy * L, cx + ux * L, cy + uy * L);
      g.addColorStop(0, resolveColor(o.color || '#FFFFFF', o));
      g.addColorStop(1, resolveColor(o.gradientColor2 || '#808080', o));
      ctx.globalAlpha = alpha * .85;
      ctx.fillStyle = g;
      ctx.fillRect(Math.min(a.x, z.x) - 3, Math.min(a.y, z.y) - 3, Math.abs(z.x - a.x) + 6, Math.abs(z.y - a.y) + 6)
    } else if (ptype === 'SOLID' || pat === 'SOLID') {
      const a = scr({
          x: b.minx,
          y: b.miny
        }),
        z = scr({
          x: b.maxx,
          y: b.maxy
        });
      ctx.globalAlpha = alpha * .62;
      ctx.fillStyle = resolveColor(o.color || '#FFFFFF', o);
      ctx.fillRect(Math.min(a.x, z.x) - 3, Math.min(a.y, z.y) - 3, Math.abs(z.x - a.x) + 6, Math.abs(z.y - a.y) + 6)
    } else {
      const spacing = Math.max(.25, (pat === 'ANSI31' ? 5 : Number(o.spacing) || 10) * Math.max(.001, Number(o.scale) || 1)),
        corners = [{
          x: b.minx,
          y: b.miny
        }, {
          x: b.maxx,
          y: b.miny
        }, {
          x: b.maxx,
          y: b.maxy
        }, {
          x: b.minx,
          y: b.maxy
        }],
        origin = o.origin || {
          x: 0,
          y: 0
        };
      ctx.globalAlpha = alpha * .72;
      ctx.strokeStyle = resolveColor(o.color || '#FFFFFF', o);
      ctx.lineWidth = Math.max(.5, R.resolveLineweight(o) * .72 * S.view.s);
      let lines = 0;
      for (const ang of patternAngles(o)) {
        const u = {
            x: Math.cos(ang),
            y: Math.sin(ang)
          },
          n = {
            x: -u.y,
            y: u.x
          },
          proj = corners.map(p => p.x * n.x + p.y * n.y),
          lo = Math.min(...proj) - spacing,
          hiP = Math.max(...proj) + spacing,
          op = origin.x * n.x + origin.y * n.y,
          k0 = Math.floor((lo - op) / spacing),
          k1 = Math.ceil((hiP - op) / spacing),
          diag = Math.hypot(b.maxx - b.minx, b.maxy - b.miny) + spacing * 4,
          /* Centre segments at the bbox centre's projection on u;
             c±u*diag alone misses hatches far from the origin
             (same defect fixed in the plot hatch renderer). */
          t0 = ((b.minx + b.maxx) / 2) * u.x + ((b.miny + b.maxy) / 2) * u.y;
        for (let k = k0; k <= k1 && lines < MAX_HATCH_LINES; k++, lines++) {
          const d = op + k * spacing,
            c = {
              x: n.x * d,
              y: n.y * d
            },
            a = {
              x: c.x + u.x * (t0 - diag),
              y: c.y + u.y * (t0 - diag)
            },
            z = {
              x: c.x + u.x * (t0 + diag),
              y: c.y + u.y * (t0 + diag)
            },
            sa = scr(a),
            sz = scr(z);
          ctx.beginPath();
          ctx.moveTo(sa.x, sa.y);
          ctx.lineTo(sz.x, sz.y);
          ctx.stroke()
        }
      }
    }
    ctx.restore();
    if (hi) {
      ctx.save();
      ctx.strokeStyle = '#66aeea';
      ctx.lineWidth = Math.max(1, S.view.s * .7);
      ctx.globalAlpha = .95;
      for (const l of loops) {
        ctx.beginPath();
        const a = l.pts;
        if (!a?.length) continue;
        let q = scr(a[0]);
        ctx.moveTo(q.x, q.y);
        for (let i = 1; i < a.length; i++) {
          q = scr(a[i]);
          ctx.lineTo(q.x, q.y)
        }
        ctx.closePath();
        ctx.stroke()
      }
      ctx.restore()
    }
  }

  function hatchContains(o, p) {
    const loops = activeLoops(o);
    let inside = false;
    for (const l of loops)
      if (pip(p, l.pts)) inside = !inside;
    return inside
  }

  function bulgeArc(a, b, bulge) {
    const q = Number(bulge) || 0;
    if (Math.abs(q) < 1e-9) return null;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      c = Math.hypot(dx, dy);
    if (c < EPS) return null;
    const mx = (a.x + b.x) / 2,
      my = (a.y + b.y) / 2,
      nx = -dy / c,
      ny = dx / c,
      h = c * (1 - q * q) / (4 * q),
      center = {
        x: mx + nx * h,
        y: my + ny * h
      },
      r = c * (1 + q * q) / (4 * Math.abs(q)),
      start = Math.atan2(a.y - center.y, a.x - center.x),
      end = Math.atan2(b.y - center.y, b.x - center.x);
    return {
      c: center,
      r,
      start,
      end,
      ccw: q > 0
    }
  }

  function drawRevcloud(o, hi = false) {
    const pts = o.pts || [],
      bulges = o.bulges || [];
    if (pts.length < 2) return;
    ctx.save();
    ctx.strokeStyle = hi ? '#66aeea' : objectColor(o);
    ctx.globalAlpha = R.isObjectLocked(o) ? .55 : 1;
    const closed = !!o.closed,
      n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length],
        bl = Number(bulges[i]) || 0,
        ad = bulgeArc(a, b, bl);
      ctx.beginPath();
      if (ad) {
        const c = scr(ad.c);
        ctx.lineWidth = Math.max(.5, R.resolveLineweight(o) * S.view.s * (String(o.style || 'NORMAL').toUpperCase() === 'CALLIGRAPHY' ? (1 + .55 * ((i % 3) / 2)) : 1));
        ctx.arc(c.x, c.y, ad.r * S.view.s, ad.start, ad.end, !ad.ccw)
      } else {
        const sa = scr(a),
          sb = scr(b);
        ctx.moveTo(sa.x, sa.y);
        ctx.lineTo(sb.x, sb.y)
      }
      ctx.stroke()
    }
    ctx.restore()
  }

  function hitRev(o, p, tol) {
    const pts = o.pts || [],
      n = o.closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length],
        ad = bulgeArc(a, b, o.bulges?.[i]);
      if (ad) {
        if (Math.abs(Math.hypot(p.x - ad.c.x, p.y - ad.c.y) - ad.r) <= tol * 1.5) return true
      } else if (pointSegDist(p, a, b) <= tol) return true
    }
    return false
  }

  function entityBBox(o) {
    if (o.type === 'hatch') return bboxLoops(normalizeLoops(o));
    if (o.type === 'revcloud') return bboxPts(o.pts || []);
    return null
  }

  function sourcePath(o) {
    if (!o) return null;
    if (o.type === 'rect') return {
      points: [cp(o.a), {
        x: o.b.x,
        y: o.a.y
      }, cp(o.b), {
        x: o.a.x,
        y: o.b.y
      }],
      closed: true
    };
    if (o.type === 'circle' || o.type === 'ellipse') {
      const path = pathOf(o);
      if (path?.length) {
        path.pop();
        return {
          points: path,
          closed: true
        }
      }
    }
    if (['pline', 'polygon', 'boundary', 'region'].includes(o.type) && o.pts?.length) {
      let p = o.pts.map(cp);
      if (p.length > 1 && near(p[0], p[p.length - 1])) p.pop();
      return {
        points: p,
        closed: !!o.closed || o.type !== 'pline'
      }
    }
    if (o.type === 'line') return {
      points: [cp(o.a), cp(o.b)],
      closed: false
    };
    if (o.type === 'arc') {
      const p = pathOf(o);
      return p ? {
        points: p,
        closed: false
      } : null
    }
    return null
  }

  function generateCloud(input) {
    let src = (input.sourcePath || input.points || []).filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.y)).map(cp),
      closed = !!input.closed,
      min = Math.max(.01, Number(input.minArc) || 10),
      max = Math.max(min, Number(input.maxArc) || min * 1.5);
    if (max > min * 3) max = min * 3;
    if (src.length > 1 && near(src[0], src[src.length - 1])) {
      src.pop();
      closed = true
    }
    if (src.length < 2) return {
      ok: false,
      error: 'Revision cloud path needs at least two distinct points.'
    };
    const edges = [];
    for (let i = 1; i < src.length; i++) edges.push([src[i - 1], src[i]]);
    if (closed) edges.push([src[src.length - 1], src[0]]);
    const segs = [],
      target = (min + max) / 2,
      sign = (Number(input.direction) || 1) >= 0 ? 1 : -1,
      mag = Math.tan(Math.PI / 8);
    for (const [a, b] of edges) {
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      if (L < EPS) continue;
      let count = Math.max(1, Math.round(L / target));
      while (L / count > max) count++;
      while (count > 1 && L / count < min) count--;
      for (let j = 0; j < count; j++) {
        const t0 = j / count,
          t1 = (j + 1) / count,
          sega = {
            x: a.x + (b.x - a.x) * t0,
            y: a.y + (b.y - a.y) * t0
          },
          segb = {
            x: a.x + (b.x - a.x) * t1,
            y: a.y + (b.y - a.y) * t1
          };
        segs.push({
          a: sega,
          b: segb,
          bulge: sign * mag
        })
      }
    }
    if (!segs.length) return {
      ok: false,
      error: 'Revision cloud path is too short.'
    };
    let pts, bulges;
    if (closed) {
      pts = segs.map(s => cp(s.a));
      bulges = segs.map(s => s.bulge)
    } else {
      pts = [cp(segs[0].a), ...segs.map(s => cp(s.b))];
      bulges = [...segs.map(s => s.bulge), 0]
    }
    return {
      ok: true,
      pts,
      bulges,
      closed,
      minArc: min,
      maxArc: max,
      style: String(input.style || 'NORMAL').toUpperCase(),
      direction: sign,
      sourcePath: src
    }
  }

  function makeRevcloud(input, styleFrom = null) {
    const r = generateCloud(input);
    if (!r.ok) return r;
    return {
      ok: true,
      object: R.applyDefaults({
        type: 'revcloud',
        pts: r.pts,
        bulges: r.bulges,
        closed: r.closed,
        minArc: r.minArc,
        maxArc: r.maxArc,
        approxArc: Number(input.approxArc) || ((r.minArc + r.maxArc) / 2),
        style: r.style,
        direction: r.direction,
        sourcePath: deep(r.sourcePath),
        revcloudMetadata: {
          schema: 'iCAD-REVCLOUD-v0.4',
          createdAt: new Date().toISOString()
        },
        color: styleFrom?.color || S.state.color,
        lw: styleFrom?.lw || S.state.lw,
        linetype: styleFrom?.linetype || 'CONTINUOUS',
        layer: styleFrom?.layer || S.layers.current
      })
    }
  }

  function reverseRevcloud(o) {
    if (o?.type !== 'revcloud') return false;
    o.bulges = (o.bulges || []).map(x => -Number(x || 0));
    o.direction = -(Number(o.direction) || 1);
    return true
  }

  function regenerateRevcloud(o, opt = {}) {
    if (o?.type !== 'revcloud') return {
      ok: false,
      error: 'Not a revision cloud.'
    };
    const src = opt.sourcePath || o.sourcePath || o.pts,
      r = makeRevcloud({
        sourcePath: src,
        closed: opt.closed ?? o.closed,
        minArc: opt.minArc ?? o.minArc,
        maxArc: opt.maxArc ?? o.maxArc,
        style: opt.style ?? o.style,
        direction: opt.direction ?? o.direction
      }, o);
    if (r.ok) {
      const keep = {
        entityId: o.entityId,
        layer: o.layer,
        color: o.color,
        lw: o.lw
      };
      Object.assign(o, r.object, keep)
    }
    return r
  }

  function dxfRevcloud(o) {
    const pts = o.pts || [],
      bulges = o.bulges || [];
    let s = `0\nLWPOLYLINE\n8\n${R.dxfLayer(o)}\n${typeof G.a1DxfPropCodes==='function'?G.a1DxfPropCodes(o):''}90\n${pts.length}\n70\n${o.closed?1:0}\n`;
    for (let i = 0; i < pts.length; i++) s += `10\n${pts[i].x}\n20\n${-pts[i].y}\n42\n${Number(bulges[i])||0}\n`;
    const meta = {
      v: 4,
      entityId: o.entityId || '',
      minArc: o.minArc,
      maxArc: o.maxArc,
      style: o.style,
      direction: o.direction,
      sourcePath: o.sourcePath || [],
      closed: !!o.closed
    };
    return s + `1001\nICAD\n1000\nICAD_REVCLOUD_V04=${JSON.stringify(meta)}\n`
  }

  function revcloudFromDxfPairs(pairs) {
    let meta = {};
    for (const q of pairs.filter(x => x[0] === '1000').map(x => x[1]))
      if (String(q).startsWith('ICAD_REVCLOUD_V04=')) {
        try {
          meta = JSON.parse(String(q).slice(18))
        } catch (_) {
          /* 合理忽略：可選設定/中繼資料解析，失敗用預設值 */
        }
      } const pts = [],
      bulges = [];
    for (let i = 0; i < pairs.length; i++)
      if (pairs[i][0] === '10') {
        let y = null,
          bl = 0;
        for (let j = i + 1; j < pairs.length && pairs[j][0] !== '10'; j++) {
          if (pairs[j][0] === '20' && y === null) y = -Number(pairs[j][1]);
          if (pairs[j][0] === '42') bl = Number(pairs[j][1]) || 0
        }
        if (y !== null) {
          pts.push({
            x: Number(pairs[i][1]),
            y
          });
          bulges.push(bl)
        }
      } const o = R.applyDefaults({
      type: 'revcloud',
      pts,
      bulges,
      closed: (parseInt(pairs.find(x => x[0] === '70')?.[1] || '0') & 1) !== 0,
      minArc: Number(meta.minArc) || 10,
      maxArc: Number(meta.maxArc) || 15,
      style: String(meta.style || 'NORMAL').toUpperCase(),
      direction: Number(meta.direction) || 1,
      sourcePath: deep(meta.sourcePath || []),
      entityId: meta.entityId || undefined,
      layer: String(pairs.find(x => x[0] === '8')?.[1] || '0').toUpperCase()
    });
    return o
  }

  function simplifyPath(points, tol) {
    const out = [];
    for (const p of points || []) {
      if (!out.length || Math.hypot(p.x - out[out.length - 1].x, p.y - out[out.length - 1].y) >= tol) out.push(cp(p));
      if (out.length >= MAX_FREEHAND_POINTS) break
    }
    return out
  }
  window.__iCAD_HATCH_REVCLOUD_V04__ = {
    version: 'iCAD HATCH & REVCLOUD AutoCAD Functional Alignment v0.4',
    limits: {
      MAX_BOUNDARY_ENTITIES,
      MAX_HATCH_LINES,
      MAX_FREEHAND_POINTS
    },
    pathOf,
    stitch,
    classify,
    resolveObjects,
    resolvePick,
    rowsToLoops,
    createHatchFromLoops,
    makeHatch,
    refreshAssociative,
    syncCompat,
    drawHatch,
    drawRevcloud,
    bbox: entityBBox,
    hit(o, p, tol) {
      return o?.type === 'hatch' ? hatchContains(o, p) : o?.type === 'revcloud' ? hitRev(o, p, tol) : false
    },
    RevisionCloudGenerator: generateCloud,
    makeRevcloud,
    reverseRevcloud,
    regenerateRevcloud,
    sourcePath,
    simplifyPath,
    dxfRevcloud,
    revcloudFromDxfPairs,
    qa() {
      return {
        formalHatch: true,
        boundaryResolver: true,
        patterns: ['SOLID', 'ANSI31', 'USER', 'GRADIENT'],
        islands: ['NORMAL', 'OUTER', 'IGNORE'],
        associative: true,
        revcloudModes: ['RECTANGULAR', 'POLYGONAL', 'FREEHAND', 'OBJECT'],
        revcloudBulges: true,
        maxBoundaryEntities: MAX_BOUNDARY_ENTITIES,
        maxHatchLines: MAX_HATCH_LINES
      }
    }
  };
})();
