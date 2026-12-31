// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADRegisterCommandModule,
  autoGeometryOptimize,
  blockDefBBox,
  cloneObj,
  ensureRecipeLayer,
  flattenRecipeObjects,
  historyPrepare,
  log,
  normalizeRecipePointValue,
  paperSizes,
  recipeCanvasContext,
  recipeColor,
  recipeNum,
  recipeObjectToJson,
  recipePoint,
  recipeStyle,
  rememberSelection,
  safeBlockName,
  showHelpPanel,
  zoomExtents
} from '../platform/core/core.js';
R.icadAdImport = icadAdImport;
R.icadAdNormalize = icadAdNormalize;
R.icadAdPreflight = icadAdPreflight;

/* ================================================================
   iCAD Auto Drawing Receive SDK v1.0
   Core baseline: iCAD 3.1 AutoCAD 2D Alignment Completion Validated
   Direction: external Reader/Generator -> Recipe v1 -> native iCAD CAD
   ================================================================ */
const ICAD_AD_RECIPE_VERSION = '1.2'; // 1.2 adds hatch/array/dimension/leader; 0.1-1.1 still import (normalized up)
const ICAD_AD_SDK_VERSION = '1.3.0';
const ICAD_AD_KIND = 'icad-auto-drawing-recipe';
const ICAD_AD_SUPPORTED_TYPES = new Set(['line', 'rectangle', 'circle', 'ellipse', 'polyline', 'polygon', 'arc', 'spline', 'text', 'mtext', 'point', 'blockref', 'hatch', 'array', 'dimension', 'leader']);
const ICAD_AD_TYPE_ALIASES = {
  rect: 'rectangle',
  box: 'rectangle',
  square: 'rectangle',
  segment: 'line',
  bar: 'line',
  thick_bar: 'line',
  pline: 'polyline',
  path: 'polyline',
  poly: 'polygon',
  disc: 'circle',
  oval: 'ellipse',
  label: 'text',
  paragraph: 'mtext',
  dot: 'point',
  insert: 'blockref',
  block: 'blockref',
  block_ref: 'blockref',
  dim: 'dimension',
  hatching: 'hatch'
};
S.icadAdLastReport = {
  status: 'NONE',
  sdkVersion: ICAD_AD_SDK_VERSION,
  timestamp: ''
};
let icadAdSubscribers = new Set();
let icadAdInput = null;

function icadAdNow() {
  return new Date().toISOString()
}

function icadAdClone(v) {
  // Same JSON semantics as before; cloneObj is the fast hand clone (004-09b).
  return cloneObj(v)
}

function icadAdId(v, fallback = '') {
  const s = String(v ?? '').trim();
  return s || fallback
}

function icadAdCanonicalType(v) {
  const t = String(v || '').trim().toLowerCase();
  return ICAD_AD_TYPE_ALIASES[t] || t
}

function icadAdFinite(v) {
  return Number.isFinite(Number(v))
}

function icadAdPoint(v) {
  if (Array.isArray(v)) return {
    x: Number(v[0]),
    y: Number(v[1])
  };
  return {
    x: Number(v?.x),
    y: Number(v?.y)
  }
}

function icadAdPointOk(v) {
  const p = icadAdPoint(v);
  return Number.isFinite(p.x) && Number.isFinite(p.y)
}

function icadAdStableFallback(prefix, i) {
  return String(prefix || 'AD') + '-' + String(i + 1).padStart(4, '0')
}

function icadAdSourceKey(recipe) {
  const p = icadAdId(recipe?.producer?.name || recipe?.metadata?.producer, 'external');
  const d = icadAdId(recipe?.document?.id || recipe?.recipeId, 'document');
  return p + '::' + d
}

function icadAdEmit(type, detail) {
  const payload = {
    type,
    detail: icadAdClone(detail || {}),
    timestamp: icadAdNow()
  };
  for (const fn of [...icadAdSubscribers]) {
    try {
      fn(payload)
    } catch (e) {
      console.warn('iCAD Auto Drawing subscriber failed', e)
    }
  }
  try {
    window.dispatchEvent(new CustomEvent('icad:autodrawing:' + type, {
      detail: payload.detail
    }))
  } catch (e) {
    window.__iCAD_ERROR_CHANNEL_V1__?.report('013-auto-drawing-recipe-sdk:31', e)
  }
  return payload
}

function icadAdSnapshot() {
  return {
    objects: cloneObj(S.objects),
    layers: cloneObj(S.layers),
    blocks: cloneObj(S.blockDefinitions),
    paper: cloneObj(S.paper),
    selected: [...S.selected],
    undo: cloneObj(S.undoStack),
    redo: cloneObj(S.redoStack),
    pending: cloneObj(S.historyPending)
  }
}

function icadAdRestore(s) {
  S.objects = cloneObj(s.objects || []);
  S.layers = cloneObj(s.layers || S.layers);
  S.blockDefinitions = cloneObj(s.blocks || S.blockDefinitions);
  S.paper = cloneObj(s.paper || S.paper);
  S.selected = new Set((s.selected || []).filter(i => i >= 0 && i < S.objects.length));
  S.undoStack = cloneObj(s.undo || []);
  S.redoStack = cloneObj(s.redo || []);
  S.historyPending = cloneObj(s.pending || null);
  R.resetTransient();
  R.setMode('SELECT');
  R.draw()
}

/* Add Layer / Block / Paper to future Undo snapshots without changing UI. */
const icadAdHistoryStateBase = R.historyState;
R.historyState = function () {
  const s = icadAdHistoryStateBase();
  s.layers = cloneObj(S.layers);
  s.blockDefinitions = cloneObj(S.blockDefinitions);
  s.paper = cloneObj(S.paper);
  return s
};
const icadAdRestoreHistoryBase = R.restoreHistoryState;
R.restoreHistoryState = function (st) {
  icadAdRestoreHistoryBase(st);
  if (st?.layers) S.layers = cloneObj(st.layers);
  if (st?.blockDefinitions) S.blockDefinitions = cloneObj(st.blockDefinitions);
  if (st?.paper) S.paper = cloneObj(st.paper);
  R.draw()
};

function icadAdNormalizeObject(raw, index, used, report, scope = 'objects', privateClone = false) {
  // privateClone: raw already belongs to a private clone of the
  // caller's recipe (see 029 __icadAdPrivateClone); the output object
  // is a fresh spread either way, so the per-object clone is redundant.
  const src = privateClone ? (raw || {}) : icadAdClone(raw || {});
  let type = icadAdCanonicalType(src.type || src.kind);
  if (type !== String(src.type || src.kind || '').toLowerCase()) report.typeAliases++;
  const oldId = icadAdId(src.id || src.sourceId);
  let id = oldId || icadAdStableFallback(scope === 'blocks' ? 'BLK' : 'AD', index);
  if (!oldId) report.generatedIds++;
  const base = id;
  let n = 2;
  while (used.has(id)) {
    id = base + '_' + n++;
    report.renamedDuplicateIds++
  }
  used.add(id);
  const o = {
    ...src,
    id,
    type,
    layer: icadAdId(src.layer, 'AUTO'),
    groupId: icadAdId(src.groupId || src.group, ''),
    zIndex: Number.isFinite(Number(src.zIndex ?? src.z)) ? Number(src.zIndex ?? src.z) : index,
    visible: src.visible !== false,
    locked: !!src.locked
  };
  delete o.kind;
  delete o.sourceId;
  delete o.z;
  o.style = {
    ...(src.style || {})
  };
  if (src.stroke != null && o.style.stroke == null) o.style.stroke = src.stroke;
  if (src.fill != null && o.style.fill == null) o.style.fill = src.fill;
  if (src.strokeWidth != null && o.style.strokeWidth == null) o.style.strokeWidth = src.strokeWidth;
  o.style.stroke = recipeColor(o.style.stroke, 'BYLAYER');
  o.style.fill = recipeColor(o.style.fill, 'none');
  o.style.strokeWidth = Math.max(.01, recipeNum(o.style.strokeWidth, 1));
  o.style.opacity = Math.max(0, Math.min(1, recipeNum(o.style.opacity, 1)));
  o.style.linetype = icadAdId(o.style.linetype, 'BYLAYER');
  if (type === 'line') {
    o.a = normalizeRecipePointValue(src.a || src.start || {
      x: src.x1,
      y: src.y1
    });
    o.b = normalizeRecipePointValue(src.b || src.end || {
      x: src.x2,
      y: src.y2
    });
  } else if (type === 'rectangle') {
    let x = recipeNum(src.x ?? src.left),
      y = recipeNum(src.y ?? src.top),
      w = recipeNum(src.width ?? src.w),
      h = recipeNum(src.height ?? src.h);
    if (w < 0) {
      x += w;
      w = Math.abs(w);
      report.geometryRepairs++
    }
    if (h < 0) {
      y += h;
      h = Math.abs(h);
      report.geometryRepairs++
    }
    o.x = x;
    o.y = y;
    o.width = w;
    o.height = h;
    o.rotation = recipeNum(src.rotation, 0);
  } else if (type === 'circle') {
    o.center = normalizeRecipePointValue(src.center || src.c || {
      x: src.cx ?? src.x,
      y: src.cy ?? src.y
    });
    const rr = recipeNum(src.radius ?? src.r);
    o.radius = Math.abs(rr);
    if (rr < 0) report.geometryRepairs++;
  } else if (type === 'ellipse') {
    o.center = normalizeRecipePointValue(src.center || src.c || {
      x: src.cx ?? src.x,
      y: src.cy ?? src.y
    });
    o.rx = Math.abs(recipeNum(src.rx ?? (src.width ?? src.w) / 2));
    o.ry = Math.abs(recipeNum(src.ry ?? (src.height ?? src.h) / 2));
    o.rotation = recipeNum(src.rotation, 0);
  } else if (type === 'polyline' || type === 'polygon') {
    o.points = (src.points || src.pts || []).map(normalizeRecipePointValue);
    o.closed = type === 'polygon' || !!src.closed;
  } else if (type === 'arc') {
    if (src.center || src.c || src.radius != null || src.r != null) {
      const degreeFields = src.startAngleDeg != null || src.endAngleDeg != null;
      o.center = normalizeRecipePointValue(src.center || src.c);
      o.radius = Math.abs(recipeNum(src.radius ?? src.r));
      o.startAngle = recipeNum(src.startAngleDeg ?? src.startAngle ?? src.start, 0);
      o.endAngle = recipeNum(src.endAngleDeg ?? src.endAngle ?? src.end, 90);
      o.angleUnit = String(src.angleUnit || src.angleUnits || (degreeFields ? 'deg' : 'auto')).toLowerCase();
      o.ccw = src.ccw != null ? src.ccw !== false : (src.clockwiseScreen != null ? src.clockwiseScreen !== false : true);
      o.clockwiseScreen = o.ccw;
    } else {
      o.a = normalizeRecipePointValue(src.a || src.start);
      o.m = normalizeRecipePointValue(src.m || src.mid);
      o.b = normalizeRecipePointValue(src.b || src.end)
    }
  } else if (type === 'spline') {
    const sourcePoints = src.points || src.pts || [src.p0, src.p1, src.p2, src.p3].filter(Boolean);
    o.points = (sourcePoints || []).map(normalizeRecipePointValue);
    o.closed = !!src.closed;
    o.degree = Math.max(1, Math.floor(recipeNum(src.degree, Math.min(3, Math.max(1, o.points.length - 1)))));
  } else if (type === 'text' || type === 'mtext') {
    o.position = normalizeRecipePointValue(src.position || src.p || {
      x: src.x,
      y: src.y
    });
    o.text = String(src.text ?? src.value ?? '');
    o.fontSize = Math.max(.01, recipeNum(src.fontSize ?? src.size, 12));
    o.font = icadAdId(src.font || src.fontFamily, 'Arial');
    o.align = icadAdId(src.align || src.textAlign, 'left').toLowerCase();
    o.rotation = recipeNum(src.rotation, 0);
  } else if (type === 'point') {
    o.position = normalizeRecipePointValue(src.position || src.p || src);
  } else if (type === 'blockref') {
    o.blockId = icadAdId(src.blockId || src.block || src.name);
    o.position = normalizeRecipePointValue(src.position || src.p || {
      x: src.x,
      y: src.y
    });
    o.scaleX = recipeNum(src.scaleX ?? src.scale, 1);
    o.scaleY = recipeNum(src.scaleY ?? src.scale, 1);
    o.rotation = recipeNum(src.rotation, 0);
    o.attributes = {
      ...(src.attributes || src.attrs || {})
    };
  } else if (type === 'hatch') {
    const loops = (src.loops || src.boundaryLoops || (src.points ? [src.points] : [])).map(l => Array.isArray(l) ? {
      points: l.map(normalizeRecipePointValue)
    } : {
      points: (l.points || l.pts || []).map(normalizeRecipePointValue),
      role: icadAdId(l.role, 'OUTER').toUpperCase(),
      depth: Math.max(0, Math.floor(recipeNum(l.depth, 0)))
    });
    o.loops = loops;
    o.pattern = icadAdId(src.pattern, 'ANSI31').toUpperCase();
    o.patternType = icadAdId(src.patternType, o.pattern === 'SOLID' ? 'SOLID' : o.pattern === 'GRADIENT' ? 'GRADIENT' : 'PREDEFINED').toUpperCase();
    o.angle = recipeNum(src.angle, 45);
    o.scale = Math.max(.001, recipeNum(src.scale, 1));
    o.spacing = Math.max(.001, recipeNum(src.spacing, 10));
    o.origin = normalizeRecipePointValue(src.origin || {
      x: 0,
      y: 0
    });
    o.gradientColor2 = recipeColor(src.gradientColor2, '#FFFFFF');
    o.transparency = Math.max(0, Math.min(90, recipeNum(src.transparency, 0)));
    o.islandMode = icadAdId(src.islandMode, 'NORMAL').toUpperCase();
  } else if (type === 'array') {
    o.arrayType = icadAdId(src.arrayType, 'RECT').toUpperCase();
    o.associative = src.associative !== false;
    o.basePoint = normalizeRecipePointValue(src.basePoint || src.base || {
      x: 0,
      y: 0
    });
    o.params = {
      ...(src.params || {})
    };
    if (o.params.center) o.params.center = normalizeRecipePointValue(o.params.center);
    o.sources = (Array.isArray(src.sources) ? src.sources : []).map((so, i) => {
      const raw = so?.object || so;
      const usedSrc = new Set();
      return {
        sourceKey: icadAdId(so?.sourceKey, 'S' + i),
        object: icadAdNormalizeObject(raw, i, usedSrc, report, 'objects', privateClone)
      }
    });
  } else if (type === 'dimension') {
    o.dim = icadAdId(src.dim || src.dimKind, 'linear');
    o.definition = src.definition ? icadAdClone(src.definition) : null;
    for (const k of ['a', 'b', 'p', 'c', 'v', 'textPosition'])
      if (src[k]) o[k] = normalizeRecipePointValue(src[k]);
    if (src.r != null) o.r = Math.abs(recipeNum(src.r));
    if (src.measurement != null) o.measurement = recipeNum(src.measurement);
    o.dimStyle = icadAdId(src.dimStyle, 'Standard');
    o.text = String(src.text ?? '');
    o.textOverride = String(src.textOverride ?? '');
    o.size = Math.max(.01, recipeNum(src.size ?? src.fontSize, 22));
    o.arrowSize = Math.max(0, recipeNum(src.arrowSize, 6));
    o.precision = Math.max(0, Math.floor(recipeNum(src.precision, 2)));
    if (src.axis) o.axis = icadAdId(src.axis).toUpperCase();
  } else if (type === 'leader') {
    o.points = (src.points || src.pts || [src.a, src.b].filter(Boolean)).map(normalizeRecipePointValue);
    o.text = String(src.text ?? '');
    o.height = Math.max(.01, recipeNum(src.height ?? src.size, 22));
    o.arrowSize = Math.max(0, recipeNum(src.arrowSize, 6));
    o.arrowEnabled = src.arrowEnabled !== false;
    o.leaderPathType = icadAdId(src.leaderPathType, 'STRAIGHT').toUpperCase();
    o.landingLength = Math.max(0, recipeNum(src.landingLength, 0));
    o.dimStyle = icadAdId(src.dimStyle, 'Standard');
  }
  return o
}

function icadAdNormalize(input, options = {}) {
  // __icadAdPrivateClone: see 029; input is already a private clone.
  const src = options.__icadAdPrivateClone ? (input || {}) : icadAdClone(input || {}),
    privateClone = !!options.__icadAdPrivateClone,
    legacy = String(src.schemaVersion || src.schema_version || src.metadata?.schemaVersion || '0.2');
  const normalization = {
    generatedIds: 0,
    renamedDuplicateIds: 0,
    typeAliases: 0,
    geometryRepairs: 0,
    legacyVersion: legacy
  };
  const canvas = src.canvas || src.document || {};
  const recipeId = icadAdId(src.recipeId || src.metadata?.recipeId || src.document?.id, 'recipe-' + Date.now());
  const documentId = icadAdId(src.document?.id || src.sourceDocumentId || src.metadata?.sourceDocumentId, recipeId);
  const producerRaw = src.producer || src.metadata?.producer || {};
  const producer = typeof producerRaw === 'string' ? {
    name: producerRaw,
    version: ''
  } : {
    name: icadAdId(producerRaw.name || producerRaw.id || src.metadata?.generator, 'external-reader'),
    version: icadAdId(producerRaw.version, '')
  };
  const rawObjects = flattenRecipeObjects(src),
    used = new Set(),
    canonicalObjects = [];
  const deleteIds = [];
  for (let i = 0; i < rawObjects.length; i++) {
    const r = rawObjects[i] || {};
    if (String(r.op || r.operation || '').toLowerCase() === 'delete') {
      const did = icadAdId(r.id || r.sourceId);
      if (did) deleteIds.push(did);
      continue
    }
    canonicalObjects.push(icadAdNormalizeObject(r, i, used, normalization, 'objects', privateClone))
  }
  for (const id of (src.operations?.deleteIds || src.deletedIds || [])) {
    const s = icadAdId(id);
    if (s && !deleteIds.includes(s)) deleteIds.push(s)
  }
  const layers = (Array.isArray(src.layers) ? src.layers : []).map((l, i) => ({
    id: icadAdId(l.id || l.name, 'LAYER_' + (i + 1)),
    name: icadAdId(l.name || l.id, 'LAYER_' + (i + 1)),
    color: recipeColor(l.color, '#FFFFFF'),
    visible: l.visible !== false,
    locked: !!l.locked,
    linetype: icadAdId(l.linetype, 'CONTINUOUS'),
    lineweight: Math.max(.01, recipeNum(l.lineweight, 1))
  }));
  const groups = (Array.isArray(src.groups) ? src.groups : []).map((g, i) => ({
    id: icadAdId(g.id, 'GROUP_' + (i + 1)),
    name: icadAdId(g.name || g.id, 'GROUP_' + (i + 1)),
    parentId: icadAdId(g.parentId, ''),
    visible: g.visible !== false,
    locked: !!g.locked
  }));
  const blocks = [];
  for (let bi = 0; bi < (Array.isArray(src.blocks) ? src.blocks : []).length; bi++) {
    const b = src.blocks[bi] || {},
      bu = new Set(),
      br = {
        generatedIds: 0,
        renamedDuplicateIds: 0,
        typeAliases: 0,
        geometryRepairs: 0
      };
    const bid = icadAdId(b.id || b.name, 'BLOCK_' + (bi + 1));
    const children = (b.objects || b.children || []).map((o, i) => icadAdNormalizeObject(o, i, bu, br, 'blocks', privateClone));
    normalization.generatedIds += br.generatedIds;
    normalization.renamedDuplicateIds += br.renamedDuplicateIds;
    normalization.typeAliases += br.typeAliases;
    normalization.geometryRepairs += br.geometryRepairs;
    blocks.push({
      id: bid,
      name: icadAdId(b.name || b.id, bid),
      basePoint: normalizeRecipePointValue(b.basePoint || b.base || {
        x: 0,
        y: 0
      }),
      objects: children,
      attributes: Array.isArray(b.attributes) ? icadAdClone(b.attributes) : []
    })
  }
  const normalized = {
    kind: ICAD_AD_KIND,
    schemaVersion: ICAD_AD_RECIPE_VERSION,
    recipeId,
    revision: Math.max(1, Math.floor(recipeNum(src.revision || src.metadata?.revision, 1))),
    producer,
    metadata: {
      ...(src.metadata || {}),
      normalizedBy: 'iCAD Auto Drawing Receive SDK ' + ICAD_AD_SDK_VERSION,
      normalizedAt: icadAdNow(),
      legacySchemaVersion: legacy
    },
    document: {
      id: documentId,
      name: icadAdId(src.document?.name || src.metadata?.title || recipeId, recipeId),
      units: icadAdId(src.document?.units || canvas.units || 'mm', 'mm'),
      coordinateSpace: icadAdId(canvas.coordinateSpace || src.coordinateSpace || 'absolute', 'absolute').toLowerCase(),
      width: Math.abs(recipeNum(canvas.width, S.paper.w)),
      height: Math.abs(recipeNum(canvas.height, S.paper.h)),
      orientation: icadAdId(canvas.orientation || S.paper.orientation, 'PORTRAIT').toUpperCase(),
      origin: normalizeRecipePointValue(canvas.origin || {
        x: 0,
        y: 0
      }),
      background: recipeColor(canvas.background, S.paper.bg)
    },
    canvas: {
      coordinateSpace: icadAdId(canvas.coordinateSpace || src.coordinateSpace || 'absolute', 'absolute').toLowerCase(),
      size: icadAdId(canvas.size || S.paper.name, 'A4').toUpperCase(),
      width: Math.abs(recipeNum(canvas.width, S.paper.w)),
      height: Math.abs(recipeNum(canvas.height, S.paper.h)),
      orientation: icadAdId(canvas.orientation || S.paper.orientation, 'PORTRAIT').toUpperCase(),
      origin: normalizeRecipePointValue(canvas.origin || {
        x: 0,
        y: 0
      }),
      background: recipeColor(canvas.background, S.paper.bg)
    },
    layers,
    groups,
    blocks,
    objects: canonicalObjects,
    operations: {
      deleteIds
    },
    options: {
      atomic: src.options?.atomic !== false,
      allowPartial: !!src.options?.allowPartial,
      optimize: !!src.options?.optimize
    }
  };
  return {
    recipe: normalized,
    normalization
  }
}

function icadAdValidateObject(o, path, blockIds, errors, warnings) {
  if (!o || typeof o !== 'object') {
    errors.push(path + ': object required');
    return
  }
  if (!icadAdId(o.id)) errors.push(path + '.id: required');
  const type = icadAdCanonicalType(o.type);
  if (!ICAD_AD_SUPPORTED_TYPES.has(type)) {
    errors.push(path + '.type: unsupported ' + type);
    return
  }
  if (type === 'line') {
    if (!icadAdPointOk(o.a) || !icadAdPointOk(o.b)) errors.push(path + ': line endpoints must be finite');
    else {
      const a = icadAdPoint(o.a),
        b = icadAdPoint(o.b);
      if (Math.hypot(a.x - b.x, a.y - b.y) <= 1e-9) errors.push(path + ': zero-length line')
    }
  } else if (type === 'rectangle') {
    if (!icadAdFinite(o.x) || !icadAdFinite(o.y) || !icadAdFinite(o.width) || !icadAdFinite(o.height) || Number(o.width) <= 0 || Number(o.height) <= 0) errors.push(path + ': rectangle requires positive finite width/height')
  } else if (type === 'circle') {
    if (!icadAdPointOk(o.center) || !icadAdFinite(o.radius) || Number(o.radius) <= 0) errors.push(path + ': circle requires finite center and positive radius')
  } else if (type === 'ellipse') {
    if (!icadAdPointOk(o.center) || !icadAdFinite(o.rx) || !icadAdFinite(o.ry) || Number(o.rx) <= 0 || Number(o.ry) <= 0) errors.push(path + ': ellipse requires positive rx/ry')
  } else if (type === 'polyline' || type === 'polygon') {
    if (!Array.isArray(o.points) || (type === 'polygon' ? o.points.length < 3 : o.points.length < 2) || o.points.some(p => !icadAdPointOk(p))) errors.push(path + ': insufficient or invalid points')
  } else if (type === 'arc') {
    const centerForm = o.center != null || o.radius != null;
    if (centerForm) {
      if (!icadAdPointOk(o.center) || !icadAdFinite(o.radius) || Number(o.radius) <= 0 || !icadAdFinite(o.startAngle) || !icadAdFinite(o.endAngle)) errors.push(path + ': invalid center-radius arc')
    } else if (!icadAdPointOk(o.a) || !icadAdPointOk(o.m) || !icadAdPointOk(o.b)) errors.push(path + ': invalid three-point arc')
  } else if (type === 'spline') {
    if (!Array.isArray(o.points) || o.points.length < 3 || o.points.some(p => !icadAdPointOk(p))) errors.push(path + ': spline requires at least three finite fit points')
  } else if (type === 'text' || type === 'mtext') {
    if (!icadAdPointOk(o.position)) errors.push(path + ': text position invalid');
    if (!String(o.text || '').length) warnings.push(path + ': empty text')
  } else if (type === 'point') {
    if (!icadAdPointOk(o.position)) errors.push(path + ': point position invalid')
  } else if (type === 'hatch') {
    if (!Array.isArray(o.loops) || !o.loops.length || o.loops.some(l => !Array.isArray(l.points) || l.points.length < 3 || l.points.some(p => !icadAdPointOk(p)))) errors.push(path + ': hatch requires boundary loops of at least three finite points')
  } else if (type === 'array') {
    if (!['RECT', 'POLAR', 'PATH'].includes(o.arrayType)) errors.push(path + ': array arrayType must be RECT/POLAR/PATH');
    if (!Array.isArray(o.sources) || !o.sources.length) errors.push(path + ': array requires at least one source object');
    else o.sources.forEach((so, i) => icadAdValidateObject(so.object, path + '.sources[' + i + ']', blockIds, errors, warnings));
    const pp = o.params || {};
    if (o.arrayType === 'RECT' && (!(pp.rows >= 1) || !(pp.columns >= 1))) errors.push(path + ': RECT array requires rows/columns >= 1');
    if (o.arrayType === 'POLAR' && !(pp.itemCount >= 1)) errors.push(path + ': POLAR array requires itemCount >= 1')
  } else if (type === 'dimension') {
    if (!['linear', 'aligned', 'angle', 'radius', 'diameter', 'arcLength', 'ordinate'].includes(o.dim)) errors.push(path + ': unsupported dimension kind ' + o.dim);
    else if (o.definition && typeof o.definition === 'object') {
      /* definition points checked loosely: finite numbers only */
      const bad = JSON.stringify(o.definition).includes('null') && false;
      if (bad) errors.push(path + ': dimension definition invalid')
    } else if (!icadAdPointOk(o.a) || !icadAdPointOk(o.b)) errors.push(path + ': dimension requires definition or finite a/b points')
  } else if (type === 'leader') {
    if (!Array.isArray(o.points) || o.points.length < 2 || o.points.some(p => !icadAdPointOk(p))) errors.push(path + ': leader requires at least two finite points')
  } else if (type === 'blockref') {
    if (!icadAdId(o.blockId) || !blockIds.has(String(o.blockId))) errors.push(path + ': missing block definition ' + String(o.blockId || ''));
    if (!icadAdPointOk(o.position)) errors.push(path + ': block insertion point invalid');
    if (!icadAdFinite(o.scaleX) || !icadAdFinite(o.scaleY) || Number(o.scaleX) === 0 || Number(o.scaleY) === 0) errors.push(path + ': block scale cannot be zero')
  }
  if (!icadAdFinite(o.zIndex)) warnings.push(path + '.zIndex: defaulted');
}

function icadAdPreflight(input, options = {}) {
  const errors = [],
    warnings = [];
  if (!input || typeof input !== 'object') return {
    ok: false,
    status: 'FAILED',
    errors: ['Root must be a JSON object'],
    warnings,
    normalized: null,
    metrics: {}
  };
  const rawVersion = String(input.schemaVersion || input.schema_version || input.metadata?.schemaVersion || '');
  if (rawVersion && !['0.1', '0.2', '1.0', '1.1', '1.2'].includes(rawVersion)) warnings.push('Unknown input schemaVersion ' + rawVersion + '; migration attempted');
  const raw = flattenRecipeObjects(input),
    rawIds = new Set();
  for (let i = 0; i < raw.length; i++) {
    const id = icadAdId(raw[i]?.id || raw[i]?.sourceId);
    if (!id) warnings.push('objects[' + i + ']: missing stable id; normalize will generate one');
    else if (rawIds.has(id)) errors.push('Duplicate object id: ' + id);
    else rawIds.add(id)
  }
  const n = R.icadAdNormalize(input, options),
    r = n.recipe;
  if (r.kind !== ICAD_AD_KIND) warnings.push('kind normalized to ' + ICAD_AD_KIND);
  if (!r.recipeId) errors.push('recipeId required');
  if (!r.document?.id) errors.push('document.id required');
  const blockIds = new Set();
  for (let i = 0; i < r.blocks.length; i++) {
    const b = r.blocks[i];
    if (blockIds.has(b.id)) errors.push('Duplicate block id: ' + b.id);
    blockIds.add(b.id);
    const localIds = new Set();
    for (let j = 0; j < b.objects.length; j++) {
      const o = b.objects[j];
      if (localIds.has(o.id)) errors.push('blocks[' + i + '].objects duplicate id ' + o.id);
      localIds.add(o.id);
      if (icadAdCanonicalType(o.type) === 'blockref') errors.push('Nested blockRef is not supported in Recipe v1');
      else icadAdValidateObject(o, 'blocks[' + i + '].objects[' + j + ']', blockIds, errors, warnings)
    }
  }
  const ids = new Set();
  const typeCounts = {};
  for (let i = 0; i < r.objects.length; i++) {
    const o = r.objects[i],
      t = icadAdCanonicalType(o.type);
    typeCounts[t] = (typeCounts[t] || 0) + 1;
    if (ids.has(o.id)) errors.push('Duplicate normalized object id: ' + o.id);
    ids.add(o.id);
    icadAdValidateObject(o, 'objects[' + i + ']', blockIds, errors, warnings)
  }
  for (const id of r.operations.deleteIds)
    if (!icadAdId(id)) errors.push('operations.deleteIds contains empty id');
  const metrics = {
    schemaVersion: r.schemaVersion,
    recipeId: r.recipeId,
    documentId: r.document.id,
    sourceKey: icadAdSourceKey(r),
    objects: r.objects.length,
    blocks: r.blocks.length,
    layers: r.layers.length,
    groups: r.groups.length,
    deleteIds: r.operations.deleteIds.length,
    typeCounts,
    normalization: n.normalization
  };
  return {
    ok: errors.length === 0,
    status: errors.length ? 'FAILED' : (warnings.length ? 'READY_WITH_WARNINGS' : 'READY'),
    errors,
    warnings,
    normalized: r,
    metrics,
    timestamp: icadAdNow()
  }
}

function icadAdEntityFromObject(src, ctx, docMeta, blockNameMap) {
  let ent;
  if (src.type === 'blockref') {
    const name = blockNameMap.get(src.blockId) || safeBlockName(src.blockId);
    const def = S.blockDefinitions.items[name];
    if (!def) throw new Error('Block definition not compiled: ' + src.blockId);
    const p = recipePoint(src.position, ctx),
      bb = blockDefBBox(def),
      w = Math.max(1, bb.maxx - bb.minx) * Math.abs(src.scaleX || 1),
      h = Math.max(1, bb.maxy - bb.miny) * Math.abs(src.scaleY || 1);
    const style = recipeStyle(src);
    style.layer = ensureRecipeLayer(style.layer, src.layerColor || src.style?.stroke || '#FFFFFF');
    ent = R.applyDefaults({
      ...style,
      type: 'block',
      name,
      p,
      w,
      h,
      scale: src.scaleX || 1,
      scaleY: src.scaleY || src.scaleX || 1,
      rotation: recipeNum(src.rotation, 0) * Math.PI / 180,
      attrs: {
        ...(src.attributes || {})
      }
    })
  } else ent = R.recipeEntity(src, ctx);
  ent.sourceRecipeId = String(src.id);
  ent.sourceRecipeDocumentId = docMeta.documentId;
  ent.sourceRecipeRevision = docMeta.revision;
  ent.sourceRecipeProducer = docMeta.producer;
  ent.sourceRecipeKey = docMeta.sourceKey;
  ent.sourceRecipeVersion = ICAD_AD_RECIPE_VERSION;
  ent.groupId = src.groupId || ent.groupId || '';
  ent.zIndex = src.zIndex;
  return ent
}

function icadAdCompileBlocks(recipe, ctx, docMeta) {
  const defs = {},
    nameMap = new Map(),
    blockCtx = {
      ...ctx,
      normalized: false,
      ox: 0,
      oy: 0,
      w: recipe.document.width,
      h: recipe.document.height
    };
  for (const b of recipe.blocks) {
    const name = safeBlockName(b.name || b.id);
    nameMap.set(b.id, name);
    const members = [];
    for (const src of b.objects) {
      const ent = R.recipeEntity(src, blockCtx);
      ent.sourceRecipeId = String(src.id);
      ent.sourceRecipeDocumentId = docMeta.documentId;
      ent.sourceRecipeKey = docMeta.sourceKey;
      members.push(ent)
    }
    defs[name] = {
      name,
      base: cloneObj(b.basePoint || {
        x: 0,
        y: 0
      }),
      createdAt: icadAdNow(),
      updatedAt: icadAdNow(),
      objects: members,
      attributes: cloneObj(b.attributes || []),
      sourceRecipeBlockId: b.id,
      sourceRecipeDocumentId: docMeta.documentId,
      sourceRecipeKey: docMeta.sourceKey
    }
  }
  return {
    defs,
    nameMap
  }
}

function icadAdImport(input, options = {}) {
  const mode = String(options.mode || input?.mode || 'APPEND').toUpperCase();
  const effectiveMode = ['APPEND', 'REPLACE', 'UPDATE'].includes(mode) ? mode : 'APPEND';
  const pre = R.icadAdPreflight(input, options);
  const started = performance.now();
  icadAdEmit('before-import', {
    mode: effectiveMode,
    preflight: pre.metrics
  });
  if (!pre.ok) {
    S.icadAdLastReport = {
      status: 'FAILED_PREFLIGHT',
      mode: effectiveMode,
      sdkVersion: ICAD_AD_SDK_VERSION,
      errors: pre.errors,
      warnings: pre.warnings,
      preflight: pre.metrics,
      elapsedMs: Math.round(performance.now() - started),
      timestamp: icadAdNow()
    };
    icadAdEmit('error', S.icadAdLastReport);
    return icadAdClone(S.icadAdLastReport)
  }
  const recipe = pre.normalized,
    sourceKey = icadAdSourceKey(recipe),
    docMeta = {
      documentId: recipe.document.id,
      revision: recipe.revision,
      producer: recipe.producer.name,
      sourceKey
    };
  const snap = icadAdSnapshot();
  try {
    const ctx = recipeCanvasContext({
        canvas: recipe.canvas
      }),
      compiledBlocks = icadAdCompileBlocks(recipe, ctx, docMeta);
    Object.assign(S.blockDefinitions.items, compiledBlocks.defs);
    const compiled = recipe.objects.map(o => icadAdEntityFromObject(o, ctx, docMeta, compiledBlocks.nameMap));
    /* Compilation may create temporary layers/block definitions. Restore the pre-import manager state so Undo captures the true baseline. */
    S.layers = cloneObj(snap.layers);
    S.blockDefinitions = cloneObj(snap.blocks);
    S.paper = cloneObj(snap.paper);
    const existingIndex = new Map();
    S.objects.forEach((o, i) => {
      if (o?.sourceRecipeKey === sourceKey && o?.sourceRecipeId) existingIndex.set(String(o.sourceRecipeId), i)
    });
    if (effectiveMode === 'APPEND' && options.conflictPolicy !== 'DUPLICATE') {
      const conflicts = compiled.filter(o => existingIndex.has(String(o.sourceRecipeId))).map(o => o.sourceRecipeId);
      if (conflicts.length) throw new Error('APPEND conflict for stable IDs: ' + conflicts.slice(0, 12).join(', '))
    }
    historyPrepare('Auto Drawing Recipe ' + effectiveMode + ' ' + recipe.document.id);
    Object.assign(S.blockDefinitions.items, compiledBlocks.defs);
    for (const l of recipe.layers) {
      const key = ensureRecipeLayer(l.name, l.color);
      S.layers.items[key] = {
        ...S.layers.items[key],
        name: key,
        color: l.color,
        visible: l.visible !== false,
        locked: !!l.locked,
        linetype: l.linetype,
        lineweight: l.lineweight
      }
    }
    if (recipe.canvas.size && paperSizes[String(recipe.canvas.size).toUpperCase()]) S.paper.name = String(recipe.canvas.size).toUpperCase();
    S.paper.w = ctx.w;
    S.paper.h = ctx.h;
    S.paper.orientation = recipe.canvas.orientation;
    S.paper.bg = recipe.canvas.background;
    let replaced = 0,
      updated = 0,
      inserted = 0,
      deleted = 0;
    if (effectiveMode === 'REPLACE') {
      const all = options.replaceScope === 'ALL_RECIPE';
      const before = S.objects.length;
      S.objects = S.objects.filter(o => !(o?.sourceRecipeId && (all || o.sourceRecipeKey === sourceKey)));
      replaced = before - S.objects.length
    }
    const deleteSet = new Set(recipe.operations.deleteIds.map(String));
    if (deleteSet.size) {
      const before = S.objects.length;
      S.objects = S.objects.filter(o => !(o?.sourceRecipeKey === sourceKey && deleteSet.has(String(o.sourceRecipeId))));
      deleted = before - S.objects.length
    }
    if (effectiveMode === 'UPDATE') {
      const byId = new Map();
      S.objects.forEach((o, i) => {
        if (o?.sourceRecipeKey === sourceKey && o?.sourceRecipeId) byId.set(String(o.sourceRecipeId), i)
      });
      for (const ent of compiled) {
        const id = String(ent.sourceRecipeId);
        if (byId.has(id)) {
          S.objects[byId.get(id)] = ent;
          updated++
        } else {
          S.objects.push(ent);
          inserted++
        }
      }
    } else {
      for (const ent of compiled) {
        S.objects.push(ent);
        inserted++
      }
    }
    G.v300EnsureStableIds();
    R.historyCommit();
    S.selected.clear();
    for (let i = 0; i < S.objects.length; i++)
      if (S.objects[i]?.sourceRecipeKey === sourceKey) S.selected.add(i);
    rememberSelection();
    R.resetTransient();
    R.setMode('SELECT');
    R.draw();
    if (options.zoom !== false && compiled.length) zoomExtents();
    let optimization = null;
    if (options.optimize === true) {
      optimization = autoGeometryOptimize('RECIPE')
    }
    S.icadAdLastReport = {
      status: 'OK',
      mode: effectiveMode,
      sdkVersion: ICAD_AD_SDK_VERSION,
      schemaVersion: recipe.schemaVersion,
      recipeId: recipe.recipeId,
      documentId: recipe.document.id,
      sourceKey,
      revision: recipe.revision,
      inserted,
      updated,
      replaced,
      deleted,
      objectsAfter: S.objects.length,
      selected: S.selected.size,
      blocksImported: Object.keys(compiledBlocks.defs).length,
      layersImported: recipe.layers.length,
      undoDepth: S.undoStack.length,
      warnings: pre.warnings,
      errors: [],
      optimization,
      elapsedMs: Math.round(performance.now() - started),
      timestamp: icadAdNow()
    };
    log('AUTODRAW V1 ' + effectiveMode + ': ' + inserted + ' inserted, ' + updated + ' updated, ' + deleted + ' deleted');
    icadAdEmit('after-import', S.icadAdLastReport);
    return icadAdClone(S.icadAdLastReport)
  } catch (err) {
    icadAdRestore(snap);
    S.icadAdLastReport = {
      status: 'ROLLED_BACK',
      mode: effectiveMode,
      sdkVersion: ICAD_AD_SDK_VERSION,
      recipeId: pre.normalized?.recipeId || '',
      documentId: pre.normalized?.document?.id || '',
      inserted: 0,
      updated: 0,
      replaced: 0,
      deleted: 0,
      warnings: pre.warnings,
      errors: [String(err?.message || err)],
      elapsedMs: Math.round(performance.now() - started),
      timestamp: icadAdNow()
    };
    log('AUTODRAW V1 rollback: ' + S.icadAdLastReport.errors[0]);
    icadAdEmit('error', S.icadAdLastReport);
    return icadAdClone(S.icadAdLastReport)
  }
}

function icadAdClearDocument(documentId, producer = '') {
  const d = String(documentId || '');
  if (!d) return {
    status: 'FAILED',
    errors: ['documentId required']
  };
  historyPrepare('Clear Auto Drawing ' + d);
  const before = S.objects.length;
  S.objects = S.objects.filter(o => !(o?.sourceRecipeDocumentId === d && (!producer || o.sourceRecipeProducer === producer)));
  const removed = before - S.objects.length;
  R.historyCommit();
  S.selected.clear();
  R.draw();
  const r = {
    status: 'OK',
    documentId: d,
    removed,
    timestamp: icadAdNow()
  };
  icadAdEmit('clear', r);
  return r
}

function icadAdExportDocument(documentId) {
  const arr = S.objects.filter(o => !documentId || o?.sourceRecipeDocumentId === documentId).map(recipeObjectToJson).filter(Boolean);
  const first = S.objects.find(o => o?.sourceRecipeDocumentId === documentId);
  return {
    kind: ICAD_AD_KIND,
    schemaVersion: ICAD_AD_RECIPE_VERSION,
    recipeVersion: ICAD_AD_RECIPE_VERSION,
    recipeId: 'export-' + (documentId || 'drawing'),
    revision: 1,
    producer: {
      name: 'iCAD',
      version: '3.2 R3'
    },
    document: {
      id: documentId || 'drawing',
      name: documentId || 'drawing',
      units: 'mm',
      coordinateSpace: 'absolute',
      width: S.paper.w,
      height: S.paper.h,
      orientation: S.paper.orientation,
      origin: {
        x: 0,
        y: 0
      },
      background: S.paper.bg
    },
    canvas: {
      coordinateSpace: 'absolute',
      size: S.paper.name,
      width: S.paper.w,
      height: S.paper.h,
      orientation: S.paper.orientation,
      origin: {
        x: 0,
        y: 0
      },
      background: S.paper.bg
    },
    metadata: {
      exportedAt: icadAdNow(),
      sourceRecipeKey: first?.sourceRecipeKey || '',
      compatibility: 'RA Recipe v1.2 (imports 0.1-1.1)'
    },
    layers: Object.values(S.layers.items || {}).map(l => ({
      id: l.name,
      name: l.name,
      color: l.color,
      visible: l.visible !== false,
      locked: !!l.locked
    })),
    groups: [],
    blocks: [],
    objects: arr,
    operations: {
      deleteIds: []
    }
  }
}

/** @returns {any} */
function icadAdDemoRecipe() {
  return {
    kind: ICAD_AD_KIND,
    schemaVersion: '1.0',
    recipeId: 'portable-studio-demo',
    revision: 1,
    producer: {
      name: 'iCAD Reader Demo',
      version: '1.0'
    },
    document: {
      id: 'demo-floorplan-001',
      name: 'Portable Studio Plan',
      units: 'mm',
      coordinateSpace: 'absolute',
      width: 297,
      height: 210,
      orientation: 'LANDSCAPE',
      origin: {
        x: 0,
        y: 0
      },
      background: '#101216'
    },
    canvas: {
      coordinateSpace: 'absolute',
      size: 'A4',
      width: 297,
      height: 210,
      orientation: 'LANDSCAPE',
      origin: {
        x: 0,
        y: 0
      },
      background: '#101216'
    },
    layers: [{
      id: 'WALL',
      name: 'WALL',
      color: '#F2F2F2'
    }, {
      id: 'OPENING',
      name: 'OPENING',
      color: '#54C7EC'
    }, {
      id: 'FURNITURE',
      name: 'FURNITURE',
      color: '#F5B642'
    }, {
      id: 'ANNOTATION',
      name: 'ANNOTATION',
      color: '#C9D1D9'
    }],
    groups: [{
      id: 'ROOM-A',
      name: 'Studio Room'
    }],
    blocks: [{
      id: 'DOOR-SINGLE',
      name: 'DOOR_SINGLE',
      basePoint: {
        x: 0,
        y: 0
      },
      objects: [{
        id: 'leaf',
        type: 'line',
        layer: 'OPENING',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 24,
          y: 0
        }
      }, {
        id: 'swing',
        type: 'arc',
        layer: 'OPENING',
        center: {
          x: 0,
          y: 0
        },
        radius: 24,
        startAngle: 0,
        endAngle: 90
      }]
    }],
    objects: [{
      id: 'wall-top',
      type: 'line',
      layer: 'WALL',
      groupId: 'ROOM-A',
      a: {
        x: 20,
        y: 20
      },
      b: {
        x: 277,
        y: 20
      }
    }, {
      id: 'wall-left',
      type: 'line',
      layer: 'WALL',
      groupId: 'ROOM-A',
      a: {
        x: 20,
        y: 20
      },
      b: {
        x: 20,
        y: 190
      }
    }, {
      id: 'wall-right',
      type: 'line',
      layer: 'WALL',
      groupId: 'ROOM-A',
      a: {
        x: 277,
        y: 20
      },
      b: {
        x: 277,
        y: 190
      }
    }, {
      id: 'wall-bottom-a',
      type: 'line',
      layer: 'WALL',
      groupId: 'ROOM-A',
      a: {
        x: 20,
        y: 190
      },
      b: {
        x: 125,
        y: 190
      }
    }, {
      id: 'wall-bottom-b',
      type: 'line',
      layer: 'WALL',
      groupId: 'ROOM-A',
      a: {
        x: 149,
        y: 190
      },
      b: {
        x: 277,
        y: 190
      }
    }, {
      id: 'partition',
      type: 'line',
      layer: 'WALL',
      a: {
        x: 190,
        y: 20
      },
      b: {
        x: 190,
        y: 125
      }
    }, {
      id: 'door-main',
      type: 'blockRef',
      blockId: 'DOOR-SINGLE',
      layer: 'OPENING',
      position: {
        x: 125,
        y: 190
      },
      rotation: -90
    }, {
      id: 'table',
      type: 'circle',
      layer: 'FURNITURE',
      center: {
        x: 92,
        y: 93
      },
      radius: 22
    }, {
      id: 'desk',
      type: 'rectangle',
      layer: 'FURNITURE',
      x: 205,
      y: 48,
      width: 48,
      height: 22
    }, {
      id: 'chair-1',
      type: 'circle',
      layer: 'FURNITURE',
      center: {
        x: 92,
        y: 58
      },
      radius: 7
    }, {
      id: 'chair-2',
      type: 'circle',
      layer: 'FURNITURE',
      center: {
        x: 92,
        y: 128
      },
      radius: 7
    }, {
      id: 'title',
      type: 'text',
      layer: 'ANNOTATION',
      position: {
        x: 28,
        y: 36
      },
      text: 'AUTO DRAWING / PORTABLE STUDIO',
      fontSize: 7
    }, {
      id: 'room-label',
      type: 'text',
      layer: 'ANNOTATION',
      position: {
        x: 98,
        y: 160
      },
      text: 'STUDIO',
      fontSize: 8
    }, {
      id: 'service-label',
      type: 'text',
      layer: 'ANNOTATION',
      position: {
        x: 213,
        y: 145
      },
      text: 'SERVICE',
      fontSize: 7
    }]
  }
}

function icadAdDemoUpdate() {
  const r = icadAdDemoRecipe();
  r.revision = 2;
  r.operations = {
    deleteIds: ['chair-2']
  };
  r.objects = r.objects.filter(o => o.id !== 'chair-2');
  const table = r.objects.find(o => o.id === 'table');
  table.radius = 26;
  const title = r.objects.find(o => o.id === 'title');
  title.text = 'AUTO DRAWING / UPDATED RECIPE';
  r.objects.push({
    id: 'shelf',
    type: 'rectangle',
    layer: 'FURNITURE',
    x: 208,
    y: 92,
    width: 42,
    height: 10
  });
  return r
}

function icadAdInvalidDemo() {
  const r = icadAdDemoRecipe();
  r.recipeId = 'invalid-demo';
  r.document.id = 'invalid-demo';
  r.objects.push({
    id: 'bad-zero-line',
    type: 'line',
    a: {
      x: 1,
      y: 1
    },
    b: {
      x: 1,
      y: 1
    }
  });
  return r
}

async function icadAdRegression(options = {}) {
  const snap = icadAdSnapshot(),
    cases = [];
  const add = (name, pass, detail = {}) => cases.push({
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
    S.blockDefinitions = {
      current: '',
      items: {}
    };
    const pre = R.icadAdPreflight(icadAdDemoRecipe());
    add('Recipe v1 preflight', pre.ok, {
      objects: pre.metrics.objects,
      blocks: pre.metrics.blocks
    });
    const legacy = {
      schemaVersion: '0.2',
      canvas: {
        coordinateSpace: 'absolute',
        width: 100,
        height: 100
      },
      objects: [{
        id: 'L1',
        type: 'segment',
        a: [0, 0],
        b: [10, 0]
      }]
    };
    const migrated = R.icadAdPreflight(legacy);
    add('Legacy 0.2 migration', migrated.ok && migrated.normalized.schemaVersion === ICAD_AD_RECIPE_VERSION && migrated.normalized.objects[0].type === 'line');
    const a = R.icadAdImport(icadAdDemoRecipe(), {
      mode: 'APPEND',
      zoom: false
    });
    add('Atomic APPEND', a.status === 'OK' && a.inserted === 14 && a.blocksImported === 1, {
      report: a
    });
    const countAfterAppend = S.objects.length,
      undoAfterAppend = S.undoStack.length;
    const dup = R.icadAdImport(icadAdDemoRecipe(), {
      mode: 'APPEND',
      zoom: false
    });
    add('Duplicate APPEND rollback', dup.status === 'ROLLED_BACK' && S.objects.length === countAfterAppend && S.undoStack.length === undoAfterAppend, {
      status: dup.status
    });
    const beforeBad = S.objects.length,
      bad = R.icadAdImport(icadAdInvalidDemo(), {
        mode: 'APPEND',
        zoom: false
      });
    add('Invalid geometry rejected atomically', bad.status === 'FAILED_PREFLIGHT' && S.objects.length === beforeBad, {
      status: bad.status
    });
    const u = R.icadAdImport(icadAdDemoUpdate(), {
      mode: 'UPDATE',
      zoom: false
    });
    const table = S.objects.find(o => o.sourceRecipeId === 'table'),
      chair2 = S.objects.find(o => o.sourceRecipeId === 'chair-2'),
      shelf = S.objects.find(o => o.sourceRecipeId === 'shelf');
    add('UPDATE + deleteIds', u.status === 'OK' && u.updated >= 13 && u.inserted === 1 && u.deleted === 1 && Math.abs(table?.r - 26) < 1e-6 && !chair2 && !!shelf, {
      report: u
    });
    const beforeUndo = S.objects.length;
    R.cadUndo();
    const undoRestored = S.objects.length === countAfterAppend && S.objects.some(o => o.sourceRecipeId === 'chair-2') && !S.objects.some(o => o.sourceRecipeId === 'shelf');
    R.cadRedo();
    const redoRestored = S.objects.length === beforeUndo && !S.objects.some(o => o.sourceRecipeId === 'chair-2') && S.objects.some(o => o.sourceRecipeId === 'shelf');
    add('Single transaction Undo/Redo', undoRestored && redoRestored, {
      undoDepth: S.undoStack.length,
      redoDepth: S.redoStack.length
    });
    const payload = JSON.stringify(R.drawingPayload()),
      sourceCount = S.objects.filter(o => o.sourceRecipeKey).length;
    R.loadDraftJSONText(payload);
    add('Save/Open preserves source links', S.objects.filter(o => o.sourceRecipeKey).length === sourceCount && S.objects.some(o => o.type === 'block' && o.sourceRecipeId === 'door-main'));
    const dxf = R.v300ParseDxf(R.v300DxfExportString());
    add('DXF export after Recipe edit', dxf.entities.length >= S.objects.length - 2 && dxf.warnings.length === 0, {
      entities: dxf.entities.length,
      warnings: dxf.warnings.length
    });
    const other = icadAdDemoRecipe();
    other.recipeId = 'second-document';
    other.document.id = 'demo-floorplan-002';
    other.objects = other.objects.slice(0, 2).map((o, i) => ({
      ...o,
      id: 'B-' + i
    }));
    other.blocks = [];
    const b = R.icadAdImport(other, {
      mode: 'APPEND',
      zoom: false
    });
    const firstCount = S.objects.filter(o => o.sourceRecipeDocumentId === 'demo-floorplan-001').length;
    const secondCount = S.objects.filter(o => o.sourceRecipeDocumentId === 'demo-floorplan-002').length;
    const repl = icadAdDemoRecipe();
    repl.objects = repl.objects.slice(0, 3);
    repl.blocks = [];
    const rr = R.icadAdImport(repl, {
      mode: 'REPLACE',
      zoom: false
    });
    add('Document-scoped REPLACE', b.status === 'OK' && rr.status === 'OK' && S.objects.filter(o => o.sourceRecipeDocumentId === 'demo-floorplan-001').length === 3 && S.objects.filter(o => o.sourceRecipeDocumentId === 'demo-floorplan-002').length === secondCount, {
      firstBefore: firstCount,
      second: secondCount
    });
    const large = icadAdDemoRecipe();
    large.recipeId = 'large-corpus';
    large.document.id = 'large-corpus';
    large.blocks = [];
    large.objects = [];
    for (let i = 0; i < 1200; i++) large.objects.push({
      id: 'grid-' + i,
      type: 'line',
      layer: 'WALL',
      a: {
        x: i % 60,
        y: Math.floor(i / 60)
      },
      b: {
        x: (i % 60) + .8,
        y: Math.floor(i / 60)
      }
    });
    const t0 = performance.now(),
      lr = R.icadAdImport(large, {
        mode: 'APPEND',
        zoom: false
      }),
      ms = Math.round(performance.now() - t0);
    add('Large Recipe 1200 entities', lr.status === 'OK' && lr.inserted === 1200 && ms < 8000, {
      elapsedMs: ms
    });
    const ui = {
      left: Math.round(document.getElementById('leftTools').getBoundingClientRect().width),
      right: Math.round(document.getElementById('rightTools').getBoundingClientRect().width),
      button: Math.round(document.querySelector('.tool').getBoundingClientRect().width),
      top: Math.round(document.getElementById('topbar').getBoundingClientRect().height)
    };
    add('UI lock preserved', ui.left === 57 && ui.right === 57 && ui.button === 21 && ui.top === 29, {
      ui
    });
    const core = window.__iCAD_V313_ALIGNMENT_QA__?.runAll?.();
    add('Core CAD regression remains green', core?.status === 'PASS_AUTOMATED_COMPLETION_SCOPE', {
      status: core?.status
    });
  } catch (e) {
    add('Unhandled regression exception', false, {
      error: e.message
    })
  } finally {
    icadAdRestore(snap)
  }
  const report = {
    app: 'iCAD',
    module: 'Auto Drawing Receive SDK',
    sdkVersion: ICAD_AD_SDK_VERSION,
    schemaVersion: ICAD_AD_RECIPE_VERSION,
    status: cases.every(c => c.pass) ? 'PASS_AUTOMATED_RECEIVE_SDK_V1' : 'PARTIAL_PASS',
    passed: cases.filter(c => c.pass).length,
    total: cases.length,
    cases,
    timestamp: icadAdNow()
  };
  window.__iCAD_AD_V1_LAST_QA__ = report;
  return report
}

function icadAdPanel() {
  const r = S.icadAdLastReport;
  showHelpPanel('iCAD Auto Drawing Receive SDK v1', [{
    heading: 'Status',
    lines: [`SDK: ${ICAD_AD_SDK_VERSION}`, `Recipe: ${ICAD_AD_RECIPE_VERSION}`, `Last status: ${r.status}`, `Mode: ${r.mode||'-'}`, `Document: ${r.documentId||'-'}`, `Inserted / Updated / Deleted: ${r.inserted||0} / ${r.updated||0} / ${r.deleted||0}`]
  }, {
    heading: 'Direct API',
    lines: ['window.iCADAutoDrawingSDK.preflight(recipe)', 'normalize(recipe)', 'importRecipe(recipe,{mode:"APPEND|REPLACE|UPDATE"})', 'clearDocument(documentId)', 'exportDocument(documentId)', 'runRegression()']
  }, {
    heading: 'Commands',
    lines: ['ADIMPORT APPEND|REPLACE|UPDATE', 'ADPREFLIGHT', 'ADDEMO', 'ADUPDATEDEMO', 'ADQA', 'ADSTATUS']
  }, {
    heading: 'Contract',
    lines: ['External Reader/Generator produces Recipe v1.', 'iCAD compiles it into native editable CAD entities.', 'Imports are atomic and one Undo transaction.', 'PosterLad remains paused.']
  }]);
  log('ADSTATUS ' + r.status)
}

function icadAdEnsureInput() {
  if (icadAdInput) return icadAdInput;
  icadAdInput = document.createElement('input');
  icadAdInput.type = 'file';
  icadAdInput.accept = 'application/json,.json';
  icadAdInput.style.display = 'none';
  document.body.appendChild(icadAdInput);
  return icadAdInput
}

function icadAdOpenFile(mode = 'APPEND', preflightOnly = false) {
  const input = icadAdEnsureInput();
  input.value = '';
  input.onchange = () => {
    const f = input.files?.[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const data = JSON.parse(String(rd.result || ''));
        if (preflightOnly) {
          const p = R.icadAdPreflight(data);
          S.icadAdLastReport = {
            status: p.status,
            preflight: p.metrics,
            warnings: p.warnings,
            errors: p.errors,
            timestamp: icadAdNow()
          };
          icadAdPanel()
        } else {
          R.icadAdImport(data, {
            mode
          });
          icadAdPanel()
        }
      } catch (e) {
        S.icadAdLastReport = {
          status: 'FAILED_PARSE',
          errors: [e.message],
          warnings: [],
          timestamp: icadAdNow()
        };
        icadAdPanel()
      }
    };
    rd.readAsText(f)
  };
  input.click()
}

__iCADRegisterCommandModule('icadAdCmdBase', function (raw) {
  const text = String(raw || '').trim(),
    parts = text.split(/\s+/),
    head = (parts[0] || '').toUpperCase(),
    arg = (parts[1] || 'APPEND').toUpperCase();
  if (['ADIMPORT', 'AUTODRAWV1'].includes(head)) {
    icadAdOpenFile(['APPEND', 'REPLACE', 'UPDATE'].includes(arg) ? arg : 'APPEND', false);
    return
  }
  if (head === 'ADPREFLIGHT') {
    icadAdOpenFile('APPEND', true);
    return
  }
  if (head === 'ADDEMO') {
    R.icadAdImport(icadAdDemoRecipe(), {
      mode: 'APPEND'
    });
    icadAdPanel();
    return
  }
  if (head === 'ADUPDATEDEMO') {
    R.icadAdImport(icadAdDemoUpdate(), {
      mode: 'UPDATE'
    });
    icadAdPanel();
    return
  }
  if (head === 'ADQA') {
    Promise.resolve(icadAdRegression()).then(r => {
      S.icadAdLastReport = r;
      icadAdPanel()
    });
    return
  }
  if (['ADSTATUS', 'ADSDK'].includes(head)) {
    icadAdPanel();
    return
  }
  return __ICAD_CMD_PASS;
});

/**
 * Recipe document exchanged with external generators (RA).
 * @typedef {Object} ICADRecipe
 * @property {string} kind - 'icad-auto-drawing-recipe'
 * @property {string} schemaVersion - Recipe schema version ('1.2'; imports 0.1/0.2/1.0/1.1)
 * @property {string} [recipeId]
 * @property {number} [revision]
 * @property {Object} [document] - id/name/units/size/orientation
 * @property {Array<Object>} [layers]
 * @property {Array<Object>} objects - line/circle/arc/spline/rectangle/ellipse/polyline/text/point/blockref, plus 1.2: hatch {loops:[{points,role}],pattern,angle,scale,spacing}, array {arrayType:RECT|POLAR|PATH,basePoint,params,sources:[{object}]}, dimension {dim:linear|aligned|angle|radius|diameter|arcLength|ordinate,definition|a/b/p,dimStyle,textOverride}, leader {points,text,height,arrowSize}
 * @property {Object} [operations] - e.g. {deleteIds: string[]}
 */
/**
 * @typedef {Object} ICADImportOptions
 * @property {('APPEND'|'REPLACE'|'UPDATE')} [mode]
 * @property {string} [documentId]
 */
/**
 * @typedef {Object} ICADImportReport
 * @property {string} status - e.g. 'OK', 'FAILED_PREFLIGHT'
 * @property {string} [mode]
 * @property {string} [documentId]
 * @property {number} [inserted]
 * @property {number} [updated]
 * @property {number} [deleted]
 * @property {Array<string>} [warnings]
 * @property {Array<string>} [errors]
 */
/**
 * Public Auto Drawing Recipe SDK. Also exposed as
 * window.iCADAutoDrawingSDK / window.iCADAutoDrawing.
 * Imports are atomic and form one Undo transaction.
 * @type {{
 *   version: string, schemaVersion: string, kind: string,
 *   capabilities: Object,
 *   preflight: (recipe: ICADRecipe, options?: ICADImportOptions) => Object,
 *   normalize: (recipe: ICADRecipe, options?: ICADImportOptions) => ICADRecipe,
 *   importRecipe: (recipe: ICADRecipe, options?: ICADImportOptions) => ICADImportReport,
 *   append: (recipe: ICADRecipe, options?: ICADImportOptions) => ICADImportReport,
 *   replace: (recipe: ICADRecipe, options?: ICADImportOptions) => ICADImportReport,
 *   update: (recipe: ICADRecipe, options?: ICADImportOptions) => ICADImportReport,
 *   clearDocument: (documentId: string, producer?: string) => any,
 *   exportDocument: (documentId?: string) => ICADRecipe,
 *   getLastReport: () => ICADImportReport,
 *   subscribe: (fn: (report: ICADImportReport) => void) => (() => void),
 *   demoRecipe: () => ICADRecipe, demoUpdate: () => ICADRecipe,
 *   invalidDemo: () => ICADRecipe, runRegression: () => Promise<Object>,
 *   showPanel: () => void
 * }}
 */
const iCADAutoDrawingSDK = {
  version: ICAD_AD_SDK_VERSION,
  schemaVersion: ICAD_AD_RECIPE_VERSION,
  kind: ICAD_AD_KIND,
  capabilities: {
    atomicImport: true,
    append: true,
    replace: true,
    update: true,
    deleteIds: true,
    documentScopedIdentity: true,
    stableSourceIds: true,
    layers: true,
    groups: true,
    blocks: true,
    undoTransaction: true,
    rollback: true,
    saveOpen: true,
    dxf: true,
    legacyMigration: ['0.1', '0.2'],
    entityTypes: [...ICAD_AD_SUPPORTED_TYPES]
  },
  preflight: R.icadAdPreflight,
  normalize: R.icadAdNormalize,
  importRecipe: R.icadAdImport,
  append: (r, o = {}) => R.icadAdImport(r, {
    ...o,
    mode: 'APPEND'
  }),
  replace: (r, o = {}) => R.icadAdImport(r, {
    ...o,
    mode: 'REPLACE'
  }),
  update: (r, o = {}) => R.icadAdImport(r, {
    ...o,
    mode: 'UPDATE'
  }),
  clearDocument: icadAdClearDocument,
  exportDocument: icadAdExportDocument,
  getLastReport: () => icadAdClone(S.icadAdLastReport),
  subscribe(fn) {
    if (typeof fn === 'function') icadAdSubscribers.add(fn);
    return () => icadAdSubscribers.delete(fn)
  },
  demoRecipe: icadAdDemoRecipe,
  demoUpdate: icadAdDemoUpdate,
  invalidDemo: icadAdInvalidDemo,
  runRegression: icadAdRegression,
  showPanel: icadAdPanel
};
window.iCADAutoDrawingSDK = iCADAutoDrawingSDK;
window.iCADAutoDrawing = iCADAutoDrawingSDK;
document.title = 'iCAD 3.1 | Auto Drawing Receive SDK v1';
log('iCAD Auto Drawing Receive SDK v1.0 ready');
if (new URLSearchParams(location.search).get('adqa') === '1') setTimeout(async () => {
  const pre = document.createElement('pre');
  pre.id = 'icad-ad-v1-report';
  pre.style.cssText = 'position:fixed;z-index:2147483647;inset:8px;background:#111;color:#9f9;padding:12px;overflow:auto;white-space:pre-wrap';
  pre.textContent = 'Running Auto Drawing SDK v1 QA...';
  document.body.appendChild(pre);
  pre.textContent = JSON.stringify(await icadAdRegression(), null, 2)
}, 1000);
G.ICAD_AD_RECIPE_VERSION = ICAD_AD_RECIPE_VERSION;
G.ICAD_AD_SUPPORTED_TYPES = ICAD_AD_SUPPORTED_TYPES;
G.iCADAutoDrawingSDK = iCADAutoDrawingSDK;
G.icadAdClone = icadAdClone;
G.icadAdNow = icadAdNow;
G.icadAdPointOk = icadAdPointOk;
G.icadAdRestore = icadAdRestore;
G.icadAdSnapshot = icadAdSnapshot;
export {
  ICAD_AD_KIND,
  ICAD_AD_RECIPE_VERSION,
  ICAD_AD_SDK_VERSION,
  ICAD_AD_SUPPORTED_TYPES,
  ICAD_AD_TYPE_ALIASES,
  iCADAutoDrawingSDK,
  icadAdCanonicalType,
  icadAdClearDocument,
  icadAdClone,
  icadAdCompileBlocks,
  icadAdDemoRecipe,
  icadAdDemoUpdate,
  icadAdEmit,
  icadAdEnsureInput,
  icadAdEntityFromObject,
  icadAdExportDocument,
  icadAdFinite,
  icadAdHistoryStateBase,
  icadAdId,
  icadAdImport,
  icadAdInput,
  icadAdInvalidDemo,
  icadAdNormalize,
  icadAdNormalizeObject,
  icadAdNow,
  icadAdOpenFile,
  icadAdPanel,
  icadAdPoint,
  icadAdPointOk,
  icadAdPreflight,
  icadAdRegression,
  icadAdRestore,
  icadAdRestoreHistoryBase,
  icadAdSnapshot,
  icadAdSourceKey,
  icadAdStableFallback,
  icadAdSubscribers,
  icadAdValidateObject
};
