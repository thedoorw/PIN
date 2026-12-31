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
  __iCADRegisterTopRenderer,
  activeEditObjects,
  closeOsnapPanel,
  closePolylineFromCommand,
  ctx,
  currentLayoutObjects,
  dxfFile,
  eraseActiveSelection,
  historyPrepare,
  historyRollback,
  icadStorage,
  layerObjectCounts,
  log,
  osnapLabels,
  osnapPanel,
  saveCadTrackingSettings,
  scr,
  selectAllVisible,
  selectNone,
  setCurrentLineType,
  toggle,
  undoOpenDrawVertex,
  wrd,
  zoomExtents
} from '../platform/core/core.js';

(() => {
  'use strict';
  const ICAD_PASS_VERSION = '3.1 Alignment-DXF Pass 2';
  const ltypeNames = ['BYLAYER', 'CONTINUOUS', 'DASHED', 'CENTER', 'DOT', 'PHANTOM'];
  const snapOrder = ['ENDPOINT', 'MIDPOINT', 'CENTER', 'GEOCENTER', 'NODE', 'QUADRANT', 'INTERSECTION', 'APPINT', 'EXTENSION', 'INSERTSNAP', 'PERP', 'TANGENT', 'NEAREST', 'PARALLEL'];
  const snapIcons = {
    ENDPOINT: '□',
    MIDPOINT: '△',
    CENTER: '○',
    GEOCENTER: '◎',
    NODE: '•',
    QUADRANT: '◇',
    INTERSECTION: '×',
    APPINT: '※',
    EXTENSION: '—',
    INSERTSNAP: '▣',
    PERP: '⊥',
    TANGENT: '⊙',
    NEAREST: '⌁',
    PARALLEL: '∥'
  };
  const passState = {
    lastDwg: {
      status: 'NOT_RUN'
    },
    lastDxf: {
      status: 'NOT_RUN'
    },
    manager: null
  };

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    } [c]))
  }

  function rectAnchor(el, placement = 'below', width = 240, height = 260) {
    const r = el.getBoundingClientRect();
    let x = r.left,
      y = placement === 'above' ? r.top - height - 3 : r.bottom + 3;
    x = Math.max(4, Math.min(x, innerWidth - width - 6));
    y = Math.max(4, Math.min(y, innerHeight - height - 6));
    return {
      x,
      y
    }
  }

  function topButton(label, tip, attrs = '', cls = '') {
    return `<button class="icad-top-btn ${cls}" ${attrs} data-tip="${esc(tip)}">${label}</button>`
  }

  function refreshTopSelectors() {
    const ls = document.getElementById('TOP_LAYER_SELECT');
    if (ls) {
      G.v300NormalizeLayers?.();
      const names = Object.keys(S.layers.items || {}).sort((a, b) => a === '0' ? -1 : b === '0' ? 1 : a.localeCompare(b));
      ls.innerHTML = names.map(n => {
        const l = S.layers.items[n] || {},
          prefix = (l.visible === false ? '○' : '●') + (l.locked ? '🔒 ' : ' ');
        return `<option value="${esc(n)}" ${n===S.layers.current?'selected':''}>${prefix}${esc(n)}</option>`
      }).join('')
    }
    const lt = document.getElementById('TOP_LTYPE_SELECT');
    if (lt) {
      lt.innerHTML = ltypeNames.map(n => `<option value="${n}" ${String(S.state.linetype||'BYLAYER').toUpperCase()===n?'selected':''}>${n}</option>`).join('')
    }
    requestAnimationFrame(() => {
      const lb = document.getElementById('TOP_LAYER_MANAGER'),
        ltb = document.getElementById('TOP_LTYPE_MANAGER');
      if (lb) {
        lb.innerHTML = "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M4 7l8-4 8 4-8 4zM4 12l8 4 8-4M4 17l8 4 8-4\" /><circle cx=\"19\" cy=\"18\" r=\"1.5\" class=\"af\" /></svg>";
        lb.dataset.tip = '圖層性質管理員 / LAYER';
        lb.setAttribute('aria-label', '圖層性質管理員 / LAYER');
        lb.parentElement?.classList.add('manager-pair')
      }
      if (ltb) {
        ltb.textContent = '≋';
        ltb.dataset.tip = '線型管理員 / LINETYPE';
        ltb.setAttribute('aria-label', '線型管理員 / LINETYPE');
        ltb.parentElement?.classList.add('manager-pair')
      }
    })
  }

  function __iCADPassBuildTop() {
    const top = document.getElementById('topbar');
    if (!top) return;
    top.innerHTML = `
   <span class="icad-top-group quick">${topButton('▣','儲存 / SAVE','data-pass-cmd="SAVE"','square')}${topButton('◫','開啟 / OPEN','data-pass-menu="file"','square')}${topButton('↶','復原 / UNDO','data-pass-cmd="UNDO"','square')}${topButton('↷','重做 / REDO','data-pass-cmd="REDO"','square')}</span>
   <span class="icad-top-group">${topButton('視埠 ▾','視埠與模型／配置控制','data-pass-menu="viewport"','wide')}</span>
   <span class="icad-top-group">${topButton('MA','複製性質 / MATCHPROP','data-pass-cmd="MATCHPROP"','wide')}</span>
   <span class="icad-top-group">${topButton('ZOOM ▾','縮放工具','data-pass-menu="zoom"','wide')}</span>
   <span class="icad-top-group">${topButton('測量 ▾','距離、面積與幾何測量','data-pass-menu="measure"','wide')}</span>
   <span class="icad-top-group manager-pair">${topButton('▤','圖層性質管理員','id="TOP_LAYER_MANAGER" aria-label="圖層性質管理員"','manager')}<select class="icad-top-select layer" id="TOP_LAYER_SELECT" data-tip="目前圖層｜即時切換"></select></span>
   <span class="icad-top-group manager-pair">${topButton('≋','線型管理員','id="TOP_LTYPE_MANAGER" aria-label="線型管理員"','manager')}<select class="icad-top-select ltype" id="TOP_LTYPE_SELECT" data-tip="目前線型｜即時切換"></select></span>`;
    refreshTopSelectors();
  }
  __iCADRegisterTopRenderer('alignment-pass', __iCADPassBuildTop);

  function topMenu(kind, el) {
    const r = el.getBoundingClientRect(),
      x = r.left,
      y = r.bottom + 2;
    const run = c => () => R.cmd(c);
    const menus = {
      file: [{
        label: '開啟 iCAD 圖面',
        hint: 'OPEN',
        action: run('OPEN')
      }, {
        label: '匯入 DXF',
        hint: 'DXFIN',
        action: () => R.startDxfImport()
      }, {
        label: '開啟 DWG（自動轉換）',
        hint: 'DWGIN',
        action: () => icadStartDwgImport()
      }, '-', {
        label: '儲存',
        hint: 'SAVE',
        action: run('SAVE')
      }, {
        label: '匯出 DXF',
        hint: 'DXFOUT',
        action: run('DXFOUT')
      }],
      viewport: [{
        label: '模型空間',
        hint: 'MODEL',
        action: run('MODEL')
      }, {
        label: '配置空間',
        hint: 'LAYOUT',
        action: run('LAYOUT')
      }, '-', {
        label: '視埠置入模型',
        hint: 'VPORTFIT',
        action: run('VPORTFIT')
      }, {
        label: '循環視埠',
        hint: 'VPCYCLE',
        action: run('VPCYCLE')
      }, {
        label: '圖紙置中',
        hint: 'PAPERFIT',
        action: run('PAPERFIT')
      }],
      zoom: [{
        label: '視窗縮放',
        hint: 'ZOOMW',
        action: run('ZOOMW')
      }, {
        label: '全部顯示',
        hint: 'ZOOME',
        action: run('ZOOME')
      }, {
        label: '上一視圖',
        hint: 'ZOOMP',
        action: run('ZOOMP')
      }, {
        label: '平移',
        hint: 'PAN',
        action: run('PAN')
      }],
      measure: [{
        label: '距離',
        hint: 'DIST',
        action: run('DIST')
      }, {
        label: '面積',
        hint: 'AREA',
        action: run('AREA')
      }, {
        label: '水平距離',
        hint: 'DISTH',
        action: run('DISTH')
      }, {
        label: '垂直距離',
        hint: 'DISTV',
        action: run('DISTV')
      }]
    };
    R.v31Menu(menus[kind] || [], kind === 'file' ? '檔案' : kind === 'viewport' ? '視埠' : kind === 'zoom' ? '縮放' : '測量', x, y);
  }

  function initTopbar() {
    R.buildTop();
    const top = document.getElementById('topbar');
    top.addEventListener('click', e => {
      const b = e.target.closest('[data-pass-cmd],[data-pass-menu],#TOP_LAYER_MANAGER,#TOP_LTYPE_MANAGER');
      if (!b) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (b.dataset.passCmd) R.cmd(b.dataset.passCmd);
      else if (b.dataset.passMenu) topMenu(b.dataset.passMenu, b);
      else if (b.id === 'TOP_LAYER_MANAGER') icadOpenLayerManager();
      else if (b.id === 'TOP_LTYPE_MANAGER') icadOpenLinetypeManager()
    }, true);
    top.addEventListener('contextmenu', e => {
      const b = e.target.closest('button,select');
      if (!b) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (b.id === 'TOP_LAYER_SELECT' || b.id === 'TOP_LAYER_MANAGER') icadOpenLayerManager();
      else if (b.id === 'TOP_LTYPE_SELECT' || b.id === 'TOP_LTYPE_MANAGER') icadOpenLinetypeManager();
      else if (b.dataset.passMenu) topMenu(b.dataset.passMenu, b);
      else if (b.dataset.passCmd) R.v31Menu([{
        label: '執行 ' + b.dataset.passCmd,
        action: () => R.cmd(b.dataset.passCmd)
      }], b.dataset.tip || '工具', b.getBoundingClientRect().left, b.getBoundingClientRect().bottom + 2)
    }, true);
    const ls = document.getElementById('TOP_LAYER_SELECT');
    if (ls) ls.onchange = () => {
      const n = ls.value;
      if (S.layers.items[n]) {
        S.layers.current = n;
        R.updateTopbarProps?.();
        R.draw();
        log('LAYER CURRENT ' + n)
      }
    };
    const lt = document.getElementById('TOP_LTYPE_SELECT');
    if (lt) lt.onchange = () => {
      setCurrentLineType(lt.value);
      R.updateTopbarProps?.();
      R.draw()
    };
  }
  const baseUpdateTopbarProps = R.updateTopbarProps;
  R.updateTopbarProps = function () {
    baseUpdateTopbarProps?.();
    refreshTopSelectors()
  };

  function ensureManager() {
    let back = document.getElementById('icadManagerBackdrop');
    if (back) return back;
    back = document.createElement('div');
    back.id = 'icadManagerBackdrop';
    back.className = 'icad-manager-backdrop';
    back.innerHTML = '<div class="icad-manager" id="icadManagerPanel" role="dialog" aria-modal="true"></div>';
    document.body.appendChild(back);
    back.addEventListener('mousedown', e => {
      if (e.target === back) icadCloseManager()
    });
    __iCADInputRouter.register('legacy-key-10130', e => {
      if (e.key === 'Escape' && back.style.display === 'flex') {
        e.preventDefault();
        e.stopImmediatePropagation();
        icadCloseManager()
      }
    }, 'capture', 1000);
    return back;
  }

  function icadCloseManager() {
    const b = document.getElementById('icadManagerBackdrop');
    if (b) b.style.display = 'none';
    passState.manager = null;
    refreshTopSelectors();
    R.updateTopbarProps?.();
    R.draw?.()
  }

  function managerShell(title, toolbar, body, foot = '') {
    const b = ensureManager(),
      p = document.getElementById('icadManagerPanel');
    p.innerHTML = `<div class="icad-manager-head"><strong>${esc(title)}</strong><button data-manager-close>×</button></div><div class="icad-manager-toolbar">${toolbar}</div><div class="icad-manager-body">${body}</div><div class="icad-manager-foot"><span class="status-text">${foot}</span><button data-manager-close>關閉</button></div>`;
    p.querySelectorAll('[data-manager-close]').forEach(x => x.onclick = icadCloseManager);
    b.style.display = 'flex';
    return p
  }

  function icadManagerTx(label, fn) {
    historyPrepare(label);
    try {
      fn();
      R.historyCommit()
    } catch (err) {
      historyRollback();
      throw err
    }
    refreshTopSelectors();
    R.updateTopbarProps?.();
    R.draw?.()
  }

  function layerRows() {
    G.v300NormalizeLayers?.();
    const counts = layerObjectCounts?.() || {};
    return Object.keys(S.layers.items).sort((a, b) => a === '0' ? -1 : b === '0' ? 1 : a.localeCompare(b)).map(name => {
      const l = G.v300LayerDefaults ? G.v300LayerDefaults(S.layers.items[name]) : S.layers.items[name];
      return `<tr data-layer="${esc(name)}" class="${name===S.layers.current?'current':''}"><td class="center"><input type="radio" name="layer-current" ${name===S.layers.current?'checked':''}></td><td><input type="text" data-f="name" value="${esc(name)}" ${name==='0'?'readonly':''}></td><td class="center"><input type="checkbox" data-f="visible" ${l.visible!==false?'checked':''}></td><td class="center"><input type="checkbox" data-f="frozen" ${l.frozen?'checked':''}></td><td class="center"><input type="checkbox" data-f="locked" ${l.locked?'checked':''}></td><td class="center"><input type="color" data-f="color" value="${/^#[0-9a-f]{6}$/i.test(l.color||'')?l.color:'#ffffff'}"></td><td><select data-f="linetype">${ltypeNames.slice(1).map(t=>`<option ${String(l.linetype||'CONTINUOUS').toUpperCase()===t?'selected':''}>${t}</option>`).join('')}</select></td><td><input type="number" min="0" step="0.05" data-f="lineweight" value="${Number(l.lineweight??0.25)}"></td><td class="center"><input type="checkbox" data-f="plottable" ${l.plottable!==false?'checked':''}></td><td class="center">${counts[name]||0}</td><td class="center"><button data-layer-delete ${name==='0'?'disabled':''}>刪除</button></td></tr>`
    }).join('')
  }

  function icadOpenLayerManager() {
    const toolbar = '<button data-layer-new>新增圖層</button><button data-layer-set>設為目前</button><button data-layer-refresh>重新整理</button><span class="grow"></span><span class="manager-note">管理按鈕開啟本視窗｜上方下拉即時切換</span>';
    const table = `<table><thead><tr><th class="center" style="width:42px">目前</th><th style="width:150px">名稱</th><th class="center" style="width:45px">開</th><th class="center" style="width:52px">凍結</th><th class="center" style="width:52px">鎖定</th><th class="center" style="width:54px">顏色</th><th style="width:104px">線型</th><th style="width:76px">線寬</th><th class="center" style="width:50px">列印</th><th class="center" style="width:54px">物件</th><th class="center" style="width:58px">操作</th></tr></thead><tbody>${layerRows()}</tbody></table>`;
    const p = managerShell('圖層性質管理員', toolbar, table, `目前圖層：${S.layers.current}；變更立即同步至頂部工具列，並可 Undo／Redo。`);
    passState.manager = 'layer';
    const rerender = () => icadOpenLayerManager();
    p.querySelector('[data-layer-new]').onclick = () => {
      let i = 1,
        n = 'LAYER_' + i;
      while (S.layers.items[n]) n = 'LAYER_' + (++i);
      icadManagerTx('Layer New', () => {
        S.layers.items[n] = G.v300LayerDefaults ? G.v300LayerDefaults({
          name: n,
          color: '#ffffff'
        }) : {
          name: n,
          color: '#ffffff',
          visible: true,
          locked: false,
          linetype: 'CONTINUOUS',
          lineweight: .25,
          plottable: true
        };
        S.layers.current = n
      });
      log('LAYER NEW ' + n);
      rerender()
    };
    p.querySelector('[data-layer-refresh]').onclick = rerender;
    p.querySelector('[data-layer-set]').onclick = () => {
      const r = p.querySelector('input[name=layer-current]:checked')?.closest('tr'),
        n = r?.dataset.layer;
      if (n && S.layers.items[n]) {
        icadManagerTx('Layer Current', () => {
          S.layers.current = n
        });
        log('LAYER CURRENT ' + n);
        rerender()
      }
    };
    p.querySelectorAll('tbody tr').forEach(row => {
      const old = row.dataset.layer;
      const cur = row.querySelector('input[name=layer-current]');
      if (cur) cur.onchange = () => {
        icadManagerTx('Layer Current', () => {
          S.layers.current = old
        });
        log('LAYER CURRENT ' + old);
        rerender()
      };
      row.querySelectorAll('[data-f]').forEach(inp => inp.onchange = () => {
        const key = inp.dataset.f,
          l = S.layers.items[old];
        if (!l) return;
        if (key === 'name') {
          const nu = String(inp.value || '').trim().toUpperCase();
          if (!nu || nu === old || S.layers.items[nu] || old === '0') {
            inp.value = old;
            return
          }
          icadManagerTx('Layer Rename', () => {
            S.layers.items[nu] = {
              ...l,
              name: nu
            };
            delete S.layers.items[old];
            [...S.objects, ...currentLayoutObjects()].forEach(o => {
              if (String(o?.layer || '0').toUpperCase() === old) o.layer = nu
            });
            if (S.layers.current === old) S.layers.current = nu
          });
          log(`LAYER RENAME ${old} -> ${nu}`);
          rerender();
          return
        }
        if (key === 'frozen' && old === S.layers.current) {
          inp.checked = false;
          log('LAYER: current layer cannot be frozen');
          return
        }
        icadManagerTx('Layer ' + key, () => {
          if (key === 'visible') l.visible = inp.checked;
          else if (key === 'frozen') l.frozen = inp.checked;
          else if (key === 'locked') l.locked = inp.checked;
          else if (key === 'plottable') l.plottable = inp.checked;
          else if (key === 'color') l.color = inp.value.toUpperCase();
          else if (key === 'linetype') l.linetype = inp.value;
          else if (key === 'lineweight') l.lineweight = Math.max(0, Number(inp.value) || 0)
        });
        log(`LAYER ${old} ${key.toUpperCase()} updated`);
        rerender()
      });
      const del = row.querySelector('[data-layer-delete]');
      if (del) del.onclick = () => {
        if (old === '0') return;
        const count = (layerObjectCounts?.()[old] || 0);
        if (count) {
          log(`LAYER DELETE ${old}: ${count} objects; move them first`);
          return
        }
        icadManagerTx('Layer Delete', () => {
          delete S.layers.items[old];
          if (S.layers.current === old) S.layers.current = '0'
        });
        log('LAYER DELETE ' + old);
        rerender()
      };
    });
  }

  function ltypePreview(type) {
    const patterns = {
      CONTINUOUS: 'linear-gradient(90deg,#dbeaff 0 100%)',
      DASHED: 'repeating-linear-gradient(90deg,#dbeaff 0 20px,transparent 20px 31px)',
      CENTER: 'repeating-linear-gradient(90deg,#dbeaff 0 28px,transparent 28px 36px,#dbeaff 36px 42px,transparent 42px 50px)',
      DOT: 'repeating-linear-gradient(90deg,#dbeaff 0 3px,transparent 3px 12px)',
      PHANTOM: 'repeating-linear-gradient(90deg,#dbeaff 0 30px,transparent 30px 38px,#dbeaff 38px 43px,transparent 43px 51px,#dbeaff 51px 56px,transparent 56px 64px)'
    };
    return patterns[type] || patterns.CONTINUOUS
  }

  function icadOpenLinetypeManager() {
    const all = ['BYLAYER', ...ltypeNames.slice(1)];
    const rows = all.map(t => `<tr class="${String(S.state.linetype).toUpperCase()===t?'current':''}" data-ltype="${t}"><td class="center"><input type="radio" name="lt-current" ${String(S.state.linetype).toUpperCase()===t?'checked':''}></td><td>${t}</td><td><span class="preview-line" style="background-image:${ltypePreview(t==='BYLAYER'?'CONTINUOUS':t)}"></span></td><td>${t==='BYLAYER'?'依目前圖層':t==='CONTINUOUS'?'實線':t==='DASHED'?'虛線':t==='CENTER'?'中心線':t==='DOT'?'點線':'幻影線'}</td></tr>`).join('');
    const p = managerShell('線型管理員', '<button data-lt-apply>套用至選取物件</button><button data-lt-refresh>重新整理</button><span class="grow"></span><label>全域比例 <input type="number" data-lt-scale min="0.01" step="0.1" value="' + Number(S.state.ltscale || 1) + '" style="width:70px"></label>', `<table><thead><tr><th class="center" style="width:52px">目前</th><th style="width:130px">線型名稱</th><th>預覽</th><th style="width:120px">說明</th></tr></thead><tbody>${rows}</tbody></table>`, '目前線型：' + S.state.linetype + '；變更立即同步至頂部工具列，並可 Undo／Redo。');
    passState.manager = 'linetype';
    p.querySelectorAll('input[name=lt-current]').forEach(r => r.onchange = () => {
      const t = r.closest('tr').dataset.ltype;
      icadManagerTx('Current Linetype', () => {
        S.state.linetype = t
      });
      log('LINETYPE current: ' + t);
      icadOpenLinetypeManager()
    });
    p.querySelector('[data-lt-scale]').onchange = e => {
      const v = Math.max(.01, Number(e.target.value) || 1);
      icadManagerTx('Linetype Scale', () => {
        S.state.ltscale = v
      });
      log('LTSCALE ' + v);
      icadOpenLinetypeManager()
    };
    p.querySelector('[data-lt-apply]').onclick = () => {
      const arr = activeEditObjects(),
        ids = [...S.selected].filter(i => arr[i]);
      icadManagerTx('Apply Linetype', () => {
        for (const i of ids)
          if (!R.isObjectLocked(arr[i])) arr[i].linetype = S.state.linetype
      });
      log(`LINETYPE APPLY: ${ids.length}`)
    };
    p.querySelector('[data-lt-refresh]').onclick = () => icadOpenLinetypeManager();
  }

  // Grid: minor cells with one stronger line every five cells; no unique world-axis cross.
  R.drawGrid = function () {
    if (!S.flags.GRID) return;
    const sx = Math.max(.0001, Number(S.draftingDocumentSettings.gridX) || S.grid || 20),
      sy = Math.max(.0001, Number(S.draftingDocumentSettings.gridY) || S.grid || 20),
      paperSpace = S.currentSpace === 'LAYOUT' && !S.viewportEdit,
      toFrame = q => paperSpace ? q : G.navWorldToUcs(q),
      fromFrame = q => paperSpace ? q : G.navUcsToWorld(q),
      corners = [wrd(0, 0), wrd(S.W, 0), wrd(S.W, S.H), wrd(0, S.H)].map(toFrame),
      minx = Math.min(...corners.map(q => q.x)),
      maxx = Math.max(...corners.map(q => q.x)),
      miny = Math.min(...corners.map(q => q.y)),
      maxy = Math.max(...corners.map(q => q.y)),
      ix0 = Math.floor(minx / sx) - 1,
      ix1 = Math.ceil(maxx / sx) + 1,
      iy0 = Math.floor(miny / sy) - 1,
      iy1 = Math.ceil(maxy / sy) + 1,
      maxLines = 420;
    const xs = [];
    for (let i = ix0; i <= ix1 && xs.length < maxLines; i++) xs.push(i);
    const ys = [];
    for (let i = iy0; i <= iy1 && ys.length < maxLines; i++) ys.push(i);
    ctx.save();
    const drawPass = (major, stroke, width) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const i of xs) {
        if ((((i % 5) + 5) % 5 === 0) !== major) continue;
        const a = scr(fromFrame({
            x: i * sx,
            y: miny - sy
          })),
          b = scr(fromFrame({
            x: i * sx,
            y: maxy + sy
          }));
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y)
      }
      for (const i of ys) {
        if ((((i % 5) + 5) % 5 === 0) !== major) continue;
        const a = scr(fromFrame({
            x: minx - sx,
            y: i * sy
          })),
          b = scr(fromFrame({
            x: maxx + sx,
            y: i * sy
          }));
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y)
      }
      ctx.stroke()
    };
    drawPass(false, '#111a23', 1);
    drawPass(true, '#29394b', 1.35);
    ctx.restore()
  };

  function ensureOsnapSplit() {
    const os = document.getElementById('OSNAP');
    if (!os || os.parentElement?.classList.contains('status-split')) return;
    const w = document.createElement('span');
    w.className = 'status-split';
    w.dataset.statusKey = 'OSNAP';
    os.parentNode.insertBefore(w, os);
    w.appendChild(os);
    const arrow = document.createElement('button');
    arrow.className = 'osnap-caret';
    arrow.id = 'OSNAP_MENU';
    arrow.type = 'button';
    arrow.textContent = '';
    arrow.title = '常駐物件鎖點設定';
    arrow.dataset.tip = '常駐物件鎖點設定';
    arrow.setAttribute('aria-label', '常駐物件鎖點設定');
    w.appendChild(arrow);
    os.onclick = () => toggle('OSNAP');
    arrow.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      R.openOsnapPanel(e)
    };
    os.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopImmediatePropagation();
      R.openOsnapPanel(e)
    }, true)
  }
  R.renderOsnapPanel = function () {
    if (!osnapPanel) return;
    const on = !!S.flags.OSNAP;
    osnapPanel.innerHTML = `<div class="panel-title">常駐物件鎖點</div><div class="panel-master"><strong>${on?'已啟用':'已暫停'}</strong><span>下方按鈕控制總開關</span></div><div class="panel-grid">${snapOrder.map(k=>`<label><input type="checkbox" data-osnap-key="${k}" ${S.osnapSettings[k]?'checked':''}><span class="snap-icon">${snapIcons[k]||'·'}</span><span>${osnapLabels[k]||k}</span></label>`).join('')}</div><div class="panel-actions"><button data-osnap-act="all">全選</button><button data-osnap-act="none">清除</button><button data-osnap-act="close">關閉</button></div>`;
    osnapPanel.querySelectorAll('[data-osnap-key]').forEach(ch => ch.onchange = () => {
      S.osnapSettings[ch.dataset.osnapKey] = ch.checked;
      S.osnapMode = 'PERSISTENT';
      saveCadTrackingSettings();
      log('OSNAP persistent: ' + Object.keys(S.osnapSettings).filter(k => S.osnapSettings[k]).join(' / '))
    });
    osnapPanel.querySelectorAll('[data-osnap-act]').forEach(b => b.onclick = () => {
      const a = b.dataset.osnapAct;
      if (a === 'all') Object.keys(S.osnapSettings).forEach(k => S.osnapSettings[k] = true);
      if (a === 'none') Object.keys(S.osnapSettings).forEach(k => S.osnapSettings[k] = false);
      if (a === 'close') {
        closeOsnapPanel();
        return
      }
      saveCadTrackingSettings();
      R.renderOsnapPanel()
    });
    const anchor = document.getElementById('OSNAP_MENU') || document.getElementById('OSNAP'),
      h = Math.min(410, osnapPanel.scrollHeight || 410),
      pos = rectAnchor(anchor, 'above', 226, h);
    osnapPanel.style.left = pos.x + 'px';
    osnapPanel.style.top = pos.y + 'px';
    osnapPanel.style.display = 'block';
  };
  R.openOsnapPanel = function (e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (osnapPanel.style.display === 'block') {
      closeOsnapPanel();
      return
    }
    R.renderOsnapPanel()
  };
  const baseUpdateStatus = R.updateStatusToggles;
  R.updateStatusToggles = function () {
    baseUpdateStatus?.();
    const w = document.querySelector('.status-split');
    if (w) w.classList.toggle('active', !!S.flags.OSNAP);
    if (osnapPanel?.style.display === 'block') R.renderOsnapPanel()
  };

  // Context menus are rebuilt from the actual command, selection and triggering UI.
  R.v31ContextItems = function () {
    if (S.v31GripSession) return [];
    if (S.mode !== 'SELECT') {
      const a = [];
      if (['LINE', 'PLINE', 'SPLINE', 'REVISION', 'SKETCH'].includes(S.mode)) a.push({
        label: '復原上一點 Undo last point',
        hint: 'U',
        action: undoOpenDrawVertex
      });
      if (['PLINE', 'SPLINE', 'REVISION', 'SKETCH'].includes(S.mode)) a.push({
        label: '閉合 Close',
        hint: 'C',
        action: () => {
          closePolylineFromCommand();
          R.v31EndCommand(S.mode + ' closed')
        }
      });
      if (S.mode === 'OFFSET') a.push({
        label: '通過點',
        hint: 'T',
        action: () => R.cmd('T')
      });
      if (S.mode === 'TRIM') a.push({
        label: '全部作為切割邊',
        hint: 'ALL',
        action: () => R.cmd('TRIM ALL')
      });
      if (S.mode === 'EXTEND') a.push({
        label: '全部作為邊界',
        hint: 'ALL',
        action: () => R.cmd('EXTEND ALL')
      });
      if (S.mode === 'MIRROR') a.push({
        label: '保留來源物件',
        hint: 'C',
        checked: !!G.v312State?.mirrorCopy,
        action: () => R.cmd('C')
      });
      if (a.length) a.push('-');
      a.push({
        label: '完成 ' + S.mode,
        hint: 'Enter',
        action: () => R.v31FinishCurrent('right-click')
      }, {
        label: '取消 ' + S.mode,
        hint: 'Esc',
        action: () => R.cancelActiveCommandToSelect('Cancel')
      });
      return a;
    }
    if (S.selected.size) {
      const arr = activeEditObjects(),
        ids = [...S.selected].filter(i => arr[i]),
        types = [...new Set(ids.map(i => String(arr[i].type || 'OBJECT').toUpperCase()))],
        one = ids.length === 1;
      const a = /** @type {any[]} */ ([{
        label: '移動 Move',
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
      }]);
      if (types.some(t => ['LINE', 'PLINE', 'POLYGON', 'ARC', 'CIRCLE', 'ELLIPSE', 'SPLINE'].includes(t))) a.push({
        label: 'Offset',
        hint: 'O',
        action: () => R.setMode('OFFSET')
      });
      a.push('-', {
        label: `快速性質 Quick Properties${one?' · '+types[0]:` · ${ids.length} 個物件`}`,
        action: () => R.cmd('QPROP')
      }, {
        label: '圖層管理員',
        action: icadOpenLayerManager
      }, {
        label: '線型管理員',
        action: icadOpenLinetypeManager
      }, '-', {
        label: '刪除',
        hint: 'Del',
        action: () => {
          eraseActiveSelection('Erase Selection')
        }
      }, {
        label: '取消選取',
        action: selectNone
      });
      return a;
    }
    return [{
      label: '重複 Repeat ' + S.v31LastExecutableCommand,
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
      label: '匯入 DXF',
      action: R.startDxfImport
    }, {
      label: '開啟 DWG（自動轉換）',
      action: icadStartDwgImport
    }, '-', {
      label: '復原',
      hint: 'Ctrl+Z',
      action: R.cadUndo
    }, {
      label: '重做',
      hint: 'Ctrl+Y',
      action: R.cadRedo
    }, {
      label: '全選',
      hint: 'Ctrl+A',
      action: selectAllVisible
    }];
  };

  // DXF import uses the V3 parser and keeps the filename in the report.
  R.startDxfImport = function () {
    if (!dxfFile) {
      log('DXFIN: file input unavailable');
      return
    }
    dxfFile.value = '';
    dxfFile.onchange = () => {
      const f = dxfFile.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          passState.lastDxf = R.v300ImportDxfText(String(r.result || ''), f.name);
          log(`DXFIN complete: ${passState.lastDxf.imported} objects / ${passState.lastDxf.blocks} blocks`)
        } catch (err) {
          passState.lastDxf = {
            status: 'FAILED',
            name: f.name,
            error: err.message
          };
          log('DXFIN failed: ' + err.message)
        }
      };
      r.onerror = () => {
        passState.lastDxf = {
          status: 'FAILED',
          name: f.name,
          error: 'read error'
        };
        log('DXFIN: read error')
      };
      r.readAsText(f)
    };
    dxfFile.click()
  };

  function ensureDwgInput() {
    let f = document.getElementById('dwgFile');
    if (!f) {
      f = document.createElement('input');
      f.type = 'file';
      f.id = 'dwgFile';
      f.accept = '.dwg,application/acad,application/x-acad';
      f.style.display = 'none';
      document.body.appendChild(f)
    }
    return f
  }
  async function dwgResultToText(result) {
    if (typeof result === 'string') return result;
    if (result instanceof Blob) return await result.text();
    if (result?.dxfText) return String(result.dxfText);
    if (result?.dxf instanceof Blob) return await result.dxf.text();
    if (typeof result?.dxf === 'string') return result.dxf;
    throw new Error('Converter did not return DXF text')
  }
  async function icadConvertDwg(file) {
    if (window.iCADDwgBridge && typeof window.iCADDwgBridge.convert === 'function') return await dwgResultToText(await window.iCADDwgBridge.convert(file, {
      target: 'DXF',
      version: 'R2013',
      ascii: true
    }));
    const endpoint = icadStorage?.getItem?.('icad.dwgConverterEndpoint') || '';
    if (endpoint) {
      const fd = new FormData();
      fd.append('file', file, file.name);
      fd.append('target', 'dxf');
      const res = await fetch(endpoint, {
        method: 'POST',
        body: fd
      });
      if (!res.ok) throw new Error('DWG converter HTTP ' + res.status);
      return await res.text()
    }
    throw new Error('尚未偵測到本機 DWG 轉換橋接器或轉換服務')
  }

  function icadDwgSetupPanel(error = '') {
    const endpoint = icadStorage?.getItem?.('icad.dwgConverterEndpoint') || '';
    const p = managerShell('DWG 自動轉換入口', '<button data-dwg-dxf>選擇已轉換的 DXF</button><span class="grow"></span><label>轉換服務 <input type="text" data-dwg-endpoint value="' + esc(endpoint) + '" placeholder="http://127.0.0.1:.../convert"></label>', '<div class="icad-dwg-note"><p>第一版 DWG 支援入口已建立：選擇 DWG 後，iCAD 會優先呼叫桌面包裝器提供的 <code>window.iCADDwgBridge.convert()</code>，其次呼叫設定的本機轉換服務，再把回傳的 ASCII DXF 交給已測試的 DXF 匯入核心。</p><p>瀏覽器本身不能解析二進位 DWG；未安裝橋接器時不會偽裝成功。</p><p style="color:#ffd2a8">' + esc(error) + '</p></div>', 'DWG 入口狀態：' + esc(passState.lastDwg.status || 'READY'));
    p.querySelector('[data-dwg-dxf]').onclick = () => {
      icadCloseManager();
      R.startDxfImport()
    };
    p.querySelector('[data-dwg-endpoint]').onchange = e => {
      const v = String(e.target.value || '').trim();
      if (v) icadStorage?.setItem?.('icad.dwgConverterEndpoint', v);
      else icadStorage?.removeItem?.('icad.dwgConverterEndpoint');
      log('DWG converter endpoint ' + (v || 'cleared'))
    };
    passState.manager = 'dwg';
  }

  function icadStartDwgImport() {
    const inp = ensureDwgInput();
    inp.value = '';
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return;
      passState.lastDwg = {
        status: 'CONVERTING',
        name: f.name
      };
      log('DWGIN: converting ' + f.name + ' ...');
      try {
        const dxf = await icadConvertDwg(f);
        const report = R.v300ImportDxfText(dxf, f.name + ' → DXF');
        passState.lastDwg = {
          status: 'OK',
          name: f.name,
          convertedBytes: dxf.length,
          report
        };
        log(`DWGIN: converted and imported ${report.imported} objects`)
      } catch (err) {
        passState.lastDwg = {
          status: 'BRIDGE_REQUIRED',
          name: f.name,
          error: err.message
        };
        log('DWGIN: ' + err.message);
        icadDwgSetupPanel(err.message)
      }
    };
    inp.click()
  }
  R.icadStartDwgImport = icadStartDwgImport;

  __iCADRegisterCommandModule('passCmdBase', function (raw) {
    const text = String(raw || '').trim(),
      p = text.split(/\s+/),
      h = String(p[0] || '').toUpperCase();
    if (['LAYERMANAGER', 'LAYMAN', 'LAYERPANEL'].includes(h)) {
      icadOpenLayerManager();
      return
    }
    if (['LINETYPEMANAGER', 'LTYPEMAN', 'LINEMAN'].includes(h)) {
      icadOpenLinetypeManager();
      return
    }
    if (['DWGIN', 'DWGOPEN', 'IMPORTDWG'].includes(h)) {
      icadStartDwgImport();
      return
    }
    if (h === 'DWGCONVERTER') {
      icadDwgSetupPanel();
      return
    }
    return __ICAD_CMD_PASS;
  });

  function initPass() {
    initTopbar();
    ensureOsnapSplit();
    S.flags.GRID = false;
    R.updateStatusToggles();
    R.draw();
    const title = document.querySelector('.doc-title');
    if (title) title.textContent = 'iCAD 3.1　AutoCAD 對齊・DXF 穩定版';
    const badge = document.querySelector('.badge');
    if (badge) badge.textContent = '3.1: Alignment + DXF';
    document.title = 'iCAD 3.1 | AutoCAD Alignment + DXF Stability';
    const hint = document.querySelector('.cmdrow span:last-child');
    if (hint) hint.textContent = '';
    document.addEventListener('click', e => {
      if (osnapPanel?.style.display === 'block' && !e.target.closest('.osnap-panel') && !e.target.closest('.status-split')) closeOsnapPanel()
    }, true);
    window.__iCAD_ALIGNMENT_DXF_PASS__ = {
      version: ICAD_PASS_VERSION,
      state: passState,
      openLayerManager: icadOpenLayerManager,
      openLinetypeManager: icadOpenLinetypeManager,
      openOsnap: R.renderOsnapPanel,
      refreshTop: refreshTopSelectors,
      convertDwg: icadConvertDwg
    };
    log(ICAD_PASS_VERSION + ' ready');
  }
  initPass();
})();
