// Split part of 004-02-grammar-shell-mode.js (health close-out, statement order preserved).
import {
  $,
  app,
  bitmapFile,
  ctx,
  historyRollback,
  icadStorage,
  icadStorageGet,
  menuPopup,
  selbox,
  storageKeys
} from './004-01-state-history-grammar-data.js';
import {
  GS
} from './004-02-context.js';
import {
  DIRECT_ROUTE_COMMANDS,
  dimFmt,
  dist,
  eraseActiveSelection,
  grammarSystemKeys,
  isDimensionMode,
  log,
  objectColor,
  saveCadTrackingSettings,
  scr,
  showTrackGuides
} from './004-02a-grammar-shell-properties.js';
import {
  C,
  R,
  S
} from './state.js';

R.makeDimObject = makeDimObject;
R.drawDimensionObject = drawDimensionObject;
R.drawLeaderObject = drawLeaderObject;
R.dimensionBBox = dimensionBBox;
R.dimensionAtPoint = dimensionAtPoint;
R.createBlockDefinitionFromSelection = createBlockDefinitionFromSelection;
R.insertBlockReference = insertBlockReference;
R.blockChildWorld = blockChildWorld;
R.blockWorldObjects = blockWorldObjects;
R.drawBlockReference = drawBlockReference;
R.addBlockAttribute = addBlockAttribute;
R.syncBlockAttributes = syncBlockAttributes;
R.editBlockAttribute = editBlockAttribute;
R.resetTransient = resetTransient;
C.__iCADBaseSetMode = __iCADBaseSetMode;
C.__iCADRegisterModeModule = __iCADRegisterModeModule;
C.__iCADDispatchMode = __iCADDispatchMode;
C.__iCADModeSnapshot = __iCADModeSnapshot;
R.setMode = setMode;
R.isFullscreen = isFullscreen;
C.toggle = toggle;
C.__iCADRunMenuLifecycle = __iCADRunMenuLifecycle;
R.cancelActiveCommandToSelect = cancelActiveCommandToSelect;

function makeDimObject(kind, a, b, p, extra = {}) {
  return R.applyDefaults({
    type: 'dimension',
    dim: kind,
    a: C.cloneObj(a),
    b: b ? C.cloneObj(b) : null,
    p: p ? C.cloneObj(p) : null,
    color: S.state.color,
    lw: S.state.lw,
    linetype: S.state.linetype,
    size: S.state.textSize || 22,
    precision: S.state.dimPrecision ?? 2,
    layer: S.layers.current,
    ...extra
  })
}
export function perpUnit(a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    l = Math.hypot(dx, dy) || 1;
  return {
    ux: dx / l,
    uy: dy / l,
    nx: -dy / l,
    ny: dx / l,
    l
  }
}
export function arrowHead(rc, tip, from, size = 6) {
  const ang = Math.atan2(tip.y - from.y, tip.x - from.x),
    a1 = ang + Math.PI * .82,
    a2 = ang - Math.PI * .82;
  rc.beginPath();
  rc.moveTo(tip.x, tip.y);
  rc.lineTo(tip.x + Math.cos(a1) * size, tip.y + Math.sin(a1) * size);
  rc.moveTo(tip.x, tip.y);
  rc.lineTo(tip.x + Math.cos(a2) * size, tip.y + Math.sin(a2) * size);
  rc.stroke()
}
export function drawTextAt(rc, text, p, size, color, align = 'center', font = 'Arial', angle = 0) {
  rc.save();
  rc.translate(p.x, p.y);
  rc.rotate(angle || 0);
  rc.fillStyle = color;
  rc.font = `${Math.max(1,size)}px ${font||'Arial'}`;
  rc.textAlign = align;
  rc.textBaseline = 'middle';
  rc.fillText(String(text), 0, 0);
  rc.restore()
}
export function textAnchorOffset(text, size, align = 'left') {
  const w = String(text || '').length * size * .58;
  if (align === 'center') return {
    neg: w / 2,
    w
  };
  if (align === 'right') return {
    neg: w,
    w
  };
  return {
    neg: 0,
    w
  }
}

function drawDimensionObject(o, hi = false) {
  const col = hi ? '#66aeea' : objectColor(o),
    lw = Math.max(.5, R.resolveLineweight(o) * S.view.s),
    sz = (o.size || S.state.textSize || 22) * S.view.s,
    arrow = Math.max(4, Math.min(10, sz * .45));
  ctx.save();
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = lw;
  ctx.setLineDash([]);
  if (o.dim === 'linear') {
    const a = o.a,
      b = o.b,
      p = o.p || b,
      axis = o.axis || ((Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) ? 'H' : 'V');
    let A, B, ta;
    if (axis === 'H') {
      A = scr({
        x: a.x,
        y: p.y
      });
      B = scr({
        x: b.x,
        y: p.y
      });
      let sa = scr(a),
        sb = scr(b);
      ctx.beginPath();
      ctx.moveTo(sa.x, sa.y);
      ctx.lineTo(A.x, A.y);
      ctx.moveTo(sb.x, sb.y);
      ctx.lineTo(B.x, B.y);
      ctx.moveTo(A.x, A.y);
      ctx.lineTo(B.x, B.y);
      ctx.stroke();
      ta = {
        x: (A.x + B.x) / 2,
        y: A.y - sz * .65
      };
      drawTextAt(ctx, o.text || dimFmt(Math.abs(b.x - a.x)), ta, sz, col, 'center', o.font || S.state.textFont)
    } else {
      A = scr({
        x: p.x,
        y: a.y
      });
      B = scr({
        x: p.x,
        y: b.y
      });
      let sa = scr(a),
        sb = scr(b);
      ctx.beginPath();
      ctx.moveTo(sa.x, sa.y);
      ctx.lineTo(A.x, A.y);
      ctx.moveTo(sb.x, sb.y);
      ctx.lineTo(B.x, B.y);
      ctx.moveTo(A.x, A.y);
      ctx.lineTo(B.x, B.y);
      ctx.stroke();
      ta = {
        x: A.x + sz * .65,
        y: (A.y + B.y) / 2
      };
      drawTextAt(ctx, o.text || dimFmt(Math.abs(b.y - a.y)), ta, sz, col, 'center', o.font || S.state.textFont, -Math.PI / 2)
    }
    arrowHead(ctx, A, B, arrow);
    arrowHead(ctx, B, A, arrow)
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
    let A = scr(d1),
      B = scr(d2),
      SA = scr(a),
      SB = scr(b);
    ctx.beginPath();
    ctx.moveTo(SA.x, SA.y);
    ctx.lineTo(A.x, A.y);
    ctx.moveTo(SB.x, SB.y);
    ctx.lineTo(B.x, B.y);
    ctx.moveTo(A.x, A.y);
    ctx.lineTo(B.x, B.y);
    ctx.stroke();
    arrowHead(ctx, A, B, arrow);
    arrowHead(ctx, B, A, arrow);
    drawTextAt(ctx, o.text || dimFmt(u.l), {
      x: (A.x + B.x) / 2,
      y: (A.y + B.y) / 2 - sz * .55
    }, sz, col, 'center', o.font || S.state.textFont, Math.atan2(B.y - A.y, B.x - A.x))
  } else if (o.dim === 'angle') {
    const v = o.v || o.a,
      a = o.a,
      b = o.b,
      p = o.p || a,
      r = Math.max(8, dist(v, p)),
      aa = Math.atan2(a.y - v.y, a.x - v.x),
      bb = Math.atan2(b.y - v.y, b.x - v.x);
    let end = bb,
      start = aa;
    while (end < start) end += Math.PI * 2;
    const V = scr(v),
      A = scr({
        x: v.x + Math.cos(start) * r,
        y: v.y + Math.sin(start) * r
      }),
      B = scr({
        x: v.x + Math.cos(end) * r,
        y: v.y + Math.sin(end) * r
      });
    ctx.beginPath();
    ctx.moveTo(V.x, V.y);
    ctx.lineTo(scr(a).x, scr(a).y);
    ctx.moveTo(V.x, V.y);
    ctx.lineTo(scr(b).x, scr(b).y);
    ctx.arc(V.x, V.y, r * S.view.s, start, end);
    ctx.stroke();
    const ang = (end - start) * 180 / Math.PI,
      mid = (start + end) / 2;
    drawTextAt(ctx, o.text || `${dimFmt(ang)}°`, {
      x: V.x + Math.cos(mid) * r * S.view.s * 1.15,
      y: V.y + Math.sin(mid) * r * S.view.s * 1.15
    }, sz, col, 'center', o.font || S.state.textFont)
  } else if (o.dim === 'radius' || o.dim === 'diameter') {
    const c = o.c || o.a,
      r = o.r || dist(c, o.p || o.b),
      p = o.p || {
        x: c.x + r,
        y: c.y
      },
      C = scr(c),
      P = scr(p);
    ctx.beginPath();
    ctx.moveTo(C.x, C.y);
    ctx.lineTo(P.x, P.y);
    ctx.stroke();
    arrowHead(ctx, P, C, arrow);
    const label = o.text || (o.dim === 'diameter' ? `Ø${dimFmt(r*2)}` : `R${dimFmt(r)}`);
    drawTextAt(ctx, label, {
      x: (C.x + P.x) / 2 + sz * .25,
      y: (C.y + P.y) / 2 - sz * .25
    }, sz, col, 'left', o.font || S.state.textFont)
  }
  ctx.restore()
}

function drawLeaderObject(o, hi = false) {
  const col = hi ? '#66aeea' : objectColor(o),
    sz = (o.size || S.state.textSize || 22) * S.view.s,
    a = scr(o.a),
    b = scr(o.b);
  ctx.save();
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = Math.max(.5, R.resolveLineweight(o) * S.view.s);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(b.x + sz * 2, b.y);
  ctx.stroke();
  arrowHead(ctx, a, b, Math.max(5, sz * .42));
  drawTextAt(ctx, o.text || 'NOTE', {
    x: b.x + sz * 2.2,
    y: b.y - sz * .15
  }, sz, col, 'left', o.font || S.state.textFont);
  ctx.restore()
}
export function drawCenterMarkObject(o, hi = false) {
  window.__iCAD_DIMENSION_V01__?.recomputeCenterMark?.(o, true);
  const col = hi ? '#66aeea' : objectColor(o),
    c = scr(o.c),
    r = Math.max(5, Math.min(16, (o.r || 20) * S.view.s * .25));
  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = Math.max(.5, R.resolveLineweight(o) * S.view.s);
  ctx.beginPath();
  ctx.moveTo(c.x - r, c.y);
  ctx.lineTo(c.x + r, c.y);
  ctx.moveTo(c.x, c.y - r);
  ctx.lineTo(c.x, c.y + r);
  ctx.stroke();
  ctx.restore()
}

function dimensionBBox(o) {
  let pts = [];
  ['a', 'b', 'p', 'c', 'v'].forEach(k => {
    if (o[k]) pts.push(o[k])
  });
  if (o.dim === 'radius' || o.dim === 'diameter') {
    const c = o.c || o.a,
      r = o.r || 0;
    pts.push({
      x: c.x - r,
      y: c.y - r
    }, {
      x: c.x + r,
      y: c.y + r
    })
  }
  if (!pts.length) return {
    minx: 0,
    miny: 0,
    maxx: 0,
    maxy: 0
  };
  return {
    minx: Math.min(...pts.map(p => p.x)) - 10,
    miny: Math.min(...pts.map(p => p.y)) - 10,
    maxx: Math.max(...pts.map(p => p.x)) + 10,
    maxy: Math.max(...pts.map(p => p.y)) + 10
  }
}
export function hitDimension(o, p, tol = 7 / S.view.s) {
  const b = R.dimensionBBox(o);
  return p.x >= b.minx - tol && p.x <= b.maxx + tol && p.y >= b.miny - tol && p.y <= b.maxy + tol
}
export function updateDimensionPreview(p) {
  if (!isDimensionMode(S.mode) || !S.dimPoints) return false;
  const pts = S.dimPoints;
  if ((S.mode === 'DIMLINEAR' || S.mode === 'DIMALIGNED') && pts.length === 2) {
    const axis = Math.abs(pts[1].x - pts[0].x) >= Math.abs(pts[1].y - pts[0].y) ? 'H' : 'V';
    S.temp = R.makeDimObject(S.mode === 'DIMLINEAR' ? 'linear' : 'aligned', pts[0], pts[1], p, {
      axis
    });
    R.draw();
    return true
  }
  if (S.mode === 'DIMANGULAR' && pts.length === 2) {
    S.temp = R.makeDimObject('angle', pts[1], p, p, {
      v: pts[0],
      a: pts[1],
      b: p
    });
    R.draw();
    return true
  }
  if (S.mode === 'LEADER' && pts.length === 1) {
    S.temp = {
      type: 'leader',
      a: C.cloneObj(pts[0]),
      b: C.cloneObj(p),
      text: 'NOTE',
      color: S.state.color,
      lw: S.state.lw,
      linetype: S.state.linetype,
      size: S.state.textSize || 22,
      layer: S.layers.current
    };
    R.draw();
    return true
  }
  return false
}

function dimensionAtPoint(p) {
  if (S.mode === 'CENTERMARK') {
    const i = C.hit(p),
      o = S.objects[i];
    if (i < 0 || !o || !['circle', 'arc'].includes(o.type)) {
      log('CENTERMARK: select circle / arc');
      return
    }
    const ad = o.type === 'arc' ? C.arcData(o) : null,
      c = o.type === 'circle' ? o.c : ad?.c,
      r = o.type === 'circle' ? o.r : ad?.r;
    if (!c) {
      log('CENTERMARK: invalid arc');
      return
    }
    S.objects.push(R.applyDefaults({
      type: 'centermark',
      c: C.cloneObj(c),
      r,
      color: S.state.color,
      lw: S.state.lw,
      linetype: S.state.linetype,
      layer: S.layers.current
    }));
    S.selected.clear();
    S.selected.add(S.objects.length - 1);
    R.draw();
    log('CENTERMARK placed');
    return
  }
  if (S.mode === 'DIMRADIUS' || S.mode === 'DIMDIAMETER') {
    const i = C.hit(p),
      o = S.objects[i];
    if (i < 0 || !o || !['circle', 'arc'].includes(o.type)) {
      log(`${S.mode}: select circle / arc`);
      return
    }
    const ad = o.type === 'arc' ? C.arcData(o) : null,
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
    S.objects.push(R.applyDefaults({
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
    }));
    S.selected.clear();
    S.selected.add(S.objects.length - 1);
    R.draw();
    log(`${S.mode} placed`);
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
    S.objects.push(R.makeDimObject(S.mode === 'DIMLINEAR' ? 'linear' : 'aligned', a, b, q, {
      axis
    }));
    S.selected.clear();
    S.selected.add(S.objects.length - 1);
    S.dimPoints = null;
    S.temp = null;
    R.draw();
    log(`${S.mode} placed`);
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
    S.objects.push(R.makeDimObject('angle', a, b, p3, {
      v: C.cloneObj(v),
      a: C.cloneObj(a),
      b: C.cloneObj(b)
    }));
    S.selected.clear();
    S.selected.add(S.objects.length - 1);
    S.dimPoints = null;
    S.temp = null;
    R.draw();
    log('DIMANGULAR placed');
    return
  }
  if (S.mode === 'LEADER') {
    if (S.dimPoints.length === 1) {
      log('LEADER: specify landing point');
      return
    }
    const txt = prompt('Leader text', 'NOTE') || 'NOTE';
    S.objects.push(R.applyDefaults({
      type: 'leader',
      a: C.cloneObj(S.dimPoints[0]),
      b: C.cloneObj(S.dimPoints[1]),
      text: txt,
      color: S.state.color,
      lw: S.state.lw,
      linetype: S.state.linetype,
      size: S.state.textSize || 22,
      layer: S.layers.current
    }));
    S.selected.clear();
    S.selected.add(S.objects.length - 1);
    S.dimPoints = null;
    S.temp = null;
    R.draw();
    log('LEADER placed');
    return
  }
}
export function safeBlockName(name) {
  let n = String(name || '').trim().replace(/[^\w\-一-龥]/g, '_');
  return n || ('BLOCK_' + (Object.keys(S.blockDefinitions.items || {}).length + 1))
}
export function getBlockDefinition(name) {
  const key = String(name || S.blockDefinitions.current || '').trim();
  return key && S.blockDefinitions.items ? S.blockDefinitions.items[key] : null
}
export function blockDefBBox(def) {
  if (!def || !Array.isArray(def.objects) || !def.objects.length) return {
    minx: -25,
    miny: -18,
    maxx: 25,
    maxy: 18
  };
  return def.objects.map(R.bbox).reduce((a, b) => ({
    minx: Math.min(a.minx, b.minx),
    miny: Math.min(a.miny, b.miny),
    maxx: Math.max(a.maxx, b.maxx),
    maxy: Math.max(a.maxy, b.maxy)
  }))
}
export function normalizeBlockObject(o, base) {
  const n = C.cloneObj(o);
  R.moveObj(n, -base.x, -base.y);
  delete n.group;
  delete n.locked;
  return n
}

function createBlockDefinitionFromSelection(name) {
  const idx = [...S.selected].filter(i => S.objects[i] && !R.isObjectLocked(S.objects[i]));
  if (!idx.length) {
    log('BMAKE: select model objects first, then BMAKE name');
    return null
  }
  const key = safeBlockName(name || prompt('Block name', S.blockDefinitions.current || 'BLOCK_1') || '');
  if (!key) {
    log('BMAKE: cancelled');
    return null
  }
  const boxes = idx.map(i => R.bbox(S.objects[i]));
  const b = boxes.reduce((a, b) => ({
    minx: Math.min(a.minx, b.minx),
    miny: Math.min(a.miny, b.miny),
    maxx: Math.max(a.maxx, b.maxx),
    maxy: Math.max(a.maxy, b.maxy)
  }));
  const base = {
    x: (b.minx + b.maxx) / 2,
    y: (b.miny + b.maxy) / 2
  };
  const members = idx.map(i => normalizeBlockObject(S.objects[i], base));
  const def = {
    name: key,
    base: {
      x: 0,
      y: 0
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    objects: members,
    attributes: [],
    sourceCount: members.length
  };
  S.blockDefinitions.items[key] = def;
  S.blockDefinitions.current = key;
  log(`BMAKE ${key}: ${members.length} object(s) stored as CAD block definition`);
  return def
}

function insertBlockReference(name, p, scale = 1) {
  const key = safeBlockName(name || S.pendingBlockInsertName || S.blockDefinitions.current);
  const def = getBlockDefinition(key);
  if (!def) {
    log('INSERTBLOCK: no such block. Use BMAKE name first');
    return null
  }
  const b = blockDefBBox(def),
    w = Math.max(8, b.maxx - b.minx) * Math.abs(scale || 1),
    h = Math.max(8, b.maxy - b.miny) * Math.abs(scale || 1);
  const attrs = {};
  (def.attributes || []).forEach(a => attrs[a.tag] = a.defaultValue || a.value || '');
  const o = R.applyDefaults({
    type: 'block',
    name: key,
    p: C.cloneObj(p),
    w,
    h,
    scale: scale || 1,
    rotation: 0,
    attrs,
    color: S.state.color,
    lw: S.state.lw,
    linetype: S.state.linetype,
    layer: S.layers.current
  });
  S.objects.push(o);
  S.selected.clear();
  S.selected.add(S.objects.length - 1);
  R.draw();
  log(`INSERTBLOCK ${key}: placed block reference`);
  return o
}

function blockChildWorld(block, child) {
  const sc = Number.isFinite(block.scale) ? block.scale : 1;
  const o = C.cloneObj(child);
  const xf = p => ({
    x: block.p.x + p.x * sc,
    y: block.p.y + p.y * sc
  });
  ['a', 'b', 'c', 'm', 'p', 'v'].forEach(k => {
    if (o[k]) o[k] = xf(o[k])
  });
  if (o.pts) o.pts = o.pts.map(xf);
  if (o.r) o.r *= Math.abs(sc);
  if (o.r1) o.r1 *= Math.abs(sc);
  if (o.r2) o.r2 *= Math.abs(sc);
  if (o.rx) o.rx *= sc;
  if (o.ry) o.ry *= sc;
  if (o.size) o.size *= Math.abs(sc);
  return o
}

function blockWorldObjects(block) {
  const def = getBlockDefinition(block.name);
  if (!def || !Array.isArray(def.objects)) return [];
  return def.objects.map(o => R.blockChildWorld(block, o))
}

function drawBlockReference(o, hi = false) {
  const def = getBlockDefinition(o.name);
  if (def && def.objects && def.objects.length) {
    ctx.save();
    for (const child of R.blockWorldObjects(o)) R.drawObj(child, hi);
    ctx.restore();
    const b = R.bbox(o),
      a = scr({
        x: b.minx,
        y: b.miny
      }),
      c = scr({
        x: b.maxx,
        y: b.maxy
      });
    ctx.save();
    ctx.strokeStyle = hi ? '#66aeea' : 'rgba(180,220,255,.55)';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.strokeRect(a.x, a.y, c.x - a.x, c.y - a.y);
    ctx.setLineDash([]);
    ctx.fillStyle = hi ? '#66aeea' : '#9fd0ff';
    ctx.font = `${11*Math.max(.8,S.view.s)}px Arial`;
    ctx.fillText(o.name || 'BLOCK', a.x + 4, a.y + 13);
    const attrs = o.attrs || {};
    let yy = a.y + 26;
    Object.keys(attrs).slice(0, 4).forEach(k => {
      ctx.fillText(`${k}: ${attrs[k]}`, a.x + 4, yy);
      yy += 12
    });
    ctx.restore();
    return true
  }
  return false
}
export function blockListSummary() {
  const names = Object.keys(S.blockDefinitions.items || {});
  if (!names.length) return 'No block definitions';
  return names.map(n => {
    const d = S.blockDefinitions.items[n];
    const refs = S.objects.filter(o => o && o.type === 'block' && o.name === n).length;
    return `${n}: ${d.objects?.length||0} obj / ${d.attributes?.length||0} att / ${refs} ref`
  }).join(' | ')
}
export function blockManagerPanel() {
  C.showHelpPanel('iCAD V0.98 Block Manager', [{
    heading: 'Block Definitions',
    lines: [blockListSummary()]
  }, {
    heading: 'Commands',
    lines: ['`BMAKE name` create block definition from selected model objects.', '`INSERTBLOCK name` / `BINSERT name` insert a block reference.', '`BLOCKATTR block tag default` add an attribute definition.', '`ATTEDIT tag value` edit selected block attribute.', '`ATTSYNC` sync selected/all block attributes from definitions.', '`EXPLODE` expands a block reference into regular CAD geometry.', '`BLOCKPURGE` removes unused block definitions.']
  }, {
    heading: 'Boundary',
    lines: ['This is CAD Block / Xref workflow, not Illustrator Symbol Library.']
  }]);
  log('BLOCKMAN: ' + blockListSummary())
}

function addBlockAttribute(args, rest) {
  const name = safeBlockName(args[0] || S.blockDefinitions.current);
  const tag = String(args[1] || '').trim().toUpperCase();
  const defaultValue = args.length > 2 ? args.slice(2).join(' ') : '';
  const def = getBlockDefinition(name);
  if (!def) {
    log('BLOCKATTR: use BLOCKATTR blockName TAG default');
    return
  }
  if (!tag) {
    log('BLOCKATTR: enter attribute tag');
    return
  }
  def.attributes = def.attributes || [];
  const old = def.attributes.find(a => a.tag === tag);
  if (old) old.defaultValue = defaultValue;
  else def.attributes.push({
    tag,
    defaultValue
  });
  def.updatedAt = new Date().toISOString();
  R.syncBlockAttributes(name);
  log(`BLOCKATTR ${name}.${tag} = ${defaultValue}`)
}

function syncBlockAttributes(name = '') {
  let n = 0;
  S.objects.forEach(o => {
    if (o && o.type === 'block' && (!name || o.name === name)) {
      const def = getBlockDefinition(o.name);
      if (def) {
        o.attrs = o.attrs || {};
        (def.attributes || []).forEach(a => {
          if (o.attrs[a.tag] === undefined) o.attrs[a.tag] = a.defaultValue || ''
        });
        n++
      }
    }
  });
  R.draw();
  log(`ATTSYNC: ${n} block reference(s) synchronized`)
}

function editBlockAttribute(args, rest) {
  const arr = [...S.selected].map(i => S.objects[i]).filter(o => o && o.type === 'block');
  if (!arr.length) {
    log('ATTEDIT: select a block reference first');
    return
  }
  const tag = String(args[0] || '').trim().toUpperCase();
  const val = args.slice(1).join(' ');
  if (!tag) {
    log('ATTEDIT: use ATTEDIT TAG value');
    return
  }
  arr.forEach(o => {
    o.attrs = o.attrs || {};
    o.attrs[tag] = val
  });
  R.draw();
  log(`ATTEDIT ${tag}: ${arr.length} block reference(s) updated`)
}
export function purgeUnusedBlocks() {
  const used = new Set(S.objects.filter(o => o && o.type === 'block').map(o => o.name));
  let removed = 0;
  Object.keys(S.blockDefinitions.items || {}).forEach(n => {
    if (!used.has(n)) {
      delete S.blockDefinitions.items[n];
      removed++
    }
  });
  if (!S.blockDefinitions.items[S.blockDefinitions.current]) S.blockDefinitions.current = Object.keys(S.blockDefinitions.items || {})[0] || '';
  log(`BLOCKPURGE: ${removed} unused definition(s) removed`)
}
export function blockQaStatus() {
  const defs = Object.keys(S.blockDefinitions.items || {}).length,
    refs = S.objects.filter(o => o && o.type === 'block').length,
    missing = S.objects.filter(o => o && o.type === 'block' && !getBlockDefinition(o.name)).length;
  log(`BLOCKQA V0.98: ${defs} definition(s), ${refs} reference(s), ${missing} missing definition(s), current ${S.blockDefinitions.current||'none'}`)
}

function resetTransient(keepModeState = false) {
  S.basePoint = null;
  S.opBase = null;
  S.mirrorP1 = null;
  S.offsetTarget = null;
  S.filletFirst = null;
  S.chamferFirst = null;
  S.polyPoints = null;
  S.arcPoints = null;
  S.dimPoints = null;
  S.temp = null;
  S.ghost = null;
  S.drag = null;
  S.selectFirst = null;
  selbox.style.display = 'none';
  if (!keepModeState) {
    S.trimBoundary = null;
    S.extendBoundary = null;
    S.trimAll = false;
    S.extendAll = false;
    S.offsetThrough = false;
    C.resetPolygonCommandState(S.mode === 'POLYGON')
  };
  if (typeof C.draftingClearTransient === 'function') C.draftingClearTransient('resetTransient')
}

function __iCADBaseSetMode(m) {
  if (m === 'ERASE' && S.selected.size) {
    S.mode = 'ERASE';
    S.lastCommand = 'ERASE';
    R.resetTransient();
    const r = eraseActiveSelection('ERASE');
    S.mode = 'SELECT';
    document.querySelectorAll('[data-cmd]').forEach(b => b.classList.toggle('active', false));
    log(r.erased ? `ERASE complete · ${r.erased} object(s)` : 'ERASE: no erasable objects');
    return
  }
  S.mode = m;
  S.lastCommand = m;
  R.resetTransient();
  document.querySelectorAll('[data-cmd]').forEach(b => b.classList.toggle('active', b.dataset.cmd === m));
  if (m === 'OFFSET') log(`OFFSET: distance ${S.offsetDistance}. Select object or type distance / T`);
  else if (m === 'TRIM') log('TRIM: select cutting edge or type TR ALL');
  else if (m === 'EXTEND') log('EXTEND: select boundary edge or type EX ALL');
  else if (m === 'IMAGEATTACH') {
    log(S.bitmapPendingData ? 'IMAGEATTACH: specify first corner' : 'IMAGEATTACH: choose bitmap file');
    setTimeout(() => {
      if (!S.bitmapPendingData) bitmapFile?.click()
    }, 0)
  } else if (m === 'MATCHPROP') log('MATCHPROP: select source object, then target')
  else if (m === 'MEASURE') log('MEASURE: specify first point')
  else if (m === 'AREA') log('AREA: select closed object')
  else if (m === 'DIMLINEAR') log('DIMLINEAR: specify first extension point')
  else if (m === 'DIMALIGNED') log('DIMALIGNED: specify first extension point')
  else if (m === 'DIMANGULAR') log('DIMANGULAR: specify vertex point')
  else if (m === 'DIMRADIUS') log('DIMRADIUS: select circle / arc')
  else if (m === 'DIMDIAMETER') log('DIMDIAMETER: select circle / arc')
  else if (m === 'LEADER') log('LEADER: specify arrow point')
  else if (m === 'CENTERMARK') log('CENTERMARK: select circle / arc')
  else if (m === 'POLYGON') log('POLYGON: enter number of sides (3 or greater)')
  else log(m)
}
/* iCAD Core Consolidation: one mode controller with ordered middleware. */
export const __iCADModeModules = [];

function __iCADRegisterModeModule(name, fn) {
  if (typeof fn !== 'function') throw Error('mode module requires function');
  __iCADModeModules.push({
    name: String(name || ('mode-' + __iCADModeModules.length)),
    fn
  });
  return fn;
}

function __iCADDispatchMode(value, count = __iCADModeModules.length) {
  const limit = Math.min(count, __iCADModeModules.length);
  const run = (i, v) => i < 0 ? C.__iCADBaseSetMode(v) : __iCADModeModules[i].fn(v, n => run(i - 1, n));
  return run(limit - 1, value);
}

function __iCADModeSnapshot() {
  const count = __iCADModeModules.length;
  return value => C.__iCADDispatchMode(value, count)
}

function setMode(value) {
  return C.__iCADDispatchMode(value)
}
window.__iCAD_LEGACY_MODE_REGISTRY__ = {
  list: () => __iCADModeModules.map(x => x.name),
  count: () => __iCADModeModules.length,
  snapshot: C.__iCADModeSnapshot
};
document.body.addEventListener('click', e => {
  const b = e.target.closest('[data-cmd]');
  if (!b) return;
  const c = b.dataset.cmd;
  if (b.classList.contains('classic-cmd') || b.dataset.run === 'cmd' || DIRECT_ROUTE_COMMANDS.has(c)) {
    R.cmd(c);
    return
  }
  if (['GRID2', 'SNAP2', 'ORTHO2', 'OSNAP2'].includes(c)) {
    C.toggle(c.replace('2', ''));
    return
  }
  if (['ENDPOINT', 'MIDPOINT', 'CENTER', 'QUADRANT', 'NODE', 'NEAREST', 'INTERSECTION', 'APPINT', 'EXTENSION', 'TANGENT', 'PERP', 'PARALLEL', 'INSERTSNAP'].includes(c)) {
    R.v31SetOsnapOverride(c);
    return
  }
  if (c === 'FROM') {
    R.cmd('FROM');
    return
  }
  if (c === 'TT') {
    R.cmd('TT');
    return
  }
  if (c === 'OTRACK') {
    C.toggle('OTRACK');
    return
  }
  if (c === 'NON') {
    R.cmd('NON');
    return
  }
  if (c === 'OSNAPSET') {
    e.preventDefault();
    e.stopPropagation();
    R.cmd('OSNAPSET');
    return
  }
  if (c === 'LOCK') {
    C.toggleLockSelected();
    return
  }
  if (c === 'FRONT') {
    C.bringFront();
    return
  }
  if (c === 'FORWARD') {
    C.bringForward();
    return
  }
  if (c === 'BACK') {
    C.sendBack();
    return
  }
  if (c === 'BACKWARD') {
    C.sendBackward();
    return
  }
  if (c === 'ZOOME') {
    C.zoomExtents();
    return
  }
  if (c === 'ZOOMP') {
    C.zoomPrevious();
    return
  }
  if (c === 'PAN') {
    R.setMode('PAN');
    return
  }
  if (c === 'QSELECT') R.setMode('SELECT');
  else R.setMode(c)
});

function isFullscreen() {
  return false
}
export function toggle(k) {
  const key = String(k || '').toUpperCase();
  S.flags[key] = !S.flags[key];
  if (key === 'ORTHO' && S.flags.ORTHO) S.flags.POLAR = false;
  if (key === 'POLAR' && S.flags.POLAR) S.flags.ORTHO = false;
  if (key === 'OSNAP' && S.flags.OSNAP) S.osnapMode = 'PERSISTENT';
  if (key === 'OTRACK' && !S.flags.OTRACK) {
    S.osnapTrackPoints = S.osnapTrackPoints.filter(t => t.temporary);
    showTrackGuides?.(null)
  }
  R.updateStatusToggles();
  saveCadTrackingSettings();
  if (['GRID', 'SNAP', 'ORTHO'].includes(key)) window.__iCAD_DOCUMENT_MANAGER_V01__?.markDirty?.('drafting-setting-' + key.toLowerCase());
  R.draw();
  log(`${key}: ${S.flags[key]?'ON':'OFF'}`)
}
export function normalizeUrl(raw) {
  raw = String(raw || '').trim();
  if (!raw) return S.homeUrl || location.href;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith('//')) return location.protocol + raw;
  if (raw.startsWith('/')) return location.origin + raw;
  if (raw.includes('.') && !raw.includes(' ')) return 'https://' + raw;
  try {
    return new URL(raw, location.href).href
  } catch (e) {
    return raw
  }
}
export function setHomeUrl(raw) {
  S.homeUrl = normalizeUrl(raw || location.href);
  icadStorage.setItem(storageKeys.home, S.homeUrl);
  log('HOMEURL set: ' + S.homeUrl)
}
export function openUrl(raw) {
  const url = normalizeUrl(raw || S.homeUrl);
  window.open(url, '_blank', 'noopener');
  log('Open URL: ' + url)
}
export function promptOpenUrl() {
  const u = prompt('Open URL', S.homeUrl || 'https://');
  if (u) openUrl(u)
}
export function openHomeUrl() {
  openUrl(S.homeUrl || location.href)
}
export function goBackPage() {
  history.length > 1 ? history.back() : log('Browser Back: no previous page')
}
export function reloadPage() {
  location.reload()
}
export function updateCompactMode() {
  const auto = (window.innerHeight <= 760 || window.innerWidth <= 1180);
  const ultraAuto = (window.innerHeight <= 660 || window.innerWidth <= 1040);
  const forcedUltra = (window.innerWidth <= 940 || window.innerHeight <= 620);
  const ultra = S.compactMode === 'ULTRA' || forcedUltra || (S.compactMode === 'AUTO' && ultraAuto);
  const compact = !ultra && (S.compactMode === 'ON' || (S.compactMode === 'AUTO' && auto));
  app?.classList.toggle('compact-tools', compact);
  app?.classList.toggle('ultra-compact-tools', ultra);
  const b = $('#COMPACT');
  if (b) {
    b.classList.toggle('active', compact || ultra);
    b.textContent = S.compactMode === 'AUTO' ? (ultra ? '極簡A' : compact ? '緊縮A' : '自動') : (S.compactMode === 'ULTRA' ? '極簡' : S.compactMode);
  }
}
GS.updateCompactMode = updateCompactMode;
export function setCompactMode(v) {
  v = String(v || '').toUpperCase();
  if (!['ON', 'OFF', 'AUTO', 'ULTRA'].includes(v)) {
    S.compactMode = S.compactMode === 'AUTO' ? 'ON' : S.compactMode === 'ON' ? 'ULTRA' : S.compactMode === 'ULTRA' ? 'OFF' : 'AUTO';
  } else S.compactMode = v;
  icadStorage.setItem(storageKeys.compact, S.compactMode);
  GS.updateCompactMode();
  log('Compact Toolbar: ' + S.compactMode);
  R.draw();
}
export function initToolbarWheelScroll() {
  document.querySelectorAll('.side').forEach(side => {
    side.addEventListener('wheel', e => {
      if (side.scrollHeight <= side.clientHeight + 2) return;
      const dy = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (!dy) return;
      const before = side.scrollTop;
      side.scrollTop += dy;
      if (side.scrollTop !== before) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, {
      passive: false
    });
  });
}
export const menuDefs = {
  '檔案(F)': [
    ['開啟 JSON 草稿…', 'OPENJSON', '›'],
    ['儲存 JSON 草稿', 'SAVEJSON'],
    ['另存 JSON 草稿', 'SAVEASJSON'], '-', ['匯出目前視窗 PNG', 'EXPORTPNG'],
    ['匯出圖紙 PNG 300dpi', 'PNG300'],
    ['匯出含出血 PNG 300dpi', 'PNGBLEED300'],
    ['匯出圖紙 JPG 300dpi', 'JPG300'],
    ['輸出檢查', 'PLOTQA'],
    ['Plot Style 面板', 'PLOTSTYLE'],
    ['所有 Layout 輸出 PNG', 'PNGALL300'],
    ['裁切標記 ON', 'CROPMARKS ON'],
    ['匯出 SVG', 'EXPORTSVG'],
    ['匯出 DXF', 'EXPORTDXF'], '-', ['圖紙 A4', 'PAPER A4'],
    ['圖紙 A3', 'PAPER A3'],
    ['圖紙 A2', 'PAPER A2'],
    ['橫式', 'LANDSCAPE'],
    ['直式', 'PORTRAIT'], '-', ['出血 3mm', 'BLEED 3'],
    ['安全邊界 10mm', 'MARGIN 10'],
    ['版面網格 6×8', 'GRIDPAPER 6 8 5'], '-', ['自動備份狀態', 'AUTOSAVE STATUS'],
    ['恢復自動備份', 'RECOVER'],
    ['清除自動備份', 'CLEARAUTOSAVE'],
    ['穩定性檢查', 'QA'], '-', ['回到首頁', 'NAVHOME'],
    ['開啟網址…', 'OPENURL_PROMPT'],
    ['重新載入', 'NAVRELOAD']
  ],
  '編輯(E)': [
    ['刪除', 'ERASE'],
    ['複製', 'COPY'],
    ['移動', 'MOVE'],
    ['接合', 'JOIN'],
    ['取消 / 選取', 'SELECT']
  ],
  '檢視(V)': [
    ['模型空間', 'MODEL'],
    ['配置空間', 'LAYOUT'],
    ['進入 Viewport', 'MSPACE'],
    ['重建 Viewport', 'VPORT'],
    ['2 Viewports', 'VPORT 2'],
    ['4 Viewports', 'VPORT 4'],
    ['Viewport Fit', 'VPORTFIT'],
    ['Viewport Lock', 'VPLOCK ON'],
    ['Plot QA', 'PLOTQA'],
    ['Toolbar Usability QA', 'TOOLBARFIT'],
    ['Toolbar Polish QA', 'UIPOLISHQA'], '-', ['緊縮工具列：自動', 'COMPACT AUTO'],
    ['緊縮工具列：開', 'COMPACT ON'],
    ['極簡工具列', 'COMPACT ULTRA'],
    ['關閉緊縮', 'COMPACT OFF'], '-', ['圖紙網格開', 'GRIDPAPER ON'],
    ['圖紙網格關', 'GRIDPAPER OFF'],
    ['圖紙資訊', 'PAPERINFO'],
    ['圖紙滿版縮放', 'PAPERFIT'], '-', ['影像邊框開', 'IMAGEFRAME ON'],
    ['影像邊框關', 'IMAGEFRAME OFF']
  ],
  '插入(I)': [
    ['匯入 SVG 向量…', 'SVGIMPORT'],
    ['貼上 SVG 文字', 'SVGPASTE'],
    ['SVG / Vector Manager', 'VECTORMAN'],
    ['SVG Cleanup', 'SVGCLEAN'], '-',
    ['點陣圖參考…', 'IMAGEATTACH'],
    ['重新連結點陣圖…', 'IMGRELINK'],
    ['列出點陣圖參考', 'IMGLIST'],
    ['點陣圖透明度…', 'IMGOPACITY_PROMPT'],
    ['點陣圖 FIT', 'IMGFIT FIT'],
    ['點陣圖 FILL', 'IMGFIT FILL'],
    ['點陣圖 STRETCH', 'IMGFIT STRETCH']
  ],
  '繪製(D)': [
    ['線', 'LINE'],
    ['聚合線', 'PLINE'],
    ['矩形', 'RECT'],
    ['圓', 'CIRCLE'],
    ['弧', 'ARC'],
    ['多行文字', 'MTEXT']
  ],
  '海報(P)': [
    ['PosterLad 快速開始', 'PLAD'],
    ['匯入 Poster Recipe', 'IMPORTRECIPE'],
    ['Recipe 檢查', 'RECIPEQA'],
    ['風格資料庫總管', 'GDB'],
    ['內建風格包', 'STYLEPACKS'],
    ['內建風格包 QA', 'STYLEPACKQA'],
    ['切換 Bauhaus', 'GRAMMAR BAUHAUS'],
    ['切換 Swiss Poster', 'GRAMMAR SWISS_POSTER'],
    ['切換 Japanese Minimal', 'GRAMMAR JAPANESE_MINIMAL'],
    ['風格資料庫 QA', 'GRAMMARQA'],
    ['風格匯入 Smoke Test', 'GRAMMARSMOKE'],
    ['建立 Smoke Test Clone', 'GRAMMARSMOKE CLONE'],
    ['Active Grammar Info', 'GRAMMAR ACTIVE'],
    ['匯出目前風格資料庫', 'EXPORTACTIVEGRAMMAR'],
    ['PosterLad 資料庫面板', 'POSTERDB'],
    ['Import JSON QA', 'PLADDBQA'],
    ['重載 Appendix A v0.1', 'PLADIMPORTV01'],
    ['生成控制面板', 'PLADCONTROL'],
    ['生成規則檢查', 'PLADGENQA'],
    ['構圖分支 QA', 'PLADBRANCHQA'],
    ['比例檢查', 'PLADRATIOQA'],
    ['套用 POSTERLAD_BOLD', 'PLADPALETTE POSTERLAD_BOLD'],
    ['套用 CENTER_BOLD', 'PLADCOMPOSITION POSTERLAD_CENTER_BOLD'], '-',
    ['強度：Quiet', 'PLADINTENSITY QUIET'],
    ['強度：Bold', 'PLADINTENSITY BOLD'],
    ['重心：左偏', 'PLADBALANCE LEFT'],
    ['重心：右偏', 'PLADBALANCE RIGHT'],
    ['快速 12 張看板', 'PLADBOARD 12'], '-',
    ['產生海報', 'MAKEPOSTER'],
    ['生成規則 QA', 'PLADGENQA'],
    ['產生變體', 'VARIATE'],
    ['建立 12 張變體', 'POSTERSET 12'],
    ['接觸表', 'CONTACTSHEET'],
    ['評分變體', 'RATEVARIANT'], '-',
    ['色盤清單', 'PLADPALETTE LIST'],
    ['構圖清單', 'PLADCOMPOSITION LIST'],
    ['母題清單', 'PLADMOTIF LIST'],
    ['Import JSON QA', 'PLADDBQA'],
    ['匯出 PosterLad DB JSON', 'EXPORTPOSTERDB'],
    ['匯入 / 貼上 PosterLad DB', 'IMPORTPOSTERDB'],
    ['匯出全部風格資料庫', 'EXPORTGRAMMARDB'],
    ['匯入新風格資料庫', 'IMPORTGRAMMARDB'], '-',
    ['進階：變體管理', 'VARIANTMAN'],
    ['進階：精選組', 'CURATESET'],
    ['進階：比較變體', 'COMPAREVARIANTS'],
    ['進階：矩陣看板', 'MATRIXBOARD'], '-',
    ['暫藏：成品管理', 'PRODUCTIONMAN'],
    ['暫藏：列印包', 'PRINTPACK'],
    ['暫藏：發布管理', 'RELEASEMAN'],
    ['暫藏：歸檔包', 'ARCHIVEPACK']
  ],
  '修改(M)': [
    ['Offset', 'OFFSET'],
    ['Trim', 'TRIM'],
    ['Extend', 'EXTEND'],
    ['Break', 'BREAK'],
    ['Break at Point', 'BREAKPOINT'],
    ['Join', 'JOIN'],
    ['Polyline Clean', 'POLYCLEAN'],
    ['Geometry QA', 'GEOMQA']
  ],
  '工具(T)': [
    ['複製性質', 'MATCHPROP'],
    ['Vector QA', 'VECTORQA'],
    ['SVG Import QA', 'SVGQA'],
    ['Fit selected to paper safe area', 'SVGFIT'],
    ['Object List', 'OBJECTLIST'],
    ['Sheet Report', 'SHEETREPORT'],
    ['Overkill duplicates', 'OVERKILL'],
    ['測量距離', 'MEASURE'],
    ['面積 stub', 'AREA'], '-', ['物件鎖定切換', 'LOCK'],
    ['圖片鎖定切換', 'IMGLOCK'],
    ['透明度…', 'IMGOPACITY_PROMPT'],
    ['影像邊框 ON', 'IMAGEFRAME ON'],
    ['影像邊框 OFF', 'IMAGEFRAME OFF']
  ],
  '標註(N)': [
    ['線性標註 stub', 'DIMLINEAR'],
    ['對齊標註 stub', 'DIMALIGNED'],
    ['標註樣式', 'DIMSTYLE']
  ],
  '格式(O)': [
    ['Layer Manager', 'LAYMAN'],
    ['Layer QA', 'LAYERQA'],
    ['圖層資訊', 'LAYER INFO'],
    ['目前圖層 0', 'LAYER 0'],
    ['目前圖層 REF', 'LAYER REF'],
    ['目前圖層 TRACE', 'LAYER TRACE'],
    ['目前圖層 DIM', 'LAYER DIM'],
    ['鎖定目前圖層', 'LAYER LOCK'],
    ['解鎖目前圖層', 'LAYER UNLOCK'],
    ['顯示目前圖層', 'LAYER ON'],
    ['隱藏目前圖層', 'LAYER OFF'], '-', ['圖紙資訊', 'PAPERINFO'],
    ['出血 3mm', 'BLEED 3'],
    ['無出血', 'BLEED 0'],
    ['安全邊界 10mm', 'MARGIN 10'],
    ['圖紙網格 6×8', 'GRIDPAPER 6 8 5'],
    ['背景透明', 'PAPERBG TRANSPARENT'],
    ['背景黑色', 'PAPERBG BLACK'], '-', ['ByLayer / 線型設定 stub', 'PROPERTIES'],
    ['文字樣式', 'TEXTSTYLE']
  ],
  '視窗(W)': [
    ['最小化目前圖面', 'DOCMIN'],
    ['最大化 / 還原目前圖面', 'DOCMAX'],
    ['關閉目前圖面', 'DOCCLOSE']
  ],
  '說明(H)': [
    ['快速指令表', 'QUICKHELP'],
    ['版本資訊', 'RELEASEINFO'],
    ['交接 / 交付規則', 'DELIVERYRULES'],
    ['第一階段完成檢查', 'RELEASECHECK'],
    ['穩定性檢查', 'QA'],
    ['幾何檢查', 'GEOMQA'], '-', ['設定首頁…', 'HOMEURL_PROMPT'],
    ['開啟首頁', 'NAVHOME'],
    ['開啟網址…', 'OPENURL_PROMPT']
  ]
};
if (!window.__iCAD_MENU_LIFECYCLE_V1__) {
  const hooks = new Map();
  window.__iCAD_MENU_LIFECYCLE_V1__ = {
    register(name, handlers) {
      if (!name || !handlers || typeof handlers !== 'object') throw Error('menu lifecycle requires name + handlers');
      hooks.set(String(name), handlers);
      return () => hooks.delete(String(name))
    },
    run(stage, ctx) {
      for (const [name, h] of hooks) {
        const fn = h?.[stage];
        if (typeof fn === 'function') {
          try {
            fn(ctx)
          } catch (err) {
            console.error('[iCAD menu lifecycle] ' + name + ' ' + stage, err)
          }
        }
      }
    },
    list() {
      return [...hooks.keys()]
    },
    get size() {
      return hooks.size
    }
  };
}

function __iCADRunMenuLifecycle(stage, ctx) {
  window.__iCAD_MENU_LIFECYCLE_V1__?.run?.(stage, ctx)
}
export function closeMenuPopup() {
  const ctx = {
    popup: menuPopup
  };
  C.__iCADRunMenuLifecycle('beforeClose', ctx);
  if (menuPopup) {
    menuPopup.classList.remove('help');
    menuPopup.style.display = 'none';
    menuPopup.innerHTML = ''
  }
  document.querySelectorAll('.menubar span').forEach(x => x.classList.remove('menu-active'));
  C.__iCADRunMenuLifecycle('afterClose', ctx)
}
export function runMenuCommand(cmdText) {
  closeMenuPopup();
  if (cmdText === 'OPENURL_PROMPT') {
    promptOpenUrl();
    return
  }
  if (cmdText === 'HOMEURL_PROMPT') {
    const u = prompt('Set iCAD Home URL', S.homeUrl || location.href);
    if (u) setHomeUrl(u);
    return
  }
  if (cmdText === 'IMGOPACITY_PROMPT') {
    const v = prompt('Image opacity 0-100', '50');
    if (v !== null) R.cmd('IMGOPACITY ' + v);
    return
  }
  R.cmd(cmdText);
}
export function openMenuPopup(label, el) {
  if (!menuPopup) return;
  const menuCtx = {
    label,
    el,
    popup: menuPopup
  };
  C.__iCADRunMenuLifecycle('beforeOpen', menuCtx);
  document.querySelectorAll('.menubar span').forEach(x => x.classList.remove('menu-active'));
  el?.classList.add('menu-active');
  const items = menuDefs[label] || [
    [label + '：保留功能表 stub', 'SELECT']
  ];
  menuPopup.innerHTML = '';
  const title = document.createElement('div');
  title.className = 'menu-title';
  title.textContent = label;
  menuPopup.appendChild(title);
  for (const item of items) {
    if (item === '-') {
      const d = document.createElement('div');
      d.className = 'divider';
      menuPopup.appendChild(d);
      continue
    }
    const btn = document.createElement('button');
    btn.dataset.menuLabel = item[0];
    btn.dataset.menuCommand = item[1];
    const name = document.createElement('span');
    name.textContent = item[0];
    const hint = document.createElement('span');
    hint.className = 'cmdhint';
    hint.textContent = item[1].replace('_PROMPT', '…');
    btn.append(name, hint);
    if (item[2]) {
      const arrow = document.createElement('span');
      arrow.className = 'arrow';
      arrow.textContent = item[2];
      btn.appendChild(arrow)
    }
    btn.addEventListener('click', ev => {
      ev.stopPropagation();
      runMenuCommand(item[1])
    });
    menuPopup.appendChild(btn);
  }
  const r = el ? el.getBoundingClientRect() : {
    left: 8,
    bottom: 48
  };
  menuPopup.style.left = '0px';
  menuPopup.style.top = '0px';
  menuPopup.style.display = 'block';
  const mw = menuPopup.offsetWidth || 230,
    mh = menuPopup.offsetHeight || 240;
  menuPopup.style.left = Math.max(4, Math.min(r.left, window.innerWidth - mw - 6)) + 'px';
  menuPopup.style.top = Math.max(4, Math.min(r.bottom + 2, window.innerHeight - mh - 6)) + 'px';
  log(label + ': menu ready');
  C.__iCADRunMenuLifecycle('afterOpen', menuCtx);
}
export function initMenuDropdowns() {
  document.querySelectorAll('.menubar span').forEach(span => {
    span.style.cursor = 'pointer';
    span.dataset.tip = (span.textContent || '') + ' / Menu';
    span.addEventListener('click', e => {
      e.stopPropagation();
      openMenuPopup(span.textContent || '', span)
    });
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('.menupopup') && !e.target.closest('.menubar')) closeMenuPopup()
  });
}
export function initChromeControls() {
  S.compactMode = icadStorageGet(storageKeys.compact, icadStorageGet(storageKeys.legacyCompact, S.compactMode || 'ON'));
  initToolbarWheelScroll();
  initMenuDropdowns();
  $('#WEBBACK')?.addEventListener('click', goBackPage);
  $('#WEBHOME')?.addEventListener('click', openHomeUrl);
  $('#BRANDHOME')?.addEventListener('click', openHomeUrl);
  $('#WEBOPEN')?.addEventListener('click', promptOpenUrl);
  $('#COMPACT')?.addEventListener('click', () => setCompactMode());
  R.updateTopbarProps();
}
export function finishOpenDrawCommand(reason = 'end') {
  if (S.mode === 'LINE' && S.basePoint) {
    S.basePoint = null;
    S.temp = null;
    R.draw();
    log('LINE ' + reason);
    return true
  }
  if (['PLINE', 'SPLINE', 'REVISION', 'SKETCH'].includes(S.mode) && S.polyPoints && S.polyPoints.length > 1) {
    S.objects.push(R.applyDefaults({
      type: S.mode.toLowerCase(),
      pts: S.polyPoints.slice(),
      color: S.state.color,
      lw: S.state.lw,
      linetype: S.state.linetype,
      layer: S.layers.current
    }));
    S.polyPoints = null;
    S.basePoint = null;
    S.temp = null;
    R.draw();
    log(S.mode + ' ' + reason);
    return true
  }
  return false
}
export function undoOpenDrawVertex() {
  if (S.mode === 'LINE' && S.basePoint) {
    S.basePoint = null;
    S.temp = null;
    R.draw();
    log('LINE: last segment cancelled');
    return true
  }
  if (['PLINE', 'SPLINE', 'REVISION', 'SKETCH'].includes(S.mode) && S.polyPoints && S.polyPoints.length) {
    S.polyPoints.pop();
    if (S.polyPoints.length) {
      S.basePoint = S.polyPoints[S.polyPoints.length - 1];
      S.temp = null;
      log(S.mode + ': vertex removed')
    } else {
      S.polyPoints = null;
      S.basePoint = null;
      S.temp = null;
      log(S.mode + ': cancelled')
    }
    R.draw();
    return true
  }
  return false
}

function cancelActiveCommandToSelect(msg = 'Cancel') {
  closeMenuPopup();
  const rolledBack = historyRollback();
  S.selected.clear();
  R.resetTransient();
  R.setMode('SELECT');
  R.draw();
  log(msg + (rolledBack ? ' · transaction rolled back' : ''));
}
export function cadStabilityQaPanel() {
  const rail = getComputedStyle(document.querySelector('.main')).gridTemplateColumns;
  const top = getComputedStyle(app).gridTemplateRows;
  const lines = [`Version: V1.10 Core CAD Completion Alpha`, `Grid rows: ${top}`, `Rail columns: ${rail}`, `Left/right target: 57px / 57px unified rail shell`, `Toolbar cell target: 23px square; visual button 21px square`, `Command/status target: 46px / 26px`, `Mode: ${S.mode}; selected: ${S.selected.size}; objects: ${S.objects.length}`, `CAD first pass: ESC reset, Enter/Space draw finish, C closes PLINE, U removes open draw vertex, LINE continues from last end.`];
  C.showHelpPanel('iCAD V0.98.4 CAD Stability / Toolbar Metrics QA', [{
    heading: 'AutoCAD Reference Calibration',
    lines: lines.slice(0, 6)
  }, {
    heading: 'CAD Stability First Pass',
    lines: lines.slice(6)
  }, {
    heading: 'Boundary',
    lines: ['AutoCAD SVG is used only as a dimensional ruler for density, not as icon/brand copying.', 'Other starter style packs remain paused; PosterLad is the active style direction.']
  }]);
  log('CADSTABLEQA V0.98.4: unified toolbar metrics + OSNAP / OTRACK / POLAR ready');
}
export function pauseNonPosterLadStylePacks() {
  const keys = grammarSystemKeys().filter(k => k !== 'POSTERLAD');
  C.showHelpPanel('iCAD V0.98 Style Scope', [{
    heading: 'Active Scope',
    lines: ['PosterLad remains the only active style development direction.', 'Bauhaus / Swiss Poster / Japanese Minimal starter packs may remain inside the registry only as paused smoke-test material.', 'No new package, document, or mainline work will expand non-PosterLad styles.']
  }, {
    heading: 'Loaded but Paused',
    lines: keys.length ? keys : ['No non-PosterLad grammar currently loaded.']
  }, {
    heading: 'Work Direction',
    lines: ['Use `PLAD`, `POSTERDB`, `MAKEPOSTER`, `VARIATE`, `PLADBOARD 12` for current creative testing.']
  }]);
  log('STYLEPAUSE V0.98: non-PosterLad style work paused');
}
export function posterLadWorkflowPanel() {
  C.showHelpPanel('PosterLad：功能操作方式與作品關係', [{
    heading: '作品關係',
    lines: ['PosterLad 在 iCAD 中不是濾鏡，而是一組可編輯幾何海報語法。', '作品由四層關係構成：色盤 Palette、構圖 Composition、母題 Motif、變體 Variant。', '生成結果仍是可選取、可移動、可修改的 iCAD 幾何物件。']
  }, {
    heading: '基本流程',
    lines: ['`PLAD`：載入 PosterLad 工作狀態。', '`POSTERDB`：查看目前資料庫、色盤、構圖、母題。', '`PLADPALETTE LIST`：看色盤；`PLADPALETTE POSTERLAD_BOLD` 切換色盤。', '`PLADCOMPOSITION LIST`：看構圖；`PLADCOMPOSITION POSTERLAD_MOSAIC_GRID` 切換構圖。', '`PLADMOTIF LIST`：看母題；`PLADMOTIF CIRCLE_STACK` 切換母題。', '`MAKEPOSTER`：依目前設定生成一張作品。', '`VARIATE`：保留語法方向，產生下一張變體。', '`PLADBOARD 12`：一次做 12 張，用來挑方向。']
  }, {
    heading: '創作判斷',
    lines: ['色盤決定情緒與視覺張力。', '構圖決定作品骨架與視線路徑。', '母題決定局部節奏與符號感。', '變體用來探索，不是最終答案；挑出一張後再回到 CAD 工具修。']
  }, {
    heading: '目前範圍',
    lines: ['V0.98 暫停其他風格深化，先把 CAD 穩定與 PosterLad 工作流做深。']
  }]);
  log('PLADWORKFLOW V0.98: PosterLad workflow panel opened');
}
export function closePolylineFromCommand() {
  if (!S.polyPoints || S.polyPoints.length < 2) {
    log('PLINE: need 2+ points before Close');
    return true
  }
  let pts = S.polyPoints.slice();
  if (dist(pts[0], pts[pts.length - 1]) > 1e-6) pts.push(C.cloneObj(pts[0]));
  S.objects.push(R.applyDefaults({
    type: 'pline',
    pts,
    color: S.state.color,
    lw: S.state.lw,
    linetype: S.state.linetype,
    layer: S.layers.current,
    closed: true
  }));
  S.polyPoints = null;
  S.basePoint = null;
  S.temp = null;
  R.draw();
  log('PLINE closed');
  return true
}
