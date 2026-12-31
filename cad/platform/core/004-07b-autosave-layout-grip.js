// Split part of 004-07-file-recipe.js (health close-out, statement order preserved).
import {
  $,
  autosaveKey,
  bitmapFile,
  geometryTolerance,
  historyPrepare,
  historyRollback,
  icadStorage,
  icadStorageGet,
  mouse,
  note,
  storageKeys,
  wrap
} from './004-01-state-history-grammar-data.js';
import {
  activeEditObjects,
  addSelectionWithGroup,
  currentLayoutObjects,
  dist,
  eraseSelectHit,
  hitDimension,
  isDimensionMode,
  layerRecord,
  log,
  normalizeColor,
  resolveColor
} from './004-02-grammar-shell-mode.js';
import {
  arcData
} from './004-03-dxf-command-kernel.js';
import {
  FR
} from './004-07-context.js';
import {
  C,
  G,
  R,
  S
} from './state.js';

C.autosavePayload = autosavePayload;
C.handleAutosaveCommand = handleAutosaveCommand;
C.recoverAutosaveDraft = recoverAutosaveDraft;
C.clearAutosaveDraft = clearAutosaveDraft;
C.ensureObjectLayer = ensureObjectLayer;
R.isObjectVisible = isObjectVisible;
R.isObjectLocked = isObjectLocked;
C.handleLayerCommand = handleLayerCommand;
C.paperDims = paperDims;
C.clonePaperState = clonePaperState;
C.syncActiveLayoutPaper = syncActiveLayoutPaper;
C.applyActiveLayoutPaper = applyActiveLayoutPaper;
R.layoutNames = layoutNames;
C.sanitizeLayoutName = sanitizeLayoutName;
R.getActiveLayout = getActiveLayout;
C.ensureDefaultViewport = ensureDefaultViewport;
C.currentViewport = currentViewport;
C.layoutScr = layoutScr;
C.viewportModelScr = viewportModelScr;
C.viewportModelWrd = viewportModelWrd;
R.pointInViewport = pointInViewport;
C.updateSpaceTabs = updateSpaceTabs;
R.switchToModelSpace = switchToModelSpace;
R.switchToLayoutSpace = switchToLayoutSpace;
R.enterViewportEdit = enterViewportEdit;
R.exitViewportEdit = exitViewportEdit;
C.fitActiveViewportToModel = fitActiveViewportToModel;
R.layoutPushObject = layoutPushObject;
C.hitLayoutObject = hitLayoutObject;
R.layoutObjectGripPoints = layoutObjectGripPoints;
R.startLayoutGripDrag = startLayoutGripDrag;
R.updateLayoutGripDrag = updateLayoutGripDrag;
R.startModelGripDrag = startModelGripDrag;
R.updateModelGripDrag = updateModelGripDrag;
C.modelGripQaStatus = modelGripQaStatus;
R.startViewportGripDrag = startViewportGripDrag;
R.handleLayoutMouseDown = handleLayoutMouseDown;

function autosavePayload() {
  const data = R.drawingPayload();
  data.version = 'V0.98';
  data.autosavedAt = new Date().toISOString();
  data.objects = (data.objects || []).map(o => {
    if (o && o.type === 'image' && o.src && String(o.src).length > 500000) {
      return {
        ...o,
        src: '',
        srcOmitted: true,
        needsRelink: true
      }
    }
    return o
  });
  return data;
}
export function autosaveDraft(reason = 'timer') {
  if (!S.autosaveEnabled) return;
  try {
    const txt = JSON.stringify(autosavePayload());
    const sig = String(S.objects.length) + '|' + txt.length + '|' + (S.objects[S.objects.length - 1]?.type || '');
    if (sig === S.lastAutosaveHash && reason === 'timer') return;
    const persisted = icadStorage.setItem(autosaveKey, txt);
    if (!persisted) {
      // Quota/full storage: mem fallback only, do not claim a backup
      // exists and do not mark the signature saved (retry next tick).
      window.__iCAD_ERROR_CHANNEL_V1__?.report('autosaveDraft 自動備份未持久化', icadStorage.lastWriteError?.() || new Error('storage write failed'), { notify: reason !== 'timer' });
      if (reason !== 'timer') log('AUTOSAVE: storage failed, backup not persisted');
      return
    }
    S.lastAutosaveHash = sig;
    if (reason !== 'timer') log('AUTOSAVE: backup saved');
  } catch (err) {
    console.warn('iCAD autosave failed', err);
    if (reason !== 'timer') log('AUTOSAVE: storage failed, image data may be too large')
  }
}

function handleAutosaveCommand(arg) {
  const a = String(arg || 'STATUS').toUpperCase();
  if (['ON', '1', 'TRUE'].includes(a)) {
    S.autosaveEnabled = true;
    icadStorage.setItem(storageKeys.autosaveEnabled, 'true');
    startAutosaveTimer();
    autosaveDraft('manual');
    log('AUTOSAVE ON');
    return
  }
  if (['OFF', '0', 'FALSE'].includes(a)) {
    S.autosaveEnabled = false;
    icadStorage.setItem(storageKeys.autosaveEnabled, 'false');
    if (S.autosaveTimer) clearInterval(S.autosaveTimer);
    log('AUTOSAVE OFF');
    return
  }
  if (['NOW', 'SAVE'].includes(a)) {
    autosaveDraft('manual');
    return
  }
  const raw = icadStorage.getItem(autosaveKey) || icadStorage.getItem(storageKeys.legacyAutosave);
  log(`AUTOSAVE ${S.autosaveEnabled?'ON':'OFF'}${raw?': backup exists':': no backup'}`);
}

function recoverAutosaveDraft(force = false) {
  const raw = icadStorage.getItem(autosaveKey) || icadStorage.getItem(storageKeys.legacyAutosave);
  if (!raw) {
    log('RECOVER: no autosave backup');
    return false
  }
  if (!force) {
    if (typeof G.showAutosaveRecoveryNotice === 'function') G.showAutosaveRecoveryNotice();
    else log('RECOVER: autosave backup available');
    return false
  }
  R.loadDraftJSONText(raw);
  log('RECOVER: autosave backup loaded');
  return true;
}

function clearAutosaveDraft() {
  icadStorage.removeItem(autosaveKey);
  icadStorage.removeItem(storageKeys.legacyAutosave);
  S.lastAutosaveHash = '';
  log('CLEARAUTOSAVE: backup removed')
}
export function startAutosaveTimer() {
  if (S.autosaveTimer) clearInterval(S.autosaveTimer);
  if (S.autosaveEnabled) S.autosaveTimer = setInterval(() => autosaveDraft('timer'), 15000)
}
export function checkAutosaveOnStartup() {
  const raw = icadStorageGet(autosaveKey, icadStorageGet(storageKeys.legacyAutosave, ''));
  if (!raw) return;
  try {
    const data = JSON.parse(raw);
    if (data && Array.isArray(data.objects) && data.objects.length && !S.objects.length) {
      setTimeout(() => {
        const ctl = G.__ICAD_DXF_WORKFILE_V1__;
        if (ctl && typeof ctl.startupRecoveryCheck === 'function') ctl.startupRecoveryCheck(raw);
        else recoverAutosaveDraft(false)
      }, 600)
    }
  } catch (e) {
    window.__iCAD_ERROR_CHANNEL_V1__?.report('004-07-file-recipe:289 自動備份復原檢查失敗', e, {
      notify: true
    })
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) autosaveDraft('hidden')
});
window.addEventListener('beforeunload', () => autosaveDraft('unload'));
export function ensureObjectLayer(o) {
  if (!o) return '0';
  if (!o.layer) o.layer = (o.type === 'image') ? 'REF' : (S.layers.current || '0');
  if (!S.layers.items[o.layer]) S.layers.items[o.layer] = {
    name: o.layer,
    color: o.color || S.state.color || '#ffffff',
    visible: true,
    locked: false
  };
  return o.layer;
}
FR.ensureObjectLayer = ensureObjectLayer;

function isObjectVisible(o) {
  const l = layerRecord(FR.ensureObjectLayer(o));
  return l.visible !== false
}

function isObjectLocked(o) {
  const l = layerRecord(FR.ensureObjectLayer(o));
  return !!(o && o.locked) || !!(l && l.locked)
}
export function layerInfo() {
  const counts = {};
  S.objects.forEach(o => {
    const l = FR.ensureObjectLayer(o);
    counts[l] = (counts[l] || 0) + 1
  });
  const parts = Object.keys(S.layers.items).map(k => {
    const l = S.layers.items[k],
      n = counts[k] || 0;
    return `${k}${l.visible===false?' off':''}${l.locked?' locked':''} ${l.color||'#fff'}:${n}`
  });
  log(`LAYER current ${S.layers.current} | ${parts.join(' | ')}`);
}

function handleLayerCommand(args, rest) {
  const name = (args[0] || '').toUpperCase();
  const second = (args[1] || '').toUpperCase();
  const third = args[2];
  if (!name || ['INFO', 'LIST', '?'].includes(name)) {
    layerInfo();
    return
  }
  if (['NEW', 'MAKE'].includes(name)) {
    const target = (second || prompt('New layer name', 'LAYER1') || '').toUpperCase();
    if (!target) {
      log('LAYER NEW: enter name');
      return
    }
    if (!S.layers.items[target]) S.layers.items[target] = {
      name: target,
      color: resolveColor(S.state.color),
      visible: true,
      locked: false
    };
    S.layers.current = target;
    log('LAYER NEW/current: ' + target);
    return;
  }
  if (['COLOR', 'COLOUR'].includes(name)) {
    const target = (second || S.layers.current || '0').toUpperCase(),
      c = normalizeColor(third || args[1]);
    if (!S.layers.items[target]) S.layers.items[target] = {
      name: target,
      color: '#ffffff',
      visible: true,
      locked: false
    };
    if (!c || c === 'BYLAYER') {
      log('LAYER COLOR: use LAYER COLOR layerName RED / #336699');
      return
    }
    S.layers.items[target].color = c;
    R.draw();
    R.updateTopbarProps();
    log(`LAYER ${target} color ${c}`);
    return;
  }
  if (['ON', 'OFF', 'LOCK', 'UNLOCK'].includes(name)) {
    const target = (second || S.layers.current || '0').toUpperCase();
    if (!S.layers.items[target]) S.layers.items[target] = {
      name: target,
      color: resolveColor(S.state.color),
      visible: true,
      locked: false
    };
    if (name === 'ON') S.layers.items[target].visible = true;
    if (name === 'OFF') S.layers.items[target].visible = false;
    if (name === 'LOCK') S.layers.items[target].locked = true;
    if (name === 'UNLOCK') S.layers.items[target].locked = false;
    R.draw();
    log(`LAYER ${target} ${name}`);
    return
  }
  if (!S.layers.items[name]) S.layers.items[name] = {
    name,
    color: resolveColor(S.state.color),
    visible: true,
    locked: false
  };
  S.layers.current = name;
  R.updateTopbarProps();
  log('LAYER current: ' + name);
}
export function paperDims() {
  let w = S.paper.w,
    h = S.paper.h;
  if (S.paper.orientation === 'LANDSCAPE' && h > w)[w, h] = [h, w];
  if (S.paper.orientation === 'PORTRAIT' && w > h)[w, h] = [h, w];
  return {
    w,
    h
  }
}
export function clonePaperState() {
  return JSON.parse(JSON.stringify(S.paper))
}
export function syncActiveLayoutPaper() {
  const lay = R.getActiveLayout();
  lay.paper = clonePaperState();
  return lay.paper
}
export function applyActiveLayoutPaper() {
  const lay = R.getActiveLayout();
  if (lay.paper) S.paper = {
    ...S.paper,
    ...JSON.parse(JSON.stringify(lay.paper))
  };
  else lay.paper = clonePaperState();
  return S.paper
}

function layoutNames() {
  return Object.keys(S.layouts.items || {})
}
export function sanitizeLayoutName(name) {
  let s = String(name || '').trim().replace(/[^\w\-一-龥]/g, '_');
  return s || ('Layout' + (R.layoutNames().length + 1))
}

function getActiveLayout() {
  if (!S.layouts.items) S.layouts.items = {};
  if (!S.layouts.current) S.layouts.current = 'A4';
  if (!S.layouts.items[S.layouts.current]) S.layouts.items[S.layouts.current] = {
    name: S.layouts.current,
    paper: clonePaperState(),
    viewports: [],
    layoutObjects: [],
    titleFields: {
      ...S.titleBlockDefaults
    }
  };
  const lay = S.layouts.items[S.layouts.current];
  if (!Array.isArray(lay.viewports)) lay.viewports = [];
  if (!Array.isArray(lay.layoutObjects)) lay.layoutObjects = [];
  if (!lay.titleFields) lay.titleFields = {
    ...S.titleBlockDefaults
  };
  lay.titleFields = {
    ...S.titleBlockDefaults,
    ...lay.titleFields
  };
  if (!lay.name) lay.name = S.layouts.current;
  return lay;
}
export function defaultViewport() {
  const d = paperDims();
  const w = Math.max(80, Math.round(d.w * 0.72));
  const h = Math.max(110, Math.round(d.h * 0.66));
  const x = Math.round((d.w - w) / 2);
  const y = Math.round((d.h - h) / 2);
  return {
    type: 'viewport',
    name: 'Viewport 1',
    x,
    y,
    w,
    h,
    view: {
      x: w / 2,
      y: h / 2,
      s: 1
    },
    locked: false,
    auto: true
  };
}
export function ensureDefaultViewport() {
  const lay = R.getActiveLayout();
  if (!Array.isArray(lay.viewports)) lay.viewports = [];
  if (!lay.viewports.length) lay.viewports.push(defaultViewport());
  S.activeViewportIndex = Math.max(0, Math.min(S.activeViewportIndex, lay.viewports.length - 1));
  return lay.viewports[S.activeViewportIndex];
}
export function resetDefaultViewport() {
  const lay = R.getActiveLayout();
  lay.viewports = [defaultViewport()];
  S.activeViewportIndex = 0;
  updateSpaceTabs();
  R.draw();
  log('VPORT: default viewport reset');
}
export function currentViewport() {
  return ensureDefaultViewport()
}
export function layoutScr(p) {
  return {
    x: p.x * S.layoutView.s + S.layoutView.x,
    y: p.y * S.layoutView.s + S.layoutView.y
  }
}
export function layoutWrd(x, y) {
  return {
    x: (x - S.layoutView.x) / S.layoutView.s,
    y: (y - S.layoutView.y) / S.layoutView.s
  }
}

function viewportModelScr(p, vp = currentViewport()) {
  const lp = {
    x: vp.x + p.x * vp.view.s + vp.view.x,
    y: vp.y + p.y * vp.view.s + vp.view.y
  };
  return layoutScr(lp)
}
export function viewportModelWrd(x, y, vp = currentViewport()) {
  const lp = layoutWrd(x, y);
  return {
    x: (lp.x - vp.x - vp.view.x) / vp.view.s,
    y: (lp.y - vp.y - vp.view.y) / vp.view.s
  }
}
export function viewportScreenRect(vp = currentViewport()) {
  const a = layoutScr({
      x: vp.x,
      y: vp.y
    }),
    b = layoutScr({
      x: vp.x + vp.w,
      y: vp.y + vp.h
    });
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(b.x - a.x),
    h: Math.abs(b.y - a.y)
  }
}

function pointInViewport(p, vp) {
  return p.x >= vp.x && p.x <= vp.x + vp.w && p.y >= vp.y && p.y <= vp.y + vp.h
}
export function viewportAtPoint(p) {
  const lay = R.getActiveLayout();
  ensureDefaultViewport();
  for (let i = lay.viewports.length - 1; i >= 0; i--)
    if (R.pointInViewport(p, lay.viewports[i])) return i;
  return -1
}
export function updateSpaceTabs() {
  const tm = $('#TAB_MODEL'),
    tl = $('#TAB_LAYOUT');
  if (tm) tm.classList.toggle('active', S.currentSpace === 'MODEL' && !S.viewportEdit);
  if (tl) {
    tl.textContent = (S.layouts.current || 'Layout');
    tl.classList.toggle('active', S.currentSpace === 'LAYOUT');
  }
  const modelSpace = S.currentSpace === 'MODEL';
  const paperSpace = S.currentSpace === 'LAYOUT' && !S.viewportEdit;
  const viewportSpace = S.currentSpace === 'LAYOUT' && S.viewportEdit;
  wrap.classList.toggle('icad-model-space', modelSpace);
  wrap.classList.toggle('icad-paper-space', paperSpace);
  wrap.classList.toggle('icad-viewport-edit', viewportSpace);
  const label = S.viewportEdit ? 'MSPACE' : S.currentSpace;
  note.dataset.space = label;
  window.__iCAD_LAYOUT_PAPER_SPACE_V01__?.renderTabs?.();
}
export function cancelInquiryForSpaceTransition(reason = 'Space transition') {
  const C = window.__iCAD_COMMAND_INTERACTION_V05__,
    I = window.__iCAD_INQUIRY_MEASURE_V01__,
    st = C?.state,
    cmd = String(st?.session?.command || '').toUpperCase(),
    stage = String(st?.session?.stage || '').toUpperCase(),
    attributeWorkflow = cmd === 'ATTDEF' || cmd === 'EATTEDIT' || cmd === 'ATTSYNC' || cmd === 'BATTMAN' || cmd === 'BURST' || (cmd === 'INSERT' && stage.startsWith('INSERT_ATTR'));
  if (st?.active && (I?.isCommand?.(cmd) || attributeWorkflow)) C.cancel(reason);
}

function switchToModelSpace() {
  cancelInquiryForSpaceTransition('MODEL switch');
  S.selectedViewportIndex = -1;
  S.currentSpace = 'MODEL';
  S.viewportEdit = false;
  S.view = S.modelView;
  S.selected.clear();
  R.resetTransient();
  updateSpaceTabs();
  R.draw();
  log('MODEL: full model space, paper guides hidden')
}

function switchToLayoutSpace(doFit = false) {
  cancelInquiryForSpaceTransition('LAYOUT switch');
  S.currentSpace = 'LAYOUT';
  S.viewportEdit = false;
  S.view = S.layoutView;
  S.selected.clear();
  R.resetTransient();
  ensureDefaultViewport();
  updateSpaceTabs();
  if (doFit) C.zoomPaper();
  else {
    R.draw();
    log('LAYOUT: paper space / viewport ready')
  }
}

function enterViewportEdit(idx = S.activeViewportIndex) {
  cancelInquiryForSpaceTransition('MSPACE switch');
  S.selectedViewportIndex = -1;
  S.currentSpace = 'LAYOUT';
  ensureDefaultViewport();
  S.activeViewportIndex = Math.max(0, Math.min(idx, R.getActiveLayout().viewports.length - 1));
  S.viewportEdit = true;
  S.view = currentViewport().view;
  S.selected.clear();
  R.resetTransient();
  updateSpaceTabs();
  R.draw();
  log('MSPACE: editing model through viewport. Esc / PSPACE returns to layout')
}

function exitViewportEdit() {
  if (!S.viewportEdit) return false;
  cancelInquiryForSpaceTransition('PSPACE switch');
  S.selectedViewportIndex = -1;
  S.viewportEdit = false;
  S.view = S.layoutView;
  S.selected.clear();
  R.resetTransient();
  updateSpaceTabs();
  window.__iCAD_U1__?.refresh?.(true);
  R.draw();
  log('PSPACE: returned to layout / selection cleared');
  return true
}
export function fitActiveViewportToModel() {
  ensureDefaultViewport();
  const vp = currentViewport();
  const visible = S.objects.filter(R.isObjectVisible);
  if (!visible.length) {
    vp.view = {
      x: vp.w / 2,
      y: vp.h / 2,
      s: 1
    };
    if (S.viewportEdit) S.view = vp.view;
    R.draw();
    log('VPORTFIT: empty model centered');
    return;
  }
  const b = visible.map(R.bbox).reduce((a, b) => ({
    minx: Math.min(a.minx, b.minx),
    miny: Math.min(a.miny, b.miny),
    maxx: Math.max(a.maxx, b.maxx),
    maxy: Math.max(a.maxy, b.maxy)
  }));
  const bw = Math.max(1, b.maxx - b.minx),
    bh = Math.max(1, b.maxy - b.miny),
    pad = Math.max(4, Math.min(vp.w, vp.h) * .05);
  vp.view.s = Math.max(.001, Math.min(200, Math.min((vp.w - pad * 2) / bw, (vp.h - pad * 2) / bh)));
  vp.view.x = vp.w / 2 - ((b.minx + b.maxx) / 2) * vp.view.s;
  vp.view.y = vp.h / 2 - ((b.miny + b.maxy) / 2) * vp.view.s;
  if (S.viewportEdit) S.view = vp.view;
  R.draw();
  log('VPORTFIT: model fitted inside viewport');
}
export const ICAD_TABLE_V01 = {
  version: 'iCAD TABLE Core v0.1',
  defaultCols: 3,
  defaultRows: 3
};
export function icadTableGridLines(o) {
  if (!o || o.type !== 'table' || !o.a || !o.b) return [];
  const cols = Math.max(1, Math.floor(Number(o.cols) || 3)),
    rows = Math.max(1, Math.floor(Number(o.rows) || 3)),
    minx = Math.min(o.a.x, o.b.x),
    maxx = Math.max(o.a.x, o.b.x),
    miny = Math.min(o.a.y, o.b.y),
    maxy = Math.max(o.a.y, o.b.y),
    out = [];
  for (let i = 0; i <= cols; i++) {
    const x = minx + (maxx - minx) * i / cols;
    out.push({
      type: 'line',
      a: {
        x,
        y: miny
      },
      b: {
        x,
        y: maxy
      },
      layer: o.layer,
      color: o.color,
      lw: o.lw,
      linetype: o.linetype,
      tableSourceId: o.entityId || null
    })
  }
  for (let j = 0; j <= rows; j++) {
    const y = miny + (maxy - miny) * j / rows;
    out.push({
      type: 'line',
      a: {
        x: minx,
        y
      },
      b: {
        x: maxx,
        y
      },
      layer: o.layer,
      color: o.color,
      lw: o.lw,
      linetype: o.linetype,
      tableSourceId: o.entityId || null
    })
  }
  return out
}
export function icadTableCreate(a, b, opts = {}) {
  if (!a || !b || ![a.x, a.y, b.x, b.y].every(Number.isFinite)) {
    log('TABLE: invalid point');
    return false
  }
  if (Math.abs(a.x - b.x) <= geometryTolerance || Math.abs(a.y - b.y) <= geometryTolerance) {
    log('TABLE: table window must have non-zero width and height');
    return false
  }
  const lr = layerRecord(S.layers.current);
  if (lr?.locked || lr?.frozen) {
    log(`TABLE: current layer ${S.layers.current} is ${lr.locked?'locked':'frozen'}`);
    return false
  }
  const arr = activeEditObjects();
  historyPrepare('TABLE');
  const o = R.applyDefaults({
    type: 'table',
    tableVersion: 1,
    tableMode: 'WINDOW',
    a: C.cloneObj(a),
    b: C.cloneObj(b),
    cols: 3,
    rows: 3,
    cells: [],
    layer: S.layers.current,
    color: S.state.color,
    lw: S.state.lw,
    linetype: S.state.linetype,
    ...(opts.paperSpace ? {
      paperSpace: true,
      layout: S.layouts.current
    } : {})
  });
  arr.push(o);
  if (typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(arr);
  S.selected.clear();
  S.selected.add(arr.length - 1);
  S.lastCreatedIndex = arr.length - 1;
  S.hoverIndex = -1;
  R.historyCommit();
  R.draw();
  log(`${opts.paperSpace?'LAYOUT ':''}TABLE placed · ${o.cols}x${o.rows}`);
  return true
}
ICAD_TABLE_V01.gridLines = icadTableGridLines;
ICAD_TABLE_V01.create = icadTableCreate;
window.__iCAD_TABLE_V01__ = ICAD_TABLE_V01;

function layoutPushObject(o) {
  const arr = currentLayoutObjects();
  arr.push(R.applyDefaults({
    ...o,
    paperSpace: true,
    layout: S.layouts.current,
    layer: o.layer || S.layers.current
  }));
  S.selected.clear();
  S.selected.add(arr.length - 1);
  S.hoverIndex = -1;
  R.draw();
  return arr.length - 1
}
export function cloneLayoutObject(o) {
  return C.cloneObj(o)
}
export function paperDrawingObjectFromTemp() {
  return S.temp ? cloneLayoutObject(S.temp) : null
}
export function isLayoutDrawingMode(m) {
  return ['LINE', 'XLINE', 'RECT', 'CIRCLE', 'DONUT', 'ELLIPSE', 'ELLIPSEARC', 'POLYGON', 'POINT', 'TEXT', 'MTEXT', 'TABLE', 'HATCH', 'GRADIENT', 'PLINE', 'SPLINE', 'REVISION', 'SKETCH'].includes(m) || isDimensionMode(m)
}
export function hitLayoutObject(p, tol = 7 / (S.layoutView.s || 1)) {
  const arr = currentLayoutObjects();
  for (let i = arr.length - 1; i >= 0; i--) {
    const o = arr[i];
    if (!o || !R.isObjectVisible(o)) continue;
    if (o.type === 'line') {
      if (C.pointSegDist(p, o.a, o.b) < tol) return i
    }
    if (o.type === 'xline') {
      const dx = o.b.x - o.a.x,
        dy = o.b.y - o.a.y,
        L = Math.hypot(dx, dy);
      if (L > geometryTolerance && Math.abs((p.x - o.a.x) * dy - (p.y - o.a.y) * dx) / L < tol) return i
    }
    if (o.type === 'pline' || o.type === 'polygon' || o.type === 'spline' || o.type === 'revision' || o.type === 'sketch' || o.type === 'boundary' || o.type === 'region') {
      for (let j = 1; j < (o.pts || []).length; j++) {
        if (C.pointSegDist(p, o.pts[j - 1], o.pts[j]) < tol) return i
      }
    }
    if (o.type === 'arc') {
      if (C.pointSegDist(p, o.a, o.m) < tol || C.pointSegDist(p, o.m, o.b) < tol) return i;
      let ad = arcData(o);
      if (ad && Math.abs(dist(p, ad.c) - ad.r) < tol) return i
    }
    if (o.type === 'rect' || o.type === 'table' || o.type === 'image' || o.type === 'wipeout' || o.type === 'block') {
      let b = R.bbox(o);
      if (p.x >= b.minx - tol && p.x <= b.maxx + tol && p.y >= b.miny - tol && p.y <= b.maxy + tol) return i
    }
    if (o.type === 'circle' && Math.abs(dist(p, o.c) - o.r) < tol) return i;
    if (o.type === 'ellipse' || o.type === 'ellipsearc') {
      let v = Math.pow((p.x - o.c.x) / (o.rx || 1), 2) + Math.pow((p.y - o.c.y) / (o.ry || 1), 2);
      if (Math.abs(v - 1) < tol / Math.max(1, Math.min(Math.abs(o.rx), Math.abs(o.ry)))) return i
    }
    if ((o.type === 'text' || o.type === 'mtext') && dist(p, o.p) < tol * 3) return i;
    if (o.type === 'point' && dist(p, o.p) < tol * 1.5) return i;
    if ((o.type === 'dimension' || o.type === 'leader' || o.type === 'centermark') && hitDimension(o, p, tol)) return i;
  }
  return -1;
}
export function drawLayoutObjects() {
  const arr = currentLayoutObjects();
  arr.forEach((o, i) => R.drawObj(o, !S.viewportEdit && (S.selected.has(i) || i === S.hoverIndex)));
  if (!S.viewportEdit && S.temp) R.drawObj(S.temp, true);
  if (!S.viewportEdit) C.drawGhost();
  if (!S.viewportEdit) drawLayoutGrips()
}
export function drawLayoutGrips() {
  if (S.viewportEdit) return;
  const arr = currentLayoutObjects();
  for (const i of S.selected) {
    const o = arr[i];
    if (!o || !R.isObjectVisible(o)) continue;
    for (const g of R.layoutObjectGripPoints(o)) {
      let s = layoutScr(g.p),
        d = document.createElement('div');
      d.className = 'grip';
      d.style.left = s.x + 'px';
      d.style.top = s.y + 'px';
      d.dataset.kind = g.kind || '';
      wrap.appendChild(d);
      d.style.display = 'block'
    }
  }
}

function layoutObjectGripPoints(o) {
  const pts = [];
  if (!o) return pts;
  const add = (p, kind, key, index) => {
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) pts.push({
      p,
      kind,
      key,
      index
    })
  };
  if (o.type === 'line') {
    add(o.a, 'point', 'a');
    add(o.b, 'point', 'b');
    add({
      x: (o.a.x + o.b.x) / 2,
      y: (o.a.y + o.b.y) / 2
    }, 'move')
  } else if (o.type === 'pline' || o.type === 'polygon' || o.type === 'spline' || o.type === 'revision' || o.type === 'sketch' || o.type === 'boundary' || o.type === 'region') {
    (o.pts || []).forEach((p, i) => add(p, 'vertex', 'pts', i))
  } else if (o.type === 'arc') {
    add(o.a, 'point', 'a');
    add(o.m, 'point', 'm');
    add(o.b, 'point', 'b')
  } else if (o.type === 'rect' || o.type === 'table' || o.type === 'image' || o.type === 'wipeout') {
    let b = R.bbox(o);
    add({
      x: b.minx,
      y: b.miny
    }, 'rect-tl');
    add({
      x: b.maxx,
      y: b.miny
    }, 'rect-tr');
    add({
      x: b.maxx,
      y: b.maxy
    }, 'rect-br');
    add({
      x: b.minx,
      y: b.maxy
    }, 'rect-bl');
    add({
      x: (b.minx + b.maxx) / 2,
      y: (b.miny + b.maxy) / 2
    }, 'move')
  } else if (o.type === 'circle') {
    add(o.c, 'point', 'c');
    add({
      x: o.c.x + o.r,
      y: o.c.y
    }, 'radius');
    add({
      x: o.c.x - o.r,
      y: o.c.y
    }, 'radius');
    add({
      x: o.c.x,
      y: o.c.y + o.r
    }, 'radius');
    add({
      x: o.c.x,
      y: o.c.y - o.r
    }, 'radius')
  } else if (o.type === 'donut') {
    add(o.c, 'point', 'c');
    add({
      x: o.c.x + o.r2,
      y: o.c.y
    }, 'radius2');
    add({
      x: o.c.x + o.r1,
      y: o.c.y
    }, 'radius1')
  } else if (o.type === 'ellipse' || o.type === 'ellipsearc') {
    add(o.c, 'point', 'c');
    add({
      x: o.c.x + o.rx,
      y: o.c.y
    }, 'ellipse-rx');
    add({
      x: o.c.x - o.rx,
      y: o.c.y
    }, 'ellipse-rx');
    add({
      x: o.c.x,
      y: o.c.y + o.ry
    }, 'ellipse-ry');
    add({
      x: o.c.x,
      y: o.c.y - o.ry
    }, 'ellipse-ry')
  } else if (o.type === 'text' || o.type === 'mtext' || o.type === 'point' || o.type === 'block') {
    add(o.p, 'point', 'p')
  } else if (o.type === 'dimension') {
    ['a', 'b', 'p', 'c', 'v'].forEach(k => add(o[k], 'point', k))
  } else if (o.type === 'leader') {
    add(o.a, 'point', 'a');
    add(o.b, 'point', 'b')
  } else if (o.type === 'centermark') {
    add(o.c, 'point', 'c')
  }
  return pts;
}
export function hitLayoutGrip(p) {
  if (S.currentSpace !== 'LAYOUT' || S.viewportEdit || !S.selected.size) return null;
  const arr = currentLayoutObjects(),
    tol = 8 / Math.max(.001, S.layoutView.s);
  for (const i of [...S.selected].reverse()) {
    const o = arr[i];
    if (!o || !R.isObjectVisible(o) || R.isObjectLocked(o)) continue;
    for (const g of R.layoutObjectGripPoints(o)) {
      if (dist(p, g.p) <= tol) return {
        index: i,
        grip: g
      }
    }
  }
  return null;
}

function startLayoutGripDrag(hit, p) {
  S.layoutGripDrag = {
    index: C.hit.index,
    grip: C.hit.grip,
    start: C.cloneObj(p),
    original: C.cloneObj(currentLayoutObjects()[C.hit.index])
  };
  log(`GRIP: editing Layout object ${C.hit.index+1} (${C.hit.grip.kind})`)
}

function updateLayoutGripDrag(p) {
  if (!S.layoutGripDrag) return;
  const arr = currentLayoutObjects();
  let o = C.cloneObj(S.layoutGripDrag.original),
    g = S.layoutGripDrag.grip,
    dx = p.x - S.layoutGripDrag.start.x,
    dy = p.y - S.layoutGripDrag.start.y;
  if (g.kind === 'move') {
    R.moveObj(o, dx, dy)
  } else if (g.kind === 'point' && g.key && o[g.key]) {
    o[g.key] = C.cloneObj(p)
  } else if (g.kind === 'vertex' && o.pts && Number.isFinite(g.index)) {
    o.pts[g.index] = C.cloneObj(p)
  } else if (String(g.kind).startsWith('rect-')) {
    const b = R.bbox(S.layoutGripDrag.original);
    let minx = b.minx,
      miny = b.miny,
      maxx = b.maxx,
      maxy = b.maxy;
    if (g.kind === 'rect-tl') {
      minx = p.x;
      miny = p.y
    } else if (g.kind === 'rect-tr') {
      maxx = p.x;
      miny = p.y
    } else if (g.kind === 'rect-br') {
      maxx = p.x;
      maxy = p.y
    } else if (g.kind === 'rect-bl') {
      minx = p.x;
      maxy = p.y
    }
    o.a = {
      x: minx,
      y: miny
    };
    o.b = {
      x: maxx,
      y: maxy
    }
  } else if (g.kind === 'radius') {
    o.r = Math.max(.5, dist(o.c, p))
  } else if (g.kind === 'radius1') {
    o.r1 = Math.max(.5, dist(o.c, p))
  } else if (g.kind === 'radius2') {
    o.r2 = Math.max(.5, dist(o.c, p))
  } else if (g.kind === 'ellipse-rx') {
    o.rx = p.x - o.c.x
  } else if (g.kind === 'ellipse-ry') {
    o.ry = p.y - o.c.y
  }
  arr[S.layoutGripDrag.index] = o;
}
export const gripInteractionConfig = {
  visualPx: 7,
  acquirePx: 11,
  releasePx: 15
};
export function hitModelGrip(p) {
  if (!S.gripSettings.model || !S.selected.size) return null;
  const raw = C.snapMagnetState?.raw || p,
    arr = S.objects,
    tol = gripInteractionConfig.acquirePx / Math.max(.001, S.view.s),
    release = gripInteractionConfig.releasePx / Math.max(.001, S.view.s);
  let best = null,
    bd = tol;
  if (S.modelGripHover && S.selected.has(S.modelGripHover.index) && dist(raw, S.modelGripHover.grip.p) <= release) return {
    index: S.modelGripHover.index,
    grip: C.cloneObj(S.modelGripHover.grip),
    distance: dist(raw, S.modelGripHover.grip.p),
    held: true
  };
  for (const i of [...S.selected].reverse()) {
    const o = arr[i];
    if (!o || !R.isObjectVisible(o) || R.isObjectLocked(o)) continue;
    for (const g of R.v31GripPoints(o)) {
      const d = dist(raw, g.p);
      if (d <= bd) {
        bd = d;
        best = {
          index: i,
          grip: g,
          distance: d
        }
      }
    }
  }
  return best;
}

function startModelGripDrag(hit, p) {
  S.modelGripDrag = {
    index: C.hit.index,
    grip: C.hit.grip,
    start: C.cloneObj(p),
    original: C.cloneObj(S.objects[C.hit.index])
  };
  log(`MGRIP: editing Model object ${C.hit.index+1} (${C.hit.grip.kind})`)
}

function updateModelGripDrag(p) {
  if (!S.modelGripDrag) return;
  let o = C.cloneObj(S.modelGripDrag.original),
    g = S.modelGripDrag.grip,
    dx = p.x - S.modelGripDrag.start.x,
    dy = p.y - S.modelGripDrag.start.y;
  if (g.kind === 'move') {
    R.moveObj(o, dx, dy)
  } else if (g.kind === 'point' && g.key && o[g.key]) {
    o[g.key] = C.cloneObj(p)
  } else if (g.kind === 'vertex' && o.pts && Number.isFinite(g.index)) {
    o.pts[g.index] = C.cloneObj(p)
  } else if (String(g.kind).startsWith('rect-')) {
    const b = R.bbox(S.modelGripDrag.original);
    let minx = b.minx,
      miny = b.miny,
      maxx = b.maxx,
      maxy = b.maxy;
    if (g.kind === 'rect-tl') {
      minx = p.x;
      miny = p.y
    } else if (g.kind === 'rect-tr') {
      maxx = p.x;
      miny = p.y
    } else if (g.kind === 'rect-br') {
      maxx = p.x;
      maxy = p.y
    } else if (g.kind === 'rect-bl') {
      minx = p.x;
      maxy = p.y
    }
    o.a = {
      x: minx,
      y: miny
    };
    o.b = {
      x: maxx,
      y: maxy
    }
  } else if (g.kind === 'radius') {
    o.r = Math.max(.5, dist(o.c, p))
  } else if (g.kind === 'radius1') {
    o.r1 = Math.max(.5, dist(o.c, p))
  } else if (g.kind === 'radius2') {
    o.r2 = Math.max(.5, dist(o.c, p))
  } else if (g.kind === 'ellipse-rx') {
    o.rx = p.x - o.c.x
  } else if (g.kind === 'ellipse-ry') {
    o.ry = p.y - o.c.y
  }
  S.objects[S.modelGripDrag.index] = o;
}

function modelGripQaStatus() {
  const modelSel = [...S.selected].filter(i => S.objects[i]).length;
  log(`MODELGRIPQA V0.98: model grip editing ${S.gripSettings.model?'ON':'OFF'}, selected ${modelSel}, hot ${S.gripSettings.hot}px; drag blue grips in Model Space or MSPACE`)
}
export function hitViewportFrame(sx, sy, tol = 6) {
  if (S.currentSpace !== 'LAYOUT' || S.viewportEdit) return -1;
  const lay = R.getActiveLayout();
  for (let i = lay.viewports.length - 1; i >= 0; i--) {
    const r = viewportScreenRect(lay.viewports[i]);
    const inside = sx >= r.x - tol && sx <= r.x + r.w + tol && sy >= r.y - tol && sy <= r.y + r.h + tol;
    const near = inside && (Math.abs(sx - r.x) <= tol || Math.abs(sx - (r.x + r.w)) <= tol || Math.abs(sy - r.y) <= tol || Math.abs(sy - (r.y + r.h)) <= tol);
    if (near) return i;
  }
  return -1;
}
/** @returns {Array<{kind: string, x: number, y: number}>} */
export function viewportGripPoints(index = S.selectedViewportIndex) {
  const lay = R.getActiveLayout(),
    vp = lay.viewports[index];
  if (!vp) return [];
  const r = viewportScreenRect(vp),
    mx = r.x + r.w / 2,
    my = r.y + r.h / 2;
  return /** @type {Array<{kind: string, x: number, y: number}>} */ ([
    ['tl', r.x, r.y],
    ['top', mx, r.y],
    ['tr', r.x + r.w, r.y],
    ['right', r.x + r.w, my],
    ['br', r.x + r.w, r.y + r.h],
    ['bottom', mx, r.y + r.h],
    ['bl', r.x, r.y + r.h],
    ['left', r.x, my],
    ['move', mx, my]
  ].map(([kind, x, y]) => ({
    kind,
    x,
    y
  })));
}
export function drawViewportSelectionGrips() {
  if (S.currentSpace !== 'LAYOUT' || S.viewportEdit || S.selectedViewportIndex < 0) return;
  const lay = R.getActiveLayout();
  if (!lay.viewports[S.selectedViewportIndex]) return;
  viewportGripPoints().forEach(g => {
    const d = document.createElement('div');
    d.className = 'grip viewport-frame-grip' + (g.kind === 'move' ? ' viewport-move-grip' : '');
    d.style.left = g.x + 'px';
    d.style.top = g.y + 'px';
    d.dataset.kind = g.kind;
    wrap.appendChild(d);
    d.style.display = 'block'
  });
}
export function hitViewportGrip(sx, sy) {
  if (S.currentSpace !== 'LAYOUT' || S.viewportEdit || S.selectedViewportIndex < 0) return null;
  const tol = 8;
  for (const g of viewportGripPoints(S.selectedViewportIndex))
    if (Math.hypot(sx - g.x, sy - g.y) <= tol) return {
      index: S.selectedViewportIndex,
      kind: g.kind
    };
  return null;
}

function startViewportGripDrag(hit) {
  const lay = R.getActiveLayout();
  S.activeViewportIndex = C.hit.index;
  S.selectedViewportIndex = C.hit.index;
  const lp = layoutWrd(mouse.x, mouse.y);
  S.viewportGripDrag = {
    index: C.hit.index,
    kind: C.hit.kind,
    start: C.cloneObj(lp),
    original: C.cloneObj(lay.viewports[C.hit.index])
  };
  S.viewportGripHot = true;
  R.draw();
  log(`VPGRIP: ${C.hit.kind} grip active — move pointer, click to accept, Esc to cancel`)
}
export function commitViewportGripEdit() {
  if (!S.viewportGripDrag) return false;
  S.viewportGripDrag = null;
  S.viewportGripHot = false;
  R.historyCommit?.();
  R.draw();
  log('VPGRIP: viewport frame edit accepted');
  return true
}
export function cancelViewportGripEdit() {
  if (!S.viewportGripDrag) return false;
  const lay = R.getActiveLayout(),
    d = S.viewportGripDrag;
  if (lay.viewports[d.index]) Object.assign(lay.viewports[d.index], C.cloneObj(d.original));
  S.viewportGripDrag = null;
  S.viewportGripHot = false;
  historyRollback?.();
  R.draw();
  log('VPGRIP: viewport frame edit cancelled');
  return true
}
export function updateViewportGripDrag() {
  if (!S.viewportGripDrag) return;
  const lay = R.getActiveLayout(),
    vp = lay.viewports[S.viewportGripDrag.index];
  if (!vp) return;
  const p = layoutWrd(mouse.x, mouse.y),
    o = S.viewportGripDrag.original,
    dx = p.x - S.viewportGripDrag.start.x,
    dy = p.y - S.viewportGripDrag.start.y,
    min = 8;
  let x = o.x,
    y = o.y,
    w = o.w,
    h = o.h,
    k = S.viewportGripDrag.kind;
  if (k === 'move') {
    x = o.x + dx;
    y = o.y + dy
  } else {
    if (k === 'left' || k === 'tl' || k === 'bl') {
      x = o.x + dx;
      w = o.w - dx
    }
    if (k === 'right' || k === 'tr' || k === 'br') {
      w = o.w + dx
    }
    if (k === 'top' || k === 'tl' || k === 'tr') {
      y = o.y + dy;
      h = o.h - dy
    }
    if (k === 'bottom' || k === 'bl' || k === 'br') {
      h = o.h + dy
    }
    if (w < min) {
      if (k === 'left' || k === 'tl' || k === 'bl') x = o.x + o.w - min;
      w = min
    }
    if (h < min) {
      if (k === 'top' || k === 'tl' || k === 'tr') y = o.y + o.h - min;
      h = min
    }
  }
  vp.x = x;
  vp.y = y;
  vp.w = w;
  vp.h = h;
}
export function layoutDimensionAtPoint(p) {
  const arr = currentLayoutObjects();
  if (S.mode === 'CENTERMARK') {
    const i = hitLayoutObject(p),
      o = arr[i];
    if (i < 0 || !o || !['circle', 'arc'].includes(o.type)) {
      log('CENTERMARK: select layout circle / arc');
      return
    }
    const ad = o.type === 'arc' ? arcData(o) : null,
      c = o.type === 'circle' ? o.c : ad?.c,
      r = o.type === 'circle' ? o.r : ad?.r;
    if (!c) {
      log('CENTERMARK: invalid arc');
      return
    }
    R.layoutPushObject({
      type: 'centermark',
      c: C.cloneObj(c),
      r,
      color: S.state.color,
      lw: S.state.lw,
      linetype: S.state.linetype,
      layer: S.layers.current
    });
    log('CENTERMARK placed in Layout');
    return
  }
  if (S.mode === 'DIMRADIUS' || S.mode === 'DIMDIAMETER') {
    const i = hitLayoutObject(p),
      o = arr[i];
    if (i < 0 || !o || !['circle', 'arc'].includes(o.type)) {
      log(`${S.mode}: select layout circle / arc`);
      return
    }
    const ad = o.type === 'arc' ? arcData(o) : null,
      c = o.type === 'circle' ? o.c : ad?.c,
      r = o.type === 'circle' ? o.r : ad?.r;
    if (!c) {
      log(`${S.mode}: invalid arc`);
      return
    }
    const pp = {
      x: c.x + r * .92,
      y: c.y - r * .38
    };
    R.layoutPushObject({
      type: 'dimension',
      dim: S.mode === 'DIMDIAMETER' ? 'diameter' : 'radius',
      c: C.cloneObj(c),
      r,
      p: pp,
      color: S.state.color,
      lw: S.state.lw,
      linetype: S.state.linetype,
      size: S.state.textSize || 22,
      layer: S.layers.current
    });
    log(`${S.mode} placed in Layout`);
    return
  }
  if (!S.dimPoints) S.dimPoints = [];
  S.dimPoints.push(C.cloneObj(p));
  if (S.mode === 'DIMLINEAR' || S.mode === 'DIMALIGNED') {
    if (S.dimPoints.length === 1) {
      log(`${S.mode}: specify second extension point`);
      return
    }
    if (S.dimPoints.length === 2) {
      log(`${S.mode}: specify dimension line location`);
      return
    }
    const a = S.dimPoints[0],
      b = S.dimPoints[1],
      q = S.dimPoints[2],
      axis = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? 'H' : 'V';
    R.layoutPushObject(R.makeDimObject(S.mode === 'DIMLINEAR' ? 'linear' : 'aligned', a, b, q, {
      axis,
      paperSpace: true,
      layout: S.layouts.current
    }));
    S.dimPoints = null;
    S.temp = null;
    log(`${S.mode} placed in Layout`);
    return
  }
  if (S.mode === 'DIMANGULAR') {
    if (S.dimPoints.length === 1) {
      log('DIMANGULAR: specify first arm point');
      return
    }
    if (S.dimPoints.length === 2) {
      log('DIMANGULAR: specify second arm point');
      return
    }
    const v = S.dimPoints[0],
      a = S.dimPoints[1],
      b = S.dimPoints[2],
      p3 = {
        x: v.x + (a.x - v.x + b.x - v.x) / 2,
        y: v.y + (a.y - v.y + b.y - v.y) / 2
      };
    R.layoutPushObject(R.makeDimObject('angle', a, b, p3, {
      v: C.cloneObj(v),
      a: C.cloneObj(a),
      b: C.cloneObj(b),
      paperSpace: true,
      layout: S.layouts.current
    }));
    S.dimPoints = null;
    S.temp = null;
    log('DIMANGULAR placed in Layout');
    return
  }
  if (S.mode === 'LEADER') {
    if (S.dimPoints.length === 1) {
      log('LEADER: specify landing point');
      return
    }
    const txt = prompt('Leader text', 'NOTE') || 'NOTE';
    R.layoutPushObject({
      type: 'leader',
      a: C.cloneObj(S.dimPoints[0]),
      b: C.cloneObj(S.dimPoints[1]),
      text: txt,
      color: S.state.color,
      lw: S.state.lw,
      linetype: S.state.linetype,
      size: S.state.textSize || 22,
      layer: S.layers.current
    });
    S.dimPoints = null;
    S.temp = null;
    log('LEADER placed in Layout');
    return
  }
}

function handleLayoutMouseDown(e, p) {
  if (S.viewportEdit) return false;
  const arr = currentLayoutObjects();
  if (S.mode === 'SELECT') {
    const li = hitLayoutObject(p);
    if (li >= 0) {
      S.selectedViewportIndex = -1;
      if (!e.shiftKey) S.selected.clear();
      addSelectionWithGroup(li);
      R.draw();
      log(`Layout object selected ${S.selected.size}. Paper Space annotation active`);
      return true
    }
    const vi = hitViewportFrame(mouse.x, mouse.y);
    if (vi >= 0) {
      S.activeViewportIndex = vi;
      S.selectedViewportIndex = vi;
      S.selected.clear();
      R.draw();
      log('Viewport frame selected. Drag grips to resize/move; double-click inside or type MSPACE to edit model');
      return true
    }
    if (!e.shiftKey) {
      S.selected.clear();
      S.selectedViewportIndex = -1
    }
    R.draw();
    log('LAYOUT: paper space. Click viewport border to select frame; double-click inside / MSPACE edits model');
    return false;
  }
  if (S.mode === 'ZOOMW') return false;
  if (isDimensionMode(S.mode)) {
    layoutDimensionAtPoint(p);
    return true
  }
  if (['LINE', 'XLINE', 'RECT', 'CIRCLE', 'DONUT', 'ELLIPSE', 'ELLIPSEARC', 'POLYGON'].includes(S.mode)) {
    if (!S.basePoint) {
      S.basePoint = p;
      log('LAYOUT ' + S.mode + ': specify next point');
      return true
    }
    if (S.temp) R.layoutPushObject(S.temp);
    if (S.mode === 'LINE') S.basePoint = S.temp?.b || p;
    else S.basePoint = null;
    S.temp = null;
    log('LAYOUT ' + S.mode + ' placed');
    return true
  }
  if (S.mode === 'IMAGEATTACH' || S.mode === 'IMAGE') {
    if (!S.bitmapPendingData) {
      bitmapFile?.click();
      log('PAPERIMAGE: choose bitmap / logo');
      return true
    }
    if (!S.basePoint) {
      S.basePoint = p;
      S.temp = null;
      log('PAPERIMAGE: specify opposite paper-space corner');
      return true
    }
    R.layoutPushObject({
      type: 'image',
      a: C.cloneObj(S.basePoint),
      b: C.cloneObj(p),
      src: S.bitmapPendingData,
      name: S.bitmapPendingName || 'paper image',
      opacity: S.bitmapDefaultOpacity,
      locked: false,
      color: S.state.color,
      lw: 1,
      externalRef: true,
      fit: S.bitmapFitMode,
      naturalW: S.bitmapPendingNatural.w || 0,
      naturalH: S.bitmapPendingNatural.h || 0,
      layer: 'REF'
    });
    S.basePoint = null;
    S.temp = null;
    log('PAPERIMAGE placed in Layout');
    return true
  }
  if (S.mode === 'POINT') {
    R.layoutPushObject({
      type: 'point',
      p,
      color: S.state.color,
      lw: S.state.lw,
      linetype: S.state.linetype
    });
    log('POINT placed in Layout');
    return true
  }
  if (S.mode === 'MTEXT') {
    if (!S.basePoint) {
      S.basePoint = C.cloneObj(p);
      S.temp = null;
      log('LAYOUT MTEXT: specify opposite corner [Height/Justify/Line spacing/Rotation/Style/Width]');
      return true
    }
    const a = C.cloneObj(S.basePoint),
      b = C.cloneObj(p),
      r = G.icadMTextWorldRect(a, b);
    S.basePoint = null;
    S.temp = null;
    if (Math.abs(a.x - b.x) <= geometryTolerance || Math.abs(a.y - b.y) <= geometryTolerance) {
      log('LAYOUT MTEXT: text window must have non-zero width and height');
      return true
    }
    const lr = layerRecord(S.layers.current);
    if (lr?.locked || lr?.frozen) {
      log(`LAYOUT MTEXT: current layer ${S.layers.current} is ${lr.locked?'locked':'frozen'}`);
      return true
    }
    const w = Math.max(20, r.maxx - r.minx),
      h = Math.max((S.state.textSize || 22) * 2, r.maxy - r.miny),
      rect = {
        minx: r.minx,
        miny: r.miny,
        maxx: r.minx + w,
        maxy: r.miny + h
      };
    G.icadOpenMTextEditor(rect, {
      text: '',
      font: S.state.textFont || 'Arial',
      size: S.state.textSize || 22,
      align: S.state.textAlign || 'left',
      lineSpacing: 1.25,
      color: S.state.color,
      byLayer: true
    }, fmt => {
      historyPrepare('MTEXT');
      R.layoutPushObject({
        type: 'mtext',
        p: {
          x: rect.minx,
          y: rect.miny + (fmt.size || 22)
        },
        text: fmt.text,
        size: fmt.size,
        font: fmt.font,
        align: fmt.align,
        lineSpacing: fmt.lineSpacing,
        mtextWidth: w,
        bold: fmt.bold,
        italic: fmt.italic,
        underline: fmt.underline,
        color: fmt.color,
        lw: S.state.lw || 1,
        linetype: S.state.linetype,
        layer: S.layers.current
      });
      if (typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(currentLayoutObjects());
      R.historyCommit();
      R.draw();
      log('MTEXT placed in Layout')
    }, () => log('MTEXT cancelled'));
    return true
  }
  if (S.mode === 'TEXT') {
    const t = prompt('Text', 'TEXT');
    if (t) {
      R.layoutPushObject({
        type: 'text',
        p,
        text: t,
        size: S.state.textSize || 22,
        font: S.state.textFont || 'Arial',
        align: S.state.textAlign || 'left',
        color: S.state.color,
        lw: S.state.lw || 1,
        linetype: S.state.linetype
      });
      log('TEXT placed in Layout')
    }
    return true
  }
  if (S.mode === 'TABLE') {
    if (!S.basePoint) {
      S.basePoint = p;
      log('LAYOUT TABLE: specify opposite corner');
      return true
    } else {
      const a = S.basePoint;
      S.basePoint = null;
      icadTableCreate(a, p, {
        paperSpace: true
      });
      return true
    }
  }
  if (S.mode === 'BOUNDARY' || S.mode === 'HATCH' || S.mode === 'GRADIENT') {
    const i = hitLayoutObject(p);
    if (i > -1) {
      S.selected.clear();
      S.selected.add(i);
      if (S.mode === 'BOUNDARY' && window.__iCAD_P1__?.makeBoundary) {
        const n = window.__iCAD_P1__.makeBoundary('SELECTED');
        if (n > 0) log('BOUNDARY created in Layout');
        else log('BOUNDARY: selected Layout object must form a valid closed boundary')
      } else if (S.mode === 'HATCH' && window.__iCAD_P1__?.applyHatch) {
        const n = window.__iCAD_P1__.applyHatch();
        if (n > 0) log('HATCH created in Layout');
        else log('HATCH: selected Layout object must form a valid closed boundary')
      } else if (S.mode === 'GRADIENT' && window.__iCAD_P1__?.applyGradient) {
        const n = window.__iCAD_P1__.applyGradient();
        if (n > 0) log('GRADIENT created in Layout');
        else log('GRADIENT: selected Layout object must form a valid closed boundary')
      } else log(S.mode + ': drafting boundary/fill authority unavailable')
    } else log(S.mode + ': select layout closed object');
    return true
  }
  if (S.mode === 'ERASE') {
    eraseSelectHit(hitLayoutObject(p));
    return true
  }
  if (S.mode === 'MOVE' || S.mode === 'COPY' || S.mode === 'STRETCH') {
    if (!S.selected.size) {
      let i = hitLayoutObject(p);
      if (i > -1) {
        S.selected.add(i);
        R.draw();
        log(S.mode + ': specify base point for Layout object')
      } else log(S.mode + ': select Layout object first');
      return true
    }
    if (!S.opBase) {
      S.opBase = p;
      S.ghost = null;
      log(S.mode + ': specify second point');
      return true
    }
    let dx = p.x - S.opBase.x,
      dy = p.y - S.opBase.y;
    if (S.mode === 'MOVE' || S.mode === 'STRETCH') {
      S.selected.forEach(i => R.moveObj(arr[i], dx, dy));
      log(S.mode + ' Layout done')
    } else {
      let added = [];
      S.selected.forEach(i => {
        let o = cloneLayoutObject(arr[i]);
        R.moveObj(o, dx, dy);
        arr.push(o);
        added.push(arr.length - 1)
      });
      S.selected.clear();
      added.forEach(i => S.selected.add(i));
      log('COPY Layout done')
    }
    S.opBase = null;
    S.ghost = null;
    R.draw();
    return true
  }
  if (S.mode === 'ROTATE' || S.mode === 'SCALE') {
    if (!S.selected.size) {
      let i = hitLayoutObject(p);
      if (i > -1) {
        S.selected.add(i);
        R.draw();
        log(S.mode + ': specify base point for Layout object')
      } else log(S.mode + ': select Layout object first');
      return true
    }
    if (!S.opBase) {
      S.opBase = p;
      S.ghost = null;
      log(S.mode + ': specify action point');
      return true
    }
    if (S.mode === 'ROTATE') {
      let ang = Math.atan2(p.y - S.opBase.y, p.x - S.opBase.x);
      S.selected.forEach(i => {
        arr[i] = R.rotateObj(arr[i], S.opBase, ang)
      });
      log('ROTATE Layout done')
    } else {
      let f = Math.max(.05, dist(S.opBase, p) / (S.grid * 3));
      S.selected.forEach(i => {
        arr[i] = R.scaleObj(arr[i], S.opBase, f)
      });
      log('SCALE Layout done ' + f.toFixed(2))
    }
    S.opBase = null;
    S.ghost = null;
    R.draw();
    return true
  }
  if (S.mode === 'MATCHPROP') {
    let i = hitLayoutObject(p);
    if (i < 0) {
      log('MATCHPROP: select Layout source or target');
      return true
    }
    if (S.matchSource === null) {
      S.matchSource = i;
      S.selected.clear();
      S.selected.add(i);
      R.draw();
      log('MATCHPROP: select Layout target object')
    } else {
      R.copyProps(arr[S.matchSource], arr[i]);
      S.selected.clear();
      S.selected.add(i);
      S.matchSource = null;
      R.draw();
      log('MATCHPROP Layout done')
    }
    return true
  }
  if (['OFFSET', 'TRIM', 'EXTEND', 'JOIN', 'BREAK', 'BREAKPOINT'].includes(S.mode)) {
    log('LAYOUT: this geometry edit remains Model-space only. Use MSPACE for model geometry.');
    return true
  }
  return false;
}
