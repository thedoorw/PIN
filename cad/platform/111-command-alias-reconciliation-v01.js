// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  __ICAD_CMD_PASS,
  __iCADCommandSnapshot,
  __iCADRegisterCommandModule
} from './core/core.js';

(() => {
  'use strict';
  if (typeof __iCADRegisterCommandModule !== 'function' || typeof __iCADCommandSnapshot !== 'function') return;
  const VERSION = 'iCAD Command Alias Reconciliation v0.1';
  const ALIASES = Object.freeze({
    REGION: 'REGIONMAKE',
    REDRAW: 'REDRAWVIEW',
    REGEN: 'REGENVIEW',
    REGENALL: 'REGENALLVIEW',
    MEASURE: 'MEASUREGEOM',
    XREF: 'REFMAN',
    IMAGEOPACITY: 'IMGOPACITY',
    IMAGEFIT: 'IMGFIT'
  });
  const prior = __iCADCommandSnapshot(),
    core = window.__iCAD_CORE_V1__;

  function canonicalize(raw) {
    const text = String(raw || '').trim();
    if (!text) return '';
    const split = text.search(/\s/),
      head = (split < 0 ? text : text.slice(0, split)).toUpperCase(),
      rest = split < 0 ? '' : text.slice(split).trim(),
      target = ALIASES[head];
    return target ? target + (rest ? ' ' + rest : '') : text
  }
  __iCADRegisterCommandModule('command-alias-reconciliation-v01', function (raw) {
    const text = String(raw || '').trim();
    if (!text) return __ICAD_CMD_PASS;
    const canonical = canonicalize(text);
    if (canonical === text) return __ICAD_CMD_PASS;
    return prior(canonical)
  });
  if (core?.command?.register && core?.render?.now) {
    core.command.register('command-alias-reconciliation-v01', ctx => {
      if (ctx.head === 'REDRAWVIEW' || ctx.head === 'REDRAW') {
        const view = window.__iCAD_VIEW_REGEN_V01__;
        if (view?.refresh) {
          view.refresh('REDRAWVIEW');
          return core.HANDLED
        }
        return core.PASS
      }
      if (ctx.head !== 'REGION') return core.PASS;
      const canonical = canonicalize(ctx.raw);
      if (canonical === ctx.text) return core.PASS;
      prior(canonical);
      return core.HANDLED
    }, 2850)
  }
  window.__iCAD_COMMAND_ALIAS_RECONCILIATION_V01__ = {
    version: VERSION,
    canonicalize,
    aliases: ALIASES,
    masterGridDelta: 0,
    geometryBrainDelta: 0
  };
})();
