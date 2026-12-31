// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  __ICAD_CMD_PASS,
  __iCADRegisterCommandModule,
  log
} from './core/core.js';

(() => {
  if (typeof __iCADRegisterCommandModule !== 'function') return;
  __iCADRegisterCommandModule('breakpoint-canonical-entry-v01', function (raw) {
    const head = String(raw || '').trim().split(/\s+/)[0]?.toUpperCase() || '';
    if (!['BPT', 'BREAKPOINT', 'BREAKATPOINT'].includes(head)) return __ICAD_CMD_PASS;
    const C = window.__iCAD_COMMAND_INTERACTION_V05__ || window.__iCAD_COMMAND_INTERACTION_V01__;
    if (!C?.start) {
      log('BREAKATPOINT: formal command controller unavailable');
      return
    }
    if (C.state?.active && C.state?.session?.command !== 'BREAKATPOINT') C.cancel('replaced by BREAKATPOINT');
    C.start('BREAKATPOINT', 'breakpoint-canonical-entry');
  });
})();
