// iCAD core sub-module 5/10: 004-05-posterdb-controls (split from core.js
// by tools/split-core-esm.mjs; evaluation order preserved, see core.js).
import {
  S,
  R,
  C
} from './state.js';
import {
  app,
  ctx,
  cx,
  cy
} from './004-01-state-history-grammar-data.js';
import {
  activeEditObjects,
  currentLayoutObjects,
  dist,
  log,
  rangeAvg
} from './004-02-grammar-shell-mode.js';
import {
  applyPosterLadQuickStart,
  posterDbCompositionCycleNames,
  posterDbCompositionKey,
  posterDbCompositionMeta,
  posterDbControls,
  posterDbCurrent,
  posterDbPaletteMeta,
  posterDbPresetInfo,
  posterDbSelectComposition,
  syncPosterDatabaseToGrammar
} from './004-04-array-image-svg.js';
C.posterDbRatioQaPanel = posterDbRatioQaPanel;
C.posterDbBranchQaPanel = posterDbBranchQaPanel;
C.toolbarUsabilityQaPanel = toolbarUsabilityQaPanel;
C.toolbarPolishQaPanel = toolbarPolishQaPanel;
C.posterDbBoard = posterDbBoard;
C.posterPalette = posterPalette;
C.makePoster = makePoster;
C.variatePoster = variatePoster;
C.shufflePoster = shufflePoster;
C.makePosterSet = makePosterSet;
C.handlePosterStyle = handlePosterStyle;
C.handlePosterPalette = handlePosterPalette;
C.handlePosterComposition = handlePosterComposition;
C.togglePosterGuide = togglePosterGuide;
C.posterStats = posterStats;
C.posterBalanceQa = posterBalanceQa;
C.posterColorQa = posterColorQa;
C.posterDensityQa = posterDensityQa;
C.posterWhitespaceQa = posterWhitespaceQa;
C.posterQaStatus = posterQaStatus;
C.posterGrammarPanel = posterGrammarPanel;
C.safeCloneForSave = safeCloneForSave;
C.posterVariantManager = posterVariantManager;
C.makeContactSheet = makeContactSheet;
C.pickVariant = pickVariant;
C.rateVariant = rateVariant;
C.exportPosterBoardManifest = exportPosterBoardManifest;
C.setPosterSeed = setPosterSeed;
C.setPosterLock = setPosterLock;
C.posterRemix = posterRemix;
C.compareVariantsPanel = compareVariantsPanel;
C.duplicateCurrentVariant = duplicateCurrentVariant;
C.curatePosterSet = curatePosterSet;
C.exportFavoriteManifest = exportFavoriteManifest;
C.posterMotifPanel = posterMotifPanel;
C.addPosterMotif = addPosterMotif;
C.posterRefine = posterRefine;
C.posterPaletteRefine = posterPaletteRefine;
C.posterMotifQa = posterMotifQa;
C.makePosterMatrixBoard = makePosterMatrixBoard;
C.handleStylePreset = handleStylePreset;
C.saveCurrentStylePreset = saveCurrentStylePreset;
C.exportStylePresetManifest = exportStylePresetManifest;
C.posterProductionManager = posterProductionManager;
// ===== platform/core/004-05-posterdb-controls.js =====
function posterDbControlShift(ctrl, safe) {
  const k = String(ctrl.balance || 'CENTER_OFFSET').toUpperCase();
  const x = .065 * safe.w,
    y = .050 * safe.h;
  const map = {
    CENTER: [0, 0],
    CENTER_OFFSET: [x * .45, -y * .35],
    LEFT: [-x, 0],
    RIGHT: [x, 0],
    UP: [0, -y],
    DOWN: [0, y],
    UPPER_LEFT: [-x, -y],
    UPPER_RIGHT: [x, -y],
    LOWER_LEFT: [-x, y],
    LOWER_RIGHT: [x, y]
  };
  const v = map[k] || map.CENTER_OFFSET;
  return {
    dx: v[0],
    dy: v[1]
  };
}

function applyPosterDbControlsToObjects(objs, ctx) {
  const ctrl = posterDbControls(),
    center = {
      x: ctx.safe.x + ctx.safe.w / 2,
      y: ctx.safe.y + ctx.safe.h / 2
    };
  const scale = Math.max(.55, Math.min(1.55, Number(ctrl.densityBias || 1) * Number(ctrl.motifScale || 1)));
  const shift = posterDbControlShift(ctrl, ctx.safe);
  objs.forEach((o, idx) => {
    if (!o || o.role === 'background' || o.role === 'caption' || o.role === 'db-caption') return;
    if (idx > 0 && Math.abs(scale - 1) > .01) {
      const so = R.scaleObj(o, center, scale);
      Object.assign(o, so)
    }
    if (shift.dx || shift.dy) R.moveObj(o, shift.dx, shift.dy);
  });
}

function posterDbRatioQaPanel() {
  const p = posterDbPaletteMeta(),
    c = posterDbCompositionMeta(),
    ctrl = posterDbControls(),
    s = posterStats();
  const targetDensity = c?.density || 0,
    targetWhite = c?.whitespace || 0;
  const densityDelta = targetDensity ? ((s.density - targetDensity) * 100).toFixed(1) : 'n/a';
  const whiteActual = Math.max(0, 1 - s.density),
    whiteDelta = targetWhite ? ((whiteActual - targetWhite) * 100).toFixed(1) : 'n/a';
  const colorLines = Object.entries(s.colors).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([col, area]) => `${col}: ${(area/Math.max(1,s.area)*100).toFixed(1)}%`);
  const use = p?.usage || {};
  C.showHelpPanel('iCAD V0.98 PosterLad Ratio QA', [{
    heading: 'Density / Whitespace',
    lines: [`Actual density: ${(s.density*100).toFixed(1)}%`, `Target density: ${targetDensity?Math.round(targetDensity*100)+'%':'n/a'}`, `Density delta: ${densityDelta}%`, `Actual open area: ${(whiteActual*100).toFixed(1)}%`, `Target whitespace: ${targetWhite?Math.round(targetWhite*100)+'%':'n/a'}`, `Whitespace delta: ${whiteDelta}%`]
  }, {
    heading: 'Palette Ratio',
    lines: [`Palette preset: ${p?.name||S.posterGrammar.palette}`, `DB usage target: background ${Math.round((use.background||0)*100)}%, main ${Math.round((use.main||0)*100)}%, secondary ${Math.round((use.secondary||0)*100)}%, accent ${Math.round((use.accent||0)*100)}%, black ${Math.round((use.black||0)*100)}%`, ...(colorLines.length ? colorLines : ['No poster colors yet. Run MAKEPOSTER first.'])]
  }, {
    heading: 'Controls',
    lines: [`Intensity: ${ctrl.intensity}`, `Balance: ${ctrl.balance}`, `Density bias: ${ctrl.densityBias}`, `Accent multiplier: ${ctrl.accentMultiplier}`, `Motif scale: ${ctrl.motifScale}`]
  }]);
  log(`PLADRATIOQA V0.98: density ${(s.density*100).toFixed(1)}%, target ${targetDensity?Math.round(targetDensity*100)+'%':'n/a'}`);
}

function posterDbBranchQaPanel() {
  const db = posterDbCurrent();
  const rows = (db.compositions || []).map(c => `${c.name}: ${c.sourceComposition||c.family} → ${c.composition}${['mosaic_grid','rhythm_bands','urban_structure'].includes(String(c.sourceComposition||c.family).toLowerCase())?' · V0.98 direct branch':' · mapped/fallback'}`);
  C.showHelpPanel('iCAD V0.98 PosterLad Composition Branch QA', [{
    heading: 'Composition Branches',
    lines: rows
  }, {
    heading: 'Direct V0.98 Branches',
    lines: ['`POSTERLAD_MOSAIC_GRID` uses cell grid units: circle, half-circle, quarter-circle, checker, triangle, arc-window.', '`MONO_RHYTHM_ORANGE` uses band / wave / accent-dot rhythm branch.', '`URBAN_RECT_STRUCTURE` uses rectangle, window, arc-window, stair and chamfer structural branch.']
  }]);
  log('PLADBRANCHQA V0.98: composition branch expansion ready');
}

function toolbarUsabilityQaPanel() {
  const rows = [
    `Version: V0.98 Toolbar Usability Correction / Browser-Safe Layout Pass`,
    `Width / Height: ${window.innerWidth} × ${window.innerHeight}`,
    `Compact mode setting: ${S.compactMode}`,
    `Actual class: ${app?.classList.contains('ultra-compact-tools')?'ULTRA':app?.classList.contains('compact-tools')?'COMPACT':'STANDARD'}`,
    `Top rows: title/menu/classic bar are clipped by overflow, not wrapped`,
    `Right rail: OSNAP + Draw Order remains priority; annotation tools are secondary`,
    `Delivery: package-only; do not show HTML preview in ChatGPT`
  ];
  C.showHelpPanel('iCAD V0.98.2 Toolbar Usability QA', [{
    heading: 'Browser Layout Status',
    lines: rows
  }, {
    heading: 'Commands',
    lines: ['`COMPACT ON` regular compact density.', '`COMPACT ULTRA` narrow-screen density.', '`COMPACT AUTO` follows browser size.', '`TOOLBARFIT` / `UIREALQA` opens this panel.']
  }]);
  log('TOOLBARFIT V0.98.2: browser-safe toolbar layout checked');
}

function toolbarPolishQaPanel() {
  const side = document.querySelector('.side'),
    left = document.querySelector('.side.left'),
    right = document.querySelector('.side.right'),
    classic = document.querySelector('.classicbar'),
    main = document.querySelector('.main');
  const lines = [
    `Version: V1.10 Core CAD Completion Alpha`,
    `Mode: ${S.compactMode}`,
    `Title/Menu/Toolbar rows: ${getComputedStyle(app).gridTemplateRows}`,
    `Main rail widths: ${main?getComputedStyle(main).gridTemplateColumns:'n/a'}`,
    `Classicbar height: ${classic?getComputedStyle(classic).height:'n/a'}`,
    `Side rail grid: ${side?getComputedStyle(side).gridTemplateColumns:'n/a'}`,
    `Top toolbar target: 29px shell = 21px button + 3px top + 3px bottom + 2px borders`,
    `Vertical single-column target: 29px visual metric = 23px cell + 3px left + 3px right`,
    `Seam rule: classicbar bottom, left rail top, right rail top, and canvas top share one continuous edge`,
    `Left tools overflow: ${left?left.scrollHeight+' / '+left.clientHeight:'n/a'}`,
    `Right tools overflow: ${right?right.scrollHeight+' / '+right.clientHeight:'n/a'}`,
    'Rule: toolbar cell is square; horizontal toolbar height matches one vertical toolbar column metric; left and right double rails use equal columns and equal background shell.',
    'Titlebar and menubar keep their own AutoCAD-like heights; they are not forced to match toolbar height.'
  ];
  C.showHelpPanel('iCAD V0.99 Toolbar Corner / Seam QA', [{
    heading: 'CAD Shell Metrics',
    lines
  }, {
    heading: 'Commands',
    lines: ['`TOOLBARMETRICSQA` / `TOPTOOLBARQA` / `SHELLQA` opens this check panel.', '`COMPACT AUTO / ON / ULTRA / OFF` changes density.', '`OSNAPQA` checks OSNAP / OTRACK / POLAR state.', '`PLAD` and `POSTERDB` remain the main PosterLad entry points.']
  }]);
  log('TOOLBARMETRICSQA V0.99: toolbar corner centering and top/side seam checked');
}

/** @param {any} count */
function posterDbBoard(count = 12) {
  applyPosterLadQuickStart([]);
  makePosterSet(Math.max(1, Math.min(48, parseInt(count) || 12)));
  try {
    makeContactSheet(0)
  } catch (err) {
    log('PLADBOARD: poster set created; CONTACTSHEET failed: ' + err.message);
    return
  }
  log(`PLADBOARD V0.98: generated ${count||12} PosterLad variants and contact sheet`);
}

function pgFrame(x, y, w, h, color, id, opt = {}) {
  return posterObj({
    type: 'rect',
    a: {
      x,
      y
    },
    b: {
      x: x + w,
      y: y + h
    },
    fill: false,
    color,
    lw: opt.lw ?? 1.1,
    ...opt
  }, id)
}

function pgArc(a, m, b, color, id, opt = {}) {
  return posterObj({
    type: 'arc',
    a,
    m,
    b,
    color,
    lw: opt.lw ?? 1.4,
    ...opt
  }, id)
}

function posterDbAccentCount(rules = {}, rnd = Math.random) {
  const r = Array.isArray(rules.accentCount) ? rules.accentCount : [3, 7];
  const min = Math.max(0, parseInt(r[0]) || 3),
    max = Math.max(min, parseInt(r[1]) || 7);
  return min + Math.floor(rnd() * (max - min + 1));
}

function applyPosterDbGenerationLayer(objs, ctx) {
  const dbComp = ctx.dbInfo?.composition,
    dbMotif = ctx.dbInfo?.motif,
    rules = dbComp?.rules || {},
    motifName = (typeof dbMotif === 'string' ? dbMotif : (dbMotif?.generatorName || dbMotif?.name)) || S.posterGrammar.motif || 'CIRCLE_STACK';
  const ctrl = posterDbControls();
  const accentCount = Math.max(0, Math.round(posterDbAccentCount(rules, ctx.rnd) * Number(ctrl.accentMultiplier || 1))),
    safeMargin = Number.isFinite(ctrl.safeMarginOverride) ? ctrl.safeMarginOverride : (Number.isFinite(rules.safeMargin) ? rules.safeMargin : .08);
  const sx = ctx.safe.x + ctx.safe.w * safeMargin,
    sy = ctx.safe.y + ctx.safe.h * safeMargin,
    sw = ctx.safe.w * (1 - safeMargin * 2),
    sh = ctx.safe.h * (1 - safeMargin * 2),
    cx = sx + sw / 2,
    cy = sy + sh / 2;
  const pick = ctx.pick,
    pal = ctx.pal,
    ink = ctx.ink,
    id = ctx.id,
    rnd = ctx.rnd;
  const radiusBase = Math.min(sw, sh) * Number(ctrl.motifScale || 1);
  if (motifName === 'CIRCLE_STACK') {
    const x = sx + sw * (.18 + rnd() * .58),
      y = sy + sh * (.18 + rnd() * .58);
    for (let i = 0; i < Math.max(3, Math.min(7, accentCount)); i++) objs.push(pgCircle(x + sw * (rnd() - .5) * .12, y + sh * (i * .045 - .12), radiusBase * (.025 + rnd() * .035), pick(i + 3), id, {
      role: 'db-motif circle-stack',
      lw: .12
    }));
  } else if (motifName === 'ARC_WINDOW') {
    const x = sx + sw * (.12 + rnd() * .50),
      y = sy + sh * (.18 + rnd() * .42),
      w = sw * (.16 + rnd() * .12),
      h = sh * (.16 + rnd() * .12),
      col = pick(2);
    objs.push(pgFrame(x, y, w, h, ink, id, {
      role: 'db-motif arc-window frame',
      lw: 1.1
    }));
    objs.push(pgArc({
      x: x,
      y: y + h * .48
    }, {
      x: x + w * .5,
      y: y - h * .30
    }, {
      x: x + w,
      y: y + h * .48
    }, col, id, {
      role: 'db-motif arc-window arc',
      lw: 2.2
    }));
    objs.push(pgCircle(x + w * .52, y + h * .52, Math.min(w, h) * .18, pick(4), id, {
      role: 'db-motif arc-window point',
      lw: .12
    }));
  } else if (motifName === 'BARS') {
    const y = sy + sh * (.18 + rnd() * .62),
      len = sw * (.20 + rnd() * .38);
    for (let i = 0; i < accentCount; i++) {
      const yy = y + i * sh * .025;
      objs.push(pgLine(sx + sw * (.10 + rnd() * .25), yy, sx + sw * (.10 + rnd() * .25) + len, yy + sh * (rnd() - .5) * .04, pick(i + 2), id, {
        role: 'db-motif bars',
        lw: 1.2 + rnd() * 1.8
      }))
    }
  } else if (motifName === 'DOT_FIELD') {
    const cols = Math.max(3, Math.ceil(Math.sqrt(accentCount * 2))),
      rows = Math.max(2, Math.ceil(accentCount / cols) + 1),
      x0 = sx + sw * (.08 + rnd() * .50),
      y0 = sy + sh * (.12 + rnd() * .50),
      step = radiusBase * .045;
    let n = 0;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        if (n++ >= accentCount * 2) break;
        if (rnd() > .30) objs.push(pgCircle(x0 + c * step, y0 + r * step, step * (.10 + rnd() * .18), pick(c + r + 2), id, {
          role: 'db-motif dot-field',
          lw: .08
        }))
      }
  } else if (motifName === 'FRAME_CUT') {
    const x = sx + sw * (.06 + rnd() * .12),
      y = sy + sh * (.06 + rnd() * .12),
      w = sw * (.70 + rnd() * .18),
      h = sh * (.60 + rnd() * .22);
    objs.push(pgFrame(x, y, w, h, ink, id, {
      role: 'db-motif frame-cut outer',
      lw: 1.5
    }));
    objs.push(pgFrame(x + w * .08, y + h * .10, w * .72, h * .66, pick(2), id, {
      role: 'db-motif frame-cut inner',
      lw: 1.0
    }));
    objs.push(pgLine(x, y + h * .82, x + w, y + h * .18, pick(3), id, {
      role: 'db-motif frame-cut diagonal',
      lw: 1.3
    }));
  } else if (motifName === 'LADDER_MARK') {
    const x = sx + sw * (.12 + rnd() * .55),
      y = sy + sh * (.10 + rnd() * .50),
      h = sh * (.28 + rnd() * .28),
      gap = h / Math.max(3, accentCount);
    objs.push(pgLine(x, y, x, y + h, ink, id, {
      role: 'db-motif ladder spine',
      lw: 1.1
    }));
    for (let i = 0; i < accentCount; i++) {
      const yy = y + i * gap;
      objs.push(pgLine(x - sw * .035, yy, x + sw * (.08 + rnd() * .12), yy + sh * (rnd() - .5) * .025, pick(i + 1), id, {
        role: 'db-motif ladder rung',
        lw: 1.0 + rnd() * 1.4
      }))
    }
  } else if (motifName === 'TARGET_DOT') {
    const x = sx + sw * (.22 + rnd() * .56),
      y = sy + sh * (.18 + rnd() * .58),
      r0 = radiusBase * (.07 + rnd() * .06);
    for (let i = 0; i < Math.max(2, Math.min(5, accentCount)); i++) objs.push(pgCircle(x, y, r0 * (1 - i * .16), i % 2 ? pick(i + 2) : ink, id, {
      role: 'db-motif target-dot',
      lw: i % 2 ? .25 : 1.0,
      fill: i % 2 === 0 ? false : true
    }));
  } else if (motifName === 'CAPSULE_BURST') {
    const ox = sx + sw * (.30 + rnd() * .40),
      oy = sy + sh * (.58 + rnd() * .20),
      n = Math.max(5, Math.min(14, accentCount + 4));
    for (let i = 0; i < n; i++) {
      const a = (-80 + i * (160 / Math.max(1, n - 1))) * (Math.PI / 180),
        len = radiusBase * (.08 + rnd() * .13),
        x = ox + Math.cos(a) * len * 2.2,
        y = oy + Math.sin(a) * len * 1.5;
      objs.push(pgEllipse(x, y, len * .40, len * .14, pick(i + 1), id, {
        role: 'db-motif capsule-burst',
        lw: .12
      }))
    }
  } else {
    for (let i = 0; i < accentCount; i++) objs.push(pgCircle(sx + rnd() * sw, sy + rnd() * sh, radiusBase * (.012 + rnd() * .026), pick(i + 2), id, {
      role: 'db-motif generic-accent',
      lw: .08
    }));
  }
  if (ctrl.caption !== false) objs.push(posterObj({
    type: 'text',
    p: {
      x: sx,
      y: sy + sh + Math.max(3, ctx.d.h * .018)
    },
    text: `DB: ${dbComp?.name||ctx.comp} · ${motifName}`,
    size: Math.max(2.8, Math.min(5.2, ctx.d.w * .017)),
    font: S.state.textFont || 'Arial',
    align: 'left',
    color: ink,
    lw: .15,
    role: 'db-caption'
  }, id));
}

function posterPaletteNames() {
  return Object.keys(S.posterGrammar.palettes || {})
}

function posterPalette() {
  return S.posterGrammar.palettes[S.posterGrammar.palette] || S.posterGrammar.palettes.POSTERLAD
}

function posterEnsureLayer() {
  if (!S.layers.items.POSTER) S.layers.items.POSTER = {
    name: 'POSTER',
    color: '#ffffff',
    visible: true,
    locked: false
  };
  return 'POSTER'
}

function posterRand(seed) {
  let t = (seed || 1) >>> 0;
  return function () {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ t >>> 15, 1 | t);
    r ^= r + Math.imul(r ^ r >>> 7, 61 | r);
    return ((r ^ r >>> 14) >>> 0) / 4294967296
  }
}

function posterObj(o, id) {
  return R.applyDefaults({
    ...o,
    source: 'posterGrammar',
    posterId: id,
    layer: 'POSTER',
    color: o.color || '#111111',
    lw: o.lw ?? .35,
    linetype: 'CONTINUOUS',
    posterSolid: true
  })
}

function pgRect(x, y, w, h, fill, id, opt = {}) {
  return posterObj({
    type: 'rect',
    a: {
      x,
      y
    },
    b: {
      x: x + w,
      y: y + h
    },
    fill: true,
    fillColor: fill,
    color: opt.stroke || fill,
    lw: opt.lw ?? .2,
    ...opt
  }, id)
}

function pgCircle(x, y, r, fill, id, opt = {}) {
  return posterObj({
    type: 'circle',
    c: {
      x,
      y
    },
    r,
    fill: true,
    fillColor: fill,
    color: opt.stroke || fill,
    lw: opt.lw ?? .2,
    ...opt
  }, id)
}

function pgEllipse(x, y, rx, ry, fill, id, opt = {}) {
  return posterObj({
    type: 'ellipse',
    c: {
      x,
      y
    },
    rx,
    ry,
    fill: true,
    fillColor: fill,
    color: opt.stroke || fill,
    lw: opt.lw ?? .2,
    ...opt
  }, id)
}

function pgLine(x1, y1, x2, y2, color, id, opt = {}) {
  return posterObj({
    type: 'line',
    a: {
      x: x1,
      y: y1
    },
    b: {
      x: x2,
      y: y2
    },
    color,
    lw: opt.lw ?? 2.5,
    ...opt
  }, id)
}

function pgPoly(pts, fill, id, opt = {}) {
  return posterObj({
    type: 'polygon',
    pts: [...pts.map(p => ({
      x: p.x,
      y: p.y
    })), {
      x: pts[0].x,
      y: pts[0].y
    }],
    closed: true,
    fill: true,
    fillColor: fill,
    color: opt.stroke || fill,
    lw: opt.lw ?? .2,
    ...opt
  }, id)
}

function pgUnitPoly(cx, cy, r, sides, fill, id, opt = {}) {
  const pts = [];
  const rot = Number(opt.rotation || 0) * Math.PI / 180;
  for (let i = 0; i < sides; i++) {
    const a = rot + i * Math.PI * 2 / sides;
    pts.push({
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r
    })
  }
  return pgPoly(pts, fill, id, opt)
}

function pgSemiCircle(cx, cy, r, fill, id, opt = {}) {
  const pts = [];
  const rot = Number(opt.rotation || 0) * Math.PI / 180;
  for (let i = 0; i <= 12; i++) {
    const a = rot + Math.PI * i / 12;
    pts.push({
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r
    })
  }
  pts.push({
    x: cx,
    y: cy
  });
  return pgPoly(pts, fill, id, opt)
}

function pgQuarterCircle(cx, cy, r, fill, id, opt = {}) {
  const pts = [{
      x: cx,
      y: cy
    }],
    rot = Number(opt.rotation || 0) * Math.PI / 180;
  for (let i = 0; i <= 8; i++) {
    const a = rot + Math.PI * .5 * i / 8;
    pts.push({
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r
    })
  }
  return pgPoly(pts, fill, id, opt)
}

function pgChamferBlock(x, y, w, h, cut, fill, id, opt = {}) {
  cut = Math.max(0, Math.min(Math.min(w, h) * .48, cut || Math.min(w, h) * .22));
  return pgPoly([{
    x: x + cut,
    y
  }, {
    x: x + w,
    y
  }, {
    x: x + w,
    y: y + h - cut
  }, {
    x: x + w - cut,
    y: y + h
  }, {
    x,
    y: y + h
  }, {
    x,
    y: y + cut
  }], fill, id, opt)
}

function pgStairShape(x, y, w, h, steps, fill, id, opt = {}) {
  steps = Math.max(2, Math.min(8, parseInt(steps) || 4));
  const pts = [{
      x,
      y: y + h
    }],
    sx = w / steps,
    sy = h / steps;
  for (let i = 0; i < steps; i++) {
    pts.push({
      x: x + i * sx,
      y: y + h - i * sy
    });
    pts.push({
      x: x + (i + 1) * sx,
      y: y + h - i * sy
    })
  }
  pts.push({
    x: x + w,
    y
  });
  pts.push({
    x,
    y
  });
  return pgPoly(pts, fill, id, opt)
}

function pgCapsule(cx, cy, w, h, fill, id, opt = {}) {
  return pgEllipse(cx, cy, w / 2, h / 2, fill, id, {
    ...opt,
    role: opt.role || 'capsule-as-ellipse'
  })
}

function pgNestedCircles(cx, cy, r, count, fill, id, opt = {}) {
  const arr = [];
  for (let i = 0; i < count; i++) arr.push(pgCircle(cx, cy, r * (1 - i / (count + 1)), i % 2 ? fill : (opt.alt || opt.ink || fill), id, {
    ...opt,
    fill: i % 2 === 1,
    lw: opt.lw ?? 1.0,
    role: opt.role || 'nested-circles'
  }));
  return arr
}

function pgWaveLine(x, y, w, amp, waves, color, id, opt = {}) {
  const pts = [];
  const n = 32;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push({
      x: x + w * t,
      y: y + Math.sin(t * Math.PI * 2 * (waves || 2)) * amp
    })
  }
  return posterObj({
    type: 'pline',
    pts,
    color,
    lw: opt.lw ?? 2.4,
    role: opt.role || 'wave-ribbon',
    ...opt
  }, id)
}

function posterDrawUnit(unit, x, y, w, h, col, id, ctx, opt = {}) {
  const u = String(unit || 'rectangle_block').toLowerCase(),
    rnd = ctx.rnd || Math.random,
    rot = (opt.rotation || 0);
  if (u === 'circle' || u === 'small_circle') return [pgCircle(x + w / 2, y + h / 2, Math.min(w, h) * .42, col, id, {
    role: 'unit circle',
    lw: .12
  })];
  if (u === 'half_circle') return [pgSemiCircle(x + w / 2, y + h * .58, Math.min(w, h) * .42, col, id, {
    role: 'unit half_circle',
    rotation: rot,
    lw: .12
  })];
  if (u === 'quarter_circle') return [pgQuarterCircle(x + w * .18, y + h * .82, Math.min(w, h) * .72, col, id, {
    role: 'unit quarter_circle',
    rotation: rot,
    lw: .12
  })];
  if (u === 'triangle') return [pgUnitPoly(x + w / 2, y + h / 2, Math.min(w, h) * .46, 3, col, id, {
    role: 'unit triangle',
    rotation: rot,
    lw: .12
  })];
  if (u === 'checker_cell') {
    const arr = [];
    const nx = 2 + Math.floor(rnd() * 2),
      ny = nx,
      cw = w / nx,
      ch = h / ny;
    for (let r = 0; r < ny; r++)
      for (let c = 0; c < nx; c++)
        if ((r + c) % 2 === 0) arr.push(pgRect(x + c * cw, y + r * ch, cw, ch, col, id, {
          role: 'unit checker_cell',
          lw: .06
        }));
    return arr
  }
  if (u === 'arc_window') return [pgFrame(x + w * .18, y + h * .28, w * .64, h * .56, ctx.ink, id, {
    role: 'unit arc_window frame',
    lw: .7
  }), pgArc({
    x: x + w * .18,
    y: y + h * .45
  }, {
    x: x + w * .5,
    y: y + h * .08
  }, {
    x: x + w * .82,
    y: y + h * .45
  }, col, id, {
    role: 'unit arc_window arc',
    lw: 1.3
  })];
  if (u === 'stair_shape') return [pgStairShape(x + w * .12, y + h * .10, w * .76, h * .80, 3 + Math.floor(rnd() * 3), col, id, {
    role: 'unit stair_shape',
    lw: .12
  })];
  if (u === 'chamfer_block') return [pgChamferBlock(x + w * .10, y + h * .12, w * .80, h * .72, Math.min(w, h) * .22, col, id, {
    role: 'unit chamfer_block',
    lw: .12
  })];
  if (u === 'concentric_circle') return pgNestedCircles(x + w / 2, y + h / 2, Math.min(w, h) * .42, 3, col, id, {
    role: 'unit concentric_circle',
    ink: ctx.ink,
    alt: ctx.ink
  });
  if (u === 'capsule') return [pgCapsule(x + w / 2, y + h / 2, w * .82, h * .34, col, id, {
    role: 'unit capsule',
    lw: .12
  })];
  if (u === 'starburst') {
    const arr = [];
    const cx = x + w / 2,
      cy = y + h / 2,
      rr = Math.min(w, h) * .42;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI * 2 / 8;
      arr.push(pgLine(cx, cy, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, col, id, {
        role: 'unit starburst',
        lw: .7
      }))
    }
    return arr
  }
  if (u === 'wave_ribbon') return [pgWaveLine(x + w * .08, y + h * .50, w * .84, h * .15, 2, col, id, {
    role: 'unit wave_ribbon',
    lw: 1.4
  })];
  return [pgRect(x + w * .10, y + h * .15, w * .80, h * .70, col, id, {
    role: 'unit rectangle_block',
    lw: .12
  })]
}

function posterDbBranchKind(ctx) {
  return String(ctx.dbInfo?.composition?.sourceComposition || ctx.dbInfo?.composition?.family || '').toLowerCase()
}

function addPosterMosaicBranch(objs, ctx) {
  const raw = ctx.dbInfo?.composition?.rules?.raw || {},
    opts = raw.grid_options || [
      [4, 5],
      [5, 7],
      [6, 8]
    ],
    g = opts[Math.floor(ctx.rnd() * opts.length)] || [4, 5],
    cols = g[0] || 4,
    rows = g[1] || 5,
    prob = rangeAvg(raw.cell_fill_probability, .70),
    units = (raw.main_units || ['circle', 'half_circle', 'rectangle_block', 'triangle', 'checker_cell']);
  const sx = ctx.safe.x,
    sy = ctx.safe.y,
    sw = ctx.safe.w,
    sh = ctx.safe.h,
    gap = Math.min(sw / cols, sh / rows) * .08,
    cw = sw / cols,
    ch = sh / rows;
  objs.push(pgFrame(sx, sy, sw, sh, ctx.ink, ctx.id, {
    role: 'branch mosaic outer-grid',
    lw: .45
  }));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (ctx.rnd() > prob) continue;
      const unit = units[Math.floor(ctx.rnd() * units.length)],
        x = sx + c * cw + gap,
        y = sy + r * ch + gap,
        w = cw - gap * 2,
        h = ch - gap * 2,
        col = ctx.pick(r + c + 1),
        rot = ([0, 90, 180, 270])[Math.floor(ctx.rnd() * 4)];
      objs.push(...posterDrawUnit(unit, x, y, w, h, col, ctx.id, ctx, {
        rotation: rot
      }))
    }
}

function addPosterRhythmBandsBranch(objs, ctx) {
  const raw = ctx.dbInfo?.composition?.rules?.raw || {},
    n0 = raw.band_count || [4, 10],
    n = Math.max(3, Math.min(14, Math.round(rangeAvg(n0, 7) + ctx.rnd() * 3 - 1))),
    sx = ctx.safe.x,
    sy = ctx.safe.y,
    sw = ctx.safe.w,
    sh = ctx.safe.h,
    diag = ctx.rnd() > .45;
  for (let i = 0; i < n; i++) {
    const y = sy + sh * (.12 + i / (n + 1) * .76),
      lw = 1.2 + ctx.rnd() * 3.2,
      col = i % 3 === 0 ? ctx.ink : ctx.pick(i + 1);
    if (diag) objs.push(pgLine(sx + sw * .02, y, sx + sw * .98, y + sh * (ctx.rnd() - .5) * .22, col, ctx.id, {
      role: 'branch rhythm band diagonal',
      lw
    }));
    else objs.push(pgLine(sx + sw * (.08 + ctx.rnd() * .12), y, sx + sw * (.78 + ctx.rnd() * .14), y, col, ctx.id, {
      role: 'branch rhythm band horizontal',
      lw
    }))
  }
  const dots = raw.accent_dots || [1, 5],
    dc = Math.max(1, Math.min(7, Math.round(rangeAvg(dots, 3) + ctx.rnd() * 2)));
  for (let i = 0; i < dc; i++) objs.push(pgCircle(sx + sw * (.18 + ctx.rnd() * .64), sy + sh * (.18 + ctx.rnd() * .64), Math.min(sw, sh) * (.025 + ctx.rnd() * .04), ctx.pick(i + 4), ctx.id, {
    role: 'branch rhythm accent-dot',
    lw: .12
  }));
  objs.push(pgWaveLine(sx + sw * .10, sy + sh * (.70 + ctx.rnd() * .12), sw * .78, sh * .04, 2 + Math.floor(ctx.rnd() * 3), ctx.pick(2), ctx.id, {
    role: 'branch rhythm wave',
    lw: 1.6
  }))
}

function addPosterUrbanStructureBranch(objs, ctx) {
  const raw = ctx.dbInfo?.composition?.rules?.raw || {},
    sx = ctx.safe.x,
    sy = ctx.safe.y,
    sw = ctx.safe.w,
    sh = ctx.safe.h,
    nr = raw.rect_count || [8, 18],
    n = Math.max(6, Math.min(22, Math.round(rangeAvg(nr, 12) + ctx.rnd() * 5 - 2))),
    baseY = sy + sh * .10;
  for (let i = 0; i < n; i++) {
    const w = sw * (.06 + ctx.rnd() * .13),
      h = sh * (.14 + ctx.rnd() * .46),
      x = sx + ctx.rnd() * (sw - w),
      y = baseY + ctx.rnd() * (sh * .72 - h),
      col = i % 4 === 0 ? ctx.ink : ctx.pick(i + 1);
    if (i % 5 === 0) objs.push(pgChamferBlock(x, y, w, h, Math.min(w, h) * .24, col, ctx.id, {
      role: 'branch urban chamfer_block',
      lw: .12
    }));
    else objs.push(pgRect(x, y, w, h, col, ctx.id, {
      role: 'branch urban rectangle',
      lw: .12
    }));
    if (i % 3 === 0) objs.push(pgFrame(x + w * .18, y + h * .18, w * .64, h * .26, ctx.ink, ctx.id, {
      role: 'branch urban window',
      lw: .45
    }))
  }
  for (let i = 0; i < 4; i++) {
    const x = sx + sw * (.12 + i * .19 + ctx.rnd() * .04),
      y = sy + sh * (.08 + ctx.rnd() * .18),
      w = sw * .11,
      h = sh * .12;
    objs.push(pgArc({
      x: x,
      y: y + h * .55
    }, {
      x: x + w * .5,
      y: y - h * .15
    }, {
      x: x + w,
      y: y + h * .55
    }, ctx.pick(i + 3), ctx.id, {
      role: 'branch urban arc-window',
      lw: 1.5
    }))
  }
  objs.push(pgStairShape(sx + sw * .08, sy + sh * .70, sw * .22, sh * .18, 4, ctx.pick(5), ctx.id, {
    role: 'branch urban stair_shape',
    lw: .12
  }));
  objs.push(pgLine(sx + sw * .05, sy + sh * .88, sx + sw * .95, sy + sh * .88, ctx.ink, ctx.id, {
    role: 'branch urban ground-line',
    lw: 1.2
  }))
}

function addPosterCompositionBranchExpansion(objs, ctx) {
  const kind = posterDbBranchKind(ctx);
  if (kind === 'mosaic_grid') {
    addPosterMosaicBranch(objs, ctx);
    return true
  }
  if (kind === 'rhythm_bands') {
    addPosterRhythmBandsBranch(objs, ctx);
    return true
  }
  if (kind === 'urban_structure') {
    addPosterUrbanStructureBranch(objs, ctx);
    return true
  }
  return false
}

function posterSafeRect() {
  const d = C.paperDims(),
    m = Math.max(0, S.paper.margin || 0);
  return {
    x: m,
    y: m,
    w: Math.max(1, d.w - m * 2),
    h: Math.max(1, d.h - m * 2),
    d
  }
}

function clearPosterGrammarObjects(redraw = true) {
  const arr = currentLayoutObjects();
  let n = 0;
  for (let i = arr.length - 1; i >= 0; i--) {
    if (arr[i] && arr[i].source === 'posterGrammar') {
      arr.splice(i, 1);
      n++
    }
  }
  if (redraw) {
    S.selected.clear();
    R.draw();
    log(`POSTERGRAMMAR: cleared ${n} poster object(s)`)
  }
  return n
}

function posterCompositionObjects(comp, variant = 1, seed = S.posterGrammar.seed) {
  posterEnsureLayer();
  syncPosterDatabaseToGrammar();
  const pal = posterPalette(),
    safe = posterSafeRect(),
    d = safe.d,
    rnd = posterRand(seed + variant * 997),
    id = 'PG' + Date.now().toString(36) + '_' + variant;
  const dbInfo = posterDbPresetInfo(comp),
    paletteMeta = dbInfo.palette;
  const objs = [];
  const bg = paletteMeta?.background || paletteMeta?.roles?.background || pal[4] || '#f5efe1',
    ink = pal[3] || '#111111';
  objs.push(pgRect(0, 0, d.w, d.h, bg, id, {
    role: 'background',
    lw: 0,
    color: bg,
    dbPalette: paletteMeta?.name || S.posterGrammar.palette
  }));
  const sx = safe.x,
    sy = safe.y,
    sw = safe.w,
    sh = safe.h,
    cx = sx + sw / 2,
    cy = sy + sh / 2;
  const pick = i => pal[(i + variant) % pal.length] || pal[0];
  comp = String(comp || S.posterGrammar.composition || 'BAUHAUS_GRID').toUpperCase();
  const dbBranchExpanded = addPosterCompositionBranchExpansion(objs, {
    id,
    comp,
    variant,
    seed,
    pal,
    safe,
    d,
    rnd,
    pick,
    ink,
    dbInfo
  });
  if (dbBranchExpanded) {
    // V0.98 uses the imported Appendix A composition branch directly before generic generator fallback.
  } else if (comp === 'ORBIT') {
    objs.push(pgCircle(cx, cy, Math.min(sw, sh) * .34, pick(0), id));
    objs.push(pgCircle(cx + sw * .18, cy - sh * .10, Math.min(sw, sh) * .18, pick(1), id));
    objs.push(pgEllipse(cx - sw * .20, cy + sh * .18, sw * .18, sh * .07, pick(2), id));
    for (let i = 0; i < 7; i++) {
      let a = i * Math.PI * 2 / 7 + rnd() * .22,
        rr = Math.min(sw, sh) * (.28 + rnd() * .16);
      objs.push(pgCircle(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, Math.min(sw, sh) * (.025 + rnd() * .03), pick(i + 2), id))
    }
    objs.push(pgLine(sx, cy + sh * .31, sx + sw, cy - sh * .22, ink, id, {
      lw: 1.8
    }));
  } else if (comp === 'STACK') {
    const n = 5 + Math.floor(rnd() * 3),
      gap = sw * .025,
      h = (sh - gap * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      let w = sw * (.48 + rnd() * .45),
        x = sx + (i % 2 ? sw - w : 0) * rnd();
      objs.push(pgRect(x, sy + i * (h + gap), w, h, pick(i), id, {
        lw: .15
      }))
    }
    objs.push(pgCircle(sx + sw * .78, sy + sh * .22, sw * .11, pick(4), id));
    objs.push(pgLine(sx + sw * .08, sy + sh * .88, sx + sw * .92, sy + sh * .08, ink, id, {
      lw: 2.2
    }));
  } else if (comp === 'DIAGONAL_SPLIT') {
    objs.push(pgPoly([{
      x: 0,
      y: 0
    }, {
      x: d.w,
      y: 0
    }, {
      x: 0,
      y: d.h
    }], pick(0), id));
    objs.push(pgPoly([{
      x: d.w,
      y: 0
    }, {
      x: d.w,
      y: d.h
    }, {
      x: 0,
      y: d.h
    }], pick(1), id));
    objs.push(pgCircle(cx - sw * .20, cy, Math.min(sw, sh) * .18, pick(2), id));
    objs.push(pgRect(cx, sy + sh * .18, sw * .32, sh * .52, pick(3), id));
    objs.push(pgLine(sx, sy + sh * .12, sx + sw, sy + sh * .84, ink, id, {
      lw: 3
    }));
  } else if (comp === 'LADDER') {
    const cols = 4,
      gw = sw / cols;
    for (let i = 0; i < cols; i++) {
      objs.push(pgRect(sx + i * gw + gw * .10, sy + sh * (.08 + rnd() * .12), gw * .62, sh * (.64 + rnd() * .18), pick(i), id))
    }
    for (let j = 0; j < 6; j++) {
      let y = sy + sh * (.12 + j * .14);
      objs.push(pgLine(sx + sw * .10, y, sx + sw * .90, y + Math.sin(j + variant) * sh * .04, ink, id, {
        lw: 1.2 + j * .2
      }))
    }
    objs.push(pgCircle(cx, sy + sh * .16, sw * .08, pick(5), id));
  } else if (comp === 'POSTERLAD') {
    objs.push(pgRect(sx + sw * .05, sy + sh * .08, sw * .36, sh * .22, pick(0), id));
    objs.push(pgCircle(sx + sw * .63, sy + sh * .22, sw * .16, pick(1), id));
    objs.push(pgEllipse(sx + sw * .28, sy + sh * .58, sw * .22, sh * .10, pick(2), id));
    objs.push(pgRect(sx + sw * .56, sy + sh * .52, sw * .34, sh * .28, pick(3), id));
    objs.push(pgPoly([{
      x: sx + sw * .08,
      y: sy + sh * .82
    }, {
      x: sx + sw * .70,
      y: sy + sh * .72
    }, {
      x: sx + sw * .88,
      y: sy + sh * .92
    }, {
      x: sx + sw * .18,
      y: sy + sh * .94
    }], pick(5), id));
    objs.push(pgLine(sx + sw * .12, sy + sh * .42, sx + sw * .92, sy + sh * .36, ink, id, {
      lw: 2.4
    }));
    objs.push(pgLine(sx + sw * .45, sy + sh * .08, sx + sw * .36, sy + sh * .92, ink, id, {
      lw: 1.4
    }));
  } else {
    const cols = 3,
      rows = 4,
      gw = sw / cols,
      gh = sh / rows;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        if (rnd() > .38) {
          let x = sx + c * gw + gw * .08,
            y = sy + r * gh + gh * .08,
            w = gw * (.45 + rnd() * .42),
            h = gh * (.38 + rnd() * .48);
          if (rnd() > .52) objs.push(pgRect(x, y, w, h, pick(r + c), id));
          else objs.push(pgCircle(x + w / 2, y + h / 2, Math.min(w, h) * .48, pick(r + c), id));
        }
      }
    objs.push(pgLine(sx, sy + sh * .66, sx + sw, sy + sh * .36, ink, id, {
      lw: 2.3
    }));
    objs.push(pgRect(sx + sw * .08, sy + sh * .08, sw * .20, sh * .08, pick(2), id));
  }
  applyPosterDbGenerationLayer(objs, {
    id,
    comp,
    variant,
    seed,
    pal,
    safe,
    d,
    rnd,
    pick,
    ink,
    dbInfo
  });
  applyPosterDbControlsToObjects(objs, {
    id,
    comp,
    variant,
    seed,
    pal,
    safe,
    d,
    rnd,
    pick,
    ink,
    dbInfo
  });
  const dbLabel = dbInfo.composition?.name || S.posterGrammar.databaseComposition || comp;
  objs.push(posterObj({
    type: 'text',
    p: {
      x: sx,
      y: d.h - Math.max(5, (S.paper.margin || 10) * .35)
    },
    text: `${S.posterGrammar.style} / ${dbLabel} / ${S.posterGrammar.palette} / V${variant}`,
    size: Math.max(3, Math.min(7, d.w * .022)),
    font: S.state.textFont || 'Arial',
    align: 'left',
    color: ink,
    lw: .2,
    role: 'caption'
  }, id));
  return {
    id,
    objects: objs,
    preset: dbLabel,
    motif: S.posterGrammar.motif
  };
}

function makePoster(arg = '') {
  R.switchToLayoutSpace();
  syncPosterDatabaseToGrammar();
  const a = String(arg || '').trim().toUpperCase();
  if (a) {
    const db = posterDbCurrent(),
      hit = (db.compositions || []).find(c => posterDbCompositionKey(c.name) === a || posterDbCompositionKey(c.composition) === a);
    if (hit) posterDbSelectComposition(hit.name, true);
    else if (S.posterGrammar.compositions.includes(a)) S.posterGrammar.composition = a;
    if (S.posterGrammar.styles[a]) S.posterGrammar.style = a;
  }
  clearPosterGrammarObjects(false);
  const gen = posterCompositionObjects(S.posterGrammar.composition, S.posterGrammar.variant, S.posterGrammar.seed);
  const arr = currentLayoutObjects();
  const start = arr.length;
  gen.objects.forEach(o => arr.push(o));
  S.selected.clear();
  for (let i = start; i < arr.length; i++) S.selected.add(i);
  S.posterGrammar.lastPosterId = gen.id;
  S.posterGrammar.lastGeneratedPreset = gen.preset || S.posterGrammar.databaseComposition || S.posterGrammar.composition;
  R.draw();
  log(`MAKEPOSTER V0.98 DB: ${S.posterGrammar.style} / ${S.posterGrammar.lastGeneratedPreset} → ${S.posterGrammar.composition} / palette ${S.posterGrammar.palette} / motif ${S.posterGrammar.motif} / V${S.posterGrammar.variant} (${gen.objects.length} objects)`)
}

function variatePoster(n) {
  if (Number.isFinite(n) && n > 0) S.posterGrammar.variant = n;
  else S.posterGrammar.variant = (S.posterGrammar.variant || 1) + 1;
  makePoster('')
}

function shufflePoster() {
  const comps = S.posterGrammar.compositions,
    pals = posterPaletteNames();
  S.posterGrammar.composition = comps[Math.floor(Math.random() * comps.length)];
  S.posterGrammar.palette = pals[Math.floor(Math.random() * pals.length)];
  S.posterGrammar.seed = Math.floor(Math.random() * 999999);
  S.posterGrammar.variant = (S.posterGrammar.variant || 1) + 1;
  makePoster('');
  log(`SHUFFLE: ${S.posterGrammar.composition}, ${S.posterGrammar.palette}, seed ${S.posterGrammar.seed}`)
}

/** @param {any} count */
function makePosterSet(count = 12) {
  count = Math.max(1, Math.min(48, parseInt(count) || S.posterGrammar.count || 12));
  syncPosterDatabaseToGrammar();
  C.syncActiveLayoutPaper();
  S.posterGrammar.lastSet = [];
  const basePaper = C.clonePaperState();
  const comps = posterDbCompositionCycleNames();
  const oldComp = S.posterGrammar.composition,
    oldDbComp = S.posterGrammar.databaseComposition;
  for (let i = 1; i <= count; i++) {
    const name = 'Poster_' + String(i).padStart(2, '0');
    S.layouts.items[name] = {
      name,
      paper: JSON.parse(JSON.stringify(basePaper)),
      viewports: [],
      layoutObjects: [],
      titleFields: {
        ...S.titleBlockDefaults,
        sheet: name,
        status: 'POSTER STUDY'
      }
    };
    S.layouts.current = name;
    C.applyActiveLayoutPaper();
    C.ensureDefaultViewport();
    const preset = comps[(i - 1) % comps.length];
    posterDbSelectComposition(preset, true);
    const gen = posterCompositionObjects(S.posterGrammar.composition, i, S.posterGrammar.seed + i * 31);
    S.layouts.items[name].layoutObjects = gen.objects;
    S.posterGrammar.lastSet.push(name)
  }
  S.posterGrammar.composition = oldComp;
  S.posterGrammar.databaseComposition = oldDbComp;
  S.layouts.current = S.posterGrammar.lastSet[0];
  C.applyActiveLayoutPaper();
  S.activeViewportIndex = 0;
  R.switchToLayoutSpace(true);
  log(`POSTERSET V0.98 DB: ${count} Layout variants created from ${comps.length} DB composition preset(s) (${S.posterGrammar.lastSet[0]}…${S.posterGrammar.lastSet[S.posterGrammar.lastSet.length-1]})`)
}

function handlePosterStyle(args = [], rest = '') {
  const a = String(args[0] || '').toUpperCase();
  if (!a || ['INFO', '?', 'LIST'].includes(a)) {
    posterGrammarPanel();
    return
  }
  if (!S.posterGrammar.styles[a]) {
    log('POSTERSTYLE: use ' + Object.keys(S.posterGrammar.styles).join(' / '));
    return
  }
  S.posterGrammar.style = a;
  log('POSTERSTYLE ' + a)
}

function handlePosterPalette(args = [], rest = '') {
  const a = String(args[0] || '').toUpperCase();
  if (!a || ['INFO', '?', 'LIST'].includes(a)) {
    posterGrammarPanel();
    return
  }
  if (a === 'APPLY') {
    applyPosterPaletteToSelection();
    return
  }
  if (!S.posterGrammar.palettes[a]) {
    log('POSTERPALETTE: use ' + posterPaletteNames().join(' / ') + ' / APPLY');
    return
  }
  S.posterGrammar.palette = a;
  S.state.color = posterPalette()[0];
  S.state.fill = posterPalette()[1] || posterPalette()[0];
  R.updateTopbarProps();
  log('POSTERPALETTE ' + a)
}

function handlePosterComposition(args = [], rest = '') {
  const a = String(args[0] || '').toUpperCase();
  if (!a || ['INFO', '?', 'LIST'].includes(a)) {
    posterGrammarPanel();
    return
  }
  if (!S.posterGrammar.compositions.includes(a)) {
    log('COMPOSITION: use ' + S.posterGrammar.compositions.join(' / '));
    return
  }
  S.posterGrammar.composition = a;
  log('COMPOSITION ' + a)
}

function applyPosterPaletteToSelection() {
  const pal = posterPalette(),
    arr = activeEditObjects();
  let n = 0;
  [...S.selected].forEach((i, k) => {
    const o = arr[i];
    if (o && !R.isObjectLocked(o)) {
      o.fillColor = pal[k % pal.length];
      o.color = o.fillColor;
      o.fill = true;
      o.posterSolid = true;
      n++
    }
  });
  R.draw();
  log(`POSTERPALETTE APPLY: ${n} selected object(s) colored with ${S.posterGrammar.palette}`)
}

function togglePosterGuide(key, arg) {
  if (!(key in S.posterGrammar.guides)) return;
  const v = arg ? C.boolFromArg(arg, !S.posterGrammar.guides[key]) : !S.posterGrammar.guides[key];
  S.posterGrammar.guides[key] = !!v;
  R.draw();
  log(`${key.toUpperCase()} guide ${v?'ON':'OFF'}`)
}

function drawPosterGrammarGuides() {
  if (S.currentSpace !== 'LAYOUT' || S.viewportEdit) return;
  const g = S.posterGrammar.guides || {},
    d = C.paperDims(),
    m = S.paper.margin || 0,
    b = S.paper.bleed || 0;
  ctx.save();
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 4]);

  function L(a, b) {
    const A = C.layoutScr(a),
      B = C.layoutScr(b);
    ctx.beginPath();
    ctx.moveTo(A.x, A.y);
    ctx.lineTo(B.x, B.y);
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(255,214,96,.35)';
  if (g.grid) {
    const cols = 6,
      rows = 8;
    for (let i = 1; i < cols; i++) L({
      x: d.w * i / cols,
      y: 0
    }, {
      x: d.w * i / cols,
      y: d.h
    });
    for (let j = 1; j < rows; j++) L({
      x: 0,
      y: d.h * j / rows
    }, {
      x: d.w,
      y: d.h * j / rows
    })
  }
  ctx.strokeStyle = 'rgba(102,174,234,.55)';
  if (g.axis) {
    L({
      x: d.w / 2,
      y: 0
    }, {
      x: d.w / 2,
      y: d.h
    });
    L({
      x: 0,
      y: d.h / 2
    }, {
      x: d.w,
      y: d.h / 2
    })
  }
  ctx.strokeStyle = 'rgba(118,212,118,.45)';
  if (g.thirds) {
    L({
      x: d.w / 3,
      y: 0
    }, {
      x: d.w / 3,
      y: d.h
    });
    L({
      x: d.w * 2 / 3,
      y: 0
    }, {
      x: d.w * 2 / 3,
      y: d.h
    });
    L({
      x: 0,
      y: d.h / 3
    }, {
      x: d.w,
      y: d.h / 3
    });
    L({
      x: 0,
      y: d.h * 2 / 3
    }, {
      x: d.w,
      y: d.h * 2 / 3
    })
  }
  ctx.strokeStyle = 'rgba(255,255,255,.28)';
  if (g.diagonal) {
    L({
      x: 0,
      y: 0
    }, {
      x: d.w,
      y: d.h
    });
    L({
      x: d.w,
      y: 0
    }, {
      x: 0,
      y: d.h
    })
  }
  ctx.setLineDash([3, 3]);
  if (g.safe) {
    ctx.strokeStyle = 'rgba(255,255,255,.45)';
    let a = C.layoutScr({
        x: m,
        y: m
      }),
      c = C.layoutScr({
        x: d.w - m,
        y: d.h - m
      });
    ctx.strokeRect(a.x, a.y, c.x - a.x, c.y - a.y)
  }
  if (g.bleed && b) {
    ctx.strokeStyle = 'rgba(255,90,90,.45)';
    let a = C.layoutScr({
        x: -b,
        y: -b
      }),
      c = C.layoutScr({
        x: d.w + b,
        y: d.h + b
      });
    ctx.strokeRect(a.x, a.y, c.x - a.x, c.y - a.y)
  }
  ctx.restore()
}

function posterObjects() {
  return currentLayoutObjects().filter(o => o && o.source === 'posterGrammar')
}

function posterApproxArea(o) {
  const b = R.bbox(o),
    a = Math.max(0, b.maxx - b.minx) * Math.max(0, b.maxy - b.miny);
  if (o.type === 'circle') return Math.PI * o.r * o.r;
  if (o.type === 'ellipse') return Math.PI * Math.abs(o.rx * o.ry);
  if (o.type === 'line') return Math.max(R.resolveLineweight(o), 1) * dist(o.a, o.b);
  return a
}

function posterStats() {
  const objs = posterObjects(),
    d = C.paperDims(),
    paperArea = d.w * d.h;
  let area = 0,
    cx = 0,
    cy = 0,
    colors = {};
  objs.forEach(o => {
    if (o.role === 'background') return;
    const a = posterApproxArea(o);
    area += a;
    const b = R.bbox(o),
      mx = (b.minx + b.maxx) / 2,
      my = (b.miny + b.maxy) / 2;
    cx += mx * a;
    cy += my * a;
    const col = String(o.fillColor || o.color || 'none').toUpperCase();
    colors[col] = (colors[col] || 0) + a
  });
  return {
    count: objs.length,
    area,
    paperArea,
    density: paperArea ? area / paperArea : 0,
    cx: area ? cx / area : d.w / 2,
    cy: area ? cy / area : d.h / 2,
    colors,
    d
  }
}

function posterBalanceQa() {
  const s = posterStats(),
    dx = ((s.cx - s.d.w / 2) / (s.d.w || 1)) * 100,
    dy = ((s.cy - s.d.h / 2) / (s.d.h || 1)) * 100;
  log(`BALANCEQA: optical center ΔX ${dx.toFixed(1)}%, ΔY ${dy.toFixed(1)}%, density ${(s.density*100).toFixed(1)}%, objects ${s.count}`)
}

function posterColorQa() {
  const s = posterStats(),
    entries = Object.entries(s.colors).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c, a]) => `${c}:${(a/Math.max(1,s.area)*100).toFixed(0)}%`);
  log(`COLORQA ${S.posterGrammar.palette}: ${entries.join(' | ')||'no poster colors'}`)
}

function posterDensityQa() {
  const s = posterStats();
  let note = s.density < .22 ? 'quiet/minimal' : s.density > .62 ? 'dense/bold' : 'balanced';
  log(`DENSITYQA: ${(s.density*100).toFixed(1)}% visual density (${note}), ${s.count} poster grammar objects`)
}

function posterWhitespaceQa() {
  const s = posterStats();
  log(`WHITESPACEQA: ${(Math.max(0,1-s.density)*100).toFixed(1)}% estimated open area`)
}

function posterQaStatus() {
  const s = posterStats();
  log(`POSTERQA V0.98: style ${S.posterGrammar.style}, composition ${S.posterGrammar.composition}, palette ${S.posterGrammar.palette}, variant ${S.posterGrammar.variant}, objects ${s.count}, density ${(s.density*100).toFixed(1)}%`)
}

function posterGrammarPanel() {
  C.showHelpPanel('iCAD V0.98 Poster Variation Manager / Contact Sheet', [{
      heading: 'Boundary',
      lines: ['This pass builds a CAD-based poster grammar toolset, not Illustrator Pathfinder, Brush, Appearance, or free Pen Tool.', 'Poster Assist uses Layout objects, CAD geometry, palettes, variants, and QA checks.']
    },
    {
      heading: 'Create',
      lines: ['`MAKEPOSTER` generate one geometric abstract poster in current Layout.', '`VARIATE` generate next variant on the same Layout.', '`SHUFFLE` randomize composition / palette / seed.', '`POSTERSET 12` create 12 Layout variants for testing and selection. `VARIANTMAN` reviews them. `CONTACTSHEET` creates a comparison sheet. `PICKVARIANT 3` and `RATEVARIANT 3 5` support selection.']
    },
    {
      heading: 'Grammar',
      lines: [`Current style: ${S.posterGrammar.style}`, `Current palette: ${S.posterGrammar.palette} (${posterPalette().join(', ')})`, `Current composition: ${S.posterGrammar.composition}`, '`POSTERSTYLE POSTERLAD / BAUHAUS / MINIMAL / BOLD`', '`POSTERPALETTE POSTERLAD / BAUHAUS / NINETIES / MUSEUM / PAPER / MONO`', '`COMPOSITION BAUHAUS_GRID / ORBIT / STACK / DIAGONAL_SPLIT / LADDER / POSTERLAD`']
    },
    {
      heading: 'Guides / QA',
      lines: ['`PGRID` / `AXIS` / `THIRDS` / `DIAG` / `SAFEFRAME` / `BLEEDFRAME` toggle poster guides.', '`BALANCEQA` checks optical center.', '`COLORQA` checks color ratio.', '`DENSITYQA` and `WHITESPACEQA` estimate visual density and open area.', '`POSTERQA` summarizes the current poster grammar state.']
    },
    {
      heading: 'V0.98 Curation / Motif / Refinement',
      lines: ['`COMPAREVARIANTS` ranks variants for review.', '`CURATESET 4` creates a curated board from rated 4+ variants.', '`MOTIF` opens the motif library; `ADDMOTIF` places CAD motif geometry.', '`POSTERREFINE` normalizes poster objects for final review.', '`MATRIXBOARD` creates a matrix comparison board.', '`EXPORTFAVORITES` exports a favorite manifest.']
    }
  ]);
  log('POSTERGRAMMAR: panel opened')
}

function safeCloneForSave(o) {
  // Same JSON semantics as before; C.cloneObj is the fast hand clone
  // (004-09b), with JSON fallback until it is registered at startup.
  return C.cloneObj ? C.cloneObj(o) : JSON.parse(JSON.stringify(o))
}

function posterVariantNames() {
  const set = (S.posterGrammar.lastSet || []).filter(n => S.layouts.items && S.layouts.items[n]);
  if (set.length) return set;
  return R.layoutNames().filter(n => /^Poster_\d+/i.test(n) && S.layouts.items[n]).sort();
}

function posterVariantByArg(v) {
  const names = posterVariantNames();
  if (!v) return S.layouts.current;
  const s = String(v).trim();
  const n = parseInt(s);
  if (Number.isFinite(n) && n >= 1 && n <= names.length) return names[n - 1];
  if (S.layouts.items[s]) return s;
  const found = names.find(x => x.toUpperCase() === s.toUpperCase());
  return found || S.layouts.current;
}

function posterLayoutObjects(name) {
  const lay = S.layouts.items && S.layouts.items[name];
  return lay && Array.isArray(lay.layoutObjects) ? lay.layoutObjects : []
}

function posterVariantStats(name) {
  const old = S.layouts.current;
  S.layouts.current = name;
  const st = posterStats();
  S.layouts.current = old;
  return st;
}

function posterVariantManager() {
  const names = posterVariantNames();
  const lines = names.length ? names.slice(0, 30).map((n, i) => {
    const r = S.posterGrammar.variantRatings[n] || 0;
    const st = posterVariantStats(n);
    return `${i+1}. ${n}${n===S.layouts.current?' *':''}　★${r}　objects ${st.count}　density ${(st.density*100).toFixed(0)}%`;
  }) : ['No poster set yet. Use `POSTERSET 12` first.'];
  C.showHelpPanel('iCAD V0.98 Variant Manager', [{
      heading: 'Current Set',
      lines
    },
    {
      heading: 'Commands',
      lines: ['`CONTACTSHEET` builds a comparison layout from current poster set.', '`PICKVARIANT 3` jumps to Poster_03.', '`RATEVARIANT 3 5` gives Poster_03 five stars.', '`FAVORITE 3` is shortcut for five stars.', '`POSTERLOCK PALETTE ON` keeps palette while remixing.', '`POSTERREMIX 12` creates a new locked/unlocked study set.', '`EXPORTBOARD` exports a JSON board manifest for selection review.', '`COMPAREVARIANTS` ranks variants, `CURATESET 4` builds favorite board, `EXPORTFAVORITES` exports rated picks.']
    }
  ]);
  log(`VARIANTMAN: ${names.length} variant(s), current ${S.layouts.current}`);
}

function scaleClonePosterObj(o, fromD, to) {
  const sx = to.w / (fromD.w || 1),
    sy = to.h / (fromD.h || 1),
    sc = Math.min(sx, sy);
  const map = p => ({
    x: to.x + p.x * sx,
    y: to.y + p.y * sy
  });
  const c = C.cloneObj(o);
  c.source = 'posterContactSheet';
  c.contactFrom = o.layout || '';
  c.posterSolid = !!o.posterSolid;
  c.lw = Math.max(.08, (o.lw || .35) * sc);
  c.locked = false;
  if (c.a) c.a = map(c.a);
  if (c.b) c.b = map(c.b);
  if (c.p) c.p = map(c.p);
  if (c.c) c.c = map(c.c);
  if (c.m) c.m = map(c.m);
  if (c.v) c.v = map(c.v);
  if (c.pts) c.pts = c.pts.map(map);
  if (Number.isFinite(c.r)) c.r *= sc;
  if (Number.isFinite(c.r1)) c.r1 *= sc;
  if (Number.isFinite(c.r2)) c.r2 *= sc;
  if (Number.isFinite(c.rx)) c.rx *= sx;
  if (Number.isFinite(c.ry)) c.ry *= sy;
  if (Number.isFinite(c.size)) c.size *= sc;
  c.layout = S.layouts.current;
  return c;
}

function makeContactSheet(count = 0) {
  const names = posterVariantNames();
  if (!names.length) {
    log('CONTACTSHEET: create variants first with POSTERSET 12');
    return
  }
  const use = count ? names.slice(0, Math.max(1, Math.min(count, names.length))) : names;
  C.syncActiveLayoutPaper();
  const oldCurrent = S.layouts.current,
    basePaper = C.clonePaperState(),
    fromD = C.paperDims();
  const cols = Math.max(1, S.posterGrammar.contactSheet.cols || 3),
    rows = Math.ceil(use.length / cols);
  const gap = S.posterGrammar.contactSheet.gap || 5,
    margin = S.posterGrammar.contactSheet.margin || 8;
  const sheetW = Math.max(basePaper.w, cols * 70 + margin * 2 + gap * (cols - 1));
  const aspect = fromD.h / (fromD.w || 1),
    tileW = (sheetW - margin * 2 - gap * (cols - 1)) / cols,
    tileH = tileW * aspect;
  const labelH = S.posterGrammar.contactSheet.showLabels ? 10 : 0;
  const sheetH = Math.max(basePaper.h, margin * 2 + rows * (tileH + labelH) + gap * (rows - 1));
  const name = 'Poster_ContactSheet';
  S.layouts.items[name] = {
    name,
    paper: {
      ...basePaper,
      name: 'CUSTOM',
      w: sheetW,
      h: sheetH,
      orientation: sheetW > sheetH ? 'LANDSCAPE' : 'PORTRAIT'
    },
    viewports: [],
    layoutObjects: [],
    titleFields: {
      ...S.titleBlockDefaults,
      sheet: name,
      status: 'VARIANT REVIEW'
    }
  };
  S.layouts.current = name;
  C.applyActiveLayoutPaper();
  const arr = S.layouts.items[name].layoutObjects;
  arr.push(posterObj({
    type: 'rect',
    a: {
      x: 0,
      y: 0
    },
    b: {
      x: sheetW,
      y: sheetH
    },
    fill: true,
    fillColor: '#111111',
    color: '#111111',
    lw: 0,
    role: 'contact-bg'
  }, 'CONTACT'));
  use.forEach((lname, i) => {
    const col = i % cols,
      row = Math.floor(i / cols),
      x = margin + col * (tileW + gap),
      y = margin + row * (tileH + labelH + gap);
    arr.push(posterObj({
      type: 'rect',
      a: {
        x,
        y
      },
      b: {
        x: x + tileW,
        y: y + tileH
      },
      fill: false,
      color: '#d6d6d6',
      lw: .25,
      role: 'contact-frame'
    }, 'CONTACT'));
    const src = posterLayoutObjects(lname).filter(o => o && o.source === 'posterGrammar');
    src.forEach(o => arr.push(scaleClonePosterObj(o, fromD, {
      x,
      y,
      w: tileW,
      h: tileH
    })));
    if (S.posterGrammar.contactSheet.showLabels) {
      const rating = S.posterGrammar.variantRatings[lname] || 0;
      arr.push(posterObj({
        type: 'text',
        p: {
          x,
          y: y + tileH + labelH * .7
        },
        text: `${i+1}. ${lname}  ★${rating}`,
        size: Math.max(2.6, Math.min(4.5, tileW * .035)),
        font: S.state.textFont || 'Arial',
        align: 'left',
        color: '#f4f1e8',
        lw: .1,
        role: 'contact-label'
      }, 'CONTACT'));
    }
  });
  S.posterGrammar.lastContactSheet = name;
  S.posterGrammar.currentPick = oldCurrent;
  S.activeViewportIndex = 0;
  R.switchToLayoutSpace(true);
  log(`CONTACTSHEET: ${use.length} variants arranged in ${cols} columns`);
}

function pickVariant(v) {
  const name = posterVariantByArg(v);
  if (!name || !S.layouts.items[name]) {
    log('PICKVARIANT: not found');
    return
  }
  S.posterGrammar.currentPick = name;
  C.switchLayoutByName(name);
  log(`PICKVARIANT: ${name}`);
}

function rateVariant(v, score) {
  const names = posterVariantNames();
  let name, rate;
  if (score === undefined && v !== undefined && S.layouts.items[S.layouts.current]) {
    name = S.layouts.current;
    rate = parseInt(v)
  } else {
    name = posterVariantByArg(v);
    rate = parseInt(score)
  }
  if (!name || !S.layouts.items[name]) {
    log('RATEVARIANT: variant not found');
    return
  }
  if (!Number.isFinite(rate)) rate = 5;
  rate = Math.max(0, Math.min(5, rate));
  S.posterGrammar.variantRatings[name] = rate;
  log(`RATEVARIANT: ${name} ★${rate}`);
}

function exportPosterBoardManifest() {
  const names = posterVariantNames();
  const items = names.map((n, i) => {
    const st = posterVariantStats(n);
    return {
      index: i + 1,
      name: n,
      rating: S.posterGrammar.variantRatings[n] || 0,
      density: +(st.density * 100).toFixed(1),
      objects: st.count,
      colors: Object.keys(st.colors).slice(0, 8)
    }
  });
  const payload = {
    app: 'iCAD',
    version: 'V0.98',
    type: 'poster-board-manifest',
    createdAt: new Date().toISOString(),
    style: S.posterGrammar.style,
    palette: S.posterGrammar.palette,
    composition: S.posterGrammar.composition,
    seed: S.posterGrammar.seed,
    currentPick: S.posterGrammar.currentPick || S.layouts.current,
    contactSheet: S.posterGrammar.lastContactSheet,
    items
  };
  C.downloadText('iCAD_poster_board_manifest_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.json', JSON.stringify(payload, null, 2), 'application/json');
  log(`EXPORTBOARD: ${items.length} variant entries exported`);
}

function setPosterSeed(v) {
  if (!v || String(v).toUpperCase() === 'RANDOM') {
    S.posterGrammar.seed = Math.floor(Math.random() * 999999);
    log('POSTERSEED RANDOM: ' + S.posterGrammar.seed);
    return
  }
  const n = parseInt(v);
  if (!Number.isFinite(n)) {
    log(`POSTERSEED current ${S.posterGrammar.seed}`);
    return
  }
  S.posterGrammar.seed = n;
  log('POSTERSEED ' + n);
}

function setPosterLock(rest = '') {
  const p = String(rest || '').trim().split(/\s+/),
    key = (p[0] || '').toLowerCase(),
    val = p[1];
  if (!key || !(key in S.posterGrammar.locks)) {
    log(`POSTERLOCK: palette ${S.posterGrammar.locks.palette?'ON':'OFF'}, composition ${S.posterGrammar.locks.composition?'ON':'OFF'}, style ${S.posterGrammar.locks.style?'ON':'OFF'}`);
    return
  }
  S.posterGrammar.locks[key] = C.boolFromArg(val, !S.posterGrammar.locks[key]);
  log(`POSTERLOCK ${key.toUpperCase()} ${S.posterGrammar.locks[key]?'ON':'OFF'}`);
}

function posterRemix(count = 12) {
  const comps = S.posterGrammar.compositions,
    pals = posterPaletteNames(),
    styles = Object.keys(S.posterGrammar.styles || {});
  const old = {
    composition: S.posterGrammar.composition,
    palette: S.posterGrammar.palette,
    style: S.posterGrammar.style
  };
  count = Math.max(1, Math.min(48, count || 12));
  C.syncActiveLayoutPaper();
  S.posterGrammar.lastSet = [];
  const basePaper = C.clonePaperState();
  for (let i = 1; i <= count; i++) {
    if (!S.posterGrammar.locks.composition) S.posterGrammar.composition = comps[(i - 1 + Math.floor(Math.random() * comps.length)) % comps.length];
    if (!S.posterGrammar.locks.palette) S.posterGrammar.palette = pals[(i - 1 + Math.floor(Math.random() * pals.length)) % pals.length];
    if (!S.posterGrammar.locks.style) S.posterGrammar.style = styles[(i - 1 + Math.floor(Math.random() * styles.length)) % styles.length];
    const name = 'Poster_' + String(i).padStart(2, '0');
    S.layouts.items[name] = {
      name,
      paper: JSON.parse(JSON.stringify(basePaper)),
      viewports: [],
      layoutObjects: [],
      titleFields: {
        ...S.titleBlockDefaults,
        sheet: name,
        status: 'POSTER REMIX'
      }
    };
    S.layouts.current = name;
    C.applyActiveLayoutPaper();
    C.ensureDefaultViewport();
    const gen = posterCompositionObjects(S.posterGrammar.composition, i, S.posterGrammar.seed + i * 131);
    S.layouts.items[name].layoutObjects = gen.objects;
    S.posterGrammar.lastSet.push(name);
  }
  S.posterGrammar.composition = old.composition;
  S.posterGrammar.palette = old.palette;
  S.posterGrammar.style = old.style;
  S.layouts.current = S.posterGrammar.lastSet[0];
  C.applyActiveLayoutPaper();
  S.activeViewportIndex = 0;
  R.switchToLayoutSpace(true);
  log(`POSTERREMIX: ${count} variants created with locks P:${S.posterGrammar.locks.palette?'ON':'OFF'} C:${S.posterGrammar.locks.composition?'ON':'OFF'} S:${S.posterGrammar.locks.style?'ON':'OFF'}`);
}

function posterCurationNames(minRating = 4) {
  const names = posterVariantNames();
  return names.filter(n => (S.posterGrammar.variantRatings[n] || 0) >= minRating);
}

function compareVariantsPanel() {
  const names = posterVariantNames();
  const rows = names.map((n, i) => {
    const st = posterVariantStats(n),
      r = S.posterGrammar.variantRatings[n] || 0;
    return {
      n,
      i,
      r,
      st
    }
  }).sort((a, b) => (b.r - a.r) || (Math.abs(.42 - b.st.density) - Math.abs(.42 - a.st.density)));
  const lines = rows.length ? rows.slice(0, 36).map(x => `${x.i+1}. ${x.n}${x.n===S.layouts.current?' *':''}　★${x.r}　density ${(x.st.density*100).toFixed(1)}%　colors ${Object.keys(x.st.colors).length}　objects ${x.st.count}`) : ['No variants. Use `POSTERSET 12` first.'];
  C.showHelpPanel('iCAD V0.98 Variant Compare / Curation', [{
      heading: 'Ranked Variants',
      lines
    },
    {
      heading: 'Commands',
      lines: ['`RATEVARIANT 3 5` give Poster_03 five stars.', '`CURATESET 4` builds a curated contact sheet from variants rated 4+.', '`DUPVARIANT MyPoster` duplicates current Layout for manual refinement.', '`POSTERREFINE` normalizes palette / lineweight / fills for selected or current poster.', '`EXPORTFAVORITES` exports a JSON manifest of rated favorites.']
    }
  ]);
  log(`COMPAREVARIANTS: ${rows.length} variant(s) ranked`);
}

function duplicateCurrentVariant(name = '') {
  C.syncActiveLayoutPaper();
  const src = S.layouts.items && S.layouts.items[S.layouts.current];
  if (!src) {
    log('DUPVARIANT: no current layout');
    return
  }
  const base = String(name || '').trim() || ('Curated_' + new Date().toISOString().replace(/[-:T.]/g, '').slice(0, 12));
  const key = C.sanitizeLayoutName(base);
  S.layouts.items[key] = JSON.parse(JSON.stringify(src));
  S.layouts.items[key].name = key;
  if (S.layouts.items[key].titleFields) {
    S.layouts.items[key].titleFields.sheet = key;
    S.layouts.items[key].titleFields.status = 'CURATED COPY'
  }
  S.layouts.current = key;
  S.posterGrammar.curation.lastDuplicate = key;
  C.applyActiveLayoutPaper();
  S.activeViewportIndex = 0;
  R.switchToLayoutSpace(true);
  log('DUPVARIANT: ' + key + ' created from current layout');
}

/** @param {any} minRating */
function curatePosterSet(minRating = 4) {
  minRating = Math.max(0, Math.min(5, parseInt(minRating) || 4));
  const chosen = posterCurationNames(minRating);
  if (!chosen.length) {
    log(`CURATESET: no variants rated ${minRating}+; use RATEVARIANT first`);
    return
  }
  S.posterGrammar.curation.minRating = minRating;
  S.posterGrammar.curation.lastCurated = chosen.slice();
  const oldSet = S.posterGrammar.lastSet;
  S.posterGrammar.lastSet = chosen.slice();
  makeContactSheet(chosen.length);
  S.posterGrammar.lastSet = oldSet;
  const lay = S.layouts.items[S.posterGrammar.lastContactSheet];
  if (lay) {
    lay.name = 'Poster_Curated';
    S.layouts.items.Poster_Curated = lay;
    delete S.layouts.items[S.posterGrammar.lastContactSheet];
    S.posterGrammar.lastContactSheet = 'Poster_Curated';
    S.layouts.current = 'Poster_Curated';
    C.applyActiveLayoutPaper();
  }
  log(`CURATESET: ${chosen.length} favorite variant(s) rated ${minRating}+ arranged in Poster_Curated`);
}

/** @param {any} minRating */
function exportFavoriteManifest(minRating = 4) {
  minRating = Math.max(0, Math.min(5, parseInt(minRating) || 4));
  const names = posterCurationNames(minRating);
  const items = names.map((n, i) => {
    const st = posterVariantStats(n);
    return {
      index: i + 1,
      name: n,
      rating: S.posterGrammar.variantRatings[n] || 0,
      note: S.posterGrammar.variantNotes[n] || '',
      density: +(st.density * 100).toFixed(1),
      objects: st.count,
      colors: Object.keys(st.colors).slice(0, 10)
    }
  });
  const payload = {
    app: 'iCAD',
    version: 'V0.98',
    type: 'poster-favorites-manifest',
    createdAt: new Date().toISOString(),
    minRating,
    style: S.posterGrammar.style,
    palette: S.posterGrammar.palette,
    composition: S.posterGrammar.composition,
    seed: S.posterGrammar.seed,
    curatedLayout: S.posterGrammar.lastContactSheet,
    items
  };
  C.downloadText('iCAD_poster_favorites_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.json', JSON.stringify(payload, null, 2), 'application/json');
  log(`EXPORTFAVORITES: ${items.length} favorite variant(s) exported`);
}

function posterMotifNames() {
  return Object.keys(S.posterGrammar.motifs || {})
}

function posterMotifPanel(arg = '') {
  const a = String(arg || '').trim().toUpperCase();
  if (a && S.posterGrammar.motifs[a]) {
    S.posterGrammar.motif = a;
    log('MOTIF current: ' + a);
    return
  }
  C.showHelpPanel('iCAD V0.98 Motif Library', [{
      heading: 'Current Motif',
      lines: [`Current: ${S.posterGrammar.motif}`, `Available: ${posterMotifNames().join(' / ')}`]
    },
    {
      heading: 'Commands',
      lines: ['`MOTIF CIRCLE_STACK / ARC_WINDOW / BARS / DOT_FIELD / FRAME_CUT / LADDER_MARK` sets current motif.', '`ADDMOTIF` places current motif into the active Layout poster.', '`MOTIFQA` counts motif objects in the current Layout.', 'Motifs are CAD geometry groups, not Illustrator symbols or brushes.']
    }
  ]);
  log('MOTIF: ' + S.posterGrammar.motif);
}

function addPosterMotif(arg = '') {
  R.switchToLayoutSpace();
  const key = String(arg || S.posterGrammar.motif || 'CIRCLE_STACK').trim().toUpperCase();
  if (!S.posterGrammar.motifs[key]) {
    log('ADDMOTIF: use ' + posterMotifNames().join(' / '));
    return
  }
  S.posterGrammar.motif = key;
  const safe = posterSafeRect(),
    d = safe.d,
    pal = posterPalette(),
    id = 'MOTIF_' + Date.now().toString(36),
    arr = currentLayoutObjects();
  const sx = safe.x,
    sy = safe.y,
    sw = safe.w,
    sh = safe.h,
    cx = sx + sw / 2,
    cy = sy + sh / 2;
  const before = arr.length;
  const add = o => arr.push(posterObj({
    ...o,
    role: 'motif',
    motif: key
  }, id));
  if (key === 'CIRCLE_STACK') {
    add({
      type: 'circle',
      c: {
        x: cx - sw * .18,
        y: cy - sh * .05
      },
      r: Math.min(sw, sh) * .18,
      fill: true,
      fillColor: pal[0],
      color: pal[0],
      lw: .2
    });
    add({
      type: 'circle',
      c: {
        x: cx + sw * .08,
        y: cy - sh * .02
      },
      r: Math.min(sw, sh) * .13,
      fill: true,
      fillColor: pal[1],
      color: pal[1],
      lw: .2
    });
    add({
      type: 'rect',
      a: {
        x: cx - sw * .3,
        y: cy + sh * .14
      },
      b: {
        x: cx + sw * .28,
        y: cy + sh * .2
      },
      fill: true,
      fillColor: pal[3],
      color: pal[3],
      lw: .2
    });
  } else if (key === 'ARC_WINDOW') {
    add({
      type: 'rect',
      a: {
        x: sx + sw * .16,
        y: sy + sh * .18
      },
      b: {
        x: sx + sw * .84,
        y: sy + sh * .78
      },
      fill: true,
      fillColor: pal[4] || '#f5efe1',
      color: pal[3] || '#111',
      lw: .6
    });
    add({
      type: 'circle',
      c: {
        x: cx,
        y: sy + sh * .48
      },
      r: sw * .25,
      fill: true,
      fillColor: pal[2],
      color: pal[2],
      lw: .2
    });
    add({
      type: 'rect',
      a: {
        x: sx + sw * .16,
        y: sy + sh * .48
      },
      b: {
        x: sx + sw * .84,
        y: sy + sh * .78
      },
      fill: true,
      fillColor: pal[4] || '#f5efe1',
      color: pal[4] || '#f5efe1',
      lw: 0
    });
  } else if (key === 'BARS') {
    for (let i = 0; i < 6; i++) add({
      type: 'rect',
      a: {
        x: sx + sw * (.18 + i * .09),
        y: sy + sh * (.22 + (i % 2) * .08)
      },
      b: {
        x: sx + sw * (.22 + i * .09),
        y: sy + sh * (.75 - (i % 3) * .06)
      },
      fill: true,
      fillColor: pal[i % pal.length],
      color: pal[i % pal.length],
      lw: .15
    });
  } else if (key === 'DOT_FIELD') {
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 6; x++) add({
        type: 'circle',
        c: {
          x: sx + sw * (.2 + x * .105),
          y: sy + sh * (.24 + y * .1)
        },
        r: Math.min(sw, sh) * (.018 + ((x + y) % 3) * .007),
        fill: true,
        fillColor: pal[(x + y) % pal.length],
        color: pal[(x + y) % pal.length],
        lw: .1
      });
  } else if (key === 'FRAME_CUT') {
    add({
      type: 'rect',
      a: {
        x: sx + sw * .1,
        y: sy + sh * .12
      },
      b: {
        x: sx + sw * .9,
        y: sy + sh * .86
      },
      fill: false,
      color: pal[3],
      lw: 1.2
    });
    add({
      type: 'rect',
      a: {
        x: sx + sw * .18,
        y: sy + sh * .22
      },
      b: {
        x: sx + sw * .62,
        y: sy + sh * .54
      },
      fill: true,
      fillColor: pal[0],
      color: pal[0],
      lw: .2
    });
    add({
      type: 'circle',
      c: {
        x: sx + sw * .68,
        y: sy + sh * .58
      },
      r: Math.min(sw, sh) * .12,
      fill: true,
      fillColor: pal[1],
      color: pal[1],
      lw: .2
    });
  } else if (key === 'LADDER_MARK') {
    for (let i = 0; i < 5; i++) add({
      type: 'rect',
      a: {
        x: sx + sw * (.28 + i * .055),
        y: sy + sh * (.22 + i * .08)
      },
      b: {
        x: sx + sw * (.68 + i * .055),
        y: sy + sh * (.25 + i * .08)
      },
      fill: true,
      fillColor: pal[i % pal.length],
      color: pal[i % pal.length],
      lw: .15
    });
    add({
      type: 'line',
      a: {
        x: sx + sw * .27,
        y: sy + sh * .2
      },
      b: {
        x: sx + sw * .5,
        y: sy + sh * .7
      },
      color: pal[3],
      lw: .8
    });
    add({
      type: 'line',
      a: {
        x: sx + sw * .71,
        y: sy + sh * .25
      },
      b: {
        x: sx + sw * .86,
        y: sy + sh * .75
      },
      color: pal[3],
      lw: .8
    });
  }
  S.selected.clear();
  for (let i = before; i < arr.length; i++) S.selected.add(i);
  R.draw();
  log(`ADDMOTIF ${key}: ${arr.length-before} CAD geometry object(s) added`);
}

function posterRefine(arg = '') {
  const mode = String(arg || S.posterGrammar.refinement.contrast || 'HIGH').trim().toUpperCase();
  if (['HIGH', 'SOFT', 'MONO'].includes(mode)) S.posterGrammar.refinement.contrast = mode;
  const pal = posterPalette(),
    arr = currentLayoutObjects();
  const idx = [...S.selected].filter(i => arr[i]).length ? [...S.selected].filter(i => arr[i]) : arr.map((o, i) => o && o.source === 'posterGrammar' ? i : -1).filter(i => i >= 0);
  let n = 0;
  idx.forEach((i, k) => {
    const o = arr[i];
    if (!o || R.isObjectLocked(o)) return;
    if (S.posterGrammar.refinement.solidFill && (o.type === 'rect' || o.type === 'circle' || o.type === 'ellipse' || o.type === 'polygon' || o.type === 'pline')) {
      o.fill = true;
      o.posterSolid = true;
      o.fillColor = o.fillColor || pal[k % pal.length]
    }
    if (S.posterGrammar.refinement.normalizeLineweight) o.lw = Math.max(.08, Math.min(1.2, o.lw || .35));
    if (mode === 'MONO') {
      o.color = k % 2 ? '#ffffff' : '#000000';
      if (o.fill) o.fillColor = o.color
    } else if (mode === 'SOFT') {
      if (o.fill) o.fillColor = pal[(k + 4) % pal.length] || o.fillColor;
      o.color = o.fillColor || o.color
    } else {
      o.color = o.fillColor || o.color || pal[k % pal.length]
    }
    o.refined = true;
    n++
  });
  S.posterGrammar.refinement.lastReport = `${n} objects refined / ${mode}`;
  R.draw();
  log('POSTERREFINE: ' + S.posterGrammar.refinement.lastReport);
}

function posterPaletteRefine(arg = 'INFO') {
  const a = String(arg || 'INFO').toUpperCase();
  if (['INFO', '?', 'LIST'].includes(a)) {
    C.showHelpPanel('iCAD V0.98 Palette Refinement', [{
      heading: 'Current',
      lines: [`Palette: ${S.posterGrammar.palette}`, `Contrast mode: ${S.posterGrammar.refinement.contrast}`, `Colors: ${posterPalette().join(' / ')}`]
    }, {
      heading: 'Commands',
      lines: ['`PALREFINE HIGH` high contrast poster colors.', '`PALREFINE SOFT` paper / museum softer relation.', '`PALREFINE MONO` monochrome refinement.', 'Then run `POSTERREFINE` to apply to selected/current poster objects.']
    }]);
    log('PALREFINE: ' + S.posterGrammar.refinement.contrast);
    return
  }
  if (!['HIGH', 'SOFT', 'MONO'].includes(a)) {
    log('PALREFINE: use HIGH / SOFT / MONO');
    return
  }
  S.posterGrammar.refinement.contrast = a;
  posterRefine(a);
}

function posterMotifQa() {
  const objs = currentLayoutObjects().filter(o => o && o.role === 'motif');
  const by = {};
  objs.forEach(o => {
    by[o.motif || 'UNKNOWN'] = (by[o.motif || 'UNKNOWN'] || 0) + 1
  });
  log(`MOTIFQA: ${objs.length} motif object(s) | ${Object.entries(by).map(([k,v])=>k+':'+v).join(' | ')||'none'}`)
}

function makePosterMatrixBoard(count = 0) {
  const names = posterVariantNames();
  if (!names.length) {
    log('MATRIXBOARD: create variants first with POSTERSET or POSTERREMIX');
    return
  }
  const use = count ? names.slice(0, Math.max(1, Math.min(count, names.length))) : names;
  const oldCols = S.posterGrammar.contactSheet.cols;
  S.posterGrammar.contactSheet.cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(use.length))));
  const oldSet = S.posterGrammar.lastSet;
  S.posterGrammar.lastSet = use;
  makeContactSheet(use.length);
  S.posterGrammar.contactSheet.cols = oldCols;
  S.posterGrammar.lastSet = oldSet;
  const oldName = S.posterGrammar.lastContactSheet,
    newName = 'Poster_MatrixBoard';
  if (S.layouts.items[oldName]) {
    S.layouts.items[newName] = S.layouts.items[oldName];
    S.layouts.items[newName].name = newName;
    delete S.layouts.items[oldName];
    S.layouts.current = newName;
    S.posterGrammar.curation.lastMatrix = newName;
    S.posterGrammar.lastContactSheet = newName;
    C.applyActiveLayoutPaper();
  }
  log(`MATRIXBOARD: ${use.length} variants arranged as ${newName}`);
}

function productionLayoutNames(minRating = S.posterGrammar.production.minRating || 4) {
  let names = [];
  if (S.posterGrammar.production.includeFavorites) {
    names = posterCurationNames(minRating)
  }
  if (!names.length) names = posterVariantNames();
  if (!names.length && S.layouts.current) names = [S.layouts.current];
  return names.filter(n => S.layouts.items[n]);
}

function stylePresetNames() {
  return Object.keys(S.posterGrammar.stylePresets || {})
}

function applyStylePreset(key = '') {
  const k = String(key || S.posterGrammar.production.currentPreset || 'POSTERLAD_BOLD').trim().toUpperCase();
  const p = S.posterGrammar.stylePresets[k];
  if (!p) {
    log('STYLEPRESET: use ' + stylePresetNames().join(' / '));
    return false
  }
  S.posterGrammar.production.currentPreset = k;
  if (p.style) S.posterGrammar.style = p.style;
  if (p.palette) S.posterGrammar.palette = p.palette;
  if (p.composition) S.posterGrammar.composition = p.composition;
  if (p.contrast) S.posterGrammar.refinement.contrast = p.contrast;
  if (Number.isFinite(p.density) && S.posterGrammar.styles[S.posterGrammar.style]) S.posterGrammar.styles[S.posterGrammar.style].density = p.density;
  log(`STYLEPRESET ${k}: ${p.style} / ${p.palette} / ${p.composition} / ${p.contrast}`);
  return true;
}

function handleStylePreset(args = [], rest = '') {
  const a = String(args[0] || '').trim().toUpperCase();
  if (!a || ['INFO', '?', 'LIST'].includes(a)) {
    const rows = stylePresetNames().map(k => {
      const p = S.posterGrammar.stylePresets[k];
      return `${k}${k===S.posterGrammar.production.currentPreset?'*':''}: ${p.label||k} / ${p.style} / ${p.palette} / ${p.composition}`
    });
    C.showHelpPanel('iCAD V0.98 Style Preset Manager', [{
      heading: 'Current',
      lines: [`Preset: ${S.posterGrammar.production.currentPreset}`, `Style: ${S.posterGrammar.style}`, `Palette: ${S.posterGrammar.palette}`, `Composition: ${S.posterGrammar.composition}`, `Refine: ${S.posterGrammar.refinement.contrast}`]
    }, {
      heading: 'Presets',
      lines: rows
    }, {
      heading: 'Commands',
      lines: ['`STYLEPRESET POSTERLAD_BOLD` apply preset.', '`SAVEPRESET MyPreset` save current grammar as a custom preset.', '`EXPORTPRESETJSON` export preset manifest.', 'Presets control CAD poster grammar, not Illustrator appearance stacks.']
    }]);
    log('STYLEPRESET: ' + S.posterGrammar.production.currentPreset);
    return;
  }
  applyStylePreset(a);
}

function saveCurrentStylePreset(name = '') {
  const key = String(name || prompt('Preset name', 'CUSTOM_PRESET') || '').trim().toUpperCase().replace(/[^A-Z0-9_\-]/g, '_');
  if (!key) {
    log('SAVEPRESET: enter preset name');
    return
  }
  S.posterGrammar.stylePresets[key] = {
    label: key.replace(/_/g, ' '),
    style: S.posterGrammar.style,
    palette: S.posterGrammar.palette,
    composition: S.posterGrammar.composition,
    contrast: S.posterGrammar.refinement.contrast,
    density: S.posterGrammar.styles[S.posterGrammar.style]?.density || .42,
    createdAt: new Date().toISOString()
  };
  S.posterGrammar.production.currentPreset = key;
  log('SAVEPRESET: ' + key + ' saved');
}

function exportStylePresetManifest() {
  const payload = {
    app: 'iCAD',
    version: 'V0.98',
    type: 'poster-style-presets',
    createdAt: new Date().toISOString(),
    current: S.posterGrammar.production.currentPreset,
    style: S.posterGrammar.style,
    palette: S.posterGrammar.palette,
    composition: S.posterGrammar.composition,
    presets: S.posterGrammar.stylePresets
  };
  C.downloadText('iCAD_poster_style_presets_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.json', JSON.stringify(payload, null, 2), 'application/json');
  log('EXPORTPRESETJSON: style preset manifest exported');
}

function productionStatsForLayout(name) {
  const lay = S.layouts.items[name],
    objs = (lay?.layoutObjects || []).filter(o => o && o.source === 'posterGrammar');
  const colors = {};
  let filled = 0;
  objs.forEach(o => {
    const c = o.fillColor || o.color || 'BYLAYER';
    colors[c] = (colors[c] || 0) + 1;
    if (o.fill || o.fillColor) filled++
  });
  return {
    name,
    objects: objs.length,
    filled,
    colors: Object.keys(colors),
    rating: S.posterGrammar.variantRatings[name] || 0,
    note: S.posterGrammar.variantNotes[name] || ''
  };
}

function posterProductionManager() {
  const names = productionLayoutNames();
  const rows = names.map((n, i) => {
    const s = productionStatsForLayout(n);
    return `${i+1}. ${n} / rating ${s.rating} / objects ${s.objects} / colors ${s.colors.slice(0,5).join(', ')}`
  });
  C.showHelpPanel('iCAD V0.98 Poster Production Manager', [{
    heading: 'Production Target',
    lines: [`Pack: ${S.posterGrammar.production.packName}`, `Preset: ${S.posterGrammar.production.currentPreset}`, `Min rating: ${S.posterGrammar.production.minRating}`, `Press ready: ${S.posterGrammar.production.pressReady?'YES':'NO'}`, `Layouts: ${names.length}`]
  }, {
    heading: 'Candidate Layouts',
    lines: rows.length ? rows : ['No variants yet. Use POSTERSET / POSTERREMIX first.']
  }, {
    heading: 'Commands',
    lines: ['`STYLEPRESET POSTERLAD_BOLD` apply a production preset.', '`PRINTPACK 4` build print pack from variants rated 4+.', '`PROOFSHEET 4` build proof sheet for review.', '`FINALIZEPOSTER` mark current layout as final / press-ready.', '`EXPORTPACK` export print pack manifest.', '`PRODUCTIONQA` run production QA.']
  }]);
  log(`PRODUCTIONMAN: ${names.length} candidate layout(s), pack ${S.posterGrammar.production.packName}`);
}

export {
  addPosterCompositionBranchExpansion,
  addPosterMosaicBranch,
  addPosterRhythmBandsBranch,
  addPosterUrbanStructureBranch,
  applyPosterDbControlsToObjects,
  applyPosterDbGenerationLayer,
  applyPosterPaletteToSelection,
  applyStylePreset,
  clearPosterGrammarObjects,
  curatePosterSet,
  drawPosterGrammarGuides,
  makeContactSheet,
  makePoster,
  makePosterSet,
  pgArc,
  pgCapsule,
  pgChamferBlock,
  pgCircle,
  pgEllipse,
  pgFrame,
  pgLine,
  pgNestedCircles,
  pgPoly,
  pgQuarterCircle,
  pgRect,
  pgSemiCircle,
  pgStairShape,
  pgUnitPoly,
  pgWaveLine,
  posterApproxArea,
  posterCompositionObjects,
  posterCurationNames,
  posterDbAccentCount,
  posterDbBranchKind,
  posterDbControlShift,
  posterDrawUnit,
  posterEnsureLayer,
  posterLayoutObjects,
  posterMotifNames,
  posterObj,
  posterObjects,
  posterPaletteNames,
  posterRand,
  posterSafeRect,
  posterVariantByArg,
  posterVariantNames,
  posterVariantStats,
  productionLayoutNames,
  productionStatsForLayout,
  safeCloneForSave,
  scaleClonePosterObj,
  stylePresetNames
};
