#!/usr/bin/env python3
from __future__ import annotations

import argparse
import asyncio
import json
import re
from datetime import datetime, timezone
from pathlib import Path

from playwright.async_api import async_playwright


def build_inline_html(root: Path) -> str:
    html = (root / "REC_v0.8.x.html").read_text(encoding="utf-8")
    html = re.sub(r"<script\b[^>]*>.*?</script>", "", html, flags=re.S | re.I)
    html = re.sub(r"<link[^>]+rec-ui-workspace\.css[^>]*>", "", html, flags=re.I)
    css = (root / "css" / "rec-ui-workspace.css").read_text(encoding="utf-8")
    controller = (root / "js" / "rec-ui-workspace-controller.js").read_text(encoding="utf-8")
    html = html.replace("</head>", f"<style>{css}</style></head>")
    html = html.replace("</body>", f"<script>{controller}</script></body>")
    return html


async def inspect_status_contract(page) -> dict:
    truth_table = await page.evaluate(
        """() => {
          const api=window.RECUIWorkspaceController;
          const wrap=runtime=>({analysisState:{runId:'run-current',runtime}});
          return {
            sourcePixelsUsedTrue:api.getSourcePixelIsolationRecord(wrap({status:'PASS',sourcePixelsUsed:true})),
            sourcePixelsUsedFalse:api.getSourcePixelIsolationRecord(wrap({status:'PASS',sourcePixelsUsed:false})),
            leakDetectedTrue:api.getSourcePixelIsolationRecord(wrap({status:'PASS',sourcePixelLeakDetected:true})),
            leakDetectedFalse:api.getSourcePixelIsolationRecord(wrap({status:'PASS',sourcePixelLeakDetected:false})),
            isolationPassedTrue:api.getSourcePixelIsolationRecord(wrap({status:'PASS',sourcePixelIsolationPassed:true})),
            isolationPassedFalse:api.getSourcePixelIsolationRecord(wrap({status:'PASS',sourcePixelIsolationPassed:false})),
            fieldMissing:api.getSourcePixelIsolationRecord(wrap({status:'PASS'})),
            moduleMissing:api.getSourcePixelIsolationRecord({analysisState:{runId:'run-current',runtime:null}}),
            conflict:api.getSourcePixelIsolationRecord(wrap({status:'PASS',sourcePixelsUsed:false,sourcePixelIsolationPassed:false}))
          };
        }"""
    )

    state_results = await page.evaluate(
        """() => {
          const api=window.RECUIWorkspaceController;
          const base=(observation,timestamps={observation:'2026-07-22T00:00:00Z'})=>({analysisState:{runId:'run-current',timestamps,observation}});
          const noData=api.getTechnicalMetrics(base({status:'PASS',observedFragments:[],observedEndpoints:[],measurementUncertainty:{}}),'source');
          const noWarning=api.getTechnicalMetrics(base({status:'PASS',observedFragments:[],observedEndpoints:[],measurementUncertainty:{},warnings:[],errors:[]}),'source');
          const notTested=api.getTechnicalMetrics(base({observedFragments:[],observedEndpoints:[]},{}),'source');
          const mismatch=api.getTechnicalMetrics(base({status:'PASS',analysisRunId:'run-old',observedFragments:[],warnings:[],errors:[]}),'source');
          return {noData,noWarning,notTested,mismatch};
        }"""
    )

    # Render one bound state to verify DOM metadata and neutral/no-warning wording.
    await page.evaluate(
        """() => {
          window.__syntheticState={analysisState:{
            runId:'run-current',
            timestamps:{observation:'2026-07-22T00:00:00Z'},
            observation:{status:'PASS',observedFragments:[],observedEndpoints:[],measurementUncertainty:{},warnings:[],errors:[]}
          }};
          window.__readerAPI={getState:()=>window.__syntheticState};
          window.RECUIWorkspaceController.renderTechnical();
        }"""
    )
    source_dom = await page.evaluate(
        """() => {
          const card=document.querySelector('.technical-card[data-view="source"]');
          const lines=[...card.querySelectorAll('.technical-quality-line')];
          const warning=card.querySelector('.technical-quality-warning');
          return {
            status:card.querySelector('[data-role="status"]')?.textContent,
            warningText:warning?.textContent,
            warningState:warning?.dataset.warningState,
            metricRecords:lines.map(line=>({
              sourcePath:line.dataset.sourcePath,
              analysisRunId:line.dataset.analysisRunId,
              status:line.dataset.metricStatus,
              evidenceState:line.dataset.evidenceState
            }))
          };
        }"""
    )
    await page.evaluate("delete window.__readerAPI; delete window.__syntheticState")
    return {"truthTable": truth_table, "stateResults": state_results, "sourceDOM": source_dom}


async def inspect_viewport(page, root: Path, width: int, height: int) -> dict:
    await page.set_viewport_size({"width": width, "height": height})
    await page.wait_for_timeout(100)
    viewport_name = f"{width}x{height}"
    ui_dir = root / "validation-evidence" / "current" / "ui"
    ui_dir.mkdir(parents=True, exist_ok=True)

    daily_metrics = await page.evaluate(
        """() => {
          const left=document.querySelector('.daily-left').getBoundingClientRect();
          const center=document.querySelector('.daily-center').getBoundingClientRect();
          const right=document.querySelector('.daily-right').getBoundingClientRect();
          return {leftWidth:left.width,centerWidth:center.width,rightWidth:right.width,sideDiff:Math.abs(left.width-right.width)};
        }"""
    )
    await page.screenshot(path=str(ui_dir / f"REC_UI_{viewport_name}_第三次修改_日常工作區.png"), full_page=False)

    before_center = daily_metrics["centerWidth"]
    await page.locator(".daily-left-toggle").click()
    await page.locator(".daily-right-toggle").click()
    await page.wait_for_timeout(250)
    collapsed_metrics = await page.evaluate(
        """() => {
          const shell=document.querySelector('#dailyShell');
          const center=document.querySelector('.daily-center').getBoundingClientRect();
          const left=document.querySelector('.daily-left').getBoundingClientRect();
          const right=document.querySelector('.daily-right').getBoundingClientRect();
          return {classes:shell.className,centerWidth:center.width,leftWidth:left.width,rightWidth:right.width};
        }"""
    )
    await page.locator(".daily-left-toggle").click()
    await page.locator(".daily-right-toggle").click()
    await page.wait_for_timeout(200)

    await page.locator('#dailyWorkNav button[data-work="recipe"]').click()
    recipe_state = {
        "title": await page.locator("#compareModeTitle").inner_text(),
        "analyzeNavInactive": "inactive" in (await page.locator("#dailyAnalyzeNav").get_attribute("class") or ""),
        "recipePlaceholderVisible": await page.locator("#dailyRecipeControls").is_visible(),
        "recipePreviewUIStatus": await page.locator('[data-status="recipe-preview-ui"]').inner_text(),
        "parametricEditingStatus": await page.locator('[data-status="parametric-editing"]').inner_text(),
    }
    await page.locator('#dailyWorkNav button[data-work="analyze"]').click()
    await page.locator('#dailyAnalyzeNav button[data-view="split"]').click()
    split_state = {
        "title": await page.locator("#compareModeTitle").inner_text(),
        "splitClass": "is-split" in (await page.locator(".daily-compare-stage").get_attribute("class") or ""),
    }

    await page.locator("#workspaceToggle").click()
    await page.wait_for_timeout(200)
    technical_grid_before = await page.locator("#technicalViewGrid").bounding_box()
    technical = {
        "toggleText": await page.locator("#workspaceToggle").inner_text(),
        "viewLabels": await page.locator(".technical-card-title b").all_inner_texts(),
        "cardCount": await page.locator(".technical-card").count(),
        "gridColumns": await page.locator("#technicalViewGrid").evaluate("el => getComputedStyle(el).gridTemplateColumns.split(' ').length"),
        "leftDrawerDefaultClosed": not await page.locator("#technicalLeftDrawer").evaluate("el=>el.classList.contains('open')"),
        "rightDrawerDefaultClosed": not await page.locator("#technicalRightDrawer").evaluate("el=>el.classList.contains('open')"),
        "initialWarningStates": await page.locator(".technical-quality-warning").evaluate_all("els=>els.map(el=>el.dataset.warningState||null)"),
        "containsLegacyNoReportedWarning": await page.locator("body").evaluate("el=>el.innerText.includes('No reported warning')"),
    }
    await page.screenshot(path=str(ui_dir / f"REC_UI_{viewport_name}_第三次修改_AI八視圖區.png"), full_page=False)

    await page.locator("#technicalLeftDrawerBtn").click()
    await page.wait_for_timeout(220)
    technical_grid_after_drawer = await page.locator("#technicalViewGrid").bounding_box()
    technical["drawerOverlayKeepsGridWidth"] = abs((technical_grid_before or {}).get("width", 0) - (technical_grid_after_drawer or {}).get("width", 0)) <= 1
    await page.locator("#technicalLeftClose").click()

    await page.locator('.technical-card[data-view="boundary"] [data-action="focus"]').click()
    await page.wait_for_timeout(120)
    focus_state = {
        "class": await page.locator("#technicalViewGrid").get_attribute("class"),
        "visibleCards": await page.locator(".technical-card:visible").count(),
        "hint": await page.locator("#technicalSelectionHint").inner_text(),
        "syncDisabled": await page.locator("#technicalSyncViewport").is_disabled(),
    }
    await page.locator("#technicalGridReset").click()
    await page.locator('.technical-card[data-view="boundary"] [data-action="compare"]').click()
    await page.locator('.technical-card[data-view="primitive"] [data-action="compare"]').click()
    await page.wait_for_timeout(120)
    compare_state = {
        "class": await page.locator("#technicalViewGrid").get_attribute("class"),
        "visibleCards": await page.locator(".technical-card:visible").count(),
        "hint": await page.locator("#technicalSelectionHint").inner_text(),
        "syncChecked": await page.locator("#technicalSyncViewport").is_checked(),
        "syncDisabled": await page.locator("#technicalSyncViewport").is_disabled(),
    }

    await page.locator("#technicalGridReset").click()
    await page.evaluate("window.__readerAPI={getState:()=>({selectedModelId:'object-001'})}")
    await page.evaluate("document.getElementById('technicalAutoInspector').checked=true")
    await page.evaluate("window.dispatchEvent(new Event('rec:selection-changed'))")
    await page.wait_for_timeout(80)
    auto_overview_open = await page.locator("#technicalRightDrawer").evaluate("el=>el.classList.contains('open')")
    await page.locator('.technical-card[data-view="runtime"] [data-action="focus"]').click()
    await page.evaluate("window.dispatchEvent(new Event('rec:selection-changed'))")
    await page.wait_for_timeout(100)
    auto_focus_open = await page.locator("#technicalRightDrawer").evaluate("el=>el.classList.contains('open')")
    if auto_focus_open:
        await page.locator("#technicalRightClose").click()
    await page.evaluate("delete window.__readerAPI")

    contract = await inspect_status_contract(page)

    await page.locator("#workspaceToggle").click()
    await page.wait_for_timeout(100)

    return {
        "viewport": viewport_name,
        "daily": {
            **daily_metrics,
            "equalSidebars": daily_metrics["sideDiff"] <= 1,
            "collapsed": collapsed_metrics,
            "centerExpandedAfterCollapse": collapsed_metrics["centerWidth"] > before_center,
            "workModes": await page.locator("#dailyWorkNav button").all_inner_texts(),
            "analyzeViews": await page.locator("#dailyAnalyzeNav button").all_inner_texts(),
            "recipeState": recipe_state,
            "splitState": split_state,
        },
        "technical": {
            **technical,
            "focus": focus_state,
            "compare": compare_state,
            "autoInspectorOverviewOpened": auto_overview_open,
            "autoInspectorFocusOpened": auto_focus_open,
            "statusContract": contract,
        },
    }


def truth_table_pass(table: dict) -> bool:
    expected = {
        "sourcePixelsUsedTrue": "FAIL",
        "sourcePixelsUsedFalse": "PASS",
        "leakDetectedTrue": "FAIL",
        "leakDetectedFalse": "PASS",
        "isolationPassedTrue": "PASS",
        "isolationPassedFalse": "FAIL",
        "fieldMissing": "NOT TESTED",
        "moduleMissing": "UNAVAILABLE",
        "conflict": "VALIDATION REQUIRED",
    }
    return all(table.get(key, {}).get("status") == value for key, value in expected.items())


async def main(args: argparse.Namespace) -> None:
    root = Path(args.root).resolve()
    html = build_inline_html(root)
    results = []
    page_errors = []
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(
            headless=True,
            executable_path=args.chromium,
            args=["--no-sandbox", "--disable-dev-shm-usage"],
        )
        for width, height in [(1366, 768), (1920, 1080)]:
            page = await browser.new_page(viewport={"width": width, "height": height})
            page.set_default_timeout(10000)
            local_errors = []
            page.on("pageerror", lambda error, bucket=local_errors: bucket.append(str(error)))
            page.on("console", lambda message, bucket=local_errors: bucket.append(f"console:{message.type}:{message.text}") if message.type == "error" else None)
            await page.set_content(html, wait_until="load", timeout=120000)
            await page.wait_for_timeout(500)
            results.append(await inspect_viewport(page, root, width, height))
            page_errors.extend([f"{width}x{height}:{error}" for error in local_errors])
            await page.close()
        await browser.close()

    expected_views = [
        "01 Source／Observation", "02 Boundary", "03 Primitive", "04 Topology",
        "05 Grammar", "06 Fill", "07 Runtime", "08 Difference／QA",
    ]
    checks = {
        "javascriptErrorsZero": len(page_errors) == 0,
        "equalSidebarsAllViewports": all(item["daily"]["equalSidebars"] for item in results),
        "collapseExpandsCenterAllViewports": all(item["daily"]["centerExpandedAfterCollapse"] for item in results),
        "recipeStatusSeparated": all(item["daily"]["recipeState"]["recipePreviewUIStatus"] == "PASS" and item["daily"]["recipeState"]["parametricEditingStatus"] == "NOT COMPLETED" for item in results),
        "workModeHierarchy": all(item["daily"]["workModes"] == ["Analyze", "Recipe Preview", "Generate"] for item in results),
        "analyzeViewHierarchy": all(item["daily"]["analyzeViews"] == ["Source", "Runtime", "Split", "Overlay"] for item in results),
        "technicalViewOrder": all(item["technical"]["viewLabels"] == expected_views for item in results),
        "technicalFourByTwo": all(item["technical"]["cardCount"] == 8 and item["technical"]["gridColumns"] == 4 for item in results),
        "drawersDefaultClosedOverlay": all(item["technical"]["leftDrawerDefaultClosed"] and item["technical"]["rightDrawerDefaultClosed"] and item["technical"]["drawerOverlayKeepsGridWidth"] for item in results),
        "focusOperation": all("focus-mode" in (item["technical"]["focus"]["class"] or "") and item["technical"]["focus"]["visibleCards"] == 1 for item in results),
        "compareOperation": all("compare-mode" in (item["technical"]["compare"]["class"] or "") and item["technical"]["compare"]["visibleCards"] == 2 and item["technical"]["compare"]["syncChecked"] and not item["technical"]["compare"]["syncDisabled"] for item in results),
        "autoInspectorLimitedToDetailMode": all(not item["technical"]["autoInspectorOverviewOpened"] and item["technical"]["autoInspectorFocusOpened"] for item in results),
        "legacyNoReportedWarningRemoved": all(not item["technical"]["containsLegacyNoReportedWarning"] for item in results),
        "sourcePixelIsolationTruthTable": all(truth_table_pass(item["technical"]["statusContract"]["truthTable"]) for item in results),
        "warningStatesDistinguished": all(
            item["technical"]["statusContract"]["stateResults"]["noData"]["warning"]["state"] == "NO_DATA"
            and item["technical"]["statusContract"]["stateResults"]["noWarning"]["warning"]["state"] == "NONE"
            and item["technical"]["statusContract"]["stateResults"]["notTested"]["warning"]["state"] == "NOT_TESTED"
            for item in results
        ),
        "runMismatchBlocked": all(item["technical"]["statusContract"]["stateResults"]["mismatch"]["status"] == "RUN MISMATCH" for item in results),
        "metricProvenanceContract": all(
            item["technical"]["statusContract"]["sourceDOM"]["warningState"] == "NONE"
            and all(record["sourcePath"].startswith("analysisState.") and record["analysisRunId"] == "run-current" and record["status"] and record["evidenceState"] for record in item["technical"]["statusContract"]["sourceDOM"]["metricRecords"])
            for item in results
        ),
    }
    report = {
        "kind": "REC_UI_Third_Modification_Smoke",
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "status": "PASS" if all(checks.values()) else "FAIL",
        "scope": "UI layout, interaction, status contract, and Analysis State binding smoke only; no real-image analysis validation",
        "pageErrors": page_errors,
        "checks": checks,
        "results": results,
        "recipePreviewUI": "PASS" if checks["recipeStatusSeparated"] else "FAIL",
        "parametricRecipeEditing": "NOT COMPLETED",
        "realOperationEffect": "VALIDATION REQUIRED",
    }
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"status": report["status"], "checks": checks, "output": str(output)}, ensure_ascii=False, indent=2))
    raise SystemExit(0 if report["status"] == "PASS" else 1)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--chromium", default="/usr/bin/chromium")
    asyncio.run(main(parser.parse_args()))
