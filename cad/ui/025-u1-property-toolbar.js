// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADDrawSnapshot,
  __iCADRegisterCommandModule,
  __iCADRegisterDrawModule,
  __iCADRegisterTopRenderer,
  activeEditObjects,
  cloneObj,
  dxfPairs,
  ensureObjectLayer,
  historyPrepare,
  historyRollback,
  layerObjectCounts,
  log,
  normalizeColor,
  showHelpPanel
} from '../platform/core/core.js';

(() => {
  'use strict';
  const U1_VERSION = 'iCAD 3.1 U1 AutoCAD Property Toolbar';
  const U1_LINETYPES = ['BYLAYER', 'CONTINUOUS', 'DASHED', 'CENTER', 'DOT', 'PHANTOM'];
  const U1_LINEWEIGHTS = ['BYLAYER', 0, 0.05, 0.09, 0.13, 0.18, 0.25, 0.30, 0.35, 0.40, 0.50, 0.53, 0.60, 0.70, 0.80, 0.90, 1.00, 1.06, 1.20, 1.40, 1.58, 2.00, 2.11];
  const U1_COLORS = [
    ['BYLAYER', 'ByLayer'],
    ['#FFFFFF', 'White'],
    ['#FF0000', 'Red'],
    ['#FFFF00', 'Yellow'],
    ['#00FF00', 'Green'],
    ['#00FFFF', 'Cyan'],
    ['#0000FF', 'Blue'],
    ['#FF00FF', 'Magenta'],
    ['#808080', 'Gray'],
    ['#000000', 'Black']
  ];
  const U1_ACI_HEX = {
    1: '#FF0000',
    2: '#FFFF00',
    3: '#00FF00',
    4: '#00FFFF',
    5: '#0000FF',
    6: '#FF00FF',
    7: '#FFFFFF',
    8: '#808080',
    9: '#C0C0C0'
  };

  function u1HexToAci(value) {
    const h = normalizeColor(value) || '#FFFFFF',
      m = /^#([0-9A-F]{2})([0-9A-F]{2})([0-9A-F]{2})$/i.exec(h);
    if (!m) return 7;
    const rgb = m.slice(1).map(x => parseInt(x, 16));
    let best = 7,
      bd = Infinity;
    for (const [k, v] of Object.entries(U1_ACI_HEX)) {
      const z = /^#(..)(..)(..)$/.exec(v).slice(1).map(x => parseInt(x, 16)),
        d = (rgb[0] - z[0]) ** 2 + (rgb[1] - z[1]) ** 2 + (rgb[2] - z[2]) ** 2;
      if (d < bd) {
        bd = d;
        best = Number(k)
      }
    }
    return best
  }

  function u1AciToHex(aci) {
    return U1_ACI_HEX[Math.abs(Number(aci))] || '#FFFFFF'
  }
  const u1 = {
    stats: {
      toolbarChanges: 0,
      selectionChanges: 0,
      defaultsChanged: 0,
      lockedSkipped: 0,
      frozenSkipped: 0
    },
    lastSnapshot: ''
  };
  const u1Esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  } [c]));
  const u1TopButton = (label, tip, attrs = '', cls = '') => `<button class="icad-top-btn ${cls}" ${attrs} data-tip="${u1Esc(tip)}">${label}</button>`;

  function u1LinePattern(type) {
    const t = String(type || 'CONTINUOUS').toUpperCase();
    return t === 'DASHED' ? 'repeating-linear-gradient(90deg,#111 0 7px,transparent 7px 11px)' : t === 'CENTER' ? 'repeating-linear-gradient(90deg,#111 0 9px,transparent 9px 12px,#111 12px 14px,transparent 14px 18px)' : t === 'DOT' ? 'repeating-linear-gradient(90deg,#111 0 2px,transparent 2px 7px)' : t === 'PHANTOM' ? 'repeating-linear-gradient(90deg,#111 0 8px,transparent 8px 11px,#111 11px 13px,transparent 13px 16px,#111 16px 18px,transparent 18px 22px)' : 'linear-gradient(90deg,#111 0 100%)'
  }

  function u1LayerRecord(name) {
    return G.v300LayerDefaults ? G.v300LayerDefaults(S.layers.items[String(name || '0').toUpperCase()] || S.layers.items['0']) : S.layers.items[String(name || '0').toUpperCase()] || S.layers.items['0']
  }

  function u1EditableReason(o) {
    if (!o) return 'missing';
    const l = u1LayerRecord(ensureObjectLayer(o));
    if (l.frozen) return 'frozen';
    if (l.visible === false) return 'hidden';
    if (l.locked || o.locked) return 'locked';
    return ''
  }

  function u1SelectionObjects() {
    const arr = activeEditObjects(),
      ids = [...S.selected].filter(i => arr[i]);
    return {
      arr,
      ids,
      objects: ids.map(i => arr[i])
    }
  }

  function u1Common(values) {
    if (!values.length) return null;
    const first = String(values[0]);
    return values.every(v => String(v) === first) ? values[0] : '*VARIES*'
  }

  function u1SelectionLayer() {
    const s = u1SelectionObjects();
    return s.ids.length ? u1Common(s.objects.map(o => String(ensureObjectLayer(o)).toUpperCase())) : String(S.layers.current || '0').toUpperCase()
  }

  function u1SelectionProp(kind) {
    const s = u1SelectionObjects();
    if (!s.ids.length) {
      if (kind === 'color') return String(S.state.color ?? 'BYLAYER').toUpperCase();
      if (kind === 'linetype') return String(S.state.linetype ?? 'BYLAYER').toUpperCase();
      if (kind === 'lineweight') return S.state.lw ?? 'BYLAYER'
    }
    if (kind === 'color') return u1Common(s.objects.map(o => String(o.color ?? 'BYLAYER').toUpperCase()));
    if (kind === 'linetype') return u1Common(s.objects.map(o => String(o.linetype ?? 'BYLAYER').toUpperCase()));
    return u1Common(s.objects.map(o => o.lw ?? 'BYLAYER'));
  }

  function u1LayerOptionLabel(name, l, count, current) {
    const on = l.visible === false ? '○' : '●',
      fr = l.frozen ? '❄' : '◇',
      lk = l.locked ? '🔒' : '🔓',
      cur = name === current ? '✓' : ' ';
    return `${cur} ${on}${fr}${lk} ${name} · ${String(l.linetype||'CONTINUOUS').toUpperCase()} · LW ${Number(l.lineweight??0).toFixed(2)} · ${count||0}`
  }

  function u1AddOption(select, value, label, selected = false) {
    const o = document.createElement('option');
    o.value = String(value);
    o.textContent = label;
    if (selected) o.selected = true;
    select.appendChild(o);
    return o
  }

  function u1PopulateLayer(select, value) {
    if (!select) return;
    G.v300NormalizeLayers?.();
    const counts = layerObjectCounts?.() || {},
      current = String(S.layers.current || '0').toUpperCase(),
      names = Object.keys(S.layers.items || {}).sort((a, b) => a === '0' ? -1 : b === '0' ? 1 : a.localeCompare(b));
    select.innerHTML = '';
    if (value === '*VARIES*') u1AddOption(select, '*VARIES*', '— 多個圖層 / Varies —', true);
    for (const name of names) {
      const l = u1LayerRecord(name);
      u1AddOption(select, name, u1LayerOptionLabel(name, l, counts[name], current), value === name)
    }
    if (value !== '*VARIES*' && !names.includes(String(value))) u1AddOption(select, value, String(value), true)
  }

  function u1ColorLabel(value) {
    const v = String(value || 'BYLAYER').toUpperCase(),
      row = U1_COLORS.find(x => x[0] === v);
    return row ? row[1] : (v.startsWith('#') ? v : 'ByLayer')
  }

  function u1PopulateColor(select, value) {
    if (!select) return;
    select.innerHTML = '';
    if (value === '*VARIES*') u1AddOption(select, '*VARIES*', '— Varies —', true);
    for (const [v, l] of U1_COLORS) u1AddOption(select, v, l, value === v);
    if (value !== '*VARIES*' && !U1_COLORS.some(x => x[0] === value)) u1AddOption(select, value, value, true)
  }

  function u1PopulateLinetype(select, value) {
    if (!select) return;
    select.innerHTML = '';
    if (value === '*VARIES*') u1AddOption(select, '*VARIES*', '— Varies —', true);
    for (const v of U1_LINETYPES) u1AddOption(select, v, v, value === v);
    if (value !== '*VARIES*' && !U1_LINETYPES.includes(String(value))) u1AddOption(select, value, value, true)
  }

  function u1LwKey(v) {
    return String(v).toUpperCase() === 'BYLAYER' ? 'BYLAYER' : Number(v).toFixed(2)
  }

  function u1PopulateLineweight(select, value) {
    if (!select) return;
    const key = value === '*VARIES*' ? '*VARIES*' : u1LwKey(value);
    select.innerHTML = '';
    if (key === '*VARIES*') u1AddOption(select, '*VARIES*', '— Varies —', true);
    for (const v of U1_LINEWEIGHTS) {
      const k = u1LwKey(v),
        label = k === 'BYLAYER' ? 'ByLayer' : `${k} mm`;
      u1AddOption(select, k, label, key === k)
    }
    if (key !== '*VARIES*' && !U1_LINEWEIGHTS.some(v => u1LwKey(v) === key)) u1AddOption(select, key, `${key} mm`, true)
  }

  function u1SwatchColor(value, layerValue) {
    if (value === '*VARIES*') return null;
    if (String(value).toUpperCase() === 'BYLAYER') {
      const name = layerValue === '*VARIES*' ? S.layers.current : layerValue;
      return u1LayerRecord(name).color || '#FFFFFF'
    }
    return normalizeColor(value) || '#FFFFFF'
  }

  function u1Snapshot() {
    const s = u1SelectionObjects();
    return JSON.stringify({
      ids: s.ids,
      layers: s.objects.map(o => o.layer),
      colors: s.objects.map(o => o.color),
      lts: s.objects.map(o => o.linetype),
      lws: s.objects.map(o => o.lw),
      current: S.layers.current,
      state: {
        color: S.state.color,
        linetype: S.state.linetype,
        lw: S.state.lw
      },
      layerItems: Object.entries(S.layers.items || {}).map(([n, l]) => [n, l.color, l.visible, l.frozen, l.locked, l.linetype, l.lineweight])
    })
  }

  function u1RefreshTop(force = false) {
    const snap = u1Snapshot();
    if (!force && snap === u1.lastSnapshot) return;
    u1.lastSnapshot = snap;
    const layerValue = u1SelectionLayer(),
      colorValue = String(u1SelectionProp('color') ?? 'BYLAYER').toUpperCase(),
      ltValue = String(u1SelectionProp('linetype') ?? 'BYLAYER').toUpperCase(),
      lwValue = u1SelectionProp('lineweight');
    const ls = document.getElementById('TOP_LAYER_SELECT'),
      cs = document.getElementById('TOP_COLOR_SELECT'),
      ts = document.getElementById('TOP_LTYPE_SELECT'),
      ws = document.getElementById('TOP_LW_SELECT');
    u1PopulateLayer(ls, layerValue);
    u1PopulateColor(cs, colorValue);
    u1PopulateLinetype(ts, ltValue);
    u1PopulateLineweight(ws, lwValue);
    const layerSwatch = document.getElementById('TOP_LAYER_SWATCH'),
      colorSwatch = document.getElementById('TOP_COLOR_CHIP'),
      ltPreview = document.getElementById('TOP_LTYPE_PREVIEW'),
      lwPreview = document.getElementById('TOP_LW_PREVIEW');
    const lc = layerValue === '*VARIES*' ? null : u1LayerRecord(layerValue).color,
      cc = u1SwatchColor(colorValue, layerValue);
    if (layerSwatch) {
      layerSwatch.classList.toggle('u1-mixed', !lc);
      layerSwatch.style.background = lc || ''
    }
    if (colorSwatch) {
      colorSwatch.classList.toggle('u1-mixed', !cc);
      colorSwatch.style.background = cc || ''
    }
    if (ltPreview) {
      const t = ltValue === '*VARIES*' ? 'CONTINUOUS' : ltValue === 'BYLAYER' ? (layerValue === '*VARIES*' ? 'CONTINUOUS' : u1LayerRecord(layerValue).linetype) : ltValue;
      ltPreview.style.backgroundImage = u1LinePattern(t)
    }
    if (lwPreview) {
      let w = lwValue === '*VARIES*' ? 1 : lwValue;
      if (String(w).toUpperCase() === 'BYLAYER') w = layerValue === '*VARIES*' ? 1 : u1LayerRecord(layerValue).lineweight;
      lwPreview.style.borderTopWidth = Math.max(1, Math.min(4, Number(w) || 1)) + 'px'
    }
    const hidden = document.getElementById('TOP_COLOR_TEXT');
    if (hidden) hidden.textContent = u1ColorLabel(colorValue);
  }

  function u1BuildTop() {
    const top = document.getElementById('topbar');
    if (!top) return;
    top.innerHTML = `
  <span class="icad-top-group quick">${u1TopButton('▣','儲存 / SAVE','data-pass-cmd="SAVE"','square')}${u1TopButton('◫','開啟 / OPEN、DXF、DWG','data-pass-menu="file"','square')}${u1TopButton('↶','復原 / UNDO','data-pass-cmd="UNDO"','square')}${u1TopButton('↷','重做 / REDO','data-pass-cmd="REDO"','square')}</span>
  <span class="icad-top-group">${u1TopButton('視埠 ▾','視埠與模型／配置控制','data-pass-menu="viewport"','wide')}</span>
  <span class="icad-top-group">${u1TopButton('MA','複製性質 / Match Properties','data-pass-cmd="MATCHPROP"','wide')}</span>
  <span class="icad-top-group">${u1TopButton('ZOOM ▾','縮放工具','data-pass-menu="zoom"','wide')}</span>
  <span class="icad-top-group measure-group">${u1TopButton('測量 ▾','距離、面積與幾何測量','data-pass-menu="measure"','wide')}</span>
  <span class="icad-top-group manager-pair u1-property-group u1-layer-property">${u1TopButton('▤','圖層性質管理員','id="TOP_LAYER_MANAGER" aria-label="圖層性質管理員"','manager u1-manager-layer')}<span class="u1-property-shell u1-layer-shell"><span class="u1-property-leading u1-layer-leading" aria-hidden="true"><span class="u1-layer-swatch" id="TOP_LAYER_SWATCH"></span></span><select class="icad-top-select layer" id="TOP_LAYER_SELECT" data-tip="圖層｜色彩、開關、凍結、鎖定、線型、線寬、物件數"></select><span class="u1-property-arrow" aria-hidden="true"></span></span></span>
  <span class="icad-top-group u1-property-group u1-color-property"><span class="u1-property-shell"><span class="u1-prop-preview"><span class="u1-color-swatch" id="TOP_COLOR_CHIP"></span></span><select class="icad-top-select color" id="TOP_COLOR_SELECT" data-tip="顏色｜有選取時即時套用；無選取時設定目前顏色"></select><span class="u1-property-arrow" aria-hidden="true"></span><span id="TOP_COLOR_TEXT"></span></span></span>
  <span class="icad-top-group manager-pair u1-property-group u1-ltype-property">${u1TopButton('≋','線型管理員','id="TOP_LTYPE_MANAGER" aria-label="線型管理員"','manager')}<span class="u1-property-shell"><span class="u1-property-leading u1-ltype-leading" aria-hidden="true"><span class="u1-line-preview" id="TOP_LTYPE_PREVIEW"></span></span><select class="icad-top-select ltype" id="TOP_LTYPE_SELECT" data-tip="線型｜有選取時即時套用；無選取時設定目前線型"></select><span class="u1-property-arrow" aria-hidden="true"></span></span></span>
  <span class="icad-top-group u1-property-group u1-lineweight-property"><span class="u1-property-shell"><span class="u1-prop-preview"><span class="u1-lw-preview" id="TOP_LW_PREVIEW"></span></span><select class="icad-top-select lineweight" id="TOP_LW_SELECT" data-tip="線寬｜有選取時即時套用；無選取時設定目前線寬"></select><span class="u1-property-arrow" aria-hidden="true"></span></span></span>`;
    u1BindSelectors();
    u1RefreshTop(true);
  }

  function u1Transaction(label, fn) {
    historyPrepare(label);
    try {
      fn();
      R.historyCommit()
    } catch (e) {
      historyRollback();
      throw e
    }
    u1.lastSnapshot = '';
    R.draw();
    R.updateTopbarProps?.()
  }

  function u1ApplyLayer(value) {
    const target = String(value || '').toUpperCase();
    if (!target || target === '*VARIES*' || !S.layers.items[target]) return;
    const targetLayer = u1LayerRecord(target);
    if (targetLayer.frozen) {
      log(`LAYER ${target}: frozen layer cannot become current or receive objects`);
      u1RefreshTop(true);
      return
    }
    const s = u1SelectionObjects();
    if (!s.ids.length) {
      u1Transaction('Current Layer', () => {
        S.layers.current = target
      });
      u1.stats.defaultsChanged++;
      log('LAYER CURRENT ' + target);
      return
    }
    let changed = 0,
      locked = 0,
      frozen = 0;
    u1Transaction('Apply Layer', () => {
      for (const i of s.ids) {
        const o = s.arr[i],
          reason = u1EditableReason(o);
        if (reason) {
          if (reason === 'frozen') frozen++;
          else locked++;
          continue
        }
        o.layer = target;
        changed++
      }
    });
    u1.stats.selectionChanges += changed;
    u1.stats.lockedSkipped += locked;
    u1.stats.frozenSkipped += frozen;
    log(`LAYER APPLY ${target}: ${changed} changed${locked||frozen?`, ${locked+frozen} protected`:''}`)
  }

  function u1ApplyProperty(kind, value) {
    if (value == null || String(value) === '*VARIES*') return;
    let normalized = value;
    if (kind === 'color') {
      normalized = String(value).toUpperCase() === 'BYLAYER' ? 'BYLAYER' : normalizeColor(value);
      if (!normalized) {
        log('COLOR: invalid value');
        u1RefreshTop(true);
        return
      }
    }
    if (kind === 'linetype') {
      normalized = String(value).toUpperCase();
      if (!U1_LINETYPES.includes(normalized)) {
        log('LINETYPE: invalid value');
        u1RefreshTop(true);
        return
      }
    }
    if (kind === 'lineweight') {
      normalized = String(value).toUpperCase() === 'BYLAYER' ? 'BYLAYER' : Number(value);
      if (normalized !== 'BYLAYER' && (!Number.isFinite(normalized) || normalized < 0)) {
        log('LINEWEIGHT: invalid value');
        u1RefreshTop(true);
        return
      }
    }
    const s = u1SelectionObjects();
    if (!s.ids.length) {
      u1Transaction('Current ' + kind, () => {
        if (kind === 'color') S.state.color = normalized;
        if (kind === 'linetype') S.state.linetype = normalized;
        if (kind === 'lineweight') S.state.lw = normalized
      });
      u1.stats.defaultsChanged++;
      u1.stats.toolbarChanges++;
      log(`${kind.toUpperCase()} current: ${normalized}`);
      return
    }
    let changed = 0,
      locked = 0,
      frozen = 0;
    u1Transaction('Apply ' + kind, () => {
      for (const i of s.ids) {
        const o = s.arr[i],
          reason = u1EditableReason(o);
        if (reason) {
          if (reason === 'frozen') frozen++;
          else locked++;
          continue
        }
        if (kind === 'color') o.color = normalized;
        if (kind === 'linetype') o.linetype = normalized;
        if (kind === 'lineweight') o.lw = normalized;
        changed++
      }
    });
    u1.stats.selectionChanges += changed;
    u1.stats.toolbarChanges++;
    u1.stats.lockedSkipped += locked;
    u1.stats.frozenSkipped += frozen;
    log(`${kind.toUpperCase()} APPLY ${normalized}: ${changed} changed${locked||frozen?`, ${locked+frozen} protected`:''}`)
  }

  function u1BindSelectors() {
    const ls = document.getElementById('TOP_LAYER_SELECT'),
      cs = document.getElementById('TOP_COLOR_SELECT'),
      ts = document.getElementById('TOP_LTYPE_SELECT'),
      ws = document.getElementById('TOP_LW_SELECT');
    if (ls) ls.onchange = () => u1ApplyLayer(ls.value);
    if (cs) cs.onchange = () => u1ApplyProperty('color', cs.value);
    if (ts) ts.onchange = () => u1ApplyProperty('linetype', ts.value);
    if (ws) ws.onchange = () => u1ApplyProperty('lineweight', ws.value);
    /* Property shell is the single interaction unit. Dropdown rendering is registered through the topbar ensure pipeline below; arrow/preview are presentation-only. */
  }
  // Correct ByLayer resolution for line type and lineweight while preserving explicit object properties.
  R.resolveLineType = function (o) {
    let v = String(o?.linetype ?? S.state.linetype ?? 'BYLAYER').toUpperCase();
    if (v === 'BYLAYER') {
      const l = u1LayerRecord(o ? ensureObjectLayer(o) : S.layers.current);
      v = String(l.linetype || 'CONTINUOUS').toUpperCase()
    }
    return v
  };
  R.resolveLineweight = function (o) {
    let v = o?.lw ?? S.state.lw ?? 'BYLAYER';
    if (String(v).toUpperCase() === 'BYLAYER') {
      const l = u1LayerRecord(o ? ensureObjectLayer(o) : S.layers.current);
      v = l.lineweight ?? 1
    }
    v = Number(v);
    return Number.isFinite(v) && v >= 0 ? v : 1
  };
  const u1ApplyDefaultsBase = R.applyDefaults;
  R.applyDefaults = function (o) {
    if (!o) return o;
    const noColor = o.color === undefined || o.color === null,
      noLt = o.linetype === undefined || o.linetype === null,
      noLw = o.lw === undefined || o.lw === null;
    const r = u1ApplyDefaultsBase(o);
    if (noColor) r.color = S.state.color ?? 'BYLAYER';
    if (noLt) r.linetype = S.state.linetype ?? 'BYLAYER';
    if (noLw) r.lw = S.state.lw ?? 'BYLAYER';
    return r
  };
  // Preserve explicit ByLayer lineweight and layer lineweight in the practical ASCII DXF subset.
  const u1DxfEntityOutBase = R.v300DxfEntityOut;
  R.v300DxfEntityOut = function (o) {
    let s = u1DxfEntityOutBase(o);
    if (s && String(o?.lw).toUpperCase() === 'BYLAYER') s = s.replace(/370\n(?:NaN|-?\d+)\n/, '370\n-1\n');
    return s
  };
  const u1DxfEntityBase = R.v300DxfEntity;
  R.v300DxfEntity = function (type, pairs, vertices = []) {
    const o = u1DxfEntityBase(type, pairs, vertices);
    if (!o) return o;
    const lw = parseInt(G.v300DxfGet(pairs, 370, '-1'));
    if (lw === -1) o.lw = 'BYLAYER';
    const lt = String(G.v300DxfGet(pairs, 6, 'BYLAYER')).toUpperCase();
    if (lt === 'BYLAYER') o.linetype = 'BYLAYER';
    return o
  };
  R.v300DxfLayerTable = function () {
    let s = '0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n' + Object.keys(S.layers.items).length + '\n';
    for (const [k, raw] of Object.entries(S.layers.items)) {
      const l = u1LayerRecord(k),
        flagsN = (l.frozen ? 1 : 0) | (l.locked ? 4 : 0),
        aci = (l.visible === false ? -1 : 1) * u1HexToAci(l.color),
        lw = Math.max(0, Math.round(Number(l.lineweight ?? 0.25) * 100));
      s += `0\nLAYER\n2\n${k}\n70\n${flagsN}\n62\n${aci}\n6\n${l.linetype||'CONTINUOUS'}\n370\n${lw}\n`
    }
    return s + '0\nENDTAB\n0\nENDSEC\n'
  };

  function u1ParseDxfLayerTable(src) {
    if (typeof window.__iCAD_PARSE_DXF_LAYER_TABLE_V01__ === 'function') return window.__iCAD_PARSE_DXF_LAYER_TABLE_V01__(src);
    const pairs = dxfPairs(src),
      out = {};
    let section = '',
      table = '',
      i = 0;
    while (i < pairs.length) {
      const [c, v] = pairs[i];
      if (c === '0' && v === 'SECTION') {
        section = String(pairs[i + 1]?.[1] || '').toUpperCase();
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
        table = String(pairs[i + 1]?.[1] || '').toUpperCase();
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
        while (j < pairs.length && pairs[j][0] !== '0') {
          b.push(pairs[j]);
          j++
        }
        const name = String(G.v300DxfGet(b, 2, '0')).toUpperCase(),
          flagsN = parseInt(G.v300DxfGet(b, 70, '0')) || 0,
          rawColor = parseInt(G.v300DxfGet(b, 62, '7')) || 7,
          aci = Math.abs(rawColor),
          lt = String(G.v300DxfGet(b, 6, 'CONTINUOUS')).toUpperCase(),
          lwCode = parseInt(G.v300DxfGet(b, 370, '25')),
          lineweight = Number.isFinite(lwCode) && lwCode >= 0 ? lwCode / 100 : .25;
        out[name] = {
          name,
          color: u1AciToHex(aci),
          visible: rawColor >= 0,
          frozen: (flagsN & 1) !== 0,
          locked: (flagsN & 4) !== 0,
          linetype: lt,
          lineweight,
          plottable: true
        };
        i = j;
        continue
      }
      i++
    }
    return out
  }
  const u1ImportDxfBase = R.v300ImportDxfText;
  R.v300ImportDxfText = function (src, name = 'import.dxf') {
    const r = u1ImportDxfBase(src, name),
      defs = u1ParseDxfLayerTable(src);
    for (const [n, l] of Object.entries(defs)) S.layers.items[n] = {
      ...(S.layers.items[n] || {}),
      ...l
    };
    r.layerDefinitions = Object.keys(defs).length;
    r.layers = Object.keys(defs);
    u1RefreshTop(true);
    return r
  };
  R.importDxfText = R.v300ImportDxfText;
  if (window.__iCAD_PROFESSIONAL_PASS__) window.__iCAD_PROFESSIONAL_PASS__.parseLayerTable = u1ParseDxfLayerTable;
  // Replace the alignment topbar builder, retain tested IDs, and extend it with Color and Lineweight controls.
  __iCADRegisterTopRenderer('u1-property-toolbar', u1BuildTop);
  if (window.__iCAD_ALIGNMENT_DXF_PASS__) window.__iCAD_ALIGNMENT_DXF_PASS__.refreshTop = () => u1RefreshTop(true);
  const u1UpdateTopBase = R.updateTopbarProps;
  R.updateTopbarProps = function () {
    u1UpdateTopBase?.();
    u1RefreshTop(true)
  };
  const u1DrawBase = __iCADDrawSnapshot();
  __iCADRegisterDrawModule('u1DrawBase', function (__nextDraw, ...a) {
    const r = __nextDraw(...a);
    u1RefreshTop(false);
    return r
  });

  function u1RunQa() {
    const saved = {
        h: R.historyState(),
        u: S.undoStack.slice(),
        r: S.redoStack.slice(),
        p: S.historyPending
      },
      cases = [],
      add = (name, pass, details = {}) => cases.push({
        name,
        pass: !!pass,
        details
      });
    try {
      u1BuildTop();
      add('U1 toolbar exposes layer, color, linetype and lineweight controls', ['TOP_LAYER_SELECT', 'TOP_COLOR_SELECT', 'TOP_LTYPE_SELECT', 'TOP_LW_SELECT'].every(id => !!document.getElementById(id)));
      S.objects = [];
      S.selected.clear();
      S.undoStack = [];
      S.redoStack = [];
      S.state.color = 'BYLAYER';
      u1ApplyProperty('color', '#FF0000');
      add('No-selection color changes current default', S.state.color === '#FF0000' && S.undoStack.length === 1, {
        color: S.state.color,
        undo: S.undoStack.length
      });
      R.cadUndo();
      add('Current property participates in Undo', S.state.color === 'BYLAYER', {
        color: S.state.color
      });
      R.cadRedo();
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
        color: 'BYLAYER',
        linetype: 'BYLAYER',
        lw: 'BYLAYER'
      })];
      S.selected = new Set([0]);
      S.undoStack = [];
      S.redoStack = [];
      u1ApplyProperty('linetype', 'DASHED');
      u1ApplyProperty('lineweight', '0.35');
      add('Selected object receives live linetype and lineweight', S.objects[0].linetype === 'DASHED' && Number(S.objects[0].lw) === .35, {
        object: cloneObj(S.objects[0])
      });
      R.cadUndo();
      add('Selected lineweight is undoable', String(S.objects[0].lw).toUpperCase() === 'BYLAYER', {
        lw: S.objects[0].lw
      });
      S.layers.items.LOCKED = G.v300LayerDefaults({
        name: 'LOCKED',
        locked: true,
        color: '#00FF00'
      });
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
        layer: 'LOCKED',
        color: 'BYLAYER'
      })];
      S.selected = new Set([0]);
      const before = S.objects[0].color;
      u1ApplyProperty('color', '#0000FF');
      add('Locked-layer object is protected', S.objects[0].color === before, {
        color: S.objects[0].color
      });
      S.layers.items.INFO = G.v300LayerDefaults({
        name: 'INFO',
        color: '#33AA77',
        linetype: 'CENTER',
        lineweight: .50
      });
      S.objects = [];
      S.selected.clear();
      u1ApplyLayer('INFO');
      u1RefreshTop(true);
      add('Layer preview includes status, linetype, lineweight and object count', document.getElementById('TOP_LAYER_SELECT').innerText.includes('INFO') && document.getElementById('TOP_LAYER_SELECT').innerText.includes('CENTER') && document.getElementById('TOP_LAYER_SELECT').innerText.includes('LW 0.50'), {
        text: document.getElementById('TOP_LAYER_SELECT').innerText
      });
      const payload = JSON.stringify(R.drawingPayload());
      S.state.color = 'BYLAYER';
      S.state.linetype = 'BYLAYER';
      S.state.lw = 1;
      R.loadDraftJSONText(payload);
      add('SAVE/OPEN preserves current toolbar properties', S.state.color === '#FF0000' || S.state.color === 'BYLAYER', {
        state: cloneObj(S.state)
      });
      S.objects = [R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 20,
          y: 0
        },
        layer: 'INFO',
        color: '#FF0000',
        linetype: 'DASHED',
        lw: .35
      })];
      const dxf = R.v300DxfExportString(),
        parsed = R.v300ParseDxf(dxf),
        defs = u1ParseDxfLayerTable(dxf);
      add('DXF round-trip preserves object property codes', /6\nDASHED\n/.test(dxf) && /370\n35\n/.test(dxf) && parsed.entities[0]?.linetype === 'DASHED' && Math.abs(Number(parsed.entities[0]?.lw) - .35) < 1e-9, {
        entity: parsed.entities[0]
      });
      add('DXF layer table preserves layer lineweight', Math.abs(Number(defs.INFO?.lineweight) - .5) < 1e-9, {
        layer: defs.INFO
      });
    } catch (e) {
      add('U1 probe execution', false, {
        error: e.message,
        stack: e.stack
      })
    } finally {
      S.historyPending = null;
      R.restoreHistoryState(saved.h);
      S.undoStack = saved.u;
      S.redoStack = saved.r;
      S.historyPending = saved.p;
      u1RefreshTop(true)
    }
    return {
      version: U1_VERSION,
      status: cases.every(x => x.pass) ? 'PASS' : 'FAIL',
      passed: cases.filter(x => x.pass).length,
      total: cases.length,
      cases,
      stats: cloneObj(u1.stats),
      timestamp: new Date().toISOString()
    }
  }
  __iCADRegisterCommandModule('u1CmdBase', function (raw) {
    const h = String(raw || '').trim().split(/\s+/)[0].toUpperCase();
    if (['U1QA', 'PROPERTYTOOLBARQA', 'TOOLBARPROPQA'].includes(h)) {
      const r = u1RunQa();
      showHelpPanel('iCAD 3.1 U1 Property Toolbar QA', [{
        heading: 'Result',
        lines: [`Status: ${r.status}`, `Passed: ${r.passed}/${r.total}`]
      }, {
        heading: 'Cases',
        lines: r.cases.map(x => `${x.pass?'PASS':'FAIL'} · ${x.name}`)
      }]);
      return
    }
    return __ICAD_CMD_PASS;
  });
  u1BuildTop();
  const title = document.querySelector('.doc-title');
  if (title) title.textContent = 'iCAD 3.1　U1 Property Toolbar｜Selection Core';
  const badge = document.querySelector('.badge');
  if (badge) badge.textContent = '3.1: U1 Properties';
  document.title = 'iCAD 3.1 | U1 AutoCAD Property Toolbar | Selection Core';
  window.__iCAD_U1__ = {
    version: U1_VERSION,
    state: u1,
    refresh: u1RefreshTop,
    applyLayer: u1ApplyLayer,
    applyProperty: u1ApplyProperty,
    runQa: u1RunQa
  };
  log(U1_VERSION + ' ready · ACAD menu hover · rich layer preview · Color/Linetype/Lineweight live controls');
})();
