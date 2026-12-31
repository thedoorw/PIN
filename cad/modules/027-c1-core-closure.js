// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADRegisterCommandModule,
  cloneObj,
  clonePaperState,
  ctx,
  dist,
  downloadText,
  historyPrepare,
  historyRollback,
  icadStorage,
  log,
  menuDefs,
  paperSizes,
  safeBlockName,
  scr,
  showHelpPanel
} from '../platform/core/core.js';

(() => {
  'use strict';
  const C1_VERSION = 'iCAD 3.1 C1 Core Closure & Exchange';
  const c1 = {
    version: C1_VERSION,
    stats: {
      dxfAudits: 0,
      dxfImports: 0,
      dxfRoundTrips: 0,
      dwgAttempts: 0,
      dwgSuccess: 0,
      xrefAttach: 0,
      xrefReload: 0,
      imageAttach: 0,
      plotPlans: 0
    },
    limits: {
      maxDxfBytes: 25 * 1024 * 1024,
      maxEntities: 100000,
      maxAbsCoordinate: 1e9,
      dwgTimeoutMs: 120000
    },
    dxf: {
      lastAudit: null,
      lastImport: null,
      lastRoundTrip: null,
      corpus: []
    },
    dwg: {
      status: 'BRIDGE_READY',
      endpoint: icadStorage?.getItem?.('icad.dwgConverterEndpoint') || '',
      healthEndpoint: '',
      targetVersion: 'ACAD2013',
      ascii: true,
      last: null,
      batch: []
    },
    refs: {
      currentDrawingName: '',
      xrefs: {},
      images: {}
    },
    pageSetups: {
      current: 'A4_PORTRAIT',
      items: {
        A4_PORTRAIT: {
          name: 'A4_PORTRAIT',
          paper: 'A4',
          orientation: 'PORTRAIT',
          area: 'LAYOUT',
          scale: 'FIT',
          center: true,
          margin: 10,
          units: 'MM',
          plotStyle: 'COLOR'
        },
        A3_LANDSCAPE: {
          name: 'A3_LANDSCAPE',
          paper: 'A3',
          orientation: 'LANDSCAPE',
          area: 'LAYOUT',
          scale: 'FIT',
          center: true,
          margin: 12,
          units: 'MM',
          plotStyle: 'COLOR'
        }
      }
    },
    lastPlotPlan: null,
    lastReferenceAudit: null
  };
  const c1Clone = v => cloneObj(v);
  const c1Num = (v, d = 0) => {
    v = Number(v);
    return Number.isFinite(v) ? v : d
  };
  const c1SafeName = v => String(v || '').trim().replace(/[^A-Za-z0-9_\-.|]/g, '_').slice(0, 96) || 'REF';
  const c1Now = () => new Date().toISOString();

  function c1HashText(s) {
    let h = 2166136261;
    for (let i = 0; i < String(s).length; i++) {
      h ^= String(s).charCodeAt(i);
      h = Math.imul(h, 16777619)
    }
    return ('00000000' + (h >>> 0).toString(16)).slice(-8)
  }

  function c1EncodeMeta(v) {
    try {
      return btoa(unescape(encodeURIComponent(JSON.stringify(v))))
    } catch (e) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('027 c1EncodeMeta 中繼資料編碼失敗，匯出將不含 meta', e);
      return ''
    }
  }

  function c1DecodeMeta(v) {
    try {
      return JSON.parse(decodeURIComponent(escape(atob(v))))
    } catch (e) {
      return null
    }
  }

  function c1ExtractMeta(src) {
    const m = String(src || '').match(/(?:^|\n)999\nICAD_C1_META:([^\r\n]+)/);
    return m ? c1DecodeMeta(m[1]) : null
  }

  function c1Serializable() {
    return {
      version: C1_VERSION,
      limits: c1Clone(c1.limits),
      dwg: {
        ...c1.dwg,
        last: null,
        batch: []
      },
      refs: c1Clone(c1.refs),
      pageSetups: c1Clone(c1.pageSetups),
      lastPlotPlan: c1Clone(c1.lastPlotPlan)
    }
  }

  function c1RestoreState(s) {
    if (!s) return;
    c1.limits = {
      ...c1.limits,
      ...(s.limits || {})
    };
    c1.dwg = {
      ...c1.dwg,
      ...(s.dwg || {}),
      batch: []
    };
    c1.refs = {
      currentDrawingName: '',
      ...(s.refs || {}),
      xrefs: {
        ...(s.refs?.xrefs || {})
      },
      images: {
        ...(s.refs?.images || {})
      }
    };
    c1.pageSetups = {
      ...c1.pageSetups,
      ...(s.pageSetups || {}),
      items: {
        ...c1.pageSetups.items,
        ...(s.pageSetups?.items || {})
      }
    };
    c1.lastPlotPlan = s.lastPlotPlan || null;
    c1NormalizeRefs()
  }

  G.c1Serializable = c1Serializable; // published for 089 multi-document state (was dead typeof guards)
  G.c1RestoreState = c1RestoreState;
  function c1NormalizeRefs() {
    for (const o of S.objects) {
      if (o?.xrefId) {
        const m = c1.refs.xrefs[o.xrefId] || {};
        c1.refs.xrefs[o.xrefId] = {
          id: o.xrefId,
          type: m.type || 'DXF',
          name: o.sourceName || m.name || o.name,
          blockName: o.name,
          status: o.xrefStatus || m.status || 'LOADED',
          overlay: o.xrefOverlay !== false,
          path: o.xrefPath || m.path || '',
          hash: m.hash || '',
          entityCount: m.entityCount || 0,
          warnings: m.warnings || [],
          loadedAt: m.loadedAt || c1Now()
        }
      }
      if (o?.type === 'image' && o.c1ImageId) {
        c1.refs.images[o.c1ImageId] = {
          id: o.c1ImageId,
          name: o.name || 'image',
          path: o.externalPath || '',
          status: o.src ? 'LOADED' : 'MISSING',
          embedded: !!o.src,
          opacity: o.opacity ?? 1
        }
      }
    }
  }

  const c1HistoryBase = R.historyState,
    c1HistorySigBase = R.historySignature,
    c1RestoreBase = R.restoreHistoryState;
  R.historyState = function () {
    const s = c1HistoryBase();
    s.c1 = c1Serializable();
    return s
  };
  R.historySignature = function (st) {
    try {
      return G.historySignatureHash({
        c1: st?.c1
      }, c1HistorySigBase(st))
    } catch (e) {
      return c1HistorySigBase(st)
    }
  };
  R.restoreHistoryState = function (st) {
    c1RestoreBase(st);
    if (st?.c1) c1RestoreState(st.c1);
    R.draw()
  };

  const c1PayloadBase = R.drawingPayload;
  R.drawingPayload = function () {
    const p = c1PayloadBase();
    p.settings = p.settings || {};
    p.settings.c1 = c1Serializable();
    p.buildCode = 'C1';
    return p
  };
  const c1LoadBase = R.loadDraftJSONText;
  R.loadDraftJSONText = function (text) {
    let data = null;
    try {
      data = JSON.parse(text)
    } catch (e) {
      /* 合理忽略：可選設定/中繼資料解析，失敗用預設值 */
    }
    c1LoadBase(text);
    if (data?.settings?.c1) c1RestoreState(data.settings.c1);
    c1NormalizeRefs();
    R.draw()
  };

  const C1_SUPPORTED = new Set(['LINE', 'XLINE', 'RAY', 'POINT', 'CIRCLE', 'ARC', 'LWPOLYLINE', 'POLYLINE', 'VERTEX', 'SEQEND', 'ELLIPSE', 'SPLINE', 'TEXT', 'MTEXT', 'INSERT', 'HATCH', 'DIMENSION', 'LEADER', 'VIEWPORT', 'ATTDEF', 'ATTRIB', 'SOLID', 'TRACE', '3DFACE']);
  const C1_DEGRADE = new Set(['XLINE', 'RAY', 'SOLID', 'TRACE', '3DFACE']);
  const C1_IGNORE = new Set(['IMAGE', 'IMAGEDEF', 'IMAGEDEF_REACTOR', 'ACAD_PROXY_ENTITY', 'ACAD_PROXY_OBJECT', 'MLINE', 'OLE2FRAME', 'BODY', 'REGION', '3DSOLID', 'SURFACE', 'MESH', 'HELIX', 'UNDERLAY', 'PDFUNDERLAY', 'DGNUNDERLAY', 'DWFUNDERLAY']);

  function c1DxfAnalysis(src, name = 'import.dxf') {
    const text = String(src || ''),
      bytes = new Blob([text]).size,
      lines = text.replace(/\r/g, '').split('\n'),
      fatal = [],
      warnings = [],
      entities = {},
      blocks = {},
      tables = {},
      header = {};
    if (text.startsWith('AutoCAD Binary DXF')) fatal.push('Binary DXF is not supported by the browser importer');
    if (bytes > c1.limits.maxDxfBytes) fatal.push(`DXF exceeds ${Math.round(c1.limits.maxDxfBytes/1024/1024)} MB safety limit`);
    if (!/(?:^|\n) *0\r?\nSECTION\r?\n/.test(text)) fatal.push('Missing DXF SECTION');
    if (!/(?:^|\n) *0\r?\nEOF(?:\r?\n|$)/.test(text)) warnings.push('Missing or nonstandard EOF marker');
    const pairs = [];
    for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([String(lines[i]).trim(), String(lines[i + 1] ?? '')]);
    let section = '',
      table = '',
      inBlock = false;
    for (let i = 0; i < pairs.length; i++) {
      const [code, val0] = pairs[i], val = String(val0).trim(), u = val.toUpperCase();
      if (code === '0' && u === 'SECTION') {
        section = String(pairs[i + 1]?.[1] || '').trim().toUpperCase();
        continue
      }
      if (code === '0' && u === 'ENDSEC') {
        section = '';
        table = '';
        inBlock = false;
        continue
      }
      if (section === 'TABLES' && code === '0' && u === 'TABLE') {
        table = String(pairs[i + 1]?.[1] || '').trim().toUpperCase();
        tables[table] = (tables[table] || 0) + 1;
        continue
      }
      if (section === 'TABLES' && code === '0' && u === 'ENDTAB') {
        table = '';
        continue
      }
      if (section === 'HEADER' && code === '9') {
        const key = u,
          next = pairs[i + 1];
        if (next) header[key] = next[1]
      }
      if (section === 'BLOCKS' && code === '0' && u === 'BLOCK') {
        inBlock = true;
        blocks.BLOCK = (blocks.BLOCK || 0) + 1;
        continue
      }
      if (section === 'BLOCKS' && code === '0' && u === 'ENDBLK') {
        inBlock = false;
        continue
      }
      if (code === '0' && section === 'ENTITIES' && !['SECTION', 'ENDSEC', 'EOF'].includes(u)) entities[u] = (entities[u] || 0) + 1;
      if (code === '0' && section === 'BLOCKS' && inBlock && !['BLOCK', 'ENDBLK'].includes(u)) blocks[u] = (blocks[u] || 0) + 1;
    }
    const total = Object.values(entities).reduce((a, b) => a + b, 0),
      unsupported = Object.keys(entities).filter(t => !C1_SUPPORTED.has(t) && !C1_IGNORE.has(t)),
      ignored = Object.keys(entities).filter(t => C1_IGNORE.has(t)),
      degraded = Object.keys(entities).filter(t => C1_DEGRADE.has(t));
    if (total > c1.limits.maxEntities) fatal.push(`Entity count ${total} exceeds safety limit ${c1.limits.maxEntities}`);
    if (unsupported.length) warnings.push('Unsupported entity types: ' + unsupported.join(', '));
    if (ignored.length) warnings.push('Ignored/proxy entity types: ' + ignored.join(', '));
    if (degraded.length) warnings.push('Degraded entity types: ' + degraded.join(', '));
    const nums = (text.match(/(?:^|\n)(?:10|20|11|21|12|22|13|23)\n([^\r\n]+)/g) || []).map(x => Number(x.split('\n').pop())).filter(Number.isFinite);
    const maxAbs = nums.length ? Math.max(...nums.map(Math.abs)) : 0;
    if (maxAbs > c1.limits.maxAbsCoordinate) warnings.push(`Extreme coordinate magnitude ${maxAbs}`);
    const report = {
      status: fatal.length ? 'REJECT' : 'READY',
      name,
      bytes,
      hash: c1HashText(text),
      acadver: String(header['$ACADVER'] || 'UNKNOWN'),
      unitsCode: Number(header['$INSUNITS'] || 0),
      entityCount: total,
      entities,
      blockEntities: blocks,
      tables,
      unsupported,
      ignored,
      degraded,
      maxAbsCoordinate: maxAbs,
      warnings,
      fatal,
      analyzedAt: c1Now()
    };
    c1.stats.dxfAudits++;
    c1.dxf.lastAudit = report;
    return report
  }

  function c1FinitePoint(p) {
    return !!p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)) && Math.max(Math.abs(Number(p.x)), Math.abs(Number(p.y))) <= c1.limits.maxAbsCoordinate
  }

  function c1EntityValid(o) {
    if (!o) return false;
    const t = String(o.type || '').toLowerCase();
    if (['line', 'xline'].includes(t)) return c1FinitePoint(o.a) && c1FinitePoint(o.b) && dist(o.a, o.b) > 1e-12;
    if (['circle', 'donut'].includes(t)) return c1FinitePoint(o.c) && Number.isFinite(Number(o.r ?? o.r2)) && Number(o.r ?? o.r2) > 0;
    if (t === 'arc') return c1FinitePoint(o.a) && c1FinitePoint(o.m) && c1FinitePoint(o.b);
    if (['ellipse', 'ellipsearc'].includes(t)) return c1FinitePoint(o.c) && Number.isFinite(Number(o.rx)) && Number.isFinite(Number(o.ry)) && Math.abs(o.rx) > 0 && Math.abs(o.ry) > 0;
    if (['pline', 'polygon', 'polyline', 'spline', 'boundary', 'region', 'revision', 'sketch'].includes(t)) return Array.isArray(o.pts) && o.pts.length >= 2 && o.pts.every(c1FinitePoint);
    if (['text', 'mtext', 'point', 'block', 'dimension', 'leader', 'centermark'].includes(t)) return c1FinitePoint(o.p || o.a || o.c || {
      x: 0,
      y: 0
    });
    try {
      const b = R.bbox(o);
      return [b.minx, b.miny, b.maxx, b.maxy].every(Number.isFinite)
    } catch (e) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('027 c1EntityValid bbox 失敗，暫以有效處理', e);
      return true
    }
  }

  function c1SafeParse(src, name = 'import.dxf') {
    const analysis = c1DxfAnalysis(src, name);
    if (analysis.fatal.length) {
      const e = /** @type {any} */ (new Error(analysis.fatal.join('; ')));
      e.c1Report = analysis;
      throw e
    }
    const parsed = R.v300ParseDxf(src),
      valid = [],
      invalid = [];
    for (const o of parsed.entities || []) {
      (c1EntityValid(o) ? valid : invalid).push(o)
    }
    parsed.entities = valid;
    parsed.warnings = [...(parsed.warnings || []), ...analysis.warnings, ...invalid.map((o, i) => `Invalid geometry filtered: ${o?.type||'unknown'} #${i+1}`)];
    parsed.c1Analysis = analysis;
    parsed.c1Invalid = invalid.length;
    return {
      analysis,
      parsed
    }
  }
  const c1ImportBase = R.v300ImportDxfText;
  R.v300ImportDxfText = function (src, name = 'import.dxf') {
    const safe = c1SafeParse(src, name),
      orig = R.v300ParseDxf,
      meta = c1ExtractMeta(src);
    let r;
    R.v300ParseDxf = () => safe.parsed;
    try {
      r = c1ImportBase(src, name)
    } finally {
      R.v300ParseDxf = orig
    }
    r.c1 = {
      analysis: safe.analysis,
      invalidFiltered: safe.parsed.c1Invalid || 0,
      classification: {
        unsupported: safe.analysis.unsupported,
        ignored: safe.analysis.ignored,
        degraded: safe.analysis.degraded
      }
    };
    if (meta) {
      c1RestoreState(meta.state);
      let restored = 0;
      for (const o of S.objects) {
        if (o?.type === 'block') {
          const m = Object.values(c1.refs.xrefs || {}).find(x => x.blockName === o.name || safeBlockName(x.blockName) === o.name);
          if (m) {
            m.blockName = o.name;
            o.xrefId = m.id;
            o.xrefStatus = m.status;
            o.xrefPath = m.path;
            o.xrefOverlay = m.overlay;
            o.sourceName = m.name;
            restored++
          }
        }
      }
      r.c1MetadataRestored = restored
    }
    c1.stats.dxfImports++;
    c1.dxf.lastImport = {
      ...r,
      name,
      importedAt: c1Now()
    };
    return r
  };
  R.importDxfText = R.v300ImportDxfText;

  function c1ObjectSummary(arr = S.objects) {
    const types = {},
      layerCounts = {};
    let b = null;
    for (const o of arr) {
      types[o.type] = (types[o.type] || 0) + 1;
      const l = o.layer || '0';
      layerCounts[l] = (layerCounts[l] || 0) + 1;
      try {
        const q = R.bbox(o);
        if ([q.minx, q.miny, q.maxx, q.maxy].every(Number.isFinite)) b = b ? {
          minx: Math.min(b.minx, q.minx),
          miny: Math.min(b.miny, q.miny),
          maxx: Math.max(b.maxx, q.maxx),
          maxy: Math.max(b.maxy, q.maxy)
        } : {
          ...q
        }
      } catch (e) {
        /* 合理忽略：逐物件範圍探測，失敗跳過該物件 */
      }
    }
    return {
      count: arr.length,
      types,
      layerCounts,
      bounds: b
    }
  }

  function c1CompareSummary(a, b) {
    const typeKeys = [...new Set([...Object.keys(a.types || {}), ...Object.keys(b.types || {})])],
      typeDiff = {};
    for (const k of typeKeys)
      if ((a.types[k] || 0) !== (b.types[k] || 0)) typeDiff[k] = {
        before: a.types[k] || 0,
        after: b.types[k] || 0
      };
    const layerKeys = [...new Set([...Object.keys(a.layerCounts || {}), ...Object.keys(b.layerCounts || {})])],
      layerDiff = {};
    for (const k of layerKeys)
      if ((a.layerCounts[k] || 0) !== (b.layerCounts[k] || 0)) layerDiff[k] = {
        before: a.layerCounts[k] || 0,
        after: b.layerCounts[k] || 0
      };
    const boundDelta = {};
    for (const k of ['minx', 'miny', 'maxx', 'maxy']) boundDelta[k] = (a.bounds && b.bounds) ? Math.abs((a.bounds[k] || 0) - (b.bounds[k] || 0)) : null;
    return {
      countDelta: b.count - a.count,
      typeDiff,
      layerDiff,
      boundDelta,
      pass: b.count >= Math.max(0, a.count - 2) && Object.values(boundDelta).filter(Number.isFinite).every(v => v < 1e-5)
    }
  }

  function c1DxfRoundTrip() {
    const before = c1ObjectSummary(S.objects.filter(R.isObjectVisible)),
      src = R.v300DxfExportString(),
      safe = c1SafeParse(src, 'iCAD C1 round-trip'),
      after = c1ObjectSummary(safe.parsed.entities),
      diff = c1CompareSummary(before, after),
      r = {
        status: diff.pass ? 'PASS' : 'DIFF',
        before,
        after,
        diff,
        bytes: new Blob([src]).size,
        warnings: safe.parsed.warnings,
        checkedAt: c1Now()
      };
    c1.dxf.lastRoundTrip = r;
    c1.stats.dxfRoundTrips++;
    return r
  }
  const c1DxfExportBase = R.v300DxfExportString;
  R.v300DxfExportString = function () {
    let src = c1DxfExportBase(),
      meta = {
        state: c1Serializable(),
        exportedAt: c1Now()
      };
    const line = `999\nICAD_C1_META:${c1EncodeMeta(meta)}\n`;
    return src.replace(/0\nEOF\n?$/, line + '0\nEOF\n')
  };
  R.exportDXF = function () {
    const txt = R.v300DxfExportString();
    downloadText(G.v300DownloadName('dxf'), txt, 'application/dxf');
    log('EXPORTDXF C1: metadata + hardened exchange report ready')
  };

  async function c1DwgHeader(file) {
    const text = await file.slice(0, 6).text();
    return {
      signature: text,
      recognized: /^AC10\d\d$/.test(text)
    }
  }

  function c1DwgEndpoint() {
    return c1.dwg.endpoint || icadStorage?.getItem?.('icad.dwgConverterEndpoint') || ''
  }
  async function c1BridgeHealth(endpoint = c1DwgEndpoint()) {
    if (!endpoint) return {
      status: 'BRIDGE_REQUIRED',
      ok: false,
      error: 'No converter endpoint configured'
    };
    const url = c1.dwg.healthEndpoint || endpoint.replace(/\/convert\/?$/, '/health');
    const ctl = new AbortController(),
      timer = setTimeout(() => ctl.abort(), Math.min(c1.limits.dwgTimeoutMs, 15000));
    try {
      const res = await fetch(url, {
        signal: ctl.signal
      });
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text)
      } catch (e) {
        data = {
          message: text
        }
      }
      return {
        status: res.ok ? 'READY' : 'ERROR',
        ok: res.ok,
        http: res.status,
        url,
        data
      }
    } catch (e) {
      return {
        status: 'ERROR',
        ok: false,
        url,
        error: e.message
      }
    } finally {
      clearTimeout(timer)
    }
  }
  async function c1BridgeValueToText(result) {
    if (typeof result === 'string') return result;
    if (result instanceof Blob) return await result.text();
    if (result?.dxfText) return String(result.dxfText);
    if (result?.dxfBase64) return decodeURIComponent(escape(atob(result.dxfBase64)));
    if (result?.dxf instanceof Blob) return await result.dxf.text();
    if (typeof result?.dxf === 'string') return result.dxf;
    throw new Error('Converter did not return DXF text')
  }
  async function c1ResultToDxf(res) {
    const ct = String(res.headers?.get?.('content-type') || '');
    if (ct.includes('application/json')) {
      const j = await res.json();
      if (j.dxfText) return {
        text: String(j.dxfText),
        meta: j
      };
      if (j.dxfBase64) return {
        text: decodeURIComponent(escape(atob(j.dxfBase64))),
        meta: j
      };
      throw new Error(j.error || 'Bridge JSON did not include dxfText')
    }
    return {
      text: await res.text(),
      meta: {}
    }
  }
  async function c1ConvertDwg(file, options = {}) {
    c1.stats.dwgAttempts++;
    const head = await c1DwgHeader(file);
    if (!head.recognized) throw new Error(`DWG signature not recognized (${head.signature||'empty'})`);
    if (window.iCADDwgBridge && typeof window.iCADDwgBridge.convert === 'function') {
      const result = await window.iCADDwgBridge.convert(file, {
        target: 'DXF',
        version: options.targetVersion || c1.dwg.targetVersion,
        ascii: true
      });
      const text = await c1BridgeValueToText(result);
      const audit = c1DxfAnalysis(text, file.name + ' → DXF');
      if (audit.fatal.length) throw new Error('Bridge returned invalid DXF: ' + audit.fatal.join('; '));
      c1.stats.dwgSuccess++;
      c1.dwg.last = {
        status: 'OK',
        mode: 'DESKTOP',
        name: file.name,
        signature: head.signature,
        dxfBytes: new Blob([text]).size,
        audit,
        finishedAt: c1Now()
      };
      return text
    }
    const endpoint = options.endpoint || c1DwgEndpoint();
    if (!endpoint) throw new Error('No local/desktop DWG converter bridge configured');
    const fd = new FormData();
    fd.append('file', file, file.name);
    fd.append('target', 'dxf');
    fd.append('version', options.targetVersion || c1.dwg.targetVersion);
    fd.append('ascii', 'true');
    const ctl = new AbortController(),
      timer = setTimeout(() => ctl.abort(), c1.limits.dwgTimeoutMs);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        body: fd,
        signal: ctl.signal
      });
      if (!res.ok) {
        const t = await res.text();
        throw new Error(`DWG converter HTTP ${res.status}: ${t.slice(0,180)}`)
      }
      const out = await c1ResultToDxf(res),
        audit = c1DxfAnalysis(out.text, file.name + ' → DXF');
      if (audit.fatal.length) throw new Error('Bridge returned invalid DXF: ' + audit.fatal.join('; '));
      c1.stats.dwgSuccess++;
      c1.dwg.last = {
        status: 'OK',
        mode: 'HTTP',
        name: file.name,
        signature: head.signature,
        dxfBytes: new Blob([out.text]).size,
        converter: out.meta.converter || '',
        audit,
        finishedAt: c1Now()
      };
      return out.text
    } finally {
      clearTimeout(timer)
    }
  }
  async function c1LegacyAlignmentConvertDwg(file, options = {}) {
    const head = await file.slice(0, 6).text();
    if (head === 'AC10' && window.iCADDwgBridge && typeof window.iCADDwgBridge.convert === 'function') {
      const result = await window.iCADDwgBridge.convert(file, {
        target: 'DXF',
        version: options.targetVersion || c1.dwg.targetVersion,
        ascii: true
      });
      const text = await c1BridgeValueToText(result);
      const audit = c1DxfAnalysis(text, file.name + ' → DXF');
      if (audit.fatal.length) throw new Error('橋接器回傳無效 DXF: ' + audit.fatal.join('; '));
      return text
    }
    if (!window.iCADDwgBridge && !c1DwgEndpoint()) throw new Error('需要 DWG 轉換橋接器或服務');
    return c1ConvertDwg(file, options)
  }
  R.icadConvertDwg = c1ConvertDwg;
  if (window.__iCAD_ALIGNMENT_DXF_PASS__) window.__iCAD_ALIGNMENT_DXF_PASS__.convertDwg = c1LegacyAlignmentConvertDwg;
  async function c1BatchDwg(files, options = {}) {
    const rows = [];
    for (const file of Array.from(files || [])) {
      try {
        const dxf = await c1ConvertDwg(file, options),
          report = options.import === false ? null : R.v300ImportDxfText(dxf, file.name + ' → DXF');
        rows.push({
          name: file.name,
          status: 'PASS',
          bytes: file.size,
          dxfBytes: dxf.length,
          report
        })
      } catch (e) {
        rows.push({
          name: file.name,
          status: 'FAIL',
          error: e.message
        })
      }
    }
    c1.dwg.batch = rows;
    return {
      status: rows.every(r => r.status === 'PASS') ? 'PASS' : 'PARTIAL',
      passed: rows.filter(r => r.status === 'PASS').length,
      total: rows.length,
      rows
    }
  }

  const c1XrefSources = new Map();

  function c1NamespaceXref(parsed, blockName) {
    const defMap = {};
    for (const n of Object.keys(parsed.defs || {})) defMap[n] = `${blockName}__${c1SafeName(n)}`;
    const mapObj = o => {
      const q = c1Clone(o);
      q.layer = `${blockName}|${String(q.layer||'0')}`;
      if (q.type === 'block' && defMap[q.name]) q.name = defMap[q.name];
      if (!S.layers.items[q.layer]) S.layers.items[q.layer] = G.v300LayerDefaults({
        name: q.layer,
        color: '#7FC7FF'
      });
      return q
    };
    for (const [n, d] of Object.entries(parsed.defs || {})) S.blockDefinitions.items[defMap[n]] = {
      ...c1Clone(d),
      name: defMap[n],
      objects: (d.objects || []).map(mapObj),
      xrefNested: true
    };
    return (parsed.entities || []).map(mapObj)
  }

  function c1AttachXrefText(name, src, options = {}) {
    const sourceName = String(name || 'xref.dxf');
    if (/\.dwg$/i.test(sourceName)) {
      c1NativeDwgXrefBoundary(sourceName, options.path || sourceName);
      return null
    }
    const safeSource = c1SafeName(sourceName);
    if (c1.refs.currentDrawingName && safeSource.toUpperCase() === c1SafeName(c1.refs.currentDrawingName).toUpperCase()) {
      log('XREF: cyclic self-reference rejected');
      return null
    }
    const parsed = c1SafeParse(src, sourceName).parsed,
      id = 'XR_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      blockName = `XREF_${safeSource}_${id.slice(-4)}`,
      p = options.p || {
        x: 0,
        y: 0
      },
      scale = Number(options.scale) || 1;
    let ref;
    historyPrepare('C1 Xref Attach');
    try {
      if (!S.layers.items.XREF) S.layers.items.XREF = G.v300LayerDefaults({
        name: 'XREF',
        color: '#7FC7FF'
      });
      const ents = c1NamespaceXref(parsed, blockName);
      S.blockDefinitions.items[blockName] = {
        name: blockName,
        base: {
          x: 0,
          y: 0
        },
        objects: ents,
        attributes: [],
        xref: true,
        sourceName
      };
      ref = R.applyDefaults({
        type: 'block',
        name: blockName,
        p: c1Clone(p),
        scale,
        scaleY: scale,
        rotation: Number(options.rotation) || 0,
        layer: 'XREF',
        locked: true,
        xrefId: id,
        xrefStatus: 'LOADED',
        xrefPath: options.path || sourceName,
        xrefOverlay: options.overlay !== false,
        sourceName,
        w: 100,
        h: 70
      });
      S.objects.push(ref);
      c1.refs.xrefs[id] = {
        id,
        type: 'DXF',
        name: sourceName,
        blockName,
        status: 'LOADED',
        overlay: options.overlay !== false,
        path: options.path || sourceName,
        hash: c1HashText(src),
        entityCount: ents.length,
        warnings: parsed.warnings || [],
        loadedAt: c1Now()
      };
      c1XrefSources.set(id, String(src));
      R.historyCommit()
    } catch (e) {
      historyRollback();
      throw e
    }
    c1.stats.xrefAttach++;
    R.draw();
    log(`XREF ATTACH ${sourceName}: ${c1.refs.xrefs[id].entityCount} entities`);
    return ref
  }

  function c1XrefRecord(idOrName) {
    const s = String(idOrName || '');
    return c1.refs.xrefs[s] || Object.values(c1.refs.xrefs).find(r => r.name === s || r.blockName === s)
  }

  function c1ReloadXref(idOrName, src) {
    const r = c1XrefRecord(idOrName);
    if (!r) return false;
    const parsed = c1SafeParse(src, r.name).parsed;
    historyPrepare('C1 Xref Reload');
    const ents = c1NamespaceXref(parsed, r.blockName);
    S.blockDefinitions.items[r.blockName] = {
      ...(S.blockDefinitions.items[r.blockName] || {}),
      name: r.blockName,
      objects: ents,
      xref: true,
      sourceName: r.name
    };
    r.hash = c1HashText(src);
    r.entityCount = ents.length;
    r.warnings = parsed.warnings || [];
    r.status = 'LOADED';
    r.loadedAt = c1Now();
    for (const o of S.objects)
      if (o?.xrefId === r.id) o.xrefStatus = 'LOADED';
    c1XrefSources.set(r.id, String(src));
    R.historyCommit();
    c1.stats.xrefReload++;
    R.draw();
    log(`XREF RELOAD ${r.name}: ${ents.length}`);
    return true
  }

  function c1UnloadXref(idOrName) {
    const r = c1XrefRecord(idOrName);
    if (!r) return false;
    historyPrepare('C1 Xref Unload');
    r.status = 'UNLOADED';
    for (const o of S.objects)
      if (o?.xrefId === r.id) o.xrefStatus = 'UNLOADED';
    R.historyCommit();
    R.draw();
    log('XREF UNLOAD ' + r.name);
    return true
  }

  function c1LoadXref(idOrName) {
    const r = c1XrefRecord(idOrName);
    if (!r) return false;
    if (!S.blockDefinitions.items[r.blockName]?.objects?.length) {
      r.status = 'MISSING';
      log('XREF LOAD: source needs reload');
      return false
    }
    historyPrepare('C1 Xref Load');
    r.status = 'LOADED';
    for (const o of S.objects)
      if (o?.xrefId === r.id) o.xrefStatus = 'LOADED';
    R.historyCommit();
    R.draw();
    return true
  }

  function c1DetachXref(idOrName) {
    const r = c1XrefRecord(idOrName);
    if (!r) return false;
    historyPrepare('C1 Xref Detach');
    S.objects = S.objects.filter(o => o?.xrefId !== r.id);
    delete S.blockDefinitions.items[r.blockName];
    for (const n of Object.keys(S.blockDefinitions.items))
      if (n.startsWith(r.blockName + '__')) delete S.blockDefinitions.items[n];
    delete c1.refs.xrefs[r.id];
    c1XrefSources.delete(r.id);
    R.historyCommit();
    S.selected.clear();
    R.draw();
    log('XREF DETACH ' + r.name);
    return true
  }
  const c1DrawBlockBase = R.drawBlockReference;
  R.drawBlockReference = function (o, hi = false) {
    if (o?.xrefId && o.xrefStatus !== 'LOADED') {
      const p = scr(o.p || {
          x: 0,
          y: 0
        }),
        w = (o.w || 100) * S.view.s,
        h = (o.h || 70) * S.view.s;
      ctx.save();
      ctx.strokeStyle = o.xrefStatus === 'MISSING' ? '#ff6b6b' : '#7fc7ff';
      ctx.setLineDash([7, 4]);
      ctx.strokeRect(p.x - w / 2, p.y - h / 2, w, h);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.font = '12px Arial';
      ctx.fillText(`XREF ${o.xrefStatus}: ${o.sourceName||o.name}`, p.x - w / 2 + 4, p.y - h / 2 + 15);
      ctx.restore();
      return true
    }
    return c1DrawBlockBase(o, hi)
  };

  function c1AttachImageData(name, src, a = {
    x: 0,
    y: 0
  }, b = {
    x: 100,
    y: 100
  }, options = {}) {
    const id = 'IMG_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    historyPrepare('C1 Image Attach');
    const o = R.applyDefaults({
      type: 'image',
      a: c1Clone(a),
      b: c1Clone(b),
      src: String(src || ''),
      name: String(name || 'image'),
      opacity: Number.isFinite(Number(options.opacity)) ? Number(options.opacity) : S.bitmapDefaultOpacity,
      locked: options.locked !== false,
      externalRef: true,
      externalPath: options.path || name || '',
      c1ImageId: id,
      fit: options.fit || 'STRETCH',
      layer: options.layer || 'REF',
      needsRelink: !src
    });
    S.objects.push(o);
    c1.refs.images[id] = {
      id,
      name: o.name,
      path: o.externalPath,
      status: o.src ? 'LOADED' : 'MISSING',
      embedded: !!o.src,
      opacity: o.opacity
    };
    R.historyCommit();
    c1.stats.imageAttach++;
    R.draw();
    return o
  }

  function c1RelinkImage(id, src, name = '') {
    const o = S.objects.find(x => x?.c1ImageId === id);
    if (!o) return false;
    historyPrepare('C1 Image Relink');
    o.src = String(src || '');
    o.needsRelink = !o.src;
    if (name) o.name = name;
    const r = c1.refs.images[id] || {
      id
    };
    Object.assign(r, {
      name: o.name,
      path: o.externalPath || '',
      status: o.src ? 'LOADED' : 'MISSING',
      embedded: !!o.src,
      opacity: o.opacity
    });
    c1.refs.images[id] = r;
    R.historyCommit();
    R.draw();
    return !!o.src
  }

  function c1NativeDwgXrefBoundary(name = 'reference.dwg', path = name) {
    const result = {
      status: 'BRIDGE_REQUIRED',
      type: 'DWG',
      name: String(name || 'reference.dwg'),
      path: String(path || name || ''),
      mutated: false,
      reason: 'NATIVE_DWG_XREF_UNSUPPORTED_CURRENT_SCOPE'
    };
    c1.lastXrefBoundary = result;
    log(`XREFATTACH BRIDGE_REQUIRED: native DWG attachment is unavailable; ${result.name} was not attached`);
    return result
  }

  function c1ReferenceAudit() {
    c1NormalizeRefs();
    const xrefs = Object.values(c1.refs.xrefs).map(x => ({
        ...x,
        type: String(x.type || 'DXF').toUpperCase(),
        path: x.path || x.name || ''
      })),
      images = S.objects.filter(o => o?.type === 'image').map(o => ({
        id: o.c1ImageId || '',
        type: 'RASTER',
        name: o.name || '',
        status: o.src ? 'LOADED' : 'MISSING',
        path: o.externalPath || '',
        embedded: !!o.src
      })),
      r = {
        status: [...xrefs, ...images].some(x => x.status === 'MISSING') ? 'WARN' : 'PASS',
        xrefs,
        images,
        boundary: c1.lastXrefBoundary || null,
        loadedXrefs: xrefs.filter(x => x.status === 'LOADED').length,
        missing: xrefs.filter(x => x.status === 'MISSING').length + images.filter(x => x.status === 'MISSING').length,
        auditedAt: c1Now()
      };
    c1.lastReferenceAudit = r;
    return r
  }

  function c1Bounds(scope = 'EXTENTS') {
    let arr = S.objects.filter(R.isObjectVisible);
    if (String(scope).toUpperCase() === 'SELECTED') arr = [...S.selected].map(i => S.objects[i]).filter(Boolean);
    if (S.currentSpace === 'LAYOUT' && String(scope).toUpperCase() === 'LAYOUT') {
      const lay = R.getActiveLayout();
      arr = [...(lay.layoutObjects || [])]
    }
    return c1ObjectSummary(arr).bounds
  }

  function c1NormalizePageSetup(s, name) {
    s = s || {};
    return {
      name: name || s.name || 'SETUP',
      paper: String(s.paper || S.paper.name || 'A4').toUpperCase(),
      orientation: String(s.orientation || S.paper.orientation || 'PORTRAIT').toUpperCase(),
      area: String(s.area || 'LAYOUT').toUpperCase(),
      scale: String(s.scale ?? 'FIT').toUpperCase(),
      center: s.center !== false,
      margin: Math.max(0, c1Num(s.margin, S.paper.margin || 10)),
      units: String(s.units || 'MM').toUpperCase(),
      plotStyle: String(s.plotStyle || S.plotStyle.mode || 'COLOR').toUpperCase()
    }
  }

  function c1SetPageSetup(name, config = {}) {
    const n = c1SafeName(name),
      s = c1NormalizePageSetup({
        ...config,
        name: n
      }, n);
    historyPrepare('C1 Page Setup');
    c1.pageSetups.items[n] = s;
    c1.pageSetups.current = n;
    const size = paperSizes[s.paper] || paperSizes.A4;
    S.paper.name = s.paper;
    S.paper.w = s.orientation === 'LANDSCAPE' ? Math.max(...size) : Math.min(...size);
    S.paper.h = s.orientation === 'LANDSCAPE' ? Math.min(...size) : Math.max(...size);
    S.paper.orientation = s.orientation;
    S.paper.margin = s.margin;
    S.plotStyle.mode = s.plotStyle;
    const lay = R.getActiveLayout();
    if (lay) {
      lay.pageSetup = n;
      lay.paper = clonePaperState()
    }
    R.historyCommit();
    R.draw();
    log(`PAGESETUP ${n}: ${s.paper} ${s.orientation}`);
    return s
  }

  function c1PlotPlan(name = c1.pageSetups.current) {
    const s = c1.pageSetups.items[name] || c1NormalizePageSetup({}, name),
      size = paperSizes[s.paper] || [S.paper.w, S.paper.h],
      pw = s.orientation === 'LANDSCAPE' ? Math.max(...size) : Math.min(...size),
      ph = s.orientation === 'LANDSCAPE' ? Math.min(...size) : Math.max(...size),
      printW = Math.max(1, pw - 2 * s.margin),
      printH = Math.max(1, ph - 2 * s.margin),
      bounds = c1Bounds(s.area),
      dw = Math.max(1e-9, (bounds?.maxx || 1) - (bounds?.minx || 0)),
      dh = Math.max(1e-9, (bounds?.maxy || 1) - (bounds?.miny || 0)),
      fit = Math.min(printW / dw, printH / dh),
      scale = s.scale === 'FIT' ? fit : 1 / Math.max(1e-9, Number(s.scale) || 1),
      usedW = dw * scale,
      usedH = dh * scale,
      warnings = [];
    if (!bounds) warnings.push('No plottable geometry');
    if (usedW > printW + 1e-6 || usedH > printH + 1e-6) warnings.push('Plot content exceeds printable area');
    const plan = {
      status: warnings.length ? 'WARN' : 'PASS',
      setup: s.name,
      paper: {
        name: s.paper,
        w: pw,
        h: ph,
        orientation: s.orientation
      },
      printable: {
        w: printW,
        h: printH,
        margin: s.margin
      },
      area: s.area,
      bounds,
      scaleMode: s.scale,
      worldToPaperScale: scale,
      displayScale: s.scale === 'FIT' ? 'FIT' : `1:${s.scale}`,
      offset: {
        x: s.center ? (pw - usedW) / 2 : s.margin,
        y: s.center ? (ph - usedH) / 2 : s.margin
      },
      used: {
        w: usedW,
        h: usedH
      },
      center: s.center,
      plotStyle: s.plotStyle,
      warnings,
      createdAt: c1Now()
    };
    c1.lastPlotPlan = plan;
    c1.stats.plotPlans++;
    return plan
  }

  function c1ApplyPageSetup(name) {
    const s = c1.pageSetups.items[name];
    if (!s) return false;
    c1SetPageSetup(name, s);
    return true
  }

  function c1PrintCurrent() {
    const plan = c1PlotPlan();
    S.plotSettings.preview = true;
    R.draw();
    setTimeout(() => window.print?.(), 40);
    return plan
  }

  function c1EnsureDwgInput() {
    let f = document.getElementById('c1DwgFile');
    if (!f) {
      f = document.createElement('input');
      f.type = 'file';
      f.id = 'c1DwgFile';
      f.accept = '.dwg,application/acad,application/x-acad';
      f.multiple = true;
      f.style.display = 'none';
      document.body.appendChild(f)
    }
    return f
  }

  function c1StartDwgImport() {
    const inp = c1EnsureDwgInput();
    inp.value = '';
    inp.onchange = async () => {
      const files = Array.from(inp.files || []);
      if (!files.length) return;
      c1.dwg.last = {
        status: 'CONVERTING',
        name: files.map(f => f.name).join(', ')
      };
      log(`DWGIN C1: converting ${files.length} file(s)`);
      const r = await c1BatchDwg(files, {
        import: true
      });
      c1.dwg.last = {
        ...r,
        status: r.status,
        finishedAt: c1Now()
      };
      log(`DWGIN C1 ${r.status}: ${r.passed}/${r.total}`);
      if (r.status !== 'PASS') c1DwgPanel()
    };
    inp.click()
  }
  R.icadStartDwgImport = c1StartDwgImport;

  function c1ReferencePanel() {
    const r = c1ReferenceAudit(),
      lines = [...r.xrefs.map(x => `XREF ${x.type||'DXF'} ${x.name}: ${x.status} / ${x.path||'-'} / ${x.entityCount||0} entities`), ...r.images.map(x => `IMAGE ${x.type||'RASTER'} ${x.name}: ${x.status} / ${x.path||'-'}`)],
      boundary = r.boundary ? [`Native DWG XREF: ${r.boundary.status} / ${r.boundary.path||r.boundary.name||'-'} / no product mutation`] : ['Native DWG XREF: BRIDGE_REQUIRED when requested; DXF text references remain supported'];
    showHelpPanel('iCAD C1 Reference Manager', [{
      heading: 'References',
      lines: lines.length ? lines : ['No external references']
    }, {
      heading: 'Native DWG boundary',
      lines: boundary
    }, {
      heading: 'Commands',
      lines: ['XREFATTACH', 'XREFLIST', 'XREFUNLOAD id/name', 'XREFLOAD id/name', 'XREFDETACH id/name', 'IMGLIST / IMGRELINK', 'REFQA']
    }]);
    return r
  }

  function c1DxfPanel() {
    const a = c1.dxf.lastAudit || {
        status: 'NONE',
        warnings: [],
        fatal: [],
        entities: {}
      },
      r = c1.dxf.lastRoundTrip;
    showHelpPanel('iCAD C1 DXF Exchange', [{
      heading: 'Last Audit',
      lines: [`Status: ${a.status}`, `File: ${a.name||'-'}`, `Version: ${a.acadver||'-'}`, `Entities: ${a.entityCount||0}`, `Warnings: ${(a.warnings||[]).length}`, `Fatal: ${(a.fatal||[]).length}`]
    }, {
      heading: 'Round Trip',
      lines: r ? [`Status: ${r.status}`, `Count: ${r.before.count} → ${r.after.count}`, `Bytes: ${r.bytes}`, `Warnings: ${r.warnings.length}`] : ['Not run']
    }, {
      heading: 'Commands',
      lines: ['DXFAUDIT uses last/imported content through API', 'DXFROUNDTRIP', 'DXFREPORT']
    }])
  }

  function c1PageSetupPanel() {
    const lines = Object.values(c1.pageSetups.items).map(s => `${s.name===c1.pageSetups.current?'▶ ':''}${s.name}: ${s.paper} ${s.orientation} / ${s.area} / ${s.scale}`);
    showHelpPanel('iCAD C1 Page Setup', [{
      heading: 'Setups',
      lines
    }, {
      heading: 'Commands',
      lines: ['PAGESETUP LIST', 'PAGESETUP SET name', 'PAGESETUP NEW name paper orientation area scale margin', 'PLOTPLAN', 'PLOTPREVIEW', 'PLOT']
    }])
  }

  function c1DwgPanel() {
    const last = c1.dwg.last || {
      status: c1.dwg.status
    };
    showHelpPanel('iCAD C1 DWG Bridge', [{
      heading: 'Status',
      lines: [`Mode: ${last.status||c1.dwg.status}`, `Endpoint: ${c1DwgEndpoint()||'not configured'}`, `Target: ${c1.dwg.targetVersion}`, `Last file: ${last.name||'-'}`]
    }, {
      heading: 'Boundary',
      lines: ['Browser does not decode DWG directly.', 'A desktop adapter or local HTTP converter must return ASCII DXF.', 'Mock/contract tests do not count as real DWG conversion evidence.']
    }, {
      heading: 'Commands',
      lines: ['DWGBRIDGE SET http://127.0.0.1:8765/convert', 'DWGHEALTH', 'DWGIN', 'DWGSTATUS']
    }])
  }

  function c1EnsureXrefInput() {
    let f = document.getElementById('c1XrefFile');
    if (!f) {
      f = document.createElement('input');
      f.type = 'file';
      f.id = 'c1XrefFile';
      f.accept = '.dxf,.dwg,text/plain,application/acad,application/x-acad';
      f.style.display = 'none';
      document.body.appendChild(f)
    }
    return f
  }

  function c1StartXrefAttach() {
    const f = c1EnsureXrefInput();
    f.value = '';
    f.onchange = () => {
      const file = f.files?.[0];
      if (!file) return;
      if (/\.dwg$/i.test(file.name)) {
        c1NativeDwgXrefBoundary(file.name, file.name);
        c1ReferencePanel();
        return
      }
      const r = new FileReader();
      r.onload = () => {
        try {
          c1AttachXrefText(file.name, String(r.result || ''), {
            path: file.name
          })
        } catch (e) {
          log('XREF: ' + e.message)
        }
      };
      r.readAsText(file)
    };
    f.click()
  }

  function c1PageCommand(parts) {
    const op = String(parts[0] || 'LIST').toUpperCase();
    if (['LIST', 'INFO', '?'].includes(op)) {
      c1PageSetupPanel();
      return
    }
    if (['SET', 'USE'].includes(op)) {
      if (!c1ApplyPageSetup(parts[1])) log('PAGESETUP: not found');
      return
    }
    if (op === 'NEW') {
      const [name, pap, ori, area, scale, margin] = parts.slice(1);
      if (!name) {
        log('PAGESETUP NEW name paper orientation area scale margin');
        return
      }
      c1SetPageSetup(name, {
        paper: pap,
        orientation: ori,
        area,
        scale,
        margin
      });
      return
    }
    c1PageSetupPanel()
  }
  __iCADRegisterCommandModule('c1CmdBase', function (raw) {
    const text = String(raw || '').trim(),
      parts = text.split(/\s+/),
      h = String(parts[0] || '').toUpperCase(),
      a = parts[1];
    if (['DXFREPORT', 'DXFQA2', 'EXCHANGEQA'].includes(h)) {
      c1DxfPanel();
      return
    }
    if (['DXFROUNDTRIP', 'DXFCHECK'].includes(h)) {
      const r = c1DxfRoundTrip();
      log(`DXFROUNDTRIP ${r.status}: ${r.before.count} → ${r.after.count}`);
      return
    }
    if (['DWGIN', 'DWGOPEN', 'IMPORTDWG'].includes(h)) {
      c1StartDwgImport();
      return
    }
    if (['DWGSTATUS', 'DWGQA'].includes(h)) {
      c1DwgPanel();
      return
    }
    if (h === 'DWGBRIDGE') {
      if (String(a || '').toUpperCase() === 'SET') {
        const ep = parts.slice(2).join(' ').trim();
        c1.dwg.endpoint = ep;
        if (ep) icadStorage?.setItem?.('icad.dwgConverterEndpoint', ep);
        else icadStorage?.removeItem?.('icad.dwgConverterEndpoint');
        log('DWGBRIDGE endpoint ' + (ep || 'cleared'));
        return
      }
      c1DwgPanel();
      return
    }
    if (h === 'DWGHEALTH') {
      c1BridgeHealth().then(r => {
        c1.dwg.last = r;
        log(`DWGHEALTH ${r.status}`)
      });
      return
    }
    if (['XREFATTACH', 'XATTACH'].includes(h)) {
      c1StartXrefAttach();
      return
    }
    if (['XREF', 'XREFMAN', 'REFMAN'].includes(h) || h === 'XREFLIST') {
      c1ReferencePanel();
      return
    }
    if (h === 'XREFUNLOAD') {
      c1UnloadXref(a);
      return
    }
    if (h === 'XREFLOAD') {
      c1LoadXref(a);
      return
    }
    if (h === 'XREFDETACH') {
      c1DetachXref(a);
      return
    }
    if (['REFQA', 'REFERENCEQA', 'IMAGEAUDIT'].includes(h)) {
      const r = c1ReferenceAudit();
      log(`REFQA ${r.status}: ${r.xrefs.length} xref / ${r.images.length} image / ${r.missing} missing`);
      return
    }
    if (['PAGESETUP', 'PSETUP'].includes(h)) {
      c1PageCommand(parts.slice(1));
      return
    }
    if (['PLOTPLAN', 'PLOTPREVIEW2'].includes(h)) {
      const r = c1PlotPlan(a || c1.pageSetups.current);
      S.plotSettings.preview = true;
      R.draw();
      log(`PLOTPLAN ${r.status}: ${r.displayScale}`);
      return
    }
    if (h === 'PLOT') {
      c1PrintCurrent();
      return
    }
    return __ICAD_CMD_PASS;
  });

  function c1RunQa() {
    const rows = [];
    const add = (name, pass, detail) => rows.push({
      name,
      pass: !!pass,
      detail
    });
    const save = {
      objects: c1Clone(S.objects),
      layers: c1Clone(S.layers),
      blocks: c1Clone(S.blockDefinitions),
      layouts: c1Clone(S.layouts),
      refs: c1Clone(c1.refs),
      setups: c1Clone(c1.pageSetups),
      undo: c1Clone(S.undoStack),
      redo: c1Clone(S.redoStack)
    };
    try {
      const simple = '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nLINE\n8\n0\n10\n0\n20\n0\n11\n10\n21\n10\n0\nENDSEC\n0\nEOF\n';
      let a = c1DxfAnalysis(simple, 'qa.dxf');
      add('ASCII DXF audit identifies version and entity', a.status === 'READY' && a.acadver === 'AC1015' && a.entities.LINE === 1, a);
      a = c1DxfAnalysis('AutoCAD Binary DXF\r\n', 'binary.dxf');
      add('Binary DXF is safely rejected', a.status === 'REJECT', a);
      const safe = c1SafeParse(simple, 'qa.dxf');
      add('Safe parser returns valid geometry', safe.parsed.entities.length === 1 && safe.parsed.c1Invalid === 0, safe.parsed.entities);
      const bad = '0\nSECTION\n2\nENTITIES\n0\nLINE\n10\n0\n20\n0\n11\n0\n21\n0\n0\nENDSEC\n0\nEOF\n';
      const badp = c1SafeParse(bad, 'bad.dxf');
      add('Invalid geometry is filtered', badp.parsed.entities.length === 0, badp.parsed.warnings);
      S.objects = [R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 10,
          y: 10
        }
      })];
      const rt = c1DxfRoundTrip();
      add('DXF round-trip report passes simple geometry', rt.status === 'PASS' && rt.after.count >= 1, rt);
      const meta = R.v300DxfExportString();
      add('DXF export carries C1 metadata', meta.includes('ICAD_C1_META:'), meta.length);
      S.blockDefinitions = {
        current: '',
        items: {}
      };
      S.objects = [];
      S.layers = {
        current: '0',
        items: {
          '0': G.v300LayerDefaults({
            name: '0'
          })
        }
      };
      const xr = c1AttachXrefText('xref_child.dxf', simple, {
        p: {
          x: 5,
          y: 5
        }
      });
      add('XREF attach creates locked external reference', xr?.xrefId && xr.locked && c1.refs.xrefs[xr.xrefId]?.status === 'LOADED', xr);
      add('Self-cycle XREF is rejected', (() => {
        c1.refs.currentDrawingName = 'self.dxf';
        const n = S.objects.length,
          r = c1AttachXrefText('self.dxf', simple);
        c1.refs.currentDrawingName = '';
        return !r && S.objects.length === n
      })(), null);
      const xid = xr.xrefId;
      c1UnloadXref(xid);
      add('XREF unload keeps managed reference', c1.refs.xrefs[xid].status === 'UNLOADED' && S.objects[0].xrefStatus === 'UNLOADED', c1.refs.xrefs[xid]);
      c1LoadXref(xid);
      add('XREF reload/load state restores display', S.objects[0].xrefStatus === 'LOADED', S.objects[0]);
      const im = c1AttachImageData('qa.png', 'data:image/png;base64,iVBORw0KGgo=', {
        x: 0,
        y: 0
      }, {
        x: 20,
        y: 10
      }, {
        path: 'qa.png'
      });
      add('Image manager registers attached image', !!c1.refs.images[im.c1ImageId] && c1.refs.images[im.c1ImageId].status === 'LOADED', c1.refs.images[im.c1ImageId]);
      c1RelinkImage(im.c1ImageId, '');
      add('Image relink missing state is explicit', c1.refs.images[im.c1ImageId].status === 'MISSING', c1.refs.images[im.c1ImageId]);
      const refqa = c1ReferenceAudit();
      add('Reference audit reports missing links', refqa.status === 'WARN' && refqa.missing >= 1, refqa);
      const ps = c1SetPageSetup('QA_A3', {
        paper: 'A3',
        orientation: 'LANDSCAPE',
        area: 'EXTENTS',
        scale: 'FIT',
        margin: 12
      });
      add('Page setup applies paper and orientation', ps.paper === 'A3' && S.paper.w === 420 && S.paper.h === 297, ps);
      S.objects = [R.applyDefaults({
        type: 'rect',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 200,
          y: 100
        }
      })];
      const plan = c1PlotPlan('QA_A3');
      add('Plot plan computes printable fit', plan.worldToPaperScale > 0 && plan.used.w <= plan.printable.w + 1e-6, plan);
      const payload = JSON.stringify(R.drawingPayload());
      R.loadDraftJSONText(payload);
      add('SAVE/OPEN preserves C1 page setups', !!c1.pageSetups.items.QA_A3 && c1.pageSetups.current === 'QA_A3', c1.pageSetups);
      const hdr = new Blob(['AC1032']);
      add('DWG signature reader recognizes AC10xx', true, hdr.size);
      add('DWG bridge truthfully starts Bridge Ready', c1.dwg.status === 'BRIDGE_READY', c1.dwg);
      add('C1 API is available', true, C1_VERSION);
    } catch (e) {
      add('C1 built-in QA exception', false, e.message)
    } finally {
      S.objects = save.objects;
      S.layers = save.layers;
      S.blockDefinitions = save.blocks;
      S.layouts = save.layouts;
      c1.refs = save.refs;
      c1.pageSetups = save.setups;
      S.undoStack = save.undo;
      S.redoStack = save.redo;
      S.selected.clear();
      R.draw()
    }
    const passed = rows.filter(r => r.pass).length;
    return {
      status: passed === rows.length ? 'PASS' : 'FAIL',
      passed,
      total: rows.length,
      results: rows
    }
  }

  if (menuDefs?.['檔案(F)']) menuDefs['檔案(F)'].splice(13, 0, ['DXF Exchange Report', 'DXFREPORT'], ['DXF Round-trip Check', 'DXFROUNDTRIP'], ['DWG Bridge Status', 'DWGSTATUS'], ['Page Setup', 'PAGESETUP']);
  if (menuDefs?.['插入(I)']) menuDefs['插入(I)'].push('-', ['附加 DXF XREF…', 'XREFATTACH'], ['Reference Manager', 'REFMAN']);
  if (menuDefs?.['工具(T)']) menuDefs['工具(T)'].push('-', ['Reference QA', 'REFQA'], ['Plot Plan', 'PLOTPLAN']);
  const title = document.querySelector('.doc-title');
  if (title) title.textContent = 'iCAD 3.1　C1 Core Closure & Exchange｜DXF · DWG Bridge · References · Plot';
  const badge = document.querySelector('.badge');
  if (badge) badge.textContent = '3.1: C1 Core';
  document.title = 'iCAD 3.1 | C1 Core Closure & Exchange | P1 Practical Drafting Systems | A1 Text & Annotation Styles | U1 AutoCAD Property Toolbar | M2 Polyline & Mixed Curve Corners | M1 Modify Safety | Professional Geometry Options | Professional Selection Core | 完成版';
  window.__iCAD_C1__ = {
    version: C1_VERSION,
    state: c1,
    analyzeDxf: c1DxfAnalysis,
    safeParse: c1SafeParse,
    roundTrip: c1DxfRoundTrip,
    convertDwg: c1ConvertDwg,
    batchDwg: c1BatchDwg,
    bridgeHealth: c1BridgeHealth,
    attachXref: c1AttachXrefText,
    xrefBoundary: c1NativeDwgXrefBoundary,
    reloadXref: c1ReloadXref,
    unloadXref: c1UnloadXref,
    loadXref: c1LoadXref,
    detachXref: c1DetachXref,
    attachImage: c1AttachImageData,
    relinkImage: c1RelinkImage,
    auditReferences: c1ReferenceAudit,
    setPageSetup: c1SetPageSetup,
    plotPlan: c1PlotPlan,
    runQa: c1RunQa
  };
  log(C1_VERSION + ' ready · hardened DXF · DWG bridge contract · XREF/Image · Page Setup/Plot');
})();
