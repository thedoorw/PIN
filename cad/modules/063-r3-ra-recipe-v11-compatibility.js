// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  log
} from '../platform/core/core.js';

(() => {
  'use strict';
  const R3 = 'iCAD 3.2 R3 RA Recipe v1.1 Compatibility';

  function r3Fixture() {
    return {
      kind: 'icad-auto-drawing-recipe',
      schemaVersion: '1.1',
      recipeId: 'RA08-R3-E2E',
      revision: 1,
      producer: {
        name: 'Recipe Authoring Workbench',
        version: 'RA0.8'
      },
      document: {
        id: 'RA08-R3-E2E',
        name: 'RA0.8 R3 E2E',
        units: 'px',
        coordinateSpace: 'absolute',
        width: 320,
        height: 240,
        origin: {
          x: 0,
          y: 0
        },
        background: '#ffffff'
      },
      layers: [{
        id: 'GEOMETRY',
        name: 'Native Semantic Geometry',
        visible: true,
        locked: false
      }],
      objects: [{
          id: 'line-main',
          type: 'line',
          layer: 'GEOMETRY',
          start: {
            x: 10,
            y: 20
          },
          end: {
            x: 110,
            y: 20
          }
        },
        {
          id: 'arc-main',
          type: 'arc',
          layer: 'GEOMETRY',
          center: {
            x: 160,
            y: 90
          },
          radius: 30,
          startAngleDeg: 0,
          endAngleDeg: 180,
          sweepDeg: 180,
          clockwiseScreen: true
        },
        {
          id: 'spline-main',
          type: 'spline',
          layer: 'GEOMETRY',
          p0: {
            x: 20,
            y: 170
          },
          p1: {
            x: 70,
            y: 130
          },
          p2: {
            x: 120,
            y: 210
          },
          p3: {
            x: 170,
            y: 170
          }
        },
        {
          id: 'rect-main',
          type: 'rectangle',
          layer: 'GEOMETRY',
          x: 220,
          y: 30,
          width: 60,
          height: 45
        }
      ]
    };
  }

  function r3Close(a, b, tol = 1e-7) {
    return Math.abs(Number(a) - Number(b)) <= tol
  }

  function r3MetricTypeCount(pre, type) {
    return pre?.metrics?.typeCounts?.[type] ?? pre?.normalized?.objects?.filter(o => o?.type === type).length ?? 0
  }
  async function r3RunQa() {
    const snap = G.icadAdSnapshot(),
      rows = [],
      add = (name, pass, detail = {}) => rows.push({
        name,
        pass: !!pass,
        detail
      }),
      recipe = r3Fixture();
    try {
      S.objects = [];
      S.selected.clear();
      S.undoStack = [];
      S.redoStack = [];
      S.historyPending = null;
      const pre = G.iCADAutoDrawingSDK.preflight(recipe);
      add('RA0.8 Recipe v1.1 preflight', pre.ok && pre.metrics.objects === 4 && r3MetricTypeCount(pre, 'spline') === 1, {
        ...pre.metrics,
        typeCounts: pre.metrics.typeCounts || {
          spline: r3MetricTypeCount(pre, 'spline')
        }
      });
      const imp = G.iCADAutoDrawingSDK.importRecipe(recipe, {
        mode: 'REPLACE',
        zoom: false
      });
      const spline = S.objects.find(o => o.sourceRecipeId === 'spline-main'),
        arc = S.objects.find(o => o.sourceRecipeId === 'arc-main');
      add('Native SPLINE import', imp.status === 'OK' && spline?.type === 'spline' && spline.pts?.length === 4, {
        status: imp.status,
        type: spline?.type,
        points: spline?.pts?.length
      });
      add('Unified ARC degree import', arc?.type === 'arc' && r3Close(arc.a.x, 190) && r3Close(arc.a.y, 90) && r3Close(arc.m.x, 160) && r3Close(arc.m.y, 120) && r3Close(arc.b.x, 130) && r3Close(arc.b.y, 90), arc);
      const exported = G.iCADAutoDrawingSDK.exportDocument(recipe.document.id),
        es = exported.objects.find(o => o.id === 'spline-main'),
        ea = exported.objects.find(o => o.id === 'arc-main');
      add('SPLINE native export', es?.type === 'spline' && es.points?.length === 4, es);
      add('ARC unified degree export', ea?.angleUnit === 'deg' && ea.clockwiseScreen === true && r3Close(ea.startAngleDeg, 0) && r3Close(ea.endAngleDeg, 180) && r3Close(ea.sweepDeg, 180), ea);
      const payload = JSON.stringify(R.drawingPayload()),
        before = S.objects.map(o => ({
          id: o.sourceRecipeId,
          type: o.type,
          points: o.pts?.length || 0
        }));
      R.loadDraftJSONText(payload);
      const after = S.objects.map(o => ({
        id: o.sourceRecipeId,
        type: o.type,
        points: o.pts?.length || 0
      }));
      add('SAVE OPEN native state', JSON.stringify(before) === JSON.stringify(after), {
        before,
        after
      });
      const roundtripRecipe = G.icadAdClone(exported);
      roundtripRecipe.recipeId = recipe.recipeId;
      roundtripRecipe.producer = G.icadAdClone(recipe.producer);
      roundtripRecipe.document.id = recipe.document.id;
      const second = G.iCADAutoDrawingSDK.importRecipe(roundtripRecipe, {
          mode: 'REPLACE',
          zoom: false
        }),
        s2 = S.objects.find(o => o.sourceRecipeId === 'spline-main'),
        a2 = S.objects.find(o => o.sourceRecipeId === 'arc-main');
      add('Export reimport round-trip', second.status === 'OK' && S.objects.length === 4 && s2?.type === 'spline' && s2.pts?.length === 4 && a2?.type === 'arc', {
        status: second.status,
        objects: S.objects.length
      });
      R.cadUndo();
      const undoOk = S.objects.length === 4;
      R.cadRedo();
      const redoOk = S.objects.some(o => o.sourceRecipeId === 'spline-main');
      add('Single transaction Undo Redo', undoOk && redoOk, {
        undoOk,
        redoOk
      });
      const caps = G.iCADAutoDrawingSDK.capabilities;
      add('SDK capability contract', G.iCADAutoDrawingSDK.version === '1.3.0' && G.iCADAutoDrawingSDK.schemaVersion === '1.2' && caps.nativeSpline === true && caps.arcAngleContract?.unit === 'deg', caps);
    } catch (error) {
      add('Unhandled R3 exception', false, {
        message: error.message,
        stack: error.stack
      })
    } finally {
      G.icadAdRestore(snap)
    }
    const report = {
      app: 'iCAD',
      version: '3.2 R3',
      module: 'RA Recipe v1.1 Compatibility',
      status: rows.every(row => row.pass) ? 'PASS' : 'FAIL',
      passed: rows.filter(row => row.pass).length,
      total: rows.length,
      results: rows,
      timestamp: G.icadAdNow()
    };
    window.__iCAD_R3_RA_RECIPE_V11_LAST_QA__ = report;
    return report;
  }

  function r3ShowReport(report) {
    let pre = document.getElementById('icad-r3-ra11-report');
    if (!pre) {
      pre = document.createElement('pre');
      pre.id = 'icad-r3-ra11-report';
      pre.style.cssText = 'position:fixed;z-index:2147483647;inset:8px;background:#111;color:#9f9;padding:12px;overflow:auto;white-space:pre-wrap';
      document.body.appendChild(pre)
    }
    pre.textContent = JSON.stringify(report, null, 2);
  }
  G.iCADAutoDrawingSDK.runR3CompatibilityRegression = r3RunQa;
  window.__iCAD_R3_RA_RECIPE_V11__ = {
    version: R3,
    fixture: r3Fixture,
    run: r3RunQa,
    show: r3ShowReport
  };
  const title = document.querySelector('.doc-title');
  if (title) title.textContent = 'iCAD 3.2　F1｜UI17｜R2 Raster Reference｜R3 RA Recipe v1.1';
  const badge = document.querySelector('.badge');
  if (badge) badge.textContent = '3.2: R3 RA1.1';
  document.title = 'iCAD 3.2 R3 | RA Recipe v1.1 Compatibility';
  log(R3 + ' ready · native SPLINE · ARC degree contract · deterministic export/reimport');
  if (new URLSearchParams(location.search).get('r3qa') === '1') setTimeout(async () => r3ShowReport(await r3RunQa()), 900);
})();
