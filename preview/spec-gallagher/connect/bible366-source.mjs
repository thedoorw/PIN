const clean=value=>String(value??"").normalize("NFKC").trim().toLocaleLowerCase();
const validHex=value=>/^#[0-9a-f]{6}$/i.test(String(value??""));

export function bible366Module({
  dataUrl=new URL("./bible366-candidates.v0.1.json",import.meta.url),
  termsUrl=new URL("./bible366-terms.json",import.meta.url)
}={}){
  let dataPromise;
  let lastMatch=null;
  let selectedPaletteId="";

  async function load(){
    dataPromise??=Promise.all([fetch(dataUrl),fetch(termsUrl)]).then(async([paletteResponse,termResponse])=>{
      if(!paletteResponse.ok)throw new Error(`BIBLE 366 色票資料載入失敗：${paletteResponse.status}`);
      if(!termResponse.ok)throw new Error(`BIBLE 366 詞庫載入失敗：${termResponse.status}`);
      const [paletteData,termData]=await Promise.all([paletteResponse.json(),termResponse.json()]);
      const termRecords=Array.isArray(termData.records)?termData.records:termData;
      if(!Array.isArray(paletteData.records)||paletteData.records.length!==366)throw new Error("BIBLE 366 色票筆數不是 366。");
      if(!Array.isArray(termRecords)||termRecords.length!==366)throw new Error("BIBLE 366 詞庫筆數不是 366。");
      const terms=new Map(termRecords.map(record=>[record.id,record]));
      if(terms.size!==366)throw new Error("BIBLE 366 詞庫 ID 重複。");
      const records=paletteData.records.map(candidate=>{
        const term=terms.get(candidate.term_id);
        if(!term)throw new Error(`BIBLE 366 找不到色票詞 ID：${candidate.term_id}`);
        const wordChanged=term.word?.zh!==candidate.word?.zh||term.word?.en!==candidate.word?.en;
        const legacyReference=candidate.scripture_evidence?.references?.[0]??"";
        const referenceChanged=legacyReference!==term.reference;
        const reviewStatus=wordChanged?"needs_resemantic_review":referenceChanged?"needs_reference_recheck":"candidate_pending_palette_review";
        return {
          ...candidate,
          legacy_word:candidate.word,
          legacy_reference:legacyReference,
          word:term.word,
          reference:term.reference,
          verse_text:term.verse_text,
          semantic_status:term.status??term.semantic_check??"draft",
          palette_review_status:reviewStatus,
          scripture_evidence:{
            ...candidate.scripture_evidence,
            references:[term.reference],
            excerpt:term.verse_text,
            review_status:wordChanged?"term_changed_palette_needs_recheck":referenceChanged?"reference_changed_palette_needs_recheck":"current_term_candidate_pending_palette_review"
          }
        };
      });
      return {...paletteData,records};
    }).catch(error=>{dataPromise=undefined;throw error;});
    return dataPromise;
  }

  function basePalettes(record){
    return Array.isArray(record.palette_candidates)&&record.palette_candidates.length
      ?record.palette_candidates
      :[{palette_id:record.palette_id,palette:record.palette}];
  }
  function storedPalettes(termId){
    try{
      const value=JSON.parse(localStorage.getItem(`spec.bible366.alternates.${termId}`)||"[]");
      return Array.isArray(value)?value:[];
    }catch{return [];}
  }
  function allPalettes(record){return [...basePalettes(record),...storedPalettes(record.term_id)];}

  function chooseRecord(records,query){
    const q=clean(query);
    if(!q)throw new Error("請輸入中文或英文詞彙。");
    const exact=records.filter(record=>record.term_id.toLocaleLowerCase()===q||clean(record.word?.zh)===q||clean(record.word?.en)===q);
    if(exact.length===1)return exact[0];
    const matches=records.filter(record=>clean(record.word?.zh).includes(q)||clean(record.word?.en).includes(q));
    if(matches.length===1)return matches[0];
    if(matches.length>1)throw new Error(`「${query}」符合多個詞：${matches.slice(0,8).map(x=>x.word.zh+" / "+x.word.en).join("、")}。請輸入完整詞或 ID。`);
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
      const alternatives=allPalettes(record);
      const requested=String(selectedPaletteId||parameters.paletteId||"");
      const candidate=alternatives.find(item=>String(item.palette_id)===requested)||alternatives[0];
      selectedPaletteId=String(candidate?.palette_id??record.palette_id??record.term_id);
      const raw=candidate?.colors??candidate?.palette;
      if(!Array.isArray(raw)||raw.length<2)throw new Error(`BIBLE 366 ${record.term_id} 沒有可用色票。`);
      const colors=raw.map((item,index)=>{
        const hex=String(item.hex??"").toUpperCase();
        if(!validHex(hex))throw new Error(`BIBLE 366 ${record.term_id} 第 ${index+1} 色不是有效 HEX。`);
        const percent=Number(item.share_percent??(item.share!=null?Number(item.share)*100:100/raw.length));
        if(!Number.isFinite(percent)||percent<0)throw new Error(`BIBLE 366 ${record.term_id} 第 ${index+1} 色比例無效。`);
        return {hex,share:percent/100,confidence:1,origin:item.origin??item.source_origin_type??"candidate",evidence:[{source:"bible366",termId:record.term_id,paletteId:candidate.palette_id,position:index+1,reference:record.reference,word:record.word,paletteReviewStatus:record.palette_review_status}]};
      });
      const total=colors.reduce((sum,color)=>sum+color.share,0);
      if(total<=0)throw new Error(`BIBLE 366 ${record.term_id} 色票比例總和為零。`);
      lastMatch={termId:record.term_id,word:{...record.word},legacyWord:{...record.legacy_word},legacyReference:record.legacy_reference??"",reference:record.reference??record.scripture_evidence?.references?.[0]??"",excerpt:record.verse_text??record.scripture_evidence?.excerpt??"",matchType:record.scripture_evidence?.match_type??"",semanticStatus:record.semantic_status??"",paletteReviewStatus:record.palette_review_status??"candidate_pending_palette_review",paletteId:candidate.palette_id??record.palette_id??record.term_id,paletteCount:alternatives.length,colors:colors.map(color=>({...color,share:color.share/total}))};
      return lastMatch.colors;
    },
    selectPalette(id){selectedPaletteId=String(id??"");},
    async listPalettes(query){
      const record=await this.find(query);
      return allPalettes(record).map((item,index)=>({id:String(item.palette_id??record.palette_id??record.term_id),label:String(item.label??(index===0?"原始候選":"備選色票 "+index)),count:(item.colors??item.palette??[]).length}));
    },
    async saveAlternate(termId,colors){
      const record=await this.find(termId);
      if(!Array.isArray(colors)||colors.length<2||colors.length>12)throw new Error("備選色票需有 2–12 色。");
      const normalized=colors.map(color=>{
        if(!validHex(color.hex))throw new Error("備選色票含有無效 HEX。");
        const share=Number(color.share);
        if(!Number.isFinite(share)||share<0)throw new Error("備選色票比例無效。");
        return {hex:String(color.hex).toUpperCase(),share_percent:share*100,origin:"user-edited"};
      });
      const total=normalized.reduce((sum,color)=>sum+color.share_percent,0);
      if(total<=0)throw new Error("備選色票比例總和需大於零。");
      normalized.forEach(color=>color.share_percent=color.share_percent/total*100);
      const existing=storedPalettes(record.term_id);
      const id=`${record.palette_id??record.term_id}-A${existing.length+1}`;
      const alternate={palette_id:id,label:`自訂備選 ${existing.length+1}`,palette:normalized};
      localStorage.setItem(`spec.bible366.alternates.${record.term_id}`,JSON.stringify([...existing,alternate]));
      selectedPaletteId=id;
      return alternate;
    },
    getLastMatch(){return lastMatch?structuredClone(lastMatch):null;}
  };
}
