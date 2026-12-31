// 093-04 Trim/extend engine and v03 modify (stretch/mirror/break/divide/
// fillet/chamfer). Split from 093-command-interaction-v01.js (stmts 135-220).
import {
  activeEditObjects,
  arcData,
  arcFromParams,
  arcSweepData,
  cloneObj,
  dist,
  geometryTolerance,
  historyPrepare,
  hit,
  layerRecord,
  mirrorObj,
  rectToPline,
  selbox,
  styledEntity
} from '../platform/core/core.js';
import {
  G,
  R,
  S
} from '../platform/core/state.js';
import {
  CI,
  active
} from './093-00-context.js';
import {
  clonePoint,
  fmtNum,
  record
} from './093-01-shell-options.js';
import {
  beginTransaction,
  clearError,
  commitTransaction,
  setStage
} from './093-02-prompt-session.js';
import {
  V05,
  v05Styled
} from './093-03-dim-draw-offset.js';

/* ---------- TRIM / EXTEND canonical shared-geometry solvers v0.1 ---------- */
export const TE_EPS = Math.max(Number(geometryTolerance) || 1e-7, 1e-7),
  TE_SUPPORTED = new Set(['line', 'pline', 'arc', 'circle', 'ellipse', 'ellipsearc']);

function teType(o) {
  return String(o?.type || '').toLowerCase()
}

function teGetTrimExtendMode() {
  return typeof G.v313State !== 'undefined' && G.v313State ? Number(G.v313State.trimExtendMode) !== 0 : true
}
CI.teGetTrimExtendMode = teGetTrimExtendMode;
export function teSetTrimExtendMode(v) {
  if (typeof G.v313State !== 'undefined' && G.v313State) G.v313State.trimExtendMode = v ? 1 : 0;
  return v ? 1 : 0
}
export function teGetEdgeMode() {
  return typeof G.v313State !== 'undefined' && G.v313State ? Number(G.v313State.edgeMode) === 1 : false
}
export function teSetEdgeMode(v) {
  if (typeof G.v313State !== 'undefined' && G.v313State) G.v313State.edgeMode = v ? 1 : 0;
  if (CI.session) CI.session.edgeMode = !!v;
  return v ? 1 : 0
}

function teQuickActive(s = CI.session) {
  return !!s && CI.teGetTrimExtendMode() && !!s.boundaryAll
}

function teSupported(o, asTarget = true, command = 'TRIM') {
  const t = teType(o);
  if (!TE_SUPPORTED.has(t)) return false;
  if (t === 'pline' && (!V05.isLinearPolyline?.(o) || o.hasArcSegments)) return false;
  if (asTarget && command === 'TRIM' && t === 'pline' && o.closed) return false;
  if (asTarget && command === 'EXTEND' && (t === 'circle' || t === 'ellipse' || (t === 'pline' && o.closed))) return false;
  return true
}
export function teEnsureIds() {
  if (typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(S.objects)
}

function teIndexById(id) {
  return S.objects.findIndex(o => o && o.entityId === id)
}

function teBoundaryIndices(targetIndex) {
  const s = CI.session;
  if (!s) return [];
  if (s.boundaryAll) return S.objects.map((o, i) => i).filter(i => i !== targetIndex && R.isObjectVisible(S.objects[i]) && teSupported(S.objects[i], false, s.command));
  const out = [];
  for (const id of s.boundaryIds || []) {
    const i = teIndexById(id);
    if (i >= 0 && i !== targetIndex && R.isObjectVisible(S.objects[i]) && teSupported(S.objects[i], false, s.command)) out.push(i)
  }
  return [...new Set(out)]
}
export function teRefreshBoundarySelection() {
  if (!CI.session) return;
  S.selected.clear();
  if (!CI.session.boundaryAll)
    for (const id of CI.session.boundaryIds || []) {
      const i = teIndexById(id);
      if (i >= 0) S.selected.add(i)
    }
  R.requestCadDrawFrame?.('trim-extend-boundaries')
}

function teSelectBoundary(p) {
  const s = CI.session,
    i = hit(p);
  if (i < 0) {
    CI.setError(`Select a supported ${s.command==='TRIM'?'cutting':'boundary'} edge.`);
    return false
  }
  const o = S.objects[i];
  if (!R.isObjectVisible(o) || !teSupported(o, false, s.command)) {
    CI.setError('Unsupported boundary type. Supported: LINE, linear PLINE, ARC, CIRCLE, ELLIPSE, ELLIPSEARC.');
    return false
  }
  teEnsureIds();
  const id = o.entityId;
  if (!id) {
    CI.setError('Stable entity identity unavailable.');
    return false
  }
  if (!(s.boundaryIds || []).includes(id)) s.boundaryIds.push(id);
  s.boundaryAll = false;
  teRefreshBoundarySelection();
  record('response', `${s.command}: boundary selected ${id}`);
  CI.render();
  return true
}

function teHits(source, boundaries, extendTarget = false) {
  const s = CI.session,
    out = [];
  for (const bi of boundaries) {
    const b = S.objects[bi];
    if (!b) continue;
    const edgeExtend = !!s.edgeMode;
    for (const h of V05.intersectionsDetailed(source, b, {
        extendA: !!extendTarget,
        extendB: edgeExtend,
        tolerance: TE_EPS * 20,
        maxSamples: 160
      })) out.push({
      ...h,
      boundaryIndex: bi,
      boundaryId: b.entityId
    })
  }
  out.sort((a, b) => a.tA - b.tA);
  const u = [];
  for (const h of out)
    if (!u.some(q => Math.abs(q.tA - h.tA) <= TE_EPS * 20 || dist(q.point, h.point) <= TE_EPS * 20)) u.push(h);
  return u
}

function teCopyIdPolicy(source, replacements) {
  if (!replacements?.length) return replacements;
  const id = source.entityId;
  if (id) replacements[0].entityId = id;
  for (let i = 1; i < replacements.length; i++) delete replacements[i].entityId;
  return replacements
}

function teCommit(index, replacements, label) {
  if (!replacements?.length) return false;
  const source = S.objects[index];
  teCopyIdPolicy(source, replacements);
  historyPrepare(label);
  S.objects.splice(index, 1, ...replacements);
  teEnsureIds();
  R.historyCommit();
  if (CI.session) CI.session.teRedoAvailable = 0;
  S.lastCreatedIndex = index + replacements.length - 1;
  teRefreshBoundarySelection();
  R.draw();
  return true
}

function teEraseIndex(index, label = 'TRIM Erase') {
  const o = S.objects[index];
  if (!o || R.isObjectLocked(o) || !teSupported(o, false, 'TRIM')) return false;
  historyPrepare(label);
  S.objects.splice(index, 1);
  teEnsureIds();
  R.historyCommit();
  if (CI.session) CI.session.teRedoAvailable = 0;
  S.lastCreatedIndex = Math.min(S.lastCreatedIndex, S.objects.length - 1);
  teRefreshBoundarySelection();
  R.draw();
  return true
}

function teEraseTarget(p) {
  const s = CI.session,
    i = hit(p);
  if (i < 0) {
    CI.setError('Select a supported object to erase.');
    return false
  }
  if (!teEraseIndex(i, 'TRIM Erase')) {
    CI.setError('Erase option supports unlocked LINE, linear PLINE, ARC, CIRCLE, ELLIPSE, and ELLIPSEARC in this working scope.');
    return false
  }
  s.teChanged++;
  record('response', 'TRIM: Erase complete');
  clearError();
  CI.render();
  return true
}

function teSubOpen(source, t0, t1) {
  if (!(t1 - t0 > TE_EPS)) return null;
  const k = teType(source);
  if (k === 'line') {
    const a = V05.pointAtExtended(source, t0),
      b = V05.pointAtExtended(source, t1);
    return dist(a, b) > TE_EPS ? v05Styled({
      type: 'line',
      a,
      b
    }, source) : null
  }
  if (k === 'arc') {
    const q = V05.arcSweepData(source);
    if (!q) return null;
    const a0 = q.ccw ? q.a0 + q.sweep * t0 : q.a0 - q.sweep * t0,
      a1 = q.ccw ? q.a0 + q.sweep * t1 : q.a0 - q.sweep * t1,
      z = V05.arcFromCenterAngles(q.c, q.r, a0, a1, q.ccw);
    return z ? v05Styled(z, source) : null
  }
  if (k === 'ellipsearc') {
    const q = V05.ellipseInterval(source),
      a0 = q.ccw ? q.start + q.sweep * t0 : q.start - q.sweep * t0,
      a1 = q.ccw ? q.start + q.sweep * t1 : q.start - q.sweep * t1,
      z = cloneObj(source);
    z.start = a0;
    z.end = a1;
    z.ccw = q.ccw;
    return v05Styled(z, source)
  }
  if (k === 'pline' && V05.isLinearPolyline(source)) {
    const segs = V05.linearPolylineSegments(source),
      total = segs[0]?.total || 0;
    if (!(total > TE_EPS)) return null;
    const d0 = Math.max(0, Math.min(total, t0 * total)),
      d1 = Math.max(0, Math.min(total, t1 * total));
    if (d1 - d0 <= TE_EPS) return null;
    const pointAtD = d => {
      let sg = segs[segs.length - 1];
      for (const q of segs)
        if (d <= q.start + q.len + TE_EPS) {
          sg = q;
          break
        } const u = sg.len ? Math.max(0, Math.min(1, (d - sg.start) / sg.len)) : 0;
      return {
        x: sg.a.x + (sg.b.x - sg.a.x) * u,
        y: sg.a.y + (sg.b.y - sg.a.y) * u
      }
    };
    const pts = [pointAtD(d0)];
    for (const sg of segs) {
      const d = sg.start + sg.len;
      if (d > d0 + TE_EPS && d < d1 - TE_EPS) pts.push(clonePoint(sg.b))
    }
    pts.push(pointAtD(d1));
    const clean = [];
    for (const p of pts)
      if (!clean.length || dist(clean.at(-1), p) > TE_EPS) clean.push(p);
    return clean.length >= 2 ? v05Styled({
      type: 'pline',
      pts: clean,
      closed: false
    }, source) : null
  }
  return null
}

function teTrimOpen(i, p, boundaries) {
  const source = S.objects[i],
    proj = V05.closestPoint(source, p);
  if (!proj) return {
    ok: false,
    error: 'Cannot resolve selected curve parameter.'
  };
  const hits = teHits(source, boundaries, false).filter(h => h.tA >= -TE_EPS && h.tA <= 1 + TE_EPS);
  if (!hits.length) return {
    ok: false,
    error: 'No valid intersection on selected object.'
  };
  const pick = Math.max(0, Math.min(1, proj.t)),
    left = hits.filter(h => h.tA < pick - TE_EPS).at(-1) || null,
    right = hits.find(h => h.tA > pick + TE_EPS) || null,
    parts = [];
  if (left && right) {
    const a = teSubOpen(source, 0, left.tA),
      b = teSubOpen(source, right.tA, 1);
    if (a) parts.push(a);
    if (b) parts.push(b)
  } else if (right) {
    const b = teSubOpen(source, right.tA, 1);
    if (b) parts.push(b)
  } else if (left) {
    const a = teSubOpen(source, 0, left.tA);
    if (a) parts.push(a)
  } else return {
    ok: false,
    error: 'Selection is on an intersection/end point; no removable interval was resolved.'
  };
  if (!parts.length) return {
    ok: false,
    error: 'Trim would remove the entire object.'
  };
  return teCommit(i, parts, 'TRIM') ? {
    ok: true,
    replacements: parts.length,
    hits
  } : {
    ok: false,
    error: 'Commit failed.'
  }
}

function teTrimClosed(i, p, boundaries) {
  const source = S.objects[i],
    proj = V05.closestPoint(source, p);
  if (!proj) return {
    ok: false,
    error: 'Cannot resolve selected closed-curve parameter.'
  };
  const hits = teHits(source, boundaries, false).map(h => ({
      ...h,
      tA: ((h.tA % 1) + 1) % 1
    })).sort((a, b) => a.tA - b.tA),
    uniq = [];
  for (const h of hits)
    if (!uniq.some(q => Math.abs(q.tA - h.tA) <= TE_EPS * 20 || dist(q.point, h.point) <= TE_EPS * 20)) uniq.push(h);
  if (uniq.length < 2) return {
    ok: false,
    error: 'Closed curve requires at least two distinct intersections; tangent-only contact is not trim-safe.'
  };
  let pick = ((proj.t % 1) + 1) % 1,
    left = uniq.at(-1),
    right = uniq[0];
  for (let n = 0; n < uniq.length; n++) {
    const a = uniq[n],
      b = uniq[(n + 1) % uniq.length],
      aa = a.tA,
      bb = n === uniq.length - 1 ? b.tA + 1 : b.tA,
      pp = pick < aa ? pick + 1 : pick;
    if (pp >= aa - TE_EPS && pp <= bb + TE_EPS) {
      left = a;
      right = b;
      break
    }
  }
  const k = teType(source);
  let out = null;
  if (k === 'circle') {
    const a0 = V05.TAU * right.tA,
      a1 = V05.TAU * left.tA;
    out = V05.arcFromCenterAngles(source.c, source.r, a0, a1, true);
    if (out) out = v05Styled(out, source)
  } else if (k === 'ellipse') {
    out = cloneObj(source);
    out.type = 'ellipsearc';
    out.start = V05.TAU * right.tA;
    out.end = V05.TAU * left.tA;
    out.ccw = true;
    out = v05Styled(out, source)
  }
  if (!out) return {
    ok: false,
    error: 'Closed-curve trim conversion failed.'
  };
  return teCommit(i, [out], 'TRIM') ? {
    ok: true,
    replacements: 1,
    hits: uniq
  } : {
    ok: false,
    error: 'Commit failed.'
  }
}

function teTrimIndex(i, p) {
  const s = CI.session;
  if (i < 0) {
    CI.setError('Select a supported object or portion to trim.');
    return false
  }
  const o = S.objects[i];
  if (R.isObjectLocked(o)) {
    CI.setError('Target object or layer is locked.');
    return false
  }
  if (!teSupported(o, true, 'TRIM')) {
    CI.setError('TRIM target unsupported. Supported: LINE, open linear PLINE, ARC, CIRCLE, ELLIPSE, ELLIPSEARC.');
    return false
  }
  teEnsureIds();
  const boundaries = teBoundaryIndices(i);
  if (!boundaries.length) {
    if (teQuickActive(s) && teEraseIndex(i, 'TRIM Quick Erase')) {
      s.teChanged++;
      record('response', 'TRIM Quick: no cutting intersection · object erased');
      clearError();
      CI.render();
      return true
    }
    CI.setError('No valid cutting boundary remains for this target.');
    return false
  }
  const r = (teType(o) === 'circle' || teType(o) === 'ellipse') ? teTrimClosed(i, p, boundaries) : teTrimOpen(i, p, boundaries);
  if (!r.ok) {
    if (teQuickActive(s) && teEraseIndex(i, 'TRIM Quick Erase')) {
      s.teChanged++;
      record('response', 'TRIM Quick: object cannot be trimmed · object erased');
      clearError();
      CI.render();
      return true
    }
    CI.setError(r.error);
    return false
  }
  s.teChanged++;
  record('response', `TRIM complete · ${r.replacements} resulting object(s)`);
  clearError();
  CI.render();
  return true
}

function teTrimTarget(p) {
  return teTrimIndex(hit(p), p)
}

function teExtendLineLike(i, p, boundaries) {
  const source = S.objects[i],
    k = teType(source),
    a = V05.pointAtExtended(source, 0),
    b = V05.pointAtExtended(source, 1),
    start = dist(p, a) <= dist(p, b),
    hits = teHits(source, boundaries, true).filter(h => start ? h.tA < -TE_EPS : h.tA > 1 + TE_EPS);
  if (!hits.length) return {
    ok: false,
    error: 'No valid outward boundary intersection.'
  };
  hits.sort((x, y) => start ? Math.abs(x.tA) - Math.abs(y.tA) : Math.abs(x.tA - 1) - Math.abs(y.tA - 1));
  const h = hits[0],
    z = teSubOpen(source, start ? h.tA : 0, start ? 1 : h.tA);
  if (!z) return {
    ok: false,
    error: 'Extension geometry is invalid.'
  };
  return teCommit(i, [z], 'EXTEND') ? {
    ok: true,
    endpoint: start ? 'start' : 'end',
    hit: h
  } : {
    ok: false,
    error: 'Commit failed.'
  }
}

function teExtendPline(i, p, boundaries) {
  const source = S.objects[i],
    pts = source.pts || [];
  if (pts.length < 2) return {
    ok: false,
    error: 'Polyline has no extendable endpoint.'
  };
  const start = dist(p, pts[0]) <= dist(p, pts.at(-1)),
    seg = start ? {
      a: pts[1],
      b: pts[0]
    } : {
      a: pts[pts.length - 2],
      b: pts.at(-1)
    },
    hits = [];
  for (const bi of boundaries) {
    const b = S.objects[bi],
      edgeExtend = !!CI.session.edgeMode;
    for (const h of V05.intersectionsDetailed({
        type: 'line',
        a: seg.a,
        b: seg.b
      }, b, {
        extendA: true,
        extendB: edgeExtend,
        tolerance: TE_EPS * 20,
        maxSamples: 160
      }))
      if (h.tA > 1 + TE_EPS) hits.push({
        ...h,
        boundaryIndex: bi
      })
  }
  if (!hits.length) return {
    ok: false,
    error: 'No valid outward polyline extension target.'
  };
  hits.sort((x, y) => Math.abs(x.tA - 1) - Math.abs(y.tA - 1));
  const q = hits[0].point,
    z = cloneObj(source);
  z.pts = z.pts.map(clonePoint);
  if (start) z.pts[0] = clonePoint(q);
  else z.pts[z.pts.length - 1] = clonePoint(q);
  if (source.hasWidthProfile && (!Array.isArray(source.plineSegments) || !source.plineSegments.length)) return {
    ok: false,
    error: 'Wide polyline width topology is incomplete.'
  };
  if (Array.isArray(source.plineSegments) && source.plineSegments.length) {
    const segs = cloneObj(source.plineSegments);
    if (segs.some(x => String(x?.kind || 'LINE').toUpperCase() !== 'LINE')) return {
      ok: false,
      error: 'Nonlinear polyline segment topology is unsupported for EXTEND.'
    };
    const k = start ? 0 : segs.length - 1,
      e = segs[k],
      oa = clonePoint(e.a),
      ob = clonePoint(e.b),
      L = dist(oa, ob);
    if (!(L > TE_EPS)) return {
      ok: false,
      error: 'Polyline endpoint segment is degenerate.'
    };
    const w0 = Math.max(0, Number(e.startWidth) || 0),
      w1 = Math.max(0, Number(e.endWidth) || 0),
      extra = start ? dist(q, oa) : dist(ob, q),
      slope = (w1 - w0) / L;
    if (start) {
      e.a = clonePoint(q);
      e.startWidth = Math.max(0, w0 - slope * extra)
    } else {
      e.b = clonePoint(q);
      e.endWidth = Math.max(0, w1 + slope * extra);
      z.plineWidth = e.endWidth
    }
    z.plineSegments = segs;
    z.hasWidthProfile = segs.some(x => (Number(x.startWidth) || 0) > 0 || (Number(x.endWidth) || 0) > 0)
  }
  z.hasArcSegments = false;
  return teCommit(i, [v05Styled(z, source)], 'EXTEND') ? {
    ok: true,
    endpoint: start ? 'start' : 'end',
    hit: hits[0]
  } : {
    ok: false,
    error: 'Commit failed.'
  }
}

function teExtendIndex(i, p) {
  const s = CI.session;
  if (i < 0) {
    CI.setError('Select a supported object to extend.');
    return false
  }
  const o = S.objects[i];
  if (R.isObjectLocked(o)) {
    CI.setError('Target object or layer is locked.');
    return false
  }
  if (!teSupported(o, true, 'EXTEND')) {
    CI.setError('EXTEND target unsupported. Supported: LINE, open linear PLINE, ARC, ELLIPSEARC. Closed CIRCLE/ELLIPSE and unsupported entities are rejected.');
    return false
  }
  teEnsureIds();
  const boundaries = teBoundaryIndices(i);
  if (!boundaries.length) {
    CI.setError('No valid boundary remains for this target.');
    return false
  }
  const r = teType(o) === 'pline' ? teExtendPline(i, p, boundaries) : teExtendLineLike(i, p, boundaries);
  if (!r.ok) {
    CI.setError(r.error);
    return false
  }
  s.teChanged++;
  record('response', `EXTEND complete · ${r.endpoint} endpoint`);
  clearError();
  CI.render();
  return true
}

function teExtendTarget(p) {
  return teExtendIndex(hit(p), p)
}

function teSelectionRect(a, b) {
  return {
    minx: Math.min(a.x, b.x),
    miny: Math.min(a.y, b.y),
    maxx: Math.max(a.x, b.x),
    maxy: Math.max(a.y, b.y)
  }
}

function teCrossingPath(a, b) {
  let q = [clonePoint(a), {
      x: b.x,
      y: a.y
    }, clonePoint(b), {
      x: a.x,
      y: b.y
    }],
    area = 0;
  for (let i = 0; i < 4; i++) {
    const p = q[i],
      n = q[(i + 1) % 4];
    area += p.x * n.y - n.x * p.y
  }
  if (area > 0) q = [q[0], q[3], q[2], q[1]];
  q.push(clonePoint(q[0]));
  return q
}

function tePathPick(o, pts) {
  let offset = 0,
    best = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      b = pts[i],
      L = dist(a, b);
    if (L <= TE_EPS) continue;
    const edge = {
      type: 'line',
      a,
      b
    };
    for (const h of V05.intersectionsDetailed(o, edge, {
        extendA: false,
        extendB: false,
        tolerance: TE_EPS * 20,
        maxSamples: 160
      })) {
      if (h.tB < -TE_EPS || h.tB > 1 + TE_EPS) continue;
      const score = offset + Math.max(0, Math.min(1, h.tB)) * L;
      if (!best || score < best.order) best = {
        point: clonePoint(h.point),
        order: score,
        method: h.method || 'ANALYTIC'
      }
    }
    offset += L
  }
  return best
}

function teBulkRows(kind, data, purpose) {
  const s = CI.session,
    core = window.__iCAD_SELECTION_CORE__;
  if (!s || !core) return [];
  const cross = kind === 'CROSSING',
    a = cross ? data?.[0] : null,
    b = cross ? data?.[1] : null,
    rect = cross && a && b ? teSelectionRect(a, b) : null,
    path = cross && a && b ? teCrossingPath(a, b) : (Array.isArray(data) ? data.map(clonePoint) : []),
    center = rect ? {
      x: (rect.minx + rect.maxx) / 2,
      y: (rect.miny + rect.maxy) / 2
    } : null,
    rows = [];
  if (cross && (!a || !b || Math.abs(a.x - b.x) <= TE_EPS || Math.abs(a.y - b.y) <= TE_EPS)) return [];
  teEnsureIds();
  for (let i = 0; i < S.objects.length; i++) {
    const o = S.objects[i];
    if (!o || !R.isObjectVisible(o) || !teSupported(o, purpose === 'TARGET', s.command)) continue;
    const selectedByCore = cross ? !!core.crosses?.(o, rect) : !!core.fence?.(o, path);
    if (!selectedByCore) continue;
    let pick = null,
      order = i;
    if (purpose === 'TARGET') {
      const q = tePathPick(o, path);
      if (q) {
        pick = q.point;
        order = q.order
      } else {
        const ref = center || path[0];
        const cp = ref ? V05.closestPoint(o, ref) : null;
        if (!cp?.point) continue;
        pick = clonePoint(cp.point);
        order = 1e9 + i
      }
    }
    rows.push({
      id: o.entityId,
      index: i,
      pick,
      order
    })
  }
  rows.sort((x, y) => x.order - y.order || x.index - y.index);
  return rows
}
export function teApplyBulkSelection(kind, data) {
  const s = CI.session;
  if (!s) return false;
  const purpose = s.teSelectionPurpose || 'TARGET',
    returnStage = s.returnStage || (s.command + '_TARGET'),
    rows = teBulkRows(kind, data, purpose);
  if (kind === 'CROSSING' && typeof selbox !== 'undefined') selbox.style.display = 'none';
  if (!rows.length) {
    setStage(returnStage);
    CI.setError(`${kind==='CROSSING'?'Crossing':'Fence'} found no supported ${purpose==='BOUNDARY'?'boundary':'target'} objects.`);
    CI.render();
    return false
  }
  if (purpose === 'BOUNDARY') {
    if (s.boundaryAll) s.boundaryIds = [];
    s.boundaryAll = false;
    for (const r of rows)
      if (r.id && !s.boundaryIds.includes(r.id)) s.boundaryIds.push(r.id);
    setStage(returnStage);
    s.teSelectionPurpose = null;
    s.teFencePoints = [];
    s.teCrossFirst = null;
    s.teImplicitQuickFence = false;
    teRefreshBoundarySelection();
    record('response', `${s.command}: ${kind} added ${rows.length} boundary object(s)`);
    clearError();
    CI.render();
    return true
  }
  setStage(returnStage);
  let changed = 0,
    rejected = 0;
  for (const r of rows) {
    const i = teIndexById(r.id);
    if (i < 0) {
      rejected++;
      continue
    }
    const ok = s.command === 'TRIM' ? teTrimIndex(i, r.pick) : teExtendIndex(i, r.pick);
    if (ok) changed++;
    else rejected++
  }
  s.teSelectionPurpose = null;
  s.teFencePoints = [];
  s.teCrossFirst = null;
  s.teImplicitQuickFence = false;
  if (changed) {
    clearError();
    record('response', `${s.command}: ${kind} processed ${changed} object(s)${rejected?` · ${rejected} rejected`:''}`);
    CI.render();
    return true
  }
  CI.setError(`${s.command}: ${kind} produced no valid geometry changes.`);
  CI.render();
  return false
}
export function tePoint(p) {
  const s = CI.session;
  if (!s) return false;
  if (s.stage === 'TE_FENCE') {
    s.teFencePoints = s.teFencePoints || [];
    s.teFencePoints.push(clonePoint(p));
    record('response', `${s.command}: fence point ${s.teFencePoints.length}`);
    if (s.teImplicitQuickFence && s.teFencePoints.length >= 2) return teApplyBulkSelection('FENCE', s.teFencePoints);
    CI.render();
    return true
  }
  if (s.stage === 'TE_CROSS_FIRST') {
    s.teCrossFirst = clonePoint(p);
    setStage('TE_CROSS_SECOND');
    CI.render();
    return true
  }
  if (s.stage === 'TE_CROSS_SECOND') {
    const a = s.teCrossFirst;
    if (!a) {
      setStage('TE_CROSS_FIRST');
      CI.setError('Specify first crossing corner.');
      return false
    }
    return teApplyBulkSelection('CROSSING', [a, p])
  }
  if (['TRIM_BOUNDARY', 'EXTEND_BOUNDARY'].includes(s.stage)) return teSelectBoundary(p);
  if (s.stage === 'TE_ERASE') return teEraseTarget(p);
  if (['TRIM_TARGET', 'EXTEND_TARGET'].includes(s.stage) && teQuickActive(s) && !s.teShiftPick && hit(p) < 0) {
    s.returnStage = s.stage;
    s.teSelectionPurpose = 'TARGET';
    s.teFencePoints = [clonePoint(p)];
    s.teImplicitQuickFence = true;
    setStage('TE_FENCE');
    record('response', `${s.command}: Quick two-point fence start`);
    CI.render();
    return true
  }
  if (s.stage === 'TRIM_TARGET') return s.teShiftPick ? teExtendTarget(p) : teTrimTarget(p);
  if (s.stage === 'EXTEND_TARGET') return s.teShiftPick ? teTrimTarget(p) : teExtendTarget(p);
  CI.setError('TRIM/EXTEND is not expecting a point in this phase.');
  return false
}
export function teEnterBoundary() {
  const s = CI.session;
  if (!s.boundaryIds?.length) s.boundaryAll = true;
  teEnsureIds();
  setStage(s.command === 'TRIM' ? 'TRIM_TARGET' : 'EXTEND_TARGET');
  teRefreshBoundarySelection();
  record('response', `${s.command}: ${s.boundaryAll?'all visible supported boundaries':s.boundaryIds.length+' selected boundaries'}`);
  return true
}
/* ---------- v0.3 canonical Draw / Modify solvers ---------- */
export const V03_EPS = Math.max(Number(geometryTolerance) || 1e-7, 1e-7),
  V03_TAU = Math.PI * 2;
export const V03_MODIFY_STATE = window.__iCAD_MODIFY_SYSTEM_STATE__ = window.__iCAD_MODIFY_SYSTEM_STATE__ || {
  trimMode: 1,
  filletRad: Math.max(0, Number(S.filletRadius) || 0),
  filletPolyArc: 1,
  chamMode: 0,
  chamferA: Math.max(0, Number(S.chamferDistance) || 0),
  chamferB: Math.max(0, Number(S.chamferDistance) || 0),
  chamferC: Math.max(0, Number(S.chamferDistance) || 0),
  chamferD: 45
};
export function v03SyncModifyDefaults() {
  try {
    const g = window.__iCAD_GEOMETRY_OPTIONS__?.state;
    if (CI.session?.command === 'FILLET') {
      S.filletRadius = CI.session.filletRadius;
      V03_MODIFY_STATE.filletRad = CI.session.filletRadius;
      V03_MODIFY_STATE.trimMode = CI.session.trimMode ? 1 : 0;
      if (g?.fillet) g.fillet.radius = CI.session.filletRadius
    }
    if (CI.session?.command === 'CHAMFER') {
      S.chamferDistance = CI.session.chamferDistance1;
      V03_MODIFY_STATE.trimMode = CI.session.trimMode ? 1 : 0;
      V03_MODIFY_STATE.chamMode = CI.session.chamferMethod === 'ANGLE' ? 1 : 0;
      V03_MODIFY_STATE.chamferA = CI.session.chamferDistance1;
      V03_MODIFY_STATE.chamferB = CI.session.chamferDistance2;
      V03_MODIFY_STATE.chamferC = CI.session.chamferDistance1;
      V03_MODIFY_STATE.chamferD = CI.session.chamferAngle;
      if (g?.chamfer) {
        g.chamfer.method = CI.session.chamferMethod;
        g.chamfer.distance1 = CI.session.chamferDistance1;
        g.chamfer.distance2 = CI.session.chamferDistance2;
        g.chamfer.angle = CI.session.chamferAngle
      }
    }
  } catch (_) {
    window.__iCAD_ERROR_CHANNEL_V1__?.report('093-command-interaction-v01:390', _)
  }
}

function v03Point(p) {
  return {
    x: Number(p.x),
    y: Number(p.y)
  }
}

function v03Near(a, b, t = V03_EPS * 10) {
  return !!a && !!b && dist(a, b) <= t
}

function v03Unit(x, y) {
  const l = Math.hypot(x, y);
  return l > V03_EPS ? {
    x: x / l,
    y: y / l,
    l
  } : null
}

function v03Dot(a, b) {
  return a.x * b.x + a.y * b.y
}

function v03Cross(a, b) {
  return a.x * b.y - a.y * b.x
}

function v03Clamp(v, a, b) {
  return Math.max(a, Math.min(b, v))
}

function v03Norm(a) {
  while (a < 0) a += V03_TAU;
  while (a >= V03_TAU) a -= V03_TAU;
  return a
}

function v03ShortestDelta(a, b) {
  let d = v03Norm(b) - v03Norm(a);
  while (d <= -Math.PI) d += V03_TAU;
  while (d > Math.PI) d -= V03_TAU;
  return d
}

function v03Style(source, geom) {
  return R.applyDefaults(styledEntity(source, geom))
}

function v03RetainId(source, geom) {
  if (source?.entityId && geom) geom.entityId = source.entityId;
  return geom
}

function v03SameObjects(a, b) {
  try {
    return JSON.stringify(a) === JSON.stringify(b)
  } catch (e) {
    return false
  }
}

function v03PointInRect(p, r) {
  return !!p && p.x >= r.minx - V03_EPS && p.x <= r.maxx + V03_EPS && p.y >= r.miny - V03_EPS && p.y <= r.maxy + V03_EPS
}

function v03Snapshot() {
  return {
    objects: cloneObj(S.objects),
    selected: [...S.selected],
    lastCreatedIndex: S.lastCreatedIndex
  }
}

function v03PushLocalSnapshot() {
  if (!CI.session) return;
  CI.session.localGeometrySnapshots.push(v03Snapshot());
  if (CI.session.localGeometrySnapshots.length > 32) CI.session.localGeometrySnapshots.shift()
}

function v03RestoreSnapshot(q) {
  if (!q) return false;
  S.objects = cloneObj(q.objects);
  S.selected = new Set(q.selected.filter(i => i >= 0 && i < S.objects.length));
  S.lastCreatedIndex = q.lastCreatedIndex;
  S.ghost = null;
  S.temp = null;
  R.requestCadDrawFrame?.('command-local-undo');
  return true
}
export function v03LocalUndo() {
  const s = CI.session;
  if (!s) return false;
  if (['FILLET_SECOND', 'CHAMFER_SECOND'].includes(s.stage)) {
    s.firstEntity = null;
    s.firstPick = null;
    setStage(s.command === 'FILLET' ? 'FILLET_FIRST' : 'CHAMFER_FIRST');
    return true
  }
  if (S.undoStack.length > (s.localHistoryFloor ?? S.undoStack.length)) {
    R.cadUndo();
    s.localGeometrySnapshots.pop();
    record('response', `${s.command}: local Undo`);
    setStage(s.command === 'FILLET' ? 'FILLET_FIRST' : 'CHAMFER_FIRST');
    return true
  }
  CI.setError('Nothing to undo in this command.');
  return false
}
export function v03FinalizeOpenTransaction(message) {
  if (CI.session?.transactionOpen) commitTransaction();
  return CI.finish(message)
}

function v03StretchDescriptor(o, r, kind = 'Crossing') {
  const sc = window.__iCAD_SELECTION_CORE__;
  if (!o || !sc) return null;
  if (kind === 'Window' || sc.inside(o, r)) return {
    whole: true
  };
  if (o.type === 'line') {
    const keys = ['a', 'b'].filter(k => v03PointInRect(o[k], r));
    return keys.length ? {
      whole: false,
      keys
    } : null
  }
  if (['pline', 'polygon', 'spline', 'revision', 'sketch', 'boundary', 'region'].includes(o.type)) {
    const indices = (o.pts || []).map((p, i) => v03PointInRect(p, r) ? i : -1).filter(i => i >= 0);
    return indices.length ? {
      whole: false,
      indices
    } : null
  }
  if (o.type === 'arc') {
    const keys = ['a', 'm', 'b'].filter(k => v03PointInRect(o[k], r));
    return keys.length ? {
      whole: false,
      keys
    } : null
  }
  if (o.type === 'rect') {
    const pts = [v03Point(o.a), {
        x: o.b.x,
        y: o.a.y
      }, v03Point(o.b), {
        x: o.a.x,
        y: o.b.y
      }],
      indices = pts.map((p, i) => v03PointInRect(p, r) ? i : -1).filter(i => i >= 0);
    return indices.length ? {
      whole: false,
      rect: true,
      indices
    } : null
  }
  if (o.type === 'point' && v03PointInRect(o.p, r)) return {
    whole: true
  };
  return null
}

function v03StretchSolveObject(source, desc, dx, dy) {
  if (!source || !desc) return {
    changed: false,
    object: cloneObj(source)
  };
  if (desc.whole) {
    const o = cloneObj(source);
    R.moveObj(o, dx, dy);
    return {
      changed: !v03SameObjects(o, source),
      object: o
    }
  }
  let o = cloneObj(source);
  if (desc.rect) {
    o = rectToPline(o);
    for (const i of desc.indices || []) {
      if (o.pts?.[i]) {
        o.pts[i].x += dx;
        o.pts[i].y += dy
      }
    }
    return {
      changed: !v03SameObjects(o, source),
      object: o
    }
  }
  for (const k of desc.keys || []) {
    if (o[k]) {
      o[k].x += dx;
      o[k].y += dy
    }
  }
  for (const i of desc.indices || []) {
    if (o.pts?.[i]) {
      o.pts[i].x += dx;
      o.pts[i].y += dy
    }
  }
  return {
    changed: !v03SameObjects(o, source),
    object: o
  }
}
export function v03CaptureStretchSelection(indices, r = null, kind = 'Individual') {
  if (!CI.session || CI.session.command !== 'STRETCH') return;
  for (const i of indices) {
    if (CI.session.selectionOp === 'REMOVE') {
      delete CI.session.stretchMap[i];
      continue
    }
    const o = S.objects[i];
    if (!o) continue;
    const d = r ? v03StretchDescriptor(o, r, kind) : {
      whole: true
    };
    if (d) CI.session.stretchMap[i] = d;
    else delete CI.session.stretchMap[i]
  }
}
export function v03StretchResult(p) {
  const s = CI.session,
    dx = p.x - s.base.x,
    dy = p.y - s.base.y,
    arr = activeEditObjects(),
    changes = [];
  for (const i of s.editIds) {
    const o = arr[i],
      d = s.stretchMap[i];
    if (!o || R.isObjectLocked(o) || !d) continue;
    const r = v03StretchSolveObject(o, d, dx, dy);
    if (r.changed) changes.push({
      index: i,
      object: r.object
    })
  }
  return {
    ok: changes.length > 0,
    changes,
    dx,
    dy,
    error: changes.length ? '' : 'No stretchable vertices or editable fully selected objects.'
  }
}
export function v03CommitStretch(p) {
  const s = CI.session,
    dx = p.x - s.base.x,
    dy = p.y - s.base.y;
  if (Math.abs(dx) <= V03_EPS && Math.abs(dy) <= V03_EPS) {
    S.v31LastPoint = clonePoint(p);
    return CI.finish('complete · 0 object(s)')
  }
  const r = v03StretchResult(p);
  if (!r.ok) {
    CI.setError(r.error);
    return false
  }
  beginTransaction('STRETCH');
  const arr = activeEditObjects();
  for (const z of r.changes) arr[z.index] = z.object;
  commitTransaction();
  S.v31LastPoint = clonePoint(p);
  return CI.finish(`complete · ${r.changes.length} object(s)`)
}
export function v03MirrorResult(p2) {
  const s = CI.session;
  if (!s.mirrorP1 || dist(s.mirrorP1, p2) <= V03_EPS) return {
    ok: false,
    error: 'Mirror line points must differ.'
  };
  const arr = activeEditObjects(),
    items = [];
  for (const i of s.editIds) {
    const o = arr[i];
    if (o && !R.isObjectLocked(o)) items.push({
      index: i,
      object: mirrorObj(cloneObj(o), s.mirrorP1, p2)
    })
  }
  return {
    ok: items.length > 0,
    items,
    error: items.length ? '' : 'No editable selected objects.'
  }
}
export function v03CommitMirror(eraseSource) {
  const s = CI.session,
    r = v03MirrorResult(s.mirrorP2);
  if (!r.ok) {
    CI.setError(r.error);
    return false
  }
  beginTransaction('MIRROR');
  const arr = activeEditObjects();
  S.selected.clear();
  if (eraseSource) {
    for (const z of r.items) {
      arr[z.index] = z.object;
      S.selected.add(z.index)
    }
  } else {
    for (const z of r.items) {
      delete z.object.entityId;
      arr.push(z.object);
      S.selected.add(arr.length - 1);
      S.lastCreatedIndex = arr.length - 1
    }
    if (typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(arr)
  }
  commitTransaction();
  return CI.finish(`complete · Erase source ${eraseSource?'Yes':'No'}`)
}

function v03ArcPoint(ad, t) {
  const sw = arcSweepData(ad),
    a = sw.ccw ? sw.start + sw.sweep * t : sw.start - sw.sweep * t;
  return {
    x: ad.c.x + ad.r * Math.cos(a),
    y: ad.c.y + ad.r * Math.sin(a),
    angle: a
  }
}

function v03PolylineMeasure(o, closed = false) {
  const pts = (o.pts || []).map(v03Point);
  if (pts.length < 2) return null;
  const segs = [],
    cum = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = dist(pts[i - 1], pts[i]);
    if (l > V03_EPS) {
      segs.push({
        a: pts[i - 1],
        b: pts[i],
        start: total,
        len: l,
        index: i - 1
      });
      total += l;
      cum.push(total)
    }
  }
  if (closed && !v03Near(pts[0], pts[pts.length - 1])) {
    const l = dist(pts[pts.length - 1], pts[0]);
    if (l > V03_EPS) {
      segs.push({
        a: pts[pts.length - 1],
        b: pts[0],
        start: total,
        len: l,
        index: pts.length - 1
      });
      total += l
    }
  }
  return total > V03_EPS ? {
    pts,
    segs,
    total
  } : null
}

function v03PointOnMeasure(m, d) {
  d = v03Clamp(d, 0, m.total);
  let seg = m.segs[m.segs.length - 1];
  for (const q of m.segs) {
    if (d <= q.start + q.len + V03_EPS) {
      seg = q;
      break
    }
  }
  const t = seg.len ? v03Clamp((d - seg.start) / seg.len, 0, 1) : 0;
  return {
    x: seg.a.x + (seg.b.x - seg.a.x) * t,
    y: seg.a.y + (seg.b.y - seg.a.y) * t
  }
}
export function v03CurveProjection(o, p) {
  const q = V05?.breakProject?.(o, p);
  return q?.ok ? {
    t: q.t,
    q: clonePoint(q.q),
    total: V05.length(o),
    method: q.method,
    approximate: !!q.approximate
  } : null
}
export function v03BreakSolve(source, p1, p2) {
  const r = V05?.breakCurve?.(source, p1, p2);
  if (!r?.ok) return r || {
    ok: false,
    error: 'Canonical BREAK service is unavailable.'
  };
  return {
    ...r,
    replacements: (r.replacements || []).map(g => v03Style(source, g)),
    p1: clonePoint(r.first?.q || p1),
    p2: clonePoint(r.second?.q || p2)
  }
}
export function v03BreakAtPointSolve(source, p) {
  const r = V05?.breakAtPoint?.(source, p);
  if (!r?.ok) return r || {
    ok: false,
    error: 'Canonical BREAKATPOINT service is unavailable.'
  };
  return {
    ...r,
    replacements: (r.replacements || []).map(g => v03Style(source, g)),
    p: clonePoint(r.point?.q || p)
  }
}

function v03CommitBreakResult(label, index, source, r, message) {
  if (!r?.ok) {
    CI.setError(r?.error || `${label} failed.`);
    return false
  }
  const repl = (r.replacements || []).map(cloneObj);
  if (source?.entityId && repl.length) v03RetainId(source, repl[0]);
  for (let k = 1; k < repl.length; k++) delete repl[k].entityId;
  beginTransaction(label);
  S.objects.splice(index, 1, ...repl);
  G.v300EnsureStableIds(S.objects);
  S.selected.clear();
  for (let k = 0; k < repl.length; k++) S.selected.add(index + k);
  S.lastCreatedIndex = repl.length ? index + repl.length - 1 : -1;
  commitTransaction();
  return CI.finish(message)
}
export function v03CommitBreak(p2) {
  const s = CI.session,
    source = S.objects[s.targetIndex],
    r = v03BreakSolve(source, s.breakFirst.q, p2);
  return v03CommitBreakResult('BREAK', s.targetIndex, source, r, `complete · ${r?.same?'single point':'two points'}${r?.removedAll?' · source removed':''}`)
}
export function v03CommitBreakAtPoint(p) {
  const s = CI.session,
    source = S.objects[s.targetIndex],
    r = v03BreakAtPointSolve(source, p);
  return v03CommitBreakResult('BREAKATPOINT', s.targetIndex, source, r, 'complete · split at point')
}
export function v03DividePoints(source, n) {
  if (!Number.isInteger(n) || n < 2 || n > 32767) return {
    ok: false,
    error: 'Number of segments must be an integer from 2 through 32767.'
  };
  const pts = [];
  if (source.type === 'line') {
    for (let k = 1; k < n; k++) pts.push({
      x: source.a.x + (source.b.x - source.a.x) * k / n,
      y: source.a.y + (source.b.y - source.a.y) * k / n
    })
  } else if (source.type === 'arc') {
    const ad = arcData(source);
    if (!ad) return {
      ok: false,
      error: 'Invalid arc geometry.'
    };
    for (let k = 1; k < n; k++) pts.push(v03ArcPoint(ad, k / n))
  } else if (source.type === 'circle') {
    for (let k = 0; k < n; k++) {
      const a = V03_TAU * k / n;
      pts.push({
        x: source.c.x + source.r * Math.cos(a),
        y: source.c.y + source.r * Math.sin(a)
      })
    }
  } else if (source.type === 'pline') {
    const closed = !!source.closed,
      curved = Array.isArray(source.plineSegments) && source.plineSegments.some(seg => String(seg?.kind || seg?.type || '').toUpperCase() === 'ARC');
    if (curved) {
      const G = window.__iCAD_CURVE_GEOMETRY_V05__,
        L = G?.length?.(source) || 0;
      if (!(L > V03_EPS) || typeof G?.pointAtLength !== 'function') return {
        ok: false,
        error: 'Curved POLYLINE length authority is unavailable.'
      };
      const start = closed ? 0 : 1;
      for (let k = start; k < n; k++) pts.push(G.pointAtLength(source, L * k / n))
    } else {
      const m = v03PolylineMeasure(source, closed);
      if (!m) return {
        ok: false,
        error: 'Polyline has zero length.'
      };
      if (closed) {
        for (let k = 0; k < n; k++) pts.push(v03PointOnMeasure(m, m.total * k / n))
      } else {
        for (let k = 1; k < n; k++) pts.push(v03PointOnMeasure(m, m.total * k / n))
      }
    }
  } else if (['ellipse', 'ellipsearc', 'spline'].includes(source.type)) {
    const G = window.__iCAD_CURVE_GEOMETRY_V05__,
      L = G?.length?.(source) || 0;
    if (!(L > V03_EPS)) return {
      ok: false,
      error: 'Curve has zero length.'
    };
    const closed = source.type === 'ellipse' || !!source.closed,
      start = closed ? 0 : 1,
      end = closed ? n : n;
    for (let k = start; k < end; k++) {
      if (!closed && k >= n) break;
      pts.push(G.pointAtLength(source, L * k / n))
    }
  } else return {
    ok: false,
    error: 'DIVIDE supports LINE, ARC, CIRCLE, POLYLINE, ELLIPSE, ELLIPTICAL ARC, and SPLINE in this candidate.'
  };
  return {
    ok: true,
    points: pts
  }
}
export function v03CommitDivide(n) {
  const s = CI.session,
    sourceIndex = s.targetEntityId ? S.objects.findIndex(o => o?.entityId === s.targetEntityId) : s.targetIndex,
    source = S.objects[sourceIndex];
  if (sourceIndex < 0 || !source) {
    CI.setError('DIVIDE source object is no longer available.');
    return false
  }
  if (s.targetEntityId && source.entityId !== s.targetEntityId) {
    CI.setError('DIVIDE source object is stale.');
    return false
  }
  const lr = layerRecord?.(S.layers.current);
  if (lr?.locked || lr?.frozen) {
    CI.setError(`Current layer ${S.layers.current} is ${lr.locked?'locked':'frozen'}.`);
    return false
  }
  const r = v03DividePoints(source, n);
  if (!r.ok) {
    CI.setError(r.error);
    return false
  }
  s.targetIndex = sourceIndex;
  beginTransaction('DIVIDE');
  const start = S.objects.length;
  for (const p of r.points) S.objects.push(R.applyDefaults({
    type: 'point',
    p: v03Point(p),
    color: S.state.color,
    lw: 1,
    linetype: S.state.linetype,
    layer: S.layers.current,
    divideSource: s.targetIndex,
    divideSegments: n
  }));
  if (typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(S.objects);
  S.selected.clear();
  for (let i = start; i < S.objects.length; i++) S.selected.add(i);
  S.lastCreatedIndex = S.objects.length - 1;
  commitTransaction();
  return CI.finish(`complete · ${n} segments · ${r.points.length} node(s)`)
}

function v03EndpointSide(o, pick) {
  const da = dist(pick, o.a),
    db = dist(pick, o.b),
    keepKey = da <= db ? 'a' : 'b',
    trimKey = keepKey === 'a' ? 'b' : 'a';
  return {
    keepKey,
    trimKey,
    keep: v03Point(o[keepKey]),
    trim: v03Point(o[trimKey])
  }
}

function v03ReplaceEndpoint(o, side, p) {
  if (o.type === 'line') {
    const z = cloneObj(o);
    z[side.trimKey] = v03Point(p);
    return dist(z.a, z.b) > V03_EPS ? z : null
  }
  if (o.type === 'arc') {
    const ad = arcData(o);
    if (!ad) return null;
    const a1 = side.trimKey === 'a' ? Math.atan2(p.y - ad.c.y, p.x - ad.c.x) : ad.aa,
      a2 = side.trimKey === 'b' ? Math.atan2(p.y - ad.c.y, p.x - ad.c.x) : ad.ba;
    return arcFromParams(o, ad.c, ad.r, a1, a2, ad.ccw)
  }
  return null
}

function v03FilletConnectorStyle(connector, a, b) {
  if (!connector) return null;
  const la = String(a?.layer || '0'),
    lb = String(b?.layer || '0'),
    layer = la.toUpperCase() === lb.toUpperCase() ? la : String(S.layers.current || '0');
  return R.applyDefaults({
    ...connector,
    layer,
    color: S.state.color,
    linetype: S.state.linetype,
    lw: S.state.lw
  })
}
export function v03FilletPairSolve(a, b, pickA, pickB, r) {
  if (!a || !b || R.isObjectLocked(a) || R.isObjectLocked(b)) return {
    ok: false,
    error: 'Select editable FILLET objects.'
  };
  const z = V05?.filletPair?.(a, b, pickA, pickB, r);
  if (!z?.ok) return z || {
    ok: false,
    error: 'FILLET geometry service is unavailable.'
  };
  if (z.n1) z.n1 = v03Style(a, z.n1);
  if (z.n2) z.n2 = v03Style(b, z.n2);
  if (z.connector) z.connector = v03FilletConnectorStyle(z.connector, a, b);
  return z
}
export function v03FilletPolylineSolve(source, r) {
  if (!source || R.isObjectLocked(source)) return {
    ok: false,
    error: 'Select an editable 2D polyline.'
  };
  const z = V05?.filletLinearPolyline?.(source, r);
  if (!z?.ok) return z || {
    ok: false,
    error: 'FILLET polyline service is unavailable.'
  };
  z.object = v03Style(source, z.object);
  return z
}
export function v03CommitFilletPair(secondIndex, secondPick) {
  const s = CI.session,
    first = s.firstEntity;
  if (secondIndex === first) {
    CI.setError('Select a different second object.');
    return false
  }
  const radius = s.shiftCorner ? 0 : s.filletRadius,
    r = v03FilletPairSolve(S.objects[first], S.objects[secondIndex], s.firstPick, secondPick, radius);
  if (!r.ok) {
    CI.setError(r.error);
    return false
  }
  v03PushLocalSnapshot();
  const src1 = S.objects[first],
    src2 = S.objects[secondIndex];
  beginTransaction('FILLET');
  if (s.trimMode || radius <= V03_EPS) {
    S.objects[first] = v03RetainId(src1, r.n1);
    S.objects[secondIndex] = v03RetainId(src2, r.n2)
  }
  if (r.connector) {
    delete r.connector.entityId;
    S.objects.push(r.connector);
    S.lastCreatedIndex = S.objects.length - 1;
    S.selected = new Set([S.lastCreatedIndex])
  } else S.selected = new Set([first, secondIndex]);
  G.v300EnsureStableIds(S.objects);
  commitTransaction();
  s.firstEntity = null;
  s.firstPick = null;
  s.shiftCorner = false;
  S.ghost = null;
  if (s.multiple) {
    setStage('FILLET_FIRST');
    return true
  }
  return CI.finish(`complete · radius ${fmtNum(radius)} · ${s.trimMode?'Trim':'No trim'}`)
}
export function v03CommitFilletPolyline(i) {
  const s = CI.session,
    src = S.objects[i],
    r = v03FilletPolylineSolve(src, s.filletRadius);
  if (!r.ok) {
    CI.setError(r.error);
    return false
  }
  if (!s.trimMode) {
    CI.setError('FILLET Polyline with No trim is not supported in the current safe scope; choose Trim.');
    return false
  }
  v03PushLocalSnapshot();
  beginTransaction('FILLET Polyline');
  S.objects[i] = v03RetainId(src, r.object);
  G.v300EnsureStableIds(S.objects);
  S.selected = new Set([i]);
  S.lastCreatedIndex = i;
  commitTransaction();
  if (s.multiple) {
    setStage('FILLET_FIRST');
    return true
  }
  return CI.finish(`Polyline complete · radius ${fmtNum(s.filletRadius)}`)
}

function v03ChamferConnectorStyle(connector, a, b) {
  if (!connector) return null;
  const la = String(a?.layer || '0'),
    lb = String(b?.layer || '0'),
    layer = la.toUpperCase() === lb.toUpperCase() ? la : String(S.layers.current || '0');
  return R.applyDefaults({
    ...connector,
    layer,
    color: S.state.color,
    linetype: S.state.linetype,
    lw: S.state.lw
  })
}
export function v03ChamferPairSolve(a, b, pickA, pickB, opt) {
  if (!a || !b || R.isObjectLocked(a) || R.isObjectLocked(b)) return {
    ok: false,
    error: 'Select two editable LINE objects.'
  };
  const z = V05?.chamferLinePair?.(a, b, pickA, pickB, opt);
  if (!z?.ok) return z || {
    ok: false,
    error: 'CHAMFER geometry service is unavailable.'
  };
  z.n1 = v03Style(a, z.n1);
  z.n2 = v03Style(b, z.n2);
  z.connector = v03ChamferConnectorStyle(z.connector, a, b);
  return z
}
export function v03ChamferPolylineSolve(source, opt) {
  if (!source || R.isObjectLocked(source)) return {
    ok: false,
    error: 'Select an editable 2D polyline.'
  };
  const z = V05?.chamferLinearPolyline?.(source, opt);
  if (!z?.ok) return z || {
    ok: false,
    error: 'CHAMFER polyline service is unavailable.'
  };
  z.object = v03Style(source, z.object);
  z.connectors = (z.connectors || []).map(q => R.applyDefaults({
    ...q,
    layer: source.layer || '0',
    color: S.state.color,
    linetype: S.state.linetype,
    lw: S.state.lw
  }));
  return z
}
export function v03ChamferOptions(s = CI.session) {
  return {
    method: s.chamferMethod,
    distance1: s.chamferDistance1,
    distance2: s.chamferDistance2,
    angle: s.chamferAngle
  }
}
export function v03CommitChamferPair(secondIndex, secondPick) {
  const s = CI.session,
    first = s.firstEntity;
  if (secondIndex === first) {
    CI.setError('Select a different second object.');
    return false
  }
  const opt = s.shiftCorner ? {
      ...v03ChamferOptions(s),
      method: 'DISTANCE',
      distance1: 0,
      distance2: 0
    } : v03ChamferOptions(s),
    r = v03ChamferPairSolve(S.objects[first], S.objects[secondIndex], s.firstPick, secondPick, opt);
  if (!r.ok) {
    CI.setError(r.error);
    return false
  }
  v03PushLocalSnapshot();
  const src1 = S.objects[first],
    src2 = S.objects[secondIndex];
  beginTransaction('CHAMFER');
  if (s.trimMode || s.shiftCorner) {
    S.objects[first] = v03RetainId(src1, r.n1);
    S.objects[secondIndex] = v03RetainId(src2, r.n2)
  }
  if (r.connector) {
    delete r.connector.entityId;
    S.objects.push(r.connector);
    S.lastCreatedIndex = S.objects.length - 1;
    S.selected = new Set([S.lastCreatedIndex])
  } else S.selected = new Set([first, secondIndex]);
  G.v300EnsureStableIds(S.objects);
  commitTransaction();
  s.firstEntity = null;
  s.firstPick = null;
  s.shiftCorner = false;
  S.ghost = null;
  if (s.multiple) {
    setStage('CHAMFER_FIRST');
    return true
  }
  return CI.finish(`complete · ${opt.method} · ${s.trimMode?'Trim':'No trim'}`)
}
export function v03CommitChamferPolyline(i) {
  const s = CI.session,
    src = S.objects[i],
    r = v03ChamferPolylineSolve(src, v03ChamferOptions(s));
  if (!r.ok) {
    CI.setError(r.error);
    return false
  }
  if (s.trimMode && !r.changed) {
    CI.setError('CHAMFER Polyline produced no geometric change.');
    return false
  }
  if (!s.trimMode && !(r.connectors || []).length) {
    CI.setError('CHAMFER Polyline produced no chamfer lines.');
    return false
  }
  v03PushLocalSnapshot();
  beginTransaction('CHAMFER Polyline');
  S.selected.clear();
  if (s.trimMode) {
    S.objects[i] = v03RetainId(src, r.object);
    S.selected.add(i);
    S.lastCreatedIndex = i
  } else {
    for (const q of r.connectors) {
      delete q.entityId;
      S.objects.push(q);
      S.selected.add(S.objects.length - 1);
      S.lastCreatedIndex = S.objects.length - 1
    }
  }
  G.v300EnsureStableIds(S.objects);
  commitTransaction();
  if (s.multiple) {
    setStage('CHAMFER_FIRST');
    return true
  }
  return CI.finish(`Polyline complete · ${s.chamferMethod} · ${s.trimMode?'Trim':'No trim'}`)
}
export function v03PickModifyEntity(p) {
  const i = hit(p);
  return i >= 0 && S.objects[i] && R.isObjectVisible(S.objects[i]) && !R.isObjectLocked(S.objects[i]) ? i : -1
}
