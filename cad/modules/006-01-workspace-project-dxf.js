// Split part of 006-workspace-stabilization-v310.js (health close-out, statement order preserved).
import {
  activeEditObjects,
  arcData,
  arcSweepData,
  autosaveDraft,
  cloneObj,
  currentLayoutObjects,
  dist,
  downloadText,
  dxfNum,
  dxfObj,
  dxfPairs,
  ensureObjectLayer,
  geometryTolerance,
  handleLayerCommand,
  historyPrepare,
  icadStorage,
  icadTableGridLines,
  layerObjectCounts,
  layerRecord,
  log,
  normalizeColor,
  safeBlockName,
  safeCloneForSave,
  showHelpPanel,
  v240CurveSamples,
  zoomExtents
} from '../platform/core/core.js';
import {
  R,
  S
} from '../platform/core/state.js';
import {
  WS
} from './006-00-context.js';

R.v300ApplyDimStyle = v300ApplyDimStyle;
R.v300ApplyGradient = v300ApplyGradient;
R.v300ApplyTextStyle = v300ApplyTextStyle;
R.v300DimStyle = v300DimStyle;
R.v300DxfEntity = v300DxfEntity;
R.v300DxfEntityOut = v300DxfEntityOut;
R.v300DxfExportString = v300DxfExportString;
R.v300DxfLayerTable = v300DxfLayerTable;
R.v300DxfPolyline = v300DxfPolyline;
R.v300ImportDxfText = v300ImportDxfText;
R.v300OutlinePoints = v300OutlinePoints;
R.v300ParseDxf = v300ParseDxf;
R.v300TextStyle = v300TextStyle;
/* iCAD V3.10 Workspace Stabilization integration layer */
export const V300_VERSION = 'V3.00';
export const V300_NAME = 'Professional Workspace';
export const V300_RECENT_KEY = 'icad.recent.v300';
S.v300ProjectMeta = {
  name: 'Untitled',
  revision: 'A',
  units: 'mm',
  author: 'iCAD',
  description: '',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  sourceVersion: 'V2.50'
};
WS.v300LastQa = {
  status: 'NOT_RUN',
  checks: [],
  warnings: [],
  at: null
};
S.v300LayerIsolation = null;
S.v300LastDxfReport = {
  status: 'NONE',
  units: 'mm',
  entities: 0,
  imported: 0,
  skipped: 0,
  types: {},
  blocks: 0,
  warnings: []
};
export function v300SetBrand() {
  document.title = `iCAD ${V300_VERSION} - ${V300_NAME}`;
  const title = document.querySelector('.doc-title');
  if (title) title.textContent = `iCAD ${V300_VERSION}　${V300_NAME}`;
  const badge = document.querySelector('.badge');
  if (badge) badge.textContent = `${V300_VERSION}: ${V300_NAME}`;
  const hint = document.querySelector('.cmdrow span:last-child');
  if (hint) hint.textContent = 'Try: V300QA / WORKSPACEQA / SAVE / DXFIN / AUTODRAW';
}
export function v300Uid(prefix = 'E') {
  const r = (globalThis.crypto && crypto.getRandomValues) ? Array.from(crypto.getRandomValues(new Uint32Array(2))).map(n => n.toString(36)).join('') : Math.random().toString(36).slice(2);
  return `${prefix}_${Date.now().toString(36)}_${r}`;
}
export function v300EnsureStableIds(arr = S.objects) {
  const seen = new Set();
  let added = 0,
    repaired = 0;
  for (const o of arr || []) {
    if (!o) continue;
    let id = String(o.entityId || '').trim();
    if (!id || seen.has(id)) {
      if (id) repaired++;
      id = v300Uid('E');
      o.entityId = id;
      added++
    }
    seen.add(id)
  }
  window.__iCAD_BLOCK_ATTRIBUTE_V01__?.normalizeReferences?.(arr);
  return {
    count: seen.size,
    added,
    repaired
  };
}
export function v300SanitizeName(v, fallback = 'Untitled') {
  const s = String(v || '').trim().replace(/[\\/:*?"<>|]+/g, '_');
  return s || fallback
}
export function v300DownloadName(ext) {
  return `${v300SanitizeName(S.v300ProjectMeta.name)}_${V300_VERSION.replace('.','_')}.${ext}`
}
export function v300ReadRecent() {
  try {
    return JSON.parse(icadStorage.getItem(V300_RECENT_KEY) || '[]')
  } catch (e) {
    return []
  }
}
export function v300RememberRecent(name, meta = {}) {
  const list = v300ReadRecent().filter(x => x && x.name !== name);
  list.unshift({
    name,
    at: new Date().toISOString(),
    objects: S.objects.length,
    revision: S.v300ProjectMeta.revision,
    ...meta
  });
  try {
    icadStorage.setItem(V300_RECENT_KEY, JSON.stringify(list.slice(0, 12)))
  } catch (e) {
    window.__iCAD_ERROR_CHANNEL_V1__?.report('006-workspace-stabilization-v310:52', e)
  }
}
export function v300RecentPanel() {
  const list = v300ReadRecent();
  showHelpPanel('iCAD V3.00 Recent Projects', [{
    heading: 'Recent Save Records',
    lines: list.length ? list.map((x, i) => `${i+1}. ${x.name} / ${x.revision||'-'} / ${x.objects||0} objects / ${String(x.at||'').replace('T',' ').slice(0,19)}`) : ['No saved project record yet.']
  }, {
    heading: 'Browser Boundary',
    lines: ['Recent records list project metadata only.', 'Use OPEN to choose the actual .icad.json file because browsers cannot reopen arbitrary local files without permission.']
  }]);
  log(`RECENT: ${list.length} record(s)`)
}
export const v300BaseDrawingPayload = R.drawingPayload;
R.drawingPayload = function () {
  v300EnsureStableIds();
  S.v300ProjectMeta.updatedAt = new Date().toISOString();
  const data = v300BaseDrawingPayload();
  data.app = 'iCAD';
  data.version = V300_VERSION;
  data.format = 'iCAD Project';
  data.schemaVersion = '3.0';
  data.projectMeta = safeCloneForSave(S.v300ProjectMeta);
  data.capabilities = {
    professionalWorkspace: true,
    stableEntityId: true,
    autoDrawingRecipe: true,
    dxf: 'AC1015 subset',
    svg: true
  };
  return data;
};
export const v300BaseLoadDraftJSONText = R.loadDraftJSONText;
R.loadDraftJSONText = function (text) {
  let parsed = null;
  try {
    parsed = JSON.parse(text)
  } catch (e) {
    /* 合理忽略：可選設定/中繼資料解析，失敗用預設值 */
  }
  v300BaseLoadDraftJSONText(text);
  if (parsed && parsed.projectMeta) S.v300ProjectMeta = {
    ...S.v300ProjectMeta,
    ...parsed.projectMeta,
    updatedAt: new Date().toISOString()
  };
  else if (parsed) S.v300ProjectMeta = {
    ...S.v300ProjectMeta,
    name: v300SanitizeName(parsed.name || 'Imported_Project'),
    sourceVersion: parsed.version || 'legacy',
    updatedAt: new Date().toISOString()
  };
  const ids = v300EnsureStableIds();
  v300RememberRecent(S.v300ProjectMeta.name, {
    action: 'OPEN'
  });
  R.draw();
  log(`OPEN: ${S.v300ProjectMeta.name} / ${S.objects.length} objects / stable IDs ${ids.count}`);
};
export function v300SaveProject(asName = '') {
  if (asName) S.v300ProjectMeta.name = v300SanitizeName(asName);
  if (!S.v300ProjectMeta.name || S.v300ProjectMeta.name === 'Untitled') {
    const asked = prompt('Project name', S.v300ProjectMeta.name || 'Untitled');
    if (asked === null) return;
    S.v300ProjectMeta.name = v300SanitizeName(asked);
  }
  S.v300ProjectMeta.updatedAt = new Date().toISOString();
  v300EnsureStableIds();
  downloadText(v300DownloadName('icad.json'), JSON.stringify(R.drawingPayload(), null, 2), 'application/json');
  v300RememberRecent(S.v300ProjectMeta.name, {
    action: 'SAVE'
  });
  autosaveDraft('manual');
  log(`SAVE: ${S.v300ProjectMeta.name}`);
}
export function v300NewProject(name = 'Untitled') {
  if (S.objects.length && !confirm('Create a new project and clear the current drawing?')) {
    log('NEW: cancelled');
    return
  }
  historyPrepare('New Project');
  S.objects = [];
  S.selected.clear();
  S.undoStack = [];
  S.redoStack = [];
  S.blockDefinitions = {
    current: '',
    items: {}
  };
  S.layers = {
    current: '0',
    items: {
      '0': {
        name: '0',
        color: '#ffffff',
        visible: true,
        locked: false,
        frozen: false,
        plottable: true,
        linetype: 'CONTINUOUS',
        lineweight: 1
      },
      REF: {
        name: 'REF',
        color: '#7fc7ff',
        visible: true,
        locked: false,
        frozen: false,
        plottable: true,
        linetype: 'CONTINUOUS',
        lineweight: 1
      },
      DIM: {
        name: 'DIM',
        color: '#ffe27a',
        visible: true,
        locked: false,
        frozen: false,
        plottable: true,
        linetype: 'CONTINUOUS',
        lineweight: 1
      }
    }
  };
  S.v300ProjectMeta = {
    name: v300SanitizeName(name),
    revision: 'A',
    units: 'mm',
    author: 'iCAD',
    description: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    sourceVersion: V300_VERSION
  };
  S.historyPending = null;
  R.resetTransient();
  R.draw();
  log(`NEW: ${S.v300ProjectMeta.name}`);
}
export function v300ProjectInfo() {
  showHelpPanel('iCAD V3.00 Project', [{
    heading: 'Project',
    lines: [`Name: ${S.v300ProjectMeta.name}`, `Revision: ${S.v300ProjectMeta.revision}`, `Units: ${S.v300ProjectMeta.units}`, `Objects: ${S.objects.length}`, `Stable IDs: ${v300EnsureStableIds().count}`, `Updated: ${S.v300ProjectMeta.updatedAt}`]
  }, {
    heading: 'Commands',
    lines: ['SAVE', 'SAVEAS projectName', 'OPEN', 'NEW projectName', 'RECENT', 'AUTOSAVE ON|OFF|NOW', 'RECOVER', 'CLEARAUTOSAVE', 'PROJECTSET REV B / UNITS mm / AUTHOR name']
  }]);
  log(`PROJECTINFO: ${S.v300ProjectMeta.name}`)
}
export function v300ProjectSet(parts, rest) {
  const key = String(parts[0] || '').toUpperCase(),
    val = rest.slice(String(parts[0] || '').length).trim();
  if (!key) {
    v300ProjectInfo();
    return
  }
  if (key === 'NAME') S.v300ProjectMeta.name = v300SanitizeName(val);
  else if (key === 'REV' || key === 'REVISION') S.v300ProjectMeta.revision = val || 'A';
  else if (key === 'UNITS') S.v300ProjectMeta.units = val || 'mm';
  else if (key === 'AUTHOR') S.v300ProjectMeta.author = val || 'iCAD';
  else if (key === 'DESCRIPTION') S.v300ProjectMeta.description = val;
  else {
    log('PROJECTSET: NAME / REV / UNITS / AUTHOR / DESCRIPTION');
    return
  }
  S.v300ProjectMeta.updatedAt = new Date().toISOString();
  log(`PROJECTSET ${key}: ${val}`)
}
export function v300LayerDefaults(l) {
  return Object.assign(l || {}, {
    visible: l?.visible !== false,
    locked: !!l?.locked,
    frozen: !!l?.frozen,
    plottable: l?.plottable !== false,
    linetype: l?.linetype || 'CONTINUOUS',
    lineweight: Number.isFinite(+l?.lineweight) ? +l.lineweight : 1,
    color: l?.color || '#ffffff'
  })
}
export function v300NormalizeLayers() {
  for (const [k, l] of Object.entries(S.layers.items || {})) {
    v300LayerDefaults(l);
    l.name = k
  }
  if (!S.layers.items['0']) S.layers.items['0'] = v300LayerDefaults({
    name: '0'
  })
}
v300NormalizeLayers();
R.isObjectVisible = function (o) {
  if (!o) return false;
  const l = layerRecord(ensureObjectLayer(o));
  return l.visible !== false && !l.frozen
};
export function v300LayerRename(oldName, newName) {
  const old = String(oldName || '').toUpperCase(),
    nu = String(newName || '').toUpperCase();
  if (!old || !nu || old === '0') {
    log('LAYER RENAME: use non-zero old and new names');
    return
  }
  if (!S.layers.items[old]) {
    log(`LAYER RENAME: ${old} not found`);
    return
  }
  if (S.layers.items[nu]) {
    log(`LAYER RENAME: ${nu} already exists`);
    return
  }
  historyPrepare('Layer Rename');
  S.layers.items[nu] = {
    ...S.layers.items[old],
    name: nu
  };
  delete S.layers.items[old];
  [...S.objects, ...currentLayoutObjects()].forEach(o => {
    if (o && String(o.layer || '0').toUpperCase() === old) o.layer = nu
  });
  if (S.layers.current === old) S.layers.current = nu;
  R.historyCommit();
  R.draw();
  log(`LAYER RENAME ${old} -> ${nu}`)
}
export function v300LayerDelete(name, force = false) {
  const n = String(name || '').toUpperCase();
  if (!n || n === '0') {
    log('LAYER DELETE: layer 0 cannot be deleted');
    return
  }
  if (!S.layers.items[n]) {
    log(`LAYER DELETE: ${n} not found`);
    return
  }
  const refs = [...S.objects, ...currentLayoutObjects()].filter(o => String(o?.layer || '0').toUpperCase() === n);
  if (refs.length && !force) {
    log(`LAYER DELETE: ${n} contains ${refs.length} object(s); add FORCE to move them to 0`);
    return
  }
  historyPrepare('Layer Delete');
  refs.forEach(o => o.layer = '0');
  delete S.layers.items[n];
  if (S.layers.current === n) S.layers.current = '0';
  R.historyCommit();
  R.draw();
  log(`LAYER DELETE ${n}${refs.length?` / moved ${refs.length} to 0`:''}`)
}
export function v300LayerIsolate(name) {
  const n = String(name || S.layers.current).toUpperCase();
  if (!S.layers.items[n]) {
    log(`LAYER ISOLATE: ${n} not found`);
    return
  }
  S.v300LayerIsolation = {};
  for (const [k, l] of Object.entries(S.layers.items)) {
    S.v300LayerIsolation[k] = {
      visible: l.visible,
      frozen: l.frozen
    };
    l.visible = (k === n);
    l.frozen = false
  }
  R.draw();
  log(`LAYER ISOLATE ${n}`)
}
export function v300LayerUnisolate() {
  if (!S.v300LayerIsolation) {
    log('LAYER UNISOLATE: no saved state');
    return
  }
  for (const [k, s] of Object.entries(S.v300LayerIsolation))
    if (S.layers.items[k]) Object.assign(S.layers.items[k], s);
  S.v300LayerIsolation = null;
  R.draw();
  log('LAYER UNISOLATE')
}
export function v300LayerManager() {
  v300NormalizeLayers();
  const counts = layerObjectCounts();
  showHelpPanel('iCAD V3.00 Layer Manager', [{
    heading: 'Layers',
    lines: Object.keys(S.layers.items).sort().map(k => {
      const l = S.layers.items[k];
      return `${k===S.layers.current?'▶ ':''}${k} / ${l.color} / ${l.visible===false?'OFF':'ON'} / ${l.frozen?'FROZEN':'THAW'} / ${l.locked?'LOCK':'UNLOCK'} / ${l.linetype} / LW ${l.lineweight} / ${l.plottable===false?'NOPLOT':'PLOT'} / ${counts[k]||0} obj`
    })
  }, {
    heading: 'Commands',
    lines: ['LAYER NEW name', 'LAYER CURRENT name', 'LAYER RENAME old new', 'LAYER DELETE name [FORCE]', 'LAYER ON|OFF|FREEZE|THAW|LOCK|UNLOCK name', 'LAYER COLOR name #RRGGBB', 'LAYER LTYPE name DASHED', 'LAYER LW name 0.35', 'LAYER PLOT|NOPLOT name', 'LAYER ISOLATE name / LAYER UNISOLATE']
  }]);
  log('LAYERMAN V3.00')
}
export function v300LayerCommand(parts) {
  const op = String(parts[0] || 'INFO').toUpperCase(),
    a = String(parts[1] || '').toUpperCase(),
    b = parts[2];
  v300NormalizeLayers();
  if (['INFO', 'LIST', '?', 'MANAGER'].includes(op)) {
    v300LayerManager();
    return true
  }
  if (['NEW', 'MAKE'].includes(op)) {
    handleLayerCommand(['NEW', a]);
    v300LayerDefaults(S.layers.items[a]);
    return true
  }
  if (['CURRENT', 'SET'].includes(op)) {
    if (!S.layers.items[a]) {
      log(`LAYER CURRENT: ${a} not found`);
      return true
    }
    S.layers.current = a;
    R.updateTopbarProps();
    log(`LAYER CURRENT ${a}`);
    return true
  }
  if (op === 'RENAME') {
    v300LayerRename(a, String(b || '').toUpperCase());
    return true
  }
  if (['DELETE', 'DEL', 'PURGE'].includes(op)) {
    v300LayerDelete(a, String(b || '').toUpperCase() === 'FORCE');
    return true
  }
  if (op === 'ISOLATE') {
    v300LayerIsolate(a);
    return true
  }
  if (op === 'UNISOLATE') {
    v300LayerUnisolate();
    return true
  }
  if (['ON', 'OFF', 'LOCK', 'UNLOCK'].includes(op)) {
    handleLayerCommand([op, a]);
    return true
  }
  if (['FREEZE', 'THAW'].includes(op)) {
    const l = S.layers.items[a] || v300LayerDefaults(S.layers.items[a] = {
      name: a
    });
    l.frozen = op === 'FREEZE';
    if (l.frozen && S.layers.current === a) S.layers.current = '0';
    R.draw();
    log(`LAYER ${a} ${op}`);
    return true
  }
  if (['COLOR', 'COLOUR'].includes(op)) {
    handleLayerCommand(['COLOR', a, b]);
    return true
  }
  if (['LTYPE', 'LINETYPE'].includes(op)) {
    const l = S.layers.items[a] || v300LayerDefaults(S.layers.items[a] = {
      name: a
    });
    l.linetype = String(b || 'CONTINUOUS').toUpperCase();
    R.draw();
    log(`LAYER ${a} LTYPE ${l.linetype}`);
    return true
  }
  if (['LW', 'LINEWEIGHT'].includes(op)) {
    const n = parseFloat(b);
    if (!Number.isFinite(n) || n < 0) {
      log('LAYER LW: numeric value required');
      return true
    }
    const l = S.layers.items[a] || v300LayerDefaults(S.layers.items[a] = {
      name: a
    });
    l.lineweight = n;
    R.draw();
    log(`LAYER ${a} LW ${n}`);
    return true
  }
  if (['PLOT', 'NOPLOT'].includes(op)) {
    const l = S.layers.items[a] || v300LayerDefaults(S.layers.items[a] = {
      name: a
    });
    l.plottable = op === 'PLOT';
    log(`LAYER ${a} ${op}`);
    return true
  }
  return false;
}
export function v300ShiftEntity(o, dx, dy) {
  const n = cloneObj(o),
    shift = p => {
      if (p) {
        p.x -= dx;
        p.y -= dy
      }
    };
  ['a', 'b', 'c', 'm', 'p', 'v'].forEach(k => shift(n[k]));
  if (Array.isArray(n.pts)) n.pts.forEach(shift);
  return n
}
export function v300BlockRename(oldName, newName) {
  const old = safeBlockName(oldName),
    nu = safeBlockName(newName);
  if (!old || !nu || !S.blockDefinitions.items[old]) {
    log('BLOCKRENAME: valid old and new names required');
    return
  }
  if (S.blockDefinitions.items[nu]) {
    log(`BLOCKRENAME: ${nu} exists`);
    return
  }
  historyPrepare('Block Rename');
  S.blockDefinitions.items[nu] = {
    ...S.blockDefinitions.items[old],
    name: nu,
    updatedAt: new Date().toISOString()
  };
  delete S.blockDefinitions.items[old];
  S.objects.forEach(o => {
    if (o?.type === 'block' && o.name === old) o.name = nu
  });
  if (S.blockDefinitions.current === old) S.blockDefinitions.current = nu;
  R.historyCommit();
  R.draw();
  log(`BLOCKRENAME ${old} -> ${nu}`)
}
export function v300BlockDelete(name, force = false) {
  const n = safeBlockName(name),
    refs = S.objects.filter(o => o?.type === 'block' && o.name === n);
  if (!S.blockDefinitions.items[n]) {
    log(`BLOCKDELETE: ${n} not found`);
    return
  }
  if (refs.length && !force) {
    log(`BLOCKDELETE: ${refs.length} reference(s); add FORCE to remove them`);
    return
  }
  historyPrepare('Block Delete');
  if (force) S.objects = S.objects.filter(o => !(o?.type === 'block' && o.name === n));
  delete S.blockDefinitions.items[n];
  if (S.blockDefinitions.current === n) S.blockDefinitions.current = '';
  S.selected.clear();
  R.historyCommit();
  R.draw();
  log(`BLOCKDELETE ${n}${force?` / ${refs.length} refs removed`:''}`)
}
export function v300BlockRedefine(name) {
  const n = safeBlockName(name || S.blockDefinitions.current);
  if (!n) {
    log('BLOCKREDEFINE: name required');
    return
  }
  const before = S.blockDefinitions.items[n];
  const def = R.createBlockDefinitionFromSelection(n);
  if (def) {
    def.version = (before?.version || 0) + 1;
    def.updatedAt = new Date().toISOString();
    log(`BLOCKREDEFINE ${n} v${def.version}`)
  }
}
export function v300BlockBase(name, x, y) {
  const n = safeBlockName(name),
    def = S.blockDefinitions.items[n],
    px = parseFloat(x),
    py = parseFloat(y);
  if (!def || !Number.isFinite(px) || !Number.isFinite(py)) {
    log('BLOCKBASE name x y');
    return
  }
  const old = def.base || {
      x: 0,
      y: 0
    },
    dx = px - old.x,
    dy = py - old.y;
  def.objects = (def.objects || []).map(o => v300ShiftEntity(o, dx, dy));
  def.base = {
    x: px,
    y: py
  };
  def.updatedAt = new Date().toISOString();
  log(`BLOCKBASE ${n}: ${px},${py}`)
}
export function v300BlockLibrary() {
  const names = Object.keys(S.blockDefinitions.items || {});
  showHelpPanel('iCAD V3.00 Block Manager', [{
    heading: 'Definitions',
    lines: names.length ? names.map(n => {
      const d = S.blockDefinitions.items[n],
        refs = S.objects.filter(o => o?.type === 'block' && o.name === n).length;
      return `${n} / ${d.objects?.length||0} entities / ${d.attributes?.length||0} attributes / ${refs} refs / base ${d.base?.x||0},${d.base?.y||0}`
    }) : ['No block definitions']
  }, {
    heading: 'Commands',
    lines: ['BMAKE name', 'INSERTBLOCK name', 'BLOCKREDEFINE name', 'BLOCKRENAME old new', 'BLOCKDELETE name [FORCE]', 'BLOCKBASE name x y', 'BLOCKATTR name tag default', 'ATTEDIT tag value', 'ATTSYNC', 'EXPLODE', 'BLOCKEXPORT']
  }]);
  log(`BLOCKMAN V3.00: ${names.length} definitions`)
}
export function v300BlockExport() {
  downloadText(`${v300SanitizeName(S.v300ProjectMeta.name)}_blocks.json`, JSON.stringify({
    app: 'iCAD',
    version: V300_VERSION,
    type: 'block-library',
    blocks: S.blockDefinitions.items
  }, null, 2), 'application/json');
  log('BLOCKEXPORT: library downloaded')
}
export function v300ApplyTextStyle(name) {
  const n = String(name || S.textStyles.current || 'Standard'),
    s = S.textStyles.items[n];
  if (!s) {
    log(`TEXTSTYLE: ${n} not found`);
    return false
  }
  S.textStyles.current = n;
  S.state.textFont = s.font || 'Arial';
  S.state.textSize = Number(s.size) || 22;
  S.state.textAlign = s.align || 'left';
  return true
}
export function v300TextStyle(parts) {
  const op = String(parts[0] || 'LIST').toUpperCase(),
    name = parts[1];
  if (['LIST', 'INFO', '?'].includes(op)) {
    showHelpPanel('iCAD V3.00 Text Styles', [{
      heading: 'Styles',
      lines: Object.entries(S.textStyles.items).map(([k, s]) => `${k===S.textStyles.current?'▶ ':''}${k} / ${s.font} / ${s.size} / ${s.align}`)
    }, {
      heading: 'Commands',
      lines: ['TEXTSTYLE NEW name font size align', 'TEXTSTYLE SET name', 'TEXTSTYLE DELETE name', 'TEXTSTYLE APPLY name']
    }]);
    return
  }
  if (op === 'NEW') {
    const n = String(name || '').trim(),
      font = parts[2] || 'Arial',
      size = parseFloat(parts[3]) || 22,
      align = String(parts[4] || 'left').toLowerCase();
    if (!n) {
      log('TEXTSTYLE NEW name font size align');
      return
    }
    S.textStyles.items[n] = {
      name: n,
      font,
      size,
      align: ['left', 'center', 'right'].includes(align) ? align : 'left'
    };
    R.v300ApplyTextStyle(n);
    log(`TEXTSTYLE NEW ${n}`);
    return
  }
  if (['SET', 'CURRENT'].includes(op)) {
    if (R.v300ApplyTextStyle(name)) log(`TEXTSTYLE SET ${name}`);
    return
  }
  if (op === 'DELETE') {
    if (!name || name === 'Standard') {
      log('TEXTSTYLE DELETE: Standard is protected');
      return
    }
    delete S.textStyles.items[name];
    if (S.textStyles.current === name) R.v300ApplyTextStyle('Standard');
    log(`TEXTSTYLE DELETE ${name}`);
    return
  }
  if (op === 'APPLY') {
    if (!R.v300ApplyTextStyle(name)) return;
    let n = 0;
    for (const i of S.selected) {
      const o = activeEditObjects()[i];
      if (o && ['text', 'mtext', 'leader', 'dimension'].includes(o.type)) {
        o.font = S.state.textFont;
        o.size = S.state.textSize;
        if (['text', 'mtext'].includes(o.type)) o.align = S.state.textAlign;
        n++
      }
    }
    R.draw();
    log(`TEXTSTYLE APPLY ${name}: ${n}`);
    return
  }
  if (S.textStyles.items[op]) {
    R.v300ApplyTextStyle(op);
    log(`TEXTSTYLE SET ${op}`);
    return
  }
  log('TEXTSTYLE: NEW / SET / DELETE / APPLY / LIST')
}
export function v300ApplyDimStyle(name) {
  const n = String(name || S.dimStyles.current || 'Standard'),
    s = S.dimStyles.items[n];
  if (!s) {
    log(`DIMSTYLE: ${n} not found`);
    return false
  }
  S.dimStyles.current = n;
  S.state.dimPrecision = Number.isFinite(+s.precision) ? +s.precision : 2;
  S.state.textSize = Number(s.textSize) || 22;
  return true
}
export function v300DimStyle(parts) {
  const op = String(parts[0] || 'LIST').toUpperCase(),
    name = parts[1];
  if (['LIST', 'INFO', '?'].includes(op)) {
    showHelpPanel('iCAD V3.00 Dimension Styles', [{
      heading: 'Styles',
      lines: Object.entries(S.dimStyles.items).map(([k, s]) => `${k===S.dimStyles.current?'▶ ':''}${k} / precision ${s.precision} / text ${s.textSize} / arrow ${s.arrowSize} / ${s.color}`)
    }, {
      heading: 'Commands',
      lines: ['DIMSTYLE NEW name precision textSize arrowSize color', 'DIMSTYLE SET name', 'DIMSTYLE DELETE name', 'DIMSTYLE APPLY name']
    }]);
    return
  }
  if (op === 'NEW') {
    const n = String(name || '').trim();
    if (!n) {
      log('DIMSTYLE NEW name precision textSize arrowSize color');
      return
    }
    S.dimStyles.items[n] = {
      name: n,
      precision: Math.max(0, Math.min(6, parseInt(parts[2]) || 2)),
      textSize: parseFloat(parts[3]) || 22,
      arrowSize: parseFloat(parts[4]) || 6,
      color: normalizeColor(parts[5]) || 'BYLAYER'
    };
    R.v300ApplyDimStyle(n);
    log(`DIMSTYLE NEW ${n}`);
    return
  }
  if (['SET', 'CURRENT'].includes(op)) {
    if (R.v300ApplyDimStyle(name)) log(`DIMSTYLE SET ${name}`);
    return
  }
  if (op === 'DELETE') {
    if (!name || name === 'Standard') {
      log('DIMSTYLE DELETE: Standard is protected');
      return
    }
    delete S.dimStyles.items[name];
    if (S.dimStyles.current === name) R.v300ApplyDimStyle('Standard');
    log(`DIMSTYLE DELETE ${name}`);
    return
  }
  if (op === 'APPLY') {
    if (!R.v300ApplyDimStyle(name)) return;
    const s = S.dimStyles.items[name];
    let n = 0;
    for (const i of S.selected) {
      const o = activeEditObjects()[i];
      if (o && ['dimension', 'leader', 'centermark'].includes(o.type)) {
        o.dimStyle = name;
        o.precision = s.precision;
        o.size = s.textSize;
        o.arrowSize = s.arrowSize;
        o.color = s.color;
        n++
      }
    }
    R.draw();
    log(`DIMSTYLE APPLY ${name}: ${n}`);
    return
  }
  if (S.dimStyles.items[op]) {
    R.v300ApplyDimStyle(op);
    log(`DIMSTYLE SET ${op}`);
    return
  }
  log('DIMSTYLE: NEW / SET / DELETE / APPLY / LIST')
}
export function v300OutlinePoints(o) {
  if (!o) return null;
  const t = String(o.type || '').toLowerCase();
  if (t === 'rect') {
    const b = R.bbox(o);
    return [{
      x: b.minx,
      y: b.miny
    }, {
      x: b.maxx,
      y: b.miny
    }, {
      x: b.maxx,
      y: b.maxy
    }, {
      x: b.minx,
      y: b.maxy
    }, {
      x: b.minx,
      y: b.miny
    }]
  }
  if (t === 'circle') {
    const pts = [];
    for (let i = 0; i <= 64; i++) {
      const a = i * Math.PI * 2 / 64;
      pts.push({
        x: o.c.x + Math.cos(a) * o.r,
        y: o.c.y + Math.sin(a) * o.r
      })
    }
    return pts
  }
  if (t === 'ellipse' || t === 'ellipsearc' || t === 'spline') {
    const pts = v240CurveSamples(o);
    if (t === 'ellipse' && pts && pts.length && dist(pts[0], pts[pts.length - 1]) > geometryTolerance) pts.push(cloneObj(pts[0]));
    return pts
  }
  if (['pline', 'polyline', 'polygon', 'boundary', 'region'].includes(t) && Array.isArray(o.pts)) {
    const pts = cloneObj(o.pts);
    if ((o.closed || ['polygon', 'boundary', 'region'].includes(t)) && pts.length && dist(pts[0], pts[pts.length - 1]) > geometryTolerance) pts.push(cloneObj(pts[0]));
    return pts
  }
  return null
}
export function v300IsClosed(o) {
  const pts = R.v300OutlinePoints(o);
  return !!(pts && pts.length > 3 && dist(pts[0], pts[pts.length - 1]) <= Math.max(geometryTolerance, 1e-5))
}
export function v300ScopeObjects(scope = 'SELECTED') {
  const s = String(scope || 'SELECTED').toUpperCase(),
    arr = activeEditObjects();
  return (s === 'ALL' ? arr.map((_, i) => i) : [...S.selected]).filter(i => arr[i])
}
export function v300MakeBoundary(scope = 'SELECTED') {
  const arr = activeEditObjects(),
    ids = v300ScopeObjects(scope);
  if (!ids.length) {
    log('MAKEBOUNDARY: no objects');
    return
  }
  historyPrepare('Make Boundary');
  let n = 0,
    start = arr.length;
  for (const i of ids) {
    const o = arr[i],
      pts = R.v300OutlinePoints(o);
    if (pts && v300IsClosed(o)) {
      arr.push(R.applyDefaults({
        type: 'boundary',
        pts,
        closed: true,
        layer: o.layer || S.layers.current,
        color: o.color || S.state.color,
        lw: o.lw || S.state.lw,
        sourceEntityId: o.entityId
      }));
      n++
    }
  }
  R.historyCommit();
  S.selected.clear();
  for (let i = start; i < arr.length; i++) S.selected.add(i);
  v300EnsureStableIds(arr);
  R.draw();
  log(`MAKEBOUNDARY: ${n} created`)
}
/** @param {any} pattern @param {any} scale @param {any} angle @param {any} color */
export function v300ApplyHatch(pattern = 'ANSI31', scale = 1, angle = 45, color = S.state.fill || S.state.color) {
  const arr = activeEditObjects(),
    ids = [...S.selected].filter(i => arr[i]);
  if (!ids.length) {
    log('HATCHAPPLY: select closed objects');
    return
  }
  historyPrepare('Hatch Apply');
  let n = 0;
  for (const i of ids) {
    const o = arr[i];
    if (!v300IsClosed(o)) continue;
    o.hatch = true;
    o.gradient = false;
    o.hatchPattern = String(pattern || 'ANSI31').toUpperCase();
    o.hatchScale = Math.max(.001, parseFloat(scale) || 1);
    o.hatchAngle = parseFloat(angle) || 0;
    o.fillColor = normalizeColor(color) || S.state.fill || '#ffffff';
    n++
  }
  R.historyCommit();
  R.draw();
  log(`HATCHAPPLY ${pattern}: ${n}`)
}
/** @param {any} c1 @param {any} c2 @param {any} angle */
export function v300ApplyGradient(c1, c2, angle = 0) {
  const arr = activeEditObjects(),
    ids = [...S.selected].filter(i => arr[i]);
  historyPrepare('Gradient Apply');
  let n = 0;
  for (const i of ids) {
    const o = arr[i];
    if (!v300IsClosed(o)) continue;
    o.gradient = true;
    o.hatch = false;
    o.gradientColors = [normalizeColor(c1) || '#ffffff', normalizeColor(c2) || '#000000'];
    o.gradientAngle = parseFloat(angle) || 0;
    n++
  }
  R.historyCommit();
  R.draw();
  log(`GRADIENTAPPLY: ${n}`)
}
export function v300RegionMake(scope = 'SELECTED') {
  const arr = activeEditObjects(),
    ids = v300ScopeObjects(scope);
  historyPrepare('Region Make');
  let n = 0,
    start = arr.length;
  for (const i of ids) {
    const o = arr[i],
      pts = R.v300OutlinePoints(o);
    if (pts && v300IsClosed(o)) {
      arr.push(R.applyDefaults({
        type: 'region',
        pts,
        closed: true,
        fill: true,
        fillColor: o.fillColor || S.state.fill || 'rgba(255,255,255,.12)',
        layer: o.layer || S.layers.current,
        color: o.color || S.state.color,
        lw: o.lw || S.state.lw
      }));
      n++
    }
  }
  R.historyCommit();
  S.selected.clear();
  for (let i = start; i < arr.length; i++) S.selected.add(i);
  v300EnsureStableIds(arr);
  R.draw();
  log(`REGIONMAKE: ${n}`)
}
export function v300RectBounds(o) {
  if (!o) return null;
  const pts = R.v300OutlinePoints(o);
  if (!pts || pts.length < 4) return null;
  const b = R.bbox(o),
    tol = Math.max(geometryTolerance, 1e-5);
  for (const p of pts) {
    const onX = Math.abs(p.x - b.minx) < tol || Math.abs(p.x - b.maxx) < tol,
      onY = Math.abs(p.y - b.miny) < tol || Math.abs(p.y - b.maxy) < tol;
    if (!(onX && onY)) return null
  }
  return b
}
export function v300RectRegion(b, style = {}) {
  return R.applyDefaults({
    type: 'region',
    pts: [{
      x: b.minx,
      y: b.miny
    }, {
      x: b.maxx,
      y: b.miny
    }, {
      x: b.maxx,
      y: b.maxy
    }, {
      x: b.minx,
      y: b.maxy
    }, {
      x: b.minx,
      y: b.miny
    }],
    closed: true,
    fill: true,
    fillColor: style.fillColor || S.state.fill || 'rgba(255,255,255,.12)',
    layer: style.layer || S.layers.current,
    color: style.color || S.state.color,
    lw: style.lw || S.state.lw
  })
}
export function v300RegionBoolean(op) {
  const arr = activeEditObjects(),
    ids = [...S.selected].filter(i => arr[i]).slice(0, 2);
  if (ids.length < 2) {
    log(`REGION${op}: select two rectangular regions`);
    return
  }
  const A = v300RectBounds(arr[ids[0]]),
    B = v300RectBounds(arr[ids[1]]);
  if (!A || !B) {
    log(`REGION${op}: V3.00 base supports axis-aligned rectangular regions`);
    return
  }
  const style = arr[ids[0]],
    ix = {
      minx: Math.max(A.minx, B.minx),
      miny: Math.max(A.miny, B.miny),
      maxx: Math.min(A.maxx, B.maxx),
      maxy: Math.min(A.maxy, B.maxy)
    },
    overlap = ix.maxx > ix.minx && ix.maxy > ix.miny;
  let result = [];
  if (op === 'INTERSECT') {
    if (overlap) result = [v300RectRegion(ix, style)]
  }
  if (op === 'UNION') {
    const contains = (X, Y) => X.minx <= Y.minx && X.miny <= Y.miny && X.maxx >= Y.maxx && X.maxy >= Y.maxy;
    if (contains(A, B)) result = [v300RectRegion(A, style)];
    else if (contains(B, A)) result = [v300RectRegion(B, style)];
    else if ((Math.abs(A.miny - B.miny) < geometryTolerance && Math.abs(A.maxy - B.maxy) < geometryTolerance && Math.max(A.minx, B.minx) <= Math.min(A.maxx, B.maxx) + geometryTolerance) || (Math.abs(A.minx - B.minx) < geometryTolerance && Math.abs(A.maxx - B.maxx) < geometryTolerance && Math.max(A.miny, B.miny) <= Math.min(A.maxy, B.maxy) + geometryTolerance)) result = [v300RectRegion({
      minx: Math.min(A.minx, B.minx),
      miny: Math.min(A.miny, B.miny),
      maxx: Math.max(A.maxx, B.maxx),
      maxy: Math.max(A.maxy, B.maxy)
    }, style)];
    else {
      log('REGIONUNION: exact base union supports aligned/contained rectangles; complex polygon union remains V3.x');
      return
    }
  }
  if (op === 'SUBTRACT') {
    if (!overlap) result = [v300RectRegion(A, style)];
    else {
      const push = (minx, miny, maxx, maxy) => {
        if (maxx - minx > geometryTolerance && maxy - miny > geometryTolerance) result.push(v300RectRegion({
          minx,
          miny,
          maxx,
          maxy
        }, style))
      };
      push(A.minx, A.miny, A.maxx, ix.miny);
      push(A.minx, ix.maxy, A.maxx, A.maxy);
      push(A.minx, ix.miny, ix.minx, ix.maxy);
      push(ix.maxx, ix.miny, A.maxx, ix.maxy)
    }
  }
  historyPrepare(`Region ${op}`);
  for (const i of ids.sort((a, b) => b - a)) arr.splice(i, 1);
  const start = arr.length;
  arr.push(...result);
  R.historyCommit();
  S.selected.clear();
  for (let i = start; i < arr.length; i++) S.selected.add(i);
  v300EnsureStableIds(arr);
  R.draw();
  log(`REGION${op}: ${result.length} result region(s)`)
}
export function v300BoundaryPanel() {
  showHelpPanel('iCAD V3.00 Boundary / Hatch / Region', [{
    heading: 'Commands',
    lines: ['MAKEBOUNDARY SELECTED|ALL', 'HATCHAPPLY pattern scale angle color', 'GRADIENTAPPLY color1 color2 angle', 'REGIONMAKE SELECTED|ALL', 'REGIONUNION', 'REGIONINTERSECT', 'REGIONSUBTRACT']
  }, {
    heading: 'Boolean Base',
    lines: ['Rectangular region INTERSECT and SUBTRACT are exact.', 'UNION is exact for aligned, overlapping, or contained rectangles.', 'Complex arbitrary polygon boolean remains a post-V3.00 geometry enhancement.']
  }]);
  log('BOUNDARYMAN V3.00')
}
export function v300DxfGet(pairs, code, fb = '') {
  const q = pairs.find(x => x[0] === String(code));
  return q ? q[1] : fb
}
export function v300DxfAll(pairs, code) {
  return pairs.filter(x => x[0] === String(code)).map(x => x[1])
}
export function v300DxfPoint(pairs, xCode = 10, yCode = 20) {
  return {
    x: dxfNum(v300DxfGet(pairs, xCode)),
    y: -dxfNum(v300DxfGet(pairs, yCode))
  }
}
export function v300DxfArcObject(pairs) {
  const c = v300DxfPoint(pairs),
    r = Math.abs(dxfNum(v300DxfGet(pairs, 40))),
    a0 = dxfNum(v300DxfGet(pairs, 50)) * Math.PI / 180,
    a1 = dxfNum(v300DxfGet(pairs, 51)) * Math.PI / 180,
    p = t => ({
      x: c.x + r * Math.cos(t),
      y: c.y - r * Math.sin(t)
    }),
    span = ((a1 - a0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  return {
    type: 'arc',
    a: p(a0),
    m: p(a0 + span / 2),
    b: p(a1)
  }
}
export function v300DxfEntity(type, pairs, vertices = []) {
  const layer = String(v300DxfGet(pairs, 8, '0')).toUpperCase();
  /** @type {any} */
  let o = null;
  if (type === 'LINE') o = {
    type: 'line',
    a: v300DxfPoint(pairs, 10, 20),
    b: v300DxfPoint(pairs, 11, 21)
  };
  else if (type === 'XLINE') {
    const a = v300DxfPoint(pairs, 10, 20),
      d = {
        x: dxfNum(v300DxfGet(pairs, 11, '1')),
        y: -dxfNum(v300DxfGet(pairs, 21, '0'))
      };
    if (Math.hypot(d.x, d.y) > geometryTolerance) o = {
      type: 'xline',
      a,
      b: {
        x: a.x + d.x,
        y: a.y + d.y
      }
    }
  } else if (type === 'CIRCLE') o = {
    type: 'circle',
    c: v300DxfPoint(pairs),
    r: Math.abs(dxfNum(v300DxfGet(pairs, 40)))
  };
  else if (type === 'ARC') o = v300DxfArcObject(pairs);
  else if (type === 'POINT') o = {
    type: 'point',
    p: v300DxfPoint(pairs)
  };
  else if (type === 'LWPOLYLINE') {
    const constantWidth = Math.max(0, Math.abs(dxfNum(v300DxfGet(pairs, 43, '0')))),
      verts = [];
    let cur = null;
    for (const q of pairs) {
      if (q[0] === '10') {
        if (cur && Number.isFinite(cur.x) && Number.isFinite(cur.y)) verts.push(cur);
        cur = {
          x: Number(q[1]),
          y: NaN,
          bulge: 0,
          startWidth: constantWidth,
          endWidth: constantWidth
        }
      } else if (cur && q[0] === '20') cur.y = -Number(q[1]);
      else if (cur && q[0] === '40') cur.startWidth = Math.max(0, Number(q[1]) || 0);
      else if (cur && q[0] === '41') cur.endWidth = Math.max(0, Number(q[1]) || 0);
      else if (cur && q[0] === '42') cur.bulge = Number(q[1]) || 0
    }
    if (cur && Number.isFinite(cur.x) && Number.isFinite(cur.y)) verts.push(cur);
    const closed = (parseInt(v300DxfGet(pairs, 70, '0')) & 1) !== 0,
      hasBulge = verts.some(v => Math.abs(v.bulge) > 1e-12),
      hasWidth = constantWidth > geometryTolerance || verts.some(v => (v.startWidth || 0) > geometryTolerance || (v.endWidth || 0) > geometryTolerance);
    if (verts.length > 1 && (hasBulge || hasWidth)) {
      const segs = [],
        count = closed ? verts.length : verts.length - 1;
      for (let i = 0; i < count; i++) {
        const va = verts[i],
          vb = verts[(i + 1) % verts.length],
          a = {
            x: va.x,
            y: va.y
          },
          b = {
            x: vb.x,
            y: vb.y
          },
          bulge = Number(va.bulge) || 0,
          width = {
            startWidth: Math.max(0, Number(va.startWidth) || 0),
            endWidth: Math.max(0, Number(va.endWidth) || 0)
          };
        if (Math.abs(bulge) <= 1e-12) {
          segs.push({
            kind: 'LINE',
            type: 'line',
            a,
            b,
            ...width
          });
          continue
        }
        const theta = -4 * Math.atan(bulge),
          L = dist(a, b);
        if (!(L > geometryTolerance) || Math.abs(Math.sin(theta / 2)) < 1e-12) {
          segs.push({
            kind: 'LINE',
            type: 'line',
            a,
            b,
            ...width
          });
          continue
        }
        const mid = {
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2
          },
          nx = -(b.y - a.y) / L,
          ny = (b.x - a.x) / L,
          h = L / (2 * Math.tan(theta / 2)),
          c = {
            x: mid.x + nx * h,
            y: mid.y + ny * h
          },
          r = dist(c, a),
          sa = Math.atan2(a.y - c.y, a.x - c.x),
          ma = sa + theta / 2,
          m = {
            x: c.x + r * Math.cos(ma),
            y: c.y + r * Math.sin(ma)
          };
        segs.push({
          kind: 'ARC',
          type: 'arc',
          a,
          m,
          b,
          ...width
        })
      }
      const pts = [];
      if (segs.length) {
        pts.push(cloneObj(segs[0].a));
        for (const seg of segs) {
          if (seg.kind === 'ARC') {
            const ad = arcData(seg),
              sw = ad ? arcSweepData(ad) : null;
            if (sw) {
              for (let k = 1; k <= 8; k++) {
                const t = k / 8,
                  ang = sw.ccw ? sw.start + sw.sweep * t : sw.start - sw.sweep * t;
                pts.push({
                  x: ad.c.x + Math.cos(ang) * ad.r,
                  y: ad.c.y + Math.sin(ang) * ad.r
                })
              }
            } else pts.push(cloneObj(seg.b))
          } else pts.push(cloneObj(seg.b))
        }
      }
      if (closed && pts.length && dist(pts[0], pts[pts.length - 1]) > geometryTolerance) pts.push(cloneObj(pts[0]));
      o = {
        type: 'pline',
        pts,
        closed,
        plineSegments: segs,
        hasArcSegments: hasBulge,
        hasWidthProfile: hasWidth,
        dxfBulgeNative: hasBulge,
        polyWidth: constantWidth
      }
    } else {
      const pts = verts.map(v => ({
        x: v.x,
        y: v.y
      }));
      o = pts.length > 1 ? {
        type: closed ? 'polygon' : 'pline',
        pts,
        closed
      } : null
    }
  } else if (type === 'POLYLINE') {
    const pts = vertices.map(v => v300DxfPoint(v));
    const closed = (parseInt(v300DxfGet(pairs, 70, '0')) & 1) !== 0;
    o = pts.length > 1 ? {
      type: closed ? 'polygon' : 'pline',
      pts,
      closed
    } : null
  } else if (type === 'ELLIPSE') {
    const c = v300DxfPoint(pairs),
      mx = dxfNum(v300DxfGet(pairs, 11)),
      my = -dxfNum(v300DxfGet(pairs, 21)),
      rx = Math.hypot(mx, my),
      ratio = Math.abs(dxfNum(v300DxfGet(pairs, 40), 1)),
      s0 = dxfNum(v300DxfGet(pairs, 41, '0')),
      e0 = dxfNum(v300DxfGet(pairs, 42, String(Math.PI * 2))),
      base = {
        c,
        rx,
        ry: rx * ratio,
        rotation: Math.atan2(my, mx)
      };
    if (Math.abs(((e0 - s0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2)) > 1e-8 && Math.abs(e0 - s0) < Math.PI * 2 - 1e-8) o = {
      type: 'ellipsearc',
      ...base,
      start: -s0,
      end: -e0,
      ccw: false
    };
    else o = {
      type: 'ellipse',
      ...base
    }
  } else if (type === 'SPLINE') {
    const degree = Math.max(1, Math.min(7, parseInt(v300DxfGet(pairs, 71, '3')) || 3)),
      flags = parseInt(v300DxfGet(pairs, 70, '0')) || 0,
      closed = (flags & 1) !== 0,
      cx = v300DxfAll(pairs, 10).map(Number),
      cy = v300DxfAll(pairs, 20).map(Number),
      fx = v300DxfAll(pairs, 11).map(Number),
      fy = v300DxfAll(pairs, 21).map(Number),
      controlPoints = [],
      fitPoints = [];
    for (let i = 0; i < Math.min(cx.length, cy.length); i++) controlPoints.push({
      x: cx[i],
      y: -cy[i]
    });
    for (let i = 0; i < Math.min(fx.length, fy.length); i++) fitPoints.push({
      x: fx[i],
      y: -fy[i]
    });
    if (controlPoints.length >= 2) o = {
      type: 'spline',
      splineMethod: 'CV',
      degree: Math.min(degree, controlPoints.length - 1),
      controlPoints,
      knots: v300DxfAll(pairs, 40).map(Number),
      weights: v300DxfAll(pairs, 41).map(Number),
      closed
    };
    else if (fitPoints.length >= 2) o = {
      type: 'spline',
      splineMethod: 'FIT',
      degree: Math.min(degree, fitPoints.length - 1),
      fitPoints,
      closed
    };
    if (o) o.pts = window.__iCAD_CURVE_GEOMETRY_V05__?.sample?.(o, 192) || (o.controlPoints || o.fitPoints || []).map(cloneObj)
  } else if (type === 'TEXT' || type === 'MTEXT') {
    const p = v300DxfPoint(pairs),
      chunks = [...v300DxfAll(pairs, 3), v300DxfGet(pairs, 1, 'TEXT')];
    o = {
      type: type === 'MTEXT' ? 'mtext' : 'text',
      p,
      text: chunks.join(''),
      size: Math.abs(dxfNum(v300DxfGet(pairs, 40), 22)),
      rotation: -dxfNum(v300DxfGet(pairs, 50)) * Math.PI / 180,
      font: S.state.textFont || 'Arial',
      align: 'left'
    }
  } else if (type === 'INSERT') {
    o = {
      type: 'block',
      name: safeBlockName(v300DxfGet(pairs, 2, 'BLOCK')),
      p: v300DxfPoint(pairs),
      scale: dxfNum(v300DxfGet(pairs, 41), 1),
      scaleY: dxfNum(v300DxfGet(pairs, 42), dxfNum(v300DxfGet(pairs, 41), 1)),
      rotation: -dxfNum(v300DxfGet(pairs, 50)) * Math.PI / 180,
      w: 20,
      h: 20
    }
  } else if (type === 'HATCH') {
    const xs = v300DxfAll(pairs, 10).map(Number),
      ys = v300DxfAll(pairs, 20).map(Number),
      pts = [];
    for (let i = 0; i < Math.min(xs.length, ys.length); i++) pts.push({
      x: xs[i],
      y: -ys[i]
    });
    if (pts.length > 2) {
      if (dist(pts[0], pts[pts.length - 1]) > geometryTolerance) pts.push(cloneObj(pts[0]));
      o = {
        type: 'region',
        pts,
        closed: true,
        hatch: true,
        hatchPattern: v300DxfGet(pairs, 2, 'SOLID')
      }
    }
  }
  if (o) {
    o.layer = layer;
    return R.applyDefaults(o)
  }
  return null
}
export function v300ReadDxfEntity(pairs, start) {
  const type = String(pairs[start]?.[1] || '').toUpperCase();
  let i = start + 1,
    body = [];
  while (i < pairs.length && pairs[i][0] !== '0') {
    body.push(pairs[i]);
    i++
  }
  const vertices = [];
  if (type === 'POLYLINE') {
    while (i < pairs.length && pairs[i][0] === '0' && pairs[i][1] === 'VERTEX') {
      i++;
      const v = [];
      while (i < pairs.length && pairs[i][0] !== '0') {
        v.push(pairs[i]);
        i++
      }
      vertices.push(v)
    }
    if (pairs[i]?.[1] === 'SEQEND') {
      i++;
      while (i < pairs.length && pairs[i][0] !== '0') i++
    }
  }
  return {
    type,
    pairs: body,
    vertices,
    next: i
  }
}
export function v300ParseDxf(src) {
  const pairs = dxfPairs(src),
    entities = [],
    defs = {},
    warnings = [],
    types = {};
  let section = '',
    unitsCode = 4;
  for (let i = 0; i < pairs.length;) {
    const [code, val] = pairs[i];
    if (code === '9' && val === '$INSUNITS') {
      const q = pairs[i + 1];
      if (q && q[0] === '70') unitsCode = parseInt(q[1]) || 4;
      i += 2;
      continue
    }
    if (code === '0' && val === 'SECTION') {
      section = String(pairs[i + 1]?.[1] || '').toUpperCase();
      i += 2;
      continue
    }
    if (code === '0' && val === 'ENDSEC') {
      section = '';
      i++;
      continue
    }
    if (section === 'BLOCKS' && code === '0' && val === 'BLOCK') {
      let j = i + 1,
        h = [];
      while (j < pairs.length && pairs[j][0] !== '0') {
        h.push(pairs[j]);
        j++
      }
      const name = safeBlockName(v300DxfGet(h, 2, v300DxfGet(h, 3, 'BLOCK'))),
        base = v300DxfPoint(h),
        members = [];
      while (j < pairs.length && !(pairs[j][0] === '0' && pairs[j][1] === 'ENDBLK')) {
        if (pairs[j][0] === '0') {
          const e = v300ReadDxfEntity(pairs, j);
          const o = R.v300DxfEntity(e.type, e.pairs, e.vertices);
          if (o) members.push(v300ShiftEntity(o, base.x, base.y));
          j = e.next
        } else j++
      }
      defs[name] = {
        name,
        base: {
          x: 0,
          y: 0
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        objects: members,
        attributes: [],
        source: 'DXF'
      };
      i = j + 1;
      continue
    }
    if (section === 'ENTITIES' && code === '0' && !['ENDSEC', 'EOF'].includes(val)) {
      const e = v300ReadDxfEntity(pairs, i);
      try {
        const o = R.v300DxfEntity(e.type, e.pairs, e.vertices);
        types[e.type] = (types[e.type] || 0) + 1;
        if (o) entities.push(o);
        else warnings.push(`${e.type}: unsupported or invalid`)
      } catch (err) {
        warnings.push(`${e.type}: ${err.message}`)
      }
      i = e.next;
      continue
    }
    i++
  }
  return {
    entities,
    defs,
    warnings,
    types,
    unitsCode
  }
}
export function v300ImportDxfText(src, name = 'import.dxf') {
  const parsed = R.v300ParseDxf(src);
  historyPrepare('DXF Import V3');
  const start = S.objects.length;
  Object.assign(S.blockDefinitions.items, parsed.defs);
  for (const o of parsed.entities) {
    const l = String(o.layer || '0').toUpperCase();
    if (!S.layers.items[l]) S.layers.items[l] = v300LayerDefaults({
      name: l,
      color: '#ffffff'
    });
    S.objects.push(o)
  }
  v300EnsureStableIds();
  R.historyCommit();
  S.selected.clear();
  for (let i = start; i < S.objects.length; i++) S.selected.add(i);
  if (parsed.entities.length) zoomExtents();
  R.draw();
  const unitMap = {
    0: 'unitless',
    1: 'in',
    2: 'ft',
    4: 'mm',
    5: 'cm',
    6: 'm'
  };
  S.v300LastDxfReport = {
    status: parsed.entities.length ? 'OK' : 'EMPTY',
    name,
    units: unitMap[parsed.unitsCode] || `code ${parsed.unitsCode}`,
    entities: Object.values(parsed.types).reduce((a, b) => a + b, 0),
    imported: parsed.entities.length,
    skipped: parsed.warnings.length,
    types: parsed.types,
    blocks: Object.keys(parsed.defs).length,
    warnings: parsed.warnings
  };
  S.lastDxfImportReport = {
    ...S.lastDxfImportReport,
    ...S.v300LastDxfReport
  };
  log(`DXFIN V3: ${parsed.entities.length} entities / ${Object.keys(parsed.defs).length} blocks / ${parsed.warnings.length} warnings`);
  return S.v300LastDxfReport
}
R.importDxfText = R.v300ImportDxfText;
export function v300DxfPair(code, value) {
  return `${code}\n${value}\n`
}
export function v300DxfLayerTable() {
  let s = '0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n' + Object.keys(S.layers.items).length + '\n';
  for (const [k, l] of Object.entries(S.layers.items)) {
    s += '0\nLAYER\n2\n' + k + '\n70\n' + (l.frozen ? 1 : 0) + '\n62\n7\n6\n' + (l.linetype || 'CONTINUOUS') + '\n'
  }
  return s + '0\nENDTAB\n0\nENDSEC\n'
}
export function v300DxfPolyline(pts, o, closed = false) {
  let s = '0\nLWPOLYLINE\n8\n' + R.dxfLayer(o) + '\n90\n' + pts.length + '\n70\n' + (closed ? 1 : 0) + '\n';
  for (const p of pts) s += `10\n${p.x}\n20\n${-p.y}\n`;
  return s
}
export function v300DxfEntityOut(o) {
  if (!o) return '';
  const l = R.dxfLayer(o);
  if (o.type === 'line') return `0\nLINE\n8\n${l}\n10\n${o.a.x}\n20\n${-o.a.y}\n30\n0\n11\n${o.b.x}\n21\n${-o.b.y}\n31\n0\n`;
  if (o.type === 'xline') {
    const dx = o.b.x - o.a.x,
      dy = o.b.y - o.a.y,
      L = Math.hypot(dx, dy) || 1;
    return `0\nXLINE\n8\n${l}\n10\n${o.a.x}\n20\n${-o.a.y}\n30\n0\n11\n${dx/L}\n21\n${-dy/L}\n31\n0\n`
  }
  if (o.type === 'circle') return `0\nCIRCLE\n8\n${l}\n10\n${o.c.x}\n20\n${-o.c.y}\n30\n0\n40\n${Math.abs(o.r)}\n`;
  if (o.type === 'arc') {
    const ad = arcData(o);
    if (!ad) return R.v300DxfPolyline([o.a, o.m, o.b], o, false);
    const deg = a => (((-a * 180 / Math.PI) % 360) + 360) % 360;
    return `0\nARC\n8\n${l}\n10\n${ad.c.x}\n20\n${-ad.c.y}\n30\n0\n40\n${ad.r}\n50\n${deg(ad.aa)}\n51\n${deg(ad.ba)}\n`
  }
  if (o.type === 'rect') {
    const b = R.bbox(o);
    return R.v300DxfPolyline([{
      x: b.minx,
      y: b.miny
    }, {
      x: b.maxx,
      y: b.miny
    }, {
      x: b.maxx,
      y: b.maxy
    }, {
      x: b.minx,
      y: b.maxy
    }], o, true)
  }
  if (o.type === 'pline' && Array.isArray(o.plineSegments) && o.plineSegments.length) {
    const segs = o.plineSegments,
      closed = !!o.closed,
      verts = [];
    for (const seg of segs) {
      if (!seg?.a || !seg?.b) return '';
      let bulge = 0;
      if (seg.kind === 'ARC') {
        const ad = arcData(seg);
        if (!ad) return '';
        const sw = arcSweepData(ad),
          signedInternal = sw.ccw ? sw.sweep : -sw.sweep;
        bulge = Math.tan(-signedInternal / 4)
      } else if (seg.kind !== 'LINE') return '';
      verts.push({
        p: seg.a,
        bulge,
        startWidth: Math.max(0, Number(seg.startWidth) || 0),
        endWidth: Math.max(0, Number(seg.endWidth) || 0)
      })
    }
    if (!closed) {
      const tail = Math.max(0, Number(segs[segs.length - 1].endWidth) || 0);
      verts.push({
        p: segs[segs.length - 1].b,
        bulge: 0,
        startWidth: tail,
        endWidth: tail
      })
    }
    let s = '0\nLWPOLYLINE\n8\n' + l + '\n90\n' + verts.length + '\n70\n' + (closed ? 1 : 0) + '\n';
    const pw = Math.max(0, Number(o.polyWidth) || 0),
      profile = verts.some(v => (v.startWidth || 0) > geometryTolerance || (v.endWidth || 0) > geometryTolerance);
    if (pw > 0 && !profile) s += '43\n' + pw + '\n';
    for (const v of verts) {
      s += `10\n${v.p.x}\n20\n${-v.p.y}\n`;
      if (profile) s += `40\n${v.startWidth||0}\n41\n${v.endWidth||0}\n`;
      if (Math.abs(v.bulge) > 1e-12) s += `42\n${v.bulge}\n`
    }
    return s
  }
  if (['pline', 'polyline', 'polygon', 'boundary', 'region', 'revision', 'sketch'].includes(o.type)) {
    let pts = cloneObj(o.pts || []),
      closed = !!o.closed || ['polygon', 'boundary', 'region'].includes(o.type);
    if (closed && pts.length > 1 && dist(pts[0], pts[pts.length - 1]) < geometryTolerance) pts.pop();
    return R.v300DxfPolyline(pts, o, closed)
  }
  if (o.type === 'ellipse' || o.type === 'ellipsearc') {
    const rot = o.rotation || 0,
      mx = Math.cos(rot) * Math.abs(o.rx || 0),
      my = Math.sin(rot) * Math.abs(o.rx || 0),
      ratio = Math.abs((o.ry || 0) / (o.rx || 1)),
      start = o.type === 'ellipsearc' ? -(Number(o.start) || 0) : 0,
      end = o.type === 'ellipsearc' ? -(Number(o.end) || 0) : Math.PI * 2;
    return `0\nELLIPSE\n8\n${l}\n10\n${o.c.x}\n20\n${-o.c.y}\n30\n0\n11\n${mx}\n21\n${-my}\n31\n0\n40\n${ratio}\n41\n${start}\n42\n${end}\n`
  }
  if (o.type === 'spline') {
    const method = String(o.splineMethod || o.method || 'FIT').toUpperCase(),
      degree = Math.max(1, Math.min(7, Number(o.degree) || 3)),
      closed = !!o.closed;
    let s = `0\nSPLINE\n8\n${l}\n70\n${closed?1:0}\n71\n${degree}\n`;
    if (method === 'CV') {
      const pts = o.controlPoints || o.pts || [],
        knots = (Array.isArray(o.knots) && o.knots.length) ? o.knots : (() => {
          const n = pts.length - 1,
            p = Math.min(degree, n),
            m = n + p + 1,
            a = [];
          for (let i = 0; i <= m; i++) a.push(i <= p ? 0 : i >= m - p ? 1 : (i - p) / (m - 2 * p));
          return a
        })();
      s += `72\n${knots.length}\n73\n${pts.length}\n74\n0\n`;
      for (const k of knots) s += `40\n${k}\n`;
      for (const p of pts) s += `10\n${p.x}\n20\n${-p.y}\n30\n0\n`;
      return s
    }
    const pts = o.fitPoints || o.pts || [];
    s += `72\n0\n73\n0\n74\n${pts.length}\n`;
    for (const p of pts) s += `11\n${p.x}\n21\n${-p.y}\n31\n0\n`;
    return s
  }
  if (o.type === 'point') return `0\nPOINT\n8\n${l}\n10\n${o.p.x}\n20\n${-o.p.y}\n30\n0\n`;
  if (o.type === 'text' || o.type === 'mtext') {
    const type = o.type === 'mtext' ? 'MTEXT' : 'TEXT',
      txt = String(o.text || 'TEXT').replace(/\r?\n/g, o.type === 'mtext' ? '\\P' : ' ');
    return `0\n${type}\n8\n${l}\n10\n${o.p.x}\n20\n${-o.p.y}\n30\n0\n40\n${o.size||22}\n1\n${txt}\n50\n${-(o.rotation||0)*180/Math.PI}\n`
  }
  if (o.type === 'block') return `0\nINSERT\n8\n${l}\n2\n${o.name}\n10\n${o.p.x}\n20\n${-o.p.y}\n30\n0\n41\n${o.scale||1}\n42\n${o.scaleY||o.scale||1}\n43\n1\n50\n${-(o.rotation||0)*180/Math.PI}\n`;
  if (o.type === 'table') return icadTableGridLines(o).map(q => R.v300DxfEntityOut(q)).join('');
  if (o.type === 'dimension' || o.type === 'leader' || o.type === 'centermark') return dxfObj(o);
  return ''
}
export function v300DxfExportString() {
  v300EnsureStableIds();
  let blocks = '0\nSECTION\n2\nBLOCKS\n';
  for (const [name, def] of Object.entries(S.blockDefinitions.items || {})) {
    blocks += `0\nBLOCK\n8\n0\n2\n${name}\n70\n0\n10\n0\n20\n0\n30\n0\n3\n${name}\n1\n\n`;
    for (const o of def.objects || []) blocks += R.v300DxfEntityOut(o);
    blocks += '0\nENDBLK\n8\n0\n'
  }
  blocks += '0\nENDSEC\n';
  let ents = '0\nSECTION\n2\nENTITIES\n';
  for (const o of S.objects.filter(R.isObjectVisible)) ents += R.v300DxfEntityOut(o);
  ents += '0\nENDSEC\n0\nEOF\n';
  return '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n' + R.v300DxfLayerTable() + blocks + ents
}
export function v300ExportDxf() {
  const txt = R.v300DxfExportString();
  downloadText(v300DownloadName('dxf'), txt, 'application/dxf');
  log(`EXPORTDXF V3: ${S.objects.filter(R.isObjectVisible).length} visible entities / ${Object.keys(S.blockDefinitions.items||{}).length} blocks`)
}
