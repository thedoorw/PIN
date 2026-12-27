import {PalettePipeline,createOklchAdjustLayer,createShareCurveLayer,createMergeLayer,createOklabInterpolationLayer,createWeightedClusterReductionLayer} from "./palette-pipeline.mjs";
import {fuseSources} from "./palette-fusion.mjs";
export {fuseSources} from "./palette-fusion.mjs";
export {hexToOklab,oklabToHex,normalizePalette} from "./color-space.mjs";

export class SpectrumCore {
  #sources=new Map();
  #pipeline=new PalettePipeline();

  constructor({withBuiltInLayers=true}={}) {
    if(withBuiltInLayers) {
      this.register(createOklchAdjustLayer());
      this.register(createShareCurveLayer());
      this.register(createMergeLayer());
      this.register(createOklabInterpolationLayer());
      this.register(createWeightedClusterReductionLayer());
    }
  }

  register(module) {
    if(!module?.id||typeof module.run!=="function") throw new TypeError("Module needs id and run(input).");
    const stage=module.stage==="evidence"?"source":(module.stage??"source");
    if(stage==="transform") return this.#pipeline.register(module);
    if(stage!=="source") throw new TypeError("Module stage must be source or transform.");
    if(this.#sources.has(module.id)) throw new Error(`Module already registered: ${module.id}`);
    const normalized={defaultEnabled:true,available:true,...module,stage:"source"};
    this.#sources.set(normalized.id,normalized);
    return ()=>this.#sources.delete(normalized.id);
  }

  listModules() {
    return [
      ...[...this.#sources.values()].map(({id,label,stage,available,reason,defaultEnabled,nativeCount})=>({id,label,stage,available,reason,defaultEnabled,nativeCount:nativeCount??{mode:"variable"}})),
      ...this.#pipeline.list()
    ];
  }

  async generateBase(theme,{sources={},mergeDistance=0.085,nativeColorCount=5}={}) {
    const requestedNative=Number(nativeColorCount);
    if(!Number.isInteger(requestedNative)||requestedNative<2||requestedNative>12) throw new RangeError("Native color count must be an integer from 2 to 12.");
    const enabled=this.#sourceList(sources);
    const available=enabled.filter(({module})=>module.available!==false);
    const settled=await Promise.allSettled(available.map(async ({module,config})=>{
      const spec=module.nativeCount??{mode:"variable"};
      const parameters={...(config.parameters??{})};
      let applied=null;
      if(spec.mode==="request") {
        const min=Number(spec.min??1),max=Number(spec.max??12);
        applied=Math.max(min,Math.min(max,requestedNative));
        parameters[spec.parameter]=applied;
      } else if(spec.mode==="fixed") applied=Number(spec.count);
      const colors=await module.run(theme,parameters);
      return {id:module.id,label:module.label??module.id,authority:config.authority??module.authority??1,colors,
        nativeCount:{mode:spec.mode??"variable",requested:requestedNative,applied,maximum:spec.mode==="request"?Number(spec.max??12):undefined}};
    }));
    const results=settled.flatMap((item,i)=>{
      if(item.status==="fulfilled") return [item.value];
      return [];
    });
    const errors=settled.flatMap((item,i)=>item.status==="rejected"?[{id:available[i].module.id,message:String(item.reason?.message??item.reason)}]:[]);
    if(!results.length) { const detail=errors.map(e=>`${e.id}: ${e.message}`).join(" | "); throw new AggregateError(errors.map(e=>new Error(`${e.id}: ${e.message}`)),detail?`No selected source returned a palette. ${detail}`:"No selected source returned a palette."); }
    const result=fuseSources(theme,results,{mergeDistance});
    return {...result,moduleErrors:errors,layerTrace:[],layerErrors:[]};
  }

  #sourceList(sourceConfig) {
    const output=[];
    for(const module of this.#sources.values()) {
      const config=Array.isArray(sourceConfig)?{enabled:sourceConfig.includes(module.id)}:(sourceConfig[module.id]??{});
      const enabled=config.enabled??module.defaultEnabled;
      if(!enabled) continue;
      output.push({module,config});
    }
    return output;
  }

  async fitPaletteCount(result,{targetCount=5,interpolateShortage=false}={}) {
    const target=Number(targetCount);
    if(!Number.isInteger(target)||target<2||target>12) throw new RangeError("Presentation color count must be an integer from 2 to 12.");
    const sourcePaletteCount=result.palette.length;
    let processed=result,mode="native";
    if(sourcePaletteCount>target) {
      mode="weighted-ward-reduction";
      processed=await this.applyTransforms(result,{layers:{"reduce-weighted-ward":{enabled:true,parameters:{targetCount:target}}},order:["reduce-weighted-ward"]});
    } else if(sourcePaletteCount<target&&interpolateShortage) {
      mode="oklab-interpolation";
      processed=await this.applyTransforms(result,{layers:{"interpolate-oklab":{enabled:true,parameters:{targetCount:target}}},order:["interpolate-oklab"]});
    }
    const actualCount=processed.palette.length;
    const derivedCount=processed.palette.filter(color=>color.derived).length;
    const countPlan={targetCount:target,sourcePaletteCount,actualCount,mode,interpolateShortage,derivedCount,status:actualCount===target?"matched":"unmet"};
    return {...processed,countPlan};
  }

  async applyTransforms(result,config={}) {
    return this.#pipeline.apply(result,config);
  }

  async generate(theme,options={}) {
    const base=await this.generateBase(theme,options);
    return this.applyTransforms(base,{layers:options.layers??{},order:options.layerOrder??[]});
  }
}
