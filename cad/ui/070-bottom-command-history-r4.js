// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  scheduleResize
} from '../platform/core/core.js';

(() => {
  'use strict';
  const appRoot = document.querySelector('.app'),
    toggle = document.getElementById('COMMAND_HISTORY_TOGGLE'),
    input = document.getElementById('cmd'),
    latest = document.getElementById('history');
  if (!appRoot || !toggle || !input || !latest) return;
  let collapsed = false;

  function setCollapsed(next) {
    collapsed = !!next;
    appRoot.classList.toggle('command-prompt-collapsed', collapsed);
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.setAttribute('aria-label', collapsed ? '展開指令提示區' : '收合指令提示區');
    latest.setAttribute('aria-hidden', String(collapsed));
    if (typeof scheduleResize === 'function') scheduleResize();
    return collapsed
  }
  toggle.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    setCollapsed(!collapsed)
  });
  window.__iCAD_BOTTOM_COMMAND_HISTORY_R4__ = Object.freeze({
    version: 'iCAD Command Prompt Collapse v0.11.7.3',
    collapse: () => setCollapsed(true),
    restore: () => setCollapsed(false),
    toggle: () => setCollapsed(!collapsed),
    state: () => ({
      collapsed,
      normal: !collapsed,
      ariaExpanded: toggle.getAttribute('aria-expanded')
    })
  });
})();
