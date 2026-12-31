// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADModeSnapshot,
  __iCADRegisterCommandModule,
  __iCADRegisterModeModule,
  arcData,
  cleanupPolyline,
  cloneObj,
  dist,
  dxfNum,
  geometryTolerance,
  historyPrepare,
  hit,
  lineCircleIntersections,
  lineInt,
  log,
  mouse,
  pointSegDist,
  showHelpPanel,
  styledEntity,
  v240CurveSamples,
  v240NearestOnSegment,
  v240ProjectToObject,
  wrap
} from '../platform/core/core.js';

/* ================================================================
   iCAD 3.1 Professional Geometry Options Pass 1
   Incremental layer: ARC / RECT / FILLET / CHAMFER practical options.
   Existing completed command, selection, grip, layer and I/O cores remain intact.
   ================================================================ */
(() => {
  'use strict';
  const ICAD_GEOMETRY_OPTIONS_VERSION = '3.1-GO1';
  const G_EPS = 1e-8;
  const gClamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const gNum = v => {
    const n = Number(v);
    return Number.isFinite(n) ? n : null
  };
  const gPt = p => ({
    x: Number(p.x),
    y: Number(p.y)
  });
  const gUnit = (x, y) => {
    const l = Math.hypot(x, y);
    return l > G_EPS ? {
      x: x / l,
      y: y / l,
      l
    } : null
  };
  const gCross = (a, b) => a.x * b.y - a.y * b.x;
  const gRot = (v, a) => ({
    x: v.x * Math.cos(a) - v.y * Math.sin(a),
    y: v.x * Math.sin(a) + v.y * Math.cos(a)
  });
  const gPoint = (c, r, a) => ({
    x: c.x + r * Math.cos(a),
    y: c.y + r * Math.sin(a)
  });
  const gStyle = extra => R.applyDefaults({
    color: S.state.color,
    lw: S.state.lw,
    linetype: S.state.linetype,
    layer: S.layers.current,
    ...extra
  });

  const geo = {
    arc: {
      method: '3P',
      points: [],
      awaiting: null
    },
    rect: {
      chamfer1: 0,
      chamfer2: 0,
      fillet: 0,
      width: 0,
      awaiting: null,
      pending: null
    },
    fillet: {
      radius: Number(S.filletRadius) || 0,
      multiple: false,
      awaiting: null,
      firstPick: null
    },
    chamfer: {
      method: 'DISTANCE',
      distance1: Number(S.chamferDistance) || 0,
      distance2: Number(S.chamferDistance) || 0,
      angle: 45,
      multiple: false,
      awaiting: null,
      firstPick: null
    },
    stats: {
      arc: 0,
      rect: 0,
      fillet: 0,
      chamfer: 0,
      dxfWidthRoundTrips: 0
    }
  };

  function gModeMessage(m) {
    if (m === 'ARC') return 'ARC: specify first point or [Center / Start-Center-End / Start-Center-Angle / Start-End-Angle]';
    if (m === 'RECT') return `RECT: specify first corner or [Chamfer ${geo.rect.chamfer1},${geo.rect.chamfer2} / Fillet ${geo.rect.fillet} / Width ${geo.rect.width} / Dimensions / Area]`;
    if (m === 'FILLET') return `FILLET: radius ${geo.fillet.radius} · select first line or [Radius / Zero / Multiple]`;
    if (m === 'CHAMFER') return `CHAMFER: ${geo.chamfer.method==='ANGLE'?`distance ${geo.chamfer.distance1}, angle ${geo.chamfer.angle}°`:`distances ${geo.chamfer.distance1},${geo.chamfer.distance2}`} · select first line or [Distance / Angle / Zero / Multiple]`;
    return '';
  }

  /* ---------- Shared lifecycle ---------- */
  const gSetModeBase = __iCADModeSnapshot();
  __iCADRegisterModeModule('gSetModeBase', function (m, __nextMode) {
    const next = String(m || 'SELECT').toUpperCase();
    if (!['FILLET', 'CHAMFER'].includes(next) && ['FILLET', 'CHAMFER'].includes(String(S.v31MultipleCommand || ''))) {
      if ((S.v31MultipleCommand === 'FILLET' && geo.fillet.multiple) || (S.v31MultipleCommand === 'CHAMFER' && geo.chamfer.multiple)) S.v31MultipleCommand = null;
    }
    const r = __nextMode(next);
    if (next === 'ARC') {
      geo.arc.method = '3P';
      geo.arc.points = [];
      geo.arc.awaiting = null
    }
    if (next === 'RECT') {
      geo.rect.awaiting = null;
      geo.rect.pending = null
    }
    if (next === 'FILLET') {
      geo.fillet.multiple = false;
      geo.fillet.awaiting = null;
      geo.fillet.firstPick = null;
      S.filletFirst = null
    }
    if (next === 'CHAMFER') {
      geo.chamfer.multiple = false;
      geo.chamfer.awaiting = null;
      geo.chamfer.firstPick = null;
      S.chamferFirst = null
    }
    const msg = gModeMessage(next);
    if (msg) log(msg);
    R.v31UpdateDyn?.();
    return r
  });
  const gCancelBase = R.cancelActiveCommandToSelect;
  R.cancelActiveCommandToSelect = function (msg = 'Cancel') {
    if (['FILLET', 'CHAMFER'].includes(String(S.v31MultipleCommand || ''))) S.v31MultipleCommand = null;
    geo.arc.points = [];
    geo.arc.awaiting = null;
    geo.rect.awaiting = null;
    geo.rect.pending = null;
    geo.fillet.awaiting = null;
    geo.fillet.firstPick = null;
    geo.fillet.multiple = false;
    geo.chamfer.awaiting = null;
    geo.chamfer.firstPick = null;
    geo.chamfer.multiple = false;
    return gCancelBase(msg)
  };

  /* ---------- ARC methods ---------- */
  function gArcObject(c, r, a0, sweep, method) {
    if (!c || !(r > G_EPS) || Math.abs(sweep) < 1e-6 || Math.abs(sweep) >= Math.PI * 2 - 1e-6) return null;
    return gStyle({
      type: 'arc',
      a: gPoint(c, r, a0),
      m: gPoint(c, r, a0 + sweep / 2),
      b: gPoint(c, r, a0 + sweep),
      arcOptions: {
        method,
        sweepDeg: sweep * 180 / Math.PI
      }
    })
  }

  function gArcComplete(o, label) {
    if (!o) {
      log('ARC: invalid or degenerate geometry');
      return false
    }
    historyPrepare(label || 'ARC Options');
    S.objects.push(o);
    S.lastCreatedIndex = S.objects.length - 1;
    R.historyCommit();
    S.selected.clear();
    S.selected.add(S.lastCreatedIndex);
    geo.stats.arc++;
    geo.arc.points = [];
    geo.arc.awaiting = null;
    S.basePoint = null;
    S.arcPoints = null;
    S.temp = null;
    R.draw();
    R.v31EndCommand(`ARC ${o.arcOptions?.method||''} complete`);
    return true
  }

  function gArcFromCenterEnd(c, s, e, method = 'CENTER_START_END') {
    const r = dist(c, s);
    if (r <= G_EPS) return null;
    const a0 = Math.atan2(s.y - c.y, s.x - c.x),
      a1 = Math.atan2(e.y - c.y, e.x - c.x);
    let sw = (a1 - a0) % (Math.PI * 2);
    if (sw <= 1e-6) sw += Math.PI * 2;
    if (sw >= Math.PI * 2 - 1e-6) return null;
    return gArcObject(c, r, a0, sw, method)
  }

  function gArcFromStartEndAngle(s, e, deg) {
    const theta = Number(deg) * Math.PI / 180,
      d = dist(s, e);
    if (!(d > G_EPS) || Math.abs(theta) < 1e-6 || Math.abs(theta) >= Math.PI * 2 - 1e-6) return null;
    const sin = Math.sin(Math.abs(theta) / 2);
    if (Math.abs(sin) < G_EPS) return null;
    const r = d / (2 * sin),
      h = d / (2 * Math.tan(Math.abs(theta) / 2));
    const u = gUnit(e.x - s.x, e.y - s.y),
      mid = {
        x: (s.x + e.x) / 2,
        y: (s.y + e.y) / 2
      },
      n = {
        x: -u.y,
        y: u.x
      },
      sign = theta >= 0 ? 1 : -1,
      c = {
        x: mid.x + n.x * h * sign,
        y: mid.y + n.y * h * sign
      },
      a0 = Math.atan2(s.y - c.y, s.x - c.x);
    return gArcObject(c, r, a0, theta, 'START_END_ANGLE')
  }

  function gArcSetMethod(code) {
    const u = String(code || '').toUpperCase();
    let method = null;
    if (['C', 'CENTER', 'CSE', 'CENTERSTARTEND'].includes(u)) method = 'CENTER_START_END';
    if (['SCE', 'STARTCENTEREND'].includes(u)) method = 'START_CENTER_END';
    if (['SCA', 'STARTCENTERANGLE'].includes(u)) method = 'START_CENTER_ANGLE';
    if (['SEA', 'STARTENDANGLE'].includes(u)) method = 'START_END_ANGLE';
    if (['CSA', 'CENTERSTARTANGLE'].includes(u)) method = 'CENTER_START_ANGLE';
    if (['CSL', 'CENTERSTARTLENGTH', 'CENTERSTARTCHORD'].includes(u)) method = 'CENTER_START_CHORD';
    if (!method) return false;
    if ((u === 'C' || u === 'CENTER') && S.arcPoints?.length === 1) {
      method = 'START_CENTER_END';
      geo.arc.points = [gPt(S.arcPoints[0])]
    } else geo.arc.points = [];
    geo.arc.method = method;
    geo.arc.awaiting = null;
    S.arcPoints = null;
    S.basePoint = geo.arc.points.length ? gPt(geo.arc.points[0]) : null;
    S.temp = null;
    const prompts = {
      CENTER_START_END: 'specify center',
      START_CENTER_END: geo.arc.points.length ? 'specify center' : 'specify start',
      START_CENTER_ANGLE: 'specify start',
      START_END_ANGLE: 'specify start',
      CENTER_START_ANGLE: 'specify center',
      CENTER_START_CHORD: 'specify center'
    };
    log(`ARC ${method}: ${prompts[method]}`);
    R.v31UpdateDyn?.();
    return true
  }

  function gArcOption(code) {
    const u = String(code || '').toUpperCase();
    if (gArcSetMethod(u)) return true;
    if (['A', 'ANGLE'].includes(u) && geo.arc.points.length >= 2 && ['CENTER_START_END', 'START_CENTER_END'].includes(geo.arc.method)) {
      geo.arc.awaiting = 'ANGLE';
      log('ARC: enter included angle in degrees');
      return true
    }
    if (['L', 'LENGTH', 'CHORD'].includes(u) && geo.arc.points.length >= 2 && ['CENTER_START_END', 'START_CENTER_END'].includes(geo.arc.method)) {
      geo.arc.awaiting = 'CHORD';
      log('ARC: enter chord length');
      return true
    }
    return false
  }

  function gArcNumeric(n) {
    const pts = geo.arc.points;
    if (pts.length < 2) return false;
    let c, s;
    if (geo.arc.method === 'CENTER_START_END' || geo.arc.method === 'CENTER_START_ANGLE' || geo.arc.method === 'CENTER_START_CHORD') {
      c = pts[0];
      s = pts[1]
    } else if (geo.arc.method === 'START_CENTER_END' || geo.arc.method === 'START_CENTER_ANGLE') {
      s = pts[0];
      c = pts[1]
    }
    if (geo.arc.method === 'START_END_ANGLE' || geo.arc.awaiting === 'START_END_ANGLE') return gArcComplete(gArcFromStartEndAngle(pts[0], pts[1], n), 'ARC Start-End-Angle');
    if (!c || !s) return false;
    const r = dist(c, s),
      a0 = Math.atan2(s.y - c.y, s.x - c.x);
    let sweep;
    if (geo.arc.awaiting === 'CHORD' || geo.arc.method === 'CENTER_START_CHORD') {
      const sign = n < 0 ? -1 : 1,
        L = Math.abs(n);
      if (!(L > G_EPS) || L > 2 * r + 1e-7) {
        log(`ARC Chord: use a length greater than 0 and no more than ${2*r}`);
        return true
      }
      sweep = sign * 2 * Math.asin(gClamp(L / (2 * r), -1, 1));
      return gArcComplete(gArcObject(c, r, a0, sweep, 'CENTER_START_CHORD'), 'ARC Center-Start-Chord')
    }
    sweep = n * Math.PI / 180;
    return gArcComplete(gArcObject(c, r, a0, sweep, geo.arc.method.includes('START_CENTER') ? 'START_CENTER_ANGLE' : 'CENTER_START_ANGLE'), 'ARC Angle')
  }

  function gArcPoint(p) {
    const q = gPt(p),
      m = geo.arc.method;
    geo.arc.points.push(q);
    S.basePoint = q;
    S.v31LastPoint = q;
    if (m === 'CENTER_START_END') {
      if (geo.arc.points.length === 1) log('ARC Center: specify start point');
      else if (geo.arc.points.length === 2) log('ARC Center: specify end point or [Angle / Chord]');
      else return gArcComplete(gArcFromCenterEnd(geo.arc.points[0], geo.arc.points[1], q, m), 'ARC Center-Start-End')
    } else if (m === 'START_CENTER_END') {
      if (geo.arc.points.length === 1) log('ARC: specify center');
      else if (geo.arc.points.length === 2) log('ARC: specify end point or [Angle / Chord]');
      else return gArcComplete(gArcFromCenterEnd(geo.arc.points[1], geo.arc.points[0], q, m), 'ARC Start-Center-End')
    } else if (m === 'START_CENTER_ANGLE') {
      if (geo.arc.points.length === 1) log('ARC: specify center');
      else {
        geo.arc.awaiting = 'ANGLE';
        log('ARC: enter included angle in degrees')
      }
    } else if (m === 'START_END_ANGLE') {
      if (geo.arc.points.length === 1) log('ARC: specify end point');
      else {
        geo.arc.awaiting = 'START_END_ANGLE';
        log('ARC: enter included angle in degrees')
      }
    } else if (m === 'CENTER_START_ANGLE') {
      if (geo.arc.points.length === 1) log('ARC: specify start point');
      else {
        geo.arc.awaiting = 'ANGLE';
        log('ARC: enter included angle in degrees')
      }
    } else if (m === 'CENTER_START_CHORD') {
      if (geo.arc.points.length === 1) log('ARC: specify start point');
      else {
        geo.arc.awaiting = 'CHORD';
        log('ARC: enter chord length')
      }
    }
    R.v31UpdateDyn?.();
    return true
  }

  /* ---------- RECT options ---------- */
  function gRectBounds(a, b) {
    return {
      x0: Math.min(a.x, b.x),
      x1: Math.max(a.x, b.x),
      y0: Math.min(a.y, b.y),
      y1: Math.max(a.y, b.y)
    }
  }

  function gRectRoundedPoints(b, r, steps = 4) {
    r = gClamp(Math.abs(r), 0, Math.min((b.x1 - b.x0) / 2, (b.y1 - b.y0) / 2));
    if (r <= G_EPS) return null;
    const pts = [];
    const addArc = (c, a0, a1, skipFirst = false) => {
      for (let i = 0; i <= steps; i++) {
        if (skipFirst && i === 0) continue;
        pts.push(gPoint(c, r, a0 + (a1 - a0) * i / steps))
      }
    };
    pts.push({
      x: b.x0 + r,
      y: b.y0
    }, {
      x: b.x1 - r,
      y: b.y0
    });
    addArc({
      x: b.x1 - r,
      y: b.y0 + r
    }, -Math.PI / 2, 0, true);
    pts.push({
      x: b.x1,
      y: b.y1 - r
    });
    addArc({
      x: b.x1 - r,
      y: b.y1 - r
    }, 0, Math.PI / 2, true);
    pts.push({
      x: b.x0 + r,
      y: b.y1
    });
    addArc({
      x: b.x0 + r,
      y: b.y1 - r
    }, Math.PI / 2, Math.PI, true);
    pts.push({
      x: b.x0,
      y: b.y0 + r
    });
    addArc({
      x: b.x0 + r,
      y: b.y0 + r
    }, Math.PI, Math.PI * 1.5, true);
    if (dist(pts[0], pts[pts.length - 1]) > G_EPS) pts.push(gPt(pts[0]));
    return pts
  }

  function gRectChamferPoints(b, d1, d2) {
    const x = gClamp(Math.abs(d1), 0, (b.x1 - b.x0) / 2),
      y = gClamp(Math.abs(d2), 0, (b.y1 - b.y0) / 2);
    if (x <= G_EPS && y <= G_EPS) return null;
    return [{
      x: b.x0 + x,
      y: b.y0
    }, {
      x: b.x1 - x,
      y: b.y0
    }, {
      x: b.x1,
      y: b.y0 + y
    }, {
      x: b.x1,
      y: b.y1 - y
    }, {
      x: b.x1 - x,
      y: b.y1
    }, {
      x: b.x0 + x,
      y: b.y1
    }, {
      x: b.x0,
      y: b.y1 - y
    }, {
      x: b.x0,
      y: b.y0 + y
    }, {
      x: b.x0 + x,
      y: b.y0
    }]
  }

  function gRectObject(a, b) {
    const bb = gRectBounds(a, b),
      w = bb.x1 - bb.x0,
      h = bb.y1 - bb.y0;
    if (w <= G_EPS || h <= G_EPS) return null;
    const lw = Math.max(Number(S.state.lw) || 1, Number(geo.rect.width) || 0),
      meta = {
        chamfer: [geo.rect.chamfer1, geo.rect.chamfer2],
        fillet: geo.rect.fillet,
        width: geo.rect.width
      };
    let pts = null;
    if (geo.rect.fillet > G_EPS) pts = gRectRoundedPoints(bb, geo.rect.fillet);
    else if (geo.rect.chamfer1 > G_EPS || geo.rect.chamfer2 > G_EPS) pts = gRectChamferPoints(bb, geo.rect.chamfer1, geo.rect.chamfer2);
    if (pts) return gStyle({
      type: 'pline',
      pts,
      closed: true,
      lw,
      polyWidth: Math.max(0, geo.rect.width),
      rectOptions: meta
    });
    return gStyle({
      type: 'rect',
      a: gPt(a),
      b: gPt(b),
      lw,
      polyWidth: Math.max(0, geo.rect.width),
      rectOptions: meta
    })
  }

  function gRectComplete(a, b, label = 'Rectangle Options') {
    const o = gRectObject(a, b);
    if (!o) {
      log('RECT: width and height must be greater than zero');
      return false
    }
    historyPrepare(label);
    S.objects.push(o);
    S.lastCreatedIndex = S.objects.length - 1;
    R.historyCommit();
    S.selected.clear();
    S.selected.add(S.lastCreatedIndex);
    geo.stats.rect++;
    S.basePoint = null;
    S.temp = null;
    geo.rect.awaiting = null;
    geo.rect.pending = null;
    G.v312State.rectDimensions = null;
    R.draw();
    R.v31EndCommand(`RECT complete · ${o.type==='rect'?'standard':o.rectOptions?.fillet?'fillet':'chamfer'}`);
    return true
  }

  function gRectCreateSize(w, h, label) {
    if (!S.basePoint) {
      log('RECT: specify first corner before Dimensions or Area');
      return true
    }
    w = Math.abs(Number(w));
    h = Math.abs(Number(h));
    if (!(w > G_EPS && h > G_EPS)) {
      log('RECT: dimensions must be greater than zero');
      return true
    }
    const raw = mouse?.w || {
        x: S.basePoint.x + 1,
        y: S.basePoint.y + 1
      },
      sx = raw.x < S.basePoint.x ? -1 : 1,
      sy = raw.y < S.basePoint.y ? -1 : 1;
    return gRectComplete(gPt(S.basePoint), {
      x: S.basePoint.x + sx * w,
      y: S.basePoint.y + sy * h
    }, label)
  }

  function gRectOption(code) {
    const u = String(code || '').toUpperCase();
    if (['C', 'CHAMFER'].includes(u)) {
      geo.rect.awaiting = 'CHAMFER1';
      geo.rect.fillet = 0;
      log('RECT Chamfer: enter first distance');
      return true
    }
    if (['F', 'FILLET'].includes(u)) {
      geo.rect.awaiting = 'FILLET';
      geo.rect.chamfer1 = geo.rect.chamfer2 = 0;
      log('RECT Fillet: enter radius');
      return true
    }
    if (['W', 'WIDTH'].includes(u)) {
      geo.rect.awaiting = 'WIDTH';
      log('RECT Width: enter polyline width');
      return true
    }
    if (['D', 'DIMENSIONS'].includes(u)) {
      if (!S.basePoint) {
        log('RECT Dimensions: specify first corner first');
        return true
      }
      geo.rect.awaiting = 'DIM_WIDTH';
      geo.rect.pending = {};
      G.v312State.rectDimensions = null;
      log('RECT Dimensions: enter width');
      return true
    }
    if (['A', 'AREA'].includes(u)) {
      if (!S.basePoint) {
        log('RECT Area: specify first corner first');
        return true
      }
      geo.rect.awaiting = 'AREA_VALUE';
      geo.rect.pending = {};
      log('RECT Area: enter target area');
      return true
    }
    return false
  }

  function gRectNumeric(n) {
    const v = Math.abs(Number(n));
    if (!Number.isFinite(v)) return false;
    switch (geo.rect.awaiting) {
      case 'CHAMFER1':
        geo.rect.chamfer1 = v;
        geo.rect.awaiting = 'CHAMFER2';
        log('RECT Chamfer: enter second distance');
        return true;
      case 'CHAMFER2':
        geo.rect.chamfer2 = v;
        geo.rect.awaiting = null;
        log(`RECT Chamfer set ${geo.rect.chamfer1}, ${geo.rect.chamfer2}; specify corners`);
        return true;
      case 'FILLET':
        geo.rect.fillet = v;
        geo.rect.awaiting = null;
        log(`RECT Fillet radius ${v}; specify corners`);
        return true;
      case 'WIDTH':
        geo.rect.width = v;
        geo.rect.awaiting = null;
        log(`RECT Width ${v}; specify corners`);
        return true;
      case 'DIM_WIDTH':
        if (!(v > G_EPS)) {
          log('RECT Dimensions: width must be greater than zero');
          return true
        }
        geo.rect.pending = {
          width: v
        };
        geo.rect.awaiting = 'DIM_HEIGHT';
        log('RECT Dimensions: enter height');
        return true;
      case 'DIM_HEIGHT':
        return gRectCreateSize(geo.rect.pending?.width, v, 'Rectangle Dimensions');
      case 'AREA_VALUE':
        if (!(v > G_EPS)) {
          log('RECT Area: area must be greater than zero');
          return true
        }
        geo.rect.pending = {
          area: v
        };
        geo.rect.awaiting = 'AREA_WIDTH';
        log('RECT Area: enter width; height will be calculated');
        return true;
      case 'AREA_WIDTH':
        if (!(v > G_EPS)) {
          log('RECT Area: width must be greater than zero');
          return true
        }
        return gRectCreateSize(v, geo.rect.pending.area / v, 'Rectangle Area');
    }
    return false
  }

  /* ---------- FILLET / CHAMFER exact line-pair subset ---------- */
  function gLineSide(o, q, pick) {
    const da = dist(pick || o.a, o.a),
      db = dist(pick || o.b, o.b),
      keepKey = da <= db ? 'a' : 'b',
      trimKey = keepKey === 'a' ? 'b' : 'a',
      keep = o[keepKey],
      u = gUnit(keep.x - q.x, keep.y - q.y);
    if (!u) return null;
    return {
      keepKey,
      trimKey,
      keep,
      u: {
        x: u.x,
        y: u.y
      },
      available: u.l
    }
  }

  function gSetLineEnd(o, key, p) {
    o[key] = {
      x: p.x,
      y: p.y
    }
  }

  /** @returns {any} */
  function gFilletPair(i, j, pick1, pick2, radius) {
    const a = S.objects[i],
      b = S.objects[j];
    if (!a || !b || a.type !== 'line' || b.type !== 'line' || R.isObjectLocked(a) || R.isObjectLocked(b)) return {
      ok: false,
      error: 'select two editable line objects'
    };
    const q = lineInt(a.a, a.b, b.a, b.b, false, false);
    if (!q) return {
      ok: false,
      error: 'lines are parallel or have no finite corner'
    };
    const A = gLineSide(a, q, pick1),
      B = gLineSide(b, q, pick2);
    if (!A || !B) return {
      ok: false,
      error: 'invalid selected line side'
    };
    const dot = gClamp(A.u.x * B.u.x + A.u.y * B.u.y, -1, 1),
      theta = Math.acos(dot);
    if (theta < 1e-5 || Math.PI - theta < 1e-5) return {
      ok: false,
      error: 'corner angle cannot be filleted'
    };
    historyPrepare('FILLET');
    let made = -1,
      used = 0;
    if (Math.abs(radius) <= G_EPS) {
      gSetLineEnd(a, A.trimKey, q);
      gSetLineEnd(b, B.trimKey, q)
    } else {
      let t = Math.abs(radius) / Math.tan(theta / 2),
        maxT = Math.min(A.available, B.available) * .98;
      if (t > maxT) t = maxT;
      used = t * Math.tan(theta / 2);
      const pa = {
          x: q.x + A.u.x * t,
          y: q.y + A.u.y * t
        },
        pb = {
          x: q.x + B.u.x * t,
          y: q.y + B.u.y * t
        },
        bis = gUnit(A.u.x + B.u.x, A.u.y + B.u.y);
      if (!bis) {
        S.historyPending = null;
        return {
          ok: false,
          error: 'invalid angle bisector'
        }
      };
      const cdist = used / Math.sin(theta / 2),
        c = {
          x: q.x + bis.x * cdist,
          y: q.y + bis.y * cdist
        },
        va = gUnit(pa.x - c.x, pa.y - c.y),
        vb = gUnit(pb.x - c.x, pb.y - c.y),
        vm = gUnit(va.x + vb.x, va.y + vb.y);
      if (!vm) {
        S.historyPending = null;
        return {
          ok: false,
          error: 'invalid fillet midpoint'
        }
      };
      const m = {
        x: c.x + vm.x * used,
        y: c.y + vm.y * used
      };
      gSetLineEnd(a, A.trimKey, pa);
      gSetLineEnd(b, B.trimKey, pb);
      S.objects.push(gStyle({
        type: 'arc',
        a: pa,
        m,
        b: pb,
        filletRadius: used
      }));
      made = S.objects.length - 1
    }
    R.historyCommit();
    S.selected.clear();
    if (made >= 0) S.selected.add(made);
    else {
      S.selected.add(i);
      S.selected.add(j)
    };
    R.draw();
    return {
      ok: true,
      index: made,
      intersection: q,
      radius: used,
      zero: Math.abs(radius) <= G_EPS
    }
  }

  function gRayLineIntersection(p, d, q, v) {
    const den = gCross(d, v);
    if (Math.abs(den) < G_EPS) return null;
    const qp = {
        x: q.x - p.x,
        y: q.y - p.y
      },
      t = gCross(qp, v) / den,
      s = gCross(qp, d) / den;
    return {
      t,
      s,
      p: {
        x: p.x + d.x * t,
        y: p.y + d.y * t
      }
    }
  }

  /** @returns {any} */
  function gChamferPair(i, j, pick1, pick2, opt) {
    const a = S.objects[i],
      b = S.objects[j];
    if (!a || !b || a.type !== 'line' || b.type !== 'line' || R.isObjectLocked(a) || R.isObjectLocked(b)) return {
      ok: false,
      error: 'select two editable line objects'
    };
    const q = lineInt(a.a, a.b, b.a, b.b, false, false);
    if (!q) return {
      ok: false,
      error: 'lines are parallel or have no finite corner'
    };
    const A = gLineSide(a, q, pick1),
      B = gLineSide(b, q, pick2);
    if (!A || !B) return {
      ok: false,
      error: 'invalid selected line side'
    };
    const d1 = gClamp(Math.abs(opt.distance1 || 0), 0, A.available * .98);
    let pa = {
        x: q.x + A.u.x * d1,
        y: q.y + A.u.y * d1
      },
      pb, used2 = 0;
    if (opt.method === 'ANGLE' && d1 > G_EPS) {
      const toward = {
          x: -A.u.x,
          y: -A.u.y
        },
        ang = Math.abs(Number(opt.angle) || 0) * Math.PI / 180,
        cands = [];
      for (const sgn of [1, -1]) {
        const ray = gRot(toward, sgn * ang),
          z = gRayLineIntersection(pa, ray, q, B.u);
        if (z && z.t >= -G_EPS && z.s >= -G_EPS) cands.push(z)
      }
      const z = cands.sort((x, y) => x.t - y.t)[0];
      if (z) {
        used2 = gClamp(z.s, 0, B.available * .98);
        pb = {
          x: q.x + B.u.x * used2,
          y: q.y + B.u.y * used2
        }
      }
    }
    if (!pb) {
      used2 = gClamp(Math.abs(opt.distance2 || 0), 0, B.available * .98);
      pb = {
        x: q.x + B.u.x * used2,
        y: q.y + B.u.y * used2
      }
    }
    historyPrepare('CHAMFER');
    gSetLineEnd(a, A.trimKey, pa);
    gSetLineEnd(b, B.trimKey, pb);
    let made = -1;
    if (dist(pa, pb) > G_EPS) {
      S.objects.push(gStyle({
        type: 'line',
        a: pa,
        b: pb,
        chamferOptions: {
          method: opt.method,
          distance1: d1,
          distance2: used2,
          angle: opt.angle
        }
      }));
      made = S.objects.length - 1
    }
    R.historyCommit();
    S.selected.clear();
    if (made >= 0) S.selected.add(made);
    else {
      S.selected.add(i);
      S.selected.add(j)
    };
    R.draw();
    return {
      ok: true,
      index: made,
      intersection: q,
      distance1: d1,
      distance2: used2,
      zero: dist(pa, pb) <= G_EPS
    }
  }
  R.filletAtPoint = function (p) {
    if (S.filletFirst === null) {
      const i = hit(p);
      if (i > -1 && S.objects[i]?.type === 'line' && !R.isObjectLocked(S.objects[i])) {
        S.filletFirst = i;
        geo.fillet.firstPick = gPt(p);
        S.selected.clear();
        S.selected.add(i);
        R.draw();
        log('FILLET: select second line or [Radius / Zero / Multiple]')
      } else log('FILLET: select first editable line');
      return
    }
    const j = hit(p),
      i = Number(S.filletFirst);
    if (j < 0 || j === i || S.objects[j]?.type !== 'line') {
      log('FILLET: select a different second line');
      return
    }
    const r = gFilletPair(i, j, geo.fillet.firstPick, p, geo.fillet.radius);
    if (!r.ok) {
      log('FILLET: ' + r.error);
      return
    }
    S.filletRadius = geo.fillet.radius;
    S.filletFirst = null;
    geo.fillet.firstPick = null;
    geo.stats.fillet++;
    log(`FILLET ${r.zero?'Zero':`radius ${r.radius.toFixed(4)}`} complete${geo.fillet.multiple?' · select next pair':''}`);
    if (r.zero && !geo.fillet.multiple) R.v31EndCommand('FILLET Zero complete')
  };
  R.chamferAtPoint = function (p) {
    if (S.chamferFirst === null) {
      const i = hit(p);
      if (i > -1 && S.objects[i]?.type === 'line' && !R.isObjectLocked(S.objects[i])) {
        S.chamferFirst = i;
        geo.chamfer.firstPick = gPt(p);
        S.selected.clear();
        S.selected.add(i);
        R.draw();
        log('CHAMFER: select second line or [Distance / Angle / Zero / Multiple]')
      } else log('CHAMFER: select first editable line');
      return
    }
    const j = hit(p),
      i = Number(S.chamferFirst);
    if (j < 0 || j === i || S.objects[j]?.type !== 'line') {
      log('CHAMFER: select a different second line');
      return
    }
    const r = gChamferPair(i, j, geo.chamfer.firstPick, p, geo.chamfer);
    if (!r.ok) {
      log('CHAMFER: ' + r.error);
      return
    }
    S.chamferDistance = geo.chamfer.distance1;
    S.chamferFirst = null;
    geo.chamfer.firstPick = null;
    geo.stats.chamfer++;
    log(`CHAMFER ${r.zero?'Zero':geo.chamfer.method+' '+r.distance1.toFixed(4)+','+r.distance2.toFixed(4)} complete${geo.chamfer.multiple?' · select next pair':''}`);
    if (r.zero && !geo.chamfer.multiple) R.v31EndCommand('CHAMFER Zero complete')
  };

  function gFilletOption(code) {
    const u = String(code || '').toUpperCase();
    if (['R', 'RADIUS'].includes(u)) {
      geo.fillet.awaiting = 'RADIUS';
      log('FILLET Radius: enter radius');
      return true
    }
    if (['Z', 'ZERO'].includes(u)) {
      geo.fillet.radius = 0;
      S.filletRadius = 0;
      geo.fillet.awaiting = null;
      log('FILLET Radius set to 0');
      return true
    }
    if (['M', 'MULTIPLE'].includes(u)) {
      geo.fillet.multiple = !geo.fillet.multiple;
      S.v31MultipleCommand = geo.fillet.multiple ? 'FILLET' : null;
      log('FILLET Multiple ' + (geo.fillet.multiple ? 'On' : 'Off'));
      return true
    }
    return false
  }

  function gChamferOption(code) {
    const u = String(code || '').toUpperCase();
    if (['D', 'DISTANCE'].includes(u)) {
      geo.chamfer.method = 'DISTANCE';
      geo.chamfer.awaiting = 'DIST1';
      log('CHAMFER Distance: enter first distance');
      return true
    }
    if (['A', 'ANGLE'].includes(u)) {
      geo.chamfer.method = 'ANGLE';
      geo.chamfer.awaiting = 'ANGLE_DIST';
      log('CHAMFER Angle: enter distance on first line');
      return true
    }
    if (['Z', 'ZERO'].includes(u)) {
      geo.chamfer.method = 'DISTANCE';
      geo.chamfer.distance1 = geo.chamfer.distance2 = 0;
      S.chamferDistance = 0;
      geo.chamfer.awaiting = null;
      log('CHAMFER distances set to 0');
      return true
    }
    if (['M', 'MULTIPLE'].includes(u)) {
      geo.chamfer.multiple = !geo.chamfer.multiple;
      S.v31MultipleCommand = geo.chamfer.multiple ? 'CHAMFER' : null;
      log('CHAMFER Multiple ' + (geo.chamfer.multiple ? 'On' : 'Off'));
      return true
    }
    return false
  }

  function gModifyNumeric(n) {
    if (S.mode === 'FILLET' && geo.fillet.awaiting === 'RADIUS') {
      geo.fillet.radius = Math.abs(n);
      S.filletRadius = geo.fillet.radius;
      geo.fillet.awaiting = null;
      log(`FILLET Radius ${geo.fillet.radius}`);
      return true
    }
    if (S.mode === 'CHAMFER') switch (geo.chamfer.awaiting) {
      case 'DIST1':
        geo.chamfer.distance1 = Math.abs(n);
        geo.chamfer.awaiting = 'DIST2';
        log('CHAMFER Distance: enter second distance');
        return true;
      case 'DIST2':
        geo.chamfer.distance2 = Math.abs(n);
        S.chamferDistance = geo.chamfer.distance1;
        geo.chamfer.awaiting = null;
        log(`CHAMFER distances ${geo.chamfer.distance1}, ${geo.chamfer.distance2}`);
        return true;
      case 'ANGLE_DIST':
        geo.chamfer.distance1 = Math.abs(n);
        geo.chamfer.awaiting = 'ANGLE_VALUE';
        log('CHAMFER Angle: enter angle in degrees');
        return true;
      case 'ANGLE_VALUE':
        if (!(Math.abs(n) > G_EPS && Math.abs(n) < 180)) {
          log('CHAMFER Angle: use an angle between 0 and 180 degrees');
          return true
        }
        geo.chamfer.angle = Math.abs(n);
        geo.chamfer.awaiting = null;
        log(`CHAMFER angle method ${geo.chamfer.distance1}, ${geo.chamfer.angle}°`);
        return true;
    }
    return false
  }

  /* ---------- Input, pointer and prompt integration ---------- */
  const gPointBaseOld = R.v31PointBase;
  R.v31PointBase = function () {
    if (S.mode === 'ARC' && geo.arc.method !== '3P' && geo.arc.points.length) return gPt(geo.arc.points[geo.arc.points.length - 1]);
    return gPointBaseOld()
  };
  const gInputBase = R.v31RunCommandInput;
  R.v31RunCommandInput = function (raw) {
    const text = String(raw || '').trim(),
      u = text.toUpperCase(),
      n = gNum(text);
    if (S.mode === 'ARC' && geo.arc.method !== '3P') {
      if (n !== null && geo.arc.awaiting) return gArcNumeric(n);
      if (gArcOption(u)) return true
    }
    if (S.mode === 'ARC' && geo.arc.method === '3P' && gArcOption(u)) return true;
    if (S.mode === 'RECT') {
      if (n !== null && geo.rect.awaiting && gRectNumeric(n)) return true;
      if (gRectOption(u)) return true
    }
    if (S.mode === 'FILLET') {
      if (n !== null && gModifyNumeric(n)) return true;
      if (gFilletOption(u)) return true
    }
    if (S.mode === 'CHAMFER') {
      if (n !== null && gModifyNumeric(n)) return true;
      if (gChamferOption(u)) return true
    }
    return gInputBase(raw)
  };

  wrap.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    if (S.mode === 'ARC' && geo.arc.method !== '3P') {
      R.cursor(e);
      const p = gPt(mouse.w);
      e.preventDefault();
      e.stopImmediatePropagation();
      gArcPoint(p);
      return
    }
    if (S.mode === 'RECT' && S.basePoint && (geo.rect.fillet > G_EPS || geo.rect.chamfer1 > G_EPS || geo.rect.chamfer2 > G_EPS || geo.rect.width > G_EPS)) {
      R.cursor(e);
      const p = gPt(mouse.w);
      e.preventDefault();
      e.stopImmediatePropagation();
      gRectComplete(gPt(S.basePoint), p, 'Rectangle Options');
      return
    }
  }, true);

  const gPromptBase = R.v31ModePrompt;
  R.v31ModePrompt = function () {
    if (S.mode === 'ARC' && geo.arc.method !== '3P') {
      if (geo.arc.awaiting === 'ANGLE' || geo.arc.awaiting === 'START_END_ANGLE') return 'ARC 輸入夾角（度）';
      if (geo.arc.awaiting === 'CHORD') return 'ARC 輸入弦長';
      const p = geo.arc.points.length,
        m = geo.arc.method;
      if (!p) return `ARC ${m} 指定第一點`;
      if (p === 1) return `ARC ${m} 指定第二點`;
      return `ARC ${m} 指定終點或輸入選項`
    }
    if (S.mode === 'RECT' && geo.rect.awaiting) {
      const map = {
        CHAMFER1: 'RECT 輸入第一倒角距離',
        CHAMFER2: 'RECT 輸入第二倒角距離',
        FILLET: 'RECT 輸入圓角半徑',
        WIDTH: 'RECT 輸入寬度',
        DIM_WIDTH: 'RECT 輸入尺寸寬度',
        DIM_HEIGHT: 'RECT 輸入尺寸高度',
        AREA_VALUE: 'RECT 輸入面積',
        AREA_WIDTH: 'RECT 輸入寬度以計算高度'
      };
      return map[geo.rect.awaiting] || gPromptBase()
    }
    if (S.mode === 'FILLET' && geo.fillet.awaiting) return 'FILLET 輸入圓角半徑';
    if (S.mode === 'CHAMFER' && geo.chamfer.awaiting) {
      const map = {
        DIST1: 'CHAMFER 輸入第一距離',
        DIST2: 'CHAMFER 輸入第二距離',
        ANGLE_DIST: 'CHAMFER 輸入第一線距離',
        ANGLE_VALUE: 'CHAMFER 輸入角度'
      };
      return map[geo.chamfer.awaiting] || gPromptBase()
    }
    return gPromptBase()
  };

  const gContextBase = R.v31ContextItems;
  R.v31ContextItems = function () {
    const a = gContextBase(),
      at = Math.max(0, a.length - 2),
      items = [];
    if (S.mode === 'ARC') {
      if (!geo.arc.points.length) {
        items.push({
          label: '中心－起點－終點',
          hint: 'C',
          action: () => R.v31RunCommandInput('C')
        }, {
          label: '起點－中心－終點',
          hint: 'SCE',
          action: () => R.v31RunCommandInput('SCE')
        }, {
          label: '起點－中心－角度',
          hint: 'SCA',
          action: () => R.v31RunCommandInput('SCA')
        }, {
          label: '起點－終點－角度',
          hint: 'SEA',
          action: () => R.v31RunCommandInput('SEA')
        })
      }
      if (geo.arc.points.length >= 2 && ['CENTER_START_END', 'START_CENTER_END'].includes(geo.arc.method)) items.push({
        label: '夾角 Angle',
        hint: 'A',
        action: () => R.v31RunCommandInput('A')
      }, {
        label: '弦長 Chord',
        hint: 'L',
        action: () => R.v31RunCommandInput('L')
      })
    }
    if (S.mode === 'RECT') items.push({
      label: `倒角 Chamfer ${geo.rect.chamfer1},${geo.rect.chamfer2}`,
      hint: 'C',
      action: () => R.v31RunCommandInput('C')
    }, {
      label: `圓角 Fillet ${geo.rect.fillet}`,
      hint: 'F',
      action: () => R.v31RunCommandInput('F')
    }, {
      label: `寬度 Width ${geo.rect.width}`,
      hint: 'W',
      action: () => R.v31RunCommandInput('W')
    }, {
      label: '尺寸 Dimensions',
      hint: 'D',
      action: () => R.v31RunCommandInput('D')
    }, {
      label: '面積 Area',
      hint: 'A',
      action: () => R.v31RunCommandInput('A')
    });
    if (S.mode === 'FILLET') items.push({
      label: `半徑 Radius ${geo.fillet.radius}`,
      hint: 'R',
      action: () => R.v31RunCommandInput('R')
    }, {
      label: '半徑歸零 Zero',
      hint: 'Z',
      action: () => R.v31RunCommandInput('Z')
    }, {
      label: '連續 Multiple',
      hint: 'M',
      checked: geo.fillet.multiple,
      action: () => R.v31RunCommandInput('M')
    });
    if (S.mode === 'CHAMFER') items.push({
      label: `距離 Distance ${geo.chamfer.distance1},${geo.chamfer.distance2}`,
      hint: 'D',
      action: () => R.v31RunCommandInput('D')
    }, {
      label: `角度 Angle ${geo.chamfer.angle}°`,
      hint: 'A',
      action: () => R.v31RunCommandInput('A')
    }, {
      label: '距離歸零 Zero',
      hint: 'Z',
      action: () => R.v31RunCommandInput('Z')
    }, {
      label: '連續 Multiple',
      hint: 'M',
      checked: geo.chamfer.multiple,
      action: () => R.v31RunCommandInput('M')
    });
    if (items.length) a.splice(at, 0, ...items, '-');
    return a
  };

  /* Direct command forms, without changing the existing aliases. */
  __iCADRegisterCommandModule('gCmdBase', function (raw) {
    const text = String(raw || '').trim(),
      p = text.split(/\s+/),
      h = String(p[0] || '').toUpperCase(),
      alias = {
        A: 'ARC',
        REC: 'RECT',
        RECTANGLE: 'RECT',
        F: 'FILLET',
        CHA: 'CHAMFER'
      } [h] || h,
      args = p.slice(1);
    if (['ARC', 'RECT', 'FILLET', 'CHAMFER'].includes(alias) && args.length) {
      R.setMode(alias);
      const first = String(args[0]).toUpperCase();
      if (alias === 'ARC') {
        gArcOption(first);
        if (args[1] !== undefined && gNum(args[1]) !== null) gArcNumeric(Number(args[1]));
        return
      }
      if (alias === 'RECT') {
        gRectOption(first);
        for (const x of args.slice(1)) {
          const n = gNum(x);
          if (n !== null) gRectNumeric(n)
        }
        return
      }
      if (alias === 'FILLET') {
        gFilletOption(first);
        if (args[1] !== undefined && gNum(args[1]) !== null) gModifyNumeric(Number(args[1]));
        return
      }
      if (alias === 'CHAMFER') {
        gChamferOption(first);
        for (const x of args.slice(1)) {
          const n = gNum(x);
          if (n !== null) gModifyNumeric(Number(x))
        }
        return
      }
    }
    if (['GEOMETRYOPTIONSQA', 'GEOMOPTIONSQA', 'GO1QA'].includes(alias)) {
      const r = gRunQa();
      showHelpPanel('iCAD 3.1 Professional Geometry Options QA', [{
        heading: 'Result',
        lines: [`Status: ${r.status}`, `Passed: ${r.passed}/${r.total}`, `Page errors are checked by the external runtime suite.`]
      }, {
        heading: 'Cases',
        lines: r.cases.map(x => `${x.pass?'PASS':'FAIL'} · ${x.name}`)
      }, {
        heading: 'Scope',
        lines: ['ARC: 3-point retained; Center/Start/End, Angle and Chord workflows added.', 'RECT: Chamfer, Fillet, Width, Dimensions and Area workflows added.', 'FILLET/CHAMFER: exact line-pair Radius/Distance/Angle/Zero/Multiple subset.', 'Complex curve and whole-polyline filleting remain documented Practical Subset limits.']
      }]);
      return
    }
    return __ICAD_CMD_PASS;
  });

  /* ---------- DXF constant-width preservation ---------- */
  R.v300DxfPolyline = function (pts, o, closed = false) {
    let s = '0\nLWPOLYLINE\n8\n' + R.dxfLayer(o) + '\n90\n' + pts.length + '\n70\n' + (closed ? 1 : 0) + '\n';
    const pw = Number(o?.polyWidth) || 0;
    if (pw > 0) s += '43\n' + pw + '\n';
    for (const p of pts) s += `10\n${p.x}\n20\n${-p.y}\n`;
    return s
  };
  const gDxfEntityBase = R.v300DxfEntity;
  R.v300DxfEntity = function (type, pairs, vertices = []) {
    const o = gDxfEntityBase(type, pairs, vertices);
    if (o && ['LWPOLYLINE', 'POLYLINE'].includes(String(type).toUpperCase())) {
      const w = Math.abs(dxfNum(G.v300DxfGet(pairs, 43, G.v300DxfGet(pairs, 40, '0'))));
      if (w > 0) {
        o.polyWidth = w;
        o.lw = Math.max(Number(o.lw) || 1, w);
        geo.stats.dxfWidthRoundTrips++
      }
    }
    return o
  };

  /* ---------- Built-in probe (restores all drawing state) ---------- */
  function gSave() {
    return {
      state: R.historyState(),
      u: S.undoStack.slice(),
      r: S.redoStack.slice(),
      p: S.historyPending,
      mode: S.mode,
      filletRadius: S.filletRadius,
      chamferDistance: S.chamferDistance,
      geo: cloneObj(geo),
      multiple: S.v31MultipleCommand
    }
  }

  function gRestore(q) {
    S.historyPending = null;
    R.restoreHistoryState(q.state);
    S.undoStack = q.u;
    S.redoStack = q.r;
    S.historyPending = q.p;
    S.filletRadius = q.filletRadius;
    S.chamferDistance = q.chamferDistance;
    Object.assign(geo.arc, q.geo.arc);
    Object.assign(geo.rect, q.geo.rect);
    Object.assign(geo.fillet, q.geo.fillet);
    Object.assign(geo.chamfer, q.geo.chamfer);
    Object.assign(geo.stats, q.geo.stats);
    S.v31MultipleCommand = q.multiple;
    R.setMode('SELECT');
    R.draw()
  }

  function gRunQa() {
    const q = gSave(),
      cases = [],
      add = (name, pass, details = {}) => cases.push({
        name,
        pass: !!pass,
        details
      });
    try {
      let o = gArcObject({
        x: 0,
        y: 0
      }, 10, 0, Math.PI / 2, 'CENTER_START_ANGLE');
      add('ARC center/start/angle creates exact 90° arc', !!o && Math.abs(arcData(o).r - 10) < 1e-6 && Math.abs(o.b.x) < 1e-6 && Math.abs(o.b.y - 10) < 1e-6);
      const chord = 10,
        theta = 2 * Math.asin(chord / 20);
      o = gArcObject({
        x: 0,
        y: 0
      }, 10, 0, theta, 'CENTER_START_CHORD');
      add('ARC chord length resolves included angle', !!o && Math.abs(dist(o.a, o.b) - 10) < 1e-6, {
        chord: dist(o.a, o.b)
      });
      o = gArcFromStartEndAngle({
        x: 0,
        y: 0
      }, {
        x: 10,
        y: 0
      }, 90);
      add('ARC start/end/angle resolves a valid circle', !!o && Math.abs(arcData(o).r - Math.sqrt(50)) < 1e-5);
      Object.assign(geo.rect, {
        chamfer1: 2,
        chamfer2: 3,
        fillet: 0,
        width: 0
      });
      o = gRectObject({
        x: 0,
        y: 0
      }, {
        x: 20,
        y: 10
      });
      add('RECT chamfer produces closed editable polyline', o?.type === 'pline' && o.closed && o.pts.length === 9 && Math.abs(R.bbox(o).maxx - 20) < 1e-6);
      Object.assign(geo.rect, {
        chamfer1: 0,
        chamfer2: 0,
        fillet: 2,
        width: 0
      });
      o = gRectObject({
        x: 0,
        y: 0
      }, {
        x: 20,
        y: 10
      });
      add('RECT fillet produces rounded closed editable polyline', o?.type === 'pline' && o.closed && o.pts.length >= 17 && Math.abs(R.bbox(o).maxy - 10) < 1e-6, {
        points: o?.pts?.length
      });
      Object.assign(geo.rect, {
        chamfer1: 0,
        chamfer2: 0,
        fillet: 0,
        width: 2.5
      });
      o = gRectObject({
        x: 0,
        y: 0
      }, {
        x: 20,
        y: 10
      });
      const txt = R.v300DxfPolyline([{
          x: 0,
          y: 0
        }, {
          x: 20,
          y: 0
        }, {
          x: 20,
          y: 10
        }, {
          x: 0,
          y: 10
        }], o, true),
        parsed = R.v300ParseDxf('0\nSECTION\n2\nENTITIES\n' + txt + '0\nENDSEC\n0\nEOF\n');
      add('RECT Width survives DXF LWPOLYLINE round-trip', /\n43\n2\.5\n/.test(txt) && Math.abs(parsed.entities[0]?.polyWidth - 2.5) < 1e-6, {
        width: parsed.entities[0]?.polyWidth
      });
      S.objects = [gStyle({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 20,
          y: 0
        }
      }), gStyle({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 0,
          y: 20
        }
      })];
      S.historyPending = null;
      let r = gFilletPair(0, 1, {
        x: 15,
        y: 0
      }, {
        x: 0,
        y: 15
      }, 5);
      add('FILLET Radius creates tangent arc and trims both lines', r.ok && S.objects.length === 3 && S.objects[2].type === 'arc' && Math.abs(r.radius - 5) < 1e-6, {
        radius: r.radius
      });
      S.objects = [gStyle({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 20,
          y: 0
        }
      }), gStyle({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 0,
          y: 20
        }
      })];
      S.historyPending = null;
      r = gFilletPair(0, 1, {
        x: 15,
        y: 0
      }, {
        x: 0,
        y: 15
      }, 0);
      add('FILLET Zero joins lines without creating an arc', r.ok && S.objects.length === 2 && dist(S.objects[0].a, S.objects[1].a) < 1e-6);
      S.objects = [gStyle({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 20,
          y: 0
        }
      }), gStyle({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 0,
          y: 20
        }
      })];
      S.historyPending = null;
      r = gChamferPair(0, 1, {
        x: 15,
        y: 0
      }, {
        x: 0,
        y: 15
      }, {
        method: 'DISTANCE',
        distance1: 4,
        distance2: 6,
        angle: 45
      });
      add('CHAMFER Distance supports two unequal distances', r.ok && S.objects.length === 3 && Math.abs(r.distance1 - 4) < 1e-6 && Math.abs(r.distance2 - 6) < 1e-6, r);
      S.objects = [gStyle({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 20,
          y: 0
        }
      }), gStyle({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 0,
          y: 20
        }
      })];
      S.historyPending = null;
      r = gChamferPair(0, 1, {
        x: 15,
        y: 0
      }, {
        x: 0,
        y: 15
      }, {
        method: 'ANGLE',
        distance1: 5,
        distance2: 5,
        angle: 45
      });
      add('CHAMFER Angle intersects the second selected line', r.ok && S.objects.length === 3 && Math.abs(r.distance2 - 5) < 1e-5, r);
      S.objects = [];
      S.undoStack = [];
      S.redoStack = [];
      S.historyPending = null;
      Object.assign(geo.rect, {
        chamfer1: 2,
        chamfer2: 2,
        fillet: 0,
        width: 0
      });
      historyPrepare('QA Rect');
      S.objects.push(gRectObject({
        x: 0,
        y: 0
      }, {
        x: 20,
        y: 10
      }));
      R.historyCommit();
      R.cadUndo();
      const undid = S.objects.length === 0;
      R.cadRedo();
      add('Geometry option creation participates in Undo / Redo', undid && S.objects.length === 1, {
        undo: undid,
        redo: S.objects.length
      });
      const payload = JSON.stringify(R.drawingPayload());
      S.objects = [];
      R.loadDraftJSONText(payload);
      add('Native SAVE / OPEN preserves option geometry metadata', S.objects.length === 1 && S.objects[0].rectOptions?.chamfer?.[0] === 2, S.objects[0]?.rectOptions || {});
      const dxf = R.v300ParseDxf(R.v300DxfExportString());
      add('Option geometry exports to supported DXF entities', dxf.entities.length >= 1 && dxf.warnings.length === 0, {
        entities: dxf.entities.length,
        warnings: dxf.warnings
      });
    } catch (e) {
      add('Probe execution', false, {
        error: e.message,
        stack: e.stack
      })
    } finally {
      gRestore(q)
    }
    return {
      version: ICAD_GEOMETRY_OPTIONS_VERSION,
      status: cases.every(x => x.pass) ? 'PASS' : 'FAIL',
      passed: cases.filter(x => x.pass).length,
      total: cases.length,
      cases,
      timestamp: new Date().toISOString()
    }
  }

  /* ========================================================================
     iCAD 3.1 M1 | Modify Safety & Curve Trim
     Incremental layer: OFFSET safety, sampled curve TRIM/EXTEND, parameter guards.
     ======================================================================== */
  const ICAD_M1_VERSION = 'iCAD 3.1 M1 Modify Safety & Curve Trim';
  const m1Stats = {
    offsetRejected: 0,
    curveTrimmed: 0,
    curveExtended: 0,
    parameterRejected: 0
  };

  function m1CorePoints(o) {
    if (!o) return null;
    if (o.type === 'rect') return [cloneObj(o.a), {
      x: o.b.x,
      y: o.a.y
    }, cloneObj(o.b), {
      x: o.a.x,
      y: o.b.y
    }];
    if ((o.type === 'pline' || o.type === 'polygon') && Array.isArray(o.pts)) {
      const pts = o.pts.map(cloneObj);
      if (pts.length > 1 && dist(pts[0], pts[pts.length - 1]) <= geometryTolerance * 10) pts.pop();
      return pts
    }
    return null
  }

  function m1SignedAreaPoints(pts) {
    let s = 0;
    if (!pts || pts.length < 3) return 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length];
      s += a.x * b.y - b.x * a.y
    }
    return s / 2
  }

  function m1SelfIntersections(pts, closed = true) {
    if (!pts || pts.length < 4) return 0;
    const n = pts.length,
      c = [];
    for (let i = 0; i < n - (closed ? 0 : 1); i++) c.push({
      a: pts[i],
      b: pts[(i + 1) % n],
      i
    });
    let found = 0;
    for (let i = 0; i < c.length; i++)
      for (let j = i + 1; j < c.length; j++) {
        if (j === i + 1 || (closed && i === 0 && j === c.length - 1)) continue;
        const q = lineInt(c[i].a, c[i].b, c[j].a, c[j].b, true, true);
        if (q && dist(q, c[i].a) > geometryTolerance && dist(q, c[i].b) > geometryTolerance && dist(q, c[j].a) > geometryTolerance && dist(q, c[j].b) > geometryTolerance) found++
      }
    return found
  }

  function m1NearestSourceSide(pts, p) {
    let best = null;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length],
        vx = b.x - a.x,
        vy = b.y - a.y,
        len = Math.hypot(vx, vy) || 1,
        nx = -vy / len,
        ny = vx / len,
        signed = (p.x - a.x) * nx + (p.y - a.y) * ny,
        d = pointSegDist(p, a, b);
      if (!best || d < best.d) best = {
        i,
        d,
        signed,
        nx,
        ny,
        a,
        b
      }
    }
    return best
  }

  function m1PolylineOffsetInvalid(source, result, through) {
    const sp = m1CorePoints(source),
      rp = m1CorePoints(result);
    if (!sp || !rp || sp.length < 3 || rp.length < 3) return null;
    const sa = m1SignedAreaPoints(sp),
      ra = m1SignedAreaPoints(rp),
      side = m1NearestSourceSide(sp, through),
      inward = !!side && Math.sign(sa || 1) * Math.sign(side.signed || 1) > 0;
    if (Math.abs(ra) <= geometryTolerance * geometryTolerance * 10) return 'resulting closed offset collapsed to zero area';
    if (Math.sign(sa) !== Math.sign(ra)) return 'resulting closed offset inverted orientation';
    if (m1SelfIntersections(rp, true) > 0) return 'resulting closed offset self-intersects';
    if (inward && Math.abs(ra) >= Math.abs(sa) - geometryTolerance) return 'inward offset did not reduce the enclosed area';
    if (sp.length === rp.length) {
      for (let i = 0; i < rp.length; i++) {
        const si = (i + 1) % sp.length,
          sv = {
            x: sp[(si + 1) % sp.length].x - sp[si].x,
            y: sp[(si + 1) % sp.length].y - sp[si].y
          },
          rv = {
            x: rp[(i + 1) % rp.length].x - rp[i].x,
            y: rp[(i + 1) % rp.length].y - rp[i].y
          };
        if (sv.x * rv.x + sv.y * rv.y <= geometryTolerance) return 'offset distance collapses or reverses one or more polygon edges'
      }
    }
    return null
  }

  function m1NearZeroOffset(o, through) {
    if (!S.offsetThrough) return !(Number(S.offsetDistance) > geometryTolerance);
    try {
      const q = v240ProjectToObject(through, o);
      return !!q && q.d <= Math.max(geometryTolerance * 10, 1e-6)
    } catch (_e) {
      return false
    }
  }
  const m1OffsetObjBase = R.offsetObj;
  R.offsetObj = function (o, through) {
    if (m1NearZeroOffset(o, through)) {
      m1Stats.offsetRejected++;
      log('OFFSET rejected: distance must be greater than zero');
      return null
    }
    const r = m1OffsetObjBase(o, through);
    if (!r) return r;
    const sourceClosed = (o?.type === 'rect') || ((o?.type === 'pline' || o?.type === 'polygon') && (o.closed || ((o.pts || []).length > 2 && dist(o.pts[0], o.pts[o.pts.length - 1]) <= geometryTolerance * 10)));
    if (sourceClosed && r.type === 'pline') {
      const reason = m1PolylineOffsetInvalid(o, r, through);
      if (reason) {
        m1Stats.offsetRejected++;
        log('OFFSET rejected: ' + reason);
        return null
      }
    }
    return r
  };

  /* Sampled ellipse/spline boundaries replace the former control-polygon fallback. */
  const m1BoundaryHitsBase = R.boundaryHits;
  R.boundaryHits = function (seg, bo, bi, allowTargetExtend = false) {
    const t = String(bo?.type || '').toLowerCase();
    if (['ellipse', 'ellipsearc', 'spline'].includes(t)) {
      const pts = v240CurveSamples(bo) || [],
        found = [];
      for (let k = 1; k < pts.length; k++) {
        const q = lineInt(seg.a, seg.b, pts[k - 1], pts[k], !allowTargetExtend, true);
        if (q) found.push({
          pt: {
            x: q.x,
            y: q.y
          },
          t: q.t,
          boundary: bi,
          curveParam: (k - 1) + q.u,
          approximate: true
        })
      }
      return found.filter((h, i, a) => a.findIndex(x => Math.abs(x.t - h.t) < 1e-7 && dist(x.pt, h.pt) < 1e-5) === i)
    }
    return m1BoundaryHitsBase(seg, bo, bi, allowTargetExtend)
  };
  const m1FullCircleHitsBase = R.v313FullCircleBoundaryHits;
  R.v313FullCircleBoundaryHits = function (c, r, boundaries) {
    const pts = m1FullCircleHitsBase(c, r, boundaries);
    for (const bi of boundaries) {
      const bo = S.objects[bi],
        t = String(bo?.type || '').toLowerCase();
      if (!['ellipse', 'ellipsearc', 'spline'].includes(t)) continue;
      const samples = v240CurveSamples(bo) || [];
      for (let k = 1; k < samples.length; k++)
        for (const q of lineCircleIntersections(samples[k - 1], samples[k], c, r, true)) pts.push({
          x: q.x,
          y: q.y
        })
    }
    return pts.filter((p, i, a) => a.findIndex(q => dist(p, q) < Math.max(geometryTolerance * 10, 1e-5)) === i)
  };
  const m1ExtendArcEntityBase = R.v313ExtendArcEntity;
  R.v313ExtendArcEntity = function (i, boundaries, p) {
    const own = !S.historyPending;
    if (own) historyPrepare('EXTEND Arc');
    const ok = m1ExtendArcEntityBase(i, boundaries, p);
    if (own) {
      if (ok) R.historyCommit();
      else S.historyPending = null
    }
    return ok
  };

  function m1CurveSamples(o) {
    const pts = (v240CurveSamples(o) || []).map(cloneObj);
    const closed = o?.type === 'ellipse';
    if (closed && pts.length > 2 && dist(pts[0], pts[pts.length - 1]) > geometryTolerance) pts.push(cloneObj(pts[0]));
    return {
      pts,
      closed
    }
  }

  function m1ProjectParam(pts, p) {
    let best = {
      param: 0,
      d: Infinity,
      pt: pts[0]
    };
    for (let i = 1; i < pts.length; i++) {
      const q = v240NearestOnSegment(p, pts[i - 1], pts[i]);
      if (q.d < best.d) best = {
        param: (i - 1) + q.t,
        d: q.d,
        pt: {
          x: q.x,
          y: q.y
        }
      }
    }
    return best
  }

  function m1CurveBoundaryHits(pts, boundaries, allowExtend = false, endpoint = null) {
    let hits = [];
    for (let i = 1; i < pts.length; i++) {
      const seg = {
        a: pts[i - 1],
        b: pts[i]
      };
      for (const bi of boundaries) {
        for (const q of R.boundaryHits(seg, S.objects[bi], bi, allowExtend)) {
          if (!allowExtend && (q.t < -1e-7 || q.t > 1 + 1e-7)) continue;
          hits.push({
            param: (i - 1) + q.t,
            pt: cloneObj(q.pt),
            boundary: bi
          })
        }
      }
    }
    hits.sort((a, b) => a.param - b.param);
    return hits.filter((h, i, a) => !i || Math.abs(h.param - a[i - 1].param) > 1e-5 || dist(h.pt, a[i - 1].pt) > 1e-4)
  }

  function m1SampleAt(pts, param, closed = false) {
    const n = pts.length - 1;
    if (closed) {
      param = ((param % n) + n) % n
    }
    const i = Math.max(0, Math.min(n - 1, Math.floor(param))),
      t = Math.max(0, Math.min(1, param - i));
    return {
      x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
      y: pts[i].y + (pts[i + 1].y - pts[i].y) * t
    }
  }

  function m1SliceSamples(pts, start, end, closed = false) {
    const n = pts.length - 1,
      out = [m1SampleAt(pts, start, closed)];
    let k = Math.floor(start) + 1;
    while (k < end - 1e-8) {
      out.push(cloneObj(pts[closed ? ((k % n) + n) % n : k]));
      k++
    }
    out.push(m1SampleAt(pts, end, closed));
    return cleanupPolyline(out, false, Math.max(geometryTolerance, 1e-5))
  }

  function m1ValidOpenPart(pts) {
    return pts && pts.length > 1 && pts.some((p, i) => i && dist(p, pts[i - 1]) > geometryTolerance)
  }

  function m1TrimCurveAtPoint(i, boundaries, p) {
    const source = S.objects[i],
      data = m1CurveSamples(source),
      pts = data.pts,
      n = pts.length - 1;
    if (n < 2) return {
      ok: false,
      error: 'curve sampling failed'
    };
    let hits = m1CurveBoundaryHits(pts, boundaries, false);
    if (!hits.length) return {
      ok: false,
      error: 'no usable curve intersection'
    };
    const pick = m1ProjectParam(pts, p).param,
      parts = [];
    if (data.closed) {
      if (hits.length < 2) return {
        ok: false,
        error: 'closed ellipse trim requires two intersections'
      };
      hits = hits.map(h => ({
        ...h,
        param: ((h.param % n) + n) % n
      })).sort((a, b) => a.param - b.param);
      let left = hits[hits.length - 1],
        right = hits[0],
        found = false;
      for (let k = 0; k < hits.length; k++) {
        let a = hits[k].param,
          b = hits[(k + 1) % hits.length].param,
          pp = pick;
        if (k === hits.length - 1) b += n;
        if (pp < a) pp += n;
        if (pp >= a - 1e-7 && pp <= b + 1e-7) {
          left = hits[k];
          right = hits[(k + 1) % hits.length];
          if (k === hits.length - 1) right = {
            ...right,
            param: right.param + n
          };
          found = true;
          break
        }
      }
      if (!found) return {
        ok: false,
        error: 'selected ellipse interval could not be resolved'
      };
      const keepStart = right.param,
        keepEnd = left.param + (left.param <= right.param ? n : 0),
        keep = m1SliceSamples(pts, keepStart, keepEnd, true);
      if (m1ValidOpenPart(keep)) parts.push(styledEntity(source, {
        type: 'pline',
        pts: keep,
        closed: false,
        approximateTrimOf: source.type
      }))
    } else {
      const usable = hits.filter(h => h.param > geometryTolerance && h.param < n - geometryTolerance);
      if (!usable.length) return {
        ok: false,
        error: 'intersection occurs only at an existing endpoint'
      };
      let left = null,
        right = null;
      for (const h of usable) {
        if (h.param < pick) left = h;
        else if (h.param > pick && !right) right = h
      }
      if (left && right) {
        const a = m1SliceSamples(pts, 0, left.param, false),
          b = m1SliceSamples(pts, right.param, n, false);
        if (m1ValidOpenPart(a)) parts.push(styledEntity(source, {
          type: 'pline',
          pts: a,
          closed: false,
          approximateTrimOf: source.type
        }));
        if (m1ValidOpenPart(b)) parts.push(styledEntity(source, {
          type: 'pline',
          pts: b,
          closed: false,
          approximateTrimOf: source.type
        }))
      } else if (!left && right) {
        const q = m1SliceSamples(pts, right.param, n, false);
        if (m1ValidOpenPart(q)) parts.push(styledEntity(source, {
          type: 'pline',
          pts: q,
          closed: false,
          approximateTrimOf: source.type
        }))
      } else if (left && !right) {
        const q = m1SliceSamples(pts, 0, left.param, false);
        if (m1ValidOpenPart(q)) parts.push(styledEntity(source, {
          type: 'pline',
          pts: q,
          closed: false,
          approximateTrimOf: source.type
        }))
      }
    }
    if (!parts.length) return {
      ok: false,
      error: 'trim would remove the entire curve'
    };
    historyPrepare('TRIM Curve');
    S.objects.splice(i, 1, ...parts);
    R.historyCommit();
    S.selected.clear();
    for (let k = 0; k < parts.length; k++) S.selected.add(i + k);
    m1Stats.curveTrimmed++;
    R.draw();
    log(`TRIM ${source.type}: SAMPLED_FALLBACK removed selected interval; ${parts.length} editable polyline part(s)`);
    return {
      ok: true,
      parts: parts.length,
      type: source.type
    }
  }

  /** @returns {any} */
  function m1ExtendCurveAtPoint(i, boundaries, p) {
    const source = S.objects[i],
      data = m1CurveSamples(source),
      pts = data.pts;
    if (data.closed) return {
      ok: false,
      error: 'closed ellipse has no endpoint to extend'
    };
    if (pts.length < 2) return {
      ok: false,
      error: 'curve sampling failed'
    };
    const atStart = dist(p, pts[0]) <= dist(p, pts[pts.length - 1]),
      seg = atStart ? {
        a: pts[1],
        b: pts[0]
      } : {
        a: pts[pts.length - 2],
        b: pts[pts.length - 1]
      },
      hits = [];
    for (const bi of boundaries)
      for (const q of R.boundaryHits(seg, S.objects[bi], bi, true))
        if (q.t > 1 + 1e-6) hits.push(q);
    const unique = hits.sort((a, b) => dist(a.pt, seg.b) - dist(b.pt, seg.b)).filter((h, k, a) => !k || dist(h.pt, a[k - 1].pt) > 1e-5);
    if (!unique.length) return {
      ok: false,
      error: 'no outward curve extension found'
    };
    const out = pts.map(cloneObj);
    if (atStart) out[0] = cloneObj(unique[0].pt);
    else out[out.length - 1] = cloneObj(unique[0].pt);
    historyPrepare('EXTEND Curve');
    S.objects.splice(i, 1, styledEntity(source, {
      type: 'pline',
      pts: cleanupPolyline(out, false, Math.max(geometryTolerance, 1e-5)),
      closed: false,
      approximateExtendOf: source.type
    }));
    R.historyCommit();
    S.selected.clear();
    S.selected.add(i);
    m1Stats.curveExtended++;
    R.draw();
    log(`EXTEND ${source.type}: SAMPLED_FALLBACK endpoint extended to sampled boundary`);
    return {
      ok: true,
      type: source.type,
      endpoint: atStart ? 'start' : 'end',
      point: cloneObj(unique[0].pt)
    }
  }
  /* TRIM / EXTEND legacy M1 sampled command monkey-patches retired in v0.1.
     Canonical Command Interaction Controller owns supported geometry; SPLINE remains unsupported/deferred. */

  /* Reject impossible FILLET/CHAMFER parameters instead of silently changing them. */
  const m1FilletPairBase = gFilletPair;
  // @ts-expect-error TS2630: function-declaration bindings are mutable in JS; this guard wrapper replaces gFilletPair before export, and internal callers resolve the patched binding. (let would change hoisting.)
  gFilletPair = function (i, j, pick1, pick2, radius) {
    const a = S.objects[i],
      b = S.objects[j];
    if (a?.type === 'line' && b?.type === 'line') {
      const q = lineInt(a.a, a.b, b.a, b.b, false, false),
        requested = Math.abs(Number(radius) || 0);
      if (q && requested > G_EPS) {
        const A = gLineSide(a, q, pick1),
          B = gLineSide(b, q, pick2);
        if (A && B) {
          const dot = gClamp(A.u.x * B.u.x + A.u.y * B.u.y, -1, 1),
            theta = Math.acos(dot),
            maxT = Math.min(A.available, B.available) * .98,
            maxRadius = maxT * Math.tan(theta / 2);
          if (Number.isFinite(maxRadius) && requested > maxRadius + G_EPS) {
            m1Stats.parameterRejected++;
            return {
              ok: false,
              guarded: true,
              error: `requested radius ${requested.toFixed(4)} exceeds maximum ${Math.max(0,maxRadius).toFixed(4)} for the selected line lengths`,
              requested,
              maxRadius
            }
          }
        }
      }
    }
    return m1FilletPairBase(i, j, pick1, pick2, radius)
  };
  const m1ChamferPairBase = gChamferPair;
  // @ts-expect-error TS2630: function-declaration bindings are mutable in JS; this guard wrapper replaces gChamferPair before export, and internal callers resolve the patched binding. (let would change hoisting.)
  gChamferPair = function (i, j, pick1, pick2, opt) {
    const a = S.objects[i],
      b = S.objects[j];
    if (a?.type === 'line' && b?.type === 'line') {
      const q = lineInt(a.a, a.b, b.a, b.b, false, false);
      if (q) {
        const A = gLineSide(a, q, pick1),
          B = gLineSide(b, q, pick2);
        if (A && B) {
          const max1 = A.available * .98,
            max2 = B.available * .98,
            req1 = Math.abs(Number(opt.distance1) || 0);
          if (req1 > max1 + G_EPS) {
            m1Stats.parameterRejected++;
            return {
              ok: false,
              guarded: true,
              error: `requested first distance ${req1.toFixed(4)} exceeds maximum ${Math.max(0,max1).toFixed(4)}`,
              requested: req1,
              maxDistance1: max1
            }
          }
          if (opt.method === 'ANGLE' && req1 > G_EPS) {
            const toward = {
                x: -A.u.x,
                y: -A.u.y
              },
              ang = Math.abs(Number(opt.angle) || 0) * Math.PI / 180,
              cands = [];
            for (const sgn of [1, -1]) {
              const ray = gRot(toward, sgn * ang),
                z = gRayLineIntersection({
                  x: q.x + A.u.x * req1,
                  y: q.y + A.u.y * req1
                }, ray, q, B.u);
              if (z && z.t >= -G_EPS && z.s >= -G_EPS) cands.push(z)
            }
            const z = cands.sort((x, y) => x.t - y.t)[0];
            if (!z) return {
              ok: false,
              guarded: true,
              error: 'angle chamfer does not intersect the selected second line'
            };
            if (z.s > max2 + G_EPS) {
              m1Stats.parameterRejected++;
              return {
                ok: false,
                guarded: true,
                error: `angle method requires second distance ${z.s.toFixed(4)}, maximum is ${Math.max(0,max2).toFixed(4)}`,
                requested: z.s,
                maxDistance2: max2
              }
            }
          } else {
            const req2 = Math.abs(Number(opt.distance2) || 0);
            if (req2 > max2 + G_EPS) {
              m1Stats.parameterRejected++;
              return {
                ok: false,
                guarded: true,
                error: `requested second distance ${req2.toFixed(4)} exceeds maximum ${Math.max(0,max2).toFixed(4)}`,
                requested: req2,
                maxDistance2: max2
              }
            }
          }
        }
      }
    }
    return m1ChamferPairBase(i, j, pick1, pick2, opt)
  };

  function m1RunQa() {
    const saved = gSave(),
      cases = [],
      add = (name, pass, details = {}) => cases.push({
        name,
        pass: !!pass,
        details
      });
    try {
      S.offsetThrough = false;
      S.offsetDistance = 0;
      let q = R.offsetObj(R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 20,
          y: 0
        }
      }), {
        x: 0,
        y: 5
      });
      add('OFFSET zero distance is rejected', q === null);
      S.offsetDistance = 15;
      q = R.offsetObj(R.applyDefaults({
        type: 'pline',
        pts: [{
          x: 0,
          y: 0
        }, {
          x: 20,
          y: 0
        }, {
          x: 20,
          y: 20
        }, {
          x: 0,
          y: 20
        }],
        closed: true
      }), {
        x: 10,
        y: 5
      });
      add('Collapsed inward closed-polyline offset is rejected', q === null);
      S.objects = [R.applyDefaults({
        type: 'ellipse',
        c: {
          x: 0,
          y: 0
        },
        rx: 10,
        ry: 5
      }), R.applyDefaults({
        type: 'line',
        a: {
          x: 5,
          y: -20
        },
        b: {
          x: 5,
          y: 20
        }
      })];
      S.undoStack = [];
      S.redoStack = [];
      S.historyPending = null;
      let r = m1TrimCurveAtPoint(0, [1], {
        x: 8,
        y: 3
      });
      add('Ellipse TRIM removes a selected interval', r.ok && S.objects[0].type === 'pline' && !S.objects[0].closed && S.objects[0].pts.length < 145, {
        result: r,
        points: S.objects[0]?.pts?.length
      });
      R.cadUndo();
      add('Ellipse TRIM participates in Undo', S.objects[0]?.type === 'ellipse');
      R.cadRedo();
      S.objects = [R.applyDefaults({
        type: 'spline',
        pts: [{
          x: 0,
          y: 0
        }, {
          x: 10,
          y: 15
        }, {
          x: 20,
          y: 0
        }]
      }), R.applyDefaults({
        type: 'line',
        a: {
          x: 30,
          y: -20
        },
        b: {
          x: 30,
          y: 20
        }
      })];
      S.undoStack = [];
      S.redoStack = [];
      S.historyPending = null;
      r = m1ExtendCurveAtPoint(0, [1], {
        x: 20,
        y: 0
      });
      add('Spline EXTEND produces an editable extended polyline', r.ok && S.objects[0].type === 'pline' && S.objects[0].pts[S.objects[0].pts.length - 1].x > 20, {
        result: r,
        end: S.objects[0]?.pts?.[S.objects[0].pts.length - 1]
      });
      S.objects = [R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 10,
          y: 0
        }
      }), R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 0,
          y: 10
        }
      })];
      S.historyPending = null;
      r = gFilletPair(0, 1, {
        x: 9,
        y: 0
      }, {
        x: 0,
        y: 9
      }, 100);
      add('Oversized FILLET radius is rejected without mutation', !r.ok && r.guarded && S.objects.length === 2 && dist(S.objects[0].a, {
        x: 0,
        y: 0
      }) < G_EPS, r);
      S.objects = [R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 10,
          y: 0
        }
      }), R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 0,
          y: 10
        }
      })];
      S.historyPending = null;
      r = gChamferPair(0, 1, {
        x: 9,
        y: 0
      }, {
        x: 0,
        y: 9
      }, {
        method: 'DISTANCE',
        distance1: 100,
        distance2: 100,
        angle: 45
      });
      add('Oversized CHAMFER distances are rejected without mutation', !r.ok && r.guarded && S.objects.length === 2 && dist(S.objects[0].a, {
        x: 0,
        y: 0
      }) < G_EPS, r);
    } catch (e) {
      add('M1 probe execution', false, {
        error: e.message,
        stack: e.stack
      })
    } finally {
      gRestore(saved)
    }
    return {
      version: ICAD_M1_VERSION,
      status: cases.every(x => x.pass) ? 'PASS' : 'FAIL',
      passed: cases.filter(x => x.pass).length,
      total: cases.length,
      cases,
      stats: cloneObj(m1Stats),
      timestamp: new Date().toISOString()
    }
  }
  __iCADRegisterCommandModule('m1CmdBase', function (raw) {
    const h = String(raw || '').trim().split(/\s+/)[0].toUpperCase();
    if (['M1QA', 'MODIFYSAFETYQA', 'CURVETRIMQA'].includes(h)) {
      const r = m1RunQa();
      showHelpPanel('iCAD 3.1 M1 Modify Safety & Curve Trim QA', [{
        heading: 'Result',
        lines: [`Status: ${r.status}`, `Passed: ${r.passed}/${r.total}`]
      }, {
        heading: 'Cases',
        lines: r.cases.map(x => `${x.pass?'PASS':'FAIL'} · ${x.name}`)
      }, {
        heading: 'Scope',
        lines: ['OFFSET zero/collapse/self-intersection guards', 'Ellipse/Ellipse Arc/Spline sampled TRIM and endpoint EXTEND', 'Ellipse/Spline sampled boundaries for TRIM/EXTEND', 'Oversized FILLET/CHAMFER inputs are rejected with an explicit maximum']
      }]);
      return
    }
    return __ICAD_CMD_PASS;
  });
  window.__iCAD_M1__ = {
    version: ICAD_M1_VERSION,
    stats: m1Stats,
    runQa: m1RunQa,
    trimCurve: m1TrimCurveAtPoint,
    extendCurve: m1ExtendCurveAtPoint
  };

  window.__iCAD_GEOMETRY_OPTIONS__ = {
    version: ICAD_GEOMETRY_OPTIONS_VERSION,
    state: geo,
    runQa: gRunQa,
    arc: {
      setMethod: gArcSetMethod,
      point: gArcPoint,
      fromStartEndAngle: gArcFromStartEndAngle,
      object: gArcObject
    },
    rect: {
      object: gRectObject,
      complete: gRectComplete
    },
    filletPair: gFilletPair,
    chamferPair: gChamferPair
  };
  const title = document.querySelector('.doc-title');
  if (title) title.textContent = 'iCAD 3.1　M1 Modify Safety & Curve Trim｜Selection Core';
  const badge = document.querySelector('.badge');
  if (badge) badge.textContent = '3.1: M1 Modify Safety';
  document.title = 'iCAD 3.1 | M1 Modify Safety & Curve Trim | Selection Core';
  log(ICAD_M1_VERSION + ' ready · safe OFFSET · curve TRIM/EXTEND · parameter guards');
})();
