(() => {
  // 全域錯誤通道（2026-12-30 健康度修復第一項）：最早載入，涵蓋模組載入期錯誤。
  // 正常路徑零改變；只讓錯誤路徑可見：記錄（上限 50）＋ console 完整 stack＋
  // 指令列提示（不彈窗）。不 preventDefault，開發期錯誤不被吞。
  const errorLog = [];

  function reportError(context, err, opts = {}) {
    const entry = {
      context: String(context || 'unknown'),
      message: String(err?.message || err || 'unknown error'),
      stack: String(err?.stack || ''),
      at: new Date().toISOString(),
      notify: !!opts.notify
    };
    errorLog.push(entry);
    if (errorLog.length > 50) errorLog.shift();
    (opts.notify ? console.error : console.warn)('[CAD error]', entry.context, err);
    if (opts.notify) {
      const hist = document.getElementById('history');
      if (hist) hist.textContent = '指令: 發生錯誤（' + entry.context + '），圖面已保留，詳情見主控台。';
    }
    return entry;
  }
  window.__iCAD_ERROR_CHANNEL_V1__ = Object.freeze({
    report: reportError,
    list: () => errorLog.slice(),
    clear: () => {
      errorLog.length = 0
    },
  });
  window.addEventListener('error', ev => {
    if (ev.error || ev.message) reportError('window.onerror', ev.error || ev.message, {
      notify: true
    });
    else if (ev.target && ev.target !== window) reportError('resource-load', new Error('資源載入失敗: ' + (ev.target.src || ev.target.href || ev.target.tagName || 'unknown')));
  }, true);
  window.addEventListener('unhandledrejection', ev => {
    reportError('unhandledrejection', ev.reason, {
      notify: true
    });
  });
  const root = document.documentElement,
    start = performance.now();
  // Slow-network recovery (2026-12-31): the 1800ms safety settle used
  // to run the 90-frame quiescence window even when modules were still
  // in flight, then fail permanently -- resources arriving later could
  // never release the gate (150ms/1.6Mbps: ready at ~4-6s, failed
  // forever). Now an incomplete settle retries until the UI is
  // actually complete; the failed state is only shown after
  // FAIL_AFTER_MS and even then retries continue, so late arrival
  // still recovers. Normal startup takes the same first-settle path.
  const FAIL_AFTER_MS = 15000;
  let released = false,
    failed = false,
    releasedAt = 0,
    failedAt = 0,
    reason = 'pending',
    pendingReason = 'runtime-ready',
    settling = false,
    mutationCount = 0,
    stableFramesAtRelease = 0,
    quiescent = false,
    retryTimer = null;
  const frame = () => new Promise(r => requestAnimationFrame(r));
  const app = () => document.querySelector('.app');
  let observer = null,
    observedEl = null;

  function ensureObserver() {
    if (!observer) observer = new MutationObserver(list => {
      mutationCount += list.length
    });
    const target = app();
    if (target && observedEl !== target) {
      observer.observe(target, {
        childList: true,
        subtree: true,
        attributes: true,
        characterData: true
      });
      observedEl = target
    }
    return observer
  }

  function scheduleRetry() {
    if (released || retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      settle(pendingReason)
    }, failed ? 1000 : 500)
  }

  function maybeFail(why) {
    if (!failed && performance.now() - start >= FAIL_AFTER_MS) fail(why)
  }

  function pipelinePending() {
    const ui = window.__iCAD_UI_PIPELINE_V1__?.state?.();
    const render = window.__iCAD_CORE_V1__?.render?.state?.();
    return !!(ui?.scheduled || ui?.running || render?.pending || render?.depth)
  }

  function readiness() {
    const core = window.__iCAD_CORE_V1__,
      qa = core?.toolbar?.qa?.();
    const missing = qa?.missingSideIcons || [];
    return {
      core: !!core,
      iconRegistry: !!window.__iCAD_ICON_REGISTRY_V1__,
      topButtons: qa?.topButtons ?? document.querySelectorAll('#topbar button').length,
      leftTools: qa?.leftTools ?? document.querySelectorAll('#leftTools .tool').length,
      rightTools: qa?.rightTools ?? document.querySelectorAll('#rightTools .tool').length,
      buttonSvg: qa?.buttonSvg ?? document.querySelectorAll('button svg').length,
      toolSvg: qa?.toolSvg ?? document.querySelectorAll('.side .tool svg').length,
      missingSideIcons: [...missing],
      pending: pipelinePending()
    }
  }

  function structuralComplete(r) {
    return !!(r.core && r.iconRegistry && r.topButtons === 15 && r.leftTools === 38 && r.rightTools === 24 && r.buttonSvg >= 81 && r.toolSvg >= 62 && !r.missingSideIcons.length)
  }

  function complete(r) {
    return structuralComplete(r) && !r.pending
  }
  async function waitForQuiescence(stableNeeded = 4, maxFrames = 90) {
    ensureObserver();
    let stable = 0,
      last = mutationCount;
    for (let i = 0; i < maxFrames; i++) {
      await frame();
      const now = mutationCount,
        r = readiness();
      if (now === last && complete(r)) stable++;
      else stable = 0;
      last = now;
      if (stable >= stableNeeded) {
        stableFramesAtRelease = stable;
        return true
      }
    }
    stableFramesAtRelease = stable;
    return false
  }
  async function settle(why = 'runtime-ready') {
    if (released || settling) return false;
    pendingReason = String(why || 'runtime-ready');
    settling = true;
    ensureObserver();
    try {
      try {
        window.__iCAD_UI_PIPELINE_V1__?.run?.()
      } catch (e) {
        console.error('[iCAD startup gate UI pipeline]', e)
      }
      try {
        window.__iCAD_CORE_V1__?.toolbar?.hydrateAll?.()
      } catch (e) {
        console.error('[iCAD startup gate hydrate]', e)
      }
      if (!structuralComplete(readiness())) {
        // Modules still in flight (or genuinely missing): do not burn
        // the quiescence window yet, retry until complete.
        maybeFail('startup-timeout');
        scheduleRetry();
        return false
      }
      quiescent = await waitForQuiescence(4, 90);
      if (!quiescent) {
        maybeFail('quiescence-timeout');
        scheduleRetry();
        return false
      }
      // A final pre-paint frame keeps the reveal atomic: all hidden assembly has settled first.
      await frame();
      return release(pendingReason)
    } finally {
      settling = false
    }
  }

  function release(why = 'manual') {
    if (released) return false;
    const ready = readiness();
    if (!quiescent || !complete(ready)) return false;
    released = true;
    failed = false;
    reason = String(why || 'ready');
    releasedAt = performance.now();
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null
    }
    root.classList.remove('icad-ui-starting', 'icad-ui-startup-failed');
    root.classList.add('icad-ui-ready');
    try {
      observer?.disconnect()
    } catch (e) {
      /* 合理忽略：清理關閉，失敗無副作用 */
    }
    observedEl = null;
    window.dispatchEvent(new CustomEvent('icad-ui-ready', {
      detail: {
        reason,
        elapsedMs: releasedAt - start,
        atomic: true,
        quiescent,
        stableFrames: stableFramesAtRelease,
        readiness: ready
      }
    }));
    return true
  }

  function fail(why = 'startup-failed') {
    if (released || failed) return false;
    failed = true;
    reason = String(why || 'startup-failed');
    failedAt = performance.now();
    root.classList.remove('icad-ui-starting', 'icad-ui-ready');
    root.classList.add('icad-ui-startup-failed');
    // Observer stays connected and settle retries continue: failed is
    // a visible state, not a terminal one -- late resources recover.
    window.dispatchEvent(new CustomEvent('icad-ui-startup-failed', {
      detail: {
        reason,
        elapsedMs: failedAt - start,
        atomic: true,
        quiescent: false,
        stableFrames: stableFramesAtRelease,
        readiness: readiness()
      }
    }));
    return true
  }

  function state() {
    return {
      version: 'iCAD Atomic UI Startup Gate v2.3',
      released,
      failed,
      reason,
      atomic: true,
      leakProof: true,
      quiescent,
      stableFrames: stableFramesAtRelease,
      mutationCount,
      elapsedMs: released ? (releasedAt - start) : failed ? (failedAt - start) : (performance.now() - start),
      starting: root.classList.contains('icad-ui-starting'),
      ready: root.classList.contains('icad-ui-ready'),
      failedClass: root.classList.contains('icad-ui-startup-failed'),
      appVisibility: getComputedStyle(app() || document.body).visibility,
      appOpacity: getComputedStyle(app() || document.body).opacity,
      readiness: readiness()
    }
  }
  const gate = Object.freeze({
    settle,
    release,
    state,
    readiness
  });
  window.__iCAD_UI_STARTUP_GATE_V2__ = gate;
  window.__iCAD_UI_STARTUP_GATE_V1__ = gate; // compatibility alias; v2 is the SSOT.
  setTimeout(() => {
    if (!released) settle('safety-timeout')
  }, 1800);
})();
