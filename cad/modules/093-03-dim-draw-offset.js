// 093-03 Dimension input, v05 draw commands (circle/arc/ellipse/spline/
// xline/rect), offset/join/explode. Split from 093 (stmts 74-134).
import {
  activeEditObjects,
  activeHit,
  cloneObj,
  currentLayoutObjects,
  dist,
  geometryTolerance,
  historyPrepare,
  hit,
  hitAll,
  icadArrayMaterialize,
  isLayoutObjectEditing,
  layerRecord,
  styledEntity
} from '../platform/core/core.js';
import {
  G,
  R,
  S
} from '../platform/core/state.js';
import {
  CI,
  active
} from './093-00-context.js';
import {
  clonePoint,
  fmtNum,
  option,
  record,
  selectionOptions
} from './093-01-shell-options.js';
import {
  setStage
} from './093-02-prompt-session.js';

/* ---------- v0.5 shared Draw / Modify alignment helpers ---------- */
export const V05 = window.__iCAD_CURVE_GEOMETRY_V05__;
export const D1 = window.__iCAD_DIMENSION_V01__;
const DIMENSION_COMMANDS = new Set(['DIMLINEAR', 'DIMALIGNED', 'DIMANGULAR', 'DIMRADIUS', 'DIMDIAMETER', 'DIMARC', 'DIMORDINATE', 'DIMCONTINUE', 'DIMBASELINE']);
export function dimIsCommand(c = CI.session?.command) {
  return DIMENSION_COMMANDS.has(c)
}

function dimHit(p, types = null) {
  const arr = activeEditObjects(),
    ids = isLayoutObjectEditing() ? [activeHit(p)] : (typeof hitAll === 'function' ? hitAll(p) : [hit(p)]);
  for (const i of ids) {
    if (i < 0 || !arr[i]) continue;
    const o = arr[i];
    if (types && !types.includes(o.type)) continue;
    if (!types && o.type === 'dimension') continue;
    return {
      i,
      o,
      p: clonePoint(p)
    }
  }
  return null
}
export function dimChainable(o) {
  return o?.type === 'dimension' && ['linear', 'aligned', 'angle', 'ordinate'].includes(o.dim)
}

function dimClearPreview() {
  S.temp = null;
  R.requestCadDrawFrame?.('dimension-preview-clear')
}

function dimCommitObject(o, message = 'dimension created', stay = false) {
  if (!o) {
    CI.setError('Dimension geometry is invalid or unsupported.');
    dimClearPreview();
    return false
  }
  const r = D1?.commit?.(o, CI.session?.command || 'Dimension');
  if (!r?.ok) {
    CI.setError(r?.error || 'Dimension commit failed.');
    dimClearPreview();
    return false
  }
  CI.session.dimCreated = (CI.session.dimCreated || 0) + 1;
  CI.session.dimLastCommittedId = r.object?.entityId || null;
  dimClearPreview();
  record('response', `${CI.session.command}: ${message}`);
  if (stay) {
    CI.render();
    return r
  }
  CI.finish(message);
  return r
}

function dimObjectPlacement(src, kind, p, pick = null, extra = {}) {
  return D1?.fromObject?.(src, kind, p, {
    ...extra,
    pickPoint: pick,
    associative: extra.associative ?? Number(S.state.dimAssoc) === 2
  }) || null
}
export function centerMarkPoint(p) {
  if (!CI.session || CI.session.command !== 'CENTERMARK' || !D1) return false;
  const arr = activeEditObjects(),
    i = activeHit(p),
    src = i >= 0 ? arr[i] : null;
  if (!src || !['circle', 'arc'].includes(src.type)) {
    CI.setError('Select a CIRCLE or ARC.');
    return true
  }
  G.v300EnsureStableIds(arr);
  const q = D1.createCenterMark?.(src, {
    associative: true
  });
  if (!q) {
    CI.setError('The selected circle or arc cannot define a center mark.');
    return true
  }
  const r = D1.commit(q, 'CENTERMARK');
  if (!r?.ok) {
    CI.setError(r?.error || 'CENTERMARK commit failed.');
    return true
  }
  CI.session.centerMarkCreated = (CI.session.centerMarkCreated || 0) + 1;
  record('response', 'CENTERMARK placed');
  setStage('CENTERMARK_SELECT');
  return true
}
export function dimPoint(p) {
  if (!CI.session || !D1) return false;
  const s = CI.session,
    st = s.stage,
    c = s.command;
  if (c === 'DIMLINEAR' || c === 'DIMALIGNED') {
    if (st === 'DIM_LINEAR_FIRST') {
      s.dimP1 = clonePoint(p);
      s.dimRef1 = D1.pointRef?.(p) || null;
      setStage('DIM_LINEAR_SECOND');
      return true
    }
    if (st === 'DIM_LINEAR_OBJECT') {
      const h = dimHit(p, ['line', 'arc', 'circle', 'pline', 'polygon']);
      if (!h) {
        CI.setError('Select a LINE, ARC, CIRCLE, or POLYLINE segment.');
        return true
      }
      G.v300EnsureStableIds(activeEditObjects());
      const probe = dimObjectPlacement(h.o, c === 'DIMLINEAR' ? 'linear' : 'aligned', p, p, {
        axis: s.dimAxis || 'AUTO',
        rotation: s.dimRotation,
        associative: false
      });
      if (!probe) {
        CI.setError('The selected object or segment cannot define this linear dimension.');
        return true
      }
      s.dimSourceId = h.o.entityId;
      s.dimSourcePick = clonePoint(p);
      s.dimP1 = clonePoint(probe.a);
      s.dimP2 = clonePoint(probe.b);
      setStage('DIM_LINEAR_LOCATION');
      return true
    }
    if (st === 'DIM_LINEAR_SECOND') {
      if (dist(s.dimP1, p) <= geometryTolerance) {
        CI.setError('Dimension definition points must be distinct.');
        return true
      }
      s.dimP2 = clonePoint(p);
      s.dimRef2 = D1.pointRef?.(p) || null;
      setStage('DIM_LINEAR_LOCATION');
      return true
    }
    if (st === 'DIM_LINEAR_LOCATION') {
      let q;
      if (s.dimSourceId) {
        const src = activeEditObjects().find(o => o?.entityId === s.dimSourceId);
        q = dimObjectPlacement(src, c === 'DIMLINEAR' ? 'linear' : 'aligned', p, s.dimSourcePick, {
          axis: s.dimAxis || 'AUTO',
          rotation: s.dimRotation,
          textOverride: s.dimTextOverride || '',
          textAngle: s.dimTextAngle
        })
      } else if (c === 'DIMLINEAR') q = D1.createLinear(s.dimP1, s.dimP2, p, {
        axis: s.dimAxis || 'AUTO',
        rotation: s.dimRotation,
        textOverride: s.dimTextOverride || '',
        textAngle: s.dimTextAngle,
        references: [s.dimRef1 && {
          ...s.dimRef1,
          role: 'p1'
        }, s.dimRef2 && {
          ...s.dimRef2,
          role: 'p2'
        }].filter(Boolean),
        associative: Number(S.state.dimAssoc) === 2
      });
      else q = D1.createAligned(s.dimP1, s.dimP2, p, {
        textOverride: s.dimTextOverride || '',
        textAngle: s.dimTextAngle,
        references: [s.dimRef1 && {
          ...s.dimRef1,
          role: 'p1'
        }, s.dimRef2 && {
          ...s.dimRef2,
          role: 'p2'
        }].filter(Boolean),
        associative: Number(S.state.dimAssoc) === 2
      });
      return !!dimCommitObject(q)
    }
  }
  if (c === 'DIMANGULAR') {
    if (st === 'DIM_ANGULAR_SELECT1') {
      const h = dimHit(p, ['line', 'arc', 'circle', 'pline', 'polygon']);
      if (!h) {
        CI.setError('Select a LINE, ARC, CIRCLE, or POLYLINE line/arc segment.');
        return true
      }
      const seg = ['pline', 'polygon'].includes(h.o.type) ? D1.sourceSegment?.(h.o, p, ['line', 'arc']) : null,
        kind = seg ? String(seg.seg?.type || seg.seg?.kind || '').toLowerCase() : h.o.type;
      if (!['line', 'arc', 'circle'].includes(kind)) {
        CI.setError('Selected polyline segment is not a supported LINE or ARC segment.');
        return true
      }
      s.dimObj1 = {
        id: h.o.entityId,
        p: clonePoint(p),
        segmentIndex: seg?.index ?? null,
        kind
      };
      if (kind === 'line') setStage('DIM_ANGULAR_SELECT2');
      else if (kind === 'arc') setStage('DIM_ANGULAR_LOCATION');
      else {
        s.dimCircleP1 = V05?.closestPoint?.(h.o, p)?.q || clonePoint(p);
        setStage('DIM_ANGULAR_CIRCLE_SECOND')
      }
      return true
    }
    if (st === 'DIM_ANGULAR_SELECT2') {
      const h = dimHit(p, ['line', 'pline', 'polygon']);
      if (!h) {
        CI.setError('Select a different LINE or POLYLINE line segment.');
        return true
      }
      const seg = ['pline', 'polygon'].includes(h.o.type) ? D1.sourceSegment?.(h.o, p, ['line']) : null,
        kind = seg ? String(seg.seg?.type || seg.seg?.kind || '').toLowerCase() : h.o.type;
      if (kind !== 'line') {
        CI.setError('Select a LINE or POLYLINE line segment.');
        return true
      }
      if (h.o.entityId === s.dimObj1?.id && (seg?.index ?? null) === s.dimObj1?.segmentIndex) {
        CI.setError('Select a different LINE or POLYLINE line segment.');
        return true
      }
      s.dimObj2 = {
        id: h.o.entityId,
        p: clonePoint(p),
        segmentIndex: seg?.index ?? null,
        kind
      };
      setStage('DIM_ANGULAR_LOCATION');
      return true
    }
    if (st === 'DIM_ANGULAR_VERTEX') {
      s.dimVertex = clonePoint(p);
      setStage('DIM_ANGULAR_P1');
      return true
    }
    if (st === 'DIM_ANGULAR_P1') {
      if (dist(s.dimVertex, p) <= geometryTolerance) {
        CI.setError('Angle ray point must differ from vertex.');
        return true
      }
      s.dimP1 = clonePoint(p);
      setStage('DIM_ANGULAR_P2');
      return true
    }
    if (st === 'DIM_ANGULAR_P2') {
      if (dist(s.dimVertex, p) <= geometryTolerance) {
        CI.setError('Angle ray point must differ from vertex.');
        return true
      }
      s.dimP2 = clonePoint(p);
      setStage('DIM_ANGULAR_LOCATION');
      return true
    }
    if (st === 'DIM_ANGULAR_CIRCLE_SECOND') {
      s.dimCircleP2 = clonePoint(p);
      if (dist(s.dimCircleP1, s.dimCircleP2) <= geometryTolerance) {
        CI.setError('Angular points must be distinct.');
        return true
      }
      setStage('DIM_ANGULAR_LOCATION');
      return true
    }
    if (st === 'DIM_ANGULAR_LOCATION') {
      let q = null,
        common = {
          textOverride: s.dimTextOverride || '',
          textAngle: s.dimTextAngle
        };
      if (s.dimVertex) q = D1.createAngular3(s.dimVertex, s.dimP1, s.dimP2, p, {
        ...common,
        associative: false
      });
      else {
        const arr = activeEditObjects(),
          a = arr.find(o => o?.entityId === s.dimObj1?.id);
        if (s.dimObj1?.kind === 'line') {
          const b = arr.find(o => o?.entityId === s.dimObj2?.id);
          q = D1.createAngularLines(a, b, s.dimObj1.p, s.dimObj2.p, p, {
            ...common,
            associative: Number(S.state.dimAssoc) === 2
          })
        } else if (s.dimObj1?.kind === 'arc') q = D1.createAngularArc(a, p, {
          ...common,
          pickPoint: s.dimObj1.p,
          associative: Number(S.state.dimAssoc) === 2
        });
        else if (a?.type === 'circle') q = D1.createAngularCircle(a, s.dimCircleP1, s.dimCircleP2, p, {
          ...common,
          associative: Number(S.state.dimAssoc) === 2
        })
      }
      return !!dimCommitObject(q)
    }
  }
  if (c === 'DIMRADIUS' || c === 'DIMDIAMETER' || c === 'DIMARC') {
    if (st === 'DIM_RADIAL_SELECT' || st === 'DIM_ARC_SELECT') {
      const types = c === 'DIMARC' ? ['arc'] : ['circle', 'arc', 'pline', 'polygon'],
        h = dimHit(p, types);
      if (!h) {
        CI.setError(c === 'DIMARC' ? 'Select an ARC.' : 'Select a CIRCLE, ARC, or POLYLINE arc segment.');
        return true
      }
      if (c !== 'DIMARC' && ['pline', 'polygon'].includes(h.o.type)) {
        const seg = D1.sourceSegment?.(h.o, p, ['arc']);
        if (!seg) {
          CI.setError('Select a POLYLINE arc segment.');
          return true
        }
        s.dimSourceSegmentIndex = seg.index
      }
      s.dimSourceId = h.o.entityId;
      s.dimSourcePick = clonePoint(p);
      setStage(c === 'DIMARC' ? 'DIM_ARC_LOCATION' : 'DIM_RADIAL_LOCATION');
      return true
    }
    if (st === 'DIM_RADIAL_LOCATION') {
      const src = activeEditObjects().find(o => o?.entityId === s.dimSourceId),
        q = D1.createRadial(c === 'DIMRADIUS' ? 'radius' : 'diameter', src, p, {
          pickPoint: s.dimSourcePick,
          textOverride: s.dimTextOverride || '',
          textAngle: s.dimTextAngle,
          associative: Number(S.state.dimAssoc) === 2
        });
      return !!dimCommitObject(q)
    }
    if (st === 'DIM_ARC_LOCATION') {
      const src = S.objects.find(o => o?.entityId === s.dimSourceId),
        q = D1.createArcLength(src, p, {
          associative: Number(S.state.dimAssoc) === 2
        });
      return !!dimCommitObject(q)
    }
  }
  if (c === 'DIMORDINATE') {
    if (st === 'DIM_ORDINATE_FEATURE') {
      s.dimFeature = clonePoint(p);
      s.dimFeatureRef = D1.pointRef?.(p) || null;
      setStage('DIM_ORDINATE_LEADER');
      return true
    }
    if (st === 'DIM_ORDINATE_LEADER') {
      const refs = s.dimFeatureRef ? [{
          ...s.dimFeatureRef,
          role: 'feature'
        }] : [],
        q = D1.createOrdinate(s.dimFeature, p, s.dimOrdinateAxis || 'AUTO', {
          datum: S.state.dimOrdinateDatum || {
            x: 0,
            y: 0
          },
          references: refs,
          associative: Number(S.state.dimAssoc) === 2
        });
      return !!dimCommitObject(q)
    }
  }
  if (c === 'DIMCONTINUE' || c === 'DIMBASELINE') {
    if (st === 'DIM_CHAIN_BASE') {
      const h = dimHit(p, ['dimension']);
      if (!h || !dimChainable(h.o)) {
        CI.setError('Select a linear, aligned, or ordinate dimension as the chain base.');
        return true
      }
      s.dimBaseId = h.o.entityId;
      s.dimChainIndex = 1;
      setStage('DIM_CHAIN_NEXT');
      return true
    }
    if (st === 'DIM_CHAIN_NEXT') {
      let base = S.objects.find(o => o?.entityId === s.dimBaseId);
      if (!dimChainable(base)) {
        CI.setError('Previous dimension is unavailable or not chain-compatible.');
        return true
      }
      const kind = c === 'DIMCONTINUE' ? 'continue' : 'baseline',
        q = D1.chainCandidate(base, p, kind, s.dimChainIndex || 1),
        r = dimCommitObject(q, kind + ' dimension created', true);
      if (r?.ok) {
        if (c === 'DIMCONTINUE') s.dimBaseId = r.object.entityId;
        else s.dimChainIndex = (s.dimChainIndex || 1) + 1
      }
      setStage('DIM_CHAIN_NEXT');
      return true
    }
  }
  return false
}
export function dimPreview(p) {
  if (!CI.session || !D1) return false;
  const s = CI.session,
    c = s.command,
    st = s.stage;
  let q = null;
  if ((c === 'DIMLINEAR' || c === 'DIMALIGNED') && st === 'DIM_LINEAR_LOCATION' && s.dimP1 && s.dimP2) {
    if (s.dimSourceId) {
      const src = activeEditObjects().find(o => o?.entityId === s.dimSourceId);
      q = dimObjectPlacement(src, c === 'DIMLINEAR' ? 'linear' : 'aligned', p, s.dimSourcePick, {
        axis: s.dimAxis || 'AUTO',
        rotation: s.dimRotation,
        textOverride: s.dimTextOverride || '',
        textAngle: s.dimTextAngle,
        associative: false
      })
    } else q = c === 'DIMLINEAR' ? D1.createLinear(s.dimP1, s.dimP2, p, {
      axis: s.dimAxis || 'AUTO',
      rotation: s.dimRotation,
      textOverride: s.dimTextOverride || '',
      textAngle: s.dimTextAngle,
      associative: false
    }) : D1.createAligned(s.dimP1, s.dimP2, p, {
      textOverride: s.dimTextOverride || '',
      textAngle: s.dimTextAngle,
      associative: false
    })
  } else if (c === 'DIMANGULAR' && st === 'DIM_ANGULAR_LOCATION') {
    const common = {
      textOverride: s.dimTextOverride || '',
      textAngle: s.dimTextAngle,
      associative: false
    };
    if (s.dimVertex) q = D1.createAngular3(s.dimVertex, s.dimP1, s.dimP2, p, common);
    else {
      const arr = activeEditObjects(),
        a = arr.find(o => o?.entityId === s.dimObj1?.id);
      if (s.dimObj1?.kind === 'line') {
        const b = arr.find(o => o?.entityId === s.dimObj2?.id);
        q = D1.createAngularLines(a, b, s.dimObj1.p, s.dimObj2.p, p, common)
      } else if (s.dimObj1?.kind === 'arc') q = D1.createAngularArc(a, p, {
        ...common,
        pickPoint: s.dimObj1.p
      });
      else if (a?.type === 'circle') q = D1.createAngularCircle(a, s.dimCircleP1, s.dimCircleP2, p, common)
    }
  } else if ((c === 'DIMRADIUS' || c === 'DIMDIAMETER') && st === 'DIM_RADIAL_LOCATION') {
    const src = activeEditObjects().find(o => o?.entityId === s.dimSourceId);
    q = D1.createRadial(c === 'DIMRADIUS' ? 'radius' : 'diameter', src, p, {
      pickPoint: s.dimSourcePick,
      textOverride: s.dimTextOverride || '',
      textAngle: s.dimTextAngle,
      associative: false
    })
  } else if (c === 'DIMARC' && st === 'DIM_ARC_LOCATION') {
    const src = S.objects.find(o => o?.entityId === s.dimSourceId);
    q = D1.createArcLength(src, p, {
      associative: false
    })
  } else if (c === 'DIMORDINATE' && st === 'DIM_ORDINATE_LEADER') q = D1.createOrdinate(s.dimFeature, p, s.dimOrdinateAxis || 'AUTO', {
    datum: S.state.dimOrdinateDatum || {
      x: 0,
      y: 0
    },
    associative: false
  });
  else if ((c === 'DIMCONTINUE' || c === 'DIMBASELINE') && st === 'DIM_CHAIN_NEXT') {
    const base = S.objects.find(o => o?.entityId === s.dimBaseId);
    if (dimChainable(base)) q = D1.chainCandidate(base, p, c === 'DIMCONTINUE' ? 'continue' : 'baseline', s.dimChainIndex || 1)
  }
  S.temp = q || null;
  R.requestCadDrawFrame?.('dimension-canonical-preview');
  return !!q
}
export function dimUndo() {
  if (!CI.session || !(CI.session.dimCreated > 0) || S.undoStack.length <= CI.session.dimHistoryFloor) {
    CI.setError('Nothing to undo in this Dimension command.');
    return true
  }
  R.cadUndo();
  CI.session.dimCreated--;
  if (CI.session.command === 'DIMCONTINUE') {
    const q = D1.last?.();
    CI.session.dimBaseId = dimChainable(q) ? q.entityId : CI.session.dimOriginalBaseId
  }
  if (CI.session.command === 'DIMBASELINE') CI.session.dimChainIndex = Math.max(1, (CI.session.dimChainIndex || 1) - 1);
  record('response', `${CI.session.command}: Undo`);
  CI.render();
  return true
}
export function v05Styled(geom, src = null) {
  const q = src ? styledEntity(src, geom) : geom;
  return R.applyDefaults({
    ...q,
    color: q.color || S.state.color,
    lw: q.lw ?? S.state.lw,
    linetype: q.linetype || S.state.linetype,
    layer: q.layer || S.layers.current
  })
}
export function v05CommitEntities(items, label = 'Draw', message = 'complete') {
  items = (items || []).filter(Boolean);
  if (!items.length) {
    CI.setError('No valid geometry to commit.');
    return false
  }
  historyPrepare(label);
  const start = S.objects.length;
  for (const o of items) S.objects.push(v05Styled(o));
  G.v300EnsureStableIds(S.objects);
  R.historyCommit();
  S.selected.clear();
  for (let i = start; i < S.objects.length; i++) S.selected.add(i);
  S.lastCreatedIndex = S.objects.length - 1;
  S.v31LastPoint = clonePoint(items.at(-1)?.b || items.at(-1)?.p || items.at(-1)?.c || S.v31LastPoint || {
    x: 0,
    y: 0
  });
  return CI.finish(message)
}

function v05Pick(p, types = null) {
  const i = hit(p),
    o = S.objects[i];
  if (i < 0 || !o || R.isObjectLocked(o)) return null;
  if (types && !types.includes(o.type)) return null;
  return {
    i,
    o,
    p: clonePoint(p)
  }
}
export function v05CircleCommit(c, r, msg = 'complete') {
  r = Number(r);
  if (layerRecord(S.layers.current)?.locked) {
    CI.setError('Current layer is locked.');
    return false
  }
  if (!Number.isFinite(r) || !(r > V05.EPS)) {
    CI.setError('Circle radius must be a finite value greater than zero.');
    return false
  }
  return v05CommitEntities([{
    type: 'circle',
    c: clonePoint(c),
    r
  }], 'CIRCLE', msg)
}
export function v05CircleTTR() {
  const s = CI.session,
    a = s.circleTangents?.[0],
    b = s.circleTangents?.[1],
    r = Number(s.circleRadius);
  if (!a || !b || !Number.isFinite(r) || !(r > V05.EPS)) {
    CI.setError('Tan Tan Radius requires two supported tangent objects and a positive radius.');
    return false
  }
  if (a.i === b.i) {
    CI.setError('Select two different tangent objects.');
    return false
  }
  const q = V05?.filletPair?.(a.o, b.o, a.p, b.p, r);
  if (!q?.ok || !q.c) {
    CI.setError(q?.error || 'Selected tangent objects do not define a circle for this radius.');
    return false
  }
  return v05CircleCommit(q.c, r, 'Tan-Tan-Radius')
}
export function v05CirclePoint(p) {
  const s = CI.session,
    st = s.stage;
  if (st === 'CIRCLE_CENTER') {
    s.circleCenter = clonePoint(p);
    setStage('CIRCLE_RADIUS');
    return true
  }
  if (st === 'CIRCLE_RADIUS') return v05CircleCommit(s.circleCenter, dist(s.circleCenter, p), 'Center-Radius');
  if (st === 'CIRCLE_DIAMETER') return v05CircleCommit(s.circleCenter, dist(s.circleCenter, p) / 2, 'Center-Diameter');
  if (st === 'CIRCLE_2P1') {
    s.circleP1 = clonePoint(p);
    setStage('CIRCLE_2P2');
    return true
  }
  if (st === 'CIRCLE_2P2') return v05CircleCommit({
    x: (s.circleP1.x + p.x) / 2,
    y: (s.circleP1.y + p.y) / 2
  }, dist(s.circleP1, p) / 2, '2P');
  if (st === 'CIRCLE_3P1') {
    s.circleP1 = clonePoint(p);
    setStage('CIRCLE_3P2');
    return true
  }
  if (st === 'CIRCLE_3P2') {
    s.circleP2 = clonePoint(p);
    setStage('CIRCLE_3P3');
    return true
  }
  if (st === 'CIRCLE_3P3') {
    const q = V05.circumcircle(s.circleP1, s.circleP2, p);
    if (!q) {
      CI.setError('Three points are collinear or invalid.');
      return false
    }
    return v05CircleCommit(q.c, q.r, '3P')
  }
  if (st === 'CIRCLE_TTR1' || st === 'CIRCLE_TTR2') {
    const h = v05Pick(p, ['line', 'arc', 'circle']);
    if (!h) {
      CI.setError('Select a supported LINE, ARC, or CIRCLE tangent object.');
      return false
    }
    if (s.circleTangents.some(x => x.i === h.i)) {
      CI.setError('Select a different tangent object.');
      return false
    }
    s.circleTangents.push(h);
    if (st === 'CIRCLE_TTR1') setStage('CIRCLE_TTR2');
    else setStage('CIRCLE_TTR_RADIUS');
    return true
  }
  if (st.startsWith('CIRCLE_TTT')) {
    const h = v05Pick(p, ['line']);
    if (!h) {
      CI.setError('Tan-Tan-Tan currently supports LINE objects only in the bounded analytic scope.');
      return false
    }
    if (s.circleTangents.some(x => x.i === h.i)) {
      CI.setError('Select a different tangent object.');
      return false
    }
    s.circleTangents.push(h);
    if (s.circleTangents.length < 3) {
      setStage('CIRCLE_TTT' + (s.circleTangents.length + 1));
      return true
    }
    const q = V05.circleThrough3Lines(s.circleTangents.map(x => x.o), s.circleTangents.map(x => x.p));
    if (!q) {
      CI.setError('Selected lines do not form a valid tangent triangle.');
      return false
    }
    return v05CommitEntities([q], 'CIRCLE', 'Tan-Tan-Tan')
  }
  return false
}
export function v05ArcCommit(o, msg) {
  if (layerRecord(S.layers.current)?.locked) {
    CI.setError('Current layer is locked.');
    return false
  }
  if (!o) {
    CI.setError('Arc construction is geometrically invalid.');
    return false
  }
  return v05CommitEntities([o], 'ARC', msg || 'complete')
}
export function v05ArcPoint(p) {
  const s = CI.session,
    st = s.stage;
  if (st === 'ARC_START') {
    s.arcStart = clonePoint(p);
    S.v31LastPoint = clonePoint(p);
    setStage('ARC_SECOND');
    return true
  }
  if (st === 'ARC_SECOND') {
    if (dist(s.arcStart, p) <= V05.EPS) {
      CI.setError('Second point must differ from start.');
      return false
    }
    s.arcSecond = clonePoint(p);
    S.v31LastPoint = clonePoint(p);
    setStage('ARC_END_3P');
    return true
  }
  if (st === 'ARC_END_3P') {
    if (dist(s.arcSecond, p) <= V05.EPS) {
      CI.setError('End point must differ from second point.');
      return false
    }
    S.v31LastPoint = clonePoint(p);
    return v05ArcCommit(V05.arcFrom3Points(s.arcStart, s.arcSecond, p), '3P')
  }
  if (st === 'ARC_CENTER0') {
    s.arcCenter = clonePoint(p);
    S.v31LastPoint = clonePoint(p);
    setStage('ARC_CENTER_START');
    return true
  }
  if (st === 'ARC_CENTER_START') {
    if (dist(s.arcCenter, p) <= V05.EPS) {
      CI.setError('Start point must differ from center.');
      return false
    }
    s.arcStart = clonePoint(p);
    S.v31LastPoint = clonePoint(p);
    setStage('ARC_CENTER_END');
    return true
  }
  if (st === 'ARC_CENTER_AFTER_START') {
    if (dist(s.arcStart, p) <= V05.EPS) {
      CI.setError('Center must differ from start.');
      return false
    }
    s.arcCenter = clonePoint(p);
    S.v31LastPoint = clonePoint(p);
    setStage('ARC_CENTER_END');
    return true
  }
  if (st === 'ARC_CENTER_END') {
    S.v31LastPoint = clonePoint(p);
    return v05ArcCommit(V05.arcFromStartCenterEnd(s.arcStart, s.arcCenter, p), 'Start-Center-End')
  }
  if (st === 'ARC_END_POINT') {
    if (dist(s.arcStart, p) <= V05.EPS) {
      CI.setError('End point must differ from start.');
      return false
    }
    s.arcEnd = clonePoint(p);
    S.v31LastPoint = clonePoint(p);
    setStage('ARC_END_METHOD');
    return true
  }
  if (st === 'ARC_CONTINUE_END') {
    if (dist(s.arcStart, p) <= V05.EPS) {
      CI.setError('Arc endpoint must differ from tangent start.');
      return false
    }
    const t = s.arcContinueTangent,
      dir = t ? Math.atan2(t.y, t.x) * 180 / Math.PI : NaN;
    S.v31LastPoint = clonePoint(p);
    return v05ArcCommit(Number.isFinite(dir) ? V05.arcFromStartEndDirection(s.arcStart, p, dir) : null, 'Tangent-Continue')
  }
  return false
}
export function v05PointCommit(p) {
  const s = CI.session;
  if (!s || s.command !== 'POINT' || !p) return false;
  if (layerRecord(S.layers.current)?.locked) {
    CI.setError('Current layer is locked.');
    return false
  }
  const paper = CI.v05PaperCommandContext(),
    arr = paper && typeof currentLayoutObjects === 'function' ? currentLayoutObjects() : S.objects;
  historyPrepare('POINT');
  let index = -1;
  if (paper) {
    if (typeof R.layoutPushObject !== 'function') {
      S.historyPending = null;
      CI.setError('Layout point placement is unavailable.');
      return false
    }
    index = R.layoutPushObject(v05Styled({
      type: 'point',
      p: clonePoint(p)
    }))
  } else {
    arr.push(v05Styled({
      type: 'point',
      p: clonePoint(p)
    }));
    if (typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(arr);
    index = arr.length - 1;
    S.selected.clear();
    S.selected.add(index);
    R.draw()
  }
  if (typeof G.v300EnsureStableIds === 'function') G.v300EnsureStableIds(arr);
  R.historyCommit();
  S.lastCreatedIndex = index;
  S.v31LastPoint = clonePoint(p);
  return CI.finish('complete')
}
export function v05EllipseBaseReady() {
  const s = CI.session;
  if (layerRecord(S.layers.current)?.locked) {
    CI.setError('Current layer is locked.');
    return false
  }
  if (s.command === 'ELLIPSEARC') setStage('EARC_START');
  else return v05CommitEntities([{
    type: 'ellipse',
    c: s.ellipseCenter,
    rx: s.ellipseRx,
    ry: s.ellipseRy,
    rotation: s.ellipseRotation
  }], 'ELLIPSE', 'complete');
  return true
}
export function v05EllipseAngleToParam(s, angle) {
  const a = Math.abs(Number(s?.ellipseRx) || 0),
    b = Math.abs(Number(s?.ellipseRy) || 0),
    x = Number(angle) || 0;
  if (!(a > V05.EPS && b > V05.EPS)) return NaN;
  return Math.atan2(a * Math.sin(x), b * Math.cos(x))
}
export function v05EllipseSetOtherDistance(d) {
  const s = CI.session;
  d = Math.abs(Number(d) || 0);
  if (!(d > V05.EPS)) {
    CI.setError('Other-axis distance must be greater than zero.');
    return false
  }
  s.ellipseRy = d;
  return v05EllipseBaseReady()
}
export function v05EllipsePointInput(p) {
  const s = CI.session,
    st = s.stage;
  if (st === 'ELLIPSE_AXIS1') {
    s.ellipseAxis1 = clonePoint(p);
    setStage('ELLIPSE_AXIS2');
    return true
  }
  if (st === 'ELLIPSE_AXIS2') {
    if (dist(s.ellipseAxis1, p) <= V05.EPS) {
      CI.setError('Axis endpoints must differ.');
      return false
    }
    s.ellipseAxis2 = clonePoint(p);
    s.ellipseCenter = {
      x: (s.ellipseAxis1.x + p.x) / 2,
      y: (s.ellipseAxis1.y + p.y) / 2
    };
    s.ellipseRx = dist(s.ellipseAxis1, p) / 2;
    s.ellipseRotation = Math.atan2(p.y - s.ellipseAxis1.y, p.x - s.ellipseAxis1.x);
    setStage('ELLIPSE_OTHER');
    return true
  }
  if (st === 'ELLIPSE_CENTER') {
    s.ellipseCenter = clonePoint(p);
    setStage('ELLIPSE_CENTER_AXIS');
    return true
  }
  if (st === 'ELLIPSE_CENTER_AXIS') {
    const r = dist(s.ellipseCenter, p);
    if (!(r > V05.EPS)) {
      CI.setError('Axis endpoint must differ from center.');
      return false
    }
    s.ellipseRx = r;
    s.ellipseRotation = Math.atan2(p.y - s.ellipseCenter.y, p.x - s.ellipseCenter.x);
    setStage('ELLIPSE_OTHER');
    return true
  }
  if (st === 'ELLIPSE_OTHER') return v05EllipseSetOtherDistance(dist(s.ellipseCenter, p));
  if (st === 'ELLIPSE_ROTATION' && (s.command === 'ELLIPSE' || s.command === 'ELLIPSEARC')) {
    const q = V05.rot?.(p, s.ellipseCenter, -(Number(s.ellipseRotation) || 0)) || p,
      dx = q.x - s.ellipseCenter.x,
      dy = q.y - s.ellipseCenter.y;
    if (Math.hypot(dx, dy) <= V05.EPS) {
      CI.setError('Rotation point must differ from ellipse center.');
      return false
    }
    const a = Math.atan2(Math.abs(dy), Math.abs(dx)),
      deg = a * 180 / Math.PI;
    if (deg >= 89.4) {
      CI.setError('Ellipse rotation must be less than 89.4 degrees from the first axis.');
      return false
    }
    s.ellipseRy = Math.abs(s.ellipseRx * Math.cos(a));
    if (!(s.ellipseRy > V05.EPS)) {
      CI.setError('Ellipse rotation produces degenerate geometry.');
      return false
    }
    return v05EllipseBaseReady()
  }
  if (st === 'EARC_START') {
    const base = {
      type: 'ellipsearc',
      c: s.ellipseCenter,
      rx: s.ellipseRx,
      ry: s.ellipseRy,
      rotation: s.ellipseRotation
    };
    s.earcStart = V05.ellipseParam(base, p);
    setStage('EARC_END');
    return true
  }
  if (st === 'EARC_END') {
    const base = {
      type: 'ellipsearc',
      c: s.ellipseCenter,
      rx: s.ellipseRx,
      ry: s.ellipseRy,
      rotation: s.ellipseRotation,
      start: s.earcStart,
      end: 0,
      ccw: true
    };
    base.end = V05.ellipseParam(base, p);
    if (Math.abs(V05.norm(base.end - base.start)) < 1e-6) {
      CI.setError('Elliptical arc start and end parameters must differ.');
      return false
    }
    return v05CommitEntities([base], 'ELLIPSEARC', 'complete')
  }
  return false
}
export function v05SplineSync() {
  const s = CI.session,
    key = s.splineMethod === 'CV' ? 'controlPoints' : 'fitPoints',
    a = s.splinePoints.map(clonePoint),
    o = {
      type: 'spline',
      splineMethod: s.splineMethod,
      degree: Math.min(3, Math.max(1, a.length - 1)),
      closed: !!s.splineClosed
    };
  o[key] = a;
  o.pts = V05.sample(o, 160);
  S.temp = a.length >= 2 ? v05Styled(o) : null;
  R.requestCadDrawFrame?.('spline-v05-preview')
}
export function v05SplinePoint(p) {
  const s = CI.session;
  if (!s.splinePoints.length || dist(s.splinePoints.at(-1), p) > V05.EPS) s.splinePoints.push(clonePoint(p));
  v05SplineSync();
  setStage('SPLINE_NEXT');
  CI.render();
  return true
}
export function v05SplineFinish(close = false) {
  const s = CI.session,
    min = s.splineMethod === 'CV' ? 2 : 2;
  if (s.splinePoints.length < min) {
    CI.setError('Spline requires at least two points.');
    return false
  }
  s.splineClosed = !!close;
  const key = s.splineMethod === 'CV' ? 'controlPoints' : 'fitPoints',
    o = {
      type: 'spline',
      splineMethod: s.splineMethod,
      degree: Math.min(3, Math.max(1, s.splinePoints.length - 1)),
      closed: !!close
    };
  o[key] = s.splinePoints.map(clonePoint);
  o.pts = V05.sample(o, 192);
  S.temp = null;
  return v05CommitEntities([o], 'SPLINE', `${s.splineMethod} ${close?'closed':'complete'}`)
}
export function v05XlineUcsAxis(axis = 'X') {
  const fallback = axis === 'Y' ? {
    x: 0,
    y: 1
  } : {
    x: 1,
    y: 0
  };
  if (typeof G.navUcsToWorld !== 'function') return fallback;
  const a = G.navUcsToWorld({
      x: 0,
      y: 0
    }),
    b = G.navUcsToWorld(axis === 'Y' ? {
      x: 0,
      y: 1
    } : {
      x: 1,
      y: 0
    }),
    u = V05.unit(V05.sub(b, a));
  return u || fallback
}
export function v05XlineAngleDirection(s = CI.session) {
  const u = v05XlineUcsAxis('X'),
    base = Number.isFinite(s?.xlineReferenceAngle) ? s.xlineReferenceAngle : Math.atan2(u.y, u.x),
    a = base + (Number(s?.xlineAngle) || 0) * Math.PI / 180;
  return {
    x: Math.cos(a),
    y: Math.sin(a)
  }
}

function v05XlineCommit(a, b, msg, stay = false, nextStage = null) {
  if (dist(a, b) <= V05.EPS) {
    CI.setError('XLINE direction is undefined.');
    return false
  }
  const item = {
    type: 'xline',
    a: clonePoint(a),
    b: clonePoint(b)
  };
  if (!stay) return v05CommitEntities([item], 'XLINE', msg || 'complete');
  historyPrepare('XLINE');
  const start = S.objects.length;
  S.objects.push(v05Styled(item));
  G.v300EnsureStableIds(S.objects);
  R.historyCommit();
  S.selected.clear();
  S.selected.add(start);
  S.lastCreatedIndex = start;
  S.v31LastPoint = clonePoint(b);
  S.temp = null;
  record('response', `XLINE: ${msg||'created'}`);
  if (nextStage) setStage(nextStage);
  else CI.render();
  return true
}
export function v05XlinePoint(p) {
  const s = CI.session,
    st = s.stage;
  if (st === 'XLINE_FIRST') {
    s.xlineP1 = clonePoint(p);
    setStage('XLINE_SECOND');
    return true
  }
  if (st === 'XLINE_SECOND') return v05XlineCommit(s.xlineP1, p, 'Two-point', true, 'XLINE_SECOND');
  if (st === 'XLINE_HOR') {
    const u = v05XlineUcsAxis('X');
    return v05XlineCommit(p, V05.add(p, u), 'Horizontal', true, 'XLINE_HOR')
  }
  if (st === 'XLINE_VER') {
    const u = v05XlineUcsAxis('Y');
    return v05XlineCommit(p, V05.add(p, u), 'Vertical', true, 'XLINE_VER')
  }
  if (st === 'XLINE_ANG_POINT') {
    const u = v05XlineAngleDirection(s);
    return v05XlineCommit(p, V05.add(p, u), 'Angle', true, 'XLINE_ANG_POINT')
  }
  if (st === 'XLINE_ANGLE_REF_SELECT') {
    const h = v05Pick(p, ['line', 'xline']);
    if (!h) {
      CI.setError('Select a LINE or XLINE reference.');
      return false
    }
    s.xlineReferenceAngle = Math.atan2(h.o.b.y - h.o.a.y, h.o.b.x - h.o.a.x);
    setStage('XLINE_ANGLE_REF_DELTA');
    return true
  }
  if (st === 'XLINE_BISECT_VERTEX') {
    s.xlineVertex = clonePoint(p);
    setStage('XLINE_BISECT_START');
    return true
  }
  if (st === 'XLINE_BISECT_START') {
    if (dist(s.xlineVertex, p) <= V05.EPS) {
      CI.setError('Angle start point must differ from vertex.');
      return false
    }
    s.xlineBisectStart = clonePoint(p);
    setStage('XLINE_BISECT_END');
    return true
  }
  if (st === 'XLINE_BISECT_END') {
    const u = V05.unit(V05.sub(s.xlineBisectStart, s.xlineVertex)),
      v = V05.unit(V05.sub(p, s.xlineVertex));
    if (!u || !v) {
      CI.setError('Invalid angle bisector points.');
      return false
    }
    let w = V05.unit(V05.add(u, v));
    if (!w) w = {
      x: -u.y,
      y: u.x
    };
    return v05XlineCommit(s.xlineVertex, V05.add(s.xlineVertex, w), 'Bisect')
  }
  if (st === 'XLINE_OFFSET_SELECT') {
    const h = v05Pick(p, ['line', 'xline']);
    if (!h) {
      CI.setError('Select a LINE or XLINE to offset.');
      return false
    }
    s.xlineSource = h;
    setStage('XLINE_OFFSET_SIDE');
    return true
  }
  if (st === 'XLINE_OFFSET_SIDE') {
    const o = s.xlineSource?.o,
      u = o && V05.unit(V05.sub(o.b, o.a));
    if (!o || !u) {
      CI.setError('XLINE offset source is unavailable.');
      return false
    }
    const signed = V05.cross(u, V05.sub(p, o.a));
    if (s.xlineThrough && Math.abs(signed) <= V05.EPS) {
      CI.setError('Through point must not lie on the source XLINE.');
      return false
    }
    const sg = Math.sign(signed) || 1,
      d = s.xlineThrough ? Math.abs(signed) : s.xlineOffsetDistance,
      q = V05.lineOffset(o, d * sg);
    if (!q) {
      CI.setError('XLINE offset failed.');
      return false
    }
    s.xlineSource = null;
    return v05XlineCommit(q.a, q.b, s.xlineThrough ? 'Offset Through' : 'Offset', true, 'XLINE_OFFSET_SELECT')
  }
  return false
}
export function v05LocalToWorld(a, rot, p) {
  const c = Math.cos(rot),
    s = Math.sin(rot);
  return {
    x: a.x + p.x * c - p.y * s,
    y: a.y + p.x * s + p.y * c
  }
}
export function v05RectObject(a, b, rot = 0, opts = {}) {
  const br = V05.rot(b, a, -rot),
    w = br.x - a.x,
    h = br.y - a.y;
  if (Math.abs(w) <= V05.EPS || Math.abs(h) <= V05.EPS) return null;
  const sx = Math.sign(w),
    sy = Math.sign(h),
    W = Math.abs(w),
    H = Math.abs(h),
    tf = p => v05LocalToWorld(a, rot, {
      x: p.x * sx,
      y: p.y * sy
    });
  const style = {
    type: 'pline',
    closed: true,
    polyWidth: Math.max(0, Number(opts.width) || 0)
  };
  const r = Math.min(Math.max(0, Number(opts.fillet) || 0), W / 2 - V05.EPS, H / 2 - V05.EPS),
    d1 = Math.min(Math.max(0, Number(opts.chamfer1) || 0), W / 2 - V05.EPS),
    d2 = Math.min(Math.max(0, Number(opts.chamfer2) || 0), H / 2 - V05.EPS);
  if (r > V05.EPS) {
    const defs = [
        [
          [0, r],
          [0, 0],
          [r, 0]
        ],
        [
          [W - r, 0],
          [W, 0],
          [W, r]
        ],
        [
          [W, H - r],
          [W, H],
          [W - r, H]
        ],
        [
          [r, H],
          [0, H],
          [0, H - r]
        ]
      ],
      segs = [];
    for (let i = 0; i < 4; i++) {
      const [pa, corner, pb] = defs[i], A = tf({
        x: pa[0],
        y: pa[1]
      }), C = tf({
        x: corner[0],
        y: corner[1]
      }), B = tf({
        x: pb[0],
        y: pb[1]
      }), center = tf({
        x: (corner[0] === 0 ? r : W - r),
        y: (corner[1] === 0 ? r : H - r)
      }), va = Math.atan2(A.y - center.y, A.x - center.x), vb = Math.atan2(B.y - center.y, B.x - center.x), delta = ((vb - va + Math.PI * 3) % (Math.PI * 2)) - Math.PI, mang = va + delta / 2, M = {
        x: center.x + r * Math.cos(mang),
        y: center.y + r * Math.sin(mang)
      };
      segs.push({
        kind: 'ARC',
        type: 'arc',
        a: A,
        m: M,
        b: B
      });
      const next = defs[(i + 1) % 4][0],
        N = tf({
          x: next[0],
          y: next[1]
        });
      segs.push({
        kind: 'LINE',
        type: 'line',
        a: B,
        b: N
      })
    }
    style.plineSegments = segs;
    style.hasArcSegments = true;
    style.pts = V05.sample(style, 128);
    return style
  }
  let pts;
  if (d1 > V05.EPS || d2 > V05.EPS) pts = [
    [0, d2],
    [d1, 0],
    [W - d1, 0],
    [W, d2],
    [W, H - d2],
    [W - d1, H],
    [d1, H],
    [0, H - d2]
  ].map(([x, y]) => tf({
    x,
    y
  }));
  else pts = [
    [0, 0],
    [W, 0],
    [W, H],
    [0, H]
  ].map(([x, y]) => tf({
    x,
    y
  }));
  style.pts = pts;
  return style
}
export function v05RectCommit(b, msg = 'complete') {
  const s = CI.session,
    currentLayer = layerRecord(S.layers.current);
  if (currentLayer?.locked) {
    CI.setError('Current layer is locked.');
    return false
  }
  const o = v05RectObject(s.rectFirst, b, s.rectRotation, {
    width: s.rectWidth,
    chamfer1: s.rectChamfer1,
    chamfer2: s.rectChamfer2,
    fillet: s.rectFillet
  });
  if (!o) {
    CI.setError('Rectangle dimensions must be non-zero.');
    return false
  }
  return v05CommitEntities([o], 'RECTANG', msg)
}
export function v05RectAreaDimensions(area, fixed, byWidth, s = CI.session) {
  area = Number(area);
  fixed = Number(fixed);
  if (!(area > V05.EPS) || !(fixed > V05.EPS)) return null;
  const enclosed = (L, W) => {
    if (!(L > V05.EPS) || !(W > V05.EPS)) return 0;
    const r = Math.min(Math.max(0, Number(s?.rectFillet) || 0), L / 2 - V05.EPS, W / 2 - V05.EPS);
    if (r > V05.EPS) return L * W - (4 - Math.PI) * r * r;
    const d1 = Math.min(Math.max(0, Number(s?.rectChamfer1) || 0), L / 2 - V05.EPS),
      d2 = Math.min(Math.max(0, Number(s?.rectChamfer2) || 0), W / 2 - V05.EPS);
    return L * W - 2 * d1 * d2
  };
  const measure = u => byWidth ? enclosed(u, fixed) : enclosed(fixed, u);
  let lo = V05.EPS * 2,
    hi = Math.max(1, fixed, area / fixed);
  for (let i = 0; i < 80 && measure(hi) < area; i++) hi *= 2;
  if (!(measure(hi) >= area)) return null;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (measure(mid) < area) lo = mid;
    else hi = mid
  }
  return byWidth ? {
    L: hi,
    W: fixed
  } : {
    L: fixed,
    W: hi
  }
}
export function v05RectPoint(p) {
  const s = CI.session,
    st = s.stage;
  if (st === 'RECT_FIRST') {
    s.rectFirst = clonePoint(p);
    setStage('RECT_SECOND');
    return true
  }
  if (st === 'RECT_SECOND') return v05RectCommit(p, 'Corner');
  return false
}
export function offsetStateGapType() {
  return typeof G.v313State !== 'undefined' && G.v313State ? Math.max(0, Math.min(2, Number(G.v313State.offsetGapType) || 0)) : 0
}
export function offsetStateLayer() {
  return typeof G.v313State !== 'undefined' && G.v313State && String(G.v313State.offsetLayer || 'SOURCE').toUpperCase() === 'CURRENT' ? 'CURRENT' : 'SOURCE'
}
export function offsetSetLayer(v) {
  const q = String(v || 'SOURCE').toUpperCase() === 'CURRENT' ? 'CURRENT' : 'SOURCE';
  if (typeof G.v313State !== 'undefined' && G.v313State) G.v313State.offsetLayer = q;
  if (CI.session?.command === 'OFFSET') CI.session.offsetLayerMode = q;
  return q
}
export function offsetSetErase(v) {
  const q = !!v;
  if (typeof G.v313State !== 'undefined' && G.v313State) G.v313State.offsetErase = q;
  if (CI.session?.command === 'OFFSET') CI.session.offsetErase = q;
  return q
}

function offsetBaseSolve(o, p, distance = null) {
  const s = CI.session;
  if (!s || s.command !== 'OFFSET') return {
    ok: false,
    error: 'OFFSET session is not active.'
  };
  return V05.offsetCurve(o, {
    distance: distance === null ? s.offsetDistance : distance,
    through: s.offsetThrough,
    sidePoint: p,
    gapType: s.offsetGapType,
    samples: 128
  })
}

function v05OffsetSolveResult(o, p) {
  const s = CI.session,
    base = offsetBaseSolve(o, p);
  if (!base?.ok || !s?.offsetMultiple || s.offsetThrough) return base;
  const sign = Math.sign(Number(base.signedDistance) || 0);
  if (!sign) return base;
  const key = sign > 0 ? 'positive' : 'negative',
    count = Math.max(0, Number(s.offsetMultipleCounts?.[key]) || 0),
    effective = s.offsetDistance * (count + 1);
  if (count === 0) {
    base.multipleSign = key;
    base.effectiveDistance = effective;
    return base
  }
  const r = offsetBaseSolve(o, p, effective);
  if (r?.ok) {
    r.multipleSign = key;
    r.effectiveDistance = effective;
    r.canonicalSource = true
  }
  return r
}
export function v05OffsetSolve(o, p) {
  const r = v05OffsetSolveResult(o, p);
  if (CI.session) CI.session.offsetLastSolve = r;
  return r?.ok ? r.geometry : null
}

function offsetSourceIndex(s) {
  if (!s?.offsetSourceId) return -1;
  return S.objects.findIndex(o => o?.entityId === s.offsetSourceId)
}

function offsetSourceObject(s) {
  const i = offsetSourceIndex(s);
  return i >= 0 ? S.objects[i] : (s?.offsetSourceSnapshot ? cloneObj(s.offsetSourceSnapshot) : null)
}

function offsetSelectSource(p) {
  const s = CI.session,
    i = hit(p),
    o = S.objects[i];
  if (i < 0 || !o || R.isObjectLocked(o)) {
    CI.setError('Select an editable OFFSET source object.');
    return false
  }
  const t = String(o.type || '').toLowerCase();
  if (t === 'array') {
    CI.setError('Associative ARRAY objects are not OFFSET targets; EXPLODE first if independent members are required.');
    return false
  }
  if (t === 'spline') {
    CI.setError('SPLINE OFFSET is DEFERRED in the current shared-geometry scope.');
    return false
  }
  if (t === 'pline' && (!V05.isLinearPolyline?.(o) || o.hasArcSegments)) {
    CI.setError('Only linear 2D POLYLINE OFFSET is supported in the current scope.');
    return false
  }
  if (!['line', 'xline', 'circle', 'arc', 'pline', 'ellipse', 'ellipsearc'].includes(t)) {
    CI.setError('Supported OFFSET sources: LINE, XLINE, CIRCLE, ARC, linear PLINE, ELLIPSE, ELLIPSEARC.');
    return false
  }
  G.v300EnsureStableIds(S.objects);
  s.offsetSourceId = o.entityId;
  s.offsetSourceSnapshot = cloneObj(o);
  s.offsetSource = {
    i,
    o,
    p: clonePoint(p)
  };
  s.offsetMultipleCounts = {
    positive: 0,
    negative: 0
  };
  S.selected = new Set([i]);
  setStage('OFFSET_SIDE');
  return true
}

function offsetCommitAt(p) {
  const s = CI.session,
    idx = offsetSourceIndex(s),
    source = offsetSourceObject(s);
  if (!source) {
    CI.setError('OFFSET source is no longer available.');
    return false
  }
  const r = v05OffsetSolveResult(source, p);
  s.offsetLastSolve = r;
  if (!r?.ok) {
    CI.setError(r?.error || 'Offset is invalid or unsupported for this geometry.');
    return false
  }
  let q = v05Styled(r.geometry, source);
  delete q.entityId;
  if (s.offsetLayerMode === 'CURRENT') q.layer = S.layers.current;
  else q.layer = source.layer || q.layer || S.layers.current;
  historyPrepare('OFFSET');
  const previousSourceId = s.offsetSourceId;
  if (s.offsetErase && idx >= 0) S.objects.splice(idx, 1);
  S.objects.push(q);
  G.v300EnsureStableIds(S.objects);
  const newIndex = S.objects.length - 1,
    newId = S.objects[newIndex].entityId;
  R.historyCommit();
  s.offsetChanged++;
  s.offsetRedoAvailable = 0;
  if (r.multipleSign && s.offsetMultipleCounts) s.offsetMultipleCounts[r.multipleSign] = (s.offsetMultipleCounts[r.multipleSign] || 0) + 1;
  s.offsetUndoMeta.push({
    sourceId: previousSourceId,
    multipleSign: r.multipleSign || null,
    newId
  });
  S.selected = new Set([newIndex]);
  S.lastCreatedIndex = newIndex;
  record('response', `OFFSET ${r.method||'geometry'} · ${s.offsetThrough?'Through':fmtNum(Math.abs(Number(r.signedDistance)||s.offsetDistance))} · ${s.offsetLayerMode}${r.approximate?' · APPROXIMATED_OFFSET':''}${s.offsetMultiple?' · canonical source':''}`);
  if (s.offsetMultiple) {
    setStage('OFFSET_SIDE')
  } else {
    s.offsetSourceId = null;
    s.offsetSource = null;
    s.offsetSourceSnapshot = null;
    setStage('OFFSET_SELECT')
  }
  CI.render();
  return true
}
export function offsetUndo() {
  const s = CI.session;
  if (!s || s.offsetChanged <= 0 || S.undoStack.length <= s.offsetHistoryFloor) {
    CI.setError('Nothing to undo in this OFFSET command.');
    return false
  }
  const meta = s.offsetUndoMeta.pop() || {};
  R.cadUndo();
  s.offsetChanged--;
  s.offsetRedoAvailable++;
  if (meta.multipleSign && s.offsetMultipleCounts) s.offsetMultipleCounts[meta.multipleSign] = Math.max(0, (s.offsetMultipleCounts[meta.multipleSign] || 0) - 1);
  G.v300EnsureStableIds(S.objects);
  if (s.offsetMultiple && s.offsetSourceId) {
    const live = offsetSourceIndex(s);
    s.offsetSource = {
      i: live,
      o: live >= 0 ? S.objects[live] : cloneObj(s.offsetSourceSnapshot),
      p: null
    };
    setStage('OFFSET_SIDE')
  } else {
    setStage('OFFSET_SELECT');
    s.offsetSourceId = null;
    s.offsetSource = null;
    s.offsetSourceSnapshot = null
  }
  S.selected.clear();
  if (s.offsetMultiple && s.offsetSourceId) {
    const i = offsetSourceIndex(s);
    if (i >= 0) S.selected.add(i)
  }
  record('response', 'OFFSET: Undo');
  CI.render();
  return true
}
export function v05OffsetPoint(p) {
  const s = CI.session;
  if (s.stage === 'OFFSET_SELECT') return offsetSelectSource(p);
  if (s.stage === 'OFFSET_SIDE') return offsetCommitAt(p);
  return false
}

function v05JoinSelectionOptions(s) {
  const a = selectionOptions();
  if (s?.joinSourceId) {
    const q = S.objects.find(o => o?.entityId === s.joinSourceId);
    if (q?.type === 'arc' || q?.type === 'ellipsearc') a.push(option('Close', 'C', ['CL'], true, 'join-close'))
  }
  return a
}
CI.v05JoinSelectionOptions = v05JoinSelectionOptions;

function v05JoinSourceAllowed(o) {
  return !!o && !o.closed && ['line', 'arc', 'pline', 'ellipsearc', 'spline'].includes(o.type)
}

function v05JoinDeterministicAnchor(ids) {
  return ids.slice().sort((ia, ib) => {
    const a = String(S.objects[ia]?.entityId || ''),
      b = String(S.objects[ib]?.entityId || '');
    return a.localeCompare(b) || ia - ib
  })[0]
}

function v05JoinCommit(ids, src, result, message, anchorIndex = null) {
  if (!result) return false;
  historyPrepare('JOIN');
  const remove = new Set(ids),
    anchor = anchorIndex == null ? ids[0] : anchorIndex,
    anchorObj = S.objects[anchor],
    sourceId = anchorObj?.entityId;
  S.objects = S.objects.filter((o, i) => !remove.has(i));
  const q = v05Styled(result, anchorObj);
  if (sourceId) q.entityId = sourceId;
  S.objects.push(q);
  G.v300EnsureStableIds(S.objects);
  R.historyCommit();
  S.selected = new Set([S.objects.length - 1]);
  S.lastCreatedIndex = S.objects.length - 1;
  return CI.finish(message)
}

function v05JoinResolveSource(source, members, opt = {}) {
  if (source.type === 'line') return V05.joinLine(source, members, opt.tolerance);
  if (source.type === 'arc') return V05.joinArc(source, members, opt);
  if (source.type === 'ellipsearc') return V05.joinEllipseArc(source, members, opt);
  if (source.type === 'pline') return V05.joinPolyline(source, members, opt);
  if (source.type === 'spline') return {
    ok: false,
    code: 'SPLINE_DEFERRED',
    error: 'JOIN with SPLINE source is DEFERRED until canonical spline concatenation is proven.'
  };
  return {
    ok: false,
    code: 'UNSUPPORTED_SOURCE',
    error: 'JOIN source must be LINE, ARC, open PLINE, ELLIPSEARC, or deferred SPLINE.'
  }
}
export function v05JoinEndSelection() {
  const ids = [...S.selected].filter(i => S.objects[i] && !R.isObjectLocked(S.objects[i]));
  if (!CI.session.joinSourceId) {
    if (!ids.length) {
      CI.setError('Select a source object or multiple objects to join.');
      return false
    }
    if (ids.length === 1) {
      const i = ids[0],
        o = S.objects[i];
      if (!v05JoinSourceAllowed(o)) {
        CI.setError('Closed objects, RAY, XLINE, and unsupported families cannot be JOIN sources.');
        return false
      }
      G.v300EnsureStableIds(S.objects);
      CI.session.joinSourceId = o.entityId;
      CI.session.joinSourceSnapshot = cloneObj(o);
      CI.session.joinWorkflow = 'SOURCE';
      S.selected.clear();
      CI.session.selectionOp = 'ADD';
      setStage('SELECT');
      return true
    }
    const anchor = v05JoinDeterministicAnchor(ids),
      src = ids.map(i => S.objects[i]),
      r = V05.joinMultiple(src, {
        tolerance: Math.max(V05.EPS * 10, 1e-6)
      });
    if (!r.ok) {
      CI.setError(r.error);
      return false
    }
    CI.session.joinWorkflow = 'MULTIPLE';
    return v05JoinCommit(ids, src, r.object, `${r.family||'objects'} joined`, anchor)
  }
  const sourceIndex = S.objects.findIndex(o => o?.entityId === CI.session.joinSourceId);
  if (sourceIndex < 0) {
    CI.setError('JOIN source object is no longer available.');
    return false
  }
  const memberIds = ids.filter(i => i !== sourceIndex);
  if (!memberIds.length) {
    CI.setError('Select at least one object to join to the source.');
    return false
  }
  const source = S.objects[sourceIndex],
    members = memberIds.map(i => S.objects[i]),
    r = v05JoinResolveSource(source, members, {
      tolerance: Math.max(V05.EPS * 10, 1e-6)
    });
  if (!r.ok) {
    CI.setError(r.error);
    return false
  }
  return v05JoinCommit([sourceIndex, ...memberIds], [source, ...members], r.object, `${r.family||'objects'} joined`, sourceIndex)
}
export function v05JoinCloseSource() {
  if (!CI.session?.joinSourceId) {
    CI.setError('Select a source ARC or ELLIPSEARC first.');
    return false
  }
  const sourceIndex = S.objects.findIndex(o => o?.entityId === CI.session.joinSourceId),
    source = S.objects[sourceIndex];
  if (sourceIndex < 0 || !['arc', 'ellipsearc'].includes(source?.type)) {
    CI.setError('Close is available only for an ARC or ELLIPSEARC source.');
    return false
  }
  const r = source.type === 'arc' ? V05.joinArc(source, [], {
    close: true
  }) : V05.joinEllipseArc(source, [], {
    close: true
  });
  if (!r.ok) {
    CI.setError(r.error);
    return false
  }
  return v05JoinCommit([sourceIndex], [source], r.object, source.type === 'arc' ? 'ARC closed to CIRCLE' : 'ELLIPSEARC closed to ELLIPSE', sourceIndex)
}
export function v05ExplodeParts(o) {
  const parts = [];
  if (!o) return {
    ok: false,
    error: 'Invalid EXPLODE source.'
  };
  if (o.type === 'array' && window.__iCAD_ARRAY_V01__) {
    parts.push(...icadArrayMaterialize(o))
  } else if (o.type === 'pline' || o.type === 'polygon') {
    if (Array.isArray(o.plineSegments) && o.plineSegments.length) {
      for (const seg of o.plineSegments) {
        const q = seg.kind === 'ARC' ? {
          type: 'arc',
          a: clonePoint(seg.a),
          m: clonePoint(seg.m),
          b: clonePoint(seg.b)
        } : {
          type: 'line',
          a: clonePoint(seg.a),
          b: clonePoint(seg.b)
        };
        parts.push(v05Styled(q, o))
      }
    } else {
      const pts = o.pts || [],
        n = pts.length;
      for (let i = 1; i < n; i++) parts.push(v05Styled({
        type: 'line',
        a: clonePoint(pts[i - 1]),
        b: clonePoint(pts[i])
      }, o));
      if ((o.closed || o.type === 'polygon') && n > 2 && dist(pts[0], pts.at(-1)) > V05.EPS) parts.push(v05Styled({
        type: 'line',
        a: clonePoint(pts.at(-1)),
        b: clonePoint(pts[0])
      }, o))
    }
  } else if (o.type === 'rect') {
    const a = o.a,
      b = o.b,
      pts = [a, {
        x: b.x,
        y: a.y
      }, b, {
        x: a.x,
        y: b.y
      }, a];
    for (let i = 1; i < pts.length; i++) parts.push(v05Styled({
      type: 'line',
      a: clonePoint(pts[i - 1]),
      b: clonePoint(pts[i])
    }, o))
  } else if (o.type === 'block') {
    try {
      const B = window.__iCAD_BLOCK_SERVICE_V01__,
        def = B?.get?.(o.name),
        sx = Number(o.scale ?? 1),
        sy = Number(o.scaleY ?? o.scale ?? 1);
      if (!def) return {
        ok: false,
        error: 'Block reference definition is unavailable; source remains unchanged.'
      };
      if (!Number.isFinite(sx) || !Number.isFinite(sy) || Math.abs(sx) < 1e-12 || Math.abs(sy) < 1e-12) return {
        ok: false,
        error: 'Block reference scale is invalid; source remains unchanged.'
      };
      if (Math.abs(Math.abs(sx) - Math.abs(sy)) > 1e-9 && !B?.nonUniformSafe?.(o.name)) return {
        ok: false,
        error: 'Non-uniform block EXPLODE is unsupported for this definition in the current 2D scope; source remains unchanged.'
      };
      const rows = B.explodeParts?.(o) || [];
      for (const q0 of rows) {
        const q = v05Styled(cloneObj(q0), q0);
        delete q.entityId;
        parts.push(q)
      }
    } catch (_) {
      return {
        ok: false,
        error: 'Block reference could not be exploded safely; source remains unchanged.'
      }
    }
  } else if (o.type === 'hatch') {
    return {
      ok: false,
      error: 'HATCH EXPLODE is DEFERRED: canonical pattern components are not represented as independent geometry.'
    }
  } else if (o.type === 'revcloud') {
    return {
      ok: false,
      error: 'REVCLOUD EXPLODE is DEFERRED until bulge-segment decomposition is exposed by the shared curve service.'
    }
  } else if (o.type === 'dimension') {
    return {
      ok: false,
      error: 'DIMENSION EXPLODE is outside the current Editing Geometry Modify Group scope.'
    }
  } else return {
    ok: false,
    error: `${String(o.type||'Object').toUpperCase()} is not an explodable composite in the current bounded scope.`
  };
  for (const q of parts) delete q.entityId;
  return parts.length ? {
    ok: true,
    parts
  } : {
    ok: false,
    error: 'Object has no explodable canonical children.'
  }
}
export function v05ExplodeSelected() {
  const ids = [...S.selected].filter(i => S.objects[i]).sort((a, b) => a - b);
  if (!ids.length) {
    CI.setError('Select at least one composite object to explode.');
    return false
  }
  const plans = new Map,
    skipped = [];
  for (const i of ids) {
    const o = S.objects[i];
    if (R.isObjectLocked(o)) {
      skipped.push({
        i,
        error: 'Object or layer is locked.'
      });
      continue
    }
    const r = v05ExplodeParts(o);
    if (!r.ok) {
      skipped.push({
        i,
        error: r.error
      });
      continue
    }
    plans.set(i, r.parts)
  }
  if (!plans.size) {
    CI.setError(skipped[0]?.error || 'No selected object can be exploded.');
    return false
  }
  historyPrepare('EXPLODE');
  const next = [],
    newSelected = [];
  for (let i = 0; i < S.objects.length; i++) {
    if (plans.has(i)) {
      for (const q of plans.get(i)) {
        newSelected.push(next.length);
        next.push(q)
      }
    } else next.push(S.objects[i])
  }
  S.objects = next;
  G.v300EnsureStableIds(S.objects);
  R.historyCommit();
  S.selected = new Set(newSelected);
  S.lastCreatedIndex = newSelected.length ? newSelected.at(-1) : S.lastCreatedIndex;
  return CI.finish(`complete · ${newSelected.length} object(s)${skipped.length?` · ${skipped.length} unchanged`:''}`)
}
export function v05ExplodePoint(p) {
  const h = v05Pick(p);
  if (!h) {
    CI.setError('Select object to explode.');
    return false
  }
  S.selected = new Set([h.i]);
  return v05ExplodeSelected()
}
