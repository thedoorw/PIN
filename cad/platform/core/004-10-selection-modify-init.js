// iCAD core sub-module 10/10: 004-10-selection-modify-init (split from core.js
// by tools/split-core-esm.mjs; evaluation order preserved, see core.js).
import {
  S,
  R,
  G,
  C
} from './state.js';
import {
  $,
  HISTORY_LIMIT,
  geometryTolerance,
  historyPrepare,
  osnapPanel
} from './004-01-state-history-grammar-data.js';
import {
  closeOsnapPanel,
  dist,
  initChromeControls,
  loadCadTrackingSettings,
  log,
  resize,
  saveCadTrackingSettings
} from './004-02-grammar-shell-mode.js';
import {
  __ICAD_CMD_PASS,
  arcData,
  v230EntityIntersections,
  v230ScopeIndices,
  v230UniquePoints
} from './004-03-dxf-command-kernel.js';
import {
  checkAutosaveOnStartup,
  ensureDefaultViewport,
  ensureRecipeLayer,
  startAutosaveTimer,
  updateSpaceTabs
} from './004-07-file-recipe.js';
import {
  geometryQaReport,
  handleLayoutCommand,
  showHelpPanel
} from './004-08-viewport-layout.js';
import {
  angleOnArc,
  cloneObj,
  draftingClearTransient,
  lineInt,
  objSegments,
  styledEntity
} from './004-09-render-input.js';
C.v240EntityIntersections = v240EntityIntersections;
// ===== platform/core/004-10-selection-modify-init.js =====
const ICAD_V210_VERSION = '2.10';
let v210Runtime = {
  atomicEdits: 0,
  recoveredErrors: 0,
  purgedInvalid: 0,
  lastCommandReset: 'none',
  lastReport: null
};

function v210FinitePoint(p) {
  return !!p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))
}

function v210ObjectValid(o) {
  if (!o || typeof o !== 'object' || !o.type) return false;
  const t = String(o.type).toLowerCase();
  if (t === 'line') return v210FinitePoint(o.a) && v210FinitePoint(o.b) && dist(o.a, o.b) > geometryTolerance;
  if (t === 'circle') return v210FinitePoint(o.c) && Number.isFinite(Number(o.r)) && Number(o.r) > geometryTolerance;
  if (t === 'arc') return v210FinitePoint(o.a) && v210FinitePoint(o.m) && v210FinitePoint(o.b);
  if (['pline', 'polyline', 'polygon', 'spline'].includes(t)) return Array.isArray(o.pts) && o.pts.length >= 2 && o.pts.every(v210FinitePoint);
  if (['rect', 'rectangle', 'ellipse', 'image', 'text', 'mtext', 'point', 'dimension', 'leader', 'block', 'array'].includes(t)) return true;
  return true;
}

function v210IntegrityReport() {
  const counts = {},
    invalid = [];
  S.objects.forEach((o, i) => {
    const t = String(o?.type || 'unknown').toLowerCase();
    counts[t] = (counts[t] || 0) + 1;
    if (!v210ObjectValid(o)) invalid.push(i)
  });
  return {
    objects: S.objects.length,
    invalid,
    counts,
    selected: [...S.selected].filter(i => i >= 0 && i < S.objects.length).length,
    undo: S.undoStack.length,
    redo: S.redoStack.length,
    mode: S.mode
  };
}

function v210PurgeInvalid(silent = false) {
  const before = S.objects.length,
    keep = [],
    map = new Map();
  S.objects.forEach((o, i) => {
    if (v210ObjectValid(o)) {
      map.set(i, keep.length);
      keep.push(o)
    }
  });
  if (keep.length === before) {
    if (!silent) log('PURGEINVALID: no invalid geometry');
    return 0
  }
  S.objects = keep;
  S.selected = new Set([...S.selected].filter(i => map.has(i)).map(i => map.get(i)));
  const removed = before - keep.length;
  v210Runtime.purgedInvalid += removed;
  R.draw();
  if (!silent) log(`PURGEINVALID: removed ${removed} invalid object(s)`);
  return removed;
}

function v210Atomic(label, fn) {
  const beforeState = R.historyState(),
    beforeSig = R.historySignature(beforeState);
  try {
    const result = fn();
    v210PurgeInvalid(true);
    const after = R.historyState(),
      afterSig = R.historySignature(after);
    if (afterSig !== beforeSig) {
      S.undoStack.push({
        label,
        state: beforeState,
        sig: beforeSig
      });
      G.historyTrimStack(S.undoStack);
      S.redoStack = [];
      v210Runtime.atomicEdits++
    }
    S.historyPending = null;
    return result;
  } catch (err) {
    v210Runtime.recoveredErrors++;
    try {
      R.restoreHistoryState(beforeState)
    } catch (_e) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('004-10-selection-modify-init:46 歷史狀態還原失敗', _e, {
        notify: true
      })
    }
    S.historyPending = null;
    log(`${label}: recovered from error - ${err?.message||err}`);
    console.error(err);
    return false;
  }
}

function v210WrapMutation(name, label) {
  try {
    const original = globalThis[name];
    if (typeof original !== 'function' || original.__v210wrapped) return;
    const wrapped = function (...args) {
      return v210Atomic(label, () => original.apply(this, args))
    };
    wrapped.__v210wrapped = true;
    wrapped.__v210original = original;
    globalThis[name] = wrapped
  } catch (e) {
    console.warn('V2.10 wrapper skipped', name, e)
  }
}
['trimAtPoint', 'extendAtPoint', 'offsetAtPoint', 'filletAtPoint', 'chamferAtPoint'].forEach(n => v210WrapMutation(n, n.toUpperCase()));
const v210CancelOriginal = R.cancelActiveCommandToSelect;
R.cancelActiveCommandToSelect = function (msg = 'Cancel') {
  S.historyPending = null;
  const r = v210CancelOriginal(msg);
  v210Runtime.lastCommandReset = new Date().toISOString();
  return r
};

function v210ResetCommandState() {
  S.historyPending = null;
  R.resetTransient();
  S.selected = new Set([...S.selected].filter(i => i >= 0 && i < S.objects.length));
  R.setMode('SELECT');
  R.draw();
  v210Runtime.lastCommandReset = new Date().toISOString();
  log('RESETCADSTATE: command state returned to SELECT')
}

function v210QaPanel() {
  const r = v210IntegrityReport();
  v210Runtime.lastReport = r;
  const typeLines = Object.entries(r.counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`);
  showHelpPanel('iCAD V2.20 Selection & OSNAP Completion QA', [{
      heading: 'Geometry Integrity',
      lines: [`Objects: ${r.objects}`, `Invalid: ${r.invalid.length}`, `Selected: ${r.selected}`, `Mode: ${r.mode}`, `Types: ${typeLines.join(' / ')||'none'}`]
    },
    {
      heading: 'History / Recovery',
      lines: [`Undo: ${r.undo}`, `Redo: ${r.redo}`, `Atomic modify edits: ${v210Runtime.atomicEdits}`, `Recovered runtime errors: ${v210Runtime.recoveredErrors}`, `Purged invalid objects: ${v210Runtime.purgedInvalid}`]
    },
    {
      heading: 'Stabilized Commands',
      lines: ['OFFSET / TRIM / EXTEND', 'JOIN / BREAK', 'FILLET / CHAMFER', 'Each completed geometry mutation is stored as one Undo step.', 'ESC clears pending command state without creating history.']
    },
    {
      heading: 'Commands',
      lines: ['`V210QA` or `STABILITYQA` opens this report.', '`PURGEINVALID` removes invalid or zero-length geometry.', '`RESETCADSTATE` clears transient command state.', '`V2QA` remains available for platform-level status.']
    },
    {
      heading: 'Scope',
      lines: ['PosterLad remains paused.', 'UI shell dimensions and tool rail proportions are unchanged.', 'V2.10 prioritizes dependable daily CAD operations over new feature count.']
    }
  ]);
  log(`V210QA: ${r.objects} objects / ${r.invalid.length} invalid / ${r.undo} undo`)
}
C.__iCADRegisterCommandModule('v210CmdOriginal', function (raw) {
  const text = String(raw || '').trim(),
    head = text.split(/\s+/)[0].toUpperCase();
  if (['V210QA', 'STABILITYQA', 'CORESTABILITYQA'].includes(head)) {
    v210QaPanel();
    return
  }
  if (head === 'PURGEINVALID') {
    return v210Atomic('PURGEINVALID', () => v210PurgeInvalid(false))
  }
  if (['RESETCADSTATE', 'COMMANDRESET'].includes(head)) {
    v210ResetCommandState();
    return
  }
  return __ICAD_CMD_PASS;
});

/* V2.40 Modify Cross-Entity Stabilization */
S.lastV240Report = {
  curvePairs: 0,
  curveIntersections: 0,
  splitCurves: 0,
  boundaries: 0,
  openBoundaries: 0,
  selfIntersections: 0,
  projected: 0,
  at: new Date().toISOString()
};

function v240Lerp(a, b, t) {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t
  }
}

function v240EllipseSamples(o, n = 144) {
  const type = String(o?.type || '').toLowerCase();
  if (!['ellipse', 'ellipsearc'].includes(type) || !o.c) return [];
  const rx = Math.abs(Number(o.rx) || 0),
    ry = Math.abs(Number(o.ry) || 0);
  if (rx <= geometryTolerance || ry <= geometryTolerance) return [];
  const s = type === 'ellipsearc' ? Number(o.start ?? 0) : 0,
    e = type === 'ellipsearc' ? Number(o.end ?? Math.PI * 2) : Math.PI * 2;
  let span = e - s;
  if (type === 'ellipsearc' && span === 0) span = Math.PI * 2;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = s + span * i / n;
    pts.push({
      x: o.c.x + Math.cos(a) * rx,
      y: o.c.y + Math.sin(a) * ry
    })
  }
  return pts
}

function v240CatmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t,
    t3 = t2 * t;
  return {
    x: .5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: .5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
  }
}

function v240SplineSamples(o, per = 18) {
  const pts = o?.pts || [];
  if (pts.length < 2) return pts.map(p => ({
    ...p
  }));
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)],
      p1 = pts[i],
      p2 = pts[i + 1],
      p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < per; j++) out.push(v240CatmullRom(p0, p1, p2, p3, j / per))
  }
  out.push({
    ...pts[pts.length - 1]
  });
  return out
}

function v240CurveSamples(o) {
  const t = String(o?.type || '').toLowerCase();
  if (t === 'ellipse' || t === 'ellipsearc') return v240EllipseSamples(o);
  if (t === 'spline') return v240SplineSamples(o);
  return null
}

function v240AsPolyline(o) {
  const pts = v240CurveSamples(o);
  return pts ? {
    ...o,
    type: 'pline',
    pts
  } : o
}

function v240EntityIntersections(a, b) {
  const ca = v240CurveSamples(a),
    cb = v240CurveSamples(b);
  if (!ca && !cb) return v230EntityIntersections(a, b);
  const aa = ca ? {
      type: 'pline',
      pts: ca
    } : a,
    bb = cb ? {
      type: 'pline',
      pts: cb
    } : b;
  const r = v230EntityIntersections(aa, bb);
  return {
    points: v230UniquePoints(r.points || [], Math.max(geometryTolerance * 20, 1e-4)),
    supported: r.supported,
    approximate: true
  }
}

function v240CurveAudit(scope = 'SELECTED') {
  const idx = v230ScopeIndices(scope);
  let pairs = 0,
    supported = 0,
    approximate = 0,
    unsupported = 0;
  const pts = [];
  for (let a = 0; a < idx.length; a++)
    for (let b = a + 1; b < idx.length; b++) {
      pairs++;
      const r = v240EntityIntersections(S.objects[idx[a]], S.objects[idx[b]]);
      if (!r.supported) unsupported++;
      else {
        supported++;
        if (r.approximate) approximate++;
        pts.push(...r.points)
      }
    }
  const u = v230UniquePoints(pts, Math.max(geometryTolerance * 20, 1e-4));
  S.lastV240Report = {
    ...S.lastV240Report,
    curvePairs: pairs,
    curveIntersections: u.length,
    at: new Date().toISOString()
  };
  return {
    scope: String(scope).toUpperCase(),
    objects: idx.length,
    pairs,
    supported,
    approximate,
    unsupported,
    raw: pts.length,
    unique: u.length,
    points: u
  }
}

function v240CurveQa(scope = 'SELECTED') {
  const r = v240CurveAudit(scope);
  showHelpPanel('iCAD V2.50 Curve Cross QA', [{
    heading: 'Coverage',
    lines: [`Scope: ${r.scope}`, `Objects: ${r.objects}`, `Pairs: ${r.pairs}`, `Supported: ${r.supported}`, `Approximate ellipse/spline pairs: ${r.approximate}`, `Unsupported: ${r.unsupported}`, `Unique intersections: ${r.unique}`]
  }, {
    heading: 'V2.40 Kernel',
    lines: ['Ellipse / Ellipse Arc sampled intersection solver', 'Spline sampled intersection solver', 'Projection to Line / Circle / Arc / Ellipse / Polyline / Spline', 'Curve split for Ellipse / Ellipse Arc / Spline', 'Closed boundary and self-intersection QA']
  }, {
    heading: 'Commands',
    lines: ['CURVECROSSQA SELECTED|ALL', 'CURVEINTERSECTIONMARKS SELECTED|ALL', 'SPLITCURVES SELECTED|ALL', 'BOUNDARYQA SELECTED|ALL', 'PROJECTPOINT']
  }, {
    heading: 'Accuracy',
    lines: ['Line / Circle / Arc remain exact where supported by V2.30.', 'Ellipse and spline intersections use controlled geometric sampling in V2.40.']
  }]);
  log(`CURVECROSSQA: ${r.unique} unique intersections / ${r.approximate} approximate pair(s)`)
}

function v240CreateCurveMarks(scope = 'SELECTED') {
  const r = v240CurveAudit(scope);
  if (!r.points.length) {
    log('CURVEINTERSECTIONMARKS: no intersections');
    return
  }
  historyPrepare('Curve Intersection Marks');
  ensureRecipeLayer('KERNEL_QA', '#ffd660');
  for (const p of r.points) S.objects.push(R.applyDefaults({
    type: 'point',
    p,
    layer: 'KERNEL_QA',
    color: '#ffd660',
    source: 'curve_kernel'
  }));
  R.historyCommit();
  R.draw();
  log(`CURVEINTERSECTIONMARKS: ${r.points.length} point(s)`)
}

function v240NearestOnSegment(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    d = dx * dx + dy * dy;
  if (d < 1e-18) return {
    x: a.x,
    y: a.y,
    t: 0,
    d: dist(p, a)
  };
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / d;
  t = Math.max(0, Math.min(1, t));
  const q = {
    x: a.x + dx * t,
    y: a.y + dy * t
  };
  return {
    ...q,
    t,
    d: dist(p, q)
  }
}

function v240ProjectToObject(p, o) {
  const t = String(o?.type || '').toLowerCase();
  let best = null;
  const take = q => {
    if (q && (!best || q.d < best.d)) best = q
  };
  if (t === 'line') take(v240NearestOnSegment(p, o.a, o.b));
  else if (t === 'circle') {
    const a = Math.atan2(p.y - o.c.y, p.x - o.c.x);
    const q = {
      x: o.c.x + Math.cos(a) * o.r,
      y: o.c.y + Math.sin(a) * o.r
    };
    take({
      ...q,
      d: dist(p, q)
    })
  } else if (t === 'arc') {
    const ad = arcData(o);
    if (ad) {
      let a = Math.atan2(p.y - ad.c.y, p.x - ad.c.x),
        q = {
          x: ad.c.x + Math.cos(a) * ad.r,
          y: ad.c.y + Math.sin(a) * ad.r
        };
      if (!angleOnArc(q, ad)) {
        const ends = [o.a, o.b];
        q = dist(p, ends[0]) < dist(p, ends[1]) ? ends[0] : ends[1]
      }
      take({
        ...q,
        d: dist(p, q)
      })
    }
  } else {
    const pts = v240CurveSamples(o) || (o.pts || null);
    if (pts)
      for (let i = 1; i < pts.length; i++) take(v240NearestOnSegment(p, pts[i - 1], pts[i]));
    else
      for (const s of objSegments(o) || []) take(v240NearestOnSegment(p, s.a, s.b))
  }
  return best
}

function v240ProjectSelected() {
  if (!S.selected.size) {
    log('PROJECTPOINT: select one target object first');
    return
  }
  const i = [...S.selected][0],
    o = S.objects[i];
  if (!o) {
    log('PROJECTPOINT: invalid target');
    return
  }
  const raw = prompt('Point to project: x,y', '0,0');
  if (raw === null) return;
  const m = raw.split(',').map(Number);
  if (m.length < 2 || !m.every(Number.isFinite)) {
    log('PROJECTPOINT: invalid x,y');
    return
  }
  const q = v240ProjectToObject({
    x: m[0],
    y: m[1]
  }, o);
  if (!q) {
    log('PROJECTPOINT: unsupported target');
    return
  }
  historyPrepare('Project Point');
  ensureRecipeLayer('KERNEL_QA', '#76d476');
  S.objects.push(R.applyDefaults({
    type: 'point',
    p: {
      x: q.x,
      y: q.y
    },
    layer: 'KERNEL_QA',
    color: '#76d476',
    source: 'projection'
  }));
  R.historyCommit();
  S.lastV240Report.projected++;
  R.draw();
  log(`PROJECTPOINT: ${q.x.toFixed(4)}, ${q.y.toFixed(4)} distance ${q.d.toFixed(4)}`)
}

function v240SplitCurves(scope = 'SELECTED') {
  const targets = v230ScopeIndices(scope).filter(i => ['ellipse', 'ellipsearc', 'spline'].includes(String(S.objects[i]?.type || '').toLowerCase()));
  if (!targets.length) {
    log('SPLITCURVES: no ellipse / ellipsearc / spline targets');
    return
  }
  historyPrepare('Split Curves');
  let changed = 0,
    made = 0;
  for (const i of [...targets].sort((a, b) => b - a)) {
    const o = S.objects[i],
      samples = v240CurveSamples(o);
    if (!samples || samples.length < 3) continue;
    const hits = [];
    for (let j = 0; j < S.objects.length; j++) {
      if (j === i || !R.isObjectVisible(S.objects[j])) continue;
      const r = v240EntityIntersections(o, S.objects[j]);
      for (const p of r.points || []) {
        let best = {
          k: -1,
          d: Infinity
        };
        for (let k = 0; k < samples.length; k++) {
          const d = dist(p, samples[k]);
          if (d < best.d) best = {
            k,
            d
          }
        }
        if (best.k > 1 && best.k < samples.length - 2) hits.push(best.k)
      }
    }
    const cuts = [...new Set(hits)].sort((a, b) => a - b);
    if (!cuts.length) continue;
    const bounds = [0, ...cuts, samples.length - 1],
      parts = [];
    for (let k = 1; k < bounds.length; k++) {
      const pts = samples.slice(bounds[k - 1], bounds[k] + 1);
      if (pts.length > 1) parts.push(styledEntity(o, {
        type: 'pline',
        pts
      }))
    }
    if (parts.length > 1) {
      S.objects.splice(i, 1, ...parts);
      changed++;
      made += parts.length
    }
  }
  R.historyCommit();
  S.selected.clear();
  R.draw();
  S.lastV240Report.splitCurves = changed;
  log(`SPLITCURVES: ${changed} curve(s) split into ${made} polyline segment(s)`)
}

function v240BoundaryInfo(o) {
  const t = String(o?.type || '').toLowerCase();
  let pts = null,
    closed = false;
  if (t === 'rect' || t === 'circle' || t === 'ellipse' || t === 'region') closed = true;
  else if (t === 'polygon') closed = true;
  else if (['pline', 'spline', 'boundary'].includes(t)) {
    pts = v240CurveSamples(o) || o.pts || [];
    closed = pts.length > 2 && dist(pts[0], pts[pts.length - 1]) <= Math.max(S.joinTolerance, geometryTolerance * 10)
  } else if (t === 'ellipsearc' || t === 'arc') closed = false;
  if (!pts && ['polygon', 'boundary', 'region'].includes(t)) pts = o.pts || [];
  let self = 0;
  if (pts && pts.length > 3) {
    for (let i = 1; i < pts.length; i++)
      for (let j = i + 2; j < pts.length; j++) {
        if (i === 1 && j === pts.length - 1) continue;
        const p = lineInt(pts[i - 1], pts[i], pts[j - 1], pts[j], true, true);
        if (p) self++
      }
  }
  return {
    closed,
    self
  }
}

function v240BoundaryQa(scope = 'SELECTED') {
  const idx = v230ScopeIndices(scope);
  let closed = 0,
    open = 0,
    self = 0;
  const lines = [];
  for (const i of idx) {
    const r = v240BoundaryInfo(S.objects[i]);
    if (r.closed) closed++;
    else open++;
    self += r.self;
    if (r.self) lines.push(`#${i} ${S.objects[i].type}: ${r.self} self-intersection(s)`)
  }
  S.lastV240Report = {
    ...S.lastV240Report,
    boundaries: closed,
    openBoundaries: open,
    selfIntersections: self,
    at: new Date().toISOString()
  };
  showHelpPanel('iCAD V2.50 Boundary QA', [{
    heading: 'Boundary Status',
    lines: [`Scope: ${String(scope).toUpperCase()}`, `Objects: ${idx.length}`, `Closed: ${closed}`, `Open: ${open}`, `Self intersections: ${self}`]
  }, {
    heading: 'Problem Objects',
    lines: lines.length ? lines : ['No self-intersections detected in sampled/polyline boundaries.']
  }, {
    heading: 'Use',
    lines: ['Closed boundary detection supports RECT / CIRCLE / ELLIPSE / POLYGON / REGION.', 'Polyline / spline closure uses geometry tolerance.', 'Use this QA before HATCH / REGION / Auto Drawing cleanup.']
  }]);
  log(`BOUNDARYQA: closed ${closed}, open ${open}, self ${self}`)
}

function v240Qa() {
  const c = v240CurveAudit('SELECTED'),
    g = typeof geometryAudit === 'function' ? geometryAudit() : geometryQaReport();
  showHelpPanel('iCAD V2.50 Modify Cross-Entity Stabilization', [{
    heading: 'Curve Kernel',
    lines: [`Pairs: ${c.pairs}`, `Unique intersections: ${c.unique}`, `Approximate pairs: ${c.approximate}`, `Unsupported: ${c.unsupported}`]
  }, {
    heading: 'Geometry',
    lines: [`Objects: ${S.objects.length}`, `Invalid: ${g.invalid||0}`, `Undo: ${S.undoStack.length}`, `Split curves: ${S.lastV240Report.splitCurves}`, `Projected points: ${S.lastV240Report.projected}`]
  }, {
    heading: 'Completed in V2.40',
    lines: ['Ellipse and Ellipse Arc intersection coverage', 'Spline sampled intersection coverage', 'Projection utilities', 'Curve splitting', 'Closed boundary and self-intersection QA']
  }, {
    heading: 'Next',
    lines: ['Modify cross-entity regression with ellipse/spline.', 'Selection grip editing and remaining OSNAP modes.', 'DXF ellipse/spline/text/block mapping.']
  }]);
  log('V240QA complete')
}
C.__iCADRegisterCommandModule('v240CmdOriginal', function (raw) {
  const text = String(raw || '').trim(),
    parts = text.split(/\s+/),
    head = (parts[0] || '').toUpperCase(),
    arg = (parts[1] || 'SELECTED').toUpperCase();
  if (['V240QA', 'KERNEL240QA'].includes(head)) {
    v240Qa();
    return
  }
  if (['CURVECROSSQA', 'ELLIPSECROSSQA', 'SPLINECROSSQA'].includes(head)) {
    v240CurveQa(arg);
    return
  }
  if (['CURVEINTERSECTIONMARKS', 'CURVEMARKS'].includes(head)) {
    v240CreateCurveMarks(arg);
    return
  }
  if (['SPLITCURVES', 'SPLITELLIPSE', 'SPLITSPLINE'].includes(head)) {
    v240SplitCurves(arg);
    return
  }
  if (['BOUNDARYQA', 'CLOSEDBOUNDARYQA'].includes(head)) {
    v240BoundaryQa(arg);
    return
  }
  if (['PROJECTPOINT', 'PROJECTQA'].includes(head)) {
    v240ProjectSelected();
    return
  }
  return __ICAD_CMD_PASS;
});

C.toggle = function toggle(k) {
  const key = String(k || '').toUpperCase();
  S.flags[key] = !S.flags[key];
  if (key === 'ORTHO' && S.flags.ORTHO) S.flags.POLAR = false;
  if (key === 'POLAR' && S.flags.POLAR) S.flags.ORTHO = false;
  if (key === 'OSNAP' && S.flags.OSNAP) S.osnapMode = 'PERSISTENT';
  if (key === 'OTRACK' && !S.flags.OTRACK) draftingClearTransient('otrack-off');
  R.updateStatusToggles();
  saveCadTrackingSettings();
  if (['GRID', 'SNAP', 'ORTHO'].includes(key)) window.__iCAD_DOCUMENT_MANAGER_V01__?.markDirty?.('drafting-setting-' + key.toLowerCase());
  R.draw();
  log(`${key}: ${S.flags[key]?'ON':'OFF'}`)
};

function initCadStatusButtons() {
  loadCadTrackingSettings();
  R.updateStatusToggles();
  ['GRID', 'SNAP', 'ORTHO', 'POLAR', 'OSNAP', 'OTRACK'].forEach(k => {
    const el = $('#' + k);
    if (el) el.onclick = () => C.toggle(k)
  });
  const os = $('#OSNAP');
  if (os) os.addEventListener('contextmenu', R.openOsnapPanel);
  const po = $('#POLAR');
  if (po) po.addEventListener('contextmenu', e => {
    e.preventDefault();
    const v = prompt('Polar angle increment', String(S.polarSettings.angle || 45));
    if (v !== null) {
      const n = parseFloat(v);
      if (Number.isFinite(n) && n > 0) {
        S.polarSettings.angle = n;
        if (!S.flags.POLAR) C.toggle('POLAR');
        else if (S.flags.ORTHO) C.toggle('ORTHO');
        else {
          R.updateStatusToggles();
          saveCadTrackingSettings();
          R.draw()
        }
        log('POLAR angle: ' + n + '°')
      }
    }
  });
  document.addEventListener('click', e => {
    if (osnapPanel && osnapPanel.style.display === 'block' && !e.target.closest('.osnap-panel') && !e.target.closest('#OSNAP')) closeOsnapPanel()
  });
}
initCadStatusButtons();
initChromeControls();
$('#TAB_MODEL')?.addEventListener('click', R.switchToModelSpace);
$('#TAB_LAYOUT')?.addEventListener('click', () => R.switchToLayoutSpace(true));
$('#TAB_ADD_LAYOUT')?.addEventListener('click', () => handleLayoutCommand(['NEW', 'Layout' + (R.layoutNames().length + 1)]));
ensureDefaultViewport();
updateSpaceTabs();
startAutosaveTimer();
resize();
R.setMode('SELECT');
R.draw();
checkAutosaveOnStartup();

/* V2.40 Modify Cross-Entity Stabilization. PosterLad remains paused. */

/* V2.50 Modify Cross-Entity Stabilization */
S.lastV250Report = {
  converted: 0,
  normalized: 0,
  invalid: 0,
  scope: 'SELECTED'
};

function v250Scope(scope = 'SELECTED') {
  const s = String(scope || 'SELECTED').toUpperCase();
  if (s === 'ALL') return S.objects.map((_, i) => i).filter(i => R.isObjectVisible(S.objects[i]));
  return [...S.selected].filter(i => S.objects[i] && R.isObjectVisible(S.objects[i]));
}

function v250EntityFamily(o) {
  const t = String(o?.type || '').toLowerCase();
  if (['line', 'pline', 'polyline', 'polygon', 'rect', 'rectangle'].includes(t)) return 'LINEAR';
  if (['circle', 'arc'].includes(t)) return 'CIRCULAR';
  if (['ellipse', 'ellipsearc'].includes(t)) return 'ELLIPTIC';
  if (t === 'spline') return 'SPLINE';
  return 'OTHER';
}

function v250ModifyCapability(o) {
  const f = v250EntityFamily(o);
  const base = {
    MOVE: true,
    COPY: true,
    ROTATE: true,
    SCALE: true,
    MIRROR: true,
    ERASE: true
  };
  if (f === 'LINEAR') return {
    ...base,
    OFFSET: true,
    TRIM: true,
    EXTEND: true,
    JOIN: true,
    BREAK: true,
    FILLET: true,
    CHAMFER: true,
    STRETCH: true
  };
  if (f === 'CIRCULAR') return {
    ...base,
    OFFSET: true,
    TRIM: true,
    EXTEND: f === 'CIRCULAR',
    JOIN: false,
    BREAK: true,
    FILLET: false,
    CHAMFER: false,
    STRETCH: false
  };
  if (f === 'ELLIPTIC') return {
    ...base,
    OFFSET: false,
    TRIM: 'APPROX',
    EXTEND: false,
    JOIN: false,
    BREAK: 'APPROX',
    FILLET: false,
    CHAMFER: false,
    STRETCH: false
  };
  if (f === 'SPLINE') return {
    ...base,
    OFFSET: false,
    TRIM: 'APPROX',
    EXTEND: false,
    JOIN: false,
    BREAK: 'APPROX',
    FILLET: false,
    CHAMFER: false,
    STRETCH: false
  };
  return {
    ...base,
    OFFSET: false,
    TRIM: false,
    EXTEND: false,
    JOIN: false,
    BREAK: false,
    FILLET: false,
    CHAMFER: false,
    STRETCH: false
  };
}

function v250ModifyAudit(scope = 'SELECTED') {
  const ids = v250Scope(scope),
    types = {},
    families = {},
    capability = {};
  let invalid = 0;
  for (const i of ids) {
    const o = S.objects[i],
      t = String(o?.type || 'unknown').toUpperCase(),
      f = v250EntityFamily(o);
    types[t] = (types[t] || 0) + 1;
    families[f] = (families[f] || 0) + 1;
    if (typeof objectInvalidReason === 'function' && objectInvalidReason(o)) invalid++;
    const c = v250ModifyCapability(o);
    for (const [k, v] of Object.entries(c)) {
      const key = k + ':' + String(v);
      capability[key] = (capability[key] || 0) + 1
    }
  }
  return {
    scope: String(scope).toUpperCase(),
    count: ids.length,
    types,
    families,
    capability,
    invalid
  };
}

function v250NormalizeObject(o) {
  if (!o) return o;
  const n = cloneObj(o),
    t = String(n.type || '').toLowerCase();
  if ((t === 'pline' || t === 'polyline' || t === 'polygon') && Array.isArray(n.pts)) {
    const pts = [];
    for (const p of n.pts) {
      if (!p || !Number.isFinite(+p.x) || !Number.isFinite(+p.y)) continue;
      const q = {
        x: +p.x,
        y: +p.y
      };
      if (!pts.length || dist(q, pts[pts.length - 1]) > geometryTolerance) pts.push(q)
    }
    if (pts.length > 2) {
      let changed = true;
      while (changed && pts.length > 2) {
        changed = false;
        for (let i = 1; i < pts.length - 1; i++) {
          const a = pts[i - 1],
            b = pts[i],
            c = pts[i + 1],
            cross = Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x));
          if (cross <= geometryTolerance) {
            pts.splice(i, 1);
            changed = true;
            break
          }
        }
      }
    }
    n.pts = pts;
  }
  if (t === 'circle') n.r = Math.abs(Number(n.r) || 0);
  if (t === 'arc') {
    n.r = Math.abs(Number(n.r) || 0);
    if (Number.isFinite(+n.a0)) n.a0 = +n.a0;
    if (Number.isFinite(+n.a1)) n.a1 = +n.a1
  }
  if (['ellipse', 'ellipsearc'].includes(t)) {
    n.rx = Math.abs(Number(n.rx) || Number(n.r1) || 0);
    n.ry = Math.abs(Number(n.ry) || Number(n.r2) || 0)
  }
  return n;
}

function v250PrepareModify(scope = 'SELECTED') {
  const ids = v250Scope(scope);
  if (!ids.length) {
    log('PREPAREMODIFY: no objects');
    return
  }
  historyPrepare('Prepare Modify');
  let normalized = 0,
    converted = 0;
  const replacements = [];
  for (const i of ids) {
    const o = S.objects[i],
      t = String(o?.type || '').toLowerCase();
    if (['ellipse', 'ellipsearc', 'spline'].includes(t)) {
      const pts = v240CurveSamples(o);
      if (pts && pts.length > 1) {
        replacements.push([i, styledEntity(o, {
          type: 'pline',
          pts,
          closed: t === 'ellipse'
        })]);
        converted++
      }
    } else {
      const n = v250NormalizeObject(o);
      if (JSON.stringify(n) !== JSON.stringify(o)) {
        replacements.push([i, n]);
        normalized++
      }
    }
  }
  for (const [i, n] of replacements) S.objects[i] = n;
  R.historyCommit();
  R.draw();
  S.lastV250Report = {
    converted,
    normalized,
    invalid: 0,
    scope: String(scope).toUpperCase()
  };
  log(`PREPAREMODIFY: converted ${converted}, normalized ${normalized}`);
}

function v250PurgeAndNormalize(scope = 'ALL') {
  const ids = new Set(v250Scope(scope));
  if (!ids.size) {
    log('MODIFYREPAIR: no objects');
    return
  }
  historyPrepare('Modify Repair');
  let normalized = 0,
    invalid = 0;
  const next = [];
  for (let i = 0; i < S.objects.length; i++) {
    let o = S.objects[i];
    if (ids.has(i)) {
      o = v250NormalizeObject(o);
      normalized++;
      if (typeof objectInvalidReason === 'function' && objectInvalidReason(o)) {
        invalid++;
        continue
      }
    }
    next.push(o)
  }
  S.objects = next;
  S.selected.clear();
  R.historyCommit();
  R.draw();
  S.lastV250Report = {
    converted: 0,
    normalized,
    invalid,
    scope: String(scope).toUpperCase()
  };
  log(`MODIFYREPAIR: normalized ${normalized}, removed ${invalid}`)
}

function v250Qa(scope = 'SELECTED') {
  const r = v250ModifyAudit(scope);
  const fam = Object.entries(r.families).map(([k, v]) => `${k}: ${v}`);
  const typ = Object.entries(r.types).map(([k, v]) => `${k}: ${v}`);
  showHelpPanel('iCAD V2.50 Modify Cross-Entity QA', [{
    heading: 'Selection',
    lines: [`Scope: ${r.scope}`, `Objects: ${r.count}`, `Invalid: ${r.invalid}`, ...fam]
  }, {
    heading: 'Entity Types',
    lines: typ.length ? typ : ['None']
  }, {
    heading: 'Interoperability',
    lines: ['Linear and circular entities use native modify paths.', 'Ellipse / Ellipse Arc / Spline can be explicitly converted to editable polylines with PREPAREMODIFY.', 'Conversion is transactional and can be undone once.', 'No silent conversion occurs during normal commands.']
  }, {
    heading: 'Commands',
    lines: ['MODCROSSQA SELECTED|ALL', 'PREPAREMODIFY SELECTED|ALL', 'MODIFYREPAIR SELECTED|ALL', 'V250QA']
  }, {
    heading: 'Last Repair',
    lines: [`Converted: ${S.lastV250Report.converted}`, `Normalized: ${S.lastV250Report.normalized}`, `Removed invalid: ${S.lastV250Report.invalid}`]
  }]);
  log('V250QA complete')
}
C.__iCADRegisterCommandModule('v250CmdOriginal', function (raw) {
  const text = String(raw || '').trim(),
    parts = text.split(/\s+/),
    head = (parts[0] || '').toUpperCase(),
    arg = (parts[1] || 'SELECTED').toUpperCase();
  if (['V250QA', 'MODSTABILITYQA'].includes(head)) {
    v250Qa(arg);
    return
  }
  if (['MODCROSSQA', 'MODIFYCROSSQA'].includes(head)) {
    v250Qa(arg);
    return
  }
  if (['PREPAREMODIFY', 'CURVETOPLINE'].includes(head)) {
    v250PrepareModify(arg);
    return
  }
  if (['MODIFYREPAIR', 'NORMALIZEMODIFY'].includes(head)) {
    v250PurgeAndNormalize(arg);
    return
  }
  return __ICAD_CMD_PASS;
});

export {
  ICAD_V210_VERSION,
  initCadStatusButtons,
  v210Atomic,
  v210CancelOriginal,
  v210FinitePoint,
  v210IntegrityReport,
  v210ObjectValid,
  v210PurgeInvalid,
  v210QaPanel,
  v210ResetCommandState,
  v210Runtime,
  v210WrapMutation,
  v240AsPolyline,
  v240BoundaryInfo,
  v240BoundaryQa,
  v240CatmullRom,
  v240CreateCurveMarks,
  v240CurveAudit,
  v240CurveQa,
  v240CurveSamples,
  v240EllipseSamples,
  v240Lerp,
  v240NearestOnSegment,
  v240ProjectSelected,
  v240ProjectToObject,
  v240Qa,
  v240SplineSamples,
  v240SplitCurves,
  v250EntityFamily,
  v250ModifyAudit,
  v250ModifyCapability,
  v250NormalizeObject,
  v250PrepareModify,
  v250PurgeAndNormalize,
  v250Qa,
  v250Scope
};
