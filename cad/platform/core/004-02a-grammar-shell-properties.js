// Split part of 004-02-grammar-shell-mode.js (health close-out, statement order preserved).
import {
  $,
  POSTERLAD_IMPORT_JSON_V01,
  canvas,
  ctx,
  dpr,
  draftingAppSettings,
  hist,
  historyPrepare,
  historyRollback,
  icadStorage,
  note,
  osnapPanel,
  storageKeys,
  tip,
  trackx,
  tracky,
  wrap,
  yuanOsnapPreset
} from './004-01-state-history-grammar-data.js';
import {
  GS
} from './004-02-context.js';
import {
  C,
  G,
  R,
  S
} from './state.js';

C.__iCADCommandToken = __iCADCommandToken;
C.__iCADCommandTooltip = __iCADCommandTooltip;
C.__iCADTooltipCommandFromElement = __iCADTooltipCommandFromElement;
C.__iCADTooltipText = __iCADTooltipText;
C.__iCADClassicBuildTop = __iCADClassicBuildTop;
C.__iCADRegisterTopRenderer = __iCADRegisterTopRenderer;
C.__iCADCurrentTopRenderer = __iCADCurrentTopRenderer;
R.buildTop = buildTop;
R.buildSide = buildSide;
C.__iCADHideTooltip = __iCADHideTooltip;
C.dist = dist;
C.log = log;
R.updateStatusToggles = updateStatusToggles;
R.renderOsnapPanel = renderOsnapPanel;
R.openOsnapPanel = openOsnapPanel;
R.resolveLineweight = resolveLineweight;
R.resolveLineType = resolveLineType;
R.updateTopbarProps = updateTopbarProps;
R.applyDefaults = applyDefaults;
R.propertiesInfo = propertiesInfo;
R.editSelectedText = editSelectedText;
// ===== platform/core/004-02-grammar-shell-mode.js =====
export function rangeAvg(v, fallback = 0) {
  return Array.isArray(v) && v.length >= 2 ? (Number(v[0]) + Number(v[1])) / 2 : (Number.isFinite(Number(v)) ? Number(v) : fallback)
}
export function densityValue(v) {
  const k = String(v || 'medium').toLowerCase();
  if (k === 'low') return .26;
  if (k === 'low_medium') return .34;
  if (k === 'medium') return .44;
  if (k === 'medium_high') return .56;
  if (k === 'high') return .66;
  return .44
}
export function mapImportCompositionToGenerator(id) {
  const k = String(id || '').toLowerCase();
  const map = {
    central_mass: 'POSTERLAD',
    circle_cluster: 'ORBIT',
    rect_stack: 'STACK',
    frame_within_frame: 'POSTERLAD',
    left_right_offset: 'POSTERLAD',
    top_bottom_weight: 'STACK',
    big_block_small_symbol: 'POSTERLAD',
    mosaic_grid: 'BAUHAUS_GRID',
    rhythm_bands: 'LADDER',
    organic_burst: 'ORBIT',
    urban_structure: 'STACK',
    diagonal_motion: 'DIAGONAL_SPLIT'
  };
  return map[k] || String(id || 'POSTERLAD').toUpperCase()
}
export function mapImportMotifToGenerator(id) {
  const k = String(id || '').toUpperCase();
  const map = {
    RHYTHM_BARS: 'BARS',
    TARGET_DOT: 'TARGET_DOT',
    CAPSULE_BURST: 'CAPSULE_BURST'
  };
  return map[k] || k
}
export function importPaletteGeneratorColors(p) {
  const r = p.roles || {},
    bg = p.background || r.background || '#F5EFE1',
    structure = r.structure || r.dark || r.black || '#101318',
    main = r.main || (p.colors || [])[1] || (p.colors || [])[0] || '#F24B2F',
    secondary = r.secondary || (p.colors || [])[2] || '#1476C8';
  const accents = Array.isArray(r.accent) ? r.accent : [r.accent].filter(Boolean);
  const a1 = accents[0] || (p.colors || [])[3] || '#FFD641',
    a2 = accents[1] || (p.colors || [])[4] || main;
  return [main, secondary, a1, structure, bg, a2].map(x => String(x || '').toUpperCase())
}
export function normalizePosterImportToDatabase(data) {
  if (data && data.artists) return data;
  const md = data.metadata || {},
    identity = md.style_identity || {},
    palettes = (data.palette_presets || []).map(p => ({
      name: p.id,
      label: (p.id || '').replace(/_/g, ' '),
      colors: importPaletteGeneratorColors(p),
      sourceColors: (p.colors || []).slice(),
      background: p.background || p.roles?.background,
      roles: p.roles || {},
      usage: {
        background: rangeAvg(data.layout_parameters?.color_ratios?.background, .42),
        main: rangeAvg(data.layout_parameters?.color_ratios?.main_color, .30),
        secondary: rangeAvg(data.layout_parameters?.color_ratios?.secondary_color, .20),
        accent: rangeAvg(data.layout_parameters?.color_ratios?.accent_colors, .10),
        black: rangeAvg(p.black_ratio, .14)
      },
      black_ratio: p.black_ratio,
      high_chroma_ratio: p.high_chroma_ratio,
      notes: `Imported from Appendix A / ${p.id}`
    }));
  const comps = (data.composition_presets || []).map(c => ({
    name: c.id,
    composition: mapImportCompositionToGenerator(c.composition),
    sourceComposition: c.composition,
    palette: c.palette,
    family: c.composition,
    whitespace: rangeAvg(c.white_space_ratio, rangeAvg(data.layout_parameters?.white_space?.balanced, .39)),
    density: densityValue(c.density),
    balance: Array.isArray(c.visual_center) ? `${c.visual_center[0]},${c.visual_center[1]}` : 'database',
    mainShape: (c.main_units || []).join(' / '),
    motion: c.composition,
    rules: {
      mainScale: c.main_shape_area_ratio || data.layout_parameters?.main_shape_area_ratio?.standard_focus || [.30, .50],
      accentCount: c.symbol_count || c.accent_dots || c.branch_count || [3, 8],
      safeMargin: rangeAvg(c.white_space_ratio, .36) / 3,
      raw: c
    }
  }));
  const motifs = (data.motif_presets || []).map(m => ({
    name: m.id,
    generatorName: mapImportMotifToGenerator(m.id),
    label: (m.id || '').replace(/_/g, ' ').toLowerCase(),
    geometry: m.units || [],
    role: Array.isArray(m.roles) ? m.roles.join(' / ') : String(m.roles || ''),
    scale: m.scale_sequence || m.scale || [1],
    rotation: m.rotation || [0],
    arrangement: m.arrangement,
    color_mode: m.color_mode,
    raw: m
  }));
  const defaultComp = comps.find(c => c.name === 'POSTERLAD_CENTER_BOLD') || comps[0] || {
    name: 'POSTERLAD_CENTER_BOLD',
    composition: 'POSTERLAD'
  };
  const defaultPal = palettes.find(p => p.name === defaultComp.palette) || palettes[0] || {
    name: 'POSTERLAD_BOLD',
    colors: ['#F24B2F', '#1476C8', '#FFD641', '#101318', '#F5EFE1', '#38B56A']
  };
  const db = {
    current: 'POSTERLAD',
    version: '0.90-import-json-v0.1',
    source: 'PosterLad Appendix A iCAD Import JSON',
    schema: {
      artist: 'style family',
      palettes: 'palette_presets',
      compositions: 'composition_presets',
      motifs: 'motif_presets',
      rules: 'generation_rules + qa_metrics'
    },
    importedAt: new Date().toISOString(),
    rawImport: data,
    artists: {
      POSTERLAD: {
        label: identity.name || 'PosterLad-like Geometric Poster',
        description: identity.description || md.source_style || 'PosterLad-like geometric abstract poster grammar',
        quickStart: {
          style: 'POSTERLAD',
          palette: defaultPal.name,
          composition: defaultComp.name,
          motif: 'CIRCLE_STACK',
          paper: 'A4',
          orientation: 'PORTRAIT'
        },
        controls: {
          intensity: 'BALANCED',
          balance: 'CENTER_OFFSET',
          densityBias: 1,
          accentMultiplier: 1,
          motifScale: 1,
          safeMarginOverride: null,
          caption: true
        },
        palettes,
        compositions: comps,
        motifs,
        generationRules: data.generation_rules || [],
        qaMetrics: data.qa_metrics || {},
        compositionCategories: data.composition_categories || [],
        unitCategories: data.unit_categories || [],
        layoutParameters: data.layout_parameters || {},
        principles: data.principles || {},
        metadata: md
      }
    }
  };
  return db;
}
S.posterGrammarDatabase = normalizePosterImportToDatabase(POSTERLAD_IMPORT_JSON_V01);
S.grammarDatabaseSystem = {
  version: '0.93',
  active: 'POSTERLAD',
  databases: S.posterGrammarDatabase.artists || {},
  lastImport: null,
  mode: 'STYLE_GRAMMAR_BRIDGE'
};
export function grammarKeyFromText(v) {
  return String(v || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'STYLE_GRAMMAR'
}
export function inferGrammarKeyFromImport(data) {
  const md = data?.metadata || data?.rawImport?.metadata || {};
  const id = md.style_id || md.database || md.source_style || md.style_identity?.name || data?.current || 'POSTERLAD';
  const key = grammarKeyFromText(id);
  if (key.includes('POSTERLAD')) return 'POSTERLAD';
  if (key.includes('BAUHAUS')) return 'BAUHAUS';
  if (key.includes('SWISS')) return 'SWISS_POSTER';
  if (key.includes('JAPANESE')) return 'JAPANESE_MINIMAL';
  if (key.includes('NAN')) return 'NAN_INK';
  return key;
}
export function grammarSystemSync() {
  S.grammarDatabaseSystem.databases = S.posterGrammarDatabase.artists || {};
  S.grammarDatabaseSystem.active = S.posterGrammarDatabase.current || S.grammarDatabaseSystem.active || 'POSTERLAD';
  return S.grammarDatabaseSystem;
}
export function grammarSystemKeys() {
  grammarSystemSync();
  return Object.keys(S.grammarDatabaseSystem.databases || {})
}
export function normalizeStyleImportToDatabase(data) {
  if (data && data.artists) return data;
  const key = inferGrammarKeyFromImport(data);
  const normalized = normalizePosterImportToDatabase(data);
  const oldKey = normalized.current || 'POSTERLAD';
  if (key !== oldKey) {
    const oldArtist = normalized.artists[oldKey] || normalized.artists.POSTERLAD || Object.values(normalized.artists || {})[0];
    normalized.artists = {
      ...normalized.artists,
      [key]: {
        ...oldArtist,
        label: oldArtist?.label || key,
        quickStart: {
          ...(oldArtist?.quickStart || {}),
          style: key
        }
      }
    };
    if (key !== 'POSTERLAD' && normalized.artists.POSTERLAD && oldKey === 'POSTERLAD') delete normalized.artists.POSTERLAD;
    normalized.current = key;
  }
  normalized.version = '0.93-style-grammar-import';
  normalized.source = normalized.source || 'iCAD Style Grammar Template Import';
  return normalized;
}
export function importStyleGrammarDatabaseObject(data) {
  const incoming = data?.posterGrammarDatabase || data?.grammarDatabase || data?.styleGrammarDatabase || data;
  const normalized = normalizeStyleImportToDatabase(incoming);
  if (!normalized || !normalized.artists) {
    log('IMPORTGRAMMARDB: JSON must include iCAD Import JSON or grammar database artists');
    return false
  }
  const key = normalized.current || inferGrammarKeyFromImport(incoming);
  S.posterGrammarDatabase = {
    ...S.posterGrammarDatabase,
    ...normalized,
    artists: {
      ...(S.posterGrammarDatabase.artists || {}),
      ...(normalized.artists || {})
    },
    current: key,
    rawImport: incoming
  };
  S.grammarDatabaseSystem.lastImport = {
    key,
    importedAt: new Date().toISOString(),
    source: S.posterGrammarDatabase.source || 'style import'
  };
  grammarSystemSync();
  C.syncPosterDatabaseToGrammar();
  C.grammarSelect(key, true);
  return true;
}
/* V0.98 Built-in Style Grammar Starter Packs */
export function registerBuiltinStyleGrammarV097(key) {
  const data = G.ICAD_V097_BUILTIN_STYLE_GRAMMARS[key];
  if (!data) return false;
  const normalized = normalizeStyleImportToDatabase(data);
  const styleKey = normalized.current || inferGrammarKeyFromImport(data) || key;
  S.posterGrammarDatabase = {
    ...S.posterGrammarDatabase,
    artists: {
      ...(S.posterGrammarDatabase.artists || {}),
      ...(normalized.artists || {})
    }
  };
  S.grammarDatabaseSystem.lastImport = {
    key: styleKey,
    importedAt: new Date().toISOString(),
    source: 'V0.98 built-in starter style grammar pack'
  };
  grammarSystemSync();
  return styleKey;
}
export function preloadBuiltinStyleGrammarPacksV097(verbose = false) {
  const previous = S.posterGrammarDatabase.current || 'POSTERLAD';
  const loaded = [];
  Object.keys(G.ICAD_V097_BUILTIN_STYLE_GRAMMARS).forEach(k => {
    const r = registerBuiltinStyleGrammarV097(k);
    if (r) loaded.push(r)
  });
  S.posterGrammarDatabase.current = (S.posterGrammarDatabase.artists && S.posterGrammarDatabase.artists[previous]) ? previous : 'POSTERLAD';
  grammarSystemSync();
  if (verbose) log(`STYLEPACKS V0.98: loaded ${loaded.join(' / ')}; active remains ${S.posterGrammarDatabase.current}`);
  return loaded;
}
// V0.98: non-PosterLad built-in style packs are paused by default.
export function builtinStyleGrammarPanelV097() {
  preloadBuiltinStyleGrammarPacksV097(false);
  const lines = Object.keys(G.ICAD_V097_BUILTIN_STYLE_GRAMMARS).map(k => {
    const db = S.grammarDatabaseSystem.databases[k] || {};
    const p = (db.palettes || []).length,
      c = (db.compositions || []).length,
      m = (db.motifs || []).length;
    return `${k}: ${db.label||k} · palettes ${p} / compositions ${c} / motifs ${m}`;
  });
  C.showHelpPanel('iCAD V0.98 Built-in Style Grammar Packs', [{
    heading: 'Loaded Starter Packs',
    lines
  }, {
    heading: 'Commands',
    lines: ['`STYLEPACKS` opens this panel.', '`GRAMMAR LIST` shows PosterLad plus built-in style packs.', '`GRAMMAR BAUHAUS` / `GRAMMAR SWISS_POSTER` / `GRAMMAR JAPANESE_MINIMAL` switches active style.', '`MAKEPOSTER` generates from the active grammar.', '`PLADBOARD 12` creates a 12-variant board using the active grammar bridge.']
  }, {
    heading: 'Boundary',
    lines: ['These are starter grammar packs for multi-style smoke testing and editable poster generation. They are not full historical research databases yet.']
  }]);
  log(`STYLEPACKS V0.98: ${lines.length} built-in style packs ready`);
}
export function grammarBuiltInSmokeV097() {
  preloadBuiltinStyleGrammarPacksV097(false);
  const required = ['POSTERLAD', 'BAUHAUS', 'SWISS_POSTER', 'JAPANESE_MINIMAL'];
  const rows = required.map(k => {
    const db = S.grammarDatabaseSystem.databases[k];
    if (!db) return `${k}: missing`;
    return `${k}: ready · palettes ${(db.palettes||[]).length}, compositions ${(db.compositions||[]).length}, motifs ${(db.motifs||[]).length}, quickStart ${db.quickStart?'yes':'no'}`;
  });
  C.showHelpPanel('iCAD V0.98 Built-in Grammar Smoke QA', [{
    heading: 'Required Packs',
    lines: rows
  }, {
    heading: 'Recommended Test',
    lines: ['`GRAMMAR LIST`', '`GRAMMAR BAUHAUS` → `MAKEPOSTER`', '`GRAMMAR SWISS_POSTER` → `MAKEPOSTER`', '`GRAMMAR JAPANESE_MINIMAL` → `MAKEPOSTER`', '`GRAMMAR POSTERLAD` to return to the base style.']
  }]);
  log('STYLEPACKQA V0.98: ' + rows.join(' | '));
}
export const bitmapCache = new Map();
export const drawModes = new Set(['LINE', 'XLINE', 'PLINE', 'RECT', 'CIRCLE', 'TEXT', 'ARC', 'POLYGON', 'ELLIPSE', 'ELLIPSEARC', 'SPLINE', 'DONUT', 'HATCH', 'GRADIENT', 'POINT', 'TABLE', 'BLOCK', 'INSERT', 'IMAGE', 'IMAGEATTACH', 'WIPEOUT', 'BOUNDARY', 'REGION', 'REVISION', 'SKETCH', 'MEASURE', 'AREA', 'DIMLINEAR', 'DIMALIGNED', 'DIMANGULAR', 'DIMRADIUS', 'DIMDIAMETER', 'LEADER', 'CENTERMARK']);
export const topGroups = [
  ['▣', '◫', '↶', '↷', '⌖'],
  ['✎', '□', '◧', '●', '⊙', '🔒'],
  ['ByLayer', 'CON...NUOU', 'ByLayer'],
  ['A4', 'SVG', 'PNG', 'PLAD', 'PDB', 'CTL', 'POST', 'VAR', 'CS']
];
export const leftDraw = [
  ['LINE', '╱', '線 / Line'],
  ['XLINE', '╲', '建構線 / Xline'],
  ['PLINE', '⌁', '聚合線 / Polyline'],
  ['POLYGON', '⬠', '多邊形 / Polygon'],
  ['RECT', '▭', '矩形 / Rectangle'],
  ['ARC', '◜', '弧 / Arc'],
  ['CIRCLE', '○', '圓 / Circle'],
  ['REVISION', '☁', 'Revcloud'],
  ['SPLINE', '∿', 'Spline'],
  ['ELLIPSE', '◌', '橢圓 / Ellipse'],
  ['ELLIPSEARC', '◔', '橢圓弧 / Ellipse Arc'],
  ['INSERT', '▣+', '插入圖塊 / Insert Block'],
  ['BLOCK', '▣', '建立圖塊 / Create Block'],
  ['POINT', '•', '點 / Point'],
  ['HATCH', '▧', '填充線 / Hatch'],
  ['GRADIENT', '▧', '漸層 / Gradient'],
  ['BOUNDARY', '□', '邊界 / Boundary'],
  ['TABLE', '▦', '表格 / Table'],
  ['MTEXT', 'AT', '多行文字 / MText']
];
export const leftModify = [
  ['ERASE', '⌫', '刪除 / Erase'],
  ['COPY', '⧉', '複製 / Copy'],
  ['MIRROR', '⇆', '鏡射 / Mirror'],
  ['OFFSET', '⇉', 'Offset'],
  ['ARRAY', '▦', 'Array'],
  ['MOVE', '✥', 'Move'],
  ['ROTATE', '↻', '旋轉 / Rotate'],
  ['SCALE', '⤢', '比例 / Scale'],
  ['STRETCH', '⤡', '拉伸 / Stretch'],
  ['TRIM', '✂', '修剪 / Trim'],
  ['EXTEND', '⟶', '延伸 / Extend'],
  ['BREAKPOINT', '⌇•', '切斷於點 / Break at Point'],
  ['BREAK', '⌇', '切斷 / Break'],
  ['JOIN', '⌘', '接合 / Join'],
  ['CHAMFER', '╱', '倒角 / Chamfer'],
  ['FILLET', '╭', '圓角 / Fillet'],
  ['BLEND', '∿', '混成曲線 / Blend Curve'],
  ['EXPLODE', '✷', '分解 / Explode'],
  ['DIVIDE', '÷', '等分 / Divide']
];
export const rightA = [
  ['TT', '＋', '暫時追蹤點 / Temporary Tracking Point'],
  ['FROM', '↦', '鎖點自 / From'],
  ['ENDPOINT', '□', '鎖端點 / Endpoint'],
  ['MIDPOINT', '△', '鎖中點 / Midpoint'],
  ['INTERSECTION', '×', '鎖交點 / Intersection'],
  ['APPINT', '※', '鎖外觀交點 / Apparent Intersection'],
  ['EXTENSION', '↗', '鎖點延伸 / Extension'],
  ['CENTER', '○', '鎖圓心 / Center'],
  ['QUADRANT', '◇', '鎖圓四分點 / Quadrant'],
  ['TANGENT', '⊙', '鎖圓切點 / Tangent'],
  ['PERP', '⊥', '鎖垂直點 / Perpendicular'],
  ['PARALLEL', '∥', '鎖平行點 / Parallel'],
  ['INSERTSNAP', '▣', '鎖插入點 / Insertion'],
  ['NODE', '•', '鎖節點 / Node'],
  ['NEAREST', '⌁', '鎖最近點 / Nearest'],
  ['NON', '×', '無鎖點 / None'],
  ['OSNAPSET', '⚙', '物件鎖點設定 / Object Snap Settings'],
  ['FRONT', '▲', '置於最上方 / Bring Front'],
  ['BACK', '▼', '置於最下方 / Send Back']
];
export const rightB = [
  ['DIMLINEAR', '↔', '線性標註 / Linear Dimension'],
  ['DIMALIGNED', '⟷', '對齊標註 / Aligned Dimension'],
  ['LEADER', '↗', '引線 / Leader'],
  ['CENTERMARK', '＋', '中心標記 / Center Mark'],
  ['DIMSTYLE', 'D', '標註樣式 / Dimension Style']
];
// Centralized command metadata: keep UI enablement and direct routing intentionally separate.
export const SIDE_TOOL_COMMANDS = new Set(['TT', 'LINE', 'XLINE', 'PLINE', 'ARC', 'POLYGON', 'RECT', 'CIRCLE', 'ELLIPSE', 'ELLIPSEARC', 'SPLINE', 'DONUT', 'HATCH', 'GRADIENT', 'TEXT', 'MTEXT', 'POINT', 'TABLE', 'BLOCK', 'INSERT', 'IMAGE', 'IMAGEATTACH', 'WIPEOUT', 'BOUNDARY', 'REGION', 'REVISION', 'SKETCH', 'ERASE', 'MOVE', 'COPY', 'ROTATE', 'MIRROR', 'OFFSET', 'SCALE', 'STRETCH', 'TRIM', 'EXTEND', 'FILLET', 'CHAMFER', 'JOIN', 'EXPLODE', 'LENGTHEN', 'BREAK', 'BREAKPOINT', 'BLEND', 'DIVIDE', 'ARRAY', 'ARRAYPOLAR', 'ALIGN', 'ALIGNLEFT', 'ALIGNCENTER', 'ALIGNRIGHT', 'ALIGNTOP', 'ALIGNMIDDLE', 'ALIGNBOTTOM', 'DISTH', 'DISTV', 'GROUP', 'DIMLINEAR', 'DIMALIGNED', 'DIMANGULAR', 'DIMRADIUS', 'DIMDIAMETER', 'LEADER', 'CENTERMARK', 'MATCHPROP', 'DRAWORDER', 'PROPERTIES', 'UNGROUP', 'LOCK', 'FRONT', 'FORWARD', 'BACK', 'BACKWARD', 'ZOOMW', 'ZOOME', 'ZOOMP', 'PAN', 'PGRID', 'AXIS', 'THIRDS', 'DIAG', 'SAFEFRAME', 'BLEEDFRAME', 'POSTERPALETTE', 'POSTERSTYLE', 'COMPOSITION', 'MAKEPOSTER', 'VARIATE', 'BALANCEQA', 'POSTERSET', 'POSTERGRAMMAR', 'POSTERQA', 'POSTERREMIX', 'POSTERLOCK', 'POSTERSEED', 'POSTERBOARD', 'EXPORTBOARD', 'RATEVARIANT', 'PICKVARIANT', 'CONTACTSHEET', 'VARIANTMAN', 'CURATESET', 'MOTIF', 'POSTERMOTIF', 'ADDMOTIF', 'POSTERREFINE', 'COMPAREVARIANTS', 'MATRIXBOARD', 'EXPORTFAVORITES', 'DUPVARIANT', 'PALREFINE', 'MOTIFQA', 'PRODUCTIONMAN', 'PRODMAN', 'STYLEPRESET', 'POSTERPRESET', 'SAVEPRESET', 'EXPORTPRESETJSON', 'PRINTPACK', 'POSTERPACK', 'EXPORTPACK', 'PACKMANIFEST', 'PROOFSHEET', 'POSTERLABELS', 'FINALIZEPOSTER', 'PRODUCTIONQA', 'PACKQA', 'PACKSTATUS', 'RELEASEMAN', 'RELEASEMANAGER', 'SERIESNAME', 'GALLERYSHEET', 'GALLERYBOARD', 'ARCHIVEPACK', 'EXPORTARCHIVE', 'ARCHIVEMANIFEST', 'CATALOG', 'POSTERCATALOG', 'RELEASEQA', 'PLAD', 'POSTERDB', 'PLADGENQA', 'PLADCONTROL', 'PLADINTENSITY', 'PLADBALANCE', 'PLADRATIOQA', 'PLADBOARD', 'PLADMOTIF', 'POSTERFLOWQA', 'EXPORTGALLERYHTML', 'PACKAGEINDEX', 'EXPORTPACKAGEJSON', 'ARCHIVECOVER', 'EDITIONLABEL', 'EXPORTPOSTERDB']);
export const DIRECT_ROUTE_COMMANDS = new Set(['BREAKPOINT', 'ALIGNLEFT', 'ALIGNCENTER', 'ALIGNRIGHT', 'ALIGNTOP', 'ALIGNMIDDLE', 'ALIGNBOTTOM', 'DISTH', 'DISTV', 'GROUP', 'UNGROUP', 'PROPERTIES', 'TEXTSTYLE', 'DIMSTYLE', 'DIMLINEAR', 'DIMALIGNED', 'DIMANGULAR', 'DIMRADIUS', 'DIMDIAMETER', 'LEADER', 'CENTERMARK', 'PGRID', 'AXIS', 'THIRDS', 'DIAG', 'SAFEFRAME', 'BLEEDFRAME', 'POSTERPALETTE', 'POSTERSTYLE', 'COMPOSITION', 'MAKEPOSTER', 'VARIATE', 'SHUFFLE', 'BALANCEQA', 'COLORQA', 'DENSITYQA', 'WHITEQA', 'POSTERSET', 'POSTERGRAMMAR', 'POSTERQA', 'VARIANTMAN', 'CONTACTSHEET', 'PICKVARIANT', 'RATEVARIANT', 'EXPORTBOARD', 'POSTERBOARD', 'POSTERSEED', 'POSTERLOCK', 'POSTERREMIX', 'CURATESET', 'MOTIF', 'POSTERMOTIF', 'ADDMOTIF', 'POSTERREFINE', 'COMPAREVARIANTS', 'MATRIXBOARD', 'EXPORTFAVORITES', 'DUPVARIANT', 'PALREFINE', 'MOTIFQA', 'PRODUCTIONMAN', 'PRODMAN', 'STYLEPRESET', 'POSTERPRESET', 'SAVEPRESET', 'EXPORTPRESETJSON', 'PRINTPACK', 'POSTERPACK', 'EXPORTPACK', 'PACKMANIFEST', 'PROOFSHEET', 'POSTERLABELS', 'FINALIZEPOSTER', 'PRODUCTIONQA', 'PACKQA', 'PACKSTATUS', 'RELEASEMAN', 'RELEASEMANAGER', 'SERIESNAME', 'GALLERYSHEET', 'GALLERYBOARD', 'ARCHIVEPACK', 'EXPORTARCHIVE', 'ARCHIVEMANIFEST', 'CATALOG', 'POSTERCATALOG', 'RELEASEQA', 'PLAD', 'POSTERDB', 'IMPORTPOSTERDB', 'POSTERFLOWQA', 'EXPORTGALLERYHTML', 'PACKAGEINDEX', 'EXPORTPACKAGEJSON', 'ARCHIVECOVER', 'EDITIONLABEL']);
export const __ICAD_TOOLTIP_HOVER_DELAY_MS = 520;
export const __ICAD_TOOLTIP_COMMAND_ZH = Object.freeze({
  REVISION: '修訂雲形線',
  SPLINE: '雲形曲線',
  OFFSET: '偏移',
  ARRAY: '陣列',
  MOVE: '移動'
});

function __iCADCommandToken(command) {
  return String(command || '').trim().split(/\s+/)[0].toUpperCase()
}

function __iCADCommandTooltip(label, command) {
  const token = C.__iCADCommandToken(command),
    raw = String(label || '').trim();
  if (!token) return raw;
  if (token === 'TT' && /Temporary Tracking Point/.test(raw)) return `${raw} / ${token}`;
  let name = (raw.split(/\s*\/\s*/)[0] || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (!/[\u3400-\u9fff]/.test(name)) name = __ICAD_TOOLTIP_COMMAND_ZH[token] || name || token;
  return `${name} / ${token}`
}

function __iCADTooltipCommandFromElement(el, raw) {
  const direct = el?.dataset?.cmd || el?.dataset?.passCmd || el?.dataset?.ui20History || '';
  if (direct) return C.__iCADCommandToken(direct);
  const rhs = String(raw || '').split(/\s*\/\s*/)[1] || '';
  const m = rhs.trim().match(/^([A-Z][A-Z0-9_]*(?:\s+AS)?)(?=$|[\s·、,(（])/);
  return m ? m[1].replace(/\s+/g, '') : ''
}

function __iCADTooltipText(el) {
  const raw = String(el?.dataset?.tip || '').trim(),
    command = C.__iCADTooltipCommandFromElement(el, raw);
  return command ? C.__iCADCommandTooltip(raw, command) : raw
}
export function topCommandFor(label, gi, ii) {
  const key = String(label || '').toUpperCase();
  const map = {
    '▣': 'SAVE',
    '◫': 'OPEN',
    '□': 'RECT',
    '▤': 'PROPERTIES',
    '↶': 'ZOOMP',
    '↷': 'ZOOME',
    '⛃': 'PAPERFIT',
    '⌖': 'QA',
    '✎': 'LINE',
    '⇤': 'ALIGNLEFT',
    '⇥': 'ALIGNRIGHT',
    '↔': 'DISTH',
    '↕': 'DISTV',
    '◧': 'FILL',
    '●': 'COLORPANEL',
    '⊙': 'LINEWEIGHT',
    '☰': 'LAYER INFO',
    '☀': 'COLORPANEL',
    '☼': 'LINEWEIGHT',
    '🔒': 'LOCK',
    '155': 'COLOR #1e8dd6',
    'CON...NUOU': 'LINETYPE CONTINUOUS',
    'LTS': 'LTSCALE',
    'TXT': 'TEXTSIZE',
    'DIM': 'DIMSTYLE',
    'A4': 'PAPER A4',
    'SVG': 'EXPORTSVG',
    'PNG': 'PNG300',
    'PLAD': 'PLAD',
    'PDB': 'POSTERDB',
    'CTL': 'PLADCONTROL',
    'PG': 'POSTERGRAMMAR',
    'PAL': 'POSTERPALETTE',
    'CMP': 'COMPOSITION',
    'POST': 'MAKEPOSTER',
    'VAR': 'VARIATE',
    'VM': 'VARIANTMAN',
    'CS': 'CONTACTSHEET',
    'PICK': 'PICKVARIANT',
    'CUR': 'CURATESET',
    'MTF': 'MOTIF',
    'REF': 'POSTERREFINE',
    'MAT': 'MATRIXBOARD',
    'PQA': 'POSTERQA',
    'PRD': 'PRODUCTIONMAN',
    'PACK': 'PRINTPACK',
    'PRE': 'STYLEPRESET',
    'PROOF': 'PROOFSHEET',
    'FIN': 'FINALIZEPOSTER',
    'REL': 'RELEASEMAN',
    'GAL': 'GALLERYSHEET',
    'ARC': 'ARCHIVEPACK',
    'CAT': 'CATALOG'
  };
  if (label === 'ByLayer' && gi === 2 && ii === 0) return 'COLOR BYLAYER';
  if (label === 'ByLayer' && gi === 2 && ii === 2) return 'LINEWEIGHT BYLAYER';
  return map[label] || 'PROPERTIES';
}
export function topTipFor(label, cmd) {
  return C.__iCADCommandTooltip(label, C.cmd)
}

function __iCADClassicBuildTop() {
  let html = '';
  for (let gi = 0; gi < topGroups.length; gi++) {
    const g = topGroups[gi];
    html += '<span class="group">';
    for (let ii = 0; ii < g.length; ii++) {
      const it = g[ii],
        cmd = topCommandFor(it, gi, ii),
        tipText = topTipFor(it, cmd);
      if (String(it).includes('ByLayer') || String(it).includes('CON')) html += `<button class="drop classic-cmd" data-cmd="${cmd}" data-tip="${tipText}">${it}</button>`;
      else if (it === '155') html += `<button class="colorchip classic-cmd" data-cmd="${cmd}" data-tip="${tipText}"><span class="chip" id="TOP_COLOR_CHIP"></span><span id="TOP_COLOR_TEXT">155</span></button>`;
      else if (['LTS', 'TXT', 'DIM', 'A4', 'PLAD', 'PDB', 'CTL', 'PG', 'PAL', 'CMP', 'POST', 'VAR', 'VM', 'CS', 'PICK', 'CUR', 'MTF', 'REF', 'MAT', 'PQA'].includes(it)) html += `<button class="drop narrow classic-cmd" data-cmd="${cmd}" data-tip="${tipText}">${it}</button>`;
      else html += `<button class="ico classic-cmd" data-cmd="${cmd}" data-tip="${tipText}" aria-label="${tipText}">${it}</button>`
    }
    html += '</span>'
  }
  $('#topbar').innerHTML = html;
  setTimeout(R.updateTopbarProps, 0)
}
/* iCAD Core Consolidation: one top-toolbar renderer registry. */
export const __iCADTopRenderers = [];

function __iCADRegisterTopRenderer(name, fn) {
  if (typeof fn !== 'function') throw Error('top renderer requires function');
  __iCADTopRenderers.push({
    name: String(name),
    fn
  });
  return fn
}

function __iCADCurrentTopRenderer() {
  return __iCADTopRenderers.length ? __iCADTopRenderers[__iCADTopRenderers.length - 1].fn : C.__iCADClassicBuildTop
}

function buildTop(...args) {
  return C.__iCADCurrentTopRenderer()(...args)
}
window.__iCAD_TOP_RENDERER_REGISTRY__ = {
  register: C.__iCADRegisterTopRenderer,
  current: () => __iCADTopRenderers.at(-1)?.name || 'classic',
  list: () => __iCADTopRenderers.map(x => x.name)
};

function buildSide(sel, a, b, ca, cb) {
  let h = '<div class="vsep"></div>';
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const l = a[i],
      r = b[i],
      row = i + 1;
    if (l) h += btn(l, ca, 1, row);
    else h += `<div style="grid-column:1;grid-row:${row}"></div>`;
    if (r) h += btn(r, cb, 3, row);
    else h += `<div style="grid-column:3;grid-row:${row}"></div>`;
  }
  $(sel).innerHTML = h
}
export function btn(d, c, col, row) {
  const active = SIDE_TOOL_COMMANDS.has(d[0]),
    tipText = C.__iCADCommandTooltip(d[2], d[0]);
  return `<button class="tool ${c} ${active?'':'off'}" style="grid-column:${col};grid-row:${row}" data-cmd="${d[0]}" data-tip="${tipText}" aria-label="${tipText}"><span>${d[1]}</span></button>`
}
R.buildTop();
R.buildSide('#leftTools', leftDraw, leftModify, 'draw', 'modify');
R.buildSide('#rightTools', rightA, rightB, 'dim', 'prop');
document.querySelectorAll('[title]').forEach(el => {
  el.dataset.tip = el.getAttribute('title');
  el.removeAttribute('title')
});
export function placeTip(e) {
  const pad = 12;
  tip.style.left = '0px';
  tip.style.top = '0px';
  const w = tip.offsetWidth || 120,
    h = tip.offsetHeight || 20;
  let x = e.clientX + pad,
    y = e.clientY + pad;
  if (x + w > window.innerWidth - 4) x = e.clientX - w - pad;
  if (y + h > window.innerHeight - 4) y = e.clientY - h - pad;
  tip.style.left = Math.max(4, x) + 'px';
  tip.style.top = Math.max(4, y) + 'px';
}
S.__iCADTooltipTimer = 0;
S.__iCADTooltipTarget = null;
S.__iCADTooltipPoint = {
  clientX: 0,
  clientY: 0
};

function __iCADHideTooltip() {
  if (S.__iCADTooltipTimer) {
    clearTimeout(S.__iCADTooltipTimer);
    S.__iCADTooltipTimer = 0
  }
  S.__iCADTooltipTarget = null;
  tip.style.display = 'none'
}
document.body.addEventListener('mouseover', e => {
  const t = e.target.closest('[data-tip]');
  if (!t || t === S.__iCADTooltipTarget) return;
  if (S.__iCADTooltipTimer) clearTimeout(S.__iCADTooltipTimer);
  S.__iCADTooltipTarget = t;
  S.__iCADTooltipPoint = {
    clientX: e.clientX,
    clientY: e.clientY
  };
  tip.style.display = 'none';
  S.__iCADTooltipTimer = setTimeout(() => {
    S.__iCADTooltipTimer = 0;
    const current = S.__iCADTooltipTarget;
    if (!current || !current.isConnected) return;
    tip.textContent = C.__iCADTooltipText(current);
    tip.style.display = 'block';
    placeTip(S.__iCADTooltipPoint)
  }, __ICAD_TOOLTIP_HOVER_DELAY_MS)
});
document.body.addEventListener('mousemove', e => {
  if (!S.__iCADTooltipTarget) return;
  S.__iCADTooltipPoint = {
    clientX: e.clientX,
    clientY: e.clientY
  };
  if (tip.style.display === 'block') placeTip(S.__iCADTooltipPoint)
});
document.body.addEventListener('mouseout', e => {
  const t = e.target.closest('[data-tip]');
  if (!t) return;
  if (e.relatedTarget && t.contains(/** @type {Node} */ (e.relatedTarget))) return;
  if (t === S.__iCADTooltipTarget) C.__iCADHideTooltip()
});
export function resize() {
  S.W = wrap.clientWidth;
  S.H = wrap.clientHeight;
  canvas.width = S.W * dpr;
  canvas.height = S.H * dpr;
  canvas.style.width = S.W + 'px';
  canvas.style.height = S.H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  GS.updateCompactMode();
  if (typeof R.draw === 'function') R.draw()
}
S.resizeRaf = 0;
export function scheduleResize() {
  cancelAnimationFrame(S.resizeRaf);
  S.resizeRaf = requestAnimationFrame(() => {
    S.resizeRaf = 0;
    resize()
  })
}
addEventListener('resize', scheduleResize, {
  passive: true
});
export function scr(p) {
  if (S.viewportRenderTarget) return C.viewportModelScr(p, S.viewportRenderTarget);
  if (S.currentSpace === 'LAYOUT' && S.viewportEdit) return C.viewportModelScr(p, C.currentViewport());
  return {
    x: p.x * S.view.s + S.view.x,
    y: p.y * S.view.s + S.view.y
  }
}
export function wrd(x, y) {
  if (S.currentSpace === 'LAYOUT' && S.viewportEdit) return C.viewportModelWrd(x, y, C.currentViewport());
  return {
    x: (x - S.view.x) / S.view.s,
    y: (y - S.view.y) / S.view.s
  }
}
export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}
export function spaceLabel() {
  return S.viewportEdit ? 'MSPACE' : S.currentSpace
}
export function log(t) {
  hist.textContent = '指令: ' + t;
  note.textContent = t
}
export function snapGrid(p) {
  if (!S.flags.SNAP) return p;
  return typeof G.navGridPoint === 'function' ? G.navGridPoint(p) : {
    x: Math.round(p.x / S.grid) * S.grid,
    y: Math.round(p.y / S.grid) * S.grid
  }
}
export const osnapLabels = {
  ENDPOINT: '端點',
  MIDPOINT: '中點',
  CENTER: '中心點',
  NODE: '節點',
  QUADRANT: '四分點',
  INTERSECTION: '交點',
  EXTENSION: '延伸',
  PERP: '垂直點',
  GEOCENTER: '幾何中心',
  INSERTSNAP: '插入點',
  TANGENT: '相切點',
  NEAREST: '最近點',
  APPINT: '外觀交點',
  PARALLEL: '平行'
};
export const osnapTypeMap = {
  END: 'ENDPOINT',
  MID: 'MIDPOINT',
  CEN: 'CENTER',
  NODE: 'NODE',
  QUAD: 'QUADRANT',
  INT: 'INTERSECTION',
  EXT: 'EXTENSION',
  PERP: 'PERP',
  TAN: 'TANGENT',
  NEA: 'NEAREST',
  APP: 'APPINT',
  PAR: 'PARALLEL',
  INS: 'INSERTSNAP',
  GCE: 'GEOCENTER'
};
export function loadCadTrackingSettings() {
  try {
    const saved = JSON.parse(icadStorage.getItem(storageKeys.cadStatus) || '{}');
    if (saved.flags) {
      for (const k of ['OSNAP', 'POLAR', 'OTRACK'])
        if (typeof saved.flags[k] === 'boolean') S.flags[k] = saved.flags[k]
    }
    if (saved.polarSettings) Object.assign(S.polarSettings, saved.polarSettings);
    if (saved.draftingAppSettings) Object.assign(draftingAppSettings, saved.draftingAppSettings);
    if (Number.isFinite(Number(draftingAppSettings.polarAngle))) S.polarSettings.angle = Number(draftingAppSettings.polarAngle);
    /* One-shot Object Snap modifiers are transient and never survive reload. */
    S.osnapMode = 'PERSISTENT';
  } catch (e) {
    /* 合理忽略：可選設定/中繼資料解析，失敗用預設值 */
  }
  try {
    const saved = JSON.parse(icadStorage.getItem(storageKeys.osnapSettings) || '{}');
    S.osnapSettings = {
      ...yuanOsnapPreset,
      ...saved
    }
  } catch (e) {
    S.osnapSettings = {
      ...yuanOsnapPreset
    }
  }
  draftingAppSettings.aperturePx = Math.max(1, Math.min(50, Number(draftingAppSettings.aperturePx) || 12));
  S.polarSettings.angle = Math.max(.0001, Number(S.polarSettings.angle) || 45);
  draftingAppSettings.polarAngle = S.polarSettings.angle;
  if (typeof C.snapMagnetConfig !== 'undefined') {
    C.snapMagnetConfig.acquirePx = draftingAppSettings.aperturePx;
    C.snapMagnetConfig.releasePx = Math.max(draftingAppSettings.aperturePx + 4, Math.round(draftingAppSettings.aperturePx * 1.5))
  }
}
export function saveCadTrackingSettings() {
  try {
    draftingAppSettings.polarAngle = Math.max(.0001, Number(S.polarSettings.angle) || 45);
    const overrideState = window.__iCAD_OSNAP_OVERRIDE_PERSISTENCE_STATE__?.(),
      persistentOsnap = overrideState?.active ? !!overrideState.flagsOSNAP : !!S.flags.OSNAP;
    icadStorage.setItem(storageKeys.cadStatus, JSON.stringify({
      flags: {
        OSNAP: persistentOsnap,
        POLAR: !!S.flags.POLAR,
        OTRACK: !!S.flags.OTRACK
      },
      polarSettings: {
        angle: draftingAppSettings.polarAngle
      },
      draftingAppSettings,
      osnapMode: 'PERSISTENT'
    }));
    icadStorage.setItem(storageKeys.osnapSettings, JSON.stringify(S.osnapSettings))
  } catch (e) {
    window.__iCAD_ERROR_CHANNEL_V1__?.report('004-02-grammar-shell-mode:254', e)
  }
}

function updateStatusToggles() {
  ['GRID', 'SNAP', 'ORTHO', 'POLAR', 'OSNAP', 'OTRACK'].forEach(k => $('#' + k)?.classList.toggle('active', !!S.flags[k]));
  document.querySelector('.polar-split')?.classList.toggle('active', !!S.flags.POLAR);
  document.querySelector('.osnap-split')?.classList.toggle('active', !!S.flags.OSNAP);
}
export function osnapSettingAllows(type) {
  const k = osnapTypeMap[type] || type;
  return !!S.osnapSettings[k]
}
export function resetOsnapToYuanPreset() {
  S.osnapSettings = {
    ...yuanOsnapPreset
  };
  S.osnapMode = 'PERSISTENT';
  S.flags.OSNAP = true;
  saveCadTrackingSettings();
  R.updateStatusToggles();
  R.renderOsnapPanel();
  log('OSNAP preset: Yuan CAD')
}

function renderOsnapPanel(x = null, y = null) {
  if (!osnapPanel) return;
  const keys = ['ENDPOINT', 'MIDPOINT', 'CENTER', 'NODE', 'QUADRANT', 'INTERSECTION', 'EXTENSION', 'PERP', 'GEOCENTER', 'INSERTSNAP', 'TANGENT', 'NEAREST', 'APPINT', 'PARALLEL'];
  osnapPanel.innerHTML = `<div class="panel-title">物件鎖點設定｜常駐 OSNAP</div><div class="panel-grid">${keys.map(k=>`<label><input type="checkbox" data-osnap-key="${k}" ${S.osnapSettings[k]?'checked':''}> ${osnapLabels[k]||k}</label>`).join('')}</div><div class="panel-actions"><button data-osnap-act="yuan">Yuan</button><button data-osnap-act="all">全選</button><button data-osnap-act="none">清除</button><button data-osnap-act="close">關閉</button></div>`;
  osnapPanel.querySelectorAll('[data-osnap-key]').forEach(ch => ch.addEventListener('change', () => {
    S.osnapSettings[ch.dataset.osnapKey] = ch.checked;
    S.osnapMode = 'PERSISTENT';
    S.flags.OSNAP = true;
    saveCadTrackingSettings();
    R.updateStatusToggles();
    log('OSNAP setting: ' + Object.keys(S.osnapSettings).filter(k => S.osnapSettings[k]).join(' / '))
  }));
  osnapPanel.querySelectorAll('[data-osnap-act]').forEach(b => b.addEventListener('click', () => {
    const a = b.dataset.osnapAct;
    if (a === 'yuan') resetOsnapToYuanPreset();
    if (a === 'all') {
      Object.keys(S.osnapSettings).forEach(k => S.osnapSettings[k] = true);
      saveCadTrackingSettings();
      R.renderOsnapPanel();
      log('OSNAP: all persistent modes on')
    }
    if (a === 'none') {
      Object.keys(S.osnapSettings).forEach(k => S.osnapSettings[k] = false);
      saveCadTrackingSettings();
      R.renderOsnapPanel();
      log('OSNAP: persistent modes cleared')
    }
    if (a === 'close') closeOsnapPanel()
  }));
  if (x !== null && y !== null) {
    osnapPanel.style.left = Math.max(4, Math.min(x, window.innerWidth - 270)) + 'px';
    osnapPanel.style.top = Math.max(4, Math.min(y, window.innerHeight - 360)) + 'px'
  }
  osnapPanel.style.display = 'block';
}

function openOsnapPanel(e) {
  e?.preventDefault?.();
  e?.stopPropagation?.();
  R.renderOsnapPanel(e?.clientX || window.innerWidth - 290, e?.clientY || window.innerHeight - 260)
}
export function closeOsnapPanel() {
  if (osnapPanel) osnapPanel.style.display = 'none'
}
export function temporaryTrackingCanArm() {
  try {
    const C = window.__iCAD_COMMAND_INTERACTION_V05__ || window.__iCAD_COMMAND_INTERACTION_V01__,
      st = C?.state,
      p = st?.prompt,
      t = String(p?.inputType || '').toLowerCase();
    if (st?.active) return ['point', 'point-or-angle', 'distance-or-point', 'angle-or-point'].includes(t);
    return typeof G.v31ExpectsPoint === 'function' && G.v31ExpectsPoint()
  } catch (e) {
    return false
  }
}
export function clearTemporaryTrackingPoint(reason = 'clear') {
  const had = !!S.draftingTransient.temporaryTrackingArmed || !!S.draftingTransient.temporaryTrackingPoint;
  S.draftingTransient.temporaryTrackingArmed = false;
  S.draftingTransient.temporaryTrackingPoint = null;
  S.osnapTrackPoints = S.osnapTrackPoints.filter(t => !t.temporary);
  if (had) {
    showTrackGuides?.(null)
  }
  return had
}
export function beginTemporaryTrackingPoint() {
  if (!temporaryTrackingCanArm()) {
    clearTemporaryTrackingPoint('not-point-prompt');
    log('TT: available only while a command is requesting a point');
    return false
  }
  clearTemporaryTrackingPoint('rearm');
  S.draftingTransient.temporaryTrackingArmed = true;
  log('TT: specify temporary tracking point');
  return true
}
export function acceptTemporaryTrackingPoint(p) {
  if (!S.draftingTransient.temporaryTrackingArmed || !p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
  const q = {
    x: Number(p.x),
    y: Number(p.y)
  };
  S.draftingTransient.temporaryTrackingArmed = false;
  S.draftingTransient.temporaryTrackingPoint = C.cloneObj(q);
  S.osnapTrackPoints = S.osnapTrackPoints.filter(t => !t.temporary);
  S.osnapTrackPoints.push({
    key: `TT|${q.x.toFixed(6)},${q.y.toFixed(6)}`,
    p: C.cloneObj(q),
    type: 'TT',
    entity: -1,
    at: Date.now(),
    temporary: true
  });
  S.temp = null;
  S.ghost = null;
  showTrackGuides?.(null);
  R.draw?.();
  log(`TT: temporary tracking point ${q.x.toFixed(4)}, ${q.y.toFixed(4)}`);
  return true
}
export function rememberOsnapTrack(s) {
  if (!s?.pt) return;
  C.draftingRegisterExtensionSource(s);
  if (!S.flags.OTRACK) return;
  const p = s.pt,
    key = `${p.x.toFixed(6)},${p.y.toFixed(6)}`;
  const now = Date.now(),
    old = S.osnapTrackPoints.find(t => t.key === key);
  if (old) {
    old.at = now;
    old.type = s.type;
    return
  }
  S.osnapTrackPoints.push({
    key,
    p: C.cloneObj(p),
    type: s.type,
    entity: s.entity,
    at: now
  });
  if (S.osnapTrackPoints.length > 7) S.osnapTrackPoints.shift()
}
export function applyObjectTrack(p) {
  const temporaryActive = !!S.draftingTransient.temporaryTrackingPoint;
  if ((!S.flags.OTRACK && !temporaryActive) || !S.osnapTrackPoints.length) return null;
  let best = null,
    bd = Math.max(2, Number(draftingAppSettings.aperturePx) || 12) / Math.max(.001, S.view.s),
    now = Date.now();
  S.osnapTrackPoints = S.osnapTrackPoints.filter(t => now - t.at < 18000);
  const consider = (pt, type, axis, origin, d) => {
    if (d < bd) {
      bd = d;
      best = {
        pt,
        type,
        axis,
        origin
      }
    }
  };
  for (const t of S.osnapTrackPoints) {
    const dx = Math.abs(p.x - t.p.x),
      dy = Math.abs(p.y - t.p.y);
    consider({
      x: t.p.x,
      y: p.y
    }, 'OTRACK X', 'x', t.p, dx);
    consider({
      x: p.x,
      y: t.p.y
    }, 'OTRACK Y', 'y', t.p, dy);
    if (S.flags.POLAR && (Number(draftingAppSettings.polarMode) || 0) & 2) {
      const u0 = S.currentSpace === 'LAYOUT' && !S.viewportEdit ? t.p : G.navWorldToUcs(t.p),
        u = S.currentSpace === 'LAYOUT' && !S.viewportEdit ? p : G.navWorldToUcs(p),
        inc = Math.max(.0001, Number(S.polarSettings.angle) || 45),
        a = Math.atan2(u.y - u0.y, u.x - u0.x),
        deg = a * 180 / Math.PI,
        near = Math.round(deg / inc) * inc,
        r = Math.hypot(u.x - u0.x, u.y - u0.y),
        rad = near * Math.PI / 180,
        qU = {
          x: u0.x + Math.cos(rad) * r,
          y: u0.y + Math.sin(rad) * r
        },
        q = S.currentSpace === 'LAYOUT' && !S.viewportEdit ? qU : G.navUcsToWorld(qU),
        d = dist(p, q);
      consider(q, `OTRACK ${((near%360)+360)%360}°`, 'polar', t.p, d)
    }
  }
  return best
}
export function applyPolarTrack(p) {
  if (typeof G.navPolarTrack === 'function') return G.navPolarTrack(p);
  if (!S.flags.POLAR || !S.basePoint) return null;
  const dx = p.x - S.basePoint.x,
    dy = p.y - S.basePoint.y,
    r = Math.hypot(dx, dy);
  if (r < 1e-6) return null;
  const inc = Math.max(1, Number(S.polarSettings.angle) || 45),
    ang = Math.atan2(dy, dx),
    deg = (ang * 180 / Math.PI + 360) % 360,
    near = Math.round(deg / inc) * inc,
    diff = Math.abs(((deg - near + 540) % 360) - 180);
  if (diff > 7.5) return null;
  const a = near * Math.PI / 180;
  return {
    pt: {
      x: S.basePoint.x + Math.cos(a) * r,
      y: S.basePoint.y + Math.sin(a) * r
    },
    type: `POLAR ${near%360}°`,
    angle: near % 360
  }
}
export function showTrackGuides(info) {
  if (!trackx || !tracky) return;
  trackx.style.display = tracky.style.display = 'none';
  trackx.style.left = '0';
  trackx.style.width = '100%';
  trackx.style.transform = '';
  trackx.style.transformOrigin = '50% 50%';
  tracky.style.top = '0';
  tracky.style.height = '100%';
  if (!info) return;
  const pt = scr(info.origin || info.pt);
  if (info.axis === 'x') {
    tracky.style.left = pt.x + 'px';
    tracky.style.display = 'block'
  } else if (info.axis === 'y') {
    trackx.style.top = pt.y + 'px';
    trackx.style.display = 'block'
  } else if (info.axis === 'parallel' && info.direction) {
    const d = info.direction,
      a = Math.atan2(Number(d.y) || 0, Number(d.x) || 0),
      span = Math.max(200, Math.hypot(wrap.clientWidth || 0, wrap.clientHeight || 0) * 2);
    trackx.style.left = (pt.x - span / 2) + 'px';
    trackx.style.top = pt.y + 'px';
    trackx.style.width = span + 'px';
    trackx.style.transform = `rotate(${a}rad)`;
    trackx.style.display = 'block'
  }
}
export const namedColors = {
  WHITE: '#ffffff',
  BLACK: '#000000',
  RED: '#ff3b30',
  GREEN: '#34c759',
  BLUE: '#0a84ff',
  CYAN: '#64d2ff',
  YELLOW: '#ffd60a',
  MAGENTA: '#ff2d55',
  ORANGE: '#ff9f0a',
  GRAY: '#8e8e93',
  GREY: '#8e8e93',
  PAPER: '#f4f1e8',
  INK: '#111111'
};
export const posterPalettes = {
  MONO: ['#ffffff', '#d9d9d9', '#8e8e93', '#333333', '#000000'],
  BLUEPRINT: ['#7fc7ff', '#1e8dd6', '#0a2a43', '#ffffff', '#ffd660'],
  POSTER: ['#ff3b30', '#ff9f0a', '#ffd60a', '#34c759', '#0a84ff', '#ff2d55'],
  PAPER: ['#f4f1e8', '#e7dcc7', '#c9daf8', '#cfe2f3', '#222222'],
  MUSEUM: ['#f7f4ec', '#ded7c6', '#9aa6b2', '#2b2b2b', '#b4573f']
};
export function normalizeColor(v) {
  let s = String(v || '').trim();
  if (!s) return null;
  const u = s.toUpperCase();
  if (['BYLAYER', 'BYL'].includes(u)) return 'BYLAYER';
  if (['BYBLOCK', 'BYB'].includes(u)) return 'BYBLOCK';
  if (namedColors[u]) return namedColors[u];
  if (/^#?[0-9A-F]{6}$/i.test(s)) return s.startsWith('#') ? s : '#' + s;
  if (/^rgb\(/i.test(s) || /^rgba\(/i.test(s)) return s;
  return null;
}
export function layerRecord(name) {
  name = String(name || S.layers.current || '0').toUpperCase();
  return S.layers.items[name] || S.layers.items['0']
}
export function resolveColor(v, o = null, context = null) {
  const r = window.__iCAD_EFFECTIVE_PROPERTY_RESOLVER__;
  if (r) return r.resolveEffectiveColor(o || {
    color: v,
    layer: S.layers.current
  }, context || o?._blockContext || null, {
    value: v
  });
  const n = normalizeColor(v);
  if (n && n !== 'BYLAYER' && n !== 'BYBLOCK') return n;
  if (o) {
    const l = layerRecord(C.ensureObjectLayer(o));
    return l.color || '#ffffff'
  }
  const l = layerRecord(S.layers.current || '0');
  return l.color || '#ffffff'
}
export function objectColor(o) {
  const c = resolveColor(o?.color || 'BYLAYER', o);
  if (S.viewportRenderTarget && S.currentSpace === 'LAYOUT' && /^#(?:fff|ffffff)$/i.test(String(c))) return '#111111';
  return c;
}

function resolveLineweight(o, context = null) {
  const r = window.__iCAD_EFFECTIVE_PROPERTY_RESOLVER__;
  if (r) return r.resolveEffectiveLineweight(o, context || o?._blockContext || null);
  let v = o?.lw;
  if (v === 'BYLAYER' || v === 'BYBLOCK' || v === undefined || v === null) {
    v = layerRecord(C.ensureObjectLayer(o)).lineweight || 1
  }
  v = parseFloat(v);
  return Number.isFinite(v) && v > 0 ? v : 1
}

function resolveLineType(o, context = null) {
  const r = window.__iCAD_EFFECTIVE_PROPERTY_RESOLVER__;
  if (r) return r.resolveEffectiveLinetype(o, context || o?._blockContext || null);
  let v = String(o?.linetype || S.state.linetype || 'CONTINUOUS').toUpperCase();
  if (v === 'BYLAYER' || v === 'BYBLOCK') v = layerRecord(C.ensureObjectLayer(o)).linetype || 'CONTINUOUS';
  return v
}
export function lineTypeDash(type, scale = 1) {
  const k = Math.max(1, scale || 1);
  type = String(type || 'CONTINUOUS').toUpperCase();
  if (['DASH', 'DASHED'].includes(type)) return [8 * k, 5 * k];
  if (['DOT', 'DOTTED'].includes(type)) return [1 * k, 5 * k];
  if (['CENTER', 'CENTER2'].includes(type)) return [14 * k, 4 * k, 3 * k, 4 * k];
  if (['PHANTOM'].includes(type)) return [16 * k, 4 * k, 3 * k, 4 * k, 3 * k, 4 * k];
  if (['HIDDEN', 'HIDDEN2'].includes(type)) return [6 * k, 4 * k];
  if (['DASHDOT', 'DASHDOT2'].includes(type)) return [12 * k, 4 * k, 1 * k, 4 * k];
  const custom = S.linetypeDefinitions?.[type]?.pattern;
  if (Array.isArray(custom) && custom.length) return custom.map(v => Math.max(.01, Math.abs(Number(v) || 0)) * k);
  return []
}
export function effectiveLtscale() {
  const n = Number(S.state?.ltscale);
  return Number.isFinite(n) && n > 0 ? n : 1
}
export function applyLineType(rc, o, scale = 1) {
  const dash = lineTypeDash(R.resolveLineType(o), scale * effectiveLtscale());
  rc.setLineDash(dash)
}

function updateTopbarProps() {
  const col = resolveColor(S.state.color || 'BYLAYER');
  const chip = $('#TOP_COLOR_CHIP'),
    txt = $('#TOP_COLOR_TEXT');
  if (chip) chip.style.background = col;
  if (txt) txt.textContent = (String(S.state.color).toUpperCase() === 'BYLAYER') ? 'ByL' : col.replace('#', '').slice(0, 3).toUpperCase();
}

function applyDefaults(o) {
  if (!o) return o;
  if (!o.color) o.color = S.state.color || 'BYLAYER';
  if (o.lw === undefined || o.lw === null) o.lw = S.state.lw || 'BYLAYER';
  if (!o.linetype) o.linetype = S.state.linetype || 'BYLAYER';
  C.ensureObjectLayer(o);
  return o
}
export function currentPropertyTx(label, fn) {
  historyPrepare(label);
  try {
    fn();
    R.historyCommit()
  } catch (e) {
    historyRollback();
    throw e
  }
  R.updateTopbarProps();
  R.draw()
}
export function setCurrentColor(v) {
  const c = normalizeColor(v);
  if (!c) {
    log(`COLOR current ${S.state.color}. Use COLOR RED / #336699 / BYLAYER`);
    return false
  }
  if (String(S.state.color) === String(c)) return true;
  currentPropertyTx('Current Color', () => {
    S.state.color = c
  });
  log('COLOR current: ' + c);
  return true
}
export function setCurrentLineweight(v) {
  let next;
  if (!v || String(v).toUpperCase() === 'BYLAYER') next = 'BYLAYER';
  else {
    const n = parseFloat(v);
    if (!Number.isFinite(n) || n < 0) {
      log('LINEWEIGHT: use LW 0 / 0.25 / 0.5 / 1 / 2 / 3 / BYLAYER');
      return false
    }
    next = Math.min(20, n)
  }
  if (String(S.state.lw) === String(next)) return true;
  currentPropertyTx('Current Lineweight', () => {
    S.state.lw = next
  });
  log('LINEWEIGHT current: ' + S.state.lw);
  return true
}
export function setCurrentLineType(v) {
  let u = String(v || '').toUpperCase();
  if (!u) {
    log(`LINETYPE current ${S.state.linetype}. Use CONTINUOUS / DASHED / CENTER / DOT / PHANTOM / BYLAYER`);
    return false
  }
  let next;
  if (u === 'BYLAYER') next = 'BYLAYER';
  else if (['CONTINUOUS', 'DASHED', 'DASH', 'CENTER', 'DOT', 'DOTTED', 'PHANTOM'].includes(u)) next = (u === 'DASH' ? 'DASHED' : u === 'DOTTED' ? 'DOT' : u);
  else {
    log('LINETYPE: use CONTINUOUS / DASHED / CENTER / DOT / PHANTOM');
    return false
  }
  if (String(S.state.linetype) === String(next)) return true;
  currentPropertyTx('Current Linetype', () => {
    S.state.linetype = next
  });
  log('LINETYPE current: ' + S.state.linetype);
  return true
}

function propertiesInfo() {
  const sel = [...S.selected].filter(i => S.objects[i]);
  if (!sel.length) {
    log(`PROPERTIES current: layer ${S.layers.current}, color ${S.state.color}, lw ${S.state.lw}, linetype ${S.state.linetype}, space ${spaceLabel()}`);
    return
  }
  const types = [...new Set(sel.map(i => S.objects[i].type))].join('/');
  const layersUsed = [...new Set(sel.map(i => C.ensureObjectLayer(S.objects[i])))].join('/');
  log(`PROPERTIES selected ${sel.length}: ${types}, layer ${layersUsed}, current color ${S.state.color}, lw ${S.state.lw}, linetype ${S.state.linetype}`);
}
export function isLayoutObjectEditing() {
  return S.currentSpace === 'LAYOUT' && !S.viewportEdit
}
export function currentLayoutObjects() {
  const lay = R.getActiveLayout();
  if (!Array.isArray(lay.layoutObjects)) lay.layoutObjects = [];
  return lay.layoutObjects
}
export function activeEditObjects() {
  return isLayoutObjectEditing() ? currentLayoutObjects() : S.objects
}
export function activeObjectAt(i) {
  return activeEditObjects()[i]
}
export function activeObjectCount() {
  return activeEditObjects().length
}
export function activeSelectionLabel() {
  return isLayoutObjectEditing() ? 'layout object' : 'object'
}
export function activeHit(p) {
  return isLayoutObjectEditing() ? C.hitLayoutObject(p) : C.hit(p)
}
export function activeSelectedObjects() {
  const arr = activeEditObjects();
  return [...S.selected].filter(i => arr[i]).map(i => arr[i])
}
export function eraseObjectProtected(o) {
  if (!o) return true;
  const lr = layerRecord(C.ensureObjectLayer(o));
  return R.isObjectLocked(o) || lr?.frozen === true || lr?.visible === false
}
export function eraseActiveSelection(label = 'ERASE') {
  const arr = activeEditObjects(),
    ids = [...new Set([...S.selected].map(Number).filter(i => Number.isInteger(i) && i >= 0 && i < arr.length))],
    erasable = [],
    blocked = [];
  for (const i of ids) {
    const o = arr[i];
    (eraseObjectProtected(o) ? blocked : erasable).push(i)
  }
  if (!erasable.length) {
    if (blocked.length) log(`ERASE: ${blocked.length} protected object(s) not erased`);
    else log('ERASE: no objects selected');
    R.draw();
    return {
      erased: 0,
      blocked: blocked.length
    }
  }
  historyPrepare(label);
  for (const i of erasable.sort((a, b) => b - a)) arr.splice(i, 1);
  S.selected.clear();
  S.selectionCycle = {
    x: NaN,
    y: NaN,
    indices: [],
    cursor: 0,
    time: 0
  };
  S.modelGripHover = null;
  S.modelGripDrag = null;
  S.layoutGripDrag = null;
  S.v31GripSession = null;
  if (typeof G.v313ClearHot === 'function') G.v313ClearHot();
  if (S.lastCreatedIndex >= arr.length) S.lastCreatedIndex = arr.length - 1;
  R.historyCommit();
  R.draw();
  log(`ERASE: ${erasable.length} erased${blocked.length?` / ${blocked.length} protected`:''}`);
  return {
    erased: erasable.length,
    blocked: blocked.length
  }
}
export function eraseSelectHit(i) {
  const arr = activeEditObjects();
  if (!Number.isInteger(i) || i < 0 || i >= arr.length) {
    log('ERASE: select objects / Enter to finish');
    return false
  }
  if (eraseObjectProtected(arr[i])) {
    log('ERASE: object or layer protected');
    return false
  }
  S.selected.add(i);
  R.draw();
  log(`ERASE: ${S.selected.size} selected / Enter or Space to erase`);
  return true
}
export function propertyAdapter() {
  return window.__iCAD_PROPERTIES_ADAPTER_V01__ || window.__iCAD_OBJECT_MANAGEMENT_V01__?.propertiesAdapter || null
}
export function applyCurrentPropertiesToSelected() {
  const a = propertyAdapter();
  if (!a) {
    log('APPLYPROP: canonical PropertiesAdapter unavailable');
    return false
  }
  const r = a.applyMany({
    color: S.state.color,
    lineweight: S.state.lw,
    linetype: S.state.linetype
  });
  log(r.ok ? `APPLYPROP: ${r.objects} ${activeSelectionLabel()}(s) updated` : `APPLYPROP: ${r.error}`);
  return !!r.ok
}
export function makeSelectedByLayer() {
  if (!S.selected.size) {
    if (S.state.color === 'BYLAYER' && S.state.linetype === 'BYLAYER' && S.state.lw === 'BYLAYER') return true;
    currentPropertyTx('Current ByLayer', () => {
      S.state.color = 'BYLAYER';
      S.state.linetype = 'BYLAYER';
      S.state.lw = 'BYLAYER'
    });
    log('BYLAYER: current color/linetype/lineweight set to ByLayer');
    return true
  }
  const a = propertyAdapter();
  if (!a) {
    log('BYLAYER: canonical PropertiesAdapter unavailable');
    return false
  }
  const r = a.applyMany({
    color: 'BYLAYER',
    linetype: 'BYLAYER',
    lineweight: 'BYLAYER'
  });
  log(r.ok ? `BYLAYER: ${r.objects} ${activeSelectionLabel()}(s) set to ByLayer` : `BYLAYER: ${r.error}`);
  return !!r.ok
}
export function setSelectedColor(v) {
  const c = normalizeColor(v);
  if (!c) {
    log('SELCOLOR: use RED / #336699 / BYLAYER');
    return false
  }
  const a = propertyAdapter();
  if (!a) {
    log('SELCOLOR: canonical PropertiesAdapter unavailable');
    return false
  }
  const r = a.apply('color', c);
  log(r.ok ? `SELCOLOR ${c}: ${r.changed} property change(s)` : `SELCOLOR: ${r.error}`);
  return !!r.ok
}
export function setSelectedLineweight(v) {
  const next = (!v || String(v).toUpperCase() === 'BYLAYER') ? 'BYLAYER' : Number(v);
  if (next !== 'BYLAYER' && (!Number.isFinite(next) || next < 0)) {
    log('SELLW: use 0 / 0.25 / 0.5 / 1 / BYLAYER');
    return false
  }
  const a = propertyAdapter();
  if (!a) {
    log('SELLW: canonical PropertiesAdapter unavailable');
    return false
  }
  const r = a.apply('lineweight', next);
  log(r.ok ? `SELLW ${next}: ${r.changed} property change(s)` : `SELLW: ${r.error}`);
  return !!r.ok
}
export function setTextSize(v) {
  const n = parseFloat(v);
  if (!Number.isFinite(n) || n <= 0) {
    log(`TEXTSIZE current ${S.state.textSize||22}`);
    return
  }
  S.state.textSize = Math.min(500, n);
  const arr = activeEditObjects();
  let c = 0;
  S.selected.forEach(i => {
    if (arr[i] && (arr[i].type === 'text' || arr[i].type === 'mtext' || arr[i].type === 'leader' || arr[i].type === 'dimension')) {
      arr[i].size = S.state.textSize;
      c++
    }
  });
  R.draw();
  log(`TEXTSIZE ${S.state.textSize}${c?` applied to ${c}`:''}`)
}
export function setTextAlign(v) {
  const a = String(v || '').toLowerCase();
  if (!['left', 'center', 'right'].includes(a)) {
    log(`TEXTALIGN current ${S.state.textAlign||'left'}; use LEFT / CENTER / RIGHT`);
    return
  }
  S.state.textAlign = a;
  const arr = activeEditObjects();
  let n = 0;
  S.selected.forEach(i => {
    if (arr[i] && (arr[i].type === 'text' || arr[i].type === 'mtext')) {
      arr[i].align = a;
      n++
    }
  });
  R.draw();
  log(`TEXTALIGN ${a.toUpperCase()}${n?` applied to ${n}`:''}`)
}
export function setTextFont(v) {
  let f = String(v || '').trim();
  if (!f) {
    log(`TEXTFONT current ${S.state.textFont||'Arial'}`);
    return
  }
  f = f.replace(/^['\"]|['\"]$/g, '');
  S.state.textFont = f;
  const arr = activeEditObjects();
  let n = 0;
  S.selected.forEach(i => {
    if (arr[i] && (arr[i].type === 'text' || arr[i].type === 'mtext' || arr[i].type === 'leader' || arr[i].type === 'dimension')) {
      arr[i].font = f;
      n++
    }
  });
  R.draw();
  log(`TEXTFONT ${f}${n?` applied to ${n}`:''}`)
}

function editSelectedText() {
  const arr = activeEditObjects(),
    idx = [...S.selected].filter(i => arr[i] && (['text', 'mtext', 'leader', 'dimension'].includes(arr[i].type)));
  if (!idx.length) {
    log('TEXTEDIT: select text, mtext, leader or dimension');
    return
  }
  const o = arr[idx[0]],
    t = prompt('Edit text', o.text || '');
  if (t !== null) {
    o.text = t;
    R.draw();
    log('TEXTEDIT updated')
  }
}
export function setDimPrecision(v) {
  const n = parseInt(v);
  if (!Number.isFinite(n) || n < 0 || n > 6) {
    log(`DIMPREC current ${S.state.dimPrecision??2}`);
    return
  }
  S.state.dimPrecision = n;
  R.draw();
  log(`DIMPREC ${n}`)
}
export function addSelectionWithGroup(i) {
  const arr = activeEditObjects(),
    o = arr[i];
  if (!o) {
    S.selected.add(i);
    return
  }
  if (o.group) {
    arr.forEach((x, idx) => {
      if (x && x.group === o.group) S.selected.add(idx)
    });
    return
  }
  S.selected.add(i)
}
export function selectedBBox() {
  const arr = activeEditObjects();
  const boxes = [...S.selected].filter(i => arr[i]).map(i => R.bbox(arr[i]));
  if (!boxes.length) return null;
  return boxes.reduce((a, b) => ({
    minx: Math.min(a.minx, b.minx),
    miny: Math.min(a.miny, b.miny),
    maxx: Math.max(a.maxx, b.maxx),
    maxy: Math.max(a.maxy, b.maxy)
  }))
}
export function alignSelected(kind) {
  const arr = activeEditObjects(),
    bb = selectedBBox();
  if (!bb) {
    log('ALIGN: select objects first');
    return
  }
  let n = 0;
  S.selected.forEach(i => {
    const o = arr[i];
    if (!o || R.isObjectLocked(o)) return;
    const b = R.bbox(o);
    let dx = 0,
      dy = 0;
    if (kind === 'LEFT') dx = bb.minx - b.minx;
    if (kind === 'CENTER') dx = (bb.minx + bb.maxx) / 2 - (b.minx + b.maxx) / 2;
    if (kind === 'RIGHT') dx = bb.maxx - b.maxx;
    if (kind === 'TOP') dy = bb.miny - b.miny;
    if (kind === 'MIDDLE') dy = (bb.miny + bb.maxy) / 2 - (b.miny + b.maxy) / 2;
    if (kind === 'BOTTOM') dy = bb.maxy - b.maxy;
    R.moveObj(o, dx, dy);
    n++
  });
  R.draw();
  log(`ALIGN ${kind}: ${n} ${activeSelectionLabel()}(s)`)
}
export function distributeSelected(axis) {
  const arrObj = activeEditObjects();
  const arr = [...S.selected].filter(i => arrObj[i]).map(i => ({
    i,
    b: R.bbox(arrObj[i])
  }));
  if (arr.length < 3) {
    log('DISTRIBUTE: select 3+ objects');
    return
  }
  arr.sort((a, b) => axis === 'H' ? ((a.b.minx + a.b.maxx) - (b.b.minx + b.b.maxx)) : ((a.b.miny + a.b.maxy) - (b.b.miny + b.b.maxy)));
  const first = arr[0].b,
    last = arr[arr.length - 1].b;
  const start = axis === 'H' ? (first.minx + first.maxx) / 2 : (first.miny + first.maxy) / 2,
    end = axis === 'H' ? (last.minx + last.maxx) / 2 : (last.miny + last.maxy) / 2,
    step = (end - start) / (arr.length - 1);
  let n = 0;
  arr.forEach((it, k) => {
    const o = arrObj[it.i];
    if (R.isObjectLocked(o)) return;
    const center = axis === 'H' ? (it.b.minx + it.b.maxx) / 2 : (it.b.miny + it.b.maxy) / 2;
    const d = start + step * k - center;
    R.moveObj(o, axis === 'H' ? d : 0, axis === 'V' ? d : 0);
    n++
  });
  R.draw();
  log(`DISTRIBUTE ${axis}: ${n} ${activeSelectionLabel()}(s)`)
}
export function groupSelected() {
  const arr = activeEditObjects(),
    idx = [...S.selected].filter(i => arr[i]);
  if (idx.length < 2) {
    log('GROUP: select 2+ objects');
    return
  }
  const id = 'G' + Date.now().toString(36);
  idx.forEach(i => arr[i].group = id);
  R.draw();
  log(`GROUP: ${idx.length} ${activeSelectionLabel()}(s) grouped`)
}
export function ungroupSelected() {
  const arr = activeEditObjects();
  let groups = new Set([...S.selected].map(i => arr[i]?.group).filter(Boolean)),
    n = 0;
  arr.forEach(o => {
    if (o && groups.has(o.group)) {
      delete o.group;
      n++
    }
  });
  R.draw();
  log(`UNGROUP: ${n} ${activeSelectionLabel()}(s)`)
}
export function setFillSelected(v) {
  const c = normalizeColor(v || S.state.fill);
  if (!c || c === 'BYLAYER') {
    log('FILL: use FILL RED / #336699 / NONE');
    return
  }
  S.state.fill = c;
  const arr = activeEditObjects();
  let n = 0;
  S.selected.forEach(i => {
    const o = arr[i];
    if (o && !R.isObjectLocked(o)) {
      o.fillColor = c;
      o.fill = true;
      n++
    }
  });
  R.draw();
  log(`FILL ${c}: ${n} ${activeSelectionLabel()}(s)`)
}
export function clearFillSelected() {
  const arr = activeEditObjects();
  let n = 0;
  S.selected.forEach(i => {
    const o = arr[i];
    if (o && !R.isObjectLocked(o)) {
      delete o.fillColor;
      o.fill = false;
      o.hatch = false;
      o.gradient = false;
      n++
    }
  });
  R.draw();
  log(`NOFILL: ${n} ${activeSelectionLabel()}(s)`)
}
export function applyPalette(name) {
  const key = String(name || '').toUpperCase();
  if (!key) {
    log('PALETTE: ' + Object.keys(posterPalettes).join(' / '));
    return
  }
  const pal = posterPalettes[key];
  if (!pal) {
    log('PALETTE: use ' + Object.keys(posterPalettes).join(' / '));
    return
  }
  S.state.color = pal[0];
  S.state.fill = pal[1] || pal[0];
  R.updateTopbarProps();
  log(`PALETTE ${key}: current color ${S.state.color}, fill ${S.state.fill}`)
}
export function ltscaleStub(v = '') {
  const raw = String(v ?? '').trim(),
    cur = effectiveLtscale();
  if (!raw) {
    log(`LTSCALE current: ${cur}`);
    return cur
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) {
    log('LTSCALE: enter a positive scale');
    return false
  }
  if (Math.abs(n - cur) < 1e-12) return true;
  historyPrepare('Linetype Scale');
  try {
    S.state.ltscale = n;
    R.historyCommit()
  } catch (e) {
    historyRollback();
    throw e
  }
  R.draw();
  log(`LTSCALE: ${n}`);
  return true
}
export function textStyleStub() {
  log(`TEXTSTYLE: current text size ${S.state.textSize||22}; use TEXTSIZE 18`)
}
export function dimStyleStub() {
  log('DIMSTYLE: dimension style reserved; MEASURE is active')
}
export function dimFmt(v) {
  const p = Number.isFinite(S.state.dimPrecision) ? S.state.dimPrecision : 2;
  return Number(v || 0).toFixed(p).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1')
}
export function dimTextSize(o) {
  return o.size || S.state.textSize || 22
}
export function dimColor(o) {
  return o.color || S.state.color || 'BYLAYER'
}
export function isDimensionMode(m) {
  return ['DIMLINEAR', 'DIMALIGNED', 'DIMANGULAR', 'DIMRADIUS', 'DIMDIAMETER', 'LEADER', 'CENTERMARK'].includes(m)
}
