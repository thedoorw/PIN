// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  R
} from './core/state.js';
import {
  __iCADDispatchCommand,
  leftDraw,
  leftModify,
  log,
  rightA,
  rightB
} from './core/core.js';

(() => {
  'use strict';
  const CORE_VERSION = 'iCAD Core Architecture Consolidation v2.2';
  if (window.__iCAD_CORE_V1__) {
    return
  }

  /*
    Core contract:
    - Legacy feature wrappers are frozen behind one compatibility fallback.
    - New code registers with the buses below; it must not wrap cmd/setMode/draw/buildTop/buildSide.
    - Toolbar render completion includes icon hydration synchronously.
  */
  const LEGACY = Object.freeze({
    cmd: typeof __iCADDispatchCommand === 'function' ? __iCADDispatchCommand : null,
    setMode: typeof R.setMode === 'function' ? R.setMode : null,
    draw: typeof R.draw === 'function' ? R.draw : null,
    buildTop: typeof R.buildTop === 'function' ? R.buildTop : null,
    buildSide: typeof R.buildSide === 'function' ? R.buildSide : null,
    requestCadDrawFrame: typeof R.requestCadDrawFrame === 'function' ? R.requestCadDrawFrame : null
  });
  // v0.11.2 A-class boundary: capture cross-subsystem interaction/UI/render entrypoints once.
  // Historical feature-internal chains remain frozen behind these adapters; new code must not wrap them.
  const A_CLASS_LEGACY = Object.freeze({
    cancel: typeof R.cancelActiveCommandToSelect === 'function' ? R.cancelActiveCommandToSelect : null,
    cursor: typeof R.cursor === 'function' ? R.cursor : null,
    contextItems: typeof R.v31ContextItems === 'function' ? R.v31ContextItems : null,
    contextMenu: typeof R.v31Menu === 'function' ? R.v31Menu : null,
    renderOsnapPanel: typeof R.renderOsnapPanel === 'function' ? R.renderOsnapPanel : null,
    openOsnapPanel: typeof R.openOsnapPanel === 'function' ? R.openOsnapPanel : null,
    updateStatusToggles: typeof R.updateStatusToggles === 'function' ? R.updateStatusToggles : null,
    updateTopbarProps: typeof R.updateTopbarProps === 'function' ? R.updateTopbarProps : null,
    drawGrid: typeof R.drawGrid === 'function' ? R.drawGrid : null,
    drawGrips: typeof R.drawGrips === 'function' ? R.drawGrips : null
  });
  const aClassAdapter = Object.freeze({
    version: 'iCAD A-Class Cross-Subsystem Adapter v1',
    interaction: Object.freeze({
      cancel: (...a) => A_CLASS_LEGACY.cancel?.(...a),
      cursor: (...a) => A_CLASS_LEGACY.cursor?.(...a),
      contextItems: (...a) => A_CLASS_LEGACY.contextItems?.(...a),
      contextMenu: (...a) => A_CLASS_LEGACY.contextMenu?.(...a)
    }),
    ui: Object.freeze({
      renderOsnapPanel: (...a) => A_CLASS_LEGACY.renderOsnapPanel?.(...a),
      openOsnapPanel: (...a) => A_CLASS_LEGACY.openOsnapPanel?.(...a),
      updateStatusToggles: (...a) => A_CLASS_LEGACY.updateStatusToggles?.(...a),
      updateTopbarProps: (...a) => A_CLASS_LEGACY.updateTopbarProps?.(...a)
    }),
    render: Object.freeze({
      drawGrid: (...a) => A_CLASS_LEGACY.drawGrid?.(...a),
      drawGrips: (...a) => A_CLASS_LEGACY.drawGrips?.(...a)
    }),
    health() {
      const missing = Object.entries(A_CLASS_LEGACY).filter(([, v]) => typeof v !== 'function').map(([k]) => k);
      return {
        status: missing.length ? 'PARTIAL' : 'PASS',
        missing,
        captured: Object.keys(A_CLASS_LEGACY).length
      }
    }
  });
  window.__iCAD_A_CLASS_ADAPTER_V1__ = aClassAdapter;
  const PASS = Symbol('ICAD_CORE_PASS');
  const HANDLED = Symbol('ICAD_CORE_HANDLED');
  const byPriority = map => [...map.values()].sort((a, b) => (b.priority || 0) - (a.priority || 0) || (a.order || 0) - (b.order || 0));
  let orderSeq = 0;

  function commandContext(raw) {
    const text = String(raw ?? '').trim(),
      parts = text ? text.split(/\s+/) : [],
      head = (parts[0] || '').toUpperCase();
    return Object.freeze({
      raw,
      text,
      head,
      args: parts.slice(1),
      rest: text.slice(parts[0]?.length || 0).trim(),
      PASS,
      HANDLED
    });
  }
  const commandHandlers = new Map();
  const command = {
    PASS,
    HANDLED,
    register(name, fn, priority = 0) {
      if (!name || typeof fn !== 'function') throw Error('command.register requires name + function');
      commandHandlers.set(String(name), {
        name: String(name),
        fn,
        priority: Number(priority) || 0,
        order: ++orderSeq
      });
      return () => commandHandlers.delete(String(name))
    },
    unregister(name) {
      return commandHandlers.delete(String(name))
    },
    dispatch(raw) {
      const ctx = commandContext(raw);
      if (!ctx.text) return;
      for (const h of byPriority(commandHandlers)) {
        let out;
        try {
          out = h.fn(ctx)
        } catch (err) {
          console.error('[iCAD core command] ' + h.name, err);
          continue
        }
        if (out === HANDLED) return;
        if (out && out.__icadHandled) return out.value;
        if (out !== PASS && out !== undefined && out !== false) return out
      }
      if (LEGACY.cmd) return LEGACY.cmd(raw)
    },
    handled(value) {
      return {
        __icadHandled: true,
        value
      }
    },
    list() {
      return byPriority(commandHandlers).map(({
        name,
        priority
      }) => ({
        name,
        priority
      }))
    }
  };

  const modeBefore = new Map(),
    modeAfter = new Map();

  function addHook(map, name, fn, priority = 0) {
    if (!name || typeof fn !== 'function') throw Error('hook requires name + function');
    map.set(String(name), {
      name: String(name),
      fn,
      priority: Number(priority) || 0,
      order: ++orderSeq
    });
    return () => map.delete(String(name))
  }
  const modeController = {
    before(name, fn, priority = 0) {
      return addHook(modeBefore, name, fn, priority)
    },
    after(name, fn, priority = 0) {
      return addHook(modeAfter, name, fn, priority)
    },
    set(next) {
      let value = next;
      for (const h of byPriority(modeBefore)) {
        try {
          const out = h.fn(value);
          if (out !== undefined) value = out
        } catch (err) {
          console.error('[iCAD core mode:before] ' + h.name, err)
        }
      }
      const result = LEGACY.setMode ? LEGACY.setMode(value) : undefined;
      for (const h of byPriority(modeAfter)) {
        try {
          h.fn(value, result)
        } catch (err) {
          console.error('[iCAD core mode:after] ' + h.name, err)
        }
      }
      return result
    },
    list() {
      return {
        before: byPriority(modeBefore).map(x => x.name),
        after: byPriority(modeAfter).map(x => x.name)
      }
    }
  };

  const renderBefore = new Map(),
    renderAfter = new Map();
  let renderPending = false,
    renderRaf = 0,
    renderDepth = 0,
    renderCount = 0;
  const raf = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : (fn => setTimeout(fn, 16));
  const renderPipeline = {
    before(name, fn, priority = 0) {
      return addHook(renderBefore, name, fn, priority)
    },
    after(name, fn, priority = 0) {
      return addHook(renderAfter, name, fn, priority)
    },
    now(...args) {
      renderDepth++;
      try {
        for (const h of byPriority(renderBefore)) {
          try {
            h.fn(...args)
          } catch (err) {
            console.error('[iCAD core render:before] ' + h.name, err)
          }
        }
        const result = LEGACY.draw ? LEGACY.draw(...args) : undefined;
        renderCount++;
        for (const h of byPriority(renderAfter)) {
          try {
            h.fn(result, ...args)
          } catch (err) {
            console.error('[iCAD core render:after] ' + h.name, err)
          }
        }
        return result
      } finally {
        renderDepth--
      }
    },
    invalidate(reason = 'unspecified') {
      if (renderPending) return;
      renderPending = true;
      renderRaf = raf(() => {
        renderPending = false;
        renderRaf = 0;
        renderPipeline.now(reason)
      })
    },
    state() {
      return {
        pending: renderPending,
        depth: renderDepth,
        count: renderCount,
        raf: renderRaf,
        before: renderBefore.size,
        after: renderAfter.size
      }
    }
  };

  const inputHandlers = new Map();
  const inputController = {
    registerKeydown(name, fn, priority = 0) {
      if (!name || typeof fn !== 'function') throw Error('input.registerKeydown requires name + function');
      const key = String(name),
        router = window.__iCAD_INPUT_ROUTER_V1__;
      if (!router?.register) throw Error('Central Input Router unavailable');
      const offRouter = router.register('core:' + key, e => {
        let out;
        try {
          out = fn(e)
        } catch (err) {
          console.error('[iCAD core input] ' + key, err);
          return false
        }
        return out === HANDLED || out === true
      }, 'capture', 3000 + (Number(priority) || 0));
      inputHandlers.set(key, {
        name: key,
        priority: Number(priority) || 0,
        offRouter
      });
      return () => {
        offRouter();
        inputHandlers.delete(key)
      }
    },
    unregister(name) {
      const x = inputHandlers.get(String(name));
      if (!x) return false;
      x.offRouter?.();
      return inputHandlers.delete(String(name))
    },
    state() {
      return {
        centralRouter: true,
        handlerCount: inputHandlers.size,
        router: window.__iCAD_INPUT_ROUTER_V1__?.state?.() || null
      }
    }
  };

  function icons() {
    return window.__iCAD_ICON_REGISTRY_V1__ || null
  }

  function runTopPipeline() {
    const p = window.__iCADTopbarEnsurePipeline;
    if (p && typeof p.run === 'function') {
      try {
        p.run()
      } catch (err) {
        console.error('[iCAD core toolbar pipeline]', err)
      }
    }
  }

  function hydrateSide() {
    const api = icons();
    if (api?.hydrateSide) api.hydrateSide()
  }

  function hydrateTop() {
    const api = icons();
    if (api?.hydrateTop) api.hydrateTop()
  }

  function hydrateAll() {
    runTopPipeline();
    const api = icons();
    if (api?.hydrateAll) api.hydrateAll();
    else {
      hydrateSide();
      hydrateTop()
    }
  }

  function toolbarQa() {
    const api = icons(),
      side = [...document.querySelectorAll('.side .tool[data-cmd]')];
    const eligible = api ? side.filter(b => !!api.getCommand(b.dataset.cmd)) : [];
    const missing = eligible.filter(b => !b.querySelector('svg')).map(b => String(b.dataset.cmd || ''));
    const top = document.querySelectorAll('#topbar button').length,
      left = document.querySelectorAll('#leftTools .tool').length,
      right = document.querySelectorAll('#rightTools .tool').length;
    return {
      topButtons: top,
      leftTools: left,
      rightTools: right,
      buttonSvg: document.querySelectorAll('button svg').length,
      toolSvg: document.querySelectorAll('.side .tool svg').length,
      eligibleSideIcons: eligible.length,
      missingSideIcons: [...new Set(missing)],
      iconRegistry: !!api,
      topPipelineJobs: window.__iCADTopbarEnsurePipeline?.size ?? null
    };
  }
  const toolbar = {
    hydrateAll,
    hydrateTop,
    hydrateSide,
    renderTop(...args) {
      const result = LEGACY.buildTop ? LEGACY.buildTop(...args) : undefined;
      hydrateAll();
      return result
    },
    renderSide(...args) {
      const result = LEGACY.buildSide ? LEGACY.buildSide(...args) : undefined;
      hydrateSide();
      return result
    },
    rebuildAll() {
      toolbar.renderTop();
      try {
        if (typeof leftDraw !== 'undefined' && typeof leftModify !== 'undefined') toolbar.renderSide('#leftTools', leftDraw, leftModify, 'draw', 'modify');
        if (typeof rightA !== 'undefined' && typeof rightB !== 'undefined') toolbar.renderSide('#rightTools', rightA, rightB, 'dim', 'prop')
      } catch (err) {
        console.error('[iCAD core toolbar rebuild]', err)
      }
      hydrateAll();
      return toolbarQa()
    },
    qa: toolbarQa,
    icon(commandName) {
      return icons()?.getCommand?.(commandName) || ''
    }
  };

  const publicCmd = raw => command.dispatch(raw);
  const publicSetMode = next => modeController.set(next);
  const publicDraw = (...args) => renderPipeline.now(...args);
  const publicBuildTop = (...args) => toolbar.renderTop(...args);
  const publicBuildSide = (...args) => toolbar.renderSide(...args);
  const publicRequestDraw = (reason) => renderPipeline.invalidate(reason || 'requestCadDrawFrame');

  function installEntrypoints() {
    R.cmd = publicCmd;
    R.setMode = publicSetMode;
    R.draw = publicDraw;
    R.buildTop = publicBuildTop;
    R.buildSide = publicBuildSide;
    R.requestCadDrawFrame = publicRequestDraw;
  }

  function entrypointQa() {
    return {
      cmd: R.cmd === publicCmd,
      setMode: R.setMode === publicSetMode,
      draw: R.draw === publicDraw,
      buildTop: R.buildTop === publicBuildTop,
      buildSide: R.buildSide === publicBuildSide,
      requestCadDrawFrame: R.requestCadDrawFrame === publicRequestDraw
    }
  }

  function repairEntrypoints() {
    installEntrypoints();
    return entrypointQa()
  }

  const core = {
    version: CORE_VERSION,
    PASS,
    HANDLED,
    command,
    mode: modeController,
    input: inputController,
    render: renderPipeline,
    toolbar,
    aClass: aClassAdapter,
    legacy: Object.freeze({
      compatibility: true,
      commandFallback: !!LEGACY.cmd,
      modeFallback: !!LEGACY.setMode,
      drawFallback: !!LEGACY.draw,
      toolbarFallback: !!LEGACY.buildTop && !!LEGACY.buildSide
    }),
    health() {
      const entrypoints = entrypointQa(),
        t = toolbarQa(),
        a = aClassAdapter.health();
      return {
        version: CORE_VERSION,
        status: Object.values(entrypoints).every(Boolean) && !t.missingSideIcons.length && a.status === 'PASS' ? 'PASS' : 'FAIL',
        entrypoints,
        toolbar: t,
        aClass: a,
        commandHandlers: command.list(),
        modeHooks: modeController.list(),
        render: renderPipeline.state(),
        input: inputController.state()
      }
    },
    repairEntrypoints
  };
  window.__iCAD_CORE_V1__ = core;
  installEntrypoints();
  hydrateAll();
  try {
    log(CORE_VERSION + ' ready · legacy lifecycle chains flattened · public buses installed')
  } catch (e) {
    /* 合理忽略：就緒/狀態訊息輸出失敗不影響功能 */
  }
})();
