import {PalettePipeline,createOklchAdjustLayer,createShareCurveLayer,createMergeLayer} from "./palette-pipeline.mjs";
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
      ...[...this.#sources.values()].map(({id,label,stage,available,reason,defaultEnabled})=>({id,label,stage,available,reason,defaultEnabled})),
      ...this.#pipeline.list()
    ];
  }

  async generateBase(theme,{sources={},mergeDistance=0.085}={}) {
    const enabled=this.#sourceList(sources);
    const available=enabled.filter(({module})=>module.available!==false);
    const settled=await Promise.allSettled(available.map(async ({module,config})=>({
      id:module.id,label:module.label??module.id,authority:config.authority??module.authority??1,
      colors:await module.run(theme,config.parameters??{})
    })));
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

  async applyTransforms(result,config={}) {
    return this.#pipeline.apply(result,config);
  }

  async generate(theme,options={}) {
    const base=await this.generateBase(theme,options);
    return this.applyTransforms(base,{layers:options.layers??{},order:options.layerOrder??[]});
  }
}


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

  async applyTransforms(result,config={}) {
    return this.#pipeline.apply(result,config);
  }

  async generate(theme,options={}) {
    const base=await this.generateBase(theme,options);
    return this.applyTransforms(base,{layers:options.layers??{},order:options.layerOrder??[]});
  }
}

