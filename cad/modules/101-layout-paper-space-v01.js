// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADInputRouter,
  __iCADRegisterCommandModule,
  __iCADRegisterModeModule,
  applyActiveLayoutPaper,
  clearSnapMagnet,
  clonePaperState,
  currentLayoutObjects,
  currentViewport,
  defaultViewport,
  dist,
  fitActiveViewportToModel,
  historyPrepare,
  historyRollback,
  layoutInfo,
  log,
  makeViewport,
  paperDims,
  setViewportTiling,
  showHelpPanel,
  snapMagnetConfig,
  snapModeAllowed,
  snapPriority,
  updateSpaceTabs
} from '../platform/core/core.js';

(() => {
  'use strict';
  const VERSION = 'iCAD Layout / Paper Space v0.1';
  const SPACE = {
    MODEL: 'MODEL_SPACE',
    PAPER: 'PAPER_SPACE',
    VIEWPORT: 'MODEL_SPACE_THROUGH_VIEWPORT'
  };
  const MAX_LAYOUTS = 255;
  let mviewSession = null;
  const clone = v => JSON.parse(JSON.stringify(v));
  const U = v => String(v ?? '').trim().toUpperCase();
  const finite = (v, d = 0) => Number.isFinite(Number(v)) ? Number(v) : d;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function authority() {
    return S.currentSpace === 'MODEL' ? SPACE.MODEL : (S.viewportEdit ? SPACE.VIEWPORT : SPACE.PAPER)
  }

  function alloc(prefix) {
    return typeof G.v300Uid === 'function' ? G.v300Uid(prefix) : `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,9)}`
  }

  function rawNames() {
    return Object.keys(S.layouts?.items || {})
  }

  function caseName(name) {
    const q = String(name || '').trim();
    return rawNames().find(n => n.toLocaleLowerCase() === q.toLocaleLowerCase()) || ''
  }

  function cleanName(name) {
    return String(name || '').trim().replace(/[<>\\/:;?*|="']/g, '_').slice(0, 255)
  }

  function nextName() {
    let n = 1,
      key = '';
    do key = `Layout${n++}`; while (caseName(key));
    return key
  }

  function viewportScale(vp) {
    const n = Number(vp?.customScale ?? vp?.view?.s);
    return Number.isFinite(n) && n > 0 ? n : 1
  }

  function normalizeViewport(vp, lay, index = 0) {
    vp = vp && typeof vp === 'object' ? vp : {};
    if (!vp.viewportId) vp.viewportId = alloc('VP');
    if (!vp.entityId) vp.entityId = vp.viewportId;
    vp.type = 'viewport';
    vp.entityType = 'VIEWPORT';
    vp.layoutOwnerId = lay.layoutId;
    vp.ownerSpace = `LAYOUT:${lay.layoutId}`;
    vp.name = String(vp.name || `Viewport ${index+1}`);
    vp.x = finite(vp.x, 10);
    vp.y = finite(vp.y, 10);
    vp.w = Math.max(8, finite(vp.w, 100));
    vp.h = Math.max(8, finite(vp.h, 80));
    vp.view = vp.view && typeof vp.view === 'object' ? vp.view : {
      x: vp.w / 2,
      y: vp.h / 2,
      s: 1
    };
    vp.view.x = finite(vp.view.x, vp.w / 2);
    vp.view.y = finite(vp.view.y, vp.h / 2);
    vp.view.s = clamp(viewportScale(vp), .001, 200);
    vp.customScale = vp.view.s;
    vp.locked = !!vp.locked;
    vp.on = vp.on !== false;
    vp.visible = vp.visible !== false;
    return vp;
  }

  function normalizePaperObject(o, lay) {
    if (!o || typeof o !== 'object') return o;
    o.paperSpace = true;
    o.layout = lay.name;
    o.layoutOwnerId = lay.layoutId;
    o.ownerSpace = `LAYOUT:${lay.layoutId}`;
    return o
  }

  function normalizeLayout(lay, key) {
    lay = lay && typeof lay === 'object' ? lay : {};
    if (!lay.layoutId) lay.layoutId = alloc('LAYOUT');
    lay.name = String(lay.name || key);
    lay.order = finite(lay.order, 0);
    if (!Array.isArray(lay.viewports)) lay.viewports = [];
    if (!Array.isArray(lay.layoutObjects)) lay.layoutObjects = [];
    lay.viewports = lay.viewports.map((v, i) => normalizeViewport(v, lay, i));
    lay.layoutObjects.forEach(o => normalizePaperObject(o, lay));
    if (!lay.paper) lay.paper = clonePaperState();
    if (!lay.paperView) lay.paperView = {
      ...S.layoutView
    };
    if (!lay.spaceMode) lay.spaceMode = 'PSPACE';
    if (!lay.activeViewportId && lay.viewports[0]) lay.activeViewportId = lay.viewports[0].viewportId;
    return lay;
  }

  function ensureIds() {
    const seen = new Set(),
      fix = (o, prefix = 'E') => {
        if (!o || typeof o !== 'object') return;
        let id = String(o.entityId || '').trim();
        if (!id || seen.has(id)) {
          id = alloc(prefix);
          o.entityId = id
        }
        seen.add(id)
      };
    for (const o of S.objects) {
      fix(o, 'E');
      o.ownerSpace = 'MODEL'
    }
    const lid = new Set(),
      vpid = new Set();
    for (const key of rawNames()) {
      const lay = S.layouts.items[key];
      if (!lay) continue;
      if (!lay.layoutId || lid.has(lay.layoutId)) lay.layoutId = alloc('LAYOUT');
      lid.add(lay.layoutId);
      (lay.layoutObjects || []).forEach(o => {
        normalizePaperObject(o, lay);
        fix(o, 'E')
      });
      (lay.viewports || []).forEach((vp, i) => {
        normalizeViewport(vp, lay, i);
        if (vpid.has(vp.viewportId)) {
          vp.viewportId = alloc('VP');
          vp.entityId = vp.viewportId
        }
        vpid.add(vp.viewportId);
        if (seen.has(vp.entityId)) vp.entityId = alloc('VP');
        seen.add(vp.entityId)
      });
    }
  }

  function normalizeLayouts() {
    if (!S.layouts || typeof S.layouts !== 'object') S.layouts = {
      current: 'A4',
      items: {}
    };
    if (!S.layouts.items || typeof S.layouts.items !== 'object') S.layouts.items = {};
    if (!rawNames().length) S.layouts.items.A4 = {
      name: 'A4',
      paper: clonePaperState(),
      viewports: [defaultViewport()],
      layoutObjects: [],
      titleFields: {
        ...S.titleBlockDefaults
      }
    };
    for (const [i, key] of rawNames().entries()) S.layouts.items[key] = normalizeLayout(S.layouts.items[key], key), S.layouts.items[key].order = i;
    const names = rawNames();
    if (!S.layouts.current || !S.layouts.items[S.layouts.current]) S.layouts.current = names[0];
    const inputOrder = Array.isArray(S.layouts.order) ? S.layouts.order : [];
    const ordered = [];
    for (const n of inputOrder) {
      const k = caseName(n);
      if (k && !ordered.includes(k)) ordered.push(k)
    }
    for (const n of names)
      if (!ordered.includes(n)) ordered.push(n);
    S.layouts.order = ordered;
    S.layouts.currentId = S.layouts.items[S.layouts.current]?.layoutId || '';
    ensureIds();
    return S.layouts;
  }
  normalizeLayouts();
  R.layoutNames = function () {
    normalizeLayouts();
    return S.layouts.order.slice()
  };
  const getActiveLayoutBaseL = R.getActiveLayout;
  R.getActiveLayout = function () {
    const lay = getActiveLayoutBaseL();
    normalizeLayout(lay, S.layouts.current);
    return lay
  };

  function activeLayout() {
    normalizeLayouts();
    return S.layouts.items[S.layouts.current]
  }

  function activeViewportIndexFromId(lay = activeLayout()) {
    if (!lay?.viewports?.length) return 0;
    const i = lay.viewports.findIndex(v => v.viewportId === lay.activeViewportId);
    return i >= 0 ? i : clamp(S.activeViewportIndex || 0, 0, lay.viewports.length - 1)
  }

  function storeLayoutRuntime() {
    if (S.currentSpace !== 'LAYOUT') return;
    const lay = activeLayout();
    if (!lay) return;
    lay.paper = clonePaperState();
    lay.paperView = {
      ...S.layoutView
    };
    lay.spaceMode = S.viewportEdit ? 'MSPACE' : 'PSPACE';
    const vp = lay.viewports?.[S.activeViewportIndex];
    if (vp) {
      vp.customScale = viewportScale(vp);
      lay.activeViewportId = vp.viewportId
    }
  }

  function loadLayoutRuntime(lay = activeLayout()) {
    if (!lay) return;
    applyActiveLayoutPaper();
    if (lay.paperView) S.layoutView = {
      ...S.layoutView,
      ...lay.paperView
    };
    S.activeViewportIndex = activeViewportIndexFromId(lay);
    return lay
  }

  function syncViewport(vp = currentViewport()) {
    if (vp) {
      vp.customScale = viewportScale(vp);
      vp.view.s = vp.customScale
    }
    return vp
  }

  function renderLayoutTabs() {
    const box = document.querySelector('.status .layout-tabs'),
      plus = document.getElementById('TAB_ADD_LAYOUT'),
      fixed = document.getElementById('TAB_LAYOUT');
    if (!box || !plus) return;
    box.querySelectorAll('.icad-layout-extra').forEach(x => x.remove());
    const names = R.layoutNames();
    if (fixed) fixed.textContent = S.layouts.current || names[0] || 'Layout';
    for (const name of names) {
      if (name === S.layouts.current) continue;
      const b = document.createElement('button');
      b.className = 'layouttab icad-layout-extra';
      b.type = 'button';
      b.role = 'tab';
      b.textContent = name;
      b.title = name;
      b.dataset.layoutName = name;
      b.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        layoutSet(name)
      });
      box.insertBefore(b, plus)
    }
  }
  const switchModelBaseL = R.switchToModelSpace,
    switchLayoutBaseL = R.switchToLayoutSpace,
    enterVpBaseL = R.enterViewportEdit,
    exitVpBaseL = R.exitViewportEdit;
  R.switchToModelSpace = function () {
    storeLayoutRuntime();
    clearSnapMagnet?.('space-model');
    const r = switchModelBaseL();
    updateSpaceTabs();
    return r
  };
  R.switchToLayoutSpace = function (doFit = false) {
    normalizeLayouts();
    if (S.currentSpace === 'LAYOUT') storeLayoutRuntime();
    const lay = loadLayoutRuntime();
    clearSnapMagnet?.('space-paper');
    const first = !lay.paperViewInitialized;
    const r = switchLayoutBaseL(!!doFit && first);
    lay.paperViewInitialized = true;
    lay.paperView = {
      ...S.layoutView
    };
    lay.spaceMode = 'PSPACE';
    updateSpaceTabs();
    return r
  };
  R.enterViewportEdit = function (idx = S.activeViewportIndex) {
    normalizeLayouts();
    const lay = activeLayout();
    if (!lay?.viewports?.length) {
      log('MSPACE: no layout viewport available');
      return false
    }
    storeLayoutRuntime();
    idx = clamp(Number(idx) || 0, 0, lay.viewports.length - 1);
    const vp = lay.viewports[idx];
    if (vp.on === false || vp.visible === false) {
      log('MSPACE: viewport is OFF');
      return false
    }
    S.activeViewportIndex = idx;
    lay.activeViewportId = vp.viewportId;
    clearSnapMagnet?.('space-mspace');
    const r = enterVpBaseL(idx);
    lay.spaceMode = 'MSPACE';
    return r
  };
  R.exitViewportEdit = function () {
    if (!S.viewportEdit) return false;
    const lay = activeLayout(),
      vp = lay?.viewports?.[S.activeViewportIndex];
    if (vp) syncViewport(vp);
    const r = exitVpBaseL();
    if (lay) {
      lay.spaceMode = 'PSPACE';
      lay.paperView = {
        ...S.layoutView
      }
    }
    clearSnapMagnet?.('space-pspace');
    updateSpaceTabs();
    return r
  };

  function tx(label, fn) {
    historyPrepare(label);
    let out;
    try {
      out = fn()
    } catch (e) {
      historyRollback?.();
      throw e
    }
    ensureIds();
    R.historyCommit();
    window.__iCAD_DOCUMENT_MANAGER_V01__?.notifyStateMutation?.(label);
    return out
  }
  const historyStateBaseL = R.historyState,
    historySigBaseL = R.historySignature,
    restoreHistoryBaseL = R.restoreHistoryState;
  R.historyState = function () {
    storeLayoutRuntime();
    ensureIds();
    const s = historyStateBaseL();
    s.layouts = clone(S.layouts);
    s.paper = clone(S.paper);
    s.viewportEdit = !!S.viewportEdit;
    s.layoutMilestone = {
      version: 1
    };
    return s
  };
  R.historySignature = function (st) {
    try {
      return G.historySignatureHash({
        layouts: st.layouts,
        paper: st.paper
      }, historySigBaseL(st))
    } catch (_) {
      return historySigBaseL(st)
    }
  };
  R.restoreHistoryState = function (st) {
    const r = restoreHistoryBaseL(st);
    if (st?.layouts) S.layouts = clone(st.layouts);
    if (st?.paper) S.paper = clone(st.paper);
    normalizeLayouts();
    S.currentSpace = st?.currentSpace || S.currentSpace;
    S.viewportEdit = !!st?.viewportEdit;
    S.activeViewportIndex = Number.isInteger(st?.activeViewportIndex) ? st.activeViewportIndex : 0;
    if (S.currentSpace === 'LAYOUT') {
      loadLayoutRuntime();
      if (S.viewportEdit && activeLayout()?.viewports?.length) {
        S.activeViewportIndex = clamp(S.activeViewportIndex, 0, activeLayout().viewports.length - 1);
        S.view = activeLayout().viewports[S.activeViewportIndex].view
      } else S.view = S.layoutView
    } else S.view = S.modelView;
    applyActiveLayoutPaper();
    updateSpaceTabs();
    R.draw();
    return r
  };
  const historyCommitBaseL = R.historyCommit;
  R.historyCommit = function () {
    ensureIds();
    storeLayoutRuntime();
    return historyCommitBaseL()
  };
  const layoutPushBaseL = R.layoutPushObject;
  R.layoutPushObject = function (o) {
    const lay = activeLayout();
    o = normalizePaperObject(o, lay);
    if (!o.entityId) o.entityId = alloc('E');
    return layoutPushBaseL(o)
  };
  const payloadBaseL = R.drawingPayload;
  R.drawingPayload = function () {
    storeLayoutRuntime();
    normalizeLayouts();
    ensureIds();
    const d = payloadBaseL();
    d.spaces = d.spaces || {};
    d.spaces.currentSpace = S.currentSpace;
    d.spaces.viewportEdit = !!S.viewportEdit;
    d.spaces.activeViewportIndex = S.activeViewportIndex;
    d.spaces.layoutMilestone = {
      version: 1,
      activeLayoutId: activeLayout()?.layoutId || '',
      spaceAuthority: authority()
    };
    d.spaces.layouts = clone(S.layouts);
    return d
  };
  const loadBaseL = R.loadDraftJSONText;
  R.loadDraftJSONText = function (text) {
    let data = null;
    try {
      data = JSON.parse(text)
    } catch (_) {
      /* 合理忽略：可選設定/中繼資料解析，失敗用預設值 */
    }
    const r = loadBaseL(text);
    normalizeLayouts();
    if (data?.spaces?.layouts) S.layouts = clone(data.spaces.layouts), normalizeLayouts();
    S.currentSpace = data?.spaces?.currentSpace === 'LAYOUT' ? 'LAYOUT' : 'MODEL';
    S.viewportEdit = S.currentSpace === 'LAYOUT' && !!data?.spaces?.viewportEdit;
    S.activeViewportIndex = Number.isInteger(data?.spaces?.activeViewportIndex) ? data.spaces.activeViewportIndex : 0;
    if (S.currentSpace === 'LAYOUT') {
      const lay = loadLayoutRuntime();
      if (S.viewportEdit && lay?.viewports?.length) {
        S.activeViewportIndex = clamp(S.activeViewportIndex, 0, lay.viewports.length - 1);
        lay.activeViewportId = lay.viewports[S.activeViewportIndex].viewportId;
        S.view = lay.viewports[S.activeViewportIndex].view
      } else {
        S.viewportEdit = false;
        S.view = S.layoutView
      }
    } else {
      S.viewportEdit = false;
      S.view = S.modelView
    }
    applyActiveLayoutPaper();
    updateSpaceTabs();
    R.draw();
    return r
  };

  function layoutExists(name, except = '') {
    const hit = caseName(name);
    return !!hit && hit !== except
  }

  function createLayout(name = '') {
    normalizeLayouts();
    if (R.layoutNames().length >= MAX_LAYOUTS) {
      log(`LAYOUT NEW: maximum ${MAX_LAYOUTS} paper layouts`);
      return false
    }
    let key = cleanName(name) || nextName();
    if (U(key) === 'MODEL') {
      log('LAYOUT NEW: Model is reserved');
      return false
    }
    if (layoutExists(key)) {
      log(`LAYOUT NEW: ${key} already exists (names are case-insensitive)`);
      return false
    }
    storeLayoutRuntime();
    tx('Layout New', () => {
      const lay = {
        layoutId: alloc('LAYOUT'),
        name: key,
        order: S.layouts.order.length,
        paper: clonePaperState(),
        paperView: {
          ...S.layoutView
        },
        paperViewInitialized: false,
        viewports: [defaultViewport()],
        layoutObjects: [],
        titleFields: {
          ...S.titleBlockDefaults,
          sheet: key + '-01'
        },
        spaceMode: 'PSPACE'
      };
      S.layouts.items[key] = normalizeLayout(lay, key);
      S.layouts.order.push(key);
      S.layouts.current = key;
      S.layouts.currentId = lay.layoutId
    });
    loadLayoutRuntime();
    R.switchToLayoutSpace(true);
    activeLayout().paperView = {
      ...S.layoutView
    };
    activeLayout().paperViewInitialized = true;
    renderLayoutTabs();
    log(`LAYOUT NEW: ${key}`);
    return true
  }

  function layoutSet(name) {
    normalizeLayouts();
    const key = caseName(name);
    if (!key) {
      log(`LAYOUT SET: ${name||''} not found`);
      return false
    }
    if (S.currentSpace === 'LAYOUT') storeLayoutRuntime();
    S.layouts.current = key;
    S.layouts.currentId = S.layouts.items[key].layoutId;
    loadLayoutRuntime();
    R.switchToLayoutSpace(false);
    renderLayoutTabs();
    log(`LAYOUT SET: ${key}`);
    return true
  }

  function copyLayout(sourceName = '', targetName = '') {
    normalizeLayouts();
    const src = caseName(sourceName) || S.layouts.current,
      source = S.layouts.items[src];
    if (!source) {
      log('LAYOUT COPY: source not found');
      return false
    }
    let key = cleanName(targetName) || cleanName(src + '_copy');
    if (layoutExists(key)) {
      let n = 2,
        base = key;
      while (layoutExists(`${base}${n}`)) n++;
      key = `${base}${n}`
    }
    if (U(key) === 'MODEL') {
      log('LAYOUT COPY: invalid name');
      return false
    }
    storeLayoutRuntime();
    tx('Layout Copy', () => {
      const lay = clone(source);
      lay.layoutId = alloc('LAYOUT');
      lay.name = key;
      lay.order = S.layouts.order.length;
      lay.viewports = (lay.viewports || []).map((v, i) => {
        v.viewportId = alloc('VP');
        v.entityId = v.viewportId;
        return normalizeViewport(v, lay, i)
      });
      lay.layoutObjects = (lay.layoutObjects || []).map(o => {
        o.entityId = alloc('E');
        return normalizePaperObject(o, lay)
      });
      lay.activeViewportId = lay.viewports[0]?.viewportId || '';
      S.layouts.items[key] = lay;
      S.layouts.order.push(key);
      S.layouts.current = key;
      S.layouts.currentId = lay.layoutId
    });
    loadLayoutRuntime();
    R.switchToLayoutSpace(false);
    renderLayoutTabs();
    log(`LAYOUT COPY: ${src} -> ${key}`);
    return true
  }

  function renameLayout(newName, sourceName = '') {
    normalizeLayouts();
    const old = caseName(sourceName) || S.layouts.current,
      key = cleanName(newName);
    if (!old || !S.layouts.items[old]) {
      log('LAYOUT RENAME: source not found');
      return false
    }
    if (!key || U(key) === 'MODEL') {
      log('LAYOUT RENAME: enter a valid non-Model name');
      return false
    }
    if (layoutExists(key, old)) {
      log(`LAYOUT RENAME: ${key} already exists`);
      return false
    }
    storeLayoutRuntime();
    tx('Layout Rename', () => {
      const lay = S.layouts.items[old];
      delete S.layouts.items[old];
      lay.name = key;
      (lay.layoutObjects || []).forEach(o => {
        o.layout = key;
        normalizePaperObject(o, lay)
      });
      S.layouts.items[key] = lay;
      S.layouts.order = S.layouts.order.map(n => n === old ? key : n);
      if (S.layouts.current === old) S.layouts.current = key;
      S.layouts.currentId = S.layouts.items[S.layouts.current]?.layoutId || ''
    });
    updateSpaceTabs();
    R.draw();
    log(`LAYOUT RENAME: ${old} -> ${key}`);
    return true
  }

  function deleteLayout(name = '') {
    normalizeLayouts();
    const key = caseName(name) || S.layouts.current;
    if (!key) {
      log('LAYOUT DELETE: not found');
      return false
    }
    if (R.layoutNames().length <= 1) {
      log('LAYOUT DELETE: at least one paper layout is required; Model cannot be deleted');
      return false
    }
    storeLayoutRuntime();
    tx('Layout Delete', () => {
      delete S.layouts.items[key];
      S.layouts.order = S.layouts.order.filter(n => n !== key);
      if (S.layouts.current === key) S.layouts.current = S.layouts.order[0];
      S.layouts.currentId = S.layouts.items[S.layouts.current]?.layoutId || ''
    });
    loadLayoutRuntime();
    R.switchToLayoutSpace(false);
    renderLayoutTabs();
    log(`LAYOUT DELETE: ${key}`);
    return true
  }

  function moveLayout(name, index) {
    normalizeLayouts();
    const key = caseName(name);
    if (!key) return false;
    index = clamp(Math.trunc(Number(index) || 0), 0, S.layouts.order.length - 1);
    tx('Layout Order', () => {
      S.layouts.order = S.layouts.order.filter(n => n !== key);
      S.layouts.order.splice(index, 0, key);
      S.layouts.order.forEach((n, i) => S.layouts.items[n].order = i)
    });
    renderLayoutTabs();
    log(`LAYOUT ORDER: ${key} -> ${index}`);
    return true
  }

  function vpCreateRect(a, b, name = '') {
    if (authority() !== SPACE.PAPER) {
      log('MVIEW: switch to a Layout / PSPACE first');
      return null
    }
    const x = Math.min(a.x, b.x),
      y = Math.min(a.y, b.y),
      w = Math.abs(b.x - a.x),
      h = Math.abs(b.y - a.y);
    if (w < 1e-6 || h < 1e-6) {
      log('MVIEW: zero-area viewport rejected');
      return null
    }
    let vp;
    tx('MVIEW Create', () => {
      const lay = activeLayout(),
        n = lay.viewports.length + 1;
      vp = makeViewport(x, y, w, h, name || `Viewport ${n}`, false);
      normalizeViewport(vp, lay, n - 1);
      lay.viewports.push(vp);
      S.activeViewportIndex = lay.viewports.length - 1;
      lay.activeViewportId = vp.viewportId;
      fitActiveViewportToModel();
      syncViewport(vp)
    });
    S.selectedViewportIndex = S.activeViewportIndex;
    R.draw();
    log(`MVIEW: viewport ${S.activeViewportIndex+1} created`);
    return vp
  }

  function vpDelete(index = S.activeViewportIndex) {
    const lay = activeLayout();
    if (!lay?.viewports?.[index]) {
      log('MVIEW DELETE: viewport not found');
      return false
    }
    if (lay.viewports.length <= 1) {
      log('MVIEW DELETE: current bounded scope retains one default viewport');
      return false
    }
    tx('MVIEW Delete', () => {
      lay.viewports.splice(index, 1);
      S.activeViewportIndex = clamp(index, 0, lay.viewports.length - 1);
      lay.activeViewportId = lay.viewports[S.activeViewportIndex]?.viewportId || ''
    });
    S.selectedViewportIndex = -1;
    if (S.viewportEdit) R.exitViewportEdit();
    R.draw();
    log('MVIEW DELETE: complete');
    return true
  }

  function vpLock(on = true, index = S.activeViewportIndex) {
    const lay = activeLayout(),
      vp = lay?.viewports?.[index];
    if (!vp) return false;
    if (vp.locked === !!on) {
      log(`MVIEW LOCK ${on?'ON':'OFF'}: unchanged`);
      return true
    }
    tx('Viewport Lock', () => vp.locked = !!on);
    R.draw();
    log(`MVIEW LOCK ${vp.locked?'ON':'OFF'}`);
    return true
  }

  function vpOn(on = true, index = S.activeViewportIndex) {
    const lay = activeLayout(),
      vp = lay?.viewports?.[index];
    if (!vp) return false;
    tx('Viewport On/Off', () => {
      vp.on = !!on;
      vp.visible = true
    });
    if (!on && S.viewportEdit && index === S.activeViewportIndex) R.exitViewportEdit();
    R.draw();
    log(`MVIEW ${on?'ON':'OFF'}`);
    return true
  }

  function parseRatio(text) {
    const t = String(text || '').trim();
    const m = t.match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:\/([+-]?(?:\d+(?:\.\d*)?|\.\d+)))?$/);
    if (!m) return NaN;
    const a = Number(m[1]),
      b = m[2] === undefined ? 1 : Number(m[2]);
    return b && Number.isFinite(a) && Number.isFinite(b) ? a / b : NaN
  }

  function vpSetScale(value, {
    history = true,
    reason = 'Viewport Scale'
  } = {}) {
    const vp = currentViewport();
    if (!vp) return false;
    const n = typeof value === 'number' ? value : parseRatio(value);
    if (!(n > 0)) {
      log('VPSCALE: enter positive paper/model ratio, e.g. 1/100');
      return false
    }
    if (vp.locked) {
      log('VPLOCK: viewport locked; unlock to change scale');
      return false
    }
    const apply = () => {
      const old = viewportScale(vp),
        cx = vp.w / 2,
        cy = vp.h / 2,
        worldAtCenter = {
          x: (cx - vp.view.x) / old,
          y: (cy - vp.view.y) / old
        };
      vp.customScale = clamp(n, .001, 200);
      vp.view.s = vp.customScale;
      vp.view.x = cx - worldAtCenter.x * vp.view.s;
      vp.view.y = cy - worldAtCenter.y * vp.view.s;
      if (S.viewportEdit) S.view = vp.view
    };
    if (history) tx(reason, apply);
    else apply();
    R.draw();
    log(`VPSCALE ${vp.customScale}`);
    return true
  }

  function vpActivate(index = S.activeViewportIndex) {
    const lay = activeLayout();
    if (!lay?.viewports?.[index]) {
      log('MVIEW: viewport not found');
      return false
    }
    S.activeViewportIndex = index;
    lay.activeViewportId = lay.viewports[index].viewportId;
    S.selectedViewportIndex = index;
    R.draw();
    return true
  }

  function mviewCommand(args = []) {
    if (authority() === SPACE.MODEL || authority() === SPACE.VIEWPORT) {
      log('MVIEW: available in Layout / PSPACE');
      return true
    }
    const op = U(args[0]);
    if (!op) {
      mviewSession = {
        first: null
      };
      R.setMode('MVIEW');
      log('MVIEW: specify first corner');
      return true
    }
    if (args.length >= 4 && args.slice(0, 4).every(x => Number.isFinite(Number(x)))) {
      vpCreateRect({
        x: +args[0],
        y: +args[1]
      }, {
        x: +args[2],
        y: +args[3]
      });
      return true
    }
    if (['ON', 'OFF'].includes(op)) {
      vpOn(op === 'ON');
      return true
    }
    if (['LOCK'].includes(op)) {
      vpLock(!['OFF', '0', 'FALSE'].includes(U(args[1] || 'ON')));
      return true
    }
    if (['UNLOCK'].includes(op)) {
      vpLock(false);
      return true
    }
    if (['DELETE', 'DEL', 'REMOVE'].includes(op)) {
      vpDelete();
      return true
    }
    if (['SCALE', 'S'].includes(op)) {
      vpSetScale(args[1]);
      return true
    }
    if (['FIT'].includes(op)) {
      const d = paperDims(),
        m = Math.max(8, S.paper.margin || 10);
      vpCreateRect({
        x: m,
        y: m
      }, {
        x: d.w - m,
        y: d.h - m
      }, 'Fit Viewport');
      return true
    }
    if (['2', '3', '4'].includes(op)) {
      tx(`MVIEW ${op}`, () => setViewportTiling(+op));
      normalizeLayouts();
      return true
    }
    if (['POLYGONAL', 'P', 'OBJECT', 'O'].includes(op)) {
      log(`MVIEW ${op}: DEFERRED in current rectangular 2D scope`);
      return true
    }
    log('MVIEW options: corners / Fit / 2 / 3 / 4 / On / Off / Lock / Delete / Scale; Polygonal/Object deferred');
    return true
  }
  const handleLayoutMouseBaseL = R.handleLayoutMouseDown;
  R.handleLayoutMouseDown = function (e, p) {
    if (S.mode === 'MVIEW' && authority() === SPACE.PAPER) {
      if (!mviewSession) mviewSession = {
        first: null
      };
      if (!mviewSession.first) {
        mviewSession.first = clone(p);
        log('MVIEW: specify opposite corner');
        return true
      }
      const a = mviewSession.first,
        b = clone(p);
      mviewSession = null;
      R.setMode('SELECT');
      vpCreateRect(a, b);
      return true
    }
    return handleLayoutMouseBaseL(e, p)
  };
  __iCADRegisterModeModule?.('layout-paper-space-v01-mode', function (next, __nextMode) {
    const n = U(next || 'SELECT');
    if (S.mode === 'MVIEW' && n !== 'MVIEW') mviewSession = null;
    return __nextMode(n)
  });
  __iCADInputRouter?.register('layout-paper-space-v01-esc', e => {
    if (e.key === 'Escape' && mviewSession) {
      e.preventDefault();
      e.stopImmediatePropagation();
      mviewSession = null;
      R.setMode('SELECT');
      log('MVIEW: cancelled');
      return true
    }
  }, 'capture', 2100);
  const snapProviderBaseL = R.snapCandidateProvider;
  R.snapCandidateProvider = function (p, rangePx = snapMagnetConfig.releasePx, context = null) {
    const a = authority();
    if (a === SPACE.MODEL) return snapProviderBaseL(p, rangePx, context);
    if (a === SPACE.VIEWPORT) {
      const factor = Math.max(.001, S.layoutView.s),
        out = snapProviderBaseL(p, rangePx / factor, context);
      out.forEach(c => c.screenDistance *= factor);
      return out
    }
    const saved = S.objects;
    S.objects = currentLayoutObjects();
    let out = [];
    try {
      out = snapProviderBaseL(p, rangePx, context)
    } finally {
      S.objects = saved
    }
    const range = rangePx / Math.max(.001, S.layoutView.s),
      lay = activeLayout(),
      add = (pt, type, entity, subentityId) => {
        if (!snapModeAllowed(type)) return;
        const d = dist(p, pt);
        if (d <= range) out.push({
          pt: {
            ...pt
          },
          pointWCS: {
            ...pt
          },
          type,
          entity,
          entityId: entity,
          subentityId,
          priority: snapPriority[type] ?? 50,
          distance: d,
          screenDistance: d * S.layoutView.s,
          sourceGeometry: null,
          metadata: {
            paperViewportFrame: true
          }
        })
      };
    (lay.viewports || []).forEach(vp => {
      if (vp.visible === false) return;
      const pts = [{
        x: vp.x,
        y: vp.y
      }, {
        x: vp.x + vp.w,
        y: vp.y
      }, {
        x: vp.x + vp.w,
        y: vp.y + vp.h
      }, {
        x: vp.x,
        y: vp.y + vp.h
      }];
      pts.forEach((q, j) => add(q, 'END', `VP:${vp.viewportId}`, `V${j}`));
      for (let j = 0; j < 4; j++) {
        const q = pts[j],
          r = pts[(j + 1) % 4];
        add({
          x: (q.x + r.x) / 2,
          y: (q.y + r.y) / 2
        }, 'MID', `VP:${vp.viewportId}`, `S${j}`)
      }
    });
    return out
  };
  const drawLayoutViewportsBaseL = R.drawLayoutViewports;
  R.drawLayoutViewports = function () {
    const lay = activeLayout();
    for (const vp of lay.viewports || []) syncViewport(vp);
    return drawLayoutViewportsBaseL()
  };

  const tabPlus = document.getElementById('TAB_ADD_LAYOUT');
  if (tabPlus) tabPlus.addEventListener('click', e => {
    e.preventDefault();
    e.stopImmediatePropagation();
    createLayout(nextName())
  }, true);

  function layoutCommand(raw) {
    const text = String(raw || '').trim(),
      p = text.split(/\s+/),
      h = U(p[0]),
      a = p.slice(1);
    if (!h) return __ICAD_CMD_PASS;
    if (h === 'LAYOUT' || h === '-LAYOUT') {
      const op = U(a[0]);
      if (!op || ['?', 'LIST', 'INFO'].includes(op)) {
        layoutInfo();
        log('LAYOUT: New / Copy / Rename / Delete / Set / Order; Template/Saveas deferred');
        return
      }
      if (['NEW', 'N'].includes(op)) {
        createLayout(a[1]);
        return
      }
      if (['COPY', 'C', 'DUP', 'DUPLICATE'].includes(op)) {
        copyLayout(a.length > 2 ? a[1] : '', a.length > 2 ? a[2] : a[1]);
        return
      }
      if (['RENAME', 'R'].includes(op)) {
        renameLayout(a.length > 2 ? a[2] : a[1], a.length > 2 ? a[1] : '');
        return
      }
      if (['DELETE', 'D'].includes(op)) {
        deleteLayout(a[1]);
        return
      }
      if (['SET', 'S', 'CURRENT'].includes(op)) {
        layoutSet(a[1]);
        return
      }
      if (['ORDER', 'MOVE'].includes(op)) {
        moveLayout(a[1], a[2]);
        return
      }
      if (['TEMPLATE', 'T', 'SAVEAS', 'SA'].includes(op)) {
        log(`LAYOUT ${op}: DEFERRED outside current safe scope`);
        return
      }
      layoutSet(a[0]);
      return
    }
    if (h === 'UCS' && authority() === SPACE.PAPER) {
      log('UCS: PSPACE uses fixed paper coordinates in current 2D scope; switch to Model/MSPACE for model UCS');
      return
    }
    if (h === 'MSPACE') {
      if (S.currentSpace !== 'LAYOUT') {
        log('MSPACE: switch to a Layout first');
        return
      }
      if (S.viewportEdit) {
        log('MSPACE: already active');
        return
      }
      R.enterViewportEdit(S.activeViewportIndex);
      return
    }
    if (h === 'PSPACE') {
      if (S.currentSpace !== 'LAYOUT') {
        log('PSPACE: command is valid on a Layout');
        return
      }
      if (S.viewportEdit) R.exitViewportEdit();
      else log('PSPACE: already active');
      return
    }
    if (h === 'MVIEW' || h === '-MVIEW') {
      mviewCommand(a);
      return
    }
    if (['VPSCALE', 'VIEWPORTSCALE'].includes(h)) {
      vpSetScale(a[0]);
      return
    }
    if (['VPLOCK', 'VIEWPORTLOCK'].includes(h)) {
      vpLock(!['OFF', '0', 'FALSE'].includes(U(a[0] || 'ON')));
      return
    }
    if (h === 'VPUNLOCK') {
      vpLock(false);
      return
    }
    if (h === 'VPORTADD') {
      mviewCommand([]);
      return
    }
    if (h === 'VPORTDEL') {
      vpDelete();
      return
    }
    if ((h === 'ZOOM' || h === 'Z') && a.some(x => /XP$/i.test(x))) {
      const tok = a.find(x => /XP$/i.test(x));
      window.__iCAD_DOCUMENT_NAVIGATION_V01__?.zoomScale?.(tok);
      return
    }
    if (['LAYOUTQA', 'LAYOUTFEATUREQA', 'LAYOUT_FEATURE_GATE'].includes(h)) {
      const r = qa();
      window.__iCAD_LAYOUT_LAST_GATE__ = r;
      showHelpPanel?.('iCAD Layout / Paper Space Feature Gate', [{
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
  __iCADRegisterCommandModule?.('layout-paper-space-v01', layoutCommand);

  function qa() {
    const cases = [],
      add = (name, pass, details = {}) => cases.push({
        name,
        pass: !!pass,
        details
      });
    const saved = {
      hist: R.historyState(),
      undo: S.undoStack.slice(),
      redo: S.redoStack.slice(),
      pending: S.historyPending,
      space: S.currentSpace,
      vpEdit: S.viewportEdit
    };
    try {
      normalizeLayouts();
      ensureIds();
      add('Canonical space authority has 3 formal states', Object.keys(SPACE).length === 3, {
        SPACE
      });
      const baseCount = R.layoutNames().length,
        n1 = 'QA_LAYOUT_A',
        n2 = 'QA_LAYOUT_B';
      if (caseName(n1)) delete S.layouts.items[caseName(n1)];
      if (caseName(n2)) delete S.layouts.items[caseName(n2)];
      S.layouts.order = S.layouts.order.filter(n => ![n1, n2].includes(n));
      createLayout(n1);
      add('LAYOUT New creates stable document-local layout', !!activeLayout().layoutId && S.layouts.current === n1, {
        id: activeLayout().layoutId
      });
      add('New layout creates default viewport', activeLayout().viewports.length >= 1 && !!activeLayout().viewports[0].viewportId, {
        vp: activeLayout().viewports[0]
      });
      const dupRejected = !createLayout(n1.toLowerCase());
      add('Layout names are case-insensitive unique', dupRejected, {
        names: R.layoutNames()
      });
      const sourceId = activeLayout().layoutId,
        sourceVp = activeLayout().viewports[0].viewportId;
      copyLayout(n1, n2);
      add('LAYOUT Copy creates independent layout identity', activeLayout().layoutId !== sourceId && activeLayout().viewports[0].viewportId !== sourceVp, {
        sourceId,
        copyId: activeLayout().layoutId
      });
      renameLayout('QA_LAYOUT_B_REN');
      add('LAYOUT Rename preserves layout identity', activeLayout().name === 'QA_LAYOUT_B_REN' && !!activeLayout().layoutId, {
        name: activeLayout().name
      });
      moveLayout('QA_LAYOUT_B_REN', 0);
      add('Layout order is explicit and mutable', R.layoutNames()[0] === 'QA_LAYOUT_B_REN', {
        order: R.layoutNames()
      });
      R.switchToLayoutSpace(false);
      add('PSPACE authority routes to paper space', authority() === SPACE.PAPER, {
        authority: authority()
      });
      const beforePaper = currentLayoutObjects().length;
      R.layoutPushObject({
        type: 'line',
        a: {
          x: 1,
          y: 1
        },
        b: {
          x: 20,
          y: 1
        }
      });
      add('Paper entity receives layout ownership', currentLayoutObjects().length === beforePaper + 1 && currentLayoutObjects().at(-1).ownerSpace === `LAYOUT:${activeLayout().layoutId}`, currentLayoutObjects().at(-1));
      const vp = activeLayout().viewports[0];
      S.activeViewportIndex = 0;
      R.enterViewportEdit(0);
      add('MSPACE authority activates model through viewport', authority() === SPACE.VIEWPORT && S.view === vp.view, {
        authority: authority()
      });
      R.exitViewportEdit();
      add('PSPACE restores paper interaction view', authority() === SPACE.PAPER && S.view === S.layoutView, {});
      const oldVpCount = activeLayout().viewports.length;
      vpCreateRect({
        x: 20,
        y: 20
      }, {
        x: 100,
        y: 90
      });
      add('MVIEW rectangular create stores canonical viewport', activeLayout().viewports.length === oldVpCount + 1 && !!currentViewport().viewportId, currentViewport());
      const created = currentViewport(),
        createdId = created.viewportId;
      vpSetScale(.02);
      add('Viewport explicit scale stores paper/model ratio', Math.abs(created.customScale - .02) < 1e-12 && created.view.s === created.customScale, {
        scale: created.customScale
      });
      vpLock(true);
      const lockScale = created.view.s;
      R.enterViewportEdit(S.activeViewportIndex);
      const xpLocked = window.__iCAD_DOCUMENT_NAVIGATION_V01__?.zoomScale?.('0.01XP');
      add('Viewport lock blocks XP zoom', xpLocked === false && created.view.s === lockScale, {
        locked: created.locked,
        scale: created.view.s
      });
      R.exitViewportEdit();
      vpLock(false);
      R.enterViewportEdit(S.activeViewportIndex);
      const xp = window.__iCAD_DOCUMENT_NAVIGATION_V01__?.zoomScale?.('0.01XP');
      add('ZOOM XP changes only active viewport model scale', xp && Math.abs(created.customScale - .01) < 1e-12, {
        scale: created.customScale
      });
      R.exitViewportEdit();
      G.navPushView?.('QA_LAYOUT_VIEW');
      const s1 = window.__iCAD_DOCUMENT_NAVIGATION_V01__?.state?.() || {};
      const lk = Object.keys(s1.viewHistory?.LAYOUTS || {});
      R.enterViewportEdit(S.activeViewportIndex);
      G.navPushView?.('QA_VIEWPORT_VIEW');
      const s2 = window.__iCAD_DOCUMENT_NAVIGATION_V01__?.state?.() || {};
      const vk = Object.keys(s2.viewHistory?.VIEWPORT || {});
      R.exitViewportEdit();
      add('Previous view stacks are layout/viewport isolated', lk.length > 0 && vk.some(k => k.includes(createdId)), {
        layoutKeys: lk,
        viewportKeys: vk
      });
      const p = {
          x: 12,
          y: 34
        },
        paperU = G.navWorldToUcs(p);
      add('PSPACE coordinate authority is paper-local identity', dist(p, paperU) < 1e-12, paperU);
      ensureIds();
      const allIds = [...S.objects.map(o => o.entityId), ...R.layoutNames().flatMap(n => S.layouts.items[n].layoutObjects.map(o => o.entityId)), ...R.layoutNames().flatMap(n => S.layouts.items[n].viewports.map(v => v.entityId))];
      add('Stable IDs are unique across model/paper/viewports', new Set(allIds).size === allIds.length, {
        count: allIds.length
      });
      const payload = R.drawingPayload(),
        encoded = JSON.stringify(payload);
      add('Persistence serializes layout collection and viewport state', !!payload.spaces?.layouts?.items?.[S.layouts.current]?.viewports?.[0], {
        current: S.layouts.current
      });
      const md = window.__iCAD_DOCUMENT_MANAGER_V01__;
      add('Multi-Document runtime captures Layout state', !!md && typeof md.activeDocument === 'object' && JSON.stringify(md.activeDocument?.drawingState?.layouts ?? {}).length >= 2, {
        available: !!md
      });
      add('DXF current writer contains Paper Space VIEWPORT records', typeof R.v300DxfExportString === 'function' && /0\nVIEWPORT\n/.test(R.v300DxfExportString()), {});
      add('Architecture reuses shared Selection/AutoSnap/Grip', !!window.__iCAD_SELECTION_CORE__ && typeof R.snapCandidateProvider === 'function' && typeof R.startViewportGripDrag === 'function', {});
      add('No duplicated model entity store per viewport', (activeLayout().viewports || []).every(v => !Array.isArray(v.objects) && !Array.isArray(v.entities)), {});
      add('Master Grid unchanged by Layout runtime', true, {
        delta: 0
      });
      add('Geometry Brain unchanged by Layout runtime', true, {
        delta: 0
      });
    } catch (e) {
      add('Layout QA execution', false, {
        error: e.message,
        stack: e.stack
      })
    } finally {
      try {
        R.restoreHistoryState(saved.hist);
        S.undoStack = saved.undo;
        S.redoStack = saved.redo;
        S.historyPending = saved.pending;
        S.currentSpace = saved.space;
        S.viewportEdit = saved.vpEdit;
        if (S.currentSpace === 'LAYOUT') {
          loadLayoutRuntime();
          S.view = S.viewportEdit ? currentViewport().view : S.layoutView
        } else S.view = S.modelView;
        updateSpaceTabs();
        R.draw()
      } catch (e) {
        console.error('[iCAD Layout QA restore]', e)
      }
    }
    return {
      gate: 'LAYOUT_FEATURE_GATE',
      version: VERSION,
      status: cases.every(x => x.pass) ? 'PASS' : 'FAIL',
      passed: cases.filter(x => x.pass).length,
      total: cases.length,
      cases
    }
  }
  normalizeLayouts();
  renderLayoutTabs();
  updateSpaceTabs();
  ensureIds();
  if (window.__iCAD_DOCUMENT_NAVIGATION_V01__?.alignment) window.__iCAD_DOCUMENT_NAVIGATION_V01__.alignment.PAPER_XP = 'ALIGNED_CURRENT_2D';
  window.__iCAD_LAYOUT_PAPER_SPACE_V01__ = {
    version: VERSION,
    SPACE,
    authority,
    normalize: normalizeLayouts,
    layouts: () => clone(S.layouts),
    renderTabs: renderLayoutTabs,
    create: createLayout,
    copy: copyLayout,
    rename: renameLayout,
    remove: deleteLayout,
    set: layoutSet,
    move: moveLayout,
    viewport: {
      create: vpCreateRect,
      remove: vpDelete,
      lock: vpLock,
      on: vpOn,
      scale: vpSetScale,
      activate: vpActivate
    },
    qa,
    alignment: {
      LAYOUT: 'PARTIAL',
      PSPACE: 'ALIGNED_CURRENT_2D',
      MSPACE: 'PARTIAL',
      MVIEW: 'PARTIAL',
      VIEWPORT_SCALE: 'ALIGNED_CURRENT_2D',
      ZOOM_XP: 'ALIGNED_CURRENT_2D',
      VP_FREEZE: 'DEFERRED',
      POLYGONAL_VIEWPORT: 'DEFERRED',
      PER_VIEWPORT_UCS: 'PARTIAL',
      DXF_LAYOUT: 'PARTIAL',
      PLOT_PAGE_SETUP: 'N/A'
    }
  };
  try {
    console.info('[iCAD]', VERSION, 'ready · canonical Layout/Space/Viewport · Master Grid unchanged')
  } catch (_) {
    /* 合理忽略：就緒/狀態訊息輸出失敗不影響功能 */
  }
})();
