#!/usr/bin/env python3
from __future__ import annotations
import argparse, asyncio, importlib.util, json
from pathlib import Path


def load_runner(root: Path):
    path=root/'tools'/'REC_Headless_Batch_Runner.py'
    spec=importlib.util.spec_from_file_location('rec_runner',path)
    mod=importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
    return mod

async def main_async(args):
    root=Path(args.root).resolve(); out=Path(args.output).resolve(); out.parent.mkdir(parents=True,exist_ok=True)
    runner=load_runner(root)
    manifest=json.loads((root/'regression-data'/'work-package-a-seven-cases.json').read_text('utf-8'))
    case=next(x for x in manifest['cases'] if x['id']=='PL-007')
    image=runner.resolve_image(case,root,None)
    html,scripts=runner.parse_html(root)
    from playwright.async_api import async_playwright
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
        page=await runner.prepare_page(browser,root,html,scripts,1)
        result,_=await runner.run_case(page,case,image,180000)
        payload=await page.evaluate(r"""async () => {
          const checks=[]; const add=(name,pass,detail=null)=>checks.push({name,pass:!!pass,detail});
          const s=__readerAPI.getState(), F=RECEvidenceFilterController;
          RECProfessionalApp.render();
          add('unit-self-test',F.selfTest().status==='PASS',F.selfTest());
          const target=s.fit?.models?.[0]?.id||null;
          if(target){RECReviewWorkbenchController.addCorrectedEvidence(s,{targetId:target,claim:{note:'ui-smoke'},reason:'evidence-filter-ui-smoke'});RECProfessionalAnalyzer.build(s,{reason:'evidence-filter-ui-smoke'});RECProfessionalApp.render();}
          const before=F.dataIntegritySnapshot(s), runtimeBefore={status:s.runtimeResult?.status,failures:s.runtimeResult?.failures?.length||0,objects:s.recipe?.objects?.length||0};
          window.__filterEventCount=0; window.addEventListener('rec:evidence-filter-changed',()=>window.__filterEventCount++);
          const setOne=(name,value)=>{const el=document.querySelector(`#evidenceFilter input[value="${name}"]`); if(el.checked!==value){el.checked=value;el.dispatchEvent(new Event('change',{bubbles:true}));}};
          const setAll=value=>F.STATES.forEach(x=>setOne(x,value));
          const viewButtons=[...document.querySelectorAll('#professionalViewTabs button')];
          setAll(true); RECProfessionalApp.render();
          const sourceAll=Number(document.getElementById('professionalViewCanvas').dataset.evidenceOverlayCount||0);
          setOne('measured',false); viewButtons.find(x=>x.dataset.view==='source').click();
          const sourceNoMeasured=Number(document.getElementById('professionalViewCanvas').dataset.evidenceOverlayCount||0);
          add('canvas-measured-filter',sourceNoMeasured<sourceAll,{sourceAll,sourceNoMeasured});
          setOne('measured',true);
          const overlayStateResults=[];
          for(const stateName of F.STATES){
            setAll(true); const beforeByView={};
            for(const button of viewButtons){button.click();beforeByView[button.dataset.view]=Number(document.getElementById('professionalViewCanvas').dataset.evidenceOverlayCount||0);}
            setOne(stateName,false); const afterByView={};
            for(const button of viewButtons){button.click();afterByView[button.dataset.view]=Number(document.getElementById('professionalViewCanvas').dataset.evidenceOverlayCount||0);}
            overlayStateResults.push({state:stateName,beforeByView,afterByView,affected:Object.keys(beforeByView).filter(v=>afterByView[v]<beforeByView[v])});
          }
          add('canvas-four-state-filter',overlayStateResults.every(x=>x.affected.length>0),overlayStateResults);
          const viewResults=[];
          for(const stateName of F.STATES){
            setAll(true); setOne(stateName,false);
            for(const button of viewButtons){button.click(); const count=document.querySelectorAll(`#professionalViewContent [data-evidence-state="${stateName}"]`).length; viewResults.push({state:stateName,view:button.dataset.view,remaining:count});}
          }
          add('eight-view-list-filter',viewResults.every(x=>x.remaining===0),viewResults.filter(x=>x.remaining!==0));
          setAll(true); viewButtons.find(x=>x.dataset.view==='qa').click();
          const correctedOn=document.querySelectorAll('#professionalViewContent [data-evidence-state="corrected"]').length;
          setOne('corrected',false);
          const correctedOff=document.querySelectorAll('#professionalViewContent [data-evidence-state="corrected"]').length;
          add('review-corrected-filter',correctedOn>0&&correctedOff===0,{correctedOn,correctedOff});
          setAll(true);
          if(target){document.getElementById('professionalObjectSelect').value=target;document.getElementById('professionalObjectSelect').dispatchEvent(new Event('change',{bubbles:true}));setOne('measured',false);const text=document.getElementById('professionalTrace').textContent;add('object-trace-filter',/filtered/.test(text),text.slice(0,300));setOne('measured',true);} else add('object-trace-filter',false,'no target model');
          setOne('inferred',false);document.getElementById('reconstructWorkspaceBtn').click();
          const persistedReconstruct=RECProfessionalApp.getUIState().evidenceFilter.inferred===false&&JSON.parse(document.getElementById('compareRightCanvas').dataset.evidenceFilter||'{}').inferred===false;
          document.getElementById('analysisWorkspaceBtn').click();
          const runId=s.analysisState?.runId;window.dispatchEvent(new CustomEvent('rec:analysis-updated',{detail:{reason:'same-analysis-run-reload'}}));RECProfessionalApp.render();
          const persistedReload=RECProfessionalApp.getUIState().evidenceFilter.inferred===false&&s.analysisState?.ui?.evidenceFilter?.inferred===false&&s.analysisState?.runId===runId;
          add('workspace-filter-persistence',persistedReconstruct,{filter:RECProfessionalApp.getUIState().evidenceFilter});
          add('same-run-reload-persistence',persistedReload,{runId});
          setAll(false);RECProfessionalApp.render();add('all-off-no-ui-error',!!document.getElementById('professionalViewContent').innerHTML);
          setAll(true);RECProfessionalApp.render();
          const after=F.dataIntegritySnapshot(s),runtimeAfter={status:s.runtimeResult?.status,failures:s.runtimeResult?.failures?.length||0,objects:s.recipe?.objects?.length||0};
          add('analysis-state-count-integrity',JSON.stringify(before.counts)===JSON.stringify(after.counts),{before:before.counts,after:after.counts});
          add('decision-hash-integrity',before.decisionHash===after.decisionHash,{before:before.decisionHash,after:after.decisionHash});
          add('recipe-hash-integrity',before.recipeHash===after.recipeHash,{before:before.recipeHash,after:after.recipeHash});
          add('runtime-integrity',JSON.stringify(runtimeBefore)===JSON.stringify(runtimeAfter),{runtimeBefore,runtimeAfter});
          add('checkbox-change-event',window.__filterEventCount>=8,{events:window.__filterEventCount});
          add('formal-filter-state',F.STATES.every(x=>typeof s.analysisState?.ui?.evidenceFilter?.[x]==='boolean'),s.analysisState?.ui?.evidenceFilter);
          add('unknown-not-misclassified',F.resolveState({id:'legacy'})==='unknown');
          return {version:'RECEvidenceFilterUISmoke/1.0.0',status:checks.every(x=>x.pass)?'PASS':'FAIL',caseResult:{id:'PL-007',status:window.__readerQA?.status||null},checks,filterState:s.analysisState?.ui?.evidenceFilter,before,after};
        }""")
        await browser.close()
    out.write_text(json.dumps(payload,ensure_ascii=False,indent=2),'utf-8')
    print(json.dumps(payload,ensure_ascii=False,indent=2))
    return 0 if payload['status']=='PASS' else 1

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--root',required=True);ap.add_argument('--output',required=True);args=ap.parse_args()
    raise SystemExit(asyncio.run(main_async(args)))
