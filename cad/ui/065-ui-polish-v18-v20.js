// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __iCADCommandTooltip,
  clearSnapMagnet,
  cloneObj,
  dist,
  draftingAppSettings,
  gripInteractionConfig,
  leftDraw,
  leftModify,
  log,
  mouse,
  note,
  pick,
  rankSnapCandidates,
  resolveSnapMagnet,
  rightA,
  rightB,
  scr,
  snapMagnetConfig,
  snapMagnetState,
  snaplabel,
  snapmark,
  wrap
} from '../platform/core/core.js';
/* iCAD ui-polish bundle: 065-ui-polish-v18 … 069-ui-polish-v20 concatenated in original load order.
   Each layer below keeps its banner; edit here, not in the retired per-version files.
   2026-12-30 convergence: v18/v19 .doc-title/.badge/document.title assignments removed
   (overwritten by v20 final state below); icon registry definitions untouched. */

/* ===== ui/065-ui-polish-v18.js ===== */

(() => {
  'use strict';
  const UI18 = 'iCAD 3.2 R3 UI Polish v18';
  const HINT_KEY18 = 'icad.uiHints.v18';
  const defaults18 = {
    commandPrompt: false,
    snapText: true,
    referenceHighlight: false,
    localSnapGuide: true
  };
  let saved18 = {};
  try {
    saved18 = JSON.parse(localStorage.getItem(HINT_KEY18) || '{}') || {}
  } catch (e) {
    /* 合理忽略：可選設定/中繼資料解析，失敗用預設值 */
  }
  const hints18 = Object.assign({}, defaults18, saved18);

  function saveHints18() {
    try {
      localStorage.setItem(HINT_KEY18, JSON.stringify(hints18))
    } catch (e) {
      /* 合理忽略：提示狀態儲存，失敗僅遺失提示偏好 */
    }
  }

  /* Keep numeric Dynamic Input available; hide only floating command prose by default. */
  const updateDynBase18 = typeof R.v31UpdateDyn === 'function' ? R.v31UpdateDyn : null;
  if (updateDynBase18) {
    R.v31UpdateDyn = function () {
      if (!hints18.commandPrompt) {
        if (typeof G.v31Dyn !== 'undefined' && G.v31Dyn) G.v31Dyn.style.display = 'none';
        if (note) note.style.display = 'none';
        return;
      }
      if (note) note.style.display = 'block';
      return updateDynBase18();
    };
  }
  if (typeof G.v31Dyn !== 'undefined' && G.v31Dyn) G.v31Dyn.style.display = 'none';
  if (note) note.style.display = hints18.commandPrompt ? 'block' : 'none';
  if (typeof G.v313State !== 'undefined' && G.v313State) G.v313State.dynamicInput = true;

  /* A short local reference segment is retained for trial; full target-object hover is suppressed during point acquisition. */
  let snapguide18 = document.getElementById('snapguideV18');
  if (!snapguide18) {
    snapguide18 = document.createElement('div');
    snapguide18.id = 'snapguideV18';
    snapguide18.className = 'snapguide-v18';
    wrap.appendChild(snapguide18)
  }

  function segments18() {
    const out = [],
      add = (a, b) => {
        if (a && b) out.push({
          a,
          b
        })
      };
    for (const o of S.objects) {
      if (typeof R.isObjectVisible === 'function' && !R.isObjectVisible(o)) continue;
      if (o.type === 'line' || o.type === 'xline') add(o.a, o.b);
      else if (o.type === 'pline' || o.type === 'polygon' || o.type === 'spline' || o.type === 'revision' || o.type === 'sketch' || o.type === 'boundary' || o.type === 'region') {
        for (let i = 1; i < (o.pts || []).length; i++) add(o.pts[i - 1], o.pts[i]);
        if ((o.type === 'polygon' || o.closed) && (o.pts || []).length > 2) add(o.pts[o.pts.length - 1], o.pts[0]);
      } else if (o.type === 'rect' || o.type === 'table') {
        const pts = [o.a, {
          x: o.b.x,
          y: o.a.y
        }, o.b, {
          x: o.a.x,
          y: o.b.y
        }, o.a];
        for (let i = 1; i < pts.length; i++) add(pts[i - 1], pts[i]);
      }
    }
    return out
  }

  function nearestSegment18(p) {
    let best = null,
      bd = Infinity;
    for (const sg of segments18()) {
      const dx = sg.b.x - sg.a.x,
        dy = sg.b.y - sg.a.y,
        l2 = dx * dx + dy * dy;
      if (!l2) continue;
      let t = ((p.x - sg.a.x) * dx + (p.y - sg.a.y) * dy) / l2;
      t = Math.max(0, Math.min(1, t));
      const q = {
          x: sg.a.x + t * dx,
          y: sg.a.y + t * dy
        },
        d = dist(p, q);
      if (d < bd) {
        bd = d;
        best = sg
      }
    }
    return best
  }

  function hideGuide18() {
    snapguide18.style.display = 'none'
  }

  function showPerpGuide18(worldPoint, screenPoint) {
    if (!hints18.localSnapGuide) {
      hideGuide18();
      return
    }
    const sg = nearestSegment18(worldPoint);
    if (!sg) {
      hideGuide18();
      return
    }
    const a = scr(sg.a),
      b = scr(sg.b),
      ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    snapguide18.style.left = screenPoint.x + 'px';
    snapguide18.style.top = screenPoint.y + 'px';
    snapguide18.style.transform = `translate(-50%,-50%) rotate(${ang}deg)`;
    snapguide18.style.display = 'block';
  }
  const cursorBase18 = R.cursor;
  R.cursor = function (e) {
    const g = cursorBase18(e),
      type = String(snaplabel?.textContent || S.draftingTransient?.lastResolved?.info?.type || '').toUpperCase(),
      bits = Number(draftingAppSettings?.autosnapBits ?? 63);
    if (snaplabel) snaplabel.style.display = hints18.snapText && (bits & 2) && S.draftingTransient?.lastResolved?.info ? 'block' : 'none';
    if (snapmark && snapmark.style.display !== 'none') {
      if (type === 'PERP') {
        snapmark.className = 'snapmark perp dp-perp';
        snapmark.textContent = '';
        snapmark.style.display = (bits & 1) ? 'block' : 'none';
        if (bits & 1) showPerpGuide18(g, {
          x: parseFloat(snapmark.style.left) || mouse.x,
          y: parseFloat(snapmark.style.top) || mouse.y
        });
        else hideGuide18();
      } else {
        snapmark.textContent = '';
        snapmark.classList.remove('perp', 'dp-perp');
        if (!(bits & 1)) snapmark.style.display = 'none';
        hideGuide18();
      }
    } else hideGuide18();
    return g
  };
  const hideOverlayBase18 = typeof R.v312HidePointOverlay === 'function' ? R.v312HidePointOverlay : null;
  if (hideOverlayBase18) {
    R.v312HidePointOverlay = function (reason = 'clear', clearTracking = true) {
      hideGuide18();
      return hideOverlayBase18(reason, clearTracking)
    }
  }
  wrap.addEventListener('mouseleave', hideGuide18);

  /* UI19: Right-title Fullscreen / Clean Screen control and Ctrl+0 behavior removed by user decision. */

  function setHint18(key, value) {
    if (!(key in hints18)) return false;
    hints18[key] = !!value;
    saveHints18();
    if (key === 'commandPrompt') R.v31UpdateDyn?.();
    if (key === 'snapText' && !value && snaplabel) snaplabel.style.display = 'none';
    if (key === 'localSnapGuide' && !value) hideGuide18();
    return true
  }
  window.__iCAD_AUTOSNAP_MAGNET_V01__ = {
    version: '0.1',
    config: snapMagnetConfig,
    gripConfig: gripInteractionConfig,
    state: () => ({
      raw: cloneObj(snapMagnetState.raw),
      effective: cloneObj(snapMagnetState.effective),
      locked: snapMagnetState.locked ? {
        ...snapMagnetState.locked
      } : null,
      candidateCount: snapMagnetState.candidates.length,
      reason: snapMagnetState.lastReason,
      gripHover: S.modelGripHover ? cloneObj(S.modelGripHover) : null,
      gripActive: !!S.v31GripSession
    }),
    clear: reason => clearSnapMagnet(reason || 'qa-clear'),
    candidates: p => R.snapCandidateProvider(p),
    rank: p => rankSnapCandidates(R.snapCandidateProvider(p)),
    resolve: p => resolveSnapMagnet(p)
  };
  window.__iCAD_UI_POLISH_V18__ = {
    version: UI18,
    hints: hints18,
    setHint: setHint18,
    state: () => ({
      cleanScreen: false,
      commandPrompt: hints18.commandPrompt,
      snapText: hints18.snapText,
      referenceHighlight: hints18.referenceHighlight,
      localSnapGuide: hints18.localSnapGuide,
      perpMarker: snapmark?.classList.contains('perp') || false,
      localGuide: snapguide18.style.display
    })
  };
  R.v31UpdateDyn?.();
  log(UI18 + ' ready · PERP symbol only · prompt text defaults off');
})();

/* ===== ui/067-ui-polish-v19.js ===== */

(() => {
  'use strict';
  const UI19 = 'iCAD 3.2 R3 UI Polish v19 — Overview v1.4 Icons';
  /* Icon spec batch 1 (2026-12-30): duplicate gradient defs removed (48 of 49); the single shared def lives in the brand logo svg (index.html, re-rendered by ui/031 solidHome) and GRADIENT is its sole url(#icadGradIc) consumer. A hidden-svg shared def shifted gradient AA by 2px in interaction screenshots; the logo-hosted def is pixel-identical. Class icons use currentColor + --icon-main/--icon-accent/--icon-snap (064 css). */
  const CMD_ICONS = {
    "LINE": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5 19L19 5\" /><circle class=\"a\" cx=\"5\" cy=\"19\" r=\"1.1\" /><circle class=\"a\" cx=\"19\" cy=\"5\" r=\"1.1\" /></svg>",
    "XLINE": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5 19L19 5\" /><path class=\"d\" d=\"M2 22L22 2\" /></svg>",
    "PLINE": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M4.5 17.5h7\" />\n  <path class=\"i\" d=\"M13 17.5c4.7 0 7.5-2.6 7.5-6.4 0-2.6-1.3-4.3-3.6-5.2\" />\n  <rect x=\"3\" y=\"16\" width=\"3\" height=\"3\" class=\"af\" />\n  <rect x=\"10.8\" y=\"16\" width=\"3\" height=\"3\" class=\"af\" />\n  <rect x=\"15.5\" y=\"4.4\" width=\"3\" height=\"3\" class=\"af\" />\n</svg>",
    "POLYGON": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><polygon class=\"i\" points=\"12,4 19,9 16,18 8,18 5,9\" /></svg>",
    "RECT": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"i\" x=\"5\" y=\"6\" width=\"14\" height=\"12\" /></svg>",
    "ARC": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5 18A9 9 0 0 1 19 7\" /></svg>",
    "CIRCLE": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><circle class=\"i\" cx=\"12\" cy=\"12\" r=\"7\" /></svg>",
    "REVISION": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5 14c0-2 1.5-3 3-3 .5-2 2-3 4-3 1.5 0 2.6.6 3.4 1.7 2-.4 3.8 1.2 3.8 3.1 1.2.3 2 1.2 2 2.4 0 1.5-1.2 2.8-2.8 2.8H8c-1.7 0-3-1.3-3-3 0-.3 0-.7.1-1z\" /></svg>",
    "SPLINE": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M4 17C7 5 12 20 20 7\" /></svg>",
    "ELLIPSE": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><ellipse class=\"i\" cx=\"12\" cy=\"12\" rx=\"8\" ry=\"5.5\" /></svg>",
    "ELLIPSEARC": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M4.5 13A8 5.5 0 0 1 19.5 13\" /></svg>",
    "INSERT": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"i\" x=\"6\" y=\"6\" width=\"12\" height=\"12\" /><path class=\"a\" d=\"M12 8v8M8 12h8\" /></svg>",
    "BLOCK": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"i\" x=\"6\" y=\"6\" width=\"12\" height=\"12\" /><rect class=\"a\" x=\"9\" y=\"9\" width=\"6\" height=\"6\" /></svg>",
    "POINT": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><circle class=\"a\" cx=\"12\" cy=\"12\" r=\"2\" /><path class=\"i\" d=\"M12 5v3M12 16v3M5 12h3M16 12h3\" /></svg>",
    "HATCH": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"i\" x=\"5\" y=\"6\" width=\"14\" height=\"12\" /><path class=\"a\" d=\"M5.5 17.5L17.5 5.5M5.5 13.5L13.5 5.5M9.5 17.5L17.5 9.5M5.5 9.5L9.5 5.5M13.5 17.5L17.5 13.5\" /></svg>",
    "GRADIENT": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"i\" x=\"5\" y=\"6\" width=\"14\" height=\"12\" /><rect x=\"6.2\" y=\"7.2\" width=\"11.6\" height=\"9.6\" fill=\"url(#icadGradIc)\" /></svg>",
    "BOUNDARY": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"a\" x=\"5\" y=\"6\" width=\"14\" height=\"12\" /></svg>",
    "TABLE": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"i\" x=\"5\" y=\"6\" width=\"14\" height=\"12\" /><path class=\"a\" d=\"M5 10h14M5 14h14M10 6v12M14 6v12\" /></svg>",
    "MTEXT": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M6 7h12M12 7v11\" /></svg>",
    "ERASE": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"i\" x=\"5\" y=\"9\" width=\"14\" height=\"7\" /></svg>",
    "COPY": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"i\" x=\"5\" y=\"8\" width=\"10\" height=\"10\" /><rect class=\"a\" x=\"9\" y=\"5\" width=\"10\" height=\"10\" /></svg>",
    "MIRROR": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M4 18L10 5L10 18Z\" /><path class=\"a\" d=\"M20 18L14 5L14 18Z\" /></svg>",
    "OFFSET": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><circle class=\"a\" cx=\"12\" cy=\"12\" r=\"7\" /><circle class=\"i\" cx=\"12\" cy=\"12\" r=\"4\" /></svg>",
    "ARRAY": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"i\" x=\"5\" y=\"5\" width=\"4\" height=\"4\" /><rect class=\"i\" x=\"10\" y=\"5\" width=\"4\" height=\"4\" /><rect class=\"a\" x=\"15\" y=\"5\" width=\"4\" height=\"4\" /><rect class=\"i\" x=\"5\" y=\"10\" width=\"4\" height=\"4\" /><rect class=\"i\" x=\"10\" y=\"10\" width=\"4\" height=\"4\" /><rect class=\"a\" x=\"15\" y=\"10\" width=\"4\" height=\"4\" /><rect class=\"a\" x=\"5\" y=\"15\" width=\"4\" height=\"4\" /><rect class=\"a\" x=\"10\" y=\"15\" width=\"4\" height=\"4\" /><rect class=\"a\" x=\"15\" y=\"15\" width=\"4\" height=\"4\" /></svg>",
    "MOVE": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M12 4v16M4 12h16M12 4l-2 3M12 4l2 3M12 20l-2-3M12 20l2-3M4 12l3-2M4 12l3 2M20 12l-3-2M20 12l-3 2\" /></svg>",
    "ROTATE": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><circle cx=\"9.0\" cy=\"9.0\" r=\"5.130000000000001\" fill=\"none\" stroke=\"#1E2A38\" stroke-width=\"1\"/><path d=\"M8.2305 2.8439999999999994A6.156000000000001 6.156000000000001 0 0 1 15.0534 8.8\" fill=\"none\" stroke=\"#2F6FDE\" stroke-width=\"1\"/><path d=\"M15.0534 8.8l-2 -1.2 M15.0534 8.8l-1.3 2\" fill=\"none\" stroke=\"#2F6FDE\" stroke-width=\"1\"/></svg>",
    "SCALE": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"i\" x=\"5\" y=\"5\" width=\"14\" height=\"14\" /><rect class=\"a\" x=\"6\" y=\"11\" width=\"7\" height=\"7\" /></svg>",
    "STRETCH": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"i\" x=\"4\" y=\"5\" width=\"7\" height=\"14\" /><path class=\"d\" d=\"M11 5L20 19L11 19Z\" /></svg>",
    "TRIM": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><g transform=\"translate(2 0)\"><path d=\"M9.0 9.0L15.28 7.32 M9.0 9.0L13.60 4.40\" stroke=\"#2F6FDE\" stroke-width=\"1\" fill=\"none\"/><path d=\"M9.0 9.0L4.94 10.09 M9.0 9.0L6.03 11.97\" stroke=\"#1E2A38\" stroke-width=\"1\" fill=\"none\"/><rect x=\"3.94\" y=\"9.09\" width=\"2\" height=\"2\" fill=\"none\" stroke=\"#1E2A38\" stroke-width=\"1\"/><rect x=\"5.03\" y=\"10.97\" width=\"2\" height=\"2\" fill=\"none\" stroke=\"#1E2A38\" stroke-width=\"1\"/><rect x=\"8.0\" y=\"8.0\" width=\"2\" height=\"2\" fill=\"#f7d154\"/></g></svg>",
    "EXTEND": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><path d=\"M12.0 4.0V14.0\" stroke=\"#1E2A38\" stroke-width=\"1\" fill=\"none\"/><path d=\"M3.0 10.5H7.5\" stroke=\"#1E2A38\" stroke-width=\"1\" fill=\"none\"/><path d=\"M7.5 10.5H12.0\" stroke=\"#2F6FDE\" stroke-width=\"1\" fill=\"none\"/><path d=\"M10.0 9.0L12.0 10.5L10.0 12.0\" stroke=\"#2F6FDE\" stroke-width=\"1\" fill=\"none\"/></svg>",
    "BREAKPOINT": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5 12h14\" /><circle class=\"a\" cx=\"12\" cy=\"12\" r=\"1.5\" /></svg>",
    "BREAK": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5 12h5M14 12h5\" /><path class=\"a\" d=\"M12 8v8\" /></svg>",
    "JOIN": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5 16l5-5M14 11l5 5\" /><path class=\"a\" d=\"M10 11h4\" /></svg>",
    "CHAMFER": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5 18h6l7-7V5\" /><path class=\"a\" d=\"M11 18l7-7\" /></svg>",
    "FILLET": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5 18h5a8 8 0 0 0 8-8V5\" /></svg>",
    "BLEND": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5 16C8 8 8 8 11 10M13 10C16 12 16 12 19 6\" /><path class=\"a\" d=\"M11 10c1 .5 1 .5 2 0\" /></svg>",
    "EXPLODE": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><path d=\"M4.5 8.5V4.5H8.5 M10.5 4.5H14.5V8.5 M14.5 10.5V14.5H10.5 M8.5 14.5H4.5V10.5\" fill=\"none\" stroke=\"#1E2A38\" stroke-width=\"1\"/><path d=\"M7.5 7.5L5.5 5.5 M10.5 7.5L12.5 5.5 M10.5 10.5L12.5 12.5 M7.5 10.5L5.5 12.5\" fill=\"none\" stroke=\"#2F6FDE\" stroke-width=\"1\"/></svg>",
    "DIVIDE": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><path d=\"M4.5 14.5L14.5 4.5\" fill=\"none\" stroke=\"#1E2A38\" stroke-width=\"1\"/><rect x=\"6.3\" y=\"10.7\" width=\"2\" height=\"2\" fill=\"#f7d154\"/><rect x=\"8.5\" y=\"8.5\" width=\"2\" height=\"2\" fill=\"#f7d154\"/><rect x=\"10.7\" y=\"6.3\" width=\"2\" height=\"2\" fill=\"#f7d154\"/></svg>",
    "OTRACK": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5.5 18.5l6-6\"/><path class=\"d\" d=\"M12.5 11.5l6-6\"/><path class=\"y\" d=\"M12 10.2l1.8 1.8-1.8 1.8-1.8-1.8z\"/></svg>",
    "TT": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5.5 18.5l6-6\"/><path class=\"d\" d=\"M12.5 11.5l6-6\"/><path class=\"y\" d=\"M12 10.2l1.8 1.8-1.8 1.8-1.8-1.8z\"/></svg>",
    "FROM": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M6.5 17.5l11-11\"/><path class=\"y\" d=\"M6.5 15.6l1.9 1.9-1.9 1.9-1.9-1.9z\"/></svg>",
    "ENDPOINT": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><path d=\"M4.5 14.5L14.5 4.5\" stroke=\"#1E2A38\" stroke-width=\"1\"/><rect x=\"3.5\" y=\"13.5\" width=\"3\" height=\"3\" fill=\"none\" stroke=\"#f7d154\" stroke-width=\"1\"/></svg>",
    "MIDPOINT": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><path d=\"M4.5 14.5L14.5 4.5\" stroke=\"#1E2A38\" stroke-width=\"1\"/><path d=\"M7.0 10.7L9.0 7.2L11.0 10.7Z\" fill=\"none\" stroke=\"#f7d154\" stroke-width=\"1\"/></svg>",
    "INTERSECTION": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><path d=\"M4.5 4.5L14.5 14.5 M4.5 14.5L14.5 4.5\" stroke=\"#1E2A38\" stroke-width=\"1\"/><path d=\"M7.5 7.5L10.5 10.5 M10.5 7.5L7.5 10.5\" stroke=\"#f7d154\" stroke-width=\"1\"/></svg>",
    "APPINT": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5.5 6.5l5.2 4.5M13.3 13l5.2 4.5M5.5 17.5l5.2-4.5M13.3 11l5.2-4.5\"/><circle class=\"y\" cx=\"12\" cy=\"12\" r=\"1.45\"/></svg>",
    "EXTENSION": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5.5 18.5l6-6\"/><path class=\"d\" d=\"M12.5 11.5l6-6\"/><rect class=\"yf\" x=\"10.9\" y=\"10.9\" width=\"2.2\" height=\"2.2\"/></svg>",
    "CENTER": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><circle cx=\"9.0\" cy=\"9.0\" r=\"5.32\" fill=\"none\" stroke=\"#1E2A38\" stroke-width=\"1\"/><rect x=\"8.0\" y=\"8.0\" width=\"2\" height=\"2\" fill=\"#f7d154\"/></svg>",
    "QUADRANT": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><circle cx=\"9.0\" cy=\"9.0\" r=\"5.32\" fill=\"none\" stroke=\"#1E2A38\" stroke-width=\"1\"/><rect x=\"8.25\" y=\"2.9299999999999997\" width=\"1.5\" height=\"1.5\" fill=\"#f7d154\"/><rect x=\"8.25\" y=\"13.57\" width=\"1.5\" height=\"1.5\" fill=\"#f7d154\"/><rect x=\"2.9299999999999997\" y=\"8.25\" width=\"1.5\" height=\"1.5\" fill=\"#f7d154\"/><rect x=\"13.57\" y=\"8.25\" width=\"1.5\" height=\"1.5\" fill=\"#f7d154\"/></svg>",
    "TANGENT": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><circle cx=\"9.0\" cy=\"9.0\" r=\"5.32\" fill=\"none\" stroke=\"#1E2A38\" stroke-width=\"1\"/><rect x=\"4.18\" y=\"4.18\" width=\"3\" height=\"3\" fill=\"none\" stroke=\"#f7d154\" stroke-width=\"1\"/></svg>",
    "PERP": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><path d=\"M7.5 3.5V11.5H15.5\" stroke=\"#1E2A38\" stroke-width=\"1\" fill=\"none\"/><path d=\"M9.0 8.5H11.0V10.5\" stroke=\"#f7d154\" stroke-width=\"1\" fill=\"none\"/></svg>",
    "PARALLEL": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><path d=\"M4.5 13.5L11.5 4.5 M7.5 14.5L14.5 7.5\" stroke=\"#1E2A38\" stroke-width=\"1\"/><path d=\"M6.5 7.8l1.7-1.7 M9.5 10.8l1.7-1.7\" stroke=\"#f7d154\" stroke-width=\"1\"/></svg>",
    "INSERTSNAP": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"i\" x=\"6\" y=\"6\" width=\"12\" height=\"12\"/><path class=\"y\" d=\"M12 8v8M8 12h8\"/></svg>",
    "NODE": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><path d=\"M9.5 4.5V7.5 M9.5 11.5V14.5 M4.5 9.5H7.5 M11.5 9.5H14.5\" stroke=\"#1E2A38\" stroke-width=\"1\"/><rect x=\"8.0\" y=\"8.0\" width=\"2\" height=\"2\" fill=\"#f7d154\"/></svg>",
    "NEAREST": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><path d=\"M4.5 13.5C7 8.5,12 5.5,14.5 6.5\" stroke=\"#1E2A38\" stroke-width=\"1\" fill=\"none\"/><path d=\"M9.5 7.0V11.0 M7.0 9.5H11.0\" stroke=\"#f7d154\" stroke-width=\"1\"/></svg>",
    "NON": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><circle cx=\"9.0\" cy=\"9.0\" r=\"5.32\" fill=\"none\" stroke=\"#1E2A38\" stroke-width=\"1\"/><path d=\"M5.1696 5.1696L12.830400000000001 12.830400000000001\" stroke=\"#f7d154\" stroke-width=\"1\"/></svg>",
    "OSNAPSET": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><circle cx=\"9.0\" cy=\"9.0\" r=\"2.85\" fill=\"none\" stroke=\"#1E2A38\" stroke-width=\"1\"/><path d=\"M9.5 4.5V7.0 M9.5 12.0V14.5 M4.5 9.5H7.0 M12.0 9.5H14.5\" stroke=\"#f7d154\" stroke-width=\"1\"/></svg>",
    "FRONT": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"a\" x=\"6\" y=\"6\" width=\"12\" height=\"4\" /><rect class=\"i\" x=\"6\" y=\"13\" width=\"12\" height=\"4\" /></svg>",
    "BACK": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"i\" x=\"6\" y=\"6\" width=\"12\" height=\"4\" /><rect class=\"a\" x=\"6\" y=\"13\" width=\"12\" height=\"4\" /></svg>",
    "DIMLINEAR": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><path d=\"M4.5 5.0V13.0 M14.5 5.0V13.0\" stroke=\"#1E2A38\" stroke-width=\"1\"/><path d=\"M4.5 11.0H14.5 M4.5 11.0l2 -2 M4.5 11.0l2 2 M14.5 11.0l-2 -2 M14.5 11.0l-2 2\" stroke=\"#2F6FDE\" stroke-width=\"1\"/></svg>",
    "DIMALIGNED": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><path d=\"M5.0 14.0L14.0 5.0\" stroke=\"#1E2A38\" stroke-width=\"1\"/><path d=\"M5.0 14.0l2 -.8 M5.0 14.0l.8 2 M14.0 5.0l-2 .8 M14.0 5.0l-.8 -2\" stroke=\"#2F6FDE\" stroke-width=\"1\"/></svg>",
    "LEADER": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><path d=\"M4.5 12.0L9.0 7.0H14.5\" stroke=\"#1E2A38\" stroke-width=\"1\" fill=\"none\"/><path d=\"M4.5 12.0l2.2-.6 M4.5 12.0l.8 2\" stroke=\"#2F6FDE\" stroke-width=\"1\"/></svg>",
    "CENTERMARK": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><circle cx=\"9.0\" cy=\"9.0\" r=\"4.75\" fill=\"none\" stroke=\"#1E2A38\" stroke-width=\"1\"/><path d=\"M9.5 3.5V4.25 M9.5 13.75V15.5 M3.5 9.5H4.25 M13.75 9.5H15.5\" stroke=\"#2F6FDE\" stroke-width=\"1\"/></svg>",
    "DIMSTYLE": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"19\" height=\"19\" viewBox=\"0 0 19 19\"><rect width=\"19\" height=\"19\" fill=\"#D5DEE9\"/><rect x=\"4.5\" y=\"4.5\" width=\"10\" height=\"10\" fill=\"none\" stroke=\"#1E2A38\" stroke-width=\"1\"/><path d=\"M7.5 8.5H11.5 M7.5 11.5H11.5 M7.5 14.5H8.5\" stroke=\"#2F6FDE\" stroke-width=\"1\"/></svg>"
  };
  const TOP_ICONS = {
    "新增": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M12 4v16M4 12h16\" /></svg>",
    "開啟": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M4 8h6l2 2h8v8H4z\" /><path class=\"i\" d=\"M4 8V6h6l2 2\" /></svg>",
    "儲存": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5 6h14v14H5z\" /><path class=\"i\" d=\"M8 6v5h8V6\" /></svg>",
    "另存新檔": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5 5h13v14H5z\" /><path class=\"a\" d=\"M8 5v5h7V5\" /></svg>",
    "出圖": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"i\" x=\"7\" y=\"4\" width=\"10\" height=\"5\" /><path class=\"i\" d=\"M5 9h14v7H5zM8 14h9v6H8z\" /></svg>",
    "轉換物件到視埠": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><rect class=\"d\" x=\"4\" y=\"4\" width=\"14\" height=\"13\" /></svg>",
    "複製性質": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M4.5 4.5h10.5v14H4.5z\" />\n  <rect x=\"6.5\" y=\"6.5\" width=\"6.5\" height=\"3.8\" class=\"af\" />\n  <path class=\"i\" d=\"M6.5 13h6M6.5 16h4.5\" />\n  <g transform=\"rotate(42 16.5 16.5)\">\n    <path d=\"M13.5 12.5h7v4.8h-7z\" class=\"if\" />\n    <path d=\"M20.5 12.5l3 1.1-1.3 1.3 1.3 1.3-3 1.1z\" class=\"if\" />\n    <rect x=\"10.2\" y=\"13\" width=\"5.5\" height=\"3.8\" rx=\"0.8\" class=\"af\" />\n  </g>\n</svg>",
    "即時縮放": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><circle class=\"i\" cx=\"10\" cy=\"10\" r=\"5.5\" /><path class=\"i\" d=\"M14 14l5 5\" /><path class=\"a\" d=\"M10 7v6M7 10h6\" /></svg>",
    "測量距離": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M4 15h16\" /><path class=\"y\" d=\"M5 12v6M19 12v6M7 15l2-2M7 15l2 2M17 15l-2-2M17 15l-2 2\" /></svg>",
    "圖層性質管理員": "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M4 7l8-4 8 4-8 4zM4 12l8 4 8-4M4 17l8 4 8-4\" /><circle cx=\"19\" cy=\"18\" r=\"1.5\" class=\"af\" /></svg>"
  };
  const M_LOGO = "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><circle class=\"i\" cx=\"12\" cy=\"12\" r=\"9\" /><path class=\"i\" d=\"M6.8 17.5L8.2 6L12 13L15.8 6L17.2 17.5\" /><path class=\"i\" d=\"M11.8 12.5c1.4 1.6 2.1 3 0 5.2-2-2.2-1.3-3.7 0-5.2\" /></svg>";
  /* System Icon Governance extension point — factory assets stay isolated from user overrides. */
  const SYSTEM_ICON_RESOLVER_SLOT = {
    resolve: null
  };
  const FACTORY_COMMAND_VARIANTS = new Map();
  const DYNAMIC_SYSTEM_BUTTONS = new Map();
  let FACTORY_BASELINE_HASH = '',
    FACTORY_BASELINE_COUNT = 0;
  const SYSTEM_SIDE_FAMILIES = Object.freeze([{
      key: 'draw',
      label: 'Draw',
      side: 'left',
      defs: () => leftDraw
    },
    {
      key: 'modify',
      label: 'Modify',
      side: 'left',
      defs: () => leftModify
    },
    {
      key: 'osnap',
      label: 'Object Snap',
      side: 'right',
      defs: () => rightA
    },
    {
      key: 'dimension',
      label: 'Dimension',
      side: 'right',
      defs: () => rightB
    }
  ]);
  const SYSTEM_TOP_META = Object.freeze([{
      id: 'sys:top:FILE_NEW',
      uiKey: 'FILE_NEW',
      name: '新增',
      command: 'NEW',
      factoryKey: '新增',
      family: 'Top Toolbar'
    },
    {
      id: 'sys:top:FILE_OPEN',
      uiKey: 'FILE_OPEN',
      name: '開啟',
      command: 'OPEN',
      factoryKey: '開啟',
      family: 'Top Toolbar'
    },
    {
      id: 'sys:top:FILE_SAVE',
      uiKey: 'FILE_SAVE',
      name: '儲存',
      command: 'SAVE',
      factoryKey: '儲存',
      family: 'Top Toolbar'
    },
    {
      id: 'sys:top:FILE_SAVEAS',
      uiKey: 'FILE_SAVEAS',
      name: '另存新檔',
      command: 'SAVEAS',
      factoryKey: '另存新檔',
      family: 'Top Toolbar'
    },
    {
      id: 'sys:top:FILE_PLOT',
      uiKey: 'FILE_PLOT',
      name: '出圖',
      command: 'PLOT',
      factoryKey: '出圖',
      family: 'Top Toolbar'
    },
    {
      id: 'sys:top:TOP_VIEWPORT',
      uiKey: 'TOP_VIEWPORT',
      name: '轉換物件到視埠',
      command: 'VPORTFIT',
      factoryKey: '轉換物件到視埠',
      family: 'View / Navigation'
    },
    {
      id: 'sys:top:TOP_MATCH',
      uiKey: 'TOP_MATCH',
      name: '複製性質',
      command: 'MATCHPROP',
      factoryKey: '複製性質',
      family: 'Layer / Properties'
    },
    {
      id: 'sys:top:TOP_ZOOM',
      uiKey: 'TOP_ZOOM',
      name: '即時縮放',
      command: 'ZOOM',
      factoryKey: '即時縮放',
      family: 'View / Navigation'
    },
    {
      id: 'sys:top:TOP_MEASURE',
      uiKey: 'TOP_MEASURE',
      name: '測量距離',
      command: 'DIST',
      factoryKey: '測量距離',
      family: 'View / Navigation'
    },
    {
      id: 'sys:top:TOP_LAYER_MANAGER',
      uiKey: 'TOP_LAYER_MANAGER',
      elementId: 'TOP_LAYER_MANAGER',
      name: '圖層性質管理員',
      command: 'LAYER',
      factoryKey: '圖層性質管理員',
      family: 'Layer / Properties'
    }
  ]);
  const SYSTEM_BRAND_META = Object.freeze({
    id: 'sys:brand:BRANDHOME',
    elementId: 'BRANDHOME',
    name: 'iCAD Logo',
    command: 'BRANDHOME',
    family: 'Brand',
    toolbar: 'Title / Brand',
    factoryRef: 'M_LOGO'
  });

  function cloneSystemMeta(x) {
    if (!x) return null;
    const y = {
      ...x
    };
    delete y.factoryIcon;
    return Object.freeze(y)
  }

  function factoryCommandIcon(command) {
    return FACTORY_COMMAND_VARIANTS.get(String(command || '').toUpperCase())?.svg || CMD_ICONS[String(command || '').toUpperCase()] || ''
  }

  function factoryCommandRef(command) {
    return FACTORY_COMMAND_VARIANTS.get(String(command || '').toUpperCase())?.ref || `CMD_ICONS.${String(command||'').toUpperCase()}`
  }

  function sideSystemMeta() {
    const out = [];
    for (const f of SYSTEM_SIDE_FAMILIES) {
      const defs = f.defs?.() || [];
      for (const d of defs) {
        const command = String(d?.[0] || '').toUpperCase(),
          factory = factoryCommandIcon(command);
        if (!command || !factory) continue;
        out.push(Object.freeze({
          id: `sys:side:${f.key}:${command}`,
          name: String(d?.[2] || command).split(' / ')[0],
          command,
          tooltip: __iCADCommandTooltip(d?.[2] || command, command),
          family: f.label,
          toolbar: f.side === 'left' ? 'Left Toolbar' : 'Right Toolbar',
          familyKey: f.key,
          side: f.side,
          factoryRef: factoryCommandRef(command),
          factoryIcon: factory
        }))
      }
    }
    return out
  }

  function topSystemMeta() {
    return SYSTEM_TOP_META.map(m => Object.freeze({
      ...m,
      toolbar: 'Top Toolbar',
      tooltip: __iCADCommandTooltip(m.name, m.command),
      factoryRef: `TOP_ICONS.${m.factoryKey}`,
      factoryIcon: TOP_ICONS[m.factoryKey] || ''
    })).filter(m => !!m.factoryIcon)
  }

  function brandSystemMeta() {
    return Object.freeze({
      ...SYSTEM_BRAND_META,
      tooltip: '回首頁 / iCAD Home',
      factoryIcon: M_LOGO
    })
  }

  function dynamicSystemMeta() {
    return [...DYNAMIC_SYSTEM_BUTTONS.values()].map(x => Object.freeze({
      ...x
    }))
  }

  function systemButtons() {
    return [...sideSystemMeta(), ...topSystemMeta(), ...dynamicSystemMeta(), brandSystemMeta()]
  }

  function systemButtonById(id) {
    return systemButtons().find(x => x.id === String(id || '')) || null
  }

  function fnv32(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619)
    }
    return ('00000000' + (h >>> 0).toString(16)).slice(-8)
  }

  function factorySystemSnapshot() {
    return Object.fromEntries(systemButtons().map(x => [x.id, x.factoryIcon]))
  }

  function sealFactoryBaseline() {
    const now = factorySystemSnapshot();
    FACTORY_BASELINE_HASH = fnv32(JSON.stringify(now));
    FACTORY_BASELINE_COUNT = Object.keys(now).length;
    return {
      count: FACTORY_BASELINE_COUNT,
      hash: FACTORY_BASELINE_HASH
    }
  }

  function factoryAssetFor(meta) {
    return meta ? Object.freeze({
      kind: 'svg',
      source: meta.factoryIcon,
      origin: 'factory',
      buttonId: meta.id,
      ref: meta.factoryRef
    }) : null
  }

  function resolveSystemAsset(meta) {
    const factory = factoryAssetFor(meta);
    if (!factory) return null;
    const fn = SYSTEM_ICON_RESOLVER_SLOT.resolve;
    if (typeof fn !== 'function') return factory;
    try {
      const x = fn(meta.id, factory, cloneSystemMeta(meta));
      if (!x || x === factory) return factory;
      if (x && ['svg', 'png'].includes(x.kind) && (/^data:image\/(?:png|svg\+xml)/i.test(String(x.dataUrl || '')) || typeof x.source === 'string')) return Object.freeze({
        ...x,
        origin: 'override',
        buttonId: meta.id
      });
    } catch (e) {
      console.error('[iCAD icon effective resolver]', meta.id, e)
    }
    return factory
  }

  function escAttr(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    } [c]))
  }

  function effectiveHtml(asset) {
    if (!asset) return '';
    if (asset.origin === 'factory' && asset.source) return asset.source;
    const data = String(asset.dataUrl || '');
    if (!/^data:image\/(?:png|svg\+xml)/i.test(data)) return '';
    return `<svg class="icad-tool-svg icad-system-user-asset" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><image href="${escAttr(data)}" x="1" y="1" width="16" height="16" preserveAspectRatio="xMidYMid meet"/></svg>`
  }

  function putSystemAsset(el, meta) {
    if (!el || !meta) return;
    const asset = resolveSystemAsset(meta),
      assetSig = asset?.sha256 || (asset?.dataUrl ? fnv32(String(asset.dataUrl)) : fnv32(meta.factoryIcon || '')),
      sig = meta.id + ':' + (asset?.origin || 'factory') + ':' + assetSig,
      expectsUser = asset?.origin === 'override' && !!asset?.dataUrl,
      currentUser = !!el.querySelector('.icad-system-user-asset');
    if (el.dataset.icadSystemIconSig === sig && el.querySelector('.icad-tool-svg') && expectsUser === currentUser) return;
    const h = effectiveHtml(asset) || meta.factoryIcon;
    if (!h) return;
    el.innerHTML = h;
    el.dataset.icadSystemIconSig = sig;
    el.dataset.systemButtonId = meta.id;
    el.dataset.systemIconOrigin = asset?.origin || 'factory'
  }

  function systemElement(meta) {
    if (!meta) return null;
    if (meta.selector) {
      try {
        return document.querySelector(meta.selector)
      } catch (e) {
        return null
      }
    }
    if (meta.elementId) return document.getElementById(meta.elementId);
    if (meta.uiKey) {
      const b = document.querySelector(`#topbar [data-ui-key="${meta.uiKey}"]`);
      if (b) return b
    }
    if (meta.familyKey && meta.command) {
      const cls = meta.familyKey === 'osnap' ? 'dim' : meta.familyKey === 'dimension' ? 'prop' : meta.familyKey;
      return document.querySelector(`.side .tool.${cls}[data-cmd="${meta.command}"]`)
    }
    return null
  }

  function patchSideIcons() {
    for (const meta of sideSystemMeta()) {
      const b = systemElement(meta);
      if (!b) continue;
      putSystemAsset(b.querySelector('span') || b, meta);
      b.dataset.systemButtonId = meta.id
    }
  }

  function patchTopIcons() {
    for (const meta of [...topSystemMeta(), ...dynamicSystemMeta()]) {
      const b = systemElement(meta);
      if (!b) continue;
      putSystemAsset(b, meta);
      b.dataset.systemButtonId = meta.id;
      b.classList.add('icad-overview-icon-button');
      if (['TOP_VIEWPORT', 'TOP_ZOOM', 'TOP_MEASURE'].includes(meta.uiKey)) b.classList.add('icad-overview-has-menu')
    }
  }

  function patchLogo() {
    const meta = brandSystemMeta(),
      b = systemElement(meta);
    if (!b) return;
    putSystemAsset(b, meta);
    b.dataset.systemButtonId = meta.id;
    b.dataset.tip = '回首頁 / iCAD Home';
    b.setAttribute('aria-label', 'iCAD Home')
  }

  function removeRetiredUI() {
    ['SELECTMODE', 'COMPACT', 'FULLSCREEN', 'CLEANSCREEN', 'CLEANSCREEN_EXIT_V18'].forEach(id => document.getElementById(id)?.remove());
    document.body.classList.remove('icad-clean-screen-v18', 'icad-pseudo-fullscreen');
    document.documentElement.classList.remove('icad-pseudo-fullscreen')
  }

  function disableFullscreen() {
    const fn = () => {
      try {
        log('Fullscreen function removed')
      } catch (e) {
        /* 合理忽略：就緒/狀態訊息輸出失敗不影響功能 */
      }
      return false
    };
    try {
      R.toggleFullscreen = fn
    } catch (e) {
      R.toggleFullscreen = fn
    };
    try {
      R.isFullscreen = () => false
    } catch (e) {
      R.isFullscreen = () => false
    }
  }

  function apply() {
    patchLogo();
    patchSideIcons();
    patchTopIcons();
    removeRetiredUI();
    disableFullscreen()
  }

  function registerFactoryCommandVariant(command, svg, ref = 'factory-variant') {
    const c = String(command || '').toUpperCase();
    if (!c || typeof svg !== 'string' || !svg.includes('<svg')) throw Error('invalid factory command variant');
    const prev = FACTORY_COMMAND_VARIANTS.get(c);
    if (FACTORY_BASELINE_HASH && (!prev || prev.svg !== svg)) throw Error('factory baseline already sealed');
    FACTORY_COMMAND_VARIANTS.set(c, {
      svg,
      ref: String(ref || 'factory-variant')
    });
    return true
  }

  function registerSystemButton(meta) {
    if (!meta || typeof meta !== 'object') throw Error('system button metadata required');
    const id = String(meta.id || '');
    if (!/^sys:[A-Za-z0-9:_-]+$/.test(id)) throw Error('stable system button id required');
    if (typeof meta.factoryIcon !== 'string' || !meta.factoryIcon.includes('<svg')) throw Error('factoryIcon SVG required');
    const clean = Object.freeze({
      id,
      name: String(meta.name || id),
      command: String(meta.command || ''),
      tooltip: __iCADCommandTooltip(meta.tooltip || meta.name || id, meta.command || ''),
      family: String(meta.family || 'System'),
      toolbar: String(meta.toolbar || 'System Toolbar'),
      selector: meta.selector ? String(meta.selector) : '',
      elementId: meta.elementId ? String(meta.elementId) : '',
      uiKey: meta.uiKey ? String(meta.uiKey) : '',
      factoryRef: String(meta.factoryRef || 'registered'),
      factoryIcon: meta.factoryIcon
    });
    const prev = DYNAMIC_SYSTEM_BUTTONS.get(id);
    if (FACTORY_BASELINE_HASH && (!prev || prev.factoryIcon !== clean.factoryIcon)) throw Error('factory baseline already sealed');
    DYNAMIC_SYSTEM_BUTTONS.set(id, clean);
    return true
  }
  const ICON_REGISTRY_V1 = Object.freeze({
    version: 'iCAD Icon Registry v1.1 — System Override Ready',
    getCommand(command) {
      return factoryCommandIcon(String(command || '').trim().split(/\s+/)[0].toUpperCase())
    },
    getTop(key) {
      return TOP_ICONS[String(key || '')] || ''
    },
    commandKeys() {
      return Object.keys(CMD_ICONS)
    },
    topKeys() {
      return Object.keys(TOP_ICONS)
    },
    systemButtons: () => systemButtons().map(x => cloneSystemMeta(x)),
    getSystemButton: id => cloneSystemMeta(systemButtonById(id)),
    getFactorySystemIcon(id) {
      const m = systemButtonById(id);
      return m ? factoryAssetFor(m) : null
    },
    getEffectiveSystemIcon(id) {
      const m = systemButtonById(id);
      return m ? resolveSystemAsset(m) : null
    },
    installEffectiveResolver(fn) {
      if (fn !== null && typeof fn !== 'function') throw Error('system icon resolver must be function or null');
      SYSTEM_ICON_RESOLVER_SLOT.resolve = fn || null;
      return true
    },
    registerFactoryCommandVariant,
    registerSystemButton,
    sealFactoryBaseline,
    factoryIntegrity() {
      const now = factorySystemSnapshot(),
        hash = fnv32(JSON.stringify(now));
      return {
        count: Object.keys(now).length,
        hash,
        baselineHash: FACTORY_BASELINE_HASH,
        baselineCount: FACTORY_BASELINE_COUNT,
        intact: !!FACTORY_BASELINE_HASH && hash === FACTORY_BASELINE_HASH && Object.keys(now).length === FACTORY_BASELINE_COUNT
      }
    },
    hydrateSide: patchSideIcons,
    hydrateTop: patchTopIcons,
    hydrateAll: apply,
    logo: M_LOGO
  });
  window.__iCAD_ICON_REGISTRY_V1__ = ICON_REGISTRY_V1;

  window.__iCADRegisterTopbarEnsure('ui-v19', apply);
  apply();
  window.__iCAD_UI_POLISH_V19__ = {
    version: UI19,
    source: 'iCAD_Toolbars_Stacked_Overview_v1.4_3icons_modified_v5',
    apply,
    state: () => ({
      sideIcons: document.querySelectorAll('.side .tool .icad-tool-svg').length,
      topIcons: document.querySelectorAll('#topbar .icad-overview-icon-button .icad-tool-svg').length,
      fullscreenButton: !!document.getElementById('FULLSCREEN'),
      cleanScreenButton: !!document.getElementById('CLEANSCREEN'),
      selectStatus: !!document.getElementById('SELECTMODE'),
      compactStatus: !!document.getElementById('COMPACT'),
      brandM: !!document.querySelector('#BRANDHOME .icad-tool-svg')
    })
  };

})();

/* ===== ui/069-ui-polish-v20.js ===== */

(() => {
  'use strict';
  const UI20 = 'iCAD UI Polish v20 compatibility layer';
  const UNDO_SVG = "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M19 8c-6-4-12-1-14 4\"/><path class=\"i\" d=\"M5 12l1-6M5 12l6-1\"/></svg>";
  const REDO_SVG = "<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5 8c6-4 12-1 14 4\"/><path class=\"i\" d=\"M19 12l-1-6M19 12l-6-1\"/></svg>";

  function ui20MTextDialog(initial, onCommit) {
    let back = document.getElementById('UI20_MTEXT_BACKDROP');
    if (!back) {
      back = document.createElement('div');
      back.id = 'UI20_MTEXT_BACKDROP';
      back.style.cssText = 'position:fixed;inset:0;z-index:2147483646;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.38)';
      back.innerHTML = '<div style="width:430px;max-width:calc(100vw - 32px);background:#e8eaed;border:1px solid #68727d;box-shadow:0 12px 38px rgba(0,0,0,.55);color:#111;font:13px Arial,Microsoft JhengHei,sans-serif"><div style="height:30px;display:flex;align-items:center;padding:0 9px;background:#f4f5f6;border-bottom:1px solid #a8adb3;font-weight:600">多行文字 <span style="flex:1"></span><button type="button" data-mt-close style="height:22px;min-width:26px;background:transparent;color:#111;border:0">×</button></div><div style="padding:9px"><textarea data-mt-text style="width:100%;height:150px;resize:vertical;border:1px solid #8b929a;background:#fff;color:#111;padding:6px;font:14px/1.35 Arial,Microsoft JhengHei,sans-serif"></textarea><div style="display:flex;justify-content:flex-end;gap:6px;margin-top:8px"><button type="button" data-mt-cancel style="height:25px;padding:0 12px;background:#d9dde2;color:#111;border:1px solid #8b929a">取消</button><button type="button" data-mt-ok style="height:25px;padding:0 12px;background:#4b6f91;color:#fff;border:1px solid #31506c">確定</button></div></div></div>';
      document.body.appendChild(back)
    }
    const ta = back.querySelector('[data-mt-text]');
    ta.value = String(initial || '');
    back.style.display = 'flex';
    setTimeout(() => ta.focus(), 0);
    const close = () => {
      back.style.display = 'none';
      back.onclick = null
    };
    back.onclick = e => {
      if (e.target === back || e.target.closest('[data-mt-close],[data-mt-cancel]')) close();
      else if (e.target.closest('[data-mt-ok]')) {
        const v = ta.value;
        close();
        onCommit(v)
      }
    };
    ta.onkeydown = e => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close()
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        const v = ta.value;
        close();
        onCommit(v)
      }
    }
  }
  G.ui20MTextDialog = ui20MTextDialog;

  /* iCAD MTEXT in-place editor v0.9.4
     AutoCAD-like core flow: first corner -> opposite corner -> in-place editor.
     One MTEXT object keeps width, line spacing and object-level formatting. */
  let icadMTextSession = null;

  function icadMTextCssColor(c) {
    const v = String(c || '').trim();
    return /^#[0-9a-f]{6}$/i.test(v) ? v : '#1E2A38'
  }

  function icadMTextWorldRect(a, b) {
    return {
      minx: Math.min(a.x, b.x),
      miny: Math.min(a.y, b.y),
      maxx: Math.max(a.x, b.x),
      maxy: Math.max(a.y, b.y)
    }
  }

  function icadMTextObjectRect(o) {
    const bb = R.bbox(o);
    return {
      minx: bb.minx,
      miny: bb.miny,
      maxx: bb.maxx,
      maxy: bb.maxy
    }
  }

  function icadMTextScreenRect(r) {
    const a = scr({
        x: r.minx,
        y: r.miny
      }),
      b = scr({
        x: r.maxx,
        y: r.maxy
      });
    const wr = wrap.getBoundingClientRect();
    return {
      left: wr.left + Math.min(a.x, b.x),
      top: wr.top + Math.min(a.y, b.y),
      width: Math.max(140, Math.abs(b.x - a.x)),
      height: Math.max(72, Math.abs(b.y - a.y))
    }
  }

  function icadMTextApplyEditorStyle(ed, fmt) {
    const px = Math.max(10, Number(fmt.size) || 22) * Math.max(.45, Math.min(2.5, S.view.s));
    ed.style.fontFamily = fmt.font || 'Arial';
    ed.style.fontSize = px + 'px';
    ed.style.fontWeight = fmt.bold ? '700' : '400';
    ed.style.fontStyle = fmt.italic ? 'italic' : 'normal';
    ed.style.textDecoration = fmt.underline ? 'underline' : 'none';
    ed.style.textAlign = fmt.align || 'left';
    ed.style.lineHeight = String(fmt.lineSpacing || 1.25);
    ed.style.color = icadMTextCssColor(fmt.color);
  }

  function icadMTextClose(commit) {
    const ss = icadMTextSession;
    if (!ss) return;
    icadMTextSession = null;
    ss.unregisterKeyboard?.();
    const text = ss.editor.innerText.replace(/\r/g, '').replace(/\n+$/, '');
    const fmt = {
      text,
      font: ss.font.value,
      size: Number(ss.size.value) || 22,
      bold: ss.bold.classList.contains('on'),
      italic: ss.italic.classList.contains('on'),
      underline: ss.underline.classList.contains('on'),
      align: ss.align,
      lineSpacing: Number(ss.spacing.value) || 1.25,
      color: ss.byLayer.checked ? 'BYLAYER' : ss.color.value,
      byLayer: ss.byLayer.checked
    };
    ss.root.remove();
    if (commit && text.trim()) ss.onCommit(fmt);
    else ss.onCancel?.();
    S.temp = null;
    S.basePoint = null;
    R.draw();
  }

  function icadOpenMTextEditor(rectWorld, initial, onCommit, onCancel) {
    if (icadMTextSession) icadMTextClose(false);
    const fmt = {
      text: String(initial?.text || ''),
      font: initial?.font || S.state.textFont || 'Arial',
      size: Number(initial?.size || S.state.textSize || 22),
      bold: !!initial?.bold,
      italic: !!initial?.italic,
      underline: !!initial?.underline,
      align: initial?.align || S.state.textAlign || 'left',
      lineSpacing: Number(initial?.lineSpacing || 1.25),
      color: icadMTextCssColor(initial?.color || S.state.color),
      byLayer: initial?.byLayer != null ? !!initial.byLayer : String(initial?.color || '').toUpperCase() === 'BYLAYER'
    };
    const sr = icadMTextScreenRect(rectWorld),
      root = document.createElement('div');
    root.id = 'ICAD_MTEXT_EDITOR';
    root.style.cssText = 'position:fixed;inset:0;z-index:2147483645;pointer-events:none;font-family:Arial,Microsoft JhengHei,sans-serif';
    root.innerHTML = `<div data-mt-toolbar style="position:fixed;display:flex;align-items:center;gap:3px;padding:4px 5px;background:#d8dde2;border:1px solid #6f7883;box-shadow:0 5px 18px rgba(0,0,0,.42);pointer-events:auto;color:#111;font-size:12px;white-space:nowrap">
    <select data-mt-font title="字型" style="height:25px;width:118px"><option>Arial</option><option>Microsoft JhengHei</option><option>Calibri</option><option>Times New Roman</option><option>monospace</option></select>
    <input data-mt-size title="字高" type="number" min="1" step="0.5" style="height:23px;width:55px" />
    <button data-mt-bold title="粗體" type="button" style="height:25px;min-width:27px"><b>B</b></button><button data-mt-italic title="斜體" type="button" style="height:25px;min-width:27px"><i>I</i></button><button data-mt-under title="底線" type="button" style="height:25px;min-width:27px"><u>U</u></button>
    <span style="width:1px;height:20px;background:#8b949e"></span>
    <button data-mt-align="left" title="靠左" type="button" style="height:25px;min-width:28px">≡</button><button data-mt-align="center" title="置中" type="button" style="height:25px;min-width:28px">≡</button><button data-mt-align="right" title="靠右" type="button" style="height:25px;min-width:28px">≡</button>
    <select data-mt-spacing title="行距" style="height:25px;width:62px"><option value="1">1.0x</option><option value="1.25">1.25x</option><option value="1.5">1.5x</option><option value="2">2.0x</option><option value="2.5">2.5x</option></select>
    <label title="ByLayer" style="display:flex;align-items:center;gap:2px"><input data-mt-bylayer type="checkbox">ByLayer</label><input data-mt-color title="文字顏色" type="color" style="width:29px;height:25px;padding:1px" />
    <button data-mt-cancel type="button" style="height:25px;padding:0 8px">取消</button><button data-mt-ok type="button" style="height:25px;padding:0 10px;background:#4b6f91;color:#fff;border:1px solid #31506c">確定</button>
  </div><div data-mt-box style="position:fixed;border:1px solid #dce6ef;background:rgba(0,0,0,.08);pointer-events:auto;overflow:hidden"><div data-mt-editor contenteditable="true" spellcheck="false" style="width:100%;height:100%;box-sizing:border-box;outline:0;padding:2px 3px;white-space:pre-wrap;overflow:auto;caret-color:#fff"></div></div>`;
    document.body.appendChild(root);
    const toolbar = root.querySelector('[data-mt-toolbar]'),
      box = root.querySelector('[data-mt-box]'),
      ed = root.querySelector('[data-mt-editor]'),
      font = root.querySelector('[data-mt-font]'),
      size = root.querySelector('[data-mt-size]'),
      bold = root.querySelector('[data-mt-bold]'),
      italic = root.querySelector('[data-mt-italic]'),
      under = root.querySelector('[data-mt-under]'),
      spacing = root.querySelector('[data-mt-spacing]'),
      color = root.querySelector('[data-mt-color]'),
      byLayer = root.querySelector('[data-mt-bylayer]');
    box.style.left = sr.left + 'px';
    box.style.top = sr.top + 'px';
    box.style.width = sr.width + 'px';
    box.style.height = sr.height + 'px';
    const tw = Math.min(window.innerWidth - 12, 690),
      tx = Math.max(6, Math.min(sr.left, window.innerWidth - tw - 6)),
      ty = Math.max(6, sr.top - 37);
    toolbar.style.left = tx + 'px';
    toolbar.style.top = ty + 'px';
    if (![...font.options].some(o => o.value === fmt.font)) {
      const op = document.createElement('option');
      op.value = fmt.font;
      op.textContent = fmt.font;
      font.appendChild(op)
    }
    font.value = fmt.font;
    size.value = fmt.size;
    spacing.value = String(fmt.lineSpacing);
    if (![...spacing.options].some(o => o.value === spacing.value)) {
      const op = document.createElement('option');
      op.value = String(fmt.lineSpacing);
      op.textContent = String(fmt.lineSpacing) + 'x';
      spacing.appendChild(op);
      spacing.value = op.value
    }
    color.value = fmt.color;
    byLayer.checked = fmt.byLayer;
    ed.innerText = fmt.text;
    let align = fmt.align;
    const setOn = (b, on) => {
      b.classList.toggle('on', on);
      b.style.background = on ? '#7898b4' : ''
    };
    setOn(bold, fmt.bold);
    setOn(italic, fmt.italic);
    setOn(under, fmt.underline);
    const sync = () => {
      fmt.font = font.value;
      fmt.size = Number(size.value) || 22;
      fmt.bold = bold.classList.contains('on');
      fmt.italic = italic.classList.contains('on');
      fmt.underline = under.classList.contains('on');
      fmt.align = align;
      fmt.lineSpacing = Number(spacing.value) || 1.25;
      fmt.color = byLayer.checked ? (S.state.color || '#1E2A38') : color.value;
      icadMTextApplyEditorStyle(ed, fmt);
      root.querySelectorAll('[data-mt-align]').forEach(b => b.style.background = b.dataset.mtAlign === align ? '#7898b4' : '')
    };
    [font, size, spacing, color, byLayer].forEach(x => x.addEventListener('input', sync));
    bold.onclick = () => {
      setOn(bold, !bold.classList.contains('on'));
      sync()
    };
    italic.onclick = () => {
      setOn(italic, !italic.classList.contains('on'));
      sync()
    };
    under.onclick = () => {
      setOn(under, !under.classList.contains('on'));
      sync()
    };
    root.querySelectorAll('[data-mt-align]').forEach(b => b.onclick = () => {
      align = b.dataset.mtAlign;
      sync();
      ed.focus()
    });
    root.querySelector('[data-mt-ok]').onclick = () => icadMTextClose(true);
    root.querySelector('[data-mt-cancel]').onclick = () => icadMTextClose(false);
    ed.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        e.preventDefault();
        icadMTextClose(false)
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        icadMTextClose(true)
      }
    });
    icadMTextSession = {
      root,
      editor: ed,
      font,
      size,
      bold,
      italic,
      underline: under,
      spacing,
      color,
      byLayer,
      get align() {
        return align
      },
      set align(v) {
        align = v
      },
      onCommit,
      onCancel,
      rectWorld,
      unregisterKeyboard: null
    };
    if (window.__iCAD_INPUT_ROUTER_V1__?.register) icadMTextSession.unregisterKeyboard = window.__iCAD_INPUT_ROUTER_V1__.register('mtext-editor-keyboard', e => {
      const ss = icadMTextSession;
      if (!ss || !ss.root.contains(e.target)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        icadMTextClose(false);
        return true
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        icadMTextClose(true);
        return true
      }
    }, 'capture', 10000);
    sync();
    setTimeout(() => {
      ed.focus();
      const r = document.createRange();
      r.selectNodeContents(ed);
      r.collapse(false);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r)
    }, 0);
    log('MTEXT: in-place editor active · Ctrl+Enter complete · Esc cancel');
  }
  G.icadOpenMTextEditor = icadOpenMTextEditor;
  G.icadMTextWorldRect = icadMTextWorldRect;
  G.icadMTextObjectRect = icadMTextObjectRect;

  const UI096_ICON_OVERRIDES = {
    TRIM: `<svg class="icad-tool-svg icad-optical-critical" viewBox="1.5 1.5 21 21" aria-hidden="true" focusable="false"><circle class="a" cx="6.25" cy="8.25" r="1.8"/><circle class="a" cx="6.25" cy="15.75" r="1.8"/><circle class="yf" cx="9.2" cy="12" r="1.05"/><path class="i" d="M7.8 9.2L19.3 15.85M7.8 14.8L19.3 8.15"/><path class="a" d="M8.6 10.65L11.55 12 8.6 13.35"/></svg>`,
    EXTEND: `<svg class="icad-tool-svg icad-optical-critical" viewBox="1.5 1.5 21 21" aria-hidden="true" focusable="false"><path class="i" d="M19.5 4.5V19.5M4.5 15.5H12.5"/><path class="d" d="M12.5 15.5H19.2"/><path class="a" d="M16.3 13.7L19.2 15.5L16.3 17.3"/></svg>`,
    DIVIDE: `<svg class="icad-tool-svg icad-optical-critical" viewBox="1.5 1.5 21 21" aria-hidden="true" focusable="false"><path class="i" d="M4.5 18.5L19.5 5.5"/><path class="y" d="M7.15 17.6L4.65 14.75M11.9 13.5L9.4 10.65M16.65 9.4L14.15 6.55"/></svg>`,
    ROTATE: `<svg class="icad-tool-svg icad-optical-critical" viewBox="1.5 1.5 21 21" aria-hidden="true" focusable="false"><circle class="i" cx="11.5" cy="12.5" r="6"/><path class="a" d="M15.2 6.8A7.3 7.3 0 0 1 19 12.5"/><path class="a" d="M15.1 4.7L15.25 8.25L11.85 7.45"/></svg>`,
    EXPLODE: `<svg class="icad-tool-svg icad-optical-critical" viewBox="1.5 1.5 21 21" aria-hidden="true" focusable="false"><path class="i" d="M5 9V5H9M15 5H19V9M19 15V19H15M9 19H5V15"/><path class="a" d="M12 7.5V10.3M12 13.7V16.5M7.5 12H10.3M13.7 12H16.5"/><circle class="yf" cx="12" cy="12" r=".95"/></svg>`
  };
  const UI096_SPARSE = new Set(['LINE', 'XLINE', 'ARC', 'SPLINE', 'ELLIPSEARC', 'BREAKPOINT', 'BREAK', 'BLEND', 'LEADER']);
  const UI096_DENSE = new Set(['TABLE', 'HATCH', 'GRADIENT', 'ARRAY', 'OSNAPSET', 'DIMSTYLE']);
  const UI096_OSNAP = new Set(['OTRACK', 'TT', 'FROM', 'ENDPOINT', 'MIDPOINT', 'INTERSECTION', 'APPINT', 'EXTENSION', 'CENTER', 'QUADRANT', 'TANGENT', 'PERP', 'PARALLEL', 'INSERTSNAP', 'NODE', 'NEAREST', 'NON', 'OSNAPSET']);

  function ui096OpticalIcons() {
    const reg = window.__iCAD_ICON_REGISTRY_V1__;
    if (reg?.registerFactoryCommandVariant) {
      for (const [cmd, svg] of Object.entries(UI096_ICON_OVERRIDES)) {
        try {
          reg.registerFactoryCommandVariant(cmd, svg, `UI096_ICON_OVERRIDES.${cmd}`)
        } catch (e) {
          window.__iCAD_ERROR_CHANNEL_V1__?.report('065-ui-polish-v18-v20:266', e)
        }
      }
      reg.hydrateSide?.()
    }
    document.querySelectorAll('.side .tool').forEach(btn => {
      const cmd = String(btn.dataset.cmd || '').toUpperCase();
      const svg = btn.querySelector('.icad-tool-svg');
      if (!svg || svg.classList.contains('icad-system-user-asset')) return;
      svg.removeAttribute('data-metric-normalized');
      svg.dataset.opticalV096 = '1';
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      if (UI096_OSNAP.has(cmd)) svg.setAttribute('viewBox', '1.5 1.5 21 21');
      else if (UI096_DENSE.has(cmd)) svg.setAttribute('viewBox', '.8 .8 22.4 22.4');
      else if (UI096_SPARSE.has(cmd)) svg.setAttribute('viewBox', '2 2 20 20');
      else if (!UI096_ICON_OVERRIDES[cmd]) svg.setAttribute('viewBox', '1.5 1.5 21 21');
    });
    document.querySelectorAll('#topbar .icad-overview-icon-button .icad-tool-svg').forEach(svg => {
      svg.removeAttribute('data-metric-normalized');
      svg.dataset.opticalV096 = '1';
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    });
  }
  const UI098_OSNAP_MAIN = new Set(['OTRACK', 'TT', 'FROM', 'ENDPOINT', 'MIDPOINT', 'INTERSECTION', 'APPINT', 'EXTENSION', 'CENTER', 'QUADRANT', 'TANGENT', 'PERP', 'PARALLEL', 'INSERTSNAP', 'NODE', 'NEAREST', 'NON', 'OSNAPSET']);
  const UI098_DIM_MAIN = new Set(['DIMLINEAR', 'DIMALIGNED', 'LEADER', 'CENTERMARK', 'DIMSTYLE']);

  function ui098UnionBBox(nodes) {
    let x1 = Infinity,
      y1 = Infinity,
      x2 = -Infinity,
      y2 = -Infinity,
      ok = false;
    nodes.forEach(n => {
      try {
        const b = n.getBBox();
        if (!b || (!b.width && !b.height)) return;
        x1 = Math.min(x1, b.x);
        y1 = Math.min(y1, b.y);
        x2 = Math.max(x2, b.x + b.width);
        y2 = Math.max(y2, b.y + b.height);
        ok = true
      } catch (e) {
        /* 合理忽略：逐元素量測探測，失敗跳過該元素 */
      }
    });
    return ok ? {
      x: x1,
      y: y1,
      width: x2 - x1,
      height: y2 - y1
    } : null;
  }

  function ui098GridCenterIcons() {
    document.querySelectorAll('.side .tool').forEach(btn => {
      const cmd = String(btn.dataset.cmd || '').toUpperCase(),
        svg = btn.querySelector('.icad-tool-svg');
      if (!svg) return;
      svg.style.removeProperty('--icad-opt-x');
      svg.style.removeProperty('--icad-opt-y');
      if (!UI098_OSNAP_MAIN.has(cmd) && !UI098_DIM_MAIN.has(cmd)) return;
      const vb = svg.viewBox?.baseVal;
      if (!vb || !vb.width || !vb.height) return;
      let nodes;
      if (UI098_OSNAP_MAIN.has(cmd)) nodes = [...svg.querySelectorAll('.i,.a,.d')];
      else nodes = [...svg.querySelectorAll('.i,.a,.d,.y,.yf')];
      const b = ui098UnionBBox(nodes);
      if (!b) return;
      const cx = b.x + b.width / 2,
        cy = b.y + b.height / 2,
        targetX = vb.x + vb.width / 2,
        targetY = vb.y + vb.height / 2;
      const rect = svg.getBoundingClientRect(),
        sx = rect.width / vb.width,
        sy = rect.height / vb.height;
      let px = Math.round((targetX - cx) * sx),
        py = Math.round((targetY - cy) * sy);
      px = Math.max(-2, Math.min(2, px));
      py = Math.max(-2, Math.min(2, py));
      svg.style.setProperty('--icad-opt-x', px + 'px');
      svg.style.setProperty('--icad-opt-y', py + 'px');
      svg.dataset.gridCentered = '098';
      svg.dataset.gridDx = String(px);
      svg.dataset.gridDy = String(py);
    });
  }

  function ui095ClearCommandVisualState() {
    clearSnapMagnet?.('cancel');
    S.modelGripHover = null;
    if (typeof G.v313ClearHot === 'function') G.v313ClearHot();
    wrap?.classList.remove('icad-mtext-command-active');
    pick?.classList.remove('mtext-active');
    if (pick) pick.style.display = 'none';
    document.querySelectorAll('.side .tool.active,#topbar button.active').forEach(b => b.classList.remove('active'));
    const ae = document.activeElement;
    if (ae && ae.matches?.('.side .tool,#topbar button')) ae.blur();
  }
  const ui095CancelBase = R.cancelActiveCommandToSelect;
  R.cancelActiveCommandToSelect = function (msg = 'Cancel') {
    const out = ui095CancelBase(msg);
    ui095ClearCommandVisualState();
    return out
  };

  function makeHistoryButton(kind, svg, tip, action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'icad-top-btn ui20-history-btn icad-overview-icon-button';
    b.dataset.tip = tip;
    b.setAttribute('aria-label', tip);
    b.dataset.ui20History = kind;
    b.innerHTML = svg;
    b.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      action()
    }, true);
    return b
  }

  function patchHistory() {
    const top = document.getElementById('topbar');
    if (!top) return;
    let g = top.querySelector('.ui20-history-group');
    const healthy = g && g.querySelector('[data-ui20-history="UNDO"] svg') && g.querySelector('[data-ui20-history="REDO"] svg');
    if (!healthy) {
      if (g) g.remove();
      const viewport = top.querySelector('.ui11-viewport')?.closest('.icad-top-group');
      const file = top.querySelector('.icad-file-quick');
      const anchor = viewport || file;
      if (!anchor) return;
      g = document.createElement('span');
      g.className = 'icad-top-group ui20-history-group';
      g.append(makeHistoryButton('UNDO', UNDO_SVG, '復原 / UNDO', () => R.cadUndo()));
      g.append(makeHistoryButton('REDO', REDO_SVG, '重做 / REDO', () => R.cadRedo()));
      anchor.after(g);
    }
    const reg = window.__iCAD_ICON_REGISTRY_V1__;
    if (reg?.registerSystemButton) {
      try {
        reg.registerSystemButton({
          id: 'sys:top:UNDO',
          name: '復原',
          command: 'UNDO',
          tooltip: '復原 / UNDO',
          family: 'Top Toolbar',
          toolbar: 'Top Toolbar',
          selector: '[data-ui20-history=\"UNDO\"]',
          factoryRef: 'UI20.UNDO_SVG',
          factoryIcon: UNDO_SVG
        })
      } catch (e) {
        window.__iCAD_ERROR_CHANNEL_V1__?.report('065-ui-polish-v18-v20:336', e)
      }
      try {
        reg.registerSystemButton({
          id: 'sys:top:REDO',
          name: '重做',
          command: 'REDO',
          tooltip: '重做 / REDO',
          family: 'Top Toolbar',
          toolbar: 'Top Toolbar',
          selector: '[data-ui20-history=\"REDO\"]',
          factoryRef: 'UI20.REDO_SVG',
          factoryIcon: REDO_SVG
        })
      } catch (e) {
        window.__iCAD_ERROR_CHANNEL_V1__?.report('065-ui-polish-v18-v20:337', e)
      }
      reg.hydrateTop?.();
    }
    const layer = document.getElementById('TOP_LAYER_MANAGER')?.closest('.icad-top-group');
    if (layer) layer.classList.add('ui20-properties-start');
  }

  function patchStatus() {
    const os = document.getElementById('OSNAP'),
      ot = document.getElementById('OTRACK');
    if (os) os.setAttribute('aria-label', '物件鎖點');
    if (ot) ot.setAttribute('aria-label', '物件追蹤');
    document.querySelectorAll('.status .toggle,.status .layouttab').forEach(b => {
      b.classList.remove('ui20-cjk2', 'ui20-cjk3', 'ui20-cjk4');
      const t = String(b.textContent || '').trim().replace(/[\s▼△▽]+/g, '');
      const c = [...t].filter(ch => /[\u3400-\u9fff]/.test(ch)).length;
      if (c >= 2 && c <= 4) b.classList.add('ui20-cjk' + c)
    });
  }

  function apply() {
    patchHistory();
    patchStatus();
    requestAnimationFrame(() => {
      ui096OpticalIcons();
      requestAnimationFrame(ui098GridCenterIcons)
    });
    const h = document.getElementById('history');
    if (h && (/UI Polish|Compatibility ready|Auto Drawing Engine|ready ·/.test(h.textContent || ''))) h.textContent = '指令: Ready.';
    const hint = document.querySelector('.cmdhint');
    if (hint) hint.textContent = '';
  }
  window.__iCADRegisterTopbarEnsure('ui-v20', apply);
  apply();
  const title = document.querySelector('.doc-title');
  if (title) title.textContent = 'ICAD 3.2 R3';
  const badge = document.querySelector('.badge');
  if (badge) badge.textContent = '';
  document.title = 'ICAD 3.2 R3 | UI20 Compatibility';
  window.__iCAD_UI_POLISH_V20__ = {
    version: UI20,
    apply,
    state: () => ({
      undo: !!document.querySelector('[data-ui20-history="UNDO"]'),
      redo: !!document.querySelector('[data-ui20-history="REDO"]'),
      osnapWidth: document.getElementById('OSNAP')?.getBoundingClientRect().width || 0,
      otrackWidth: document.getElementById('OTRACK')?.getBoundingClientRect().width || 0,
      commandFont: getComputedStyle(document.querySelector('.command')).fontSize,
      sideIcon: getComputedStyle(document.querySelector('.side .tool .icad-tool-svg')).width,
      menuHeight: document.querySelector('.menubar')?.getBoundingClientRect().height || 0,
      topHeight: document.getElementById('topbar')?.getBoundingClientRect().height || 0,
      rightRail: document.querySelector('.right')?.getBoundingClientRect().width || 0,
      gridCentered: document.querySelectorAll('[data-grid-centered="098"]').length,
      leftTop: document.querySelector('.left .tool')?.getBoundingClientRect().top || 0,
      rightTop: document.querySelector('.right .tool')?.getBoundingClientRect().top || 0
    })
  };

})();
