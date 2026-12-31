#!/usr/bin/env python3
from __future__ import annotations
import argparse, asyncio, base64, json, mimetypes, re
from datetime import datetime, timezone
from pathlib import Path
from playwright.async_api import async_playwright
SCRIPT_RE=re.compile(r'<script\s+src="([^"]+)"\s*></script>',re.I)
ALL_SCRIPT_RE=re.compile(r'<script\b[^>]*>[\s\S]*?</script>',re.I)
def data_url(path,media=None):
    mime=media or mimetypes.guess_type(path.name)[0] or 'application/octet-stream'
    return f'data:{mime};base64,'+base64.b64encode(path.read_bytes()).decode()
def now(): return datetime.now(timezone.utc).isoformat().replace('+00:00','Z')
async def main(args):
    root=Path(args.root).resolve(); html_path=next(iter(sorted(root.glob('REC_v*.html')))); text=html_path.read_text('utf-8'); scripts=SCRIPT_RE.findall(text); html=ALL_SCRIPT_RE.sub('',text)
    manifest=json.loads((root/'regression-data/work-package-a-seven-cases.json').read_text('utf-8'))
    wanted=set(args.ids.split(',')) if args.ids else {'PL-007','PL-020','PL-057','PL-094'}; cases=[x for x in manifest['cases'] if x['id'] in wanted]
    report={'kind':'rec-generate-integration-smoke','version':'0.8.x-dev','generatedAt':now(),'status':'NOT TESTED','cases':[],'ui':{}}
    async with async_playwright() as p:
        browser=await p.chromium.launch(headless=True,executable_path=args.chromium,args=['--no-sandbox','--disable-dev-shm-usage'])
        page=await browser.new_page(viewport={'width':1700,'height':1200}); page.set_default_timeout(180000)
        await page.set_content(html,wait_until='load')
        for rel in scripts: await page.add_script_tag(path=str(root/rel))
        ready=await page.evaluate("()=>typeof __readerAPI==='object'&&typeof RECGenerateCanonicalizer==='object'&&typeof RECGenerateVariantEngine==='object'&&typeof RECGenerateQA==='object'")
        if not ready: raise RuntimeError('REC Generate modules not ready')
        for spec in cases:
            rs=dict(spec); img=root/rs['imagePath']; rs['imagePath']=data_url(img,rs.get('mediaType'))
            base=await page.evaluate("async ({spec})=>await RECBenchmarkRunner.runOne(spec,{timeoutMs:180000})",{'spec':rs})
            result=await page.evaluate("""()=>{
              const s=__readerAPI.getState(),C=RECGenerateContracts,Z=RECGenerateCanonicalizer,V=RECGenerateVariantEngine,Q=RECGenerateQA;
              const before={recipeHash:C.hash(s.recipe),decisionHash:s.geometryReasoning?.decisionSetHash||null,runtimeStatus:s.runtimeResult?.status||null,objectCount:s.recipe?.objects?.length||0};
              const cr=Z.canonicalize(s.recipe,{sourceRecipeHash:before.recipeHash,analysisRunId:s.analysisState?.runId}),can=cr.canonical;
              const p=can.parameters.find(x=>x.editable&&x.type==='color')||can.parameters.find(x=>x.editable&&x.type==='number');
              let value=p?.value;if(p?.type==='color'){const m=String(value||'#000000').match(/^#([0-9a-f]{6})$/i);value=m?'#'+(0xffffff^parseInt(m[1],16)).toString(16).padStart(6,'0'):'#336699';}else if(p)value=Math.min(Number(p.max),Math.max(Number(p.min),Number(p.value)+(Number(p.step)||1)));
              const overrides=p?{[p.parameterId]:value}:{},v1=V.create(can,{parameterOverrides:overrides,seed:20260721}),v2=V.create(can,{parameterOverrides:overrides,seed:20260721}),qa=v1.generative?Q.validate(can,v1.generative):null;
              const renamed=C.clone(s.recipe);renamed.metadata={...(renamed.metadata||{}),sourceName:'renamed-source.webp',imageSource:'renamed-file.webp'};const can2=Z.canonicalize(renamed,{sourceRecipeHash:'renamed-parent'}).canonical;
              const after={recipeHash:C.hash(s.recipe),decisionHash:s.geometryReasoning?.decisionSetHash||null,runtimeStatus:s.runtimeResult?.status||null,objectCount:s.recipe?.objects?.length||0};
              return{sourceStatus:s.recipe?.metadata?.qaStatus||null,canonicalStatus:cr.status,canonicalHash:can.canonicalHash,renamedCanonicalHash:can2.canonicalHash,identityInvariant:can.canonicalHash===can2.canonicalHash,eligibleObjects:can.sourceTrace.eligibleObjectCount,blockedObjects:can.sourceTrace.blockedObjectCount,parameterCount:can.parameters.length,constraintCount:can.constraints.length,grammarFamilies:[...new Set((can.designSystem?.grammars||[]).map(g=>g.family))],selectedParameter:p?{id:p.parameterId,type:p.type,path:p.target?.path}:null,variantStatus:v1.status,variantHash:v1.generative?.variantHash||null,deterministic:v1.generative?.variantHash===v2.generative?.variantHash,qa,sourceImmutable:before.recipeHash===after.recipeHash,reconstructionDecisionUnchanged:before.decisionHash===after.decisionHash,reconstructionRuntimeUnchanged:before.runtimeStatus===after.runtimeStatus,reconstructionObjectCountUnchanged:before.objectCount===after.objectCount,unresolvedBlocked:(can.blockedElements||[]).every(b=>!(v1.generative?.objects||[]).some(o=>o.id===b.objectId)),parentTraceable:v1.generative?.parentSourceRecipeId===can.sourceRecipeId&&v1.generative?.parentCanonicalRecipeId===can.canonicalRecipeId};
            }""")
            result['id']=spec['id']; result['benchmarkStatus']=base.get('status'); report['cases'].append(result); Path(args.output).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n','utf-8'); print(spec['id'], result['variantStatus'], result.get('qa',{}).get('status'), flush=True)
        # UI smoke on current case
        ui=await page.evaluate("""async()=>{
          const C=RECGenerateContracts,s=__readerAPI.getState(),before=C.hash(s.recipe);
          document.getElementById('generateWorkspaceBtn').click();
          document.getElementById('generateCanonicalizeBtn').click();
          const can=RECGenerateApp.model.canonical;
          const select=document.getElementById('generateParameterSelect');
          if(select.options.length){select.selectedIndex=0;select.dispatchEvent(new Event('change'));}
          document.getElementById('generateVariantBtn').click();
          await new Promise(r=>setTimeout(r,50));
          return{workspaceActive:document.getElementById('generateWorkspace').classList.contains('active'),canonicalCreated:!!can,parameterOptions:select.options.length,variantCreated:!!RECGenerateApp.model.current?.generative,historyCount:RECGenerateApp.model.history.length,qaRendered:document.getElementById('generateQASummary').textContent.includes('PASS')||document.getElementById('generateQASummary').textContent.includes('FAIL'),sourceImmutable:before===C.hash(s.recipe),generateStatus:document.getElementById('generateStatus').textContent};
        }""")
        report['ui']=ui; await browser.close()
    case_checks=[]
    for x in report['cases']:
        case_checks.append(all([x['canonicalStatus']=='PASS',x['identityInvariant'],x['variantStatus']=='PASS',x['deterministic'],x['sourceImmutable'],x['reconstructionDecisionUnchanged'],x['reconstructionRuntimeUnchanged'],x['reconstructionObjectCountUnchanged'],x['unresolvedBlocked'],x['parentTraceable'],x.get('qa',{}).get('status')=='PASS']))
    ui_ok=all(report['ui'].get(k) for k in ['workspaceActive','canonicalCreated','variantCreated','qaRendered','sourceImmutable']) and report['ui'].get('historyCount',0)>=1
    report['summary']={'totalCases':len(report['cases']),'passedCases':sum(case_checks),'uiPass':ui_ok}
    report['status']='PASS' if all(case_checks) and ui_ok else 'FAIL'
    Path(args.output).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n','utf-8')
    print(json.dumps(report['summary'],ensure_ascii=False))
    if report['status']!='PASS': raise SystemExit(1)
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--root',required=True);ap.add_argument('--output',required=True);ap.add_argument('--chromium',default='/usr/bin/chromium');ap.add_argument('--ids',default='');asyncio.run(main(ap.parse_args()))
