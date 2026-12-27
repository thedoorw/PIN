import { quantizeRgba } from "./palette-quantizer.mjs";
const TXT_MODEL="https://cdn.jsdelivr.net/gh/loadingio/txt2pal@c4f07ff89e56c97fc381a3aca46b63da9838b78d/dist/model/ldio-txt2pal-v1";
const WP_ROOT="https://cdn.jsdelivr.net/gh/alganet/wordpalette@d60fa5952bea11004c436160e32a6cade05c2eb3/web/";
const ORT_SCRIPT="https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/ort.min.js";
function loadScript(src,name){if(globalThis[name])return Promise.resolve(globalThis[name]);return new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=src;s.onload=()=>globalThis[name]?resolve(globalThis[name]):reject(Error(`${name} did not initialize`));s.onerror=()=>reject(Error(`Failed to load ${src}`));document.head.append(s);});}
export function txt2palModule(){let model;return{id:"txt2pal",label:"txt2pal 色彩模型",stage:"source",authority:1,defaultEnabled:true,nativeCount:{mode:"fixed",count:5},async run(theme){const api=globalThis.txt2pal;if(!api)throw Error("txt2pal runtime 未載入");model??=await api.load(TXT_MODEL);const c=model.candidates(theme).sort((a,b)=>b.score-a.score)[0];return c.palette.map(hex=>({hex,share:1/c.palette.length,confidence:1}));}};}
function labToHex(L,a,b){const fy=(L+16)/116,fx=fy+a/500,fz=fy-b/200;const xyz=[fx,fy,fz].map((f,i)=>(f**3>216/24389?f**3:(116*f-16)/(24389/27))*[.95047,1,1.08883][i]);const rgb=[[3.2404542,-1.5371385,-.4985314],[-.969266,1.8760108,.041556],[.0556434,-.2040259,1.0572252]].map(row=>{const c=row.reduce((s,v,i)=>s+v*xyz[i],0),q=c<=.0031308?12.92*c:1.055*Math.max(c,0)**(1/2.4)-.055;return Math.round(Math.min(1,Math.max(0,q))*255).toString(16).padStart(2,"0");});return `#${rgb.join("")}`;}
export function wordPaletteModule(){let session,vocab;return{id:"wordpalette",label:"WordPalette 語意色彩模型",stage:"source",authority:1,defaultEnabled:true,nativeCount:{mode:"variable"},async run(theme){const ort=await loadScript(ORT_SCRIPT,"ort");if(!session){ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths="https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/";vocab=await(await fetch(WP_ROOT+"vocab.json")).json();session=await ort.InferenceSession.create(WP_ROOT+"wordpalette.onnx",{executionProviders:["wasm"]});}const words=[...new Set(theme.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().match(/[a-z+#]+/g)??[])];if(!words.length)throw Error("WordPalette 需要英文文字");const all=[];for(const word of words){if(word.length>vocab.max_len)continue;const chars=new BigInt64Array(vocab.max_len);for(let i=0;i<word.length;i++){const ix=vocab.chars.indexOf(word[i]);chars[i]=BigInt(ix>=0?ix+2:vocab.unk);}const out=await session.run({chars:new ort.Tensor("int64",chars,[1,vocab.max_len])});const slots=Array.from(out.props.data,(share,i)=>({share,hex:labToHex(...vocab.scale.map((v,j)=>v*out.lab_scaled.data[i*3+j]))}));const active=slots.filter(x=>x.share>=.15);for(const slot of(active.length?active:[slots.sort((a,b)=>b.share-a.share)[0]]))all.push({...slot,share:slot.share/words.length,confidence:1});}return all;}};}
function parsePaletteLabResult(result){
  const output=result?.data?.[0];
  let payload=output;
  if(typeof output==="string"){
    try{payload=JSON.parse(output);}catch{payload=undefined;}
  }
  let colors=Array.isArray(payload?.palette)?payload.palette:(Array.isArray(payload)?payload:[]);
  if(!colors.length&&typeof output==="string")colors=[...new Set(output.match(/#[\da-f]{6}/gi)??[])];
  const palette=colors.filter(hex=>typeof hex==="string"&&/^#[\da-f]{6}$/i.test(hex));
  if(!palette.length)throw Error("PaletteLab 回傳內容沒有有效 HEX 色票");
  return palette.map(hex=>({hex:hex.toUpperCase(),share:1/palette.length,confidence:1}));
}

export function paletteLabModule(){
  let clientPromise;
  return{
    id:"palettelab",label:"PaletteLab 語意生成",stage:"source",available:true,defaultEnabled:false,nativeCount:{mode:"request",min:1,max:10,parameter:"paletteSize"},
    async run(theme,parameters={}){
      const prompt=String(theme??"").trim();
      if(!prompt)throw Error("PaletteLab 需要文字主題");
      const {Client}=await import("https://esm.sh/@gradio/client@2.9.0");
      clientPromise??=Client.connect("oako/palettelab").catch(error=>{clientPromise=undefined;throw error;});
      const client=await clientPromise;
      const result=await client.predict("/generate",{
        text:prompt,
        palette_size:Math.max(1,Math.min(10,Number(parameters.paletteSize??5))),
        deterministic:Boolean(parameters.deterministic??false),
      });
      return parsePaletteLabResult(result);
    },
  };
}
export function mattContextModule(generateContextImage,extractPalette=quantizeRgba){if(typeof generateContextImage!=="function")return{id:"matt-context",label:"Matt 情境影像取色",stage:"source",available:false,defaultEnabled:false,nativeCount:{mode:"request",min:1,max:12,parameter:"colors"},reason:"需要使用者明確啟用的影像生成 provider。",run:async()=>[]};return{id:"matt-context",label:"Matt 情境影像取色",stage:"source",defaultEnabled:false,nativeCount:{mode:"request",min:1,max:12,parameter:"colors"},async run(theme,parameters={}){const imageData=await generateContextImage(theme);const colors=Math.max(1,Math.min(12,Math.round(Number(parameters.colors??5))));return extractPalette(imageData.data,{...imageData,colors});}};}
