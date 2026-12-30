// The wrapper that owns the worker(s). Environment-neutral: each entry point
// (`index.js`, `index.node.js`, the single-file build) supplies an `env` that
// knows how to start a worker and where the WebAssembly module comes from.

import { optionWords, MAX_PIXELS, MAX_SIDE } from './options.js';

export const VERSION = '0.1.1';

/** Every failure reported by this package. `code` is stable; `message` is for humans. */
export class VTracerError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'VTracerError';
    this.code = code;
  }
}

function abortError(signal) {
  const reason = signal?.reason;
  if (reason instanceof Error) return reason;
  if (typeof DOMException === 'function') return new DOMException('The conversion was aborted', 'AbortError');
  const e = new Error('The conversion was aborted');
  e.name = 'AbortError';
  return e;
}

const has = (name) => typeof globalThis[name] === 'function';
const isA = (value, name) => has(name) && value instanceof globalThis[name];

/**
 * Describe a pixel source for the worker: `{ source, transfer }`.
 *
 * Raw pixels are copied by default so the caller's buffer stays usable; with
 * `transfer` the buffer is moved instead (zero copies, the caller loses it).
 */
async function describeSource(image, transfer) {
  if (image == null || typeof image !== 'object') {
    throw new TypeError('@pixagram/vtracer: expected an image (ImageData, { data, width, height }, ImageBitmap, Blob, canvas or <img>)');
  }
  if (image.data !== undefined && image.width !== undefined) {
    const { width, height } = image;
    let data = image.data;
    if (data instanceof ArrayBuffer) data = new Uint8Array(data);
    if (!ArrayBuffer.isView(data) || data.BYTES_PER_ELEMENT !== 1) {
      throw new TypeError('@pixagram/vtracer: image.data must be a Uint8Array, Uint8ClampedArray, Buffer or ArrayBuffer of RGBA bytes');
    }
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
      throw new VTracerError('E_EMPTY_IMAGE', 'image width and height must be positive integers');
    }
    if (width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS) {
      throw new VTracerError('E_IMAGE_TOO_LARGE', `image is too large: ${width}x${height} (limit is 16,777,216 pixels and 32,768 per side)`);
    }
    if (data.length !== width * height * 4) {
      throw new VTracerError('E_BAD_DIMENSIONS', `expected ${width * height * 4} bytes of RGBA for ${width}x${height}, got ${data.length}`);
    }
    const shared = typeof SharedArrayBuffer === 'function' && data.buffer instanceof SharedArrayBuffer;
    const whole = data.byteOffset === 0 && data.byteLength === data.buffer.byteLength;
    if (shared) return { source: { data, width, height }, transfer: [] };
    if (transfer && whole) return { source: { data, width, height }, transfer: [data.buffer] };
    // Posting a view clones its *entire* underlying buffer (a pooled Node
    // Buffer, a slice of wasm memory, ...). Copy exactly the pixels once and
    // move that copy instead.
    // (`new Uint8Array(view)` always copies; `Buffer_slice` would not.)
    const copy = new Uint8Array(data);
    return { source: { data: copy, width, height }, transfer: [copy.buffer] };
  }
  if (isA(image, 'ImageBitmap')) {
    return { source: { bitmap: image }, transfer: transfer ? [image] : [] };
  }
  if (isA(image, 'Blob')) {
    return { source: { blob: image }, transfer: [] };
  }
  const drawable = ['HTMLImageElement', 'SVGImageElement', 'HTMLCanvasElement', 'OffscreenCanvas', 'HTMLVideoElement', 'VideoFrame'];
  if (drawable.some((name) => isA(image, name))) {
    if (!has('createImageBitmap')) throw new VTracerError('E_UNSUPPORTED_INPUT', 'createImageBitmap is not available here');
    let bitmap;
    try {
      bitmap = await createImageBitmap(image, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    } catch (e) {
      throw new VTracerError('E_DECODE', `the image could not be read: ${e?.message ?? e}`);
    }
    return { source: { bitmap }, transfer: [bitmap] };
  }
  throw new TypeError('@pixagram/vtracer: unsupported image type');
}

let nextSessionId = 1;

/**
 * Raster → SVG conversion on background threads.
 *
 * ```js
 * const tracer = new VTracer();
 * const svg = await tracer.trace(imageData, { mode: 'spline' });
 * ```
 */
export class VTracerBase {
  // Members starting with an underscore are internal. (Plain properties, not
  // _private ones: the shipped files stay within ES2020 syntax, so bundlers
  // that do not transpile dependencies can still target 2020-era browsers.)
  constructor(options = {}, env) {
    const { workers = 1, idleTimeout = 30000, recycleBytes, wasm } = options;
    if (!Number.isInteger(workers) || workers < 1 || workers > 64) {
      throw new TypeError('@pixagram/vtracer: "workers" must be an integer from 1 to 64');
    }
    if (typeof idleTimeout !== 'number' || Number.isNaN(idleTimeout) || idleTimeout < 0) {
      throw new TypeError('@pixagram/vtracer: "idleTimeout" must be a non-negative number of milliseconds (Infinity keeps workers alive)');
    }
    if (recycleBytes !== undefined && !(typeof recycleBytes === 'number' && recycleBytes >= 0)) {
      throw new TypeError('@pixagram/vtracer: "recycleBytes" must be a non-negative number');
    }
    this._env = env;
    this._limit = workers;
    this._idleTimeout = idleTimeout;
    this._recycleBytes = recycleBytes;
    this._wasm = wasm;
    this._module = null;
    this._slots = new Set();
    this._queue = [];
    this._nextId = 1;
    this._disposed = false;
  }

  /** Number of worker threads currently alive. */
  get workerCount() {
    return this._slots.size;
  }

  /** Conversions waiting for a free worker. */
  get pending() {
    let n = this._queue.length;
    for (const slot of this._slots) n += slot.pinned.length;
    return n;
  }

  /** WebAssembly memory reserved by each live worker, in bytes, as last reported. */
  get memoryUsage() {
    return Array.from(this._slots, (slot) => slot.memory);
  }

  /**
   * Convert an image to SVG. Resolves with the SVG document as a string, or
   * as a `Uint8Array` of its bytes with `{ output: 'bytes' }`.
   */
  async trace(image, options, call = {}) {
    this._assertAlive();
    const words = optionWords(options);
    const { signal, onProgress, transfer = false, output = 'string' } = call;
    checkCall(signal, onProgress, output);
    if (signal?.aborted) throw abortError(signal);
    const { source, transfer: list } = await describeSource(image, transfer);
    this._assertAlive();
    if (signal?.aborted) throw abortError(signal); // aborted while the source was being read
    return this._submit({
      message: { t: 'trace', source, words, format: output, progress: !!onProgress },
      transfer: list,
      signal,
      onProgress,
      hardCancel: true,
    });
  }

  /**
   * Upload an image once and convert it repeatedly. The worker keeps the
   * pixels and the segmentation, so re-tracing with different curve, colour
   * or output options is much faster than starting over.
   */
  async open(image, call = {}) {
    this._assertAlive();
    const { signal, transfer = false } = call;
    checkCall(signal, undefined, 'string');
    if (signal?.aborted) throw abortError(signal);
    const { source, transfer: list } = await describeSource(image, transfer);
    this._assertAlive();
    if (signal?.aborted) throw abortError(signal);
    const slot = this._slotForSession();
    const sid = nextSessionId++;
    slot.sessions.add(sid);
    this._touch(slot);
    try {
      await this._submit({ message: { t: 'open', sid, source }, transfer: list, signal, slot });
    } catch (e) {
      // if the worker did take the image (the call was aborted late), free it
      this._sessionClose(slot, sid);
      throw e;
    }
    return new Session(this, slot, sid);
  }

  /** Stop every worker and reject whatever is still queued or running. */
  terminate() {
    if (this._disposed) return;
    this._disposed = true;
    const error = new VTracerError('E_TERMINATED', 'the tracer was terminated');
    for (const job of this._queue.splice(0)) this._settle(job, error);
    for (const slot of Array.from(this._slots)) this._kill(slot, error);
  }

  [Symbol.dispose ?? Symbol.for('Symbol.dispose')]() {
    this.terminate();
  }

  // ----------------------------------------------------------- internals

  _assertAlive() {
    if (this._disposed) throw new VTracerError('E_TERMINATED', 'the tracer was terminated');
  }

  /** @internal used by Session */
  _sessionTrace(slot, sid, options, call = {}) {
    const words = optionWords(options);
    const { signal, onProgress, output = 'string' } = call;
    checkCall(signal, onProgress, output);
    if (signal?.aborted) return Promise.reject(abortError(signal));
    return this._submit({
      message: { t: 'strace', sid, words, format: output, progress: !!onProgress },
      transfer: [],
      signal,
      onProgress,
      slot,
    });
  }

  /** @internal used by Session */
  _sessionClose(slot, sid) {
    if (!slot.sessions.has(sid)) return;
    if (slot.alive) slot.worker.post({ t: 'close', sid }, []);
    this._release(slot, sid);
  }

  _release(slot, sid) {
    slot.sessions.delete(sid);
    if (slot.alive) this._touch(slot);
  }

  _compile() {
    if (this._module === null) {
      this._module = compileModule(this._wasm, this._env).catch((e) => {
        this._module = null; // let the next call try again
        throw e instanceof TypeError || e instanceof VTracerError ? e : new VTracerError('E_WASM_LOAD', `could not load the WebAssembly module: ${e?.message ?? e}`);
      });
    }
    return this._module;
  }

  _spawn() {
    const slot = {
      worker: null,
      alive: true,
      job: null,
      pinned: [],
      sessions: new Set(),
      memory: 0,
      timer: null,
      ready: null,
    };
    slot.ready = this._compile().then((module) => {
      if (!slot.alive) return;
      const worker = this._env.spawn();
      slot.worker = worker;
      worker.onmessage = (data) => this._receive(slot, data);
      worker.onerror = (e) => {
        this._kill(slot, new VTracerError('E_WORKER', `the worker failed: ${e?.message ?? e}`));
        this._pump();
      };
      worker.post({ t: 'init', module, recycleBytes: this._recycleBytes }, []);
    });
    this._slots.add(slot);
    return slot;
  }

  _slotForSession() {
    // spread sessions over the pool: the least loaded worker, a new one if allowed
    let best = null;
    for (const slot of this._slots) {
      if (best === null || slot.sessions.size < best.sessions.size) best = slot;
    }
    if (best === null || (best.sessions.size > 0 && this._slots.size < this._limit)) best = this._spawn();
    return best;
  }

  _submit({ message, transfer, signal, onProgress, slot = null, hardCancel = false }) {
    return new Promise((resolve, reject) => {
      const job = {
        id: this._nextId++,
        message,
        transfer,
        resolve,
        reject,
        signal,
        onProgress,
        slot,
        hardCancel,
        running: null,
        settled: false,
        onAbort: null,
      };
      message.id = job.id;
      if (signal) {
        job.onAbort = () => this._abort(job);
        signal.addEventListener('abort', job.onAbort, { once: true });
      }
      if (slot !== null) {
        if (!slot.alive) return this._settle(job, new VTracerError('E_SESSION_CLOSED', 'the worker holding this session is gone'));
        slot.pinned.push(job);
      } else {
        this._queue.push(job);
      }
      this._pump();
    });
  }

  _settle(job, error, value) {
    if (job.settled) return;
    job.settled = true;
    if (job.signal && job.onAbort) job.signal.removeEventListener('abort', job.onAbort);
    if (error) job.reject(error);
    else job.resolve(value);
  }

  _abort(job) {
    if (job.settled) return;
    const error = abortError(job.signal);
    const slot = job.running;
    if (slot === null) {
      // still queued: just drop it
      const list = job.slot !== null ? job.slot.pinned : this._queue;
      const i = list.indexOf(job);
      if (i >= 0) list.splice(i, 1);
      this._settle(job, error);
      if (job.slot !== null) this._touch(job.slot);
      return;
    }
    this._settle(job, error);
    if (job.hardCancel && slot.sessions.size === 0 && slot.pinned.length === 0) {
      // Nothing else lives in that worker: stop it mid-conversion. This is
      // the only way to interrupt running WebAssembly, and it returns the
      // worker's memory at once.
      slot.job = null;
      this._kill(slot, error);
      this._pump();
    }
    // Otherwise the worker finishes in the background and the result is
    // dropped; the promise has already been rejected.
  }

  _pump() {
    if (this._disposed) return;
    for (const slot of this._slots) this._dispatch(slot);
    // not enough idle workers for the shared queue: grow the pool
    while (this._queue.length > this._idleCount() && this._slots.size < this._limit) {
      this._dispatch(this._spawn());
    }
  }

  _idleCount() {
    let n = 0;
    for (const slot of this._slots) if (slot.job === null && slot.pinned.length === 0) n++;
    return n;
  }

  _dispatch(slot) {
    if (!slot.alive || slot.job !== null) return;
    const job = slot.pinned.length > 0 ? slot.pinned.shift() : this._queue.shift();
    if (job === undefined) return this._touch(slot);
    slot.job = job;
    job.running = slot;
    if (slot.timer !== null) {
      clearTimeout(slot.timer);
      slot.timer = null;
    }
    slot.ready.then(
      () => {
        if (!slot.alive || slot.job !== job) return;
        slot.worker.ref?.();
        if (job.settled) {
          // aborted while the module was still loading: nothing was sent
          slot.job = null;
          return this._pump();
        }
        try {
          slot.worker.post(job.message, job.transfer);
        } catch (e) {
          slot.job = null;
          this._settle(job, new VTracerError('E_POST', `the image could not be sent to the worker: ${e?.message ?? e}`));
          this._pump();
        }
      },
      (e) => {
        this._kill(slot, e);
        this._pump();
      },
    );
  }

  _receive(slot, m) {
    const job = slot.job;
    if (job === null || m.id !== job.id) return;
    if (m.t === 'progress') {
      if (!job.settled && job.onProgress) {
        try {
          job.onProgress(m.value, m.phase);
        } catch {
          // a throwing listener must not break the conversion
        }
      }
      return;
    }
    slot.job = null;
    if (m.t === 'done') {
      slot.memory = m.memory;
      this._settle(job, null, m.result);
    } else {
      if (m.lost) {
        // the engine instance was discarded: its sessions went with it
        slot.sessions.clear();
        slot.memory = 0;
      }
      this._settle(job, new VTracerError(m.error.code, m.error.message));
    }
    this._pump();
  }

  /** Arm (or disarm) the idle timer of a worker with nothing left to do. */
  _touch(slot) {
    if (!slot.alive || slot.job !== null || slot.pinned.length > 0) return;
    slot.worker?.unref?.();
    if (slot.timer !== null) clearTimeout(slot.timer);
    slot.timer = null;
    if (slot.sessions.size > 0 || this._idleTimeout === Infinity) return;
    slot.timer = setTimeout(() => {
      slot.timer = null;
      if (slot.alive && slot.job === null && slot.pinned.length === 0 && slot.sessions.size === 0) this._kill(slot, null);
    }, this._idleTimeout);
    slot.timer.unref?.();
  }

  _kill(slot, error) {
    if (!slot.alive) return;
    slot.alive = false;
    this._slots.delete(slot);
    if (slot.timer !== null) clearTimeout(slot.timer);
    try {
      slot.worker?.terminate();
    } catch {
      // already gone
    }
    const reason = error ?? new VTracerError('E_TERMINATED', 'the worker was stopped');
    if (slot.job !== null) this._settle(slot.job, reason);
    slot.job = null;
    for (const job of slot.pinned.splice(0)) this._settle(job, reason);
    slot.sessions.clear();
  }
}

function checkCall(signal, onProgress, output) {
  if (signal !== undefined && signal !== null && typeof signal.addEventListener !== 'function') {
    throw new TypeError('@pixagram/vtracer: "signal" must be an AbortSignal');
  }
  if (onProgress !== undefined && onProgress !== null && typeof onProgress !== 'function') {
    throw new TypeError('@pixagram/vtracer: "onProgress" must be a function');
  }
  if (output !== 'string' && output !== 'bytes') {
    throw new TypeError('@pixagram/vtracer: "output" must be "string" or "bytes"');
  }
}

/**
 * Turn the `wasm` option into a compiled module. Accepted: nothing (the
 * packaged file), a URL, a `Response`, the bytes, a `WebAssembly.Module`,
 * or a promise / function returning any of those.
 */
export async function compileModule(wasm, env) {
  const src = typeof wasm === 'function' ? await wasm() : await wasm;
  if (src === undefined || src === null) {
    // one compiled module per entry point, shared by every tracer created from it
    if (!env.packaged) {
      env.packaged = compilePackaged(env);
      env.packaged.catch(() => {
        env.packaged = null; // let the next call try again
      });
    }
    return env.packaged;
  }
  if (src instanceof WebAssembly.Module) return src;
  if (src instanceof ArrayBuffer || ArrayBuffer.isView(src)) return WebAssembly.compile(src);
  if (isA(src, 'Response')) return compileResponse(src);
  if (typeof src === 'string' || isA(src, 'URL')) return env.compileUrl(src);
  throw new TypeError('@pixagram/vtracer: "wasm" must be a URL, Response, WebAssembly.Module or the module bytes');
}

// (module (memory 1) (func
//   (drop (i32.extend8_s (i32.trunc_sat_f64_s (f64.const 0))))
//   (memory.fill (i32.const 0) (i32.const 0) (i32.const 0))))
const FEATURE_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 5, 3, 1, 0, 1, 10, 26, 1, 24, 0,
  68, 0, 0, 0, 0, 0, 0, 0, 0, 252, 2, 192, 26, 65, 0, 65, 0, 65, 0, 252, 11, 0, 11,
]);

/**
 * Whether this engine accepts the three post-1.0 WebAssembly features the
 * main module is compiled with: bulk memory operations, saturating
 * float-to-int conversions and sign-extension operators.
 */
export function supportsModernWasm() {
  try {
    return WebAssembly.validate(FEATURE_PROBE);
  } catch (e) {
    return false;
  }
}

/**
 * The module shipped with the package: `vtracer.wasm` where the engine
 * supports it, otherwise `vtracer.mvp.wasm`, the same code lowered to
 * WebAssembly 1.0 (a few percent slower, runs everywhere).
 */
async function compilePackaged(env) {
  if (typeof env.compileBaseline !== 'function') return env.compileDefault();
  if (!supportsModernWasm()) return env.compileBaseline();
  try {
    return await env.compileDefault();
  } catch (e) {
    if (e instanceof WebAssembly.CompileError) return env.compileBaseline();
    throw e;
  }
}

/** Compile from a `Response`, streaming when the server labels it correctly. */
export async function compileResponse(response) {
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${response.url}`);
  const type = response.headers?.get?.('content-type') ?? '';
  if (typeof WebAssembly.compileStreaming === 'function' && type.startsWith('application/wasm')) {
    return WebAssembly.compileStreaming(response);
  }
  return WebAssembly.compile(await response.arrayBuffer());
}

/** An image held in a worker for repeated conversions. Create with `tracer.open()`. */
export class Session {
  constructor(tracer, slot, sid) {
    this._tracer = tracer;
    this._slot = slot;
    this._sid = sid;
    this._closed = false;
  }

  /** Whether the session can still be used. */
  get closed() {
    return this._closed || !this._slot.sessions.has(this._sid);
  }

  /** Convert the session's image with the given options. */
  trace(options, call) {
    if (this.closed) return Promise.reject(new VTracerError('E_SESSION_CLOSED', 'the session is closed'));
    try {
      return this._tracer._sessionTrace(this._slot, this._sid, options, call);
    } catch (e) {
      return Promise.reject(e);
    }
  }

  /** Free the image and everything cached for it. Safe to call twice. */
  close() {
    if (this._closed) return;
    this._closed = true;
    this._tracer._sessionClose(this._slot, this._sid);
  }

  [Symbol.dispose ?? Symbol.for('Symbol.dispose')]() {
    this.close();
  }
}
