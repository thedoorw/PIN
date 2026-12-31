#!/usr/bin/env python3
"""Perspective rectification for mural/photo inputs (local only).
Usage: perspective-warp.py in.jpg out.jpg x1,y1 x2,y2 x3,y3 x4,y4 [W H]
Quad corners are the artwork plane in source pixels (TL,TR,BR,BL)."""
import sys
import numpy as np
from PIL import Image

def find_coeffs(target, source):
    matrix = []
    for p1, p2 in zip(source, target):
        matrix.append([p1[0], p1[1], 1, 0, 0, 0, -p2[0] * p1[0], -p2[0] * p1[1]])
        matrix.append([0, 0, 0, p1[0], p1[1], 1, -p2[1] * p1[0], -p2[1] * p1[1]])
    a = np.array(matrix, float)
    b = np.array(target).reshape(8)
    return np.linalg.solve(a, b)

def rectify(im, quad, out_w, out_h):
    target = [(0, 0), (out_w, 0), (out_w, out_h), (0, out_h)]
    coeffs = find_coeffs(quad, target)
    return im.transform((out_w, out_h), Image.PERSPECTIVE, coeffs,
                        Image.BICUBIC)

if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    quad = [tuple(map(float, a.split(','))) for a in sys.argv[3:7]]
    out_w = int(sys.argv[7]) if len(sys.argv) > 7 else 500
    out_h = int(sys.argv[8]) if len(sys.argv) > 8 else 500
    im = Image.open(src).convert('RGB')
    rectify(im, quad, out_w, out_h).save(dst, quality=92)
    print(dst, out_w, out_h)
