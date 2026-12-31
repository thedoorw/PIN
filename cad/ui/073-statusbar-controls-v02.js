// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R
} from '../platform/core/state.js';
import {
  closeOsnapPanel,
  icadStorage,
  icadStorageGet,
  icadStorageSet,
  log,
  saveCadTrackingSettings,
  toggle
} from '../platform/core/core.js';

(() => {
  'use strict';
  const V = 'iCAD Status Bar Controls v0.2.1',
    KEY = 'icad.statusbar.visible.v1';
  const ICONS = {
    GRID: `<svg class="icad-status-svg" viewBox="0 0 24 24" aria-hidden="true"><path class="d" d="M5 5v14M9.7 5v14M14.3 5v14M19 5v14M5 5h14M5 9.7h14M5 14.3h14M5 19h14"/></svg>`,
    SNAP: `<svg class="icad-status-svg" viewBox="0 0 24 24" aria-hidden="true"><path class="i" d="M6 6h5v5H6zM13 13h5v5h-5z"/><path class="a" d="M11 8.5h2M8.5 11v2M15.5 11v2M11 15.5h2"/></svg>`,
    ORTHO: `<svg class="icad-status-svg" viewBox="0 0 24 24" aria-hidden="true"><path class="i" d="M6 5v13h13"/><path class="a" d="M9 15v-6h6"/></svg>`,
    POLAR: `<svg class="icad-status-svg" viewBox="0 0 24 24" aria-hidden="true"><circle class="d" cx="8" cy="16" r="2"/><path class="i" d="M8 16L18 7"/><path class="a" d="M8 16a7 7 0 0 1 7-7"/></svg>`,
    OSNAP: `<svg class="icad-status-svg" viewBox="0 0 24 24" aria-hidden="true"><path class="i" d="M5 18L18 5"/><rect class="a" x="4.5" y="15.5" width="4" height="4"/><circle class="a" cx="17" cy="6" r="2"/></svg>`,
    OTRACK: `<svg class="icad-status-svg" viewBox="0 0 24 24" aria-hidden="true"><path class="d" d="M5 18h14M6 18V5"/><path class="i" d="M7 16L17 6"/><path class="a" d="M14.5 6H17v2.5"/></svg>`
  };
  const ITEMS = [{
      id: 'GRID',
      label: '格線'
    },
    {
      id: 'SNAP',
      label: '捕捉模式'
    },
    {
      id: 'ORTHO',
      label: '正交模式'
    },
    {
      id: 'POLAR',
      label: '極座標追蹤'
    },
    {
      id: 'OSNAP',
      label: '物件鎖點'
    },
    {
      id: 'OTRACK',
      label: '物件鎖點追蹤'
    }
  ];
  const LABELS = Object.fromEntries(ITEMS.map(x => [x.id, x.label]));
  let menu = null,
    menuButton = null,
    polarMenu = null;

  function readVisible() {
    const out = Object.fromEntries(ITEMS.map(x => [x.id, true]));
    try {
      const raw = typeof icadStorageGet === 'function' ? icadStorageGet(KEY, '') : '';
      const saved = raw ? JSON.parse(raw) : null;
      if (saved && typeof saved === 'object') ITEMS.forEach(x => {
        if (typeof saved[x.id] === 'boolean') out[x.id] = saved[x.id]
      })
    } catch (e) {
      /* 合理忽略：可選設定/中繼資料解析，失敗用預設值 */
    }
    return out
  }
  let visible = readVisible(),
    lastPersist = {
      ok: true,
      reason: 'initial'
    };

  function saveVisible(next) {
    const raw = JSON.stringify(next);
    try {
      if (typeof icadStorageSet !== 'function' || typeof icadStorageGet !== 'function') return {
        ok: false,
        reason: 'storage-adapter-unavailable'
      };
      if (typeof icadStorage !== 'undefined' && typeof icadStorage.isPersistent === 'function' && !icadStorage.isPersistent()) return {
        ok: false,
        reason: 'persistent-storage-unavailable'
      };
      const requested = icadStorageSet(KEY, raw) === true;
      const verified = icadStorageGet(KEY, null) === raw;
      return {
        ok: requested && verified,
        reason: requested && verified ? 'verified' : 'write-verification-failed'
      }
    } catch (e) {
      return {
        ok: false,
        reason: 'write-exception'
      }
    }
  }

  function commitVisible(id) {
    const before = {
        ...visible
      },
      next = {
        ...visible,
        [id]: visible[id] === false
      };
    const result = saveVisible(next);
    lastPersist = result;
    if (result.ok) {
      visible = next;
      return true
    }
    visible = before;
    try {
      log('STATUSBAR: 顯示設定儲存失敗，已還原變更')
    } catch (e) {
      /* 合理忽略：就緒/狀態訊息輸出失敗不影響功能 */
    }
    return false
  }

  function statusTarget(id) {
    const el = document.getElementById(id);
    return el?.closest('.status-cell,.status-split') || el
  }

  function applyVisibility() {
    ITEMS.forEach(x => {
      const el = statusTarget(x.id);
      if (!el) return;
      if (visible[x.id] === false) el.style.setProperty('display', 'none', 'important');
      else el.style.removeProperty('display')
    })
  }

  function ensureMenu() {
    if (menu?.isConnected) return menu;
    menu = document.createElement('div');
    menu.id = 'icadStatusOptionsMenu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', '狀態列選項');
    menu.innerHTML = ITEMS.map(x => `<button type="button" class="status-option" role="menuitemcheckbox" data-status-option="${x.id}"><span class="status-option-check"></span><span class="status-option-label">${x.label}</span></button>`).join('');
    menu.addEventListener('click', e => {
      const row = e.target.closest('[data-status-option]');
      if (!row) return;
      e.preventDefault();
      e.stopPropagation();
      const id = row.dataset.statusOption;
      commitVisible(id);
      applyVisibility();
      renderMenu();
      positionMenu()
    });
    document.body.appendChild(menu);
    return menu
  }

  function renderMenu() {
    ensureMenu();
    ITEMS.forEach(x => {
      const row = menu.querySelector(`[data-status-option="${x.id}"]`);
      if (!row) return;
      const on = visible[x.id] !== false;
      row.setAttribute('aria-checked', String(on));
      const c = row.querySelector('.status-option-check');
      if (c) c.textContent = on ? '✓' : ''
    })
  }

  function positionMenu() {
    if (!menuButton || !menu || menu.style.display === 'none') return;
    const r = menuButton.getBoundingClientRect();
    const mw = menu.offsetWidth || 190,
      mh = menu.offsetHeight || 170;
    menu.style.left = Math.max(4, Math.min(window.innerWidth - mw - 4, r.right - mw)) + 'px';
    menu.style.top = Math.max(4, r.top - mh - 3) + 'px'
  }

  function closeMenu() {
    if (!menu) return;
    menu.style.display = 'none';
    if (menuButton) {
      menuButton.classList.remove('active');
      menuButton.setAttribute('aria-expanded', 'false')
    }
  }

  function openMenu(e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    ensureMenu();
    if (menu.style.display === 'block') {
      closeMenu();
      return
    }
    renderMenu();
    menu.style.display = 'block';
    menuButton?.classList.add('active');
    menuButton?.setAttribute('aria-expanded', 'true');
    positionMenu()
  }

  function ensureHamburger() {
    const st = document.querySelector('.status');
    if (!st) return null;
    let b = document.getElementById('STATUS_OPTIONS');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.id = 'STATUS_OPTIONS';
      b.className = 'status-options-btn';
      b.dataset.statusKey = 'CUSTOMIZE';
      b.dataset.tip = '狀態列選項';
      b.title = '狀態列選項';
      b.setAttribute('aria-label', '狀態列選項');
      b.setAttribute('aria-haspopup', 'menu');
      b.setAttribute('aria-expanded', 'false');
      b.innerHTML = '<span class="status-menu-glyph" aria-hidden="true"></span>';
      st.appendChild(b)
    }
    if (!b.dataset.statusOptionsBound) {
      b.dataset.statusOptionsBound = 'v02';
      b.addEventListener('click', openMenu)
    }
    menuButton = b;
    return b
  }

  function normalizeOsnapCaret() {
    const a = document.getElementById('OSNAP_MENU'),
      w = a?.closest('.status-split'),
      b = document.getElementById('OSNAP');
    if (w) {
      w.dataset.statusKey = 'OSNAP';
      w.classList.add('osnap-split')
    }
    if (b && !b.dataset.splitSyncBound) {
      b.dataset.splitSyncBound = 'v02';
      b.addEventListener('click', () => queueMicrotask(syncSplitStates))
    }
    if (a) {
      a.textContent = '';
      a.type = 'button';
      a.dataset.tip = '常駐物件鎖點設定';
      a.title = '常駐物件鎖點設定';
      a.setAttribute('aria-label', '常駐物件鎖點設定');
      if (!a.dataset.polarCloseBound) {
        a.dataset.polarCloseBound = 'v02';
        a.addEventListener('click', closePolarMenu, true)
      }
    }
  }

  function ensurePolarMenu() {
    if (polarMenu?.isConnected) return polarMenu;
    polarMenu = document.createElement('div');
    polarMenu.id = 'icadPolarMenu';
    polarMenu.setAttribute('role', 'menu');
    polarMenu.setAttribute('aria-label', '極座標追蹤設定');
    const angles = [90, 45, 30, 22.5, 18, 15, 10, 5];
    polarMenu.innerHTML = angles.map(n => `<button type="button" class="polar-option" data-polar-angle="${n}"><span class="polar-check"></span><span>增量角 ${n}°</span></button>`).join('') + '<div class="polar-divider"></div><button type="button" class="polar-option" data-polar-more="1"><span class="polar-check"></span><span>其他角度…</span></button>';
    polarMenu.addEventListener('click', e => {
      const row = e.target.closest('.polar-option');
      if (!row) return;
      e.preventDefault();
      e.stopPropagation();
      if (row.dataset.polarAngle) {
        const n = Number(row.dataset.polarAngle);
        if (Number.isFinite(n) && n > 0) {
          S.polarSettings.angle = n;
          if (!S.flags.POLAR) toggle('POLAR');
          else if (S.flags.ORTHO) toggle('ORTHO');
          else {
            R.updateStatusToggles();
            saveCadTrackingSettings?.();
            R.draw?.()
          }
          syncSplitStates();
          try {
            log('POLAR ' + n + '°')
          } catch (_) {
            /* 合理忽略：就緒/狀態訊息輸出失敗不影響功能 */
          }
        }
        closePolarMenu();
        return
      }
      if (row.dataset.polarMore) {
        const v = prompt('Polar angle increment', String(S.polarSettings.angle || 45));
        if (v !== null) {
          const n = parseFloat(v);
          if (Number.isFinite(n) && n > 0) {
            S.polarSettings.angle = n;
            if (!S.flags.POLAR) toggle('POLAR');
            else if (S.flags.ORTHO) toggle('ORTHO');
            else {
              R.updateStatusToggles();
              saveCadTrackingSettings?.();
              R.draw?.()
            }
            syncSplitStates();
            try {
              log('POLAR ' + n + '°')
            } catch (_) {
              /* 合理忽略：就緒/狀態訊息輸出失敗不影響功能 */
            }
          }
        }
        closePolarMenu()
      }
    });
    document.body.appendChild(polarMenu);
    return polarMenu
  }

  function renderPolarMenu() {
    ensurePolarMenu();
    polarMenu.querySelectorAll('[data-polar-angle]').forEach(row => {
      row.querySelector('.polar-check').textContent = Number(row.dataset.polarAngle) === Number(S.polarSettings.angle) ? '✓' : ''
    })
  }

  function closePolarMenu() {
    if (polarMenu) polarMenu.style.display = 'none';
    document.getElementById('POLAR_MENU')?.setAttribute('aria-expanded', 'false')
  }

  function openPolarMenu(e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    const a = document.getElementById('POLAR_MENU');
    if (!a) return;
    ensurePolarMenu();
    if (polarMenu.style.display === 'block') {
      closePolarMenu();
      return
    }
    closeMenu();
    closeOsnapPanel?.();
    renderPolarMenu();
    polarMenu.style.display = 'block';
    const r = a.getBoundingClientRect(),
      mw = polarMenu.offsetWidth || 154,
      mh = polarMenu.offsetHeight || 230;
    polarMenu.style.left = Math.max(4, Math.min(innerWidth - mw - 4, r.right - mw)) + 'px';
    polarMenu.style.top = Math.max(4, r.top - mh - 3) + 'px';
    a.setAttribute('aria-expanded', 'true')
  }

  function normalizePolarCaret() {
    const a = document.getElementById('POLAR_MENU'),
      w = a?.closest('.status-split'),
      b = document.getElementById('POLAR');
    if (w) w.dataset.statusKey = 'POLAR';
    if (b && !b.dataset.splitSyncBound) {
      b.dataset.splitSyncBound = 'v02';
      b.addEventListener('click', () => queueMicrotask(syncSplitStates))
    }
    if (!a) return;
    a.textContent = '';
    a.type = 'button';
    a.dataset.tip = '極座標追蹤設定';
    a.title = '極座標追蹤設定';
    a.setAttribute('aria-label', '極座標追蹤設定');
    a.setAttribute('aria-haspopup', 'menu');
    a.setAttribute('aria-expanded', 'false');
    if (!a.dataset.polarBound) {
      a.dataset.polarBound = 'v02';
      a.addEventListener('click', openPolarMenu)
    }
  }

  function syncSplitStates() {
    document.querySelector('.polar-split')?.classList.toggle('active', !!S.flags?.POLAR);
    document.querySelector('.osnap-split')?.classList.toggle('active', !!S.flags?.OSNAP)
  }

  function apply() {
    Object.keys(ICONS).forEach(id => {
      const b = document.getElementById(id);
      if (!b) return;
      if (b.dataset.statusIconPatch !== 'v02' || !b.querySelector('.icad-status-svg')) {
        b.innerHTML = ICONS[id];
        b.dataset.statusIconPatch = 'v02'
      }
      b.dataset.statusKey = id;
      b.dataset.tip = LABELS[id];
      b.title = LABELS[id];
      b.setAttribute('aria-label', LABELS[id])
    });
    normalizeOsnapCaret();
    normalizePolarCaret();
    syncSplitStates();
    ensureHamburger();
    ensureMenu();
    ensurePolarMenu();
    applyVisibility();
    renderMenu();
    const c = document.getElementById('coord');
    if (c) {
      c.setAttribute('aria-hidden', 'true');
      c.dataset.retiredVisible = 'true'
    }
  }
  apply();
  const st = document.querySelector('.status');
  if (st) new MutationObserver(() => queueMicrotask(apply)).observe(st, {
    childList: true,
    subtree: false
  });
  document.addEventListener('mousedown', e => {
    if (menu?.style.display === 'block' && !e.target.closest('#icadStatusOptionsMenu') && !e.target.closest('#STATUS_OPTIONS')) closeMenu();
    if (polarMenu?.style.display === 'block' && !e.target.closest('#icadPolarMenu') && !e.target.closest('#POLAR_MENU')) closePolarMenu()
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (menu?.style.display === 'block') {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeMenu();
      menuButton?.focus()
    } else if (polarMenu?.style.display === 'block') {
      e.preventDefault();
      e.stopImmediatePropagation();
      closePolarMenu();
      document.getElementById('POLAR_MENU')?.focus()
    }
  }, true);
  window.addEventListener('resize', () => {
    closeMenu();
    closePolarMenu()
  }, {
    passive: true
  });
  window.__iCAD_STATUSBAR_CONTROLS_V02__ = {
    version: V,
    apply,
    open: openMenu,
    close: closeMenu,
    state: () => ({
      icons: Object.keys(ICONS).filter(id => !!document.querySelector('#' + id + ' .icad-status-svg')).length,
      coordinateVisible: getComputedStyle(document.getElementById('coord')).display !== 'none',
      toggleHeights: Object.keys(ICONS).map(id => Math.round(document.getElementById(id)?.getBoundingClientRect().height || 0)),
      osnapCaretHeight: Math.round(document.getElementById('OSNAP_MENU')?.getBoundingClientRect().height || 0),
      hamburgerHeight: Math.round(document.getElementById('STATUS_OPTIONS')?.getBoundingClientRect().height || 0),
      hamburgerRight: Math.round(document.getElementById('STATUS_OPTIONS')?.getBoundingClientRect().right || 0),
      visible: {
        ...visible
      },
      menuOpen: menu?.style.display === 'block',
      persistence: {
        ...lastPersist
      }
    })
  };
  // Compatibility alias for older QA/introspection only.
  window.__iCAD_STATUSBAR_ICON_PATCH_V01__ = window.__iCAD_STATUSBAR_CONTROLS_V02__;
  try {
    log(V + ' ready · 6 status toggles · OSNAP split 22px · status options ready')
  } catch (e) {
    /* 合理忽略：就緒/狀態訊息輸出失敗不影響功能 */
  }
})();
