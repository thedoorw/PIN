// Keyboard accessibility close-out (2026-12-31, HEALTH-AUDIT appendix 19).
// Loaded last; no earlier module is modified. Adds, as new behavior:
//   Ctrl+C/X/V clipboard (COPYCLIP/CUTCLIP/PASTECLIP/PASTEORIG commands),
//   Ctrl+N/O and F1/F2/F11 with an active document (previously only the
//   empty-workspace handler in 089 covered them), F4/F5/F6 explicit
//   "not available" notices (no tablet/isometric/dynamic-UCS subsystem
//   exists to toggle), menubar roving tabindex + menu keyboard operation,
//   Alt+letter menu access keys, a Tab-focusable canvas, and a generic
//   focus trap / initial focus / focus return for aria-modal dialogs.
// Deliberately unchanged (needs user decision, see appendix 19): general
// button Enter/Space vs the CAD Space repeat-last-command convention,
// alias semantics S/P/T, and QPROP Esc.
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADInputRouter,
  __iCADRegisterCommandModule,
  activeEditObjects,
  activeSelectedObjects,
  canvas,
  cloneObj,
  cmdInput,
  eraseActiveSelection,
  historyPrepare,
  log,
  menuPopup,
  openMenuPopup,
  closeMenuPopup
} from '../platform/core/core.js';

(() => {
  'use strict';
  const VERSION = 'ICAD Keyboard Accessibility v0.1';
  const EDITABLE = 'input, textarea, select, [contenteditable]';
  const isEditable = t => !!(t instanceof Element && t.closest(EDITABLE));
  const consume = e => {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return true
  };

  /* ---------- focus-visible styling (invisible until keyboard focus) ---------- */
  const style = document.createElement('style');
  style.id = 'icad-keyboard-accessibility-style';
  style.textContent = '#cad:focus-visible{outline:2px solid #84c8ff;outline-offset:-2px}' +
    '.menubar span[data-menu-key]:focus-visible{outline:1px solid #84c8ff;outline-offset:-1px}';
  document.head.appendChild(style);

  /* ---------- canvas: Tab-focusable; global CAD keys already apply ---------- */
  if (canvas) {
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', '繪圖畫布 Drawing canvas')
  }

  /* ---------- clipboard (COPYCLIP / CUTCLIP / PASTECLIP / PASTEORIG) ---------- */
  // No COPYCLIP/PASTECLIP/CUTCLIP existed before (only SVGPASTE); this is
  // the first clipboard wiring. Payload is also written to the system
  // clipboard as marked JSON so paste works across tabs/documents when the
  // browser grants clipboard access; the in-page copy is the fallback.
  let clip = null; // {objects, blockDefinitions, pasteCount}
  let pasteSig = '',
    pasteSeq = 0;
  const stripIds = v => {
    if (Array.isArray(v)) v.forEach(stripIds);
    else if (v && typeof v === 'object') {
      delete v.entityId;
      delete v.stableId;
      Object.values(v).forEach(stripIds)
    }
    return v
  };

  function copySelection(label = 'COPYCLIP') {
    const objs = activeSelectedObjects();
    if (!objs.length) {
      log(label + ': no objects selected');
      return 0
    }
    const defs = {};
    for (const o of objs)
      if (o?.type === 'block' && o.name && S.blockDefinitions?.items?.[o.name])
        defs[o.name] = cloneObj(S.blockDefinitions.items[o.name]);
    clip = {
      objects: stripIds(cloneObj(objs)),
      blockDefinitions: defs,
      pasteCount: 0
    };
    pasteSig = '';
    pasteSeq = 0;
    try {
      navigator.clipboard?.writeText?.(JSON.stringify({
        kind: 'cad-clipboard',
        version: 1,
        objects: clip.objects,
        blockDefinitions: defs
      }))?.catch?.(() => {})
    } catch (_) { /* system clipboard is best-effort; in-page copy stands */ }
    log(`${label}: ${objs.length} object(s) copied`);
    return objs.length
  }

  function cutSelection() {
    if (S.mode !== 'SELECT') {
      log('CUTCLIP: finish current command first (Esc)');
      return 0
    }
    const n = copySelection('CUTCLIP');
    if (!n) return 0;
    const r = eraseActiveSelection('Cut');
    if (r.blocked) log(`CUTCLIP: ${r.blocked} protected object(s) copied but not cut`);
    return r.erased
  }

  function pasteClip(payload, orig = false) {
    const src = payload?.objects?.length ? payload : clip;
    if (!src?.objects?.length) {
      log('PASTECLIP: clipboard is empty');
      return 0
    }
    if (S.mode !== 'SELECT') {
      log('PASTECLIP: finish current command first (Esc)');
      return 0
    }
    const arr = activeEditObjects();
    const step = Math.max(1, Number(S.grid) || 20);
    // Repeated pastes of the same payload offset further each time,
    // whether the payload came from the in-page copy or the system
    // clipboard (signature match), so copies do not stack invisibly.
    const sig = JSON.stringify(src.objects);
    if (sig !== pasteSig) {
      pasteSig = sig;
      pasteSeq = 0
    }
    const n = orig ? 0 : ++pasteSeq;
    if (clip) clip.pasteCount = pasteSeq;
    historyPrepare(orig ? 'Paste Original' : 'Paste');
    try {
      for (const [name, def] of Object.entries(src.blockDefinitions || {}))
        if (S.blockDefinitions?.items && !S.blockDefinitions.items[name])
          S.blockDefinitions.items[name] = cloneObj(def);
      const start = arr.length;
      for (const o of src.objects) {
        const q = R.applyDefaults(stripIds(cloneObj(o)));
        if (n) {
          const wasLocked = !!q.locked;
          q.locked = false; // moveObj refuses locked objects; restore after
          R.moveObj(q, step * n, step * n);
          q.locked = wasLocked
        }
        arr.push(q)
      }
      G.v300EnsureStableIds?.(arr);
      S.selected.clear();
      for (let i = start; i < arr.length; i++) S.selected.add(i);
      R.historyCommit()
    } catch (err) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('115-keyboard:paste', err);
      log('PASTECLIP: failed, drawing preserved');
      return 0
    }
    R.draw();
    log(`${orig ? 'PASTEORIG' : 'PASTECLIP'}: ${src.objects.length} object(s) pasted${n ? ` (offset ${step * n},${step * n})` : ''}`);
    return src.objects.length
  }

  async function pasteFromSystem(orig = false) {
    let payload = null;
    try {
      const t = await navigator.clipboard?.readText?.();
      if (t) {
        const p = JSON.parse(t);
        if (p?.kind === 'cad-clipboard' && Array.isArray(p.objects)) payload = p
      }
    } catch (_) { /* permission denied / not our payload: use in-page copy */ }
    return pasteClip(payload, orig)
  }

  __iCADRegisterCommandModule('keyboard-accessibility-v01', raw => {
    const head = String(raw || '').trim().split(/\s+/)[0].toUpperCase();
    if (head === 'COPYCLIP') copySelection();
    else if (head === 'CUTCLIP') cutSelection();
    else if (head === 'PASTECLIP') void pasteFromSystem(false);
    else if (head === 'PASTEORIG') void pasteFromSystem(true);
    else return __ICAD_CMD_PASS;
    return true
  });

  /* ---------- menubar: roving tabindex, arrows, Enter/Space, Esc ---------- */
  const menuSpans = () => [...document.querySelectorAll('.menubar span[data-menu-key]')]
    .filter(s => s.offsetParent !== null || s.getClientRects().length);
  let openSpan = null;
  const popupOpen = () => !!menuPopup && menuPopup.style.display !== 'none' &&
    menuPopup.getClientRects().length > 0;
  const popupButtons = () => popupOpen() ?
    [...menuPopup.querySelectorAll('button')].filter(b => !b.disabled) : [];

  function setRoving(span) {
    for (const s of menuSpans()) s.tabIndex = s === span ? 0 : -1
  }

  function openMenu(span, focusFirst) {
    setRoving(span);
    openSpan = span;
    openMenuPopup(span.textContent || '', span);
    for (const s of menuSpans())
      s.setAttribute('aria-expanded', String(s === span && popupOpen()));
    if (focusFirst) popupButtons()[0]?.focus()
  }

  function closeMenu(refocus) {
    const span = openSpan;
    openSpan = null;
    closeMenuPopup();
    for (const s of menuSpans()) s.setAttribute('aria-expanded', 'false');
    if (refocus && span) {
      setRoving(span);
      span.focus()
    }
  }

  const bar = document.querySelector('.menubar');
  if (bar) {
    bar.setAttribute('role', 'menubar');
    for (const s of menuSpans()) {
      s.setAttribute('role', 'menuitem');
      s.setAttribute('aria-haspopup', 'true');
      s.setAttribute('aria-expanded', 'false')
    }
    setRoving(menuSpans()[0]);
    // Mouse-opened menus also count for Esc/arrow handling.
    bar.addEventListener('click', e => {
      const span = e.target.closest?.('span[data-menu-key]');
      if (span) {
        openSpan = span;
        setRoving(span)
      }
    }, true)
  }
  if (menuPopup) menuPopup.setAttribute('role', 'menu');

  function menubarKey(e) {
    const spans = menuSpans();
    if (!spans.length) return false;
    const span = e.target instanceof Element ?
      e.target.closest('.menubar span[data-menu-key]') : null;
    const inPopup = e.target instanceof Element && menuPopup?.contains(e.target);
    if (span && !inPopup) {
      const i = spans.indexOf(span);
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const next = spans[(i + (e.key === 'ArrowRight' ? 1 : -1) + spans.length) % spans.length];
        setRoving(next);
        next.focus();
        if (popupOpen()) openMenu(next, false);
        return consume(e)
      }
      if (e.key === 'Home' || e.key === 'End') {
        const next = e.key === 'Home' ? spans[0] : spans[spans.length - 1];
        setRoving(next);
        next.focus();
        if (popupOpen()) openMenu(next, false);
        return consume(e)
      }
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        if (popupOpen() && openSpan === span && e.key !== 'ArrowDown') closeMenu(true);
        else openMenu(span, true);
        return consume(e)
      }
      if (e.key === 'Escape' && popupOpen()) {
        closeMenu(true);
        return consume(e)
      }
      return false
    }
    if (inPopup && popupOpen()) {
      const btns = popupButtons();
      const i = btns.indexOf(document.activeElement);
      if (e.key === 'Escape') {
        closeMenu(true);
        return consume(e)
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const next = btns[(i + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length];
        next?.focus();
        return consume(e)
      }
      if (e.key === 'Home' || e.key === 'End') {
        (e.key === 'Home' ? btns[0] : btns[btns.length - 1])?.focus();
        return consume(e)
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const cur = spans.indexOf(openSpan);
        const next = spans[(cur + (e.key === 'ArrowRight' ? 1 : -1) + spans.length) % spans.length];
        if (next) {
          openMenu(next, false);
          next.focus()
        }
        return consume(e)
      }
      if ((e.key === 'Enter' || e.key === ' ') && i >= 0) {
        const btn = btns[i];
        closeMenu(false);
        btn.click();
        return consume(e)
      }
      if (e.key === 'Tab') {
        // Leave the menu; Tab then proceeds from the menubar span.
        closeMenu(true);
        return false
      }
    }
    return false
  }

  /* ---------- generic aria-modal focus trap / initial / return focus ---------- */
  // The generic layer adds what dialogs lacked: Tab trap for all,
  // initial focus when the dialog did not set one, and focus return on
  // close. Esc is also handled here for every visible modal (clicking
  // its close/cancel button, the same action their own Esc handlers
  // took) because a retired hidden dialog (031 AD player, CSS
  // display:none!important but still toggling .open) swallows Esc via
  // stopPropagation and would otherwise break Esc for later dialogs.
  // Exceptions: 103 plot (escPlot also cancels a plot-window session)
  // and 089 close-decision (own router handler at higher priority).
  const visibleModal = () => [...document.querySelectorAll('[aria-modal="true"]')]
    .find(el => el.getClientRects().length &&
      getComputedStyle(el).visibility !== 'hidden') || null;
  const focusables = root => [...root.querySelectorAll(
      'button, input, select, textarea, a[href], [tabindex]')]
    .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length &&
      getComputedStyle(el).visibility !== 'hidden');
  const isCloseBtn = el => /close|cancel/i.test(el.id + ' ' + el.className) ||
    ['×', '取消', '關閉'].includes((el.textContent || '').trim());

  let modalState = null; // {el, returnTo}
  let modalCheckTimer = 0;

  function checkModal() {
    const el = visibleModal();
    if (el && modalState?.el !== el) {
      const prev = document.activeElement;
      modalState = {
        el,
        returnTo: prev && prev !== document.body && !el.contains(prev) ? prev : null
      };
      // Give the dialog's own initial-focus code first chance.
      setTimeout(() => {
        if (visibleModal() !== el || el.contains(document.activeElement)) return;
        const items = focusables(el);
        (items.find(x => !isCloseBtn(x)) || items[0])?.focus()
      }, 60)
    } else if (!el && modalState) {
      const {
        returnTo
      } = modalState;
      modalState = null;
      const cur = document.activeElement;
      if (!cur || cur === document.body || !cur.getClientRects().length) {
        if (returnTo?.isConnected && returnTo.getClientRects().length)
          returnTo.focus();
        else cmdInput?.focus() // opener gone/hidden: land on command line
      }
    }
  }
  new MutationObserver(() => {
    if (modalCheckTimer) return;
    modalCheckTimer = setTimeout(() => {
      modalCheckTimer = 0;
      checkModal()
    }, 30)
  }).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style']
  });

  function modalKey(e) {
    const el = visibleModal();
    if (!el) return false;
    if (e.key === 'Tab') {
      const items = focusables(el);
      if (!items.length) return consume(e);
      const first = items[0],
        last = items[items.length - 1],
        cur = document.activeElement;
      if (e.shiftKey && (cur === first || !el.contains(cur))) {
        last.focus();
        return consume(e)
      }
      if (!e.shiftKey && (cur === last || !el.contains(cur))) {
        first.focus();
        return consume(e)
      }
      return false // natural Tab stays inside until the boundary
    }
    if (e.key === 'Escape' &&
      !el.closest('#ICAD_PLOT_OVERLAY, #ICAD_FILE_CLOSE_DIALOG')) {
      const btn = focusables(el).find(isCloseBtn);
      if (btn) {
        btn.click();
        return consume(e)
      }
    }
    return false
  }

  // Focus layer: above command-interaction (8000) so menubar/menu/modal
  // keys win over SELECT Space/Enter repeat; below file-close (12000).
  __iCADInputRouter.register('keyboard-accessibility-v01-focus', e => {
    if (modalKey(e)) return true;
    if (menubarKey(e)) return true;
    // Retired hidden dialogs (031 AD import/player) still toggle .open
    // and their Esc handlers stopPropagation, swallowing Esc meant for
    // command cancel. Clear the stale class and let Esc proceed.
    if (e.key === 'Escape' && !visibleModal())
      for (const id of ['ICAD_AD_DIALOG', 'ICAD_AD_PLAYER'])
        document.getElementById(id)?.classList.remove('open');
    // Esc closes an open menu/help popup wherever focus is, but an
    // active command keeps Esc priority (cancel first, popup second):
    // a help panel left open must not swallow command cancellation.
    if (e.key === 'Escape' && popupOpen() && !visibleModal() &&
      (!S.mode || S.mode === 'SELECT')) {
      const inside = menuPopup.contains(document.activeElement) ||
        document.activeElement?.closest?.('.menubar');
      closeMenu(!!inside);
      return consume(e)
    }
    return false
  }, 'capture', 8500);

  /* ---------- shortcuts: Ctrl+C/X/V/N/O, F1/F2/F4/F5/F6/F11, Alt+menu ---------- */
  function toggleFullscreen() {
    try {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen?.()
        ?.catch?.(err => log('F11: fullscreen unavailable (' + err.message + ')'));
      log('F11: fullscreen ' + (document.fullscreenElement ? 'off' : 'on'))
    } catch (err) {
      log('F11: fullscreen unavailable (' + err.message + ')')
    }
  }

  __iCADInputRouter.register('keyboard-accessibility-v01-shortcuts', e => {
    const modal = !!visibleModal();
    const editable = isEditable(e.target);
    const mod = e.ctrlKey || e.metaKey;
    const key = String(e.key || '');
    const lower = key.toLowerCase();

    // Alt+letter menu access keys, matching the (F)/(E)/... labels.
    if (e.altKey && !mod && !modal && !editable && /^[a-z]$/i.test(key)) {
      const span = menuSpans().find(s =>
        (s.textContent || '').includes('(' + key.toUpperCase() + ')'));
      if (span) {
        openMenu(span, true);
        return consume(e)
      }
      return false
    }
    if (e.altKey) return false;

    if (mod && !e.shiftKey && ['c', 'x', 'v'].includes(lower)) {
      // Editable fields (incl. command line) keep native copy/cut/paste;
      // a live text selection also keeps native Ctrl+C.
      if (editable || modal) return false;
      if (lower === 'c' && String(window.getSelection?.() || '')) return false;
      if (lower === 'c') copySelection();
      else if (lower === 'x') cutSelection();
      else void pasteFromSystem(false);
      return consume(e)
    }
    if (mod && !e.shiftKey && (lower === 'n' || lower === 'o')) {
      if (modal || (editable && e.target !== cmdInput)) return false;
      // Existing NEW/OPEN flow (multi-document manager; no bypass).
      // Note: desktop Chrome reserves Ctrl+N for a new window and may
      // never deliver it to the page; Ctrl+O is delivered.
      R.cmd(lower === 'n' ? 'NEW' : 'OPEN');
      return consume(e)
    }
    if (mod) return false;

    if (/^F\d{1,2}$/.test(key)) {
      if (modal || (editable && e.target !== cmdInput)) {
        if (['F1', 'F2', 'F4', 'F5', 'F6', 'F11'].includes(key)) return consume(e);
        return false
      }
      switch (key) {
        case 'F1':
          R.cmd('HELP');
          return consume(e);
        case 'F2': {
          const h = window.__iCAD_BOTTOM_COMMAND_HISTORY_R4__;
          if (h?.toggle) log('F2: command history ' + (h.toggle() ? 'collapsed' : 'expanded'));
          else log('F2: command history toggle unavailable');
          return consume(e)
        }
        case 'F4':
          log('F4: TABLET not available (no tablet subsystem in this 2D web CAD)');
          return consume(e);
        case 'F5':
          log('F5: isoplane not available (no isometric drafting mode; page reload prevented)');
          return consume(e);
        case 'F6':
          log('F6: dynamic UCS (DUCS) not available; use the UCS command');
          return consume(e);
        case 'F11':
          // Browser-reserved in desktop Chrome (native fullscreen may
          // also toggle); where the keydown is delivered this toggles
          // element fullscreen, matching the 087 exit button.
          toggleFullscreen();
          return consume(e);
        default:
          return false // F3/F7/F8/F9/F10 (105), F12 (012) keep owners
      }
    }
    return false
  }, 'capture', 2600);

  window.__iCAD_KEYBOARD_V01__ = Object.freeze({
    version: VERSION,
    copy: () => copySelection(),
    cut: () => cutSelection(),
    paste: (orig = false) => pasteFromSystem(orig),
    state: () => ({
      clipboardObjects: clip?.objects?.length || 0,
      pasteCount: clip?.pasteCount || 0,
      canvasTabIndex: canvas?.tabIndex ?? null,
      menubarTabbable: menuSpans().filter(s => s.tabIndex === 0).length,
      modalOpen: !!visibleModal()
    })
  });
  log(VERSION + ' ready')
})();
