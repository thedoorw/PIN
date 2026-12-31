// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R
} from '../platform/core/state.js';
import {
  __iCADInputRouter,
  cancelViewportGripEdit,
  log
} from '../platform/core/core.js';

(() => {
  __iCADInputRouter.register('viewport-frame-esc-v011712', e => {
    if (e.key !== 'Escape') return;
    if (S.currentSpace === 'LAYOUT' && !S.viewportEdit) {
      if (S.viewportGripDrag) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        cancelViewportGripEdit();
        return;
      }
      if (S.selectedViewportIndex >= 0) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        S.selectedViewportIndex = -1;
        S.selected.clear();
        R.draw();
        log('ESC: viewport selection cleared');
        return;
      }
    }
  }, 'capture', 1200);
})();
