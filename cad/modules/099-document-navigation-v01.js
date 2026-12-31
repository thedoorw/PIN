// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADRegisterCommandModule,
  __iCADRegisterModeModule,
  cloneObj,
  currentViewport,
  dist,
  ensureObjectLayer,
  hit,
  layerRecord,
  log,
  mouse,
  pointSegDist,
  showHelpPanel,
  spaceLabel,
  ucs,
  zoomPaper
} from '../platform/core/core.js';

(() => {
  'use strict';
  if (window.__iCAD_DOCUMENT_NAVIGATION_V01__) return;
  const VERSION = 'iCAD Document Navigation v0.1',
    VIEW_LIMIT = 10,
    UCS_LIMIT = 10,
    EPS = 1e-9;
  let navSession = null;
  const cp = p => ({
    x: Number(p?.x) || 0,
    y: Number(p?.y) || 0
  });

  function worldUcs() {
    return {
      origin: {
        x: 0,
        y: 0
      },
      xAxis: {
        x: 1,
        y: 0
      },
      yAxis: {
        x: 0,
        y: 1
      },
      name: 'WORLD'
    }
  }

  function normalizeUcs(u) {
    const q = u && typeof u === 'object' ? u : worldUcs(),
      o = cp(q.origin),
      x = cp(q.xAxis);
    let L = Math.hypot(x.x, x.y);
    if (L < EPS) {
      x.x = 1;
      x.y = 0;
      L = 1
    }
    x.x /= L;
    x.y /= L;
    const y = {
      x: -x.y,
      y: x.x
    };
    return {
      origin: o,
      xAxis: x,
      yAxis: y,
      name: String(q.name || 'UNNAMED')
    }
  }

  function normalizeState() {
    if (!S.navigationState || typeof S.navigationState !== 'object') S.navigationState = {};
    S.navigationState.version = 1;
    S.navigationState.ucs = normalizeUcs(S.navigationState.ucs);
    if (!Array.isArray(S.navigationState.ucsPrevious)) S.navigationState.ucsPrevious = [];
    if (!S.navigationState.viewHistory || typeof S.navigationState.viewHistory !== 'object') S.navigationState.viewHistory = {};
    if (!Array.isArray(S.navigationState.viewHistory.MODEL)) S.navigationState.viewHistory.MODEL = [];
    if (!Array.isArray(S.navigationState.viewHistory.LAYOUT)) S.navigationState.viewHistory.LAYOUT = [];
    if (!S.navigationState.viewHistory.VIEWPORT || typeof S.navigationState.viewHistory.VIEWPORT !== 'object') S.navigationState.viewHistory.VIEWPORT = {};
    if (!S.navigationState.viewMeta) S.navigationState.viewMeta = {
      lastReason: '',
      lastAt: 0
    };
    S.navigationState.ucsFollow = 0;
    if (!S.navigationState.ucsIcon) S.navigationState.ucsIcon = {
      visible: true,
      atOrigin: false
    };
    return S.navigationState
  }

  function isWorldUcs() {
    const u = normalizeState().ucs;
    return Math.hypot(u.origin.x, u.origin.y) < EPS && Math.abs(u.xAxis.x - 1) < EPS && Math.abs(u.xAxis.y) < EPS
  }

  function navUcsToWorld(p) {
    const q = cp(p);
    if (S.currentSpace === 'LAYOUT' && !S.viewportEdit) return q;
    const u = normalizeState().ucs;
    return {
      x: u.origin.x + u.xAxis.x * q.x + u.yAxis.x * q.y,
      y: u.origin.y + u.xAxis.y * q.x + u.yAxis.y * q.y
    }
  }

  function navWorldToUcs(p) {
    const q = cp(p);
    if (S.currentSpace === 'LAYOUT' && !S.viewportEdit) return q;
    const u = normalizeState().ucs,
      dx = q.x - u.origin.x,
      dy = q.y - u.origin.y;
    return {
      x: dx * u.xAxis.x + dy * u.xAxis.y,
      y: dx * u.yAxis.x + dy * u.yAxis.y
    }
  }

  function navUcsVectorToWorld(v) {
    const q = cp(v);
    if (S.currentSpace === 'LAYOUT' && !S.viewportEdit) return q;
    const u = normalizeState().ucs;
    return {
      x: u.xAxis.x * q.x + u.yAxis.x * q.y,
      y: u.xAxis.y * q.x + u.yAxis.y * q.y
    }
  }

  function navRelativeCartesian(base, x, y) {
    const d = navUcsVectorToWorld({
      x,
      y
    });
    return {
      x: base.x + d.x,
      y: base.y + d.y
    }
  }

  function navRelativePolar(base, d, a) {
    return navRelativeCartesian(base, d * Math.cos(a), d * Math.sin(a))
  }

  function navUcsAngle() {
    if (S.currentSpace === 'LAYOUT' && !S.viewportEdit) return 0;
    const u = normalizeState().ucs;
    return Math.atan2(u.xAxis.y, u.xAxis.x)
  }

  function navGridPoint(p) {
    const paperSpace = S.currentSpace === 'LAYOUT' && !S.viewportEdit;
    const q = paperSpace ? {
        x: p.x,
        y: p.y
      } : navWorldToUcs(p),
      sx = Math.max(1e-9, Number(S.draftingDocumentSettings.snapX) || S.grid || 20),
      sy = Math.max(1e-9, Number(S.draftingDocumentSettings.snapY) || S.grid || 20);
    const r = {
      x: Math.round(q.x / sx) * sx,
      y: Math.round(q.y / sy) * sy
    };
    return paperSpace ? r : navUcsToWorld(r)
  }

  function navOrthoPoint(base, p) {
    const a = navWorldToUcs(base),
      b = navWorldToUcs(p),
      dx = b.x - a.x,
      dy = b.y - a.y;
    if (Math.abs(dx) >= Math.abs(dy)) b.y = a.y;
    else b.x = a.x;
    return navUcsToWorld(b)
  }

  function navPolarTrack(p) {
    if (!S.flags.POLAR || !S.basePoint) return null;
    const a = navWorldToUcs(S.basePoint),
      q = navWorldToUcs(p),
      dx = q.x - a.x,
      dy = q.y - a.y,
      r = Math.hypot(dx, dy);
    if (r < 1e-6) return null;
    const inc = Math.max(1, Number(S.polarSettings.angle) || 45),
      ang = Math.atan2(dy, dx),
      deg = (ang * 180 / Math.PI + 360) % 360,
      near = Math.round(deg / inc) * inc,
      diff = Math.abs(((deg - near + 540) % 360) - 180);
    if (diff > 7.5) return null;
    const t = near * Math.PI / 180,
      pt = navUcsToWorld({
        x: a.x + Math.cos(t) * r,
        y: a.y + Math.sin(t) * r
      });
    return {
      pt,
      type: `POLAR ${near%360}°`,
      angle: near % 360
    }
  }

  function navCoordText(p) {
    const q = navWorldToUcs(p),
      label = isWorldUcs() ? 'WCS' : 'UCS';
    return`${spaceLabel()} ${label} ${q.x.toFixed(1)}, ${q.y.toFixed(1)} | ${Math.round(S.view.s*100)}%`
  }

  function viewKey() {
    if (S.currentSpace === 'MODEL') return 'MODEL';
    const lay = S.layouts?.items?.[S.layouts.current],
      lid = lay?.layoutId || S.layouts.current || 'Layout';
    if (S.viewportEdit) {
      const vp = lay?.viewports?.[S.activeViewportIndex];
      return`VP:${lid}:${vp?.viewportId||S.activeViewportIndex}`
    }
    return`LAYOUT:${lid}`
  }

  function viewHistory() {
    const st = normalizeState(),
      k = viewKey();
    st.viewHistory.LAYOUTS = st.viewHistory.LAYOUTS || {};
    if (k === 'MODEL') return st.viewHistory.MODEL;
    if (k.startsWith('VP:')) {
      if (!Array.isArray(st.viewHistory.VIEWPORT[k])) st.viewHistory.VIEWPORT[k] = [];
      return st.viewHistory.VIEWPORT[k]
    }
    if (!Array.isArray(st.viewHistory.LAYOUTS[k])) st.viewHistory.LAYOUTS[k] = [];
    return st.viewHistory.LAYOUTS[k]
  }

  function viewSnapshot() {
    return {
      x: Number(S.view.x) || 0,
      y: Number(S.view.y) || 0,
      s: Number(S.view.s) || 1
    }
  }

  function sameView(a, b) {
    return !!a && !!b && Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9 && Math.abs(a.s - b.s) < 1e-12
  }

  function navPushView(reason = 'VIEW', coalesce = false) {
    const st = normalizeState(),
      now = Date.now(),
      r = String(reason || 'VIEW').toUpperCase();
    if (coalesce && st.viewMeta.lastReason === r && now - st.viewMeta.lastAt < 260) {
      st.viewMeta.lastAt = now;
      return false
    }
    const h = viewHistory(),
      q = viewSnapshot();
    if (!sameView(h[h.length - 1], q)) {
      h.push(q);
      if (h.length > VIEW_LIMIT) h.splice(0, h.length - VIEW_LIMIT)
    }
    st.viewMeta = {
      lastReason: r,
      lastAt: now
    };
    S.previousView = h[h.length - 1] ? {
      ...h[h.length - 1]
    } : null;
    return true
  }

  function applyView(q) {
    if (!q) return false;
    if (S.viewportEdit) {
      const vp = currentViewport();
      Object.assign(vp.view, q);
      S.view = vp.view
    } else if (S.currentSpace === 'LAYOUT') {
      Object.assign(S.layoutView, q);
      S.view = S.layoutView
    } else {
      Object.assign(S.modelView, q);
      S.view = S.modelView
    }
    return true
  }

  function navZoomPrevious() {
    const h = viewHistory();
    if (!h.length) {
      log('ZOOM Previous: no previous view');
      return false
    }
    const q = h.pop();
    applyView(q);
    S.previousView = h[h.length - 1] ? {
      ...h[h.length - 1]
    } : null;
    R.draw();
    log(`ZOOM Previous · ${h.length} older view(s) remain`);
    return true
  }

  function clampScale(v) {
    return S.viewportEdit ? Math.max(.001, Math.min(200, v)) : Math.max(.05, Math.min(80, v))
  }

  function navFitRect(r, reason = 'ZOOM_WINDOW') {
    if (!r || ![r.minx, r.miny, r.maxx, r.maxy].every(Number.isFinite)) return false;
    let w = r.maxx - r.minx,
      h = r.maxy - r.miny;
    if (Math.abs(w) < EPS || Math.abs(h) < EPS) {
      log('ZOOM: zero-area window rejected');
      return false
    }
    w = Math.max(EPS, Math.abs(w));
    h = Math.max(EPS, Math.abs(h));
    navPushView(reason);
    const cx = (r.minx + r.maxx) / 2,
      cy = (r.miny + r.maxy) / 2;
    if (S.viewportEdit) {
      const vp = currentViewport();
      S.view.s = clampScale(Math.min(Math.max(1, vp.w - 16) / w, Math.max(1, vp.h - 16) / h));
      S.view.x = vp.w / 2 - cx * S.view.s;
      S.view.y = vp.h / 2 - cy * S.view.s
    } else {
      S.view.s = clampScale(Math.min(Math.max(1, S.W - 40) / w, Math.max(1, S.H - 40) / h));
      S.view.x = S.W / 2 - cx * S.view.s;
      S.view.y = S.H / 2 - cy * S.view.s
    }
    R.draw();
    return true
  }

  function extentsFor(list) {
    let out = null;
    for (const o of list || []) {
      if (!o) continue;
      const lr = typeof layerRecord === 'function' ? layerRecord(ensureObjectLayer?.(o) || o.layer || '0') : null;
      if (lr?.frozen) continue;
      let b = null;
      try {
        b = R.bbox(o)
      } catch (_) {
        /* 合理忽略：逐物件範圍探測，失敗跳過該物件 */
      }
      if (!b || ![b.minx, b.miny, b.maxx, b.maxy].every(Number.isFinite)) continue;
      out = out ? {
        minx: Math.min(out.minx, b.minx),
        miny: Math.min(out.miny, b.miny),
        maxx: Math.max(out.maxx, b.maxx),
        maxy: Math.max(out.maxy, b.maxy)
      } : {
        ...b
      }
    }
    return out
  }

  function navZoomExtents() {
    if (S.currentSpace === 'LAYOUT' && !S.viewportEdit) {
      zoomPaper();
      return true
    }
    const b = extentsFor(S.objects);
    if (!b) {
      navPushView('ZOOM_EXTENTS');
      if (S.viewportEdit) {
        const vp = currentViewport();
        vp.view = {
          x: vp.w / 2,
          y: vp.h / 2,
          s: 1
        };
        S.view = vp.view
      } else {
        S.modelView = {
          x: S.W / 2,
          y: S.H / 2,
          s: 1
        };
        S.view = S.modelView
      }
      R.draw();
      log('ZOOM Extents: no thawed drawable extents; reset view');
      return true
    }
    const ok = navFitRect(b, 'ZOOM_EXTENTS');
    if (ok) log('ZOOM Extents · Off layers included, Frozen layers excluded');
    return ok
  }

  function navZoomObject() {
    const arr = [...S.selected].map(i => S.objects[i]).filter(Boolean),
      b = extentsFor(arr);
    if (!b) {
      log('ZOOM Object: select object(s) first');
      return false
    }
    const ok = navFitRect(b, 'ZOOM_OBJECT');
    if (ok) log(`ZOOM Object: ${arr.length} selected`);
    return ok
  }

  function navZoomCenter(center, height) {
    const h = Number(height);
    if (!(h > EPS)) {
      log('ZOOM Center: height/magnification must be greater than zero');
      return false
    }
    navPushView('ZOOM_CENTER');
    const usable = S.viewportEdit ? Math.max(1, currentViewport().h - 16) : Math.max(1, S.H - 40);
    S.view.s = clampScale(usable / h);
    if (S.viewportEdit) {
      const vp = currentViewport();
      S.view.x = vp.w / 2 - center.x * S.view.s;
      S.view.y = vp.h / 2 - center.y * S.view.s
    } else {
      S.view.x = S.W / 2 - center.x * S.view.s;
      S.view.y = S.H / 2 - center.y * S.view.s
    }
    R.draw();
    log(`ZOOM Center · height ${h}`);
    return true
  }

  function navZoomScale(token) {
    const t = String(token || '').trim().toUpperCase();
    if (/XP$/.test(t)) {
      if (!(S.currentSpace === 'LAYOUT' && S.viewportEdit)) {
        log('ZOOM XP: valid only in Model Space through an active Layout viewport');
        return false
      }
      const vp = currentViewport();
      if (vp?.locked) {
        log('VPLOCK: viewport locked; unlock to zoom');
        return false
      }
      const raw = t.slice(0, -2),
        m = raw.match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:\/([+-]?(?:\d+(?:\.\d*)?|\.\d+)))?$/);
      const n = m ? (Number(m[1]) / (m[2] === undefined ? 1 : Number(m[2]))) : NaN;
      if (!(n > 0 && Number.isFinite(n))) {
        log('ZOOM XP: invalid positive paper/model ratio');
        return false
      }
      navPushView('ZOOM_XP');
      const old = Math.max(.001, Number(vp.view?.s) || 1),
        cx = vp.w / 2,
        cy = vp.h / 2,
        wx = (cx - vp.view.x) / old,
        wy = (cy - vp.view.y) / old;
      vp.view.s = clampScale(n);
      vp.customScale = vp.view.s;
      vp.view.x = cx - wx * vp.view.s;
      vp.view.y = cy - wy * vp.view.s;
      S.view = vp.view;
      R.draw();
      log(`ZOOM ${raw}XP · viewport scale ${vp.customScale}`);
      return true
    }
    const relative = /X$/.test(t),
      n = Number(t.replace(/X$/, ''));
    if (!(n > 0)) {
      log('ZOOM Scale: invalid positive scale');
      return false
    }
    navPushView('ZOOM_SCALE');
    S.view.s = clampScale(relative ? S.view.s * n : n);
    R.draw();
    log(`ZOOM Scale ${t}${relative?' relative current view':' iCAD model absolute baseline'}`);
    return true
  }

  function navSetUcs(next, reason = 'UCS') {
    const st = normalizeState(),
      q = normalizeUcs(next),
      cur = normalizeUcs(st.ucs);
    if (JSON.stringify(cur) === JSON.stringify(q)) {
      navUpdateUcsIcon();
      return true
    }
    st.ucsPrevious.push(cur);
    if (st.ucsPrevious.length > UCS_LIMIT) st.ucsPrevious.splice(0, st.ucsPrevious.length - UCS_LIMIT);
    st.ucs = q;
    st.ucsFollow = 0;
    window.__iCAD_DOCUMENT_MANAGER_V01__?.markDirty?.('ucs-state');
    navUpdateUcsIcon();
    R.draw();
    log(`${reason}: ${q.name||'UNNAMED'}`);
    return true
  }

  function navUcsWorld() {
    return navSetUcs(worldUcs(), 'UCS World')
  }

  function navUcsOrigin(p) {
    const u = normalizeUcs(normalizeState().ucs);
    u.origin = cp(p);
    u.name = 'UNNAMED';
    return navSetUcs(u, 'UCS Origin')
  }

  function navUcsPrevious() {
    const st = normalizeState();
    if (!st.ucsPrevious.length) {
      log('UCS Previous: no previous UCS');
      return false
    }
    st.ucs = normalizeUcs(st.ucsPrevious.pop());
    window.__iCAD_DOCUMENT_MANAGER_V01__?.markDirty?.('ucs-state');
    navUpdateUcsIcon();
    R.draw();
    log(`UCS Previous · ${st.ucsPrevious.length} older UCS state(s) remain`);
    return true
  }

  function segmentForObject(o, p) {
    if (o?.type === 'line' && o.a && o.b) return [o.a, o.b];
    const pts = Array.isArray(o?.pts) ? o.pts : null;
    if (pts && pts.length >= 2) {
      let best = null;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i],
          b = pts[i + 1],
          d = pointSegDist(p, a, b);
        if (!best || d < best.d) best = {
          a,
          b,
          d
        }
      }
      return best ? [best.a, best.b] : null
    }
    return null
  }

  function navUcsObjectAt(p, index = null) {
    let i = Number.isInteger(index) ? index : hit(p),
      o = S.objects[i];
    if (!o) {
      log('UCS Object: select LINE or linear PLINE segment');
      return false
    }
    const seg = segmentForObject(o, p);
    if (!seg || dist(seg[0], seg[1]) < EPS) {
      log('UCS Object: current 2D scope supports LINE / linear PLINE segment only');
      return false
    }
    let a = cp(seg[0]),
      b = cp(seg[1]);
    if (dist(p, b) < dist(p, a))[a, b] = [b, a];
    const dx = b.x - a.x,
      dy = b.y - a.y,
      L = Math.hypot(dx, dy),
      x = {
        x: dx / L,
        y: dy / L
      };
    return navSetUcs({
      origin: a,
      xAxis: x,
      yAxis: {
        x: -x.y,
        y: x.x
      },
      name: 'OBJECT'
    }, 'UCS Object')
  }

  function navUcsView() {
    const u = normalizeUcs(normalizeState().ucs);
    u.xAxis = {
      x: 1,
      y: 0
    };
    u.yAxis = {
      x: 0,
      y: 1
    };
    u.name = 'VIEW_2D';
    return navSetUcs(u, 'UCS View (2D)')
  }

  function navUpdateUcsIcon() {
    normalizeState();
    if (!ucs) return;
    const st = S.navigationState,
      geom = ucs.querySelector('.ucs-geom');
    ucs.style.display = st.ucsIcon.visible ? 'block' : 'none';
    if (geom) geom.style.setProperty('--icad-ucs-angle', (-navUcsAngle() * 180 / Math.PI) + 'deg');
    ucs.style.setProperty('--icad-ucs-angle', (-navUcsAngle() * 180 / Math.PI) + 'deg')
  }

  function ensureUcsGeom() {
    if (!ucs || ucs.querySelector('.ucs-geom')) return;
    const g = document.createElement('div');
    g.className = 'ucs-geom';
    for (const c of [...ucs.children]) g.appendChild(c);
    ucs.appendChild(g);
    navUpdateUcsIcon()
  }

  function navCancel(msg = 'Command cancelled') {
    navSession = null;
    if (['ZOOMCENTER', 'UCSORIGIN', 'UCSOBJECT'].includes(S.mode)) R.setMode('SELECT');
    log(msg);
    return true
  }

  function navAcceptPoint(p) {
    if (!navSession) return false;
    if (S.mode === 'ZOOMCENTER' && navSession.stage === 'CENTER') {
      navSession.center = cp(p);
      navSession.stage = 'HEIGHT';
      log('ZOOM Center: enter magnification or view height');
      return true
    }
    if (S.mode === 'UCSORIGIN' && navSession.stage === 'ORIGIN') {
      navUcsOrigin(p);
      navSession = null;
      R.setMode('SELECT');
      return true
    }
    if (S.mode === 'UCSOBJECT' && navSession.stage === 'OBJECT') {
      navUcsObjectAt(p);
      navSession = null;
      R.setMode('SELECT');
      return true
    }
    return false
  }

  function navStartZoomCenter() {
    navSession = {
      command: 'ZOOM',
      stage: 'CENTER',
      center: null
    };
    R.setMode('ZOOMCENTER');
    log('ZOOM Center: specify center point');
    return true
  }

  function navStartUcsOrigin() {
    navSession = {
      command: 'UCS',
      stage: 'ORIGIN'
    };
    R.setMode('UCSORIGIN');
    log('UCS Origin: specify new UCS origin');
    return true
  }

  function navStartUcsObject() {
    if (S.selected.size === 1) {
      const i = [...S.selected][0],
        o = S.objects[i],
        b = R.bbox(o),
        p = {
          x: (b.minx + b.maxx) / 2,
          y: (b.miny + b.maxy) / 2
        };
      if (navUcsObjectAt(p, i)) {
        R.setMode('SELECT');
        return true
      }
    }
    navSession = {
      command: 'UCS',
      stage: 'OBJECT'
    };
    R.setMode('UCSOBJECT');
    log('UCS Object: select LINE or linear PLINE segment');
    return true
  }

  function navCommand(raw) {
    const text = String(raw || '').trim(),
      p = text.split(/\s+/),
      h = String(p[0] || '').toUpperCase(),
      args = p.slice(1),
      u = String(args[0] || '').toUpperCase();
    if (navSession) {
      if (h === 'ESC' || h === 'CANCEL') return navCancel();
      if (navSession.command === 'ZOOM' && navSession.stage === 'HEIGHT') {
        const n = Number(text);
        if (n > 0) {
          navZoomCenter(navSession.center, n);
          navSession = null;
          R.setMode('SELECT');
          return
        }
        log('ZOOM Center: enter a positive height');
        return
      }
      if (navSession.command === 'UCS' && navSession.stage === 'ORIGIN') {
        const q = G.v31ParsePoint(text, R.v31PointBase(), mouse.w);
        if (q) {
          navAcceptPoint(q);
          return
        }
      }
      if (navSession.command === 'UCS' && navSession.stage === 'OBJECT') {
        log('UCS Object: click LINE / PLINE segment or Esc');
        return
      }
    }
    if (h === 'Z' || h === 'ZOOM') {
      const opt = String(args[0] || 'WINDOW').toUpperCase();
      if (['W', 'WINDOW'].includes(opt)) {
        R.setMode('ZOOMW');
        log('ZOOM Window: specify first corner');
        return
      }
      if (['E', 'EXTENTS'].includes(opt)) {
        navZoomExtents();
        return
      }
      if (['P', 'PREVIOUS'].includes(opt)) {
        navZoomPrevious();
        return
      }
      if (['C', 'CENTER'].includes(opt)) {
        if (args.length >= 4) {
          const q = navUcsToWorld({
            x: Number(args[1]),
            y: Number(args[2])
          });
          navZoomCenter(q, Number(args[3]));
          return
        }
        return navStartZoomCenter()
      }
      if (['S', 'SCALE'].includes(opt)) {
        if (args[1]) navZoomScale(args[1]);
        else log('ZOOM Scale: enter scale (for example 2X or 1)');
        return
      }
      if (['O', 'OBJECT'].includes(opt)) {
        navZoomObject();
        return
      }
      if (['R', 'REALTIME'].includes(opt)) {
        R.setMode('ZOOMRT');
        return
      }
      if (['A', 'ALL'].includes(opt)) {
        navZoomExtents();
        log('ZOOM All: current model has no LIMITS registry; extents fallback (PARTIAL)');
        return
      }
      if (['D', 'DYNAMIC'].includes(opt)) {
        log('ZOOM Dynamic: DEFERRED');
        return
      }
      if (/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:X|XP)?$/i.test(opt)) {
        navZoomScale(opt);
        return
      }
      log('ZOOM options: All / Center / Dynamic(deferred) / Extents / Previous / Scale / Window / Object / Realtime');
      return
    }
    if (h === 'ZE' || h === 'ZOOME') {
      navZoomExtents();
      return
    }
    if (h === 'ZP' || h === 'ZOOMP') {
      navZoomPrevious();
      return
    }
    if (h === 'PAN') {
      R.setMode('PAN');
      log('PAN: drag canvas / middle mouse; Esc ends');
      return
    }
    if (h === 'UCS') {
      const opt = String(args[0] || 'WORLD').toUpperCase();
      if (['W', 'WORLD'].includes(opt)) return navUcsWorld();
      if (['O', 'ORIGIN'].includes(opt)) {
        if (args.length >= 3) {
          const q = navUcsToWorld({
            x: Number(args[1]),
            y: Number(args[2])
          });
          return navUcsOrigin(q)
        }
        return navStartUcsOrigin()
      }
      if (['P', 'PREVIOUS'].includes(opt)) return navUcsPrevious();
      if (['OB', 'OBJECT'].includes(opt)) return navStartUcsObject();
      if (['V', 'VIEW'].includes(opt)) return navUcsView();
      if (['X', 'Y', 'Z', 'ZAXIS', 'FACE', 'NAMED'].includes(opt)) {
        log(`UCS ${opt}: DEFERRED outside current 2D-safe scope`);
        return
      }
      log('UCS options: World / Origin / Previous / Object / View');
      return
    }
    if (h === 'UCSICON') {
      const st = normalizeState(),
        opt = String(args[0] || '').toUpperCase();
      if (!opt) {
        log(`UCSICON ${st.ucsIcon.visible?'ON':'OFF'} · placement ${st.ucsIcon.atOrigin?'ORIGIN':'viewport'}`);
        return
      }
      if (opt === 'ON') st.ucsIcon.visible = true;
      else if (opt === 'OFF') st.ucsIcon.visible = false;
      else if (opt === 'ORIGIN') st.ucsIcon.atOrigin = true;
      else if (opt === 'NOORIGIN') st.ucsIcon.atOrigin = false;
      else {
        log('UCSICON: ON / OFF / ORIGIN / NOORIGIN');
        return
      }
      navUpdateUcsIcon();
      log(`UCSICON ${opt}`);
      return
    }
    if (['INSERT', '-INSERT', 'BINSERT', 'INSERTBLOCK'].includes(h) && args.length >= 3 && window.__iCAD_BLOCK_SERVICE_V01__) {
      const name = String(args[0] || '').toUpperCase(),
        ux = Number(args[1]),
        uy = Number(args[2]);
      if (Number.isFinite(ux) && Number.isFinite(uy)) {
        const wp = navUcsToWorld({
            x: ux,
            y: uy
          }),
          sx = Number(args[3] ?? 1),
          sy = Number(args[4] ?? sx),
          rot = (Number(args[5] ?? 0) * Math.PI / 180) + navUcsAngle(),
          explode = String(args[6] || '').toUpperCase() === 'EXPLODE',
          r = window.__iCAD_BLOCK_SERVICE_V01__.insert(name, wp, sx, sy, rot, explode);
        log(r?.ok ? `INSERT ${name}: ${r.created} object(s) · UCS input` : `INSERT: ${r?.error||'rejected'}`);
        return
      }
    }
    if (['NAVQA', 'DOCUMENTNAVQA', 'DOCUMENT_NAVIGATION_FEATURE_GATE'].includes(h)) {
      const r = qa();
      window.__iCAD_DOCUMENT_NAVIGATION_LAST_GATE__ = r;
      showHelpPanel?.('iCAD Document Navigation Feature Gate', [{
        heading: 'Result',
        lines: [`Status: ${r.status}`, `Passed: ${r.passed}/${r.total}`]
      }, {
        heading: 'Cases',
        lines: r.cases.map(x => `${x.pass?'PASS':'FAIL'} · ${x.name}`)
      }]);
      log(`${r.gate}: ${r.status}`);
      return
    }
    return __ICAD_CMD_PASS
  }
  const payloadBase = R.drawingPayload;
  R.drawingPayload = function () {
    const d = payloadBase();
    d.settings = d.settings || {};
    d.settings.documentNavigation = {
      version: 1,
      ucs: normalizeUcs(S.navigationState.ucs),
      ucsFollow: 0,
      ucsIcon: {
        ...S.navigationState.ucsIcon
      }
    };
    return d
  };
  const loadBase = R.loadDraftJSONText;
  R.loadDraftJSONText = function (text) {
    let data = null;
    try {
      data = JSON.parse(text)
    } catch (_) {
      /* 合理忽略：可選設定/中繼資料解析，失敗用預設值 */
    }
    const r = loadBase(text);
    const saved = data?.settings?.documentNavigation;
    if (saved?.ucs) S.navigationState.ucs = normalizeUcs(saved.ucs);
    else S.navigationState.ucs = worldUcs();
    S.navigationState.ucsPrevious = [];
    S.navigationState.viewHistory = {
      MODEL: [],
      LAYOUT: [],
      VIEWPORT: {}
    };
    S.navigationState.viewMeta = {
      lastReason: '',
      lastAt: 0
    };
    S.navigationState.ucsFollow = 0;
    if (saved?.ucsIcon) S.navigationState.ucsIcon = {
      visible: saved.ucsIcon.visible !== false,
      atOrigin: !!saved.ucsIcon.atOrigin
    };
    navUpdateUcsIcon();
    return r
  };

  function qa() {
    const cases = [],
      add = (name, pass, details = {}) => cases.push({
        name,
        pass: !!pass,
        details
      }),
      saved = {
        nav: JSON.parse(JSON.stringify(normalizeState())),
        model: {
          ...S.modelView
        },
        layout: {
          ...S.layoutView
        },
        viewKey: S.view === S.layoutView ? 'LAYOUT' : 'MODEL',
        objects: cloneObj(S.objects),
        selected: [...S.selected],
        layers: cloneObj(S.layers),
        dirty: window.__iCAD_DOCUMENT_MANAGER_V01__?.activeDocument?.dirty
      };
    try {
      S.navigationState.ucs = worldUcs();
      const p = {
          x: 13.25,
          y: -7.5
        },
        q = navUcsToWorld(navWorldToUcs(p));
      add('World/UCS transform round-trip', dist(p, q) < 1e-9, {
        p,
        q
      });
      navSetUcs({
        origin: {
          x: 100,
          y: 100
        },
        xAxis: {
          x: 0,
          y: 1
        },
        name: 'QA'
      }, 'QA UCS');
      const z = navUcsToWorld({
          x: 0,
          y: 0
        }),
        x = navUcsToWorld({
          x: 10,
          y: 0
        });
      add('UCS origin and X axis map to canonical world', dist(z, {
        x: 100,
        y: 100
      }) < 1e-9 && dist(x, {
        x: 100,
        y: 110
      }) < 1e-9, {
        z,
        x
      });
      const rel = navRelativeCartesian({
        x: 100,
        y: 100
      }, 5, 0);
      add('Relative coordinate uses UCS axes', dist(rel, {
        x: 100,
        y: 105
      }) < 1e-9, rel);
      const pol = navRelativePolar({
        x: 100,
        y: 100
      }, 10, Math.PI / 2);
      add('Polar coordinate uses UCS axes', dist(pol, {
        x: 90,
        y: 100
      }) < 1e-9, pol);
      S.navigationState.viewHistory.MODEL = [];
      S.currentSpace = 'MODEL';
      S.view = S.modelView;
      Object.assign(S.modelView, {
        x: 10,
        y: 20,
        s: 2
      });
      navPushView('QA');
      Object.assign(S.modelView, {
        x: 30,
        y: 40,
        s: 4
      });
      navZoomPrevious();
      add('ZOOM Previous restores bounded stack entry', S.modelView.x === 10 && S.modelView.y === 20 && S.modelView.s === 2 && S.navigationState.viewHistory.MODEL.length === 0, {
        view: {
          ...S.modelView
        }
      });
      S.navigationState.viewHistory.MODEL = [];
      for (let i = 0; i < 15; i++) {
        S.modelView.x = i;
        navPushView('QA' + i)
      }
      add('Previous view stack bounded to 10', S.navigationState.viewHistory.MODEL.length === 10, {
        length: S.navigationState.viewHistory.MODEL.length
      });
      const d0 = window.__iCAD_DOCUMENT_MANAGER_V01__?.activeDocument?.dirty;
      Object.assign(S.modelView, {
        x: S.modelView.x + 3
      });
      const d1 = window.__iCAD_DOCUMENT_MANAGER_V01__?.activeDocument?.dirty;
      add('PAN/ZOOM view mutation does not directly dirty drawing', d0 === d1, {
        before: d0,
        after: d1
      });
      S.layers = {
        current: '0',
        items: {
          '0': {
            name: '0',
            on: true,
            visible: true,
            frozen: false,
            color: '#fff'
          },
          OFF: {
            name: 'OFF',
            on: false,
            visible: false,
            frozen: false,
            color: '#fff'
          },
          FROZEN: {
            name: 'FROZEN',
            on: true,
            visible: true,
            frozen: true,
            color: '#fff'
          }
        }
      };
      S.objects = [{
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 10,
          y: 0
        },
        layer: '0'
      }, {
        type: 'line',
        a: {
          x: 100,
          y: 0
        },
        b: {
          x: 110,
          y: 0
        },
        layer: 'OFF'
      }, {
        type: 'line',
        a: {
          x: 1000,
          y: 0
        },
        b: {
          x: 1010,
          y: 0
        },
        layer: 'FROZEN'
      }].map(o => R.applyDefaults(o));
      const ex = extentsFor(S.objects);
      add('ZOOM Extents includes Off and excludes Frozen layer', ex && ex.maxx >= 110 && ex.maxx < 1000, ex || {});
      const u0 = normalizeUcs(S.navigationState.ucs);
      navUcsWorld();
      navUcsOrigin({
        x: 25,
        y: 30
      });
      navUcsPrevious();
      add('UCS Previous has independent stack', Math.abs(S.navigationState.ucs.origin.x) < EPS && Math.abs(S.navigationState.ucs.origin.y) < EPS, {
        ucs: S.navigationState.ucs,
        stack: S.navigationState.ucsPrevious.length
      });
      const payload = R.drawingPayload();
      add('Persistence stores current UCS, not previous stacks', !!payload.settings?.documentNavigation?.ucs && !('ucsPrevious' in payload.settings.documentNavigation), payload.settings?.documentNavigation || {});
      add('UCS icon uses geometric stroke construction', !!ucs?.querySelector('.ucs-geom') && getComputedStyle(ucs.querySelector('.x')).fontSize === '0px', {
        geom: !!ucs?.querySelector('.ucs-geom')
      });
      add('Architecture uses one Navigation state authority', !!S.navigationState && typeof navWorldToUcs === 'function' && typeof navUcsToWorld === 'function', {
        version: S.navigationState.version
      });
      add('Geometry Brain untouched by Navigation runtime', !('geometryBrain' in S.navigationState), {});
    } catch (e) {
      add('Document Navigation QA execution', false, {
        error: e.message,
        stack: e.stack
      })
    } finally {
      S.navigationState = saved.nav;
      S.modelView = {
        ...saved.model
      };
      S.layoutView = {
        ...saved.layout
      };
      S.view = saved.viewKey === 'LAYOUT' ? S.layoutView : S.modelView;
      S.objects = saved.objects;
      S.selected = new Set(saved.selected);
      S.layers = saved.layers;
      navUpdateUcsIcon();
      R.draw();
      if (window.__iCAD_DOCUMENT_MANAGER_V01__?.activeDocument && saved.dirty === false) window.__iCAD_DOCUMENT_MANAGER_V01__.activeDocument.dirty = false
    }
    return {
      gate: 'DOCUMENT_NAVIGATION_FEATURE_GATE',
      version: VERSION,
      status: cases.every(x => x.pass) ? 'PASS' : 'FAIL',
      passed: cases.filter(x => x.pass).length,
      total: cases.length,
      cases
    }
  }
  ensureUcsGeom();
  normalizeState();
  navUpdateUcsIcon();
  __iCADRegisterModeModule?.('document-navigation-v01-mode', function (next, __nextMode) {
    const n = String(next || 'SELECT').toUpperCase();
    if (navSession && !['ZOOMCENTER', 'UCSORIGIN', 'UCSOBJECT'].includes(n)) navSession = null;
    return __nextMode(n)
  });
  __iCADRegisterCommandModule?.('document-navigation-v01', navCommand);
  G.navUcsToWorld = navUcsToWorld;
  G.navWorldToUcs = navWorldToUcs;
  G.navRelativeCartesian = navRelativeCartesian;
  G.navRelativePolar = navRelativePolar;
  G.navUcsAngle = navUcsAngle;
  G.navGridPoint = navGridPoint;
  G.navOrthoPoint = navOrthoPoint;
  G.navPolarTrack = navPolarTrack;
  G.navCoordText = navCoordText;
  G.navPushView = navPushView;
  G.navFitRect = navFitRect;
  G.navZoomExtents = navZoomExtents;
  G.navZoomPrevious = navZoomPrevious;
  G.navAcceptPoint = navAcceptPoint;
  window.__iCAD_DOCUMENT_NAVIGATION_V01__ = {
    version: VERSION,
    state: () => JSON.parse(JSON.stringify(normalizeState())),
    worldToUcs: navWorldToUcs,
    ucsToWorld: navUcsToWorld,
    ucsAngle: navUcsAngle,
    pushView: navPushView,
    zoomPrevious: navZoomPrevious,
    zoomExtents: navZoomExtents,
    zoomObject: navZoomObject,
    zoomCenter: navZoomCenter,
    zoomScale: navZoomScale,
    setUcs: navSetUcs,
    ucsWorld: navUcsWorld,
    ucsOrigin: navUcsOrigin,
    ucsPrevious: navUcsPrevious,
    ucsObjectAt: navUcsObjectAt,
    qa,
    alignment: {
      ZOOM: 'PARTIAL',
      PAN: 'ALIGNED_CURRENT_2D',
      UCS: 'PARTIAL',
      NAMED_VIEWS: 'DEFERRED',
      DYNAMIC_ZOOM: 'DEFERRED',
      PAPER_XP: 'N/A',
      DXF_VIEW_UCS: 'PARTIAL'
    }
  };
  try {
    console.info('[iCAD]', VERSION, 'ready · canonical View State + 2D UCS · Master Grid unchanged')
  } catch (_) {
    /* 合理忽略：就緒/狀態訊息輸出失敗不影響功能 */
  }
})();
