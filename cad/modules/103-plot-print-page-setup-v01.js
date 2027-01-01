// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __iCADInputRouter,
  cloneObjectTransformed,
  clonePaperState,
  dimFmt,
  defaultViewport,
  ensureObjectLayer,
  historyPrepare,
  historyRollback,
  icadArrayMembers,
  layerRecord,
  layoutWrd,
  log,
  mouse,
  plotLineweight,
  plotStrokeColor,
  showHelpPanel,
  wrap
} from '../platform/core/core.js';

(() => {
  'use strict';
  const VERSION = 'iCAD Plot / Print / Page Setup v0.2';
  const core = window.__iCAD_CORE_V1__;
  if (!core?.command?.register || !window.__iCAD_LAYOUT_PAPER_SPACE_V01__) {
    console.error(VERSION + ': required Core/Layout authority unavailable');
    return
  }
  const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));
  const U = v => String(v ?? '').trim().toUpperCase();
  const finite = (v, d = 0) => Number.isFinite(Number(v)) ? Number(v) : d;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const PAPER_MM = {
    A0: [841, 1189],
    A1: [594, 841],
    A2: [420, 594],
    A3: [297, 420],
    A4: [210, 297],
    A5: [148, 210]
  };
  const FIXED_SCALES = [1, 2, 5, 10, 20, 50, 100];
  const DEVICE = {
    VIRTUAL_PDF: {
      id: 'VIRTUAL_PDF',
      label: 'Virtual PDF / Browser PDF',
      hardware: false,
      defaultMargins: {
        left: 5,
        right: 5,
        top: 5,
        bottom: 5
      }
    },
    BROWSER_PRINT: {
      id: 'BROWSER_PRINT',
      label: 'Browser Print',
      hardware: false,
      defaultMargins: {
        left: 5,
        right: 5,
        top: 5,
        bottom: 5
      }
    }
  };

  function activePlotRoot() {
    let r = S.layouts?.plotStateV1;
    if (!r || r.version !== 1) {
      r = {
        version: 1,
        modelSetup: null,
        named: {}
      };
      S.layouts.plotStateV1 = r
    }
    return r
  }
  const plotRoot = /** @type {any} */ (new Proxy({}, {
    get(_, k) {
      return activePlotRoot()[k]
    },
    set(_, k, v) {
      activePlotRoot()[k] = v;
      return true
    },
    deleteProperty(_, k) {
      return delete activePlotRoot()[k]
    },
    ownKeys() {
      return Reflect.ownKeys(activePlotRoot())
    },
    getOwnPropertyDescriptor(_, k) {
      const d = Object.getOwnPropertyDescriptor(activePlotRoot(), k);
      return d ? {
        ...d,
        configurable: true
      } : undefined
    }
  }));
  const plotTransient = {
    lastPlan: null,
    lastOutput: null
  };
  const now = () => new Date().toISOString();
  const alloc = prefix => G.v300Uid(prefix);

  function paperDims(name = 'A4', orientation = 'PORTRAIT') {
    const a = PAPER_MM[U(name)] || PAPER_MM.A4;
    return U(orientation) === 'LANDSCAPE' ? {
      w: Math.max(...a),
      h: Math.min(...a)
    } : {
      w: Math.min(...a),
      h: Math.max(...a)
    }
  }

  function normalizeMargins(m, device = 'VIRTUAL_PDF') {
    const d = DEVICE[device]?.defaultMargins || DEVICE.VIRTUAL_PDF.defaultMargins;
    if (Number.isFinite(Number(m))) m = {
      left: +m,
      right: +m,
      top: +m,
      bottom: +m
    };
    m = m || {};
    return {
      left: Math.max(0, finite(m.left, d.left)),
      right: Math.max(0, finite(m.right, d.right)),
      top: Math.max(0, finite(m.top, d.top)),
      bottom: Math.max(0, finite(m.bottom, d.bottom))
    }
  }

  function targetInfo() {
    if (S.currentSpace === 'MODEL') return {
      kind: 'MODEL',
      layout: null,
      targetLayoutId: 'MODEL'
    };
    const lay = S.layouts?.items?.[S.layouts.current];
    return {
      kind: 'LAYOUT',
      layout: lay,
      targetLayoutId: lay?.layoutId || ''
    }
  }

  function defaultSetup(target = targetInfo()) {
    const isLayout = target.kind === 'LAYOUT',
      p = isLayout ? (target.layout?.paper || S.paper) : S.paper,
      name = String(p?.name || 'A4').toUpperCase(),
      orientation = U(p?.orientation || 'PORTRAIT'),
      d = paperDims(name, orientation),
      m = normalizeMargins(p?.margin ?? 5);
    return {
      pageSetupId: alloc('PAGESETUP'),
      name: isLayout ? `${target.layout?.name||'Layout'} Setup` : 'Model Setup',
      targetLayoutId: target.targetLayoutId,
      device: 'VIRTUAL_PDF',
      paperSize: name,
      paperWidth: d.w,
      paperHeight: d.h,
      orientation,
      printableArea: null,
      margins: m,
      plotAreaMode: isLayout ? 'LAYOUT' : 'EXTENTS',
      plotWindow: null,
      plotOffset: {
        x: 0,
        y: 0
      },
      centerPlot: !isLayout,
      plotScaleMode: isLayout ? 'FIXED' : 'FIT',
      plotScaleNumerator: 1,
      plotScaleDenominator: 1,
      fitToPaper: !isLayout,
      plotStyleMode: 'COLOR',
      plotStyleTable: 'NONE',
      plotLineweights: true,
      plotTransparency: false,
      copies: 1,
      outputTarget: 'BROWSER_PRINT',
      paperUnits: 'MM',
      drawingUnits: 'MM',
      saveChangesToLayout: false,
      createdAt: now(),
      updatedAt: now()
    }
  }

  function normalizeSetup(s, target = targetInfo(), {
    remint = false
  } = {}) {
    const base = defaultSetup(target),
      q = {
        ...base,
        ...clone(s || {})
      };
    if (remint || !q.pageSetupId || q.targetLayoutId !== target.targetLayoutId) q.pageSetupId = alloc('PAGESETUP');
    q.targetLayoutId = target.targetLayoutId;
    q.device = DEVICE[U(q.device)] ? U(q.device) : 'VIRTUAL_PDF';
    q.paperSize = PAPER_MM[U(q.paperSize)] ? U(q.paperSize) : 'A4';
    q.orientation = U(q.orientation) === 'LANDSCAPE' ? 'LANDSCAPE' : 'PORTRAIT';
    const d = paperDims(q.paperSize, q.orientation);
    q.paperWidth = d.w;
    q.paperHeight = d.h;
    q.margins = normalizeMargins(q.margins, q.device);
    q.printableArea = {
      x: q.margins.left,
      y: q.margins.top,
      w: Math.max(0.1, d.w - q.margins.left - q.margins.right),
      h: Math.max(0.1, d.h - q.margins.top - q.margins.bottom)
    };
    q.plotAreaMode = U(q.plotAreaMode || base.plotAreaMode);
    if (!['DISPLAY', 'EXTENTS', 'WINDOW', 'LAYOUT', 'LIMITS', 'VIEW'].includes(q.plotAreaMode)) q.plotAreaMode = base.plotAreaMode;
    if (target.kind === 'MODEL' && q.plotAreaMode === 'LAYOUT') q.plotAreaMode = 'EXTENTS';
    if (target.kind === 'LAYOUT' && q.plotAreaMode === 'LIMITS') q.plotAreaMode = 'LAYOUT';
    q.plotOffset = {
      x: finite(q.plotOffset?.x, 0),
      y: finite(q.plotOffset?.y, 0)
    };
    q.plotScaleNumerator = Math.max(1e-9, finite(q.plotScaleNumerator, 1));
    q.plotScaleDenominator = Math.max(1e-9, finite(q.plotScaleDenominator, 1));
    q.fitToPaper = !!q.fitToPaper;
    q.centerPlot = !!q.centerPlot;
    if (q.plotAreaMode === 'LAYOUT') {
      q.fitToPaper = false;
      q.plotScaleMode = 'FIXED';
      q.plotScaleNumerator = 1;
      q.plotScaleDenominator = 1;
      q.centerPlot = false;
      q.plotOffset = {
        x: 0,
        y: 0
      }
    } else q.plotScaleMode = q.fitToPaper ? 'FIT' : 'FIXED';
    q.plotStyleMode = ['COLOR', 'MONO', 'MONOCHROME', 'GRAY', 'GREY', 'GRAYSCALE'].includes(U(q.plotStyleMode)) ? U(q.plotStyleMode) : 'COLOR';
    q.plotLineweights = q.plotLineweights !== false;
    q.plotTransparency = !!q.plotTransparency;
    q.copies = clamp(Math.trunc(finite(q.copies, 1)), 1, 99);
    q.outputTarget = ['BROWSER_PRINT', 'PDF'].includes(U(q.outputTarget)) ? U(q.outputTarget) : 'BROWSER_PRINT';
    q.saveChangesToLayout = !!q.saveChangesToLayout;
    q.paperUnits = 'MM';
    q.drawingUnits = 'MM';
    q.createdAt = q.createdAt || now();
    q.updatedAt = q.updatedAt || q.createdAt;
    return q
  }

  function ensureCurrentSetup() {
    const t = targetInfo();
    if (t.kind === 'MODEL') {
      plotRoot.modelSetup = normalizeSetup(plotRoot.modelSetup, t);
      return plotRoot.modelSetup
    }
    if (!t.layout) return normalizeSetup(null, t);
    t.layout.pageSetup = normalizeSetup(t.layout.pageSetup, t, {
      remint: !!t.layout.pageSetup && t.layout.pageSetup.targetLayoutId !== t.targetLayoutId
    });
    return t.layout.pageSetup
  }

  function setupSemantic(s) {
    const q = clone(s || {});
    delete q.updatedAt;
    return q
  }

  function sameSetup(a, b) {
    return JSON.stringify(setupSemantic(a)) === JSON.stringify(setupSemantic(b))
  }

  function namedSemantic(s) {
    const q = setupSemantic(s);
    delete q.pageSetupId;
    delete q.name;
    delete q.targetLayoutId;
    delete q.createdAt;
    return q
  }

  function sameNamedSetup(a, b) {
    return JSON.stringify(namedSemantic(a)) === JSON.stringify(namedSemantic(b))
  }

  function transaction(label, fn) {
    historyPrepare(label);
    let out;
    try {
      out = fn();
      R.historyCommit()
    } catch (e) {
      historyRollback?.();
      throw e
    }
    window.__iCAD_DOCUMENT_MANAGER_V01__?.notifyStateMutation?.(label);
    return out
  }

  function syncLayoutPaper(setup) {
    const t = targetInfo();
    if (t.kind !== 'LAYOUT' || !t.layout) return;
    const d = paperDims(setup.paperSize, setup.orientation);
    t.layout.paper = {
      ...(t.layout.paper || clonePaperState()),
      name: setup.paperSize,
      w: d.w,
      h: d.h,
      orientation: setup.orientation,
      margin: Math.max(setup.margins.left, setup.margins.right, setup.margins.top, setup.margins.bottom)
    };
    S.paper = {
      ...S.paper,
      ...t.layout.paper
    };
    R.draw?.()
  }

  function updateCurrent(patch = {}, label = 'Page Setup') {
    const t = targetInfo(),
      cur = ensureCurrentSetup(),
      candidate = normalizeSetup({
        ...cur,
        ...clone(patch)
      }, t);
    candidate.pageSetupId = cur.pageSetupId;
    candidate.createdAt = cur.createdAt || candidate.createdAt;
    candidate.updatedAt = cur.updatedAt || candidate.updatedAt;
    if (sameSetup(cur, candidate)) return cur;
    let out;
    transaction(label, () => {
      out = {
        ...candidate,
        updatedAt: now()
      };
      if (t.kind === 'MODEL') plotRoot.modelSetup = out;
      else t.layout.pageSetup = out;
      if (t.kind === 'LAYOUT') syncLayoutPaper(out)
    });
    return out
  }

  function saveNamed(name, source = ensureCurrentSetup()) {
    const n = String(name || '').trim();
    if (!n) return false;
    const key = Object.keys(plotRoot.named).find(k => k.toLowerCase() === n.toLowerCase());
    if (key && key !== n) return false;
    const existing = key ? plotRoot.named[key] : null,
      candidate = {
        ...clone(source),
        pageSetupId: existing?.pageSetupId || alloc('PAGESETUP_NAMED'),
        name: n,
        targetLayoutId: 'NAMED',
        createdAt: existing?.createdAt || source?.createdAt || now(),
        updatedAt: existing?.updatedAt || now()
      };
    if (existing && sameNamedSetup(existing, candidate)) return true;
    transaction('Named Page Setup', () => {
      candidate.updatedAt = now();
      plotRoot.named[n] = candidate
    });
    return true
  }

  function applyNamed(name) {
    const key = Object.keys(plotRoot.named).find(k => k.toLowerCase() === String(name || '').toLowerCase());
    if (!key) return false;
    const src = clone(plotRoot.named[key]);
    delete src.pageSetupId;
    src.name = targetInfo().kind === 'LAYOUT' ? `${S.layouts.current} Setup` : 'Model Setup';
    updateCurrent(src, 'Apply Named Page Setup');
    return true
  }

  function deleteNamed(name) {
    const key = Object.keys(plotRoot.named).find(k => k.toLowerCase() === String(name || '').toLowerCase());
    if (!key) return false;
    transaction('Delete Named Page Setup', () => delete plotRoot.named[key]);
    return true
  }

  function renameNamed(fromName, toName) {
    const from = String(fromName || '').trim(),
      to = String(toName || '').trim();
    if (!from || !to) return false;
    const sourceKey = Object.keys(plotRoot.named).find(k => k.toLowerCase() === from.toLowerCase());
    if (!sourceKey) return false;
    if (sourceKey === to) return true;
    const collision = Object.keys(plotRoot.named).find(k => k.toLowerCase() === to.toLowerCase());
    if (collision && collision !== sourceKey) return false;
    transaction('Rename Named Page Setup', () => {
      const item = plotRoot.named[sourceKey];
      delete plotRoot.named[sourceKey];
      plotRoot.named[to] = {
        ...item,
        name: to,
        updatedAt: now()
      }
    });
    return true
  }

  function plotEligible(o) {
    if (!o) return false;
    const l = layerRecord?.(ensureObjectLayer?.(o) ?? o.layer ?? '0');
    return l?.visible !== false && !l?.frozen && l?.plottable !== false
  }

  function unionBounds(arr) {
    let out = null;
    for (const o of arr || []) {
      if (!plotEligible(o)) continue;
      try {
        const b = R.bbox(o);
        if (!b || ![b.minx, b.miny, b.maxx, b.maxy].every(Number.isFinite)) continue;
        out = out ? {
          minx: Math.min(out.minx, b.minx),
          miny: Math.min(out.miny, b.miny),
          maxx: Math.max(out.maxx, b.maxx),
          maxy: Math.max(out.maxy, b.maxy)
        } : {
          ...b
        }
      } catch (_) {
        /* 合理忽略：逐物件範圍探測，失敗跳過該物件 */
      }
    }
    return out
  }

  function viewBounds(v) {
    const s = Math.max(1e-9, finite(v?.s, 1));
    return {
      minx: (0 - finite(v?.x, 0)) / s,
      miny: (0 - finite(v?.y, 0)) / s,
      maxx: (S.W - finite(v?.x, 0)) / s,
      maxy: (S.H - finite(v?.y, 0)) / s
    }
  }

  function layoutExtents(lay) {
    const arr = [...(lay?.layoutObjects || [])];
    for (const vp of lay?.viewports || []) {
      if (vp?.visible === false || vp?.on === false) continue;
      arr.push({
        type: 'rect',
        a: {
          x: vp.x,
          y: vp.y
        },
        b: {
          x: vp.x + vp.w,
          y: vp.y + vp.h
        },
        layer: vp.layer || '0'
      })
    }
    return unionBounds(arr)
  }

  function sourceBounds(setup) {
    const t = targetInfo(),
      mode = U(setup.plotAreaMode);
    if (mode === 'WINDOW') return setup.plotWindow && [setup.plotWindow.minx, setup.plotWindow.miny, setup.plotWindow.maxx, setup.plotWindow.maxy].every(Number.isFinite) ? clone(setup.plotWindow) : null;
    if (mode === 'DISPLAY') return t.kind === 'MODEL' ? viewBounds(S.modelView) : viewBounds(S.layoutView);
    if (mode === 'LAYOUT' && t.kind === 'LAYOUT') return {
      minx: 0,
      miny: 0,
      maxx: setup.paperWidth,
      maxy: setup.paperHeight
    };
    if (mode === 'VIEW' || mode === 'LIMITS') return null;
    return t.kind === 'MODEL' ? unionBounds(S.objects) : layoutExtents(t.layout)
  }

  function makePlan(setup = ensureCurrentSetup()) {
    setup = normalizeSetup(setup, targetInfo());
    const b = sourceBounds(setup),
      p = {
        x: setup.printableArea.x,
        y: setup.printableArea.y,
        w: setup.printableArea.w,
        h: setup.printableArea.h
      },
      warnings = [];
    if (!b) warnings.push(setup.plotAreaMode === 'VIEW' ? 'Named View plot area deferred' : setup.plotAreaMode === 'LIMITS' ? 'Model Limits plot area deferred' : 'No plottable geometry / plot window not defined');
    const src = b || {
        minx: 0,
        miny: 0,
        maxx: 1,
        maxy: 1
      },
      sw = Math.max(1e-9, src.maxx - src.minx),
      sh = Math.max(1e-9, src.maxy - src.miny);
    let scale;
    if (setup.plotAreaMode === 'LAYOUT' && targetInfo().kind === 'LAYOUT') scale = 1;
    else if (setup.fitToPaper) scale = Math.min(p.w / sw, p.h / sh);
    else scale = setup.plotScaleNumerator / setup.plotScaleDenominator;
    const used = {
      w: sw * scale,
      h: sh * scale
    };
    let origin = {
      x: p.x + setup.plotOffset.x,
      y: p.y + setup.plotOffset.y
    };
    if (setup.centerPlot && setup.plotAreaMode !== 'LAYOUT') origin = {
      x: p.x + (p.w - used.w) / 2,
      y: p.y + (p.h - used.h) / 2
    };
    if (used.w > p.w + 1e-7 || used.h > p.h + 1e-7) warnings.push('Plot content exceeds printable area');
    if (setup.plotAreaMode === 'LAYOUT' && setup.fitToPaper) warnings.push('Layout area cannot use Fit to Paper');
    const outputValid = !!b && Number.isFinite(scale) && scale > 0 && p.w > 0 && p.h > 0,
      invalidReason = outputValid ? '' : (b ? 'Invalid printable/scale plan' : 'No valid plot source for current area mode');
    const plan = {
      version: 1,
      status: warnings.length ? 'WARN' : 'PASS',
      outputValid,
      invalidReason,
      space: targetInfo().kind,
      layoutId: targetInfo().targetLayoutId,
      pageSetupId: setup.pageSetupId,
      setup: clone(setup),
      paper: {
        x: 0,
        y: 0,
        w: setup.paperWidth,
        h: setup.paperHeight
      },
      printable: p,
      sourceBounds: src,
      scale,
      used,
      origin,
      plotOffset: clone(setup.plotOffset),
      centerPlot: setup.centerPlot,
      createdAt: now(),
      warnings,
      mapPoint(pt) {
        return {
          x: origin.x + (pt.x - src.minx) * scale,
          y: origin.y + (pt.y - src.miny) * scale
        }
      }
    };
    plotTransient.lastPlan = {
      ...plan,
      mapPoint: undefined
    };
    return plan
  }

  function setPlotWindow(a, b) {
    if (!a || !b) return false;
    const w = {
      minx: Math.min(a.x, b.x),
      miny: Math.min(a.y, b.y),
      maxx: Math.max(a.x, b.x),
      maxy: Math.max(a.y, b.y)
    };
    if (w.maxx - w.minx < 1e-9 || w.maxy - w.miny < 1e-9) return false;
    updateCurrent({
      plotAreaMode: 'WINDOW',
      plotWindow: w
    }, 'Plot Window');
    return true
  }
  /* Phase C-F: one output projection path shared by Preview / Browser Print. */
  const PX_PER_IN = 96,
    MM_PER_IN = 25.4;
  let plotWindowSession = null,
    plotOverlay = null,
    plotDraft = null;

  function alphaFor(o, setup) {
    if (!setup.plotTransparency) return 1;
    const t = clamp(finite(o?.transparency, 0), 0, 90);
    return 1 - t / 100
  }

  function scaleEntityMetrics(c, scale) {
    for (const k of ['size', 'height', 'textHeight', 'mtextWidth', 'boxHeight', 'arrowSize', 'landingGap'])
      if (Number.isFinite(Number(c?.[k]))) c[k] = Number(c[k]) * scale;
    return c
  }

  function projectedClone(o, map, scale) {
    return scaleEntityMetrics(cloneObjectTransformed(o, map, scale), scale)
  }

  function outputFont(o) {
    const st = S.textStyles?.items?.[o.textStyle || 'Standard'];
    return o.fontFamily || st?.fontFamily || o.font || S.state.textFont || 'Arial'
  }

  function paperOutputColor(o, setup = null) {
    setup = setup || plotDraft || defaultSetup(targetInfo());
    const col = String(plotStrokeColor(o) || '#000000').trim();
    if (setup.plotStyleMode === 'COLOR' && (/^#(?:fff|ffffff)$/i.test(col) || /^rgb\(\s*255\s*,\s*255\s*,\s*255\s*\)$/i.test(col))) return '#000000';
    return col
  }

  function annotationColor(o, setup) {
    return paperOutputColor(o, setup)
  }

  function textAnchor(o) {
    const j = U(o.justification || o.align || 'LEFT'),
      a = U(o.attachment || 'TOP_LEFT');
    let align = 'left',
      base = 'alphabetic';
    if (/CENTER|TC|MC|BC|MIDDLE/.test(j) || /_CENTER$/.test(a)) align = 'center';
    else if (/RIGHT|TR|MR|BR/.test(j) || /_RIGHT$/.test(a)) align = 'right';
    if (/^TOP|^T[CLR]$/.test(j) || /^TOP_/.test(a)) base = 'top';
    else if (/^MIDDLE|^M[CLR]$/.test(j) || /^MIDDLE_/.test(a)) base = 'middle';
    else if (/^BOTTOM|^B[CLR]$/.test(j) || /^BOTTOM_/.test(a)) base = 'bottom';
    return {
      align,
      base
    }
  }

  function drawOutputText(rc, o, pxPerMm, setup) {
    const p = o.p || o.textPosition || o.b || o.a;
    if (!p) return;
    const size = Math.max(.2, finite(o.height ?? o.size, 2.5)) * pxPerMm,
      rot = finite(o.rotation, 0),
      anchor = textAnchor(o),
      font = outputFont(o),
      col = annotationColor(o, setup),
      lines = String(o.text ?? '').split(/\r?\n/);
    rc.save();
    rc.translate(p.x * pxPerMm, p.y * pxPerMm);
    rc.rotate(rot);
    rc.fillStyle = col;
    rc.strokeStyle = col;
    rc.textAlign = anchor.align;
    rc.textBaseline = anchor.base;
    rc.font = `${o.italic?'italic ':''}${o.bold?'bold ':''}${size}px ${font}`;
    const step = Math.max(size * 1.05, size * finite(o.lineSpacing, 1.2));
    for (let i = 0; i < lines.length; i++) {
      const y = i * step;
      rc.fillText(lines[i] || ' ', 0, y);
      if (o.underline) {
        const m = rc.measureText(lines[i] || ' '),
          x0 = anchor.align === 'center' ? -m.width / 2 : anchor.align === 'right' ? -m.width : 0;
        rc.lineWidth = Math.max(.5, size * .045);
        rc.beginPath();
        rc.moveTo(x0, y + size * .14);
        rc.lineTo(x0 + m.width, y + size * .14);
        rc.stroke()
      }
    }
    rc.restore()
  }

  function drawOutputLeader(rc, o, pxPerMm, setup) {
    const pts = (o.pts?.length ? o.pts : [o.a, o.b]).filter(Boolean);
    if (pts.length < 2) {
      drawOutputText(rc, o, pxPerMm);
      return
    }
    rc.save();
    rc.strokeStyle = annotationColor(o, setup);
    rc.fillStyle = annotationColor(o, setup);
    rc.lineWidth = Math.max(.5, plotLineweight(o, pxPerMm));
    rc.beginPath();
    rc.moveTo(pts[0].x * pxPerMm, pts[0].y * pxPerMm);
    for (let i = 1; i < pts.length; i++) rc.lineTo(pts[i].x * pxPerMm, pts[i].y * pxPerMm);
    rc.stroke();
    const a = pts[0],
      b = pts[1],
      ang = Math.atan2(a.y - b.y, a.x - b.x),
      ar = Math.max(2, finite(o.arrowSize ?? o.height ?? o.size, 2.5) * pxPerMm * .55);
    rc.beginPath();
    rc.moveTo(a.x * pxPerMm, a.y * pxPerMm);
    rc.lineTo(a.x * pxPerMm + Math.cos(ang + .42) * ar, a.y * pxPerMm + Math.sin(ang + .42) * ar);
    rc.lineTo(a.x * pxPerMm + Math.cos(ang - .42) * ar, a.y * pxPerMm + Math.sin(ang - .42) * ar);
    rc.closePath();
    rc.fill();
    rc.restore();
    const t = {
      ...o,
      p: o.textPosition || pts[pts.length - 1]
    };
    drawOutputText(rc, t, pxPerMm, setup)
  }

  function hatchLoops(o) {
    if (Array.isArray(o.boundaryLoops) && o.boundaryLoops.length) return o.boundaryLoops.map(l => l.pts || l).filter(a => a?.length);
    if (Array.isArray(o.hatchLoops)) return o.hatchLoops.filter(a => a?.length);
    return o.pts?.length ? [o.pts] : []
  }

  function drawOutputHatch(rc, o, pxPerMm, setup) {
    const loops = hatchLoops(o);
    if (!loops.length) return;
    const pts = loops.flat(),
      xs = pts.map(p => p.x),
      ys = pts.map(p => p.y),
      b = {
        minx: Math.min(...xs),
        miny: Math.min(...ys),
        maxx: Math.max(...xs),
        maxy: Math.max(...ys)
      },
      pat = U(o.pattern || o.hatchPattern || 'ANSI31'),
      ptype = U(o.patternType || pat),
      col = annotationColor(o, setup),
      a = alphaFor(o, setup);
    rc.save();
    rc.beginPath();
    for (const loop of loops) {
      rc.moveTo(loop[0].x * pxPerMm, loop[0].y * pxPerMm);
      for (let i = 1; i < loop.length; i++) rc.lineTo(loop[i].x * pxPerMm, loop[i].y * pxPerMm);
      rc.closePath()
    }
    rc.clip('evenodd');
    rc.globalAlpha = a;
    if (ptype === 'SOLID' || pat === 'SOLID') {
      rc.fillStyle = col;
      rc.fillRect(b.minx * pxPerMm, b.miny * pxPerMm, (b.maxx - b.minx) * pxPerMm, (b.maxy - b.miny) * pxPerMm)
    } else if (ptype === 'GRADIENT' || pat === 'GRADIENT') {
      const g = rc.createLinearGradient(b.minx * pxPerMm, b.miny * pxPerMm, b.maxx * pxPerMm, b.maxy * pxPerMm);
      g.addColorStop(0, col);
      g.addColorStop(1, o.gradientColor2 || '#ffffff');
      rc.fillStyle = g;
      rc.fillRect(b.minx * pxPerMm, b.miny * pxPerMm, (b.maxx - b.minx) * pxPerMm, (b.maxy - b.miny) * pxPerMm)
    } else {
      const spacing = Math.max(.2, (pat === 'ANSI31' ? 5 : finite(o.spacing, 10)) * Math.max(.001, finite(o.scale ?? o.hatchScale, 1))),
        ang = finite(o.angle ?? o.hatchAngle, 45) * Math.PI / 180,
        u = {
          x: Math.cos(ang),
          y: Math.sin(ang)
        },
        n = {
          x: -Math.sin(ang),
          y: Math.cos(ang)
        },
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
        proj = corners.map(p => p.x * n.x + p.y * n.y),
        lo = Math.min(...proj) - spacing,
        hi = Math.max(...proj) + spacing,
        origin = o.origin || o.hatchOrigin || {
          x: 0,
          y: 0
        },
        op = origin.x * n.x + origin.y * n.y,
        diag = Math.hypot(b.maxx - b.minx, b.maxy - b.miny) + spacing * 4,
        /* Segment centre must sit at the bbox centre's projection on
           u, not at the origin projection c: paper coords are ~100mm
           from the origin, so c±u*diag segments never reached the
           hatch region and pattern hatches vanished from plots
           unless the fit scale made diag huge (2026-12-31). */
        t0 = ((b.minx + b.maxx) / 2) * u.x + ((b.miny + b.maxy) / 2) * u.y;
      rc.strokeStyle = col;
      rc.lineWidth = Math.max(.5, plotLineweight(o, pxPerMm));
      let lines = 0;
      for (let k = Math.floor((lo - op) / spacing); k <= Math.ceil((hi - op) / spacing) && lines < 5000; k++, lines++) {
        const d = op + k * spacing,
          c = {
            x: n.x * d,
            y: n.y * d
          };
        rc.beginPath();
        rc.moveTo((c.x + u.x * (t0 - diag)) * pxPerMm, (c.y + u.y * (t0 - diag)) * pxPerMm);
        rc.lineTo((c.x + u.x * (t0 + diag)) * pxPerMm, (c.y + u.y * (t0 + diag)) * pxPerMm);
        rc.stroke()
      }
    }
    rc.restore()
  }

  function materialized(o) {
    if (o?.type === 'array' && typeof icadArrayMembers === 'function') return icadArrayMembers(o, {
      limit: 5000
    });
    return [o]
  }

  function renderProjectedEntity(rc, o, map, geomScale, pxPerMm, setup) {
    if (!plotEligible(o)) return;
    for (const item of materialized(o)) {
      if (item !== o) {
        renderProjectedEntity(rc, item, map, geomScale, pxPerMm, setup);
        continue
      }
      if (o.type === 'block' && typeof R.blockWorldObjects === 'function') {
        for (const q of R.blockWorldObjects(o)) renderProjectedEntity(rc, q, map, geomScale, pxPerMm, setup);
        continue
      }
      if (o.type === 'hatch') {
        const c = clone(o);
        const loops = hatchLoops(c);
        c.boundaryLoops = loops.map((pts, i) => ({
          pts: pts.map(map),
          depth: i ? 1 : 0,
          role: i ? 'HOLE' : 'OUTER'
        }));
        c.hatchLoops = c.boundaryLoops.map(l => l.pts);
        c.pts = c.hatchLoops[0] || [];
        if (c.origin) c.origin = map(c.origin);
        if (c.hatchOrigin) c.hatchOrigin = map(c.hatchOrigin);
        c.scale = Math.max(.001, finite(c.scale ?? c.hatchScale, 1) * geomScale);
        c.hatchScale = c.scale;
        drawOutputHatch(rc, c, pxPerMm, setup);
        continue
      }
      if (o.type === 'revcloud') {
        const src = window.__iCAD_HATCH_REVCLOUD_V04__?.sourcePath?.(o);
        const pts = (src?.points || o.sourcePath || o.pts || []).map(map);
        const q = {
          ...clone(o),
          type: 'pline',
          pts,
          closed: src?.closed ?? o.closed
        };
        R.renderPaperObject(rc, q, pxPerMm, {
          x: 0,
          y: 0
        });
        continue
      }
      const c = projectedClone(o, map, geomScale);
      /* Dimension labels must read the model value, not the paper-mm
         distance of the projected clone (fit scale printed 149.02 for
         a 160 dimension; the text layer exposed it, 2026-12-31). */
      if (c.type === 'dimension' && !c.text) {
        if (o.dim === 'linear' && o.a && o.b) {
          const axis = o.axis ||
            (Math.abs(o.b.x - o.a.x) >= Math.abs(o.b.y - o.a.y) ? 'H' : 'V');
          c.text = dimFmt(axis === 'H' ? Math.abs(o.b.x - o.a.x) : Math.abs(o.b.y - o.a.y))
        } else if (o.dim === 'aligned' && o.a && o.b)
          c.text = dimFmt(Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y));
        else if ((o.dim === 'radius' || o.dim === 'diameter') && (o.c || o.a) && (o.p || o.b || o.r)) {
          const ctr = o.c || o.a, pp = o.p || o.b || ctr;
          const r = o.r || Math.hypot(pp.x - ctr.x, pp.y - ctr.y);
          c.text = (o.dim === 'diameter' ? 'Ø' : 'R') + dimFmt(o.dim === 'diameter' ? r * 2 : r)
        }
      }
      if (setup.plotStyleMode === 'COLOR' && paperOutputColor(c, setup) === '#000000' && String(plotStrokeColor(c)).toLowerCase() !== '#000000') c.color = '#000000';
      rc.save();
      rc.globalAlpha = alphaFor(o, setup);
      if (c.type === 'text' || c.type === 'mtext') drawOutputText(rc, c, pxPerMm, setup);
      else if (c.type === 'leader') drawOutputLeader(rc, c, pxPerMm, setup);
      else R.renderPaperObject(rc, c, pxPerMm, {
        x: 0,
        y: 0
      });
      rc.restore()
    }
  }

  function withPlotStyle(setup, fn) {
    const ps = clone(S.plotStyle),
      pb = S.paper.bg;
    try {
      S.plotStyle.mode = setup.plotStyleMode === 'MONOCHROME' ? 'MONO' : setup.plotStyleMode === 'GRAYSCALE' ? 'GRAY' : setup.plotStyleMode;
      S.plotStyle.monochrome = ['MONO', 'MONOCHROME'].includes(setup.plotStyleMode);
      S.plotStyle.grayscale = ['GRAY', 'GREY', 'GRAYSCALE'].includes(setup.plotStyleMode);
      S.plotStyle.hairline = !setup.plotLineweights;
      S.paper.bg = '#ffffff';
      return fn()
    } finally {
      Object.keys(S.plotStyle).forEach(k => delete S.plotStyle[k]);
      Object.assign(S.plotStyle, ps);
      S.paper.bg = pb
    }
  }

  function clipRect(rc, b, px) {
    rc.beginPath();
    rc.rect(b.x * px, b.y * px, b.w * px, b.h * px);
    rc.clip()
  }

  function renderOutputContent(rc, plan, pxPerMm) {
    const setup = plan.setup;
    /* Per-entity isolation: one bad entity must not kill the whole
       plot (2026-12-31: a single ReferenceError in the paper renderer
       failed PLOT entirely). Skipped entities are counted and
       surfaced via prepareOutput/lastOutput, never silently dropped. */
    let skipped = 0;
    const safeRender = (o, map, geomScale) => {
      try {
        renderProjectedEntity(rc, o, map, geomScale, pxPerMm, setup)
      } catch (e) {
        skipped++;
        console.error('[iCAD Plot entity skipped]', o?.type, e?.message || e)
      }
    };
    withPlotStyle(setup, () => {
      rc.save();
      clipRect(rc, plan.printable, pxPerMm);
      if (plan.space === 'MODEL') {
        for (const o of S.objects) safeRender(o, plan.mapPoint, plan.scale)
      } else {
        const lay = S.layouts?.items?.[S.layouts.current];
        if (lay) {
          for (const vp of lay.viewports || []) {
            if (vp?.visible === false || vp?.on === false) continue;
            rc.save();
            const frame = [plan.mapPoint({
                x: vp.x,
                y: vp.y
              }), plan.mapPoint({
                x: vp.x + vp.w,
                y: vp.y + vp.h
              })],
              fr = {
                x: Math.min(frame[0].x, frame[1].x),
                y: Math.min(frame[0].y, frame[1].y),
                w: Math.abs(frame[1].x - frame[0].x),
                h: Math.abs(frame[1].y - frame[0].y)
              };
            if (Array.isArray(vp.clipPts) && vp.clipPts.length >= 3) {
              rc.beginPath();
              const p0 = plan.mapPoint(vp.clipPts[0]);
              rc.moveTo(p0.x * pxPerMm, p0.y * pxPerMm);
              for (let i = 1; i < vp.clipPts.length; i++) {
                const q = plan.mapPoint(vp.clipPts[i]);
                rc.lineTo(q.x * pxPerMm, q.y * pxPerMm)
              }
              rc.closePath();
              rc.clip()
            } else clipRect(rc, fr, pxPerMm);
            const vpMap = p => plan.mapPoint({
              x: vp.x + p.x * vp.view.s + vp.view.x,
              y: vp.y + p.y * vp.view.s + vp.view.y
            });
            for (const o of S.objects) safeRender(o, vpMap, Math.abs(vp.view.s * plan.scale));
            rc.restore()
          }
          for (const o of lay.layoutObjects || []) safeRender(o, plan.mapPoint, plan.scale)
        }
      }
      rc.restore()
    });
    return skipped
  }

  function planSignature(plan) {
    const s = plan.setup;
    return JSON.stringify({
      space: plan.space,
      layoutId: plan.layoutId,
      pageSetupId: s.pageSetupId,
      paper: {
        size: s.paperSize,
        w: s.paperWidth,
        h: s.paperHeight,
        orientation: s.orientation
      },
      area: s.plotAreaMode,
      window: s.plotWindow,
      scale: plan.scale,
      offset: plan.plotOffset,
      center: plan.centerPlot,
      margins: s.margins,
      style: s.plotStyleMode,
      lineweights: s.plotLineweights,
      transparency: s.plotTransparency,
      printable: plan.printable,
      sourceBounds: plan.sourceBounds,
      origin: plan.origin,
      used: plan.used
    })
  }

  function prepareOutput(setup = ensureCurrentSetup(), opts = {}) {
    setup = normalizeSetup(setup, targetInfo());
    const plan = makePlan(setup),
      signature = planSignature(plan);
    if (!plan.outputValid) {
      plotTransient.lastOutput = {
        at: now(),
        pageSetupId: setup.pageSetupId,
        status: 'INVALID_PLAN',
        warnings: clone(plan.warnings),
        space: plan.space,
        planSignature: signature
      };
      return {
        status: 'INVALID_PLAN',
        canvas: null,
        plan,
        setup,
        dpi: null,
        pxPerMm: null,
        width: 0,
        height: 0,
        planSignature: signature,
        mode: 'SHARED_OUTPUT_PIPELINE'
      }
    }
    const dpi = clamp(finite(opts.dpi, 96), 48, 300),
      pxPerMm = dpi / MM_PER_IN,
      w = Math.max(1, Math.round(setup.paperWidth * pxPerMm)),
      h = Math.max(1, Math.round(setup.paperHeight * pxPerMm)),
      limit = 80_000_000;
    if (w * h > limit) throw Error('Output raster exceeds bounded working limit.');
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const rc = canvas.getContext('2d');
    if (!rc) throw Error('Output canvas context unavailable.');
    rc.fillStyle = '#ffffff';
    rc.fillRect(0, 0, w, h);
    const skippedEntities = renderOutputContent(rc, plan, pxPerMm);
    if (skippedEntities) plan.warnings.push(skippedEntities + ' entit' + (skippedEntities === 1 ? 'y' : 'ies') + ' skipped during output render');
    plotTransient.lastOutput = {
      at: now(),
      dpi,
      w,
      h,
      pageSetupId: setup.pageSetupId,
      status: plan.status,
      warnings: clone(plan.warnings),
      space: plan.space,
      skippedEntities,
      planSignature: signature
    };
    return {
      status: 'READY',
      canvas,
      plan,
      setup,
      dpi,
      pxPerMm,
      width: w,
      height: h,
      skippedEntities,
      planSignature: signature,
      mode: 'SHARED_OUTPUT_PIPELINE'
    }
  }

  function outputPixelStats(canvas) {
    const rc = canvas.getContext('2d'),
      d = rc.getImageData(0, 0, canvas.width, canvas.height).data;
    let nonWhite = 0;
    const step = Math.max(4, Math.floor((canvas.width * canvas.height) / 150000) * 4);
    for (let i = 0; i < d.length; i += step)
      if (d[i] < 248 || d[i + 1] < 248 || d[i + 2] < 248) {
        nonWhite++;
        if (nonWhite > 50) break
      } return {
      nonWhiteSample: nonWhite
    }
  }

  function snapshotPlotUiState() {
    return {
      selected: [...S.selected],
      mode: S.mode,
      currentSpace: S.currentSpace,
      viewportEdit: S.viewportEdit,
      activeViewportIndex: S.activeViewportIndex,
      dirty: window.__iCAD_DOCUMENT_MANAGER_V01__?.activeDocument?.dirty,
      history: S.undoStack.length,
      layoutView: clone(S.layoutView),
      modelView: clone(S.modelView)
    }
  }

  function recordOutputInvariant(before, status) {
    const after = snapshotPlotUiState(),
      identical = JSON.stringify(before) === JSON.stringify(after);
    window.__iCAD_PLOT_LAST_OUTPUT_INVARIANT__ = {
      before,
      after,
      identical,
      status
    };
    return identical
  }

  function closeOverlay() {
    if (plotOverlay) {
      plotOverlay.classList.remove('open');
      const pw = plotOverlay.querySelector('.icad-plot-preview-wrap');
      pw?.classList.remove('open')
    }
    plotDraft = null
  }

  function escPlot() {
    if (plotWindowSession) {
      plotWindowSession = null;
      R.setMode('SELECT');
      log('PLOT Window: cancelled');
      R.draw();
      return true
    }
    if (plotOverlay?.classList.contains('open')) {
      closeOverlay();
      log('PLOT: cancelled');
      return true
    }
    return false
  }

  function parseScaleValue(v) {
    v = String(v || 'FIT').trim().toUpperCase();
    if (v === 'FIT') return {
      fitToPaper: true,
      plotScaleMode: 'FIT'
    };
    const m = v.match(/^([0-9.]+)[:/]([0-9.]+)$/);
    return m ? {
      fitToPaper: false,
      plotScaleMode: 'FIXED',
      plotScaleNumerator: +m[1],
      plotScaleDenominator: +m[2]
    } : {}
  }

  function ensurePlotOverlay() {
    if (plotOverlay) return plotOverlay;
    const el = document.createElement('div');
    el.className = 'icad-plot-overlay';
    el.id = 'ICAD_PLOT_OVERLAY';
    el.innerHTML = `<div class="icad-plot-panel" role="dialog" aria-modal="true" aria-label="Plot / Page Setup"><h3>Plot / Page Setup</h3><div class="icad-plot-grid">
<label>Device / output</label><select data-p="device"><option value="VIRTUAL_PDF">Virtual PDF</option><option value="BROWSER_PRINT">Browser Print</option></select><label>Paper</label><select data-p="paperSize">${Object.keys(PAPER_MM).map(x=>`<option>${x}</option>`).join('')}</select>
<label>Orientation</label><select data-p="orientation"><option>PORTRAIT</option><option>LANDSCAPE</option></select><label>Plot area</label><select data-p="plotAreaMode"><option>DISPLAY</option><option>EXTENTS</option><option>WINDOW</option><option>LAYOUT</option></select>
<label>Scale</label><select data-p="scale"><option>FIT</option>${FIXED_SCALES.map(x=>`<option>1:${x}</option>`).join('')}</select><label>Center plot</label><select data-p="centerPlot"><option value="true">ON</option><option value="false">OFF</option></select>
<label>Offset X / Y (mm)</label><input data-p="offsetX" type="number" step="0.1"><input data-p="offsetY" type="number" step="0.1"><span></span>
<label>Margins L/R/T/B (mm)</label><input data-p="margins" placeholder="5,5,5,5"><label>Plot style</label><select data-p="plotStyleMode"><option>COLOR</option><option>MONO</option><option>GRAY</option></select>
<label>Lineweights</label><select data-p="plotLineweights"><option value="true">ON</option><option value="false">OFF</option></select><label>Transparency</label><select data-p="plotTransparency"><option value="false">OFF</option><option value="true">ON</option></select>
<label>Save changes to layout</label><select data-p="saveChangesToLayout"><option value="false">OFF</option><option value="true">ON</option></select><span></span><span></span>
</div><div class="icad-plot-note">Print / Save PDF is vector (selectable text). PLOT PDF downloads a vector PDF directly; PLOT SVG downloads SVG. Physical printer hardware margins, PC3 and full CTB/STB remain deferred.</div><div class="icad-plot-actions"><button data-act="window">Window…</button><button data-act="preview">Preview</button><button data-act="apply">Apply</button><button data-act="print">Print / Save PDF</button><button data-act="cancel">Cancel</button></div><div class="icad-plot-preview-wrap"><canvas class="icad-plot-preview-canvas"></canvas><div class="icad-plot-note" data-preview-note></div></div></div>`;
    document.body.appendChild(el);
    plotOverlay = el;
    el.addEventListener('click', e => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      if (act === 'cancel') {
        closeOverlay();
        return
      }
      if (act === 'window') {
        const d = readOverlayDraft();
        closeOverlay();
        beginPlotWindow(d, {
          persist: false,
          resumeDialog: true
        });
        return
      }
      const draft = readOverlayDraft();
      if (act === 'apply') {
        updateCurrent(draft, 'Page Setup Apply');
        populateOverlay(ensureCurrentSetup());
        log('PAGESETUP: applied');
        return
      }
      if (act === 'preview') {
        showPreview(draft);
        return
      }
      if (act === 'print') {
        executeBrowserPrint(draft);
        return
      }
    });
    return el
  }

  function overlayField(name) {
    return plotOverlay?.querySelector(`[data-p="${name}"]`)
  }

  function populateOverlay(s) {
    ensurePlotOverlay();
    plotDraft = clone(s);
    for (const k of ['device', 'paperSize', 'orientation', 'plotAreaMode', 'plotStyleMode'])
      if (overlayField(k)) overlayField(k).value = s[k];
    overlayField('scale').value = s.fitToPaper ? 'FIT' : `${s.plotScaleNumerator}:${s.plotScaleDenominator}`;
    overlayField('centerPlot').value = String(!!s.centerPlot);
    overlayField('offsetX').value = s.plotOffset.x;
    overlayField('offsetY').value = s.plotOffset.y;
    overlayField('margins').value = [s.margins.left, s.margins.right, s.margins.top, s.margins.bottom].join(',');
    overlayField('plotLineweights').value = String(!!s.plotLineweights);
    overlayField('plotTransparency').value = String(!!s.plotTransparency);
    overlayField('saveChangesToLayout').value = String(!!s.saveChangesToLayout);
    if (targetInfo().kind === 'LAYOUT' && U(s.plotAreaMode) === 'LAYOUT') {
      overlayField('scale').value = '1:1';
      overlayField('scale').disabled = true;
      overlayField('centerPlot').disabled = true
    } else {
      overlayField('scale').disabled = false;
      overlayField('centerPlot').disabled = false
    }
  }

  function readOverlayDraft() {
    const base = clone(plotDraft || ensureCurrentSetup()),
      m = String(overlayField('margins')?.value || '5').split(',').map(Number),
      patch = {
        device: overlayField('device')?.value,
        paperSize: overlayField('paperSize')?.value,
        orientation: overlayField('orientation')?.value,
        plotAreaMode: overlayField('plotAreaMode')?.value,
        centerPlot: overlayField('centerPlot')?.value === 'true',
        plotOffset: {
          x: finite(overlayField('offsetX')?.value, 0),
          y: finite(overlayField('offsetY')?.value, 0)
        },
        margins: {
          left: finite(m[0], 5),
          right: finite(m[1], m[0] ?? 5),
          top: finite(m[2], m[0] ?? 5),
          bottom: finite(m[3], m[0] ?? 5)
        },
        plotStyleMode: overlayField('plotStyleMode')?.value,
        plotLineweights: overlayField('plotLineweights')?.value === 'true',
        plotTransparency: overlayField('plotTransparency')?.value === 'true',
        saveChangesToLayout: overlayField('saveChangesToLayout')?.value === 'true',
        ...parseScaleValue(overlayField('scale')?.value)
      };
    return normalizeSetup({
      ...base,
      ...patch
    }, targetInfo())
  }

  function openPlotDialog() {
    const s = ensureCurrentSetup(),
      el = ensurePlotOverlay();
    populateOverlay(s);
    el.classList.add('open');
    el.querySelector('.icad-plot-preview-wrap')?.classList.remove('open');
    return true
  }

  function showPreview(setup = ensureCurrentSetup()) {
    const before = snapshotPlotUiState();
    let r;
    try {
      r = prepareOutput(setup, {
        dpi: 96
      });
      if (!r.canvas) {
        const after = snapshotPlotUiState();
        window.__iCAD_PLOT_LAST_PREVIEW_INVARIANT__ = {
          before,
          after,
          identical: JSON.stringify(before) === JSON.stringify(after)
        };
        log('PLOT Preview: invalid plan · ' + (r.plan.invalidReason || r.plan.warnings.join('; ')));
        return r
      }
      const el = ensurePlotOverlay(),
        canvas = el.querySelector('.icad-plot-preview-canvas');
      canvas.width = r.width;
      canvas.height = r.height;
      canvas.getContext('2d').drawImage(r.canvas, 0, 0);
      el.classList.add('open');
      el.querySelector('.icad-plot-preview-wrap').classList.add('open');
      el.querySelector('[data-preview-note]').textContent = r.setup.paperSize + ' ' + r.setup.orientation + ' · ' + r.setup.plotAreaMode + ' · ' + (r.setup.fitToPaper ? 'Fit' : r.setup.plotScaleNumerator + ':' + r.setup.plotScaleDenominator) + ' · ' + r.plan.status + (r.plan.warnings.length ? ' · ' + r.plan.warnings.join('; ') : '');
      const after = snapshotPlotUiState();
      window.__iCAD_PLOT_LAST_PREVIEW_INVARIANT__ = {
        before,
        after,
        identical: JSON.stringify(before) === JSON.stringify(after)
      };
      return r
    } catch (e) {
      const after = snapshotPlotUiState();
      window.__iCAD_PLOT_LAST_PREVIEW_INVARIANT__ = {
        before,
        after,
        identical: JSON.stringify(before) === JSON.stringify(after),
        error: e?.message || String(e)
      };
      console.error('[iCAD Plot preview]', e);
      return {
        status: 'PREVIEW_ERROR',
        error: e?.message || String(e)
      }
    }
  }

  /* ==== Vector output (2026-12-31) ====
     The raster pipeline above stays for Preview/QA. For print/PDF the
     same plan + renderProjectedEntity walk is replayed into a
     recording Canvas2D context (units: PDF points, 72/25.4 per mm),
     so vector geometry is the canvas geometry by construction, then
     serialized two ways:
       - SVG in the print iframe: browser Save-as-PDF keeps vector
         paths + a selectable text layer, and CJK text uses the
         browser's fonts (embedded/subset by the browser).
       - A self-written minimal PDF writer (no pdf-lib/jsPDF in the
         local vendor tree; downloading was not authorized): content
         stream paths + Helvetica (Latin-1) and Identity-H CID fonts
         with ToUnicode for everything else, so text is selectable/
         extractable including Chinese. Non-Latin glyphs covered by
         the vendored Noto Sans CJK TC packs (Big5 common-use tier
         etc., lazy-loaded) are embedded as a per-document
         CIDFontType0 subset (FontFile3); uncovered characters use a
         non-embedded CID font named NotoSansCJKtc-Regular/-Bold so
         viewers with Noto CJK render real glyphs, and extraction
         still works everywhere. See the CJK pack section below.
         Image entities stay raster (embedded JPEG in PDF, original
         href in SVG) by nature. */
  const PT_PER_MM = 72 / 25.4;
  const fmtN = v => {
    const n = Math.round((Number(v) || 0) * 1000) / 1000;
    return Object.is(n, -0) ? '0' : String(n)
  };
  const NAMED_COLORS = {
    black: [0, 0, 0], white: [1, 1, 1], red: [1, 0, 0], green: [0, .5, 0],
    blue: [0, 0, 1], yellow: [1, 1, 0], cyan: [0, 1, 1], magenta: [1, 0, 1],
    gray: [.5, .5, .5], grey: [.5, .5, .5], orange: [1, .65, 0],
    purple: [.5, 0, .5], brown: [.65, .16, .16], pink: [1, .75, .8],
    lime: [0, 1, 0], navy: [0, 0, .5], teal: [0, .5, .5],
    silver: [.75, .75, .75], maroon: [.5, 0, 0], olive: [.5, .5, 0],
    aqua: [0, 1, 1], fuchsia: [1, 0, 1], transparent: [0, 0, 0, 0]
  };

  function parseCssColor(v) {
    if (v && typeof v === 'object' && v.__vecGradient) return v;
    const s = String(v ?? '#000').trim().toLowerCase();
    let m = s.match(/^#([0-9a-f]{3,8})$/);
    if (m) {
      let h = m[1];
      if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join('');
      const n = parseInt(h.slice(0, 6), 16);
      return {
        r: (n >> 16 & 255) / 255, g: (n >> 8 & 255) / 255, b: (n & 255) / 255,
        a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1
      }
    }
    m = s.match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      const p = m[1].split(/[,\s/]+/).filter(Boolean).map(x =>
        x.endsWith('%') ? parseFloat(x) * 2.55 : parseFloat(x));
      return {
        r: clamp((p[0] || 0) / 255, 0, 1), g: clamp((p[1] || 0) / 255, 0, 1),
        b: clamp((p[2] || 0) / 255, 0, 1),
        a: p.length > 3 ? clamp(p[3] > 1 ? p[3] / 100 : p[3], 0, 1) : 1
      }
    }
    m = s.match(/^hsla?\(([^)]+)\)$/);
    if (m) {
      const p = m[1].split(/[,\s/]+/).filter(Boolean),
        h = ((parseFloat(p[0]) || 0) % 360 + 360) % 360 / 360,
        sat = clamp(parseFloat(p[1]) / 100 || 0, 0, 1),
        li = clamp(parseFloat(p[2]) / 100 || 0, 0, 1),
        f = t => {
          t = ((t % 1) + 1) % 1;
          const q = li < .5 ? li * (1 + sat) : li + sat - li * sat, pp = 2 * li - q;
          return t < 1 / 6 ? pp + (q - pp) * 6 * t : t < .5 ? q :
            t < 2 / 3 ? pp + (q - pp) * (2 / 3 - t) * 6 : pp
        };
      return {
        r: f(h + 1 / 3), g: f(h), b: f(h - 1 / 3),
        a: p.length > 3 ? clamp(parseFloat(p[3]), 0, 1) : 1
      }
    }
    const named = NAMED_COLORS[s];
    if (named) return { r: named[0], g: named[1], b: named[2], a: named[3] ?? 1 };
    return { r: 0, g: 0, b: 0, a: 1, unparsed: s }
  }
  const cssColor = c => `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${fmtN(c.a ?? 1)})`;
  const escXml = s => String(s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

  function parseFont(font) {
    const s = String(font || '10px Arial');
    const size = parseFloat(s.match(/([\d.]+)px/)?.[1]) || 10;
    const family = (s.split(/px\s+/)[1] || 'Arial').split(',')[0]
      .replace(/["']/g, '').trim() || 'Arial';
    return {
      size, family,
      bold: /\b(bold|[6-9]00)\b/.test(s),
      italic: /\b(italic|oblique)\b/.test(s)
    }
  }
  const isLatin1 = cp => (cp >= 32 && cp <= 126) || (cp >= 160 && cp <= 255);

  /* Recording Canvas2D subset. Path coordinates are transformed by
     the CTM at construction (every plot call site sets its transform
     before building paths / text, matching canvas behaviour there).
     Transforms in the plot path are translate/rotate; a uniform
     scale factor is folded into lineWidth/font size. */
  function createVectorRecorder(widthPt, heightPt) {
    const ops = [];
    const stats = {
      pathOps: 0, textOps: 0, imageOps: 0, clipOps: 0,
      gradientPaints: 0, unparsedColors: 0, unsupported: []
    };
    const note = k => { if (!stats.unsupported.includes(k)) stats.unsupported.push(k) };
    let measureCtx = null;
    try { measureCtx = document.createElement('canvas').getContext('2d') } catch (_) { /* estimate below */ }
    const freshState = () => ({
      m: [1, 0, 0, 1, 0, 0], strokeStyle: '#000', fillStyle: '#000',
      lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10,
      globalAlpha: 1, dash: [], dashOffset: 0, font: '10px Arial',
      textAlign: 'left', textBaseline: 'alphabetic', clips: [], filter: 'none'
    });
    let st = freshState();
    const stack = [];
    let path = [], cur = null, subStart = null;
    const tp = (x, y) => ({
      x: st.m[0] * x + st.m[2] * y + st.m[4],
      y: st.m[1] * x + st.m[3] * y + st.m[5]
    });
    const scaleFactor = () => Math.sqrt(Math.abs(st.m[0] * st.m[3] - st.m[1] * st.m[2])) || 1;
    const paintStyle = v => {
      const c = parseCssColor(v);
      if (c.unparsed) stats.unparsedColors++;
      if (c.__vecGradient) stats.gradientPaints++;
      return c
    };
    const snapshot = () => ({
      clips: st.clips.slice(), alpha: clamp(st.globalAlpha, 0, 1)
    });
    function pushSeg(seg) {
      if (!path.length) path.push([]);
      path[path.length - 1].push(seg)
    }
    function moveTo(x, y) {
      const p = tp(x, y);
      path.push([['M', p.x, p.y]]);
      cur = p; subStart = p
    }
    function lineTo(x, y) {
      const p = tp(x, y);
      if (!cur) { moveTo(x, y); return }
      pushSeg(['L', p.x, p.y]);
      cur = p
    }
    function arcPath(cx, cy, rx, ry, rot, a0, a1, ccw) {
      let sweep = a1 - a0;
      if (!ccw) { while (sweep < 0) sweep += Math.PI * 2; if (sweep > Math.PI * 2) sweep = Math.PI * 2 }
      else { while (sweep > 0) sweep -= Math.PI * 2; if (sweep < -Math.PI * 2) sweep = -Math.PI * 2 }
      if (Math.abs(sweep) < 1e-12) return;
      const P = t => tp(cx + rx * Math.cos(t) * Math.cos(rot) - ry * Math.sin(t) * Math.sin(rot),
        cy + rx * Math.cos(t) * Math.sin(rot) + ry * Math.sin(t) * Math.cos(rot));
      const D = t => {
        const dx = -rx * Math.sin(t) * Math.cos(rot) - ry * Math.cos(t) * Math.sin(rot);
        const dy = -rx * Math.sin(t) * Math.sin(rot) + ry * Math.cos(t) * Math.cos(rot);
        const o = tp(0, 0), q = tp(dx, dy);
        return { x: q.x - o.x, y: q.y - o.y }
      };
      const start = P(a0);
      if (!cur) { path.push([['M', start.x, start.y]]); cur = start; subStart = start }
      else if (Math.hypot(cur.x - start.x, cur.y - start.y) > 1e-9) {
        pushSeg(['L', start.x, start.y]); cur = start
      }
      const steps = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2)));
      const dt = sweep / steps, k = 4 / 3 * Math.tan(dt / 4);
      for (let i = 0; i < steps; i++) {
        const t0 = a0 + dt * i, t1 = t0 + dt;
        const p0 = P(t0), p3 = P(t1), d0 = D(t0), d1 = D(t1);
        pushSeg(['C', p0.x + k * d0.x, p0.y + k * d0.y,
          p3.x - k * d1.x, p3.y - k * d1.y, p3.x, p3.y]);
        cur = p3
      }
    }
    function emitPath(paint, rule) {
      if (!path.length) return;
      /** @type {any} */
      const op = {
        kind: 'path', path: path.map(s => s.slice()), paint,
        rule: rule === 'evenodd' ? 'evenodd' : 'nonzero', ...snapshot()
      };
      if (paint === 'stroke' || paint === 'both') {
        op.stroke = paintStyle(st.strokeStyle);
        op.lineWidth = Math.max(.01, st.lineWidth * scaleFactor());
        op.dash = st.dash.map(d => d * scaleFactor());
        op.dashOffset = st.dashOffset * scaleFactor();
        op.lineCap = st.lineCap; op.lineJoin = st.lineJoin
      }
      if (paint === 'fill' || paint === 'both') op.fill = paintStyle(st.fillStyle);
      ops.push(op);
      stats.pathOps++
    }
    const rc = {
      canvas: { width: widthPt, height: heightPt },
      ops, stats,
      get strokeStyle() { return st.strokeStyle }, set strokeStyle(v) { st.strokeStyle = v },
      get fillStyle() { return st.fillStyle }, set fillStyle(v) { st.fillStyle = v },
      get lineWidth() { return st.lineWidth }, set lineWidth(v) { st.lineWidth = finite(v, 1) },
      get lineCap() { return st.lineCap }, set lineCap(v) { st.lineCap = v },
      get lineJoin() { return st.lineJoin }, set lineJoin(v) { st.lineJoin = v },
      get miterLimit() { return st.miterLimit }, set miterLimit(v) { st.miterLimit = v },
      get globalAlpha() { return st.globalAlpha }, set globalAlpha(v) { st.globalAlpha = finite(v, 1) },
      get font() { return st.font }, set font(v) { st.font = v },
      get textAlign() { return st.textAlign }, set textAlign(v) { st.textAlign = v },
      get textBaseline() { return st.textBaseline }, set textBaseline(v) { st.textBaseline = v },
      get filter() { return st.filter },
      set filter(v) { st.filter = v; if (v && v !== 'none') note('canvas-filter') },
      get lineDashOffset() { return st.dashOffset }, set lineDashOffset(v) { st.dashOffset = finite(v, 0) },
      save() { stack.push({ ...st, m: st.m.slice(), dash: st.dash.slice(), clips: st.clips.slice() }) },
      restore() { if (stack.length) st = stack.pop() },
      translate(x, y) { st.m = mul(st.m, [1, 0, 0, 1, x, y]) },
      rotate(a) { const c = Math.cos(a), s = Math.sin(a); st.m = mul(st.m, [c, s, -s, c, 0, 0]) },
      scale(x, y) { st.m = mul(st.m, [x, 0, 0, y, 0, 0]) },
      transform(a, b, c, d, e, f) { st.m = mul(st.m, [a, b, c, d, e, f]) },
      setTransform(a, b, c, d, e, f) {
        st.m = (a && typeof a === 'object') ? [a.a, a.b, a.c, a.d, a.e, a.f]
          : [a ?? 1, b ?? 0, c ?? 0, d ?? 1, e ?? 0, f ?? 0]
      },
      getTransform() {
        const [a, b, c, d, e, f] = st.m;
        return { a, b, c, d, e, f }
      },
      setLineDash(d) { st.dash = Array.isArray(d) ? d.slice() : [] },
      getLineDash() { return st.dash.slice() },
      beginPath() { path = []; cur = null; subStart = null },
      moveTo, lineTo,
      closePath() {
        if (subStart) { pushSeg(['Z']); cur = { ...subStart } }
      },
      rect(x, y, w, h) {
        moveTo(x, y); lineTo(x + w, y); lineTo(x + w, y + h); lineTo(x, y + h);
        pushSeg(['Z']); cur = tp(x, y)
      },
      arc(x, y, r, a0, a1, ccw) { arcPath(x, y, Math.abs(r), Math.abs(r), 0, a0, a1, !!ccw) },
      ellipse(x, y, rx, ry, rot, a0, a1, ccw) {
        arcPath(x, y, Math.abs(rx), Math.abs(ry), rot || 0, a0, a1, !!ccw)
      },
      quadraticCurveTo(cx, cy, x, y) {
        if (!cur) moveTo(cx, cy);
        const c = tp(cx, cy), p = tp(x, y), s = cur;
        pushSeg(['C', s.x + 2 / 3 * (c.x - s.x), s.y + 2 / 3 * (c.y - s.y),
          p.x + 2 / 3 * (c.x - p.x), p.y + 2 / 3 * (c.y - p.y), p.x, p.y]);
        cur = p
      },
      bezierCurveTo(c1x, c1y, c2x, c2y, x, y) {
        if (!cur) moveTo(c1x, c1y);
        const a = tp(c1x, c1y), b = tp(c2x, c2y), p = tp(x, y);
        pushSeg(['C', a.x, a.y, b.x, b.y, p.x, p.y]);
        cur = p
      },
      clip(rule) {
        st.clips = [...st.clips, {
          path: path.map(s => s.slice()),
          rule: rule === 'evenodd' ? 'evenodd' : 'nonzero'
        }];
        stats.clipOps++
      },
      stroke() { emitPath('stroke') },
      fill(rule) { emitPath('fill', rule) },
      fillRect(x, y, w, h) {
        const keep = path, keepCur = cur, keepStart = subStart;
        path = []; cur = null; subStart = null;
        rc.rect(x, y, w, h);
        emitPath('fill');
        path = keep; cur = keepCur; subStart = keepStart
      },
      strokeRect(x, y, w, h) {
        const keep = path, keepCur = cur, keepStart = subStart;
        path = []; cur = null; subStart = null;
        rc.rect(x, y, w, h);
        emitPath('stroke');
        path = keep; cur = keepCur; subStart = keepStart
      },
      clearRect(x, y, w, h) {
        const keepFill = st.fillStyle;
        st.fillStyle = '#ffffff';
        rc.fillRect(x, y, w, h);
        st.fillStyle = keepFill
      },
      createLinearGradient(x0, y0, x1, y1) {
        const a = tp(x0, y0), b = tp(x1, y1);
        return {
          __vecGradient: 'linear', x0: a.x, y0: a.y, x1: b.x, y1: b.y, stops: [],
          addColorStop(off, col) { this.stops.push({ off: clamp(finite(off, 0), 0, 1), color: parseCssColor(col) }) }
        }
      },
      createRadialGradient(x0, y0, r0, x1, y1, r1) {
        const a = tp(x0, y0), b = tp(x1, y1), sf = scaleFactor();
        return {
          __vecGradient: 'radial', x0: a.x, y0: a.y, r0: Math.abs(r0) * sf,
          x1: b.x, y1: b.y, r1: Math.abs(r1) * sf, stops: [],
          addColorStop(off, col) { this.stops.push({ off: clamp(finite(off, 0), 0, 1), color: parseCssColor(col) }) }
        }
      },
      createPattern() { note('createPattern'); return null },
      measureText(text) {
        const f = parseFont(st.font);
        if (measureCtx) {
          measureCtx.font = st.font;
          return { width: measureCtx.measureText(String(text)).width }
        }
        return { width: String(text).length * f.size * .58 }
      },
      fillText(text, x, y) { emitText(text, x, y, 'fill') },
      strokeText(text, x, y) { emitText(text, x, y, 'stroke') },
      drawImage(img, ...args) {
        let dx, dy, dw, dh;
        if (args.length === 2) { [dx, dy] = args; dw = img?.naturalWidth || img?.width || 0; dh = img?.naturalHeight || img?.height || 0 }
        else if (args.length === 4) { [dx, dy, dw, dh] = args }
        else if (args.length === 8) {
          note('drawImage-crop');
          [, , , , dx, dy, dw, dh] = args
        } else return;
        if (!(dw > 0 && dh > 0)) return;
        const origin = tp(dx, dy), px = tp(dx + dw, dy), py = tp(dx, dy + dh);
        ops.push({
          kind: 'image', img, src: img?.currentSrc || img?.src || '',
          naturalWidth: img?.naturalWidth || img?.width || Math.round(dw),
          naturalHeight: img?.naturalHeight || img?.height || Math.round(dh),
          origin, vx: { x: px.x - origin.x, y: px.y - origin.y },
          vy: { x: py.x - origin.x, y: py.y - origin.y }, ...snapshot()
        });
        stats.imageOps++
      }
    };
    function mul(m, n) {
      return [
        m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
        m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
        m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]
      ]
    }
    function emitText(text, x, y, paint) {
      const s = String(text ?? '');
      if (!s) return;
      const f = parseFont(st.font), sf = scaleFactor();
      const anchor = tp(x, y);
      const angle = Math.atan2(st.m[1], st.m[0]);
      /** @type {{text:string,latin:boolean,width?:number}[]} */
      const runs = [];
      for (const ch of s) {
        const latin = isLatin1(ch.codePointAt(0));
        const last = runs[runs.length - 1];
        if (last && last.latin === latin) last.text += ch;
        else runs.push({ text: ch, latin })
      }
      let width = 0;
      for (const run of runs) {
        run.width = rc.measureText(run.text).width * sf;
        width += run.width
      }
      ops.push({
        kind: 'text', text: s, runs, width, x: anchor.x, y: anchor.y, angle,
        fontSize: f.size * sf, family: f.family, bold: f.bold, italic: f.italic,
        align: st.textAlign || 'left', baseline: st.textBaseline || 'alphabetic',
        paint, color: paintStyle(paint === 'stroke' ? st.strokeStyle : st.fillStyle),
        lineWidth: Math.max(.01, st.lineWidth * sf), ...snapshot()
      });
      stats.textOps++
    }
    return rc
  }

  const pathToSvgD = path => path.map(sub => sub.map(seg =>
    seg[0] === 'M' ? `M${fmtN(seg[1])} ${fmtN(seg[2])}` :
    seg[0] === 'L' ? `L${fmtN(seg[1])} ${fmtN(seg[2])}` :
    seg[0] === 'C' ? `C${seg.slice(1).map(fmtN).join(' ')}` : 'Z').join('')).join('');
  const BASELINE_SVG = {
    alphabetic: 'alphabetic', top: 'text-before-edge', hanging: 'hanging',
    middle: 'middle', bottom: 'text-after-edge', ideographic: 'ideographic'
  };
  /* Baseline shift (em, + = down in canvas coords) to reach the
     alphabetic baseline PDF text uses. Approximations of canvas. */
  const BASELINE_SHIFT = {
    alphabetic: 0, top: .8, hanging: .8, middle: .35, bottom: -.2, ideographic: -.2
  };

  function opsToSvg(ops, paperWidthMm, paperHeightMm, title) {
    const wPt = paperWidthMm * PT_PER_MM, hPt = paperHeightMm * PT_PER_MM;
    const defs = [], clipIds = new Map(), gradIds = new Map();
    const clipId = clip => {
      const key = JSON.stringify(clip);
      if (!clipIds.has(key)) {
        const id = 'vc' + (clipIds.size + 1);
        clipIds.set(key, id);
        defs.push(`<clipPath id="${id}"><path d="${pathToSvgD(clip.path)}"` +
          (clip.rule === 'evenodd' ? ' clip-rule="evenodd"' : '') + '/></clipPath>')
      }
      return clipIds.get(key)
    };
    const gradId = g => {
      const key = JSON.stringify(g);
      if (!gradIds.has(key)) {
        const id = 'vg' + (gradIds.size + 1);
        gradIds.set(key, id);
        const stops = (g.stops.length ? g.stops : [{ off: 0, color: { r: 0, g: 0, b: 0, a: 1 } }])
          .map(s => `<stop offset="${fmtN(s.off)}" stop-color="${cssColor({ ...s.color, a: 1 })}" stop-opacity="${fmtN(s.color.a ?? 1)}"/>`).join('');
        defs.push(g.__vecGradient === 'radial'
          ? `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${fmtN(g.x1)}" cy="${fmtN(g.y1)}" r="${fmtN(g.r1)}" fx="${fmtN(g.x0)}" fy="${fmtN(g.y0)}">${stops}</radialGradient>`
          : `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${fmtN(g.x0)}" y1="${fmtN(g.y0)}" x2="${fmtN(g.x1)}" y2="${fmtN(g.y1)}">${stops}</linearGradient>`)
      }
      return gradIds.get(key)
    };
    const paintAttr = (name, c, alpha) => c?.__vecGradient
      ? `${name}="url(#${gradId(c)})" ${name}-opacity="${fmtN(alpha)}"`
      : `${name}="${cssColor({ ...c, a: 1 })}" ${name}-opacity="${fmtN(alpha * (c.a ?? 1))}"`;
    const opSvg = op => {
      let el = '';
      if (op.kind === 'path') {
        const attrs = [`d="${pathToSvgD(op.path)}"`];
        if (op.fill) {
          attrs.push(paintAttr('fill', op.fill, op.alpha));
          if (op.rule === 'evenodd') attrs.push('fill-rule="evenodd"')
        } else attrs.push('fill="none"');
        if (op.stroke) {
          attrs.push(paintAttr('stroke', op.stroke, op.alpha));
          attrs.push(`stroke-width="${fmtN(op.lineWidth)}"`);
          if (op.dash?.length) attrs.push(`stroke-dasharray="${op.dash.map(fmtN).join(' ')}" stroke-dashoffset="${fmtN(op.dashOffset || 0)}"`);
          if (op.lineCap && op.lineCap !== 'butt') attrs.push(`stroke-linecap="${op.lineCap}"`);
          if (op.lineJoin && op.lineJoin !== 'miter') attrs.push(`stroke-linejoin="${op.lineJoin}"`)
        }
        el = `<path ${attrs.join(' ')}/>`
      } else if (op.kind === 'text') {
        const anchor = op.align === 'center' ? 'middle' :
          (op.align === 'right' || op.align === 'end') ? 'end' : 'start';
        const deg = op.angle * 180 / Math.PI;
        const attrs = [
          `x="${fmtN(op.x)}" y="${fmtN(op.y)}"`,
          `font-family="${escXml(op.family)}, Arial, sans-serif"`,
          `font-size="${fmtN(op.fontSize)}"`,
          op.bold ? 'font-weight="bold"' : '',
          op.italic ? 'font-style="italic"' : '',
          `text-anchor="${anchor}"`,
          `dominant-baseline="${BASELINE_SVG[op.baseline] || 'alphabetic'}"`,
          Math.abs(deg) > 1e-6 ? `transform="rotate(${fmtN(deg)} ${fmtN(op.x)} ${fmtN(op.y)})"` : ''
        ];
        if (op.paint === 'stroke') {
          attrs.push('fill="none"', paintAttr('stroke', op.color, op.alpha),
            `stroke-width="${fmtN(op.lineWidth)}"`)
        } else attrs.push(paintAttr('fill', op.color, op.alpha));
        el = `<text ${attrs.filter(Boolean).join(' ')}>${escXml(op.text)}</text>`
      } else if (op.kind === 'image') {
        if (!op.src) return '';
        el = `<image href="${escXml(op.src)}" width="1" height="1" preserveAspectRatio="none"` +
          ` opacity="${fmtN(op.alpha)}" transform="matrix(${fmtN(op.vx.x)} ${fmtN(op.vx.y)} ${fmtN(op.vy.x)} ${fmtN(op.vy.y)} ${fmtN(op.origin.x)} ${fmtN(op.origin.y)})"/>`
      }
      for (let i = op.clips.length - 1; i >= 0; i--)
        el = `<g clip-path="url(#${clipId(op.clips[i])})">${el}</g>`;
      return el
    };
    const body = ops.map(opSvg).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${fmtN(paperWidthMm)}mm" height="${fmtN(paperHeightMm)}mm" viewBox="0 0 ${fmtN(wPt)} ${fmtN(hPt)}" role="img" aria-label="${escXml(title || 'ICAD Plot')}">` +
      (title ? `<title>${escXml(title)}</title>` : '') +
      (defs.length ? `<defs>${defs.join('')}</defs>` : '') +
      `<rect x="0" y="0" width="${fmtN(wPt)}" height="${fmtN(hPt)}" fill="#ffffff"/>${body}</svg>`
  }

  function imageToJpeg(img) {
    try {
      if (!img || !(img.naturalWidth > 0)) return null;
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext('2d');
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0);
      const url = c.toDataURL('image/jpeg', .92);
      const b64 = url.split(',')[1];
      if (!b64) return null;
      const bin = atob(b64), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { bytes, width: c.width, height: c.height }
    } catch (_) { return null }
  }

  /* ==== Embedded CJK subset font for direct PDF (2026-12-31) ====
     Vendored glyph packs (vendor/noto-cjk-tc/, SIL OFL 1.1, see its
     README-VENDOR.md): Noto Sans CJK TC Regular/Bold subset to Big5
     symbols + common-use tier + punctuation/kana/fullwidth/Greek/
     Cyrillic (6134 glyphs/weight), desubroutinized + hint-stripped
     offline by tools/build-cjk-font-pack.py. Packs are gzip+base64
     text (~1.5MB each, libredwg precedent) and lazy-loaded only when
     a PLOT PDF actually contains non-Latin text. At PDF time the
     used glyphs' charstrings are copied verbatim into a minimal
     CID-keyed CFF (FontFile3/CIDFontType0C, CID = GID by
     construction), so each PDF embeds only its own subset.
     Characters outside the pack charset (Big5 secondary tier,
     Hangul, astral planes, ...) keep the previous behaviour: a
     non-embedded Identity-H CID font named NotoSansCJKtc-* with
     ToUnicode, so extraction still works and viewers with a CJK
     font render real glyphs. */
  const CJK_PACK_FILES = {
    regular: 'noto-sans-cjk-tc-regular.pack.gz.b64.txt',
    bold: 'noto-sans-cjk-tc-bold.pack.gz.b64.txt'
  };
  const cjkPacks = { regular: null, bold: null };
  const cjkPackPromises = { regular: null, bold: null };

  function parseCjkPack(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magic = String.fromCharCode(...bytes.slice(0, 7));
    if (magic !== 'CADFNT1') throw new Error('bad CJK pack magic');
    const count = dv.getUint32(8, true), fdCount = dv.getUint32(12, true);
    let at = 16;
    const fds = [];
    for (let i = 0; i < fdCount; i++, at += 4)
      fds.push({ defaultWidthX: dv.getInt16(at, true), nominalWidthX: dv.getInt16(at + 2, true) });
    const entries = new Map();
    let blobAt = at + count * 12;
    for (let i = 0; i < count; i++, at += 12) {
      const cp = dv.getUint32(at, true), width = dv.getUint16(at + 4, true);
      const fd = bytes[at + 6], len = dv.getUint32(at + 8, true);
      entries.set(cp, { width, fd, offset: blobAt, len });
      blobAt += len
    }
    if (blobAt > bytes.length) throw new Error('truncated CJK pack');
    return { entries, fds, bytes, glyphCount: count - 1 }
  }

  function loadCjkPack(weight) {
    if (cjkPacks[weight]) return Promise.resolve(cjkPacks[weight]);
    if (!cjkPackPromises[weight]) {
      cjkPackPromises[weight] = (async () => {
        const url = new URL('../vendor/noto-cjk-tc/' + CJK_PACK_FILES[weight],
          import.meta.url);
        const b64 = (await (await fetch(url)).text()).replace(/\s+/g, '');
        const bin = atob(b64), gz = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) gz[i] = bin.charCodeAt(i);
        const stream = new Blob([gz]).stream()
          .pipeThrough(new DecompressionStream('gzip'));
        const raw = new Uint8Array(await new Response(stream).arrayBuffer());
        cjkPacks[weight] = parseCjkPack(raw);
        return cjkPacks[weight]
      })().catch(e => {
        cjkPackPromises[weight] = null;
        console.error('[iCAD Plot PDF] CJK font pack load failed', weight, e);
        return null
      })
    }
    return cjkPackPromises[weight]
  }

  /* Load the pack(s) the ops actually need (regular and/or bold).
     Resolves to per-weight availability; failure is not fatal, the
     PDF writer falls back to the non-embedded CID font. */
  async function ensureCjkFontPacks(ops) {
    const need = { regular: false, bold: false };
    for (const op of ops || []) if (op.kind === 'text')
      for (const run of op.runs) if (!run.latin)
        need[op.bold ? 'bold' : 'regular'] = true;
    await Promise.all(Object.keys(need).filter(w => need[w]).map(loadCjkPack));
    return { regular: !!cjkPacks.regular, bold: !!cjkPacks.bold }
  }
  const cjkFontPackStatus = () => ({
    regular: cjkPacks.regular ? cjkPacks.regular.glyphCount : 0,
    bold: cjkPacks.bold ? cjkPacks.bold.glyphCount : 0
  });

  /* Minimal CID-keyed CFF builder. glyphs: [{cp, entry}] in CID
     order (CID = index + 1, GID = CID, GID 0 = .notdef from pack).
     Charstrings are desubroutinized, so no subr INDEXes are needed;
     Private dicts carry only default/nominal widths. All offset
     operands are encoded as fixed-size int32 so layout is one pass. */
  function buildCidCff(pack, glyphs, baseName, weightName) {
    const encStr = s => {
      const b = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 127;
      return b
    };
    const dictInt = n => {
      if (n >= -107 && n <= 107) return [n + 139];
      if (n >= 108 && n <= 1131) return [247 + ((n - 108) >> 8), (n - 108) & 255];
      if (n >= -1131 && n <= -108) return [251 + ((-n - 108) >> 8), (-n - 108) & 255];
      if (n >= -32768 && n <= 32767) return [28, (n >> 8) & 255, n & 255];
      return [29, (n >> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255]
    };
    const dictInt32 = n =>
      [29, (n >> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
    const dictOp = (operands, op) =>
      [...operands.flatMap(dictInt), ...(op > 255 ? [12, op - 256] : [op])];
    const index = items => {
      if (!items.length) return new Uint8Array([0, 0]);
      const total = items.reduce((n, b) => n + b.length, 0) + 1;
      const offSize = total <= 255 ? 1 : total <= 65535 ? 2 :
        total <= 16777215 ? 3 : 4;
      const out = new Uint8Array(2 + 1 + (items.length + 1) * offSize +
        items.reduce((n, b) => n + b.length, 0));
      const dv = new DataView(out.buffer);
      dv.setUint16(0, items.length);
      out[2] = offSize;
      let off = 1, at = 3;
      for (const item of [...items, null]) {
        for (let i = offSize - 1; i >= 0; i--)
          out[at++] = (off >> (8 * i)) & 255;
        if (item) off += item.length
      }
      for (const item of items) { out.set(item, at); at += item.length }
      return out
    };
    const strings = ['Adobe', 'Identity', baseName, 'Noto Sans CJK TC',
      weightName, 'Copyright 2014-2021 Adobe. SIL Open Font License 1.1'];
    const sid = i => 391 + i;
    const notdef = pack.entries.get(0);
    const charStrings = [notdef, ...glyphs.map(g => g.entry)]
      .map(e => pack.bytes.slice(e.offset, e.offset + e.len));
    const glyphCount = charStrings.length;
    const charset = new Uint8Array(1 + (glyphCount - 1) * 2);
    charset[0] = 0;
    for (let gid = 1; gid < glyphCount; gid++) {
      charset[1 + (gid - 1) * 2] = gid >> 8;
      charset[2 + (gid - 1) * 2] = gid & 255
    }
    const fdSelect = new Uint8Array(1 + glyphCount);
    fdSelect[0] = 0;
    fdSelect[1] = notdef.fd;
    glyphs.forEach((g, i) => { fdSelect[2 + i] = g.entry.fd });
    const privateDicts = pack.fds.map(fd => new Uint8Array([
      ...(fd.defaultWidthX ? dictOp([fd.defaultWidthX], 20) : []),
      ...(fd.nominalWidthX ? dictOp([fd.nominalWidthX], 21) : [])
    ]));
    const nameIndex = index([encStr(baseName)]);
    const stringIndex = index(strings.map(encStr));
    const charStringsIndex = index(charStrings);
    /* FDArray dicts reference Private dicts by [size offset]; fixed
       int32 operands make the FDArray size known before offsets. */
    const fdDict = (size, offset) => new Uint8Array([
      ...dictOp([sid(2)], 256 + 38),
      ...dictInt32(size), ...dictInt32(offset), 18
    ]);
    const fdArraySize = index(privateDicts.map(p => fdDict(p.length, 0))).length;
    const topDict = offsets => new Uint8Array([
      ...dictOp([sid(5)], 256 + 0),
      ...dictOp([sid(3)], 2),
      ...dictOp([sid(3)], 3),
      ...dictOp([sid(4)], 4),
      ...dictOp([-1002, -549, 1000, 1323], 5),
      ...dictInt32(offsets.charset), 15,
      ...dictInt32(offsets.charStrings), 17,
      ...dictOp([sid(0), sid(1), 0], 256 + 30),
      ...dictOp([glyphCount], 256 + 34),
      ...dictInt32(offsets.fdArray), 12, 36,
      ...dictInt32(offsets.fdSelect), 12, 37
    ]);
    const header = new Uint8Array([1, 0, 4, 4]);
    const topIndexSize = index([topDict({ charset: 0, charStrings: 0, fdArray: 0, fdSelect: 0 })]).length;
    let at = header.length + nameIndex.length + topIndexSize +
      stringIndex.length + 2; /* empty Global Subr INDEX */
    const offsets = {};
    offsets.charset = at; at += charset.length;
    offsets.fdSelect = at; at += fdSelect.length;
    offsets.charStrings = at; at += charStringsIndex.length;
    offsets.fdArray = at; at += fdArraySize;
    const privateOffsets = privateDicts.map(p => {
      const o = at; at += p.length; return o
    });
    const fdArray = index(privateDicts.map((p, i) => fdDict(p.length, privateOffsets[i])));
    const out = new Uint8Array(at);
    let pos = 0;
    for (const part of [header, nameIndex, index([topDict(offsets)]),
      stringIndex, new Uint8Array([0, 0]), charset, fdSelect,
      charStringsIndex, fdArray, ...privateDicts]) {
      out.set(part, pos); pos += part.length
    }
    return out
  }

  /* Minimal PDF 1.4 writer: uncompressed content stream (readable /
     auditable; file size is the trade-off), shared content object
     across copy pages, Helvetica + Identity-H CID/ToUnicode text.
     Non-Latin glyphs covered by a loaded CJK pack are embedded as a
     per-document CIDFontType0 subset; the rest use the non-embedded
     named CID font. */
  function opsToPdfBytes(ops, opts) {
    const {
      paperWidthMm, paperHeightMm, copies = 1, title = 'ICAD Plot'
    } = opts;
    const W = paperWidthMm * PT_PER_MM, H = paperHeightMm * PT_PER_MM;
    const stats = {
      gradientApproximations: 0, imagesEmbedded: 0, imagesSkipped: 0,
      cidGlyphs: 0, embeddedGlyphs: 0, fallbackGlyphs: 0, embeddedFontBytes: 0
    };
    /* Classify every non-Latin character: embedded subset glyph when
       the matching weight's pack is loaded and covers it (sequential
       CID per weight, CID = GID in the built CFF), otherwise the
       non-embedded named CID font (CID = codepoint, astral planes
       allocated in the private-use range as before). */
    const emb = {
      regular: { pack: cjkPacks.regular, cidOf: new Map(), glyphs: [] },
      bold: { pack: cjkPacks.bold, cidOf: new Map(), glyphs: [] }
    };
    const fbCidOf = new Map();
    const fbUsed = { regular: false, bold: false };
    let nextAllocCid = 0xe000;
    const wideCp = cp => (cp >= 0x1100 && cp <= 0x11ff) ||
      (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe6f) ||
      (cp >= 0xff00 && cp <= 0xff60) || cp >= 0x20000;
    const classify = (ch, bold) => {
      const cp = ch.codePointAt(0), slot = emb[bold ? 'bold' : 'regular'];
      const entry = slot.pack?.entries.get(cp);
      if (entry) {
        if (!slot.cidOf.has(ch)) {
          slot.cidOf.set(ch, slot.glyphs.length + 1);
          slot.glyphs.push({ ch, cp, entry })
        }
        return { embedded: true, cid: slot.cidOf.get(ch), width: entry.width }
      }
      fbUsed[bold ? 'bold' : 'regular'] = true;
      if (!fbCidOf.has(ch)) {
        if (cp <= 0xffff) fbCidOf.set(ch, cp);
        else {
          while ([...fbCidOf.values()].includes(nextAllocCid)) nextAllocCid++;
          fbCidOf.set(ch, nextAllocCid++)
        }
      }
      return { embedded: false, cid: fbCidOf.get(ch), width: wideCp(cp) ? 1000 : 600 }
    };
    const distinctNonLatin = new Set();
    for (const op of ops) if (op.kind === 'text')
      for (const run of op.runs) if (!run.latin)
        for (const ch of run.text) {
          distinctNonLatin.add(ch);
          classify(ch, op.bold)
        }
    stats.cidGlyphs = distinctNonLatin.size;
    stats.embeddedGlyphs = emb.regular.glyphs.length + emb.bold.glyphs.length;
    stats.fallbackGlyphs = fbCidOf.size;
    const alphas = new Map(), patterns = new Map(), images = new Map();
    const alphaName = a => {
      const key = fmtN(clamp(a, 0, 1));
      if (!alphas.has(key)) alphas.set(key, 'GS' + (alphas.size + 1));
      return alphas.get(key)
    };
    const patternName = g => {
      const key = JSON.stringify(g);
      if (!patterns.has(key)) {
        patterns.set(key, { name: 'P' + (patterns.size + 1), grad: g });
        if ((g.stops?.length || 0) > 2) stats.gradientApproximations++
      }
      return patterns.get(key).name
    };
    for (const op of ops) if (op.kind === 'image' && !images.has(op)) {
      const jpg = imageToJpeg(op.img);
      if (jpg) { images.set(op, { name: 'Im' + (images.size + 1), ...jpg }); stats.imagesEmbedded++ }
      else stats.imagesSkipped++
    }
    const Y = y => H - y;
    const pathPdf = path => path.map(sub => sub.map(seg =>
      seg[0] === 'M' ? `${fmtN(seg[1])} ${fmtN(Y(seg[2]))} m` :
      seg[0] === 'L' ? `${fmtN(seg[1])} ${fmtN(Y(seg[2]))} l` :
      seg[0] === 'C' ? `${fmtN(seg[1])} ${fmtN(Y(seg[2]))} ${fmtN(seg[3])} ${fmtN(Y(seg[4]))} ${fmtN(seg[5])} ${fmtN(Y(seg[6]))} c` :
      'h').join('\n')).join('\n');
    const lines = [];
    lines.push(`1 1 1 rg 0 0 ${fmtN(W)} ${fmtN(H)} re f`);
    const clipLines = op => op.clips.map(c =>
      pathPdf(c.path) + (c.rule === 'evenodd' ? '\nW* n' : '\nW n')).join('\n');
    const colorOp = (c, stroke) => c?.__vecGradient
      ? (stroke ? `/Pattern CS /${patternName(c)} SCN` : `/Pattern cs /${patternName(c)} scn`)
      : `${fmtN(c.r)} ${fmtN(c.g)} ${fmtN(c.b)} ${stroke ? 'RG' : 'rg'}`;
    for (const op of ops) {
      lines.push('q');
      if (op.clips.length) lines.push(clipLines(op));
      if (op.alpha < 1) lines.push(`/${alphaName(op.alpha)} gs`);
      if (op.kind === 'path') {
        if (op.fill) lines.push(colorOp(op.fill, false));
        if (op.stroke) {
          lines.push(colorOp(op.stroke, true));
          lines.push(`${fmtN(op.lineWidth)} w`);
          lines.push(`[${(op.dash || []).map(fmtN).join(' ')}] ${fmtN(op.dashOffset || 0)} d`);
          lines.push(`${{ butt: 0, round: 1, square: 2 }[op.lineCap] ?? 0} J`);
          lines.push(`${{ miter: 0, round: 1, bevel: 2 }[op.lineJoin] ?? 0} j`)
        }
        lines.push(pathPdf(op.path));
        lines.push(op.fill && op.stroke ? (op.rule === 'evenodd' ? 'B*' : 'B') :
          op.fill ? (op.rule === 'evenodd' ? 'f*' : 'f') : 'S')
      } else if (op.kind === 'text') {
        const c = op.color.__vecGradient
          ? (op.color.stops[0]?.color || { r: 0, g: 0, b: 0 }) : op.color;
        if (op.color.__vecGradient) stats.gradientApproximations++;
        lines.push(`${fmtN(c.r)} ${fmtN(c.g)} ${fmtN(c.b)} rg`);
        if (op.paint === 'stroke')
          lines.push(`${fmtN(c.r)} ${fmtN(c.g)} ${fmtN(c.b)} RG ${fmtN(op.lineWidth)} w 1 Tr`);
        const cos = Math.cos(op.angle), sin = Math.sin(op.angle);
        const alignOff = op.align === 'center' ? -op.width / 2 :
          (op.align === 'right' || op.align === 'end') ? -op.width : 0;
        const baseOff = (BASELINE_SHIFT[op.baseline] ?? 0) * op.fontSize;
        let runOff = 0;
        lines.push('BT');
        for (const run of op.runs) {
          /* Non-Latin runs split into embedded/fallback sub-runs;
             each sub-run is positioned explicitly and advanced by
             its PDF glyph widths (pack widths when embedded). */
          const subs = [];
          if (run.latin) subs.push({ latin: true, text: run.text, width: run.width });
          else for (const ch of run.text) {
            const c = classify(ch, op.bold);
            const w = c.width / 1000 * op.fontSize;
            const last = subs[subs.length - 1];
            if (last && last.embedded === c.embedded) {
              last.hex += c.cid.toString(16).padStart(4, '0');
              last.width += w
            } else subs.push({
              embedded: c.embedded, width: w,
              hex: c.cid.toString(16).padStart(4, '0')
            })
          }
          for (const sub of subs) {
            const along = alignOff + runOff;
            const px = op.x + cos * along - sin * baseOff;
            const py = op.y + sin * along + cos * baseOff;
            const font = sub.latin
              ? (op.bold && op.italic ? 'F1BI' : op.bold ? 'F1B' : op.italic ? 'F1I' : 'F1')
              : sub.embedded ? (op.bold ? 'F2B' : 'F2') : (op.bold ? 'F3B' : 'F3');
            lines.push(`/${font} ${fmtN(op.fontSize)} Tf`);
            lines.push(`${fmtN(cos)} ${fmtN(-sin)} ${fmtN(sin)} ${fmtN(cos)} ${fmtN(px)} ${fmtN(Y(py))} Tm`);
            if (sub.latin) {
              const esc = sub.text.replace(/\\/g, '\\\\')
                .replace(/\(/g, '\\(').replace(/\)/g, '\\)')
                .replace(/[\r\n]/g, ' ');
              lines.push(`(${esc}) Tj`)
            } else lines.push(`<${sub.hex}> Tj`);
            runOff += sub.width
          }
        }
        lines.push('ET')
      } else if (op.kind === 'image') {
        const im = images.get(op);
        if (im) {
          lines.push(`${fmtN(op.vx.x)} ${fmtN(-op.vx.y)} ${fmtN(-op.vy.x)} ${fmtN(op.vy.y)} ` +
            `${fmtN(op.origin.x + op.vy.x)} ${fmtN(H - (op.origin.y + op.vy.y))} cm /${im.name} Do`)
        }
      }
      lines.push('Q')
    }
    const content = lines.join('\n');
    /* Object assembly with placeholders filled after ids are known. */
    const objs = [];
    const allocObj = () => { objs.push(null); return objs.length };
    const catalogId = allocObj(), pagesId = allocObj();
    const pageIds = Array.from({ length: copies }, allocObj);
    const contentId = allocObj();
    const fontIds = {
      F1: allocObj(), F1B: allocObj(), F1I: allocObj(), F1BI: allocObj()
    };
    /* CID font definitions actually referenced by the content:
       F2/F2B embedded subset, F3/F3B non-embedded fallback. */
    const cidFontDefs = [];
    for (const [res, weight, embedded] of [
      ['F2', 'regular', true], ['F2B', 'bold', true],
      ['F3', 'regular', false], ['F3B', 'bold', false]
    ]) {
      if (embedded ? !emb[weight].glyphs.length : !fbUsed[weight]) continue;
      cidFontDefs.push({
        res, weight, embedded,
        type0: allocObj(), descendant: allocObj(), descriptor: allocObj(),
        toUnicode: allocObj(), fontFile: embedded ? allocObj() : null
      })
    }
    const gsIds = new Map([...alphas].map(([k, name]) => [name, allocObj()]));
    const patternIds = new Map([...patterns.values()].map(p => [p.name, allocObj()]));
    const imageIds = new Map([...images.values()].map(im => [im.name, allocObj()]));
    const infoId = allocObj();
    const enc = s => {
      const b = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255;
      return b
    };
    const streamObj = (dict, data) => {
      const head = enc(`<< ${dict} /Length ${data.length} >>\nstream\n`);
      const tail = enc('\nendstream');
      const out = new Uint8Array(head.length + data.length + tail.length);
      out.set(head); out.set(data, head.length); out.set(tail, head.length + data.length);
      return out
    };
    objs[catalogId - 1] = enc(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
    objs[pagesId - 1] = enc(`<< /Type /Pages /Kids [${pageIds.map(id => id + ' 0 R').join(' ')}] /Count ${copies} >>`);
    const resources =
      `<< /Font << /F1 ${fontIds.F1} 0 R /F1B ${fontIds.F1B} 0 R /F1I ${fontIds.F1I} 0 R ` +
      `/F1BI ${fontIds.F1BI} 0 R` +
      cidFontDefs.map(d => ` /${d.res} ${d.type0} 0 R`).join('') + ' >>' +
      (gsIds.size ? ` /ExtGState << ${[...gsIds].map(([n, id]) => `/${n} ${id} 0 R`).join(' ')} >>` : '') +
      (patternIds.size ? ` /Pattern << ${[...patternIds].map(([n, id]) => `/${n} ${id} 0 R`).join(' ')} >>` : '') +
      (imageIds.size ? ` /XObject << ${[...imageIds].map(([n, id]) => `/${n} ${id} 0 R`).join(' ')} >>` : '') +
      ' >>';
    for (const id of pageIds)
      objs[id - 1] = enc(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${fmtN(W)} ${fmtN(H)}] ` +
        `/Resources ${resources} /Contents ${contentId} 0 R >>`);
    objs[contentId - 1] = streamObj('', enc(content));
    const type1 = (id, base) => {
      objs[id - 1] = enc(`<< /Type /Font /Subtype /Type1 /BaseFont /${base} /Encoding /WinAnsiEncoding >>`)
    };
    type1(fontIds.F1, 'Helvetica');
    type1(fontIds.F1B, 'Helvetica-Bold');
    type1(fontIds.F1I, 'Helvetica-Oblique');
    type1(fontIds.F1BI, 'Helvetica-BoldOblique');
    const toUnicodeCmap = pairs => {
      const bf = pairs.map(([cid, cp]) => {
        const uni = cp > 0xffff
          ? ((0xd800 + ((cp - 0x10000) >> 10)).toString(16) +
             (0xdc00 + ((cp - 0x10000) & 1023)).toString(16)).toUpperCase()
          : cp.toString(16).padStart(4, '0').toUpperCase();
        return `<${cid.toString(16).padStart(4, '0').toUpperCase()}> <${uni}>`
      });
      const blocks = [];
      for (let i = 0; i < bf.length; i += 100)
        blocks.push(`${Math.min(100, bf.length - i)} beginbfchar\n${bf.slice(i, i + 100).join('\n')}\nendbfchar`);
      return '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n' +
        '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n' +
        '/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n' +
        '1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n' +
        (blocks.join('\n') || '1 beginbfchar\n<0000> <0000>\nendbfchar') +
        '\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend'
    };
    for (const def of cidFontDefs) {
      const weightName = def.weight === 'bold' ? 'Bold' : 'Regular';
      const base = (def.embedded ? 'CADPLT+' : '') +
        `NotoSansCJKtc-${weightName}`;
      const slot = emb[def.weight];
      const pairs = def.embedded
        ? slot.glyphs.map((g, i) => [i + 1, g.cp])
        : [...fbCidOf].map(([ch, cid]) => [cid, ch.codePointAt(0)]);
      const widths = (def.embedded
        ? slot.glyphs.map((g, i) => `${i + 1} [${g.entry.width}]`)
        : pairs.map(([cid, cp]) => `${cid} [${wideCp(cp) ? 1000 : 600}]`)
      ).join(' ');
      objs[def.type0 - 1] = enc(`<< /Type /Font /Subtype /Type0 /BaseFont /${base} /Encoding /Identity-H ` +
        `/DescendantFonts [${def.descendant} 0 R] /ToUnicode ${def.toUnicode} 0 R >>`);
      objs[def.descendant - 1] = enc(
        `<< /Type /Font /Subtype /${def.embedded ? 'CIDFontType0' : 'CIDFontType2'} /BaseFont /${base} ` +
        `/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> ` +
        `/FontDescriptor ${def.descriptor} 0 R /DW 1000 /CIDToGIDMap /Identity` +
        (widths ? ` /W [${widths}]` : '') + ' >>');
      objs[def.descriptor - 1] = enc(
        `<< /Type /FontDescriptor /FontName /${base} /Flags ${def.embedded ? 4 : 6} ` +
        '/FontBBox [-1002 -549 1000 1323] /Ascent 1160 /Descent -288 /CapHeight 700 ' +
        `/StemV ${def.weight === 'bold' ? 120 : 80}` +
        (def.embedded ? ` /FontFile3 ${def.fontFile} 0 R` : '') + ' >>');
      objs[def.toUnicode - 1] = streamObj('', enc(toUnicodeCmap(pairs)));
      if (def.embedded) {
        const cff = buildCidCff(slot.pack, slot.glyphs, base, weightName);
        stats.embeddedFontBytes += cff.length;
        objs[def.fontFile - 1] = streamObj('/Subtype /CIDFontType0C', cff)
      }
    }
    for (const [name, id] of gsIds) {
      const a = [...alphas].find(([, n]) => n === name)[0];
      objs[id - 1] = enc(`<< /Type /ExtGState /ca ${a} /CA ${a} >>`)
    }
    for (const p of patterns.values()) {
      const g = p.grad, stops = g.stops.length ? g.stops :
        [{ off: 0, color: { r: 0, g: 0, b: 0 } }, { off: 1, color: { r: 1, g: 1, b: 1 } }];
      const c0 = stops[0].color, c1 = stops[stops.length - 1].color;
      const fn = `<< /FunctionType 2 /Domain [0 1] /C0 [${fmtN(c0.r)} ${fmtN(c0.g)} ${fmtN(c0.b)}] ` +
        `/C1 [${fmtN(c1.r)} ${fmtN(c1.g)} ${fmtN(c1.b)}] /N 1 >>`;
      const coords = g.__vecGradient === 'radial'
        ? `[${fmtN(g.x0)} ${fmtN(Y(g.y0))} ${fmtN(g.r0)} ${fmtN(g.x1)} ${fmtN(Y(g.y1))} ${fmtN(g.r1)}]`
        : `[${fmtN(g.x0)} ${fmtN(Y(g.y0))} ${fmtN(g.x1)} ${fmtN(Y(g.y1))}]`;
      objs[patternIds.get(p.name) - 1] = enc(`<< /Type /Pattern /PatternType 2 /Matrix [1 0 0 1 0 0] ` +
        `/Shading << /ShadingType ${g.__vecGradient === 'radial' ? 3 : 2} /ColorSpace /DeviceRGB ` +
        `/Coords ${coords} /Function ${fn} /Extend [true true] >> >>`)
    }
    for (const im of images.values())
      objs[imageIds.get(im.name) - 1] = streamObj(
        `/Type /XObject /Subtype /Image /Width ${im.width} /Height ${im.height} ` +
        '/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode', im.bytes);
    const titleObj = /^[\x20-\x7e]*$/.test(title)
      ? `(${title.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')})`
      : '<FEFF' + [...title].map(ch =>
          ch.charCodeAt(0).toString(16).padStart(4, '0').toUpperCase()).join('') + '>';
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    const stamp = `D:${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}` +
      `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    objs[infoId - 1] = enc(`<< /Title ${titleObj} /Producer (ICAD Plot vector) ` +
      `/Creator (ICAD) /CreationDate (${stamp}) >>`);
    const chunks = [enc('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')];
    const offsets = [];
    let pos = chunks[0].length;
    objs.forEach((body, i) => {
      offsets.push(pos);
      const head = enc(`${i + 1} 0 obj\n`), tail = enc('\nendobj\n');
      chunks.push(head, body, tail);
      pos += head.length + body.length + tail.length
    });
    const xrefPos = pos;
    let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (const off of offsets) xref += String(off).padStart(10, '0') + ' 00000 n \n';
    xref += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\n` +
      `startxref\n${xrefPos}\n%%EOF`;
    chunks.push(enc(xref));
    const bytes = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const c of chunks) { bytes.set(c, at); at += c.length }
    return { bytes, stats, content }
  }

  function plotTitleFor(setup, plan) {
    return 'ICAD Plot - ' + setup.paperSize + ' ' + setup.orientation +
      (plan.space === 'LAYOUT' ? ' - ' + (S.layouts?.current || 'Layout') : ' - Model')
  }

  function prepareVectorOutput(setup = ensureCurrentSetup(), opts = {}) {
    setup = normalizeSetup(setup, targetInfo());
    const plan = makePlan(setup), signature = planSignature(plan);
    if (!plan.outputValid) {
      plotTransient.lastOutput = {
        at: now(), pageSetupId: setup.pageSetupId, status: 'INVALID_PLAN',
        warnings: clone(plan.warnings), space: plan.space,
        planSignature: signature, vector: true
      };
      return {
        status: 'INVALID_PLAN', svg: null, ops: null, plan, setup,
        planSignature: signature, mode: 'VECTOR_OUTPUT'
      }
    }
    const rc = createVectorRecorder(
      setup.paperWidth * PT_PER_MM, setup.paperHeight * PT_PER_MM);
    const skippedEntities = renderOutputContent(rc, plan, PT_PER_MM);
    if (skippedEntities)
      plan.warnings.push(skippedEntities + ' entit' +
        (skippedEntities === 1 ? 'y' : 'ies') + ' skipped during output render');
    const title = opts.title || plotTitleFor(setup, plan);
    const svg = opsToSvg(rc.ops, setup.paperWidth, setup.paperHeight, title);
    plotTransient.lastOutput = {
      at: now(), pageSetupId: setup.pageSetupId, status: plan.status,
      warnings: clone(plan.warnings), space: plan.space, skippedEntities,
      planSignature: signature, vector: true, stats: { ...rc.stats }
    };
    return {
      status: 'READY', svg, ops: rc.ops, stats: rc.stats, title,
      plan, setup, skippedEntities, planSignature: signature,
      mode: 'VECTOR_OUTPUT'
    }
  }

  /* Synchronous: embeds CJK glyphs only if the packs are already
     loaded. preparePdfOutputAsync loads the needed pack(s) first
     (the PLOT PDF download path); QA and other sync callers keep
     working either way, with pdfStats reporting embedded/fallback. */
  /** @returns {any} */
  function preparePdfOutput(setup = ensureCurrentSetup(), opts = {}) {
    const v = prepareVectorOutput(setup, opts);
    if (!v.svg) return { ...v, bytes: null, pages: 0 };
    const copies = clamp(Math.trunc(finite(v.setup.copies, 1)), 1, 99);
    const { bytes, stats } = opsToPdfBytes(v.ops, {
      paperWidthMm: v.setup.paperWidth, paperHeightMm: v.setup.paperHeight,
      copies, title: v.title
    });
    return { ...v, bytes, pages: copies, pdfStats: stats, mode: 'VECTOR_PDF_OUTPUT' }
  }

  /** @returns {Promise<any>} */
  async function preparePdfOutputAsync(setup = ensureCurrentSetup(), opts = {}) {
    const v = prepareVectorOutput(setup, opts);
    if (!v.svg) return { ...v, bytes: null, pages: 0 };
    await ensureCjkFontPacks(v.ops);
    return preparePdfOutput(setup, opts)
  }

  function downloadBytes(bytes, filename, mime) {
    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  }

  async function downloadVectorPdf(setup = ensureCurrentSetup()) {
    const before = snapshotPlotUiState();
    try {
      const r = await preparePdfOutputAsync(setup);
      if (!r.bytes) {
        recordOutputInvariant(before, 'INVALID_PLAN');
        log('PLOT PDF: invalid plan · ' + (r.plan.invalidReason || r.plan.warnings.join('; ')));
        return r
      }
      const filename = `ICAD-Plot-${r.setup.paperSize}-${r.setup.orientation}.pdf`;
      downloadBytes(r.bytes, filename, 'application/pdf');
      recordOutputInvariant(before, 'VECTOR_PDF_DOWNLOAD');
      log(`PLOT PDF: vector PDF downloaded · ${filename} · ${r.pages} page(s) · ` +
        `${r.bytes.length} bytes · ${r.stats.textOps} text / ${r.stats.pathOps} path ops` +
        (r.pdfStats.cidGlyphs
          ? ` · CJK glyphs embedded ${r.pdfStats.embeddedGlyphs}` +
            (r.pdfStats.fallbackGlyphs
              ? `, ${r.pdfStats.fallbackGlyphs} outside embedded charset (viewer font)`
              : '')
          : ''));
      return { ...r, status: 'VECTOR_PDF_DOWNLOAD', filename }
    } catch (e) {
      recordOutputInvariant(before, 'OUTPUT_ERROR');
      console.error('[iCAD Plot PDF]', e);
      log('PLOT PDF: output failed closed · ' + (e?.message || String(e)));
      return { status: 'OUTPUT_ERROR', error: e?.message || String(e) }
    }
  }

  function downloadVectorSvg(setup = ensureCurrentSetup()) {
    const before = snapshotPlotUiState();
    try {
      const r = prepareVectorOutput(setup);
      if (!r.svg) {
        recordOutputInvariant(before, 'INVALID_PLAN');
        log('PLOT SVG: invalid plan · ' + (r.plan.invalidReason || r.plan.warnings.join('; ')));
        return r
      }
      const filename = `ICAD-Plot-${r.setup.paperSize}-${r.setup.orientation}.svg`;
      downloadBytes(new TextEncoder().encode(r.svg), filename, 'image/svg+xml');
      recordOutputInvariant(before, 'VECTOR_SVG_DOWNLOAD');
      log(`PLOT SVG: vector SVG downloaded · ${filename} · ${r.stats.textOps} text / ${r.stats.pathOps} path ops`);
      return { ...r, status: 'VECTOR_SVG_DOWNLOAD', filename }
    } catch (e) {
      recordOutputInvariant(before, 'OUTPUT_ERROR');
      console.error('[iCAD Plot SVG]', e);
      log('PLOT SVG: output failed closed · ' + (e?.message || String(e)));
      return { status: 'OUTPUT_ERROR', error: e?.message || String(e) }
    }
  }

  /* Browser print now carries SVG vector pages (selectable text in
     Save-as-PDF). The 150dpi raster path below remains only as an
     explicitly logged fallback if vector serialization throws. */
  function executeBrowserPrint(setup = ensureCurrentSetup()) {
    const before = snapshotPlotUiState();
    setup = normalizeSetup(setup, targetInfo());
    let v = null;
    try {
      v = prepareVectorOutput(setup);
      if (!v.svg) {
        recordOutputInvariant(before, 'INVALID_PLAN');
        log('PLOT: invalid plan · ' + (v.plan.invalidReason || v.plan.warnings.join('; ')));
        return v
      }
      if (typeof window.print !== 'function' || !document?.body ||
          typeof document.createElement !== 'function') {
        recordOutputInvariant(before, 'OUTPUT_UNAVAILABLE');
        log('PLOT: browser print/PDF path unavailable');
        return { ...v, status: 'OUTPUT_UNAVAILABLE' }
      }
      const frame = document.createElement('iframe');
      frame.setAttribute('aria-hidden', 'true');
      frame.style.position = 'fixed';
      frame.style.width = '1px';
      frame.style.height = '1px';
      frame.style.right = '0';
      frame.style.bottom = '0';
      frame.style.opacity = '0';
      frame.style.pointerEvents = 'none';
      frame.addEventListener('load', () => {
        try {
          const printFn = frame.contentWindow?.print;
          if (typeof printFn !== 'function') throw Error('Browser print unavailable');
          let removed = false;
          const cleanup = () => {
            if (!removed) {
              removed = true;
              frame.remove?.()
            }
          };
          frame.contentWindow.addEventListener?.('afterprint', cleanup, { once: true });
          setTimeout(cleanup, 60000);
          frame.contentWindow.focus?.();
          printFn.call(frame.contentWindow);
          plotTransient.lastOutput = {
            ...(plotTransient.lastOutput || {}),
            browserPrintInvoked: true, outputTarget: 'BROWSER_MEDIATED_VECTOR',
            status: 'BROWSER_MEDIATED', vector: true
          }
        } catch (e) {
          plotTransient.lastOutput = {
            ...(plotTransient.lastOutput || {}),
            browserPrintInvoked: false, status: 'OUTPUT_ERROR',
            error: e?.message || String(e)
          };
          console.error('[iCAD Plot print]', e);
          setTimeout(() => frame.remove?.(), 1000)
        }
      }, { once: true });
      const copies = clamp(Math.trunc(finite(v.setup.copies, 1)), 1, 99);
      const pages = Array.from({ length: copies }, (_, i) =>
        `<div${i < copies - 1 ? ' style="page-break-after:always"' : ''}>${v.svg}</div>`).join('');
      frame.srcdoc = '<!doctype html><html><head><title>' + escXml(v.title) +
        '</title><style>@page{size:' + v.setup.paperWidth + 'mm ' + v.setup.paperHeight +
        'mm;margin:0}html,body{margin:0;padding:0;background:#fff}svg{display:block;width:' +
        v.setup.paperWidth + 'mm;height:' + v.setup.paperHeight +
        'mm}</style></head><body>' + pages + '</body></html>';
      document.body.appendChild(frame);
      closeOverlay();
      recordOutputInvariant(before, 'BROWSER_MEDIATED');
      log('PLOT: vector print prepared · choose Save as PDF for vector PDF with selectable text');
      return { ...v, status: 'BROWSER_MEDIATED', frame }
    } catch (e) {
      console.error('[iCAD Plot vector output, raster fallback]', e);
      log('PLOT: vector output failed (' + (e?.message || String(e)) +
        ') · falling back to raster print');
      return executeRasterBrowserPrint(setup)
    }
  }

  function executeRasterBrowserPrint(setup = ensureCurrentSetup()) {
    const before = snapshotPlotUiState();
    setup = normalizeSetup(setup, targetInfo());
    let r = null;
    try {
      r = prepareOutput(setup, {
        dpi: 150
      });
      if (!r.canvas) {
        recordOutputInvariant(before, 'INVALID_PLAN');
        log('PLOT: invalid plan · ' + (r.plan.invalidReason || r.plan.warnings.join('; ')));
        return r
      }
      if (typeof window.print !== 'function' || !document || !document.body || typeof document.createElement !== 'function') {
        recordOutputInvariant(before, 'OUTPUT_UNAVAILABLE');
        log('PLOT: browser print/PDF path unavailable');
        return {
          ...r,
          status: 'OUTPUT_UNAVAILABLE'
        }
      }
      const url = r.canvas.toDataURL('image/png'),
        frame = document.createElement('iframe');
      frame.setAttribute('aria-hidden', 'true');
      frame.style.position = 'fixed';
      frame.style.width = '1px';
      frame.style.height = '1px';
      frame.style.right = '0';
      frame.style.bottom = '0';
      frame.style.opacity = '0';
      frame.style.pointerEvents = 'none';
      frame.addEventListener('load', () => {
        try {
          const printFn = frame.contentWindow?.print;
          if (typeof printFn !== 'function') throw Error('Browser print unavailable');
          /* Remove the frame only after printing finishes: Chrome's
             print() blocks until the dialog closes, but Firefox/Safari
             return immediately and removing the frame ~1s later can
             cancel their print preview. afterprint + long fallback. */
          let removed = false;
          const cleanup = () => {
            if (!removed) {
              removed = true;
              frame.remove?.()
            }
          };
          frame.contentWindow.addEventListener?.('afterprint', cleanup, {
            once: true
          });
          setTimeout(cleanup, 60000);
          frame.contentWindow.focus?.();
          printFn.call(frame.contentWindow);
          plotTransient.lastOutput = {
            ...(plotTransient.lastOutput || {}),
            browserPrintInvoked: true,
            outputTarget: 'BROWSER_MEDIATED',
            status: 'BROWSER_MEDIATED'
          }
        } catch (e) {
          plotTransient.lastOutput = {
            ...(plotTransient.lastOutput || {}),
            browserPrintInvoked: false,
            status: 'OUTPUT_ERROR',
            error: e?.message || String(e)
          };
          console.error('[iCAD Plot print]', e);
          setTimeout(() => frame.remove?.(), 1000)
        }
      }, {
        once: true
      });
      /* copies: repeat the page image once per copy with a page break
         between (previously the copies setting was silently ignored).
         <title> becomes the PDF document title in Save-as-PDF. */
      const copies = clamp(Math.trunc(finite(r.setup.copies, 1)), 1, 99),
        escHtml = s => String(s).replace(/[&<>"]/g, c => ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;'
        }[c])),
        plotTitle = 'ICAD Plot - ' + r.setup.paperSize + ' ' + r.setup.orientation + (r.plan.space === 'LAYOUT' ? ' - ' + (S.layouts?.current || 'Layout') : ' - Model'),
        pageImg = '<img src="' + url + '" alt="">',
        pages = Array.from({
          length: copies
        }, (_, i) => i < copies - 1 ? pageImg.replace('<img', '<img style="page-break-after:always"') : pageImg).join('');
      frame.srcdoc = '<!doctype html><html><head><title>' + escHtml(plotTitle) + '</title><style>@page{size:' + r.setup.paperWidth + 'mm ' + r.setup.paperHeight + 'mm;margin:0}html,body{margin:0;padding:0;background:#fff}img{display:block;width:' + r.setup.paperWidth + 'mm;height:' + r.setup.paperHeight + 'mm}</style></head><body>' + pages + '</body></html>';
      document.body.appendChild(frame);
      closeOverlay();
      recordOutputInvariant(before, 'BROWSER_MEDIATED');
      log('PLOT: raster print prepared (fallback) · choose Save as PDF for PDF output');
      return {
        ...r,
        status: 'BROWSER_MEDIATED',
        frame
      }
    } catch (e) {
      recordOutputInvariant(before, 'OUTPUT_ERROR');
      console.error('[iCAD Plot output]', e);
      log('PLOT: output failed closed · ' + (e?.message || String(e)));
      return {
        status: 'OUTPUT_ERROR',
        error: e?.message || String(e),
        plan: r?.plan || null,
        setup: clone(setup)
      }
    }
  }

  function beginPlotWindow(baseDraft = null, opts = {}) {
    plotWindowSession = {
      first: null,
      space: targetInfo().kind,
      startedAt: now(),
      baseDraft: clone(baseDraft || ensureCurrentSetup()),
      persist: !!opts.persist,
      resumeDialog: opts.resumeDialog !== false
    };
    R.setMode('PLOTWINDOW');
    log('PLOT Window: specify first corner');
    return true
  }

  function windowPointFromEvent(e) {
    R.cursor(e);
    return S.currentSpace === 'LAYOUT' ? layoutWrd(mouse.x, mouse.y) : clone(mouse.w)
  }

  function plotWindowPointer(e) {
    if (S.mode !== 'PLOTWINDOW' || e.button !== 0) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const p = windowPointFromEvent(e);
    if (!plotWindowSession) plotWindowSession = {
      first: null,
      space: targetInfo().kind
    };
    if (!plotWindowSession.first) {
      plotWindowSession.first = p;
      log('PLOT Window: specify opposite corner');
      return
    }
    const session = plotWindowSession,
      a = session.first;
    plotWindowSession = null;
    const w = {
      minx: Math.min(a.x, p.x),
      miny: Math.min(a.y, p.y),
      maxx: Math.max(a.x, p.x),
      maxy: Math.max(a.y, p.y)
    };
    if (w.maxx - w.minx < 1e-9 || w.maxy - w.miny < 1e-9) {
      log('PLOT Window: zero-area window rejected');
      R.setMode('SELECT');
      return
    }
    R.setMode('SELECT');
    if (session.persist) setPlotWindow(a, p);
    else {
      plotDraft = normalizeSetup({
        ...session.baseDraft,
        plotAreaMode: 'WINDOW',
        plotWindow: w
      }, targetInfo());
      if (session.resumeDialog) {
        const el = ensurePlotOverlay();
        populateOverlay(plotDraft);
        el.classList.add('open')
      }
    }
    log('PLOT Window: defined')
  }
  wrap.addEventListener('mousedown', plotWindowPointer, true);
  __iCADInputRouter?.register?.('plot-print-page-setup-esc-v01', e => {
    if (e.key === 'Escape' && escPlot()) {
      e.preventDefault();
      e.stopImmediatePropagation()
    }
  }, 'capture', 2100);

  function qaFeature() {
    const rows = [],
      add = (name, pass, detail) => rows.push({
        name,
        pass: !!pass,
        detail
      }),
      saved = {
        hist: R.historyState(),
        root: clone(plotRoot),
        space: S.currentSpace,
        vp: S.viewportEdit,
        layouts: clone(S.layouts),
        paper: clone(S.paper),
        objects: clone(S.objects),
        selected: [...S.selected]
      };
    try {
      R.switchToModelSpace();
      S.objects = [R.applyDefaults({
        type: 'line',
        a: {
          x: -20,
          y: -10
        },
        b: {
          x: 80,
          y: 40
        },
        layer: '0'
      })];
      let s = updateCurrent({
        paperSize: 'A4',
        orientation: 'PORTRAIT',
        plotAreaMode: 'DISPLAY',
        fitToPaper: true
      }, 'Plot Feature QA');
      add('Display area resolves current view', !!sourceBounds(s), sourceBounds(s));
      s = updateCurrent({
        plotAreaMode: 'EXTENTS'
      }, 'Plot Feature QA');
      add('Extents resolves negative geometry', sourceBounds(s)?.minx === -20, sourceBounds(s));
      setPlotWindow({
        x: -10,
        y: -5
      }, {
        x: 40,
        y: 30
      });
      add('Window area deterministic', makePlan().sourceBounds.maxx === 40, makePlan().sourceBounds);
      add('Empty drawing handled without exception', (() => {
        const hold = S.objects;
        S.objects = [];
        const q = makePlan(updateCurrent({
          plotAreaMode: 'EXTENTS'
        }, 'Plot Feature QA'));
        S.objects = hold;
        return q.status === 'WARN'
      })());
      /* rect+circle included: they route through renderPaperObject's
         fill path, which line/text-only QA missed when it threw
         ReferenceError and killed PLOT entirely (2026-12-31). */
      S.objects = [R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 100,
          y: 0
        },
        layer: '0'
      }), R.applyDefaults({
        type: 'rect',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 100,
          y: 60
        },
        layer: '0'
      }), R.applyDefaults({
        type: 'circle',
        c: {
          x: 50,
          y: 30
        },
        r: 20,
        layer: '0'
      })];
      for (const d of [1, 2, 10]) {
        s = updateCurrent({
          plotAreaMode: 'EXTENTS',
          fitToPaper: false,
          plotScaleNumerator: 1,
          plotScaleDenominator: d,
          centerPlot: false,
          plotOffset: {
            x: 0,
            y: 0
          }
        }, 'Plot Feature QA');
        add(`Exact scale 1:${d}`, Math.abs(makePlan(s).used.w - 100 / d) < 1e-9, makePlan(s).used)
      }
      s = updateCurrent({
        fitToPaper: true
      }, 'Plot Feature QA');
      const fit = makePlan(s);
      add('Fit uniform', Math.abs(fit.used.w / 100 - fit.scale) < 1e-9, fit);
      const prevBefore = snapshotPlotUiState(),
        out = prepareOutput(s, {
          dpi: 48
        }),
        prevAfter = snapshotPlotUiState();
      add('Output pipeline non-mutating', JSON.stringify(prevBefore) === JSON.stringify(prevAfter), {
        before: prevBefore,
        after: prevAfter
      });
      add('Model output has plotted pixels', outputPixelStats(out.canvas).nonWhiteSample > 0, outputPixelStats(out.canvas));
      if (window.__iCAD_LAYOUT_PAPER_SPACE_V01__?.set) {
        R.switchToLayoutSpace(false);
        const lay = S.layouts.items[S.layouts.current];
        lay.layoutObjects = [R.applyDefaults({
          type: 'text',
          p: {
            x: 20,
            y: 20
          },
          text: 'PAPER',
          height: 5,
          size: 5,
          layer: '0'
        })];
        lay.viewports = lay.viewports?.length ? lay.viewports : [defaultViewport()];
        S.objects = [R.applyDefaults({
          type: 'line',
          a: {
            x: 0,
            y: 0
          },
          b: {
            x: 50,
            y: 30
          },
          layer: '0'
        }), R.applyDefaults({
          type: 'circle',
          c: {
            x: 25,
            y: 15
          },
          r: 10,
          layer: '0'
        }), R.applyDefaults({
          type: 'text',
          p: {
            x: 5,
            y: 5
          },
          text: 'MODEL',
          height: 4,
          size: 4,
          layer: '0'
        })];
        s = updateCurrent({
          plotAreaMode: 'LAYOUT',
          paperSize: 'A4',
          orientation: 'PORTRAIT'
        }, 'Plot Feature QA');
        const lo = prepareOutput(s, {
          dpi: 48
        });
        add('Layout output includes model viewport and paper objects', outputPixelStats(lo.canvas).nonWhiteSample > 0, outputPixelStats(lo.canvas));
        add('Layout plot remains 1:1', lo.plan.scale === 1, lo.plan.scale);
        const c = clone(lay.pageSetup);
        lay.name = 'Renamed QA';
        add('Layout rename preserves embedded setup identity', lay.pageSetup.pageSetupId === c.pageSetupId, lay.pageSetup.pageSetupId)
      }
      /* Vector output: same plan, SVG text layer + direct PDF bytes,
         empty drawing fails closed (2026-12-31). */
      R.switchToModelSpace();
      S.objects = [R.applyDefaults({
        type: 'line', a: { x: 0, y: 0 }, b: { x: 100, y: 60 }, layer: '0'
      }), R.applyDefaults({
        type: 'text', p: { x: 10, y: 40 }, text: 'VECTOR \u4e2d\u6587',
        height: 6, size: 6, layer: '0'
      })];
      s = updateCurrent({
        plotAreaMode: 'EXTENTS', paperSize: 'A4', orientation: 'PORTRAIT',
        fitToPaper: true, copies: 2
      }, 'Plot Feature QA');
      const vec = prepareVectorOutput(s);
      add('Vector SVG has selectable text + paths',
        vec.status === 'READY' && vec.svg.includes('<text') &&
        vec.svg.includes('VECTOR') && vec.stats.pathOps > 0 &&
        vec.stats.textOps > 0 && vec.skippedEntities === 0,
        vec.stats);
      const pdf = preparePdfOutput(s);
      const pdfHead = pdf.bytes ? String.fromCharCode(...pdf.bytes.slice(0, 8)) : '';
      const pdfText = pdf.bytes
        ? String.fromCharCode(...pdf.bytes.filter(b => b < 128)) : '';
      add('Vector PDF bytes: header, copies, text operators',
        pdfHead.startsWith('%PDF-') && pdf.pages === 2 &&
        pdfText.includes('(VECTOR') && pdfText.includes(' Tj') &&
        pdfText.includes('/ToUnicode') && pdf.pdfStats.cidGlyphs === 2,
        { pages: pdf.pages, bytes: pdf.bytes?.length, pdfStats: pdf.pdfStats });
      const holdObjects = S.objects;
      S.objects = [];
      const emptyVec = prepareVectorOutput(updateCurrent({
        plotAreaMode: 'EXTENTS'
      }, 'Plot Feature QA'));
      const emptyPdf = preparePdfOutput(ensureCurrentSetup());
      S.objects = holdObjects;
      add('Empty vector output fails closed',
        emptyVec.status === 'INVALID_PLAN' && emptyVec.svg === null &&
        emptyPdf.status === 'INVALID_PLAN' && emptyPdf.bytes === null,
        { vec: emptyVec.status, pdf: emptyPdf.status });
    } catch (e) {
      add('Plot feature QA exception', false, {
        message: e.message,
        stack: e.stack
      })
    } finally {
      try {
        S.objects = saved.objects;
        S.selected = new Set(saved.selected);
        S.layouts = saved.layouts;
        S.paper = saved.paper;
        R.restoreHistoryState(saved.hist);
        Object.keys(plotRoot).forEach(k => delete plotRoot[k]);
        Object.assign(plotRoot, saved.root);
        S.currentSpace = saved.space;
        S.viewportEdit = saved.vp;
        R.draw()
      } catch (e) {
        console.error('[Plot Feature QA restore]', e)
      }
    }
    const passed = rows.filter(r => r.pass).length;
    return {
      gate: 'PLOT_PRINT_PAGE_SETUP_FEATURE_GATE',
      version: VERSION,
      status: passed === rows.length ? 'PASS' : 'FAIL',
      passed,
      total: rows.length,
      rows
    }
  }

  function setupInfo() {
    const s = ensureCurrentSetup(),
      plan = makePlan(s);
    showHelpPanel?.('iCAD Plot / Page Setup', [{
      heading: 'Current',
      lines: [`Target: ${targetInfo().kind}${targetInfo().kind==='LAYOUT'?' / '+S.layouts.current:''}`, `Setup ID: ${s.pageSetupId}`, `Device: ${s.device}`, `Paper: ${s.paperSize} ${s.orientation} ${s.paperWidth}×${s.paperHeight} mm`, `Printable: ${s.printableArea.w.toFixed(2)}×${s.printableArea.h.toFixed(2)} mm`, `Area: ${s.plotAreaMode}`, `Scale: ${s.fitToPaper?'Fit':`${s.plotScaleNumerator}:${s.plotScaleDenominator}`}`, `Center: ${s.centerPlot?'ON':'OFF'} / Offset ${s.plotOffset.x},${s.plotOffset.y}`, `Plot style: ${s.plotStyleMode} / Lineweights ${s.plotLineweights?'ON':'OFF'} / Transparency ${s.plotTransparency?'ON':'OFF'}`, `Plan: ${plan.status}${plan.warnings.length?' / '+plan.warnings.join('; '):''}`]
    }, {
      heading: 'Named',
      lines: Object.keys(plotRoot.named).length ? Object.keys(plotRoot.named) : ['None']
    }, {
      heading: 'Commands',
      lines: ['PAGESETUP PAPER A4|A3|A2', 'PAGESETUP ORIENTATION PORTRAIT|LANDSCAPE', 'PAGESETUP AREA DISPLAY|EXTENTS|WINDOW|LAYOUT', 'PAGESETUP SCALE FIT|1:10', 'PAGESETUP CENTER ON|OFF', 'PAGESETUP OFFSET x y', 'PAGESETUP MARGINS l r t b', 'PAGESETUP NAMED SAVE|APPLY|DELETE name', 'PAGESETUP NAMED RENAME old -> new', 'PLOTWINDOW x1 y1 x2 y2', 'PLOTPLAN', 'PLOT EXECUTE (vector print)', 'PLOT PDF (vector PDF download)', 'PLOT SVG']
    }]);
    return {
      s,
      plan
    }
  }

  function pageCommand(args) {
    const op = U(args[0] || 'INFO');
    if (['INFO', 'LIST', '?'].includes(op)) {
      setupInfo();
      return true
    }
    if (op === 'PAPER') {
      updateCurrent({
        paperSize: U(args[1] || 'A4')
      });
      return true
    }
    if (['ORIENTATION', 'ORIENT'].includes(op)) {
      updateCurrent({
        orientation: U(args[1] || 'PORTRAIT')
      });
      return true
    }
    if (op === 'AREA') {
      updateCurrent({
        plotAreaMode: U(args[1] || 'EXTENTS')
      });
      return true
    }
    if (op === 'SCALE') {
      const v = U(args[1] || 'FIT');
      if (v === 'FIT') updateCurrent({
        fitToPaper: true,
        plotScaleMode: 'FIT'
      });
      else {
        const m = v.match(/^([0-9.]+)[:/]([0-9.]+)$/);
        if (!m) {
          log('PAGESETUP SCALE: use FIT or 1:10');
          return true
        }
        updateCurrent({
          fitToPaper: false,
          plotScaleMode: 'FIXED',
          plotScaleNumerator: +m[1],
          plotScaleDenominator: +m[2]
        })
      }
      return true
    }
    if (op === 'CENTER') {
      updateCurrent({
        centerPlot: !['OFF', '0', 'FALSE'].includes(U(args[1] || 'ON'))
      });
      return true
    }
    if (op === 'OFFSET') {
      updateCurrent({
        centerPlot: false,
        plotOffset: {
          x: finite(args[1], 0),
          y: finite(args[2], 0)
        }
      });
      return true
    }
    if (['MARGIN', 'MARGINS'].includes(op)) {
      if (args.length === 2) updateCurrent({
        margins: finite(args[1], 5)
      });
      else updateCurrent({
        margins: {
          left: finite(args[1], 5),
          right: finite(args[2], 5),
          top: finite(args[3], 5),
          bottom: finite(args[4], 5)
        }
      });
      return true
    }
    if (op === 'DEVICE') {
      updateCurrent({
        device: U(args[1] || 'VIRTUAL_PDF'),
        outputTarget: U(args[2] || 'BROWSER_PRINT')
      });
      return true
    }
    if (op === 'STYLE') {
      updateCurrent({
        plotStyleMode: U(args[1] || 'COLOR')
      });
      return true
    }
    if (op === 'LINEWEIGHT') {
      updateCurrent({
        plotLineweights: !['OFF', '0', 'FALSE'].includes(U(args[1] || 'ON'))
      });
      return true
    }
    if (op === 'TRANSPARENCY') {
      updateCurrent({
        plotTransparency: !['OFF', '0', 'FALSE'].includes(U(args[1] || 'ON'))
      });
      return true
    }
    if (op === 'COPIES') {
      updateCurrent({
        copies: finite(args[1], 1)
      });
      return true
    }
    if (op === 'NAMED') {
      const action = U(args[1]);
      if (action === 'RENAME') {
        const sep = args.findIndex((x, i) => i >= 2 && String(x) === '->'),
          from = sep >= 0 ? args.slice(2, sep).join(' ') : String(args[2] || ''),
          to = sep >= 0 ? args.slice(sep + 1).join(' ') : args.slice(3).join(' ');
        if (!renameNamed(from, to)) log('PAGESETUP NAMED RENAME: not found or target exists');
        return true
      }
      const name = args.slice(2).join(' ');
      if (action === 'SAVE') saveNamed(name);
      else if (action === 'APPLY') {
        if (!applyNamed(name)) log('PAGESETUP NAMED: not found')
      } else if (action === 'DELETE') {
        if (!deleteNamed(name)) log('PAGESETUP NAMED: not found')
      } else log('PAGESETUP NAMED SAVE|APPLY|DELETE name or RENAME old -> new');
      return true
    }
    setupInfo();
    return true
  }

  function qaCore() {
    const rows = [],
      add = (name, pass, detail) => rows.push({
        name,
        pass: !!pass,
        detail
      });
    const saved = {
      hist: R.historyState(),
      root: clone(plotRoot),
      space: S.currentSpace,
      vp: S.viewportEdit
    };
    try {
      R.switchToModelSpace?.();
      S.objects = [R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 100,
          y: 0
        },
        layer: '0'
      })];
      let s = updateCurrent({
        paperSize: 'A4',
        orientation: 'PORTRAIT',
        plotAreaMode: 'EXTENTS',
        fitToPaper: false,
        plotScaleNumerator: 1,
        plotScaleDenominator: 1,
        centerPlot: false,
        plotOffset: {
          x: 0,
          y: 0
        },
        margins: 5
      }, 'Plot QA');
      let p = makePlan(s);
      add('A4 portrait geometry', s.paperWidth === 210 && s.paperHeight === 297, s);
      add('Fixed 1:1 exact 100-unit length', Math.abs(p.used.w - 100) < 1e-9, p.used);
      s = updateCurrent({
        plotScaleNumerator: 1,
        plotScaleDenominator: 2
      }, 'Plot QA');
      p = makePlan(s);
      add('Fixed 1:2 exact scale', Math.abs(p.used.w - 50) < 1e-9, p.used);
      s = updateCurrent({
        plotScaleDenominator: 10
      }, 'Plot QA');
      p = makePlan(s);
      add('Fixed 1:10 exact scale', Math.abs(p.used.w - 10) < 1e-9, p.used);
      s = updateCurrent({
        fitToPaper: true
      }, 'Plot QA');
      p = makePlan(s);
      add('Fit preserves aspect ratio', Math.abs(p.used.w / p.used.h - 100 / 1) < 1e-6 || p.used.h < 1e-6, p.used);
      s = updateCurrent({
        orientation: 'LANDSCAPE'
      }, 'Plot QA');
      add('A4 landscape swaps dimensions', s.paperWidth === 297 && s.paperHeight === 210, s);
      s = updateCurrent({
        paperSize: 'A3'
      }, 'Plot QA');
      add('A3 dimensions supported', s.paperWidth === 420 && s.paperHeight === 297, s);
      s = updateCurrent({
        centerPlot: true,
        fitToPaper: false,
        plotScaleNumerator: 1,
        plotScaleDenominator: 10
      }, 'Plot QA');
      p = makePlan(s);
      add('Center plot derives offset from printable bbox', p.origin.x > s.printableArea.x, p.origin);
      s = updateCurrent({
        centerPlot: false,
        plotOffset: {
          x: 7,
          y: 9
        }
      }, 'Plot QA');
      p = makePlan(s);
      add('Explicit plot offset applied', Math.abs(p.origin.x - (s.printableArea.x + 7)) < 1e-9 && Math.abs(p.origin.y - (s.printableArea.y + 9)) < 1e-9, p.origin);
      setPlotWindow({
        x: -10,
        y: -20
      }, {
        x: 90,
        y: 80
      });
      p = makePlan();
      add('Window plot supports negative coordinates', p.sourceBounds.minx === -10 && p.sourceBounds.miny === -20, p.sourceBounds);
      saveNamed('QA_NAMED');
      add('Named page setup stored document-locally', !!plotRoot.named.QA_NAMED, plotRoot.named.QA_NAMED);
      if (window.__iCAD_LAYOUT_PAPER_SPACE_V01__?.set) {
        window.__iCAD_LAYOUT_PAPER_SPACE_V01__.set(S.layouts.current);
        R.switchToLayoutSpace?.(false);
        s = updateCurrent({
          paperSize: 'A4',
          orientation: 'PORTRAIT',
          plotAreaMode: 'LAYOUT',
          fitToPaper: true,
          centerPlot: true
        }, 'Plot QA');
        p = makePlan(s);
        add('Layout area forces 1:1 / no Fit / no Center', s.fitToPaper === false && s.centerPlot === false && p.scale === 1, s);
        add('Layout page setup is layout-owned', s.targetLayoutId === S.layouts.items[S.layouts.current].layoutId, s.targetLayoutId)
      }
    } catch (e) {
      add('Plot core QA exception', false, e.message)
    } finally {
      try {
        R.restoreHistoryState(saved.hist);
        Object.keys(plotRoot).forEach(k => delete plotRoot[k]);
        Object.assign(plotRoot, saved.root);
        S.currentSpace = saved.space;
        S.viewportEdit = saved.vp;
        R.draw?.()
      } catch (e) {
        console.error('[Plot QA restore]', e)
      }
    }
    const passed = rows.filter(r => r.pass).length;
    return {
      gate: 'PLOT_PAGE_SETUP_CORE_FAST_GATE',
      version: VERSION,
      status: passed === rows.length ? 'PASS' : 'FAIL',
      passed,
      total: rows.length,
      rows
    }
  }
  core.command.register('plot-print-page-setup-v01', ctx => {
    const h = ctx.head,
      a = ctx.args || [];
    if (['PAGESETUP', '-PAGESETUP'].includes(h)) {
      if (U(a[0]) === 'DIALOG') {
        openPlotDialog();
        return core.HANDLED
      }
      pageCommand(a);
      return core.HANDLED
    }
    if (h === 'PLOTWINDOW') {
      if (a.length >= 4) setPlotWindow({
        x: +a[0],
        y: +a[1]
      }, {
        x: +a[2],
        y: +a[3]
      });
      else beginPlotWindow(ensureCurrentSetup(), {
        persist: false,
        resumeDialog: true
      });
      return core.HANDLED
    }
    if (['PLOTPLAN', 'PLOTINFO'].includes(h)) {
      const p = makePlan();
      log(`PLOTPLAN ${p.status}: ${p.setup.paperSize} ${p.setup.orientation} / ${p.setup.plotAreaMode} / scale ${p.scale}`);
      return core.HANDLED
    }
    if (['PLOTPREVIEW', 'PREVIEWPLOT'].includes(h)) {
      showPreview(ensureCurrentSetup());
      return core.HANDLED
    }
    if (['PLOT', 'PRINT'].includes(h)) {
      if (U(a[0]) === 'PREVIEW') showPreview(ensureCurrentSetup());
      else if (U(a[0]) === 'PDF') downloadVectorPdf(ensureCurrentSetup());
      else if (U(a[0]) === 'SVG') downloadVectorSvg(ensureCurrentSetup());
      else if (['EXECUTE', 'PRINT'].includes(U(a[0]))) executeBrowserPrint(ensureCurrentSetup());
      else openPlotDialog();
      return core.HANDLED
    }
    if (['PLOTFASTQA', 'PLOTCOREQA'].includes(h)) {
      const r = qaCore();
      window.__iCAD_PLOT_LAST_FAST_GATE__ = r;
      log(`${r.gate}: ${r.status} ${r.passed}/${r.total}`);
      return core.HANDLED
    }
    if (['PLOTFEATUREQA', 'PLOTQA'].includes(h)) {
      const r = qaFeature();
      window.__iCAD_PLOT_LAST_FEATURE_GATE__ = r;
      log(`${r.gate}: ${r.status} ${r.passed}/${r.total}`);
      return core.HANDLED
    }
    return core.PASS
  }, 3100);
  window.__iCAD_PLOT_PRINT_PAGE_SETUP_V01__ = {
    version: VERSION,
    devices: clone(DEVICE),
    paperSizes: clone(PAPER_MM),
    fixedScales: [...FIXED_SCALES],
    current: () => clone(ensureCurrentSetup()),
    update: updateCurrent,
    named: {
      save: saveNamed,
      apply: applyNamed,
      rename: renameNamed,
      remove: deleteNamed,
      list: () => clone(plotRoot.named)
    },
    setWindow: setPlotWindow,
    beginWindow: beginPlotWindow,
    plan: makePlan,
    prepareOutput,
    prepareVectorOutput,
    preparePdfOutput,
    preparePdfOutputAsync,
    ensureCjkFontPacks,
    cjkFontPackStatus,
    downloadPdf: downloadVectorPdf,
    downloadSvg: downloadVectorSvg,
    executeBrowserPrint,
    vector: {
      createRecorder: createVectorRecorder,
      opsToSvg,
      opsToPdfBytes,
      ensureCjkFontPacks,
      cjkFontPackStatus
    },
    preview: showPreview,
    openDialog: openPlotDialog,
    closeDialog: closeOverlay,
    qaCore,
    qaFeature,
    alignment: {
      PLOT: 'PARTIAL',
      PRINT: 'PARTIAL',
      PAGESETUP: 'PARTIAL',
      PDF_EXPORT: 'VECTOR_BROWSER_AND_DIRECT',
      PHYSICAL_PRINTER_HARDWARE_MARGIN: 'DEFERRED',
      PC3: 'DEFERRED',
      CTB_STB_EDITOR: 'DEFERRED_ADVANCED',
      STB: 'DEFERRED_ADVANCED',
      PUBLISH: 'DEFERRED',
      BATCH_PLOT: 'DEFERRED',
      OUTPUT_VECTOR_PARITY: 'VECTOR_SAME_PLAN_PARTIAL_FONT_GRADIENT_IMAGE',
      VIEW_PLOT_AREA: 'DEFERRED',
      LIMITS: 'PARTIAL',
      VIEWPORT_FRAME_NONPLOT_PARITY: 'PARTIAL'
    }
  };
  ensureCurrentSetup();
  try {
    console.info('[iCAD]', VERSION, 'phase A/B ready · canonical Page Setup + Plot Transform · Master Grid unchanged')
  } catch (_) {
    /* 合理忽略：就緒/狀態訊息輸出失敗不影響功能 */
  }
})();
