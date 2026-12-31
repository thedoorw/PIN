// Split part of 004-04-array-image-svg.js (health close-out, statement order preserved).
import {
  POSTERLAD_IMPORT_JSON_V01
} from './004-01-state-history-grammar-data.js';
import {
  currentLayoutObjects,
  grammarKeyFromText,
  grammarSystemKeys,
  grammarSystemSync,
  importStyleGrammarDatabaseObject,
  log,
  normalizePosterImportToDatabase
} from './004-02-grammar-shell-mode.js';
import {
  C,
  R,
  S
} from './state.js';

C.fitSelectedToPaperSafe = fitSelectedToPaperSafe;
C.grammarSelect = grammarSelect;
C.grammarHubPanel = grammarHubPanel;
C.grammarDbQaPanel = grammarDbQaPanel;
C.exportGrammarDatabaseSystem = exportGrammarDatabaseSystem;
C.promptGrammarDbImport = promptGrammarDbImport;
C.grammarCommand = grammarCommand;
C.grammarInfoPanel = grammarInfoPanel;
C.grammarSmokeCommand = grammarSmokeCommand;
C.exportActiveGrammarDatabase = exportActiveGrammarDatabase;
C.syncPosterDatabaseToGrammar = syncPosterDatabaseToGrammar;
C.applyPosterLadQuickStart = applyPosterLadQuickStart;
C.posterDatabasePanel = posterDatabasePanel;
C.posterDbSelectPalette = posterDbSelectPalette;
C.posterDbSelectComposition = posterDbSelectComposition;
C.posterDbSelectMotif = posterDbSelectMotif;
C.exportPosterGrammarDatabase = exportPosterGrammarDatabase;
C.promptPosterDbImport = promptPosterDbImport;
C.loadPosterLadImportV01 = loadPosterLadImportV01;
C.posterDbImportQaPanel = posterDbImportQaPanel;
C.posterDbGenerationQaPanel = posterDbGenerationQaPanel;
C.posterDbSetIntensity = posterDbSetIntensity;
C.posterDbSetBalance = posterDbSetBalance;
C.posterDbSetCaption = posterDbSetCaption;
C.posterDbControlPanel = posterDbControlPanel;

function fitSelectedToPaperSafe() {
  if (S.currentSpace !== 'LAYOUT' || S.viewportEdit) {
    log('SVGFIT: switch to Layout / Paper Space first');
    return
  }
  const arr = currentLayoutObjects(),
    idx = [...S.selected].filter(i => arr[i]);
  if (!idx.length) {
    log('SVGFIT: select imported layout objects first');
    return
  }
  const boxes = idx.map(i => R.bbox(arr[i]));
  const b = boxes.reduce((a, b) => ({
    minx: Math.min(a.minx, b.minx),
    miny: Math.min(a.miny, b.miny),
    maxx: Math.max(a.maxx, b.maxx),
    maxy: Math.max(a.maxy, b.maxy)
  }));
  const d = C.paperDims(),
    m = Math.max(0, S.paper.margin || 0),
    tw = Math.max(1, d.w - m * 2),
    th = Math.max(1, d.h - m * 2),
    bw = Math.max(1, b.maxx - b.minx),
    bh = Math.max(1, b.maxy - b.miny),
    s = Math.min(tw / bw, th / bh),
    target = {
      x: m + tw / 2,
      y: m + th / 2
    },
    center = {
      x: (b.minx + b.maxx) / 2,
      y: (b.miny + b.maxy) / 2
    };
  idx.forEach(i => {
    arr[i] = R.scaleObj(arr[i], center, s);
    R.moveObj(arr[i], target.x - center.x, target.y - center.y)
  });
  R.draw();
  log(`SVGFIT: ${idx.length} object(s) fitted to paper safe area`)
}

function grammarSelect(name = '', quiet = false) {
  grammarSystemSync();
  const key = grammarKeyFromText(name || S.grammarDatabaseSystem.active || S.posterGrammarDatabase.current || 'POSTERLAD');
  const keys = grammarSystemKeys();
  if (!name || key === 'LIST' || key === 'INFO' || key === '?') {
    const rows = keys.map(k => {
      const d = S.grammarDatabaseSystem.databases[k] || {};
      return `${k}: ${d.label||k} · ${(d.palettes||[]).length} palettes · ${(d.compositions||[]).length} presets · ${(d.motifs||[]).length} motifs`
    });
    C.showHelpPanel('iCAD V0.98 Grammar Database List', [{
      heading: 'Available Style Grammars',
      lines: rows.length ? rows : ['No grammar databases loaded.']
    }, {
      heading: 'Use',
      lines: ['`GRAMMAR POSTERLAD` selects the current grammar.', '`IMPORTGRAMMARDB` pastes a strict JSON style template from the Style Grammar Template Builder.', '`EXPORTGRAMMARDB` exports all loaded grammars.']
    }]);
    log('GRAMMAR LIST: ' + (keys.join(' / ') || 'none'));
    return false;
  }
  if (!S.grammarDatabaseSystem.databases[key]) {
    log(`GRAMMAR: ${key} not found. Use GRAMMAR LIST`);
    return false
  }
  S.posterGrammarDatabase.current = key;
  S.grammarDatabaseSystem.active = key;
  const db = posterDbCurrent(),
    q = db.quickStart || {};
  S.posterGrammar.style = q.style || key;
  if (!S.posterGrammar.styles[S.posterGrammar.style]) S.posterGrammar.styles[S.posterGrammar.style] = {
    density: db.compositions?.[0]?.density || .44,
    rhythm: 'database',
    caption: db.label || key
  };
  if (q.palette) posterDbSelectPalette(q.palette, true);
  else if (db.palettes?.[0]?.name) posterDbSelectPalette(db.palettes[0].name, true);
  if (q.composition) posterDbSelectComposition(q.composition, true);
  else if (db.compositions?.[0]?.name) posterDbSelectComposition(db.compositions[0].name, true);
  if (q.motif) posterDbSelectMotif(q.motif, true);
  else if (db.motifs?.[0]) posterDbSelectMotif(db.motifs[0].name || db.motifs[0], true);
  if (!quiet) log(`GRAMMAR ${key}: active · palette ${S.posterGrammar.palette} · composition ${S.posterGrammar.databaseComposition||S.posterGrammar.composition}`);
  return true;
}

function grammarHubPanel() {
  grammarSystemSync();
  const rows = grammarSystemKeys().map(k => {
    const d = S.grammarDatabaseSystem.databases[k] || {};
    return `${k}: ${d.label||k} · palettes ${(d.palettes||[]).length}, compositions ${(d.compositions||[]).length}, motifs ${(d.motifs||[]).length}`
  });
  const db = posterDbCurrent();
  C.showHelpPanel('iCAD V0.98 Grammar Database System', [{
    heading: 'Purpose',
    lines: ['This is the multi-style grammar layer above PosterLad. PosterLad remains the first loaded database, but future Bauhaus / Swiss Poster / Japanese Minimal JSON can be imported without redesigning the iCAD UI.']
  }, {
    heading: 'Active Grammar',
    lines: [`Active: ${S.posterGrammarDatabase.current}`, `Label: ${db.label||S.posterGrammarDatabase.current}`, `Palette: ${S.posterGrammar.palette}`, `Composition: ${S.posterGrammar.databaseComposition||S.posterGrammar.composition}`, `Motif: ${S.posterGrammar.databaseMotif||S.posterGrammar.motif}`]
  }, {
    heading: 'Loaded Grammars',
    lines: rows.length ? rows : ['No grammar database loaded.']
  }, {
    heading: 'Commands',
    lines: ['`GDB` / `GRAMMARDB` opens this panel.', '`GRAMMAR LIST` shows loaded style grammars.', '`GRAMMAR POSTERLAD` selects a grammar.', '`IMPORTGRAMMARDB` imports a strict iCAD Import JSON from the template-builder window.', '`EXPORTGRAMMARDB` exports the full grammar database system.', 'PosterLad commands remain available: `PLAD`, `POSTERDB`, `PLADCOMPOSITION`, `MAKEPOSTER`.']
  }]);
  log('GDB V0.98: Grammar Database System panel opened');
}

function grammarDbQaPanel() {
  grammarSystemSync();
  const keys = grammarSystemKeys();
  const issues = [];
  if (!keys.length) issues.push('no grammar databases');
  if (!S.posterGrammarDatabase.current) issues.push('no active grammar');
  const rows = keys.map(k => {
    const d = S.grammarDatabaseSystem.databases[k] || {};
    const ok = (d.palettes || []).length && (d.compositions || []).length && (d.motifs || []).length;
    return `${ok?'OK':'CHECK'} ${k}: palettes ${(d.palettes||[]).length}, composition presets ${(d.compositions||[]).length}, motifs ${(d.motifs||[]).length}, qa ${d.qaMetrics?Object.keys(d.qaMetrics).length:0}`
  });
  C.showHelpPanel('iCAD V0.98 Grammar Database QA', [{
    heading: 'System Status',
    lines: [`Active: ${S.posterGrammarDatabase.current}`, `Loaded grammars: ${keys.length}`, `Status: ${issues.length?issues.join('; '):'ready'}`]
  }, {
    heading: 'Database Checks',
    lines: rows
  }, {
    heading: 'Next',
    lines: ['Use `IMPORTGRAMMARDB` when the style-template window finishes a new JSON appendix.', 'Use `GRAMMAR style_id` to switch style, then use `MAKEPOSTER` / `PLADBOARD 12`.']
  }]);
  log(`GRAMMARQA V0.98: ${issues.length?issues.join('; '):'ready'} · ${keys.length} grammar(s)`);
}

function exportGrammarDatabaseSystem() {
  grammarSystemSync();
  const payload = {
    app: 'iCAD',
    version: 'V0.98',
    type: 'grammar-database-system',
    exportedAt: new Date().toISOString(),
    active: S.posterGrammarDatabase.current,
    grammarDatabaseSystem: C.safeCloneForSave(S.grammarDatabaseSystem),
    posterGrammarDatabase: C.safeCloneForSave(S.posterGrammarDatabase),
    currentGrammar: {
      style: S.posterGrammar.style,
      palette: S.posterGrammar.palette,
      composition: S.posterGrammar.composition,
      databaseComposition: S.posterGrammar.databaseComposition,
      motif: S.posterGrammar.motif,
      databaseMotif: S.posterGrammar.databaseMotif
    }
  };
  C.downloadText('iCAD_Grammar_Database_System_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.json', JSON.stringify(payload, null, 2), 'application/json');
  log('EXPORTGRAMMARDB V0.98: grammar database system JSON exported');
}

function promptGrammarDbImport() {
  const txt = prompt('Paste strict iCAD Style Grammar Import JSON', JSON.stringify(POSTERLAD_IMPORT_JSON_V01, null, 2));
  if (!txt) {
    log('IMPORTGRAMMARDB: cancelled');
    return
  }
  try {
    const data = JSON.parse(txt);
    if (importStyleGrammarDatabaseObject(data)) log(`IMPORTGRAMMARDB V0.98: loaded ${S.posterGrammarDatabase.current}; ${posterDbCountsLine()}`)
  } catch (err) {
    log('IMPORTGRAMMARDB: ' + err.message)
  }
}

function grammarCommand(args = [], rest = '') {
  grammarSystemSync();
  const sub = String(args[0] || 'LIST').trim().toUpperCase();
  if (!sub || ['LIST', 'LS', '?'].includes(sub)) {
    grammarSelect('LIST');
    return
  }
  if (['ACTIVE', 'CURRENT', 'INFO', 'STATUS'].includes(sub)) {
    grammarInfoPanel(args[1] || S.posterGrammarDatabase.current);
    return
  }
  if (['REMOVE', 'DELETE', 'PURGE'].includes(sub)) {
    grammarRemove(args[1]);
    return
  }
  if (['CLONE', 'SMOKECLONE', 'TESTCLONE'].includes(sub)) {
    grammarSmokeClone(args[1] || S.posterGrammarDatabase.current, args[2] || 'SMOKE_TEST_STYLE', false);
    return
  }
  grammarSelect(rest || args.join(' '));
}
export function grammarDbStatsForKey(key) {
  grammarSystemSync();
  const k = grammarKeyFromText(key || S.posterGrammarDatabase.current);
  const d = S.grammarDatabaseSystem.databases[k] || {};
  const palettes = d.palettes || [],
    comps = d.compositions || [],
    motifs = d.motifs || [],
    q = d.quickStart || {};
  const paletteNames = new Set(palettes.map(p => String(p.name || '').toUpperCase()));
  const compNames = new Set(comps.map(c => String(c.name || '').toUpperCase()));
  const motifNames = new Set(motifs.map(m => String((typeof m === 'string' ? m : m.name) || '').toUpperCase()));
  const issues = [];
  const warnings = [];
  if (!palettes.length) issues.push('no palette presets');
  if (!comps.length) issues.push('no composition presets');
  if (!motifs.length) warnings.push('no motif presets');
  if (q.palette && !paletteNames.has(String(q.palette).toUpperCase())) warnings.push(`quickStart palette missing: ${q.palette}`);
  if (q.composition && !compNames.has(String(q.composition).toUpperCase())) warnings.push(`quickStart composition missing: ${q.composition}`);
  if (q.motif && !motifNames.has(String(q.motif).toUpperCase())) warnings.push(`quickStart motif missing: ${q.motif}`);
  comps.slice(0, 40).forEach(c => {
    if (c.palette && !paletteNames.has(String(c.palette).toUpperCase())) warnings.push(`${c.name||c.composition}: palette not found ${c.palette}`)
  });
  return {
    key: k,
    db: d,
    palettes,
    comps,
    motifs,
    quickStart: q,
    issues,
    warnings,
    ready: !issues.length
  };
}

function grammarInfoPanel(name = '') {
  grammarSystemSync();
  const key = grammarKeyFromText(name || S.posterGrammarDatabase.current);
  const s = grammarDbStatsForKey(key);
  if (!s.db || !S.grammarDatabaseSystem.databases[key]) {
    log(`GRAMMARINFO: ${key} not found`);
    return
  }
  const q = s.quickStart || {};
  C.showHelpPanel('iCAD V0.98 Active Grammar Info', [{
      heading: 'Active / Requested Grammar',
      lines: [`Key: ${key}`, `Active: ${S.posterGrammarDatabase.current}`, `Label: ${s.db.label||key}`, `Description: ${s.db.description||'no description'}`]
    },
    {
      heading: 'Counts',
      lines: [`Palettes: ${s.palettes.length}`, `Composition presets: ${s.comps.length}`, `Motifs: ${s.motifs.length}`, `Generation rules: ${(s.db.generationRules||[]).length}`, `QA metrics: ${s.db.qaMetrics?Object.keys(s.db.qaMetrics).length:0}`]
    },
    {
      heading: 'Quick Start',
      lines: [`Style: ${q.style||key}`, `Palette: ${q.palette||'none'}`, `Composition: ${q.composition||'none'}`, `Motif: ${q.motif||'none'}`]
    },
    {
      heading: 'Smoke Status',
      lines: [`Ready for MAKEPOSTER: ${s.ready?'YES':'CHECK'}`, `Issues: ${s.issues.length?s.issues.join(' / '):'none'}`, `Warnings: ${s.warnings.length?s.warnings.slice(0,8).join(' / '):'none'}`]
    },
    {
      heading: 'Commands',
      lines: ['`GRAMMAR LIST` shows all loaded grammars.', '`GRAMMAR style_id` selects a grammar.', '`GRAMMARSMOKE` runs import/switch/generate readiness checks.', '`GRAMMARSMOKE CLONE` creates a non-art smoke-test clone for multi-style switching.', '`EXPORTACTIVEGRAMMAR` exports only the active grammar.']
    }
  ]);
  log(`GRAMMARINFO V0.98: ${key} · ${s.ready?'ready':'check'} · ${s.palettes.length}/${s.comps.length}/${s.motifs.length}`);
}
export function grammarSmokeReport() {
  grammarSystemSync();
  const keys = grammarSystemKeys();
  const rows = [];
  const issues = [];
  const warnings = [];
  keys.forEach(k => {
    const s = grammarDbStatsForKey(k);
    rows.push(`${s.ready?'OK':'CHECK'} ${k}: palettes ${s.palettes.length}, compositions ${s.comps.length}, motifs ${s.motifs.length}${s.warnings.length?' · warn '+s.warnings.length:''}`);
    s.issues.forEach(x => issues.push(`${k}: ${x}`));
    s.warnings.forEach(x => warnings.push(`${k}: ${x}`));
  });
  const active = S.posterGrammarDatabase.current || S.grammarDatabaseSystem.active || 'none';
  if (!keys.includes(active)) issues.push(`active grammar not in registry: ${active}`);
  return {
    keys,
    rows,
    issues,
    warnings,
    active,
    checkedAt: new Date().toISOString()
  };
}
export function grammarSmokePanel() {
  const r = grammarSmokeReport();
  C.showHelpPanel('iCAD V0.98 Grammar Import Smoke Test', [{
      heading: 'Purpose',
      lines: ['V0.98 verifies the full multi-style pipeline without changing the stable V0.91/V0.92 side toolbar UI.', 'Smoke path: strict JSON import → registry → active grammar switch → palette/composition/motif resolution → MAKEPOSTER / PLADBOARD readiness.']
    },
    {
      heading: 'Registry',
      lines: [`Active: ${r.active}`, `Loaded grammars: ${r.keys.length}`, `Checked: ${r.checkedAt}`]
    },
    {
      heading: 'Per-Grammar Checks',
      lines: r.rows.length ? r.rows : ['No grammar databases loaded.']
    },
    {
      heading: 'Issues / Warnings',
      lines: [`Issues: ${r.issues.length?r.issues.join(' / '):'none'}`, `Warnings: ${r.warnings.length?r.warnings.slice(0,10).join(' / '):'none'}`]
    },
    {
      heading: 'Smoke Commands',
      lines: ['`IMPORTGRAMMARDB` paste a strict Style Grammar JSON.', '`GRAMMAR LIST` confirm the new style appears.', '`GRAMMAR style_id` switch active grammar.', '`GRAMMAR ACTIVE` inspect current grammar.', '`MAKEPOSTER` generate from active grammar.', '`PLADBOARD 12` create variant board.', '`GRAMMARSMOKE CLONE` creates `SMOKE_TEST_STYLE` from the active grammar only for registry/switch testing.']
    }
  ]);
  log(`GRAMMARSMOKE V0.98: ${r.issues.length?'check':'pass'} · ${r.keys.length} grammar(s)`);
}

function grammarSmokeCommand(args = [], rest = '') {
  const sub = String(args[0] || '').toUpperCase();
  if (['CLONE', 'SMOKECLONE', 'TESTCLONE'].includes(sub)) {
    grammarSmokeClone(args[1] || S.posterGrammarDatabase.current, args[2] || 'SMOKE_TEST_STYLE', false);
    return
  }
  if (['INFO', 'ACTIVE'].includes(sub)) {
    grammarInfoPanel(args[1] || S.posterGrammarDatabase.current);
    return
  }
  grammarSmokePanel();
}
export function grammarSmokeClone(sourceKey = '', targetKey = 'SMOKE_TEST_STYLE', quiet = false) {
  grammarSystemSync();
  const srcKey = grammarKeyFromText(sourceKey || S.posterGrammarDatabase.current || 'POSTERLAD');
  const dstKey = grammarKeyFromText(targetKey || 'SMOKE_TEST_STYLE');
  const srcDb = S.grammarDatabaseSystem.databases[srcKey] || posterDbCurrent();
  if (!srcDb) {
    log(`GRAMMARSMOKE CLONE: source ${srcKey} not found`);
    return false
  }
  const clone = C.safeCloneForSave(srcDb);
  const prefix = dstKey + '_';
  const palMap = {};
  clone.label = `${clone.label||srcKey} · Smoke Test Clone`;
  clone.description = 'V0.98 non-art smoke-test clone for validating multi-style registry, switching, export, and generation pipeline. It is not a real style grammar.';
  clone.metadata = {
    ...(clone.metadata || {}),
    smoke_test_clone: true,
    source_key: srcKey,
    target_key: dstKey,
    createdAt: new Date().toISOString()
  };
  clone.palettes = (clone.palettes || []).map((p, i) => {
    const oldName = p.name || `PALETTE_${i+1}`;
    const newName = prefix + grammarKeyFromText(oldName);
    palMap[String(oldName).toUpperCase()] = newName;
    return {
      ...p,
      name: newName,
      label: (p.label || oldName) + ' · smoke'
    };
  });
  clone.compositions = (clone.compositions || []).map((c, i) => {
    const oldName = c.name || `COMPOSITION_${i+1}`;
    return {
      ...c,
      name: prefix + grammarKeyFromText(oldName),
      palette: palMap[String(c.palette || '').toUpperCase()] || clone.palettes?.[0]?.name || c.palette
    };
  });
  clone.motifs = (clone.motifs || []).map((m, i) => {
    if (typeof m === 'string') return prefix + grammarKeyFromText(m);
    const oldName = m.name || `MOTIF_${i+1}`;
    return {
      ...m,
      name: prefix + grammarKeyFromText(oldName),
      generatorName: m.generatorName || oldName
    };
  });
  clone.quickStart = {
    ...(clone.quickStart || {}),
    style: dstKey,
    palette: clone.palettes?.[0]?.name || '',
    composition: clone.compositions?.[0]?.name || '',
    motif: (typeof clone.motifs?.[0] === 'string' ? clone.motifs[0] : clone.motifs?.[0]?.name) || ''
  };
  S.posterGrammarDatabase.artists = S.posterGrammarDatabase.artists || {};
  S.posterGrammarDatabase.artists[dstKey] = clone;
  S.posterGrammarDatabase.current = dstKey;
  S.grammarDatabaseSystem.lastImport = {
    key: dstKey,
    importedAt: new Date().toISOString(),
    source: `V0.98 smoke clone from ${srcKey}`
  };
  grammarSystemSync();
  syncPosterDatabaseToGrammar();
  grammarSelect(dstKey, true);
  if (!quiet) log(`GRAMMARSMOKE CLONE V0.98: ${srcKey} → ${dstKey}; now active`);
  return true;
}
export function grammarRemove(name = '') {
  grammarSystemSync();
  const key = grammarKeyFromText(name || '');
  if (!key) {
    log('GRAMMAR REMOVE: specify style id');
    return false
  }
  if (key === 'POSTERLAD') {
    log('GRAMMAR REMOVE: POSTERLAD is protected as the built-in base grammar');
    return false
  }
  if (!S.grammarDatabaseSystem.databases[key]) {
    log(`GRAMMAR REMOVE: ${key} not found`);
    return false
  }
  delete S.posterGrammarDatabase.artists[key];
  if (S.posterGrammarDatabase.current === key) S.posterGrammarDatabase.current = 'POSTERLAD';
  grammarSystemSync();
  grammarSelect(S.posterGrammarDatabase.current, true);
  log(`GRAMMAR REMOVE V0.98: ${key} removed; active ${S.posterGrammarDatabase.current}`);
  return true;
}

function exportActiveGrammarDatabase() {
  grammarSystemSync();
  const key = S.posterGrammarDatabase.current || S.grammarDatabaseSystem.active || 'POSTERLAD';
  const db = S.grammarDatabaseSystem.databases[key];
  if (!db) {
    log('EXPORTACTIVEGRAMMAR: no active grammar database');
    return
  }
  const payload = {
    app: 'iCAD',
    version: 'V0.98',
    type: 'active-style-grammar-database',
    exportedAt: new Date().toISOString(),
    active: key,
    grammarDatabase: {
      current: key,
      artists: {
        [key]: C.safeCloneForSave(db)
      }
    },
    currentGrammar: {
      style: S.posterGrammar.style,
      palette: S.posterGrammar.palette,
      composition: S.posterGrammar.composition,
      databaseComposition: S.posterGrammar.databaseComposition,
      motif: S.posterGrammar.motif,
      databaseMotif: S.posterGrammar.databaseMotif
    },
    smokeReport: grammarSmokeReport()
  };
  C.downloadText('iCAD_Active_Grammar_' + key + '_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.json', JSON.stringify(payload, null, 2), 'application/json');
  log(`EXPORTACTIVEGRAMMAR V0.98: ${key} exported`);
}
export function posterDbCurrent() {
  return S.posterGrammarDatabase.artists[S.posterGrammarDatabase.current] || S.posterGrammarDatabase.artists.POSTERLAD
}
export function posterDbPaletteKey(name) {
  return String(name || '').trim().toUpperCase()
}
export function posterDbCompositionKey(name) {
  return String(name || '').trim().toUpperCase()
}
export function posterDbMotifKey(name) {
  return String(name || '').trim().toUpperCase()
}
export function syncPosterDatabaseToGrammar() {
  const db = posterDbCurrent();
  (db.palettes || []).forEach(p => {
    if (p && p.name && Array.isArray(p.colors)) S.posterGrammar.palettes[p.name] = (p.generatorColors || p.colors).slice()
  });
  (db.compositions || []).forEach(c => {
    const key = c.composition || c.name;
    if (key && !S.posterGrammar.compositions.includes(key)) S.posterGrammar.compositions.push(key)
  });
  (db.motifs || []).forEach(m => {
    const key = typeof m === 'string' ? m : m.name;
    if (key && !S.posterGrammar.motifs[key]) S.posterGrammar.motifs[key] = {
      label: (m.label || key)
    }
  });
}
export function applyPosterLadQuickStart(args = []) {
  syncPosterDatabaseToGrammar();
  const db = posterDbCurrent(),
    q = db.quickStart || {};
  S.posterGrammar.style = q.style || 'POSTERLAD';
  posterDbSelectPalette(q.palette || 'POSTERLAD_BOLD', true);
  posterDbSelectComposition(q.composition || 'POSTERLAD_CENTER_BOLD', true);
  posterDbSelectMotif(q.motif || 'CIRCLE_STACK', true);
  if (Array.isArray(args) && args.length) {
    const key = C.argsToRest(args).toUpperCase();
    if (key) posterDbSelectComposition(key, true);
  }
  S.posterGrammar.target = 'LAYOUT';
  if (q.paper) S.paper.name = q.paper;
  if (q.orientation) C.setPaperOrientation(q.orientation);
  R.switchToLayoutSpace();
  C.ensureDefaultViewport();
  S.state.color = C.posterPalette()[0];
  S.state.fill = C.posterPalette()[1] || C.posterPalette()[0];
  R.updateTopbarProps();
  log(`PLAD V0.98: PosterLad ready · palette ${S.posterGrammar.palette} · composition ${S.posterGrammar.composition} · intensity ${posterDbControls().intensity}. Use PLADCONTROL / MAKEPOSTER / VARIATE / POSTERSET 12`);
}

function posterDatabasePanel() {
  syncPosterDatabaseToGrammar();
  const db = posterDbCurrent();
  const paletteLines = (db.palettes || []).map(p => `${p.name}: ${p.colors.join(' / ')} · bg ${Math.round((p.usage?.background||0)*100)}% · main ${Math.round((p.usage?.main||0)*100)}% · accent ${Math.round((p.usage?.accent||0)*100)}%`);
  const compLines = (db.compositions || []).map(c => `${c.name} → ${c.composition}: ${c.family}, whitespace ${Math.round((c.whitespace||0)*100)}%, density ${Math.round((c.density||0)*100)}%, ${c.motion}`);
  const motifLines = (db.motifs || []).map(m => typeof m === 'string' ? m : `${m.name}: ${m.label} · ${m.geometry.join('/')} · ${m.role}`);
  C.showHelpPanel('iCAD V0.98 PosterLad Grammar Database', [{
      heading: 'Purpose',
      lines: ['This is the visible database interface for PosterLad-like composition and palette generation. It is a replaceable JSON grammar, not a fixed hard-coded style.']
    },
    {
      heading: 'Current',
      lines: [`Artist: ${S.posterGrammarDatabase.current}`, `Palette: ${S.posterGrammar.palette}`, `Composition: ${S.posterGrammar.composition}`, `Motif: ${S.posterGrammar.motif}`, `Intensity: ${posterDbControls().intensity}`, `Balance: ${posterDbControls().balance}`, `Database: ${S.posterGrammarDatabase.version}`]
    },
    {
      heading: 'Fast Workflow',
      lines: ['`PLAD` → `MAKEPOSTER` → `VARIATE` → `POSTERSET 12` → `CONTACTSHEET` → `RATEVARIANT 3 5`.']
    },
    {
      heading: 'Palettes',
      lines: paletteLines
    },
    {
      heading: 'Compositions',
      lines: compLines
    },
    {
      heading: 'Motifs',
      lines: motifLines
    },
    {
      heading: 'Database Commands',
      lines: ['`PLADPALETTE LIST` / `PLADPALETTE BAUHAUS_CLEAN`', '`PLADCOMPOSITION LIST` / `PLADCOMPOSITION POSTERLAD_MOSAIC_GRID`', '`PLADMOTIF LIST` / `PLADMOTIF BARS`', '`PLADCONTROL` opens generation controls.', '`PLADRATIOQA` compares output with DB targets.', '`EXPORTPOSTERDB` exports current grammar JSON.', '`IMPORTPOSTERDB` lets you paste JSON from the PosterLad analysis window.']
    },
    {
      heading: 'Deferred',
      lines: ['Production / Release / Archive are still available as commands, but remain hidden from the main toolbar until composition, color and imaging become smooth.']
    }
  ]);
  log('POSTERDB V0.98: PosterLad database panel opened');
}

function posterDbSelectPalette(name = '', quiet = false) {
  const db = posterDbCurrent(),
    key = posterDbPaletteKey(name);
  if (!key || key === 'LIST' || key === 'INFO' || key === '?') {
    const rows = (db.palettes || []).map(p => `${p.name}: ${p.label||''} · ${p.colors.join(' / ')}`);
    C.showHelpPanel('iCAD V0.98 PosterLad Palettes', [{
      heading: 'Palettes',
      lines: rows
    }, {
      heading: 'Use',
      lines: ['`PLADPALETTE POSTERLAD_BOLD`', '`PLADPALETTE BAUHAUS_CLEAN`']
    }]);
    log('PLADPALETTE: ' + (db.palettes || []).map(p => p.name).join(' / '));
    return;
  }
  const p = (db.palettes || []).find(x => posterDbPaletteKey(x.name) === key) || null;
  if (!p) {
    log('PLADPALETTE: not found. Use PLADPALETTE LIST');
    return
  }
  const genColors = (p.generatorColors || p.colors || []).slice();
  S.posterGrammar.palettes[p.name] = genColors;
  S.posterGrammar.palette = p.name;
  S.state.color = genColors[0];
  S.state.fill = genColors[1] || genColors[0];
  R.updateTopbarProps();
  if (!quiet) log(`PLADPALETTE ${p.name}: ${genColors.join(' / ')}`);
}
export function posterDbSelectComposition(name = '', quiet = false) {
  const db = posterDbCurrent(),
    key = posterDbCompositionKey(name);
  if (!key || key === 'LIST' || key === 'INFO' || key === '?') {
    const rows = (db.compositions || []).map(c => `${c.name} → ${c.composition}: ${c.family}; ${c.motion}`);
    C.showHelpPanel('iCAD V0.98 PosterLad Compositions', [{
      heading: 'Compositions',
      lines: rows
    }, {
      heading: 'Use',
      lines: ['`PLADCOMPOSITION POSTERLAD_CENTER_BOLD`', '`PLADCOMPOSITION POSTERLAD_MOSAIC_GRID`']
    }]);
    log('PLADCOMPOSITION: ' + (db.compositions || []).map(c => c.name).join(' / '));
    return;
  }
  const c = (db.compositions || []).find(x => posterDbCompositionKey(x.name) === key || posterDbCompositionKey(x.composition) === key || posterDbCompositionKey(x.sourceComposition) === key) || null;
  if (!c) {
    log('PLADCOMPOSITION: not found. Use PLADCOMPOSITION LIST');
    return
  }
  if (c.palette) posterDbSelectPalette(c.palette, true);
  const comp = c.composition || c.name;
  if (!S.posterGrammar.compositions.includes(comp)) S.posterGrammar.compositions.push(comp);
  S.posterGrammar.composition = comp;
  S.posterGrammar.databaseComposition = c.name;
  if (!quiet) log(`PLADCOMPOSITION ${c.name}: ${c.sourceComposition||c.family} → ${comp}, palette ${c.palette||S.posterGrammar.palette}`);
}

function posterDbSelectMotif(name = '', quiet = false) {
  const db = posterDbCurrent(),
    key = posterDbMotifKey(name);
  if (!key || key === 'LIST' || key === 'INFO' || key === '?') {
    const rows = (db.motifs || []).map(m => typeof m === 'string' ? m : `${m.name}: ${m.label} · ${m.geometry.join('/')} · ${m.role}`);
    C.showHelpPanel('iCAD V0.98 PosterLad Motifs', [{
      heading: 'Motifs',
      lines: rows
    }, {
      heading: 'Use',
      lines: ['`PLADMOTIF CIRCLE_STACK`', '`PLADMOTIF BARS`']
    }]);
    log('PLADMOTIF: ' + (db.motifs || []).map(m => typeof m === 'string' ? m : m.name).join(' / '));
    return;
  }
  const m = (db.motifs || []).find(x => posterDbMotifKey(typeof x === 'string' ? x : x.name) === key || posterDbMotifKey(x.generatorName) === key) || null;
  if (!m) {
    log('PLADMOTIF: not found. Use PLADMOTIF LIST');
    return
  }
  const name2 = typeof m === 'string' ? m : (m.generatorName || m.name);
  S.posterGrammar.motif = name2;
  S.posterGrammar.databaseMotif = typeof m === 'string' ? m : m.name;
  if (!S.posterGrammar.motifs[name2]) S.posterGrammar.motifs[name2] = {
    label: (m.label || name2)
  };
  if (!quiet) log(`PLADMOTIF ${typeof m==='string'?m:m.name} → ${name2}`);
}

function exportPosterGrammarDatabase() {
  const payload = {
    app: 'iCAD',
    version: 'V0.98',
    exportedAt: new Date().toISOString(),
    posterGrammarDatabase: C.safeCloneForSave(S.posterGrammarDatabase),
    currentGrammar: {
      style: S.posterGrammar.style,
      palette: S.posterGrammar.palette,
      composition: S.posterGrammar.composition,
      motif: S.posterGrammar.motif
    },
    rawImport: S.posterGrammarDatabase.rawImport || null
  };
  C.downloadText('iCAD_PosterLad_Grammar_DB_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.json', JSON.stringify(payload, null, 2), 'application/json');
  log('EXPORTPOSTERDB V0.98: current PosterLad grammar database JSON exported');
}
export function importPosterGrammarDatabaseObject(data) {
  const incoming = data?.posterGrammarDatabase || data;
  const normalized = normalizePosterImportToDatabase(incoming);
  if (!normalized || !normalized.artists) {
    log('IMPORTPOSTERDB: JSON must include Appendix A schema or posterGrammarDatabase.artists');
    return false
  }
  S.posterGrammarDatabase = {
    ...S.posterGrammarDatabase,
    ...normalized,
    artists: {
      ...S.posterGrammarDatabase.artists,
      ...(normalized.artists || {})
    }
  };
  S.posterGrammarDatabase.current = normalized.current || S.posterGrammarDatabase.current || 'POSTERLAD';
  grammarSystemSync();
  syncPosterDatabaseToGrammar();
  const db = posterDbCurrent();
  const q = db.quickStart || {};
  if (q.palette) posterDbSelectPalette(q.palette, true);
  if (q.composition) posterDbSelectComposition(q.composition, true);
  if (q.motif) posterDbSelectMotif(q.motif, true);
  return true;
}

function promptPosterDbImport() {
  const txt = prompt('Paste iCAD Import JSON or posterGrammarDatabase JSON', JSON.stringify(POSTERLAD_IMPORT_JSON_V01, null, 2));
  if (!txt) {
    log('IMPORTPOSTERDB: cancelled');
    return
  }
  try {
    const data = JSON.parse(txt);
    if (importPosterGrammarDatabaseObject(data)) log(`IMPORTPOSTERDB V0.98: loaded ${S.posterGrammarDatabase.current}; ${posterDbCountsLine()}`);
  } catch (err) {
    log('IMPORTPOSTERDB: ' + err.message)
  }
}

function loadPosterLadImportV01() {
  if (importPosterGrammarDatabaseObject(POSTERLAD_IMPORT_JSON_V01)) log(`PLADIMPORTV01: embedded Appendix A v0.1 loaded; ${posterDbCountsLine()}`);
}
export function posterDbCountsLine() {
  const db = posterDbCurrent();
  return `${(db.compositionCategories||[]).length} categories / ${(db.unitCategories||[]).length} units / ${(db.palettes||[]).length} palettes / ${(db.compositions||[]).length} presets / ${(db.motifs||[]).length} motifs`;
}

function posterDbImportQaPanel() {
  const db = posterDbCurrent(),
    raw = S.posterGrammarDatabase.rawImport || {};
  const issues = [];
  if ((db.palettes || []).length < 1) issues.push('no palettes');
  if ((db.compositions || []).length < 1) issues.push('no composition presets');
  if ((db.motifs || []).length < 1) issues.push('no motifs');
  if (!(db.qaMetrics && Object.keys(db.qaMetrics).length)) issues.push('no qa metrics');
  const lines = [`Database: ${S.posterGrammarDatabase.version}`, `Source: ${S.posterGrammarDatabase.source}`, `Current artist: ${S.posterGrammarDatabase.current}`, `Counts: ${posterDbCountsLine()}`, `Raw schema keys: ${Object.keys(raw).join(', ')||'internal only'}`, `Status: ${issues.length?issues.join('; '):'ready for iCAD MAKEPOSTER / PLADBOARD'}`];
  C.showHelpPanel('iCAD V0.98 PosterLad Import JSON QA', [{
    heading: 'Import Status',
    lines
  }, {
    heading: 'Mapped Palettes',
    lines: (db.palettes || []).map(p => `${p.name}: generator ${p.colors.join(' / ')}; source ${(p.sourceColors||[]).join(' / ')}`)
  }, {
    heading: 'Mapped Composition Presets',
    lines: (db.compositions || []).map(c => `${c.name}: ${c.sourceComposition||c.family} → ${c.composition}, palette ${c.palette||'current'}, density ${Math.round((c.density||0)*100)}%`)
  }, {
    heading: 'Commands',
    lines: ['`PLADIMPORTV01` reloads embedded Appendix A v0.1.', '`IMPORTPOSTERDB` accepts strict JSON from the style-template window.', '`EXPORTPOSTERDB` exports current normalized iCAD grammar DB.', '`PLAD` applies quick start after import.']
  }]);
  log(`PLADDBQA V0.98: ${issues.length?issues.join('; '):'ready'} · ${posterDbCountsLine()}`);
}
export function posterDbPaletteMeta(name = '') {
  const db = posterDbCurrent(),
    key = posterDbPaletteKey(name || S.posterGrammar.palette);
  return (db.palettes || []).find(p => posterDbPaletteKey(p.name) === key) || null;
}
export function posterDbCompositionMeta(name = '') {
  const db = posterDbCurrent();
  const key = posterDbCompositionKey(name || S.posterGrammar.databaseComposition || S.posterGrammar.composition);
  return (db.compositions || []).find(c => posterDbCompositionKey(c.name) === key || posterDbCompositionKey(c.composition) === key) || null;
}
export function posterDbMotifMeta(name = '') {
  const db = posterDbCurrent(),
    key = posterDbMotifKey(name || S.posterGrammar.motif);
  return (db.motifs || []).find(m => posterDbMotifKey(typeof m === 'string' ? m : m.name) === key || posterDbMotifKey(m.generatorName) === key) || null;
}
export function posterDbCompositionCycleNames() {
  const db = posterDbCurrent(),
    rows = (db.compositions || []).map(c => c.name || c.composition).filter(Boolean);
  return rows.length ? rows : S.posterGrammar.compositions.slice();
}
export function posterDbPresetInfo(comp = '') {
  const preferred = S.posterGrammar.databaseComposition || comp || S.posterGrammar.composition;
  return {
    palette: posterDbPaletteMeta(),
    composition: posterDbCompositionMeta(preferred),
    motif: posterDbMotifMeta()
  };
}
export function posterDbUsageLines() {
  const p = posterDbPaletteMeta(),
    c = posterDbCompositionMeta(),
    m = posterDbMotifMeta(),
    rules = c?.rules || {};
  return [
    `Palette: ${p?.name||S.posterGrammar.palette} · ${p?.label||'current'} · ${(p?.colors||C.posterPalette()).join(' / ')}`,
    `Composition preset: ${c?.name||S.posterGrammar.databaseComposition||S.posterGrammar.composition} → ${c?.composition||S.posterGrammar.composition}`,
    `Density target: ${Math.round((c?.density||0)*100)||'n/a'}% · whitespace target: ${Math.round((c?.whitespace||0)*100)||'n/a'}%`,
    `Accent count: ${Array.isArray(rules.accentCount)?rules.accentCount.join('–'):'default'} · safe margin: ${Math.round((rules.safeMargin||0)*100)||'default'}%`,
    `Motif: ${(typeof m==='string'?m:m?.name)||S.posterGrammar.motif} · ${(typeof m==='string'?'':m?.role)||'current CAD motif'}`
  ];
}

function posterDbGenerationQaPanel() {
  const lines = posterDbUsageLines();
  const s = C.posterStats();
  C.showHelpPanel('iCAD V0.98 PosterLad DB-Driven Generator QA', [{
      heading: 'Current DB Inputs',
      lines
    },
    {
      heading: 'Generated Poster Stats',
      lines: [`Objects: ${s.count}`, `Density estimate: ${(s.density*100).toFixed(1)}%`, `Optical center: ${s.cx.toFixed(1)}, ${s.cy.toFixed(1)}`, `Palette key: ${S.posterGrammar.palette}`, `Composition key: ${S.posterGrammar.composition}`, `Motif key: ${S.posterGrammar.motif}`]
    },
    {
      heading: 'Main Route',
      lines: ['`PLAD` selects the PosterLad starter database.', '`PLADPALETTE name` selects color system.', '`PLADCOMPOSITION name` selects composition preset and its rules.', '`PLADMOTIF name` selects the motif layer.', '`MAKEPOSTER` now adds a DB-driven motif/accent layer based on the selected preset.']
    }
  ]);
  log('PLADGENQA V0.98: DB-driven generator inputs displayed');
}
export function posterDbControls() {
  const db = posterDbCurrent();
  const defaults = {
    intensity: 'BALANCED',
    balance: 'CENTER_OFFSET',
    densityBias: 1,
    accentMultiplier: 1,
    motifScale: 1,
    safeMarginOverride: null,
    caption: true
  };
  db.controls = {
    ...defaults,
    ...(db.controls || {})
  };
  return db.controls;
}

function posterDbSetIntensity(name = '', quiet = false) {
  const key = String(name || '').trim().toUpperCase();
  const presets = {
    QUIET: {
      intensity: 'QUIET',
      densityBias: .82,
      accentMultiplier: .70,
      motifScale: .88
    },
    LIGHT: {
      intensity: 'LIGHT',
      densityBias: .90,
      accentMultiplier: .82,
      motifScale: .92
    },
    BALANCED: {
      intensity: 'BALANCED',
      densityBias: 1,
      accentMultiplier: 1,
      motifScale: 1
    },
    BOLD: {
      intensity: 'BOLD',
      densityBias: 1.18,
      accentMultiplier: 1.25,
      motifScale: 1.10
    },
    DENSE: {
      intensity: 'DENSE',
      densityBias: 1.32,
      accentMultiplier: 1.55,
      motifScale: 1.16
    }
  };
  if (!key || key === 'INFO' || key === 'LIST' || key === '?') {
    C.showHelpPanel('iCAD V0.98 PosterLad Intensity', [{
      heading: 'Intensity Presets',
      lines: ['QUIET: more whitespace, fewer accents', 'LIGHT: slightly open', 'BALANCED: default', 'BOLD: stronger mass and more accents', 'DENSE: heavy experimental poster field']
    }, {
      heading: 'Use',
      lines: ['`PLADINTENSITY QUIET`', '`PLADINTENSITY BOLD`', 'Then run `MAKEPOSTER` or `VARIATE`.']
    }]);
    log('PLADINTENSITY: QUIET / LIGHT / BALANCED / BOLD / DENSE');
    return;
  }
  if (!presets[key]) {
    log('PLADINTENSITY: use QUIET / LIGHT / BALANCED / BOLD / DENSE');
    return
  }
  Object.assign(posterDbControls(), presets[key]);
  if (!quiet) log(`PLADINTENSITY ${key}: density ${posterDbControls().densityBias}, accents ×${posterDbControls().accentMultiplier}`);
}

function posterDbSetBalance(name = '', quiet = false) {
  const key = String(name || '').trim().toUpperCase();
  const allowed = ['CENTER', 'CENTER_OFFSET', 'LEFT', 'RIGHT', 'UP', 'DOWN', 'UPPER_LEFT', 'UPPER_RIGHT', 'LOWER_LEFT', 'LOWER_RIGHT'];
  if (!key || key === 'INFO' || key === 'LIST' || key === '?') {
    C.showHelpPanel('iCAD V0.98 PosterLad Balance', [{
      heading: 'Balance Presets',
      lines: allowed
    }, {
      heading: 'Use',
      lines: ['`PLADBALANCE LEFT`', '`PLADBALANCE UPPER_RIGHT`', 'Then run `MAKEPOSTER` or `VARIATE`.']
    }]);
    log('PLADBALANCE: ' + allowed.join(' / '));
    return;
  }
  if (!allowed.includes(key)) {
    log('PLADBALANCE: ' + allowed.join(' / '));
    return
  }
  posterDbControls().balance = key;
  if (!quiet) log(`PLADBALANCE ${key}`);
}

function posterDbSetCaption(v = '', quiet = false) {
  const key = String(v || '').trim().toUpperCase();
  if (!key || key === 'INFO' || key === '?') {
    log(`PLADCAPTION: ${posterDbControls().caption?'ON':'OFF'}`);
    return
  }
  posterDbControls().caption = C.boolFromArg(key, posterDbControls().caption);
  if (!quiet) log(`PLADCAPTION ${posterDbControls().caption?'ON':'OFF'}`);
}

function posterDbControlPanel(rest = '') {
  const parts = String(rest || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const k = parts[0].toUpperCase(),
      v = parts.slice(1).join(' ');
    if (k === 'INTENSITY') {
      posterDbSetIntensity(v);
      return
    }
    if (k === 'BALANCE') {
      posterDbSetBalance(v);
      return
    }
    if (k === 'CAPTION') {
      posterDbSetCaption(v);
      return
    }
    const c = posterDbControls(),
      num = parseFloat(v);
    if (k === 'DENSITY' && Number.isFinite(num)) {
      c.densityBias = Math.max(.45, Math.min(1.8, num));
      log(`PLADCONTROL DENSITY ${c.densityBias}`);
      return
    }
    if (k === 'ACCENT' && Number.isFinite(num)) {
      c.accentMultiplier = Math.max(0, Math.min(3, num));
      log(`PLADCONTROL ACCENT ${c.accentMultiplier}`);
      return
    }
    if (k === 'MOTIF' && Number.isFinite(num)) {
      c.motifScale = Math.max(.35, Math.min(2, num));
      log(`PLADCONTROL MOTIF ${c.motifScale}`);
      return
    }
    if (k === 'SAFE' && Number.isFinite(num)) {
      c.safeMarginOverride = Math.max(0, Math.min(.25, num > 1 ? num / 100 : num));
      log(`PLADCONTROL SAFE ${Math.round(c.safeMarginOverride*100)}%`);
      return
    }
  }
  const c = posterDbControls();
  C.showHelpPanel('iCAD V0.98 PosterLad Generation Controls', [{
    heading: 'Current Controls',
    lines: [`Intensity: ${c.intensity}`, `Balance: ${c.balance}`, `Density bias: ${c.densityBias}`, `Accent multiplier: ${c.accentMultiplier}`, `Motif scale: ${c.motifScale}`, `Safe margin override: ${c.safeMarginOverride===null?'database rule':Math.round(c.safeMarginOverride*100)+'%'}`, `Caption: ${c.caption?'ON':'OFF'}`]
  }, {
    heading: 'Fast Commands',
    lines: ['`PLADINTENSITY QUIET / LIGHT / BALANCED / BOLD / DENSE`', '`PLADBALANCE LEFT / RIGHT / UPPER_RIGHT / CENTER_OFFSET`', '`PLADCONTROL DENSITY 1.2`', '`PLADCONTROL ACCENT 0.8`', '`PLADCONTROL MOTIF 1.1`', '`PLADCONTROL SAFE 12`', '`PLADCAPTION OFF`']
  }, {
    heading: 'Workflow',
    lines: ['Use these controls before `MAKEPOSTER`, `VARIATE`, or `POSTERSET 12`. They remain saved inside PosterLad Grammar Database JSON.']
  }]);
  log('PLADCONTROL V0.98: generation control panel opened');
}
