#!/usr/bin/env python3
"""Artwork-plane quad detection prototype (numpy only, local).
Edge gradient -> Hough lines -> dominant two direction families ->
extreme parallel lines -> quad corners."""
import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage

def detect(path):
    im = Image.open(path).convert('L')
    im.thumbnail((500, 500), Image.LANCZOS)
    a = np.array(im, float)
    gx = ndimage.sobel(a, axis=1); gy = ndimage.sobel(a, axis=0)
    mag = np.hypot(gx, gy)
    ys, xs = np.nonzero(mag > np.percentile(mag, 92))
    if len(xs) > 20000:
        idx = np.linspace(0, len(xs) - 1, 20000).astype(int)
        xs, ys = xs[idx], ys[idx]
    thetas = np.deg2rad(np.arange(0, 180, 1))
    diag = int(np.hypot(*a.shape)) + 1
    acc = np.zeros((180, 2 * diag), int)
    for ti, th in enumerate(thetas):
        rho = np.round(xs * np.cos(th) + ys * np.sin(th)).astype(int) + diag
        np.add.at(acc[ti], rho, 1)
    # top lines with non-max suppression in theta/rho
    lines = []
    work = acc.copy()
    for _ in range(40):
        ti, ri = np.unravel_index(np.argmax(work), work.shape)
        if work[ti, ri] < 40:
            break
        lines.append((int(ti), int(ri - diag), int(work[ti, ri])))
        t0, t1 = max(0, ti - 6), min(180, ti + 7)
        r0, r1 = max(0, ri - 12), min(work.shape[1], ri + 13)
        work[t0:t1, r0:r1] = 0
    if not lines:
        return {'quad': None, 'lines': []}
    # dominant direction = theta of strongest line; second ~perpendicular
    def family(center):
        return [l for l in lines
                if min(abs(l[0] - center), 180 - abs(l[0] - center)) <= 12]
    fam_a = family(lines[0][0])
    fam_b = family((lines[0][0] + 90) % 180)
    def extremes(fam):
        if len(fam) < 2:
            return None
        s = sorted(fam, key=lambda l: l[1])
        return s[0], s[-1]
    ea, eb = extremes(fam_a), extremes(fam_b)
    if not ea or not eb:
        return {'quad': None, 'lines': lines[:8]}
    def intersect(l1, l2):
        t1, t2 = np.deg2rad(l1[0]), np.deg2rad(l2[0])
        m = np.array([[np.cos(t1), np.sin(t1)], [np.cos(t2), np.sin(t2)]])
        if abs(np.linalg.det(m)) < 0.05:
            return None
        x, y = np.linalg.solve(m, [l1[1], l2[1]])
        return [round(float(x), 1), round(float(y), 1)]
    quad = [intersect(ea[0], eb[0]), intersect(ea[1], eb[0]),
            intersect(ea[1], eb[1]), intersect(ea[0], eb[1])]
    return {'width': im.width, 'height': im.height, 'quad': quad,
            'lines': lines[:8]}

if __name__ == '__main__':
    print(json.dumps(detect(sys.argv[1])))
