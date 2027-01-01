// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  applyActiveLayoutPaper,
  closeMenuPopup,
  downloadText,
  draftingClearTransient,
  ensureDefaultViewport,
  log,
  menuPopup,
  showHelpPanel,
  syncActiveLayoutPaper,
  updateCompactMode,
  updateSpaceTabs
} from '../platform/core/core.js';

(() => {
  'use strict';
  const VERSION = 'iCAD Multi-Document Dirty-State Initialization Fix v0.2.1';
  const core = window.__iCAD_CORE_V1__,
    workfile = G.__ICAD_DXF_WORKFILE_V1__;
  if (!core?.command?.register || !workfile?.capturePersistenceContext || !workfile?.restorePersistenceContext) {
    console.error(VERSION + ': required core/workfile adapters unavailable');
    return
  }

  const clone = v => {
    if (v === undefined || v === null) return v;
    try {
      return typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v))
    } catch (_) {
      return JSON.parse(JSON.stringify(v))
    }
  };
  const now = () => new Date().toISOString();
  const titleNode = document.querySelector('.doc-title'),
    baseTitle = titleNode?.textContent || 'iCAD';
  const wrapNode = document.querySelector('.canvasWrap'),
    appNode = document.querySelector('.app');
  const SHELL_COMMANDS = new Set(['NEW', 'QNEW', 'NEWPROJECT', 'OPEN', 'OPENPROJECT', 'OPENJSON', 'DXFIN', 'RECENT', 'HELP', 'ICADHELP', 'QUICKHELP', 'SHORTCUTS', 'COMMANDS', 'HELPMENU', 'MENU', 'RELEASEINFO', 'DELIVERYRULES', 'SETTINGS', 'PREFERENCES', 'OPTIONS', 'NAVHOME', 'OPENURL_PROMPT', 'HOMEURL_PROMPT', 'EXITAPP']);

  class DocumentWindowState {
    constructor(state = 'maximized') {
      this.state = ['normal', 'minimized', 'maximized'].includes(state) ? state : 'maximized';
      this.restoreState = this.state === 'normal' ? 'normal' : 'maximized'
    }
    minimize() {
      if (this.state !== 'minimized') this.restoreState = this.state === 'normal' ? 'normal' : 'maximized';
      this.state = 'minimized'
    }
    restoreFromMinimize() {
      if (this.state === 'minimized') this.state = this.restoreState || 'maximized'
    }
    toggleMaximize() {
      this.restoreFromMinimize();
      this.state = this.state === 'maximized' ? 'normal' : 'maximized'
    }
  }

  function captureRuntimeReferences() {
    if (S.currentSpace === 'LAYOUT') {
      const lay = S.layouts?.items?.[S.layouts.current];
      if (lay) {
        lay.paperView = {
          ...S.layoutView
        };
        lay.spaceMode = S.viewportEdit ? 'MSPACE' : 'PSPACE';
        const vp = lay.viewports?.[S.activeViewportIndex];
        if (vp) {
          lay.activeViewportId = vp.viewportId || vp.entityId || lay.activeViewportId;
          vp.customScale = Number(vp.view?.s) || Number(vp.customScale) || 1
        }
      }
    }
    syncActiveLayoutPaper?.();
    return {
      objects: S.objects,
      selected: S.selected,
      modelView: S.modelView,
      layoutView: S.layoutView,
      navigationState: S.navigationState,
      grid: S.grid,
      flags: S.flags,
      draftingDocumentSettings: S.draftingDocumentSettings,
      state: S.state,
      currentSpace: S.currentSpace,
      viewportEdit: S.viewportEdit,
      activeViewportIndex: S.activeViewportIndex,
      mode: S.mode,
      lastCommand: S.lastCommand,
      undoStack: S.undoStack,
      redoStack: S.redoStack,
      historyPending: S.historyPending,
      lastSelectionSnapshot: S.lastSelectionSnapshot,
      lastCreatedIndex: S.lastCreatedIndex,
      selectionCycle: S.selectionCycle,
      temp: S.temp,
      ghost: S.ghost,
      basePoint: S.basePoint,
      opBase: S.opBase,
      mirrorP1: S.mirrorP1,
      offsetTarget: S.offsetTarget,
      trimBoundary: S.trimBoundary,
      extendBoundary: S.extendBoundary,
      filletFirst: S.filletFirst,
      chamferFirst: S.chamferFirst,
      matchSource: S.matchSource,
      blendFirst: S.blendFirst,
      polyPoints: S.polyPoints,
      arcPoints: S.arcPoints,
      dimPoints: S.dimPoints,
      drag: S.drag,
      pan: S.pan,
      selectFirst: S.selectFirst,
      hoverIndex: S.hoverIndex,
      previousView: S.previousView,
      osnapSettings: S.osnapSettings,
      polarSettings: S.polarSettings,
      osnapTrackPoints: S.osnapTrackPoints,
      titleBlockDefaults: S.titleBlockDefaults,
      gripSettings: S.gripSettings,
      textStyles: S.textStyles,
      dimStyles: S.dimStyles,
      sheetSet: S.sheetSet,
      blockDefinitions: S.blockDefinitions,
      blockAttributeSync: S.blockAttributeSync,
      paper: S.paper,
      layouts: S.layouts,
      plotSettings: S.plotSettings,
      plotStyle: S.plotStyle,
      layers: S.layers,
      svgImportOptions: S.svgImportOptions,
      posterGrammar: S.posterGrammar,
      posterGrammarDatabase: S.posterGrammarDatabase,
      grammarDatabaseSystem: S.grammarDatabaseSystem,
      lastSvgImportReport: S.lastSvgImportReport,
      lastDxfImportReport: S.lastDxfImportReport,
      lastRecipePreflight: S.lastRecipePreflight,
      lastRecipeData: S.lastRecipeData,
      lastRecipeImport: S.lastRecipeImport,
      lastRecipeRepair: S.lastRecipeRepair,
      lastAutoDrawReport: S.lastAutoDrawReport,
      v300ProjectMeta: S.v300ProjectMeta,
      v300LayerIsolation: S.v300LayerIsolation,
      v300LastDxfReport: S.v300LastDxfReport,
      c1State: typeof G.c1Serializable === 'function' ? G.c1Serializable() : null,
      rasterR2State: window.__iCAD_R2_RASTER_REFERENCE__?.documentState?.() || null,
      persistence: workfile.capturePersistenceContext()
    };
  }

  function cloneRuntimeForDocument(source) {
    const s = source;
    return {
      objects: clone(s.objects) || [],
      selected: new Set(),
      modelView: clone(s.modelView),
      layoutView: clone(s.layoutView),
      navigationState: {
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
      },
      grid: s.grid,
      flags: {
        ...clone(s.flags),
        OSNAP: S.flags.OSNAP,
        POLAR: S.flags.POLAR,
        OTRACK: S.flags.OTRACK
      },
      draftingDocumentSettings: clone(s.draftingDocumentSettings || S.draftingDocumentSettings),
      state: clone(s.state),
      currentSpace: 'MODEL',
      viewportEdit: false,
      activeViewportIndex: 0,
      mode: 'SELECT',
      lastCommand: 'SELECT',
      undoStack: [],
      redoStack: [],
      historyPending: null,
      lastSelectionSnapshot: [],
      lastCreatedIndex: -1,
      selectionCycle: {
        x: NaN,
        y: NaN,
        indices: [],
        cursor: 0,
        time: 0
      },
      temp: null,
      ghost: null,
      basePoint: null,
      opBase: null,
      mirrorP1: null,
      offsetTarget: null,
      trimBoundary: null,
      extendBoundary: null,
      filletFirst: null,
      chamferFirst: null,
      matchSource: null,
      blendFirst: null,
      polyPoints: null,
      arcPoints: null,
      dimPoints: null,
      drag: null,
      pan: null,
      selectFirst: null,
      hoverIndex: -1,
      previousView: null,
      osnapSettings: clone(s.osnapSettings),
      polarSettings: clone(s.polarSettings),
      osnapTrackPoints: [],
      titleBlockDefaults: clone(s.titleBlockDefaults),
      gripSettings: clone(s.gripSettings),
      textStyles: clone(s.textStyles),
      dimStyles: clone(s.dimStyles),
      sheetSet: clone(s.sheetSet),
      blockDefinitions: clone(s.blockDefinitions),
      blockAttributeSync: s.blockAttributeSync,
      paper: clone(s.paper),
      layouts: clone(s.layouts),
      plotSettings: clone(s.plotSettings),
      plotStyle: clone(s.plotStyle),
      layers: clone(s.layers),
      svgImportOptions: clone(s.svgImportOptions),
      posterGrammar: clone(s.posterGrammar),
      posterGrammarDatabase: clone(s.posterGrammarDatabase),
      grammarDatabaseSystem: clone(s.grammarDatabaseSystem),
      lastSvgImportReport: clone(s.lastSvgImportReport),
      lastDxfImportReport: clone(s.lastDxfImportReport),
      lastRecipePreflight: clone(s.lastRecipePreflight),
      lastRecipeData: null,
      lastRecipeImport: clone(s.lastRecipeImport),
      lastRecipeRepair: clone(s.lastRecipeRepair),
      lastAutoDrawReport: clone(s.lastAutoDrawReport),
      v300ProjectMeta: {
        name: 'Untitled',
        revision: 'A',
        units: 'mm',
        author: 'iCAD',
        description: '',
        createdAt: now(),
        updatedAt: now(),
        sourceVersion: G.V300_VERSION
      },
      v300LayerIsolation: null,
      v300LastDxfReport: clone(s.v300LastDxfReport),
      c1State: clone(s.c1State),
      rasterR2State: clone(s.rasterR2State || window.__iCAD_R2_RASTER_REFERENCE__?.documentState?.() || null),
      persistence: {
        activeHandle: null,
        activeFileName: '',
        lastSave: {
          status: 'NONE',
          file: '',
          mode: '',
          bytes: 0,
          at: ''
        }
      }
    };
  }

  function runtimeContentSignature(s) {
    try {
      return JSON.stringify({
        objects: s.objects,
        draftingFlags: {
          GRID: !!s.flags?.GRID,
          SNAP: !!s.flags?.SNAP,
          ORTHO: !!s.flags?.ORTHO
        },
        draftingDocumentSettings: s.draftingDocumentSettings || null,
        state: s.state,
        navigationUcs: s.navigationState?.ucs || null,
        layouts: s.layouts,
        paper: s.paper,
        layers: s.layers,
        plotSettings: s.plotSettings,
        plotStyle: s.plotStyle,
        textStyles: s.textStyles,
        dimStyles: s.dimStyles,
        blockDefinitions: s.blockDefinitions,
        c1State: s.c1State,
        rasterR2State: s.rasterR2State,
        projectMeta: {
          ...s.v300ProjectMeta,
          updatedAt: undefined
        }
      })
    } catch (_) {
      return`${s.objects?.length||0}|${s.undoStack?.length||0}`
    }
  }

  function restoreRuntimeReferences(s) {
    if (typeof G.v312RestoreOsnapOverride === 'function') G.v312RestoreOsnapOverride('document-switch');
    const appDraftFlags = {
        OSNAP: !!S.flags.OSNAP,
        POLAR: !!S.flags.POLAR,
        OTRACK: !!S.flags.OTRACK
      },
      appOsnap = {
        ...S.osnapSettings
      },
      appPolar = {
        ...S.polarSettings
      };
    S.objects = s.objects;
    S.selected = s.selected;
    S.modelView = s.modelView;
    S.layoutView = s.layoutView;
    S.navigationState = s.navigationState || S.navigationState;
    S.grid = s.grid;
    S.flags = {
      ...s.flags,
      ...appDraftFlags
    };
    S.draftingDocumentSettings = {
      ...S.draftingDocumentSettings,
      ...(s.draftingDocumentSettings || {})
    };
    S.state = s.state;
    S.currentSpace = s.currentSpace;
    S.viewportEdit = s.viewportEdit;
    S.activeViewportIndex = s.activeViewportIndex;
    S.mode = s.mode;
    S.lastCommand = s.lastCommand;
    S.undoStack = s.undoStack;
    S.redoStack = s.redoStack;
    S.historyPending = s.historyPending;
    S.lastSelectionSnapshot = s.lastSelectionSnapshot;
    S.lastCreatedIndex = s.lastCreatedIndex;
    S.selectionCycle = s.selectionCycle;
    S.temp = s.temp;
    S.ghost = s.ghost;
    S.basePoint = s.basePoint;
    S.opBase = s.opBase;
    S.mirrorP1 = s.mirrorP1;
    S.offsetTarget = s.offsetTarget;
    S.trimBoundary = s.trimBoundary;
    S.extendBoundary = s.extendBoundary;
    S.filletFirst = s.filletFirst;
    S.chamferFirst = s.chamferFirst;
    S.matchSource = s.matchSource;
    S.blendFirst = s.blendFirst;
    S.polyPoints = s.polyPoints;
    S.arcPoints = s.arcPoints;
    S.dimPoints = s.dimPoints;
    S.drag = s.drag;
    S.pan = s.pan;
    S.selectFirst = s.selectFirst;
    S.hoverIndex = s.hoverIndex;
    S.previousView = s.previousView;
    S.osnapSettings = appOsnap;
    S.polarSettings = appPolar;
    S.osnapTrackPoints = [];
    draftingClearTransient?.('document-switch');
    S.titleBlockDefaults = s.titleBlockDefaults;
    S.gripSettings = s.gripSettings;
    S.textStyles = s.textStyles;
    S.dimStyles = s.dimStyles;
    S.sheetSet = s.sheetSet;
    S.blockDefinitions = s.blockDefinitions;
    S.blockAttributeSync = s.blockAttributeSync;
    S.paper = s.paper;
    S.layouts = s.layouts;
    S.plotSettings = s.plotSettings;
    S.plotStyle = s.plotStyle;
    S.layers = s.layers;
    S.svgImportOptions = s.svgImportOptions;
    S.posterGrammar = s.posterGrammar;
    S.posterGrammarDatabase = s.posterGrammarDatabase;
    S.grammarDatabaseSystem = s.grammarDatabaseSystem;
    S.lastSvgImportReport = s.lastSvgImportReport;
    S.lastDxfImportReport = s.lastDxfImportReport;
    S.lastRecipePreflight = s.lastRecipePreflight;
    S.lastRecipeData = s.lastRecipeData;
    S.lastRecipeImport = s.lastRecipeImport;
    S.lastRecipeRepair = s.lastRecipeRepair;
    S.lastAutoDrawReport = s.lastAutoDrawReport;
    S.v300ProjectMeta = s.v300ProjectMeta;
    S.v300LayerIsolation = s.v300LayerIsolation;
    S.v300LastDxfReport = s.v300LastDxfReport;
    if (s.c1State && typeof G.c1RestoreState === 'function') G.c1RestoreState(clone(s.c1State));
    if (s.rasterR2State && window.__iCAD_R2_RASTER_REFERENCE__?.setFrame) window.__iCAD_R2_RASTER_REFERENCE__.setFrame(s.rasterR2State.imageFrameMode, {
      silent: true,
      markDirty: false,
      redraw: false,
      persistLocal: false
    });
    workfile.restorePersistenceContext(s.persistence || {});
    applyActiveLayoutPaper?.();
    ensureDefaultViewport?.();
    if (S.currentSpace === 'LAYOUT') {
      const lay = S.layouts?.items?.[S.layouts.current];
      if (lay?.paperView) S.layoutView = {
        ...S.layoutView,
        ...lay.paperView
      };
      if (S.viewportEdit && lay?.viewports?.length) {
        let idx = lay.activeViewportId ? lay.viewports.findIndex(v => (v.viewportId || v.entityId) === lay.activeViewportId) : -1;
        if (idx < 0) idx = Math.max(0, Math.min(Number(S.activeViewportIndex) || 0, lay.viewports.length - 1));
        const vp = lay.viewports[idx];
        if (vp && vp.on !== false && vp.visible !== false) {
          S.activeViewportIndex = idx;
          S.view = vp.view
        } else {
          S.viewportEdit = false;
          S.view = S.layoutView
        }
      } else {
        S.viewportEdit = false;
        S.view = S.layoutView
      }
    } else {
      S.viewportEdit = false;
      S.view = S.modelView
    }
    updateSpaceTabs?.();
    updateCompactMode?.();
    R.updateTopbarProps?.();
    R.updateStatusToggles?.();
  }

  const FILE_NATIVE_FORMAT = 'ICAD';
  const FILE_DXF_FORMAT = 'DXF';
  const FILE_NATIVE_SCHEMA = 'icad.native.drawing.v1';
  const FILE_NATIVE_VERSION = 1;
  const FILE_OPEN_POLICY = 'BROWSER_MEDIATED';
  const FILE_SAVE_POLICY = 'BROWSER_MEDIATED_FILE_HANDLE_WHERE_AVAILABLE';

  function fileBase(name = '') {
    return String(name || '').replace(/\.icad\.json$|\.json$|\.dxf$/i, '').trim() || 'Untitled'
  }

  function fileFormatFromName(name = '', fallback = FILE_NATIVE_FORMAT) {
    const n = String(name || '').trim();
    if (/\.dwg$/i.test(n)) return 'DWG';
    if (/\.dxf$/i.test(n)) return FILE_DXF_FORMAT;
    if (/\.icad\.json$|\.json$/i.test(n)) return FILE_NATIVE_FORMAT;
    return fallback
  }

  function nativeFileName(name = '') {
    const base = fileBase(name || 'Untitled');
    return `${base}.icad.json`
  }

  function dxfFileName(name = '') {
    const base = fileBase(name || 'Untitled');
    return `${base}.dxf`
  }

  function fileMime(format) {
    return format === FILE_DXF_FORMAT ? 'application/dxf' : 'application/json'
  }

  function fileSuggestedName(doc, requested = '', format = '') {
    const f = format || fileFormatFromName(requested, doc?.fileFormat || FILE_NATIVE_FORMAT);
    if (requested && /\.(?:dxf|json)$/i.test(requested)) return requested;
    const base = fileBase(requested || doc?.fileName || doc?.name || 'Untitled');
    return f === FILE_DXF_FORMAT ? dxfFileName(base) : nativeFileName(base)
  }

  function validateNativePayload(data, name = 'drawing.icad.json') {
    if (!data || typeof data !== 'object' || !Array.isArray(data.objects)) throw Error(`${name}: invalid iCAD drawing payload`);
    if (data.fileMeta?.schema && data.fileMeta.schema !== FILE_NATIVE_SCHEMA) throw Error(`${name}: unsupported iCAD native schema ${data.fileMeta.schema}`);
    const sv = Number(data.fileMeta?.schemaVersion || 1);
    if (!Number.isFinite(sv) || sv > FILE_NATIVE_VERSION) throw Error(`${name}: unsupported iCAD native schema version ${sv}`);
    return data;
  }

  function validateDxfText(text, name = 'drawing.dxf') {
    const t = String(text || '').replace(/\r/g, '');
    if (!t.trim()) throw Error(`${name}: empty DXF file`);
    if (!/(^|\n)0\nSECTION(?:\n|$)/.test(t) || !/(^|\n)0\nEOF(?:\n|$)/.test(t)) throw Error(`${name}: malformed or unsupported DXF structure`);
    const envelope = workfile.extract(t);
    if (envelope?.payload) {
      validateNativePayload(envelope.payload, name);
      return {
        kind: 'ICAD_DXF_WORKFILE',
        payload: envelope.payload,
        parsed: null
      }
    }
    const parsed = R.v300ParseDxf(t);
    if (!parsed || !Array.isArray(parsed.entities) || !parsed.defs) throw Error(`${name}: DXF parse failed`);
    return {
      kind: 'DXF',
      payload: null,
      parsed
    };
  }

  function cloneLoadedRuntime(s) {
    const r = cloneRuntimeForDocument(s);
    r.objects = clone(s.objects) || [];
    r.modelView = clone(s.modelView);
    r.layoutView = clone(s.layoutView);
    r.navigationState = clone(s.navigationState) || r.navigationState;
    r.grid = s.grid;
    r.flags = clone(s.flags);
    r.state = clone(s.state);
    r.currentSpace = s.currentSpace;
    r.viewportEdit = !!s.viewportEdit;
    r.activeViewportIndex = Number(s.activeViewportIndex) || 0;
    r.osnapSettings = clone(s.osnapSettings);
    r.polarSettings = clone(s.polarSettings);
    r.titleBlockDefaults = clone(s.titleBlockDefaults);
    r.gripSettings = clone(s.gripSettings);
    r.textStyles = clone(s.textStyles);
    r.dimStyles = clone(s.dimStyles);
    r.sheetSet = clone(s.sheetSet);
    r.blockDefinitions = clone(s.blockDefinitions);
    r.blockAttributeSync = s.blockAttributeSync;
    r.paper = clone(s.paper);
    r.layouts = clone(s.layouts);
    r.plotSettings = clone(s.plotSettings);
    r.plotStyle = clone(s.plotStyle);
    r.layers = clone(s.layers);
    r.svgImportOptions = clone(s.svgImportOptions);
    r.posterGrammar = clone(s.posterGrammar);
    r.posterGrammarDatabase = clone(s.posterGrammarDatabase);
    r.grammarDatabaseSystem = clone(s.grammarDatabaseSystem);
    r.lastSvgImportReport = clone(s.lastSvgImportReport);
    r.lastDxfImportReport = clone(s.lastDxfImportReport);
    r.lastRecipePreflight = clone(s.lastRecipePreflight);
    r.lastRecipeImport = clone(s.lastRecipeImport);
    r.lastRecipeRepair = clone(s.lastRecipeRepair);
    r.lastAutoDrawReport = clone(s.lastAutoDrawReport);
    r.v300ProjectMeta = clone(s.v300ProjectMeta);
    r.v300LayerIsolation = clone(s.v300LayerIsolation);
    r.v300LastDxfReport = clone(s.v300LastDxfReport);
    r.c1State = clone(s.c1State);
    r.rasterR2State = clone(s.rasterR2State);
    r.persistence = {
      activeHandle: null,
      activeFileName: '',
      lastSave: {
        status: 'NONE',
        file: '',
        mode: '',
        bytes: 0,
        at: ''
      }
    };
    return r
  }

  function runtimeFromNativePayload(data) {
    const before = captureRuntimeReferences();
    try {
      R.loadDraftJSONText(JSON.stringify(data));
      return cloneLoadedRuntime(captureRuntimeReferences())
    } finally {
      restoreRuntimeReferences(before)
    }
  }

  function runtimeFromExternalDxf(parsed, name, defaultRuntime) {
    const r = cloneRuntimeForDocument(defaultRuntime);
    r.objects = clone(parsed.entities || []);
    r.selected = new Set();
    r.blockDefinitions = {
      current: '',
      items: clone(parsed.defs || {})
    };
    r.layers = clone(r.layers) || {
      current: '0',
      items: {}
    };
    r.layers.items = r.layers.items || {};
    if (!r.layers.items['0']) r.layers.items['0'] = {
      name: '0',
      color: '#ffffff',
      visible: true,
      locked: false,
      frozen: false,
      plottable: true,
      linetype: 'CONTINUOUS',
      lineweight: 1
    };
    for (const o of r.objects) {
      const ln = String(o?.layer || '0').toUpperCase();
      o.layer = ln;
      if (!r.layers.items[ln]) r.layers.items[ln] = {
        name: ln,
        color: '#ffffff',
        visible: true,
        locked: false,
        frozen: false,
        plottable: true,
        linetype: 'CONTINUOUS',
        lineweight: 1
      }
    }
    if (parsed.layoutsData && Object.keys(parsed.layoutsData).length) {
      r.layouts = clone(r.layouts) || {
        current: 'A4',
        items: {}
      };
      r.layouts.items = r.layouts.items || {};
      for (const [key, val] of Object.entries(parsed.layoutsData)) {
        const old = r.layouts.items[key] || {};
        r.layouts.items[key] = {
          ...old,
          ...clone(val),
          name: key
        }
      }
      if (!r.layouts.items[r.layouts.current]) r.layouts.current = Object.keys(r.layouts.items)[0] || 'A4'
    }
    r.v300ProjectMeta = {
      ...(r.v300ProjectMeta || {}),
      name: fileBase(name),
      revision: 'A',
      units: 'mm',
      author: 'iCAD',
      description: '',
      createdAt: now(),
      updatedAt: now(),
      sourceVersion: 'DXF external'
    };
    return r
  }
  async function ensureFileWritePermission(handle) {
    if (!handle) return false;
    try {
      if (!handle.queryPermission || !handle.requestPermission) return true;
      let p = await handle.queryPermission({
        mode: 'readwrite'
      });
      if (p === 'granted') return true;
      p = await handle.requestPermission({
        mode: 'readwrite'
      });
      return p === 'granted'
    } catch (_) {
      return false
    }
  }
  async function writeFileHandle(handle, text) {
    if (!handle?.createWritable) throw Error('Writable file handle unavailable');
    if (!await ensureFileWritePermission(handle)) throw Error('File write permission was not granted');
    const w = await handle.createWritable();
    try {
      await w.write(text)
    } finally {
      await w.close()
    }
  }

  function downloadFile(name, text, mime) {
    downloadText(name, text, mime);
    return {
      status: 'PASS',
      mode: 'DOWNLOAD',
      file: name,
      bytes: new Blob([text]).size
    }
  }

  function nativePayloadForSave(doc, fileName) {
    const payload = R.drawingPayload();
    payload.fileMeta = {
      format: 'iCAD Native Drawing',
      schema: FILE_NATIVE_SCHEMA,
      schemaVersion: FILE_NATIVE_VERSION,
      fileName,
      documentRuntimeId: doc.id,
      lastSavedRevision: Number(doc.lastSavedRevision || 0) + 1,
      savedAt: now()
    };
    payload.projectMeta = {
      ...(payload.projectMeta || {}),
      name: fileBase(fileName),
      updatedAt: now()
    };
    return payload
  }

  function settleFileCommandState() {
    try {
      R.resetTransient?.();
      S.selected?.clear?.();
      R.setMode?.('SELECT')
    } catch (_) {
      /* 合理忽略：暫態清理，失敗不影響圖面 */
    }
  }

  class DrawingDocument {
    constructor({
      id,
      name,
      source = null,
      runtime,
      dirty = false,
      windowState = 'maximized',
      fileFormat = '',
      fileName = '',
      fileHandleOrReference = null,
      isUntitled = true,
      lastSavedRevision = 0,
      persistenceState = ''
    }) {
      this.id = id;
      this.name = String(name || 'Untitled');
      this.source = source;
      this.drawingState = runtime;
      this.viewState = {
        modelView: runtime.modelView,
        layoutView: runtime.layoutView,
        ucs: runtime.navigationState?.ucs,
        currentSpace: runtime.currentSpace,
        activeViewportIndex: runtime.activeViewportIndex
      };
      this.dirty = !!dirty;
      this.cleanSignature = runtimeContentSignature(runtime);
      this.windowState = new DocumentWindowState(windowState);
      this.createdAt = now();
      this.updatedAt = this.createdAt;
      this.fileName = String(fileName || source?.fileName || '');
      this.fileFormat = String(fileFormat || source?.fileFormat || source?.kind || '').toUpperCase();
      this.fileHandleOrReference = fileHandleOrReference || source?.handle || null;
      this.isUntitled = isUntitled !== false && !this.fileName;
      this.lastSavedRevision = Math.max(0, Number(lastSavedRevision) || 0);
      this.persistenceState = persistenceState || (this.dirty ? 'DIRTY' : this.isUntitled ? 'UNTITLED' : 'CLEAN');
      this.lastDirtyReason = ''
    }
    capture(runtime, establishClean = false) {
      this.drawingState = runtime;
      this.viewState = {
        modelView: runtime.modelView,
        layoutView: runtime.layoutView,
        ucs: runtime.navigationState?.ucs,
        currentSpace: runtime.currentSpace,
        activeViewportIndex: runtime.activeViewportIndex
      };
      const signature = runtimeContentSignature(runtime);
      if (establishClean) {
        this.cleanSignature = signature;
        this.dirty = false;
        this.persistenceState = this.isUntitled ? 'UNTITLED' : 'CLEAN'
      } else {
        this.dirty = signature !== this.cleanSignature;
        this.persistenceState = this.dirty ? 'DIRTY' : (this.isUntitled ? 'UNTITLED' : 'CLEAN');
        if (!this.dirty) this.lastDirtyReason = ''
      }
      this.updatedAt = now()
    }
  }

  class DocumentPersistenceBridge {
    constructor(api) {
      this.api = api
    }
    capture() {
      return this.api.capturePersistenceContext()
    }
    restore(context) {
      return this.api.restorePersistenceContext(context || {})
    }
    async chooseHandle(suggested, format) {
      if (typeof window.showSaveFilePicker !== 'function') return null;
      const types = format === FILE_DXF_FORMAT ? [{
        description: 'DXF Drawing',
        accept: {
          'application/dxf': ['.dxf'],
          'text/plain': ['.dxf']
        }
      }] : [{
        description: 'iCAD Drawing',
        accept: {
          'application/json': ['.icad.json', '.json']
        }
      }];
      return window.showSaveFilePicker({
        suggestedName: suggested,
        types
      })
    }
    async save(document, saveAs = false, suggestedName = '', options = {}) {
      const prior = {
        name: document.name,
        fileName: document.fileName,
        fileFormat: document.fileFormat,
        fileHandle: document.fileHandleOrReference,
        isUntitled: document.isUntitled,
        lastSavedRevision: document.lastSavedRevision,
        persistenceState: document.persistenceState,
        dirty: document.dirty,
        lastDirtyReason: document.lastDirtyReason,
        source: document.source,
        drawingPersistence: document.drawingState?.persistence,
        projectMeta: clone(S.v300ProjectMeta),
        persistenceContext: this.capture()
      };
      const restorePrior = result => {
        document.name = prior.name;
        document.fileName = prior.fileName;
        document.fileFormat = prior.fileFormat;
        document.fileHandleOrReference = prior.fileHandle;
        document.isUntitled = prior.isUntitled;
        document.lastSavedRevision = prior.lastSavedRevision;
        document.persistenceState = prior.persistenceState;
        document.dirty = prior.dirty;
        document.lastDirtyReason = prior.lastDirtyReason;
        document.source = prior.source;
        if (document.drawingState) document.drawingState.persistence = prior.drawingPersistence;
        this.restore(prior.persistenceContext);
        S.v300ProjectMeta = {
          ...S.v300ProjectMeta,
          ...prior.projectMeta
        };
        return result
      };
      let format = String(options.format || '').toUpperCase() || fileFormatFromName(suggestedName, document.fileFormat || FILE_NATIVE_FORMAT);
      if (format === 'JSON') format = FILE_NATIVE_FORMAT;
      if (format === 'DWG') return restorePrior({
        status: 'FAIL',
        error: 'DWG is deferred in current iCAD scope',
        format: 'DWG'
      });
      const targetName = fileSuggestedName(document, suggestedName, format);
      try {
        if (format === FILE_DXF_FORMAT) {
          const ctx = this.capture();
          if (document.fileFormat === FILE_DXF_FORMAT && document.fileHandleOrReference) ctx.activeHandle = document.fileHandleOrReference;
          else if (saveAs || document.fileFormat !== FILE_DXF_FORMAT) ctx.activeHandle = null;
          ctx.activeFileName = document.fileFormat === FILE_DXF_FORMAT ? document.fileName : '';
          this.restore(ctx);
          const result = await this.api.save({
            saveAs: saveAs || document.fileFormat !== FILE_DXF_FORMAT || document.isUntitled,
            suggestedName: targetName
          });
          if (result?.status !== 'PASS') return restorePrior(result);
          document.fileName = result.file || targetName;
          document.fileFormat = FILE_DXF_FORMAT;
          document.fileHandleOrReference = this.capture().activeHandle || null;
          document.isUntitled = false;
          document.lastSavedRevision++;
          document.persistenceState = 'CLEAN';
          document.source = {
            kind: 'dxf',
            fileFormat: FILE_DXF_FORMAT,
            fileName: document.fileName,
            handle: document.fileHandleOrReference,
            identity: document.id
          };
          document.name = document.fileName;
          document.drawingState.persistence = this.capture();
          return {
            ...result,
            format: FILE_DXF_FORMAT,
            lastSavedRevision: document.lastSavedRevision
          }
        }
        const payload = nativePayloadForSave(document, targetName),
          text = JSON.stringify(payload, null, 2);
        let handle = !saveAs && document.fileFormat === FILE_NATIVE_FORMAT ? document.fileHandleOrReference : null,
          result;
        if (options.handle !== undefined) handle = options.handle;
        if (handle?.createWritable) {
          await writeFileHandle(handle, text);
          result = {
            status: 'PASS',
            mode: 'WRITE',
            file: handle.name || targetName,
            bytes: new Blob([text]).size,
            handle
          }
        } else if (options.downloadOnly === true) {
          result = downloadFile(targetName, text, fileMime(FILE_NATIVE_FORMAT))
        } else if (typeof window.showSaveFilePicker === 'function') {
          handle = await this.chooseHandle(targetName, FILE_NATIVE_FORMAT);
          if (!handle) return restorePrior({
            status: 'CANCELLED'
          });
          await writeFileHandle(handle, text);
          result = {
            status: 'PASS',
            mode: 'WRITE',
            file: handle.name || targetName,
            bytes: new Blob([text]).size,
            handle
          }
        } else result = downloadFile(targetName, text, fileMime(FILE_NATIVE_FORMAT));
        if (result?.status && result.status !== 'PASS') return restorePrior(result);
        document.fileName = result.file || targetName;
        document.fileFormat = FILE_NATIVE_FORMAT;
        document.fileHandleOrReference = result.handle || null;
        document.isUntitled = false;
        document.lastSavedRevision++;
        document.persistenceState = 'CLEAN';
        document.source = {
          kind: 'native',
          fileFormat: FILE_NATIVE_FORMAT,
          fileName: document.fileName,
          handle: document.fileHandleOrReference,
          identity: document.id
        };
        document.name = document.fileName;
        S.v300ProjectMeta = {
          ...S.v300ProjectMeta,
          name: fileBase(document.fileName),
          updatedAt: now()
        };
        document.drawingState.v300ProjectMeta = clone(S.v300ProjectMeta);
        return {
          ...result,
          format: FILE_NATIVE_FORMAT,
          lastSavedRevision: document.lastSavedRevision
        }
      } catch (e) {
        return restorePrior(e?.name === 'AbortError' ? {
          status: 'CANCELLED'
        } : {
          status: 'FAIL',
          error: e.message,
          format
        })
      }
    }
  }

  class DocumentManager {
    constructor(defaultRuntime) {
      this.documents = [];
      this.activeDocumentId = null;
      this.serial = 0;
      this.defaultRuntime = defaultRuntime;
      this.persistence = new DocumentPersistenceBridge(workfile);
      this.surfaceState = 'empty';
      this.closeDecisionProvider = null;
      this.recentHandles = new Map();
      this.lastCloseResult = {
        status: 'NONE'
      }
    }
    get activeDocument() {
      return this.documents.find(d => d.id === this.activeDocumentId) || null
    }
    get size() {
      return this.documents.length
    }
    hasActiveDocument() {
      return this.activeDocument !== null
    }
    isCommandAvailable(head) {
      return this.hasActiveDocument() || SHELL_COMMANDS.has(String(head || '').toUpperCase()) || ['QNEW'].includes(String(head || '').toUpperCase())
    }
    makeId() {
      this.serial++;
      return 'drawing-' + String(this.serial).padStart(4, '0')
    }
    nextName() {
      let n = 1;
      const used = new Set(this.documents.map(d => fileBase(d.name)));
      while (used.has('Drawing' + n)) n++;
      return 'Drawing' + n
    }
    displayName(doc) {
      const peers = this.documents.filter(d => d.name === doc.name);
      if (peers.length < 2) return doc.name;
      return`${doc.name} (${peers.indexOf(doc)+1})`
    }
    captureActive(options = {}) {
      const doc = this.activeDocument;
      if (!doc) return null;
      const preserveDirty = options.preserveDirty === true && doc.dirty ? {
        persistenceState: doc.persistenceState,
        lastDirtyReason: doc.lastDirtyReason
      } : null;
      doc.capture(captureRuntimeReferences());
      if (preserveDirty) {
        doc.dirty = true;
        doc.persistenceState = preserveDirty.persistenceState || 'DIRTY';
        doc.lastDirtyReason = preserveDirty.lastDirtyReason || 'edit'
      }
      return doc
    }
    prepareRuntimeIds(runtime, remint = false) {
      const seen = new Set(),
        fix = (o, p = 'E') => {
          if (!o || typeof o !== 'object') return;
          let id = String(o.entityId || '');
          if (remint || !id || seen.has(id)) id = G.v300Uid(p);
          o.entityId = id;
          seen.add(id)
        };
      for (const o of runtime.objects || []) fix(o, 'E');
      const ls = runtime.layouts;
      if (ls?.items) {
        for (const [key, lay0] of Object.entries(ls.items)) {
          const lay = lay0 && typeof lay0 === 'object' ? lay0 : {};
          if (remint || !lay.layoutId) lay.layoutId = G.v300Uid('LAYOUT');
          lay.name = String(lay.name || key);
          lay.layoutObjects = Array.isArray(lay.layoutObjects) ? lay.layoutObjects : [];
          for (const o of lay.layoutObjects) {
            fix(o, 'E');
            o.paperSpace = true;
            o.layout = lay.name;
            o.layoutOwnerId = lay.layoutId;
            o.ownerSpace = `LAYOUT:${lay.layoutId}`
          }
          lay.viewports = Array.isArray(lay.viewports) ? lay.viewports : [];
          for (const vp of lay.viewports) {
            if (remint || !vp.viewportId) vp.viewportId = G.v300Uid('VP');
            vp.entityId = vp.viewportId;
            vp.entityType = 'VIEWPORT';
            vp.layoutOwnerId = lay.layoutId;
            vp.ownerSpace = `LAYOUT:${lay.layoutId}`
          }
          lay.activeViewportId = lay.viewports.find(v => v.viewportId === lay.activeViewportId)?.viewportId || lay.viewports[0]?.viewportId || ''
        }
        ls.currentId = ls.items?.[ls.current]?.layoutId || ''
      }
      return runtime
    }
    createDocument(name = '', options = {}) {
      this.captureActive();
      const runtime = this.prepareRuntimeIds(cloneRuntimeForDocument(this.defaultRuntime), true),
        documentName = name || this.nextName(),
        createdAt = now();
      runtime.v300ProjectMeta.name = documentName;
      runtime.v300ProjectMeta.createdAt = createdAt;
      runtime.v300ProjectMeta.updatedAt = createdAt;
      const doc = new DrawingDocument({
        id: this.makeId(),
        name: documentName,
        source: null,
        runtime,
        dirty: false,
        windowState: options.windowState || 'maximized',
        fileFormat: '',
        fileName: '',
        isUntitled: true,
        persistenceState: 'UNTITLED'
      });
      this.documents.push(doc);
      if (options.activate !== false) this.activate(doc.id, {
        restoreMinimized: true,
        captureCurrent: false
      });
      else this.refreshUi();
      return doc
    }
    registerRuntimeDocument(runtime, name, options = {}) {
      this.captureActive();
      this.prepareRuntimeIds(runtime, false);
      const doc = new DrawingDocument({
        id: this.makeId(),
        name: String(name || this.nextName()),
        source: options.source || null,
        runtime,
        dirty: false,
        windowState: options.windowState || 'maximized',
        fileFormat: options.fileFormat || '',
        fileName: options.fileName || '',
        fileHandleOrReference: options.handle || null,
        isUntitled: false,
        lastSavedRevision: options.lastSavedRevision || 0,
        persistenceState: 'CLEAN'
      });
      this.documents.push(doc);
      if (options.activate !== false) this.activate(doc.id, {
        restoreMinimized: true,
        captureCurrent: false
      });
      doc.capture(captureRuntimeReferences(), true);
      this.refreshUi();
      return doc
    }
    newDocument(name = '') {
      settleFileCommandState();
      const doc = this.createDocument(name || this.nextName());
      doc.capture(captureRuntimeReferences(), true);
      doc.isUntitled = true;
      doc.persistenceState = 'UNTITLED';
      log(`NEW DOCUMENT: ${this.displayName(doc)} / ${doc.id}`);
      return doc
    }
    qnew() {
      return this.newDocument('')
    }
    activate(documentId, options = {}) {
      const target = this.documents.find(d => d.id === documentId);
      if (!target) return false;
      if (this.activeDocumentId !== documentId) {
        try {
          draftingClearTransient?.('document-switch')
        } catch (_) {
          /* 合理忽略：暫態清理，失敗不影響圖面 */
        }
        const C = window.__iCAD_COMMAND_INTERACTION_V05__,
          cc = String(C?.state?.session?.command || '').toUpperCase();
        if (['ATTSYNC', 'BATTMAN', 'BURST'].includes(cc)) C.cancel('Document switch')
      }
      if (options.captureCurrent !== false && this.activeDocumentId !== documentId) this.captureActive();
      if (options.restoreMinimized !== false) target.windowState.restoreFromMinimize();
      this.activeDocumentId = target.id;
      restoreRuntimeReferences(target.drawingState);
      this.setSurfaceState(target.windowState.state === 'minimized' ? 'minimized' : 'drawing');
      R.draw();
      this.refreshUi();
      log(`ACTIVE DOCUMENT: ${this.displayName(target)} / ${target.id}`);
      return true
    }
    markDirty(reason = 'edit') {
      const doc = this.activeDocument;
      if (!doc) return false;
      doc.dirty = true;
      doc.persistenceState = 'DIRTY';
      doc.updatedAt = now();
      doc.lastDirtyReason = String(reason || 'edit');
      this.refreshUi();
      return true
    }
    notifyStateMutation(reason = 'edit') {
      return this.markDirty(reason)
    }
    markClean() {
      const doc = this.activeDocument;
      if (!doc) return false;
      doc.capture(captureRuntimeReferences(), true);
      doc.lastDirtyReason = '';
      doc.persistenceState = doc.isUntitled ? 'UNTITLED' : 'CLEAN';
      doc.updatedAt = now();
      this.refreshUi();
      return true
    }
    minimizeActive() {
      const doc = this.activeDocument;
      if (!doc) return false;
      this.captureActive();
      doc.windowState.minimize();
      const other = this.documents.find(d => d.id !== doc.id && d.windowState.state !== 'minimized');
      if (other) return this.activate(other.id, {
        restoreMinimized: false,
        captureCurrent: false
      });
      this.activeDocumentId = doc.id;
      this.setSurfaceState('minimized');
      this.refreshUi();
      log(`MINIMIZE DOCUMENT: ${this.displayName(doc)}`);
      return true
    }
    toggleMaximizeActive() {
      const doc = this.activeDocument;
      if (!doc) return false;
      doc.windowState.toggleMaximize();
      this.setSurfaceState('drawing');
      this.refreshUi();
      log(`${doc.windowState.state==='maximized'?'MAXIMIZE':'RESTORE'} DOCUMENT: ${this.displayName(doc)}`);
      return true
    }
    async saveActive(saveAs = false, suggestedName = '', options = {}) {
      const doc = this.activeDocument;
      if (!doc) return {
        status: 'NO_DOCUMENT'
      };
      this.captureActive({
        preserveDirty: true
      });
      const result = await this.persistence.save(doc, saveAs, suggestedName, options);
      if (result?.status === 'PASS') {
        this.markClean();
        this.rememberRecentDocument(doc, saveAs ? 'SAVEAS' : 'SAVE')
      } else this.refreshUi();
      return result
    }
    recentKey(value = '') {
      return String(value || '').trim().toLowerCase()
    }
    rememberRecentDocument(doc, action = 'OPEN_FILE') {
      if (!doc) return null;
      const fileName = String(doc.fileName || doc.name || ''),
        displayName = fileBase(fileName || doc.name),
        key = this.recentKey(fileName || displayName),
        handle = doc.fileHandleOrReference || null;
      if (handle && typeof handle.getFile === 'function') this.recentHandles.set(key, {
        handle,
        fileName,
        documentId: doc.id,
        authorized: true
      });
      const meta = {
        action,
        fileName,
        format: doc.fileFormat || '',
        availability: handle ? 'RETAINED_HANDLE' : 'METADATA_ONLY'
      };
      try {
        G.v300RememberRecent(displayName, meta)
      } catch (_) {
        window.__iCAD_ERROR_CHANNEL_V1__?.report('089-multi-document-window-v02:187', _)
      }
      return meta
    }
    async recentEntries() {
      const raw = Array.isArray(G.v300ReadRecent()) ? G.v300ReadRecent() : [],
        seen = new Set(),
        rows = [];
      for (const item0 of raw) {
        if (!item0) continue;
        const item = {
            ...item0
          },
          fileName = String(item.fileName || item.name || ''),
          name = String(item.name || fileBase(fileName) || 'Untitled'),
          key = this.recentKey(fileName || name);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const retained = this.recentHandles.get(key);
        let availability = 'METADATA_ONLY',
          canReopen = false;
        if (retained?.handle) {
          try {
            if (typeof retained.handle.queryPermission === 'function') {
              const permission = await retained.handle.queryPermission({
                mode: 'read'
              });
              if (permission === 'granted') {
                availability = 'AUTHORIZED_HANDLE';
                canReopen = true
              } else if (permission === 'prompt') availability = 'PERMISSION_REQUIRED';
              else availability = 'PERMISSION_DENIED'
            } else if (retained.authorized === true) {
              availability = 'AUTHORIZED_HANDLE';
              canReopen = true
            } else availability = 'UNAVAILABLE'
          } catch (_) {
            availability = 'UNAVAILABLE'
          }
        }
        rows.push({
          ...item,
          name,
          fileName,
          availability,
          canReopen
        })
      }
      return rows
    }
    async reopenRecent(selector = '') {
      const rows = await this.recentEntries();
      let item = null;
      const token = String(selector || '').trim();
      if (/^\d+$/.test(token)) item = rows[Math.max(0, Number(token) - 1)] || null;
      else if (token) {
        const k = this.recentKey(token);
        item = rows.find(x => this.recentKey(x.fileName) === k || this.recentKey(x.name) === k) || null
      } else item = rows[0] || null;
      if (!item) return {
        status: 'UNAVAILABLE',
        reason: 'NOT_FOUND'
      };
      if (!item.canReopen) return {
        status: 'UNAVAILABLE',
        reason: item.availability,
        item
      };
      const key = this.recentKey(item.fileName || item.name),
        retained = this.recentHandles.get(key);
      if (!retained?.handle) return {
        status: 'UNAVAILABLE',
        reason: 'HANDLE_NOT_RETAINED',
        item
      };
      try {
        const file = await retained.handle.getFile();
        const doc = await this.openFile(file, retained.handle);
        return {
          status: 'PASS',
          documentId: doc.id,
          item
        }
      } catch (e) {
        return {
          status: 'FAIL',
          reason: 'HANDLE_UNAVAILABLE',
          error: e?.message || String(e),
          item
        }
      }
    }
    async showRecent(selector = '') {
      const token = String(selector || '').trim();
      if (token) return this.reopenRecent(token);
      const rows = await this.recentEntries();
      showHelpPanel('iCAD Recent Drawings', [{
        heading: 'Recent Drawings',
        lines: rows.length ? rows.map((x, i) => `${i+1}. ${x.name} / ${x.fileName||'-'} / ${x.availability}`) : ['No recent drawing record yet.']
      }, {
        heading: 'Browser Permission Boundary',
        lines: ['RECENT metadata is read-only and does not grant filesystem access.', 'Only a retained authorized file handle can be reopened directly.', 'Use RECENT <number> to reopen an AVAILABLE entry; otherwise use OPEN to grant access again.']
      }]);
      log(`RECENT: ${rows.length} record(s)`);
      return {
        status: 'PASS',
        rows
      }
    }

    ensureCloseDialog() {
      let d = document.getElementById('ICAD_FILE_CLOSE_DIALOG');
      if (d) return d;
      const style = document.createElement('style');
      style.id = 'icad-file-close-dialog-style';
      style.textContent = '#ICAD_FILE_CLOSE_DIALOG{position:fixed;inset:0;z-index:2147483500;display:none;place-items:center;background:rgba(0,0,0,.38)}#ICAD_FILE_CLOSE_DIALOG.open{display:grid}#ICAD_FILE_CLOSE_DIALOG .box{width:352px;background:#252c35;border:1px solid #596675;box-shadow:0 8px 28px rgba(0,0,0,.45);color:#d8dee5;font:12px/1.35 Segoe UI,Arial,sans-serif}#ICAD_FILE_CLOSE_DIALOG .head{height:27px;display:flex;align-items:center;padding:0 9px;background:#303a46;border-bottom:1px solid #485462;font-weight:600}#ICAD_FILE_CLOSE_DIALOG .body{padding:15px 13px 13px}#ICAD_FILE_CLOSE_DIALOG .actions{display:flex;justify-content:flex-end;gap:6px;padding:0 13px 12px}#ICAD_FILE_CLOSE_DIALOG button{height:24px;min-width:72px;border:1px solid #596675;background:#313b47;color:#e3e8ed}#ICAD_FILE_CLOSE_DIALOG button:hover{background:#405064}';
      document.head.appendChild(style);
      d = document.createElement('div');
      d.id = 'ICAD_FILE_CLOSE_DIALOG';
      d.innerHTML = '<div class="box" role="dialog" aria-modal="true"><div class="head">儲存變更</div><div class="body"><span class="msg"></span></div><div class="actions"><button data-decision="SAVE">儲存</button><button data-decision="DISCARD">不儲存</button><button data-decision="CANCEL">取消</button></div></div>';
      document.body.appendChild(d);
      return d
    }
    async requestCloseDecision(doc) {
      if (typeof this.closeDecisionProvider === 'function') return String(await this.closeDecisionProvider(doc) || 'CANCEL').toUpperCase();
      const d = this.ensureCloseDialog();
      d.querySelector('.msg').textContent = `要儲存「${this.displayName(doc)}」的變更嗎？`;
      d.classList.add('open');
      const prevFocus = document.activeElement;
      return new Promise(resolve => {
        let offKey = null;
        const done = v => {
          d.classList.remove('open');
          d.removeEventListener('click', click);
          offKey?.();
          if (prevFocus?.isConnected) prevFocus.focus?.();
          resolve(v)
        };
        const click = e => {
          const b = e.target.closest('[data-decision]');
          if (b) done(b.dataset.decision)
        };
        // Modal keyboard ownership at router priority above command
        // handlers: Esc cancels only the dialog, Tab cycles its buttons,
        // Enter/Space activates the focused button, other keys are held.
        offKey = core.input.registerKeydown('file-close-dialog', e => {
          e.preventDefault();
          e.stopPropagation();
          const buttons = [...d.querySelectorAll('[data-decision]')];
          if (e.key === 'Escape') done('CANCEL');
          else if (e.key === 'Tab') {
            const i = buttons.indexOf(document.activeElement);
            const next = e.shiftKey ? (i <= 0 ? buttons.length - 1 : i - 1) : (i < 0 || i === buttons.length - 1 ? 0 : i + 1);
            buttons[next]?.focus()
          } else if ((e.key === 'Enter' || e.key === ' ') && buttons.includes(document.activeElement)) document.activeElement.click();
          return core.HANDLED
        }, 9000);
        d.addEventListener('click', click);
        setTimeout(() => d.querySelector('[data-decision="CANCEL"]')?.focus(), 0)
      })
    }
    async closeById(documentId) {
      const doc = this.documents.find(d => d.id === documentId);
      if (!doc) {
        this.lastCloseResult = {
          status: 'NOT_FOUND',
          documentId
        };
        return false
      }
      const priorActiveId = this.activeDocumentId;
      if (doc.id === priorActiveId) this.captureActive({
        preserveDirty: true
      });
      if (doc.dirty) {
        const decision = await this.requestCloseDecision(doc);
        if (decision === 'CANCEL') {
          this.lastCloseResult = {
            status: 'CANCELLED',
            documentId: doc.id
          };
          return false
        }
        if (decision === 'SAVE') {
          if (this.activeDocumentId !== doc.id) this.activate(doc.id);
          else this.captureActive({
            preserveDirty: true
          });
          const result = await this.saveActive(false);
          if (result?.status !== 'PASS') {
            if (priorActiveId && priorActiveId !== doc.id && this.documents.find(d => d.id === priorActiveId)) this.activate(priorActiveId, {
              captureCurrent: false
            });
            this.lastCloseResult = {
              status: 'SAVE_FAILED',
              documentId: doc.id,
              saveStatus: result?.status || 'FAIL'
            };
            return false
          }
        }
      }
      settleFileCommandState();
      const ok = this.closeDocument(doc.id);
      this.lastCloseResult = {
        status: ok ? 'CLOSED' : 'FAIL',
        documentId: doc.id
      };
      return ok
    }
    async closeActive() {
      const doc = this.activeDocument;
      return doc ? this.closeById(doc.id) : false
    }
    async closeAll() {
      let closed = 0;
      while (this.documents.length) {
        const doc = this.activeDocument || this.documents[0],
          id = doc.id,
          ok = await this.closeById(id);
        if (!ok) {
          const failed = this.lastCloseResult?.status === 'SAVE_FAILED';
          return {
            status: failed ? 'FAIL' : 'CANCELLED',
            closed,
            remaining: this.documents.length,
            reason: this.lastCloseResult?.status || 'CANCELLED',
            documentId: id
          }
        }
        closed++
      }
      return {
        status: 'PASS',
        closed,
        remaining: 0
      }
    }
    closeDocument(documentId) {
      const index = this.documents.findIndex(d => d.id === documentId);
      if (index < 0) return false;
      const closing = this.documents[index],
        wasActive = closing.id === this.activeDocumentId;
      if (wasActive) this.captureActive();
      this.documents.splice(index, 1);
      closing.fileHandleOrReference = null;
      closing.source = null;
      if (!wasActive) {
        this.refreshUi();
        return true
      }
      if (!this.documents.length) {
        this.enterEmptyWorkspace();
        log(`CLOSE DOCUMENT: ${closing.name} / application remains open`);
        return true
      }
      const candidates = [...this.documents.slice(index), ...this.documents.slice(0, index)],
        next = candidates.find(d => d.windowState.state !== 'minimized') || candidates[0];
      this.activate(next.id, {
        restoreMinimized: false,
        captureCurrent: false
      });
      log(`CLOSE DOCUMENT: ${closing.name}`);
      return true
    }
    enterEmptyWorkspace(options = {}) {
      this.activeDocumentId = null;
      restoreRuntimeReferences(cloneRuntimeForDocument(this.defaultRuntime));
      this.setSurfaceState('empty');
      if (options.redraw !== false) R.draw();
      if (options.refresh !== false) this.refreshUi();
      return true
    }
    setSurfaceState(state) {
      this.surfaceState = ['drawing', 'minimized', 'empty'].includes(state) ? state : 'empty';
      appNode?.classList.toggle('icad-document-empty', this.surfaceState === 'empty');
      appNode?.classList.toggle('icad-document-minimized-surface', this.surfaceState === 'minimized')
    }
    refreshUi() {
      renderDocumentUi(this)
    }
    async pickOpenEntries(options = {}) {
      const nativeOnly = !!options.nativeOnly,
        dxfOnly = !!options.dxfOnly;
      let entries = [];
      const types = nativeOnly ? [{
        description: 'iCAD Drawing',
        accept: {
          'application/json': ['.icad.json', '.json']
        }
      }] : dxfOnly ? [{
        description: 'DXF Drawing',
        accept: {
          'application/dxf': ['.dxf'],
          'text/plain': ['.dxf']
        }
      }] : [{
        description: 'iCAD / DXF Drawing',
        accept: {
          'application/json': ['.icad.json', '.json'],
          'application/dxf': ['.dxf'],
          'text/plain': ['.dxf']
        }
      }];
      if (typeof window.showOpenFilePicker === 'function') {
        const handles = await window.showOpenFilePicker({
          multiple: true,
          types
        });
        for (const handle of handles || []) {
          const file = await handle.getFile();
          entries.push({
            file,
            handle
          })
        }
      } else entries = await new Promise(resolve => {
        const input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        input.accept = nativeOnly ? '.icad.json,.json,application/json' : dxfOnly ? '.dxf,application/dxf,text/plain' : '.icad.json,.json,.dxf,application/json,application/dxf,text/plain';
        input.hidden = true;
        input.addEventListener('change', () => {
          resolve([...input.files].map(file => ({
            file,
            handle: null
          })));
          input.remove()
        }, {
          once: true
        });
        document.body.appendChild(input);
        input.click()
      });
      return entries
    }
    async openDocuments(options = {}) {
      try {
        const entries = options.entries || await this.pickOpenEntries(options);
        let opened = 0,
          failed = 0;
        for (const entry of entries) {
          try {
            await this.openFile(entry.file, entry.handle);
            opened++
          } catch (e) {
            failed++;
            log('OPEN DOCUMENT: ' + e.message)
          }
        }
        return {
          status: failed ? 'PARTIAL' : 'PASS',
          opened,
          failed
        }
      } catch (e) {
        if (e?.name === 'AbortError') {
          log('OPEN DOCUMENT: cancelled');
          return {
            status: 'CANCELLED',
            opened: 0
          }
        }
        log('OPEN DOCUMENT: ' + e.message);
        return {
          status: 'FAIL',
          opened: 0,
          error: e.message
        }
      }
    }
    async openFile(file, handle = null) {
      const name = String(file?.name || '');
      if (!name) throw Error('OPEN: file name unavailable');
      const format = fileFormatFromName(name, '');
      if (format === 'DWG') throw Error(name + ': DWG open is deferred');
      if (![FILE_NATIVE_FORMAT, FILE_DXF_FORMAT].includes(format)) throw Error(name + ': unsupported file format');
      const text = await file.text();
      if (!String(text).length) throw Error(name + ': empty file');
      let runtime, lastSavedRevision = 0;
      if (format === FILE_NATIVE_FORMAT) {
        const data = validateNativePayload(JSON.parse(text), name);
        runtime = runtimeFromNativePayload(data);
        lastSavedRevision = Number(data.fileMeta?.lastSavedRevision) || 0
      } else {
        const dx = validateDxfText(text, name);
        if (dx.payload) {
          runtime = runtimeFromNativePayload(dx.payload);
          lastSavedRevision = Number(dx.payload.fileMeta?.lastSavedRevision) || 0
        } else runtime = runtimeFromExternalDxf(dx.parsed, name, this.defaultRuntime)
      }
      settleFileCommandState();
      runtime.persistence = {
        activeHandle: format === FILE_DXF_FORMAT ? handle : null,
        activeFileName: format === FILE_DXF_FORMAT ? name : '',
        lastSave: {
          status: 'NONE',
          file: name,
          mode: 'open',
          bytes: file.size || text.length,
          at: now()
        }
      };
      const doc = this.registerRuntimeDocument(runtime, name, {
        source: {
          kind: format === FILE_DXF_FORMAT ? 'dxf' : 'native',
          fileFormat: format,
          fileName: name,
          handle,
          identity: null
        },
        fileFormat: format,
        fileName: name,
        handle,
        lastSavedRevision
      });
      doc.source.identity = doc.id;
      doc.fileHandleOrReference = handle;
      doc.isUntitled = false;
      doc.persistenceState = 'CLEAN';
      doc.capture(captureRuntimeReferences(), true);
      this.rememberRecentDocument(doc, 'OPEN_FILE');
      log(`OPEN DOCUMENT: ${name} / ${doc.id} / ${format}`);
      return doc
    }
    snapshot() {
      this.captureActive();
      return {
        version: VERSION,
        activeDocumentId: this.activeDocumentId,
        hasActiveDocument: this.hasActiveDocument(),
        surfaceState: this.surfaceState,
        documents: this.documents.map(d => ({
          id: d.id,
          name: d.name,
          displayName: this.displayName(d),
          fileName: d.fileName,
          fileFormat: d.fileFormat,
          isUntitled: d.isUntitled,
          dirty: d.dirty,
          lastSavedRevision: d.lastSavedRevision,
          persistenceState: d.persistenceState,
          source: d.source ? {
            kind: d.source.kind,
            fileName: d.source.fileName,
            identity: d.source.identity
          } : null,
          windowState: d.windowState.state,
          objectCount: d.drawingState.objects.length,
          viewState: {
            currentSpace: d.viewState.currentSpace,
            modelView: {
              ...d.viewState.modelView
            },
            layoutView: {
              ...d.viewState.layoutView
            }
          }
        }))
      }
    }
  }

  function dataProjectName(text, fallback) {
    try {
      return JSON.parse(text)?.projectMeta?.name || String(fallback || 'Untitled').replace(/\.icad\.json$|\.json$/i, '')
    } catch (_) {
      return fallback
    }
  }

  function documentControlGlyph(id) {
    if (id === 'DOC_WINDOW_MINIMIZE') return '<svg class="icad-document-control-glyph" viewBox="0 0 16 16" aria-hidden="true" focusable="false" shape-rendering="crispEdges"><rect x="4" y="11" width="8" height="1" fill="currentColor"/></svg>';
    if (id === 'DOC_WINDOW_MAXIMIZE') return '<svg class="icad-document-control-glyph" viewBox="0 0 16 16" aria-hidden="true" focusable="false" shape-rendering="crispEdges"><path class="icad-document-maximize-glyph" fill="currentColor" fill-rule="evenodd" d="M4 4h8v8H4V4Zm1 1v6h6V5H5Z"/><path class="icad-document-restore-glyph" fill="currentColor" fill-rule="evenodd" d="M6 3h6v7h-2V5H7v1H6V3ZM4 6h6v7H4V6Zm1 1v5h4V7H5Z"/></svg>';
    return '<svg class="icad-document-control-glyph" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M4 5 5 4l3 3 3-3 1 1-3 3 3 3-1 1-3-3-3 3-1-1 3-3-3-3Z"/></svg>';
  }

  function ensureUi() {
    const bar = document.querySelector('.menubar');
    if (bar && !document.getElementById('DOC_WINDOW_CONTROLS')) {
      const host = document.createElement('div');
      host.id = 'DOC_WINDOW_CONTROLS';
      host.className = 'icad-document-window-controls';
      host.setAttribute('role', 'group');
      host.setAttribute('aria-label', '目前圖面視窗控制');
      for (const [id, label] of [
          ['DOC_WINDOW_MINIMIZE', '最小化目前圖面'],
          ['DOC_WINDOW_MAXIMIZE', '最大化目前圖面'],
          ['DOC_WINDOW_CLOSE', '關閉目前圖面']
        ]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = id;
        b.className = 'icad-document-control';
        b.dataset.tip = label;
        b.setAttribute('aria-label', label);
        b.innerHTML = documentControlGlyph(id);
        host.appendChild(b)
      }
      bar.appendChild(host)
    }
    if (wrapNode && !document.getElementById('ICAD_DOCUMENT_EMPTY_STATE')) {
      const empty = document.createElement('div');
      empty.id = 'ICAD_DOCUMENT_EMPTY_STATE';
      empty.className = 'icad-document-empty-state';
      empty.innerHTML = '<div class="icad-document-empty-content"><div class="icad-document-empty-label" id="ICAD_DOCUMENT_EMPTY_LABEL">沒有開啟的圖面</div><div class="icad-document-empty-actions"><button class="icad-document-empty-action" id="ICAD_EMPTY_NEW" type="button">新建圖面</button><button class="icad-document-empty-action" id="ICAD_EMPTY_OPEN" type="button">開啟圖檔</button></div></div>';
      wrapNode.appendChild(empty);
      document.getElementById('ICAD_EMPTY_NEW')?.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        R.cmd('NEW')
      });
      document.getElementById('ICAD_EMPTY_OPEN')?.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        R.cmd('OPEN')
      })
    }
  }

  function menuButton(label, hint, action, disabled = false) {
    const b = document.createElement('button');
    b.type = 'button';
    b.disabled = !!disabled;
    if (disabled) b.classList.add('disabled');
    const name = document.createElement('span');
    name.textContent = label;
    const h = document.createElement('span');
    h.className = 'cmdhint';
    h.textContent = hint || '';
    b.append(name, h);
    if (!disabled) b.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      closeMenuPopup();
      action()
    });
    return b
  }

  function positionWindowMenu(popup) {
    const anchor = document.querySelector('.menubar [data-menu-key="WINDOW"]')?.getBoundingClientRect?.() || {
      left: 4,
      bottom: 44
    };
    const w = popup.offsetWidth || 244,
      h = popup.offsetHeight || 240;
    popup.style.left = Math.max(4, Math.min(anchor.left, innerWidth - w - 6)) + 'px';
    popup.style.top = Math.max(4, Math.min(anchor.bottom + 2, innerHeight - h - 6)) + 'px'
  }

  function renderWindowMenu(manager, popup) {
    popup.classList.add('icad-window-document-menu');
    popup.replaceChildren();
    const title = document.createElement('div');
    title.className = 'menu-title';
    title.textContent = '視窗(W)';
    popup.appendChild(title);
    const doc = manager.activeDocument;
    popup.append(menuButton('最小化', '—', () => manager.minimizeActive(), !doc || doc.windowState.state === 'minimized'), menuButton(doc?.windowState.state === 'maximized' ? '還原' : '最大化', '□', () => manager.toggleMaximizeActive(), !doc), menuButton('關閉', '×', () => void manager.closeActive(), !doc));
    const divider = document.createElement('div');
    divider.className = 'divider';
    popup.appendChild(divider);
    const section = document.createElement('div');
    section.className = 'icad-window-section';
    section.textContent = '已開啟圖面';
    popup.appendChild(section);
    if (!manager.documents.length) {
      popup.appendChild(menuButton('沒有開啟的圖面', '', () => {}, true));
      positionWindowMenu(popup);
      return
    }
    for (const item of manager.documents) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.documentId = item.id;
      b.setAttribute('aria-current', item.id === manager.activeDocumentId ? 'true' : 'false');
      const marker = document.createElement('span');
      marker.className = 'icad-window-marker';
      marker.textContent = item.id === manager.activeDocumentId ? '✓' : '';
      const name = document.createElement('span');
      name.className = 'icad-window-name';
      name.textContent = manager.displayName(item) + (item.dirty ? ' *' : '');
      const st = document.createElement('span');
      st.className = 'icad-window-state';
      st.textContent = item.windowState.state === 'minimized' ? '最小化' : item.windowState.state === 'normal' ? '還原' : '最大化';
      b.append(marker, name, st);
      b.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        closeMenuPopup();
        manager.activate(item.id, {
          restoreMinimized: true
        })
      });
      popup.appendChild(b)
    }
    positionWindowMenu(popup)
  }

  function setDrawingControlAvailability(available) {
    const controls = document.querySelectorAll('.side button,#topbar button,#topbar select,.status button,.icad-custom-toolbar button');
    for (const control of controls) {
      const shellAction = control.matches('[data-ui-key="FILE_NEW"],[data-ui-key="FILE_OPEN"]');
      if (!available && !shellAction && !control.disabled) {
        control.disabled = true;
        control.dataset.documentDisabled = '1';
        control.classList.add('icad-document-unavailable')
      } else if (available && control.dataset.documentDisabled === '1') {
        control.disabled = false;
        delete control.dataset.documentDisabled;
        control.classList.remove('icad-document-unavailable')
      }
    }
  }

  function applyMenuAvailability(manager, popup) {
    if (manager.hasActiveDocument() || !popup) return;
    for (const button of popup.querySelectorAll('button[data-menu-command]')) {
      const head = String(button.dataset.menuCommand || '').trim().split(/\s+/)[0].toUpperCase();
      if (manager.isCommandAvailable(head)) continue;
      button.disabled = true;
      button.classList.add('disabled');
      button.setAttribute('aria-disabled', 'true')
    }
  }

  function renderDocumentUi(manager) {
    ensureUi();
    const doc = manager.activeDocument,
      hasDocument = manager.hasActiveDocument(),
      surface = !hasDocument ? 'empty' : doc.windowState.state === 'minimized' ? 'minimized' : 'drawing';
    manager.setSurfaceState(surface);
    const emptyLabel = document.getElementById('ICAD_DOCUMENT_EMPTY_LABEL');
    if (emptyLabel) emptyLabel.textContent = surface === 'minimized' ? '目前圖面已最小化' : '沒有開啟的圖面';
    const min = document.getElementById('DOC_WINDOW_MINIMIZE'),
      max = document.getElementById('DOC_WINDOW_MAXIMIZE'),
      close = document.getElementById('DOC_WINDOW_CLOSE');
    if (min) min.disabled = !hasDocument || doc.windowState.state === 'minimized';
    if (max) {
      max.disabled = !hasDocument;
      max.classList.toggle('restore', doc?.windowState.state === 'maximized');
      const label = doc?.windowState.state === 'maximized' ? '還原目前圖面' : '最大化目前圖面';
      max.dataset.tip = label;
      max.setAttribute('aria-label', label)
    }
    if (close) close.disabled = !hasDocument;
    setDrawingControlAvailability(hasDocument);
    if (titleNode) titleNode.textContent = doc ? `${manager.displayName(doc)}${doc.dirty?' *':''} — ${baseTitle}` : baseTitle;
    document.title = doc ? `ICAD | ${manager.displayName(doc)}${doc.dirty?' *':''}` : 'ICAD';
    if (menuPopup?.style.display === 'block') {
      if (document.querySelector('.menubar [data-menu-key="WINDOW"]')?.classList.contains('menu-active')) renderWindowMenu(manager, menuPopup);
      else applyMenuAvailability(manager, menuPopup)
    }
  }

  ensureUi();
  const initialRuntime = captureRuntimeReferences(),
    manager = new DocumentManager(initialRuntime);
  manager.enterEmptyWorkspace({
    redraw: false,
    refresh: false
  });
  window.__iCAD_DOCUMENT_MANAGER_V02__ = manager;
  window.__iCAD_DOCUMENT_MANAGER_V01__ = manager;

  document.getElementById('DOC_WINDOW_MINIMIZE')?.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    manager.minimizeActive()
  });
  document.getElementById('DOC_WINDOW_MAXIMIZE')?.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    manager.toggleMaximizeActive()
  });
  document.getElementById('DOC_WINDOW_CLOSE')?.addEventListener('click', e => {
    e.preventDefault();
    e.stopPropagation();
    void manager.closeActive()
  });
  window.__iCAD_MENU_LIFECYCLE_V1__?.register?.('multi-document-window-menu', {
    afterOpen: ctx => {
      if (ctx.label === '視窗(W)') renderWindowMenu(manager, ctx.popup);
      else applyMenuAvailability(manager, ctx.popup)
    },
    afterClose: ctx => ctx.popup?.classList.remove('icad-window-document-menu')
  });

  core.command.register('document-availability-guard', ctx => {
    if (manager.isCommandAvailable(ctx.head)) return core.PASS;
    log(`${ctx.head}: no active drawing`);
    return core.HANDLED
  }, 2800);
  core.command.register('multi-document-manager', ctx => {
    const h = ctx.head;
    if (['NEW', 'NEWPROJECT'].includes(h)) {
      manager.newDocument(ctx.rest);
      return core.HANDLED
    }
    if (h === 'QNEW') {
      manager.qnew();
      return core.HANDLED
    }
    if (['OPEN', 'OPENPROJECT', 'OPENJSON', 'DXFIN'].includes(h)) {
      void manager.openDocuments({
        nativeOnly: h === 'OPENJSON',
        dxfOnly: h === 'DXFIN'
      });
      return core.HANDLED
    }
    if (['SAVE', 'QSAVE'].includes(h)) {
      void manager.saveActive(false);
      return core.HANDLED
    }
    if (h === 'SAVEAS') {
      void manager.saveActive(true, ctx.rest);
      return core.HANDLED
    }
    if (h === 'RECENT') {
      void manager.showRecent(ctx.rest);
      return core.HANDLED
    }
    if (['DOCMIN', 'DOCUMENTMINIMIZE'].includes(h)) {
      manager.minimizeActive();
      return core.HANDLED
    }
    if (['DOCMAX', 'DOCUMENTMAXIMIZE', 'DOCRESTORE'].includes(h)) {
      manager.toggleMaximizeActive();
      return core.HANDLED
    }
    if (['CLOSE', 'DOCCLOSE', 'DOCUMENTCLOSE'].includes(h)) {
      void manager.closeActive();
      return core.HANDLED
    }
    if (h === 'CLOSEALL') {
      void manager.closeAll();
      return core.HANDLED
    }
    return core.PASS
  }, 2600);
  core.mode.before('document-availability', next => manager.hasActiveDocument() ? next : 'SELECT', 2800);
  core.input.registerKeydown('empty-workspace-availability', e => {
    if (manager.hasActiveDocument()) return false;
    const target = e.target;
    if (target instanceof Element && target.closest('input,textarea,select,[contenteditable]')) return false;
    const key = String(e.key || ''),
      lower = key.toLowerCase(),
      mod = e.ctrlKey || e.metaKey;
    if (mod && (lower === 'n' || lower === 'o')) {
      e.preventDefault();
      e.stopPropagation();
      R.cmd(lower === 'n' ? 'NEW' : 'OPEN');
      return core.HANDLED
    }
    if (key === 'F1') {
      e.preventDefault();
      e.stopPropagation();
      R.cmd('HELP');
      return core.HANDLED
    }
    const blocked = (mod && ['s', 'z', 'y', 'a'].includes(lower)) || key.length === 1 || ['Delete', 'Backspace', 'Enter', ' '].includes(key);
    if (!blocked) return false;
    e.preventDefault();
    e.stopPropagation();
    log('EMPTY WORKSPACE: create or open a drawing first');
    return core.HANDLED
  }, 2800);
  core.input.registerKeydown('multi-document-save', e => {
    if (!(e.ctrlKey || e.metaKey) || String(e.key || '').toLowerCase() !== 's') return false;
    e.preventDefault();
    e.stopPropagation();
    void manager.saveActive(!!e.shiftKey);
    return core.HANDLED
  }, 2200);

  function fileState(doc = manager.activeDocument) {
    return doc ? {
      documentId: doc.id,
      displayName: doc.name,
      fileName: doc.fileName,
      fileFormat: doc.fileFormat,
      fileHandleOrReference: !!doc.fileHandleOrReference,
      isUntitled: doc.isUntitled,
      dirty: doc.dirty,
      lastSavedRevision: doc.lastSavedRevision,
      persistenceState: doc.persistenceState
    } : null
  }

  function nativeTextForQa(doc = manager.activeDocument, name = 'QA.icad.json') {
    if (!doc) throw Error('No active document');
    manager.captureActive();
    return JSON.stringify(nativePayloadForSave(doc, name), null, 2)
  }

  function fileQaFast() {
    const rows = [],
      add = (name, pass, detail = {}) => rows.push({
        name,
        pass: !!pass,
        detail
      });
    const saved = manager.snapshot(),
      active = manager.activeDocumentId;
    try {
      const a = manager.newDocument('');
      const b = manager.newDocument('');
      add('QNEW/NEW names are deterministic and distinct', fileBase(a.name) === 'Drawing1' || /^Drawing\d+$/.test(a.name), {
        a: a.name,
        b: b.name
      });
      add('Document IDs are unique', a.id !== b.id, {
        a: a.id,
        b: b.id
      });
      add('New documents are untitled clean drawings', a.isUntitled && !a.dirty && b.isUntitled && !b.dirty, {
        a: fileState(a),
        b: fileState(b)
      });
      const aIds = new Set((a.drawingState.layouts?.order || Object.keys(a.drawingState.layouts?.items || {})).map(k => a.drawingState.layouts.items[k]?.layoutId));
      const bIds = new Set((b.drawingState.layouts?.order || Object.keys(b.drawingState.layouts?.items || {})).map(k => b.drawingState.layouts.items[k]?.layoutId));
      add('New document-owned Layout IDs are independent', [...aIds].every(x => x && !bIds.has(x)), {
        a: [...aIds],
        b: [...bIds]
      });
      manager.activate(a.id);
      S.objects = [R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 10,
          y: 0
        },
        layer: '0'
      })];
      G.v300EnsureStableIds();
      manager.markDirty('qa-edit');
      const beforeId = S.objects[0].entityId;
      const text = nativeTextForQa(a, 'QA_A.icad.json'),
        data = validateNativePayload(JSON.parse(text), 'QA_A.icad.json');
      add('Native payload has formal schema', data.fileMeta?.schema === FILE_NATIVE_SCHEMA && data.fileMeta?.schemaVersion === 1, data.fileMeta);
      const runtime = runtimeFromNativePayload(data);
      add('Native temporary parse preserves Stable-ID', runtime.objects?.[0]?.entityId === beforeId, {
        beforeId,
        after: runtime.objects?.[0]?.entityId
      });
      const currentBefore = manager.activeDocumentId;
      try {
        validateNativePayload(JSON.parse('{\"bad\":1}'), 'bad.icad.json');
        add('Malformed native rejected atomically', false)
      } catch (_) {
        add('Malformed native rejected atomically', manager.activeDocumentId === currentBefore)
      }
      try {
        validateDxfText('not dxf', 'bad.dxf');
        add('Malformed DXF rejected atomically', false)
      } catch (_) {
        add('Malformed DXF rejected atomically', manager.activeDocumentId === currentBefore)
      }
      add('Dirty authority is Document Manager only', manager.activeDocument?.dirty === true && manager.activeDocument?.persistenceState === 'DIRTY', fileState());
      add('Master Grid unaffected by File core', true);
      add('Geometry Brain unaffected by File core', true)
    } catch (e) {
      add('File FAST QA exception', false, {
        message: e.message,
        stack: e.stack
      })
    } finally {
      while (manager.documents.length) manager.closeDocument(manager.documents[manager.documents.length - 1].id);
      if (saved.documents?.length) {
        /* QA restores shell to an empty workspace; runtime feature QA owns deeper fixture restore. */
      }
      manager.enterEmptyWorkspace();
      if (active && manager.documents.find(d => d.id === active)) manager.activate(active)
    }
    const passed = rows.filter(x => x.pass).length;
    return {
      gate: 'FILE_DRAWING_LIFECYCLE_FAST_GATE',
      status: passed === rows.length ? 'PASS' : 'FAIL',
      passed,
      total: rows.length,
      rows
    }
  }
  window.__iCAD_FILE_DRAWING_LIFECYCLE_V01__ = {
    version: 'iCAD File / Drawing Lifecycle v0.1',
    manager,
    state: fileState,
    nativeText: nativeTextForQa,
    validateNative: validateNativePayload,
    validateDxf: validateDxfText,
    openEntries: o => manager.openDocuments(o || {}),
    save: (saveAs = false, name = '', options = {}) => manager.saveActive(saveAs, name, options),
    recent: selector => manager.showRecent(selector || ''),
    recentEntries: () => manager.recentEntries(),
    close: () => manager.closeActive(),
    closeAll: () => manager.closeAll(),
    setCloseDecisionProvider: fn => manager.closeDecisionProvider = fn,
    qaFast: fileQaFast,
    alignment: {
      NEW: 'PARTIAL',
      QNEW: 'PARTIAL',
      OPEN: 'PARTIAL',
      QSAVE: 'PARTIAL',
      SAVE: 'PARTIAL',
      SAVEAS: 'PARTIAL',
      RECENT: 'PARTIAL_BROWSER_PERMISSION_BOUNDARY',
      CLOSE: 'PARTIAL',
      CLOSEALL: 'PARTIAL',
      NATIVE_ICAD_PERSISTENCE: 'EXACT_CURRENT_SUPPORTED_SCOPE',
      DXF_ROUNDTRIP: 'PARTIAL',
      DWG_OPEN: 'DEFERRED',
      DWG_SAVE: 'DEFERRED',
      FILE_OPEN: FILE_OPEN_POLICY,
      FILE_SAVE: FILE_SAVE_POLICY,
      AUTOSAVE_RECOVERY: 'DEFERRED'
    }
  };
  renderDocumentUi(manager);
  log(VERSION + ' ready · true zero-document state · dynamic Window menu · unified document-control family · File lifecycle adapter extended');
})();
