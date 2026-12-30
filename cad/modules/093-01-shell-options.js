// 093-01 Command shell: command/alias tables, history panel, option model,
// currentOptions. Split from 093-command-interaction-v01.js (stmts 2-36).
import { app } from '../platform/core/core.js';
import { S } from '../platform/core/state.js';
import { CI, active, commandEl, historyToggle } from './093-00-context.js';

export const VERSION = 'iCAD Draw & Modify Core v0.8 + Annotation Subsystem';
export const COMMANDS = new Set(['LINE', 'PLINE', 'POLYGON', 'CIRCLE', 'ARC', 'ELLIPSE', 'ELLIPSEARC', 'POINT', 'SPLINE', 'XLINE', 'RECT', 'MOVE', 'COPY', 'ROTATE', 'SCALE', 'MIRROR', 'STRETCH', 'OFFSET', 'TRIM', 'EXTEND', 'JOIN', 'BLEND', 'EXPLODE', 'BREAK', 'BREAKATPOINT', 'DIVIDE', 'FILLET', 'CHAMFER', 'HATCH', 'REVCLOUD', 'ARRAY', 'ARRAYRECT', 'ARRAYPOLAR', 'ARRAYPATH', 'ARRAYEDIT', 'DIMLINEAR', 'DIMALIGNED', 'DIMANGULAR', 'DIMRADIUS', 'DIMDIAMETER', 'DIMARC', 'DIMORDINATE', 'DIMCONTINUE', 'DIMBASELINE', 'TEXT', 'MTEXT', 'LEADER', 'CENTERMARK', 'DIST', 'ID', 'AREA', 'MEASUREGEOM', 'LIST', 'BLOCK', 'INSERT', 'WBLOCK', 'ATTDEF', 'EATTEDIT', 'ATTSYNC', 'BATTMAN', 'BURST']);
export const COMMAND_ALIASES = new Map([
    ['L', 'LINE'],
    ['LINE', 'LINE'],
    ['PL', 'PLINE'],
    ['PLINE', 'PLINE'],
    ['POL', 'POLYGON'],
    ['POLYGON', 'POLYGON'],
    ['C', 'CIRCLE'],
    ['CIRCLE', 'CIRCLE'],
    ['A', 'ARC'],
    ['ARC', 'ARC'],
    ['EL', 'ELLIPSE'],
    ['ELLIPSE', 'ELLIPSE'],
    ['EA', 'ELLIPSEARC'],
    ['ELLIPSEARC', 'ELLIPSEARC'],
    ['PO', 'POINT'],
    ['POINT', 'POINT'],
    ['SPL', 'SPLINE'],
    ['SPLINE', 'SPLINE'],
    ['XL', 'XLINE'],
    ['XLINE', 'XLINE'],
    ['REC', 'RECT'],
    ['RECT', 'RECT'],
    ['RECTANG', 'RECT'],
    ['M', 'MOVE'],
    ['MOVE', 'MOVE'],
    ['CO', 'COPY'],
    ['CP', 'COPY'],
    ['COPY', 'COPY'],
    ['RO', 'ROTATE'],
    ['ROTATE', 'ROTATE'],
    ['SC', 'SCALE'],
    ['SCALE', 'SCALE'],
    ['MI', 'MIRROR'],
    ['MIRROR', 'MIRROR'],
    ['ST', 'STRETCH'],
    ['STRETCH', 'STRETCH'],
    ['O', 'OFFSET'],
    ['OFFSET', 'OFFSET'],
    ['TR', 'TRIM'],
    ['TRIM', 'TRIM'],
    ['EX', 'EXTEND'],
    ['EXTEND', 'EXTEND'],
    ['J', 'JOIN'],
    ['JOIN', 'JOIN'],
    ['BLEND', 'BLEND'],
    ['X', 'EXPLODE'],
    ['EXPLODE', 'EXPLODE'],
    ['BR', 'BREAK'],
    ['BREAK', 'BREAK'],
    ['BPT', 'BREAKATPOINT'],
    ['BREAKPOINT', 'BREAKATPOINT'],
    ['BREAKATPOINT', 'BREAKATPOINT'],
    ['DIV', 'DIVIDE'],
    ['DIVIDE', 'DIVIDE'],
    ['F', 'FILLET'],
    ['FILLET', 'FILLET'],
    ['CHA', 'CHAMFER'],
    ['CHAMFER', 'CHAMFER'],
    ['H', 'HATCH'],
    ['HATCH', 'HATCH'],
    ['HE', 'HATCH'],
    ['HATCHEDIT', 'HATCH'],
    ['REV', 'REVCLOUD'],
    ['REVCLOUD', 'REVCLOUD'],
    ['REVISION', 'REVCLOUD'],
    ['AR', 'ARRAY'],
    ['ARRAY', 'ARRAY'],
    ['ARRAYRECT', 'ARRAYRECT'],
    ['ARRAYPOLAR', 'ARRAYPOLAR'],
    ['ARRAYPATH', 'ARRAYPATH'],
    ['ARRAYEDIT', 'ARRAYEDIT'],
    ['DLI', 'DIMLINEAR'],
    ['DIMLINEAR', 'DIMLINEAR'],
    ['DAL', 'DIMALIGNED'],
    ['DIMALIGNED', 'DIMALIGNED'],
    ['DAN', 'DIMANGULAR'],
    ['DIMANGULAR', 'DIMANGULAR'],
    ['DRA', 'DIMRADIUS'],
    ['DIMRADIUS', 'DIMRADIUS'],
    ['DDI', 'DIMDIAMETER'],
    ['DIMDIAMETER', 'DIMDIAMETER'],
    ['DAR', 'DIMARC'],
    ['DIMARC', 'DIMARC'],
    ['DOR', 'DIMORDINATE'],
    ['DIMORDINATE', 'DIMORDINATE'],
    ['DCO', 'DIMCONTINUE'],
    ['DIMCONTINUE', 'DIMCONTINUE'],
    ['DBA', 'DIMBASELINE'],
    ['DIMBASELINE', 'DIMBASELINE'],
    ['DT', 'TEXT'],
    ['DTEXT', 'TEXT'],
    ['TEXT', 'TEXT'],
    ['T', 'MTEXT'],
    ['MT', 'MTEXT'],
    ['MTEXT', 'MTEXT'],
    ['LE', 'LEADER'],
    ['LEADER', 'LEADER'],
    ['CMARK', 'CENTERMARK'],
    ['CENTERMARK', 'CENTERMARK'],
    ['DI', 'DIST'],
    ['DIST', 'DIST'],
    ['ID', 'ID'],
    ['AA', 'AREA'],
    ['AREA', 'AREA'],
    ['MEASURE', 'MEASUREGEOM'],
    ['MEASUREGEOM', 'MEASUREGEOM'],
    ['LI', 'LIST'],
    ['LIST', 'LIST'],
    ['B', 'BLOCK'],
    ['BLOCK', 'BLOCK'],
    ['-BLOCK', 'BLOCK'],
    ['I', 'INSERT'],
    ['INSERT', 'INSERT'],
    ['-INSERT', 'INSERT'],
    ['WBLOCK', 'WBLOCK'],
    ['ATTDEF', 'ATTDEF'],
    ['-ATTDEF', 'ATTDEF'],
    ['EATTEDIT', 'EATTEDIT'],
    ['ATTEDIT', 'EATTEDIT'],
    ['ATTSYNC', 'ATTSYNC'],
    ['BATTMAN', 'BATTMAN'],
    ['BURST', 'BURST']
  ]);
export const HISTORY_LIMIT_V01 = 120;
export const records = [];
CI.session = null;
CI.internalMode = false;
CI.lastPromptSignature = '';
CI.historyPanel = null;
if (active) {
commandEl.classList.add('icad-command-line-v01');
}
if (active) {
app?.classList?.remove('command-prompt-collapsed');
}
CI.priorPanel = document.getElementById('ICAD_COMMAND_HISTORY_PANEL');
if (active) {
if (CI.priorPanel) CI.priorPanel.remove();
}
if (active) {
CI.historyPanel = document.createElement('div');
}
if (active) {
CI.historyPanel.id = 'ICAD_COMMAND_HISTORY_PANEL';
}
if (active) {
CI.historyPanel.setAttribute('role', 'log');
}
if (active) {
CI.historyPanel.setAttribute('aria-live', 'off');
}
if (active) {
CI.historyPanel.setAttribute('aria-label', 'Command history');
}
if (active) {
commandEl.appendChild(CI.historyPanel);
}
if (active) {
if (historyToggle) { historyToggle.setAttribute('aria-controls', 'ICAD_COMMAND_HISTORY_PANEL');
    historyToggle.setAttribute('aria-expanded', 'false');
    historyToggle.setAttribute('aria-label', '顯示指令歷史') }
}
export function inquiryApi() { return window.__iCAD_INQUIRY_MEASURE_V01__ || null }
function inquiryOptions() { const I = inquiryApi(); if (!CI.session || !I?.isCommand?.(CI.session.command)) return null; return (I.options?.(CI.session) || []).map(d => option(d.canonical, d.shortcut, d.aliases || [], d.enabled !== false, d.transition || d.canonical, d.defaultValue ?? null)) }
export function inquiryApply(r) { if (!r) return false; if (Array.isArray(r.reports))
      for (const q of r.reports) record('response', String(q));
    else if (r.report) record('response', String(r.report)); if (r.error) { CI.setError(r.error); return true } if (r.stage && CI.session) CI.session.stage = r.stage; if (r.finish) { CI.finish(r.message || 'complete'); return true } CI.lastPromptSignature = '';
    CI.syncLegacyTransient();
    CI.render(); return r.consumed !== false }
export function blockCoreApi() { return window.__iCAD_BLOCK_CORE_V01__ || null }
function blockCoreOptions() { const B = blockCoreApi(); if (!CI.session || !B?.isCommand?.(CI.session.command)) return null; return (B.options?.(CI.session) || []).map(d => option(d.canonical, d.shortcut, d.aliases || [], d.enabled !== false, d.transition || d.canonical, d.defaultValue ?? null)) }
export function blockCoreApply(r) { if (!r) return false; if (Array.isArray(r.reports))
      for (const q of r.reports) record('response', String(q));
    else if (r.report) record('response', String(r.report)); if (r.error) { CI.setError(r.error); return true } if (r.stage && CI.session) CI.session.stage = r.stage; if (r.finish) { CI.finish(r.message || 'complete'); return true } CI.lastPromptSignature = '';
    CI.syncLegacyTransient();
    CI.render(); return r.consumed !== false }
export function clonePoint(p) { return p ? { x: Number(p.x), y: Number(p.y) } : null }
export function fmtNum(n, d = 4) { const v = Number(n); return Number.isFinite(v) ? String(Number(v.toFixed(d))) : '0' }
export function fmtPoint(p) { return `${Number(p.x).toFixed(4)},${Number(p.y).toFixed(4)}` }
export function record(kind, text) { const t = String(text ?? ''); if (!t) return;
    records.push({ kind, text: t, time: Date.now() }); if (records.length > HISTORY_LIMIT_V01) records.splice(0, records.length - HISTORY_LIMIT_V01);
    renderHistoryPanel() }
export function renderHistoryPanel() { if (!CI.historyPanel) return;
    CI.historyPanel.replaceChildren(); for (const r of records) { const line = document.createElement('div');
      line.className = 'icad-cli-history-line icad-cli-history-' + r.kind;
      line.textContent = r.text;
      CI.historyPanel.appendChild(line) } CI.historyPanel.scrollTop = CI.historyPanel.scrollHeight }
export function option(canonical, shortcut, aliases = [], enabled = true, transition = '', defaultValue = null) { return { canonical, display: canonical, shortcut: String(shortcut || ''), aliases: [...aliases], enabled: !!enabled, transition: transition || String(canonical || '').toLowerCase(), defaultValue } }
export function selectionOptions() {
    if (!CI.session || CI.session.stage !== 'SELECT') return [];
    const add = CI.session.selectionOp !== 'REMOVE';
    return [
      option('Window', 'W', ['WIN'], true, 'select-window'), option('Crossing', 'C', ['CR', 'CROSS'], true, 'select-crossing'),
      option('All', 'ALL', ['AL'], true, 'select-all'), option('Last', 'L', ['LA'], Number.isInteger(S.lastCreatedIndex) && S.lastCreatedIndex >= 0, 'select-last'),
      option('Previous', 'P', ['PR', 'PREV'], Array.isArray(S.lastSelectionSnapshot) && S.lastSelectionSnapshot.length > 0, 'select-previous'),
      option('Remove', 'R', ['REM'], CI.session.selectionOp !== 'REMOVE', 'select-remove'), option('Add', 'A', ['AD'], !add, 'select-add'),
      option('Undo', 'U', ['UN'], CI.session.selectionSnapshots.length > 0, 'select-undo')
    ]
  }
export function currentOptions() {
    if (!CI.session) return [];
    const s = CI.session,
      inq = inquiryOptions();
    if (inq) return inq;
    const blk = blockCoreOptions();
    if (blk) return blk;
    if (s.stage === 'SELECT') return s.command === 'JOIN' ? CI.v05JoinSelectionOptions(s) : selectionOptions();
    if (s.command === 'LINE' && s.stage === 'NEXT') return [option('Close', 'C', ['CL'], s.points.length >= 3, 'close'), option('Undo', 'U', ['UN'], (s.lineCommittedIds || []).length > 0, 'undo')];
    if (s.command === 'PLINE' && s.stage === 'NEXT') return [option('Arc', 'A', ['AR'], true, 'pline-arc'), option('Close', 'C', ['CL'], s.plineSegments.length >= 2, 'close'), option('Halfwidth', 'H', ['HW'], true, 'pline-halfwidth'), option('Length', 'L', ['LEN'], s.plineSegments.length >= 1, 'pline-length'), option('Undo', 'U', ['UN'], s.plineSegments.length >= 1, 'undo'), option('Width', 'W', ['WI'], true, 'pline-width')];
    if (s.command === 'PLINE' && s.stage === 'ARC_NEXT') return [option('Close', 'C', ['CL'], s.plineSegments.length >= 2, 'close'), option('Halfwidth', 'H', ['HW'], true, 'pline-halfwidth'), option('Line', 'L', ['LI'], true, 'pline-line'), option('Undo', 'U', ['UN'], s.plineSegments.length >= 1, 'undo'), option('Width', 'W', ['WI'], true, 'pline-width')];
    if (s.command === 'POLYGON' && s.stage === 'CENTER') return [option('Edge', 'E', ['ED'], true, 'polygon-edge')];
    if (s.command === 'POLYGON' && s.stage === 'MODE') return [option('Inscribed', 'I', ['IN', 'INSCRIBED'], true, 'polygon-inscribed', 'Inscribed'), option('Circumscribed', 'C', ['CI', 'CIRCUMSCRIBED'], true, 'polygon-circumscribed')];
    if (s.command === 'CIRCLE' && s.stage === 'CIRCLE_CENTER') return [option('3P', '3P', ['THREE'], true, 'circle-3p'), option('2P', '2P', ['TWO'], true, 'circle-2p'), option('Ttr', 'T', ['TTR'], true, 'circle-ttr'), option('TanTanTan', 'A', ['TTT'], true, 'circle-ttt')];
    if (s.command === 'CIRCLE' && s.stage === 'CIRCLE_RADIUS') return [option('Diameter', 'D', ['DIA'], true, 'circle-diameter')];
    if (s.command === 'ARC' && s.stage === 'ARC_START') return [option('Center', 'C', ['CEN'], true, 'arc-center-first')];
    if (s.command === 'ARC' && s.stage === 'ARC_SECOND') return [option('Center', 'C', ['CEN'], true, 'arc-center-after-start'), option('End', 'E', ['END'], true, 'arc-end-first')];
    if (s.command === 'ARC' && s.stage === 'ARC_CENTER_END') return [option('Angle', 'A', ['ANG'], true, 'arc-center-angle'), option('Length', 'L', ['LEN'], true, 'arc-center-length')];
    if (s.command === 'ARC' && s.stage === 'ARC_END_METHOD') return [option('Angle', 'A', ['ANG'], true, 'arc-end-angle'), option('Direction', 'D', ['DIR'], true, 'arc-end-direction'), option('Radius', 'R', ['RAD'], true, 'arc-end-radius')];
    if ((s.command === 'ELLIPSE' || s.command === 'ELLIPSEARC') && s.stage === 'ELLIPSE_AXIS1') return [option('Center', 'C', ['CEN'], true, 'ellipse-center')];
    if ((s.command === 'ELLIPSE' || s.command === 'ELLIPSEARC') && s.stage === 'ELLIPSE_OTHER') return [option('Rotation', 'R', ['ROT'], true, 'ellipse-rotation')];
    if (s.command === 'SPLINE' && s.stage === 'SPLINE_FIRST') return [option('Fit', 'F', ['FIT'], true, 'spline-fit', s.splineMethod), option('Control vertices', 'C', ['CV', 'CONTROL'], true, 'spline-cv')];
    if (s.command === 'SPLINE' && s.stage === 'SPLINE_NEXT') return [option('Close', 'C', ['CL'], s.splinePoints.length >= 3, 'spline-close'), option('Undo', 'U', ['UN'], s.splinePoints.length > 0, 'spline-undo')];
    if (s.command === 'XLINE' && s.stage === 'XLINE_FIRST') return [option('Hor', 'H', ['HOR'], true, 'xline-hor'), option('Ver', 'V', ['VER'], true, 'xline-ver'), option('Ang', 'A', ['ANG'], true, 'xline-ang'), option('Bisect', 'B', ['BI'], true, 'xline-bisect'), option('Offset', 'O', ['OFF'], true, 'xline-offset')];
    if (s.command === 'XLINE' && s.stage === 'XLINE_ANGLE') return [option('Reference', 'R', ['REF'], true, 'xline-reference')];
    if (s.command === 'XLINE' && s.stage === 'XLINE_OFFSET_DISTANCE') return [option('Through', 'T', ['TH'], true, 'xline-through')];
    if (s.command === 'RECT' && s.stage === 'RECT_FIRST') return [option('Chamfer', 'C', ['CHA'], true, 'rect-chamfer'), option('Fillet', 'F', ['FIL'], true, 'rect-fillet'), option('Width', 'W', ['WI'], true, 'rect-width')];
    if (s.command === 'RECT' && s.stage === 'RECT_SECOND') return [option('Area', 'A', ['AR'], true, 'rect-area'), option('Dimensions', 'D', ['DIM'], true, 'rect-dimensions'), option('Rotation', 'R', ['ROT'], true, 'rect-rotation')];
    if (s.command === 'RECT' && s.stage === 'RECT_AREA_MODE') return [option('Length', 'L', ['LEN'], true, 'rect-area-length', 'Length'), option('Width', 'W', ['WI'], true, 'rect-area-width')];
    if (s.command === 'OFFSET' && s.stage === 'OFFSET_DISTANCE') return [option('Through', 'T', ['TH'], true, 'offset-through'), option('Erase', 'E', ['ER'], true, 'offset-erase'), option('Layer', 'L', ['LA'], true, 'offset-layer')];
    if (s.command === 'OFFSET' && s.stage === 'OFFSET_ERASE') return [option('Yes', 'Y', ['YES'], true, 'offset-erase-yes', s.offsetErase ? 'Yes' : 'No'), option('No', 'N', ['NO'], true, 'offset-erase-no')];
    if (s.command === 'OFFSET' && s.stage === 'OFFSET_LAYER') return [option('Current', 'C', ['CUR'], true, 'offset-layer-current', s.offsetLayerMode), option('Source', 'S', ['SRC'], true, 'offset-layer-source')];
    if (s.command === 'OFFSET' && s.stage === 'OFFSET_SELECT') return [option('Exit', 'E', ['X'], true, 'offset-exit'), option('Undo', 'U', ['UN'], s.offsetChanged > 0, 'offset-undo')];
    if (s.command === 'OFFSET' && s.stage === 'OFFSET_SIDE') return [option('Exit', 'E', ['X'], true, 'offset-exit'), ...(s.offsetMultiple ? [] : [option('Multiple', 'M', ['MU'], true, 'offset-multiple')]), option('Undo', 'U', ['UN'], s.offsetChanged > 0, 'offset-undo')];
    if (['TRIM', 'EXTEND'].includes(s.command) && ['TRIM_BOUNDARY', 'EXTEND_BOUNDARY'].includes(s.stage)) return [option('All', 'A', ['ALL'], true, 'te-all'), option('Fence', 'F', ['FENCE'], true, 'te-fence'), option('Crossing', 'C', ['CR', 'CROSSING'], true, 'te-cross'), option('Mode', 'M', ['MO'], true, 'te-mode', CI.teGetTrimExtendMode() ? 'Quick' : 'Standard'), option('Edge', 'E', ['ED'], true, 'te-edge', s.edgeMode ? 'Extend' : 'No extend')];
    if (['TRIM', 'EXTEND'].includes(s.command) && ['TRIM_TARGET', 'EXTEND_TARGET'].includes(s.stage)) { const a = [option('Cutting edges', 'T', ['CE', 'CUTTING', 'CUTTINGEDGES'], true, 'te-cutting'), option('Fence', 'F', ['FENCE'], true, 'te-fence'), option('Crossing', 'C', ['CR', 'CROSSING'], true, 'te-cross'), option('Mode', 'M', ['MO'], true, 'te-mode', CI.teGetTrimExtendMode() ? 'Quick' : 'Standard')]; if (!CI.teGetTrimExtendMode()) a.push(option('Edge', 'E', ['ED'], true, 'te-edge', s.edgeMode ? 'Extend' : 'No extend')); if (s.command === 'TRIM') a.push(option('Erase', 'R', ['ER', 'ERASE'], true, 'te-erase'));
      a.push(option('Undo', 'U', ['UN'], s.teChanged > 0, 'te-undo'), option('Redo', 'D', ['REDO'], s.teRedoAvailable > 0, 'te-redo')); return a }
    if (['TRIM', 'EXTEND'].includes(s.command) && s.stage === 'TE_EDGE') return [option('Extend', 'E', ['EX', 'YES'], true, 'te-edge-extend', s.edgeMode ? 'Extend' : 'No extend'), option('No extend', 'N', ['NO', 'NONE'], true, 'te-edge-no')];
    if (['TRIM', 'EXTEND'].includes(s.command) && s.stage === 'TE_MODE') return [option('Quick', 'Q', ['QUICK'], true, 'te-mode-quick', CI.teGetTrimExtendMode() ? 'Quick' : 'Standard'), option('Standard', 'S', ['STANDARD'], true, 'te-mode-standard')];
    if (['TRIM', 'EXTEND'].includes(s.command) && s.stage === 'TE_FENCE') return [option('Undo point', 'U', ['UNDO'], (s.teFencePoints || []).length > 0, 'te-fence-undo')];
    if (s.command === 'ROTATE' && s.stage === 'ANGLE') return [option('Copy', 'C', ['CO'], true, 'transform-copy'), option('Reference', 'R', ['REF'], true, 'rotate-reference')];
    if (s.command === 'SCALE' && s.stage === 'FACTOR') return [option('Copy', 'C', ['CO'], true, 'transform-copy'), option('Reference', 'R', ['REF'], true, 'scale-reference')];
    if (s.command === 'MIRROR' && s.stage === 'MIRROR_ERASE') return [option('Yes', 'Y', ['YES'], true, 'mirror-yes'), option('No', 'N', ['NO'], true, 'mirror-no', 'No')];
    if (s.command === 'BLEND' && ['BLEND_FIRST', 'BLEND_SECOND'].includes(s.stage)) return [option('Continuity', 'C', ['CON'], true, 'blend-continuity', s.blendContinuity === 'SMOOTH' ? 'Smooth' : 'Tangent')];
    if (s.command === 'BLEND' && s.stage === 'BLEND_CONTINUITY') return [option('Tangent', 'T', ['TAN'], true, 'blend-tangent', s.blendContinuity === 'SMOOTH' ? 'Smooth' : 'Tangent'), option('Smooth', 'S', ['SM'], true, 'blend-smooth')];
    if (s.command === 'BREAK' && s.stage === 'BREAK_SECOND') return [option('First', 'F', ['FIRST'], true, 'break-first')];
    if (s.command === 'FILLET' && ['FILLET_FIRST', 'FILLET_SECOND'].includes(s.stage)) return [option('Undo', 'U', ['UN'], s.localGeometrySnapshots.length > 0 || s.stage === 'FILLET_SECOND', 'modify-local-undo'), option('Polyline', 'P', ['PL'], s.stage === 'FILLET_FIRST', 'fillet-polyline'), option('Radius', 'R', ['RAD'], true, 'fillet-radius'), option('Trim', 'T', ['TR'], true, 'fillet-trim'), option('Multiple', 'M', ['MU'], true, 'fillet-multiple')];
    if (s.command === 'FILLET' && s.stage === 'FILLET_TRIM') return [option('Trim', 'T', ['TRIM'], true, 'fillet-trim-yes'), option('No trim', 'N', ['NOTRIM', 'NO'], true, 'fillet-trim-no', s.trimMode ? 'Trim' : 'No trim')];
    if (s.command === 'CHAMFER' && ['CHAMFER_FIRST', 'CHAMFER_SECOND'].includes(s.stage)) return [option('Undo', 'U', ['UN'], s.localGeometrySnapshots.length > 0 || s.stage === 'CHAMFER_SECOND', 'modify-local-undo'), option('Polyline', 'P', ['PL'], s.stage === 'CHAMFER_FIRST', 'chamfer-polyline'), option('Distance', 'D', ['DIS'], true, 'chamfer-distance'), option('Angle', 'A', ['ANG'], true, 'chamfer-angle'), option('Trim', 'T', ['TR'], true, 'chamfer-trim'), option('Method', 'E', ['ME', 'METH'], true, 'chamfer-method'), option('Multiple', 'M', ['MU'], true, 'chamfer-multiple')];
    if (s.command === 'CHAMFER' && s.stage === 'CHAMFER_TRIM') return [option('Trim', 'T', ['TRIM'], true, 'chamfer-trim-yes'), option('No trim', 'N', ['NOTRIM', 'NO'], true, 'chamfer-trim-no', s.trimMode ? 'Trim' : 'No trim')];
    if (s.command === 'CHAMFER' && s.stage === 'CHAMFER_METHOD') return [option('Distance', 'D', ['DIS'], true, 'chamfer-method-distance', s.chamferMethod), option('Angle', 'A', ['ANG'], true, 'chamfer-method-angle')];
    if (s.command === 'HATCH') {
      if (['HATCH_PICK', 'HATCH_CONFIRM'].includes(s.stage)) return [option('Select objects', 'S', ['SO', 'SELECT'], true, 'hatch-select'), option('Pattern', 'P', ['PAT'], true, 'hatch-pattern'), option('Properties', 'R', ['PROP', 'PR'], true, 'hatch-properties'), option('Island', 'I', ['IS'], true, 'hatch-island'), option('Associative', 'A', ['AS', 'ASSOC'], true, 'hatch-assoc'), option('Origin', 'O', ['OR'], true, 'hatch-origin')];
      if (s.stage === 'HATCH_PATTERN') return [option('SOLID', 'S', ['SOL'], true, 'hatch-pattern-solid'), option('ANSI31', 'A', ['ANSI'], true, 'hatch-pattern-ansi31'), option('User', 'U', ['USER'], true, 'hatch-pattern-user'), option('Gradient', 'G', ['GRAD'], true, 'hatch-pattern-gradient')];
      if (s.stage === 'HATCH_PROPERTIES') return [option('Pattern', 'P', ['PAT'], true, 'hatch-pattern'), option('Angle', 'A', ['ANG'], true, 'hatch-angle'), option('Scale', 'S', ['SC'], true, 'hatch-scale'), option('Spacing', 'P', ['SP'], true, 'hatch-spacing'), option('Color', 'C', ['COL'], true, 'hatch-color'), option('Transparency', 'T', ['TR'], true, 'hatch-transparency'), option('Island', 'I', ['IS'], true, 'hatch-island'), option('Associative', 'O', ['AS', 'ASSOC'], true, 'hatch-assoc'), option('Origin', 'R', ['OR'], true, 'hatch-origin')];
      if (s.stage === 'HATCH_ISLAND') return [option('Normal', 'N', ['NOR'], true, 'hatch-island-normal', s.hatchIsland), option('Outer', 'O', ['OUT'], true, 'hatch-island-outer'), option('Ignore', 'I', ['IGN'], true, 'hatch-island-ignore')];
      if (s.stage === 'HATCH_ASSOC') return [option('Yes', 'Y', ['ON', 'YES'], true, 'hatch-assoc-on', s.hatchAssociative ? 'Yes' : 'No'), option('No', 'N', ['OFF', 'NO'], true, 'hatch-assoc-off')];
    }
    if (['ARRAY', 'ARRAYRECT', 'ARRAYPOLAR', 'ARRAYPATH'].includes(s.command)) {
      if (s.stage === 'ARRAY_TYPE') return [option('Rectangular', 'R', ['RECT', 'RECTANGULAR'], true, 'array-type-rect'), option('Polar', 'P', ['POL', 'POLAR'], true, 'array-type-polar'), option('Path', 'A', ['PATH'], true, 'array-type-path')];
      if (s.stage === 'ARRAY_CONFIG') { const a = [option('Associative', 'A', ['ASSOC'], true, 'array-assoc', s.arrayAssociative ? 'Yes' : 'No'), option('Base point', 'B', ['BASE'], true, 'array-base')]; if (s.arrayType === 'RECT') a.push(option('Count', 'C', ['COUNT'], true, 'array-count'), option('Spacing', 'S', ['SPACE', 'SPACING'], true, 'array-spacing'), option('Unit cell', 'U', ['UNIT', 'CELL'], true, 'array-unit-cell'), option('Total', 'T', ['TOTAL'], true, 'array-total'), option('Rows', 'R', ['ROW'], true, 'array-rows'), option('Columns', 'O', ['COL', 'COLUMNS'], true, 'array-cols')); if (s.arrayType === 'POLAR') a.push(option('Items', 'I', ['ITEM'], true, 'array-items'), option('Angle between', 'B', ['BETWEEN'], true, 'array-between'), option('Fill angle', 'F', ['FILL'], true, 'array-fill'), option('Rows', 'W', ['ROW', 'ROWS'], true, 'array-polar-rows'), option('Row total', 'T', ['ROWTOTAL'], true, 'array-polar-row-total'), option('Rotate items', 'R', ['ROTATE'], true, 'array-rotate')); if (s.arrayType === 'PATH') a.push(option('Method', 'M', ['METHOD'], true, 'array-method'), option('Items', 'I', ['ITEM'], true, 'array-items'), option('Spacing', 'S', ['SPACE'], true, 'array-path-spacing'), option('Tangent direction', 'T', ['TANGENT', 'TAN'], true, 'array-tangent'), option('Rows', 'R', ['ROW', 'ROWS'], true, 'array-path-rows'), option('Row total', 'O', ['ROWTOTAL'], true, 'array-path-row-total'), option('Align items', 'L', ['ALIGN'], true, 'array-align')); return a }
      if (s.stage === 'ARRAY_ASSOC') return [option('Yes', 'Y', ['ON', 'YES'], true, 'array-assoc-on', s.arrayAssociative ? 'Yes' : 'No'), option('No', 'N', ['OFF', 'NO'], true, 'array-assoc-off')];
      if (s.stage === 'ARRAY_METHOD') return [option('Divide', 'D', ['DIV'], true, 'array-method-divide', s.arrayMethod), option('Measure', 'M', ['MEA'], true, 'array-method-measure')];
      if (s.stage === 'ARRAY_ROTATE') return [option('Yes', 'Y', ['ON', 'YES'], true, 'array-rotate-on', s.arrayRotateItems ? 'Yes' : 'No'), option('No', 'N', ['OFF', 'NO'], true, 'array-rotate-off')];
      if (s.stage === 'ARRAY_ALIGN') return [option('Yes', 'Y', ['ON', 'YES'], true, 'array-align-on', s.arrayAlignItems ? 'Yes' : 'No'), option('No', 'N', ['OFF', 'NO'], true, 'array-align-off')];
    }
    if (s.command === 'ARRAYEDIT' && s.stage === 'ARRAYEDIT_CONFIRM') return [option('Accept', 'A', ['YES', 'COMMIT'], true, 'arrayedit-accept', 'Accept'), option('Cancel', 'C', ['NO', 'DISCARD'], true, 'arrayedit-cancel')];
    if (s.command === 'ARRAYEDIT' && s.stage === 'ARRAYEDIT_ROTATE') return [option('Yes', 'Y', ['ON', 'YES'], true, 'arrayedit-rotate-on'), option('No', 'N', ['OFF', 'NO'], true, 'arrayedit-rotate-off')];
    if (s.command === 'ARRAYEDIT' && s.stage === 'ARRAYEDIT_ALIGN') return [option('Yes', 'Y', ['ON', 'YES'], true, 'arrayedit-align-on'), option('No', 'N', ['OFF', 'NO'], true, 'arrayedit-align-off')];
    if (s.command === 'ARRAYEDIT' && s.stage === 'ARRAYEDIT_METHOD') return [option('Divide', 'D', ['DIV'], true, 'arrayedit-method-divide'), option('Measure', 'M', ['MEA'], true, 'arrayedit-method-measure')];
    if (s.command === 'ARRAYEDIT' && s.stage === 'ARRAYEDIT_CONFIG') { const o = S.objects[s.arrayEditIndex],
        t = o?.arrayType,
        a = []; if (t === 'RECT') a.push(option('Rows', 'R', ['ROW'], true, 'arrayedit-rows'), option('Columns', 'C', ['COL'], true, 'arrayedit-cols'), option('Spacing', 'S', ['SPACE'], true, 'arrayedit-spacing'), option('Base point', 'B', ['BASE'], true, 'arrayedit-base')); if (t === 'POLAR') a.push(option('Items', 'I', ['ITEM'], true, 'arrayedit-items'), option('Fill angle', 'F', ['FILL'], true, 'arrayedit-fill'), option('Angle between', 'A', ['BETWEEN'], true, 'arrayedit-between'), option('Rows', 'W', ['ROW', 'ROWS'], true, 'arrayedit-rows'), option('Row spacing', 'S', ['ROWSPACE'], true, 'arrayedit-row-spacing'), option('Row total', 'T', ['ROWTOTAL'], true, 'arrayedit-row-total'), option('Rotate items', 'R', ['ROTATE'], true, 'arrayedit-rotate'), option('Center', 'C', ['CENTER'], true, 'arrayedit-center'), option('Base point', 'B', ['BASE'], true, 'arrayedit-base')); if (t === 'PATH') a.push(option('Method', 'M', ['METHOD'], true, 'arrayedit-method'), option('Items', 'I', ['ITEM'], true, 'arrayedit-items'), option('Spacing', 'S', ['SPACE'], true, 'arrayedit-path-spacing'), option('Rows', 'R', ['ROW', 'ROWS'], true, 'arrayedit-rows'), option('Row spacing', 'W', ['ROWSPACE'], true, 'arrayedit-row-spacing'), option('Row total', 'T', ['ROWTOTAL'], true, 'arrayedit-row-total'), option('Align items', 'A', ['ALIGN'], true, 'arrayedit-align')); return a }
    if ((s.command === 'DIMLINEAR' || s.command === 'DIMALIGNED') && s.stage === 'DIM_LINEAR_LOCATION') { const a = [option('Mtext', 'M', ['MTEXT'], true, 'dim-linear-mtext'), option('Text', 'T', ['TXT'], true, 'dim-linear-text'), option('Angle', 'A', ['ANG'], true, 'dim-linear-angle')]; if (s.command === 'DIMLINEAR') a.push(option('Horizontal', 'H', ['HOR'], true, 'dim-linear-horizontal', s.dimAxis), option('Vertical', 'V', ['VER'], true, 'dim-linear-vertical'), option('Rotated', 'R', ['ROT'], true, 'dim-linear-rotated')); return a }
    if (s.command === 'DIMANGULAR' && s.stage === 'DIM_ANGULAR_LOCATION') return [option('Mtext', 'M', ['MTEXT'], true, 'dim-target-mtext'), option('Text', 'T', ['TXT'], true, 'dim-target-text'), option('Angle', 'A', ['ANG'], true, 'dim-target-angle'), option('Quadrant', 'Q', ['QUAD'], true, 'dim-angular-quadrant')];
    if ((s.command === 'DIMRADIUS' || s.command === 'DIMDIAMETER') && s.stage === 'DIM_RADIAL_LOCATION') return [option('Mtext', 'M', ['MTEXT'], true, 'dim-target-mtext'), option('Text', 'T', ['TXT'], true, 'dim-target-text'), option('Angle', 'A', ['ANG'], true, 'dim-target-angle')];
    if (s.command === 'DIMORDINATE' && s.stage === 'DIM_ORDINATE_LEADER') return [option('Xdatum', 'X', ['XDATA', 'XDATUM'], true, 'dim-ordinate-x', s.dimOrdinateAxis || 'Auto'), option('Ydatum', 'Y', ['YDATA', 'YDATUM'], true, 'dim-ordinate-y')];
    if (['DIMCONTINUE', 'DIMBASELINE'].includes(s.command) && s.stage === 'DIM_CHAIN_NEXT') return [option('Undo', 'U', ['UN'], s.dimCreated > 0, 'dim-undo'), option('Select', 'S', ['SEL'], true, 'dim-chain-select')];
    if (s.command === 'REVCLOUD') {
      if (['REV_RECT_FIRST', 'REV_RECT_SECOND', 'REV_POLY_FIRST', 'REV_POLY_NEXT', 'REV_FREEHAND_READY', 'REV_OBJECT', 'REV_MODIFY_SELECT', 'REV_MODIFY'].includes(s.stage)) return [option('Arc length', 'A', ['AR', 'ARC'], true, 'rev-arc'), option('Object', 'O', ['OBJ'], s.stage !== 'REV_MODIFY', 'rev-object'), option('Polygonal', 'P', ['POLY'], s.stage !== 'REV_MODIFY', 'rev-polygonal'), option('Rectangular', 'R', ['RECT'], s.stage !== 'REV_MODIFY', 'rev-rectangular'), option('Freehand', 'F', ['FREE'], s.stage !== 'REV_MODIFY', 'rev-freehand'), option('Style', 'S', ['ST'], true, 'rev-style'), option('Reverse', 'V', ['REV'], true, 'rev-reverse'), option('Modify', 'M', ['MOD'], s.stage !== 'REV_MODIFY', 'rev-modify'), ...(s.stage === 'REV_POLY_NEXT' ? [option('Undo', 'U', ['UN'], s.revPath.length > 1, 'rev-undo')] : [])];
      if (s.stage === 'REV_STYLE') return [option('Normal', 'N', ['NOR'], true, 'rev-style-normal', s.revStyle), option('Calligraphy', 'C', ['CAL'], true, 'rev-style-calligraphy')];
    }

    if (s.command === 'TEXT' && s.stage === 'TEXT_INSERT') return [option('Justify', 'J', ['JUSTIFY'], true, 'text-justify'), option('Style', 'S', ['STYLE'], true, 'text-style')];
    if (s.command === 'TEXT' && s.stage === 'TEXT_JUSTIFY') return ['Left', 'Center', 'Right', 'Align', 'Middle', 'Fit', 'TL', 'TC', 'TR', 'ML', 'MC', 'MR', 'BL', 'BC', 'BR'].map(x => option(x, x, [], true, 'text-just-' + x.toUpperCase()));
    if (s.command === 'TEXT' && s.stage === 'TEXT_CONTENT') return [option('Undo', 'U', ['UN'], s.createdIndices.length > 0, 'annotation-undo')];
    if (s.command === 'MTEXT' && s.stage === 'MTEXT_FIRST') return [option('Style', 'S', ['STYLE'], true, 'mtext-style')];
    if (s.command === 'LEADER' && s.stage === 'LEADER_NEXT') return [option('Annotation', 'A', ['AN'], (s.leaderPoints || []).length >= 2, 'leader-annotation'), option('Format', 'F', ['FOR'], true, 'leader-format'), option('Undo', 'U', ['UN'], (s.leaderPoints || []).length > 1, 'leader-undo')];
    if (s.command === 'LEADER' && s.stage === 'LEADER_FORMAT') return [option('Straight', 'S', ['STRAIGHT'], true, 'leader-straight', s.leaderPathType), option('Spline', 'SP', ['SPLINE'], true, 'leader-spline'), option('Arrow', 'A', ['ARROW'], true, 'leader-arrow', s.leaderArrowEnabled ? 'Arrow' : 'None'), option('None', 'N', ['NOARROW'], true, 'leader-noarrow')];
    if (s.command === 'LEADER' && s.stage === 'LEADER_TEXT') return [option('None', 'N', ['NOANNOTATION'], true, 'leader-none-annotation')];
    return []
  }
