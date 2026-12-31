// DWG conversion worker: LibreDWG WASM isolated from main thread.
// A WASM crash here must not take down the CAD app; errors are reported back.
// The wasm binary ships gzip+base64 encoded as text (libredwg-web.wasm.gz.b64.txt)
// so the whole tree stays UTF-8 for snapshot push; it is decoded here on first use.
import {
  LibreDwg,
  createModule
} from '../vendor/libredwg/lib/libredwg.js';

let dwgPromise = null;
async function loadWasmBinary() {
  const url = new URL('../vendor/libredwg/wasm/libredwg-web.wasm.gz.b64.txt', import.meta.url);
  const b64 = (await (await fetch(url)).text()).replace(/\s+/g, '');
  const bin = atob(b64);
  const gz = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) gz[i] = bin.charCodeAt(i);
  const stream = new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function getDwg() {
  if (!dwgPromise) {
    dwgPromise = loadWasmBinary()
      .then((wasmBinary) => createModule({
        wasmBinary
      }))
      .then((wasmInstance) => LibreDwg.createByWasmInstance(wasmInstance));
  }
  return dwgPromise;
}

self.onmessage = async (e) => {
  const {
    id,
    buffer,
    name
  } = e.data || {};
  try {
    const dwg = await getDwg();
    const out = dwg.dwg_write_dxf(buffer);
    if (!out || !out.length) throw new Error('LibreDWG 無法解析此 DWG（' + (name || '') + '）');
    const dxfText = new TextDecoder().decode(out);
    self.postMessage({
      id,
      ok: true,
      dxfText
    });
  } catch (err) {
    dwgPromise = null; // force fresh WASM instance after a crash
    self.postMessage({
      id,
      ok: false,
      error: String(err && err.message || err)
    });
  }
};
