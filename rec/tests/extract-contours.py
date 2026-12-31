#!/usr/bin/env python3
"""Quantize poster -> per-color component boundary contours (JSON). Local only."""
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

def rdp(points, eps):
    if len(points) < 3:
        return points
    a = np.array(points[0], float); b = np.array(points[-1], float)
    ab = b - a; norm = np.hypot(*ab)
    pts = np.array(points, float)
    if norm == 0:
        dists = np.hypot(*(pts - a).T)
    else:
        dists = np.abs(np.cross(ab, a - pts)) / norm
    i = int(np.argmax(dists))
    if dists[i] <= eps:
        return [points[0], points[-1]]
    return rdp(points[:i + 1], eps)[:-1] + rdp(points[i:], eps)

def trace_boundary(mask):
    # Moore-Neighbor tracing on padded mask
    m = np.pad(mask, 1)
    ys, xs = np.nonzero(m)
    if len(xs) == 0:
        return []
    start = (ys[0], xs[0])
    dirs = [(-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1)]
    boundary = []
    current = start
    backtrack = 6  # came from west
    for _ in range(m.size * 2):
        boundary.append((int(current[1] - 1), int(current[0] - 1)))
        found = False
        for k in range(8):
            d = (backtrack + 1 + k) % 8
            ny, nx = current[0] + dirs[d][0], current[1] + dirs[d][1]
            if m[ny, nx]:
                backtrack = (d + 4) % 8
                current = (ny, nx)
                found = True
                break
        if not found or current == start:
            break
    return boundary

def extract(path, size=500, colors=8, min_area=120, merge_dist=42):
    im = Image.open(path).convert('RGB')
    im.thumbnail((size, size), Image.LANCZOS)
    # Texture mask: median filter suppresses collage/paper grain and
    # photo noise so quantization follows flat color fields, not texture.
    if os.environ.get('REC_TEXTURE_MASK') == '1':
        im = im.filter(ImageFilter.MedianFilter(3))
    q = im.quantize(colors=colors * 2, method=Image.MEDIANCUT)
    palette = q.getpalette()
    arr = np.array(q)
    # merge near-duplicate palette colors (anti-alias / JPEG noise)
    reps = []
    remap = {}
    for ci in range(colors * 2):
        rgb = np.array(palette[ci * 3:ci * 3 + 3], float)
        hit = None
        for ri, rep in enumerate(reps):
            if np.linalg.norm(rgb - rep) < merge_dist:
                hit = ri
                break
        if hit is None:
            reps.append(rgb)
            remap[ci] = len(reps) - 1
        else:
            remap[ci] = hit
    merged = np.zeros_like(arr)
    for ci, ri in remap.items():
        merged[arr == ci] = ri
    arr = merged
    # Texture mask v2: majority vote on the label map removes grain
    # speckles inside flat fields without shifting strong boundaries.
    mask_mode = os.environ.get('REC_TEXTURE_MASK')
    if mask_mode == 'auto':
        # Residual gate only; final decision in __main__ dual-run
        # contour-ratio check (mask must not collapse contours).
        resid = float(np.abs(np.array(im, float) -
            np.array(im.filter(ImageFilter.MedianFilter(3)), float)).mean())
        mask_mode = '2' if (0.4 < resid < 2.0 or resid > 8) else '0'
    if mask_mode == '2':
        from scipy.ndimage import generic_filter
        arr = generic_filter(arr, lambda v: np.bincount(v.astype(int)).argmax(),
                             size=3, mode='nearest').astype(arr.dtype)
    palette = [int(v) for rep in reps for v in rep]
    colors = len(reps)
    contours = []
    for ci in range(colors):
        mask = arr == ci
        if mask.sum() < min_area:
            continue
        labels, n = ndimage.label(mask)
        areas = np.bincount(labels.ravel(), minlength=n + 1)
        hexcolor = '#%02x%02x%02x' % tuple(palette[ci * 3:ci * 3 + 3])
        for li in range(1, n + 1):
            area = int(areas[li])
            if area < min_area:
                continue
            comp = labels == li
            pts = trace_boundary(comp)
            if len(pts) < 4:
                continue
            simplified = rdp(pts + [pts[0]], 1.6)[:-1]
            # thin shapes can collapse under RDP; keep sampled boundary
            pts = simplified if len(simplified) >= 4 else pts[::max(1, len(pts) // 24)]
            # holes: background regions fully enclosed by this component
            # (ring/frame interiors, occluding shapes inside a color field).
            # Without them a ring reads as a filled disc and a frame as a
            # degenerate self-intersecting outline.
            holes = []
            ys, xs = np.nonzero(comp)
            y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
            sub = comp[y0:y1, x0:x1]
            bg_labels, bn = ndimage.label(~sub)
            edge = set(np.unique(np.concatenate([
                bg_labels[0, :], bg_labels[-1, :],
                bg_labels[:, 0], bg_labels[:, -1]])))
            hole_areas = np.bincount(bg_labels.ravel(), minlength=bn + 1)
            for bi in range(1, bn + 1):
                if bi in edge or hole_areas[bi] < 80:
                    continue
                hole = bg_labels == bi
                hpts = trace_boundary(hole)
                if len(hpts) < 4:
                    continue
                hs = rdp(hpts + [hpts[0]], 1.6)[:-1]
                hpts = hs if len(hs) >= 4 else hpts[::max(1, len(hpts) // 24)]
                holes.append([{'x': int(x + x0), 'y': int(y + y0)}
                              for x, y in hpts])
            contour = {
                'fill': hexcolor, 'area': area,
                'points': [{'x': x, 'y': y} for x, y in pts]}
            if holes:
                contour['holes'] = holes
            contours.append(contour)
    contours.sort(key=lambda c: -c['area'])
    return {'width': im.width, 'height': im.height, 'contours': contours}

def run(path):
    result = extract(path)
    if len(result['contours']) > 80:
        result = extract(path, merge_dist=90)
    return result

if __name__ == '__main__':
    if os.environ.get('REC_TEXTURE_MASK') == 'auto':
        # Dual-run selection: label-majority mask helps texture /
        # fine-line art but collapses contours on Reflections/Waves/
        # Spots (ratio <0.85). Accept mask only in ratio 0.85-1.6.
        os.environ['REC_TEXTURE_MASK'] = '0'
        base = run(sys.argv[1])
        os.environ['REC_TEXTURE_MASK'] = 'auto'
        masked = run(sys.argv[1])
        ratio = len(masked['contours']) / max(1, len(base['contours']))
        result = masked if 0.85 <= ratio <= 1.6 else base
    else:
        result = run(sys.argv[1])
    print(json.dumps(result))
