// Split part of 031-ui-polish-v1-v17.js (health close-out, statement order preserved).
import {
  __ICAD_CMD_PASS,
  __iCADInputRouter,
  __iCADRegisterCommandModule,
  __iCADRegisterModeModule,
  activeEditObjects,
  activeHit,
  cloneObj,
  closeMenuPopup,
  closePolylineFromCommand,
  ctx,
  currentViewport,
  historyPrepare,
  hit,
  hitLayoutObject,
  log,
  menuDefs,
  mouse,
  runMenuCommand,
  scr,
  undoOpenDrawVertex,
  wrd
} from '../platform/core/core.js';
import {
  G,
  R,
  S
} from '../platform/core/state.js';

/* ===== ui/047-ui-polish-v9.js ===== */
(() => {
  'use strict';
  const UI9 = 'iCAD 3.2 F1 UI Polish v9';
  const cascadeDefs = {
    '匯入…': [{
        label: 'DWG 圖面…',
        hint: 'DWGIN',
        command: 'DWGIN'
      },
      {
        label: 'DXF 圖面…',
        hint: 'DXFIN',
        command: 'DXFIN'
      },
      {
        label: 'SVG 向量…',
        hint: 'SVGIMPORT',
        command: 'SVGIMPORT'
      },
      '-',
      {
        label: 'Auto Drawing Recipe…',
        hint: 'Recipe',
        action: () => document.querySelector('.icad-ad-load')?.click()
      }
    ],
    '匯出…': [{
        label: 'DXF 圖面…',
        hint: 'DXFOUT',
        command: 'EXPORTDXF'
      },
      {
        label: 'SVG 向量…',
        hint: 'SVGOUT',
        command: 'EXPORTSVG'
      },
      '-',
      {
        label: 'PNG 圖紙 300 dpi…',
        hint: 'PNG300',
        command: 'PNG300'
      },
      {
        label: 'JPG 圖紙 300 dpi…',
        hint: 'JPG300',
        command: 'JPG300'
      },
      '-',
      {
        label: 'Auto Drawing Recipe…',
        hint: 'EXPORTRECIPE',
        command: 'EXPORTRECIPE'
      }
    ],
    '頁面設定…': [{
        label: '圖紙 A4',
        hint: 'PAPER A4',
        command: 'PAPER A4'
      },
      {
        label: '圖紙 A3',
        hint: 'PAPER A3',
        command: 'PAPER A3'
      },
      {
        label: '圖紙 A2',
        hint: 'PAPER A2',
        command: 'PAPER A2'
      },
      '-',
      {
        label: '直式',
        hint: 'PORTRAIT',
        command: 'PORTRAIT'
      },
      {
        label: '橫式',
        hint: 'LANDSCAPE',
        command: 'LANDSCAPE'
      },
      '-',
      {
        label: '出血 3 mm',
        hint: 'BLEED 3',
        command: 'BLEED 3'
      },
      {
        label: '無出血',
        hint: 'BLEED 0',
        command: 'BLEED 0'
      },
      {
        label: '安全邊界 10 mm',
        hint: 'MARGIN 10',
        command: 'MARGIN 10'
      },
      {
        label: '版面網格 6×8',
        hint: 'GRIDPAPER',
        command: 'GRIDPAPER 6 8 5'
      },
      '-',
      {
        label: '頁面設定管理…',
        hint: 'PAGESETUP',
        command: 'PAGESETUP'
      }
    ]
  };
  let submenu = null,
    hideTimer = 0,
    activeButton = null;

  function ensureSubmenu() {
    if (submenu?.isConnected) return submenu;
    submenu = document.createElement('div');
    submenu.id = 'icadFileSubmenuV9';
    submenu.className = 'menupopup icad-file-submenu-v9';
    submenu.setAttribute('role', 'menu');
    document.body.appendChild(submenu);
    submenu.addEventListener('mouseenter', cancelHide);
    submenu.addEventListener('mouseleave', scheduleHide);
    return submenu;
  }

  function cancelHide() {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = 0
    }
  }

  function hideCascade() {
    cancelHide();
    if (submenu) {
      submenu.style.display = 'none';
      submenu.innerHTML = ''
    }
    if (activeButton) activeButton.classList.remove('cascade-active');
    activeButton = null
  }

  function scheduleHide() {
    cancelHide();
    hideTimer = setTimeout(hideCascade, 150)
  }

  function runCascadeItem(item) {
    hideCascade();
    if (item.action) {
      closeMenuPopup();
      item.action();
      return
    }
    if (item.command) runMenuCommand(item.command)
  }

  function renderCascade(button, label) {
    cancelHide();
    const items = cascadeDefs[label];
    if (!items) return;
    const sub = ensureSubmenu();
    sub.innerHTML = '';
    for (const item of items) {
      if (item === '-') {
        const d = document.createElement('div');
        d.className = 'divider';
        sub.appendChild(d);
        continue
      }
      const b = document.createElement('button');
      b.type = 'button';
      const name = document.createElement('span');
      name.textContent = item.label;
      const hint = document.createElement('span');
      hint.className = 'cmdhint';
      hint.textContent = item.hint || '';
      b.append(name, hint);
      b.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        runCascadeItem(item)
      });
      sub.appendChild(b);
    }
    if (activeButton && activeButton !== button) activeButton.classList.remove('cascade-active');
    activeButton = button;
    button.classList.add('cascade-active');
    sub.style.left = '0px';
    sub.style.top = '0px';
    sub.style.display = 'block';
    const br = button.getBoundingClientRect(),
      pr = document.getElementById('menupopup')?.getBoundingClientRect() || br;
    const sw = sub.offsetWidth || 226,
      sh = sub.offsetHeight || 260;
    let left = pr.right - 1;
    if (left + sw > innerWidth - 5) left = pr.left - sw + 1;
    let top = Math.min(br.top, innerHeight - sh - 5);
    top = Math.max(4, top);
    sub.style.left = Math.round(left) + 'px';
    sub.style.top = Math.round(top) + 'px';
  }

  function bindFileCascade() {
    const popup = document.getElementById('menupopup');
    if (!popup?.classList.contains('icad-file-menu-v9')) return;
    [...popup.querySelectorAll('button')].forEach(btn => {
      const label = btn.dataset.menuLabel || '';
      btn.onmouseenter = () => {
        cancelHide();
        if (cascadeDefs[label]) renderCascade(btn, label);
        else hideCascade()
      };
      if (cascadeDefs[label]) btn.addEventListener('click', e => {
        e.preventDefault();
        e.stopImmediatePropagation();
        renderCascade(btn, label)
      }, true);
    });
    popup.onmouseenter = cancelHide;
    popup.onmouseleave = e => {
      if (!e.relatedTarget?.closest?.('#icadFileSubmenuV9')) scheduleHide()
    };
  }
  const v8 = window.__iCAD_UI_POLISH_V8__;
  if (v8?.fileItems) {
    const page = v8.fileItems.find(x => Array.isArray(x) && x[1] === 'PAGESETUP');
    if (page) page[2] = '›';
    v8.applyFileMenu?.()
  }
  window.__iCAD_MENU_LIFECYCLE_V1__?.register('ui-v9-file-cascade', {
    beforeOpen() {
      hideCascade()
    },
    afterOpen({
      label,
      popup
    }) {
      if (popup) {
        popup.classList.toggle('icad-file-menu-v9', label === '檔案(F)');
        if (label === '檔案(F)') bindFileCascade()
      }
    },
    beforeClose() {
      hideCascade()
    }
  });
  __iCADInputRouter.register('legacy-key-12617', e => {
    if (e.key !== 'Escape') return;
    // Menu layer owns Esc while open: close cascade+popup only, without
    // also cancelling the command/selection in the bubble handler.
    const popup = document.getElementById('menupopup');
    const cascadeOpen = submenu && submenu.style.display !== 'none' && submenu.innerHTML;
    if (cascadeOpen || (popup && popup.style.display === 'block')) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      hideCascade();
      closeMenuPopup()
    }
  }, 'capture', 1000);

  // Neutral gray AutoCAD-style grid: black canvas, subtle minor lines, stronger major lines.
  R.drawGrid = function () {
    if (!S.flags.GRID) return;
    ctx.save();
    const a = wrd(0, 0),
      b = wrd(S.W, S.H),
      step = Math.max(.0001, S.grid),
      ix0 = Math.floor(a.x / step) - 1,
      ix1 = Math.ceil(b.x / step) + 1,
      iy0 = Math.floor(a.y / step) - 1,
      iy1 = Math.ceil(b.y / step) + 1;
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#17191c';
    ctx.beginPath();
    for (let i = ix0; i <= ix1; i++) {
      if (((i % 5) + 5) % 5 === 0) continue;
      const x = scr({
        x: i * step,
        y: 0
      }).x + .5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, S.H)
    }
    for (let i = iy0; i <= iy1; i++) {
      if (((i % 5) + 5) % 5 === 0) continue;
      const y = scr({
        x: 0,
        y: i * step
      }).y + .5;
      ctx.moveTo(0, y);
      ctx.lineTo(S.W, y)
    }
    ctx.stroke();
    ctx.strokeStyle = '#30343a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = ix0; i <= ix1; i++) {
      if (((i % 5) + 5) % 5 !== 0) continue;
      const x = scr({
        x: i * step,
        y: 0
      }).x + .5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, S.H)
    }
    for (let i = iy0; i <= iy1; i++) {
      if (((i % 5) + 5) % 5 !== 0) continue;
      const y = scr({
        x: 0,
        y: i * step
      }).y + .5;
      ctx.moveTo(0, y);
      ctx.lineTo(S.W, y)
    }
    ctx.stroke();
    ctx.restore();
  };
  window.__iCAD_UI_POLISH_V9__ = {
    version: UI9,
    cascadeDefs,
    bindFileCascade,
    renderCascade,
    hideCascade,
    gridColors: {
      minor: '#17191c',
      major: '#30343a'
    }
  };
  R.draw();
  log(UI9 + ' ready · cascading File menu · neutral gray grid');
})();
/* ===== ui/049-ui-polish-v10.js ===== */
(() => {
  'use strict';
  const UI10 = 'iCAD 3.2 F1 UI Polish v10';

  function freezeTopbarControl(el) {
    if (!el || el.dataset.ui10Static === '1') return;
    const cs = getComputedStyle(el);
    el.style.setProperty('--ui10-bg', cs.background);
    el.style.setProperty('--ui10-border', cs.borderColor);
    el.style.setProperty('--ui10-color', cs.color);
    el.style.setProperty('--ui10-shadow', cs.boxShadow);
    el.dataset.ui10Static = '1';
  }

  function patchTopbar() {
    const top = document.getElementById('topbar');
    if (!top) return;
    top.querySelectorAll('button,select').forEach(freezeTopbarControl);
    const load = top.querySelector('.icad-ad-load');
    if (load) {
      load.textContent = '';
      load.setAttribute('aria-label', '載入 Recipe');
      load.dataset.tip = '載入 Recipe'
    }
  }
  // New sessions start with GRID off; saved drawings may still restore their own flag later.
  S.flags.GRID = false;
  if (typeof R.updateStatusToggles === 'function') R.updateStatusToggles();
  if (typeof R.draw === 'function') R.draw();
  patchTopbar();
  window.__iCADRegisterTopbarEnsure('ui-v10', patchTopbar);
  window.__iCAD_UI_POLISH_V10__ = {
    version: UI10,
    patchTopbar,
    cassetteIcon: true,
    gridDefault: false,
    autoDrawingLeavesSelection: false,
    state: () => ({
      grid: S.flags.GRID,
      selected: S.selected.size,
      mode: S.mode,
      objects: S.objects.length
    })
  };
  log(UI10 + ' ready · static toolbar · grid off · cassette Recipe icon · Auto Drawing unselected');
})();
/* ===== ui/051-ui-polish-v11.js ===== */
(() => {
  'use strict';
  const UI11 = 'iCAD 3.2 F1 UI Polish v11';
  const icon = {
    viewport: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="3" width="14" height="14"/><path d="M6 10h8M10 6v8"/><path d="m6 7-2 3 2 3M14 7l2 3-2 3"/></svg>',
    match: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 3.2 16.8 7.5 9.2 15.1 4.9 10.8z"/><path d="m5.5 11.4-2.3 2.3 3.1 3.1 2.3-2.3"/><path d="M13.7 4.4 15.6 2.5"/></svg>',
    zoom: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.4" cy="8.4" r="5.2"/><path d="m12.2 12.2 4.8 4.8M5.8 8.4H11M8.4 5.8V11"/></svg>',
    measure: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m3 13.8 10.8-10.8 3.2 3.2L6.2 17z"/><path d="m6.2 12.6 1.6 1.6M8.5 10.3l1.2 1.2M10.8 8l1.6 1.6M13.1 5.7l1.2 1.2"/></svg>'
  };
  window.__iCAD_UI11_ICON_REGISTRY__ = Object.freeze({
    ...icon
  });
  const matchProperties = {
    common: ['圖層', '顏色', '線型', '線寬', '鎖定狀態', 'Hatch', 'Gradient', '填色', '填色顏色', 'Fill Style', 'Gradient Stops', 'Gradient Type', 'Opacity'],
    text: ['字高', '字型', '對齊'],
    image: ['透明度', '適配方式']
  };

  function directButton(btn, kind, tip, action) {
    if (!btn) return;
    btn.classList.remove('wide', 'medium');
    btn.classList.add('square', 'ui11-action-btn', 'ui11-' + kind);
    btn.closest('.icad-top-group')?.classList.add('ui11-action-group');
    btn.dataset.uiKey = 'TOP_' + kind.toUpperCase();
    btn.dataset.ui11Kind = kind;
    btn.removeAttribute('data-pass-menu');
    btn.removeAttribute('data-pass-cmd');
    if (!btn.querySelector('svg')) btn.innerHTML = icon[kind] || '';
    btn.dataset.tip = tip;
    btn.setAttribute('aria-label', tip);
    if (btn.dataset.ui11Bound !== '1') {
      btn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        action()
      }, true);
      btn.dataset.ui11Bound = '1';
    }
  }

  function patchDirectTools() {
    const top = document.getElementById('topbar');
    if (!top) return;
    directButton(top.querySelector('[data-pass-menu="viewport"],.ui11-viewport'), 'viewport', '轉換物件到視埠 / VPORTFIT', () => R.cmd('VPORTFIT'));
    directButton(top.querySelector('[data-pass-cmd="MATCHPROP"],[data-pass-cmd="MA"],.ui11-match'), 'match', '複製性質 / MATCHPROP｜' + matchProperties.common.concat(matchProperties.text, matchProperties.image).join('、'), () => R.cmd('MATCHPROP'));
    directButton(top.querySelector('[data-pass-menu="zoom"],.ui11-zoom'), 'zoom', '即時縮放 / Realtime Zoom', () => R.setMode('ZOOMRT'));
    directButton(top.querySelector('[data-pass-menu="measure"],.ui11-measure'), 'measure', '測量距離 / DIST', () => R.cmd('MEASURE'));
  }
  let menusPatched11 = false;

  function patchMenus() {
    if (menusPatched11 || typeof menuDefs === 'undefined') return;
    menusPatched11 = true;
    // Converged 2026-12-30: v11 檢視(V) menu assignment removed; v16 applyViewMenu16
    // overwrites it and this one-shot guard prevents re-application. 工具(T) part retained.
    const tools = (menuDefs['工具(T)'] || []).filter(item => item === '-' || !(Array.isArray(item) && ['MEASURE', 'AREA', 'DISTH', 'DISTV'].includes(String(item[1] || '').split(' ')[0])));
    let insert = tools.findIndex(item => item === '-');
    if (insert < 0) insert = tools.length;
    tools.splice(insert, 0, ['距離', 'MEASURE'], ['面積', 'AREA'], ['水平距離', 'DISTH'], ['垂直距離', 'DISTV'], '-');
    menuDefs['工具(T)'] = tools.filter((item, i, a) => item !== '-' || i === 0 || a[i - 1] !== '-');
  }

  function updateCursorMode() {
    const w = document.querySelector('.canvasWrap');
    if (!w) return;
    w.classList.toggle('ui11-zoomrt', S.mode === 'ZOOMRT');
    w.classList.toggle('ui11-matchprop', S.mode === 'MATCHPROP')
  }
  __iCADRegisterModeModule('setModeBase11', function (m, __nextMode) {
    const r = __nextMode(m);
    updateCursorMode();
    if (S.mode === 'ZOOMRT') log('ZOOM REALTIME: 按住滑鼠左鍵，上移放大、下移縮小；Esc 結束');
    return r
  });
  __iCADRegisterCommandModule('cmdBase11', function (raw) {
    const text = String(raw || '').trim(),
      head = text.split(/\s+/)[0].toUpperCase();
    if (head === 'ZOOMRT' || head === 'ZOOMREALTIME') {
      R.setMode('ZOOMRT');
      return
    }
    if (head === 'REDRAWVIEW') {
      R.draw();
      log('REDRAW: view refreshed');
      return
    }
    return __ICAD_CMD_PASS;
  });
  let zoomDrag = null;
  const canvasWrap = document.querySelector('.canvasWrap');
  if (canvasWrap) {
    canvasWrap.addEventListener('mousedown', e => {
      if (S.mode !== 'ZOOMRT' || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const r = canvasWrap.getBoundingClientRect(),
        sx = e.clientX - r.left,
        sy = e.clientY - r.top;
      S.previousView = {
        ...S.view
      };
      zoomDrag = {
        startY: e.clientY,
        startScale: S.view.s,
        sx,
        sy,
        anchor: wrd(sx, sy)
      }
    }, true);
    canvasWrap.addEventListener('mousemove', e => {
      if (!zoomDrag || S.mode !== 'ZOOMRT') return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const k = Math.exp((zoomDrag.startY - e.clientY) * 0.012),
        max = S.viewportEdit ? 200 : 80,
        min = S.viewportEdit ? 0.001 : 0.05;
      S.view.s = Math.max(min, Math.min(max, zoomDrag.startScale * k));
      S.view.x = zoomDrag.sx - zoomDrag.anchor.x * S.view.s;
      S.view.y = zoomDrag.sy - zoomDrag.anchor.y * S.view.s;
      R.requestCadDrawFrame()
    }, true);
  }
  window.addEventListener('mouseup', () => {
    if (zoomDrag) {
      zoomDrag = null;
      log('ZOOM REALTIME: ready')
    }
  }, true);

  function ensure() {
    patchDirectTools();
    patchMenus();
    updateCursorMode()
  }
  window.__iCADRegisterTopbarEnsure('ui-v11', ensure);
  ensure();
  window.__iCAD_UI_POLISH_V11__ = {
    version: UI11,
    ensure,
    matchProperties,
    state: () => ({
      mode: S.mode,
      view: {
        ...S.view
      },
      viewMenu: [...(menuDefs?.['檢視(V)'] || [])],
      toolsMenu: [...(menuDefs?.['工具(T)'] || [])]
    })
  };
  log(UI11 + ' ready · compact direct view tools · AutoCAD-aligned View menu');
})();
/* ===== ui/053-ui-polish-v13.js ===== */
(() => {
  'use strict';
  const UI12 = 'iCAD 3.2 F1 UI Polish v13';
  const canvasWrap12 = document.querySelector('.canvasWrap');
  let zoomSession12 = null,
    lastMeasure12 = null;
  const copiedProperties12 = {
    common: ['圖層', '顏色', '線型', '線寬', '透明度'],
    fill: ['Hatch', 'Gradient', '填色', '填色顏色', 'Fill Style', 'Gradient Stops', 'Gradient Type'],
    text: ['字高', '字型', '對齊'],
    image: ['透明度', '適配方式'],
    excluded: ['鎖定狀態', '物件 ID', '幾何尺寸', '座標']
  };

  function clone12(v) {
    return typeof cloneObj === 'function' ? cloneObj(v) : JSON.parse(JSON.stringify(v))
  }
  R.copyProps = function (src, tgt) {
    const a = window.__iCAD_PROPERTIES_ADAPTER_V01__ || window.__iCAD_OBJECT_MANAGEMENT_V01__?.propertiesAdapter;
    if (!a?.copyBasic) {
      log('MATCHPROP: canonical PropertiesAdapter unavailable');
      return false
    }
    const r = a.copyBasic(src, tgt);
    if (!r.ok) log('MATCHPROP: ' + r.error);
    return !!r.ok
  };

  function setDirectClasses12() {
    if (!canvasWrap12) return;
    canvasWrap12.classList.toggle('ui11-zoomrt', S.mode === 'ZOOMRT');
    canvasWrap12.classList.toggle('ui11-matchprop', S.mode === 'MATCHPROP');
    canvasWrap12.classList.toggle('ui12-measure', S.mode === 'MEASURE');
  }
  __iCADRegisterModeModule('setModeBefore12', function (next, __nextMode) {
    const n = String(next || 'SELECT').toUpperCase();
    if (S.mode === 'ZOOMRT' && n !== 'ZOOMRT') zoomSession12 = null;
    if (S.mode === 'MATCHPROP' && n !== 'MATCHPROP') S.matchSource = null;
    if (S.mode === 'MEASURE' && n !== 'MEASURE') {
      S.basePoint = null;
      S.temp = null
    }
    const r = __nextMode(n);
    setDirectClasses12();
    return r
  });
  const cancelBefore12 = R.cancelActiveCommandToSelect;
  R.cancelActiveCommandToSelect = function (msg = 'Cancel') {
    zoomSession12 = null;
    S.matchSource = null;
    S.basePoint = null;
    S.temp = null;
    const r = cancelBefore12(msg);
    setDirectClasses12();
    return r
  };

  function patchMatchTip12() {
    const b = document.querySelector('#topbar .ui11-match');
    if (!b) return;
    b.dataset.tip = '複製性質 / MATCHPROP';
    b.setAttribute('aria-label', '複製性質 / MATCHPROP');
  }
  // Converged 2026-12-30: v13 patchAdEmpty12 removed; v14 patchAdWindow14 runs later in
  // the same topbar pipeline and fully determines .icad-ad-select hidden/disabled/option.
  function patchUi12() {
    patchMatchTip12();
    setDirectClasses12()
  }

  function eventPoint12(e) {
    if (!canvasWrap12) return null;
    const r = canvasWrap12.getBoundingClientRect();
    const x = e.clientX - r.left,
      y = e.clientY - r.top;
    if (x < 0 || y < 0 || x > r.width || y > r.height) return null;
    if (typeof R.cursor === 'function') {
      R.cursor(e);
      return mouse.w
    }
    return wrd(x, y)
  }

  function activeArray12() {
    return typeof activeEditObjects === 'function' ? activeEditObjects() : S.objects
  }

  function activeHit12(p) {
    return typeof activeHit === 'function' ? activeHit(p) : (S.currentSpace === 'LAYOUT' && !S.viewportEdit ? hitLayoutObject(p) : hit(p))
  }

  function cancelDirect12(label = 'ESC: command cancelled') {
    zoomSession12 = null;
    S.matchSource = null;
    S.basePoint = null;
    S.temp = null;
    R.cancelActiveCommandToSelect(label);
    setDirectClasses12();
    log(label)
  }

  function finishDirect12(label) {
    zoomSession12 = null;
    S.matchSource = null;
    S.basePoint = null;
    S.temp = null;
    if (typeof R.setMode === 'function') R.setMode('SELECT');
    else S.mode = 'SELECT';
    if (typeof R.draw === 'function') R.draw();
    log(label);
    setDirectClasses12()
  }
  __iCADInputRouter.register('legacy-key-12872', e => {
    const active = ['ZOOMRT', 'MATCHPROP', 'MEASURE'].includes(String(S.mode || '').toUpperCase());
    if (e.key === 'Escape' && active) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      cancelDirect12('ESC: command cancelled');
      return
    }
    if (e.key === 'Enter' && e.target?.closest?.('input, textarea, select, [contenteditable], [aria-modal="true"], .u1-property-shell')) return;
    if (e.key === 'Enter' && S.mode === 'MATCHPROP') {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      return
    }
    if (e.key === 'Enter' && S.mode === 'ZOOMRT') {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      finishDirect12('ZOOM REALTIME: complete');
      return
    }
    if (e.key === 'Enter' && S.mode === 'MEASURE') {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      finishDirect12('DIST: cancelled');
      return
    }
  }, 'capture', 2000);
  window.addEventListener('mousedown', e => {
    if (!canvasWrap12?.contains(/** @type {Node} */ (e.target))) return;
    if (S.mode === 'ZOOMRT') {
      if (e.button === 2) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        finishDirect12('ZOOM REALTIME: complete');
        return
      }
      if (e.button !== 0) return;
      if (S.viewportEdit && currentViewport?.()?.locked) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        zoomSession12 = null;
        log('VPLOCK: viewport locked; unlock to realtime zoom');
        return
      }
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const r = canvasWrap12.getBoundingClientRect(),
        sx = e.clientX - r.left,
        sy = e.clientY - r.top;
      G.navPushView?.('ZOOM_REALTIME');
      zoomSession12 = {
        startY: e.clientY,
        startScale: S.view.s,
        sx,
        sy,
        anchor: wrd(sx, sy)
      };
      return
    }
    if (S.mode === 'MATCHPROP' && e.button === 0) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const p = eventPoint12(e);
      if (!p) return;
      const arr = activeArray12(),
        i = activeHit12(p);
      if (i < 0) {
        log(S.matchSource === null ? 'MATCHPROP: select source object' : 'MATCHPROP: select target object / Esc cancel');
        return
      }
      if (S.matchSource === null) {
        S.matchSource = i;
        S.selected.clear();
        S.selected.add(i);
        R.draw();
        log('MATCHPROP: source selected; select target object(s) / Esc cancel');
        return
      }
      if (i === S.matchSource) {
        log('MATCHPROP: source object cannot be its own target');
        return
      }
      const target = arr[i];
      if (!target) {
        log('MATCHPROP: invalid target');
        return
      }
      if (typeof R.isObjectLocked === 'function' && R.isObjectLocked(target)) {
        log('MATCHPROP: target object or layer is locked');
        return
      }
      if (typeof historyPrepare === 'function') historyPrepare('MATCHPROP');
      R.copyProps(arr[S.matchSource], target);
      if (typeof R.historyCommit === 'function') R.historyCommit();
      S.selected.clear();
      S.selected.add(i);
      R.draw();
      log('MATCHPROP: properties applied; select next target / Esc cancel');
      return
    }
    if (S.mode === 'MEASURE' && e.button === 0) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const p = eventPoint12(e);
      if (!p) return;
      if (!S.basePoint) {
        S.basePoint = clone12(p);
        S.temp = null;
        log('DIST: specify second point / Esc cancel');
        return
      }
      const a = S.basePoint,
        b = p,
        dx = b.x - a.x,
        dy = b.y - a.y,
        d = Math.hypot(dx, dy),
        ang = Math.atan2(dy, dx) * 180 / Math.PI;
      lastMeasure12 = {
        distance: d,
        dx,
        dy,
        angle: ang,
        a: clone12(a),
        b: clone12(b)
      };
      S.basePoint = null;
      S.temp = null;
      if (typeof R.setMode === 'function') R.setMode('SELECT');
      if (typeof R.draw === 'function') R.draw();
      log(`DIST = ${d.toFixed(3)} | ΔX = ${dx.toFixed(3)} | ΔY = ${dy.toFixed(3)} | angle = ${ang.toFixed(2)}°`);
      return
    }
  }, true);
  window.addEventListener('mousemove', e => {
    if (!zoomSession12 || S.mode !== 'ZOOMRT') return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    const k = Math.exp((zoomSession12.startY - e.clientY) * 0.012),
      max = S.viewportEdit ? 200 : 80,
      min = S.viewportEdit ? 0.001 : 0.05;
    S.view.s = Math.max(min, Math.min(max, zoomSession12.startScale * k));
    S.view.x = zoomSession12.sx - zoomSession12.anchor.x * S.view.s;
    S.view.y = zoomSession12.sy - zoomSession12.anchor.y * S.view.s;
    R.requestCadDrawFrame()
  }, true);
  window.addEventListener('mouseup', e => {
    if (!zoomSession12) return;
    zoomSession12 = null;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    log('ZOOM REALTIME: ready / Esc or Enter complete')
  }, true);
  window.__iCADRegisterTopbarEnsure('ui-v13', patchUi12);
  patchUi12();
  window.__iCAD_UI_POLISH_V13__ = {
    version: UI12,
    copiedProperties: copiedProperties12,
    state: () => ({
      mode: S.mode,
      matchSource: S.matchSource,
      basePoint: S.basePoint,
      lastMeasure: lastMeasure12,
      view: {
        ...S.view
      },
      adSelectHidden: document.querySelector('.icad-ad-select')?.hidden ?? null
    })
  };
  log(UI12 + ' ready · CAD command lifecycle audit');
})();
/* ===== ui/055-ui-polish-v14.js ===== */
(() => {
  'use strict';
  const UI14 = 'iCAD 3.2 F1 UI Polish v14';

  function patchAdWindow14() {
    const sel = document.querySelector('#topbar .icad-ad-select');
    if (!sel) return;
    const recipes = window.__iCAD_UI_POLISH_V7__?.recipes || [];
    const empty = !recipes.length;
    sel.hidden = false;
    sel.removeAttribute('hidden');
    sel.setAttribute('aria-hidden', 'false');
    if (empty) {
      if (sel.options.length !== 1 || sel.options[0].textContent !== '' || sel.options[0].value !== '__EMPTY__') sel.innerHTML = '<option value="__EMPTY__"></option>';
      sel.disabled = true;
      sel.classList.add('icad-ad-empty');
      sel.setAttribute('aria-label', '尚未載入 Recipe');
    } else {
      sel.disabled = false;
      sel.classList.remove('icad-ad-empty');
      sel.setAttribute('aria-label', '已載入 Recipe');
    }
  }

  window.__iCADRegisterTopbarEnsure('ui-v14-ad', patchAdWindow14);
  patchAdWindow14();
  window.__iCAD_UI_POLISH_V14__ = {
    version: UI14,
    fullscreenRetired: true,
    patchAdWindow: patchAdWindow14,
    state: () => ({
      fullscreenRetired: true,
      adVisible: !!document.querySelector('.icad-ad-select') && !document.querySelector('.icad-ad-select').hidden,
      adEmpty: document.querySelector('.icad-ad-select')?.classList.contains('icad-ad-empty') || false
    })
  };
  log(UI14 + ' ready · fullscreen retired · blank AD window retained');
})();
/* ===== ui/056-ui-polish-v15.js ===== */
(() => {
  'use strict';
  const UI15 = 'iCAD 3.2 F1 UI Polish v15';
  window.__iCAD_UI_POLISH_V15__ = {
    version: UI15,
    retired: true,
    fullscreenRetired: true,
    state: () => ({
      retired: true,
      fullscreen: false
    })
  };
})();
/* ===== ui/058-ui-polish-v16.js ===== */
(() => {
  'use strict';
  const UI16 = 'iCAD 3.2 F1 UI Polish v16';
  const viewItems16 = [
    ['重繪', 'REDRAWVIEW'],
    ['重生成', 'REGENVIEW'],
    ['全部重生成', 'REGENALLVIEW'],
    '-',
    ['縮放', '', '›'],
    ['平移', '', '›'],
    '-',
    ['視埠', '', '›'],
    ['顯示', '', '›'],
    '-',
  ];
  const viewCascade16 = {
    '縮放': [{
        label: '即時縮放',
        hint: 'ZOOMRT',
        command: 'ZOOMRT'
      },
      {
        label: '視窗縮放',
        hint: 'ZOOMW',
        command: 'ZOOMW'
      },
      {
        label: '全部顯示',
        hint: 'ZOOME',
        command: 'ZOOME'
      },
      {
        label: '上一視圖',
        hint: 'ZOOMP',
        command: 'ZOOMP'
      }
    ],
    '平移': [{
      label: '即時平移',
      hint: 'PAN',
      command: 'PAN'
    }],
    '視埠': [{
        label: '模型空間',
        hint: 'MODEL',
        command: 'MODEL'
      },
      {
        label: '配置空間',
        hint: 'LAYOUT',
        command: 'LAYOUT'
      },
      {
        label: '進入視埠',
        hint: 'MSPACE',
        command: 'MSPACE'
      },
      '-',
      {
        label: '轉換物件到視埠',
        hint: 'VPORTFIT',
        command: 'VPORTFIT'
      },
      {
        label: '循環視埠',
        hint: 'VPCYCLE',
        command: 'VPCYCLE'
      },
      {
        label: '重建視埠',
        hint: 'VPORT',
        command: 'VPORT'
      },
      {
        label: '2 個視埠',
        hint: 'VPORT 2',
        command: 'VPORT 2'
      },
      {
        label: '4 個視埠',
        hint: 'VPORT 4',
        command: 'VPORT 4'
      },
      '-',
      {
        label: '鎖定視埠',
        hint: 'VPLOCK ON',
        command: 'VPLOCK ON'
      },
      {
        label: '解除視埠鎖定',
        hint: 'VPLOCK OFF',
        command: 'VPLOCK OFF'
      },
      {
        label: '圖紙置中',
        hint: 'PAPERFIT',
        command: 'PAPERFIT'
      }
    ],
    '顯示': [{
        label: '格線開',
        hint: 'GRID ON',
        command: 'GRID ON'
      },
      {
        label: '格線關',
        hint: 'GRID OFF',
        command: 'GRID OFF'
      },
      '-',
      {
        label: '影像邊框開',
        hint: 'IMAGEFRAME ON',
        command: 'IMAGEFRAME ON'
      },
      {
        label: '影像邊框關',
        hint: 'IMAGEFRAME OFF',
        command: 'IMAGEFRAME OFF'
      }
    ]
  };

  function applyViewMenu16() {
    if (typeof menuDefs !== 'undefined') menuDefs['檢視(V)'] = viewItems16.map(x => Array.isArray(x) ? [...x] : x);
    const v9 = window.__iCAD_UI_POLISH_V9__;
    if (v9?.cascadeDefs) Object.assign(v9.cascadeDefs, viewCascade16);
  }

  function bindViewCascade16() {
    const popup = document.getElementById('menupopup');
    const v9 = window.__iCAD_UI_POLISH_V9__;
    if (!popup?.classList.contains('icad-view-menu-v16') || !v9) return;
    [...popup.querySelectorAll('button')].forEach(btn => {
      const label = btn.dataset.menuLabel || '';
      btn.onmouseenter = () => {
        if (viewCascade16[label]) v9.renderCascade(btn, label);
        else v9.hideCascade()
      };
      if (viewCascade16[label]) btn.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        v9.renderCascade(btn, label)
      }, true);
    });
  }
  applyViewMenu16();
  window.__iCAD_MENU_LIFECYCLE_V1__?.register('ui-v16-view-cascade', {
    beforeOpen() {
      window.__iCAD_UI_POLISH_V9__?.hideCascade?.()
    },
    afterOpen({
      label,
      popup
    }) {
      if (popup) {
        popup.classList.toggle('icad-view-menu-v16', label === '檢視(V)');
        if (label === '檢視(V)') bindViewCascade16()
      }
    }
  });
  const viewRegenState16 = {
    version: 'iCAD View Regeneration v0.1',
    displayRefreshes: 0,
    regenGeneration: 0,
    views: {},
    last: null
  };

  function viewRegenKey16() {
    if (S.currentSpace === 'MODEL') return 'MODEL';
    const lay = S.layouts?.items?.[S.layouts.current],
      lid = lay?.layoutId || S.layouts.current || 'Layout';
    if (S.viewportEdit) {
      const vp = lay?.viewports?.[S.activeViewportIndex];
      return `VP:${lid}:${vp?.viewportId||S.activeViewportIndex}`
    }
    return `LAYOUT:${lid}`
  }

  function viewRegenKeys16() {
    const keys = ['MODEL'];
    for (const [name, lay] of Object.entries(S.layouts?.items || {})) {
      const lid = lay?.layoutId || name;
      keys.push(`LAYOUT:${lid}`);
      for (let i = 0; i < (lay?.viewports || []).length; i++) {
        const vp = lay.viewports[i];
        keys.push(`VP:${lid}:${vp?.viewportId||i}`)
      }
    }
    return [...new Set(keys)]
  }

  function viewRegenObjects16(key) {
    if (key === 'MODEL' || String(key).startsWith('VP:')) return S.objects || [];
    if (String(key).startsWith('LAYOUT:')) {
      const id = String(key).slice(7);
      for (const [name, lay] of Object.entries(S.layouts?.items || {}))
        if (String(lay?.layoutId || name) === id) return lay?.layoutObjects || []
    }
    return []
  }

  function viewRegenExtents16(key) {
    let out = null;
    for (const o of viewRegenObjects16(key)) {
      if (!o) continue;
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
        minx: b.minx,
        miny: b.miny,
        maxx: b.maxx,
        maxy: b.maxy
      }
    }
    return out
  }

  function runViewRefresh16(kind) {
    const k = String(kind || '').toUpperCase();
    if (k === 'REDRAWVIEW') {
      viewRegenState16.displayRefreshes++;
      viewRegenState16.last = {
        kind: 'REDRAW',
        keys: [],
        generation: viewRegenState16.regenGeneration
      };
      R.draw();
      log('REDRAW: display refreshed · database/extents generation unchanged');
      return true
    }
    const keys = k === 'REGENALLVIEW' ? viewRegenKeys16() : [viewRegenKey16()],
      touched = [];
    for (const key of keys) {
      const generation = ++viewRegenState16.regenGeneration,
        extents = viewRegenExtents16(key);
      viewRegenState16.views[key] = {
        generation,
        extents
      };
      touched.push(key)
    }
    viewRegenState16.displayRefreshes++;
    viewRegenState16.last = {
      kind: k === 'REGENALLVIEW' ? 'REGENALL' : 'REGEN',
      keys: touched.slice(),
      generation: viewRegenState16.regenGeneration
    };
    R.draw();
    log(k === 'REGENALLVIEW' ? (`REGENALL: regenerated ${touched.length} active-drawing view(s)`) : (`REGEN: regenerated ${touched[0]||'current view'}`));
    return true
  }
  window.__iCAD_VIEW_REGEN_V01__ = {
    version: viewRegenState16.version,
    refresh: runViewRefresh16,
    currentKey: viewRegenKey16,
    allKeys: viewRegenKeys16,
    state: () => JSON.parse(JSON.stringify(viewRegenState16)),
    masterGridDelta: 0,
    geometryBrainDelta: 0
  };
  __iCADRegisterCommandModule('cmdBase16', function (raw) {
    const parts = String(raw || '').trim().split(/\s+/),
      head = (parts[0] || '').toUpperCase(),
      arg = (parts[1] || '').toUpperCase();
    if (['REDRAWVIEW', 'REGENVIEW', 'REGENALLVIEW'].includes(head)) return runViewRefresh16(head);
    if (head === 'GRID') {
      if (typeof G.draftingGridCommand === 'function') return G.draftingGridCommand(parts.slice(1));
      if (arg === 'ON' || arg === 'OFF') {
        S.flags.GRID = arg === 'ON';
        R.updateStatusToggles?.();
        R.draw();
        log('GRID ' + arg);
        return
      }
    }
    return __ICAD_CMD_PASS;
  });
  window.__iCAD_UI_POLISH_V16__ = {
    version: UI16,
    viewItems: viewItems16,
    viewCascade: viewCascade16,
    applyViewMenu: applyViewMenu16,
    bindViewCascade: bindViewCascade16,
    state: () => ({
      viewMenu: [...(menuDefs?.['檢視(V)'] || [])],
      fullscreen: !!document.fullscreenElement
    })
  };
  log(UI16 + ' ready · compact cascading View menu · native fullscreen retained');
})();
/* ===== ui/060-ui-polish-v17.js ===== */
(() => {
  'use strict';
  const UI17 = 'iCAD 3.2 F1 UI Polish v17';
  const menu17 = {
    version: UI17
  };

  function runInput17(value) {
    return typeof R.v31RunCommandInput === 'function' ? R.v31RunCommandInput(value) : R.cmd(value)
  }

  function state312() {
    return typeof G.v312State !== 'undefined' ? G.v312State : null
  }

  function state313() {
    return typeof G.v313State !== 'undefined' ? G.v313State : null
  }

  function stateM2() {
    return window.__iCAD_M2__?.state || null
  }

  function stateGeo() {
    return window.__iCAD_GEOMETRY_OPTIONS__?.state || null
  }

  function activeItems17() {
    const m = String(S.mode || 'SELECT').toUpperCase(),
      g = stateGeo(),
      s2 = state312(),
      s3 = state313(),
      cm = stateM2();
    const items = /** @type {any[]} */ ([{
        label: '完成 ' + m,
        hint: 'Enter',
        action: () => R.v31FinishCurrent('right-click')
      },
      {
        label: '取消 ' + m,
        hint: 'Esc',
        action: () => R.cancelActiveCommandToSelect('Cancel')
      },
      '-'
    ]);
    if (['PLINE', 'SPLINE', 'REVISION', 'SKETCH'].includes(m)) items.push({
      label: '閉合 Close',
      hint: 'C',
      action: () => {
        closePolylineFromCommand();
        R.v31EndCommand(m + ' closed')
      }
    });
    if (['LINE', 'PLINE', 'SPLINE', 'REVISION', 'SKETCH'].includes(m)) items.push({
      label: '復原上一點 Undo',
      hint: 'U',
      action: undoOpenDrawVertex
    });
    if (m === 'LINE' && S.basePoint && s2?.lineStart) items.push({
      label: '閉合至第一點',
      hint: 'C',
      action: () => G.v312CloseLine()
    });
    if (m === 'CIRCLE' && S.basePoint) items.push({
      label: '直徑 Diameter',
      hint: 'D',
      checked: !!s2?.circleDiameter,
      action: () => runInput17('D')
    });
    if (m === 'ARC') {
      const points = g?.arc?.points || [],
        method = g?.arc?.method || '3P';
      if (!points.length) items.push({
        label: '中心－起點－終點',
        hint: 'C',
        action: () => runInput17('C')
      }, {
        label: '起點－中心－終點',
        hint: 'SCE',
        action: () => runInput17('SCE')
      }, {
        label: '起點－中心－角度',
        hint: 'SCA',
        action: () => runInput17('SCA')
      }, {
        label: '起點－終點－角度',
        hint: 'SEA',
        action: () => runInput17('SEA')
      });
      if (points.length >= 2 && ['CENTER_START_END', 'START_CENTER_END'].includes(method)) items.push({
        label: '夾角 Angle',
        hint: 'A',
        action: () => runInput17('A')
      }, {
        label: '弦長 Chord',
        hint: 'L',
        action: () => runInput17('L')
      });
    }
    if (m === 'RECT' && g) items.push({
      label: `倒角 Chamfer ${g.rect.chamfer1},${g.rect.chamfer2}`,
      hint: 'C',
      action: () => runInput17('C')
    }, {
      label: `圓角 Fillet ${g.rect.fillet}`,
      hint: 'F',
      action: () => runInput17('F')
    }, {
      label: `寬度 Width ${g.rect.width}`,
      hint: 'W',
      action: () => runInput17('W')
    }, {
      label: '尺寸 Dimensions',
      hint: 'D',
      action: () => runInput17('D')
    }, {
      label: '面積 Area',
      hint: 'A',
      action: () => runInput17('A')
    });
    if (m === 'FILLET' && g) items.push({
      label: `半徑 Radius ${g.fillet.radius}`,
      hint: 'R',
      action: () => runInput17('R')
    }, {
      label: '半徑歸零 Zero',
      hint: 'Z',
      action: () => runInput17('Z')
    }, {
      label: '單一 Polyline 頂點 Vertex',
      hint: 'V',
      checked: cm?.fillet?.polylineMode === 'VERTEX',
      action: () => runInput17('V')
    }, {
      label: '整體 Polyline Whole',
      hint: 'P',
      checked: cm?.fillet?.polylineMode === 'WHOLE',
      action: () => runInput17('P')
    }, {
      label: '連續 Multiple',
      hint: 'M',
      checked: !!g.fillet.multiple,
      action: () => runInput17('M')
    });
    if (m === 'CHAMFER' && g) items.push({
      label: `距離 Distance ${g.chamfer.distance1},${g.chamfer.distance2}`,
      hint: 'D',
      action: () => runInput17('D')
    }, {
      label: `角度 Angle ${g.chamfer.angle}°`,
      hint: 'A',
      action: () => runInput17('A')
    }, {
      label: '距離歸零 Zero',
      hint: 'Z',
      action: () => runInput17('Z')
    }, {
      label: '單一 Polyline 頂點 Vertex',
      hint: 'V',
      checked: cm?.chamfer?.polylineMode === 'VERTEX',
      action: () => runInput17('V')
    }, {
      label: '整體 Polyline Whole',
      hint: 'P',
      checked: cm?.chamfer?.polylineMode === 'WHOLE',
      action: () => runInput17('P')
    }, {
      label: '連續 Multiple',
      hint: 'M',
      checked: !!g.chamfer.multiple,
      action: () => runInput17('M')
    });
    if (m === 'OFFSET') items.push({
      label: '通過點 Through',
      hint: 'T',
      action: () => runInput17('T')
    }, {
      label: '刪除來源 Erase source',
      checked: !!s3?.offsetErase,
      action: () => {
        if (s3) {
          s3.offsetErase = !s3.offsetErase;
          log('OFFSET Erase ' + (s3.offsetErase ? 'Yes' : 'No'))
        }
      }
    }, {
      label: '圖層 Layer: ' + (s3?.offsetLayer || 'SOURCE'),
      action: () => {
        if (s3) {
          s3.offsetLayer = s3.offsetLayer === 'SOURCE' ? 'CURRENT' : 'SOURCE';
          log('OFFSET Layer ' + s3.offsetLayer)
        }
      }
    });
    if (m === 'TRIM') items.push({
      label: '全部作為切割邊',
      hint: 'ALL',
      action: () => R.cmd('TRIM ALL')
    }, {
      label: '切換至 Extend',
      hint: 'E',
      action: () => runInput17('E')
    });
    if (m === 'EXTEND') items.push({
      label: '全部作為邊界',
      hint: 'ALL',
      action: () => R.cmd('EXTEND ALL')
    }, {
      label: '切換至 Trim',
      hint: 'T',
      action: () => runInput17('T')
    });
    if (m === 'MIRROR') items.push({
      label: '保留來源物件',
      hint: 'C',
      checked: !!s2?.mirrorCopy,
      action: () => runInput17(s2?.mirrorCopy ? 'N' : 'C')
    });
    if (!['FILLET', 'CHAMFER'].includes(m)) items.push({
      label: '連續 Multiple',
      checked: S.v31MultipleCommand === m,
      action: () => {
        S.v31MultipleCommand = S.v31MultipleCommand === m ? null : m;
        log('MULTIPLE ' + (S.v31MultipleCommand || 'OFF'))
      }
    });
    return items;
  }
  const contextBase17 = R.v31ContextItems;
  R.v31ContextItems = function () {
    if (S.v31GripSession) return [];
    return String(S.mode || 'SELECT').toUpperCase() === 'SELECT' ? contextBase17() : activeItems17()
  };
  const menuBase17 = R.v31Menu;
  R.v31Menu = function (items, title, x, y) {
    const out = menuBase17(items, title, x, y),
      popup = document.getElementById('menupopup');
    if (popup) popup.classList.toggle('icad-command-context-v17', String(title || '').endsWith('選項'));
    return out
  };

  function diagnosticState17() {
    const labels = [...(menuDefs?.['檔案(F)'] || []), ...(menuDefs?.['工具(T)'] || [])].flat().map(String).join('|').toUpperCase();
    return {
      commandOnly: ['DXFREPORT', 'DXFROUNDTRIP', 'DWGSTATUS'].every(c => !labels.includes(c)),
      commands: ['DXFREPORT', 'DXFROUNDTRIP', 'DWGSTATUS'],
      linetypeManagerButton: !!document.getElementById('TOP_LTYPE_MANAGER'),
      linetypeManagerCommand: true
    };
  }
  Object.assign(menu17, {
    activeItems: activeItems17,
    contextItems: () => R.v31ContextItems(),
    diagnosticState: diagnosticState17,
    state: () => ({
      mode: String(S.mode),
      labels: R.v31ContextItems().filter(x => x && typeof x === 'object').map(x => x.label),
      diagnostics: diagnosticState17()
    })
  });
  window.__iCAD_UI_POLISH_V17__ = menu17;

  log(UI17 + ' ready · command-aware shortcut menus restored · diagnostics remain command-only');
})();
