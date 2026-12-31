// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  activeEditObjects,
  historyPrepare,
  historyRollback,
  log
} from '../platform/core/core.js';

(() => {
  'use strict';
  const VERSION = 'iCAD Block Attribute Management v0.1';
  const COMMANDS = new Set(['ATTSYNC', 'BATTMAN', 'BURST']);
  const upper = v => String(v ?? '').trim().toUpperCase(),
    clean = v => String(v ?? '').trim();
  const deep = v => JSON.parse(JSON.stringify(v));
  const uid = p => {
    if (typeof G.v300Uid !== 'function') throw new Error('Stable-ID allocator unavailable');
    return G.v300Uid(p)
  };
  const BS = () => window.__iCAD_BLOCK_SERVICE_V01__ || null,
    BA = () => window.__iCAD_BLOCK_ATTRIBUTE_V01__ || null;
  const active = () => typeof activeEditObjects === 'function' ? activeEditObjects() : S.objects;
  const defByName = n => BS()?.get?.(clean(n)) || null;
  const attrDefs = d => (d?.attributes || []);

  function allRefsFor(name) {
    const key = upper(name),
      out = [];
    const add = a => {
      for (const o of a || [])
        if (o?.type === 'block' && upper(o.name) === key) out.push(o)
    };
    add(S.objects);
    for (const l of Object.values(S.layouts?.items || {})) add(l?.layoutObjects);
    for (const d of Object.values(S.blockDefinitions?.items || {})) add(d?.objects);
    return out
  }

  function sourceMap(rows) {
    const byId = new Map(),
      byTag = new Map();
    for (const r of rows || []) {
      if (r?.definitionId) byId.set(String(r.definitionId), r);
      const t = upper(r?.tag);
      if (t) {
        const a = byTag.get(t) || [];
        a.push(r);
        byTag.set(t, a)
      }
    }
    return {
      byId,
      byTag
    }
  }

  function syncReference(block, def) {
    const old = Array.isArray(block.attributeRefs) ? block.attributeRefs : [],
      maps = sourceMap(old),
      used = new Set(),
      next = [],
      attrs = {};
    for (const a of attrDefs(def)) {
      if (a.constant) {
        attrs[a.tag] = String(a.defaultValue ?? '');
        continue
      }
      let r = maps.byId.get(String(a.id || '')) || null;
      if (r && used.has(r)) r = null;
      if (!r) {
        const c = (maps.byTag.get(upper(a.tag)) || []).filter(x => !used.has(x));
        if (c.length === 1) r = c[0]
      }
      if (r) used.add(r);
      const row = {
        type: 'attrib',
        entityId: String(r?.entityId || uid('AR')),
        definitionId: String(a.id),
        ownerBlockId: String(block.entityId || ''),
        tag: upper(a.tag),
        value: String(r?.value ?? block.attrs?.[a.tag] ?? a.defaultValue ?? ''),
        localPosition: {
          x: Number(a.position?.x) || 0,
          y: Number(a.position?.y) || 0
        },
        height: Math.max(.1, Number(a.height) || 12),
        rotation: Number(a.rotation) || 0,
        justification: String(a.justification || 'LEFT'),
        textStyle: String(a.textStyle || 'Standard'),
        invisible: !!a.invisible,
        preset: !!a.preset,
        verify: !!a.verify,
        lockPosition: !!a.lockPosition
      };
      next.push(row);
      attrs[row.tag] = row.value
    }
    block.attributeRefs = next;
    block.attrs = attrs;
    block.attributeCoreVersion = 1;
    return {
      kept: next.filter(x => old.some(r => r.entityId === x.entityId)).length,
      created: next.filter(x => !old.some(r => r.entityId === x.entityId)).length,
      removed: old.filter(r => !next.some(x => x.entityId === r.entityId)).length
    }
  }

  function syncDefinition(defOrName, {
    history = true,
    label = 'ATTSYNC'
  } = {}) {
    const def = typeof defOrName === 'string' ? defByName(defOrName) : defOrName;
    if (!def) return {
      ok: false,
      error: 'Block definition not found.'
    };
    const refs = allRefsFor(def.name);
    if (history) historyPrepare(`${label} ${def.name}`);
    let kept = 0,
      created = 0,
      removed = 0;
    try {
      for (const b of refs) {
        const r = syncReference(b, def);
        kept += r.kept;
        created += r.created;
        removed += r.removed
      }
      if (history) R.historyCommit();
      R.draw();
      return {
        ok: true,
        name: def.name,
        references: refs.length,
        kept,
        created,
        removed
      }
    } catch (e) {
      if (history && S.historyPending) historyRollback();
      return {
        ok: false,
        error: String(e?.message || e)
      }
    }
  }

  function attributedDefs() {
    return Object.values(S.blockDefinitions?.items || {}).filter(d => attrDefs(d).length).sort((a, b) => String(a.name).localeCompare(String(b.name)))
  }

  function applyDefinition(def, staged, {
    sync = true,
    history = true,
    label = 'BATTMAN Apply'
  } = {}) {
    if (!def) return {
      ok: false,
      error: 'Block definition not found.'
    };
    const A = BA();
    const list = A?.normalizeDefinitionAttributes ? A.normalizeDefinitionAttributes(staged) : deep(staged || []);
    if (!list.length) return {
      ok: false,
      error: 'BATTMAN: at least one attribute must remain in current scope.'
    };
    if (new Set(list.map(a => upper(a.tag))).size !== list.length) return {
      ok: false,
      error: 'BATTMAN: duplicate attribute tags are not allowed.'
    };
    if (history) historyPrepare(`${label} ${def.name}`);
    try {
      def.attributes = list;
      def.version = Math.max(1, Number(def.version) || 1) + 1;
      def.updatedAt = new Date().toISOString();
      let sr = {
        references: 0,
        kept: 0,
        created: 0,
        removed: 0
      };
      if (sync) {
        const refs = allRefsFor(def.name);
        sr = {
          references: refs.length,
          kept: 0,
          created: 0,
          removed: 0
        };
        for (const b of refs) {
          const r = syncReference(b, def);
          sr.kept += r.kept;
          sr.created += r.created;
          sr.removed += r.removed
        }
      }
      if (history) R.historyCommit();
      R.draw();
      return {
        ok: true,
        name: def.name,
        ...sr
      }
    } catch (e) {
      if (history && S.historyPending) historyRollback();
      return {
        ok: false,
        error: String(e?.message || e)
      }
    }
  }
  // BATTMAN transient UI only; canonical mutation occurs only through applyDefinition.
  let panel = null,
    styleEl = null;

  function ensureStyle() {
    if (styleEl?.isConnected) return;
    styleEl = document.createElement('style');
    styleEl.id = 'ICAD_BATTMAN_STYLE';
    styleEl.textContent = `#ICAD_BATTMAN_PANEL{position:fixed;z-index:2200;left:50%;top:50%;transform:translate(-50%,-50%);width:620px;max-height:72vh;background:#25282d;border:1px solid #555d68;box-shadow:0 12px 36px #0008;color:#e7e9ed;font:12px/1.35 Arial,sans-serif;display:flex;flex-direction:column}#ICAD_BATTMAN_PANEL *{box-sizing:border-box}#ICAD_BATTMAN_PANEL .bh{height:30px;display:flex;align-items:center;padding:0 10px;border-bottom:1px solid #454b54;font-weight:600}#ICAD_BATTMAN_PANEL .bb{padding:10px;overflow:auto}#ICAD_BATTMAN_PANEL table{border-collapse:collapse;width:100%;table-layout:fixed}#ICAD_BATTMAN_PANEL th,#ICAD_BATTMAN_PANEL td{border-bottom:1px solid #3b4149;padding:4px 5px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#ICAD_BATTMAN_PANEL tr.sel{background:#35465a}#ICAD_BATTMAN_PANEL input{width:100%;height:23px;background:#1d2024;border:1px solid #4a515a;color:#eee;padding:2px 5px}#ICAD_BATTMAN_PANEL .form{display:grid;grid-template-columns:92px 1fr 92px 1fr;gap:6px 8px;margin-top:10px;align-items:center}#ICAD_BATTMAN_PANEL .modes{grid-column:1/-1;display:flex;gap:10px;flex-wrap:wrap}#ICAD_BATTMAN_PANEL .modes label{display:flex;gap:4px;align-items:center}#ICAD_BATTMAN_PANEL .modes input{width:auto;height:auto}#ICAD_BATTMAN_PANEL .bf{display:flex;justify-content:space-between;gap:8px;padding:8px 10px;border-top:1px solid #454b54}#ICAD_BATTMAN_PANEL button{height:24px;background:#343a42;border:1px solid #59616b;color:#eee;padding:0 10px}#ICAD_BATTMAN_PANEL button:disabled{opacity:.4}`;
    document.head.appendChild(styleEl)
  }

  function selectedStage(s) {
    return s?.blockAttributeManagement?.staged?.[s.blockAttributeManagement.selectedIndex || 0] || null
  }

  function renderPanel(s) {
    const q = s.blockAttributeManagement;
    if (!q?.definition) return;
    ensureStyle();
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'ICAD_BATTMAN_PANEL';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-label', 'Block Attribute Manager');
      document.body.appendChild(panel)
    }
    const rows = q.staged || [],
      ix = Math.max(0, Math.min(q.selectedIndex || 0, rows.length - 1));
    q.selectedIndex = ix;
    const a = rows[ix] || {};
    panel.innerHTML = `<div class="bh">Block Attribute Manager — ${escapeHtml(q.definition.name)}</div><div class="bb"><div>Attributes: ${rows.length} · References: ${allRefsFor(q.definition.name).length}</div><table><thead><tr><th style="width:22%">Tag</th><th style="width:31%">Prompt</th><th style="width:27%">Default</th><th>Mode</th></tr></thead><tbody>${rows.map((r,i)=>`<tr data-i="${i}" class="${i===ix?'sel':''}"><td>${escapeHtml(r.tag)}</td><td>${escapeHtml(r.prompt)}</td><td>${escapeHtml(r.defaultValue)}</td><td>${escapeHtml(BA()?.flagText?.(r)||'NONE')}</td></tr>`).join('')}</tbody></table><div class="form"><span>Tag</span><input data-f="tag" value="${attrHtml(a.tag)}"><span>Default</span><input data-f="defaultValue" value="${attrHtml(a.defaultValue)}"><span>Prompt</span><input data-f="prompt" value="${attrHtml(a.prompt)}"><span>Height</span><input data-f="height" value="${attrHtml(a.height)}"><span>Rotation°</span><input data-f="rotationDeg" value="${attrHtml((Number(a.rotation||0)*180/Math.PI).toFixed(4))}"><span>Text Style</span><input data-f="textStyle" value="${attrHtml(a.textStyle||'Standard')}"><span>X</span><input data-f="x" value="${attrHtml(a.position?.x??0)}"><span>Y</span><input data-f="y" value="${attrHtml(a.position?.y??0)}"><div class="modes">${['invisible','constant','preset','verify','lockPosition'].map(k=>`<label><input type="checkbox" data-b="${k}" ${a[k]?'checked':''}>${k}</label>`).join('')}</div></div></div><div class="bf"><div><button data-act="up">Move Up</button><button data-act="down">Move Down</button><button data-act="remove">Remove</button></div><div><button data-act="sync">Sync</button><button data-act="apply">Apply</button><button data-act="ok">OK</button><button data-act="cancel">Cancel</button></div></div>`;
    panel.onclick = e => panelClick(s, e);
    panel.onchange = e => panelChange(s, e);
    const constant = !!a.constant;
    panel.querySelector('[data-act="up"]').disabled = constant || ix <= 0;
    panel.querySelector('[data-act="down"]').disabled = constant || ix >= rows.length - 1;
    panel.querySelector('[data-act="remove"]').disabled = rows.length <= 1
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    } [c]))
  }

  function attrHtml(s) {
    return escapeHtml(s)
  }

  function panelChange(s, e) {
    const q = s.blockAttributeManagement,
      a = selectedStage(s),
      el = e.target;
    if (!a) return;
    if (el.dataset.b) {
      a[el.dataset.b] = !!el.checked;
      if (el.dataset.b === 'constant' && a.constant) {
        a.verify = false;
        a.preset = false
      }
      renderPanel(s);
      return
    }
    const f = el.dataset.f;
    if (!f) return;
    const v = el.value;
    if (f === 'tag') a.tag = upper(v);
    else if (f === 'height') a.height = Math.max(.1, Number(v) || a.height || 12);
    else if (f === 'rotationDeg') a.rotation = (Number(v) || 0) * Math.PI / 180;
    else if (f === 'x') a.position.x = Number(v) || 0;
    else if (f === 'y') a.position.y = Number(v) || 0;
    else a[f] = v
  }

  function panelClick(s, e) {
    const row = e.target.closest('tr[data-i]');
    if (row) {
      s.blockAttributeManagement.selectedIndex = Number(row.dataset.i) || 0;
      renderPanel(s);
      return
    }
    const act = e.target.closest('button')?.dataset.act;
    if (!act) return;
    const q = s.blockAttributeManagement,
      rows = q.staged,
      ix = q.selectedIndex || 0,
      a = rows[ix];
    if (act === 'up' && a && !a.constant && ix > 0) {
      [rows[ix - 1], rows[ix]] = [rows[ix], rows[ix - 1]];
      q.selectedIndex = ix - 1;
      renderPanel(s);
      return
    }
    if (act === 'down' && a && !a.constant && ix < rows.length - 1) {
      [rows[ix], rows[ix + 1]] = [rows[ix + 1], rows[ix]];
      q.selectedIndex = ix + 1;
      renderPanel(s);
      return
    }
    if (act === 'remove' && rows.length > 1) {
      rows.splice(ix, 1);
      q.selectedIndex = Math.max(0, ix - 1);
      renderPanel(s);
      return
    }
    if (act === 'apply' || act === 'sync' || act === 'ok') {
      const r = applyDefinition(q.definition, rows, {
        sync: q.applyExisting || act === 'sync',
        history: true,
        label: act === 'sync' ? 'BATTMAN Sync' : 'BATTMAN Apply'
      });
      if (!r.ok) {
        log?.(r.error);
        return
      }
      q.staged = deep(q.definition.attributes);
      if (act === 'ok') {
        q.closeRequested = true;
        closePanel();
        window.__iCAD_COMMAND_INTERACTION_V05__?.enter?.();
        return
      }
      renderPanel(s);
      return
    }
    if (act === 'cancel') {
      window.__iCAD_COMMAND_INTERACTION_V05__?.cancel?.('BATTMAN cancelled')
    }
  }

  function closePanel() {
    if (panel) {
      panel.remove();
      panel = null
    }
  }

  function openManager(s, def) {
    const q = s.blockAttributeManagement;
    q.definition = def;
    q.staged = deep(def.attributes || []);
    q.selectedIndex = 0;
    q.applyExisting = true;
    s.stage = 'BATTMAN_ACTIVE';
    renderPanel(s);
    return {
      report: `BATTMAN ${def.name}: ${q.staged.length} attribute definition(s)`,
      stage: 'BATTMAN_ACTIVE'
    }
  }

  function selectedBlocks() {
    return [...S.selected].map(i => active()[i]).filter(o => o?.type === 'block')
  }

  function burstParts(block) {
    const def = defByName(block.name);
    if (!def) return {
      ok: false,
      error: 'Definition not found.'
    };
    const base = (BS()?.explodeParts?.(block) || []).filter(o => o?.type !== 'attdef').map(o => {
      const q = deep(o);
      q.layer = block.layer || '0';
      q.entityId = uid('E');
      return q
    });
    const maps = sourceMap(block.attributeRefs || []);
    for (const a of attrDefs(def)) {
      let value = String(a.defaultValue ?? '');
      let r = null;
      if (!a.constant) {
        r = maps.byId.get(String(a.id)) || (maps.byTag.get(upper(a.tag)) || [])[0] || null;
        value = String(r?.value ?? block.attrs?.[a.tag] ?? a.defaultValue ?? '')
      }
      const w = BA()?.worldAttribute?.(block, r || a);
      const t = R.applyDefaults({
        type: 'text',
        entityId: uid('E'),
        p: w.p,
        text: value,
        height: w.height,
        size: w.height,
        rotation: w.rotation,
        textStyle: a.textStyle || w.textStyle || 'Standard',
        justification: a.justification || w.justification || 'LEFT',
        layer: a.layer || block.layer || '0',
        color: a.color || block.color || 'BYLAYER',
        linetype: a.linetype || 'BYLAYER',
        lw: a.lw || 'BYLAYER'
      });
      base.push(t)
    }
    return {
      ok: true,
      parts: base
    }
  }

  function burstSelection(indices) {
    const arr = active(),
      ids = [...new Set(indices || [])].filter(i => arr[i]?.type === 'block' && defByName(arr[i].name));
    if (!ids.length) return {
      ok: false,
      error: 'BURST: select attributed or defined block references.'
    };
    historyPrepare('BURST');
    try {
      const out = [];
      for (const i of ids) {
        const r = burstParts(arr[i]);
        if (!r.ok) throw new Error(r.error);
        out.push(...r.parts)
      }
      for (const i of ids.slice().sort((a, b) => b - a)) arr.splice(i, 1);
      const start = arr.length;
      arr.push(...out);
      R.historyCommit();
      S.selected.clear();
      for (let i = start; i < arr.length; i++) S.selected.add(i);
      R.draw();
      return {
        ok: true,
        references: ids.length,
        created: out.length
      }
    } catch (e) {
      if (S.historyPending) historyRollback();
      return {
        ok: false,
        error: String(e?.message || e)
      }
    }
  }

  function initSession(s) {
    s.blockAttributeManagement = {
      definition: null,
      selectionPurpose: '',
      staged: null,
      selectedIndex: 0,
      applyExisting: true
    };
    if (s.command === 'ATTSYNC') s.stage = 'ATTSYNC_SOURCE';
    else if (s.command === 'BATTMAN') s.stage = 'BATTMAN_BLOCK';
    else s.stage = 'SELECT';
    return s
  }

  function options(s) {
    const q = s.blockAttributeManagement || {};
    if (s.command === 'ATTSYNC' && s.stage === 'ATTSYNC_SOURCE') return [{
      canonical: 'Name',
      shortcut: 'N',
      aliases: ['NAME'],
      transition: 'atsync-name'
    }, {
      canonical: 'Select',
      shortcut: 'S',
      aliases: ['SELECT'],
      transition: 'atsync-select'
    }, {
      canonical: '?',
      shortcut: '?',
      aliases: ['LIST'],
      transition: 'atsync-list'
    }];
    if (s.command === 'ATTSYNC' && s.stage === 'ATTSYNC_CONFIRM') return [{
      canonical: 'Yes',
      shortcut: 'Y',
      aliases: ['YES'],
      transition: 'atsync-yes'
    }, {
      canonical: 'No',
      shortcut: 'N',
      aliases: ['NO'],
      transition: 'atsync-no'
    }];
    if (s.command === 'BATTMAN' && s.stage === 'BATTMAN_BLOCK') return [{
      canonical: 'Select',
      shortcut: 'S',
      aliases: ['SELECT'],
      transition: 'battman-select'
    }, {
      canonical: '?',
      shortcut: '?',
      aliases: ['LIST'],
      transition: 'battman-list'
    }];
    return []
  }

  function prompt(s) {
    const q = s.blockAttributeManagement || {};
    if (s.command === 'ATTSYNC') {
      if (s.stage === 'ATTSYNC_SOURCE') return {
        text: 'Enter block name or [?/Name/Select]:',
        inputType: 'text'
      };
      if (s.stage === 'ATTSYNC_NAME') return {
        text: 'Enter block name:',
        inputType: 'text'
      };
      if (s.stage === 'ATTSYNC_CONFIRM') return {
        text: `ATTSYNC ${q.definition?.name||''}? [Yes/No] <Yes>:`,
        inputType: 'option'
      }
    }
    if (s.command === 'BATTMAN') {
      if (s.stage === 'BATTMAN_BLOCK') return {
        text: 'Enter block name or [Select/?]:',
        inputType: 'text'
      };
      if (s.stage === 'BATTMAN_ACTIVE') return {
        text: 'Block Attribute Manager active. Use dialog or Esc.',
        inputType: 'text'
      }
    }
    if (s.command === 'BURST' && s.stage === 'SELECT') return {
      text: 'Select block references to burst:',
      inputType: 'selection'
    };
    return null
  }

  function usesPoint() {
    return false
  }

  function usesRawPoint(s) {
    return s.stage === 'SELECT'
  }

  function acceptText(s, text) {
    const n = clean(text);
    if (s.command === 'ATTSYNC' && (s.stage === 'ATTSYNC_SOURCE' || s.stage === 'ATTSYNC_NAME')) {
      const d = defByName(n);
      if (!d || !attrDefs(d).length) return {
        error: 'ATTSYNC: attributed block definition not found.'
      };
      s.blockAttributeManagement.definition = d;
      return {
        stage: 'ATTSYNC_CONFIRM'
      }
    }
    if (s.command === 'BATTMAN' && s.stage === 'BATTMAN_BLOCK') {
      const d = defByName(n);
      if (!d || !attrDefs(d).length) return {
        error: 'BATTMAN: attributed block definition not found.'
      };
      return openManager(s, d)
    }
    return null
  }

  function invokeOption(s, tr) {
    const q = s.blockAttributeManagement;
    if (tr === 'atsync-name') return {
      stage: 'ATTSYNC_NAME'
    };
    if (tr === 'atsync-select') {
      q.selectionPurpose = 'ATTSYNC';
      S.selected.clear();
      return {
        stage: 'SELECT'
      }
    }
    if (tr === 'atsync-list') return {
      report: `Attributed blocks: ${attributedDefs().map(d=>d.name).join(', ')||'(none)'}`,
      stage: 'ATTSYNC_SOURCE'
    };
    if (tr === 'atsync-yes') {
      const r = syncDefinition(q.definition, {
        history: true
      });
      return r.ok ? {
        report: `ATTSYNC ${r.name}: ${r.references} reference(s), ${r.created} added, ${r.removed} removed`,
        finish: true,
        message: 'ATTSYNC complete'
      } : {
        error: `ATTSYNC: ${r.error}`
      }
    }
    if (tr === 'atsync-no') return {
      finish: true,
      message: 'ATTSYNC cancelled'
    };
    if (tr === 'battman-select') {
      q.selectionPurpose = 'BATTMAN';
      S.selected.clear();
      return {
        stage: 'SELECT'
      }
    }
    if (tr === 'battman-list') return {
      report: `Attributed blocks: ${attributedDefs().map(d=>d.name).join(', ')||'(none)'}`,
      stage: 'BATTMAN_BLOCK'
    };
    return null
  }

  function endSelection(s) {
    const q = s.blockAttributeManagement || {};
    if (s.command === 'BURST' && s.stage === 'SELECT') {
      const ids = [...S.selected];
      const r = burstSelection(ids);
      return r.ok ? {
        report: `BURST: ${r.references} reference(s) → ${r.created} object(s)`,
        finish: true,
        message: 'BURST complete'
      } : {
        error: r.error
      }
    }
    if (s.stage === 'SELECT' && q.selectionPurpose === 'ATTSYNC') {
      const rows = selectedBlocks();
      if (rows.length !== 1) return {
        error: 'ATTSYNC: select exactly one block reference.'
      };
      const d = defByName(rows[0].name);
      if (!d || !attrDefs(d).length) return {
        error: 'ATTSYNC: selected block has no attributes.'
      };
      q.definition = d;
      S.selected.clear();
      return {
        stage: 'ATTSYNC_CONFIRM'
      }
    }
    if (s.stage === 'SELECT' && q.selectionPurpose === 'BATTMAN') {
      const rows = selectedBlocks();
      if (rows.length !== 1) return {
        error: 'BATTMAN: select exactly one attributed block reference.'
      };
      const d = defByName(rows[0].name);
      if (!d || !attrDefs(d).length) return {
        error: 'BATTMAN: selected block has no attributes.'
      };
      S.selected.clear();
      return openManager(s, d)
    }
    return null
  }

  function enter(s) {
    if (s.command === 'ATTSYNC') {
      if (s.stage === 'ATTSYNC_SOURCE') return invokeOption(s, 'atsync-select');
      if (s.stage === 'ATTSYNC_CONFIRM') return invokeOption(s, 'atsync-yes')
    }
    if (s.command === 'BATTMAN' && s.stage === 'BATTMAN_BLOCK') {
      const cur = BS()?.registry?.().current,
        d = cur && defByName(cur);
      if (d && attrDefs(d).length) return openManager(s, d)
    }
    if (s.command === 'BATTMAN' && s.stage === 'BATTMAN_ACTIVE' && s.blockAttributeManagement?.closeRequested) return {
      finish: true,
      message: 'BATTMAN complete'
    };
    return null
  }

  function cancelSession(s) {
    if (s?.command === 'BATTMAN') closePanel()
  }

  function qa() {
    const defs = attributedDefs(),
      ids = [],
      refs = [];
    for (const d of defs)
      for (const a of attrDefs(d)) ids.push(a.id);
    for (const d of defs)
      for (const b of allRefsFor(d.name))
        for (const r of b.attributeRefs || []) refs.push(r.entityId);
    return {
      version: VERSION,
      secondRegistry: false,
      definitions: defs.length,
      definitionIdsUnique: ids.length === new Set(ids).size,
      referenceIdsUnique: refs.length === new Set(refs).size,
      panelCount: document.querySelectorAll('#ICAD_BATTMAN_PANEL').length
    }
  }
  window.__iCAD_BLOCK_ATTRIBUTE_MANAGEMENT_V01__ = {
    version: VERSION,
    isCommand: c => COMMANDS.has(upper(c)),
    syncReference,
    syncDefinition,
    applyDefinition,
    burstParts,
    burstSelection,
    attributedDefinitions: attributedDefs,
    referencesFor: allRefsFor,
    initSession,
    options,
    prompt,
    usesPoint,
    usesRawPoint,
    acceptText,
    invokeOption,
    endSelection,
    enter,
    cancelSession,
    closePanel,
    qa,
    alignment: {
      ATTSYNC: 'PARTIAL',
      BATTMAN: 'PARTIAL',
      BURST: 'PARTIAL'
    },
    scope: 'CURRENT_2D_SUPPORTED_SCOPE'
  };
})();
