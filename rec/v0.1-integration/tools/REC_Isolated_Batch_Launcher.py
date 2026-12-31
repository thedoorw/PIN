#!/usr/bin/env python3
"""Hard-timeout launcher for REC_Headless_Batch_Runner.

Each source image is executed in a separate Python + Chromium process. A case that
blocks Chromium's main thread can therefore be terminated without losing the
remaining batch.
"""
from __future__ import annotations
import argparse, concurrent.futures, importlib.util, json, os, re, shutil, signal, subprocess, sys, tempfile
from pathlib import Path
from types import SimpleNamespace


def load_module(path: Path):
    spec = importlib.util.spec_from_file_location("rec_inner_runner", path)
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod); return mod


def load_manifest(root: Path, manifest_path: Path | None):
    if manifest_path:
        doc=json.loads(manifest_path.read_text('utf-8')); return doc, manifest_path.parent
    text=(root/'regression-data/posterlad-75-manifest.js').read_text('utf-8')
    m=re.search(r'REC_REGRESSION_MANIFEST=(\{.*\});\}\)\(window\);\s*$',text,re.S)
    if not m: raise RuntimeError('Unable to parse REC_REGRESSION_MANIFEST')
    return json.loads(m.group(1)), root


def write_timeout_result(out: Path, spec: dict, reason: str):
    case=out/'cases'/spec['id']; case.mkdir(parents=True,exist_ok=True)
    r={'id':spec['id'],'name':spec.get('name',spec['id']),'status':'TIMEOUT','baselineStatus':spec.get('baselineStatus'),'baselineVersion':spec.get('baselineVersion'),'error':reason,'failureModules':['Batch Runner']}
    e={'evidenceContract':'REC_COMPACT_E2E_TRACE/1.0','source':spec,'status':'TIMEOUT','runnerError':reason}
    (case/'result.json').write_text(json.dumps(r,ensure_ascii=False,indent=2),'utf-8'); (case/'evidence.compact.json').write_text(json.dumps(e,ensure_ascii=False,indent=2),'utf-8')
    return r


def execute_one(inner: Path, root: Path, spec: dict, image_root: Path | None, tmp_base: Path, hard_timeout: int, chromium: str, attempt: int=1):
    run_spec=dict(spec); run_spec['attempt']=attempt
    case_dir=tmp_base/f"{spec['id']}_attempt{attempt}"; shutil.rmtree(case_dir,ignore_errors=True); case_dir.mkdir(parents=True)
    man=case_dir/'manifest.json'; man.write_text(json.dumps({'version':'isolated-case','name':spec['id'],'caseCount':1,'cases':[run_spec]},ensure_ascii=False,indent=2),'utf-8')
    out=case_dir/'out'
    inner_timeout_ms=max(30_000,(hard_timeout-20)*1000)
    cmd=[sys.executable,str(inner),'--root',str(root),'--output',str(out),'--manifest',str(man),'--workers','1','--chromium',chromium,'--timeout-ms',str(inner_timeout_ms)]
    if image_root: cmd += ['--image-root',str(image_root)]
    proc=subprocess.Popen(cmd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,start_new_session=True)
    try:
        stdout,_=proc.communicate(timeout=hard_timeout)
    except subprocess.TimeoutExpired:
        try: os.killpg(proc.pid,signal.SIGTERM)
        except ProcessLookupError: pass
        try: stdout,_=proc.communicate(timeout=5)
        except subprocess.TimeoutExpired:
            try: os.killpg(proc.pid,signal.SIGKILL)
            except ProcessLookupError: pass
            stdout,_=proc.communicate()
        return None, None, f'hard-timeout-after-{hard_timeout}s', (stdout or '')
    rf=out/'cases'/spec['id']/'result.json'; ef=out/'cases'/spec['id']/'evidence.compact.json'
    if not rf.is_file() or not ef.is_file(): return None,None,f'worker-exit-{proc.returncode}',stdout
    return json.loads(rf.read_text('utf-8')), json.loads(ef.read_text('utf-8')), None, stdout


def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--root',type=Path,required=True); ap.add_argument('--output',type=Path,required=True); ap.add_argument('--manifest',type=Path); ap.add_argument('--image-root',type=Path); ap.add_argument('--parallel',type=int,default=2); ap.add_argument('--hard-timeout-seconds',type=int,default=90); ap.add_argument('--chromium',default='/usr/bin/chromium'); ap.add_argument('--resume',action='store_true'); args=ap.parse_args()
    root=args.root.resolve(); out=args.output.resolve(); out.mkdir(parents=True,exist_ok=True)
    inner=root/'tools/REC_Headless_Batch_Runner.py'; mod=load_module(inner); manifest,image_base=load_manifest(root,args.manifest); cases=manifest['cases']; image_root=args.image_root.resolve() if args.image_root else image_base
    tmp=out/'_isolated_work'; tmp.mkdir(exist_ok=True)
    results=[None]*len(cases)
    def task(item):
        i,s=item; dest=out/'cases'/s['id']; rf=dest/'result.json'; ef=dest/'evidence.compact.json'
        if args.resume and rf.is_file() and ef.is_file(): return i,json.loads(rf.read_text('utf-8')),'RESUMED'
        r,e,err,log=execute_one(inner,root,s,image_root,tmp,args.hard_timeout_seconds,args.chromium)
        dest.mkdir(parents=True,exist_ok=True); (dest/'worker.log').write_text(log or '','utf-8')
        if err: r=write_timeout_result(out,s,err); return i,r,err
        (dest/'result.json').write_text(json.dumps(r,ensure_ascii=False,indent=2),'utf-8'); (dest/'evidence.compact.json').write_text(json.dumps(e,ensure_ascii=False,indent=2),'utf-8'); return i,r,'DONE'
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1,args.parallel)) as ex:
        for i,r,state in ex.map(task,enumerate(cases)):
            results[i]=r; print(f"[{sum(x is not None for x in results):02d}/{len(cases)}] {r['id']} {r['status']} {state}",flush=True)
    byid={c['id']:c for c in cases}; first={r['id']:r for r in results}; replay=[cid for cid in manifest.get('deterministicReplayIds',[]) if cid in byid]; detrows=[]
    for cid in replay:
        r,e,err,log=execute_one(inner,root,byid[cid],image_root,tmp,args.hard_timeout_seconds,args.chromium,2)
        if err: detrows.append({'id':cid,'status':'TIMEOUT','reason':err}); continue
        a=first[cid]; rm=bool(a.get('recipeHash') and a.get('recipeHash')==r.get('recipeHash')); dm=bool(a.get('decisionHash') and a.get('decisionHash')==r.get('decisionHash'))
        detrows.append({'id':cid,'status':'PASS' if rm and dm else 'FAIL','firstRecipeHash':a.get('recipeHash'),'secondRecipeHash':r.get('recipeHash'),'firstDecisionHash':a.get('decisionHash'),'secondDecisionHash':r.get('decisionHash'),'recipeMatch':rm,'decisionMatch':dm,'secondStatus':r.get('status')})
        ddir=out/'determinism'; ddir.mkdir(exist_ok=True); (ddir/f'{cid}.second.evidence.compact.json').write_text(json.dumps(e,ensure_ascii=False,indent=2),'utf-8')
    det={'status':('PASS' if detrows and all(x['status']=='PASS' for x in detrows) else ('NOT_TESTED' if not detrows else 'FAIL')),'results':detrows}
    meta={k:v for k,v in manifest.items() if k!='cases'}; ns=SimpleNamespace(workers=args.parallel,output=str(out))
    report=mod.build_report(ns,meta,cases,results,det); report['execution']['mode']='PLAYWRIGHT_SET_CONTENT_PER_CASE_ISOLATED_HARD_TIMEOUT'; report['execution']['hardTimeoutSeconds']=args.hard_timeout_seconds
    mod.save_json(out/'report.json',report); mod.save_json(out/'manifest.executed.json',manifest); shutil.rmtree(tmp,ignore_errors=True)
    print(json.dumps({'report':str(out/'report.json'),'summary':report['summary'],'determinism':det['status']},ensure_ascii=False,indent=2))

if __name__=='__main__': main()
