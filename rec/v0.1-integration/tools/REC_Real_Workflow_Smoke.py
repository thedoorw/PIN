#!/usr/bin/env python3
from __future__ import annotations
import asyncio, json, re
from pathlib import Path
from datetime import datetime, timezone
from playwright.async_api import async_playwright
ROOT=Path(__file__).resolve().parents[1]

def inline_html():
    html=(ROOT/'REC_v0.8.x.html').read_text(encoding='utf-8')
    def css_repl(m):
        path=ROOT/m.group(1)
        return '<style>'+path.read_text(encoding='utf-8')+'</style>' if path.exists() else ''
    html=re.sub(r'<link[^>]+href="([^"]+)"[^>]*>',css_repl,html)
    def js_repl(m):
        path=ROOT/m.group(1)
        if not path.exists(): return ''
        code=path.read_text(encoding='utf-8').replace('</script>','<\\/script>')
        return '<script>'+code+'</script>'
    html=re.sub(r'<script\s+src="([^"]+)"\s*></script>',js_repl,html)
    return html

async def main():
  async with async_playwright() as p:
    browser=await p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=await browser.new_page(viewport={"width":1440,"height":900})
    errors=[]; page.on('pageerror',lambda e: errors.append(str(e)))
    await page.set_content(inline_html(),wait_until='load',timeout=120000)
    await page.wait_for_function('window.__readerAPI && window.RECRealWorkflowController',timeout=30000)
    result=await page.evaluate("""async()=>{
      const ids=Object.keys(window.READER_BENCHMARKS||{});
      const id=ids.includes('posterlad-072')?'posterlad-072':ids[0];
      await window.__readerAPI.loadBenchmark(id);
      const s=window.__readerAPI.getState();
      const object=s.recipe?.objects?.find(o=>['circle','rectangle','roundedRectangle','ellipse','ring','annulus'].includes(o.type))||s.recipe?.objects?.[0];
      if(!object)return {status:'FAIL',reason:'no-recipe-object',benchmarkId:id};
      const path=object.center?'center.x':Number.isFinite(Number(object.x))?'x':Number.isFinite(Number(object.rotation))?'rotation':'style.opacity';
      const before=path==='center.x'?object.center.x:path==='style.opacity'?(object.style?.opacity??1):object[path];
      const value=Number(before||0)+(path==='style.opacity'?-0.1:1);
      const traceBefore=window.RECRealWorkflowController.select(object.id,'workflow-smoke');
      const commit=window.RECRealWorkflowController.commit({objectId:object.id,path,value,reason:'workflow-smoke'});
      const afterState=window.__readerAPI.getState();
      const afterObject=afterState.recipe.objects.find(o=>o.id===object.id);
      const after=path==='center.x'?afterObject.center.x:path==='style.opacity'?afterObject.style?.opacity:afterObject[path];
      return {status:commit.status,benchmarkId:id,analysisRunId:afterState.analysisState?.runId,objectId:object.id,path,before,after,traceStages:traceBefore?Object.keys(traceBefore.evidenceByStage||{}):[],affected:commit.report?.affectedObjectIds||[],schema:commit.report?.schema?.status,runtime:commit.report?.runtime?.status,runtimeFailures:commit.report?.runtime?.failures?.length,sourcePixelsUsed:commit.report?.runtime?.sourcePixelsUsed,qa:afterState.analysisState?.qa?.status,uiPanel:!!document.getElementById('dailyRecipeObjectSelect')};
    }""")
    result['pageErrors']=errors;result['timestamp']=datetime.now(timezone.utc).isoformat()
    out=ROOT/'validation-evidence'/'current'/'real-workflow';out.mkdir(parents=True,exist_ok=True)
    (out/'REC_Real_Workflow_Smoke.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    await page.screenshot(path=str(out/'REC_Real_Workflow_Smoke.png'),full_page=False)
    await browser.close(); print(json.dumps(result,ensure_ascii=False,indent=2))
    if result.get('status') not in ('VALIDATION REQUIRED','PARTIAL') or errors or result.get('schema')!='PASS' or result.get('runtime')=='FAIL': raise SystemExit(1)
if __name__=='__main__': asyncio.run(main())
