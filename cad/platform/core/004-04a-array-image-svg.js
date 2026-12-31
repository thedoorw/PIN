// Split part of 004-04-array-image-svg.js (health close-out, statement order preserved).
import {
  bitmapFile,
  ctx,
  geometryTolerance,
  historyPrepare,
  icadStorage,
  svgFile
} from './004-01-state-history-grammar-data.js';
import {
  activeEditObjects,
  applyLineType,
  bitmapCache,
  dist,
  drawCenterMarkObject,
  isLayoutObjectEditing,
  log,
  objectColor,
  resolveColor,
  scr
} from './004-02-grammar-shell-mode.js';
import {
  arcData
} from './004-03-dxf-command-kernel.js';
import {
  C,
  G,
  R,
  S
} from './state.js';

R.drawObj = drawObj;
R.drawImageOrWipeout = drawImageOrWipeout;
R.startBitmapAttach = startBitmapAttach;
R.placeBitmapAtPoint = placeBitmapAtPoint;
C.setImageOpacity = setImageOpacity;
C.setImageFit = setImageFit;
C.toggleSelectedImageLock = toggleSelectedImageLock;
C.setImageFrame = setImageFrame;
C.listImageReferences = listImageReferences;
C.relinkSelectedImage = relinkSelectedImage;
C.startSvgImport = startSvgImport;
C.pasteSvgImport = pasteSvgImport;
R.svgParseTransform = svgParseTransform;
R.svgPathToPolylines = svgPathToPolylines;
C.handleSvgOptions = handleSvgOptions;
C.svgImportQaStatus = svgImportQaStatus;
C.svgVectorCleanup = svgVectorCleanup;
C.vectorImportPanel = vectorImportPanel;
// ===== platform/core/004-04-array-image-svg.js =====
export const ICAD_ARRAY_LIMITS = {
  MAX_ITEMS: 1000,
  PREVIEW_ITEMS: 500
};
S.icadArrayAssociativity = 1;
export function icadArraySetAssociativity(v) {
  S.icadArrayAssociativity = Number(v) ? 1 : 0;
  try {
    icadStorage.setItem('icad.arrayAssociativity', String(S.icadArrayAssociativity))
  } catch (e) {
    window.__iCAD_ERROR_CHANNEL_V1__?.report('004-04-array-image-svg:53', e)
  }
  return S.icadArrayAssociativity
}
try {
  S.icadArrayAssociativity = Number(icadStorage.getItem('icad.arrayAssociativity') ?? 1) ? 1 : 0
} catch (e) {
  S.icadArrayAssociativity = 1
}
export function icadArraySourceRecord(o, i) {
  const q = C.cloneObj(o),
    sourceEntityId = String(q.entityId || '');
  delete q.entityId;
  delete q.arrayParentId;
  delete q.arrayMemberKey;
  return {
    sourceKey: `S${i}`,
    sourceEntityId,
    object: q
  }
}
export function icadArrayCount(o) {
  if (!o || o.type !== 'array') return 0;
  const p = o.params || {},
    srcN = o.sources?.length || 0;
  if (o.arrayType === 'RECT') return Math.max(1, p.rows | 0) * Math.max(1, p.columns | 0) * srcN;
  if (o.arrayType === 'POLAR') return Math.max(1, p.itemCount | 0) * Math.max(1, p.rows | 0) * srcN;
  if (o.arrayType === 'PATH') {
    const requested = Math.max(1, p.itemCount | 0),
      rows = Math.max(1, p.rows | 0);
    if (String(p.method || 'DIVIDE').toUpperCase() === 'MEASURE') {
      const G = window.__iCAD_CURVE_GEOMETRY_V05__,
        path = icadArrayPathObject(o),
        L = Number(G?.length?.(path)),
        spacing = Math.abs(Number(p.spacing) || 0);
      if (L > 0 && spacing > 0) {
        const closed = icadArrayPathClosed(path),
          available = closed ? Math.max(1, Math.ceil((L - 1e-9) / spacing)) : Math.max(1, Math.floor((L + 1e-9) / spacing) + 1),
          used = p.fillEntirePath === false ? Math.min(requested, available) : available;
        return used * rows * srcN
      }
    }
    return requested * rows * srcN
  }
  return 0
}
export function icadArrayPathObject(o) {
  if (!o || o.arrayType !== 'PATH') return null;
  const id = o.params?.pathEntityId;
  if (id) {
    const live = S.objects.find(x => x?.entityId === id);
    if (live && live !== o) return live
  }
  return o.params?.pathSnapshot || null
}
export function icadArrayPathSupported(path) {
  if (!path) return false;
  const t = String(path.type || '').toLowerCase();
  if (t === 'spline') return false;
  if (t === 'pline' && path.closed && Array.isArray(path.plineSegments) && path.plineSegments.some(x => x.kind === 'ARC')) return false;
  return ['line', 'pline', 'arc', 'circle', 'ellipse', 'ellipsearc'].includes(t)
}
export function icadArrayPathClosed(path) {
  const t = String(path?.type || '').toLowerCase();
  return t === 'circle' || t === 'ellipse' || !!path?.closed
}
export function icadArrayMemberKey(o, pos, sourceKey) {
  return `${String(o.entityId||'ARRAY')}:${pos}:${sourceKey}`
}
export function icadArrayMembers(o, opt = {}) {
  if (!o || o.type !== 'array' || !Array.isArray(o.sources)) return [];
  const max = Math.max(1, Math.min(ICAD_ARRAY_LIMITS.MAX_ITEMS, Number(opt.limit) || ICAD_ARRAY_LIMITS.MAX_ITEMS)),
    out = [],
    p = o.params || {},
    base = o.basePoint || {
      x: 0,
      y: 0
    };
  let pos = 0;
  const emit = (src, q, key) => {
    if (out.length >= max) return false;
    q.arrayParentId = o.entityId || '';
    q.arrayMemberKey = icadArrayMemberKey(o, key, src.sourceKey);
    delete q.entityId;
    out.push(q);
    return true
  };
  if (o.arrayType === 'RECT') {
    const rows = Math.max(1, p.rows | 0),
      cols = Math.max(1, p.columns | 0),
      rs = Number(p.rowSpacing) || 0,
      cs = Number(p.columnSpacing) || 0;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++)
        for (const src of o.sources) {
          const q = C.cloneObj(src.object);
          R.moveObj(q, cs * c, rs * r);
          if (!emit(src, q, `R${r}C${c}`)) return out
        }
  } else if (o.arrayType === 'POLAR') {
    const n = Math.max(1, p.itemCount | 0),
      center = p.center || base,
      fill = Number.isFinite(Number(p.fillAngle)) ? Number(p.fillAngle) : 360,
      rows = Math.max(1, p.rows | 0),
      rs = Number(p.rowSpacing) || 0;
    let step;
    if (String(p.angleMode || 'FILL').toUpperCase() === 'BETWEEN') step = Number(p.angleBetween) || 0;
    else step = n <= 1 ? 0 : (Math.abs(Math.abs(fill) - 360) < 1e-9 ? fill / n : fill / (n - 1));
    for (let k = 0; k < n; k++) {
      const a = step * k * Math.PI / 180,
        rb = C.rotatePoint(base, center, a),
        rv = {
          x: rb.x - center.x,
          y: rb.y - center.y
        },
        rm = Math.hypot(rv.x, rv.y),
        radial = rm > 1e-12 ? {
          x: rv.x / rm,
          y: rv.y / rm
        } : {
          x: Math.cos(a),
          y: Math.sin(a)
        };
      for (let r = 0; r < rows; r++)
        for (const src of o.sources) {
          let q = C.cloneObj(src.object);
          if (p.rotateItems !== false) q = R.rotateObj(q, center, a);
          else R.moveObj(q, rb.x - base.x, rb.y - base.y);
          if (r && Math.abs(rs) > 1e-12) R.moveObj(q, radial.x * rs * r, radial.y * rs * r);
          if (!emit(src, q, `I${k}R${r}`)) return out
        }
    }
  } else if (o.arrayType === 'PATH') {
    const G = window.__iCAD_CURVE_GEOMETRY_V05__,
      path = icadArrayPathObject(o);
    if (!G || !icadArrayPathSupported(path)) return out;
    const L = Number(G.length(path));
    if (!(L > 0)) return out;
    const method = String(p.method || 'DIVIDE').toUpperCase(),
      n = Math.max(1, p.itemCount | 0),
      spacing = Math.abs(Number(p.spacing) || 0),
      rows = Math.max(1, p.rows | 0),
      rs = Number(p.rowSpacing) || 0,
      distances = [],
      closedPath = icadArrayPathClosed(path);
    if (method === 'MEASURE') {
      const d = spacing > 0 ? spacing : L;
      for (let d0 = 0;
        (closedPath ? d0 < L - 1e-8 : d0 <= L + 1e-8) && distances.length < ICAD_ARRAY_LIMITS.MAX_ITEMS; d0 += d) distances.push(Math.min(d0, L));
      if (!distances.length) distances.push(0);
      if (p.fillEntirePath === false && Number.isFinite(Number(p.itemCount)) && p.itemCount > 0) distances.splice(Math.min(distances.length, p.itemCount))
    } else {
      for (let k = 0; k < n; k++) distances.push(n <= 1 ? 0 : (closedPath ? L * k / n : L * k / (n - 1)))
    }
    const pathTan = d => {
        const h = Math.max(1e-6, L * 1e-5),
          a = G.pointAtLength(path, Math.max(0, d - h)),
          b = G.pointAtLength(path, Math.min(L, d + h)),
          v = {
            x: b.x - a.x,
            y: b.y - a.y
          },
          m = Math.hypot(v.x, v.y);
        return m > 1e-12 ? {
          x: v.x / m,
          y: v.y / m
        } : {
          x: 1,
          y: 0
        }
      },
      t0 = pathTan(0),
      a0 = Math.atan2(t0.y, t0.x),
      ref = Number(p.tangentDirectionAngle),
      firstRot = Number.isFinite(ref) ? a0 - ref : 0;
    for (let k = 0; k < distances.length; k++) {
      const pt = G.pointAtLength(path, distances[k]),
        tan = pathTan(distances[k]),
        tanAngle = Math.atan2(tan.y, tan.x),
        alignRot = p.alignItems !== false ? tanAngle - a0 : 0,
        rot = firstRot + alignRot,
        normal = {
          x: -tan.y,
          y: tan.x
        };
      for (let r = 0; r < rows; r++) {
        const rowPt = {
          x: pt.x + normal.x * rs * r,
          y: pt.y + normal.y * rs * r
        };
        for (const src of o.sources) {
          let q = C.cloneObj(src.object);
          R.moveObj(q, rowPt.x - base.x, rowPt.y - base.y);
          if (Math.abs(rot) > 1e-12) q = R.rotateObj(q, rowPt, rot);
          if (!emit(src, q, `P${k}R${r}`)) return out
        }
      }
    }
  }
  return out
}
export function icadArrayBBox(o) {
  const ms = icadArrayMembers(o);
  if (!ms.length) {
    const p = o.basePoint || {
      x: 0,
      y: 0
    };
    return {
      minx: p.x,
      miny: p.y,
      maxx: p.x,
      maxy: p.y
    }
  }
  let b = null;
  for (const m of ms) {
    const q = R.bbox(m);
    if (!q) continue;
    b = b ? {
      minx: Math.min(b.minx, q.minx),
      miny: Math.min(b.miny, q.miny),
      maxx: Math.max(b.maxx, q.maxx),
      maxy: Math.max(b.maxy, q.maxy)
    } : q
  }
  return b
}
export function icadArrayHit(o, p, tol) {
  for (const m of icadArrayMembers(o, {
      limit: ICAD_ARRAY_LIMITS.MAX_ITEMS
    })) {
    const save = S.objects;
    S.objects = [m];
    let h = -1;
    try {
      h = C.hit(p, tol)
    } finally {
      S.objects = save
    }
    if (h === 0) return true
  }
  return false
}
export function icadArrayTransform(o, kind, a, b) {
  if (!o || o.type !== 'array') return o;
  const applyPoint = (pt) => kind === 'MOVE' ? {
    x: pt.x + a,
    y: pt.y + b
  } : kind === 'ROTATE' ? C.rotatePoint(pt, a, b) : C.scalePoint(pt, a, b);
  for (const src of o.sources || []) {
    let q = src.object;
    if (kind === 'MOVE') R.moveObj(q, a, b);
    else if (kind === 'ROTATE') src.object = R.rotateObj(q, a, b);
    else if (kind === 'SCALE') src.object = R.scaleObj(q, a, b)
  }
  if (o.basePoint) o.basePoint = applyPoint(o.basePoint);
  if (o.params?.center) o.params.center = applyPoint(o.params.center);
  if (o.params?.pathSnapshot) {
    let q = o.params.pathSnapshot;
    if (kind === 'MOVE') R.moveObj(q, a, b);
    else if (kind === 'ROTATE') o.params.pathSnapshot = R.rotateObj(q, a, b);
    else if (kind === 'SCALE') o.params.pathSnapshot = R.scaleObj(q, a, b)
  }
  if (kind === 'SCALE' && o.arrayType === 'RECT') {
    o.params.rowSpacing *= Math.abs(b);
    o.params.columnSpacing *= Math.abs(b)
  }
  if (kind === 'SCALE' && (o.arrayType === 'POLAR' || o.arrayType === 'PATH')) o.params.rowSpacing = (Number(o.params.rowSpacing) || 0) * Math.abs(b);
  if (kind === 'SCALE' && o.arrayType === 'PATH') o.params.spacing *= Math.abs(b);
  if (kind === 'ROTATE' && o.arrayType === 'PATH' && Number.isFinite(Number(o.params.tangentDirectionAngle))) o.params.tangentDirectionAngle = Number(o.params.tangentDirectionAngle) + b;
  return o
}
/** @param {any} type @param {any} sourceObjects @param {any} basePoint @param {any} params @param {any} associative */
export function icadArrayCreate(type, sourceObjects, basePoint, params = {}, associative = S.icadArrayAssociativity) {
  const sources = sourceObjects.map(icadArraySourceRecord);
  const o = R.applyDefaults({
    type: 'array',
    arrayVersion: 1,
    arrayType: String(type).toUpperCase(),
    associative: !!associative,
    basePoint: C.cloneObj(basePoint),
    params: C.cloneObj(params),
    sources,
    memberIdentityStrategy: 'ARRAY_STABLE_ID/POSITION/SOURCE_KEY',
    dxfPolicy: 'EXPLODE_ON_EXPORT'
  });
  return o
}
export function icadArrayMaterialize(o) {
  return icadArrayMembers(o).map(q => {
    delete q.arrayParentId;
    delete q.arrayMemberKey;
    return R.applyDefaults(q)
  })
}
export function icadArrayCommit(sourceIndices, type, basePoint, params, associative) {
  const ids = [...new Set(sourceIndices)].filter(i => S.objects[i] && !R.isObjectLocked(S.objects[i])).sort((a, b) => a - b);
  if (!ids.length) return {
    ok: false,
    error: 'No editable source objects.'
  };
  const sources = ids.map(i => S.objects[i]);
  const probe = icadArrayCreate(type, sources, basePoint, params, associative),
    count = icadArrayCount(probe);
  if (count < 1 || count > ICAD_ARRAY_LIMITS.MAX_ITEMS) return {
    ok: false,
    error: `Array item geometry count ${count} exceeds safety limit ${ICAD_ARRAY_LIMITS.MAX_ITEMS}.`
  };
  historyPrepare('ARRAY');
  S.selected.clear();
  if (associative) {
    for (let k = ids.length - 1; k >= 0; k--) S.objects.splice(ids[k], 1);
    S.objects.push(probe);
    G.v300EnsureStableIds(S.objects);
    S.selected.add(S.objects.length - 1);
    S.lastCreatedIndex = S.objects.length - 1
  } else {
    const members = icadArrayMaterialize(probe),
      sourceCount = sources.length,
      first = members.slice(0, sourceCount),
      copies = members.slice(sourceCount);
    for (let j = 0; j < ids.length; j++) {
      const id = ids[j],
        stableId = S.objects[id].entityId,
        q = first[j];
      if (q) {
        q.entityId = stableId;
        S.objects[id] = q
      }
      S.selected.add(id)
    }
    for (const m of copies) S.objects.push(m);
    G.v300EnsureStableIds(S.objects);
    for (let i = S.objects.length - copies.length; i < S.objects.length; i++)
      if (i >= 0) S.selected.add(i);
    S.lastCreatedIndex = copies.length ? S.objects.length - 1 : Math.max(...ids)
  }
  R.historyCommit();
  R.draw();
  return {
    ok: true,
    count,
    associative: !!associative
  }
}
export function icadArrayEditCandidate(o, patch) {
  if (!o || o.type !== 'array' || !o.associative) return {
    ok: false,
    error: 'Select an associative array.'
  };
  const next = C.cloneObj(o);
  next.params = {
    ...(next.params || {}),
    ...(patch.params || {})
  };
  if (patch.basePoint) {
    const dx = patch.basePoint.x - next.basePoint.x,
      dy = patch.basePoint.y - next.basePoint.y;
    for (const src of next.sources || []) R.moveObj(src.object, dx, dy);
    next.basePoint = C.cloneObj(patch.basePoint)
  }
  const count = icadArrayCount(next);
  if (count < 1 || count > ICAD_ARRAY_LIMITS.MAX_ITEMS) return {
    ok: false,
    error: `Array item geometry count ${count} exceeds safety limit ${ICAD_ARRAY_LIMITS.MAX_ITEMS}.`
  };
  return {
    ok: true,
    count,
    object: next
  }
}
export function icadArrayEdit(index, patch) {
  const c = icadArrayEditCandidate(S.objects[index], patch);
  if (!c.ok) return c;
  historyPrepare('ARRAYEDIT');
  S.objects[index] = c.object;
  R.historyCommit();
  S.selected = new Set([index]);
  R.draw();
  return {
    ok: true,
    count: c.count
  }
}
export function icadArrayExplodeAt(index) {
  const o = S.objects[index];
  if (!o || o.type !== 'array') return false;
  const parts = icadArrayMaterialize(o);
  historyPrepare('EXPLODE ARRAY');
  S.objects.splice(index, 1, ...parts);
  G.v300EnsureStableIds(S.objects);
  S.selected.clear();
  for (let i = index; i < index + parts.length; i++) S.selected.add(i);
  S.lastCreatedIndex = index + parts.length - 1;
  R.historyCommit();
  R.draw();
  return true
}
window.__iCAD_ARRAY_V01__ = {
  version: 'iCAD ARRAY Canonical Engine v0.1',
  limits: ICAD_ARRAY_LIMITS,
  get associativity() {
    return S.icadArrayAssociativity
  },
  setAssociativity: icadArraySetAssociativity,
  members: icadArrayMembers,
  count: icadArrayCount,
  bbox: icadArrayBBox,
  hit: icadArrayHit,
  create: icadArrayCreate,
  commit: icadArrayCommit,
  edit: icadArrayEdit,
  editCandidate: icadArrayEditCandidate,
  explodeAt: icadArrayExplodeAt,
  pathSupported: icadArrayPathSupported,
  materialize: icadArrayMaterialize
};

/* Viewport culling: skip objects whose screen bbox (plus a generous
   margin for lineweight/text/arrow overflow) lies entirely outside the
   canvas. Drawing them would be clipped by the canvas anyway, so the
   rendered result is unchanged. xline is infinite and never culled;
   unknown/non-finite bounds fall through to the normal draw path. */
function viewportCulled(o) {
  if (!o || o.type === 'xline' || !(S.W > 0) || !(S.H > 0)) return false;
  let b = null;
  try {
    if (o.type === 'line' || o.type === 'rect' || o.type === 'table' || o.type === 'image' || o.type === 'wipeout') {
      b = {
        minx: Math.min(o.a.x, o.b.x),
        miny: Math.min(o.a.y, o.b.y),
        maxx: Math.max(o.a.x, o.b.x),
        maxy: Math.max(o.a.y, o.b.y)
      }
    } else if (o.type === 'circle') {
      b = {
        minx: o.c.x - o.r,
        miny: o.c.y - o.r,
        maxx: o.c.x + o.r,
        maxy: o.c.y + o.r
      }
    } else if (o.type === 'donut') {
      b = {
        minx: o.c.x - o.r2,
        miny: o.c.y - o.r2,
        maxx: o.c.x + o.r2,
        maxy: o.c.y + o.r2
      }
    } else if (o.type === 'point') {
      b = {
        minx: o.p.x - 3,
        miny: o.p.y - 3,
        maxx: o.p.x + 3,
        maxy: o.p.y + 3
      }
    } else if (o.type === 'ellipse' || o.type === 'ellipsearc') {
      const r = Math.max(Math.abs(o.rx) || 0, Math.abs(o.ry) || 0);
      b = {
        minx: o.c.x - r,
        miny: o.c.y - r,
        maxx: o.c.x + r,
        maxy: o.c.y + r
      }
    } else if ((o.type === 'pline' || o.type === 'polygon' || o.type === 'revision' || o.type === 'sketch' || o.type === 'boundary' || o.type === 'region') && Array.isArray(o.pts) && o.pts.length) {
      let minx = Infinity,
        miny = Infinity,
        maxx = -Infinity,
        maxy = -Infinity;
      for (const q of o.pts) {
        if (q.x < minx) minx = q.x;
        if (q.y < miny) miny = q.y;
        if (q.x > maxx) maxx = q.x;
        if (q.y > maxy) maxy = q.y
      }
      b = {
        minx,
        miny,
        maxx,
        maxy
      }
    } else {
      b = R.bbox(o)
    }
  } catch (e) {
    return false
  }
  if (!b || ![b.minx, b.miny, b.maxx, b.maxy].every(Number.isFinite)) return false;
  const a = scr({
      x: b.minx,
      y: b.miny
    }),
    c = scr({
      x: b.maxx,
      y: b.maxy
    }),
    margin = 128;
  return Math.max(a.x, c.x) < -margin || Math.min(a.x, c.x) > S.W + margin || Math.max(a.y, c.y) < -margin || Math.min(a.y, c.y) > S.H + margin
}
G.viewportCulled = viewportCulled;

function drawObj(o, hi = false) {
  if (!R.isObjectVisible(o)) return;
  R.applyDefaults(o);
  if (viewportCulled(o)) return;
  if (window.__iCAD_BLOCK_ATTRIBUTE_V01__?.isStandalone?.(o)) {
    window.__iCAD_BLOCK_ATTRIBUTE_V01__.drawStandalone(o, hi);
    return;
  }
  if (window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)) {
    window.__iCAD_ANNOTATION_V01__.draw(o, hi);
    return;
  }
  if (o.type === 'array' && window.__iCAD_ARRAY_V01__) {
    for (const m of icadArrayMembers(o, {
        limit: ICAD_ARRAY_LIMITS.MAX_ITEMS
      })) R.drawObj(m, hi);
    return;
  }
  const objCol = objectColor(o);
  ctx.save();
  if (R.isObjectLocked(o)) {
    ctx.globalAlpha = .55;
    ctx.setLineDash([3, 3])
  }
  ctx.lineWidth = Math.max(.5, R.resolveLineweight(o) * S.view.s);
  ctx.strokeStyle = hi ? '#66aeea' : objCol;
  ctx.fillStyle = objCol;
  applyLineType(ctx, o, S.view.s);
  ctx.beginPath();
  if (o.type === 'hatch' && window.__iCAD_HATCH_REVCLOUD_V04__) {
    window.__iCAD_HATCH_REVCLOUD_V04__.drawHatch(o, hi);
    ctx.restore();
    return
  }
  if (o.type === 'revcloud' && window.__iCAD_HATCH_REVCLOUD_V04__) {
    window.__iCAD_HATCH_REVCLOUD_V04__.drawRevcloud(o, hi);
    ctx.restore();
    return
  }
  if (o.type === 'line') {
    let a = scr(o.a),
      b = scr(o.b);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke()
  }
  if (o.type === 'xline') {
    let a = scr(o.a),
      b = scr(o.b),
      dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    ctx.moveTo(a.x - dx * 3000, a.y - dy * 3000);
    ctx.lineTo(a.x + dx * 3000, a.y + dy * 3000);
    ctx.stroke()
  }
  if (o.type === 'pline' || o.type === 'polygon') {
    if (o.type === 'pline' && Array.isArray(o.plineSegments) && o.plineSegments.length) {
      const first = o.plineSegments[0]?.a || o.pts?.[0];
      if (first) {
        let p0 = scr(first);
        ctx.moveTo(p0.x, p0.y);
        for (const seg of o.plineSegments) {
          if (seg.kind === 'ARC' && seg.a && seg.m && seg.b) {
            const ad = arcData(seg);
            if (ad) {
              const c = scr(ad.c);
              ctx.arc(c.x, c.y, ad.r * S.view.s, ad.aa, ad.ba, !ad.ccw)
            } else {
              const p = scr(seg.b);
              ctx.lineTo(p.x, p.y)
            }
          } else if (seg.b) {
            const p = scr(seg.b);
            ctx.lineTo(p.x, p.y)
          }
        }
        if (o.closed) ctx.closePath();
        ctx.stroke()
      }
    } else if (o.pts && o.pts.length) {
      let p0 = scr(o.pts[0]);
      ctx.moveTo(p0.x, p0.y);
      for (let j = 1; j < o.pts.length; j++) {
        let p = scr(o.pts[j]);
        ctx.lineTo(p.x, p.y)
      }
      if (o.closed || o.type === 'polygon') ctx.closePath();
      ctx.stroke()
    }
  }
  if (o.type === 'spline') {
    const q = window.__iCAD_CURVE_GEOMETRY_V05__?.sample?.(o, 192) || o.pts || [];
    if (q.length) {
      let p0 = scr(q[0]);
      ctx.moveTo(p0.x, p0.y);
      for (let j = 1; j < q.length; j++) {
        let p = scr(q[j]);
        ctx.lineTo(p.x, p.y)
      }
      if (o.closed) ctx.closePath();
      ctx.stroke()
    }
  }
  if (o.type === 'revision' || o.type === 'sketch' || o.type === 'boundary' || o.type === 'region') {
    if (o.pts && o.pts.length) {
      let p0 = scr(o.pts[0]);
      ctx.moveTo(p0.x, p0.y);
      for (let j = 1; j < o.pts.length; j++) {
        let p = scr(o.pts[j]);
        ctx.lineTo(p.x, p.y)
      }
      if (o.type === 'revision') {
        ctx.setLineDash([4, 4])
      }
      if (o.type === 'region') {
        ctx.globalAlpha = .18;
        ctx.fill();
        ctx.globalAlpha = 1
      }
      ctx.stroke();
      ctx.setLineDash([])
    }
  }
  if (o.type === 'arc') {
    let ad = arcData(o);
    if (ad) {
      let c = scr(ad.c);
      ctx.arc(c.x, c.y, ad.r * S.view.s, ad.aa, ad.ba, !ad.ccw);
      ctx.stroke()
    } else {
      let a = scr(o.a),
        m = scr(o.m),
        b = scr(o.b);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(m.x, m.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke()
    }
  }
  if (o.type === 'rect') {
    let a = scr(o.a),
      b = scr(o.b);
    ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.stroke()
  }
  if (o.type === 'circle') {
    let c = scr(o.c);
    ctx.arc(c.x, c.y, o.r * S.view.s, 0, Math.PI * 2);
    ctx.stroke()
  }
  if (o.type === 'donut') {
    let c = scr(o.c);
    ctx.arc(c.x, c.y, o.r2 * S.view.s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c.x, c.y, o.r1 * S.view.s, 0, Math.PI * 2);
    ctx.stroke()
  }
  if (o.type === 'ellipse') {
    let c = scr(o.c);
    ctx.ellipse(c.x, c.y, Math.abs(o.rx) * S.view.s, Math.abs(o.ry) * S.view.s, Number(o.rotation) || 0, 0, Math.PI * 2);
    ctx.stroke()
  }
  if (o.type === 'ellipsearc') {
    let c = scr(o.c),
      iv = window.__iCAD_CURVE_GEOMETRY_V05__?.ellipseInterval?.(o) || {
        start: 0,
        end: Math.PI * 2,
        ccw: true
      };
    ctx.ellipse(c.x, c.y, Math.abs(o.rx) * S.view.s, Math.abs(o.ry) * S.view.s, Number(o.rotation) || 0, iv.start, iv.end, !iv.ccw);
    ctx.stroke()
  }
  if (o.type === 'point') {
    let p = scr(o.p),
      r = 5;
    ctx.moveTo(p.x - r, p.y);
    ctx.lineTo(p.x + r, p.y);
    ctx.moveTo(p.x, p.y - r);
    ctx.lineTo(p.x, p.y + r);
    ctx.stroke()
  }
  if (o.type === 'text' || o.type === 'mtext') {
    let p = scr(o.p),
      size = (o.size || S.state.textSize || 22) * S.view.s;
    ctx.font = `${size}px ${o.font||S.state.textFont||'Arial'}`;
    ctx.textAlign = o.align || S.state.textAlign || 'left';
    ctx.textBaseline = 'alphabetic';
    const lines = String(o.text || '').split('\n');
    for (let li = 0; li < lines.length; li++) ctx.fillText(lines[li], p.x, p.y + li * size * 1.25);
    ctx.textAlign = 'left'
  }
  if (o.type === 'table') {
    let a = scr(o.a),
      b = scr(o.b),
      cols = o.cols || 3,
      rows = o.rows || 3;
    let w = (b.x - a.x) / cols,
      h = (b.y - a.y) / rows;
    for (let ii = 0; ii <= cols; ii++) {
      ctx.moveTo(a.x + w * ii, a.y);
      ctx.lineTo(a.x + w * ii, b.y)
    }
    for (let jj = 0; jj <= rows; jj++) {
      ctx.moveTo(a.x, a.y + h * jj);
      ctx.lineTo(b.x, a.y + h * jj)
    }
    ctx.stroke()
  }
  if (o.type === 'image' || o.type === 'wipeout') {
    R.drawImageOrWipeout(o, hi)
  }
  if (o.type === 'block') {
    if (!R.drawBlockReference(o, hi)) {
      let p = scr(o.p),
        w = (o.w || 50) * S.view.s,
        h = (o.h || 35) * S.view.s;
      ctx.strokeRect(p.x - w / 2, p.y - h / 2, w, h);
      ctx.moveTo(p.x - w / 2, p.y - h / 2);
      ctx.lineTo(p.x + w / 2, p.y + h / 2);
      ctx.moveTo(p.x + w / 2, p.y - h / 2);
      ctx.lineTo(p.x - w / 2, p.y + h / 2);
      ctx.stroke();
      ctx.font = `${12*S.view.s}px Arial`;
      ctx.fillText(o.name || 'BLOCK', p.x - w / 2 + 4, p.y + h / 2 + 14)
    }
  }
  if (o.type === 'dimension') R.drawDimensionObject(o, hi);
  if (o.type === 'leader') R.drawLeaderObject(o, hi);
  if (o.type === 'centermark') drawCenterMarkObject(o, hi);
  if (o.hatch || o.gradient || o.fill || o.fillColor) R.drawPattern(o);
  ctx.restore()
}
export function bitmapImage(src) {
  if (!src) return null;
  let img = bitmapCache.get(src);
  if (!img) {
    img = new Image();
    img.onload = () => R.draw();
    img.src = src;
    bitmapCache.set(src, img)
  }
  return img;
}
export function imageDisplayRect(o, x, y, w, h, img) {
  const fit = (o.fit || S.bitmapFitMode || 'STRETCH').toUpperCase();
  const iw = (o.naturalW || img?.naturalWidth || 0),
    ih = (o.naturalH || img?.naturalHeight || 0);
  if (!iw || !ih || fit === 'STRETCH') return {
    x,
    y,
    w,
    h
  };
  const boxRatio = w / (h || 1),
    imgRatio = iw / ih;
  let dw = w,
    dh = h,
    dx = x,
    dy = y;
  if (fit === 'FIT') {
    if (imgRatio > boxRatio) {
      dw = w;
      dh = w / imgRatio;
      dy = y + (h - dh) / 2
    } else {
      dh = h;
      dw = h * imgRatio;
      dx = x + (w - dw) / 2
    }
  } else if (fit === 'FILL') {
    if (imgRatio > boxRatio) {
      dh = h;
      dw = h * imgRatio;
      dx = x + (w - dw) / 2
    } else {
      dw = w;
      dh = w / imgRatio;
      dy = y + (h - dh) / 2
    }
  }
  return {
    x: dx,
    y: dy,
    w: dw,
    h: dh
  };
}

function drawImageOrWipeout(o, hi = false) {
  let a = scr(o.a),
    b = scr(o.b),
    x = Math.min(a.x, b.x),
    y = Math.min(a.y, b.y),
    w = Math.abs(b.x - a.x),
    h = Math.abs(b.y - a.y);
  if (o.type === 'wipeout') {
    ctx.fillStyle = '#000';
    ctx.fillRect(x, y, w, h);
    ctx.setLineDash([2, 3]);
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);
    ctx.fillStyle = '#ddd';
    ctx.font = `${12*S.view.s}px Arial`;
    ctx.fillText('WIPEOUT', x + 5, y + 16);
    return;
  }
  const img = bitmapImage(o.src),
    alpha = Number.isFinite(o.opacity) ? o.opacity : S.bitmapDefaultOpacity;
  let r = {
    x,
    y,
    w,
    h
  };
  if (img && img.complete && img.naturalWidth) {
    if (!o.naturalW) {
      o.naturalW = img.naturalWidth;
      o.naturalH = img.naturalHeight
    }
    r = imageDisplayRect(o, x, y, w, h, img);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, r.x, r.y, r.w, r.h);
    ctx.restore();
  } else {
    ctx.fillStyle = 'rgba(80,150,210,.12)';
    ctx.fillRect(x, y, w, h);
  }
  const showFrame = S.imageFrameVisible || hi;
  if (showFrame) {
    ctx.save();
    ctx.setLineDash(o.locked ? [6, 3] : []);
    ctx.lineWidth = o.locked ? Math.max(1, 1.5 * S.view.s) : Math.max(1, S.view.s);
    ctx.strokeStyle = o.locked ? '#8fd0ff' : '#d6f1ff';
    ctx.strokeRect(x, y, w, h);
    if ((o.fit || S.bitmapFitMode || 'STRETCH').toUpperCase() !== 'STRETCH' && r) {
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = 'rgba(210,241,255,.55)';
      ctx.strokeRect(r.x, r.y, r.w, r.h)
    }
    ctx.setLineDash([]);
    ctx.restore();
    ctx.font = `${12*S.view.s}px Arial`;
    ctx.fillStyle = '#8fd0ff';
    const tag = o.locked ? '🔒 ' : '◇ ';
    ctx.fillText(o.name ? `${tag}XREFIMG: ${o.name}` : `${tag}IMAGE`, x + 5, y + 16);
    ctx.fillText(`${Math.round(alpha*100)}% ${(o.fit||S.bitmapFitMode||'STRETCH').toUpperCase()}`, x + 5, y + 31);
  }
}

function startBitmapAttach() {
  R.setMode('IMAGEATTACH')
}

function placeBitmapAtPoint(p) {
  if (!S.bitmapPendingData) {
    bitmapFile?.click();
    log('IMAGEATTACH: choose bitmap file');
    return
  }
  if (!S.basePoint) {
    S.basePoint = p;
    S.temp = null;
    log('IMAGEATTACH: specify opposite corner');
    return
  }
  S.objects.push({
    type: 'image',
    a: C.cloneObj(S.basePoint),
    b: C.cloneObj(p),
    src: S.bitmapPendingData,
    name: S.bitmapPendingName || 'bitmap reference',
    opacity: S.bitmapDefaultOpacity,
    locked: true,
    color: S.state.color,
    lw: 1,
    externalRef: true,
    layer: 'REF',
    fit: S.bitmapFitMode,
    naturalW: S.bitmapPendingNatural.w || 0,
    naturalH: S.bitmapPendingNatural.h || 0
  });
  S.selected.clear();
  S.selected.add(S.objects.length - 1);
  S.basePoint = null;
  S.temp = null;
  R.draw();
  log(`IMAGEATTACH placed: ${S.bitmapFitMode}, locked reference`);
}

function setImageOpacity(v) {
  if (!Number.isFinite(v)) {
    log('IMGOPACITY: enter 0-100');
    return
  }
  let op = Math.max(0, Math.min(1, v > 1 ? v / 100 : v)),
    changed = 0;
  S.selected.forEach(i => {
    if (S.objects[i] && S.objects[i].type === 'image') {
      S.objects[i].opacity = op;
      changed++
    }
  });
  if (!changed) {
    S.bitmapDefaultOpacity = op;
    log(`Default bitmap opacity ${(op*100).toFixed(0)}%`)
  } else {
    R.draw();
    log(`Image opacity ${(op*100).toFixed(0)}%`)
  }
}

function setImageFit(modeArg) {
  let m = (modeArg || '').toUpperCase();
  if (!m) {
    log(`IMGFIT: ${S.bitmapFitMode}. Use STRETCH / FIT / FILL`);
    return
  }
  if (!['STRETCH', 'FIT', 'FILL'].includes(m)) {
    log('IMGFIT: use STRETCH / FIT / FILL');
    return
  }
  let changed = 0;
  S.selected.forEach(i => {
    if (S.objects[i] && S.objects[i].type === 'image') {
      S.objects[i].fit = m;
      changed++
    }
  });
  if (!changed) {
    S.bitmapFitMode = m;
    log(`Default bitmap fit mode: ${m}`)
  } else {
    R.draw();
    log(`Image fit mode: ${m}`)
  }
}

function toggleSelectedImageLock() {
  let changed = 0;
  S.selected.forEach(i => {
    if (S.objects[i] && S.objects[i].type === 'image') {
      S.objects[i].locked = !S.objects[i].locked;
      changed++
    }
  });
  if (changed) {
    R.draw();
    log('Image reference lock toggled')
  } else log('IMGLOCK: select image reference')
}

function setImageFrame(arg) {
  let v = (arg || '').toUpperCase();
  if (!v) {
    log(`IMAGEFRAME: ${S.imageFrameVisible?'ON':'OFF'}. Use ON / OFF`);
    return
  }
  if (['ON', '1', 'TRUE'].includes(v)) S.imageFrameVisible = true;
  else if (['OFF', '0', 'FALSE'].includes(v)) S.imageFrameVisible = false;
  else {
    log('IMAGEFRAME: use ON / OFF');
    return
  }
  R.draw();
  log(`IMAGEFRAME ${S.imageFrameVisible?'ON':'OFF'}`);
}
export function imageRefIndexes() {
  return S.objects.map((o, i) => o && o.type === 'image' ? i : -1).filter(i => i > -1)
}
export function selectedImageIndexes() {
  return [...S.selected].filter(i => S.objects[i] && S.objects[i].type === 'image')
}

function listImageReferences() {
  const imgs = imageRefIndexes();
  if (!imgs.length) {
    log('IMGLIST: no image references');
    return
  }
  const locked = imgs.filter(i => S.objects[i].locked).length;
  const names = imgs.slice(0, 3).map(i => S.objects[i].name || 'bitmap').join(', ');
  log(`IMGLIST: ${imgs.length} image reference(s), ${locked} locked. ${names}${imgs.length>3?'...':''}`);
}

function relinkSelectedImage() {
  const imgs = selectedImageIndexes();
  if (!imgs.length) {
    log('IMGRELINK: select one image reference');
    return
  }
  S.bitmapReloadTarget = imgs[0];
  bitmapFile.value = '';
  bitmapFile?.click();
  log('IMGRELINK: choose replacement bitmap');
}
bitmapFile?.addEventListener('change', e => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = ev => {
    const data = ev.target.result;
    const img = new Image();
    img.onload = () => {
      bitmapCache.set(data, img);
      if (S.bitmapReloadTarget !== null && S.objects[S.bitmapReloadTarget] && S.objects[S.bitmapReloadTarget].type === 'image') {
        const o = S.objects[S.bitmapReloadTarget];
        o.src = data;
        o.name = f.name;
        o.naturalW = img.naturalWidth;
        o.naturalH = img.naturalHeight;
        o.externalRef = true;
        S.selected.clear();
        S.selected.add(S.bitmapReloadTarget);
        S.bitmapReloadTarget = null;
        R.draw();
        log(`IMGRELINK: ${f.name} relinked`);
        return;
      }
      S.bitmapPendingNatural = {
        w: img.naturalWidth,
        h: img.naturalHeight
      };
      R.draw();
    };
    img.src = /** @type {string} */ (data);
    if (S.bitmapReloadTarget !== null) {
      // Relink uses the same file input but keeps the existing image frame, opacity and fit.
      return;
    }
    S.bitmapPendingData = data;
    S.bitmapPendingName = f.name;
    S.bitmapPendingNatural = {
      w: 0,
      h: 0
    };
    R.setMode('IMAGEATTACH');
    log(`IMAGEATTACH: ${f.name} loaded. Specify first corner`)
  };
  reader.readAsDataURL(f);
});
export function ensureSvgLayer() {
  const key = (S.svgImportOptions.layer || 'SVG').toUpperCase();
  if (!S.layers.items[key]) S.layers.items[key] = {
    name: key,
    color: '#cfe2f3',
    visible: true,
    locked: false
  };
  return key
}

function startSvgImport() {
  if (!svgFile) {
    log('SVGIMPORT: file input unavailable');
    return
  }
  svgFile.value = '';
  svgFile.click();
  log('SVGIMPORT: choose SVG file')
}

function pasteSvgImport() {
  if (!navigator.clipboard || !navigator.clipboard.readText) {
    log('SVGPASTE: clipboard unavailable in this browser');
    return
  }
  navigator.clipboard.readText().then(t => {
    if (!String(t || '').includes('<svg')) {
      log('SVGPASTE: clipboard does not contain SVG text');
      return
    }
    importSvgText(t, 'clipboard.svg')
  }).catch(err => log('SVGPASTE: ' + err.message))
}
export function parseSvgNum(v, def = 0) {
  const n = parseFloat(String(v || '').replace(/[a-z%]+$/ig, ''));
  return Number.isFinite(n) ? n : def
}
export function parseSvgStyle(el) {
  const st = {};
  String(el.getAttribute('style') || '').split(';').forEach(p => {
    const [k, v] = p.split(':');
    if (k && v) st[k.trim().toLowerCase()] = v.trim()
  });
  const get = (k, def = '') => el.getAttribute(k) ?? st[k] ?? def;
  return {
    stroke: get('stroke', ''),
    fill: get('fill', ''),
    lw: parseSvgNum(get('stroke-width', '1'), 1)
  }
}
export function svgColorValue(v, fallback) {
  v = String(v || '').trim();
  if (!v || v === 'none' || v === 'transparent') return fallback;
  if (v === 'currentColor') return fallback;
  if (/^#[0-9a-f]{3}$/i.test(v)) {
    return '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3]
  }
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  if (/^rgb\(/i.test(v)) return v;
  return fallback
}
export function svgMatrixMultiply(a, b) {
  return {
    a: a.a * b.a + a.c * b.b,
    b: a.b * b.a + a.d * b.b,
    c: a.a * b.c + a.c * b.d,
    d: a.b * b.c + a.d * b.d,
    e: a.a * b.e + a.c * b.f + a.e,
    f: a.b * b.e + a.d * b.f + a.f
  }
}

function svgParseTransform(t) {
  let m = {
    a: 1,
    b: 0,
    c: 0,
    d: 1,
    e: 0,
    f: 0
  };
  String(t || '').replace(/(matrix|translate|scale)\(([^)]*)\)/ig, (all, kind, body) => {
    const n = (body.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/ig) || []).map(Number);
    let x = {
      a: 1,
      b: 0,
      c: 0,
      d: 1,
      e: 0,
      f: 0
    };
    kind = kind.toLowerCase();
    if (kind === 'matrix' && n.length >= 6) x = {
      a: n[0],
      b: n[1],
      c: n[2],
      d: n[3],
      e: n[4],
      f: n[5]
    };
    if (kind === 'translate') x = {
      a: 1,
      b: 0,
      c: 0,
      d: 1,
      e: n[0] || 0,
      f: n.length > 1 ? n[1] : 0
    };
    if (kind === 'scale') x = {
      a: n[0] || 1,
      b: 0,
      c: 0,
      d: n.length > 1 ? n[1] : n[0] || 1,
      e: 0,
      f: 0
    };
    m = svgMatrixMultiply(m, x);
    return all
  });
  return m
}
export function svgApplyMatrix(p, m) {
  const s = S.svgImportOptions.scale || 1;
  return {
    x: (p.x * m.a + p.y * m.c + m.e) * s,
    y: (p.x * m.b + p.y * m.d + m.f) * s
  }
}
export function svgObjDefaults(el, mat) {
  const st = parseSvgStyle(el),
    stroke = svgColorValue(st.stroke, resolveColor(S.state.color)),
    fill = svgColorValue(st.fill, null);
  return {
    color: stroke || S.state.color,
    lw: Math.max(.1, st.lw * (S.svgImportOptions.scale || 1)),
    linetype: S.state.linetype || 'BYLAYER',
    layer: ensureSvgLayer(),
    source: 'svg',
    fillColor: fill || undefined,
    fill: !!fill
  }
}
export function svgPoints(str, mat) {
  const nums = (String(str || '').match(/-?\d*\.?\d+(?:e[-+]?\d+)?/ig) || []).map(Number),
    pts = [];
  for (let i = 0; i + 1 < nums.length; i += 2) pts.push(svgApplyMatrix({
    x: nums[i],
    y: nums[i + 1]
  }, mat));
  return pts
}

function svgPathToPolylines(d, mat) {
  const tokens = String(d || '').match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
  let i = 0,
    cmd = '',
    cur = {
      x: 0,
      y: 0
    },
    start = null,
    pts = [],
    out = [];
  const isCmd = t => /^[a-zA-Z]$/.test(t);
  const num = () => parseFloat(tokens[i++]);
  const flush = () => {
    if (pts.length > 1) out.push(pts.map(p => svgApplyMatrix(p, mat)));
    pts = []
  };
  while (i < tokens.length) {
    if (isCmd(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase(),
      C = cmd.toUpperCase();
    if (C === 'M') {
      flush();
      cur = {
        x: num(),
        y: num()
      };
      if (rel && start) {
        cur.x += start.x;
        cur.y += start.y
      }
      start = {
        ...cur
      };
      pts = [{
        ...cur
      }];
      cmd = rel ? 'l' : 'L'
    } else if (C === 'L') {
      while (i < tokens.length && !isCmd(tokens[i])) {
        let p = {
          x: num(),
          y: num()
        };
        if (rel) {
          p.x += cur.x;
          p.y += cur.y
        }
        cur = p;
        pts.push({
          ...cur
        })
      }
    } else if (C === 'H') {
      while (i < tokens.length && !isCmd(tokens[i])) {
        let x = num();
        if (rel) x += cur.x;
        cur = {
          x,
          y: cur.y
        };
        pts.push({
          ...cur
        })
      }
    } else if (C === 'V') {
      while (i < tokens.length && !isCmd(tokens[i])) {
        let y = num();
        if (rel) y += cur.y;
        cur = {
          x: cur.x,
          y
        };
        pts.push({
          ...cur
        })
      }
    } else if (C === 'C') {
      while (i + 5 < tokens.length && !isCmd(tokens[i])) {
        i += 4;
        let p = {
          x: num(),
          y: num()
        };
        if (rel) {
          p.x += cur.x;
          p.y += cur.y
        }
        cur = p;
        pts.push({
          ...cur
        })
      }
    } else if (C === 'Q') {
      while (i + 3 < tokens.length && !isCmd(tokens[i])) {
        i += 2;
        let p = {
          x: num(),
          y: num()
        };
        if (rel) {
          p.x += cur.x;
          p.y += cur.y
        }
        cur = p;
        pts.push({
          ...cur
        })
      }
    } else if (C === 'Z') {
      if (start) {
        pts.push({
          ...start
        });
        flush();
        cur = {
          ...start
        }
      }
    } else {
      while (i < tokens.length && !isCmd(tokens[i])) i++
    }
  }
  flush();
  return out
}
export function svgElementToObjects(el, mat, out) {
  if (el.nodeType !== 1) return;
  const tag = el.tagName.toLowerCase();
  const local = svgMatrixMultiply(mat, R.svgParseTransform(el.getAttribute('transform'))),
    defs = svgObjDefaults(el, local);
  const add = o => {
    out.push(R.applyDefaults({
      ...defs,
      ...o
    }))
  };
  if (tag === 'line') {
    add({
      type: 'line',
      a: svgApplyMatrix({
        x: parseSvgNum(el.getAttribute('x1')),
        y: parseSvgNum(el.getAttribute('y1'))
      }, local),
      b: svgApplyMatrix({
        x: parseSvgNum(el.getAttribute('x2')),
        y: parseSvgNum(el.getAttribute('y2'))
      }, local)
    })
  } else if (tag === 'rect') {
    const x = parseSvgNum(el.getAttribute('x')),
      y = parseSvgNum(el.getAttribute('y')),
      w = parseSvgNum(el.getAttribute('width')),
      h = parseSvgNum(el.getAttribute('height'));
    add({
      type: 'rect',
      a: svgApplyMatrix({
        x,
        y
      }, local),
      b: svgApplyMatrix({
        x: x + w,
        y: y + h
      }, local)
    })
  } else if (tag === 'circle') {
    const c = svgApplyMatrix({
        x: parseSvgNum(el.getAttribute('cx')),
        y: parseSvgNum(el.getAttribute('cy'))
      }, local),
      r = parseSvgNum(el.getAttribute('r')) * (S.svgImportOptions.scale || 1);
    add({
      type: 'circle',
      c,
      r: Math.max(.1, r)
    })
  } else if (tag === 'ellipse') {
    const c = svgApplyMatrix({
        x: parseSvgNum(el.getAttribute('cx')),
        y: parseSvgNum(el.getAttribute('cy'))
      }, local),
      rx = parseSvgNum(el.getAttribute('rx')) * (S.svgImportOptions.scale || 1),
      ry = parseSvgNum(el.getAttribute('ry')) * (S.svgImportOptions.scale || 1);
    add({
      type: 'ellipse',
      c,
      rx,
      ry
    })
  } else if (tag === 'polyline' || tag === 'polygon') {
    const pts = svgPoints(el.getAttribute('points'), local);
    if (pts.length > 1) {
      if (tag === 'polygon' && dist(pts[0], pts[pts.length - 1]) > 1e-6) pts.push(C.cloneObj(pts[0]));
      add({
        type: tag === 'polygon' ? 'polygon' : 'pline',
        pts,
        closed: tag === 'polygon'
      })
    }
  } else if (tag === 'path') {
    const arr = R.svgPathToPolylines(el.getAttribute('d'), local);
    arr.forEach(pts => {
      if (pts.length > 1) add({
        type: 'pline',
        pts,
        closed: dist(pts[0], pts[pts.length - 1]) < 1e-6
      })
    })
  } else if (tag === 'text') {
    const p = svgApplyMatrix({
      x: parseSvgNum(el.getAttribute('x')),
      y: parseSvgNum(el.getAttribute('y'))
    }, local);
    const size = parseSvgNum(el.getAttribute('font-size'), S.state.textSize || 22) * (S.svgImportOptions.scale || 1);
    add({
      type: 'text',
      p,
      text: el.textContent || 'SVG TEXT',
      size,
      font: el.getAttribute('font-family') || S.state.textFont || 'Arial',
      align: 'left'
    })
  }
  if (['svg', 'g', 'defs', 'symbol', 'a'].includes(tag) || el.children.length) {
    [...el.children].forEach(ch => {
      if (ch.tagName && ch.tagName.toLowerCase() !== 'defs') svgElementToObjects(ch, local, out)
    })
  }
}
export function importSvgText(txt, name = 'import.svg') {
  try {
    const doc = new DOMParser().parseFromString(txt, 'image/svg+xml');
    const root = doc.documentElement;
    if (!root || root.tagName.toLowerCase() === 'parsererror') {
      log('SVGIMPORT: parse error');
      return
    }
    ensureSvgLayer();
    const out = [];
    svgElementToObjects(root, {
      a: 1,
      b: 0,
      c: 0,
      d: 1,
      e: 0,
      f: 0
    }, out);
    const arr = activeEditObjects();
    const start = arr.length;
    out.forEach(o => arr.push(o));
    S.selected.clear();
    for (let i = start; i < arr.length; i++) S.selected.add(i);
    if (S.svgImportOptions.cleanup) svgVectorCleanup(false);
    S.lastSvgImportReport = {
      count: out.length,
      name,
      warnings: [],
      types: {}
    };
    out.forEach(o => S.lastSvgImportReport.types[o.type] = (S.lastSvgImportReport.types[o.type] || 0) + 1);
    R.draw();
    log(`SVGIMPORT: ${out.length} vector object(s) imported from ${name} into ${isLayoutObjectEditing()?'Layout':'Model'} Space`)
  } catch (err) {
    log('SVGIMPORT: ' + err.message)
  }
}
svgFile?.addEventListener('change', e => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = ev => importSvgText(String(ev.target.result || ''), f.name);
  r.readAsText(f)
});

function handleSvgOptions(args = [], rest = '') {
  const a = String(args[0] || 'INFO').toUpperCase(),
    b = args[1];
  if (['INFO', '?'].includes(a)) {
    vectorImportPanel();
    return
  }
  if (['SCALE'].includes(a)) {
    const n = parseFloat(b);
    if (!Number.isFinite(n) || n <= 0) {
      log(`SVGOPTIONS SCALE ${S.svgImportOptions.scale}`);
      return
    }
    S.svgImportOptions.scale = n;
    log('SVGOPTIONS SCALE ' + n);
    return
  }
  if (['LAYER'].includes(a)) {
    S.svgImportOptions.layer = String(b || 'SVG').toUpperCase();
    ensureSvgLayer();
    log('SVGOPTIONS LAYER ' + S.svgImportOptions.layer);
    return
  }
  if (['CLEANUP', 'CLEAN'].includes(a)) {
    S.svgImportOptions.cleanup = C.boolFromArg(b, !S.svgImportOptions.cleanup);
    log('SVGOPTIONS CLEANUP ' + (S.svgImportOptions.cleanup ? 'ON' : 'OFF'));
    return
  }
  if (['FIT', 'FITPAPER'].includes(a)) {
    S.svgImportOptions.fitPaper = C.boolFromArg(b, !S.svgImportOptions.fitPaper);
    log('SVGOPTIONS FITPAPER ' + (S.svgImportOptions.fitPaper ? 'ON' : 'OFF'));
    return
  }
  log('SVGOPTIONS: SCALE / LAYER / CLEANUP / FITPAPER')
}

function svgImportQaStatus() {
  const arr = activeEditObjects(),
    svg = arr.filter(o => o && o.source === 'svg'),
    types = {};
  svg.forEach(o => types[o.type] = (types[o.type] || 0) + 1);
  const detail = Object.keys(types).map(k => `${k}:${types[k]}`).join(' | ') || 'none';
  log(`VECTORQA V0.98: svg objects ${svg.length}/${arr.length}, last ${S.lastSvgImportReport.name||'none'} ${S.lastSvgImportReport.count||0}, scale ${S.svgImportOptions.scale}, layer ${S.svgImportOptions.layer}, ${detail}`)
}

function svgVectorCleanup(redraw = true) {
  const arr = activeEditObjects();
  let removed = 0,
    cleaned = 0;
  for (let i = arr.length - 1; i >= 0; i--) {
    const o = arr[i];
    if (!o) continue;
    if (o.type === 'line' && dist(o.a, o.b) <= geometryTolerance) {
      arr.splice(i, 1);
      removed++;
      continue
    }
    if ((o.type === 'pline' || o.type === 'polygon') && o.pts) {
      const before = o.pts.length;
      o.pts = C.cleanPolylinePoints(o.pts, !!o.closed || dist(o.pts[0], o.pts[o.pts.length - 1]) < geometryTolerance, geometryTolerance);
      if (o.pts.length < 2) {
        arr.splice(i, 1);
        removed++;
        continue
      }
      if (o.pts.length !== before) cleaned++
    }
  }
  if (redraw !== false) {
    R.draw();
    log(`SVGCLEAN: removed ${removed}, simplified ${cleaned} vector object(s)`)
  }
}

function vectorImportPanel() {
  C.showHelpPanel('iCAD V0.98 SVG Import / Vector Cleanup', [{
      heading: 'Boundary',
      lines: ['This is CAD vector import / cleanup, not Illustrator Pathfinder, Brush, Appearance, or Pen Tool.', 'SVG paths are converted conservatively into CAD linework / polylines for poster and layout use.']
    },
    {
      heading: 'Import',
      lines: ['`SVGIMPORT` / `SVGIN` choose an SVG file.', '`SVGPASTE` import SVG text from clipboard.', 'Import target follows current edit space: Model Space or Layout Paper Space.']
    },
    {
      heading: 'Options',
      lines: ['`SVGOPTIONS SCALE 0.5` set import scale.', '`SVGOPTIONS LAYER SVG` set import layer.', '`SVGOPTIONS CLEANUP ON / OFF` toggle auto cleanup.', '`SVGQA` / `VECTORQA` show import report.']
    },
    {
      heading: 'Cleanup / Fit',
      lines: ['`SVGCLEAN` removes zero-length linework and simplifies imported polylines.', '`SVGFIT` fits selected imported vectors to current Layout safe area.', '`GEOMQA` and `PREFLIGHT` remain the final CAD checks.']
    }
  ]);
  log('VECTORMAN: SVG Import / Vector Cleanup panel opened')
}
