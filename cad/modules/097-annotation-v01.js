// ES module (migrated by tools/esm-codemod-stage2.mjs, batch 4).
import {
  S,
  R,
  G
} from '../platform/core/state.js';
import {
  __ICAD_CMD_PASS,
  __iCADRegisterCommandModule,
  cloneObj,
  ctx,
  historyPrepare,
  log,
  mirrorPoint,
  objectColor,
  rotatePoint,
  scalePoint,
  scr,
  showHelpPanel
} from '../platform/core/core.js';

(() => {
  'use strict';
  const VERSION = 'iCAD Annotation Subsystem v0.1';
  const EPS = 1e-9,
    JUST = ['LEFT', 'CENTER', 'RIGHT', 'ALIGN', 'MIDDLE', 'FIT', 'TL', 'TC', 'TR', 'ML', 'MC', 'MR', 'BL', 'BC', 'BR'],
    ATT = ['TOP_LEFT', 'TOP_CENTER', 'TOP_RIGHT', 'MIDDLE_LEFT', 'MIDDLE_CENTER', 'MIDDLE_RIGHT', 'BOTTOM_LEFT', 'BOTTOM_CENTER', 'BOTTOM_RIGHT'];
  const clamp = (n, d, min = -Infinity, max = Infinity) => {
    n = Number(n);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : d
  };
  const pt = p => ({
    x: Number(p?.x) || 0,
    y: Number(p?.y) || 0
  });
  const upper = v => String(v ?? '').trim().toUpperCase().replace(/[ -]+/g, '_');
  const rotNorm = a => {
    a = Number(a) || 0;
    while (a <= -Math.PI) a += Math.PI * 2;
    while (a > Math.PI) a -= Math.PI * 2;
    return a
  };
  const readableAngle = a => {
    a = rotNorm(a);
    if (a > Math.PI / 2) a -= Math.PI;
    if (a <= -Math.PI / 2) a += Math.PI;
    return a
  };
  const styleRegistry = () => {
    if (!S.textStyles || !S.textStyles.items) S.textStyles = {
      current: 'Standard',
      items: {}
    };
    if (!S.textStyles.items.Standard) S.textStyles.items.Standard = {
      name: 'Standard',
      font: 'Arial',
      height: 0,
      size: S.state.textSize || 22,
      widthFactor: 1,
      oblique: 0
    };
    for (const [name, raw0] of Object.entries(S.textStyles.items)) {
      const raw = raw0 || {},
        explicit = raw.height != null,
        legacy = clamp(raw.size, S.state.textSize || 22, .1, 500),
        height = explicit ? clamp(raw.height, 0, 0, 500) : (name === 'Standard' ? 0 : legacy),
        lastHeight = clamp(raw.lastHeight ?? legacy ?? S.state.textSize, 22, .1, 500);
      S.textStyles.items[name] = {
        ...raw,
        name,
        font: String(raw.font || 'Arial'),
        height,
        size: height > 0 ? height : lastHeight,
        lastHeight,
        widthFactor: clamp(raw.widthFactor, 1, .1, 10),
        oblique: clamp(raw.oblique, 0, -85, 85),
        lineSpacing: clamp(raw.lineSpacing, 1.25, .5, 4),
        mtextWidth: clamp(raw.mtextWidth, 0, 0, 100000)
      }
    }
    if (!S.textStyles.items[S.textStyles.current]) S.textStyles.current = 'Standard';
    return S.textStyles
  };

  function styleFor(o) {
    const r = styleRegistry(),
      s = r.items[o?.textStyle] || r.items[r.current] || r.items.Standard;
    return s
  }

  function entityHeight(o) {
    const s = styleFor(o),
      h = clamp(o?.height ?? o?.size, 0, 0, 100000);
    return h > 0 ? h : (s.height > 0 ? s.height : clamp(s.lastHeight ?? S.state.textSize, 22, .1, 100000))
  }

  function widthFactor(o) {
    return clamp(o?.widthFactor ?? styleFor(o).widthFactor, 1, .1, 10)
  }

  function fontFamily(o) {
    return String(o?.font || styleFor(o).font || 'Arial')
  }

  function oblique(o) {
    return clamp(o?.oblique ?? styleFor(o).oblique, 0, -85, 85)
  }

  function normJust(v) {
    const u = upper(v || 'LEFT');
    return JUST.includes(u) ? u : 'LEFT'
  }

  function normAttachment(v) {
    let u = upper(v || 'TOP_LEFT');
    if (/^\d$/.test(u)) {
      const n = +u;
      return ATT[n - 1] || 'TOP_LEFT'
    }
    return ATT.includes(u) ? u : 'TOP_LEFT'
  }

  function attachmentCode(v) {
    return Math.max(1, ATT.indexOf(normAttachment(v)) + 1)
  }

  function charFactor(ch) {
    if (ch === ' ') return .34;
    if ("ilI1.,:;'`|!".includes(ch)) return .28;
    if (/[MW@#%&]/.test(ch)) return .88;
    if (/[A-Z0-9]/.test(ch)) return .63;
    if (/[\u2E80-\u9FFF\uF900-\uFAFF]/.test(ch)) return 1;
    return .56
  }

  function canonicalTextWidth(text, h, wf = 1) {
    let n = 0;
    for (const ch of String(text ?? '')) n += charFactor(ch);
    return Math.max(h * .18, n * h * wf)
  }

  function wrapParagraph(text, width, h, wf) {
    const src = String(text ?? '');
    if (!(width > EPS)) return [src];
    const words = src.split(/(\s+)/).filter(x => x !== ''),
      out = [];
    let line = '';
    for (const w of words) {
      const q = line + w;
      if (line && canonicalTextWidth(q, h, wf) > width) {
        out.push(line.replace(/\s+$/, ''));
        line = w.replace(/^\s+/, '')
      } else line = q
    }
    out.push(line);
    return out.length ? out : ['']
  }

  function mtextLines(o) {
    const h = entityHeight(o),
      wf = widthFactor(o),
      w = Math.max(0, Number(o.mtextWidth ?? o.width) || 0),
      out = [];
    for (const p of String(o.text ?? '').replace(/\\P/g, '\n').split('\n')) out.push(...wrapParagraph(p, w, h, wf));
    return out.length ? out : ['']
  }

  function textEffective(o) {
    const h = entityHeight(o),
      j = normJust(o.justification || o.align),
      natural = canonicalTextWidth(String(o.text ?? ''), h, widthFactor(o));
    let rotation = Number(o.rotation) || 0,
      w = natural,
      effectiveH = h,
      wf = widthFactor(o);
    if ((j === 'ALIGN' || j === 'FIT') && o.alignPoint) {
      const a = pt(o.p),
        b = pt(o.alignPoint),
        d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d > EPS) {
        rotation = Math.atan2(b.y - a.y, b.x - a.x);
        if (j === 'ALIGN' && natural > EPS) {
          const f = d / natural;
          effectiveH = h * f;
          w = d;
          wf = widthFactor(o)
        } else if (j === 'FIT') {
          w = d;
          wf = widthFactor(o) * (d / Math.max(natural, EPS))
        }
      }
    }
    return {
      h: effectiveH,
      w,
      rotation,
      wf,
      j
    }
  }

  function textLocalRect(o) {
    const e = textEffective(o),
      h = e.h,
      w = e.w,
      j = e.j;
    let hx = 'LEFT',
      vy = 'BASELINE';
    if (j === 'CENTER') hx = 'CENTER';
    else if (j === 'RIGHT') hx = 'RIGHT';
    else if (j === 'MIDDLE') {
      hx = 'CENTER';
      vy = 'MIDDLE'
    } else if (['TL', 'TC', 'TR', 'ML', 'MC', 'MR', 'BL', 'BC', 'BR'].includes(j)) {
      hx = j[1] === 'L' ? 'LEFT' : j[1] === 'C' ? 'CENTER' : 'RIGHT';
      vy = j[0] === 'T' ? 'TOP' : j[0] === 'M' ? 'MIDDLE' : 'BOTTOM'
    }
    let x0 = hx === 'LEFT' ? 0 : hx === 'CENTER' ? -w / 2 : -w,
      y0 = vy === 'TOP' ? 0 : vy === 'MIDDLE' ? -h / 2 : vy === 'BOTTOM' ? -h : -h * .80;
    return {
      x0,
      y0,
      x1: x0 + w,
      y1: y0 + h,
      ...e
    }
  }

  function mtextLocalRect(o) {
    const h = entityHeight(o),
      lines = mtextLines(o),
      lineH = h * clamp(o.lineSpacing ?? styleFor(o).lineSpacing, 1.25, .5, 4),
      contentW = Math.max(h * .2, ...lines.map(x => canonicalTextWidth(x, h, widthFactor(o)))),
      boxW = Math.max(Number(o.mtextWidth ?? o.width) || 0, contentW),
      contentH = Math.max(h, lines.length * lineH),
      a = normAttachment(o.attachment);
    let hx = a.endsWith('LEFT') ? 'LEFT' : a.endsWith('CENTER') ? 'CENTER' : 'RIGHT',
      vy = a.startsWith('TOP') ? 'TOP' : a.startsWith('MIDDLE') ? 'MIDDLE' : 'BOTTOM';
    let x0 = hx === 'LEFT' ? 0 : hx === 'CENTER' ? -boxW / 2 : -boxW,
      y0 = vy === 'TOP' ? 0 : vy === 'MIDDLE' ? -contentH / 2 : -contentH;
    return {
      x0,
      y0,
      x1: x0 + boxW,
      y1: y0 + contentH,
      w: boxW,
      h: contentH,
      lineH,
      lines,
      rotation: Number(o.rotation) || 0
    }
  }

  function rotateLocal(p, a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    return {
      x: p.x * c - p.y * s,
      y: p.x * s + p.y * c
    }
  }

  function worldCorners(o, r) {
    const a = pt(o.p),
      ang = r.rotation || 0;
    return [
      [r.x0, r.y0],
      [r.x1, r.y0],
      [r.x1, r.y1],
      [r.x0, r.y1]
    ].map(([x, y]) => {
      const q = rotateLocal({
        x,
        y
      }, ang);
      return {
        x: a.x + q.x,
        y: a.y + q.y
      }
    })
  }

  function bounds(o) {
    if (!o) return null;
    if (o.type === 'leader') {
      const pts = (o.pts?.length ? o.pts : [o.a, o.b]).filter(Boolean).map(pt),
        tb = textBounds({
          ...o,
          type: 'text',
          p: o.textPosition || leaderTextPosition(o),
          justification: o.textJustification || 'LEFT'
        }),
        xs = pts.map(p => p.x),
        ys = pts.map(p => p.y);
      if (tb) {
        xs.push(tb.minx, tb.maxx);
        ys.push(tb.miny, tb.maxy)
      }
      return {
        minx: Math.min(...xs),
        miny: Math.min(...ys),
        maxx: Math.max(...xs),
        maxy: Math.max(...ys)
      }
    }
    return o.type === 'mtext' ? mtextBounds(o) : textBounds(o)
  }

  function textBounds(o) {
    const r = textLocalRect(o),
      c = worldCorners(o, r),
      xs = c.map(p => p.x),
      ys = c.map(p => p.y);
    return {
      minx: Math.min(...xs),
      miny: Math.min(...ys),
      maxx: Math.max(...xs),
      maxy: Math.max(...ys)
    }
  }

  function mtextBounds(o) {
    const r = mtextLocalRect(o),
      c = worldCorners(o, r),
      xs = c.map(p => p.x),
      ys = c.map(p => p.y);
    return {
      minx: Math.min(...xs),
      miny: Math.min(...ys),
      maxx: Math.max(...xs),
      maxy: Math.max(...ys)
    }
  }

  function toLocal(o, p, rotation) {
    const a = pt(o.p),
      dx = p.x - a.x,
      dy = p.y - a.y,
      c = Math.cos(-rotation),
      s = Math.sin(-rotation);
    return {
      x: dx * c - dy * s,
      y: dx * s + dy * c
    }
  }

  function pointSeg(p, a, b) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      l2 = dx * dx + dy * dy;
    if (l2 < EPS) return Math.hypot(p.x - a.x, p.y - a.y);
    let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
  }

  function hit(o, p, tol = 1) {
    if (!o) return false;
    if (o.type === 'leader') {
      const ps = (o.pts?.length ? o.pts : [o.a, o.b]).filter(Boolean);
      for (let i = 1; i < ps.length; i++)
        if (pointSeg(p, ps[i - 1], ps[i]) <= tol) return true;
      const tp = o.textPosition || leaderTextPosition(o);
      return hit({
        ...o,
        type: 'text',
        p: tp,
        justification: o.textJustification || 'LEFT'
      }, p, tol)
    }
    const r = o.type === 'mtext' ? mtextLocalRect(o) : textLocalRect(o),
      q = toLocal(o, p, r.rotation || 0);
    return q.x >= r.x0 - tol && q.x <= r.x1 + tol && q.y >= r.y0 - tol && q.y <= r.y1 + tol
  }

  function normalizeText(o) {
    if (!o) return o;
    styleRegistry();
    o.type = 'text';
    o.p = pt(o.p);
    o.text = String(o.text ?? '');
    o.textStyle = String(o.textStyle || S.textStyles.current || 'Standard');
    o.height = entityHeight(o);
    o.size = o.height;
    o.rotation = Number(o.rotation) || 0;
    o.justification = normJust(o.justification || ({
      left: 'LEFT',
      center: 'CENTER',
      right: 'RIGHT'
    } [String(o.align || '').toLowerCase()] || 'LEFT'));
    o.align = ['CENTER', 'TC', 'MC', 'BC', 'MIDDLE'].includes(o.justification) ? 'center' : ['RIGHT', 'TR', 'MR', 'BR'].includes(o.justification) ? 'right' : 'left';
    if ((o.justification === 'ALIGN' || o.justification === 'FIT') && o.alignPoint) o.alignPoint = pt(o.alignPoint);
    o.widthFactor = widthFactor(o);
    o.oblique = oblique(o);
    o.font = fontFamily(o);
    o.layer = o.layer || S.layers.current;
    o.color = o.color ?? S.state.color ?? 'BYLAYER';
    o.linetype = o.linetype ?? S.state.linetype ?? 'BYLAYER';
    o.lw = o.lw ?? S.state.lw ?? 'BYLAYER';
    return o
  }

  function normalizeMText(o) {
    if (!o) return o;
    styleRegistry();
    o.type = 'mtext';
    o.p = pt(o.p);
    o.text = String(o.text ?? '').replace(/\\P/g, '\n');
    o.textStyle = String(o.textStyle || S.textStyles.current || 'Standard');
    o.height = entityHeight(o);
    o.size = o.height;
    o.rotation = Number(o.rotation) || 0;
    o.attachment = normAttachment(o.attachment || ({
      left: 'TOP_LEFT',
      center: 'TOP_CENTER',
      right: 'TOP_RIGHT'
    } [String(o.align || '').toLowerCase()]));
    o.align = o.attachment.endsWith('CENTER') ? 'center' : o.attachment.endsWith('RIGHT') ? 'right' : 'left';
    o.mtextWidth = Math.max(0, Number(o.mtextWidth ?? o.width) || 0);
    o.boxHeight = Math.max(0, Number(o.boxHeight) || 0);
    o.lineSpacing = clamp(o.lineSpacing ?? styleFor(o).lineSpacing, 1.25, .5, 4);
    o.widthFactor = widthFactor(o);
    o.oblique = oblique(o);
    o.font = fontFamily(o);
    o.bold = !!o.bold;
    o.italic = !!o.italic;
    o.underline = !!o.underline;
    o.layer = o.layer || S.layers.current;
    o.color = o.color ?? S.state.color ?? 'BYLAYER';
    o.linetype = o.linetype ?? S.state.linetype ?? 'BYLAYER';
    o.lw = o.lw ?? S.state.lw ?? 'BYLAYER';
    return o
  }

  function leaderTextPosition(o) {
    const ps = (o.pts?.length ? o.pts : [o.a, o.b]).filter(Boolean);
    const last = ps[ps.length - 1] || {
        x: 0,
        y: 0
      },
      prev = ps[ps.length - 2] || {
        x: last.x - 1,
        y: last.y
      },
      sign = (last.x - prev.x) >= 0 ? 1 : -1,
      L = Math.max(entityHeight(o) * 1.5, Number(o.landingLength) || 0);
    return {
      x: last.x + sign * L,
      y: last.y
    }
  }

  function normalizeLeader(o) {
    if (!o) return o;
    styleRegistry();
    o.type = 'leader';
    o.pts = (o.pts?.length ? o.pts : [o.a, o.b]).filter(Boolean).map(pt);
    if (o.pts.length < 2) o.pts = [pt(o.a), pt(o.b || o.a)];
    o.a = pt(o.pts[0]);
    o.b = pt(o.pts[o.pts.length - 1]);
    o.text = String(o.text ?? '');
    o.textStyle = String(o.textStyle || S.textStyles.current || 'Standard');
    o.height = entityHeight(o);
    o.size = o.height;
    o.font = fontFamily(o);
    o.arrowSize = clamp(o.arrowSize, Math.max(3, o.height * .35), .1, 100000);
    o.landingLength = clamp(o.landingLength, o.height * 1.5, 0, 100000);
    o.leaderPathType = String(o.leaderPathType || 'STRAIGHT').toUpperCase() === 'SPLINE' ? 'SPLINE' : 'STRAIGHT';
    o.arrowEnabled = o.arrowEnabled !== false;
    o.textPosition = pt(o.textPosition || leaderTextPosition(o));
    o.layer = o.layer || S.layers.current;
    o.color = o.color ?? S.state.color ?? 'BYLAYER';
    o.linetype = o.linetype ?? S.state.linetype ?? 'BYLAYER';
    o.lw = o.lw ?? S.state.lw ?? 'BYLAYER';
    return o
  }

  function normalize(o) {
    if (o?.type === 'text') return normalizeText(o);
    if (o?.type === 'mtext') return normalizeMText(o);
    if (o?.type === 'leader') return normalizeLeader(o);
    return o
  }

  function isAnnotation(o) {
    return !!o && ['text', 'mtext', 'leader'].includes(o.type)
  }

  function drawTextEntity(o, hi = false) {
    normalizeText(o);
    const r = textLocalRect(o),
      e = textEffective(o),
      p0 = scr(o.p),
      col = hi ? '#66aeea' : objectColor(o),
      h = e.h * S.view.s;
    ctx.save();
    ctx.translate(p0.x, p0.y);
    ctx.rotate(e.rotation);
    if (o.mirrored && Number(S.state.mirrtext || 0) === 1) ctx.scale(-1, 1);
    ctx.fillStyle = col;
    const italic = o.italic || Math.abs(oblique(o)) > EPS ? 'italic ' : '';
    ctx.font = `${italic}${o.bold?'700 ':'400 '}${h}px ${fontFamily(o)}`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    let x = r.x0 * S.view.s,
      y = (r.y0 + e.h * .80) * S.view.s;
    ctx.fillText(String(o.text || ''), x, y);
    if (o.underline) {
      ctx.beginPath();
      ctx.moveTo(x, (r.y1 - e.h * .08) * S.view.s);
      ctx.lineTo(r.x1 * S.view.s, (r.y1 - e.h * .08) * S.view.s);
      ctx.strokeStyle = col;
      ctx.stroke()
    }
    ctx.restore()
  }

  function drawMTextEntity(o, hi = false) {
    normalizeMText(o);
    const r = mtextLocalRect(o),
      p0 = scr(o.p),
      col = hi ? '#66aeea' : objectColor(o),
      h = entityHeight(o) * S.view.s;
    ctx.save();
    ctx.translate(p0.x, p0.y);
    ctx.rotate(r.rotation || 0);
    if (o.mirrored && Number(S.state.mirrtext || 0) === 1) ctx.scale(-1, 1);
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    ctx.font = `${o.italic?'italic ':''}${o.bold?'700 ':'400 '}${h}px ${fontFamily(o)}`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    for (let i = 0; i < r.lines.length; i++) {
      const line = r.lines[i],
        lw = canonicalTextWidth(line, entityHeight(o), widthFactor(o)),
        baseX = o.align === 'center' ? r.x0 + (r.w - lw) / 2 : o.align === 'right' ? r.x1 - lw : r.x0,
        y = r.y0 + entityHeight(o) * .80 + i * r.lineH;
      ctx.fillText(line, baseX * S.view.s, y * S.view.s);
      if (o.underline) {
        ctx.beginPath();
        ctx.moveTo(baseX * S.view.s, (y + entityHeight(o) * .10) * S.view.s);
        ctx.lineTo((baseX + lw) * S.view.s, (y + entityHeight(o) * .10) * S.view.s);
        ctx.stroke()
      }
    }
    ctx.restore()
  }

  function drawArrow(a, b, size, col) {
    const A = scr(a),
      B = scr(b),
      ang = Math.atan2(B.y - A.y, B.x - A.x),
      s = Math.max(4, size * S.view.s);
    ctx.save();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(A.x, A.y);
    ctx.lineTo(A.x + Math.cos(ang + .42) * s, A.y + Math.sin(ang + .42) * s);
    ctx.lineTo(A.x + Math.cos(ang - .42) * s, A.y + Math.sin(ang - .42) * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore()
  }

  function drawLeader(o, hi = false) {
    normalizeLeader(o);
    const ps = o.pts,
      col = hi ? '#66aeea' : objectColor(o);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(.5, R.resolveLineweight(o) * S.view.s);
    ctx.beginPath();
    let s = scr(ps[0]);
    ctx.moveTo(s.x, s.y);
    if (o.leaderPathType === 'SPLINE' && ps.length > 2) {
      for (let i = 1; i < ps.length - 1; i++) {
        const q = scr(ps[i]),
          n = scr(ps[i + 1]),
          m = {
            x: (q.x + n.x) / 2,
            y: (q.y + n.y) / 2
          };
        ctx.quadraticCurveTo(q.x, q.y, m.x, m.y)
      }
      s = scr(ps[ps.length - 1]);
      ctx.lineTo(s.x, s.y)
    } else
      for (let i = 1; i < ps.length; i++) {
        s = scr(ps[i]);
        ctx.lineTo(s.x, s.y)
      }
    const tp = o.textPosition,
      lt = scr(tp);
    ctx.lineTo(lt.x, lt.y);
    ctx.stroke();
    if (o.arrowEnabled && ps.length > 1) drawArrow(ps[0], ps[1], o.arrowSize, col);
    ctx.restore();
    if (o.text) drawTextEntity({
      ...o,
      type: 'text',
      p: tp,
      justification: o.textJustification || 'LEFT',
      rotation: 0
    }, hi)
  }

  function draw(o, hi = false) {
    if (!o) return;
    if (o.type === 'text') drawTextEntity(o, hi);
    else if (o.type === 'mtext') drawMTextEntity(o, hi);
    else if (o.type === 'leader') drawLeader(o, hi)
  }

  function transform(o, kind, arg) {
    if (!isAnnotation(o)) return o;
    normalize(o);
    kind = upper(kind);
    if (kind === 'MOVE') {
      const {
        dx,
        dy
      } = arg;
      const mv = p => ({
        x: p.x + dx,
        y: p.y + dy
      });
      if (o.p) o.p = mv(o.p);
      if (o.alignPoint) o.alignPoint = mv(o.alignPoint);
      if (o.pts) o.pts = o.pts.map(mv);
      if (o.textPosition) o.textPosition = mv(o.textPosition)
    } else if (kind === 'ROTATE') {
      const c = pt(arg.center),
        a = Number(arg.angle) || 0,
        rp = p => rotatePoint(p, c, a);
      if (o.p) o.p = rp(o.p);
      if (o.alignPoint) o.alignPoint = rp(o.alignPoint);
      if (o.pts) o.pts = o.pts.map(rp);
      if (o.textPosition) o.textPosition = rp(o.textPosition);
      if (o.type !== 'leader') o.rotation = rotNorm((Number(o.rotation) || 0) + a)
    } else if (kind === 'SCALE') {
      const c = pt(arg.center),
        f = Number(arg.factor);
      if (!(f > 0)) return o;
      const sp = p => scalePoint(p, c, f);
      if (o.p) o.p = sp(o.p);
      if (o.alignPoint) o.alignPoint = sp(o.alignPoint);
      if (o.pts) o.pts = o.pts.map(sp);
      if (o.textPosition) o.textPosition = sp(o.textPosition);
      if (!o.annotative) {
        o.height = entityHeight(o) * f;
        o.size = o.height;
        if (o.type === 'mtext') o.mtextWidth = Math.abs(o.mtextWidth * f);
        if (o.type === 'leader') {
          o.arrowSize *= Math.abs(f);
          o.landingLength *= Math.abs(f)
        }
      }
    } else if (kind === 'MIRROR') {
      const a = pt(arg.a),
        b = pt(arg.b),
        mp = p => mirrorPoint(p, a, b),
        phi = Math.atan2(b.y - a.y, b.x - a.x);
      if (o.p) o.p = mp(o.p);
      if (o.alignPoint) o.alignPoint = mp(o.alignPoint);
      if (o.pts) o.pts = o.pts.map(mp);
      if (o.textPosition) o.textPosition = mp(o.textPosition);
      if (o.type !== 'leader') {
        const reflected = 2 * phi - (Number(o.rotation) || 0);
        if (Number(S.state.mirrtext || 0) === 1) {
          o.rotation = rotNorm(reflected);
          o.mirrored = !o.mirrored
        } else {
          o.rotation = readableAngle(reflected);
          o.mirrored = false
        }
      }
    }
    if (o.pts?.length) {
      o.a = pt(o.pts[0]);
      o.b = pt(o.pts[o.pts.length - 1])
    }
    return o
  }

  function grips(o) {
    normalize(o);
    if (o.type === 'text') {
      const g = [{
        p: pt(o.p),
        kind: 'move',
        key: 'p'
      }];
      if ((o.justification === 'ALIGN' || o.justification === 'FIT') && o.alignPoint) g.push({
        p: pt(o.alignPoint),
        kind: 'annotation-align',
        key: 'alignPoint'
      });
      return g
    }
    if (o.type === 'mtext') {
      const r = mtextLocalRect(o),
        edgeLocal = {
          x: r.x1,
          y: (r.y0 + r.y1) / 2
        },
        q = rotateLocal(edgeLocal, r.rotation || 0),
        wp = {
          x: o.p.x + q.x,
          y: o.p.y + q.y
        };
      return [{
        p: pt(o.p),
        kind: 'move',
        key: 'p'
      }, {
        p: wp,
        kind: 'mtext-width',
        key: 'mtextWidth'
      }]
    }
    if (o.type === 'leader') {
      const g = o.pts.map((p, i) => ({
        p: pt(p),
        kind: 'leader-vertex',
        key: 'pts',
        index: i
      }));
      g.push({
        p: pt(o.textPosition),
        kind: 'leader-text',
        key: 'textPosition'
      });
      return g
    }
    return []
  }

  function gripEdit(o, g, p, start) {
    normalize(o);
    if (g.kind === 'move') {
      const dx = p.x - start.x,
        dy = p.y - start.y;
      return transform(o, 'MOVE', {
        dx,
        dy
      })
    }
    if (g.kind === 'annotation-align' && g.key === 'alignPoint') {
      o.alignPoint = pt(p);
      return o
    }
    if (g.kind === 'mtext-width') {
      const r = mtextLocalRect(o),
        q = toLocal(o, p, r.rotation || 0);
      o.mtextWidth = Math.max(entityHeight(o) * .5, q.x - r.x0);
      return o
    }
    if (g.kind === 'leader-vertex' && Number.isFinite(g.index)) {
      o.pts[g.index] = pt(p);
      o.a = pt(o.pts[0]);
      o.b = pt(o.pts[o.pts.length - 1]);
      if (g.index === o.pts.length - 1) o.textPosition = leaderTextPosition(o);
      return o
    }
    if (g.kind === 'leader-text') {
      const old = pt(o.textPosition),
        dx = p.x - old.x,
        dy = p.y - old.y;
      o.textPosition = pt(p);
      const li = o.pts.length - 1;
      o.pts[li] = {
        x: o.pts[li].x + dx,
        y: o.pts[li].y + dy
      };
      o.b = pt(o.pts[li]);
      return o
    }
    return o
  }

  function snapPoints(o) {
    normalize(o);
    if (o.type === 'text' || o.type === 'mtext') return [{
      pt: pt(o.p),
      type: 'INS'
    }];
    if (o.type === 'leader') {
      const out = o.pts.map((p, i) => ({
        pt: pt(p),
        type: i === 0 || i === o.pts.length - 1 ? 'END' : 'NODE'
      }));
      out.push({
        pt: pt(o.textPosition),
        type: 'INS'
      });
      return out
    }
    return []
  }

  function createText(data = {}) {
    return normalizeText(R.applyDefaults({
      type: 'text',
      p: pt(data.p),
      text: data.text ?? '',
      height: data.height,
      size: data.height,
      rotation: data.rotation || 0,
      textStyle: data.textStyle || S.textStyles.current,
      justification: data.justification || 'LEFT',
      alignPoint: data.alignPoint ? pt(data.alignPoint) : undefined,
      layer: data.layer || S.layers.current,
      color: data.color ?? S.state.color,
      lw: data.lw ?? S.state.lw,
      linetype: data.linetype ?? S.state.linetype
    }))
  }

  function createMText(data = {}) {
    return normalizeMText(R.applyDefaults({
      type: 'mtext',
      p: pt(data.p),
      text: data.text ?? '',
      height: data.height,
      size: data.height,
      rotation: data.rotation || 0,
      textStyle: data.textStyle || S.textStyles.current,
      attachment: data.attachment || 'TOP_LEFT',
      mtextWidth: data.width ?? data.mtextWidth ?? 0,
      boxHeight: data.boxHeight || 0,
      lineSpacing: data.lineSpacing,
      bold: data.bold,
      italic: data.italic,
      underline: data.underline,
      layer: data.layer || S.layers.current,
      color: data.color ?? S.state.color,
      lw: data.lw ?? S.state.lw,
      linetype: data.linetype ?? S.state.linetype
    }))
  }

  function createLeader(data = {}) {
    return normalizeLeader(R.applyDefaults({
      type: 'leader',
      pts: (data.pts || []).map(pt),
      text: data.text ?? '',
      height: data.height,
      size: data.height,
      textStyle: data.textStyle || S.textStyles.current,
      landingLength: data.landingLength,
      leaderPathType: data.leaderPathType || 'STRAIGHT',
      arrowEnabled: data.arrowEnabled !== false,
      layer: data.layer || S.layers.current,
      color: data.color ?? S.state.color,
      lw: data.lw ?? S.state.lw,
      linetype: data.linetype ?? S.state.linetype
    }))
  }

  function applyStyle(o, name) {
    styleRegistry();
    const s = S.textStyles.items[name];
    if (!s || !isAnnotation(o)) return false;
    o.textStyle = name;
    o.font = s.font;
    o.widthFactor = s.widthFactor;
    o.oblique = s.oblique;
    if (s.height > 0) {
      o.height = s.height;
      o.size = s.height
    }
    return true
  }

  function qaPure() {
    const cases = [],
      add = (name, pass, details = {}) => cases.push({
        name,
        pass: !!pass,
        details
      });
    styleRegistry();
    const t = createText({
      p: {
        x: 10,
        y: 20
      },
      text: 'ABC',
      height: 10,
      justification: 'MC',
      rotation: Math.PI / 4
    });
    let b = bounds(t);
    add('TEXT canonical rotated bounds', b.maxx > b.minx && b.maxy > b.miny, b);
    const a = createText({
        p: {
          x: 0,
          y: 0
        },
        alignPoint: {
          x: 100,
          y: 0
        },
        text: 'ALIGN',
        height: 10,
        justification: 'ALIGN'
      }),
      f = createText({
        p: {
          x: 0,
          y: 0
        },
        alignPoint: {
          x: 100,
          y: 0
        },
        text: 'FIT',
        height: 10,
        justification: 'FIT'
      });
    add('TEXT Align/Fit semantics are distinct', Math.abs(textEffective(a).h - 10) > 1e-6 && Math.abs(textEffective(f).h - 10) < 1e-6, {
      align: textEffective(a),
      fit: textEffective(f)
    });
    const m = createMText({
      p: {
        x: 0,
        y: 0
      },
      text: 'one two three four\nnext',
      height: 10,
      width: 45,
      attachment: 'MIDDLE_CENTER'
    });
    add('MTEXT wraps and preserves paragraph breaks', mtextLines(m).length >= 3, {
      lines: mtextLines(m)
    });
    const old = S.state.mirrtext;
    S.state.mirrtext = 0;
    transform(t, 'MIRROR', {
      a: {
        x: 0,
        y: 0
      },
      b: {
        x: 0,
        y: 100
      }
    });
    add('MIRRTEXT 0 preserves readable glyph mode', !t.mirrored, {
      rotation: t.rotation
    });
    S.state.mirrtext = 1;
    transform(t, 'MIRROR', {
      a: {
        x: 0,
        y: 0
      },
      b: {
        x: 0,
        y: 100
      }
    });
    add('MIRRTEXT 1 records mirrored glyph mode', !!t.mirrored, {
      rotation: t.rotation
    });
    S.state.mirrtext = old;
    const l = createLeader({
      pts: [{
        x: 0,
        y: 0
      }, {
        x: 20,
        y: 10
      }],
      text: 'NOTE',
      height: 8
    });
    const before = pt(l.pts[l.pts.length - 1]),
      tp = {
        x: l.textPosition.x + 10,
        y: l.textPosition.y + 5
      };
    gripEdit(l, {
      kind: 'leader-text',
      key: 'textPosition'
    }, tp, l.textPosition);
    add('Leader text move updates leader geometry', Math.abs(l.pts[l.pts.length - 1].x - before.x - 10) < 1e-9 && Math.abs(l.pts[l.pts.length - 1].y - before.y - 5) < 1e-9, {
      leader: l
    });
    return {
      version: VERSION,
      status: cases.every(x => x.pass) ? 'PASS' : 'FAIL',
      passed: cases.filter(x => x.pass).length,
      total: cases.length,
      cases
    }
  }

  function qaRuntime() {
    const saved = {
        objects: cloneObj(S.objects),
        selected: [...S.selected],
        history: R.historyState(),
        undo: S.undoStack.slice(),
        redo: S.redoStack.slice(),
        pending: S.historyPending,
        mirrtext: S.state.mirrtext,
        styles: cloneObj(S.textStyles)
      },
      cases = [],
      add = (name, pass, details = {}) => cases.push({
        name,
        pass: !!pass,
        details
      });
    try {
      const pure = qaPure();
      for (const c of pure.cases) add(c.name, c.pass, c.details);
      S.objects = [];
      S.selected.clear();
      S.undoStack = [];
      S.redoStack = [];
      S.historyPending = null;
      const t = createText({
          p: {
            x: 5,
            y: 5
          },
          text: 'Persist',
          height: 12,
          rotation: .2,
          justification: 'TR'
        }),
        m = createMText({
          p: {
            x: 20,
            y: 20
          },
          text: 'A\nB',
          height: 10,
          width: 60,
          attachment: 'BOTTOM_RIGHT'
        }),
        l = createLeader({
          pts: [{
            x: 0,
            y: 0
          }, {
            x: 15,
            y: 15
          }, {
            x: 30,
            y: 15
          }],
          text: 'L',
          height: 8
        });
      S.objects.push(t, m, l);
      G.v300EnsureStableIds(S.objects);
      add('Stable-ID unique for annotation create', new Set(S.objects.map(o => o.entityId)).size === 3, S.objects.map(o => o.entityId));
      const payload = JSON.stringify(R.drawingPayload()),
        ids = S.objects.map(o => o.entityId);
      R.loadDraftJSONText(payload);
      add('Persistence retains annotation identity/content/style', S.objects.length >= 3 && ids.every(id => S.objects.some(o => o.entityId === id)) && S.objects.find(o => o.entityId === ids[1])?.attachment === 'BOTTOM_RIGHT');
      const dxf = R.v300DxfExportString(),
        parsed = R.v300ParseDxf(dxf);
      add('DXF contains native TEXT/MTEXT/LEADER records', /0\nTEXT\n/.test(dxf) && /0\nMTEXT\n/.test(dxf) && /0\nLEADER\n/.test(dxf), {
        types: parsed.types
      });
      add('DXF import parses TEXT/MTEXT/LEADER', parsed.entities.some(o => o.type === 'text') && parsed.entities.some(o => o.type === 'mtext') && parsed.entities.some(o => o.type === 'leader'), {
        types: parsed.types
      });
      const bt = cloneObj(t);
      R.moveObj(bt, 10, 3);
      R.rotateObj(bt, {
        x: 0,
        y: 0
      }, .4);
      R.scaleObj(bt, {
        x: 0,
        y: 0
      }, 2);
      add('TEXT MOVE/ROTATE/SCALE transform canonical state', Math.abs(bt.height - 24) < 1e-9 && Math.abs(bt.rotation - .6) < 1e-9, bt);
      const bm = cloneObj(m);
      R.scaleObj(bm, {
        x: 0,
        y: 0
      }, 2);
      add('MTEXT SCALE scales text height and width', Math.abs(bm.height - 20) < 1e-9 && Math.abs(bm.mtextWidth - 120) < 1e-9, bm);
      const pr = window.__iCAD_PROPERTIES_ADAPTER_V01__?.schema?.(t) || {};
      add('Properties adapter exposes TEXT annotation fields', ['textStyle', 'height', 'rotation', 'content', 'justification'].every(k => k in pr), Object.keys(pr));
      const mg = R.v31GripPoints(m);
      add('Shared Grip exposes MTEXT position and width grips', mg.some(g => g.kind === 'move') && mg.some(g => g.kind === 'mtext-width'), mg);
      const hb = bounds(t);
      add('Shared hit region uses canonical text bounds', hit(t, t.p, Math.max(1, t.height)) || hit(t, {
        ...t.p,
        x: (hb.minx + hb.maxx) / 2,
        y: (hb.miny + hb.maxy) / 2
      }, 2), hb); // was hit(point,...) >= 0: wrong signature, boolean>=0 always true
      const dup = [cloneObj(t), cloneObj(t)];
      G.v300EnsureStableIds(dup);
      add('Duplicate annotation IDs repaired', dup[0].entityId !== dup[1].entityId, dup.map(o => o.entityId));
    } catch (e) {
      add('Annotation runtime QA execution', false, {
        error: e.message,
        stack: e.stack
      })
    } finally {
      S.historyPending = null;
      S.objects = saved.objects;
      S.selected = new Set(saved.selected);
      S.undoStack = saved.undo;
      S.redoStack = saved.redo;
      S.state.mirrtext = saved.mirrtext;
      S.textStyles = saved.styles;
      try {
        R.restoreHistoryState(saved.history)
      } catch (_) {
        window.__iCAD_ERROR_CHANNEL_V1__?.report('097-annotation-v01:57 歷史狀態還原失敗', _, {
          notify: true
        })
      }
      S.historyPending = saved.pending;
      R.draw?.()
    }
    return {
      version: VERSION,
      status: cases.every(x => x.pass) ? 'PASS' : 'FAIL',
      passed: cases.filter(x => x.pass).length,
      total: cases.length,
      cases
    }
  }
  styleRegistry();
  if (S.state.mirrtext == null) S.state.mirrtext = 0;
  window.__iCAD_ANNOTATION_V01__ = {
    version: VERSION,
    isAnnotation,
    normalize,
    styleRegistry,
    styleFor,
    entityHeight,
    normalizeJustification: normJust,
    normalizeAttachment: normAttachment,
    attachmentCode,
    canonicalTextWidth,
    mtextLines,
    bounds,
    hit,
    draw,
    transform,
    grips,
    gripEdit,
    snapPoints,
    createText,
    createMText,
    createLeader,
    leaderTextPosition,
    applyStyle,
    qaPure,
    qa: qaRuntime,
    alignment: {
      TEXT: 'PARTIAL',
      MTEXT: 'PARTIAL',
      TEXT_STYLE: 'PARTIAL',
      LEADER: 'PARTIAL',
      MLEADER: 'DEFERRED'
    }
  };
  __iCADRegisterCommandModule?.('annotation-v01-command', function (raw) {
    const parts = String(raw || '').trim().split(/\s+/),
      h = upper(parts[0]);
    if (h === 'MIRRTEXT') {
      if (parts[1] == null || parts[1] === '') {
        log(`MIRRTEXT = ${Number(S.state.mirrtext)||0}`);
        return
      }
      const n = Math.trunc(Number(parts[1]));
      if (n !== 0 && n !== 1) {
        log('MIRRTEXT: enter 0 or 1');
        return
      }
      historyPrepare('MIRRTEXT');
      S.state.mirrtext = n;
      R.historyCommit();
      draw();
      log(`MIRRTEXT = ${n}`);
      return
    }
    if (['ANNOTATIONFEATUREQA', 'ANNOTATIONQA2', 'ANNQA'].includes(h)) {
      const r = qaRuntime();
      showHelpPanel?.('iCAD Annotation QA', [{
        heading: 'Result',
        lines: [`Status: ${r.status}`, `Passed: ${r.passed}/${r.total}`]
      }, {
        heading: 'Cases',
        lines: r.cases.map(x => `${x.pass?'PASS':'FAIL'} · ${x.name}`)
      }]);
      return
    }
    return __ICAD_CMD_PASS
  });
  log(VERSION + ' ready · canonical TEXT / MTEXT / Leader · Text Style registry adapter');
})();
