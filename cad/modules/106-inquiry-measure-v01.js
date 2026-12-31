// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  activeEditObjects,
  activeHit,
  coord,
  mouse,
  polygonArea,
  polylineLength,
  spaceLabel
} from '../platform/core/core.js';

(() => {
  'use strict';
  if (window.__iCAD_INQUIRY_MEASURE_V01__) return;
  const VERSION = 'iCAD Inquiry / Measure v0.1';
  const V = window.__iCAD_CURVE_GEOMETRY_V05__;
  const PA = window.__iCAD_PROPERTIES_ADAPTER_V01__;
  const EPS = Math.max(1e-9, Number(V?.EPS) || 1e-9),
    TAU = Math.PI * 2;
  const COMMANDS = new Set(['DIST', 'ID', 'AREA', 'MEASUREGEOM', 'LIST']);
  const transient = {
    preview: null,
    lastResult: null,
    quick: null
  };

  function n(v) {
    return Number(v)
  }

  function clean(v, eps = EPS * 10) {
    v = Number(v);
    if (!Number.isFinite(v)) return 0;
    return Math.abs(v) < eps ? 0 : v
  }

  function fmt(v, precision = 4) {
    const q = clean(v),
      p = Math.max(0, Math.min(10, Number(precision) || 4));
    return String(Number(q.toFixed(p)))
  }

  function fmtPoint(p) {
    const q = reportPoint(p);
    return `${fmt(q.x)}, ${fmt(q.y)}, ${fmt(q.z||0)}`
  }

  function reportPoint(p) {
    const q = window.__iCAD_DOCUMENT_NAVIGATION_V01__?.worldToUcs?.(p) || p;
    return {
      x: clean(q.x),
      y: clean(q.y),
      z: 0
    }
  }

  function areaPts(pts) {
    const a = (pts || []).filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.y));
    if (a.length < 3) return 0;
    return Math.abs(typeof polygonArea === 'function' ? polygonArea(a) : a.reduce((z, p, i) => {
      const q = a[(i + 1) % a.length];
      return z + p.x * q.y - q.x * p.y
    }, 0) / 2)
  }

  function perimeterPts(pts, close = true) {
    const a = (pts || []).filter(Boolean);
    let L = 0;
    for (let i = 1; i < a.length; i++) L += Math.hypot(a[i].x - a[i - 1].x, a[i].y - a[i - 1].y);
    if (close && a.length > 2 && Math.hypot(a[0].x - a.at(-1).x, a[0].y - a.at(-1).y) > EPS) L += Math.hypot(a[0].x - a.at(-1).x, a[0].y - a.at(-1).y);
    return L
  }

  function arcInfo(o) {
    if (!o) return null;
    if (o.type === 'circle') return {
      c: o.c,
      r: Math.abs(n(o.r) || 0),
      sweep: TAU,
      ccw: true
    };
    if (o.type === 'arc') {
      const q = V?.arcSweepData?.(o);
      return q ? {
        c: q.c,
        r: q.r,
        sweep: q.sweep,
        ccw: q.ccw
      } : null
    }
    return null
  }

  function plineExact(o) {
    const segs = Array.isArray(o?.plineSegments) ? o.plineSegments : null;
    if (!segs?.length) {
      const pts = o?.pts || [];
      return {
        area: areaPts(pts),
        length: typeof polylineLength === 'function' ? polylineLength(pts) : perimeterPts(pts, false),
        perimeter: (o.closed || o.type === 'polygon') ? perimeterPts(pts, true) : perimeterPts(pts, false),
        approx: false
      }
    }
    let signed = 0,
      L = 0;
    let first = null,
      last = null;
    for (const seg of segs) {
      const a = seg.a,
        b = seg.b;
      if (!a || !b) continue;
      if (!first) first = a;
      last = b;
      if (seg.kind === 'ARC') {
        const ao = {
            type: 'arc',
            a: seg.a,
            m: seg.m,
            b: seg.b
          },
          q = V.arcSweepData(ao);
        if (q) {
          const theta = q.ccw ? q.sweep : -q.sweep;
          signed += .5 * (q.c.x * (b.y - a.y) - q.c.y * (b.x - a.x) + q.r * q.r * theta);
          L += q.r * q.sweep;
          continue
        }
      }
      signed += .5 * (a.x * b.y - b.x * a.y);
      L += Math.hypot(b.x - a.x, b.y - a.y)
    }
    if (first && last && Math.hypot(first.x - last.x, first.y - last.y) > EPS) signed += .5 * (last.x * first.y - first.x * last.y);
    const closed = !!o.closed || o.type === 'polygon';
    return {
      area: Math.abs(signed),
      length: L,
      perimeter: L + (closed && first && last && Math.hypot(first.x - last.x, first.y - last.y) > EPS ? Math.hypot(first.x - last.x, first.y - last.y) : 0),
      approx: false
    }
  }

  function hatchMeasure(o) {
    const raw = o?.boundaryLoops || o?.hatchLoops || [];
    const loops = raw.map(x => Array.isArray(x) ? {
      pts: x,
      depth: null
    } : x).filter(x => Array.isArray(x?.pts) && x.pts.length >= 3);
    if (!loops.length && Array.isArray(o?.pts) && o.pts.length >= 3) loops.push({
      pts: o.pts,
      depth: 0
    });
    if (!loops.length) return null;
    let A = 0,
      P = 0;
    loops.forEach((l, i) => {
      const a = areaPts(l.pts),
        sign = Number.isInteger(l.depth) ? (l.depth % 2 ? -1 : 1) : (i === 0 ? 1 : -1);
      A += sign * a;
      P += perimeterPts(l.pts, true)
    });
    return {
      area: Math.max(0, A),
      perimeter: P,
      approx: loops.some(x => !Number.isInteger(x.depth))
    }
  }

  function measureEntity(o) {
    if (!o) return {
      supported: false
    };
    const aq = window.__iCAD_BLOCK_ATTRIBUTE_V01__?.measureEntity?.(o);
    if (aq) return aq;
    const t = String(o.type || '').toLowerCase(),
      r = {
        type: t,
        supported: true,
        approx: false
      };
    if (t === 'line') {
      r.length = V.length(o);
      r.start = o.a;
      r.end = o.b;
      r.delta = {
        x: o.b.x - o.a.x,
        y: o.b.y - o.a.y
      }
    } else if (t === 'pline' || t === 'polygon') {
      Object.assign(r, plineExact(o));
      r.closed = !!o.closed || t === 'polygon';
      r.vertexCount = (o.pts || []).length
    } else if (t === 'rect') {
      const w = Math.abs(o.b.x - o.a.x),
        h = Math.abs(o.b.y - o.a.y);
      Object.assign(r, {
        width: w,
        height: h,
        area: w * h,
        perimeter: 2 * (w + h),
        length: 2 * (w + h),
        closed: true
      })
    } else if (t === 'circle') {
      const R = Math.abs(n(o.r) || 0);
      Object.assign(r, {
        center: o.c,
        radius: R,
        diameter: 2 * R,
        area: Math.PI * R * R,
        circumference: TAU * R,
        length: TAU * R,
        closed: true
      })
    } else if (t === 'arc') {
      const q = arcInfo(o);
      if (!q) return {
        type: t,
        supported: false
      };
      Object.assign(r, {
        center: q.c,
        radius: q.r,
        diameter: 2 * q.r,
        includedAngle: q.sweep * 180 / Math.PI,
        arcLength: q.r * q.sweep,
        length: q.r * q.sweep,
        start: o.a,
        end: o.b,
        closed: false
      })
    } else if (t === 'ellipse') {
      const rx = Math.abs(n(o.rx) || 0),
        ry = Math.abs(n(o.ry) || 0);
      Object.assign(r, {
        center: o.c,
        majorRadius: Math.max(rx, ry),
        minorRadius: Math.min(rx, ry),
        rotation: n(o.rotation) || 0,
        area: Math.PI * rx * ry,
        perimeter: V.length(o),
        length: V.length(o),
        closed: true,
        approx: true
      })
    } else if (t === 'ellipsearc') {
      Object.assign(r, {
        center: o.c,
        majorRadius: Math.max(Math.abs(n(o.rx) || 0), Math.abs(n(o.ry) || 0)),
        minorRadius: Math.min(Math.abs(n(o.rx) || 0), Math.abs(n(o.ry) || 0)),
        rotation: n(o.rotation) || 0,
        arcLength: V.length(o),
        length: V.length(o),
        closed: false,
        approx: true
      })
    } else if (t === 'spline') {
      Object.assign(r, {
        degree: n(o.degree) || 3,
        start: V.pointAt(o, 0),
        end: V.pointAt(o, 1),
        length: V.length(o),
        closed: !!o.closed,
        approx: true
      });
      if (o.closed) {
        const pts = V.sample(o, 512);
        r.area = areaPts(pts);
        r.perimeter = r.length
      }
    } else if (t === 'point') {
      r.point = o.p
    } else if (t === 'block') {
      Object.assign(r, {
        blockName: o.name,
        insertion: o.p,
        rotation: n(o.rotation) || 0,
        scaleX: n(o.scale) || 1,
        scaleY: n(o.scaleY ?? o.scale) || 1
      })
    } else if (t === 'text' || t === 'mtext') {
      Object.assign(r, {
        insertion: o.p,
        content: o.text || '',
        rotation: n(o.rotation) || 0,
        height: n(o.height ?? o.size) || 0
      })
    } else if (t === 'hatch') {
      const h = hatchMeasure(o);
      Object.assign(r, {
        pattern: o.pattern || o.hatchPattern || 'ANSI31',
        ...(h || {})
      });
      if (!h) r.areaStatus = 'DEFERRED_NO_CANONICAL_BOUNDARY'
    } else if (t === 'dimension') {
      const m = Number.isFinite(Number(o.measurement)) ? Number(o.measurement) : null;
      Object.assign(r, {
        dimensionType: o.dim,
        measurement: m,
        displayedText: o.textOverride || o.text || '',
        dimStyle: o.dimStyle || 'Standard'
      })
    } else if (t === 'leader') {
      Object.assign(r, {
        content: o.text || '',
        points: o.points || o.pts || [],
        insertion: o.p || o.points?.at(-1)
      })
    } else if (t === 'region' || t === 'boundary') {
      const pts = o.pts || [];
      if (pts.length < 3) return {
        type: t,
        supported: false
      };
      const A = areaPts(pts),
        P = perimeterPts(pts, true);
      Object.assign(r, {
        area: A,
        perimeter: P,
        length: P,
        closed: true,
        vertexCount: pts.length
      })
    } else if (t === 'viewport') {
      Object.assign(r, {
        width: n(o.w) || 0,
        height: n(o.h) || 0,
        area: (n(o.w) || 0) * (n(o.h) || 0),
        perimeter: 2 * ((n(o.w) || 0) + (n(o.h) || 0)),
        locked: !!o.locked,
        scale: n(o.customScale ?? o.view?.s) || 1
      })
    } else r.supported = false;
    return r
  }
  // Extend the existing Curve Geometry Service object in-place; it remains the single geometry-query authority.
  if (V) {
    V.measureEntity = measureEntity;
    V.measureArea = o => measureEntity(o).area;
    V.measurePerimeter = o => measureEntity(o).perimeter ?? measureEntity(o).length;
    V.measurePointPolygon = pts => ({
      area: areaPts(pts),
      perimeter: perimeterPts(pts, true)
    });
  }

  function viewportAtPaperPoint(p) {
    if (!(S.currentSpace === 'LAYOUT' && !S.viewportEdit)) return null;
    const lay = R.getActiveLayout?.();
    if (!lay?.viewports) return null;
    const tol = 7 / Math.max(.001, S.layoutView?.s || 1);
    for (let i = lay.viewports.length - 1; i >= 0; i--) {
      const vp = lay.viewports[i],
        inside = p.x >= vp.x - tol && p.x <= vp.x + vp.w + tol && p.y >= vp.y - tol && p.y <= vp.y + vp.h + tol,
        near = inside && (Math.abs(p.x - vp.x) <= tol || Math.abs(p.x - (vp.x + vp.w)) <= tol || Math.abs(p.y - vp.y) <= tol || Math.abs(p.y - (vp.y + vp.h)) <= tol);
      if (near) return {
        ...vp,
        type: 'viewport',
        entityId: vp.viewportId || vp.entityId || '',
        layout: lay.name || S.layouts.current,
        ownerSpace: `LAYOUT:${lay.layoutId||S.layouts.current}`
      }
    }
    return null
  }

  function objectAt(p) {
    const arr = activeEditObjects(),
      i = activeHit(p);
    if (i >= 0 && arr[i]) return {
      index: i,
      object: arr[i],
      domain: spaceLabel()
    };
    const vp = viewportAtPaperPoint(p);
    return vp ? {
      index: -1,
      object: vp,
      domain: 'PSPACE',
      viewport: true
    } : null
  }

  function selectedObjects() {
    const arr = activeEditObjects();
    return [...S.selected].filter(i => arr[i]).map(i => ({
      index: i,
      object: arr[i],
      domain: spaceLabel()
    }))
  }

  function distResult(a, b) {
    const ua = reportPoint(a),
      ub = reportPoint(b),
      dx = ub.x - ua.x,
      dy = ub.y - ua.y,
      dz = (ub.z || 0) - (ua.z || 0),
      d = Math.hypot(b.x - a.x, b.y - a.y),
      ang = Math.atan2(dy, dx) * 180 / Math.PI;
    return {
      distance: d,
      dx,
      dy,
      dz,
      angle: (ang + 360) % 360,
      a: ua,
      b: ub
    }
  }

  function quickForObject(o, domain = '') {
    const m = measureEntity(o),
      t = String(o?.type || '').toLowerCase();
    if (!m?.supported) return {
      supported: false,
      type: t,
      domain,
      error: `Quick: unsupported ${t||'object'} in current 2D scope.`
    };
    if ((t === 'line' && !(m.length > EPS)) || (t === 'arc' && (!(m.arcLength > EPS) || !(m.radius > EPS))) || (t === 'circle' && !(m.radius > EPS)) || ((t === 'region' || t === 'boundary') && !(m.area > EPS))) return {
      supported: false,
      type: t,
      domain,
      error: `Quick: degenerate ${t||'object'} rejected.`
    };
    const parts = [`Quick ${t.toUpperCase()}`];
    if (t === 'line') {
      const d = distResult(o.a, o.b);
      parts.push(`Length = ${fmt(d.distance)}`, `ΔX = ${fmt(d.dx)}`, `ΔY = ${fmt(d.dy)}`, `Angle = ${fmt(d.angle)}°`)
    } else {
      if (Number.isFinite(m.width)) parts.push(`Width = ${fmt(m.width)}`);
      if (Number.isFinite(m.height)) parts.push(`Height = ${fmt(m.height)}`);
      if (Number.isFinite(m.radius)) parts.push(`Radius = ${fmt(m.radius)}`);
      if (Number.isFinite(m.diameter)) parts.push(`Diameter = ${fmt(m.diameter)}`);
      if (Number.isFinite(m.arcLength)) parts.push(`Arc length = ${fmt(m.arcLength)}`);
      else if (Number.isFinite(m.length) && !Number.isFinite(m.perimeter)) parts.push(`Length = ${fmt(m.length)}`);
      if (Number.isFinite(m.circumference)) parts.push(`Circumference = ${fmt(m.circumference)}`);
      if (Number.isFinite(m.area) && (m.closed || ['rect', 'circle', 'ellipse', 'region', 'boundary', 'hatch', 'viewport'].includes(t))) parts.push(`Area = ${fmt(m.area)}`);
      if (Number.isFinite(m.perimeter)) parts.push(`Perimeter = ${fmt(m.perimeter)}`);
      if (Number.isFinite(m.includedAngle)) parts.push(`Angle = ${fmt(m.includedAngle)}°`)
    }
    return {
      supported: true,
      type: t,
      domain,
      measure: m,
      report: parts.join(' · ')
    }
  }

  function quickAt(p) {
    const h = objectAt(p);
    return h ? quickForObject(h.object, h.domain) : null
  }

  function angleLines(a, b) {
    const va = {
        x: a.b.x - a.a.x,
        y: a.b.y - a.a.y
      },
      vb = {
        x: b.b.x - b.a.x,
        y: b.b.y - b.a.y
      },
      la = Math.hypot(va.x, va.y),
      lb = Math.hypot(vb.x, vb.y);
    if (la < EPS || lb < EPS) return null;
    const c = Math.max(-1, Math.min(1, (va.x * vb.x + va.y * vb.y) / (la * lb)));
    let deg = Math.acos(c) * 180 / Math.PI;
    if (deg > 180) deg = 360 - deg;
    return deg
  }

  function angle3(v, a, b) {
    const x = {
        x: a.x - v.x,
        y: a.y - v.y
      },
      y = {
        x: b.x - v.x,
        y: b.y - v.y
      },
      lx = Math.hypot(x.x, x.y),
      ly = Math.hypot(y.x, y.y);
    if (lx < EPS || ly < EPS) return null;
    return Math.acos(Math.max(-1, Math.min(1, (x.x * y.x + x.y * y.y) / (lx * ly)))) * 180 / Math.PI
  }

  function propSummary(o) {
    try {
      const r = PA?.read?.([{
        index: -1,
        object: o
      }]);
      return r?.values || {}
    } catch (_) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('106 propSummary 性質讀取失敗', _);
      return {}
    }
  }

  function ownerText(o) {
    if (o?.type === 'viewport') return `PAPER ${o.layout||S.layouts.current}`;
    if (S.currentSpace === 'LAYOUT' && !S.viewportEdit) return `PAPER ${S.layouts.current}`;
    return S.viewportEdit ? `MODEL through ${S.layouts.current} viewport` : 'MODEL'
  }

  function listLines(o) {
    const al = window.__iCAD_BLOCK_ATTRIBUTE_V01__?.listLines?.(o);
    if (al) return al;
    const m = measureEntity(o),
      pr = propSummary(o),
      lines = [`LIST ${String(o.type||'OBJECT').toUpperCase()}${o.entityId?` · ID ${o.entityId}`:''}`, `Space: ${ownerText(o)} · Layer: ${pr.layer??o.layer??'0'} · Color: ${pr.color??o.color??'BYLAYER'} · Linetype: ${pr.linetype??o.linetype??'BYLAYER'} · Lineweight: ${pr.lineweight??o.lw??'BYLAYER'}`];
    const pt = k => m[k] && lines.push(`${k}: ${fmtPoint(m[k])}`);
    if (m.blockName) lines.push(`Block: ${m.blockName}`);
    if (m.content !== undefined) lines.push(`Content: ${m.content}`);
    if (m.dimensionType) lines.push(`Dimension: ${m.dimensionType} · Measurement ${fmt(m.measurement)}`);
    if (Number.isFinite(m.length)) lines.push(`Length: ${fmt(m.length)}${m.approx?' (approx)':''}`);
    if (Number.isFinite(m.arcLength)) lines.push(`Arc length: ${fmt(m.arcLength)}${m.approx?' (approx)':''}`);
    if (Number.isFinite(m.radius)) lines.push(`Radius: ${fmt(m.radius)} · Diameter: ${fmt(m.diameter)}`);
    if (Number.isFinite(m.area)) lines.push(`Area: ${fmt(m.area)}${m.approx?' (bounded approximation)':''}`);
    if (Number.isFinite(m.perimeter)) lines.push(`Perimeter: ${fmt(m.perimeter)}${m.approx?' (bounded approximation)':''}`);
    if (Number.isFinite(m.includedAngle)) lines.push(`Included angle: ${fmt(m.includedAngle)}°`);
    if (Number.isFinite(m.rotation)) lines.push(`Rotation: ${fmt(m.rotation*180/Math.PI)}°`);
    pt('start');
    pt('end');
    pt('center');
    pt('insertion');
    pt('point');
    return lines
  }

  function init(s) {
    if (s.inquiry) return s.inquiry;
    const q = s.inquiry = {
      points: [],
      accumulator: 0,
      areaSign: 1,
      accumulating: false,
      multiple: false,
      firstObject: null,
      mode: null
    };
    if (s.command === 'DIST') s.stage = 'INQ_DIST_FIRST';
    else if (s.command === 'ID') s.stage = 'INQ_ID_POINT';
    else if (s.command === 'AREA') s.stage = 'INQ_AREA_FIRST';
    else if (s.command === 'LIST') s.stage = 'INQ_LIST_SELECT';
    else if (s.command === 'MEASUREGEOM') s.stage = 'INQ_MEASURE_MODE';
    return q
  }

  function opt(canonical, shortcut, aliases, transition, enabled = true) {
    return {
      canonical,
      shortcut,
      aliases,
      transition,
      enabled
    }
  }

  function options(s) {
    const q = init(s),
      st = s.stage;
    if (s.command === 'DIST' && ['INQ_DIST_FIRST', 'INQ_DIST_SECOND'].includes(st)) return [opt('Multiple', 'M', ['MULTIPLE'], 'dist-multiple')];
    if (s.command === 'AREA' && ['INQ_AREA_FIRST', 'INQ_AREA_NEXT'].includes(st)) return [opt('Object', 'O', ['OBJECT'], 'area-object'), opt('Add area', 'A', ['ADD'], 'area-add'), opt('Subtract area', 'S', ['SUBTRACT'], 'area-sub')];
    if (s.command === 'MEASUREGEOM' && st === 'INQ_MEASURE_MODE') return [opt('Distance', 'D', ['DIST'], 'measure-distance'), opt('Radius', 'R', ['RAD'], 'measure-radius'), opt('Angle', 'A', ['ANG'], 'measure-angle'), opt('Area', 'AR', ['AREA'], 'measure-area'), opt('Quick', 'Q', ['QUICK'], 'measure-quick'), opt('Volume', 'V', ['VOL'], 'measure-volume')];
    if (s.command === 'MEASUREGEOM' && ['INQ_AREA_FIRST', 'INQ_AREA_NEXT'].includes(st)) return [opt('Object', 'O', ['OBJECT'], 'area-object'), opt('Add area', 'A', ['ADD'], 'area-add'), opt('Subtract area', 'S', ['SUBTRACT'], 'area-sub')];
    if (s.command === 'MEASUREGEOM' && st === 'INQ_ANGLE_FIRST') return [opt('Vertex', 'V', ['VERTEX'], 'angle-vertex')];
    return []
  }

  function prompt(s) {
    init(s);
    const st = s.stage;
    if (st === 'INQ_QUICK') return {
      text: 'Move over supported 2D geometry; click to report or Enter to finish:',
      inputType: 'point'
    };
    if (st === 'INQ_DIST_FIRST') return {
      text: 'Specify first point or [Multiple]:',
      inputType: 'point'
    };
    if (st === 'INQ_DIST_SECOND') return {
      text: s.inquiry.multiple ? 'Specify next point (Enter to finish running total):' : 'Specify second point:',
      inputType: 'point'
    };
    if (st === 'INQ_ID_POINT') return {
      text: 'Specify point:',
      inputType: 'point'
    };
    if (st === 'INQ_AREA_FIRST') return {
      text: 'Specify first corner point or [Object/Add area/Subtract area]:',
      inputType: 'point'
    };
    if (st === 'INQ_AREA_NEXT') return {
      text: 'Specify next point or [Object/Add area/Subtract area] <Enter to complete>:',
      inputType: 'point'
    };
    if (st === 'INQ_AREA_OBJECT') return {
      text: 'Select closed object for area:',
      inputType: 'point'
    };
    if (st === 'INQ_LIST_SELECT') return {
      text: 'Select object or press Enter for preselection:',
      inputType: 'point'
    };
    if (st === 'INQ_MEASURE_MODE') return {
      text: 'Enter measurement type [Distance/Radius/Angle/Area/Quick/Volume]:',
      inputType: 'option'
    };
    if (st === 'INQ_RADIUS_OBJECT') return {
      text: 'Select circle or arc:',
      inputType: 'point'
    };
    if (st === 'INQ_ANGLE_FIRST') return {
      text: 'Select first line/arc or [Vertex]:',
      inputType: 'point'
    };
    if (st === 'INQ_ANGLE_SECOND') return {
      text: 'Select second line:',
      inputType: 'point'
    };
    if (st === 'INQ_ANGLE_VERTEX') return {
      text: 'Specify angle vertex:',
      inputType: 'point'
    };
    if (st === 'INQ_ANGLE_P1') return {
      text: 'Specify first angle point:',
      inputType: 'point'
    };
    if (st === 'INQ_ANGLE_P2') return {
      text: 'Specify second angle point:',
      inputType: 'point'
    };
    return {
      text: 'Inquiry:',
      inputType: 'point'
    }
  }

  function usesRawPoint(s) {
    init(s);
    return ['INQ_AREA_OBJECT', 'INQ_LIST_SELECT', 'INQ_RADIUS_OBJECT', 'INQ_ANGLE_FIRST', 'INQ_ANGLE_SECOND', 'INQ_QUICK'].includes(s.stage)
  }

  function reportDistance(q, a, b) {
    const r = distResult(a, b);
    q.last = r;
    return`Distance = ${fmt(r.distance)} · ΔX = ${fmt(r.dx)} · ΔY = ${fmt(r.dy)} · ΔZ = ${fmt(r.dz)} · Angle in XY = ${fmt(r.angle)}°`
  }

  function areaObjectAction(s, p) {
    const q = s.inquiry,
      h = objectAt(p);
    if (!h) return {
      error: 'AREA: select a measurable closed object.'
    };
    const m = measureEntity(h.object);
    if (!Number.isFinite(m.area) || !(m.area > EPS)) return {
      error: `AREA: ${String(h.object.type||'object').toUpperCase()} has no reliable non-zero area in current scope.`
    };
    const signed = (q.areaSign || 1) * m.area;
    q.accumulator += signed;
    const reports = [`Object area = ${fmt(m.area)}${m.approx?' (bounded approximation)':''} · Perimeter = ${fmt(m.perimeter??m.length??0)}`];
    if (q.accumulating) reports.push(`Total area = ${fmt(q.accumulator)}`);
    q.points = [];
    return q.accumulating ? {
      reports,
      stage: 'INQ_AREA_FIRST'
    } : {
      reports,
      finish: true,
      message: 'AREA Object complete'
    }
  }

  function acceptPoint(s, p) {
    const q = init(s),
      st = s.stage;
    if (st === 'INQ_QUICK') {
      const qr = quickAt(p);
      if (!qr) return {
        error: 'MEASUREGEOM Quick: no supported 2D geometry at pointer.'
      };
      if (!qr.supported) return {
        error: qr.error
      };
      transient.quick = qr;
      transient.lastResult = qr;
      return {
        report: qr.report,
        stage: 'INQ_QUICK'
      }
    }
    if (st === 'INQ_DIST_FIRST') {
      q.points = [p];
      return {
        stage: 'INQ_DIST_SECOND'
      }
    }
    if (st === 'INQ_DIST_SECOND') {
      const a = q.points.at(-1);
      if (Math.hypot(p.x - a.x, p.y - a.y) <= EPS) return {
        error: 'DIST: points must define a non-zero distance.'
      };
      const line = reportDistance(q, a, p);
      if (q.multiple) {
        q.accumulator += Math.hypot(p.x - a.x, p.y - a.y);
        q.points.push(p);
        return {
          reports: [line, `Running total = ${fmt(q.accumulator)}`],
          stage: 'INQ_DIST_SECOND'
        }
      }
      return {
        report: line,
        finish: true,
        message: 'DIST complete'
      }
    }
    if (st === 'INQ_ID_POINT') {
      const u = reportPoint(p);
      try {
        S.v31LastPoint = {
          x: p.x,
          y: p.y
        }
      } catch (_) {
        /* 合理忽略：暫態座標同步，失敗不影響繪圖 */
      }
      return {
        report: `ID point · X = ${fmt(u.x)} · Y = ${fmt(u.y)} · Z = ${fmt(u.z)}`,
        finish: true,
        message: 'ID complete'
      }
    }
    if (st === 'INQ_AREA_FIRST') {
      q.points = [p];
      return {
        stage: 'INQ_AREA_NEXT'
      }
    }
    if (st === 'INQ_AREA_NEXT') {
      q.points.push(p);
      return {
        stage: 'INQ_AREA_NEXT'
      }
    }
    if (st === 'INQ_AREA_OBJECT') return areaObjectAction(s, p);
    if (st === 'INQ_LIST_SELECT') {
      const h = objectAt(p);
      if (!h) return {
        error: 'LIST: select an object.'
      };
      return {
        reports: listLines(h.object),
        finish: true,
        message: 'LIST complete'
      }
    }
    if (st === 'INQ_RADIUS_OBJECT') {
      const h = objectAt(p),
        a = arcInfo(h?.object);
      if (!a || !(a.r > EPS)) return {
        error: 'Radius: select a non-degenerate circle or arc.'
      };
      return {
        report: `Radius = ${fmt(a.r)} · Diameter = ${fmt(a.r*2)}`,
        finish: true,
        message: 'MEASUREGEOM Radius complete'
      }
    }
    if (st === 'INQ_ANGLE_FIRST') {
      const h = objectAt(p);
      if (!h) return {
        error: 'Angle: select a line or arc.'
      };
      if (h.object.type === 'arc') {
        const a = arcInfo(h.object);
        return {
          report: `Angle = ${fmt(a.sweep*180/Math.PI)}°`,
          finish: true,
          message: 'MEASUREGEOM Angle complete'
        }
      }
      if (h.object.type !== 'line') return {
        error: 'Angle current object mode supports LINE or ARC; use Vertex for point-defined angle.'
      };
      q.firstObject = h.object;
      return {
        stage: 'INQ_ANGLE_SECOND'
      }
    }
    if (st === 'INQ_ANGLE_SECOND') {
      const h = objectAt(p);
      if (!h || h.object.type !== 'line') return {
        error: 'Angle: select second line.'
      };
      const a = angleLines(q.firstObject, h.object);
      if (a === null) return {
        error: 'Angle: invalid zero-length line.'
      };
      return {
        report: `Angle = ${fmt(a)}°`,
        finish: true,
        message: 'MEASUREGEOM Angle complete'
      }
    }
    if (st === 'INQ_ANGLE_VERTEX') {
      q.vertex = p;
      return {
        stage: 'INQ_ANGLE_P1'
      }
    }
    if (st === 'INQ_ANGLE_P1') {
      q.angleP1 = p;
      return {
        stage: 'INQ_ANGLE_P2'
      }
    }
    if (st === 'INQ_ANGLE_P2') {
      const a = angle3(q.vertex, q.angleP1, p);
      if (a === null) return {
        error: 'Angle: points must define two non-zero vectors.'
      };
      return {
        report: `Angle = ${fmt(a)}°`,
        finish: true,
        message: 'MEASUREGEOM Angle complete'
      }
    }
    return {
      error: 'Inquiry point is not valid at this step.'
    }
  }

  function invokeOption(s, tr) {
    const q = init(s);
    if (tr === 'dist-multiple') {
      q.multiple = true;
      q.accumulator = 0;
      q.points = [];
      return {
        stage: 'INQ_DIST_FIRST',
        report: 'DIST Multiple: running total enabled.'
      }
    }
    if (tr === 'area-object') return {
      stage: 'INQ_AREA_OBJECT'
    };
    if (tr === 'area-add') {
      q.areaSign = 1;
      q.accumulating = true;
      q.points = [];
      return {
        stage: 'INQ_AREA_FIRST',
        report: `AREA Add mode · total ${fmt(q.accumulator)}`
      }
    }
    if (tr === 'area-sub') {
      q.areaSign = -1;
      q.accumulating = true;
      q.points = [];
      return {
        stage: 'INQ_AREA_FIRST',
        report: `AREA Subtract mode · total ${fmt(q.accumulator)}`
      }
    }
    if (tr === 'measure-distance') {
      q.mode = 'DISTANCE';
      q.points = [];
      return {
        stage: 'INQ_DIST_FIRST'
      }
    }
    if (tr === 'measure-radius') {
      q.mode = 'RADIUS';
      return {
        stage: 'INQ_RADIUS_OBJECT'
      }
    }
    if (tr === 'measure-angle') {
      q.mode = 'ANGLE';
      q.firstObject = null;
      return {
        stage: 'INQ_ANGLE_FIRST'
      }
    }
    if (tr === 'measure-area') {
      q.mode = 'AREA';
      q.points = [];
      q.accumulator = 0;
      q.areaSign = 1;
      q.accumulating = false;
      return {
        stage: 'INQ_AREA_FIRST'
      }
    }
    if (tr === 'measure-quick') {
      q.mode = 'QUICK';
      q.points = [];
      transient.quick = null;
      return {
        report: 'MEASUREGEOM Quick: move over supported 2D geometry; click to report; Enter or Esc to finish.',
        stage: 'INQ_QUICK'
      }
    };
    if (tr === 'measure-volume') return {
      report: 'MEASUREGEOM Volume: N/A_CURRENT_2D_SCOPE (no canonical 2.5D/3D volume body authority).',
      finish: true,
      message: 'MEASUREGEOM Volume unavailable'
    };
    if (tr === 'angle-vertex') {
      q.firstObject = null;
      return {
        stage: 'INQ_ANGLE_VERTEX'
      }
    }
    return {
      error: 'Inquiry option unavailable.'
    }
  }

  function enter(s) {
    const q = init(s),
      st = s.stage;
    if (st === 'INQ_QUICK') return {
      finish: true,
      message: 'MEASUREGEOM Quick complete'
    };
    if (st === 'INQ_DIST_SECOND' && q.multiple && q.points.length >= 2) return {
      reports: [`Total distance = ${fmt(q.accumulator)}`],
      finish: true,
      message: 'DIST Multiple complete'
    };
    if (st === 'INQ_AREA_FIRST' && q.accumulating && Math.abs(q.accumulator) > EPS) return {
      reports: [`Total area = ${fmt(q.accumulator)}`],
      finish: true,
      message: 'AREA accumulation complete'
    };
    if (st === 'INQ_AREA_NEXT' && q.points.length >= 3) {
      const m = {
          area: areaPts(q.points),
          perimeter: perimeterPts(q.points, true)
        },
        signed = (q.areaSign || 1) * m.area;
      q.accumulator += signed;
      const reports = [`Area = ${fmt(m.area)} · Perimeter = ${fmt(m.perimeter)}`];
      if (q.accumulating) reports.push(`Total area = ${fmt(q.accumulator)}`);
      q.points = [];
      return q.accumulating ? {
        reports,
        stage: 'INQ_AREA_FIRST'
      } : {
        reports,
        finish: true,
        message: 'AREA complete'
      }
    }
    if (st === 'INQ_LIST_SELECT') {
      const rows = selectedObjects();
      if (!rows.length) return {
        error: 'LIST: no preselected object.'
      };
      return {
        reports: rows.flatMap(x => listLines(x.object)),
        finish: true,
        message: `LIST complete · ${rows.length} object(s)`
      }
    }
    if (s.command === 'MEASUREGEOM' && st === 'INQ_MEASURE_MODE') return {
      error: 'Choose Distance, Radius, Angle, Area, or Quick.'
    };
    return {
      error: 'Inquiry requires another point or valid option.'
    }
  }

  function preview(s, p) {
    const q = init(s),
      st = s.stage;
    transient.preview = {
      command: s.command,
      stage: st,
      point: {
        ...p
      }
    };
    if (st === 'INQ_QUICK') {
      const qr = quickAt(p);
      transient.quick = qr;
      S.temp = null;
      if (coord) {
        if (qr?.supported) coord.textContent = qr.report;
        else coord.textContent = typeof G.navCoordText === 'function' ? G.navCoordText(p) : `${spaceLabel()} ${p.x.toFixed(1)}, ${p.y.toFixed(1)} | ${Math.round(S.view.s*100)}%`
      }
      R.requestCadDrawFrame?.('inquiry-quick-preview');
      return true
    }
    if (st === 'INQ_DIST_SECOND' && q.points.length) {
      S.temp = R.applyDefaults({
        type: 'line',
        a: {
          ...q.points.at(-1)
        },
        b: {
          ...p
        },
        color: '#66aeea',
        lw: 1,
        linetype: 'CONTINUOUS',
        layer: S.layers.current
      });
      R.requestCadDrawFrame?.('inquiry-dist-preview');
      return true
    }
    if (st === 'INQ_AREA_NEXT' && q.points.length) {
      S.temp = R.applyDefaults({
        type: 'pline',
        pts: [...q.points.map(x => ({
          ...x
        })), {
          ...p
        }],
        closed: false,
        color: '#66aeea',
        lw: 1,
        linetype: 'CONTINUOUS',
        layer: S.layers.current
      });
      R.requestCadDrawFrame?.('inquiry-area-preview');
      return true
    }
    S.temp = null;
    R.requestCadDrawFrame?.('inquiry-preview-clear');
    return false
  }

  function clearTransient() {
    const hadQuick = !!transient.quick;
    transient.preview = null;
    transient.quick = null;
    S.temp = null;
    if (hadQuick && coord && mouse?.w) coord.textContent = typeof G.navCoordText === 'function' ? G.navCoordText(mouse.w) : `${spaceLabel()} ${mouse.w.x.toFixed(1)}, ${mouse.w.y.toFixed(1)} | ${Math.round(S.view.s*100)}%`
  }

  function qa() {
    return {
      readOnly: true,
      commands: [...COMMANDS],
      geometryAuthority: V?.version || null,
      propertiesAuthority: PA?.version || null,
      dirtyDelta: 0,
      historyDelta: 0,
      volume: 'N/A_CURRENT_2D_SCOPE',
      quick: 'ALIGNED_CURRENT_2D',
      fullUnits: 'PARTIAL_EXPLICIT_BOUNDARY',
      listTextParity: 'PARTIAL',
      splineAnalytics: 'PARTIAL',
      hatchArea: 'PARTIAL_CANONICAL_LOOPS'
    }
  }
  window.__iCAD_INQUIRY_MEASURE_V01__ = {
    version: VERSION,
    isCommand: c => COMMANDS.has(String(c || '').toUpperCase()),
    options,
    prompt,
    usesRawPoint,
    acceptPoint,
    invokeOption,
    enter,
    preview,
    clearTransient,
    measureEntity,
    measureDistance: distResult,
    measurePointArea: pts => ({
      area: areaPts(pts),
      perimeter: perimeterPts(pts, true)
    }),
    quickForObject,
    quickAt,
    listLines,
    objectAt,
    format: fmt,
    reportPoint,
    qa,
    transient
  };
})();
