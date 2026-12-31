// DWG read-only import bridge (LibreDWG WASM, GPL-3.0, vendored under vendor/libredwg).
// Lazy: worker + wasm load only when a .dwg is opened. Conversion yields DXF text,
// which the existing tested DXF import core consumes. DWG writing is not supported.
(function () {
  let worker = null;
  let seq = 0;
  const pending = new Map();

  function ensureWorker() {
    if (worker) return worker;
    worker = new Worker(new URL('./113-dwg-worker.js', import.meta.url), {
      type: 'module'
    });
    worker.onmessage = (e) => {
      const {
        id,
        ok,
        dxfText,
        error
      } = e.data || {};
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      if (ok) p.resolve(dxfText);
      else p.reject(new Error(error || 'DWG 轉換失敗'));
    };
    worker.onerror = (e) => {
      const err = new Error('DWG 轉換器錯誤：' + (e.message || 'worker error'));
      for (const p of pending.values()) p.reject(err);
      pending.clear();
      worker.terminate();
      worker = null;
      try {
        window.__iCAD_ERROR_CHANNEL_V1__?.report?.('DWG', err);
      } catch (_) {
        /* error channel optional */
      }
    };
    return worker;
  }

  async function convert(file) {
    const buffer = await file.arrayBuffer();
    const head = new TextDecoder().decode(buffer.slice(0, 6));
    if (!/^AC1\d{3}$/.test(head)) throw new Error('不是有效的 DWG 檔（檔頭 ' + head + '）');
    const w = ensureWorker();
    const id = ++seq;
    return new Promise((resolve, reject) => {
      pending.set(id, {
        resolve,
        reject
      });
      w.postMessage({
        id,
        buffer,
        name: file.name
      }, [buffer]);
    });
  }

  window.iCADDwgBridge = {
    convert,
    engine: 'LibreDWG WASM (@mlightcad/libredwg-web 0.10.4)'
  };
})();
