// Split part of 004-09-render-input.js (health close-out, statement order preserved).
import {
  coord,
  ctx,
  cx,
  cy,
  draftingAppSettings,
  geometryTolerance,
  historyPrepare,
  mouse,
  pick,
  rememberSelection,
  selbox,
  snaplabel,
  snapmark,
  trackx,
  tracky,
  wrap
} from './004-01-state-history-grammar-data.js';
import {
  acceptTemporaryTrackingPoint,
  activeEditObjects,
  activeHit,
  addSelectionWithGroup,
  applyObjectTrack,
  applyPolarTrack,
  clearTemporaryTrackingPoint,
  currentLayoutObjects,
  dist,
  drawModes,
  eraseSelectHit,
  getBlockDefinition,
  hitDimension,
  isDimensionMode,
  layerRecord,
  log,
  osnapSettingAllows,
  osnapTypeMap,
  rememberOsnapTrack,
  scr,
  showTrackGuides,
  snapGrid,
  spaceLabel,
  temporaryTrackingCanArm,
  updateDimensionPreview,
  wrd
} from './004-02-grammar-shell-mode.js';
import {
  arcData,
  polygonPreviewObject,
  updateUCS,
  v230EntityIntersections
} from './004-03-dxf-command-kernel.js';
import {
  icadArrayBBox
} from './004-04-array-image-svg.js';
import {
  drawPosterGrammarGuides
} from './004-05-posterdb-controls.js';
import {
  commitViewportGripEdit,
  currentViewport,
  drawLayoutObjects,
  drawViewportSelectionGrips,
  ensureDefaultViewport,
  hitLayoutGrip,
  hitLayoutObject,
  hitModelGrip,
  hitViewportGrip,
  icadTableCreate,
  layoutScr,
  layoutWrd,
  paperDims,
  updateViewportGripDrag,
  viewportAtPoint,
  viewportModelWrd,
  viewportScreenRect
} from './004-07-file-recipe.js';
import {
  areaAtPoint,
  drawPaperArtboard,
  measureAtPoint
} from './004-08-viewport-layout.js';
import {
  RI
} from './004-09-context.js';
import {
  C,
  G,
  R,
  S
} from './state.js';

C.__iCADRegisterDrawModule = __iCADRegisterDrawModule;
C.__iCADDispatchDraw = __iCADDispatchDraw;
C.__iCADDrawSnapshot = __iCADDrawSnapshot;
R.draw = draw;
C.drawLayoutSpace = drawLayoutSpace;
R.drawLayoutViewports = drawLayoutViewports;
C.drawGhost = drawGhost;
R.bbox = bbox;
C.pointSegDist = pointSegDist;
C.hit = hit;
C.draftingClearTransient = draftingClearTransient;
C.draftingRegisterExtensionSource = draftingRegisterExtensionSource;
R.snapCandidateProvider = snapCandidateProvider;
R.cursor = cursor;
R.requestCadDrawFrame = requestCadDrawFrame;
R.finishSelectionBox = finishSelectionBox;
// ===== platform/core/004-09-render-input.js =====
/* iCAD Core Consolidation: one render entry with ordered middleware. */
export const __iCADDrawModules = [];

function __iCADRegisterDrawModule(name, fn) {
  if (typeof fn !== 'function') throw Error('draw module requires function');
  __iCADDrawModules.push({
    name: String(name || ('draw-' + __iCADDrawModules.length)),
    fn
  });
  return fn;
}

function __iCADDispatchDraw(args, count = __iCADDrawModules.length) {
  const limit = Math.min(count, __iCADDrawModules.length);
  const run = (i, a) => i < 0 ? C.__iCADBaseDraw(...a) : __iCADDrawModules[i].fn((...nextArgs) => run(i - 1, nextArgs.length ? nextArgs : a), ...a);
  return run(limit - 1, args);
}

function __iCADDrawSnapshot() {
  const count = __iCADDrawModules.length;
  return (...args) => C.__iCADDispatchDraw(args, count)
}

function draw(...args) {
  return C.__iCADDispatchDraw(args)
}
window.__iCAD_LEGACY_DRAW_REGISTRY__ = {
  list: () => __iCADDrawModules.map(x => x.name),
  count: () => __iCADDrawModules.length,
  snapshot: C.__iCADDrawSnapshot
};

function drawLayoutSpace() {
  ensureDefaultViewport();
  drawPaperArtboard();
  drawPosterGrammarGuides();
  R.drawLayoutViewports();
  drawViewportSelectionGrips();
  drawLayoutObjects();
  drawLayoutPlotPreview();
  updateUCS();
  if (S.viewportEdit) R.drawGrips();
}

function drawLayoutViewports() {
  const lay = R.getActiveLayout();
  lay.viewports.forEach((vp, vi) => {
    const r = viewportScreenRect(vp);
    const isActive = vi === S.activeViewportIndex;
    const showFrame = S.viewportEdit || S.plotSettings.viewportFrame;
    const viewportBg = (S.viewportEdit && isActive) ? 'rgba(0,0,0,.92)' : '#ffffff';
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    ctx.fillStyle = viewportBg;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    S.viewportRenderTarget = vp;
    S.objects.forEach((o, i) => R.drawObj(o, S.viewportEdit && isActive && (S.selected.has(i) || i === S.hoverIndex)));
    if (S.viewportEdit && isActive) {
      if (S.temp) R.drawObj(S.temp, true);
      drawGhost();
    }
    S.viewportRenderTarget = null;
    ctx.restore();
    if (showFrame) {
      ctx.save();
      ctx.lineWidth = S.viewportEdit && isActive ? 2 : 1;
      ctx.strokeStyle = S.viewportEdit && isActive ? 'rgba(148,154,160,.98)' : 'rgba(168,174,180,.78)';
      ctx.setLineDash(vp.locked ? [6, 4] : []);
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.setLineDash([]);
      if (S.viewportEdit && isActive) {
        ctx.fillStyle = 'rgba(176,182,188,.96)';
        ctx.font = '12px Arial';
        ctx.fillText('MSPACE ' + (vi + 1) + (vp.locked ? ' LOCK' : ''), r.x + 6, r.y + 16);
      }
      ctx.restore();
    }
  });
}
export function drawLayoutPlotPreview() {
  if (!S.plotSettings.preview && !S.plotSettings.cropMarks && !S.plotSettings.registrationMarks) return;
  const d = paperDims(),
    bleed = Math.max(0, S.paper.bleed || 0),
    len = 6,
    gap = 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,214,96,.82)';
  ctx.lineWidth = 1;
  ctx.setLineDash([]);

  function L(a, b) {
    const A = layoutScr(a),
      B = layoutScr(b);
    ctx.beginPath();
    ctx.moveTo(A.x, A.y);
    ctx.lineTo(B.x, B.y);
    ctx.stroke()
  }
  if (S.plotSettings.cropMarks) {
    for (const x of [0, d.w])
      for (const y of [0, d.h]) {
        const sx = x === 0 ? -1 : 1,
          sy = y === 0 ? -1 : 1;
        L({
          x: x + sx * gap,
          y
        }, {
          x: x + sx * (gap + len),
          y
        });
        L({
          x,
          y: y + sy * gap
        }, {
          x,
          y: y + sy * (gap + len)
        })
      }
  }
  if (S.plotSettings.registrationMarks) {
    const r = Math.max(2, S.layoutView.s * 1.5),
      marks = [{
        x: d.w / 2,
        y: -Math.max(4, bleed || 6)
      }, {
        x: d.w / 2,
        y: d.h + Math.max(4, bleed || 6)
      }, {
        x: -Math.max(4, bleed || 6),
        y: d.h / 2
      }, {
        x: d.w + Math.max(4, bleed || 6),
        y: d.h / 2
      }];
    for (const p of marks) {
      const s = layoutScr(p);
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.moveTo(s.x - r * 2, s.y);
      ctx.lineTo(s.x + r * 2, s.y);
      ctx.moveTo(s.x, s.y - r * 2);
      ctx.lineTo(s.x, s.y + r * 2);
      ctx.stroke()
    }
  }
  if (S.plotSettings.preview) {
    ctx.fillStyle = 'rgba(255,214,96,.88)';
    ctx.font = '12px Arial';
    const p = layoutScr({
      x: 0,
      y: -Math.max(10, bleed + 8)
    });
    ctx.fillText(`PLOT PREVIEW ${S.layouts.current} / ${S.paper.name} / ${S.paper.dpi}dpi`, p.x, p.y)
  }
  ctx.restore();
}

function drawGhost() {
  if (!S.ghost) return;
  ctx.save();
  ctx.setLineDash([6, 4]);
  ctx.globalAlpha = .72;
  const arr = Array.isArray(S.ghost) ? S.ghost : [S.ghost];
  arr.forEach(o => R.drawObj(o, true));
  ctx.restore()
}

function bbox(o) {
  if (window.__iCAD_BLOCK_ATTRIBUTE_V01__?.isStandalone?.(o)) {
    const q = window.__iCAD_BLOCK_ATTRIBUTE_V01__.boundsStandalone(o);
    if (q) return q
  }
  if (window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)) {
    const q = window.__iCAD_ANNOTATION_V01__.bounds(o);
    if (q) return q
  }
  if (o?.type === 'array' && window.__iCAD_ARRAY_V01__) return icadArrayBBox(o);
  if ((o?.type === 'hatch' || o?.type === 'revcloud') && window.__iCAD_HATCH_REVCLOUD_V04__) {
    const b = window.__iCAD_HATCH_REVCLOUD_V04__.bbox(o);
    if (b) return b
  }
  if (o.type === 'dimension' || o.type === 'leader' || o.type === 'centermark') return R.dimensionBBox(o);
  if (o.type === 'line') return {
    minx: Math.min(o.a.x, o.b.x),
    miny: Math.min(o.a.y, o.b.y),
    maxx: Math.max(o.a.x, o.b.x),
    maxy: Math.max(o.a.y, o.b.y)
  };
  if (o.type === 'pline' || o.type === 'polygon') {
    let xs = o.pts.map(p => p.x),
      ys = o.pts.map(p => p.y);
    return {
      minx: Math.min(...xs),
      miny: Math.min(...ys),
      maxx: Math.max(...xs),
      maxy: Math.max(...ys)
    }
  }
  if (o.type === 'arc') {
    let xs = [o.a.x, o.m.x, o.b.x],
      ys = [o.a.y, o.m.y, o.b.y];
    let ad = arcData(o);
    if (ad) {
      xs.push(ad.c.x - ad.r, ad.c.x + ad.r);
      ys.push(ad.c.y - ad.r, ad.c.y + ad.r)
    }
    return {
      minx: Math.min(...xs),
      miny: Math.min(...ys),
      maxx: Math.max(...xs),
      maxy: Math.max(...ys)
    }
  }
  if (o.type === 'rect') return {
    minx: Math.min(o.a.x, o.b.x),
    miny: Math.min(o.a.y, o.b.y),
    maxx: Math.max(o.a.x, o.b.x),
    maxy: Math.max(o.a.y, o.b.y)
  };
  if (o.type === 'circle') return {
    minx: o.c.x - o.r,
    miny: o.c.y - o.r,
    maxx: o.c.x + o.r,
    maxy: o.c.y + o.r
  };
  if (o.type === 'ellipse' || o.type === 'ellipsearc') {
    const q = window.__iCAD_CURVE_GEOMETRY_V05__?.bbox?.(o);
    if (q) return q;
  }
  if (o.type === 'table') return {
    minx: Math.min(o.a.x, o.b.x),
    miny: Math.min(o.a.y, o.b.y),
    maxx: Math.max(o.a.x, o.b.x),
    maxy: Math.max(o.a.y, o.b.y)
  };
  if (o.type === 'point') return {
    minx: o.p.x - 3,
    miny: o.p.y - 3,
    maxx: o.p.x + 3,
    maxy: o.p.y + 3
  };
  if (o.type === 'xline') return {
    minx: Math.min(o.a.x, o.b.x) - 1e6,
    miny: Math.min(o.a.y, o.b.y) - 1e6,
    maxx: Math.max(o.a.x, o.b.x) + 1e6,
    maxy: Math.max(o.a.y, o.b.y) + 1e6
  };
  if (o.type === 'spline') {
    const q = window.__iCAD_CURVE_GEOMETRY_V05__?.bbox?.(o);
    if (q) return q
  }
  if (o.type === 'revision' || o.type === 'sketch' || o.type === 'boundary' || o.type === 'region') {
    let xs = o.pts.map(p => p.x),
      ys = o.pts.map(p => p.y);
    return {
      minx: Math.min(...xs),
      miny: Math.min(...ys),
      maxx: Math.max(...xs),
      maxy: Math.max(...ys)
    }
  }
  if (o.type === 'donut') return {
    minx: o.c.x - o.r2,
    miny: o.c.y - o.r2,
    maxx: o.c.x + o.r2,
    maxy: o.c.y + o.r2
  };
  if (o.type === 'image' || o.type === 'wipeout') return {
    minx: Math.min(o.a.x, o.b.x),
    miny: Math.min(o.a.y, o.b.y),
    maxx: Math.max(o.a.x, o.b.x),
    maxy: Math.max(o.a.y, o.b.y)
  };
  if (o.type === 'block') {
    const def = getBlockDefinition(o.name);
    if (def && def.objects && def.objects.length) {
      const bb = R.blockWorldObjects(o).map(R.bbox).reduce((a, b) => ({
        minx: Math.min(a.minx, b.minx),
        miny: Math.min(a.miny, b.miny),
        maxx: Math.max(a.maxx, b.maxx),
        maxy: Math.max(a.maxy, b.maxy)
      }));
      return bb
    }
    return {
      minx: o.p.x - (o.w || 50) / 2,
      miny: o.p.y - (o.h || 35) / 2,
      maxx: o.p.x + (o.w || 50) / 2,
      maxy: o.p.y + (o.h || 35) / 2
    };
  }
  return {
    minx: o.p.x,
    miny: o.p.y - 24,
    maxx: o.p.x + Math.max(80, String(o.text || '').length * 12),
    maxy: o.p.y + 40
  }
}
export function pointSegDist(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    l2 = dx * dx + dy * dy;
  if (!l2) return dist(p, a);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return dist(p, {
    x: a.x + t * dx,
    y: a.y + t * dy
  })
}
export function hit(p, tol = 7 / S.view.s) {
  let imageFallback = -1;
  for (let i = S.objects.length - 1; i >= 0; i--) {
    const o = S.objects[i];
    if (!R.isObjectVisible(o)) continue;
    if (window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o) && window.__iCAD_ANNOTATION_V01__.hit(o, p, tol)) return i;
    if (o.type === 'array' && window.__iCAD_ARRAY_V01__?.hit?.(o, p, tol)) return i;
    if ((o.type === 'hatch' || o.type === 'revcloud') && window.__iCAD_HATCH_REVCLOUD_V04__?.hit?.(o, p, tol)) return i;
    if ((o.type === 'dimension' || o.type === 'leader' || o.type === 'centermark') && hitDimension(o, p, tol)) return i;
    if (o.type === 'line') {
      if (pointSegDist(p, o.a, o.b) < tol) return i
    }
    if (o.type === 'pline' || o.type === 'polygon') {
      for (let j = 1; j < o.pts.length; j++) {
        if (pointSegDist(p, o.pts[j - 1], o.pts[j]) < tol) return i
      }
    }
    if (o.type === 'arc') {
      if (pointSegDist(p, o.a, o.m) < tol || pointSegDist(p, o.m, o.b) < tol) return i;
      let ad = arcData(o);
      if (ad && Math.abs(dist(p, ad.c) - ad.r) < tol) return i
    }
    if (o.type === 'rect') {
      let b = R.bbox(o);
      if (p.x >= b.minx - tol && p.x <= b.maxx + tol && p.y >= b.miny - tol && p.y <= b.maxy + tol) return i
    }
    if (o.type === 'circle' && Math.abs(dist(p, o.c) - o.r) < tol) return i;
    if (o.type === 'ellipse' || o.type === 'ellipsearc') {
      const q = window.__iCAD_CURVE_GEOMETRY_V05__?.closestPoint?.(o, p);
      if (q && q.d < tol) return i
    }
    if ((o.type === 'text' || o.type === 'mtext') && dist(p, o.p) < tol * 2) return i;
    if (o.type === 'point' && dist(p, o.p) < tol * 1.5) return i;
    if (o.type === 'xline') {
      const dx = o.b.x - o.a.x,
        dy = o.b.y - o.a.y,
        L = Math.hypot(dx, dy);
      if (L > geometryTolerance && Math.abs((p.x - o.a.x) * dy - (p.y - o.a.y) * dx) / L < tol) return i
    }
    if (o.type === 'spline') {
      const q = window.__iCAD_CURVE_GEOMETRY_V05__?.closestPoint?.(o, p);
      if (q && q.d < tol) return i
    }
    if (o.type === 'revision' || o.type === 'sketch' || o.type === 'boundary' || o.type === 'region') {
      for (let j = 1; j < o.pts.length; j++) {
        if (pointSegDist(p, o.pts[j - 1], o.pts[j]) < tol) return i
      }
    }
    if (o.type === 'donut' && (Math.abs(dist(p, o.c) - o.r1) < tol || Math.abs(dist(p, o.c) - o.r2) < tol)) return i;
    if (o.type === 'image' || o.type === 'wipeout' || o.type === 'block') {
      let b = R.bbox(o);
      if (p.x >= b.minx - tol && p.x <= b.maxx + tol && p.y >= b.miny - tol && p.y <= b.maxy + tol) {
        if (o.type === 'image' && o.locked) {
          if (imageFallback < 0) imageFallback = i;
          continue
        }
        return i;
      }
    }
    if (o.type === 'table') {
      let b = R.bbox(o);
      if (p.x >= b.minx - tol && p.x <= b.maxx + tol && p.y >= b.miny - tol && p.y <= b.maxy + tol) return i
    }
  }
  return imageFallback;
}
const snapMagnetConfig = {
  acquirePx: 12,
  releasePx: 18,
  maxEntities: 256,
  maxSegments: 160,
  maxCandidates: 640,
  lockBiasPx: 3
};
C.snapMagnetConfig = snapMagnetConfig;
RI.snapMagnetState = {
  raw: null,
  effective: null,
  locked: null,
  candidates: [],
  lastReason: 'init'
};
C.snapMagnetState = RI.snapMagnetState;
export const snapPriority = {
  END: 0,
  MID: 1,
  CEN: 2,
  INT: 3,
  PERP: 4,
  QUAD: 5,
  NODE: 6,
  INS: 7,
  GCE: 8,
  TAN: 9,
  EXT: 10,
  NEA: 11,
  APP: 12,
  PAR: 13
};
export function snapModeAllowed(type) {
  const k = osnapTypeMap[type] || type;
  if (S.osnapMode === 'PERSISTENT') return osnapSettingAllows(type);
  return S.osnapMode === 'ALL' || S.osnapMode === type || S.osnapMode === k
}
export function snapCandidateId(c) {
  return `${c.type}|${c.entity??''}|${c.entity2??''}|${c.subentityId??''}|${c.pt.x.toFixed(6)}|${c.pt.y.toFixed(6)}`
}
export function clearSnapMagnet(reason = 'clear') {
  RI.snapMagnetState.raw = null;
  RI.snapMagnetState.effective = null;
  RI.snapMagnetState.locked = null;
  RI.snapMagnetState.candidates = [];
  RI.snapMagnetState.lastReason = reason
}
export function snapEntityNearPointer(o, p, range) {
  const b = R.bbox(o);
  if (!b || ![b.minx, b.miny, b.maxx, b.maxy].every(Number.isFinite)) return true;
  return p.x >= b.minx - range && p.x <= b.maxx + range && p.y >= b.miny - range && p.y <= b.maxy + range
}
export function draftingReferencePoint() {
  if (typeof session !== 'undefined' && session?.base && Number.isFinite(session.base.x) && Number.isFinite(session.base.y)) return session.base;
  if (S.opBase && Number.isFinite(S.opBase.x) && Number.isFinite(S.opBase.y)) return S.opBase;
  if (S.basePoint && Number.isFinite(S.basePoint.x) && Number.isFinite(S.basePoint.y)) return S.basePoint;
  if (S.mirrorP1 && Number.isFinite(S.mirrorP1.x) && Number.isFinite(S.mirrorP1.y)) return S.mirrorP1;
  if (Array.isArray(S.dimPoints) && S.dimPoints.length) {
    const q = S.dimPoints[S.dimPoints.length - 1];
    if (q && Number.isFinite(q.x) && Number.isFinite(q.y)) return q
  }
  return null
}
export function draftingArcPoint(ad, a) {
  return {
    x: ad.c.x + Math.cos(a) * ad.r,
    y: ad.c.y + Math.sin(a) * ad.r
  }
}
export function draftingNormAngle(a) {
  const t = Math.PI * 2;
  while (a < 0) a += t;
  while (a >= t) a -= t;
  return a
}
export function draftingArcMidpoint(ad) {
  let a = draftingNormAngle(ad.aa),
    b = draftingNormAngle(ad.ba),
    delta;
  if (ad.ccw) {
    delta = b - a;
    if (delta < 0) delta += Math.PI * 2
  } else {
    delta = a - b;
    if (delta < 0) delta += Math.PI * 2;
    delta = -delta
  }
  return draftingArcPoint(ad, a + delta / 2)
}
export function draftingPolygonCentroid(pts) {
  const a = (pts || []).filter(q => q && Number.isFinite(q.x) && Number.isFinite(q.y));
  if (a.length < 3) return null;
  let A = 0,
    cx = 0,
    cy = 0;
  for (let i = 0; i < a.length; i++) {
    const p = a[i],
      q = a[(i + 1) % a.length],
      z = p.x * q.y - q.x * p.y;
    A += z;
    cx += (p.x + q.x) * z;
    cy += (p.y + q.y) * z
  }
  if (Math.abs(A) < 1e-12) return null;
  return {
    x: cx / (3 * A),
    y: cy / (3 * A)
  }
}
export function draftingTangentPoints(ref, c, r) {
  const dx = ref.x - c.x,
    dy = ref.y - c.y,
    d = Math.hypot(dx, dy);
  if (!(d > r + Math.max(geometryTolerance, 1e-9))) return [];
  const a = Math.atan2(dy, dx),
    b = Math.acos(r / d);
  return [draftingArcPoint({
    c,
    r
  }, a + b), draftingArcPoint({
    c,
    r
  }, a - b)]
}
export function draftingCurveRelationRoots(o, ref, relation = 'TANGENT', samples = 160) {
  const G = window.__iCAD_CURVE_GEOMETRY_V05__,
    N = Math.max(48, Math.min(320, Number(samples) || 160)),
    eps = Math.max(geometryTolerance * 10, 1e-8);
  if (!o || !ref || typeof G?.pointAt !== 'function' || typeof G?.tangentAt !== 'function') return [];
  const evalAt = t => {
    const q = G.pointAt(o, Math.max(0, Math.min(1, t))),
      u = G.tangentAt(o, Math.max(0, Math.min(1, t)));
    if (!q || !u) return null;
    const vx = ref.x - q.x,
      vy = ref.y - q.y,
      vm = Math.hypot(vx, vy),
      um = Math.hypot(u.x, u.y);
    if (!(vm > eps && um > eps)) return null;
    const ux = u.x / um,
      uy = u.y / um,
      vx1 = vx / vm,
      vy1 = vy / vm,
      value = relation === 'PERP' ? ux * vx1 + uy * vy1 : ux * vy1 - uy * vx1;
    return {
      t,
      q,
      value
    }
  };
  const roots = [],
    push = r => {
      if (!r?.q || !Number.isFinite(r.value)) return;
      if (Math.abs(r.value) > 2e-5) return;
      if (!roots.some(x => draftingSamePoint(x.q, r.q, Math.max(eps * 50, 1e-5)))) roots.push(r)
    };
  let prev = evalAt(0);
  if (prev && Math.abs(prev.value) <= 2e-5) push(prev);
  for (let i = 1; i <= N; i++) {
    const cur = evalAt(i / N);
    if (!cur) {
      prev = cur;
      continue
    }
    if (Math.abs(cur.value) <= 2e-5) push(cur);
    if (prev && Number.isFinite(prev.value) && prev.value * cur.value < 0) {
      let lo = prev.t,
        hi = cur.t,
        fl = prev.value,
        best = Math.abs(prev.value) <= Math.abs(cur.value) ? prev : cur;
      for (let k = 0; k < 42; k++) {
        const mid = (lo + hi) / 2,
          m = evalAt(mid);
        if (!m) break;
        if (Math.abs(m.value) < Math.abs(best.value)) best = m;
        if (Math.abs(m.value) <= 1e-10) {
          best = m;
          break
        }
        if (fl * m.value <= 0) hi = mid;
        else {
          lo = mid;
          fl = m.value
        }
      }
      push(best)
    }
    prev = cur
  }
  return roots
}
export function draftingClearTransient(reason = 'clear') {
  const keepOsnapModifier = reason === 'otrack-off';
  if (!keepOsnapModifier && typeof G.v312RestoreOsnapOverride === 'function') G.v312RestoreOsnapOverride('drafting-' + reason);
  S.draftingTransient.cycleOffset = 0;
  S.draftingTransient.lastCandidateSignature = '';
  S.draftingTransient.extensionSources = [];
  S.draftingTransient.parallelSources = [];
  S.draftingTransient.lastResolved = null;
  S.draftingTransient.temporaryTrackingArmed = false;
  S.draftingTransient.temporaryTrackingPoint = null;
  if (!keepOsnapModifier) S.draftingTransient.fromOverride = {
    active: false,
    stage: 'BASE',
    base: null
  };
  S.osnapTrackPoints = [];
  clearSnapMagnet?.('drafting-' + reason);
  showTrackGuides?.(null);
  if (snapmark) snapmark.style.display = 'none';
  if (snaplabel) snaplabel.style.display = 'none'
}

function draftingRegisterExtensionSource(c) {
  if (!c?.sourceGeometry || c.type !== 'END') return;
  const sg = c.sourceGeometry,
    key = `${c.entity}|${c.subentityId??''}`;
  let row = null;
  if (sg.kind === 'segment' && sg.a && sg.b) row = {
    key,
    kind: 'segment',
    a: {
      ...sg.a
    },
    b: {
      ...sg.b
    },
    entity: c.entity,
    subentityId: c.subentityId,
    at: Date.now()
  };
  else if (sg.kind === 'arc' && sg.object?.a && sg.object?.m && sg.object?.b) row = {
    key,
    kind: 'arc',
    object: {
      type: 'arc',
      a: {
        ...sg.object.a
      },
      m: {
        ...sg.object.m
      },
      b: {
        ...sg.object.b
      }
    },
    endpoint: sg.endpoint === 'B' ? 'B' : 'A',
    entity: c.entity,
    subentityId: c.subentityId,
    at: Date.now()
  };
  if (!row) return;
  S.draftingTransient.extensionSources = S.draftingTransient.extensionSources.filter(x => x.key !== key);
  S.draftingTransient.extensionSources.push(row);
  if (S.draftingTransient.extensionSources.length > 8) S.draftingTransient.extensionSources.shift()
}
export function draftingRegisterParallelSource(sg) {
  if (!sg?.a || !sg?.b) return false;
  const dx = sg.b.x - sg.a.x,
    dy = sg.b.y - sg.a.y,
    L = Math.hypot(dx, dy);
  if (!(L > Math.max(geometryTolerance, 1e-9))) return false;
  let ux = dx / L,
    uy = dy / L;
  if (ux < 0 || (Math.abs(ux) <= 1e-12 && uy < 0)) {
    ux = -ux;
    uy = -uy
  }
  const key = `${sg.entity}|${sg.subentityId??''}`,
    row = {
      key,
      dir: {
        x: ux,
        y: uy
      },
      entity: sg.entity,
      subentityId: sg.subentityId,
      at: Date.now(),
      metadata: {
        ...(sg.metadata || {})
      }
    };
  S.draftingTransient.parallelSources = S.draftingTransient.parallelSources.filter(x => x.key !== key);
  S.draftingTransient.parallelSources.push(row);
  if (S.draftingTransient.parallelSources.length > 8) S.draftingTransient.parallelSources.shift();
  return true
}
export function draftingSamePoint(a, b, tol = Math.max(geometryTolerance * 10, 1e-7)) {
  return !!a && !!b && Math.hypot(a.x - b.x, a.y - b.y) <= tol
}
export function draftingEllipseArcAngleEligible(o, a) {
  if (!o || o.type !== 'ellipsearc') return true;
  const G = window.__iCAD_CURVE_GEOMETRY_V05__,
    iv = G?.ellipseInterval?.(o);
  if (!iv) return false;
  const TAU = Math.PI * 2,
    n = x => {
      x = Number(x) || 0;
      return ((x % TAU) + TAU) % TAU
    },
    start = n(iv.start),
    target = n(a),
    sweep = Math.max(0, Math.min(TAU, Number(iv.sweep) || 0)),
    d = iv.ccw ? n(target - start) : n(start - target);
  return d <= sweep + Math.max(geometryTolerance * 10, 1e-9)
}

function snapCandidateProvider(p, rangePx = snapMagnetConfig.releasePx, context = null) {
  if (!S.flags.OSNAP) return [];
  const screenScale = Math.max(.001, S.view.s),
    range = rangePx / screenScale,
    out = [],
    scannedEntities = [],
    segs = [],
    circles = [],
    arcs = [],
    geomEntities = [];
  let scanned = 0;
  const ref = context?.referencePoint || draftingReferencePoint();
  const add = (pt, type, entity = -1, entity2 = -1, meta = {}) => {
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y) || !snapModeAllowed(type) || out.length >= snapMagnetConfig.maxCandidates) return;
    const d = dist(p, pt);
    if (d > range) return;
    const c = {
      pt: {
        x: pt.x,
        y: pt.y
      },
      pointWCS: {
        x: pt.x,
        y: pt.y
      },
      type,
      entity,
      entityId: typeof entity === 'number' ? (S.objects[entity]?.entityId || S.objects[entity]?.id || entity) : entity,
      entity2,
      subentityId: meta.subentityId ?? null,
      priority: snapPriority[type] ?? 50,
      distance: d,
      screenDistance: d * screenScale,
      sourceGeometry: meta.sourceGeometry || null,
      metadata: meta.metadata || {}
    };
    if (!out.some(x => x.type === c.type && x.entity === c.entity && x.entity2 === c.entity2 && draftingSamePoint(x.pt, c.pt))) out.push(c)
  };
  const addSeg = (a, b, entity, subentityId, metadata = {}) => {
    if (a && b && segs.length < snapMagnetConfig.maxSegments) segs.push({
      a,
      b,
      entity,
      subentityId,
      sourceGeometry: {
        kind: 'segment',
        a: {
          ...a
        },
        b: {
          ...b
        }
      },
      metadata
    })
  };
  const pushGeom = (o, entity, prefix = '', metadata = {}) => {
    if (!o || geomEntities.length >= 96) return;
    geomEntities.push({
      object: o,
      entity,
      prefix,
      metadata
    })
  };
  const scanGeometry = (o, entity, prefix = '', metadata = {}) => {
    if (!o) return;
    const sid = x => prefix ? `${prefix}${x}` : x;
    const attrApi = window.__iCAD_BLOCK_ATTRIBUTE_V01__,
      attrMeasure = attrApi?.measureEntity?.(o);
    if (attrMeasure?.supported && attrMeasure.point) {
      if (o.invisible !== true) add(attrMeasure.point, 'INS', entity, -1, {
        subentityId: sid(`ATTR:${String(o.tag||o.type||'').toUpperCase()}:INS`),
        metadata: {
          ...metadata,
          attribute: true,
          attributeType: String(o.type || '').toUpperCase(),
          attributeTag: String(o.tag || '').toUpperCase(),
          attributeEntityId: o.entityId || null,
          attributeDefinitionId: o.definitionId || o.attributeDefinitionId || null
        }
      });
      pushGeom(o, entity, prefix, {
        ...metadata,
        attribute: true
      });
      return
    }
    if (window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)) {
      for (const q of window.__iCAD_ANNOTATION_V01__.snapPoints(o) || []) add(q.pt, q.type, entity, -1, {
        subentityId: sid(q.subentityId || q.type || ''),
        metadata: {
          ...metadata,
          annotation: true
        }
      });
      if (o.type === 'leader' && snapModeAllowed('MID') && Array.isArray(o.pts))
        for (let j = 1; j < o.pts.length; j++) {
          const a = o.pts[j - 1],
            b = o.pts[j],
            sg = {
              kind: 'segment',
              a,
              b
            };
          add({
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2
          }, 'MID', entity, -1, {
            subentityId: sid(`LEADER:S${j-1}`),
            sourceGeometry: sg,
            metadata: {
              ...metadata,
              annotation: true
            }
          })
        }
      pushGeom(o, entity, prefix, metadata);
      return
    }
    if (o.type === 'line') {
      const sg = {
        kind: 'segment',
        a: o.a,
        b: o.b
      };
      add(o.a, 'END', entity, -1, {
        subentityId: sid('A'),
        sourceGeometry: sg,
        metadata
      });
      add(o.b, 'END', entity, -1, {
        subentityId: sid('B'),
        sourceGeometry: sg,
        metadata
      });
      add({
        x: (o.a.x + o.b.x) / 2,
        y: (o.a.y + o.b.y) / 2
      }, 'MID', entity, -1, {
        subentityId: sid('SEG0'),
        sourceGeometry: sg,
        metadata
      });
      addSeg(o.a, o.b, entity, sid('SEG0'), metadata);
      pushGeom(o, entity, prefix, metadata);
      return
    }
    if (o.type === 'pline' || o.type === 'polygon') {
      const pts = o.pts || [];
      for (let j = 0; j < pts.length; j++) add(pts[j], 'END', entity, -1, {
        subentityId: sid(`V${j}`),
        metadata
      });
      for (let j = 1; j < pts.length; j++) {
        const sg = {
          kind: 'segment',
          a: pts[j - 1],
          b: pts[j]
        };
        add({
          x: (pts[j - 1].x + pts[j].x) / 2,
          y: (pts[j - 1].y + pts[j].y) / 2
        }, 'MID', entity, -1, {
          subentityId: sid(`S${j-1}`),
          sourceGeometry: sg,
          metadata
        });
        addSeg(pts[j - 1], pts[j], entity, sid(`S${j-1}`), metadata)
      }
      const closed = o.type === 'polygon' || o.closed === true || (pts.length > 2 && draftingSamePoint(pts[0], pts[pts.length - 1]));
      if (closed && pts.length > 2 && !draftingSamePoint(pts[0], pts[pts.length - 1])) {
        const sg = {
          kind: 'segment',
          a: pts[pts.length - 1],
          b: pts[0]
        };
        add({
          x: (sg.a.x + sg.b.x) / 2,
          y: (sg.a.y + sg.b.y) / 2
        }, 'MID', entity, -1, {
          subentityId: sid('SCLOSE'),
          sourceGeometry: sg,
          metadata
        });
        addSeg(sg.a, sg.b, entity, sid('SCLOSE'), metadata)
      }
      if (snapModeAllowed('GCE') && closed) {
        const c = draftingPolygonCentroid(pts);
        if (c) add(c, 'GCE', entity, -1, {
          subentityId: sid('GCE'),
          metadata
        })
      }
      pushGeom(o, entity, prefix, metadata);
      return
    }
    if (o.type === 'arc') {
      const ad = arcData(o);
      if (ad) {
        const arcSource = {
          type: 'arc',
          a: {
            ...o.a
          },
          m: {
            ...o.m
          },
          b: {
            ...o.b
          }
        };
        add(o.a, 'END', entity, -1, {
          subentityId: sid('A'),
          sourceGeometry: {
            kind: 'arc',
            object: arcSource,
            endpoint: 'A'
          },
          metadata
        });
        add(o.b, 'END', entity, -1, {
          subentityId: sid('B'),
          sourceGeometry: {
            kind: 'arc',
            object: arcSource,
            endpoint: 'B'
          },
          metadata
        });
        add(draftingArcMidpoint(ad), 'MID', entity, -1, {
          subentityId: sid('MID'),
          metadata
        });
        add(ad.c, 'CEN', entity, -1, {
          subentityId: sid('CEN'),
          metadata
        });
        for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
          const q = draftingArcPoint(ad, a);
          if (RI.angleOnArc(q, ad)) add(q, 'QUAD', entity, -1, {
            subentityId: sid(`Q${a}`),
            metadata
          })
        }
        arcs.push({
          ...ad,
          entity,
          object: o,
          subentityId: sid('ARC'),
          metadata
        })
      } else {
        addSeg(o.a, o.m, entity, sid('A-M'), metadata);
        addSeg(o.m, o.b, entity, sid('M-B'), metadata)
      }
      pushGeom(o, entity, prefix, metadata);
      return
    }
    if (o.type === 'rect' || o.type === 'table' || o.type === 'image') {
      const pts = [o.a, {
        x: o.b.x,
        y: o.a.y
      }, o.b, {
        x: o.a.x,
        y: o.b.y
      }];
      for (let j = 0; j < 4; j++) {
        const q = pts[j],
          r = pts[(j + 1) % 4],
          sg = {
            kind: 'segment',
            a: q,
            b: r
          };
        add(q, 'END', entity, -1, {
          subentityId: sid(`V${j}`),
          sourceGeometry: sg,
          metadata
        });
        add({
          x: (q.x + r.x) / 2,
          y: (q.y + r.y) / 2
        }, 'MID', entity, -1, {
          subentityId: sid(`S${j}`),
          sourceGeometry: sg,
          metadata
        });
        if (o.type !== 'image') addSeg(q, r, entity, sid(`S${j}`), metadata)
      }
      if (snapModeAllowed('GCE') && o.type === 'rect') add({
        x: (o.a.x + o.b.x) / 2,
        y: (o.a.y + o.b.y) / 2
      }, 'GCE', entity, -1, {
        subentityId: sid('GCE'),
        metadata
      });
      if (o.type !== 'image') pushGeom(o, entity, prefix, metadata);
      return
    }
    if (o.type === 'circle') {
      add(o.c, 'CEN', entity, -1, {
        subentityId: sid('CEN'),
        metadata
      });
      for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) add({
        x: o.c.x + Math.cos(a) * o.r,
        y: o.c.y + Math.sin(a) * o.r
      }, 'QUAD', entity, -1, {
        subentityId: sid(`Q${a}`),
        metadata
      });
      circles.push({
        c: o.c,
        r: o.r,
        entity,
        object: o,
        subentityId: sid('CIRCLE'),
        metadata
      });
      pushGeom(o, entity, prefix, metadata);
      return
    }
    if (o.type === 'ellipse' || o.type === 'ellipsearc') {
      const G = window.__iCAD_CURVE_GEOMETRY_V05__;
      add(o.c, 'CEN', entity, -1, {
        subentityId: sid('CEN'),
        metadata
      });
      for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
        const q = G?.ellipsePoint?.(o, a);
        if (o.type !== 'ellipsearc' || draftingEllipseArcAngleEligible(o, a)) add(q, 'QUAD', entity, -1, {
          subentityId: sid(`Q${a}`),
          metadata
        })
      }
      if (o.type === 'ellipsearc') {
        add(G?.ellipsePoint?.(o, o.start), 'END', entity, -1, {
          subentityId: sid('A'),
          metadata
        });
        add(G?.ellipsePoint?.(o, o.end), 'END', entity, -1, {
          subentityId: sid('B'),
          metadata
        });
        add(G?.pointAt?.(o, .5), 'MID', entity, -1, {
          subentityId: sid('MID'),
          metadata
        })
      }
      pushGeom(o, entity, prefix, metadata);
      return
    }
    if (o.type === 'spline') {
      const G = window.__iCAD_CURVE_GEOMETRY_V05__;
      add(G?.pointAt?.(o, 0), 'END', entity, -1, {
        subentityId: sid('A'),
        metadata
      });
      add(G?.pointAt?.(o, 1), 'END', entity, -1, {
        subentityId: sid('B'),
        metadata
      });
      const gl = Number(G?.length?.(o)),
        gm = Number.isFinite(gl) && gl > 0 && typeof G?.pointAtLength === 'function' ? G.pointAtLength(o, gl / 2) : G?.pointAt?.(o, .5);
      add(gm, 'MID', entity, -1, {
        subentityId: sid('MID'),
        metadata: {
          ...metadata,
          sharedCurveGeometry: true
        }
      });
      if (o.closed && snapModeAllowed('GCE')) {
        const c = draftingPolygonCentroid(G?.sample?.(o, 48) || []);
        if (c) add(c, 'GCE', entity, -1, {
          subentityId: sid('GCE'),
          metadata
        })
      }
      pushGeom(o, entity, prefix, metadata);
      return
    }
    if (o.type === 'dimension') {
      const dimNodes = [];
      const collect = (q, key) => {
        if (q && Number.isFinite(q.x) && Number.isFinite(q.y)) dimNodes.push({
          q,
          key
        })
      };
      for (const k of ['a', 'b', 'p', 'c', 'v', 'm', 'textPosition']) collect(o[k], k);
      if (o.definition)
        for (const k of ['p1', 'p2', 'location', 'vertex', 'feature', 'leaderEnd', 'datum', 'startPoint', 'endPoint', 'midPoint', 'center']) collect(o.definition[k], `definition.${k}`);
      for (const n of dimNodes) add(n.q, 'NODE', entity, -1, {
        subentityId: sid(`DIM:${n.key}`),
        metadata: {
          ...metadata,
          dimension: true
        }
      });
      pushGeom(o, entity, prefix, metadata);
      return
    }
    if (o.type === 'point') {
      add(o.p, 'NODE', entity, -1, {
        subentityId: sid('NODE'),
        metadata
      });
      pushGeom(o, entity, prefix, metadata);
      return
    }
    if (o.type === 'text' || o.type === 'mtext') {
      add(o.p, 'INS', entity, -1, {
        subentityId: sid('INS'),
        metadata
      });
      pushGeom(o, entity, prefix, metadata);
      return
    }
    pushGeom(o, entity, prefix, metadata)
  };
  for (let entity = 0; entity < S.objects.length && scanned < snapMagnetConfig.maxEntities; entity++) {
    const o = S.objects[entity];
    if (!o || !R.isObjectVisible(o) || !snapEntityNearPointer(o, p, range)) continue;
    scanned++;
    scannedEntities.push(entity);
    if (o.type === 'block') {
      add(o.p, 'INS', entity, -1, {
        subentityId: 'INS',
        metadata: {
          blockReference: true,
          blockName: o.name,
          definitionId: o.definitionId || null
        }
      });
      const attrApi = window.__iCAD_BLOCK_ATTRIBUTE_V01__,
        def = typeof getBlockDefinition === 'function' ? getBlockDefinition(o.name) : null;
      if (attrApi?.worldAttribute && Array.isArray(def?.attributes)) {
        for (const a of def.attributes) {
          const tag = String(a?.tag || '').toUpperCase();
          if (!tag) continue;
          let ref = null,
            item = a;
          if (!a?.constant) {
            ref = (o.attributeRefs || []).find(r => r?.definitionId === a?.id || String(r?.tag || '').toUpperCase() === tag) || null;
            if (!ref) continue;
            item = ref
          }
          let aw = null;
          try {
            aw = attrApi.worldAttribute(o, item)
          } catch (_) {
            aw = null
          }
          if (!aw?.p || aw.invisible) continue;
          add(aw.p, 'INS', entity, -1, {
            subentityId: `ATTR:${tag}:INS`,
            metadata: {
              blockReference: true,
              blockName: o.name,
              definitionId: o.definitionId || null,
              attribute: true,
              attributeType: a?.constant ? 'ATTRIB_CONSTANT' : 'ATTRIB',
              attributeTag: tag,
              attributeEntityId: ref?.entityId || null,
              attributeDefinitionId: a?.id || ref?.definitionId || null
            }
          })
        }
      }
      let leaves = [];
      try {
        leaves = typeof R.blockWorldObjects === 'function' ? (R.blockWorldObjects(o) || []) : []
      } catch (_) {
        leaves = []
      }
      for (let bi = 0; bi < leaves.length && bi < 256; bi++) {
        const child = leaves[bi];
        if (!child || !snapEntityNearPointer(child, p, range)) continue;
        scanGeometry(child, entity, `B${bi}:`, {
          blockReference: true,
          blockName: o.name,
          definitionId: o.definitionId || null,
          childIndex: bi,
          childEntityId: child.entityId || null
        })
      }
      continue
    }
    scanGeometry(o, entity)
  }
  if (snapModeAllowed('INT') || snapModeAllowed('APP')) {
    const geoms = geomEntities.slice(0, 72);
    for (let a = 0; a < geoms.length; a++)
      for (let b = a + 1; b < geoms.length; b++) {
        if (out.length >= snapMagnetConfig.maxCandidates) break;
        const A = geoms[a],
          B = geoms[b],
          r = typeof C.v240EntityIntersections === 'function' ? C.v240EntityIntersections(A.object, B.object) : (typeof v230EntityIntersections === 'function' ? v230EntityIntersections(A.object, B.object) : {
            points: [],
            supported: false
          });
        if (!r?.supported) continue;
        for (const q of r.points || []) {
          const meta = {
            sharedIntersection: true,
            approximate: !!r.approximate,
            sourceA: A.metadata,
            sourceB: B.metadata
          };
          if (snapModeAllowed('INT')) add(q, 'INT', A.entity, B.entity, {
            subentityId: `${A.prefix||''}×${B.prefix||''}`,
            metadata: meta
          });
          if (snapModeAllowed('APP')) add(q, 'APP', A.entity, B.entity, {
            subentityId: `${A.prefix||''}×${B.prefix||''}`,
            metadata: {
              ...meta,
              planarApparent: true
            }
          })
        }
      }
  }
  if (snapModeAllowed('EXT')) {
    const now = Date.now(),
      G = window.__iCAD_CURVE_GEOMETRY_V05__;
    S.draftingTransient.extensionSources = S.draftingTransient.extensionSources.filter(x => now - x.at < 18000);
    for (const sg of S.draftingTransient.extensionSources) {
      if (sg.kind === 'arc' && sg.object && typeof G?.curveParameterCandidates === 'function' && typeof G?.pointAtExtended === 'function') {
        const vals = (G.curveParameterCandidates(sg.object, p) || []).filter(Number.isFinite),
          tol = Math.max(geometryTolerance * 10, 1e-7),
          eligible = sg.endpoint === 'A' ? vals.filter(t => t < -tol) : vals.filter(t => t > 1 + tol);
        if (eligible.length) {
          const t = sg.endpoint === 'A' ? Math.max(...eligible) : Math.min(...eligible),
            q = G.pointAtExtended(sg.object, t);
          add(q, 'EXT', sg.entity, -1, {
            subentityId: sg.subentityId,
            sourceGeometry: {
              kind: 'arc',
              object: sg.object,
              endpoint: sg.endpoint
            },
            metadata: {
              acquired: true,
              sharedCurveGeometry: true,
              extensionEndpoint: sg.endpoint
            }
          })
        }
        continue
      }
      if (sg.kind !== 'segment' || !sg.a || !sg.b) continue;
      const dx = sg.b.x - sg.a.x,
        dy = sg.b.y - sg.a.y,
        l2 = dx * dx + dy * dy;
      if (l2 <= 1e-18) continue;
      const t = ((p.x - sg.a.x) * dx + (p.y - sg.a.y) * dy) / l2;
      if (t < 0 || t > 1) add({
        x: sg.a.x + t * dx,
        y: sg.a.y + t * dy
      }, 'EXT', sg.entity, -1, {
        subentityId: sg.subentityId,
        sourceGeometry: {
          kind: 'segment',
          a: sg.a,
          b: sg.b
        },
        metadata: {
          acquired: true
        }
      })
    }
  }
  if (ref && snapModeAllowed('PERP')) {
    for (const sg of segs) {
      const dx = sg.b.x - sg.a.x,
        dy = sg.b.y - sg.a.y,
        l2 = dx * dx + dy * dy;
      if (l2 <= 1e-18) continue;
      const t = ((ref.x - sg.a.x) * dx + (ref.y - sg.a.y) * dy) / l2;
      if (t >= -geometryTolerance && t <= 1 + geometryTolerance) add({
        x: sg.a.x + t * dx,
        y: sg.a.y + t * dy
      }, 'PERP', sg.entity, -1, {
        subentityId: sg.subentityId,
        sourceGeometry: sg.sourceGeometry,
        metadata: {
          ...sg.metadata,
          referencePoint: {
            ...ref
          }
        }
      })
    }
    for (const c of circles) {
      const vx = ref.x - c.c.x,
        vy = ref.y - c.c.y,
        ll = Math.hypot(vx, vy);
      if (ll > 1e-12) {
        for (const sign of [1, -1]) add({
          x: c.c.x + sign * vx / ll * c.r,
          y: c.c.y + sign * vy / ll * c.r
        }, 'PERP', c.entity, -1, {
          subentityId: c.subentityId,
          metadata: {
            ...c.metadata,
            referencePoint: {
              ...ref
            }
          }
        })
      }
    }
    for (const ad of arcs) {
      const vx = ref.x - ad.c.x,
        vy = ref.y - ad.c.y,
        ll = Math.hypot(vx, vy);
      if (ll > 1e-12)
        for (const sign of [1, -1]) {
          const q = {
            x: ad.c.x + sign * vx / ll * ad.r,
            y: ad.c.y + sign * vy / ll * ad.r
          };
          if (RI.angleOnArc(q, ad)) add(q, 'PERP', ad.entity, -1, {
            subentityId: ad.subentityId,
            metadata: {
              ...ad.metadata,
              referencePoint: {
                ...ref
              }
            }
          })
        }
    }
    for (const ge of geomEntities) {
      const o = ge.object;
      if (!o || !['ellipse', 'ellipsearc', 'spline'].includes(o.type)) continue;
      for (const r of draftingCurveRelationRoots(o, ref, 'PERP')) add(r.q, 'PERP', ge.entity, -1, {
        subentityId: `${ge.prefix||''}PERP`,
        metadata: {
          ...ge.metadata,
          referencePoint: {
            ...ref
          },
          sharedCurveGeometry: true,
          boundedRelationRoot: true
        }
      })
    }
  }
  if (ref && snapModeAllowed('TAN')) {
    for (const c of circles)
      for (const q of draftingTangentPoints(ref, c.c, c.r)) add(q, 'TAN', c.entity, -1, {
        subentityId: c.subentityId,
        metadata: {
          ...c.metadata,
          referencePoint: {
            ...ref
          },
          analytic: true
        }
      });
    for (const ad of arcs)
      for (const q of draftingTangentPoints(ref, ad.c, ad.r))
        if (RI.angleOnArc(q, ad)) add(q, 'TAN', ad.entity, -1, {
          subentityId: ad.subentityId,
          metadata: {
            ...ad.metadata,
            referencePoint: {
              ...ref
            },
            analytic: true
          }
        });
    for (const ge of geomEntities) {
      const o = ge.object;
      if (!o || !['ellipse', 'ellipsearc', 'spline'].includes(o.type)) continue;
      for (const r of draftingCurveRelationRoots(o, ref, 'TANGENT')) add(r.q, 'TAN', ge.entity, -1, {
        subentityId: `${ge.prefix||''}TAN`,
        metadata: {
          ...ge.metadata,
          referencePoint: {
            ...ref
          },
          sharedCurveGeometry: true,
          boundedRelationRoot: true
        }
      })
    }
  }
  if (ref && snapModeAllowed('PAR') && !S.flags.ORTHO) {
    const now = Date.now(),
      tol = Math.max(geometryTolerance * 10, 1e-9);
    S.draftingTransient.parallelSources = S.draftingTransient.parallelSources.filter(x => now - x.at < 18000);
    for (const sg of segs) {
      const dx = sg.b.x - sg.a.x,
        dy = sg.b.y - sg.a.y,
        l2 = dx * dx + dy * dy;
      if (!(l2 > tol * tol)) continue;
      const t = Math.max(0, Math.min(1, ((p.x - sg.a.x) * dx + (p.y - sg.a.y) * dy) / l2)),
        q = {
          x: sg.a.x + t * dx,
          y: sg.a.y + t * dy
        };
      if (dist(p, q) <= range) draftingRegisterParallelSource(sg)
    }
    for (const ps of S.draftingTransient.parallelSources) {
      const vx = p.x - ref.x,
        vy = p.y - ref.y,
        t = vx * ps.dir.x + vy * ps.dir.y,
        q = {
          x: ref.x + ps.dir.x * t,
          y: ref.y + ps.dir.y * t
        };
      add(q, 'PAR', ps.entity, -1, {
        subentityId: ps.subentityId,
        metadata: {
          ...ps.metadata,
          acquired: true,
          parallelDirection: {
            ...ps.dir
          },
          parallelOrigin: {
            ...ref
          },
          sharedTrackingAuthority: true
        }
      })
    }
  }
  if (snapModeAllowed('NEA')) {
    const G = window.__iCAD_CURVE_GEOMETRY_V05__;
    for (const ge of geomEntities) {
      const o = ge.object;
      if (!o) continue;
      let q = null;
      if (typeof G?.closestPoint === 'function') q = G.closestPoint(o, p);
      if (q?.q) add(q.q, 'NEA', ge.entity, -1, {
        subentityId: `${ge.prefix||''}NEA`,
        metadata: {
          ...ge.metadata,
          sharedCurveGeometry: true
        }
      });
      else if (o.type === 'point') add(o.p, 'NEA', ge.entity, -1, {
        subentityId: `${ge.prefix||''}NEA`,
        metadata: ge.metadata
      })
    }
  }
  return out
}
export function snapCandidateContextPenalty(c) {
  if (['MOVE', 'COPY', 'ROTATE', 'SCALE'].includes(S.mode) && S.opBase && c.type === 'NEA') return 2;
  if (['LINE', 'PLINE', 'POLYGON'].includes(S.mode) && ['END', 'INT', 'MID'].includes(c.type)) return -1;
  return 0
}
export function snapCandidateTier(c) {
  if (['END', 'MID', 'CEN', 'INT', 'QUAD', 'NODE', 'INS', 'GCE'].includes(c.type)) return 0;
  if (['PERP', 'TAN'].includes(c.type)) return 1;
  return 2
}
export function rankSnapCandidates(candidates) {
  return candidates.slice().sort((a, b) => {
    const at = snapCandidateTier(a),
      bt = snapCandidateTier(b);
    if (at !== bt) return at - bt;
    const ad = a.screenDistance,
      bd = b.screenDistance;
    if (Math.abs(ad - bd) > .25) return ad - bd;
    const ap = (snapPriority[a.type] ?? 50) + snapCandidateContextPenalty(a),
      bp = (snapPriority[b.type] ?? 50) + snapCandidateContextPenalty(b);
    if (ap !== bp) return ap - bp;
    return snapCandidateId(a).localeCompare(snapCandidateId(b))
  })
}
export function resolveSnapMagnet(p, context = null) {
  snapMagnetConfig.acquirePx = Math.max(1, Math.min(50, Number(draftingAppSettings.aperturePx) || 12));
  snapMagnetConfig.releasePx = Math.max(snapMagnetConfig.acquirePx + 4, Math.round(snapMagnetConfig.acquirePx * 1.5));
  RI.snapMagnetState.raw = {
    x: p.x,
    y: p.y
  };
  if (!S.flags.OSNAP) {
    clearSnapMagnet('osnap-off');
    return null
  }
  const candidates = R.snapCandidateProvider(p, snapMagnetConfig.releasePx, context),
    ranked = rankSnapCandidates(candidates),
    sig = ranked.map(snapCandidateId).join(';');
  RI.snapMagnetState.candidates = candidates;
  if (sig !== S.draftingTransient.lastCandidateSignature) {
    S.draftingTransient.lastCandidateSignature = sig;
    S.draftingTransient.cycleOffset = 0
  }
  const locked = RI.snapMagnetState.locked;
  if (locked && S.draftingTransient.cycleOffset === 0) {
    const same = candidates.find(c => snapCandidateId(c) === locked.id);
    if (same && same.screenDistance <= snapMagnetConfig.releasePx) {
      RI.snapMagnetState.effective = RI.cloneObj(same.pt);
      RI.snapMagnetState.locked = {
        ...same,
        id: locked.id
      };
      RI.snapMagnetState.lastReason = 'hysteresis-hold';
      S.draftingTransient.lastResolved = RI.snapMagnetState.locked;
      return RI.snapMagnetState.locked
    }
    RI.snapMagnetState.locked = null
  }
  const eligible = ranked.filter(c => c.screenDistance <= snapMagnetConfig.acquirePx);
  if (!eligible.length) {
    RI.snapMagnetState.effective = {
      x: p.x,
      y: p.y
    };
    RI.snapMagnetState.lastReason = 'no-candidate';
    S.draftingTransient.lastResolved = null;
    return null
  }
  const idx = ((S.draftingTransient.cycleOffset % eligible.length) + eligible.length) % eligible.length,
    best = {
      ...eligible[idx]
    };
  best.id = snapCandidateId(best);
  RI.snapMagnetState.locked = best;
  RI.snapMagnetState.effective = RI.cloneObj(best.pt);
  RI.snapMagnetState.lastReason = idx ? 'cycled' : 'acquired';
  S.draftingTransient.lastResolved = best;
  return best
}
export function osnap(p) {
  return resolveSnapMagnet(p)
}

function cursor(e) {
  const r = wrap.getBoundingClientRect();
  mouse.x = e.clientX - r.left;
  mouse.y = e.clientY - r.top;
  let p = wrd(mouse.x, mouse.y),
    g = snapGrid(p),
    s = osnap(p),
    track = null,
    polar = null;
  if (s) {
    g = s.pt;
    rememberOsnapTrack(s)
  } else {
    track = applyObjectTrack(g);
    if (track) {
      g = track.pt
    } else {
      polar = applyPolarTrack(g);
      if (polar) g = polar.pt
    }
  }
  if (s || track || polar) {
    let info = s || track || polar,
      sp = scr(g);
    snapmark.style.left = sp.x + 'px';
    snapmark.style.top = sp.y + 'px';
    snapmark.className = 'snapmark ' + (info.type === 'CEN' ? 'center' : '');
    snapmark.style.display = 'block';
    snaplabel.textContent = info.type;
    snaplabel.style.left = sp.x + 'px';
    snaplabel.style.top = sp.y + 'px';
    snaplabel.style.display = 'block';
    showTrackGuides(track || (s?.type === 'PAR' && s.metadata?.parallelDirection ? {
      axis: 'parallel',
      origin: s.metadata.parallelOrigin || s.pt,
      direction: s.metadata.parallelDirection
    } : null))
  } else {
    snapmark.style.display = snaplabel.style.display = 'none';
    showTrackGuides(null)
  }
  mouse.w = g;
  coord.textContent = `${spaceLabel()} ${g.x.toFixed(1)}, ${g.y.toFixed(1)} | ${Math.round(S.view.s*100)}%`;
  cx.style.left = (mouse.x - 52) + 'px';
  cx.style.top = mouse.y + 'px';
  cy.style.left = mouse.x + 'px';
  cy.style.top = (mouse.y - 52) + 'px';
  pick.style.left = mouse.x + 'px';
  pick.style.top = mouse.y + 'px';
  cx.style.display = cy.style.display = 'block';
  pick.style.display = ((!drawModes.has(S.mode) || S.mode === 'MTEXT') && !S.selectFirst && S.mode !== 'PAN') ? 'block' : 'none';
  if (S.mode === 'MTEXT') {
    pick.classList.add('mtext-active');
    wrap.classList.add('icad-mtext-command-active')
  } else {
    pick.classList.remove('mtext-active');
    wrap.classList.remove('icad-mtext-command-active')
  }
  return g
}
export function updateSelectPreview(p) {
  if (!S.selectFirst) return;
  const dx = mouse.x - S.selectFirst.sx;
  selbox.style.display = 'block';
  selbox.classList.toggle('cross', dx < 0);
  selbox.style.left = Math.min(S.selectFirst.sx, mouse.x) + 'px';
  selbox.style.top = Math.min(S.selectFirst.sy, mouse.y) + 'px';
  selbox.style.width = Math.abs(dx) + 'px';
  selbox.style.height = Math.abs(mouse.y - S.selectFirst.sy) + 'px';
  log(dx < 0 ? 'Crossing preview' : 'Window preview');
}
S.cadDrawFramePending = false;

function requestCadDrawFrame() {
  if (S.cadDrawFramePending) return;
  S.cadDrawFramePending = true;
  const raf = window.requestAnimationFrame || ((fn) => setTimeout(fn, 16));
  raf(() => {
    S.cadDrawFramePending = false;
    R.draw()
  });
}

function finishSelectionBox(p, e = {
  shiftKey: false
}) {
  if (!S.selectFirst) return;
  const dx = mouse.x - S.selectFirst.sx,
    dy = mouse.y - S.selectFirst.sy;
  if (Math.hypot(dx, dy) < 3) {
    S.selectFirst = null;
    selbox.style.display = 'none';
    R.draw();
    return;
  }
  const a = S.selectFirst.sw,
    b = p,
    r = {
      minx: Math.min(a.x, b.x),
      miny: Math.min(a.y, b.y),
      maxx: Math.max(a.x, b.x),
      maxy: Math.max(a.y, b.y)
    },
    cross = dx < 0;
  if (S.mode === 'ZOOMW') {
    RI.zoomToRect(r);
    S.selectFirst = null;
    selbox.style.display = 'none';
    R.setMode('SELECT');
    return;
  }
  if (!e.shiftKey) S.selected.clear();
  const arr = activeEditObjects();
  arr.forEach((o, i) => {
    if (!o || !R.isObjectVisible(o)) return;
    let bb = R.bbox(o);
    let ok = cross ? !(bb.maxx < r.minx || bb.minx > r.maxx || bb.maxy < r.miny || bb.miny > r.maxy) : (bb.minx >= r.minx && bb.maxx <= r.maxx && bb.miny >= r.miny && bb.maxy <= r.maxy);
    if (ok) S.selected.add(i)
  });
  log(`${cross?'Crossing':'Window'} selected ${S.selected.size}`);
  S.selectFirst = null;
  selbox.style.display = 'none';
  R.draw();
}
wrap.addEventListener('mousemove', e => {
  let p = R.cursor(e);
  if (S.pan) {
    if (S.viewportEdit) {
      if (currentViewport().locked) {
        S.pan = null;
        log('VPLOCK: viewport locked; unlock to pan/zoom');
        return
      }
      S.view.x = S.pan.vx + (mouse.x - S.pan.x) / Math.max(.001, S.layoutView.s);
      S.view.y = S.pan.vy + (mouse.y - S.pan.y) / Math.max(.001, S.layoutView.s)
    } else {
      S.view.x = S.pan.vx + (mouse.x - S.pan.x);
      S.view.y = S.pan.vy + (mouse.y - S.pan.y)
    }
    R.requestCadDrawFrame();
    return
  }
  if (S.viewportGripDrag) {
    updateViewportGripDrag();
    R.requestCadDrawFrame();
    return
  }
  if (S.layoutGripDrag) {
    R.updateLayoutGripDrag(mouse.w);
    R.requestCadDrawFrame();
    return
  }
  if (S.modelGripDrag) {
    S.modelGripHover = null;
    R.updateModelGripDrag(mouse.w);
    R.requestCadDrawFrame();
    return
  }
  const __gripHoverNow = (S.mode === 'SELECT' && !(S.currentSpace === 'LAYOUT' && !S.viewportEdit)) ? hitModelGrip(mouse.w) : null;
  const __gripHoverChanged = (S.modelGripHover?.index !== __gripHoverNow?.index) || (S.modelGripHover?.grip?.kind !== __gripHoverNow?.grip?.kind) || (S.modelGripHover?.grip?.key !== __gripHoverNow?.grip?.key) || (S.modelGripHover?.grip?.index !== __gripHoverNow?.grip?.index) || (S.modelGripHover?.grip?.segment !== __gripHoverNow?.grip?.segment);
  if (__gripHoverChanged) {
    S.modelGripHover = __gripHoverNow ? {
      index: __gripHoverNow.index,
      grip: RI.cloneObj(__gripHoverNow.grip)
    } : null;
    R.requestCadDrawFrame()
  }
  let h = (typeof G.v312PointInputPhase === 'function' && G.v312PointInputPhase()) ? -1 : ((S.currentSpace === 'LAYOUT' && !S.viewportEdit) ? hitLayoutObject(mouse.w) : hit(mouse.w));
  if (h !== S.hoverIndex) {
    S.hoverIndex = h;
    R.requestCadDrawFrame()
  }
  if (S.selectFirst) {
    updateSelectPreview(p);
    return
  }
  if ((S.mode === 'MOVE' || S.mode === 'COPY' || S.mode === 'STRETCH') && S.opBase && S.selected.size) {
    let dx = p.x - S.opBase.x,
      dy = p.y - S.opBase.y;
    {
      const arr = activeEditObjects();
      S.ghost = [...S.selected].map(i => {
        let o = RI.cloneObj(arr[i]);
        R.moveObj(o, dx, dy);
        return o
      });
      R.requestCadDrawFrame();
      return
    }
  }
  if (false && S.mode === 'ARRAY' && S.opBase && S.selected.size) {
    return
  }
  if (false && S.mode === 'ARRAYPOLAR' && S.opBase && S.selected.size) {
    return
  }
  if (S.mode === 'ALIGN' && S.opBase && S.selected.size) {
    let dx = p.x - S.opBase.x,
      dy = p.y - S.opBase.y;
    const arr = activeEditObjects();
    S.ghost = [...S.selected].filter(i => arr[i]).map(i => {
      let o = RI.cloneObj(arr[i]);
      R.moveObj(o, dx, dy);
      return o
    });
    R.requestCadDrawFrame();
    return
  }
  if (S.mode === 'ROTATE' && S.opBase && S.selected.size) {
    let ang = Math.atan2(p.y - S.opBase.y, p.x - S.opBase.x);
    const arr = activeEditObjects();
    S.ghost = [...S.selected].filter(i => arr[i]).map(i => R.rotateObj(RI.cloneObj(arr[i]), S.opBase, ang));
    R.requestCadDrawFrame();
    return
  }
  if (S.mode === 'MIRROR' && S.mirrorP1 && S.selected.size) {
    S.ghost = [...S.selected].map(i => RI.mirrorObj(RI.cloneObj(S.objects[i]), S.mirrorP1, p));
    R.requestCadDrawFrame();
    return
  }
  if (S.mode === 'SCALE' && S.opBase && S.selected.size) {
    let f = Math.max(.05, dist(S.opBase, p) / (S.grid * 3));
    const arr = activeEditObjects();
    S.ghost = [...S.selected].filter(i => arr[i]).map(i => R.scaleObj(RI.cloneObj(arr[i]), S.opBase, f));
    R.requestCadDrawFrame();
    log('SCALE factor ' + f.toFixed(2));
    return
  }
  if (S.mode === 'OFFSET' && S.offsetTarget !== null) {
    S.ghost = R.offsetObj(S.objects[S.offsetTarget], p);
    R.requestCadDrawFrame();
    return
  }
  if (isDimensionMode(S.mode) && S.dimPoints && S.dimPoints.length) {
    updateDimensionPreview(p);
    return
  }
  if (S.basePoint) {
    let q = p;
    if (S.flags.ORTHO) {
      if (typeof G.navOrthoPoint === 'function') q = G.navOrthoPoint(S.basePoint, q);
      else if (Math.abs(q.x - S.basePoint.x) > Math.abs(q.y - S.basePoint.y)) q.y = S.basePoint.y;
      else q.x = S.basePoint.x
    }
    if (S.mode === 'MEASURE') S.temp = {
      type: 'line',
      a: S.basePoint,
      b: q,
      color: '#ffd660',
      lw: 1
    };
    if (S.mode === 'LINE') S.temp = {
      type: 'line',
      a: S.basePoint,
      b: q,
      color: S.state.color,
      lw: S.state.lw
    };
    if (S.mode === 'XLINE') S.temp = {
      type: 'xline',
      a: S.basePoint,
      b: q,
      color: S.state.color,
      lw: S.state.lw
    };
    if (S.mode === 'PLINE') S.temp = {
      type: 'pline',
      pts: [...(S.polyPoints || [S.basePoint]), q],
      color: S.state.color,
      lw: S.state.lw
    };
    if (S.mode === 'SPLINE' || S.mode === 'REVISION' || S.mode === 'SKETCH') S.temp = {
      type: S.mode.toLowerCase(),
      pts: [...(S.polyPoints || [S.basePoint]), q],
      color: S.state.color,
      lw: S.state.lw
    };
    if (S.mode === 'RECT') S.temp = {
      type: 'rect',
      a: S.basePoint,
      b: q,
      color: S.state.color,
      lw: S.state.lw
    };
    if (S.mode === 'MTEXT') S.temp = {
      type: 'rect',
      a: S.basePoint,
      b: q,
      color: '#dce6ef',
      lw: 1
    };
    if (S.mode === 'IMAGE' || S.mode === 'WIPEOUT') S.temp = {
      type: S.mode.toLowerCase(),
      a: S.basePoint,
      b: q,
      color: S.state.color,
      lw: S.state.lw
    };
    if (S.mode === 'IMAGEATTACH') S.temp = {
      type: 'image',
      a: S.basePoint,
      b: q,
      src: S.bitmapPendingData,
      name: S.bitmapPendingName || 'bitmap reference',
      opacity: S.bitmapDefaultOpacity,
      locked: true,
      color: S.state.color,
      lw: 1,
      externalRef: true,
      fit: S.bitmapFitMode,
      naturalW: S.bitmapPendingNatural.w || 0,
      naturalH: S.bitmapPendingNatural.h || 0
    };
    if (S.mode === 'CIRCLE') S.temp = {
      type: 'circle',
      c: S.basePoint,
      r: dist(S.basePoint, q),
      color: S.state.color,
      lw: S.state.lw
    };
    if (S.mode === 'DONUT') S.temp = {
      type: 'donut',
      c: S.basePoint,
      r1: Math.max(2, dist(S.basePoint, q) * .45),
      r2: Math.max(4, dist(S.basePoint, q)),
      color: S.state.color,
      lw: S.state.lw
    };
    if (S.mode === 'ELLIPSE') S.temp = {
      type: 'ellipse',
      c: S.basePoint,
      rx: q.x - S.basePoint.x,
      ry: q.y - S.basePoint.y,
      color: S.state.color,
      lw: S.state.lw
    };
    if (S.mode === 'ELLIPSEARC') S.temp = {
      type: 'ellipsearc',
      c: S.basePoint,
      rx: q.x - S.basePoint.x,
      ry: q.y - S.basePoint.y,
      start: 0,
      end: Math.PI * 1.5,
      color: S.state.color,
      lw: S.state.lw
    };
    if (S.mode === 'ARC' && S.arcPoints && S.arcPoints.length === 1) S.temp = {
      type: 'line',
      a: S.arcPoints[0],
      b: q,
      color: S.state.color,
      lw: S.state.lw
    };
    if (S.mode === 'ARC' && S.arcPoints && S.arcPoints.length === 2) S.temp = {
      type: 'arc',
      a: S.arcPoints[0],
      m: S.arcPoints[1],
      b: q,
      color: S.state.color,
      lw: S.state.lw
    };
    if (S.mode === 'POLYGON') S.temp = polygonPreviewObject(q);
    R.requestCadDrawFrame()
  }
});
wrap.addEventListener('mouseleave', () => {
  cx.style.display = cy.style.display = pick.style.display = snapmark.style.display = snaplabel.style.display = 'none';
  if (trackx) trackx.style.display = 'none';
  if (tracky) tracky.style.display = 'none'
});
wrap.addEventListener('mousedown', e => {
  R.cursor(e);
  if (e.button === 0 && S.draftingTransient.temporaryTrackingArmed) {
    acceptTemporaryTrackingPoint(mouse.w);
    e.preventDefault();
    e.stopImmediatePropagation();
    return
  }
  const consumeTT = e.button === 0 && !!S.draftingTransient.temporaryTrackingPoint && temporaryTrackingCanArm();
  if (consumeTT) setTimeout(() => clearTemporaryTrackingPoint('point-accepted'), 0);
  if (!['SELECT', 'PAN', 'ZOOMW', 'MEASURE', 'ZOOMCENTER', 'UCSORIGIN', 'UCSOBJECT'].includes(S.mode)) {
    historyPrepare(S.mode);
    setTimeout(R.historyCommit, 0)
  }
  if (e.button === 1) {
    e.preventDefault();
    e.stopPropagation();
    let now = Date.now();
    if (now - S.lastMiddleClick < 420) {
      S.pan = null;
      RI.zoomExtents();
      S.lastMiddleClick = 0;
      return
    }
    S.lastMiddleClick = now;
    G.navPushView?.('PAN');
    S.pan = {
      x: mouse.x,
      y: mouse.y,
      vx: S.view.x,
      vy: S.view.y
    };
    log('PAN: middle button drag / double click = Zoom Extents');
    return
  }
  if (e.buttons === 4 || e.altKey || S.mode === 'PAN') {
    e.preventDefault();
    G.navPushView?.('PAN');
    S.pan = {
      x: mouse.x,
      y: mouse.y,
      vx: S.view.x,
      vy: S.view.y
    };
    return
  }
  let p = mouse.w;
  if (S.currentSpace === 'LAYOUT' && !S.viewportEdit && S.mode === 'SELECT') {
    if (S.viewportGripDrag && S.viewportGripHot) {
      e.preventDefault();
      commitViewportGripEdit();
      return
    }
    const vg = hitViewportGrip(mouse.x, mouse.y);
    if (vg) {
      e.preventDefault();
      historyPrepare('Viewport Grip Edit');
      R.startViewportGripDrag(vg);
      return
    }
    const lg = hitLayoutGrip(p);
    if (lg) {
      R.startLayoutGripDrag(lg, p);
      return
    }
  }
  if (S.mode === 'SELECT' && !(S.currentSpace === 'LAYOUT' && !S.viewportEdit)) {
    const mg = hitModelGrip(p);
    if (mg) {
      R.startModelGripDrag(mg, p);
      return
    }
    if (typeof G.v313ClearHot === 'function' && G.v313State?.hotGrips?.length) {
      G.v313ClearHot();
      R.draw()
    }
  }
  if (S.currentSpace === 'LAYOUT' && !S.viewportEdit && R.handleLayoutMouseDown(e, p)) return;
  if (typeof G.navAcceptPoint === 'function' && G.navAcceptPoint(p)) {
    return
  }
  if (S.mode === 'SELECT' || S.mode === 'ZOOMW') {
    if (S.selectFirst) {
      R.finishSelectionBox(p, e);
      return
    }
    let i = (S.mode === 'SELECT' && !(S.currentSpace === 'LAYOUT' && !S.viewportEdit)) ? R.cyclePick(p) : -1;
    if (i > -1) {
      rememberSelection();
      if (!e.shiftKey) S.selected.clear();
      addSelectionWithGroup(i);
      R.draw();
      window.__iCAD_U1__?.refresh?.(true); // u1RefreshTop is IIFE-local in ui/025, exposed as __iCAD_U1__.refresh
      log(`Pick selected ${S.selected.size}${S.selectionCycle.indices.length>1?' / cycle '+(S.selectionCycle.cursor+1)+' of '+S.selectionCycle.indices.length:''}`);
      return
    }
    S.selectFirst = {
      sx: mouse.x,
      sy: mouse.y,
      sw: p
    };
    log((S.mode === 'ZOOMW' ? 'ZOOM WINDOW' : 'SELECT') + ': specify opposite corner / Esc cancel');
    return
  }
  if (S.mode === 'MEASURE') {
    measureAtPoint(p);
    return
  }
  if (S.mode === 'AREA') {
    areaAtPoint(p);
    return
  }
  if (isDimensionMode(S.mode)) {
    R.dimensionAtPoint(p);
    return
  }
  if (S.mode === 'IMAGEATTACH') {
    R.placeBitmapAtPoint(p);
    return
  }
  if (S.mode === 'POLYGON') {
    const s = S.polygonCommandState;
    if (s.stage === 'CENTER') {
      s.center = RI.cloneObj(p);
      S.basePoint = RI.cloneObj(p);
      s.stage = 'MODE';
      S.temp = null;
      R.draw();
      log('POLYGON: choose Inscribed [I] or Circumscribed [C]');
      R.v31UpdateDyn?.();
      return
    }
    if (s.stage === 'RADIUS') {
      const candidate = polygonPreviewObject(p);
      if (!candidate) {
        S.temp = null;
        R.draw();
        log('POLYGON: radius must be greater than 0');
        return
      }
      historyPrepare('POLYGON');
      S.temp = candidate;
      S.objects.push(R.applyDefaults(S.temp));
      S.lastCreatedIndex = S.objects.length - 1;
      s.orientation = S.temp.orientation;
      s.radius = S.temp.radius;
      S.temp = null;
      R.historyCommit();
      R.draw();
      R.v31EndCommand(`POLYGON ${s.sideCount} ${s.mode} complete`);
      return
    }
    log(s.stage === 'SIDES' ? 'POLYGON: enter number of sides (3 or greater)' : 'POLYGON: choose Inscribed [I] or Circumscribed [C]');
    return
  }
  if (S.mode === 'LINE' || S.mode === 'XLINE' || S.mode === 'RECT' || S.mode === 'CIRCLE' || S.mode === 'DONUT' || S.mode === 'ELLIPSE' || S.mode === 'ELLIPSEARC' || S.mode === 'IMAGE' || S.mode === 'WIPEOUT') {
    if (!S.basePoint) {
      S.basePoint = p;
      log(S.mode + ': specify next point')
    } else {
      if (S.temp) S.objects.push(R.applyDefaults(S.temp));
      S.lastCreatedIndex = S.objects.length - 1;
      if (S.mode === 'LINE') S.basePoint = S.temp.b;
      else S.basePoint = null;
      S.temp = null;
      R.draw();
      log(S.mode + (S.mode === 'LINE' ? ': specify next point / Enter end' : ' done'))
    }
    return
  }
  if (S.mode === 'ARC') {
    if (!S.arcPoints) {
      S.arcPoints = [p];
      S.basePoint = p;
      S.temp = null;
      log('ARC: specify second point')
    } else if (S.arcPoints.length === 1) {
      S.arcPoints.push(p);
      S.basePoint = p;
      S.temp = null;
      log('ARC: specify end point')
    } else {
      S.objects.push({
        type: 'arc',
        a: S.arcPoints[0],
        m: S.arcPoints[1],
        b: p,
        color: S.state.color,
        lw: S.state.lw
      });
      S.lastCreatedIndex = S.objects.length - 1;
      S.arcPoints = null;
      S.basePoint = null;
      S.temp = null;
      R.draw();
      log('ARC done')
    }
    return
  }
  if (S.mode === 'PLINE' || S.mode === 'SPLINE' || S.mode === 'REVISION' || S.mode === 'SKETCH') {
    if (!S.polyPoints) {
      S.polyPoints = [p];
      S.basePoint = p;
      S.temp = null;
      log(S.mode + ': specify next point')
    } else {
      S.polyPoints.push(p);
      S.basePoint = p;
      S.temp = {
        type: S.mode.toLowerCase(),
        pts: S.polyPoints.slice(),
        color: S.state.color,
        lw: S.state.lw
      };
      R.draw();
      log(S.mode + ': specify next point / Enter end')
    }
    return
  }
  if (S.mode === 'HATCH' || S.mode === 'GRADIENT') {
    let i = hit(p);
    if (i > -1) {
      S.selected.clear();
      S.selected.add(i);
      if (S.mode === 'HATCH' && window.__iCAD_P1__?.applyHatch) {
        const n = window.__iCAD_P1__.applyHatch();
        if (n > 0) {
          S.lastCreatedIndex = S.objects.length - 1;
          log('HATCH created')
        } else log('HATCH: selected object must form a valid closed boundary')
      } else if (S.mode === 'GRADIENT' && window.__iCAD_P1__?.applyGradient) {
        const n = window.__iCAD_P1__.applyGradient();
        if (n > 0) {
          S.lastCreatedIndex = S.objects.length - 1;
          log('GRADIENT created')
        } else log('GRADIENT: selected object must form a valid closed boundary')
      } else log(S.mode + ': drafting fill authority unavailable')
    } else log(S.mode + ': select closed object');
    return
  }
  if (S.mode === 'POINT') {
    S.objects.push({
      type: 'point',
      p,
      color: S.state.color,
      lw: S.state.lw
    });
    S.selected.clear();
    S.selected.add(S.objects.length - 1);
    R.draw();
    log('POINT placed');
    return
  }
  if (S.mode === 'MTEXT') {
    if (!S.basePoint) {
      S.basePoint = RI.cloneObj(p);
      S.temp = null;
      log('MTEXT: specify opposite corner [Height/Justify/Line spacing/Rotation/Style/Width]');
      return
    }
    const a = RI.cloneObj(S.basePoint),
      b = RI.cloneObj(p),
      r = G.icadMTextWorldRect(a, b);
    S.basePoint = null;
    S.temp = null;
    if (Math.abs(a.x - b.x) <= geometryTolerance || Math.abs(a.y - b.y) <= geometryTolerance) {
      log('MTEXT: text window must have non-zero width and height');
      return
    }
    const lr = layerRecord(S.layers.current);
    if (lr?.locked || lr?.frozen) {
      log(`MTEXT: current layer ${S.layers.current} is ${lr.locked?'locked':'frozen'}`);
      return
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
      const o = R.applyDefaults({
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
      S.objects.push(o);
      if (typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(S.objects);
      S.selected.clear();
      S.selected.add(S.objects.length - 1);
      R.historyCommit();
      R.draw();
      log('MTEXT placed')
    }, () => {
      log('MTEXT cancelled')
    });
    return
  }
  if (S.mode === 'TABLE') {
    if (!S.basePoint) {
      S.basePoint = p;
      log('TABLE: specify opposite corner')
    } else {
      const a = S.basePoint;
      S.basePoint = null;
      icadTableCreate(a, p, {
        paperSpace: false
      })
    }
    return
  }
  if (S.mode === 'BLOCK') {
    let i = S.selected.size ? [...S.selected][0] : hit(p);
    if (i > -1 && !S.selected.size) S.selected.add(i);
    if (S.selected.size) {
      const def = R.createBlockDefinitionFromSelection(S.blockDefinitions.current || 'BLOCK_1');
      if (def) {
        R.insertBlockReference(def.name, p, 1)
      }
      R.draw()
    } else log('BLOCK: select source object or use BMAKE name');
    return
  }
  if (S.mode === 'INSERT') {
    R.insertBlockReference(S.pendingBlockInsertName || S.blockDefinitions.current, p, 1);
    return
  }
  if (S.mode === 'BOUNDARY') {
    let i = hit(p);
    if (i > -1 && window.__iCAD_P1__?.makeBoundary) {
      S.selected.clear();
      S.selected.add(i);
      const n = window.__iCAD_P1__.makeBoundary('SELECTED');
      if (n <= 0) log('BOUNDARY: selected object must form a valid closed boundary')
    } else log('BOUNDARY: select closed object');
    return
  }
  if (S.mode === 'REGION') {
    let i = hit(p);
    if (i > -1) {
      let o = RI.cloneObj(S.objects[i]);
      let b = R.bbox(o);
      let pts = o.pts || [{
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
      S.objects.push({
        type: 'region',
        pts,
        color: S.state.color,
        lw: S.state.lw,
        fill: 'rgba(255,255,255,.12)'
      });
      S.selected.clear();
      S.selected.add(S.objects.length - 1);
      R.draw();
      log('REGION created')
    } else log('REGION: select closed area');
    return
  }
  if (S.mode === 'MATCHPROP') {
    let i = hit(p);
    if (i < 0) {
      log('MATCHPROP: select source or target');
      return
    }
    if (S.matchSource === null) {
      S.matchSource = i;
      S.selected.clear();
      S.selected.add(i);
      R.draw();
      log('MATCHPROP: select target object')
    } else {
      R.copyProps(S.objects[S.matchSource], S.objects[i]);
      S.selected.clear();
      S.selected.add(i);
      S.matchSource = null;
      R.draw();
      log('MATCHPROP done')
    }
    return
  }
  /* Legacy ARRAY/ARRAYPOLAR click flow removed: it was disabled with
     if(false && ...) and called polarArrayPreview/arrayPreview, which
     never existed; canonical array flow lives in 093 command interaction. */
  if (S.mode === 'ALIGN') {
    if (!S.selected.size) {
      let i = hit(p);
      if (i > -1) {
        S.selected.add(i);
        R.draw();
        log('ALIGN: specify source point')
      } else log('ALIGN: select object first');
      return
    }
    if (!S.opBase) {
      S.opBase = p;
      S.ghost = null;
      log('ALIGN: specify destination point');
      return
    }
    let dx = p.x - S.opBase.x,
      dy = p.y - S.opBase.y;
    S.selected.forEach(i => R.moveObj(S.objects[i], dx, dy));
    S.opBase = null;
    S.ghost = null;
    R.draw();
    log('ALIGN done');
    return
  }
  if (S.mode === 'TEXT') {
    let t = prompt('Text', 'TEXT');
    if (t) {
      S.objects.push({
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
      R.draw()
    }
    return
  }
  if (S.mode === 'ERASE') {
    eraseSelectHit(hit(p));
    return
  }
  if (S.mode === 'MOVE' || S.mode === 'COPY' || S.mode === 'STRETCH') {
    if (!S.selected.size) {
      let i = hit(p);
      if (i > -1) {
        S.selected.add(i);
        R.draw();
        log(S.mode + ': specify base point')
      } else log(S.mode + ': select object first');
      return
    }
    if (!S.opBase) {
      S.opBase = p;
      S.ghost = null;
      log(S.mode + ': specify second point');
      return
    }
    let dx = p.x - S.opBase.x,
      dy = p.y - S.opBase.y;
    if (S.mode === 'MOVE' || S.mode === 'STRETCH') {
      S.selected.forEach(i => R.moveObj(S.objects[i], dx, dy));
      log(S.mode + ' done')
    } else {
      let added = [];
      S.selected.forEach(i => {
        let o = RI.cloneObj(S.objects[i]);
        R.moveObj(o, dx, dy);
        S.objects.push(o);
        added.push(S.objects.length - 1)
      });
      S.selected.clear();
      added.forEach(i => S.selected.add(i));
      log('COPY done')
    }
    S.opBase = null;
    S.ghost = null;
    R.draw();
    return
  }
  if (S.mode === 'ROTATE') {
    if (!S.selected.size) {
      let i = hit(p);
      if (i > -1) {
        S.selected.add(i);
        R.draw();
        log('ROTATE: specify base point')
      } else log('ROTATE: select object first');
      return
    }
    if (!S.opBase) {
      S.opBase = p;
      S.ghost = null;
      log('ROTATE: specify rotation angle point');
      return
    }
    let ang = Math.atan2(p.y - S.opBase.y, p.x - S.opBase.x);
    S.selected.forEach(i => {
      S.objects[i] = R.rotateObj(S.objects[i], S.opBase, ang)
    });
    S.opBase = null;
    S.ghost = null;
    R.draw();
    log('ROTATE done');
    return
  }
  if (S.mode === 'SCALE') {
    if (!S.selected.size) {
      let i = hit(p);
      if (i > -1) {
        S.selected.add(i);
        R.draw();
        log('SCALE: specify base point')
      } else log('SCALE: select object first');
      return
    }
    if (!S.opBase) {
      S.opBase = p;
      S.ghost = null;
      log('SCALE: specify scale point')
    } else {
      let f = Math.max(.05, dist(S.opBase, p) / (S.grid * 3));
      S.selected.forEach(i => {
        S.objects[i] = R.scaleObj(S.objects[i], S.opBase, f)
      });
      S.opBase = null;
      S.ghost = null;
      R.draw();
      log('SCALE done ' + f.toFixed(2))
    }
    return
  }
  if (S.mode === 'MIRROR') {
    if (!S.selected.size) {
      let i = hit(p);
      if (i > -1) {
        S.selected.add(i);
        R.draw();
        log('MIRROR: specify first point of mirror line')
      } else log('MIRROR: select object first');
      return
    }
    if (!S.mirrorP1) {
      S.mirrorP1 = p;
      S.ghost = null;
      log('MIRROR: specify second point of mirror line');
      return
    }
    S.selected.forEach(i => {
      S.objects[i] = RI.mirrorObj(S.objects[i], S.mirrorP1, p)
    });
    S.mirrorP1 = null;
    S.ghost = null;
    R.draw();
    log('MIRROR done');
    return
  }
  if (S.mode === 'TRIM') {
    R.trimAtPoint(p);
    R.draw();
    return
  }
  if (S.mode === 'EXTEND') {
    R.extendAtPoint(p);
    R.draw();
    return
  }
  if (S.mode === 'FILLET') {
    R.filletAtPoint(p);
    R.draw();
    return
  }
  if (S.mode === 'CHAMFER') {
    R.chamferAtPoint(p);
    R.draw();
    return
  }
  if (S.mode === 'LENGTHEN') {
    RI.lengthenAtPoint(p);
    R.draw();
    return
  }
  if (S.mode === 'BREAK' || S.mode === 'BREAKPOINT') {
    RI.breakAtPoint(p);
    R.draw();
    return
  }
  if (S.mode === 'DRAWORDER') {
    let i = activeHit(p);
    if (i > -1) {
      S.selected.clear();
      S.selected.add(i);
      RI.bringFront();
    } else log('DRAWORDER: select object');
    R.draw();
    return
  }
  if (S.mode === 'JOIN') {
    RI.joinSelectionOrHit(p);
    R.draw();
    return
  }
  if (S.mode === 'EXPLODE') {
    RI.explodeSelectionOrHit(p);
    R.draw();
    return
  }
  if (S.mode === 'BLEND') {
    RI.blendAtPoint(p);
    R.draw();
    return
  }
  if (S.mode === 'DIVIDE') {
    RI.divideAtPoint(p);
    R.draw();
    return
  }
  if (S.mode === 'OFFSET') {
    R.offsetAtPoint(p);
    return
  }
  log(S.mode + ' 尚未點亮')
});
window.addEventListener('mouseup', e => {
  if (e.button === 1) {
    e.preventDefault();
    e.stopPropagation();
  }
  if (S.layoutGripDrag) {
    S.layoutGripDrag = null;
    R.draw();
    log('GRIP: Layout object grip edit done')
  }
  if (S.viewportGripDrag && !S.viewportGripHot) {
    S.viewportGripDrag = null;
    R.draw();
    log('VPGRIP: viewport frame edit done')
  }
  if (S.modelGripDrag) {
    S.modelGripDrag = null;
    R.draw();
    log('MGRIP: Model object grip edit done')
  }
  S.pan = null
});
wrap.addEventListener('auxclick', e => {
  if (e.button === 1) {
    e.preventDefault();
    e.stopPropagation();
  }
});
wrap.addEventListener('contextmenu', e => {
  if (e.button === 1 || e.buttons === 4) e.preventDefault();
});
wrap.addEventListener('dblclick', e => {
  R.cursor(e);
  if (S.currentSpace === 'LAYOUT' && !S.viewportEdit) {
    const lp = layoutWrd(mouse.x, mouse.y),
      li = hitLayoutObject(lp),
      lo = currentLayoutObjects()[li];
    if (li >= 0 && lo?.type === 'mtext') {
      S.selected.clear();
      S.selected.add(li);
      R.draw();
      R.editSelectedText();
      return
    }
    const vi = viewportAtPoint(lp);
    if (vi >= 0) R.enterViewportEdit(vi);
    return
  }
  const p = mouse.w,
    i = hit(p),
    o = S.objects[i];
  if (i >= 0 && o?.type === 'mtext') {
    S.selected.clear();
    S.selected.add(i);
    R.draw();
    R.editSelectedText();
    return
  }
  if (S.currentSpace === 'LAYOUT' && S.viewportEdit) {
    const lp = layoutWrd(mouse.x, mouse.y),
      vp = currentViewport();
    if (!R.pointInViewport(lp, vp)) R.exitViewportEdit()
  }
});
wrap.addEventListener('wheel', e => {
  e.preventDefault();
  R.cursor(e);
  let k = e.deltaY < 0 ? 1.12 : .89;
  if (S.viewportEdit) {
    const vp = currentViewport();
    if (vp.locked) {
      log('VPLOCK: viewport locked; unlock to zoom');
      return
    }
    G.navPushView?.('WHEEL', true);
    const before = viewportModelWrd(mouse.x, mouse.y, vp),
      lp = layoutWrd(mouse.x, mouse.y);
    S.view.s = Math.max(.001, Math.min(200, S.view.s * k));
    S.view.x = lp.x - vp.x - before.x * S.view.s;
    S.view.y = lp.y - vp.y - before.y * S.view.s;
    R.requestCadDrawFrame('wheel');
    return
  }
  G.navPushView?.('WHEEL', true);
  let before = wrd(mouse.x, mouse.y);
  S.view.s = Math.max(.05, Math.min(60, S.view.s * k));
  S.view.x = mouse.x - before.x * S.view.s;
  S.view.y = mouse.y - before.y * S.view.s;
  R.requestCadDrawFrame('wheel')
}, {
  passive: false
});
