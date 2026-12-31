// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).

(() => {
  'use strict';
  const VERSION = 'iCAD Block Core v0.1';
  const COMMANDS = new Set(['BLOCK', 'INSERT', 'WBLOCK', 'ATTDEF', 'EATTEDIT', 'ATTSYNC', 'BATTMAN', 'BURST']);
  const svc = () => window.__iCAD_BLOCK_SERVICE_V01__ || null;
  const om = () => window.__iCAD_OBJECT_MANAGEMENT_V01__ || null;
  const nav = () => window.__iCAD_DOCUMENT_NAVIGATION_V01__ || null;
  const attr = () => window.__iCAD_BLOCK_ATTRIBUTE_V01__ || null;
  const mgmt = () => window.__iCAD_BLOCK_ATTRIBUTE_MANAGEMENT_V01__ || null;
  const clean = v => String(v ?? '').trim();
  const upper = v => clean(v).toUpperCase();
  const validName = v => {
    const n = clean(v);
    return !!n && n.length <= 255 && !/[<>\\\/:;?*|=,"]|[\x00-\x1f]/.test(n)
  };
  const num = v => {
    const n = Number(v);
    return Number.isFinite(n) ? n : null
  };

  function initSession(s) {
    if (mgmt()?.isCommand?.(s.command)) return mgmt().initSession?.(s) || s;
    s.blockCore = {
      name: '',
      base: null,
      sourceMode: 'CONVERT',
      redefine: false,
      scaleX: 1,
      scaleY: 1,
      rotation: nav()?.ucsAngle?.() || 0,
      explode: false,
      multiple: false,
      wblockScope: '',
      wblockBlock: '',
      wblockBase: {
        x: 0,
        y: 0
      },
      wblockName: 'iCAD_WBLOCK'
    };
    if (s.command === 'ATTDEF' || s.command === 'EATTEDIT') return attr()?.initSession?.(s) || s;
    s.stage = s.command === 'BLOCK' ? 'BLOCK_NAME' : s.command === 'INSERT' ? 'INSERT_NAME' : 'WBLOCK_SOURCE';
    return s
  }

  function options(s) {
    const mq = mgmt()?.options?.(s);
    if (mq?.length) return mq;
    const aq = attr()?.options?.(s);
    if (aq?.length) return aq;
    const q = s.blockCore || {};
    if (s.command === 'BLOCK') {
      if (s.stage === 'BLOCK_REDEFINE') return [{
        canonical: 'Redefine',
        shortcut: 'R',
        aliases: ['YES', 'Y'],
        transition: 'block-redefine'
      }, {
        canonical: 'Cancel',
        shortcut: 'C',
        aliases: ['NO', 'N'],
        transition: 'block-cancel'
      }];
      if (s.stage === 'BLOCK_MODE') return q.redefine ? [{
        canonical: 'Retain',
        shortcut: 'R',
        aliases: ['RETAIN'],
        transition: 'block-retain'
      }] : [{
        canonical: 'Retain',
        shortcut: 'R',
        aliases: ['RETAIN'],
        transition: 'block-retain'
      }, {
        canonical: 'Convert',
        shortcut: 'C',
        aliases: ['CONVERT'],
        transition: 'block-convert'
      }, {
        canonical: 'Delete',
        shortcut: 'D',
        aliases: ['DELETE'],
        transition: 'block-delete'
      }]
    }
    if (s.command === 'INSERT') {
      if (s.stage === 'INSERT_POINT') return [{
        canonical: 'Scale',
        shortcut: 'S',
        aliases: ['SCALE'],
        transition: 'insert-scale'
      }, {
        canonical: 'X',
        shortcut: 'X',
        aliases: ['XSCALE'],
        transition: 'insert-x'
      }, {
        canonical: 'Y',
        shortcut: 'Y',
        aliases: ['YSCALE'],
        transition: 'insert-y'
      }, {
        canonical: 'Rotate',
        shortcut: 'R',
        aliases: ['ROTATE'],
        transition: 'insert-rotate'
      }, {
        canonical: 'Explode',
        shortcut: 'E',
        aliases: ['EXPLODE'],
        transition: 'insert-explode'
      }, {
        canonical: 'Multiple',
        shortcut: 'M',
        aliases: ['MULTIPLE', 'REPEAT'],
        transition: 'insert-multiple'
      }]
    }
    if (s.command === 'WBLOCK' && s.stage === 'WBLOCK_SOURCE') return [{
      canonical: 'Entire',
      shortcut: 'E',
      aliases: ['DRAWING', 'ENTIRE'],
      transition: 'wblock-entire'
    }, {
      canonical: 'Objects',
      shortcut: 'O',
      aliases: ['OBJECTS', 'SELECTION'],
      transition: 'wblock-objects'
    }, {
      canonical: 'Block',
      shortcut: 'B',
      aliases: ['BLOCK'],
      transition: 'wblock-block'
    }];
    return []
  }

  function prompt(s) {
    const mp = mgmt()?.prompt?.(s);
    if (mp) return mp;
    const ap = attr()?.prompt?.(s);
    if (ap) return ap;
    const q = s.blockCore || {};
    const map = {
      BLOCK_NAME: {
        text: 'Enter block name:',
        inputType: 'text'
      },
      BLOCK_REDEFINE: {
        text: `Block ${q.name} exists. Redefine?`,
        inputType: 'option'
      },
      BLOCK_BASE: {
        text: 'Specify insertion base point or Enter for selection extents center:',
        inputType: 'point'
      },
      BLOCK_MODE: {
        text: 'Specify source object mode:',
        inputType: 'option'
      },
      SELECT: {
        text: s.command === 'BLOCK' ? 'Select objects for block definition:' : 'Select objects to write:',
        inputType: 'selection'
      },
      INSERT_NAME: {
        text: 'Enter block name:',
        inputType: 'text',
        defaultValue: svc()?.registry?.().current || null
      },
      INSERT_SCALE: {
        text: 'Specify uniform scale factor:',
        inputType: 'float',
        defaultValue: q.scaleX ?? 1
      },
      INSERT_SCALE_X: {
        text: 'Specify X scale factor:',
        inputType: 'float',
        defaultValue: q.scaleX ?? 1
      },
      INSERT_SCALE_Y: {
        text: 'Specify Y scale factor:',
        inputType: 'float',
        defaultValue: q.scaleY ?? q.scaleX ?? 1
      },
      INSERT_ROTATION: {
        text: 'Specify rotation angle:',
        inputType: 'angle',
        defaultValue: 0
      },
      INSERT_POINT: {
        text: 'Specify insertion point or [Scale/X/Y/Rotate/Explode/Multiple]:',
        inputType: 'point'
      },
      WBLOCK_SOURCE: {
        text: 'WBLOCK source:',
        inputType: 'option'
      },
      WBLOCK_BASE: {
        text: 'Specify WBLOCK base point:',
        inputType: 'point',
        defaultValue: '0,0'
      },
      WBLOCK_BLOCK_NAME: {
        text: 'Enter existing block name:',
        inputType: 'text'
      },
      WBLOCK_FILE_NAME: {
        text: 'Enter output drawing name (DXF):',
        inputType: 'text',
        defaultValue: q.wblockName || 'iCAD_WBLOCK'
      }
    };
    return map[s.stage] || {
      text: 'Block Core:',
      inputType: 'text'
    }
  }

  function usesPoint(s) {
    return !!mgmt()?.usesPoint?.(s) || !!attr()?.usesPoint?.(s) || ['BLOCK_BASE', 'INSERT_POINT', 'WBLOCK_BASE'].includes(s.stage)
  }

  function usesRawPoint(s) {
    return !!mgmt()?.usesRawPoint?.(s) || s.stage === 'SELECT'
  }

  function acceptPoint(s, p) {
    const mr = mgmt()?.acceptPoint?.(s, p);
    if (mr) return mr;
    const ar = attr()?.acceptPoint?.(s, p);
    if (ar) return ar;
    const q = s.blockCore;
    if (s.command === 'BLOCK' && s.stage === 'BLOCK_BASE') {
      q.base = {
        x: p.x,
        y: p.y
      };
      return {
        stage: 'BLOCK_MODE'
      }
    }
    if (s.command === 'INSERT' && s.stage === 'INSERT_POINT') {
      if (q.explode && Math.abs(Math.abs(q.scaleX) - Math.abs(q.scaleY)) > 1e-9) return {
        error: 'INSERT: Explode requires uniform scale.'
      };
      const prep = svc()?.makeReference?.(q.name, p, q.scaleX, q.scaleY, q.rotation);
      if (!prep?.ok) return {
        error: `INSERT: ${prep?.error||'rejected'}`
      };
      const def = svc()?.get?.(q.name);
      if (def?.attributes?.length) return attr()?.beginInsert?.(s, prep.reference, q.explode) || {
        error: 'INSERT: attribute service unavailable.'
      };
      const r = svc()?.commitReference?.(prep.reference, q.explode, q.explode ? 'Insert Exploded Block' : 'Insert Block');
      if (!r?.ok) return {
        error: `INSERT: ${r?.error||'rejected'}`
      };
      if (q.multiple) return {
        report: `INSERT ${q.name}: ${r.created} object(s)`,
        stage: 'INSERT_POINT'
      };
      return {
        report: `INSERT ${q.name}: ${r.created} object(s)`,
        finish: true,
        message: 'INSERT complete'
      }
    }
    if (s.command === 'WBLOCK' && s.stage === 'WBLOCK_BASE') {
      q.wblockBase = {
        x: p.x,
        y: p.y
      };
      return {
        stage: 'SELECT'
      }
    }
    return null
  }

  function acceptText(s, text) {
    const mr = mgmt()?.acceptText?.(s, text);
    if (mr) return mr;
    const ar = attr()?.acceptText?.(s, text);
    if (ar) return ar;
    const q = s.blockCore,
      n = clean(text);
    if (s.command === 'BLOCK' && s.stage === 'BLOCK_NAME') {
      if (!validName(n)) return {
        error: 'BLOCK: invalid block name.'
      };
      q.name = n;
      const d = svc()?.get?.(n);
      if (d) {
        q.name = d.name;
        q.redefine = true;
        return {
          stage: 'BLOCK_REDEFINE'
        }
      }
      return {
        stage: 'BLOCK_BASE'
      }
    }
    if (s.command === 'INSERT') {
      if (s.stage === 'INSERT_NAME') {
        const d = svc()?.get?.(n);
        if (!d) return {
          error: 'INSERT: definition not found.'
        };
        q.name = d.name;
        return {
          stage: 'INSERT_POINT'
        }
      }
      if (s.stage === 'INSERT_SCALE' || s.stage === 'INSERT_SCALE_X' || s.stage === 'INSERT_SCALE_Y') {
        const v = num(n);
        if (v === null || Math.abs(v) < 1e-12) return {
          error: `INSERT: ${s.stage==='INSERT_SCALE'?'scale':s.stage==='INSERT_SCALE_X'?'X scale':'Y scale'} must be non-zero.`
        };
        const sx = s.stage === 'INSERT_SCALE' || s.stage === 'INSERT_SCALE_X' ? v : q.scaleX,
          sy = s.stage === 'INSERT_SCALE' || s.stage === 'INSERT_SCALE_Y' ? v : q.scaleY;
        if (Math.abs(Math.abs(sx) - Math.abs(sy)) > 1e-9 && !svc()?.nonUniformSafe?.(q.name)) return {
          error: 'INSERT: non-uniform scale is not safe for this definition in current 2D scope.'
        };
        q.scaleX = sx;
        q.scaleY = sy;
        return {
          stage: 'INSERT_POINT'
        }
      }
      if (s.stage === 'INSERT_ROTATION') {
        const v = num(n);
        if (v === null) return {
          error: 'INSERT: invalid rotation angle.'
        };
        q.rotation = v * Math.PI / 180 + (nav()?.ucsAngle?.() || 0);
        return {
          stage: 'INSERT_POINT'
        }
      }
      return null
    }
    if (s.command === 'WBLOCK') {
      if (s.stage === 'WBLOCK_BLOCK_NAME') {
        const d = svc()?.get?.(n);
        if (!d) return {
          error: 'WBLOCK: definition not found.'
        };
        q.wblockBlock = d.name;
        q.wblockName = d.name;
        return {
          stage: 'WBLOCK_FILE_NAME'
        }
      }
      if (s.stage === 'WBLOCK_FILE_NAME') {
        if (!n) return {
          error: 'WBLOCK: output name is required.'
        };
        q.wblockName = n;
        const scope = q.wblockScope,
          sourceName = scope === 'BLOCK' ? q.wblockBlock : q.wblockName;
        const ok = om()?.wblock?.(scope, sourceName, q.wblockBase, q.wblockName);
        return ok ? {
          report: `WBLOCK ${scope}: ${q.wblockName}.dxf · browser-mediated DXF`,
          finish: true,
          message: 'WBLOCK complete'
        } : {
          error: 'WBLOCK: export rejected.'
        }
      }
    }
    return null
  }

  function invokeOption(s, tr) {
    const mr = mgmt()?.invokeOption?.(s, tr);
    if (mr) return mr;
    const ar = attr()?.invokeOption?.(s, tr);
    if (ar) return ar;
    const q = s.blockCore;
    if (tr === 'block-redefine') {
      q.redefine = true;
      return {
        stage: 'BLOCK_BASE'
      }
    }
    if (tr === 'block-cancel') return {
      finish: true,
      message: 'BLOCK cancelled'
    };
    if (tr === 'block-retain') {
      q.sourceMode = 'RETAIN';
      return {
        stage: 'SELECT'
      }
    }
    if (tr === 'block-convert') {
      q.sourceMode = 'CONVERT';
      return {
        stage: 'SELECT'
      }
    }
    if (tr === 'block-delete') {
      q.sourceMode = 'DELETE';
      return {
        stage: 'SELECT'
      }
    }
    if (tr === 'insert-scale') return {
      stage: 'INSERT_SCALE'
    };
    if (tr === 'insert-x') return {
      stage: 'INSERT_SCALE_X'
    };
    if (tr === 'insert-y') return {
      stage: 'INSERT_SCALE_Y'
    };
    if (tr === 'insert-rotate') return {
      stage: 'INSERT_ROTATION'
    };
    if (tr === 'insert-explode') {
      q.explode = !q.explode;
      return {
        report: `INSERT Explode ${q.explode?'On':'Off'}`,
        stage: 'INSERT_POINT'
      }
    }
    if (tr === 'insert-multiple') {
      q.multiple = !q.multiple;
      return {
        report: `INSERT Multiple ${q.multiple?'On':'Off'}`,
        stage: 'INSERT_POINT'
      }
    }
    if (tr === 'wblock-entire') {
      q.wblockScope = 'ENTIRE';
      return {
        stage: 'WBLOCK_FILE_NAME'
      }
    }
    if (tr === 'wblock-objects') {
      q.wblockScope = 'OBJECTS';
      return {
        stage: 'WBLOCK_BASE'
      }
    }
    if (tr === 'wblock-block') {
      q.wblockScope = 'BLOCK';
      return {
        stage: 'WBLOCK_BLOCK_NAME'
      }
    }
    return {
      error: 'Block option unavailable.'
    }
  }

  function endSelection(s) {
    const mr = mgmt()?.endSelection?.(s);
    if (mr) return mr;
    const ar = attr()?.endSelection?.(s);
    if (ar) return ar;
    const q = s.blockCore;
    if (s.command === 'BLOCK' && s.stage === 'SELECT') {
      const r = svc()?.createFromSelection?.(q.name, q.base, q.redefine ? 'RETAIN' : q.sourceMode, q.redefine);
      if (!r?.ok) return {
        error: `BLOCK: ${r?.error||'rejected'}`
      };
      return {
        report: `BLOCK ${r.definition.name}: ${r.redefined?'redefined':r.sourceMode}`,
        finish: true,
        message: 'BLOCK complete'
      }
    }
    if (s.command === 'WBLOCK' && s.stage === 'SELECT') {
      if (!q.wblockScope) q.wblockScope = 'OBJECTS';
      return {
        stage: 'WBLOCK_FILE_NAME'
      }
    }
    return null
  }

  function enter(s) {
    const mr = mgmt()?.enter?.(s);
    if (mr) return mr;
    const ar = attr()?.enter?.(s);
    if (ar) return ar;
    const q = s.blockCore;
    if (s.command === 'BLOCK') {
      if (s.stage === 'BLOCK_NAME') {
        const d = svc()?.registry?.(),
          name = d?.current || 'BLOCK_1';
        return acceptText(s, name)
      }
      if (s.stage === 'BLOCK_BASE') {
        q.base = null;
        return {
          stage: 'BLOCK_MODE'
        }
      }
      if (s.stage === 'BLOCK_MODE') {
        q.sourceMode = q.redefine ? 'RETAIN' : 'CONVERT';
        return {
          stage: 'SELECT'
        }
      }
      if (s.stage === 'BLOCK_REDEFINE') return {
        finish: true,
        message: 'BLOCK cancelled'
      };
      return null
    }
    if (s.command === 'INSERT') {
      if (s.stage === 'INSERT_NAME') {
        const cur = svc()?.registry?.().current;
        if (!cur) return {
          error: 'INSERT: no current block definition.'
        };
        return acceptText(s, cur)
      }
      if (s.stage === 'INSERT_SCALE') {
        q.scaleY = q.scaleX;
        return {
          stage: 'INSERT_POINT'
        }
      }
      if (s.stage === 'INSERT_SCALE_X' || s.stage === 'INSERT_SCALE_Y' || s.stage === 'INSERT_ROTATION') return {
        stage: 'INSERT_POINT'
      };
      return null
    }
    if (s.command === 'WBLOCK') {
      if (s.stage === 'WBLOCK_SOURCE') {
        q.wblockScope = 'OBJECTS';
        return {
          stage: 'WBLOCK_BASE'
        }
      }
      if (s.stage === 'WBLOCK_BASE') {
        q.wblockBase = {
          x: 0,
          y: 0
        };
        return {
          stage: 'SELECT'
        }
      }
      if (s.stage === 'WBLOCK_FILE_NAME') return acceptText(s, q.wblockName || 'iCAD_WBLOCK')
    }
    return null
  }

  function preview(s, p) {
    if (attr()?.previewStandalone?.(s, p)) return true;
    if (s.command !== 'INSERT' || s.stage !== 'INSERT_POINT') return false;
    const q = s.blockCore,
      r = svc()?.preview?.(q.name, p, q.scaleX, q.scaleY, q.rotation);
    return !!r
  }

  function cancelSession(s, reason = 'Command cancelled') {
    mgmt()?.cancelSession?.(s, reason)
  }

  function buildWblock(scope, name, base, outputName = null) {
    return om()?.wblockBuild?.(scope, name, base, outputName) || {
      ok: false,
      error: 'WBLOCK_BUILDER_UNAVAILABLE'
    }
  }
  window.__iCAD_BLOCK_CORE_V01__ = {
    version: VERSION,
    isCommand: c => COMMANDS.has(upper(c)),
    initSession,
    options,
    prompt,
    usesPoint,
    usesRawPoint,
    acceptPoint,
    acceptText,
    invokeOption,
    endSelection,
    enter,
    preview,
    cancelSession,
    buildWblock,
    alignment: {
      BLOCK: 'PARTIAL',
      INSERT: 'PARTIAL',
      WBLOCK: 'PARTIAL',
      ATTDEF: 'PARTIAL',
      ATTRIB: 'PARTIAL',
      EATTEDIT: 'PARTIAL',
      ATTSYNC: 'PARTIAL',
      BATTMAN: 'PARTIAL',
      BURST: 'PARTIAL',
      NATIVE_DWG_WBLOCK: 'DEFERRED'
    },
    scope: 'CURRENT_2D_SUPPORTED_SCOPE'
  };
})();
