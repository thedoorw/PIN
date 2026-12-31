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
  acceptTemporaryTrackingPoint,
  arcData,
  beginTemporaryTrackingPoint,
  cloneObj,
  closeMenuPopup,
  closePolylineFromCommand,
  cmdInput,
  dist,
  eraseActiveSelection,
  finishOpenDrawCommand,
  historyPrepare,
  historyRollback,
  log,
  menuPopup,
  mirrorObj,
  mouse,
  note,
  polygonHandleCommandInput,
  rememberSelection,
  scr,
  selectAllVisible,
  selectLastObject,
  selectNone,
  selectPreviousSet,
  showHelpPanel,
  undoOpenDrawVertex,
  wrap,
  zoomExtents
} from '../platform/core/core.js';
R.v31CancelGrip = v31CancelGrip;
R.v31ContextItems = v31ContextItems;
R.v31DispatchWorldPoint = v31DispatchWorldPoint;
R.v31EndCommand = v31EndCommand;
R.v31FinalizeGrip = v31FinalizeGrip;
R.v31FinishCurrent = v31FinishCurrent;
R.v31GripMenu = v31GripMenu;
R.v31GripPoints = v31GripPoints;
R.v31Menu = v31Menu;
R.v31ModePrompt = v31ModePrompt;
R.v31PointBase = v31PointBase;
R.v31RunCommandInput = v31RunCommandInput;
R.v31SetOsnapOverride = v31SetOsnapOverride;
R.v31UpdateDyn = v31UpdateDyn;

/* iCAD 3.1 | AutoCAD 2D Alignment
   This layer completes command-state behavior without changing the locked workspace geometry. */
const V31_VERSION = '3.1';
const V31_NAME = 'AutoCAD 2D Alignment';
const v31CommandHistory = [];
let v31CommandHistoryCursor = 0;
S.v31LastExecutableCommand = 'LINE';
S.v31MultipleCommand = null;
S.v31LastPoint = {
  x: 0,
  y: 0
};
let v31ActionBefore = null;
S.v31GripSession = null;
S.v31RightClickMode = 'SHORTCUT_MENU';
const v31SingleShotModes = new Set(['RECT', 'CIRCLE', 'DONUT', 'ELLIPSE', 'ELLIPSEARC', 'POLYGON', 'ARC', 'POINT', 'TEXT', 'MTEXT', 'TABLE', 'BOUNDARY', 'REGION', 'HATCH', 'GRADIENT', 'INSERT', 'BLOCK', 'IMAGE', 'IMAGEATTACH', 'WIPEOUT', 'DIMLINEAR', 'DIMALIGNED', 'DIMANGULAR', 'DIMRADIUS', 'DIMDIAMETER', 'LEADER']);
const v31Aliases = {
  L: 'LINE',
  XL: 'XLINE',
  PL: 'PLINE',
  POL: 'POLYGON',
  REC: 'RECT',
  RECTANGLE: 'RECT',
  A: 'ARC',
  C: 'CIRCLE',
  SPL: 'SPLINE',
  EL: 'ELLIPSE',
  PO: 'POINT',
  T: 'TEXT',
  MT: 'MTEXT',
  H: 'HATCH',
  BO: 'BOUNDARY',
  REG: 'REGION',
  E: 'ERASE',
  CO: 'COPY',
  CP: 'COPY',
  M: 'MOVE',
  MI: 'MIRROR',
  O: 'OFFSET',
  AR: 'ARRAY',
  RO: 'ROTATE',
  SC: 'SCALE',
  S: 'STRETCH',
  TR: 'TRIM',
  EX: 'EXTEND',
  BR: 'BREAK',
  J: 'JOIN',
  F: 'FILLET',
  CHA: 'CHAMFER',
  X: 'EXPLODE',
  DIV: 'DIVIDE',
  Z: 'ZOOMW',
  ZE: 'ZOOME',
  P: 'PAN',
  DI: 'MEASURE',
  DLI: 'DIMLINEAR',
  DAL: 'DIMALIGNED',
  DAN: 'DIMANGULAR',
  DRA: 'DIMRADIUS',
  DDI: 'DIMDIAMETER',
  LA: 'LAYER',
  B: 'BLOCK',
  I: 'INSERT',
  U: 'UNDO'
};
const v31Dyn = document.createElement('div');
v31Dyn.id = 'v31dyn';
v31Dyn.className = 'v31-dynprompt';
wrap.appendChild(v31Dyn);

function v31SetBrand() {
  document.title = `iCAD ${V31_VERSION} - ${V31_NAME}`;
  const t = document.querySelector('.doc-title');
  if (t) t.textContent = `iCAD ${V31_VERSION}　${V31_NAME}`;
  const b = document.querySelector('.badge');
  if (b) b.textContent = `${V31_VERSION}: ${V31_NAME}`;
  const p = cmdInput?.parentElement?.querySelector('span:last-child');
  if (p) p.textContent = '座標: x,y / @x,y / @距離<角度　指令: Enter / Space / 右鍵';
}

function v31LogPrompt(text) {
  note.textContent = text;
  return text
}

function v31ModePrompt() {
  if (S.v31GripSession) return `GRIP ${S.v31GripSession.mode}${S.v31GripSession.copy?' / COPY':''}: 指定點；Enter/Space 切換模式；右鍵選項`;
  const prompts = {
    SELECT: '選取物件或框選；Enter/Space 重複上一指令；右鍵快捷選單',
    LINE: S.basePoint ? 'LINE 指定下一點 [Undo]' : 'LINE 指定第一點',
    PLINE: S.polyPoints?.length ? 'PLINE 指定下一點 [Close/Undo]' : 'PLINE 指定起點',
    RECT: S.basePoint ? 'RECT 指定另一角點' : 'RECT 指定第一角點',
    CIRCLE: S.basePoint ? 'CIRCLE 指定半徑點' : 'CIRCLE 指定圓心',
    POLYGON: S.polygonCommandState.stage === 'SIDES' ? 'POLYGON 輸入邊數（最少 3）' : S.polygonCommandState.stage === 'CENTER' ? 'POLYGON 指定中心點' : S.polygonCommandState.stage === 'MODE' ? 'POLYGON 選擇 [Inscribed/Circumscribed]' : 'POLYGON 指定半徑',
    ARC: S.arcPoints?.length === 2 ? 'ARC 指定終點' : S.arcPoints?.length === 1 ? 'ARC 指定第二點' : 'ARC 指定起點',
    MOVE: S.opBase ? 'MOVE 指定第二點' : 'MOVE 選取物件 / 指定基準點',
    COPY: S.opBase ? 'COPY 指定第二點' : 'COPY 選取物件 / 指定基準點',
    ROTATE: S.opBase ? 'ROTATE 指定角度點' : 'ROTATE 選取物件 / 指定基準點',
    SCALE: S.opBase ? 'SCALE 指定比例點' : 'SCALE 選取物件 / 指定基準點',
    MIRROR: S.mirrorP1 ? 'MIRROR 指定鏡射線第二點' : 'MIRROR 選取物件 / 指定鏡射線第一點',
    OFFSET: S.offsetTarget !== null ? 'OFFSET 指定側邊或通過點' : 'OFFSET 選取物件 [Through]',
    TRIM: S.trimBoundary ? 'TRIM 選取要修剪的物件' : 'TRIM 選取切割邊 [All]',
    EXTEND: S.extendBoundary ? 'EXTEND 選取要延伸的物件' : 'EXTEND 選取邊界 [All]'
  };
  return prompts[S.mode] || `${S.mode}: 指定點或選項`;
}

function v31UpdateDyn() {
  const active = S.mode !== 'SELECT' || S.v31GripSession;
  v31Dyn.style.display = active ? 'block' : 'none';
  if (!active) return;
  v31Dyn.innerHTML = `<b>${S.mode}</b> ${R.v31ModePrompt().replace(/^\S+\s*/, '')}`;
  v31Dyn.style.left = Math.max(8, Math.min(S.W - 330, mouse.x + 16)) + 'px';
  v31Dyn.style.top = Math.max(8, Math.min(S.H - 42, mouse.y + 18)) + 'px';
  v31LogPrompt(R.v31ModePrompt());
}
wrap.addEventListener('mousemove', () => R.v31UpdateDyn());

const v31SetModeBase = __iCADModeSnapshot();
__iCADRegisterModeModule('v31SetModeBase', function (m, __nextMode) {
  const next = String(m || 'SELECT').toUpperCase();
  if (next !== 'SELECT' && !['PAN', 'ZOOMW'].includes(next)) S.v31LastExecutableCommand = next;
  const r = __nextMode(next);
  R.v31UpdateDyn();
  return r
});

function v31EndCommand(message = 'Command complete') {
  R.historyCommit();
  R.resetTransient();
  S.v31GripSession = null;
  S.modelGripDrag = null;
  const repeat = S.v31MultipleCommand;
  if (repeat) {
    v31SetModeBase(repeat);
    S.mode = repeat;
    S.v31LastExecutableCommand = repeat;
    log(`${message} · MULTIPLE ${repeat}`)
  } else {
    v31SetModeBase('SELECT');
    S.mode = 'SELECT';
    log(message)
  }
  R.draw();
  R.v31UpdateDyn();
}

function v31RepeatLast() {
  const c = S.v31LastExecutableCommand;
  if (!c || c === 'SELECT') {
    log('REPEAT: no previous command');
    return false
  }
  R.cmd(c);
  log('REPEAT ' + c);
  return true
}

function v31FinishCurrent(reason = 'complete') {
  if (S.v31GripSession) {
    v31CycleGripMode();
    return true
  }
  if (S.mode === 'SELECT') return v31RepeatLast();
  if (S.mode === 'ERASE') {
    const r = eraseActiveSelection('ERASE');
    R.v31EndCommand(r.erased ? `ERASE complete · ${r.erased} object(s)` : 'ERASE ended');
    return true
  }
  if (finishOpenDrawCommand(reason)) {
    R.v31EndCommand(`${S.mode} ${reason}`);
    return true
  }
  if (['MOVE', 'COPY', 'ROTATE', 'SCALE', 'STRETCH', 'ARRAY', 'ARRAYPOLAR', 'ALIGN'].includes(S.mode) && S.opBase) {
    S.opBase = null;
    S.ghost = null;
    R.v31EndCommand(`${S.mode} cancelled`);
    return true
  }
  if (S.mode === 'MIRROR' && S.mirrorP1) {
    S.mirrorP1 = null;
    S.ghost = null;
    R.v31EndCommand('MIRROR cancelled');
    return true
  }
  R.v31EndCommand(`${S.mode} ended`);
  return true
}

function v31PointBase() {
  if (S.v31GripSession) return cloneObj(S.v31GripSession.base);
  if (S.mirrorP1) return cloneObj(S.mirrorP1);
  if (S.opBase) return cloneObj(S.opBase);
  if (S.dimPoints?.length) return cloneObj(S.dimPoints[S.dimPoints.length - 1]);
  if (S.arcPoints?.length) return cloneObj(S.arcPoints[S.arcPoints.length - 1]);
  if (S.polyPoints?.length) return cloneObj(S.polyPoints[S.polyPoints.length - 1]);
  if (S.basePoint) return cloneObj(S.basePoint);
  return cloneObj(S.v31LastPoint || {
    x: 0,
    y: 0
  });
}

function v31ExpectsPoint() {
  if (S.v31GripSession) return true;
  {
    const ps = window.__iCAD_COMMAND_INTERACTION_V05__?.state?.session;
    if (ps?.command === 'POLYGON') return ['CENTER', 'RADIUS', 'EDGE_FIRST', 'EDGE_SECOND'].includes(ps.stage);
    if (S.mode === 'POLYGON') return ['CENTER', 'RADIUS', 'EDGE_FIRST', 'EDGE_SECOND'].includes(S.polygonCommandState.stage)
  }
  return new Set(['LINE', 'XLINE', 'PLINE', 'SPLINE', 'REVISION', 'SKETCH', 'RECT', 'CIRCLE', 'DONUT', 'ELLIPSE', 'ELLIPSEARC', 'ARC', 'POINT', 'TEXT', 'MTEXT', 'TABLE', 'IMAGE', 'IMAGEATTACH', 'WIPEOUT', 'MOVE', 'COPY', 'STRETCH', 'ROTATE', 'SCALE', 'MIRROR', 'ARRAY', 'ARRAYPOLAR', 'ALIGN', 'OFFSET', 'MEASURE', 'DIMLINEAR', 'DIMALIGNED', 'DIMANGULAR', 'LEADER', 'ZOOMCENTER', 'UCSORIGIN', 'UCSOBJECT']).has(S.mode);
}

/** @returns {any} */
function v31ParsePoint(text, base = R.v31PointBase(), cursorPoint = mouse.w) {
  let s = String(text || '').trim().replace(/\s+/g, '');
  if (!s) return null;
  let absoluteForced = false;
  if (s.startsWith('#')) {
    absoluteForced = true;
    s = s.slice(1)
  }
  let m = s.match(/^@?([+-]?(?:\d+(?:\.\d*)?|\.\d+))<([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/);
  if (m) {
    const d = Number(m[1]),
      a = Number(m[2]) * Math.PI / 180;
    if (!Number.isFinite(d) || !Number.isFinite(a)) return null;
    const q = typeof G.navRelativePolar === 'function' ? G.navRelativePolar(base, d, a) : {
      x: base.x + d * Math.cos(a),
      y: base.y + d * Math.sin(a)
    };
    return {
      ...q,
      format: 'relative-polar'
    }
  }
  m = s.match(/^(@)?([+-]?(?:\d+(?:\.\d*)?|\.\d+)),([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/);
  if (m) {
    const x = Number(m[2]),
      y = Number(m[3]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    if (m[1] && !absoluteForced) {
      const q = typeof G.navRelativeCartesian === 'function' ? G.navRelativeCartesian(base, x, y) : {
        x: base.x + x,
        y: base.y + y
      };
      return {
        ...q,
        format: 'relative-cartesian'
      }
    }
    const q = typeof G.navUcsToWorld === 'function' ? G.navUcsToWorld({
      x,
      y
    }) : {
      x,
      y
    };
    return {
      ...q,
      format: 'absolute-cartesian'
    }
  }
  m = s.match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/);
  if (m && v31ExpectsPoint() && (S.basePoint || S.opBase || S.mirrorP1 || S.polyPoints?.length || S.arcPoints?.length || S.v31GripSession || ['ZOOMCENTER', 'UCSORIGIN', 'UCSOBJECT'].includes(S.mode))) {
    const d = Number(m[1]);
    if (!Number.isFinite(d)) return null;
    let dx = cursorPoint.x - base.x,
      dy = cursorPoint.y - base.y,
      l = Math.hypot(dx, dy);
    if (l < 1e-9) {
      dx = 1;
      dy = 0;
      l = 1
    }
    return {
      x: base.x + dx / l * d,
      y: base.y + dy / l * d,
      format: 'direct-distance'
    }
  }
  return null;
}

function v31DispatchWorldPoint(p) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
  if (typeof G.navAcceptPoint === 'function' && G.navAcceptPoint(p)) return true;
  if (S.v31GripSession) {
    R.updateModelGripDrag(p);
    R.v31FinalizeGrip(false);
    S.v31LastPoint = {
      x: p.x,
      y: p.y
    };
    return true
  }
  const s = scr(p),
    save = {
      SNAP: S.flags.SNAP,
      OSNAP: S.flags.OSNAP,
      ORTHO: S.flags.ORTHO,
      POLAR: S.flags.POLAR
    };
  S.flags.SNAP = false;
  S.flags.OSNAP = false;
  S.flags.ORTHO = false;
  S.flags.POLAR = false;
  try {
    const beforeCount = S.objects.length,
      hadBase = !!S.basePoint;
    G.v310DispatchMouse('mousemove', s.x, s.y, 0, 0);
    G.v310DispatchMouse('mousedown', s.x, s.y, 0, 1);
    if (S.mode === 'LINE' && hadBase && S.objects.length > beforeCount) {
      S.basePoint = {
        x: p.x,
        y: p.y
      };
      S.temp = null;
      R.draw()
    }
    S.v31LastPoint = {
      x: p.x,
      y: p.y
    };
    return true
  } finally {
    Object.assign(S.flags, save);
    R.updateStatusToggles?.();
    R.v31UpdateDyn()
  }
}

function v31RunCommandInput(raw) {
  const text = String(raw || '').trim();
  if (S.draftingTransient.temporaryTrackingArmed && text) {
    const tp = v31ParsePoint(text);
    if (tp) return acceptTemporaryTrackingPoint(tp)
  }
  if (S.mode === 'POLYGON') {
    const handled = polygonHandleCommandInput(text);
    if (handled) return true
  }
  if (!text) {
    return R.v31FinishCurrent('Enter')
  }
  const p = v31ParsePoint(text);
  if (p && v31ExpectsPoint()) {
    log(`Point ${p.x.toFixed(4)},${p.y.toFixed(4)} (${p.format})`);
    return R.v31DispatchWorldPoint(p)
  }
  if (v31CommandHistory[v31CommandHistory.length - 1] !== text) {
    v31CommandHistory.push(text);
    if (v31CommandHistory.length > 5) v31CommandHistory.shift()
  }
  v31CommandHistoryCursor = v31CommandHistory.length;
  R.cmd(text);
  return true
}
cmdInput.addEventListener('keydown', e => {
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (v31CommandHistory.length) {
      v31CommandHistoryCursor = Math.max(0, v31CommandHistoryCursor - 1);
      cmdInput.value = v31CommandHistory[v31CommandHistoryCursor] || ''
    }
    return
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (v31CommandHistory.length) {
      v31CommandHistoryCursor = Math.min(v31CommandHistory.length, v31CommandHistoryCursor + 1);
      cmdInput.value = v31CommandHistoryCursor === v31CommandHistory.length ? '' : (v31CommandHistory[v31CommandHistoryCursor] || '')
    }
    return
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopImmediatePropagation();
    cmdInput.value = '';
    R.cancelActiveCommandToSelect('ESC: command cancelled');
    return
  }
  if (e.key === 'Enter' || (e.key === ' ' && !cmdInput.value.trim())) {
    e.preventDefault();
    e.stopImmediatePropagation();
    const t = cmdInput.value;
    cmdInput.value = '';
    if (t.trim() || S.mode === 'POLYGON') R.v31RunCommandInput(t);
    else v31RepeatLast();
    return
  }
}, true);

__iCADRegisterCommandModule('v31CmdBase', function (raw) {
  let text = String(raw || '').trim();
  if (!text) return;
  let parts = text.split(/\s+/),
    head = String(parts[0] || '').toUpperCase();
  if (head === 'MULTIPLE') {
    const c = String(parts[1] || '').toUpperCase();
    if (!c) {
      log('MULTIPLE: specify command');
      return
    }
    S.v31MultipleCommand = v31Aliases[c] || c;
    R.cmd(S.v31MultipleCommand);
    log('MULTIPLE ' + S.v31MultipleCommand + ' · Esc ends');
    return
  }
  if (['MULTIPLEOFF', 'ENDMULTIPLE'].includes(head)) {
    S.v31MultipleCommand = null;
    log('MULTIPLE off');
    return
  }
  if (['REPEAT', 'REPEATLAST'].includes(head)) {
    v31RepeatLast();
    return
  }
  if (head === 'TT') {
    beginTemporaryTrackingPoint();
    return
  }
  if (['V31QA', 'ALIGNMENTQA', 'AUTOCADALIGNQA'].includes(head)) {
    v31QaPanel();
    return
  }
  if (['COORDQA', 'COORDINATEQA'].includes(head)) {
    v31CoordinateQaPanel();
    return
  }
  if (['GRIP31QA', 'GRIPALIGNQA'].includes(head)) {
    v31GripQaPanel();
    return
  }
  if (head === 'GRIPMODE') {
    v31SetGripMode(String(parts[1] || 'STRETCH').toUpperCase());
    return
  }
  if (head === 'RIGHTCLICK') {
    const a = String(parts[1] || '').toUpperCase();
    if (['ENTER', 'SHORTCUT_MENU'].includes(a)) {
      S.v31RightClickMode = a;
      log('RIGHTCLICK ' + a)
    } else log('RIGHTCLICK: ENTER / SHORTCUT_MENU');
    return
  }
  const alias = v31Aliases[head];
  if (alias) {
    parts[0] = alias;
    text = parts.join(' ');
    head = alias
  }
  return __ICAD_CMD_PASS;
});

function v31ObjectSignature() {
  try {
    return JSON.stringify(S.objects)
  } catch (e) {
    return String(S.objects.length)
  }
}
wrap.addEventListener('mousedown', e => {
  if (e.button !== 0) return;
  if (S.v31GripSession && S.v31GripSession.hot) {
    R.cursor(e);
    R.updateModelGripDrag(mouse.w);
    R.v31FinalizeGrip(e.ctrlKey);
    e.preventDefault();
    e.stopImmediatePropagation();
    return
  }
  v31ActionBefore = {
    mode: S.mode,
    objects: S.objects.length,
    sig: v31ObjectSignature(),
    base: !!S.basePoint,
    arc: S.arcPoints?.length || 0,
    poly: S.polyPoints?.length || 0,
    selected: S.selected.size
  };
  if (S.mode === 'SELECT' && e.shiftKey) {
    R.cursor(e);
    const i = R.cyclePick(mouse.w);
    if (i > -1 && S.selected.has(i)) {
      rememberSelection();
      S.selected.delete(i);
      R.draw();
      log('Remove from selection: ' + (i + 1));
      e.preventDefault();
      e.stopImmediatePropagation();
      return
    }
  }
}, true);
wrap.addEventListener('mousedown', () => {
  const b = v31ActionBefore;
  v31ActionBefore = null;
  if (!b || b.mode !== S.mode || !v31SingleShotModes.has(S.mode)) return;
  const changed = S.objects.length !== b.objects || v31ObjectSignature() !== b.sig;
  const geometricDone = changed;
  if (geometricDone) R.v31EndCommand(`${b.mode} complete`);
});

__iCADInputRouter.register('legacy-key-9065', e => {
  if (e.target === cmdInput) return;
  // Editable/modal targets own Delete/Ctrl+A/Enter/Space/Esc; the property
  // combobox owns Enter/Space (opens its dropdown, ui/084).
  if (e.target?.closest?.('input, textarea, select, [contenteditable], [aria-modal="true"]')) return;
  if (['Enter', ' '].includes(e.key) && e.target?.closest?.('.u1-property-shell')) return;
  if (S.v31GripSession && ['Enter', ' '].includes(e.key)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    v31CycleGripMode();
    return
  }
  if (S.v31GripSession && e.key === 'Escape') {
    e.preventDefault();
    e.stopImmediatePropagation();
    R.v31CancelGrip();
    return
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && S.mode === 'SELECT') {
    e.preventDefault();
    e.stopImmediatePropagation();
    selectAllVisible();
    return
  }
  if (e.key === 'Delete' && S.selected.size && S.mode === 'SELECT') {
    e.preventDefault();
    e.stopImmediatePropagation();
    eraseActiveSelection('Erase Selection');
    return
  }
  if (!e.shiftKey && ['Enter', ' '].includes(e.key) && S.mode === 'SELECT') {
    e.preventDefault();
    e.stopImmediatePropagation();
    v31RepeatLast();
    return
  }
}, 'capture', 1000);

function v31GripPoints(o) {
  const pts = [];
  if (!o) return pts;
  if (window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)) return window.__iCAD_ANNOTATION_V01__.grips(o);
  const add = (p, kind, key, index, extra = {}) => {
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) pts.push({
      p: cloneObj(p),
      kind,
      key,
      index,
      ...extra
    })
  };
  const mid = (a, b) => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2
  });
  if (o.type === 'line') {
    add(o.a, 'vertex', 'a');
    add(mid(o.a, o.b), 'move');
    add(o.b, 'vertex', 'b')
  } else if (o.type === 'spline') {
    const key = String(o.splineMethod || o.method || 'FIT').toUpperCase() === 'CV' ? 'controlPoints' : 'fitPoints',
      a = o[key] || o.pts || [];
    a.forEach((p, i) => add(p, 'spline-control', key, i))
  } else if (['pline', 'polygon', 'revision', 'sketch', 'boundary', 'region', 'revcloud'].includes(o.type)) {
    const a = o.pts || [];
    a.forEach((p, i) => {
      add(p, 'vertex', 'pts', i);
      if (i < a.length - 1) add(mid(p, a[i + 1]), 'segment-mid', 'pts', i, {
        segment: i
      })
    })
  } else if (o.type === 'rect' || o.type === 'table' || o.type === 'image' || o.type === 'wipeout') {
    const b = R.bbox(o),
      tl = {
        x: b.minx,
        y: b.miny
      },
      tr = {
        x: b.maxx,
        y: b.miny
      },
      br = {
        x: b.maxx,
        y: b.maxy
      },
      bl = {
        x: b.minx,
        y: b.maxy
      };
    add(tl, 'rect-tl');
    add(mid(tl, tr), 'rect-top');
    add(tr, 'rect-tr');
    add(mid(tr, br), 'rect-right');
    add(br, 'rect-br');
    add(mid(br, bl), 'rect-bottom');
    add(bl, 'rect-bl');
    add(mid(bl, tl), 'rect-left');
    add(mid(tl, br), 'move')
  } else if (o.type === 'circle') {
    add(o.c, 'move', 'c');
    add({
      x: o.c.x + o.r,
      y: o.c.y
    }, 'radius');
    add({
      x: o.c.x,
      y: o.c.y + o.r
    }, 'radius');
    add({
      x: o.c.x - o.r,
      y: o.c.y
    }, 'radius');
    add({
      x: o.c.x,
      y: o.c.y - o.r
    }, 'radius')
  } else if (o.type === 'donut') {
    add(o.c, 'move', 'c');
    add({
      x: o.c.x + o.r1,
      y: o.c.y
    }, 'radius1');
    add({
      x: o.c.x + o.r2,
      y: o.c.y
    }, 'radius2')
  } else if (o.type === 'ellipse' || o.type === 'ellipsearc') {
    const G = window.__iCAD_CURVE_GEOMETRY_V05__;
    add(o.c, 'move', 'c');
    add(G?.ellipsePoint?.(o, 0) || {
      x: o.c.x + o.rx,
      y: o.c.y
    }, 'ellipse-rx');
    add(G?.ellipsePoint?.(o, Math.PI) || {
      x: o.c.x - o.rx,
      y: o.c.y
    }, 'ellipse-rx');
    add(G?.ellipsePoint?.(o, Math.PI / 2) || {
      x: o.c.x,
      y: o.c.y + o.ry
    }, 'ellipse-ry');
    add(G?.ellipsePoint?.(o, Math.PI * 1.5) || {
      x: o.c.x,
      y: o.c.y - o.ry
    }, 'ellipse-ry');
    if (o.type === 'ellipsearc') {
      add(G?.ellipsePoint?.(o, o.start) || null, 'ellipsearc-start');
      add(G?.ellipsePoint?.(o, o.end) || null, 'ellipsearc-end')
    }
  } else if (o.type === 'arc') {
    const ad = arcData(o);
    if (ad) {
      add(ad.c, 'move-center', 'c');
      add(o.a, 'arc-start', 'a');
      const am = ad.ccw ? ad.aa + (((ad.ba - ad.aa + Math.PI * 2) % (Math.PI * 2)) / 2) : ad.aa - (((ad.aa - ad.ba + Math.PI * 2) % (Math.PI * 2)) / 2);
      add({
        x: ad.c.x + Math.cos(am) * ad.r,
        y: ad.c.y + Math.sin(am) * ad.r
      }, 'arc-mid', 'm');
      add(o.b, 'arc-end', 'b')
    } else {
      add(o.a, 'vertex', 'a');
      add(o.m, 'vertex', 'm');
      add(o.b, 'vertex', 'b')
    }
  } else if (['text', 'mtext', 'point', 'block'].includes(o.type)) {
    add(o.p, 'move', 'p')
  } else if (o.type === 'dimension') {
    ['a', 'b', 'p', 'c', 'v'].forEach(k => add(o[k], 'vertex', k));
    add(o.textPosition, 'dimension-text', 'textPosition')
  } else if (o.type === 'leader') {
    add(o.a, 'vertex', 'a');
    add(o.b, 'vertex', 'b')
  } else if (o.type === 'centermark') {
    add(o.c, 'move', 'c')
  }
  return pts;
}
R.layoutObjectGripPoints = R.v31GripPoints;

function v31SameGrip(a, b) {
  return !!a && !!b && a.index === b.index && a.grip.kind === b.grip.kind && a.grip.key === b.grip.key && a.grip.index === b.grip.index
}
R.drawGrips = function () {
  document.querySelectorAll('.grip').forEach(x => x.remove());
  if (!S.gripSettings.model) return;
  for (const i of S.selected) {
    const o = S.objects[i];
    if (!o || !R.isObjectVisible(o)) continue;
    for (const g of R.v31GripPoints(o)) {
      const s = scr(g.p),
        d = document.createElement('div');
      d.className = 'grip' + (g.kind === 'segment-mid' ? ' segment' : '');
      if (S.v31GripSession && v31SameGrip({
          index: i,
          grip: g
        }, {
          index: S.v31GripSession.index,
          grip: S.v31GripSession.grip
        })) d.classList.add('hot');
      d.style.left = s.x + 'px';
      d.style.top = s.y + 'px';
      d.dataset.kind = g.kind || '';
      wrap.appendChild(d);
      d.style.display = 'block'
    }
  }
};

function v31StretchGripObject(original, g, p, start) {
  let o = cloneObj(original),
    dx = p.x - start.x,
    dy = p.y - start.y;
  if (window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)) return window.__iCAD_ANNOTATION_V01__.gripEdit(o, g, p, start);
  if (g.kind === 'move' || g.kind === 'move-center') {
    R.moveObj(o, dx, dy)
  } else if (['vertex', 'arc-start', 'arc-mid', 'arc-end', 'spline-control', 'dimension-text'].includes(g.kind) && g.key) {
    if (Array.isArray(o[g.key]) && Number.isFinite(g.index)) o[g.key][g.index] = cloneObj(p);
    else if (g.key === 'pts' && o.pts && Number.isFinite(g.index)) o.pts[g.index] = cloneObj(p);
    else if (g.key === 'textPosition' || o[g.key]) o[g.key] = cloneObj(p);
    if (o.type === 'spline') {
      const G = window.__iCAD_CURVE_GEOMETRY_V05__;
      o.pts = G?.sample?.(o, 160) || o.pts
    }
  } else if (g.kind === 'segment-mid' && o.pts && Number.isFinite(g.segment)) {
    o.pts[g.segment] = {
      x: o.pts[g.segment].x + dx,
      y: o.pts[g.segment].y + dy
    };
    o.pts[g.segment + 1] = {
      x: o.pts[g.segment + 1].x + dx,
      y: o.pts[g.segment + 1].y + dy
    }
  } else if (String(g.kind).startsWith('rect-')) {
    const b = R.bbox(original);
    let minx = b.minx,
      miny = b.miny,
      maxx = b.maxx,
      maxy = b.maxy;
    if (g.kind.includes('left') || g.kind === 'rect-tl' || g.kind === 'rect-bl') minx = p.x;
    if (g.kind.includes('right') || g.kind === 'rect-tr' || g.kind === 'rect-br') maxx = p.x;
    if (g.kind.includes('top') || g.kind === 'rect-tl' || g.kind === 'rect-tr') miny = p.y;
    if (g.kind.includes('bottom') || g.kind === 'rect-bl' || g.kind === 'rect-br') maxy = p.y;
    o.a = {
      x: minx,
      y: miny
    };
    o.b = {
      x: maxx,
      y: maxy
    }
  } else if (g.kind === 'radius') o.r = Math.max(.0001, dist(o.c, p));
  else if (g.kind === 'radius1') o.r1 = Math.max(.0001, dist(o.c, p));
  else if (g.kind === 'radius2') o.r2 = Math.max(.0001, dist(o.c, p));
  else if (g.kind === 'ellipse-rx' || g.kind === 'ellipse-ry') {
    const G = window.__iCAD_CURVE_GEOMETRY_V05__,
      q = G?.rot?.(p, o.c, -(Number(o.rotation) || 0)) || p;
    if (g.kind === 'ellipse-rx') o.rx = Math.max(.0001, Math.abs(q.x - o.c.x));
    else o.ry = Math.max(.0001, Math.abs(q.y - o.c.y))
  } else if (g.kind === 'ellipsearc-start' || g.kind === 'ellipsearc-end') {
    const G = window.__iCAD_CURVE_GEOMETRY_V05__,
      t = G?.ellipseParam?.(o, p);
    if (Number.isFinite(t)) o[g.kind === 'ellipsearc-start' ? 'start' : 'end'] = t;
  }
  if (o.type === 'dimension' && window.__iCAD_DIMENSION_V01__?.gripEditObject && g.key) window.__iCAD_DIMENSION_V01__.gripEditObject(o, g.key, p);
  return o;
}
R.startModelGripDrag = function (hit, p) {
  historyPrepare('Grip Edit');
  const originals = new Map();
  for (const i of S.selected)
    if (S.objects[i]) originals.set(i, cloneObj(S.objects[i]));
  if (!originals.has(hit.index)) originals.set(hit.index, cloneObj(S.objects[hit.index]));
  const def = ['move', 'move-center'].includes(hit.grip.kind) ? 'MOVE' : 'STRETCH';
  S.v31GripSession = {
    index: hit.index,
    grip: cloneObj(hit.grip),
    base: cloneObj(hit.grip.p),
    start: cloneObj(p),
    mode: def,
    originals,
    current: new Map(),
    hot: true,
    moved: false,
    copy: false
  };
  S.modelGripDrag = {
    index: hit.index,
    grip: hit.grip,
    start: cloneObj(p),
    original: cloneObj(S.objects[hit.index])
  };
  R.draw();
  log(`GRIP ${def}: Enter/Space cycles Move/Rotate/Scale/Mirror; right-click options`);
  R.v31UpdateDyn();
};

function v31RestoreGripOriginals() {
  if (!S.v31GripSession) return;
  for (const [i, o] of S.v31GripSession.originals) S.objects[i] = cloneObj(o)
}
R.updateModelGripDrag = function (p) {
  const s = S.v31GripSession;
  if (!s) return;
  const dx = p.x - s.base.x,
    dy = p.y - s.base.y;
  s.moved = s.moved || Math.hypot(p.x - s.start.x, p.y - s.start.y) > 2 / Math.max(.001, S.view.s);
  v31RestoreGripOriginals();
  s.current.clear();
  const ids = [...s.originals.keys()];
  if (s.mode === 'STRETCH') {
    const o = v31StretchGripObject(s.originals.get(s.index), s.grip, p, s.base);
    S.objects[s.index] = o;
    s.current.set(s.index, cloneObj(o))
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
  R.v31UpdateDyn();
};

function v31SetGripMode(m) {
  if (!S.v31GripSession) {
    log('GRIPMODE: activate a grip first');
    return
  }
  const a = ['STRETCH', 'MOVE', 'ROTATE', 'SCALE', 'MIRROR'];
  if (!a.includes(m)) {
    log('GRIPMODE: STRETCH / MOVE / ROTATE / SCALE / MIRROR');
    return
  }
  v31RestoreGripOriginals();
  S.v31GripSession.mode = m;
  S.v31GripSession.moved = false;
  S.modelGripDrag = {
    index: S.v31GripSession.index,
    grip: S.v31GripSession.grip,
    start: cloneObj(S.v31GripSession.base),
    original: cloneObj(S.objects[S.v31GripSession.index])
  };
  R.draw();
  log('GRIP ' + m);
  R.v31UpdateDyn()
}

function v31CycleGripMode() {
  if (!S.v31GripSession) return false;
  const a = ['STRETCH', 'MOVE', 'ROTATE', 'SCALE', 'MIRROR'];
  v31SetGripMode(a[(a.indexOf(S.v31GripSession.mode) + 1) % a.length]);
  return true
}

function v31FinalizeGrip(forceCopy = false) {
  const s = S.v31GripSession;
  if (!s) return;
  const copy = forceCopy || s.copy;
  if (copy) {
    const transformed = [...s.current.values()].map(cloneObj);
    v31RestoreGripOriginals();
    const first = S.objects.length;
    S.objects.push(...transformed);
    S.selected.clear();
    for (let i = first; i < S.objects.length; i++) S.selected.add(i)
  }
  R.historyCommit();
  S.v31GripSession = null;
  S.modelGripDrag = null;
  R.draw();
  log('GRIP edit complete' + (copy ? ' / Copy' : ''));
  R.v31UpdateDyn();
}

function v31CancelGrip() {
  if (!S.v31GripSession) return;
  historyRollback();
  S.v31GripSession = null;
  S.modelGripDrag = null;
  R.draw();
  log('GRIP edit cancelled');
  R.v31UpdateDyn()
}
window.addEventListener('mouseup', () => {
  if (!S.v31GripSession) return;
  if (S.v31GripSession.moved) {
    R.v31FinalizeGrip(false)
  } else {
    S.modelGripDrag = {
      index: S.v31GripSession.index,
      grip: S.v31GripSession.grip,
      start: cloneObj(S.v31GripSession.base),
      original: cloneObj(S.objects[S.v31GripSession.index])
    };
    R.draw()
  }
});

function v31Menu(items, title, x, y) {
  closeMenuPopup();
  menuPopup.innerHTML = '';
  menuPopup.classList.remove('help');
  const h = document.createElement('div');
  h.className = 'menu-title';
  h.textContent = title;
  menuPopup.appendChild(h);
  for (const item of items) {
    if (item === '-') {
      const d = document.createElement('div');
      d.className = 'divider';
      menuPopup.appendChild(d);
      continue
    }
    const b = document.createElement('button');
    const label = document.createElement('span');
    label.textContent = item.label;
    label.className = item.checked === true ? 'checked' : item.checked === false ? 'unchecked' : '';
    b.appendChild(label);
    if (item.hint) {
      const q = document.createElement('span');
      q.className = 'cmdhint';
      q.textContent = item.hint;
      b.appendChild(q)
    }
    if (item.disabled) b.classList.add('disabled');
    else b.onclick = () => {
      closeMenuPopup();
      item.action?.()
    };
    menuPopup.appendChild(b)
  }
  menuPopup.style.display = 'block';
  menuPopup.style.left = '0px';
  menuPopup.style.top = '0px';
  const mw = menuPopup.offsetWidth || 240,
    mh = menuPopup.offsetHeight || 260;
  menuPopup.style.left = Math.max(4, Math.min(x, innerWidth - mw - 6)) + 'px';
  menuPopup.style.top = Math.max(4, Math.min(y, innerHeight - mh - 6)) + 'px';
}

function v31GripMenu(x, y) {
  const modes = ['STRETCH', 'MOVE', 'ROTATE', 'SCALE', 'MIRROR'].map(m => ({
    label: m,
    checked: S.v31GripSession.mode === m,
    action: () => v31SetGripMode(m)
  }));
  R.v31Menu([...modes, '-', {
    label: 'Copy',
    checked: S.v31GripSession.copy,
    action: () => {
      S.v31GripSession.copy = !S.v31GripSession.copy;
      log('GRIP Copy ' + (S.v31GripSession.copy ? 'ON' : 'OFF'))
    }
  }, {
    label: 'Base Point',
    hint: 'use current hot grip',
    disabled: true
  }, '-', {
    label: 'Complete',
    action: () => R.v31FinalizeGrip(false)
  }, {
    label: 'Cancel',
    action: R.v31CancelGrip
  }], 'Grip Edit', x, y)
}

function v31SetOsnapOverride(c) {
  if (c === 'NON') {
    S.flags.OSNAP = false;
    S.osnapMode = 'PERSISTENT';
    log('OSNAP override: None')
  } else {
    S.flags.OSNAP = true;
    S.osnapMode = c;
    log('OSNAP override: ' + c)
  }
  R.updateStatusToggles()
}

function v31OsnapOverrideMenu(x, y) {
  const entries = [
    ['Endpoint', 'ENDPOINT'],
    ['Midpoint', 'MIDPOINT'],
    ['Center', 'CENTER'],
    ['Geometric Center', 'GEOCENTER'],
    ['Node', 'NODE'],
    ['Quadrant', 'QUADRANT'],
    ['Intersection', 'INTERSECTION'],
    ['Apparent Intersection', 'APPINT'],
    ['Extension', 'EXTENSION'],
    ['Insertion', 'INSERTSNAP'],
    ['Perpendicular', 'PERP'],
    ['Tangent', 'TANGENT'],
    ['Nearest', 'NEAREST'],
    ['Parallel', 'PARALLEL'],
    ['From', 'FROM'],
    ['None', 'NON']
  ];
  R.v31Menu(entries.map(([label, c]) => ({
    label,
    action: () => ['FROM', 'NON'].includes(c) ? R.cmd(c) : R.v31SetOsnapOverride(c)
  })), 'Object Snap Override', x, y)
}

function v31ContextItems() {
  if (S.v31GripSession) return [];
  if (S.mode !== 'SELECT') {
    const a = /** @type {any[]} */ ([{
      label: 'Enter / Finish',
      hint: 'Enter',
      action: () => R.v31FinishCurrent('right-click')
    }, {
      label: 'Cancel',
      hint: 'Esc',
      action: () => R.cancelActiveCommandToSelect('Cancel')
    }, '-']);
    if (['PLINE', 'SPLINE', 'REVISION', 'SKETCH'].includes(S.mode)) a.push({
      label: 'Close',
      hint: 'C',
      action: () => {
        closePolylineFromCommand();
        R.v31EndCommand(S.mode + ' closed')
      }
    });
    if (['LINE', 'PLINE', 'SPLINE', 'REVISION', 'SKETCH'].includes(S.mode)) a.push({
      label: 'Undo last point',
      hint: 'U',
      action: undoOpenDrawVertex
    });
    if (S.mode === 'OFFSET') a.push({
      label: 'Through',
      hint: 'T',
      action: () => R.cmd('T')
    });
    if (S.mode === 'TRIM') a.push({
      label: 'All cutting edges',
      hint: 'ALL',
      action: () => R.cmd('TRIM ALL')
    });
    if (S.mode === 'EXTEND') a.push({
      label: 'All boundary edges',
      hint: 'ALL',
      action: () => R.cmd('EXTEND ALL')
    });
    a.push('-', {
      label: 'Multiple',
      checked: S.v31MultipleCommand === S.mode,
      action: () => {
        S.v31MultipleCommand = S.v31MultipleCommand === S.mode ? null : S.mode;
        log('MULTIPLE ' + (S.v31MultipleCommand || 'OFF'))
      }
    });
    return a;
  }
  if (S.selected.size) return [{
    label: 'Move',
    action: () => R.setMode('MOVE')
  }, {
    label: 'Copy',
    action: () => R.setMode('COPY')
  }, {
    label: 'Rotate',
    action: () => R.setMode('ROTATE')
  }, {
    label: 'Scale',
    action: () => R.setMode('SCALE')
  }, {
    label: 'Mirror',
    action: () => R.setMode('MIRROR')
  }, '-', {
    label: 'Erase',
    hint: 'Del',
    action: () => {
      historyPrepare('Erase Selection');
      S.objects = S.objects.filter((o, i) => !S.selected.has(i) || R.isObjectLocked(o));
      S.selected.clear();
      R.historyCommit();
      R.draw()
    }
  }, {
    label: 'Quick Properties',
    action: () => R.cmd('QPROP')
  }, '-', {
    label: 'Repeat ' + S.v31LastExecutableCommand,
    action: v31RepeatLast
  }, {
    label: 'Deselect All',
    action: selectNone
  }];
  return [{
    label: 'Repeat ' + S.v31LastExecutableCommand,
    hint: 'Enter',
    action: v31RepeatLast
  }, {
    label: 'Recent Input',
    disabled: true
  }, '-', {
    label: 'Pan',
    action: () => R.setMode('PAN')
  }, {
    label: 'Zoom Extents',
    action: zoomExtents
  }, '-', {
    label: 'Undo',
    action: R.cadUndo
  }, {
    label: 'Redo',
    action: R.cadRedo
  }, {
    label: 'Select All',
    hint: 'Ctrl+A',
    action: selectAllVisible
  }];
}
wrap.addEventListener('contextmenu', e => {
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.shiftKey) {
    v31OsnapOverrideMenu(e.clientX, e.clientY);
    return
  }
  if (S.v31RightClickMode === 'ENTER' && S.mode !== 'SELECT') {
    R.v31FinishCurrent('right-click');
    return
  }
  if (S.v31GripSession) {
    R.v31GripMenu(e.clientX, e.clientY);
    return
  }
  R.v31Menu(R.v31ContextItems(), S.mode === 'SELECT' ? (S.selected.size ? '編輯選取' : '繪圖區') : `${S.mode} 選項`, e.clientX, e.clientY)
}, true);

function v31CoordinateQaData() {
  const b = {
    x: 10,
    y: 20
  };
  const tests = /** @type {any[]} */ ([
    ['100,50', {
      x: 100,
      y: 50
    }],
    ['#3,4', {
      x: 3,
      y: 4
    }],
    ['@5,-2', {
      x: 15,
      y: 18
    }],
    ['@10<0', {
      x: 20,
      y: 20
    }],
    ['@10<90', {
      x: 10,
      y: 30
    }]
  ]);
  return tests.map(([input, expect]) => {
    const p = /** @type {any} */ (v31ParsePoint(input, b, {
      x: 20,
      y: 20
    }));
    return {
      input,
      pass: !!p && Math.abs(p.x - expect.x) < 1e-7 && Math.abs(p.y - expect.y) < 1e-7,
      result: p
    }
  })
}

function v31GripQaData() {
  const rows = [{
    type: 'line',
    o: {
      type: 'line',
      a: {
        x: 0,
        y: 0
      },
      b: {
        x: 10,
        y: 0
      }
    },
    expected: 3
  }, {
    type: 'rect',
    o: {
      type: 'rect',
      a: {
        x: 0,
        y: 0
      },
      b: {
        x: 10,
        y: 8
      }
    },
    expected: 9
  }, {
    type: 'circle',
    o: {
      type: 'circle',
      c: {
        x: 0,
        y: 0
      },
      r: 10
    },
    expected: 5
  }, {
    type: 'ellipse',
    o: {
      type: 'ellipse',
      c: {
        x: 0,
        y: 0
      },
      rx: 10,
      ry: 5
    },
    expected: 5
  }, {
    type: 'pline',
    o: {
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
    },
    expected: 5
  }];
  return rows.map(r => ({
    ...r,
    count: R.v31GripPoints(r.o).length,
    pass: R.v31GripPoints(r.o).length === r.expected
  }))
}

function v31LifecycleProbe() {
  const st = R.historyState(),
    u = S.undoStack.slice(),
    r = S.redoStack.slice(),
    pend = S.historyPending;
  let out = {
    pass: false
  };
  try {
    S.objects = [];
    S.selected.clear();
    S.historyPending = null;
    R.setMode('RECT');
    R.v31DispatchWorldPoint({
      x: 0,
      y: 0
    });
    R.v31DispatchWorldPoint({
      x: 20,
      y: 10
    });
    const rectDone = S.objects.length === 1 && S.mode === 'SELECT';
    R.setMode('LINE');
    R.v31DispatchWorldPoint({
      x: 0,
      y: 0
    });
    R.v31DispatchWorldPoint({
      x: 10,
      y: 0
    });
    R.v31DispatchWorldPoint({
      x: 20,
      y: 0
    });
    const lineCount = S.objects.filter(o => o.type === 'line').length;
    R.v31FinishCurrent('QA');
    const lineDone = S.mode === 'SELECT';
    out = {
      pass: rectDone && lineCount === 2 && lineDone,
      rectDone,
      lineCount,
      lineDone
    }
  } catch (e) {
    out = {
      pass: false,
      error: e.message
    }
  } finally {
    G.v310RestoreProbeState(st, u, r, pend)
  }
  return out
}

function v31CoordinateDrawingProbe() {
  const st = R.historyState(),
    u = S.undoStack.slice(),
    r = S.redoStack.slice(),
    pend = S.historyPending;
  let out = {
    pass: false
  };
  try {
    S.objects = [];
    S.selected.clear();
    R.setMode('LINE');
    R.v31RunCommandInput('10,10');
    R.v31RunCommandInput('@40,0');
    R.v31RunCommandInput('@20<90');
    R.v31FinishCurrent('QA');
    const ls = S.objects.filter(o => o.type === 'line');
    out = {
      pass: ls.length === 2 && Math.abs(ls[0].a.x - 10) < 1e-6 && Math.abs(ls[0].b.x - 50) < 1e-6 && Math.abs(ls[1].b.y - 30) < 1e-6,
      count: ls.length,
      objects: ls
    }
  } catch (e) {
    out = {
      pass: false,
      error: e.message
    }
  } finally {
    G.v310RestoreProbeState(st, u, r, pend)
  }
  return out
}

function v31GripOperationProbe() {
  const st = R.historyState(),
    u = S.undoStack.slice(),
    r = S.redoStack.slice(),
    pend = S.historyPending;
  let out = {
    pass: false
  };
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
    S.historyPending = null;
    S.undoStack = [];
    S.redoStack = [];
    R.setMode('SELECT');
    const grips = R.v31GripPoints(S.objects[0]),
      mid = grips.find(g => g.kind === 'move'),
      end = grips.find(g => g.key === 'b');
    R.startModelGripDrag({
      index: 0,
      grip: mid
    }, mid.p);
    v31SetGripMode('MOVE');
    R.updateModelGripDrag({
      x: 15,
      y: 5
    });
    R.v31FinalizeGrip(false);
    const moved = Math.abs(S.objects[0].a.x - 10) < 1e-6 && Math.abs(S.objects[0].a.y - 5) < 1e-6 && Math.abs(S.objects[0].b.x - 20) < 1e-6;
    R.cadUndo();
    const undoOk = Math.abs(S.objects[0].a.x) < 1e-6 && Math.abs(S.objects[0].b.x - 10) < 1e-6;
    R.cadRedo();
    const redoOk = Math.abs(S.objects[0].a.x - 10) < 1e-6;
    S.selected = new Set([0]);
    const eg = R.v31GripPoints(S.objects[0]).find(g => g.key === 'b');
    R.startModelGripDrag({
      index: 0,
      grip: eg
    }, eg.p);
    v31SetGripMode('STRETCH');
    R.updateModelGripDrag({
      x: 30,
      y: 5
    });
    R.v31FinalizeGrip(false);
    const stretchOk = Math.abs(S.objects[0].b.x - 30) < 1e-6 && Math.abs(S.objects[0].b.y - 5) < 1e-6;
    out = {
      pass: moved && undoOk && redoOk && stretchOk,
      moved,
      undoOk,
      redoOk,
      stretchOk,
      historyDepth: S.undoStack.length,
      modes: ['STRETCH', 'MOVE', 'ROTATE', 'SCALE', 'MIRROR']
    };
  } catch (e) {
    out = {
      pass: false,
      error: e.message
    }
  } finally {
    G.v310RestoreProbeState(st, u, r, pend);
    S.v31GripSession = null;
    S.modelGripDrag = null
  }
  return out
}

function v31MultipleRepeatProbe() {
  const st = R.historyState(),
    u = S.undoStack.slice(),
    r = S.redoStack.slice(),
    pend = S.historyPending,
    oldLast = S.v31LastExecutableCommand,
    oldMulti = S.v31MultipleCommand;
  let out = {
    pass: false
  };
  try {
    S.objects = [];
    S.selected.clear();
    S.v31LastExecutableCommand = 'RECT';
    R.setMode('SELECT');
    v31RepeatLast();
    const repeatMode = S.mode === 'RECT';
    S.v31MultipleCommand = 'RECT';
    R.v31DispatchWorldPoint({
      x: 0,
      y: 0
    });
    R.v31DispatchWorldPoint({
      x: 10,
      y: 10
    });
    const first = S.objects.length === 1 && S.mode === 'RECT';
    R.v31DispatchWorldPoint({
      x: 20,
      y: 20
    });
    R.v31DispatchWorldPoint({
      x: 30,
      y: 30
    });
    const second = S.objects.length === 2 && S.mode === 'RECT';
    out = {
      pass: repeatMode && first && second,
      repeatMode,
      first,
      second,
      count: S.objects.length
    }
  } catch (e) {
    out = {
      pass: false,
      error: e.message
    }
  } finally {
    S.v31LastExecutableCommand = oldLast;
    S.v31MultipleCommand = oldMulti;
    G.v310RestoreProbeState(st, u, r, pend)
  }
  return out
}

function v31ContextMenuProbe() {
  const previous = menuPopup.innerHTML;
  let out = {
    pass: false
  };
  try {
    S.selected.clear();
    R.setMode('SELECT');
    R.v31Menu(R.v31ContextItems(), '繪圖區', 10, 10);
    const idle = menuPopup.style.display === 'block' && menuPopup.textContent.includes('重複') && menuPopup.textContent.includes('平移');
    closeMenuPopup();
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
    R.v31Menu(R.v31ContextItems(), '編輯選取', 10, 10);
    const edit = menuPopup.textContent.includes('移動') && menuPopup.textContent.includes('快速性質');
    closeMenuPopup();
    R.setMode('PLINE');
    S.polyPoints = [{
      x: 0,
      y: 0
    }, {
      x: 10,
      y: 0
    }];
    R.v31Menu(R.v31ContextItems(), 'PLINE 選項', 10, 10);
    const command = menuPopup.textContent.includes('閉合') && menuPopup.textContent.includes('復原上一點');
    closeMenuPopup();
    out = {
      pass: idle && edit && command,
      idle,
      edit,
      command
    }
  } catch (e) {
    out = {
      pass: false,
      error: e.message
    }
  } finally {
    closeMenuPopup();
    S.polyPoints = null;
    S.basePoint = null;
    R.setMode('SELECT')
  }
  return out
}

function v31SelectionStateProbe() {
  const st = R.historyState(),
    u = S.undoStack.slice(),
    r = S.redoStack.slice(),
    pend = S.historyPending;
  let out = {
    pass: false
  };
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
    }), R.applyDefaults({
      type: 'circle',
      c: {
        x: 20,
        y: 20
      },
      r: 5
    })];
    S.selected = new Set([0]);
    rememberSelection();
    S.selected = new Set([1]);
    selectPreviousSet();
    const previous = S.selected.size === 1 && S.selected.has(0);
    selectLastObject();
    const last = S.selected.size === 1 && S.selected.has(1);
    selectAllVisible();
    const all = S.selected.size === 2;
    out = {
      pass: previous && last && all,
      previous,
      last,
      all
    }
  } catch (e) {
    out = {
      pass: false,
      error: e.message
    }
  } finally {
    G.v310RestoreProbeState(st, u, r, pend)
  }
  return out
}

function v31RunQa() {
  const coord = v31CoordinateQaData(),
    grips = v31GripQaData(),
    lifecycle = v31LifecycleProbe(),
    coordinateDrawing = v31CoordinateDrawingProbe(),
    gripOperation = v31GripOperationProbe(),
    multipleRepeat = v31MultipleRepeatProbe(),
    contextMenu = v31ContextMenuProbe(),
    selectionState = v31SelectionStateProbe(),
    base = window.__iCAD_V310_QA__?.runAll?.() || null;
  const ui = {
    leftRail: document.getElementById('leftTools')?.getBoundingClientRect().width || 0,
    rightRail: document.getElementById('rightTools')?.getBoundingClientRect().width || 0,
    button: document.querySelector('.tool')?.getBoundingClientRect().width || 0,
    topToolbar: document.getElementById('topbar')?.getBoundingClientRect().height || 0,
    toolbarCell: 23
  };
  const autoPass = [coord.every(x => x.pass), grips.every(x => x.pass), lifecycle.pass, coordinateDrawing.pass, gripOperation.pass, multipleRepeat.pass, contextMenu.pass, selectionState.pass, base?.status === 'PASS_AUTOMATED', Math.round(ui.leftRail) === 57, Math.round(ui.rightRail) === 57, Math.round(ui.button) === 21, Math.round(ui.topToolbar) === 29].every(Boolean);
  const report = {
    version: 'iCAD 3.1',
    name: V31_NAME,
    status: autoPass ? 'PASS_AUTOMATED_PARTIAL_SCOPE' : 'PARTIAL_PASS',
    coordinateParser: coord,
    coordinateDrawing,
    lifecycle,
    grips,
    gripOperation,
    multipleRepeat,
    contextMenu,
    selectionState,
    contextMenus: {
      default: true,
      edit: true,
      command: true,
      grip: true,
      shiftRightClickOsnap: true
    },
    commandSystem: {
      aliases: Object.keys(v31Aliases).length,
      history: true,
      enterRepeat: true,
      spaceRepeat: true,
      multiple: true,
      singleShotCompletion: true
    },
    gripModes: ['STRETCH', 'MOVE', 'ROTATE', 'SCALE', 'MIRROR'],
    baseRegression: base,
    ui,
    timestamp: new Date().toISOString()
  };
  window.__iCAD_V31_LAST_REPORT__ = report;
  return report
}

function v31QaPanel() {
  const r = v31RunQa();
  showHelpPanel('iCAD 3.1 AutoCAD 2D Alignment QA', [{
    heading: 'Status',
    lines: [`Automated scope: ${r.status}`, `Coordinate parser: ${r.coordinateParser.filter(x=>x.pass).length}/${r.coordinateParser.length}`, `Coordinate drawing: ${r.coordinateDrawing.pass?'PASS':'FAIL'}`, `Command lifecycle: ${r.lifecycle.pass?'PASS':'FAIL'}`, `Grip geometry: ${r.grips.filter(x=>x.pass).length}/${r.grips.length}`]
  }, {
    heading: 'Aligned Hidden Behaviors',
    lines: ['Absolute / relative Cartesian / relative polar / direct-distance input', 'Enter and Space repeat last command while idle', 'Single-shot draw commands return to Select after completion', 'MULTIPLE explicitly repeats a single-shot command', 'Command input history with Up / Down', 'Context menus for default, selection, command and active grip states', 'Shift + right-click Object Snap override menu', 'Grip modes: Stretch / Move / Rotate / Scale / Mirror', 'Shift-click removes from selection; Ctrl+A selects all; Delete erases selection', 'ESC transaction rollback remains active']
  }, {
    heading: 'Boundary',
    lines: ['Automated PASS is limited to implemented 2D alignment scope.', 'Full vendor parity, every entity-specific multifunction grip and manual feel testing remain separate evidence.']
  }]);
  log('V31QA ' + r.status)
}

function v31CoordinateQaPanel() {
  const r = v31CoordinateQaData();
  showHelpPanel('iCAD 3.1 Coordinate Input QA', [{
    heading: 'Formats',
    lines: ['Absolute: 100,50 or #100,50', 'Relative Cartesian: @20,-5', 'Relative Polar: @50<30', 'Direct distance: enter a number after the first point']
  }, {
    heading: 'Parser',
    lines: r.map(x => `${x.input}: ${x.pass?'PASS':'FAIL'} → ${x.result?x.result.x.toFixed(3)+','+x.result.y.toFixed(3):'invalid'}`)
  }]);
  log('COORDQA ' + r.filter(x => x.pass).length + '/' + r.length)
}

function v31GripQaPanel() {
  const r = v31GripQaData();
  showHelpPanel('iCAD 3.1 Grip Alignment QA', [{
    heading: 'Grip Counts',
    lines: r.map(x => `${x.type}: ${x.count}/${x.expected} ${x.pass?'PASS':'FAIL'}`)
  }, {
    heading: 'Operation',
    lines: ['Click a blue grip to make it hot.', 'Enter or Space cycles Stretch → Move → Rotate → Scale → Mirror.', 'Right-click a hot grip opens all modes and Copy.', 'Click a destination point to complete; Esc rolls back.']
  }]);
  log('GRIP31QA ' + r.filter(x => x.pass).length + '/' + r.length)
}

window.__iCAD_V31_ALIGNMENT_QA__ = {
  version: '3.1',
  parsePoint: v31ParsePoint,
  coordinate: v31CoordinateQaData,
  grips: v31GripQaData,
  lifecycle: v31LifecycleProbe,
  coordinateDrawing: v31CoordinateDrawingProbe,
  gripOperation: v31GripOperationProbe,
  multipleRepeat: v31MultipleRepeatProbe,
  contextMenu: v31ContextMenuProbe,
  selectionState: v31SelectionStateProbe,
  runAll: v31RunQa
};

function v31Init() {
  v31SetBrand();
  v31SetModeBase('SELECT');
  S.mode = 'SELECT';
  R.v31UpdateDyn();
  log(`iCAD ${V31_VERSION} ${V31_NAME}: alignment layer ready`);
  if (new URLSearchParams(location.search).get('v31qa') === '1') setTimeout(() => {
    const pre = document.createElement('pre');
    pre.id = 'v31-alignment-report';
    pre.textContent = JSON.stringify(v31RunQa(), null, 2);
    pre.style.cssText = 'position:fixed;z-index:2147483647;inset:8px;background:#111;color:#9f9;padding:12px;overflow:auto;white-space:pre-wrap';
    document.body.appendChild(pre)
  }, 650)
}
v31Init();
G.v31CycleGripMode = v31CycleGripMode;
G.v31Dyn = v31Dyn;
G.v31ExpectsPoint = v31ExpectsPoint;
G.v31ObjectSignature = v31ObjectSignature;
G.v31OsnapOverrideMenu = v31OsnapOverrideMenu;
G.v31ParsePoint = v31ParsePoint;
G.v31RepeatLast = v31RepeatLast;
G.v31RestoreGripOriginals = v31RestoreGripOriginals;
G.v31RunQa = v31RunQa;
G.v31SetGripMode = v31SetGripMode;
G.v31SetModeBase = v31SetModeBase;
G.v31StretchGripObject = v31StretchGripObject;
export {
  V31_NAME,
  V31_VERSION,
  v31ActionBefore,
  v31Aliases,
  v31CancelGrip,
  v31CommandHistory,
  v31CommandHistoryCursor,
  v31ContextItems,
  v31ContextMenuProbe,
  v31CoordinateDrawingProbe,
  v31CoordinateQaData,
  v31CoordinateQaPanel,
  v31CycleGripMode,
  v31DispatchWorldPoint,
  v31Dyn,
  v31EndCommand,
  v31ExpectsPoint,
  v31FinalizeGrip,
  v31FinishCurrent,
  v31GripMenu,
  v31GripOperationProbe,
  v31GripPoints,
  v31GripQaData,
  v31GripQaPanel,
  v31Init,
  v31LifecycleProbe,
  v31LogPrompt,
  v31Menu,
  v31ModePrompt,
  v31MultipleRepeatProbe,
  v31ObjectSignature,
  v31OsnapOverrideMenu,
  v31ParsePoint,
  v31PointBase,
  v31QaPanel,
  v31RepeatLast,
  v31RestoreGripOriginals,
  v31RunCommandInput,
  v31RunQa,
  v31SameGrip,
  v31SelectionStateProbe,
  v31SetBrand,
  v31SetGripMode,
  v31SetModeBase,
  v31SetOsnapOverride,
  v31SingleShotModes,
  v31StretchGripObject,
  v31UpdateDyn
};
