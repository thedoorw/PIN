// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  closeMenuPopup,
  closeOsnapPanel,
  log,
  saveCadTrackingSettings
} from '../platform/core/core.js';

(() => {
  const OSNAP_FIX_VERSION = 'iCAD 3.1 OSNAP Context Fix 1';
  const order = ['ENDPOINT', 'MIDPOINT', 'CENTER', 'GEOCENTER', 'NODE', 'QUADRANT', 'INTERSECTION', 'EXTENSION', 'INSERTSNAP', 'PERP', 'TANGENT', 'NEAREST', 'APPINT', 'PARALLEL'];
  const labels = {
    ENDPOINT: '端點',
    MIDPOINT: '中點',
    CENTER: '中心點',
    GEOCENTER: '幾何中心點',
    NODE: '節點',
    QUADRANT: '四分點',
    INTERSECTION: '交點',
    EXTENSION: '延伸',
    INSERTSNAP: '插入',
    PERP: '垂足',
    TANGENT: '相切點',
    NEAREST: '最近點',
    APPINT: '外觀交點',
    PARALLEL: '平行'
  };
  const symbols = {
    ENDPOINT: '□',
    MIDPOINT: '△',
    CENTER: '○',
    GEOCENTER: '▣',
    NODE: '•',
    QUADRANT: '◇',
    INTERSECTION: '×',
    EXTENSION: '—',
    INSERTSNAP: '▦',
    PERP: '⊥',
    TANGENT: '⊙',
    NEAREST: '⌁',
    APPINT: '※',
    PARALLEL: '∥'
  };

  function saveSnap() {
    S.osnapMode = 'PERSISTENT';
    saveCadTrackingSettings?.();
    R.updateStatusToggles?.()
  }

  function popupAnchor() {
    return document.querySelector('.status-split') || document.getElementById('OSNAP')
  }

  function positionPopup() {
    const panel = document.getElementById('osnapPanel'),
      anchor = popupAnchor();
    if (!panel || !anchor) return;
    panel.style.display = 'block';
    panel.style.visibility = 'hidden';
    const r = anchor.getBoundingClientRect(),
      w = panel.offsetWidth || 204,
      h = panel.offsetHeight || 366,
      gap = 4;
    let left = r.right - w,
      top = r.top - h - gap,
      placement = 'above-right-edge';
    if (left < 4) left = Math.max(4, r.left);
    if (left + w > innerWidth - 4) left = Math.max(4, innerWidth - w - 4);
    if (top < 4) {
      const sideLeft = r.left - w - gap,
        sideRight = r.right + gap;
      if (sideLeft >= 4) {
        left = sideLeft;
        top = Math.max(4, Math.min(r.bottom - h, innerHeight - h - 4));
        placement = 'left-edge'
      } else if (sideRight + w <= innerWidth - 4) {
        left = sideRight;
        top = Math.max(4, Math.min(r.bottom - h, innerHeight - h - 4));
        placement = 'right-edge'
      } else top = 4;
    }
    panel.style.left = Math.round(left) + 'px';
    panel.style.top = Math.round(top) + 'px';
    panel.style.visibility = 'visible';
    panel.dataset.placement = placement;
  }

  function togglePersistent(key) {
    S.osnapSettings[key] = !S.osnapSettings[key];
    saveSnap();
    R.renderOsnapPanel();
    log?.('OSNAP persistent: ' + order.filter(k => S.osnapSettings[k]).map(k => labels[k]).join(' / '))
  }

  function ensureSettingsDialog() {
    let back = document.getElementById('icadOsnapSettingsBackdrop');
    if (back) return back;
    back = document.createElement('div');
    back.id = 'icadOsnapSettingsBackdrop';
    back.innerHTML = '<div id="icadOsnapSettingsDialog" role="dialog" aria-modal="true" aria-label="物件鎖點設定"></div>';
    document.body.appendChild(back);
    back.addEventListener('mousedown', e => {
      if (e.target === back) closeOsnapSettingsDialog()
    });
    document.addEventListener('keydown', e => {
      const back = document.getElementById('icadOsnapSettingsBackdrop');
      if (!back || back.style.display === 'none' || !back.isConnected) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeOsnapSettingsDialog();
        return
      }
      if (e.key !== 'Tab') return;
      const items = [...back.querySelectorAll('button, input, select, textarea, [tabindex]')].filter(el => !el.disabled && el.tabIndex >= 0 && el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0],
        last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !back.contains(document.activeElement))) {
        e.preventDefault();
        last.focus()
      } else if (!e.shiftKey && (document.activeElement === last || !back.contains(document.activeElement))) {
        e.preventDefault();
        first.focus()
      }
    }, true);
    return back
  }

  function closeOsnapSettingsDialog() {
    const b = document.getElementById('icadOsnapSettingsBackdrop');
    if (b) b.style.display = 'none'
  }

  function openOsnapSettingsDialog() {
    closeOsnapPanel?.();
    const back = ensureSettingsDialog(),
      d = document.getElementById('icadOsnapSettingsDialog');
    d.innerHTML = `<div class="osd-head"><strong>草圖設定｜物件鎖點</strong><button data-osd-close aria-label="關閉">×</button></div><label class="osd-master"><input type="checkbox" data-osd-master ${S.flags.OSNAP?'checked':''}> 啟用物件鎖點（下方狀態列按鈕為總開關）</label><div class="osd-grid">${order.map(k=>`<label><input type="checkbox" data-osd-key="${k}" ${S.osnapSettings[k]?'checked':''}><span class="osd-symbol">${symbols[k]}</span><span>${labels[k]}</span></label>`).join('')}</div><div class="osd-foot"><button data-osd-all>全部選取</button><button data-osd-none>全部清除</button><span class="grow"></span><button data-osd-close>關閉</button></div>`;
    d.querySelector('[data-osd-master]').onchange = e => {
      S.flags.OSNAP = !!e.target.checked;
      saveSnap()
    };
    d.querySelectorAll('[data-osd-key]').forEach(c => c.onchange = () => {
      S.osnapSettings[c.dataset.osdKey] = c.checked;
      saveSnap()
    });
    d.querySelector('[data-osd-all]').onclick = () => {
      order.forEach(k => S.osnapSettings[k] = true);
      saveSnap();
      openOsnapSettingsDialog()
    };
    d.querySelector('[data-osd-none]').onclick = () => {
      order.forEach(k => S.osnapSettings[k] = false);
      saveSnap();
      openOsnapSettingsDialog()
    };
    d.querySelectorAll('[data-osd-close]').forEach(b => b.onclick = closeOsnapSettingsDialog);
    back.style.display = 'flex';
    d.querySelector('[data-osd-master]')?.focus()
  }
  G.icadOpenOsnapSettingsDialog = openOsnapSettingsDialog;
  R.renderOsnapPanel = function () {
    const panel = document.getElementById('osnapPanel');
    if (!panel) return;
    panel.className = 'osnap-panel icad-osnap-context-menu';
    panel.setAttribute('role', 'menu');
    panel.setAttribute('aria-label', '常駐物件鎖點');
    panel.innerHTML = order.map(k => `<button type="button" class="osnap-menu-item" role="menuitemcheckbox" aria-checked="${!!S.osnapSettings[k]}" data-osnap-row="${k}"><input type="checkbox" tabindex="-1" data-osnap-key="${k}" ${S.osnapSettings[k]?'checked':''}><span class="osnap-check">${S.osnapSettings[k]?'✓':''}</span><span class="osnap-symbol">${symbols[k]}</span><span class="osnap-name">${labels[k]}</span></button>`).join('') + `<div class="osnap-separator"></div><button type="button" class="osnap-menu-item osnap-settings-item" data-osnap-settings><span class="osnap-check"></span><span class="osnap-symbol">⚙</span><span class="osnap-name">物件鎖點設定...</span></button>`;
    panel.querySelectorAll('[data-osnap-row]').forEach(row => row.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      togglePersistent(row.dataset.osnapRow)
    });
    panel.querySelectorAll('input[data-osnap-key]').forEach(c => c.onchange = e => {
      e.stopPropagation();
      S.osnapSettings[c.dataset.osnapKey] = c.checked;
      saveSnap();
      R.renderOsnapPanel()
    });
    panel.querySelector('[data-osnap-settings]').onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      openOsnapSettingsDialog()
    };
    positionPopup();
  };
  R.openOsnapPanel = function (e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    const p = document.getElementById('osnapPanel');
    if (p?.style.display === 'block') {
      closeOsnapPanel?.();
      return
    }
    R.renderOsnapPanel()
  };
  let rightArmed = false;

  function isOsnapTarget(t) {
    return !!(t instanceof Element && t.closest('.status-split'))
  }
  window.addEventListener('mousedown', e => {
    if (e.button === 2 && isOsnapTarget(e.target)) {
      rightArmed = true;
      e.preventDefault();
      e.stopImmediatePropagation()
    }
  }, true);
  window.addEventListener('mouseup', e => {
    if (e.button === 2 && (rightArmed || isOsnapTarget(e.target))) {
      rightArmed = false;
      e.preventDefault();
      e.stopImmediatePropagation();
      closeMenuPopup?.();
      R.renderOsnapPanel();
      log?.('物件鎖點：常駐設定');
    }
  }, true);
  window.addEventListener('contextmenu', e => {
    if (rightArmed || isOsnapTarget(e.target)) {
      e.preventDefault();
      e.stopImmediatePropagation()
    }
  }, true);
  window.addEventListener('blur', () => {
    rightArmed = false
  });
  window.addEventListener('resize', () => {
    if (document.getElementById('osnapPanel')?.style.display === 'block') positionPopup()
  }, {
    passive: true
  });
  window.__iCAD_OSNAP_CONTEXT_FIX__ = {
    version: OSNAP_FIX_VERSION,
    order: [...order],
    labels: {
      ...labels
    },
    position: positionPopup,
    open: R.renderOsnapPanel,
    openSettings: openOsnapSettingsDialog
  };
})();
