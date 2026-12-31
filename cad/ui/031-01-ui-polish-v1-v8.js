// Split part of 031-ui-polish-v1-v17.js (health close-out, statement order preserved).
import {
  __ICAD_CMD_PASS,
  __iCADInputRouter,
  __iCADMenuEl,
  __iCADRegisterCommandModule,
  __iCADRegisterDrawModule,
  activeEditObjects,
  autoGeometryOptimize,
  eraseActiveSelection,
  historyPrepare,
  historyRollback,
  importPosterRecipeObject,
  layerObjectCounts,
  log,
  menuDefs,
  recipeFile,
  rememberSelection,
  selectAllVisible,
  selectNone,
  showHelpPanel,
  zoomExtents
} from '../platform/core/core.js';
import {
  G,
  R,
  S
} from '../platform/core/state.js';

// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
/* iCAD ui-polish bundle: 031-ui-polish-v1 … 060-ui-polish-v17 concatenated in original load order.
/* ===== ui/031-ui-polish-v1.js ===== */
(() => {
  'use strict';
  const UI_VERSION = 'iCAD 3.2 F1 UI Polish v1';
  if (!window.__iCADTopbarEnsurePipeline) {
    const jobs = new Map();
    let scheduled = false,
      running = false;
    const topbar = document.getElementById('topbar');
    const observer = topbar ? new MutationObserver(() => schedule()) : null;
    const observe = () => {
      if (observer && topbar?.isConnected) observer.observe(topbar, {
        childList: true,
        subtree: true
      })
    };
    const run = () => {
      if (running) return;
      scheduled = false;
      running = true;
      if (observer) observer.disconnect();
      try {
        for (const [name, fn] of jobs) {
          try {
            fn()
          } catch (err) {
            console.error('[iCAD topbar pipeline] ' + name, err)
          }
        }
      } finally {
        running = false;
        observe()
      }
    };

    function schedule() {
      if (scheduled || running) return;
      scheduled = true;
      requestAnimationFrame(run)
    }
    observe();
    window.__iCADTopbarEnsurePipeline = {
      register(name, fn) {
        if (name && typeof fn === 'function') jobs.set(name, fn)
      },
      run,
      schedule,
      observer,
      state() {
        return {
          scheduled,
          running,
          jobs: jobs.size
        }
      },
      get size() {
        return jobs.size
      }
    };
  }
  window.__iCADRegisterTopbarEnsure = (name, fn) => window.__iCADTopbarEnsurePipeline.register(name, fn);
  window.__iCAD_UI_PIPELINE_V1__ = window.__iCADTopbarEnsurePipeline;
  const h = s => String(s ?? '').replace(/[&<>\"]/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '\"': '&quot;'
  } [c]));

  function polishTop() {
    const top = document.getElementById('topbar');
    if (!top) return;
    const menuBtns = [...top.querySelectorAll('[data-pass-menu]')];
    const zoom = menuBtns.find(b => b.dataset.passMenu === 'zoom');
    if (zoom) {
      zoom.textContent = '縮放 ▾';
      zoom.classList.remove('wide');
      zoom.classList.add('medium')
    }
    for (const key of ['viewport', 'measure']) {
      const b = menuBtns.find(x => x.dataset.passMenu === key);
      if (b) {
        b.classList.remove('wide');
        b.classList.add('medium')
      }
    }
    const ma = top.querySelector('[data-pass-cmd="MATCHPROP"]');
    if (ma) {
      ma.classList.remove('wide');
      ma.classList.add('medium')
    }
    const c = top.querySelector('#TOP_COLOR_SELECT'),
      lt = top.querySelector('#TOP_LTYPE_SELECT'),
      lw = top.querySelector('#TOP_LW_SELECT');
    [c, lt, lw].forEach(x => x?.closest('.u1-property-group')?.classList.add('ui-equal-property'));
    const lm = top.querySelector('#TOP_LTYPE_MANAGER');
    if (lm && lt) {
      const group = lt.closest('.u1-property-group');
      if (group && lm.parentElement !== group) {
        group.insertBefore(lm, group.firstChild)
      }
    }
    const ls = top.querySelector('#TOP_LAYER_SELECT');
    if (ls && !ls.dataset.uiPolished) {
      ls.dataset.uiPolished = '1';
      ls.addEventListener('mousedown', () => setTimeout(polishLayerSelect, 0));
      ls.addEventListener('change', () => {
        if (ls.value === '__MANAGER__') {
          openLayerManager();
          setTimeout(() => {
            ls.value = S.layers.current
          }, 0)
        }
      });
      new MutationObserver(() => polishLayerSelect()).observe(ls, {
        childList: true
      })
    }
    polishLayerSelect();
  }

  function polishLayerSelect() {
    const s = document.getElementById('TOP_LAYER_SELECT');
    if (!s || s.dataset.busy === '1' || s.options[0]?.value === '__MANAGER__') return;
    s.dataset.busy = '1';
    const old = s.value,
      opts = [...s.options].filter(o => o.value !== '__MANAGER__');
    s.innerHTML = '';
    const m = document.createElement('option');
    m.value = '__MANAGER__';
    m.textContent = '⚙ 圖層性質管理員…';
    s.appendChild(m);
    for (const o of opts) {
      const name = o.value,
        l = S.layers.items?.[name] || {},
        n = document.createElement('option');
      n.value = name;
      n.textContent = `${name===S.layers.current?'✓':'　'} ${l.visible===false?'○':'●'} ${l.frozen?'❄':'☀'} ${l.locked?'🔒':'🔓'}  ${name}`;
      s.appendChild(n)
    }
    if ([...s.options].some(o => o.value === old)) s.value = old;
    else if ([...s.options].some(o => o.value === S.layers.current)) s.value = S.layers.current;
    s.dataset.busy = '0';
  }

  function tx(label, fn) {
    historyPrepare(label);
    try {
      fn();
      R.historyCommit()
    } catch (e) {
      historyRollback();
      throw e
    }
    R.draw();
    R.updateTopbarProps?.()
  }

  function ensureManager() {
    let b = document.getElementById('uiLayerManagerBackdrop');
    if (b) return b;
    b = document.createElement('div');
    b.id = 'uiLayerManagerBackdrop';
    b.innerHTML = '<div id="uiLayerManager"></div>';
    document.body.appendChild(b);
    b.addEventListener('mousedown', e => {
      if (e.target === b) b.style.display = 'none'
    });
    return b
  }

  function rows() {
    const counts = layerObjectCounts?.() || {};
    return Object.keys(S.layers.items || {}).sort((a, b) => a === '0' ? -1 : b === '0' ? 1 : a.localeCompare(b)).map(name => {
      const l = S.layers.items[name] || {};
      if (l.transparency == null) l.transparency = 0;
      if (l.description == null) l.description = '';
      return `<tr data-layer="${h(name)}" class="${name===S.layers.current?'current':''}"><td><input type="radio" name="cur" ${name===S.layers.current?'checked':''}></td><td><input data-f="name" value="${h(name)}" ${name==='0'?'readonly':''}></td><td><input type="checkbox" data-f="visible" ${l.visible!==false?'checked':''}></td><td><input type="checkbox" data-f="frozen" ${l.frozen?'checked':''}></td><td><input type="checkbox" data-f="locked" ${l.locked?'checked':''}></td><td><input type="color" data-f="color" value="${/^#[0-9a-f]{6}$/i.test(l.color||'')?l.color:'#ffffff'}"></td><td><select data-f="linetype">${['CONTINUOUS','DASHED','CENTER','DOT','PHANTOM'].map(t=>`<option ${String(l.linetype||'CONTINUOUS').toUpperCase()===t?'selected':''}>${t}</option>`).join('')}</select></td><td><input type="number" min="0" step="0.05" data-f="lineweight" value="${Number(l.lineweight??.25)}"></td><td><input type="number" min="0" max="90" step="1" data-f="transparency" value="${Number(l.transparency||0)}"></td><td><input type="checkbox" data-f="plottable" ${l.plottable!==false?'checked':''}></td><td><input data-f="description" value="${h(l.description||'')}"></td><td>${counts[name]||0}</td><td><button data-del ${name==='0'?'disabled':''}>×</button></td></tr>`
    }).join('')
  }

  function openLayerManager() {
    const b = ensureManager(),
      p = b.firstElementChild;
    p.innerHTML = `<div class="head"><strong>圖層性質管理員</strong><button data-close>×</button></div><div class="toolbar"><button data-new title="新增圖層">＋</button><button data-set title="設為目前圖層">✓</button><button data-refresh title="重新整理">↻</button><span class="grow"></span><label>搜尋圖層 <input data-filter type="search" placeholder="名稱或描述"></label><button title="圖層設定">⚙</button></div><div class="body"><table><thead><tr><th style="width:42px">狀態</th><th style="width:130px">名稱</th><th style="width:40px">開</th><th style="width:48px">凍結</th><th style="width:48px">鎖定</th><th style="width:58px">顏色</th><th style="width:96px">線型</th><th style="width:68px">線粗</th><th style="width:70px">透明度</th><th style="width:48px">列印</th><th style="width:150px">描述</th><th style="width:48px">物件</th><th style="width:38px"></th></tr></thead><tbody>${rows()}</tbody></table></div><div class="foot"><span>全部：${Object.keys(S.layers.items||{}).length} 個圖層｜目前圖層：${h(S.layers.current)}</span><button data-close>關閉</button></div>`;
    b.style.display = 'flex';
    p.querySelectorAll('[data-close]').forEach(x => x.onclick = () => b.style.display = 'none');
    p.querySelector('[data-refresh]').onclick = openLayerManager;
    p.querySelector('[data-new]').onclick = () => {
      let i = 1,
        n = 'LAYER_' + i;
      while (S.layers.items[n]) n = 'LAYER_' + (++i);
      tx('Layer New', () => {
        S.layers.items[n] = G.v300LayerDefaults({
          name: n,
          color: '#ffffff'
        });
        S.layers.items[n].transparency = 0;
        S.layers.items[n].description = '';
        S.layers.current = n
      });
      openLayerManager()
    };
    p.querySelector('[data-set]').onclick = () => {
      const n = p.querySelector('input[name=cur]:checked')?.closest('tr')?.dataset.layer;
      if (n) {
        tx('Layer Current', () => S.layers.current = n);
        openLayerManager()
      }
    };
    p.querySelector('[data-filter]').oninput = e => {
      const q = e.target.value.toLowerCase();
      p.querySelectorAll('tbody tr').forEach(r => {
        const l = S.layers.items[r.dataset.layer] || {};
        r.style.display = !q || r.dataset.layer.toLowerCase().includes(q) || String(l.description || '').toLowerCase().includes(q) ? '' : 'none'
      })
    };
    p.querySelectorAll('tbody tr').forEach(r => {
      const old = r.dataset.layer;
      r.querySelector('input[name=cur]').onchange = () => {
        tx('Layer Current', () => S.layers.current = old);
        openLayerManager()
      };
      r.querySelectorAll('[data-f]').forEach(inp => inp.onchange = () => {
        const l = S.layers.items[old],
          k = inp.dataset.f;
        if (!l) return;
        if (k === 'name') {
          const nu = String(inp.value || '').trim().toUpperCase();
          if (!nu || nu === old || S.layers.items[nu] || old === '0') return openLayerManager();
          tx('Layer Rename', () => {
            S.layers.items[nu] = {
              ...l,
              name: nu
            };
            delete S.layers.items[old];
            S.objects.forEach(o => {
              if (String(o.layer || '0').toUpperCase() === old) o.layer = nu
            });
            if (S.layers.current === old) S.layers.current = nu
          });
          return openLayerManager()
        }
        if (k === 'frozen' && old === S.layers.current) {
          inp.checked = false;
          return
        }
        tx('Layer ' + k, () => {
          if (['visible', 'frozen', 'locked', 'plottable'].includes(k)) l[k] = inp.checked;
          else if (k === 'color') l.color = inp.value.toUpperCase();
          else if (k === 'linetype') l.linetype = inp.value;
          else if (k === 'lineweight') l.lineweight = Math.max(0, Number(inp.value) || 0);
          else if (k === 'transparency') l.transparency = Math.max(0, Math.min(90, Number(inp.value) || 0));
          else if (k === 'description') l.description = String(inp.value || '')
        });
        openLayerManager()
      });
      r.querySelector('[data-del]').onclick = () => {
        if (old === '0' || (counts => counts[old] || 0)(layerObjectCounts?.() || {})) return;
        tx('Layer Delete', () => {
          delete S.layers.items[old];
          if (S.layers.current === old) S.layers.current = '0'
        });
        openLayerManager()
      }
    })
  }
  window.__iCAD_ALIGNMENT_DXF_PASS__.openLayerManager = openLayerManager;
  const erase = () => eraseActiveSelection('Erase Selection');
  R.v31ContextItems = function () {
    if (S.v31GripSession) return [];
    if (S.mode !== 'SELECT') return [{
      label: '完成 ' + S.mode,
      hint: 'Enter',
      action: () => R.v31FinishCurrent('right-click')
    }, {
      label: '取消 ' + S.mode,
      hint: 'Esc',
      action: () => R.cancelActiveCommandToSelect('Cancel')
    }];
    if (S.selected.size) return [{
      label: '移動',
      hint: 'M',
      action: () => R.setMode('MOVE')
    }, {
      label: '複製',
      hint: 'CO',
      action: () => R.setMode('COPY')
    }, {
      label: '旋轉',
      hint: 'RO',
      action: () => R.setMode('ROTATE')
    }, {
      label: '比例',
      hint: 'SC',
      action: () => R.setMode('SCALE')
    }, {
      label: '鏡射',
      hint: 'MI',
      action: () => R.setMode('MIRROR')
    }, '-', {
      label: '性質',
      hint: 'PR',
      action: () => R.cmd('PROPERTIES')
    }, '-', {
      label: '刪除',
      hint: 'Del',
      action: erase
    }, {
      label: '取消選取',
      action: selectNone
    }];
    return [{
      label: '重複 ' + S.v31LastExecutableCommand,
      hint: 'Enter',
      action: G.v31RepeatLast
    }, '-', {
      label: '平移',
      hint: 'PAN',
      action: () => R.setMode('PAN')
    }, {
      label: '視窗縮放',
      hint: 'ZW',
      action: () => R.setMode('ZOOMW')
    }, {
      label: '全部顯示',
      hint: 'ZE',
      action: zoomExtents
    }, '-', {
      label: '快速選取',
      hint: 'QSELECT',
      action: () => R.cmd('QSELECT')
    }, {
      label: '全選',
      hint: 'Ctrl+A',
      action: selectAllVisible
    }, '-', {
      label: '復原',
      hint: 'Ctrl+Z',
      disabled: !S.undoStack.length,
      action: R.cadUndo
    }, {
      label: '重做',
      hint: 'Ctrl+Y',
      disabled: !S.redoStack.length,
      action: R.cadRedo
    }]
  };
  __iCADRegisterDrawModule('uiDrawBase', function (__nextDraw, ...a) {
    const r = __nextDraw(...a);
    queueMicrotask(polishLayerSelect);
    return r
  });
  window.__iCADRegisterTopbarEnsure('ui-v1', polishTop);
  polishTop();
  window.__iCAD_UI_POLISH_V1__ = {
    version: UI_VERSION,
    openLayerManager,
    polishTop
  };
  log(UI_VERSION + ' ready');
})();
/* ===== ui/033-ui-polish-v2.js ===== */
(() => {
  'use strict';
  const UI2 = 'iCAD 3.2 F1 UI Polish v2';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  } [c]));

  function reorderTop() {
    const top = document.getElementById('topbar');
    if (!top) return;
    const layer = document.getElementById('TOP_LAYER_SELECT')?.closest('.u1-property-group');
    const color = document.getElementById('TOP_COLOR_SELECT')?.closest('.u1-property-group');
    const lt = document.getElementById('TOP_LTYPE_SELECT')?.closest('.u1-property-group');
    const lw = document.getElementById('TOP_LW_SELECT')?.closest('.u1-property-group');
    const lm = document.getElementById('TOP_LTYPE_MANAGER');
    if (layer && color && lt && lw && lm) {
      let shell = top.querySelector('.ui-ltype-manager-standalone');
      if (!shell) {
        shell = document.createElement('span');
        shell.className = 'icad-top-group ui-ltype-manager-standalone'
      }
      if (lm.parentElement !== shell) shell.appendChild(lm);
      if (layer.nextElementSibling !== shell || shell.nextElementSibling !== color || color.nextElementSibling !== lt || lt.nextElementSibling !== lw) {
        layer.after(shell);
        shell.after(color);
        color.after(lt);
        lt.after(lw)
      }
    }
    top.querySelectorAll('[data-pass-menu="viewport"],[data-pass-cmd="MA"],[data-pass-menu="zoom"],[data-pass-menu="measure"]').forEach(b => {
      b.classList.remove('wide');
      b.classList.add('medium')
    });
  }

  function selectedObjects() {
    const a = activeEditObjects?.() || S.objects || [];
    return [...S.selected].map(i => a[i]).filter(Boolean)
  }

  function common(list, key, def = '') {
    if (!list.length) return def;
    const v = list[0]?.[key];
    return list.every(o => String(o?.[key]) === String(v)) ? v : '__MIXED__'
  }

  function geomSummary(o) {
    if (!o) return '';
    const t = String(o.type || '').toUpperCase();
    if (t === 'LINE') return `(${Number(o.a?.x||0).toFixed(2)}, ${Number(o.a?.y||0).toFixed(2)}) → (${Number(o.b?.x||0).toFixed(2)}, ${Number(o.b?.y||0).toFixed(2)})`;
    if (t === 'CIRCLE') return `中心 (${Number(o.c?.x||o.center?.x||0).toFixed(2)}, ${Number(o.c?.y||o.center?.y||0).toFixed(2)})；R ${Number(o.r||o.radius||0).toFixed(2)}`;
    if (Array.isArray(o.pts)) return `${o.pts.length} 個頂點${o.closed?'；閉合':''}`;
    return '依圖元類型編輯'
  }

  function ensurePanel() {
    let p = document.getElementById('icadPropertiesPanel');
    if (p) return p;
    p = document.createElement('div');
    p.id = 'icadPropertiesPanel';
    document.body.appendChild(p);
    return p
  }

  function fillSpec(o) {
    try {
      return window.__iCAD_F1__?.normalizeFill?.(o?.fillStyle || o?.fillColor || o?.fill || 'none') || {
        type: 'none',
        opacity: 1
      }
    } catch (e) {
      window.__iCAD_ERROR_CHANNEL_V1__?.report('031 fillSpec 填色解析失敗，退回 none', e);
      return {
        type: 'none',
        opacity: 1
      }
    }
  }

  function option(v, label, current) {
    return `<option value="${esc(v)}" ${String(current).toUpperCase()===String(v).toUpperCase()?'selected':''}>${esc(label)}</option>`
  }

  function renderProperties() {
    const list = selectedObjects(),
      p = ensurePanel();
    if (!list.length) {
      p.style.display = 'none';
      log('PROPERTIES: no selection');
      return
    }
    const one = list[0],
      layersList = Object.keys(S.layers.items || {}),
      layer = common(list, 'layer', '0'),
      color = common(list, 'color', 'BYLAYER'),
      lt = common(list, 'linetype', 'BYLAYER'),
      lw = common(list, 'lw', 'BYLAYER');
    const specs = list.map(fillSpec),
      fillType = specs.every(x => x.type === specs[0].type) ? specs[0].type : '__MIXED__',
      opacity = specs.every(x => x.opacity === specs[0].opacity) ? Math.round((specs[0].opacity ?? 1) * 100) : '';
    p.innerHTML = `<div class="pp-head"><span>性質</span><span class="grow"></span><span>${list.length} 個物件</span><button data-close>×</button></div><div class="pp-body">
 <section class="pp-section"><h4>一般</h4><div class="pp-grid">
 <label>物件類型</label><div class="pp-value"><input readonly value="${esc(list.every(o=>o.type===one.type)?String(one.type||'').toUpperCase():'多種類型')}"></div>
 <label>圖層</label><div class="pp-value"><select data-prop="layer">${layer==='__MIXED__'?'<option value="__MIXED__">*多重值*</option>':''}${layersList.map(n=>option(n,n,layer)).join('')}</select></div>
 <label>顏色</label><div class="pp-value"><select data-prop="color">${option('BYLAYER','ByLayer',color)}${option('#FFFFFF','白色',color)}${option('#FF0000','紅色',color)}${option('#FFFF00','黃色',color)}${option('#00FF00','綠色',color)}${option('#00FFFF','青色',color)}${option('#0000FF','藍色',color)}${option('#FF00FF','洋紅',color)}</select></div>
 <label>線型</label><div class="pp-value"><select data-prop="linetype">${['BYLAYER','CONTINUOUS','DASHED','CENTER','DOT','PHANTOM'].map(v=>option(v,v==='BYLAYER'?'ByLayer':v,lt)).join('')}</select></div>
 <label>線寬</label><div class="pp-value"><select data-prop="lw">${['BYLAYER','0.00','0.13','0.18','0.25','0.35','0.50','0.70','1.00'].map(v=>option(v,v==='BYLAYER'?'ByLayer':v+' mm',lw)).join('')}</select></div>
 </div></section>
 <section class="pp-section"><h4>幾何</h4><div class="pp-grid"><label>摘要</label><div class="pp-value"><input readonly value="${esc(list.length===1?geomSummary(one):'多重選取')}"></div><label>閉合</label><div class="pp-value"><input readonly value="${esc(list.every(o=>!!o.closed===!!one.closed)?(one.closed?'是':'否'):'多重值')}"></div></div></section>
 <section class="pp-section"><h4>填滿</h4><div class="pp-grid">
 <label>填滿類型</label><div class="pp-value"><select data-prop="fillType">${fillType==='__MIXED__'?'<option value="__MIXED__">*多重值*</option>':''}${option('none','無',fillType)}${option('solid','實色',fillType)}${option('linear','線性漸層',fillType)}${option('radial','放射漸層',fillType)}${option('pattern','圖案',fillType)}</select></div>
 <label>不透明度</label><div class="pp-value"><input data-prop="opacity" type="number" min="0" max="100" step="1" value="${esc(opacity)}"></div>
 <label>Stable ID</label><div class="pp-value"><input readonly value="${esc(list.length===1?(one.sourceRecipeId||one.stableId||one.id||'—'):'多重選取')}"></div>
 <label>Recipe 來源</label><div class="pp-value"><input readonly value="${esc(list.length===1?(one.sourceDocumentId||one.recipeDocumentId||one.sourceRecipeId?'Recipe entity':'手動圖元'):'多重選取')}"></div>
 </div></section></div><div class="pp-foot"><button data-refresh>重新整理</button><button class="primary" data-close>關閉</button></div>`;
    p.style.display = 'flex';
    p.querySelectorAll('[data-close]').forEach(b => b.onclick = () => p.style.display = 'none');
    p.querySelector('[data-refresh]').onclick = renderProperties;
    p.querySelectorAll('[data-prop]').forEach(el => el.onchange = () => applyPropertyChange(el.dataset.prop, el.value));
  }

  function applyPropertyChange(key, val) {
    const arr = activeEditObjects?.() || S.objects || [],
      ids = [...S.selected].filter(i => arr[i]);
    if (!ids.length) return false;
    if (['layer', 'color', 'linetype', 'lw'].includes(key)) {
      const a = window.__iCAD_PROPERTIES_ADAPTER_V01__ || window.__iCAD_OBJECT_MANAGEMENT_V01__?.propertiesAdapter,
        r = a?.apply?.(key === 'lw' ? 'lineweight' : key, val);
      if (!r?.ok) {
        log('PROPERTIES ' + key + ': ' + (r?.error || 'canonical adapter unavailable'));
        renderProperties();
        return false
      }
      renderProperties();
      log(`PROPERTIES ${key}: ${r.changed} changed`);
      return true
    }
    historyPrepare('Properties ' + key);
    let changed = 0;
    try {
      for (const i of ids) {
        const o = arr[i];
        if (!o || R.isObjectLocked?.(o)) continue;
        if (key === 'opacity') {
          const fs = fillSpec(o);
          if (fs.type !== 'none') {
            fs.opacity = Math.max(0, Math.min(1, (Number(val) || 0) / 100));
            o.fillStyle = fs;
            o.opacity = fs.opacity;
            o.posterSolid = fs.opacity >= .999;
            changed++
          }
        } else if (key === 'fillType') {
          if (val === '__MIXED__') continue;
          if (val === 'none') {
            o.fillStyle = {
              type: 'none',
              opacity: 1
            };
            o.fill = false;
            o.gradient = false;
            o.hatch = false
          } else if (val === 'solid') {
            const fs = window.__iCAD_F1__.normalizeFill({
              type: 'solid',
              color: o.fillColor || '#FFFFFF',
              opacity: o.opacity ?? 1
            });
            o.fillStyle = fs;
            o.fill = true;
            o.fillColor = fs.color;
            o.gradient = false;
            o.hatch = false
          } else if (val === 'linear' || val === 'radial') {
            const old = fillSpec(o),
              fs = window.__iCAD_F1__.normalizeFill({
                type: val,
                angle: old.angle || 0,
                stops: old.stops?.length >= 2 ? old.stops : [{
                  offset: 0,
                  color: '#FFFFFF'
                }, {
                  offset: 1,
                  color: '#000000'
                }],
                opacity: old.opacity ?? 1
              });
            o.fillStyle = fs;
            o.fill = true;
            o.gradient = true;
            o.gradientType = val;
            o.gradientStops = fs.stops;
            o.hatch = false
          } else if (val === 'pattern') {
            const fs = window.__iCAD_F1__.normalizeFill({
              type: 'pattern',
              pattern: 'ANSI31',
              angle: 45,
              scale: 1,
              color: '#FFFFFF',
              opacity: o.opacity ?? 1
            });
            o.fillStyle = fs;
            o.fill = true;
            o.hatch = true;
            o.gradient = false
          }
          changed++
        }
      }
      if (changed) R.historyCommit();
      else historyRollback()
    } catch (e) {
      historyRollback();
      log('PROPERTIES error: ' + e.message);
      return false
    }
    R.draw();
    R.updateTopbarProps?.();
    renderProperties();
    log(`PROPERTIES ${key}: ${changed} changed`);
    return changed > 0
  }
  __iCADRegisterCommandModule('prevCmd', function (raw) {
    const h = String(raw || '').trim().split(/\s+/)[0].toUpperCase();
    if (['PROPERTIES', 'PROP', 'PR'].includes(h)) {
      renderProperties();
      return
    }
    return __ICAD_CMD_PASS;
  });
  window.__iCADRegisterTopbarEnsure('ui-v2', reorderTop);
  reorderTop();
  window.__iCAD_UI_POLISH_V2__ = {
    version: UI2,
    reorderTop,
    openProperties: renderProperties
  };
  log(UI2 + ' ready');
})();
/* ===== ui/035-ui-polish-v3.js ===== */
(() => {
  'use strict';
  const UI3 = 'iCAD 3.2 F1 UI Polish v3';

  function ensureUi3() {
    const top = document.getElementById('topbar');
    if (!top) return;
    const manager = document.getElementById('TOP_LTYPE_MANAGER');
    if (manager) {
      manager.classList.add('small');
      if (manager.textContent !== '≋') manager.textContent = '≋';
      if (manager.dataset.tip !== '線型管理員 / LINETYPE') manager.dataset.tip = '線型管理員 / LINETYPE';
    }
    const lw = document.getElementById('TOP_LW_SELECT')?.closest('.u1-property-group');
    if (lw) {
      let shell = top.querySelector('.ui-ad-button-shell');
      if (!shell) {
        shell = document.createElement('span');
        shell.className = 'icad-top-group ui-ad-button-shell';
        const b = document.createElement('button');
        b.id = 'TOP_AD_BUTTON';
        b.className = 'icad-top-btn square';
        b.textContent = 'AD';
        b.dataset.tip = '自動繪圖 / ADIMPORT';
        b.setAttribute('aria-label', '自動繪圖 / ADIMPORT');
        b.onclick = () => {
          try {
            R.cmd('ADIMPORT REPLACE')
          } catch (e) {
            try {
              R.cmd('AUTODRAW REPLACE')
            } catch (_) {
              log('AD: ' + e.message)
            }
          }
        };
        shell.appendChild(b);
      }
      if (lw.nextElementSibling !== shell) lw.after(shell);
    }
  }
  window.__iCADRegisterTopbarEnsure('ui-v3', ensureUi3);
  ensureUi3();
  window.__iCAD_UI_POLISH_V3__ = {
    version: UI3,
    ensure: ensureUi3
  };
  log(UI3 + ' ready');
})();
/* ===== ui/037-ui-polish-v4.js ===== */
(() => {
  'use strict';
  const UI4 = 'iCAD 3.2 F1 UI Polish v4';

  function importDroppedRecipe(file) {
    if (!file) return;
    const name = String(file.name || 'recipe.json');
    if (!/\.json$/i.test(name)) {
      log('AD: 請使用 Recipe JSON');
      return;
    }
    const r = new FileReader();
    r.onload = ev => {
      try {
        const data = JSON.parse(String(ev.target.result || ''));
        if (G.iCADAutoDrawingSDK?.importRecipe) G.iCADAutoDrawingSDK.importRecipe(data, {
          mode: 'REPLACE'
        });
        else if (typeof importPosterRecipeObject === 'function') importPosterRecipeObject(data, name, 'REPLACE');
        else throw new Error('Auto Drawing importer unavailable');
        closeAdDialog();
      } catch (err) {
        log('AD: ' + err.message)
      }
    };
    r.readAsText(file);
  }

  function ensureAdDialog() {
    let d = document.getElementById('ICAD_AD_DIALOG');
    if (d) return d;
    d = document.createElement('div');
    d.id = 'ICAD_AD_DIALOG';
    d.innerHTML = `<div class="ad-card" role="dialog" aria-modal="true" aria-label="Auto Drawing"><div class="ad-head">Auto Drawing｜匯入 Recipe<button type="button" id="ICAD_AD_CLOSE">×</button></div><div class="ad-body"><div id="ICAD_AD_DROP">拖曳 Recipe JSON 到此處<br>工作畫面不會被中斷</div><div class="ad-actions"><button type="button" id="ICAD_AD_BROWSE">選擇檔案</button><button type="button" id="ICAD_AD_CANCEL">取消</button></div><div class="ad-note">提示：可拖曳 Recipe JSON 到此處，或使用檔案選擇器。</div></div></div>`;
    document.body.appendChild(d);
    const drop = d.querySelector('#ICAD_AD_DROP');
    ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => {
      e.preventDefault();
      drop.classList.add('drag')
    }));
    ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => {
      e.preventDefault();
      drop.classList.remove('drag')
    }));
    drop.addEventListener('drop', e => importDroppedRecipe(e.dataTransfer?.files?.[0]));
    d.querySelector('#ICAD_AD_CLOSE').onclick = closeAdDialog;
    d.querySelector('#ICAD_AD_CANCEL').onclick = closeAdDialog;
    d.querySelector('#ICAD_AD_BROWSE').onclick = () => {
      S.pendingRecipeAction = 'IMPORT';
      S.pendingRecipeImportMode = 'REPLACE';
      recipeFile.value = '';
      recipeFile.click()
    };
    d.addEventListener('click', e => {
      if (e.target === d) closeAdDialog()
    });
    return d;
  }

  function openAdDialog() {
    ensureAdDialog().classList.add('open');
    log('AD: 拖曳 Recipe JSON 或選擇檔案')
  }

  function closeAdDialog() {
    document.getElementById('ICAD_AD_DIALOG')?.classList.remove('open')
  }

  function patchUi4() {
    // Converged 2026-12-30: v4 AD-button onclick/tip were always overwritten later in the
    // same topbar pipeline run (v5 configureAD, then v6 patchAD openPlayer). Registration
    // retained so pipeline job set/order is unchanged; openAdDialog stays on the v4 API.
  }
  window.__iCADRegisterTopbarEnsure('ui-v4', patchUi4);
  __iCADInputRouter.register('legacy-key-12173', e => {
    if (e.key === 'Escape' && document.getElementById('ICAD_AD_DIALOG')?.classList.contains('open')) {
      e.stopPropagation();
      closeAdDialog()
    }
  }, 'capture', 1000);
  window.__iCAD_UI_POLISH_V4__ = {
    version: UI4,
    openAdDialog,
    closeAdDialog
  };
  log(UI4 + ' ready');
})();
/* ===== ui/039-ui-polish-v5.js ===== */
(() => {
  'use strict';
  const UI5 = 'iCAD 3.2 F1 UI Polish v5';
  const LOAD = '__ICAD_LOAD_LTYPE__',
    MANAGE = '__ICAD_MANAGE_LTYPE__';

  function solidHome() {
    const b = document.getElementById('BRANDHOME');
    if (!b) return;
    b.innerHTML = "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><defs><linearGradient id=\"icadGradIc\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"0%\"><stop offset=\"0%\" stop-color=\"#eef4f8\"/><stop offset=\"100%\" stop-color=\"#5fc2ff\"/></linearGradient></defs><circle class=\"i\" cx=\"12\" cy=\"12\" r=\"9\" /><path class=\"i\" d=\"M6.8 17.5L8.2 6L12 13L15.8 6L17.2 17.5\" /><path class=\"i\" d=\"M11.8 12.5c1.4 1.6 2.1 3 0 5.2-2-2.2-1.3-3.7 0-5.2\" /></svg>";
    b.dataset.tip = '回首頁 / iCAD Home';
    b.setAttribute('aria-label', '回首頁');
  }

  function configureAD() {
    const b = document.getElementById('TOP_AD_BUTTON');
    if (!b) return;
    b.textContent = '';
    b.dataset.tip = '自動繪圖 / ADIMPORT';
    b.setAttribute('aria-label', '自動繪圖 / ADIMPORT');
  }

  function addLinetypeCommands() {
    const lt = document.getElementById('TOP_LTYPE_SELECT');
    if (!lt) return;
    const manager = document.getElementById('TOP_LTYPE_MANAGER');
    if (manager) manager.remove();
    document.querySelectorAll('#topbar .ui-ltype-manager-standalone').forEach(x => x.remove());
    if (!lt.querySelector(`option[value="${LOAD}"]`)) {
      const sep = document.createElement('option');
      sep.disabled = true;
      sep.textContent = '────────';
      lt.appendChild(sep);
      const load = document.createElement('option');
      load.value = LOAD;
      load.textContent = '載入線型…';
      lt.appendChild(load);
      const manage = document.createElement('option');
      manage.value = MANAGE;
      manage.textContent = '線型管理員…';
      lt.appendChild(manage);
    }
    if (!lt.dataset.ui5Bound) {
      const previous = lt.onchange;
      lt.onchange = function (e) {
        const v = lt.value;
        if (v === LOAD || v === MANAGE) {
          const restore = String(S.state?.linetype || 'BYLAYER').toUpperCase();
          lt.value = [...lt.options].some(o => o.value === restore) ? restore : 'BYLAYER';
          window.__iCAD_ALIGNMENT_DXF_PASS__?.openLinetypeManager?.();
          log(v === LOAD ? 'LINETYPE: open manager to load/select linetype' : 'LINETYPE MANAGER opened');
          return;
        }
        if (typeof previous === 'function') previous.call(this, e);
        else window.__iCAD_U1__?.applyProperty?.('linetype', v);
      };
      lt.dataset.ui5Bound = '1';
    }
  }

  function alignStrip() {
    const top = document.getElementById('topbar');
    if (!top) return;
    const layer = document.getElementById('TOP_LAYER_SELECT')?.closest('.u1-property-group');
    const color = document.getElementById('TOP_COLOR_SELECT')?.closest('.u1-property-group');
    const lt = document.getElementById('TOP_LTYPE_SELECT')?.closest('.u1-property-group');
    const lw = document.getElementById('TOP_LW_SELECT')?.closest('.u1-property-group');
    const ad = top.querySelector('.ui-ad-button-shell');
    if (layer && color && lt && lw) {
      if (layer.nextElementSibling !== color) layer.after(color);
      if (color.nextElementSibling !== lt) color.after(lt);
      if (lt.nextElementSibling !== lw) lt.after(lw);
      if (ad && lw.nextElementSibling !== ad) lw.after(ad);
      [color, lt, lw].forEach(g => g.classList.add('ui-equal-property'));
    }
  }

  function ensureUI5() {
    solidHome();
    configureAD();
    addLinetypeCommands();
    alignStrip()
  }
  window.__iCADRegisterTopbarEnsure('ui-v5', ensureUI5);
  ensureUI5();
  window.__iCAD_UI_POLISH_V5__ = {
    version: UI5,
    ensure: ensureUI5
  };
  log(UI5 + ' ready');
})();
/* ===== ui/041-ui-polish-v6.js ===== */
(() => {
  'use strict';
  const UI6 = 'iCAD 3.2 F1 UI Polish v6';
  const recipes = [];
  let activeIndex = -1;

  function entityArray(data) {
    return Array.isArray(data?.entities) ? data.entities : Array.isArray(data?.objects) ? data.objects : []
  }

  function recipeSummary(item) {
    if (!item) return '尚未載入 Recipe。';
    const d = item.data || {},
      ents = entityArray(d),
      layers = Array.isArray(d.layers) ? d.layers.length : 0;
    const version = d.recipeVersion || d.schemaVersion || '—';
    const doc = d.documentId || d.document?.id || d.recipeId || '—';
    return `<strong>${escapeHtml(item.name)}</strong><br>Recipe ${escapeHtml(version)}　｜　${ents.length} entities　｜　${layers} layers<br>Document: ${escapeHtml(doc)}`;
  }

  function escapeHtml(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    } [c]))
  }

  function ensurePlayer() {
    let d = document.getElementById('ICAD_AD_PLAYER');
    if (d) return d;
    d = document.createElement('div');
    d.id = 'ICAD_AD_PLAYER';
    d.innerHTML = `<div class="adp-card" role="dialog" aria-modal="true" aria-label="Auto Drawing Player"><div class="adp-head">Auto Drawing<button class="adp-close" type="button" aria-label="關閉">×</button></div><div class="adp-body"><div class="adp-row"><button class="adp-load" type="button">載入</button><select class="adp-recipe" aria-label="Recipe 文件"><option value="">尚未載入 Recipe</option></select><button class="adp-play" type="button" aria-label="Play Recipe" disabled></button></div><div class="adp-preview">尚未載入 Recipe。</div><div class="adp-status"></div><input class="adp-file" type="file" accept="application/json,.json" hidden></div></div>`;
    document.body.appendChild(d);
    const close = () => d.classList.remove('open');
    d.querySelector('.adp-close').onclick = close;
    d.addEventListener('click', e => {
      if (e.target === d) close()
    });
    d.querySelector('.adp-load').onclick = () => {
      const f = d.querySelector('.adp-file');
      f.value = '';
      f.click()
    };
    d.querySelector('.adp-file').onchange = e => loadRecipeFile(e.target.files?.[0]);
    d.querySelector('.adp-recipe').onchange = e => {
      activeIndex = Number(e.target.value);
      renderPlayer()
    };
    d.querySelector('.adp-play').onclick = playRecipe;
    return d;
  }

  function renderPlayer(status = '') {
    const d = ensurePlayer(),
      sel = d.querySelector('.adp-recipe');
    sel.innerHTML = recipes.length ? recipes.map((r, i) => `<option value="${i}"${i===activeIndex?' selected':''}>${escapeHtml(r.name)}</option>`).join('') : '<option value="">尚未載入 Recipe</option>';
    d.querySelector('.adp-preview').innerHTML = recipeSummary(recipes[activeIndex]);
    d.querySelector('.adp-play').disabled = activeIndex < 0 || !recipes[activeIndex];
    d.querySelector('.adp-status').textContent = status;
  }

  function openPlayer() {
    ensurePlayer().classList.add('open');
    renderPlayer();
    log('AD PLAYER: ready')
  }

  function loadRecipeData(name, data) {
    const safe = String(name || 'recipe.json');
    const found = recipes.findIndex(x => x.name === safe);
    const item = {
      name: safe,
      data
    };
    if (found >= 0) {
      recipes[found] = item;
      activeIndex = found
    } else {
      recipes.push(item);
      activeIndex = recipes.length - 1
    }
    renderPlayer('已載入，確認後按 Play。');
    return item
  }

  function loadRecipeFile(file) {
    if (!file) return;
    if (!/\.json$/i.test(file.name || '')) {
      renderPlayer('請選擇 Recipe JSON。');
      return
    }
    const r = new FileReader();
    r.onload = e => {
      try {
        loadRecipeData(file.name, JSON.parse(String(e.target.result || '')))
      } catch (err) {
        renderPlayer('Recipe 無法解析：' + err.message)
      }
    };
    r.readAsText(file)
  }

  function playRecipe() {
    const item = recipes[activeIndex];
    if (!item) return;
    const d = ensurePlayer();
    d.querySelector('.adp-status').textContent = 'Play…';
    const t = performance.now();
    try {
      let report;
      if (G.iCADAutoDrawingSDK?.importRecipe) report = G.iCADAutoDrawingSDK.importRecipe(item.data, {
        mode: 'REPLACE'
      });
      else if (typeof importPosterRecipeObject === 'function') {
        report = importPosterRecipeObject(item.data, item.name, 'REPLACE');
        if (typeof autoGeometryOptimize === 'function') autoGeometryOptimize('RECIPE')
      } else throw new Error('Auto Drawing importer unavailable');
      const ms = performance.now() - t,
        ents = entityArray(item.data).length;
      d.querySelector('.adp-status').textContent = `完成｜${ents} entities｜${ms.toFixed(0)} ms`;
      log(`AD PLAY: ${item.name} / ${ents} entities / ${ms.toFixed(0)} ms`);
    } catch (err) {
      d.querySelector('.adp-status').textContent = '失敗｜' + err.message;
      log('AD PLAY: ' + err.message)
    }
  }

  function filterPosterMenu() {
    if (typeof menuDefs === 'undefined') return;
    menuDefs['海報(P)'] = [
      ['PosterLad 快速開始', 'PLAD'],
      ['Auto Drawing Recipe', 'ADPLAYER'],
      ['Recipe 檢查', 'RECIPEQA'], '-',
      ['風格資料庫總管', 'GDB'],
      ['內建風格包', 'STYLEPACKS'],
      ['目前 Grammar 資訊', 'GRAMMAR ACTIVE'],
      ['PosterLad 資料庫面板', 'POSTERDB'], '-',
      ['生成控制面板', 'PLADCONTROL'],
      ['產生海報', 'MAKEPOSTER'],
      ['產生變體', 'VARIATE'],
      ['接觸表', 'CONTACTSHEET'], '-',
      ['匯出 PosterLad DB', 'EXPORTPOSTERDB'],
      ['匯出風格資料庫', 'EXPORTGRAMMARDB']
    ];
  }

  function patchAD() {
    const old = document.getElementById('ICAD_AD_DIALOG');
    if (old) {
      old.classList.remove('open');
      old.style.display = 'none'
    }
    const b = document.getElementById('TOP_AD_BUTTON');
    if (b) {
      b.onclick = e => {
        e.preventDefault();
        e.stopPropagation();
        openPlayer()
      };
      b.dataset.tip = '自動繪圖 / ADPLAYER';
      b.setAttribute('aria-label', '自動繪圖 / ADPLAYER')
    }
  }
  __iCADRegisterCommandModule('previousCmd', function (raw) {
    const h = String(raw || '').trim().split(/\s+/)[0].toUpperCase();
    if (h === 'ADPLAYER') {
      openPlayer();
      return
    }
    return __ICAD_CMD_PASS;
  });
  filterPosterMenu();
  patchAD();
  window.__iCADRegisterTopbarEnsure('ui-v6-ad', patchAD);
  __iCADInputRouter.register('legacy-key-12366', e => {
    if (e.key === 'Escape' && document.getElementById('ICAD_AD_PLAYER')?.classList.contains('open')) {
      e.stopPropagation();
      document.getElementById('ICAD_AD_PLAYER').classList.remove('open')
    }
  }, 'capture', 1000);
  window.__iCAD_UI_POLISH_V6__ = {
    version: UI6,
    openPlayer,
    recipes,
    playRecipe,
    loadRecipeData
  };
  log(UI6 + ' ready');
})();
/* ===== ui/043-ui-polish-v7.js ===== */
(() => {
  'use strict';
  const UI7 = 'iCAD 3.2 F1 UI Polish v7';
  const adRecipes = [];
  let adActive = -1;
  const commandHistory = [];
  let commandCursor = 0;
  let lastExecuted = '';

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    } [c]))
  }

  function runCommandText(text) {
    const t = String(text || '').trim();
    if (!t) return false;
    if (commandHistory.at(-1) !== t) {
      commandHistory.push(t);
      if (commandHistory.length > 5) commandHistory.shift()
    }
    commandCursor = commandHistory.length;
    lastExecuted = t;
    R.cmd(t);
    return true
  }

  function patchCommandLine() {
    const input = document.getElementById('cmd');
    if (!input || input.dataset.ui7Bound) return;
    input.dataset.ui7Bound = '1';
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (commandHistory.length) {
          commandCursor = Math.max(0, commandCursor - 1);
          input.value = commandHistory[commandCursor] || ''
        }
        return
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (commandHistory.length) {
          commandCursor = Math.min(commandHistory.length, commandCursor + 1);
          input.value = commandCursor === commandHistory.length ? '' : (commandHistory[commandCursor] || '')
        }
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        input.value = '';
        R.cancelActiveCommandToSelect?.('ESC: command cancelled');
        return
      }
      if (e.key === 'Enter' || (e.key === ' ' && !input.value.trim())) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const t = input.value.trim() || lastExecuted || commandHistory.at(-1) || '';
        input.value = '';
        if (t) runCommandText(t);
        return
      }
    }, true);
  }

  function fileButton(label, tip, action, key = '') {
    const b = document.createElement('button');
    b.className = 'icad-top-btn square';
    b.textContent = label;
    b.dataset.tip = tip;
    if (key) b.dataset.uiKey = key;
    b.setAttribute('aria-label', tip);
    b.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      action()
    };
    return b
  }

  function patchFileTools() {
    const top = document.getElementById('topbar');
    if (!top) return;
    let q = top.querySelector('.icad-top-group.quick');
    if (!q) return;
    if (q.dataset.ui7 === '1') return;
    q.dataset.ui7 = '1';
    q.classList.add('icad-file-quick');
    q.innerHTML = '';
    q.append(fileButton('＋', '新增 / NEW', () => R.cmd('NEW'), 'FILE_NEW'));
    q.append(fileButton('◫', '開啟 / OPEN', () => R.cmd('OPEN'), 'FILE_OPEN'));
    q.append(fileButton('▣', '儲存 / SAVE', () => R.cmd('SAVE'), 'FILE_SAVE'));
    q.append(fileButton('▤', '另存新檔 / SAVEAS', () => R.cmd('SAVEAS'), 'FILE_SAVEAS'));
    q.append(fileButton('▧', '出圖 / PLOT', () => R.cmd('PLOT'), 'FILE_PLOT'));
  }

  function renderAd() {
    const top = document.getElementById('topbar'),
      sel = top?.querySelector('.icad-ad-select'),
      play = top?.querySelector('.icad-ad-play');
    if (!sel || !play) return;
    sel.innerHTML = adRecipes.length ? adRecipes.map((r, i) => `<option value="${i}"${i===adActive?' selected':''}>${esc(r.name)}</option>`).join('') : '<option value="">Recipe</option>';
    play.disabled = adActive < 0
  }

  function loadAdFile(file) {
    if (!file) return;
    const r = new FileReader();
    r.onload = e => {
      try {
        const data = JSON.parse(String(e.target.result || ''));
        const found = adRecipes.findIndex(x => x.name === file.name);
        if (found >= 0) {
          adRecipes[found] = {
            name: file.name,
            data
          };
          adActive = found
        } else {
          adRecipes.push({
            name: file.name,
            data
          });
          adActive = adRecipes.length - 1
        }
        renderAd();
        log('AD LOAD: ' + file.name)
      } catch (err) {
        log('AD LOAD: ' + err.message)
      }
    };
    r.readAsText(file)
  }

  function playAd() {
    const item = adRecipes[adActive];
    if (!item) return;
    try {
      let report;
      if (G.iCADAutoDrawingSDK?.importRecipe) report = G.iCADAutoDrawingSDK.importRecipe(item.data, {
        mode: 'REPLACE'
      });
      else if (typeof importPosterRecipeObject === 'function') {
        report = importPosterRecipeObject(item.data, item.name, 'REPLACE');
        if (typeof autoGeometryOptimize === 'function') autoGeometryOptimize('RECIPE');
      } else throw new Error('Auto Drawing importer unavailable');
      // UI Polish v10: Auto Drawing completes in a neutral, unselected state.
      S.selected.clear();
      if (typeof rememberSelection === 'function') rememberSelection();
      if (typeof R.setMode === 'function') R.setMode('SELECT');
      else if (typeof R.resetTransient === 'function') R.resetTransient();
      if (typeof R.draw === 'function') R.draw();
      if (report && typeof report === 'object') report.selected = 0;
      log('AD PLAY: ' + item.name);
    } catch (err) {
      log('AD PLAY: ' + err.message)
    }
  }

  function patchAdTools() {
    const top = document.getElementById('topbar');
    if (!top || top.querySelector('.icad-ad-inline')) return;
    const lw = document.getElementById('TOP_LW_SELECT')?.closest('.u1-property-group');
    if (!lw) return;
    const shell = document.createElement('span');
    shell.className = 'icad-top-group icad-ad-inline';
    shell.innerHTML = '<button class="icad-ad-load" type="button" data-tip="載入 Recipe" aria-label="載入 Recipe">📂</button><select class="icad-ad-select" aria-label="已載入 Recipe"><option value="">Recipe</option></select><button class="icad-ad-play" type="button" data-tip="執行 Auto Drawing" aria-label="執行 Auto Drawing" disabled></button><input class="icad-ad-file" type="file" accept="application/json,.json" hidden>';
    lw.after(shell);
    const f = shell.querySelector('.icad-ad-file');
    shell.querySelector('.icad-ad-load').onclick = () => {
      f.value = '';
      f.click()
    };
    f.onchange = e => loadAdFile(e.target.files?.[0]);
    shell.querySelector('.icad-ad-select').onchange = e => {
      adActive = Number(e.target.value);
      renderAd()
    };
    shell.querySelector('.icad-ad-play').onclick = playAd;
    renderAd();
  }

  function ensure() {
    patchFileTools();
    patchAdTools();
    patchCommandLine()
  }
  window.__iCADRegisterTopbarEnsure('ui-v7', ensure);
  ensure();
  window.__iCAD_UI_POLISH_V7__ = {
    version: UI7,
    recipes: adRecipes,
    play: playAd,
    history: commandHistory,
    ensure
  };
  log(UI7 + ' ready');
})();
/* ===== ui/045-ui-polish-v8.js ===== */
(() => {
  'use strict';
  const UI8 = 'iCAD 3.2 F1 UI Polish v8';
  const fileItems = [
    ['新建…', 'NEW'],
    ['開啟…', 'OPEN'],
    ['最近檔案…', 'RECENT'],
    '-',
    ['儲存', 'SAVE'],
    ['另存新檔…', 'SAVEAS'],
    '-',
    ['匯入…', 'FILEIMPORT', '›'],
    ['匯出…', 'FILEEXPORT', '›'],
    '-',
    ['頁面設定…', 'PAGESETUP'],
    ['列印…', 'PLOT'],
    '-',
    ['關閉圖面', 'CLOSE'],
    ['全部關閉', 'CLOSEALL'],
    '-',
    ['結束', 'EXITAPP']
  ];

  function fileAnchor() {
    const el = __iCADMenuEl('FILE');
    const r = el?.getBoundingClientRect?.() || {
      left: 4,
      bottom: 44
    };
    return {
      x: r.left + 72,
      y: r.bottom + 2
    }
  }

  function openFileImportMenu() {
    const p = fileAnchor();
    R.v31Menu([{
        label: 'DWG 圖面…',
        hint: 'DWGIN',
        action: () => R.cmd('DWGIN')
      },
      {
        label: 'DXF 圖面…',
        hint: 'DXFIN',
        action: () => R.cmd('DXFIN')
      },
      {
        label: 'SVG 向量…',
        hint: 'SVGIMPORT',
        action: () => R.cmd('SVGIMPORT')
      },
      '-',
      {
        label: 'Auto Drawing Recipe…',
        hint: 'Recipe',
        action: () => {
          const b = document.querySelector('.icad-ad-load');
          if (b) b.click();
          else R.cmd('IMPORTRECIPE')
        }
      }
    ], '匯入', p.x, p.y);
  }

  function openFileExportMenu() {
    const p = fileAnchor();
    R.v31Menu([{
        label: 'DXF 圖面…',
        hint: 'DXFOUT',
        action: () => R.cmd('EXPORTDXF')
      },
      {
        label: 'SVG 向量…',
        hint: 'SVGOUT',
        action: () => R.cmd('EXPORTSVG')
      },
      '-',
      {
        label: 'PNG 圖紙 300 dpi…',
        hint: 'PNG300',
        action: () => R.cmd('PNG300')
      },
      {
        label: 'JPG 圖紙 300 dpi…',
        hint: 'JPG300',
        action: () => R.cmd('JPG300')
      },
      '-',
      {
        label: 'Auto Drawing Recipe…',
        hint: 'EXPORTRECIPE',
        action: () => R.cmd('EXPORTRECIPE')
      }
    ], '匯出', p.x, p.y);
  }

  function exitIcad() {
    if (!confirm('結束 iCAD？請先確認圖面已儲存。')) return;
    log('EXIT: close requested');
    window.close();
    setTimeout(() => {
      if (!window.closed) showHelpPanel('結束 iCAD', [{
        heading: '瀏覽器限制',
        lines: ['瀏覽器未允許程式直接關閉此分頁。', '請使用 Ctrl+W 或分頁的關閉按鈕。']
      }])
    }, 80);
  }

  function applyFileMenu() {
    if (typeof menuDefs !== 'undefined' && menuDefs['檔案(F)']) menuDefs['檔案(F)'] = fileItems.map(x => Array.isArray(x) ? [...x] : x);
  }
  window.__iCAD_MENU_LIFECYCLE_V1__?.register('ui-v8-file-class', {
    afterOpen({
      label,
      popup
    }) {
      if (popup) popup.classList.toggle('icad-file-menu-v8', label === '檔案(F)')
    }
  });
  __iCADRegisterCommandModule('previousCmd', function (raw) {
    const h = String(raw || '').trim().split(/\s+/)[0].toUpperCase();
    if (h === 'FILEIMPORT') {
      openFileImportMenu();
      return
    }
    if (h === 'FILEEXPORT') {
      openFileExportMenu();
      return
    }
    if (h === 'EXITAPP') {
      exitIcad();
      return
    }
    return __ICAD_CMD_PASS;
  });
  applyFileMenu();
  window.__iCAD_UI_POLISH_V8__ = {
    version: UI8,
    fileItems,
    applyFileMenu,
    openFileImportMenu,
    openFileExportMenu
  };
  log(UI8 + ' ready · compact File menu');
})();
