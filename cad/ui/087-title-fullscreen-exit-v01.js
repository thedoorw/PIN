// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).

(() => {
  'use strict';
  const VERSION = 'iCAD Window Controls v0.3 — Fullscreen Exit';
  const host = document.querySelector('.titlebar .navtools');
  if (!host) return;
  host.removeAttribute('aria-hidden');
  let button = document.getElementById('TITLE_FULLSCREEN_EXIT');
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.id = 'TITLE_FULLSCREEN_EXIT';
    button.dataset.tip = '退出全螢幕';
    button.setAttribute('aria-label', '退出全螢幕');
    button.textContent = '×';
    host.appendChild(button);
  }
  let hint = document.querySelector('.icad-title-exit-hint');
  if (!hint) {
    hint = document.createElement('div');
    hint.className = 'icad-title-exit-hint';
    hint.setAttribute('role', 'status');
    hint.setAttribute('aria-live', 'polite');
    document.body.appendChild(hint);
  }
  let hintTimer = 0;

  function hideHint() {
    clearTimeout(hintTimer);
    hintTimer = 0;
    hint.style.display = 'none'
  }

  function showHint(message = '按 ESC 退出全螢幕', duration = 1800) {
    clearTimeout(hintTimer);
    const shared = document.getElementById('tooltip');
    if (shared) shared.style.display = 'none';
    hint.textContent = message;
    hint.style.display = 'block';
    hint.style.left = '0px';
    hint.style.top = '0px';
    const r = button.getBoundingClientRect(),
      w = hint.offsetWidth || 132,
      h = hint.offsetHeight || 22,
      gap = 5;
    let x = r.right - w,
      y = r.bottom + gap;
    if (x < 4) x = 4;
    if (x + w > innerWidth - 4) x = Math.max(4, innerWidth - w - 4);
    if (y + h > innerHeight - 4) y = Math.max(4, r.top - h - gap);
    hint.style.left = Math.round(x) + 'px';
    hint.style.top = Math.round(y) + 'px';
    hintTimer = setTimeout(hideHint, duration);
  }
  async function requestExit() {
    hideHint();
    let exited = false;
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      try {
        await document.exitFullscreen();
        exited = !document.fullscreenElement
      } catch (_) {
        exited = false
      }
    }
    if (!exited) showHint();
    button.blur();
    return exited;
  }
  button.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    void requestExit()
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) hideHint()
  });
  addEventListener('resize', () => {
    if (hint.style.display === 'block') showHint(hint.textContent || '按 ESC 退出全螢幕', Math.max(500, hintTimer ? 1800 : 500))
  }, {
    passive: true
  });
  window.__iCAD_WINDOW_CONTROLS_V01__ = Object.freeze({
    version: VERSION,
    requestExit,
    showHint,
    hideHint,
    state: () => ({
      button: !!document.getElementById('TITLE_FULLSCREEN_EXIT'),
      fullscreen: !!document.fullscreenElement,
      hintVisible: hint.style.display === 'block',
      hintText: hint.textContent || '',
      gridRight: getComputedStyle(document.querySelector('.titlebar')).gridTemplateColumns
    })
  });
})();
