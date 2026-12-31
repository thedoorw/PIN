// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADInputRouter,
  __iCADRegisterCommandModule,
  autosaveKey,
  cloneObj,
  downloadText,
  dxfFile,
  icadStorageGet,
  icadStorageSet,
  log,
  note,
  recoverAutosaveDraft,
  showHelpPanel,
  storageKeys
} from '../platform/core/core.js';

(() => {
  'use strict';
  const ICAD_DXF_WORKFILE_VERSION = '1.0';
  const ICAD_DXF_WORKFILE_SCHEMA = 'icad.dxf.workfile.v1';
  const ICAD_DXF_LAST_FORMAL_FINGERPRINT = 'icad.dxf.lastFormalFingerprint.v1';
  const ICAD_DXF_XRECORD_MARKER = 'ICAD_DOCUMENT_V1';
  let activeHandle = null,
    activeFileName = '',
    lastSave = {
      status: 'NONE',
      file: '',
      mode: '',
      bytes: 0,
      at: ''
    };

  function hashText(s) {
    let h = 2166136261;
    const t = String(s || '');
    for (let i = 0; i < t.length; i++) {
      h ^= t.charCodeAt(i);
      h = Math.imul(h, 16777619)
    }
    return ('00000000' + (h >>> 0).toString(16)).slice(-8)
  }

  function jsonClone(v) {
    // Same JSON semantics as before; cloneObj is the fast hand clone (004-09b).
    return cloneObj(v)
  }

  const NON_ASCII = /[^\x00-\x7f]/;

  function base64EncodeUtf8(text) {
    const s = String(text || '');
    // ASCII fast path: btoa on the string itself is byte-identical to
    // UTF-8-encoding first (envelope JSON is usually pure ASCII).
    if (!NON_ASCII.test(s)) return btoa(s);
    const bytes = new TextEncoder().encode(s);
    let binary = '';
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) binary += String.fromCharCode(...bytes.subarray(i, i + step));
    return btoa(binary)
  }

  function base64DecodeUtf8(text) {
    const binary = atob(String(text || '')),
      bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes)
  }

  function fileBaseName(name) {
    return G.v300SanitizeName(String(name || 'Untitled').replace(/\.dxf$/i, ''), 'Untitled')
  }

  function currentSuggestedName(name = '') {
    const base = fileBaseName(name || activeFileName || S.v300ProjectMeta?.name || 'Untitled');
    return `${base}.dxf`
  }

  function recoveryFingerprint(data) {
    try {
      // Shallow copies suffice: only top-level savedAt/autosavedAt and
      // projectMeta.updatedAt are dropped before stringify, which yields
      // byte-identical JSON to the old deep clone (key order preserved),
      // without cloning every object in a 10k-object payload.
      const src = data && typeof data === 'object' && !Array.isArray(data) ? data : jsonClone(data || {}),
        d = {
          ...src
        };
      delete d.savedAt;
      delete d.autosavedAt;
      if (d.projectMeta && typeof d.projectMeta === 'object' && !Array.isArray(d.projectMeta)) d.projectMeta = {
        ...d.projectMeta
      }, delete d.projectMeta.updatedAt;
      return hashText(JSON.stringify(d))
    } catch (e) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('085 recoveryFingerprint 失敗，復原比對降級', e);
      return ''
    }
  }

  function markFormalState(payload) {
    const fp = recoveryFingerprint(payload);
    if (fp) icadStorageSet(ICAD_DXF_LAST_FORMAL_FINGERPRINT, fp);
    return fp
  }

  function showAutosaveRecoveryNotice() {
    const raw = icadStorageGet(autosaveKey, icadStorageGet(storageKeys.legacyAutosave, ''));
    if (!raw) return false;
    try {
      const data = JSON.parse(raw),
        last = icadStorageGet(ICAD_DXF_LAST_FORMAL_FINGERPRINT, '');
      if (last && recoveryFingerprint(data) === last) {
        log('RECOVERY: autosave matches last formal DXF state');
        return false
      }
    } catch (e) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('085-dxf-workfile-phase1:20', e)
    }
    if (note) {
      note.textContent = '有可復原的自動儲存 · 使用 RECOVER';
      note.dataset.recoveryAvailable = '1'
    }
    log('RECOVERY AVAILABLE: use RECOVER to restore autosave');
    return true
  }
  G.showAutosaveRecoveryNotice = showAutosaveRecoveryNotice;

  function workfileEnvelope(payload = R.drawingPayload()) {
    const payloadJson = JSON.stringify(payload),
      hash = hashText(payloadJson),
      envelope = {
        schema: ICAD_DXF_WORKFILE_SCHEMA,
        version: ICAD_DXF_WORKFILE_VERSION,
        app: 'iCAD',
        savedAt: new Date().toISOString(),
        payloadHash: hash,
        payload
      };
    // Non-enumerable stash so xrecordSection can reuse the payload JSON
    // instead of stringifying the whole payload a second time. Invisible
    // to JSON.stringify/spread of the envelope itself.
    Object.defineProperty(envelope, '__payloadJson', {
      value: payloadJson
    });
    return envelope;
  }

  function xrecordSection(envelope) {
    // Byte-identical to JSON.stringify(envelope) when __payloadJson is
    // present (same key order, same scalar escaping), minus one full
    // payload stringify.
    const pj = envelope.__payloadJson,
      envelopeJson = pj !== undefined ? `{"schema":${JSON.stringify(envelope.schema)},"version":${JSON.stringify(envelope.version)},"app":${JSON.stringify(envelope.app)},"savedAt":${JSON.stringify(envelope.savedAt)},"payloadHash":${JSON.stringify(envelope.payloadHash)},"payload":${pj}}` : JSON.stringify(envelope),
      encoded = base64EncodeUtf8(envelopeJson),
      chunks = [];
    for (let i = 0; i < encoded.length; i += 240) chunks.push(encoded.slice(i, i + 240));
    const body = ['0', 'SECTION', '2', 'OBJECTS', '0', 'DICTIONARY', '5', 'F100', '330', '0', '100', 'AcDbDictionary', '281', '1', '3', ICAD_DXF_XRECORD_MARKER, '350', 'F101', '0', 'XRECORD', '5', 'F101', '330', 'F100', '100', 'AcDbXrecord', '280', '1', '1', ICAD_DXF_XRECORD_MARKER, '90', String(chunks.length)];
    for (const chunk of chunks) body.push('1', chunk);
    body.push('0', 'ENDSEC');
    return body.join('\n') + '\n';
  }
  const AC1015_SUBCLASSES = {
    LINE: ['AcDbEntity', 'AcDbLine'],
    LWPOLYLINE: ['AcDbEntity', 'AcDbPolyline'],
    POLYLINE: ['AcDbEntity', 'AcDb2dPolyline'],
    VERTEX: ['AcDbEntity', 'AcDbVertex', 'AcDb2dVertex'],
    SEQEND: ['AcDbEntity'],
    CIRCLE: ['AcDbEntity', 'AcDbCircle'],
    ARC: ['AcDbEntity', 'AcDbCircle', 'AcDbArc'],
    POINT: ['AcDbEntity', 'AcDbPoint'],
    ELLIPSE: ['AcDbEntity', 'AcDbEllipse'],
    SPLINE: ['AcDbEntity', 'AcDbSpline'],
    TEXT: ['AcDbEntity', 'AcDbText'],
    MTEXT: ['AcDbEntity', 'AcDbMText'],
    INSERT: ['AcDbEntity', 'AcDbBlockReference'],
    ATTRIB: ['AcDbEntity', 'AcDbText', 'AcDbAttribute'],
    ATTDEF: ['AcDbEntity', 'AcDbText', 'AcDbAttributeDefinition'],
    HATCH: ['AcDbEntity', 'AcDbHatch'],
    DIMENSION: ['AcDbEntity', 'AcDbDimension'],
    LEADER: ['AcDbEntity', 'AcDbLeader'],
    VIEWPORT: ['AcDbEntity', 'AcDbViewport'],
    SOLID: ['AcDbEntity', 'AcDbTrace'],
    TRACE: ['AcDbEntity', 'AcDbTrace'],
    '3DFACE': ['AcDbEntity', 'AcDbFace'],
    BLOCK: ['AcDbEntity', 'AcDbBlockBegin'],
    ENDBLK: ['AcDbEntity', 'AcDbBlockEnd']
  };

  function normalizeAc1015Structure(src) {
    const lines = String(src || '').replace(/\r/g, '').split('\n'),
      pairs = [];
    for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([String(lines[i]).trim(), String(lines[i + 1] ?? '')]);
    const out = [];
    for (let i = 0; i < pairs.length; i++) {
      const [code, val] = pairs[i];
      out.push(code, val);
      if (code !== '0') continue;
      const type = String(val || '').trim().toUpperCase(),
        subs = AC1015_SUBCLASSES[type];
      if (!subs) continue;
      let hasSubclass = false;
      for (let j = i + 1; j < pairs.length && pairs[j][0] !== '0'; j++) {
        if (pairs[j][0] === '100') {
          hasSubclass = true;
          break
        }
      }
      if (hasSubclass) continue;
      // ATTRIB/ATTDEF: AcDbAttribute marker must follow AcDbText geometry and
      // precede the tag (code 2), else third-party readers drop text/insert.
      if (type === 'ATTRIB' || type === 'ATTDEF') {
        out.push('100', 'AcDbEntity', '100', 'AcDbText');
        let j = i + 1;
        for (; j < pairs.length && pairs[j][0] !== '0' && pairs[j][0] !== '2'; j++) out.push(pairs[j][0], pairs[j][1]);
        out.push('100', subs[2]);
        i = j - 1;
        continue
      }
      for (const sub of subs) out.push('100', sub)
    }
    return out.join('\n') + '\n';
  }

  function buildDxfWorkfile() {
    const payload = R.drawingPayload(),
      envelope = workfileEnvelope(payload),
      section = xrecordSection(envelope);
    let src = normalizeAc1015Structure(R.v300DxfExportString());
    src = String(src || '').replace(/0\nEOF\n?$/, section + '0\nEOF\n');
    return {
      text: src,
      payload,
      envelope,
      // Blob construction UTF-8-encodes the whole text just to count
      // bytes; ASCII text (the usual case) has bytes === length.
      bytes: NON_ASCII.test(src) ? new Blob([src]).size : src.length
    };
  }

  function extractDxfWorkfile(src) {
    const lines = String(src || '').replace(/\r/g, '').split('\n'),
      pairs = [];
    for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([String(lines[i]).trim(), String(lines[i + 1] ?? '')]);
    let inX = false,
      marked = false,
      chunks = [];
    for (const [code, value0] of pairs) {
      const value = String(value0);
      if (code === '0') {
        if (value.trim().toUpperCase() === 'XRECORD') {
          inX = true;
          marked = false;
          chunks = [];
          continue
        }
        if (inX && marked && chunks.length) break;
        inX = false;
        continue
      }
      if (!inX) continue;
      if (code === '1' && !marked && value === ICAD_DXF_XRECORD_MARKER) {
        marked = true;
        continue
      }
      if (marked && code === '1') chunks.push(value)
    }
    if (!marked || !chunks.length) return null;
    try {
      const envelope = JSON.parse(base64DecodeUtf8(chunks.join('')));
      if (envelope?.schema !== ICAD_DXF_WORKFILE_SCHEMA || !envelope.payload) return null;
      const hash = hashText(JSON.stringify(envelope.payload));
      if (envelope.payloadHash && hash !== envelope.payloadHash) throw new Error('iCAD DXF metadata checksum mismatch');
      return envelope
    } catch (e) {
      log('OPEN DXF metadata: ' + e.message);
      return null
    }
  }
  const externalDxfCleanTemplate = (() => {
    const d = jsonClone(R.drawingPayload());
    d.objects = [];
    d.projectMeta = {
      ...(d.projectMeta || {}),
      name: 'Untitled',
      revision: 'A',
      units: 'mm',
      author: 'iCAD',
      description: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sourceVersion: 'DXF external'
    };
    if (d.spaces) {
      d.spaces.currentSpace = 'MODEL';
      d.spaces.viewportEdit = false;
      d.spaces.activeViewportIndex = 0
    }
    return d
  })();

  function defaultOpenReset() {
    const d = jsonClone(externalDxfCleanTemplate);
    G.v300BaseLoadDraftJSONText(JSON.stringify(d));
    S.v300ProjectMeta = {
      ...(d.projectMeta || S.v300ProjectMeta)
    };
    S.objects = [];
    S.selected.clear();
    S.undoStack = [];
    S.redoStack = [];
    S.historyPending = null;
    R.resetTransient();
    R.setMode('SELECT');
  }

  function loadDxfDocumentText(src, name = 'drawing.dxf', handle = null) {
    const text = String(src || ''),
      snapshot = JSON.stringify(R.drawingPayload());
    try {
      const envelope = extractDxfWorkfile(text);
      if (envelope) {
        R.loadDraftJSONText(JSON.stringify(envelope.payload));
      } else {
        defaultOpenReset();
        const report = R.v300ImportDxfText(text, name);
        if (report.status !== 'OK' && report.status !== 'EMPTY') throw new Error('DXF import did not complete')
      }
      const cleanName = fileBaseName(name);
      S.v300ProjectMeta.name = cleanName;
      S.v300ProjectMeta.updatedAt = new Date().toISOString();
      S.v300ProjectMeta.sourceVersion = envelope ? `DXF ${ICAD_DXF_WORKFILE_SCHEMA}` : 'DXF external';
      activeHandle = handle || null;
      activeFileName = String(name || currentSuggestedName(cleanName));
      G.v300RememberRecent(cleanName, {
        action: 'OPEN_DXF',
        fileName: activeFileName,
        format: 'DXF'
      });
      markFormalState(R.drawingPayload());
      if (note) {
        note.textContent = 'Ready';
        delete note.dataset.recoveryAvailable
      }
      R.draw();
      log(`OPEN DXF: ${activeFileName}${envelope?' / full iCAD state restored':' / standard DXF'}`);
      return {
        status: 'PASS',
        embedded: !!envelope,
        file: activeFileName,
        objects: S.objects.length
      };
    } catch (e) {
      try {
        R.loadDraftJSONText(snapshot)
      } catch (_) {
        window.__iCAD_ERROR_CHANNEL_V1__?.report('085-dxf-workfile-phase1:61 復原快照載入失敗', _, {
          notify: true
        })
      }
      log('OPEN DXF: ' + e.message);
      return {
        status: 'FAIL',
        error: e.message
      }
    }
  }
  async function ensureWritePermission(handle) {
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
    } catch (e) {
      return false
    }
  }
  async function writeHandle(handle, text) {
    if (!await ensureWritePermission(handle)) throw new Error('File write permission was not granted');
    const w = await handle.createWritable();
    try {
      await w.write(text)
    } finally {
      await w.close()
    }
  }

  function recordSave(result, file, mode, built) {
    activeFileName = file;
    S.v300ProjectMeta.name = fileBaseName(file);
    S.v300ProjectMeta.updatedAt = new Date().toISOString();
    G.v300RememberRecent(S.v300ProjectMeta.name, {
      action: 'SAVE_DXF',
      fileName: file,
      format: 'DXF'
    });
    markFormalState(R.drawingPayload());
    lastSave = {
      status: 'PASS',
      file,
      mode,
      bytes: built.bytes,
      at: new Date().toISOString()
    };
    if (note) {
      note.textContent = 'Ready';
      delete note.dataset.recoveryAvailable
    }
    log(`SAVE DXF: ${file} / ${mode} / ${built.bytes} bytes`);
    return {
      ...lastSave,
      result
    }
  }
  async function saveDxf(options = {}) {
    const saveAs = !!options.saveAs,
      suggested = currentSuggestedName(options.suggestedName || ''),
      priorHandle = activeHandle,
      priorFileName = activeFileName,
      priorProjectMeta = jsonClone(S.v300ProjectMeta);
    try {
      if (activeHandle && !saveAs && activeHandle.createWritable) {
        const file = activeHandle.name || activeFileName || suggested;
        S.v300ProjectMeta.name = fileBaseName(file);
        const built = buildDxfWorkfile();
        await writeHandle(activeHandle, built.text);
        return recordSave('WRITE', file, 'overwrite', built)
      }
      if (typeof window.showSaveFilePicker === 'function') {
        const handle = await window.showSaveFilePicker({
            suggestedName: suggested,
            types: [{
              description: 'DXF Drawing',
              accept: {
                'application/dxf': ['.dxf']
              }
            }]
          }),
          file = handle.name || suggested;
        S.v300ProjectMeta.name = fileBaseName(file);
        const built = buildDxfWorkfile();
        await writeHandle(handle, built.text);
        activeHandle = handle;
        return recordSave('WRITE', file, saveAs ? 'save-as' : 'first-save', built)
      }
      const file = suggested;
      S.v300ProjectMeta.name = fileBaseName(file);
      const built = buildDxfWorkfile();
      downloadText(file, built.text, 'application/dxf');
      if (saveAs) {
        activeHandle = null;
        activeFileName = file
      }
      return recordSave('DOWNLOAD', file, saveAs ? 'save-as-fallback' : 'save-fallback', built)
    } catch (e) {
      activeHandle = priorHandle;
      activeFileName = priorFileName;
      S.v300ProjectMeta = {
        ...S.v300ProjectMeta,
        ...priorProjectMeta
      };
      if (e?.name === 'AbortError') {
        log('SAVE DXF: cancelled');
        return {
          status: 'CANCELLED'
        }
      }
      lastSave = {
        status: 'FAIL',
        file: suggested,
        mode: saveAs ? 'save-as' : 'save',
        bytes: 0,
        at: new Date().toISOString(),
        error: e.message
      };
      log('SAVE DXF: ' + e.message);
      return lastSave
    }
  }
  async function openDxf() {
    try {
      if (typeof window.showOpenFilePicker === 'function') {
        const handles = await window.showOpenFilePicker({
          multiple: false,
          types: [{
            description: 'DXF Drawing',
            accept: {
              'application/dxf': ['.dxf'],
              'text/plain': ['.dxf']
            }
          }]
        });
        const handle = handles?.[0];
        if (!handle) return;
        const file = await handle.getFile(),
          text = await file.text();
        return loadDxfDocumentText(text, file.name, handle)
      }
      if (!dxfFile) {
        log('OPEN DXF: file input unavailable');
        return {
          status: 'FAIL'
        }
      }
      dxfFile.value = '';
      dxfFile.onchange = () => {
        const file = dxfFile.files?.[0];
        if (!file) return;
        const r = new FileReader();
        r.onload = () => loadDxfDocumentText(String(r.result || ''), file.name, null);
        r.onerror = () => log('OPEN DXF: read error');
        r.readAsText(file)
      };
      dxfFile.click();
      log('OPEN DXF: choose .dxf');
      return {
        status: 'PICKER'
      }
    } catch (e) {
      if (e?.name === 'AbortError') {
        log('OPEN DXF: cancelled');
        return {
          status: 'CANCELLED'
        }
      }
      log('OPEN DXF: ' + e.message);
      return {
        status: 'FAIL',
        error: e.message
      }
    }
  }

  function recentPanel() {
    const list = G.v300ReadRecent();
    showHelpPanel('iCAD Recent DXF Drawings', [{
      heading: 'Recent records',
      lines: list.length ? list.map((x, i) => `${i+1}. ${x.fileName||x.name+'.dxf'} / ${x.revision||'-'} / ${x.objects||0} objects / ${String(x.at||'').replace('T',' ').slice(0,19)}`) : ['No recent DXF record yet.']
    }, {
      heading: 'File access',
      lines: ['OPEN uses the system DXF file picker.', 'In Chrome/Edge, a file opened or first saved with file permission can be overwritten by Ctrl+S during the current session.', 'If file permission is unavailable, iCAD falls back to a DXF download.']
    }]);
    log(`RECENT DXF: ${list.length} record(s)`)
  }

  function startupRecoveryCheck(raw) {
    try {
      const data = JSON.parse(raw),
        last = icadStorageGet(ICAD_DXF_LAST_FORMAL_FINGERPRINT, '');
      if (last && recoveryFingerprint(data) === last) return false
    } catch (e) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('085-dxf-workfile-phase1:86', e)
    }
    return showAutosaveRecoveryNotice()
  }

  function shortcut(e) {
    if (!(e.ctrlKey || e.metaKey) || String(e.key || '').toLowerCase() !== 's') return false;
    e.preventDefault();
    e.stopPropagation();
    saveDxf({
      saveAs: !!e.shiftKey
    });
    return true
  }

  __iCADInputRouter.register('dxf-workfile-shortcuts-v1', shortcut, 'capture', 1800);
  __iCADRegisterCommandModule('dxfWorkfilePhase1', function (raw) {
    const text = String(raw || '').trim(),
      parts = text.split(/\s+/),
      h = String(parts[0] || '').toUpperCase(),
      rest = text.slice(parts[0]?.length || 0).trim();
    if (['SAVE', 'QSAVE'].includes(h)) {
      saveDxf({
        saveAs: false
      });
      return
    }
    if (h === 'SAVEAS') {
      saveDxf({
        saveAs: true,
        suggestedName: rest
      });
      return
    }
    if (['OPEN', 'OPENPROJECT'].includes(h)) {
      openDxf();
      return
    }
    if (['RECOVER', 'RECOVERY'].includes(h)) {
      recoverAutosaveDraft(true);
      return
    }
    if (h === 'RECENT') {
      recentPanel();
      return
    }
    return __ICAD_CMD_PASS
  });

  function capturePersistenceContext() {
    return {
      activeHandle,
      activeFileName,
      lastSave: {
        ...lastSave
      }
    }
  }

  function restorePersistenceContext(context = {}) {
    activeHandle = context.activeHandle || null;
    activeFileName = String(context.activeFileName || '');
    lastSave = context.lastSave ? {
      ...context.lastSave
    } : {
      status: 'NONE',
      file: '',
      mode: '',
      bytes: 0,
      at: ''
    };
    return capturePersistenceContext()
  }
  // Registered in G for internal readers; the window alias is retained as the
  // frozen external module contract (tools/verify-dxf-roundtrip.mjs reads it).
  G.__ICAD_DXF_WORKFILE_V1__ = window.__ICAD_DXF_WORKFILE_V1__ = Object.freeze({
    version: ICAD_DXF_WORKFILE_VERSION,
    schema: ICAD_DXF_WORKFILE_SCHEMA,
    build: buildDxfWorkfile,
    extract: extractDxfWorkfile,
    openText: loadDxfDocumentText,
    save: saveDxf,
    open: openDxf,
    startupRecoveryCheck,
    capturePersistenceContext,
    restorePersistenceContext,
    state: () => ({
      activeFileName,
      hasHandle: !!activeHandle,
      lastSave
    })
  });
  log('DXF Workfile Phase 1 ready · Ctrl+S SAVE DXF · Ctrl+Shift+S SAVEAS DXF');
})();
