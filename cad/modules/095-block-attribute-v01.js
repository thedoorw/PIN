// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  activeEditObjects,
  historyPrepare
} from '../platform/core/core.js';

(() => {
  'use strict';
  const VERSION = 'iCAD Block Attribute Core v0.1';
  const upper = v => String(v ?? '').trim().toUpperCase();
  const clean = v => String(v ?? '').trim();
  const uid = p => {
    if (typeof G.v300Uid !== 'function') throw new Error('Stable-ID allocator unavailable for Block Attribute');
    return G.v300Uid(p)
  };
  const bs = () => window.__iCAD_BLOCK_SERVICE_V01__ || null;
  const nav = () => window.__iCAD_DOCUMENT_NAVIGATION_V01__ || null;
  const attr = () => window.__iCAD_BLOCK_ATTRIBUTE_V01__ || null;
  const ann = () => window.__iCAD_ANNOTATION_V01__ || null;
  const deep = v => JSON.parse(JSON.stringify(v));
  const pt = p => ({
    x: Number(p?.x) || 0,
    y: Number(p?.y) || 0
  });
  const num = (v, d = 0) => Number.isFinite(Number(v)) ? Number(v) : d;
  const validTag = v => {
    const t = upper(v);
    return !!t && t.length <= 255 && !/[\s!]/.test(t)
  };

  function flagText(a) {
    return ['INVISIBLE', 'CONSTANT', 'VERIFY', 'PRESET', 'LOCK_POSITION'].filter(k => a?.[k.toLowerCase().replace('_', '')] || a?.[k === 'LOCK_POSITION' ? 'lockPosition' : k.toLowerCase()]).join(',') || 'NONE'
  }

  function normDef(a = {}) {
    const t = upper(a.tag),
      flags = new Set(Array.isArray(a.flags) ? a.flags.map(upper) : String(a.flags || '').split(/[,+|]/).map(upper).filter(Boolean));
    const constant = !!a.constant || flags.has('CONSTANT'),
      preset = !!a.preset || flags.has('PRESET'),
      verify = !!a.verify || flags.has('VERIFY');
    return {
      type: 'attdef',
      id: String(a.id || a.attributeDefinitionId || uid('AD')),
      tag: t,
      prompt: String(a.prompt ?? t),
      defaultValue: String(a.defaultValue ?? a.value ?? ''),
      position: pt(a.position || a.p),
      height: Math.max(.1, num(a.height, 12)),
      rotation: num(a.rotation, 0),
      justification: String(a.justification || 'LEFT'),
      textStyle: String(a.textStyle || a.style || S.textStyles?.current || 'Standard'),
      layer: String(a.layer || '0'),
      color: String(a.color || 'BYLAYER'),
      linetype: String(a.linetype || 'BYLAYER'),
      lw: a.lw ?? 'BYLAYER',
      invisible: !!a.invisible || flags.has('INVISIBLE'),
      constant,
      preset,
      verify,
      lockPosition: !!a.lockPosition || flags.has('LOCK_POSITION'),
      multiline: !!a.multiline,
      metadata: a.metadata && typeof a.metadata === 'object' ? deep(a.metadata) : {}
    }
  }

  function normalizeDefinitionAttributes(list = []) {
    const out = [],
      ids = new Set;
    for (const raw of list || []) {
      const a = normDef(raw);
      if (!validTag(a.tag)) continue;
      if (ids.has(a.id)) a.id = uid('AD');
      ids.add(a.id);
      out.push(a)
    }
    return out
  }

  function standaloneDef(o, bp = {
    x: 0,
    y: 0
  }) {
    const a = normDef({
      ...o,
      id: o.attributeDefinitionId || o.id,
      position: {
        x: num(o.p?.x) - num(bp.x),
        y: num(o.p?.y) - num(bp.y)
      },
      textStyle: o.textStyle || o.style
    });
    return a
  }

  function definitionsFromSelection(arr, ids, bp) {
    return normalizeDefinitionAttributes((ids || []).map(i => standaloneDef(arr[i], bp)))
  }

  function hasDuplicateTags(list) {
    const s = new Set;
    for (const a of list || []) {
      if (s.has(a.tag)) return true;
      s.add(a.tag)
    }
    return false
  }

  function variableDefs(def) {
    return (def?.attributes || []).map(normDef).filter(a => !a.constant)
  }

  function constantDefs(def) {
    return (def?.attributes || []).map(normDef).filter(a => a.constant)
  }

  function initRefRow(block, a, existing = null) {
    const row = existing && typeof existing === 'object' ? existing : {};
    return {
      type: 'attrib',
      entityId: String(row.entityId || uid('AR')),
      definitionId: a.id,
      ownerBlockId: String(block.entityId || row.ownerBlockId || ''),
      tag: a.tag,
      value: String(row.value ?? block.attrs?.[a.tag] ?? a.defaultValue ?? ''),
      localPosition: pt(row.localPosition || a.position),
      height: Math.max(.1, num(row.height, a.height)),
      rotation: num(row.rotation, a.rotation),
      justification: String(row.justification || a.justification || 'LEFT'),
      textStyle: String(row.textStyle || a.textStyle || 'Standard'),
      invisible: a.invisible,
      preset: a.preset,
      verify: a.verify,
      lockPosition: a.lockPosition
    }
  }

  function dxfImportRowLocal(block, a, row) {
    if (!row || typeof row !== 'object') return row;
    const sx = num(block?.scale, 1),
      sy = Number.isFinite(Number(block?.scaleY)) ? Number(block.scaleY) : sx,
      ang = num(block?.rotation, 0),
      wp = pt(row.position || row.p),
      dx = wp.x - num(block?.p?.x),
      dy = wp.y - num(block?.p?.y),
      ca = Math.cos(ang),
      sa = Math.sin(ang),
      rx = dx * ca + dy * sa,
      ry = -dx * sa + dy * ca;
    return {
      ...row,
      localPosition: {
        x: Math.abs(sx) > 1e-12 ? rx / sx : a.position.x,
        y: Math.abs(sy) > 1e-12 ? ry / sy : a.position.y
      },
      height: Math.abs(sy) > 1e-12 ? Math.max(.1, num(row.height, a.height) / Math.abs(sy)) : a.height,
      rotation: num(row.rotation, a.rotation) - ang
    }
  }

  function initializeReference(block, def, force = false) {
    if (!block || block.type !== 'block' || !def) return block;
    const existing = Array.isArray(block.attributeRefs) ? block.attributeRefs : [],
      importRows = Array.isArray(block._importAttributeRows) ? block._importAttributeRows : [];
    if (!force && block.attributeCoreVersion === 1 && Array.isArray(block.attributeRefs) && !importRows.length) {
      block.attrs = block.attrs && typeof block.attrs === 'object' ? block.attrs : {};
      for (const r of existing) {
        if (!r.entityId) r.entityId = uid('AR');
        r.ownerBlockId = String(block.entityId || r.ownerBlockId || '');
        block.attrs[upper(r.tag)] = String(r.value ?? '')
      }
      for (const a of constantDefs(def)) block.attrs[a.tag] = a.defaultValue;
      return block
    }
    const byDef = new Map(existing.map(r => [String(r.definitionId || ''), r])),
      byTag = new Map(existing.map(r => [upper(r.tag), r]));
    block.attributeRefs = [];
    block.attrs = block.attrs && typeof block.attrs === 'object' ? block.attrs : {};
    for (const a of variableDefs(def)) {
      const imp = importRows.find(r => (r.definitionId && r.definitionId === a.id) || upper(r.tag) === a.tag),
        old = imp ? dxfImportRowLocal(block, a, imp) : (byDef.get(a.id) || byTag.get(a.tag) || null),
        row = initRefRow(block, a, old);
      if (imp?.entityId) row.entityId = String(imp.entityId);
      block.attributeRefs.push(row);
      block.attrs[a.tag] = row.value
    }
    for (const a of constantDefs(def)) block.attrs[a.tag] = a.defaultValue;
    delete block._importAttributeRows;
    block.attributeCoreVersion = 1;
    return block
  }

  function allRefs() {
    const top = [...(S.objects || []), ...Object.values(S.layouts?.items || {}).flatMap(l => l?.layoutObjects || [])],
      nested = Object.values(S.blockDefinitions?.items || {}).flatMap(d => d?.objects || []);
    return [...top, ...nested].filter(o => o?.type === 'block')
  }

  function normalizeReferences(arr = null) {
    const seen = new Set;
    const refs = arr ? Array.from(arr).filter(o => o?.type === 'block') : allRefs();
    for (const b of refs) {
      const def = bs()?.get?.(b.name);
      if (!def) continue;
      initializeReference(b, def);
      for (const r of b.attributeRefs || []) {
        let id = String(r.entityId || '');
        if (!id || seen.has(id)) id = uid('AR');
        r.entityId = id;
        seen.add(id);
        r.ownerBlockId = String(b.entityId || '')
      }
    }
    return {
      references: refs.length,
      attributeRefs: seen.size
    }
  }

  function normalizeGraph() {
    if (!S.blockDefinitions?.items) return {
      definitions: 0,
      references: 0
    };
    let defs = 0;
    for (const def of Object.values(S.blockDefinitions.items)) {
      def.attributes = normalizeDefinitionAttributes(def.attributes || []);
      defs++
    }
    const r = normalizeReferences();
    return {
      definitions: defs,
      ...r
    }
  }

  function worldAttr(block, item) {
    const sx = num(block?.scale, 1),
      sy = Number.isFinite(Number(block?.scaleY)) ? Number(block.scaleY) : sx,
      ang = num(block?.rotation, 0),
      loc = pt(item?.localPosition || item?.position),
      x = loc.x * sx,
      y = loc.y * sy,
      ca = Math.cos(ang),
      sa = Math.sin(ang);
    return {
      p: {
        x: num(block?.p?.x) + x * ca - y * sa,
        y: num(block?.p?.y) + x * sa + y * ca
      },
      rotation: num(item?.rotation, 0) + ang,
      height: Math.max(.1, num(item?.height, 12) * Math.max(Math.abs(sy), 1e-12)),
      value: String(item?.value ?? item?.defaultValue ?? ''),
      tag: upper(item?.tag),
      invisible: !!item?.invisible,
      constant: !!item?.constant,
      definitionId: item?.definitionId || item?.id || '',
      entityId: item?.entityId || '',
      textStyle: item?.textStyle || 'Standard',
      justification: item?.justification || 'LEFT'
    }
  }

  function textProxy(w, color) {
    return R.applyDefaults({
      type: 'text',
      p: w.p,
      text: w.value,
      height: w.height,
      size: w.height,
      rotation: w.rotation,
      textStyle: w.textStyle,
      justification: w.justification,
      color: color || 'BYLAYER',
      layer: '0'
    })
  }

  function drawStandalone(o, hi = false) {
    if (o.invisible) return;
    const A = ann(),
      q = textProxy({
        p: pt(o.p),
        value: o.defaultValue,
        rotation: num(o.rotation),
        height: num(o.height, 12),
        textStyle: o.textStyle || 'Standard',
        justification: o.justification || 'LEFT'
      }, hi ? '#66aeea' : o.color);
    if (A?.normalize) A.normalize(q);
    if (A?.draw) A.draw(q, hi)
  }

  function drawReferenceAttributes(block, hi = false) {
    const def = bs()?.get?.(block.name);
    if (!def) return;
    initializeReference(block, def);
    const rows = [...(block.attributeRefs || []), ...constantDefs(def)];
    for (const row of rows) {
      const w = worldAttr(block, row);
      if (w.invisible) continue;
      const q = textProxy(w, hi ? '#66aeea' : block.color);
      ann()?.normalize?.(q);
      ann()?.draw?.(q, hi)
    }
  }

  function boundsStandalone(o) {
    const q = textProxy({
      p: pt(o.p),
      value: o.defaultValue || o.tag || '',
      rotation: num(o.rotation),
      height: num(o.height, 12),
      textStyle: o.textStyle || 'Standard',
      justification: o.justification || 'LEFT'
    }, o.color);
    ann()?.normalize?.(q);
    return ann()?.bounds?.(q) || {
      minx: o.p.x,
      miny: o.p.y,
      maxx: o.p.x,
      maxy: o.p.y
    }
  }

  function isStandalone(o) {
    return o?.type === 'attdef'
  }

  function explodeAttributeDefinitions(block, def) {
    return (def?.attributes || []).map(a0 => {
      const a = normDef(a0),
        w = worldAttr(block, a);
      return R.applyDefaults({
        type: 'attdef',
        entityId: uid('E'),
        attributeDefinitionId: a.id,
        tag: a.tag,
        prompt: a.prompt,
        defaultValue: a.defaultValue,
        p: w.p,
        height: w.height,
        rotation: w.rotation,
        justification: a.justification,
        textStyle: a.textStyle,
        invisible: a.invisible,
        constant: a.constant,
        preset: a.preset,
        verify: a.verify,
        lockPosition: a.lockPosition,
        layer: block.layer || '0',
        color: block.color || 'BYLAYER',
        linetype: block.linetype || 'BYLAYER',
        lw: block.lw || 'BYLAYER'
      })
    })
  }

  function attributeCount(o) {
    if (o?.type !== 'block') return 0;
    const def = bs()?.get?.(o.name);
    return (def?.attributes || []).length
  }

  function ownerForAttribute(r) {
    return allRefs().find(b => b.entityId === r?.ownerBlockId || (b.attributeRefs || []).some(x => x === r || x.entityId === r?.entityId)) || null
  }

  function attributeProperties(block, tag) {
    const def = bs()?.get?.(block?.name);
    if (!def) return null;
    initializeReference(block, def);
    const a = (def.attributes || []).find(x => x.tag === upper(tag));
    if (!a) return null;
    if (a.constant) {
      const w = worldAttr(block, a);
      return {
        type: 'ATTRIB_CONSTANT',
        tag: a.tag,
        value: a.defaultValue,
        position: w.p,
        rotation: w.rotation,
        height: w.height,
        visibility: !a.invisible,
        owningBlock: block.name,
        ownerBlockId: block.entityId || '',
        definitionId: a.id,
        entityId: null,
        layer: block.layer || '0',
        color: block.color || 'BYLAYER',
        readOnly: true
      }
    }
    const r = (block.attributeRefs || []).find(x => x.definitionId === a.id || x.tag === a.tag);
    if (!r) return null;
    const w = worldAttr(block, r);
    return {
      type: 'ATTRIB',
      tag: a.tag,
      value: r.value,
      position: w.p,
      rotation: w.rotation,
      height: w.height,
      visibility: !a.invisible,
      owningBlock: block.name,
      ownerBlockId: block.entityId || '',
      definitionId: a.id,
      entityId: r.entityId,
      layer: block.layer || '0',
      color: block.color || 'BYLAYER',
      readOnly: false
    }
  }

  function measureEntity(o) {
    if (o?.type === 'attdef') return {
      type: 'attdef',
      supported: true,
      point: o.p,
      tag: o.tag,
      prompt: o.prompt,
      defaultValue: o.defaultValue,
      height: o.height,
      rotation: o.rotation,
      flags: flagText(o)
    };
    if (o?.type === 'attrib') {
      const b = ownerForAttribute(o),
        w = b ? worldAttr(b, o) : {
          p: o.p || o.position,
          rotation: o.rotation,
          height: o.height
        };
      return {
        type: 'attrib',
        supported: true,
        point: w.p,
        tag: o.tag,
        value: o.value,
        rotation: w.rotation,
        height: w.height,
        ownerBlockId: o.ownerBlockId
      }
    };
    return null
  }

  function listLines(o) {
    if (o?.type === 'attdef') return [`LIST ATTDEF · ID ${o.entityId||'-'}`, `Tag: ${o.tag} · Prompt: ${o.prompt||o.tag}`, `Default: ${o.defaultValue??''}`, `Flags: ${flagText(o)}`, `Position: ${num(o.p?.x).toFixed(4)},${num(o.p?.y).toFixed(4)} · Height: ${num(o.height).toFixed(4)} · Rotation: ${(num(o.rotation)*180/Math.PI).toFixed(4)}°`];
    if (o?.type === 'attrib') {
      const b = ownerForAttribute(o),
        w = b ? worldAttr(b, o) : {
          p: o.p || o.position || {
            x: 0,
            y: 0
          },
          rotation: o.rotation
        };
      return [`LIST ATTRIB · ID ${o.entityId||'-'}`, `Tag: ${o.tag} · Value: ${o.value??''}`, `Owning block: ${b?.name||o.ownerBlockId||'-'}`, `Position: ${num(w.p?.x).toFixed(4)},${num(w.p?.y).toFixed(4)} · Rotation: ${(num(w.rotation)*180/Math.PI).toFixed(4)}°`]
    };
    if (o?.type === 'block') {
      const def = bs()?.get?.(o.name);
      if (!def?.attributes?.length) return null;
      initializeReference(o, def);
      const out = [`LIST BLOCK · ID ${o.entityId||'-'}`, `Block: ${o.name}`, `Attributes: ${def.attributes.length}`];
      for (const a of def.attributes) {
        if (a.constant) out.push(`${a.tag} = ${a.defaultValue} [Constant]`);
        else {
          const r = (o.attributeRefs || []).find(x => x.definitionId === a.id || x.tag === a.tag);
          out.push(`${a.tag} = ${r?.value??a.defaultValue}${a.invisible?' [Invisible]':''}`)
        }
      }
      return out
    }
    return null
  }

  function commitStandalone(data) {
    const arr = activeEditObjects();
    const o = R.applyDefaults({
      type: 'attdef',
      entityId: uid('E'),
      attributeDefinitionId: String(data.id || uid('AD')),
      tag: upper(data.tag),
      prompt: String(data.prompt || data.tag),
      defaultValue: String(data.defaultValue ?? ''),
      p: pt(data.p),
      height: Math.max(.1, num(data.height, 12)),
      rotation: num(data.rotation, 0),
      justification: 'LEFT',
      textStyle: data.textStyle || S.textStyles?.current || 'Standard',
      invisible: !!data.invisible,
      constant: !!data.constant,
      preset: !!data.preset,
      verify: !!data.verify,
      lockPosition: !!data.lockPosition
    });
    historyPrepare('ATTDEF');
    arr.push(o);
    G.v300EnsureStableIds(arr);
    R.historyCommit();
    S.selected = new Set([arr.length - 1]);
    R.draw();
    return o
  }

  function editReferenceValue(block, tag, value) {
    const def = bs()?.get?.(block?.name);
    if (!def) return {
      ok: false,
      error: 'DEFINITION_NOT_FOUND'
    };
    initializeReference(block, def);
    const a = (def.attributes || []).find(x => x.tag === upper(tag));
    if (!a) return {
      ok: false,
      error: 'ATTRIBUTE_NOT_FOUND'
    };
    if (a.constant) return {
      ok: false,
      error: 'CONSTANT_ATTRIBUTE_READ_ONLY'
    };
    const r = (block.attributeRefs || []).find(x => x.definitionId === a.id || x.tag === a.tag);
    if (!r) return {
      ok: false,
      error: 'ATTRIBUTE_REFERENCE_NOT_FOUND'
    };
    historyPrepare('Enhanced Attribute Edit');
    r.value = String(value ?? '');
    block.attrs = block.attrs || {};
    block.attrs[a.tag] = r.value;
    R.historyCommit();
    R.draw();
    return {
      ok: true,
      reference: r
    }
  }

  function dxfFlags(a) {
    return (a.invisible ? 1 : 0) | (a.constant ? 2 : 0) | (a.verify ? 4 : 0) | (a.preset ? 8 : 0)
  }

  function dxfAttdef(a0, layer = '0') {
    const a = normDef(a0);
    return `0\nATTDEF\n8\n${layer}\n10\n${a.position.x}\n20\n${-a.position.y}\n30\n0\n40\n${a.height}\n1\n${a.defaultValue}\n3\n${a.prompt}\n2\n${a.tag}\n70\n${dxfFlags(a)}\n280\n${a.lockPosition?1:0}\n50\n${-(a.rotation*180/Math.PI)}\n7\n${a.textStyle}\n1001\nICAD\n1000\nICAD_ATTRDEF_ID=${a.id}\n`
  }

  function dxfAttrib(a0, val, block, ref = null) {
    const a = normDef(a0),
      r = ref || {
        ...a,
        value: val,
        definitionId: a.id
      },
      w = worldAttr(block, r);
    return `0\nATTRIB\n8\n${R.dxfLayer(block)}\n10\n${w.p.x}\n20\n${-w.p.y}\n30\n0\n40\n${w.height}\n1\n${String(val??w.value)}\n2\n${a.tag}\n70\n${dxfFlags(a)}\n280\n${a.lockPosition?1:0}\n50\n${-(w.rotation*180/Math.PI)}\n7\n${a.textStyle}\n1001\nICAD\n1000\nICAD_ATTRREF_ID=${r.entityId||''}\n1000\nICAD_ATTRDEF_REF=${a.id}\n`
  }

  function dxfInsert(o) {
    const def = bs()?.get?.(o.name);
    if (def) initializeReference(o, def);
    const refs = o.attributeRefs || [],
      has = refs.length > 0;
    let s = `0\nINSERT\n8\n${R.dxfLayer(o)}\n${window.__iCAD_DXF_PROPERTY_CODES_V01__?.(o)||''}2\n${o.name}\n${has?'66\n1\n':''}10\n${o.p.x}\n20\n${-o.p.y}\n30\n0\n41\n${o.scale||1}\n42\n${o.scaleY||o.scale||1}\n43\n1\n50\n${-(o.rotation||0)*180/Math.PI}\n`;
    if (has) {
      for (const r of refs) {
        const a = (def.attributes || []).find(x => x.id === r.definitionId || x.tag === r.tag);
        if (a) s += dxfAttrib(a, r.value, o, r)
      }
      s += `0\nSEQEND\n8\n${R.dxfLayer(o)}\n`
    }
    return s
  }

  function modeDefaults() {
    return {
      invisible: false,
      constant: false,
      verify: false,
      preset: false,
      lockPosition: false,
      multiline: false
    }
  }

  function initSession(s) {
    if (s.command === 'ATTDEF') {
      s.attributeCore = {
        modes: modeDefaults(),
        tag: '',
        prompt: '',
        defaultValue: '',
        p: null,
        height: Math.max(.1, num(S.state?.textSize, 12)),
        rotation: nav()?.ucsAngle?.() || 0
      };
      s.stage = 'ATTDEF_MODES';
      return s
    }
    if (s.command === 'EATTEDIT') {
      s.attributeCore = {
        block: null,
        tag: '',
        value: ''
      };
      const arr = activeEditObjects(),
        idx = [...S.selected].find(i => arr[i]?.type === 'block');
      if (idx != null) {
        s.attributeCore.block = arr[idx];
        s.stage = 'EATTEDIT_TAG'
      } else s.stage = 'SELECT';
      return s
    }
    return s
  }

  function options(s) {
    const q = s.attributeCore || {};
    if (s.command === 'ATTDEF' && s.stage === 'ATTDEF_MODES') return [{
      canonical: 'Invisible',
      shortcut: 'I',
      aliases: ['INVISIBLE'],
      transition: 'attr-invisible'
    }, {
      canonical: 'Constant',
      shortcut: 'C',
      aliases: ['CONSTANT'],
      transition: 'attr-constant'
    }, {
      canonical: 'Verify',
      shortcut: 'V',
      aliases: ['VERIFY'],
      transition: 'attr-verify'
    }, {
      canonical: 'Preset',
      shortcut: 'P',
      aliases: ['PRESET'],
      transition: 'attr-preset'
    }, {
      canonical: 'Lock',
      shortcut: 'L',
      aliases: ['LOCK', 'LOCKPOSITION'],
      transition: 'attr-lock'
    }, {
      canonical: 'Continue',
      shortcut: 'O',
      aliases: ['CONTINUE', 'DONE'],
      transition: 'attr-continue'
    }];
    if (s.command === 'INSERT' && s.stage === 'INSERT_ATTR_VERIFY') return [{
      canonical: 'Yes',
      shortcut: 'Y',
      aliases: ['YES'],
      transition: 'attr-verify-yes'
    }, {
      canonical: 'No',
      shortcut: 'N',
      aliases: ['NO'],
      transition: 'attr-verify-no'
    }];
    return []
  }

  function prompt(s) {
    const q = s.attributeCore || {};
    if (s.command === 'ATTDEF') {
      const map = {
        ATTDEF_MODES: {
          text: `ATTDEF modes [${flagText(q.modes)}] <Continue>:`,
          inputType: 'option'
        },
        ATTDEF_TAG: {
          text: 'Enter attribute tag:',
          inputType: 'text'
        },
        ATTDEF_PROMPT: {
          text: 'Enter attribute prompt:',
          inputType: 'text',
          defaultValue: q.tag
        },
        ATTDEF_DEFAULT: {
          text: q.modes?.constant ? 'Enter constant attribute value:' : 'Enter default attribute value:',
          inputType: 'text',
          defaultValue: ''
        },
        ATTDEF_POINT: {
          text: 'Specify attribute insertion point:',
          inputType: 'point'
        },
        ATTDEF_HEIGHT: {
          text: 'Specify text height:',
          inputType: 'float',
          defaultValue: q.height
        },
        ATTDEF_ROTATION: {
          text: 'Specify rotation angle:',
          inputType: 'angle',
          defaultValue: 0
        }
      };
      return map[s.stage] || null
    }
    if (s.command === 'EATTEDIT') {
      const b = q.block,
        def = b && bs()?.get?.(b.name),
        tags = (def?.attributes || []).map(a => `${a.tag}${a.constant?'[C]':''}`).join(', ');
      if (s.stage === 'SELECT') return {
        text: 'Select attributed block reference:',
        inputType: 'selection'
      };
      if (s.stage === 'EATTEDIT_TAG') return {
        text: `Attribute tag [${tags||'none'}]:`,
        inputType: 'text'
      };
      if (s.stage === 'EATTEDIT_VALUE') return {
        text: `Enter value for ${q.tag}:`,
        inputType: 'text',
        defaultValue: q.value
      };
    }
    if (s.command === 'INSERT') {
      if (s.stage === 'INSERT_ATTR_VALUE') {
        const a = q.currentDef;
        return {
          text: `${a?.prompt||a?.tag||'Attribute'} <${a?.defaultValue??''}>:`,
          inputType: 'text',
          defaultValue: a?.defaultValue ?? ''
        }
      }
      if (s.stage === 'INSERT_ATTR_VERIFY') return {
        text: `Verify ${q.currentDef?.tag} = ${q.pendingValue}?`,
        inputType: 'option'
      }
    }
    return null
  }

  function usesPoint(s) {
    return s.command === 'ATTDEF' && s.stage === 'ATTDEF_POINT'
  }

  function acceptPoint(s, p) {
    const q = s.attributeCore;
    if (s.command === 'ATTDEF' && s.stage === 'ATTDEF_POINT') {
      q.p = pt(p);
      return {
        stage: 'ATTDEF_HEIGHT'
      }
    }
    return null
  }

  function commitAttdefSession(s) {
    const q = s.attributeCore,
      m = q.modes,
      o = commitStandalone({
        ...m,
        tag: q.tag,
        prompt: q.prompt || q.tag,
        defaultValue: q.defaultValue,
        p: q.p,
        height: q.height,
        rotation: q.rotation
      });
    return {
      report: `ATTDEF ${o.tag}: ${o.entityId}`,
      finish: true,
      message: 'ATTDEF complete'
    }
  }

  function acceptText(s, text) {
    const q = s.attributeCore || {},
      t = String(text ?? '');
    if (s.command === 'ATTDEF') {
      if (s.stage === 'ATTDEF_TAG') {
        const tag = upper(t);
        if (!validTag(tag)) return {
          error: 'ATTDEF: tag must be non-empty and cannot contain spaces or !.'
        };
        q.tag = tag;
        return {
          stage: q.modes.constant ? 'ATTDEF_DEFAULT' : 'ATTDEF_PROMPT'
        }
      }
      if (s.stage === 'ATTDEF_PROMPT') {
        q.prompt = t || q.tag;
        return {
          stage: 'ATTDEF_DEFAULT'
        }
      }
      if (s.stage === 'ATTDEF_DEFAULT') {
        q.defaultValue = t;
        return {
          stage: 'ATTDEF_POINT'
        }
      }
      if (s.stage === 'ATTDEF_HEIGHT') {
        const v = Number(t);
        if (!Number.isFinite(v) || v <= 0) return {
          error: 'ATTDEF: height must be positive.'
        };
        q.height = v;
        return {
          stage: 'ATTDEF_ROTATION'
        }
      }
      if (s.stage === 'ATTDEF_ROTATION') {
        const v = Number(t);
        if (!Number.isFinite(v)) return {
          error: 'ATTDEF: invalid rotation.'
        };
        q.rotation = v * Math.PI / 180 + (nav()?.ucsAngle?.() || 0);
        return commitAttdefSession(s)
      }
    }
    if (s.command === 'EATTEDIT') {
      if (s.stage === 'EATTEDIT_TAG') {
        const b = q.block,
          def = b && bs()?.get?.(b.name),
          a = (def?.attributes || []).find(x => x.tag === upper(t));
        if (!a) return {
          error: 'EATTEDIT: attribute tag not found.'
        };
        if (a.constant) return {
          error: 'EATTEDIT: constant attribute is read-only.'
        };
        initializeReference(b, def);
        const r = (b.attributeRefs || []).find(x => x.definitionId === a.id || x.tag === a.tag);
        q.tag = a.tag;
        q.value = r?.value ?? a.defaultValue;
        return {
          stage: 'EATTEDIT_VALUE'
        }
      }
      if (s.stage === 'EATTEDIT_VALUE') {
        const r = editReferenceValue(q.block, q.tag, t);
        return r.ok ? {
          report: `EATTEDIT ${q.tag} = ${t}`,
          finish: true,
          message: 'EATTEDIT complete'
        } : {
          error: `EATTEDIT: ${r.error}`
        }
      }
    }
    if (s.command === 'INSERT' && s.stage === 'INSERT_ATTR_VALUE') return setInsertValue(s, t);
    return null
  }

  function invokeOption(s, tr) {
    const q = s.attributeCore || {};
    if (s.command === 'ATTDEF') {
      const m = q.modes;
      if (tr === 'attr-invisible') {
        m.invisible = !m.invisible;
        return {
          report: `Invisible ${m.invisible?'On':'Off'}`,
          stage: 'ATTDEF_MODES'
        }
      }
      if (tr === 'attr-lock') {
        m.lockPosition = !m.lockPosition;
        return {
          report: `Lock Position ${m.lockPosition?'On':'Off'}`,
          stage: 'ATTDEF_MODES'
        }
      }
      if (tr === 'attr-constant') {
        m.constant = !m.constant;
        if (m.constant) {
          m.verify = false;
          m.preset = false
        }
        return {
          report: `Constant ${m.constant?'On':'Off'}`,
          stage: 'ATTDEF_MODES'
        }
      }
      if (tr === 'attr-verify') {
        m.verify = !m.verify;
        if (m.verify) {
          m.constant = false;
          m.preset = false
        }
        return {
          report: `Verify ${m.verify?'On':'Off'}`,
          stage: 'ATTDEF_MODES'
        }
      }
      if (tr === 'attr-preset') {
        m.preset = !m.preset;
        if (m.preset) {
          m.constant = false;
          m.verify = false
        }
        return {
          report: `Preset ${m.preset?'On':'Off'}`,
          stage: 'ATTDEF_MODES'
        }
      }
      if (tr === 'attr-continue') return {
        stage: 'ATTDEF_TAG'
      }
    }
    if (s.command === 'INSERT' && s.stage === 'INSERT_ATTR_VERIFY') {
      if (tr === 'attr-verify-yes') return advanceInsert(s);
      if (tr === 'attr-verify-no') return {
        stage: 'INSERT_ATTR_VALUE'
      }
    }
    return null
  }

  function endSelection(s) {
    if (s.command !== 'EATTEDIT' || s.stage !== 'SELECT') return null;
    const arr = activeEditObjects(),
      rows = [...S.selected].map(i => arr[i]).filter(o => o?.type === 'block' && bs()?.get?.(o.name)?.attributes?.length);
    if (rows.length !== 1) return {
      error: 'EATTEDIT: select exactly one attributed block reference.'
    };
    s.attributeCore.block = rows[0];
    return {
      stage: 'EATTEDIT_TAG'
    }
  }

  function enter(s) {
    const q = s.attributeCore || {};
    if (s.command === 'ATTDEF') {
      if (s.stage === 'ATTDEF_MODES') return {
        stage: 'ATTDEF_TAG'
      };
      if (s.stage === 'ATTDEF_PROMPT') {
        q.prompt = q.tag;
        return {
          stage: 'ATTDEF_DEFAULT'
        }
      }
      if (s.stage === 'ATTDEF_DEFAULT') {
        q.defaultValue = '';
        return {
          stage: 'ATTDEF_POINT'
        }
      }
      if (s.stage === 'ATTDEF_HEIGHT') return {
        stage: 'ATTDEF_ROTATION'
      };
      if (s.stage === 'ATTDEF_ROTATION') {
        q.rotation = nav()?.ucsAngle?.() || 0;
        return commitAttdefSession(s)
      }
    }
    if (s.command === 'INSERT' && s.stage === 'INSERT_ATTR_VALUE') return setInsertValue(s, q.currentDef?.defaultValue ?? '');
    return null
  }

  function beginInsert(s, pending, explode = false) {
    const def = bs()?.get?.(pending?.name);
    if (!def) return {
      error: 'INSERT: definition not found.'
    };
    initializeReference(pending, def);
    const q = /** @type {any} */ (s.attributeCore = s.attributeCore || {});
    q.pendingReference = pending;
    q.pendingExplode = !!explode;
    q.attrQueue = [];
    for (const a of def.attributes || []) {
      if (a.constant) continue;
      const r = (pending.attributeRefs || []).find(x => x.definitionId === a.id);
      if (!r) continue;
      if (a.preset) {
        r.value = a.defaultValue;
        pending.attrs[a.tag] = r.value;
        continue
      }
      q.attrQueue.push(a)
    }
    q.attrIndex = 0;
    if (!q.attrQueue.length) return commitPendingInsert(s);
    q.currentDef = q.attrQueue[0];
    q.pendingValue = q.currentDef.defaultValue;
    S.ghost = [pending];
    return {
      stage: 'INSERT_ATTR_VALUE'
    }
  }

  function setInsertValue(s, value) {
    const q = s.attributeCore,
      a = q.currentDef,
      r = (q.pendingReference?.attributeRefs || []).find(x => x.definitionId === a.id);
    q.pendingValue = String(value ?? a.defaultValue ?? '');
    if (a.verify) return {
      stage: 'INSERT_ATTR_VERIFY'
    };
    if (r) {
      r.value = q.pendingValue;
      q.pendingReference.attrs[a.tag] = r.value
    }
    return advanceInsert(s)
  }

  function advanceInsert(s) {
    const q = s.attributeCore,
      a = q.currentDef,
      r = (q.pendingReference?.attributeRefs || []).find(x => x.definitionId === a.id);
    if (r) {
      r.value = String(q.pendingValue ?? a.defaultValue ?? '');
      q.pendingReference.attrs[a.tag] = r.value
    }
    q.attrIndex++;
    if (q.attrIndex < q.attrQueue.length) {
      q.currentDef = q.attrQueue[q.attrIndex];
      q.pendingValue = q.currentDef.defaultValue;
      return {
        stage: 'INSERT_ATTR_VALUE'
      }
    }
    return commitPendingInsert(s)
  }

  function commitPendingInsert(s) {
    const q = s.attributeCore,
      b = s.blockCore,
      r = bs()?.commitReference?.(q.pendingReference, q.pendingExplode, q.pendingExplode ? 'Insert Exploded Block' : 'Insert Attributed Block');
    S.ghost = null;
    if (!r?.ok) return {
      error: `INSERT: ${r?.error||'rejected'}`
    };
    q.pendingReference = null;
    if (b?.multiple) return {
      report: `INSERT ${b.name}: ${r.created} object(s)`,
      stage: 'INSERT_POINT'
    };
    return {
      report: `INSERT ${b?.name||''}: ${r.created} object(s)`,
      finish: true,
      message: 'INSERT complete'
    }
  }

  function previewStandalone(s, p) {
    if (s.command !== 'ATTDEF' || s.stage !== 'ATTDEF_POINT') return false;
    const q = s.attributeCore;
    S.ghost = [R.applyDefaults({
      type: 'attdef',
      tag: q.tag || 'TAG',
      prompt: q.prompt || q.tag || 'TAG',
      defaultValue: q.defaultValue || q.tag || 'TAG',
      p: pt(p),
      height: q.height,
      rotation: q.rotation,
      invisible: q.modes?.invisible
    })];
    return true
  }

  function qa() {
    normalizeGraph();
    const defs = Object.values(S.blockDefinitions?.items || {}).flatMap(d => d.attributes || []),
      did = defs.map(a => a.id),
      refs = allRefs().flatMap(b => b.attributeRefs || []),
      rid = refs.map(r => r.entityId);
    return {
      definitionIdsUnique: did.length === new Set(did).size,
      referenceIdsUnique: rid.length === new Set(rid).size,
      noConstantRefs: allRefs().every(b => {
        const d = bs()?.get?.(b.name);
        return (b.attributeRefs || []).every(r => !(d?.attributes || []).find(a => a.id === r.definitionId)?.constant)
      }),
      graphNormalized: true
    }
  }
  window.__iCAD_BLOCK_ATTRIBUTE_V01__ = {
    version: VERSION,
    isStandalone,
    validTag,
    flagText,
    normalizeDefinitionAttributes,
    normalizeGraph,
    normalizeReferences,
    definitionsFromSelection,
    hasDuplicateTags,
    initializeReference,
    worldAttribute: worldAttr,
    drawStandalone,
    drawReferenceAttributes,
    boundsStandalone,
    explodeAttributeDefinitions,
    attributeCount,
    attributeProperties,
    measureEntity,
    listLines,
    editReferenceValue,
    dxfAttdef,
    dxfAttrib,
    dxfInsert,
    initSession,
    options,
    prompt,
    usesPoint,
    acceptPoint,
    acceptText,
    invokeOption,
    endSelection,
    enter,
    beginInsert,
    previewStandalone,
    qa,
    alignment: {
      ATTDEF: 'PARTIAL',
      ATTRIB: 'PARTIAL',
      EATTEDIT: 'PARTIAL',
      MULTILINE_ATTRIBUTE: 'DEFERRED',
      ATTSYNC: 'PARTIAL',
      BATTMAN: 'PARTIAL',
      BURST: 'PARTIAL'
    }
  };
  normalizeGraph();
})();
