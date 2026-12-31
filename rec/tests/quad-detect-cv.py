#!/usr/bin/env python3
"""Quad detection with OpenCV (isolated vendor-test, not product).
Canny -> contours -> largest convex quad approximation."""
import json, sys
import cv2
import numpy as np

def order(pts):
    pts = np.array(pts, float)
    c = pts.mean(0)
    ang = np.arctan2(pts[:, 1] - c[1], pts[:, 0] - c[0])
    pts = pts[np.argsort(ang)]
    # rotate so first is top-left-ish (min x+y)
    i = int(np.argmin(pts.sum(1)))
    return np.roll(pts, -i, axis=0)

def detect(path):
    im = cv2.imread(path)
    h, w = im.shape[:2]
    scale = 500 / max(h, w)
    small = cv2.resize(im, (int(w * scale), int(h * scale)))
    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    gray = cv2.GaussianBlur(gray, (5, 5), 0)
    best = None
    for lo, hi in [(30, 90), (50, 150), (75, 200)]:
        edges = cv2.Canny(gray, lo, hi)
        edges = cv2.dilate(edges, np.ones((3, 3), np.uint8), iterations=1)
        contours, _ = cv2.findContours(edges, cv2.RETR_LIST,
                                       cv2.CHAIN_APPROX_SIMPLE)
        for cnt in sorted(contours, key=cv2.contourArea, reverse=True)[:12]:
            area = cv2.contourArea(cnt)
            if area < 0.08 * small.shape[0] * small.shape[1]:
                continue
            for eps in [0.01, 0.02, 0.03, 0.05]:
                approx = cv2.approxPolyDP(cnt, eps * cv2.arcLength(cnt, True), True)
                if len(approx) == 4 and cv2.isContourConvex(approx):
                    score = area
                    if best is None or score > best[0]:
                        best = (score, approx.reshape(4, 2) / scale)
                    break
    if best is None:
        return {'quad': None, 'width': w, 'height': h}
    quad = order(best[1])
    return {'quad': [[round(float(x), 1), round(float(y), 1)] for x, y in quad],
            'width': w, 'height': h,
            'areaRatio': round(float(best[0] / scale**2 / (w * h)), 3)}

if __name__ == '__main__':
    print(json.dumps(detect(sys.argv[1])))
