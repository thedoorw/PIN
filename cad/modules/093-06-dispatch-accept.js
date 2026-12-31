// 093-06 Point acceptance and option invocation (acceptPoint/invokeOption).
// Split from 093-command-interaction-v01.js (stmts 290-291).
import {
  dist,
  geometryTolerance,
  hit,
  icadArraySetAssociativity
} from '../platform/core/core.js';
import {
  G,
  R,
  S
} from '../platform/core/state.js';
import {
  CI
} from './093-00-context.js';
import {
  blockCoreApi,
  blockCoreApply,
  clonePoint,
  fmtPoint,
  inquiryApi,
  inquiryApply,
  record
} from './093-01-shell-options.js';
import {
  clearError,
  fromOverrideAcceptPoint,
  parseOption,
  setStage
} from './093-02-prompt-session.js';
import {
  V05,
  centerMarkPoint,
  dimIsCommand,
  dimPoint,
  dimUndo,
  offsetSetErase,
  offsetSetLayer,
  offsetUndo,
  v05ArcPoint,
  v05CirclePoint,
  v05EllipsePointInput,
  v05ExplodePoint,
  v05JoinCloseSource,
  v05OffsetPoint,
  v05PointCommit,
  v05RectPoint,
  v05SplineFinish,
  v05SplinePoint,
  v05SplineSync,
  v05XlinePoint
} from './093-03-dim-draw-offset.js';
import {
  teEnsureIds,
  teEnterBoundary,
  tePoint,
  teRefreshBoundarySelection,
  teSetEdgeMode,
  teSetTrimExtendMode,
  v03CommitBreak,
  v03CommitBreakAtPoint,
  v03CommitChamferPair,
  v03CommitChamferPolyline,
  v03CommitFilletPair,
  v03CommitFilletPolyline,
  v03CommitMirror,
  v03CurveProjection,
  v03DividePoints,
  v03LocalUndo,
  v03PickModifyEntity,
  v03SyncModifyDefaults
} from './093-04-trim-modify.js';
import {
  addLinePoint,
  addPlinePoint,
  annotationCommitLeader,
  annotationPoint,
  annotationUndo,
  arrayEditCancelPreview,
  arrayEditCommitPreview,
  arrayEditPatch,
  arrayPoint,
  arrayPreviewRefresh,
  commitLine,
  commitPline,
  modifyPoint,
  polygonPoint,
  selectionKeyword,
  selectionPoint,
  setPolygonMode,
  startPlineWidth,
  undoLine,
  undoPline,
  v04ApplyHatchEdit,
  v04ApplyRevEdit,
  v04CommitRev,
  v04EditSelectedHatch,
  v04HatchPick,
  v04RebuildHatchPreview,
  v04RevModifyPick,
  v04RevObjectPick,
  v04RevPreview,
  v04SetHatchPattern,
  v05BlendPoint
} from './093-05-hatch-selection-draw.js';

export function acceptPoint(p, source = 'canvas') {
  if (!CI.session || !p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
  const fromResult = fromOverrideAcceptPoint(p, source);
  if (fromResult?.handled) return true;
  if (fromResult?.point) p = fromResult.point;
  record('response', `${source==='canvas'?'Point':'Input point'}: ${fmtPoint(p)}`);
  clearError();
  const I = inquiryApi();
  if (I?.isCommand?.(CI.session.command)) return inquiryApply(I.acceptPoint?.(CI.session, clonePoint(p), {
    source
  }));
  const B = blockCoreApi();
  if (B?.isCommand?.(CI.session.command) && B.usesPoint?.(CI.session)) return blockCoreApply(B.acceptPoint?.(CI.session, clonePoint(p), {
    source
  }));
  if (CI.session.stage === 'SELECT' || CI.session.stage === 'SELECT_WINDOW_FIRST' || CI.session.stage === 'SELECT_WINDOW_SECOND') return selectionPoint(p);
  if (CI.session.command === 'TEXT' || CI.session.command === 'MTEXT' || CI.session.command === 'LEADER') return annotationPoint(p);
  if (CI.session.command === 'LINE') return addLinePoint(p);
  if (CI.session.command === 'PLINE') return addPlinePoint(p);
  if (CI.session.command === 'POLYGON') return polygonPoint(p);
  if (CI.session.command === 'CIRCLE') return v05CirclePoint(p);
  if (CI.session.command === 'ARC') return v05ArcPoint(p);
  if (CI.session.command === 'POINT') return v05PointCommit(p);
  if (CI.session.command === 'ELLIPSE' || CI.session.command === 'ELLIPSEARC') return v05EllipsePointInput(p);
  if (CI.session.command === 'SPLINE') return v05SplinePoint(p);
  if (CI.session.command === 'XLINE') return v05XlinePoint(p);
  if (CI.session.command === 'RECT') return v05RectPoint(p);
  if (CI.session.command === 'OFFSET') return v05OffsetPoint(p);
  if (['TRIM', 'EXTEND'].includes(CI.session.command)) return tePoint(p);
  if (['ARRAY', 'ARRAYRECT', 'ARRAYPOLAR', 'ARRAYPATH', 'ARRAYEDIT'].includes(CI.session.command)) return arrayPoint(p);
  if (CI.session.command === 'CENTERMARK') return centerMarkPoint(p);
  if (dimIsCommand()) return dimPoint(p);
  if (CI.session.command === 'BLEND') return v05BlendPoint(p);
  if (CI.session.command === 'EXPLODE') return v05ExplodePoint(p);
  if (['MOVE', 'COPY', 'ROTATE', 'SCALE', 'MIRROR', 'STRETCH'].includes(CI.session.command)) return modifyPoint(p);
  const s = CI.session;
  if (s.command === 'HATCH') {
    if (s.stage === 'HATCH_PICK' || s.stage === 'HATCH_CONFIRM') return v04HatchPick(p);
    if (s.stage === 'HATCH_ORIGIN') {
      s.hatchOrigin = clonePoint(p);
      if (s.hatchEditTarget !== null && Number.isInteger(s.hatchEditTarget)) v04ApplyHatchEdit();
      if (s.hatchRows?.length) {
        v04RebuildHatchPreview();
        setStage('HATCH_CONFIRM')
      } else setStage(s.hatchReturn || 'HATCH_PICK');
      return true
    }
    if (s.stage === 'HATCH_EDIT_SELECT') {
      const i = hit(p);
      if (i < 0 || S.objects[i]?.type !== 'hatch') {
        CI.setError('Select an existing Hatch object.');
        return false
      }
      S.selected = new Set([i]);
      return v04EditSelectedHatch()
    }
  }
  if (s.command === 'REVCLOUD') {
    if (s.stage === 'REV_RECT_FIRST') {
      s.revP1 = clonePoint(p);
      setStage('REV_RECT_SECOND');
      return true
    }
    if (s.stage === 'REV_RECT_SECOND') {
      const a = s.revP1;
      if (!a || Math.abs(p.x - a.x) <= geometryTolerance || Math.abs(p.y - a.y) <= geometryTolerance) {
        CI.setError('Revision cloud rectangle requires non-zero width and height.');
        return false
      }
      const path = [a, {
        x: p.x,
        y: a.y
      }, p, {
        x: a.x,
        y: p.y
      }];
      return v04CommitRev(path, true)
    }
    if (s.stage === 'REV_POLY_FIRST') {
      s.revPath = [clonePoint(p)];
      setStage('REV_POLY_NEXT');
      return true
    }
    if (s.stage === 'REV_POLY_NEXT') {
      if (!s.revPath.length || dist(s.revPath[s.revPath.length - 1], p) > geometryTolerance) s.revPath.push(clonePoint(p));
      v04RevPreview(s.revPath, false);
      return true
    }
    if (s.stage === 'REV_OBJECT') return v04RevObjectPick(p);
    if (s.stage === 'REV_MODIFY_SELECT') return v04RevModifyPick(p)
  }
  if (s.command === 'BREAK') {
    if (s.stage === 'BREAK_SELECT') {
      const i = v03PickModifyEntity(p);
      if (i < 0) {
        CI.setError('Select editable LINE, ARC, CIRCLE, linear POLYLINE, ELLIPSE, or ELLIPTICAL ARC. SPLINE is deferred.');
        return false
      }
      const proj = v03CurveProjection(S.objects[i], p);
      if (!proj) {
        CI.setError(S.objects[i]?.type === 'spline' ? 'SPLINE BREAK is deferred.' : 'BREAK target type is not supported in the current scope.');
        return false
      }
      s.targetIndex = i;
      s.breakFirst = {
        ...proj,
        selectionPoint: clonePoint(p),
        entityId: S.objects[i]?.entityId || null
      };
      S.selected = new Set([i]);
      setStage('BREAK_SECOND');
      return true
    }
    if (s.stage === 'BREAK_FIRST') {
      const proj = v03CurveProjection(S.objects[s.targetIndex], p);
      if (!proj) {
        CI.setError('Cannot project first break point to object.');
        return false
      }
      s.breakFirst = {
        ...proj,
        selectionPoint: clonePoint(p),
        entityId: S.objects[s.targetIndex]?.entityId || null
      };
      setStage('BREAK_SECOND');
      return true
    }
    if (s.stage === 'BREAK_SECOND') return v03CommitBreak(p)
  }
  if (s.command === 'BREAKATPOINT') {
    if (s.stage === 'BREAKATPOINT_SELECT') {
      const i = v03PickModifyEntity(p),
        o = S.objects[i];
      if (i < 0) {
        CI.setError('Select editable LINE, ARC, or open linear POLYLINE.');
        return false
      }
      if (!o || !['line', 'arc', 'pline'].includes(o.type) || o.type === 'pline' && (o.closed || !V05.isLinearPolyline(o))) {
        CI.setError(o?.type === 'circle' || o?.closed ? 'Closed objects cannot be broken at a single point.' : 'BREAKATPOINT supports LINE, ARC, and open linear POLYLINE in the current scope.');
        return false
      }
      s.targetIndex = i;
      s.firstPick = clonePoint(p);
      S.selected = new Set([i]);
      setStage('BREAKATPOINT_POINT');
      return true
    }
    if (s.stage === 'BREAKATPOINT_POINT') return v03CommitBreakAtPoint(p)
  }
  if (s.command === 'DIVIDE' && s.stage === 'DIVIDE_SELECT') {
    const i = v03PickModifyEntity(p);
    if (i < 0) {
      CI.setError('Select an editable object to divide.');
      return false
    }
    const chk = v03DividePoints(S.objects[i], 2);
    if (!chk.ok) {
      CI.setError(chk.error);
      return false
    }
    if (typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(S.objects);
    s.targetIndex = i;
    s.targetEntityId = S.objects[i]?.entityId || null;
    S.selected = new Set([i]);
    setStage('DIVIDE_COUNT');
    return true
  }
  if (s.command === 'FILLET') {
    if (s.stage === 'FILLET_FIRST') {
      const i = v03PickModifyEntity(p);
      if (i < 0 || !['line', 'arc', 'circle'].includes(S.objects[i]?.type)) {
        CI.setError('Select editable LINE/ARC/CIRCLE, or use Polyline option.');
        return false
      }
      s.firstEntity = i;
      s.firstPick = clonePoint(p);
      S.selected = new Set([i]);
      setStage('FILLET_SECOND');
      return true
    }
    if (s.stage === 'FILLET_SECOND') {
      const i = v03PickModifyEntity(p);
      if (i < 0 || !['line', 'arc', 'circle'].includes(S.objects[i]?.type)) return CI.setError('Select a second editable LINE/ARC/CIRCLE.'), false;
      return v03CommitFilletPair(i, p)
    }
    if (s.stage === 'FILLET_POLY_SELECT') {
      const i = v03PickModifyEntity(p);
      if (i < 0 || S.objects[i]?.type !== 'pline') {
        CI.setError('Select an editable 2D polyline.');
        return false
      }
      return v03CommitFilletPolyline(i)
    }
  }
  if (s.command === 'CHAMFER') {
    if (s.stage === 'CHAMFER_FIRST') {
      const i = v03PickModifyEntity(p);
      if (i < 0 || S.objects[i]?.type !== 'line') {
        CI.setError('Select editable LINE, or use Polyline option.');
        return false
      }
      s.firstEntity = i;
      s.firstPick = clonePoint(p);
      S.selected = new Set([i]);
      setStage('CHAMFER_SECOND');
      return true
    }
    if (s.stage === 'CHAMFER_SECOND') {
      const i = v03PickModifyEntity(p);
      if (i < 0) return CI.setError('Select a second editable LINE.'), false;
      return v03CommitChamferPair(i, p)
    }
    if (s.stage === 'CHAMFER_POLY_SELECT') {
      const i = v03PickModifyEntity(p);
      if (i < 0 || S.objects[i]?.type !== 'pline') {
        CI.setError('Select an editable 2D polyline.');
        return false
      }
      return v03CommitChamferPolyline(i)
    }
  }
  return false
}
export function invokeOption(name, source = 'input') {
  if (!CI.session) return false;
  const match = parseOption(name);
  if (!match) {
    CI.setError(`Unknown option: ${name}`);
    return false
  }
  if (!match.ok) {
    CI.setError(`Ambiguous option: ${name}`);
    return false
  }
  const o = match.option;
  record('response', `${source==='click'?'Option click':'Option'}: ${o.canonical}`);
  clearError();
  const tr = o.transition;
  const I = inquiryApi();
  if (I?.isCommand?.(CI.session.command)) return inquiryApply(I.invokeOption?.(CI.session, tr, {
    canonical: o.canonical,
    source
  }));
  const B = blockCoreApi();
  if (B?.isCommand?.(CI.session.command)) return blockCoreApply(B.invokeOption?.(CI.session, tr, {
    canonical: o.canonical,
    source
  }));
  if (CI.session.command === 'JOIN' && tr === 'join-close') return v05JoinCloseSource();
  if (tr === 'text-justify') {
    setStage('TEXT_JUSTIFY');
    return true
  }
  if (tr === 'text-style') {
    setStage('TEXT_STYLE');
    return true
  }
  if (tr.startsWith('text-just-')) {
    CI.session.textJustification = tr.slice(10);
    setStage('TEXT_INSERT');
    return true
  }
  if (tr === 'mtext-style') {
    setStage('MTEXT_STYLE');
    return true
  }
  if (tr === 'annotation-undo') return annotationUndo();
  if (tr === 'leader-undo') return annotationUndo();
  if (tr === 'leader-annotation') {
    if ((CI.session.leaderPoints || []).length < 2) {
      CI.setError('Leader requires at least two points.');
      return false
    }
    setStage('LEADER_TEXT');
    return true
  }
  if (tr === 'leader-format') {
    CI.session.leaderReturnStage = 'LEADER_NEXT';
    setStage('LEADER_FORMAT');
    return true
  }
  if (tr === 'leader-straight') {
    CI.session.leaderPathType = 'STRAIGHT';
    setStage(CI.session.leaderReturnStage || 'LEADER_NEXT');
    return true
  }
  if (tr === 'leader-spline') {
    CI.session.leaderPathType = 'SPLINE';
    setStage(CI.session.leaderReturnStage || 'LEADER_NEXT');
    return true
  }
  if (tr === 'leader-arrow') {
    CI.session.leaderArrowEnabled = true;
    setStage(CI.session.leaderReturnStage || 'LEADER_NEXT');
    return true
  }
  if (tr === 'leader-noarrow') {
    CI.session.leaderArrowEnabled = false;
    setStage(CI.session.leaderReturnStage || 'LEADER_NEXT');
    return true
  }
  if (tr === 'leader-none-annotation') return annotationCommitLeader('', true);
  if (tr.startsWith('select-')) return selectionKeyword(tr);
  if (tr === 'undo') {
    if (CI.session.command === 'LINE') return undoLine();
    if (CI.session.command === 'PLINE') return undoPline()
  }
  if (tr === 'close') {
    if (CI.session.command === 'LINE') return commitLine(true);
    if (CI.session.command === 'PLINE') return commitPline(true)
  }
  if (tr === 'pline-arc') {
    CI.session.plineMode = 'ARC';
    setStage('ARC_NEXT');
    return true
  }
  if (tr === 'pline-line') {
    CI.session.plineMode = 'LINE';
    setStage('NEXT');
    return true
  }
  if (tr === 'pline-halfwidth') return startPlineWidth('HALF');
  if (tr === 'pline-width') return startPlineWidth('FULL');
  if (tr === 'pline-length') {
    setStage('PLINE_LENGTH');
    return true
  }
  if (tr === 'circle-3p') {
    CI.session.circleTangents = [];
    setStage('CIRCLE_3P1');
    return true
  }
  if (tr === 'circle-2p') {
    setStage('CIRCLE_2P1');
    return true
  }
  if (tr === 'circle-ttr') {
    CI.session.circleTangents = [];
    setStage('CIRCLE_TTR1');
    return true
  }
  if (tr === 'circle-ttt') {
    CI.session.circleTangents = [];
    setStage('CIRCLE_TTT1');
    return true
  }
  if (tr === 'circle-diameter') {
    setStage('CIRCLE_DIAMETER');
    return true
  }
  if (tr === 'arc-center-first') {
    setStage('ARC_CENTER0');
    return true
  }
  if (tr === 'arc-center-after-start') {
    setStage('ARC_CENTER_AFTER_START');
    return true
  }
  if (tr === 'arc-end-first') {
    setStage('ARC_END_POINT');
    return true
  }
  if (tr === 'arc-center-angle') {
    setStage('ARC_CENTER_ANGLE');
    return true
  }
  if (tr === 'arc-center-length') {
    setStage('ARC_CENTER_LENGTH');
    return true
  }
  if (tr === 'arc-end-angle') {
    setStage('ARC_END_ANGLE');
    return true
  }
  if (tr === 'arc-end-direction') {
    setStage('ARC_END_DIRECTION');
    return true
  }
  if (tr === 'arc-end-radius') {
    setStage('ARC_END_RADIUS');
    return true
  }
  if (tr === 'ellipse-center') {
    setStage('ELLIPSE_CENTER');
    return true
  }
  if (tr === 'ellipse-rotation') {
    setStage('ELLIPSE_ROTATION');
    return true
  }
  if (tr === 'spline-fit') {
    if (CI.session.splinePoints.length) {
      CI.setError('Spline method can only be changed before the first point.');
      return false
    }
    CI.session.splineMethod = 'FIT';
    CI.render();
    return true
  }
  if (tr === 'spline-cv') {
    if (CI.session.splinePoints.length) {
      CI.setError('Spline method can only be changed before the first point.');
      return false
    }
    CI.session.splineMethod = 'CV';
    CI.render();
    return true
  }
  if (tr === 'spline-close') return v05SplineFinish(true);
  if (tr === 'spline-undo') {
    if (!CI.session.splinePoints.length) {
      CI.setError('Nothing to undo in SPLINE.');
      return false
    }
    CI.session.splinePoints.pop();
    v05SplineSync();
    setStage(CI.session.splinePoints.length ? 'SPLINE_NEXT' : 'SPLINE_FIRST');
    record('response', 'SPLINE: local Undo');
    return true
  }
  if (tr === 'xline-hor') {
    setStage('XLINE_HOR');
    return true
  }
  if (tr === 'xline-ver') {
    setStage('XLINE_VER');
    return true
  }
  if (tr === 'xline-ang') {
    CI.session.xlineReferenceAngle = null;
    setStage('XLINE_ANGLE');
    return true
  }
  if (tr === 'xline-reference') {
    setStage('XLINE_ANGLE_REF_SELECT');
    return true
  }
  if (tr === 'xline-bisect') {
    setStage('XLINE_BISECT_VERTEX');
    return true
  }
  if (tr === 'xline-offset') {
    CI.session.xlineThrough = false;
    setStage('XLINE_OFFSET_DISTANCE');
    return true
  }
  if (tr === 'xline-through') {
    CI.session.xlineThrough = true;
    setStage('XLINE_OFFSET_SELECT');
    return true
  }
  if (tr === 'rect-width') {
    setStage('RECT_WIDTH');
    return true
  }
  if (tr === 'rect-chamfer') {
    setStage('RECT_CHAMFER1');
    return true
  }
  if (tr === 'rect-fillet') {
    setStage('RECT_FILLET');
    return true
  }
  if (tr === 'rect-rotation') {
    setStage('RECT_ROTATION');
    return true
  }
  if (tr === 'rect-dimensions') {
    setStage('RECT_DIM_LENGTH');
    return true
  }
  if (tr === 'rect-area') {
    setStage('RECT_AREA');
    return true
  }
  if (tr === 'rect-area-length') {
    CI.session.rectAreaBy = 'LENGTH';
    setStage('RECT_AREA_DIM');
    return true
  }
  if (tr === 'rect-area-width') {
    CI.session.rectAreaBy = 'WIDTH';
    setStage('RECT_AREA_DIM');
    return true
  }
  if (tr === 'offset-through') {
    CI.session.offsetThrough = true;
    S.offsetDistance = -1;
    setStage('OFFSET_SELECT');
    record('response', 'OFFSETDIST < 0 · Through');
    return true
  }
  if (tr === 'offset-erase') {
    CI.session.returnStage = CI.session.stage;
    setStage('OFFSET_ERASE');
    return true
  }
  if (tr === 'offset-erase-yes') {
    offsetSetErase(true);
    setStage(CI.session.returnStage || 'OFFSET_DISTANCE');
    return true
  }
  if (tr === 'offset-erase-no') {
    offsetSetErase(false);
    setStage(CI.session.returnStage || 'OFFSET_DISTANCE');
    return true
  }
  if (tr === 'offset-layer') {
    CI.session.returnStage = CI.session.stage;
    setStage('OFFSET_LAYER');
    return true
  }
  if (tr === 'offset-layer-current') {
    offsetSetLayer('CURRENT');
    setStage(CI.session.returnStage || 'OFFSET_DISTANCE');
    return true
  }
  if (tr === 'offset-layer-source') {
    offsetSetLayer('SOURCE');
    setStage(CI.session.returnStage || 'OFFSET_DISTANCE');
    return true
  }
  if (tr === 'offset-multiple') {
    CI.session.offsetMultiple = true;
    record('response', 'OFFSET Multiple On');
    CI.render();
    return true
  }
  if (tr === 'offset-undo') return offsetUndo();
  if (tr === 'offset-exit') return CI.finish('complete')
  if (tr === 'polygon-edge') {
    CI.session.edgeFirst = null;
    setStage('EDGE_FIRST');
    return true
  }
  if (tr === 'polygon-inscribed') return setPolygonMode('INSCRIBED');
  if (tr === 'polygon-circumscribed') return setPolygonMode('CIRCUMSCRIBED');
  if (tr === 'transform-copy') {
    CI.session.transformCopy = true;
    record('response', `${CI.session.command}: Copy mode ON`);
    CI.render();
    return true
  }
  if (tr === 'rotate-reference') {
    CI.session.referenceP1 = null;
    CI.session.referenceAngle = null;
    setStage('ROT_REF_FIRST');
    return true
  }
  if (tr === 'scale-reference') {
    CI.session.referenceP1 = null;
    CI.session.referenceLength = null;
    setStage('SCALE_REF_FIRST');
    return true
  }
  if (tr === 'mirror-yes') return v03CommitMirror(true);
  if (tr === 'mirror-no') return v03CommitMirror(false);
  if (tr === 'blend-continuity') {
    CI.session.returnStage = CI.session.stage;
    setStage('BLEND_CONTINUITY');
    return true
  }
  if (tr === 'blend-tangent') {
    CI.session.blendContinuity = 'TANGENT';
    S.ghost = null;
    R.requestCadDrawFrame?.('blend-continuity');
    setStage(CI.session.returnStage || 'BLEND_FIRST');
    return true
  }
  if (tr === 'blend-smooth') {
    CI.session.blendContinuity = 'SMOOTH';
    S.ghost = null;
    R.requestCadDrawFrame?.('blend-continuity');
    setStage(CI.session.returnStage || 'BLEND_FIRST');
    return true
  }
  if (tr === 'break-first') {
    setStage('BREAK_FIRST');
    return true
  }
  if (tr === 'modify-local-undo') return v03LocalUndo();
  if (tr === 'te-all') {
    CI.session.boundaryAll = true;
    CI.session.boundaryIds = [];
    return teEnterBoundary()
  }
  if (tr === 'te-cutting') {
    if (CI.session.boundaryAll) CI.session.boundaryIds = [];
    CI.session.boundaryAll = false;
    CI.session.returnStage = CI.session.command + '_TARGET';
    setStage(CI.session.command + '_BOUNDARY');
    teRefreshBoundarySelection();
    return true
  }
  if (tr === 'te-fence') {
    CI.session.returnStage = CI.session.stage;
    CI.session.teSelectionPurpose = CI.session.stage.endsWith('_BOUNDARY') ? 'BOUNDARY' : 'TARGET';
    CI.session.teFencePoints = [];
    CI.session.teImplicitQuickFence = false;
    setStage('TE_FENCE');
    return true
  }
  if (tr === 'te-cross') {
    CI.session.returnStage = CI.session.stage;
    CI.session.teSelectionPurpose = CI.session.stage.endsWith('_BOUNDARY') ? 'BOUNDARY' : 'TARGET';
    CI.session.teCrossFirst = null;
    setStage('TE_CROSS_FIRST');
    return true
  }
  if (tr === 'te-fence-undo') {
    if (CI.session.teFencePoints?.length) CI.session.teFencePoints.pop();
    else CI.setError('No fence point to undo.');
    CI.render();
    return true
  }
  if (tr === 'te-mode') {
    CI.session.returnStage = CI.session.stage;
    setStage('TE_MODE');
    return true
  }
  if (tr === 'te-mode-quick') {
    teSetTrimExtendMode(1);
    CI.session.boundaryAll = true;
    CI.session.boundaryIds = [];
    setStage(CI.session.command + '_TARGET');
    teRefreshBoundarySelection();
    record('response', 'TRIMEXTENDMODE 1 · Quick');
    return true
  }
  if (tr === 'te-mode-standard') {
    teSetTrimExtendMode(0);
    CI.session.boundaryAll = false;
    CI.session.boundaryIds = [];
    setStage(CI.session.command + '_BOUNDARY');
    teRefreshBoundarySelection();
    record('response', 'TRIMEXTENDMODE 0 · Standard');
    return true
  }
  if (tr === 'te-edge') {
    CI.session.returnStage = CI.session.stage;
    setStage('TE_EDGE');
    return true
  }
  if (tr === 'te-edge-extend') {
    teSetEdgeMode(1);
    setStage(CI.session.returnStage || (CI.session.command === 'TRIM' ? 'TRIM_BOUNDARY' : 'EXTEND_BOUNDARY'));
    record('response', 'EDGEMODE 1 · Extend');
    return true
  }
  if (tr === 'te-edge-no') {
    teSetEdgeMode(0);
    setStage(CI.session.returnStage || (CI.session.command === 'TRIM' ? 'TRIM_BOUNDARY' : 'EXTEND_BOUNDARY'));
    record('response', 'EDGEMODE 0 · No Extend');
    return true
  }
  if (tr === 'te-erase') {
    CI.session.returnStage = CI.session.stage;
    setStage('TE_ERASE');
    return true
  }
  if (tr === 'te-undo') {
    if (CI.session.teChanged > 0 && S.undoStack.length > CI.session.teHistoryFloor) {
      R.cadUndo();
      CI.session.teChanged--;
      CI.session.teRedoAvailable++;
      teEnsureIds();
      teRefreshBoundarySelection();
      record('response', `${CI.session.command}: Undo`);
      CI.render()
    } else CI.setError('Nothing to undo in this TRIM/EXTEND command.');
    return true
  }
  if (tr === 'te-redo') {
    if (CI.session.teRedoAvailable > 0 && S.redoStack.length) {
      R.cadRedo();
      CI.session.teChanged++;
      CI.session.teRedoAvailable--;
      teEnsureIds();
      teRefreshBoundarySelection();
      record('response', `${CI.session.command}: Redo`);
      CI.render()
    } else CI.setError('Nothing to redo in this TRIM/EXTEND command.');
    return true
  }
  if (tr === 'array-type-rect') {
    CI.session.arrayType = 'RECT';
    setStage('ARRAY_CONFIG');
    arrayPreviewRefresh();
    return true
  }
  if (tr === 'array-type-polar') {
    CI.session.arrayType = 'POLAR';
    setStage('ARRAY_CENTER');
    return true
  }
  if (tr === 'array-type-path') {
    CI.session.arrayType = 'PATH';
    setStage('ARRAY_PATH_SELECT');
    return true
  }
  if (tr === 'array-assoc') {
    CI.session.returnStage = CI.session.stage;
    setStage('ARRAY_ASSOC');
    return true
  }
  if (tr === 'array-assoc-on') {
    CI.session.arrayAssociative = true;
    icadArraySetAssociativity(1);
    setStage(CI.session.returnStage || 'ARRAY_CONFIG');
    arrayPreviewRefresh();
    return true
  }
  if (tr === 'array-assoc-off') {
    CI.session.arrayAssociative = false;
    icadArraySetAssociativity(0);
    setStage(CI.session.returnStage || 'ARRAY_CONFIG');
    arrayPreviewRefresh();
    return true
  }
  if (tr === 'array-base') {
    CI.session.returnStage = CI.session.stage;
    setStage('ARRAY_BASE');
    return true
  }
  if (tr === 'array-count') {
    setStage('ARRAY_COUNT_ROWS');
    return true
  }
  if (tr === 'array-rows') {
    setStage('ARRAY_ROWS');
    return true
  }
  if (tr === 'array-cols') {
    setStage('ARRAY_COLS');
    return true
  }
  if (tr === 'array-spacing') {
    setStage('ARRAY_SPACING_ROW');
    return true
  }
  if (tr === 'array-unit-cell') {
    CI.session.arrayUnitP1 = null;
    setStage('ARRAY_UNIT_FIRST');
    return true
  }
  if (tr === 'array-total') {
    CI.session.arrayRectTotalRow = null;
    setStage('ARRAY_TOTAL_ROW');
    return true
  }
  if (tr === 'array-polar-rows') {
    setStage('ARRAY_POLAR_ROWS');
    return true
  }
  if (tr === 'array-polar-row-total') {
    setStage('ARRAY_POLAR_ROW_TOTAL');
    return true
  }
  if (tr === 'array-path-rows') {
    setStage('ARRAY_PATH_ROWS');
    return true
  }
  if (tr === 'array-path-row-total') {
    setStage('ARRAY_PATH_ROW_TOTAL');
    return true
  }
  if (tr === 'array-tangent') {
    CI.session.arrayTangentP1 = null;
    setStage('ARRAY_TANGENT_FIRST');
    return true
  }
  if (tr === 'array-items') {
    setStage('ARRAY_ITEMS');
    return true
  }
  if (tr === 'array-fill') {
    setStage('ARRAY_FILL');
    return true
  }
  if (tr === 'array-between') {
    setStage('ARRAY_BETWEEN');
    return true
  }
  if (tr === 'array-rotate') {
    setStage('ARRAY_ROTATE');
    return true
  }
  if (tr === 'array-rotate-on') {
    CI.session.arrayRotateItems = true;
    setStage('ARRAY_CONFIG');
    arrayPreviewRefresh();
    return true
  }
  if (tr === 'array-rotate-off') {
    CI.session.arrayRotateItems = false;
    setStage('ARRAY_CONFIG');
    arrayPreviewRefresh();
    return true
  }
  if (tr === 'array-method') {
    setStage('ARRAY_METHOD');
    return true
  }
  if (tr === 'array-method-divide') {
    CI.session.arrayMethod = 'DIVIDE';
    setStage('ARRAY_CONFIG');
    arrayPreviewRefresh();
    return true
  }
  if (tr === 'array-method-measure') {
    CI.session.arrayMethod = 'MEASURE';
    CI.session.arrayFillEntirePath = true;
    setStage('ARRAY_CONFIG');
    arrayPreviewRefresh();
    return true
  }
  if (tr === 'array-path-spacing') {
    setStage('ARRAY_PATH_SPACING');
    return true
  }
  if (tr === 'array-align') {
    setStage('ARRAY_ALIGN');
    return true
  }
  if (tr === 'array-align-on') {
    CI.session.arrayAlignItems = true;
    setStage('ARRAY_CONFIG');
    arrayPreviewRefresh();
    return true
  }
  if (tr === 'array-align-off') {
    CI.session.arrayAlignItems = false;
    setStage('ARRAY_CONFIG');
    arrayPreviewRefresh();
    return true
  }
  if (tr === 'arrayedit-accept') return arrayEditCommitPreview();
  if (tr === 'arrayedit-cancel') return arrayEditCancelPreview();
  if (tr === 'arrayedit-rows') {
    setStage('ARRAYEDIT_ROWS');
    return true
  }
  if (tr === 'arrayedit-cols') {
    setStage('ARRAYEDIT_COLS');
    return true
  }
  if (tr === 'arrayedit-spacing') {
    setStage('ARRAYEDIT_SPACING_ROW');
    return true
  }
  if (tr === 'arrayedit-items') {
    setStage('ARRAYEDIT_ITEMS');
    return true
  }
  if (tr === 'arrayedit-fill') {
    setStage('ARRAYEDIT_FILL');
    return true
  }
  if (tr === 'arrayedit-between') {
    setStage('ARRAYEDIT_BETWEEN');
    return true
  }
  if (tr === 'arrayedit-base') {
    setStage('ARRAYEDIT_BASE');
    return true
  }
  if (tr === 'arrayedit-center') {
    setStage('ARRAYEDIT_CENTER');
    return true
  }
  if (tr === 'arrayedit-rotate') {
    setStage('ARRAYEDIT_ROTATE');
    return true
  }
  if (tr === 'arrayedit-rotate-on') return arrayEditPatch({
    params: {
      rotateItems: true
    }
  });
  if (tr === 'arrayedit-rotate-off') return arrayEditPatch({
    params: {
      rotateItems: false
    }
  });
  if (tr === 'arrayedit-align-on') return arrayEditPatch({
    params: {
      alignItems: true
    }
  });
  if (tr === 'arrayedit-align-off') return arrayEditPatch({
    params: {
      alignItems: false
    }
  });
  if (tr === 'arrayedit-path-spacing') {
    setStage('ARRAYEDIT_PATH_SPACING');
    return true
  }
  if (tr === 'arrayedit-row-spacing') {
    setStage('ARRAYEDIT_ROW_SPACING');
    return true
  }
  if (tr === 'arrayedit-row-total') {
    setStage('ARRAYEDIT_ROW_TOTAL');
    return true
  }
  if (tr === 'arrayedit-method') {
    setStage('ARRAYEDIT_METHOD');
    return true
  }
  if (tr === 'arrayedit-method-divide') return arrayEditPatch({
    params: {
      method: 'DIVIDE'
    }
  });
  if (tr === 'arrayedit-method-measure') return arrayEditPatch({
    params: {
      method: 'MEASURE',
      fillEntirePath: true
    }
  });
  if (tr === 'arrayedit-align') {
    setStage('ARRAYEDIT_ALIGN');
    return true
  }
  if (tr === 'dim-linear-mtext' || tr === 'dim-linear-text') {
    CI.session.dimTextMode = tr === 'dim-linear-mtext' ? 'MTEXT' : 'TEXT';
    setStage('DIM_LINEAR_TEXT_OVERRIDE');
    return true
  }
  if (tr === 'dim-linear-angle') {
    setStage('DIM_LINEAR_TEXT_ANGLE');
    return true
  }
  if (tr === 'dim-target-mtext' || tr === 'dim-target-text') {
    CI.session.dimTextMode = tr === 'dim-target-mtext' ? 'MTEXT' : 'TEXT';
    CI.session.dimReturnStage = CI.session.stage;
    setStage('DIM_TARGET_TEXT_OVERRIDE');
    return true
  }
  if (tr === 'dim-target-angle') {
    CI.session.dimReturnStage = CI.session.stage;
    setStage('DIM_TARGET_TEXT_ANGLE');
    return true
  }
  if (tr === 'dim-angular-quadrant') {
    CI.setError('DIMANGULAR Quadrant lock remains DEFERRED in the current bounded canonical scope.');
    return true
  }
  if (tr === 'dim-linear-horizontal') {
    CI.session.dimAxis = 'H';
    CI.session.dimRotation = null;
    setStage('DIM_LINEAR_LOCATION');
    return true
  }
  if (tr === 'dim-linear-vertical') {
    CI.session.dimAxis = 'V';
    CI.session.dimRotation = null;
    setStage('DIM_LINEAR_LOCATION');
    return true
  }
  if (tr === 'dim-linear-rotated') {
    setStage('DIM_LINEAR_ROTATION');
    return true
  }
  if (tr === 'dim-ordinate-x') {
    CI.session.dimOrdinateAxis = 'X';
    CI.render();
    return true
  }
  if (tr === 'dim-ordinate-y') {
    CI.session.dimOrdinateAxis = 'Y';
    CI.render();
    return true
  }
  if (tr === 'dim-undo') return dimUndo();
  if (tr === 'dim-chain-select') {
    CI.session.dimBaseId = null;
    setStage('DIM_CHAIN_BASE');
    return true
  }
  if (tr === 'fillet-radius') {
    CI.session.returnStage = CI.session.stage;
    setStage('FILLET_RADIUS');
    return true
  }
  if (tr === 'fillet-trim') {
    CI.session.returnStage = CI.session.stage;
    setStage('FILLET_TRIM');
    return true
  }
  if (tr === 'fillet-trim-yes') {
    CI.session.trimMode = true;
    v03SyncModifyDefaults();
    setStage(CI.session.returnStage || 'FILLET_FIRST');
    return true
  }
  if (tr === 'fillet-trim-no') {
    CI.session.trimMode = false;
    v03SyncModifyDefaults();
    setStage(CI.session.returnStage || 'FILLET_FIRST');
    return true
  }
  if (tr === 'fillet-polyline') {
    setStage('FILLET_POLY_SELECT');
    return true
  }
  if (tr === 'fillet-multiple') {
    CI.session.multiple = !CI.session.multiple;
    record('response', `FILLET Multiple ${CI.session.multiple?'On':'Off'}`);
    CI.render();
    return true
  }
  if (tr === 'chamfer-distance') {
    CI.session.returnStage = CI.session.stage;
    setStage('CHAMFER_DISTANCE1');
    return true
  }
  if (tr === 'chamfer-angle') {
    CI.session.returnStage = CI.session.stage;
    setStage('CHAMFER_ANGLE_DISTANCE');
    return true
  }
  if (tr === 'chamfer-trim') {
    CI.session.returnStage = CI.session.stage;
    setStage('CHAMFER_TRIM');
    return true
  }
  if (tr === 'chamfer-trim-yes') {
    CI.session.trimMode = true;
    v03SyncModifyDefaults();
    setStage(CI.session.returnStage || 'CHAMFER_FIRST');
    return true
  }
  if (tr === 'chamfer-trim-no') {
    CI.session.trimMode = false;
    v03SyncModifyDefaults();
    setStage(CI.session.returnStage || 'CHAMFER_FIRST');
    return true
  }
  if (tr === 'chamfer-method') {
    CI.session.returnStage = CI.session.stage;
    setStage('CHAMFER_METHOD');
    return true
  }
  if (tr === 'chamfer-method-distance') {
    CI.session.chamferMethod = 'DISTANCE';
    v03SyncModifyDefaults();
    setStage(CI.session.returnStage || 'CHAMFER_FIRST');
    return true
  }
  if (tr === 'chamfer-method-angle') {
    CI.session.chamferMethod = 'ANGLE';
    v03SyncModifyDefaults();
    setStage(CI.session.returnStage || 'CHAMFER_FIRST');
    return true
  }
  if (tr === 'chamfer-polyline') {
    setStage('CHAMFER_POLY_SELECT');
    return true
  }
  if (tr === 'chamfer-multiple') {
    CI.session.multiple = !CI.session.multiple;
    record('response', `CHAMFER Multiple ${CI.session.multiple?'On':'Off'}`);
    CI.render();
    return true
  }
  if (tr === 'hatch-select') {
    S.selected.clear();
    CI.session.selectionOp = 'ADD';
    setStage('SELECT');
    return true
  }
  if (tr === 'hatch-pattern') {
    CI.session.hatchReturn = (CI.session.hatchEditTarget !== null && Number.isInteger(CI.session.hatchEditTarget)) ? 'HATCH_PROPERTIES' : (CI.session.hatchRows?.length ? 'HATCH_CONFIRM' : 'HATCH_PICK');
    setStage('HATCH_PATTERN');
    return true
  }
  if (tr === 'hatch-properties') {
    CI.session.hatchReturn = CI.session.hatchRows?.length ? 'HATCH_CONFIRM' : 'HATCH_PICK';
    if ([...S.selected].some(i => S.objects[i]?.type === 'hatch')) return v04EditSelectedHatch();
    setStage('HATCH_PROPERTIES');
    return true
  }
  if (tr === 'hatch-pattern-solid') return v04SetHatchPattern('SOLID');
  if (tr === 'hatch-pattern-ansi31') return v04SetHatchPattern('ANSI31');
  if (tr === 'hatch-pattern-user') return v04SetHatchPattern('USER');
  if (tr === 'hatch-pattern-gradient') return v04SetHatchPattern('GRADIENT');
  if (tr === 'hatch-angle') {
    setStage('HATCH_ANGLE');
    return true
  }
  if (tr === 'hatch-scale') {
    setStage('HATCH_SCALE');
    return true
  }
  if (tr === 'hatch-spacing') {
    setStage('HATCH_SPACING');
    return true
  }
  if (tr === 'hatch-color') {
    setStage('HATCH_COLOR');
    return true
  }
  if (tr === 'hatch-transparency') {
    setStage('HATCH_TRANSPARENCY');
    return true
  }
  if (tr === 'hatch-island') {
    setStage('HATCH_ISLAND');
    return true
  }
  if (tr === 'hatch-island-normal') {
    CI.session.hatchIsland = 'NORMAL'
  } else if (tr === 'hatch-island-outer') {
    CI.session.hatchIsland = 'OUTER'
  } else if (tr === 'hatch-island-ignore') {
    CI.session.hatchIsland = 'IGNORE'
  } else if (tr === 'hatch-assoc') {
    setStage('HATCH_ASSOC');
    return true
  } else if (tr === 'hatch-assoc-on') {
    CI.session.hatchAssociative = true
  } else if (tr === 'hatch-assoc-off') {
    CI.session.hatchAssociative = false
  } else if (tr === 'hatch-origin') {
    setStage('HATCH_ORIGIN');
    return true
  } else if (tr.startsWith('hatch-island-') || tr.startsWith('hatch-assoc-')) {
    if (CI.session.hatchEditTarget !== null && Number.isInteger(CI.session.hatchEditTarget)) v04ApplyHatchEdit();
    if (CI.session.hatchRows?.length) {
      v04RebuildHatchPreview();
      setStage('HATCH_CONFIRM')
    } else setStage(CI.session.hatchReturn || 'HATCH_PICK');
    return true
  }
  if (tr === 'rev-rectangular') {
    CI.session.revPath = [];
    setStage('REV_RECT_FIRST');
    return true
  }
  if (tr === 'rev-polygonal') {
    CI.session.revPath = [];
    setStage('REV_POLY_FIRST');
    return true
  }
  if (tr === 'rev-freehand') {
    CI.session.revFreehand = [];
    CI.session.revFreehandActive = false;
    setStage('REV_FREEHAND_READY');
    return true
  }
  if (tr === 'rev-object') {
    setStage('REV_OBJECT');
    return true
  }
  if (tr === 'rev-arc') {
    CI.session.revReturn = CI.session.stage;
    setStage('REV_ARC_LENGTH');
    return true
  }
  if (tr === 'rev-style') {
    CI.session.revReturn = CI.session.stage;
    setStage('REV_STYLE');
    return true
  }
  if (tr === 'rev-style-normal' || tr === 'rev-style-calligraphy') {
    CI.session.revStyle = tr === 'rev-style-normal' ? 'NORMAL' : 'CALLIGRAPHY';
    if (CI.session.revEditTarget !== null && Number.isInteger(CI.session.revEditTarget)) v04ApplyRevEdit('style');
    setStage(CI.session.revReturn || 'REV_RECT_FIRST');
    return true
  }
  if (tr === 'rev-reverse') {
    CI.session.revDirection = -(CI.session.revDirection || 1);
    if (CI.session.revEditTarget !== null && Number.isInteger(CI.session.revEditTarget)) v04ApplyRevEdit('reverse');
    if (CI.session.revPath?.length) v04RevPreview(CI.session.revPath, CI.session.revClosed);
    record('response', `Reverse direction ${CI.session.revDirection>0?'Normal':'Reversed'}`);
    CI.render();
    return true
  }
  if (tr === 'rev-modify') {
    setStage('REV_MODIFY_SELECT');
    return true
  }
  if (tr === 'rev-undo') {
    if (CI.session.revPath.length > 1) {
      CI.session.revPath.pop();
      v04RevPreview(CI.session.revPath, false);
      CI.render();
      return true
    }
    CI.setError('Nothing to undo in revision cloud path.');
    return false
  }
  CI.setError(`Option unavailable: ${o.canonical}`);
  return false
}
