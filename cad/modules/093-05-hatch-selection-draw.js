// 093-05 Hatch/revcloud input, selection, line/pline/polygon, transform,
// array, annotation, blend. Split from 093 (stmts 221-289).
import {
  ICAD_ARRAY_LIMITS,
  activeEditObjects,
  activeHit,
  addSelectionWithGroup,
  arcData,
  arcSweepData,
  cloneObj,
  currentLayoutObjects,
  dist,
  eraseObjectProtected,
  geometryTolerance,
  historyPrepare,
  historyRollback,
  hit,
  icadArrayCommit,
  icadArrayCreate,
  icadArrayEdit,
  icadArrayEditCandidate,
  icadArrayMembers,
  icadArrayPathSupported,
  layerRecord,
  regularPolygonVertices,
  rememberSelection,
  selbox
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
  blockCoreApi,
  blockCoreApply,
  clonePoint,
  fmtNum,
  fmtPoint,
  record
} from './093-01-shell-options.js';
import {
  arcSweep,
  beginTransaction,
  cancel,
  clearError,
  clearSelectionVisual,
  commitTransaction,
  consumePlinePendingWidth,
  lineSegment,
  plineBuildObject,
  plineCurrentPoint,
  segmentTangent,
  setStage,
  tangentArcSegment
} from './093-02-prompt-session.js';
import {
  V05,
  v05ExplodeSelected,
  v05JoinEndSelection,
  v05Styled
} from './093-03-dim-draw-offset.js';
import {
  V03_EPS,
  v03CaptureStretchSelection,
  v03CommitStretch,
  v03MirrorResult
} from './093-04-trim-modify.js';

export const V04 = window.__iCAD_HATCH_REVCLOUD_V04__;

function v04HatchOptions() {
  return {
    pattern: CI.session.hatchPattern,
    patternType: CI.session.hatchPatternType,
    angle: CI.session.hatchAngle,
    scale: CI.session.hatchScale,
    spacing: CI.session.hatchSpacing,
    color: CI.session.hatchColor,
    gradientColor2: CI.session.hatchGradientColor2,
    transparency: CI.session.hatchTransparency,
    associative: CI.session.hatchAssociative,
    islandMode: CI.session.hatchIsland,
    origin: CI.session.hatchOrigin || {
      x: 0,
      y: 0
    }
  }
}

function v04PreviewHatch(rows, refs, seed = null) {
  if (!rows?.length) {
    CI.setError('No closed boundary resolved.');
    return false
  }
  CI.session.hatchRows = cloneObj(rows);
  CI.session.hatchRefs = [...new Set(refs || [])];
  CI.session.hatchSeed = seed ? clonePoint(seed) : null;
  S.temp = V04.makeHatch(rows, CI.session.hatchRefs, v04HatchOptions());
  S.temp._preview = true;
  R.requestCadDrawFrame?.('hatch-v04-preview');
  setStage('HATCH_CONFIRM');
  return true
}
export function v04HatchPick(p) {
  const r = V04.resolvePick(p);
  if (!r.ok) {
    CI.setError(r.error);
    S.temp = null;
    return false
  }
  return v04PreviewHatch(r.rows, r.sourceBoundaryRefs, p)
}

function v04HatchFromSelection() {
  const ids = [...S.selected];
  const rows = V04.resolveObjects(ids);
  if (!rows.length) {
    CI.setError('Selected objects do not form a closed hatch boundary.');
    setStage('SELECT');
    return false
  }
  const refs = [...new Set(rows.flatMap(x => x.sourceRefs || []))];
  return v04PreviewHatch(rows, refs, null)
}
export function v04RebuildHatchPreview() {
  if (!CI.session?.hatchRows?.length) return false;
  S.temp = V04.makeHatch(CI.session.hatchRows, CI.session.hatchRefs || [], v04HatchOptions());
  S.temp._preview = true;
  R.requestCadDrawFrame?.('hatch-v04-preview-update');
  CI.render();
  return true
}
export function v04CommitHatch() {
  if (!CI.session?.hatchRows?.length) {
    CI.setError('Pick a valid internal point or select boundary objects first.');
    return false
  }
  beginTransaction('HATCH');
  const o = V04.makeHatch(CI.session.hatchRows, CI.session.hatchRefs || [], v04HatchOptions());
  S.objects.push(o);
  G.v300EnsureStableIds(S.objects);
  S.lastCreatedIndex = S.objects.length - 1;
  S.selected = new Set([S.lastCreatedIndex]);
  commitTransaction();
  return CI.finish(`complete · ${o.pattern} · ${o.islandMode} · ${o.associative?'Associative':'Non-associative'}`)
}
export function v04SetHatchPattern(pat) {
  CI.session.hatchPattern = String(pat).toUpperCase();
  CI.session.hatchPatternType = CI.session.hatchPattern === 'SOLID' ? 'SOLID' : CI.session.hatchPattern === 'GRADIENT' ? 'GRADIENT' : CI.session.hatchPattern === 'USER' ? 'USER' : 'PREDEFINED';
  if (CI.session.hatchEditTarget !== null && Number.isInteger(CI.session.hatchEditTarget)) v04ApplyHatchEdit();
  if (CI.session.hatchRows?.length) {
    v04RebuildHatchPreview();
    setStage('HATCH_CONFIRM')
  } else setStage(CI.session.hatchReturn || 'HATCH_PICK');
  return true
}
export function v04EditSelectedHatch() {
  const i = [...S.selected].find(i => S.objects[i]?.type === 'hatch');
  if (i === undefined) {
    CI.session.hatchEditTarget = null;
    setStage('HATCH_EDIT_SELECT');
    return true
  }
  CI.session.hatchEditTarget = i;
  const o = S.objects[i];
  CI.session.hatchPattern = o.pattern;
  CI.session.hatchPatternType = o.patternType;
  CI.session.hatchAngle = o.angle;
  CI.session.hatchScale = o.scale;
  CI.session.hatchSpacing = o.spacing;
  CI.session.hatchColor = o.color;
  CI.session.hatchGradientColor2 = o.gradientColor2;
  CI.session.hatchTransparency = o.transparency;
  CI.session.hatchAssociative = o.associative;
  CI.session.hatchIsland = o.islandMode;
  CI.session.hatchOrigin = cloneObj(o.origin);
  CI.session.hatchReturn = 'HATCH_PROPERTIES';
  setStage('HATCH_PROPERTIES');
  return true
}
export function v04ApplyHatchEdit() {
  const i = CI.session.hatchEditTarget;
  if (!Number.isInteger(i) || S.objects[i]?.type !== 'hatch') return false;
  beginTransaction('HATCHEDIT');
  const o = S.objects[i],
    opt = v04HatchOptions();
  Object.assign(o, {
    pattern: opt.pattern,
    patternType: opt.patternType,
    angle: opt.angle,
    scale: opt.scale,
    spacing: opt.spacing,
    color: opt.color,
    gradientColor2: opt.gradientColor2,
    transparency: opt.transparency,
    associative: opt.associative,
    islandMode: opt.islandMode,
    origin: cloneObj(opt.origin)
  });
  V04.syncCompat(o);
  commitTransaction();
  R.requestCadDrawFrame?.('hatch-v04-edit');
  return true
}

function v04RevInput() {
  return {
    sourcePath: CI.session.revPath,
    closed: CI.session.revClosed,
    minArc: CI.session.revMin,
    maxArc: CI.session.revMax,
    approxArc: CI.session.revApprox,
    style: CI.session.revStyle,
    direction: CI.session.revDirection
  }
}
export function v04CommitRev(sourcePath, closed, replaceIndex = null) {
  if (replaceIndex === null && layerRecord(S.layers.current)?.locked) {
    CI.setError('Current layer is locked.');
    return false
  }
  const r = V04.makeRevcloud({
    sourcePath,
    closed,
    minArc: CI.session.revMin,
    maxArc: CI.session.revMax,
    approxArc: CI.session.revApprox,
    style: CI.session.revStyle,
    direction: CI.session.revDirection
  }, replaceIndex !== null ? S.objects[replaceIndex] : null);
  if (!r.ok) {
    CI.setError(r.error);
    return false
  }
  beginTransaction('REVCLOUD');
  if (replaceIndex !== null) {
    const source = S.objects[replaceIndex],
      stableId = source?.entityId;
    S.objects[replaceIndex] = r.object;
    if (stableId) S.objects[replaceIndex].entityId = stableId;
    S.selected = new Set([replaceIndex]);
    S.lastCreatedIndex = replaceIndex
  } else {
    S.objects.push(r.object);
    G.v300EnsureStableIds(S.objects);
    S.lastCreatedIndex = S.objects.length - 1;
    S.selected = new Set([S.lastCreatedIndex])
  }
  commitTransaction();
  return CI.finish(`complete · ${CI.session.revStyle} · Arc ~${fmtNum(CI.session.revApprox)}`)
}
export function v04RevPreview(path, closed) {
  const r = V04.makeRevcloud({
    sourcePath: path,
    closed,
    minArc: CI.session.revMin,
    maxArc: CI.session.revMax,
    approxArc: CI.session.revApprox,
    style: CI.session.revStyle,
    direction: CI.session.revDirection
  });
  S.temp = r.ok ? r.object : null;
  R.requestCadDrawFrame?.('revcloud-v04-preview');
  return r
}
export function v04RevObjectPick(p) {
  const i = hit(p),
    o = i >= 0 ? S.objects[i] : null;
  if (!o || R.isObjectLocked(o)) {
    CI.setError('Select an unlocked CIRCLE/ELLIPSE/RECTANGLE/CLOSED POLYLINE/POLYGON object.');
    return false
  }
  const eligible = o.type === 'circle' || o.type === 'ellipse' || o.type === 'rect' || o.type === 'polygon' || (o.type === 'pline' && o.closed);
  if (!eligible) {
    CI.setError('REVCLOUD Object supports CIRCLE, ELLIPSE, RECTANGLE, POLYGON, and closed POLYLINE in the current aligned 2D scope. SPLINE conversion is deferred.');
    return false
  }
  const src = V04.sourcePath(o);
  if (!src || !src.closed) {
    CI.setError('Selected object must resolve to a closed conversion path.');
    return false
  }
  return v04CommitRev(src.points, true, i)
}
export function v04RevModifyPick(p) {
  const i = hit(p);
  if (i < 0 || S.objects[i]?.type !== 'revcloud') {
    CI.setError('Select an existing revision cloud.');
    return false
  }
  CI.session.revEditTarget = i;
  const o = S.objects[i];
  CI.session.revMin = o.minArc;
  CI.session.revMax = o.maxArc;
  CI.session.revApprox = Number(o.approxArc) || ((Number(o.minArc) || 0) + (Number(o.maxArc) || 0)) / 2 || CI.session.revApprox;
  CI.session.revStyle = o.style;
  CI.session.revDirection = o.direction;
  S.selected = new Set([i]);
  setStage('REV_MODIFY');
  return true
}
export function v04ApplyRevEdit(kind, value) {
  const i = CI.session.revEditTarget,
    o = S.objects[i];
  if (!o || o.type !== 'revcloud') return false;
  beginTransaction('REVCLOUD Edit');
  let ok = true;
  if (kind === 'reverse') V04.reverseRevcloud(o);
  else {
    const opts = {};
    if (kind === 'arc') {
      opts.minArc = CI.session.revMin;
      opts.maxArc = CI.session.revMax
    }
    if (kind === 'style') opts.style = CI.session.revStyle;
    const r = V04.regenerateRevcloud(o, opts);
    ok = r.ok;
    if (!ok) {
      historyRollback();
      CI.session.transactionOpen = false;
      CI.setError(r.error);
      return false
    }
  }
  commitTransaction();
  S.selected = new Set([i]);
  R.requestCadDrawFrame?.('revcloud-v04-edit');
  return true
}
export function v04FreehandFinish() {
  if (!CI.session?.revFreehandActive) return false;
  CI.session.revFreehandActive = false;
  const path = V04.simplifyPath(CI.session.revFreehand || [], Math.max(.25, CI.session.revMin * .18));
  CI.session.revFreehand = [];
  if (path.length < 2) {
    CI.setError('Freehand path is too short.');
    return false
  }
  const closed = path.length > 2 && dist(path[0], path[path.length - 1]) <= CI.session.revMax;
  return v04CommitRev(path, closed)
}

function pushSelectionSnapshot() {
  if (!CI.session) return;
  CI.session.selectionSnapshots.push({
    ids: [...S.selected],
    stretchMap: cloneObj(CI.session.stretchMap || {})
  });
  if (CI.session.selectionSnapshots.length > 32) CI.session.selectionSnapshots.shift()
}

function applySelectionIndices(indices, replace = false, meta = null) {
  const s = CI.session;
  if (!s) return false;
  pushSelectionSnapshot();
  if (replace && s.selectionOp !== 'REMOVE') S.selected.clear();
  for (const i of indices) {
    if (i < 0 || !S.objects[i] || !R.isObjectVisible(S.objects[i])) continue;
    if (s.selectionOp === 'REMOVE') S.selected.delete(i);
    else addSelectionWithGroup?.(i) ?? S.selected.add(i)
  }
  if (s.command === 'STRETCH') v03CaptureStretchSelection(indices, meta?.rect || null, meta?.kind || 'Individual');
  R.requestCadDrawFrame?.('command-selection');
  clearError();
  CI.render();
  return true
}

function selectAt(p) {
  const paperMove = CI.session?.command === 'MOVE' && CI.v05PaperCommandContext(),
    arr = paperMove ? activeEditObjects() : S.objects,
    i = paperMove ? activeHit(p) : hit(p);
  if (i < 0 || !arr[i]) {
    CI.setError('No object found at point.');
    return false
  }
  pushSelectionSnapshot();
  if (CI.session.selectionOp === 'REMOVE') {
    S.selected.delete(i);
    if (CI.session.command === 'STRETCH') delete CI.session.stretchMap[i]
  } else {
    if (paperMove) S.selected.add(i);
    else addSelectionWithGroup?.(i) ?? S.selected.add(i);
    if (CI.session.command === 'STRETCH') v03CaptureStretchSelection([i], null, 'Individual')
  }
  record('response', `${CI.session.selectionOp==='REMOVE'?'Removed':'Selected'} object ${i}`);
  R.requestCadDrawFrame?.('command-selection');
  clearError();
  CI.render();
  return true
}
export function selectionKeyword(kind) {
  const s = CI.session;
  if (!s) return false;
  if (kind === 'select-add') {
    s.selectionOp = 'ADD';
    record('response', 'Selection mode: Add');
    CI.render();
    return true
  }
  if (kind === 'select-remove') {
    s.selectionOp = 'REMOVE';
    record('response', 'Selection mode: Remove');
    CI.render();
    return true
  }
  if (kind === 'select-undo') {
    if (!s.selectionSnapshots.length) {
      CI.setError('Nothing to undo in selection.');
      return false
    }
    const q = s.selectionSnapshots.pop();
    const ids = Array.isArray(q) ? q : q.ids;
    S.selected = new Set((ids || []).filter(i => i >= 0 && i < S.objects.length));
    if (s.command === 'STRETCH') s.stretchMap = cloneObj(q?.stretchMap || {});
    record('response', 'Selection Undo');
    R.requestCadDrawFrame?.('selection-local-undo');
    CI.render();
    return true
  }
  if (kind === 'select-all') {
    const ids = [];
    activeEditObjects().forEach((o, i) => {
      if (o && R.isObjectVisible(o)) ids.push(i)
    });
    applySelectionIndices(ids, false);
    record('response', `All: ${ids.length}`);
    return true
  }
  if (kind === 'select-last') {
    const i = Number.isInteger(S.lastCreatedIndex) ? S.lastCreatedIndex : S.objects.length - 1;
    if (i < 0 || !S.objects[i]) {
      CI.setError('No last object.');
      return false
    }
    applySelectionIndices([i], false);
    record('response', 'Last');
    return true
  }
  if (kind === 'select-previous') {
    const ids = (S.lastSelectionSnapshot || []).filter(i => i >= 0 && i < S.objects.length);
    if (!ids.length) {
      CI.setError('No previous selection set.');
      return false
    }
    applySelectionIndices(ids, false);
    record('response', `Previous: ${ids.length}`);
    return true
  }
  if (kind === 'select-window' || kind === 'select-crossing') {
    s.selectionWindowKind = kind === 'select-window' ? 'Window' : 'Crossing';
    s.selectionBoxFirst = null;
    setStage('SELECT_WINDOW_FIRST');
    return true
  }
  return false
}

function selectionRectApply(a, b, kind) {
  const r = {
      minx: Math.min(a.x, b.x),
      miny: Math.min(a.y, b.y),
      maxx: Math.max(a.x, b.x),
      maxy: Math.max(a.y, b.y)
    },
    arr = activeEditObjects(),
    ids = [],
    sc = window.__iCAD_SELECTION_CORE__;
  if (!sc?.inside || !sc?.crosses) {
    CI.setError('Selection Core unavailable.');
    return false
  }
  arr.forEach((o, i) => {
    if (!o || !R.isObjectVisible(o)) return;
    const ok = kind === 'Window' ? sc.inside(o, r) : sc.crosses(o, r);
    if (ok) ids.push(i)
  });
  applySelectionIndices(ids, false, {
    rect: r,
    kind
  });
  record('response', `${kind}: ${ids.length}`);
  CI.session.selectionWindowKind = null;
  CI.session.selectionBoxFirst = null;
  selbox.style.display = 'none';
  setStage('SELECT');
  return true
}
export function selectionPoint(p) {
  const s = CI.session;
  if (s.stage === 'SELECT_WINDOW_FIRST') {
    s.selectionBoxFirst = clonePoint(p);
    setStage('SELECT_WINDOW_SECOND');
    return true
  }
  if (s.stage === 'SELECT_WINDOW_SECOND' && s.selectionBoxFirst) return selectionRectApply(s.selectionBoxFirst, p, s.selectionWindowKind || 'Window');
  return selectAt(p)
}
export function endSelection() {
  const B = blockCoreApi();
  if (B?.isCommand?.(CI.session?.command)) {
    const r = B.endSelection?.(CI.session);
    if (r) return blockCoreApply(r)
  }
  if (!S.selected.size) {
    CI.setError('Select at least one object.');
    return false
  }
  rememberSelection?.();
  CI.session.selectionOp = 'ADD';
  const editArr = activeEditObjects();
  CI.session.editIds = [...S.selected].filter(i => {
    const o = editArr[i];
    return !!o && !R.isObjectLocked(o) && (!['MIRROR', 'MOVE'].includes(CI.session.command) || !eraseObjectProtected(o))
  });
  if (!CI.session.editIds.length) {
    CI.setError('No editable selected objects.');
    return false
  }
  clearSelectionVisual();
  if (['ARRAY', 'ARRAYRECT', 'ARRAYPOLAR', 'ARRAYPATH'].includes(CI.session.command)) return arrayEndSourceSelection();
  if (CI.session.command === 'HATCH') return v04HatchFromSelection();
  if (CI.session.command === 'JOIN') return v05JoinEndSelection();
  if (CI.session.command === 'EXPLODE') return v05ExplodeSelected();
  if (CI.session.command === 'MIRROR') setStage('MIRROR_FIRST');
  else setStage('BASE');
  return true
}

function v05PaperCommandContext() {
  return S.currentSpace === 'LAYOUT' && !S.viewportEdit
}
CI.v05PaperCommandContext = v05PaperCommandContext;
export function v05PaperLineObject(a, b) {
  return {
    type: 'line',
    a: clonePoint(a),
    b: clonePoint(b),
    color: S.state.color,
    lw: S.state.lw,
    linetype: S.state.linetype,
    layer: S.layers.current
  }
}

function lineActiveArray() {
  return CI.v05PaperCommandContext() && typeof currentLayoutObjects === 'function' ? currentLayoutObjects() : S.objects
}

function lineCommitSegment(a, b, label = 'LINE') {
  const s = CI.session;
  if (!s || s.command !== 'LINE' || !a || !b || dist(a, b) <= geometryTolerance) return null;
  const paper = CI.v05PaperCommandContext(),
    arr = lineActiveArray();
  historyPrepare(label);
  let index = -1;
  if (paper) {
    if (typeof R.layoutPushObject !== 'function') {
      S.historyPending = null;
      return null
    }
    index = R.layoutPushObject(v05PaperLineObject(a, b))
  } else {
    arr.push(R.applyDefaults(v05PaperLineObject(a, b)));
    if (typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(arr);
    index = arr.length - 1
  }
  const o = arr[index];
  if (!o?.entityId && typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(arr);
  R.historyCommit();
  S.lastCreatedIndex = index;
  const id = String(arr[index]?.entityId || '');
  if (!id) return null;
  (s.lineCommittedIds || (s.lineCommittedIds = [])).push(id);
  s.points.push(clonePoint(b));
  S.v31LastPoint = clonePoint(b);
  CI.syncLegacyTransient();
  S.temp = null;
  S.ghost = null;
  R.requestCadDrawFrame?.('line-segment-commit');
  clearError();
  CI.render();
  return {
    id,
    index,
    object: arr[index]
  }
}
export function addLinePoint(p) {
  const s = CI.session;
  if (s.stage === 'FIRST') {
    s.points = [clonePoint(p)];
    s.lineStart = clonePoint(p);
    S.v31LastPoint = clonePoint(p);
    setStage('NEXT');
    return true
  }
  const a = s.points[s.points.length - 1];
  if (dist(a, p) <= geometryTolerance) {
    CI.setError('Point must differ from previous point.');
    return false
  }
  return !!lineCommitSegment(a, p, 'LINE')
}
export function undoLine() {
  const s = CI.session,
    ids = s?.lineCommittedIds || [];
  if (!s || !ids.length || S.undoStack.length <= (s.lineHistoryFloor ?? S.undoStack.length)) {
    CI.setError('Nothing to undo in this LINE command.');
    return false
  }
  const id = ids[ids.length - 1],
    arr = lineActiveArray();
  if (!arr.some(o => String(o?.entityId || '') === id) || String(S.undoStack[S.undoStack.length - 1]?.label || '').toUpperCase().indexOf('LINE') < 0) {
    CI.setError('LINE Undo boundary is not the current segment.');
    return false
  }
  R.cadUndo();
  ids.pop();
  if (s.points.length > 1) s.points.pop();
  S.v31LastPoint = clonePoint(s.points[s.points.length - 1]);
  S.lastCreatedIndex = Math.max(-1, lineActiveArray().length - 1);
  CI.syncLegacyTransient();
  S.temp = null;
  S.ghost = null;
  R.requestCadDrawFrame?.('line-local-undo');
  record('response', 'Undo');
  clearError();
  CI.render();
  return true
}

function lineContinueSource() {
  const arr = lineActiveArray(),
    i = Number.isInteger(S.lastCreatedIndex) ? S.lastCreatedIndex : -1,
    o = i >= 0 ? arr[i] : null;
  if (!o) return null;
  if (o.type === 'line' && o.a && o.b) return {
    index: i,
    object: o,
    point: clonePoint(o.b),
    kind: 'LINE'
  };
  if (o.type === 'pline' && !o.closed) {
    const q = V05?.pointAt?.(o, 1) || (Array.isArray(o.pts) && o.pts.length ? o.pts[o.pts.length - 1] : null);
    if (q) return {
      index: i,
      object: o,
      point: clonePoint(q),
      kind: 'PLINE'
    }
  }
  if (o.type === 'arc') {
    const p = o.b ? clonePoint(o.b) : null,
      ad = arcData(o),
      sw = ad ? arcSweepData(ad) : null,
      r = p && ad ? {
        x: p.x - ad.c.x,
        y: p.y - ad.c.y
      } : null,
      L = r ? Math.hypot(r.x, r.y) : 0,
      t = sw && L > geometryTolerance ? (sw.ccw ? {
        x: -r.y / L,
        y: r.x / L
      } : {
        x: r.y / L,
        y: -r.x / L
      }) : null;
    return {
      index: i,
      object: o,
      point: p,
      kind: 'ARC_PARTIAL',
      tangent: t
    }
  }
  return null
}
export function continueLineFromPrevious() {
  const s = CI.session,
    q = lineContinueSource();
  if (!s || s.command !== 'LINE' || s.stage !== 'FIRST') return false;
  if (!q) {
    CI.setError('No recent LINE or open PLINE is available to continue.');
    return false
  }
  if (q.kind === 'ARC_PARTIAL') {
    s.lineContinueDelta = 'ARC_TANGENT_CONTINUE_PARTIAL';
    CI.setError('LINE Continue from ARC requires tangent continuation; current scope is PARTIAL.');
    return false
  }
  s.points = [clonePoint(q.point)];
  s.lineStart = clonePoint(q.point);
  s.lineContinueKind = q.kind;
  s.lineContinueSourceId = String(q.object?.entityId || '');
  S.v31LastPoint = clonePoint(q.point);
  setStage('NEXT');
  record('response', `Continue from previous ${q.kind}`);
  return true
}
export function continueArcFromPrevious() {
  const s = CI.session,
    q = lineContinueSource();
  if (!s || s.command !== 'ARC' || s.stage !== 'ARC_START') return false;
  if (!q?.point) {
    CI.setError('No recent LINE, ARC, or open PLINE endpoint is available for tangent continuation.');
    return false
  }
  const t = V05?.tangentAt?.(q.object, 1) || q.tangent,
    u = t && V05?.unit?.(t);
  if (!u) {
    CI.setError('Previous object has no usable endpoint tangent.');
    return false
  }
  s.arcStart = clonePoint(q.point);
  s.arcContinueTangent = clonePoint(u);
  s.arcContinueSourceId = String(q.object?.entityId || '');
  S.v31LastPoint = clonePoint(q.point);
  setStage('ARC_CONTINUE_END');
  record('response', `ARC tangent continuation from previous ${q.kind}`);
  return true
}
export function continuePlineFromPrevious() {
  const s = CI.session,
    q = lineContinueSource();
  if (!s || s.command !== 'PLINE' || s.stage !== 'FIRST') return false;
  if (!q?.point) {
    CI.setError('No recent LINE, ARC, or open PLINE endpoint is available to continue.');
    return false
  }
  s.plineStart = clonePoint(q.point);
  s.points = [clonePoint(q.point)];
  const t = V05?.tangentAt?.(q.object, 1) || q.tangent;
  if (t && Number.isFinite(t.x) && Number.isFinite(t.y)) {
    const u = V05?.unit?.(t);
    if (u) s.plineEntryTangent = clonePoint(u)
  }
  S.v31LastPoint = clonePoint(q.point);
  setStage('NEXT');
  record('response', `PLINE Continue from previous ${q.kind}`);
  return true
}
export function commitLine(close = false) {
  const s = CI.session;
  if (!s) return false;
  if (!close) return CI.finish('complete');
  if (s.points.length < 3) {
    CI.setError('Close requires at least two committed segments.');
    return false
  }
  const a = s.points[s.points.length - 1],
    b = s.points[0];
  if (dist(a, b) > geometryTolerance && !lineCommitSegment(a, b, 'LINE Close')) {
    CI.setError('Unable to create closing LINE segment.');
    return false
  }
  return CI.finish('closed')
}
export function addPlinePoint(p) {
  const s = CI.session;
  if (s.stage === 'FIRST') {
    s.plineStart = clonePoint(p);
    s.points = [clonePoint(p)];
    S.v31LastPoint = clonePoint(p);
    setStage('NEXT');
    return true
  }
  const a = plineCurrentPoint(s);
  if (!a || dist(a, p) <= geometryTolerance) {
    CI.setError('Point must differ from previous point.');
    return false
  }
  const seg = s.stage === 'ARC_NEXT' ? tangentArcSegment(a, p, s) : lineSegment(a, p, s);
  if (!seg) {
    CI.setError('Arc endpoint does not define a valid tangent arc.');
    return false
  }
  s.plineSegments.push(seg);
  s.lastSegmentLength = seg.kind === 'ARC' ? (arcSweep(seg)?.ad.r || dist(a, p)) : dist(a, p);
  consumePlinePendingWidth(s);
  S.v31LastPoint = clonePoint(p);
  CI.syncLegacyTransient();
  R.requestCadDrawFrame?.('pline-preview');
  clearError();
  CI.render();
  return true
}
export function undoPline() {
  const s = CI.session;
  if (!s || !s.plineSegments.length) {
    CI.setError('Nothing to undo in PLINE.');
    return false
  }
  s.plineSegments.pop();
  s.plinePendingWidths = null;
  const last = s.plineSegments[s.plineSegments.length - 1];
  s.lastSegmentLength = last ? (last.kind === 'ARC' ? (arcSweep(last)?.ad.r || dist(last.a, last.b)) : dist(last.a, last.b)) : null;
  S.v31LastPoint = clonePoint(plineCurrentPoint(s));
  CI.syncLegacyTransient();
  R.requestCadDrawFrame?.('pline-local-undo');
  record('response', 'Undo');
  clearError();
  CI.render();
  return true
}

function closePlineSegments() {
  const s = CI.session;
  if (s.plineSegments.length < 2) {
    CI.setError('Close requires at least two segments.');
    return null
  }
  const a = plineCurrentPoint(s),
    b = s.plineStart;
  if (dist(a, b) <= geometryTolerance) return s.plineSegments.map(cloneObj);
  const closeSeg = s.plineMode === 'ARC' ? tangentArcSegment(a, b, s) : lineSegment(a, b, s);
  if (!closeSeg) {
    CI.setError('Close cannot form a valid tangent arc; switch to Line or choose another endpoint.');
    return null
  }
  return [...s.plineSegments.map(cloneObj), closeSeg]
}
export function commitPline(close = false) {
  const s = CI.session;
  if (!s.plineSegments.length) {
    CI.setError('PLINE requires at least one segment.');
    return false
  }
  const segs = close ? closePlineSegments() : s.plineSegments.map(cloneObj);
  if (!segs) return false;
  beginTransaction('PLINE');
  S.objects.push(plineBuildObject(segs, s.plineStart, close));
  if (typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(S.objects);
  S.lastCreatedIndex = S.objects.length - 1;
  commitTransaction();
  return CI.finish(close ? 'closed' : 'complete')
}
export function startPlineWidth(kind) {
  const s = CI.session;
  s.pendingWidthKind = kind === 'HALF' ? 'HALF' : 'FULL';
  s.pendingWidthReturn = s.plineMode === 'ARC' ? 'ARC_NEXT' : 'NEXT';
  s.pendingWidthStartInput = null;
  setStage('PLINE_WIDTH_START');
  return true
}
export function acceptPlineWidthValue(v) {
  const s = CI.session;
  if (v < 0) {
    CI.setError('Width must be zero or greater.');
    return false
  }
  if (s.stage === 'PLINE_WIDTH_START') {
    s.pendingWidthStartInput = v;
    setStage('PLINE_WIDTH_END');
    return true
  }
  if (s.stage === 'PLINE_WIDTH_END') {
    const mul = s.pendingWidthKind === 'HALF' ? 2 : 1;
    s.plinePendingWidths = {
      start: s.pendingWidthStartInput * mul,
      end: v * mul
    };
    s.plineWidth = v * mul;
    const back = s.pendingWidthReturn || 'NEXT';
    s.pendingWidthKind = null;
    s.pendingWidthStartInput = null;
    s.pendingWidthReturn = null;
    setStage(back);
    return true
  }
  return false
}
export function plineLength(v) {
  const s = CI.session;
  if (!(v > geometryTolerance)) {
    CI.setError('Length must be greater than 0.');
    return false
  }
  const a = plineCurrentPoint(s),
    prev = s.plineSegments[s.plineSegments.length - 1];
  if (!a || !prev) {
    CI.setError('Length requires a previous PLINE segment.');
    return false
  }
  const t = segmentTangent(prev),
    b = {
      x: a.x + t.x * v,
      y: a.y + t.y * v
    };
  const seg = lineSegment(a, b, s);
  s.plineSegments.push(seg);
  s.lastSegmentLength = v;
  consumePlinePendingWidth(s);
  S.v31LastPoint = clonePoint(b);
  setStage('NEXT');
  return true
}
export function polygonFromEdge(a, b, n) {
  const len = dist(a, b);
  if (!(len > geometryTolerance) || !Number.isInteger(n) || n < 3) return null;
  const ux = (b.x - a.x) / len,
    uy = (b.y - a.y) / len,
    apothem = len / (2 * Math.tan(Math.PI / n)),
    mid = {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2
    },
    c = {
      x: mid.x - uy * apothem,
      y: mid.y + ux * apothem
    },
    r = dist(c, a),
    a0 = Math.atan2(a.y - c.y, a.x - c.x),
    step = Math.PI * 2 / n,
    pts = [];
  for (let i = 0; i < n; i++) {
    const x = a0 + step * i;
    pts.push({
      x: c.x + r * Math.cos(x),
      y: c.y + r * Math.sin(x)
    })
  }
  return {
    type: 'polygon',
    pts,
    closed: true,
    sideCount: n,
    polygonMode: 'EDGE',
    edge: {
      a: clonePoint(a),
      b: clonePoint(b)
    },
    center: c,
    radius: r,
    orientation: a0,
    color: S.state.color,
    lw: S.state.lw,
    linetype: S.state.linetype,
    layer: S.layers.current
  }
}
export function polygonPoint(p) {
  const s = CI.session;
  if (s.stage === 'CENTER') {
    s.center = clonePoint(p);
    S.polygonCommandState.center = clonePoint(p);
    S.basePoint = clonePoint(p);
    S.v31LastPoint = clonePoint(p);
    setStage('MODE');
    return true
  }
  if (s.stage === 'EDGE_FIRST') {
    s.edgeFirst = clonePoint(p);
    S.v31LastPoint = clonePoint(p);
    setStage('EDGE_SECOND');
    return true
  }
  if (s.stage === 'EDGE_SECOND') {
    if (dist(s.edgeFirst, p) <= geometryTolerance) {
      CI.setError('Edge endpoints must differ.');
      return false
    }
    const o = polygonFromEdge(s.edgeFirst, p, s.sideCount);
    if (!o) {
      CI.setError('Invalid polygon edge geometry.');
      return false
    }
    beginTransaction('POLYGON');
    S.objects.push(R.applyDefaults(o));
    if (typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(S.objects);
    S.lastCreatedIndex = S.objects.length - 1;
    commitTransaction();
    S.v31LastPoint = clonePoint(p);
    return CI.finish('complete · Edge')
  }
  if (s.stage === 'RADIUS') {
    const radius = dist(s.center, p);
    if (!(radius > geometryTolerance)) {
      CI.setError('Radius must be greater than 0.');
      return false
    }
    const orientation = Math.atan2(p.y - s.center.y, p.x - s.center.x),
      pts = regularPolygonVertices(s.center, s.sideCount, radius, s.polygonMode, orientation);
    if (!pts.length) {
      CI.setError('Invalid polygon geometry.');
      return false
    }
    beginTransaction('POLYGON');
    S.objects.push(R.applyDefaults({
      type: 'polygon',
      pts,
      closed: true,
      sideCount: s.sideCount,
      polygonMode: s.polygonMode,
      radius,
      orientation,
      color: S.state.color,
      lw: S.state.lw,
      linetype: S.state.linetype,
      layer: S.layers.current
    }));
    if (typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(S.objects);
    S.lastCreatedIndex = S.objects.length - 1;
    commitTransaction();
    S.v31LastPoint = clonePoint(p);
    return CI.finish('complete')
  }
  return false
}
export function polygonRadiusNumber(r) {
  const s = CI.session;
  if (!(r > 0)) {
    CI.setError('Radius must be greater than 0.');
    return false
  }
  const n = Number(s.sideCount),
    ucs = typeof G.navUcsAngle === 'function' ? G.navUcsAngle() : 0,
    orientation = ucs - Math.PI / 2 + Math.PI / n;
  return polygonPoint({
    x: s.center.x + Math.cos(orientation) * r,
    y: s.center.y + Math.sin(orientation) * r
  })
}
export function setPolygonMode(kind) {
  CI.session.polygonMode = kind === 'CIRCUMSCRIBED' ? 'CIRCUMSCRIBED' : 'INSCRIBED';
  S.polygonCommandState.mode = CI.session.polygonMode;
  setStage('RADIUS');
  return true
}
export function transformSelected(kind, pOrNumber) {
  const s = CI.session;
  if (!S.selected.size) {
    CI.setError('No selected objects.');
    return false
  }
  const arr = activeEditObjects(),
    ids = [...S.selected].filter(i => arr[i] && !R.isObjectLocked(arr[i]) && (!['MOVE', 'ROTATE', 'SCALE'].includes(kind) || !eraseObjectProtected(arr[i])));
  if (!ids.length) {
    CI.setError('No editable selected objects.');
    return false
  }
  if (kind === 'MOVE') {
    const p = pOrNumber,
      dx = p.x - s.base.x,
      dy = p.y - s.base.y;
    if (Math.hypot(dx, dy) <= geometryTolerance) {
      S.v31LastPoint = clonePoint(p);
      return CI.finish('complete · zero displacement')
    }
    beginTransaction('MOVE');
    ids.forEach(i => R.moveObj(arr[i], dx, dy));
    commitTransaction();
    S.v31LastPoint = clonePoint(p);
    return CI.finish('complete')
  }
  if (kind === 'ROTATE') {
    const a = pOrNumber;
    if (!Number.isFinite(a)) {
      CI.setError('Rotation angle must be finite.');
      return false
    }
    if (Math.abs(a) <= geometryTolerance) {
      S.ghost = null;
      return CI.finish('complete · zero angle')
    }
    beginTransaction(s.transformCopy ? 'ROTATE Copy' : 'ROTATE');
    if (s.transformCopy) {
      const start = arr.length;
      ids.forEach(i => arr.push(R.rotateObj(cloneObj(arr[i]), s.base, a)));
      if (typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(arr);
      S.selected.clear();
      for (let i = start; i < arr.length; i++) S.selected.add(i);
      S.lastCreatedIndex = arr.length - 1
    } else ids.forEach(i => {
      arr[i] = R.rotateObj(arr[i], s.base, a)
    });
    commitTransaction();
    return CI.finish(`complete${s.transformCopy?' · Copy':''}`)
  }
  if (kind === 'SCALE') {
    const f = pOrNumber;
    if (!Number.isFinite(f) || !(f > 0)) {
      CI.setError('Scale factor must be finite and greater than 0.');
      return false
    }
    if (Math.abs(f - 1) <= geometryTolerance) {
      S.ghost = null;
      return CI.finish('complete · factor 1 · no-op')
    }
    beginTransaction(s.transformCopy ? 'SCALE Copy' : 'SCALE');
    if (s.transformCopy) {
      const start = arr.length;
      ids.forEach(i => arr.push(R.scaleObj(cloneObj(arr[i]), s.base, f)));
      if (typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(arr);
      S.selected.clear();
      for (let i = start; i < arr.length; i++) S.selected.add(i);
      S.lastCreatedIndex = arr.length - 1
    } else ids.forEach(i => {
      arr[i] = R.scaleObj(arr[i], s.base, f)
    });
    commitTransaction();
    return CI.finish(`complete · factor ${fmtNum(f)}${s.transformCopy?' · Copy':''}`)
  }
  return false
}
export function copyAt(p) {
  const s = CI.session,
    dx = p.x - s.base.x,
    dy = p.y - s.base.y,
    arr = activeEditObjects();
  if (Math.hypot(dx, dy) <= geometryTolerance) {
    CI.setError('COPY displacement must be non-zero.');
    return false
  }
  const copyAllowed = o => {
    if (!o || R.isObjectLocked(o)) return false;
    const lr = layerRecord?.(o.layer || '0');
    return !(lr?.locked || lr?.frozen)
  };
  if (!s.copySource?.length) {
    s.copySource = [...S.selected].filter(i => copyAllowed(arr[i])).map(i => cloneObj(arr[i]));
    if (!s.copySource.length) {
      CI.setError('No editable selected objects.');
      return false
    }
  }
  historyPrepare('COPY');
  const start = arr.length;
  for (const src of s.copySource) {
    if (!copyAllowed(src)) continue;
    const o = cloneObj(src);
    R.moveObj(o, dx, dy);
    arr.push(o)
  }
  if (arr.length === start) {
    historyRollback();
    CI.setError('No editable selected objects.');
    return false
  }
  R.historyCommit();
  G.v300EnsureStableIds(arr);
  s.copyCount++;
  S.selected.clear();
  for (let i = start; i < arr.length; i++) S.selected.add(i);
  S.lastCreatedIndex = arr.length - 1;
  S.v31LastPoint = clonePoint(p);
  S.ghost = null;
  R.requestCadDrawFrame?.('copy-commit');
  record('response', `COPY displacement ${fmtPoint({x:dx,y:dy})}`);
  clearError();
  CI.render();
  return true
}
export function modifyPoint(p) {
  const s = CI.session;
  if (s.stage === 'BASE') {
    s.base = clonePoint(p);
    S.opBase = clonePoint(p);
    S.v31LastPoint = clonePoint(p);
    if (s.command === 'COPY') {
      const arr = activeEditObjects();
      s.copySource = [...S.selected].filter(i => {
        const o = arr[i],
          lr = o ? layerRecord?.(o.layer || '0') : null;
        return !!o && !R.isObjectLocked(o) && !lr?.locked && !lr?.frozen
      }).map(i => cloneObj(arr[i]))
    }
    setStage(s.command === 'ROTATE' ? 'ANGLE' : s.command === 'SCALE' ? 'FACTOR' : 'SECOND');
    return true
  }
  if (s.stage === 'SECOND') {
    if (s.command === 'MOVE') return transformSelected('MOVE', p);
    if (s.command === 'COPY') return copyAt(p);
    if (s.command === 'STRETCH') return v03CommitStretch(p)
  }
  if (s.stage === 'ANGLE') {
    const a = Math.atan2(p.y - s.base.y, p.x - s.base.x);
    S.v31LastPoint = clonePoint(p);
    return transformSelected('ROTATE', a)
  }
  if (s.stage === 'ROT_REF_FIRST') {
    s.referenceP1 = clonePoint(p);
    setStage('ROT_REF_SECOND');
    return true
  }
  if (s.stage === 'ROT_REF_SECOND') {
    if (dist(s.referenceP1, p) <= geometryTolerance) {
      CI.setError('Reference points must differ.');
      return false
    }
    s.referenceAngle = Math.atan2(p.y - s.referenceP1.y, p.x - s.referenceP1.x);
    setStage('ROT_REF_NEW');
    return true
  }
  if (s.stage === 'ROT_REF_NEW') {
    const newAngle = Math.atan2(p.y - s.base.y, p.x - s.base.x);
    return transformSelected('ROTATE', newAngle - (s.referenceAngle || 0))
  }
  if (s.stage === 'FACTOR') {
    const f = dist(s.base, p);
    S.v31LastPoint = clonePoint(p);
    return transformSelected('SCALE', f)
  }
  if (s.stage === 'SCALE_REF_FIRST') {
    s.referenceP1 = clonePoint(p);
    setStage('SCALE_REF_SECOND');
    return true
  }
  if (s.stage === 'SCALE_REF_SECOND') {
    const d = dist(s.referenceP1, p);
    if (!(d > geometryTolerance)) {
      CI.setError('Reference length must be greater than 0.');
      return false
    }
    s.referenceLength = d;
    setStage('SCALE_REF_NEW');
    return true
  }
  if (s.stage === 'SCALE_REF_NEW') {
    const nl = dist(s.base, p);
    if (!(nl > geometryTolerance)) {
      CI.setError('New length must be greater than 0.');
      return false
    }
    return transformSelected('SCALE', nl / s.referenceLength)
  }
  if (s.stage === 'MIRROR_FIRST') {
    s.mirrorP1 = clonePoint(p);
    S.mirrorP1 = clonePoint(p);
    S.v31LastPoint = clonePoint(p);
    setStage('MIRROR_SECOND');
    return true
  }
  if (s.stage === 'MIRROR_SECOND') {
    if (dist(s.mirrorP1, p) <= V03_EPS) {
      CI.setError('Mirror line points must differ.');
      return false
    }
    s.mirrorP2 = clonePoint(p);
    S.v31LastPoint = clonePoint(p);
    const r = v03MirrorResult(p);
    if (!r.ok) {
      CI.setError(r.error);
      return false
    }
    S.ghost = r.items.map(z => z.object);
    setStage('MIRROR_ERASE');
    return true
  }
  return false
}
export function arrayPreviewRefresh() {
  const s = CI.session;
  if (!s || !['ARRAY', 'ARRAYRECT', 'ARRAYPOLAR', 'ARRAYPATH'].includes(s.command)) return;
  const src = s.arraySourceIds.map(i => S.objects[i]).filter(Boolean),
    params = arraySessionParams(s);
  if (!src.length) {
    S.ghost = null;
    return
  }
  const o = icadArrayCreate(s.arrayType, src, s.arrayBase || {
    x: 0,
    y: 0
  }, params, true);
  o.entityId = 'PREVIEW';
  S.ghost = icadArrayMembers(o, {
    limit: ICAD_ARRAY_LIMITS.PREVIEW_ITEMS
  });
  R.requestCadDrawFrame?.('array-preview')
}

function arraySessionParams(s) {
  if (s.arrayType === 'RECT') return {
    rows: s.arrayRows,
    columns: s.arrayCols,
    rowSpacing: s.arrayRowSpacing,
    columnSpacing: s.arrayColSpacing
  };
  if (s.arrayType === 'POLAR') return {
    center: clonePoint(s.arrayCenter),
    itemCount: s.arrayItems,
    fillAngle: s.arrayFillAngle,
    angleBetween: s.arrayAngleBetween,
    angleMode: s.arrayAngleMode,
    rotateItems: s.arrayRotateItems,
    rows: s.arrayRows,
    rowSpacing: s.arrayRowSpacing
  };
  if (s.arrayType === 'PATH') return {
    pathEntityId: s.arrayPathId,
    pathSnapshot: cloneObj(s.arrayPathSnapshot),
    method: s.arrayMethod,
    itemCount: s.arrayItems,
    spacing: s.arrayPathSpacing,
    fillEntirePath: s.arrayFillEntirePath !== false,
    alignItems: s.arrayAlignItems,
    rows: s.arrayRows,
    rowSpacing: s.arrayRowSpacing,
    tangentDirectionAngle: s.arrayTangentDirectionAngle
  };
  return {}
}

function arrayEndSourceSelection() {
  const s = CI.session;
  s.arraySourceIds = [...s.editIds];
  if (!s.arraySourceIds.length) {
    CI.setError('Select at least one editable source object.');
    return false
  }
  s.arrayBase = s.arrayBase || (() => {
    const bs = s.arraySourceIds.map(i => R.bbox(S.objects[i])).filter(Boolean);
    return bs.length ? {
      x: Math.min(...bs.map(b => b.minx)),
      y: Math.min(...bs.map(b => b.miny))
    } : {
      x: 0,
      y: 0
    }
  })();
  S.selected = new Set(s.arraySourceIds);
  if (s.command === 'ARRAY') setStage('ARRAY_TYPE');
  else {
    if (s.command === 'ARRAYRECT') s.arrayType = 'RECT';
    if (s.command === 'ARRAYPOLAR') s.arrayType = 'POLAR';
    if (s.command === 'ARRAYPATH') s.arrayType = 'PATH';
    setStage(s.arrayType === 'POLAR' ? 'ARRAY_CENTER' : s.arrayType === 'PATH' ? 'ARRAY_PATH_SELECT' : 'ARRAY_CONFIG')
  }
  arrayPreviewRefresh();
  return true
}
export function arrayCommitSession() {
  const s = CI.session,
    r = icadArrayCommit(s.arraySourceIds, s.arrayType, s.arrayBase, arraySessionParams(s), s.arrayAssociative);
  if (!r.ok) {
    CI.setError(r.error);
    return false
  }
  S.ghost = null;
  return CI.finish(`complete · ${s.arrayType} · ${r.count} member geometries · ${r.associative?'Associative':'Independent'}`)
}
export function arrayPoint(p) {
  const s = CI.session;
  if (s.command === 'ARRAYEDIT') {
    if (s.stage === 'ARRAYEDIT_SELECT') {
      const i = hit(p),
        o = S.objects[i];
      if (i < 0 || o?.type !== 'array' || !o.associative) {
        CI.setError('Select an associative array object.');
        return false
      }
      s.arrayEditIndex = i;
      S.selected = new Set([i]);
      setStage('ARRAYEDIT_CONFIG');
      return true
    }
    if (s.stage === 'ARRAYEDIT_BASE') return arrayEditPatch({
      basePoint: clonePoint(p)
    });
    if (s.stage === 'ARRAYEDIT_CENTER') return arrayEditPatch({
      params: {
        center: clonePoint(p)
      }
    });
    return false
  }
  if (s.stage === 'ARRAY_BASE') {
    s.arrayBase = clonePoint(p);
    setStage(s.returnStage || 'ARRAY_CONFIG');
    arrayPreviewRefresh();
    return true
  }
  if (s.stage === 'ARRAY_UNIT_FIRST') {
    s.arrayUnitP1 = clonePoint(p);
    setStage('ARRAY_UNIT_SECOND');
    return true
  }
  if (s.stage === 'ARRAY_UNIT_SECOND') {
    if (!s.arrayUnitP1 || Math.hypot(p.x - s.arrayUnitP1.x, p.y - s.arrayUnitP1.y) <= geometryTolerance) {
      CI.setError('Unit cell corners must differ.');
      return false
    }
    s.arrayColSpacing = p.x - s.arrayUnitP1.x;
    s.arrayRowSpacing = p.y - s.arrayUnitP1.y;
    s.arrayUnitP1 = null;
    setStage('ARRAY_CONFIG');
    arrayPreviewRefresh();
    return true
  }
  if (s.stage === 'ARRAY_TANGENT_FIRST') {
    s.arrayTangentP1 = clonePoint(p);
    setStage('ARRAY_TANGENT_SECOND');
    return true
  }
  if (s.stage === 'ARRAY_TANGENT_SECOND') {
    if (!s.arrayTangentP1 || Math.hypot(p.x - s.arrayTangentP1.x, p.y - s.arrayTangentP1.y) <= geometryTolerance) {
      CI.setError('Tangent direction points must differ.');
      return false
    }
    s.arrayTangentDirectionAngle = Math.atan2(p.y - s.arrayTangentP1.y, p.x - s.arrayTangentP1.x);
    s.arrayTangentP1 = null;
    setStage('ARRAY_CONFIG');
    arrayPreviewRefresh();
    return true
  }
  if (s.stage === 'ARRAY_CENTER') {
    s.arrayCenter = clonePoint(p);
    setStage('ARRAY_CONFIG');
    arrayPreviewRefresh();
    return true
  }
  if (s.stage === 'ARRAY_PATH_SELECT') {
    const i = hit(p),
      o = S.objects[i];
    if (i < 0 || !icadArrayPathSupported(o)) {
      CI.setError(o?.type === 'spline' ? 'SPLINE path is deferred in current ARRAYPATH scope.' : 'Select LINE/PLINE/ARC/CIRCLE/ELLIPSE/ELLIPSEARC path.');
      return false
    }
    G.v300EnsureStableIds(S.objects);
    s.arrayPathId = o.entityId;
    s.arrayPathSnapshot = cloneObj(o);
    s.arrayBase = s.arrayBase || clonePoint(window.__iCAD_CURVE_GEOMETRY_V05__.pointAt(o, 0));
    setStage('ARRAY_CONFIG');
    arrayPreviewRefresh();
    return true
  }
  return false
}
export function arrayEditPatch(patch) {
  const s = CI.session,
    o = S.objects[s.arrayEditIndex],
    r = icadArrayEditCandidate(o, patch);
  if (!r.ok) {
    CI.setError(r.error);
    return false
  }
  s.arrayEditPendingPatch = cloneObj(patch);
  s.arrayEditPreviewObject = r.object;
  S.ghost = icadArrayMembers(r.object, {
    limit: ICAD_ARRAY_LIMITS.PREVIEW_ITEMS
  });
  setStage('ARRAYEDIT_CONFIRM');
  R.requestCadDrawFrame?.('arrayedit-preview');
  return true
}
export function arrayEditCommitPreview() {
  const s = CI.session;
  if (!s?.arrayEditPendingPatch) {
    S.ghost = null;
    setStage('ARRAYEDIT_CONFIG');
    return true
  }
  const r = icadArrayEdit(s.arrayEditIndex, s.arrayEditPendingPatch);
  if (!r.ok) {
    CI.setError(r.error);
    return false
  }
  s.arrayEditPendingPatch = null;
  s.arrayEditPreviewObject = null;
  S.ghost = null;
  setStage('ARRAYEDIT_CONFIG');
  return true
}
export function arrayEditCancelPreview() {
  if (!CI.session) return false;
  CI.session.arrayEditPendingPatch = null;
  CI.session.arrayEditPreviewObject = null;
  S.ghost = null;
  setStage('ARRAYEDIT_CONFIG');
  R.requestCadDrawFrame?.('arrayedit-preview-cancel');
  return true
}
export function annotationEngine() {
  return window.__iCAD_ANNOTATION_V01__
}

function annotationStyleHeight(s = CI.session) {
  const A = annotationEngine(),
    st = A?.styleRegistry?.()?.items?.[s.textStyle] || null;
  return st?.height > 0 ? st.height : Math.max(.1, Number(s.textHeight || S.state.textSize || st?.lastHeight || 22))
}

function annotationAfterInsert(s = CI.session) {
  const A = annotationEngine(),
    st = A?.styleRegistry?.()?.items?.[s.textStyle];
  if ((s.textJustification === 'ALIGN')) {
    setStage('TEXT_CONTENT');
    return true
  }
  if (st?.height > 0) {
    s.textHeight = st.height;
    setStage('TEXT_ROTATION')
  } else setStage('TEXT_HEIGHT');
  return true
}
export function annotationPoint(p) {
  const s = CI.session,
    A = annotationEngine();
  if (!A) {
    CI.setError('Annotation engine unavailable.');
    return false
  }
  if (s.command === 'TEXT') {
    if (s.stage === 'TEXT_INSERT') {
      s.textPoint = clonePoint(p);
      S.v31LastPoint = clonePoint(p);
      if (['ALIGN', 'FIT'].includes(s.textJustification)) {
        setStage('TEXT_ALIGN_SECOND');
        return true
      }
      return annotationAfterInsert(s)
    }
    if (s.stage === 'TEXT_ALIGN_SECOND') {
      if (dist(s.textPoint, p) <= geometryTolerance) {
        CI.setError('Alignment endpoints must differ.');
        return false
      }
      s.textAlignPoint = clonePoint(p);
      s.textRotation = Math.atan2(p.y - s.textPoint.y, p.x - s.textPoint.x);
      if (s.textJustification === 'ALIGN') {
        const probe = A.createText({
          p: s.textPoint,
          alignPoint: s.textAlignPoint,
          text: 'M',
          height: s.textHeight,
          textStyle: s.textStyle,
          justification: 'ALIGN'
        });
        s.textHeight = A.entityHeight(probe);
        setStage('TEXT_CONTENT')
      } else annotationAfterInsert(s);
      return true
    }
    if (s.stage === 'TEXT_ROTATION') {
      s.textRotation = Math.atan2(p.y - s.textPoint.y, p.x - s.textPoint.x);
      setStage('TEXT_CONTENT');
      return true
    }
  }
  if (s.command === 'MTEXT') {
    if (s.stage === 'MTEXT_FIRST') {
      s.mtextFirst = clonePoint(p);
      setStage('MTEXT_SECOND');
      return true
    }
    if (s.stage === 'MTEXT_SECOND') {
      const toU = typeof G.navWorldToUcs === 'function' ? G.navWorldToUcs : (q => clonePoint(q)),
        toW = typeof G.navUcsToWorld === 'function' ? G.navUcsToWorld : (q => clonePoint(q)),
        aU = toU(s.mtextFirst),
        bU = toU(p),
        minx = Math.min(aU.x, bU.x),
        maxx = Math.max(aU.x, bU.x),
        miny = Math.min(aU.y, bU.y),
        maxy = Math.max(aU.y, bU.y);
      if (Math.abs(maxx - minx) <= geometryTolerance || Math.abs(maxy - miny) <= geometryTolerance) {
        CI.setError('MTEXT box must have non-zero width and height.');
        return false
      }
      const lr = window.__iCAD_LAYER_SERVICE_V01__?.current?.() || layerRecord(S.layers.current);
      if (lr?.locked || lr?.frozen) {
        CI.setError(`MTEXT current layer ${S.layers.current} is ${lr.locked?'locked':'frozen'}.`);
        return false
      }
      const corners = [toW({
          x: minx,
          y: miny
        }), toW({
          x: maxx,
          y: miny
        }), toW({
          x: maxx,
          y: maxy
        }), toW({
          x: minx,
          y: maxy
        })],
        rect = {
          minx: Math.min(...corners.map(q => q.x)),
          miny: Math.min(...corners.map(q => q.y)),
          maxx: Math.max(...corners.map(q => q.x)),
          maxy: Math.max(...corners.map(q => q.y))
        },
        anchor = toW({
          x: minx,
          y: miny
        });
      s.annotationEditorOpen = true;
      G.icadOpenMTextEditor(rect, {
        text: '',
        font: A.styleFor({
          textStyle: s.textStyle
        }).font,
        size: annotationStyleHeight(s),
        align: 'left',
        lineSpacing: A.styleFor({
          textStyle: s.textStyle
        }).lineSpacing,
        color: S.state.color,
        byLayer: String(S.state.color).toUpperCase() === 'BYLAYER'
      }, fmt => {
        if (!CI.session || CI.session !== s) return;
        const content = String(fmt.text || '');
        if (!content) {
          s.annotationEditorOpen = false;
          cancel('Empty MTEXT cancelled');
          return
        }
        historyPrepare('MTEXT Create');
        S.objects.push(A.createMText({
          p: anchor,
          text: content,
          height: fmt.size,
          rotation: s.textRotation,
          textStyle: s.textStyle,
          attachment: 'TOP_LEFT',
          width: maxx - minx,
          boxHeight: maxy - miny,
          lineSpacing: fmt.lineSpacing,
          bold: fmt.bold,
          italic: fmt.italic,
          underline: fmt.underline,
          color: String(S.state.color).toUpperCase() === 'BYLAYER' ? 'BYLAYER' : fmt.color
        }));
        G.v300EnsureStableIds(S.objects);
        S.lastCreatedIndex = S.objects.length - 1;
        S.selected = new Set([S.lastCreatedIndex]);
        R.historyCommit();
        s.annotationEditorOpen = false;
        CI.finish('MTEXT created')
      }, () => {
        if (CI.session === s) {
          s.annotationEditorOpen = false;
          cancel('Command cancelled')
        }
      });
      return true
    }
  }
  if (s.command === 'LEADER') {
    if (s.stage === 'LEADER_FIRST') {
      s.leaderPoints = [clonePoint(p)];
      setStage('LEADER_NEXT');
      return true
    }
    if (s.stage === 'LEADER_NEXT') {
      const q = s.leaderPoints[s.leaderPoints.length - 1];
      if (dist(q, p) <= geometryTolerance) {
        CI.setError('Leader vertices must differ.');
        return false
      }
      s.leaderPoints.push(clonePoint(p));
      S.v31LastPoint = clonePoint(p);
      CI.render();
      return true
    }
  }
  return false
}
export function annotationCommitText(raw) {
  const s = CI.session,
    A = annotationEngine();
  if (!s || s.command !== 'TEXT' || s.stage !== 'TEXT_CONTENT' || !A) return false;
  const text = String(raw ?? '');
  if (!text.trim()) {
    if (s.createdIndices.length) return CI.finish(`complete · ${s.createdIndices.length} text object(s)`);
    return cancel('Empty TEXT cancelled')
  }
  historyPrepare('TEXT Create');
  const o = A.createText({
    p: s.textPoint,
    text,
    height: s.textHeight,
    textStyle: s.textStyle,
    rotation: s.textRotation,
    justification: s.textJustification,
    alignPoint: s.textAlignPoint
  });
  S.objects.push(o);
  G.v300EnsureStableIds(S.objects);
  const i = S.objects.length - 1;
  s.createdIndices.push(i);
  S.lastCreatedIndex = i;
  S.selected = new Set([i]);
  R.historyCommit();
  const a = s.textRotation || 0,
    dy = annotationStyleHeight(s) * 1.25;
  s.textPoint = {
    x: s.textPoint.x - Math.sin(a) * dy,
    y: s.textPoint.y + Math.cos(a) * dy
  };
  if (s.textAlignPoint) {
    s.textAlignPoint = {
      x: s.textAlignPoint.x - Math.sin(a) * dy,
      y: s.textAlignPoint.y + Math.cos(a) * dy
    }
  }
  record('response', 'TEXT: line committed');
  CI.render();
  return true
}
export function annotationCommitLeader(raw, allowEmpty = false) {
  const s = CI.session,
    A = annotationEngine();
  if (!s || s.command !== 'LEADER' || s.stage !== 'LEADER_TEXT' || !A) return false;
  const text = String(raw ?? '').trim();
  if (!text && !allowEmpty) return cancel('Empty Leader annotation cancelled');
  const arr = activeEditObjects();
  historyPrepare('LEADER Create');
  arr.push(A.createLeader({
    pts: s.leaderPoints,
    text,
    height: s.textHeight,
    textStyle: s.textStyle,
    leaderPathType: s.leaderPathType,
    arrowEnabled: s.leaderArrowEnabled
  }));
  G.v300EnsureStableIds(arr);
  S.lastCreatedIndex = arr.length - 1;
  S.selected = new Set([S.lastCreatedIndex]);
  R.historyCommit();
  return CI.finish(text ? 'Leader created' : 'Leader created without annotation')
}
export function annotationUndo() {
  const s = CI.session;
  if (!s) return false;
  if (s.command === 'TEXT' && s.createdIndices.length && S.undoStack.length > s.annotationHistoryFloor) {
    R.cadUndo();
    s.createdIndices.pop();
    record('response', 'TEXT: Undo');
    CI.render();
    return true
  }
  if (s.command === 'LEADER' && s.leaderPoints.length > 1) {
    s.leaderPoints.pop();
    record('response', 'LEADER: Undo point');
    CI.render();
    return true
  }
  CI.setError('Nothing to undo in annotation command.');
  return false
}
export function v05BlendEligible(o) {
  return !!V05?.blendEligible?.(o)
}

function v05BlendHit(p) {
  const i = hit(p),
    o = i >= 0 ? S.objects[i] : null;
  return i >= 0 && v05BlendEligible(o) ? {
    i,
    o,
    p: clonePoint(p),
    entityId: o?.entityId || null
  } : null
}
export function v05BlendSolve(first, second, continuity) {
  if (!first || !second) return {
    ok: false,
    error: 'Select two blend sources.'
  };
  if (first.i === second.i || first.entityId && second.entityId && first.entityId === second.entityId) return {
    ok: false,
    code: 'SAME_OBJECT',
    error: 'Select two different objects.'
  };
  return V05.blendCurve(first.o, first.p, second.o, second.p, continuity)
}

function v05BlendCommit(r) {
  const s = CI.session;
  if (!s || s.command !== 'BLEND' || !r?.ok || !r.object) return false;
  historyPrepare('BLEND');
  const o = v05Styled(r.object);
  S.objects.push(o);
  G.v300EnsureStableIds(S.objects);
  S.lastCreatedIndex = S.objects.length - 1;
  S.selected = new Set([S.lastCreatedIndex]);
  R.historyCommit();
  S.ghost = null;
  return CI.finish(`BLEND ${r.continuity==='SMOOTH'?'Smooth G2':'Tangent G1'} degree ${r.degree} complete`)
}
export function v05BlendPoint(p) {
  const s = CI.session;
  if (!s || s.command !== 'BLEND') return false;
  if (s.stage === 'BLEND_FIRST') {
    const h = v05BlendHit(p);
    if (!h) {
      CI.setError('Select LINE, ARC, ELLIPTICAL ARC, or open linear POLYLINE near an endpoint. Closed objects and SPLINE source are not supported in the current scope.');
      return false
    }
    G.v300EnsureStableIds(S.objects);
    h.entityId = h.o.entityId;
    h.o = cloneObj(h.o);
    s.blendFirst = h;
    S.selected = new Set([h.i]);
    S.ghost = null;
    setStage('BLEND_SECOND');
    return true
  }
  if (s.stage === 'BLEND_SECOND') {
    const h = v05BlendHit(p);
    if (!h) {
      CI.setError('Select a supported second open curve near an endpoint.');
      return false
    }
    h.entityId = h.o.entityId;
    h.o = cloneObj(h.o);
    const r = v05BlendSolve(s.blendFirst, h, s.blendContinuity);
    if (!r.ok) {
      CI.setError(r.error || 'No valid blend solution.');
      return false
    }
    return v05BlendCommit(r)
  }
  return false
}
