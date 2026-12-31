// DXF boundaries close-out: *D anonymous dimension blocks + custom LTYPE
// patterns. Wraps the final DXF export/import/payload functions (loaded last)
// as a post-processing layer; no earlier module is modified.
import {
  S,
  R
} from '../platform/core/state.js';

(() => {
  'use strict';

  // ---------- pair helpers ----------
  function toPairs(src) {
    const lines = String(src || '').replace(/\r/g, '').split('\n'),
      pairs = [];
    for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([String(lines[i]).trim(), String(lines[i + 1] ?? '')]);
    while (pairs.length && pairs[pairs.length - 1][0] === '' && pairs[pairs.length - 1][1] === '') pairs.pop();
    return pairs;
  }
  const fromPairs = pairs => pairs.map(p => p[0] + '\n' + p[1]).join('\n') + '\n';
  const get = (pairs, code, fb = '') => {
    const q = pairs.find(x => x[0] === String(code));
    return q ? q[1] : fb;
  };
  const num = (pairs, code, fb = 0) => {
    const v = parseFloat(get(pairs, code, ''));
    return Number.isFinite(v) ? v : fb;
  };
  const pt = (pairs, cx, cy) => get(pairs, cx, '') === '' ? null : {
    x: num(pairs, cx),
    y: num(pairs, cy)
  };
  const fmt = v => String(Math.round(v * 1e6) / 1e6);

  // ---------- *D dimension geometry (DXF coordinates, y up) ----------
  function lineEnt(layer, a, b) {
    return [
      ['0', 'LINE'],
      ['8', layer],
      ['100', 'AcDbEntity'],
      ['100', 'AcDbLine'],
      ['10', fmt(a.x)],
      ['20', fmt(a.y)],
      ['30', '0'],
      ['11', fmt(b.x)],
      ['21', fmt(b.y)],
      ['31', '0']
    ];
  }

  function solidEnt(layer, p1, p2, p3) {
    return [
      ['0', 'SOLID'],
      ['8', layer],
      ['100', 'AcDbEntity'],
      ['100', 'AcDbTrace'],
      ['10', fmt(p1.x)],
      ['20', fmt(p1.y)],
      ['30', '0'],
      ['11', fmt(p2.x)],
      ['21', fmt(p2.y)],
      ['31', '0'],
      ['12', fmt(p3.x)],
      ['22', fmt(p3.y)],
      ['32', '0'],
      ['13', fmt(p3.x)],
      ['23', fmt(p3.y)],
      ['33', '0']
    ];
  }

  function arrowEnt(layer, tip, dir, len) {
    const n = {
        x: -dir.y,
        y: dir.x
      },
      base = {
        x: tip.x + dir.x * len,
        y: tip.y + dir.y * len
      },
      w = len / 6;
    return solidEnt(layer, tip, {
      x: base.x + n.x * w,
      y: base.y + n.y * w
    }, {
      x: base.x - n.x * w,
      y: base.y - n.y * w
    });
  }

  function arcEnt(layer, c, r, a0deg, a1deg) {
    return [
      ['0', 'ARC'],
      ['8', layer],
      ['100', 'AcDbEntity'],
      ['100', 'AcDbCircle'],
      ['100', 'AcDbArc'],
      ['10', fmt(c.x)],
      ['20', fmt(c.y)],
      ['30', '0'],
      ['40', fmt(r)],
      ['50', fmt(a0deg)],
      ['51', fmt(a1deg)]
    ];
  }

  function textEnt(layer, mid, height, text, rotDeg) {
    return [
      ['0', 'MTEXT'],
      ['8', layer],
      ['100', 'AcDbEntity'],
      ['100', 'AcDbMText'],
      ['10', fmt(mid.x)],
      ['20', fmt(mid.y)],
      ['30', '0'],
      ['40', fmt(height)],
      ['41', '0'],
      ['71', '5'],
      ['72', '1'],
      ['1', text],
      ['7', 'Standard'],
      ['50', fmt(rotDeg || 0)]
    ];
  }
  const sub = (a, b) => ({
    x: a.x - b.x,
    y: a.y - b.y
  });
  const add = (a, b) => ({
    x: a.x + b.x,
    y: a.y + b.y
  });
  const mul = (a, k) => ({
    x: a.x * k,
    y: a.y * k
  });
  const len = a => Math.hypot(a.x, a.y);
  const unit = a => {
    const l = len(a) || 1;
    return {
      x: a.x / l,
      y: a.y / l
    };
  };
  const dot = (a, b) => a.x * b.x + a.y * b.y;

  // Standard-ratio dimension geometry for *D blocks (ISO/AutoCAD ratios
  // relative to text height DIMTXT): extension origin offset DIMEXO =
  // 0.25*DIMTXT, extension beyond DIMEXE = 0.5*DIMTXT, text gap DIMGAP =
  // 0.625*DIMTXT is too wide for our on-line midpoint, use 0.25*DIMTXT
  // clearance above the line; closed-filled arrow width = length/3.
  // Arrows go outside (pointing in, line extended) when the span cannot
  // fit two arrowheads, per standard fit rules.
  function dimBlockEntities(pairs, isArcDim) {
    const layer = get(pairs, 8, '0'),
      raw = parseInt(get(pairs, 70, '0')) || 0,
      code = isArcDim ? 8 : raw & 7,
      userText = (raw & 128) !== 0;
    const xd = pairs.filter(p => p[0] === '1000').map(p => p[1]).find(v => v.startsWith('ICAD_DIM='));
    const [size, arrow] = xd ? xd.slice(9).split(',').map(Number) : [0, 0];
    const textH = size > 0 ? size : 2.5,
      arrowLen = arrow > 0 ? arrow : 2.5,
      extOffset = 0.25 * textH,
      extBeyond = 0.5 * textH,
      textGap = 0.25 * textH;
    const p10 = pt(pairs, 10, 20),
      mid = pt(pairs, 11, 21) || p10;
    const meas = num(pairs, 42, NaN);
    let text = get(pairs, 1, '');
    if (text === '<>') text = '';
    if (!text && Number.isFinite(meas)) {
      const v = Math.round(meas * 100) / 100;
      text = code === 4 ? 'R' + v : code === 3 ? '%%c' + v : (code === 2 || code === 5) ? v + '%%d' : code === 8 ? '⌒' + v : String(v);
    }
    const rotGiven = get(pairs, 53, '') !== '';
    let textRot = num(pairs, 53, 0),
      textAt = mid;
    const ents = [];
    const pushText = () => {
      if (text && textAt) ents.push(textEnt(layer, textAt, textH, text, textRot));
    };
    // readable rotation: keep text upright (flip past vertical)
    const readable = deg => {
      let d = ((deg % 360) + 360) % 360;
      if (d > 90 && d < 270) d -= 180;
      return d;
    };
    // place text above a dimension line through `at` with direction u,
    // unless the user placed it (flag 128: midpoint is authoritative)
    const textAbove = (at, u) => {
      if (!rotGiven) textRot = readable(Math.atan2(u.y, u.x) * 180 / Math.PI);
      if (userText || !at) {
        textAt = mid;
        return;
      }
      const n = {
        x: -u.y,
        y: u.x
      };
      const flip = Math.cos(textRot * Math.PI / 180) * u.x + Math.sin(textRot * Math.PI / 180) * u.y < 0 ? -1 : 1;
      textAt = add(at, mul(n, flip * (textGap + textH / 2)));
    };
    // two arrows between fa/fb along u; outside when span < 2 arrows
    const arrowPair = (fa, fb, u) => {
      const span = dot(sub(fb, fa), u);
      if (span >= 2 * arrowLen) {
        ents.push(lineEnt(layer, fa, fb));
        ents.push(arrowEnt(layer, fa, u, arrowLen), arrowEnt(layer, fb, mul(u, -1), arrowLen));
      } else {
        ents.push(lineEnt(layer, add(fa, mul(u, -arrowLen * 1.5)), add(fb, mul(u, arrowLen * 1.5))));
        ents.push(arrowEnt(layer, fa, mul(u, -1), arrowLen), arrowEnt(layer, fb, u, arrowLen));
      }
      return span;
    };

    if (code === 0 || code === 1) { // linear / aligned
      const a = pt(pairs, 13, 23),
        b = pt(pairs, 14, 24);
      if (!a || !b || !p10) return ents;
      const u = code === 1 ? unit(sub(b, a)) : {
        x: Math.cos(num(pairs, 50) * Math.PI / 180),
        y: Math.sin(num(pairs, 50) * Math.PI / 180)
      };
      const foot = q => add(p10, mul(u, dot(sub(q, p10), u)));
      const fa = foot(a),
        fb = foot(b);
      const extLine = (q, f) => {
        const d = unit(sub(f, q)),
          distQF = len(sub(f, q));
        if (distQF > 1e-9) ents.push(lineEnt(layer, add(q, mul(d, Math.min(extOffset, distQF * 0.5))), add(f, mul(d, extBeyond))));
      };
      extLine(a, fa);
      extLine(b, fb);
      arrowPair(fa, fb, u);
      textAbove(mid, u);
    } else if (code === 4) { // radius: 10 center, 15 on circle
      const c = p10,
        on = pt(pairs, 15, 25);
      if (!c || !on) return ents;
      const r = len(sub(on, c)),
        u = unit(sub(on, c)),
        outside = mid && len(sub(mid, c)) > r + textH;
      if (outside) {
        // standard jog: radial leader to outside point, horizontal shoulder
        const jog = add(c, mul(u, r + arrowLen * 1.5));
        ents.push(lineEnt(layer, c, jog));
        ents.push(arrowEnt(layer, on, mul(u, -1), arrowLen));
        const shoulderEnd = {
          x: mid.x - Math.sign(mid.x - jog.x || 1) * textH,
          y: jog.y
        };
        if (Math.abs(shoulderEnd.x - jog.x) > 1e-9) ents.push(lineEnt(layer, jog, shoulderEnd));
        textAt = {
          x: mid.x,
          y: jog.y + textGap + textH / 2
        };
        if (userText) textAt = mid;
      } else {
        const end = mid && len(sub(mid, on)) > 1e-9 ? mid : on;
        ents.push(lineEnt(layer, c, end));
        ents.push(arrowEnt(layer, on, unit(sub(end, on)), arrowLen));
        textAt = mid;
      }
    } else if (code === 3) { // diameter: 10 opposite, 15 on circle
      const opp = p10,
        on = pt(pairs, 15, 25);
      if (!opp || !on) return ents;
      const u = unit(sub(on, opp));
      arrowPair(opp, on, u);
      textAbove(mid, u);
    } else if (code === 8) { // arc length (ARC_DIMENSION): 13/14 ends, 15 center, 10 location
      const a = pt(pairs, 13, 23),
        b = pt(pairs, 14, 24),
        c = pt(pairs, 15, 25),
        loc = p10;
      if (!a || !b || !c || !loc) return ents;
      const rArc = len(sub(a, c)),
        rDim = Math.max(1e-9, len(sub(loc, c))),
        ua = unit(sub(a, c)),
        ub = unit(sub(b, c)),
        fa = add(c, mul(ua, rDim)),
        fb = add(c, mul(ub, rDim));
      // radial extension lines from arc ends to dimension arc
      for (const [q, f, u] of [
          [a, fa, ua],
          [b, fb, ub]
        ]) {
        const dir = rDim >= rArc ? u : mul(u, -1);
        ents.push(lineEnt(layer, add(q, mul(dir, Math.min(extOffset, Math.abs(rDim - rArc) * 0.5))), add(f, mul(dir, extBeyond))));
      }
      const norm = x => ((x % 360) + 360) % 360;
      let a0 = Math.atan2(ua.y, ua.x) * 180 / Math.PI,
        a1 = Math.atan2(ub.y, ub.x) * 180 / Math.PI;
      const locAng = Math.atan2(loc.y - c.y, loc.x - c.x) * 180 / Math.PI;
      if (norm(locAng - a0) > norm(a1 - a0)) {
        const tmp = a0;
        a0 = a1;
        a1 = tmp;
      }
      const sweep = norm(a1 - a0),
        arcSpanLen = rDim * sweep * Math.PI / 180;
      ents.push(arcEnt(layer, c, rDim, norm(a0), norm(a1)));
      const tan = u => ({
        x: -u.y,
        y: u.x
      });
      const endA = add(c, mul(ua, rDim)),
        endB = add(c, mul(ub, rDim));
      const startIsA = Math.abs(norm(Math.atan2(ua.y, ua.x) * 180 / Math.PI) - norm(a0)) < 1e-9,
        inside = arcSpanLen >= 2 * arrowLen;
      for (const [end, u, isStart] of [
          [endA, ua, startIsA],
          [endB, ub, !startIsA]
        ]) ents.push(arrowEnt(layer, end, isStart === inside ? tan(u) : mul(tan(u), -1), arrowLen));
      const uLoc = unit(sub(loc, c));
      textAbove(add(c, mul(uLoc, rDim)), tan(uLoc));
    } else if (code === 5 || code === 2) { // angular
      let v, a, b, loc;
      if (code === 5) {
        v = pt(pairs, 15, 25);
        a = pt(pairs, 13, 23);
        b = pt(pairs, 14, 24);
        loc = p10;
      } else {
        const a1 = pt(pairs, 13, 23),
          a2 = pt(pairs, 14, 24),
          b1 = p10,
          b2 = pt(pairs, 15, 25);
        loc = pt(pairs, 16, 26) || mid;
        if (!a1 || !a2 || !b1 || !b2) return ents;
        const d1 = sub(a2, a1),
          d2 = sub(b2, b1),
          den = d1.x * d2.y - d1.y * d2.x;
        if (Math.abs(den) < 1e-12) return ents;
        const t = ((b1.x - a1.x) * d2.y - (b1.y - a1.y) * d2.x) / den;
        v = add(a1, mul(d1, t));
        const far = (q1, q2) => len(sub(q1, v)) >= len(sub(q2, v)) ? q1 : q2;
        a = far(a1, a2);
        b = far(b1, b2);
      }
      if (!v || !a || !b || !loc) return ents;
      const r = Math.max(1e-9, len(sub(loc, v)));
      const ua = unit(sub(a, v)),
        ub = unit(sub(b, v));
      ents.push(lineEnt(layer, v, add(v, mul(ua, r + extBeyond))), lineEnt(layer, v, add(v, mul(ub, r + extBeyond))));
      const norm = x => ((x % 360) + 360) % 360;
      let a0 = Math.atan2(ua.y, ua.x) * 180 / Math.PI,
        a1 = Math.atan2(ub.y, ub.x) * 180 / Math.PI;
      const locAng = Math.atan2(loc.y - v.y, loc.x - v.x) * 180 / Math.PI;
      if (norm(locAng - a0) > norm(a1 - a0)) {
        const tmp = a0;
        a0 = a1;
        a1 = tmp;
      }
      const sweep = norm(a1 - a0);
      ents.push(arcEnt(layer, v, r, norm(a0), norm(a1)));
      const endA = add(v, mul(ua, r)),
        endB = add(v, mul(ub, r)),
        tanA = {
          x: -ua.y,
          y: ua.x
        },
        tanB = {
          x: -ub.y,
          y: ub.x
        };
      // arc runs CCW from a0 to a1 in DXF coords; arrow at start points
      // back along -tangent(start dir), at end along +tangent(end dir).
      // Which physical end is start depends on the swap above.
      const startIsA = Math.abs(norm(Math.atan2(ua.y, ua.x) * 180 / Math.PI) - norm(a0)) < 1e-9;
      const arcLen = r * sweep * Math.PI / 180,
        inside = arcLen >= 2 * arrowLen;
      const arrowAt = (end, tanEnd, isStart) => {
        const dir = isStart === inside ? tanEnd : mul(tanEnd, -1);
        ents.push(arrowEnt(layer, end, dir, arrowLen));
      };
      arrowAt(endA, tanA, startIsA);
      arrowAt(endB, tanB, !startIsA);
      const uLoc = unit(sub(loc, v));
      textAbove(add(v, mul(uLoc, r)), {
        x: -uLoc.y,
        y: uLoc.x
      });
    } else if (code === 6) { // ordinate: 13 feature, 14 leader end
      const f = pt(pairs, 13, 23),
        lead = pt(pairs, 14, 24);
      if (!f || !lead) return ents;
      const horiz = (raw & 64) !== 0; // X-type: leader runs vertically from feature
      const elbow = horiz ? {
        x: f.x,
        y: lead.y
      } : {
        x: lead.x,
        y: f.y
      };
      ents.push(lineEnt(layer, f, elbow), lineEnt(layer, elbow, lead));
      if (!rotGiven) textRot = horiz ? 90 : 0;
      textAt = userText ? mid : add(lead, horiz ? {
        x: 0,
        y: textGap + textH / 2
      } : {
        x: textGap + textH,
        y: 0
      });
    }
    pushText();
    return ents;
  }

  function injectDimBlocks(src) {
    const pairs = toPairs(src);
    // existing block names to avoid collision
    const used = new Set();
    let section = '';
    for (let i = 0; i < pairs.length; i++) {
      const [c, v] = pairs[i];
      if (c === '0' && v === 'SECTION') section = String(pairs[i + 1]?.[1] || '').toUpperCase();
      if (section === 'BLOCKS' && c === '0' && v === 'BLOCK') {
        let j = i + 1;
        const head = [];
        while (j < pairs.length && pairs[j][0] !== '0') head.push(pairs[j++]);
        used.add(get(head, 2, ''));
      }
    }
    // collect DIMENSION entities in ENTITIES, assign *Dn
    const blocks = [];
    section = '';
    let n = 0;
    for (let i = 0; i < pairs.length;) {
      const [c, v] = pairs[i];
      if (c === '0' && v === 'SECTION') {
        section = String(pairs[i + 1]?.[1] || '').toUpperCase();
        i += 2;
        continue;
      }
      if (c === '0' && v === 'ENDSEC') {
        section = '';
        i++;
        continue;
      }
      if (section === 'ENTITIES' && c === '0' && (v === 'DIMENSION' || v === 'ARC_DIMENSION')) {
        let j = i + 1;
        const body = [];
        while (j < pairs.length && pairs[j][0] !== '0') {
          body.push(pairs[j]);
          j++;
        }
        let name;
        do {
          name = '*D' + (++n);
        } while (used.has(name));
        used.add(name);
        const namePair = body.find(p => p[0] === '2');
        if (namePair) namePair[1] = name;
        else body.unshift(['2', name]);
        const layer = get(body, 8, '0');
        const blockPairs = [
          ['0', 'BLOCK'],
          ['8', layer],
          ['100', 'AcDbEntity'],
          ['100', 'AcDbBlockBegin'],
          ['2', name],
          ['70', '1'],
          ['10', '0'],
          ['20', '0'],
          ['30', '0'],
          ['3', name],
          ['1', '']
        ];
        for (const e of dimBlockEntities(body, v === 'ARC_DIMENSION')) blockPairs.push(...e);
        blockPairs.push(['0', 'ENDBLK'], ['8', layer], ['100', 'AcDbEntity'], ['100', 'AcDbBlockEnd']);
        blocks.push(blockPairs);
        i = j;
        continue;
      }
      i++;
    }
    if (!blocks.length) return src;
    // insert before ENDSEC of BLOCKS (create section before ENTITIES if absent)
    section = '';
    for (let i = 0; i < pairs.length; i++) {
      const [c, v] = pairs[i];
      if (c === '0' && v === 'SECTION') section = String(pairs[i + 1]?.[1] || '').toUpperCase();
      if (section === 'BLOCKS' && c === '0' && v === 'ENDSEC') {
        pairs.splice(i, 0, ...blocks.flat());
        return fromPairs(pairs);
      }
    }
    section = '';
    for (let i = 0; i < pairs.length; i++) {
      const [c, v] = pairs[i];
      if (c === '0' && v === 'SECTION' && String(pairs[i + 1]?.[1] || '').toUpperCase() === 'ENTITIES') {
        pairs.splice(i, 0, ['0', 'SECTION'], ['2', 'BLOCKS'], ...blocks.flat(), ['0', 'ENDSEC']);
        return fromPairs(pairs);
      }
    }
    return src;
  }

  // ---------- custom LTYPE patterns ----------

  function parseLtypeTable(src) {
    const pairs = toPairs(src),
      out = {};
    let section = '',
      table = '';
    for (let i = 0; i < pairs.length;) {
      const [c, v] = pairs[i];
      if (c === '0' && v === 'SECTION') {
        section = String(pairs[i + 1]?.[1] || '').toUpperCase();
        i += 2;
        continue;
      }
      if (c === '0' && v === 'ENDSEC') {
        section = '';
        table = '';
        i++;
        continue;
      }
      if (section === 'TABLES' && c === '0' && v === 'TABLE') {
        table = String(pairs[i + 1]?.[1] || '').toUpperCase();
        i += 2;
        continue;
      }
      if (section === 'TABLES' && c === '0' && v === 'ENDTAB') {
        table = '';
        i++;
        continue;
      }
      if (section === 'TABLES' && table === 'LTYPE' && c === '0' && v === 'LTYPE') {
        let j = i + 1;
        const body = [];
        while (j < pairs.length && pairs[j][0] !== '0') body.push(pairs[j++]);
        const name = String(get(body, 2, '')).toUpperCase();
        if (name) {
          // Element-level fidelity: each 49 starts an element; complex
          // elements carry 74 type (2=text, 4=shape), 75 shape number,
          // 340 style/shape-file handle, 44/45 x/y offset, 46 scale,
          // 50 rotation, 9 embedded text. rawPairs (minus stale handle /
          // owner) re-emits verbatim so nothing is lost in round-trip.
          const pattern = [],
            elements = [];
          /** @type {{length: number, type: number, shapeNumber?: number, styleHandle?: string, xOffset?: number, yOffset?: number, scale?: number, rotation?: number, text?: string} | null} */
          let el = null;
          for (const [bc, bv] of body) {
            if (bc === '49') {
              el = {
                length: parseFloat(bv) || 0,
                type: 0
              };
              elements.push(el);
              pattern.push(el.length);
            } else if (el && bc === '74') el.type = parseInt(bv) || 0;
            else if (el && bc === '75') el.shapeNumber = parseInt(bv) || 0;
            else if (el && bc === '340') el.styleHandle = bv.trim();
            else if (el && bc === '44') el.xOffset = parseFloat(bv) || 0;
            else if (el && bc === '45') el.yOffset = parseFloat(bv) || 0;
            else if (el && bc === '46') el.scale = parseFloat(bv) || 0;
            else if (el && bc === '50') el.rotation = parseFloat(bv) || 0;
            else if (el && bc === '9') el.text = bv;
          }
          out[name] = {
            name,
            description: get(body, 3, name),
            flags: parseInt(get(body, 70, '0')) || 0,
            pattern,
            elements,
            total: num(body, 40, pattern.reduce((a, x) => a + Math.abs(x), 0)),
            rawPairs: body.filter(([bc]) => bc !== '5' && bc !== '330')
          };
        }
        i = j;
        continue;
      }
      i++;
    }
    return out;
  }

  function ltypePairs(def) {
    const name = String(def.name).toUpperCase();
    if (Array.isArray(def.rawPairs) && def.rawPairs.length) {
      const raw = def.rawPairs.map(([c, v]) => [c, c === '2' ? name : v]);
      return [
        ['0', 'LTYPE'],
        ...raw
      ];
    }
    const elements = Array.isArray(def.elements) && def.elements.length ? def.elements : def.pattern.map(length => ({
      length,
      type: 0
    }));
    const out = [
      ['0', 'LTYPE'],
      ['2', name],
      ['70', String(def.flags || 0)],
      ['3', def.description || name],
      ['72', '65'],
      ['73', String(elements.length)],
      ['40', fmt(def.total ?? elements.reduce((a, e) => a + Math.abs(e.length), 0))]
    ];
    for (const e of elements) {
      out.push(['49', fmt(e.length)], ['74', String(e.type || 0)]);
      if (e.shapeNumber !== undefined) out.push(['75', String(e.shapeNumber)]);
      if (e.styleHandle !== undefined) out.push(['340', String(e.styleHandle)]);
      if (e.xOffset !== undefined) out.push(['44', fmt(e.xOffset)]);
      if (e.yOffset !== undefined) out.push(['45', fmt(e.yOffset)]);
      if (e.scale !== undefined) out.push(['46', fmt(e.scale)]);
      if (e.rotation !== undefined) out.push(['50', fmt(e.rotation)]);
      if (e.text !== undefined) out.push(['9', String(e.text)]);
    }
    return out;
  }

  function applyCustomLtypes(src) {
    const defs = S.linetypeDefinitions || {};
    const custom = Object.values(defs).filter(d => d && Array.isArray(d.pattern) && d.pattern.length);
    if (!custom.length) return src;
    const pairs = toPairs(src);
    let section = '',
      table = '',
      tableCountIdx = -1,
      endtabIdx = -1,
      count = 0;
    const seen = new Set();
    for (let i = 0; i < pairs.length;) {
      const [c, v] = pairs[i];
      if (c === '0' && v === 'SECTION') {
        section = String(pairs[i + 1]?.[1] || '').toUpperCase();
        i += 2;
        continue;
      }
      if (c === '0' && v === 'ENDSEC') {
        section = '';
        table = '';
        i++;
        continue;
      }
      if (section === 'TABLES' && c === '0' && v === 'TABLE') {
        table = String(pairs[i + 1]?.[1] || '').toUpperCase();
        if (table === 'LTYPE') { // count pair follows 2/LTYPE
          for (let j = i + 1; j < Math.min(pairs.length, i + 6); j++)
            if (pairs[j][0] === '70') {
              tableCountIdx = j;
              break;
            }
        }
        i += 2;
        continue;
      }
      if (section === 'TABLES' && table === 'LTYPE' && c === '0' && v === 'ENDTAB') {
        endtabIdx = i;
        table = '';
        i++;
        continue;
      }
      if (section === 'TABLES' && table === 'LTYPE' && c === '0' && v === 'LTYPE') {
        let j = i + 1;
        const body = [];
        while (j < pairs.length && pairs[j][0] !== '0') body.push(pairs[j++]);
        count++;
        const name = String(get(body, 2, '')).toUpperCase();
        seen.add(name);
        const def = defs[name];
        if (def && Array.isArray(def.pattern) && def.pattern.length) {
          const rebuilt = ltypePairs(def);
          pairs.splice(i, j - i, ...rebuilt);
          i += rebuilt.length;
          continue;
        }
        i = j;
        continue;
      }
      i++;
    }
    if (endtabIdx < 0) return src;
    const missing = custom.filter(d => !seen.has(String(d.name).toUpperCase()));
    if (missing.length) {
      const addPairs = [];
      for (const def of missing) addPairs.push(...ltypePairs(def));
      pairs.splice(endtabIdx, 0, ...addPairs);
      count += missing.length;
    }
    if (tableCountIdx >= 0) pairs[tableCountIdx][1] = String(count);
    return fromPairs(pairs);
  }

  // ---------- third-party (ezdxf) structural fixes ----------
  // Verified against ezdxf 1.4.5 audit: table heads need handles, table
  // counts must match entries (LTYPE counted BYLAYER/BYBLOCK without writing
  // them), ATTRIB/ATTDEF subclass marker must follow the AcDbText geometry
  // (otherwise readers drop text/height/insert), and UTF-8 text requires
  // $ACADVER >= AC1021 (R2007) or readers decode as cp1252 mojibake.
  function fixThirdPartyStructure(src) {
    const pairs = toPairs(src);
    const used = new Set();
    for (const [c, v] of pairs)
      if (c === '5' && /^[0-9A-Fa-f]+$/.test(v.trim())) used.add(parseInt(v, 16));
    let nextHandle = 0xF200;
    const alloc = () => {
      while (used.has(nextHandle)) nextHandle++;
      used.add(nextHandle);
      return (nextHandle++).toString(16).toUpperCase();
    };
    let section = '',
      handseedIdx = -1,
      headerEndIdx = -1;
    for (let i = 0; i < pairs.length; i++) {
      const [c, v] = pairs[i];
      if (c === '0' && v === 'SECTION') {
        section = String(pairs[i + 1]?.[1] || '').toUpperCase();
        continue;
      }
      if (c === '0' && v === 'ENDSEC') {
        if (section === 'HEADER') headerEndIdx = i;
        section = '';
        continue;
      }
      if (section === 'HEADER' && c === '9' && v.trim() === '$ACADVER' && pairs[i + 1]?.[0] === '1') {
        if (pairs[i + 1][1].trim() === 'AC1015') pairs[i + 1][1] = 'AC1021';
        continue;
      }
      if (section === 'HEADER' && c === '9' && v.trim() === '$HANDSEED') {
        handseedIdx = i + 1;
        continue;
      }
      if (section === 'TABLES' && c === '0' && v === 'TABLE') {
        const name = String(pairs[i + 1]?.[1] || '').trim().toUpperCase();
        let j = i + 1;
        const head = [];
        while (j < pairs.length && pairs[j][0] !== '0') head.push(pairs[j++]);
        let count = 0;
        for (let k = j; k < pairs.length && !(pairs[k][0] === '0' && pairs[k][1] === 'ENDTAB'); k++)
          if (pairs[k][0] === '0' && pairs[k][1].trim().toUpperCase() === name) count++;
        const countPair = head.find(p => p[0] === '70');
        if (countPair) countPair[1] = String(count);
        if (!head.some(p => p[0] === '5')) {
          const nameIdx = head.findIndex(p => p[0] === '2');
          head.splice(nameIdx + 1, 0, ['5', alloc()], ['330', '0'], ['100', 'AcDbSymbolTable']);
          pairs.splice(i + 1, j - i - 1, ...head);
          i += head.length;
        }
        continue;
      }
      if (c === '0' && (v === 'ATTRIB' || v === 'ATTDEF')) {
        let j = i + 1;
        const body = [];
        while (j < pairs.length && pairs[j][0] !== '0') body.push(pairs[j++]);
        const marker = body.filter(p => p[0] === '100' && /Attribute/.test(p[1]));
        if (marker.length) {
          const rest = body.filter(p => !marker.includes(p));
          const tagIdx = rest.findIndex(p => p[0] === '2');
          rest.splice(tagIdx < 0 ? rest.length : tagIdx, 0, ...marker);
          pairs.splice(i + 1, j - i - 1, ...rest);
          i += rest.length;
        }
        continue;
      }
    }
    // Complex linetype elements point at a STYLE record via 340; the
    // imported handle is stale after export regenerates the STYLE table.
    // Give the Standard style a handle and remap dangling 340s to it so
    // the reference resolves (ezdxf audit does not flag dangling 340,
    // but strict readers may drop the embedded text/shape).
    const dangling340 = [];
    {
      let sec = '',
        tbl = '';
      for (let i = 0; i < pairs.length; i++) {
        const [c, v] = pairs[i];
        if (c === '0' && v === 'SECTION') sec = String(pairs[i + 1]?.[1] || '').toUpperCase();
        if (sec === 'TABLES' && c === '0' && v === 'TABLE') tbl = String(pairs[i + 1]?.[1] || '').toUpperCase();
        if (sec === 'TABLES' && tbl === 'LTYPE' && c === '340' && !used.has(parseInt(v, 16))) dangling340.push(i);
      }
    }
    if (dangling340.length) {
      let sec = '',
        tbl = '',
        styleHeadHandle = '0',
        done = false;
      for (let i = 0; i < pairs.length && !done; i++) {
        const [c, v] = pairs[i];
        if (c === '0' && v === 'SECTION') sec = String(pairs[i + 1]?.[1] || '').toUpperCase();
        if (sec === 'TABLES' && c === '0' && v === 'TABLE') {
          tbl = String(pairs[i + 1]?.[1] || '').toUpperCase();
          if (tbl === 'STYLE') {
            let j = i + 1;
            const head = [];
            while (j < pairs.length && pairs[j][0] !== '0') head.push(pairs[j++]);
            styleHeadHandle = get(head, 5, '0');
          }
          continue;
        }
        if (sec === 'TABLES' && tbl === 'STYLE' && c === '0' && v === 'STYLE') {
          let j = i + 1;
          const body = [];
          while (j < pairs.length && pairs[j][0] !== '0') body.push(pairs[j++]);
          if (String(get(body, 2, '')).toUpperCase() === 'STANDARD') {
            let handle = get(body, 5, '');
            if (!handle) {
              handle = alloc();
              const nameIdx = body.findIndex(q => q[0] === '2');
              body.splice(nameIdx + 1, 0, ['5', handle], ['330', styleHeadHandle], ['100', 'AcDbSymbolTableRecord'], ['100', 'AcDbTextStyleTableRecord']);
              pairs.splice(i + 1, j - i - 1, ...body);
            }
            for (const idx of dangling340) pairs[idx][1] = handle;
            done = true;
          }
        }
      }
    }
    const seed = nextHandle.toString(16).toUpperCase();
    if (handseedIdx >= 0 && pairs[handseedIdx]) {
      const cur = parseInt(pairs[handseedIdx][1], 16);
      if (!Number.isFinite(cur) || cur < nextHandle) pairs[handseedIdx][1] = seed;
    } else if (headerEndIdx >= 0) {
      pairs.splice(headerEndIdx, 0, ['9', '$HANDSEED'], ['5', seed]);
    }
    return fromPairs(pairs);
  }

  // ---------- wiring ----------
  S.linetypeDefinitions = S.linetypeDefinitions || {};

  const exportBase = R.v300DxfExportString;
  R.v300DxfExportString = function () {
    return fixThirdPartyStructure(applyCustomLtypes(injectDimBlocks(exportBase())));
  };

  const parseBase = R.v300ParseDxf;
  R.v300ParseDxf = function (src) {
    const r = parseBase(src);
    // anonymous *D/*X dimension blocks and space blocks are not user blocks:
    // safeBlockName mangles them to _D1 etc; drop them from definitions.
    const pairs = toPairs(src),
      anon = new Set();
    let section = '';
    for (let i = 0; i < pairs.length; i++) {
      const [c, v] = pairs[i];
      if (c === '0' && v === 'SECTION') section = String(pairs[i + 1]?.[1] || '').toUpperCase();
      if (section === 'BLOCKS' && c === '0' && v === 'BLOCK') {
        let j = i + 1;
        const head = [];
        while (j < pairs.length && pairs[j][0] !== '0') head.push(pairs[j++]);
        const rawName = get(head, 2, get(head, 3, ''));
        if (/^\*/.test(rawName)) anon.add(rawName.replace(/[^\w\-一-龥]/g, '_'));
      }
    }
    for (const key of anon)
      if (r.defs) delete r.defs[key];
    if (Array.isArray(r.entities)) r.entities = r.entities.filter(o => o?.type !== '__icad_centermark_part');
    for (const def of Object.values(r.defs || {}))
      if (Array.isArray(def.objects)) def.objects = def.objects.filter(o => o?.type !== '__icad_centermark_part');
    return r;
  };

  const importBase = R.v300ImportDxfText;
  R.v300ImportDxfText = function (src, name = 'import.dxf') {
    const parsed = parseLtypeTable(src);
    const r = importBase(src, name);
    const keep = {};
    for (const [k, d] of Object.entries(parsed))
      if (d.pattern.length && k !== 'BYLAYER' && k !== 'BYBLOCK') keep[k] = d;
    S.linetypeDefinitions = {
      ...(S.linetypeDefinitions || {}),
      ...keep
    };
    if (r && typeof r === 'object') r.linetypeDefinitions = Object.keys(keep).length;
    return r;
  };
  R.importDxfText = R.v300ImportDxfText;

  const payloadBase = R.drawingPayload;
  R.drawingPayload = function () {
    const data = payloadBase();
    if (data && data.settings) data.settings.linetypeDefinitions = JSON.parse(JSON.stringify(S.linetypeDefinitions || {}));
    return data;
  };

  const loadBase = R.loadDraftJSONText;
  R.loadDraftJSONText = function (text) {
    let defs = null,
      hasSettings = false;
    try {
      const j = JSON.parse(text);
      hasSettings = !!j?.settings;
      defs = j?.settings?.linetypeDefinitions ?? null;
    } catch (e) {
      /* 非 JSON 載入路徑，維持現值 */
    }
    const r = loadBase(text);
    if (defs && typeof defs === 'object') S.linetypeDefinitions = defs;
    else if (hasSettings) S.linetypeDefinitions = {};
    return r;
  };

  window.__iCAD_DXF_BOUNDARIES_V01__ = Object.freeze({
    version: '1.1',
    parseLtypeTable,
    injectDimBlocks,
    applyCustomLtypes,
    ltypePairs,
    definitions: () => JSON.parse(JSON.stringify(S.linetypeDefinitions || {})),
  });
})();
