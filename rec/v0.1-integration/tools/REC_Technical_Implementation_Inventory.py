#!/usr/bin/env python3
"""Create a static implementation inventory. This does not execute REC or validate behavior."""
from __future__ import annotations
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODULES = [
    "rec-robust-geometry-kernel.js", "rec-topology-validation-engine.js",
    "rec-boolean-normalizer.js", "rec-complex-boolean-engine.js",
    "rec-failure-classifier.js", "rec-structural-phenomena-matrix.js",
    "rec-geometry-dsl.js", "rec-parameter-dependency-graph.js",
    "rec-incremental-constraint-solver.js", "rec-design-history.js",
    "rec-recipe-sync-engine.js", "rec-interactive-geometry-editor.js",
    "rec-variant-comparison.js", "rec-segmented-spline-engine.js",
    "rec-gradient-paint-engine.js", "rec-organic-grammar-engine.js",
    "rec-icad-roundtrip-adapter.js", "rec-technical-status.js",
    "rec-technical-integration-controller.js"
]
rows = []
for name in MODULES:
    p = ROOT / "js" / name
    text = p.read_text(encoding="utf-8") if p.exists() else ""
    m = re.search(r"VERSION\s*:\s*['\"]([^'\"]+)", text)
    status = re.search(r"STATUS\s*:\s*['\"]([^'\"]+)", text)
    rows.append({
        "file": f"js/{name}", "present": p.exists(), "bytes": p.stat().st_size if p.exists() else 0,
        "version": m.group(1) if m else None,
        "declaredStatus": status.group(1) if status else "VALIDATION REQUIRED"
    })
out = {
    "kind": "rec-technical-implementation-inventory", "release": "REC_v0.8.x_技術整合開發版_未驗證",
    "status": "NOT TESTED", "method": "static-file-inventory-only",
    "behavioralValidationPerformed": False,
    "excluded": ["Rose Window Radial Solver development", "PosterLad full-library completion"],
    "modules": rows,
    "summary": {"expected": len(rows), "present": sum(r["present"] for r in rows), "missing": [r["file"] for r in rows if not r["present"]]}
}
(ROOT / "REC_技術實作靜態清單_v0.8.x.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(out["summary"], ensure_ascii=False))
