#!/usr/bin/env python3
import json, subprocess, tempfile
from pathlib import Path
from jsonschema import Draft202012Validator, RefResolver

ROOT=Path(__file__).resolve().parents[1]
SCHEMA_DIR=ROOT/'schemas'/'rec-generate'
ICAD_SCHEMA=ROOT/'schema'/'iCAD_Auto_Drawing_Recipe_v2.schema.json'
OUT=ROOT/'validation-evidence'/'REC_Generate_Schema_Test_v0.8.x_dev.json'

node_script=r'''
const path=require('path'),fs=require('fs'); const root=process.argv[1], out=process.argv[2];
const load=n=>require(path.join(root,'js',n));
global.RECGenerateContracts=load('rec-generate-contracts.js');
global.RECGenerateParameterModel=load('rec-generate-parameter-model.js');
global.RECGenerateConstraintGraph=load('rec-generate-constraint-graph.js');
global.RECGenerateCanonicalizer=load('rec-generate-canonicalizer.js');
global.RECGenerateVariantEngine=load('rec-generate-variant-engine.js');
const source={kind:'icad-auto-drawing-recipe',schemaVersion:'2.0',recipeId:'schema-source',revision:1,producer:{name:'REC',version:'0.8.1-r1'},document:{id:'doc',units:'px',coordinateSpace:'absolute',width:180,height:120},canvas:{width:180,height:120,background:'#ffffff'},objects:[{id:'c1',type:'circle',center:{x:60,y:60},radius:12,groupId:'rings',readerEvidenceState:'measured',readerDecisionStatus:'selected',style:{fill:'#111111'}},{id:'c2',type:'circle',center:{x:60,y:60},radius:24,groupId:'rings',readerEvidenceState:'measured',readerDecisionStatus:'selected',style:{fill:'#222222'}},{id:'u1',type:'rectangle',x:140,y:10,width:15,height:15,readerEvidenceState:'unresolved',readerDecisionStatus:'unresolved',style:{fill:'#ff0000'}}]};
const canonical=RECGenerateCanonicalizer.canonicalize(source).canonical;
const color=canonical.parameters.find(p=>p.type==='color'&&p.target?.objectId==='c1');
const variant=RECGenerateVariantEngine.create(canonical,{parameterOverrides:{[color.parameterId]:'#336699'},seed:77}).generative;
const record={variantId:variant.variantId,parentCanonicalRecipeId:variant.parentCanonicalRecipeId,seed:variant.seed,parameterOverrides:variant.parameterOverrides,validation:variant.validation,variantHash:variant.variantHash};
fs.writeFileSync(out,JSON.stringify({canonical,generative:variant,variantRecord:record},null,2));
'''

def load(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))

def errors_for(instance, schema, resolver=None):
    v=Draft202012Validator(schema, resolver=resolver)
    return [f"{list(e.absolute_path)}: {e.message}" for e in sorted(v.iter_errors(instance), key=lambda e:list(e.absolute_path))]

with tempfile.TemporaryDirectory() as td:
    fixture=Path(td)/'fixture.json'
    subprocess.run(['node','-e',node_script,str(ROOT),str(fixture)],check=True,capture_output=True,text=True)
    data=load(fixture)

schemas={p.name:load(p) for p in SCHEMA_DIR.glob('*.json')}
store={s.get('$id'):s for s in schemas.values() if s.get('$id')}
checks=[]
for name,s in schemas.items():
    try:
        Draft202012Validator.check_schema(s)
        checks.append({'name':f'schema-definition-{name}','pass':True,'errors':[]})
    except Exception as e:
        checks.append({'name':f'schema-definition-{name}','pass':False,'errors':[str(e)]})

canonical_schema=schemas['REC_Canonical_Recipe_v1.schema.json']
resolver=RefResolver.from_schema(canonical_schema,store=store)
err=errors_for(data['canonical'],canonical_schema,resolver)
checks.append({'name':'canonical-recipe-instance','pass':not err,'errors':err})

gen_schema=schemas['REC_Generative_Recipe_v1.schema.json']
err=errors_for(data['generative'],gen_schema,RefResolver.from_schema(gen_schema,store=store))
checks.append({'name':'generative-recipe-instance','pass':not err,'errors':err})

variant_schema=schemas['REC_Variant_Record_v1.schema.json']
err=errors_for(data['variantRecord'],variant_schema,RefResolver.from_schema(variant_schema,store=store))
checks.append({'name':'variant-record-instance','pass':not err,'errors':err})

icad=load(ICAD_SCHEMA)
try:
    Draft202012Validator.check_schema(icad)
    e=errors_for(data['generative']['recipe'],icad)
    checks.append({'name':'nested-icad-recipe-v2','pass':not e,'errors':e})
except Exception as ex:
    checks.append({'name':'nested-icad-recipe-v2','pass':False,'errors':[str(ex)]})

report={'kind':'rec-generate-schema-test','version':'0.8.x-dev','status':'PASS' if all(c['pass'] for c in checks) else 'FAIL','checks':checks,'summary':{'total':len(checks),'passed':sum(c['pass'] for c in checks),'failed':sum(not c['pass'] for c in checks)}}
OUT.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(report,ensure_ascii=False,indent=2))
raise SystemExit(0 if report['status']=='PASS' else 1)
