import {clamp,hexToOklab,oklabToHex,distanceOklab,normalizePalette,sortPaletteByHue} from "./color-space.mjs";

const clonePalette=palette=>palette.map(c=>({...c,lab:c.lab?[...c.lab]:undefined,evidence:(c.evidence??[]).map(e=>({...e}))}));

export class PalettePipeline {
  #layers=new Map();

  register(layer) {
    if(!layer?.id||typeof layer.run!=="function") throw new TypeError("Transform layer needs id and run(context).");
    if(this.#layers.has(layer.id)) throw new Error(`Layer already registered: ${layer.id}`);
    this.#layers.set(layer.id,layer);
    return ()=>this.#layers.delete(layer.id);
  }

  list() {
    return [...this.#layers.values()].map(({id,label,available=true,reason,parameters={}})=>({id,label,stage:"transform",available,reason,parameters}));
  }

  async apply(result,{layers={},order=[]}={}) {
    const requested=[...new Set(order)];
    const unknown=requested.filter(id=>!this.#layers.has(id));
    if(unknown.length) throw new Error(`Unknown transform layer(s): ${unknown.join(", ")}`);
    const sequence=[...requested,...[...this.#layers.keys()].filter(id=>!requested.includes(id))];
    let palette=clonePalette(result.palette);
    const layerTrace=[],layerErrors=[];
    for(const id of sequence) {
      const layer=this.#layers.get(id),config=layers[id]??{};
      if(config.enabled!==true) continue;
      if(layer.available===false) {
        layerErrors.push({id,message:layer.reason??"Layer is unavailable."});
        continue;
      }
      const before=palette.length;
      const parameters={};
      for(const [key,spec] of Object.entries(layer.parameters??{}))
        parameters[key]=config.parameters?.[key]??spec.default;
      const strength=clamp(Number(config.strength??1));
      try {
        const next=await layer.run({theme:result.theme,palette:clonePalette(palette),sources:result.sources,parameters,strength});
        palette=sortPaletteByHue(normalizePalette(next));
        layerTrace.push({id,label:layer.label??id,before,after:palette.length,strength,parameters});
      } catch(error) {
        layerErrors.push({id,message:String(error?.message??error)});
      }
    }
    return {...result,palette,layerTrace,layerErrors};
  }
}

function okLabToOklch([L,a,b]) { return [L,Math.hypot(a,b),Math.atan2(b,a)*180/Math.PI]; }
function oklchToLab([L,C,h]) { const r=h*Math.PI/180; return [L,C*Math.cos(r),C*Math.sin(r)]; }

export function createOklchAdjustLayer() {
  return {id:"adjust-colors",label:"色彩調變",stage:"transform",defaultEnabled:false,
    parameters:{
      hueShift:{label:"色相偏移",min:-60,max:60,step:1,default:0,unit:"°"},
      chromaScale:{label:"彩度比例",min:0.4,max:1.8,step:0.05,default:1,unit:"×"},
      lightnessShift:{label:"明度偏移",min:-15,max:15,step:1,default:0,unit:""}
    },
    run({palette,parameters,strength}) {
      return palette.map(c=>{
        const [L,C,h]=okLabToOklch(c.lab??hexToOklab(c.hex));
        const lab=oklchToLab([
          clamp(L+parameters.lightnessShift/100*strength),
          Math.max(0,C*(1+(parameters.chromaScale-1)*strength)),
          h+parameters.hueShift*strength
        ]);
        return {...c,lab,hex:oklabToHex(lab)};
      });
    }
  };
}

export function createShareCurveLayer() {
  return {id:"share-curve",label:"份量曲線",stage:"transform",defaultEnabled:false,
    parameters:{exponent:{label:"比例曲線",min:0.5,max:2.5,step:0.1,default:1,unit:""}},
    run({palette,parameters,strength}) {
      const exponent=1+(parameters.exponent-1)*strength;
      const values=palette.map(c=>Math.max(0,c.share)**exponent);
      const total=values.reduce((a,b)=>a+b,0)||1;
      return palette.map((c,i)=>({...c,share:values[i]/total}));
    }
  };
}

export function createMergeLayer() {
  return {id:"merge-near-colors",label:"近色合併",stage:"transform",defaultEnabled:false,
    parameters:{distance:{label:"合併距離",min:0.01,max:0.16,step:0.005,default:0.06,unit:""}},
    run({palette,parameters,strength}) {
      const threshold=parameters.distance*strength;
      if(threshold<=0) return palette;
      const clusters=[];
      for(const color of palette) {
        const lab=color.lab??hexToOklab(color.hex);
        let nearest=null,nearestDistance=Infinity;
        for(const cluster of clusters) {
          const d=distanceOklab(lab,cluster.lab);
          if(d<nearestDistance){nearest=cluster;nearestDistance=d;}
        }
        if(nearest&&nearestDistance<=threshold) {
          const old=nearest.share,total=old+color.share;
          nearest.lab=nearest.lab.map((v,i)=>(v*old+lab[i]*color.share)/total);
          nearest.share=total;
          nearest.evidence.push(...(color.evidence??[]));
        } else clusters.push({hex:color.hex,lab:[...lab],share:color.share,evidence:[...(color.evidence??[])]});
      }
      return clusters.map(c=>({...c,hex:oklabToHex(c.lab)}));
    }
  };
}

