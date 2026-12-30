// Option handling shared by every entry point: validation, defaults, presets
// and the encoding of an option set into the engine's `f64` options block
// (layout: `crate/src/ffi.rs`, module `opt`).

/** Version of the wasm ABI this JavaScript speaks. */
export const ABI_VERSION = 1;

/** Largest accepted image: 16,777,216 pixels and 32,768 pixels per side. */
export const MAX_PIXELS = 1 << 24;
export const MAX_SIDE = 32768;

export const DEFAULT_OPTIONS = Object.freeze({
  clustering: 'color',
  hierarchical: 'stacked',
  mode: 'spline',
  filterSpeckle: 4,
  colorPrecision: 6,
  layerDifference: 16,
  cornerThreshold: 60,
  lengthThreshold: 4,
  maxIterations: 10,
  spliceThreshold: 45,
  simplify: 0,
  pathPrecision: 2,
  palette: Object.freeze([]),
  maxColors: 0,
  optimize: 1,
  binaryThreshold: 128,
  adaptive: false,
  adaptiveWindow: 0,
  adaptiveT: 15,
  watershedDetail: 128,
  alpha: 'auto',
  alphaThreshold: 0,
  xmlHeader: true,
  viewBox: true,
  dimensions: true,
});

/** Named starting points, applied before the explicit options. */
export const PRESETS = Object.freeze({
  bw: Object.freeze({ clustering: 'binary' }),
  poster: Object.freeze({ colorPrecision: 8 }),
  photo: Object.freeze({ filterSpeckle: 10, colorPrecision: 8, layerDifference: 48, cornerThreshold: 180 }),
});

const CLUSTERING = { color: 0, 'color-cluster': 0, binary: 1, bw: 1, watershed: 2 };
const HIERARCHICAL = { stacked: 0, cutout: 1 };
const MODE = { pixel: 0, none: 0, polygon: 1, spline: 2 };
const ALPHA = { auto: 0, legacy: 1, ignore: 2 };
const CLUSTERING_NAMES = ['color', 'binary', 'watershed'];
const MODE_NAMES = ['pixel', 'polygon', 'spline'];

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function fail(name, value, expected) {
  let shown;
  try { shown = typeof value === 'string' ? JSON.stringify(value) : String(value); } catch { shown = typeof value; }
  throw new TypeError(`@pixagram/vtracer: option "${name}" must be ${expected} (got ${shown})`);
}

function pick(name, value, table) {
  if (typeof value !== 'string' || !own(table, value)) {
    fail(name, value, `one of ${Object.keys(table).map((k) => `"${k}"`).join(', ')}`);
  }
  return table[value];
}

function num(name, value, lo, hi, integer) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < lo || value > hi || (integer && !Number.isInteger(value))) {
    fail(name, value, `${integer ? 'an integer' : 'a number'} from ${lo} to ${hi}`);
  }
  return value;
}

function bool(name, value) {
  if (typeof value !== 'boolean') fail(name, value, 'a boolean');
  return value;
}

/** `'#rrggbb'`, `'#rgb'`, `[r, g, b]` or `0xRRGGBB` → `0xRRGGBB`. */
export function parseColor(c) {
  if (typeof c === 'number' && Number.isInteger(c) && c >= 0 && c <= 0xffffff) return c;
  if (typeof c === 'string') {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
    if (m) {
      const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
      return parseInt(h, 16);
    }
  } else if (c && typeof c === 'object' && c.length === 3) {
    const [r, g, b] = c;
    if ([r, g, b].every((v) => Number.isInteger(v) && v >= 0 && v <= 255)) return (r << 16) | (g << 8) | b;
  }
  fail('palette', c, 'a list of "#rrggbb" strings, [r, g, b] triples or 0xRRGGBB numbers');
}

/**
 * Validate an option bag and fill in presets and defaults. Unknown keys are
 * rejected, so a typo never silently falls back to a default.
 */
export function resolveOptions(options) {
  if (options == null) options = {};
  if (typeof options !== 'object') fail('options', options, 'an object');
  let merged = { ...DEFAULT_OPTIONS };
  if (options.preset != null) {
    if (typeof options.preset !== 'string' || !own(PRESETS, options.preset)) {
      fail('preset', options.preset, 'one of "bw", "poster", "photo"');
    }
    merged = { ...merged, ...PRESETS[options.preset] };
  }
  for (const key of Object.keys(options)) {
    if (key === 'preset' || options[key] === undefined) continue;
    if (!own(DEFAULT_OPTIONS, key)) {
      throw new TypeError(`@pixagram/vtracer: unknown option "${key}"`);
    }
    merged[key] = options[key];
  }
  const o = merged;
  const palette = Array.from(o.palette ?? [], parseColor);
  if (palette.length > 65536) fail('palette', `${palette.length} colours`, 'at most 65536 colours');
  return {
    clustering: CLUSTERING_NAMES[pick('clustering', o.clustering, CLUSTERING)],
    hierarchical: pick('hierarchical', o.hierarchical, HIERARCHICAL) === 1 ? 'cutout' : 'stacked',
    mode: MODE_NAMES[pick('mode', o.mode, MODE)],
    filterSpeckle: num('filterSpeckle', o.filterSpeckle, 0, 4096, true),
    colorPrecision: num('colorPrecision', o.colorPrecision, 1, 8, true),
    layerDifference: num('layerDifference', o.layerDifference, 0, 765, true),
    cornerThreshold: num('cornerThreshold', o.cornerThreshold, 0, 180, false),
    lengthThreshold: num('lengthThreshold', o.lengthThreshold, 0, 1e6, false),
    maxIterations: num('maxIterations', o.maxIterations, 0, 64, true),
    spliceThreshold: num('spliceThreshold', o.spliceThreshold, 0, 180, false),
    simplify: o.simplify === false || o.simplify === null ? 0 : num('simplify', o.simplify, 0, 1e6, false),
    pathPrecision: num('pathPrecision', o.pathPrecision, 0, 8, true),
    palette,
    maxColors: o.maxColors === null ? 0 : num('maxColors', o.maxColors, 0, 1 << 24, true),
    optimize: num('optimize', o.optimize, 0, 2, true),
    binaryThreshold: num('binaryThreshold', o.binaryThreshold, 0, 255, true),
    adaptive: bool('adaptive', o.adaptive),
    adaptiveWindow: num('adaptiveWindow', o.adaptiveWindow, 0, 1 << 20, true),
    adaptiveT: num('adaptiveT', o.adaptiveT, -1e6, 1e6, false),
    watershedDetail: num('watershedDetail', o.watershedDetail, 0, 1 << 20, true),
    alpha: ['auto', 'legacy', 'ignore'][pick('alpha', o.alpha, ALPHA)],
    alphaThreshold: num('alphaThreshold', o.alphaThreshold, 0, 255, true),
    xmlHeader: bool('xmlHeader', o.xmlHeader),
    viewBox: bool('viewBox', o.viewBox),
    dimensions: bool('dimensions', o.dimensions),
  };
}

/** Encode resolved options as the engine's options block. */
export function encodeOptions(o) {
  const w = new Float64Array(24 + o.palette.length);
  w[0] = ABI_VERSION;
  w[1] = CLUSTERING[o.clustering];
  w[2] = HIERARCHICAL[o.hierarchical];
  w[3] = MODE[o.mode];
  w[4] = o.filterSpeckle;
  w[5] = o.colorPrecision;
  w[6] = o.layerDifference;
  w[7] = o.cornerThreshold;
  w[8] = o.lengthThreshold;
  w[9] = o.maxIterations;
  w[10] = o.spliceThreshold;
  w[11] = o.simplify;
  w[12] = o.pathPrecision;
  w[13] = o.maxColors;
  w[14] = o.optimize;
  w[15] = o.binaryThreshold;
  w[16] = o.adaptive ? 1 : 0;
  w[17] = o.adaptiveWindow;
  w[18] = o.adaptiveT;
  w[19] = o.watershedDetail;
  w[20] = ALPHA[o.alpha];
  w[21] = o.alphaThreshold;
  w[22] = (o.xmlHeader ? 1 : 0) | (o.viewBox ? 2 : 0) | (o.dimensions ? 4 : 0);
  w[23] = o.palette.length;
  w.set(o.palette, 24);
  return w;
}

/** Validate and encode in one step. */
export function optionWords(options) {
  return encodeOptions(resolveOptions(options));
}
