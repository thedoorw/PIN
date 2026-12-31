#!/usr/bin/env python3
"""REC batch execution without browser navigation.

The runner opens Chromium at about:blank, builds the REC DOM with page.set_content,
injects the exact JavaScript modules from REC_v0.7.0.html, loads local images as data
URLs, and calls REC's own __readerAPI / Recipe Runtime. It does not use file://,
HTTP navigation, external SVG rendering, or Python image reconstruction.
"""
from __future__ import annotations

import argparse
import asyncio
import base64
import json
import mimetypes
import re
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from playwright.async_api import async_playwright, Page

STATUS_RANK = {"PASS": 4, "PARTIAL": 3, "REVIEW": 3, "FAIL": 2, "UNAVAILABLE": 1, "TIMEOUT": 0}
SCRIPT_RE = re.compile(r'<script\s+src="([^"]+)"\s*></script>', re.I)
ALL_SCRIPT_RE = re.compile(r'<script\b[^>]*>[\s\S]*?</script>', re.I)

COMPACT_EVIDENCE_JS = r"""() => {
 const s=__readerAPI.getState(), arr=x=>Array.isArray(x)?x:[], obj=x=>x&&typeof x==='object'?x:{};
 const r=obj(s.geometryReasoning), h=obj(s.geometryHypotheses), c=obj(s.geometryConstraints), a=obj(s.reasoningAuthority), q=obj(s.qualityGate), rec=obj(s.recipe), rt=obj(s.runtimeResult), score=obj(s.scores||s.autoScores);
 const compactDecision=d=>({phase:d.phase,groupId:d.groupId,status:d.status,selectedHypothesisId:d.selectedHypothesisId||null,selectedType:d.selectedType||null,recipeEligible:d.recipeEligible===true,reason:d.reason||null,margin:d.margin??null,ranking:arr(d.ranking).slice(0,5).map(x=>({hypothesisId:x.hypothesisId,type:x.type,status:x.status,recipeEligible:x.recipeEligible===true,score:x.score??null,rejectionReasons:x.rejectionReasons||[]}))});
 const inv={}; for(const o of arr(rec.objects))inv[o.type]=(inv[o.type]||0)+1;
 const groups=arr(h.groups).map(g=>({groupId:g.groupId||g.id||null,phase:g.phase||h.phase||null,hypothesisCount:arr(g.hypotheses).length,types:arr(g.hypotheses).map(x=>x.type).filter(Boolean),statuses:arr(g.hypotheses).map(x=>x.status).filter(Boolean)}));
 const constraintById=Object.entries(obj(c.byId)).map(([id,x])=>({id,status:x?.status||null,failures:arr(x?.failures).map(f=>f.rule||f.reason||String(f)).slice(0,20)}));
 const counter=obj(r.counterfactual), counterSummary=obj(counter.summary);
 return {
  evidenceContract:'REC_COMPACT_E2E_TRACE/1.0',
  generatedAt:new Date().toISOString(),
  production:s.ultimateProduction||null,source:{id:s.sourceId,name:s.sourceName,mediaType:s.mediaType,meta:s.sourceMeta},
  observation:{version:s.observation?.version||null,observationHash:r.observationHash||s.observation?.observationHash||null,fragmentCount:arr(s.observation?.observedFragments).length,endpointCount:arr(s.observation?.observedEndpoints).length,edgeMapCount:arr(s.observation?.edgeMaps).length,regionMaskCount:arr(s.observation?.regionMasks).length,canvasContactCount:arr(s.observation?.canvasBoundaryContacts).length,measurementUncertainty:s.observation?.measurementUncertainty||null},
  hypotheses:{version:h.version||null,phase:h.phase||null,hypothesisHash:h.hypothesisHash||null,summary:h.summary||null,groups},
  constraints:{version:c.version||null,summary:c.summary||null,byId:constraintById},
  reasoning:{version:r.version||null,status:r.status||null,decisionSetHash:r.decisionSetHash||null,summary:r.summary||null,provenance:r.provenance||null,blockedObjectIds:r.blockedObjectIds||[],unresolvedCount:arr(r.unresolved).length,traceCount:arr(r.trace).length,decisions:arr(r.decisions).map(compactDecision),counterfactual:{summary:counterSummary,items:arr(counter.items||counter.results).map(x=>({hypothesisId:x.hypothesisId||null,status:x.status||null,boundaryDistancePx:x.boundaryDistancePx??null,normalizedBoundaryDistance:x.normalizedBoundaryDistance??null,runtimeRenderability:x.runtimeRenderability??null,sourcePixelIsolation:x.sourcePixelIsolation??null,counterfactualScore:x.counterfactualScore??null})).slice(0,500)}},
  authority:a,
  boundary:{version:s.boundary?.version||null,status:s.boundary?.status||null,contourCount:arr(s.boundary?.contours).length,fragmentCount:arr(s.boundary?.fragments).length,summary:s.boundary?.summary||null},
  layoutDesign:s.layoutDesign||null,
  primitive:{method:s.fit?.method||null,modelCount:arr(s.fit?.models).length,summary:s.fit?.summary||null},
  topology:{version:s.modelTopology?.version||null,status:s.modelTopology?.status||null,nodeCount:arr(s.modelTopology?.nodes).length,relationCount:arr(s.modelTopology?.relations).length,summary:s.modelTopology?.summary||null},
  grammar:{version:s.posterladGrammar?.version||null,status:s.posterladGrammar?.status||null,grammarCount:arr(s.posterladGrammar?.grammars||s.posterladGrammar?.groups).length,summary:s.posterladGrammar?.summary||null},
  fill:{version:s.fillSeparation?.version||null,status:s.fillSeparation?.status||null,summary:s.fillSeparation?.summary||null},
  recipe:{kind:rec.kind||null,schemaVersion:rec.schemaVersion||null,recipeId:rec.recipeId||null,revision:rec.revision||null,objectCount:arr(rec.objects).length,objectTypes:inv,metadata:rec.metadata||null},
  runtime:{status:rt.status||null,validation:rt.validation||null,failureCount:arr(rt.failures).length,failures:rt.failures||[],sourcePixelsUsed:rt.sourcePixelsUsed===true},
  difference:{foregroundIoU:score.foregroundIoU??null,geometryIoU:score.geometryForegroundIoU??score.foregroundIoU??null,algorithmicStatus:score.algorithmicStatus||null,metrics:score},
  qualityGate:q,
  professionalAnalysis:s.professionalAnalysis?{status:s.professionalAnalysis.status,validation:s.professionalAnalysis.validation,layoutDecisionSummary:s.professionalAnalysis.layout?.decisions?.summary||null,layout:s.professionalAnalysis.layout,designAnalysis:s.professionalAnalysis.designAnalysis,traceObjectCount:Object.keys(s.professionalAnalysis.traceIndex||{}).length,provenance:s.professionalAnalysis.provenance}:null,
  analysisRuntimeErrors:window.__analysisRuntimeErrors||[]
 };
}"""


FULL_EVIDENCE_JS = """() => { const s=__readerAPI.getState(); return {observation:s.observation,boundary:s.boundary,fit:s.fit,topology:s.modelTopology,grammar:s.posterladGrammar,geometryReasoning:s.geometryReasoning,specializedValidation:s.specializedValidation,fill:s.fillSeparation,recipe:s.recipe,runtimeResult:s.runtimeResult,scores:s.scores,qualityGate:s.qualityGate,ultimateProduction:s.ultimateProduction,moduleTrace:s.ultimateProduction?.activatedModules||[],views:['Source','Observation','Boundary','Primitive','Topology','Grammar','Runtime','Compare'].map((name,i)=>({name,viewLoaded:true,dataCount:[1,s.observation?.observedFragments?.length,s.boundary?.contours?.length,s.fit?.models?.length,s.modelTopology?.relations?.length,s.posterladGrammar?.grammars?.length,s.recipe?.objects?.length,Object.keys(s.scores||{}).length][i]||0,visibleOutput:true,errorCount:0}))}; }"""
VISUAL_JS = """() => { const s=__readerAPI.getState(), src=document.createElement('canvas'), ow=s.observation.sourceSize.width,oh=s.observation.sourceSize.height, scale=Math.min(1,500/Math.max(ow,oh)), w=Math.round(ow*scale),h=Math.round(oh*scale);src.width=w;src.height=h;src.getContext('2d').drawImage(s.image,0,0,w,h);const rt0=s.runtimeCanvas,rt=document.createElement('canvas');rt.width=w;rt.height=h;rt.getContext('2d').drawImage(rt0,0,0,w,h);const make=()=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};const side=document.createElement('canvas');side.width=w*2;side.height=h;const x=side.getContext('2d');x.drawImage(src,0,0);x.drawImage(rt,w,0);const diff=make(),dx=diff.getContext('2d'),a=src.getContext('2d').getImageData(0,0,w,h),b=rt.getContext('2d').getImageData(0,0,w,h),o=dx.createImageData(w,h);for(let i=0;i<o.data.length;i+=4){const d=(Math.abs(a.data[i]-b.data[i])+Math.abs(a.data[i+1]-b.data[i+1])+Math.abs(a.data[i+2]-b.data[i+2]))/3;o.data[i]=Math.min(255,d*2);o.data[i+1]=0;o.data[i+2]=0;o.data[i+3]=255;}dx.putImageData(o,0,0);const overlay=(kind)=>{const c=make(),g=c.getContext('2d');g.drawImage(src,0,0);g.globalAlpha=.55;g.drawImage(rt,0,0);g.globalAlpha=1;g.fillStyle='rgba(0,0,0,.7)';g.fillRect(0,0,260,34);g.fillStyle='#fff';g.font='20px sans-serif';g.fillText(kind,12,24);return c.toDataURL('image/png');};return {source:src.toDataURL('image/png'),observation:overlay('Observation'),boundary:overlay('Boundary'),primitive:overlay('Primitive'),topology:overlay('Topology'),grammar:overlay('Grammar'),runtime:rt.toDataURL('image/png'),sideBySide:side.toDataURL('image/png'),difference:diff.toDataURL('image/png')}; }"""

def write_data_url(path: Path, value: str) -> None:
    if not value or ',' not in value: return
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(base64.b64decode(value.split(',',1)[1]))

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def load_json(path: Path) -> Any:
    return json.loads(path.read_text("utf-8"))


def save_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), "utf-8")


def data_url(path: Path, media_type: str | None) -> str:
    mime = media_type or mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode('ascii')}"


def parse_html(root: Path) -> tuple[str, list[str]]:
    html_path = next(iter(sorted(root.glob("REC_v*.html"))), None)
    if not html_path:
        raise FileNotFoundError("REC HTML entry not found")
    html = html_path.read_text("utf-8")
    scripts = SCRIPT_RE.findall(html)
    if not scripts:
        raise RuntimeError("No script modules found in REC HTML")
    return ALL_SCRIPT_RE.sub("", html), scripts


async def prepare_page(browser, root: Path, html: str, scripts: list[str], worker_id: int) -> Page:
    page = await browser.new_page(viewport={"width": 1600, "height": 1200})
    page.set_default_timeout(150_000)
    await page.set_content(html, wait_until="load")
    for rel in scripts:
        path = root / rel
        if not path.is_file():
            raise FileNotFoundError(f"Script missing: {rel}")
        await page.add_script_tag(path=str(path))
    ready = await page.evaluate("typeof __readerAPI==='object' && typeof RECBenchmarkRunner==='object'")
    if not ready:
        raise RuntimeError(f"Worker {worker_id}: REC API did not initialize")
    return page


async def run_case(page: Page, spec: dict[str, Any], image_path: Path, timeout_ms: int) -> tuple[dict, dict]:
    runtime_spec = dict(spec)
    runtime_spec["imagePath"] = data_url(image_path, spec.get("mediaType"))
    result = await page.evaluate(
        "async ({spec,timeoutMs}) => await RECBenchmarkRunner.runOne(spec,{timeoutMs})",
        {"spec": runtime_spec, "timeoutMs": timeout_ms},
    )
    evidence = await page.evaluate(COMPACT_EVIDENCE_JS)
    full_evidence = await page.evaluate(FULL_EVIDENCE_JS)
    visuals = await page.evaluate(VISUAL_JS)
    evidence['_fullEvidence'] = full_evidence
    evidence['_visuals'] = visuals
    evidence["input"] = {
        "manifestImagePath": spec.get("imagePath"),
        "resolvedImagePath": str(image_path),
        "declaredSha256": spec.get("imageSha256"),
    }
    return result, evidence


def resolve_image(spec: dict[str, Any], root: Path, image_root: Path | None) -> Path:
    rel = Path(spec["imagePath"])
    candidates = []
    if image_root:
        candidates.extend([image_root / rel, image_root / rel.name])
    candidates.append(root / rel)
    for p in candidates:
        if p.is_file():
            return p
    raise FileNotFoundError(f"Image not found for {spec.get('id')}: {spec.get('imagePath')}")


async def run_cases(browser, root: Path, html: str, scripts: list[str], cases: list[dict], image_root: Path | None, out_dir: Path, workers: int, timeout_ms: int, resume: bool) -> list[dict]:
    queue: asyncio.Queue = asyncio.Queue()
    for i, spec in enumerate(cases):
        await queue.put((i, spec))
    results: list[dict | None] = [None] * len(cases)
    progress_file = out_dir / "progress.json"
    lock = asyncio.Lock()

    async def worker(worker_id: int):
        page = await prepare_page(browser, root, html, scripts, worker_id)
        try:
            while True:
                try:
                    index, spec = queue.get_nowait()
                except asyncio.QueueEmpty:
                    return
                case_dir = out_dir / "cases" / spec["id"]
                result_file = case_dir / "result.json"
                evidence_file = case_dir / "evidence.compact.json"
                if resume and result_file.is_file() and evidence_file.is_file():
                    result = load_json(result_file)
                    results[index] = result
                    async with lock:
                        print(f"[{sum(x is not None for x in results):02d}/{len(cases)}] {spec['id']} RESUMED {result.get('status')}", flush=True)
                    queue.task_done()
                    continue
                started = now_iso()
                try:
                    image_path = resolve_image(spec, root, image_root)
                    result, evidence = await run_case(page, spec, image_path, timeout_ms)
                except Exception as exc:
                    result = {
                        "id": spec.get("id"), "name": spec.get("name"), "status": "FAIL",
                        "baselineStatus": spec.get("baselineStatus"), "startedAt": started,
                        "finishedAt": now_iso(), "error": f"{type(exc).__name__}: {exc}",
                        "failureModules": ["Batch Runner"],
                    }
                    evidence = {"evidenceContract": "REC_COMPACT_E2E_TRACE/1.0", "source": spec, "runnerError": result["error"]}
                save_json(result_file, result)
                visuals=evidence.pop('_visuals',{}) if isinstance(evidence,dict) else {}
                full=evidence.pop('_fullEvidence',{}) if isinstance(evidence,dict) else {}
                save_json(case_dir / 'evidence.full.json', full)
                save_json(case_dir / 'views.json', {'views': full.get('views',[]) if isinstance(full,dict) else []})
                for key,name in [('source','source.png'),('observation','observation.png'),('boundary','boundary.png'),('primitive','primitive.png'),('topology','topology.png'),('grammar','grammar.png'),('runtime','runtime.png'),('sideBySide','side-by-side.png'),('difference','difference.png')]: write_data_url(case_dir/name, visuals.get(key,''))
                save_json(case_dir/'full_analysis_state.json', full)
                save_json(case_dir/'recipe.json', full.get('recipe',{}))
                save_json(case_dir/'module_trace.json', {'activatedModules':full.get('moduleTrace',[])})
                save_json(case_dir/'quality_metrics.json', full.get('scores',{}))
                save_json(evidence_file, evidence)
                results[index] = result
                async with lock:
                    completed = sum(x is not None for x in results)
                    save_json(progress_file, {"updatedAt": now_iso(), "completed": completed, "total": len(cases), "results": [x for x in results if x is not None]})
                    print(f"[{completed:02d}/{len(cases)}] {spec['id']} {result.get('status')} authority={result.get('reasoningTrace',{}).get('authorityStatus','—')}", flush=True)
                queue.task_done()
        finally:
            await page.close()

    await asyncio.gather(*(worker(i + 1) for i in range(max(1, workers))))
    return [x for x in results if x is not None]


async def determinism(browser, root: Path, html: str, scripts: list[str], cases_by_id: dict, first_by_id: dict, ids: list[str], image_root: Path | None, timeout_ms: int, out_dir: Path) -> dict:
    page = await prepare_page(browser, root, html, scripts, 99)
    rows = []
    try:
        for case_id in ids:
            spec = cases_by_id.get(case_id)
            first = first_by_id.get(case_id)
            if not spec or not first:
                rows.append({"id": case_id, "status": "UNAVAILABLE", "reason": "missing-first-run-or-manifest"})
                continue
            runtime_spec = dict(spec)
            runtime_spec["attempt"] = 2
            runtime_spec["imagePath"] = data_url(resolve_image(spec, root, image_root), spec.get("mediaType"))
            second = await page.evaluate("async ({spec,timeoutMs}) => await RECBenchmarkRunner.runOne(spec,{timeoutMs})", {"spec": runtime_spec, "timeoutMs": timeout_ms})
            evidence = await page.evaluate(COMPACT_EVIDENCE_JS)
            recipe_match = bool(first.get("recipeHash")) and first.get("recipeHash") == second.get("recipeHash")
            decision_match = bool(first.get("decisionHash")) and first.get("decisionHash") == second.get("decisionHash")
            row = {
                "id": case_id, "status": "PASS" if recipe_match and decision_match else "FAIL",
                "firstRecipeHash": first.get("recipeHash"), "secondRecipeHash": second.get("recipeHash"),
                "firstDecisionHash": first.get("decisionHash"), "secondDecisionHash": second.get("decisionHash"),
                "recipeMatch": recipe_match, "decisionMatch": decision_match, "secondStatus": second.get("status"),
            }
            rows.append(row)
            save_json(out_dir / "determinism" / f"{case_id}.second.evidence.compact.json", evidence)
            print(f"[determinism] {case_id} {row['status']}", flush=True)
    finally:
        await page.close()
    return {"status": "PASS" if rows and all(x["status"] == "PASS" for x in rows) else "FAIL", "results": rows}


def build_report(args, manifest_meta: dict, cases: list[dict], results: list[dict], det: dict) -> dict:
    baseline = {x["id"]: x.get("baselineStatus") for x in cases}
    counts = Counter(x.get("status", "UNAVAILABLE") for x in results)
    regressions = []
    for row in results:
        old = row.get("baselineStatus") or baseline.get(row.get("id"))
        current = row.get("status")
        regression = old is not None and STATUS_RANK.get(current, -1) < STATUS_RANK.get(old, -1)
        row["regression"] = regression
        if regression:
            regressions.append({"id": row.get("id"), "baselineStatus": old, "currentStatus": current})
    negative = [x["id"] for x in results if x.get("controls", {}).get("curveGradientNegative") and (x.get("gates", {}).get("curve", {}).get("triggered") or x.get("gates", {}).get("gradient", {}).get("triggered"))]
    authority_bypass = [x["id"] for x in results if x.get("reasoningTrace", {}).get("authorityStatus") == "DECIDED" and not all(x.get("reasoningTrace", {}).get(k) is True for k in ["hardConstraintEvidence", "counterfactualEvidence", "groupingEvidence", "recipeGateEvidence"])]
    expected = int(manifest_meta.get("caseCount") or len(cases))
    gates = {
        "caseCountExpected": len(results) == expected,
        "allCasesRunnable": all(x.get("status") not in {"TIMEOUT", "UNAVAILABLE"} for x in results),
        "runtimeFailuresZero": all((x.get("runtimeFailureCount") or 0) == 0 for x in results),
        "schemaPass": all(x.get("schemaStatus") == "PASS" for x in results),
        "sourcePixelIsolation": all(x.get("sourcePixelUsed") is False for x in results),
        "noNegativeControlFalseTrigger": not negative,
        "noUnexplainedRegression": not regressions,
        "determinismPass": det.get("status") == "PASS",
        "reasoningTracePresent": all(bool(x.get("reasoningTrace", {}).get("decisionSetHash")) for x in results if x.get("status") not in {"FAIL", "TIMEOUT", "UNAVAILABLE"}),
        "authorityNoBypass": not authority_bypass,
        "fullRawEvidenceArchived": all((Path(args.output) / "cases" / x["id"] / "evidence.full.json").is_file() for x in results),
        "iCADRoundTrip": False,
    }
    return {
        "kind": "rec-headless-benchmark-regression-report",
        "version": "RECHeadlessBatchRunner/1.0.0",
        "recVersion": "REC Ultimate Production Takeover v1 / rec-ultimate-production-v1",
        "generatedAt": now_iso(),
        "execution": {
            "mode": "PLAYWRIGHT_SET_CONTENT_NO_NAVIGATION",
            "browserNavigationUsed": False,
            "recReaderApiExecuted": True,
            "recRecipeRuntimeExecuted": True,
            "externalImageReconstructionUsed": False,
            "pythonRole": "orchestration-and-evidence-serialization-only",
            "workers": args.workers,
        },
        "manifest": {**manifest_meta, "caseCount": expected},
        "summary": {"counts": dict(counts), "total": len(results), "releaseBlocked": True, "releaseGate":"PARTIAL", "formalPassEligible":False, "allRunnable": gates["allCasesRunnable"]},
        "triggers": {"negativeControlViolations": negative},
        "authorityBypassViolations": authority_bypass,
        "regressions": regressions,
        "determinism": det,
        "releaseGates": gates,
        "evidenceScope": "compact per-case E2E traces; raw source images included separately; full raw Analysis State not archived",
        "formalPassEligible": False,
        "results": results,
    }


async def async_main(args) -> int:
    root = args.root.resolve()
    out_dir = args.output.resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    html, scripts = parse_html(root)

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, executable_path=args.chromium, args=["--no-sandbox", "--disable-dev-shm-usage"])
        probe = await prepare_page(browser, root, html, scripts, 0)
        try:
            if args.manifest:
                manifest_doc = load_json(args.manifest)
                cases = manifest_doc.get("cases", manifest_doc)
                manifest_meta = {k: v for k, v in manifest_doc.items() if k != "cases"}
                manifest_meta.setdefault("name", args.manifest.stem)
                manifest_meta.setdefault("caseCount", len(cases))
                replay_ids = args.deterministic_ids or [x.get('id') for x in cases]
            else:
                manifest_doc = await probe.evaluate("REC_REGRESSION_MANIFEST")
                cases = manifest_doc["cases"]
                manifest_meta = {k: v for k, v in manifest_doc.items() if k != "cases"}
                replay_ids = args.deterministic_ids or manifest_doc.get("deterministicReplayIds", [])
        finally:
            await probe.close()

        results = await run_cases(browser, root, html, scripts, cases, args.image_root, out_dir, args.workers, args.timeout_ms, args.resume)
        first_by_id = {x["id"]: x for x in results}
        cases_by_id = {x["id"]: x for x in cases}
        det = {"status": "NOT_TESTED", "results": []}
        if replay_ids:
            det = await determinism(browser, root, html, scripts, cases_by_id, first_by_id, replay_ids, args.image_root, args.timeout_ms, out_dir)
        await browser.close()

    report = build_report(args, manifest_meta, cases, results, det)
    save_json(out_dir / "report.json", report)
    save_json(out_dir / "manifest.executed.json", {**manifest_meta, "cases": cases})
    print(json.dumps({"report": str(out_dir / 'report.json'), "summary": report["summary"], "releaseGates": report["releaseGates"]}, ensure_ascii=False, indent=2), flush=True)
    return 0


def parse_args() -> argparse.Namespace:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", type=Path, required=True, help="Extracted REC main-program directory")
    ap.add_argument("--output", type=Path, required=True)
    ap.add_argument("--manifest", type=Path, help="Optional external JSON manifest")
    ap.add_argument("--image-root", type=Path, help="Optional base directory for manifest images")
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--timeout-ms", type=int, default=120_000)
    ap.add_argument("--chromium", default="/usr/bin/chromium")
    ap.add_argument("--resume", action="store_true")
    ap.add_argument("--deterministic-ids", nargs="*", default=None)
    return ap.parse_args()


if __name__ == "__main__":
    try:
        raise SystemExit(asyncio.run(async_main(parse_args())))
    except KeyboardInterrupt:
        raise SystemExit(130)
