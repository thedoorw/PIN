// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R
} from '../platform/core/state.js';
import {
  log,
  menuDefs
} from '../platform/core/core.js';

(() => {
  'use strict';
  const V = 'iCAD Custom Toolbar Manager v0.3 + System Icon Override v0.1';
  const LEGACY_KEY = 'icad.customToolbars.v1',
    LEGACY_BACKUP_KEY = 'icad.customToolbars.v2.backup',
    LEGACY_DB_KEY = 'customToolbars.v2';
  const BACKUP_KEY = 'icad.customUI.v3.backup',
    DB_NAME = 'icad-user-data',
    DB_STORE = 'settings',
    DB_KEY = 'customUI.v3',
    MAX = 512 * 1024,
    wrapEl = document.getElementById('wrap');
  let state = {
      version: 3,
      toolbars: [],
      systemIconOverrides: {}
    },
    activeId = null,
    editId = null,
    pendingIcon = null,
    rowDrag = null,
    barDrag = null,
    layer = null,
    backdrop = null,
    dialog = null,
    lastCommitted = null,
    lastPersistenceResult = null,
    persistRevision = 0,
    persistTail = /** @type {Promise<any>} */ (Promise.resolve());
  let managerMode = 'custom',
    systemFamily = 'Top Toolbar',
    systemButtonId = null,
    pendingSystemIcon = null,
    lastImportResult = null;
  const uid = (p = 'id') => p + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  const text = (v, n = 100) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  const head = v => text(v, 240).split(/\s+/)[0]?.toUpperCase() || '';
  const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  } [c]));
  const clone = v => JSON.parse(JSON.stringify(v));

  function normAsset(a) {
    if (!a || typeof a !== 'object') return null;
    const kind = a.kind === 'png' ? 'png' : a.kind === 'svg' ? 'svg' : '';
    const dataUrl = String(a.dataUrl || '');
    if (!kind || !/^data:image\/(?:png|svg\+xml)/i.test(dataUrl)) return null;
    return {
      kind,
      dataUrl,
      sourceName: text(a.sourceName, 120),
      sha256: text(a.sha256, 80),
      intrinsicWidth: Number.isFinite(+a.intrinsicWidth) ? +a.intrinsicWidth : null,
      intrinsicHeight: Number.isFinite(+a.intrinsicHeight) ? +a.intrinsicHeight : null,
      occupancy: a.occupancy && typeof a.occupancy === 'object' ? {
        ratio: Number(a.occupancy.ratio) || 0,
        area: Number(a.occupancy.area) || 0,
        warning: text(a.occupancy.warning, 160)
      } : null
    }
  }

  function normButton(b) {
    if (!b || typeof b !== 'object') return null;
    if (b.type === 'separator') return {
      id: text(b.id, 80) || uid('sep'),
      type: 'separator'
    };
    const c = text(b.command, 240);
    if (!c) return null;
    return {
      id: text(b.id, 80) || uid('btn'),
      type: 'command',
      name: text(b.name, 60) || head(c) || 'Command',
      command: c,
      tooltip: text(b.tooltip, 120) || c,
      icon: normAsset(b.icon)
    }
  }

  function normToolbar(t) {
    if (!t || typeof t !== 'object') return null;
    return {
      id: text(t.id, 80) || uid('tb'),
      name: text(t.name, 60) || '我的工具列',
      visible: t.visible !== false,
      dock: ['FLOAT', 'TOP', 'LEFT', 'RIGHT'].includes(t.dock) ? t.dock : 'FLOAT',
      x: Number.isFinite(+t.x) ? +t.x : 18,
      y: Number.isFinite(+t.y) ? +t.y : 18,
      buttons: Array.isArray(t.buttons) ? t.buttons.map(normButton).filter(Boolean) : []
    }
  }

  function normalizeCustomV2(v) {
    return {
      version: 2,
      toolbars: Array.isArray(v?.toolbars) ? v.toolbars.map(normToolbar).filter(Boolean) : []
    }
  }

  function normOverrides(v) {
    const out = {};
    if (!v || typeof v !== 'object') return out;
    for (const [id, r] of Object.entries(v)) {
      const buttonId = text(r?.buttonId || id, 160),
        asset = normAsset(r?.asset || r);
      if (!buttonId || !asset) continue;
      out[buttonId] = {
        buttonId,
        asset,
        updatedAt: text(r?.updatedAt, 50) || new Date().toISOString(),
        schemaVersion: 1
      }
    }
    return out
  }

  function normalizeState(v) {
    return {
      version: 3,
      toolbars: Array.isArray(v?.toolbars) ? v.toolbars.map(normToolbar).filter(Boolean) : [],
      systemIconOverrides: normOverrides(v?.systemIconOverrides)
    }
  }

  function checksumPayload(v) {
    const x = JSON.stringify(v);
    let h = 2166136261;
    for (let i = 0; i < x.length; i++) {
      h ^= x.charCodeAt(i);
      h = Math.imul(h, 16777619)
    }
    return ('00000000' + (h >>> 0).toString(16)).slice(-8)
  }

  function makeEnvelope(payload, revision = ++persistRevision) {
    const p = normalizeState(payload),
      updatedAt = new Date().toISOString();
    return {
      schema: 'icad.customUI.v3',
      revision,
      updatedAt,
      checksum: checksumPayload(p),
      payload: p
    }
  }

  function parseEnvelope(v) {
    if (!v || typeof v !== 'object') return null;
    if (v.schema === 'icad.customUI.v3' && v.payload) {
      const p = normalizeState(v.payload);
      if (v.checksum === checksumPayload(p)) return {
        ...v,
        payload: p,
        checksum: checksumPayload(p)
      }
    }
    if (v.schema === 'icad.customToolbars.v2' && v.payload) {
      const legacy = normalizeCustomV2(v.payload);
      if (v.checksum === checksumPayload(legacy)) {
        const p = normalizeState(legacy);
        return {
          schema: 'icad.customUI.v3',
          revision: Number(v.revision) || 0,
          updatedAt: v.updatedAt || '',
          checksum: checksumPayload(p),
          payload: p,
          migratedFrom: 'icad.customToolbars.v2'
        }
      }
    }
    return null
  }

  function validEnvelope(v) {
    return !!parseEnvelope(v)
  }
  const PERSISTENCE_STATUS = Object.freeze({
    DURABLE: 'DURABLE',
    LOCAL_BACKUP_ONLY: 'LOCAL_BACKUP_ONLY',
    MEMORY_ONLY: 'MEMORY_ONLY',
    FAILED: 'FAILED'
  });

  function persistenceResult({
    dbOk = false,
    localOk = false,
    memoryOnly = false,
    revision = 0
  } = {}) {
    const status = dbOk ? PERSISTENCE_STATUS.DURABLE : localOk ? PERSISTENCE_STATUS.LOCAL_BACKUP_ONLY : memoryOnly ? PERSISTENCE_STATUS.MEMORY_ONLY : PERSISTENCE_STATUS.FAILED;
    return Object.freeze({
      status,
      ok: status === PERSISTENCE_STATUS.DURABLE || status === PERSISTENCE_STATUS.LOCAL_BACKUP_ONLY,
      durable: status === PERSISTENCE_STATUS.DURABLE,
      localBackup: !!localOk,
      memoryOnly: status === PERSISTENCE_STATUS.MEMORY_ONLY,
      revision: Number(revision) || 0
    })
  }

  function persistenceOk(result) {
    return !!result?.ok
  }

  function readLocalCandidates() {
    const out = [];
    for (const key of [BACKUP_KEY, LEGACY_BACKUP_KEY]) {
      try {
        const v = parseEnvelope(JSON.parse(localStorage.getItem(key) || 'null'));
        if (v) out.push({
          ...v,
          _source: key
        })
      } catch (e) {
        window.__iCAD_ERROR_CHANNEL_V1__?.report('077-custom-toolbar-v01:29', e)
      }
    }
    try {
      const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null');
      if (legacy?.toolbars) {
        const p = normalizeState(legacy);
        out.push({
          ...makeEnvelope(p, 0),
          _source: LEGACY_KEY
        })
      }
    } catch (e) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('077-custom-toolbar-v01:29', e)
    }
    return out
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(Error('IndexedDB unavailable'));
        return
      }
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE)
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error || Error('IndexedDB open failed'))
    })
  }
  async function readDbKey(key) {
    let db;
    try {
      db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readonly'),
          q = tx.objectStore(DB_STORE).get(key);
        q.onsuccess = () => resolve(parseEnvelope(q.result));
        q.onerror = () => reject(q.error)
      })
    } catch (e) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('077 readDbKey IndexedDB 讀取失敗', e);
      return null
    } finally {
      try {
        db?.close()
      } catch (e) {
        /* 合理忽略：清理關閉，失敗無副作用 */
      }
    }
  }
  async function readDbCandidates() {
    const a = await readDbKey(DB_KEY),
      b = await readDbKey(LEGACY_DB_KEY);
    return [a && {
      ...a,
      _source: 'indexeddb:' + DB_KEY
    }, b && {
      ...b,
      _source: 'indexeddb:' + LEGACY_DB_KEY
    }].filter(Boolean)
  }
  async function writeDbEnvelope(env) {
    let db;
    try {
      db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(env, DB_KEY);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || Error('IndexedDB aborted'))
      });
      const verify = await new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readonly'),
          q = tx.objectStore(DB_STORE).get(DB_KEY);
        q.onsuccess = () => resolve(parseEnvelope(q.result));
        q.onerror = () => reject(q.error || Error('IndexedDB verify failed'))
      });
      return !!verify && Number(verify.revision || 0) === Number(env.revision || 0) && verify.checksum === env.checksum
    } catch (e) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('077 writeDbEnvelope IndexedDB 寫入失敗', e);
      return false
    } finally {
      try {
        db?.close()
      } catch (e) {
        /* 合理忽略：清理關閉，失敗無副作用 */
      }
    }
  }

  function writeLocalEnvelope(env) {
    let backupOk = false,
      legacyOk = false;
    try {
      localStorage.setItem(BACKUP_KEY, JSON.stringify(env));
      const verify = parseEnvelope(JSON.parse(localStorage.getItem(BACKUP_KEY) || 'null'));
      backupOk = !!verify && Number(verify.revision || 0) === Number(env.revision || 0) && verify.checksum === env.checksum
    } catch (e) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('077-custom-toolbar-v01:34', e)
    }
    if (backupOk) {
      try {
        localStorage.setItem(LEGACY_KEY, JSON.stringify(normalizeCustomV2(env.payload)));
        legacyOk = true
      } catch (e) {
        window.__iCAD_ERROR_CHANNEL_V1__?.report('077-custom-toolbar-v01:34', e)
      }
    }
    return {
      ok: backupOk,
      backupOk,
      legacyOk
    }
  }

  function status(m) {
    const e = dialog?.querySelector('.ctm-status');
    if (e) e.textContent = m
  }

  function iconRegistry() {
    return window.__iCAD_ICON_REGISTRY_V1__ || null
  }

  function systemButtons() {
    return iconRegistry()?.systemButtons?.() || []
  }

  function systemButton(id) {
    return iconRegistry()?.getSystemButton?.(id) || null
  }

  function systemResolver(buttonId, factory) {
    const r = state.systemIconOverrides?.[buttonId];
    return r?.asset ? {
      ...r.asset
    } : factory
  }

  function installSystemResolver() {
    const api = iconRegistry();
    if (!api?.installEffectiveResolver) throw Error('System icon resolver extension point unavailable');
    api.installEffectiveResolver(systemResolver)
  }

  function hydrateSystemIcons() {
    try {
      window.__iCAD_CORE_V1__?.toolbar?.hydrateAll?.()
    } catch (e) {
      console.error('[iCAD system icon hydrate]', e)
    }
  }

  function setState(next) {
    state = normalizeState(next);
    activeId = state.toolbars.some(t => t.id === activeId) ? activeId : (state.toolbars[0]?.id || null);
    lastCommitted = clone(state)
  }
  async function persistNow(m = '', snapshot = normalizeState(state)) {
    const env = makeEnvelope(snapshot),
      localWrite = writeLocalEnvelope(env),
      dbOk = await writeDbEnvelope(env),
      result = persistenceResult({
        dbOk,
        localOk: localWrite.ok,
        revision: env.revision
      });
    lastPersistenceResult = result;
    if (result.ok) {
      lastCommitted = clone(snapshot);
      if (m) status(m + (result.durable ? ' · durable' : ' · local backup only'));
      return result
    }
    if (lastCommitted) {
      state = clone(lastCommitted);
      activeId = state.toolbars[0]?.id || null;
      renderBars();
      hydrateSystemIcons();
      if (dialog?.isConnected) renderManager()
    }
    status('儲存失敗：Local Storage 與 IndexedDB 均不可用，已回復上次狀態');
    return result
  }

  function persist(m = '') {
    const snapshot = normalizeState(state),
      task = persistTail.then(() => persistNow(m, snapshot));
    persistTail = task.catch(() => {});
    return task
  }
  async function save(m = '') {
    return await persist(m)
  }

  function decodeSvgDataUrl(url) {
    const s = String(url || ''),
      comma = s.indexOf(',');
    if (comma < 0) return '';
    const meta = s.slice(0, comma),
      body = s.slice(comma + 1);
    try {
      return /;base64/i.test(meta) ? decodeURIComponent(escape(atob(body))) : decodeURIComponent(body)
    } catch (e) {
      return ''
    }
  }

  function validateSvgSource(source) {
    const doc = new DOMParser().parseFromString(String(source || ''), 'image/svg+xml');
    if (doc.querySelector('parsererror') || doc.documentElement?.localName !== 'svg') throw Error('SVG 格式無效');
    if (doc.querySelector('script,foreignObject,iframe,object,embed,link,meta')) throw Error('SVG 含不允許的 executable / HTML content');
    for (const n of doc.querySelectorAll('*'))
      for (const a of [...n.attributes]) {
        const k = a.name.toLowerCase(),
          v = String(a.value || '').trim();
        if (k.startsWith('on')) throw Error('SVG 事件屬性不允許');
        if ((k === 'href' || k.endsWith(':href')) && v && !v.startsWith('#')) throw Error('SVG 外部/嵌入 reference 不允許');
        if (k === 'style' && /(url\s*\(|@import|javascript:|expression\s*\()/i.test(v)) throw Error('SVG style 含不安全 reference')
      }
    for (const st of doc.querySelectorAll('style'))
      if (/(url\s*\(|@import|javascript:|expression\s*\()/i.test(st.textContent || '')) throw Error('SVG style 含不安全內容');
    const root = doc.documentElement;
    let vb = (root.getAttribute('viewBox') || '').trim().split(/[ ,]+/).map(Number);
    if (!(vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0)) {
      const w = parseFloat(root.getAttribute('width')),
        h = parseFloat(root.getAttribute('height'));
      if (!(w > 0 && h > 0)) throw Error('SVG 需要有效 viewBox 或 intrinsic dimensions');
      root.setAttribute('viewBox', `0 0 ${w} ${h}`);
      vb = [0, 0, w, h]
    }
    if (!root.getAttribute('xmlns')) root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    return {
      source: new XMLSerializer().serializeToString(root),
      viewBox: vb
    }
  }
  async function sha256(s) {
    try {
      const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s || '')));
      return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('')
    } catch (e) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('077 sha256 計算失敗', e);
      return ''
    }
  }

  function dataUrl(file) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result || ''));
      r.onerror = () => rej(r.error);
      r.readAsDataURL(file)
    })
  }
  async function analyzeSvg(source, vb) {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-10000px;top:-10000px;width:256px;height:256px;visibility:hidden;pointer-events:none';
    host.innerHTML = source;
    document.body.appendChild(host);
    try {
      const svg = host.querySelector('svg'),
        nodes = [...svg.querySelectorAll('path,rect,circle,ellipse,line,polyline,polygon,text,use,image')];
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
      for (const n of nodes) {
        try {
          const b = n.getBBox();
          if (b.width || b.height) {
            minX = Math.min(minX, b.x);
            minY = Math.min(minY, b.y);
            maxX = Math.max(maxX, b.x + b.width);
            maxY = Math.max(maxY, b.y + b.height)
          }
        } catch (e) {
          /* 合理忽略：逐元素量測探測，失敗跳過該元素 */
        }
      }
      if (!Number.isFinite(minX)) return {
        ratio: 0,
        area: 0,
        warning: 'SVG 無可量測 visible geometry'
      };
      const rw = Math.max(0, maxX - minX) / vb[2],
        rh = Math.max(0, maxY - minY) / vb[3],
        ratio = Math.max(rw, rh),
        area = rw * rh;
      return {
        ratio: +ratio.toFixed(3),
        area: +area.toFixed(3),
        warning: ratio > .94 ? '可見幾何接近 viewBox 邊界；將以 contain fit 保護 18/16 canvas' : ratio < .28 ? '可見幾何 occupancy 偏小；建議檢查 icon 視覺重量' : ''
      }
    } finally {
      host.remove()
    }
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(Error('圖片 decode 失敗'));
      im.src = src
    })
  }
  async function analyzePng(url) {
    const im = await loadImage(url),
      max = 256,
      scale = Math.min(1, max / im.naturalWidth, max / im.naturalHeight),
      w = Math.max(1, Math.round(im.naturalWidth * scale)),
      h = Math.max(1, Math.round(im.naturalHeight * scale)),
      c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d', {
      willReadFrequently: true
    });
    x.clearRect(0, 0, w, h);
    x.drawImage(im, 0, 0, w, h);
    let data;
    try {
      data = x.getImageData(0, 0, w, h).data
    } catch (e) {
      return {
        width: im.naturalWidth,
        height: im.naturalHeight,
        occupancy: {
          ratio: 1,
          area: 1,
          warning: 'PNG alpha occupancy 無法量測；仍以 contain fit 保護 canvas'
        }
      }
    }
    let minX = w,
      minY = h,
      maxX = -1,
      maxY = -1;
    for (let yy = 0; yy < h; yy++)
      for (let xx = 0; xx < w; xx++)
        if (data[(yy * w + xx) * 4 + 3] > 16) {
          minX = Math.min(minX, xx);
          minY = Math.min(minY, yy);
          maxX = Math.max(maxX, xx);
          maxY = Math.max(maxY, yy)
        } const bw = maxX >= minX ? (maxX - minX + 1) : 0,
      bh = maxY >= minY ? (maxY - minY + 1) : 0,
      ratio = Math.max(bw / w, bh / h),
      area = (bw * bh) / (w * h);
    return {
      width: im.naturalWidth,
      height: im.naturalHeight,
      occupancy: {
        ratio: +ratio.toFixed(3),
        area: +area.toFixed(3),
        warning: ratio > .94 ? 'PNG 可見像素接近邊界；將以 contain fit 保護 18/16 canvas' : ratio < .28 ? 'PNG visible occupancy 偏小；建議檢查 icon 視覺重量' : ''
      }
    }
  }
  async function assetFromSvgSource(source, name = 'icon.svg') {
    const v = validateSvgSource(source),
      occ = await analyzeSvg(v.source, v.viewBox),
      data = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(v.source);
    return {
      kind: 'svg',
      dataUrl: data,
      sourceName: text(name, 120),
      sha256: await sha256(v.source),
      intrinsicWidth: v.viewBox[2],
      intrinsicHeight: v.viewBox[3],
      occupancy: occ
    }
  }
  async function assetFromPngDataUrl(url, name = 'icon.png') {
    if (!/^data:image\/png;base64,/i.test(String(url || ''))) throw Error('PNG 格式無效');
    const a = await analyzePng(url);
    if (!(a.width > 0 && a.height > 0) || a.width > 4096 || a.height > 4096) throw Error('PNG 尺寸無效或過大');
    return {
      kind: 'png',
      dataUrl: url,
      sourceName: text(name, 120),
      sha256: await sha256(url),
      intrinsicWidth: a.width,
      intrinsicHeight: a.height,
      occupancy: a.occupancy
    }
  }
  async function validateAssetRecord(a) {
    const n = normAsset(a);
    if (!n) throw Error('Icon asset 無效');
    if (n.kind === 'svg') return await assetFromSvgSource(decodeSvgDataUrl(n.dataUrl), n.sourceName || 'icon.svg');
    return await assetFromPngDataUrl(n.dataUrl, n.sourceName || 'icon.png')
  }
  async function readAssetFile(file) {
    if (!file) throw Error('缺少檔案');
    if (file.size > MAX) throw Error('圖示過大：上限 512 KB');
    const svg = /\.svg$/i.test(file.name) || file.type === 'image/svg+xml',
      png = /\.png$/i.test(file.name) || file.type === 'image/png';
    if (!svg && !png) throw Error('只接受 SVG 或 PNG');
    if (svg) return await assetFromSvgSource(await file.text(), file.name);
    return await assetFromPngDataUrl(await dataUrl(file), file.name)
  }
  async function validateStateAssets(input) {
    const s = normalizeState(input),
      unresolved = [],
      invalid = [];
    for (const tb of s.toolbars)
      for (const b of tb.buttons)
        if (b.type === 'command' && b.icon) {
          try {
            b.icon = await validateAssetRecord(b.icon)
          } catch (e) {
            invalid.push({
              scope: 'custom',
              buttonId: b.id,
              reason: String(e.message || e)
            });
            b.icon = null
          }
        } const known = new Set(systemButtons().map(x => x.id)),
      next = {};
    for (const [id, r] of Object.entries(s.systemIconOverrides)) {
      if (!known.has(id)) {
        unresolved.push(id);
        continue
      }
      try {
        next[id] = {
          ...r,
          buttonId: id,
          asset: await validateAssetRecord(r.asset)
        }
      } catch (e) {
        invalid.push({
          scope: 'system',
          buttonId: id,
          reason: String(e.message || e)
        })
      }
    }
    s.systemIconOverrides = next;
    return {
      state: s,
      unresolved,
      invalid
    }
  }
  async function bootstrapStorage() {
    installSystemResolver();
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
    iconRegistry()?.sealFactoryBaseline?.();
    const local = readLocalCandidates(),
      db = await readDbCandidates(),
      all = [...local, ...db],
      best = all.sort((a, b) => (b.revision || 0) - (a.revision || 0) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0] || null,
      validated = await validateStateAssets(best?.payload || {
        version: 3,
        toolbars: [],
        systemIconOverrides: {}
      });
    setState(validated.state);
    persistRevision = Math.max(persistRevision, best?.revision || 0);
    if (best) {
      const env = makeEnvelope(state, Math.max(1, best.revision || 1));
      writeLocalEnvelope(env);
      await writeDbEnvelope(env)
    }
    renderBars();
    hydrateSystemIcons();
    return {
      source: best ? best._source || 'persistent' : 'empty',
      revision: persistRevision,
      toolbars: state.toolbars.length,
      systemOverrides: Object.keys(state.systemIconOverrides).length,
      unresolved: validated.unresolved,
      invalid: validated.invalid
    }
  }

  function current() {
    return state.toolbars.find(t => t.id === activeId) || state.toolbars[0] || null
  }

  function ensureDefault() {
    if (state.toolbars.length) return state.toolbars[0];
    const t = {
      id: uid('tb'),
      name: '我的工具列',
      visible: true,
      dock: 'FLOAT',
      x: 18,
      y: 18,
      buttons: []
    };
    state.toolbars.push(t);
    activeId = t.id;
    save();
    return t
  }

  function builtin(c) {
    try {
      const h = head(c),
        api = iconRegistry();
      return api?.getCommand ? String(api.getCommand(h) || '') : ''
    } catch (e) {
      return ''
    }
  }

  function fallback(c) {
    return escapeHtml((head(c) || '?').slice(0, 3))
  }

  function iconHtml(b) {
    let h = '';
    if (b?.icon?.dataUrl) {
      h = `<svg class="icad-tool-svg icad-custom-user-asset" viewBox="0 0 18 18" aria-hidden="true"><image href="${escapeHtml(b.icon.dataUrl)}" x="1" y="1" width="16" height="16" preserveAspectRatio="xMidYMid meet"/></svg>`
    } else h = builtin(b?.command || '') || '<span class="ct-fallback">' + fallback(b?.command) + '</span>';
    return '<span class="ct-icon-canvas" aria-hidden="true">' + h + '</span>'
  }

  function assetPreviewHtml(asset) {
    if (!asset) return '<span class="ct-fallback">—</span>';
    if (asset.origin === 'factory' && asset.source) return asset.source;
    if (asset.source && !asset.dataUrl) return asset.source;
    if (asset.dataUrl) return `<svg class="icad-tool-svg icad-system-user-asset" viewBox="0 0 18 18" aria-hidden="true"><image href="${escapeHtml(asset.dataUrl)}" x="1" y="1" width="16" height="16" preserveAspectRatio="xMidYMid meet"/></svg>`;
    return '<span class="ct-fallback">—</span>'
  }

  function ensureLayer() {
    if (layer?.isConnected) return layer;
    layer = document.createElement('div');
    layer.id = 'icadCustomToolbarLayer';
    wrapEl?.appendChild(layer);
    return layer
  }

  function dockIndex(tb) {
    return state.toolbars.filter(t => t.visible && t.buttons.length && t.dock === tb.dock).findIndex(t => t.id === tb.id)
  }

  function place(el, tb) {
    if (!wrapEl) return;
    const i = Math.max(0, dockIndex(tb));
    el.classList.toggle('vertical', tb.dock === 'LEFT' || tb.dock === 'RIGHT');
    if (tb.dock === 'TOP') {
      Object.assign(el.style, {
        left: '6px',
        top: (6 + i * 29) + 'px',
        right: 'auto',
        bottom: 'auto'
      })
    } else if (tb.dock === 'LEFT') {
      Object.assign(el.style, {
        left: (6 + i * 29) + 'px',
        top: '6px',
        right: 'auto',
        bottom: 'auto'
      })
    } else if (tb.dock === 'RIGHT') {
      Object.assign(el.style, {
        right: (6 + i * 29) + 'px',
        top: '6px',
        left: 'auto',
        bottom: 'auto'
      })
    } else {
      const W = wrapEl.clientWidth,
        H = wrapEl.clientHeight,
        w = el.offsetWidth || 80,
        h = el.offsetHeight || 27;
      tb.x = Math.max(4, Math.min(+tb.x || 18, Math.max(4, W - w - 4)));
      tb.y = Math.max(4, Math.min(+tb.y || 18, Math.max(4, H - h - 4)));
      Object.assign(el.style, {
        left: tb.x + 'px',
        top: tb.y + 'px',
        right: 'auto',
        bottom: 'auto'
      })
    }
  }

  function activeVisual() {
    if (!layer) return;
    const m = String(typeof S.mode !== 'undefined' ? S.mode : '').toUpperCase();
    layer.querySelectorAll('.ct-btn').forEach(b => b.classList.toggle('active', !!m && b.dataset.commandHead === m))
  }

  function renderBars() {
    const host = ensureLayer();
    if (!host) return;
    host.innerHTML = '';
    for (const tb of state.toolbars) {
      if (!tb.visible || !tb.buttons.length) continue;
      const bar = document.createElement('div');
      bar.className = 'icad-custom-toolbar';
      bar.dataset.toolbarId = tb.id;
      bar.setAttribute('role', 'toolbar');
      bar.setAttribute('aria-label', tb.name);
      const grip = document.createElement('div');
      grip.className = 'ct-grip';
      grip.dataset.tip = tb.name + ' · 拖曳移動 · 雙擊管理';
      grip.addEventListener('dblclick', () => {
        activeId = tb.id;
        openManager('custom')
      });
      grip.addEventListener('pointerdown', e => startBarDrag(e, tb, bar));
      bar.appendChild(grip);
      for (const b of tb.buttons) {
        if (b.type === 'separator') {
          const s = document.createElement('span');
          s.className = 'ct-sep';
          bar.appendChild(s);
          continue
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ct-btn';
        btn.dataset.commandHead = head(b.command);
        btn.dataset.tip = (b.tooltip || b.name || b.command) + ' (' + b.command + ')';
        btn.setAttribute('aria-label', b.tooltip || b.name || b.command);
        btn.innerHTML = iconHtml(b);
        btn.addEventListener('click', e => {
          e.preventDefault();
          e.stopPropagation();
          try {
            R.cmd(b.command)
          } catch (_) {
            window.__iCAD_ERROR_CHANNEL_V1__?.report('077-custom-toolbar-v01:69 自訂工具列命令執行失敗', _, {
              notify: true
            })
          }
          requestAnimationFrame(activeVisual)
        });
        bar.appendChild(btn)
      }
      host.appendChild(bar);
      requestAnimationFrame(() => place(bar, tb))
    }
    requestAnimationFrame(activeVisual)
  }

  function startBarDrag(e, tb, bar) {
    if (e.button !== 0) return;
    if (tb.dock !== 'FLOAT') {
      status('停靠工具列需先在管理器改為「浮動」');
      return
    }
    e.preventDefault();
    const br = bar.getBoundingClientRect(),
      wr = wrapEl.getBoundingClientRect();
    barDrag = {
      tb,
      bar,
      dx: e.clientX - br.left,
      dy: e.clientY - br.top,
      wr
    };
    document.addEventListener('pointermove', moveBar, true);
    document.addEventListener('pointerup', endBar, true)
  }

  function moveBar(e) {
    if (!barDrag) return;
    const {
      tb,
      bar,
      dx,
      dy,
      wr
    } = barDrag, w = bar.offsetWidth, h = bar.offsetHeight;
    tb.x = Math.max(4, Math.min(e.clientX - wr.left - dx, Math.max(4, wr.width - w - 4)));
    tb.y = Math.max(4, Math.min(e.clientY - wr.top - dy, Math.max(4, wr.height - h - 4)));
    bar.style.left = tb.x + 'px';
    bar.style.top = tb.y + 'px'
  }
  async function endBar() {
    if (!barDrag) return;
    const result = await save();
    if (!persistenceOk(result)) renderBars();
    barDrag = null;
    document.removeEventListener('pointermove', moveBar, true);
    document.removeEventListener('pointerup', endBar, true)
  }

  function ensureManager() {
    if (backdrop?.isConnected) return;
    backdrop = document.createElement('div');
    backdrop.id = 'icadCustomToolbarBackdrop';
    backdrop.innerHTML = `<div id="icadCustomToolbarDialog" data-mode="custom" role="dialog" aria-modal="true" aria-label="工具列與系統圖示管理器"><div class="ctm-head"><b>工具列與系統圖示管理器</b><span class="ctm-mode-tabs"><button type="button" data-mode="custom">Custom Toolbars</button><button type="button" data-mode="system">System Toolbars</button></span><span class="ctm-grow"></span><button class="ctm-close" type="button">×</button></div><div class="ctm-body ctm-custom-body"><aside class="ctm-sidebar"><div class="ctm-side-title">工具列</div><div class="ctm-list"></div><div class="ctm-side-actions"><button data-a="new" type="button">新增</button><button data-a="delete" class="danger" type="button">刪除</button></div></aside><main class="ctm-main"><div class="ctm-properties"><label>名稱</label><input class="ctm-tb-name" maxlength="60"><label class="ctm-check"><input class="ctm-tb-visible" type="checkbox">顯示</label><select class="ctm-tb-dock"><option value="FLOAT">浮動</option><option value="TOP">畫布上緣</option><option value="LEFT">畫布左緣</option><option value="RIGHT">畫布右緣</option></select></div><div class="ctm-section-title"><span>按鈕</span><span class="ctm-grow"></span><button data-a="add" type="button">新增按鈕</button><button data-a="sep" type="button">加入分隔線</button></div><div class="ctm-button-list"></div><div class="ctm-editor"><label>按鈕名稱</label><input class="ctm-btn-name" maxlength="60"><div class="ctm-icon-zone"><div>自訂圖示</div><div class="ctm-preview-wrap"><div class="ctm-preview-big"></div><div class="ctm-preview-real"></div></div><button data-a="icon" type="button">上傳 SVG / PNG</button><div class="ctm-icon-note">放大預覽 + 18 px canvas / 16 px visible target。SVG 禁止 script / foreignObject / event / external references。單檔上限 512 KB。</div><input class="ctm-icon-file" type="file" accept="image/svg+xml,.svg,image/png,.png" hidden></div><label>Command</label><input class="ctm-btn-command" maxlength="240" placeholder="例如 FILLET 或 LAYER REF"><label>Tooltip</label><input class="ctm-btn-tooltip" maxlength="120"><div class="ctm-editor-actions"><button data-a="builtin" type="button">使用內建圖示</button><button data-a="cancel" type="button">取消</button><button data-a="save" class="primary" type="button">儲存按鈕</button></div></div></main></div><div class="ctm-system-body"><aside class="ctm-system-sidebar"><div class="ctm-side-title">System Families</div><div class="ctm-system-family-list"></div></aside><main class="ctm-system-main"><div class="ctm-system-buttons"></div><section class="ctm-system-detail"><div class="ctm-section-title">System Button</div><div class="ctm-system-previews"><div><small>Factory Default</small><div class="ctm-system-factory-preview"></div></div><div><small>Current Effective</small><div class="ctm-system-effective-preview"></div></div></div><div class="ctm-system-fields"><label>Name</label><input data-sys="name" readonly><label>Stable Button ID</label><input data-sys="id" readonly><label>Command</label><input data-sys="command" readonly><label>Tooltip</label><input data-sys="tooltip" readonly><label>Toolbar / Family</label><input data-sys="family" readonly><label>Factory Default Icon</label><input data-sys="factory" readonly><label>Override Status</label><input data-sys="status" readonly></div><div class="ctm-system-upload"><button data-a="sys-icon" type="button">Upload SVG / PNG</button><input class="ctm-system-icon-file" type="file" accept="image/svg+xml,.svg,image/png,.png" hidden><span class="ctm-system-asset-note"></span></div><div class="ctm-editor-actions"><button data-a="sys-restore" type="button">Restore Default</button><span class="ctm-grow"></span><button data-a="sys-save" class="primary" type="button">Save Override</button></div></section></main></div><div class="ctm-foot"><span class="ctm-status">Factory icons remain immutable; overrides only change effective visual assets.</span><span class="ctm-grow"></span><button data-a="export" type="button">匯出備份</button><button data-a="import" type="button">匯入備份</button><input class="ctm-import-file" type="file" accept="application/json,.json" hidden><button data-a="close" class="primary" type="button">完成</button></div></div>`;
    document.body.appendChild(backdrop);
    dialog = backdrop.querySelector('#icadCustomToolbarDialog');
    const q = s => dialog.querySelector(s);
    q('.ctm-close').onclick = closeManager;
    q('[data-a="close"]').onclick = closeManager;
    q('[data-a="new"]').onclick = newToolbar;
    q('[data-a="delete"]').onclick = deleteToolbar;
    q('[data-a="add"]').onclick = () => openEditor();
    q('[data-a="sep"]').onclick = addSep;
    q('[data-a="icon"]').onclick = () => q('.ctm-icon-file').click();
    q('[data-a="builtin"]').onclick = () => {
      pendingIcon = null;
      preview()
    };
    q('[data-a="cancel"]').onclick = closeEditor;
    q('[data-a="save"]').onclick = saveEditor;
    q('[data-a="export"]').onclick = exportPackage;
    q('[data-a="import"]').onclick = () => q('.ctm-import-file').click();
    q('.ctm-import-file').onchange = importPackage;
    q('.ctm-icon-file').onchange = readIcon;
    q('.ctm-tb-name').onchange = props;
    q('.ctm-tb-visible').onchange = props;
    q('.ctm-tb-dock').onchange = props;
    q('[data-a="sys-icon"]').onclick = () => q('.ctm-system-icon-file').click();
    q('.ctm-system-icon-file').onchange = readSystemIcon;
    q('[data-a="sys-save"]').onclick = saveSystemOverride;
    q('[data-a="sys-restore"]').onclick = restoreSystemDefault;
    dialog.querySelectorAll('.ctm-mode-tabs [data-mode]').forEach(b => b.onclick = () => setManagerMode(b.dataset.mode));
    backdrop.addEventListener('mousedown', e => {
      if (e.target === backdrop) closeManager()
    });
    document.addEventListener('keydown', e => {
      const back = backdrop;
      if (!back || back.style.display === 'none' || !back.isConnected) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeManager();
        return
      }
      if (e.key !== 'Tab') return;
      const items = [...back.querySelectorAll('button, input, select, textarea, [tabindex]')].filter(el => !el.disabled && el.tabIndex >= 0 && el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0],
        last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !back.contains(document.activeElement))) {
        e.preventDefault();
        last.focus()
      } else if (!e.shiftKey && (document.activeElement === last || !back.contains(document.activeElement))) {
        e.preventDefault();
        first.focus()
      }
    }, true);
  }

  function setManagerMode(m) {
    managerMode = m === 'system' ? 'system' : 'custom';
    if (dialog) {
      dialog.dataset.mode = managerMode;
      dialog.querySelectorAll('.ctm-mode-tabs [data-mode]').forEach(b => b.classList.toggle('active', b.dataset.mode === managerMode))
    }
    if (managerMode === 'system') renderSystemManager();
    else renderManager()
  }

  function openManager(mode = 'custom') {
    ensureManager();
    if (mode !== 'system') ensureDefault();
    if (!state.toolbars.some(t => t.id === activeId)) activeId = state.toolbars[0]?.id || null;
    backdrop.style.display = 'flex';
    setManagerMode(mode);
    status(mode === 'system' ? '選擇正式 System Button → Upload → Save Override；Command / binding / order 全部唯讀' : '上傳 SVG / PNG → 預覽 → 指定 Command → 儲存為自訂按鈕');
    dialog.querySelector('.ctm-close')?.focus()
  }

  function closeManager() {
    if (backdrop) backdrop.style.display = 'none';
    closeEditor();
    pendingSystemIcon = null;
    renderBars()
  }

  function renderManager() {
    if (!dialog || managerMode !== 'custom') return;
    const list = dialog.querySelector('.ctm-list');
    list.innerHTML = '';
    for (const tb of state.toolbars) {
      const r = document.createElement('div');
      r.className = 'ctm-toolbar-item' + (tb.id === activeId ? ' selected' : '');
      r.innerHTML = '<span class="ctm-eye">' + (tb.visible ? '●' : '○') + '</span><span class="ctm-toolbar-name">' + escapeHtml(tb.name) + '</span>';
      r.onclick = () => {
        activeId = tb.id;
        editId = null;
        pendingIcon = null;
        renderManager()
      };
      list.appendChild(r)
    }
    const tb = current();
    dialog.querySelector('.ctm-tb-name').value = tb?.name || '';
    dialog.querySelector('.ctm-tb-visible').checked = !!tb?.visible;
    dialog.querySelector('.ctm-tb-dock').value = tb?.dock || 'FLOAT';
    renderList();
    if (!editId) closeEditor(false)
  }
  async function newToolbar() {
    let i = 1,
      n = '我的工具列';
    while (state.toolbars.some(t => t.name === n)) n = '我的工具列 ' + (++i);
    const t = {
      id: uid('tb'),
      name: n,
      visible: true,
      dock: 'FLOAT',
      x: 18 + state.toolbars.length * 12,
      y: 18 + state.toolbars.length * 12,
      buttons: []
    };
    state.toolbars.push(t);
    activeId = t.id;
    const result = await save('已新增工具列');
    if (!persistenceOk(result)) {
      renderManager();
      renderBars();
      return
    }
    renderManager();
    renderBars()
  }
  async function deleteToolbar() {
    const tb = current();
    if (!tb || !confirm('刪除「' + tb.name + '」？')) return;
    state.toolbars = state.toolbars.filter(t => t.id !== tb.id);
    activeId = state.toolbars[0]?.id || null;
    editId = null;
    pendingIcon = null;
    const result = await save('工具列已刪除');
    if (!persistenceOk(result)) {
      renderManager();
      renderBars();
      return
    }
    renderManager();
    renderBars()
  }
  async function props() {
    const tb = current();
    if (!tb) return;
    tb.name = text(dialog.querySelector('.ctm-tb-name').value, 60) || '我的工具列';
    tb.visible = dialog.querySelector('.ctm-tb-visible').checked;
    tb.dock = dialog.querySelector('.ctm-tb-dock').value;
    const result = await save('工具列設定已儲存');
    if (!persistenceOk(result)) {
      renderManager();
      renderBars();
      return
    }
    renderManager();
    renderBars()
  }

  function renderList() {
    const list = dialog.querySelector('.ctm-button-list'),
      tb = current();
    list.innerHTML = '';
    if (!tb?.buttons.length) {
      list.innerHTML = '<div class="ctm-empty">尚未建立按鈕。按「新增按鈕」後可上傳 SVG / PNG。</div>';
      return
    }
    tb.buttons.forEach((b, i) => {
      const r = document.createElement('div');
      r.className = 'ctm-button-row' + (b.type === 'separator' ? ' ctm-separator-row' : '');
      r.draggable = true;
      r.dataset.i = i;
      if (b.type === 'separator') r.innerHTML = '<span>⋮⋮</span><span class="ctm-separator-line"></span><button class="row-action danger" data-del type="button">刪除</button><span></span>';
      else r.innerHTML = '<span class="ctm-mini-icon">' + iconHtml(b) + '</span><span class="ctm-row-name">' + escapeHtml(b.name) + '</span><span class="ctm-row-command">' + escapeHtml(b.command) + '</span><button class="row-action" data-edit type="button">編輯</button><button class="row-action danger" data-del type="button">×</button>';
      r.ondragstart = () => {
        rowDrag = i;
        r.classList.add('dragging')
      };
      r.ondragend = () => {
        rowDrag = null;
        r.classList.remove('dragging')
      };
      r.ondragover = e => {
        e.preventDefault();
        r.classList.add('drop-target')
      };
      r.ondragleave = () => r.classList.remove('drop-target');
      r.ondrop = async e => {
        e.preventDefault();
        r.classList.remove('drop-target');
        if (rowDrag === null || rowDrag === i) return;
        const m = tb.buttons.splice(rowDrag, 1)[0];
        tb.buttons.splice(i, 0, m);
        const result = await save('按鈕順序已更新');
        if (!persistenceOk(result)) {
          renderManager();
          renderBars();
          return
        }
        renderList();
        renderBars()
      };
      r.querySelector('[data-del]')?.addEventListener('click', async e => {
        e.stopPropagation();
        tb.buttons.splice(i, 1);
        const result = await save('項目已刪除');
        if (!persistenceOk(result)) {
          renderManager();
          renderBars();
          return
        }
        renderList();
        renderBars()
      });
      r.querySelector('[data-edit]')?.addEventListener('click', () => openEditor(b.id));
      list.appendChild(r)
    })
  }
  async function addSep() {
    const tb = current() || ensureDefault();
    tb.buttons.push({
      id: uid('sep'),
      type: 'separator'
    });
    const result = await save('已加入分隔線');
    if (!persistenceOk(result)) {
      renderManager();
      renderBars();
      return
    }
    renderList();
    renderBars()
  }

  function openEditor(id = null) {
    const tb = current() || ensureDefault(),
      b = id ? tb.buttons.find(x => x.id === id && x.type === 'command') : null;
    editId = id;
    pendingIcon = b?.icon ? {
      ...b.icon
    } : null;
    dialog.querySelector('.ctm-btn-name').value = b?.name || '';
    dialog.querySelector('.ctm-btn-command').value = b?.command || '';
    dialog.querySelector('.ctm-btn-tooltip').value = b?.tooltip || '';
    dialog.querySelector('.ctm-editor').classList.add('open');
    dialog.querySelector('.ctm-icon-file').value = '';
    preview(b?.command || '')
  }

  function closeEditor(clear = true) {
    if (!dialog) return;
    dialog.querySelector('.ctm-editor').classList.remove('open');
    if (clear) {
      editId = null;
      pendingIcon = null
    }
  }

  function preview(c) {
    if (!dialog) return;
    c = c !== undefined ? c : dialog.querySelector('.ctm-btn-command').value;
    const b = {
        command: c,
        icon: pendingIcon
      },
      h = iconHtml(b);
    dialog.querySelector('.ctm-preview-big').innerHTML = h;
    dialog.querySelector('.ctm-preview-real').innerHTML = h
  }
  async function readIcon(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      pendingIcon = await readAssetFile(f);
      preview();
      status((pendingIcon.occupancy?.warning || '圖示已載入') + ' · 請確認 18 px canvas / 16 px visible target 後儲存')
    } catch (err) {
      pendingIcon = null;
      preview();
      status('圖示載入失敗：' + (err?.message || err))
    } finally {
      e.target.value = ''
    }
  }
  async function saveEditor() {
    const tb = current();
    if (!tb) return;
    const n = text(dialog.querySelector('.ctm-btn-name').value, 60),
      c = text(dialog.querySelector('.ctm-btn-command').value, 240),
      tip = text(dialog.querySelector('.ctm-btn-tooltip').value, 120);
    if (!c) {
      status('Command 不可空白');
      return
    }
    let b = editId ? tb.buttons.find(x => x.id === editId && x.type === 'command') : null;
    if (!b) {
      b = {
        id: uid('btn'),
        type: 'command'
      };
      tb.buttons.push(b)
    }
    Object.assign(b, {
      name: n || head(c) || 'Command',
      command: c,
      tooltip: tip || c,
      icon: pendingIcon ? clone(pendingIcon) : null
    });
    const result = await save('自訂按鈕已儲存');
    if (!persistenceOk(result)) {
      renderManager();
      renderBars();
      return
    }
    closeEditor();
    renderList();
    renderBars();
    status('自訂按鈕已儲存')
  }

  function families() {
    return [...new Set(systemButtons().map(x => x.family))]
  }

  function renderSystemManager() {
    if (!dialog || managerMode !== 'system') return;
    const fams = families();
    if (!fams.includes(systemFamily)) systemFamily = fams[0] || '';
    const fl = dialog.querySelector('.ctm-system-family-list');
    fl.innerHTML = '';
    for (const f of fams) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ctm-system-family' + (f === systemFamily ? ' active' : '');
      b.textContent = f;
      b.onclick = () => {
        systemFamily = f;
        systemButtonId = null;
        pendingSystemIcon = null;
        renderSystemManager()
      };
      fl.appendChild(b)
    }
    const all = systemButtons().filter(x => x.family === systemFamily),
      bl = dialog.querySelector('.ctm-system-buttons');
    bl.innerHTML = '';
    if (!systemButtonId || !all.some(x => x.id === systemButtonId)) systemButtonId = all[0]?.id || null;
    for (const m of all) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'ctm-system-button' + (m.id === systemButtonId ? ' selected' : '');
      const eff = iconRegistry()?.getEffectiveSystemIcon?.(m.id),
        ov = !!state.systemIconOverrides[m.id];
      row.innerHTML = `<span class="ctm-mini-icon">${assetPreviewHtml(eff)}</span><span><b>${escapeHtml(m.name)}</b><small>${escapeHtml(m.command||'N/A')}</small></span><em>${ov?'Override':'Factory'}</em>`;
      row.onclick = () => {
        systemButtonId = m.id;
        pendingSystemIcon = null;
        renderSystemManager()
      };
      bl.appendChild(row)
    }
    renderSystemDetail()
  }

  function renderSystemDetail() {
    if (!dialog) return;
    const m = systemButton(systemButtonId),
      api = iconRegistry(),
      factory = m ? api?.getFactorySystemIcon?.(m.id) : null,
      effective = m ? api?.getEffectiveSystemIcon?.(m.id) : null,
      ov = m ? state.systemIconOverrides[m.id] : null;
    const set = (k, v) => {
      const e = dialog.querySelector(`[data-sys="${k}"]`);
      if (e) e.value = v || ''
    };
    set('name', m?.name);
    set('id', m?.id);
    set('command', m?.command || 'N/A');
    set('tooltip', m?.tooltip);
    set('family', m ? `${m.toolbar} / ${m.family}` : '');
    set('factory', m?.factoryRef);
    set('status', ov ? 'USER OVERRIDE' : 'FACTORY DEFAULT');
    dialog.querySelector('.ctm-system-factory-preview').innerHTML = assetPreviewHtml(factory);
    dialog.querySelector('.ctm-system-effective-preview').innerHTML = assetPreviewHtml(pendingSystemIcon || effective);
    const note = dialog.querySelector('.ctm-system-asset-note');
    if (note) note.textContent = pendingSystemIcon ? `${pendingSystemIcon.kind.toUpperCase()} · ${pendingSystemIcon.intrinsicWidth||'?'}×${pendingSystemIcon.intrinsicHeight||'?'} · occupancy ${pendingSystemIcon.occupancy?.ratio??'?'}${pendingSystemIcon.occupancy?.warning?' · '+pendingSystemIcon.occupancy.warning:''}` : ov ? `${ov.asset.kind.toUpperCase()} · persisted override` : 'No override; factory asset is active';
    const saveBtn = dialog.querySelector('[data-a="sys-save"]');
    if (saveBtn) saveBtn.disabled = !m || !pendingSystemIcon;
    const restoreBtn = dialog.querySelector('[data-a="sys-restore"]');
    if (restoreBtn) restoreBtn.disabled = !m || !ov
  }
  async function readSystemIcon(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      pendingSystemIcon = await readAssetFile(f);
      renderSystemDetail();
      status('System override asset 已驗證；Save Override 後只更新原 system button visual asset')
    } catch (err) {
      pendingSystemIcon = null;
      renderSystemDetail();
      status('System icon 載入失敗：' + (err?.message || err))
    } finally {
      e.target.value = ''
    }
  }
  async function setSystemOverride(buttonId, asset, message = 'System icon override 已儲存') {
    const m = systemButton(buttonId);
    if (!m) throw Error('Unknown system button ID: ' + buttonId);
    const clean = await validateAssetRecord(asset);
    const before = clone(state);
    state.systemIconOverrides[buttonId] = {
      buttonId,
      asset: clean,
      updatedAt: new Date().toISOString(),
      schemaVersion: 1
    };
    const result = await save(message);
    if (!persistenceOk(result)) {
      state = before;
      hydrateSystemIcons();
      return false
    }
    hydrateSystemIcons();
    return true
  }
  async function saveSystemOverride() {
    if (!systemButtonId || !pendingSystemIcon) return;
    try {
      if (await setSystemOverride(systemButtonId, pendingSystemIcon)) {
        pendingSystemIcon = null;
        renderSystemManager();
        status('Override 已儲存並立即套用到原 system button')
      }
    } catch (e) {
      status('Override 儲存失敗：' + (e?.message || e))
    }
  }
  async function restoreSystemDefaultById(buttonId, message = 'System icon 已還原 Factory Default') {
    if (!systemButton(buttonId)) throw Error('Unknown system button ID: ' + buttonId);
    if (!state.systemIconOverrides[buttonId]) {
      hydrateSystemIcons();
      return true
    }
    const before = clone(state);
    delete state.systemIconOverrides[buttonId];
    const result = await save(message);
    if (!persistenceOk(result)) {
      state = before;
      hydrateSystemIcons();
      return false
    }
    hydrateSystemIcons();
    return true
  }
  async function restoreSystemDefault() {
    if (!systemButtonId) return;
    try {
      if (await restoreSystemDefaultById(systemButtonId)) {
        pendingSystemIcon = null;
        renderSystemManager();
        status('Override record 已刪除；Factory Default 重新解析完成')
      }
    } catch (e) {
      status('Restore Default 失敗：' + (e?.message || e))
    }
  }
  async function clearSystemOverrides() {
    const before = clone(state);
    state.systemIconOverrides = {};
    const result = await save('全部 System Icon Overrides 已清除');
    if (!persistenceOk(result)) {
      state = before;
      hydrateSystemIcons();
      return false
    }
    hydrateSystemIcons();
    if (dialog?.isConnected && managerMode === 'system') renderSystemManager();
    return true
  }

  function makeExportPackage() {
    const payload = normalizeState(state);
    return {
      format: 'iCAD Custom UI Package',
      schema: 'icad.customUI.package.v2',
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      checksum: checksumPayload(payload),
      payload
    }
  }

  function exportPackage() {
    const pkg = makeExportPackage(),
      blob = new Blob([JSON.stringify(pkg, null, 2)], {
        type: 'application/json'
      }),
      a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'iCAD_Custom_UI_' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
    status('Custom Toolbars + System Icon Overrides 備份已匯出')
  }
  async function importPackageObject(pkg) {
    let candidate;
    if (pkg?.schema === 'icad.customUI.package.v2' && pkg.payload && pkg.checksum === checksumPayload(normalizeState(pkg.payload))) candidate = normalizeState(pkg.payload);
    else if (pkg?.schema === 'icad.customToolbars.package.v1' && pkg.payload && pkg.checksum === checksumPayload(normalizeCustomV2(pkg.payload))) candidate = {
      ...normalizeState(state),
      toolbars: normalizeCustomV2(pkg.payload).toolbars
    };
    else throw Error('備份檔校驗失敗');
    const validated = await validateStateAssets(candidate),
      before = clone(state);
    setState(validated.state);
    const result = await persist('Custom UI 備份已匯入');
    if (!persistenceOk(result)) {
      setState(before);
      renderBars();
      hydrateSystemIcons();
      if (dialog?.isConnected) renderManager();
      return {
        ok: false,
        unresolved: validated.unresolved,
        invalid: validated.invalid
      }
    }
    renderBars();
    hydrateSystemIcons();
    if (dialog?.isConnected) {
      if (managerMode === 'system') renderSystemManager();
      else renderManager()
    }
    lastImportResult = {
      ok: true,
      unresolved: validated.unresolved,
      invalid: validated.invalid
    };
    if (validated.unresolved.length) status(`匯入完成；${validated.unresolved.length} 個不存在的 System Button ID 已 skipped`);
    return lastImportResult
  }
  async function importPackage(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const r = await importPackageObject(JSON.parse(await f.text()));
      if (!r.ok) throw Error('持久化失敗')
    } catch (err) {
      status('匯入失敗：' + (err?.message || err))
    } finally {
      e.target.value = ''
    }
  }

  function patchMenu() {
    try {
      const tools = menuDefs?.['工具(T)'];
      if (Array.isArray(tools) && !tools.some(x => Array.isArray(x) && x[1] === 'CUSTOMTOOLBAR')) tools.push('-', ['自訂工具列…', 'CUSTOMTOOLBAR'])
    } catch (e) {
      /* 合理忽略：可選選單注入，失敗不影響既有選單 */
    }
  }

  function registerCoreHooks() {
    const core = window.__iCAD_CORE_V1__;
    if (!core?.command?.register || !core?.mode?.after) throw Error('iCAD Core Bus unavailable');
    core.command.register('custom-toolbar-manager', ctx => {
      if (['CUSTOMTOOLBAR', 'TOOLBARMAN', 'CTOOLBAR'].includes(ctx.head)) {
        openManager('custom');
        try {
          log('CUSTOMTOOLBAR: manager opened')
        } catch (e) {
          /* 合理忽略：就緒/狀態訊息輸出失敗不影響功能 */
        }
        return core.HANDLED
      }
      if (['SYSTEMICONS', 'ICONOVERRIDE', 'SYSTEMTOOLBARS'].includes(ctx.head)) {
        openManager('system');
        try {
          log('SYSTEMICONS: manager opened')
        } catch (e) {
          /* 合理忽略：就緒/狀態訊息輸出失敗不影響功能 */
        }
        return core.HANDLED
      }
      return core.PASS
    }, 1000);
    core.mode.after('custom-toolbar-active-visual', () => requestAnimationFrame(() => {
      activeVisual();
      hydrateSystemIcons()
    }), -100)
  }

  function systemQa() {
    const api = iconRegistry(),
      buttons = systemButtons(),
      ids = buttons.map(x => x.id),
      factory = api?.factoryIntegrity?.() || {},
      overrides = state.systemIconOverrides;
    return {
      registered: buttons.length,
      uniqueIds: new Set(ids).size,
      allStableIds: ids.every(x => /^sys:/.test(x)),
      factoryCount: factory.count || 0,
      factoryIntegrity: factory.intact === true,
      factoryHash: factory.hash || '',
      overrideCount: Object.keys(overrides).length,
      allOverrideIdsValid: Object.keys(overrides).every(id => ids.includes(id)),
      namespaces: {
        customToolbars: Array.isArray(state.toolbars),
        systemIconOverrides: !!state.systemIconOverrides,
        factorySystemIcons: factory.count > 0
      },
      families: [...new Set(buttons.map(x => x.family))],
      gridTokens: {
        cell: getComputedStyle(document.documentElement).getPropertyValue('--icad-toolbar-cell').trim(),
        button: getComputedStyle(document.documentElement).getPropertyValue('--icad-toolbar-button').trim(),
        rail: getComputedStyle(document.documentElement).getPropertyValue('--icad-rail-total').trim()
      }
    }
  }

  function exposeApi() {
    const common = {
      version: V,
      open: openManager,
      render: renderBars,
      state: () => clone(state),
      persistenceStatus: PERSISTENCE_STATUS,
      persist: () => persist('Custom UI 已同步'),
      exportPackage,
      exportData: () => clone(makeExportPackage()),
      importData: pkg => importPackageObject(pkg),
      storageState: () => ({
        schema: 3,
        revision: persistRevision,
        localBackup: readLocalCandidates().length > 0,
        lastCommitted: !!lastCommitted,
        lastResult: lastPersistenceResult,
        lastImport: lastImportResult
      }),
      qa: () => ({
        toolbarCount: state.toolbars.length,
        visibleCount: state.toolbars.filter(t => t.visible && t.buttons.length).length,
        buttonCount: state.toolbars.reduce((n, t) => n + t.buttons.filter(b => b.type === 'command').length, 0),
        customIconCount: state.toolbars.reduce((n, t) => n + t.buttons.filter(b => b.type === 'command' && b.icon?.dataUrl).length, 0),
        storageSchema: 3,
        system: systemQa(),
        gridTokens: systemQa().gridTokens
      })
    };
    window.__iCAD_CUSTOM_TOOLBAR_V01__ = common;
    window.__iCAD_SYSTEM_ICON_OVERRIDE_V01__ = {
      version: 'iCAD System Icon Override v0.1',
      open: () => openManager('system'),
      list: () => systemButtons(),
      get: id => ({
        meta: systemButton(id),
        override: state.systemIconOverrides[id] ? clone(state.systemIconOverrides[id]) : null,
        factory: iconRegistry()?.getFactorySystemIcon?.(id) || null,
        effective: iconRegistry()?.getEffectiveSystemIcon?.(id) || null
      }),
      setOverride: (id, asset) => setSystemOverride(id, asset),
      restoreDefault: id => restoreSystemDefaultById(id),
      clearOverrides: () => clearSystemOverrides(),
      exportData: () => clone(makeExportPackage()),
      importData: pkg => importPackageObject(pkg),
      factoryIntegrity: () => iconRegistry()?.factoryIntegrity?.() || null,
      qa: systemQa,
      persistence: () => common.storageState()
    }
  }
  if (wrapEl) {
    ensureLayer();
    patchMenu();
    registerCoreHooks();
    exposeApi();
    bootstrapStorage().then(async info => {
      try {
        console.info('[iCAD Custom UI storage]', info)
      } catch (e) {
        /* 合理忽略：就緒/狀態訊息輸出失敗不影響功能 */
      }
      await window.__iCAD_UI_STARTUP_GATE_V2__?.settle?.('storage-and-ui-ready')
    }).catch(async err => {
      console.error('[iCAD Custom UI bootstrap]', err);
      await window.__iCAD_UI_STARTUP_GATE_V2__?.settle?.('storage-bootstrap-error')
    });
    window.addEventListener('resize', () => requestAnimationFrame(renderBars));
    document.title = 'iCAD | System Icon Override Candidate';
    try {
      log(V + ' ready · Custom Toolbars + generic System Icon governance · frozen grid untouched')
    } catch (e) {
      /* 合理忽略：就緒/狀態訊息輸出失敗不影響功能 */
    }
  } else {
    window.__iCAD_UI_STARTUP_GATE_V2__?.settle?.('no-wrap')
  }
})();
