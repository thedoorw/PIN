// 093-07 Command entry and submission (enter/submit).
// Split from 093-command-interaction-v01.js (stmts 292-293).
import {
  geometryTolerance
} from '../platform/core/core.js';
import {
  G,
  S
} from '../platform/core/state.js';
import {
  CI
} from './093-00-context.js';
import {
  blockCoreApi,
  blockCoreApply,
  inquiryApi,
  inquiryApply,
  record
} from './093-01-shell-options.js';
import {
  clearError,
  fromOverrideResolveText,
  numeric,
  parseOption,
  parsePoint,
  promptState,
  setStage
} from './093-02-prompt-session.js';
import {
  V05,
  v05ArcCommit,
  v05CircleCommit,
  v05CircleTTR,
  v05CommitEntities,
  v05EllipseAngleToParam,
  v05EllipseBaseReady,
  v05EllipseSetOtherDistance,
  v05LocalToWorld,
  v05RectAreaDimensions,
  v05RectCommit,
  v05SplineFinish
} from './093-03-dim-draw-offset.js';
import {
  teApplyBulkSelection,
  teEnterBoundary,
  v03CommitBreak,
  v03CommitDivide,
  v03CommitMirror,
  v03CommitStretch,
  v03FinalizeOpenTransaction,
  v03SyncModifyDefaults
} from './093-04-trim-modify.js';
import {
  acceptPlineWidthValue,
  annotationCommitLeader,
  annotationCommitText,
  annotationEngine,
  arrayCommitSession,
  arrayEditCommitPreview,
  arrayEditPatch,
  arrayPreviewRefresh,
  commitLine,
  commitPline,
  continueArcFromPrevious,
  continueLineFromPrevious,
  continuePlineFromPrevious,
  copyAt,
  endSelection,
  plineLength,
  polygonRadiusNumber,
  setPolygonMode,
  transformSelected,
  v04ApplyHatchEdit,
  v04ApplyRevEdit,
  v04CommitHatch,
  v04CommitRev,
  v04RebuildHatchPreview,
  v04SetHatchPattern
} from './093-05-hatch-selection-draw.js';
import {
  acceptPoint,
  invokeOption
} from './093-06-dispatch-accept.js';

export function enter() {
  if (!CI.session) {
    if (typeof G.v31RepeatLast === 'function') return G.v31RepeatLast();
    return false
  }
  clearError();
  const c = CI.session.command,
    st = CI.session.stage,
    s = CI.session;
  record('response', 'Enter');
  const I = inquiryApi();
  if (I?.isCommand?.(c)) return inquiryApply(I.enter?.(s));
  const B = blockCoreApi();
  if (B?.isCommand?.(c)) {
    const r = B.enter?.(s);
    if (r) return blockCoreApply(r)
  }
  if (st === 'SELECT') return endSelection();
  if (st === 'SELECT_WINDOW_FIRST' || st === 'SELECT_WINDOW_SECOND') {
    CI.setError('Specify a selection corner.');
    return false
  }
  if (c === 'TEXT') {
    if (st === 'TEXT_HEIGHT') {
      s.textHeight = Math.max(.1, Number(s.textHeight) || S.state.textSize || 22);
      setStage('TEXT_ROTATION');
      return true
    }
    if (st === 'TEXT_ROTATION') {
      s.textRotation = (typeof G.navUcsAngle === 'function' ? G.navUcsAngle() : 0);
      setStage('TEXT_CONTENT');
      return true
    }
    if (st === 'TEXT_CONTENT') return annotationCommitText('');
    CI.setError('Complete the current TEXT input.');
    return false
  }
  if (c === 'MTEXT') {
    CI.setError('Specify both MTEXT box corners.');
    return false
  }
  if (c === 'LEADER') {
    if (st === 'LEADER_NEXT' && s.leaderPoints.length >= 2) {
      setStage('LEADER_TEXT');
      return true
    }
    if (st === 'LEADER_FORMAT') {
      setStage('LEADER_NEXT');
      return true
    }
    if (st === 'LEADER_TEXT') return annotationCommitLeader('', true);
    CI.setError('Leader requires at least two points.');
    return false
  }
  if (c === 'CENTERMARK' && st === 'CENTERMARK_SELECT') return CI.finish(`complete · ${s.centerMarkCreated||0} center mark(s)`)
  if (c === 'LINE') {
    if (st === 'NEXT') return commitLine(false);
    if (st === 'FIRST') return continueLineFromPrevious();
    CI.setError('Specify first point.');
    return false
  }
  if (c === 'PLINE') {
    if (st === 'FIRST') return continuePlineFromPrevious();
    if (st === 'NEXT' || st === 'ARC_NEXT') return commitPline(false);
    if (st === 'PLINE_WIDTH_START') return acceptPlineWidthValue(s.plineWidth / (s.pendingWidthKind === 'HALF' ? 2 : 1));
    if (st === 'PLINE_WIDTH_END') return acceptPlineWidthValue(s.pendingWidthStartInput);
    if (st === 'PLINE_LENGTH' && s.lastSegmentLength) return plineLength(s.lastSegmentLength);
    CI.setError('A value or point is required.');
    return false
  }
  if (c === 'POLYGON') {
    if (st === 'SIDES') {
      s.sideCount = 4;
      S.polygonCommandState.sideCount = 4;
      setStage('CENTER');
      return true
    }
    if (st === 'MODE') return setPolygonMode('INSCRIBED');
    CI.setError(st === 'RADIUS' ? 'Specify radius.' : st.startsWith('EDGE') ? 'Specify edge endpoint.' : 'Specify center point.');
    return false
  }
  if (c === 'CIRCLE') {
    CI.setError('A point or radius is required.');
    return false
  }
  if (c === 'ARC') {
    if (st === 'ARC_START') return continueArcFromPrevious();
    CI.setError('A point or construction value is required.');
    return false
  }
  if (c === 'POINT') {
    CI.setError('Specify a point.');
    return false
  }
  if (c === 'ELLIPSE' || c === 'ELLIPSEARC') {
    if (st === 'ELLIPSE_ROTATION') {
      s.ellipseRy = s.ellipseRx;
      return v05EllipseBaseReady()
    }
    CI.setError('Ellipse requires a point or distance.');
    return false
  }
  if (c === 'SPLINE') {
    if (st === 'SPLINE_NEXT') return v05SplineFinish(false);
    CI.setError('Specify the first spline point.');
    return false
  }
  if (c === 'XLINE') {
    if (['XLINE_SECOND', 'XLINE_HOR', 'XLINE_VER', 'XLINE_ANG_POINT', 'XLINE_OFFSET_SELECT'].includes(st)) return CI.finish('complete');
    if (st === 'XLINE_ANGLE') {
      s.xlineReferenceAngle = null;
      s.xlineAngle = 0;
      setStage('XLINE_ANG_POINT');
      return true
    }
    if (st === 'XLINE_ANGLE_REF_DELTA') {
      s.xlineAngle = 0;
      setStage('XLINE_ANG_POINT');
      return true
    }
    if (st === 'XLINE_OFFSET_DISTANCE') {
      if (!(s.xlineOffsetDistance > V05.EPS)) {
        CI.setError('Offset distance must be greater than zero.');
        return false
      }
      s.xlineThrough = false;
      setStage('XLINE_OFFSET_SELECT');
      return true
    }
    CI.setError('A point or option is required.');
    return false
  }
  if (c === 'RECT') {
    if (st === 'RECT_WIDTH') {
      setStage(s.rectFirst ? 'RECT_SECOND' : 'RECT_FIRST');
      return true
    }
    if (st === 'RECT_CHAMFER1') {
      setStage('RECT_CHAMFER2');
      return true
    }
    if (st === 'RECT_CHAMFER2' || st === 'RECT_FILLET') {
      setStage(s.rectFirst ? 'RECT_SECOND' : 'RECT_FIRST');
      return true
    }
    if (st === 'RECT_ROTATION') {
      setStage('RECT_SECOND');
      return true
    }
    if (st === 'RECT_AREA_MODE') {
      s.rectAreaBy = 'LENGTH';
      setStage('RECT_AREA_DIM');
      return true
    }
    CI.setError('A rectangle point or value is required.');
    return false
  }
  if (c === 'DIMLINEAR' || c === 'DIMALIGNED') {
    if (st === 'DIM_LINEAR_FIRST') {
      setStage('DIM_LINEAR_OBJECT');
      return true
    }
    if (st === 'DIM_LINEAR_ROTATION') {
      CI.session.dimRotation = 0;
      CI.session.dimAxis = 'ROTATED';
      setStage('DIM_LINEAR_LOCATION');
      return true
    }
    if (st === 'DIM_LINEAR_TEXT_OVERRIDE') {
      CI.session.dimTextOverride = '';
      CI.session.dimTextMode = null;
      setStage('DIM_LINEAR_LOCATION');
      return true
    }
    if (st === 'DIM_LINEAR_TEXT_ANGLE') {
      CI.session.dimTextAngle = 0;
      setStage('DIM_LINEAR_LOCATION');
      return true
    }
    CI.setError('A definition point or dimension location is required.');
    return false
  }
  if (c === 'DIMANGULAR') {
    if (st === 'DIM_ANGULAR_SELECT1') {
      setStage('DIM_ANGULAR_VERTEX');
      return true
    }
    if (st === 'DIM_TARGET_TEXT_OVERRIDE') {
      CI.session.dimTextOverride = '';
      CI.session.dimTextMode = null;
      setStage(CI.session.dimReturnStage || 'DIM_ANGULAR_LOCATION');
      return true
    }
    if (st === 'DIM_TARGET_TEXT_ANGLE') {
      CI.session.dimTextAngle = 0;
      setStage(CI.session.dimReturnStage || 'DIM_ANGULAR_LOCATION');
      return true
    }
    CI.setError('Complete the angular dimension selection or point input.');
    return false
  }
  if (['DIMRADIUS', 'DIMDIAMETER'].includes(c) && st === 'DIM_TARGET_TEXT_OVERRIDE') {
    CI.session.dimTextOverride = '';
    CI.session.dimTextMode = null;
    setStage(CI.session.dimReturnStage || 'DIM_RADIAL_LOCATION');
    return true
  }
  if (['DIMRADIUS', 'DIMDIAMETER'].includes(c) && st === 'DIM_TARGET_TEXT_ANGLE') {
    CI.session.dimTextAngle = 0;
    setStage(CI.session.dimReturnStage || 'DIM_RADIAL_LOCATION');
    return true
  }
  if (['DIMRADIUS', 'DIMDIAMETER', 'DIMARC', 'DIMORDINATE'].includes(c)) {
    CI.setError('Complete the current Dimension input.');
    return false
  }
  if (c === 'DIMCONTINUE' || c === 'DIMBASELINE') {
    if (st === 'DIM_CHAIN_NEXT') return CI.finish(`complete · ${s.dimCreated||0} dimension(s)`);
    CI.setError('Select a valid base dimension.');
    return false
  }
  if (c === 'OFFSET') {
    if (st === 'OFFSET_DISTANCE') {
      if (s.offsetThrough || Number(S.offsetDistance) < 0) {
        s.offsetThrough = true;
        setStage('OFFSET_SELECT');
        return true
      }
      if (s.offsetDistance > V05.EPS) {
        s.offsetThrough = false;
        setStage('OFFSET_SELECT');
        return true
      }
      CI.setError('Offset distance must be greater than zero or use Through.');
      return false
    }
    if (st === 'OFFSET_ERASE' || st === 'OFFSET_LAYER') {
      setStage(s.returnStage || 'OFFSET_DISTANCE');
      return true
    }
    if (st === 'OFFSET_SELECT' || st === 'OFFSET_SIDE') return CI.finish('complete');
    CI.setError('Specify the offset side/through point or choose an option.');
    return false
  }
  if (['ARRAY', 'ARRAYRECT', 'ARRAYPOLAR', 'ARRAYPATH'].includes(c)) {
    if (st === 'SELECT') return endSelection();
    if (st === 'ARRAY_CONFIG') return arrayCommitSession();
    CI.setError('Complete the current ARRAY input or option.');
    return false
  }
  if (c === 'ARRAYEDIT') {
    if (st === 'ARRAYEDIT_CONFIRM') return arrayEditCommitPreview();
    if (st === 'ARRAYEDIT_CONFIG') return CI.finish('complete');
    CI.setError('Complete the current ARRAYEDIT input.');
    return false
  }
  if (c === 'JOIN') {
    return st === 'SELECT' ? endSelection() : false
  }
  if (c === 'BLEND') {
    if (st === 'BLEND_CONTINUITY') {
      setStage(s.returnStage || 'BLEND_FIRST');
      return true
    }
    CI.setError('Select a supported open curve endpoint or choose Continuity.');
    return false
  }
  if (c === 'EXPLODE') {
    CI.setError('Complete the shared selection set or press Esc.');
    return false
  }
  if (c === 'ROTATE') {
    if (st === 'ROT_REF_FIRST') {
      s.referenceAngle = 0;
      setStage('ROT_REF_NEW');
      return true
    }
    CI.setError('An angle or point is required.');
    return false
  }
  if (c === 'SCALE') {
    if (st === 'FACTOR') return transformSelected('SCALE', 1);
    if (st === 'SCALE_REF_FIRST') {
      s.referenceLength = 1;
      setStage('SCALE_REF_NEW');
      return true
    }
    CI.setError('A scale value or point is required.');
    return false
  }
  if (c === 'MOVE') {
    if (st === 'SECOND' && s.base) {
      const p = {
        x: s.base.x * 2,
        y: s.base.y * 2
      };
      return transformSelected('MOVE', p)
    }
    CI.setError('A point is required.');
    return false
  }
  if (c === 'STRETCH') {
    if (st === 'SECOND' && s.base) {
      const p = {
        x: s.base.x * 2,
        y: s.base.y * 2
      };
      return v03CommitStretch(p)
    }
    CI.setError('A point is required.');
    return false
  }
  if (c === 'COPY') {
    if (st === 'SECOND') {
      if (s.copyCount > 0) return CI.finish('complete');
      const p = {
        x: s.base.x * 2,
        y: s.base.y * 2
      };
      return copyAt(p) && CI.finish('complete')
    }
    CI.setError('A point is required.');
    return false
  }
  if (c === 'MIRROR') {
    if (st === 'MIRROR_ERASE') return v03CommitMirror(false);
    CI.setError('Specify mirror line points.');
    return false
  }
  if (c === 'BREAK') {
    CI.setError(st === 'BREAK_SELECT' ? 'Select an object.' : 'Specify a break point.');
    return false
  }
  if (c === 'BREAKATPOINT') {
    CI.setError(st === 'BREAKATPOINT_SELECT' ? 'Select an open object.' : 'Specify an interior break point.');
    return false
  }
  if (c === 'DIVIDE') {
    CI.setError(st === 'DIVIDE_COUNT' ? 'Enter number of segments.' : 'Select an object.');
    return false
  }
  if (['TRIM', 'EXTEND'].includes(c)) {
    if (st === c + '_BOUNDARY') return teEnterBoundary();
    if (st === c + '_TARGET') {
      S.selected.clear();
      return CI.finish(`complete · ${s.teChanged||0} edit(s)`)
    }
    if (st === 'TE_EDGE' || st === 'TE_MODE') {
      setStage(s.returnStage || (c === 'TRIM' ? 'TRIM_BOUNDARY' : 'EXTEND_BOUNDARY'));
      return true
    }
    if (st === 'TE_ERASE') {
      setStage(s.returnStage || 'TRIM_TARGET');
      return true
    }
    if (st === 'TE_FENCE') {
      if ((s.teFencePoints || []).length < 2) {
        CI.setError('Fence requires at least two points.');
        return false
      }
      return teApplyBulkSelection('FENCE', s.teFencePoints)
    }
    if (st === 'TE_CROSS_FIRST' || st === 'TE_CROSS_SECOND') {
      CI.setError('Crossing requires two corner points.');
      return false
    }
  }
  if (c === 'FILLET') {
    if (st === 'FILLET_RADIUS') {
      s.filletRadius = Math.max(0, s.filletRadius || 0);
      setStage(s.returnStage || 'FILLET_FIRST');
      return true
    }
    if (st === 'FILLET_TRIM') {
      setStage(s.returnStage || 'FILLET_FIRST');
      return true
    }
    if (s.multiple && st === 'FILLET_FIRST') return v03FinalizeOpenTransaction('complete · Multiple');
    CI.setError('Select an object or enter an option.');
    return false
  }
  if (c === 'CHAMFER') {
    if (st === 'CHAMFER_DISTANCE1') {
      setStage('CHAMFER_DISTANCE2');
      return true
    }
    if (st === 'CHAMFER_DISTANCE2') {
      setStage(s.returnStage || 'CHAMFER_FIRST');
      return true
    }
    if (st === 'CHAMFER_ANGLE_DISTANCE') {
      setStage('CHAMFER_ANGLE_VALUE');
      return true
    }
    if (st === 'CHAMFER_ANGLE_VALUE' || st === 'CHAMFER_TRIM' || st === 'CHAMFER_METHOD') {
      setStage(s.returnStage || 'CHAMFER_FIRST');
      return true
    }
    if (s.multiple && st === 'CHAMFER_FIRST') return v03FinalizeOpenTransaction('complete · Multiple');
    CI.setError('Select a line or enter an option.');
    return false
  }
  if (c === 'HATCH') {
    if (st === 'HATCH_CONFIRM') return v04CommitHatch();
    if (st === 'HATCH_PATTERN') return v04SetHatchPattern(s.hatchPattern);
    if (st === 'HATCH_ANGLE' || st === 'HATCH_SCALE' || st === 'HATCH_SPACING' || st === 'HATCH_TRANSPARENCY' || st === 'HATCH_COLOR') {
      setStage(s.hatchReturn || 'HATCH_PICK');
      return true
    }
    if (st === 'HATCH_PROPERTIES') {
      setStage(s.hatchReturn || 'HATCH_PICK');
      return true
    }
    CI.setError('Pick an internal point, select boundary objects, or choose an option.');
    return false
  }
  if (c === 'REVCLOUD') {
    if (st === 'REV_POLY_NEXT') {
      if (s.revPath.length < 3) {
        CI.setError('Polygonal revision cloud needs at least three points.');
        return false
      }
      return v04CommitRev(s.revPath, true)
    }
    if (st === 'REV_MODIFY') return CI.finish('edit complete');
    if (st === 'REV_STYLE') {
      setStage(s.revReturn || 'REV_RECT_FIRST');
      return true
    }
    CI.setError('A point or option is required.');
    return false
  }
  return false
}
export function submit(raw, source = 'commandline') {
  if (!CI.session) return false;
  const rawText = String(raw ?? '');
  if (CI.session.command === 'TEXT' && CI.session.stage === 'TEXT_CONTENT') return annotationCommitText(rawText);
  if (CI.session.command === 'LEADER' && CI.session.stage === 'LEADER_TEXT') {
    const leaderTextKey = rawText.trim().toUpperCase();
    if (!leaderTextKey) return annotationCommitLeader('', true);
    if (['N', 'NONE', 'NOANNOTATION'].includes(leaderTextKey)) return annotationCommitLeader('', true);
    return annotationCommitLeader(rawText)
  }
  const text = rawText.trim();
  if (!text) return enter();
  record('response', `> ${text}`);
  clearError();
  const fromText = fromOverrideResolveText(text);
  if (fromText?.handled) {
    if (fromText.point) {
      const accepted = acceptPoint(fromText.point, source);
      if (accepted && typeof G.v312RestoreOsnapOverride === 'function') G.v312RestoreOsnapOverride('from-offset-point');
      return accepted
    }
    return true
  }
  if (CI.session.command === 'BREAK' && CI.session.stage === 'BREAK_SECOND' && ['@', '@0,0'].includes(text.replace(/\s+/g, ''))) return v03CommitBreak(CI.session.breakFirst.q);
  const opt = parseOption(text);
  if (opt) {
    if (!opt.ok) {
      CI.setError(`Ambiguous option: ${text}`);
      return true
    }
    return invokeOption(opt.option.canonical, source)
  }
  const B = blockCoreApi();
  if (B?.isCommand?.(CI.session.command)) {
    const r = B.acceptText?.(CI.session, text, {
      source
    });
    if (r) return blockCoreApply(r)
  }
  const s = CI.session,
    c = s.command,
    st = s.stage;
  if ((c === 'DIMLINEAR' || c === 'DIMALIGNED') && st === 'DIM_LINEAR_TEXT_OVERRIDE') {
    s.dimTextOverride = rawText;
    s.dimTextMode = null;
    setStage('DIM_LINEAR_LOCATION');
    return true
  }
  if ((c === 'DIMLINEAR' || c === 'DIMALIGNED') && st === 'DIM_LINEAR_TEXT_ANGLE') {
    const n = numeric(text, 'float');
    if (n !== null) {
      s.dimTextAngle = n * Math.PI / 180;
      setStage('DIM_LINEAR_LOCATION');
      return true
    }
  }
  if (['DIMANGULAR', 'DIMRADIUS', 'DIMDIAMETER'].includes(c) && st === 'DIM_TARGET_TEXT_OVERRIDE') {
    s.dimTextOverride = rawText;
    s.dimTextMode = null;
    setStage(s.dimReturnStage || (c === 'DIMANGULAR' ? 'DIM_ANGULAR_LOCATION' : 'DIM_RADIAL_LOCATION'));
    return true
  }
  if (['DIMANGULAR', 'DIMRADIUS', 'DIMDIAMETER'].includes(c) && st === 'DIM_TARGET_TEXT_ANGLE') {
    const n = numeric(text, 'float');
    if (n !== null) {
      s.dimTextAngle = n * Math.PI / 180;
      setStage(s.dimReturnStage || (c === 'DIMANGULAR' ? 'DIM_ANGULAR_LOCATION' : 'DIM_RADIAL_LOCATION'));
      return true
    }
  }
  if (c === 'TEXT') {
    if (st === 'TEXT_STYLE') {
      const A = annotationEngine(),
        name = S.textStyles?.items?.[text] ? text : Object.keys(S.textStyles?.items || {}).find(k => k.toUpperCase() === text.toUpperCase());
      if (!name) {
        CI.setError(`Text style not found: ${text}`);
        return true
      }
      s.textStyle = name;
      setStage('TEXT_INSERT');
      return true
    }
    if (st === 'TEXT_HEIGHT') {
      const n = numeric(text, 'float');
      if (n !== null) {
        if (!(n > 0)) {
          CI.setError('Text height must be greater than zero.');
          return true
        }
        s.textHeight = n;
        setStage('TEXT_ROTATION');
        return true
      }
    }
    if (st === 'TEXT_ROTATION') {
      const n = numeric(text, 'float');
      if (n !== null) {
        s.textRotation = (typeof G.navUcsAngle === 'function' ? G.navUcsAngle() : 0) + n * Math.PI / 180;
        setStage('TEXT_CONTENT');
        return true
      }
    }
  }
  if (c === 'MTEXT' && st === 'MTEXT_STYLE') {
    const name = S.textStyles?.items?.[text] ? text : Object.keys(S.textStyles?.items || {}).find(k => k.toUpperCase() === text.toUpperCase());
    if (!name) {
      CI.setError(`Text style not found: ${text}`);
      return true
    }
    s.textStyle = name;
    setStage('MTEXT_FIRST');
    return true
  }
  if (c === 'CIRCLE' && st === 'CIRCLE_RADIUS') {
    const n = numeric(text, 'float');
    if (n !== null) return v05CircleCommit(CI.session.circleCenter, n, 'Center-Radius')
  }
  if (c === 'CIRCLE' && st === 'CIRCLE_DIAMETER') {
    const n = numeric(text, 'float');
    if (n !== null) return v05CircleCommit(CI.session.circleCenter, n / 2, 'Center-Diameter')
  }
  if (c === 'CIRCLE' && st === 'CIRCLE_TTR_RADIUS') {
    const n = numeric(text, 'float');
    if (n !== null) {
      CI.session.circleRadius = n;
      return v05CircleTTR()
    }
  }
  if (c === 'ARC' && st === 'ARC_CENTER_ANGLE') {
    const n = numeric(text, 'float');
    if (n !== null) return v05ArcCommit(V05.arcFromStartCenterAngle(CI.session.arcStart, CI.session.arcCenter, n), 'Start-Center-Angle')
  }
  if (c === 'ARC' && st === 'ARC_CENTER_LENGTH') {
    const n = numeric(text, 'float');
    if (n !== null) return v05ArcCommit(V05.arcFromStartCenterLength(CI.session.arcStart, CI.session.arcCenter, n), 'Start-Center-Length')
  }
  if (c === 'ARC' && st === 'ARC_END_ANGLE') {
    const n = numeric(text, 'float');
    if (n !== null) return v05ArcCommit(V05.arcFromStartEndAngle(CI.session.arcStart, CI.session.arcEnd, n), 'Start-End-Angle')
  }
  if (c === 'ARC' && st === 'ARC_END_DIRECTION') {
    const n = numeric(text, 'float');
    if (n !== null) {
      const ucsDeg = (typeof G.navUcsAngle === 'function' ? G.navUcsAngle() * 180 / Math.PI : 0);
      return v05ArcCommit(V05.arcFromStartEndDirection(CI.session.arcStart, CI.session.arcEnd, n + ucsDeg), 'Start-End-Direction')
    }
  }
  if (c === 'ARC' && st === 'ARC_END_RADIUS') {
    const n = numeric(text, 'float');
    if (n !== null) return v05ArcCommit(V05.arcFromStartEndRadius(CI.session.arcStart, CI.session.arcEnd, n), 'Start-End-Radius')
  }
  if ((c === 'ELLIPSE' || c === 'ELLIPSEARC') && st === 'ELLIPSE_OTHER') {
    const n = numeric(text, 'float');
    if (n !== null) return v05EllipseSetOtherDistance(n)
  }
  if ((c === 'ELLIPSE' || c === 'ELLIPSEARC') && st === 'ELLIPSE_ROTATION') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (Math.abs(n) >= 89.4) {
        CI.setError('Ellipse rotation must be less than 89.4 degrees in magnitude.');
        return true
      }
      CI.session.ellipseRy = Math.abs(CI.session.ellipseRx * Math.cos(n * Math.PI / 180));
      return v05EllipseBaseReady()
    }
  }
  if (c === 'ELLIPSEARC' && st === 'EARC_START') {
    const n = numeric(text, 'float');
    if (n !== null) {
      const angle = n * Math.PI / 180,
        param = v05EllipseAngleToParam(CI.session, angle);
      if (!Number.isFinite(param)) {
        CI.setError('Elliptical arc angle cannot be resolved.');
        return true
      }
      CI.session.earcStart = param;
      setStage('EARC_END');
      return true
    }
  }
  if (c === 'ELLIPSEARC' && st === 'EARC_END') {
    const n = numeric(text, 'float');
    if (n !== null) {
      const angle = n * Math.PI / 180,
        end = v05EllipseAngleToParam(CI.session, angle);
      if (!Number.isFinite(end)) {
        CI.setError('Elliptical arc angle cannot be resolved.');
        return true
      }
      if (Math.abs(V05.norm(end - CI.session.earcStart)) < 1e-6) {
        CI.setError('Elliptical arc start and end angles must differ.');
        return true
      }
      return v05CommitEntities([{
        type: 'ellipsearc',
        c: CI.session.ellipseCenter,
        rx: CI.session.ellipseRx,
        ry: CI.session.ellipseRy,
        rotation: CI.session.ellipseRotation,
        start: CI.session.earcStart,
        end,
        ccw: true
      }], 'ELLIPSEARC', 'complete')
    }
  }
  if (c === 'XLINE' && st === 'XLINE_ANGLE') {
    const n = numeric(text, 'float');
    if (n !== null) {
      CI.session.xlineReferenceAngle = null;
      CI.session.xlineAngle = n;
      setStage('XLINE_ANG_POINT');
      return true
    }
  }
  if (c === 'XLINE' && st === 'XLINE_ANGLE_REF_DELTA') {
    const n = numeric(text, 'float');
    if (n !== null) {
      CI.session.xlineAngle = n;
      setStage('XLINE_ANG_POINT');
      return true
    }
  }
  if (c === 'XLINE' && st === 'XLINE_OFFSET_DISTANCE') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (!(n > V05.EPS)) {
        CI.setError('Offset distance must be greater than zero.');
        return false
      }
      CI.session.xlineOffsetDistance = n;
      CI.session.xlineThrough = false;
      setStage('XLINE_OFFSET_SELECT');
      return true
    }
  }
  if (c === 'RECT' && st === 'RECT_WIDTH') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (n < 0) {
        CI.setError('Rectangle width must be non-negative.');
        return true
      }
      CI.session.rectWidth = n;
      setStage(CI.session.rectFirst ? 'RECT_SECOND' : 'RECT_FIRST');
      return true
    }
  }
  if (c === 'RECT' && st === 'RECT_CHAMFER1') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (n < 0) {
        CI.setError('Chamfer distance must be non-negative.');
        return true
      }
      CI.session.rectChamfer1 = n;
      setStage('RECT_CHAMFER2');
      return true
    }
  }
  if (c === 'RECT' && st === 'RECT_CHAMFER2') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (n < 0) {
        CI.setError('Chamfer distance must be non-negative.');
        return true
      }
      CI.session.rectChamfer2 = n;
      CI.session.rectFillet = 0;
      setStage(CI.session.rectFirst ? 'RECT_SECOND' : 'RECT_FIRST');
      return true
    }
  }
  if (c === 'RECT' && st === 'RECT_FILLET') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (n < 0) {
        CI.setError('Fillet radius must be non-negative.');
        return true
      }
      CI.session.rectFillet = n;
      if (n > 0) {
        CI.session.rectChamfer1 = 0;
        CI.session.rectChamfer2 = 0
      }
      setStage(CI.session.rectFirst ? 'RECT_SECOND' : 'RECT_FIRST');
      return true
    }
  }
  if (c === 'RECT' && st === 'RECT_ROTATION') {
    const n = numeric(text, 'float');
    if (n !== null) {
      CI.session.rectRotation = n * Math.PI / 180;
      setStage('RECT_SECOND');
      return true
    }
  }
  if (c === 'RECT' && st === 'RECT_DIM_LENGTH') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (!(n > 0)) {
        CI.setError('Rectangle length must be greater than zero.');
        return true
      }
      CI.session.rectDimLength = n;
      setStage('RECT_DIM_WIDTH');
      return true
    }
  }
  if (c === 'RECT' && st === 'RECT_DIM_WIDTH') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (!(n > 0)) {
        CI.setError('Rectangle width must be greater than zero.');
        return true
      }
      const b = v05LocalToWorld(CI.session.rectFirst, CI.session.rectRotation, {
        x: CI.session.rectDimLength,
        y: n
      });
      return v05RectCommit(b, 'Dimensions')
    }
  }
  if (c === 'RECT' && st === 'RECT_AREA') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (!(n > 0)) {
        CI.setError('Rectangle area must be greater than zero.');
        return true
      }
      CI.session.rectArea = n;
      setStage('RECT_AREA_MODE');
      return true
    }
  }
  if (c === 'RECT' && st === 'RECT_AREA_DIM') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (!(n > 0)) {
        CI.setError('Rectangle dimension must be greater than zero.');
        return true
      }
      const dims = v05RectAreaDimensions(CI.session.rectArea, n, CI.session.rectAreaBy === 'WIDTH', CI.session);
      if (!dims) {
        CI.setError('Rectangle area cannot be resolved with the current corner settings.');
        return false
      }
      const b = v05LocalToWorld(CI.session.rectFirst, CI.session.rectRotation, {
        x: dims.L,
        y: dims.W
      });
      return v05RectCommit(b, 'Area')
    }
  }
  if (c === 'DIMLINEAR' && st === 'DIM_LINEAR_ROTATION') {
    const n = numeric(text, 'float');
    if (n !== null) {
      CI.session.dimRotation = n * Math.PI / 180;
      CI.session.dimAxis = 'ROTATED';
      setStage('DIM_LINEAR_LOCATION');
      return true
    }
  }
  if (c === 'OFFSET' && st === 'OFFSET_DISTANCE') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (!(n > V05.EPS)) {
        CI.setError('Offset distance must be greater than zero; use Through for point-defined offset.');
        return true
      }
      CI.session.offsetDistance = n;
      CI.session.offsetThrough = false;
      S.offsetDistance = n;
      setStage('OFFSET_SELECT');
      return true
    }
  }
  if (c === 'POLYGON' && st === 'SIDES') {
    const n = numeric(text, 'integer');
    if (n === null || n < 3 || n > 1024 || !Number.isSafeInteger(n)) {
      CI.setError('Number of sides must be an integer from 3 through 1024.');
      return true
    }
    CI.session.sideCount = n;
    S.polygonCommandState.sideCount = n;
    setStage('CENTER');
    return true
  }
  if (c === 'POLYGON' && st === 'RADIUS') {
    const n = numeric(text, 'float');
    if (n !== null) return polygonRadiusNumber(n)
  }
  if (c === 'PLINE' && (st === 'PLINE_WIDTH_START' || st === 'PLINE_WIDTH_END')) {
    const n = numeric(text, 'float');
    if (n !== null) return acceptPlineWidthValue(n)
  }
  if (c === 'PLINE' && st === 'PLINE_LENGTH') {
    const n = numeric(text, 'float');
    if (n !== null) return plineLength(n)
  }
  if (c === 'ROTATE' && st === 'ANGLE') {
    const n = numeric(text, 'float');
    if (n !== null) return transformSelected('ROTATE', n * Math.PI / 180)
  }
  if (c === 'ROTATE' && st === 'ROT_REF_FIRST') {
    const n = numeric(text, 'float');
    if (n !== null) {
      CI.session.referenceAngle = n * Math.PI / 180;
      setStage('ROT_REF_NEW');
      return true
    }
  }
  if (c === 'ROTATE' && st === 'ROT_REF_NEW') {
    const n = numeric(text, 'float');
    if (n !== null) return transformSelected('ROTATE', n * Math.PI / 180 - (CI.session.referenceAngle || 0))
  }
  if (c === 'SCALE' && st === 'FACTOR') {
    const n = numeric(text, 'float');
    if (n !== null) return transformSelected('SCALE', n)
  }
  if (c === 'SCALE' && st === 'SCALE_REF_FIRST') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (!(n > 0)) {
        CI.setError('Reference length must be greater than 0.');
        return true
      }
      CI.session.referenceLength = n;
      setStage('SCALE_REF_NEW');
      return true
    }
  }
  if (c === 'SCALE' && st === 'SCALE_REF_NEW') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (!(n > 0)) {
        CI.setError('New length must be greater than 0.');
        return true
      }
      return transformSelected('SCALE', n / CI.session.referenceLength)
    }
  }
  if (c === 'DIVIDE' && st === 'DIVIDE_COUNT') {
    const n = numeric(text, 'integer');
    if (n !== null) return v03CommitDivide(n)
  }
  if (c === 'FILLET' && st === 'FILLET_RADIUS') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (n < 0) {
        CI.setError('Fillet radius must be zero or greater.');
        return true
      }
      CI.session.filletRadius = n;
      v03SyncModifyDefaults();
      setStage(CI.session.returnStage || 'FILLET_FIRST');
      return true
    }
  }
  if (c === 'CHAMFER' && st === 'CHAMFER_DISTANCE1') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (n < 0) {
        CI.setError('Chamfer distance must be zero or greater.');
        return true
      }
      CI.session.chamferDistance1 = n;
      setStage('CHAMFER_DISTANCE2');
      return true
    }
  }
  if (c === 'CHAMFER' && st === 'CHAMFER_DISTANCE2') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (n < 0) {
        CI.setError('Chamfer distance must be zero or greater.');
        return true
      }
      CI.session.chamferDistance2 = n;
      CI.session.chamferMethod = 'DISTANCE';
      v03SyncModifyDefaults();
      setStage(CI.session.returnStage || 'CHAMFER_FIRST');
      return true
    }
  }
  if (c === 'CHAMFER' && st === 'CHAMFER_ANGLE_DISTANCE') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (n < 0) {
        CI.setError('Chamfer distance must be zero or greater.');
        return true
      }
      CI.session.chamferDistance1 = n;
      setStage('CHAMFER_ANGLE_VALUE');
      return true
    }
  }
  if (c === 'CHAMFER' && st === 'CHAMFER_ANGLE_VALUE') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (!(n >= 0 && n < 180)) {
        CI.setError('Chamfer angle must be zero or greater and less than 180 degrees.');
        return true
      }
      CI.session.chamferAngle = n;
      CI.session.chamferMethod = 'ANGLE';
      v03SyncModifyDefaults();
      setStage(CI.session.returnStage || 'CHAMFER_FIRST');
      return true
    }
  }
  if (c === 'HATCH' && st === 'HATCH_ANGLE') {
    const n = numeric(text, 'float');
    if (n !== null) {
      CI.session.hatchAngle = n;
      if (CI.session.hatchEditTarget !== null) v04ApplyHatchEdit();
      if (CI.session.hatchRows?.length) v04RebuildHatchPreview();
      setStage(CI.session.hatchReturn || 'HATCH_PICK');
      return true
    }
  }
  if (c === 'HATCH' && st === 'HATCH_SCALE') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (!(n > 0)) {
        CI.setError('Hatch scale must be greater than zero.');
        return true
      }
      CI.session.hatchScale = n;
      if (CI.session.hatchEditTarget !== null) v04ApplyHatchEdit();
      if (CI.session.hatchRows?.length) v04RebuildHatchPreview();
      setStage(CI.session.hatchReturn || 'HATCH_PICK');
      return true
    }
  }
  if (c === 'HATCH' && st === 'HATCH_SPACING') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (!(n > 0)) {
        CI.setError('Hatch spacing must be greater than zero.');
        return true
      }
      CI.session.hatchSpacing = n;
      if (CI.session.hatchEditTarget !== null) v04ApplyHatchEdit();
      if (CI.session.hatchRows?.length) v04RebuildHatchPreview();
      setStage(CI.session.hatchReturn || 'HATCH_PICK');
      return true
    }
  }
  if (c === 'HATCH' && st === 'HATCH_TRANSPARENCY') {
    const n = numeric(text, 'integer');
    if (n !== null) {
      if (n < 0 || n > 90) {
        CI.setError('Transparency must be from 0 through 90.');
        return true
      }
      CI.session.hatchTransparency = n;
      if (CI.session.hatchEditTarget !== null) v04ApplyHatchEdit();
      if (CI.session.hatchRows?.length) v04RebuildHatchPreview();
      setStage(CI.session.hatchReturn || 'HATCH_PICK');
      return true
    }
  }
  if (c === 'HATCH' && st === 'HATCH_COLOR') {
    CI.session.hatchColor = text;
    if (CI.session.hatchEditTarget !== null) v04ApplyHatchEdit();
    if (CI.session.hatchRows?.length) v04RebuildHatchPreview();
    setStage(CI.session.hatchReturn || 'HATCH_PICK');
    return true
  }
  if (c === 'REVCLOUD' && st === 'REV_ARC_LENGTH') {
    const n = numeric(text, 'float');
    if (n !== null) {
      if (!(n > 0)) {
        CI.setError('Approximate arc chord length must be greater than zero.');
        return true
      }
      CI.session.revApprox = n;
      CI.session.revMin = n * 2 / 3;
      CI.session.revMax = n * 4 / 3;
      if (CI.session.revEditTarget !== null) v04ApplyRevEdit('arc');
      setStage(CI.session.revReturn || 'REV_RECT_FIRST');
      return true
    }
  }
  if (['ARRAY', 'ARRAYRECT', 'ARRAYPOLAR', 'ARRAYPATH'].includes(c)) {
    const ni = numeric(text, 'integer'),
      nf = numeric(text, 'float');
    if (['ARRAY_COUNT_ROWS', 'ARRAY_ROWS'].includes(st) && ni !== null) {
      if (ni < 1) {
        CI.setError('Rows must be at least 1.');
        return true
      }
      CI.session.arrayRows = ni;
      if (st === 'ARRAY_COUNT_ROWS') setStage('ARRAY_COUNT_COLS');
      else setStage('ARRAY_CONFIG');
      arrayPreviewRefresh();
      return true
    }
    if (['ARRAY_COUNT_COLS', 'ARRAY_COLS'].includes(st) && ni !== null) {
      if (ni < 1) {
        CI.setError('Columns must be at least 1.');
        return true
      }
      CI.session.arrayCols = ni;
      setStage('ARRAY_CONFIG');
      arrayPreviewRefresh();
      return true
    }
    if (st === 'ARRAY_SPACING_ROW' && nf !== null) {
      CI.session.arrayRowSpacing = nf;
      setStage('ARRAY_SPACING_COL');
      return true
    }
    if (st === 'ARRAY_SPACING_COL' && nf !== null) {
      CI.session.arrayColSpacing = nf;
      setStage('ARRAY_CONFIG');
      arrayPreviewRefresh();
      return true
    }
    if (st === 'ARRAY_TOTAL_ROW' && nf !== null) {
      CI.session.arrayRectTotalRow = nf;
      setStage('ARRAY_TOTAL_COL');
      return true
    }
    if (st === 'ARRAY_TOTAL_COL' && nf !== null) {
      CI.session.arrayRowSpacing = CI.session.arrayRows > 1 ? CI.session.arrayRectTotalRow / (CI.session.arrayRows - 1) : 0;
      CI.session.arrayColSpacing = CI.session.arrayCols > 1 ? nf / (CI.session.arrayCols - 1) : 0;
      CI.session.arrayRectTotalRow = null;
      setStage('ARRAY_CONFIG');
      arrayPreviewRefresh();
      return true
    }
    if (['ARRAY_POLAR_ROWS', 'ARRAY_PATH_ROWS'].includes(st) && ni !== null) {
      if (ni < 1) {
        CI.setError('Rows must be at least 1.');
        return true
      }
      CI.session.arrayRows = ni;
      setStage(st === 'ARRAY_POLAR_ROWS' ? 'ARRAY_POLAR_ROW_SPACING' : 'ARRAY_PATH_ROW_SPACING');
      return true
    }
    if (['ARRAY_POLAR_ROW_SPACING', 'ARRAY_PATH_ROW_SPACING'].includes(st) && nf !== null) {
      CI.session.arrayRowSpacing = nf;
      setStage('ARRAY_CONFIG');
      arrayPreviewRefresh();
      return true
    }
    if (['ARRAY_POLAR_ROW_TOTAL', 'ARRAY_PATH_ROW_TOTAL'].includes(st) && nf !== null) {
      CI.session.arrayRowSpacing = CI.session.arrayRows > 1 ? nf / (CI.session.arrayRows - 1) : 0;
      setStage('ARRAY_CONFIG');
      arrayPreviewRefresh();
      return true
    }
    if (st === 'ARRAY_ITEMS' && ni !== null) {
      if (ni < 1) {
        CI.setError('Item count must be at least 1.');
        return true
      }
      CI.session.arrayItems = ni;
      if (CI.session.arrayType === 'PATH' && CI.session.arrayMethod === 'MEASURE') CI.session.arrayFillEntirePath = false;
      setStage('ARRAY_CONFIG');
      arrayPreviewRefresh();
      return true
    }
    if (st === 'ARRAY_FILL' && nf !== null) {
      if (Math.abs(nf) < 1e-9) {
        CI.setError('Fill angle cannot be zero.');
        return true
      }
      CI.session.arrayFillAngle = nf;
      CI.session.arrayAngleMode = 'FILL';
      setStage('ARRAY_CONFIG');
      arrayPreviewRefresh();
      return true
    }
    if (st === 'ARRAY_BETWEEN' && nf !== null) {
      if (Math.abs(nf) < 1e-9) {
        CI.setError('Angle between cannot be zero.');
        return true
      }
      CI.session.arrayAngleBetween = nf;
      CI.session.arrayAngleMode = 'BETWEEN';
      setStage('ARRAY_CONFIG');
      arrayPreviewRefresh();
      return true
    }
    if (st === 'ARRAY_PATH_SPACING' && nf !== null) {
      if (!(Math.abs(nf) > geometryTolerance)) {
        CI.setError('Path spacing must be non-zero.');
        return true
      }
      CI.session.arrayPathSpacing = Math.abs(nf);
      CI.session.arrayMethod = 'MEASURE';
      setStage('ARRAY_CONFIG');
      arrayPreviewRefresh();
      return true
    }
  }
  if (c === 'ARRAYEDIT') {
    const ni = numeric(text, 'integer'),
      nf = numeric(text, 'float'),
      o = S.objects[CI.session.arrayEditIndex];
    if (st === 'ARRAYEDIT_ROWS' && ni !== null) return ni < 1 ? (CI.setError('Rows must be at least 1.'), true) : arrayEditPatch({
      params: {
        rows: ni
      }
    });
    if (st === 'ARRAYEDIT_COLS' && ni !== null) return ni < 1 ? (CI.setError('Columns must be at least 1.'), true) : arrayEditPatch({
      params: {
        columns: ni
      }
    });
    if (st === 'ARRAYEDIT_SPACING_ROW' && nf !== null) {
      CI.session.arrayEditTempRow = nf;
      setStage('ARRAYEDIT_SPACING_COL');
      return true
    }
    if (st === 'ARRAYEDIT_SPACING_COL' && nf !== null) return arrayEditPatch({
      params: {
        rowSpacing: CI.session.arrayEditTempRow,
        columnSpacing: nf
      }
    });
    if (st === 'ARRAYEDIT_ROW_SPACING' && nf !== null) return arrayEditPatch({
      params: {
        rowSpacing: nf
      }
    });
    if (st === 'ARRAYEDIT_ROW_TOTAL' && nf !== null) {
      const rows = Math.max(1, o?.params?.rows | 0);
      return arrayEditPatch({
        params: {
          rowSpacing: rows > 1 ? nf / (rows - 1) : 0
        }
      })
    }
    if (st === 'ARRAYEDIT_ITEMS' && ni !== null) return ni < 1 ? (CI.setError('Items must be at least 1.'), true) : arrayEditPatch({
      params: {
        itemCount: ni,
        ...(o?.arrayType === 'PATH' && String(o?.params?.method || 'DIVIDE').toUpperCase() === 'MEASURE' ? {
          fillEntirePath: false
        } : {})
      }
    });
    if (st === 'ARRAYEDIT_FILL' && nf !== null) return arrayEditPatch({
      params: {
        fillAngle: nf,
        angleMode: 'FILL'
      }
    });
    if (st === 'ARRAYEDIT_BETWEEN' && nf !== null) return arrayEditPatch({
      params: {
        angleBetween: nf,
        angleMode: 'BETWEEN'
      }
    });
    if (st === 'ARRAYEDIT_PATH_SPACING' && nf !== null) return !(Math.abs(nf) > geometryTolerance) ? (CI.setError('Spacing must be non-zero.'), true) : arrayEditPatch({
      params: {
        spacing: Math.abs(nf),
        method: 'MEASURE'
      }
    });
    if (st === 'ARRAYEDIT_ROTATE') {
      const u = text.toUpperCase();
      if (['Y', 'YES', 'ON'].includes(u)) return arrayEditPatch({
        params: {
          rotateItems: true
        }
      });
      if (['N', 'NO', 'OFF'].includes(u)) return arrayEditPatch({
        params: {
          rotateItems: false
        }
      })
    }
    if (st === 'ARRAYEDIT_ALIGN') {
      const u = text.toUpperCase();
      if (['Y', 'YES', 'ON'].includes(u)) return arrayEditPatch({
        params: {
          alignItems: true
        }
      });
      if (['N', 'NO', 'OFF'].includes(u)) return arrayEditPatch({
        params: {
          alignItems: false
        }
      })
    }
  }
  if (['MOVE', 'COPY', 'ROTATE', 'SCALE', 'MIRROR', 'STRETCH', 'HATCH'].includes(c) && st === 'SELECT') {
    CI.setError(`Invalid selection input: ${text}`);
    return true
  }
  const p = parsePoint(text);
  if (p) {
    const accepted = acceptPoint(p, 'typed');
    if (accepted && typeof G.v312RestoreOsnapOverride === 'function') G.v312RestoreOsnapOverride('typed-point');
    return accepted
  }
  const ps = promptState();
  if (['integer', 'float', 'distance', 'angle', 'distance-or-point', 'angle-or-point'].includes(ps.inputType)) CI.setError(`Invalid numeric input: ${text}`);
  else CI.setError(`Invalid input or option: ${text}`);
  return true
}
