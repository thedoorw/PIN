// 026-01 A1 text/dim styles, text drawing, associative dims, DXF style/entity IO.
// Split from 026-a1-text-annotation.js (statements 1-82 of A1 IIFE, order preserved).
import {
  __iCADDrawSnapshot,
  __iCADRegisterDrawModule,
  activeEditObjects,
  arcData,
  arrowHead,
  cloneObj,
  ctx,
  dist,
  dxfNum,
  dxfPairs,
  ensureObjectLayer,
  geometryTolerance,
  historyPrepare,
  historyRollback,
  hit,
  layerRecord,
  log,
  normalizeColor,
  objectColor,
  perpUnit,
  scr,
  showHelpPanel
} from '../platform/core/core.js';
import {
  G,
  R,
  S
} from '../platform/core/state.js';
import {
  AX
} from './026-00-context.js';

export const A1_VERSION = 'iCAD 3.1 A1 Text & Annotation Styles';
export const a1 = {
  version: A1_VERSION,
  stats: {
    styleChanges: 0,
    textEdits: 0,
    dimEdits: 0,
    associations: 0,
    dxfStyleImports: 0
  },
  lastSync: 0
};
export const a1Clone = v => cloneObj(v);
export const a1Num = (v, d, min = -Infinity, max = Infinity) => {
  v = Number(v);
  return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d
};
const a1Name = v => String(v || '').trim();
const a1Font = v => a1Name(v || 'Arial').replace(/_/g, ' ');
const a1Align = v => {
  const x = String(v || 'left').toLowerCase();
  return ['left', 'center', 'right'].includes(x) ? x : 'left'
};
const a1Editable = o => {
  if (!o) return false;
  const l = layerRecord(ensureObjectLayer(o));
  return !R.isObjectLocked(o) && !l?.frozen && l?.visible !== false
};

function a1NormalizeTextStyle(s, name = 'Standard') {
  s = s || {};
  const rawSize = Number(s.size),
    fallbackHeight = Math.max(.1, Number(S.state.textSize) || 22),
    legacy = Number.isFinite(rawSize) && rawSize > 0 ? a1Num(rawSize, fallbackHeight, .1, 500) : fallbackHeight,
    height = s.height != null ? a1Num(s.height, 0, 0, 500) : (name === 'Standard' ? 0 : a1Num(s.size, 0, 0, 500)),
    lastHeight = a1Num(s.lastHeight ?? legacy, fallbackHeight, .1, 500);
  return {
    name: a1Name(s.name || name) || name,
    font: a1Font(s.font || 'Arial'),
    height,
    size: height > 0 ? height : lastHeight,
    lastHeight,
    widthFactor: a1Num(s.widthFactor, 1, .1, 10),
    oblique: a1Num(s.oblique, 0, -85, 85),
    align: a1Align(s.align),
    lineSpacing: a1Num(s.lineSpacing, 1.25, .5, 4),
    mtextWidth: a1Num(s.mtextWidth, 0, 0, 100000)
  }
}
export function a1NormalizeDimStyle(s, name = 'Standard') {
  s = s || {};
  const textSize = a1Num(s.textSize ?? s.size, 22, .1, 500);
  return {
    name: a1Name(s.name || name) || name,
    precision: Math.round(a1Num(s.precision, 2, 0, 6)),
    textSize,
    arrowSize: a1Num(s.arrowSize, 6, .1, 200),
    color: normalizeColor(s.color) || 'BYLAYER',
    scale: a1Num(s.scale, 1, .01, 1000),
    prefix: String(s.prefix ?? ''),
    suffix: String(s.suffix ?? ''),
    textGap: a1Num(s.textGap, 2, 0, 100),
    baselineSpacing: a1Num(s.baselineSpacing, Math.max(textSize * 1.5, 3.75), 0, 100000),
    extOffset: a1Num(s.extOffset, Math.max(textSize * .08, .625), 0, 100000),
    extExtend: a1Num(s.extExtend, Math.max(textSize * .12, 1.25), 0, 100000),
    font: a1Font(s.font || S.state.textFont || 'Arial'),
    suppressTrailingZeros: s.suppressTrailingZeros !== false
  }
}
export function a1NormalizeStyles() {
  S.textStyles = S.textStyles && S.textStyles.items ? S.textStyles : {
    current: 'Standard',
    items: {}
  };
  S.dimStyles = S.dimStyles && S.dimStyles.items ? S.dimStyles : {
    current: 'Standard',
    items: {}
  };
  const nt = {};
  for (const [k, v] of Object.entries(S.textStyles.items || {})) nt[k] = a1NormalizeTextStyle(v, k);
  if (!nt.Standard) nt.Standard = a1NormalizeTextStyle({}, 'Standard');
  S.textStyles.items = nt;
  if (!nt[S.textStyles.current]) S.textStyles.current = 'Standard';
  const nd = {};
  for (const [k, v] of Object.entries(S.dimStyles.items || {})) nd[k] = a1NormalizeDimStyle(v, k);
  if (!nd.Standard) nd.Standard = a1NormalizeDimStyle({}, 'Standard');
  S.dimStyles.items = nd;
  if (!nd[S.dimStyles.current]) S.dimStyles.current = 'Standard';
  if (S.state.textWidthFactor == null) S.state.textWidthFactor = nt[S.textStyles.current].widthFactor;
  if (S.state.textOblique == null) S.state.textOblique = nt[S.textStyles.current].oblique;
  if (S.state.textLineSpacing == null) S.state.textLineSpacing = nt[S.textStyles.current].lineSpacing;
  if (S.state.mtextWidth == null) S.state.mtextWidth = nt[S.textStyles.current].mtextWidth;
}
a1NormalizeStyles();

function a1CurrentText() {
  a1NormalizeStyles();
  return S.textStyles.items[S.textStyles.current] || S.textStyles.items.Standard
}
export function a1CurrentDim() {
  a1NormalizeStyles();
  return S.dimStyles.items[S.dimStyles.current] || S.dimStyles.items.Standard
}
export function a1TextProps(styleName) {
  const s = S.textStyles.items[styleName] || a1CurrentText();
  return {
    textStyle: s.name,
    font: s.font,
    size: s.size,
    widthFactor: s.widthFactor,
    oblique: s.oblique,
    align: s.align,
    lineSpacing: s.lineSpacing,
    mtextWidth: s.mtextWidth
  }
}
export function a1DimProps(styleName) {
  const s = S.dimStyles.items[styleName] || a1CurrentDim();
  return {
    dimStyle: s.name,
    precision: s.precision,
    size: s.textSize,
    arrowSize: s.arrowSize,
    dimScale: s.scale,
    prefix: s.prefix,
    suffix: s.suffix,
    textGap: s.textGap,
    baselineSpacing: s.baselineSpacing,
    extOffset: s.extOffset,
    extExtend: s.extExtend,
    font: s.font,
    suppressTrailingZeros: s.suppressTrailingZeros
  }
}

function a1DocumentObjects() {
  const out = [],
    seen = new Set(),
    push = o => {
      if (o && typeof o === 'object' && !seen.has(o)) {
        seen.add(o);
        out.push(o)
      }
    };
  for (const o of S.objects || []) push(o);
  for (const lay of Object.values(S.layouts?.items || {}))
    for (const o of lay?.layoutObjects || []) push(o);
  for (const def of Object.values(S.blockDefinitions?.items || {}))
    for (const o of def?.objects || []) push(o);
  return out
}

function a1TextStyleInUse(name) {
  const n = String(name || '');
  if (!n) return false;
  if (a1DocumentObjects().some(o => o?.textStyle === n)) return true;
  return Object.values(S.dimStyles?.items || {}).some(s => s?.textStyle === n)
}

function a1DimStyleInUse(name) {
  const n = String(name || '');
  return !!n && a1DocumentObjects().some(o => o?.dimStyle === n)
}

function a1StyleValueEqual(a, b) {
  if (typeof a === 'number' || typeof b === 'number') {
    const x = Number(a),
      y = Number(b);
    return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) <= 1e-9
  }
  return String(a ?? '') === String(b ?? '')
}

function a1PropagateTextStyle(name, before, after) {
  const keys = ['font', 'size', 'widthFactor', 'oblique', 'align', 'lineSpacing', 'mtextWidth'];
  for (const o of a1DocumentObjects()) {
    if (o?.textStyle !== name) continue;
    for (const k of keys)
      if (o[k] == null || a1StyleValueEqual(o[k], before[k])) o[k] = after[k];
    if (o.height != null && a1StyleValueEqual(o.height, before.size)) o.height = after.size
  }
}

function a1PropagateDimStyle(name, before, after) {
  const map = [
    ['precision', 'precision'],
    ['size', 'textSize'],
    ['arrowSize', 'arrowSize'],
    ['dimScale', 'scale'],
    ['prefix', 'prefix'],
    ['suffix', 'suffix'],
    ['textGap', 'textGap'],
    ['baselineSpacing', 'baselineSpacing'],
    ['extOffset', 'extOffset'],
    ['extExtend', 'extExtend'],
    ['font', 'font'],
    ['suppressTrailingZeros', 'suppressTrailingZeros'],
    ['color', 'color']
  ];
  for (const o of a1DocumentObjects()) {
    if (o?.dimStyle !== name) continue;
    for (const [objectKey, styleKey] of map)
      if (o[objectKey] == null || a1StyleValueEqual(o[objectKey], before[styleKey])) o[objectKey] = after[styleKey]
  }
}

function a1Transaction(label, fn) {
  historyPrepare(label);
  try {
    fn();
    R.historyCommit()
  } catch (e) {
    historyRollback();
    throw e
  }
  R.draw();
}
const a1HistoryStateBase = R.historyState,
  a1HistorySigBase = R.historySignature,
  a1RestoreBase = R.restoreHistoryState;
R.historyState = function () {
  const s = a1HistoryStateBase();
  s.textStyles = a1Clone(S.textStyles);
  s.dimStyles = a1Clone(S.dimStyles);
  return s
};
R.historySignature = function (st) {
  try {
    return G.historySignatureHash({
      textStyles: st.textStyles,
      dimStyles: st.dimStyles
    }, a1HistorySigBase(st))
  } catch (e) {
    return a1HistorySigBase(st)
  }
};
R.restoreHistoryState = function (st) {
  a1RestoreBase(st);
  if (st?.textStyles) S.textStyles = a1Clone(st.textStyles);
  if (st?.dimStyles) S.dimStyles = a1Clone(st.dimStyles);
  a1NormalizeStyles();
  a1ApplyTextStyle(S.textStyles.current, false);
  a1ApplyDimStyle(S.dimStyles.current, false)
};
const a1ApplyDefaultsBase = R.applyDefaults;
R.applyDefaults = function (o) {
  if (!o) return o;
  const noColor = o.color == null;
  const r = a1ApplyDefaultsBase(o);
  if (r.type === 'text' || r.type === 'mtext') {
    const p = a1TextProps(r.textStyle || S.textStyles.current);
    for (const [k, v] of Object.entries(p))
      if (r[k] == null) r[k] = v;
    if (r.type === 'mtext' && r.mtextWidth == null) r.mtextWidth = S.state.mtextWidth || 0
  }
  if (['dimension', 'leader', 'centermark'].includes(r.type)) {
    const p = a1DimProps(r.dimStyle || S.dimStyles.current);
    for (const [k, v] of Object.entries(p))
      if (r[k] == null) r[k] = v;
    const ds = S.dimStyles.items[r.dimStyle] || a1CurrentDim();
    if (noColor) r.color = ds.color || 'BYLAYER'
  }
  return r
};
export function a1ApplyTextStyle(name, updateState = true) {
  a1NormalizeStyles();
  const s = S.textStyles.items[name];
  if (!s) {
    log(`TEXTSTYLE: ${name} not found`);
    return false
  }
  S.textStyles.current = name;
  if (updateState) {
    S.state.textFont = s.font;
    S.state.textSize = s.size;
    S.state.textAlign = s.align;
    S.state.textWidthFactor = s.widthFactor;
    S.state.textOblique = s.oblique;
    S.state.textLineSpacing = s.lineSpacing;
    S.state.mtextWidth = s.mtextWidth
  }
  return true
}
export function a1ApplyDimStyle(name, updateState = true) {
  a1NormalizeStyles();
  const s = S.dimStyles.items[name];
  if (!s) {
    log(`DIMSTYLE: ${name} not found`);
    return false
  }
  S.dimStyles.current = name;
  if (updateState) {
    S.state.dimPrecision = s.precision;
    S.state.textSize = s.textSize;
    S.state.textFont = s.font
  }
  return true
}
export function a1TextStyleCommand(parts = []) {
  a1NormalizeStyles();
  const op = String(parts[0] || 'LIST').toUpperCase(),
    name = parts[1];
  if (['LIST', 'INFO', '?'].includes(op)) {
    showHelpPanel('iCAD 3.1 A1 Text Styles', [{
      heading: 'Styles',
      lines: Object.entries(S.textStyles.items).map(([k, s]) => `${k===S.textStyles.current?'▶ ':''}${k} / ${s.font} / H ${s.size} / W ${s.widthFactor} / O ${s.oblique}° / ${s.align}`)
    }, {
      heading: 'Commands',
      lines: ['TEXTSTYLE NEW name font height widthFactor oblique align [lineSpacing] [mtextWidth]', 'TEXTSTYLE SET name', 'TEXTSTYLE APPLY name', 'TEXTSTYLE UPDATE name', 'TEXTSTYLE DELETE name']
    }]);
    return
  }
  if (op === 'NEW') {
    const n = a1Name(name);
    if (!n) {
      log('TEXTSTYLE NEW: name required');
      return
    }
    const s = a1NormalizeTextStyle({
      name: n,
      font: a1Font(parts[2] || 'Arial'),
      size: parts[3],
      widthFactor: parts[4],
      oblique: parts[5],
      align: parts[6],
      lineSpacing: parts[7],
      mtextWidth: parts[8]
    }, n);
    a1Transaction('Text Style New', () => {
      S.textStyles.items[n] = s;
      a1ApplyTextStyle(n)
    });
    a1.stats.styleChanges++;
    log(`TEXTSTYLE NEW ${n}`);
    return
  }
  if (['SET', 'CURRENT', 'USE'].includes(op)) {
    if (!S.textStyles.items[name]) {
      log('TEXTSTYLE SET: style not found');
      return
    }
    a1Transaction('Text Style Set', () => a1ApplyTextStyle(name));
    a1.stats.styleChanges++;
    log(`TEXTSTYLE SET ${name}`);
    return
  }
  if (op === 'UPDATE') {
    const n = name || S.textStyles.current,
      before = a1NormalizeTextStyle(a1Clone(S.textStyles.items[n] || {}), n);
    a1Transaction('Text Style Update', () => {
      const next = a1NormalizeTextStyle({
        name: n,
        font: S.state.textFont,
        size: S.state.textSize,
        widthFactor: S.state.textWidthFactor,
        oblique: S.state.textOblique,
        align: S.state.textAlign,
        lineSpacing: S.state.textLineSpacing,
        mtextWidth: S.state.mtextWidth
      }, n);
      S.textStyles.items[n] = next;
      a1PropagateTextStyle(n, before, next);
      a1ApplyTextStyle(n)
    });
    a1.stats.styleChanges++;
    log(`TEXTSTYLE UPDATE ${n}`);
    return
  }
  if (op === 'DELETE') {
    if (!name || name === 'Standard') {
      log('TEXTSTYLE DELETE: Standard is protected');
      return
    }
    if (!S.textStyles.items[name]) {
      log('TEXTSTYLE DELETE: style not found');
      return
    }
    if (a1TextStyleInUse(name)) {
      log(`TEXTSTYLE DELETE: ${name} is in use`);
      return
    }
    a1Transaction('Text Style Delete', () => {
      delete S.textStyles.items[name];
      if (S.textStyles.current === name) a1ApplyTextStyle('Standard')
    });
    a1.stats.styleChanges++;
    log(`TEXTSTYLE DELETE ${name}`);
    return
  }
  if (op === 'APPLY') {
    if (!S.textStyles.items[name]) {
      log('TEXTSTYLE APPLY: style not found');
      return
    }
    let n = 0,
      protectedN = 0;
    a1Transaction('Text Style Apply', () => {
      const s = S.textStyles.items[name];
      for (const i of S.selected) {
        const o = activeEditObjects()[i];
        if (!o || !['text', 'mtext', 'leader', 'dimension'].includes(o.type)) continue;
        if (!a1Editable(o)) {
          protectedN++;
          continue
        }
        Object.assign(o, a1TextProps(name));
        if (['leader', 'dimension'].includes(o.type)) o.font = s.font;
        n++
      }
      a1ApplyTextStyle(name)
    });
    a1.stats.styleChanges++;
    log(`TEXTSTYLE APPLY ${name}: ${n}${protectedN?`, ${protectedN} protected`:''}`);
    return
  }
  if (S.textStyles.items[op]) {
    a1TextStyleCommand(['SET', op]);
    return
  }
  log('TEXTSTYLE: LIST / NEW / SET / APPLY / UPDATE / DELETE')
}
export function a1DimStyleCommand(parts = []) {
  a1NormalizeStyles();
  const op = String(parts[0] || 'LIST').toUpperCase(),
    name = parts[1];
  if (['LIST', 'INFO', '?'].includes(op)) {
    showHelpPanel('iCAD 3.1 A1 Dimension Styles', [{
      heading: 'Styles',
      lines: Object.entries(S.dimStyles.items).map(([k, s]) => `${k===S.dimStyles.current?'▶ ':''}${k} / P ${s.precision} / T ${s.textSize} / A ${s.arrowSize} / S ${s.scale} / ${s.color}`)
    }, {
      heading: 'Commands',
      lines: ['DIMSTYLE NEW name precision textHeight arrowSize color scale [prefix] [suffix]', 'DIMSTYLE SET name', 'DIMSTYLE APPLY name', 'DIMSTYLE UPDATE name', 'DIMSTYLE DELETE name']
    }]);
    return
  }
  if (op === 'NEW') {
    const n = a1Name(name);
    if (!n) {
      log('DIMSTYLE NEW: name required');
      return
    }
    const dec = v => String(v ?? '').replace(/_/g, ' ');
    const s = a1NormalizeDimStyle({
      name: n,
      precision: parts[2],
      textSize: parts[3],
      arrowSize: parts[4],
      color: parts[5],
      scale: parts[6],
      prefix: dec(parts[7]),
      suffix: dec(parts[8]),
      textGap: parts[9],
      font: a1Font(parts[10] || S.state.textFont)
    }, n);
    a1Transaction('Dimension Style New', () => {
      S.dimStyles.items[n] = s;
      a1ApplyDimStyle(n)
    });
    a1.stats.styleChanges++;
    log(`DIMSTYLE NEW ${n}`);
    return
  }
  if (['SET', 'CURRENT', 'USE'].includes(op)) {
    if (!S.dimStyles.items[name]) {
      log('DIMSTYLE SET: style not found');
      return
    }
    a1Transaction('Dimension Style Set', () => a1ApplyDimStyle(name));
    a1.stats.styleChanges++;
    log(`DIMSTYLE SET ${name}`);
    return
  }
  if (op === 'UPDATE') {
    const n = name || S.dimStyles.current,
      a = S.dimStyles.items[n] || {},
      before = a1NormalizeDimStyle(a1Clone(a), n);
    a1Transaction('Dimension Style Update', () => {
      const next = a1NormalizeDimStyle({
        ...a,
        name: n,
        precision: S.state.dimPrecision,
        textSize: S.state.textSize,
        font: S.state.textFont
      }, n);
      S.dimStyles.items[n] = next;
      a1PropagateDimStyle(n, before, next);
      a1ApplyDimStyle(n)
    });
    a1.stats.styleChanges++;
    log(`DIMSTYLE UPDATE ${n}`);
    return
  }
  if (op === 'DELETE') {
    if (!name || name === 'Standard') {
      log('DIMSTYLE DELETE: Standard is protected');
      return
    }
    if (!S.dimStyles.items[name]) {
      log('DIMSTYLE DELETE: style not found');
      return
    }
    if (S.dimStyles.current === name) {
      log(`DIMSTYLE DELETE: ${name} is current`);
      return
    }
    if (a1DimStyleInUse(name)) {
      log(`DIMSTYLE DELETE: ${name} is in use`);
      return
    }
    a1Transaction('Dimension Style Delete', () => {
      delete S.dimStyles.items[name]
    });
    a1.stats.styleChanges++;
    log(`DIMSTYLE DELETE ${name}`);
    return
  }
  if (op === 'APPLY') {
    if (!S.dimStyles.items[name]) {
      log('DIMSTYLE APPLY: style not found');
      return
    }
    let n = 0,
      protectedN = 0;
    a1Transaction('Dimension Style Apply', () => {
      const s = S.dimStyles.items[name];
      for (const i of S.selected) {
        const o = activeEditObjects()[i];
        if (!o || !['dimension', 'leader', 'centermark'].includes(o.type)) continue;
        if (!a1Editable(o)) {
          protectedN++;
          continue
        }
        Object.assign(o, a1DimProps(name));
        if (o.color == null || String(o.color).toUpperCase() === 'BYLAYER') o.color = s.color;
        n++
      }
      a1ApplyDimStyle(name)
    });
    a1.stats.styleChanges++;
    log(`DIMSTYLE APPLY ${name}: ${n}${protectedN?`, ${protectedN} protected`:''}`);
    return
  }
  if (S.dimStyles.items[op]) {
    a1DimStyleCommand(['SET', op]);
    return
  }
  log('DIMSTYLE: LIST / NEW / SET / APPLY / UPDATE / DELETE')
}
R.v300TextStyle = a1TextStyleCommand;
R.v300DimStyle = a1DimStyleCommand;
R.v300ApplyTextStyle = a1ApplyTextStyle;
R.v300ApplyDimStyle = a1ApplyDimStyle;
export function a1DecodeText(t) {
  return String(t ?? '').replace(/\\P/g, '\n').replace(/%%d/ig, '°').replace(/%%p/ig, '±').replace(/%%c/ig, 'Ø').replace(/\{\\[^;{}]*;/g, '').replace(/[{}]/g, '')
}

function a1WrapLines(rc, text, maxWidth) {
  const src = a1DecodeText(text).split('\n'),
    out = [];
  if (!(maxWidth > 0)) return src;
  for (const raw of src) {
    const words = raw.split(/(\s+)/);
    let line = '';
    for (const w of words) {
      const next = line + w;
      if (line && rc.measureText(next).width > maxWidth) {
        out.push(line.trimEnd());
        line = w.trimStart()
      } else line = next
    }
    out.push(line)
  }
  return out
}

function a1DrawTextObject(o, hi = false) {
  R.applyDefaults(o);
  const p = scr(o.p),
    size = Math.max(1, (o.size || 22) * S.view.s),
    wf = a1Num(o.widthFactor, 1, .1, 10),
    obl = a1Num(o.oblique, 0, -85, 85) * Math.PI / 180,
    rot = Number(o.rotation) || 0,
    col = hi ? '#66aeea' : objectColor(o),
    align = a1Align(o.align),
    spacing = a1Num(o.lineSpacing, 1.25, .5, 4);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(rot);
  ctx.transform(1, 0, Math.tan(obl), 1, 0, 0);
  ctx.scale(wf, 1);
  ctx.fillStyle = col;
  ctx.font = `${o.italic?'italic ':''}${o.bold?'700 ':''}${size}px ${o.font||'Arial'}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  const maxW = o.type === 'mtext' && Number(o.mtextWidth) > 0 ? Number(o.mtextWidth) * S.view.s / wf : 0,
    lines = a1WrapLines(ctx, o.text, maxW);
  if (o.backgroundMask) {
    const widths = lines.map(x => ctx.measureText(x).width),
      w = Math.max(0, ...widths),
      h = Math.max(size, lines.length * size * spacing);
    ctx.save();
    ctx.globalAlpha = .82;
    ctx.fillStyle = '#000';
    const x = align === 'center' ? -w / 2 : align === 'right' ? -w : 0;
    ctx.fillRect(x - size * .15, -size, w + size * .3, h + size * .2);
    ctx.restore();
    ctx.fillStyle = col
  }
  lines.forEach((line, i) => {
    const yy = i * size * spacing;
    ctx.fillText(line, 0, yy);
    if (o.underline) {
      const mw = ctx.measureText(line).width,
        x1 = align === 'center' ? -mw / 2 : align === 'right' ? -mw : 0;
      ctx.beginPath();
      ctx.lineWidth = Math.max(1, size * .055);
      ctx.strokeStyle = col;
      ctx.moveTo(x1, yy + size * .12);
      ctx.lineTo(x1 + mw, yy + size * .12);
      ctx.stroke()
    }
  });
  ctx.restore()
}
const a1DrawObjBase = R.drawObj;
R.drawObj = function (o, hi = false) {
  if (o && (o.type === 'text' || o.type === 'mtext')) {
    if (!R.isObjectVisible(o)) return;
    if (G.viewportCulled?.(o)) return;
    a1DrawTextObject(o, hi);
    return
  }
  return a1DrawObjBase(o, hi)
};
const a1BBoxBase = R.bbox;
R.bbox = function (o) {
  if (o && (o.type === 'text' || o.type === 'mtext')) {
    R.applyDefaults(o);
    const text = a1DecodeText(o.text),
      size = o.size || 22,
      wf = o.widthFactor || 1,
      lines = text.split('\n'),
      width = o.type === 'mtext' && o.mtextWidth > 0 ? o.mtextWidth : Math.max(1, ...lines.map(x => x.length * size * .58 * wf)),
      height = Math.max(size, lines.length * size * (o.lineSpacing || 1.25));
    let x0 = o.p.x;
    if (o.align === 'center') x0 -= width / 2;
    if (o.align === 'right') x0 -= width;
    return {
      minx: x0 - size * .2,
      miny: o.p.y - size,
      maxx: x0 + width + size * .2,
      maxy: o.p.y + height
    }
  }
  return a1BBoxBase(o)
};
export function a1TextEdit(index, opts = {}) {
  const arr = activeEditObjects(),
    o = arr[index];
  if (!o || !['text', 'mtext', 'leader', 'dimension'].includes(o.type) || !a1Editable(o)) return false;
  a1Transaction('Annotation Text Edit', () => {
    if (opts.text != null) o.text = a1DecodeText(opts.text);
    if (opts.width != null && o.type === 'mtext') o.mtextWidth = a1Num(opts.width, 0, 0, 100000);
    if (opts.align != null) {
      o.align = a1Align(opts.align);
      if (o.type === 'mtext') {
        const row = String(o.attachment || 'TOP_LEFT').split('_')[0],
          col = o.align === 'center' ? 'CENTER' : o.align === 'right' ? 'RIGHT' : 'LEFT';
        o.attachment = `${['TOP','MIDDLE','BOTTOM'].includes(row)?row:'TOP'}_${col}`
      } else if (o.type === 'text') o.justification = o.align === 'center' ? 'CENTER' : o.align === 'right' ? 'RIGHT' : 'LEFT'
    }
    if (opts.lineSpacing != null && o.type === 'mtext') o.lineSpacing = a1Num(opts.lineSpacing, 1.25, .5, 4);
    if (opts.backgroundMask != null && o.type === 'mtext') o.backgroundMask = !!opts.backgroundMask
  });
  a1.stats.textEdits++;
  return true
}
R.editSelectedText = function () {
  const arr = activeEditObjects(),
    idx = [...S.selected].find(i => arr[i] && ['text', 'mtext', 'leader', 'dimension'].includes(arr[i].type));
  if (idx == null) {
    log('TEXTEDIT: select text, mtext, leader or dimension');
    return
  }
  const o = arr[idx];
  if (!a1Editable(o)) {
    log('TEXTEDIT: object or layer protected');
    return
  }
  if (o.type === 'mtext') {
    const rect = G.icadMTextObjectRect(o);
    G.icadOpenMTextEditor(rect, o, fmt => {
      a1Transaction('MText Edit', () => {
        o.text = fmt.text;
        o.font = fmt.font;
        o.height = fmt.size;
        o.size = fmt.size;
        o.bold = fmt.bold;
        o.italic = fmt.italic;
        o.underline = fmt.underline;
        o.align = fmt.align;
        {
          const row = String(o.attachment || 'TOP_LEFT').split('_')[0],
            col = fmt.align === 'center' ? 'CENTER' : fmt.align === 'right' ? 'RIGHT' : 'LEFT';
          o.attachment = `${['TOP','MIDDLE','BOTTOM'].includes(row)?row:'TOP'}_${col}`
        }
        o.lineSpacing = fmt.lineSpacing;
        o.color = fmt.color;
        o.mtextWidth = Math.max(20, Number(o.mtextWidth) || rect.maxx - rect.minx);
        window.__iCAD_ANNOTATION_V01__?.normalize?.(o)
      });
      R.draw();
      log('MTEXTEDIT updated')
    }, () => log('MTEXTEDIT cancelled'));
    return
  }
  const t = prompt('Edit text', o.text || '');
  if (t !== null) {
    a1TextEdit(idx, {
      text: t
    });
    log('TEXTEDIT updated')
  }
};

function a1SelectedAnnotation(type) {
  const arr = activeEditObjects();
  return [...S.selected].find(i => arr[i] && (!type || arr[i].type === type))
}
export function a1MTextCommand(head, args, rest) {
  const i = a1SelectedAnnotation('mtext');
  if (i == null) {
    log(`${head}: select one MText`);
    return
  }
  if (head === 'MTEXTEDIT') {
    const o = activeEditObjects()[i],
      typed = rest.replace(/^\S+\s*/, '');
    if (typed) {
      a1TextEdit(i, {
        text: typed
      });
      log('MTEXTEDIT updated');
      return
    }
    const rect = G.icadMTextObjectRect(o);
    G.icadOpenMTextEditor(rect, o, fmt => {
      a1Transaction('MText Edit', () => {
        o.text = fmt.text;
        o.font = fmt.font;
        o.height = fmt.size;
        o.size = fmt.size;
        o.bold = fmt.bold;
        o.italic = fmt.italic;
        o.underline = fmt.underline;
        o.align = fmt.align;
        {
          const row = String(o.attachment || 'TOP_LEFT').split('_')[0],
            col = fmt.align === 'center' ? 'CENTER' : fmt.align === 'right' ? 'RIGHT' : 'LEFT';
          o.attachment = `${['TOP','MIDDLE','BOTTOM'].includes(row)?row:'TOP'}_${col}`
        }
        o.lineSpacing = fmt.lineSpacing;
        o.color = fmt.color;
        o.mtextWidth = Math.max(20, Number(o.mtextWidth) || rect.maxx - rect.minx);
        window.__iCAD_ANNOTATION_V01__?.normalize?.(o)
      });
      R.draw();
      log('MTEXTEDIT updated')
    }, () => log('MTEXTEDIT cancelled'));
    return
  }
  if (head === 'MTEXTWIDTH') {
    a1TextEdit(i, {
      width: args[0]
    });
    log(`MTEXTWIDTH ${args[0]}`);
    return
  }
  if (head === 'MTEXTALIGN') {
    a1TextEdit(i, {
      align: args[0]
    });
    log(`MTEXTALIGN ${args[0]}`);
    return
  }
  if (head === 'MTEXTLINE') {
    a1TextEdit(i, {
      lineSpacing: args[0]
    });
    log(`MTEXTLINE ${args[0]}`);
    return
  }
  if (head === 'MTEXTMASK') {
    a1TextEdit(i, {
      backgroundMask: String(args[0]).toUpperCase() !== 'OFF'
    });
    log(`MTEXTMASK ${args[0]}`)
  }
}
export function a1FormatNumber(v, o) {
  const p = Math.round(a1Num(o.precision, 2, 0, 6));
  let s = Number(v || 0).toFixed(p);
  if (o.suppressTrailingZeros !== false) s = s.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
  return `${o.prefix||''}${s}${o.suffix||''}`
}

function a1DimLabel(o) {
  if (o.text) return a1DecodeText(o.text);
  if (o.dim === 'linear') {
    const v = (o.axis === 'V') ? Math.abs(o.b.y - o.a.y) : Math.abs(o.b.x - o.a.x);
    return a1FormatNumber(v * (o.dimScale || 1), o)
  }
  if (o.dim === 'aligned') return a1FormatNumber(dist(o.a, o.b) * (o.dimScale || 1), o);
  if (o.dim === 'angle') {
    const v = o.v || o.a,
      a = Math.atan2(o.a.y - v.y, o.a.x - v.x),
      b = Math.atan2(o.b.y - v.y, o.b.x - v.x);
    let d = (b - a) * 180 / Math.PI;
    while (d < 0) d += 360;
    return `${a1FormatNumber(d*(o.dimScale||1),o)}°`
  }
  if (o.dim === 'radius') return `R${a1FormatNumber((o.r||0)*(o.dimScale||1),o)}`;
  if (o.dim === 'diameter') return `Ø${a1FormatNumber((o.r||0)*2*(o.dimScale||1),o)}`;
  return a1FormatNumber(0, o)
}
AX.a1DimLabel = a1DimLabel;
export function a1DrawDimText(text, p, o, angle = 0, align = 'center') {
  const size = Math.max(1, (o.size || 22) * S.view.s);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  ctx.fillStyle = objectColor(o);
  ctx.font = `${size}px ${o.font||'Arial'}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0);
  ctx.restore()
}
R.drawDimensionObject = function (o, hi = false) {
  R.applyDefaults(o);
  const col = hi ? '#66aeea' : objectColor(o),
    lw = Math.max(.5, R.resolveLineweight(o) * S.view.s),
    sz = (o.size || 22) * S.view.s,
    arrow = Math.max(2, (o.arrowSize || 6) * S.view.s),
    gap = (o.textGap || 2) * S.view.s,
    label = AX.a1DimLabel(o);
  ctx.save();
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = lw;
  ctx.setLineDash([]);
  if (o.dim === 'linear') {
    const a = o.a,
      b = o.b,
      p = o.p || b,
      axis = o.axis || ((Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) ? 'H' : 'V');
    let A, B;
    if (axis === 'H') {
      A = scr({
        x: a.x,
        y: p.y
      });
      B = scr({
        x: b.x,
        y: p.y
      });
      const SA = scr(a),
        SB = scr(b);
      ctx.beginPath();
      ctx.moveTo(SA.x, SA.y);
      ctx.lineTo(A.x, A.y);
      ctx.moveTo(SB.x, SB.y);
      ctx.lineTo(B.x, B.y);
      ctx.moveTo(A.x, A.y);
      ctx.lineTo(B.x, B.y);
      ctx.stroke();
      a1DrawDimText(label, {
        x: (A.x + B.x) / 2,
        y: A.y - sz * .55 - gap
      }, o)
    } else {
      A = scr({
        x: p.x,
        y: a.y
      });
      B = scr({
        x: p.x,
        y: b.y
      });
      const SA = scr(a),
        SB = scr(b);
      ctx.beginPath();
      ctx.moveTo(SA.x, SA.y);
      ctx.lineTo(A.x, A.y);
      ctx.moveTo(SB.x, SB.y);
      ctx.lineTo(B.x, B.y);
      ctx.moveTo(A.x, A.y);
      ctx.lineTo(B.x, B.y);
      ctx.stroke();
      a1DrawDimText(label, {
        x: A.x + sz * .55 + gap,
        y: (A.y + B.y) / 2
      }, o, -Math.PI / 2)
    }
    arrowHead(ctx, A, B, arrow);
    arrowHead(ctx, B, A, arrow)
  } else if (o.dim === 'aligned') {
    const a = o.a,
      b = o.b,
      p = o.p || b,
      u = perpUnit(a, b),
      off = (p.x - a.x) * u.nx + (p.y - a.y) * u.ny,
      d1 = {
        x: a.x + u.nx * off,
        y: a.y + u.ny * off
      },
      d2 = {
        x: b.x + u.nx * off,
        y: b.y + u.ny * off
      },
      A = scr(d1),
      B = scr(d2),
      SA = scr(a),
      SB = scr(b);
    ctx.beginPath();
    ctx.moveTo(SA.x, SA.y);
    ctx.lineTo(A.x, A.y);
    ctx.moveTo(SB.x, SB.y);
    ctx.lineTo(B.x, B.y);
    ctx.moveTo(A.x, A.y);
    ctx.lineTo(B.x, B.y);
    ctx.stroke();
    arrowHead(ctx, A, B, arrow);
    arrowHead(ctx, B, A, arrow);
    a1DrawDimText(label, {
      x: (A.x + B.x) / 2,
      y: (A.y + B.y) / 2 - sz * .55 - gap
    }, o, Math.atan2(B.y - A.y, B.x - A.x))
  } else if (o.dim === 'angle') {
    const v = o.v || o.a,
      a = o.a,
      b = o.b,
      p = o.p || a,
      r = Math.max(8, dist(v, p)),
      aa = Math.atan2(a.y - v.y, a.x - v.x),
      bb = Math.atan2(b.y - v.y, b.x - v.x);
    let end = bb,
      start = aa;
    while (end < start) end += Math.PI * 2;
    const V = scr(v);
    ctx.beginPath();
    ctx.moveTo(V.x, V.y);
    ctx.lineTo(scr(a).x, scr(a).y);
    ctx.moveTo(V.x, V.y);
    ctx.lineTo(scr(b).x, scr(b).y);
    ctx.arc(V.x, V.y, r * S.view.s, start, end);
    ctx.stroke();
    const mid = (start + end) / 2;
    a1DrawDimText(label, {
      x: V.x + Math.cos(mid) * (r * S.view.s + sz),
      y: V.y + Math.sin(mid) * (r * S.view.s + sz)
    }, o)
  } else if (o.dim === 'radius' || o.dim === 'diameter') {
    const c = o.c || o.a,
      r = o.r || dist(c, o.p || o.b),
      p = o.p || {
        x: c.x + r,
        y: c.y
      },
      C = scr(c),
      P = scr(p);
    ctx.beginPath();
    ctx.moveTo(C.x, C.y);
    ctx.lineTo(P.x, P.y);
    ctx.stroke();
    arrowHead(ctx, P, C, arrow);
    a1DrawDimText(label, {
      x: (C.x + P.x) / 2 + sz * .25,
      y: (C.y + P.y) / 2 - sz * .25 - gap
    }, o, 0, 'left')
  }
  ctx.restore()
};
R.drawLeaderObject = function (o, hi = false) {
  R.applyDefaults(o);
  const col = hi ? '#66aeea' : objectColor(o),
    sz = (o.size || 22) * S.view.s,
    arrow = Math.max(2, (o.arrowSize || 6) * S.view.s),
    a = scr(o.a),
    b = scr(o.b),
    landing = Math.max(sz * 1.5, Number(o.landingLength || sz * 2));
  ctx.save();
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.lineWidth = Math.max(.5, R.resolveLineweight(o) * S.view.s);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(b.x + landing, b.y);
  ctx.stroke();
  arrowHead(ctx, a, b, arrow);
  a1DrawDimText(a1DecodeText(o.text || 'NOTE'), {
    x: b.x + landing + sz * .2,
    y: b.y - sz * .15
  }, o, 0, 'left');
  ctx.restore()
};
const a1MakeDimBase = R.makeDimObject;
R.makeDimObject = function (kind, a, b, p, extra = {}) {
  const o = R.applyDefaults(a1MakeDimBase(kind, a, b, p, {
    ...a1DimProps(S.dimStyles.current),
    ...extra
  }));
  return a1AutoAssociate(o)
};

function a1AutoAssociate(o) {
  if (!o || o.assoc) return o;
  G.v300EnsureStableIds();
  if (['linear', 'aligned'].includes(o.dim)) {
    const tol = Math.max(geometryTolerance, 1e-4);
    const src = S.objects.find(x => x?.type === 'line' && ((dist(x.a, o.a) < tol && dist(x.b, o.b) < tol) || (dist(x.a, o.b) < tol && dist(x.b, o.a) < tol)));
    if (src) o.assoc = {
      sourceEntityId: src.entityId,
      kind: 'lineEndpoints',
      reverse: dist(src.a, o.a) >= tol
    }
  }
  return o
}
const a1DimensionAtPointBase = R.dimensionAtPoint;
R.dimensionAtPoint = function (p) {
  G.v300EnsureStableIds();
  const sourceIndex = hit(p),
    source = S.objects[sourceIndex],
    before = S.objects.length;
  a1DimensionAtPointBase(p);
  if (S.objects.length > before && source) {
    const o = S.objects[S.objects.length - 1];
    if (['dimension', 'centermark'].includes(o.type) && ['circle', 'arc'].includes(source.type)) o.assoc = {
      sourceEntityId: source.entityId,
      kind: source.type === 'circle' ? 'circle' : 'arc'
    }
  }
};
export function a1Associate(dimIndex, sourceIndex) {
  G.v300EnsureStableIds();
  const d = S.objects[dimIndex],
    s = S.objects[sourceIndex];
  if (!d || !s || !['dimension', 'leader', 'centermark'].includes(d.type)) return false;
  let assoc = null;
  if (['linear', 'aligned'].includes(d.dim) && s.type === 'line') assoc = {
    sourceEntityId: s.entityId,
    kind: 'lineEndpoints'
  };
  else if (['radius', 'diameter'].includes(d.dim) && ['circle', 'arc'].includes(s.type)) assoc = {
    sourceEntityId: s.entityId,
    kind: s.type
  };
  else if (d.type === 'centermark' && ['circle', 'arc'].includes(s.type)) assoc = {
    sourceEntityId: s.entityId,
    kind: s.type
  };
  else if (d.type === 'leader') assoc = {
    sourceEntityId: s.entityId,
    kind: 'anchor'
  };
  if (!assoc) return false;
  a1Transaction('Associate Annotation', () => {
    d.assoc = assoc
  });
  a1.stats.associations++;
  return true
}

function a1SyncAssociative() {
  const associated = S.objects.filter(o => o?.assoc?.sourceEntityId);
  if (!associated.length) {
    a1.lastSync = 0;
    return 0
  }
  const byId = new Map(S.objects.filter(o => o?.entityId).map(o => [o.entityId, o]));
  let n = 0;
  for (const o of associated) {
    const s = byId.get(o.assoc.sourceEntityId);
    if (!s) {
      o.assocStatus = 'missing';
      continue
    }
    if (o.assoc.kind === 'lineEndpoints' && s.type === 'line' && o.type === 'dimension') {
      o.a = a1Clone(s.a);
      o.b = a1Clone(s.b);
      o.assocStatus = 'ok';
      n++
    } else if ((o.assoc.kind === 'circle' || o.assoc.kind === 'arc') && ['circle', 'arc'].includes(s.type)) {
      const ad = s.type === 'arc' ? arcData(s) : null,
        c = s.type === 'circle' ? s.c : ad?.c,
        r = s.type === 'circle' ? s.r : ad?.r;
      if (c) {
        o.c = a1Clone(c);
        o.r = r;
        o.assocStatus = 'ok';
        n++
      }
    } else if (o.assoc.kind === 'anchor' && o.type === 'leader') {
      const bb = R.bbox(s);
      o.a = {
        x: (bb.minx + bb.maxx) / 2,
        y: (bb.miny + bb.maxy) / 2
      };
      o.assocStatus = 'ok';
      n++
    } else o.assocStatus = 'unsupported'
  }
  a1.lastSync = n;
  return n
}
AX.a1SyncAssociative = a1SyncAssociative;
const a1DrawBase = __iCADDrawSnapshot();
__iCADRegisterDrawModule('a1DrawBase', function (__nextDraw, ...args) {
  AX.a1SyncAssociative();
  return __nextDraw(...args)
});
const a1DrawingPayloadBase = R.drawingPayload;
R.drawingPayload = function () {
  AX.a1SyncAssociative();
  return a1DrawingPayloadBase()
};

function a1AssocCommand() {
  const ids = [...S.selected],
    arr = activeEditObjects();
  if (ids.length !== 2) {
    log('DIMASSOC: select one annotation and one source object');
    return
  }
  const di = ids.find(i => ['dimension', 'leader', 'centermark'].includes(arr[i]?.type)),
    si = ids.find(i => i !== di);
  if (di == null || si == null || !a1Associate(di, si)) {
    log('DIMASSOC: unsupported pair');
    return
  }
  log('DIMASSOC: associated')
}

function a1StyleTable() {
  let s = '0\nTABLE\n2\nSTYLE\n70\n' + Object.keys(S.textStyles.items).length + '\n';
  for (const [n, t] of Object.entries(S.textStyles.items)) {
    s += `0\nSTYLE\n2\n${n}\n70\n0\n40\n${Number(t.height)||0}\n41\n${t.widthFactor||1}\n50\n${t.oblique||0}\n71\n0\n42\n${t.lastHeight||t.size||2.5}\n3\n${/\./.test(String(t.font||'Arial'))?t.font:(t.font||'Arial')+'.ttf'}\n4\n\n`
  }
  return s + '0\nENDTAB\n'
}

function a1DimStyleTable() {
  let s = '0\nTABLE\n2\nDIMSTYLE\n70\n' + Object.keys(S.dimStyles.items).length + '\n';
  for (const [n, d] of Object.entries(S.dimStyles.items)) {
    s += `0\nDIMSTYLE\n2\n${n}\n70\n0\n40\n${d.scale||1}\n41\n${d.arrowSize||6}\n140\n${d.textSize||22}\n271\n${d.precision||0}\n${(d.prefix||d.suffix)?`3\n${String(d.prefix||'')}<> ${String(d.suffix||'')}\n`.replace('<> ','<>'):''}`
  }
  return s + '0\nENDTAB\n'
}
window.__iCAD_DXF_TEXT_STYLE_TABLE_V01__ = a1StyleTable;
window.__iCAD_DXF_DIM_STYLE_TABLE_V01__ = a1DimStyleTable;
const a1LayerTableBase = R.v300DxfLayerTable;
R.v300DxfLayerTable = function () {
  let s = a1LayerTableBase();
  const mark = '0\nENDSEC\n';
  return s.replace(mark, a1StyleTable() + a1DimStyleTable() + mark)
};

G.a1DxfPropCodes = a1DxfPropCodes; // published for 026-03/090 DXF entity output (was dead typeof guards)
function a1DxfPropCodes(o) {
  if (typeof window.__iCAD_DXF_PROPERTY_CODES_V01__ === 'function') return window.__iCAD_DXF_PROPERTY_CODES_V01__(o);
  const lt = String(o.linetype || 'BYLAYER').toUpperCase(),
    lw = String(o.lw).toUpperCase() === 'BYLAYER' ? -1 : Math.max(0, Math.round(Number(o.lw || .25) * 100)),
    aci = o.color && String(o.color).toUpperCase() !== 'BYLAYER' ? (typeof G.dxfHexToAci === 'function' ? G.dxfHexToAci(o.color) : 7) : 256;
  return `6\n${lt}\n370\n${lw}\n62\n${aci}\n`
}
const a1DxfEncodeText = t => String(t ?? '').replace(/Ø/g, '%%c').replace(/°/g, '%%d').replace(/±/g, '%%p');
const a1DimXdata = o => `1001\nICAD\n1000\nICAD_DIM=${o.size||22},${o.arrowSize||6}\n`;

function a1DimTextMid(o) {
  if (o.textPosition) return o.textPosition;
  const p = o.p || o.definition?.location || o.b || o.a || {
    x: 0,
    y: 0
  };
  if ((o.dim === 'linear' || o.dim === 'aligned') && o.a && o.b) {
    const rot = o.dim === 'linear' ? (Number.isFinite(o.rotation) ? o.rotation : 0) : Math.atan2(o.b.y - o.a.y, o.b.x - o.a.x),
      u = {
        x: Math.cos(rot),
        y: Math.sin(rot)
      },
      m = {
        x: (o.a.x + o.b.x) / 2,
        y: (o.a.y + o.b.y) / 2
      },
      t = (m.x - p.x) * u.x + (m.y - p.y) * u.y;
    return {
      x: p.x + u.x * t,
      y: p.y + u.y * t
    }
  }
  return p
}
const a1DxfEntityOutBase = R.v300DxfEntityOut;
R.v300DxfEntityOut = function (o) {
  if (!o) return '';
  const l = R.dxfLayer(o),
    pc = a1DxfPropCodes(o);
  if (o.type === 'text') {
    R.applyDefaults(o);
    window.__iCAD_ANNOTATION_V01__?.normalize?.(o);
    const j = String(o.justification || 'LEFT').toUpperCase(),
      map = {
        LEFT: [0, 0],
        CENTER: [1, 0],
        RIGHT: [2, 0],
        ALIGN: [3, 0],
        MIDDLE: [4, 0],
        FIT: [5, 0],
        TL: [0, 3],
        TC: [1, 3],
        TR: [2, 3],
        ML: [0, 2],
        MC: [1, 2],
        MR: [2, 2],
        BL: [0, 1],
        BC: [1, 1],
        BR: [2, 1]
      },
      hv = map[j] || [0, 0],
      ap = o.alignPoint || o.p;
    return `0\nTEXT\n8\n${l}\n${pc}10\n${o.p.x}\n20\n${-o.p.y}\n30\n0\n40\n${o.height||o.size||22}\n1\n${a1DxfEncodeText(String(o.text||'TEXT').replace(/\r?\n/g,' '))}\n7\n${o.textStyle||'Standard'}\n41\n${o.widthFactor||1}\n50\n${-(o.rotation||0)*180/Math.PI}\n51\n${o.oblique||0}\n72\n${hv[0]}\n73\n${hv[1]}\n11\n${ap.x}\n21\n${-ap.y}\n31\n0\n`
  }
  if (o.type === 'mtext') {
    R.applyDefaults(o);
    window.__iCAD_ANNOTATION_V01__?.normalize?.(o);
    const txt = a1DxfEncodeText(String(o.text || 'MTEXT').replace(/\r?\n/g, '\\P')),
      at = window.__iCAD_ANNOTATION_V01__?.attachmentCode?.(o.attachment) || 1;
    return `0\nMTEXT\n8\n${l}\n${pc}10\n${o.p.x}\n20\n${-o.p.y}\n30\n0\n40\n${o.height||o.size||22}\n41\n${o.mtextWidth||0}\n44\n${o.lineSpacing||1.25}\n71\n${at}\n72\n1\n1\n${txt}\n7\n${o.textStyle||'Standard'}\n50\n${-(o.rotation||0)*180/Math.PI}\n`
  }
  if (o.type === 'dimension') {
    R.applyDefaults(o);
    try {
      window.__iCAD_DIMENSION_V01__?.recompute?.(o, true)
    } catch (_) {
      /* 合理忽略：可選同步，失敗下次重算 */
    }
    if (o.dim === 'arcLength') {
      // Standard ARC_DIMENSION entity (AcDbArcDimension): 10 location,
      // 11 text midpoint, 13/14 arc endpoints, 15 center, 70 type 5
      // (<=R2013) +32, 40/41 start/end angle (radians, DXF coords).
      // Exact mid point / ccw have no standard codes: ICAD_ARC XDATA.
      const c = o.c || o.definition?.center,
        a = o.a || o.definition?.startPoint,
        b = o.b || o.definition?.endPoint,
        m = o.m || o.definition?.midPoint,
        loc = o.p || o.definition?.location;
      if (!c || !a || !b || !loc) return '';
      const mid = o.textPosition || loc,
        flag = 32 + (o.textPosition ? 128 : 0),
        ang = q => Math.atan2(-(q.y - c.y), q.x - c.x);
      return `0\nARC_DIMENSION\n8\n${l}\n${pc}100\nAcDbEntity\n100\nAcDbDimension\n2\n*D\n3\n${o.dimStyle||'Standard'}\n10\n${loc.x}\n20\n${-loc.y}\n30\n0\n11\n${mid.x}\n21\n${-mid.y}\n31\n0\n70\n${flag + 5}\n71\n5\n1\n${a1DxfEncodeText(o.textOverride || o.text || '')}\n100\nAcDbArcDimension\n13\n${a.x}\n23\n${-a.y}\n33\n0\n14\n${b.x}\n24\n${-b.y}\n34\n0\n15\n${c.x}\n25\n${-c.y}\n35\n0\n40\n${ang(a)}\n41\n${ang(b)}\n70\n0\n71\n0\n16\n0\n26\n0\n36\n0\n17\n0\n27\n0\n37\n0\n42\n${Number.isFinite(o.measurement) ? o.measurement : 0}\n${Number.isFinite(o.textAngle) ? `53\n${-o.textAngle*180/Math.PI}\n` : ''}1001\nICAD\n1000\nICAD_DIM=${o.size||22},${o.arrowSize||6}\n1000\nICAD_ARC=${m ? m.x : ''},${m ? m.y : ''},${o.definition?.ccw ? 1 : 0}\n`
    }
    // Standard DIMENSION codes (Autodesk DXF reference): 70 type +32 (+128
    // user-placed text), 11/21 text midpoint, 42 actual measurement.
    // Per-object text/arrow size has no standard code: ICAD_DIM XDATA.
    const meas = Number.isFinite(o.measurement) ? o.measurement : 0,
      flag = 32 + (o.textPosition ? 128 : 0),
      mid = a1DimTextMid(o),
      head = `0\nDIMENSION\n8\n${l}\n${pc}2\n*D\n3\n${o.dimStyle||'Standard'}\n`,
      midCodes = `11\n${mid.x}\n21\n${-mid.y}\n31\n0\n`,
      tail = `42\n${meas}\n${Number.isFinite(o.textAngle) ? `53\n${-o.textAngle*180/Math.PI}\n` : ''}${a1DimXdata(o)}`,
      dimText = a1DxfEncodeText(['linear', 'aligned', 'angle', 'radius', 'diameter'].includes(o.dim) ? (o.textOverride || o.text || '') : (o.text || ''));
    if (o.dim === 'ordinate') {
      const f = o.a || o.definition?.feature || {
          x: 0,
          y: 0
        },
        lead = o.p || o.definition?.leaderEnd || f,
        datum = o.datum || o.definition?.datum || {
          x: 0,
          y: 0
        };
      return `${head}10\n${datum.x}\n20\n${-datum.y}\n30\n0\n${midCodes}13\n${f.x}\n23\n${-f.y}\n33\n0\n14\n${lead.x}\n24\n${-lead.y}\n34\n0\n70\n${flag + 6 + (o.ordinateAxis === 'X' ? 64 : 0)}\n1\n${dimText}\n${tail}`
    }
    if (o.dim === 'angle') {
      const a = o.a || o.definition?.p1 || {
          x: 0,
          y: 0
        },
        b = o.b || o.definition?.p2 || a,
        v = o.v || o.definition?.vertex || {
          x: 0,
          y: 0
        },
        p = o.p || o.definition?.location || a;
      if (o.definition?.mode === 'two-lines') return `${head}10\n${v.x}\n20\n${-v.y}\n30\n0\n${midCodes}13\n${v.x}\n23\n${-v.y}\n33\n0\n14\n${a.x}\n24\n${-a.y}\n34\n0\n15\n${b.x}\n25\n${-b.y}\n35\n0\n16\n${p.x}\n26\n${-p.y}\n36\n0\n70\n${flag + 2}\n1\n${dimText}\n${tail}`;
      return `${head}10\n${p.x}\n20\n${-p.y}\n30\n0\n${midCodes}13\n${a.x}\n23\n${-a.y}\n33\n0\n14\n${b.x}\n24\n${-b.y}\n34\n0\n15\n${v.x}\n25\n${-v.y}\n35\n0\n70\n${flag + 5}\n1\n${dimText}\n${tail}`
    }
    if (o.dim === 'radius' || o.dim === 'diameter') {
      const c = o.c || o.definition?.center || {
          x: 0,
          y: 0
        },
        r = Math.max(0, Number(o.r ?? o.definition?.radius) || 0),
        p = o.p || o.definition?.location || {
          x: c.x + r,
          y: c.y
        },
        d = Math.max(1e-9, dist(c, p)),
        on = {
          x: c.x + (p.x - c.x) / d * r,
          y: c.y + (p.y - c.y) / d * r
        },
        opp = {
          x: 2 * c.x - on.x,
          y: 2 * c.y - on.y
        },
        def10 = o.dim === 'radius' ? c : opp,
        leaderLen = Math.max(0, d - r);
      return `${head}10\n${def10.x}\n20\n${-def10.y}\n30\n0\n${midCodes}15\n${on.x}\n25\n${-on.y}\n35\n0\n70\n${flag + (o.dim === 'diameter' ? 3 : 4)}\n1\n${dimText}\n40\n${leaderLen}\n${tail}`
    }
    const type = {
        linear: 0,
        aligned: 1
      } [o.dim] ?? 0,
      a = o.a || o.c || {
        x: 0,
        y: 0
      },
      b = o.b || o.p || a,
      p = o.p || o.c || b,
      rot = o.dim === 'linear' && Number.isFinite(o.rotation) ? `50\n${-o.rotation*180/Math.PI}\n` : '';
    return `${head}10\n${p.x}\n20\n${-p.y}\n30\n0\n${midCodes}13\n${a.x}\n23\n${-a.y}\n33\n0\n14\n${b.x}\n24\n${-b.y}\n34\n0\n70\n${flag + type}\n1\n${dimText}\n${rot}${tail}`
  }
  if (o.type === 'leader') {
    R.applyDefaults(o);
    window.__iCAD_ANNOTATION_V01__?.normalize?.(o);
    const ps = (o.pts?.length ? o.pts : [o.a, o.b]).filter(Boolean),
      arrow = o.arrowEnabled === false ? 0 : 1,
      pathType = String(o.leaderPathType || 'STRAIGHT').toUpperCase() === 'SPLINE' ? 1 : 0;
    let out = `0\nLEADER\n8\n${l}\n${pc}3\n${o.dimStyle||'Standard'}\n71\n${arrow}\n72\n${pathType}\n73\n3\n76\n${ps.length}\n`;
    for (const q of ps) out += `10\n${q.x}\n20\n${-q.y}\n30\n0\n`;
    out += `1\n${a1DxfEncodeText(String(o.text??'').replace(/\r?\n/g,' '))}\n40\n${o.height||o.size||22}\n41\n0\n1001\nICAD\n1000\nICAD_LEADER=${o.arrowSize||6}\n`;
    // Standard readers take leader text from a separate MTEXT annotation
    // (group 1 above is an iCAD extension kept for own round-trip; the
    // importer merges the duplicate MTEXT back).
    if (o.text && ps.length) {
      const end = ps[ps.length - 1],
        h = o.height || o.size || 22;
      out += `0\nMTEXT\n8\n${l}\n${pc}10\n${end.x + h * 0.2}\n20\n${-(end.y - h * 0.15)}\n30\n0\n40\n${h}\n41\n0\n71\n1\n72\n1\n1\n${a1DxfEncodeText(String(o.text).replace(/\r?\n/g, '\\P'))}\n7\n${o.textStyle||'Standard'}\n50\n0\n`
    }
    return out
  }
  if (o.type === 'centermark') {
    // No CENTERMARK entity in AC1021-era DXF that third-party readers
    // (ezdxf) accept, so: two visible LINEs (standard geometry) tagged
    // with ICAD_CENTERMARK XDATA; the importer merges them back into one
    // centermark object. XDATA-stripped files keep the two lines.
    R.applyDefaults(o);
    const c = o.c || {
        x: 0,
        y: 0
      },
      half = Math.max(2.5, Math.min(16, (o.r || 20) * .25)),
      tag = part => `1001\nICAD\n1000\nICAD_CENTERMARK=${c.x},${c.y},${o.r || 20},${half},${part}\n`,
      seg = (a, b, part) => a1DxfEntityOutBase({
        type: 'line',
        a,
        b,
        layer: o.layer,
        color: o.color,
        lw: o.lw,
        linetype: o.linetype
      }) + tag(part);
    return seg({
      x: c.x - half,
      y: c.y
    }, {
      x: c.x + half,
      y: c.y
    }, 1) + seg({
      x: c.x,
      y: c.y - half
    }, {
      x: c.x,
      y: c.y + half
    }, 2)
  }
  return a1DxfEntityOutBase(o)
};
const a1DxfEntityBase = R.v300DxfEntity;
R.v300DxfEntity = function (type, pairs, vertices = []) {
  type = String(type || '').toUpperCase();
  if (type === 'LINE') {
    const cm = G.v300DxfAll(pairs, 1000).map(String).find(v => v.startsWith('ICAD_CENTERMARK='));
    if (cm) {
      const [cx, cy, cr, , part] = cm.slice(16).split(',').map(Number);
      if (part === 2) return {
        type: '__icad_centermark_part'
      };
      const baseLine = a1DxfEntityBase(type, pairs, vertices) || {};
      return R.applyDefaults({
        type: 'centermark',
        centerMarkVersion: 'D1',
        c: {
          x: cx,
          y: cy
        },
        r: cr > 0 ? cr : 20,
        layer: String(G.v300DxfGet(pairs, 8, '0')).toUpperCase(),
        color: baseLine.color,
        lw: baseLine.lw,
        linetype: baseLine.linetype,
        associative: false,
        references: [],
        assocStatus: 'detached'
      })
    }
  }
  if (type === 'ARC_DIMENSION') {
    const ptOf = (cx, cy) => G.v300DxfGet(pairs, cx, '') === '' ? null : {
        x: dxfNum(G.v300DxfGet(pairs, cx)),
        y: -dxfNum(G.v300DxfGet(pairs, cy))
      },
      loc = ptOf(10, 20) || {
        x: 0,
        y: 0
      },
      mid = ptOf(11, 21),
      a = ptOf(13, 23) || loc,
      b = ptOf(14, 24) || loc,
      c = ptOf(15, 25) || loc,
      raw = parseInt(G.v300DxfGet(pairs, 70, '0')) || 0,
      r = dist(c, a),
      xd = (G.v300DxfAll(pairs, 1000).map(String).find(v => v.startsWith('ICAD_DIM=')) || '').slice(9).split(',').map(Number),
      arcXd = (G.v300DxfAll(pairs, 1000).map(String).find(v => v.startsWith('ICAD_ARC=')) || '').slice(9).split(','),
      m = arcXd[0] !== '' && arcXd[0] !== undefined ? {
        x: Number(arcXd[0]),
        y: Number(arcXd[1])
      } : (() => {
        const d = Math.max(1e-9, dist(c, loc));
        return {
          x: c.x + (loc.x - c.x) / d * r,
          y: c.y + (loc.y - c.y) / d * r
        }
      })(),
      dimText = a1DecodeText(G.v300DxfGet(pairs, 1, '')),
      base = {
        type: 'dimension',
        dim: 'arcLength',
        dimensionVersion: 'D1',
        definition: {
          center: c,
          radius: r,
          startPoint: a,
          endPoint: b,
          midPoint: m,
          location: loc,
          ccw: arcXd[2] === '1'
        },
        c,
        r,
        a,
        b,
        m,
        p: loc,
        text: '',
        textOverride: dimText === '<>' ? '' : dimText,
        dimStyle: G.v300DxfGet(pairs, 3, 'Standard'),
        size: xd[0] > 0 ? xd[0] : 0,
        arrowSize: xd[1] > 0 ? xd[1] : 0,
        layer: String(G.v300DxfGet(pairs, 8, '0')).toUpperCase(),
        associative: false,
        references: [],
        assocStatus: 'detached'
      };
    if (raw & 128 && mid) base.textPosition = mid;
    const ta = G.v300DxfGet(pairs, 53, '');
    if (String(ta) !== '') base.textAngle = -dxfNum(ta) * Math.PI / 180;
    return R.applyDefaults(base)
  }
  if (type === 'DIMENSION') {
    const raw = parseInt(G.v300DxfGet(pairs, 70, '0')),
      code = raw & 7,
      kind = {
        0: 'linear',
        1: 'aligned',
        2: 'angle',
        3: 'diameter',
        4: 'radius',
        5: 'angle',
        6: 'ordinate'
      } [code] || 'linear',
      ptOf = (cx, cy) => G.v300DxfGet(pairs, cx, '') === '' ? null : {
        x: dxfNum(G.v300DxfGet(pairs, cx)),
        y: -dxfNum(G.v300DxfGet(pairs, cy))
      },
      a = ptOf(13, 23) || {
        x: 0,
        y: 0
      },
      b = ptOf(14, 24) || {
        x: 0,
        y: 0
      },
      p = ptOf(10, 20) || {
        x: 0,
        y: 0
      },
      mid = ptOf(11, 21),
      dimText = a1DecodeText(G.v300DxfGet(pairs, 1, '')),
      editableText = ['linear', 'aligned', 'angle', 'radius', 'diameter'].includes(kind),
      xdata = G.v300DxfAll(pairs, 1000).map(String).find(v => v.startsWith('ICAD_DIM=')),
      xd = xdata ? xdata.slice(9).split(',').map(Number) : [],
      legacySize = code === 3 || code === 4 ? 0 : dxfNum(G.v300DxfGet(pairs, 40, '0')),
      base = {
        type: 'dimension',
        dim: kind,
        dimensionVersion: 'D1',
        text: editableText ? '' : dimText,
        textOverride: editableText ? dimText : '',
        dimStyle: G.v300DxfGet(pairs, 3, 'Standard'),
        size: xd[0] > 0 ? xd[0] : (legacySize > 0 ? legacySize : 0),
        arrowSize: xd[1] > 0 ? xd[1] : (legacySize > 0 ? dxfNum(G.v300DxfGet(pairs, 41, '0')) : 0),
        layer: String(G.v300DxfGet(pairs, 8, '0')).toUpperCase(),
        associative: false,
        references: [],
        assocStatus: 'detached'
      };
    if (raw & 128 && mid) base.textPosition = mid;
    const ta = G.v300DxfGet(pairs, 53, '');
    if (String(ta) !== '') base.textAngle = -dxfNum(ta) * Math.PI / 180;
    if (code === 6) {
      base.definition = {
        feature: a,
        leaderEnd: b,
        datum: p,
        axis: (raw & 64) ? 'X' : 'Y'
      };
      base.a = a;
      base.p = b;
      base.datum = p;
      base.ordinateAxis = base.definition.axis
    } else if (code === 5) {
      const v = ptOf(15, 25) || {
        x: 0,
        y: 0
      };
      base.definition = {
        mode: 'three-point',
        vertex: v,
        p1: a,
        p2: b,
        location: p
      };
      base.v = v;
      base.a = a;
      base.b = b;
      base.p = p
    } else if (code === 2) {
      const l2a = p,
        l2b = ptOf(15, 25) || p,
        loc = ptOf(16, 26) || mid || b,
        den = (b.x - a.x) * (l2b.y - l2a.y) - (b.y - a.y) * (l2b.x - l2a.x),
        t = Math.abs(den) > 1e-12 ? ((l2a.x - a.x) * (l2b.y - l2a.y) - (l2a.y - a.y) * (l2b.x - l2a.x)) / den : 0,
        v = {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t
        },
        far = (q1, q2) => dist(v, q1) >= dist(v, q2) ? q1 : q2,
        p1 = far(a, b),
        p2 = far(l2a, l2b);
      base.definition = {
        mode: 'two-lines',
        forceMinor: true,
        vertex: v,
        p1,
        p2,
        location: loc,
        pick1: p1,
        pick2: p2
      };
      base.v = v;
      base.a = p1;
      base.b = p2;
      base.p = loc
    } else if (kind === 'radius' || kind === 'diameter') {
      let c, r, loc;
      if (ptOf(13, 23)) {
        c = a;
        r = dxfNum(G.v300DxfGet(pairs, 42));
        loc = p
      } // legacy iCAD mapping
      else {
        const on = ptOf(15, 25) || p;
        if (kind === 'radius') {
          c = p;
          r = dist(c, on)
        } else {
          c = {
            x: (p.x + on.x) / 2,
            y: (p.y + on.y) / 2
          };
          r = dist(p, on) / 2
        }
        loc = mid || on
      }
      base.c = c;
      base.r = r;
      base.a = c;
      base.p = loc;
      base.b = loc;
      base.definition = {
        center: c,
        radius: r,
        location: loc
      }
    } else {
      base.a = a;
      base.b = b;
      base.p = p;
      base.definition = kind === 'aligned' ? {
        p1: a,
        p2: b,
        location: p
      } : kind === 'linear' ? {
        p1: a,
        p2: b,
        location: p,
        rotation: -dxfNum(G.v300DxfGet(pairs, 50, '0')) * Math.PI / 180
      } : {
        p1: a,
        p2: b,
        location: p
      }
    }
    return R.applyDefaults(base)
  }
  if (type === 'LEADER') {
    const xs = G.v300DxfAll(pairs, 10).map(Number),
      ys = G.v300DxfAll(pairs, 20).map(Number);
    if (xs.length >= 2 && ys.length >= 2) {
      const pts = xs.slice(0, Math.min(xs.length, ys.length)).map((x, i) => ({
          x,
          y: -ys[i]
        })),
        q = R.applyDefaults({
          type: 'leader',
          pts,
          a: pts[0],
          b: pts[pts.length - 1],
          text: a1DecodeText(G.v300DxfGet(pairs, 1, '')),
          dimStyle: G.v300DxfGet(pairs, 3, 'Standard'),
          height: dxfNum(G.v300DxfGet(pairs, 40), 22),
          size: dxfNum(G.v300DxfGet(pairs, 40), 22),
          arrowSize: (() => {
            const xd = G.v300DxfAll(pairs, 1000).map(String).find(v => v.startsWith('ICAD_LEADER='));
            if (xd) return Number(xd.slice(12)) || 0;
            return G.v300DxfGet(pairs, 1, '') ? dxfNum(G.v300DxfGet(pairs, 41), 0) : 0
          })(),
          arrowEnabled: parseInt(G.v300DxfGet(pairs, 71, '1')) !== 0,
          leaderPathType: parseInt(G.v300DxfGet(pairs, 72, '0')) === 1 ? 'SPLINE' : 'STRAIGHT',
          layer: String(G.v300DxfGet(pairs, 8, '0')).toUpperCase()
        });
      return window.__iCAD_ANNOTATION_V01__?.normalize?.(q) || q
    }
  }
  const o = a1DxfEntityBase(type, pairs, vertices);
  if (o && (type === 'TEXT' || type === 'MTEXT')) {
    o.textStyle = G.v300DxfGet(pairs, 7, 'Standard');
    o.height = dxfNum(G.v300DxfGet(pairs, 40), o.size || 22);
    o.size = o.height;
    o.rotation = -dxfNum(G.v300DxfGet(pairs, 50), 0) * Math.PI / 180;
    if (type === 'MTEXT') {
      o.text = a1DecodeText(o.text);
      o.mtextWidth = dxfNum(G.v300DxfGet(pairs, 41), 0);
      o.lineSpacing = dxfNum(G.v300DxfGet(pairs, 44), 1.25);
      const at = parseInt(G.v300DxfGet(pairs, 71, '1'));
      o.attachment = ['TOP_LEFT', 'TOP_CENTER', 'TOP_RIGHT', 'MIDDLE_LEFT', 'MIDDLE_CENTER', 'MIDDLE_RIGHT', 'BOTTOM_LEFT', 'BOTTOM_CENTER', 'BOTTOM_RIGHT'][Math.max(0, Math.min(8, at - 1))] || 'TOP_LEFT';
      const st = S.textStyles?.items?.[o.textStyle];
      if (st) {
        o.widthFactor = st.widthFactor;
        o.oblique = st.oblique;
        o.font = st.font
      }
    } else {
      o.text = a1DecodeText(o.text);
      o.widthFactor = dxfNum(G.v300DxfGet(pairs, 41), 1);
      o.oblique = dxfNum(G.v300DxfGet(pairs, 51), 0);
      const h = parseInt(G.v300DxfGet(pairs, 72, '0')),
        v = parseInt(G.v300DxfGet(pairs, 73, '0')),
        rev = {};
      for (const [k, hv] of Object.entries({
          LEFT: [0, 0],
          CENTER: [1, 0],
          RIGHT: [2, 0],
          ALIGN: [3, 0],
          MIDDLE: [4, 0],
          FIT: [5, 0],
          TL: [0, 3],
          TC: [1, 3],
          TR: [2, 3],
          ML: [0, 2],
          MC: [1, 2],
          MR: [2, 2],
          BL: [0, 1],
          BC: [1, 1],
          BR: [2, 1]
        })) rev[hv.join(',')] = k;
      o.justification = rev[`${h},${v}`] || 'LEFT';
      if (h || v) {
        o.alignPoint = {
          x: dxfNum(G.v300DxfGet(pairs, 11), o.p?.x || 0),
          y: -dxfNum(G.v300DxfGet(pairs, 21), -(o.p?.y || 0))
        }
      }
    }
    window.__iCAD_ANNOTATION_V01__?.normalize?.(o)
  }
  return o
};
export function a1ParseTables(src) {
  const pairs = dxfPairs(src),
    texts = {},
    dims = {};
  let section = '',
    table = '';
  for (let i = 0; i < pairs.length;) {
    const [c, v] = pairs[i];
    if (c === '0' && v === 'SECTION') {
      section = String(pairs[i + 1]?.[1] || '').toUpperCase();
      i += 2;
      continue
    }
    if (c === '0' && v === 'ENDSEC') {
      section = '';
      table = '';
      i++;
      continue
    }
    if (section === 'TABLES' && c === '0' && v === 'TABLE') {
      table = String(pairs[i + 1]?.[1] || '').toUpperCase();
      i += 2;
      continue
    }
    if (section === 'TABLES' && c === '0' && v === 'ENDTAB') {
      table = '';
      i++;
      continue
    }
    if (section === 'TABLES' && c === '0' && ((table === 'STYLE' && v === 'STYLE') || (table === 'DIMSTYLE' && v === 'DIMSTYLE'))) {
      let j = i + 1,
        b = [];
      while (j < pairs.length && pairs[j][0] !== '0') {
        b.push(pairs[j]);
        j++
      }
      const n = G.v300DxfGet(b, 2, 'Standard');
      if (table === 'STYLE') texts[n] = a1NormalizeTextStyle({
        name: n,
        font: String(G.v300DxfGet(b, 3, 'Arial')).replace(/\.(ttf|otf|shx)$/i, ''),
        height: dxfNum(G.v300DxfGet(b, 40), 0),
        lastHeight: dxfNum(G.v300DxfGet(b, 42), 22),
        size: dxfNum(G.v300DxfGet(b, 42), 22),
        widthFactor: dxfNum(G.v300DxfGet(b, 41), 1),
        oblique: dxfNum(G.v300DxfGet(b, 50), 0)
      }, n);
      else dims[n] = a1NormalizeDimStyle({
        name: n,
        scale: dxfNum(G.v300DxfGet(b, 40), 1),
        arrowSize: dxfNum(G.v300DxfGet(b, 41), 6),
        textSize: dxfNum(G.v300DxfGet(b, 140), 22),
        precision: dxfNum(G.v300DxfGet(b, 271), 2),
        prefix: String(G.v300DxfGet(b, 3, '')).split('<>')[0],
        suffix: G.v300DxfGet(b, 4, '') || String(G.v300DxfGet(b, 3, '')).split('<>')[1] || ''
      }, n);
      i = j;
      continue
    }
    i++
  }
  return {
    texts,
    dims
  }
}
const a1ImportDxfBase = R.v300ImportDxfText;
R.v300ImportDxfText = function (src, name = 'import.dxf') {
  const tables = a1ParseTables(src),
    r = a1ImportDxfBase(src, name);
  Object.assign(S.textStyles.items, tables.texts);
  Object.assign(S.dimStyles.items, tables.dims);
  a1NormalizeStyles();
  for (const o of S.objects) {
    if (o?.type !== 'mtext') continue;
    const st = S.textStyles.items[o.textStyle];
    if (st) {
      o.widthFactor = st.widthFactor;
      o.oblique = st.oblique;
      o.font = st.font
    }
  }
  a1.stats.dxfStyleImports += Object.keys(tables.texts).length + Object.keys(tables.dims).length;
  for (let i = 0; i < S.objects.length; i++) {
    const o = S.objects[i];
    if (o?.type === 'dimension' || o?.type === 'leader' || o?.type === 'centermark') {
      const ds = S.dimStyles.items[o.dimStyle] || S.dimStyles.items.Standard;
      if (!(o.size > 0)) o.size = ds?.textSize || 22;
      if (o.type === 'leader' && !(o.height > 0)) o.height = o.size;
      if (!(o.arrowSize > 0)) o.arrowSize = ds?.arrowSize || 6
    }
    if (o?.type === 'leader' && o.text && S.objects[i + 1]?.type === 'mtext' && S.objects[i + 1].text === o.text) {
      S.objects.splice(i + 1, 1)
    }
  }
  r.textStyles = Object.keys(tables.texts).length;
  r.dimStyles = Object.keys(tables.dims).length;
  R.draw();
  return r
};
R.importDxfText = R.v300ImportDxfText;
const a1LoadBase = R.loadDraftJSONText;
R.loadDraftJSONText = function (text) {
  const r = a1LoadBase(text);
  a1NormalizeStyles();
  a1ApplyTextStyle(S.textStyles.current, false);
  a1ApplyDimStyle(S.dimStyles.current, false);
  R.draw();
  return r
};
