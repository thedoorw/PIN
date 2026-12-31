// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S
} from '../platform/core/state.js';

(() => {
  'use strict';
  const ID = 'icadPropertyDropdown';

  function ensureMenu() {
    let m = document.getElementById(ID);
    if (m) return m;
    m = document.createElement('div');
    m.id = ID;
    m.setAttribute('role', 'listbox');
    m.addEventListener('keydown', e => {
      const rows = [...m.querySelectorAll('.u1p-row')];
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        const sel = document.getElementById(m.dataset.selectId);
        closeMenu();
        sel?.closest('.u1-property-shell')?.focus()
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        const i = rows.indexOf(document.activeElement);
        const next = e.key === 'ArrowDown' ? Math.min(rows.length - 1, i + 1) : Math.max(0, i - 1);
        rows[next]?.focus()
      }
    });
    document.body.appendChild(m);
    return m
  }

  function closeMenu() {
    const m = document.getElementById(ID);
    if (m) {
      m.classList.remove('open');
      m.replaceChildren();
      m.dataset.selectId = ''
    }
  }

  function el(tag, cls) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    return n
  }

  function linePattern(t) {
    t = String(t || 'CONTINUOUS').toUpperCase();
    if (t === 'DASHED') return 'repeating-linear-gradient(90deg,#222 0 9px,transparent 9px 14px)';
    if (t === 'CENTER') return 'repeating-linear-gradient(90deg,#222 0 12px,transparent 12px 16px,#222 16px 19px,transparent 19px 24px)';
    if (t === 'DOT') return 'repeating-linear-gradient(90deg,#222 0 2px,transparent 2px 6px)';
    if (t === 'PHANTOM') return 'repeating-linear-gradient(90deg,#222 0 12px,transparent 12px 16px,#222 16px 19px,transparent 19px 23px,#222 23px 26px,transparent 26px 31px)';
    return 'linear-gradient(#222,#222)'
  }

  function appendLabel(r, text) {
    const n = el('span', 'u1p-label');
    n.textContent = String(text ?? '');
    r.appendChild(n)
  }

  function makeRow(sel, opt) {
    const r = document.createElement('button');
    r.type = 'button';
    r.className = 'u1p-row';
    r.dataset.value = opt.value;
    r.setAttribute('role', 'option');
    const id = sel.id;
    if (id === 'TOP_LAYER_SELECT') {
      r.classList.add('layer');
      const name = String(opt.value),
        l = (typeof S.layers !== 'undefined' && S.layers.items?.[name]) || {};
      const cur = el('span', 'u1p-current');
      cur.textContent = (typeof S.layers !== 'undefined' && name === S.layers.current) ? '›' : '';
      r.appendChild(cur);
      const sw = el('span', 'u1p-swatch');
      sw.style.background = l.color || '#fff';
      r.appendChild(sw);
      const vis = el('span', 'u1p-vis' + (l.visible === false ? ' off' : ''));
      r.appendChild(vis);
      const lock = el('span', 'u1p-lock' + (l.locked ? ' locked' : ''));
      r.appendChild(lock);
      appendLabel(r, name);
    } else if (id === 'TOP_COLOR_SELECT') {
      r.classList.add('color');
      const sw = el('span', 'u1p-swatch');
      const v = String(opt.value || '');
      sw.style.background = v.toUpperCase() === 'BYLAYER' ? 'transparent' : (/^#[0-9a-f]{6}$/i.test(v) ? v : '#fff');
      r.appendChild(sw);
      appendLabel(r, opt.textContent.trim());
    } else if (id === 'TOP_LTYPE_SELECT') {
      r.classList.add('linetype');
      const ln = el('span', 'u1p-line');
      ln.style.backgroundImage = linePattern(opt.value);
      r.appendChild(ln);
      appendLabel(r, opt.textContent.trim());
    } else {
      r.classList.add('lineweight');
      const ln = el('span', 'u1p-lw');
      const v = String(opt.value).toUpperCase(),
        n = v === 'BYLAYER' ? 1 : Math.max(1, Math.min(4, Number(opt.value) || 1));
      ln.style.borderTopWidth = n + 'px';
      r.appendChild(ln);
      appendLabel(r, opt.textContent.trim());
    }
    const selected = String(sel.value) === String(opt.value);
    r.classList.toggle('selected', selected);
    r.setAttribute('aria-selected', selected ? 'true' : 'false');
    r.addEventListener('click', () => {
      sel.value = opt.value;
      sel.dispatchEvent(new Event('change', {
        bubbles: true
      }));
      closeMenu();
      sel.closest('.u1-property-shell')?.focus()
    });
    return r
  }

  function openMenu(sel, shell, focusRow = false) {
    const m = ensureMenu();
    m.replaceChildren();
    m.dataset.selectId = sel.id;
    const opts = [...sel.options].filter(o => !o.disabled && o.value !== '__MANAGER__');
    for (const o of opts) m.appendChild(makeRow(sel, o));
    const r = shell.getBoundingClientRect();
    m.style.width = Math.round(r.width) + 'px';
    m.style.left = Math.round(r.left) + 'px';
    m.style.top = Math.round(r.bottom + 1) + 'px';
    m.classList.add('open');
    const mr = m.getBoundingClientRect();
    if (mr.bottom > innerHeight - 2) m.style.top = Math.max(2, Math.round(r.top - mr.height - 1)) + 'px';
    if (focusRow) (m.querySelector('.u1p-row.selected') || m.querySelector('.u1p-row'))?.focus()
  }

  function bind() {
    document.querySelectorAll('#topbar .u1-property-shell').forEach(shell => {
      const sel = shell.querySelector('select.icad-top-select'),
        arrow = shell.querySelector('.u1-property-arrow');
      if (!sel) return;
      if (arrow) {
        arrow.removeAttribute('role');
        arrow.removeAttribute('tabindex');
        arrow.setAttribute('aria-hidden', 'true')
      }
      // Shell is the combobox tab stop; the wrapped select must not add a
      // second, visually hidden tab stop right after it.
      sel.tabIndex = -1;
      if (shell.dataset.singlePropertyHit === '1') return;
      shell.dataset.singlePropertyHit = '1';
      shell.tabIndex = 0;
      shell.setAttribute('role', 'combobox');
      shell.setAttribute('aria-haspopup', 'listbox');
      shell.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        const m = ensureMenu();
        if (m.classList.contains('open') && m.dataset.selectId === sel.id) closeMenu();
        else openMenu(sel, shell)
      });
      shell.addEventListener('keydown', e => {
        if (['Enter', ' ', 'ArrowDown'].includes(e.key)) {
          e.preventDefault();
          e.stopPropagation();
          openMenu(sel, shell, true)
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          closeMenu()
        }
      })
    })
  }
  document.addEventListener('pointerdown', e => {
    const m = document.getElementById(ID);
    if (!m?.classList.contains('open')) return;
    if (e.target.closest('#' + ID) || e.target.closest('#topbar .u1-property-shell')) return;
    closeMenu()
  });
  window.addEventListener('resize', closeMenu);
  if (typeof window.__iCADRegisterTopbarEnsure === 'function') window.__iCADRegisterTopbarEnsure('v011715-property-dropdown-cleanup', bind);
  bind();
  window.__iCAD_PROPERTY_DROPDOWN_V011715__ = Object.freeze({
    bind,
    close: closeMenu,
    state: () => {
      const m = document.getElementById(ID);
      return {
        open: !!m?.classList.contains('open'),
        selectId: m?.dataset.selectId || '',
        rows: m?.querySelectorAll('.u1p-row').length || 0
      }
    }
  });
})();
