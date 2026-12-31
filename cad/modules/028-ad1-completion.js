// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  log
} from '../platform/core/core.js';
R.icadAd1Import = icadAd1Import;
R.icadAd1Normalize = icadAd1Normalize;
R.icadAd1Preflight = icadAd1Preflight;

/* iCAD 3.1 AD1 Auto Drawing Engine completion */
const ICAD_AD1_BUILD = 'R3-RA11';
const ICAD_AD1_SDK_VERSION = '1.3.0'; // Recipe schema 1.2: hatch/array/dimension/leader
const icadAd1BaseNormalize = R.icadAdNormalize;
const icadAd1BasePreflight = R.icadAdPreflight;
const icadAd1BaseImport = R.icadAdImport;

function icadAd1Issue(entityId, entityType, problem, action = 'Rejected', affectsWholeRecipe = false, severity = 'error') {
  return {
    entityId: String(entityId || ''),
    entityType: String(entityType || ''),
    problem: String(problem || ''),
    action,
    affectsWholeRecipe: !!affectsWholeRecipe,
    severity
  };
}

function icadAd1Normalize(input, options = {}) {
  // __icadAdPrivateClone (internal, set by the F1 wrapper): input is
  // already a private clone of the caller's recipe, safe to mutate and
  // pass down without cloning again at every layer.
  const src = options.__icadAdPrivateClone ? (input || {}) : G.icadAdClone(input || {});
  if (src.recipeVersion && !src.schemaVersion) src.schemaVersion = String(src.recipeVersion).split('.')[0] + '.0';
  if (src.documentId && !src.document) src.document = {
    id: src.documentId
  };
  else if (src.documentId && src.document && !src.document.id) src.document.id = src.documentId;
  if (src.units) {
    src.document = {
      ...(src.document || {}),
      units: src.document?.units || src.units
    };
  }
  if (src.mode && !options.mode) options.mode = src.mode;
  src.operations = {
    ...(src.operations || {})
  };
  if (Array.isArray(src.deleteIds)) src.operations.deleteIds = [...new Set([...(src.operations.deleteIds || []), ...src.deleteIds])];
  const layerIdToName = new Map();
  for (const l of (Array.isArray(src.layers) ? src.layers : [])) layerIdToName.set(String(l.id || l.name), String(l.name || l.id));
  const styleById = new Map((Array.isArray(src.styles) ? src.styles : []).map(st => [String(st.id || st.name), st]));
  const apply = (o) => {
    const q = {
      ...(o || {})
    };
    q.id = String(q.stableId || q.id || q.sourceId || '');
    q.stableId = q.id;
    const layerKey = String(q.layerId || q.layer || 'AUTO');
    q.layer = layerIdToName.get(layerKey) || layerKey;
    const st = styleById.get(String(q.styleId || q.style?.styleId || ''));
    if (st) {
      q.style = {
        ...(st || {}),
        ...(q.style || {})
      };
      q.style.stroke = q.style.stroke ?? q.style.strokeColor;
      q.style.fill = q.style.fill ?? q.style.fillColor;
      q.style.strokeWidth = q.style.strokeWidth ?? q.style.lineweight;
      q.style.opacity = q.style.opacity ?? (1 - Number(q.style.transparency || 0));
      // The base normalize used to clone the recipe here, dropping
      // undefined-valued keys; with the private-clone fast path that
      // clone is skipped, so drop them explicitly to keep the same
      // style key set/order downstream.
      if (q.style.stroke === undefined) delete q.style.stroke;
      if (q.style.fill === undefined) delete q.style.fill;
      if (q.style.strokeWidth === undefined) delete q.style.strokeWidth;
    }
    q.style = {
      ...(q.style || {})
    };
    if (q.color != null && q.style.stroke == null) q.style.stroke = q.color;
    if (q.fill != null && q.style.fill == null) q.style.fill = q.fill;
    if (q.lw != null && q.style.strokeWidth == null) q.style.strokeWidth = q.lw;
    if (q.lineweight != null && q.style.strokeWidth == null) q.style.strokeWidth = q.lineweight;
    if (q.linetype != null && q.style.linetype == null) q.style.linetype = q.linetype;
    return q;
  };
  if (Array.isArray(src.objects)) src.objects = src.objects.map(apply);
  if (Array.isArray(src.entities)) src.objects = src.entities.map(apply);
  if (Array.isArray(src.blocks)) src.blocks = src.blocks.map(b => ({
    ...b,
    objects: (b.objects || b.children || []).map(apply)
  }));
  const base = icadAd1BaseNormalize(src, options),
    out = base.recipe;
  out.recipeVersion = String(input?.recipeVersion || G.ICAD_AD_RECIPE_VERSION);
  out.mode = String(input?.mode || options.mode || 'append').toLowerCase();
  out.units = String(input?.units || out.document?.units || 'unitless');
  out.documentId = out.document.id;
  out.documentScope = String(input?.documentScope || 'document');
  out.styles = G.icadAdClone(Array.isArray(input?.styles) ? input.styles : []);
  out.metadata = {
    ...(out.metadata || {}),
    ...(input?.metadata || {}),
    ad1Normalized: true
  };
  for (const o of out.objects) o.stableId = o.id;
  return out;
}

// Perf (2026-12-31 bench): the extremely-large-coordinate warning used to
// JSON.stringify every object and regex-scan the text for a number token
// with |value| > 1e9 -- 2x per object per import (preflight runs in both
// icadAd1Import and the base import), ~20k stringify calls / 5.7MB per
// 10k-object import. This walk decides the same predicate structurally,
// mirroring JSON.stringify traversal exactly:
//   - finite numbers: the serialized token is the number itself, so
//     |n| > 1e9 is the same test (NaN/Infinity serialize to null: no token)
//   - strings and keys: scanned with the same regex; JSON escaping can
//     only alter digit runs when a quote/backslash/control/lone-surrogate
//     is present (e.g. \u0001 merges digit runs), so those rare strings
//     fall back to scanning JSON.stringify(s), the exact escaped text
//   - toJSON, Number/String/Boolean wrappers, BigInt (throws), circular
//     structures (throws), undefined/function/symbol skipping, and
//     enumerable-own-key traversal all follow JSON.stringify semantics
// Normalized recipe objects are cloneObj (JSON-semantic) plain data, so
// the exotic branches are equivalence insurance, not live paths. The one
// deliberate difference: the walk short-circuits on the first extreme
// token instead of materializing every match; on plain data there are no
// getter/toJSON side effects to skip.
const ICAD_AD1_EXTREME_NUMBER_RE = /-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/ig;
const ICAD_AD1_JSON_ESCAPE_RE = /["\\\u0000-\u001f\uD800-\uDFFF]/;

function icadAd1StringHasExtremeNumber(s) {
  // Fast reject: an extreme token needs a >=10-digit run (a 9-digit
  // integer part stays below 1e9 even with a fraction) or exponent form.
  // Escape-needing characters bail to the exact scan because \uXXXX
  // digits can merge with a following digit run. Everything else --
  // ids, type/layer/color names, most text -- is decided by this scan
  // without allocating a match array.
  let run = 0,
    digit = false,
    exponent = false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 48 && c <= 57) {
      digit = true;
      if (++run >= 10) break
    } else {
      run = 0;
      if (c === 101 || c === 69) exponent = true;
      else if (c === 34 || c === 92 || c < 32 || (c >= 0xD800 && c <= 0xDFFF)) {
        digit = true;
        exponent = true;
        break
      }
    }
  }
  if (!digit || (!exponent && run < 10)) return false;
  const text = ICAD_AD1_JSON_ESCAPE_RE.test(s) ? JSON.stringify(s) : s,
    matches = text.match(ICAD_AD1_EXTREME_NUMBER_RE);
  return !!matches && matches.some(v => Math.abs(Number(v)) > 1e9)
}

function icadAd1HasExtremeNumber(value, key, ancestors) {
  if (value && (typeof value === 'object' || typeof value === 'function') && typeof value.toJSON === 'function') value = value.toJSON(key);
  if (typeof value === 'number') return Number.isFinite(value) && Math.abs(value) > 1e9;
  if (typeof value === 'string') return icadAd1StringHasExtremeNumber(value);
  if (typeof value === 'bigint') throw new TypeError('Do not know how to serialize a BigInt');
  if (!value || typeof value !== 'object') return false;
  if (value instanceof Number || value instanceof String || value instanceof Boolean) return icadAd1HasExtremeNumber(value.valueOf(), key, ancestors);
  if (ancestors.has(value)) throw new TypeError('Converting circular structure to JSON');
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++)
        if (icadAd1HasExtremeNumber(value[i], String(i), ancestors)) return true
    } else {
      for (const k of Object.keys(value)) {
        if (icadAd1StringHasExtremeNumber(k)) return true;
        const v = value[k];
        if ((v === undefined || typeof v === 'function' || typeof v === 'symbol') && !(v && typeof v.toJSON === 'function')) continue;
        if (icadAd1HasExtremeNumber(v, k, ancestors)) return true
      }
    }
    return false
  } finally {
    ancestors.delete(value)
  }
}

function icadAd1Preflight(input, options = {}) {
  const strict = String(options.validationMode || input?.validationMode || 'STRICT').toUpperCase() !== 'TOLERANT';
  // __icadAdPreNormalized (internal, set by icadAd1Import when handing
  // its already-preflighted recipe to the base import): input is the
  // normalized recipe, so scan it as-is instead of normalizing a
  // second time. The scan itself (issues/warnings/metrics/strictness)
  // is unchanged; one normalize pass now produces what the old second
  // pass produced (see F1 normalize fillStyle derivation in 029).
  const normalized = options.__icadAdPreNormalized ? input : R.icadAd1Normalize(input, options),
    issues = [],
    accepted = [],
    repaired = [],
    warnings = [],
    rejected = [];
  const version = String(input?.recipeVersion || input?.schemaVersion || '');
  if (!version) issues.push(icadAd1Issue('', 'Recipe', 'Missing recipeVersion/schemaVersion', 'Rejected', true));
  else if (!['1.2', '1.0', '1.1', '0.2', '0.1'].includes(version)) issues.push(icadAd1Issue('', 'Recipe', 'Unsupported Recipe version ' + version, 'Rejected', true));
  if (!normalized.document?.id) issues.push(icadAd1Issue('', 'Recipe', 'Missing documentId', 'Rejected', true));
  const layerNames = new Set(normalized.layers.map(l => l.name));
  const ids = new Set();
  for (const o of normalized.objects) {
    const id = o.id,
      type = o.type;
    let fatal = false;
    if (!id) {
      issues.push(icadAd1Issue(id, type, 'Missing Stable ID', 'Rejected', strict));
      fatal = true
    } else if (ids.has(id)) {
      issues.push(icadAd1Issue(id, type, 'Duplicate Stable ID', 'Rejected', strict));
      fatal = true
    } else ids.add(id);
    if (!G.ICAD_AD_SUPPORTED_TYPES.has(type)) {
      issues.push(icadAd1Issue(id, type, 'Unsupported entity type', 'Rejected', strict));
      fatal = true
    }
    if (o.layer && !layerNames.has(o.layer)) {
      issues.push(icadAd1Issue(id, type, 'Layer not declared: ' + o.layer, 'Repaired', false, 'warning'));
      repaired.push(id)
    }
    const badPoint = p => !G.icadAdPointOk(p);
    if (type === 'line') {
      if (badPoint(o.a) || badPoint(o.b)) {
        issues.push(icadAd1Issue(id, type, 'Invalid coordinate', 'Rejected', strict));
        fatal = true
      } else if (Math.hypot(o.a.x - o.b.x, o.a.y - o.b.y) < 1e-9) {
        issues.push(icadAd1Issue(id, type, 'Zero-length Line', 'Rejected', strict));
        fatal = true
      }
    } else if (type === 'polyline' || type === 'polygon') {
      if (!Array.isArray(o.points) || o.points.length < (o.closed ? 3 : 2) || o.points.some(badPoint)) {
        issues.push(icadAd1Issue(id, type, 'Polyline has insufficient or invalid points', 'Rejected', strict));
        fatal = true
      }
    } else if (type === 'circle') {
      if (badPoint(o.center) || !Number.isFinite(o.radius) || o.radius <= 0) {
        issues.push(icadAd1Issue(id, type, 'Circle radius/center invalid', 'Rejected', strict));
        fatal = true
      }
    } else if (type === 'arc') {
      if (o.center) {
        if (badPoint(o.center) || !Number.isFinite(o.radius) || o.radius <= 0 || !Number.isFinite(o.startAngle) || !Number.isFinite(o.endAngle) || Math.abs(o.endAngle - o.startAngle) < 1e-9) {
          issues.push(icadAd1Issue(id, type, 'Arc angle/radius invalid', 'Rejected', strict));
          fatal = true
        }
      } else if ([o.a, o.m, o.b].some(badPoint)) {
        issues.push(icadAd1Issue(id, type, 'Arc points invalid', 'Rejected', strict));
        fatal = true
      }
    } else if (type === 'spline') {
      if (!Array.isArray(o.points) || o.points.length < 3 || o.points.some(badPoint)) {
        issues.push(icadAd1Issue(id, type, 'Spline requires at least three finite fit points', 'Rejected', strict));
        fatal = true
      }
    } else if (type === 'rectangle') {
      if (![o.x, o.y, o.width, o.height].every(Number.isFinite) || o.width <= 0 || o.height <= 0) {
        issues.push(icadAd1Issue(id, type, 'Rectangle dimensions invalid', 'Rejected', strict));
        fatal = true
      }
    } else if (type === 'ellipse') {
      if (badPoint(o.center) || o.rx <= 0 || o.ry <= 0) {
        issues.push(icadAd1Issue(id, type, 'Ellipse radii invalid', 'Rejected', strict));
        fatal = true
      }
    } else if (type === 'hatch') {
      if (!Array.isArray(o.loops) || !o.loops.length || o.loops.some(l => !Array.isArray(l.points) || l.points.length < 3 || l.points.some(badPoint))) {
        issues.push(icadAd1Issue(id, type, 'Hatch boundary loops invalid', 'Rejected', strict));
        fatal = true
      }
    } else if (type === 'array') {
      const pp = o.params || {};
      if (!['RECT', 'POLAR', 'PATH'].includes(o.arrayType) || !Array.isArray(o.sources) || !o.sources.length || (o.arrayType === 'RECT' && (!(pp.rows >= 1) || !(pp.columns >= 1))) || (o.arrayType === 'POLAR' && !(pp.itemCount >= 1))) {
        issues.push(icadAd1Issue(id, type, 'Array type/params/sources invalid', 'Rejected', strict));
        fatal = true
      }
    } else if (type === 'dimension') {
      if (!['linear', 'aligned', 'angle', 'radius', 'diameter', 'arcLength', 'ordinate'].includes(o.dim) || (!o.definition && (badPoint(o.a) || badPoint(o.b)))) {
        issues.push(icadAd1Issue(id, type, 'Dimension kind/definition invalid', 'Rejected', strict));
        fatal = true
      }
    } else if (type === 'leader') {
      if (!Array.isArray(o.points) || o.points.length < 2 || o.points.some(badPoint)) {
        issues.push(icadAd1Issue(id, type, 'Leader points invalid', 'Rejected', strict));
        fatal = true
      }
    }
    if (icadAd1HasExtremeNumber(o, '', new Set)) issues.push(icadAd1Issue(id, type, 'Extremely large coordinate', 'Warning', false, 'warning'));
    if (fatal) rejected.push(id);
    else accepted.push(id);
  }
  for (const id of normalized.operations.deleteIds) {
    if (!String(id).trim()) issues.push(icadAd1Issue(id, 'deleteIds', 'Empty delete Stable ID', 'Warning', false, 'warning'))
  }
  for (const i of issues)
    if (i.severity === 'warning') warnings.push(i);
    else if (i.action === 'Rejected' && !rejected.includes(i.entityId)) rejected.push(i.entityId);
  const fatalWhole = issues.some(i => i.severity === 'error' && i.affectsWholeRecipe);
  const ok = strict ? !fatalWhole : (accepted.length > 0 && !issues.some(i => i.affectsWholeRecipe && i.severity === 'error' && !i.entityId));
  const status = !ok ? 'Rejected' : issues.length ? (rejected.length ? 'Warning' : 'Repaired') : 'Accepted';
  return {
    ok,
    status,
    strict,
    normalized,
    issues,
    accepted,
    repaired,
    warnings,
    rejected,
    errors: issues.filter(i => i.severity === 'error').map(i => `${i.entityId||'Recipe'}: ${i.problem}`),
    metrics: {
      objects: normalized.objects.length,
      accepted: accepted.length,
      repaired: repaired.length,
      warnings: warnings.length,
      rejected: rejected.length,
      layers: normalized.layers.length,
      blocks: normalized.blocks.length,
      deleteIds: normalized.operations.deleteIds.length
    }
  };
}

function icadAd1Import(input, options = {}) {
  const strict = String(options.validationMode || input?.validationMode || 'STRICT').toUpperCase() !== 'TOLERANT';
  const pre = R.icadAd1Preflight(input, {
    ...options,
    validationMode: strict ? 'STRICT' : 'TOLERANT'
  });
  if (!pre.ok) {
    S.icadAdLastReport = {
      status: 'FAILED_PREFLIGHT',
      classification: 'Rejected',
      mode: String(options.mode || input?.mode || 'APPEND').toUpperCase(),
      errors: pre.errors,
      warnings: pre.warnings,
      issues: pre.issues,
      preflight: pre.metrics,
      transactionCommitted: false,
      undoCreated: false,
      timestamp: G.icadAdNow()
    };
    return G.icadAdClone(S.icadAdLastReport)
  }
  let normalized = pre.normalized;
  if (!strict && pre.rejected.length) {
    const reject = new Set(pre.rejected);
    normalized = {
      ...normalized,
      objects: normalized.objects.filter(o => !reject.has(o.id))
    };
  }
  const beforeUndo = S.undoStack.length,
    started = performance.now();
  const r = icadAd1BaseImport(normalized, {
    ...options,
    mode: String(options.mode || input?.mode || 'APPEND').toUpperCase(),
    // Base import re-runs preflight on this recipe; it is already
    // normalized above, so its preflight scans without re-normalizing.
    __icadAdPreNormalized: true
  });
  r.classification = r.status === 'OK' ? (pre.issues.length ? 'Warning' : 'Accepted') : 'Rejected';
  r.issues = pre.issues;
  r.accepted = pre.accepted.length;
  r.repaired = pre.repaired.length;
  r.rejected = pre.rejected.length;
  r.transactionCommitted = r.status === 'OK';
  r.undoCreated = r.status === 'OK' && S.undoStack.length === beforeUndo + 1;
  r.elapsedMs = Math.round(performance.now() - started);
  r.transactionId = r.status === 'OK' ? 'AD1-' + Date.now().toString(36) : '';
  r.sdkVersion = ICAD_AD1_SDK_VERSION;
  S.icadAdLastReport = G.icadAdClone(r);
  return r;
}
R.icadAdNormalize = R.icadAd1Normalize;
R.icadAdPreflight = R.icadAd1Preflight;
R.icadAdImport = R.icadAd1Import;
Object.assign(G.iCADAutoDrawingSDK, {
  version: ICAD_AD1_SDK_VERSION,
  build: ICAD_AD1_BUILD,
  normalize: R.icadAd1Normalize,
  preflight: R.icadAd1Preflight,
  importRecipe: R.icadAd1Import,
  append: (r, o = {}) => R.icadAd1Import(r, {
    ...o,
    mode: 'APPEND'
  }),
  replace: (r, o = {}) => R.icadAd1Import(r, {
    ...o,
    mode: 'REPLACE'
  }),
  update: (r, o = {}) => R.icadAd1Import(r, {
    ...o,
    mode: 'UPDATE'
  })
});
G.iCADAutoDrawingSDK.capabilities.strictAndTolerant = true;
G.iCADAutoDrawingSDK.capabilities.recipeVersion = true;
G.iCADAutoDrawingSDK.capabilities.styles = true;
G.iCADAutoDrawingSDK.capabilities.nativeSpline = true;
G.iCADAutoDrawingSDK.capabilities.arcAngleContract = {
  unit: 'deg',
  fields: ['startAngleDeg', 'endAngleDeg', 'sweepDeg', 'clockwiseScreen']
};
G.iCADAutoDrawingSDK.capabilities.reportClassification = ['Accepted', 'Repaired', 'Warning', 'Rejected'];
window.__iCAD_AD1__ = G.iCADAutoDrawingSDK;
document.title = 'iCAD 3.2 R3 | RA Recipe v1.1 Compatibility | ' + document.title;
log('iCAD R3 Auto Drawing Engine v1.2 / RA Recipe v1.1 ready');
G.icadAd1Issue = icadAd1Issue;
export {
  ICAD_AD1_BUILD,
  ICAD_AD1_SDK_VERSION,
  icadAd1BaseImport,
  icadAd1BaseNormalize,
  icadAd1BasePreflight,
  icadAd1Import,
  icadAd1Issue,
  icadAd1Normalize,
  icadAd1Preflight
};
