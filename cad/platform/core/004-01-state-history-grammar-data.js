// iCAD core sub-module 1/10: 004-01-state-history-grammar-data (split from core.js
// by tools/split-core-esm.mjs; evaluation order preserved, see core.js).
import {
  S,
  R,
  G,
  C
} from './state.js';
R.historyState = historyState;
R.historySignature = historySignature;
R.historyCommit = historyCommit;
R.restoreHistoryState = restoreHistoryState;
R.cadUndo = cadUndo;
R.cadRedo = cadRedo;
R.cyclePick = cyclePick;
// ===== platform/core/004-01-state-history-grammar-data.js =====

const $ = s => document.querySelector(s);
const wrap = $('#wrap'),
  canvas = $('#cad'),
  ctx = canvas.getContext('2d');
const cx = $('#cx'),
  cy = $('#cy'),
  pick = $('#pick'),
  selbox = $('#selbox'),
  coord = $('#coord'),
  hist = $('#history'),
  note = $('#note'),
  cmdInput = $('#cmd'),
  snapmark = $('#snapmark'),
  snaplabel = $('#snaplabel'),
  trackx = $('#trackx'),
  tracky = $('#tracky'),
  tip = $('#tooltip'),
  hoverglow = $('#hoverglow'),
  ucs = $('.ucs'),
  bitmapFile = $('#bitmapFile'),
  svgFile = $('#svgFile'),
  cadFile = $('#cadFile'),
  dxfFile = $('#dxfFile'),
  menuPopup = $('#menupopup'),
  osnapPanel = $('#osnapPanel'),
  recipeFile = $('#recipeFile');
const app = $('.app');
S.W = 0;
S.H = 0;
let dpr = window.devicePixelRatio || 1;
S.modelView = {
  x: 120,
  y: 90,
  s: 1
};
S.layoutView = {
  x: 120,
  y: 90,
  s: 1
};
S.view = S.modelView;
S.grid = 20;
S.mode = 'SELECT';
S.lastCommand = 'SELECT';
S.navigationState = {
  version: 1,
  ucs: {
    origin: {
      x: 0,
      y: 0
    },
    xAxis: {
      x: 1,
      y: 0
    },
    yAxis: {
      x: 0,
      y: 1
    },
    name: 'WORLD'
  },
  ucsPrevious: [],
  viewHistory: {
    MODEL: [],
    LAYOUT: [],
    VIEWPORT: {}
  },
  viewMeta: {
    lastReason: '',
    lastAt: 0
  },
  ucsFollow: 0,
  ucsIcon: {
    visible: true,
    atOrigin: false
  }
};
S.flags = {
  GRID: false,
  SNAP: true,
  ORTHO: false,
  POLAR: false,
  OSNAP: true,
  OTRACK: true
};
S.objects = [];
S.selected = new Set();
S.temp = null;
S.ghost = null;
S.basePoint = null;
S.opBase = null;
S.mirrorP1 = null;
S.offsetTarget = null;
S.trimBoundary = null;
S.extendBoundary = null;
S.filletFirst = null;
S.chamferFirst = null;
S.matchSource = null;
S.blendFirst = null;
S.polyPoints = null;
S.arcPoints = null;
S.dimPoints = null;
let mouse = {
  x: 0,
  y: 0,
  w: {
    x: 0,
    y: 0
  }
};
S.drag = null;
S.pan = null;
S.selectFirst = null;
S.hoverIndex = -1;
S.polygonCommandState = {
  stage: 'IDLE',
  sideCount: null,
  mode: 'INSCRIBED',
  center: null,
  orientation: 0,
  radius: 0
};
S.undoStack = [];
S.redoStack = [];
S.historyPending = null;
const HISTORY_LIMIT = 500;
const HISTORY_BYTE_LIMIT = 64 * 1024 * 1024; // per stack, estimated from signature JSON length
S.lastSelectionSnapshot = [];
S.lastCreatedIndex = -1;
S.selectionCycle = {
  x: NaN,
  y: NaN,
  indices: [],
  cursor: 0,
  time: 0
};

function historyState() {
  return {
    objects: C.cloneObj(S.objects),
    selected: [...S.selected],
    modelView: {
      ...S.modelView
    },
    layoutView: {
      ...S.layoutView
    },
    currentSpace: S.currentSpace,
    activeViewportIndex: S.activeViewportIndex,
    layers: C.cloneObj(S.layers),
    blockDefinitions: C.cloneObj(S.blockDefinitions),
    objectDefaults: C.cloneObj({
      color: S.state.color,
      lw: S.state.lw,
      linetype: S.state.linetype
    })
  }
}

/* History signatures are change-detection tokens only, never persisted
   as document data. The signature is a 4-lane FNV-1a style hash plus a
   JSON-length byte estimate for the undo/redo stack caps. Wrapper
   modules combine their extra state through G.historySignatureHash so
   the objects payload is hashed once, not once per wrapper layer.
   Perf (2026-12-31): the payload used to be JSON.stringify'd whole
   (~5.3MB at 10k objects, twice per import: prepare+commit; import
   stringify total 10.15MB -> 0.33MB after this change). Plain data
   (the historyState cloneObj output) is now hashed structurally --
   measured in-browser at parity to slightly faster than
   stringify+hash (~37-38ms vs ~38-40ms at 10k objects under load)
   without allocating the multi-MB text -- with the same equality
   semantics as comparing the JSON text: key order, dropped
   undefined/function/symbol object values, array holes -> null,
   NaN/Infinity -> null, -0 == 0, distinct doubles distinct (bit
   pattern), strings/keys by content. The byte estimate is exact
   except number text (decade digits, fraction estimated at 5
   chars), which only shifts the 64MB stack cap marginally.
   Anything JSON.stringify would treat specially --
   toJSON, non-plain prototypes (Date/Map/class/wrappers), BigInt,
   cycles -- falls back to the exact stringify path, including its
   throws, so wrapper catch/fallback behavior is unchanged. */
function historyHashText(text) {
  let h1 = 0x811c9dc5, h2 = 0x01000193, h3 = 0x9e3779b1, h4 = 0x85ebca6b;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x811c9dc5);
    h3 = Math.imul(h3 ^ (c ^ (i << 1)), 0x27d4eb2f);
    h4 = Math.imul(h4 + c, 0x165667b1) ^ (h4 >>> 13);
  }
  const hex = h => (h >>> 0).toString(16).padStart(8, '0');
  return hex(h1) + hex(h2) + hex(h3) + hex(h4)
}

const historySigF64 = new Float64Array(1),
  historySigU32 = new Uint32Array(historySigF64.buffer),
  historySigStrCache = new Map(),
  historySigShapes = [];

// [hashA, hashB, jsonByteLength] for a string, cached: keys and short
// values ('BYLAYER', 'none', type/layer names) repeat per object.
function historySigStringToken(s) {
  let tok = historySigStrCache.get(s);
  if (tok) return tok;
  let a = 0x811c9dc5 ^ s.length,
    b = 0x01000193 ^ (s.length << 8),
    esc = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ (c + i), 0x811c9dc5);
    if (c === 34 || c === 92) esc += 1;
    else if (c < 32) esc += (c === 8 || c === 9 || c === 10 || c === 12 || c === 13) ? 1 : 5;
    else if (c >= 0xD800 && c <= 0xDFFF) {
      const paired = c <= 0xDBFF ?
        (i + 1 < s.length && s.charCodeAt(i + 1) >= 0xDC00 && s.charCodeAt(i + 1) <= 0xDFFF) :
        (i > 0 && s.charCodeAt(i - 1) >= 0xD800 && s.charCodeAt(i - 1) <= 0xDBFF);
      if (!paired) esc += 5
    }
  }
  tok = [a, b, s.length + 2 + esc];
  if (s.length <= 64) {
    if (historySigStrCache.size >= 32768) historySigStrCache.clear();
    historySigStrCache.set(s, tok)
  }
  return tok
}

// Key-token sequence per object shape: entity/style/point objects
// repeat the same key list thousands of times, so reuse the token
// array instead of a Map lookup per key. Shapes are matched by exact
// key sequence (order included), capped at 16 recent shapes.
function historySigShapeToks(ks) {
  for (let s = 0; s < historySigShapes.length; s++) {
    const sh = historySigShapes[s];
    if (sh.keys.length !== ks.length) continue;
    let same = true;
    for (let i = 0; i < ks.length; i++)
      if (sh.keys[i] !== ks[i]) {
        same = false;
        break
      }
    if (same) return sh.toks
  }
  const toks = ks.map(historySigStringToken);
  historySigShapes.push({
    keys: ks,
    toks
  });
  if (historySigShapes.length > 16) historySigShapes.shift();
  return toks
}

// Number JSON-length estimate for the byte cap: integer digits by
// decade bucket, fraction estimated at 5 chars, exponent forms
// approximated. Only shifts the 64MB stack cap marginally.
function historySigNumberBytes(e) {
  const a = e < 0 ? -e : e;
  return (e < 0 ? 1 : 0) + (a >= 1e12 ? 13 : a >= 1e6 ? (a >= 1e9 ? 10 : 7) : a >= 1e3 ? 4 : a >= 100 ? 3 : a >= 10 ? 2 : 1) + (Number.isInteger(e) ? 0 : 5)
}

// Structural hash of plain data; throws TypeError on anything exotic
// so the caller can fall back to the stringify path. Leaves are mixed
// inline in the container loops (recursion only for objects/arrays);
// h1/h2 update per token, h3/h4 per container node.
function historySigStructural(value, baseSig) {
  let h1 = 0x811c9dc5, h2 = 0x01000193, h3 = 0x9e3779b1, h4 = 0x85ebca6b, bytes = 0;
  const ancestors = [];
  const walk = (v) => {
    if (ancestors.includes(v)) throw new TypeError('Converting circular structure to JSON');
    if (Array.isArray(v)) {
      if (typeof (/** @type {any} */ (v)).toJSON === 'function') throw new TypeError('exotic');
      ancestors.push(v);
      h1 = Math.imul(h1 ^ 0x5b5b5b5b, 0x01000193); h2 = Math.imul(h2 ^ 0x5b5b5b5b, 0x811c9dc5);
      h3 = Math.imul(h3 ^ (h1 >>> 13), 0x27d4eb2f); h4 = Math.imul(h4 + (h2 >>> 11), 0x165667b1) ^ (h4 >>> 13);
      bytes += 2;
      for (let i = 0; i < v.length; i++) {
        if (i) bytes += 1;
        const e = v[i],
          t = typeof e;
        if (t === 'object' && e !== null) walk(e);
        else if (t === 'number' && Number.isFinite(e)) {
          historySigF64[0] = e === 0 ? 0 : e;
          h1 = Math.imul(h1 ^ historySigU32[0], 0x01000193); h2 = Math.imul(h2 ^ historySigU32[0], 0x811c9dc5);
          h1 = Math.imul(h1 ^ (historySigU32[1] ^ 0x6e756d21), 0x01000193); h2 = Math.imul(h2 ^ (historySigU32[1] ^ 0x6e756d21), 0x811c9dc5);
          bytes += historySigNumberBytes(e)
        } else if (t === 'string') {
          const tok = historySigStringToken(e);
          h1 = Math.imul(h1 ^ (tok[0] ^ 0x73747221), 0x01000193); h2 = Math.imul(h2 ^ (tok[0] ^ 0x73747221), 0x811c9dc5);
          h1 = Math.imul(h1 ^ tok[1], 0x01000193); h2 = Math.imul(h2 ^ tok[1], 0x811c9dc5);
          bytes += tok[2]
        } else if (t === 'boolean') {
          const x = e ? 0x74727565 : 0x66616c73;
          h1 = Math.imul(h1 ^ x, 0x01000193); h2 = Math.imul(h2 ^ x, 0x811c9dc5);
          bytes += e ? 4 : 5
        } else if (t === 'bigint') throw new TypeError('exotic');
        else { // null, non-finite number, undefined/function/symbol -> JSON null
          h1 = Math.imul(h1 ^ 0x6e756c6c, 0x01000193); h2 = Math.imul(h2 ^ 0x6e756c6c, 0x811c9dc5);
          bytes += 4
        }
      }
      h1 = Math.imul(h1 ^ 0x5d5d5d5d, 0x01000193); h2 = Math.imul(h2 ^ 0x5d5d5d5d, 0x811c9dc5);
      h3 = Math.imul(h3 ^ (h1 >>> 13), 0x27d4eb2f); h4 = Math.imul(h4 + (h2 >>> 11), 0x165667b1) ^ (h4 >>> 13);
      ancestors.pop();
      return
    }
    const proto = Object.getPrototypeOf(v);
    if (proto !== Object.prototype && proto !== null) throw new TypeError('exotic');
    ancestors.push(v);
    h1 = Math.imul(h1 ^ 0x7b7b7b7b, 0x01000193); h2 = Math.imul(h2 ^ 0x7b7b7b7b, 0x811c9dc5);
    h3 = Math.imul(h3 ^ (h1 >>> 13), 0x27d4eb2f); h4 = Math.imul(h4 + (h2 >>> 11), 0x165667b1) ^ (h4 >>> 13);
    bytes += 2;
    const ks = Object.keys(v),
      toks = historySigShapeToks(ks);
    let first = true;
    for (let i = 0; i < ks.length; i++) {
      const k = ks[i],
        e = v[k],
        t = typeof e;
      if (t === 'undefined' || t === 'function' || t === 'symbol') {
        if (k === 'toJSON' && t === 'function') throw new TypeError('exotic');
        continue
      }
      if (!first) bytes += 1;
      first = false;
      const tok = toks[i];
      h1 = Math.imul(h1 ^ (tok[0] ^ 0x6b657921), 0x01000193); h2 = Math.imul(h2 ^ (tok[0] ^ 0x6b657921), 0x811c9dc5);
      h1 = Math.imul(h1 ^ tok[1], 0x01000193); h2 = Math.imul(h2 ^ tok[1], 0x811c9dc5);
      bytes += tok[2] + 1;
      if (t === 'object' && e !== null) walk(e);
      else if (t === 'number' && Number.isFinite(e)) {
        historySigF64[0] = e === 0 ? 0 : e;
        h1 = Math.imul(h1 ^ historySigU32[0], 0x01000193); h2 = Math.imul(h2 ^ historySigU32[0], 0x811c9dc5);
        h1 = Math.imul(h1 ^ (historySigU32[1] ^ 0x6e756d21), 0x01000193); h2 = Math.imul(h2 ^ (historySigU32[1] ^ 0x6e756d21), 0x811c9dc5);
        bytes += historySigNumberBytes(e)
      } else if (t === 'string') {
        const stok = historySigStringToken(e);
        h1 = Math.imul(h1 ^ (stok[0] ^ 0x73747221), 0x01000193); h2 = Math.imul(h2 ^ (stok[0] ^ 0x73747221), 0x811c9dc5);
        h1 = Math.imul(h1 ^ stok[1], 0x01000193); h2 = Math.imul(h2 ^ stok[1], 0x811c9dc5);
        bytes += stok[2]
      } else if (t === 'boolean') {
        const x = e ? 0x74727565 : 0x66616c73;
        h1 = Math.imul(h1 ^ x, 0x01000193); h2 = Math.imul(h2 ^ x, 0x811c9dc5);
        bytes += e ? 4 : 5
      } else if (t === 'bigint') throw new TypeError('exotic');
      else { // null or non-finite number
        h1 = Math.imul(h1 ^ 0x6e756c6c, 0x01000193); h2 = Math.imul(h2 ^ 0x6e756c6c, 0x811c9dc5);
        bytes += 4
      }
    }
    h1 = Math.imul(h1 ^ 0x7d7d7d7d, 0x01000193); h2 = Math.imul(h2 ^ 0x7d7d7d7d, 0x811c9dc5);
    h3 = Math.imul(h3 ^ (h1 >>> 13), 0x27d4eb2f); h4 = Math.imul(h4 + (h2 >>> 11), 0x165667b1) ^ (h4 >>> 13);
    ancestors.pop()
  };
  for (let i = 0; i < baseSig.length; i++) {
    const c = baseSig.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193); h2 = Math.imul(h2 ^ c, 0x811c9dc5)
  }
  h1 = Math.imul(h1, 0x01000193); h2 = Math.imul(h2, 0x811c9dc5);
  const t = typeof value;
  if (t === 'object' && value !== null) walk(value);
  else if (t === 'number' && Number.isFinite(value)) {
    historySigF64[0] = value === 0 ? 0 : value;
    h1 = Math.imul(h1 ^ historySigU32[0], 0x01000193); h2 = Math.imul(h2 ^ historySigU32[0], 0x811c9dc5);
    h1 = Math.imul(h1 ^ (historySigU32[1] ^ 0x6e756d21), 0x01000193); h2 = Math.imul(h2 ^ (historySigU32[1] ^ 0x6e756d21), 0x811c9dc5);
    bytes += historySigNumberBytes(value)
  } else if (t === 'boolean') {
    const x = value ? 0x74727565 : 0x66616c73;
    h1 = Math.imul(h1 ^ x, 0x01000193); h2 = Math.imul(h2 ^ x, 0x811c9dc5);
    bytes += value ? 4 : 5
  } else if (value === null || t === 'number') {
    h1 = Math.imul(h1 ^ 0x6e756c6c, 0x01000193); h2 = Math.imul(h2 ^ 0x6e756c6c, 0x811c9dc5);
    bytes += 4
  } else throw new TypeError('exotic');
  const hex = h => (h >>> 0).toString(16).padStart(8, '0');
  return {
    hash: hex(h1) + hex(h2) + hex(h3) + hex(h4),
    bytes
  }
}

function historySignatureHash(value, baseSig = '') {
  const m = /^h1:[0-9a-f]{32}:(\d+)$/.exec(baseSig || '');
  const baseBytes = m ? Number(m[1]) : 0;
  if (typeof value !== 'string') {
    try {
      const r = historySigStructural(value, baseSig || '');
      return `h1:${r.hash}:${baseBytes + r.bytes}`
    } catch (e) {
      if (!(e instanceof TypeError)) throw e;
      // Exotic (toJSON/non-plain/BigInt/cycle): stringify exactly as
      // before (throws for BigInt/cycle, into the wrapper catch), then
      // hash the parsed plain data structurally so an exotic value and
      // its plain JSON equivalent still share a signature.
      const text = JSON.stringify(value);
      if (text !== undefined) {
        const r = historySigStructural(JSON.parse(text), baseSig || '');
        return `h1:${r.hash}:${baseBytes + r.bytes}`
      }
    }
  }
  const text = typeof value === 'string' ? value : (JSON.stringify(value) ?? 'undefined');
  return `h1:${historyHashText((baseSig || '') + '\0' + text)}:${baseBytes + text.length}`
}
G.historySignatureHash = historySignatureHash;

function historySignatureBytes(sig) {
  const m = /^h1:[0-9a-f]{32}:(\d+)$/.exec(sig || '');
  return m ? Number(m[1]) : 0
}

function historyTrimStack(stack) {
  if (stack.length > HISTORY_LIMIT) stack.splice(0, stack.length - HISTORY_LIMIT);
  let total = 0;
  for (const item of stack) total += historySignatureBytes(item?.sig);
  while (stack.length > 1 && total > HISTORY_BYTE_LIMIT) {
    total -= historySignatureBytes(stack[0]?.sig);
    stack.shift()
  }
  return stack
}
G.historyTrimStack = historyTrimStack;

function historySignature(st) {
  try {
    return historySignatureHash({
      objects: st.objects,
      layers: st.layers,
      blockDefinitions: st.blockDefinitions,
      objectDefaults: st.objectDefaults
    })
  } catch (e) {
    return historySignatureHash(String(st.objects?.length || 0))
  }
}

function historyDirtySnapshot() {
  const d = window.__iCAD_DOCUMENT_MANAGER_V01__?.activeDocument;
  return d ? {
    dirty: !!d.dirty,
    persistenceState: d.persistenceState,
    lastDirtyReason: d.lastDirtyReason || ''
  } : null
}

function historyRestoreDirtySnapshot(q) {
  const m = window.__iCAD_DOCUMENT_MANAGER_V01__,
    d = m?.activeDocument;
  if (!d || !q) return false;
  d.dirty = !!q.dirty;
  d.persistenceState = q.persistenceState || (d.dirty ? 'DIRTY' : (d.isUntitled ? 'UNTITLED' : 'CLEAN'));
  d.lastDirtyReason = d.dirty ? (q.lastDirtyReason || 'history-state') : '';
  d.updatedAt = new Date().toISOString();
  m.refreshUi?.();
  return true
}

function historyPrepare(label = 'Edit') {
  if (S.historyPending) return;
  try {
    const st = R.historyState();
    S.historyPending = {
      label,
      state: st,
      sig: R.historySignature(st),
      dirtyState: historyDirtySnapshot()
    }
  } catch (e) {
    S.historyPending = null;
    window.__iCAD_ERROR_CHANNEL_V1__?.report('004-01 historyPrepare 歷史備份失敗，本次編輯可能無法復原', e, {
      notify: true
    })
  }
}

function historyCommit() {
  if (!S.historyPending) return;
  let now;
  try {
    now = R.historyState()
  } catch (e) {
    S.historyPending = null;
    window.__iCAD_ERROR_CHANNEL_V1__?.report('004-01 historyCommit 歷史提交失敗，本次編輯可能無法復原', e, {
      notify: true
    });
    return
  }
  if (R.historySignature(now) !== S.historyPending.sig) {
    S.undoStack.push(S.historyPending);
    historyTrimStack(S.undoStack);
    S.redoStack = [];
    window.__iCAD_DOCUMENT_MANAGER_V01__?.markDirty?.('history-commit')
  }
  S.historyPending = null
}

function historyRollback() {
  if (!S.historyPending) return false;
  const pending = S.historyPending;
  S.historyPending = null;
  R.restoreHistoryState(pending.state);
  window.__iCAD_DOCUMENT_MANAGER_V01__?.captureActive?.();
  historyRestoreDirtySnapshot(pending.dirtyState);
  return true
}

function restoreHistoryState(st) {
  S.objects = C.cloneObj(st.objects || []);
  if (st.layers) S.layers = C.cloneObj(st.layers);
  if (st.blockDefinitions) S.blockDefinitions = C.cloneObj(st.blockDefinitions);
  if (st.objectDefaults) Object.assign(S.state, st.objectDefaults);
  S.selected = new Set((st.selected || []).filter(i => i >= 0 && i < S.objects.length));
  S.modelView = {
    ...(st.modelView || S.modelView)
  };
  S.layoutView = {
    ...(st.layoutView || S.layoutView)
  };
  S.view = S.currentSpace === 'LAYOUT' ? S.layoutView : S.modelView;
  S.activeViewportIndex = st.activeViewportIndex || 0;
  R.resetTransient();
  R.updateTopbarProps?.();
  R.draw()
}

function cadUndo() {
  if (!S.undoStack.length) {
    C.log('UNDO: nothing to undo');
    return false
  }
  const redoState = R.historyState();
  S.redoStack.push({
    label: 'Redo',
    state: redoState,
    sig: R.historySignature(redoState),
    dirtyState: historyDirtySnapshot()
  });
  historyTrimStack(S.redoStack);
  const item = S.undoStack.pop();
  R.restoreHistoryState(item.state);
  window.__iCAD_DOCUMENT_MANAGER_V01__?.captureActive?.();
  historyRestoreDirtySnapshot(item.dirtyState);
  C.log('UNDO: ' + item.label);
  return true
}

function cadRedo() {
  if (!S.redoStack.length) {
    C.log('REDO: nothing to redo');
    return false
  }
  const undoState = R.historyState();
  S.undoStack.push({
    label: 'Undo',
    state: undoState,
    sig: R.historySignature(undoState),
    dirtyState: historyDirtySnapshot()
  });
  historyTrimStack(S.undoStack);
  const item = S.redoStack.pop();
  R.restoreHistoryState(item.state);
  window.__iCAD_DOCUMENT_MANAGER_V01__?.captureActive?.();
  historyRestoreDirtySnapshot(item.dirtyState);
  C.log('REDO');
  return true
}

function rememberSelection() {
  S.lastSelectionSnapshot = [...S.selected]
}

function selectPreviousSet() {
  S.selected = new Set(S.lastSelectionSnapshot.filter(i => i >= 0 && i < S.objects.length));
  R.draw();
  C.log('SELECT PREVIOUS: ' + S.selected.size)
}

function selectLastObject() {
  S.selected.clear();
  if (S.objects.length) {
    S.selected.add(S.objects.length - 1);
    S.lastCreatedIndex = S.objects.length - 1
  }
  R.draw();
  C.log('SELECT LAST: ' + S.selected.size)
}

function hitAll(p, tol = (S.currentSpace === 'LAYOUT' && S.viewportEdit) ? 10 / Math.max(.001, S.layoutView.s * S.view.s) : 7 / S.view.s) {
  const found = [];
  for (let i = S.objects.length - 1; i >= 0; i--) {
    const top = S.objects[i];
    const save = S.objects;
    S.objects = [top];
    const h = C.hit(p, tol);
    S.objects = save;
    if (h === 0) found.push(i)
  }
  return found
}

function cyclePick(p) {
  const now = Date.now(),
    same = Number.isFinite(S.selectionCycle.x) && C.dist(p, {
      x: S.selectionCycle.x,
      y: S.selectionCycle.y
    }) < 5 / S.view.s && now - S.selectionCycle.time < 1200;
  if (!same) {
    S.selectionCycle = {
      x: p.x,
      y: p.y,
      indices: hitAll(p),
      cursor: 0,
      time: now
    }
  } else {
    S.selectionCycle.cursor = (S.selectionCycle.cursor + 1) % Math.max(1, S.selectionCycle.indices.length);
    S.selectionCycle.time = now
  }
  return S.selectionCycle.indices[S.selectionCycle.cursor] ?? -1
}

S.offsetDistance = 20;
S.offsetThrough = false;
S.trimAll = false;
S.extendAll = false;
S.filletRadius = 20;
S.chamferDistance = 20;
S.osnapMode = 'PERSISTENT';
S.previousView = null;
S.lastMiddleClick = 0;
const yuanOsnapPreset = {
  ENDPOINT: true,
  MIDPOINT: true,
  CENTER: true,
  NODE: true,
  QUADRANT: true,
  INTERSECTION: true,
  EXTENSION: true,
  PERP: true,
  GEOCENTER: false,
  INSERTSNAP: false,
  TANGENT: false,
  NEAREST: false,
  APPINT: false,
  PARALLEL: false
};
S.osnapSettings = {
  ...yuanOsnapPreset
};
S.polarSettings = {
  angle: 45
};
/* Drafting Precision v0.1 — app/user settings follow AutoCAD Registry-like semantics;
   document settings follow Drawing-saved semantics. Geometry remains WCS authority. */
let draftingAppSettings = {
  version: 1,
  aperturePx: 12,
  autosnapBits: 63,
  polarMode: 0,
  snapType: 'GRID'
};
S.draftingDocumentSettings = {
  version: 1,
  snapX: 20,
  snapY: 20,
  gridX: 20,
  gridY: 20
};
S.draftingTransient = {
  cycleOffset: 0,
  lastCandidateSignature: '',
  extensionSources: [],
  parallelSources: [],
  lastResolved: null,
  temporaryTrackingArmed: false,
  temporaryTrackingPoint: null,
  fromOverride: {
    active: false,
    stage: 'BASE',
    base: null
  }
};
S.osnapTrackPoints = [];
S.state = {
  color: 'BYLAYER',
  lw: 'BYLAYER',
  linetype: 'CONTINUOUS',
  ltscale: 1,
  fill: '#ffffff',
  textSize: 22,
  textAlign: 'left',
  textFont: 'Arial',
  dimPrecision: 2
};
S.currentSpace = 'MODEL';
S.viewportEdit = false;
S.activeViewportIndex = 0;
S.viewportRenderTarget = null;
S.layoutGripDrag = null;
S.viewportGripDrag = null;
S.modelGripDrag = null;
S.selectedViewportIndex = -1;
S.viewportGripHot = false;
S.titleBlockDefaults = {
  project: 'PROJECT',
  date: new Date().toISOString().slice(0, 10),
  scale: 'VIEWPORT',
  revision: 'A',
  author: 'iCAD',
  sheet: 'A4-01',
  status: 'PLOT READY'
};
S.gripSettings = {
  model: true,
  layout: true,
  viewport: true,
  hot: 8
};
S.modelGripHover = null;
S.textStyles = {
  current: 'Standard',
  items: {
    Standard: {
      name: 'Standard',
      font: 'Arial',
      height: 0,
      size: 22,
      lastHeight: 22,
      widthFactor: 1,
      oblique: 0,
      align: 'left'
    },
    Title: {
      name: 'Title',
      font: 'Arial',
      size: 36,
      align: 'center'
    },
    Caption: {
      name: 'Caption',
      font: 'Arial',
      size: 14,
      align: 'left'
    }
  }
};
S.dimStyles = {
  current: 'Standard',
  items: {
    Standard: {
      name: 'Standard',
      precision: 2,
      textSize: 22,
      arrowSize: 6,
      color: 'BYLAYER'
    },
    Poster: {
      name: 'Poster',
      precision: 1,
      textSize: 16,
      arrowSize: 5,
      color: 'BYLAYER'
    },
    Detail: {
      name: 'Detail',
      precision: 3,
      textSize: 12,
      arrowSize: 4,
      color: 'BYLAYER'
    }
  }
};
S.sheetSet = {
  name: 'iCAD Sheet Set',
  revision: 'A',
  exports: [],
  lastReport: ''
};
S.blockDefinitions = {
  current: '',
  items: {}
};
S.pendingBlockInsertName = '';
S.blockAttributeSync = true;
let geometryTolerance = 0.001;
S.joinTolerance = 0.5;
S.lastGeomReport = null;
const paperSizes = {
  A0: [841, 1189],
  A1: [594, 841],
  A2: [420, 594],
  A3: [297, 420],
  A4: [210, 297],
  A5: [148, 210],
  B2: [500, 707],
  B1: [707, 1000]
};
S.paper = {
  name: 'A4',
  w: 210,
  h: 297,
  orientation: 'PORTRAIT',
  dpi: 300,
  visible: true,
  bg: '#000000',
  bleed: 3,
  margin: 10,
  gridVisible: false,
  gridCols: 6,
  gridRows: 8,
  gridGap: 5,
  exportBleed: false
};
S.layouts = {
  current: 'A4',
  items: {
    A4: {
      name: 'A4',
      paper: null,
      viewports: [],
      layoutObjects: []
    }
  }
};
S.plotSettings = {
  viewportFrame: true,
  cropMarks: false,
  registrationMarks: false,
  preview: false,
  exportGuides: false
};
S.plotStyle = {
  mode: 'COLOR',
  profile: 'SCREEN',
  monochrome: false,
  grayscale: false,
  hairline: false,
  minLineweight: 0.12,
  lineweightScale: 1,
  inkLimit: 100,
  strokeOverprint: false
};
S.layers = {
  current: '0',
  items: {
    '0': {
      name: '0',
      color: '#ffffff',
      visible: true,
      locked: false
    },
    REF: {
      name: 'REF',
      color: '#7fc7ff',
      visible: true,
      locked: false
    },
    TRACE: {
      name: 'TRACE',
      color: '#77dd88',
      visible: true,
      locked: false
    },
    DIM: {
      name: 'DIM',
      color: '#ffe27a',
      visible: true,
      locked: false
    }
  }
};
const icadStorage = (() => {
  const mem = new Map();
  let nativeStore = null;
  // Last native write failure (e.g. QuotaExceededError). The mem
  // fallback keeps the session working, but callers that promise
  // persistence (autosave) must be able to tell it did not persist.
  let lastWriteError = null;
  try {
    nativeStore = window.localStorage;
    const probe = '__icad_storage_probe__';
    nativeStore.setItem(probe, '1');
    nativeStore.removeItem(probe)
  } catch (e) {
    nativeStore = null
  }
  return {
    getItem(key) {
      key = String(key);
      try {
        return nativeStore ? nativeStore.getItem(key) : (mem.has(key) ? mem.get(key) : null)
      } catch (e) {
        return mem.has(key) ? mem.get(key) : null
      }
    },
    setItem(key, value) {
      key = String(key);
      value = String(value);
      try {
        if (nativeStore) nativeStore.setItem(key, value);
        else mem.set(key, value);
        lastWriteError = null;
        return true
      } catch (e) {
        mem.set(key, value);
        lastWriteError = e;
        window.__iCAD_ERROR_CHANNEL_V1__?.report('icadStorage.setItem 寫入失敗（' + key + '）', e);
        return false
      }
    },
    lastWriteError() {
      return lastWriteError
    },
    removeItem(key) {
      key = String(key);
      try {
        if (nativeStore) nativeStore.removeItem(key);
        else mem.delete(key)
      } catch (e) {
        mem.delete(key)
      }
    },
    clear() {
      try {
        if (nativeStore) nativeStore.clear();
        else mem.clear()
      } catch (e) {
        mem.clear()
      }
    },
    key(index) {
      try {
        return nativeStore ? nativeStore.key(index) : (Array.from(mem.keys())[index] ?? null)
      } catch (e) {
        return Array.from(mem.keys())[index] ?? null
      }
    },
    get length() {
      try {
        return nativeStore ? nativeStore.length : mem.size
      } catch (e) {
        return mem.size
      }
    },
    isPersistent() {
      return !!nativeStore
    }
  }
})();

function icadStorageGet(key, fallback = null) {
  try {
    const v = icadStorage.getItem(key);
    return v === null ? fallback : v
  } catch (e) {
    return fallback
  }
}

function icadStorageSet(key, value) {
  try {
    icadStorage.setItem(key, value);
    return true
  } catch (e) {
    window.__iCAD_ERROR_CHANNEL_V1__?.report('004-01 icadStorageSet 寫入失敗', e);
    return false
  }
}

function icadStorageRemove(key) {
  try {
    icadStorage.removeItem(key);
    return true
  } catch (e) {
    window.__iCAD_ERROR_CHANNEL_V1__?.report('004-01 icadStorageRemove 刪除失敗', e);
    return false
  }
}
const storageKeys = {
  home: 'icad.homeUrl',
  legacyHome: 'draftcad.homeUrl',
  compact: 'icad.compactMode',
  legacyCompact: 'draftcad.compactMode',
  autosaveEnabled: 'icad.autosaveEnabled',
  legacyAutosaveEnabled: 'draftcad.autosaveEnabled',
  autosave: 'icad.autosave.v1',
  legacyAutosave: 'draftcad.autosave.v1',
  cadStatus: 'icad.cadStatus.v0983',
  osnapSettings: 'icad.osnapSettings.v0983'
};
S.autosaveEnabled = (icadStorageGet(storageKeys.autosaveEnabled, icadStorageGet(storageKeys.legacyAutosaveEnabled, 'true'))) !== 'false';
S.autosaveTimer = null;
S.lastAutosaveHash = '';
let autosaveKey = storageKeys.autosave;
S.homeUrl = icadStorageGet(storageKeys.home, icadStorageGet(storageKeys.legacyHome, location.href));
S.compactMode = icadStorageGet(storageKeys.compact, icadStorageGet(storageKeys.legacyCompact, 'ON'));
S.bitmapPendingData = null;
S.bitmapPendingName = '';
S.bitmapDefaultOpacity = .55;
S.bitmapFitMode = 'STRETCH';
S.bitmapPendingNatural = {
  w: 0,
  h: 0
};
S.bitmapReloadTarget = null;
S.imageFrameVisible = true;
S.svgImportOptions = {
  scale: 1,
  layer: 'SVG',
  cleanup: true,
  mode: 'CURRENT',
  fitPaper: false
};
S.lastSvgImportReport = {
  count: 0,
  name: '',
  warnings: [],
  types: {}
};
S.posterGrammar = {
  style: 'POSTERLAD',
  palette: 'POSTERLAD',
  composition: 'BAUHAUS_GRID',
  variant: 1,
  seed: 7901,
  count: 12,
  target: 'LAYOUT',
  lastPosterId: '',
  lastSet: [],
  lastContactSheet: '',
  currentPick: '',
  locks: {
    palette: false,
    composition: false,
    style: false
  },
  variantRatings: {},
  variantNotes: {},
  contactSheet: {
    cols: 3,
    showLabels: true,
    showRatings: true,
    margin: 8,
    gap: 5
  },
  guides: {
    grid: false,
    axis: false,
    thirds: false,
    diagonal: false,
    safe: false,
    bleed: false
  },
  palettes: {
    POSTERLAD: ['#f24b2f', '#ffd641', '#1476c8', '#101318', '#f5efe1', '#38b56a'],
    BAUHAUS: ['#e53935', '#fdd835', '#1565c0', '#111111', '#f7f1df', '#ffffff'],
    NINETIES: ['#ff3b8f', '#00a6ff', '#ffd500', '#2ed573', '#1b1b1b', '#fff6db'],
    MUSEUM: ['#f6f1e7', '#1b1b1b', '#b5493a', '#2f6f8f', '#d8c7a4', '#6a7f5f'],
    PAPER: ['#f4f1e8', '#cfe2f3', '#c9daf8', '#d9c9a5', '#222222', '#ffffff'],
    MONO: ['#000000', '#ffffff', '#d8d8d8', '#777777', '#222222', '#f4f4f4']
  },
  compositions: ['BAUHAUS_GRID', 'ORBIT', 'STACK', 'DIAGONAL_SPLIT', 'LADDER', 'POSTERLAD'],
  styles: {
    POSTERLAD: {
      density: .46,
      rhythm: 'mixed',
      caption: 'PosterLad-like geometric rhythm'
    },
    BAUHAUS: {
      density: .42,
      rhythm: 'grid'
    },
    MINIMAL: {
      density: .28,
      rhythm: 'quiet'
    },
    BOLD: {
      density: .58,
      rhythm: 'heavy'
    }
  },
  motif: 'CIRCLE_STACK',
  motifs: {
    CIRCLE_STACK: {
      label: 'Circle Stack'
    },
    ARC_WINDOW: {
      label: 'Arc Window'
    },
    BARS: {
      label: 'Rhythm Bars'
    },
    DOT_FIELD: {
      label: 'Dot Field'
    },
    FRAME_CUT: {
      label: 'Frame Cut'
    },
    LADDER_MARK: {
      label: 'Ladder Mark'
    }
  },
  curation: {
    minRating: 4,
    lastCurated: [],
    lastMatrix: '',
    lastDuplicate: '',
    mode: 'RATED',
    notes: ''
  },
  refinement: {
    contrast: 'HIGH',
    edgeMargin: 2,
    normalizeLineweight: true,
    solidFill: true,
    lastReport: ''
  },
  production: {
    packName: 'Poster_PrintPack',
    proofName: 'Poster_ProofSheet',
    minRating: 4,
    includeFavorites: true,
    includeManifest: true,
    pressReady: true,
    labelMode: 'PROOF',
    lastPack: '',
    lastProof: '',
    lastManifest: '',
    currentPreset: 'POSTERLAD_BOLD'
  },
  release: {
    seriesName: 'iCAD Poster Series',
    edition: 'OPEN EDITION',
    galleryName: 'Poster_GallerySheet',
    archiveName: 'Poster_ArchivePack',
    coverName: 'Poster_ArchiveCover',
    catalogId: 'ICAD-' + new Date().toISOString().slice(0, 10).replace(/-/g, ''),
    status: 'DRAFT',
    lastGallery: '',
    lastArchive: '',
    lastManifest: '',
    releaseNotes: ''
  },
  packageIndex: {
    lastHTMLGallery: '',
    lastPackageIndex: '',
    lastPackageJSON: '',
    lastWorkflowQA: '',
    htmlGalleryName: 'index.html',
    readmeName: 'README_iCAD_Package.md',
    manifestName: 'package_manifest.json'
  },
  stylePresets: {
    POSTERLAD_BOLD: {
      label: 'PosterLad Bold',
      style: 'POSTERLAD',
      palette: 'POSTERLAD',
      composition: 'POSTERLAD',
      contrast: 'HIGH',
      density: .48
    },
    BAUHAUS_CLEAN: {
      label: 'Bauhaus Clean',
      style: 'BAUHAUS',
      palette: 'BAUHAUS',
      composition: 'BAUHAUS_GRID',
      contrast: 'HIGH',
      density: .42
    },
    NINETIES_POP: {
      label: 'Nineties Pop',
      style: 'BOLD',
      palette: 'NINETIES',
      composition: 'ORBIT',
      contrast: 'HIGH',
      density: .56
    },
    MUSEUM_SOFT: {
      label: 'Museum Soft',
      style: 'MINIMAL',
      palette: 'MUSEUM',
      composition: 'STACK',
      contrast: 'SOFT',
      density: .32
    },
    PAPER_MINIMAL: {
      label: 'Paper Minimal',
      style: 'MINIMAL',
      palette: 'PAPER',
      composition: 'LADDER',
      contrast: 'SOFT',
      density: .28
    },
    MONO_PROOF: {
      label: 'Mono Proof',
      style: 'MINIMAL',
      palette: 'MONO',
      composition: 'DIAGONAL_SPLIT',
      contrast: 'MONO',
      density: .36
    }
  }
};

const POSTERLAD_IMPORT_JSON_V01 = {
  "metadata": {
    "database": "PosterLad_Grammar_Database",
    "version": "0.1",
    "appendix": "Appendix A",
    "source_style": "PosterLad-like geometric abstract poster grammar",
    "purpose": "Importable style grammar database for generating editable geometric poster compositions",
    "style_identity": {
      "name": "PosterLad-like Geometric Poster",
      "version": "0.1",
      "description": "A geometric poster grammar based on simple geometric forms, vivid palettes, strong figure-ground relationships, playful symbols, and bold abstract composition."
    }
  },
  "principles": {
    "geometry": "simple_geometric_forms",
    "color": "vivid_striking_palette",
    "composition": "bold_clear_structure",
    "meaning": "visual_pleasure_over_literal_message",
    "output": "editable_geometric_poster",
    "core_rules": [
      "Use simple geometric forms as the primary visual language.",
      "Begin with a clear composition category before placing units.",
      "Maintain one dominant visual weight or main shape.",
      "Use vivid colors with controlled black or dark structure.",
      "Use small symbols as counterweights rather than decoration noise.",
      "Allow selective cropping for stronger poster tension.",
      "Keep color count limited and intentional.",
      "Preserve clear figure-ground contrast.",
      "Use repetition, rhythm, and offset to create playful structure.",
      "Avoid texture dependency; geometry and color should carry the style."
    ]
  },
  "composition_categories": [{
      "id": "central_mass",
      "description": "A large circle, ellipse, rectangle, black mass, or combined geometric form anchors the composition.",
      "common_features": [
        "Main shape placed near center or slightly above center.",
        "Main shape occupies a large portion of the canvas.",
        "Secondary units are fewer and used as balance or accents.",
        "Background remains visibly active as breathing space."
      ],
      "parameters": {
        "center_bias": [
          0.45,
          0.55
        ],
        "main_shape_area_ratio": [
          0.35,
          0.6
        ],
        "secondary_units": [
          3,
          8
        ],
        "background_ratio": [
          0.3,
          0.55
        ],
        "black_usage": "medium_to_high",
        "density": "medium"
      }
    },
    {
      "id": "diagonal_motion",
      "description": "Forms move along a diagonal axis using bars, cut blocks, circles, and small accent units.",
      "common_features": [
        "Dominant visual direction between 20 and 45 degrees.",
        "Forms move from lower-left to upper-right or upper-left to lower-right.",
        "Long bars and chamfered blocks create motion.",
        "Small circles and symbols reinforce rhythm."
      ],
      "parameters": {
        "axis_angle": [
          20,
          45
        ],
        "main_axis_weight": [
          0.55,
          0.75
        ],
        "off_axis_units": [
          2,
          6
        ],
        "crop_allowed": true,
        "density": "medium_high"
      }
    },
    {
      "id": "circle_cluster",
      "description": "Large and small circles create rhythm, focus, and visual beats.",
      "common_features": [
        "One to three large circles act as major masses.",
        "Small circles act as rhythm points.",
        "Circles may overlap, touch, or align along an axis.",
        "Often paired with bars or rectangles for contrast."
      ],
      "parameters": {
        "large_circles": [
          1,
          3
        ],
        "small_circles": [
          3,
          12
        ],
        "allow_overlap": true,
        "allow_tangent": true,
        "circle_area_ratio": [
          0.25,
          0.55
        ],
        "density": "medium"
      }
    },
    {
      "id": "rect_stack",
      "description": "Rectangles, bars, and blocks stack horizontally, vertically, or with offset rhythm.",
      "common_features": [
        "Strong rectangular order.",
        "Can feel architectural or rhythmic.",
        "Often contrasted with circular units.",
        "Works well with black structural bars."
      ],
      "parameters": {
        "stack_direction": [
          "vertical",
          "horizontal",
          "mixed"
        ],
        "rect_count": [
          4,
          12
        ],
        "offset_ratio": [
          0.05,
          0.25
        ],
        "black_bar_ratio": [
          0.1,
          0.35
        ],
        "density": "medium_high"
      }
    },
    {
      "id": "frame_within_frame",
      "description": "An outer frame, inner frame, window, or arched frame creates a composition within the composition.",
      "common_features": [
        "Outer margin is visually clear.",
        "Interior space contains denser composition.",
        "Frames may be rectangular, rounded, or arched.",
        "Useful for structured, gallery-like, or architectural layouts."
      ],
      "parameters": {
        "outer_margin_ratio": [
          0.08,
          0.18
        ],
        "inner_frame_area_ratio": [
          0.55,
          0.8
        ],
        "frame_weight": [
          "thin",
          "medium",
          "bold"
        ],
        "inner_density": "medium_high",
        "outer_density": "low"
      }
    },
    {
      "id": "left_right_offset",
      "description": "The main visual mass is shifted left or right, balanced by smaller symbols or counterweight forms.",
      "common_features": [
        "Main shape sits near 35 percent or 65 percent of horizontal position.",
        "Opposite side keeps visible white space.",
        "Small symbols balance main mass.",
        "Creates asymmetry without losing stability."
      ],
      "parameters": {
        "main_x_position": [
          0.32,
          0.68
        ],
        "main_shape_area_ratio": [
          0.3,
          0.55
        ],
        "counterweight_units": [
          2,
          7
        ],
        "white_space_side_ratio": [
          0.25,
          0.45
        ],
        "density": "medium"
      }
    },
    {
      "id": "top_bottom_weight",
      "description": "Visual weight is concentrated near the top or bottom, with the opposite zone left quieter.",
      "common_features": [
        "Top-heavy or bottom-heavy placement.",
        "Empty zone creates tension or floating effect.",
        "Small symbols may appear in the quiet zone.",
        "Useful for minimal but strong posters."
      ],
      "parameters": {
        "weight_zone": [
          "top",
          "bottom"
        ],
        "main_y_position": [
          0.25,
          0.75
        ],
        "main_shape_area_ratio": [
          0.3,
          0.55
        ],
        "empty_zone_ratio": [
          0.25,
          0.5
        ],
        "density": "low_medium"
      }
    },
    {
      "id": "big_block_small_symbol",
      "description": "One large color block dominates the poster while small symbols provide playfulness and counterweight.",
      "common_features": [
        "Large color block occupies a major portion of the canvas.",
        "Small symbols are few but visually sharp.",
        "High contrast between mass and symbols.",
        "Good for bold playful geometric posters."
      ],
      "parameters": {
        "big_block_area_ratio": [
          0.35,
          0.7
        ],
        "symbol_count": [
          3,
          15
        ],
        "symbol_scale_ratio": [
          0.02,
          0.1
        ],
        "contrast": "high",
        "density": "medium"
      }
    },
    {
      "id": "mosaic_grid",
      "description": "The poster is divided into cells, each containing different geometric units.",
      "common_features": [
        "Grid-based composition.",
        "Cells contain circles, semicircles, bars, triangles, checker cells, or arc windows.",
        "High variation within clear structure.",
        "Suitable for generating many variants."
      ],
      "parameters": {
        "grid": [
          [
            4,
            5
          ],
          [
            5,
            7
          ],
          [
            6,
            8
          ],
          [
            8,
            10
          ]
        ],
        "cell_fill_probability": [
          0.55,
          0.85
        ],
        "unit_rotation_options": [
          0,
          90,
          180,
          270
        ],
        "allow_cell_crop": true,
        "density": "high"
      }
    },
    {
      "id": "rhythm_bands",
      "description": "Bars, stripes, waves, and dots create musical or rhythmic movement.",
      "common_features": [
        "Repeated bands or lines establish rhythm.",
        "Black-and-white contrast often appears.",
        "Accent dots behave like beats.",
        "Works horizontally, vertically, diagonally, or as curves."
      ],
      "parameters": {
        "band_count": [
          3,
          12
        ],
        "band_direction": [
          "horizontal",
          "vertical",
          "diagonal",
          "curved"
        ],
        "accent_dots": [
          1,
          5
        ],
        "black_usage": "high",
        "density": "medium_high"
      }
    },
    {
      "id": "organic_burst",
      "description": "Geometric units radiate from an origin like a bouquet, plant, sound wave, or burst.",
      "common_features": [
        "Origin often placed at bottom center or near center.",
        "Capsules, ellipses, arcs, dots, and short bars radiate outward.",
        "Still geometric rather than illustrative.",
        "Creates organic movement with controlled geometry."
      ],
      "parameters": {
        "origin_position": [
          "bottom_center",
          "center",
          "lower_left",
          "lower_right"
        ],
        "branch_count": [
          4,
          12
        ],
        "unit_types": [
          "ellipse",
          "capsule",
          "circle",
          "thick_bar",
          "arc_window"
        ],
        "spread_angle": [
          60,
          160
        ],
        "density": "medium"
      }
    },
    {
      "id": "urban_structure",
      "description": "Rectangular grids, windows, columns, stair shapes, and chamfered blocks create architectural rhythm.",
      "common_features": [
        "Strong vertical or horizontal structure.",
        "Window-like units and stacked blocks appear.",
        "Accent colors are controlled.",
        "Dark structure creates architectural weight."
      ],
      "parameters": {
        "grid_bias": "architectural",
        "vertical_weight": [
          0.45,
          0.75
        ],
        "rect_count": [
          6,
          18
        ],
        "window_units": [
          3,
          12
        ],
        "accent_color_ratio": [
          0.08,
          0.22
        ],
        "density": "medium_high"
      }
    }
  ],
  "unit_categories": [{
      "id": "circle",
      "geometry": "circle",
      "roles": [
        "main_shape",
        "accent",
        "rhythm_dot"
      ],
      "scale": [
        "small",
        "medium",
        "large"
      ],
      "rotation": false,
      "crop_allowed": true
    },
    {
      "id": "half_circle",
      "geometry": "semicircle",
      "roles": [
        "cell_unit",
        "window",
        "directional_shape"
      ],
      "scale": [
        "small",
        "medium",
        "large"
      ],
      "rotation": [
        0,
        90,
        180,
        270
      ],
      "crop_allowed": true
    },
    {
      "id": "quarter_circle",
      "geometry": "quarter_circle",
      "roles": [
        "corner_unit",
        "mosaic_unit",
        "flow_connector"
      ],
      "scale": [
        "small",
        "medium"
      ],
      "rotation": [
        0,
        90,
        180,
        270
      ],
      "crop_allowed": true
    },
    {
      "id": "arc_window",
      "geometry": "rect_plus_semicircle",
      "roles": [
        "architecture",
        "frame",
        "motif"
      ],
      "scale": [
        "medium",
        "large"
      ],
      "rotation": [
        0,
        180
      ],
      "crop_allowed": false
    },
    {
      "id": "rectangle_block",
      "geometry": "rectangle",
      "roles": [
        "mass",
        "background_block",
        "stack"
      ],
      "scale": [
        "small",
        "medium",
        "large"
      ],
      "rotation": [
        0,
        90
      ],
      "crop_allowed": true,
      "aspect_ratio": [
        0.25,
        4.0
      ]
    },
    {
      "id": "thick_bar",
      "geometry": "line_with_weight",
      "roles": [
        "rhythm",
        "divider",
        "direction"
      ],
      "scale": [
        "small",
        "medium",
        "large"
      ],
      "rotation": [
        0,
        90,
        15,
        30,
        45,
        -15,
        -30,
        -45
      ],
      "crop_allowed": true,
      "stroke_weight_ratio": [
        0.01,
        0.08
      ]
    },
    {
      "id": "dot_array",
      "geometry": "repeated_circles",
      "roles": [
        "texture",
        "rhythm",
        "counterweight"
      ],
      "scale": [
        "small",
        "medium"
      ],
      "rotation": false,
      "crop_allowed": false,
      "dot_count": [
        4,
        36
      ],
      "grid_mode": [
        "linear",
        "matrix",
        "scattered"
      ]
    },
    {
      "id": "stair_shape",
      "geometry": "stepped_polygon",
      "roles": [
        "urban",
        "rhythm",
        "edge_shape"
      ],
      "scale": [
        "small",
        "medium",
        "large"
      ],
      "rotation": [
        0,
        90,
        180,
        270
      ],
      "crop_allowed": true,
      "steps": [
        2,
        6
      ]
    },
    {
      "id": "chamfer_block",
      "geometry": "rect_with_cut_corner",
      "roles": [
        "mass",
        "directional_block",
        "urban"
      ],
      "scale": [
        "medium",
        "large"
      ],
      "rotation": [
        0,
        90,
        180,
        270
      ],
      "crop_allowed": true,
      "cut_ratio": [
        0.1,
        0.35
      ]
    },
    {
      "id": "concentric_circle",
      "geometry": "nested_circles",
      "roles": [
        "target",
        "focus",
        "music_rhythm"
      ],
      "scale": [
        "medium",
        "large"
      ],
      "rotation": false,
      "crop_allowed": true,
      "ring_count": [
        2,
        5
      ],
      "stroke_or_fill": [
        "stroke",
        "alternating_fill"
      ]
    },
    {
      "id": "triangle",
      "geometry": "triangle",
      "roles": [
        "direction",
        "mosaic_unit",
        "accent"
      ],
      "scale": [
        "small",
        "medium"
      ],
      "rotation": [
        0,
        90,
        180,
        270
      ],
      "crop_allowed": true
    },
    {
      "id": "capsule",
      "geometry": "rounded_rectangle",
      "roles": [
        "organic",
        "stack",
        "soft_block"
      ],
      "scale": [
        "small",
        "medium",
        "large"
      ],
      "rotation": [
        0,
        90,
        15,
        -15,
        30,
        -30
      ],
      "crop_allowed": true,
      "aspect_ratio": [
        1.5,
        5.0
      ]
    },
    {
      "id": "checker_cell",
      "geometry": "subdivided_square",
      "roles": [
        "mosaic",
        "pattern",
        "density"
      ],
      "scale": [
        "small",
        "medium"
      ],
      "rotation": [
        0,
        90,
        180,
        270
      ],
      "crop_allowed": false,
      "subdivision": [
        [
          2,
          2
        ],
        [
          3,
          3
        ],
        [
          4,
          4
        ]
      ],
      "color_mode": [
        "two_color",
        "multi_color"
      ]
    },
    {
      "id": "starburst",
      "geometry": "radial_lines_or_polygon",
      "roles": [
        "symbol",
        "accent",
        "energy"
      ],
      "scale": [
        "small",
        "medium"
      ],
      "rotation": [
        0,
        90,
        180,
        270
      ],
      "crop_allowed": false,
      "ray_count": [
        4,
        12
      ]
    },
    {
      "id": "wave_ribbon",
      "geometry": "sine_polyline_or_thick_path",
      "roles": [
        "flow",
        "music",
        "motion"
      ],
      "scale": [
        "medium",
        "large"
      ],
      "rotation": [
        0,
        90,
        15,
        -15
      ],
      "crop_allowed": true,
      "wave_count": [
        1,
        5
      ],
      "amplitude_ratio": [
        0.05,
        0.25
      ]
    }
  ],
  "palette_presets": [{
      "id": "POSTERLAD_BOLD",
      "background": "#F5EFE1",
      "colors": [
        "#101318",
        "#F24B2F",
        "#FFD641",
        "#1476C8",
        "#38B56A",
        "#F58AB8"
      ],
      "roles": {
        "background": "#F5EFE1",
        "structure": "#101318",
        "main": "#F24B2F",
        "secondary": "#1476C8",
        "accent": [
          "#FFD641",
          "#38B56A",
          "#F58AB8"
        ]
      },
      "black_ratio": [
        0.08,
        0.25
      ],
      "high_chroma_ratio": [
        0.35,
        0.6
      ]
    },
    {
      "id": "BAUHAUS_CLEAN",
      "background": "#F7F1DF",
      "colors": [
        "#111111",
        "#E53935",
        "#FDD835",
        "#1565C0",
        "#FFFFFF"
      ],
      "roles": {
        "background": "#F7F1DF",
        "structure": "#111111",
        "main": "#E53935",
        "secondary": "#1565C0",
        "accent": "#FDD835"
      },
      "black_ratio": [
        0.1,
        0.3
      ],
      "high_chroma_ratio": [
        0.3,
        0.55
      ]
    },
    {
      "id": "NINETIES_POP",
      "background": "#FFF6DB",
      "colors": [
        "#1B1B1B",
        "#FF3B8F",
        "#00A6FF",
        "#FFD500",
        "#2ED573",
        "#FF7A00"
      ],
      "roles": {
        "background": "#FFF6DB",
        "structure": "#1B1B1B",
        "main": "#FF3B8F",
        "secondary": "#00A6FF",
        "accent": [
          "#FFD500",
          "#2ED573",
          "#FF7A00"
        ]
      },
      "black_ratio": [
        0.05,
        0.18
      ],
      "high_chroma_ratio": [
        0.4,
        0.7
      ]
    },
    {
      "id": "MONO_ORANGE_ACCENT",
      "background": "#F4F1E8",
      "colors": [
        "#000000",
        "#FFFFFF",
        "#D8D8D8",
        "#F05A28"
      ],
      "roles": {
        "background": "#F4F1E8",
        "structure": "#000000",
        "main": "#000000",
        "secondary": "#FFFFFF",
        "accent": "#F05A28"
      },
      "black_ratio": [
        0.2,
        0.45
      ],
      "high_chroma_ratio": [
        0.03,
        0.12
      ]
    },
    {
      "id": "MUSEUM_SOFT",
      "background": "#F6F1E7",
      "colors": [
        "#1B1B1B",
        "#B5493A",
        "#2F6F8F",
        "#D8C7A4",
        "#6A7F5F"
      ],
      "roles": {
        "background": "#F6F1E7",
        "structure": "#1B1B1B",
        "main": "#B5493A",
        "secondary": "#2F6F8F",
        "accent": [
          "#D8C7A4",
          "#6A7F5F"
        ]
      },
      "black_ratio": [
        0.08,
        0.2
      ],
      "high_chroma_ratio": [
        0.15,
        0.35
      ]
    },
    {
      "id": "URBAN_STRUCTURE",
      "background": "#EFE7D8",
      "colors": [
        "#1A1A1A",
        "#C33A2B",
        "#2E6EA6",
        "#D6B23F",
        "#7D8B7A",
        "#C97A5D"
      ],
      "roles": {
        "background": "#EFE7D8",
        "structure": "#1A1A1A",
        "main": "#C33A2B",
        "secondary": "#2E6EA6",
        "accent": [
          "#D6B23F",
          "#7D8B7A",
          "#C97A5D"
        ]
      },
      "black_ratio": [
        0.12,
        0.32
      ],
      "high_chroma_ratio": [
        0.2,
        0.45
      ]
    }
  ],
  "layout_parameters": {
    "white_space": {
      "minimal_dense": [
        0.18,
        0.3
      ],
      "balanced": [
        0.3,
        0.48
      ],
      "quiet_minimal": [
        0.48,
        0.68
      ]
    },
    "main_shape_area_ratio": {
      "small_focus": [
        0.18,
        0.3
      ],
      "standard_focus": [
        0.3,
        0.5
      ],
      "dominant_focus": [
        0.5,
        0.7
      ]
    },
    "visual_center_positions": {
      "true_center": [
        0.5,
        0.5
      ],
      "upper_center": [
        0.5,
        0.38
      ],
      "lower_center": [
        0.5,
        0.64
      ],
      "left_offset": [
        0.36,
        0.5
      ],
      "right_offset": [
        0.64,
        0.5
      ],
      "diagonal_low_high": [
        [
          0.3,
          0.7
        ],
        [
          0.7,
          0.3
        ]
      ],
      "diagonal_high_low": [
        [
          0.3,
          0.3
        ],
        [
          0.7,
          0.7
        ]
      ]
    },
    "density_levels": {
      "low": {
        "unit_count": [
          3,
          8
        ],
        "overlap": "low",
        "recommended_for": [
          "minimalist",
          "central_mass",
          "top_bottom_weight"
        ]
      },
      "medium": {
        "unit_count": [
          8,
          18
        ],
        "overlap": "medium",
        "recommended_for": [
          "circle_cluster",
          "organic_burst",
          "big_block_small_symbol"
        ]
      },
      "high": {
        "unit_count": [
          18,
          60
        ],
        "overlap": "controlled",
        "recommended_for": [
          "mosaic_grid",
          "urban_structure",
          "rhythm_bands"
        ]
      }
    },
    "small_symbol_positions": {
      "corner_accent": [
        [
          0.12,
          0.12
        ],
        [
          0.88,
          0.12
        ],
        [
          0.12,
          0.88
        ],
        [
          0.88,
          0.88
        ]
      ],
      "edge_rhythm": [
        "top_edge",
        "bottom_edge",
        "left_edge",
        "right_edge"
      ],
      "near_main_shape": "within_0.1_to_0.25_canvas_distance",
      "counterweight_zone": "opposite_side_of_main_mass",
      "metadata_zone": [
        "bottom_left",
        "bottom_center",
        "bottom_right"
      ]
    },
    "color_ratios": {
      "background": [
        0.3,
        0.55
      ],
      "main_color": [
        0.2,
        0.4
      ],
      "secondary_color": [
        0.12,
        0.28
      ],
      "accent_colors": [
        0.05,
        0.18
      ],
      "black_or_dark": [
        0.05,
        0.25
      ]
    },
    "black_usage_rules": {
      "low": {
        "ratio": [
          0.03,
          0.08
        ],
        "use": [
          "small_symbols",
          "thin_lines",
          "metadata"
        ]
      },
      "medium": {
        "ratio": [
          0.08,
          0.18
        ],
        "use": [
          "bars",
          "outline",
          "counterweight"
        ]
      },
      "high": {
        "ratio": [
          0.18,
          0.35
        ],
        "use": [
          "main_mass",
          "rhythm_bands",
          "strong_contrast"
        ]
      }
    },
    "high_chroma_rules": {
      "recommended_total_ratio": [
        0.3,
        0.6
      ],
      "single_accent_ratio": [
        0.03,
        0.12
      ],
      "max_dominant_colors": 3,
      "max_total_colors": 6
    }
  },
  "composition_presets": [{
      "id": "POSTERLAD_CENTER_BOLD",
      "composition": "central_mass",
      "palette": "POSTERLAD_BOLD",
      "main_units": [
        "circle",
        "rectangle_block",
        "ellipse"
      ],
      "secondary_units": [
        "dot_array",
        "thick_bar",
        "starburst"
      ],
      "main_shape_area_ratio": [
        0.38,
        0.58
      ],
      "white_space_ratio": [
        0.28,
        0.45
      ],
      "black_ratio": [
        0.08,
        0.22
      ],
      "density": "medium",
      "visual_center": [
        0.5,
        0.48
      ]
    },
    {
      "id": "POSTERLAD_MOSAIC_GRID",
      "composition": "mosaic_grid",
      "palette": "NINETIES_POP",
      "main_units": [
        "circle",
        "half_circle",
        "quarter_circle",
        "rectangle_block",
        "checker_cell",
        "triangle",
        "arc_window"
      ],
      "secondary_units": [
        "dot_array",
        "starburst",
        "thick_bar"
      ],
      "grid_options": [
        [
          4,
          5
        ],
        [
          5,
          7
        ],
        [
          6,
          8
        ]
      ],
      "cell_fill_probability": [
        0.6,
        0.82
      ],
      "rotation_options": [
        0,
        90,
        180,
        270
      ],
      "white_space_ratio": [
        0.18,
        0.35
      ],
      "density": "high",
      "visual_center": [
        0.5,
        0.5
      ]
    },
    {
      "id": "POSTERLAD_DIAGONAL_POP",
      "composition": "diagonal_motion",
      "palette": "POSTERLAD_BOLD",
      "main_units": [
        "thick_bar",
        "chamfer_block",
        "circle"
      ],
      "secondary_units": [
        "dot_array",
        "triangle",
        "starburst"
      ],
      "axis_angle": [
        25,
        40
      ],
      "main_axis_weight": [
        0.55,
        0.75
      ],
      "crop_allowed": true,
      "white_space_ratio": [
        0.24,
        0.42
      ],
      "density": "medium_high",
      "visual_center": [
        0.52,
        0.48
      ]
    },
    {
      "id": "MONO_RHYTHM_ORANGE",
      "composition": "rhythm_bands",
      "palette": "MONO_ORANGE_ACCENT",
      "main_units": [
        "thick_bar",
        "wave_ribbon",
        "concentric_circle"
      ],
      "secondary_units": [
        "circle",
        "dot_array"
      ],
      "band_count": [
        4,
        10
      ],
      "accent_dots": [
        1,
        4
      ],
      "black_ratio": [
        0.25,
        0.45
      ],
      "accent_ratio": [
        0.03,
        0.1
      ],
      "white_space_ratio": [
        0.22,
        0.42
      ],
      "density": "medium_high",
      "visual_center": [
        0.5,
        0.5
      ]
    },
    {
      "id": "ORGANIC_GEOMETRY_BURST",
      "composition": "organic_burst",
      "palette": "MUSEUM_SOFT",
      "main_units": [
        "capsule",
        "ellipse",
        "circle"
      ],
      "secondary_units": [
        "thick_bar",
        "dot_array",
        "arc_window"
      ],
      "origin_position": "bottom_center",
      "spread_angle": [
        80,
        150
      ],
      "branch_count": [
        5,
        12
      ],
      "white_space_ratio": [
        0.32,
        0.52
      ],
      "density": "medium",
      "visual_center": [
        0.5,
        0.58
      ]
    },
    {
      "id": "URBAN_RECT_STRUCTURE",
      "composition": "urban_structure",
      "palette": "URBAN_STRUCTURE",
      "main_units": [
        "rectangle_block",
        "arc_window",
        "stair_shape",
        "chamfer_block"
      ],
      "secondary_units": [
        "circle",
        "thick_bar",
        "dot_array"
      ],
      "vertical_weight": [
        0.45,
        0.75
      ],
      "rect_count": [
        8,
        18
      ],
      "accent_ratio": [
        0.08,
        0.22
      ],
      "white_space_ratio": [
        0.22,
        0.42
      ],
      "density": "medium_high",
      "visual_center": [
        0.5,
        0.52
      ]
    },
    {
      "id": "MINIMAL_OFFSET_SYMBOL",
      "composition": "left_right_offset",
      "palette": "MUSEUM_SOFT",
      "main_units": [
        "circle",
        "ellipse",
        "rectangle_block"
      ],
      "secondary_units": [
        "circle",
        "starburst",
        "thick_bar"
      ],
      "main_x_position": [
        0.34,
        0.66
      ],
      "main_shape_area_ratio": [
        0.28,
        0.48
      ],
      "symbol_count": [
        2,
        6
      ],
      "white_space_ratio": [
        0.45,
        0.68
      ],
      "density": "low",
      "visual_center": [
        0.42,
        0.5
      ]
    }
  ],
  "motif_presets": [{
      "id": "CIRCLE_STACK",
      "units": [
        "circle",
        "circle",
        "circle"
      ],
      "arrangement": "vertical_overlap",
      "scale_sequence": [
        1.0,
        0.72,
        0.48
      ],
      "overlap_ratio": [
        0.1,
        0.35
      ],
      "color_mode": "alternating_palette",
      "roles": [
        "main_shape",
        "side_weight"
      ]
    },
    {
      "id": "ARC_WINDOW",
      "units": [
        "rectangle_block",
        "half_circle"
      ],
      "arrangement": "semicircle_on_rect",
      "scale_sequence": [
        1.0,
        1.0
      ],
      "color_mode": "single_or_two_color",
      "roles": [
        "urban",
        "frame",
        "architecture"
      ]
    },
    {
      "id": "RHYTHM_BARS",
      "units": [
        "thick_bar"
      ],
      "repeat": [
        3,
        9
      ],
      "arrangement": "parallel_or_offset",
      "spacing_ratio": [
        0.05,
        0.18
      ],
      "rotation": [
        0,
        90,
        15,
        -15,
        30,
        -30
      ],
      "scale_sequence": [
        1.0,
        1.0,
        1.0
      ],
      "color_mode": "black_or_palette_sequence",
      "roles": [
        "rhythm",
        "structure",
        "music"
      ]
    },
    {
      "id": "DOT_FIELD",
      "units": [
        "circle"
      ],
      "repeat": [
        6,
        36
      ],
      "arrangement": "grid_or_scattered_or_edge_line",
      "scale_sequence": [
        0.5,
        1.4
      ],
      "color_mode": "single_accent_or_multi",
      "roles": [
        "texture",
        "counterweight",
        "light_density"
      ]
    },
    {
      "id": "FRAME_CUT",
      "units": [
        "rectangle_block",
        "chamfer_block"
      ],
      "arrangement": "outer_frame_inner_cut",
      "frame_ratio": [
        0.08,
        0.18
      ],
      "scale_sequence": [
        1.0,
        0.72
      ],
      "color_mode": "dark_frame_or_color_frame",
      "roles": [
        "frame",
        "poster_boundary",
        "focus"
      ]
    },
    {
      "id": "LADDER_MARK",
      "units": [
        "rectangle_block",
        "thick_bar"
      ],
      "repeat": [
        3,
        8
      ],
      "arrangement": "stepped_vertical",
      "step_offset_ratio": [
        0.08,
        0.2
      ],
      "scale_sequence": [
        1.0,
        0.92,
        0.84
      ],
      "color_mode": "single_dark_or_palette",
      "roles": [
        "urban",
        "rhythm",
        "edge_weight"
      ]
    },
    {
      "id": "TARGET_DOT",
      "units": [
        "concentric_circle",
        "circle"
      ],
      "arrangement": "centered",
      "ring_count": [
        2,
        5
      ],
      "scale_sequence": [
        1.0,
        0.65
      ],
      "color_mode": "alternating_black_palette",
      "roles": [
        "focus",
        "symbol",
        "music_accent"
      ]
    },
    {
      "id": "CAPSULE_BURST",
      "units": [
        "capsule",
        "ellipse",
        "circle"
      ],
      "repeat": [
        5,
        14
      ],
      "arrangement": "radial_from_origin",
      "spread_angle": [
        70,
        160
      ],
      "scale_sequence": [
        1.0,
        0.85,
        0.6
      ],
      "color_mode": "multi_palette",
      "roles": [
        "organic",
        "playful",
        "growth"
      ]
    }
  ],
  "generation_rules": [{
      "id": "start_with_composition",
      "description": "Select a composition category before selecting motif or unit placement."
    },
    {
      "id": "limit_color_count",
      "description": "Use three to six active colors, excluding the background."
    },
    {
      "id": "maintain_one_main_weight",
      "description": "Keep one clear visual mass or focus area instead of evenly distributing all objects."
    },
    {
      "id": "use_black_as_structure",
      "description": "Use black or dark colors for structure, rhythm, contrast, or counterweight."
    },
    {
      "id": "use_small_symbols_as_counterweight",
      "description": "Use small circles, starbursts, dots, and short bars to balance main mass rather than as random decoration."
    },
    {
      "id": "allow_crop_for_boldness",
      "description": "Permit large shapes to crop against the canvas edge when the composition requires tension."
    },
    {
      "id": "avoid_texture_dependency",
      "description": "Rely on geometry, color, and composition instead of paper texture or surface effects."
    },
    {
      "id": "preserve_geometric_editability",
      "description": "Keep output as editable geometric objects."
    }
  ],
  "qa_metrics": {
    "balance_score": {
      "inputs": [
        "main_shape_position",
        "black_mass",
        "symbol_counterweight"
      ],
      "target": [
        0.45,
        0.65
      ]
    },
    "color_score": {
      "inputs": [
        "color_count",
        "high_chroma_ratio",
        "black_ratio"
      ],
      "target": "3_to_6_colors_with_controlled_black"
    },
    "density_score": {
      "inputs": [
        "unit_count",
        "overlap_count",
        "white_space_ratio"
      ],
      "target": "clear_main_shape_plus_controlled_rhythm"
    },
    "posterlad_likeness_score": {
      "inputs": [
        "simple_geometry",
        "bold_palette",
        "clear_composition",
        "playful_symbol_use",
        "strong_figure_ground"
      ],
      "target": "geometric_visual_pleasure"
    }
  }
};

export {
  $,
  HISTORY_LIMIT,
  POSTERLAD_IMPORT_JSON_V01,
  app,
  autosaveKey,
  bitmapFile,
  cadFile,
  canvas,
  cmdInput,
  coord,
  ctx,
  cx,
  cy,
  dpr,
  draftingAppSettings,
  dxfFile,
  geometryTolerance,
  hist,
  historyDirtySnapshot,
  historyPrepare,
  historyRestoreDirtySnapshot,
  historyRollback,
  hitAll,
  hoverglow,
  icadStorage,
  icadStorageGet,
  icadStorageRemove,
  icadStorageSet,
  menuPopup,
  mouse,
  note,
  osnapPanel,
  paperSizes,
  pick,
  recipeFile,
  rememberSelection,
  selbox,
  selectLastObject,
  selectPreviousSet,
  snaplabel,
  snapmark,
  storageKeys,
  svgFile,
  tip,
  trackx,
  tracky,
  ucs,
  wrap,
  yuanOsnapPreset
};
