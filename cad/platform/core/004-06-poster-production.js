// iCAD core sub-module 6/10: 004-06-poster-production (split from core.js
// by tools/split-core-esm.mjs; evaluation order preserved, see core.js).
import {
  S,
  R,
  C
} from './state.js';
import {
  $,
  cadFile,
  icadStorage,
  storageKeys
} from './004-01-state-history-grammar-data.js';
import {
  currentLayoutObjects,
  grammarSystemSync,
  log,
  updateCompactMode
} from './004-02-grammar-shell-mode.js';
import {
  icadArraySetAssociativity
} from './004-04-array-image-svg.js';
import {
  curatePosterSet,
  makeContactSheet,
  makePoster,
  makePosterSet,
  posterVariantNames,
  productionLayoutNames,
  productionStatsForLayout,
  safeCloneForSave
} from './004-05-posterdb-controls.js';
C.makeProofSheet = makeProofSheet;
C.addPosterProductionLabels = addPosterProductionLabels;
C.finalizePoster = finalizePoster;
C.makePrintPack = makePrintPack;
C.exportPrintPackManifest = exportPrintPackManifest;
C.productionQaPanel = productionQaPanel;
C.productionStatus = productionStatus;
C.setPosterSeriesName = setPosterSeriesName;
C.setEditionLabel = setEditionLabel;
C.posterCatalogPanel = posterCatalogPanel;
C.makeGallerySheet = makeGallerySheet;
C.makeArchiveCover = makeArchiveCover;
C.makeArchivePack = makeArchivePack;
C.exportArchiveManifest = exportArchiveManifest;
C.releaseQaPanel = releaseQaPanel;
C.posterReleaseManager = posterReleaseManager;
C.posterWorkflowQaPanel = posterWorkflowQaPanel;
C.exportGalleryHTML = exportGalleryHTML;
C.exportPackageIndex = exportPackageIndex;
R.drawingPayload = drawingPayload;
C.downloadText = downloadText;
C.saveDraftJSON = saveDraftJSON;
C.openDraftJSON = openDraftJSON;
R.loadDraftJSONText = loadDraftJSONText;
// ===== platform/core/004-06-poster-production.js =====
function makeProofSheet(minRating = S.posterGrammar.production.minRating || 4) {
  minRating = Math.max(0, Math.min(5, parseInt(minRating) || S.posterGrammar.production.minRating || 4));
  const names = productionLayoutNames(minRating);
  if (!names.length) {
    log('PROOFSHEET: no poster variants. Use POSTERSET first.');
    return
  }
  const oldSet = S.posterGrammar.lastSet,
    oldCols = S.posterGrammar.contactSheet.cols;
  S.posterGrammar.lastSet = names.slice();
  S.posterGrammar.contactSheet.cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(names.length))));
  makeContactSheet(names.length);
  S.posterGrammar.contactSheet.cols = oldCols;
  S.posterGrammar.lastSet = oldSet;
  const oldName = S.posterGrammar.lastContactSheet,
    newName = S.posterGrammar.production.proofName || 'Poster_ProofSheet';
  if (S.layouts.items[oldName]) {
    S.layouts.items[newName] = S.layouts.items[oldName];
    S.layouts.items[newName].name = newName;
    delete S.layouts.items[oldName];
    S.layouts.current = newName;
    S.posterGrammar.lastContactSheet = newName;
    S.posterGrammar.production.lastProof = newName;
    C.applyActiveLayoutPaper();
  }
  addPosterProductionLabels('PROOF');
  log(`PROOFSHEET: ${names.length} candidate(s) arranged in ${newName}`);
}

function addPosterProductionLabels(mode = 'PROOF') {
  R.switchToLayoutSpace();
  const lay = R.getActiveLayout(),
    arr = currentLayoutObjects(),
    d = C.paperDims(),
    label = String(mode || S.posterGrammar.production.labelMode || 'PROOF').toUpperCase();
  // Remove previous production labels on this layout.
  for (let i = arr.length - 1; i >= 0; i--)
    if (arr[i] && arr[i].source === 'productionLabel') arr.splice(i, 1);
  const txt = `${label} / ${S.layouts.current} / ${S.posterGrammar.production.currentPreset} / ${new Date().toISOString().slice(0,10)}`;
  arr.push(R.applyDefaults({
    type: 'text',
    p: {
      x: S.paper.margin || 10,
      y: d.h - (S.paper.margin || 10) * .45
    },
    text: txt,
    size: 5,
    font: 'Arial',
    align: 'left',
    color: '#666666',
    lw: .15,
    layer: 'DIM',
    source: 'productionLabel'
  }));
  arr.push(R.applyDefaults({
    type: 'text',
    p: {
      x: d.w - (S.paper.margin || 10),
      y: d.h - (S.paper.margin || 10) * .45
    },
    text: `rating ${S.posterGrammar.variantRatings[S.layouts.current]||'-'} / bleed ${S.paper.bleed}mm / ${C.plotStyleSummary()}`,
    size: 5,
    font: 'Arial',
    align: 'right',
    color: '#666666',
    lw: .15,
    layer: 'DIM',
    source: 'productionLabel'
  }));
  R.draw();
  log(`POSTERLABELS: ${label} labels added to ${S.layouts.current}`);
}

function finalizePoster(label = '') {
  R.switchToLayoutSpace();
  const lay = R.getActiveLayout();
  if (!lay.titleFields) lay.titleFields = {
    ...S.titleBlockDefaults
  };
  lay.titleFields.status = 'FINAL / PLOT READY';
  lay.titleFields.sheet = label || S.layouts.current;
  S.titleBlockDefaults.status = 'FINAL / PLOT READY';
  S.titleBlockDefaults.sheet = label || S.layouts.current;
  if (typeof C.applyPlotPreset === 'function') C.applyPlotPreset('PRESS');
  S.plotStyle.profile = 'PRESS';
  S.plotStyle.mode = S.plotStyle.mode || 'COLOR';
  S.plotStyle.hairline = false;
  S.plotStyle.minLineweight = Math.max(.08, S.plotStyle.minLineweight || .12);
  addPosterProductionLabels('FINAL');
  if (typeof C.updateTitleBlockObjects === 'function') C.updateTitleBlockObjects();
  S.posterGrammar.production.lastPack = S.posterGrammar.production.lastPack || S.layouts.current;
  log(`FINALIZEPOSTER: ${S.layouts.current} marked FINAL / PRESS READY`);
}

function makePrintPack(minRating = S.posterGrammar.production.minRating || 4) {
  minRating = Math.max(0, Math.min(5, parseInt(minRating) || S.posterGrammar.production.minRating || 4));
  S.posterGrammar.production.minRating = minRating;
  if (typeof C.applyPlotPreset === 'function') C.applyPlotPreset('PRESS');
  S.plotStyle.profile = 'PRESS';
  S.plotSettings.cropMarks = true;
  S.plotSettings.registrationMarks = true;
  S.plotSettings.viewportFrame = false;
  const names = productionLayoutNames(minRating);
  if (!names.length) {
    log('PRINTPACK: no variants. Use POSTERSET / CURATESET first.');
    return
  }
  const oldSet = S.posterGrammar.lastSet,
    oldCols = S.posterGrammar.contactSheet.cols;
  S.posterGrammar.lastSet = names.slice();
  S.posterGrammar.contactSheet.cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(names.length))));
  makeContactSheet(names.length);
  S.posterGrammar.contactSheet.cols = oldCols;
  S.posterGrammar.lastSet = oldSet;
  const oldName = S.posterGrammar.lastContactSheet,
    newName = S.posterGrammar.production.packName || 'Poster_PrintPack';
  if (S.layouts.items[oldName]) {
    S.layouts.items[newName] = S.layouts.items[oldName];
    S.layouts.items[newName].name = newName;
    delete S.layouts.items[oldName];
    S.layouts.current = newName;
    S.posterGrammar.lastContactSheet = newName;
    S.posterGrammar.production.lastPack = newName;
    C.applyActiveLayoutPaper();
  }
  addPosterProductionLabels('PRINTPACK');
  productionQaPanel(false);
  log(`PRINTPACK: ${names.length} poster layout(s) packed into ${newName}`);
}

function printPackManifest(minRating = S.posterGrammar.production.minRating || 4) {
  const names = productionLayoutNames(minRating);
  const items = names.map((n, i) => {
    const meta = layoutThumbnailMetadata(n);
    return {
      index: i + 1,
      ...meta
    }
  });
  return {
    app: 'iCAD',
    version: 'V0.98',
    manifestVersion: '0.84',
    type: 'poster-print-pack-manifest',
    createdAt: new Date().toISOString(),
    packName: S.posterGrammar.production.packName,
    preset: S.posterGrammar.production.currentPreset,
    minRating,
    pressReady: S.posterGrammar.production.pressReady,
    style: S.posterGrammar.style,
    palette: S.posterGrammar.palette,
    composition: S.posterGrammar.composition,
    seed: S.posterGrammar.seed,
    plotStyle: S.plotStyle,
    plotSettings: S.plotSettings,
    paper: S.paper,
    contactSheet: S.posterGrammar.lastContactSheet,
    proofSheet: S.posterGrammar.production.lastProof,
    thumbnailMetadata: items.map(i => i.thumbnail),
    workflowQa: posterWorkflowQaReport(),
    items
  };
}

function exportPrintPackManifest(minRating = S.posterGrammar.production.minRating || 4) {
  const payload = printPackManifest(minRating);
  S.posterGrammar.production.lastManifest = payload.createdAt;
  downloadText('iCAD_poster_print_pack_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.json', JSON.stringify(payload, null, 2), 'application/json');
  log(`EXPORTPACK: ${payload.items.length} item(s) exported in print pack manifest`);
}

function productionQaPanel(show = true) {
  const names = productionLayoutNames();
  const issues = [];
  if (!names.length) issues.push('no poster variants');
  if ((S.paper.dpi || 300) < 300) issues.push('dpi below 300');
  if ((S.paper.bleed || 0) < 3) issues.push('bleed below 3mm for press');
  if (S.posterGrammar.production.pressReady && !S.plotSettings.cropMarks) issues.push('crop marks OFF');
  if (S.posterGrammar.production.pressReady && !S.plotSettings.registrationMarks) issues.push('registration marks OFF');
  if (S.plotSettings.viewportFrame) issues.push('viewport frame ON for final output');
  const low = names.filter(n => (S.posterGrammar.variantRatings[n] || 0) < S.posterGrammar.production.minRating);
  if (S.posterGrammar.production.includeFavorites && low.length === names.length && names.length > 1) issues.push('no rated favorites meet min rating');
  const lines = [issues.length ? `Needs review: ${issues.join('; ')}` : 'Ready: production QA passed.', `Candidates: ${names.length}`, `Preset: ${S.posterGrammar.production.currentPreset}`, `Paper: ${S.paper.name} ${S.paper.orientation} / ${S.paper.dpi}dpi / bleed ${S.paper.bleed}mm`, C.plotStyleSummary(), `Crop ${S.plotSettings.cropMarks?'ON':'OFF'} / Reg ${S.plotSettings.registrationMarks?'ON':'OFF'} / Frame ${S.plotSettings.viewportFrame?'ON':'OFF'}`];
  if (show) C.showHelpPanel('iCAD V0.98 Production QA', [{
    heading: 'Result',
    lines
  }, {
    heading: 'Next Commands',
    lines: ['`PRINTPACK 4` build final print pack.', '`PROOFSHEET 4` build proof sheet.', '`FINALIZEPOSTER` mark current layout final.', '`EXPORTPACK` export print pack manifest.']
  }]);
  log(`PRODUCTIONQA: ${issues.length?issues.join('; '):'ready'} / ${names.length} candidate(s)`);
  return {
    issues,
    names
  };
}

function productionStatus() {
  const q = productionQaPanel(false);
  log(`PACKSTATUS: pack ${S.posterGrammar.production.packName}, preset ${S.posterGrammar.production.currentPreset}, candidates ${q.names.length}, issues ${q.issues.length}`)
}

function posterReleaseState() {
  if (!S.posterGrammar.release) S.posterGrammar.release = {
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
  };
  S.posterGrammar.release = {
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
    releaseNotes: '',
    ...S.posterGrammar.release
  };
  return S.posterGrammar.release;
}

function posterReleaseCandidates(minRating = S.posterGrammar.production.minRating || 4) {
  const names = productionLayoutNames(minRating).filter(n => S.layouts.items[n]);
  const unique = [];
  names.forEach(n => {
    if (!unique.includes(n) && !/^Poster_(ContactSheet|ProofSheet|PrintPack|Curated|MatrixBoard|GallerySheet|ArchivePack|ArchiveCover)/.test(n)) unique.push(n)
  });
  return unique.length ? unique : names;
}

function setPosterSeriesName(name = '') {
  const rel = posterReleaseState();
  const v = String(name || prompt('Series name', rel.seriesName) || '').trim();
  if (!v) {
    log('SERIESNAME: enter a series name');
    return
  }
  rel.seriesName = v;
  S.sheetSet.name = v;
  S.titleBlockDefaults.project = v;
  log('SERIESNAME: ' + v);
}

function setEditionLabel(label = '') {
  const rel = posterReleaseState();
  const v = String(label || prompt('Edition label', rel.edition) || '').trim();
  if (!v) {
    log('EDITIONLABEL: enter edition label');
    return
  }
  rel.edition = v;
  log('EDITIONLABEL: ' + v);
}

function posterCatalogRows(minRating = S.posterGrammar.production.minRating || 4) {
  const rel = posterReleaseState();
  return posterReleaseCandidates(minRating).map((n, i) => {
    const s = productionStatsForLayout(n);
    return `${String(i+1).padStart(2,'0')} / ${n} / ★${s.rating||'-'} / ${s.objects} objects / ${s.colors.length} colors / ${rel.edition}`
  });
}

function posterCatalogPanel() {
  const rel = posterReleaseState();
  const rows = posterCatalogRows();
  C.showHelpPanel('iCAD V0.98 Poster Catalog', [{
      heading: 'Release',
      lines: [`Series: ${rel.seriesName}`, `Catalog ID: ${rel.catalogId}`, `Edition: ${rel.edition}`, `Status: ${rel.status}`, `Gallery: ${rel.lastGallery||'-'}`, `Archive: ${rel.lastArchive||'-'}`]
    },
    {
      heading: 'Catalog Items',
      lines: rows.length ? rows : ['No release candidates yet. Use POSTERSET / RATEVARIANT / PRINTPACK first.']
    },
    {
      heading: 'Commands',
      lines: ['`SERIESNAME My Series` sets the release series name.', '`GALLERYSHEET 4` builds a portfolio/gallery sheet from rated variants.', '`ARCHIVEPACK 4` builds an archive pack board.', '`EXPORTARCHIVE` exports release/archive manifest JSON.', '`RELEASEQA` checks release readiness.']
    }
  ]);
  log(`CATALOG: ${rows.length} release candidate(s), ${rel.seriesName}`);
}

function makeGallerySheet(minRating = S.posterGrammar.production.minRating || 4) {
  const rel = posterReleaseState();
  minRating = Math.max(0, Math.min(5, parseInt(minRating) || S.posterGrammar.production.minRating || 4));
  const names = posterReleaseCandidates(minRating);
  if (!names.length) {
    log('GALLERYSHEET: no candidates. Use POSTERSET / RATEVARIANT first.');
    return
  }
  const oldSet = S.posterGrammar.lastSet,
    oldCols = S.posterGrammar.contactSheet.cols;
  S.posterGrammar.lastSet = names.slice();
  S.posterGrammar.contactSheet.cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(names.length))));
  makeContactSheet(names.length);
  S.posterGrammar.contactSheet.cols = oldCols;
  S.posterGrammar.lastSet = oldSet;
  const oldName = S.posterGrammar.lastContactSheet,
    newName = rel.galleryName || 'Poster_GallerySheet';
  if (S.layouts.items[oldName]) {
    S.layouts.items[newName] = S.layouts.items[oldName];
    S.layouts.items[newName].name = newName;
    delete S.layouts.items[oldName];
    S.layouts.current = newName;
    rel.lastGallery = newName;
    S.posterGrammar.lastContactSheet = newName;
    C.applyActiveLayoutPaper();
  }
  addPosterProductionLabels('GALLERY');
  const arr = currentLayoutObjects(),
    d = C.paperDims();
  arr.push(R.applyDefaults({
    type: 'text',
    p: {
      x: S.paper.margin || 10,
      y: (S.paper.margin || 10) * .9
    },
    text: rel.seriesName,
    size: 8,
    font: 'Arial',
    align: 'left',
    color: '#111111',
    lw: .15,
    layer: 'DIM',
    source: 'releaseLabel'
  }));
  arr.push(R.applyDefaults({
    type: 'text',
    p: {
      x: d.w - (S.paper.margin || 10),
      y: (S.paper.margin || 10) * .9
    },
    text: `${rel.catalogId} / ${rel.edition}`,
    size: 5,
    font: 'Arial',
    align: 'right',
    color: '#666666',
    lw: .15,
    layer: 'DIM',
    source: 'releaseLabel'
  }));
  R.draw();
  log(`GALLERYSHEET: ${names.length} poster(s) arranged in ${newName}`);
}

function makeArchiveCover() {
  const rel = posterReleaseState();
  C.syncActiveLayoutPaper();
  const name = rel.coverName || 'Poster_ArchiveCover';
  S.layouts.items[name] = {
    name,
    paper: C.clonePaperState(),
    viewports: [],
    layoutObjects: [],
    titleFields: {
      ...S.titleBlockDefaults,
      project: rel.seriesName,
      sheet: name,
      status: 'ARCHIVE COVER'
    }
  };
  S.layouts.current = name;
  C.applyActiveLayoutPaper();
  R.switchToLayoutSpace(false);
  const arr = currentLayoutObjects(),
    d = C.paperDims(),
    m = S.paper.margin || 10;
  arr.length = 0;
  arr.push(R.applyDefaults({
    type: 'rect',
    a: {
      x: m,
      y: m
    },
    b: {
      x: d.w - m,
      y: d.h - m
    },
    color: '#111111',
    lw: .5,
    linetype: 'CONTINUOUS',
    layer: 'DIM',
    source: 'archiveCover'
  }));
  arr.push(R.applyDefaults({
    type: 'text',
    p: {
      x: m * 1.5,
      y: d.h * .36
    },
    text: rel.seriesName,
    size: 14,
    font: 'Arial',
    align: 'left',
    color: '#111111',
    lw: .2,
    layer: 'DIM',
    source: 'archiveCover'
  }));
  arr.push(R.applyDefaults({
    type: 'text',
    p: {
      x: m * 1.5,
      y: d.h * .36 + 14
    },
    text: `${rel.catalogId} / ${rel.edition}`,
    size: 6,
    font: 'Arial',
    align: 'left',
    color: '#555555',
    lw: .15,
    layer: 'DIM',
    source: 'archiveCover'
  }));
  arr.push(R.applyDefaults({
    type: 'text',
    p: {
      x: m * 1.5,
      y: d.h - m * 2
    },
    text: `Generated by iCAD V0.98 / ${new Date().toISOString().slice(0,10)}`,
    size: 5,
    font: 'Arial',
    align: 'left',
    color: '#777777',
    lw: .15,
    layer: 'DIM',
    source: 'archiveCover'
  }));
  rel.lastArchive = name;
  R.draw();
  log('ARCHIVECOVER: ' + name + ' created');
}

function makeArchivePack(minRating = S.posterGrammar.production.minRating || 4) {
  const rel = posterReleaseState();
  minRating = Math.max(0, Math.min(5, parseInt(minRating) || S.posterGrammar.production.minRating || 4));
  makeGallerySheet(minRating);
  const gallery = rel.lastGallery || S.posterGrammar.lastContactSheet;
  makeArchiveCover();
  rel.lastArchive = rel.archiveName || 'Poster_ArchivePack';
  rel.status = 'ARCHIVE READY';
  S.posterGrammar.production.lastPack = gallery || S.posterGrammar.production.lastPack;
  log(`ARCHIVEPACK: cover + gallery prepared; archive ${rel.lastArchive}, candidates ${posterReleaseCandidates(minRating).length}`);
}

function archiveManifest(minRating = S.posterGrammar.production.minRating || 4) {
  const rel = posterReleaseState();
  const items = posterReleaseCandidates(minRating).map((n, i) => {
    const meta = layoutThumbnailMetadata(n);
    return {
      index: i + 1,
      ...meta,
      status: S.layouts.items[n]?.titleFields?.status || '',
      edition: rel.edition
    }
  });
  return {
    app: 'iCAD',
    version: 'V0.98',
    manifestVersion: '0.84',
    type: 'poster-release-archive-manifest',
    createdAt: new Date().toISOString(),
    seriesName: rel.seriesName,
    catalogId: rel.catalogId,
    edition: rel.edition,
    status: rel.status,
    gallerySheet: rel.lastGallery,
    archivePack: rel.lastArchive,
    cover: rel.coverName,
    production: S.posterGrammar.production,
    style: S.posterGrammar.style,
    palette: S.posterGrammar.palette,
    composition: S.posterGrammar.composition,
    seed: S.posterGrammar.seed,
    plotStyle: S.plotStyle,
    plotSettings: S.plotSettings,
    paper: S.paper,
    refinement: releaseManifestRefinement(minRating),
    items
  };
}

function exportArchiveManifest(minRating = S.posterGrammar.production.minRating || 4) {
  const rel = posterReleaseState(),
    payload = archiveManifest(minRating);
  rel.lastManifest = payload.createdAt;
  rel.status = 'MANIFEST EXPORTED';
  downloadText('iCAD_poster_release_archive_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.json', JSON.stringify(payload, null, 2), 'application/json');
  log(`EXPORTARCHIVE: ${payload.items.length} item(s), ${rel.seriesName}`);
}

function releaseQaPanel(show = true) {
  const rel = posterReleaseState(),
    prod = productionQaPanel(false),
    names = posterReleaseCandidates();
  const issues = [];
  if (!rel.seriesName || rel.seriesName === 'iCAD Poster Series') issues.push('series name still generic');
  if (!names.length) issues.push('no release candidates');
  if (!rel.lastGallery) issues.push('gallery sheet not generated');
  if (!rel.lastArchive) issues.push('archive pack not generated');
  if (!rel.lastManifest) issues.push('archive manifest not exported');
  if (prod.issues.length) issues.push('production QA: ' + prod.issues.join(', '));
  const lines = [issues.length ? `Needs review: ${issues.join('; ')}` : 'Ready: release/archive QA passed.', `Series: ${rel.seriesName}`, `Catalog ID: ${rel.catalogId}`, `Edition: ${rel.edition}`, `Candidates: ${names.length}`, `Gallery: ${rel.lastGallery||'-'}`, `Archive: ${rel.lastArchive||'-'}`, `Manifest: ${rel.lastManifest||'-'}`];
  if (show) C.showHelpPanel('iCAD V0.98 Release QA', [{
    heading: 'Result',
    lines
  }, {
    heading: 'Next Commands',
    lines: ['`SERIESNAME My Series` set final name.', '`GALLERYSHEET 4` make portfolio comparison sheet.', '`ARCHIVEPACK 4` create archive cover + gallery.', '`EXPORTARCHIVE` export release manifest.']
  }]);
  log(`RELEASEQA: ${issues.length?issues.join('; '):'ready'} / ${names.length} candidate(s)`);
  return {
    issues,
    names
  };
}

function posterReleaseManager() {
  const rel = posterReleaseState(),
    rows = posterCatalogRows();
  C.showHelpPanel('iCAD V0.98 Poster Release Manager', [{
      heading: 'Release State',
      lines: [`Series: ${rel.seriesName}`, `Catalog ID: ${rel.catalogId}`, `Edition: ${rel.edition}`, `Status: ${rel.status}`, `Gallery: ${rel.lastGallery||'-'}`, `Archive: ${rel.lastArchive||'-'}`, `Manifest: ${rel.lastManifest||'-'}`]
    },
    {
      heading: 'Release Items',
      lines: rows.length ? rows : ['No release candidates yet.']
    },
    {
      heading: 'Commands',
      lines: ['`CATALOG` opens release catalog.', '`SERIESNAME name` names the poster series.', '`EDITIONLABEL OPEN EDITION` sets edition label.', '`GALLERYSHEET 4` creates portfolio sheet.', '`ARCHIVEPACK 4` creates archive cover/gallery state.', '`EXPORTARCHIVE` exports release manifest.', '`RELEASEQA` checks readiness.']
    }
  ]);
  log(`RELEASEMAN: ${rows.length} item(s), ${rel.status}`);
}

function packageIndexState() {
  if (!S.posterGrammar.packageIndex) S.posterGrammar.packageIndex = {
    lastHTMLGallery: '',
    lastPackageIndex: '',
    lastPackageJSON: '',
    lastWorkflowQA: '',
    htmlGalleryName: 'index.html',
    readmeName: 'README_iCAD_Package.md',
    manifestName: 'package_manifest.json'
  };
  S.posterGrammar.packageIndex = {
    lastHTMLGallery: '',
    lastPackageIndex: '',
    lastPackageJSON: '',
    lastWorkflowQA: '',
    htmlGalleryName: 'index.html',
    readmeName: 'README_iCAD_Package.md',
    manifestName: 'package_manifest.json',
    ...S.posterGrammar.packageIndex
  };
  return S.posterGrammar.packageIndex;
}

function layoutThumbnailMetadata(name) {
  const lay = S.layouts.items[name] || {},
    p = lay.paper || S.paper,
    s = productionStatsForLayout(name),
    lo = lay.layoutObjects || [];
  const bboxInfo = lo.length ? lo.map(R.bbox).reduce((a, b) => ({
    minx: Math.min(a.minx, b.minx),
    miny: Math.min(a.miny, b.miny),
    maxx: Math.max(a.maxx, b.maxx),
    maxy: Math.max(a.maxy, b.maxy)
  })) : null;
  return {
    name,
    rating: s.rating,
    note: s.note,
    objectCount: s.objects,
    layoutObjectCount: lo.length,
    filled: s.filled,
    colors: s.colors.slice(0, 12),
    paper: p.name,
    orientation: p.orientation,
    thumbnail: {
      kind: 'metadata-placeholder',
      source: 'layout-objects',
      swatches: s.colors.slice(0, 8),
      bbox: bboxInfo
    }
  };
}

function posterWorkflowQaReport() {
  const rel = posterReleaseState(),
    pkg = packageIndexState(),
    names = posterVariantNames(),
    candidates = posterReleaseCandidates(S.posterGrammar.production.minRating || 4);
  const checks = [
    ['MAKEPOSTER', typeof makePoster === 'function'],
    ['POSTERSET', typeof makePosterSet === 'function'],
    ['CONTACTSHEET', typeof makeContactSheet === 'function'],
    ['CURATESET', typeof curatePosterSet === 'function'],
    ['PRINTPACK', typeof makePrintPack === 'function'],
    ['GALLERYSHEET', typeof makeGallerySheet === 'function'],
    ['ARCHIVEPACK', typeof makeArchivePack === 'function'],
    ['EXPORTARCHIVE', typeof exportArchiveManifest === 'function'],
    ['EXPORTGALLERYHTML', typeof exportGalleryHTML === 'function'],
    ['PACKAGEINDEX', typeof exportPackageIndex === 'function'],
    ['SAVEJSON', typeof saveDraftJSON === 'function'],
    ['AUTOSAVE', typeof C.autosavePayload === 'function'],
    ['PNG/JPG', typeof C.exportPaperPNG === 'function' && typeof C.exportPaperJPG === 'function'],
    ['SVG/DXF', typeof C.exportSVG === 'function' && typeof R.exportDXF === 'function']
  ];
  const missing = checks.filter(x => !x[1]).map(x => x[0]);
  const payload = R.drawingPayload(),
    pg = (payload.settings && payload.settings.posterGrammar) || {};
  const requiredPersist = ['variantRatings', 'variantNotes', 'production', 'release', 'packageIndex', 'stylePresets', 'curation', 'refinement', 'contactSheet', 'palettes', 'composition', 'palette', 'style'];
  const missingPersist = requiredPersist.filter(k => pg[k] === undefined);
  const issues = [];
  const warnings = [];
  if (missing.length) issues.push('missing command functions: ' + missing.join(', '));
  if (missingPersist.length) issues.push('JSON persistence missing: ' + missingPersist.join(', '));
  if (!names.length) warnings.push('no poster variants yet; run POSTERSET 12 for end-to-end workflow test');
  if (names.length && !Object.keys(S.posterGrammar.variantRatings || {}).length) warnings.push('variants exist but ratings are empty; run RATEVARIANT / FAVORITE');
  if (candidates.length && !S.posterGrammar.production.lastPack) warnings.push('release candidates exist but PRINTPACK not generated');
  if (!rel.lastGallery) warnings.push('gallery sheet not generated');
  if (!rel.lastArchive) warnings.push('archive pack not generated');
  if (!rel.lastManifest) warnings.push('archive manifest not exported');
  return {
    version: 'V0.98',
    testedAt: new Date().toISOString(),
    checks: checks.map(([name, pass]) => ({
      name,
      pass
    })),
    issues,
    warnings,
    workflow: {
      variants: names.length,
      candidates: candidates.length,
      currentLayout: S.layouts.current,
      seriesName: rel.seriesName,
      edition: rel.edition,
      productionPack: S.posterGrammar.production.lastPack || '',
      gallerySheet: rel.lastGallery || '',
      archivePack: rel.lastArchive || '',
      archiveManifest: rel.lastManifest || '',
      htmlGallery: pkg.lastHTMLGallery || '',
      packageIndex: pkg.lastPackageIndex || '',
      packageJSON: pkg.lastPackageJSON || ''
    },
    persistence: {
      version: payload.version,
      posterGrammarKeys: Object.keys(pg),
      autosaveVersion: C.autosavePayload().version
    },
    exports: {
      json: true,
      autosave: true,
      png: typeof C.exportPaperPNG === 'function',
      jpg: typeof C.exportPaperJPG === 'function',
      svg: typeof C.exportSVG === 'function',
      dxf: typeof R.exportDXF === 'function'
    }
  };
}

function posterWorkflowQaPanel() {
  const r = posterWorkflowQaReport();
  packageIndexState().lastWorkflowQA = r.testedAt;
  const checkLines = r.checks.map(c => `${c.pass?'PASS':'FAIL'} / ${c.name}`);
  C.showHelpPanel('iCAD V0.98 Poster Workflow QA', [{
      heading: 'Result',
      lines: [r.issues.length ? `Needs fix: ${r.issues.join('; ')}` : 'Core command functions and persistence fields are present.', r.warnings.length ? `Warnings: ${r.warnings.join('; ')}` : 'No workflow warnings for current state.']
    },
    {
      heading: 'Workflow State',
      lines: [`Variants: ${r.workflow.variants}`, `Candidates: ${r.workflow.candidates}`, `Current Layout: ${r.workflow.currentLayout}`, `Series: ${r.workflow.seriesName}`, `Gallery: ${r.workflow.gallerySheet||'-'}`, `Archive: ${r.workflow.archivePack||'-'}`, `HTML Gallery: ${r.workflow.htmlGallery||'-'}`]
    },
    {
      heading: 'Command Smoke Test',
      lines: checkLines
    },
    {
      heading: 'Recommended Sequence',
      lines: ['`MAKEPOSTER` → `POSTERSET 12` → `RATEVARIANT 3 5` → `CONTACTSHEET` → `CURATESET 4` → `PRINTPACK 4` → `GALLERYSHEET 4` → `ARCHIVEPACK 4` → `EXPORTARCHIVE` → `EXPORTGALLERYHTML` → `PACKAGEINDEX`']
    }
  ]);
  log(`POSTERFLOWQA: ${r.issues.length?'issues '+r.issues.length:'pass'} / warnings ${r.warnings.length}`);
  return r;
}

function releaseManifestRefinement(minRating = S.posterGrammar.production.minRating || 4) {
  const names = posterReleaseCandidates(minRating),
    qa = posterWorkflowQaReport();
  return {
    manifestVersion: '0.84',
    pass: 'Stabilization / Poster Workflow QA / HTML Gallery Pack',
    qa: {
      issues: qa.issues,
      warnings: qa.warnings,
      checkedAt: qa.testedAt
    },
    thumbnailMetadata: names.map(layoutThumbnailMetadata),
    htmlGalleryCommand: 'EXPORTGALLERYHTML',
    packageIndexCommand: 'PACKAGEINDEX',
    packageManifestCommand: 'EXPORTPACKAGEJSON'
  };
}

function galleryHtmlDocument(minRating = S.posterGrammar.production.minRating || 4) {
  const rel = posterReleaseState(),
    names = posterReleaseCandidates(minRating),
    qa = posterWorkflowQaReport(),
    items = names.map(layoutThumbnailMetadata),
    esc = C.svgEsc;
  const cards = items.map((it, i) => `<article class="card"><div class="thumb">${(it.colors.length?it.colors:['#222']).slice(0,6).map(c=>`<span style="background:${esc(c)}"></span>`).join('')}</div><h2>${String(i+1).padStart(2,'0')} ${esc(it.name)}</h2><p>★ ${it.rating||'-'} · ${it.objectCount} poster objects · ${it.colors.length} colors</p><p>${esc(it.paper)} / ${esc(it.orientation)} / ${esc(it.note||'')}</p></article>`).join('\n');
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(rel.seriesName)} - iCAD Gallery</title><style>body{margin:0;background:#111;color:#eee;font:14px/1.5 Arial,'Microsoft JhengHei',sans-serif}header{padding:32px 36px;border-bottom:1px solid #333}h1{margin:0 0 6px;font-size:28px}.meta{color:#aaa}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:18px;padding:24px 36px}.card{background:#1b1b1b;border:1px solid #333;padding:14px}.card h2{font-size:15px;margin:10px 0 4px}.card p{margin:3px 0;color:#bbb}.thumb{height:130px;display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:1fr;border:1px solid #444;background:#000}.thumb span{display:block}.qa{padding:0 36px 32px;color:#999;font-size:12px}

/* V0.98 Toolbar Rail Restore / Seam Stabilization + Grammar DB Foundation
   Restore visible side rail panels after V0.98 over-darkened empty rail background. */
:root{--side:#344357;--side2:#2e3c4e;--sideEdge:#1b2633;--canvas:#000}
.app{background:#111820}
.classicbar{border-bottom:1px solid #111820;box-shadow:0 1px 0 rgba(255,255,255,.05)}
.main{grid-template-columns:60px 1fr 62px;background:var(--side);border-top:0;column-gap:0}
.side{background:linear-gradient(180deg,var(--side),var(--side2));grid-template-columns:23px 1px 23px;grid-auto-rows:22px;gap:2px;padding:3px 4px 4px 4px;overflow:hidden;box-shadow:inset 0 1px rgba(255,255,255,.05)}
.left{border-right:1px solid var(--sideEdge)}
.right{border-left:1px solid var(--sideEdge)}
.tool{width:22px;height:22px;min-width:22px;font-size:12px;background:linear-gradient(#43566f,#34475e);border-color:#657f9d;box-shadow:inset 0 1px rgba(255,255,255,.10),0 0 0 1px rgba(0,0,0,.18)}
.tool.off{opacity:.82;background:linear-gradient(#3c4d63,#304054)}
.vsep{grid-row:1 / span 90;background:rgba(196,220,244,.24);opacity:.62}
.canvasWrap{background:#000;border-left:1px solid #05080c;border-right:1px solid #05080c}
.compact-tools .main{grid-template-columns:56px 1fr 58px;background:var(--side)}
.compact-tools .side{background:linear-gradient(180deg,var(--side),var(--side2));grid-template-columns:21px 1px 21px;grid-auto-rows:20px;gap:1px;padding:3px 4px 4px 4px}
.compact-tools .tool{width:20px;height:20px;min-width:20px;font-size:11px}
.ultra-compact-tools .main{grid-template-columns:52px 1fr 54px;background:var(--side)}
.ultra-compact-tools .side{background:linear-gradient(180deg,#324154,#2a3748);grid-template-columns:19px 1px 19px;grid-auto-rows:18px;gap:1px;padding:2px 4px 4px 4px}
.ultra-compact-tools .tool{width:18px;height:18px;min-width:18px;font-size:10px}



/* V0.98 Package-Only Delivery / Handoff Rule Integration
   Goal: closer AutoCAD-like compact rails without changing the left/right tool architecture. */
:root{--title:#202833;--menu:#222a33;--tb:#334153;--side:#344357;--side2:#2d3b4d;--sideEdge:#182332;--canvas:#000}
html,body{font:11px/1.20 Arial,"Microsoft JhengHei",sans-serif}
.app{grid-template-rows:23px 21px 24px 1fr 45px 23px;background:#111820}
.titlebar{height:23px;grid-template-columns:170px 1fr 158px;padding:0 5px}
.a-logo{font-size:18px}.doc-title{font-size:12px}.titlebtn{height:19px;min-width:22px;font-size:11px}.titlebtn.primary{min-width:34px}
.menubar{height:21px;gap:19px;padding:0 7px;font-size:11px}
.classicbar{height:24px;min-height:24px;max-height:24px;padding:2px 4px;gap:2px;overflow:hidden}
.group{height:20px;gap:2px;padding-right:5px;margin-right:3px}
.ico,.drop,.colorchip{height:20px;min-height:20px;font-size:11px}.ico{width:20px;min-width:20px}.drop{min-width:96px;padding:0 4px}.drop.narrow{min-width:45px}.chip{width:12px;height:12px}
.main{grid-template-columns:54px 1fr 54px;background:var(--side);border-top:0;column-gap:0}
.side{background:linear-gradient(180deg,var(--side),var(--side2));grid-template-columns:20px 1px 20px;grid-auto-rows:20px;gap:1px;padding:2px 3px 3px 3px;align-content:start;overflow:hidden;box-shadow:inset 0 1px rgba(255,255,255,.05)}
.left{border-right:1px solid var(--sideEdge)}.right{border-left:1px solid var(--sideEdge)}
.tool{width:20px;height:20px;min-width:20px;font-size:10.5px;line-height:1;background:linear-gradient(#43566f,#34475e);border-color:#66809d;box-shadow:inset 0 1px rgba(255,255,255,.10),0 0 0 1px rgba(0,0,0,.18)}
.tool span{display:block;transform:translateY(-.2px)}
.tool.off{opacity:.76;background:linear-gradient(#3b4c62,#2f3f52)}
.vsep{grid-row:1 / span 110;background:rgba(196,220,244,.22);opacity:.52}
.canvasWrap{background:#000;border-left:1px solid #05080c;border-right:1px solid #05080c}
.command{grid-template-rows:23px 22px}.cmdhist{padding:0 6px}.cmdrow{padding:1px 5px}.cmdinput{height:18px}.status{height:23px;padding:2px 4px}.layouttab,.toggle{height:18px;font-size:10.5px}.toggle{min-width:30px}.coord{font-size:11px}
.ucs{bottom:20px;transform:scale(.82);transform-origin:left bottom}.note{right:8px;top:7px;padding:2px 7px}.badge{right:6px;bottom:6px;padding:1px 5px}
.compact-tools .main{grid-template-columns:52px 1fr 52px}.compact-tools .side{grid-template-columns:19px 1px 19px;grid-auto-rows:19px;gap:1px;padding:2px 3px 3px 3px}.compact-tools .tool{width:19px;height:19px;min-width:19px;font-size:10px}.compact-tools .classicbar{height:23px;min-height:23px;max-height:23px}.compact-tools .ico,.compact-tools .drop,.compact-tools .colorchip{height:19px}.compact-tools .ico{width:19px;min-width:19px}
.ultra-compact-tools .main{grid-template-columns:48px 1fr 48px}.ultra-compact-tools .side{grid-template-columns:18px 1px 18px;grid-auto-rows:18px;gap:1px;padding:1px 2px 2px 2px}.ultra-compact-tools .tool{width:18px;height:18px;min-width:18px;font-size:9.5px}.ultra-compact-tools .classicbar{height:22px;min-height:22px;max-height:22px}.ultra-compact-tools .ico,.ultra-compact-tools .drop,.ultra-compact-tools .colorchip{height:18px}.ultra-compact-tools .ico{width:18px;min-width:18px}



/* V0.98 CAD Stability Jump / AutoCAD Density Calibration Pass
   Density calibration uses AutoCAD screenshot SVG only as a dimensional ruler:
   side rails 57/60px, button cell 23px, top tool row 23px, command 46px.
   No icon or brand copying. HTML remains package-only. */
.app{grid-template-rows:24px 19px 23px 1fr 46px 26px;background:#07090d}
.titlebar{height:24px;grid-template-columns:62px minmax(0,1fr) 124px;padding:0 4px;background:#202833;overflow:hidden}
.brand{gap:4px}.home-logo{width:23px;height:21px;min-width:23px;border:1px solid #61738a;background:#334153;color:#eaf3ff;border-radius:2px;font-size:14px;line-height:1;display:grid;place-items:center;padding:0}.home-logo:hover{background:#587393;border-color:#9ccdf6}.brand-caret{font-size:11px;color:#d9e7f5}
.a-logo{display:none}.doc-title{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.menubar{height:19px;line-height:19px;gap:clamp(8px,1.1vw,18px);padding:0 7px;font-size:11px;white-space:nowrap;overflow:hidden}
.menubar span{line-height:19px}
.classicbar{height:23px;min-height:23px;max-height:23px;padding:1px 4px;gap:2px;background:#334153;border-bottom:1px solid #101820}
.classicbar .group{height:21px;gap:2px;padding-right:5px;margin-right:3px}
.ico,.drop,.colorchip{height:20px;min-height:20px}.ico{width:20px;min-width:20px;font-size:11px}.drop{min-width:92px;font-size:11px}.drop.narrow{min-width:43px}.chip{width:12px;height:12px}
.main{grid-template-columns:57px minmax(0,1fr) 60px;background:#000;column-gap:0;border-top:4px solid #0a0f16}
.side{background:transparent;grid-template-columns:23px 5px 23px;grid-auto-rows:23px;gap:0;padding:0 3px 0 3px;align-content:start;overflow:hidden;box-shadow:none;border:0}
.left{border-right:1px solid #111923}.right{border-left:1px solid #111923}
.side .tool{width:21px;height:21px;min-width:21px;margin:1px;align-self:start;justify-self:start;font-size:10.5px;background:linear-gradient(#43566f,#34475e);border-color:#6b83a0;box-shadow:inset 0 1px rgba(255,255,255,.12),0 0 0 1px rgba(0,0,0,.22)}
.side .tool.off{opacity:.78;background:linear-gradient(#3b4c62,#2f3f52)}
.vsep{grid-column:2;width:1px;margin-left:2px;grid-row:1 / span 23;background:rgba(196,220,244,.28);opacity:.55;align-self:start}
.canvasWrap{border-left:1px solid #05080c;border-right:1px solid #05080c;background:#000}
.command{grid-template-rows:23px 23px}.cmdhist{padding:0 7px}.cmdinput{height:18px}.status{height:26px;padding:3px 5px}.layouttab,.toggle{height:19px;font-size:10.5px}.coord{font-size:11px}
.compact-tools .main{grid-template-columns:55px minmax(0,1fr) 58px}.compact-tools .side{grid-template-columns:22px 4px 22px;grid-auto-rows:22px;padding:0 3px}.compact-tools .side .tool{width:20px;height:20px;min-width:20px;font-size:10px}.compact-tools .vsep{grid-row:1 / span 23}
.ultra-compact-tools .main{grid-template-columns:51px minmax(0,1fr) 53px}.ultra-compact-tools .side{grid-template-columns:20px 3px 20px;grid-auto-rows:20px;padding:0 3px}.ultra-compact-tools .side .tool{width:18px;height:18px;min-width:18px;font-size:9px}.ultra-compact-tools .vsep{grid-row:1 / span 23;margin-left:1px}
.pickbox{width:10px;height:10px;transform:translate(-5px,-5px)}
.note{top:8px;right:8px}.badge{right:6px;bottom:6px}
@media (max-width:940px){.main{grid-template-columns:51px minmax(0,1fr) 53px}.side{grid-template-columns:20px 3px 20px;grid-auto-rows:20px;padding:0 3px}.side .tool{width:18px;height:18px;min-width:18px;font-size:9px}}



/* V0.98.4 Unified CAD Shell / Toolbar Metrics Hotfix
   User rule: toolbar layer uses square cells.
   - horizontal single-row toolbar height follows one vertical toolbar column metric
   - top / left / right toolbar buttons share the same visual size
   - left and right double rails are equal width
   - titlebar and menubar keep AutoCAD-like separate heights, but retain complete background bands */
:root{
  --icad-toolbar-cell:23px;
  --icad-toolbar-button:21px;
  --icad-toolbar-gap:5px;
  --icad-toolbar-pad-x:3px;
  --icad-rail-total:57px;
  --icad-title-h:24px;
  --icad-menu-h:19px;
  --icad-toolbar-h:25px;
  --icad-command-h:46px;
  --icad-status-h:26px;
  --icad-shell-top:#202833;
  --icad-shell-menu:#222a33;
  --icad-shell-toolbar:#334153;
  --icad-shell-rail:#344357;
  --icad-shell-rail2:#2d3b4d;
  --icad-shell-line:#162232;
}
.app{grid-template-rows:var(--icad-title-h) var(--icad-menu-h) var(--icad-toolbar-h) 1fr var(--icad-command-h) var(--icad-status-h);background:#07090d}
.titlebar{height:var(--icad-title-h);grid-template-columns:70px minmax(0,1fr) 70px;background:var(--icad-shell-top);border-bottom:1px solid #0f1824;padding:0 4px;overflow:hidden}
.home-logo,.titlebtn.primary{width:32px;height:20px;min-width:32px;padding:0;border:1px solid #61738a;background:#334153;color:#eaf3ff;border-radius:2px;display:grid;place-items:center}
.menubar{height:var(--icad-menu-h);line-height:var(--icad-menu-h);gap:clamp(13px,1.45vw,23px);padding:0 9px;background:var(--icad-shell-menu);border-bottom:1px solid #111820;font-size:11.5px;letter-spacing:.05px;white-space:nowrap;overflow:hidden;flex-wrap:nowrap}
.menubar span{height:var(--icad-menu-h);line-height:var(--icad-menu-h);flex:0 0 auto;white-space:nowrap}
.classicbar{height:var(--icad-toolbar-h);min-height:var(--icad-toolbar-h);max-height:var(--icad-toolbar-h);padding:1px 4px;gap:2px;overflow:hidden;background:linear-gradient(180deg,#35455a,#304054);border-top:1px solid rgba(255,255,255,.08);border-bottom:1px solid var(--icad-shell-line);box-shadow:inset 0 1px rgba(255,255,255,.07),0 1px 0 rgba(0,0,0,.55)}
.classicbar .group{height:var(--icad-toolbar-button);gap:2px;padding-right:5px;margin-right:3px;align-items:center;border-right:1px solid rgba(255,255,255,.22)}
.classicbar .group:last-child{border-right:0;margin-right:0;padding-right:0}
.classicbar .ico,.classicbar .drop,.classicbar .colorchip{height:var(--icad-toolbar-button);min-height:var(--icad-toolbar-button);font-size:11px;line-height:1}
.classicbar .ico{width:var(--icad-toolbar-button);min-width:var(--icad-toolbar-button)}
.classicbar .drop{min-width:96px;padding:0 5px}
.classicbar .drop.narrow{min-width:45px}
.classicbar .colorchip{padding:0 4px;align-items:center}
.classicbar .chip{width:12px;height:12px}
.main{grid-template-columns:var(--icad-rail-total) minmax(0,1fr) var(--icad-rail-total);background:linear-gradient(90deg,var(--icad-shell-rail) 0 var(--icad-rail-total),#000 var(--icad-rail-total),#000 calc(100% - var(--icad-rail-total)),var(--icad-shell-rail) calc(100% - var(--icad-rail-total)));border-top:0;column-gap:0}
.side{background:linear-gradient(180deg,var(--icad-shell-rail),var(--icad-shell-rail2));grid-template-columns:var(--icad-toolbar-cell) var(--icad-toolbar-gap) var(--icad-toolbar-cell);grid-auto-rows:var(--icad-toolbar-cell);gap:0;padding:2px var(--icad-toolbar-pad-x) 3px var(--icad-toolbar-pad-x);align-content:start;overflow:hidden;border-top:1px solid rgba(255,255,255,.06);box-shadow:inset 0 1px rgba(255,255,255,.055)}
.left{border-right:1px solid #172231}.right{border-left:1px solid #172231}
.side .tool{width:var(--icad-toolbar-button);height:var(--icad-toolbar-button);min-width:var(--icad-toolbar-button);margin:1px;align-self:start;justify-self:start;font-size:10.5px;line-height:1;background:linear-gradient(#43566f,#34475e);border-color:#6b83a0;box-shadow:inset 0 1px rgba(255,255,255,.12),0 0 0 1px rgba(0,0,0,.22)}
.side .tool.off{opacity:.80;background:linear-gradient(#3b4c62,#2f3f52)}
.vsep{grid-column:2;width:1px;margin-left:2px;grid-row:1 / span 120;background:rgba(196,220,244,.22);opacity:.58;align-self:stretch}
.canvasWrap{border-top:1px solid #05080c;border-left:1px solid #05080c;border-right:1px solid #05080c;background:#000}
.command{height:var(--icad-command-h);grid-template-rows:23px 23px}.status{height:var(--icad-status-h);padding:3px 5px}.status #POLAR,.status #OTRACK{min-width:46px}.status #OSNAP{min-width:58px}
.compact-tools .classicbar{height:24px;min-height:24px;max-height:24px;padding:1px 4px}
.compact-tools .classicbar .ico,.compact-tools .classicbar .drop,.compact-tools .classicbar .colorchip{height:20px;min-height:20px}.compact-tools .classicbar .ico{width:20px;min-width:20px}.compact-tools .main{grid-template-columns:53px minmax(0,1fr) 53px;background:linear-gradient(90deg,var(--icad-shell-rail) 0 53px,#000 53px,#000 calc(100% - 53px),var(--icad-shell-rail) calc(100% - 53px))}.compact-tools .side{grid-template-columns:21px 5px 21px;grid-auto-rows:21px;padding:2px 3px 3px}.compact-tools .side .tool{width:19px;height:19px;min-width:19px;font-size:10px}
.ultra-compact-tools .classicbar{height:22px;min-height:22px;max-height:22px;padding:1px 3px}.ultra-compact-tools .classicbar .ico,.ultra-compact-tools .classicbar .drop,.ultra-compact-tools .classicbar .colorchip{height:18px;min-height:18px}.ultra-compact-tools .classicbar .ico{width:18px;min-width:18px}.ultra-compact-tools .main{grid-template-columns:49px minmax(0,1fr) 49px;background:linear-gradient(90deg,#324154 0 49px,#000 49px,#000 calc(100% - 49px),#324154 calc(100% - 49px))}.ultra-compact-tools .side{grid-template-columns:20px 3px 20px;grid-auto-rows:20px;padding:1px 3px 2px}.ultra-compact-tools .side .tool{width:18px;height:18px;min-width:18px;font-size:9px}.ultra-compact-tools .status #OSNAP{min-width:48px}.ultra-compact-tools .status #OTRACK,.ultra-compact-tools .status #POLAR{min-width:38px;font-size:9px}
@media (max-width:940px){.main{grid-template-columns:49px minmax(0,1fr) 49px;background:linear-gradient(90deg,#324154 0 49px,#000 49px,#000 calc(100% - 49px),#324154 calc(100% - 49px))}.side{grid-template-columns:20px 3px 20px;grid-auto-rows:20px;padding:1px 3px 2px}.side .tool{width:18px;height:18px;min-width:18px;font-size:9px}.classicbar{height:22px;min-height:22px;max-height:22px;padding:1px 3px}.classicbar .ico,.classicbar .drop,.classicbar .colorchip{height:18px;min-height:18px}.classicbar .ico{width:18px;min-width:18px}.titlebar{grid-template-columns:40px minmax(0,1fr) 40px}.home-logo,.titlebtn.primary{width:30px;min-width:30px;height:19px}.menubar{gap:10px;font-size:10.5px;padding:0 6px}}

</style></head><body><header><h1>${esc(rel.seriesName)}</h1><div class="meta">${esc(rel.catalogId)} · ${esc(rel.edition)} · iCAD V0.98 · ${new Date().toISOString().slice(0,10)}</div></header><main class="grid">${cards||'<p>No release candidates. Run POSTERSET / RATEVARIANT / GALLERYSHEET first.</p>'}</main><section class="qa">Workflow QA: ${qa.issues.length?'Issues: '+esc(qa.issues.join('; ')):'PASS'}${qa.warnings.length?' / Warnings: '+esc(qa.warnings.join('; ')):''}</section>














<!-- iCAD TRIM & EXTEND AutoCAD Alignment v0.1 | Parent SHA-256 270077213f5f3ae3e3bc60b6823e447d61a280b39a0a4fb043284e898165be2a | MASTER_GRID_RUNTIME_DELTA=0 | GEOMETRY_BRAIN_DELTA=0 -->




</body></html>`;
}

function exportGalleryHTML(minRating = S.posterGrammar.production.minRating || 4) {
  const pkg = packageIndexState(),
    rel = posterReleaseState(),
    html = galleryHtmlDocument(minRating),
    ts = new Date().toISOString();
  pkg.lastHTMLGallery = ts;
  rel.status = rel.status === 'DRAFT' ? 'HTML GALLERY EXPORTED' : rel.status;
  downloadText(pkg.htmlGalleryName || 'index.html', html, 'text/html');
  log(`EXPORTGALLERYHTML: ${posterReleaseCandidates(minRating).length} item(s) exported to ${pkg.htmlGalleryName||'index.html'}`);
}

function packageIndexPayload(minRating = S.posterGrammar.production.minRating || 4) {
  const rel = posterReleaseState(),
    pkg = packageIndexState(),
    qa = posterWorkflowQaReport(),
    items = posterReleaseCandidates(minRating).map(layoutThumbnailMetadata);
  return {
    app: 'iCAD',
    version: 'V0.98',
    type: 'poster-package-index',
    createdAt: new Date().toISOString(),
    seriesName: rel.seriesName,
    catalogId: rel.catalogId,
    edition: rel.edition,
    status: rel.status,
    minRating,
    files: {
      htmlGallery: pkg.htmlGalleryName,
      readme: pkg.readmeName,
      packageManifest: pkg.manifestName,
      archiveManifest: 'iCAD_poster_release_archive_*.json',
      printPackManifest: 'iCAD_poster_print_pack_*.json'
    },
    commands: ['POSTERFLOWQA', 'EXPORTARCHIVE', 'EXPORTGALLERYHTML', 'PACKAGEINDEX', 'EXPORTPACKAGEJSON'],
    workflowQa: qa,
    items
  };
}

function packageIndexMarkdown(payload) {
  const lines = [];
  lines.push(`# ${payload.seriesName}`, '', `Catalog: ${payload.catalogId}`, `Edition: ${payload.edition}`, `Generated by iCAD ${payload.version} at ${payload.createdAt}`, '', `Status: ${payload.status}`, '', `Workflow QA: ${payload.workflowQa.issues.length?'Needs fix - '+payload.workflowQa.issues.join('; '):'PASS'}`);
  if (payload.workflowQa.warnings.length) lines.push(`Warnings: ${payload.workflowQa.warnings.join('; ')}`);
  lines.push('', '## Files', ...Object.entries(payload.files).map(([k, v]) => `- ${k}: ${v}`), '', '## Commands', ...payload.commands.map(c => `- \`${c}\``), '', '## Items');
  payload.items.forEach(it => lines.push(`- ${it.name}: rating ${it.rating||'-'}, ${it.objectCount} poster objects, ${it.colors.length} colors, ${it.paper} ${it.orientation}`));
  return lines.join('\n');
}

function exportPackageIndex(kind = 'md', minRating = S.posterGrammar.production.minRating || 4) {
  const pkg = packageIndexState(),
    payload = packageIndexPayload(minRating),
    isJson = String(kind || 'md').toLowerCase() === 'json',
    ts = new Date().toISOString();
  if (isJson) {
    pkg.lastPackageJSON = ts;
    downloadText(pkg.manifestName || 'package_manifest.json', JSON.stringify(payload, null, 2), 'application/json');
    log(`EXPORTPACKAGEJSON: ${payload.items.length} item(s) package manifest exported`);
    return
  }
  pkg.lastPackageIndex = ts;
  downloadText(pkg.readmeName || 'README_iCAD_Package.md', packageIndexMarkdown(payload), 'text/markdown');
  log(`PACKAGEINDEX: ${payload.items.length} item(s) README/package index exported`);
}

function drawingPayload() {
  C.syncActiveLayoutPaper();
  return {
    app: 'iCAD',
    version: 'V0.98',
    savedAt: new Date().toISOString(),
    view: safeCloneForSave(S.view),
    flags: {
      GRID: !!S.flags.GRID,
      SNAP: !!S.flags.SNAP,
      ORTHO: !!S.flags.ORTHO
    },
    state: safeCloneForSave(S.state),
    spaces: {
      currentSpace: S.currentSpace,
      viewportEdit: false,
      activeViewportIndex: S.activeViewportIndex,
      modelView: safeCloneForSave(S.modelView),
      layoutView: safeCloneForSave(S.layoutView),
      layouts: safeCloneForSave(S.layouts)
    },
    settings: {
      draftingPrecision: safeCloneForSave(S.draftingDocumentSettings),
      arrayAssociativity: S.icadArrayAssociativity,
      bitmapDefaultOpacity: S.bitmapDefaultOpacity,
      bitmapFitMode: S.bitmapFitMode,
      imageFrameVisible: S.imageFrameVisible,
      compactMode: S.compactMode,
      paper: safeCloneForSave(S.paper),
      layers: safeCloneForSave(S.layers),
      plotSettings: safeCloneForSave(S.plotSettings),
      plotStyle: safeCloneForSave(S.plotStyle),
      gripSettings: safeCloneForSave(S.gripSettings),
      textStyles: safeCloneForSave(S.textStyles),
      dimStyles: safeCloneForSave(S.dimStyles),
      sheetSet: safeCloneForSave(S.sheetSet),
      blockDefinitions: safeCloneForSave(S.blockDefinitions),
      blockAttributeSync: S.blockAttributeSync,
      svgImportOptions: safeCloneForSave(S.svgImportOptions),
      posterGrammar: safeCloneForSave(S.posterGrammar),
      posterGrammarDatabase: safeCloneForSave(S.posterGrammarDatabase),
      grammarDatabaseSystem: safeCloneForSave(S.grammarDatabaseSystem),
      lastSvgImportReport: safeCloneForSave(S.lastSvgImportReport)
    },
    objects: S.objects.map(safeCloneForSave)
  };
}

function downloadText(filename, text, mime = 'text/plain') {
  const blob = new Blob([text], {
    type: mime
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove()
  }, 400);
}

function saveDraftJSON() {
  const name = 'iCAD_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.json';
  downloadText(name, JSON.stringify(R.drawingPayload(), null, 2), 'application/json');
  log('SAVEJSON: iCAD JSON downloaded');
}

function openDraftJSON() {
  if (!cadFile) {
    log('OPENJSON: file input unavailable');
    return
  }
  cadFile.value = '';
  cadFile.click();
  log('OPENJSON: choose iCAD JSON');
}

function loadDraftJSONText(text) {
  try {
    const data = JSON.parse(text);
    if (!data || !Array.isArray(data.objects)) {
      log('OPENJSON: invalid iCAD JSON');
      return
    }
    S.objects = data.objects;
    if (data.view) S.view = {
      ...S.view,
      ...data.view
    };
    if (data.flags) {
      for (const k of ['GRID', 'SNAP', 'ORTHO'])
        if (typeof data.flags[k] === 'boolean') S.flags[k] = data.flags[k]
    };
    if (data.state) S.state = {
      ...S.state,
      ...data.state
    };
    if (data.settings) {
      if (data.settings.draftingPrecision) S.draftingDocumentSettings = {
        ...S.draftingDocumentSettings,
        ...data.settings.draftingPrecision
      };
      if (Number.isFinite(Number(data.settings.arrayAssociativity))) icadArraySetAssociativity(Number(data.settings.arrayAssociativity));
      if (Number.isFinite(data.settings.bitmapDefaultOpacity)) S.bitmapDefaultOpacity = data.settings.bitmapDefaultOpacity;
      if (data.settings.bitmapFitMode) S.bitmapFitMode = data.settings.bitmapFitMode;
      if (typeof data.settings.imageFrameVisible === 'boolean') S.imageFrameVisible = data.settings.imageFrameVisible;
      if (data.settings.compactMode) {
        S.compactMode = data.settings.compactMode;
        icadStorage.setItem(storageKeys.compact, S.compactMode)
      }
      if (data.settings.paper) S.paper = {
        ...S.paper,
        ...data.settings.paper
      };
      if (data.settings.layers) S.layers = {
        ...S.layers,
        ...data.settings.layers
      };
      if (data.settings.plotSettings) S.plotSettings = {
        ...S.plotSettings,
        ...data.settings.plotSettings
      };
      if (data.settings.plotStyle) S.plotStyle = {
        ...S.plotStyle,
        ...data.settings.plotStyle
      };
      if (data.settings.gripSettings) S.gripSettings = {
        ...S.gripSettings,
        ...data.settings.gripSettings
      };
      if (data.settings.textStyles) S.textStyles = data.settings.textStyles;
      if (data.settings.dimStyles) S.dimStyles = data.settings.dimStyles;
      if (data.settings.sheetSet) S.sheetSet = {
        ...S.sheetSet,
        ...data.settings.sheetSet
      };
      if (data.settings.blockDefinitions) S.blockDefinitions = data.settings.blockDefinitions;
      if (data.settings.svgImportOptions) S.svgImportOptions = {
        ...S.svgImportOptions,
        ...data.settings.svgImportOptions
      };
      if (data.settings.posterGrammarDatabase) S.posterGrammarDatabase = {
        ...S.posterGrammarDatabase,
        ...data.settings.posterGrammarDatabase,
        artists: {
          ...S.posterGrammarDatabase.artists,
          ...(data.settings.posterGrammarDatabase.artists || {})
        }
      };
      if (data.settings.grammarDatabaseSystem) S.grammarDatabaseSystem = {
        ...S.grammarDatabaseSystem,
        ...data.settings.grammarDatabaseSystem,
        databases: {
          ...(S.grammarDatabaseSystem.databases || {}),
          ...(data.settings.grammarDatabaseSystem.databases || {})
        }
      };
      grammarSystemSync();
      if (data.settings.posterGrammar) S.posterGrammar = {
        ...S.posterGrammar,
        ...data.settings.posterGrammar,
        palettes: {
          ...S.posterGrammar.palettes,
          ...(data.settings.posterGrammar.palettes || {})
        },
        guides: {
          ...S.posterGrammar.guides,
          ...(data.settings.posterGrammar.guides || {})
        },
        locks: {
          ...S.posterGrammar.locks,
          ...(data.settings.posterGrammar.locks || {})
        },
        contactSheet: {
          ...S.posterGrammar.contactSheet,
          ...(data.settings.posterGrammar.contactSheet || {})
        },
        motifs: {
          ...S.posterGrammar.motifs,
          ...(data.settings.posterGrammar.motifs || {})
        },
        curation: {
          ...S.posterGrammar.curation,
          ...(data.settings.posterGrammar.curation || {})
        },
        refinement: {
          ...S.posterGrammar.refinement,
          ...(data.settings.posterGrammar.refinement || {})
        },
        production: {
          ...S.posterGrammar.production,
          ...(data.settings.posterGrammar.production || {})
        },
        stylePresets: {
          ...S.posterGrammar.stylePresets,
          ...(data.settings.posterGrammar.stylePresets || {})
        },
        release: {
          ...S.posterGrammar.release,
          ...(data.settings.posterGrammar.release || {})
        },
        packageIndex: {
          ...S.posterGrammar.packageIndex,
          ...(data.settings.posterGrammar.packageIndex || {})
        },
        variantRatings: {
          ...(S.posterGrammar.variantRatings || {}),
          ...(data.settings.posterGrammar.variantRatings || {})
        },
        variantNotes: {
          ...(S.posterGrammar.variantNotes || {}),
          ...(data.settings.posterGrammar.variantNotes || {})
        }
      };
      if (data.settings.lastSvgImportReport) S.lastSvgImportReport = {
        ...S.lastSvgImportReport,
        ...data.settings.lastSvgImportReport
      };
      if (typeof data.settings.blockAttributeSync === 'boolean') S.blockAttributeSync = data.settings.blockAttributeSync;
    }
    if (data.spaces) {
      if (data.spaces.modelView) S.modelView = {
        ...S.modelView,
        ...data.spaces.modelView
      };
      if (data.spaces.layoutView) S.layoutView = {
        ...S.layoutView,
        ...data.spaces.layoutView
      };
      if (data.spaces.layouts) S.layouts = data.spaces.layouts;
      C.applyActiveLayoutPaper();
      S.activeViewportIndex = data.spaces.activeViewportIndex || 0;
      S.currentSpace = data.spaces.currentSpace || 'MODEL';
      S.viewportEdit = false;
      S.view = S.currentSpace === 'LAYOUT' ? S.layoutView : S.modelView;
    } else if (data.view) {
      S.modelView = {
        ...S.modelView,
        ...data.view
      };
      S.view = S.modelView;
      S.currentSpace = 'MODEL';
      S.viewportEdit = false;
    }
    C.applyActiveLayoutPaper();
    C.ensureDefaultViewport();
    C.updateSpaceTabs();
    S.selected.clear();
    R.resetTransient();
    R.setMode('SELECT');
    updateCompactMode();
    R.draw();
    ['GRID', 'SNAP', 'ORTHO', 'OSNAP'].forEach(k => $('#' + k)?.classList.toggle('active', !!S.flags[k]));
    log(`OPENJSON: loaded ${S.objects.length} object(s)`);
  } catch (err) {
    log('OPENJSON: ' + err.message)
  }
}

export {
  archiveManifest,
  downloadText,
  galleryHtmlDocument,
  layoutThumbnailMetadata,
  packageIndexMarkdown,
  packageIndexPayload,
  packageIndexState,
  posterCatalogRows,
  posterReleaseCandidates,
  posterReleaseState,
  posterWorkflowQaReport,
  printPackManifest,
  releaseManifestRefinement
};
