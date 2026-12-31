#!/usr/bin/env python3
"""REC v0.8.x first-pass test orchestrator.

Runs packaging/static checks and existing core Generate tests. It does not prove
new technical modules are behaviorally complete. Results remain subject to the
REC AI truth-validation constraints.
"""
from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "test-results"
OUT_DIR.mkdir(exist_ok=True)


def run(name: str, command: list[str], timeout: int = 180) -> dict:
    try:
        proc = subprocess.run(
            command,
            cwd=ROOT,
            text=True,
            capture_output=True,
            timeout=timeout,
            check=False,
        )
        result = {
            "name": name,
            "status": "PASS" if proc.returncode == 0 else "FAIL",
            "returnCode": proc.returncode,
            "command": command,
            "stdout": proc.stdout[-50000:],
            "stderr": proc.stderr[-50000:],
        }
    except FileNotFoundError as exc:
        result = {"name": name, "status": "UNAVAILABLE", "command": command, "error": str(exc)}
    except subprocess.TimeoutExpired as exc:
        result = {
            "name": name,
            "status": "UNAVAILABLE",
            "command": command,
            "error": f"timeout after {timeout}s",
            "stdout": (exc.stdout or "")[-10000:] if isinstance(exc.stdout, str) else "",
            "stderr": (exc.stderr or "")[-10000:] if isinstance(exc.stderr, str) else "",
        }
    return result


def internal_checks() -> list[dict]:
    checks: list[dict] = []

    # JSON parse
    errors = []
    for path in ROOT.rglob("*.json"):
        if "test-results" in path.parts:
            continue
        try:
            json.loads(path.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            errors.append({"file": str(path.relative_to(ROOT)), "error": str(exc)})
    checks.append({"name": "json-parse", "status": "PASS" if not errors else "FAIL", "errors": errors})

    # HTML local references
    import re

    html = (ROOT / "REC_v0.8.x.html").read_text(encoding="utf-8")
    refs = re.findall(r'(?:src|href)=["\']([^"\']+)["\']', html)
    missing = []
    for ref in refs:
        if ref.startswith(("http://", "https://", "data:", "#", "javascript:")):
            continue
        clean = ref.split("?", 1)[0].split("#", 1)[0]
        if clean and not (ROOT / clean).exists():
            missing.append(ref)
    checks.append({"name": "html-local-references", "status": "PASS" if not missing else "FAIL", "missing": missing})

    # JS syntax when Node is available
    if shutil.which("node"):
        failures = []
        for path in sorted((ROOT / "js").glob("*.js")):
            p = subprocess.run(["node", "--check", str(path)], text=True, capture_output=True)
            if p.returncode != 0:
                failures.append({"file": str(path.relative_to(ROOT)), "stderr": p.stderr[-4000:]})
        checks.append({"name": "javascript-syntax", "status": "PASS" if not failures else "FAIL", "failures": failures})
    else:
        checks.append({"name": "javascript-syntax", "status": "UNAVAILABLE", "reason": "node not installed"})
    return checks


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--browser", action="store_true", help="also run browser integration smoke when dependencies exist")
    args = parser.parse_args()

    results = internal_checks()
    results.append(run("generate-unit", ["node", "tools/REC_Generate_Unit_Test.js"]))
    results.append(run("generate-adversarial", ["node", "tools/REC_Generate_Adversarial_Test.js"]))
    results.append(run("generate-schema", [sys.executable, "tools/REC_Generate_Schema_Test.py"]))
    results.append(run("technical-inventory", [sys.executable, "tools/REC_Technical_Implementation_Inventory.py"]))
    if args.browser:
        results.append(run("generate-browser-integration", [sys.executable, "tools/REC_Generate_Integration_Smoke.py"], timeout=600))
        results.append(run("evidence-filter-ui-smoke", [sys.executable, "tools/REC_Evidence_Filter_UI_Smoke.py"], timeout=600))

    statuses = [r["status"] for r in results]
    report = {
        "kind": "rec-v0.8.x-first-pass-test-report",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "releaseStatus": "VALIDATION REQUIRED",
        "scope": "static integration and existing core tests; not full behavioral validation of new modules",
        "results": results,
        "summary": {
            "total": len(results),
            "pass": statuses.count("PASS"),
            "fail": statuses.count("FAIL"),
            "unavailable": statuses.count("UNAVAILABLE"),
        },
    }
    output = OUT_DIR / "REC_First_Pass_Test_Report.json"
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report["summary"], ensure_ascii=False, indent=2))
    print(f"Report: {output}")
    return 1 if "FAIL" in statuses else 0


if __name__ == "__main__":
    raise SystemExit(main())
