const clean=value=>String(value??"").normalize("NFKC").trim().toLocaleLowerCase();
const validHex=value=>/^#[0-9a-f]{6}$/i.test(String(value??""));

export function bible366Module({dataUrl=new URL("./bible366-candidates.v0.1.json",import.meta.url)}={}){
  let dataPromise;
  let lastMatch=null;

  async function load(){
    dataPromise??=fetch(dataUrl).then(response=>{
      if(!response.ok)throw new Error(`BIBLE 366 資料載入失敗：${response.status}`);
      return response.json();
    }).then(data=>{
      if(!Array.isArray(data.records)||data.records.length!==366)throw new Error("BIBLE 366 資料筆數不是 366。");
      return data;
    }).catch(error=>{dataPromise=undefined;throw error;});
    return dataPromise;
  }

  function chooseRecord(records,query){
    const q=clean(query);
    if(!q)throw new Error("請輸入中文或英文詞彙。");
    const exact=records.filter(record=>record.term_id.toLocaleLowerCase()===q||clean(record.word?.zh)===q||clean(record.word?.en)===q);
    if(exact.length===1)return exact[0];
    const matches=records.filter(record=>clean(record.word?.zh).includes(q)||clean(record.word?.en).includes(q));
    if(matches.length===1)return matches[0];
    if(matches.length>1)throw new Error(`「${query}」符合多個詞：${matches.slice(0,8).map(x=>x.word.zh+" / "+x.word.en).join("、")}。請輸入完整詞或 D 編號。`);
    throw new Error(`BIBLE 366 找不到「${query}」。可搜尋中文、英文或 D 編號。`);
  }

  return {
    id:"bible366",
    label:"BIBLE 366",
    stage:"source",
    defaultEnabled:true,
    available:true,
    authority:1,
    nativeCount:{mode:"variable"},
    async find(query){
      const data=await load();
      return chooseRecord(data.records,query);
    },
    async run(query,parameters={}){
      const record=await this.find(query);
      const alternatives=Array.isArray(record.palette_candidates)&&record.palette_candidates.length
        ?record.palette_candidates
        :[{palette_id:record.palette_id,palette:record.palette}];
      const requested=String(parameters.paletteId??"");
      const candidate=alternatives.find(item=>String(item.palette_id)===requested)||alternatives[0];
      const raw=candidate?.colors??candidate?.palette;
      if(!Array.isArray(raw)||raw.length<2)throw new Error(`BIBLE 366 ${record.term_id} 沒有可用色票。`);
      const colors=raw.map((item,index)=>{
        const hex=String(item.hex??"").toUpperCase();
        if(!validHex(hex))throw new Error(`BIBLE 366 ${record.term_id} 第 ${index+1} 色不是有效 HEX。`);
        const percent=Number(item.share_percent??(100/raw.length));
        if(!Number.isFinite(percent)||percent<0)throw new Error(`BIBLE 366 ${record.term_id} 第 ${index+1} 色比例無效。`);
        return {hex,share:percent/100,confidence:1,origin:item.origin??item.source_origin_type??"candidate",evidence:[{source:"bible366",termId:record.term_id,paletteId:candidate.palette_id,position:index+1}]};
      });
      const total=colors.reduce((sum,color)=>sum+color.share,0);
      if(total<=0)throw new Error(`BIBLE 366 ${record.term_id} 色票比例總和為零。`);
      lastMatch={termId:record.term_id,word:{...record.word},reference:record.scripture_evidence?.references?.[0]??"",excerpt:record.scripture_evidence?.excerpt??"",matchType:record.scripture_evidence?.match_type??"",paletteId:candidate.palette_id??record.palette_id??record.term_id,paletteCount:alternatives.length,colors:colors.map(color=>({...color,share:color.share/total}))};
      return lastMatch.colors;
    },
    getLastMatch(){return lastMatch?structuredClone(lastMatch):null;}
  };
}
