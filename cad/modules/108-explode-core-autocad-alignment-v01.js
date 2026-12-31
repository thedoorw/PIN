// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  cloneObj,
  historyPrepare
} from '../platform/core/core.js';

(() => {
  'use strict';
  const VERSION = 'iCAD EXPLODE Core AutoCAD Alignment v0.1';
  const AUTODESK_BEHAVIOR_MATRIX = Object.freeze([{
      input: '2D POLYLINE / POLYGON / legacy RECT',
      result: 'LINE and ARC components on the source centerline',
      properties: 'Supported layer, color, linetype, lineweight and visibility-by-layer are preserved; polyline width/tangent data is discarded',
      status: 'ALIGNED'
    },
    {
      input: 'Associative ARRAY',
      result: 'Independent copies of the array source objects',
      properties: 'Materialized member geometry and supported common properties are retained',
      status: 'ALIGNED'
    },
    {
      input: 'BlockReference',
      result: 'One block grouping level is removed; nested blocks and polylines remain compound',
      properties: 'Insertion transform is baked; layer 0 / ByBlock inheritance resolves to effective supported properties',
      status: 'ALIGNED'
    },
    {
      input: 'Attributed BlockReference',
      result: 'Attribute values are discarded and ATTDEF objects are exposed',
      properties: 'Definition defaults and supported text/common properties remain',
      status: 'ALIGNED'
    },
    {
      input: 'Non-uniform BlockReference',
      result: 'Only definitions proven safe by the existing 2D BlockService are decomposed',
      properties: 'Capability-limited unsafe definitions remain unchanged',
      status: 'PARTIAL'
    },
    {
      input: 'HATCH / REVCLOUD / DIMENSION',
      result: 'Source remains unchanged',
      properties: 'Canonical independent component representation is not present in the current bounded architecture',
      status: 'DEFERRED'
    },
    {
      input: 'Primitive / locked / invalid reference',
      result: 'No destructive effect; valid objects in the same selection may still explode',
      properties: 'Unsupported source and identity remain unchanged',
      status: 'ALIGNED'
    }
  ]);
  const SOURCES = Object.freeze([
    'https://help.autodesk.com/view/ACD/2026/ENU/?caas=caas/documentation/ACDLT/2014/ENU/files/GUID-E98BCEF4-DED6-48A6-87EB-10FE87188083-htm.html',
    'https://help.autodesk.com/view/ACD/2027/ENU/?caas=caas/documentation/ACD/2014/ENU/files/GUID-91D100A0-36F0-463D-82AC-78592690D2DC-htm.html'
  ]);

  function run() {
    const C = window.__iCAD_COMMAND_INTERACTION_V05__,
      B = window.__iCAD_BLOCK_SERVICE_V01__,
      A = window.__iCAD_ARRAY_V01__,
      DM = window.__iCAD_DOCUMENT_MANAGER_V01__,
      cases = [];
    const add = (name, pass, details = {}) => cases.push({
      name,
      pass: !!pass,
      details
    });
    if (!C?.explode?.plan || !B || !A) {
      add('Required canonical EXPLODE authorities are available', false, {
        controller: !!C,
        blockService: !!B,
        arrayService: !!A
      });
      return report(cases)
    }
    if (C.state.active) {
      add('Feature Gate starts from idle command state', false, {
        active: C.state.session?.command
      });
      return report(cases)
    }
    const activeDoc = DM?.activeDocument || null,
      docState = activeDoc ? {
        dirty: activeDoc.dirty,
        persistenceState: activeDoc.persistenceState,
        dirtyReason: activeDoc.dirtyReason
      } : null;
    const saved = {
      history: R.historyState(),
      objects: cloneObj(S.objects),
      layers: cloneObj(S.layers),
      blockDefinitions: cloneObj(S.blockDefinitions),
      undo: S.undoStack.slice(),
      redo: S.redoStack.slice(),
      pending: S.historyPending,
      lastCreatedIndex: S.lastCreatedIndex,
      mode: S.mode,
      selection: [...S.selected]
    };
    const reset = (items = [], defs = {}) => {
      if (C.state.active) C.cancel('EXPLODE Feature Gate fixture reset');
      S.historyPending = null;
      S.objects = items.map(o => R.applyDefaults(cloneObj(o)));
      S.selected.clear();
      S.undoStack = [];
      S.redoStack = [];
      S.lastCreatedIndex = S.objects.length - 1;
      S.blockDefinitions = {
        current: Object.keys(defs)[0] || '',
        items: cloneObj(defs)
      };
      G.v300EnsureStableIds(S.objects);
      B.normalize();
      R.draw()
    };
    try {
      add('Command and X alias are reachable through the existing controller', C.commands.includes('EXPLODE') && C.aliases.X === 'EXPLODE' && C.explode.oneLevelBlock === true);
      const wide = {
          type: 'pline',
          pts: [{
            x: 0,
            y: 0
          }, {
            x: 20,
            y: 0
          }, {
            x: 20,
            y: 10
          }],
          closed: false,
          plineWidth: 8,
          hasWidthProfile: true,
          color: '#123456',
          linetype: 'DASHED',
          lw: .5,
          layer: '0'
        },
        pp = C.explode.plan(wide);
      add('2D polyline decomposes to deterministic centerline components', pp.ok && pp.parts.length === 2 && pp.parts.every(o => o.type === 'line') && JSON.stringify(pp) === JSON.stringify(C.explode.plan(wide)), {
        types: pp.parts?.map(o => o.type)
      });
      add('Polyline width is discarded while supported common properties survive', pp.ok && pp.parts.every(o => o.plineWidth === undefined && o.hasWidthProfile === undefined && o.color === '#123456' && o.linetype === 'DASHED' && o.lw === .5 && o.layer === '0'));
      const arcPline = {
          ...wide,
          pts: [{
            x: 0,
            y: 0
          }, {
            x: 10,
            y: 10
          }, {
            x: 20,
            y: 0
          }],
          plineSegments: [{
            kind: 'ARC',
            a: {
              x: 0,
              y: 0
            },
            m: {
              x: 10,
              y: 10
            },
            b: {
              x: 20,
              y: 0
            },
            startWidth: 4,
            endWidth: 6
          }]
        },
        ap = C.explode.plan(arcPline);
      add('Polyline ARC segment remains a canonical ARC and loses width data', ap.ok && ap.parts.length === 1 && ap.parts[0].type === 'arc' && ap.parts[0].startWidth === undefined && ap.parts[0].endWidth === undefined);
      const pg = C.explode.plan({
          type: 'polygon',
          pts: [{
            x: 0,
            y: 0
          }, {
            x: 10,
            y: 0
          }, {
            x: 5,
            y: 8
          }],
          closed: true,
          color: '#FFFFFF',
          layer: '0'
        }),
        rc = C.explode.plan({
          type: 'rect',
          a: {
            x: 0,
            y: 0
          },
          b: {
            x: 12,
            y: 7
          },
          layer: '0'
        });
      add('Closed polygon and legacy rectangle expose every edge', pg.ok && pg.parts.length === 3 && rc.ok && rc.parts.length === 4);
      const arr = A.create('RECT', [R.applyDefaults({
          type: 'line',
          a: {
            x: 0,
            y: 0
          },
          b: {
            x: 5,
            y: 0
          },
          layer: '0'
        })], {
          x: 0,
          y: 0
        }, {
          rows: 2,
          columns: 3,
          rowSpacing: 10,
          columnSpacing: 20
        }, true),
        ar = C.explode.plan(arr);
      add('Associative array explodes to independent deterministic copies', ar.ok && ar.parts.length === 6 && ar.parts.every(o => o.type === 'line' && !o.arrayParentId && !o.arrayMemberKey), {
        count: ar.parts?.length
      });

      S.layers = {
        current: 'QA',
        items: {
          '0': {
            name: '0',
            color: '#FFFFFF',
            linetype: 'CONTINUOUS',
            lineweight: 1,
            on: true,
            visible: true,
            frozen: false,
            locked: false,
            plottable: true
          },
          QA: {
            name: 'QA',
            color: '#33AA77',
            linetype: 'CENTER',
            lineweight: .7,
            on: true,
            visible: true,
            frozen: false,
            locked: false,
            plottable: true
          }
        }
      };
      const defs = {
        INNER: {
          name: 'INNER',
          base: {
            x: 0,
            y: 0
          },
          objects: [{
            type: 'circle',
            c: {
              x: 0,
              y: 0
            },
            r: 2,
            layer: '0',
            color: 'BYBLOCK',
            linetype: 'BYBLOCK',
            lw: 'BYBLOCK'
          }],
          attributes: []
        },
        OUTER: {
          name: 'OUTER',
          base: {
            x: 0,
            y: 0
          },
          objects: [{
            type: 'line',
            a: {
              x: 0,
              y: 0
            },
            b: {
              x: 10,
              y: 0
            },
            layer: '0',
            color: 'BYBLOCK',
            linetype: 'BYBLOCK',
            lw: 'BYBLOCK'
          }, {
            type: 'block',
            name: 'INNER',
            p: {
              x: 5,
              y: 5
            },
            scale: 1,
            scaleY: 1,
            rotation: 0,
            layer: '0',
            color: 'BYBLOCK',
            linetype: 'BYBLOCK',
            lw: 'BYBLOCK'
          }],
          attributes: [{
            id: 'AD_QA_CODE',
            tag: 'CODE',
            prompt: 'Code',
            defaultValue: 'DEFAULT',
            position: {
              x: 1,
              y: 2
            },
            height: 2
          }]
        }
      };
      reset([], defs);
      const mk = B.makeReference('OUTER', {
          x: 100,
          y: 50
        }, 2, 2, Math.PI / 2, {
          layer: 'QA',
          color: '#AA5500',
          linetype: 'DASHED',
          lw: .5
        }),
        ref = mk.reference;
      if (ref?.attributeRefs?.[0]) {
        ref.attributeRefs[0].value = 'LIVE';
        ref.attrs.CODE = 'LIVE'
      }
      const bp = C.explode.plan(ref),
        line = bp.parts?.find(o => o.type === 'line'),
        nested = bp.parts?.find(o => o.type === 'block'),
        att = bp.parts?.find(o => o.type === 'attdef');
      add('Block EXPLODE removes one grouping level and preserves nested compounds', bp.ok && bp.parts.length === 3 && !!line && !!nested && nested.name === 'INNER' && !!att, {
        types: bp.parts?.map(o => o.type)
      });
      add('Block insertion scale and rotation are baked into child geometry', !!line && Math.abs(line.a.x - 100) < 1e-8 && Math.abs(line.a.y - 50) < 1e-8 && Math.abs(line.b.x - 100) < 1e-8 && Math.abs(line.b.y - 70) < 1e-8, {
        a: line?.a,
        b: line?.b
      });
      add('Layer 0 and ByBlock properties resolve through the source reference', !!line && line.layer === 'QA' && line.color === '#AA5500' && line.linetype === 'DASHED' && line.lw === .5, {
        layer: line?.layer,
        color: line?.color,
        linetype: line?.linetype,
        lw: line?.lw
      });
      add('Attributed block discards instance value and exposes ATTDEF default', !!att && att.defaultValue === 'DEFAULT' && !bp.parts.some(o => o.text === 'LIVE' || o.value === 'LIVE'), {
        defaultValue: att?.defaultValue
      });
      const unsafe = {
          ...ref,
          scale: 2,
          scaleY: 3
        },
        nu = C.explode.plan(unsafe),
        missing = C.explode.plan({
          ...ref,
          name: 'MISSING'
        });
      add('Unsafe non-uniform and missing-definition blocks fail closed', !nu.ok && !missing.ok && /unchanged|unsupported/i.test(nu.error) && /unchanged|unavailable/i.test(missing.error), {
        nonUniform: nu.error,
        missing: missing.error
      });
      reset([], {
        SAFE: {
          name: 'SAFE',
          base: {
            x: 0,
            y: 0
          },
          objects: [{
            type: 'line',
            a: {
              x: 1,
              y: 2
            },
            b: {
              x: 3,
              y: 4
            },
            layer: '0'
          }],
          attributes: []
        }
      });
      const safeRef = {
          type: 'block',
          name: 'SAFE',
          p: {
            x: 10,
            y: 20
          },
          scale: 2,
          scaleY: 3,
          rotation: 0,
          layer: '0',
          color: 'BYLAYER',
          linetype: 'BYLAYER',
          lw: 'BYLAYER'
        },
        safe = C.explode.plan(safeRef);
      add('Proven-safe non-uniform 2D line block remains supported', safe.ok && safe.parts.length === 1 && safe.parts[0].a.x === 12 && safe.parts[0].a.y === 26 && safe.parts[0].b.x === 16 && safe.parts[0].b.y === 32, {
        part: safe.parts?.[0]
      });

      const source = R.applyDefaults({
          type: 'pline',
          pts: [{
            x: 0,
            y: 0
          }, {
            x: 10,
            y: 0
          }, {
            x: 10,
            y: 10
          }],
          closed: false,
          color: '#4488CC',
          linetype: 'CENTER',
          lw: .4,
          layer: '0'
        }),
        primitive = R.applyDefaults({
          type: 'line',
          a: {
            x: 30,
            y: 0
          },
          b: {
            x: 40,
            y: 0
          },
          color: '#FFFFFF',
          layer: '0'
        });
      reset([source, primitive]);
      const beforeCount = S.objects.length,
        dirtyBefore = DM?.activeDocument?.dirty;
      S.selected = new Set([0, 1]);
      C.start('EXPLODE', 'feature-gate');
      const preOperation = R.historyState(),
        sourceSnapshot = cloneObj(preOperation.objects[0]),
        sourceId = sourceSnapshot.entityId,
        primitiveId = preOperation.objects[1].entityId;
      C.enter();
      const after = cloneObj(S.objects),
        resultIds = after.filter(o => o.entityId !== primitiveId).map(o => o.entityId),
        afterSignature = JSON.stringify(after);
      add('Mixed selection explodes valid source and leaves primitive unchanged', S.objects.length === 3 && S.objects.filter(o => o.type === 'line').length === 3 && S.objects.some(o => o.entityId === primitiveId) && !S.objects.some(o => o.entityId === sourceId), {
        beforeCount,
        afterCount: S.objects.length
      });
      add('Successful EXPLODE is exactly one Undo unit', S.undoStack.length === 1 && S.redoStack.length === 0, {
        undoDepth: S.undoStack.length
      });
      add('Result selection contains only newly created components', S.selected.size === 2 && [...S.selected].every(i => S.objects[i]?.entityId !== primitiveId), {
        selected: [...S.selected]
      });
      add('Result Stable-IDs are unique, fresh, and collision-free', resultIds.length === 2 && new Set(S.objects.map(o => o.entityId)).size === S.objects.length && !resultIds.includes(sourceId) && !resultIds.includes(primitiveId), {
        sourceId,
        primitiveId,
        resultIds
      });
      add('History commit routes EXPLODE through the existing Dirty authority', DM?.activeDocument ? DM.activeDocument.dirty === true : dirtyBefore === undefined, {
        before: dirtyBefore,
        after: DM?.activeDocument?.dirty,
        document: DM?.activeDocument?.id || null
      });
      const canonical = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
      R.cadUndo();
      const restoredSource = S.objects.find(o => o.entityId === sourceId),
        canonicalMatch = canonical(restoredSource) === canonical(sourceSnapshot);
      add('Undo restores the exact source once and removes all results', S.objects.length === 2 && S.objects.filter(o => o.entityId === sourceId).length === 1 && canonicalMatch && !S.objects.some(o => resultIds.includes(o.entityId)), {
        sourceRestored: !!restoredSource,
        sourceCount: S.objects.filter(o => o.entityId === sourceId).length,
        resultCount: S.objects.filter(o => resultIds.includes(o.entityId)).length,
        canonicalMatch,
        ...(!canonicalMatch ? {
          expected: sourceSnapshot,
          actual: restoredSource
        } : {})
      });
      R.cadRedo();
      add('Redo restores identical geometry and the same Stable-IDs', JSON.stringify(S.objects) === afterSignature && resultIds.every(id => S.objects.some(o => o.entityId === id)));
      const payload = JSON.stringify(R.drawingPayload()),
        payloadIds = S.objects.map(o => o.entityId),
        dxf = R.v300DxfExportString();
      R.loadDraftJSONText(payload);
      add('Save and reload preserve exploded results without source resurrection', !S.objects.some(o => o.entityId === sourceId || o.type === 'pline') && payloadIds.length === S.objects.length && payloadIds.every(id => S.objects.some(o => o.entityId === id)), {
        ids: payloadIds.length
      });
      add('DXF output contains exploded LINE entities and no source INSERT/LWPOLYLINE', /\nLINE\n/.test(dxf) && !/\nINSERT\n/.test(dxf) && !/\nLWPOLYLINE\n/.test(dxf));

      reset([R.applyDefaults({
        type: 'line',
        a: {
          x: 0,
          y: 0
        },
        b: {
          x: 5,
          y: 0
        },
        layer: '0'
      })]);
      const unsupportedBefore = JSON.stringify(S.objects);
      S.selected = new Set([0]);
      C.start('X', 'feature-gate');
      C.enter();
      add('Unsupported-only selection is a non-destructive no-op', C.state.active && JSON.stringify(S.objects) === unsupportedBefore && S.undoStack.length === 0);
      C.cancel('expected unsupported no-op');
      reset([R.applyDefaults({
        type: 'pline',
        pts: [{
          x: 0,
          y: 0
        }, {
          x: 5,
          y: 0
        }],
        locked: true,
        layer: '0'
      })]);
      const lockedBefore = JSON.stringify(S.objects);
      S.selected = new Set([0]);
      C.start('EXPLODE', 'feature-gate');
      C.enter();
      add('Locked source remains intact with no history mutation', C.state.active && JSON.stringify(S.objects) === lockedBefore && S.undoStack.length === 0);
      C.cancel('expected locked no-op');
      reset([R.applyDefaults({
        type: 'pline',
        pts: [{
          x: 0,
          y: 0
        }, {
          x: 5,
          y: 0
        }],
        layer: '0'
      })]);
      const escBefore = JSON.stringify(S.objects);
      S.selected = new Set([0]);
      C.start('EXPLODE', 'feature-gate');
      C.cancel('Esc');
      add('Esc leaves geometry and history unchanged', JSON.stringify(S.objects) === escBefore && S.undoStack.length === 0 && !C.state.active);
      const deferred = ['hatch', 'revcloud', 'dimension'].map(type => C.explode.plan({
        type,
        layer: '0'
      }));
      add('Capability-limited compound families are explicitly deferred and non-destructive', deferred.every(x => !x.ok && /DEFERRED|outside/i.test(x.error)), {
        errors: deferred.map(x => x.error)
      });
      const core = window.__iCAD_CORE_V1__,
        cq = core?.command?.list?.() || [];
      add('Architecture remains on the single existing controller and protected authorities', cq.filter(x => x.name === 'command-interaction-v01').length === 1 && !!window.__iCAD_SELECTION_CORE__ && !!window.__iCAD_BLOCK_SERVICE_V01__ && typeof G.v300EnsureStableIds === 'function' && typeof historyPrepare === 'function' && typeof R.drawingPayload === 'function', {
        commandController: cq.filter(x => x.name === 'command-interaction-v01').length
      });
      add('Master Grid and Geometry Brain remain frozen', C.qa().masterGridTouched === false && window.__iCAD_OBJECT_MANAGEMENT_V01__?.masterGridDelta === 0 && window.__iCAD_OBJECT_MANAGEMENT_V01__?.geometryBrainDelta === 0);
    } catch (e) {
      add('EXPLODE Feature Gate exception', false, {
        message: e.message,
        stack: e.stack
      })
    } finally {
      try {
        if (C.state.active) C.cancel('EXPLODE Feature Gate restore')
      } catch (_) {
        /* 合理忽略：暫態清理，失敗不影響圖面 */
      }
      S.historyPending = null;
      S.objects = cloneObj(saved.objects);
      S.layers = cloneObj(saved.layers);
      S.blockDefinitions = cloneObj(saved.blockDefinitions);
      B?.normalize?.();
      R.restoreHistoryState(saved.history);
      S.undoStack = saved.undo;
      S.redoStack = saved.redo;
      S.historyPending = saved.pending;
      S.lastCreatedIndex = saved.lastCreatedIndex;
      S.selected = new Set(saved.selection.filter(i => i >= 0 && i < S.objects.length));
      try {
        R.setMode(saved.mode)
      } catch (_) {
        window.__iCAD_ERROR_CHANNEL_V1__?.report('108-explode-core-autocad-alignment-v01:75', _)
      }
      if (activeDoc && docState) {
        activeDoc.dirty = docState.dirty;
        activeDoc.persistenceState = docState.persistenceState;
        activeDoc.dirtyReason = docState.dirtyReason;
        DM?.refreshUi?.()
      }
      R.draw();
    }
    return report(cases)
  }

  function report(cases) {
    const failed = cases.filter(x => !x.pass);
    const out = {
      version: VERSION,
      gate: 'EXPLODE_FEATURE_GATE',
      status: failed.length ? 'FAIL' : 'PASS',
      passed: cases.length - failed.length,
      total: cases.length,
      failed: failed.map(x => x.name),
      cases,
      autodeskBehaviorMatrix: AUTODESK_BEHAVIOR_MATRIX,
      autodeskSources: SOURCES,
      alignment: 'CURRENT_2D_SUPPORTED_SCOPE',
      masterGridDelta: 0,
      geometryBrainDelta: 0,
      timestamp: new Date().toISOString()
    };
    window.__iCAD_EXPLODE_LAST_REPORT__ = out;
    return out
  }
  window.__iCAD_EXPLODE_CORE_V01__ = {
    version: VERSION,
    run,
    behaviorMatrix: AUTODESK_BEHAVIOR_MATRIX,
    sources: SOURCES,
    alignment: {
      PLINE: 'ALIGNED',
      POLYGON: 'ALIGNED',
      RECT: 'ALIGNED',
      ARRAY: 'ALIGNED',
      BLOCK_REFERENCE: 'ALIGNED',
      ATTRIBUTED_BLOCK: 'ALIGNED',
      NON_UNIFORM_BLOCK: 'PARTIAL',
      HATCH: 'DEFERRED',
      REVCLOUD: 'DEFERRED',
      DIMENSION: 'DEFERRED'
    },
    masterGridDelta: 0,
    geometryBrainDelta: 0
  };
})();
