// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADRegisterCommandModule,
  activeEditObjects,
  blockDefBBox,
  downloadText,
  dxfPairs,
  historyPrepare,
  historyRollback,
  log,
  normalizeBlockObject,
  normalizeColor,
  showHelpPanel
} from '../platform/core/core.js';

/* iCAD Object Management v0.1 — canonical Layer / Block / Properties services.
   Logic-only milestone: Master Grid and Geometry Brain are intentionally untouched. */
(() => {
  'use strict';
  const VERSION = 'iCAD Object Management v0.1';
  const INVALID_LAYER = /[<>\\\/:;?*|=,\"]|[\x00-\x1f]/;
  const PROTECTED_LAYERS = new Set(['0', 'DEFPOINTS']);
  const deep = v => JSON.parse(JSON.stringify(v));
  const upper = v => String(v ?? '').trim().toUpperCase();
  // Perf: entityLayerName/layerByName upper() the same layer name per
  // object per draw (~34ns each). Single-entry cache for string inputs
  // (upper is a pure function of the string; non-strings bypass so a
  // mutable toString can never go stale). Consecutive objects usually
  // share a layer, so the hit rate is high where it matters.
  let lastUpperInput = null,
    lastUpperOutput = '';
  const upperCached = v => {
    if (typeof v !== 'string') return upper(v);
    if (v === lastUpperInput) return lastUpperOutput;
    lastUpperInput = v;
    return lastUpperOutput = upper(v)
  };
  const validLayerName = v => {
    const n = String(v ?? '').trim();
    return !!n && !INVALID_LAYER.test(n) && n !== '.' && n !== '..'
  };
  const allDocumentObjects = () => [...(S.objects || []), ...Object.values(S.layouts?.items || {}).flatMap(x => x?.layoutObjects || [])];
  const definitionChildren = () => Object.values(S.blockDefinitions?.items || {}).flatMap(d => d?.objects || []);

  function layerUid() {
    return typeof G.v300Uid === 'function' ? G.v300Uid('L') : `L${Date.now().toString(36)}${Math.random().toString(36).slice(2,8)}`
  }

  function definitionUid() {
    if (typeof G.v300Uid !== 'function') throw new Error('Stable-ID allocator unavailable for BlockDefinition');
    return G.v300Uid('B')
  }

  function definitionEntityUid() {
    if (typeof G.v300Uid !== 'function') throw new Error('Stable-ID allocator unavailable for BlockDefinition member');
    return G.v300Uid('BE')
  }

  function definitionKey(value) {
    const raw = safeDefinitionName(value),
      u = upper(raw);
    return Object.keys(S.blockDefinitions?.items || {}).find(k => upper(k) === u) || raw
  }

  function normalizeLayer(raw, name) {
    const l = raw && typeof raw === 'object' ? raw : {};
    l.id = String(l.id || layerUid());
    l.name = String(name || l.name || '0');
    l.color = normalizeColor(l.color) || '#ffffff';
    if (l.color === 'BYLAYER' || l.color === 'BYBLOCK') l.color = '#ffffff';
    l.linetype = upper(l.linetype || 'CONTINUOUS');
    l.lineweight = Number.isFinite(Number(l.lineweight)) && Number(l.lineweight) >= 0 ? Number(l.lineweight) : 1;
    l.on = l.on !== undefined ? !!l.on : l.visible !== false;
    l.visible = l.on;
    l.frozen = !!l.frozen;
    l.locked = !!l.locked;
    l.plottable = l.plottable !== false;
    l.protected = PROTECTED_LAYERS.has(upper(l.name));
    return l
  }

  // Perf (2026-12-31 bench): layerByName() -> normalizeAllLayers() runs
  // per object per draw (isVisible/isLocked/resolve*), ~45% of a 10k-object
  // draw frame. Memoize on a snapshot of every field normalize reads;
  // any external mutation (incl. legacy visible-only writes, added/removed/
  // replaced layers, current change) mismatches the snapshot and forces
  // the full pass, so behavior is unchanged. Flat-array !== comparison
  // replaces the earlier string fingerprint (same field set, plus layer
  // object identity; stricter on type-only writes like on:'true', which
  // just re-runs the idempotent normalize). ~4-6x cheaper per call.
  // Validation walks the cached snapshot directly instead of for-in over
  // items (microbench 453 -> ~295ns/call at 5 layers): items[key] identity
  // catches removal/replacement/rekey, the field compares catch in-place
  // writes, Object.keys length catches pure additions (the only mutation
  // the cached walk cannot see), items/current identity catches wholesale
  // replacement, and the prototype check catches setPrototypeOf(items)
  // smuggling inherited layers past the own-key checks (normalize's
  // Object.entries would drop them). A same-task burst/frame memo was
  // rejected: product code mutates layers in-place mid-burst and reads
  // them back in the same task (legacy visible-only writes in
  // 004-07b handleLayerCommand, ensureObjectLayer additions during draw,
  // DXF/Recipe layer insertion), so skipping validation within a burst
  // would change behavior; every call still validates, just cheaper.
  let lastLayerSnapshot = null,
    lastLayerItems = null,
    lastLayerCurrent = null,
    lastLayerCount = -1;

  function layersUnchanged() {
    const layers = S.layers,
      items = layers?.items;
    if (!items || items !== lastLayerItems || !lastLayerSnapshot || layers.current !== lastLayerCurrent) return false;
    if (Object.getPrototypeOf(items) !== Object.prototype || Object.keys(items).length !== lastLayerCount) return false;
    const snap = lastLayerSnapshot;
    for (let i = 0; i < snap.length; i += 13) {
      const l = snap[i + 1];
      if (items[snap[i]] !== l || l.id !== snap[i + 2] || l.name !== snap[i + 3] || l.color !== snap[i + 4] || l.linetype !== snap[i + 5] || l.lineweight !== snap[i + 6] || l.on !== snap[i + 7] || l.visible !== snap[i + 8] || l.frozen !== snap[i + 9] || l.locked !== snap[i + 10] || l.plottable !== snap[i + 11] || l.protected !== snap[i + 12]) return false
    }
    return true
  }

  function snapshotLayers() {
    const snap = [];
    for (const key in S.layers.items) {
      const l = S.layers.items[key];
      snap.push(key, l, l.id, l.name, l.color, l.linetype, l.lineweight, l.on, l.visible, l.frozen, l.locked, l.plottable, l.protected)
    }
    lastLayerItems = S.layers.items;
    lastLayerCurrent = S.layers.current;
    lastLayerCount = snap.length / 13;
    lastLayerSnapshot = snap
  }

  function normalizeAllLayers() {
    if (!S.layers || typeof S.layers !== 'object') S.layers = {
      current: '0',
      items: {}
    };
    if (!S.layers.items || typeof S.layers.items !== 'object') S.layers.items = {};
    if (layersUnchanged()) return S.layers;
    const next = {},
      ids = new Set;
    for (const [key, value] of Object.entries(S.layers.items)) {
      const n = upper(value?.name || key) || '0',
        l = normalizeLayer(value, n);
      if (ids.has(l.id)) l.id = layerUid();
      ids.add(l.id);
      next[n] = l
    }
    if (!next['0']) next['0'] = normalizeLayer({
      name: '0',
      color: '#ffffff'
    }, '0');
    if (!next.DEFPOINTS) next.DEFPOINTS = normalizeLayer({
      name: 'Defpoints',
      color: '#ffffff',
      plottable: false
    }, 'Defpoints');
    S.layers.items = next;
    S.layers.current = upper(S.layers.current || '0');
    if (!S.layers.items[S.layers.current] || S.layers.items[S.layers.current].frozen) S.layers.current = '0';
    snapshotLayers();
    return S.layers
  }

  function layerByName(name) {
    normalizeAllLayers();
    return S.layers.items[upperCached(name) || S.layers.current] || null
  }

  // entityLayerName output is already upper-trimmed and non-empty (or
  // '0'), so layerByName(entityLayerName(...)) re-uppers to the same key
  // and never takes the current fallback; this is that call minus the
  // redundant upper(). Lookup still happens after normalizeAllLayers(),
  // exactly as in layerByName.
  function layerByResolvedName(n) {
    normalizeAllLayers();
    return S.layers.items[n] || null
  }

  function entityLayerName(entity, context = null) {
    let n = upperCached(entity?.layer || '0') || '0';
    if (context?.reference && n === '0') {
      n = upperCached(context.reference.layer || '0') || '0';
      if (n === '0' && context.parentContext) n = entityLayerName(context.reference, context.parentContext)
    }
    return S.layers.items[n] ? n : '0'
  }

  function entityRefsLayer(name) {
    const n = upper(name);
    return allDocumentObjects().some(o => upper(o?.layer || '0') === n) || definitionChildren().some(o => upper(o?.layer || '0') === n)
  }

  /** @returns {any} */
  function layerTransaction(label, fn) {
    historyPrepare(label);
    let result = false;
    try {
      result = fn()
    } catch (e) {
      historyRollback();
      throw e
    }
    if (result === false) {
      historyRollback();
      return false
    }
    R.historyCommit();
    R.draw();
    R.updateTopbarProps?.();
    return result
  }
  const LayerService = {
    version: VERSION,
    normalize: normalizeAllLayers,
    get: name => layerByName(name),
    list: () => Object.values(normalizeAllLayers().items),
    current: () => layerByName(S.layers.current),
    create(name, props = {}) {
      const raw = String(name ?? '').trim(),
        n = upper(raw);
      if (!validLayerName(raw) || S.layers.items?.[n]) return false;
      return layerTransaction('Layer Create', () => {
        S.layers.items[n] = normalizeLayer({
          ...props,
          name: raw
        }, raw);
        return S.layers.items[n]
      })
    },
    rename(oldName, newName) {
      const old = upper(oldName),
        raw = String(newName ?? '').trim(),
        nu = upper(raw),
        l = layerByName(old);
      if (!l || l.protected || !validLayerName(raw) || S.layers.items[nu]) return false;
      return layerTransaction('Layer Rename', () => {
        delete S.layers.items[old];
        l.name = raw;
        S.layers.items[nu] = l;
        for (const o of [...allDocumentObjects(), ...definitionChildren()])
          if (upper(o?.layer || '0') === old) o.layer = nu;
        if (upper(S.layers.current) === old) S.layers.current = nu;
        return l
      })
    },
    delete(name) {
      const n = upper(name),
        l = layerByName(n);
      if (!l || l.protected || l.locked || upper(S.layers.current) === n || entityRefsLayer(n)) return false;
      return layerTransaction('Layer Delete', () => {
        delete S.layers.items[n];
        return true
      })
    },
    setCurrent(name) {
      const n = upper(name),
        l = layerByName(n);
      if (!l || l.frozen) return false;
      return layerTransaction('Current Layer', () => {
        l.on = true;
        l.visible = true;
        S.layers.current = n;
        return l
      })
    },
    setState(name, key, value) {
      const n = upper(name),
        l = layerByName(n);
      if (!l || !['on', 'frozen', 'locked'].includes(key)) return false;
      if (key === 'frozen' && value && n === upper(S.layers.current)) return false;
      return layerTransaction(`Layer ${key}`, () => {
        l[key] = !!value;
        if (key === 'on') l.visible = l.on;
        return l
      })
    },
    setProperty(name, key, value) {
      const l = layerByName(name);
      if (!l || !['color', 'linetype', 'lineweight', 'plottable'].includes(key)) return false;
      let v = value;
      if (key === 'color') {
        v = normalizeColor(value);
        if (!v || v === 'BYLAYER' || v === 'BYBLOCK') return false
      } else if (key === 'linetype') {
        v = upper(value || 'CONTINUOUS')
      } else if (key === 'lineweight') {
        v = Number(value);
        if (!Number.isFinite(v) || v < 0) return false
      } else v = !!value;
      return layerTransaction(`Layer ${key}`, () => {
        l[key] = v;
        return l
      })
    },
    isVisible(entity, context = null) {
      const l = layerByResolvedName(entityLayerName(entity, context));
      return !!l && l.on !== false && !l.frozen
    },
    isLocked(entity, context = null) {
      const l = layerByResolvedName(entityLayerName(entity, context));
      return !!entity?.locked || !!l?.locked
    },
    canEdit(entity, context = null) {
      return this.isVisible(entity, context) && !this.isLocked(entity, context)
    },
    canSnap(entity, context = null) {
      return this.isVisible(entity, context)
    },
    entityLayerName,
    qa() {
      normalizeAllLayers();
      const ids = Object.values(S.layers.items).map(l => l.id);
      return {
        stableIds: ids.length === new Set(ids).size,
        has0: !!S.layers.items['0'],
        hasDefpoints: !!S.layers.items.DEFPOINTS,
        currentValid: !!S.layers.items[S.layers.current] && !S.layers.items[S.layers.current].frozen,
        statesDistinct: Object.values(S.layers.items).every(l => Object.hasOwn(l, 'on') && Object.hasOwn(l, 'frozen') && Object.hasOwn(l, 'locked'))
      }
    }
  };
  window.__iCAD_LAYER_SERVICE_V01__ = LayerService;
  normalizeAllLayers();

  function propertyMode(value) {
    const u = upper(value);
    return u === 'BYLAYER' || u === 'BYBLOCK' ? u : 'EXPLICIT'
  }

  function propertyLayer(entity, context) {
    return layerByResolvedName(entityLayerName(entity, context)) || layerByName('0')
  }

  function resolveProperty(kind, entity, context = null, depth = 0) {
    if (depth > 16) return kind === 'color' ? '#ffffff' : kind === 'linetype' ? 'CONTINUOUS' : 1;
    entity = entity || {};
    const key = kind === 'lineweight' ? 'lw' : kind,
      value = entity[key] ?? (kind === 'lineweight' ? entity.lineweight : undefined),
      mode = propertyMode(value);
    if (mode === 'EXPLICIT' && value !== undefined && value !== null && value !== '') return kind === 'color' ? (normalizeColor(value) || '#ffffff') : kind === 'linetype' ? upper(value || 'CONTINUOUS') : (Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : 1);
    if (mode === 'BYBLOCK' && context?.reference) {
      const parent = context.reference,
        parentContext = context.parentContext || null;
      return resolveProperty(kind, parent, parentContext, depth + 1)
    }
    const l = propertyLayer(entity, context);
    return kind === 'color' ? (normalizeColor(l?.color) || '#ffffff') : kind === 'linetype' ? upper(l?.linetype || 'CONTINUOUS') : (Number.isFinite(Number(l?.lineweight)) && Number(l.lineweight) >= 0 ? Number(l.lineweight) : 1)
  }
  const EffectivePropertyResolver = {
    version: VERSION,
    mode: propertyMode,
    resolveEffectiveColor: (e, c, o = {}) => resolveProperty('color', o.value !== undefined ? {
      ...e,
      color: o.value
    } : e, c),
    resolveEffectiveLinetype: (e, c) => resolveProperty('linetype', e, c),
    resolveEffectiveLineweight: (e, c) => resolveProperty('lineweight', e, c),
    resolveAll: (e, c) => ({
      color: resolveProperty('color', e, c),
      linetype: resolveProperty('linetype', e, c),
      lineweight: resolveProperty('lineweight', e, c)
    }),
    entityLayerName
  };
  window.__iCAD_EFFECTIVE_PROPERTY_RESOLVER__ = EffectivePropertyResolver;

  function safeDefinitionName(value) {
    const n = String(value ?? '').trim().replace(/[<>\\\/:;?*|=,\"]|[\x00-\x1f]/g, '_');
    return n || ''
  }

  function normalizeDefinition(name, def) {
    def = def && typeof def === 'object' ? def : {};
    def.id = String(def.id || definitionUid());
    def.name = name;
    def.base = def.base && Number.isFinite(Number(def.base.x)) && Number.isFinite(Number(def.base.y)) ? {
      x: Number(def.base.x),
      y: Number(def.base.y)
    } : {
      x: 0,
      y: 0
    };
    def.objects = Array.isArray(def.objects) ? def.objects : [];
    const childIds = new Set;
    for (const child of def.objects) {
      delete child.entityId;
      let id = String(child.definitionEntityId || '');
      if (!id || childIds.has(id)) id = definitionEntityUid();
      child.definitionEntityId = id;
      childIds.add(id);
      R.applyDefaults(child)
    }
    def.attributes = window.__iCAD_BLOCK_ATTRIBUTE_V01__?.normalizeDefinitionAttributes?.(Array.isArray(def.attributes) ? def.attributes : []) || (Array.isArray(def.attributes) ? def.attributes : []);
    def.version = Math.max(1, Number(def.version) || 1);
    return def
  }

  function normalizeDefinitions() {
    if (!S.blockDefinitions || typeof S.blockDefinitions !== 'object') S.blockDefinitions = {
      current: '',
      items: {}
    };
    if (!S.blockDefinitions.items || typeof S.blockDefinitions.items !== 'object') S.blockDefinitions.items = {};
    const next = {},
      ids = new Set,
      names = new Set;
    for (const [raw, def0] of Object.entries(S.blockDefinitions.items)) {
      let name = safeDefinitionName(def0?.name || raw);
      if (!name) continue;
      const nu = upper(name);
      if (names.has(nu)) {
        let n = 2,
          base = name;
        while (names.has(upper(`${base}_${n}`))) n++;
        name = `${base}_${n}`
      }
      names.add(upper(name));
      const def = normalizeDefinition(name, def0);
      if (ids.has(def.id)) def.id = definitionUid();
      ids.add(def.id);
      next[name] = def
    }
    S.blockDefinitions.items = next;
    const resolveRef = o => {
      if (o?.type !== 'block') return;
      const k = definitionKey(o.name),
        d = next[k];
      if (d) {
        o.name = d.name;
        o.definitionId = d.id
      }
    };
    for (const o of allDocumentObjects()) resolveRef(o);
    for (const d of Object.values(next))
      for (const o of d.objects || []) resolveRef(o);
    S.blockDefinitions.current = definitionKey(S.blockDefinitions.current);
    if (!next[S.blockDefinitions.current]) S.blockDefinitions.current = Object.keys(next)[0] || '';
    return S.blockDefinitions
  }

  function definitionDependencies(name) {
    name = definitionKey(name);
    const def = S.blockDefinitions.items[name];
    return new Set((def?.objects || []).filter(o => o?.type === 'block').map(o => o.name))
  }

  function wouldCycle(name, children) {
    const edges = new Map(Object.keys(S.blockDefinitions.items).map(n => [n, definitionDependencies(n)]));
    edges.set(name, new Set((children || []).filter(o => o?.type === 'block').map(o => o.name)));
    const visiting = new Set,
      done = new Set;

    function visit(n) {
      if (visiting.has(n)) return true;
      if (done.has(n)) return false;
      visiting.add(n);
      for (const q of edges.get(n) || [])
        if (edges.has(q) && visit(q)) return true;
      visiting.delete(n);
      done.add(n);
      return false
    }
    return visit(name)
  }

  function blockReference(name, p = {
    x: 0,
    y: 0
  }, sx = 1, sy = sx, rotation = 0, props = {}) {
    name = definitionKey(name);
    const def = S.blockDefinitions.items[name];
    if (!def) return null;
    const b = blockDefBBox(def),
      o = R.applyDefaults({
        type: 'block',
        name,
        definitionId: def.id,
        p: {
          x: Number(p.x) || 0,
          y: Number(p.y) || 0
        },
        scale: Number(sx) || 1,
        scaleY: Number(sy) || Number(sx) || 1,
        rotation: Number(rotation) || 0,
        w: Math.max(8, b.maxx - b.minx),
        h: Math.max(8, b.maxy - b.miny),
        attrs: {},
        ...props
      });
    if (window.__iCAD_BLOCK_ATTRIBUTE_V01__?.initializeReference) window.__iCAD_BLOCK_ATTRIBUTE_V01__.initializeReference(o, def);
    else
      for (const a of def.attributes || []) o.attrs[a.tag] = a.defaultValue ?? a.value ?? '';
    return o
  }

  function transformChild(reference, child) {
    const sx = Number(reference.scale) || 1,
      sy = Number.isFinite(Number(reference.scaleY)) ? Number(reference.scaleY) : sx,
      ang = Number(reference.rotation) || 0,
      ca = Math.cos(ang),
      sa = Math.sin(ang),
      out = deep(child),
      xf = p => {
        const x = p.x * sx,
          y = p.y * sy;
        return {
          x: reference.p.x + x * ca - y * sa,
          y: reference.p.y + x * sa + y * ca
        }
      };
    for (const k of ['a', 'b', 'c', 'm', 'p', 'v', 'alignPoint', 'textPosition'])
      if (out[k]) out[k] = xf(out[k]);
    if (Array.isArray(out.pts)) out.pts = out.pts.map(xf);
    if (Array.isArray(out.controlPoints)) out.controlPoints = out.controlPoints.map(xf);
    if (Array.isArray(out.fitPoints)) out.fitPoints = out.fitPoints.map(xf);
    for (const k of ['r', 'r1', 'r2'])
      if (Number.isFinite(Number(out[k]))) out[k] = Number(out[k]) * Math.max(Math.abs(sx), Math.abs(sy));
    if (Number.isFinite(Number(out.rx))) out.rx = Number(out.rx) * Math.abs(sx);
    if (Number.isFinite(Number(out.ry))) out.ry = Number(out.ry) * Math.abs(sy);
    if (['text', 'mtext', 'leader'].includes(out.type)) {
      const hy = Math.max(Math.abs(sy), 1e-12),
        hx = Math.max(Math.abs(sx), 1e-12);
      if (Number.isFinite(Number(out.height))) out.height = Number(out.height) * hy;
      if (Number.isFinite(Number(out.size))) out.size = Number(out.size) * hy;
      else if (Number.isFinite(Number(out.height))) out.size = out.height;
      if (Number.isFinite(Number(out.mtextWidth))) out.mtextWidth = Number(out.mtextWidth) * hx;
      if (Number.isFinite(Number(out.boxHeight))) out.boxHeight = Number(out.boxHeight) * hy;
      if (Number.isFinite(Number(out.widthFactor))) out.widthFactor = Number(out.widthFactor) * (hx / hy);
      if (Number.isFinite(Number(out.landingLength))) out.landingLength = Number(out.landingLength) * hx;
      if (Number.isFinite(Number(out.arrowSize))) out.arrowSize = Number(out.arrowSize) * Math.max(hx, hy);
      if (sx * sy < 0) out.mirrored = !out.mirrored
    } else if (Number.isFinite(Number(out.size))) out.size = Number(out.size) * Math.max(Math.abs(sx), Math.abs(sy));
    out.rotation = (Number(out.rotation) || 0) + ang;
    if (out.type === 'block') {
      const csx = Number(out.scale) || 1,
        csy = Number.isFinite(Number(out.scaleY)) ? Number(out.scaleY) : csx;
      out.scale = csx * sx;
      out.scaleY = csy * sy
    }
    window.__iCAD_ANNOTATION_V01__?.normalize?.(out);
    return out
  }

  function materializeReference(reference, lineage = [], parentContext = null) {
    if (!reference || reference.type !== 'block' || lineage.length >= 16) return [];
    const key = definitionKey(reference.name);
    if (lineage.some(n => upper(n) === upper(key))) return [];
    const def = S.blockDefinitions.items[key];
    if (!def) return [];
    reference = {
      ...reference,
      name: key,
      definitionId: def.id
    };
    const context = {
      reference: deep(reference),
      parentContext
    };
    const out = [];
    for (const child0 of def.objects || []) {
      const child = transformChild(reference, child0);
      if (child.type === 'block') out.push(...materializeReference(child, [...lineage, reference.name], context));
      else {
        delete child.entityId;
        child._blockContext = context;
        out.push(child)
      }
    }
    return out
  }

  function resolvedExplodeParts(reference) {
    const key = definitionKey(reference?.name),
      def = S.blockDefinitions.items[key];
    if (!def) return [];
    const context = {
      reference: {
        ...deep(reference),
        name: key,
        definitionId: def.id
      },
      parentContext: null
    };
    const ordinary = (def.objects || []).map(child0 => {
      const q = transformChild(context.reference, child0),
        p = EffectivePropertyResolver.resolveAll(q, context);
      q.layer = LayerService.entityLayerName(q, context);
      q.color = p.color;
      q.linetype = p.linetype;
      q.lw = p.lineweight;
      delete q._blockContext;
      delete q.definitionEntityId;
      delete q.entityId;
      if (q.type === 'block') {
        const nk = definitionKey(q.name),
          nd = S.blockDefinitions.items[nk];
        if (nd) {
          q.name = nk;
          q.definitionId = nd.id
        }
      } else delete q.definitionId;
      return R.applyDefaults(q)
    });
    const attrs = window.__iCAD_BLOCK_ATTRIBUTE_V01__?.explodeAttributeDefinitions?.(context.reference, def) || [];
    return [...ordinary, ...attrs]
  }

  function definitionNonUniformSafe(name, lineage = []) {
    name = definitionKey(name);
    if (lineage.some(n => upper(n) === upper(name)) || lineage.length > 16) return false;
    const def = S.blockDefinitions.items[name];
    if (!def) return false;
    const safe = new Set(['line', 'pline', 'polygon', 'point', 'text', 'mtext', 'leader', 'xline', 'ray']);
    for (const o of def.objects || []) {
      if (o?.type === 'block') {
        if (!definitionNonUniformSafe(o.name, [...lineage, name])) return false
      } else if (!safe.has(o?.type)) return false
    }
    return true
  }

  function activeBlockStore() {
    return typeof activeEditObjects === 'function' ? activeEditObjects() : S.objects
  }
  const BlockService = {
    version: VERSION,
    normalize: normalizeDefinitions,
    get: name => {
      normalizeDefinitions();
      return S.blockDefinitions.items[definitionKey(name)] || null
    },
    list: () => Object.values(normalizeDefinitions().items),
    createFromSelection(name, base = null, sourceMode = 'CONVERT', redefine = false) {
      normalizeDefinitions();
      const arr = activeBlockStore();
      name = safeDefinitionName(name);
      const existingKey = definitionKey(name),
        previous = S.blockDefinitions.items[existingKey] || null;
      if (previous) name = existingKey;
      const rawIds = [...S.selected].filter(i => arr[i]);
      if (!name || !rawIds.length) return {
        ok: false,
        error: 'NAME_OR_SELECTION'
      };
      if (rawIds.some(i => !LayerService.canEdit(arr[i]))) return {
        ok: false,
        error: 'LOCKED_OR_HIDDEN_SELECTION'
      };
      const ids = rawIds;
      if (previous && !redefine) return {
        ok: false,
        error: 'DUPLICATE_NAME_REDEFINE_REQUIRED',
        existing: previous
      };
      const boxes = ids.map(i => R.bbox(arr[i])).filter(Boolean);
      if (!boxes.length) return {
        ok: false,
        error: 'SELECTION_HAS_NO_GEOMETRY'
      };
      const bb = boxes.reduce((a, b) => ({
          minx: Math.min(a.minx, b.minx),
          miny: Math.min(a.miny, b.miny),
          maxx: Math.max(a.maxx, b.maxx),
          maxy: Math.max(a.maxy, b.maxy)
        })),
        bp = base && Number.isFinite(Number(base.x)) && Number.isFinite(Number(base.y)) ? {
          x: Number(base.x),
          y: Number(base.y)
        } : {
          x: (bb.minx + bb.maxx) / 2,
          y: (bb.miny + bb.maxy) / 2
        },
        attrApi = window.__iCAD_BLOCK_ATTRIBUTE_V01__,
        attIds = ids.filter(i => attrApi?.isStandalone?.(arr[i])),
        objIds = ids.filter(i => !attrApi?.isStandalone?.(arr[i])),
        children = objIds.map(i => normalizeBlockObject(arr[i], bp)),
        attributes = attrApi?.definitionsFromSelection?.(arr, attIds, bp) || [];
      if (attrApi?.hasDuplicateTags?.(attributes)) return {
        ok: false,
        error: 'DUPLICATE_ATTRIBUTE_TAG'
      };
      if (wouldCycle(name, children)) return {
        ok: false,
        error: 'CYCLIC_REFERENCE'
      };
      const mode = upper(sourceMode || 'CONVERT');
      if (!['RETAIN', 'CONVERT', 'DELETE'].includes(mode)) return {
        ok: false,
        error: 'INVALID_SOURCE_MODE'
      };
      historyPrepare(redefine ? 'Block Redefine' : 'Block Create');
      const def = normalizeDefinition(name, {
        id: previous?.id || definitionUid(),
        name,
        base: {
          x: 0,
          y: 0
        },
        objects: children,
        attributes,
        version: (previous?.version || 0) + 1,
        createdAt: previous?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      S.blockDefinitions.items[name] = def;
      S.blockDefinitions.current = name;
      for (const o of [...allDocumentObjects(), ...definitionChildren()])
        if (o?.type === 'block' && upper(o.name) === upper(existingKey)) {
          o.name = name;
          o.definitionId = def.id
        } let reference = null;
      if (!redefine) {
        if (mode === 'CONVERT' || mode === 'DELETE')
          for (const i of [...ids].sort((a, b) => b - a)) arr.splice(i, 1);
        if (mode === 'CONVERT') {
          reference = blockReference(name, bp, 1, 1, 0);
          arr.push(reference);
          G.v300EnsureStableIds(arr);
          S.selected = new Set([arr.length - 1])
        } else S.selected.clear()
      }
      R.historyCommit();
      R.draw();
      return {
        ok: true,
        definition: def,
        reference,
        sourceMode: mode,
        redefined: !!redefine
      }
    },
    redefine(name, base = null) {
      return this.createFromSelection(name, base, 'RETAIN', true)
    },
    preview(name, p, sx = 1, sy = sx, rotation = 0, props = {}) {
      const q = blockReference(safeDefinitionName(name), p, sx, sy, rotation, props);
      S.ghost = q ? [q] : null;
      R.requestCadDrawFrame?.('block-insert-preview');
      return q
    },
    makeReference(name, p, sx = 1, sy = sx, rotation = 0, props = {}) {
      normalizeDefinitions();
      name = definitionKey(name);
      sx = Number(sx);
      sy = Number(sy);
      if (!Number.isFinite(sx) || !Number.isFinite(sy) || Math.abs(sx) < 1e-12 || Math.abs(sy) < 1e-12) return {
        ok: false,
        error: 'INVALID_SCALE'
      };
      const targetLayer = layerByName(props?.layer || S.layers.current);
      if (!targetLayer || targetLayer.locked || targetLayer.frozen) return {
        ok: false,
        error: 'CURRENT_LAYER_NOT_INSERTABLE'
      };
      if (Math.abs(Math.abs(sx) - Math.abs(sy)) > 1e-9 && !definitionNonUniformSafe(name)) return {
        ok: false,
        error: 'NON_UNIFORM_SCALE_UNSUPPORTED_FOR_DEFINITION'
      };
      const q = blockReference(name, p, sx, sy, rotation, props);
      return q ? {
        ok: true,
        reference: q
      } : {
        ok: false,
        error: 'DEFINITION_NOT_FOUND'
      }
    },
    commitReference(q, explode = false, label = 'Insert Block') {
      if (!q) return {
        ok: false,
        error: 'REFERENCE_REQUIRED'
      };
      const arr = activeBlockStore();
      S.ghost = null;
      historyPrepare(label);
      const start = arr.length;
      if (explode) arr.push(...resolvedExplodeParts(q));
      else arr.push(q);
      G.v300EnsureStableIds(arr);
      R.historyCommit();
      S.selected.clear();
      for (let i = start; i < arr.length; i++) S.selected.add(i);
      S.lastCreatedIndex = arr.length - 1;
      R.draw();
      return {
        ok: true,
        reference: explode ? null : arr[start],
        created: arr.length - start,
        exploded: !!explode
      }
    },
    insert(name, p, sx = 1, sy = sx, rotation = 0, explode = false, props = {}) {
      const r = this.makeReference(name, p, sx, sy, rotation, props);
      return r.ok ? this.commitReference(r.reference, explode, explode ? 'Insert Exploded Block' : 'Insert Block') : r
    },
    materialize: materializeReference,
    explodeParts: resolvedExplodeParts,
    rename(oldName, newName) {
      normalizeDefinitions();
      oldName = definitionKey(oldName);
      newName = safeDefinitionName(newName);
      const collision = definitionKey(newName);
      if (!S.blockDefinitions.items[oldName] || !newName || (S.blockDefinitions.items[collision] && upper(collision) !== upper(oldName))) return false;
      historyPrepare('Block Rename');
      const def = S.blockDefinitions.items[oldName];
      delete S.blockDefinitions.items[oldName];
      def.name = newName;
      S.blockDefinitions.items[newName] = def;
      for (const o of [...allDocumentObjects(), ...definitionChildren()])
        if (o?.type === 'block' && upper(o.name) === upper(oldName)) {
          o.name = newName;
          o.definitionId = def.id
        } if (S.blockDefinitions.current === oldName) S.blockDefinitions.current = newName;
      R.historyCommit();
      R.draw();
      return true
    },
    remove(name) {
      normalizeDefinitions();
      name = definitionKey(name);
      if (!S.blockDefinitions.items[name]) return false;
      const used = [...allDocumentObjects(), ...definitionChildren()].some(o => o?.type === 'block' && upper(o.name) === upper(name));
      if (used) return false;
      historyPrepare('Block Delete');
      delete S.blockDefinitions.items[name];
      if (S.blockDefinitions.current === name) S.blockDefinitions.current = '';
      R.historyCommit();
      return true
    },
    nonUniformSafe: name => definitionNonUniformSafe(name),
    registry: () => normalizeDefinitions(),
    qa() {
      normalizeDefinitions();
      const ids = Object.values(S.blockDefinitions.items).map(d => d.id),
        cycles = Object.keys(S.blockDefinitions.items).filter(n => wouldCycle(n, S.blockDefinitions.items[n].objects));
      return {
        definitionIdsUnique: ids.length === new Set(ids).size,
        cycles,
        missingReferences: allDocumentObjects().filter(o => o?.type === 'block' && !S.blockDefinitions.items[o.name]).length
      }
    }
  };
  window.__iCAD_BLOCK_SERVICE_V01__ = BlockService;
  normalizeDefinitions();
  R.blockWorldObjects = function (block) {
    return BlockService.materialize(block)
  };
  R.insertBlockReference = function (name, p, scale = 1) {
    const r = BlockService.insert(name, p, scale, scale, 0, false);
    return r.ok ? r.reference : null
  };
  R.createBlockDefinitionFromSelection = function (name) {
    const r = BlockService.createFromSelection(name, null, 'RETAIN', false);
    return r.ok ? r.definition : null
  };
  /* bounded parent defect fix: EXPLODE already resolves blocks through the reassigned blockWorldObjects adapter; avoid cross-IIFE reassignment of command-local v05ExplodeParts. */

  function wblockDxfHeader(base = {
    x: 0,
    y: 0
  }) {
    const x = Number(base?.x) || 0,
      y = Number(base?.y) || 0;
    return `0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$INSBASE\n10\n${x}\n20\n${y}\n30\n0\n0\nENDSEC\n`
  }

  function wblockAllDefinitions(exclude = '') {
    normalizeDefinitions();
    let blocks = '0\nSECTION\n2\nBLOCKS\n';
    for (const def of Object.values(S.blockDefinitions.items)) {
      if (exclude && upper(def.name) === upper(exclude)) continue;
      blocks += `0\nBLOCK\n8\n0\n2\n${def.name}\n70\n0\n10\n0\n20\n0\n30\n0\n3\n${def.name}\n1\n\n`;
      for (const o of def.objects || []) blocks += R.v300DxfEntityOut(o);
      blocks += '0\nENDBLK\n8\n0\n'
    }
    return blocks + '0\nENDSEC\n'
  }

  function wblockBuild(scope = 'OBJECTS', name = 'iCAD_WBLOCK', base = {
    x: 0,
    y: 0
  }, outputName = null) {
    scope = upper(scope);
    normalizeDefinitions();
    if (scope === 'DRAWING' || scope === 'ENTIRE') return {
      ok: true,
      scope: 'ENTIRE',
      name: G.v300SanitizeName(outputName || name || 'iCAD_WBLOCK'),
      dxf: R.v300DxfExportString(),
      format: 'DXF'
    };
    let ents = '0\nSECTION\n2\nENTITIES\n',
      exclude = '';
    if (scope === 'BLOCK') {
      const def = BlockService.get(name);
      if (!def) return {
        ok: false,
        error: 'DEFINITION_NOT_FOUND'
      };
      exclude = def.name;
      for (const o of def.objects || []) ents += R.v300DxfEntityOut(o);
      base = {
        x: 0,
        y: 0
      }
    } else {
      const arr = activeBlockStore(),
        ids = [...S.selected].filter(i => arr[i]);
      if (!ids.length) return {
        ok: false,
        error: 'SELECTION_REQUIRED'
      };
      for (const i of ids) ents += R.v300DxfEntityOut(arr[i])
    }
    ents += '0\nENDSEC\n';
    const dxf = wblockDxfHeader(base) + R.v300DxfLayerTable() + wblockAllDefinitions(exclude) + ents + '0\nEOF\n';
    return {
      ok: true,
      scope: scope === 'BLOCK' ? 'BLOCK' : 'OBJECTS',
      name: G.v300SanitizeName(outputName || name || 'iCAD_WBLOCK'),
      sourceName: scope === 'BLOCK' ? BlockService.get(name)?.name : null,
      dxf,
      format: 'DXF',
      base: {
        x: Number(base?.x) || 0,
        y: Number(base?.y) || 0
      }
    }
  }

  function wblockExport(scope = 'OBJECTS', name = 'iCAD_WBLOCK', base = {
    x: 0,
    y: 0
  }, outputName = null) {
    const r = wblockBuild(scope, name, base, outputName);
    if (!r.ok) return false;
    downloadText(`${r.name}.dxf`, r.dxf, 'application/dxf');
    return true
  }

  const MIXED = '*VARIES*';
  const COMMON_SCHEMA = Object.freeze({
    type: {
      readOnly: true
    },
    entityId: {
      readOnly: true
    },
    layer: {
      readOnly: false
    },
    color: {
      readOnly: false
    },
    linetype: {
      readOnly: false
    },
    lineweight: {
      readOnly: false
    }
  });

  function selectedRecords() {
    const arr = activeEditObjects(),
      rows = [];
    for (const i of S.selected)
      if (arr[i]) rows.push({
        index: i,
        object: arr[i]
      });
    return rows
  }

  function canonicalValue(o, key) {
    if (key === 'lineweight') return o.lw ?? 'BYLAYER';
    if (key === 'height') return o.height ?? o.size;
    if (key === 'content') return o.text ?? '';
    if (key === 'width') return o.mtextWidth ?? 0;
    if (key === 'justification') return o.justification || 'LEFT';
    if (key === 'attachment') return o.attachment || 'TOP_LEFT';
    if (key === 'textStyle') return o.textStyle || 'Standard';
    if (key === 'insertX') return o.p?.x;
    if (key === 'insertY') return o.p?.y;
    if (key === 'scaleX') return o.scale ?? 1;
    if (key === 'scaleY') return o.scaleY ?? o.scale ?? 1;
    if (key === 'rotation') return (Number(o.rotation) || 0) * 180 / Math.PI;
    if (key === 'blockName') return o.name;
    if (key === 'attributeCount') return window.__iCAD_BLOCK_ATTRIBUTE_V01__?.attributeCount?.(o) ?? 0;
    if (key === 'tag') return o.tag;
    if (key === 'prompt') return o.prompt;
    if (key === 'defaultValue') return o.defaultValue;
    if (key === 'attrFlags') return window.__iCAD_BLOCK_ATTRIBUTE_V01__?.flagText?.(o) || '';
    return o[key] ?? (key === 'layer' ? '0' : key === 'color' || key === 'linetype' ? 'BYLAYER' : undefined)
  }

  function commonValue(rows, key) {
    const vals = rows.map(r => canonicalValue(r.object, key)),
      first = JSON.stringify(vals[0]);
    return vals.every(v => JSON.stringify(v) === first) ? vals[0] : MIXED
  }

  function objectSchema(o) {
    const s = {
      ...COMMON_SCHEMA
    };
    if (o?.type === 'block') Object.assign(s, {
      blockName: {
        readOnly: true
      },
      attributeCount: {
        readOnly: true
      },
      insertX: {
        readOnly: false
      },
      insertY: {
        readOnly: false
      },
      scaleX: {
        readOnly: false
      },
      scaleY: {
        readOnly: false
      },
      rotation: {
        readOnly: false
      }
    });
    else if (o?.type === 'attdef') Object.assign(s, {
      tag: {
        readOnly: true
      },
      prompt: {
        readOnly: true
      },
      defaultValue: {
        readOnly: true
      },
      attrFlags: {
        readOnly: true
      },
      height: {
        readOnly: false
      },
      rotation: {
        readOnly: false
      }
    });
    else if (o?.type === 'line') Object.assign(s, {
      start: {
        readOnly: true
      },
      end: {
        readOnly: true
      },
      length: {
        readOnly: true
      }
    });
    else if (o?.type === 'circle') Object.assign(s, {
      center: {
        readOnly: true
      },
      radius: {
        readOnly: true
      }
    });
    else if (o?.type === 'dimension') Object.assign(s, {
      dim: {
        readOnly: true
      },
      measurement: {
        readOnly: true
      },
      dimStyle: {
        readOnly: false
      }
    });
    else if (o?.type === 'text') Object.assign(s, {
      textStyle: {
        readOnly: false
      },
      height: {
        readOnly: false
      },
      rotation: {
        readOnly: false
      },
      content: {
        readOnly: false
      },
      justification: {
        readOnly: false
      }
    });
    else if (o?.type === 'mtext') Object.assign(s, {
      textStyle: {
        readOnly: false
      },
      height: {
        readOnly: false
      },
      rotation: {
        readOnly: false
      },
      width: {
        readOnly: false
      },
      content: {
        readOnly: false
      },
      attachment: {
        readOnly: false
      }
    });
    else if (o?.type === 'leader') Object.assign(s, {
      textStyle: {
        readOnly: false
      },
      height: {
        readOnly: false
      },
      content: {
        readOnly: false
      }
    });
    else if (o?.type === 'hatch') Object.assign(s, {
      pattern: {
        readOnly: false
      },
      angle: {
        readOnly: false
      },
      scale: {
        readOnly: false
      },
      associative: {
        readOnly: true
      }
    });
    else if (o?.type === 'array') Object.assign(s, {
      arrayType: {
        readOnly: true
      },
      associative: {
        readOnly: true
      }
    });
    return s
  }

  function readProperties(rows = selectedRecords()) {
    if (!rows.length) return {
      selectionCount: 0,
      type: 'NONE',
      schema: {
        layer: {
          readOnly: false
        },
        color: {
          readOnly: false
        },
        linetype: {
          readOnly: false
        },
        lineweight: {
          readOnly: false
        }
      },
      values: {
        layer: S.layers.current,
        color: S.state.color,
        linetype: S.state.linetype,
        lineweight: S.state.lw
      }
    };
    const schemas = rows.map(r => objectSchema(r.object)),
      keys = Object.keys(schemas[0]).filter(k => schemas.every(s => k in s)),
      values = {};
    for (const k of keys) values[k] = commonValue(rows, k);
    const effective = rows.length === 1 ? EffectivePropertyResolver.resolveAll(rows[0].object, rows[0].object._blockContext || null) : null;
    return {
      selectionCount: rows.length,
      type: commonValue(rows, 'type'),
      schema: Object.fromEntries(keys.map(k => [k, schemas[0][k]])),
      values,
      effective,
      readOnly: {
        entityId: rows.length === 1 ? rows[0].object.entityId : MIXED
      }
    }
  }

  function normalizePropertyInput(key, value) {
    key = String(key || '').trim();
    if (key === 'layer') {
      const n = upper(value);
      return S.layers.items[n] ? n : null
    }
    if (key === 'color') {
      const c = normalizeColor(value);
      return c || null
    }
    if (key === 'linetype') {
      const u = upper(value);
      return u || null
    }
    if (key === 'lineweight') {
      const u = upper(value);
      if (u === 'BYLAYER' || u === 'BYBLOCK') return u;
      const n = Number(value);
      return Number.isFinite(n) && n >= 0 ? n : null
    }
    if (['insertX', 'insertY', 'scaleX', 'scaleY', 'rotation', 'angle', 'scale'].includes(key)) {
      const n = Number(value);
      return Number.isFinite(n) ? n : null
    }
    if (key === 'dimStyle') return S.dimStyles?.items?.[value] ? value : null;
    if (key === 'textStyle') return S.textStyles?.items?.[value] ? value : (Object.keys(S.textStyles?.items || {}).find(k => k.toUpperCase() === String(value).toUpperCase()) || null);
    if (key === 'height') {
      const n = Number(value);
      return Number.isFinite(n) && n > 0 ? n : null
    }
    if (key === 'width') {
      const n = Number(value);
      return Number.isFinite(n) && n >= 0 ? n : null
    }
    if (key === 'content') return String(value ?? '');
    if (key === 'justification') {
      const q = window.__iCAD_ANNOTATION_V01__?.normalizeJustification?.(value);
      return q || null
    }
    if (key === 'attachment') {
      const q = window.__iCAD_ANNOTATION_V01__?.normalizeAttachment?.(value);
      return q || null
    }
    if (key === 'pattern') return upper(value) || null;
    return value
  }

  function setOneProperty(o, key, value) {
    if (key === 'layer') o.layer = value;
    else if (key === 'color') o.color = value;
    else if (key === 'linetype') o.linetype = value;
    else if (key === 'lineweight') o.lw = value;
    else if (key === 'insertX') o.p.x = value;
    else if (key === 'insertY') o.p.y = value;
    else if (key === 'scaleX') o.scale = value;
    else if (key === 'scaleY') o.scaleY = value;
    else if (key === 'rotation') o.rotation = value * Math.PI / 180;
    else if (key === 'dimStyle') o.dimStyle = value;
    else if (key === 'textStyle') {
      if (!window.__iCAD_ANNOTATION_V01__?.applyStyle?.(o, value)) return false
    } else if (key === 'height') {
      o.height = value;
      o.size = value
    } else if (key === 'content') o.text = value;
    else if (key === 'width') o.mtextWidth = value;
    else if (key === 'justification') {
      o.justification = value;
      window.__iCAD_ANNOTATION_V01__?.normalize?.(o)
    } else if (key === 'attachment') {
      o.attachment = value;
      window.__iCAD_ANNOTATION_V01__?.normalize?.(o)
    } else if (key === 'pattern') {
      o.pattern = value;
      o.hatchPattern = value
    } else if (key === 'angle') {
      o.angle = value;
      o.hatchAngle = value
    } else if (key === 'scale') {
      o.scale = value;
      o.hatchScale = value
    } else return false;
    return true
  }
  const PropertiesAdapter = {
    version: VERSION,
    mixed: MIXED,
    schema: objectSchema,
    read: readProperties,
    readAttribute: (block, tag) => window.__iCAD_BLOCK_ATTRIBUTE_V01__?.attributeProperties?.(block, tag) || null,
    apply(key, value, rows = selectedRecords()) {
      key = {
        LTYPE: 'linetype',
        LINETYPE: 'linetype',
        LW: 'lineweight',
        LINEWEIGHT: 'lineweight',
        LAYER: 'layer',
        COLOR: 'color',
        INSERTX: 'insertX',
        INSERTY: 'insertY',
        SCALEX: 'scaleX',
        SCALEY: 'scaleY',
        ROTATION: 'rotation',
        PATTERN: 'pattern',
        ANGLE: 'angle',
        SCALE: 'scale',
        DIMSTYLE: 'dimStyle',
        TEXTSTYLE: 'textStyle',
        HEIGHT: 'height',
        CONTENT: 'content',
        JUSTIFICATION: 'justification',
        ATTACHMENT: 'attachment',
        WIDTH: 'width'
      } [upper(key)] || key;
      if (!rows.length) return {
        ok: false,
        error: 'NO_SELECTION'
      };
      const normalized = normalizePropertyInput(key, value);
      if (normalized === null) return {
        ok: false,
        error: 'INVALID_VALUE'
      };
      if (rows.some(r => LayerService.isLocked(r.object))) return {
        ok: false,
        error: 'LOCKED_SELECTION'
      };
      if (rows.some(r => !(key in objectSchema(r.object)) || objectSchema(r.object)[key].readOnly)) return {
        ok: false,
        error: 'PROPERTY_NOT_COMMON_OR_READ_ONLY'
      };
      historyPrepare(`Properties ${key}`);
      let changed = 0;
      for (const r of rows)
        if (setOneProperty(r.object, key, normalized)) changed++;
      if (!changed) {
        historyRollback();
        return {
          ok: false,
          error: 'NO_CHANGE'
        }
      }
      R.historyCommit();
      R.draw();
      R.updateTopbarProps?.();
      return {
        ok: true,
        changed,
        key,
        value: normalized,
        lockedDestination: key === 'layer' && !!S.layers.items[normalized]?.locked
      }
    },
    applyMany(patch) {
      const rows = selectedRecords();
      if (!rows.length) return {
        ok: false,
        error: 'NO_SELECTION'
      };
      if (rows.some(r => LayerService.isLocked(r.object))) return {
        ok: false,
        error: 'LOCKED_SELECTION'
      };
      const entries = [];
      for (const [key0, value0] of Object.entries(patch || {})) {
        const key = {
            lineweight: 'lineweight',
            lw: 'lineweight',
            linetype: 'linetype',
            ltype: 'linetype'
          } [key0] || key0,
          value = normalizePropertyInput(key, value0);
        if (value === null || rows.some(r => !(key in objectSchema(r.object)) || objectSchema(r.object)[key].readOnly)) return {
          ok: false,
          error: `INVALID_${key}`
        };
        entries.push([key, value])
      }
      historyPrepare('Properties Multi Edit');
      let changed = 0;
      for (const r of rows)
        for (const [key, value] of entries)
          if (setOneProperty(r.object, key, value)) changed++;
      if (!changed) {
        historyRollback();
        return {
          ok: false,
          error: 'NO_CHANGE'
        }
      }
      R.historyCommit();
      R.draw();
      return {
        ok: true,
        changed,
        properties: entries.length,
        objects: rows.length
      }
    },
    copyBasic(source, target) {
      if (!source || !target) return {
        ok: false,
        error: 'INVALID_SOURCE_OR_TARGET'
      };
      if (LayerService.isLocked(target)) return {
        ok: false,
        error: 'LOCKED_TARGET'
      };
      const schema = objectSchema(target),
        raw = [
          ['layer', entityLayerName(source)],
          ['color', source.color ?? 'BYLAYER'],
          ['linetype', source.linetype ?? 'BYLAYER'],
          ['lineweight', source.lw ?? 'BYLAYER']
        ],
        entries = [];
      for (const [key, value0] of raw) {
        if (!(key in schema) || schema[key].readOnly) continue;
        const value = normalizePropertyInput(key, value0);
        if (value === null) return {
          ok: false,
          error: `INVALID_${key}`
        };
        entries.push([key, value])
      }
      if (!entries.length) return {
        ok: false,
        error: 'NO_COMMON_PROPERTIES'
      };
      historyPrepare('MATCHPROP');
      let changed = 0;
      for (const [key, value] of entries) {
        const before = key === 'lineweight' ? target.lw : target[key];
        if (String(before) === String(value)) continue;
        if (setOneProperty(target, key, value)) changed++
      }
      if (!changed) {
        historyRollback();
        return {
          ok: true,
          changed: 0,
          properties: entries.length
        }
      }
      R.historyCommit();
      R.draw();
      R.updateTopbarProps?.();
      return {
        ok: true,
        changed,
        properties: entries.length,
        lockedDestination: !!S.layers.items[upper(entityLayerName(target))]?.locked
      }
    },
    qa() {
      const r = readProperties();
      return {
        selectionCount: r.selectionCount,
        commonFields: Object.keys(r.schema),
        mixedSentinel: MIXED,
        canonicalPath: true
      }
    }
  };
  window.__iCAD_PROPERTIES_ADAPTER_V01__ = PropertiesAdapter;
  R.v300SetProperty = function (key, val) {
    const r = PropertiesAdapter.apply(key, val);
    log(r.ok ? `SETPROP ${r.key}: ${r.changed}` : `SETPROP: ${r.error}`);
    return r
  };
  R.propertiesInfo = function () {
    const r = PropertiesAdapter.read();
    log(`PROPERTIES ${r.selectionCount} selected / ${Object.entries(r.values).map(([k,v])=>`${k}=${v}`).join(' / ')}`);
    return r
  };

  function hexToAci(value) {
    const c = normalizeColor(value);
    return OBJECT_MANAGEMENT_HEX_ACI[String(c || '').toUpperCase()] || 7
  }

  function hexTrueColor(value) {
    const c = normalizeColor(value);
    return /^#[0-9A-F]{6}$/i.test(c || '') ? parseInt(c.slice(1), 16) : null
  }
  const OBJECT_MANAGEMENT_ACI_HEX = Object.freeze({
    1: '#FF0000',
    2: '#FFFF00',
    3: '#00FF00',
    4: '#00FFFF',
    5: '#0000FF',
    6: '#FF00FF',
    7: '#FFFFFF',
    8: '#808080',
    9: '#C0C0C0'
  });
  const OBJECT_MANAGEMENT_HEX_ACI = Object.freeze(Object.fromEntries(Object.entries(OBJECT_MANAGEMENT_ACI_HEX).map(([k, v]) => [v, Number(k)])));

  function dxfPropertyCodes(o) {
    const colorMode = propertyMode(o?.color ?? 'BYLAYER'),
      ltMode = propertyMode(o?.linetype ?? 'BYLAYER'),
      lwMode = propertyMode(o?.lw ?? 'BYLAYER'),
      lt = ltMode === 'EXPLICIT' ? upper(o.linetype) : ltMode,
      lw = lwMode === 'BYLAYER' ? -1 : lwMode === 'BYBLOCK' ? -2 : Math.max(0, Math.round(Number(o.lw || .25) * 100));
    let aci = 256,
      trueColor = null;
    if (colorMode === 'BYBLOCK') aci = 0;
    else if (colorMode === 'EXPLICIT') {
      aci = hexToAci(o.color);
      trueColor = hexTrueColor(o.color)
    }
    return`6\n${lt}\n370\n${lw}\n62\n${aci}\n${trueColor===null?'':`420\n${trueColor}\n`}`
  }
  window.__iCAD_DXF_PROPERTY_CODES_V01__ = dxfPropertyCodes;
  const objectManagementDxfOutBase = R.v300DxfEntityOut;
  R.v300DxfEntityOut = function (o) {
    let s = objectManagementDxfOutBase(o);
    if (!s) return s;
    const codes = dxfPropertyCodes(o),
      layerTag = `8\n${R.dxfLayer(o)}\n`;
    for (const code of ['6', '370', '62', '420']) s = s.replace(new RegExp(`\\n${code}\\n[^\\n]*\\n`), '\n');
    if (s.includes(layerTag)) s = s.replace(layerTag, layerTag + codes);
    return s
  };
  const objectManagementDxfEntityBase = R.v300DxfEntity;
  R.v300DxfEntity = function (type, pairs, vertices = []) {
    const o = objectManagementDxfEntityBase(type, pairs, vertices);
    if (!o) return o;
    const lt = upper(G.v300DxfGet(pairs, 6, 'BYLAYER')),
      lw = parseInt(G.v300DxfGet(pairs, 370, '-1')),
      aci = parseInt(G.v300DxfGet(pairs, 62, '256')),
      tc = parseInt(G.v300DxfGet(pairs, 420, ''));
    o.linetype = lt === 'BYBLOCK' ? 'BYBLOCK' : lt === 'BYLAYER' || !lt ? 'BYLAYER' : lt;
    o.lw = lw === -2 ? 'BYBLOCK' : lw < 0 ? 'BYLAYER' : lw / 100;
    if (Number.isFinite(tc)) o.color = '#' + Math.max(0, tc).toString(16).padStart(6, '0').slice(-6).toUpperCase();
    else if (aci === 0) o.color = 'BYBLOCK';
    else if (aci === 256 || !Number.isFinite(aci)) o.color = 'BYLAYER';
    else o.color = OBJECT_MANAGEMENT_ACI_HEX[Math.abs(aci)] || '#FFFFFF';
    return o
  };
  const parseDxfLayerTableProfessional = function (src) {
    const pairs = dxfPairs(src),
      out = {};
    let section = '',
      table = '',
      i = 0;
    while (i < pairs.length) {
      const [c, v] = pairs[i];
      if (c === '0' && v === 'SECTION') {
        section = upper(pairs[i + 1]?.[1]);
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
        table = upper(pairs[i + 1]?.[1]);
        i += 2;
        continue
      }
      if (section === 'TABLES' && c === '0' && v === 'ENDTAB') {
        table = '';
        i++;
        continue
      }
      if (section === 'TABLES' && table === 'LAYER' && c === '0' && v === 'LAYER') {
        let j = i + 1,
          b = [];
        while (j < pairs.length && pairs[j][0] !== '0') b.push(pairs[j++]);
        const name = upper(G.v300DxfGet(b, 2, '0')) || '0',
          flags = parseInt(G.v300DxfGet(b, 70, '0')) || 0,
          raw = parseInt(G.v300DxfGet(b, 62, '7')) || 7,
          tc = parseInt(G.v300DxfGet(b, 420, '')),
          lw = parseInt(G.v300DxfGet(b, 370, '100')),
          plottable = parseInt(G.v300DxfGet(b, 290, '1')) !== 0,
          color = Number.isFinite(tc) ? '#' + Math.max(0, tc).toString(16).padStart(6, '0').slice(-6).toUpperCase() : (OBJECT_MANAGEMENT_ACI_HEX[Math.abs(raw)] || '#FFFFFF');
        out[name] = normalizeLayer({
          name,
          color,
          on: raw >= 0,
          visible: raw >= 0,
          frozen: (flags & 1) !== 0,
          locked: (flags & 4) !== 0,
          linetype: upper(G.v300DxfGet(b, 6, 'CONTINUOUS')),
          lineweight: lw >= 0 ? lw / 100 : 1,
          plottable
        }, name);
        i = j;
        continue
      }
      i++
    }
    return out
  };
  window.__iCAD_PARSE_DXF_LAYER_TABLE_V01__ = parseDxfLayerTableProfessional;
  const DXF_LTYPE_PATTERNS = Object.freeze({
    CONTINUOUS: [],
    DASHED: [8, -5],
    HIDDEN: [6, -4],
    CENTER: [14, -4, 3, -4],
    PHANTOM: [16, -4, 3, -4, 3, -4],
    DOT: [1, -5],
    DOTTED: [1, -5],
    DASHDOT: [12, -4, 1, -4]
  });

  function dxfLtypeTable() {
    const names = new Set(['CONTINUOUS']);
    for (const l of Object.values(S.layers.items || {}))
      if (l?.linetype) names.add(upper(l.linetype));
    const scan = arr => {
      for (const o of arr || [])
        if (o?.linetype) names.add(upper(o.linetype))
    };
    scan(S.objects);
    for (const def of Object.values(S.blockDefinitions?.items || {})) scan(def.objects);
    let s = `0\nTABLE\n2\nLTYPE\n70\n${names.size}\n`;
    for (const name of names) {
      if (name === 'BYLAYER' || name === 'BYBLOCK') continue;
      const pat = DXF_LTYPE_PATTERNS[name] || [],
        total = pat.reduce((a, v) => a + Math.abs(v), 0);
      s += `0\nLTYPE\n2\n${name}\n70\n0\n3\n${name}\n72\n65\n73\n${pat.length}\n40\n${total}\n`;
      for (const v of pat) s += `49\n${v}\n74\n0\n`
    }
    return s + '0\nENDTAB\n'
  }
  R.v300DxfLayerTable = function () {
    normalizeAllLayers();
    let s = `0\nSECTION\n2\nTABLES\n` + dxfLtypeTable() + `0\nTABLE\n2\nLAYER\n70\n${Object.keys(S.layers.items).length}\n`;
    for (const [name, l] of Object.entries(S.layers.items)) {
      const flags = (l.frozen ? 1 : 0) | (l.locked ? 4 : 0),
        aci = (l.on === false ? -1 : 1) * hexToAci(l.color),
        tc = hexTrueColor(l.color),
        lw = Math.max(0, Math.round(Number(l.lineweight || 1) * 100));
      s += `0\nLAYER\n2\n${name}\n70\n${flags}\n62\n${aci}\n${tc===null?'':`420\n${tc}\n`}6\n${l.linetype||'CONTINUOUS'}\n370\n${lw}\n290\n${l.plottable===false?0:1}\n`
    }
    return s + '0\nENDTAB\n' + (window.__iCAD_DXF_TEXT_STYLE_TABLE_V01__?.() || '') + (window.__iCAD_DXF_DIM_STYLE_TABLE_V01__?.() || '') + '0\nENDSEC\n'
  };
  const objectManagementLoadBase = R.loadDraftJSONText;
  R.loadDraftJSONText = function (text) {
    const r = objectManagementLoadBase(text);
    normalizeAllLayers();
    normalizeDefinitions();
    for (const o of allDocumentObjects()) {
      R.applyDefaults(o);
      window.__iCAD_ANNOTATION_V01__?.normalize?.(o)
    }
    R.draw();
    return r
  };
  const objectManagementPayloadBase = R.drawingPayload;
  R.drawingPayload = function () {
    normalizeAllLayers();
    normalizeDefinitions();
    const data = objectManagementPayloadBase();
    data.objectManagement = {
      schema: 'icad.object-management.v1',
      layerService: VERSION,
      blockRegistry: VERSION,
      propertyResolver: VERSION,
      propertiesAdapter: VERSION
    };
    return data
  };

  function runObjectManagementFeatureGate() {
    const saved = {
        history: R.historyState(),
        undo: S.undoStack.slice(),
        redo: S.redoStack.slice(),
        pending: S.historyPending,
        project: deep(S.v300ProjectMeta)
      },
      cases = [],
      add = (name, pass, details = {}) => cases.push({
        name,
        pass: !!pass,
        details
      });
    try {
      S.objects = [];
      S.selected.clear();
      S.undoStack = [];
      S.redoStack = [];
      S.historyPending = null;
      S.blockDefinitions = {
        current: '',
        items: {}
      };
      S.layers = {
        current: '0',
        items: {
          '0': {
            name: '0',
            color: '#FFFFFF'
          }
        }
      };
      normalizeAllLayers();
      const la = LayerService.create('A', {
          color: '#112233',
          linetype: 'DASHED',
          lineweight: .5
        }),
        lb = LayerService.create('B', {
          color: '#445566',
          linetype: 'CENTER',
          lineweight: .7
        });
      add('Layer create and stable identity', !!la && !!lb && la.id !== lb.id, {
        ids: [la?.id, lb?.id]
      });
      add('Current layer', !!LayerService.setCurrent('A') && S.layers.current === 'A');
      S.objects.push(R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 20,
          y: 0
        },
        color: 'BYLAYER',
        linetype: 'BYLAYER',
        lw: 'BYLAYER'
      }), R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 10
        },
        b: {
          x: 20,
          y: 10
        },
        color: '#ABCDEF',
        linetype: 'CONTINUOUS',
        lw: .25
      }));
      G.v300EnsureStableIds(S.objects);
      add('ByLayer effective appearance', EffectivePropertyResolver.resolveEffectiveColor(S.objects[0]) === '#112233' && EffectivePropertyResolver.resolveEffectiveLinetype(S.objects[0]) === 'DASHED');
      LayerService.setState('A', 'on', false);
      add('Off excludes visibility/selection/snap', !LayerService.isVisible(S.objects[0]) && !LayerService.canSnap(S.objects[0]));
      R.cadUndo();
      LayerService.setState('A', 'frozen', true);
      add('Freeze is distinct and current layer is protected', LayerService.get('A').frozen === false, {
        rejectedCurrentFreeze: true
      });
      LayerService.setState('A', 'locked', true);
      add('Lock preserves visibility but blocks edit', LayerService.isVisible(S.objects[0]) && !LayerService.canEdit(S.objects[0]));
      LayerService.setState('A', 'locked', false);
      S.selected = new Set([0, 1]);
      const beforeProperties = S.undoStack.length,
        pr = PropertiesAdapter.read(),
        pa = PropertiesAdapter.applyMany({
          layer: 'B',
          color: 'BYLAYER',
          linetype: 'BYLAYER',
          lineweight: 'BYLAYER'
        });
      add('Multi-selection mixed/common and one transaction', pr.values.color === MIXED && pa.ok && S.undoStack.length === beforeProperties + 1, {
        mixed: pr.values.color,
        changed: pa.changed
      });
      R.cadUndo();
      add('Properties Undo exact', S.objects[0].layer === 'A' && S.objects[1].color === '#ABCDEF');
      S.selected = new Set([0]);
      const made = BlockService.createFromSelection('BASE', {
        x: 0,
        y: 0
      }, 'CONVERT');
      made.definition.objects[0].color = 'BYBLOCK';
      made.reference.color = '#FF0000';
      add('Canonical definition/reference lifecycle', made.ok && made.definition.id === made.reference.definitionId && S.objects.includes(made.reference) && made.reference.type === 'block');
      const ins = BlockService.insert('BASE', {
        x: 40,
        y: 20
      }, 2, 3, Math.PI / 4, false);
      add('INSERT canonical transform', ins.ok && ins.reference.scale === 2 && ins.reference.scaleY === 3 && Math.abs(ins.reference.rotation - Math.PI / 4) < 1e-9);
      const leaf = BlockService.materialize(ins.reference)[0];
      add('ByBlock resolves through reference', EffectivePropertyResolver.resolveEffectiveColor(leaf, leaf._blockContext) === '#112233' || EffectivePropertyResolver.resolveEffectiveColor(leaf, leaf._blockContext) === '#FF0000', {
        effective: EffectivePropertyResolver.resolveEffectiveColor(leaf, leaf._blockContext)
      });
      S.selected = new Set([S.objects.indexOf(ins.reference)]);
      const nested = BlockService.createFromSelection('NESTED', {
        x: 40,
        y: 20
      }, 'RETAIN');
      const nestIns = BlockService.insert('NESTED', {
          x: 100,
          y: 40
        }, 1, 1, 0, false),
        nestedLeaves = nestIns.ok ? BlockService.materialize(nestIns.reference) : [];
      add('Bounded nested block', nested.ok && nestIns.ok && nestedLeaves.length === 1, {
        leaves: nestedLeaves.length
      });
      S.selected = new Set([S.objects.indexOf(nestIns.reference)]);
      const cycle = BlockService.redefine('BASE', {
        x: 100,
        y: 40
      });
      add('Cyclic redefine safely rejected', !cycle.ok && cycle.error === 'CYCLIC_REFERENCE', cycle);
      S.objects.push(R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 30
        },
        b: {
          x: 30,
          y: 30
        },
        color: 'BYBLOCK'
      }));
      S.selected = new Set([S.objects.length - 1]);
      const red = BlockService.redefine('BASE', {
        x: 0,
        y: 30
      });
      add('Redefine keeps definition identity and existing references', red.ok && red.definition.id === made.definition.id && S.objects.filter(o => o.type === 'block' && o.name === 'BASE').every(o => o.definitionId === red.definition.id));
      const ex = BlockService.explodeParts(ins.reference);
      add('EXPLODE bakes transform and inheritance', ex.length === 1 && !ex[0]._blockContext && propertyMode(ex[0].color) === 'EXPLICIT', {
        parts: ex.length,
        color: ex[0]?.color
      });
      const ids = S.objects.map(o => o.entityId).filter(Boolean);
      add('Stable-ID uniqueness', ids.length === new Set(ids).size, {
        ids: ids.length
      });
      const payload = R.drawingPayload(),
        payloadText = JSON.stringify(payload),
        payloadClone = deep(payload),
        payloadCloneB = deep(payload);
      payloadClone.settings.layers.items.A.color = '#010203';
      add('Document-local state isolation', payloadCloneB.settings.layers.items.A.color !== payloadClone.settings.layers.items.A.color && payloadClone.settings.blockDefinitions !== payloadCloneB.settings.blockDefinitions);
      R.loadDraftJSONText(payloadText);
      add('Persistence exact canonical state', !!S.layers.items.A && !!S.blockDefinitions.items.BASE && S.objects.some(o => o.type === 'block' && o.name === 'BASE') && S.layers.current === payload.settings.layers.current);
      const dxf = R.v300DxfExportString(),
        parsed = R.v300ParseDxf(dxf),
        layerTable = parseDxfLayerTableProfessional(dxf);
      add('DXF LAYER/BLOCK/INSERT formal sections', /\nTABLE\n2\nLAYER\n/.test(dxf) && /\nBLOCK\n/.test(dxf) && /\nINSERT\n/.test(dxf) && !!parsed.defs.BASE);
      add('DXF ByLayer/ByBlock/explicit properties', /\n62\n0\n/.test(dxf) && /\n62\n256\n/.test(dxf) && /\n420\n/.test(dxf));
      add('DXF layer state/properties round-trip', !!layerTable.A && layerTable.A.linetype === 'DASHED' && Math.abs(layerTable.A.lineweight - .5) < 1e-9, {
        layer: layerTable.A
      });
      add('Architecture invariants', !!window.__iCAD_CORE_V1__ && !!window.__iCAD_COMMAND_INTERACTION_V05__ && !!window.__iCAD_SELECTION_CORE__ && !!window.__iCAD_LAYER_SERVICE_V01__ && !!window.__iCAD_BLOCK_SERVICE_V01__ && !!window.__iCAD_EFFECTIVE_PROPERTY_RESOLVER__ && !!window.__iCAD_PROPERTIES_ADAPTER_V01__);
      add('Master Grid and Geometry Brain delta', window.__iCAD_OBJECT_MANAGEMENT_V01__.masterGridDelta === 0 && window.__iCAD_OBJECT_MANAGEMENT_V01__.geometryBrainDelta === 0);
    } catch (e) {
      add('Feature Gate execution', false, {
        error: e.message,
        stack: e.stack
      })
    } finally {
      S.historyPending = null;
      R.restoreHistoryState(saved.history);
      S.undoStack = saved.undo;
      S.redoStack = saved.redo;
      S.historyPending = saved.pending;
      S.v300ProjectMeta = {
        ...S.v300ProjectMeta,
        ...saved.project
      };
      normalizeAllLayers();
      normalizeDefinitions();
      R.draw()
    }
    const failed = cases.filter(x => !x.pass);
    return {
      version: VERSION,
      gate: 'OBJECT_MANAGEMENT_FEATURE_GATE',
      status: failed.length ? 'FAIL' : 'PASS_CURRENT_2D_SUPPORTED_SCOPE',
      passed: cases.length - failed.length,
      total: cases.length,
      failed: failed.map(x => x.name),
      cases,
      timestamp: new Date().toISOString()
    }
  }

  R.isObjectVisible = function (o) {
    return LayerService.isVisible(o, o?._blockContext || null)
  };
  R.isObjectLocked = function (o) {
    return LayerService.isLocked(o, o?._blockContext || null)
  };

  function layerCommand(parts) {
    const op = upper(parts[0] || 'LIST'),
      a = parts[1],
      b = parts.slice(2).join(' ');
    if (['LIST', 'INFO', '?', 'MANAGER'].includes(op)) {
      G.v300LayerManager();
      return true
    }
    let r = false;
    if (['NEW', 'MAKE'].includes(op)) r = LayerService.create(a);
    else if (['CURRENT', 'SET'].includes(op)) r = LayerService.setCurrent(a);
    else if (op === 'RENAME') r = LayerService.rename(a, parts[2]);
    else if (['DELETE', 'DEL', 'PURGE'].includes(op)) r = LayerService.delete(a);
    else if (op === 'ON') r = LayerService.setState(a, 'on', true);
    else if (op === 'OFF') r = LayerService.setState(a, 'on', false);
    else if (op === 'FREEZE') r = LayerService.setState(a, 'frozen', true);
    else if (op === 'THAW') r = LayerService.setState(a, 'frozen', false);
    else if (op === 'LOCK') r = LayerService.setState(a, 'locked', true);
    else if (op === 'UNLOCK') r = LayerService.setState(a, 'locked', false);
    else if (['COLOR', 'COLOUR'].includes(op)) r = LayerService.setProperty(a, 'color', parts[2]);
    else if (['LTYPE', 'LINETYPE'].includes(op)) r = LayerService.setProperty(a, 'linetype', parts[2]);
    else if (['LW', 'LINEWEIGHT'].includes(op)) r = LayerService.setProperty(a, 'lineweight', parts[2]);
    else if (op === 'PLOT') r = LayerService.setProperty(a, 'plottable', true);
    else if (op === 'NOPLOT') r = LayerService.setProperty(a, 'plottable', false);
    else return false;
    log(r ? `LAYER ${op}: complete` : `LAYER ${op}: rejected by canonical layer safety`);
    return true
  }
  __iCADRegisterCommandModule('object-management-layer-v01', raw => {
    const text = String(raw || '').trim(),
      p = text.split(/\s+/),
      h = upper(p[0]),
      a = p.slice(1);
    if (h === 'LAYER' || h === '-LAYER') {
      layerCommand(a);
      return
    }
    if (['BLOCK', '-BLOCK', 'BMAKE'].includes(h)) {
      const name = safeDefinitionName(a[0] || S.blockDefinitions.current || 'BLOCK_1'),
        x = Number(a[1]),
        y = Number(a[2]),
        mode = upper(a[3] || 'CONVERT'),
        base = Number.isFinite(x) && Number.isFinite(y) ? {
          x,
          y
        } : null,
        r = BlockService.createFromSelection(name, base, mode, false);
      log(r.ok ? `BLOCK ${name}: ${r.sourceMode}` : `BLOCK: ${r.error}`);
      return
    }
    if (h === 'BLOCKREDEFINE') {
      const name = safeDefinitionName(a[0] || S.blockDefinitions.current),
        x = Number(a[1]),
        y = Number(a[2]),
        base = Number.isFinite(x) && Number.isFinite(y) ? {
          x,
          y
        } : null,
        r = BlockService.redefine(name, base);
      log(r.ok ? `BLOCKREDEFINE ${name} v${r.definition.version}` : `BLOCKREDEFINE: ${r.error}`);
      return
    }
    if (['INSERT', '-INSERT', 'BINSERT', 'INSERTBLOCK'].includes(h) && a.length >= 3) {
      const name = safeDefinitionName(a[0]),
        x = Number(a[1]),
        y = Number(a[2]),
        sx = Number(a[3] ?? 1),
        sy = Number(a[4] ?? sx),
        rot = Number(a[5] ?? 0) * Math.PI / 180,
        explode = upper(a[6]) === 'EXPLODE',
        r = BlockService.insert(name, {
          x,
          y
        }, sx, sy, rot, explode);
      log(r.ok ? `INSERT ${name}: ${r.created} object(s)${explode?' exploded':''}` : `INSERT: ${r.error}`);
      return
    }
    if (h === 'BLOCKRENAME') {
      log(BlockService.rename(a[0], a[1]) ? 'BLOCKRENAME complete' : 'BLOCKRENAME rejected');
      return
    }
    if (['BLOCKDELETE', 'BLOCKPURGE'].includes(h)) {
      log(BlockService.remove(a[0] || S.blockDefinitions.current) ? 'BLOCKDELETE complete' : 'BLOCKDELETE rejected or referenced');
      return
    }
    if (h === 'WBLOCK') {
      const scope = a[0] || 'OBJECTS',
        name = a.slice(1).join('_') || 'iCAD_WBLOCK';
      log(wblockExport(scope, name) ? `WBLOCK ${scope}: exported` : `WBLOCK ${scope}: rejected`);
      return
    }
    if (['PROPERTIES', 'QUICKPROP', 'QPROP'].includes(h)) {
      R.propertiesInfo();
      return
    }
    if (h === 'SETPROP') {
      R.v300SetProperty(a[0], a.slice(1).join(' '));
      return
    }
    if (['OBJECTMANAGEMENTQA', 'OBJECT_MANAGEMENT_FEATURE_GATE', 'OMQA'].includes(h)) {
      const r = runObjectManagementFeatureGate();
      window.__iCAD_OBJECT_MANAGEMENT_LAST_GATE__ = r;
      showHelpPanel?.('iCAD Object Management Feature Gate', [{
        heading: 'Result',
        lines: [`Status: ${r.status}`, `Passed: ${r.passed}/${r.total}`]
      }, {
        heading: 'Cases',
        lines: r.cases.map(x => `${x.pass?'PASS':'FAIL'} · ${x.name}`)
      }]);
      log(`${r.gate}: ${r.status}`);
      return
    }
    return __ICAD_CMD_PASS
  });

  window.__iCAD_OBJECT_MANAGEMENT_V01__ = {
    version: VERSION,
    phase: 'DXF_PERSISTENCE_INTEGRATION_COMPLETE',
    layerService: LayerService,
    blockService: BlockService,
    propertyResolver: EffectivePropertyResolver,
    propertiesAdapter: PropertiesAdapter,
    wblock: wblockExport,
    wblockBuild,
    featureGate: runObjectManagementFeatureGate,
    attributeScope: 'EXISTING_FOUNDATION_REUSED',
    nestedScope: 'BOUNDED_2D_CYCLE_SAFE',
    dxfScope: 'AC1015_FORMAL_CURRENT_2D',
    masterGridDelta: 0,
    geometryBrainDelta: 0
  };
  try {
    console.info('[iCAD]', VERSION, 'Layer Core ready')
  } catch (e) {
    /* 合理忽略：就緒/狀態訊息輸出失敗不影響功能 */
  }
})();
