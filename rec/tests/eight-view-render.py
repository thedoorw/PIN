#!/usr/bin/env python3
"""Headless eight-view visual verification (PIL render of adapter state).
Browser screenshot is BLOCKED on this VM (chrome WebGL domain policy);
this renders the same shapes/metrics the eight-view page draws and
asserts every panel is non-blank. Not a browser screenshot."""
import json, math, sys
from PIL import Image, ImageDraw

data = json.load(open('/tmp/eight-view-state.json'))
VIEWS = ['Source','Boundary','Primitive','Topology','Grammar','Fill','Runtime','Difference']

def hexrgb(h):
    h = (h or '#888888').lstrip('#')
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4)) if len(h) == 6 else (136,)*3

def draw_shape(d, s, scale, mono=False):
    p = s.get('parameters') or {}
    color = (51, 51, 51) if mono else hexrgb(s.get('fill'))
    t = s['type']
    def pt(q): return (q['x']*scale, q['y']*scale)
    if t == 'CIRCLE':
        c, r = p['center'], p['radius']*scale
        d.ellipse([c['x']*scale-r, c['y']*scale-r, c['x']*scale+r, c['y']*scale+r], fill=color)
    elif t == 'RING':
        c = p['center']; ro, ri = p['outerRadius']*scale, p['innerRadius']*scale
        d.ellipse([c['x']*scale-ro, c['y']*scale-ro, c['x']*scale+ro, c['y']*scale+ro], fill=color)
        d.ellipse([c['x']*scale-ri, c['y']*scale-ri, c['x']*scale+ri, c['y']*scale+ri], fill=(255,255,255))
    elif t == 'ELLIPSE':
        c = p['center']; rx, ry = p['radiusX']*scale, p['radiusY']*scale
        d.ellipse([c['x']*scale-rx, c['y']*scale-ry, c['x']*scale+rx, c['y']*scale+ry], fill=color)
    elif t == 'RECTANGLE':
        c, w, h = p['center'], p['width']/2, p['height']/2
        a = math.radians(p.get('angleDeg') or 0)
        corners = [(c['x']+dx*math.cos(a)-dy*math.sin(a),
                    c['y']+dx*math.sin(a)+dy*math.cos(a))
                   for dx, dy in [(-w,-h),(w,-h),(w,h),(-w,h)]]
        d.polygon([(x*scale, y*scale) for x, y in corners], fill=color)
    elif t == 'ROUNDED_RECTANGLE':
        c = p['center']
        d.rounded_rectangle([(c['x']-p['width']/2)*scale, (c['y']-p['height']/2)*scale,
                             (c['x']+p['width']/2)*scale, (c['y']+p['height']/2)*scale],
                            radius=p['radius']*scale, fill=color)
    elif t in ('ARC_BAND', 'ARC_SECTOR'):
        c = p['center']; ro = p['outerRadius']
        pts = []
        for i in range(33):
            a = math.radians(p['startAngleDeg'] + p['spanDeg']*i/32)
            pts.append(((c['x']+ro*math.cos(a))*scale, (c['y']+ro*math.sin(a))*scale))
        ri = p.get('innerRadius') or 0
        if ri:
            for i in range(32, -1, -1):
                a = math.radians(p['startAngleDeg'] + p['spanDeg']*i/32)
                pts.append(((c['x']+ri*math.cos(a))*scale, (c['y']+ri*math.sin(a))*scale))
        else:
            pts.append(pt(c))
        d.polygon(pts, fill=color)
    elif t == 'LINE_SEGMENT':
        d.line([pt(p['start']), pt(p['end'])], fill=color,
               width=max(1, round((p.get('width') or 1)*scale)))
    elif t == 'STROKE_PATH':
        for seg in p['segments']:
            d.line([pt(seg['start']), pt(seg['end'])], fill=color,
                   width=max(1, round((seg.get('width') or p.get('width') or 1)*scale)))
    elif p.get('points'):
        d.polygon([pt(q) for q in p['points']], fill=color)
    for hole in p.get('holes') or []:
        if t not in ('POLYGON', 'FREEFORM'):
            d.polygon([pt(q) for q in hole], fill=(255, 255, 255))

for entry in data:
    scale = 400/500 if entry['name'].startswith('PL') else 1.0
    img = Image.new('RGB', (4*320, 2*360), (13, 17, 23))
    ratios = []
    for vi, view in enumerate(VIEWS):
        panel = Image.new('RGB', (300, 300), (255, 255, 255))
        d = ImageDraw.Draw(panel)
        sc = scale*300/400
        if view == 'Boundary':
            for c in entry['contours']:
                for ring in [c['points']] + (c.get('holes') or []):
                    d.line([(q['x']*sc, q['y']*sc) for q in ring] +
                           [(ring[0]['x']*sc, ring[0]['y']*sc)],
                           fill=hexrgb(c.get('fill')), width=2)
        else:
            for s in entry['shapes']:
                if view in ('Topology','Difference') and all(v>=240 for v in hexrgb(s.get('fill'))):
                    continue  # near-white background would cover mono panel
                draw_shape(d, s, sc, mono=view in ('Topology', 'Difference'))
        px = panel.load()
        nonwhite = sum(1 for y in range(300) for x in range(300)
                       if px[x, y] != (255, 255, 255)) / 90000
        ratios.append(round(nonwhite, 4))
        x0, y0 = (vi % 4)*320+10, (vi//4)*360+40
        img.paste(panel, (x0, y0))
        ImageDraw.Draw(img).text((x0, y0-24), f"{view} nonwhite={nonwhite:.3f}",
                                 fill=(230, 237, 243))
    out = f"/home/hatch/workspace/REC/v0.1-integration/evidence/eight-view-{entry['name']}.png"
    img.save(out)
    print(entry['name'], 'panels nonwhite', ratios, '->', out)
    assert all(r > 0.005 for r in ratios), 'blank panel!'
print('PASS all 8 panels non-blank for both datasets')
