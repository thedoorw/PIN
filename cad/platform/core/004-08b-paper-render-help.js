// Split part of 004-08-viewport-layout.js (health close-out, statement order preserved).
import {
  bitmapFile,
  ctx,
  geometryTolerance,
  menuPopup,
  paperSizes
} from './004-01-state-history-grammar-data.js';
import {
  applyLineType,
  arrowHead,
  closeMenuPopup,
  currentLayoutObjects,
  dimFmt,
  dist,
  drawTextAt,
  layerRecord,
  log,
  perpUnit,
  resolveColor,
  scr,
  spaceLabel
} from './004-02-grammar-shell-mode.js';
import {
  arcData,
  updateUCS
} from './004-03-dxf-command-kernel.js';
import {
  bitmapImage
} from './004-04-array-image-svg.js';
import {
  currentViewport,
  defaultViewport,
  ensureDefaultViewport,
  ensureObjectLayer,
  fitActiveViewportToModel,
  layoutScr,
  paperDims,
  syncActiveLayoutPaper,
  updateSpaceTabs
} from './004-07-file-recipe.js';
import {
  VL
} from './004-08-context.js';
import {
  getTitleFields,
  plotLineweight,
  plotStrokeColor,
  plotStyleSummary,
  titleTextForField
} from './004-08a-viewport-panels.js';
import {
  C,
  G,
  R,
  S
} from './state.js';

C.startPaperImageAttach = startPaperImageAttach;
C.cycleViewport = cycleViewport;
C.selectViewport = selectViewport;
C.gripQaStatus = gripQaStatus;
C.layoutObjectsInfo = layoutObjectsInfo;
C.clearLayoutObjects = clearLayoutObjects;
C.addTitleBlock = addTitleBlock;
C.addPlotStamp = addPlotStamp;
C.applyPlotPreset = applyPlotPreset;
C.moveActiveViewport = moveActiveViewport;
C.sizeActiveViewport = sizeActiveViewport;
C.fitViewportFrameToSafe = fitViewportFrameToSafe;
C.layoutManagerInfo = layoutManagerInfo;
C.setPaperOrientation = setPaperOrientation;
C.handlePaperCommand = handlePaperCommand;
C.setPaperBleed = setPaperBleed;
C.setPaperMargin = setPaperMargin;
C.setPaperBackground = setPaperBackground;
C.setPaperGrid = setPaperGrid;
C.paperInfo = paperInfo;
C.handlePaperPngCommand = handlePaperPngCommand;
C.handlePaperJpgCommand = handlePaperJpgCommand;
R.renderPaperObject = renderPaperObject;
C.exportPaperPNG = exportPaperPNG;
C.exportPaperJPG = exportPaperJPG;
C.zoomPaper = zoomPaper;
C.qaStatus = qaStatus;
C.setJoinTolerance = setJoinTolerance;
C.cleanPolylinePoints = cleanPolylinePoints;
C.cleanSelectedPolylines = cleanSelectedPolylines;
C.geometryQaReport = geometryQaReport;
C.geometryQaStatus = geometryQaStatus;
C.showHelpPanel = showHelpPanel;
C.showQuickHelp = showQuickHelp;
C.showReleaseInfo = showReleaseInfo;
C.showDeliveryRules = showDeliveryRules;
C.releaseCheck = releaseCheck;
R.drawPattern = drawPattern;
C.__iCADBaseDraw = __iCADBaseDraw;

function startPaperImageAttach() {
  R.switchToLayoutSpace();
  R.setMode('IMAGEATTACH');
  log(S.bitmapPendingData ? 'PAPERIMAGE: specify first paper-space corner' : 'PAPERIMAGE: choose bitmap / logo, then place on Layout');
  if (!S.bitmapPendingData) setTimeout(() => bitmapFile?.click(), 0);
}

function cycleViewport() {
  const lay = R.getActiveLayout();
  ensureDefaultViewport();
  S.activeViewportIndex = (S.activeViewportIndex + 1) % lay.viewports.length;
  R.draw();
  log(`VPCYCLE: active viewport ${S.activeViewportIndex+1}/${lay.viewports.length}`)
}

function selectViewport(n) {
  const lay = R.getActiveLayout();
  ensureDefaultViewport();
  if (!Number.isFinite(n) || n < 1 || n > lay.viewports.length) {
    log(`VPSELECT: use 1-${lay.viewports.length}`);
    return
  }
  S.activeViewportIndex = n - 1;
  R.draw();
  log(`VPSELECT ${n}`)
}

function gripQaStatus() {
  const arr = currentLayoutObjects(),
    vp = R.getActiveLayout().viewports.length;
  log(`GRIPQA V0.98: layout grips ready for ${arr.length} paper object(s); viewport frame grips ready for ${vp} viewport(s); drag selected object grip or viewport frame in Layout Space`)
}

function layoutObjectsInfo() {
  const arr = currentLayoutObjects();
  const counts = {};
  arr.forEach(o => {
    counts[o.type] = (counts[o.type] || 0) + 1
  });
  const detail = Object.keys(counts).map(k => `${k}:${counts[k]}`).join(' | ') || 'empty';
  log(`LOBJECTS ${S.layouts.current}: ${arr.length} paper-space object(s) | ${detail}`)
}

function clearLayoutObjects() {
  const arr = currentLayoutObjects();
  if (!arr.length) {
    log('LAYOUTCLEAR: no paper-space objects');
    return
  }
  if (confirm(`Clear ${arr.length} Layout object(s) on ${S.layouts.current}?`)) {
    arr.length = 0;
    S.selected.clear();
    R.draw();
    log('LAYOUTCLEAR: paper-space objects cleared')
  }
}

function addTitleBlock(label = '') {
  if (S.currentSpace !== 'LAYOUT') R.switchToLayoutSpace(true);
  const arr = currentLayoutObjects(),
    d = paperDims(),
    m = Math.max(6, S.paper.margin || 10),
    h = Math.max(18, Math.min(32, d.h * .09)),
    y = d.h - m - h,
    x = m,
    w = Math.max(40, d.w - m * 2),
    col = S.state.color || 'BYLAYER';
  const f = getTitleFields();
  if (label) f.project = String(label).trim();
  const line = (a, b) => ({
    type: 'line',
    a,
    b,
    color: col,
    lw: S.state.lw,
    linetype: S.state.linetype,
    layer: 'DIM'
  });
  const text = (field, p, size, align = 'left') => ({
    type: 'text',
    p,
    text: titleTextForField(field),
    titleField: field,
    size,
    font: S.state.textFont || 'Arial',
    align,
    color: col,
    lw: S.state.lw,
    layer: 'DIM'
  });
  const objs = [{
      type: 'rect',
      a: {
        x,
        y
      },
      b: {
        x: x + w,
        y: y + h
      },
      color: col,
      lw: S.state.lw,
      linetype: S.state.linetype,
      layer: 'DIM',
      titleBlock: true
    },
    line({
      x: x + w * .58,
      y
    }, {
      x: x + w * .58,
      y: y + h
    }), line({
      x: x + w * .78,
      y
    }, {
      x: x + w * .78,
      y: y + h
    }), line({
      x: x + w * .58,
      y: y + h / 2
    }, {
      x: x + w,
      y: y + h / 2
    }),
    text('project', {
      x: x + 4,
      y: y + h * .42
    }, Math.max(4, Math.min(9, h * .32))),
    text('sheet', {
      x: x + w * .60,
      y: y + h * .34
    }, Math.max(3.5, Math.min(7, h * .25))),
    text('date', {
      x: x + w * .60,
      y: y + h * .78
    }, Math.max(3.5, Math.min(7, h * .25))),
    text('scale', {
      x: x + w * .80,
      y: y + h * .34
    }, Math.max(3.5, Math.min(7, h * .25))),
    text('revision', {
      x: x + w * .80,
      y: y + h * .58
    }, Math.max(3.5, Math.min(7, h * .25))),
    text('status', {
      x: x + w * .80,
      y: y + h * .82
    }, Math.max(3.5, Math.min(7, h * .25)))
  ];
  objs.forEach(o => arr.push(R.applyDefaults({
    ...o,
    paperSpace: true,
    layout: S.layouts.current,
    titleBlock: o.titleBlock || !!o.titleField
  })));
  S.selected.clear();
  for (let i = arr.length - objs.length; i < arr.length; i++) S.selected.add(i);
  R.draw();
  log(`TITLEBLOCK V0.98: ${objs.length} field-aware paper-space object(s) added`)
}

function addPlotStamp(label = '') {
  if (S.currentSpace !== 'LAYOUT') R.switchToLayoutSpace(true);
  const d = paperDims(),
    m = Math.max(4, S.paper.margin || 8),
    txt = String(label || `iCAD ${S.paper.name} / ${S.paper.dpi}dpi / ${new Date().toISOString().slice(0,10)}`).trim();
  R.layoutPushObject({
    type: 'text',
    p: {
      x: m,
      y: d.h - m
    },
    text: txt,
    size: Math.max(3.5, Math.min(7, (S.paper.margin || 10) * .55)),
    font: S.state.textFont || 'Arial',
    align: 'left',
    color: S.state.color,
    lw: S.state.lw,
    linetype: S.state.linetype,
    layer: 'DIM'
  });
  log('PLOTSTAMP: stamp added')
}

function applyPlotPreset(name) {
  const key = String(name || 'INFO').toUpperCase();
  if (['INFO', '?'].includes(key)) {
    log('PLOTPRESET: SCREEN / PRINT / PRESS / TRANSPARENT / PRESENTATION');
    return
  }
  S.plotStyle.profile = key;
  if (key === 'SCREEN') {
    S.paper.dpi = 150;
    S.plotSettings.cropMarks = false;
    S.plotSettings.registrationMarks = false;
    S.plotSettings.viewportFrame = true;
    S.paper.bg = S.paper.bg || '#000000'
  } else if (key === 'PRINT') {
    S.paper.dpi = 300;
    S.plotSettings.cropMarks = false;
    S.plotSettings.registrationMarks = false;
    S.plotSettings.viewportFrame = false;
    if (S.paper.bg === 'transparent') S.paper.bg = '#ffffff'
  } else if (key === 'PRESS') {
    S.paper.dpi = 300;
    S.paper.bleed = Math.max(3, S.paper.bleed || 0);
    S.plotSettings.cropMarks = true;
    S.plotSettings.registrationMarks = true;
    S.plotSettings.viewportFrame = false;
    if (S.paper.bg === 'transparent') S.paper.bg = '#ffffff'
  } else if (key === 'TRANSPARENT') {
    S.paper.bg = 'transparent';
    S.plotSettings.cropMarks = false;
    S.plotSettings.registrationMarks = false;
    S.plotSettings.viewportFrame = false
  } else if (key === 'PRESENTATION') {
    S.paper.dpi = 200;
    S.plotSettings.cropMarks = false;
    S.plotSettings.registrationMarks = false;
    S.plotSettings.viewportFrame = true
  } else {
    log('PLOTPRESET: use SCREEN / PRINT / PRESS / TRANSPARENT / PRESENTATION');
    return
  }
  syncActiveLayoutPaper();
  R.draw();
  log(`PLOTPRESET ${key}: dpi ${S.paper.dpi}, bg ${S.paper.bg}, crop ${S.plotSettings.cropMarks?'ON':'OFF'}, reg ${S.plotSettings.registrationMarks?'ON':'OFF'}, vpframe ${S.plotSettings.viewportFrame?'ON':'OFF'}`)
}

function moveActiveViewport(dx, dy) {
  const vp = currentViewport();
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    log('VPMOVE: use VPMOVE dx dy, e.g. VPMOVE 5 0');
    return
  }
  vp.x += dx;
  vp.y += dy;
  R.draw();
  log(`VPMOVE ${dx}, ${dy}`)
}

function sizeActiveViewport(w, h) {
  const vp = currentViewport();
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    log(`VPSIZE current ${vp.w.toFixed(1)} x ${vp.h.toFixed(1)}. Use VPSIZE width height`);
    return
  }
  vp.w = Math.max(8, w);
  vp.h = Math.max(8, h);
  R.draw();
  log(`VPSIZE ${vp.w} x ${vp.h}`)
}

function fitViewportFrameToSafe() {
  const vp = currentViewport(),
    d = paperDims(),
    m = Math.max(0, S.paper.margin || 0);
  vp.x = m;
  vp.y = m;
  vp.w = Math.max(8, d.w - m * 2);
  vp.h = Math.max(8, d.h - m * 2);
  fitActiveViewportToModel();
  R.draw();
  log('VPFITFRAME: viewport frame fitted to safe area')
}

function layoutManagerInfo() {
  const lay = R.getActiveLayout(),
    names = R.layoutNames(),
    fields = getTitleFields();
  VL.showHelpPanel('iCAD V0.98 Layout Manager / Sheet Report', [{
      heading: 'Current Layout',
      lines: [`Layout: ${S.layouts.current}`, `Paper: ${S.paper.name} ${S.paper.orientation} ${paperDims().w}×${paperDims().h}mm`, `Viewports: ${(lay.viewports||[]).length} / Layout objects: ${(lay.layoutObjects||[]).length}`]
    },
    {
      heading: 'Layouts',
      lines: names.map(n => `\`${n===S.layouts.current?'* ':''}${n}\`  ${(S.layouts.items[n].viewports||[]).length} viewport(s), ${(S.layouts.items[n].layoutObjects||[]).length} object(s)`)
    },
    {
      heading: 'Direct Editing',
      lines: ['Drag a selected Layout object grip to reshape it.', 'Drag a Viewport frame edge or corner to resize it.', 'Use `GRIPQA` to confirm grip editing status.', 'Use `VPCYCLE` / `VPSELECT 2` to choose the active viewport.']
    },
    {
      heading: 'Title Block Fields',
      lines: [`Project: ${fields.project}`, `Date: ${fields.date}`, `Scale: ${fields.scale}`, `Revision: ${fields.revision}`, `Author: ${fields.author}`, `Sheet: ${fields.sheet}`, `Status: ${fields.status}`, '`TITLEFIELDS PROJECT My Poster` changes a field.', '`TBUPDATE` refreshes existing field-aware title blocks.']
    },
    {
      heading: 'Paper Logo / Bitmap',
      lines: ['`PAPERIMAGE` / `PAPERLOGO` attaches a bitmap directly in Layout Space.', 'Layout bitmap is saved with JSON and exported with PNG/JPG paper export.']
    }
  ]);
  log('LAYOUTMANAGER V0.98: panel opened')
}

/* PAPER / ARTBOARD / SHEET [A0..A5|B1|B2] [PORTRAIT|LANDSCAPE].
   The command dispatcher called a bare handlePaperCommand that never
   existed (ReferenceError on PAPER); implemented here next to the
   other paper setters, mirroring setPaperOrientation. No argument
   reports current paper, as PAPERINFO does. */
function handlePaperCommand(args) {
  const size = String(args?.[0] || '').toUpperCase(),
    orient = String(args?.[1] || '').toUpperCase();
  if (!size) {
    paperInfo();
    return
  }
  const dims = paperSizes[size];
  if (!dims) {
    log(`PAPER: use ${Object.keys(paperSizes).join(' / ')}, e.g. PAPER A3`);
    return
  }
  S.paper.name = size;
  S.paper.w = dims[0];
  S.paper.h = dims[1];
  if (orient === 'PORTRAIT' || orient === 'LANDSCAPE') S.paper.orientation = orient;
  syncActiveLayoutPaper();
  const lay = R.getActiveLayout();
  if (!lay.viewports.length || lay.viewports.every(v => v.auto)) lay.viewports = [defaultViewport()];
  paperInfo();
  R.draw()
}

function setPaperOrientation(o) {
  S.paper.orientation = (String(o).toUpperCase() === 'LANDSCAPE') ? 'LANDSCAPE' : 'PORTRAIT';
  syncActiveLayoutPaper();
  const lay = R.getActiveLayout();
  if (!lay.viewports.length || lay.viewports.every(v => v.auto)) lay.viewports = [defaultViewport()];
  paperInfo();
  R.draw()
}

function setPaperBleed(v) {
  if (v === undefined || v === '') {
    log(`BLEED ${S.paper.bleed||0} mm`);
    return
  }
  let n = parseFloat(v);
  if (!Number.isFinite(n) || n < 0) {
    log('BLEED: enter 0 / 3 / 5 mm');
    return
  }
  S.paper.bleed = Math.min(100, n);
  syncActiveLayoutPaper();
  R.draw();
  log(`BLEED ${S.paper.bleed} mm`)
}

function setPaperMargin(v) {
  if (v === undefined || v === '') {
    log(`MARGIN ${S.paper.margin||0} mm`);
    return
  }
  let n = parseFloat(v);
  if (!Number.isFinite(n) || n < 0) {
    log('MARGIN: enter safe area in mm');
    return
  }
  S.paper.margin = Math.min(300, n);
  syncActiveLayoutPaper();
  R.draw();
  log(`MARGIN / SAFE AREA ${S.paper.margin} mm`)
}

function setPaperBackground(v) {
  let s = String(v || '').trim();
  if (!s) {
    log(`PAPERBG ${S.paper.bg||'#000000'}`);
    return
  }
  const u = s.toUpperCase();
  if (u === 'TRANSPARENT' || u === 'NONE') S.paper.bg = 'transparent';
  else if (u === 'BLACK') S.paper.bg = '#000000';
  else if (u === 'WHITE') S.paper.bg = '#ffffff';
  else S.paper.bg = s;
  syncActiveLayoutPaper();
  R.draw();
  log(`PAPERBG ${S.paper.bg}`)
}

function setPaperGrid(args) {
  const a = (args[0] || '').toUpperCase();
  if (!a) {
    log(`GRIDPAPER ${S.paper.gridVisible?'ON':'OFF'} ${S.paper.gridCols} x ${S.paper.gridRows}, gap ${S.paper.gridGap} mm`);
    return
  }
  if (['ON', '1', 'TRUE'].includes(a)) {
    S.paper.gridVisible = true;
    syncActiveLayoutPaper();
    R.draw();
    log('GRIDPAPER ON');
    return
  }
  if (['OFF', '0', 'FALSE'].includes(a)) {
    S.paper.gridVisible = false;
    syncActiveLayoutPaper();
    R.draw();
    log('GRIDPAPER OFF');
    return
  }
  let cols = parseInt(args[0]),
    rows = parseInt(args[1]),
    gap = parseFloat(args[2] || S.paper.gridGap || 0);
  if (!Number.isFinite(cols) || !Number.isFinite(rows) || cols < 1 || rows < 1) {
    log('GRIDPAPER: use ON/OFF or cols rows gap, e.g. GRIDPAPER 6 8 5');
    return
  }
  S.paper.gridCols = Math.min(48, Math.max(1, cols));
  S.paper.gridRows = Math.min(48, Math.max(1, rows));
  S.paper.gridGap = Math.max(0, Math.min(100, Number.isFinite(gap) ? gap : 0));
  S.paper.gridVisible = true;
  syncActiveLayoutPaper();
  R.draw();
  log(`GRIDPAPER ${S.paper.gridCols} x ${S.paper.gridRows}, gap ${S.paper.gridGap} mm`)
}

function paperInfo() {
  const d = paperDims();
  const bleed = Math.max(0, S.paper.bleed || 0),
    outW = d.w + bleed * 2,
    outH = d.h + bleed * 2;
  log(`PAPER ${S.paper.name} ${S.paper.orientation}: trim ${d.w} x ${d.h} mm | bleed ${bleed} | safe ${S.paper.margin||0} | ${Math.round(d.w/25.4*S.paper.dpi)} x ${Math.round(d.h/25.4*S.paper.dpi)} px @${S.paper.dpi}`)
}
export function drawGuideRect(x, y, w, h, stroke, dash, label) {
  const a = layoutScr({
      x,
      y
    }),
    b = layoutScr({
      x: x + w,
      y: y + h
    });
  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  if (dash) ctx.setLineDash(dash);
  ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
  ctx.setLineDash([]);
  if (label) {
    ctx.fillStyle = stroke.replace(/rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/, 'rgba($1,$2,$3,.9)');
    ctx.font = '12px Arial';
    ctx.fillText(label, a.x + 6, a.y + 16)
  }
  ctx.restore();
}
export function drawPaperGrid() {
  if (!S.paper.gridVisible) return;
  const d = paperDims(),
    m = Math.max(0, S.paper.margin || 0),
    gap = Math.max(0, S.paper.gridGap || 0),
    cols = Math.max(1, S.paper.gridCols || 1),
    rows = Math.max(1, S.paper.gridRows || 1);
  const x0 = m,
    y0 = m,
    w = Math.max(1, d.w - 2 * m),
    h = Math.max(1, d.h - 2 * m),
    cw = (w - gap * (cols - 1)) / cols,
    rh = (h - gap * (rows - 1)) / rows;
  if (cw <= 0 || rh <= 0) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(102,174,234,.23)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 5]);
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      let x = x0 + c * (cw + gap),
        y = y0 + r * (rh + gap),
        a = layoutScr({
          x,
          y
        }),
        b = layoutScr({
          x: x + cw,
          y: y + rh
        });
      ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y)
    }
  }
  ctx.setLineDash([]);
  ctx.restore();
}
export function drawPaperArtboard() {
  if (!S.paper.visible) return;
  const d = paperDims();
  const a = layoutScr({
      x: 0,
      y: 0
    }),
    b = layoutScr({
      x: d.w,
      y: d.h
    });
  const x0 = Math.round(Math.min(a.x, b.x)),
    y0 = Math.round(Math.min(a.y, b.y));
  const x1 = Math.round(Math.max(a.x, b.x)),
    y1 = Math.round(Math.max(a.y, b.y));
  const w = Math.max(1, x1 - x0),
    h = Math.max(1, y1 - y0);
  ctx.save();
  /* ACAD-like paper space: neutral workspace, crisp integer paper edge, shadow as a separate shape. */
  ctx.fillStyle = '#8e8e8e';
  ctx.fillRect(0, 0, S.W, S.H);
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.fillRect(x0 + 2, y0 + 2, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x0, y0, w, h);
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#d3d3d3';
  ctx.strokeRect(x0 + .5, y0 + .5, Math.max(0, w - 1), Math.max(0, h - 1));
  ctx.restore();
  drawPaperGrid();
}
export function paperExportSpec(dpi = 300, includeBleed = false) {
  dpi = Math.max(36, Math.min(600, Number(dpi) || 300));
  S.paper.dpi = dpi;
  const d = paperDims(),
    bleed = includeBleed ? Math.max(0, S.paper.bleed || 0) : 0,
    outW = d.w + bleed * 2,
    outH = d.h + bleed * 2;
  const pxW = Math.round(outW / 25.4 * dpi),
    pxH = Math.round(outH / 25.4 * dpi);
  return {
    dpi,
    d,
    bleed,
    outW,
    outH,
    pxW,
    pxH,
    origin: {
      x: -bleed,
      y: -bleed
    },
    scale: pxW / outW
  };
}
export function parseRasterArgs(args) {
  let includeBleed = S.paper.exportBleed || false,
    dpi = S.paper.dpi || 300,
    transparent = false;
  for (const raw of args || []) {
    const a = String(raw).toUpperCase();
    const n = parseInt(a);
    if (Number.isFinite(n)) dpi = n;
    if (['BLEED', 'FULL', 'WITHBLEED'].includes(a)) includeBleed = true;
    if (['TRIM', 'NOBLEED'].includes(a)) includeBleed = false;
    if (['TRANSPARENT', 'CLEAR'].includes(a)) transparent = true
  }
  return {
    dpi,
    includeBleed,
    transparent
  };
}

function handlePaperPngCommand(args) {
  const o = parseRasterArgs(args);
  exportPaperPNG(o.dpi, o)
}

function handlePaperJpgCommand(args) {
  const o = parseRasterArgs(args);
  exportPaperJPG(o.dpi, o)
}
export function measureAtPoint(p) {
  if (!S.basePoint) {
    S.basePoint = p;
    S.temp = null;
    log('MEASURE: specify second point');
    return
  }
  const a = S.basePoint,
    b = p,
    dx = b.x - a.x,
    dy = b.y - a.y,
    d = Math.hypot(dx, dy),
    ang = Math.atan2(dy, dx) * 180 / Math.PI;
  S.basePoint = null;
  S.temp = null;
  R.draw();
  log(`DIST ${d.toFixed(3)} | ΔX ${dx.toFixed(3)} | ΔY ${dy.toFixed(3)} | angle ${ang.toFixed(2)}°`);
}
export function polygonArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    let p = pts[i],
      q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y
  }
  return a / 2
}
export function areaAtPoint(p) {
  let i = C.hit(p);
  if (i < 0) {
    log('AREA: select closed polyline / rect / circle');
    return
  }
  let o = S.objects[i],
    area = null,
    peri = null;
  if (o.type === 'rect') {
    let b = R.bbox(o);
    area = (b.maxx - b.minx) * (b.maxy - b.miny);
    peri = 2 * ((b.maxx - b.minx) + (b.maxy - b.miny))
  } else if (o.type === 'circle') {
    area = Math.PI * o.r * o.r;
    peri = 2 * Math.PI * o.r
  } else if (o.type === 'pline' || o.type === 'polygon') {
    let pts = o.pts || [];
    if (pts.length > 2) {
      area = Math.abs(polygonArea(pts));
      peri = 0;
      for (let j = 1; j < pts.length; j++) peri += dist(pts[j - 1], pts[j]);
      if (dist(pts[0], pts[pts.length - 1]) > 1e-6) peri += dist(pts[0], pts[pts.length - 1])
    }
  }
  if (area === null) {
    log('AREA: unsupported object');
    return
  }
  S.selected.clear();
  S.selected.add(i);
  R.draw();
  log(`AREA ${area.toFixed(3)} | perimeter ${peri.toFixed(3)}`)
}

function renderPaperObject(rc, o, s, origin = {
  x: 0,
  y: 0
}) {
  if (!R.isObjectVisible(o)) return;
  R.applyDefaults(o);
  const col = plotStrokeColor(o),
    lw = plotLineweight(o, s);

  function P(p) {
    return {
      x: (p.x - origin.x) * s,
      y: (p.y - origin.y) * s
    }
  }

  function maybeFill() {
    /* f1HasFill/f1SetCanvasFill are module declarations in
       029-f1-professional-fill.js, published on G (ESM migration);
       bare names here threw ReferenceError and killed the whole
       plot/paper-export render for rect/circle/ellipse/closed pline. */
    if (G.f1HasFill?.(o)) {
      rc.save();
      G.f1SetCanvasFill?.(rc, o, R.bbox(o), P);
      rc.fill();
      rc.restore();
    }
  }
  rc.save();
  rc.strokeStyle = col;
  rc.fillStyle = col;
  rc.lineWidth = lw;
  applyLineType(rc, o, s);
  rc.beginPath();
  if (R.isObjectLocked(o)) {
    rc.globalAlpha = .55;
    rc.setLineDash([6, 4])
  }
  if (o.type === 'line') {
    let a = P(o.a),
      b = P(o.b);
    rc.moveTo(a.x, a.y);
    rc.lineTo(b.x, b.y);
    rc.stroke()
  } else if (o.type === 'xline') {
    let a = P(o.a),
      b = P(o.b),
      dx = b.x - a.x,
      dy = b.y - a.y,
      L = Math.hypot(dx, dy) || 1,
      M = Math.max(rc.canvas?.width || 1000, rc.canvas?.height || 1000) * 2;
    dx /= L;
    dy /= L;
    rc.moveTo(a.x - dx * M, a.y - dy * M);
    rc.lineTo(a.x + dx * M, a.y + dy * M);
    rc.stroke()
  } else if (o.type === 'pline' || o.type === 'polygon' || o.type === 'spline' || o.type === 'revision' || o.type === 'sketch' || o.type === 'boundary' || o.type === 'region') {
    let pts = o.pts || [];
    if (pts.length) {
      let p0 = P(pts[0]);
      rc.moveTo(p0.x, p0.y);
      for (let i = 1; i < pts.length; i++) {
        let p = P(pts[i]);
        rc.lineTo(p.x, p.y)
      }
      if (o.type === 'polygon' || o.closed || o.fillColor || o.fill) {
        rc.closePath();
        maybeFill()
      }
      rc.stroke()
    }
  } else if (o.type === 'block') {
    for (const child of R.blockWorldObjects(o)) R.renderPaperObject(rc, child, s, origin)
  } else if (o.type === 'image') {
    let a = P(o.a),
      b = P(o.b),
      x = Math.min(a.x, b.x),
      y = Math.min(a.y, b.y),
      w = Math.abs(b.x - a.x),
      h = Math.abs(b.y - a.y);
    const img = bitmapImage(o.src);
    if (img && img.complete && img.naturalWidth) {
      rc.save();
      rc.globalAlpha = Number.isFinite(o.opacity) ? o.opacity : S.bitmapDefaultOpacity;
      rc.drawImage(img, x, y, w, h);
      rc.restore()
    }
    rc.strokeRect(x, y, w, h)
  } else if (o.type === 'table') {
    let a = P(o.a),
      b = P(o.b),
      cols = Math.max(1, Math.floor(Number(o.cols) || 3)),
      rows = Math.max(1, Math.floor(Number(o.rows) || 3)),
      minx = Math.min(a.x, b.x),
      maxx = Math.max(a.x, b.x),
      miny = Math.min(a.y, b.y),
      maxy = Math.max(a.y, b.y);
    rc.beginPath();
    for (let i = 0; i <= cols; i++) {
      const x = minx + (maxx - minx) * i / cols;
      rc.moveTo(x, miny);
      rc.lineTo(x, maxy)
    }
    for (let j = 0; j <= rows; j++) {
      const y = miny + (maxy - miny) * j / rows;
      rc.moveTo(minx, y);
      rc.lineTo(maxx, y)
    }
    rc.stroke()
  } else if (o.type === 'rect' || o.type === 'wipeout') {
    let a = P(o.a),
      b = P(o.b),
      x = Math.min(a.x, b.x),
      y = Math.min(a.y, b.y),
      w = Math.abs(b.x - a.x),
      h = Math.abs(b.y - a.y);
    rc.beginPath();
    rc.rect(x, y, w, h);
    maybeFill();
    rc.stroke()
  } else if (o.type === 'circle') {
    let c = P(o.c);
    rc.arc(c.x, c.y, o.r * s, 0, Math.PI * 2);
    maybeFill();
    rc.stroke()
  } else if (o.type === 'ellipse' || o.type === 'ellipsearc') {
    let c = P(o.c);
    rc.ellipse(c.x, c.y, Math.abs(o.rx) * s, Math.abs(o.ry) * s, 0, 0, Math.PI * 2);
    maybeFill();
    rc.stroke()
  } else if (o.type === 'arc') {
    let ad = arcData(o);
    if (ad) {
      let c = P(ad.c);
      rc.arc(c.x, c.y, ad.r * s, ad.aa, ad.ba, !ad.ccw);
      rc.stroke()
    } else {
      let a = P(o.a),
        m = P(o.m),
        b = P(o.b);
      rc.moveTo(a.x, a.y);
      rc.lineTo(m.x, m.y);
      rc.lineTo(b.x, b.y);
      rc.stroke()
    }
  } else if (o.type === 'point') {
    let p = P(o.p),
      r = 4;
    rc.moveTo(p.x - r, p.y);
    rc.lineTo(p.x + r, p.y);
    rc.moveTo(p.x, p.y - r);
    rc.lineTo(p.x, p.y + r);
    rc.stroke()
  } else if (o.type === 'text' || o.type === 'mtext') {
    let p = P(o.p),
      sz = (o.size || S.state.textSize || 22) * s;
    rc.font = `${sz}px ${o.font||S.state.textFont||'Arial'}`;
    rc.textAlign = o.align || S.state.textAlign || 'left';
    String(o.text || 'TEXT').split('\n').forEach((line, i) => rc.fillText(line, p.x, p.y + i * sz * 1.25));
    rc.textAlign = 'left'
  } else if (o.type === 'dimension') {
    const sz = (o.size || S.state.textSize || 22) * s,
      arrow = Math.max(4, Math.min(10, sz * .45));
    rc.font = `${sz}px ${o.font||S.state.textFont||'Arial'}`;
    if (o.dim === 'linear') {
      const a = o.a,
        b = o.b,
        p = o.p || b,
        axis = o.axis || ((Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) ? 'H' : 'V');
      let A, B;
      if (axis === 'H') {
        A = P({
          x: a.x,
          y: p.y
        });
        B = P({
          x: b.x,
          y: p.y
        });
        let SA = P(a),
          SB = P(b);
        rc.beginPath();
        rc.moveTo(SA.x, SA.y);
        rc.lineTo(A.x, A.y);
        rc.moveTo(SB.x, SB.y);
        rc.lineTo(B.x, B.y);
        rc.moveTo(A.x, A.y);
        rc.lineTo(B.x, B.y);
        rc.stroke();
        arrowHead(rc, A, B, arrow);
        arrowHead(rc, B, A, arrow);
        drawTextAt(rc, o.text || dimFmt(Math.abs(b.x - a.x)), {
          x: (A.x + B.x) / 2,
          y: A.y - sz * .65
        }, sz, col, 'center', o.font || S.state.textFont)
      } else {
        A = P({
          x: p.x,
          y: a.y
        });
        B = P({
          x: p.x,
          y: b.y
        });
        let SA = P(a),
          SB = P(b);
        rc.beginPath();
        rc.moveTo(SA.x, SA.y);
        rc.lineTo(A.x, A.y);
        rc.moveTo(SB.x, SB.y);
        rc.lineTo(B.x, B.y);
        rc.moveTo(A.x, A.y);
        rc.lineTo(B.x, B.y);
        rc.stroke();
        arrowHead(rc, A, B, arrow);
        arrowHead(rc, B, A, arrow);
        drawTextAt(rc, o.text || dimFmt(Math.abs(b.y - a.y)), {
          x: A.x + sz * .65,
          y: (A.y + B.y) / 2
        }, sz, col, 'center', o.font || S.state.textFont, -Math.PI / 2)
      }
    } else if (o.dim === 'aligned') {
      const a = o.a,
        b = o.b,
        p = o.p || b,
        u = perpUnit(a, b),
        off = (p.x - a.x) * u.nx + (p.y - a.y) * u.ny,
        d1 = {
          x: a.x + u.nx * off,
          y: a.y + u.ny * off
        },
        d2 = {
          x: b.x + u.nx * off,
          y: b.y + u.ny * off
        };
      let A = P(d1),
        B = P(d2),
        SA = P(a),
        SB = P(b);
      rc.beginPath();
      rc.moveTo(SA.x, SA.y);
      rc.lineTo(A.x, A.y);
      rc.moveTo(SB.x, SB.y);
      rc.lineTo(B.x, B.y);
      rc.moveTo(A.x, A.y);
      rc.lineTo(B.x, B.y);
      rc.stroke();
      arrowHead(rc, A, B, arrow);
      arrowHead(rc, B, A, arrow);
      drawTextAt(rc, o.text || dimFmt(u.l), {
        x: (A.x + B.x) / 2,
        y: (A.y + B.y) / 2 - sz * .55
      }, sz, col, 'center', o.font || S.state.textFont, Math.atan2(B.y - A.y, B.x - A.x))
    } else if (o.dim === 'radius' || o.dim === 'diameter') {
      const c = o.c || o.a,
        r = o.r || dist(c, o.p || o.b),
        pp = o.p || {
          x: c.x + r,
          y: c.y
        },
        C = P(c),
        PP = P(pp);
      rc.beginPath();
      rc.moveTo(C.x, C.y);
      rc.lineTo(PP.x, PP.y);
      rc.stroke();
      arrowHead(rc, PP, C, arrow);
      drawTextAt(rc, o.text || (o.dim === 'diameter' ? `Ø${dimFmt(r*2)}` : `R${dimFmt(r)}`), {
        x: (C.x + PP.x) / 2 + sz * .25,
        y: (C.y + PP.y) / 2 - sz * .25
      }, sz, col, 'left', o.font || S.state.textFont)
    } else if (o.dim === 'angle') {
      let b = R.dimensionBBox(o),
        a = P({
          x: b.minx,
          y: b.miny
        }),
        c = P({
          x: b.maxx,
          y: b.maxy
        });
      rc.setLineDash([4, 4]);
      rc.strokeRect(a.x, a.y, c.x - a.x, c.y - a.y);
      rc.setLineDash([]);
      drawTextAt(rc, o.text || 'ANGLE', {
        x: (a.x + c.x) / 2,
        y: a.y - 4
      }, sz, col, 'center', o.font || S.state.textFont)
    }
  } else if (o.type === 'leader') {
    let a = P(o.a),
      b = P(o.b),
      sz = (o.size || S.state.textSize || 22) * s;
    rc.beginPath();
    rc.moveTo(a.x, a.y);
    rc.lineTo(b.x, b.y);
    rc.lineTo(b.x + sz * 2, b.y);
    rc.stroke();
    arrowHead(rc, a, b, Math.max(5, sz * .42));
    rc.font = `${sz}px ${o.font||S.state.textFont||'Arial'}`;
    rc.fillText(o.text || 'NOTE', b.x + sz * 2.2, b.y)
  } else if (o.type === 'centermark') {
    let c = P(o.c),
      r = Math.max(5, Math.min(16, (o.r || 20) * s * .25));
    rc.moveTo(c.x - r, c.y);
    rc.lineTo(c.x + r, c.y);
    rc.moveTo(c.x, c.y - r);
    rc.lineTo(c.x, c.y + r);
    rc.stroke()
  }
  rc.restore();
}
export function cloneObjectTransformed(o, fn, scale = 1) {
  const c = C.cloneObj(o);
  ['a', 'b', 'c', 'm', 'p', 'v'].forEach(k => {
    if (c[k]) c[k] = fn(c[k])
  });
  if (c.pts) c.pts = c.pts.map(fn);
  if (Number.isFinite(c.r)) c.r *= scale;
  if (Number.isFinite(c.r1)) c.r1 *= scale;
  if (Number.isFinite(c.r2)) c.r2 *= scale;
  if (Number.isFinite(c.rx)) c.rx *= scale;
  if (Number.isFinite(c.ry)) c.ry *= scale;
  return c;
}
export function renderPaperLayoutForExport(rc, spec) {
  ensureDefaultViewport();
  const lay = R.getActiveLayout();
  for (const vp of lay.viewports) {
    const x = (vp.x - spec.origin.x) * spec.scale,
      y = (vp.y - spec.origin.y) * spec.scale,
      w = vp.w * spec.scale,
      h = vp.h * spec.scale;
    rc.save();
    rc.beginPath();
    rc.rect(x, y, w, h);
    rc.clip();
    S.objects.forEach(o => {
      if (!R.isObjectVisible(o)) return;
      const fn = p => ({
        x: vp.x + p.x * vp.view.s + vp.view.x,
        y: vp.y + p.y * vp.view.s + vp.view.y
      });
      R.renderPaperObject(rc, cloneObjectTransformed(o, fn, vp.view.s), spec.scale, spec.origin);
    });
    rc.restore();
    /* Viewport frame is screen-only/non-plot presentation: never emit it into paper raster/PDF export. */
  }
  currentLayoutObjects().forEach(o => {
    if (R.isObjectVisible(o)) R.renderPaperObject(rc, o, spec.scale, spec.origin)
  });
}
export function drawExportPlotMarks(rc, spec) {
  if (!S.plotSettings.cropMarks && !S.plotSettings.registrationMarks) return;
  const d = paperDims(),
    s = spec.scale,
    o = spec.origin,
    len = 6,
    gap = 2;

  function P(x, y) {
    return {
      x: (x - o.x) * s,
      y: (y - o.y) * s
    }
  }
  rc.save();
  rc.strokeStyle = S.paper.bg === '#ffffff' ? '#000' : '#fff';
  rc.lineWidth = Math.max(1, s * .12);
  rc.setLineDash([]);
  if (S.plotSettings.cropMarks) {
    const xs = [0, d.w],
      ys = [0, d.h];
    for (const x of xs)
      for (const y of ys) {
        const sx = x === 0 ? -1 : 1,
          sy = y === 0 ? -1 : 1;
        let a = P(x + sx * gap, y),
          b = P(x + sx * (gap + len), y),
          c = P(x, y + sy * gap),
          e = P(x, y + sy * (gap + len));
        rc.beginPath();
        rc.moveTo(a.x, a.y);
        rc.lineTo(b.x, b.y);
        rc.moveTo(c.x, c.y);
        rc.lineTo(e.x, e.y);
        rc.stroke()
      }
  }
  if (S.plotSettings.registrationMarks) {
    const marks = [P(d.w / 2, -Math.max(4, S.paper.bleed || 6)), P(d.w / 2, d.h + Math.max(4, S.paper.bleed || 6)), P(-Math.max(4, S.paper.bleed || 6), d.h / 2), P(d.w + Math.max(4, S.paper.bleed || 6), d.h / 2)];
    for (const m of marks) {
      rc.beginPath();
      rc.arc(m.x, m.y, Math.max(3, s * 1.5), 0, Math.PI * 2);
      rc.moveTo(m.x - Math.max(6, s * 3), m.y);
      rc.lineTo(m.x + Math.max(6, s * 3), m.y);
      rc.moveTo(m.x, m.y - Math.max(6, s * 3));
      rc.lineTo(m.x, m.y + Math.max(6, s * 3));
      rc.stroke()
    }
  }
  rc.restore();
}
export function paperRasterCanvas(dpi = 300, opts = {}) {
  const spec = paperExportSpec(dpi, !!opts.includeBleed),
    limit = 180000000;
  if (spec.pxW * spec.pxH > limit) {
    log(`PAPER RASTER: ${spec.pxW}x${spec.pxH} too large; use lower dpi`);
    return null
  }
  const c = document.createElement('canvas');
  c.width = spec.pxW;
  c.height = spec.pxH;
  const rc = c.getContext('2d');
  const bg = opts.bg || (opts.transparent ? 'transparent' : (S.paper.bg || '#000000'));
  if (bg === 'transparent') {
    rc.clearRect(0, 0, spec.pxW, spec.pxH)
  } else {
    rc.fillStyle = bg;
    rc.fillRect(0, 0, spec.pxW, spec.pxH)
  }
  renderPaperLayoutForExport(rc, spec);
  drawExportPlotMarks(rc, spec);
  return {
    canvas: c,
    spec
  };
}
VL.paperRasterCanvas = paperRasterCanvas;

function exportPaperPNG(dpi = 300, opts = {}) {
  const r = VL.paperRasterCanvas(dpi, opts);
  if (!r) return;
  const tag = opts.includeBleed ? '_with-bleed' : '_trim';
  const trans = opts.transparent || S.paper.bg === 'transparent' ? '_transparent' : '';
  const a = document.createElement('a');
  a.href = r.canvas.toDataURL('image/png');
  a.download = `iCAD_${S.paper.name}_${S.paper.orientation}${tag}${trans}_${r.spec.dpi}dpi_${r.spec.pxW}x${r.spec.pxH}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  log(`EXPORTPAPERPNG: ${S.paper.name} ${r.spec.dpi}dpi ${r.spec.pxW}x${r.spec.pxH}${opts.includeBleed?' with bleed':' trim'} downloaded`)
}

function exportPaperJPG(dpi = 300, opts = {}) {
  const r = VL.paperRasterCanvas(dpi, {
    ...opts,
    transparent: false,
    bg: (S.paper.bg === 'transparent' ? '#ffffff' : S.paper.bg)
  });
  if (!r) return;
  const tag = opts.includeBleed ? '_with-bleed' : '_trim';
  const a = document.createElement('a');
  a.href = r.canvas.toDataURL('image/jpeg', .92);
  a.download = `iCAD_${S.paper.name}_${S.paper.orientation}${tag}_${r.spec.dpi}dpi_${r.spec.pxW}x${r.spec.pxH}.jpg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  log(`EXPORTPAPERJPG: ${S.paper.name} ${r.spec.dpi}dpi ${r.spec.pxW}x${r.spec.pxH}${opts.includeBleed?' with bleed':' trim'} downloaded`)
}

function zoomPaper() {
  if (S.currentSpace !== 'LAYOUT') {
    S.currentSpace = 'LAYOUT';
    S.viewportEdit = false;
    S.view = S.layoutView;
    ensureDefaultViewport();
    updateSpaceTabs();
  }
  const d = paperDims(),
    bleed = Math.max(0, S.paper.bleed || 0),
    r = {
      minx: -bleed,
      miny: -bleed,
      maxx: d.w + bleed,
      maxy: d.h + bleed
    };
  S.previousView = {
    ...S.layoutView
  };
  const w = Math.max(1, r.maxx - r.minx),
    h = Math.max(1, r.maxy - r.miny);
  S.layoutView.s = Math.max(.05, Math.min(80, Math.min((S.W - 40) / w, (S.H - 40) / h)));
  S.layoutView.x = S.W / 2 - ((r.minx + r.maxx) / 2) * S.layoutView.s;
  S.layoutView.y = S.H / 2 - ((r.miny + r.maxy) / 2) * S.layoutView.s;
  S.view = S.layoutView;
  R.draw();
  log('PAPERFIT: layout paper fitted to view');
}

function qaStatus() {
  let hidden = 0,
    lockedLayer = 0;
  S.objects.forEach(o => {
    const l = layerRecord(ensureObjectLayer(o));
    if (l.visible === false) hidden++;
    if (l.locked) lockedLayer++
  });
  const d = paperDims(),
    trimPxW = Math.round(d.w / 25.4 * (S.paper.dpi || 300)),
    trimPxH = Math.round(d.h / 25.4 * (S.paper.dpi || 300));
  const g = geometryQaReport();
  const legacyName = 'Draft' + 'CAD';
  const hasDraftCAD = (document.title + document.body.innerText).includes(legacyName);
  const dimCount = S.objects.filter(o => o && ['dimension', 'leader', 'centermark'].includes(o.type)).length;
  const loCount = currentLayoutObjects().length;
  log(`QA V0.98: space ${spaceLabel()}, viewports ${R.getActiveLayout().viewports.length}, layoutObjects ${loCount}, vpframe ${S.plotSettings.viewportFrame?'ON':'OFF'}, crop ${S.plotSettings.cropMarks?'ON':'OFF'}, plotStyle ${plotStyleSummary()}, dimensions ${dimCount}, props color ${S.state.color}/lw ${S.state.lw}/lt ${S.state.linetype}, objects ${S.objects.length}, layers ${Object.keys(S.layers.items).length}, hidden ${hidden}, locked-layer objs ${lockedLayer}, paper ${S.paper.name} ${d.w}x${d.h}mm, PNG${S.paper.dpi||300} ${trimPxW}x${trimPxH}, geom zero ${g.zeroLen}, invalid ${g.invalid}, legacy name ${hasDraftCAD?'found':'clean'}`);
}

function setJoinTolerance(v) {
  if (v === undefined || v === '') {
    log(`JOINTOL ${S.joinTolerance} mm`);
    return
  }
  const n = parseFloat(v);
  if (!Number.isFinite(n) || n < 0) {
    log('JOINTOL: enter tolerance in drawing units / mm');
    return
  }
  S.joinTolerance = Math.min(100, n);
  log(`JOINTOL ${S.joinTolerance} mm`);
}
export function polylineLength(pts) {
  let n = 0;
  for (let i = 1; i < (pts || []).length; i++) n += dist(pts[i - 1], pts[i]);
  return n
}
export function cleanPolylinePoints(pts, closed = false, tol = geometryTolerance) {
  if (!pts || pts.length < 2) return pts || [];
  let src = pts.map(C.cloneObj);
  if (closed && dist(src[0], src[src.length - 1]) < tol) src.pop();
  let out = [];
  for (const p of src) {
    if (!out.length || dist(out[out.length - 1], p) > tol) out.push(p)
  }
  // Remove nearly collinear middle points; keeps geometry visually same while improving Join/Trim stability.
  for (let i = out.length - 2; i > 0; i--) {
    const a = out[i - 1],
      b = out[i],
      c = out[i + 1];
    const area = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
    const base = Math.max(dist(a, c), tol);
    if (area / base < tol) {
      out.splice(i, 1)
    }
  }
  if (closed && out.length > 2) out.push(C.cloneObj(out[0]));
  return out;
}

function cleanSelectedPolylines(all = false) {
  const targets = [];
  S.objects.forEach((o, i) => {
    if ((all || S.selected.has(i)) && o && (o.type === 'pline' || o.type === 'polygon') && R.isObjectVisible(o) && !R.isObjectLocked(o)) targets.push(i)
  });
  if (!targets.length) {
    log('POLYCLEAN: select editable polyline or use POLYCLEAN ALL');
    return
  }
  let changed = 0,
    removedPts = 0;
  for (const i of targets) {
    const o = S.objects[i],
      before = o.pts.length,
      closed = !!o.closed || dist(o.pts[0], o.pts[o.pts.length - 1]) < geometryTolerance;
    o.pts = cleanPolylinePoints(o.pts, closed, geometryTolerance);
    o.closed = closed;
    removedPts += Math.max(0, before - o.pts.length);
    changed++;
  }
  S.selected.clear();
  targets.forEach(i => S.selected.add(i));
  R.draw();
  log(`POLYCLEAN: ${changed} polyline(s), removed ${removedPts} redundant point(s)`);
}
export function geometryQaReport() {
  let zeroLen = 0,
    shortSeg = 0,
    openClosedFlags = 0,
    invalid = 0,
    hidden = 0,
    locked = 0,
    plines = 0,
    lines = 0;
  const tol = Math.max(geometryTolerance, 1e-9);
  S.objects.forEach(o => {
    if (!o) return;
    if (!R.isObjectVisible(o)) hidden++;
    if (R.isObjectLocked(o)) locked++;
    if (o.type === 'line') {
      lines++;
      const d = dist(o.a, o.b);
      if (!Number.isFinite(d) || d <= tol) zeroLen++;
      else if (d < tol * 10) shortSeg++;
    }
    if (o.type === 'pline' || o.type === 'polygon') {
      plines++;
      if (!o.pts || o.pts.length < 2) {
        invalid++;
        return
      }
      const closedGeom = dist(o.pts[0], o.pts[o.pts.length - 1]) <= tol;
      if (!!o.closed !== closedGeom && o.pts.length > 2) openClosedFlags++;
      for (let i = 1; i < o.pts.length; i++) {
        const d = dist(o.pts[i - 1], o.pts[i]);
        if (!Number.isFinite(d) || d <= tol) zeroLen++;
        else if (d < tol * 10) shortSeg++
      }
    }
    if (o.type === 'circle' && (!Number.isFinite(o.r) || o.r <= tol)) invalid++;
    if ((o.type === 'ellipse' || o.type === 'ellipsearc') && (!Number.isFinite(o.rx) || !Number.isFinite(o.ry) || Math.abs(o.rx) <= tol || Math.abs(o.ry) <= tol)) invalid++;
  });
  return {
    objects: S.objects.length,
    lines,
    plines,
    zeroLen,
    shortSeg,
    openClosedFlags,
    invalid,
    hidden,
    locked,
    tol,
    joinTolerance: S.joinTolerance
  };
}

function geometryQaStatus() {
  const r = geometryQaReport();
  S.lastGeomReport = r;
  log(`GEOMQA V1.10: obj ${r.objects}, line ${r.lines}, pline ${r.plines}, zero ${r.zeroLen}, short ${r.shortSeg}, closed-flag ${r.openClosedFlags}, invalid ${r.invalid}, hidden ${r.hidden}, locked ${r.locked}, tol ${r.tol}, jointol ${r.joinTolerance}`);
}
export function showHelpPanel(title, sections) {
  if (!menuPopup) return;
  document.querySelectorAll('.menubar span').forEach(x => x.classList.remove('menu-active'));
  menuPopup.classList.add('help');
  menuPopup.innerHTML = '';
  const t = document.createElement('div');
  t.className = 'menu-title';
  t.textContent = title;
  menuPopup.appendChild(t);
  for (const sec of sections) {
    const box = document.createElement('div');
    box.className = 'help-section';
    if (sec.heading) {
      const h = document.createElement('div');
      h.className = 'help-heading';
      h.textContent = sec.heading;
      box.appendChild(h)
    }
    for (const line of sec.lines || []) {
      const p = document.createElement('div');
      p.className = 'help-line';
      p.innerHTML = String(line).replace(/`([^`]+)`/g, '<span class="help-code">$1</span>');
      box.appendChild(p)
    }
    menuPopup.appendChild(box);
  }
  const close = document.createElement('button');
  close.textContent = 'Close';
  close.addEventListener('click', closeMenuPopup);
  menuPopup.appendChild(close);
  menuPopup.style.left = '8px';
  menuPopup.style.top = '46px';
  menuPopup.style.display = 'block';
  const mw = menuPopup.offsetWidth || 520,
    mh = menuPopup.offsetHeight || 520;
  menuPopup.style.left = Math.max(4, Math.min(8, window.innerWidth - mw - 6)) + 'px';
  menuPopup.style.top = Math.max(4, Math.min(46, window.innerHeight - mh - 6)) + 'px';
}
VL.showHelpPanel = showHelpPanel;

function showQuickHelp() {
  VL.showHelpPanel('iCAD V0.98 快速指令表', [{
      heading: '日常檔案',
      lines: ['`SAVE` 儲存 JSON 草稿；`OPEN` 開啟 JSON 草稿；V0.98 會保存 Dimensions / Text / Properties / Layout Objects / Title Fields / Block Definitions / SVG Import settings。', '`PNG300` 輸出圖紙裁切版 300dpi；`PNGBLEED300` 輸出含出血。', '`JPG300` 輸出圖紙 JPG；`SVGIMPORT` 匯入 SVG；`EXPORTSVG` / `DXFOUT` 匯出交換格式。']
    },
    {
      heading: '圖紙 / 海報',
      lines: ['`PAPER A4 / A3 / A2 / A1 / A0` 設定圖紙。', '`LANDSCAPE` / `PORTRAIT` 切換橫直式。', '`BLEED 3`、`MARGIN 10`、`GRIDPAPER 6 8 5` 設定出血、安全邊界與版面格線。', '`PAPERFIT` 將 Layout 圖紙置中顯示；`PAPERINFO` 顯示輸出像素。']
    },
    {
      heading: 'Classic Toolbar / Properties / Poster Finish',
      lines: ['`MODEL` 進入完整模型空間；`LAYOUT` / `PSPACE` 回到配置空間。', '`MSPACE` 或雙擊 Viewport 進入模型；`Esc` 或雙擊 Viewport 外部返回配置。', '`VPORT` 重建預設 Viewport；`VPORTFIT` 將模型置入目前 Viewport。`VPCYCLE` / `VPSELECT 2` 選取 Viewport；可直接拖曳 Viewport frame 邊與角。']
    },
    {
      heading: 'CAD 繪製與修改',
      lines: ['`L` 線、`PL` 聚合線、`REC` 矩形、`C` 圓、`A` 弧、`MTEXT` 多行文字。', '`O` Offset、`TR ALL` 修剪、`EX ALL` 延伸、`BR` 切斷、`J` 接合。', '`POLYCLEAN` 清理選取 polyline；`GEOMQA` 檢查圖形；`GEOMCOREQA` 檢查 V1.00 幾何核心。']
    },
    {
      heading: 'Classic Toolbar / 性質',
      lines: ['`COLOR RED / #336699 / BYLAYER` 設定目前顏色。', '`LW 0.5 / 1 / 2` 設定目前線寬；`LT DASHED / CENTER` 設定線型。', '`PROPERTIES` 顯示目前或選取物件性質；`APPLYPROP` 套用目前性質到選取物件。', '`LAYER NEW name`、`LAYER COLOR name RED` 管理圖層。']
    },
    {
      heading: 'Poster Finish',
      lines: ['`ALIGNLEFT / ALIGNCENTER / ALIGNRIGHT / ALIGNTOP / ALIGNMIDDLE / ALIGNBOTTOM` 對齊選取物件。', '`DISTH / DISTV` 水平/垂直分散 3 個以上物件。', '`GROUP / UNGROUP` 群組與解群組。', '`FILL RED / NOFILL` 設定或清除填色；`PALETTE POSTER / PAPER / MUSEUM` 切換海報色盤。']
    },
    {
      heading: '標註 / 文字',
      lines: ['`DIMLINEAR / DIMALIGNED / DIMANGULAR` 建立線性、對齊與角度標註。', '`DIMRADIUS / DIMDIAMETER / CENTERMARK` 對圓與弧建立半徑、直徑與中心標記。', '`LEADER` 建立引線註記。', '`TEXTSIZE / TEXTALIGN / TEXTFONT / TEXTEDIT / DIMPREC` 控制文字與標註顯示。']
    },
    {
      heading: 'V0.98 PosterLad First / Grammar Database',
      lines: ['`STYLEPAUSE` 查看非 PosterLad 風格暫停狀態；目前主線只保留 PosterLad。', '`GRAMMAR POSTERLAD` 回到基準；非 PosterLad 風格暫停，不作為目前主線。', '`PLAD` 套用 PosterLad 快速開始。', '`POSTERDB` 開啟可見資料庫面板；`PLADDBQA` 檢查 Appendix A 匯入映射；`PLADCONTROL` 調整強度、重心、密度與 motif。', '`PLADGENQA` 檢查目前生成規則；`PLADRATIOQA` 比對輸出與資料庫目標。', '`PLADPALETTE LIST` / `PLADPALETTE BAUHAUS_CLEAN` 查看或套用色盤。', '`PLADCOMPOSITION LIST` / `PLADCOMPOSITION POSTERLAD_MOSAIC_GRID` 查看或套用構圖。', '`PLADMOTIF LIST` 查看幾何母題。', '`PLADINTENSITY QUIET / BOLD`、`PLADBALANCE LEFT / UPPER_RIGHT` 可在成像前快速調整。', '`PLADBOARD 12` 可快速建立 12 張變體與接觸表。', '`PLADIMPORTV01` 重載內建 Appendix A v0.1；`EXPORTPOSTERDB` 匯出資料庫 JSON；`IMPORTPOSTERDB` 貼上分析視窗回傳資料。']
    },
    {
      heading: 'V0.98 Grammar Smoke Test',
      lines: ['`GRAMMARSMOKE` 檢查多風格資料庫註冊、active grammar、quickStart、palette / composition / motif 是否可被 MAKEPOSTER 使用。', '`GRAMMAR ACTIVE` 顯示目前 active grammar 的 counts 與 readiness。', '`GRAMMARSMOKE CLONE` 建立非藝術風格的 `SMOKE_TEST_STYLE`，用來測試多風格切換，不代表 Bauhaus / Swiss / Japanese Minimal 的正式資料庫。', '`EXPORTACTIVEGRAMMAR` 只匯出目前 active grammar，方便 Style Grammar Template Builder 回收測試。']
    },
    {
      heading: 'V0.98 Poster Generate / Variant / Curation',
      lines: ['`MAKEPOSTER` 依目前 active grammar DB 的色盤、構圖 rules 與 motif layer 產生海報。', '`VARIATE` 產生下一張變體。', '`POSTERSET 12` 建立 12 張 Layout 變體。', '`CONTACTSHEET` 建立接觸表。', '`RATEVARIANT 3 5` 將第 3 張評為 5 星。', 'Production / Release / Archive 指令仍保留，但目前從主工具列退到暫藏區。']
    },
    {
      heading: 'V0.98 SVG / Vector Import',
      lines: ['`SVGIMPORT / SVGIN` 匯入 SVG 檔；`SVGPASTE` 從剪貼簿匯入 SVG 文字。', '`SVGOPTIONS SCALE / LAYER / CLEANUP` 設定匯入倍率、圖層與自動清理。', '`SVGCLEAN` 清理零長度線與 polyline 重複點；`SVGQA / VECTORQA` 顯示匯入報告。', '`VECTORMAN` 開啟 SVG Import Manager；`SVGFIT` 將選取 Layout vectors 貼齊 Safe Area。']
    },
    {
      heading: 'V0.98 CAD Core / Managers / Export QA',
      lines: ['`PLOTSTYLE` 開啟輸出樣式面板；`PLOTSTYLE MONO / GRAY / COLOR` 不改物件色彩只改輸出。', '`LAYMAN` 開啟 Layer Manager；`LAYERQA` 檢查圖層；`SELECTLAYER DIM` 選取指定圖層。', '`SHEETREPORT` 顯示多 Layout / 輸出報告；`OBJECTLIST` 顯示目前編輯空間物件清單。', '`OVERKILL` 清除重複線、矩形、圓與文字；`PNGALL300` 批次輸出所有 Layout。']
    },
    {
      heading: 'V0.98 Layout Manager / Grip Editing',
      lines: ['`LMAN` 開啟 Layout Manager 面板。', '`GRIPQA` 檢查 Layout Object / Viewport grip editing。', '`TITLEFIELDS PROJECT name`、`TITLEFIELDS REVISION B` 設定標題欄欄位；`TBUPDATE` 更新既有標題欄。', '`PAPERIMAGE` / `PAPERLOGO` 在紙空間放置 Logo / bitmap。']
    },
    {
      heading: '排版輔助',
      lines: ['`MATCHPROP / MA` 複製性質。', '`DIST / MEASURE` 兩點距離與角度。', '`AREA` 面積初版。', '`LAYER INFO`、`LAYER REF`、`LAYER LOCK / UNLOCK / ON / OFF` 管理圖層。']
    },
    {
      heading: 'V0.98 交付 / 交接規則',
      lines: ['`DELIVERYRULES` / `HANDOFFRULES` 顯示 iCAD 後續交付規則。', '後續改版不在 ChatGPT 對話中顯示 HTML preview；只交付 ZIP 與文件下載。', 'HTML 檔仍會包含在 package zip 內，避免單獨預覽造成視窗卡頓。']
    },
    {
      heading: '視窗與穩定',
      lines: ['`MODEL` / `LAYOUT` 切換模型與配置；`MSPACE` / `PSPACE` 進出 viewport。`VPORT 2 / VPORT 4 / VPORTADD / VPORTDEL / VPLOCK / VPSCALE` 管理 viewport。`PLOTQA` 輸出檢查；`CROPMARKS ON` / `REGMARKS ON` 完稿標記。`COMPACT AUTO / ON / ULTRA / OFF` 工具列密度。', '`QA` 綜合檢查；`RECOVER` 恢復自動備份；`AUTOSAVE STATUS` 查看自動備份。']
    }
  ]);
  log('HELP: quick command guide opened');
}

function showReleaseInfo() {
  VL.showHelpPanel('iCAD V0.98 Grammar Mainline Resume / Built-in Style Pack Pass', [{
      heading: '定位',
      lines: ['iCAD 是 Precision Graphic CAD / Poster Grammar CAD。', 'V0.98 接續 V0.96 browser-safe toolbar pass，回到 Grammar 主線。', '本版加入 Bauhaus / Swiss Poster / Japanese Minimal 三個內建 starter grammar packs，可直接做多風格切換與 MAKEPOSTER smoke test。']
    },
    {
      heading: '新指令',
      lines: ['`CADSTABLEQA` 檢查 V0.98 工具列密度與 CAD 穩定狀態。', '`PLADWORKFLOW` 開啟 PosterLad 功能操作方式與作品關係。', '`STYLEPAUSE` 顯示非 PosterLad 風格暫停狀態。', '`MAKEPOSTER` / `PLADBOARD 12` 目前以 PosterLad 為主線。']
    },
    {
      heading: '交付規則',
      lines: ['後續 iCAD 改版不在 ChatGPT 對話中顯示 HTML preview。', '交付以 package zip 與 markdown 文件為主；HTML 放在 zip 內。', '畫面檢查由使用者下載到本機瀏覽器測試，再回傳截圖或問題點。']
    }
  ]);
  log('RELEASEINFO: iCAD V0.98 built-in style grammar packs active');
}

function showDeliveryRules() {
  VL.showHelpPanel('iCAD V0.98 Delivery / Handoff Rules', [{
      heading: 'Core Rule',
      lines: ['不要在 ChatGPT 對話中顯示或嵌入 HTML preview。', '只提供下載檔案：package zip、Checklist、Quick Command Guide、Test Report、Handoff Rules。', 'HTML 檔仍保留在 zip 中，但不單獨作為預覽檔展示。']
    },
    {
      heading: 'Why',
      lines: ['iCAD 是單一大型 HTML，內含大量 JS / CSS / grammar database。', '反覆在 ChatGPT 對話內預覽會讓視窗與上下文越來越重。', '本機瀏覽器測試更準確，也更接近實際使用。']
    },
    {
      heading: 'Next Window Must Follow',
      lines: ['先讀取最新 package / checklist / quick command guide / handoff rules。', '不得主動開啟 HTML preview。', '除非使用者明確要求，否則不截圖、不嵌入預覽、不貼完整 HTML。']
    }
  ]);
  log('DELIVERYRULES V0.98: package-only / no-preview handoff rule active');
}

function releaseCheck() {
  const d = paperDims(),
    g = geometryQaReport();
  const visible = S.objects.filter(o => R.isObjectVisible(o)).length;
  const layersCount = Object.keys(S.layers.items).length;
  const ok = (layersCount >= 4 && d.w > 0 && d.h > 0 && g.invalid === 0);
  log(`RELEASECHECK V0.98: ${ok?'ready':'needs QA'}; Grammar DB smoke workflow active, visible ${visible}/${S.objects.length}, paper ${S.paper.name} ${d.w}x${d.h}mm, viewports ${R.getActiveLayout().viewports.length}, layers ${layersCount}, geom invalid ${g.invalid}, zero ${g.zeroLen}`);
}
export function pathForObj(o) {
  ctx.beginPath();
  if (o.type === 'rect') {
    let a = scr(o.a),
      b = scr(o.b);
    ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y);
    return true
  }
  if (o.type === 'circle') {
    let c = scr(o.c);
    ctx.arc(c.x, c.y, o.r * S.view.s, 0, Math.PI * 2);
    return true
  }
  if (o.type === 'ellipse') {
    let c = scr(o.c);
    ctx.ellipse(c.x, c.y, Math.abs(o.rx) * S.view.s, Math.abs(o.ry) * S.view.s, 0, 0, Math.PI * 2);
    return true
  }
  if (o.type === 'polygon' || o.type === 'pline') {
    if (!o.pts || o.pts.length < 3) return false;
    let p0 = scr(o.pts[0]);
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < o.pts.length; i++) {
      let p = scr(o.pts[i]);
      ctx.lineTo(p.x, p.y)
    }
    ctx.closePath();
    return true
  }
  return false;
}

function drawPattern(o) {
  let b = R.bbox(o);
  ctx.save();
  if (!pathForObj(o)) {
    ctx.restore();
    return
  }
  ctx.clip();
  const a = scr({
      x: b.minx,
      y: b.miny
    }),
    c = scr({
      x: b.maxx,
      y: b.maxy
    });
  if (o.fillColor) {
    ctx.globalAlpha = o.posterSolid ? 1 : .62;
    ctx.fillStyle = resolveColor(o.fillColor, o);
    ctx.fillRect(Math.min(a.x, c.x) - 20, Math.min(a.y, c.y) - 20, Math.abs(c.x - a.x) + 40, Math.abs(c.y - a.y) + 40);
    ctx.globalAlpha = 1
  } else if (o.fill) {
    ctx.fillStyle = 'rgba(255,255,255,.08)';
    ctx.fillRect(Math.min(a.x, c.x) - 20, Math.min(a.y, c.y) - 20, Math.abs(c.x - a.x) + 40, Math.abs(c.y - a.y) + 40)
  }
  if (o.gradient) {
    let g = ctx.createLinearGradient(a.x, a.y, c.x, c.y);
    g.addColorStop(0, 'rgba(255,255,255,.28)');
    g.addColorStop(1, 'rgba(255,255,255,.02)');
    ctx.fillStyle = g;
    ctx.fillRect(Math.min(a.x, c.x) - 20, Math.min(a.y, c.y) - 20, Math.abs(c.x - a.x) + 40, Math.abs(c.y - a.y) + 40)
  }
  if (o.hatch) {
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = 1;
    let x0 = Math.min(a.x, c.x) - 80,
      x1 = Math.max(a.x, c.x) + 80,
      y0 = Math.min(a.y, c.y) - 80,
      y1 = Math.max(a.y, c.y) + 80;
    for (let x = x0 - (y1 - y0); x < x1 + 80; x += 10) {
      ctx.beginPath();
      ctx.moveTo(x, y1);
      ctx.lineTo(x + (y1 - y0), y0);
      ctx.stroke()
    }
  }
  ctx.restore();
}
export function __iCADBaseDraw() {
  document.querySelectorAll('.grip').forEach(x => {
    if (!x._gripPool || (S.currentSpace === 'LAYOUT' && !S.viewportEdit)) x.remove()
  });
  ctx.clearRect(0, 0, S.W, S.H);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, S.W, S.H);
  if (S.currentSpace === 'LAYOUT') C.drawLayoutSpace();
  else {
    R.drawGrid();
    updateUCS();
    S.objects.forEach((o, i) => R.drawObj(o, S.selected.has(i) || i === S.hoverIndex));
    if (S.temp) R.drawObj(S.temp, true);
    C.drawGhost();
    R.drawGrips();
  }
}
