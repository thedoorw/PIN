// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADInputRouter,
  __iCADModeSnapshot,
  __iCADRegisterCommandModule,
  __iCADRegisterModeModule,
  angleOnArc,
  arcData,
  arcFromParams,
  arcSweepData,
  autosaveDraft,
  autosaveKey,
  boundaryIndexes,
  circleCircleIntersections,
  cloneObj,
  cmdInput,
  dist,
  geometryQaReport,
  geometryTolerance,
  historyPrepare,
  hit,
  hitModelGrip,
  icadStorage,
  importPosterRecipeObject,
  lineCircleIntersections,
  log,
  mirrorObj,
  mouse,
  objSegments,
  offsetPolyline,
  recoverAutosaveDraft,
  scr,
  selectAllVisible,
  selectLastObject,
  selectNone,
  selectPreviousSet,
  showHelpPanel,
  storageKeys,
  styledEntity,
  trimCircleAtPoint,
  trimLineAtPoint,
  trimPolylineAtPoint,
  v240CurveSamples,
  wrap
} from '../platform/core/core.js';
R.v313ExtendArcEntity = v313ExtendArcEntity;
R.v313FullCircleBoundaryHits = v313FullCircleBoundaryHits;

/* iCAD 3.1 | AutoCAD 2D Alignment Completion layer
   Scope: existing iCAD 2D tools, command lifecycle, Dynamic Input, multi-grip editing,
   quick Trim/Extend, expanded Offset, recovery and exchange regression. */
const V313_NAME = 'AutoCAD 2D Alignment 完成版';
const v313State = {
  dynamicInput: true,
  dynPiCoords: 0,
  dynPiFormat: 0,
  trimExtendMode: 1,
  edgeMode: 0,
  offsetErase: false,
  offsetLayer: 'SOURCE',
  offsetGapType: 0,
  copySource: null,
  copyBase: null,
  copyCount: 0,
  hotGrips: [],
  lastPointerError: null,
  completionRuns: 0
};

function v313SetBrand() {
  document.title = `iCAD 3.1 - ${V313_NAME}`;
  const t = document.querySelector('.doc-title');
  if (t) t.textContent = `iCAD 3.1　${V313_NAME}`;
  const b = document.querySelector('.badge');
  if (b) b.textContent = '3.1: Alignment 完成版';
  const p = cmdInput?.parentElement?.querySelector('span:last-child');
  if (p) p.textContent = '座標／動態輸入 F12　Esc 完整取消　Enter／Space 重複或完成';
}

/* ---------- Dynamic Input ---------- */
const v313DynInput = document.createElement('div');
v313DynInput.className = 'v313-dyninput';
v313DynInput.id = 'v313DynInput';
v313DynInput.innerHTML = '<span class="v313-lock">⌖</span><input id="v313DynValue" autocomplete="off" spellcheck="false" aria-label="Dynamic point or distance"><span class="v313-unit" id="v313DynSep"></span><input id="v313DynAngle" class="v313-angle" autocomplete="off" spellcheck="false" aria-label="Dynamic angle" style="display:none"><span class="v313-unit" id="v313DynAngleUnit" style="display:none">°</span>';
wrap.appendChild(v313DynInput);
const v313DynValue = v313DynInput.querySelector('#v313DynValue'),
  v313DynAngle = v313DynInput.querySelector('#v313DynAngle'),
  v313DynSep = v313DynInput.querySelector('#v313DynSep'),
  v313DynAngleUnit = v313DynInput.querySelector('#v313DynAngleUnit');

function v313PositionDyn() {
  v313DynInput.style.left = Math.max(8, Math.min(S.W - 245, mouse.x + 18)) + 'px';
  v313DynInput.style.top = Math.max(8, Math.min(S.H - 34, mouse.y + 18)) + 'px'
}

function v313HideDyn() {
  v313DynInput.style.display = 'none';
  v313DynValue.value = '';
  v313DynAngle.value = '';
  v313DynAngle.style.display = 'none';
  v313DynAngleUnit.style.display = 'none';
  v313DynSep.textContent = '';
  v313DynValue.blur();
  v313DynAngle.blur()
}

function v313ShowDyn(seed = '') {
  if (!v313State.dynamicInput || !G.v31ExpectsPoint()) return false;
  v313PositionDyn();
  v313DynInput.style.display = 'flex';
  v313DynValue.value = seed;
  v313DynValue.focus();
  v313DynValue.setSelectionRange(v313DynValue.value.length, v313DynValue.value.length);
  return true
}

function v313EnableDistanceAngle() {
  if (!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(v313DynValue.value.trim())) return false;
  const b = R.v31PointBase(),
    q = mouse.w || {
      x: b.x + 1,
      y: b.y
    };
  let a = Math.atan2(q.y - b.y, q.x - b.x) * 180 / Math.PI;
  if (!Number.isFinite(a)) a = 0;
  v313DynSep.textContent = '<';
  v313DynAngle.style.display = 'block';
  v313DynAngleUnit.style.display = 'inline';
  v313DynAngle.value = String(Math.round(a * 10000) / 10000);
  v313DynAngle.focus();
  v313DynAngle.select();
  return true
}

function v313CommitDyn() {
  let raw = v313DynValue.value.trim();
  if (v313DynAngle.style.display !== 'none') {
    const a = v313DynAngle.value.trim();
    if (!a) return false;
    raw = '@' + raw + '<' + a
  }
  const hasBase = !!(S.v31GripSession || S.mirrorP1 || S.opBase || S.basePoint || (S.polyPoints && S.polyPoints.length) || (S.arcPoints && S.arcPoints.length) || (S.dimPoints && S.dimPoints.length));
  if (hasBase && v313State.dynPiCoords === 0 && !/^[@#]/.test(raw) && /^[-+]?(?:\d+(?:\.\d*)?|\.\d+),[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) raw = '@' + raw;
  if (!raw) return false;
  v313HideDyn();
  return R.v31RunCommandInput(raw)
}
[v313DynValue, v313DynAngle].forEach(el => el.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    v313HideDyn();
    R.cancelActiveCommandToSelect('ESC: command cancelled');
    return
  }
  if (e.key === 'Tab') {
    e.preventDefault();
    e.stopPropagation();
    if (v313DynAngle.style.display === 'none') v313EnableDistanceAngle();
    else(el === v313DynValue ? v313DynAngle : v313DynValue).focus();
    return
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    e.stopPropagation();
    v313CommitDyn();
    return
  }
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.stopPropagation();
    return
  }
}, true));
wrap.addEventListener('mousemove', () => {
  if (v313DynInput.style.display === 'flex') v313PositionDyn()
});
__iCADInputRouter.register('legacy-key-9598', e => {
  if (e.key === 'F12') {
    e.preventDefault();
    v313State.dynamicInput = !v313State.dynamicInput;
    if (!v313State.dynamicInput) v313HideDyn();
    log('DYNMODE ' + (v313State.dynamicInput ? 'ON' : 'OFF'));
    return
  }
  if (e.ctrlKey || e.metaKey || e.altKey || e.target === cmdInput || e.target === v313DynValue || e.target === v313DynAngle || e.target?.closest?.('input, textarea, select, [contenteditable], [aria-modal="true"]')) return;
  if (v313State.dynamicInput && G.v31ExpectsPoint() && e.key.length === 1 && /[0-9@#.,<+\-]/.test(e.key)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    v313ShowDyn(e.key)
  }
}, 'capture', 1000);
/* Active commands consume Enter/Space before legacy handlers: finish current command,
   while SELECT keeps the established repeat-last-command behavior. */
__iCADInputRouter.register('legacy-key-9605', e => {
  if (!['Enter', ' '].includes(e.key) || S.mode === 'SELECT' || e.target === cmdInput || e.target === v313DynValue || e.target === v313DynAngle || e.target?.closest?.('input, textarea, select, [contenteditable], [aria-modal="true"], .u1-property-shell')) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  R.v31FinishCurrent(e.key === ' ' ? 'Space' : 'Enter')
}, 'capture', 1000);

/* ---------- Selection keyword parity ---------- */
function v313SelectKeyword(k) {
  const u = String(k || '').toUpperCase();
  if (['A', 'ADD'].includes(u)) {
    G.v312State.selectionMode = 'ADD';
    log('Selection mode: Add');
    return true
  }
  if (['R', 'REMOVE'].includes(u)) {
    G.v312State.selectionMode = 'REMOVE';
    log('Selection mode: Remove');
    return true
  }
  if (['ALL', 'SELECTALL'].includes(u)) {
    selectAllVisible();
    return true
  }
  if (['L', 'LAST'].includes(u)) {
    selectLastObject();
    return true
  }
  if (['P', 'PREVIOUS'].includes(u)) {
    selectPreviousSet();
    return true
  }
  if (['N', 'NONE', 'CLEAR'].includes(u)) {
    selectNone();
    return true
  }
  return false
}

/* ---------- Persistent COPY and one-shot modify lifecycle ---------- */
function v313ResetCopy() {
  v313State.copySource = null;
  v313State.copyBase = null;
  v313State.copyCount = 0
}
const v313CancelCommandBase = R.cancelActiveCommandToSelect;
R.cancelActiveCommandToSelect = function (msg = 'Cancel') {
  v313ResetCopy();
  v313ClearHot();
  v313HideDyn();
  return v313CancelCommandBase(msg)
};
const v313SetModeBase = __iCADModeSnapshot();
__iCADRegisterModeModule('v313SetModeBase', function (m, __nextMode) {
  const n = String(m || 'SELECT').toUpperCase();
  if (S.mode === 'COPY' && n !== 'COPY') v313ResetCopy();
  const r = __nextMode(n);
  if (n === 'SELECT') v313HideDyn();
  return r
});

let v313PointerBefore = null;
wrap.addEventListener('mousedown', e => {
  if (e.button !== 0) return;
  R.cursor(e);
  if (S.mode === 'COPY' && S.opBase && v313State.copySource) {
    e.preventDefault();
    e.stopImmediatePropagation();
    const p = cloneObj(mouse.w),
      dx = p.x - v313State.copyBase.x,
      dy = p.y - v313State.copyBase.y;
    historyPrepare('Copy Multiple');
    const added = [];
    for (const item of v313State.copySource) {
      const o = cloneObj(item.object);
      R.moveObj(o, dx, dy);
      S.objects.push(R.applyDefaults(o));
      added.push(S.objects.length - 1);
      S.lastCreatedIndex = S.objects.length - 1
    }
    R.historyCommit();
    v313State.copyCount += added.length;
    S.selected.clear();
    added.forEach(i => S.selected.add(i));
    R.draw();
    log(`COPY: ${added.length} copied; specify next point / Enter end`);
    return
  }
  v313PointerBefore = {
    mode: S.mode,
    op: !!S.opBase,
    mirror: !!S.mirrorP1,
    fillet: S.filletFirst,
    chamfer: S.chamferFirst,
    count: S.objects.length,
    sig: G.v31ObjectSignature()
  };
}, true);
wrap.addEventListener('mousedown', e => {
  if (e.button !== 0) return;
  if (S.mode === 'COPY' && S.opBase && !v313State.copySource && S.selected.size) {
    v313State.copyBase = cloneObj(S.opBase);
    v313State.copySource = [...S.selected].filter(i => S.objects[i]).map(i => ({
      index: i,
      object: cloneObj(S.objects[i])
    }));
    log('COPY: specify destination point; additional points create multiple copies')
  }
  const b = v313PointerBefore;
  v313PointerBefore = null;
  if (!b || b.mode !== S.mode) return;
  const changed = b.count !== S.objects.length || b.sig !== G.v31ObjectSignature();
  let done = false;
  if (['MOVE', 'STRETCH', 'ROTATE', 'SCALE', 'ALIGN', 'ARRAY', 'ARRAYPOLAR'].includes(S.mode) && b.op && !S.opBase) done = true;
  if (S.mode === 'MIRROR' && b.mirror && !S.mirrorP1) done = true;
  if (S.mode === 'FILLET' && b.fillet !== null && S.filletFirst === null && changed) done = true;
  if (S.mode === 'CHAMFER' && b.chamfer !== null && S.chamferFirst === null && changed) done = true;
  if (['BREAK', 'BREAKPOINT', 'JOIN', 'EXPLODE', 'BLEND', 'DIVIDE', 'LENGTHEN'].includes(S.mode) && changed) done = true;
  if (done && S.mode === b.mode) R.v31EndCommand(`${b.mode} complete`)
});
const v313FinishBase = R.v31FinishCurrent;
R.v31FinishCurrent = function (reason = 'complete') {
  if (S.mode === 'COPY' && v313State.copySource) {
    if (v313State.copyCount === 0 && v313State.copyBase) {
      historyPrepare('Copy displacement');
      const added = [];
      for (const item of v313State.copySource) {
        const o = cloneObj(item.object);
        R.moveObj(o, v313State.copyBase.x, v313State.copyBase.y);
        S.objects.push(R.applyDefaults(o));
        added.push(S.objects.length - 1);
        S.lastCreatedIndex = S.objects.length - 1
      }
      R.historyCommit();
      S.selected.clear();
      added.forEach(i => S.selected.add(i));
      R.draw();
      log(`COPY: displacement ${v313State.copyBase.x},${v313State.copyBase.y}`)
    }
    v313ResetCopy();
    S.opBase = null;
    S.ghost = null;
    R.v31EndCommand('COPY complete');
    return true
  }
  return v313FinishBase(reason)
};

/* ---------- Multi-hot and multifunctional Grips ---------- */
function v313GripId(x) {
  return x ? `${x.index}|${x.grip.kind||''}|${x.grip.key||''}|${Number.isFinite(x.grip.index)?x.grip.index:''}|${Number.isFinite(x.grip.segment)?x.grip.segment:''}` : ''
}

function v313HasHot(x) {
  const id = v313GripId(x);
  return v313State.hotGrips.some(h => v313GripId(h) === id)
}

function v313ClearHot() {
  v313State.hotGrips = []
}
/* Shift-click near a displayed grip must be resolved before legacy Shift-remove selection. */
document.addEventListener('mousedown', e => {
  if (e.button !== 0 || S.mode !== 'SELECT' || !e.shiftKey) return;
  const gripEl = e.target instanceof Element ? e.target.closest('.grip') : null;
  if (!gripEl) return;
  R.cursor(e);
  const h = hitModelGrip(mouse.w);
  if (!h || !S.selected.has(h.index)) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const id = v313GripId(h),
    at = v313State.hotGrips.findIndex(x => v313GripId(x) === id);
  if (at >= 0) v313State.hotGrips.splice(at, 1);
  else v313State.hotGrips.push({
    index: h.index,
    grip: cloneObj(h.grip)
  });
  R.draw();
  log(`GRIP: ${v313State.hotGrips.length} hot grip(s) selected`)
}, true);

R.drawGrips = function () {
  document.querySelectorAll('.grip').forEach(x => x.remove());
  if (!S.gripSettings.model) return;
  const active = S.v31GripSession?.hotGrips || v313State.hotGrips;
  for (const i of S.selected) {
    const o = S.objects[i];
    if (!o || !R.isObjectVisible(o)) continue;
    for (const g of R.v31GripPoints(o)) {
      const s = scr(g.p),
        d = document.createElement('div');
      d.className = 'grip' + (g.kind === 'segment-mid' ? ' segment' : '');
      const gid = v313GripId({
        index: i,
        grip: g
      });
      if (active?.some(h => v313GripId(h) === gid)) d.classList.add('hot', 'v313-multihot');
      if (S.modelGripHover && v313GripId(S.modelGripHover) === gid) d.classList.add('hover');
      if (S.v31GripSession && v313GripId({
          index: S.v31GripSession.index,
          grip: S.v31GripSession.grip
        }) === gid) d.classList.add('active');
      d.style.left = s.x + 'px';
      d.style.top = s.y + 'px';
      d.dataset.index = String(i);
      d.dataset.gid = v313GripId({
        index: i,
        grip: g
      });
      d.dataset.kind = g.kind || '';
      wrap.appendChild(d);
      d.style.display = 'block'
    }
  }
};
wrap.addEventListener('mousedown', e => {
  if (e.button !== 0 || S.mode !== 'SELECT' || !e.shiftKey) return;
  const gripEl = e.target instanceof Element ? e.target.closest('.grip') : null;
  if (!gripEl) return;
  R.cursor(e);
  const h = hitModelGrip(mouse.w);
  if (!h) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const id = v313GripId(h),
    at = v313State.hotGrips.findIndex(x => v313GripId(x) === id);
  if (at >= 0) v313State.hotGrips.splice(at, 1);
  else v313State.hotGrips.push({
    index: h.index,
    grip: cloneObj(h.grip)
  });
  R.draw();
  log(`GRIP: ${v313State.hotGrips.length} hot grip(s) selected`)
}, true);

R.startModelGripDrag = function (hit, p) {
  let hot = v313HasHot(hit) && v313State.hotGrips.length ? v313State.hotGrips.map(cloneObj) : [{
    index: hit.index,
    grip: cloneObj(hit.grip)
  }];
  if (!v313HasHot(hit)) {
    v313State.hotGrips = hot.map(cloneObj)
  }
  historyPrepare('Grip Edit');
  const originals = new Map();
  for (const i of S.selected)
    if (S.objects[i]) originals.set(i, cloneObj(S.objects[i]));
  for (const h of hot)
    if (S.objects[h.index] && !originals.has(h.index)) originals.set(h.index, cloneObj(S.objects[h.index]));
  const def = ['move', 'move-center'].includes(hit.grip.kind) ? 'MOVE' : 'STRETCH';
  const exactStart = cloneObj(hit.grip.p);
  S.v31GripSession = {
    index: hit.index,
    grip: cloneObj(hit.grip),
    base: exactStart,
    start: exactStart,
    mode: def,
    originals,
    current: new Map(),
    hot: true,
    moved: false,
    copy: false,
    hotGrips: hot
  };
  S.modelGripDrag = {
    index: hit.index,
    grip: hit.grip,
    start: exactStart,
    original: cloneObj(S.objects[hit.index])
  };
  R.draw();
  log(`GRIP ${def}: ${hot.length} hot grip(s); Enter/Space/Ctrl cycles modes`);
  R.v31UpdateDyn()
};
R.updateModelGripDrag = function (p) {
  const s = S.v31GripSession;
  if (!s) return;
  const dx = p.x - s.base.x,
    dy = p.y - s.base.y;
  s.moved = s.moved || Math.hypot(p.x - s.start.x, p.y - s.start.y) > 2 / Math.max(.001, S.view.s);
  G.v31RestoreGripOriginals();
  s.current.clear();
  const ids = [...s.originals.keys()];
  if (s.mode === 'STRETCH') {
    const grouped = new Map();
    for (const h of (s.hotGrips || [{
        index: s.index,
        grip: s.grip
      }])) {
      if (!grouped.has(h.index)) grouped.set(h.index, []);
      grouped.get(h.index).push(h.grip)
    }
    for (const [i, gs] of grouped) {
      let o = cloneObj(s.originals.get(i));
      for (const g of gs) {
        const target = {
          x: g.p.x + dx,
          y: g.p.y + dy
        };
        o = G.v31StretchGripObject(o, g, target, g.p)
      }
      S.objects[i] = o;
      s.current.set(i, cloneObj(o))
    }
  } else if (s.mode === 'MOVE') {
    for (const i of ids) {
      const o = cloneObj(s.originals.get(i));
      R.moveObj(o, dx, dy);
      S.objects[i] = o;
      s.current.set(i, cloneObj(o))
    }
  } else if (s.mode === 'ROTATE') {
    const a = Math.atan2(dy, dx);
    for (const i of ids) {
      const o = R.rotateObj(cloneObj(s.originals.get(i)), s.base, a);
      S.objects[i] = o;
      s.current.set(i, cloneObj(o))
    }
  } else if (s.mode === 'SCALE') {
    const f = Math.max(.01, Math.hypot(dx, dy) / (S.grid * 3));
    for (const i of ids) {
      const o = R.scaleObj(cloneObj(s.originals.get(i)), s.base, f);
      S.objects[i] = o;
      s.current.set(i, cloneObj(o))
    }
  } else if (s.mode === 'MIRROR') {
    const q = Math.hypot(dx, dy) < 1e-9 ? {
      x: s.base.x + 1,
      y: s.base.y
    } : p;
    for (const i of ids) {
      const o = mirrorObj(cloneObj(s.originals.get(i)), s.base, q);
      S.objects[i] = o;
      s.current.set(i, cloneObj(o))
    }
  }
  R.draw();
  R.v31UpdateDyn()
};
const v313FinalizeGripBase = R.v31FinalizeGrip;
R.v31FinalizeGrip = function (forceCopy = false) {
  const r = v313FinalizeGripBase(forceCopy);
  v313ClearHot();
  return r
};
const v313CancelGripBase = R.v31CancelGrip;
R.v31CancelGrip = function () {
  const r = v313CancelGripBase();
  v313ClearHot();
  return r
};

function v313AddPolylineVertex() {
  const s = S.v31GripSession,
    o = S.objects[s?.index],
    g = s?.grip;
  if (!o || !o.pts || g?.kind !== 'segment-mid') return false;
  historyPrepare('Grip Add Vertex');
  o.pts.splice(g.segment + 1, 0, cloneObj(g.p));
  R.historyCommit();
  S.v31GripSession = null;
  S.modelGripDrag = null;
  v313ClearHot();
  R.draw();
  log('GRIP: polyline vertex added');
  return true
}

function v313RemovePolylineVertex() {
  const s = S.v31GripSession,
    o = S.objects[s?.index],
    g = s?.grip;
  if (!o || !o.pts || g?.kind !== 'vertex' || !Number.isFinite(g.index) || o.pts.length <= 2) return false;
  historyPrepare('Grip Remove Vertex');
  o.pts.splice(g.index, 1);
  R.historyCommit();
  S.v31GripSession = null;
  S.modelGripDrag = null;
  v313ClearHot();
  R.draw();
  log('GRIP: polyline vertex removed');
  return true
}
R.v31GripMenu = function (x, y) {
  const s = S.v31GripSession,
    modes = ['STRETCH', 'MOVE', 'ROTATE', 'SCALE', 'MIRROR'].map(m => ({
      label: m,
      checked: s.mode === m,
      action: () => G.v31SetGripMode(m)
    })),
    extra = [];
  const o = S.objects[s.index],
    g = s.grip;
  if (o?.pts && g.kind === 'segment-mid') extra.push({
    label: 'Add Vertex',
    action: v313AddPolylineVertex
  });
  if (o?.pts && g.kind === 'vertex' && o.pts.length > 2) extra.push({
    label: 'Remove Vertex',
    action: v313RemovePolylineVertex
  });
  R.v31Menu([...modes, '-', {
    label: 'Copy',
    checked: s.copy,
    action: () => {
      s.copy = !s.copy;
      log('GRIP Copy ' + (s.copy ? 'ON' : 'OFF'))
    }
  }, {
    label: `Hot grips: ${(s.hotGrips||[]).length||1}`,
    disabled: true
  }, ...(extra.length ? ['-', ...extra] : []), '-', {
    label: 'Complete',
    action: () => R.v31FinalizeGrip(false)
  }, {
    label: 'Cancel',
    action: R.v31CancelGrip
  }], 'Grip Edit', x, y)
};

/* ---------- Geometry Kernel alignment ---------- */
function v313FullCircleBoundaryHits(c, r, boundaries) {
  const pts = [];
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
        if (bo.type === 'arc' && !angleOnArc(q, bd)) continue;
        pts.push(q)
      }
    } else {
      for (const seg of objSegments(bo)) {
        for (const q of lineCircleIntersections(seg.a, seg.b, c, r, true)) pts.push({
          x: q.x,
          y: q.y
        })
      }
    }
  }
  return pts.filter((p, i, a) => a.findIndex(q => dist(p, q) < geometryTolerance * 10) === i)
}

function v313ExtendArcEntity(i, boundaries, p) {
  const o = S.objects[i],
    ad = arcData(o);
  if (!ad) return false;
  const sw = arcSweepData(ad),
    atStart = dist(p, o.a) <= dist(p, o.b),
    hits = R.v313FullCircleBoundaryHits(ad.c, ad.r, boundaries).filter(q => !angleOnArc(q, ad));
  if (!hits.length) return false;
  const tau = Math.PI * 2,
    start = sw.start,
    end = sw.ccw ? sw.start + sw.sweep : sw.start - sw.sweep;
  const forwardDelta = a => {
    let d = sw.ccw ? a - end : end - a;
    while (d < 0) d += tau;
    return d
  };
  const backwardDelta = a => {
    let d = sw.ccw ? start - a : a - start;
    while (d < 0) d += tau;
    return d
  };
  hits.sort((u, v) => {
    const au = Math.atan2(u.y - ad.c.y, u.x - ad.c.x),
      av = Math.atan2(v.y - ad.c.y, v.x - ad.c.x);
    return (atStart ? backwardDelta(au) : forwardDelta(au)) - (atStart ? backwardDelta(av) : forwardDelta(av))
  });
  const a = Math.atan2(hits[0].y - ad.c.y, hits[0].x - ad.c.x),
    neo = atStart ? arcFromParams(o, ad.c, ad.r, a, end, sw.ccw) : arcFromParams(o, ad.c, ad.r, start, a, sw.ccw);
  if (!neo) return false;
  S.objects[i] = neo;
  S.selected.clear();
  S.selected.add(i);
  log('EXTEND arc done');
  return true
}

function v313CurveToPolyline(o) {
  const pts = v240CurveSamples(o);
  return pts && pts.length > 1 ? styledEntity(o, {
    type: 'pline',
    pts: pts.map(cloneObj),
    closed: o.type === 'ellipse'
  }) : null
}
const v313OffsetObjBase = R.offsetObj;
R.offsetObj = function (o, through) {
  let r = v313OffsetObjBase(o, through);
  if (r) return r;
  if (o?.type === 'xline') {
    const copy = cloneObj(o),
      vx = o.b.x - o.a.x,
      vy = o.b.y - o.a.y,
      len = Math.hypot(vx, vy) || 1,
      nx = -vy / len,
      ny = vx / len,
      signed = (through.x - o.a.x) * nx + (through.y - o.a.y) * ny,
      d = S.offsetThrough ? Math.abs(signed) : S.offsetDistance,
      side = signed >= 0 ? 1 : -1;
    copy.a.x += nx * d * side;
    copy.a.y += ny * d * side;
    copy.b.x += nx * d * side;
    copy.b.y += ny * d * side;
    return copy
  }
  if (['ellipse', 'ellipsearc', 'spline'].includes(o?.type)) {
    const pl = v313CurveToPolyline(o);
    if (pl) {
      const q = offsetPolyline(pl, through);
      if (q) {
        q.approximateOffsetOf = o.type;
        return q
      }
    }
  }
  return null
};
const v313TrimBase = R.trimAtPoint;
R.trimAtPoint = function (p) {
  if (v313State.trimExtendMode === 1 && S.trimBoundary === null && !S.trimAll) {
    S.trimAll = true;
    S.trimBoundary = 'ALL'
  }
  const i = hit(p);
  if (i >= 0 && ['ellipse', 'ellipsearc', 'spline'].includes(S.objects[i]?.type)) {
    const boundaries = boundaryIndexes(i, true, 'ALL'),
      pl = v313CurveToPolyline(S.objects[i]);
    if (!pl) {
      log('TRIM: curve conversion failed');
      return
    }
    S.objects[i] = pl;
    if (trimPolylineAtPoint(i, boundaries, p)) return;
    log('TRIM: no usable curve intersection');
    return
  }
  return v313TrimBase(p)
};
const v313ExtendBase = R.extendAtPoint;
R.extendAtPoint = function (p) {
  if (v313State.trimExtendMode === 1 && S.extendBoundary === null && !S.extendAll) {
    S.extendAll = true;
    S.extendBoundary = 'ALL'
  }
  const i = hit(p);
  if (i >= 0 && S.objects[i]?.type === 'arc') {
    const boundaries = boundaryIndexes(i, true, 'ALL');
    if (R.v313ExtendArcEntity(i, boundaries, p)) {
      R.draw();
      return
    }
    log('EXTEND arc: no outward boundary');
    return
  }
  return v313ExtendBase(p)
};
const v313OffsetAtBase = R.offsetAtPoint;
R.offsetAtPoint = function (p) {
  const src = S.offsetTarget,
    oldCount = S.objects.length;
  const r = v313OffsetAtBase(p);
  if (src !== null && S.objects.length > oldCount) {
    const ni = S.objects.length - 1;
    if (v313State.offsetLayer === 'CURRENT') S.objects[ni].layer = S.layers.current;
    if (v313State.offsetErase && S.objects[src]) {
      S.objects.splice(src, 1);
      S.selected.clear();
      S.selected.add(Math.max(0, ni - 1));
      log('OFFSET: source erased')
    }
    R.draw()
  }
  return r
};

/* ---------- Command option expansion ---------- */
const v313RunInputBase = R.v31RunCommandInput;
R.v31RunCommandInput = function (raw) {
  const text = String(raw || '').trim(),
    u = text.toUpperCase();
  if (v313SelectKeyword(u) && (S.mode === 'SELECT' || S.mode === 'ERASE')) return true;
  if (S.mode === 'TRIM' && ['E', 'EXTEND'].includes(u)) {
    R.setMode('EXTEND');
    S.extendAll = v313State.trimExtendMode === 1;
    S.extendBoundary = S.extendAll ? 'ALL' : null;
    log('EXTEND: select object to extend');
    return true
  }
  if (S.mode === 'EXTEND' && ['T', 'TRIM'].includes(u)) {
    R.setMode('TRIM');
    S.trimAll = v313State.trimExtendMode === 1;
    S.trimBoundary = S.trimAll ? 'ALL' : null;
    log('TRIM: select object to trim');
    return true
  }
  if (S.mode === 'OFFSET' && ['E', 'ERASE'].includes(u)) {
    v313State.offsetErase = !v313State.offsetErase;
    log('OFFSET Erase source ' + (v313State.offsetErase ? 'Yes' : 'No'));
    return true
  }
  if (S.mode === 'OFFSET' && ['L', 'LAYER'].includes(u)) {
    v313State.offsetLayer = v313State.offsetLayer === 'SOURCE' ? 'CURRENT' : 'SOURCE';
    log('OFFSET Layer ' + v313State.offsetLayer);
    return true
  }
  return v313RunInputBase(raw)
};
__iCADRegisterCommandModule('v313CmdBase', function (raw) {
  const text = String(raw || '').trim(),
    parts = text.split(/\s+/),
    head = (parts[0] || '').toUpperCase(),
    arg = (parts[1] || '').toUpperCase();
  if (head === 'DYNMODE') {
    if (!arg) log('DYNMODE ' + (v313State.dynamicInput ? 3 : 0));
    else {
      v313State.dynamicInput = Number(arg) !== 0;
      if (!v313State.dynamicInput) v313HideDyn();
      log('DYNMODE ' + (v313State.dynamicInput ? 3 : 0))
    }
    return
  }
  if (head === 'DYNPICOORDS') {
    if (arg) v313State.dynPiCoords = Number(arg) ? 1 : 0;
    log('DYNPICOORDS ' + v313State.dynPiCoords);
    return
  }
  if (head === 'DYNPIFORMAT') {
    if (arg) v313State.dynPiFormat = Number(arg) ? 1 : 0;
    log('DYNPIFORMAT ' + v313State.dynPiFormat);
    return
  }
  if (head === 'TRIMEXTENDMODE') {
    if (arg !== '') {
      const n = Number(arg);
      if (n !== 0 && n !== 1) {
        log('TRIMEXTENDMODE requires 0 or 1');
        return
      }
      v313State.trimExtendMode = n
    }
    log('TRIMEXTENDMODE ' + v313State.trimExtendMode);
    return
  }
  if (head === 'EDGEMODE') {
    if (arg !== '') {
      const n = Number(arg);
      if (n !== 0 && n !== 1) {
        log('EDGEMODE requires 0 or 1');
        return
      }
      v313State.edgeMode = n
    }
    log('EDGEMODE ' + v313State.edgeMode);
    return
  }
  if (head === 'SELECT' && parts.length > 1) {
    v313SelectKeyword(arg);
    return
  }
  if (['V313QA', 'ALIGNMENTCOMPLETEQA', 'COMPLETIONQA'].includes(head)) {
    v313QaPanel();
    return
  }
  return __ICAD_CMD_PASS;
});
const v313ContextBase = R.v31ContextItems;
R.v31ContextItems = function () {
  const a = v313ContextBase();
  if (S.mode === 'OFFSET') a.splice(Math.max(0, a.length - 2), 0, {
    label: 'Erase source',
    checked: v313State.offsetErase,
    action: () => {
      v313State.offsetErase = !v313State.offsetErase;
      log('OFFSET Erase ' + (v313State.offsetErase ? 'Yes' : 'No'))
    }
  }, {
    label: 'Layer: ' + v313State.offsetLayer,
    action: () => {
      v313State.offsetLayer = v313State.offsetLayer === 'SOURCE' ? 'CURRENT' : 'SOURCE';
      log('OFFSET Layer ' + v313State.offsetLayer)
    }
  });
  if (S.mode === 'TRIM') a.splice(Math.max(0, a.length - 2), 0, {
    label: 'Switch to Extend',
    hint: 'E',
    action: () => R.v31RunCommandInput('E')
  });
  if (S.mode === 'EXTEND') a.splice(Math.max(0, a.length - 2), 0, {
    label: 'Switch to Trim',
    hint: 'T',
    action: () => R.v31RunCommandInput('T')
  });
  return a
};

/* ---------- Recovery / DXF / Auto Drawing / Soak probes ---------- */
function v313SaveAll() {
  return {
    probe: G.v312SaveProbe(),
    storage: icadStorage.getItem(autosaveKey),
    storageLegacy: icadStorage.getItem(storageKeys.legacyAutosave),
    auto: S.autosaveEnabled,
    lastHash: S.lastAutosaveHash,
    blocks: cloneObj(S.blockDefinitions),
    layers: cloneObj(S.layers),
    copy: cloneObj(v313State.copySource),
    hot: cloneObj(v313State.hotGrips)
  }
}

function v313RestoreAll(q) {
  try {
    if (q.storage === null) icadStorage.removeItem(autosaveKey);
    else icadStorage.setItem(autosaveKey, q.storage);
    if (q.storageLegacy === null) icadStorage.removeItem(storageKeys.legacyAutosave);
    else icadStorage.setItem(storageKeys.legacyAutosave, q.storageLegacy)
  } catch (e) {
    window.__iCAD_ERROR_CHANNEL_V1__?.report('012-acad-alignment-completion:232 自動備份寫入失敗', e, {
      notify: true
    })
  }
  S.autosaveEnabled = q.auto;
  S.lastAutosaveHash = q.lastHash;
  S.blockDefinitions = q.blocks;
  S.layers = q.layers;
  v313State.copySource = q.copy;
  v313State.hotGrips = q.hot;
  G.v312RestoreProbe(q.probe)
}

function v313GeometryCorpusProbe() {
  const q = v313SaveAll(),
    cases = [];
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
        x: 40,
        y: -20
      },
      b: {
        x: 40,
        y: 20
      }
    })];
    cases.push({
      name: 'TRIM line×line',
      pass: trimLineAtPoint(0, [1], {
        x: 5,
        y: 0
      }) && Math.abs(S.objects[0].a.x - 40) < 1e-6
    });
    S.objects = [R.applyDefaults({
      type: 'circle',
      c: {
        x: 0,
        y: 0
      },
      r: 10
    }), R.applyDefaults({
      type: 'line',
      a: {
        x: -5,
        y: -20
      },
      b: {
        x: -5,
        y: 20
      }
    }), R.applyDefaults({
      type: 'line',
      a: {
        x: 5,
        y: -20
      },
      b: {
        x: 5,
        y: 20
      }
    })];
    cases.push({
      name: 'TRIM circle×lines',
      pass: trimCircleAtPoint(0, [1, 2], {
        x: 0,
        y: 10
      }) && S.objects[0].type === 'arc'
    });
    S.objects = [R.applyDefaults({
      type: 'pline',
      pts: [{
        x: 0,
        y: 0
      }, {
        x: 100,
        y: 0
      }, {
        x: 100,
        y: 50
      }]
    }), R.applyDefaults({
      type: 'line',
      a: {
        x: 40,
        y: -20
      },
      b: {
        x: 40,
        y: 20
      }
    })];
    cases.push({
      name: 'TRIM polyline×line',
      pass: trimPolylineAtPoint(0, [1], {
        x: 5,
        y: 0
      })
    });
    S.objects = [R.applyDefaults({
      type: 'line',
      a: {
        x: 0,
        y: 0
      },
      b: {
        x: 5,
        y: 0
      }
    }), R.applyDefaults({
      type: 'line',
      a: {
        x: 10,
        y: -10
      },
      b: {
        x: 10,
        y: 10
      }
    })];
    const seg = {
      a: S.objects[0].a,
      b: S.objects[0].b
    };
    let hits = [];
    for (const z of R.boundaryHits(seg, S.objects[1], 1, true))
      if (z.t > 1 + 1e-6) hits.push(z);
    if (hits.length) S.objects[0].b = cloneObj(hits[0].pt);
    cases.push({
      name: 'EXTEND line×line',
      pass: Math.abs(S.objects[0].b.x - 10) < 1e-6
    });
    S.objects = [R.applyDefaults({
      type: 'arc',
      a: {
        x: 10,
        y: 0
      },
      m: {
        x: 7.071,
        y: 7.071
      },
      b: {
        x: 0,
        y: 10
      }
    }), R.applyDefaults({
      type: 'line',
      a: {
        x: -20,
        y: 0
      },
      b: {
        x: 20,
        y: 0
      }
    })];
    cases.push({
      name: 'EXTEND arc×line',
      pass: R.v313ExtendArcEntity(0, [1], {
        x: 0,
        y: 10
      })
    });
    S.offsetThrough = false;
    S.offsetDistance = 3;
    const tests = [
      ['OFFSET line', R.offsetObj(R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 10,
          y: 0
        }
      }), {
        x: 0,
        y: 5
      })],
      ['OFFSET circle', R.offsetObj(R.applyDefaults({
        type: 'circle',
        c: {
          x: 0,
          y: 0
        },
        r: 10
      }), {
        x: 20,
        y: 0
      })],
      ['OFFSET arc', R.offsetObj(R.applyDefaults({
        type: 'arc',
        a: {
          x: 10,
          y: 0
        },
        m: {
          x: 0,
          y: 10
        },
        b: {
          x: -10,
          y: 0
        }
      }), {
        x: 0,
        y: 15
      })],
      ['OFFSET polyline', R.offsetObj(R.applyDefaults({
        type: 'pline',
        pts: [{
          x: 0,
          y: 0
        }, {
          x: 10,
          y: 0
        }, {
          x: 10,
          y: 10
        }]
      }), {
        x: 5,
        y: 5
      })],
      ['OFFSET ellipse→polyline', R.offsetObj(R.applyDefaults({
        type: 'ellipse',
        c: {
          x: 0,
          y: 0
        },
        rx: 10,
        ry: 5
      }), {
        x: 20,
        y: 0
      })],
      ['OFFSET spline→polyline', R.offsetObj(R.applyDefaults({
        type: 'spline',
        pts: [{
          x: 0,
          y: 0
        }, {
          x: 5,
          y: 10
        }, {
          x: 10,
          y: 0
        }]
      }), {
        x: 5,
        y: 15
      })]
    ];
    for (const [name, r] of tests) cases.push({
      name,
      pass: !!r,
      type: r?.type || null
    });
    return {
      pass: cases.every(x => x.pass),
      passed: cases.filter(x => x.pass).length,
      total: cases.length,
      cases
    }
  } catch (e) {
    return {
      pass: false,
      error: e.message,
      cases
    }
  } finally {
    v313RestoreAll(q)
  }
}

function v313GripCorpusProbe() {
  const q = v313SaveAll();
  try {
    S.objects = [R.applyDefaults({
      type: 'pline',
      pts: [{
        x: 0,
        y: 0
      }, {
        x: 10,
        y: 0
      }, {
        x: 20,
        y: 0
      }]
    })];
    S.selected = new Set([0]);
    const gs = R.v31GripPoints(S.objects[0]),
      g0 = gs.find(g => g.kind === 'vertex' && g.index === 0),
      g2 = gs.find(g => g.kind === 'vertex' && g.index === 2);
    v313State.hotGrips = [{
      index: 0,
      grip: g0
    }, {
      index: 0,
      grip: g2
    }];
    R.startModelGripDrag({
      index: 0,
      grip: g0
    }, g0.p);
    R.updateModelGripDrag({
      x: 0,
      y: 5
    });
    const multi = Math.abs(S.objects[0].pts[0].y - 5) < 1e-6 && Math.abs(S.objects[0].pts[2].y - 5) < 1e-6;
    R.v31CancelGrip();
    S.objects = [R.applyDefaults({
      type: 'pline',
      pts: [{
        x: 0,
        y: 0
      }, {
        x: 10,
        y: 0
      }, {
        x: 20,
        y: 0
      }]
    })];
    S.selected = new Set([0]);
    const mid = R.v31GripPoints(S.objects[0]).find(g => g.kind === 'segment-mid');
    R.startModelGripDrag({
      index: 0,
      grip: mid
    }, mid.p);
    const add = v313AddPolylineVertex() && S.objects[0].pts.length === 4;
    return {
      pass: multi && add,
      multiHot: multi,
      addVertex: add
    }
  } catch (e) {
    return {
      pass: false,
      error: e.message
    }
  } finally {
    S.v31GripSession = null;
    S.modelGripDrag = null;
    v313ClearHot();
    v313RestoreAll(q)
  }
}

function v313AutosaveRecoveryProbe() {
  const q = v313SaveAll();
  try {
    S.autosaveEnabled = true;
    S.objects = [];
    for (let i = 0; i < 24; i++) S.objects.push(R.applyDefaults({
      type: i % 3 === 0 ? 'circle' : 'line',
      ...(i % 3 === 0 ? {
        c: {
          x: i * 3,
          y: i
        },
        r: i + 2
      } : {
        a: {
          x: i,
          y: i
        },
        b: {
          x: i + 10,
          y: i + 5
        }
      }),
      layer: i % 2 ? 'QA_A' : 'QA_B'
    }));
    G.v300EnsureStableIds(S.objects);
    const before = JSON.stringify(S.objects);
    autosaveDraft('qa');
    S.objects = [R.applyDefaults({
      type: 'point',
      p: {
        x: 999,
        y: 999
      }
    })];
    recoverAutosaveDraft(true);
    const recovered = JSON.stringify(S.objects) === before;
    return {
      pass: recovered,
      objects: S.objects.length,
      bytes: (icadStorage.getItem(autosaveKey) || '').length,
      persistentStorage: icadStorage.isPersistent()
    }
  } catch (e) {
    return {
      pass: false,
      error: e.message
    }
  } finally {
    v313RestoreAll(q)
  }
}

function v313DxfExpandedProbe() {
  const q = v313SaveAll();
  try {
    S.layers.items.QA_A = {
      name: 'QA_A',
      color: '#ff0000',
      visible: true,
      locked: false
    };
    S.layers.items.QA_B = {
      name: 'QA_B',
      color: '#00ff00',
      visible: true,
      locked: false
    };
    S.objects = [
      R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 20,
          y: 0
        },
        layer: 'QA_A'
      }), R.applyDefaults({
        type: 'point',
        p: {
          x: 1,
          y: 2
        },
        layer: 'QA_B'
      }),
      R.applyDefaults({
        type: 'circle',
        c: {
          x: 30,
          y: 10
        },
        r: 5,
        layer: 'QA_A'
      }), R.applyDefaults({
        type: 'arc',
        a: {
          x: 50,
          y: 0
        },
        m: {
          x: 55,
          y: 5
        },
        b: {
          x: 60,
          y: 0
        },
        layer: 'QA_B'
      }),
      R.applyDefaults({
        type: 'pline',
        pts: [{
          x: 0,
          y: 20
        }, {
          x: 10,
          y: 25
        }, {
          x: 20,
          y: 20
        }],
        layer: 'QA_A'
      }), R.applyDefaults({
        type: 'ellipse',
        c: {
          x: 40,
          y: 25
        },
        rx: 8,
        ry: 4,
        layer: 'QA_B'
      }),
      R.applyDefaults({
        type: 'text',
        p: {
          x: 0,
          y: 40
        },
        text: 'TEXT',
        size: 5,
        layer: 'QA_A'
      }), R.applyDefaults({
        type: 'mtext',
        p: {
          x: 15,
          y: 40
        },
        text: 'MTEXT',
        size: 5,
        layer: 'QA_B'
      })
    ];
    const txt = R.v300DxfExportString(),
      parsed = R.v300ParseDxf(txt),
      types = parsed.types || {};
    const required = ['LINE', 'POINT', 'CIRCLE', 'ARC', 'LWPOLYLINE', 'ELLIPSE', 'TEXT', 'MTEXT'];
    const present = required.filter(k => (types[k] || 0) > 0);
    return {
      pass: present.length >= 7 && parsed.entities.length >= 8 && !(parsed.warnings?.length),
      count: parsed.entities.length,
      types,
      warnings: parsed.warnings?.length || 0,
      present
    }
  } catch (e) {
    return {
      pass: false,
      error: e.message
    }
  } finally {
    v313RestoreAll(q)
  }
}

function v313AutoDrawingWorkflowProbe() {
  const q = v313SaveAll();
  try {
    S.objects = [];
    S.selected.clear();
    S.undoStack = [];
    S.redoStack = [];
    S.historyPending = null;
    const recipe = {
      schemaVersion: '0.2',
      canvas: {
        size: 'A4',
        width: 210,
        height: 297
      },
      layers: [{
        name: 'AUTO',
        color: '#00aaff'
      }],
      objects: [{
        id: 'AD-L1',
        type: 'line',
        layer: 'AUTO',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 40,
          y: 0
        }
      }, {
        id: 'AD-C1',
        type: 'circle',
        layer: 'AUTO',
        center: {
          x: 20,
          y: 20
        },
        radius: 8
      }, {
        id: 'AD-P1',
        type: 'polyline',
        layer: 'AUTO',
        points: [
          [0, 40],
          [20, 50],
          [40, 40]
        ]
      }, {
        id: 'AD-T1',
        type: 'text',
        layer: 'AUTO',
        position: {
          x: 0,
          y: 60
        },
        text: 'AUTO',
        fontSize: 5
      }]
    };
    const imported = importPosterRecipeObject(recipe, 'ad_completion.json', 'APPEND'),
      lineIndex = S.objects.findIndex(o => o.sourceRecipeId === 'AD-L1');
    S.selected = new Set([lineIndex]);
    const mid = R.v31GripPoints(S.objects[lineIndex]).find(g => g.kind === 'move');
    R.startModelGripDrag({
      index: lineIndex,
      grip: mid
    }, mid.p);
    G.v31SetGripMode('MOVE');
    R.updateModelGripDrag({
      x: mid.p.x + 5,
      y: mid.p.y + 5
    });
    R.v31FinalizeGrip(false);
    const moved = Math.abs(S.objects[lineIndex].a.y - 5) < 1e-6;
    const off = R.offsetObj(S.objects[lineIndex], {
      x: 0,
      y: 15
    });
    if (off) S.objects.push(off);
    const payload = JSON.stringify(R.drawingPayload()),
      before = S.objects.length;
    R.loadDraftJSONText(payload);
    const reopened = S.objects.length === before,
      dxf = R.v300ParseDxf(R.v300DxfExportString()),
      sourceStable = S.objects.filter(o => o.sourceRecipeId).length >= 4;
    return {
      pass: !!imported && moved && !!off && reopened && dxf.entities.length >= before && sourceStable,
      imported,
      moved,
      offset: !!off,
      reopened,
      dxfEntities: dxf.entities.length,
      sourceStable
    }
  } catch (e) {
    return {
      pass: false,
      error: e.message
    }
  } finally {
    S.v31GripSession = null;
    S.modelGripDrag = null;
    v313RestoreAll(q)
  }
}
async function v313SoakProbe(iterations = 2200) {
  const q = v313SaveAll();
  try {
    S.objects = [R.applyDefaults({
      type: 'line',
      a: {
        x: 0,
        y: 0
      },
      b: {
        x: 10,
        y: 0
      }
    })];
    S.selected = new Set([0]);
    S.undoStack = [];
    S.redoStack = [];
    S.historyPending = null;
    const mem0 = performance.memory?.usedJSHeapSize || 0;
    for (let i = 0; i < iterations; i++) {
      historyPrepare('Soak ' + i);
      S.objects[0].b.x = 10 + (i % 997);
      S.objects[0].b.y = i % 113;
      R.historyCommit();
      if (i % 200 === 0) {
        window.dispatchEvent(new Event('resize'));
        await new Promise(r => requestAnimationFrame(r))
      }
    }
    const depth = S.undoStack.length,
      undoN = Math.min(depth, 500);
    for (let i = 0; i < undoN; i++) R.cadUndo();
    for (let i = 0; i < undoN; i++) R.cadRedo();
    for (let i = 0; i < 250; i++) window.dispatchEvent(new Event('resize'));
    await new Promise(r => setTimeout(r, 80));
    const mem1 = performance.memory?.usedJSHeapSize || 0,
      audit = geometryQaReport(),
      finite = audit.invalid === 0 && audit.zeroLen === 0,
      ui = Math.round(document.getElementById('leftTools').getBoundingClientRect().width) === 57 && Math.round(document.getElementById('rightTools').getBoundingClientRect().width) === 57 && Math.round(document.querySelector('.tool').getBoundingClientRect().width) === 21;
    return {
      pass: depth === 500 && finite && ui,
      iterations,
      historyDepth: depth,
      undoRedo: undoN,
      finite,
      geometryAudit: audit,
      ui,
      heapBefore: mem0,
      heapAfter: mem1,
      heapDelta: mem1 && mem0 ? mem1 - mem0 : null
    }
  } catch (e) {
    return {
      pass: false,
      error: e.message
    }
  } finally {
    v313RestoreAll(q)
  }
}

function v313DynamicProbe() {
  const q = v313SaveAll();
  try {
    S.objects = [];
    S.selected.clear();
    R.setMode('LINE');
    R.v31RunCommandInput('10,10');
    R.v31RunCommandInput('@25<0');
    R.v31RunCommandInput('@10<90');
    R.v31FinishCurrent('QA');
    const ls = S.objects.filter(o => o.type === 'line');
    return {
      pass: ls.length === 2 && Math.abs(ls[0].b.x - 35) < 1e-6 && Math.abs(ls[1].b.y - 20) < 1e-6,
      segments: ls.length,
      dynMode: v313State.dynamicInput
    }
  } catch (e) {
    return {
      pass: false,
      error: e.message
    }
  } finally {
    v313RestoreAll(q)
  }
}

function v313SyntheticWorldClick(p) {
  const z = scr(p),
    r = wrap.getBoundingClientRect(),
    x = r.left + z.x,
    y = r.top + z.y;
  wrap.dispatchEvent(new MouseEvent('mousedown', {
    bubbles: true,
    cancelable: true,
    button: 0,
    buttons: 1,
    clientX: x,
    clientY: y
  }));
  wrap.dispatchEvent(new MouseEvent('mouseup', {
    bubbles: true,
    cancelable: true,
    button: 0,
    buttons: 0,
    clientX: x,
    clientY: y
  }))
}

function v313CommandLifecycleProbe() {
  const q = v313SaveAll();
  try {
    S.flags.SNAP = false;
    S.flags.OSNAP = false;
    S.flags.ORTHO = false;
    S.objects = [R.applyDefaults({
      type: 'line',
      a: {
        x: 0,
        y: 0
      },
      b: {
        x: 10,
        y: 0
      }
    })];
    S.selected = new Set([0]);
    R.setMode('MOVE');
    v313SyntheticWorldClick({
      x: 0,
      y: 0
    });
    v313SyntheticWorldClick({
      x: 5,
      y: 5
    });
    const moveDone = S.mode === 'SELECT' && Math.abs(S.objects[0].a.x - 5) < 1e-6 && Math.abs(S.objects[0].a.y - 5) < 1e-6;
    S.objects = [R.applyDefaults({
      type: 'line',
      a: {
        x: 0,
        y: 0
      },
      b: {
        x: 10,
        y: 0
      }
    })];
    S.selected = new Set([0]);
    R.setMode('COPY');
    v313SyntheticWorldClick({
      x: 0,
      y: 0
    });
    v313SyntheticWorldClick({
      x: 10,
      y: 0
    });
    v313SyntheticWorldClick({
      x: 20,
      y: 0
    });
    const copyMultiple = S.objects.length === 3 && S.mode === 'COPY';
    R.v31FinishCurrent('QA');
    return {
      pass: moveDone && copyMultiple && S.mode === 'SELECT',
      moveDone,
      copyMultiple,
      copyCount: S.objects.length
    }
  } catch (e) {
    return {
      pass: false,
      error: e.message
    }
  } finally {
    v313ResetCopy();
    v313RestoreAll(q)
  }
}

function v313RunQa() {
  const base = G.v312RunQa(),
    geometry = v313GeometryCorpusProbe(),
    grips = v313GripCorpusProbe(),
    dynamic = v313DynamicProbe(),
    lifecycle = v313CommandLifecycleProbe(),
    autosave = v313AutosaveRecoveryProbe(),
    dxf = v313DxfExpandedProbe(),
    autoDrawing = v313AutoDrawingWorkflowProbe();
  const ui = {
    leftRail: document.getElementById('leftTools')?.getBoundingClientRect().width || 0,
    rightRail: document.getElementById('rightTools')?.getBoundingClientRect().width || 0,
    button: document.querySelector('.tool')?.getBoundingClientRect().width || 0,
    topToolbar: document.getElementById('topbar')?.getBoundingClientRect().height || 0,
    toolbarCell: 23
  };
  const pass = base.status === 'PASS_AUTOMATED_PARTIAL_SCOPE' && [geometry, grips, dynamic, lifecycle, autosave, dxf, autoDrawing].every(x => x.pass) && Math.round(ui.leftRail) === 57 && Math.round(ui.rightRail) === 57 && Math.round(ui.button) === 21 && Math.round(ui.topToolbar) === 29;
  const report = {
    app: 'iCAD',
    version: '3.1',
    name: V313_NAME,
    status: pass ? 'PASS_AUTOMATED_COMPLETION_SCOPE' : 'PARTIAL_PASS',
    base,
    geometry,
    grips,
    dynamicInput: dynamic,
    commandLifecycle: lifecycle,
    autosaveRecovery: autosave,
    dxfExpanded: dxf,
    autoDrawingWorkflow: autoDrawing,
    settings: {
      trimExtendMode: v313State.trimExtendMode,
      dynamicInput: v313State.dynamicInput,
      offsetErase: v313State.offsetErase,
      offsetLayer: v313State.offsetLayer
    },
    ui,
    timestamp: new Date().toISOString()
  };
  window.__iCAD_V313_LAST_REPORT__ = report;
  return report
}
async function v313RunFull() {
  const report = v313RunQa();
  report.soak = await v313SoakProbe(2200);
  report.status = report.status === 'PASS_AUTOMATED_COMPLETION_SCOPE' && report.soak.pass ? 'PASS_AUTOMATED_COMPLETION_SCOPE' : 'PARTIAL_PASS';
  report.timestamp = new Date().toISOString();
  window.__iCAD_V313_LAST_REPORT__ = report;
  return report
}

function v313QaPanel() {
  const r = v313RunQa();
  showHelpPanel('iCAD 3.1 AutoCAD 2D Alignment 完成版 QA', [{
    heading: 'Completion Scope',
    lines: [`Status: ${r.status}`, `Geometry corpus: ${r.geometry.passed}/${r.geometry.total}`, `Multi-hot / multifunction grip: ${r.grips.pass?'PASS':'FAIL'}`, `Dynamic Input: ${r.dynamicInput.pass?'PASS':'FAIL'}`, `Command lifecycle: ${r.commandLifecycle.pass?'PASS':'FAIL'}`, `Autosave / Recovery: ${r.autosaveRecovery.pass?'PASS':'FAIL'}`, `Expanded DXF: ${r.dxfExpanded.pass?'PASS':'FAIL'}`, `Auto Drawing workflow: ${r.autoDrawingWorkflow.pass?'PASS':'FAIL'}`]
  }, {
    heading: 'Aligned Behaviors',
    lines: ['F12 Dynamic Input with coordinate or distance-angle entry', 'Shift-select multiple hot grips; Stretch / Move / Rotate / Scale / Mirror', 'Polyline Add Vertex / Remove Vertex grip options', 'Modern quick Trim / Extend with command switching', 'Offset Erase and Layer options; ellipse/spline practical offsets', 'Persistent multiple COPY; one-shot modify commands return to SELECT', 'Selection All / Last / Previous / Add / Remove', 'Autosave recovery, expanded DXF and Recipe→Edit→Save→DXF regression']
  }, {
    heading: 'Boundary',
    lines: ['Completion applies to the existing iCAD 2D command set and documented practical exchange subsets.', 'It does not claim Autodesk source-code, full DWG vendor parity, 3D, vertical products, or every historical AutoCAD system variable.']
  }]);
  log('V313QA ' + r.status)
}
window.__iCAD_V313_ALIGNMENT_QA__ = {
  runAll: v313RunQa,
  runFull: v313RunFull,
  geometry: v313GeometryCorpusProbe,
  grips: v313GripCorpusProbe,
  dynamic: v313DynamicProbe,
  lifecycle: v313CommandLifecycleProbe,
  autosave: v313AutosaveRecoveryProbe,
  dxf: v313DxfExpandedProbe,
  autoDrawing: v313AutoDrawingWorkflowProbe,
  soak: v313SoakProbe,
  state: v313State
};

function v313Init() {
  v313SetBrand();
  v313HideDyn();
  R.v312HidePointOverlay('v313-init', true);
  R.setMode('SELECT');
  log('iCAD 3.1 AutoCAD 2D Alignment 完成版: completion layer ready');
  if (new URLSearchParams(location.search).get('v313qa') === '1') setTimeout(async () => {
    const pre = document.createElement('pre');
    pre.id = 'v313-alignment-report';
    pre.textContent = 'Running completion QA...';
    pre.style.cssText = 'position:fixed;z-index:2147483647;inset:8px;background:#111;color:#9f9;padding:12px;overflow:auto;white-space:pre-wrap';
    document.body.appendChild(pre);
    pre.textContent = JSON.stringify(await v313RunFull(), null, 2)
  }, 900)
}
v313Init();
G.v313ClearHot = v313ClearHot;
G.v313DynAngle = v313DynAngle;
G.v313DynValue = v313DynValue;
G.v313GripId = v313GripId;
G.v313HideDyn = v313HideDyn;
G.v313State = v313State;
export {
  V313_NAME,
  v313AddPolylineVertex,
  v313AutoDrawingWorkflowProbe,
  v313AutosaveRecoveryProbe,
  v313CancelCommandBase,
  v313CancelGripBase,
  v313ClearHot,
  v313CommandLifecycleProbe,
  v313CommitDyn,
  v313ContextBase,
  v313CurveToPolyline,
  v313DxfExpandedProbe,
  v313DynAngle,
  v313DynAngleUnit,
  v313DynInput,
  v313DynSep,
  v313DynValue,
  v313DynamicProbe,
  v313EnableDistanceAngle,
  v313ExtendArcEntity,
  v313ExtendBase,
  v313FinalizeGripBase,
  v313FinishBase,
  v313FullCircleBoundaryHits,
  v313GeometryCorpusProbe,
  v313GripCorpusProbe,
  v313GripId,
  v313HasHot,
  v313HideDyn,
  v313Init,
  v313OffsetAtBase,
  v313OffsetObjBase,
  v313PointerBefore,
  v313PositionDyn,
  v313QaPanel,
  v313RemovePolylineVertex,
  v313ResetCopy,
  v313RestoreAll,
  v313RunFull,
  v313RunInputBase,
  v313RunQa,
  v313SaveAll,
  v313SelectKeyword,
  v313SetBrand,
  v313SetModeBase,
  v313ShowDyn,
  v313SoakProbe,
  v313State,
  v313SyntheticWorldClick,
  v313TrimBase
};
