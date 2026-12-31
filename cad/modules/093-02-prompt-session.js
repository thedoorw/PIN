// 093-02 Prompt state machine, render, session lifecycle, input parsing.
// Split from 093-command-interaction-v01.js (stmts 37-73).
import {
  arcData,
  clearSnapMagnet,
  cloneObj,
  ctx,
  draftingClearTransient,
  geometryTolerance,
  historyPrepare,
  historyRollback,
  log,
  mouse,
  note,
  objectColor,
  rememberSelection,
  resetPolygonCommandState,
  scr,
  selbox,
  showTrackGuides
} from '../platform/core/core.js';
import {
  G,
  R,
  S
} from '../platform/core/state.js';
import {
  CI,
  active,
  historyEl,
  inputEl
} from './093-00-context.js';
import {
  blockCoreApi,
  clonePoint,
  currentOptions,
  fmtNum,
  fmtPoint,
  inquiryApi,
  record
} from './093-01-shell-options.js';

export function promptState() {
  if (!CI.session) return {
    step: 'IDLE',
    text: 'Ready.',
    options: [],
    defaultValue: null,
    inputType: 'command'
  };
  const c = CI.session.command,
    st = CI.session.stage,
    opts = currentOptions(),
    s = CI.session,
    I = inquiryApi();
  if (I?.isCommand?.(c)) {
    const q = I.prompt?.(s) || {};
    return {
      step: s.stage,
      text: q.text || 'Inquiry:',
      options: opts,
      defaultValue: q.defaultValue ?? null,
      inputType: q.inputType || 'point'
    }
  }
  const B = blockCoreApi();
  if (B?.isCommand?.(c)) {
    const q = B.prompt?.(s) || {};
    return {
      step: s.stage,
      text: q.text || 'Block:',
      options: opts,
      defaultValue: q.defaultValue ?? null,
      inputType: q.inputType || 'text'
    }
  }
  if (c === 'TEXT') {
    if (st === 'TEXT_INSERT') return {
      step: st,
      text: 'Specify start point of text or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'TEXT_JUSTIFY') return {
      step: st,
      text: 'Enter text justification option:',
      options: opts,
      defaultValue: s.textJustification,
      inputType: 'option'
    };
    if (st === 'TEXT_STYLE') return {
      step: st,
      text: 'Enter text style name:',
      options: opts,
      defaultValue: s.textStyle,
      inputType: 'text'
    };
    if (st === 'TEXT_ALIGN_SECOND') return {
      step: st,
      text: 'Specify second endpoint of text baseline:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'TEXT_HEIGHT') return {
      step: st,
      text: 'Specify height:',
      options: opts,
      defaultValue: s.textHeight,
      inputType: 'distance'
    };
    if (st === 'TEXT_ROTATION') return {
      step: st,
      text: 'Specify rotation angle:',
      options: opts,
      defaultValue: (s.textRotation - (typeof G.navUcsAngle === 'function' ? G.navUcsAngle() : 0)) * 180 / Math.PI,
      inputType: 'angle'
    };
    if (st === 'TEXT_CONTENT') return {
      step: st,
      text: 'Enter text:',
      options: opts,
      defaultValue: null,
      inputType: 'text'
    }
  }
  if (c === 'MTEXT') {
    if (st === 'MTEXT_FIRST') return {
      step: st,
      text: 'Specify first corner or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'MTEXT_SECOND') return {
      step: st,
      text: 'Specify opposite corner:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'MTEXT_STYLE') return {
      step: st,
      text: 'Enter text style name:',
      options: opts,
      defaultValue: s.textStyle,
      inputType: 'text'
    }
  }
  if (c === 'LEADER') {
    if (st === 'LEADER_FIRST') return {
      step: st,
      text: 'Specify leader arrowhead location:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'LEADER_NEXT') return {
      step: st,
      text: 'Specify next leader point or [Annotation/Format/Undo] <Annotation>:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'LEADER_FORMAT') return {
      step: st,
      text: 'Enter leader format [Straight/Spline/Arrow/None]:',
      options: opts,
      defaultValue: s.leaderPathType,
      inputType: 'option'
    };
    if (st === 'LEADER_TEXT') return {
      step: st,
      text: 'Enter leader annotation or [None]:',
      options: opts,
      defaultValue: null,
      inputType: 'text'
    }
  }
  if (c === 'CENTERMARK') return {
    step: st,
    text: 'Select circle or arc:',
    options: opts,
    defaultValue: null,
    inputType: 'point'
  }
  if (c === 'LINE') {
    if (st === 'FIRST') return {
      step: st,
      text: 'Specify first point:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    return {
      step: st,
      text: 'Specify next point or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    }
  }
  if (c === 'PLINE') {
    if (st === 'FIRST') return {
      step: st,
      text: `Specify start point (current width ${fmtNum(s.plineWidth)}):`,
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'NEXT') return {
      step: st,
      text: `Specify next point or`,
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARC_NEXT') return {
      step: st,
      text: 'Specify endpoint of arc or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'PLINE_WIDTH_START') return {
      step: st,
      text: `Specify starting ${s.pendingWidthKind==='HALF'?'half-width':'width'}`,
      options: opts,
      defaultValue: s.pendingWidthKind === 'HALF' ? s.plineWidth / 2 : s.plineWidth,
      inputType: 'distance'
    };
    if (st === 'PLINE_WIDTH_END') return {
      step: st,
      text: `Specify ending ${s.pendingWidthKind==='HALF'?'half-width':'width'}`,
      options: opts,
      defaultValue: s.pendingWidthStartInput,
      inputType: 'distance'
    };
    if (st === 'PLINE_LENGTH') return {
      step: st,
      text: 'Specify length of line',
      options: opts,
      defaultValue: s.lastSegmentLength || null,
      inputType: 'distance'
    };
  }
  if (c === 'POLYGON') {
    if (st === 'SIDES') return {
      step: st,
      text: 'Enter number of sides',
      options: opts,
      defaultValue: 4,
      inputType: 'integer'
    };
    if (st === 'CENTER') return {
      step: st,
      text: 'Specify center of polygon or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'MODE') return {
      step: st,
      text: 'Enter an option',
      options: opts,
      defaultValue: 'Inscribed',
      inputType: 'option'
    };
    if (st === 'RADIUS') return {
      step: st,
      text: 'Specify radius of circle:',
      options: opts,
      defaultValue: null,
      inputType: 'distance'
    };
    if (st === 'EDGE_FIRST') return {
      step: st,
      text: 'Specify first endpoint of edge:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'EDGE_SECOND') return {
      step: st,
      text: 'Specify second endpoint of edge:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    }
  }
  if (c === 'CIRCLE') {
    if (st === 'CIRCLE_CENTER') return {
      step: st,
      text: 'Specify center point for circle or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'CIRCLE_RADIUS') return {
      step: st,
      text: 'Specify radius of circle or',
      options: opts,
      defaultValue: null,
      inputType: 'distance'
    };
    if (st === 'CIRCLE_DIAMETER') return {
      step: st,
      text: 'Specify diameter of circle:',
      options: opts,
      defaultValue: null,
      inputType: 'distance'
    };
    if (st === 'CIRCLE_2P1') return {
      step: st,
      text: 'Specify first endpoint of circle diameter:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'CIRCLE_2P2') return {
      step: st,
      text: 'Specify second endpoint of circle diameter:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'CIRCLE_3P1' || st === 'CIRCLE_3P2' || st === 'CIRCLE_3P3') return {
      step: st,
      text: `Specify ${st.endsWith('1')?'first':st.endsWith('2')?'second':'third'} point on circle:`,
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'CIRCLE_TTR1' || st === 'CIRCLE_TTR2') return {
      step: st,
      text: `Specify point on ${st.endsWith('1')?'first':'second'} tangent object:`,
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'CIRCLE_TTR_RADIUS') return {
      step: st,
      text: 'Specify radius of circle:',
      options: opts,
      defaultValue: null,
      inputType: 'distance'
    };
    if (st.startsWith('CIRCLE_TTT')) return {
      step: st,
      text: `Specify point on tangent object ${s.circleTangents.length+1}:`,
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    }
  }
  if (c === 'ARC') {
    if (st === 'ARC_START') return {
      step: st,
      text: 'Specify start point of arc or',
      options: opts,
      defaultValue: 'Enter for tangent continuation',
      inputType: 'point'
    };
    if (st === 'ARC_CONTINUE_END') return {
      step: st,
      text: 'Specify end point of tangent arc:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARC_SECOND') return {
      step: st,
      text: 'Specify second point of arc or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARC_END_3P') return {
      step: st,
      text: 'Specify end point of arc:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARC_CENTER0' || st === 'ARC_CENTER_AFTER_START') return {
      step: st,
      text: 'Specify center point of arc:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARC_CENTER_START') return {
      step: st,
      text: 'Specify start point of arc:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARC_CENTER_END') return {
      step: st,
      text: 'Specify end point of arc or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARC_END_POINT') return {
      step: st,
      text: 'Specify end point of arc:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARC_END_METHOD') return {
      step: st,
      text: 'Specify arc construction option',
      options: opts,
      defaultValue: null,
      inputType: 'option'
    };
    if (st === 'ARC_CENTER_ANGLE' || st === 'ARC_END_ANGLE') return {
      step: st,
      text: 'Specify included angle:',
      options: opts,
      defaultValue: null,
      inputType: 'angle'
    };
    if (st === 'ARC_CENTER_LENGTH') return {
      step: st,
      text: 'Specify chord length:',
      options: opts,
      defaultValue: null,
      inputType: 'distance'
    };
    if (st === 'ARC_END_DIRECTION') return {
      step: st,
      text: 'Specify tangent direction for start point:',
      options: opts,
      defaultValue: null,
      inputType: 'angle'
    };
    if (st === 'ARC_END_RADIUS') return {
      step: st,
      text: 'Specify radius:',
      options: opts,
      defaultValue: null,
      inputType: 'distance'
    }
  }
  if (c === 'POINT') return {
    step: st,
    text: 'Specify a point:',
    options: opts,
    defaultValue: null,
    inputType: 'point'
  };
  if (c === 'ELLIPSE' || c === 'ELLIPSEARC') {
    if (st === 'ELLIPSE_AXIS1') return {
      step: st,
      text: 'Specify axis endpoint of ellipse or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ELLIPSE_AXIS2') return {
      step: st,
      text: 'Specify other endpoint of axis:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ELLIPSE_CENTER') return {
      step: st,
      text: 'Specify center of ellipse:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ELLIPSE_CENTER_AXIS') return {
      step: st,
      text: 'Specify endpoint of axis:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ELLIPSE_OTHER') return {
      step: st,
      text: 'Specify distance to other axis or',
      options: opts,
      defaultValue: null,
      inputType: 'distance'
    };
    if (st === 'ELLIPSE_ROTATION') return {
      step: st,
      text: c === 'ELLIPSE' ? 'Specify rotation around first axis (0 to <89.4 degrees):' : 'Specify rotation around major axis (0-89.9 degrees):',
      options: opts,
      defaultValue: 0,
      inputType: 'angle'
    };
    if (st === 'EARC_START') return {
      step: st,
      text: 'Specify start angle/point of elliptical arc:',
      options: opts,
      defaultValue: null,
      inputType: 'point-or-angle'
    };
    if (st === 'EARC_END') return {
      step: st,
      text: 'Specify end angle/point of elliptical arc:',
      options: opts,
      defaultValue: null,
      inputType: 'point-or-angle'
    }
  }
  if (c === 'SPLINE') {
    if (st === 'SPLINE_FIRST') return {
      step: st,
      text: 'Specify first point or',
      options: opts,
      defaultValue: 'Fit',
      inputType: 'point'
    };
    if (st === 'SPLINE_NEXT') return {
      step: st,
      text: 'Specify next point or',
      options: opts,
      defaultValue: 'Enter to finish',
      inputType: 'point'
    }
  }
  if (c === 'XLINE') {
    if (st === 'XLINE_FIRST') return {
      step: st,
      text: 'Specify a point or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'XLINE_SECOND') return {
      step: st,
      text: 'Specify through point:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'XLINE_HOR' || st === 'XLINE_VER' || st === 'XLINE_ANG_POINT') return {
      step: st,
      text: 'Specify through point:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'XLINE_ANGLE') return {
      step: st,
      text: 'Enter angle of xline or',
      options: opts,
      defaultValue: 0,
      inputType: 'angle'
    };
    if (st === 'XLINE_ANGLE_REF_SELECT') return {
      step: st,
      text: 'Select reference LINE or XLINE:',
      options: opts,
      defaultValue: null,
      inputType: 'selection'
    };
    if (st === 'XLINE_ANGLE_REF_DELTA') return {
      step: st,
      text: 'Enter angle counterclockwise from reference:',
      options: opts,
      defaultValue: 0,
      inputType: 'angle'
    };
    if (st === 'XLINE_BISECT_VERTEX') return {
      step: st,
      text: 'Specify angle vertex point:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'XLINE_BISECT_START') return {
      step: st,
      text: 'Specify angle start point:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'XLINE_BISECT_END') return {
      step: st,
      text: 'Specify angle end point:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'XLINE_OFFSET_DISTANCE') return {
      step: st,
      text: 'Specify offset distance or',
      options: opts,
      defaultValue: s.xlineOffsetDistance,
      inputType: 'distance'
    };
    if (st === 'XLINE_OFFSET_SELECT') return {
      step: st,
      text: 'Select line object to offset:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'XLINE_OFFSET_SIDE') return {
      step: st,
      text: s.xlineThrough ? 'Specify through point:' : 'Specify side to offset:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    }
  }
  if (c === 'RECT') {
    if (st === 'RECT_FIRST') return {
      step: st,
      text: 'Specify first corner point or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'RECT_SECOND') return {
      step: st,
      text: 'Specify other corner point or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'RECT_WIDTH') return {
      step: st,
      text: 'Specify line width for rectangles:',
      options: opts,
      defaultValue: s.rectWidth,
      inputType: 'distance'
    };
    if (st === 'RECT_CHAMFER1') return {
      step: st,
      text: 'Specify first chamfer distance:',
      options: opts,
      defaultValue: s.rectChamfer1,
      inputType: 'distance'
    };
    if (st === 'RECT_CHAMFER2') return {
      step: st,
      text: 'Specify second chamfer distance:',
      options: opts,
      defaultValue: s.rectChamfer2,
      inputType: 'distance'
    };
    if (st === 'RECT_FILLET') return {
      step: st,
      text: 'Specify fillet radius:',
      options: opts,
      defaultValue: s.rectFillet,
      inputType: 'distance'
    };
    if (st === 'RECT_ROTATION') return {
      step: st,
      text: 'Specify rectangle rotation angle:',
      options: opts,
      defaultValue: s.rectRotation * 180 / Math.PI,
      inputType: 'angle'
    };
    if (st === 'RECT_DIM_LENGTH') return {
      step: st,
      text: 'Specify rectangle length:',
      options: opts,
      defaultValue: null,
      inputType: 'distance'
    };
    if (st === 'RECT_DIM_WIDTH') return {
      step: st,
      text: 'Specify rectangle width:',
      options: opts,
      defaultValue: null,
      inputType: 'distance'
    };
    if (st === 'RECT_AREA') return {
      step: st,
      text: 'Enter area of rectangle:',
      options: opts,
      defaultValue: null,
      inputType: 'float'
    };
    if (st === 'RECT_AREA_MODE') return {
      step: st,
      text: 'Calculate rectangle dimensions based on',
      options: opts,
      defaultValue: 'Length',
      inputType: 'option'
    };
    if (st === 'RECT_AREA_DIM') return {
      step: st,
      text: `Enter rectangle ${s.rectAreaBy==='WIDTH'?'width':'length'}:`,
      options: opts,
      defaultValue: null,
      inputType: 'distance'
    }
  }
  if (c === 'DIMLINEAR' || c === 'DIMALIGNED') {
    if (st === 'DIM_LINEAR_FIRST') return {
      step: st,
      text: 'Specify first extension line origin or press Enter to select object:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'DIM_LINEAR_OBJECT') return {
      step: st,
      text: 'Select line, arc, circle, or polyline segment to dimension:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'DIM_LINEAR_SECOND') return {
      step: st,
      text: 'Specify second extension line origin:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'DIM_LINEAR_LOCATION') return {
      step: st,
      text: 'Specify dimension line location or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'DIM_LINEAR_ROTATION') return {
      step: st,
      text: 'Specify dimension line rotation angle:',
      options: opts,
      defaultValue: s.dimRotation ?? 0,
      inputType: 'angle'
    };
    if (st === 'DIM_LINEAR_TEXT_OVERRIDE') return {
      step: st,
      text: `Enter ${s.dimTextMode==='MTEXT'?'multiline ':''}dimension text override (use <> for measurement):`,
      options: opts,
      defaultValue: s.dimTextOverride || '',
      inputType: 'text'
    };
    if (st === 'DIM_LINEAR_TEXT_ANGLE') return {
      step: st,
      text: 'Specify dimension text angle:',
      options: opts,
      defaultValue: Number.isFinite(s.dimTextAngle) ? s.dimTextAngle * 180 / Math.PI : 0,
      inputType: 'angle'
    }
  }
  if (st === 'DIM_TARGET_TEXT_OVERRIDE') return {
    step: st,
    text: `Enter ${s.dimTextMode==='MTEXT'?'multiline ':''}dimension text override (use <> for measurement):`,
    options: opts,
    defaultValue: s.dimTextOverride || '',
    inputType: 'text'
  };
  if (st === 'DIM_TARGET_TEXT_ANGLE') return {
    step: st,
    text: 'Specify dimension text angle:',
    options: opts,
    defaultValue: Number.isFinite(s.dimTextAngle) ? s.dimTextAngle * 180 / Math.PI : 0,
    inputType: 'angle'
  };
  if (c === 'DIMANGULAR') {
    if (st === 'DIM_ANGULAR_SELECT1') return {
      step: st,
      text: 'Select arc, circle, line, polyline segment, or press Enter for 3-point angle:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'DIM_ANGULAR_SELECT2') return {
      step: st,
      text: 'Select second line or polyline line segment:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'DIM_ANGULAR_VERTEX') return {
      step: st,
      text: 'Specify angle vertex:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'DIM_ANGULAR_P1') return {
      step: st,
      text: 'Specify first angle endpoint:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'DIM_ANGULAR_P2' || st === 'DIM_ANGULAR_CIRCLE_SECOND') return {
      step: st,
      text: 'Specify second angle endpoint:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'DIM_ANGULAR_LOCATION') return {
      step: st,
      text: 'Specify dimension arc line location or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    }
  }
  if (c === 'DIMRADIUS' || c === 'DIMDIAMETER') {
    if (st === 'DIM_RADIAL_SELECT') return {
      step: st,
      text: 'Select arc or circle:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'DIM_RADIAL_LOCATION') return {
      step: st,
      text: 'Specify dimension line location:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    }
  }
  if (c === 'DIMARC') {
    if (st === 'DIM_ARC_SELECT') return {
      step: st,
      text: 'Select arc:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'DIM_ARC_LOCATION') return {
      step: st,
      text: 'Specify arc length dimension location:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    }
  }
  if (c === 'DIMORDINATE') {
    if (st === 'DIM_ORDINATE_FEATURE') return {
      step: st,
      text: 'Specify feature location:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'DIM_ORDINATE_LEADER') return {
      step: st,
      text: 'Specify leader endpoint or',
      options: opts,
      defaultValue: 'Auto',
      inputType: 'point'
    }
  }
  if (c === 'DIMCONTINUE' || c === 'DIMBASELINE') {
    if (st === 'DIM_CHAIN_BASE') return {
      step: st,
      text: 'Select base dimension:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'DIM_CHAIN_NEXT') return {
      step: st,
      text: `Specify next ${c==='DIMCONTINUE'?'extension line origin':'extension line origin'} or`,
      options: opts,
      defaultValue: 'Enter to finish',
      inputType: 'point'
    }
  }
  if (c === 'OFFSET') {
    if (st === 'OFFSET_DISTANCE') return {
      step: st,
      text: 'Specify offset distance or',
      options: opts,
      defaultValue: s.offsetThrough ? 'Through' : s.offsetDistance,
      inputType: 'distance'
    };
    if (st === 'OFFSET_ERASE') return {
      step: st,
      text: 'Erase source object after offset?',
      options: opts,
      defaultValue: s.offsetErase ? 'Yes' : 'No',
      inputType: 'option'
    };
    if (st === 'OFFSET_LAYER') return {
      step: st,
      text: 'Enter layer option for offset objects',
      options: opts,
      defaultValue: s.offsetLayerMode === 'CURRENT' ? 'Current' : 'Source',
      inputType: 'option'
    };
    if (st === 'OFFSET_SELECT') return {
      step: st,
      text: `Select object to offset or · Layer ${s.offsetLayerMode} · Erase ${s.offsetErase?'Yes':'No'}`,
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'OFFSET_SIDE') return {
      step: st,
      text: (s.offsetThrough ? 'Specify through point or' : 'Specify point on side to offset or') + ` · Gap ${s.offsetGapType}`,
      options: opts,
      defaultValue: null,
      inputType: 'point'
    }
  }
  if (c === 'JOIN') {
    if (st === 'SELECT' || st === 'SELECT_WINDOW_FIRST' || st === 'SELECT_WINDOW_SECOND') return {
      step: st,
      text: st === 'SELECT' ? (s.joinSourceId ? 'Select objects to join to source:' : 'Select source object or multiple objects to join at once:') : st === 'SELECT_WINDOW_FIRST' ? `Specify first corner for ${s.selectionWindowKind}:` : `Specify opposite corner for ${s.selectionWindowKind}:`,
      options: opts,
      defaultValue: null,
      inputType: st === 'SELECT' ? 'selection' : 'point'
    }
  }
  if (c === 'BLEND') {
    if (st === 'BLEND_FIRST') return {
      step: st,
      text: 'Select first curve near endpoint or',
      options: opts,
      defaultValue: s.blendContinuity === 'SMOOTH' ? 'Smooth' : 'Tangent',
      inputType: 'entity'
    };
    if (st === 'BLEND_SECOND') return {
      step: st,
      text: 'Select second curve near endpoint or',
      options: opts,
      defaultValue: s.blendContinuity === 'SMOOTH' ? 'Smooth' : 'Tangent',
      inputType: 'entity'
    };
    if (st === 'BLEND_CONTINUITY') return {
      step: st,
      text: 'Enter continuity option',
      options: opts,
      defaultValue: s.blendContinuity === 'SMOOTH' ? 'Smooth' : 'Tangent',
      inputType: 'option'
    }
  }
  if (c === 'EXPLODE') {
    if (st === 'SELECT' || st === 'SELECT_WINDOW_FIRST' || st === 'SELECT_WINDOW_SECOND') return {
      step: st,
      text: st === 'SELECT' ? 'Select objects to explode:' : st === 'SELECT_WINDOW_FIRST' ? `Specify first corner for ${s.selectionWindowKind}:` : `Specify opposite corner for ${s.selectionWindowKind}:`,
      options: opts,
      defaultValue: null,
      inputType: st === 'SELECT' ? 'selection' : 'point'
    }
  };
  if (['MOVE', 'COPY', 'ROTATE', 'SCALE', 'MIRROR', 'STRETCH'].includes(c)) {
    if (st === 'SELECT') return {
      step: st,
      text: c === 'STRETCH' ? `Select objects to stretch${s.selectionOp==='REMOVE'?' <Remove>':''}:` : `Select objects${s.selectionOp==='REMOVE'?' <Remove>':''}:`,
      options: opts,
      defaultValue: null,
      inputType: 'selection'
    };
    if (st === 'SELECT_WINDOW_FIRST') return {
      step: st,
      text: `Specify first corner for ${s.selectionWindowKind}:`,
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'SELECT_WINDOW_SECOND') return {
      step: st,
      text: `Specify opposite corner for ${s.selectionWindowKind}:`,
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'BASE') return {
      step: st,
      text: 'Specify base point:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'SECOND') return {
      step: st,
      text: ['MOVE', 'COPY', 'STRETCH'].includes(c) ? 'Specify second point or <use first point as displacement>:' : 'Specify second point:',
      options: opts,
      defaultValue: ['MOVE', 'COPY', 'STRETCH'].includes(c) ? 'Displacement' : null,
      inputType: 'point'
    };
    if (st === 'ANGLE') return {
      step: st,
      text: 'Specify rotation angle or',
      options: opts,
      defaultValue: null,
      inputType: 'angle'
    };
    if (st === 'ROT_REF_FIRST') return {
      step: st,
      text: 'Specify reference angle',
      options: opts,
      defaultValue: 0,
      inputType: 'angle-or-point'
    };
    if (st === 'ROT_REF_SECOND') return {
      step: st,
      text: 'Specify second point of reference angle:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ROT_REF_NEW') return {
      step: st,
      text: 'Specify the new angle:',
      options: opts,
      defaultValue: null,
      inputType: 'angle-or-point'
    };
    if (st === 'FACTOR') return {
      step: st,
      text: 'Specify scale factor or',
      options: opts,
      defaultValue: 1,
      inputType: 'float'
    };
    if (st === 'SCALE_REF_FIRST') return {
      step: st,
      text: 'Specify reference length',
      options: opts,
      defaultValue: 1,
      inputType: 'distance-or-point'
    };
    if (st === 'SCALE_REF_SECOND') return {
      step: st,
      text: 'Specify second point of reference length:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'SCALE_REF_NEW') return {
      step: st,
      text: 'Specify new length:',
      options: opts,
      defaultValue: null,
      inputType: 'distance'
    };
    if (st === 'MIRROR_FIRST') return {
      step: st,
      text: 'Specify first point of mirror line:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'MIRROR_SECOND') return {
      step: st,
      text: 'Specify second point of mirror line:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'MIRROR_ERASE') return {
      step: st,
      text: 'Erase source objects?',
      options: opts,
      defaultValue: 'No',
      inputType: 'option'
    };
  }
  if (c === 'TRIM' || c === 'EXTEND') {
    const noun = c === 'TRIM' ? 'cutting' : 'boundary';
    if (st === c + '_BOUNDARY') return {
      step: st,
      text: `Select ${noun} edges or press Enter for all visible supported boundaries`,
      options: opts,
      defaultValue: s.boundaryIds?.length ? `${s.boundaryIds.length} selected` : 'All',
      inputType: 'entity'
    };
    if (st === c + '_TARGET') return {
      step: st,
      text: c === 'TRIM' ? 'Select object or portion to trim or Shift-select to extend; Enter to finish:' : 'Select object to extend or Shift-select to trim; Enter to finish:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'TE_EDGE') return {
      step: st,
      text: 'Enter implied boundary edge mode',
      options: opts,
      defaultValue: s.edgeMode ? 'Extend' : 'No extend',
      inputType: 'option'
    };
    if (st === 'TE_MODE') return {
      step: st,
      text: 'Enter TRIM/EXTEND default mode',
      options: opts,
      defaultValue: CI.teGetTrimExtendMode() ? 'Quick' : 'Standard',
      inputType: 'option'
    };
    if (st === 'TE_ERASE') return {
      step: st,
      text: 'Select supported object to erase; Enter to return:',
      options: [],
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'TE_FENCE') return {
      step: st,
      text: s.teImplicitQuickFence ? 'Specify second point of Quick two-point fence:' : ((s.teFencePoints || []).length ? 'Specify next fence point or press Enter to apply:' : 'Specify first fence point:'),
      options: opts,
      defaultValue: !s.teImplicitQuickFence && (s.teFencePoints || []).length >= 2 ? 'Apply' : null,
      inputType: 'point'
    };
    if (st === 'TE_CROSS_FIRST') return {
      step: st,
      text: 'Specify first corner of crossing selection:',
      options: [],
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'TE_CROSS_SECOND') return {
      step: st,
      text: 'Specify opposite corner of crossing selection:',
      options: [],
      defaultValue: null,
      inputType: 'point'
    }
  }
  if (c === 'BREAK') {
    if (st === 'BREAK_SELECT') return {
      step: st,
      text: 'Select object to break:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'BREAK_SECOND') return {
      step: st,
      text: 'Specify second break point or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'BREAK_FIRST') return {
      step: st,
      text: 'Specify first break point:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    }
  }
  if (c === 'BREAKATPOINT') {
    if (st === 'BREAKATPOINT_SELECT') return {
      step: st,
      text: 'Select open object to break at point:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'BREAKATPOINT_POINT') return {
      step: st,
      text: 'Specify break point:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    }
  }
  if (c === 'DIVIDE') {
    if (st === 'DIVIDE_SELECT') return {
      step: st,
      text: 'Select object to divide:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'DIVIDE_COUNT') return {
      step: st,
      text: 'Enter number of segments:',
      options: opts,
      defaultValue: null,
      inputType: 'integer'
    }
  }
  if (c === 'FILLET') {
    if (st === 'FILLET_FIRST') return {
      step: st,
      text: `Select first object or`,
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'FILLET_SECOND') return {
      step: st,
      text: 'Select second object:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'FILLET_RADIUS') return {
      step: st,
      text: 'Specify fillet radius',
      options: opts,
      defaultValue: s.filletRadius,
      inputType: 'distance'
    };
    if (st === 'FILLET_TRIM') return {
      step: st,
      text: 'Enter Trim mode',
      options: opts,
      defaultValue: s.trimMode ? 'Trim' : 'No trim',
      inputType: 'option'
    };
    if (st === 'FILLET_POLY_SELECT') return {
      step: st,
      text: 'Select 2D polyline:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    }
  }
  if (c === 'CHAMFER') {
    if (st === 'CHAMFER_FIRST') return {
      step: st,
      text: 'Select first line or',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'CHAMFER_SECOND') return {
      step: st,
      text: 'Select second line:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'CHAMFER_DISTANCE1') return {
      step: st,
      text: 'Specify first chamfer distance',
      options: opts,
      defaultValue: s.chamferDistance1,
      inputType: 'distance'
    };
    if (st === 'CHAMFER_DISTANCE2') return {
      step: st,
      text: 'Specify second chamfer distance',
      options: opts,
      defaultValue: s.chamferDistance2,
      inputType: 'distance'
    };
    if (st === 'CHAMFER_ANGLE_DISTANCE') return {
      step: st,
      text: 'Specify chamfer length on first line',
      options: opts,
      defaultValue: s.chamferDistance1,
      inputType: 'distance'
    };
    if (st === 'CHAMFER_ANGLE_VALUE') return {
      step: st,
      text: 'Specify chamfer angle from first line',
      options: opts,
      defaultValue: s.chamferAngle,
      inputType: 'angle'
    };
    if (st === 'CHAMFER_TRIM') return {
      step: st,
      text: 'Enter Trim mode',
      options: opts,
      defaultValue: s.trimMode ? 'Trim' : 'No trim',
      inputType: 'option'
    };
    if (st === 'CHAMFER_METHOD') return {
      step: st,
      text: 'Enter chamfer method',
      options: opts,
      defaultValue: s.chamferMethod,
      inputType: 'option'
    };
    if (st === 'CHAMFER_POLY_SELECT') return {
      step: st,
      text: 'Select 2D polyline:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    }
  }
  if (c === 'HATCH') {
    if (st === 'SELECT' || st === 'SELECT_WINDOW_FIRST' || st === 'SELECT_WINDOW_SECOND') return {
      step: st,
      text: st === 'SELECT' ? 'Select boundary objects:' : st === 'SELECT_WINDOW_FIRST' ? `Specify first corner for ${s.selectionWindowKind}:` : `Specify opposite corner for ${s.selectionWindowKind}:`,
      options: opts,
      defaultValue: null,
      inputType: st === 'SELECT' ? 'selection' : 'point'
    };
    if (st === 'HATCH_PICK') return {
      step: st,
      text: 'Pick internal point or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'HATCH_CONFIRM') return {
      step: st,
      text: 'Hatch preview ready — pick another internal point or',
      options: opts,
      defaultValue: 'Enter to accept',
      inputType: 'point'
    };
    if (st === 'HATCH_PATTERN') return {
      step: st,
      text: 'Enter hatch pattern',
      options: opts,
      defaultValue: s.hatchPattern,
      inputType: 'option'
    };
    if (st === 'HATCH_PROPERTIES') return {
      step: st,
      text: 'Set hatch property',
      options: opts,
      defaultValue: null,
      inputType: 'option'
    };
    if (st === 'HATCH_ANGLE') return {
      step: st,
      text: 'Specify hatch angle',
      options: opts,
      defaultValue: s.hatchAngle,
      inputType: 'angle'
    };
    if (st === 'HATCH_SCALE') return {
      step: st,
      text: 'Specify hatch scale',
      options: opts,
      defaultValue: s.hatchScale,
      inputType: 'float'
    };
    if (st === 'HATCH_SPACING') return {
      step: st,
      text: 'Specify user-defined spacing',
      options: opts,
      defaultValue: s.hatchSpacing,
      inputType: 'distance'
    };
    if (st === 'HATCH_COLOR') return {
      step: st,
      text: 'Specify hatch color (#RRGGBB or named color):',
      options: opts,
      defaultValue: s.hatchColor,
      inputType: 'text'
    };
    if (st === 'HATCH_TRANSPARENCY') return {
      step: st,
      text: 'Specify transparency 0-90',
      options: opts,
      defaultValue: s.hatchTransparency,
      inputType: 'integer'
    };
    if (st === 'HATCH_ISLAND') return {
      step: st,
      text: 'Enter island detection style',
      options: opts,
      defaultValue: s.hatchIsland,
      inputType: 'option'
    };
    if (st === 'HATCH_ASSOC') return {
      step: st,
      text: 'Create associative hatch?',
      options: opts,
      defaultValue: s.hatchAssociative ? 'Yes' : 'No',
      inputType: 'option'
    };
    if (st === 'HATCH_ORIGIN') return {
      step: st,
      text: 'Specify hatch origin:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'HATCH_EDIT_SELECT') return {
      step: st,
      text: 'Select hatch object to edit:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
  }
  if (['ARRAY', 'ARRAYRECT', 'ARRAYPOLAR', 'ARRAYPATH'].includes(c)) {
    if (st === 'SELECT') return {
      step: st,
      text: 'Select source objects:',
      options: opts,
      defaultValue: null,
      inputType: 'selection'
    };
    if (st === 'ARRAY_TYPE') return {
      step: st,
      text: 'Enter array type',
      options: opts,
      defaultValue: 'Rectangular',
      inputType: 'option'
    };
    if (st === 'ARRAY_BASE') return {
      step: st,
      text: 'Specify base point:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARRAY_UNIT_FIRST') return {
      step: st,
      text: 'Specify first corner of unit cell:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARRAY_UNIT_SECOND') return {
      step: st,
      text: 'Specify opposite corner of unit cell:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARRAY_TANGENT_FIRST') return {
      step: st,
      text: 'Specify first point of tangent direction:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARRAY_TANGENT_SECOND') return {
      step: st,
      text: 'Specify second point of tangent direction:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARRAY_CENTER') return {
      step: st,
      text: 'Specify center point:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARRAY_PATH_SELECT') return {
      step: st,
      text: 'Select path curve:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'ARRAY_CONFIG') return {
      step: st,
      text: `${s.arrayType} array parameters or Enter to commit`,
      options: opts,
      defaultValue: null,
      inputType: 'option'
    };
    if (st === 'ARRAY_ASSOC') return {
      step: st,
      text: 'Create associative array?',
      options: opts,
      defaultValue: s.arrayAssociative ? 'Yes' : 'No',
      inputType: 'option'
    };
    if (st === 'ARRAY_COUNT_ROWS' || st === 'ARRAY_ROWS') return {
      step: st,
      text: 'Enter number of rows:',
      options: opts,
      defaultValue: s.arrayRows,
      inputType: 'integer'
    };
    if (st === 'ARRAY_COUNT_COLS' || st === 'ARRAY_COLS') return {
      step: st,
      text: 'Enter number of columns:',
      options: opts,
      defaultValue: s.arrayCols,
      inputType: 'integer'
    };
    if (st === 'ARRAY_SPACING_ROW') return {
      step: st,
      text: 'Enter distance between rows:',
      options: opts,
      defaultValue: s.arrayRowSpacing,
      inputType: 'distance'
    };
    if (st === 'ARRAY_SPACING_COL') return {
      step: st,
      text: 'Enter distance between columns:',
      options: opts,
      defaultValue: s.arrayColSpacing,
      inputType: 'distance'
    };
    if (st === 'ARRAY_TOTAL_ROW') return {
      step: st,
      text: 'Enter total distance from first to last row:',
      options: opts,
      defaultValue: s.arrayRowSpacing * Math.max(0, s.arrayRows - 1),
      inputType: 'distance'
    };
    if (st === 'ARRAY_TOTAL_COL') return {
      step: st,
      text: 'Enter total distance from first to last column:',
      options: opts,
      defaultValue: s.arrayColSpacing * Math.max(0, s.arrayCols - 1),
      inputType: 'distance'
    };
    if (st === 'ARRAY_POLAR_ROWS' || st === 'ARRAY_PATH_ROWS') return {
      step: st,
      text: 'Enter number of rows:',
      options: opts,
      defaultValue: s.arrayRows,
      inputType: 'integer'
    };
    if (st === 'ARRAY_POLAR_ROW_SPACING' || st === 'ARRAY_PATH_ROW_SPACING') return {
      step: st,
      text: 'Enter distance between rows:',
      options: opts,
      defaultValue: s.arrayRowSpacing,
      inputType: 'distance'
    };
    if (st === 'ARRAY_POLAR_ROW_TOTAL' || st === 'ARRAY_PATH_ROW_TOTAL') return {
      step: st,
      text: 'Enter total distance from first to last row:',
      options: opts,
      defaultValue: s.arrayRowSpacing * Math.max(0, s.arrayRows - 1),
      inputType: 'distance'
    };
    if (st === 'ARRAY_ITEMS') return {
      step: st,
      text: 'Enter number of items:',
      options: opts,
      defaultValue: s.arrayItems,
      inputType: 'integer'
    };
    if (st === 'ARRAY_FILL') return {
      step: st,
      text: 'Enter fill angle:',
      options: opts,
      defaultValue: s.arrayFillAngle,
      inputType: 'angle'
    };
    if (st === 'ARRAY_BETWEEN') return {
      step: st,
      text: 'Enter angle between items:',
      options: opts,
      defaultValue: s.arrayAngleBetween,
      inputType: 'angle'
    };
    if (st === 'ARRAY_PATH_SPACING') return {
      step: st,
      text: 'Enter path item spacing:',
      options: opts,
      defaultValue: s.arrayPathSpacing,
      inputType: 'distance'
    };
    if (st === 'ARRAY_METHOD') return {
      step: st,
      text: 'Enter path distribution method:',
      options: opts,
      defaultValue: s.arrayMethod,
      inputType: 'option'
    };
    if (st === 'ARRAY_ROTATE') return {
      step: st,
      text: 'Rotate polar items?',
      options: opts,
      defaultValue: s.arrayRotateItems ? 'Yes' : 'No',
      inputType: 'option'
    };
    if (st === 'ARRAY_ALIGN') return {
      step: st,
      text: 'Align items to path?',
      options: opts,
      defaultValue: s.arrayAlignItems ? 'Yes' : 'No',
      inputType: 'option'
    }
  }
  if (c === 'ARRAYEDIT') {
    if (st === 'ARRAYEDIT_SELECT') return {
      step: st,
      text: 'Select associative array:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'ARRAYEDIT_CONFIRM') return {
      step: st,
      text: 'Preview array edit. Accept or cancel change:',
      options: opts,
      defaultValue: 'Accept',
      inputType: 'option'
    };
    if (st === 'ARRAYEDIT_CONFIG') return {
      step: st,
      text: 'Edit array property or Enter to finish:',
      options: opts,
      defaultValue: null,
      inputType: 'option'
    };
    if (st.includes('ROWS')) return {
      step: st,
      text: 'Enter rows:',
      options: opts,
      defaultValue: null,
      inputType: 'integer'
    };
    if (st.includes('COLS')) return {
      step: st,
      text: 'Enter columns:',
      options: opts,
      defaultValue: null,
      inputType: 'integer'
    };
    if (st.includes('ITEMS')) return {
      step: st,
      text: 'Enter item count:',
      options: opts,
      defaultValue: null,
      inputType: 'integer'
    };
    if (st.includes('FILL')) return {
      step: st,
      text: 'Enter fill angle:',
      options: opts,
      defaultValue: null,
      inputType: 'angle'
    };
    if (st.includes('BETWEEN')) return {
      step: st,
      text: 'Enter angle between items:',
      options: opts,
      defaultValue: null,
      inputType: 'angle'
    };
    if (st.includes('SPACING_ROW')) return {
      step: st,
      text: 'Enter row spacing:',
      options: opts,
      defaultValue: null,
      inputType: 'distance'
    };
    if (st.includes('SPACING_COL')) return {
      step: st,
      text: 'Enter column spacing:',
      options: opts,
      defaultValue: null,
      inputType: 'distance'
    };
    if (st.includes('PATH_SPACING')) return {
      step: st,
      text: 'Enter path spacing:',
      options: opts,
      defaultValue: null,
      inputType: 'distance'
    };
    if (st === 'ARRAYEDIT_BASE') return {
      step: st,
      text: 'Specify new base point:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARRAYEDIT_CENTER') return {
      step: st,
      text: 'Specify new center point:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'ARRAYEDIT_ROTATE') return {
      step: st,
      text: 'Rotate items?',
      options: opts,
      defaultValue: null,
      inputType: 'option'
    };
    if (st === 'ARRAYEDIT_ALIGN') return {
      step: st,
      text: 'Align items?',
      options: opts,
      defaultValue: null,
      inputType: 'option'
    };
    if (st === 'ARRAYEDIT_METHOD') return {
      step: st,
      text: 'Enter path distribution method:',
      options: opts,
      defaultValue: S.objects[s.arrayEditIndex]?.params?.method || 'DIVIDE',
      inputType: 'option'
    };
    if (st === 'ARRAYEDIT_ROW_SPACING') return {
      step: st,
      text: 'Enter row spacing:',
      options: opts,
      defaultValue: S.objects[s.arrayEditIndex]?.params?.rowSpacing || 0,
      inputType: 'distance'
    };
    if (st === 'ARRAYEDIT_ROW_TOTAL') return {
      step: st,
      text: 'Enter total distance from first to last row:',
      options: opts,
      defaultValue: (S.objects[s.arrayEditIndex]?.params?.rowSpacing || 0) * Math.max(0, (S.objects[s.arrayEditIndex]?.params?.rows || 1) - 1),
      inputType: 'distance'
    }
  }
  if (c === 'REVCLOUD') {
    if (st === 'REV_RECT_FIRST') return {
      step: st,
      text: 'Specify first corner of revision cloud or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'REV_RECT_SECOND') return {
      step: st,
      text: 'Specify opposite corner:',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'REV_POLY_FIRST') return {
      step: st,
      text: 'Specify start point of polygonal revision cloud or',
      options: opts,
      defaultValue: null,
      inputType: 'point'
    };
    if (st === 'REV_POLY_NEXT') return {
      step: st,
      text: 'Specify next point or',
      options: opts,
      defaultValue: 'Enter to close',
      inputType: 'point'
    };
    if (st === 'REV_FREEHAND_READY') return {
      step: st,
      text: 'Press and drag to draw freehand revision cloud or',
      options: opts,
      defaultValue: null,
      inputType: 'pointer'
    };
    if (st === 'REV_OBJECT') return {
      step: st,
      text: 'Select object to convert to revision cloud or',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'REV_ARC_LENGTH') return {
      step: st,
      text: 'Specify approximate arc chord length',
      options: opts,
      defaultValue: s.revApprox,
      inputType: 'distance'
    };
    if (st === 'REV_STYLE') return {
      step: st,
      text: 'Enter revision cloud style',
      options: opts,
      defaultValue: s.revStyle,
      inputType: 'option'
    };
    if (st === 'REV_MODIFY_SELECT') return {
      step: st,
      text: 'Select revision cloud to modify:',
      options: opts,
      defaultValue: null,
      inputType: 'entity'
    };
    if (st === 'REV_MODIFY') return {
      step: st,
      text: 'Modify revision cloud or',
      options: opts,
      defaultValue: 'Enter to finish',
      inputType: 'option'
    };
  }
  return {
    step: st,
    text: `${c}:`,
    options: opts,
    defaultValue: null,
    inputType: 'text'
  }
}

function promptSignature(p) {
  return JSON.stringify([CI.session?.command || '', p.step, p.text, p.options.map(o => [o.canonical, o.enabled]), p.defaultValue, CI.session?.error || '', CI.session?.selectionOp || '', CI.session?.plineMode || '', CI.session?.transformCopy || false, CI.session?.trimMode ?? true, CI.session?.filletRadius ?? null, CI.session?.chamferMethod || '', CI.session?.chamferDistance1 ?? null, CI.session?.chamferDistance2 ?? null, CI.session?.chamferAngle ?? null, CI.session?.multiple || false, CI.session?.boundaryAll || false, (CI.session?.boundaryIds || []).join(','), CI.session?.edgeMode || false, CI.session?.teChanged || 0, CI.session?.hatchPattern || '', CI.session?.hatchIsland || '', CI.session?.hatchAssociative ?? null, CI.session?.revApprox ?? null, CI.session?.revMin ?? null, CI.session?.revMax ?? null, CI.session?.revStyle || '', CI.session?.revDirection ?? 1])
}

function render() {
  const p = promptState();
  historyEl.replaceChildren();
  if (CI.session) {
    const n = document.createElement('span');
    n.className = 'icad-cli-command';
    n.textContent = CI.session.command;
    historyEl.appendChild(n);
    const step = document.createElement('span');
    step.className = 'icad-cli-step';
    step.textContent = p.step;
    historyEl.appendChild(step)
  }
  const text = document.createElement('span');
  text.className = 'icad-cli-prompt';
  text.textContent = p.text;
  historyEl.appendChild(text);
  if (p.options.length) {
    const box = document.createElement('span');
    box.className = 'icad-cli-options';
    const l = document.createElement('span');
    l.className = 'icad-cli-bracket';
    l.textContent = '[';
    box.appendChild(l);
    p.options.forEach((o, i) => {
      if (i) {
        const sep = document.createElement('span');
        sep.className = 'icad-cli-sep';
        sep.textContent = '/';
        box.appendChild(sep)
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'icad-cli-option';
      b.dataset.commandOption = o.canonical;
      b.disabled = !o.enabled;
      b.textContent = o.canonical;
      b.title = o.shortcut ? `${o.canonical} (${o.shortcut})` : o.canonical;
      box.appendChild(b)
    });
    const r = document.createElement('span');
    r.className = 'icad-cli-bracket';
    r.textContent = ']';
    box.appendChild(r);
    historyEl.appendChild(box);
    const colon = document.createElement('span');
    colon.className = 'icad-cli-bracket';
    colon.textContent = ':';
    historyEl.appendChild(colon)
  }
  if (p.defaultValue !== null && p.defaultValue !== undefined) {
    const d = document.createElement('span');
    d.className = 'icad-cli-default';
    d.textContent = `<${typeof p.defaultValue==='number'?fmtNum(p.defaultValue):p.defaultValue}>:`;
    historyEl.appendChild(d)
  }
  if (CI.session?.error) {
    const e = document.createElement('span');
    e.className = 'icad-cli-error';
    e.textContent = CI.session.error;
    historyEl.appendChild(e)
  }
  inputEl.placeholder = CI.session ? (`Input ${p.inputType}`) : 'Type a command';
  if (note) note.textContent = CI.session ? `${CI.session.command}: ${p.text}` : 'Ready';
  const sig = promptSignature(p);
  if (CI.session && sig !== CI.lastPromptSignature) {
    record('prompt', `${CI.session.command}: ${p.text}${p.options.length?' ['+p.options.filter(x=>x.enabled).map(x=>x.canonical).join('/')+']':''}${p.defaultValue!==null&&p.defaultValue!==undefined?' <'+(typeof p.defaultValue==='number'?fmtNum(p.defaultValue):p.defaultValue)+'>':''}`);
    CI.lastPromptSignature = sig
  }
}
CI.render = render;

function setError(msg) {
  if (!CI.session) return;
  CI.session.error = String(msg || 'Invalid input');
  record('error', CI.session.error);
  CI.render()
}
CI.setError = setError;
export function clearError() {
  if (CI.session) CI.session.error = ''
}
export function setStage(stage) {
  if (!CI.session) return;
  CI.session.stage = stage;
  CI.session.error = '';
  CI.lastPromptSignature = '';
  CI.syncLegacyTransient();
  CI.render()
}

function plineSegmentEnd(seg) {
  return clonePoint(seg?.b)
}
export function plineCurrentPoint(s = CI.session) {
  if (!s) return null;
  if (s.plineSegments?.length) return plineSegmentEnd(s.plineSegments[s.plineSegments.length - 1]);
  return clonePoint(s.plineStart)
}
export function arcSweep(seg) {
  const ad = arcData(seg);
  if (!ad) return null;
  let a0 = ad.aa,
    a1 = ad.ba,
    sw;
  if (ad.ccw) {
    while (a1 < a0) a1 += Math.PI * 2;
    sw = a1 - a0
  } else {
    while (a1 > a0) a1 -= Math.PI * 2;
    sw = a0 - a1
  }
  return {
    ad,
    a0,
    a1,
    sweep: sw,
    ccw: ad.ccw
  }
}
export function segmentTangent(seg) {
  if (!seg) return {
    x: 1,
    y: 0
  };
  if (seg.kind === 'ARC') {
    const q = arcSweep(seg);
    if (q) {
      const r = {
          x: seg.b.x - q.ad.c.x,
          y: seg.b.y - q.ad.c.y
        },
        l = Math.hypot(r.x, r.y) || 1;
      return q.ccw ? {
        x: -r.y / l,
        y: r.x / l
      } : {
        x: r.y / l,
        y: -r.x / l
      }
    }
  }
  const dx = seg.b.x - seg.a.x,
    dy = seg.b.y - seg.a.y,
    l = Math.hypot(dx, dy) || 1;
  return {
    x: dx / l,
    y: dy / l
  }
}

function samplePlineSegments(segments, start) {
  const pts = [];
  if (start) pts.push(clonePoint(start));
  for (const seg of segments || []) {
    if (seg.kind === 'ARC') {
      const q = arcSweep(seg);
      if (q) {
        const n = Math.max(8, Math.ceil(q.sweep * 16 / Math.PI));
        for (let i = 1; i <= n; i++) {
          const a = q.ccw ? q.a0 + q.sweep * i / n : q.a0 - q.sweep * i / n;
          pts.push({
            x: q.ad.c.x + q.ad.r * Math.cos(a),
            y: q.ad.c.y + q.ad.r * Math.sin(a)
          })
        }
        continue
      }
    }
    pts.push(clonePoint(seg.b))
  }
  return pts
}

function plineWidthsForNext(s) {
  const p = s.plinePendingWidths;
  return p ? {
    startWidth: p.start,
    endWidth: p.end
  } : {
    startWidth: s.plineWidth || 0,
    endWidth: s.plineWidth || 0
  }
}
export function lineSegment(a, b, s = CI.session) {
  return {
    kind: 'LINE',
    a: clonePoint(a),
    b: clonePoint(b),
    ...plineWidthsForNext(s)
  }
}
export function tangentArcSegment(a, b, s = CI.session) {
  const prev = s.plineSegments[s.plineSegments.length - 1],
    t = prev ? segmentTangent(prev) : clonePoint(s.plineEntryTangent || {
      x: 1,
      y: 0
    }),
    d = {
      x: b.x - a.x,
      y: b.y - a.y
    },
    n = {
      x: -t.y,
      y: t.x
    },
    den = 2 * (d.x * n.x + d.y * n.y),
    d2 = d.x * d.x + d.y * d.y;
  if (d2 <= geometryTolerance * geometryTolerance || Math.abs(den) < 1e-9) return null;
  const signedR = d2 / den,
    c = {
      x: a.x + n.x * signedR,
      y: a.y + n.y * signedR
    },
    r = Math.abs(signedR),
    a0 = Math.atan2(a.y - c.y, a.x - c.x),
    a1 = Math.atan2(b.y - c.y, b.x - c.x),
    ccw = signedR > 0;
  let sweep;
  if (ccw) {
    let x = a1;
    while (x < a0) x += Math.PI * 2;
    sweep = x - a0
  } else {
    let x = a1;
    while (x > a0) x -= Math.PI * 2;
    sweep = a0 - x
  }
  if (!(sweep > 1e-8 && sweep < Math.PI * 2 - 1e-8)) return null;
  const am = ccw ? a0 + sweep / 2 : a0 - sweep / 2,
    m = {
      x: c.x + r * Math.cos(am),
      y: c.y + r * Math.sin(am)
    };
  return {
    kind: 'ARC',
    a: clonePoint(a),
    m,
    b: clonePoint(b),
    center: c,
    radius: r,
    ccw,
    ...plineWidthsForNext(s)
  }
}
export function consumePlinePendingWidth(s) {
  if (s.plinePendingWidths) {
    s.plineWidth = s.plinePendingWidths.end;
    s.plinePendingWidths = null
  }
}
export function plineBuildObject(segments = CI.session?.plineSegments || [], start = CI.session?.plineStart, closed = false) {
  const pts = samplePlineSegments(segments, start);
  return R.applyDefaults({
    type: 'pline',
    pts,
    closed: !!closed,
    plineSegments: cloneObj(segments),
    plineWidth: CI.session?.plineWidth || 0,
    hasArcSegments: (segments || []).some(x => x.kind === 'ARC'),
    hasWidthProfile: (segments || []).some(x => (x.startWidth || 0) > 0 || (x.endWidth || 0) > 0),
    color: S.state.color,
    lw: S.state.lw,
    linetype: S.state.linetype,
    layer: S.layers.current
  })
}

function plineWidthSamples(seg) {
  const a = clonePoint(seg.a),
    b = clonePoint(seg.b),
    w0 = Math.max(0, Number(seg.startWidth) || 0),
    w1 = Math.max(0, Number(seg.endWidth) || 0);
  if (seg.kind !== 'ARC') return [{
    p: a,
    w: w0
  }, {
    p: b,
    w: w1
  }];
  const q = arcSweep(seg);
  if (!q) return [{
    p: a,
    w: w0
  }, {
    p: b,
    w: w1
  }];
  const n = Math.max(8, Math.ceil(q.sweep * 20 / Math.PI)),
    out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      ang = q.ccw ? q.a0 + q.sweep * t : q.a0 - q.sweep * t;
    out.push({
      p: {
        x: q.ad.c.x + q.ad.r * Math.cos(ang),
        y: q.ad.c.y + q.ad.r * Math.sin(ang)
      },
      w: w0 + (w1 - w0) * t
    })
  }
  return out
}

function drawPlineWidthProfile(o, preview = false) {
  if (!o?.hasWidthProfile || !Array.isArray(o.plineSegments) || !o.plineSegments.length) return;
  ctx.save();
  ctx.fillStyle = preview ? 'rgba(102,174,234,.72)' : objectColor(o);
  ctx.globalAlpha = preview ? .82 : 1;
  for (const seg of o.plineSegments) {
    const q = plineWidthSamples(seg);
    for (let i = 1; i < q.length; i++) {
      const u = q[i - 1],
        v = q[i],
        dx = v.p.x - u.p.x,
        dy = v.p.y - u.p.y,
        len = Math.hypot(dx, dy);
      if (len <= geometryTolerance) continue;
      const nx = -dy / len,
        ny = dx / len,
        ua = {
          x: u.p.x + nx * u.w / 2,
          y: u.p.y + ny * u.w / 2
        },
        ub = {
          x: u.p.x - nx * u.w / 2,
          y: u.p.y - ny * u.w / 2
        },
        va = {
          x: v.p.x + nx * v.w / 2,
          y: v.p.y + ny * v.w / 2
        },
        vb = {
          x: v.p.x - nx * v.w / 2,
          y: v.p.y - ny * v.w / 2
        },
        sa = scr(ua),
        sb = scr(ub),
        sc = scr(vb),
        sd = scr(va);
      ctx.beginPath();
      ctx.moveTo(sa.x, sa.y);
      ctx.lineTo(sb.x, sb.y);
      ctx.lineTo(sc.x, sc.y);
      ctx.lineTo(sd.x, sd.y);
      ctx.closePath();
      ctx.fill()
    }
  }
  ctx.restore()
}
export function renderPlineWidthProfiles() {
  for (const o of S.objects) drawPlineWidthProfile(o, false);
  if (S.temp?.type === 'pline' && S.temp.hasWidthProfile) drawPlineWidthProfile(S.temp, true)
}

function syncLegacyTransient() {
  if (!CI.session) return;
  const s = CI.session;
  if (s.command === 'LINE') {
    S.basePoint = s.points.length ? clonePoint(s.points[s.points.length - 1]) : null;
    S.polyPoints = null;
    S.ghost = null
  } else if (s.command === 'PLINE') {
    const pts = samplePlineSegments(s.plineSegments, s.plineStart);
    s.points = pts.map(clonePoint);
    S.polyPoints = pts.length ? pts : null;
    S.basePoint = plineCurrentPoint(s);
    S.temp = null
  } else if (s.command === 'POLYGON') {
    S.polygonCommandState.stage = s.stage === 'EDGE_FIRST' || s.stage === 'EDGE_SECOND' ? 'EDGE' : s.stage;
    S.polygonCommandState.sideCount = s.sideCount;
    S.polygonCommandState.mode = s.polygonMode;
    S.polygonCommandState.center = clonePoint(s.center);
    S.basePoint = clonePoint(s.center);
    if (s.stage.startsWith('EDGE')) S.basePoint = clonePoint(s.edgeFirst)
  } else if (['MOVE', 'COPY', 'ROTATE', 'SCALE', 'STRETCH'].includes(s.command)) {
    S.opBase = clonePoint(s.base);
    S.basePoint = null;
    S.polyPoints = null
  } else if (s.command === 'MIRROR') {
    S.mirrorP1 = clonePoint(s.mirrorP1);
    S.basePoint = null;
    S.opBase = null;
    S.polyPoints = null
  }
}
CI.syncLegacyTransient = syncLegacyTransient;
export function clearSelectionVisual() {
  if (CI.session) {
    CI.session.selectionWindowKind = null;
    CI.session.selectionBoxFirst = null
  }
  S.selectFirst = null;
  selbox.style.display = 'none'
}
export function clearVisualTransient() {
  try {
    inquiryApi()?.clearTransient?.('command-clear')
  } catch (_) {
    /* 合理忽略：暫態清理，失敗不影響圖面 */
  }
  S.temp = null;
  S.ghost = null;
  S.basePoint = null;
  S.opBase = null;
  S.polyPoints = null;
  S.arcPoints = null;
  clearSelectionVisual();
  S.hoverIndex = -1;
  resetPolygonCommandState(false);
  draftingClearTransient?.('command-interaction-clear');
  S.modelGripHover = null;
  try {
    if (typeof G.v313HideDyn === 'function') G.v313HideDyn()
  } catch (e) {
    /* 合理忽略：暫態清理，失敗不影響圖面 */
  }
  try {
    G.v313ClearHot?.()
  } catch (e) {
    /* 合理忽略：暫態清理，失敗不影響圖面 */
  }
  try {
    if (S.v31GripSession) R.v31CancelGrip()
  } catch (e) {
    /* 合理忽略：暫態清理，失敗不影響圖面 */
  }
  R.requestCadDrawFrame?.('command-interaction-clear')
}

function commandToSelect() {
  CI.internalMode = true;
  try {
    R.setMode('SELECT')
  } finally {
    CI.internalMode = false
  }
}

function finish(message = 'Command complete') {
  const c = CI.session?.command;
  if (!CI.session) return false;
  if (typeof G.v312RestoreOsnapOverride === 'function') G.v312RestoreOsnapOverride('command-finish');
  clearError();
  if (['MOVE', 'COPY', 'ROTATE', 'SCALE', 'MIRROR', 'STRETCH'].includes(c)) rememberSelection?.();
  record('command', `${c}: ${message}`);
  CI.session = null;
  CI.lastPromptSignature = '';
  clearVisualTransient();
  commandToSelect();
  CI.render();
  return true
}
CI.finish = finish;
export function cancel(reason = 'Command cancelled') {
  if (!CI.session) return false;
  if (typeof G.v312RestoreOsnapOverride === 'function') G.v312RestoreOsnapOverride('command-cancel');
  const c = CI.session.command,
    restore = Array.isArray(CI.session.selectionInitial) ? CI.session.selectionInitial : null;
  try {
    blockCoreApi()?.cancelSession?.(CI.session, reason)
  } catch (_) {
    /* 合理忽略：暫態清理，失敗不影響圖面 */
  }
  if (S.historyPending && CI.session.transactionOpen) {
    historyRollback();
    CI.session.transactionOpen = false
  }
  if (restore) {
    S.selected = new Set(restore.filter(i => i >= 0 && i < S.objects.length))
  }
  record('cancel', `${c}: ${reason}`);
  CI.session = null;
  CI.lastPromptSignature = '';
  clearVisualTransient();
  commandToSelect();
  inputEl.value = '';
  inputEl.blur();
  CI.render();
  return true
}
export function beginTransaction(label) {
  if (!CI.session) return;
  if (!CI.session.transactionOpen) {
    historyPrepare(label);
    CI.session.transactionOpen = !!S.historyPending
  }
}
export function commitTransaction() {
  R.historyCommit();
  if (CI.session) CI.session.transactionOpen = false
}
export function parseOption(raw, opts = currentOptions()) {
  const u = String(raw || '').trim().toUpperCase();
  if (!u) return null;
  const enabled = opts.filter(o => o.enabled);
  const exact = enabled.filter(o => {
    const tokens = [o.canonical, o.display, o.shortcut, ...o.aliases].filter(Boolean).map(x => String(x).toUpperCase());
    return tokens.includes(u)
  });
  if (exact.length === 1) return {
    ok: true,
    option: exact[0]
  };
  if (exact.length > 1) return {
    ok: false,
    ambiguous: true
  };
  const prefix = enabled.filter(o => {
    const tokens = [o.canonical, o.display, ...o.aliases].filter(Boolean).map(x => String(x).toUpperCase());
    return tokens.some(t => t.startsWith(u))
  });
  const uniq = [...new Map(prefix.map(o => [o.canonical, o])).values()];
  if (uniq.length === 1) return {
    ok: true,
    option: uniq[0]
  };
  if (uniq.length > 1) return {
    ok: false,
    ambiguous: true
  };
  return null
}

function stageBase() {
  if (!CI.session) return clonePoint(S.v31LastPoint || {
    x: 0,
    y: 0
  });
  if (['SECOND', 'ANGLE', 'FACTOR', 'ROT_REF_NEW', 'SCALE_REF_NEW'].includes(CI.session.stage)) return clonePoint(CI.session.base || S.v31LastPoint || {
    x: 0,
    y: 0
  });
  if (['ROT_REF_SECOND', 'SCALE_REF_SECOND'].includes(CI.session.stage)) return clonePoint(CI.session.referenceP1 || CI.session.base || S.v31LastPoint || {
    x: 0,
    y: 0
  });
  if (CI.session.stage === 'MIRROR_SECOND') return clonePoint(CI.session.mirrorP1 || S.v31LastPoint || {
    x: 0,
    y: 0
  });
  if (CI.session.stage === 'BREAK_SECOND') return clonePoint(CI.session.breakFirst?.q || S.v31LastPoint || {
    x: 0,
    y: 0
  });
  if (CI.session.command === 'LINE') return clonePoint(CI.session.points[CI.session.points.length - 1] || S.v31LastPoint || {
    x: 0,
    y: 0
  });
  if (CI.session.command === 'PLINE') return clonePoint(plineCurrentPoint(CI.session) || S.v31LastPoint || {
    x: 0,
    y: 0
  });
  if (CI.session.command === 'POLYGON' && CI.session.center) return clonePoint(CI.session.center);
  return clonePoint(S.v31LastPoint || {
    x: 0,
    y: 0
  })
}
export function parsePoint(raw) {
  const p = G.v31ParsePoint(String(raw || ''), stageBase(), mouse.w);
  return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? {
    x: p.x,
    y: p.y,
    format: p.format || 'coordinate'
  } : null
}
export function osnapControlPointPrompt() {
  if (!CI.session) return false;
  return ['point', 'point-or-angle', 'distance-or-point', 'angle-or-point'].includes(String(promptState()?.inputType || '').toLowerCase())
}

function fromOverrideState() {
  const f = S.draftingTransient.fromOverride;
  if (f && typeof f === 'object') return f;
  return S.draftingTransient.fromOverride = {
    active: false,
    stage: 'BASE',
    base: null
  }
}

function clearFromOverride(reason = 'clear') {
  const f = fromOverrideState(),
    had = !!f.active;
  f.active = false;
  f.stage = 'BASE';
  f.base = null;
  if (had) {
    clearSnapMagnet?.('from-' + reason);
    showTrackGuides?.(null)
  }
  return had
}
export function beginFromOverride() {
  if (!osnapControlPointPrompt()) {
    clearFromOverride('not-point-prompt');
    if (CI.session) CI.setError('FROM is available only while a command is requesting a point.');
    else log('FROM: available only while a command is requesting a point');
    return false
  }
  const f = fromOverrideState();
  f.active = true;
  f.stage = 'BASE';
  f.base = null;
  clearSnapMagnet?.('from-begin');
  clearError();
  record('response', 'FROM: specify temporary base point');
  CI.render();
  return true
}
export function fromOverrideAcceptPoint(p, source = 'canvas') {
  const f = fromOverrideState();
  if (!f.active) return {
    handled: false,
    point: p
  };
  if (f.stage === 'BASE') {
    f.base = clonePoint(p);
    f.stage = 'OFFSET';
    record('response', `FROM base point: ${fmtPoint(p)} · specify relative offset`);
    clearSnapMagnet?.('from-base');
    CI.render();
    return {
      handled: true
    }
  }
  clearFromOverride(source === 'canvas' ? 'absolute-pointer' : 'absolute-point');
  record('response', 'FROM: absolute point cancels temporary offset modifier');
  return {
    handled: false,
    point: p
  }
}
export function fromOverrideResolveText(text) {
  const f = fromOverrideState();
  if (!f.active || f.stage !== 'OFFSET' || !f.base) return null;
  const t = String(text || '').trim();
  if (/^@/.test(t)) {
    const q = G.v31ParsePoint(t, f.base, mouse.w);
    if (q && Number.isFinite(q.x) && Number.isFinite(q.y)) {
      const p = {
        x: Number(q.x),
        y: Number(q.y),
        format: q.format || 'relative'
      };
      clearFromOverride('relative-offset');
      return {
        handled: true,
        point: p
      }
    }
    CI.setError('FROM: enter a valid relative offset from the temporary base point.');
    return {
      handled: true
    }
  }
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(t)) {
    const d = Number(t),
      dx = Number(mouse.w?.x) - f.base.x,
      dy = Number(mouse.w?.y) - f.base.y,
      L = Math.hypot(dx, dy);
    if (!Number.isFinite(d) || !(L > Math.max(geometryTolerance, 1e-9))) {
      CI.setError('FROM: direct distance requires a cursor direction from the temporary base point.');
      return {
        handled: true
      }
    }
    const p = {
      x: f.base.x + dx / L * d,
      y: f.base.y + dy / L * d,
      format: 'direct-distance'
    };
    clearFromOverride('direct-distance');
    return {
      handled: true,
      point: p
    }
  }
  clearFromOverride('absolute-input');
  return null
}
export function numeric(raw, kind = 'float') {
  const t = String(raw || '').trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  if (!Number.isFinite(n)) return null;
  if (kind === 'integer' && !Number.isInteger(n)) return null;
  return n
}
