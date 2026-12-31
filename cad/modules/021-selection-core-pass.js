// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __iCADInputRouter,
  __iCADModeSnapshot,
  __iCADRegisterModeModule,
  activeEditObjects,
  addSelectionWithGroup,
  arcData,
  arcSweepData,
  dist,
  ensureObjectLayer,
  log,
  mouse,
  rememberSelection,
  scr,
  selbox,
  wrap,
  zoomToRect
} from '../platform/core/core.js';

(() => {
  'use strict';
  const SELECTION_CORE_VERSION = 'iCAD 3.1 Professional Selection Core Pass 1';
  const selectionCoreState = {
    commandStart: null,
    spaceSets: new Map(),
    cycleTimer: 0
  };

  function selectionScopeKey() {
    return (S.currentSpace === 'MODEL' || S.viewportEdit) ? 'MODEL' : `LAYOUT:${S.layouts.current||'Layout'}`
  }

  function validSelectionForActive(list) {
    const arr = activeEditObjects();
    return new Set((list || []).filter(i => Number.isInteger(i) && i >= 0 && i < arr.length && arr[i] && R.isObjectVisible(arr[i])))
  }

  function saveScopeSelection(key = selectionScopeKey()) {
    selectionCoreState.spaceSets.set(key, [...S.selected])
  }

  function restoreScopeSelection(key = selectionScopeKey()) {
    S.selected = validSelectionForActive(selectionCoreState.spaceSets.get(key) || []);
    R.draw()
  }
  saveScopeSelection();

  /* Command cancellation restores the pre-command selection. Successful commands keep result selection. */
  const selectionSetModeBase = __iCADModeSnapshot();
  __iCADRegisterModeModule('selectionSetModeBase', function (m, __nextMode) {
    const next = String(m || 'SELECT').toUpperCase();
    if (S.mode === 'SELECT' && next !== 'SELECT' && !['PAN', 'ZOOMW'].includes(next)) selectionCoreState.commandStart = [...S.selected];
    return __nextMode(next)
  });
  const selectionCancelBase = R.cancelActiveCommandToSelect;
  R.cancelActiveCommandToSelect = function (msg = 'Cancel') {
    const wasCommand = S.mode !== 'SELECT',
      before = wasCommand && selectionCoreState.commandStart ? [...selectionCoreState.commandStart] : null;
    const r = selectionCancelBase(msg);
    if (before) {
      S.selected = validSelectionForActive(before);
      R.draw();
      log(`${msg} · selection restored (${S.selected.size})`)
    }
    selectionCoreState.commandStart = null;
    saveScopeSelection();
    return r
  };
  const selectionEndBase = R.v31EndCommand;
  R.v31EndCommand = function (message = 'Command complete') {
    const r = selectionEndBase(message);
    selectionCoreState.commandStart = null;
    saveScopeSelection();
    return r
  };
  const selectionUndoBase = R.cadUndo,
    selectionRedoBase = R.cadRedo;
  R.cadUndo = function () {
    const r = selectionUndoBase();
    saveScopeSelection();
    return r
  };
  R.cadRedo = function () {
    const r = selectionRedoBase();
    saveScopeSelection();
    return r
  };

  /* Model and each Layout retain independent selection sets. */
  const switchModelBase = R.switchToModelSpace,
    switchLayoutBase = R.switchToLayoutSpace,
    enterVpBase = R.enterViewportEdit,
    exitVpBase = R.exitViewportEdit;
  R.switchToModelSpace = function () {
    saveScopeSelection();
    const r = switchModelBase();
    restoreScopeSelection('MODEL');
    log(`MODEL: selection restored ${S.selected.size}`);
    return r
  };
  R.switchToLayoutSpace = function (doFit = false) {
    saveScopeSelection();
    const r = switchLayoutBase(doFit);
    restoreScopeSelection(`LAYOUT:${S.layouts.current||'Layout'}`);
    log(`LAYOUT: selection restored ${S.selected.size}`);
    return r
  };
  R.enterViewportEdit = function (idx = S.activeViewportIndex) {
    saveScopeSelection();
    const r = enterVpBase(idx);
    restoreScopeSelection('MODEL');
    log(`MSPACE: model selection restored ${S.selected.size}`);
    return r
  };
  R.exitViewportEdit = function () {
    if (!S.viewportEdit) return false;
    saveScopeSelection('MODEL');
    const r = exitVpBase();
    S.selected.clear();
    S.selectedViewportIndex = -1;
    window.__iCAD_U1__?.refresh?.(true);
    R.draw();
    log('PSPACE: clean return / selection cleared');
    return r
  };
  const tabModel = document.getElementById('TAB_MODEL'),
    tabLayout = document.getElementById('TAB_LAYOUT');
  if (tabModel) tabModel.addEventListener('click', e => {
    e.preventDefault();
    e.stopImmediatePropagation();
    R.switchToModelSpace()
  }, true);
  if (tabLayout) tabLayout.addEventListener('click', e => {
    e.preventDefault();
    e.stopImmediatePropagation();
    R.switchToLayoutSpace(true)
  }, true);

  /* Locked layers remain selectable, but grips are visibly locked and cannot start editing.
     Grip DOM: pooled nodes (shallow-cloned from one prototype), updated
     in place and re-attached through a single DocumentFragment, instead
     of createElement/appendChild per grip per frame. Off-canvas grips
     are culled (they cannot be seen or pointer-hit; grip hit-testing is
     geometric). Node identity is not part of the contract: classes,
     dataset and positions match the previous per-frame rebuild. */
  const gripPool = [];
  const gripProto = document.createElement('div');
  gripProto.className = 'grip';
  gripProto.style.display = 'block';
  R.drawGrips = function () {
    document.querySelectorAll('.grip').forEach(x => {
      if (!x._gripPool) x.remove()
    });
    if (!S.gripSettings.model) {
      for (const d of gripPool) if (d.isConnected) d.remove();
      return
    }
    const active = S.v31GripSession?.hotGrips || G.v313State.hotGrips;
    const hotIds = new Set();
    if (active) for (const h of active) hotIds.add(G.v313GripId(h));
    const hoverId = S.modelGripHover ? G.v313GripId(S.modelGripHover) : null;
    const frag = document.createDocumentFragment();
    let k = 0;
    for (const i of S.selected) {
      const o = S.objects[i];
      if (!o || !R.isObjectVisible(o)) continue;
      const locked = R.isObjectLocked(o);
      for (const g of R.v31GripPoints(o)) {
        const s = scr(g.p);
        if (s.x < -24 || s.y < -24 || s.x > S.W + 24 || s.y > S.H + 24) continue;
        const gid = `${i}|${g.kind||''}|${g.key||''}|${Number.isFinite(g.index)?g.index:''}|${Number.isFinite(g.segment)?g.segment:''}`;
        let d = gripPool[k];
        if (!d) {
          d = gripProto.cloneNode(false);
          d._gripPool = true;
          gripPool[k] = d
        }
        k++;
        const cls = 'grip' + (g.kind === 'segment-mid' ? ' segment' : '') + (locked ? ' locked' : '') + (!locked && hotIds.has(gid) ? ' hot v313-multihot' : '') + (!locked && hoverId === gid ? ' hover-captured' : '');
        const key = gid + '|' + cls + '|' + s.x + '|' + s.y;
        if (d._gripKey !== key) {
          d._gripKey = key;
          d.className = cls;
          d.style.left = s.x + 'px';
          d.style.top = s.y + 'px';
          d.dataset.index = String(i);
          d.dataset.gid = gid;
          d.dataset.kind = g.kind || '';
          d.dataset.locked = locked ? '1' : '0';
          if (d.hasAttribute('data-tip')) d.removeAttribute('data-tip')
        }
        if (!d.isConnected) frag.appendChild(d)
      }
    }
    for (let j = k; j < gripPool.length; j++) {
      const d = gripPool[j];
      if (d.isConnected) d.remove()
    }
    if (frag.childNodes.length) wrap.appendChild(frag)
  };
  const startGripSelectionBase = R.startModelGripDrag;
  R.startModelGripDrag = function (hit, p) {
    const o = S.objects[hit?.index];
    if (!o) return false;
    if (R.isObjectLocked(o)) {
      log(`GRIP: ${ensureObjectLayer(o)} layer locked; editing unavailable`);
      R.draw();
      return false
    }
    return startGripSelectionBase(hit, p)
  };

  /* Selection cycling prompt/list and Shift+Space cycling. */
  const cycleBox = document.createElement('div');
  cycleBox.id = 'icadSelectionCycle';
  wrap.appendChild(cycleBox);

  function objectCycleLabel(i) {
    const o = S.objects[i] || {};
    return `${String(o.type||'OBJECT').toUpperCase()} · ${ensureObjectLayer(o)}`
  }

  function hideCycleBox() {
    cycleBox.style.display = 'none';
    clearTimeout(selectionCoreState.cycleTimer)
  }

  function chooseCycleIndex(pos) {
    if (!S.selectionCycle.indices.length) return;
    S.selectionCycle.cursor = ((pos % S.selectionCycle.indices.length) + S.selectionCycle.indices.length) % S.selectionCycle.indices.length;
    const i = S.selectionCycle.indices[S.selectionCycle.cursor];
    rememberSelection();
    S.selected.clear();
    addSelectionWithGroup(i);
    R.draw();
    showCycleBox();
    log(`Selection cycling ${S.selectionCycle.cursor+1}/${S.selectionCycle.indices.length}: ${objectCycleLabel(i)}`)
  }

  function showCycleBox() {
    if (!S.selectionCycle.indices || S.selectionCycle.indices.length < 2) {
      hideCycleBox();
      return
    }
    cycleBox.innerHTML = `<div class="sc-head"><strong>重疊物件</strong><span>${S.selectionCycle.cursor+1}/${S.selectionCycle.indices.length}</span></div>${S.selectionCycle.indices.map((i,n)=>`<button class="sc-row ${n===S.selectionCycle.cursor?'current':''}" data-cycle-pos="${n}"><span class="sc-no">${n+1}</span><span>${objectCycleLabel(i)}</span></button>`).join('')}<div class="sc-foot">Shift+Space 循環；點選清單指定物件</div>`;
    cycleBox.querySelectorAll('[data-cycle-pos]').forEach(b => b.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      chooseCycleIndex(Number(b.dataset.cyclePos))
    });
    const w = cycleBox.offsetWidth || 230,
      h = cycleBox.offsetHeight || 90;
    cycleBox.style.left = Math.max(5, Math.min(S.W - w - 5, mouse.x + 14)) + 'px';
    cycleBox.style.top = Math.max(5, Math.min(S.H - h - 5, mouse.y + 14)) + 'px';
    cycleBox.style.display = 'block';
    clearTimeout(selectionCoreState.cycleTimer);
    selectionCoreState.cycleTimer = setTimeout(hideCycleBox, 4500)
  }
  const cyclePickSelectionBase = R.cyclePick;
  R.cyclePick = function (p) {
    const i = cyclePickSelectionBase(p);
    if (S.selectionCycle.indices.length > 1) showCycleBox();
    else hideCycleBox();
    return i
  };
  __iCADInputRouter.register('legacy-key-10513', e => {
    if (e.target?.closest?.('input, textarea, select, [contenteditable], [aria-modal="true"], .u1-property-shell')) return;
    if (e.key === ' ' && e.shiftKey && S.mode === 'SELECT' && S.selectionCycle.indices?.length > 1) {
      e.preventDefault();
      e.stopImmediatePropagation();
      chooseCycleIndex(S.selectionCycle.cursor + 1)
    }
  }, 'capture', 1000);
  wrap.addEventListener('mouseleave', () => {
    if (!S.selectionCycle.indices?.length) hideCycleBox()
  });

  /* Exact geometry tests for Window/Crossing selection. */
  const eps = 1e-7;

  function pointInSelectionRect(p, r) {
    return p.x >= r.minx - eps && p.x <= r.maxx + eps && p.y >= r.miny - eps && p.y <= r.maxy + eps
  }

  function rectCorners(r) {
    return [{
      x: r.minx,
      y: r.miny
    }, {
      x: r.maxx,
      y: r.miny
    }, {
      x: r.maxx,
      y: r.maxy
    }, {
      x: r.minx,
      y: r.maxy
    }]
  }

  function orient(a, b, c) {
    return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  }

  function onSeg(a, b, p) {
    return Math.abs(orient(a, b, p)) < eps && p.x >= Math.min(a.x, b.x) - eps && p.x <= Math.max(a.x, b.x) + eps && p.y >= Math.min(a.y, b.y) - eps && p.y <= Math.max(a.y, b.y) + eps
  }

  function segmentsMeet(a, b, c, d) {
    const o1 = orient(a, b, c),
      o2 = orient(a, b, d),
      o3 = orient(c, d, a),
      o4 = orient(c, d, b);
    if (((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) && ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))) return true;
    return onSeg(a, b, c) || onSeg(a, b, d) || onSeg(c, d, a) || onSeg(c, d, b)
  }

  function segmentMeetsRect(a, b, r) {
    if (pointInSelectionRect(a, r) || pointInSelectionRect(b, r)) return true;
    const c = rectCorners(r);
    return segmentsMeet(a, b, c[0], c[1]) || segmentsMeet(a, b, c[1], c[2]) || segmentsMeet(a, b, c[2], c[3]) || segmentsMeet(a, b, c[3], c[0])
  }

  function ellipsePoint(o, t) {
    return window.__iCAD_CURVE_GEOMETRY_V05__?.ellipsePoint?.(o, t) || {
      x: o.c.x + (o.rx || 0) * Math.cos(t),
      y: o.c.y + (o.ry || 0) * Math.sin(t)
    }
  }

  function arcSamplePoints(o, n = 48) {
    const ad = arcData(o);
    if (!ad) return [o.a, o.m, o.b].filter(Boolean);
    const sw = arcSweepData(ad),
      pts = [];
    for (let i = 0; i <= n; i++) {
      const t = sw.ccw ? sw.start + sw.sweep * i / n : sw.start - sw.sweep * i / n;
      pts.push({
        x: ad.c.x + ad.r * Math.cos(t),
        y: ad.c.y + ad.r * Math.sin(t)
      })
    }
    return pts
  }

  function ellipseSamplePoints(o, n = 64) {
    return window.__iCAD_CURVE_GEOMETRY_V05__?.sample?.(o, n) || []
  }

  function linePairs(pts, closed = false) {
    const out = [];
    for (let i = 1; i < pts.length; i++) out.push([pts[i - 1], pts[i]]);
    if (closed && pts.length > 2 && dist(pts[0], pts[pts.length - 1]) > eps) out.push([pts[pts.length - 1], pts[0]]);
    return out
  }

  function objectSelectionSegments(o) {
    if (!o) return [];
    if (o.type === 'line') return [
      [o.a, o.b]
    ];
    if (o.type === 'xline') {
      const dx = o.b.x - o.a.x,
        dy = o.b.y - o.a.y,
        len = Math.hypot(dx, dy) || 1,
        s = 1e6;
      return [
        [{
          x: o.a.x - dx / len * s,
          y: o.a.y - dy / len * s
        }, {
          x: o.a.x + dx / len * s,
          y: o.a.y + dy / len * s
        }]
      ]
    }
    if (o.type === 'spline') return linePairs(window.__iCAD_CURVE_GEOMETRY_V05__?.sample?.(o, 96) || o.pts || [], !!o.closed);
    if (o.type === 'pline' || o.type === 'polygon' || o.type === 'revision' || o.type === 'sketch' || o.type === 'boundary' || o.type === 'region') return linePairs(o.pts || [], !!o.closed || o.type === 'polygon' || o.type === 'region');
    if (o.type === 'rect' || o.type === 'table' || o.type === 'image' || o.type === 'wipeout') {
      const b = R.bbox(o),
        p = rectCorners(b);
      return [
        [p[0], p[1]],
        [p[1], p[2]],
        [p[2], p[3]],
        [p[3], p[0]]
      ]
    }
    if (o.type === 'arc') return linePairs(arcSamplePoints(o));
    if (o.type === 'ellipse' || o.type === 'ellipsearc') return linePairs(ellipseSamplePoints(o), o.type === 'ellipse');
    if (o.type === 'circle') {
      const pts = [];
      for (let i = 0; i <= 64; i++) {
        const t = Math.PI * 2 * i / 64;
        pts.push({
          x: o.c.x + o.r * Math.cos(t),
          y: o.c.y + o.r * Math.sin(t)
        })
      }
      return linePairs(pts, true)
    }
    if (o.type === 'donut') {
      const out = [];
      for (const rr of [o.r1, o.r2]) {
        const pts = [];
        for (let i = 0; i <= 64; i++) {
          const t = Math.PI * 2 * i / 64;
          pts.push({
            x: o.c.x + rr * Math.cos(t),
            y: o.c.y + rr * Math.sin(t)
          })
        }
        out.push(...linePairs(pts, true))
      }
      return out
    }
    if (o.type === 'block') {
      try {
        return R.blockWorldObjects(o).flatMap(objectSelectionSegments)
      } catch (e) {
        /* 合理忽略：逐物件選取探測，失敗視為未選中 */
      }
    }
    const b = R.bbox(o),
      p = rectCorners(b);
    return [
      [p[0], p[1]],
      [p[1], p[2]],
      [p[2], p[3]],
      [p[3], p[0]]
    ]
  }

  function circleCurveMeetsRect(c, radius, r) {
    const x = Math.max(r.minx, Math.min(c.x, r.maxx)),
      y = Math.max(r.miny, Math.min(c.y, r.maxy)),
      minD = Math.hypot(c.x - x, c.y - y),
      maxD = Math.max(...rectCorners(r).map(p => dist(c, p)));
    return minD <= radius + eps && maxD >= radius - eps
  }

  function objectInsideSelectionRect(o, r) {
    if (!o) return false;
    if (o.type === 'point') return pointInSelectionRect(o.p, r);
    if (o.type === 'circle') return pointInSelectionRect({
      x: o.c.x - o.r,
      y: o.c.y - o.r
    }, r) && pointInSelectionRect({
      x: o.c.x + o.r,
      y: o.c.y + o.r
    }, r);
    if (o.type === 'donut') return pointInSelectionRect({
      x: o.c.x - o.r2,
      y: o.c.y - o.r2
    }, r) && pointInSelectionRect({
      x: o.c.x + o.r2,
      y: o.c.y + o.r2
    }, r);
    if (o.type === 'ellipse' || o.type === 'ellipsearc' || o.type === 'spline') {
      const b = window.__iCAD_CURVE_GEOMETRY_V05__?.bbox?.(o);
      return !!b && pointInSelectionRect({
        x: b.minx,
        y: b.miny
      }, r) && pointInSelectionRect({
        x: b.maxx,
        y: b.maxy
      }, r)
    };
    const segs = objectSelectionSegments(o);
    if (segs.length) return segs.every(s => pointInSelectionRect(s[0], r) && pointInSelectionRect(s[1], r));
    const b = R.bbox(o);
    return b.minx >= r.minx && b.maxx <= r.maxx && b.miny >= r.miny && b.maxy <= r.maxy
  }

  function objectCrossesSelectionRect(o, r) {
    if (!o) return false;
    if (objectInsideSelectionRect(o, r)) return true;
    if (o.type === 'point') return pointInSelectionRect(o.p, r);
    if (o.type === 'circle') return circleCurveMeetsRect(o.c, o.r, r);
    if (o.type === 'donut') return circleCurveMeetsRect(o.c, o.r1, r) || circleCurveMeetsRect(o.c, o.r2, r);
    if (o.type === 'block') {
      try {
        return R.blockWorldObjects(o).some(x => objectCrossesSelectionRect(x, r))
      } catch (e) {
        /* 合理忽略：逐物件選取探測，失敗視為未選中 */
      }
    }
    return objectSelectionSegments(o).some(s => segmentMeetsRect(s[0], s[1], r))
  }

  function objectCrossesSelectionFence(o, pts) {
    if (!o || !Array.isArray(pts) || pts.length < 2) return false;
    const fence = [];
    for (let i = 1; i < pts.length; i++) fence.push([pts[i - 1], pts[i]]);
    if (o.type === 'point') return fence.some(f => onSeg(f[0], f[1], o.p));
    if (o.type === 'block') {
      try {
        return R.blockWorldObjects(o).some(x => objectCrossesSelectionFence(x, pts))
      } catch (e) {
        /* 合理忽略：逐物件選取探測，失敗視為未選中 */
      }
    }
    return objectSelectionSegments(o).some(s => fence.some(f => segmentsMeet(s[0], s[1], f[0], f[1])))
  }
  R.finishSelectionBox = function (p, e = {
    shiftKey: false
  }) {
    if (!S.selectFirst) return;
    const dx = mouse.x - S.selectFirst.sx,
      dy = mouse.y - S.selectFirst.sy;
    if (Math.hypot(dx, dy) < 3) {
      S.selectFirst = null;
      selbox.style.display = 'none';
      R.draw();
      return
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
      zoomToRect(r);
      S.selectFirst = null;
      selbox.style.display = 'none';
      R.setMode('SELECT');
      return
    }
    const remove = !!e.shiftKey || (typeof G.v312State !== 'undefined' && G.v312State.selectionMode === 'REMOVE'),
      add = typeof G.v312State !== 'undefined' && G.v312State.selectionMode === 'ADD';
    rememberSelection();
    if (!remove && !add) S.selected.clear();
    const arr = activeEditObjects(),
      hits = [];
    arr.forEach((o, i) => {
      if (!o || !R.isObjectVisible(o)) return;
      const ok = cross ? objectCrossesSelectionRect(o, r) : objectInsideSelectionRect(o, r);
      if (ok) hits.push(i)
    });
    for (const i of hits) {
      if (remove) S.selected.delete(i);
      else addSelectionWithGroup(i)
    }
    saveScopeSelection();
    log(`${cross?'Crossing geometry':'Window geometry'} ${remove?'removed':'selected'} ${hits.length}; total ${S.selected.size}`);
    S.selectFirst = null;
    selbox.style.display = 'none';
    R.draw()
  };

  window.__iCAD_SELECTION_CORE__ = {
    version: SELECTION_CORE_VERSION,
    state: selectionCoreState,
    scopeKey: selectionScopeKey,
    saveScope: saveScopeSelection,
    restoreScope: restoreScopeSelection,
    inside: objectInsideSelectionRect,
    crosses: objectCrossesSelectionRect,
    fence: objectCrossesSelectionFence,
    showCycle: showCycleBox,
    chooseCycle: chooseCycleIndex
  };
  const title = document.querySelector('.doc-title');
  if (title) title.textContent = 'iCAD 3.1　Professional Selection Core｜DXF 穩定版';
  const badge = document.querySelector('.badge');
  if (badge) badge.textContent = '3.1: Selection Core';
  document.title = 'iCAD 3.1 | Professional Selection Core 完成版';
  log(SELECTION_CORE_VERSION + ' ready');
})();
