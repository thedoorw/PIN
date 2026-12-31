// 093-08 Command start, core hooks, keyboard/canvas input, registration,
// public API. Split from 093-command-interaction-v01.js (stmts 294-335).
import {
  __ICAD_CMD_PASS,
  __iCADRegisterCommandModule,
  activeEditObjects,
  applyObjectTrack,
  applyPolarTrack,
  beginTemporaryTrackingPoint,
  cloneObj,
  coord,
  dist,
  draftingAppSettings,
  draftingReferencePoint,
  eraseObjectProtected,
  geometryTolerance,
  historyRollback,
  hit,
  layoutWrd,
  log,
  mouse,
  rankSnapCandidates,
  rememberOsnapTrack,
  resetPolygonCommandState,
  resolveSnapMagnet,
  scr,
  selbox,
  showTrackGuides,
  snapGrid,
  snapMagnetConfig,
  snapMagnetState,
  snapModeAllowed,
  snaplabel,
  snapmark,
  spaceLabel,
  wrap,
  wrd
} from '../platform/core/core.js';
import {
  G,
  R,
  S
} from '../platform/core/state.js';
import {
  CI,
  active,
  commandEl,
  core,
  historyEl,
  historyToggle,
  inputEl
} from './093-00-context.js';
import {
  COMMANDS,
  COMMAND_ALIASES,
  HISTORY_LIMIT_V01,
  VERSION,
  blockCoreApi,
  clonePoint,
  currentOptions,
  inquiryApi,
  record,
  records,
  renderHistoryPanel
} from './093-01-shell-options.js';
import {
  beginFromOverride,
  cancel,
  clearVisualTransient,
  lineSegment,
  osnapControlPointPrompt,
  parseOption,
  parsePoint,
  plineBuildObject,
  plineCurrentPoint,
  promptState,
  renderPlineWidthProfiles,
  tangentArcSegment
} from './093-02-prompt-session.js';
import {
  D1,
  V05,
  dimChainable,
  dimIsCommand,
  dimPreview,
  offsetStateGapType,
  offsetStateLayer,
  v05ExplodeParts,
  v05OffsetSolve,
  v05RectObject,
  v05Styled,
  v05XlineAngleDirection,
  v05XlineUcsAxis
} from './093-03-dim-draw-offset.js';
import {
  TE_EPS,
  V03_MODIFY_STATE,
  teApplyBulkSelection,
  teGetEdgeMode,
  v03BreakAtPointSolve,
  v03BreakSolve,
  v03CaptureStretchSelection,
  v03ChamferOptions,
  v03ChamferPairSolve,
  v03ChamferPolylineSolve,
  v03FilletPairSolve,
  v03FilletPolylineSolve,
  v03MirrorResult,
  v03StretchResult
} from './093-04-trim-modify.js';
import {
  V04,
  polygonFromEdge,
  v04EditSelectedHatch,
  v04FreehandFinish,
  v04RevPreview,
  v05BlendEligible,
  v05BlendSolve,
  v05PaperLineObject
} from './093-05-hatch-selection-draw.js';
import {
  acceptPoint,
  invokeOption
} from './093-06-dispatch-accept.js';
import {
  enter,
  submit
} from './093-07-dispatch-submit.js';

function start(command, source = 'mode') {
  const c = COMMAND_ALIASES.get(String(command || '').trim().toUpperCase()) || String(command || '').trim().toUpperCase();
  if (!COMMANDS.has(c)) return false;
  if (CI.session) {
    if (CI.session.command === c) return true;
    cancel('replaced by another command')
  }
  clearVisualTransient();
  const selectionModify = ['MOVE', 'COPY', 'ROTATE', 'SCALE', 'MIRROR', 'STRETCH', 'ARRAY', 'ARRAYRECT', 'ARRAYPOLAR', 'ARRAYPATH'].includes(c),
    mirrorStartArr = c === 'MIRROR' ? activeEditObjects() : null,
    mirrorStartEditIds = c === 'MIRROR' ? [...S.selected].filter(i => {
      const o = mirrorStartArr[i];
      return !!o && !R.isObjectLocked(o) && !eraseObjectProtected(o)
    }) : null,
    stage = c === 'POLYGON' ? 'SIDES' : c === 'CIRCLE' ? 'CIRCLE_CENTER' : c === 'ARC' ? 'ARC_START' : c === 'POINT' ? 'POINT_LOCATION' : (c === 'ELLIPSE' || c === 'ELLIPSEARC') ? 'ELLIPSE_AXIS1' : c === 'SPLINE' ? 'SPLINE_FIRST' : c === 'XLINE' ? 'XLINE_FIRST' : c === 'RECT' ? 'RECT_FIRST' : c === 'DIMLINEAR' || c === 'DIMALIGNED' ? 'DIM_LINEAR_FIRST' : c === 'DIMANGULAR' ? 'DIM_ANGULAR_SELECT1' : c === 'DIMRADIUS' || c === 'DIMDIAMETER' ? 'DIM_RADIAL_SELECT' : c === 'DIMARC' ? 'DIM_ARC_SELECT' : c === 'DIMORDINATE' ? 'DIM_ORDINATE_FEATURE' : c === 'DIMCONTINUE' || c === 'DIMBASELINE' ? 'DIM_CHAIN_BASE' : c === 'TEXT' ? 'TEXT_INSERT' : c === 'MTEXT' ? 'MTEXT_FIRST' : c === 'LEADER' ? 'LEADER_FIRST' : c === 'CENTERMARK' ? 'CENTERMARK_SELECT' : c === 'OFFSET' ? 'OFFSET_DISTANCE' : c === 'TRIM' ? 'TRIM_BOUNDARY' : c === 'EXTEND' ? 'EXTEND_BOUNDARY' : c === 'JOIN' ? 'SELECT' : c === 'BLEND' ? 'BLEND_FIRST' : c === 'EXPLODE' ? 'SELECT' : c === 'BREAK' ? 'BREAK_SELECT' : c === 'BREAKATPOINT' ? 'BREAKATPOINT_SELECT' : c === 'DIVIDE' ? 'DIVIDE_SELECT' : c === 'FILLET' ? 'FILLET_FIRST' : c === 'CHAMFER' ? 'CHAMFER_FIRST' : c === 'HATCH' ? 'HATCH_PICK' : c === 'REVCLOUD' ? 'REV_RECT_FIRST' : c === 'ARRAYEDIT' ? 'ARRAYEDIT_SELECT' : ['ARRAY', 'ARRAYRECT', 'ARRAYPOLAR', 'ARRAYPATH'].includes(c) ? 'SELECT' : selectionModify ? ((c === 'MIRROR' ? mirrorStartEditIds.length : S.selected.size) ? (c === 'MIRROR' ? 'MIRROR_FIRST' : 'BASE') : 'SELECT') : 'FIRST';
  CI.session = {
    command: c,
    stage,
    points: [],
    lineStart: null,
    lineCommittedIds: [],
    lineHistoryFloor: S.undoStack.length,
    lineContinueKind: null,
    lineContinueSourceId: null,
    lineContinueDelta: null,
    createdIndices: [],
    transactionOpen: false,
    error: '',
    source,
    sideCount: null,
    polygonMode: 'INSCRIBED',
    center: null,
    edgeFirst: null,
    base: null,
    copySource: null,
    copyCount: 0,
    transformCopy: false,
    referenceP1: null,
    referenceAngle: null,
    referenceLength: null,
    selectionInitial: [...S.selected],
    selectionSnapshots: [],
    selectionOp: 'ADD',
    selectionWindowKind: null,
    selectionBoxFirst: null,
    editIds: c === 'MIRROR' ? mirrorStartEditIds : [...S.selected].filter(i => S.objects[i] && !R.isObjectLocked(S.objects[i])),
    stretchMap: {},
    plineStart: null,
    plineSegments: [],
    plineMode: 'LINE',
    plineWidth: 0,
    plinePendingWidths: null,
    pendingWidthKind: null,
    pendingWidthStartInput: null,
    pendingWidthReturn: null,
    lastSegmentLength: null,
    plineEntryTangent: {
      x: 1,
      y: 0
    },
    mirrorP1: null,
    mirrorP2: null,
    targetIndex: null,
    breakFirst: null,
    joinSourceId: null,
    joinSourceSnapshot: null,
    joinWorkflow: 'AUTO',
    firstEntity: null,
    firstPick: null,
    filletRadius: Math.max(0, Number(V03_MODIFY_STATE.filletRad ?? window.__iCAD_GEOMETRY_OPTIONS__?.state?.fillet?.radius ?? S.filletRadius ?? 0) || 0),
    trimMode: Number(V03_MODIFY_STATE.trimMode) !== 0,
    multiple: false,
    returnStage: null,
    localGeometrySnapshots: [],
    localHistoryFloor: S.undoStack.length,
    shiftCorner: false,
    chamferMethod: Number(V03_MODIFY_STATE.chamMode) === 1 ? 'ANGLE' : 'DISTANCE',
    chamferDistance1: Math.max(0, Number((Number(V03_MODIFY_STATE.chamMode) === 1 ? V03_MODIFY_STATE.chamferC : V03_MODIFY_STATE.chamferA) ?? S.chamferDistance ?? 0) || 0),
    chamferDistance2: Math.max(0, Number(V03_MODIFY_STATE.chamferB ?? S.chamferDistance ?? 0) || 0),
    chamferAngle: Math.max(0, Number(V03_MODIFY_STATE.chamferD ?? 45)),
    hatchPattern: 'ANSI31',
    hatchPatternType: 'PREDEFINED',
    hatchAngle: 45,
    hatchScale: 1,
    hatchSpacing: 10,
    hatchColor: S.state.fill || S.state.color || '#FFFFFF',
    hatchGradientColor2: '#FFFFFF',
    hatchTransparency: 0,
    hatchAssociative: true,
    hatchIsland: 'NORMAL',
    hatchOrigin: {
      x: 0,
      y: 0
    },
    hatchRows: null,
    hatchRefs: [],
    hatchSeed: null,
    hatchReturn: 'HATCH_PICK',
    hatchEditTarget: null,
    revApprox: 12,
    revMin: 8,
    revMax: 16,
    revStyle: 'NORMAL',
    revDirection: 1,
    revPath: [],
    revClosed: false,
    revP1: null,
    revReturn: 'REV_RECT_FIRST',
    revEditTarget: null,
    revFreehand: [],
    revFreehandActive: false,
    circleCenter: null,
    circleP1: null,
    circleP2: null,
    circleTangents: [],
    circleRadius: null,
    arcStart: null,
    arcSecond: null,
    arcCenter: null,
    arcEnd: null,
    arcContinueTangent: null,
    arcContinueSourceId: null,
    ellipseAxis1: null,
    ellipseAxis2: null,
    ellipseCenter: null,
    ellipseRx: null,
    ellipseRy: null,
    ellipseRotation: 0,
    earcStart: null,
    splineMethod: 'FIT',
    splinePoints: [],
    splineClosed: false,
    xlineP1: null,
    xlineAngle: 0,
    xlineReferenceAngle: null,
    xlineVertex: null,
    xlineBisectStart: null,
    xlineOffsetDistance: 10,
    xlineThrough: false,
    xlineSource: null,
    rectFirst: null,
    rectRotation: (c === 'RECT' && typeof G.navUcsAngle === 'function' ? G.navUcsAngle() : 0),
    rectWidth: 0,
    rectChamfer1: 0,
    rectChamfer2: 0,
    rectFillet: 0,
    rectArea: null,
    rectAreaBy: 'LENGTH',
    rectDimLength: null,
    offsetDistance: 10,
    offsetThrough: false,
    offsetErase: false,
    offsetMultiple: false,
    offsetSource: null,
    boundaryIds: [],
    boundaryAll: false,
    edgeMode: teGetEdgeMode(),
    teChanged: 0,
    teRedoAvailable: 0,
    teHistoryFloor: S.undoStack.length,
    teShiftPick: false,
    teSelectionPurpose: null,
    teFencePoints: [],
    teCrossFirst: null,
    teImplicitQuickFence: false,
    teFreehandActive: false,
    arrayType: c === 'ARRAYPOLAR' ? 'POLAR' : c === 'ARRAYPATH' ? 'PATH' : 'RECT',
    arraySourceIds: [],
    arrayBase: null,
    arrayCenter: null,
    arrayRows: 3,
    arrayCols: 3,
    arrayRowSpacing: S.grid * 2,
    arrayColSpacing: S.grid * 2,
    arrayItems: 6,
    arrayFillAngle: 360,
    arrayAngleBetween: 60,
    arrayAngleMode: 'FILL',
    arrayRotateItems: true,
    arrayAssociative: !!S.icadArrayAssociativity,
    arrayPathId: null,
    arrayPathSnapshot: null,
    arrayMethod: 'DIVIDE',
    arrayPathSpacing: S.grid * 2,
    arrayFillEntirePath: true,
    arrayAlignItems: true,
    arrayUnitP1: null,
    arrayRectTotalRow: null,
    arrayTangentP1: null,
    arrayTangentDirectionAngle: null,
    arrayEditIndex: null,
    arrayEditTempRow: null,
    arrayEditPendingPatch: null,
    arrayEditPreviewObject: null,
    blendFirst: null,
    blendContinuity: 'TANGENT',
    dimP1: null,
    dimP2: null,
    dimRef1: null,
    dimRef2: null,
    dimSourceId: null,
    dimSourcePick: null,
    dimSourceSegmentIndex: null,
    dimReturnStage: null,
    dimAxis: 'AUTO',
    dimRotation: null,
    dimTextOverride: '',
    dimTextAngle: null,
    dimTextMode: null,
    dimObj1: null,
    dimObj2: null,
    dimVertex: null,
    dimCircleP1: null,
    dimCircleP2: null,
    dimFeature: null,
    dimFeatureRef: null,
    dimOrdinateAxis: 'AUTO',
    dimBaseId: null,
    dimOriginalBaseId: null,
    dimChainIndex: 1,
    dimCreated: 0,
    dimHistoryFloor: S.undoStack.length,
    dimLastCommittedId: null,
    textStyle: S.textStyles?.current || 'Standard',
    textHeight: Math.max(.1, Number(S.state.textSize) || 22),
    textRotation: ((c === 'TEXT' || c === 'MTEXT') && typeof G.navUcsAngle === 'function' ? G.navUcsAngle() : 0),
    textJustification: 'LEFT',
    textPoint: null,
    textAlignPoint: null,
    mtextFirst: null,
    leaderPoints: [],
    leaderPathType: 'STRAIGHT',
    leaderArrowEnabled: true,
    leaderReturnStage: 'LEADER_NEXT',
    centerMarkCreated: 0,
    annotationEditorOpen: false,
    annotationHistoryFloor: S.undoStack.length,
    startedAt: Date.now()
  };
  if (c === 'OFFSET') {
    const od = Number(S.offsetDistance);
    CI.session.offsetThrough = Number.isFinite(od) && od < 0;
    CI.session.offsetDistance = Number.isFinite(od) && od >= 0 ? od : Math.max(V05.EPS * 100, 20);
    CI.session.offsetErase = typeof G.v313State !== 'undefined' && G.v313State ? !!G.v313State.offsetErase : false;
    CI.session.offsetLayerMode = offsetStateLayer();
    CI.session.offsetGapType = offsetStateGapType();
    CI.session.offsetSourceId = null;
    CI.session.offsetSource = null;
    CI.session.offsetSourceSnapshot = null;
    CI.session.offsetMultipleCounts = {
      positive: 0,
      negative: 0
    };
    CI.session.offsetChanged = 0;
    CI.session.offsetRedoAvailable = 0;
    CI.session.offsetHistoryFloor = S.undoStack.length;
    CI.session.offsetUndoMeta = [];
    CI.session.offsetLastSolve = null
  }
  if (['TRIM', 'EXTEND'].includes(c)) {
    S.selected.clear();
    if (CI.teGetTrimExtendMode()) {
      CI.session.stage = c + '_TARGET';
      CI.session.boundaryAll = true
    } else {
      CI.session.stage = c + '_BOUNDARY';
      CI.session.boundaryAll = false
    }
  }
  if (c === 'DIMCONTINUE' || c === 'DIMBASELINE') {
    const q = D1?.last?.();
    if (dimChainable(q)) {
      CI.session.dimBaseId = q.entityId;
      CI.session.dimOriginalBaseId = q.entityId;
      CI.session.stage = 'DIM_CHAIN_NEXT'
    } else CI.session.stage = 'DIM_CHAIN_BASE'
  }
  if (c === 'STRETCH' && S.selected.size) v03CaptureStretchSelection([...S.selected], null, 'Individual');
  if (c === 'POLYGON') resetPolygonCommandState(true);
  const B = blockCoreApi();
  if (B?.isCommand?.(c)) B.initSession?.(CI.session);
  CI.lastPromptSignature = '';
  record('command', `Command: ${c}`);
  CI.syncLegacyTransient();
  CI.render();
  return true
}

function onModeAfter(next) {
  const rawMode = String(next || '').toUpperCase(),
    c = rawMode === 'BREAKPOINT' ? 'BREAKATPOINT' : rawMode;
  if (CI.internalMode) return;
  if (COMMANDS.has(c)) {
    if (!CI.session || CI.session.command !== c) start(c, 'mode');
    return
  }
  if (CI.session) {
    const old = CI.session.command;
    try {
      blockCoreApi()?.cancelSession?.(CI.session, `mode changed to ${c||'SELECT'}`)
    } catch (_) {
      /* 合理忽略：暫態清理，失敗不影響圖面 */
    }
    if (S.historyPending && CI.session.transactionOpen) historyRollback();
    record('cancel', `${old}: mode changed to ${c||'SELECT'}`);
    CI.session = null;
    CI.lastPromptSignature = '';
    clearVisualTransient();
    CI.render()
  }
}

function onCoreCommand(ctx) {
  const raw = String(ctx.raw ?? ctx.text ?? '').trim(),
    head = String(ctx.head || raw.split(/\s+/)[0] || '').toUpperCase(),
    target = COMMAND_ALIASES.get(head);
  if (['ENDPOINT', 'MIDPOINT', 'CENTER', 'QUADRANT', 'NODE', 'NEAREST', 'INTERSECTION', 'APPINT', 'EXTENSION', 'TANGENT', 'PERP', 'PARALLEL', 'INSERTSNAP'].includes(head)) {
    if (CI.session && ['point', 'point-or-angle', 'distance-or-point', 'angle-or-point'].includes(String(promptState()?.inputType || '').toLowerCase())) {
      R.v31SetOsnapOverride(head);
      return core.HANDLED
    }
    if (CI.session) CI.setError(head + ' is available only while a command is requesting a point.');
    else log(head + ': available only while a command is requesting a point');
    return core.HANDLED
  }
  const pointPrompt = osnapControlPointPrompt();
  if (head === 'FROM') {
    if (!pointPrompt) {
      if (CI.session) CI.setError('FROM is available only while a command is requesting a point.');
      else log('FROM: available only while a command is requesting a point');
      return core.HANDLED
    }
    beginFromOverride();
    return core.HANDLED
  }
  if (head === 'NON') {
    if (!pointPrompt) {
      if (CI.session) CI.setError('None is available only while a command is requesting a point.');
      else log('OSNAP override: None is available only while a command is requesting a point');
      return core.HANDLED
    }
    R.v31SetOsnapOverride('NON');
    return core.HANDLED
  }
  if (head === 'OSNAPSET') {
    R.openOsnapPanel();
    log('Object Snap Settings: persistent panel');
    return core.HANDLED
  }
  if (head === 'TT') {
    beginTemporaryTrackingPoint();
    return core.HANDLED
  }
  if (['DIMASSOC', 'DIMCONTINUEMODE', 'DIMTXT', 'DIMASZ', 'DIMEXO', 'DIMEXE', 'DIMDLI', 'DIMGAP', 'DIMDEC'].includes(head) && D1?.systemVariable) {
    D1.systemVariable(head, raw.split(/\s+/).slice(1));
    return core.HANDLED
  }
  if (target) {
    if (CI.session && CI.session.command !== target) cancel('replaced by another command');
    CI.internalMode = true;
    try {
      R.setMode(target)
    } finally {
      CI.internalMode = false
    }
    start(target, 'command');
    if (head === 'HATCHEDIT') v04EditSelectedHatch();
    return core.HANDLED
  }
  if (CI.session) {
    submit(raw, 'commandline');
    return core.HANDLED
  }
  return core.PASS
}

function consume(e) {
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation?.();
  return core.HANDLED
}

function dynamicInputRaw() {
  try {
    if (typeof G.v313DynValue === 'undefined' || typeof G.v313DynAngle === 'undefined') return '';
    let raw = G.v313DynValue.value.trim();
    if (G.v313DynAngle.style.display !== 'none') {
      const a = G.v313DynAngle.value.trim();
      if (!a) return '';
      raw = '@' + raw + '<' + a
    }
    const hasBase = !!(S.v31GripSession || S.mirrorP1 || S.opBase || S.basePoint || (S.polyPoints && S.polyPoints.length) || (S.arcPoints && S.arcPoints.length) || (S.dimPoints && S.dimPoints.length));
    if (hasBase && G.v313State.dynPiCoords === 0 && !/^[@#]/.test(raw) && /^[-+]?(?:\d+(?:\.\d*)?|\.\d+),[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) raw = '@' + raw;
    return raw
  } catch (e) {
    return ''
  }
}

function onKeydown(e) {
  const target = e.target,
    editing = target === inputEl;
  if (CI.session?.annotationEditorOpen && target?.closest?.('#ICAD_MTEXT_EDITOR')) return false;
  const dynEditing = (typeof G.v313DynValue !== 'undefined' && (target === G.v313DynValue || target === G.v313DynAngle));
  // Editable fields, modal dialogs and the property combobox own their
  // keystrokes (same exemption legacy-key-4957 got for MTEXT): Enter/Esc/
  // Ctrl+Z there must not submit/cancel/undo the command session.
  if (!editing && !dynEditing && target?.closest?.('input, textarea, select, [contenteditable], [aria-modal="true"], .u1-property-shell')) return false;
  // An active grip session owns Enter/Space/Esc (cycle/cancel in
  // legacy-key-9065); SELECT repeat-last must not preempt it.
  if (!editing && S.v31GripSession && ['Enter', ' ', 'Escape'].includes(e.key)) return false;
  if (CI.session) {
    if (dynEditing) {
      if (e.key === 'Escape') {
        try {
          G.v313HideDyn()
        } catch (_) {
          /* 合理忽略：暫態清理，失敗不影響圖面 */
        }
        cancel('Command cancelled');
        return consume(e)
      }
      if (e.key === 'Enter') {
        const raw = dynamicInputRaw();
        if (raw) {
          try {
            G.v313HideDyn()
          } catch (_) {
            /* 合理忽略：暫態清理，失敗不影響圖面 */
          }
          submit(raw, 'dynamic')
        } else CI.setError('Dynamic input is empty or invalid.');
        return consume(e)
      }
      return false
    }
    if (e.key === 'Escape') {
      cancel('Command cancelled');
      return consume(e)
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      const o = currentOptions().find(x => x.canonical === 'Undo' && x.enabled);
      if (o) invokeOption('Undo', 'keyboard');
      else CI.setError('Command Undo is unavailable at this step.');
      return consume(e)
    }
    if ((e.key === 'Enter' || (e.key === ' ' && !editing))) {
      const raw = editing ? inputEl.value : '';
      if (editing) inputEl.value = '';
      submit(raw, 'keyboard');
      return consume(e)
    }
    return false
  }
  if (editing && e.key === 'Enter' && S.mode === 'SELECT') {
    const raw = String(inputEl.value || '').trim();
    if (!raw) {
      if (typeof G.v31RepeatLast === 'function') G.v31RepeatLast();
      return consume(e)
    }
    const head = raw.split(/\s+/)[0].toUpperCase();
    if (COMMAND_ALIASES.has(head)) {
      inputEl.value = '';
      // Route through v31RunCommandInput so alias commands are recorded
      // in the ArrowUp history like non-alias commands (008 cmd handler).
      if (typeof R.v31RunCommandInput === 'function') R.v31RunCommandInput(raw);
      else R.cmd(raw);
      return consume(e)
    }
  }
  if (!editing && (e.key === 'Enter' || (e.key === ' ' && !e.shiftKey)) && S.mode === 'SELECT') {
    if (typeof G.v31RepeatLast === 'function') G.v31RepeatLast();
    return consume(e)
  }
  return false
}

function rawWorldFromEvent(e) {
  const r = wrap.getBoundingClientRect();
  return wrd(e.clientX - r.left, e.clientY - r.top)
}

function draftingSnapCoordinate(raw, referencePoint) {
  const p = {
    x: raw.x,
    y: raw.y
  };
  if (!S.flags.SNAP) return p;
  if (String(draftingAppSettings.snapType || 'GRID').toUpperCase() !== 'POLAR') return snapGrid(p);
  if (!S.flags.POLAR || !referencePoint) return p;
  const paperSpace = S.currentSpace === 'LAYOUT' && !S.viewportEdit,
    a = paperSpace ? {
      x: referencePoint.x,
      y: referencePoint.y
    } : G.navWorldToUcs(referencePoint),
    q = paperSpace ? p : G.navWorldToUcs(p),
    dx = q.x - a.x,
    dy = q.y - a.y,
    r = Math.hypot(dx, dy);
  if (r < 1e-9) return p;
  const inc = Math.max(1, Number(S.polarSettings.angle) || 45),
    deg = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360,
    near = Math.round(deg / inc) * inc,
    diff = Math.abs(((deg - near + 540) % 360) - 180);
  if (diff > 7.5) return p;
  const step = Math.max(1e-9, Number(S.draftingDocumentSettings.snapX) || 20),
    radius = Math.round(r / step) * step,
    t = near * Math.PI / 180,
    u = {
      x: a.x + Math.cos(t) * radius,
      y: a.y + Math.sin(t) * radius
    };
  return paperSpace ? u : G.navUcsToWorld(u)
}

function draftingResolveCoordinate(raw, opts = {}) {
  const acquire = opts.acquire !== false,
    referencePoint = opts.referencePoint || draftingReferencePoint();
  let snap = null,
    track = null,
    polar = null,
    ortho = null,
    pt = {
      x: raw.x,
      y: raw.y
    };
  if (acquire) snap = resolveSnapMagnet(raw, {
    referencePoint
  });
  const parallelInterlock = acquire && !!referencePoint && !S.flags.ORTHO && snapModeAllowed('PAR') && S.draftingTransient.parallelSources.length > 0;
  if (snap) {
    pt = cloneObj(snap.pt);
    rememberOsnapTrack(snap)
  } else if (acquire) {
    let constrained = (parallelInterlock && String(draftingAppSettings.snapType || 'GRID').toUpperCase() === 'POLAR') ? {
      x: raw.x,
      y: raw.y
    } : draftingSnapCoordinate(raw, referencePoint);
    track = parallelInterlock ? null : applyObjectTrack(constrained);
    if (track) pt = cloneObj(track.pt);
    else if (S.flags.ORTHO && referencePoint) {
      pt = G.navOrthoPoint(referencePoint, constrained);
      ortho = {
        pt: cloneObj(pt),
        type: 'ORTHO',
        origin: cloneObj(referencePoint)
      }
    } else if (!parallelInterlock && S.flags.POLAR && referencePoint) {
      const savedBase = S.basePoint;
      try {
        if (!S.basePoint) S.basePoint = referencePoint;
        polar = applyPolarTrack(constrained)
      } finally {
        S.basePoint = savedBase
      }
      pt = polar ? cloneObj(polar.pt) : constrained
    } else pt = constrained
  }
  const result = {
    pt,
    snap,
    track,
    polar,
    ortho,
    info: snap || track || polar || ortho || null,
    raw: {
      x: raw.x,
      y: raw.y
    },
    referencePoint: referencePoint ? cloneObj(referencePoint) : null
  };
  S.draftingTransient.lastResolved = result;
  return result
}

function draftingRenderAcquisition(result) {
  const info = result?.info,
    g = result?.pt;
  if (!info || !g) {
    if (snapmark) snapmark.style.display = 'none';
    if (snaplabel) snaplabel.style.display = 'none';
    showTrackGuides?.(null);
    return
  }
  const sp = scr(g),
    bits = Number(draftingAppSettings.autosnapBits) || 0;
  if (snapmark) {
    snapmark.style.left = sp.x + 'px';
    snapmark.style.top = sp.y + 'px';
    snapmark.className = 'snapmark ' + (info.type === 'CEN' ? 'center' : '');
    snapmark.style.display = (bits & 1) ? 'block' : 'none'
  }
  if (snaplabel) {
    snaplabel.textContent = info.type;
    snaplabel.style.left = sp.x + 'px';
    snaplabel.style.top = sp.y + 'px';
    snaplabel.style.display = (bits & 2) && window.__iCAD_UI_POLISH_V18__?.hints?.snapText !== false ? 'block' : 'none'
  }
  showTrackGuides?.(result.track)
}

function draftingCycleCandidate(step = 1) {
  const ranked = rankSnapCandidates((snapMagnetState.candidates || []).filter(c => c.screenDistance <= snapMagnetConfig.acquirePx));
  if (ranked.length < 2) return false;
  S.draftingTransient.cycleOffset = (S.draftingTransient.cycleOffset + step) % ranked.length;
  snapMagnetState.locked = null;
  return true
}
if (active) {
  G.draftingResolveCoordinate = draftingResolveCoordinate;
}
if (active) {
  G.draftingRenderAcquisition = draftingRenderAcquisition;
}
if (active) {
  G.draftingCycleCandidate = draftingCycleCandidate;
}

function resolveCommandCanvasPoint(e) {
  const raw = rawWorldFromEvent(e);
  R.cursor(e);
  const r = draftingResolveCoordinate(raw, {
    acquire: true,
    referencePoint: draftingReferencePoint()
  });
  draftingRenderAcquisition(r);
  mouse.w = clonePoint(r.pt);
  if (coord) coord.textContent = typeof G.navCoordText === 'function' ? G.navCoordText(r.pt) : `${spaceLabel()} ${r.pt.x.toFixed(1)}, ${r.pt.y.toFixed(1)} | ${Math.round(S.view.s*100)}%`;
  return clonePoint(r.pt)
}

function movePaperEventPoint(e) {
  const r = wrap.getBoundingClientRect(),
    sx = e.clientX - r.left,
    sy = e.clientY - r.top,
    p = layoutWrd(sx, sy);
  mouse.x = sx;
  mouse.y = sy;
  mouse.w = clonePoint(p);
  if (coord) coord.textContent = `LAYOUT ${p.x.toFixed(1)}, ${p.y.toFixed(1)} | ${Math.round(S.layoutView.s*100)}%`;
  return p
}

function onCanvasDown(e) {
  if (!CI.session || e.button !== 0 || !wrap.contains(e.target)) return;
  const paperAdapter = CI.v05PaperCommandContext(),
    I = inquiryApi(),
    B = blockCoreApi();
  if (paperAdapter && !['LINE', 'POINT', 'MOVE'].includes(CI.session.command) && !I?.isCommand?.(CI.session.command) && !B?.isCommand?.(CI.session.command)) return;
  const rawStages = new Set(['SELECT', 'SELECT_WINDOW_FIRST', 'SELECT_WINDOW_SECOND', 'CIRCLE_TTR1', 'CIRCLE_TTR2', 'CIRCLE_TTT1', 'CIRCLE_TTT2', 'CIRCLE_TTT3', 'XLINE_OFFSET_SELECT', 'OFFSET_SELECT', 'TRIM_BOUNDARY', 'TRIM_TARGET', 'EXTEND_BOUNDARY', 'EXTEND_TARGET', 'TE_ERASE', 'TE_FENCE', 'TE_CROSS_FIRST', 'TE_CROSS_SECOND', 'BLEND_FIRST', 'BLEND_SECOND', 'EXPLODE_SELECT', 'BREAK_SELECT', 'BREAKATPOINT_SELECT', 'DIVIDE_SELECT', 'FILLET_FIRST', 'FILLET_SECOND', 'FILLET_POLY_SELECT', 'CHAMFER_FIRST', 'CHAMFER_SECOND', 'CHAMFER_POLY_SELECT', 'HATCH_PICK', 'HATCH_CONFIRM', 'HATCH_EDIT_SELECT', 'REV_OBJECT', 'REV_MODIFY_SELECT', 'REV_FREEHAND_READY', 'ARRAY_PATH_SELECT', 'ARRAYEDIT_SELECT', 'DIM_LINEAR_OBJECT', 'DIM_ANGULAR_SELECT1', 'DIM_ANGULAR_SELECT2', 'DIM_RADIAL_SELECT', 'DIM_ARC_SELECT', 'DIM_CHAIN_BASE']),
    p = paperAdapter && CI.session.command === 'MOVE' ? movePaperEventPoint(e) : (rawStages.has(CI.session.stage) || I?.usesRawPoint?.(CI.session) || B?.usesRawPoint?.(CI.session)) ? rawWorldFromEvent(e) : resolveCommandCanvasPoint(e);
  if (['TRIM_TARGET', 'EXTEND_TARGET'].includes(CI.session.stage)) CI.session.teShiftPick = !!e.shiftKey;
  if (['FILLET', 'CHAMFER'].includes(CI.session.command) && ['FILLET_SECOND', 'CHAMFER_SECOND'].includes(CI.session.stage)) CI.session.shiftCorner = !!e.shiftKey;
  if (CI.session.command === 'REVCLOUD' && CI.session.stage === 'REV_FREEHAND_READY') {
    CI.session.revFreehandActive = true;
    CI.session.revFreehand = [clonePoint(p)];
    S.temp = null;
    CI.render();
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  const accepted = acceptPoint(p, 'canvas');
  if (accepted && typeof G.v312RestoreOsnapOverride === 'function') G.v312RestoreOsnapOverride('pointer-point');
  if (CI.session && ['TRIM', 'EXTEND'].includes(CI.session.command)) CI.session.teShiftPick = false;
  if (CI.session && ['FILLET', 'CHAMFER'].includes(CI.session.command)) CI.session.shiftCorner = false;
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation?.()
}

function previewTransform(kind, value) {
  const arr = activeEditObjects();
  S.ghost = [...S.selected].filter(i => arr[i]).map(i => kind === 'ROTATE' ? R.rotateObj(cloneObj(arr[i]), CI.session.base, value) : R.scaleObj(cloneObj(arr[i]), CI.session.base, value));
  R.requestCadDrawFrame?.('command-transform-preview')
}

function onCanvasMove(e) {
  if (!CI.session || !wrap.contains(e.target)) return;
  const s = CI.session;
  if (CI.v05PaperCommandContext() && s.command === 'LINE' && s.stage === 'NEXT' && s.points.length) {
    const p = resolveCommandCanvasPoint(e),
      a = s.points[s.points.length - 1];
    S.temp = R.applyDefaults({
      ...v05PaperLineObject(a, p),
      paperSpace: true,
      layout: S.layouts.current
    });
    R.requestCadDrawFrame?.('paper-line-command-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (!CI.v05PaperCommandContext() && s.command === 'LINE' && s.stage === 'NEXT' && s.points.length) {
    const p = resolveCommandCanvasPoint(e),
      a = s.points[s.points.length - 1];
    S.temp = R.applyDefaults(v05PaperLineObject(a, p));
    S.ghost = null;
    R.requestCadDrawFrame?.('line-command-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  const I = inquiryApi();
  if (I?.isCommand?.(s.command)) {
    const p = I.usesRawPoint?.(s) ? rawWorldFromEvent(e) : resolveCommandCanvasPoint(e);
    I.preview?.(s, clonePoint(p));
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  const B = blockCoreApi();
  if (B?.isCommand?.(s.command) && B.preview?.(s, clonePoint(resolveCommandCanvasPoint(e)))) {
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (CI.v05PaperCommandContext() && s.command === 'MOVE') {
    if (s.stage === 'SECOND' && s.base && S.selected.size) {
      const p = movePaperEventPoint(e),
        arr = activeEditObjects(),
        dx = p.x - s.base.x,
        dy = p.y - s.base.y;
      S.ghost = [...S.selected].filter(i => arr[i] && !eraseObjectProtected(arr[i])).map(i => {
        const o = cloneObj(arr[i]);
        R.moveObj(o, dx, dy);
        return o
      });
      R.requestCadDrawFrame?.('move-paper-preview')
    }
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (CI.v05PaperCommandContext()) return;
  if (['TRIM', 'EXTEND'].includes(s.command) && s.stage === 'TE_FENCE' && s.teImplicitQuickFence && (e.buttons & 1)) {
    const p = rawWorldFromEvent(e);
    s.teFencePoints = s.teFencePoints || [];
    const last = s.teFencePoints[s.teFencePoints.length - 1];
    if (!last || dist(last, p) > TE_EPS) {
      s.teFencePoints.push(clonePoint(p));
      s.teFreehandActive = true
    }
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.stage === 'TE_CROSS_SECOND' && s.teCrossFirst) {
    const p = rawWorldFromEvent(e),
      a = s.teCrossFirst,
      sa = scr(a),
      sb = scr(p);
    selbox.style.display = 'block';
    selbox.classList.add('cross');
    selbox.style.left = Math.min(sa.x, sb.x) + 'px';
    selbox.style.top = Math.min(sa.y, sb.y) + 'px';
    selbox.style.width = Math.abs(sb.x - sa.x) + 'px';
    selbox.style.height = Math.abs(sb.y - sa.y) + 'px';
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.stage === 'SELECT_WINDOW_SECOND' && s.selectionBoxFirst) {
    const p = rawWorldFromEvent(e),
      a = s.selectionBoxFirst,
      sa = scr(a),
      sb = scr(p);
    selbox.style.display = 'block';
    selbox.classList.toggle('cross', s.selectionWindowKind === 'Crossing');
    selbox.style.left = Math.min(sa.x, sb.x) + 'px';
    selbox.style.top = Math.min(sa.y, sb.y) + 'px';
    selbox.style.width = Math.abs(sb.x - sa.x) + 'px';
    selbox.style.height = Math.abs(sb.y - sa.y) + 'px';
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (dimIsCommand(s.command)) {
    const pointStages = new Set(['DIM_LINEAR_LOCATION', 'DIM_ANGULAR_LOCATION', 'DIM_RADIAL_LOCATION', 'DIM_ARC_LOCATION', 'DIM_ORDINATE_LEADER', 'DIM_CHAIN_NEXT']);
    if (pointStages.has(s.stage)) {
      const p = resolveCommandCanvasPoint(e);
      dimPreview(p);
      e.stopPropagation();
      e.stopImmediatePropagation?.();
      return
    }
  }
  if (s.command === 'CIRCLE') {
    const p = resolveCommandCanvasPoint(e);
    if (s.stage === 'CIRCLE_RADIUS' && s.circleCenter) S.temp = v05Styled({
      type: 'circle',
      c: s.circleCenter,
      r: dist(s.circleCenter, p)
    });
    else if (s.stage === 'CIRCLE_DIAMETER' && s.circleCenter) S.temp = v05Styled({
      type: 'circle',
      c: s.circleCenter,
      r: dist(s.circleCenter, p) / 2
    });
    else if (s.stage === 'CIRCLE_2P2' && s.circleP1) S.temp = v05Styled({
      type: 'circle',
      c: {
        x: (s.circleP1.x + p.x) / 2,
        y: (s.circleP1.y + p.y) / 2
      },
      r: dist(s.circleP1, p) / 2
    });
    else if (s.stage === 'CIRCLE_3P3' && s.circleP1 && s.circleP2) {
      const q = V05.circumcircle(s.circleP1, s.circleP2, p);
      S.temp = q ? v05Styled({
        type: 'circle',
        c: q.c,
        r: q.r
      }) : null
    } else S.temp = null;
    R.requestCadDrawFrame?.('circle-v05-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'ARC') {
    const p = resolveCommandCanvasPoint(e);
    let q = null;
    if (s.stage === 'ARC_END_3P' && s.arcStart && s.arcSecond) q = V05.arcFrom3Points(s.arcStart, s.arcSecond, p);
    else if (s.stage === 'ARC_CENTER_END' && s.arcStart && s.arcCenter) q = V05.arcFromStartCenterEnd(s.arcStart, s.arcCenter, p);
    else if (s.stage === 'ARC_CONTINUE_END' && s.arcStart && s.arcContinueTangent) {
      const d = Math.atan2(s.arcContinueTangent.y, s.arcContinueTangent.x) * 180 / Math.PI;
      q = V05.arcFromStartEndDirection(s.arcStart, p, d)
    }
    S.temp = q ? v05Styled(q) : null;
    R.requestCadDrawFrame?.('arc-v05-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if ((s.command === 'ELLIPSE' || s.command === 'ELLIPSEARC') && s.stage === 'ELLIPSE_OTHER' && s.ellipseCenter) {
    const p = resolveCommandCanvasPoint(e),
      ry = dist(s.ellipseCenter, p);
    S.temp = v05Styled({
      type: 'ellipse',
      c: s.ellipseCenter,
      rx: s.ellipseRx,
      ry,
      rotation: s.ellipseRotation
    });
    R.requestCadDrawFrame?.('ellipse-v05-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if ((s.command === 'ELLIPSEARC') && s.stage === 'EARC_END' && s.ellipseCenter) {
    const p = resolveCommandCanvasPoint(e),
      o = {
        type: 'ellipsearc',
        c: s.ellipseCenter,
        rx: s.ellipseRx,
        ry: s.ellipseRy,
        rotation: s.ellipseRotation,
        start: s.earcStart,
        end: 0,
        ccw: true
      };
    o.end = V05.ellipseParam(o, p);
    S.temp = v05Styled(o);
    R.requestCadDrawFrame?.('ellipsearc-v05-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'XLINE' && (s.stage === 'XLINE_SECOND' || s.stage === 'XLINE_HOR' || s.stage === 'XLINE_VER' || s.stage === 'XLINE_ANG_POINT' || s.stage === 'XLINE_OFFSET_SIDE')) {
    const p = resolveCommandCanvasPoint(e);
    let q = null;
    if (s.stage === 'XLINE_SECOND' && s.xlineP1) q = {
      type: 'xline',
      a: s.xlineP1,
      b: p
    };
    else if (s.stage === 'XLINE_HOR') {
      const u = v05XlineUcsAxis('X');
      q = {
        type: 'xline',
        a: p,
        b: V05.add(p, u)
      }
    } else if (s.stage === 'XLINE_VER') {
      const u = v05XlineUcsAxis('Y');
      q = {
        type: 'xline',
        a: p,
        b: V05.add(p, u)
      }
    } else if (s.stage === 'XLINE_ANG_POINT') {
      const u = v05XlineAngleDirection(s);
      q = {
        type: 'xline',
        a: p,
        b: V05.add(p, u)
      }
    } else if (s.stage === 'XLINE_OFFSET_SIDE' && s.xlineSource) {
      const o = s.xlineSource.o,
        u = V05.unit(V05.sub(o.b, o.a)),
        signed = V05.cross(u, V05.sub(p, o.a)),
        sg = Math.sign(signed) || 1,
        d = s.xlineThrough ? Math.abs(signed) : s.xlineOffsetDistance;
      q = V05.lineOffset(o, d * sg)
    }
    S.temp = q ? v05Styled(q) : null;
    R.requestCadDrawFrame?.('xline-v05-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'RECT' && s.stage === 'RECT_SECOND' && s.rectFirst) {
    const p = resolveCommandCanvasPoint(e);
    S.temp = v05RectObject(s.rectFirst, p, s.rectRotation, {
      width: s.rectWidth,
      chamfer1: s.rectChamfer1,
      chamfer2: s.rectChamfer2,
      fillet: s.rectFillet
    });
    if (S.temp) S.temp = v05Styled(S.temp);
    R.requestCadDrawFrame?.('rect-v05-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'OFFSET' && s.stage === 'OFFSET_SIDE' && s.offsetSource) {
    const p = resolveCommandCanvasPoint(e),
      q = v05OffsetSolve(s.offsetSource.o, p);
    S.temp = q ? v05Styled(q, s.offsetSource.o) : null;
    R.requestCadDrawFrame?.('offset-v05-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'BLEND' && s.stage === 'BLEND_SECOND' && s.blendFirst) {
    const p = rawWorldFromEvent(e),
      i = hit(p),
      h = i >= 0 ? {
        i,
        o: S.objects[i],
        p: clonePoint(p)
      } : null,
      r = h && v05BlendEligible(h.o) ? v05BlendSolve(s.blendFirst, h, s.blendContinuity) : null;
    S.ghost = r?.ok ? [r.object] : null;
    R.requestCadDrawFrame?.('blend-canonical-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'PLINE' && (s.stage === 'NEXT' || s.stage === 'ARC_NEXT') && s.plineStart) {
    const p = resolveCommandCanvasPoint(e),
      a = plineCurrentPoint(s);
    if (a && dist(a, p) > geometryTolerance) {
      const seg = s.stage === 'ARC_NEXT' ? tangentArcSegment(a, p, s) : lineSegment(a, p, s);
      S.temp = seg ? plineBuildObject([...s.plineSegments, seg], s.plineStart, false) : null
    } else S.temp = null;
    R.requestCadDrawFrame?.('pline-canonical-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'POLYGON' && s.stage === 'EDGE_SECOND' && s.edgeFirst) {
    const p = resolveCommandCanvasPoint(e);
    S.temp = polygonFromEdge(s.edgeFirst, p, s.sideCount);
    R.requestCadDrawFrame?.('polygon-edge-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'ROTATE' && s.base && S.selected.size) {
    if (s.stage === 'ANGLE' || s.stage === 'ROT_REF_NEW') {
      const p = resolveCommandCanvasPoint(e),
        ang = Math.atan2(p.y - s.base.y, p.x - s.base.x),
        value = s.stage === 'ROT_REF_NEW' ? ang - (s.referenceAngle || 0) : ang;
      previewTransform('ROTATE', value);
      e.stopPropagation();
      e.stopImmediatePropagation?.();
      return
    }
  }
  if (s.command === 'SCALE' && s.base && S.selected.size) {
    if (s.stage === 'FACTOR' || s.stage === 'SCALE_REF_NEW') {
      const p = resolveCommandCanvasPoint(e),
        len = dist(s.base, p),
        f = s.stage === 'SCALE_REF_NEW' && s.referenceLength ? len / s.referenceLength : len;
      previewTransform('SCALE', Math.max(.000001, f));
      e.stopPropagation();
      e.stopImmediatePropagation?.();
      return
    }
  }
  if (s.command === 'MIRROR' && s.stage === 'MIRROR_SECOND' && s.mirrorP1) {
    const p = resolveCommandCanvasPoint(e),
      r = v03MirrorResult(p);
    S.ghost = r.ok ? r.items.map(z => z.object) : null;
    R.requestCadDrawFrame?.('mirror-canonical-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'STRETCH' && s.stage === 'SECOND' && s.base) {
    const p = resolveCommandCanvasPoint(e),
      r = v03StretchResult(p);
    S.ghost = r.ok ? r.changes.map(z => z.object) : null;
    R.requestCadDrawFrame?.('stretch-canonical-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'BREAK' && s.stage === 'BREAK_SECOND' && s.targetIndex !== null && s.breakFirst) {
    const p = resolveCommandCanvasPoint(e),
      r = v03BreakSolve(S.objects[s.targetIndex], s.breakFirst.q, p);
    S.ghost = r.ok ? r.replacements : null;
    R.requestCadDrawFrame?.('break-canonical-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'BREAKATPOINT' && s.stage === 'BREAKATPOINT_POINT' && s.targetIndex !== null) {
    const p = resolveCommandCanvasPoint(e),
      r = v03BreakAtPointSolve(S.objects[s.targetIndex], p);
    S.ghost = r.ok ? r.replacements : null;
    R.requestCadDrawFrame?.('breakatpoint-canonical-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'FILLET' && s.stage === 'FILLET_SECOND' && s.firstEntity !== null) {
    const p = rawWorldFromEvent(e),
      j = hit(p);
    if (j >= 0 && j !== s.firstEntity) {
      const r = v03FilletPairSolve(S.objects[s.firstEntity], S.objects[j], s.firstPick, p, e.shiftKey ? 0 : s.filletRadius);
      S.ghost = r.ok ? [...(s.trimMode ? [r.n1, r.n2] : []), ...(r.connector ? [r.connector] : [])] : null
    } else S.ghost = null;
    R.requestCadDrawFrame?.('fillet-canonical-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'FILLET' && s.stage === 'FILLET_POLY_SELECT') {
    const p = rawWorldFromEvent(e),
      i = hit(p),
      r = i >= 0 ? v03FilletPolylineSolve(S.objects[i], s.filletRadius) : null;
    S.ghost = r?.ok ? [r.object] : null;
    R.requestCadDrawFrame?.('fillet-polyline-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'CHAMFER' && s.stage === 'CHAMFER_SECOND' && s.firstEntity !== null) {
    const p = rawWorldFromEvent(e),
      j = hit(p);
    if (j >= 0 && j !== s.firstEntity) {
      const r = v03ChamferPairSolve(S.objects[s.firstEntity], S.objects[j], s.firstPick, p, v03ChamferOptions(s));
      S.ghost = r.ok ? [...(s.trimMode ? [r.n1, r.n2] : []), ...(r.connector ? [r.connector] : [])] : null
    } else S.ghost = null;
    R.requestCadDrawFrame?.('chamfer-canonical-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'CHAMFER' && s.stage === 'CHAMFER_POLY_SELECT') {
    const p = rawWorldFromEvent(e),
      i = hit(p),
      r = i >= 0 ? v03ChamferPolylineSolve(S.objects[i], v03ChamferOptions(s)) : null;
    S.ghost = r?.ok ? (s.trimMode ? [r.object] : (r.connectors || [])) : null;
    R.requestCadDrawFrame?.('chamfer-polyline-preview');
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'HATCH' && s.stage === 'HATCH_CONFIRM' && s.hatchRows?.length) {
    return
  }
  if (s.command === 'REVCLOUD' && s.stage === 'REV_RECT_SECOND' && s.revP1) {
    const p = resolveCommandCanvasPoint(e),
      a = s.revP1,
      path = [a, {
        x: p.x,
        y: a.y
      }, p, {
        x: a.x,
        y: p.y
      }];
    v04RevPreview(path, true);
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'REVCLOUD' && s.stage === 'REV_POLY_NEXT' && s.revPath.length) {
    const p = resolveCommandCanvasPoint(e);
    v04RevPreview([...s.revPath, p], false);
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (s.command === 'REVCLOUD' && s.stage === 'REV_FREEHAND_READY' && s.revFreehandActive) {
    const p = resolveCommandCanvasPoint(e),
      last = s.revFreehand[s.revFreehand.length - 1];
    if (!last || dist(last, p) >= Math.max(.2, s.revMin * .12)) {
      s.revFreehand.push(clonePoint(p));
      if (s.revFreehand.length > V04.limits.MAX_FREEHAND_POINTS) s.revFreehand.shift();
      v04RevPreview(V04.simplifyPath(s.revFreehand, Math.max(.2, s.revMin * .08)), false)
    }
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
}

function onCanvasUp(e) {
  if (['TRIM', 'EXTEND'].includes(CI.session?.command) && CI.session.stage === 'TE_FENCE' && CI.session.teImplicitQuickFence && CI.session.teFreehandActive) {
    const s = CI.session,
      p = rawWorldFromEvent(e);
    s.teFencePoints = s.teFencePoints || [];
    const last = s.teFencePoints[s.teFencePoints.length - 1];
    if (!last || dist(last, p) > TE_EPS) s.teFencePoints.push(clonePoint(p));
    s.teFreehandActive = false;
    if (s.teFencePoints.length >= 2) teApplyBulkSelection('FENCE', s.teFencePoints);
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation?.();
    return
  }
  if (CI.session?.command === 'REVCLOUD' && CI.session.stage === 'REV_FREEHAND_READY' && CI.session.revFreehandActive) {
    v04FreehandFinish();
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation?.()
  }
}

function onOptionClick(e) {
  const b = e.target.closest?.('[data-command-option]');
  if (!b || !historyEl.contains(b) || !CI.session) return;
  e.preventDefault();
  e.stopPropagation();
  invokeOption(b.dataset.commandOption, 'click');
  inputEl.focus()
}

function onHistoryToggle(e) {
  if (!historyToggle || e.target !== historyToggle && !historyToggle.contains(e.target)) return;
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation?.();
  const open = !commandEl.classList.contains('icad-command-history-open');
  commandEl.classList.toggle('icad-command-history-open', open);
  historyToggle.setAttribute('aria-expanded', String(open));
  historyToggle.setAttribute('aria-label', open ? '隱藏指令歷史' : '顯示指令歷史');
  if (open) renderHistoryPanel()
}
if (active) {
  historyEl.addEventListener('click', onOptionClick);
}
if (active) {
  if (historyToggle) historyToggle.addEventListener('click', onHistoryToggle, true);
}
if (active) {
  document.addEventListener('mousedown', onCanvasDown, true);
}
if (active) {
  document.addEventListener('mousemove', onCanvasMove, true);
}
if (active) {
  document.addEventListener('mouseup', onCanvasUp, true);
}
if (active) {
  if (typeof __iCADRegisterCommandModule === 'function') __iCADRegisterCommandModule('modify-geometry-system-vars-v01', function (raw) {
    const text = String(raw || '').trim(),
      parts = text.split(/\s+/),
      head = String(parts[0] || '').toUpperCase(),
      arg = parts[1],
      setNum = (key, min = 0, max = Infinity) => {
        if (arg === undefined) {
          log(`${head} ${V03_MODIFY_STATE[key]}`);
          return true
        }
        const n = Number(arg);
        if (!Number.isFinite(n) || n < min || n > max) {
          log(`${head}: invalid value`);
          return true
        }
        V03_MODIFY_STATE[key] = n;
        log(`${head} ${n}`);
        return true
      };
    if (head === 'FILLETRAD') return setNum('filletRad', 0);
    if (head === 'FILLETPOLYARC') {
      if (arg === undefined) {
        log(`FILLETPOLYARC ${V03_MODIFY_STATE.filletPolyArc}`);
        return
      }
      const n = Number(arg);
      if (![0, 1].includes(n)) {
        log('FILLETPOLYARC requires 0 or 1.');
        return
      }
      V03_MODIFY_STATE.filletPolyArc = n;
      log(`FILLETPOLYARC ${n}`);
      return
    }
    if (head === 'TRIMMODE') {
      if (arg === undefined) {
        log(`TRIMMODE ${V03_MODIFY_STATE.trimMode}`);
        return
      }
      const n = Number(arg);
      if (![0, 1].includes(n)) {
        log('TRIMMODE requires 0 or 1.');
        return
      }
      V03_MODIFY_STATE.trimMode = n;
      log(`TRIMMODE ${n}`);
      return
    }
    if (head === 'CHAMMODE') {
      if (arg === undefined) {
        log(`CHAMMODE ${V03_MODIFY_STATE.chamMode}`);
        return
      }
      const n = Number(arg);
      if (![0, 1].includes(n)) {
        log('CHAMMODE requires 0 or 1.');
        return
      }
      V03_MODIFY_STATE.chamMode = n;
      log(`CHAMMODE ${n}`);
      return
    }
    if (head === 'CHAMFERA') return setNum('chamferA', 0);
    if (head === 'CHAMFERB') return setNum('chamferB', 0);
    if (head === 'CHAMFERC') return setNum('chamferC', 0);
    if (head === 'CHAMFERD') return setNum('chamferD', 0, 360);
    return __ICAD_CMD_PASS
  });
}
if (active) {
  if (typeof __iCADRegisterCommandModule === 'function') __iCADRegisterCommandModule('offset-system-vars-v01', function (raw) {
    const text = String(raw || '').trim(),
      parts = text.split(/\s+/),
      head = String(parts[0] || '').toUpperCase(),
      arg = parts[1];
    if (head === 'OFFSETDIST') {
      if (arg !== undefined) {
        const n = Number(arg);
        if (!Number.isFinite(n)) {
          log('OFFSETDIST requires a real value.');
          return
        }
        S.offsetDistance = n < 0 ? -1 : n;
        log(`OFFSETDIST ${S.offsetDistance}`);
        return
      }
      log(`OFFSETDIST ${Number(S.offsetDistance)}`);
      return
    }
    if (head === 'OFFSETGAPTYPE') {
      if (arg !== undefined) {
        const n = Number(arg);
        if (!Number.isInteger(n) || n < 0 || n > 2) {
          log('OFFSETGAPTYPE requires 0, 1, or 2.');
          return
        }
        if (typeof G.v313State !== 'undefined' && G.v313State) G.v313State.offsetGapType = n;
        log(`OFFSETGAPTYPE ${n}${n===0?'':' · current iCAD PLINE offset supports Gaptype 0 only'}`);
        return
      }
      log(`OFFSETGAPTYPE ${offsetStateGapType()}`);
      return
    }
    return __ICAD_CMD_PASS
  });
}
if (active) {
  core.command.register('command-interaction-v01', onCoreCommand, 2100);
}
if (active) {
  core.mode.after('command-interaction-v01', onModeAfter, 2100);
}
if (active) {
  core.input.registerKeydown('command-interaction-v01', onKeydown, 5000);
}
if (active) {
  core.render.after('command-interaction-pline-width-v02', renderPlineWidthProfiles, -200);
}
if (active) {
  CI.render();
}
const api = {
  version: VERSION,
  commands: [...COMMANDS],
  aliases: Object.fromEntries(COMMAND_ALIASES),
  historyLimit: HISTORY_LIMIT_V01,
  paperAdapter: {
    scope: 'PSPACE_LINE',
    active: () => CI.v05PaperCommandContext(),
    supported: c => String(c || '').toUpperCase() === 'LINE'
  },
  explode: {
    plan: o => v05ExplodeParts(cloneObj(o)),
    alignment: 'AUTOCAD_CURRENT_2D_SUPPORTED_SCOPE',
    oneLevelBlock: true,
    mixedSelectionKeepsUnsupported: true
  },
  get state() {
    return {
      active: !!CI.session,
      session: CI.session ? cloneObj(CI.session) : null,
      prompt: promptState(),
      historyCount: records.length,
      historyOpen: commandEl.classList.contains('icad-command-history-open')
    }
  },
  get history() {
    return records.map(r => ({
      ...r
    }))
  },
  get options() {
    return currentOptions().map(o => ({
      ...o
    }))
  },
  start,
  submit,
  enter,
  cancel,
  invokeOption,
  acceptPoint,
  parsePoint,
  parseOption,
  render: CI.render,
  qa() {
    return {
      version: VERSION,
      active: !!CI.session,
      commands: [...COMMANDS],
      historyCount: records.length,
      historyBounded: records.length <= HISTORY_LIMIT_V01,
      coreRegistered: core.command.list().some(x => x.name === 'command-interaction-v01'),
      modeHooked: core.mode.list().after.includes('command-interaction-v01'),
      centralKeyRouter: core.input.state().centralRouter,
      masterGridTouched: false,
      autoSnapResolver: !!window.__iCAD_AUTOSNAP_MAGNET_V01__,
      selectionCore: !!window.__iCAD_SELECTION_CORE__,
      stateMachine: 'v0.7-dimension',
      curveGeometryService: !!V05,
      offsetSharedService: !!V05?.offsetCurve,
      filletSharedService: !!V05?.filletPair && !!V05?.filletLinearPolyline,
      chamferSharedService: !!V05?.chamferLinePair && !!V05?.chamferLinearPolyline,
      breakSharedService: !!V05?.breakProject && !!V05?.breakCurve && !!V05?.breakAtPoint,
      joinSharedService: !!V05?.joinLine && !!V05?.joinArc && !!V05?.joinPolyline && !!V05?.joinMultiple,
      blendSharedService: !!V05?.blendCurve && !!V05?.splineBlendEndpointDifferential,
      offsetGapType: offsetStateGapType(),
      plineWidthRenderHook: core.render.state().after > 0,
      hatchRevcloudEngine: !!V04,
      hatchRevcloudQa: V04?.qa?.()
    }
  }
};
if (active) {
  window.__iCAD_COMMAND_INTERACTION_V01__ = api;
}
if (active) {
  window.__iCAD_COMMAND_INTERACTION_V02__ = api;
}
if (active) {
  window.__iCAD_COMMAND_INTERACTION_V03__ = api;
}
if (active) {
  window.__iCAD_COMMAND_INTERACTION_V04__ = api;
}
if (active) {
  window.__iCAD_COMMAND_INTERACTION_V05__ = api;
}
if (active) {
  window.__iCAD_COMMAND_INTERACTION_ARRAY_V01__ = api;
}
if (active) {
  try {
    console.info('[iCAD]', VERSION, 'ready · shared Curve Geometry + Controller/Selection/AutoSnap · HATCH/REVCLOUD frozen')
  } catch (e) {
    /* 合理忽略：就緒/狀態訊息輸出失敗不影響功能 */
  }
}
