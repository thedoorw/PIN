// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADRegisterCommandModule,
  activeEditObjects,
  ctx,
  historyPrepare,
  log,
  pathForObj,
  recipeColor,
  resolveColor,
  scr
} from '../platform/core/core.js';

/* iCAD 3.2 F1 Professional Fill System */
const ICAD_F1_BUILD = 'F1';
const ICAD_F1_VERSION = '1.0.0';

function f1Clamp(v, a = 0, b = 1) {
  v = Number(v);
  return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : a
}

function f1Color(v, fallback = '#FFFFFF') {
  if (v == null) return fallback;
  const s = String(v).trim();
  return recipeColor(s, fallback)
}

function f1NormalizeStops(stops, fallback = ['#FFFFFF', '#000000']) {
  let a = Array.isArray(stops) ? stops : [];
  a = a.map((s, i) => typeof s === 'string' ? {
    offset: a.length <= 1 ? 0 : i / (a.length - 1),
    color: f1Color(s)
  } : {
    offset: f1Clamp(s?.offset ?? s?.position ?? (a.length <= 1 ? 0 : i / (a.length - 1))),
    color: f1Color(s?.color ?? s?.value),
    opacity: f1Clamp(s?.opacity ?? 1)
  }).filter(s => s.color);
  if (a.length < 2) a = fallback.map((c, i) => ({
    offset: i,
    color: c,
    opacity: 1
  }));
  a.sort((x, y) => x.offset - y.offset);
  return a;
}

function f1NormalizeFillSpec(raw, style = {}) {
  if (raw == null || raw === '' || String(raw).toLowerCase() === 'none') return {
    type: 'none',
    opacity: 0
  };
  if (typeof raw === 'string') return {
    type: 'solid',
    color: f1Color(raw),
    opacity: f1Clamp(style.opacity ?? 1)
  };
  const type = String(raw.type || raw.kind || raw.gradient || 'solid').toLowerCase();
  const opacity = f1Clamp(raw.opacity ?? (raw.transparency != null ? 1 - Number(raw.transparency) : style.opacity ?? 1));
  if (type === 'linear' || type === 'gradient' || type === 'linear-gradient') return {
    type: 'linear',
    angle: Number(raw.angle ?? raw.rotation ?? 0) || 0,
    stops: f1NormalizeStops(raw.stops || raw.colors),
    opacity
  };
  if (type === 'radial' || type === 'radial-gradient') return {
    type: 'radial',
    center: raw.center || {
      x: .5,
      y: .5
    },
    radius: Number(raw.radius ?? .5) || .5,
    stops: f1NormalizeStops(raw.stops || raw.colors),
    opacity
  };
  if (type === 'pattern' || type === 'hatch') return {
    type: 'pattern',
    pattern: String(raw.pattern || raw.name || 'ANSI31').toUpperCase(),
    angle: Number(raw.angle ?? 45) || 0,
    scale: Math.max(.001, Number(raw.scale ?? 1) || 1),
    color: f1Color(raw.color || raw.stroke || '#FFFFFF'),
    background: raw.background ? f1Color(raw.background) : null,
    opacity
  };
  return {
    type: 'solid',
    color: f1Color(raw.color || raw.value || raw.fill || '#FFFFFF'),
    opacity
  };
}

function f1HasFill(o) {
  const f = o?.fillStyle;
  return !!(f && f.type !== 'none') || !!o?.fillColor || !!o?.fill || !!o?.gradient || !!o?.hatch
}

function f1FillSpecFromObject(o) {
  if (o?.fillStyle) return f1NormalizeFillSpec(o.fillStyle, {
    opacity: o.opacity
  });
  if (o?.gradient) {
    return f1NormalizeFillSpec({
      type: o.gradientType || 'linear',
      angle: o.gradientAngle || 0,
      center: o.gradientCenter,
      stops: (o.gradientStops || o.gradientColors || ['#FFFFFF', '#000000']).map((x, i, a) => typeof x === 'string' ? {
        offset: i / (a.length - 1),
        color: x
      } : x),
      opacity: o.opacity ?? 1
    });
  }
  if (o?.hatch) return f1NormalizeFillSpec({
    type: 'pattern',
    pattern: o.hatchPattern || 'ANSI31',
    angle: o.hatchAngle || 45,
    scale: o.hatchScale || 1,
    color: o.fillColor || o.color,
    opacity: o.opacity ?? .62
  });
  if (o?.fillColor || o?.fill) return f1NormalizeFillSpec(o.fillColor || o.fill, {
    opacity: o.opacity ?? (o.posterSolid ? 1 : .62)
  });
  return {
    type: 'none',
    opacity: 0
  };
}

function f1BoundsToScreen(b, P) {
  const a = P({
      x: b.minx,
      y: b.miny
    }),
    c = P({
      x: b.maxx,
      y: b.maxy
    });
  return {
    x0: Math.min(a.x, c.x),
    y0: Math.min(a.y, c.y),
    x1: Math.max(a.x, c.x),
    y1: Math.max(a.y, c.y),
    w: Math.abs(c.x - a.x),
    h: Math.abs(c.y - a.y)
  }
}

function f1SetCanvasFill(rc, o, b, P) {
  const fs = f1FillSpecFromObject(o),
    q = f1BoundsToScreen(b, P);
  rc.globalAlpha = f1Clamp(fs.opacity ?? 1);
  if (fs.type === 'solid') {
    rc.fillStyle = resolveColor(fs.color || o.fillColor || o.color || '#FFFFFF', o);
    return fs
  }
  if (fs.type === 'linear') {
    const ang = (Number(fs.angle) || 0) * Math.PI / 180,
      cx = (q.x0 + q.x1) / 2,
      cy = (q.y0 + q.y1) / 2,
      d = Math.max(1, Math.hypot(q.w, q.h) / 2),
      dx = Math.cos(ang) * d,
      dy = -Math.sin(ang) * d,
      g = rc.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    for (const s of f1NormalizeStops(fs.stops)) {
      let col = resolveColor(s.color, o);
      if (s.opacity < 1) {
        const m = String(col).match(/^#([0-9a-f]{6})$/i);
        if (m) {
          const n = parseInt(m[1], 16);
          col = `rgba(${n>>16},${(n>>8)&255},${n&255},${s.opacity})`
        }
      }
      g.addColorStop(f1Clamp(s.offset), col)
    }
    rc.fillStyle = g;
    return fs
  }
  if (fs.type === 'radial') {
    const cc = fs.center || {
        x: .5,
        y: .5
      },
      cx = q.x0 + q.w * f1Clamp(cc.x ?? cc[0] ?? .5),
      cy = q.y0 + q.h * f1Clamp(cc.y ?? cc[1] ?? .5),
      r = Math.max(1, Math.max(q.w, q.h) * Math.abs(Number(fs.radius) || .5)),
      g = rc.createRadialGradient(cx, cy, 0, cx, cy, r);
    for (const s of f1NormalizeStops(fs.stops)) g.addColorStop(f1Clamp(s.offset), resolveColor(s.color, o));
    rc.fillStyle = g;
    return fs
  }
  rc.fillStyle = resolveColor(fs.background || o.fillColor || 'rgba(0,0,0,0)', o);
  return fs
}

function f1DrawPatternFill(o) {
  if (!pathForObj(o)) return false;
  const b = R.bbox(o),
    fs = f1FillSpecFromObject(o),
    a = scr({
      x: b.minx,
      y: b.miny
    }),
    c = scr({
      x: b.maxx,
      y: b.maxy
    }),
    x = Math.min(a.x, c.x) - 20,
    y = Math.min(a.y, c.y) - 20,
    w = Math.abs(c.x - a.x) + 40,
    h = Math.abs(c.y - a.y) + 40;
  ctx.save();
  ctx.clip();
  if (fs.type === 'pattern') {
    if (fs.background) {
      ctx.globalAlpha = f1Clamp(fs.opacity);
      ctx.fillStyle = resolveColor(fs.background, o);
      ctx.fillRect(x, y, w, h)
    }
    ctx.globalAlpha = f1Clamp(fs.opacity);
    ctx.strokeStyle = resolveColor(fs.color || o.color || '#FFFFFF', o);
    ctx.lineWidth = 1;
    const step = Math.max(3, (Number(fs.scale) || 1) * 10),
      ang = (Number(fs.angle) || 0) * Math.PI / 180,
      ux = Math.cos(ang),
      uy = -Math.sin(ang),
      nx = -uy,
      ny = ux,
      diag = Math.hypot(w, h),
      cx = x + w / 2,
      cy = y + h / 2;
    for (let k = -diag; k <= diag; k += step) {
      ctx.beginPath();
      ctx.moveTo(cx + nx * k - ux * diag, cy + ny * k - uy * diag);
      ctx.lineTo(cx + nx * k + ux * diag, cy + ny * k + uy * diag);
      ctx.stroke()
    }
  } else {
    f1SetCanvasFill(ctx, o, b, scr);
    ctx.fillRect(x, y, w, h)
  }
  ctx.restore();
  return true
}
const f1BaseDrawPattern = R.drawPattern;
R.drawPattern = function (o) {
  if (o?.fillStyle || o?.gradient || o?.fillColor || o?.fill) {
    if (f1DrawPatternFill(o)) return
  }
  return f1BaseDrawPattern(o)
};

const f1BaseRecipeEntity = R.recipeEntity;
R.recipeEntity = function (src, ctx) {
  const ent = f1BaseRecipeEntity(src, ctx),
    raw = src.fillStyle ?? src.style?.fillStyle ?? src.style?.fill ?? src.fill;
  if (raw != null && String(raw).toLowerCase() !== 'none') {
    const fs = f1NormalizeFillSpec(raw, src.style || src);
    ent.fillStyle = fs;
    ent.opacity = fs.opacity;
    ent.fill = true;
    ent.posterSolid = fs.opacity >= .999;
    if (fs.type === 'solid') ent.fillColor = fs.color;
    else if (fs.type === 'linear' || fs.type === 'radial') {
      ent.gradient = true;
      ent.gradientType = fs.type;
      ent.gradientAngle = fs.angle || 0;
      ent.gradientStops = fs.stops;
      ent.gradientCenter = fs.center;
      ent.gradientRadius = fs.radius
    } else if (fs.type === 'pattern') {
      ent.hatch = true;
      ent.hatchPattern = fs.pattern;
      ent.hatchAngle = fs.angle;
      ent.hatchScale = fs.scale;
      ent.fillColor = fs.color
    }
  }
  return ent
};

const f1BaseAdNormalize = R.icadAd1Normalize;
R.icadAd1Normalize = function (input, options = {}) {
  const src = G.icadAdClone(input || {}),
    specs = new Map(),
    styles = new Map((src.styles || []).map(s => [String(s.id || s.name), s]));
  const list = src.entities || src.objects || [];
  for (const o of list) {
    const id = String(o.stableId || o.id || o.sourceId || ''),
      st = styles.get(String(o.styleId || o.style?.styleId || '')) || {},
      raw = o.fillStyle ?? o.style?.fillStyle ?? o.style?.fill ?? o.fill ?? st.fillStyle ?? st.fill;
    if (id && raw != null) {
      const fs = f1NormalizeFillSpec(raw, {
        ...(st || {}),
        ...(o.style || {})
      });
      specs.set(id, fs);
      o.fillStyle = fs;
      o.style = {
        ...(st || {}),
        ...(o.style || {})
      };
      o.style.fill = fs.type === 'solid' ? fs.color : 'none';
    }
  }
  // src is already a private clone of the caller's input; tell the
  // AD1/base normalize layers not to clone it (and every object) again.
  const out = f1BaseAdNormalize(src, {
    ...options,
    __icadAdPrivateClone: true
  });
  for (const o of out.objects || []) {
    const fs = specs.get(String(o.id || o.stableId));
    if (fs) o.fillStyle = fs;
    if (o.fillStyle?.type === 'none') {
      // A second normalize pass over this output -- which import used
      // to run -- re-derives the spec from the {type:'none'} object,
      // which f1NormalizeFillSpec reads as solid #FFFFFF/opacity 0.
      // Replicate that here so one pass produces exactly what the
      // second pass produced (quirk preserved, not fixed: opacity 0).
      const st = styles.get(String(o.styleId || o.style?.styleId || '')) || {},
        flipped = f1NormalizeFillSpec(o.fillStyle, {
          ...(st || {}),
          ...(o.style || {})
        });
      o.fillStyle = flipped;
      if (o.style) o.style.fill = flipped.color
    } else if (!o.fillStyle && o.style?.fill != null) {
      // Objects with no fill info anywhere got no spec above, but the
      // base normalize defaults style.fill ('none'). The old second
      // pass would derive a spec from that defaulted style.fill;
      // derive it here instead, so import no longer re-normalizes
      // (see 028 preflight __icadAdPreNormalized).
      const st = styles.get(String(o.styleId || o.style?.styleId || '')) || {},
        derived = f1NormalizeFillSpec(o.style.fill, {
          ...(st || {}),
          ...(o.style || {})
        });
      o.fillStyle = derived;
      o.style.fill = derived.type === 'solid' ? derived.color : 'none'
    }
  }
  out.metadata = {
    ...(out.metadata || {}),
    f1FillSystem: true
  };
  return out
};
R.icadAdNormalize = R.icadAd1Normalize;

const f1BaseAdPreflight = R.icadAd1Preflight;
R.icadAd1Preflight = function (input, options = {}) {
  const r = f1BaseAdPreflight(input, options);
  for (const o of r.normalized?.objects || []) {
    if (o.fillStyle) {
      const fs = f1NormalizeFillSpec(o.fillStyle);
      if (['linear', 'radial'].includes(fs.type)) {
        if (!Array.isArray(fs.stops) || fs.stops.length < 2) {
          r.issues.push(G.icadAd1Issue(o.id, o.type, 'Gradient requires at least two stops', 'Rejected', r.strict));
          r.errors.push(`${o.id}: Gradient requires at least two stops`);
          r.ok = false;
          r.status = 'Rejected'
        }
      }
    }
  }
  return r
};
R.icadAdPreflight = R.icadAd1Preflight;

const f1BaseAdImport = R.icadAd1Import;
R.icadAd1Import = function (input, options = {}) {
  return f1BaseAdImport(input, options)
};
R.icadAdImport = R.icadAd1Import;

R.v300ApplyGradient = function (c1, c2, angle = 0, type = 'linear') {
  const arr = activeEditObjects(),
    ids = [...S.selected].filter(i => arr[i]);
  historyPrepare('F1 Gradient Apply');
  let n = 0;
  for (const i of ids) {
    const o = arr[i];
    if (!G.v300IsClosed(o)) continue;
    const fs = f1NormalizeFillSpec({
      type: String(type).toLowerCase() === 'radial' ? 'radial' : 'linear',
      angle: Number(angle) || 0,
      stops: [{
        offset: 0,
        color: c1 || '#FFFFFF'
      }, {
        offset: 1,
        color: c2 || '#000000'
      }],
      opacity: 1
    });
    o.fillStyle = fs;
    o.gradient = true;
    o.gradientType = fs.type;
    o.gradientColors = fs.stops.map(s => s.color);
    o.gradientStops = fs.stops;
    o.gradientAngle = fs.angle || 0;
    o.hatch = false;
    o.fill = true;
    o.posterSolid = true;
    n++
  }
  R.historyCommit();
  R.draw();
  log(`GRADIENTAPPLY F1 ${String(type).toUpperCase()}: ${n}`);
  return n
};

function f1ApplySolid(color = S.state.fill || S.state.color, opacity = 1) {
  const arr = activeEditObjects(),
    ids = [...S.selected].filter(i => arr[i]);
  historyPrepare('F1 Solid Fill');
  let n = 0;
  for (const i of ids) {
    const o = arr[i];
    if (!G.v300IsClosed(o)) continue;
    const fs = f1NormalizeFillSpec({
      type: 'solid',
      color,
      opacity
    });
    o.fillStyle = fs;
    o.fillColor = fs.color;
    o.fill = true;
    o.posterSolid = fs.opacity >= .999;
    o.opacity = fs.opacity;
    o.gradient = false;
    o.hatch = false;
    n++
  }
  R.historyCommit();
  R.draw();
  log(`SOLIDFILL F1: ${n}`);
  return n
}

/** @param {any} percent */
function f1SetTransparency(percent = 0) {
  const p = f1Clamp(Number(percent) / 100),
    arr = activeEditObjects();
  historyPrepare('F1 Transparency');
  let n = 0;
  for (const i of S.selected) {
    const o = arr[i];
    if (!o || R.isObjectLocked(o)) continue;
    const fs = f1FillSpecFromObject(o);
    if (fs.type === 'none') continue;
    fs.opacity = 1 - p;
    o.fillStyle = fs;
    o.opacity = fs.opacity;
    o.posterSolid = fs.opacity >= .999;
    n++
  }
  R.historyCommit();
  R.draw();
  log(`FILLTRANSPARENCY ${percent}%: ${n}`);
  return n
}
const f1CopyPropsBase = R.copyProps;
R.copyProps = function (src, tgt) {
  f1CopyPropsBase(src, tgt);
  if (src?.fillStyle) tgt.fillStyle = G.icadAdClone(src.fillStyle);
  if (src?.gradientStops) tgt.gradientStops = G.icadAdClone(src.gradientStops);
  if (src?.gradientType) tgt.gradientType = src.gradientType;
  if (Number.isFinite(src?.opacity)) tgt.opacity = src.opacity
};
__iCADRegisterCommandModule('f1CmdBase', function (raw) {
  const text = String(raw || '').trim(),
    a = text.split(/\s+/),
    h = (a[0] || '').toUpperCase();
  if (h === 'SOLIDFILL') {
    f1ApplySolid(a[1] || S.state.fill || S.state.color, a[2] == null ? 1 : Number(a[2]));
    return
  }
  if (h === 'GRADIENTAPPLY') {
    R.v300ApplyGradient(a[1], a[2], a[3], a[4] || 'linear');
    return
  }
  if (h === 'RADIALFILL') {
    R.v300ApplyGradient(a[1], a[2], 0, 'radial');
    return
  }
  if (h === 'FILLTRANSPARENCY') {
    f1SetTransparency(a[1] || 0);
    return
  }
  return __ICAD_CMD_PASS;
});

async function f1Regression() {
  const snap = G.icadAdSnapshot(),
    cases = [],
    add = (name, pass, detail = {}) => cases.push({
      name,
      pass: !!pass,
      ...detail
    });
  try {
    S.objects = [];
    S.selected.clear();
    S.undoStack = [];
    S.redoStack = [];
    S.historyPending = null;
    const recipe = {
      recipeVersion: '1.0',
      documentId: 'f1-qa',
      mode: 'replace',
      units: 'mm',
      canvas: {
        coordinateSpace: 'absolute',
        width: 240,
        height: 160
      },
      layers: [{
        name: 'FILL',
        color: '#FFFFFF'
      }],
      entities: [{
          stableId: 'solid',
          type: 'rectangle',
          layer: 'FILL',
          x: 10,
          y: 10,
          width: 60,
          height: 50,
          style: {
            stroke: '#FFFFFF',
            fill: '#E84A5F',
            opacity: 1
          }
        },
        {
          stableId: 'linear',
          type: 'circle',
          layer: 'FILL',
          center: [120, 40],
          radius: 30,
          style: {
            stroke: '#FFFFFF',
            fill: {
              type: 'linear',
              angle: 30,
              stops: [{
                offset: 0,
                color: '#00A8E8'
              }, {
                offset: .5,
                color: '#F9C80E'
              }, {
                offset: 1,
                color: '#F86624'
              }]
            }
          }
        },
        {
          stableId: 'radial',
          type: 'polygon',
          layer: 'FILL',
          points: [
            [165, 10],
            [225, 10],
            [225, 70],
            [165, 70]
          ],
          closed: true,
          style: {
            stroke: '#FFFFFF',
            fill: {
              type: 'radial',
              center: {
                x: .5,
                y: .5
              },
              radius: .7,
              stops: [{
                offset: 0,
                color: '#FFFFFF'
              }, {
                offset: 1,
                color: '#6A4C93'
              }],
              opacity: .85
            }
          }
        },
        {
          stableId: 'pattern',
          type: 'rectangle',
          layer: 'FILL',
          x: 10,
          y: 90,
          width: 80,
          height: 50,
          style: {
            stroke: '#FFFFFF',
            fill: {
              type: 'pattern',
              pattern: 'ANSI31',
              angle: 45,
              scale: 1,
              color: '#7BDFF2',
              background: '#102A43',
              opacity: .9
            }
          }
        }
      ],
      deleteIds: [],
      documentScope: 'document',
      metadata: {
        producer: 'F1-QA'
      }
    };
    const pre = R.icadAd1Preflight(recipe);
    add('F1 Recipe preflight', pre.ok && pre.normalized.objects.length === 4, {
      status: pre.status
    });
    const r = R.icadAd1Import(recipe, {
      mode: 'REPLACE',
      zoom: false
    });
    add('F1 native entity import', r.status === 'OK' && S.objects.length === 4, {
      report: r
    });
    add('Solid HEX mapping', S.objects.find(o => o.sourceRecipeId === 'solid')?.fillColor === '#E84A5F');
    const gl = S.objects.find(o => o.sourceRecipeId === 'linear');
    add('Linear multi-stop mapping', gl?.fillStyle?.type === 'linear' && gl.fillStyle.stops.length === 3);
    const gr = S.objects.find(o => o.sourceRecipeId === 'radial');
    add('Radial opacity mapping', gr?.fillStyle?.type === 'radial' && Math.abs(gr.fillStyle.opacity - .85) < 1e-9);
    const hp = S.objects.find(o => o.sourceRecipeId === 'pattern');
    add('Pattern mapping', hp?.fillStyle?.type === 'pattern' && hp.hatchPattern === 'ANSI31');
    const payload = JSON.stringify(R.drawingPayload());
    R.loadDraftJSONText(payload);
    add('SAVE/OPEN preserves fill', S.objects.every(o => o.fillStyle && o.sourceRecipeId));
    const before = JSON.stringify(S.objects.map(o => o.fillStyle));
    R.cadUndo();
    R.cadRedo();
    add('Undo/Redo fill transaction', JSON.stringify(S.objects.map(o => o.fillStyle)) === before);
    const dxf = R.v300DxfExportString();
    add('DXF metadata preserves F1', dxf.includes('ICAD_C1_META:') && dxf.length > 100);
    add('UI lock preserved', Math.round(document.getElementById('leftTools').getBoundingClientRect().width) === 57 && Math.round(document.getElementById('rightTools').getBoundingClientRect().width) === 57 && Math.round(document.querySelector('.tool').getBoundingClientRect().width) === 21);
  } catch (e) {
    add('Unhandled F1 exception', false, {
      error: e.message
    })
  } finally {
    G.icadAdRestore(snap)
  }
  const report = {
    app: 'iCAD',
    build: 'F1',
    module: 'Professional Fill System',
    status: cases.every(c => c.pass) ? 'PASS' : 'PARTIAL_PASS',
    passed: cases.filter(c => c.pass).length,
    total: cases.length,
    cases,
    timestamp: G.icadAdNow()
  };
  window.__iCAD_F1_LAST_REPORT__ = report;
  return report
}
Object.assign(G.iCADAutoDrawingSDK, {
  version: '1.2.0',
  build: 'F1',
  normalize: R.icadAd1Normalize,
  preflight: R.icadAd1Preflight,
  importRecipe: R.icadAd1Import,
  runFillRegression: f1Regression
});
Object.assign(G.iCADAutoDrawingSDK.capabilities, {
  solidFill: true,
  gradientFill: ['linear', 'radial'],
  gradientStops: true,
  fillOpacity: true,
  patternFill: true,
  fillStyleSchema: true
});
window.__iCAD_F1__ = {
  version: ICAD_F1_VERSION,
  normalizeFill: f1NormalizeFillSpec,
  applySolid: f1ApplySolid,
  applyGradient: R.v300ApplyGradient,
  setTransparency: f1SetTransparency,
  runRegression: f1Regression
};
if (!document.title.startsWith('iCAD 3.2 | F1 Professional Fill System')) document.title = 'iCAD 3.2 | F1 Professional Fill System | ' + document.title;
log('iCAD F1 Professional Fill System v1.0 ready');
if (new URLSearchParams(location.search).get('f1qa') === '1') setTimeout(async () => {
  const pre = document.createElement('pre');
  pre.id = 'icad-f1-report';
  pre.style.cssText = 'position:fixed;z-index:2147483647;inset:8px;background:#111;color:#9f9;padding:12px;overflow:auto;white-space:pre-wrap';
  pre.textContent = JSON.stringify(await f1Regression(), null, 2);
  document.body.appendChild(pre)
}, 1200);
G.f1HasFill = f1HasFill;
G.f1NormalizeFillSpec = f1NormalizeFillSpec;
G.f1SetCanvasFill = f1SetCanvasFill;
export {
  ICAD_F1_BUILD,
  ICAD_F1_VERSION,
  f1ApplySolid,
  f1BaseAdImport,
  f1BaseAdNormalize,
  f1BaseAdPreflight,
  f1BaseDrawPattern,
  f1BaseRecipeEntity,
  f1BoundsToScreen,
  f1Clamp,
  f1Color,
  f1CopyPropsBase,
  f1DrawPatternFill,
  f1FillSpecFromObject,
  f1HasFill,
  f1NormalizeFillSpec,
  f1NormalizeStops,
  f1Regression,
  f1SetCanvasFill,
  f1SetTransparency
};
