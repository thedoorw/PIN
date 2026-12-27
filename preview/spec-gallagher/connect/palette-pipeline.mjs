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



const targetColorCount = value => {
  const count=Number(value);
  if(!Number.isInteger(count)||count<2||count>12) throw new RangeError("Target color count must be an integer from 2 to 12.");
  return count;
};

function allocateByPerceptualGap(gaps,extra) {
  const total=gaps.reduce((sum,g)=>sum+g.distance,0);
  if(total<=1e-10) throw new RangeError("Cannot interpolate colors: no distinct adjacent OKLab gaps.");
  const quotas=gaps.map(g=>extra*g.distance/total);
  const allocation=quotas.map(Math.floor);
  let left=extra-allocation.reduce((sum,n)=>sum+n,0);
  const order=quotas.map((quota,index)=>({index,remainder:quota-allocation[index],distance:gaps[index].distance}))
    .sort((a,b)=>b.remainder-a.remainder||b.distance-a.distance||a.index-b.index);
  for(let i=0;i<left;i++) allocation[order[i].index]++;
  return allocation;
}

export function createOklabInterpolationLayer() {
  return {id:"interpolate-oklab",label:"OKLab 中間色補間",stage:"transform",defaultEnabled:false,
    parameters:{targetCount:{label:"目標色數",min:2,max:12,step:1,default:5,unit:"色"}},
    run({palette,parameters}) {
      const target=targetColorCount(parameters.targetCount);
      if(palette.length>=target) return palette.map(c=>({...c}));
      if(palette.length<2) throw new RangeError("At least two source colors are needed to interpolate between colors.");
      const anchors=palette.map(c=>({...c,lab:c.lab??hexToOklab(c.hex)}));
      const gaps=anchors.slice(0,-1).map((left,index)=>({index,distance:distanceOklab(left.lab,anchors[index+1].lab)}));
      const allocation=allocateByPerceptualGap(gaps,target-anchors.length);
      const output=[];
      for(let i=0;i<anchors.length-1;i++) {
        const left=anchors[i],right=anchors[i+1],insertCount=allocation[i];
        output.push({...left,sourceShare:left.sourceShare??left.share,shareBasis:"interpolated-display-estimate"});
        for(let step=1;step<=insertCount;step++) {
          const t=step/(insertCount+1);
          const lab=left.lab.map((value,channel)=>value+(right.lab[channel]-value)*t);
          output.push({
            hex:oklabToHex(lab),lab,
            share:left.share+(right.share-left.share)*t,
            evidence:[],
            origin:"interpolated",derived:true,shareBasis:"interpolated-estimate",
            derivedFrom:[left.hex,right.hex],
            derivation:{algorithm:"oklab-linear",space:"OKLab",leftHex:left.hex,rightHex:right.hex,t,gapIndex:i,gapDistance:gaps[i].distance,insertCount}
          });
        }
      }
      const last=anchors.at(-1);
      output.push({...last,sourceShare:last.sourceShare??last.share,shareBasis:"interpolated-display-estimate"});
      return output;
    }
  };
}

export function createWeightedClusterReductionLayer() {
  return {id:"reduce-weighted-ward",label:"加權聚類減色",stage:"transform",defaultEnabled:false,
    parameters:{targetCount:{label:"目標色數",min:2,max:12,step:1,default:5,unit:"色"}},
    run({palette,parameters}) {
      const target=targetColorCount(parameters.targetCount);
      if(palette.length<=target) return palette.map(c=>({...c}));
      let clusters=palette.map((color,index)=>({
        hex:color.hex,lab:color.lab??hexToOklab(color.hex),share:Math.max(0,Number(color.share)||0),
        evidence:[...(color.evidence??[])],origin:color.origin??"source",derived:!!color.derived,
        derivedFrom:[...(color.derivedFrom??[color.hex])],
        sourceShare:color.sourceShare??color.share,shareBasis:color.shareBasis??"source",
        members:[...(color.derivation?.members??[color.hex])],stableIndex:index
      }));
      while(clusters.length>target) {
        let best=null;
        for(let i=0;i<clusters.length;i++) for(let j=i+1;j<clusters.length;j++) {
          const a=clusters[i],b=clusters[j],wa=a.share,wb=b.share;
          const denominator=wa+wb;
          const distance=distanceOklab(a.lab,b.lab);
          const cost=(denominator>0?wa*wb/denominator:0.5)*distance*distance;
          if(!best||cost<best.cost-1e-15||(Math.abs(cost-best.cost)<=1e-15&&(a.stableIndex<best.a.stableIndex||(a.stableIndex===best.a.stableIndex&&b.stableIndex<best.b.stableIndex))))
            best={i,j,a,b,cost};
        }
        const {i,j,a,b,cost}=best,share=a.share+b.share;
        const lab=share>0?a.lab.map((value,channel)=>(value*a.share+b.lab[channel]*b.share)/share):a.lab.map((value,channel)=>(value+b.lab[channel])/2);
        const members=[...a.members,...b.members];
        const merged={
          hex:oklabToHex(lab),lab,share,
          evidence:[...a.evidence,...b.evidence],
          origin:"clustered",derived:true,shareBasis:"aggregated-source",
          derivedFrom:members,
          members,
          sourceShare:share,
          derivation:{algorithm:"weighted-ward-oklab",members,mergeCost:cost}
        };
        clusters.splice(j,1);clusters.splice(i,1,merged);
      }
      return clusters.map(({stableIndex,...color})=>color);
    }
  };
}
