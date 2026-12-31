// 026-03 P1 practical drafting systems (hatch/boundary, block attributes,
// layout/viewport, DXF). Split verbatim from 026-a1-text-annotation.js
// (second IIFE, unchanged); it shares no locals with the A1/D1 parts.
import {
  __ICAD_CMD_PASS,
  __iCADDrawSnapshot,
  __iCADRegisterCommandModule,
  __iCADRegisterDrawModule,
  activeEditObjects,
  arcData,
  clonePaperState,
  ctx,
  currentLayoutObjects,
  currentViewport,
  dist,
  downloadText,
  drawGhost,
  dxfNum,
  geometryTolerance,
  getBlockDefinition,
  historyPrepare,
  historyRollback,
  icadArrayMaterialize,
  layerRecord,
  layoutScr,
  log,
  makeViewport,
  normalizeColor,
  objectColor,
  resolveColor,
  rotatePoint,
  safeBlockName,
  scalePoint,
  scr,
  showHelpPanel,
  viewportScreenRect
} from '../platform/core/core.js';
import {
  G,
  R,
  S
} from '../platform/core/state.js';

(() => {
  'use strict';
  const P1_VERSION = 'iCAD 3.1 P1 Practical Drafting Systems';
  const p1 = {
    gapTolerance: 0.5,
    defaultPattern: 'ANSI31',
    defaultScale: 1,
    defaultAngle: 45,
    defaultIsland: 'NORMAL',
    stats: {
      boundaries: 0,
      hatches: 0,
      hatchSync: 0,
      attributes: 0,
      viewports: 0,
      dxfExtras: 0
    },
    lastParsed: null
  };
  const p1Clone = v => JSON.parse(JSON.stringify(v));
  const p1Num = (v, fb = 0, min = -Infinity, max = Infinity) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fb
  };
  const p1Bool = (v, fb = true) => {
    const s = String(v ?? '').toUpperCase();
    if (['ON', 'TRUE', '1', 'YES', 'Y'].includes(s)) return true;
    if (['OFF', 'FALSE', '0', 'NO', 'N'].includes(s)) return false;
    return fb
  };
  const p1Dec = v => String(v ?? '').replace(/_/g, ' ');
  const p1Transaction = (label, fn) => {
    historyPrepare(label);
    try {
      const r = fn();
      R.historyCommit();
      return r
    } catch (e) {
      historyRollback();
      throw e
    }
  };

  function p1SignedArea(pts) {
    let a = 0;
    for (let i = 0; i < pts.length - 1; i++) a += pts[i].x * pts[i + 1].y - pts[i + 1].x * pts[i].y;
    return a / 2
  }

  function p1Centroid(pts) {
    let x = 0,
      y = 0,
      n = Math.max(1, pts.length - 1);
    for (let i = 0; i < n; i++) {
      x += pts[i].x;
      y += pts[i].y
    }
    return {
      x: x / n,
      y: y / n
    }
  }

  function p1PointInPoly(p, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i],
        b = poly[j];
      if (((a.y > p.y) !== (b.y > p.y)) && (p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y || 1e-12) + a.x)) c = !c
    }
    return c
  }

  function p1Close(pts, tol = p1.gapTolerance) {
    const out = (pts || []).map(q => ({
      x: +q.x,
      y: +q.y
    }));
    if (out.length < 3) return null;
    if (dist(out[0], out[out.length - 1]) <= tol) out[out.length - 1] = p1Clone(out[0]);
    else out.push(p1Clone(out[0]));
    return out
  }

  function p1EntityPath(o) {
    if (!o) return null;
    const t = String(o.type || '').toLowerCase();
    if (t === 'line' || t === 'xline') return [p1Clone(o.a), p1Clone(o.b)];
    if (t === 'arc') {
      const ad = arcData(o);
      if (!ad) return [p1Clone(o.a), p1Clone(o.m), p1Clone(o.b)];
      let start = ad.aa,
        end = ad.ba;
      if (ad.ccw) {
        while (end < start) end += Math.PI * 2
      } else {
        while (end > start) end -= Math.PI * 2
      }
      const span = end - start,
        n = Math.max(12, Math.ceil(Math.abs(span) * 16 / Math.PI)),
        out = [];
      for (let i = 0; i <= n; i++) {
        const a = start + span * i / n;
        out.push({
          x: ad.c.x + Math.cos(a) * ad.r,
          y: ad.c.y + Math.sin(a) * ad.r
        })
      }
      return out
    }
    const pts = R.v300OutlinePoints(o);
    return pts && pts.length ? pts.map(p => p1Clone(p)) : null
  }

  /** @returns {any[]} */
  function p1StitchPaths(items, tol = p1.gapTolerance) {
    tol = Math.max(typeof geometryTolerance === 'number' ? geometryTolerance : 1e-6, p1Num(tol, p1.gapTolerance, 0, 1e6));
    const loops = [],
      open = [];
    for (const it of items) {
      const pts = p1EntityPath(it.object || it);
      if (!pts || pts.length < 2) continue;
      const rec = {
        pts,
        sourceId: it.sourceId || it.object?.entityId || it.entityId
      };
      if (dist(pts[0], pts[pts.length - 1]) <= tol && pts.length >= 4) {
        rec.pts = p1Close(pts, tol);
        loops.push(rec)
      } else open.push(rec)
    }
    while (open.length) {
      let cur = open.shift(),
        pts = cur.pts.slice(),
        ids = [cur.sourceId].filter(Boolean),
        progress = true;
      while (progress && open.length) {
        progress = false;
        const end = pts[pts.length - 1],
          start = pts[0];
        for (let i = 0; i < open.length; i++) {
          const q = open[i],
            qa = q.pts[0],
            qb = q.pts[q.pts.length - 1];
          if (dist(end, qa) <= tol) {
            pts.push(...q.pts.slice(1));
            ids.push(q.sourceId);
            open.splice(i, 1);
            progress = true;
            break
          }
          if (dist(end, qb) <= tol) {
            pts.push(...q.pts.slice(0, -1).reverse());
            ids.push(q.sourceId);
            open.splice(i, 1);
            progress = true;
            break
          }
          if (dist(start, qb) <= tol) {
            pts = q.pts.slice(0, -1).concat(pts);
            ids.push(q.sourceId);
            open.splice(i, 1);
            progress = true;
            break
          }
          if (dist(start, qa) <= tol) {
            pts = q.pts.slice(1).reverse().concat(pts);
            ids.push(q.sourceId);
            open.splice(i, 1);
            progress = true;
            break
          }
        }
        if (dist(pts[0], pts[pts.length - 1]) <= tol) {
          pts = p1Close(pts, tol);
          break
        }
      }
      if (pts.length >= 4 && dist(pts[0], pts[pts.length - 1]) <= tol) loops.push({
        pts,
        sourceIds: ids
      });
    }
    return loops
  }

  function p1SelectedItems(arr = activeEditObjects()) {
    G.v300EnsureStableIds(arr);
    return [...S.selected].filter(i => arr[i]).map(i => ({
      object: arr[i],
      sourceId: arr[i].entityId,
      index: i
    }))
  }

  function p1ClassifyLoops(recs) {
    const rows = recs.map((r, i) => ({
      ...r,
      i,
      area: Math.abs(p1SignedArea(r.pts)),
      centroid: p1Centroid(r.pts),
      depth: 0,
      parent: -1
    })).sort((a, b) => b.area - a.area);
    for (let i = 0; i < rows.length; i++) {
      let parent = -1;
      for (let j = 0; j < i; j++)
        if (p1PointInPoly(rows[i].centroid, rows[j].pts)) {
          parent = j;
          break
        } rows[i].parent = parent;
      rows[i].depth = parent < 0 ? 0 : rows[parent].depth + 1
    }
    return rows
  }

  /** @param {any} scope @param {any} gap */
  function p1MakeBoundary(scope = 'SELECTED', gap = p1.gapTolerance) {
    const arr = activeEditObjects(),
      ids = G.v300ScopeObjects(scope);
    if (!ids.length) {
      log('MAKEBOUNDARY: no objects');
      return 0
    }
    const currentLayer = typeof layerRecord === 'function' ? layerRecord(S.layers.current) : S.layers.items?.[S.layers.current];
    if (currentLayer?.locked || currentLayer?.frozen) {
      log('BOUNDARY: current layer is locked or frozen');
      return 0
    }
    G.v300EnsureStableIds(arr);
    const items = ids.map(i => ({
      object: arr[i],
      sourceId: arr[i].entityId,
      index: i
    }));
    if (items.some(x => typeof R.isObjectLocked === 'function' && R.isObjectLocked(x.object))) {
      log('BOUNDARY: source object or layer is locked');
      return 0
    }
    const recs = p1StitchPaths(items, p1Num(gap, p1.gapTolerance, 0, 1e6));
    if (!recs.length) {
      log(`BOUNDARY: no closed loop within gap tolerance ${gap}`);
      return 0
    }
    const start = arr.length;
    p1Transaction('P1 Make Boundary', () => {
      for (const r of recs) arr.push(R.applyDefaults({
        type: 'boundary',
        pts: r.pts,
        closed: true,
        sourceEntityIds: r.sourceIds || [r.sourceId].filter(Boolean),
        gapTolerance: +gap || 0,
        layer: S.layers.current,
        color: S.state.color,
        lw: S.state.lw,
        linetype: S.state.linetype
      }))
    });
    S.selected.clear();
    for (let i = start; i < arr.length; i++) S.selected.add(i);
    G.v300EnsureStableIds(arr);
    p1.stats.boundaries += recs.length;
    R.draw();
    log(`BOUNDARY P1: ${recs.length} loop(s), gap ${gap}`);
    return recs.length
  }

  function p1HatchRecord(outer, islands, sourceIds, opts = {}) {
    const pat = String(opts.pattern || p1.defaultPattern || 'ANSI31').toUpperCase(),
      loops = [p1Clone(outer), ...(islands || []).map(p1Clone)],
      refs = [...new Set((sourceIds || []).filter(Boolean))];
    if (window.__iCAD_HATCH_REVCLOUD_V04__?.createHatchFromLoops) return window.__iCAD_HATCH_REVCLOUD_V04__.createHatchFromLoops(loops, refs, {
      pattern: pat,
      scale: p1Num(opts.scale, p1.defaultScale, .001, 1e6),
      angle: p1Num(opts.angle, p1.defaultAngle, -36000, 36000),
      color: opts.color || S.state.color,
      islandMode: String(opts.islandMode || p1.defaultIsland || 'NORMAL').toUpperCase(),
      associative: opts.associative !== false,
      origin: {
        x: p1Num(opts.origin?.x, 0),
        y: p1Num(opts.origin?.y, 0)
      }
    });
    return R.applyDefaults({
      type: 'hatch',
      pts: p1Clone(outer),
      closed: true,
      pattern: pat,
      patternType: pat === 'SOLID' ? 'SOLID' : 'PREDEFINED',
      angle: p1Num(opts.angle, p1.defaultAngle, -36000, 36000),
      scale: p1Num(opts.scale, p1.defaultScale, .001, 1e6),
      spacing: 10,
      transparency: 0,
      associative: opts.associative !== false,
      boundaryLoops: loops.map((pts, i) => ({
        pts,
        depth: i ? 1 : 0,
        role: i ? 'HOLE' : 'OUTER'
      })),
      islandMode: String(opts.islandMode || p1.defaultIsland || 'NORMAL').toUpperCase(),
      origin: {
        x: p1Num(opts.origin?.x, 0),
        y: p1Num(opts.origin?.y, 0)
      },
      drawOrder: 0,
      sourceBoundaryRefs: refs,
      hatchLoops: loops,
      hatchPattern: pat,
      hatchScale: p1Num(opts.scale, p1.defaultScale, .001, 1e6),
      hatchAngle: p1Num(opts.angle, p1.defaultAngle, -36000, 36000),
      hatchOrigin: {
        x: p1Num(opts.origin?.x, 0),
        y: p1Num(opts.origin?.y, 0)
      },
      sourceEntityIds: refs,
      assocStatus: 'ok',
      layer: S.layers.current,
      color: opts.color || S.state.color,
      lw: S.state.lw,
      linetype: S.state.linetype
    })
  }

  /** @param {any} pattern @param {any} scale @param {any} angle @param {any} color @param {any} islandMode @param {any} associative */
  function p1ApplyHatch(pattern = 'ANSI31', scale = 1, angle = 45, color = S.state.fill || S.state.color, islandMode = p1.defaultIsland, associative = true) {
    const arr = activeEditObjects(),
      items = p1SelectedItems(arr),
      currentLayer = typeof layerRecord === 'function' ? layerRecord(S.layers.current) : S.layers.items?.[S.layers.current];
    if (currentLayer?.locked || currentLayer?.frozen) {
      log('HATCHAPPLY: current layer is locked or frozen');
      return 0
    }
    if (!items.length) {
      log('HATCHAPPLY: select boundary objects');
      return 0
    }
    if (items.some(x => typeof R.isObjectLocked === 'function' && R.isObjectLocked(x.object))) {
      log('HATCHAPPLY: boundary object or layer is locked');
      return 0
    }
    const loops = p1ClassifyLoops(p1StitchPaths(items, p1.gapTolerance));
    if (!loops.length) {
      log('HATCHAPPLY: no closed boundary');
      return 0
    }
    const starts = arr.length,
      created = [];
    p1Transaction('P1 Hatch Apply', () => {
      for (let i = 0; i < loops.length; i++) {
        const row = loops[i];
        if (row.depth % 2 !== 0) continue;
        const islands = loops.filter(x => x.parent === i && x.depth === row.depth + 1).map(x => x.pts);
        const ids = [];
        [row, ...loops.filter(x => x.parent === i)].forEach(x => {
          if (x.sourceIds) ids.push(...x.sourceIds);
          if (x.sourceId) ids.push(x.sourceId)
        });
        const h = p1HatchRecord(row.pts, islands, ids, {
          pattern,
          scale,
          angle,
          color,
          islandMode,
          associative
        });
        arr.push(h);
        created.push(h)
      }
    });
    S.selected.clear();
    for (let i = starts; i < arr.length; i++) S.selected.add(i);
    G.v300EnsureStableIds(arr);
    p1.stats.hatches += created.length;
    R.draw();
    log(`HATCHAPPLY P1 ${String(pattern).toUpperCase()}: ${created.length} hatch(es)`);
    return created.length
  }

  function p1ApplyGradient(color1 = S.state.fill || S.state.color, color2 = '#FFFFFF', angle = 0, associative = true) {
    const arr = activeEditObjects(),
      items = p1SelectedItems(arr),
      currentLayer = typeof layerRecord === 'function' ? layerRecord(S.layers.current) : S.layers.items?.[S.layers.current];
    if (currentLayer?.locked || currentLayer?.frozen) {
      log('GRADIENT: current layer is locked or frozen');
      return 0
    }
    if (!items.length) {
      log('GRADIENT: select boundary objects');
      return 0
    }
    if (items.some(x => typeof R.isObjectLocked === 'function' && R.isObjectLocked(x.object))) {
      log('GRADIENT: boundary object or layer is locked');
      return 0
    }
    const loops = p1ClassifyLoops(p1StitchPaths(items, p1.gapTolerance));
    if (!loops.length) {
      log('GRADIENT: no closed boundary');
      return 0
    }
    const c1 = normalizeColor?.(color1) || color1 || S.state.color || '#FFFFFF',
      c2 = normalizeColor?.(color2) || color2 || '#FFFFFF',
      a = p1Num(angle, 0, -36000, 36000),
      starts = arr.length,
      created = [];
    p1Transaction('P1 Gradient Apply', () => {
      for (let i = 0; i < loops.length; i++) {
        const row = loops[i];
        if (row.depth % 2 !== 0) continue;
        const islands = loops.filter(x => x.parent === i && x.depth === row.depth + 1).map(x => x.pts),
          ids = [];
        [row, ...loops.filter(x => x.parent === i)].forEach(x => {
          if (x.sourceIds) ids.push(...x.sourceIds);
          if (x.sourceId) ids.push(x.sourceId)
        });
        const g = p1HatchRecord(row.pts, islands, ids, {
          pattern: 'GRADIENT',
          scale: 1,
          angle: a,
          color: c1,
          islandMode: p1.defaultIsland,
          associative
        });
        g.pattern = 'GRADIENT';
        g.patternType = 'GRADIENT';
        g.hatchPattern = 'GRADIENT';
        g.gradientColor2 = c2;
        g.gradient = true;
        g.gradientType = 'linear';
        g.gradientColors = [c1, c2];
        g.gradientAngle = a;
        g.fill = true;
        g.posterSolid = true;
        if (typeof G.f1NormalizeFillSpec === 'function') {
          g.fillStyle = G.f1NormalizeFillSpec({
            type: 'linear',
            angle: a,
            stops: [{
              offset: 0,
              color: c1
            }, {
              offset: 1,
              color: c2
            }],
            opacity: 1
          });
          g.gradientStops = g.fillStyle.stops
        }
        arr.push(g);
        created.push(g)
      }
    });
    S.selected.clear();
    for (let i = starts; i < arr.length; i++) S.selected.add(i);
    G.v300EnsureStableIds(arr);
    R.draw();
    log(`GRADIENT P1: ${created.length} gradient fill(s)`);
    return created.length
  }

  function p1SelectedHatches() {
    const arr = activeEditObjects();
    return [...S.selected].map(i => ({
      i,
      o: arr[i]
    })).filter(x => (x.o?.type === 'hatch' || x.o?.hatch) && Array.isArray(x.o.hatchLoops || [x.o.pts]))
  }

  function p1EditHatch(opts = {}) {
    const hs = p1SelectedHatches();
    if (!hs.length) {
      log('HATCHEDIT: select hatch objects');
      return 0
    }
    let n = 0;
    p1Transaction('P1 Hatch Edit', () => {
      for (const {
          o
        }
        of hs) {
        if (R.isObjectLocked(o)) continue;
        if (opts.pattern) {
          o.hatchPattern = String(opts.pattern).toUpperCase();
          o.pattern = o.hatchPattern
        }
        if (opts.scale != null) {
          o.hatchScale = p1Num(opts.scale, o.hatchScale || 1, .001, 1e6);
          o.scale = o.hatchScale
        }
        if (opts.angle != null) {
          o.hatchAngle = p1Num(opts.angle, o.hatchAngle || 0, -36000, 36000);
          o.angle = o.hatchAngle
        }
        if (opts.color) {
          o.fillColor = normalizeColor(opts.color) || o.fillColor;
          o.color = opts.color
        }
        if (opts.islandMode) o.islandMode = String(opts.islandMode).toUpperCase();
        if (opts.associative != null) o.associative = !!opts.associative;
        if (opts.origin) {
          o.hatchOrigin = {
            x: p1Num(opts.origin.x, 0),
            y: p1Num(opts.origin.y, 0)
          };
          o.origin = p1Clone(o.hatchOrigin)
        };
        n++
      }
    });
    R.draw();
    log(`HATCHEDIT P1: ${n}`);
    return n
  }

  function p1SyncHatches(redraw = false) {
    const arr = S.objects,
      byId = new Map(arr.filter(o => o?.entityId).map(o => [o.entityId, o]));
    let n = 0;
    for (const h of arr) {
      if (h?.type === 'hatch' && window.__iCAD_HATCH_REVCLOUD_V04__) {
        if (window.__iCAD_HATCH_REVCLOUD_V04__.refreshAssociative(h, byId)) n++;
        continue
      }
      if (!h?.hatch || !h.associative || !Array.isArray(h.sourceEntityIds) || !h.sourceEntityIds.length) continue;
      const src = h.sourceEntityIds.map(id => byId.get(id)).filter(Boolean);
      if (src.length !== h.sourceEntityIds.length) {
        h.assocStatus = 'missing';
        continue
      }
      const loops = p1ClassifyLoops(p1StitchPaths(src, p1.gapTolerance));
      const outer = loops.find(x => x.depth % 2 === 0);
      if (!outer) {
        h.assocStatus = 'open';
        continue
      }
      h.pts = p1Clone(outer.pts);
      h.hatchLoops = [p1Clone(outer.pts), ...loops.filter(x => x.parent === loops.indexOf(outer) && x.depth === outer.depth + 1).map(x => p1Clone(x.pts))];
      h.assocStatus = 'ok';
      n++
    }
    p1.stats.hatchSync += n;
    if (redraw) R.draw();
    return n
  }

  function p1BuildClipPath(o) {
    const loops = (o.hatchLoops && o.hatchLoops.length ? o.hatchLoops : [o.pts]).filter(Boolean);
    ctx.beginPath();
    for (const loop of loops) {
      if (!loop.length) continue;
      let s = scr(loop[0]);
      ctx.moveTo(s.x, s.y);
      for (let i = 1; i < loop.length; i++) {
        s = scr(loop[i]);
        ctx.lineTo(s.x, s.y)
      }
      ctx.closePath()
    }
    return loops
  }

  function p1StrokePattern(o, b) {
    const a = scr({
        x: b.minx,
        y: b.miny
      }),
      c = scr({
        x: b.maxx,
        y: b.maxy
      }),
      x0 = Math.min(a.x, c.x) - 160,
      x1 = Math.max(a.x, c.x) + 160,
      y0 = Math.min(a.y, c.y) - 160,
      y1 = Math.max(a.y, c.y) + 160,
      scale = Math.max(3, (o.hatchScale || 1) * 10 * S.layoutView.s),
      origin = o.hatchOrigin || {
        x: 0,
        y: 0
      },
      base = (o.hatchAngle || 0) * Math.PI / 180,
      pat = String(o.hatchPattern || 'ANSI31').toUpperCase();
    const sets = pat === 'GRID' || pat === 'CROSS' ? [base, base + Math.PI / 2] : pat === 'ANSI32' ? [base, base + Math.PI / 2] : pat === 'ANSI37' ? [base, base + Math.PI / 3, base - Math.PI / 3] : [base];
    ctx.strokeStyle = resolveColor(o.fillColor || o.color || '#ffffff', o);
    ctx.globalAlpha = .5;
    ctx.lineWidth = Math.max(.5, R.resolveLineweight(o) * .65);
    for (const ang of sets) {
      const ux = Math.cos(ang),
        uy = Math.sin(ang),
        nx = -uy,
        ny = ux,
        diag = Math.hypot(x1 - x0, y1 - y0),
        cx = (x0 + x1) / 2 + (origin.x || 0) * S.layoutView.s,
        cy = (y0 + y1) / 2 + (origin.y || 0) * S.layoutView.s;
      for (let k = -diag; k <= diag; k += scale) {
        ctx.beginPath();
        ctx.moveTo(cx + nx * k - ux * diag, cy + ny * k - uy * diag);
        ctx.lineTo(cx + nx * k + ux * diag, cy + ny * k + uy * diag);
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
  }
  const p1DrawPatternBase = R.drawPattern;
  R.drawPattern = function (o) {
    if (!o?.hatch || !o.hatchLoops) return p1DrawPatternBase(o);
    const b = R.bbox(o);
    ctx.save();
    const loops = p1BuildClipPath(o),
      mode = String(o.islandMode || 'NORMAL').toUpperCase();
    if (mode === 'IGNORE' && loops.length > 1) {
      o = {
        ...o,
        hatchLoops: [loops[0]]
      };
      ctx.restore();
      ctx.save();
      p1BuildClipPath(o);
      ctx.clip()
    } else ctx.clip(mode === 'NORMAL' || mode === 'OUTER' ? 'evenodd' : 'nonzero');
    if (String(o.hatchPattern || 'ANSI31').toUpperCase() === 'SOLID') {
      const a = scr({
          x: b.minx,
          y: b.miny
        }),
        c = scr({
          x: b.maxx,
          y: b.maxy
        });
      ctx.fillStyle = resolveColor(o.fillColor || o.color || '#ffffff', o);
      ctx.globalAlpha = .62;
      ctx.fillRect(Math.min(a.x, c.x) - 10, Math.min(a.y, c.y) - 10, Math.abs(c.x - a.x) + 20, Math.abs(c.y - a.y) + 20);
      ctx.globalAlpha = 1
    } else p1StrokePattern(o, b);
    ctx.restore()
  };
  const p1MoveObjBase = R.moveObj;
  R.moveObj = function (o, dx, dy) {
    const r = p1MoveObjBase(o, dx, dy),
      q = r || o;
    if (o?.hatchLoops) {
      for (const loop of o.hatchLoops)
        for (const p of loop) {
          p.x += dx;
          p.y += dy
        }
      if (o.hatchOrigin) {
        o.hatchOrigin.x += dx;
        o.hatchOrigin.y += dy
      }
    }
    if (o?.type === 'hatch' && Array.isArray(o.boundaryLoops)) {
      for (const loop of o.boundaryLoops)
        for (const p of loop.pts || []) {
          p.x += dx;
          p.y += dy
        }
      if (o.origin) {
        o.origin.x += dx;
        o.origin.y += dy
      }
      o.associative = false;
      o.sourceBoundaryRefs = [];
      o.sourceEntityIds = []
    }
    if (q?.type === 'revcloud' && Array.isArray(q.sourcePath))
      for (const p of q.sourcePath) {
        p.x += dx;
        p.y += dy
      }
    return r
  };
  const p1RotateObjBase = R.rotateObj;
  R.rotateObj = function (o, c, a) {
    const r = p1RotateObjBase(o, c, a);
    const q = r || o;
    if (q?.hatchLoops) q.hatchLoops = q.hatchLoops.map(loop => loop.map(p => rotatePoint(p, c, a)));
    if (q?.hatchOrigin) q.hatchOrigin = rotatePoint(q.hatchOrigin, c, a);
    if (q?.type === 'hatch' && Array.isArray(q.boundaryLoops)) {
      q.boundaryLoops = q.boundaryLoops.map(loop => ({
        ...loop,
        pts: (loop.pts || []).map(p => rotatePoint(p, c, a))
      }));
      if (q.origin) q.origin = rotatePoint(q.origin, c, a);
      q.associative = false;
      q.sourceBoundaryRefs = [];
      q.sourceEntityIds = []
    }
    if (q?.type === 'revcloud' && Array.isArray(q.sourcePath)) q.sourcePath = q.sourcePath.map(p => rotatePoint(p, c, a));
    return q
  };
  const p1ScaleObjBase = R.scaleObj;
  R.scaleObj = function (o, c, f) {
    const r = p1ScaleObjBase(o, c, f);
    const q = r || o;
    if (q?.hatchLoops) q.hatchLoops = q.hatchLoops.map(loop => loop.map(p => scalePoint(p, c, f)));
    if (q?.hatchOrigin) q.hatchOrigin = scalePoint(q.hatchOrigin, c, f);
    if (q?.type === 'hatch' && Array.isArray(q.boundaryLoops)) {
      q.boundaryLoops = q.boundaryLoops.map(loop => ({
        ...loop,
        pts: (loop.pts || []).map(p => scalePoint(p, c, f))
      }));
      if (q.origin) q.origin = scalePoint(q.origin, c, f);
      q.associative = false;
      q.sourceBoundaryRefs = [];
      q.sourceEntityIds = []
    }
    if (q?.type === 'revcloud') {
      if (Array.isArray(q.sourcePath)) q.sourcePath = q.sourcePath.map(p => scalePoint(p, c, f));
      q.minArc = Math.abs((q.minArc || 0) * f);
      q.maxArc = Math.abs((q.maxArc || 0) * f)
    }
    return q
  };
  const p1DrawBase = __iCADDrawSnapshot();
  __iCADRegisterDrawModule('p1DrawBase', function (__nextDraw, ...args) {
    p1SyncHatches(false);
    return __nextDraw(...args)
  });
  const p1OutlineBase = R.v300OutlinePoints;
  R.v300OutlinePoints = function (o) {
    if ((o?.type === 'hatch' || o?.hatch) && o.pts) return p1Clone(o.pts);
    if (o?.type === 'revcloud' && Array.isArray(o.pts)) return p1Clone(o.pts);
    return p1OutlineBase(o)
  };

  /* Block attributes */
  function p1AttrDef(a = {}) {
    const flags = new Set(Array.isArray(a.flags) ? a.flags : String(a.flags || '').toUpperCase().split(/[,+|]/).filter(Boolean));
    return {
      id: a.id || a.attributeDefinitionId || '',
      tag: String(a.tag || '').trim().toUpperCase(),
      defaultValue: String(a.defaultValue ?? a.value ?? ''),
      prompt: String(a.prompt || a.tag || '').replace(/_/g, ' '),
      flags: [...flags],
      constant: !!a.constant || flags.has('CONSTANT'),
      invisible: !!a.invisible || flags.has('INVISIBLE'),
      verify: !!a.verify || flags.has('VERIFY'),
      preset: !!a.preset || flags.has('PRESET'),
      lockPosition: !!a.lockPosition || flags.has('LOCK_POSITION'),
      multiline: !!a.multiline || flags.has('MULTILINE'),
      position: a.position ? {
        x: p1Num(a.position.x, 0),
        y: p1Num(a.position.y, 0)
      } : {
        x: 0,
        y: 0
      },
      height: p1Num(a.height, 12, .1, 1e5),
      rotation: p1Num(a.rotation, 0),
      style: a.style || S.textStyles.current || 'Standard'
    }
  }

  function p1NormalizeBlocks() {
    if (window.__iCAD_BLOCK_ATTRIBUTE_V01__?.normalizeGraph) return window.__iCAD_BLOCK_ATTRIBUTE_V01__.normalizeGraph();
    for (const def of Object.values(S.blockDefinitions.items || {})) {
      def.attributes = (def.attributes || []).map(p1AttrDef);
      for (const o of S.objects)
        if (o?.type === 'block' && o.name === def.name) {
          o.attrs = o.attrs || {};
          for (const a of def.attributes)
            if (o.attrs[a.tag] === undefined) o.attrs[a.tag] = a.defaultValue
        }
    }
  }

  function p1AddAttr(args = []) {
    const name = safeBlockName(args[0] || S.blockDefinitions.current),
      tag = String(args[1] || '').toUpperCase(),
      def = getBlockDefinition(name);
    if (!def || !tag) {
      log('ATTDEF: ATTDEF block TAG default prompt flags x y height');
      return false
    }
    const a = p1AttrDef({
      tag,
      defaultValue: p1Dec(args[2]),
      prompt: p1Dec(args[3] || tag),
      flags: args[4] || '',
      position: {
        x: p1Num(args[5], 0),
        y: p1Num(args[6], 0)
      },
      height: p1Num(args[7], 12, .1, 1e5)
    });
    p1Transaction('P1 Attribute Definition', () => {
      def.attributes = def.attributes || [];
      const i = def.attributes.findIndex(x => String(x.tag).toUpperCase() === tag);
      if (i >= 0) def.attributes[i] = a;
      else def.attributes.push(a);
      def.updatedAt = new Date().toISOString();
      p1SyncAttrs(name, false)
    });
    p1.stats.attributes++;
    R.draw();
    log(`ATTDEF ${name}.${tag}`);
    return true
  }

  function p1SyncAttrs(name = '', remove = false, redraw = true) {
    let n = 0;
    for (const o of S.objects) {
      if (!o || o.type !== 'block' || (name && o.name !== name)) continue;
      const def = getBlockDefinition(o.name);
      if (!def || R.isObjectLocked(o)) continue;
      o.attrs = o.attrs || {};
      const tags = new Set();
      for (const raw of def.attributes || []) {
        const a = p1AttrDef(raw);
        tags.add(a.tag);
        if (a.constant) o.attrs[a.tag] = a.defaultValue;
        else if (o.attrs[a.tag] === undefined) o.attrs[a.tag] = a.defaultValue
      }
      if (remove)
        for (const k of Object.keys(o.attrs))
          if (!tags.has(k)) delete o.attrs[k];
      n++
    }
    if (redraw) R.draw();
    return n
  }

  function p1EditAttrs(args = []) {
    const tag = String(args[0] || '').toUpperCase(),
      val = p1Dec(args.slice(1).join(' ')),
      refs = [...S.selected].map(i => activeEditObjects()[i]).filter(o => o?.type === 'block');
    if (!tag || !refs.length) {
      log('ATTEDIT: select block reference(s), ATTEDIT TAG value');
      return 0
    }
    let n = 0;
    p1Transaction('P1 Attribute Edit', () => {
      for (const o of refs) {
        if (R.isObjectLocked(o)) continue;
        const a = (getBlockDefinition(o.name)?.attributes || []).map(p1AttrDef).find(x => x.tag === tag);
        if (a?.constant) continue;
        o.attrs = o.attrs || {};
        o.attrs[tag] = val;
        n++
      }
    });
    R.draw();
    log(`ATTEDIT ${tag}: ${n}`);
    return n
  }

  /** @returns {any} */
  function p1InsertAttr(args = []) {
    const name = safeBlockName(args[0] || S.blockDefinitions.current),
      x = p1Num(args[1], 0),
      y = p1Num(args[2], 0),
      scale = p1Num(args[3], 1, .001, 1e6),
      pairs = args.slice(4),
      values = {};
    for (const q of pairs) {
      const m = String(q).match(/^([^=]+)=(.*)$/);
      if (m) values[m[1].toUpperCase()] = p1Dec(m[2])
    }
    let o;
    p1Transaction('P1 Insert Attribute Block', () => {
      o = R.insertBlockReference(name, {
        x,
        y
      }, scale);
      if (!o) return;
      const def = getBlockDefinition(name);
      for (const a0 of def?.attributes || []) {
        const a = p1AttrDef(a0);
        o.attrs[a.tag] = a.constant ? a.defaultValue : (values[a.tag] ?? a.defaultValue)
      }
    });
    R.draw();
    return o
  }
  const p1InsertBlockBase = R.insertBlockReference;
  R.insertBlockReference = function (name, p, scale = 1) {
    const o = p1InsertBlockBase(name, p, scale);
    if (o) {
      const def = getBlockDefinition(o.name);
      o.attrs = o.attrs || {};
      for (const a0 of def?.attributes || []) {
        const a = p1AttrDef(a0);
        o.attrs[a.tag] = a.constant ? a.defaultValue : (o.attrs[a.tag] ?? a.defaultValue)
      }
    }
    return o
  };
  R.addBlockAttribute = function (args) {
    return p1AddAttr(args)
  };
  R.syncBlockAttributes = function (name = '') {
    const n = p1Transaction('P1 Attribute Sync', () => p1SyncAttrs(name, false, false));
    R.draw();
    log(`ATTSYNC: ${n}`);
    return n
  };
  R.editBlockAttribute = function (args) {
    return p1EditAttrs(args)
  };
  const p1DrawBlockBase = R.drawBlockReference;
  R.drawBlockReference = function (o, hi = false) {
    if (!o || o.type !== 'block') return p1DrawBlockBase(o, hi);
    const api = window.__iCAD_BLOCK_ATTRIBUTE_V01__;
    if (api) {
      const saved = o.attrs;
      o.attrs = {};
      const ok = p1DrawBlockBase(o, hi);
      o.attrs = saved;
      api.drawReferenceAttributes(o, hi);
      return ok
    }
    const attrs = o.attrs || {},
      saved = o.attrs;
    o.attrs = {};
    const ok = p1DrawBlockBase(o, hi);
    o.attrs = saved;
    const def = getBlockDefinition(o.name);
    if (def) {
      ctx.save();
      ctx.fillStyle = hi ? '#66aeea' : objectColor(o);
      for (const raw of def.attributes || []) {
        const a = p1AttrDef(raw);
        if (a.invisible) continue;
        const val = a.constant ? a.defaultValue : (attrs[a.tag] ?? a.defaultValue);
        const sc = o.scale || 1,
          sy = o.scaleY || sc,
          rot = o.rotation || 0,
          lp = {
            x: a.position.x * sc,
            y: a.position.y * sy
          },
          rp = rotatePoint(lp, {
            x: 0,
            y: 0
          }, rot),
          wp = {
            x: o.p.x + rp.x,
            y: o.p.y + rp.y
          },
          sp = scr(wp);
        ctx.font = `${Math.max(1,a.height*Math.abs(sc)*S.view.s)}px ${S.textStyles.items[a.style]?.font||'Arial'}`;
        ctx.textAlign = 'left';
        ctx.fillText(String(val), sp.x, sp.y)
      }
      ctx.restore()
    }
    return ok
  };

  /* Viewport and layout */
  function p1ViewportPoly(vp) {
    return Array.isArray(vp.clipPts) && vp.clipPts.length >= 3 ? vp.clipPts : null
  }
  const p1IsVisibleBase = R.isObjectVisible;
  R.isObjectVisible = function (o) {
    if (!p1IsVisibleBase(o)) return false;
    if (S.viewportRenderTarget) {
      const frozen = new Set((S.viewportRenderTarget.frozenLayers || []).map(x => String(x).toUpperCase()));
      if (frozen.has(String(o.layer || '0').toUpperCase())) return false
    }
    return true
  };
  R.pointInViewport = function (p, vp) {
    const poly = p1ViewportPoly(vp);
    return poly ? p1PointInPoly(p, poly) : p.x >= vp.x && p.x <= vp.x + vp.w && p.y >= vp.y && p.y <= vp.y + vp.h
  };

  function p1ViewportPath(vp) {
    const poly = p1ViewportPoly(vp);
    ctx.beginPath();
    if (poly) {
      const s = layoutScr(poly[0]);
      ctx.moveTo(s.x, s.y);
      for (let i = 1; i < poly.length; i++) {
        const p = layoutScr(poly[i]);
        ctx.lineTo(p.x, p.y)
      }
      ctx.closePath()
    } else {
      const r = viewportScreenRect(vp);
      ctx.rect(r.x, r.y, r.w, r.h)
    }
  }
  R.drawLayoutViewports = function () {
    const lay = R.getActiveLayout();
    lay.viewports.forEach((vp, vi) => {
      const r = viewportScreenRect(vp),
        isActive = vi === S.activeViewportIndex,
        showFrame = S.viewportEdit || S.plotSettings.viewportFrame || S.selectedViewportIndex === vi,
        bg = '#ffffff';
      ctx.save();
      p1ViewportPath(vp);
      ctx.clip();
      ctx.fillStyle = bg;
      ctx.fillRect(Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h));
      if (vp.on !== false && vp.visible !== false) {
        S.viewportRenderTarget = vp;
        S.objects.forEach((o, i) => R.drawObj(o, S.viewportEdit && isActive && (S.selected.has(i) || i === S.hoverIndex)));
        if (S.viewportEdit && isActive) {
          if (S.temp) R.drawObj(S.temp, true);
          drawGhost()
        }
        S.viewportRenderTarget = null
      }
      ctx.restore();
      if (showFrame) {
        ctx.save();
        ctx.lineWidth = isActive ? 2 : 1;
        ctx.strokeStyle = S.viewportEdit && isActive ? '#949aa0' : (S.selectedViewportIndex === vi ? '#66aeea' : '#a8aeb4');
        ctx.setLineDash(vp.locked ? [6, 4] : []);
        p1ViewportPath(vp);
        ctx.stroke();
        ctx.setLineDash([]);
        if (S.viewportEdit && isActive) {
          ctx.fillStyle = '#b0b6bc';
          ctx.font = '12px Arial';
          ctx.fillText('MSPACE ' + (vi + 1) + (vp.locked ? ' LOCK' : ''), r.x + 6, r.y + 16)
        }
        ctx.restore()
      }
    })
  };

  function p1VpClip(args = []) {
    const vp = currentViewport(),
      op = String(args[0] || 'SELECTED').toUpperCase();
    if (['OFF', 'NONE', 'RECT'].includes(op)) {
      p1Transaction('Viewport Clip Off', () => delete vp.clipPts);
      R.draw();
      log('VPCLIP OFF');
      return true
    }
    const arr = currentLayoutObjects(),
      i = [...S.selected].find(k => arr[k] && G.v300IsClosed(arr[k])),
      o = arr[i];
    if (!o) {
      log('VPCLIP: select a closed paper-space object');
      return false
    }
    const pts = R.v300OutlinePoints(o);
    p1Transaction('Viewport Nonrect Clip', () => {
      vp.clipPts = p1Close(pts, geometryTolerance)
    });
    p1.stats.viewports++;
    R.draw();
    log('VPCLIP: nonrectangular viewport clip applied');
    return true
  }

  function p1VpFreeze(args = [], freeze = true) {
    const vp = currentViewport(),
      layer = String(args[0] || S.layers.current || '0').toUpperCase();
    vp.frozenLayers = vp.frozenLayers || [];
    p1Transaction('Viewport Layer State', () => {
      const s = new Set(vp.frozenLayers.map(x => String(x).toUpperCase()));
      if (freeze) s.add(layer);
      else s.delete(layer);
      vp.frozenLayers = [...s]
    });
    R.draw();
    log(`VP${freeze?'FREEZE':'THAW'} ${layer}`)
  }

  function p1VpAnno(args = []) {
    const n = p1Num(args[0], 1, .001, 1e6),
      vp = currentViewport();
    p1Transaction('Viewport Annotation Scale', () => vp.annotationScale = n);
    R.draw();
    log(`VPANNOSCALE ${n}`)
  }

  function p1SetAnnotative(args = []) {
    const on = p1Bool(args[0], true),
      arr = activeEditObjects();
    let n = 0;
    p1Transaction('Annotative Property', () => {
      for (const i of S.selected) {
        const o = arr[i];
        if (o && ['text', 'mtext', 'dimension', 'leader', 'centermark'].includes(o.type) && !R.isObjectLocked(o)) {
          o.annotative = on;
          n++
        }
      }
    });
    R.draw();
    log(`ANNOTATIVE ${on?'ON':'OFF'}: ${n}`)
  }
  const p1DrawObjBase = R.drawObj;
  R.drawObj = function (o, hi = false) {
    if (S.viewportRenderTarget && o?.annotative && ['text', 'mtext', 'dimension', 'leader', 'centermark'].includes(o.type)) {
      const c = {
        ...o,
        size: (o.size || 22) * (S.viewportRenderTarget.annotationScale || 1),
        arrowSize: (o.arrowSize || 6) * (S.viewportRenderTarget.annotationScale || 1)
      };
      return p1DrawObjBase(c, hi)
    }
    return p1DrawObjBase(o, hi)
  };

  /* DXF practical round-trip: HATCH, ATTDEF/ATTRIB, paper entities, VIEWPORT */
  function p1DxfProp(o) {
    return typeof G.a1DxfPropCodes === 'function' ? G.a1DxfPropCodes(o) : ''
  }

  function p1HatchOut(o) {
    const formal = o?.type === 'hatch',
      rawLoops = formal ? (o.boundaryLoops || []).map(x => x.pts || x) : (o.hatchLoops?.length ? o.hatchLoops : [o.pts]),
      loops = rawLoops.filter(x => Array.isArray(x) && x.length >= 3),
      pat = String(o.pattern || o.hatchPattern || 'ANSI31').toUpperCase(),
      ptype = String(o.patternType || '').toUpperCase(),
      gradient = ptype === 'GRADIENT' || pat === 'GRADIENT',
      solid = ptype === 'SOLID' || pat === 'SOLID' || gradient,
      angle = Number(o.angle ?? o.hatchAngle ?? 0) || 0,
      scale = Math.max(.000001, Number(o.scale ?? o.hatchScale ?? 1) || 1),
      spacing = Math.max(.000001, Number(o.spacing ?? 10) || 10),
      origin = o.origin || o.hatchOrigin || {
        x: 0,
        y: 0
      },
      mode = String(o.islandMode || 'NORMAL').toUpperCase(),
      refs = o.sourceBoundaryRefs || o.sourceEntityIds || [];
    let s = `0\nHATCH\n8\n${R.dxfLayer(o)}\n${p1DxfProp(o)}2\n${gradient?'SOLID':pat}\n70\n${solid?1:0}\n71\n${o.associative?1:0}\n91\n${loops.length}\n`;
    for (const loop0 of loops) {
      let loop = p1Clone(loop0 || []);
      if (loop.length > 1 && dist(loop[0], loop[loop.length - 1]) < geometryTolerance) loop.pop();
      s += `92\n2\n72\n0\n73\n1\n93\n${loop.length}\n`;
      for (const p of loop) s += `10\n${p.x}\n20\n${-p.y}\n42\n0\n`;
      s += '97\n0\n'
    }
    s += `52\n${angle}\n41\n${scale}\n75\n${{NORMAL:0,OUTER:1,IGNORE:2}[mode]??0}\n76\n${ptype==='USER'?0:1}\n`;
    if (!solid) {
      const a = (pat === 'ANSI31' ? 45 : angle) * Math.PI / 180,
        off = spacing * scale;
      s += `78\n1\n53\n${pat==='ANSI31'?45+angle:angle}\n43\n${origin.x||0}\n44\n${-(origin.y||0)}\n45\n${-Math.sin(a)*off}\n46\n${-Math.cos(a)*off}\n79\n0\n`
    }
    s += `98\n1\n10\n${origin.x||0}\n20\n${-(origin.y||0)}\n`;
    if (gradient) s += `450\n1\n451\n0\n452\n0\n453\n2\n460\n${angle*Math.PI/180}\n461\n0\n462\n0\n470\nLINEAR\n`;
    else if (solid) s += `450\n0\n451\n0\n452\n0\n453\n0\n460\n0\n461\n0\n462\n0\n470\nLINEAR\n`;
    const meta = {
      v: 4,
      entityId: o.entityId || '',
      pattern: pat,
      patternType: gradient ? 'GRADIENT' : (solid ? 'SOLID' : ptype || 'PREDEFINED'),
      spacing,
      color: o.color || o.fillColor || S.state.color,
      gradientColor2: o.gradientColor2 || '#FFFFFF',
      transparency: Number(o.transparency) || 0,
      sourceBoundaryRefs: refs,
      associative: !!o.associative,
      islandMode: mode,
      origin,
      drawOrder: Number(o.drawOrder) || 0
    };
    return s + `1001\nICAD\n1000\nICAD_HATCH_V04=${JSON.stringify(meta)}\n`;
  }

  function p1AttDefOut(a0, layer = '0') {
    const api = window.__iCAD_BLOCK_ATTRIBUTE_V01__;
    if (api?.dxfAttdef) return api.dxfAttdef(a0, layer);
    const a = p1AttrDef(a0),
      flags = (a.invisible ? 1 : 0) | (a.constant ? 2 : 0) | (a.verify ? 4 : 0) | (a.preset ? 8 : 0);
    return `0\nATTDEF\n8\n${a.layer||layer}\n10\n${a.position.x}\n20\n${-a.position.y}\n30\n0\n40\n${a.height}\n1\n${a.defaultValue}\n3\n${a.prompt}\n2\n${a.tag}\n70\n${flags}\n50\n${-a.rotation}\n7\n${a.style}\n`
  }

  function p1AttribOut(a0, val, block) {
    const api = window.__iCAD_BLOCK_ATTRIBUTE_V01__;
    if (api?.dxfAttrib) return api.dxfAttrib(a0, val, block);
    const a = p1AttrDef(a0),
      flags = (a.invisible ? 1 : 0) | (a.constant ? 2 : 0) | (a.verify ? 4 : 0) | (a.preset ? 8 : 0),
      sc = block.scale || 1,
      sy = block.scaleY || sc,
      rot = block.rotation || 0,
      lp = {
        x: a.position.x * sc,
        y: a.position.y * sy
      },
      rp = rotatePoint(lp, {
        x: 0,
        y: 0
      }, rot),
      p = {
        x: block.p.x + rp.x,
        y: block.p.y + rp.y
      };
    return `0\nATTRIB\n8\n${a.layer||R.dxfLayer(block)}\n10\n${p.x}\n20\n${-p.y}\n30\n0\n40\n${a.height*Math.abs(sc)}\n1\n${val}\n2\n${a.tag}\n70\n${flags}\n50\n${-(a.rotation+rot*180/Math.PI)}\n7\n${a.style}\n`
  }
  const p1EntityOutBase = R.v300DxfEntityOut;
  R.v300DxfEntityOut = function (o) {
    if (o?.type === 'array' && window.__iCAD_ARRAY_V01__) return icadArrayMaterialize(o).map(q => R.v300DxfEntityOut(q)).join('');
    if (o?.type === 'hatch' || (o?.hatch && o.hatchLoops)) return p1HatchOut(o);
    if (o?.type === 'revcloud' && window.__iCAD_HATCH_REVCLOUD_V04__) return window.__iCAD_HATCH_REVCLOUD_V04__.dxfRevcloud(o);
    if (o?.type === 'block') {
      const api = window.__iCAD_BLOCK_ATTRIBUTE_V01__;
      if (api?.dxfInsert) return api.dxfInsert(o);
      let s = `0\nINSERT\n8\n${R.dxfLayer(o)}\n${window.__iCAD_DXF_PROPERTY_CODES_V01__?.(o)||''}2\n${o.name}\n66\n1\n10\n${o.p.x}\n20\n${-o.p.y}\n30\n0\n41\n${o.scale||1}\n42\n${o.scaleY||o.scale||1}\n43\n1\n50\n${-(o.rotation||0)*180/Math.PI}\n`;
      const def = getBlockDefinition(o.name);
      for (const raw of def?.attributes || []) {
        const a = p1AttrDef(raw),
          val = a.constant ? a.defaultValue : (o.attrs?.[a.tag] ?? a.defaultValue);
        s += p1AttribOut(a, val, o)
      }
      return s + '0\nSEQEND\n8\n' + R.dxfLayer(o) + '\n'
    }
    const out = p1EntityOutBase(o);
    return out && o?.entityId ? out + (out.includes('1001\nICAD\n') ? `1000\nICAD_ID=${o.entityId}\n` : `1001\nICAD\n1000\nICAD_ID=${o.entityId}\n`) : out
  };

  function p1PaperCodes(s, layout) {
    const marker = `8\n`;
    const at = s.indexOf(marker);
    if (at < 0) return s;
    const nl = s.indexOf('\n', at + 2);
    return s.slice(0, nl + 1) + `67\n1\n410\n${layout}\n` + s.slice(nl + 1)
  }

  function p1ViewportOut(vp, name, index) {
    const c = {
        x: vp.x + vp.w / 2,
        y: vp.y + vp.h / 2
      },
      clip = vp.clipPts || [];
    let s = `0\nVIEWPORT\n8\nVIEWPORTS\n67\n1\n410\n${name}\n10\n${c.x}\n20\n${-c.y}\n40\n${vp.w}\n41\n${vp.h}\n45\n${vp.view?.s||1}\n68\n1\n69\n${index+1}\n90\n${vp.locked?1:0}\n1000\n${JSON.stringify({view:vp.view,frozenLayers:vp.frozenLayers||[],annotationScale:vp.annotationScale||1,clipPts:clip})}\n`;
    return s
  }
  R.v300DxfExportString = function () {
    G.v300EnsureStableIds();
    p1NormalizeBlocks();
    let blocks = '0\nSECTION\n2\nBLOCKS\n';
    for (const [name, def] of Object.entries(S.blockDefinitions.items || {})) {
      blocks += `0\nBLOCK\n8\n0\n2\n${name}\n70\n0\n10\n0\n20\n0\n30\n0\n3\n${name}\n1\n\n`;
      for (const o of def.objects || []) blocks += R.v300DxfEntityOut(o);
      for (const a of def.attributes || []) blocks += p1AttDefOut(a);
      blocks += '0\nENDBLK\n8\n0\n'
    }
    blocks += '0\nENDSEC\n';
    let ents = '0\nSECTION\n2\nENTITIES\n';
    for (const o of S.objects.filter(R.isObjectVisible)) ents += R.v300DxfEntityOut(o);
    for (const [name, lay] of Object.entries(S.layouts.items || {})) {
      for (const o of lay.layoutObjects || []) ents += p1PaperCodes(R.v300DxfEntityOut(o), name);
      (lay.viewports || []).forEach((vp, i) => ents += p1ViewportOut(vp, name, i))
    }
    ents += '0\nENDSEC\n0\nEOF\n';
    return '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n' + R.v300DxfLayerTable() + blocks + ents
  };
  R.exportDXF = function () {
    const txt = R.v300DxfExportString();
    downloadText(G.v300DownloadName('dxf'), txt, 'application/dxf');
    log('EXPORTDXF P1')
  };
  const p1EntityBase = R.v300DxfEntity;
  R.v300DxfEntity = function (type, pairs, vertices = []) {
    type = String(type || '').toUpperCase();
    if (type === 'ATTDEF' || type === 'ATTRIB') {
      const flags = parseInt(G.v300DxfGet(pairs, 70, '0')) || 0,
        meta = {};
      for (const q of G.v300DxfAll(pairs, 1000)) {
        const z = String(q);
        if (z.startsWith('ICAD_ATTRDEF_ID=')) meta.id = z.slice(16);
        if (z.startsWith('ICAD_ATTRREF_ID=')) meta.entityId = z.slice(16);
        if (z.startsWith('ICAD_ATTRDEF_REF=')) meta.definitionId = z.slice(17)
      }
      return {
        type: type === 'ATTDEF' ? 'p1attdef' : 'p1attrib',
        ...meta,
        tag: String(G.v300DxfGet(pairs, 2, '')).toUpperCase(),
        value: G.v300DxfGet(pairs, 1, ''),
        defaultValue: G.v300DxfGet(pairs, 1, ''),
        prompt: G.v300DxfGet(pairs, 3, ''),
        flags: [...(flags & 1 ? ['INVISIBLE'] : []), ...(flags & 2 ? ['CONSTANT'] : []), ...(flags & 4 ? ['VERIFY'] : []), ...(flags & 8 ? ['PRESET'] : [])],
        position: G.v300DxfPoint(pairs),
        height: dxfNum(G.v300DxfGet(pairs, 40), 12),
        rotation: -dxfNum(G.v300DxfGet(pairs, 50), 0) * Math.PI / 180,
        style: G.v300DxfGet(pairs, 7, 'Standard'),
        lockPosition: parseInt(G.v300DxfGet(pairs, 280, '0')) === 1
      }
    }
    if (type === 'VIEWPORT') {
      let data = {};
      try {
        data = JSON.parse(G.v300DxfGet(pairs, 1000, '{}'))
      } catch (e) {
        /* 合理忽略：可選設定/中繼資料解析，失敗用預設值 */
      }
      return {
        type: 'p1viewport',
        layout: G.v300DxfGet(pairs, 410, 'A4'),
        x: dxfNum(G.v300DxfGet(pairs, 10)) - dxfNum(G.v300DxfGet(pairs, 40)) / 2,
        y: -dxfNum(G.v300DxfGet(pairs, 20)) - dxfNum(G.v300DxfGet(pairs, 41)) / 2,
        w: dxfNum(G.v300DxfGet(pairs, 40), 100),
        h: dxfNum(G.v300DxfGet(pairs, 41), 100),
        locked: (parseInt(G.v300DxfGet(pairs, 90, '0')) & 1) !== 0,
        ...data
      }
    }
    if (type === 'HATCH') {
      const loops = [];
      for (let i = 0; i < pairs.length; i++) {
        if (pairs[i][0] !== '93') continue;
        const count = Math.max(0, parseInt(pairs[i][1]) || 0),
          loop = [];
        let j = i + 1;
        while (j < pairs.length && loop.length < count) {
          if (pairs[j][0] === '10') {
            let y = null;
            for (let k = j + 1; k < Math.min(pairs.length, j + 5); k++)
              if (pairs[k][0] === '20') {
                y = pairs[k][1];
                break
              } if (y != null) loop.push({
              x: +pairs[j][1],
              y: - +y
            })
          }
          j++
        }
        if (loop.length) {
          loop.push(p1Clone(loop[0]));
          loops.push(loop)
        }
        i = j - 1
      }
      let origin = {
        x: 0,
        y: 0
      };
      const oi = pairs.findIndex(x => x[0] === '98');
      if (oi >= 0) {
        for (let i = oi + 1; i < pairs.length; i++)
          if (pairs[i][0] === '10') {
            origin.x = +pairs[i][1] || 0;
            for (let j = i + 1; j < Math.min(pairs.length, i + 4); j++)
              if (pairs[j][0] === '20') {
                origin.y = -(+pairs[j][1] || 0);
                break
              } break
          }
      }
      let meta = {};
      for (const q of G.v300DxfAll(pairs, 1000))
        if (String(q).startsWith('ICAD_HATCH_V04=')) {
          try {
            meta = JSON.parse(String(q).slice(15))
          } catch (e) {
            /* 合理忽略：可選設定/中繼資料解析，失敗用預設值 */
          }
        } const pat = meta.pattern || G.v300DxfGet(pairs, 2, 'SOLID'),
        mode = meta.islandMode || ({
          0: 'NORMAL',
          1: 'OUTER',
          2: 'IGNORE'
        } [parseInt(G.v300DxfGet(pairs, 75, '0'))] || 'NORMAL'),
        gradient = parseInt(G.v300DxfGet(pairs, 450, '0')) === 1;
      if (loops.length) {
        const obj = R.applyDefaults({
          type: 'hatch',
          pts: p1Clone(loops[0]),
          closed: true,
          pattern: pat,
          patternType: meta.patternType || (gradient ? 'GRADIENT' : (parseInt(G.v300DxfGet(pairs, 70, '0')) ? 'SOLID' : 'PREDEFINED')),
          angle: dxfNum(G.v300DxfGet(pairs, 52), 0),
          scale: dxfNum(G.v300DxfGet(pairs, 41), 1),
          spacing: Number(meta.spacing) || 10,
          color: meta.color || S.state.color,
          gradientColor2: meta.gradientColor2 || '#FFFFFF',
          transparency: Number(meta.transparency) || 0,
          associative: meta.associative ?? (parseInt(G.v300DxfGet(pairs, 71, '0')) === 1),
          boundaryLoops: loops.map((pts, i) => ({
            pts,
            depth: i ? 1 : 0,
            role: i ? 'HOLE' : 'OUTER'
          })),
          islandMode: mode,
          origin: meta.origin || origin,
          drawOrder: Number(meta.drawOrder) || 0,
          sourceBoundaryRefs: meta.sourceBoundaryRefs || [],
          entityId: meta.entityId || undefined,
          layer: String(G.v300DxfGet(pairs, 8, '0')).toUpperCase(),
          assocStatus: 'ok'
        });
        obj.hatchLoops = loops;
        obj.hatchPattern = obj.pattern;
        obj.hatchScale = obj.scale;
        obj.hatchAngle = obj.angle;
        obj.hatchOrigin = p1Clone(obj.origin);
        obj.sourceEntityIds = p1Clone(obj.sourceBoundaryRefs);
        return obj
      }
    }
    if (type === 'LWPOLYLINE') {
      for (const q of G.v300DxfAll(pairs, 1000))
        if (String(q).startsWith('ICAD_REVCLOUD_V04=')) return window.__iCAD_HATCH_REVCLOUD_V04__?.revcloudFromDxfPairs?.(pairs) || p1EntityBase(type, pairs, vertices)
    }

    const o = p1EntityBase(type, pairs, vertices);
    if (o) {
      for (const q of G.v300DxfAll(pairs, 1000))
        if (String(q).startsWith('ICAD_ID=')) o.entityId = String(q).slice(8);
      if (parseInt(G.v300DxfGet(pairs, 67, '0')) === 1) {
        o.paperSpace = true;
        o.layout = G.v300DxfGet(pairs, 410, 'A4')
      }
    }
    return o
  };
  const p1ParseBase = R.v300ParseDxf;
  R.v300ParseDxf = function (src) {
    const r = p1ParseBase(src),
      clean = [],
      layoutsData = {};
    let lastBlock = null;
    for (const o of r.entities) {
      if (o?.type === 'block') {
        lastBlock = o;
        clean.push(o);
        continue
      }
      if (o?.type === 'p1attrib') {
        if (lastBlock) {
          lastBlock.attrs = lastBlock.attrs || {};
          lastBlock.attrs[o.tag] = o.value;
          lastBlock._importAttributeRows = lastBlock._importAttributeRows || [];
          lastBlock._importAttributeRows.push(o)
        }
        continue
      }
      lastBlock = null;
      if (o?.type === 'p1viewport') {
        const n = o.layout || 'A4';
        layoutsData[n] = layoutsData[n] || {
          layoutObjects: [],
          viewports: []
        };
        const v = {
          ...o
        };
        delete v.type;
        delete v.layout;
        layoutsData[n].viewports.push(v);
        continue
      }
      if (o?.paperSpace) {
        const n = o.layout || 'A4';
        layoutsData[n] = layoutsData[n] || {
          layoutObjects: [],
          viewports: []
        };
        delete o.paperSpace;
        delete o.layout;
        layoutsData[n].layoutObjects.push(o);
        continue
      }
      clean.push(o)
    }
    r.entities = clean;
    r.warnings = (r.warnings || []).filter(x => !/^SEQEND:/.test(x));
    for (const def of Object.values(r.defs || {})) {
      const attrs = [];
      def.objects = (def.objects || []).filter(o => {
        if (o?.type === 'p1attdef') {
          attrs.push(p1AttrDef(o));
          return false
        }
        return true
      });
      def.attributes = attrs
    }
    r.layoutsData = layoutsData;
    p1.lastParsed = r;
    return r
  };
  const p1ImportBase = R.v300ImportDxfText;
  R.v300ImportDxfText = function (src, name = 'import.dxf') {
    const r = p1ImportBase(src, name),
      ex = p1.lastParsed?.layoutsData || {};
    for (const [n, d] of Object.entries(ex)) {
      if (!S.layouts.items[n]) S.layouts.items[n] = {
        name: n,
        paper: clonePaperState(),
        viewports: [],
        layoutObjects: [],
        titleFields: {
          ...S.titleBlockDefaults,
          sheet: n
        }
      };
      S.layouts.items[n].layoutObjects = d.layoutObjects || [];
      if (d.viewports?.length) S.layouts.items[n].viewports = d.viewports
    }
    p1NormalizeBlocks();
    p1.stats.dxfExtras += Object.keys(ex).length;
    R.draw();
    r.layouts = Object.keys(ex).length;
    return r
  };
  R.importDxfText = R.v300ImportDxfText;

  /* State and commands */
  const p1HistoryBase = R.historyState,
    p1HistorySigBase = R.historySignature,
    p1RestoreBase = R.restoreHistoryState;
  R.historyState = function () {
    const s = p1HistoryBase();
    s.p1State = p1Clone({
      gapTolerance: p1.gapTolerance,
      defaultPattern: p1.defaultPattern,
      defaultScale: p1.defaultScale,
      defaultAngle: p1.defaultAngle,
      defaultIsland: p1.defaultIsland
    });
    s.layouts = p1Clone(S.layouts);
    return s
  };
  R.historySignature = function (st) {
    try {
      return G.historySignatureHash({
        p1State: st.p1State,
        layouts: st.layouts
      }, p1HistorySigBase(st))
    } catch (e) {
      return p1HistorySigBase(st)
    }
  };
  R.restoreHistoryState = function (st) {
    p1RestoreBase(st);
    if (st?.p1State) Object.assign(p1, st.p1State);
    if (st?.layouts) S.layouts = p1Clone(st.layouts);
    p1NormalizeBlocks();
    p1SyncHatches(false)
  };

  function p1RunQa() {
    const saved = {
        h: R.historyState(),
        u: S.undoStack.slice(),
        r: S.redoStack.slice(),
        p: S.historyPending
      },
      cases = [],
      add = (n, pass, d = {}) => cases.push({
        name: n,
        pass: !!pass,
        details: d
      });
    try {
      S.objects = [R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 100,
          y: 0
        }
      }), R.applyDefaults({
        type: 'line',
        a: {
          x: 100,
          y: 0
        },
        b: {
          x: 100,
          y: 60
        }
      }), R.applyDefaults({
        type: 'line',
        a: {
          x: 100,
          y: 60
        },
        b: {
          x: 0,
          y: 60
        }
      }), R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 60
        },
        b: {
          x: .2,
          y: .1
        }
      })];
      S.selected = new Set([0, 1, 2, 3]);
      S.undoStack = [];
      S.redoStack = [];
      add('Gap-tolerant mixed segment boundary', p1MakeBoundary('SELECTED', .5) === 1, {
        count: S.objects.length
      });
      const b = S.objects[4];
      S.selected = new Set([4]);
      add('Pattern hatch creation', p1ApplyHatch('ANSI31', 1.5, 30, '#00FFFF', 'NORMAL', true) === 1, S.objects[5]);
      const h = S.objects[5];
      add('Hatch stores associative loop and origin', h.associative && h.hatchLoops.length === 1 && h.hatchPattern === 'ANSI31', h);
      R.moveObj(S.objects[0], 0, 10);
      p1SyncHatches(false);
      add('Associative hatch detects changed/open source safely', ['ok', 'open'].includes(h.assocStatus), h.assocStatus);
      R.cadUndo();
      add('Boundary/Hatch operations participate in Undo', S.objects.length < 6, {
        objects: S.objects.length
      });
      R.cadRedo();
      S.objects = [];
      S.selected.clear();
      S.blockDefinitions = {
        current: 'QA_BLOCK',
        items: {
          QA_BLOCK: {
            name: 'QA_BLOCK',
            base: {
              x: 0,
              y: 0
            },
            objects: [R.applyDefaults({
              type: 'rect',
              a: {
                x: 0,
                y: 0
              },
              b: {
                x: 40,
                y: 20
              }
            })],
            attributes: []
          }
        }
      };
      p1AddAttr(['QA_BLOCK', 'ID', '001', 'Identifier', 'PRESET', '5', '10', '8']);
      p1AddAttr(['QA_BLOCK', 'TYPE', 'FIXED', 'Type', 'CONSTANT', '5', '18', '8']);
      const br = p1InsertAttr(['QA_BLOCK', '20', '30', '1', 'ID=A12']);
      add('Attribute definition and valued insertion', br?.attrs?.ID === 'A12' && br?.attrs?.TYPE === 'FIXED', br);
      S.selected = new Set([0]);
      p1EditAttrs(['ID', 'B99']);
      add('Attribute edit updates nonconstant value', S.objects[0].attrs.ID === 'B99', S.objects[0].attrs);
      p1EditAttrs(['TYPE', 'BAD']);
      add('Constant attribute resists reference edit', S.objects[0].attrs.TYPE === 'FIXED', S.objects[0].attrs);
      R.cadUndo();
      R.cadRedo();
      add('Attribute edits support Undo/Redo', S.objects[0].attrs.ID === 'B99', S.objects[0].attrs);
      S.layouts = {
        current: 'QA_LAYOUT',
        items: {
          QA_LAYOUT: {
            name: 'QA_LAYOUT',
            paper: clonePaperState(),
            viewports: [makeViewport(10, 10, 100, 80, 'Viewport 1')],
            layoutObjects: [R.applyDefaults({
              type: 'polygon',
              pts: [{
                x: 10,
                y: 10
              }, {
                x: 110,
                y: 10
              }, {
                x: 90,
                y: 90
              }, {
                x: 10,
                y: 70
              }, {
                x: 10,
                y: 10
              }],
              closed: true,
              paperSpace: true
            })],
            titleFields: {
              ...S.titleBlockDefaults
            }
          }
        }
      };
      S.currentSpace = 'LAYOUT';
      S.viewportEdit = false;
      S.activeViewportIndex = 0;
      S.selected = new Set([0]);
      p1VpClip(['SELECTED']);
      add('Nonrectangular viewport clip stored', currentViewport().clipPts?.length >= 4, currentViewport());
      p1VpFreeze(['DIM'], true);
      add('Per-viewport frozen layer stored', currentViewport().frozenLayers.includes('DIM'), currentViewport().frozenLayers);
      p1VpAnno(['2']);
      add('Viewport annotation scale stored', currentViewport().annotationScale === 2, currentViewport().annotationScale);
      S.objects.push(p1HatchRecord([{
        x: 0,
        y: 0
      }, {
        x: 20,
        y: 0
      }, {
        x: 20,
        y: 20
      }, {
        x: 0,
        y: 20
      }, {
        x: 0,
        y: 0
      }], [], [], {
        pattern: 'SOLID',
        associative: false
      }));
      const dxf = R.v300DxfExportString();
      add('DXF exports HATCH/ATTDEF/ATTRIB/VIEWPORT', /0\nHATCH\n/.test(dxf) && /0\nATTDEF\n/.test(dxf) && /0\nATTRIB\n/.test(dxf) && /0\nVIEWPORT\n/.test(dxf), {
        len: dxf.length
      });
      const parsed = R.v300ParseDxf(dxf);
      add('DXF parser restores block attribute definitions', parsed.defs.QA_BLOCK?.attributes?.length === 2, parsed.defs.QA_BLOCK);
      add('DXF parser restores layout viewport extras', parsed.layoutsData.QA_LAYOUT?.viewports?.length === 1, parsed.layoutsData);
      const payload = JSON.stringify(R.drawingPayload());
      S.objects = [];
      S.blockDefinitions = {
        current: '',
        items: {}
      };
      S.layouts = {
        current: 'A4',
        items: {
          A4: {
            name: 'A4',
            paper: null,
            viewports: [],
            layoutObjects: []
          }
        }
      };
      R.loadDraftJSONText(payload);
      p1NormalizeBlocks();
      add('SAVE/OPEN preserves attributes and viewport clip', !!S.blockDefinitions.items.QA_BLOCK && S.layouts.items.QA_LAYOUT?.viewports?.[0]?.clipPts?.length >= 4, {
        blocks: Object.keys(S.blockDefinitions.items),
        layouts: Object.keys(S.layouts.items)
      });
    } catch (e) {
      add('P1 probe execution', false, {
        error: e.message,
        stack: e.stack
      })
    } finally {
      S.historyPending = null;
      p1RestoreBase(saved.h);
      S.undoStack = saved.u;
      S.redoStack = saved.r;
      S.historyPending = saved.p;
      p1NormalizeBlocks();
      R.draw()
    }
    return {
      version: P1_VERSION,
      status: cases.every(x => x.pass) ? 'PASS' : 'FAIL',
      passed: cases.filter(x => x.pass).length,
      total: cases.length,
      cases,
      stats: p1Clone(p1.stats),
      timestamp: new Date().toISOString()
    }
  }
  __iCADRegisterCommandModule('p1CmdBase', function (raw) {
    const text = String(raw || '').trim(),
      parts = text.split(/\s+/),
      head = String(parts[0] || '').toUpperCase(),
      args = parts.slice(1);
    if (head === 'GAPTOL') {
      p1.gapTolerance = p1Num(args[0], p1.gapTolerance, 0, 1e6);
      log(`GAPTOL ${p1.gapTolerance}`);
      return
    }
    if (['MAKEBOUNDARY', 'BOUNDARYMAKE'].includes(head)) {
      p1MakeBoundary(args[0] || 'SELECTED', args[1] ?? p1.gapTolerance);
      return
    }
    if (head === 'HATCHAPPLY') {
      p1ApplyHatch(args[0] || p1.defaultPattern, args[1] ?? p1.defaultScale, args[2] ?? p1.defaultAngle, args[3] || S.state.fill || S.state.color, args[4] || p1.defaultIsland, p1Bool(args[5], true));
      return
    }
    if (head === 'HATCHEDIT') {
      p1EditHatch({
        pattern: args[0],
        scale: args[1],
        angle: args[2],
        color: args[3],
        islandMode: args[4]
      });
      return
    }
    if (head === 'HATCHORIGIN') {
      p1EditHatch({
        origin: {
          x: args[0],
          y: args[1]
        }
      });
      return
    }
    if (head === 'HATCHASSOC') {
      p1EditHatch({
        associative: p1Bool(args[0], true)
      });
      return
    }
    if (head === 'HATCHUPDATE') {
      const n = p1SyncHatches(true);
      log(`HATCHUPDATE: ${n}`);
      return
    }
    if (['ATTDEF', 'BLOCKATTR', 'ATTRIBUTEDEF'].includes(head)) {
      p1AddAttr(args);
      return
    }
    if (['ATTEDIT', 'EATTEDIT'].includes(head)) {
      p1EditAttrs(args);
      return
    }
    if (['ATTSYNC', 'BLOCKSYNC'].includes(head)) {
      const remove = String(args[1] || '').toUpperCase() === 'REMOVE';
      const n = p1Transaction('P1 Attribute Sync', () => p1SyncAttrs(args[0] || '', remove, false));
      R.draw();
      log(`ATTSYNC: ${n}`);
      return
    }
    if (head === 'BINSERTATTR') {
      p1InsertAttr(args);
      return
    }
    if (head === 'VPCLIP') {
      p1VpClip(args);
      return
    }
    if (head === 'VPFREEZE') {
      p1VpFreeze(args, true);
      return
    }
    if (head === 'VPTHAW') {
      p1VpFreeze(args, false);
      return
    }
    if (head === 'VPANNOSCALE') {
      p1VpAnno(args);
      return
    }
    if (head === 'ANNOTATIVE') {
      p1SetAnnotative(args);
      return
    }
    if (['P1QA', 'DRAFTINGSYSTEMQA'].includes(head)) {
      const r = p1RunQa();
      showHelpPanel('iCAD 3.1 P1 Drafting Systems QA', [{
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
  p1NormalizeBlocks();
  const title = document.querySelector('.doc-title');
  if (title) title.textContent = 'iCAD 3.1　P1 Practical Drafting Systems｜Hatch · Attributes · Viewports';
  const badge = document.querySelector('.badge');
  if (badge) badge.textContent = '3.1: P1 Drafting';
  document.title = 'iCAD 3.1 | P1 Practical Drafting Systems | A1 Text & Annotation Styles | U1 AutoCAD Property Toolbar | M2 Polyline & Mixed Curve Corners | Selection Core';
  window.__iCAD_P1__ = {
    version: P1_VERSION,
    state: p1,
    makeBoundary: p1MakeBoundary,
    applyHatch: p1ApplyHatch,
    applyGradient: p1ApplyGradient,
    editHatch: p1EditHatch,
    syncHatches: p1SyncHatches,
    addAttribute: p1AddAttr,
    syncAttributes: p1SyncAttrs,
    editAttributes: p1EditAttrs,
    insertAttributeBlock: p1InsertAttr,
    clipViewport: p1VpClip,
    freezeViewportLayer: p1VpFreeze,
    setViewportAnnotationScale: p1VpAnno,
    runQa: p1RunQa,
    parse: R.v300ParseDxf
  };
  log(P1_VERSION + ' ready · Hatch/Boundary · Block Attributes · Layout/Viewport');
})();
