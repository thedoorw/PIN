// Split part of 004-08-viewport-layout.js (health close-out, statement order preserved).
import {
  geometryTolerance
} from './004-01-state-history-grammar-data.js';
import {
  activeEditObjects,
  activeSelectedObjects,
  activeSelectionLabel,
  currentLayoutObjects,
  dimFmt,
  dist,
  isLayoutObjectEditing,
  log,
  namedColors,
  objectColor,
  resolveColor,
  spaceLabel
} from './004-02-grammar-shell-mode.js';
import {
  downloadText
} from './004-06-poster-production.js';
import {
  applyActiveLayoutPaper,
  clonePaperState,
  currentViewport,
  defaultViewport,
  ensureDefaultViewport,
  ensureObjectLayer,
  fitActiveViewportToModel,
  paperDims,
  resetDefaultViewport,
  sanitizeLayoutName,
  syncActiveLayoutPaper,
  updateSpaceTabs
} from './004-07-file-recipe.js';
import {
  VL
} from './004-08-context.js';
import {
  C,
  R,
  S
} from './state.js';

C.setViewportTiling = setViewportTiling;
C.addViewport = addViewport;
C.deleteActiveViewport = deleteActiveViewport;
C.setActiveViewportLock = setActiveViewportLock;
C.setViewportFrame = setViewportFrame;
C.setActiveViewportScale = setActiveViewportScale;
C.handleViewportCommand = handleViewportCommand;
C.layoutInfo = layoutInfo;
C.switchLayoutByName = switchLayoutByName;
C.handleLayoutCommand = handleLayoutCommand;
C.plotStyleSummary = plotStyleSummary;
C.handlePlotStyle = handlePlotStyle;
C.layerManagerPanel = layerManagerPanel;
C.layerQaStatus = layerQaStatus;
C.selectByLayer = selectByLayer;
C.objectListPanel = objectListPanel;
C.sheetReportPanel = sheetReportPanel;
C.duplicateKey = duplicateKey;
C.overkillDuplicates = overkillDuplicates;
C.exportAllLayoutsPNG = exportAllLayoutsPNG;
C.argsToRest = argsToRest;
C.managerHubPanel = managerHubPanel;
C.propertyManagerPanel = propertyManagerPanel;
C.handleTextStyle = handleTextStyle;
C.handleDimStyle = handleDimStyle;
C.titleTemplateManager = titleTemplateManager;
C.sheetSetPanel = sheetSetPanel;
C.batchExportReport = batchExportReport;
C.preflightReport = preflightReport;
C.exportManifestJson = exportManifestJson;
C.isZeroObject = isZeroObject;
C.simplifyPts = simplifyPts;
C.simplifyObjectGeometry = simplifyObjectGeometry;
C.geometryRepair = geometryRepair;
C.endpointNear = endpointNear;
C.joinAllLines = joinAllLines;
C.closeGaps = closeGaps;
C.simplifyPolylines = simplifyPolylines;
C.flattenDrawing = flattenDrawing;
C.setGripMode = setGripMode;
C.setPlotPreview = setPlotPreview;
C.setCropMarks = setCropMarks;
C.setRegistrationMarks = setRegistrationMarks;
C.plotQaStatus = plotQaStatus;
C.boolFromArg = boolFromArg;
C.handleTitleFields = handleTitleFields;
C.updateTitleBlockObjects = updateTitleBlockObjects;
// ===== platform/core/004-08-viewport-layout.js =====
export function makeViewport(x, y, w, h, name = 'Viewport', auto = false) {
  return {
    type: 'viewport',
    name,
    x,
    y,
    w: Math.max(8, w),
    h: Math.max(8, h),
    view: {
      x: Math.max(8, w) / 2,
      y: Math.max(8, h) / 2,
      s: 1
    },
    locked: false,
    auto
  }
}

/** @param {any} count */
function setViewportTiling(count = 1) {
  count = Math.max(1, Math.min(4, parseInt(count) || 1));
  const lay = R.getActiveLayout(),
    d = paperDims(),
    m = Math.max(8, Math.min(20, d.w * .08, d.h * .08)),
    gap = Math.max(4, Math.min(d.w, d.h) * .025);
  const area = {
    x: m,
    y: m,
    w: Math.max(20, d.w - m * 2),
    h: Math.max(20, d.h - m * 2)
  };
  let vps = [];
  if (count === 1) vps = [makeViewport(area.x, area.y, area.w, area.h, 'Viewport 1', true)];
  if (count === 2) {
    const w = (area.w - gap) / 2;
    vps = [makeViewport(area.x, area.y, w, area.h, 'Viewport 1', true), makeViewport(area.x + w + gap, area.y, w, area.h, 'Viewport 2', true)]
  }
  if (count === 3) {
    const w = (area.w - gap) / 2,
      h = (area.h - gap) / 2;
    vps = [makeViewport(area.x, area.y, w, h, 'Viewport 1', true), makeViewport(area.x + w + gap, area.y, w, h, 'Viewport 2', true), makeViewport(area.x, area.y + h + gap, area.w, h, 'Viewport 3', true)]
  }
  if (count === 4) {
    const w = (area.w - gap) / 2,
      h = (area.h - gap) / 2;
    vps = [makeViewport(area.x, area.y, w, h, 'Viewport 1', true), makeViewport(area.x + w + gap, area.y, w, h, 'Viewport 2', true), makeViewport(area.x, area.y + h + gap, w, h, 'Viewport 3', true), makeViewport(area.x + w + gap, area.y + h + gap, w, h, 'Viewport 4', true)]
  }
  lay.viewports = vps;
  S.activeViewportIndex = 0;
  lay.viewports.forEach((_, i) => {
    S.activeViewportIndex = i;
    fitActiveViewportToModel()
  });
  S.activeViewportIndex = 0;
  updateSpaceTabs();
  R.draw();
  log(`VPORT ${count}: tiled viewport layout created`)
}

function addViewport() {
  const lay = R.getActiveLayout(),
    d = paperDims(),
    n = lay.viewports.length + 1,
    m = Math.max(8, Math.min(18, d.w * .07, d.h * .07));
  const w = Math.max(35, d.w * .42),
    h = Math.max(35, d.h * .36),
    x = Math.min(d.w - w - m, m + (n - 1) * 8),
    y = Math.min(d.h - h - m, m + (n - 1) * 8);
  lay.viewports.push(makeViewport(Math.max(m, x), Math.max(m, y), w, h, 'Viewport ' + n, false));
  S.activeViewportIndex = lay.viewports.length - 1;
  fitActiveViewportToModel();
  updateSpaceTabs();
  R.draw();
  log('VPORTADD: viewport added')
}

function deleteActiveViewport() {
  const lay = R.getActiveLayout();
  ensureDefaultViewport();
  if (lay.viewports.length <= 1) {
    log('VPORTDEL: keep at least one viewport');
    return
  }
  lay.viewports.splice(S.activeViewportIndex, 1);
  S.activeViewportIndex = Math.max(0, Math.min(S.activeViewportIndex, lay.viewports.length - 1));
  S.selectedViewportIndex = -1;
  S.viewportEdit = false;
  S.view = S.layoutView;
  updateSpaceTabs();
  R.draw();
  log('VPORTDEL: active viewport deleted')
}

function setActiveViewportLock(v) {
  const vp = currentViewport();
  vp.locked = !!v;
  R.draw();
  log(`VPLOCK ${vp.locked?'ON':'OFF'}`)
}

function setViewportFrame(v) {
  S.plotSettings.viewportFrame = !!v;
  R.draw();
  log(`VPORTFRAME ${S.plotSettings.viewportFrame?'ON':'OFF'}`)
}

function setActiveViewportScale(v) {
  const n = parseFloat(v);
  if (!Number.isFinite(n) || n <= 0) {
    log(`VPSCALE ${currentViewport().view.s.toFixed(4)}. Use VPSCALE 1 or 0.5`);
    return
  }
  const vp = currentViewport();
  vp.view.s = Math.max(.001, Math.min(200, n));
  if (S.viewportEdit) S.view = vp.view;
  R.draw();
  log(`VPSCALE ${vp.view.s}`)
}

function handleViewportCommand(args = []) {
  const a = String(args[0] || '').toUpperCase(),
    b = args[1];
  if (['2', '3', '4'].includes(a)) {
    setViewportTiling(parseInt(a));
    return
  }
  if (['ADD', 'NEW', 'CREATE'].includes(a)) {
    addViewport();
    return
  }
  if (['DEL', 'DELETE', 'REMOVE'].includes(a)) {
    deleteActiveViewport();
    return
  }
  if (['LOCK', 'L'].includes(a)) {
    setActiveViewportLock(!(String(b || 'ON').toUpperCase() === 'OFF'));
    return
  }
  if (['UNLOCK', 'U'].includes(a)) {
    setActiveViewportLock(false);
    return
  }
  if (['SCALE', 'S'].includes(a)) {
    setActiveViewportScale(b);
    return
  }
  if (['FRAME'].includes(a)) {
    setViewportFrame(!['OFF', '0', 'FALSE'].includes(String(b || 'ON').toUpperCase()));
    return
  }
  resetDefaultViewport();
  fitActiveViewportToModel();
}

function layoutInfo() {
  const names = R.layoutNames();
  const details = names.map(n => `${n}${n===S.layouts.current?'*':''}:${(S.layouts.items[n].viewports||[]).length}vp/${(S.layouts.items[n].layoutObjects||[]).length}lo`).join(' | ');
  log(`LAYOUTLIST: ${details}`)
}

function switchLayoutByName(name) {
  syncActiveLayoutPaper();
  const key = sanitizeLayoutName(name);
  if (!S.layouts.items[key]) {
    log('LAYOUT SET: not found. Use LAYOUT NEW ' + key);
    return
  }
  S.layouts.current = key;
  applyActiveLayoutPaper();
  S.activeViewportIndex = 0;
  ensureDefaultViewport();
  R.switchToLayoutSpace(true);
  log('LAYOUT SET: ' + key)
}
export function handleLayoutCommand(args = []) {
  const a = String(args[0] || '').toUpperCase();
  if (!a) {
    R.switchToLayoutSpace(true);
    return
  }
  if (['LIST', 'INFO', '?'].includes(a)) {
    layoutInfo();
    return
  }
  if (['NEW', 'CREATE'].includes(a)) {
    syncActiveLayoutPaper();
    const key = sanitizeLayoutName(args[1]);
    S.layouts.items[key] = {
      name: key,
      paper: clonePaperState(),
      viewports: [defaultViewport()],
      layoutObjects: [],
      titleFields: {
        ...S.titleBlockDefaults,
        sheet: key + '-01'
      }
    };
    S.layouts.current = key;
    applyActiveLayoutPaper();
    S.activeViewportIndex = 0;
    R.switchToLayoutSpace(true);
    log('LAYOUT NEW: ' + key);
    return
  }
  if (['SET', 'GO', 'CURRENT'].includes(a)) {
    switchLayoutByName(args[1]);
    return
  }
  if (['DUP', 'DUPLICATE', 'COPY'].includes(a)) {
    syncActiveLayoutPaper();
    const key = sanitizeLayoutName(args[1] || ((S.layouts.current || 'Layout') + '_copy'));
    S.layouts.items[key] = JSON.parse(JSON.stringify(R.getActiveLayout()));
    S.layouts.items[key].name = key;
    S.layouts.current = key;
    applyActiveLayoutPaper();
    S.activeViewportIndex = 0;
    R.switchToLayoutSpace(true);
    log('LAYOUT DUP: ' + key);
    return
  }
  if (['RENAME', 'REN'].includes(a)) {
    const key = sanitizeLayoutName(args[1]);
    if (!key) {
      log('LAYOUT RENAME: enter new name');
      return
    }
    syncActiveLayoutPaper();
    S.layouts.items[key] = R.getActiveLayout();
    S.layouts.items[key].name = key;
    delete S.layouts.items[S.layouts.current];
    S.layouts.current = key;
    updateSpaceTabs();
    R.draw();
    log('LAYOUT RENAME: ' + key);
    return
  }
  if (['DELETE', 'DEL'].includes(a)) {
    const names = R.layoutNames();
    if (names.length <= 1) {
      log('LAYOUT DELETE: keep at least one layout');
      return
    }
    const old = S.layouts.current;
    delete S.layouts.items[old];
    S.layouts.current = R.layoutNames()[0];
    applyActiveLayoutPaper();
    S.activeViewportIndex = 0;
    R.switchToLayoutSpace(true);
    log('LAYOUT DELETE: ' + old);
    return
  }
  switchLayoutByName(args[0]);
}
export function colorToRgbValue(c) {
  c = String(c || '').trim();
  if (c.toUpperCase() === 'BYLAYER') c = resolveColor(c);
  if (namedColors[c.toUpperCase()]) c = namedColors[c.toUpperCase()];
  const hex = c.match(/^#?([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return {
      r: (n >> 16) & 255,
      g: (n >> 8) & 255,
      b: n & 255
    }
  }
  const rgb = c.match(/rgba?\(([^)]+)\)/i);
  if (rgb) {
    const a = rgb[1].split(',').map(x => parseFloat(x));
    return {
      r: Math.max(0, Math.min(255, a[0] || 0)),
      g: Math.max(0, Math.min(255, a[1] || 0)),
      b: Math.max(0, Math.min(255, a[2] || 0))
    }
  }
  return {
    r: 255,
    g: 255,
    b: 255
  };
}
export function rgbHex(r, g, b) {
  const h = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b)
}
export function grayFromColor(c) {
  const v = colorToRgbValue(c),
    g = v.r * .299 + v.g * .587 + v.b * .114;
  return rgbHex(g, g, g)
}
export function plotStrokeColor(o) {
  const col = objectColor(o);
  const mode = String(S.plotStyle.mode || 'COLOR').toUpperCase();
  if (S.plotStyle.monochrome || mode === 'MONO' || mode === 'MONOCHROME') return (S.paper.bg === '#ffffff' || S.paper.bg === 'transparent') ? '#000000' : '#ffffff';
  if (S.plotStyle.grayscale || mode === 'GRAY' || mode === 'GREY' || mode === 'GRAYSCALE') return grayFromColor(col);
  return col;
}
export function plotLineweight(o, s) {
  const scale = Number.isFinite(S.plotStyle.lineweightScale) ? S.plotStyle.lineweightScale : 1;
  const minlw = Number.isFinite(S.plotStyle.minLineweight) ? S.plotStyle.minLineweight : 0.12;
  let lw = R.resolveLineweight(o) * scale * s;
  if (S.plotStyle.hairline) lw = Math.max(.5, 0.08 * s);
  return Math.max(.5, minlw * s, lw);
}
export function plotStyleSummary() {
  return `${S.plotStyle.mode||'COLOR'} / ${S.plotStyle.profile||'SCREEN'} / lw×${S.plotStyle.lineweightScale} / min ${S.plotStyle.minLineweight}mm / hairline ${S.plotStyle.hairline?'ON':'OFF'}`
}

function handlePlotStyle(args = []) {
  const a = String(args[0] || 'INFO').toUpperCase(),
    b = args[1];
  if (['INFO', '?', 'LIST'].includes(a)) {
    VL.showHelpPanel('iCAD V0.98 Plot Style', [{
        heading: 'Current Plot Style',
        lines: [plotStyleSummary(), `Viewport frame: ${S.plotSettings.viewportFrame?'ON':'OFF'}`, `Crop marks: ${S.plotSettings.cropMarks?'ON':'OFF'}`, `Registration marks: ${S.plotSettings.registrationMarks?'ON':'OFF'}`]
      },
      {
        heading: 'Commands',
        lines: ['`PLOTSTYLE COLOR` original object / layer colors.', '`PLOTSTYLE MONO` black/white construction export.', '`PLOTSTYLE GRAY` grayscale export.', '`PLOTSTYLE HAIRLINE ON / OFF` force thin technical line output.', '`PLOTSTYLE LWSCALE 0.75` scale lineweights for print.', '`PLOTSTYLE MINLW 0.12` set minimum plotted lineweight in mm.', '`PLOTSTYLE RESET` restore safe defaults.']
      }
    ]);
    log('PLOTSTYLE: ' + plotStyleSummary());
    return
  }
  if (['COLOR', 'COLOUR'].includes(a)) {
    S.plotStyle.mode = 'COLOR';
    S.plotStyle.monochrome = false;
    S.plotStyle.grayscale = false;
    S.plotStyle.hairline = false;
    S.plotStyle.profile = 'COLOR';
    R.draw();
    log('PLOTSTYLE COLOR');
    return
  }
  if (['MONO', 'BLACK', 'MONOCHROME', 'BW'].includes(a)) {
    S.plotStyle.mode = 'MONO';
    S.plotStyle.monochrome = true;
    S.plotStyle.grayscale = false;
    S.plotStyle.profile = 'MONO';
    R.draw();
    log('PLOTSTYLE MONO: export strokes become black/white');
    return
  }
  if (['GRAY', 'GREY', 'GRAYSCALE', 'GREYSCALE'].includes(a)) {
    S.plotStyle.mode = 'GRAY';
    S.plotStyle.monochrome = false;
    S.plotStyle.grayscale = true;
    S.plotStyle.profile = 'GRAY';
    R.draw();
    log('PLOTSTYLE GRAY: export strokes become grayscale');
    return
  }
  if (['HAIRLINE', 'HAIR'].includes(a)) {
    S.plotStyle.hairline = boolFromArg(b, !S.plotStyle.hairline);
    R.draw();
    log(`PLOTSTYLE HAIRLINE ${S.plotStyle.hairline?'ON':'OFF'}`);
    return
  }
  if (['LWSCALE', 'LINEWEIGHTSCALE', 'SCALE'].includes(a)) {
    const n = parseFloat(b);
    if (!Number.isFinite(n) || n <= 0) {
      log(`PLOTSTYLE LWSCALE current ${S.plotStyle.lineweightScale}`);
      return
    }
    S.plotStyle.lineweightScale = Math.max(.05, Math.min(20, n));
    R.draw();
    log(`PLOTSTYLE LWSCALE ${S.plotStyle.lineweightScale}`);
    return
  }
  if (['MINLW', 'MINLINEWEIGHT', 'MIN'].includes(a)) {
    const n = parseFloat(b);
    if (!Number.isFinite(n) || n < 0) {
      log(`PLOTSTYLE MINLW current ${S.plotStyle.minLineweight}mm`);
      return
    }
    S.plotStyle.minLineweight = Math.max(0, Math.min(5, n));
    R.draw();
    log(`PLOTSTYLE MINLW ${S.plotStyle.minLineweight}mm`);
    return
  }
  if (['INK', 'INKLIMIT'].includes(a)) {
    const n = parseFloat(b);
    if (!Number.isFinite(n) || n <= 0) {
      log(`PLOTSTYLE INKLIMIT current ${S.plotStyle.inkLimit}%`);
      return
    }
    S.plotStyle.inkLimit = Math.max(10, Math.min(400, n));
    log(`PLOTSTYLE INKLIMIT ${S.plotStyle.inkLimit}%`);
    return
  }
  if (['RESET', 'DEFAULT'].includes(a)) {
    S.plotStyle = {
      mode: 'COLOR',
      profile: 'SCREEN',
      monochrome: false,
      grayscale: false,
      hairline: false,
      minLineweight: 0.12,
      lineweightScale: 1,
      inkLimit: 100,
      strokeOverprint: false
    };
    R.draw();
    log('PLOTSTYLE RESET');
    return
  }
  log('PLOTSTYLE: use COLOR / MONO / GRAY / HAIRLINE / LWSCALE / MINLW / RESET');
}
export function layerObjectCounts() {
  const counts = {};
  S.objects.forEach(o => {
    const l = ensureObjectLayer(o);
    counts[l] = (counts[l] || 0) + 1
  });
  currentLayoutObjects().forEach(o => {
    const l = ensureObjectLayer(o);
    counts[l] = (counts[l] || 0) + 1
  });
  return counts
}

function layerManagerPanel() {
  const counts = layerObjectCounts();
  const rows = Object.keys(S.layers.items).sort().map(k => {
    const l = S.layers.items[k];
    return `\`${k}\` color ${l.color||'#fff'} / ${l.visible===false?'OFF':'ON'} / ${l.locked?'LOCK':'UNLOCK'} / ${counts[k]||0} obj`
  });
  VL.showHelpPanel('iCAD V0.98 Layer Manager', [{
      heading: 'Current Layer',
      lines: [`Current: ${S.layers.current}`, `Active edit target: ${activeSelectionLabel()}`, `Model objects: ${S.objects.length}`, `Layout objects: ${currentLayoutObjects().length}`]
    },
    {
      heading: 'Layers',
      lines: rows.length ? rows : ['No layers']
    },
    {
      heading: 'Commands',
      lines: ['`LAYER NEW name` 建立並切換圖層。', '`LAYER COLOR name RED` 設定圖層顏色。', '`LAYER LOCK name` / `LAYER UNLOCK name` 鎖定或解鎖。', '`LAYER OFF name` / `LAYER ON name` 隱藏或顯示。', '`SELECTLAYER DIM` 選取目前編輯空間中該圖層的物件。', '`LAYERQA` 檢查圖層狀態。']
    }
  ]);
  log('LAYMAN: Layer Manager panel opened');
}

function layerQaStatus() {
  const counts = layerObjectCounts(),
    names = Object.keys(S.layers.items),
    off = names.filter(k => S.layers.items[k].visible === false),
    locked = names.filter(k => S.layers.items[k].locked),
    empty = names.filter(k => !counts[k] && k !== '0');
  log(`LAYERQA V0.98: layers ${names.length}, current ${S.layers.current}, off ${off.length?off.join('/'):'none'}, locked ${locked.length?locked.join('/'):'none'}, empty ${empty.length?empty.join('/'):'none'}`)
}

function selectByLayer(name) {
  const target = String(name || S.layers.current || '0').trim().toUpperCase();
  const arr = activeEditObjects();
  S.selected.clear();
  arr.forEach((o, i) => {
    if (ensureObjectLayer(o).toUpperCase() === target) S.selected.add(i)
  });
  R.draw();
  log(`SELECTLAYER ${target}: ${S.selected.size} ${activeSelectionLabel()}(s) selected`);
}

function objectListPanel() {
  const arr = activeEditObjects();
  const lines = arr.slice(0, 35).map((o, i) => {
    const b = R.bbox(o);
    return `#${i} ${o.type} / layer ${ensureObjectLayer(o)} / ${objectColor(o)} / bbox ${dimFmt(b.minx)},${dimFmt(b.miny)}-${dimFmt(b.maxx)},${dimFmt(b.maxy)}${S.selected.has(i)?' / SELECTED':''}`
  });
  VL.showHelpPanel('iCAD V0.98 Object List', [{
      heading: 'Active Object List',
      lines: lines.length ? lines : ['No active objects in this edit space.']
    },
    {
      heading: 'Scope',
      lines: [`Space: ${spaceLabel()}`, `List target: ${isLayoutObjectEditing()?'Layout objects':'Model objects'}`, `Total shown: ${Math.min(35,arr.length)} / ${arr.length}`]
    }
  ]);
  log('OBJECTLIST: panel opened');
}

function sheetReportPanel() {
  syncActiveLayoutPaper();
  const lines = R.layoutNames().map(n => {
    const lay = S.layouts.items[n],
      pp = lay.paper || S.paper;
    const d = (pp.orientation === 'LANDSCAPE' && pp.h > pp.w) ? {
      w: pp.h,
      h: pp.w
    } : {
      w: pp.w,
      h: pp.h
    };
    return `\`${n}\` ${pp.name||'Paper'} ${pp.orientation||'PORTRAIT'} ${d.w}×${d.h}mm / ${(lay.viewports||[]).length} vp / ${(lay.layoutObjects||[]).length} paper obj`
  });
  VL.showHelpPanel('iCAD V0.98 Sheet Report', [{
      heading: 'Layouts',
      lines
    },
    {
      heading: 'Plot',
      lines: [`Preset: ${plotStyleSummary()}`, `Paper bg: ${S.paper.bg}`, `DPI: ${S.paper.dpi}`, `Bleed: ${S.paper.bleed}mm`, `Viewport frame: ${S.plotSettings.viewportFrame?'ON':'OFF'}`, `Crop / Reg: ${S.plotSettings.cropMarks?'ON':'OFF'} / ${S.plotSettings.registrationMarks?'ON':'OFF'}`]
    },
    {
      heading: 'Export',
      lines: ['`PLOTQA` 檢查目前 Layout。', '`PNGALL300` 逐張輸出所有 Layout 的 PNG。', '`PLOTSTYLE MONO` 或 `PLOTSTYLE GRAY` 可在不改原物件色彩下套用輸出樣式。']
    }
  ]);
  log('SHEETREPORT: panel opened');
}

function duplicateKey(o) {
  if (!o) return null;
  const q = n => Math.round(Number(n || 0) * 1000) / 1000;
  if (o.type === 'line') {
    const a = [q(o.a.x), q(o.a.y)],
      b = [q(o.b.x), q(o.b.y)],
      s1 = a.join(','),
      s2 = b.join(',');
    return 'line:' + [s1, s2].sort().join('|')
  }
  if (o.type === 'rect') return `rect:${q(Math.min(o.a.x,o.b.x))},${q(Math.min(o.a.y,o.b.y))},${q(Math.max(o.a.x,o.b.x))},${q(Math.max(o.a.y,o.b.y))}`;
  if (o.type === 'circle') return `circle:${q(o.c.x)},${q(o.c.y)},${q(o.r)}`;
  if (o.type === 'text' || o.type === 'mtext') return `${o.type}:${q(o.p.x)},${q(o.p.y)}:${String(o.text||'')}`;
  return null;
}

function overkillDuplicates() {
  const arr = activeEditObjects(),
    seen = new Map(),
    remove = [];
  arr.forEach((o, i) => {
    const k = duplicateKey(o);
    if (!k) return;
    if (seen.has(k)) remove.push(i);
    else seen.set(k, i)
  });
  for (const i of remove.reverse()) arr.splice(i, 1);
  S.selected.clear();
  R.draw();
  log(`OVERKILL V0.98: removed ${remove.length} duplicate ${activeSelectionLabel()}(s)`)
}

function exportAllLayoutsPNG(dpi = 300) {
  dpi = Number.isFinite(dpi) ? dpi : 300;
  syncActiveLayoutPaper();
  const old = S.layouts.current;
  let count = 0;
  for (const name of R.layoutNames()) {
    S.layouts.current = name;
    applyActiveLayoutPaper();
    ensureDefaultViewport();
    const r = VL.paperRasterCanvas(dpi, {
      includeBleed: false
    });
    if (!r) continue;
    const a = document.createElement('a');
    a.href = r.canvas.toDataURL('image/png');
    a.download = `iCAD_${name}_${S.paper.name}_${S.paper.orientation}_trim_${r.spec.dpi}dpi_${r.spec.pxW}x${r.spec.pxH}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    count++;
  }
  S.layouts.current = old;
  applyActiveLayoutPaper();
  updateSpaceTabs();
  R.draw();
  log(`PNGALL${dpi}: exported ${count} layout PNG file(s)`);
}

function argsToRest(args) {
  return (args || []).join(' ').trim()
}

function managerHubPanel() {
  VL.showHelpPanel('iCAD V0.98 Manager Hub', [{
      heading: 'Core Managers',
      lines: ['`LAYMAN` Layer Manager。', '`PROPMAN` Property Manager。', '`LMAN` Layout Manager。', '`TEXTSTYLE` Text Style Manager。', '`DIMSTYLE` Dimension Style Manager。', '`TITLETEMPLATE` Title Block Template Manager。', '`SHEETSET` Sheet Set Manager。']
    },
    {
      heading: 'CAD Core QA',
      lines: ['`GEOMQA` 幾何檢查。', '`GEOMREPAIR` 修復零長度與無效物件。', '`JOINALL` 合併端點相接的線段。', '`CLOSEGAPS 1` 關閉小間隙。', '`POLYSIMPLIFY` 清理 polyline 重複與共線點。', '`PREFLIGHT` 輸出前完整檢查。']
    },
    {
      heading: 'Direct Editing',
      lines: ['`MODELGRIPQA` 檢查 Model grip editing。', '`GRIPMODE MODEL ON/OFF` 控制 Model grips。', 'Layout 與 Viewport grips 延續 V0.70，可直接拖曳紙空間物件與 viewport frame。']
    },
    {
      heading: 'Batch Output',
      lines: ['`SHEETREPORT` 查看 Layout 報告。', '`BATCHQA` 檢查多 Layout 批次輸出。', '`PNGALL300` 批次輸出所有 Layout。', '`EXPORTMANIFEST` 匯出 JSON manifest。']
    }
  ]);
  log('MANAGER V0.98: hub opened');
}

function propertyManagerPanel() {
  const sel = activeSelectedObjects();
  const rows = sel.slice(0, 20).map((o, i) => `#${i+1} ${o.type} / layer ${ensureObjectLayer(o)} / color ${o.color||'BYLAYER'} → ${objectColor(o)} / lw ${o.lw||'BYLAYER'} / lt ${o.linetype||'BYLAYER'}`);
  VL.showHelpPanel('iCAD V0.98 Property Manager', [{
      heading: 'Current Properties',
      lines: [`Layer: ${S.layers.current}`, `Color: ${S.state.color}`, `Lineweight: ${S.state.lw}`, `Linetype: ${S.state.linetype}`, `Fill: ${S.state.fill}`, `Text: ${S.state.textFont} / ${S.state.textSize} / ${S.state.textAlign}`]
    },
    {
      heading: 'Selection',
      lines: rows.length ? rows : ['No selected object. Use SELECT, then PROPMAN.']
    },
    {
      heading: 'Commands',
      lines: ['`COLOR RED` / `COLOR #336699` / `COLOR BYLAYER`。', '`LW 2` / `LT DASHED` 設定目前性質。', '`APPLYPROP` 套到選取物件。', '`MATCHPROP` 複製性質。', '`FILL #cfe2f3` / `NOFILL` 管理填色。']
    }
  ]);
  log('PROPMAN: Property Manager panel opened');
}

function handleTextStyle(args = [], rest = '') {
  const a = String(args[0] || 'INFO').toUpperCase();
  if (['INFO', 'LIST', '?'].includes(a)) {
    const rows = Object.keys(S.textStyles.items).map(k => {
      const s = S.textStyles.items[k];
      return `\`${k}\` font ${s.font} / size ${s.size} / align ${s.align}${k===S.textStyles.current?' / CURRENT':''}`
    });
    VL.showHelpPanel('iCAD V0.98 Text Style Manager', [{
      heading: 'Text Styles',
      lines: rows
    }, {
      heading: 'Commands',
      lines: ['`TEXTSTYLE SET Title` 套用文字樣式。', '`TEXTSTYLE NEW Label Arial 18 left` 新增樣式。', '`TEXTSTYLE UPDATE Standard` 以目前文字設定更新樣式。', '`TEXTSIZE 18` / `TEXTFONT Arial` / `TEXTALIGN CENTER` 仍可直接操作。']
    }]);
    log(`TEXTSTYLE current ${S.textStyles.current}`);
    return;
  }
  if (['SET', 'CURRENT', 'USE'].includes(a)) {
    const name = args[1] || S.textStyles.current,
      s = S.textStyles.items[name] || S.textStyles.items[String(name).toLowerCase()] || null;
    if (!s) {
      log('TEXTSTYLE SET: style not found');
      return
    }
    S.textStyles.current = s.name;
    S.state.textFont = s.font;
    S.state.textSize = s.size;
    S.state.textAlign = s.align;
    log(`TEXTSTYLE SET ${s.name}`);
    return;
  }
  if (['NEW', 'CREATE'].includes(a)) {
    const name = args[1] || prompt('Text style name', 'Label');
    if (!name) {
      log('TEXTSTYLE NEW: enter name');
      return
    }
    const font = args[2] || S.state.textFont || 'Arial',
      size = parseFloat(args[3] || S.state.textSize || 22),
      align = (args[4] || S.state.textAlign || 'left').toLowerCase();
    S.textStyles.items[name] = {
      name,
      font,
      size: Number.isFinite(size) ? size : 22,
      align: ['left', 'center', 'right'].includes(align) ? align : 'left'
    };
    S.textStyles.current = name;
    S.state.textFont = font;
    S.state.textSize = S.textStyles.items[name].size;
    S.state.textAlign = S.textStyles.items[name].align;
    log(`TEXTSTYLE NEW ${name}`);
    return;
  }
  if (['UPDATE', 'SAVE'].includes(a)) {
    const name = args[1] || S.textStyles.current || 'Standard';
    S.textStyles.items[name] = {
      name,
      font: S.state.textFont || 'Arial',
      size: S.state.textSize || 22,
      align: S.state.textAlign || 'left'
    };
    S.textStyles.current = name;
    log(`TEXTSTYLE UPDATE ${name}`);
    return;
  }
  log('TEXTSTYLE: use LIST / SET name / NEW name font size align / UPDATE name');
}

function handleDimStyle(args = [], rest = '') {
  const a = String(args[0] || 'INFO').toUpperCase();
  if (['INFO', 'LIST', '?'].includes(a)) {
    const rows = Object.keys(S.dimStyles.items).map(k => {
      const s = S.dimStyles.items[k];
      return `\`${k}\` precision ${s.precision} / text ${s.textSize} / arrow ${s.arrowSize} / color ${s.color}${k===S.dimStyles.current?' / CURRENT':''}`
    });
    VL.showHelpPanel('iCAD V0.98 Dimension Style Manager', [{
      heading: 'DimStyles',
      lines: rows
    }, {
      heading: 'Commands',
      lines: ['`DIMSTYLE SET Poster` 套用標註樣式。', '`DIMSTYLE NEW Detail 3 12 4` 新增 precision/text/arrow 樣式。', '`DIMSTYLE UPDATE Standard` 以目前標註設定更新。', '`DIMPREC 2` 仍可直接設定標註精度。']
    }]);
    log(`DIMSTYLE current ${S.dimStyles.current}`);
    return;
  }
  if (['SET', 'CURRENT', 'USE'].includes(a)) {
    const name = args[1] || S.dimStyles.current,
      s = S.dimStyles.items[name];
    if (!s) {
      log('DIMSTYLE SET: style not found');
      return
    }
    S.dimStyles.current = s.name;
    S.state.dimPrecision = s.precision;
    S.state.textSize = s.textSize;
    S.state.color = s.color || S.state.color;
    log(`DIMSTYLE SET ${s.name}`);
    return;
  }
  if (['NEW', 'CREATE'].includes(a)) {
    const name = args[1] || prompt('Dim style name', 'Detail');
    if (!name) {
      log('DIMSTYLE NEW: enter name');
      return
    }
    const precision = parseInt(args[2] || S.state.dimPrecision || 2),
      textSize = parseFloat(args[3] || S.state.textSize || 22),
      arrowSize = parseFloat(args[4] || 6);
    S.dimStyles.items[name] = {
      name,
      precision: Number.isFinite(precision) ? precision : 2,
      textSize: Number.isFinite(textSize) ? textSize : 22,
      arrowSize: Number.isFinite(arrowSize) ? arrowSize : 6,
      color: S.state.color || 'BYLAYER'
    };
    S.dimStyles.current = name;
    S.state.dimPrecision = S.dimStyles.items[name].precision;
    S.state.textSize = S.dimStyles.items[name].textSize;
    log(`DIMSTYLE NEW ${name}`);
    return;
  }
  if (['UPDATE', 'SAVE'].includes(a)) {
    const name = args[1] || S.dimStyles.current || 'Standard';
    S.dimStyles.items[name] = {
      name,
      precision: S.state.dimPrecision ?? 2,
      textSize: S.state.textSize || 22,
      arrowSize: 6,
      color: S.state.color || 'BYLAYER'
    };
    S.dimStyles.current = name;
    log(`DIMSTYLE UPDATE ${name}`);
    return;
  }
  log('DIMSTYLE: use LIST / SET name / NEW name precision textSize arrowSize / UPDATE name');
}

function titleTemplateManager(args = [], rest = '') {
  const a = String(args[0] || 'INFO').toUpperCase();
  if (['INFO', 'LIST', '?'].includes(a)) {
    VL.showHelpPanel('iCAD V0.98 Title Block Template', [{
      heading: 'Current Fields',
      lines: Object.keys(S.titleBlockDefaults).map(k => `${k}: ${S.titleBlockDefaults[k]}`)
    }, {
      heading: 'Commands',
      lines: ['`TITLEFIELDS PROJECT My Project` 設定欄位。', '`TITLEBLOCK` 建立 field-aware title block。', '`TBUPDATE` 更新既有 title block 文字。', '`TITLETEMPLATE RESET` 重設預設欄位。']
    }]);
    log('TITLETEMPLATE: field template panel opened');
    return;
  }
  if (['RESET', 'DEFAULT'].includes(a)) {
    S.titleBlockDefaults = {
      project: 'PROJECT',
      date: new Date().toISOString().slice(0, 10),
      scale: 'VIEWPORT',
      revision: 'A',
      author: 'iCAD',
      sheet: 'A4-01',
      status: 'PLOT READY'
    };
    log('TITLETEMPLATE RESET');
    return
  }
  log('TITLETEMPLATE: use INFO / RESET; edit fields with TITLEFIELDS');
}

function sheetSetPanel(args = [], rest = '') {
  const a = String(args[0] || 'INFO').toUpperCase();
  if (['NAME', 'TITLE'].includes(a)) {
    S.sheetSet.name = args.slice(1).join(' ') || rest || S.sheetSet.name;
    log(`SHEETSET NAME ${S.sheetSet.name}`);
    return
  }
  if (['REV', 'REVISION'].includes(a)) {
    S.sheetSet.revision = args[1] || S.sheetSet.revision;
    S.titleBlockDefaults.revision = S.sheetSet.revision;
    log(`SHEETSET REVISION ${S.sheetSet.revision}`);
    return
  }
  const rows = R.layoutNames().map((n, i) => {
    const lay = S.layouts.items[n];
    return `${i+1}. ${n} / ${(lay.viewports||[]).length} viewport(s) / ${(lay.layoutObjects||[]).length} paper obj`
  });
  VL.showHelpPanel('iCAD V0.98 Sheet Set Manager', [{
    heading: 'Sheet Set',
    lines: [`Name: ${S.sheetSet.name}`, `Revision: ${S.sheetSet.revision}`, `Layouts: ${R.layoutNames().length}`]
  }, {
    heading: 'Sheets',
    lines: rows
  }, {
    heading: 'Commands',
    lines: ['`SHEETSET NAME Project Name` 設定 sheet set 名稱。', '`SHEETSET REVISION B` 更新 revision 並同步 Title Fields。', '`SHEETREPORT` 顯示輸出報告。', '`PNGALL300` 批次輸出所有 Layout。', '`EXPORTMANIFEST` 匯出 manifest JSON。']
  }]);
  log('SHEETSET: panel opened');
}

function batchExportReport() {
  const rows = R.layoutNames().map(n => {
    const lay = S.layouts.items[n],
      pp = lay.paper || S.paper;
    return `${n}: ${(lay.viewports||[]).length} viewport(s), ${(lay.layoutObjects||[]).length} layout obj, ${pp.name||S.paper.name} ${pp.orientation||S.paper.orientation}`
  });
  VL.showHelpPanel('iCAD V0.98 Batch Export QA', [{
    heading: 'Batch Targets',
    lines: rows
  }, {
    heading: 'Output Settings',
    lines: [`DPI ${S.paper.dpi}`, `Bleed ${S.paper.bleed}mm`, plotStyleSummary(), `Crop ${S.plotSettings.cropMarks?'ON':'OFF'} / Reg ${S.plotSettings.registrationMarks?'ON':'OFF'}`]
  }, {
    heading: 'Commands',
    lines: ['`PNGALL300` export all layouts as trim PNG.', '`PLOTPRESET PRESS` set press-ready guides.', '`EXPORTMANIFEST` save sheet set manifest.']
  }]);
  log(`BATCHQA: ${R.layoutNames().length} layout(s), ready for PNGALL${S.paper.dpi||300}`);
}

function preflightReport() {
  const g = C.geometryQaReport(), // was geometryReport (never defined)
    off = Object.keys(S.layers.items).filter(k => S.layers.items[k].visible === false),
    locked = Object.keys(S.layers.items).filter(k => S.layers.items[k].locked),
    issues = [];
  if (g.invalid) issues.push(`${g.invalid} invalid object(s)`);
  if (g.zeroLen) issues.push(`${g.zeroLen} zero-length object(s)`);
  if (!R.getActiveLayout().viewports.length) issues.push('no viewport');
  if (off.length) issues.push(`hidden layers: ${off.join('/')}`);
  if (S.plotSettings.cropMarks && S.paper.bleed < 2) issues.push('crop marks with low bleed');
  VL.showHelpPanel('iCAD V0.98 Preflight QA', [{
    heading: 'Result',
    lines: [issues.length ? `Needs review: ${issues.join('; ')}` : 'Ready: no critical issues detected.']
  }, {
    heading: 'Geometry',
    lines: [`Objects ${g.objects}`, `Lines ${g.lines}`, `Polylines ${g.plines}`, `Zero ${g.zeroLen}`, `Invalid ${g.invalid}`, `Join tolerance ${g.joinTolerance}`]
  }, {
    heading: 'Output',
    lines: [`Paper ${S.paper.name} ${S.paper.orientation}`, `DPI ${S.paper.dpi}`, `Bleed ${S.paper.bleed}mm`, plotStyleSummary()]
  }, {
    heading: 'Fix Commands',
    lines: ['`GEOMREPAIR` remove invalid / zero-length objects.', '`OVERKILL` remove duplicates.', '`JOINALL` join connected linework.', '`PLOTQA` check current layout.']
  }]);
  log(`PREFLIGHT V0.98: ${issues.length?issues.join('; '):'ready'}`);
}

function exportManifestJson() {
  syncActiveLayoutPaper();
  const manifest = {
    app: 'iCAD',
    version: 'V0.98',
    createdAt: new Date().toISOString(),
    sheetSet: S.sheetSet,
    plotStyle: S.plotStyle,
    paper: S.paper,
    layouts: R.layoutNames().map(n => {
      const lay = S.layouts.items[n],
        pp = lay.paper || S.paper;
      return {
        name: n,
        paper: pp.name,
        orientation: pp.orientation,
        viewports: (lay.viewports || []).length,
        layoutObjects: (lay.layoutObjects || []).length
      }
    })
  };
  downloadText('iCAD_manifest_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.json', JSON.stringify(manifest, null, 2), 'application/json');
  log('EXPORTMANIFEST: sheet set manifest downloaded');
}
export function isBadPoint(p) {
  return !p || !Number.isFinite(p.x) || !Number.isFinite(p.y)
}

function isZeroObject(o, tol = geometryTolerance) {
  if (!o) return true;
  if (o.type === 'line' || o.type === 'xline') return isBadPoint(o.a) || isBadPoint(o.b) || dist(o.a, o.b) <= tol;
  if (o.type === 'rect' || o.type === 'image' || o.type === 'wipeout' || o.type === 'table') return isBadPoint(o.a) || isBadPoint(o.b) || Math.abs(o.a.x - o.b.x) <= tol || Math.abs(o.a.y - o.b.y) <= tol;
  if (o.type === 'circle') return isBadPoint(o.c) || !Number.isFinite(o.r) || o.r <= tol;
  if (o.type === 'ellipse' || o.type === 'ellipsearc') return isBadPoint(o.c) || Math.abs(o.rx || 0) <= tol || Math.abs(o.ry || 0) <= tol;
  if (o.type === 'pline' || o.type === 'polygon' || o.type === 'spline' || o.type === 'revision' || o.type === 'sketch' || o.type === 'boundary' || o.type === 'region') return !(o.pts && o.pts.length >= 2);
  return false;
}

function simplifyPts(pts, tol = geometryTolerance) {
  if (!Array.isArray(pts)) return [];
  const out = [];
  for (const p of pts) {
    if (isBadPoint(p)) continue;
    if (!out.length || dist(out[out.length - 1], p) > tol) out.push(C.cloneObj(p));
  }
  let changed = true;
  while (changed && out.length > 2) {
    changed = false;
    for (let i = 1; i < out.length - 1; i++) {
      const a = out[i - 1],
        b = out[i],
        c = out[i + 1];
      const area = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
      const len = Math.max(tol, dist(a, c));
      if (area / len <= tol) {
        out.splice(i, 1);
        changed = true;
        break
      }
    }
  }
  return out;
}

function simplifyObjectGeometry(o, tol = geometryTolerance) {
  if (!o) return false;
  let changed = false;
  if (o.pts) {
    const n = simplifyPts(o.pts, tol);
    changed = n.length !== o.pts.length;
    o.pts = n;
  }
  return changed;
}

function geometryRepair(all = false) {
  const arr = activeEditObjects();
  let removed = 0,
    simplified = 0;
  for (let i = arr.length - 1; i >= 0; i--) {
    const o = arr[i];
    if (isZeroObject(o, Math.max(geometryTolerance, .001))) {
      arr.splice(i, 1);
      removed++;
      continue
    }
    if (simplifyObjectGeometry(o, Math.max(geometryTolerance, .001))) simplified++;
  }
  S.selected.clear();
  R.draw();
  log(`GEOMREPAIR V0.98: removed ${removed}, simplified ${simplified} ${activeSelectionLabel()}(s)`);
}

function endpointNear(a, b, tol) {
  return dist(a, b) <= tol
}

function joinAllLines(tol) {
  tol = Number.isFinite(tol) && tol > 0 ? tol : S.joinTolerance;
  const arr = activeEditObjects();
  const used = new Set();
  let made = 0;
  for (let i = 0; i < arr.length; i++) {
    if (used.has(i) || !arr[i] || arr[i].type !== 'line') continue;
    let pts = [C.cloneObj(arr[i].a), C.cloneObj(arr[i].b)];
    used.add(i);
    let grown = true;
    while (grown) {
      grown = false;
      for (let j = 0; j < arr.length; j++) {
        if (used.has(j) || !arr[j] || arr[j].type !== 'line') continue;
        const l = arr[j];
        if (endpointNear(pts[pts.length - 1], l.a, tol)) {
          pts.push(C.cloneObj(l.b));
          used.add(j);
          grown = true;
          break
        }
        if (endpointNear(pts[pts.length - 1], l.b, tol)) {
          pts.push(C.cloneObj(l.a));
          used.add(j);
          grown = true;
          break
        }
        if (endpointNear(pts[0], l.b, tol)) {
          pts.unshift(C.cloneObj(l.a));
          used.add(j);
          grown = true;
          break
        }
        if (endpointNear(pts[0], l.a, tol)) {
          pts.unshift(C.cloneObj(l.b));
          used.add(j);
          grown = true;
          break
        }
      }
    }
    if (pts.length > 2) {
      arr[i] = {
        ...arr[i],
        type: 'pline',
        pts: simplifyPts(pts, tol / 10),
        closed: dist(pts[0], pts[pts.length - 1]) <= tol
      };
      made++;
    }
  }
  const remove = [...used].filter(i => arr[i] && arr[i].type === 'line').sort((a, b) => b - a);
  for (const i of remove) {
    arr.splice(i, 1)
  }
  S.selected.clear();
  R.draw();
  log(`JOINALL V0.98: made ${made} polyline(s), removed ${remove.length} source line(s), tol ${tol}`);
}

function closeGaps(tol) {
  tol = Number.isFinite(tol) && tol > 0 ? tol : S.joinTolerance;
  const arr = activeEditObjects();
  let fixed = 0;
  arr.forEach(o => {
    if (o && o.pts && o.pts.length > 2 && dist(o.pts[0], o.pts[o.pts.length - 1]) <= tol) {
      o.pts[o.pts.length - 1] = C.cloneObj(o.pts[0]);
      o.closed = true;
      fixed++
    }
  });
  R.draw();
  log(`CLOSEGAPS V0.98: closed ${fixed} near-closed polyline(s), tol ${tol}`)
}

function simplifyPolylines(all = false) {
  const arr = activeEditObjects();
  let n = 0;
  arr.forEach((o, i) => {
    if (o && o.pts && (all || S.selected.has(i) || !S.selected.size)) {
      if (simplifyObjectGeometry(o, Math.max(geometryTolerance, .001))) n++
    }
  });
  R.draw();
  log(`POLYSIMPLIFY V0.98: simplified ${n} polyline-like object(s)`)
}

function flattenDrawing() {
  const arr = activeEditObjects();
  let n = 0;
  arr.forEach(o => {
    if (!o) return;
    ['a', 'b', 'c', 'm', 'p', 'v'].forEach(k => {
      if (o[k] && 'z' in o[k]) {
        delete o[k].z;
        n++
      }
    });
    if (Array.isArray(o.pts)) o.pts.forEach(p => {
      if (p && 'z' in p) {
        delete p.z;
        n++
      }
    })
  });
  R.draw();
  log(`FLATTEN V0.98: removed ${n} z-value(s), drawing remains 2D`)
}

function setGripMode(rest = '') {
  const parts = String(rest || '').trim().split(/\s+/);
  const target = (parts[0] || 'INFO').toUpperCase(),
    val = parts[1];
  if (['MODEL', 'M'].includes(target)) S.gripSettings.model = boolFromArg(val, !S.gripSettings.model);
  else if (['LAYOUT', 'PAPER', 'L'].includes(target)) S.gripSettings.layout = boolFromArg(val, !S.gripSettings.layout);
  else if (['VIEWPORT', 'VP', 'VPORT'].includes(target)) S.gripSettings.viewport = boolFromArg(val, !S.gripSettings.viewport);
  else {
    log(`GRIPMODE model ${S.gripSettings.model?'ON':'OFF'}, layout ${S.gripSettings.layout?'ON':'OFF'}, viewport ${S.gripSettings.viewport?'ON':'OFF'}, hot ${S.gripSettings.hot}px`);
    return
  }
  R.draw();
  log(`GRIPMODE ${target} ${String(val||'').toUpperCase()||'TOGGLE'}`);
}

function setPlotPreview(v) {
  S.plotSettings.preview = !!v;
  R.draw();
  log(`PLOTPREVIEW ${S.plotSettings.preview?'ON':'OFF'}`)
}

function setCropMarks(v) {
  S.plotSettings.cropMarks = !!v;
  R.draw();
  log(`CROPMARKS ${S.plotSettings.cropMarks?'ON':'OFF'}`)
}

function setRegistrationMarks(v) {
  S.plotSettings.registrationMarks = !!v;
  R.draw();
  log(`REGMARKS ${S.plotSettings.registrationMarks?'ON':'OFF'}`)
}

function plotQaStatus() {
  ensureDefaultViewport();
  const d = paperDims(),
    lay = R.getActiveLayout(),
    vps = lay.viewports || [],
    issues = [];
  if (!vps.length) issues.push('no viewport');
  if (S.plotSettings.cropMarks && (!S.paper.bleed || S.paper.bleed < 2)) issues.push('crop marks usually need bleed');
  if (S.objects.length && !S.objects.some(R.isObjectVisible)) issues.push('all objects hidden');
  const pxW = Math.round(d.w / 25.4 * (S.paper.dpi || 300)),
    pxH = Math.round(d.h / 25.4 * (S.paper.dpi || 300));
  log(`PLOTQA V0.98: layout ${S.layouts.current}, paper ${S.paper.name} ${d.w}x${d.h}mm, ${vps.length} viewport(s), ${currentLayoutObjects().length} layout object(s), frame ${S.plotSettings.viewportFrame?'ON':'OFF'}, crop ${S.plotSettings.cropMarks?'ON':'OFF'}, bg ${S.paper.bg}, plotStyle ${plotStyleSummary()}, PNG${S.paper.dpi||300} ${pxW}x${pxH}, ${issues.length?'issues '+issues.join('; '):'ready'}`)
}

function boolFromArg(arg, def = true) {
  const a = String(arg || '').toUpperCase();
  if (['OFF', '0', 'FALSE', 'NO'].includes(a)) return false;
  if (['ON', '1', 'TRUE', 'YES'].includes(a)) return true;
  return def
}
export function getTitleFields() {
  const lay = R.getActiveLayout();
  if (!lay.titleFields) lay.titleFields = {
    ...S.titleBlockDefaults
  };
  lay.titleFields = {
    ...S.titleBlockDefaults,
    ...lay.titleFields
  };
  return lay.titleFields
}
export function titleFieldsInfo() {
  const f = getTitleFields();
  log(`TITLEFIELDS ${S.layouts.current}: project=${f.project}, date=${f.date}, scale=${f.scale}, revision=${f.revision}, author=${f.author}, sheet=${f.sheet}, status=${f.status}`)
}

function handleTitleFields(args = [], rest = '') {
  const key = String(args[0] || '').toLowerCase();
  const aliases = {
    proj: 'project',
    project: 'project',
    date: 'date',
    scale: 'scale',
    rev: 'revision',
    revision: 'revision',
    author: 'author',
    sheet: 'sheet',
    status: 'status'
  };
  if (!key || ['info', 'list', '?'].includes(key)) {
    titleFieldsInfo();
    return
  }
  const k = aliases[key];
  if (!k) {
    log('TITLEFIELDS: use PROJECT / DATE / SCALE / REVISION / AUTHOR / SHEET / STATUS');
    return
  }
  const value = String(args.slice(1).join(' ') || prompt('Title field ' + k, getTitleFields()[k] || '') || '').trim();
  if (!value) {
    log('TITLEFIELDS: unchanged');
    return
  }
  getTitleFields()[k] = value;
  updateTitleBlockObjects(false);
  log(`TITLEFIELDS ${k.toUpperCase()} = ${value}`);
}
export function titleTextForField(field) {
  const f = getTitleFields();
  return f[field] || S.titleBlockDefaults[field] || ''
}

function updateTitleBlockObjects(verbose = true) {
  const arr = currentLayoutObjects();
  let n = 0;
  arr.forEach(o => {
    if (o && o.titleField) {
      o.text = titleTextForField(o.titleField);
      n++
    }
  });
  R.draw();
  if (verbose) log(`TBUPDATE: ${n} title block field object(s) refreshed`);
}
