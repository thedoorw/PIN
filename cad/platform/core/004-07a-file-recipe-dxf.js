// Split part of 004-07-file-recipe.js (health close-out, statement order preserved).
import {
  cadFile,
  canvas,
  geometryTolerance,
  historyPrepare,
  paperSizes,
  recipeFile,
  rememberSelection
} from './004-01-state-history-grammar-data.js';
import {
  dist,
  lineTypeDash,
  log,
  objectColor
} from './004-02-grammar-shell-mode.js';
import {
  arcData
} from './004-03-dxf-command-kernel.js';
import {
  downloadText
} from './004-06-poster-production.js';
import {
  FR
} from './004-07-context.js';
import {
  C,
  R,
  S
} from './state.js';

C.startRecipeRepair = startRecipeRepair;
C.exportNormalizedLastRecipe = exportNormalizedLastRecipe;
C.ensureRecipeLayer = ensureRecipeLayer;
R.recipeEntity = recipeEntity;
C.startRecipeImport = startRecipeImport;
C.startRecipePreflight = startRecipePreflight;
C.autoGeometryOptimize = autoGeometryOptimize;
C.startAutoDrawImport = startAutoDrawImport;
C.autoDrawQaPanel = autoDrawQaPanel;
C.exportPosterRecipe = exportPosterRecipe;
C.selectRecipeSource = selectRecipeSource;
C.clearRecipeObjects = clearRecipeObjects;
C.recipeQaPanel = recipeQaPanel;
C.recipeInfoPanel = recipeInfoPanel;
C.recipeMapPanel = recipeMapPanel;
C.recipeIssuesPanel = recipeIssuesPanel;
R.exportPNG = exportPNG;
C.svgEsc = svgEsc;
C.exportSVG = exportSVG;
R.dxfLayer = dxfLayer;
R.exportDXF = exportDXF;
// ===== platform/core/004-07-file-recipe.js =====
cadFile?.addEventListener('change', e => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = ev => R.loadDraftJSONText(String(ev.target.result || ''));
  reader.readAsText(f);
});
export const POSTER_RECIPE_SCHEMA_VERSION = '0.2';
S.pendingRecipeImportMode = 'APPEND';
S.pendingRecipeAction = 'IMPORT';
S.lastRecipePreflight = {
  status: 'NONE',
  name: '',
  schemaVersion: '',
  objects: 0,
  typeCounts: {},
  duplicateIds: [],
  missingIds: [],
  unsupportedTypes: [],
  warnings: [],
  errors: [],
  timestamp: ''
};
S.lastRecipeData = null;
S.lastRecipeImport = {
  status: 'NONE',
  name: '',
  mode: 'APPEND',
  schemaVersion: '',
  imported: 0,
  updated: 0,
  replaced: 0,
  skipped: 0,
  warnings: [],
  errors: [],
  objectIds: [],
  timestamp: '',
  canvas: null
};
S.lastRecipeRepair = {
  status: 'NONE',
  name: '',
  fixedIds: 0,
  fixedDuplicates: 0,
  fixedTypes: 0,
  fixedGeometry: 0,
  warnings: [],
  timestamp: '',
  data: null
};
export const RECIPE_TYPE_ALIASES = {
  box: 'rectangle',
  square: 'rectangle',
  disc: 'circle',
  oval: 'ellipse',
  segment: 'line',
  bar: 'thick_bar',
  path: 'polyline',
  poly: 'polygon',
  label: 'text',
  paragraph: 'mtext',
  dot: 'point'
};
export function recipeStableId(raw, i, used) {
  let id = String(raw?.id || '').trim();
  if (!id) id = 'obj_' + String(i + 1).padStart(4, '0');
  let base = id,
    n = 2;
  while (used.has(id)) id = base + '_' + n++;
  used.add(id);
  return id
}
export function normalizeRecipePointValue(p) {
  if (Array.isArray(p)) return {
    x: recipeNum(p[0]),
    y: recipeNum(p[1])
  };
  return {
    x: recipeNum(p?.x),
    y: recipeNum(p?.y)
  }
}
export function normalizeRecipeObject(raw, i, used, stats) {
  const o = JSON.parse(JSON.stringify(raw || {}));
  let type = String(o.type || o.kind || '').toLowerCase();
  if (RECIPE_TYPE_ALIASES[type]) {
    type = RECIPE_TYPE_ALIASES[type];
    stats.fixedTypes++
  }
  o.type = type || 'point';
  delete o.kind;
  const oldId = String(o.id || '').trim();
  o.id = recipeStableId(o, i, used);
  if (!oldId) stats.fixedIds++;
  else if (o.id !== oldId) stats.fixedDuplicates++;
  o.zIndex = recipeNum(o.zIndex ?? o.z ?? i, i);
  delete o.z;
  o.visible = o.visible !== false;
  o.locked = !!o.locked;
  o.style = o.style && typeof o.style === 'object' ? o.style : {};
  if (o.stroke != null && o.style.stroke == null) o.style.stroke = o.stroke;
  if (o.fill != null && o.style.fill == null) o.style.fill = o.fill;
  if (o.strokeWidth != null && o.style.strokeWidth == null) o.style.strokeWidth = o.strokeWidth;
  if (o.opacity != null && o.style.opacity == null) o.style.opacity = o.opacity;
  o.style.stroke = recipeColor(o.style.stroke, 'BYLAYER');
  o.style.fill = recipeColor(o.style.fill, 'none');
  o.style.strokeWidth = Math.max(.01, recipeNum(o.style.strokeWidth, 1));
  o.style.opacity = Math.max(0, Math.min(1, recipeNum(o.style.opacity, 1)));
  o.layer = String(o.layer || 'RECIPE');
  if (type === 'rectangle' || type === 'rect') {
    let x = recipeNum(o.x ?? o.left),
      y = recipeNum(o.y ?? o.top),
      w = recipeNum(o.width ?? o.w),
      h = recipeNum(o.height ?? o.h);
    if (w < 0) {
      x += w;
      w = Math.abs(w);
      stats.fixedGeometry++
    }
    if (h < 0) {
      y += h;
      h = Math.abs(h);
      stats.fixedGeometry++
    }
    o.type = 'rectangle';
    o.x = x;
    o.y = y;
    o.width = w;
    o.height = h
  } else if (type === 'circle') {
    o.center = normalizeRecipePointValue(o.center || o.c || {
      x: o.cx ?? o.x,
      y: o.cy ?? o.y
    });
    o.radius = Math.abs(recipeNum(o.radius ?? o.r));
    if (recipeNum(o.radius ?? o.r) < 0) stats.fixedGeometry++
  } else if (type === 'ellipse') {
    o.center = normalizeRecipePointValue(o.center || o.c || {
      x: o.cx ?? o.x,
      y: o.cy ?? o.y
    });
    o.rx = Math.abs(recipeNum(o.rx ?? (o.width ?? o.w) / 2));
    o.ry = Math.abs(recipeNum(o.ry ?? (o.height ?? o.h) / 2))
  } else if (type === 'line' || type === 'thick_bar') {
    o.a = normalizeRecipePointValue(o.a || o.start || {
      x: o.x1,
      y: o.y1
    });
    o.b = normalizeRecipePointValue(o.b || o.end || {
      x: o.x2,
      y: o.y2
    })
  } else if (['polyline', 'pline', 'polygon'].includes(type)) {
    o.type = type === 'pline' ? 'polyline' : type;
    o.points = (o.points || o.pts || []).map(normalizeRecipePointValue);
    o.closed = o.type === 'polygon' || !!o.closed
  } else if (type === 'arc') {
    if (o.center || o.c || o.radius != null || o.r != null) {
      o.center = normalizeRecipePointValue(o.center || o.c);
      o.radius = Math.abs(recipeNum(o.radius ?? o.r));
      o.startAngle = recipeNum(o.startAngle ?? o.start, 0);
      o.endAngle = recipeNum(o.endAngle ?? o.end, 90)
    } else {
      o.a = normalizeRecipePointValue(o.a || o.start);
      o.m = normalizeRecipePointValue(o.m || o.mid);
      o.b = normalizeRecipePointValue(o.b || o.end)
    }
  } else if (type === 'text' || type === 'mtext') {
    o.position = normalizeRecipePointValue(o.position || o.p || {
      x: o.x,
      y: o.y
    });
    o.text = String(o.text ?? o.value ?? '');
    o.fontSize = Math.max(.01, recipeNum(o.fontSize ?? o.size, 12))
  } else if (type === 'point') {
    o.position = normalizeRecipePointValue(o.position || o.p || o)
  }
  return o
}
export function normalizePosterRecipeData(data, name = 'poster_recipe.json') {
  const check = validatePosterRecipe(data),
    flat = check.objects || [],
    used = new Set(),
    stats = {
      fixedIds: 0,
      fixedDuplicates: 0,
      fixedTypes: 0,
      fixedGeometry: 0
    };
  const objects = flat.map((o, i) => normalizeRecipeObject(o, i, used, stats));
  const c = data?.canvas || {};
  const normalized = {
    schemaVersion: POSTER_RECIPE_SCHEMA_VERSION,
    metadata: {
      ...(data?.metadata || {}),
      normalizedBy: 'iCAD V1.30',
      normalizedAt: new Date().toISOString(),
      sourceFile: name
    },
    canvas: {
      coordinateSpace: String(c.coordinateSpace || c.coordinates || 'absolute').toLowerCase(),
      size: String(c.size || S.paper.name || 'A4').toUpperCase(),
      width: Math.abs(recipeNum(c.width, S.paper.w)),
      height: Math.abs(recipeNum(c.height, S.paper.h)),
      orientation: String(c.orientation || S.paper.orientation || 'PORTRAIT').toUpperCase(),
      background: recipeColor(c.background, S.paper.bg)
    },
    layers: Array.isArray(data?.layers) ? data.layers.map(l => ({
      name: String(l.name || l.id || 'RECIPE'),
      color: recipeColor(l.color, '#ffffff'),
      visible: l.visible !== false,
      locked: !!l.locked
    })) : [],
    objects
  };
  return {
    data: normalized,
    stats,
    warnings: check.warnings || []
  }
}
export function repairRecipeObject(data, name = 'poster_recipe.json') {
  const r = normalizePosterRecipeData(data, name);
  S.lastRecipeData = r.data;
  S.lastRecipeRepair = {
    status: 'READY',
    name,
    fixedIds: r.stats.fixedIds,
    fixedDuplicates: r.stats.fixedDuplicates,
    fixedTypes: r.stats.fixedTypes,
    fixedGeometry: r.stats.fixedGeometry,
    warnings: r.warnings,
    timestamp: new Date().toISOString(),
    data: r.data
  };
  downloadText(name.replace(/\.json$/i, '') + '_normalized_v0.2.json', JSON.stringify(r.data, null, 2), 'application/json'); // was downloadJSON (never defined)
  recipeRepairPanel();
  log('REPAIRRECIPE: normalized ' + r.data.objects.length + ' object(s)');
  return true
}

function startRecipeRepair() {
  if (!recipeFile) {
    log('REPAIRRECIPE: file input unavailable');
    return
  }
  S.pendingRecipeAction = 'REPAIR';
  recipeFile.value = '';
  recipeFile.click();
  log('REPAIRRECIPE: choose Poster Recipe JSON')
}

function exportNormalizedLastRecipe() {
  if (!S.lastRecipeData) {
    log('NORMALIZERECIPE: no recipe loaded');
    return
  }
  repairRecipeObject(S.lastRecipeData, 'last_recipe.json')
}
export function recipeRepairPanel() {
  const r = S.lastRecipeRepair;
  C.showHelpPanel('Poster Recipe Normalize / Repair', [{
    heading: 'Result',
    lines: [`Status: ${r.status}`, `File: ${r.name||'none'}`, `Generated IDs: ${r.fixedIds}`, `Renamed duplicate IDs: ${r.fixedDuplicates}`, `Mapped type aliases: ${r.fixedTypes}`, `Geometry repairs: ${r.fixedGeometry}`]
  }, {
    heading: 'Warnings',
    lines: r.warnings?.length ? r.warnings : ['None']
  }, {
    heading: 'Output',
    lines: ['A normalized Schema v0.2 JSON was downloaded.', 'The original file is never modified.', 'Use `IMPORTRECIPE UPDATE` after reviewing stable IDs.']
  }])
}
export function recipeNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback
}
export function recipeColor(v, fallback = 'BYLAYER') {
  if (v == null || v === '') return fallback;
  const s = String(v).trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(s) || /^rgba?\(/i.test(s) || s.toUpperCase() === 'BYLAYER' || s.toLowerCase() === 'none') return s;
  return fallback
}
export function recipePoint(p, ctx) {
  if (Array.isArray(p)) p = {
    x: p[0],
    y: p[1]
  };
  p = p || {};
  let x = recipeNum(p.x),
    y = recipeNum(p.y);
  if (ctx.normalized) {
    x *= ctx.w;
    y *= ctx.h
  }
  return {
    x: ctx.ox + x,
    y: ctx.oy + y
  }
}
export function recipeSize(v, total, normalized) {
  const n = recipeNum(v);
  return normalized ? n * total : n
}
export function rotatePt(p, c, a) {
  const cs = Math.cos(a),
    sn = Math.sin(a),
    dx = p.x - c.x,
    dy = p.y - c.y;
  return {
    x: c.x + dx * cs - dy * sn,
    y: c.y + dx * sn + dy * cs
  }
}
export function recipeStyle(src, base = {}) {
  const st = src.style || src;
  return {
    ...base,
    color: recipeColor(st.stroke ?? src.stroke ?? base.color, 'BYLAYER'),
    fill: recipeColor(st.fill ?? src.fill ?? base.fill, 'none'),
    lw: Math.max(.01, recipeNum(st.strokeWidth ?? src.strokeWidth ?? base.lw, 1)),
    linetype: String(st.linetype ?? src.linetype ?? base.linetype ?? 'BYLAYER'),
    opacity: Math.max(0, Math.min(1, recipeNum(st.opacity ?? src.opacity ?? base.opacity, 1))),
    layer: String(src.layer || base.layer || 'RECIPE'),
    groupId: src.groupId || src.group || base.groupId || '',
    sourceRecipeId: String(src.id || base.sourceRecipeId || '')
  };
}
export function ensureRecipeLayer(name, color = '#ffffff') {
  const key = String(name || 'RECIPE').trim() || 'RECIPE';
  if (!S.layers.items[key]) S.layers.items[key] = {
    name: key,
    color: recipeColor(color, '#ffffff'),
    visible: true,
    locked: false
  };
  return key
}
export function recipeArcFromCenter(src, ctx, style) {
  const c = recipePoint(src.center || src.c, ctx),
    r = recipeSize(src.radius ?? src.r, Math.min(ctx.w, ctx.h), ctx.normalized);
  let a0 = recipeNum(src.startAngleDeg ?? src.startAngle ?? src.start ?? 0),
    a1 = recipeNum(src.endAngleDeg ?? src.endAngle ?? src.end ?? 90);
  const unit = String(src.angleUnit || src.angleUnits || ((src.startAngleDeg != null || src.endAngleDeg != null) ? 'deg' : 'auto')).toLowerCase();
  if (unit === 'deg' || (unit === 'auto' && (Math.abs(a0) > Math.PI * 2 + 0.01 || Math.abs(a1) > Math.PI * 2 + 0.01))) {
    a0 *= Math.PI / 180;
    a1 *= Math.PI / 180
  }
  const ccw = src.ccw != null ? src.ccw !== false : (src.clockwiseScreen != null ? src.clockwiseScreen !== false : true);
  let sweep = a1 - a0;
  if (ccw && sweep < 0) sweep += Math.PI * 2;
  if (!ccw && sweep > 0) sweep -= Math.PI * 2;
  const am = a0 + sweep / 2;
  return R.applyDefaults({
    ...style,
    type: 'arc',
    a: {
      x: c.x + r * Math.cos(a0),
      y: c.y + r * Math.sin(a0)
    },
    m: {
      x: c.x + r * Math.cos(am),
      y: c.y + r * Math.sin(am)
    },
    b: {
      x: c.x + r * Math.cos(a1),
      y: c.y + r * Math.sin(a1)
    }
  })
}

function recipeEntity(src, ctx) {
  const type = String(src.type || src.kind || '').toLowerCase();
  const style = recipeStyle(src);
  style.layer = ensureRecipeLayer(style.layer, src.layerColor || src.stroke || '#ffffff');
  const rot = recipeNum(src.rotation, 0) * Math.PI / 180;
  if (type === 'line' || type === 'thick_bar') {
    let a = recipePoint(src.a || src.start || {
        x: src.x1,
        y: src.y1
      }, ctx),
      b = recipePoint(src.b || src.end || {
        x: src.x2,
        y: src.y2
      }, ctx);
    return R.applyDefaults({
      ...style,
      type: 'line',
      a,
      b,
      lw: type === 'thick_bar' ? Math.max(style.lw, recipeSize(src.width ?? src.thickness ?? .02, Math.min(ctx.w, ctx.h), ctx.normalized)) : style.lw
    })
  }
  if (type === 'rectangle' || type === 'rect') {
    const x = recipePoint({
        x: src.x ?? src.left ?? 0,
        y: src.y ?? src.top ?? 0
      }, ctx),
      w = recipeSize(src.width ?? src.w, ctx.w, ctx.normalized),
      h = recipeSize(src.height ?? src.h, ctx.h, ctx.normalized),
      c = {
        x: x.x + w / 2,
        y: x.y + h / 2
      };
    if (rot) {
      const pts = [{
        x: x.x,
        y: x.y
      }, {
        x: x.x + w,
        y: x.y
      }, {
        x: x.x + w,
        y: x.y + h
      }, {
        x: x.x,
        y: x.y + h
      }].map(p => rotatePt(p, c, rot));
      return R.applyDefaults({
        ...style,
        type: 'polygon',
        pts,
        closed: true
      })
    }
    return R.applyDefaults({
      ...style,
      type: 'rect',
      a: x,
      b: {
        x: x.x + w,
        y: x.y + h
      }
    })
  }
  if (type === 'circle') {
    const c = recipePoint(src.center || src.c || {
        x: src.cx ?? src.x,
        y: src.cy ?? src.y
      }, ctx),
      r = recipeSize(src.radius ?? src.r, Math.min(ctx.w, ctx.h), ctx.normalized);
    return R.applyDefaults({
      ...style,
      type: 'circle',
      c,
      r: Math.abs(r)
    })
  }
  if (type === 'ellipse') {
    const c = recipePoint(src.center || src.c || {
        x: src.cx ?? src.x,
        y: src.cy ?? src.y
      }, ctx),
      rx = Math.abs(recipeSize(src.rx ?? (src.width ?? src.w) / 2, ctx.w, ctx.normalized)),
      ry = Math.abs(recipeSize(src.ry ?? (src.height ?? src.h) / 2, ctx.h, ctx.normalized));
    if (rot) {
      const pts = [];
      for (let i = 0; i < 48; i++) {
        const a = i / 48 * Math.PI * 2;
        pts.push(rotatePt({
          x: c.x + rx * Math.cos(a),
          y: c.y + ry * Math.sin(a)
        }, c, rot))
      }
      return R.applyDefaults({
        ...style,
        type: 'polygon',
        pts,
        closed: true
      })
    }
    return R.applyDefaults({
      ...style,
      type: 'ellipse',
      c,
      rx,
      ry
    })
  }
  if (type === 'polyline' || type === 'pline' || type === 'polygon') {
    const pts = (src.points || src.pts || []).map(p => recipePoint(p, ctx));
    return R.applyDefaults({
      ...style,
      type: type === 'polygon' ? 'polygon' : 'pline',
      pts,
      closed: type === 'polygon' || !!src.closed
    })
  }
  if (type === 'arc') {
    if (src.center || src.c || src.radius != null || src.r != null) return recipeArcFromCenter(src, ctx, style);
    return R.applyDefaults({
      ...style,
      type: 'arc',
      a: recipePoint(src.a || src.start, ctx),
      m: recipePoint(src.m || src.mid, ctx),
      b: recipePoint(src.b || src.end, ctx)
    })
  }
  if (type === 'spline') {
    const sourcePoints = src.points || src.pts || [src.p0, src.p1, src.p2, src.p3].filter(Boolean);
    const pts = (sourcePoints || []).map(p => recipePoint(p, ctx));
    return R.applyDefaults({
      ...style,
      type: 'spline',
      pts,
      closed: !!src.closed,
      degree: Math.max(1, Math.floor(recipeNum(src.degree, Math.min(3, Math.max(1, pts.length - 1)))))
    })
  }
  if (type === 'text' || type === 'mtext') {
    const p = recipePoint(src.position || src.p || {
      x: src.x,
      y: src.y
    }, ctx);
    return R.applyDefaults({
      ...style,
      type: type === 'mtext' ? 'mtext' : 'text',
      p,
      text: String(src.text ?? src.value ?? ''),
      size: recipeSize(src.fontSize ?? src.size ?? 12, ctx.h, ctx.normalized),
      font: String(src.font || src.fontFamily || 'Arial'),
      align: String(src.align || src.textAlign || 'left').toLowerCase(),
      rotation: rot
    })
  }
  if (type === 'point') {
    return R.applyDefaults({
      ...style,
      type: 'point',
      p: recipePoint(src.position || src.p || src, ctx)
    })
  }
  if (type === 'hatch') {
    const loops = (src.loops || src.boundaryLoops || (src.points ? [src.points] : [])).map((l, i) => {
      const pts = (Array.isArray(l) ? l : (l.points || l.pts || [])).map(p => recipePoint(p, ctx));
      return {
        pts,
        depth: Array.isArray(l) ? (i ? 1 : 0) : Math.max(0, Math.floor(recipeNum(l.depth, i ? 1 : 0))),
        role: Array.isArray(l) ? (i ? 'HOLE' : 'OUTER') : String(l.role || (i ? 'HOLE' : 'OUTER')).toUpperCase(),
        sourceRefs: []
      }
    }).filter(l => l.pts.length >= 3);
    const pattern = String(src.pattern || 'ANSI31').toUpperCase();
    return R.applyDefaults({
      ...style,
      type: 'hatch',
      pts: loops[0]?.pts || [],
      closed: true,
      pattern,
      hatchPattern: pattern,
      patternType: String(src.patternType || (pattern === 'SOLID' ? 'SOLID' : pattern === 'GRADIENT' ? 'GRADIENT' : 'PREDEFINED')).toUpperCase(),
      angle: recipeNum(src.angle, 45),
      hatchAngle: recipeNum(src.angle, 45),
      scale: Math.max(.001, recipeNum(src.scale, 1)),
      hatchScale: Math.max(.001, recipeNum(src.scale, 1)),
      spacing: Math.max(.001, recipeNum(src.spacing, 10)),
      origin: recipePoint(src.origin || {
        x: 0,
        y: 0
      }, ctx),
      hatchOrigin: recipePoint(src.origin || {
        x: 0,
        y: 0
      }, ctx),
      gradientColor2: recipeColor(src.gradientColor2, '#FFFFFF'),
      transparency: Math.max(0, Math.min(90, recipeNum(src.transparency, 0))),
      associative: false,
      boundaryLoops: loops,
      hatchLoops: loops.map(l => l.pts),
      islandMode: String(src.islandMode || 'NORMAL').toUpperCase(),
      sourceBoundaryRefs: [],
      sourceEntityIds: [],
      assocStatus: 'detached',
      hatchMetadata: {
        schema: 'iCAD-HATCH-v0.4',
        createdAt: new Date().toISOString()
      }
    })
  }
  if (type === 'array') {
    const sources = (Array.isArray(src.sources) ? src.sources : []).map((so, i) => {
      const raw = so?.object || so;
      const ent = recipeEntity(raw, ctx);
      delete ent.entityId;
      return {
        sourceKey: String(so?.sourceKey || ('S' + i)),
        sourceEntityId: '',
        object: ent
      }
    });
    const params = {
      ...(src.params || {})
    };
    if (params.center) params.center = recipePoint(params.center, ctx);
    if (params.pathSnapshot) params.pathSnapshot = recipeEntity(params.pathSnapshot, ctx);
    return R.applyDefaults({
      ...style,
      type: 'array',
      arrayVersion: 1,
      arrayType: String(src.arrayType || 'RECT').toUpperCase(),
      associative: src.associative !== false,
      basePoint: recipePoint(src.basePoint || src.base || {
        x: 0,
        y: 0
      }, ctx),
      params,
      sources,
      memberIdentityStrategy: 'ARRAY_STABLE_ID/POSITION/SOURCE_KEY',
      dxfPolicy: 'EXPLODE_ON_EXPORT'
    })
  }
  if (type === 'dimension') {
    /** @type {any} */
    const ent = {
      ...style,
      type: 'dimension',
      dim: String(src.dim || src.dimKind || 'linear'),
      dimStyle: String(src.dimStyle || 'Standard'),
      text: String(src.text ?? ''),
      textOverride: String(src.textOverride ?? ''),
      size: Math.max(.01, recipeSize(src.size ?? src.fontSize ?? 22, ctx.h, ctx.normalized)),
      arrowSize: Math.max(0, recipeNum(src.arrowSize, 6)),
      precision: Math.max(0, Math.floor(recipeNum(src.precision, 2))),
      associative: false,
      references: [],
      assocStatus: 'detached'
    };
    if (src.definition && typeof src.definition === 'object') {
      ent.dimensionVersion = 'D1';
      ent.definition = JSON.parse(JSON.stringify(src.definition))
    }
    for (const k of ['a', 'b', 'p', 'c', 'v', 'textPosition'])
      if (src[k]) ent[k] = recipePoint(src[k], ctx);
    if (src.r != null) ent.r = Math.abs(recipeNum(src.r));
    if (src.measurement != null) ent.measurement = recipeNum(src.measurement);
    if (src.axis) ent.axis = String(src.axis).toUpperCase();
    const out = R.applyDefaults(ent);
    try {
      window.__iCAD_DIMENSION_V01__?.recompute?.(out, false)
    } catch (e) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('recipe-dimension-recompute', e)
    }
    return out
  }
  if (type === 'leader') {
    const pts = (src.points || src.pts || [src.a, src.b].filter(Boolean)).map(p => recipePoint(p, ctx));
    const h = Math.max(.01, recipeSize(src.height ?? src.size ?? 22, ctx.h, ctx.normalized));
    const ent = R.applyDefaults({
      ...style,
      type: 'leader',
      pts,
      a: pts[0],
      b: pts[pts.length - 1],
      text: String(src.text ?? ''),
      height: h,
      size: h,
      arrowSize: Math.max(0, recipeNum(src.arrowSize, 6)),
      arrowEnabled: src.arrowEnabled !== false,
      leaderPathType: String(src.leaderPathType || 'STRAIGHT').toUpperCase(),
      landingLength: Math.max(0, recipeNum(src.landingLength, 0)),
      dimStyle: String(src.dimStyle || 'Standard')
    });
    return window.__iCAD_ANNOTATION_V01__?.normalize?.(ent) || ent
  }
  throw new Error('Unsupported type: ' + type);
}
export function recipeMergeStyle(parent, child) {
  return {
    ...(parent || {}),
    ...(child || {}),
    style: {
      ...((parent || {}).style || {}),
      ...((child || {}).style || {})
    }
  }
}
export function recipeTransformPointRaw(p, tr = {}) {
  if (Array.isArray(p)) p = {
    x: p[0],
    y: p[1]
  };
  p = {
    ...(p || {})
  };
  let x = recipeNum(p.x),
    y = recipeNum(p.y),
    sx = recipeNum(tr.scaleX ?? tr.scale, 1),
    sy = recipeNum(tr.scaleY ?? tr.scale, 1),
    a = recipeNum(tr.rotation, 0) * Math.PI / 180;
  x *= sx;
  y *= sy;
  const cs = Math.cos(a),
    sn = Math.sin(a),
    rx = x * cs - y * sn,
    ry = x * sn + y * cs;
  return {
    x: rx + recipeNum(tr.x ?? tr.translateX, 0),
    y: ry + recipeNum(tr.y ?? tr.translateY, 0)
  }
}
export function recipeApplyContainerTransform(o, tr = {}) {
  const r = {
    ...o
  };
  const pointKeys = ['a', 'b', 'm', 'c', 'center', 'start', 'end', 'mid', 'position', 'p'];
  for (const k of pointKeys)
    if (r[k] != null) r[k] = recipeTransformPointRaw(r[k], tr);
  if (Array.isArray(r.points)) r.points = r.points.map(p => recipeTransformPointRaw(p, tr));
  if (Array.isArray(r.pts)) r.pts = r.pts.map(p => recipeTransformPointRaw(p, tr));
  if (r.x != null || r.y != null) {
    const p = recipeTransformPointRaw({
      x: r.x,
      y: r.y
    }, tr);
    r.x = p.x;
    r.y = p.y
  }
  r.rotation = recipeNum(r.rotation, 0) + recipeNum(tr.rotation, 0);
  const sx = Math.abs(recipeNum(tr.scaleX ?? tr.scale, 1)),
    sy = Math.abs(recipeNum(tr.scaleY ?? tr.scale, 1));
  if (r.width != null) r.width = recipeNum(r.width) * sx;
  if (r.w != null) r.w = recipeNum(r.w) * sx;
  if (r.height != null) r.height = recipeNum(r.height) * sy;
  if (r.h != null) r.h = recipeNum(r.h) * sy;
  if (r.radius != null) r.radius = recipeNum(r.radius) * (sx + sy) / 2;
  if (r.r != null) r.r = recipeNum(r.r) * (sx + sy) / 2;
  if (r.rx != null) r.rx = recipeNum(r.rx) * sx;
  if (r.ry != null) r.ry = recipeNum(r.ry) * sy;
  return r
}
export function flattenRecipeObjects(data) {
  const roots = data?.objects || data?.entities || data?.scene?.objects || [];
  const out = [];

  function walk(list, parentStyle = {}, parentGroup = '', parentTransform = {}) {
    for (const raw of list || []) {
      if (!raw || typeof raw !== 'object') {
        out.push(raw);
        continue
      }
      const type = String(raw.type || raw.kind || '').toLowerCase(),
        groupId = String(raw.groupId || raw.group || raw.id || parentGroup || '');
      const merged = recipeMergeStyle(parentStyle, raw);
      const tr = {
        x: recipeNum(parentTransform.x, 0) + recipeNum(raw.transform?.x ?? raw.transform?.translateX, 0),
        y: recipeNum(parentTransform.y, 0) + recipeNum(raw.transform?.y ?? raw.transform?.translateY, 0),
        rotation: recipeNum(parentTransform.rotation, 0) + recipeNum(raw.transform?.rotation, 0),
        scaleX: recipeNum(parentTransform.scaleX ?? parentTransform.scale, 1) * recipeNum(raw.transform?.scaleX ?? raw.transform?.scale, 1),
        scaleY: recipeNum(parentTransform.scaleY ?? parentTransform.scale, 1) * recipeNum(raw.transform?.scaleY ?? raw.transform?.scale, 1)
      };
      if (type === 'group' || Array.isArray(raw.children) || Array.isArray(raw.objects)) {
        walk(raw.children || raw.objects, merged, groupId, tr);
        continue
      }
      let item = recipeApplyContainerTransform({
        ...merged,
        groupId: raw.groupId || raw.group || parentGroup
      }, parentTransform);
      out.push(item)
    }
  }
  walk(roots);
  return out
}
export function validatePosterRecipe(data) {
  const warnings = [],
    errors = [];
  if (!data || typeof data !== 'object') errors.push('Root must be a JSON object');
  const ver = String(data?.schemaVersion || data?.schema_version || data?.metadata?.schemaVersion || '');
  if (ver && ver !== POSTER_RECIPE_SCHEMA_VERSION && ver !== '0.1') warnings.push('Schema version ' + ver + ' differs from supported ' + POSTER_RECIPE_SCHEMA_VERSION);
  const arr = flattenRecipeObjects(data);
  if (!Array.isArray(data?.objects || data?.entities || data?.scene?.objects)) errors.push('objects[] is required');
  const ids = new Set();
  arr.forEach((o, i) => {
    if (!o || typeof o !== 'object') {
      warnings.push('Object ' + i + ' is not an object');
      return
    }
    if (!o.type && !o.kind) warnings.push('Object ' + i + ' has no type');
    if (o.id) {
      if (ids.has(String(o.id))) warnings.push('Duplicate id: ' + o.id);
      ids.add(String(o.id))
    }
    if (o.visible === false) warnings.push('Object ' + (o.id || i) + ' is hidden and will be imported hidden')
  });
  return {
    warnings,
    errors,
    objects: arr
  }
}
export function recipeCanvasContext(data) {
  const c = data.canvas || data.document || {};
  const normalized = String(c.coordinateSpace || data.coordinateSpace || 'normalized').toLowerCase() !== 'absolute';
  let w = recipeNum(c.width, normalized ? 1 : S.paper.w),
    h = recipeNum(c.height, normalized ? 1 : S.paper.h);
  if (c.size && paperSizes[String(c.size).toUpperCase()]) {
    const s = paperSizes[String(c.size).toUpperCase()];
    w = s[0];
    h = s[1]
  }
  if (String(c.orientation || '').toUpperCase() === 'LANDSCAPE' && h > w)[w, h] = [h, w];
  if (normalized) {
    w = S.paper.w;
    h = S.paper.h
  }
  return {
    w,
    h,
    ox: recipeNum(c.origin?.x, 0),
    oy: recipeNum(c.origin?.y, 0),
    normalized,
    canvas: c
  }
}
export function importPosterRecipeObject(data, name = 'poster_recipe.json', mode = 'APPEND') {
  recipePreflightObject(data, name);
  mode = String(mode || 'APPEND').toUpperCase();
  if (!['APPEND', 'REPLACE', 'UPDATE'].includes(mode)) mode = 'APPEND';
  const check = validatePosterRecipe(data),
    ctx = recipeCanvasContext(data);
  S.lastRecipeData = data;
  S.lastRecipeImport = {
    status: 'VALIDATING',
    name,
    mode,
    schemaVersion: String(data.schemaVersion || data.schema_version || data.metadata?.schemaVersion || ''),
    imported: 0,
    updated: 0,
    replaced: 0,
    skipped: 0,
    warnings: [...check.warnings],
    errors: [...check.errors],
    objectIds: [],
    timestamp: new Date().toISOString(),
    canvas: ctx.canvas
  };
  if (check.errors.length) {
    S.lastRecipeImport.status = 'FAILED';
    recipeQaPanel();
    return false
  }
  historyPrepare('Import Poster Recipe ' + mode);
  if (mode === 'REPLACE') {
    const before = S.objects.length;
    S.objects = S.objects.filter(o => !o.sourceRecipeId);
    S.lastRecipeImport.replaced = before - S.objects.length
  }
  const existingById = new Map();
  S.objects.forEach((o, i) => {
    if (o.sourceRecipeId) existingById.set(String(o.sourceRecipeId), i)
  });
  const c = data.canvas || {};
  if (c.size && paperSizes[String(c.size).toUpperCase()]) {
    S.paper.name = String(c.size).toUpperCase();
    S.paper.w = ctx.w;
    S.paper.h = ctx.h
  }
  if (c.background) S.paper.bg = recipeColor(c.background, S.paper.bg);
  if (c.orientation) S.paper.orientation = String(c.orientation).toUpperCase();
  (data.layers || []).forEach(l => ensureRecipeLayer(l.name || l.id, l.color));
  const ordered = check.objects.map((o, i) => ({
    o,
    i,
    z: recipeNum(o.zIndex ?? o.z ?? i, i)
  })).sort((a, b) => a.z - b.z || a.i - b.i);
  for (const item of ordered) {
    try {
      const ent = R.recipeEntity(item.o, ctx);
      ent.zIndex = item.z;
      ent.visible = item.o.visible !== false;
      ent.locked = !!item.o.locked;
      const id = String(ent.sourceRecipeId || '');
      if (mode === 'UPDATE' && id && existingById.has(id)) {
        S.objects[existingById.get(id)] = ent;
        S.lastRecipeImport.updated++
      } else {
        S.objects.push(ent);
        S.lastRecipeImport.imported++
      }
      S.lastRecipeImport.objectIds.push(id)
    } catch (err) {
      S.lastRecipeImport.skipped++;
      S.lastRecipeImport.warnings.push('Object ' + item.i + ': ' + err.message)
    }
  }
  R.historyCommit();
  S.lastRecipeImport.status = S.lastRecipeImport.errors.length ? 'FAILED' : (S.lastRecipeImport.skipped ? 'PARTIAL' : 'OK');
  S.selected.clear();
  R.resetTransient();
  R.setMode('SELECT');
  R.draw();
  C.zoomExtents();
  log(`IMPORTRECIPE ${mode}: ${S.lastRecipeImport.imported} new, ${S.lastRecipeImport.updated} updated, ${S.lastRecipeImport.skipped} skipped`);
  return true
}

function startRecipeImport(mode = 'APPEND') {
  if (!recipeFile) {
    log('IMPORTRECIPE: file input unavailable');
    return
  }
  S.pendingRecipeAction = 'IMPORT';
  S.pendingRecipeImportMode = ['REPLACE', 'UPDATE'].includes(String(mode).toUpperCase()) ? String(mode).toUpperCase() : 'APPEND';
  recipeFile.value = '';
  recipeFile.click();
  log('IMPORTRECIPE ' + S.pendingRecipeImportMode + ': choose Poster Recipe JSON')
}

function startRecipePreflight() {
  if (!recipeFile) {
    log('PREFLIGHTRECIPE: file input unavailable');
    return
  }
  S.pendingRecipeAction = 'PREFLIGHT';
  recipeFile.value = '';
  recipeFile.click();
  log('PREFLIGHTRECIPE: choose Poster Recipe JSON')
}
export function recipePreflightObject(data, name = 'poster_recipe.json') {
  const check = validatePosterRecipe(data),
    arr = check.objects || [],
    typeCounts = {},
    ids = new Set(),
    duplicateIds = [],
    missingIds = [],
    unsupportedTypes = [];
  const supported = new Set(['rectangle', 'rect', 'circle', 'ellipse', 'line', 'thick_bar', 'polyline', 'pline', 'polygon', 'arc', 'text', 'mtext', 'point', 'hatch', 'array', 'dimension', 'leader', 'spline', 'blockref', 'block_ref', 'insert']);
  arr.forEach((o, i) => {
    const type = String(o?.type || o?.kind || 'unknown').toLowerCase();
    typeCounts[type] = (typeCounts[type] || 0) + 1;
    if (!supported.has(type) && !unsupportedTypes.includes(type)) unsupportedTypes.push(type);
    const id = String(o?.id || '').trim();
    if (!id) missingIds.push(i);
    else if (ids.has(id) && !duplicateIds.includes(id)) duplicateIds.push(id);
    else ids.add(id)
  });
  const warnings = [...check.warnings];
  if (missingIds.length) warnings.push(missingIds.length + ' object(s) have no stable id; UPDATE roundtrip will be limited');
  if (unsupportedTypes.length) warnings.push('Unsupported types: ' + unsupportedTypes.join(', '));
  S.lastRecipeData = data;
  S.lastRecipePreflight = {
    status: check.errors.length ? 'FAILED' : (warnings.length ? 'WARNING' : 'PASS'),
    name,
    schemaVersion: String(data.schemaVersion || data.schema_version || data.metadata?.schemaVersion || ''),
    objects: arr.length,
    typeCounts,
    duplicateIds,
    missingIds,
    unsupportedTypes,
    warnings,
    errors: [...check.errors],
    timestamp: new Date().toISOString()
  };
  recipeMapPanel();
  log('PREFLIGHTRECIPE: ' + S.lastRecipePreflight.status + ' / ' + arr.length + ' object(s)');
  return !check.errors.length
}
S.lastAutoDrawReport = {
  status: 'NOT RUN',
  scope: 'RECIPE',
  before: 0,
  after: 0,
  removedInvalid: 0,
  removedDuplicates: 0,
  simplified: 0,
  joinedChains: 0,
  convertedRects: 0,
  timestamp: ''
};
export function sameAutoStyle(a, b) {
  return (a.layer || '0') === (b.layer || '0') && (a.color || 'BYLAYER') === (b.color || 'BYLAYER') && (a.fill || 'none') === (b.fill || 'none') && Math.abs((a.lw || 1) - (b.lw || 1)) < 1e-9
}
export function autoRectFromPline(o, tol) {
  if (!o || !['pline', 'polygon'].includes(o.type) || !Array.isArray(o.pts)) return null;
  let p = o.pts.slice();
  if (p.length === 5 && dist(p[0], p[4]) <= tol) p = p.slice(0, 4);
  if (p.length !== 4) return null;
  const xs = [...new Set(p.map(q => Math.round(q.x / tol) * tol))],
    ys = [...new Set(p.map(q => Math.round(q.y / tol) * tol))];
  if (xs.length !== 2 || ys.length !== 2) return null;
  const corners = new Set(p.map(q => `${Math.round(q.x/tol)},${Math.round(q.y/tol)}`));
  if (corners.size !== 4) return null;
  return {
    ...o,
    type: 'rect',
    a: {
      x: Math.min(...p.map(q => q.x)),
      y: Math.min(...p.map(q => q.y))
    },
    b: {
      x: Math.max(...p.map(q => q.x)),
      y: Math.max(...p.map(q => q.y))
    },
    closed: true,
    pts: undefined
  }
}

function autoGeometryOptimize(scope = 'RECIPE') {
  scope = String(scope || 'RECIPE').toUpperCase();
  const all = ['ALL', 'DRAWING', 'GLOBAL'].includes(scope),
    tol = Math.max(S.joinTolerance, geometryTolerance, .001);
  const before = S.objects.length;
  historyPrepare('Auto Geometry Optimize');
  let removedInvalid = 0,
    removedDuplicates = 0,
    simplified = 0,
    joinedChains = 0,
    convertedRects = 0;
  const isTarget = o => all || !!o?.sourceRecipeId;
  for (let i = S.objects.length - 1; i >= 0; i--) {
    const o = S.objects[i];
    if (isTarget(o) && C.isZeroObject(o, tol / 20)) {
      S.objects.splice(i, 1);
      removedInvalid++;
      continue
    }
    if (isTarget(o) && C.simplifyObjectGeometry(o, tol / 20)) simplified++
  }
  const seen = new Map();
  for (let i = S.objects.length - 1; i >= 0; i--) {
    const o = S.objects[i];
    if (!isTarget(o)) continue;
    const k = C.duplicateKey(o);
    if (!k) continue;
    if (seen.has(k)) {
      S.objects.splice(i, 1);
      removedDuplicates++
    } else seen.set(k, i)
  }
  const used = new Set(),
    remove = new Set(),
    add = [];
  for (let i = 0; i < S.objects.length; i++) {
    if (used.has(i) || !isTarget(S.objects[i]) || S.objects[i]?.type !== 'line') continue;
    let base = S.objects[i],
      pts = [C.cloneObj(base.a), C.cloneObj(base.b)],
      chain = [i];
    used.add(i);
    let grown = true;
    while (grown) {
      grown = false;
      for (let j = 0; j < S.objects.length; j++) {
        const l = S.objects[j];
        if (used.has(j) || !isTarget(l) || l?.type !== 'line' || !sameAutoStyle(base, l)) continue;
        if (C.endpointNear(pts[pts.length - 1], l.a, tol)) {
          pts.push(C.cloneObj(l.b));
          used.add(j);
          chain.push(j);
          grown = true;
          break
        }
        if (C.endpointNear(pts[pts.length - 1], l.b, tol)) {
          pts.push(C.cloneObj(l.a));
          used.add(j);
          chain.push(j);
          grown = true;
          break
        }
        if (C.endpointNear(pts[0], l.b, tol)) {
          pts.unshift(C.cloneObj(l.a));
          used.add(j);
          chain.push(j);
          grown = true;
          break
        }
        if (C.endpointNear(pts[0], l.a, tol)) {
          pts.unshift(C.cloneObj(l.b));
          used.add(j);
          chain.push(j);
          grown = true;
          break
        }
      }
    }
    if (chain.length > 1) {
      const clean = C.simplifyPts(pts, tol / 20),
        closed = clean.length > 2 && dist(clean[0], clean[clean.length - 1]) <= tol;
      let neo = {
        ...base,
        type: 'pline',
        pts: clean,
        closed
      };
      const rect = autoRectFromPline(neo, tol);
      if (rect) {
        neo = rect;
        convertedRects++
      }
      add.push(neo);
      chain.forEach(x => remove.add(x));
      joinedChains++
    }
  }
  [...remove].sort((a, b) => b - a).forEach(i => S.objects.splice(i, 1));
  S.objects.push(...add);
  for (let i = 0; i < S.objects.length; i++) {
    if (!isTarget(S.objects[i])) continue;
    const r = autoRectFromPline(S.objects[i], tol);
    if (r) {
      S.objects[i] = r;
      convertedRects++
    }
  }
  S.selected.clear();
  R.historyCommit();
  R.resetTransient();
  R.setMode('SELECT');
  R.draw();
  C.zoomExtents();
  S.lastAutoDrawReport = {
    status: 'OK',
    scope: all ? 'ALL' : 'RECIPE',
    before,
    after: S.objects.length,
    removedInvalid,
    removedDuplicates,
    simplified,
    joinedChains,
    convertedRects,
    timestamp: new Date().toISOString()
  };
  log(`AUTOOPTIMIZE ${S.lastAutoDrawReport.scope}: ${before} → ${S.objects.length}, invalid ${removedInvalid}, duplicate ${removedDuplicates}, joined ${joinedChains}, rect ${convertedRects}`);
  autoDrawQaPanel();
  return S.lastAutoDrawReport
}

function startAutoDrawImport(mode = 'APPEND') {
  if (!recipeFile) {
    log('AUTODRAW: file input unavailable');
    return
  }
  S.pendingRecipeAction = 'AUTODRAW';
  S.pendingRecipeImportMode = ['REPLACE', 'UPDATE'].includes(String(mode).toUpperCase()) ? String(mode).toUpperCase() : 'APPEND';
  recipeFile.value = '';
  recipeFile.click();
  log('AUTODRAW ' + S.pendingRecipeImportMode + ': choose Recipe JSON; import and geometry optimization will run automatically')
}

function autoDrawQaPanel() {
  const r = S.lastAutoDrawReport;
  C.showHelpPanel('iCAD V1.30 Auto Drawing / Geometry Optimizer', [{
    heading: 'Last Optimization',
    lines: [`Status: ${r.status}`, `Scope: ${r.scope}`, `Objects: ${r.before} → ${r.after}`, `Invalid removed: ${r.removedInvalid}`, `Duplicates removed: ${r.removedDuplicates}`, `Polyline simplifications: ${r.simplified}`, `Line chains joined: ${r.joinedChains}`, `Rectangles recognized: ${r.convertedRects}`]
  }, {
    heading: 'Commands',
    lines: ['`AUTODRAW APPEND` imports a Recipe then optimizes imported geometry.', '`AUTODRAW REPLACE` replaces the previous imported scene then optimizes.', '`AUTODRAW UPDATE` updates stable IDs then optimizes.', '`AUTOOPTIMIZE RECIPE` cleans only Recipe-origin geometry.', '`AUTOOPTIMIZE ALL` cleans the entire drawing.', 'The optimizer is recorded as an Undo transaction.']
  }, {
    heading: 'Current Boundary',
    lines: ['PosterLad generation remains paused.', 'This version focuses on clean editable CAD geometry after automated import.']
  }])
}
recipeFile?.addEventListener('change', e => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = ev => {
    try {
      const data = JSON.parse(String(ev.target.result || ''));
      if (S.pendingRecipeAction === 'PREFLIGHT') recipePreflightObject(data, f.name);
      else if (S.pendingRecipeAction === 'REPAIR') repairRecipeObject(data, f.name);
      else if (S.pendingRecipeAction === 'AUTODRAW') {
        importPosterRecipeObject(data, f.name, S.pendingRecipeImportMode);
        autoGeometryOptimize('RECIPE')
      } else importPosterRecipeObject(data, f.name, S.pendingRecipeImportMode)
    } catch (err) {
      if (S.pendingRecipeAction === 'PREFLIGHT') {
        S.lastRecipePreflight = {
          status: 'FAILED',
          name: f.name,
          schemaVersion: '',
          objects: 0,
          typeCounts: {},
          duplicateIds: [],
          missingIds: [],
          unsupportedTypes: [],
          warnings: [],
          errors: [err.message],
          timestamp: new Date().toISOString()
        };
        recipeMapPanel()
      } else {
        S.lastRecipeImport = {
          status: 'FAILED',
          name: f.name,
          mode: S.pendingRecipeImportMode,
          imported: 0,
          updated: 0,
          replaced: 0,
          skipped: 0,
          warnings: [],
          errors: [err.message],
          objectIds: [],
          timestamp: new Date().toISOString(),
          canvas: null
        };
        log('IMPORTRECIPE: ' + err.message);
        recipeQaPanel()
      }
    }
  };
  r.readAsText(f)
});
export function recipeObjectToJson(o, i) {
  const base = {
    id: o.sourceRecipeId || ('icad_' + (i + 1)),
    type: o.type,
    layer: o.layer || '0',
    groupId: o.groupId || '',
    zIndex: recipeNum(o.zIndex, i),
    style: {
      stroke: o.color || 'BYLAYER',
      fill: o.fill || 'none',
      strokeWidth: o.lw || 1,
      linetype: o.linetype || 'BYLAYER',
      opacity: o.opacity ?? 1
    },
    visible: o.visible !== false,
    locked: !!o.locked
  };
  if (o.type === 'line') return {
    ...base,
    start: o.a,
    end: o.b
  };
  if (o.type === 'rect') return {
    ...base,
    type: 'rectangle',
    x: Math.min(o.a.x, o.b.x),
    y: Math.min(o.a.y, o.b.y),
    width: Math.abs(o.b.x - o.a.x),
    height: Math.abs(o.b.y - o.a.y)
  };
  if (o.type === 'circle') return {
    ...base,
    center: o.c,
    radius: o.r
  };
  if (o.type === 'ellipse') return {
    ...base,
    center: o.c,
    rx: o.rx,
    ry: o.ry
  };
  if (['pline', 'polygon'].includes(o.type)) return {
    ...base,
    type: o.type === 'pline' ? 'polyline' : 'polygon',
    points: o.pts || [],
    closed: !!o.closed
  };
  if (o.type === 'spline') return {
    ...base,
    type: 'spline',
    points: o.pts || [],
    closed: !!o.closed,
    degree: Math.max(1, Math.floor(recipeNum(o.degree, Math.min(3, Math.max(1, (o.pts || []).length - 1)))))
  };
  if (o.type === 'arc') {
    const ad = arcData(o);
    if (ad) {
      const deg = a => {
          let v = a * 180 / Math.PI;
          while (v < 0) v += 360;
          while (v >= 360) v -= 360;
          return v
        },
        start = deg(ad.aa),
        end = deg(ad.ba),
        clockwiseScreen = !!ad.ccw,
        sweepDeg = clockwiseScreen ? (end - start + 360) % 360 : (start - end + 360) % 360;
      return {
        ...base,
        type: 'arc',
        center: ad.c,
        radius: ad.r,
        startAngleDeg: start,
        endAngleDeg: end,
        sweepDeg,
        clockwiseScreen,
        angleUnit: 'deg'
      }
    }
    return {
      ...base,
      type: 'arc',
      a: o.a,
      m: o.m,
      b: o.b
    }
  }
  if (['text', 'mtext'].includes(o.type)) return {
    ...base,
    type: o.type,
    position: o.p,
    text: o.text || '',
    fontSize: o.size || 12,
    font: o.font || 'Arial',
    align: o.align || 'left',
    rotation: (o.rotation || 0) * 180 / Math.PI
  };
  if (o.type === 'point') return {
    ...base,
    position: o.p
  };
  if (o.type === 'hatch') {
    const loops = (o.boundaryLoops?.length ? o.boundaryLoops : (o.hatchLoops || [o.pts || []]).map((pts, i) => ({
      pts,
      role: i ? 'HOLE' : 'OUTER',
      depth: i ? 1 : 0
    }))).map(l => ({
      points: l.pts || l.points || [],
      role: l.role || 'OUTER',
      depth: l.depth || 0
    }));
    return {
      ...base,
      type: 'hatch',
      loops,
      pattern: o.pattern || o.hatchPattern || 'ANSI31',
      patternType: o.patternType || 'PREDEFINED',
      angle: o.angle ?? o.hatchAngle ?? 45,
      scale: o.scale ?? o.hatchScale ?? 1,
      spacing: o.spacing ?? 10,
      origin: o.origin || o.hatchOrigin || {
        x: 0,
        y: 0
      },
      gradientColor2: o.gradientColor2 || '#FFFFFF',
      transparency: o.transparency || 0,
      islandMode: o.islandMode || 'NORMAL'
    }
  }
  if (o.type === 'array') {
    const params = JSON.parse(JSON.stringify(o.params || {}));
    if (params.pathSnapshot) {
      const ps = recipeObjectToJson(params.pathSnapshot, 0);
      if (ps) params.pathSnapshot = ps;
      else delete params.pathSnapshot
    }
    return {
      ...base,
      type: 'array',
      arrayType: o.arrayType || 'RECT',
      associative: o.associative !== false,
      basePoint: o.basePoint || {
        x: 0,
        y: 0
      },
      params,
      sources: (o.sources || []).map((so, i) => ({
        sourceKey: so.sourceKey || ('S' + i),
        object: recipeObjectToJson(so.object, i)
      })).filter(x => x.object)
    }
  }
  if (o.type === 'dimension') {
    /** @type {any} */
    const out = {
      ...base,
      type: 'dimension',
      dim: o.dim || 'linear',
      dimStyle: o.dimStyle || 'Standard',
      text: o.text || '',
      textOverride: o.textOverride || '',
      size: o.size || 22,
      arrowSize: o.arrowSize ?? 6,
      precision: o.precision ?? 2
    };
    if (o.definition) out.definition = JSON.parse(JSON.stringify(o.definition));
    for (const k of ['a', 'b', 'p', 'c', 'v', 'textPosition'])
      if (o[k]) out[k] = o[k];
    if (o.r != null) out.r = o.r;
    if (o.measurement != null) out.measurement = o.measurement;
    if (o.axis) out.axis = o.axis;
    return out
  }
  if (o.type === 'leader') return {
    ...base,
    type: 'leader',
    points: o.pts || [o.a, o.b].filter(Boolean),
    text: o.text || '',
    height: o.height || o.size || 22,
    arrowSize: o.arrowSize ?? 6,
    arrowEnabled: o.arrowEnabled !== false,
    leaderPathType: o.leaderPathType || 'STRAIGHT',
    landingLength: o.landingLength || 0,
    dimStyle: o.dimStyle || 'Standard'
  };
  return null
}

function exportPosterRecipe() {
  const arr = S.objects.map(recipeObjectToJson).filter(Boolean);
  const data = {
    schemaVersion: POSTER_RECIPE_SCHEMA_VERSION,
    metadata: {
      generator: 'iCAD',
      exportedAt: new Date().toISOString()
    },
    canvas: {
      coordinateSpace: 'absolute',
      size: S.paper.name,
      width: S.paper.w,
      height: S.paper.h,
      orientation: S.paper.orientation,
      background: S.paper.bg
    },
    layers: Object.values(S.layers.items || {}).map(l => ({
      name: l.name,
      color: l.color,
      visible: l.visible !== false,
      locked: !!l.locked
    })),
    objects: arr
  };
  downloadText('iCAD_Poster_Recipe_' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(data, null, 2), 'application/json'); // was downloadJSON (never defined)
  log('EXPORTRECIPE: ' + arr.length + ' object(s)')
}

function selectRecipeSource(query = '') {
  const q = String(query || '').trim();
  S.selected.clear();
  S.objects.forEach((o, i) => {
    if (!q || (o.sourceRecipeId && String(o.sourceRecipeId).includes(q)) || (o.groupId && String(o.groupId).includes(q))) S.selected.add(i)
  });
  rememberSelection();
  R.draw();
  log('RECIPESELECT: ' + S.selected.size + ' object(s)')
}

function clearRecipeObjects() {
  historyPrepare('Clear Recipe Objects');
  const n = S.objects.length;
  S.objects = S.objects.filter(o => !o.sourceRecipeId);
  R.historyCommit();
  S.selected.clear();
  R.draw();
  log('RECIPECLEAR: ' + (n - S.objects.length) + ' removed')
}

function recipeQaPanel() {
  const r = S.lastRecipeImport;
  C.showHelpPanel('Poster Recipe Import QA', [{
    heading: 'Status',
    lines: [`Status: ${r.status}`, `Mode: ${r.mode||'APPEND'}`, `File: ${r.name||'none'}`, `Schema: ${r.schemaVersion||'unspecified'} / supported ${POSTER_RECIPE_SCHEMA_VERSION}`, `Imported: ${r.imported}`, `Updated: ${r.updated||0}`, `Replaced old: ${r.replaced||0}`, `Skipped: ${r.skipped}`, `Warnings: ${r.warnings.length}`, `Errors: ${r.errors.length}`]
  }, {
    heading: 'Warnings',
    lines: r.warnings.length ? r.warnings : ['None']
  }, {
    heading: 'Errors',
    lines: r.errors.length ? r.errors : ['None']
  }, {
    heading: 'Commands',
    lines: ['`IMPORTRECIPE APPEND` adds objects.', '`IMPORTRECIPE REPLACE` replaces earlier recipe objects.', '`IMPORTRECIPE UPDATE` updates matching source IDs.', '`EXPORTRECIPE` exports current editable geometry.', '`RECIPESELECT id-or-group` selects imported objects.', '`RECIPECLEAR` removes imported recipe objects.', 'Each import is one Undo transaction.']
  }])
}

function recipeInfoPanel() {
  recipeQaPanel()
}

function recipeMapPanel() {
  const r = S.lastRecipePreflight;
  const typeLines = Object.keys(r.typeCounts || {}).length ? Object.entries(r.typeCounts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`) : ['None'];
  C.showHelpPanel('Poster Recipe Preflight / Mapping', [{
    heading: 'Summary',
    lines: [`Status: ${r.status}`, `File: ${r.name||'none'}`, `Schema: ${r.schemaVersion||'unspecified'} / supported ${POSTER_RECIPE_SCHEMA_VERSION}`, `Objects: ${r.objects||0}`, `Stable IDs: ${Math.max(0,(r.objects||0)-(r.missingIds||[]).length)}`, `Missing IDs: ${(r.missingIds||[]).length}`, `Duplicate IDs: ${(r.duplicateIds||[]).length}`, `Unsupported types: ${(r.unsupportedTypes||[]).length}`]
  }, {
    heading: 'Object Type Map',
    lines: typeLines
  }, {
    heading: 'Update Readiness',
    lines: [(r.missingIds || []).length ? 'WARNING: objects without IDs cannot be reliably updated.' : 'PASS: all objects have stable IDs.', (r.duplicateIds || []).length ? 'WARNING: duplicate IDs: ' + r.duplicateIds.join(', ') : 'PASS: no duplicate IDs.', (r.unsupportedTypes || []).length ? 'WARNING: unsupported: ' + r.unsupportedTypes.join(', ') : 'PASS: all object types supported.']
  }, {
    heading: 'Commands',
    lines: ['`PREFLIGHTRECIPE` validates without drawing.', '`REPAIRRECIPE` downloads a normalized copy with stable IDs and repaired geometry.', '`IMPORTRECIPE APPEND` adds a new scene.', '`IMPORTRECIPE REPLACE` replaces imported scene objects.', '`IMPORTRECIPE UPDATE` updates matching stable IDs.', '`RECIPEERRORS` shows warnings and errors only.']
  }])
}

function recipeIssuesPanel() {
  const p = S.lastRecipePreflight,
    r = S.lastRecipeImport;
  C.showHelpPanel('Poster Recipe Issues', [{
    heading: 'Preflight Warnings',
    lines: p.warnings?.length ? p.warnings : ['None']
  }, {
    heading: 'Preflight Errors',
    lines: p.errors?.length ? p.errors : ['None']
  }, {
    heading: 'Import Warnings',
    lines: r.warnings?.length ? r.warnings : ['None']
  }, {
    heading: 'Import Errors',
    lines: r.errors?.length ? r.errors : ['None']
  }])
}

function exportPNG() {
  try {
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'iCAD_view_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.png';
    document.body.appendChild(a);
    a.click();
    a.remove();
    log('EXPORTPNG: current canvas view downloaded');
  } catch (err) {
    log('EXPORTPNG: ' + err.message)
  }
}

function svgEsc(v) {
  return String(v ?? '').replace(/[&<>"']/g, m => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;'
  } [m]))
}
export function drawingBBox() {
  const visible = S.objects.filter(o => R.isObjectVisible(o) && o.type !== 'xline');
  if (!visible.length) return {
    minx: -100,
    miny: -100,
    maxx: 100,
    maxy: 100
  };
  return visible.map(R.bbox).reduce((a, b) => ({
    minx: Math.min(a.minx, b.minx),
    miny: Math.min(a.miny, b.miny),
    maxx: Math.max(a.maxx, b.maxx),
    maxy: Math.max(a.maxy, b.maxy)
  }));
}
export function xlineClipToBox(o, b) {
  const dx = o.b.x - o.a.x,
    dy = o.b.y - o.a.y,
    L = Math.hypot(dx, dy);
  if (!(L > geometryTolerance)) return [o.a, o.b];
  const out = [],
    push = (x, y) => {
      if (Number.isFinite(x) && Number.isFinite(y) && x >= b.minx - 1e-9 && x <= b.maxx + 1e-9 && y >= b.miny - 1e-9 && y <= b.maxy + 1e-9 && !out.some(p => Math.hypot(p.x - x, p.y - y) < 1e-7)) out.push({
        x,
        y
      })
    };
  if (Math.abs(dx) > 1e-12) {
    for (const x of [b.minx, b.maxx]) {
      const t = (x - o.a.x) / dx;
      push(x, o.a.y + t * dy)
    }
  }
  if (Math.abs(dy) > 1e-12) {
    for (const y of [b.miny, b.maxy]) {
      const t = (y - o.a.y) / dy;
      push(o.a.x + t * dx, y)
    }
  }
  if (out.length >= 2) {
    let best = [out[0], out[1]],
      bd = -1;
    for (let i = 0; i < out.length; i++)
      for (let j = i + 1; j < out.length; j++) {
        const d = dist(out[i], out[j]);
        if (d > bd) {
          bd = d;
          best = [out[i], out[j]]
        }
      }
    return best
  }
  const m = Math.max(200, b.maxx - b.minx, b.maxy - b.miny) * 2,
    u = {
      x: dx / L,
      y: dy / L
    };
  return [{
    x: o.a.x - u.x * m,
    y: o.a.y - u.y * m
  }, {
    x: o.a.x + u.x * m,
    y: o.a.y + u.y * m
  }]
}
export function svgObj(o) {
  R.applyDefaults(o);
  const col = objectColor(o),
    lw = R.resolveLineweight(o),
    dash = lineTypeDash(R.resolveLineType(o), 1).join(' '),
    common = `stroke="${svgEsc(col)}" stroke-width="${lw}" fill="none" vector-effect="non-scaling-stroke"${dash?` stroke-dasharray="${dash}"`:''}`;
  if (o.type === 'line') return `<line x1="${o.a.x}" y1="${o.a.y}" x2="${o.b.x}" y2="${o.b.y}" ${common}/>`;
  if (o.type === 'xline') {
    const [a, b] = xlineClipToBox(o, drawingBBox());
    return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" ${common} stroke-dasharray="6 4"/>`
  }
  if (o.type === 'pline' || o.type === 'polygon' || o.type === 'spline' || o.type === 'revision' || o.type === 'sketch' || o.type === 'boundary' || o.type === 'region') {
    const pts = (o.pts || []).map(p => `${p.x},${p.y}`).join(' ');
    return `<polyline points="${pts}" ${common}/>`;
  }
  if (o.type === 'rect') {
    const x = Math.min(o.a.x, o.b.x),
      y = Math.min(o.a.y, o.b.y),
      w = Math.abs(o.b.x - o.a.x),
      h = Math.abs(o.b.y - o.a.y);
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${common}/>`
  }
  if (o.type === 'circle') return `<circle cx="${o.c.x}" cy="${o.c.y}" r="${o.r}" ${common}/>`;
  if (o.type === 'ellipse') return `<ellipse cx="${o.c.x}" cy="${o.c.y}" rx="${Math.abs(o.rx)}" ry="${Math.abs(o.ry)}" ${common}/>`;
  if (o.type === 'arc') {
    const ad = arcData(o);
    if (ad) {
      const large = Math.abs(ad.ba - ad.aa) > Math.PI ? 1 : 0,
        sweep = ad.ccw ? 1 : 0;
      return `<path d="M ${o.a.x} ${o.a.y} A ${ad.r} ${ad.r} 0 ${large} ${sweep} ${o.b.x} ${o.b.y}" ${common}/>`
    }
    return `<polyline points="${o.a.x},${o.a.y} ${o.m.x},${o.m.y} ${o.b.x},${o.b.y}" ${common}/>`
  }
  if (o.type === 'point') return `<g ${common}><line x1="${o.p.x-3}" y1="${o.p.y}" x2="${o.p.x+3}" y2="${o.p.y}"/><line x1="${o.p.x}" y1="${o.p.y-3}" x2="${o.p.x}" y2="${o.p.y+3}"/></g>`;
  if (o.type === 'text' || o.type === 'mtext') {
    const anchor = (o.align === 'center' ? 'middle' : o.align === 'right' ? 'end' : 'start');
    return `<text x="${o.p.x}" y="${o.p.y}" fill="${svgEsc(col)}" font-size="${o.size||22}" font-family="${svgEsc(o.font||S.state.textFont||'Arial')}, sans-serif" text-anchor="${anchor}">${svgEsc(o.text||'TEXT')}</text>`
  }
  if (o.type === 'dimension') {
    const b = R.dimensionBBox(o);
    return `<g ${common}><rect x="${b.minx}" y="${b.miny}" width="${b.maxx-b.minx}" height="${b.maxy-b.miny}" stroke-dasharray="3 3"/><text x="${(b.minx+b.maxx)/2}" y="${b.miny-3}" fill="${svgEsc(col)}" font-size="${o.size||S.state.textSize||22}" text-anchor="middle">${svgEsc(o.text||o.dim||'DIM')}</text></g>`
  }
  if (o.type === 'block') {
    const body = R.blockWorldObjects(o).map(svgObj).join('\n');
    return `<g data-icad-block="${svgEsc(o.name||'BLOCK')}">${body}</g>`
  }
  if (o.type === 'leader') return `<g ${common}><polyline points="${o.a.x},${o.a.y} ${o.b.x},${o.b.y} ${o.b.x+(o.size||22)*2},${o.b.y}"/><text x="${o.b.x+(o.size||22)*2.2}" y="${o.b.y}" fill="${svgEsc(col)}" font-size="${o.size||22}">${svgEsc(o.text||'NOTE')}</text></g>`;
  if (o.type === 'centermark') return `<g ${common}><line x1="${o.c.x-(o.r||20)*.25}" y1="${o.c.y}" x2="${o.c.x+(o.r||20)*.25}" y2="${o.c.y}"/><line x1="${o.c.x}" y1="${o.c.y-(o.r||20)*.25}" x2="${o.c.x}" y2="${o.c.y+(o.r||20)*.25}"/></g>`
  if (o.type === 'image' && o.src) {
    const x = Math.min(o.a.x, o.b.x),
      y = Math.min(o.a.y, o.b.y),
      w = Math.abs(o.b.x - o.a.x),
      h = Math.abs(o.b.y - o.a.y);
    return `<image x="${x}" y="${y}" width="${w}" height="${h}" opacity="${Number.isFinite(o.opacity)?o.opacity:S.bitmapDefaultOpacity}" href="${svgEsc(o.src)}"/>`
  }
  return `<!-- unsupported ${svgEsc(o.type)} -->`;
}

function exportSVG() {
  const b = drawingBBox(),
    pad = 20,
    minx = b.minx - pad,
    miny = b.miny - pad,
    w = Math.max(1, b.maxx - b.minx + pad * 2),
    h = Math.max(1, b.maxy - b.miny + pad * 2);
  const body = S.objects.filter(R.isObjectVisible).map(svgObj).join('\n  ');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${minx} ${miny} ${w} ${h}">\n  <rect x="${minx}" y="${miny}" width="${w}" height="${h}" fill="black"/>\n  ${body}\n</svg>\n`;
  downloadText('iCAD_export_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.svg', svg, 'image/svg+xml');
  log('EXPORTSVG: vector draft downloaded');
}
export function dxfPair(code, value) {
  return String(code) + '\n' + String(value) + '\n'
}
export function dxfHeader() {
  return '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n'
}
export function dxfFooter() {
  return '0\nENDSEC\n0\nEOF\n'
}

function dxfLayer(o) {
  return (o && o.type === 'image') ? 'REF' : (o && o.layer ? o.layer : FR.ensureObjectLayer(o))
}
export function dxfLineEnt(a, b, o) {
  return '0\nLINE\n8\n' + R.dxfLayer(o) + '\n10\n' + a.x + '\n20\n' + a.y + '\n30\n0\n11\n' + b.x + '\n21\n' + b.y + '\n31\n0\n'
}
export function dxfCircleEnt(c, r, o) {
  return '0\nCIRCLE\n8\n' + R.dxfLayer(o) + '\n10\n' + c.x + '\n20\n' + c.y + '\n30\n0\n40\n' + r + '\n'
}
export function dxfPointEnt(p, o) {
  return '0\nPOINT\n8\n' + R.dxfLayer(o) + '\n10\n' + p.x + '\n20\n' + p.y + '\n30\n0\n'
}
export function dxfTextEnt(o) {
  return '0\nTEXT\n8\n' + R.dxfLayer(o) + '\n10\n' + o.p.x + '\n20\n' + o.p.y + '\n30\n0\n40\n' + (o.size || 22) + '\n1\n' + String(o.text || 'TEXT').replace(/\r?\n/g, ' ') + '\n'
}
export function dxfPolylineEnt(pts, o) {
  let out = '0\nPOLYLINE\n8\n' + R.dxfLayer(o) + '\n66\n1\n70\n0\n';
  for (const p of pts || []) out += '0\nVERTEX\n8\n' + R.dxfLayer(o) + '\n10\n' + p.x + '\n20\n' + p.y + '\n30\n0\n';
  return out + '0\nSEQEND\n'
}
export function dxfObj(o) {
  if (!o) return '';
  if (o.type === 'line' || o.type === 'xline') return dxfLineEnt(o.a, o.b, o);
  if (o.type === 'rect') {
    let pts = [o.a, {
      x: o.b.x,
      y: o.a.y
    }, o.b, {
      x: o.a.x,
      y: o.b.y
    }, o.a];
    return dxfPolylineEnt(pts, o)
  }
  if (o.type === 'pline' || o.type === 'polygon' || o.type === 'spline' || o.type === 'revision' || o.type === 'sketch' || o.type === 'boundary' || o.type === 'region') return dxfPolylineEnt(o.pts || [], o);
  if (o.type === 'circle') return dxfCircleEnt(o.c, o.r, o);
  if (o.type === 'ellipse') return dxfPolylineEnt(ellipseApproxPoints(o, 64), o);
  if (o.type === 'arc') {
    let ad = arcData(o);
    return ad ? dxfPolylineEnt(arcApproxPoints(o, 32), o) : dxfPolylineEnt([o.a, o.m, o.b], o)
  }
  if (o.type === 'point') return dxfPointEnt(o.p, o);
  if (o.type === 'text' || o.type === 'mtext') return dxfTextEnt(o);
  if (o.type === 'block') return R.blockWorldObjects(o).map(dxfObj).join('');
  if (o.type === 'image') {
    let b = R.bbox(o);
    let pts = [{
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
    }, {
      x: b.minx,
      y: b.miny
    }];
    return dxfPolylineEnt(pts, {
      ...o,
      locked: true
    })
  }
  if (o.type === 'block') {
    let b = R.bbox(o);
    let pts = [{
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
    }, {
      x: b.minx,
      y: b.miny
    }];
    return dxfPolylineEnt(pts, o)
  }
  if (o.type === 'dimension' || o.type === 'leader' || o.type === 'centermark') {
    let b = R.bbox(o);
    let pts = [{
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
    }, {
      x: b.minx,
      y: b.miny
    }];
    return dxfPolylineEnt(pts, o)
  }
  return '';
}
export function ellipseApproxPoints(o, n = 64) {
  let pts = [];
  for (let i = 0; i <= n; i++) {
    let a = i * Math.PI * 2 / n;
    pts.push({
      x: o.c.x + Math.cos(a) * (o.rx || 0),
      y: o.c.y + Math.sin(a) * (o.ry || 0)
    })
  }
  return pts
}
export function arcApproxPoints(o, n = 32) {
  let ad = arcData(o);
  if (!ad) return [o.a, o.m, o.b];
  let start = ad.aa,
    end = ad.ba;
  if (ad.ccw && end < start) end += Math.PI * 2;
  if (!ad.ccw && end > start) end -= Math.PI * 2;
  let pts = [];
  for (let i = 0; i <= n; i++) {
    let a = start + (end - start) * i / n;
    pts.push({
      x: ad.c.x + Math.cos(a) * ad.r,
      y: ad.c.y + Math.sin(a) * ad.r
    })
  }
  return pts
}

function exportDXF() {
  try {
    const body = S.objects.filter(R.isObjectVisible).map(dxfObj).join('');
    downloadText('iCAD_export_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.dxf', dxfHeader() + body + dxfFooter(), 'application/dxf');
    log('EXPORTDXF: DXF R12-style draft downloaded');
  } catch (err) {
    log('EXPORTDXF: ' + err.message)
  }
}
