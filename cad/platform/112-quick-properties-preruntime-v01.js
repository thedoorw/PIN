// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S
} from './core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADInputRouter,
  __iCADRegisterCommandModule,
  log
} from './core/core.js';

(() => {
  'use strict';
  if (window.__iCAD_QUICK_PROPERTIES_PRERUNTIME_V01__) return;
  if (typeof __iCADRegisterCommandModule !== 'function') return;
  const VERSION = 'iCAD Quick Properties Pre-Runtime v0.1',
    PANEL_ID = 'icadQuickProperties',
    STYLE_ID = 'icadQuickPropertiesStyle';
  const PRIORITY = ['type', 'entityId', 'layer', 'color', 'linetype', 'lineweight', 'content', 'textStyle', 'dimStyle', 'height', 'width', 'rotation', 'insertX', 'insertY', 'scaleX', 'scaleY', 'pattern', 'angle', 'scale', 'justification', 'attachment', 'blockName', 'attributeCount', 'tag', 'prompt', 'defaultValue', 'attrFlags', 'associative'];
  const NUMERIC = new Set(['lineweight', 'height', 'width', 'rotation', 'insertX', 'insertY', 'scaleX', 'scaleY', 'angle', 'scale']);
  const CASE_INSENSITIVE = new Set(['layer', 'color', 'linetype', 'textStyle', 'dimStyle', 'justification', 'attachment', 'pattern']);
  const LABELS = {
    type: 'Type',
    entityId: 'ID',
    layer: 'Layer',
    color: 'Color',
    linetype: 'Linetype',
    lineweight: 'Lineweight',
    content: 'Content',
    textStyle: 'Text style',
    dimStyle: 'Dimension style',
    height: 'Height',
    width: 'Width',
    rotation: 'Rotation',
    insertX: 'Insert X',
    insertY: 'Insert Y',
    scaleX: 'Scale X',
    scaleY: 'Scale Y',
    pattern: 'Pattern',
    angle: 'Angle',
    scale: 'Scale',
    justification: 'Justification',
    attachment: 'Attachment',
    blockName: 'Block',
    attributeCount: 'Attributes',
    tag: 'Tag',
    prompt: 'Prompt',
    defaultValue: 'Default',
    attrFlags: 'Flags',
    associative: 'Associative'
  };
  const PA = () => window.__iCAD_PROPERTIES_ADAPTER_V01__ || window.__iCAD_OBJECT_MANAGEMENT_V01__?.propertiesAdapter || null;
  let panel = null,
    timer = 0,
    openContext = null,
    lastModelSignature = '',
    lastReason = 'CLOSED';

  function mixedToken() {
    return PA()?.mixed || '*VARIES*'
  }

  function unique(a) {
    return [...new Set(a)]
  }

  function formatValue(v) {
    if (v === undefined || v === null) return '—';
    if (v === mixedToken()) return '— Mixed —';
    if (typeof v === 'object') {
      try {
        return JSON.stringify(v)
      } catch (_) {
        return String(v)
      }
    }
    return String(v)
  }

  function sameValue(key, a, b) {
    if (a === mixedToken()) return false;
    if (NUMERIC.has(key) && String(a).toUpperCase() !== 'BYLAYER' && String(a).toUpperCase() !== 'BYBLOCK') {
      const x = Number(a),
        y = Number(b);
      if (Number.isFinite(x) && Number.isFinite(y)) return Math.abs(x - y) <= 1e-12
    }
    if (CASE_INSENSITIVE.has(key)) return String(a ?? '').trim().toUpperCase() === String(b ?? '').trim().toUpperCase();
    return String(a ?? '') === String(b ?? '')
  }

  function fieldModel(read) {
    if (!read || !read.selectionCount) return null;
    const schema = read.schema || {},
      values = read.values || {},
      keys = unique(PRIORITY.concat(Object.keys(schema))),
      fields = [];
    for (const key of keys) {
      const meta = schema[key];
      if (!meta) continue;
      const value = values[key];
      if (meta.readOnly && value === undefined) continue;
      fields.push({
        key,
        label: LABELS[key] || key,
        value,
        readOnly: !!meta.readOnly,
        mixed: value === mixedToken()
      })
    }
    return {
      selectionCount: read.selectionCount,
      type: read.type,
      fields
    }
  }

  function planEdit(model, key, raw, touched = true) {
    if (!model) return {
      action: 'NO_SELECTION'
    };
    const f = model.fields.find(x => x.key === key);
    if (!f) return {
      action: 'UNSUPPORTED'
    };
    if (f.readOnly) return {
      action: 'READ_ONLY'
    };
    if (f.mixed && !touched) return {
      action: 'AMBIGUOUS_MIXED'
    };
    if (!f.mixed && sameValue(key, f.value, raw)) return {
      action: 'NO_CHANGE'
    };
    return {
      action: 'APPLY'
    }
  }

  function spaceSignature() {
    const d = window.__iCAD_DOCUMENT_MANAGER_V01__?.activeDocument;
    let cs = '',
      lay = '',
      vp = '';
    try {
      cs = String(S.currentSpace ?? '')
    } catch (_) {
      /* 合理忽略：狀態探測讀取，失敗用預設值 */
    }
    try {
      lay = String(S.layouts?.current ?? '')
    } catch (_) {
      /* 合理忽略：狀態探測讀取，失敗用預設值 */
    }
    try {
      vp = String(!!S.viewportEdit)
    } catch (_) {
      /* 合理忽略：狀態探測讀取，失敗用預設值 */
    }
    return [String(d?.id || d?.documentId || d?.name || ''), cs, lay, vp].join('|')
  }

  function commandSignature() {
    let m = '';
    try {
      m = String(S.mode ?? '')
    } catch (_) {
      /* 合理忽略：狀態探測讀取，失敗用預設值 */
    }
    const c = window.__iCAD_COMMAND_INTERACTION_V05__ || window.__iCAD_COMMAND_INTERACTION_V01__,
      s = c?.state || {},
      q = s?.session || null;
    return [m, s?.active ? '1' : '0', String(q?.command || ''), String(q?.stage || '')].join('|')
  }

  function readModel() {
    const a = PA();
    return a?.read ? fieldModel(a.read()) : null
  }

  function modelSignature(model) {
    if (!model) return 'NONE';
    return JSON.stringify([model.selectionCount, model.type, model.fields.map(f => [f.key, f.value, f.readOnly, f.mixed])])
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent =
      '#' + PANEL_ID + '{position:fixed;right:64px;top:78px;width:248px;max-height:calc(100vh - 154px);z-index:5400;box-sizing:border-box;overflow:hidden;background:#263646;border:1px solid #53687e;color:#e9eef4;font:11px/1.25 Arial,Helvetica,sans-serif}' +
      '#' + PANEL_ID + ' .iqp-head{height:26px;display:flex;align-items:center;padding:0 5px 0 8px;background:#34485c;border-bottom:1px solid #18232d;box-sizing:border-box}' +
      '#' + PANEL_ID + ' .iqp-head strong{font-size:11px;font-weight:600;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '#' + PANEL_ID + ' .iqp-close{width:20px;height:20px;padding:0;border:1px solid transparent;background:transparent;color:#dce5ee;font-size:15px;line-height:16px}' +
      '#' + PANEL_ID + ' .iqp-close:hover{border-color:#71869a;background:#41576c}' +
      '#' + PANEL_ID + ' .iqp-sub{height:22px;padding:4px 8px;box-sizing:border-box;color:#b8c5d1;border-bottom:1px solid #17222c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '#' + PANEL_ID + ' .iqp-body{max-height:calc(100vh - 224px);overflow:auto;padding:3px 0}' +
      '#' + PANEL_ID + ' .iqp-row{min-height:25px;display:grid;grid-template-columns:82px minmax(0,1fr);align-items:center;column-gap:5px;padding:2px 6px;box-sizing:border-box}' +
      '#' + PANEL_ID + ' .iqp-label{color:#b9c6d2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '#' + PANEL_ID + ' .iqp-value{min-width:0;color:#eef3f8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '#' + PANEL_ID + ' input,#' + PANEL_ID + ' select{width:100%;height:21px;min-width:0;box-sizing:border-box;border:1px solid #5a6e82;background:#17232e;color:#eef3f8;padding:1px 4px;font:11px Arial,Helvetica,sans-serif;border-radius:0;outline:none}' +
      '#' + PANEL_ID + ' input:focus,#' + PANEL_ID + ' select:focus{border-color:#8ca5bc;background:#1d2c39}' +
      '#' + PANEL_ID + ' .iqp-foot{min-height:23px;padding:4px 7px;box-sizing:border-box;border-top:1px solid #17222c;color:#aebdcc;background:#22313f;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '#' + PANEL_ID + ' .iqp-foot[data-kind="error"]{color:#ffd0c8}#' + PANEL_ID + ' .iqp-foot[data-kind="ok"]{color:#d8f0d2}';
    document.head.appendChild(s)
  }

  function makePanel() {
    if (panel && panel.isConnected) return panel;
    ensureStyle();
    panel = document.createElement('aside');
    panel.id = PANEL_ID;
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', 'Quick Properties');
    const head = document.createElement('div');
    head.className = 'iqp-head';
    const title = document.createElement('strong');
    title.textContent = 'Quick Properties';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'iqp-close';
    close.setAttribute('aria-label', 'Close Quick Properties');
    close.textContent = '×';
    close.addEventListener('click', () => closePanel('CLOSE_BUTTON'));
    head.append(title, close);
    const sub = document.createElement('div');
    sub.className = 'iqp-sub';
    const body = document.createElement('div');
    body.className = 'iqp-body';
    const foot = document.createElement('div');
    foot.className = 'iqp-foot';
    foot.textContent = 'Ready';
    panel.append(head, sub, body, foot);
    panel.addEventListener('keydown', e => {
      if (e.key === 'Escape') return;
      if (e.key === 'Enter' && (/** @type {Element} */ (e.target))?.matches?.('input')) {
        e.preventDefault();
        e.stopPropagation();
        applyControl(e.target);
        return
      }
      e.stopPropagation()
    });
    document.body.appendChild(panel);
    return panel
  }

  function status(text, kind = '') {
    if (!panel) return;
    const f = panel.querySelector('.iqp-foot');
    if (!f) return;
    f.textContent = String(text || '');
    f.dataset.kind = kind
  }

  function layerControl(field) {
    const sel = document.createElement('select');
    sel.dataset.key = field.key;
    sel.dataset.mixed = field.mixed ? '1' : '0';
    sel.dataset.touched = '0';
    if (field.mixed) {
      const o = document.createElement('option');
      o.value = '';
      o.textContent = '— Mixed —';
      o.disabled = true;
      o.selected = true;
      sel.appendChild(o)
    }
    let names = [];
    try {
      names = Object.keys(S.layers?.items || {}).sort((a, b) => a === '0' ? -1 : b === '0' ? 1 : a.localeCompare(b))
    } catch (_) {
      /* 合理忽略：狀態探測讀取，失敗用預設值 */
    }
    for (const n of names) {
      const o = document.createElement('option');
      o.value = n;
      o.textContent = n;
      if (!field.mixed && String(field.value).toUpperCase() === String(n).toUpperCase()) o.selected = true;
      sel.appendChild(o)
    }
    sel.addEventListener('change', () => {
      sel.dataset.touched = '1';
      applyControl(sel)
    });
    return sel
  }

  function textControl(field) {
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.dataset.key = field.key;
    inp.dataset.mixed = field.mixed ? '1' : '0';
    inp.dataset.touched = '0';
    inp.autocomplete = 'off';
    inp.spellcheck = false;
    if (field.mixed) {
      inp.value = '';
      inp.placeholder = '— Mixed —'
    } else inp.value = formatValue(field.value) === '—' ? '' : formatValue(field.value);
    inp.addEventListener('input', () => {
      inp.dataset.touched = '1'
    });
    inp.addEventListener('change', () => applyControl(inp));
    return inp
  }

  function renderModel(model) {
    const p = makePanel(),
      sub = p.querySelector('.iqp-sub'),
      body = p.querySelector('.iqp-body');
    sub.textContent = (model.type === mixedToken() ? 'Mixed' : String(model.type || 'Object')) + ' · ' + model.selectionCount + ' selected';
    body.textContent = '';
    for (const field of model.fields) {
      const row = document.createElement('div');
      row.className = 'iqp-row';
      const label = document.createElement('div');
      label.className = 'iqp-label';
      label.textContent = field.label;
      const cell = document.createElement('div');
      cell.className = 'iqp-value';
      if (field.readOnly) cell.textContent = formatValue(field.value);
      else cell.appendChild(field.key === 'layer' ? layerControl(field) : textControl(field));
      row.append(label, cell);
      body.appendChild(row)
    }
    lastModelSignature = modelSignature(model)
  }

  function errorText(code) {
    return ({
      NO_SELECTION: 'No selection',
      INVALID_VALUE: 'Invalid value',
      LOCKED_SELECTION: 'Selection is locked',
      PROPERTY_NOT_COMMON_OR_READ_ONLY: 'Property is read-only or not common',
      NO_CHANGE: 'No change'
    })[code] || String(code || 'Edit rejected')
  }

  function applyControl(control) {
    const a = PA(),
      model = readModel(),
      key = control?.dataset?.key,
      raw = String(control?.value ?? ''),
      touched = control?.dataset?.touched === '1';
    if (!a || !key) {
      status('Property authority unavailable', 'error');
      return
    }
    const plan = planEdit(model, key, raw, touched);
    if (plan.action === 'NO_SELECTION') {
      closePanel('NO_SELECTION');
      return
    }
    if (plan.action === 'READ_ONLY' || plan.action === 'UNSUPPORTED') {
      status('Read-only property', 'error');
      return
    }
    if (plan.action === 'AMBIGUOUS_MIXED') {
      status('Mixed value: enter a new value first', 'error');
      return
    }
    if (plan.action === 'NO_CHANGE') {
      status('No change');
      return
    }
    const before = modelSignature(model),
      r = a.apply(key, raw),
      after = readModel(),
      afterSig = modelSignature(after);
    if (!r?.ok) {
      renderModel(after || model);
      status(errorText(r?.error), 'error');
      return
    }
    renderModel(after);
    status(before === afterSig ? 'No change' : (LABELS[key] || key) + ' updated', 'ok')
  }

  function contextChanged() {
    return !!openContext && (spaceSignature() !== openContext.space || commandSignature() !== openContext.command)
  }

  function tick() {
    if (!panel) return;
    if (contextChanged()) {
      closePanel('CONTEXT_CHANGE');
      return
    }
    const model = readModel();
    if (!model) {
      closePanel('SELECTION_CLEARED');
      return
    }
    const sig = modelSignature(model);
    if (sig !== lastModelSignature) renderModel(model)
  }

  function openPanel(reason = 'QPROP') {
    const model = readModel();
    if (!model) {
      closePanel('NO_SELECTION');
      log?.('QPROP: select one or more objects');
      return false
    }
    openContext = {
      space: spaceSignature(),
      command: commandSignature()
    };
    renderModel(model);
    status('Selection-bound · canonical PropertiesAdapter');
    if (timer) clearInterval(timer);
    timer = setInterval(tick, 120);
    lastReason = reason;
    log?.('QPROP: ' + model.selectionCount + ' selected');
    return true
  }

  function closePanel(reason = 'CLOSE') {
    if (timer) {
      clearInterval(timer);
      timer = 0
    }
    if (panel) {
      panel.remove();
      panel = null
    }
    openContext = null;
    lastModelSignature = '';
    lastReason = reason
  }

  function refresh() {
    if (!panel) return false;
    const m = readModel();
    if (!m) {
      closePanel('SELECTION_CLEARED');
      return false
    }
    renderModel(m);
    return true
  }

  function selfTest() {
    const rows = [],
      T = (id, pass) => rows.push({
        id,
        pass: !!pass
      });
    const single = fieldModel({
        selectionCount: 1,
        type: 'LINE',
        schema: {
          type: {
            readOnly: true
          },
          layer: {
            readOnly: false
          },
          color: {
            readOnly: false
          }
        },
        values: {
          type: 'LINE',
          layer: '0',
          color: 'BYLAYER'
        }
      }),
      mixed = fieldModel({
        selectionCount: 2,
        type: '*VARIES*',
        schema: {
          layer: {
            readOnly: false
          },
          color: {
            readOnly: false
          }
        },
        values: {
          layer: '0',
          color: '*VARIES*'
        }
      });
    T('R12-P01-NONE', fieldModel({
      selectionCount: 0
    }) === null);
    T('R12-P02-SINGLE', single?.selectionCount === 1 && single.fields.some(f => f.key === 'layer' && !f.readOnly));
    T('R12-P03-MIXED', mixed?.fields.find(f => f.key === 'color')?.mixed === true);
    T('R12-P04-READONLY', planEdit(single, 'type', 'CIRCLE', true).action === 'READ_ONLY');
    T('R12-P05-NOCHANGE', planEdit(single, 'layer', '0', true).action === 'NO_CHANGE');
    T('R12-P06-MIXED-REQUIRES-EXPLICIT', planEdit(mixed, 'color', '', false).action === 'AMBIGUOUS_MIXED');
    T('R12-P07-MIXED-EXPLICIT-APPLY', planEdit(mixed, 'color', '#FF0000', true).action === 'APPLY');
    T('R12-P08-NUMERIC-EQUALITY', sameValue('lineweight', 0.25, '0.25'));
    T('R12-P09-CASE-EQUALITY', sameValue('layer', 'Layer_A', 'layer_a'));
    T('R12-P10-UNSUPPORTED', planEdit(single, 'bogus', 'x', true).action === 'UNSUPPORTED');
    return {
      pass: rows.every(x => x.pass),
      passed: rows.filter(x => x.pass).length,
      total: rows.length,
      rows
    }
  }
  __iCADRegisterCommandModule('quick-properties-preruntime-v01', raw => {
    const text = String(raw || '').trim();
    if (!text) return __ICAD_CMD_PASS;
    const head = text.split(/\s+/)[0].toUpperCase();
    if (head === 'QPROP' || head === 'QUICKPROP') {
      openPanel(head);
      return
    }
    return __ICAD_CMD_PASS
  });
  try {
    if (typeof __iCADInputRouter !== 'undefined' && __iCADInputRouter?.register) __iCADInputRouter.register('quick-properties-preruntime-v01', e => {
      if (e?.key === 'Escape' && panel) closePanel('ESCAPE')
    }, 'capture', -100)
  } catch (_) {
    window.__iCAD_ERROR_CHANNEL_V1__?.report('112-quick-properties-preruntime-v01:55', _)
  }
  window.__iCAD_QUICK_PROPERTIES_PRERUNTIME_V01__ = {
    version: VERSION,
    open: openPanel,
    close: closePanel,
    refresh,
    get state() {
      return {
        open: !!panel,
        reason: lastReason,
        space: openContext?.space || '',
        command: openContext?.command || ''
      }
    },
    model: readModel,
    planEdit,
    sameValue,
    selfTest,
    propertyAuthority: '__iCAD_PROPERTIES_ADAPTER_V01__',
    selectionAuthority: 'canonical selected Set',
    historyAuthority: 'PropertiesAdapter.apply -> historyPrepare/historyCommit',
    documentAuthority: '__iCAD_DOCUMENT_MANAGER_V01__',
    masterGridDelta: 0,
    geometryBrainDelta: 0,
    f11Policy: 'BROWSER_NATIVE_UNCHANGED',
    mutationObserverDelta: 0
  };
})();
