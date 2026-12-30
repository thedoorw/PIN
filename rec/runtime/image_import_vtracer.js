// REC image import + VTracer contour layer (Apache-2.0, @pixagram/vtracer inline WASM)
// Supplements raw boundary: automatic contour capture from imported images.
// Evidence only: traced paths are candidates, not formal geometry.
let trace = null;
try {
  ({ trace } = await import('./vendor-vtracer-inline.js'));
} catch (err) {
  document.getElementById('vtStatus').textContent =
    'VTracer 載入失敗：' + err.message + '（幾何取代需先有輪廓）';
}

const $ = id => document.getElementById(id);
let last = null;
let lastGeometry = null;

async function handleFile(file) {
  const status = $('vtStatus');
  if (!file) return;
  status.textContent = '讀取影像…';
  const bmp = await createImageBitmap(file);
  const max = 1024, scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const cv = $('vtCanvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(bmp, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  status.textContent = `VTracer 輪廓擷取中（${w}×${h}）…`;
  const t0 = performance.now();
  if (!trace) throw new Error('VTracer 未載入');
  const svg = await Promise.race([trace(img, { preset: 'poster' }),
    new Promise((_, reject) => setTimeout(() =>
      reject(new Error('VTracer 逾時（60 秒）：預覽主機可能封鎖 Worker，請換環境再試')), 60000))]);
  const ms = Math.round(performance.now() - t0);
  const paths = (svg.match(/<path/g) || []).length;
  const colors = new Set([...svg.matchAll(/fill="([^"]+)"/g)].map(m => m[1])).size;
  last = { name: file.name, width: w, height: h, paths, colors, ms, svg };
  $('vtPreview').innerHTML = svg;
  const s = $('vtPreview').querySelector('svg');
  if (s) { s.style.width = '100%'; s.style.height = 'auto'; s.style.background = '#fff'; }
  status.textContent = `完成：${file.name} ${w}×${h}，輪廓 ${paths} 條，顏色 ${colors} 種，${ms}ms。候選證據，非正式幾何。`;
  $('vtDownloadSvg').disabled = false; $('vtDownloadJson').disabled = false;
  window.REC_VTRACER_LAST = { ...last, svg: undefined };
  document.dispatchEvent(new CustomEvent('rec:vtracer-contours', { detail: window.REC_VTRACER_LAST }));
  replaceGeometry(svg, w, h);
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

$('vtFile').addEventListener('change', e => handleFile(e.target.files[0]).catch(err => { $('vtStatus').textContent = '失敗：' + err.message; }));
const drop = $('vtDrop');
drop.addEventListener('dragover', e => { e.preventDefault(); drop.style.outline = '2px dashed #6cf'; });
drop.addEventListener('dragleave', () => drop.style.outline = '');
drop.addEventListener('drop', e => { e.preventDefault(); drop.style.outline = ''; handleFile(e.dataTransfer.files[0]).catch(err => { $('vtStatus').textContent = '失敗：' + err.message; }); });
$('vtDownloadSvg').addEventListener('click', () => last && download('rec-contours.svg', last.svg, 'image/svg+xml'));
$('vtDownloadJson').addEventListener('click', () => last && download('rec-contours.json', JSON.stringify({ ...last, svg: undefined, classification: 'EVIDENCE_ONLY_NOT_FORMAL_GEOMETRY' }, null, 2), 'application/json'));
window.REC_VTRACER = { traceFile: handleFile };

// Contour -> semantic geometry parameters (circle/rect/ellipse/ring/arc/line/
// polygon), stored as parameters with per-shape mask IoU. Candidate evidence.
function replaceGeometry(svg, w, h) {
  const engine = window.RAGeometryReplacement;
  const status = $('geoStatus');
  if (!engine) { status.textContent = '幾何取代引擎未載入。'; return; }
  const t0 = performance.now();
  const contours = engine.parseSvgContours(svg);
  const result = engine.replaceContours(contours);
  const ms = Math.round(performance.now() - t0);
  const geoSvg = engine.shapesToSvg(result.shapes, w, h);
  lastGeometry = { width: w, height: h, ms, svg: geoSvg, ...result };
  $('geoPreview').innerHTML = geoSvg;
  const g = $('geoPreview').querySelector('svg');
  if (g) { g.style.width = '100%'; g.style.height = 'auto'; g.style.background = '#fff'; }
  const sum = result.summary;
  const types = Object.entries(sum.typeCounts).map(([t, n]) => `${t}×${n}`).join('、');
  status.textContent = `完成：輪廓 ${sum.contourCount} 條 → 幾何 ${sum.shapeCount} 件，` +
    `語意取代 ${sum.replacedCount}（${Math.round(sum.replacementRate * 100)}%），自由形 ${sum.freeformCount}，` +
    `面積加權 IoU ${sum.areaWeightedIoU}，${ms}ms。型別：${types}。候選參數，非正式幾何。`;
  $('geoDownloadSvg').disabled = false; $('geoDownloadJson').disabled = false;
  window.REC_GEOMETRY_LAST = { ...lastGeometry, svg: undefined };
  document.dispatchEvent(new CustomEvent('rec:geometry-replaced', { detail: window.REC_GEOMETRY_LAST }));
}
$('geoDownloadSvg').addEventListener('click', () => lastGeometry && download('rec-geometry.svg', lastGeometry.svg, 'image/svg+xml'));
$('geoDownloadJson').addEventListener('click', () => lastGeometry && download('rec-geometry.json',
  JSON.stringify({ ...lastGeometry, svg: undefined }, null, 2), 'application/json'));
