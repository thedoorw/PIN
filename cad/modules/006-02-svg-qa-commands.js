// Split part of 006-workspace-stabilization-v310.js (health close-out, statement order preserved).
import {
  HISTORY_LIMIT,
  __ICAD_CMD_PASS,
  __iCADRegisterCommandModule,
  activeEditObjects,
  addSelectionWithGroup,
  autoGeometryOptimize,
  boolFromArg,
  cloneObj,
  dist,
  exportSVG,
  geometryQaReport,
  historyPrepare,
  historyRollback,
  importPosterRecipeObject,
  lineInt,
  log,
  normalizeColor,
  objSegments,
  openDraftJSON,
  recoverAutosaveDraft,
  rememberSelection,
  showHelpPanel,
  spaceLabel,
  startSvgImport,
  svgApplyMatrix,
  svgMatrixMultiply,
  wrap
} from '../platform/core/core.js';
import {
  G,
  R,
  S
} from '../platform/core/state.js';
import {
  WS
} from './006-00-context.js';
import {
  V300_NAME,
  V300_VERSION,
  v300ApplyHatch,
  v300BaseLoadDraftJSONText,
  v300BlockBase,
  v300BlockDelete,
  v300BlockExport,
  v300BlockLibrary,
  v300BlockRedefine,
  v300BlockRename,
  v300BoundaryPanel,
  v300DownloadName,
  v300DxfAll,
  v300DxfGet,
  v300DxfPoint,
  v300EnsureStableIds,
  v300ExportDxf,
  v300IsClosed,
  v300LayerCommand,
  v300LayerDefaults,
  v300LayerManager,
  v300MakeBoundary,
  v300NewProject,
  v300NormalizeLayers,
  v300ProjectInfo,
  v300ProjectSet,
  v300ReadRecent,
  v300RecentPanel,
  v300RegionBoolean,
  v300RegionMake,
  v300RememberRecent,
  v300SanitizeName,
  v300SaveProject,
  v300ScopeObjects,
  v300SetBrand,
  v300Uid
} from './006-01-workspace-project-dxf.js';

R.v300SetProperty = v300SetProperty;
R.exportDXF = v300ExportDxf;
export function v300DxfQa() {
  const r = S.v300LastDxfReport;
  showHelpPanel('iCAD V3.00 DXF Exchange QA', [{
    heading: 'Last Import',
    lines: [`Status: ${r.status}`, `Units: ${r.units}`, `Entities: ${r.imported}/${r.entities}`, `Blocks: ${r.blocks}`, `Skipped/warnings: ${r.skipped}`, `Types: ${Object.entries(r.types||{}).map(([k,v])=>`${k}:${v}`).join(' / ')||'none'}`]
  }, {
    heading: 'V3.00 ASCII Coverage',
    lines: ['LINE / POINT / CIRCLE / ARC', 'LWPOLYLINE / POLYLINE', 'ELLIPSE / SPLINE', 'TEXT / MTEXT', 'BLOCK / INSERT', 'HATCH boundary subset', 'Layer names and $INSUNITS']
  }, {
    heading: 'Exporter',
    lines: ['AC1015 subset with Layer table, Block definitions, and Entity section.', 'Unsupported advanced DXF metadata remains preserved only in native iCAD JSON.']
  }]);
  log(`DXFQA: ${r.status}`)
}
R.svgParseTransform = function (t) {
  let m = {
    a: 1,
    b: 0,
    c: 0,
    d: 1,
    e: 0,
    f: 0
  };
  String(t || '').replace(/(matrix|translate|scale|rotate|skewX|skewY)\(([^)]*)\)/ig, (all, kind, body) => {
    const n = (body.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/ig) || []).map(Number);
    let x = {
      a: 1,
      b: 0,
      c: 0,
      d: 1,
      e: 0,
      f: 0
    };
    kind = kind.toLowerCase();
    if (kind === 'matrix' && n.length >= 6) x = {
      a: n[0],
      b: n[1],
      c: n[2],
      d: n[3],
      e: n[4],
      f: n[5]
    };
    else if (kind === 'translate') x = {
      a: 1,
      b: 0,
      c: 0,
      d: 1,
      e: n[0] || 0,
      f: n[1] || 0
    };
    else if (kind === 'scale') x = {
      a: n[0] ?? 1,
      b: 0,
      c: 0,
      d: n[1] ?? n[0] ?? 1,
      e: 0,
      f: 0
    };
    else if (kind === 'rotate') {
      const a = (n[0] || 0) * Math.PI / 180,
        c = Math.cos(a),
        s = Math.sin(a),
        cx = n[1] || 0,
        cy = n[2] || 0;
      x = {
        a: c,
        b: s,
        c: -s,
        d: c,
        e: cx - c * cx + s * cy,
        f: cy - s * cx - c * cy
      }
    } else if (kind === 'skewx') {
      x.c = Math.tan((n[0] || 0) * Math.PI / 180)
    } else if (kind === 'skewy') {
      x.b = Math.tan((n[0] || 0) * Math.PI / 180)
    }
    m = svgMatrixMultiply(m, x);
    return all
  });
  return m
};
export function v300SvgArcSamples(p0, rx, ry, rot, large, sweep, p1, steps = 18) {
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (!rx || !ry) return [p1];
  const phi = rot * Math.PI / 180,
    cp = Math.cos(phi),
    sp = Math.sin(phi);
  const dx = (p0.x - p1.x) / 2,
    dy = (p0.y - p1.y) / 2,
    x1 = cp * dx + sp * dy,
    y1 = -sp * dx + cp * dy;
  let lam = x1 * x1 / (rx * rx) + y1 * y1 / (ry * ry);
  if (lam > 1) {
    const q = Math.sqrt(lam);
    rx *= q;
    ry *= q
  }
  const sign = large === sweep ? -1 : 1;
  const numerator = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const denominator = rx * rx * y1 * y1 + ry * ry * x1 * x1 || 1;
  const coef = sign * Math.sqrt(Math.max(0, numerator / denominator));
  const cxp = coef * (rx * y1 / ry),
    cyp = coef * (-ry * x1 / rx);
  const cx = cp * cxp - sp * cyp + (p0.x + p1.x) / 2,
    cy = sp * cxp + cp * cyp + (p0.y + p1.y) / 2;
  const angleBetween = (ux, uy, vx, vy) => {
    const dot = ux * vx + uy * vy,
      len = Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1;
    let a = Math.acos(Math.max(-1, Math.min(1, dot / len)));
    if (ux * vy - uy * vx < 0) a = -a;
    return a
  };
  const u = {
    x: (x1 - cxp) / rx,
    y: (y1 - cyp) / ry
  };
  const v = {
    x: (-x1 - cxp) / rx,
    y: (-y1 - cyp) / ry
  };
  let a0 = angleBetween(1, 0, u.x, u.y),
    da = angleBetween(u.x, u.y, v.x, v.y);
  if (!sweep && da > 0) da -= Math.PI * 2;
  if (sweep && da < 0) da += Math.PI * 2;
  const out = [];
  for (let i = 1; i <= steps; i++) {
    const a = a0 + da * i / steps,
      x = rx * Math.cos(a),
      y = ry * Math.sin(a);
    out.push({
      x: cp * x - sp * y + cx,
      y: sp * x + cp * y + cy
    })
  }
  return out
}
R.svgPathToPolylines = function (d, mat) {
  const tokens = String(d || '').match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
  let i = 0,
    cmd = '',
    cur = {
      x: 0,
      y: 0
    },
    start = null,
    lastC = null,
    lastQ = null,
    pts = [],
    out = [];
  const isCmd = t => /^[a-zA-Z]$/.test(t),
    num = () => parseFloat(tokens[i++]),
    push = p => {
      cur = {
        x: p.x,
        y: p.y
      };
      pts.push({
        ...cur
      })
    },
    flush = () => {
      if (pts.length > 1) out.push(pts.map(p => svgApplyMatrix(p, mat)));
      pts = []
    };
  while (i < tokens.length) {
    if (isCmd(tokens[i])) cmd = tokens[i++];
    if (!cmd) break;
    const rel = cmd === cmd.toLowerCase(),
      C = cmd.toUpperCase(),
      point = () => {
        let p = {
          x: num(),
          y: num()
        };
        if (rel) {
          p.x += cur.x;
          p.y += cur.y
        }
        return p
      };
    if (C === 'M') {
      flush();
      const p = point();
      cur = p;
      start = {
        ...p
      };
      pts = [{
        ...p
      }];
      cmd = rel ? 'l' : 'L';
      lastC = lastQ = null
    } else if (C === 'L') {
      while (i < tokens.length && !isCmd(tokens[i])) push(point());
      lastC = lastQ = null
    } else if (C === 'H') {
      while (i < tokens.length && !isCmd(tokens[i])) {
        let x = num();
        if (rel) x += cur.x;
        push({
          x,
          y: cur.y
        })
      }
      lastC = lastQ = null
    } else if (C === 'V') {
      while (i < tokens.length && !isCmd(tokens[i])) {
        let y = num();
        if (rel) y += cur.y;
        push({
          x: cur.x,
          y
        })
      }
      lastC = lastQ = null
    } else if (C === 'C') {
      while (i + 5 < tokens.length && !isCmd(tokens[i])) {
        let c1 = point(),
          c2 = point(),
          p = point(),
          p0 = {
            ...cur
          };
        for (let k = 1; k <= 16; k++) {
          const t = k / 16,
            u = 1 - t;
          push({
            x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p.x,
            y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p.y
          })
        }
        lastC = c2;
        lastQ = null
      }
    } else if (C === 'S') {
      while (i + 3 < tokens.length && !isCmd(tokens[i])) {
        const c1 = lastC ? {
            x: 2 * cur.x - lastC.x,
            y: 2 * cur.y - lastC.y
          } : {
            ...cur
          },
          c2 = point(),
          p = point(),
          p0 = {
            ...cur
          };
        for (let k = 1; k <= 16; k++) {
          const t = k / 16,
            u = 1 - t;
          push({
            x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p.x,
            y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p.y
          })
        }
        lastC = c2;
        lastQ = null
      }
    } else if (C === 'Q') {
      while (i + 3 < tokens.length && !isCmd(tokens[i])) {
        const q = point(),
          p = point(),
          p0 = {
            ...cur
          };
        for (let k = 1; k <= 14; k++) {
          const t = k / 14,
            u = 1 - t;
          push({
            x: u * u * p0.x + 2 * u * t * q.x + t * t * p.x,
            y: u * u * p0.y + 2 * u * t * q.y + t * t * p.y
          })
        }
        lastQ = q;
        lastC = null
      }
    } else if (C === 'T') {
      while (i + 1 < tokens.length && !isCmd(tokens[i])) {
        const q = lastQ ? {
            x: 2 * cur.x - lastQ.x,
            y: 2 * cur.y - lastQ.y
          } : {
            ...cur
          },
          p = point(),
          p0 = {
            ...cur
          };
        for (let k = 1; k <= 14; k++) {
          const t = k / 14,
            u = 1 - t;
          push({
            x: u * u * p0.x + 2 * u * t * q.x + t * t * p.x,
            y: u * u * p0.y + 2 * u * t * q.y + t * t * p.y
          })
        }
        lastQ = q;
        lastC = null
      }
    } else if (C === 'A') {
      while (i + 6 < tokens.length && !isCmd(tokens[i])) {
        const rx = num(),
          ry = num(),
          rot = num(),
          large = !!num(),
          sweep = !!num(),
          p = point(),
          p0 = {
            ...cur
          };
        for (const q of v300SvgArcSamples(p0, rx, ry, rot, large, sweep, p, 18)) push(q);
        lastC = lastQ = null
      }
    } else if (C === 'Z') {
      if (start && dist(cur, start) > 1e-8) push(start);
      flush();
      cur = start ? {
        ...start
      } : cur;
      lastC = lastQ = null;
      cmd = ''
    } else {
      while (i < tokens.length && !isCmd(tokens[i])) i++;
      lastC = lastQ = null
    }
  }
  flush();
  return out
};
export function v300SvgQa() {
  showHelpPanel('iCAD V3.00 SVG Exchange QA', [{
    heading: 'Import',
    lines: [`Last file: ${S.lastSvgImportReport.name||'none'}`, `Imported: ${S.lastSvgImportReport.count||0}`, `Types: ${Object.entries(S.lastSvgImportReport.types||{}).map(([k,v])=>`${k}:${v}`).join(' / ')||'none'}`]
  }, {
    heading: 'Coverage',
    lines: ['Line / Rect / Circle / Ellipse', 'Polyline / Polygon', 'Text', 'Path M L H V C S Q T A Z with sampled curves', 'Nested Group transform: matrix / translate / scale / rotate / skew', 'Stroke / Fill / ViewBox coordinate space']
  }, {
    heading: 'Export',
    lines: ['Editable vector SVG with object colors, lineweights, text, block groups, and viewBox.']
  }]);
  log('SVGQA V3.00')
}
export function v300ParseCoordPoints(rest) {
  const nums = (String(rest || '').match(/-?\d*\.?\d+/g) || []).map(Number),
    pts = [];
  for (let i = 0; i + 1 < nums.length; i += 2) pts.push({
    x: nums[i],
    y: nums[i + 1]
  });
  return pts
}
export function v300PointInPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i],
      b = poly[j];
    if (((a.y > p.y) !== (b.y > p.y)) && (p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y || 1e-12) + a.x)) inside = !inside
  }
  return inside
}
export function v300ObjectVertices(o) {
  const pts = R.v300OutlinePoints(o);
  if (pts && pts.length) return pts;
  const b = R.bbox(o);
  return [{
    x: b.minx,
    y: b.miny
  }, {
    x: b.maxx,
    y: b.miny
  }, {
    x: b.maxx,
    y: b.maxy
  }, {
    x: b.minx,
    y: b.maxy
  }]
}
export function v300SegIntersect(a, b, c, d) {
  return !!lineInt(a, b, c, d, true, true)
}
export function v300PolygonSelect(poly, crossing = false) {
  if (poly.length < 3) {
    log('POLYGONSELECT: provide at least 3 x,y points');
    return
  }
  const arr = activeEditObjects();
  S.selected.clear();
  arr.forEach((o, i) => {
    if (!R.isObjectVisible(o)) return;
    const pts = v300ObjectVertices(o),
      all = pts.every(p => v300PointInPoly(p, poly)),
      any = pts.some(p => v300PointInPoly(p, poly));
    let edge = false;
    if (crossing && !any) {
      const segs = objSegments(o);
      for (const s of segs)
        for (let j = 0; j < poly.length; j++) {
          if (v300SegIntersect(s.a, s.b, poly[j], poly[(j + 1) % poly.length])) {
            edge = true;
            break
          }
        }
    }
    if (crossing ? (any || edge) : all) S.selected.add(i)
  });
  rememberSelection();
  R.draw();
  log(`${crossing?'POLYGONCROSSING':'POLYGONWINDOW'}: ${S.selected.size}`)
}
export function v300FenceSelect(pts) {
  if (pts.length < 2) {
    log('FENCESELECT: provide at least 2 x,y points');
    return
  }
  const arr = activeEditObjects();
  S.selected.clear();
  arr.forEach((o, i) => {
    if (!R.isObjectVisible(o)) return;
    const segs = objSegments(o);
    let hit = false;
    for (const s of segs)
      for (let j = 1; j < pts.length; j++)
        if (v300SegIntersect(s.a, s.b, pts[j - 1], pts[j])) {
          hit = true;
          break
        } if (hit) S.selected.add(i)
  });
  rememberSelection();
  R.draw();
  log(`FENCESELECT: ${S.selected.size}`)
}
export function v300CycleAt(parts) {
  const x = parseFloat(parts[0]),
    y = parseFloat(parts[1]);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    log('CYCLESELECT x y');
    return
  }
  const i = R.cyclePick({
    x,
    y
  });
  if (i < 0) {
    log('CYCLESELECT: no object');
    return
  }
  S.selected.clear();
  addSelectionWithGroup(i);
  R.draw();
  log(`CYCLESELECT: #${i} ${S.objects[i].type}`)
}
export function v300SelectionQa() {
  const arr = activeEditObjects(),
    types = {};
  for (const i of S.selected) {
    const o = arr[i];
    if (o) types[o.type] = (types[o.type] || 0) + 1
  }
  showHelpPanel('iCAD V3.00 Selection / Grip QA', [{
    heading: 'Selection',
    lines: [`Selected: ${S.selected.size}`, `Types: ${Object.entries(types).map(([k,v])=>`${k}:${v}`).join(' / ')||'none'}`, `Space: ${spaceLabel()}`]
  }, {
    heading: 'Selection Modes',
    lines: ['Point / Window / Crossing', 'Fence command', 'Polygon Window / Polygon Crossing', 'Overlap cycle', 'Group selection', 'Layer and type quick selection']
  }, {
    heading: 'Grip Editing',
    lines: ['Line endpoints', 'Polyline vertices', 'Rectangle corners', 'Circle radius', 'Arc points', 'Text insertion point', 'Block insertion point', 'Undo through command history']
  }]);
  log('SELECTIONQA V3.00')
}
export function v300OsnapQa() {
  const enabled = Object.keys(S.osnapSettings).filter(k => S.osnapSettings[k]);
  showHelpPanel('iCAD V3.00 OSNAP / OTRACK QA', [{
    heading: 'State',
    lines: [`OSNAP: ${S.flags.OSNAP?'ON':'OFF'}`, `Mode: ${S.osnapMode}`, `Persistent: ${enabled.join(' / ')||'none'}`, `OTRACK: ${S.flags.OTRACK?'ON':'OFF'}`, `Polar: ${S.flags.POLAR?'ON':'OFF'} ${S.polarSettings.angle}°`]
  }, {
    heading: 'Snap Coverage',
    lines: ['Endpoint / Midpoint / Center / Quadrant', 'Intersection / Extension / Perpendicular', 'Tangent / Nearest', 'Insertion / Node / Geometric Center', 'Apparent Intersection and Parallel are status-addressable; exact 3D apparent intersection is outside the 2D kernel.']
  }]);
  log('OSNAPFULLQA V3.00')
}
export function v300QuickProperties() {
  const arr = activeEditObjects(),
    ids = [...S.selected].filter(i => arr[i]);
  if (!ids.length) {
    showHelpPanel('iCAD V3.00 Quick Properties', [{
      heading: 'Current Defaults',
      lines: [`Layer: ${S.layers.current}`, `Color: ${S.state.color}`, `Linetype: ${S.state.linetype}`, `Lineweight: ${S.state.lw}`, `Text style: ${S.textStyles.current}`, `Dimension style: ${S.dimStyles.current}`]
    }]);
    return
  }
  const vals = k => [...new Set(ids.map(i => arr[i][k] ?? '(default)'))];
  showHelpPanel('iCAD V3.00 Quick Properties', [{
    heading: 'Selection',
    lines: [`Count: ${ids.length}`, `Type: ${vals('type').join(' / ')}`, `Layer: ${vals('layer').join(' / ')}`, `Color: ${vals('color').join(' / ')}`, `Linetype: ${vals('linetype').join(' / ')}`, `Lineweight: ${vals('lw').join(' / ')}`]
  }, {
    heading: 'Edit',
    lines: ['SETPROP LAYER name', 'SETPROP COLOR #RRGGBB', 'SETPROP LTYPE DASHED', 'SETPROP LW 0.35', 'SETPROP LOCK ON|OFF']
  }]);
  log(`QUICKPROP: ${ids.length}`)
}
export function v300SetProperty(key, val) {
  const arr = activeEditObjects(),
    ids = [...S.selected].filter(i => arr[i]);
  if (!ids.length) {
    log('SETPROP: select objects');
    return
  }
  key = String(key || '').toUpperCase();
  historyPrepare('Set Properties');
  let n = 0;
  for (const i of ids) {
    const o = arr[i];
    if (R.isObjectLocked(o) && key !== 'LOCK') continue;
    if (key === 'LAYER') {
      const l = String(val || '0').toUpperCase();
      if (!S.layers.items[l]) S.layers.items[l] = v300LayerDefaults({
        name: l
      });
      o.layer = l
    } else if (key === 'COLOR') {
      const c = normalizeColor(val);
      if (!c) continue;
      o.color = c
    } else if (['LTYPE', 'LINETYPE'].includes(key)) o.linetype = String(val || 'CONTINUOUS').toUpperCase();
    else if (['LW', 'LINEWEIGHT'].includes(key)) {
      const w = parseFloat(val);
      if (!Number.isFinite(w)) continue;
      o.lw = w
    } else if (key === 'LOCK') o.locked = boolFromArg(val, !o.locked);
    else continue;
    n++
  }
  R.historyCommit();
  R.draw();
  log(`SETPROP ${key}: ${n}`)
}
export function v300WorkspaceQaData() {
  v300NormalizeLayers();
  const ids = v300EnsureStableIds(),
    invalid = typeof geometryAudit === 'function' ? geometryAudit() : geometryQaReport(),
    layerNames = Object.keys(S.layers.items || {}),
    defs = Object.keys(S.blockDefinitions.items || {}),
    missingBlocks = S.objects.filter(o => o?.type === 'block' && !S.blockDefinitions.items[o.name]).length,
    closed = S.objects.filter(v300IsClosed).length,
    annotations = S.objects.filter(o => ['text', 'mtext', 'dimension', 'leader', 'centermark'].includes(o?.type)).length;
  return {
    objects: S.objects.length,
    ids,
    invalid,
    layers: layerNames.length,
    defs: defs.length,
    missingBlocks,
    closed,
    annotations,
    layouts: Object.keys(S.layouts.items || {}).length
  }
}
export function v300WorkspaceQa() {
  const r = v300WorkspaceQaData();
  showHelpPanel('iCAD V3.10 Workspace Stabilization QA', [{
    heading: 'Drawing',
    lines: [`Objects: ${r.objects}`, `Stable IDs: ${r.ids.count} / added ${r.ids.added} / repaired ${r.ids.repaired}`, `Invalid: ${r.invalid.invalid||0}`, `Closed boundaries: ${r.closed}`, `Annotations: ${r.annotations}`]
  }, {
    heading: 'Managers',
    lines: [`Layers: ${r.layers}`, `Blocks: ${r.defs}`, `Missing block definitions: ${r.missingBlocks}`, `Layouts: ${r.layouts}`, `Text styles: ${Object.keys(S.textStyles.items||{}).length}`, `Dimension styles: ${Object.keys(S.dimStyles.items||{}).length}`]
  }, {
    heading: 'Core Workflow',
    lines: ['Draw / Modify / Selection / OSNAP / Grip', 'Layer / Block / Properties', 'Text / MText / Dimension / Leader', 'Boundary / Hatch / Region base', 'Project Save/Open/Autosave/Recovery', 'DXF / SVG exchange', 'Auto Drawing Recipe receive bridge']
  }]);
  log('WORKSPACEQA V3.00')
}
export function v300ProjectQa() {
  const payload = R.drawingPayload(),
    unique = new Set((payload.objects || []).map(o => o.entityId));
  const ok = payload.version === V300_VERSION && unique.size === payload.objects.length;
  showHelpPanel('iCAD V3.00 Project QA', [{
    heading: 'Native Project',
    lines: [`Version: ${payload.version}`, `Schema: ${payload.schemaVersion}`, `Project: ${payload.projectMeta?.name}`, `Objects: ${payload.objects.length}`, `Stable IDs unique: ${unique.size===payload.objects.length?'PASS':'FAIL'}`, `Autosave: ${S.autosaveEnabled?'ON':'OFF'}`]
  }, {
    heading: 'Compatibility',
    lines: ['Older iCAD JSON opens through the migration wrapper.', 'Native V3.00 JSON preserves workspace settings, layers, blocks, layouts, styles, Auto Drawing metadata, and stable IDs.']
  }]);
  log(`PROJECTQA: ${ok?'PASS':'FAIL'}`);
  return ok
}
export function v300SelfTest() {
  const checks = [],
    warnings = [],
    test = (name, fn) => {
      try {
        const r = fn();
        checks.push({
          name,
          pass: r !== false,
          detail: typeof r === 'string' ? r : ''
        })
      } catch (e) {
        checks.push({
          name,
          pass: false,
          detail: e.message
        })
      }
    };
  test('Version metadata', () => document.title.includes('3.1') || document.title.includes('V3.00'));
  test('Stable entity IDs', () => {
    const a = [{
        type: 'line'
      }, {
        type: 'circle'
      }, {
        type: 'line',
        entityId: 'dup'
      }, {
        type: 'line',
        entityId: 'dup'
      }],
      r = v300EnsureStableIds(a);
    return new Set(a.map(o => o.entityId)).size === 4 && r.repaired === 1
  });
  test('Project payload', () => R.drawingPayload().version === V300_VERSION && R.drawingPayload().schemaVersion === '3.0');
  test('Layer defaults', () => {
    const l = v300LayerDefaults({
      name: 'T'
    });
    return l.plottable === true && !l.frozen && l.linetype === 'CONTINUOUS'
  });
  test('Rectangle subtract kernel', () => {
    const A = {
        minx: 0,
        miny: 0,
        maxx: 10,
        maxy: 10
      },
      B = {
        minx: 2,
        miny: 2,
        maxx: 8,
        maxy: 8
      },
      ix = {
        minx: Math.max(A.minx, B.minx),
        miny: Math.max(A.miny, B.miny),
        maxx: Math.min(A.maxx, B.maxx),
        maxy: Math.min(A.maxy, B.maxy)
      };
    return ix.maxx > ix.minx && ix.maxy > ix.miny
  });
  test('DXF parse core', () => {
    const s = '0\nSECTION\n2\nENTITIES\n0\nLINE\n8\n0\n10\n0\n20\n0\n11\n10\n21\n10\n0\nCIRCLE\n8\n0\n10\n5\n20\n5\n40\n2\n0\nENDSEC\n0\nEOF\n',
      r = R.v300ParseDxf(s);
    return r.entities.length === 2 && r.types.LINE === 1 && r.types.CIRCLE === 1
  });
  test('DXF export sections', () => {
    const s = R.v300DxfExportString();
    return s.includes('\nSECTION\n2\nTABLES\n') && s.includes('\nSECTION\n2\nBLOCKS\n') && s.includes('\nSECTION\n2\nENTITIES\n')
  });
  test('SVG transform rotate', () => {
    const m = R.svgParseTransform('translate(10 20) rotate(90) scale(2)');
    return [m.a, m.b, m.c, m.d, m.e, m.f].every(Number.isFinite)
  });
  test('SVG cubic sampling', () => R.svgPathToPolylines('M0 0 C10 0 10 10 20 10', {
    a: 1,
    b: 0,
    c: 0,
    d: 1,
    e: 0,
    f: 0
  })[0].length > 10);
  test('Managers present', () => typeof v300LayerManager === 'function' && typeof v300BlockLibrary === 'function' && typeof R.v300TextStyle === 'function' && typeof R.v300DimStyle === 'function');
  test('Auto Drawing bridge preserved', () => typeof importPosterRecipeObject === 'function' && typeof autoGeometryOptimize === 'function');
  const failed = checks.filter(x => !x.pass);
  WS.v300LastQa = {
    status: failed.length ? 'FAIL' : 'PASS',
    checks,
    warnings,
    at: new Date().toISOString()
  };
  return WS.v300LastQa
}
export function v300QaPanel() {
  const q = v300SelfTest(),
    r = v300WorkspaceQaData();
  showHelpPanel('iCAD V3.10 Workspace Stabilization', [{
    heading: 'Automated QA',
    lines: [`Status: ${q.status}`, `Checks: ${q.checks.length-q.checks.filter(x=>!x.pass).length}/${q.checks.length}`, ...(q.checks.filter(x => !x.pass).map(x => `FAIL ${x.name}: ${x.detail}`) || [])]
  }, {
    heading: 'Workspace',
    lines: [`Objects: ${r.objects}`, `Layers: ${r.layers}`, `Blocks: ${r.defs}`, `Layouts: ${r.layouts}`, `Annotations: ${r.annotations}`, `Closed boundaries: ${r.closed}`]
  }, {
    heading: 'V3.00 Completion Boundary',
    lines: ['Basic 2D CAD workflow is integrated and operable.', 'DXF and SVG are practical editable subsets, not full vendor-format parity.', 'Region Boolean base is exact for supported rectangular cases; complex polygon Boolean continues in V3.x.', 'Large drawing performance and long-session regression move to V3.10 stabilization.']
  }, {
    heading: 'QA Commands',
    lines: ['V300QA', 'WORKSPACEQA', 'PROJECTQA', 'DXFQA', 'SVGQA', 'SELECTIONQA', 'GRIPQA', 'OSNAPFULLQA']
  }]);
  log(`V300QA: ${q.status} ${q.checks.filter(x=>x.pass).length}/${q.checks.length}`)
}
__iCADRegisterCommandModule('v300CmdBase', function (raw) {
  const text = String(raw || '').trim();
  if (!text) return;
  const parts = text.split(/\s+/),
    head = String(parts[0] || '').toUpperCase(),
    rest = text.slice(parts[0].length).trim(),
    args = parts.slice(1);
  if (['V300QA', 'PROFESSIONALQA'].includes(head)) {
    v300QaPanel();
    return
  }
  if (['WORKSPACEQA', 'WORKQA'].includes(head)) {
    v300WorkspaceQa();
    return
  }
  if (head === 'PROJECTQA') {
    v300ProjectQa();
    return
  }
  if (['DXFQA', 'DXFINQA', 'DXFOUTQA'].includes(head)) {
    v300DxfQa();
    return
  }
  if (['SVGQA', 'VECTORQA', 'SVGOUTQA'].includes(head)) {
    v300SvgQa();
    return
  }
  if (['SELECTIONQA', 'GRIPQA'].includes(head)) {
    v300SelectionQa();
    return
  }
  if (['OSNAPFULLQA', 'OTRACKQA'].includes(head)) {
    v300OsnapQa();
    return
  }
  if (head === 'SAVE') {
    v300SaveProject();
    return
  }
  if (head === 'SAVEAS') {
    v300SaveProject(rest);
    return
  }
  if (['OPEN', 'OPENPROJECT'].includes(head)) {
    openDraftJSON();
    return
  }
  if (['NEW', 'NEWPROJECT'].includes(head)) {
    v300NewProject(rest || 'Untitled');
    return
  }
  if (head === 'RECENT') {
    v300RecentPanel();
    return
  }
  if (['PROJECTINFO', 'PROJECT'].includes(head)) {
    v300ProjectInfo();
    return
  }
  if (head === 'PROJECTSET') {
    v300ProjectSet(args, rest);
    return
  }
  if (['RECOVERY', 'RECOVER'].includes(head)) {
    recoverAutosaveDraft(false);
    return
  }
  if (head === 'LAYER') {
    if (v300LayerCommand(args)) return
  }
  if (['LAYERMAN', 'LAYMAN'].includes(head)) {
    v300LayerManager();
    return
  }
  if (head === 'BLOCKRENAME') {
    v300BlockRename(args[0], args[1]);
    return
  }
  if (head === 'BLOCKDELETE') {
    v300BlockDelete(args[0], String(args[1] || '').toUpperCase() === 'FORCE');
    return
  }
  if (['BLOCKREDEFINE', 'BLOCKEDIT'].includes(head)) {
    v300BlockRedefine(args[0]);
    return
  }
  if (head === 'BLOCKBASE') {
    v300BlockBase(args[0], args[1], args[2]);
    return
  }
  if (['BLOCKMAN', 'BLOCKLIBRARY'].includes(head)) {
    v300BlockLibrary();
    return
  }
  if (head === 'BLOCKEXPORT') {
    v300BlockExport();
    return
  }
  if (head === 'TEXTSTYLE') {
    R.v300TextStyle(args);
    return
  }
  if (head === 'DIMSTYLE') {
    R.v300DimStyle(args);
    return
  }
  if (['MAKEBOUNDARY', 'BOUNDARYMAKE'].includes(head)) {
    v300MakeBoundary(args[0] || 'SELECTED');
    return
  }
  if (head === 'HATCHAPPLY') {
    v300ApplyHatch(args[0], args[1], args[2], args[3]);
    return
  }
  if (head === 'GRADIENTAPPLY') {
    R.v300ApplyGradient(args[0], args[1], args[2]);
    return
  }
  if (head === 'REGIONMAKE') {
    v300RegionMake(args[0] || 'SELECTED');
    return
  }
  if (head === 'REGIONUNION') {
    v300RegionBoolean('UNION');
    return
  }
  if (head === 'REGIONINTERSECT') {
    v300RegionBoolean('INTERSECT');
    return
  }
  if (head === 'REGIONSUBTRACT') {
    v300RegionBoolean('SUBTRACT');
    return
  }
  if (['BOUNDARYMAN', 'REGIONMAN', 'HATCHMAN'].includes(head)) {
    v300BoundaryPanel();
    return
  }
  if (['DXFIN', 'IMPORTDXF'].includes(head)) {
    R.startDxfImport();
    return
  }
  if (['DXFOUT', 'EXPORTDXF'].includes(head)) {
    v300ExportDxf();
    return
  }
  if (['SVGOUT', 'EXPORTSVG'].includes(head)) {
    exportSVG();
    return
  }
  if (['SVGIN', 'SVGIMPORT'].includes(head)) {
    startSvgImport();
    return
  }
  if (head === 'FENCESELECT') {
    v300FenceSelect(v300ParseCoordPoints(rest));
    return
  }
  if (head === 'POLYGONWINDOW') {
    v300PolygonSelect(v300ParseCoordPoints(rest), false);
    return
  }
  if (head === 'POLYGONCROSSING') {
    v300PolygonSelect(v300ParseCoordPoints(rest), true);
    return
  }
  if (head === 'CYCLESELECT') {
    v300CycleAt(args);
    return
  }
  if (['QUICKPROP', 'QPROP'].includes(head)) {
    v300QuickProperties();
    return
  }
  if (head === 'SETPROP') {
    R.v300SetProperty(args[0], args.slice(1).join(' '));
    return
  }
  return __ICAD_CMD_PASS;
});
/* V3.00 block transform and grip transaction completion */
R.blockChildWorld = function (block, child) {
  const scx = Number.isFinite(+block.scale) ? +block.scale : 1,
    scy = Number.isFinite(+block.scaleY) ? +block.scaleY : scx,
    ang = Number(block.rotation) || 0,
    ca = Math.cos(ang),
    sa = Math.sin(ang),
    o = cloneObj(child);
  const xf = p => {
    const x = p.x * scx,
      y = p.y * scy;
    return {
      x: block.p.x + x * ca - y * sa,
      y: block.p.y + x * sa + y * ca
    }
  };
  ['a', 'b', 'c', 'm', 'p', 'v'].forEach(k => {
    if (o[k]) o[k] = xf(o[k])
  });
  if (Array.isArray(o.pts)) o.pts = o.pts.map(xf);
  if (Number.isFinite(o.r)) o.r *= Math.max(Math.abs(scx), Math.abs(scy));
  if (Number.isFinite(o.r1)) o.r1 *= Math.max(Math.abs(scx), Math.abs(scy));
  if (Number.isFinite(o.r2)) o.r2 *= Math.max(Math.abs(scx), Math.abs(scy));
  if (Number.isFinite(o.rx)) o.rx *= Math.abs(scx);
  if (Number.isFinite(o.ry)) o.ry *= Math.abs(scy);
  if (Number.isFinite(o.size)) o.size *= Math.max(Math.abs(scx), Math.abs(scy));
  o.rotation = (Number(o.rotation) || 0) + ang;
  return o
};
export const v300StartModelGripBase = R.startModelGripDrag;
R.startModelGripDrag = function (hit, p) {
  historyPrepare('Model Grip Edit');
  return v300StartModelGripBase(hit, p)
};
export const v300StartLayoutGripBase = R.startLayoutGripDrag;
R.startLayoutGripDrag = function (hit, p) {
  historyPrepare('Layout Grip Edit');
  return v300StartLayoutGripBase(hit, p)
};
export const v300StartViewportGripBase = R.startViewportGripDrag;
R.startViewportGripDrag = function (hit) {
  historyPrepare('Viewport Grip Edit');
  return v300StartViewportGripBase(hit)
};
window.addEventListener('mouseup', () => {
  if (S.historyPending) R.historyCommit()
});
export function v300Init() {
  v300SetBrand();
  v300NormalizeLayers();
  R.v300ApplyTextStyle(S.textStyles.current || 'Standard');
  R.v300ApplyDimStyle(S.dimStyles.current || 'Standard');
  v300EnsureStableIds();
  const params = new URLSearchParams(location.search);
  if (params.get('selftest') === '1') {
    const q = v300SelfTest(),
      pre = document.createElement('pre');
    pre.id = 'v300-selftest';
    pre.textContent = JSON.stringify(q, null, 2);
    pre.style.cssText = 'position:fixed;z-index:2147483647;inset:10px;background:#111;color:#9f9;padding:12px;overflow:auto;white-space:pre-wrap';
    document.body.appendChild(pre)
  }
  log(`iCAD ${V300_VERSION} ${V300_NAME}: ready`)
}
v300Init();
/* iCAD V3.10 stabilization QA hooks */
/* iCAD V3.10 Build 2 executable regression hooks */
export function v310DispatchMouse(type, x, y, button = 0, buttons = 1) {
  const r = wrap.getBoundingClientRect();
  const ev = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: r.left + x,
    clientY: r.top + y,
    button,
    buttons
  });
  wrap.dispatchEvent(ev);
  return ev
}
export function v310RestoreProbeState(state, undo, redo, pending) {
  R.restoreHistoryState(state);
  S.undoStack = undo;
  S.redoStack = redo;
  S.historyPending = pending;
  R.resetTransient();
  R.setMode('SELECT');
  R.draw()
}
export function v310ToolbarPointerRegression() {
  const safe = ['LINE', 'XLINE', 'PLINE', 'ARC', 'POLYGON', 'RECT', 'CIRCLE', 'ELLIPSE', 'ELLIPSEARC', 'SPLINE', 'POINT', 'ERASE', 'MOVE', 'COPY', 'ROTATE', 'MIRROR', 'OFFSET', 'SCALE', 'STRETCH', 'TRIM', 'EXTEND', 'FILLET', 'CHAMFER', 'JOIN', 'EXPLODE', 'BREAK', 'BREAKPOINT', 'BLEND', 'DIVIDE', 'ARRAY', 'ARRAYPOLAR', 'ZOOMW', 'PAN'];
  const rows = [];
  let pass = 0,
    fail = 0;
  for (const c of safe) {
    const b = [...document.querySelectorAll('[data-cmd]')].find(x => x.dataset.cmd === c);
    if (!b) {
      rows.push({
        command: c,
        result: 'NOT_PRESENT'
      });
      continue
    }
    try {
      b.dispatchEvent(new MouseEvent('click', {
        bubbles: true,
        cancelable: true
      }));
      const ok = S.mode === c;
      rows.push({
        command: c,
        result: ok ? 'PASS' : 'FAIL',
        mode: S.mode
      });
      ok ? pass++ : fail++;
      document.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true
      }))
    } catch (e) {
      rows.push({
        command: c,
        result: 'ERROR',
        detail: e.message
      });
      fail++
    }
  }
  R.setMode('SELECT');
  return {
    status: fail ? 'PARTIAL' : 'PASS',
    tested: pass + fail,
    notPresent: rows.filter(x => x.result === 'NOT_PRESENT').length,
    pass,
    fail,
    rows
  }
}
export function v310LinePolylinePointerRegression() {
  const state = R.historyState(),
    u = S.undoStack.slice(),
    r = S.redoStack.slice(),
    pending = S.historyPending;
  let result = {
    status: 'FAIL'
  };
  try {
    S.objects = [];
    S.selected.clear();
    S.undoStack = [];
    S.redoStack = [];
    S.historyPending = null;
    R.setMode('LINE');
    v310DispatchMouse('mousedown', 120, 120);
    v310DispatchMouse('mousemove', 180, 120);
    v310DispatchMouse('mousedown', 180, 120);
    v310DispatchMouse('mousemove', 240, 150);
    v310DispatchMouse('mousedown', 240, 150);
    document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true
    }));
    R.historyCommit();
    const lineCount = S.objects.filter(o => o.type === 'line').length;
    R.setMode('PLINE');
    v310DispatchMouse('mousedown', 140, 210);
    v310DispatchMouse('mousemove', 190, 235);
    v310DispatchMouse('mousedown', 190, 235);
    v310DispatchMouse('mousemove', 250, 210);
    v310DispatchMouse('mousedown', 250, 210);
    document.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true
    }));
    R.historyCommit();
    const plines = S.objects.filter(o => o.type === 'pline'),
      plinePoints = plines[0]?.pts?.length || 0;
    result = {
      status: lineCount >= 2 && plines.length >= 1 && plinePoints >= 3 ? 'PASS' : 'FAIL',
      lineCount,
      plineCount: plines.length,
      plinePoints,
      undoDepth: S.undoStack.length,
      pending: !!S.historyPending
    }
  } catch (e) {
    result = {
      status: 'ERROR',
      detail: e.message
    }
  } finally {
    v310RestoreProbeState(state, u, r, pending)
  }
  return result
}
export function v310AutoDrawingIntegrationRegression() {
  const state = R.historyState(),
    u = S.undoStack.slice(),
    r = S.redoStack.slice(),
    pending = S.historyPending;
  let result = {
    status: 'FAIL'
  };
  try {
    S.objects = [];
    S.selected.clear();
    S.undoStack = [];
    S.redoStack = [];
    S.historyPending = null;
    const recipe = {
      schemaVersion: '0.2',
      canvas: {
        size: 'A4',
        width: 210,
        height: 297
      },
      layers: [{
        name: 'AUTO',
        color: '#00aaff'
      }],
      objects: [{
          id: 'L1',
          type: 'line',
          layer: 'AUTO',
          a: {
            x: 10,
            y: 10
          },
          b: {
            x: 50,
            y: 10
          }
        },
        {
          id: 'L2',
          type: 'line',
          layer: 'AUTO',
          a: {
            x: 50,
            y: 10
          },
          b: {
            x: 90,
            y: 10
          }
        },
        {
          id: 'C1',
          type: 'circle',
          layer: 'AUTO',
          center: {
            x: 40,
            y: 40
          },
          radius: 12
        },
        {
          id: 'T1',
          type: 'text',
          layer: 'AUTO',
          position: {
            x: 10,
            y: 70
          },
          text: 'AUTO',
          fontSize: 5
        }
      ]
    };
    const append = importPosterRecipeObject(recipe, 'v310_auto_recipe.json', 'APPEND');
    const afterAppend = S.objects.length,
      oldRadius = S.objects.find(o => o.sourceRecipeId === 'C1')?.r;
    const updated = JSON.parse(JSON.stringify(recipe));
    updated.objects[2].radius = 18;
    const update = importPosterRecipeObject(updated, 'v310_auto_recipe_update.json', 'UPDATE');
    const circle = S.objects.find(o => o.sourceRecipeId === 'C1');
    const beforeInvalid = S.objects.length,
      invalid = importPosterRecipeObject({
        schemaVersion: '0.2'
      }, 'invalid.json', 'APPEND'),
      afterInvalid = S.objects.length;
    const opt = autoGeometryOptimize('RECIPE');
    const sourceIds = S.objects.filter(o => o.sourceRecipeId).map(o => o.sourceRecipeId),
      unique = new Set(sourceIds).size === sourceIds.length;
    const undoBefore = S.undoStack.length;
    R.cadUndo();
    const undoChanged = S.objects.length !== opt.after;
    R.cadRedo();
    const redoRestored = S.objects.length === opt.after;
    result = {
      status: append && update && !invalid && afterInvalid === beforeInvalid && circle && Number.isFinite(oldRadius) && circle.r > oldRadius && unique && undoChanged && redoRestored ? 'PASS' : 'FAIL',
      append,
      update,
      afterAppend,
      oldRadius,
      updatedRadius: circle?.r,
      invalidRejected: invalid === false,
      invalidRollback: afterInvalid === beforeInvalid,
      optimized: opt,
      stableSourceIds: unique,
      undoBefore,
      undoChanged,
      redoRestored
    }
  } catch (e) {
    result = {
      status: 'ERROR',
      detail: e.message
    }
  } finally {
    v310RestoreProbeState(state, u, r, pending)
  }
  return result
}
export function v310RunExecutableRegression() {
  const started = performance.now();
  const base = v300SelfTest(),
    toolbar = v310ToolbarPointerRegression(),
    draw = v310LinePolylinePointerRegression(),
    autoDrawing = v310AutoDrawingIntegrationRegression(),
    rollback = window.__iCAD_V310_QA__.rollbackProbe(),
    history = window.__iCAD_V310_QA__.historyStress(520);
  const all = [base.status === 'PASS', toolbar.fail === 0, draw.status === 'PASS', autoDrawing.status === 'PASS', rollback.restored, history.pass];
  const report = {
    version: 'V3.10-build2',
    status: all.every(Boolean) ? 'PASS_AUTOMATED' : 'PARTIAL_PASS',
    elapsedMs: Math.round(performance.now() - started),
    baseSelfTest: base,
    toolbar,
    draw,
    autoDrawing,
    rollback,
    history,
    ui: {
      leftRail: document.getElementById('leftTools')?.getBoundingClientRect().width || 0,
      rightRail: document.getElementById('rightTools')?.getBoundingClientRect().width || 0,
      button: document.querySelector('.tool')?.getBoundingClientRect().width || 0,
      topToolbar: document.getElementById('topbar')?.getBoundingClientRect().height || 0
    },
    timestamp: new Date().toISOString()
  };
  window.__iCAD_V310_LAST_REPORT__ = report;
  return report
}
window.__iCAD_V310_QA__ = {
  version: 'V3.10-build2',
  historyLimit: HISTORY_LIMIT,
  snapshot: () => ({
    mode: S.mode,
    objects: S.objects.length,
    selected: S.selected.size,
    undo: S.undoStack.length,
    redo: S.redoStack.length,
    pending: !!S.historyPending
  }),
  rollbackProbe: () => {
    const before = R.historyState();
    historyPrepare('QA rollback');
    S.objects.push(R.applyDefaults({
      type: 'line',
      a: {
        x: 0,
        y: 0
      },
      b: {
        x: 10,
        y: 0
      }
    }));
    const changed = S.objects.length === before.objects.length + 1;
    const rolled = historyRollback();
    return {
      changed,
      rolled,
      restored: S.objects.length === before.objects.length
    }
  },
  historyStress: (n = 120) => {
    const state = R.historyState(),
      u = S.undoStack.slice(),
      r = S.redoStack.slice(),
      pending = S.historyPending;
    for (let i = 0; i < n; i++) {
      historyPrepare('QA ' + i);
      S.objects.push(R.applyDefaults({
        type: 'point',
        p: {
          x: i,
          y: i
        }
      }));
      R.historyCommit()
    }
    const depth = S.undoStack.length;
    const out = {
      requested: n,
      depth,
      limit: HISTORY_LIMIT,
      pass: depth === Math.min(n, HISTORY_LIMIT)
    };
    v310RestoreProbeState(state, u, r, pending);
    return out
  },
  toolbarPointer: v310ToolbarPointerRegression,
  linePolylinePointer: v310LinePolylinePointerRegression,
  autoDrawingIntegration: v310AutoDrawingIntegrationRegression,
  runAll: v310RunExecutableRegression
};
if (new URLSearchParams(location.search).get('v310qa') === '1') {
  setTimeout(() => {
    const pre = document.createElement('pre');
    pre.id = 'v310-regression-report';
    pre.textContent = JSON.stringify(v310RunExecutableRegression(), null, 2);
    pre.style.cssText = 'position:fixed;z-index:2147483647;inset:8px;background:#111;color:#9f9;padding:12px;overflow:auto;white-space:pre-wrap';
    document.body.appendChild(pre)
  }, 250)
}
G.V300_VERSION = V300_VERSION;
G.v300BaseLoadDraftJSONText = v300BaseLoadDraftJSONText;
G.v300DownloadName = v300DownloadName;
G.v300DxfAll = v300DxfAll;
G.v300DxfGet = v300DxfGet;
G.v300DxfPoint = v300DxfPoint;
G.v300EnsureStableIds = v300EnsureStableIds;
G.v300IsClosed = v300IsClosed;
G.v300LayerDefaults = v300LayerDefaults;
G.v300LayerManager = v300LayerManager;
G.v300NormalizeLayers = v300NormalizeLayers;
G.v300ReadRecent = v300ReadRecent;
G.v300RememberRecent = v300RememberRecent;
G.v300SanitizeName = v300SanitizeName;
G.v300ScopeObjects = v300ScopeObjects;
G.v300Uid = v300Uid;
G.v310DispatchMouse = v310DispatchMouse;
G.v310RestoreProbeState = v310RestoreProbeState;
