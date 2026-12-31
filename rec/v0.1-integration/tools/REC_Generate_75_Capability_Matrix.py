#!/usr/bin/env python3
from __future__ import annotations
import argparse, asyncio, base64, json, mimetypes, re, hashlib
from datetime import datetime, timezone
from pathlib import Path
from playwright.async_api import async_playwright
SCRIPT_RE=re.compile(r'<script\s+src="([^"]+)"\s*></script>',re.I)
ALL_SCRIPT_RE=re.compile(r'<script\b[^>]*>[\s\S]*?</script>',re.I)
MANIFEST_RE=re.compile(r'REC_REGRESSION_MANIFEST=(\{.*\});\}\)\(window\);?$',re.S)
def data_url(path,media=None):
    mime=media or mimetypes.guess_type(path.name)[0] or 'application/octet-stream'
    return f'data:{mime};base64,'+base64.b64encode(path.read_bytes()).decode()
def now(): return datetime.now(timezone.utc).isoformat().replace('+00:00','Z')
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()
def load_manifest(path):
    text=path.read_text('utf-8'); m=MANIFEST_RE.search(text)
    if not m: raise RuntimeError('manifest parse failed')
    return json.loads(m.group(1))
async def main(args):
    root=Path(args.root).resolve(); out=Path(args.output).resolve(); cases_dir=out/'cases'; cases_dir.mkdir(parents=True,exist_ok=True)
    html_path=next(iter(sorted(root.glob('REC_v*.html')))); text=html_path.read_text('utf-8'); scripts=SCRIPT_RE.findall(text); html=ALL_SCRIPT_RE.sub('',text)
    manifest=load_manifest(root/'regression-data/posterlad-75-manifest.js'); cases=manifest['cases']; wanted=set(args.ids.split(',')) if args.ids else None; cases=[x for x in cases if not wanted or x['id'] in wanted]
    progress_path=out/'progress.json'; done={}
    if progress_path.exists(): done={x['id']:x for x in json.loads(progress_path.read_text('utf-8')).get('cases',[])}
    report={'kind':'rec-generate-75-capability-matrix','version':'0.8.x-dev-unvalidated','generatedAt':now(),'program':{'html':html_path.name,'htmlSha256':sha(html_path)},'status':'VALIDATION REQUIRED','cases':list(done.values())}
    async with async_playwright() as p:
      browser=await p.chromium.launch(headless=True,executable_path=args.chromium,args=['--no-sandbox','--disable-dev-shm-usage','--js-flags=--max-old-space-size=4096'])
      for idx,spec in enumerate(cases):
        if spec['id'] in done: continue
        page=await browser.new_page(viewport={'width':1400,'height':1000}); page.set_default_timeout(240000)
        try:
          await page.set_content(html,wait_until='load')
          for rel in scripts: await page.add_script_tag(path=str(root/rel))
          rs=dict(spec); img=root/rs['imagePath']; rs['imagePath']=data_url(img,rs.get('mediaType'))
          base=await page.evaluate("async ({spec})=>await RECBenchmarkRunner.runOne(spec,{timeoutMs:240000})",{'spec':rs})
          result=await page.evaluate("""()=>{
            const s=__readerAPI.getState(),C=RECGenerateContracts,Z=RECGenerateCanonicalizer,V=RECGenerateVariantEngine,Q=RECGenerateQA;
            const sourceRecipe=C.clone(s.recipe), before={liveSourceRecipeHash:C.hash(s.recipe),sourceRecipeHash:C.hash(sourceRecipe),decisionHash:s.geometryReasoning?.decisionSetHash||null,runtimeStatus:s.runtimeResult?.status||null,runtimeFailures:s.runtimeResult?.failures?.length||0,objectCount:sourceRecipe?.objects?.length||0,measuredHash:C.hash(s.analysisState?.observation||{})};
            const cr=Z.canonicalize(sourceRecipe,{sourceRecipeHash:before.sourceRecipeHash,analysisRunId:s.analysisState?.runId}),can=cr.canonical;
            const candidates=(can.parameters||[]).filter(p=>p.editable);
            const chosen=candidates.find(p=>p.type==='number')||candidates.find(p=>p.type==='integer')||candidates.find(p=>p.type==='angle')||candidates.find(p=>p.type==='color');
            let value=chosen?.value;
            if(chosen?.type==='color'){const m=String(value||'#000000').match(/^#([0-9a-f]{6})$/i);value=m?'#'+(0xffffff^parseInt(m[1],16)).toString(16).padStart(6,'0'):'#336699';}
            else if(chosen){const st=Number(chosen.step)||1; value=Math.min(Number.isFinite(Number(chosen.max))?Number(chosen.max):Number(chosen.value)+st,Math.max(Number.isFinite(Number(chosen.min))?Number(chosen.min):Number(chosen.value)-st,Number(chosen.value)+st));}
            const overrides=chosen?{[chosen.parameterId]:value}:{};
            const v1=V.create(can,{parameterOverrides:overrides,seed:20260721}),v2=V.create(can,{parameterOverrides:overrides,seed:20260721});
            const qa=v1.generative?Q.validate(can,v1.generative):null;
            const after={sourceRecipeHash:C.hash(s.recipe),decisionHash:s.geometryReasoning?.decisionSetHash||null,runtimeStatus:s.runtimeResult?.status||null,runtimeFailures:s.runtimeResult?.failures?.length||0,objectCount:s.recipe?.objects?.length||0,measuredHash:C.hash(s.analysisState?.observation||{})};
            return {sourceRecipe,canonicalRecipe:can,generativeRecipe:v1.generative,summary:{sourceStatus:s.recipe?.metadata?.qaStatus||null,canonicalStatus:cr.status,sourceRecipeHash:before.sourceRecipeHash,canonicalHash:can?.canonicalHash||null,generativeRecipeHash:v1.generative?C.hash(v1.generative):null,variantHash:v1.generative?.variantHash||null,variantRuntimeHash:qa?.hashes?.runtimeHash||v1.generative?.validation?.runtimeHash||v1.generative?.runtimeHash||null,eligibleObjects:can?.sourceTrace?.eligibleObjectCount||0,blockedObjects:can?.sourceTrace?.blockedObjectCount||0,parameterCount:can?.parameters?.length||0,constraintCount:can?.constraints?.length||0,grammarFamilies:[...new Set((can?.designSystem?.grammars||[]).map(g=>g.family))],selectedParameter:chosen?{id:chosen.parameterId,type:chosen.type,value:chosen.value,override:value,path:chosen.target?.path}:null,variantStatus:v1.status,variantQAStatus:qa?.status||null,runtimeStatus:qa?.checks?.runtimeRenderability?.status||v1.generative?.validation?.runtime?.status||null,runtimeFailureCount:qa?.checks?.runtimeRenderability?.failureCount??0,sourcePixelsUsed:qa?.checks?.sourceIsolation?.sourcePixelsUsed??false,deterministic:!!v1.generative&&v1.generative?.variantHash===v2.generative?.variantHash,sourceRecipeImmutable:before.liveSourceRecipeHash===after.sourceRecipeHash&&can?.sourceMutationCheck?.unchanged===true,decisionHashUnchanged:before.decisionHash===after.decisionHash,reconstructionRuntimeUnchanged:before.runtimeStatus===after.runtimeStatus&&before.runtimeFailures===after.runtimeFailures,objectCountUnchanged:before.objectCount===after.objectCount,measuredEvidenceUnchanged:before.measuredHash===after.measuredHash,unresolvedBlocked:(can?.blockedElements||[]).every(b=>!(v1.generative?.objects||[]).some(o=>o.id===b.objectId)),qa}};
          }""")
          cdir=cases_dir/spec['id']; cdir.mkdir(exist_ok=True)
          (cdir/'Source_Recipe.json').write_text(json.dumps(result['sourceRecipe'],ensure_ascii=False,indent=2)+'\n','utf-8')
          (cdir/'Canonical_Recipe.json').write_text(json.dumps(result['canonicalRecipe'],ensure_ascii=False,indent=2)+'\n','utf-8')
          (cdir/'Generative_Recipe.json').write_text(json.dumps(result['generativeRecipe'],ensure_ascii=False,indent=2)+'\n','utf-8')
          summary=result['summary']; summary.update({'id':spec['id'],'name':spec['name'],'benchmarkStatus':base.get('status'),'imageSha256':spec.get('imageSha256'),'evidencePaths':{'sourceRecipe':f'cases/{spec["id"]}/Source_Recipe.json','canonicalRecipe':f'cases/{spec["id"]}/Canonical_Recipe.json','generativeRecipe':f'cases/{spec["id"]}/Generative_Recipe.json'}})
          (cdir/'QA.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n','utf-8')
        except Exception as e:
          summary={'id':spec['id'],'name':spec['name'],'benchmarkStatus':'UNAVAILABLE','status':'UNAVAILABLE','error':repr(e),'grammarFamilies':[]}
        finally:
          await page.close()
        done[spec['id']]=summary; report['cases']=[done[x['id']] for x in cases if x['id'] in done]
        progress_path.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n','utf-8')
        print(f"{len(done)}/75 {spec['id']} {summary.get('benchmarkStatus')} {summary.get('variantStatus',summary.get('status'))} {summary.get('grammarFamilies')}",flush=True)
      await browser.close()
    rows=report['cases']; families={}
    for r in rows:
      for f in r.get('grammarFamilies',[]): families.setdefault(f,[]).append(r['id'])
    report['summary']={'total':len(rows),'technicalVariantPass':sum(r.get('variantStatus')=='PASS' and r.get('variantQAStatus')=='PASS' for r in rows),'unavailable':sum(r.get('status')=='UNAVAILABLE' for r in rows),'runtimeFailureTotal':sum(int(r.get('runtimeFailureCount') or 0) for r in rows),'sourcePixelIsolationAll':all(not r.get('sourcePixelsUsed',False) for r in rows if r.get('status')!='UNAVAILABLE'),'deterministicAll':all(r.get('deterministic',False) for r in rows if r.get('status')!='UNAVAILABLE'),'aBaselineUnchangedAll':all(r.get('sourceRecipeImmutable') and r.get('decisionHashUnchanged') and r.get('reconstructionRuntimeUnchanged') and r.get('measuredEvidenceUnchanged') for r in rows if r.get('status')!='UNAVAILABLE'),'families':families}
    report['status']='VALIDATION REQUIRED'
    (out/'REC_Generate_75_Capability_Matrix.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n','utf-8')
    print(json.dumps(report['summary'],ensure_ascii=False),flush=True)
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('--root',required=True);ap.add_argument('--output',required=True);ap.add_argument('--chromium',default='/usr/bin/chromium');ap.add_argument('--ids',default='');asyncio.run(main(ap.parse_args()))
