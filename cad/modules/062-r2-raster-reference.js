// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADRegisterCommandModule,
  activeEditObjects,
  applyLineType,
  bitmapCache,
  bitmapImage,
  bringFront,
  cloneObj,
  ctx,
  currentLayoutObjects,
  dist,
  historyPrepare,
  icadStorage,
  log,
  menuDefs,
  objectColor,
  rotatePoint,
  scalePoint,
  scr,
  selectNone,
  sendBack,
  showHelpPanel
} from '../platform/core/core.js';

(() => {
  'use strict';
  const R2 = 'iCAD 3.2 R2 AutoCAD Raster Reference';
  let imageFrameModeR2 = Number(icadStorage?.getItem?.('icad.imageFrameModeR2') ?? 2);
  if (![0, 1, 2].includes(imageFrameModeR2)) imageFrameModeR2 = 2;
  let r2Exporting = false,
    r2FilePurpose = 'attach',
    r2RelinkIndex = null,
    r2RelinkOwnerKey = '';
  const attach = {
    data: null,
    name: '',
    naturalW: 0,
    naturalH: 0,
    pathType: 'RELATIVE',
    pointOnScreen: true,
    scaleOnScreen: true,
    rotationOnScreen: false,
    x: 0,
    y: 0,
    scale: 100,
    rotationDeg: 0,
    stage: 'idle',
    insert: null
  };
  S.bitmapDefaultOpacity = 1;
  S.bitmapFitMode = 'FIT';
  S.imageFrameVisible = imageFrameModeR2 > 0;
  const clamp = (n, a, b) => Math.max(a, Math.min(b, Number(n) || 0));
  const r2Esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  } [c]));

  function activeRasterObjects() {
    return typeof activeEditObjects === 'function' ? activeEditObjects() : S.objects
  }

  function activeRasterOwnerKey() {
    const doc = window.__iCAD_DOCUMENT_MANAGER_V01__?.activeDocument?.id || 'SINGLE',
      arr = activeRasterObjects();
    if (arr === S.objects) return `${doc}|MODEL`;
    const lay = S.layouts?.items?.[S.layouts?.current];
    return `${doc}|LAYOUT:${lay?.layoutId||lay?.name||S.layouts?.current||''}`
  }

  function rasterDocumentState() {
    return {
      imageFrameMode: imageFrameModeR2
    }
  }

  function imageRatio(o) {
    const nw = Number(o?.naturalW || attach.naturalW || 0),
      nh = Number(o?.naturalH || attach.naturalH || 0);
    return nw > 0 && nh > 0 ? nh / nw : 1
  }

  function normalizeImageObject(o) {
    if (!o || o.type !== 'image') return o;
    const oldW = Math.abs(Number(o.b?.x) - Number(o.a?.x)),
      oldH = Math.abs(Number(o.b?.y) - Number(o.a?.y));
    if (!o.a) o.a = {
      x: 0,
      y: 0
    };
    if (!Number.isFinite(o.imageWidth) || o.imageWidth <= 0) o.imageWidth = oldW || Math.max(.001, oldH / (imageRatio(o) || 1)) || 100;
    if (!Number.isFinite(o.imageHeight) || o.imageHeight <= 0) o.imageHeight = o.imageWidth * imageRatio(o);
    if (!Number.isFinite(o.rotation)) o.rotation = 0;
    if (!Number.isFinite(o.brightness)) o.brightness = 50;
    if (!Number.isFinite(o.contrast)) o.contrast = 50;
    if (!Number.isFinite(o.fade)) o.fade = 0;
    if (typeof o.transparentBackground !== 'boolean') o.transparentBackground = false;
    if (typeof o.showImage !== 'boolean') o.showImage = true;
    if (!o.pathType) o.pathType = 'RELATIVE';
    if (!o.externalPath) o.externalPath = o.name || '';
    if (!o.color) o.color = 'BYLAYER';
    if (!o.linetype) o.linetype = 'BYLAYER';
    if (o.lw == null) o.lw = 'BYLAYER';
    o.opacity = 1;
    o.fit = 'UNIFORM';
    o.b = {
      x: o.a.x + o.imageWidth,
      y: o.a.y + o.imageHeight
    };
    return o
  }

  function imageAxes(o) {
    const a = Number(o.rotation) || 0;
    return {
      u: {
        x: Math.cos(a),
        y: Math.sin(a)
      },
      v: {
        x: -Math.sin(a),
        y: Math.cos(a)
      }
    }
  }

  function imageCorners(o) {
    normalizeImageObject(o);
    const {
      u,
      v
    } = imageAxes(o), p0 = cloneObj(o.a), w = o.imageWidth, h = o.imageHeight, p1 = {
      x: p0.x + u.x * w,
      y: p0.y + u.y * w
    }, p3 = {
      x: p0.x + v.x * h,
      y: p0.y + v.y * h
    }, p2 = {
      x: p1.x + v.x * h,
      y: p1.y + v.y * h
    };
    return [p0, p1, p2, p3]
  }

  function imageBounds(o) {
    const c = imageCorners(o),
      xs = c.map(p => p.x),
      ys = c.map(p => p.y);
    return {
      minx: Math.min(...xs),
      miny: Math.min(...ys),
      maxx: Math.max(...xs),
      maxy: Math.max(...ys)
    }
  }

  function imagePreviewGeometry(o) {
    if (o !== S.temp || String(S.mode).toUpperCase() !== 'IMAGEATTACH' || !attach.insert) return null;
    const ratio = imageRatio(o),
      cursor = o.b || attach.insert;
    if (attach.stage === 'scale') {
      const w = Math.max(.001, dist(attach.insert, cursor));
      return {
        a: attach.insert,
        w,
        h: w * ratio,
        rotation: attach.rotationDeg * Math.PI / 180
      }
    }
    if (attach.stage === 'rotation') {
      const w = Math.max(.001, attach.scale),
        ang = Math.atan2(cursor.y - attach.insert.y, cursor.x - attach.insert.x);
      return {
        a: attach.insert,
        w,
        h: w * ratio,
        rotation: ang
      }
    }
    return null
  }

  function drawRasterReference(o, hi = false, render = {
    ctx,
    scale: S.view.s,
    screen: true,
    origin: {
      x: 0,
      y: 0
    }
  }) {
    normalizeImageObject(o);
    const rc = render.ctx,
      s = render.scale || 1,
      screen = render.screen !== false,
      origin = render.origin || {
        x: 0,
        y: 0
      },
      preview = imagePreviewGeometry(o),
      a = preview?.a || o.a,
      w = preview?.w || o.imageWidth,
      h = preview?.h || o.imageHeight,
      rotation = preview?.rotation ?? o.rotation;
    const A = screen ? scr(a) : {
      x: (a.x - origin.x) * s,
      y: (a.y - origin.y) * s
    };
    const img = bitmapImage(o.src);
    rc.save();
    rc.translate(A.x, A.y);
    rc.rotate(rotation);
    if (o.showImage !== false) {
      if (!o.transparentBackground) {
        rc.fillStyle = '#fff';
        rc.fillRect(0, 0, w * s, h * s)
      }
      if (img && img.complete && img.naturalWidth) {
        const br = clamp(o.brightness ?? 50, 0, 100) / 50,
          ct = clamp(o.contrast ?? 50, 0, 100) / 50;
        rc.filter = `brightness(${br}) contrast(${ct})`;
        rc.globalAlpha = 1 - clamp(o.fade ?? 0, 0, 100) / 100;
        rc.drawImage(img, 0, 0, w * s, h * s);
        rc.filter = 'none';
        rc.globalAlpha = 1
      } else {
        rc.fillStyle = 'rgba(80,150,210,.12)';
        rc.fillRect(0, 0, w * s, h * s)
      }
    }
    const showFrame = hi || (screen ? ((!r2Exporting && imageFrameModeR2 > 0) || (r2Exporting && imageFrameModeR2 === 1)) : imageFrameModeR2 === 1);
    if (showFrame) {
      rc.beginPath();
      rc.lineWidth = hi ? 1.2 : Math.max(.5, R.resolveLineweight(o) * s);
      rc.strokeStyle = hi ? '#4fa8ff' : objectColor(o);
      if (hi) rc.setLineDash([]);
      else applyLineType(rc, o, s);
      rc.strokeRect(0, 0, w * s, h * s);
      rc.setLineDash([])
    }
    rc.restore()
  }
  const drawImageBase = R.drawImageOrWipeout;
  R.drawImageOrWipeout = function (o, hi = false) {
    if (o?.type === 'image') return drawRasterReference(o, hi);
    return drawImageBase(o, hi)
  };
  const drawObjBaseR2 = R.drawObj;
  R.drawObj = function (o, hi = false) {
    if (o?.type !== 'image') return drawObjBaseR2(o, hi);
    if (!R.isObjectVisible(o)) return;
    R.applyDefaults(o);
    if (G.viewportCulled?.(o)) return;
    ctx.save();
    drawRasterReference(o, hi);
    ctx.restore()
  };
  const bboxBaseR2 = R.bbox;
  R.bbox = function (o) {
    return o?.type === 'image' ? imageBounds(o) : bboxBaseR2(o)
  };
  const gripBaseR2 = R.v31GripPoints;
  R.v31GripPoints = function (o) {
    if (o?.type !== 'image') return gripBaseR2(o);
    return imageCorners(o).map((p, index) => ({
      p: cloneObj(p),
      kind: 'image-corner',
      index,
      key: 'imageCorner'
    }))
  };
  R.layoutObjectGripPoints = R.v31GripPoints;

  function resizeImageFromCorner(o, index, p) {
    normalizeImageObject(o);
    const c = imageCorners(o),
      opp = (index + 2) % 4,
      anchor = c[opp],
      ratio = imageRatio(o),
      diag = Math.max(.001, dist(anchor, p)),
      w = diag / Math.sqrt(1 + ratio * ratio),
      h = w * ratio,
      {
        u,
        v
      } = imageAxes(o);
    let a;
    if (index === 0) a = {
      x: anchor.x - u.x * w - v.x * h,
      y: anchor.y - u.y * w - v.y * h
    };
    else if (index === 1) a = {
      x: anchor.x - v.x * h,
      y: anchor.y - v.y * h
    };
    else if (index === 2) a = cloneObj(anchor);
    else a = {
      x: anchor.x - u.x * w,
      y: anchor.y - u.y * w
    };
    o.a = a;
    o.imageWidth = w;
    o.imageHeight = h;
    o.b = {
      x: a.x + w,
      y: a.y + h
    };
    return o
  }
  const updateModelGripBaseR2 = R.updateModelGripDrag;
  R.updateModelGripDrag = function (p) {
    if (S.modelGripDrag) {
      const original = S.modelGripDrag.original,
        g = S.modelGripDrag.grip;
      if (original?.type === 'image' && g?.kind === 'image-corner') {
        S.objects[S.modelGripDrag.index] = resizeImageFromCorner(cloneObj(original), g.index, p);
        return
      }
    }
    return updateModelGripBaseR2(p)
  };
  const updateLayoutGripBaseR2 = R.updateLayoutGripDrag;
  R.updateLayoutGripDrag = function (p) {
    if (S.layoutGripDrag) {
      const original = S.layoutGripDrag.original,
        g = S.layoutGripDrag.grip;
      if (original?.type === 'image' && g?.kind === 'image-corner') {
        currentLayoutObjects()[S.layoutGripDrag.index] = resizeImageFromCorner(cloneObj(original), g.index, p);
        return
      }
    }
    return updateLayoutGripBaseR2(p)
  };
  const scaleObjBaseR2 = R.scaleObj;
  R.scaleObj = function (o, c, f) {
    if (o?.type !== 'image') return scaleObjBaseR2(o, c, f);
    normalizeImageObject(o);
    const q = cloneObj(o);
    q.a = scalePoint(q.a, c, f);
    q.imageWidth = Math.max(.001, q.imageWidth * f);
    q.imageHeight = Math.max(.001, q.imageHeight * f);
    q.b = {
      x: q.a.x + q.imageWidth,
      y: q.a.y + q.imageHeight
    };
    return q
  };
  const rotateObjBaseR2 = R.rotateObj;
  R.rotateObj = function (o, c, a) {
    if (o?.type !== 'image') return rotateObjBaseR2(o, c, a);
    normalizeImageObject(o);
    const q = cloneObj(o);
    q.a = rotatePoint(q.a, c, a);
    q.rotation = (q.rotation || 0) + a;
    q.b = {
      x: q.a.x + q.imageWidth,
      y: q.a.y + q.imageHeight
    };
    return q
  };
  const dxfLayerBaseR2 = R.dxfLayer;
  R.dxfLayer = function (o) {
    return o?.type === 'image' ? (o.layer || S.layers.current || '0') : dxfLayerBaseR2(o)
  };
  const renderPaperObjectBaseR2 = R.renderPaperObject;
  R.renderPaperObject = function (rc, o, s, origin = {
    x: 0,
    y: 0
  }) {
    if (o?.type !== 'image') return renderPaperObjectBaseR2(rc, o, s, origin);
    if (!R.isObjectVisible(o)) return;
    R.applyDefaults(o);
    drawRasterReference(o, false, {
      ctx: rc,
      scale: s,
      screen: false,
      origin
    })
  };
  const exportPNGBaseR2 = R.exportPNG;
  R.exportPNG = function () {
    r2Exporting = true;
    R.draw();
    try {
      return exportPNGBaseR2()
    } finally {
      r2Exporting = false;
      R.draw()
    }
  };

  function ensureAttachDialog() {
    let b = document.getElementById('icadImageAttachBackdrop');
    if (b) return b;
    b = document.createElement('div');
    b.id = 'icadImageAttachBackdrop';
    b.innerHTML = `<div id="icadImageAttachDialog" role="dialog" aria-modal="true" aria-label="貼附影像"><div class="ir-head"><span>貼附影像</span><span class="ir-grow"></span><button class="ir-close" data-ir-close>×</button></div><div class="ir-body"><div class="ir-file-row"><label>名稱</label><input data-ir-name readonly placeholder="尚未選擇影像"><button data-ir-browse>瀏覽…</button></div><div class="ir-main"><div class="ir-preview"><strong>預覽</strong><div class="ir-preview-box" data-ir-preview><span class="ir-empty">選擇 PNG／JPG／WebP</span></div><div class="ir-size" data-ir-size>基準影像大小：—</div></div><div><fieldset><legend>路徑類型</legend><select data-ir-path><option value="RELATIVE">相對路徑</option><option value="FULL">完整路徑</option><option value="NONE">無路徑</option></select></fieldset><fieldset><legend>插入點</legend><label class="ir-check"><input type="checkbox" data-ir-point-screen checked>在螢幕上指定</label><div class="ir-grid"><label>X</label><input type="number" step="any" data-ir-x value="0"><label>Y</label><input type="number" step="any" data-ir-y value="0"></div></fieldset><fieldset><legend>調整比例</legend><label class="ir-check"><input type="checkbox" data-ir-scale-screen checked>在螢幕上指定</label><div class="ir-grid"><label>統一比例</label><input type="number" min="0.001" step="any" data-ir-scale value="100"></div></fieldset><fieldset><legend>旋轉</legend><label class="ir-check"><input type="checkbox" data-ir-rotation-screen>在螢幕上指定</label><div class="ir-grid"><label>角度</label><input type="number" step="any" data-ir-rotation value="0"></div></fieldset></div></div><button data-ir-details-toggle>顯示詳細資料</button><div class="ir-details" data-ir-details>瀏覽器基於安全限制不會提供真實本機完整路徑；iCAD 會保存檔名、所選路徑類型與內嵌影像資料。<br>基準影像寬度為 1；高度依原始寬高比計算。畫面指定比例時，第二點距離即為統一比例。</div><div class="ir-note">影像保持原始寬高比。亮度、對比、淡化與透明背景請於插入後的「性質」面板調整。</div><div class="ir-status" data-ir-status></div></div><div class="ir-foot"><button data-ir-details-toggle>顯示詳細資料</button><span class="grow"></span><button class="primary" data-ir-ok>確定</button><button data-ir-close>取消</button><button data-ir-help>說明</button></div></div>`;
    document.body.appendChild(b);
    b.addEventListener('mousedown', e => {
      if (e.target === b) closeAttachDialog()
    });
    document.addEventListener('keydown', e => {
      const back = document.getElementById('icadImageAttachBackdrop');
      if (!back || back.style.display === 'none' || !back.isConnected) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeAttachDialog();
        return
      }
      if (e.key !== 'Tab') return;
      const items = [...back.querySelectorAll('button, input, select, textarea, [tabindex]')].filter(el => !el.disabled && el.tabIndex >= 0 && el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0],
        last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !back.contains(document.activeElement))) {
        e.preventDefault();
        last.focus()
      } else if (!e.shiftKey && (document.activeElement === last || !back.contains(document.activeElement))) {
        e.preventDefault();
        first.focus()
      }
    }, true);
    b.querySelectorAll('[data-ir-close]').forEach(x => x.onclick = closeAttachDialog);
    b.querySelectorAll('[data-ir-details-toggle]').forEach(x => x.onclick = () => {
      const d = b.querySelector('[data-ir-details]');
      d.style.display = d.style.display === 'block' ? 'none' : 'block'
    });
    b.querySelector('[data-ir-browse]').onclick = () => {
      r2FilePurpose = 'attach';
      r2File.value = '';
      r2File.click()
    };
    b.querySelector('[data-ir-help]').onclick = () => showHelpPanel('iCAD R2 點陣式影像參考', [{
      heading: '貼附流程',
      lines: ['選擇影像後設定插入點、統一比例及旋轉。', '勾選「在螢幕上指定」時，依序在畫布指定。', '影像始終保持原始寬高比。']
    }, {
      heading: '顯示調整',
      lines: ['選取影像 → 右鍵「性質」或輸入 IMAGEADJUST。', '亮度、對比、淡化與透明背景依影像個別保存。']
    }, {
      heading: '框線',
      lines: ['IMAGEFRAME 0：不顯示、不出圖。', 'IMAGEFRAME 1：顯示並出圖。', 'IMAGEFRAME 2：顯示但不出圖。', '普通框線依物件 ByLayer；選取時顯示藍色框與四角 grips。']
    }]);
    b.querySelector('[data-ir-ok]').onclick = confirmAttachDialog;
    bindAttachControls(b);
    return b
  }

  function bindAttachControls(b) {
    const sync = () => {
      const ps = b.querySelector('[data-ir-point-screen]').checked,
        ss = b.querySelector('[data-ir-scale-screen]').checked,
        rs = b.querySelector('[data-ir-rotation-screen]').checked;
      b.querySelector('[data-ir-x]').disabled = ps;
      b.querySelector('[data-ir-y]').disabled = ps;
      b.querySelector('[data-ir-scale]').disabled = ss;
      b.querySelector('[data-ir-rotation]').disabled = rs
    };
    b.querySelectorAll('input[type=checkbox]').forEach(x => x.onchange = sync);
    sync()
  }

  function refreshAttachDialog() {
    const b = ensureAttachDialog(),
      preview = b.querySelector('[data-ir-preview]');
    b.querySelector('[data-ir-name]').value = attach.name || '';
    preview.innerHTML = attach.data ? `<img alt="影像預覽" src="${attach.data}">` : '<span class="ir-empty">選擇 PNG／JPG／WebP</span>';
    const ratio = attach.naturalW ? attach.naturalH / attach.naturalW : 0;
    b.querySelector('[data-ir-size]').textContent = ratio ? `基準影像大小：寬 1，高 ${ratio.toFixed(6)}，Unitless` : '基準影像大小：—';
    b.querySelector('[data-ir-status]').textContent = ''
  }

  function openAttachDialog() {
    cancelAttachPlacement(false);
    const b = ensureAttachDialog();
    b.style.display = 'flex';
    refreshAttachDialog();
    if (!attach.data) setTimeout(() => b.querySelector('[data-ir-browse]')?.focus(), 0)
  }

  function closeAttachDialog() {
    const b = document.getElementById('icadImageAttachBackdrop');
    if (b) b.style.display = 'none';
    cancelAttachPlacement(false)
  }

  function confirmAttachDialog() {
    const b = ensureAttachDialog();
    if (!attach.data) {
      b.querySelector('[data-ir-status]').textContent = '請先選擇影像檔。';
      return
    }
    attach.pathType = b.querySelector('[data-ir-path]').value;
    attach.pointOnScreen = b.querySelector('[data-ir-point-screen]').checked;
    attach.scaleOnScreen = b.querySelector('[data-ir-scale-screen]').checked;
    attach.rotationOnScreen = b.querySelector('[data-ir-rotation-screen]').checked;
    attach.x = Number(b.querySelector('[data-ir-x]').value) || 0;
    attach.y = Number(b.querySelector('[data-ir-y]').value) || 0;
    attach.scale = Math.max(.001, Number(b.querySelector('[data-ir-scale]').value) || 1);
    attach.rotationDeg = Number(b.querySelector('[data-ir-rotation]').value) || 0;
    b.style.display = 'none';
    attach.insert = attach.pointOnScreen ? null : {
      x: attach.x,
      y: attach.y
    };
    beginAttachPlacement()
  }

  function beginAttachPlacement() {
    R.setMode('IMAGEATTACH');
    S.basePoint = null;
    S.temp = null;
    if (attach.pointOnScreen) {
      attach.stage = 'point';
      log('IMAGEATTACH: 指定插入點')
    } else if (attach.scaleOnScreen) {
      attach.stage = 'scale';
      S.basePoint = cloneObj(attach.insert);
      log('IMAGEATTACH: 指定統一比例')
    } else if (attach.rotationOnScreen) {
      attach.stage = 'rotation';
      S.basePoint = cloneObj(attach.insert);
      log('IMAGEATTACH: 指定旋轉角度')
    } else finishAttachPlacement()
  }

  function advanceAfterPoint() {
    if (attach.scaleOnScreen) {
      attach.stage = 'scale';
      S.basePoint = cloneObj(attach.insert);
      log('IMAGEATTACH: 指定統一比例')
    } else if (attach.rotationOnScreen) {
      attach.stage = 'rotation';
      S.basePoint = cloneObj(attach.insert);
      log('IMAGEATTACH: 指定旋轉角度')
    } else finishAttachPlacement()
  }

  function advanceAfterScale() {
    if (attach.rotationOnScreen) {
      attach.stage = 'rotation';
      S.basePoint = cloneObj(attach.insert);
      log('IMAGEATTACH: 指定旋轉角度')
    } else finishAttachPlacement()
  }

  function finishAttachPlacement() {
    const ratio = attach.naturalW > 0 ? attach.naturalH / attach.naturalW : 1,
      w = Math.max(.001, attach.scale),
      h = w * ratio,
      a = cloneObj(attach.insert || {
        x: 0,
        y: 0
      }),
      o = R.applyDefaults({
        type: 'image',
        a,
        b: {
          x: a.x + w,
          y: a.y + h
        },
        imageWidth: w,
        imageHeight: h,
        rotation: attach.rotationDeg * Math.PI / 180,
        src: attach.data,
        name: attach.name || 'bitmap reference',
        naturalW: attach.naturalW,
        naturalH: attach.naturalH,
        externalRef: true,
        externalPath: attach.pathType === 'NONE' ? '' : attach.name,
        pathType: attach.pathType,
        layer: S.layers.current || '0',
        color: 'BYLAYER',
        linetype: 'BYLAYER',
        lw: 'BYLAYER',
        locked: false,
        brightness: 50,
        contrast: 50,
        fade: 0,
        transparentBackground: false,
        showImage: true,
        opacity: 1,
        fit: 'UNIFORM'
      }),
      arr = activeRasterObjects();
    historyPrepare('IMAGEATTACH');
    arr.push(o);
    G.v300EnsureStableIds?.(arr);
    R.historyCommit();
    S.selected.clear();
    S.selected.add(arr.length - 1);
    const placed = attach.name;
    attach.stage = 'idle';
    attach.insert = null;
    S.basePoint = null;
    S.temp = null;
    S.bitmapPendingData = null;
    S.bitmapPendingName = '';
    R.setMode('SELECT');
    R.draw();
    log(`IMAGEATTACH: ${placed} 已貼附，保持比例，圖層 ${o.layer}`)
  }

  function cancelAttachPlacement(clearFile = false) {
    attach.stage = 'idle';
    attach.insert = null;
    S.basePoint = null;
    S.temp = null;
    if (clearFile) {
      attach.data = null;
      attach.name = '';
      attach.naturalW = 0;
      attach.naturalH = 0
    }
    R.draw?.()
  }
  R.startBitmapAttach = function () {
    openAttachDialog()
  };
  R.placeBitmapAtPoint = function (p) {
    if (attach.stage === 'point') {
      attach.insert = cloneObj(p);
      advanceAfterPoint();
      return
    }
    if (attach.stage === 'scale') {
      const d = dist(attach.insert, p);
      if (d < .001) {
        log('IMAGEATTACH: 比例必須大於 0');
        return
      }
      attach.scale = d;
      advanceAfterScale();
      return
    }
    if (attach.stage === 'rotation') {
      attach.rotationDeg = Math.atan2(p.y - attach.insert.y, p.x - attach.insert.x) * 180 / Math.PI;
      finishAttachPlacement();
      return
    }
    openAttachDialog()
  };
  const r2File = document.createElement('input');
  r2File.type = 'file';
  r2File.accept = 'image/png,image/jpeg,image/webp,image/gif';
  r2File.hidden = true;
  document.body.appendChild(r2File);
  r2File.onchange = e => {
    const f = e.target.files?.[0];
    if (!f) {
      if (r2FilePurpose === 'relink') {
        r2RelinkIndex = null;
        r2RelinkOwnerKey = ''
      }
      return
    }
    const reader = new FileReader();
    reader.onload = ev => {
      const data = String(ev.target?.result || ''),
        img = new Image();
      img.onload = () => {
        bitmapCache.set(data, img);
        if (r2FilePurpose === 'relink' && Number.isFinite(r2RelinkIndex)) {
          if (activeRasterOwnerKey() !== r2RelinkOwnerKey) {
            log('IMAGERELOAD: document/layout context changed; reload cancelled');
            r2RelinkIndex = null;
            r2RelinkOwnerKey = '';
            return
          }
          const arr = activeRasterObjects(),
            o = arr[r2RelinkIndex];
          if (o?.type === 'image') {
            historyPrepare('IMAGE RELOAD');
            o.src = data;
            o.name = f.name;
            o.externalPath = f.name;
            o.naturalW = img.naturalWidth;
            o.naturalH = img.naturalHeight;
            o.imageHeight = o.imageWidth * (img.naturalHeight / img.naturalWidth);
            o.b = {
              x: o.a.x + o.imageWidth,
              y: o.a.y + o.imageHeight
            };
            R.historyCommit();
            S.selected.clear();
            S.selected.add(r2RelinkIndex);
            R.draw();
            renderImagePropertiesR2();
            log(`IMAGERELOAD: ${f.name}`)
          }
          r2RelinkIndex = null;
          r2RelinkOwnerKey = '';
          return
        }
        attach.data = data;
        attach.name = f.name;
        attach.naturalW = img.naturalWidth;
        attach.naturalH = img.naturalHeight;
        S.bitmapPendingData = data;
        S.bitmapPendingName = f.name;
        S.bitmapPendingNatural = {
          w: img.naturalWidth,
          h: img.naturalHeight
        };
        refreshAttachDialog();
        ensureAttachDialog().style.display = 'flex'
      };
      img.src = data
    };
    reader.readAsDataURL(f)
  };

  function selectedImages() {
    const arr = activeRasterObjects();
    return [...S.selected].filter(i => arr[i]?.type === 'image').map(i => ({
      i,
      o: arr[i]
    }))
  }

  function relinkSelectedR2() {
    const imgs = selectedImages();
    if (!imgs.length) {
      log('IMAGERELOAD: 請先選取影像');
      return
    }
    G.v300EnsureStableIds?.(activeRasterObjects());
    r2RelinkIndex = imgs[0].i;
    r2RelinkOwnerKey = activeRasterOwnerKey();
    r2FilePurpose = 'relink';
    r2File.value = '';
    r2File.click()
  }

  function setFrameModeR2(v, opts = {}) {
    const s = String(v ?? '').toUpperCase(),
      n = s === 'ON' ? 2 : s === 'OFF' ? 0 : Number(v);
    if (![0, 1, 2].includes(n)) {
      if (opts.silent !== true) log(`IMAGEFRAME: ${imageFrameModeR2}；請輸入 0、1 或 2`);
      return {
        status: 'INVALID',
        value: imageFrameModeR2
      }
    }
    if (n === imageFrameModeR2) return {
      status: 'NO_CHANGE',
      value: n
    };
    imageFrameModeR2 = n;
    S.imageFrameVisible = n > 0;
    if (opts.persistLocal !== false) icadStorage?.setItem?.('icad.imageFrameModeR2', String(n));
    if (opts.markDirty !== false) window.__iCAD_DOCUMENT_MANAGER_V01__?.markDirty?.('IMAGEFRAME');
    if (opts.redraw !== false) R.draw();
    if (opts.silent !== true) log(`IMAGEFRAME ${n}: ${n===0?'不顯示、不出圖':n===1?'顯示並出圖':'顯示但不出圖'}`);
    return {
      status: 'CHANGED',
      value: n
    }
  }

  function imageManagerR2() {
    const imgs = activeRasterObjects().filter(o => o?.type === 'image').map((o, i) => {
      normalizeImageObject(o);
      return `${i+1}. ${o.name||'image'}｜${o.showImage===false?'隱藏':'顯示'}｜${o.layer||'0'}｜B ${o.brightness} C ${o.contrast} F ${o.fade}｜${o.externalPath||'無路徑'}`
    });
    showHelpPanel('iCAD R2 外部參考影像', [{
      heading: '影像參考',
      lines: imgs.length ? imgs : ['目前沒有影像參考。']
    }, {
      heading: '主要指令',
      lines: ['IMAGEATTACH / -IMAGEATTACH', 'IMAGEFRAME 0 / 1 / 2', 'IMAGEADJUST', 'IMAGERELOAD', 'IMAGE']
    }, {
      heading: '操作',
      lines: ['選取影像後右鍵可開啟影像調整、重新載入、顯示順序及性質。', '普通影像框依 ByLayer；藍色框與四角 grips 只代表選取。']
    }])
  }

  function r2SelectedObjects() {
    const a = activeEditObjects?.() || S.objects || [];
    return [...S.selected].map(i => a[i]).filter(Boolean)
  }

  function r2Option(v, label, current) {
    return `<option value="${r2Esc(v)}" ${String(current).toUpperCase()===String(v).toUpperCase()?'selected':''}>${r2Esc(label)}</option>`
  }

  function r2EnsurePropertiesPanel() {
    let p = document.getElementById('icadPropertiesPanel');
    if (p) return p;
    p = document.createElement('div');
    p.id = 'icadPropertiesPanel';
    document.body.appendChild(p);
    return p
  }

  function renderImagePropertiesR2() {
    const list = r2SelectedObjects();
    if (!list.length || !list.every(o => o.type === 'image')) {
      window.__iCAD_UI_POLISH_V2__?.openProperties?.();
      return
    }
    const p = r2EnsurePropertiesPanel(),
      one = normalizeImageObject(list[0]),
      same = k => list.every(o => String(o[k]) === String(one[k])) ? one[k] : '',
      layer = same('layer') || '0',
      color = same('color') || 'BYLAYER',
      lt = same('linetype') || 'BYLAYER',
      lw = same('lw') || 'BYLAYER',
      rot = list.length === 1 ? (one.rotation * 180 / Math.PI).toFixed(4) : '',
      width = list.length === 1 ? one.imageWidth.toFixed(4) : '',
      height = list.length === 1 ? one.imageHeight.toFixed(4) : '';
    p.innerHTML = `<div class="pp-head"><span>性質｜點陣式影像參考</span><span class="grow"></span><span>${list.length} 個物件</span><button data-close>×</button></div><div class="pp-body"><section class="pp-section"><h4>一般</h4><div class="pp-grid"><label>物件類型</label><div class="pp-value"><input readonly value="IMAGE REFERENCE"></div><label>圖層</label><div class="pp-value"><select data-r2-prop="layer">${Object.keys(S.layers.items||{}).map(n=>r2Option(n,n,layer)).join('')}</select></div><label>顏色</label><div class="pp-value"><select data-r2-prop="color">${r2Option('BYLAYER','ByLayer',color)}${r2Option('#FFFFFF','白色',color)}${r2Option('#FF0000','紅色',color)}${r2Option('#FFFF00','黃色',color)}${r2Option('#00FF00','綠色',color)}${r2Option('#00FFFF','青色',color)}${r2Option('#0000FF','藍色',color)}${r2Option('#FF00FF','洋紅',color)}</select></div><label>線型</label><div class="pp-value"><select data-r2-prop="linetype">${['BYLAYER','CONTINUOUS','DASHED','CENTER','DOT','PHANTOM'].map(v=>r2Option(v,v==='BYLAYER'?'ByLayer':v,lt)).join('')}</select></div><label>線寬</label><div class="pp-value"><select data-r2-prop="lw">${['BYLAYER','0.00','0.13','0.18','0.25','0.35','0.50','0.70','1.00'].map(v=>r2Option(v,v==='BYLAYER'?'ByLayer':v+' mm',lw)).join('')}</select></div><label>鎖定</label><div class="pp-value"><select data-r2-prop="locked">${r2Option('false','否',String(!!same('locked')))}${r2Option('true','是',String(!!same('locked')))}</select></div></div></section><section class="pp-section"><h4>幾何</h4><div class="pp-grid"><label>插入點 X</label><div class="pp-value"><input data-r2-prop="x" type="number" step="any" value="${r2Esc(list.length===1?one.a.x:'')}"></div><label>插入點 Y</label><div class="pp-value"><input data-r2-prop="y" type="number" step="any" value="${r2Esc(list.length===1?one.a.y:'')}"></div><label>統一比例／寬度</label><div class="pp-value"><input data-r2-prop="width" type="number" min="0.001" step="any" value="${r2Esc(width)}"></div><label>高度</label><div class="pp-value"><input data-r2-prop="height" type="number" min="0.001" step="any" value="${r2Esc(height)}"></div><label>旋轉角度</label><div class="pp-value"><input data-r2-prop="rotation" type="number" step="any" value="${r2Esc(rot)}"></div></div></section><section class="pp-section"><h4>影像</h4><div class="pp-grid"><label>名稱</label><div class="pp-value"><input readonly value="${r2Esc(list.length===1?one.name:'多重選取')}"></div><label>路徑</label><div class="pp-value"><input readonly value="${r2Esc(list.length===1?(one.externalPath||'—'):'多重選取')}"></div><label>路徑類型</label><div class="pp-value"><select data-r2-prop="pathType">${['RELATIVE','FULL','NONE'].map(v=>r2Option(v,v==='RELATIVE'?'相對路徑':v==='FULL'?'完整路徑':'無路徑',same('pathType')||'RELATIVE')).join('')}</select></div><label>亮度</label><div class="pp-value"><input data-r2-prop="brightness" type="number" min="0" max="100" step="1" value="${r2Esc(same('brightness'))}"></div><label>對比</label><div class="pp-value"><input data-r2-prop="contrast" type="number" min="0" max="100" step="1" value="${r2Esc(same('contrast'))}"></div><label>淡化</label><div class="pp-value"><input data-r2-prop="fade" type="number" min="0" max="100" step="1" value="${r2Esc(same('fade'))}"></div><label>透明背景</label><div class="pp-value"><select data-r2-prop="transparentBackground">${r2Option('false','關',String(!!same('transparentBackground')))}${r2Option('true','開',String(!!same('transparentBackground')))}</select></div><label>顯示影像</label><div class="pp-value"><select data-r2-prop="showImage">${r2Option('true','是',String(same('showImage')!==false))}${r2Option('false','否',String(same('showImage')!==false))}</select></div><label>影像框</label><div class="pp-value"><select data-r2-prop="frame">${r2Option('0','0｜不顯示、不出圖',imageFrameModeR2)}${r2Option('1','1｜顯示並出圖',imageFrameModeR2)}${r2Option('2','2｜顯示但不出圖',imageFrameModeR2)}</select></div></div></section></div><div class="pp-foot"><button data-r2-reload>重新載入</button><button data-refresh>重新整理</button><button class="primary" data-close>關閉</button></div>`;
    p.style.display = 'flex';
    p.querySelectorAll('[data-close]').forEach(b => b.onclick = () => p.style.display = 'none');
    p.querySelector('[data-refresh]').onclick = renderImagePropertiesR2;
    p.querySelector('[data-r2-reload]').onclick = relinkSelectedR2;
    p.querySelectorAll('[data-r2-prop]').forEach(el => el.onchange = () => applyImagePropertyR2(el.dataset.r2Prop, el.value))
  };

  function applyImagePropertyR2(key, val) {
    const imgs = selectedImages();
    if (!imgs.length) return false;
    if (key === 'frame') {
      const r = setFrameModeR2(val);
      renderImagePropertiesR2();
      return r.status !== 'INVALID'
    }
    const numericBounds = {
        brightness: [0, 100],
        contrast: [0, 100],
        fade: [0, 100],
        width: [.001, Infinity],
        height: [.001, Infinity],
        rotation: [-Infinity, Infinity]
      },
      range = numericBounds[key];
    if (range) {
      const n = Number(val);
      if (!Number.isFinite(n) || n < range[0] || n > range[1]) {
        log(`IMAGEADJUST ${key}: invalid value; unchanged`);
        return false
      }
    }
    historyPrepare('Image Property ' + key);
    for (const {
        o
      }
      of imgs) {
      normalizeImageObject(o);
      if (key === 'layer') o.layer = val;
      else if (key === 'color') o.color = val;
      else if (key === 'linetype') o.linetype = val;
      else if (key === 'lw') o.lw = val === 'BYLAYER' ? 'BYLAYER' : Number(val);
      else if (key === 'locked') o.locked = val === 'true';
      else if (key === 'x') {
        const nx = Number(val);
        if (Number.isFinite(nx)) {
          const dx = nx - o.a.x;
          o.a.x = nx;
          o.b.x += dx
        }
      } else if (key === 'y') {
        const ny = Number(val);
        if (Number.isFinite(ny)) {
          const dy = ny - o.a.y;
          o.a.y = ny;
          o.b.y += dy
        }
      } else if (key === 'width') {
        const w = Math.max(.001, Number(val) || o.imageWidth);
        o.imageWidth = w;
        o.imageHeight = w * imageRatio(o);
        o.b = {
          x: o.a.x + o.imageWidth,
          y: o.a.y + o.imageHeight
        }
      } else if (key === 'height') {
        const h = Math.max(.001, Number(val) || o.imageHeight);
        o.imageHeight = h;
        o.imageWidth = h / (imageRatio(o) || 1);
        o.b = {
          x: o.a.x + o.imageWidth,
          y: o.a.y + o.imageHeight
        }
      } else if (key === 'rotation') o.rotation = (Number(val) || 0) * Math.PI / 180;
      else if (key === 'pathType') o.pathType = val;
      else if (key === 'brightness') o.brightness = clamp(val, 0, 100);
      else if (key === 'contrast') o.contrast = clamp(val, 0, 100);
      else if (key === 'fade') o.fade = clamp(val, 0, 100);
      else if (key === 'transparentBackground') o.transparentBackground = val === 'true';
      else if (key === 'showImage') o.showImage = val === 'true'
    }
    R.historyCommit();
    R.draw();
    renderImagePropertiesR2();
    log(`IMAGEADJUST ${key}: ${imgs.length} changed`)
  }
  const contextBaseR2 = R.v31ContextItems;
  R.v31ContextItems = function () {
    if (String(S.mode || 'SELECT').toUpperCase() === 'SELECT' && S.selected.size && selectedImages().length === S.selected.size) {
      const first = selectedImages()[0]?.o;
      return [{
        label: '影像調整',
        hint: 'IMAGEADJUST',
        action: renderImagePropertiesR2
      }, {
        label: first?.showImage === false ? '顯示影像' : '隱藏影像',
        action: () => applyImagePropertyR2('showImage', first?.showImage === false ? 'true' : 'false')
      }, {
        label: '重新載入',
        hint: 'IMAGERELOAD',
        action: relinkSelectedR2
      }, '-', {
        label: '移動',
        hint: 'M',
        action: () => R.setMode('MOVE')
      }, {
        label: '比例',
        hint: 'SC',
        action: () => R.setMode('SCALE')
      }, {
        label: '旋轉',
        hint: 'RO',
        action: () => R.setMode('ROTATE')
      }, {
        label: first?.locked ? '解鎖' : '鎖定',
        action: () => applyImagePropertyR2('locked', first?.locked ? 'false' : 'true')
      }, '-', {
        label: '置於最前',
        action: bringFront
      }, {
        label: '置於最後',
        action: sendBack
      }, '-', {
        label: '性質',
        hint: 'PR',
        action: renderImagePropertiesR2
      }, '-', {
        label: '刪除',
        hint: 'Del',
        action: () => {
          historyPrepare('Erase Image');
          for (const i of [...S.selected].sort((a, b) => b - a)) S.objects.splice(i, 1);
          S.selected.clear();
          R.historyCommit();
          R.draw()
        }
      }, {
        label: '取消選取',
        action: selectNone
      }]
    }
    return contextBaseR2()
  };
  __iCADRegisterCommandModule('cmdBaseR2', function (raw) {
    const parts = String(raw || '').trim().split(/\s+/),
      h = (parts[0] || '').toUpperCase(),
      a = (parts[1] || '').toUpperCase();
    if (['PROPERTIES', 'PROP', 'PR'].includes(h) && selectedImages().length === S.selected.size && S.selected.size) {
      renderImagePropertiesR2();
      return
    }
    if (['IMAGEATTACH', '-IMAGEATTACH', 'XREFIMG', 'ATTACHIMAGE', 'BITMAP'].includes(h)) {
      openAttachDialog();
      return
    }
    if (['IMAGEFRAME', 'IMGFRAME'].includes(h)) {
      setFrameModeR2(a);
      return
    }
    if (['IMAGEADJUST', 'IMAGEPROPERTIES'].includes(h)) {
      if (!selectedImages().length) {
        log('IMAGEADJUST: 請先選取影像');
        return
      }
      renderImagePropertiesR2();
      return
    }
    if (['IMAGE', 'IMGLIST', 'IMAGESTATUS'].includes(h)) {
      imageManagerR2();
      return
    }
    if (['IMAGERELOAD', 'IMGRELINK', 'IMAGERELINK', 'XREFRELINK'].includes(h)) {
      relinkSelectedR2();
      return
    }
    if (['IMGOPACITY', 'IMAGEOPACITY', 'IMGFIT', 'IMAGEFIT'].includes(h)) {
      log(`${h}: R2 已改用亮度、對比、淡化與統一比例；請使用 IMAGEADJUST`);
      return
    }
    if (['IMGLOCK', 'IMAGELOCK'].includes(h)) {
      const f = selectedImages()[0]?.o;
      if (f) applyImagePropertyR2('locked', f.locked ? 'false' : 'true');
      else log('IMAGELOCK: 請先選取影像');
      return
    }
    return __ICAD_CMD_PASS;
  });
  const drawingPayloadBaseR2 = R.drawingPayload;
  R.drawingPayload = function () {
    const d = drawingPayloadBaseR2();
    d.settings = d.settings || {};
    d.settings.imageFrameModeR2 = imageFrameModeR2;
    d.settings.bitmapDefaultOpacity = 1;
    d.settings.bitmapFitMode = 'UNIFORM';
    d.objects = (d.objects || []).map(o => o?.type === 'image' ? normalizeImageObject(o) : o);
    return d
  };
  const loadDraftBaseR2 = R.loadDraftJSONText;
  R.loadDraftJSONText = function (text) {
    const out = loadDraftBaseR2(text);
    try {
      const d = JSON.parse(text);
      if ([0, 1, 2].includes(Number(d?.settings?.imageFrameModeR2))) setFrameModeR2(Number(d.settings.imageFrameModeR2), {
        silent: true,
        markDirty: false,
        redraw: false,
        persistLocal: false
      });
      S.objects.forEach(o => {
        if (o?.type === 'image') normalizeImageObject(o)
      });
      for (const lay of Object.values(S.layouts?.items || {}))
        for (const o of lay?.layoutObjects || [])
          if (o?.type === 'image') normalizeImageObject(o)
    } catch (e) {
      /* 合理忽略：可選設定/中繼資料解析，失敗用預設值 */
    }
    R.draw();
    return out
  };
  if (menuDefs) {
    menuDefs['插入(I)'] = (menuDefs['插入(I)'] || []).filter(x => x === '-' || !Array.isArray(x) || !['IMAGEATTACH', '-IMAGEATTACH', 'BITMAP', 'IMAGE'].includes(String(x[1]).toUpperCase()));
    menuDefs['插入(I)'].push('-', ['點陣式影像參考…', 'IMAGEATTACH'], ['外部參考管理員…', 'IMAGE']);
    menuDefs['工具(T)'] = (menuDefs['工具(T)'] || []).filter(x => x === '-' || !Array.isArray(x) || !['IMGLOCK', 'IMGOPACITY_PROMPT', 'IMAGEFRAME ON', 'IMAGEFRAME OFF'].includes(x[1]));
    menuDefs['工具(T)'].push('-', ['影像調整…', 'IMAGEADJUST'], ['影像重新載入…', 'IMAGERELOAD']);
  }
  const title = document.querySelector('.doc-title');
  if (title) title.textContent = 'iCAD 3.2　F1 Professional Fill System｜UI Polish v17｜R2 Raster Reference';
  const badge = document.querySelector('.badge');
  if (badge) badge.textContent = '3.2: F1 UI17 R2';
  document.title = 'iCAD 3.2 | F1 Professional Fill System | UI Polish v17';
  window.__iCAD_R2_RASTER_REFERENCE__ = {
    version: R2,
    state: () => ({
      imageFrameMode: imageFrameModeR2,
      attach: {
        ...attach,
        data: !!attach.data
      },
      owner: activeRasterOwnerKey(),
      images: activeRasterObjects().filter(o => o?.type === 'image').map(o => ({
        name: o.name,
        layer: o.layer,
        brightness: o.brightness,
        contrast: o.contrast,
        fade: o.fade,
        rotation: o.rotation,
        width: o.imageWidth,
        height: o.imageHeight
      }))
    }),
    documentState: rasterDocumentState,
    openAttach: openAttachDialog,
    openProperties: renderImagePropertiesR2,
    setFrame: setFrameModeR2,
    normalize: normalizeImageObject,
    corners: imageCorners
  };
  log(R2 + ' ready · rebuilt from F1/UI17 baseline · AutoCAD-style attach, ByLayer frame, B/C/F adjustment');
})();
