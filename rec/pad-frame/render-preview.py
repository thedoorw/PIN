#!/usr/bin/env python3
"""PIL mirror of index.html at 1440x1000 for visual check.
Browser screenshot is BLOCKED on this VM (chrome WebGL domain policy).
Geometry/colors/text mirror the page CSS; panels draw the real engine
state exported by Node to /tmp/rec-padframe-state.json. Not a browser shot.
"""
import json, math
from PIL import Image, ImageDraw, ImageFont

S = json.load(open('/tmp/rec-padframe-state.json'))
W, H = 1440, 1000
PAPER, INK, MUTED = (242, 240, 235), (36, 43, 39), (98, 107, 100)
GUIDE, LINE, CARDLINE = (205, 216, 220), (190, 192, 185), (154, 163, 156)
LIB = '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'
CJK = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
def F(size, cjk=False):
    return ImageFont.truetype(CJK if cjk else LIB, size)
def hexrgb(h):
    h = (h or '#888888').lstrip('#')
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

img = Image.new('RGB', (W, H), PAPER)
d = ImageDraw.Draw(img)
for x in range(0, W, 16): d.line([(x, 0), (x, H)], fill=GUIDE)
for y in range(0, H, 16): d.line([(0, y), (W, y)], fill=GUIDE)

# header 56 / footer 32 (sticky bottom)
d.line([(0, 56), (W, 56)], fill=LINE)
d.line([(0, H-32), (W, H-32)], fill=LINE)
d.text((16, 8), 'REC', font=F(20), fill=INK)
d.text((16, 34), 'PAD FRAME / ', font=F(10), fill=MUTED)
d.text((16 + d.textlength('PAD FRAME / ', font=F(10)), 34), '八視圖分析', font=F(10, True), fill=MUTED)
for i in range(4):
    x, y = 708 + (i % 2) * 14, 12 + (i // 2) * 14
    d.rectangle([x, y, x + 10, y + 10], outline=INK)
t = 'ANALYZE'; d.text((W - 16 - d.textlength(t, font=F(20)), 8), t, font=F(20), fill=INK)
t = 'PL-050 / Basics'; d.text((W - 16 - d.textlength(t, font=F(10)), 34), t, font=F(10), fill=MUTED)
d.text((16, H - 24), 'PL-050 / Basics · 9 contours', font=F(11, True), fill=MUTED)
t = '01 — 08'; d.text(((W - d.textlength(t, font=F(11))) / 2, H - 24), t, font=F(11), fill=INK)
t = S['foot']; d.text((W - 16 - d.textlength(t, font=F(11)), H - 24), t, font=F(11), fill=MUTED)

shapes, contours, comps = S['shapes'], S['contours'], S['components']
by_id = {s['id']: s for s in shapes}
ordered = [by_id[i] for i in S['layerOrder'] if i in by_id]

def shape_pts(s, sc, ox, oy):
    p = s.get('parameters') or {}; t = s['type']
    if t in ('ARC_BAND', 'ARC_SECTOR'):
        ro, ri = p['outerRadius'], p.get('innerRadius') or 0
        pts = [((p['center']['x'] + ro * math.cos(math.radians(p['startAngleDeg'] + p['spanDeg'] * i / 48))) * sc + ox,
                (p['center']['y'] + ro * math.sin(math.radians(p['startAngleDeg'] + p['spanDeg'] * i / 48))) * sc + oy) for i in range(49)]
        if ri:
            pts += [((p['center']['x'] + ri * math.cos(math.radians(p['startAngleDeg'] + p['spanDeg'] * i / 48))) * sc + ox,
                     (p['center']['y'] + ri * math.sin(math.radians(p['startAngleDeg'] + p['spanDeg'] * i / 48))) * sc + oy) for i in range(48, -1, -1)]
        else:
            pts.append((p['center']['x'] * sc + ox, p['center']['y'] * sc + oy))
        return pts
    if t == 'RECTANGLE':
        c, w, h = p['center'], p['width'] / 2, p['height'] / 2
        a = math.radians(p.get('angleDeg') or 0)
        return [((c['x'] + dx * math.cos(a) - dy * math.sin(a)) * sc + ox,
                 (c['y'] + dx * math.sin(a) + dy * math.cos(a)) * sc + oy)
                for dx, dy in [(-w, -h), (w, -h), (w, h), (-w, h)]]
    if p.get('points'):
        return [(q['x'] * sc + ox, q['y'] * sc + oy) for q in p['points']]
    return []

def draw_shape(s, sc, ox, oy, mode=None):
    near_white = (s.get('fill') or '').lower() in ('#ffffff', '#fff')
    if mode == 'mono' and near_white: return
    color = (58, 66, 61) if mode == 'mono' else hexrgb(s.get('fill'))
    if s['type'] == 'LINE_SEGMENT':
        p = s['parameters']
        d.line([(p['start']['x'] * sc + ox, p['start']['y'] * sc + oy),
                (p['end']['x'] * sc + ox, p['end']['y'] * sc + oy)],
               fill=color, width=max(1, round((p.get('width') or 1) * sc)))
        return
    pts = shape_pts(s, sc, ox, oy)
    if not pts: return
    if mode == 'outline':
        d.line(pts + [pts[0]], fill=CARDLINE if near_white else color, width=2)
    else:
        d.polygon(pts, fill=color)

def contour_strokes(sc, ox, oy, color=None, width=1):
    for c in contours:
        if color and (c['fill'] or '').lower() == '#ffffff': continue
        col = color or hexrgb(c['fill'])
        for ring in [c['points']] + (c.get('holes') or []):
            pts = [(q['x'] * sc + ox, q['y'] * sc + oy) for q in ring]
            d.line(pts + [pts[0]], fill=col, width=width)

def dashed_rect(b, sc, ox, oy, color, label=None):
    bx, by = max(0, b['x']), max(0, b['y'])
    x0, y0 = bx * sc + ox, by * sc + oy
    x1, y1 = min(500, b['x'] + b['width']) * sc + ox, min(500, b['y'] + b['height']) * sc + oy
    for a, bb in [((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))]:
        n = max(1, int(math.dist(a, bb) // 7))
        for i in range(n):
            if i % 2 == 0:
                d.line([(a[0] + (bb[0] - a[0]) * i / n, a[1] + (bb[1] - a[1]) * i / n),
                        (a[0] + (bb[0] - a[0]) * (i + 1) / n, a[1] + (bb[1] - a[1]) * (i + 1) / n)], fill=color)
    if label: d.text((x0 + 3, max(oy + 2, y0 + 2)), label, font=F(10), fill=color)
    return x0, y0, x1, y1

# toolbar 32px at y=72 (header 56 + main pad 16), buttons + hint
bx = 88
for label in ('選圖分析', 'PL-050 範例', '下載分析 JSON'):
    w = d.textlength(label, font=F(11, True)) + 24
    d.rectangle([bx, 72, bx + w, 72 + 23], outline=CARDLINE)
    d.text((bx + 12, 76), label, font=F(11, True), fill=INK)
    bx += w + 16
d.text((bx, 76), '或拖放／貼上影像，八視圖即時更新', font=F(11, True), fill=MUTED)
VIEWS = S['views']  # [title, meta] x8, same strings the page sets
for vi, (title, meta) in enumerate(VIEWS):
    cx = 88 + (vi % 4) * 320
    cy = 120 + (vi // 4) * 368
    d.rectangle([cx, cy, cx + 304, cy + 304], fill=(255, 255, 255), outline=CARDLINE)
    sc, ox, oy = 304 / 500, cx, cy
    key = ['source', 'boundary', 'primitive', 'topology', 'grammar', 'fill', 'runtime', 'difference'][vi]
    if key == 'source':
        for s in ordered: draw_shape(s, sc, ox, oy)
    elif key == 'boundary':
        contour_strokes(sc, ox, oy)
    elif key == 'primitive':
        for s in shapes: draw_shape(s, sc, ox, oy, 'outline')
    elif key == 'topology':
        for s in ordered: draw_shape(s, sc, ox, oy, 'mono')
        for i, c in enumerate(comps):
            if 'c0' in c['memberIds']: continue
            dashed_rect(c['bbox'], sc, ox, oy, (176, 58, 30), str(i))
    elif key == 'grammar':
        for s in ordered: draw_shape(s, sc, ox, oy)
        f = S['concentric']
        if f:
            cxr, cyr, r = f['center']['x'] * sc + ox, f['center']['y'] * sc + oy, f['width'] * sc
            d.ellipse([cxr - r, cyr - r, cxr + r, cyr + r], outline=INK)
            d.line([(250 * sc + ox, oy), (250 * sc + ox, oy + 304)], fill=INK)
            d.line([(cxr - 6, cyr), (cxr + 6, cyr)], fill=INK)
            d.line([(cxr, cyr - 6), (cxr, cyr + 6)], fill=INK)
    elif key == 'fill':
        for s in ordered: draw_shape(s, sc, ox, oy)
        colors = list(dict.fromkeys(s['fill'] for s in shapes))
        w = 304 / len(colors)
        for i, c in enumerate(colors):
            d.rectangle([cx + i * w, cy + 304 - 19, cx + (i + 1) * w, cy + 304],
                        fill=hexrgb(c), outline=CARDLINE)
    elif key == 'runtime':
        for s in ordered: draw_shape(s, sc, ox, oy)
        for c in comps:
            if 'c0' in c['memberIds']: continue
            x0, y0, x1, y1 = dashed_rect(c['bbox'], sc, ox, oy, INK)
            for hx, hy in [(x0, y0), (x1, y0), (x0, y1), (x1, y1)]:
                d.rectangle([hx - 3, hy - 3, hx + 3, hy + 3], fill=(255, 255, 255), outline=INK)
    elif key == 'difference':
        for s in ordered: draw_shape(s, sc, ox, oy, 'mono')
        contour_strokes(sc, ox, oy, color=(233, 66, 18))
    # caption 48: title 13/24 at +8, meta 11/16
    en, _, zh = title.partition(' ')
    # title stored as "EN zh" with EN possibly containing spaces; split on last space group handled in export
    d.text((cx, cy + 312), title, font=F(13, True), fill=INK)
    m = meta
    while d.textlength(m, font=F(11, True)) > 304 and len(m) > 4: m = m[:-2]
    if m != meta: m = m.rstrip() + '…'
    d.text((cx, cy + 336), m, font=F(11, True), fill=MUTED)

img.save('/home/hatch/workspace/REC/pad-frame-preview/preview.png')
print('saved preview.png', img.size)
