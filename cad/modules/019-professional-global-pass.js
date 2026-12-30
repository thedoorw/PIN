
(()=>{
'use strict';
const PROFESSIONAL_PASS_VERSION='iCAD 3.1 Professional Integration Pass 1';
const dxfAciToHex={1:'#FF0000',2:'#FFFF00',3:'#00FF00',4:'#00FFFF',5:'#0000FF',6:'#FF00FF',7:'#FFFFFF',8:'#808080',9:'#C0C0C0'};
function dxfHexToAci(hex){const h=String(hex||'').toUpperCase();const m={'#FF0000':1,'#FFFF00':2,'#00FF00':3,'#00FFFF':4,'#0000FF':5,'#FF00FF':6,'#FFFFFF':7,'#808080':8,'#C0C0C0':9};return m[h]||7}

// Layer and linetype manager changes are part of the same CAD Undo/Redo history.
const historyStateProfessionalBase=historyState,historySignatureProfessionalBase=historySignature,restoreHistoryStateProfessionalBase=restoreHistoryState;
historyState=function(){const s=historyStateProfessionalBase();s.layers=cloneObj(layers);s.styleState=cloneObj(state);s.blockDefinitions=cloneObj(blockDefinitions);return s};
historySignature=function(st){try{return JSON.stringify({objects:st.objects,layers:st.layers,styleState:st.styleState,blockDefinitions:st.blockDefinitions})}catch(e){return historySignatureProfessionalBase(st)}};
restoreHistoryState=function(st){restoreHistoryStateProfessionalBase(st);if(st.layers)layers=cloneObj(st.layers);if(st.styleState)state=cloneObj(st.styleState);if(st.blockDefinitions)blockDefinitions=cloneObj(st.blockDefinitions);window.__iCAD_ALIGNMENT_DXF_PASS__?.refreshTop?.();updateTopbarProps?.();draw?.()};

function setFlagRelated(key,value){const k=String(key||'').toUpperCase(),want=!!value;if(flags[k]!==want){toggle(k);return}if(want&&k==='ORTHO'&&flags.POLAR){toggle('POLAR');return}if(want&&k==='POLAR'&&flags.ORTHO){toggle('ORTHO');return}updateStatusToggles();draw?.();log(`${k} ${want?'ON':'OFF'}`)}
function statusContextItemsRelated(id){
 if(id==='GRID')return [{label:'顯示格線',checked:!!flags.GRID,action:()=>setFlagRelated('GRID',!flags.GRID)},'-',...[5,10,20,50].map(n=>({label:`格線間距 ${n}`,checked:Number(draftingDocumentSettings.gridX)===n&&Number(draftingDocumentSettings.gridY)===n,action:()=>{const api=window.__iCAD_DRAFTING_PRECISION_V01__;if(!api?.spacing?.set){log('GRID spacing authority unavailable');return}api.spacing.set('GRID',n,n);setFlagRelated('GRID',true);log('GRID spacing '+n)}}))];
 if(id==='SNAP')return [{label:'啟用捕捉',checked:!!flags.SNAP,action:()=>setFlagRelated('SNAP',!flags.SNAP)},'-',...[5,10,20,50].map(n=>({label:`捕捉間距 ${n}`,checked:Number(draftingDocumentSettings.snapX)===n&&Number(draftingDocumentSettings.snapY)===n,action:()=>{const api=window.__iCAD_DRAFTING_PRECISION_V01__;if(!api?.spacing?.set){log('SNAP spacing authority unavailable');return}api.spacing.set('SNAP',n,n);setFlagRelated('SNAP',true);log('SNAP spacing '+n)}}))];
 if(id==='ORTHO')return [{label:'正交模式',checked:!!flags.ORTHO,action:()=>setFlagRelated('ORTHO',!flags.ORTHO)},{label:'關閉極座標並開啟正交',action:()=>setFlagRelated('ORTHO',true)}];
 if(id==='POLAR')return [{label:'極座標追蹤',checked:!!flags.POLAR,action:()=>setFlagRelated('POLAR',!flags.POLAR)},'-',...[15,30,45,90].map(n=>({label:`增量角 ${n}°`,checked:Number(polarSettings.angle)===n,action:()=>{polarSettings.angle=n;setFlagRelated('POLAR',true);saveCadTrackingSettings?.();log('POLAR '+n+'°')}}))];
 if(id==='OTRACK')return [{label:'物件鎖點追蹤',checked:!!flags.OTRACK,action:()=>setFlagRelated('OTRACK',!flags.OTRACK)},{label:'清除追蹤標記',action:()=>{if(typeof clearCadTrackingState==='function')clearCadTrackingState();else{temp=null;ghost=null}draw();log('OTRACK tracking cleared')}}];
 if(id==='SELECTMODE')return [{label:'選取模式',checked:mode==='SELECT',action:()=>setMode('SELECT')},{label:'取消選取',disabled:!selected.size,action:selectNone},{label:'全選可見物件',action:selectAllVisible}];
 return [];
}

// Context content now follows the actual command, object selection, grip state, or triggering button.
v31ContextItems=function(){
 if(v31GripSession)return [];
 if(mode!=='SELECT'){
   const a=[];
   if(['LINE','PLINE','SPLINE','REVISION','SKETCH'].includes(mode))a.push({label:'復原上一點',hint:'U',action:undoOpenDrawVertex});
   if(['PLINE','SPLINE','REVISION','SKETCH'].includes(mode))a.push({label:'閉合',hint:'C',action:()=>{closePolylineFromCommand();v31EndCommand(mode+' closed')}});
   if(mode==='OFFSET')a.push({label:'通過點',hint:'T',action:()=>cmd('T')});
   if(mode==='TRIM')a.push({label:'全部作為切割邊',hint:'ALL',action:()=>cmd('TRIM ALL')});
   if(mode==='EXTEND')a.push({label:'全部作為邊界',hint:'ALL',action:()=>cmd('EXTEND ALL')});
   if(mode==='MIRROR')a.push({label:'保留來源物件',hint:'C',checked:(typeof v312State!=='undefined'&&!!v312State.mirrorCopy),action:()=>cmd('C')});
   if(a.length)a.push('-');a.push({label:'完成 '+mode,hint:'Enter',action:()=>v31FinishCurrent('right-click')},{label:'取消 '+mode,hint:'Esc',action:()=>cancelActiveCommandToSelect('Cancel')});return a;
 }
 if(selected.size){const arr=activeEditObjects(),ids=[...selected].filter(i=>arr[i]),types=[...new Set(ids.map(i=>String(arr[i].type||'OBJECT').toUpperCase()))];return [
   {label:'移動',hint:'M',action:()=>setMode('MOVE')},{label:'複製',hint:'CO',action:()=>setMode('COPY')},{label:'旋轉',hint:'RO',action:()=>setMode('ROTATE')},{label:'比例',hint:'SC',action:()=>setMode('SCALE')},{label:'鏡射',hint:'MI',action:()=>setMode('MIRROR')},'-',
   {label:`快速性質 · ${ids.length===1?types[0]:ids.length+' 個物件'}`,action:()=>cmd('QPROP')},{label:'圖層性質管理員',action:()=>window.__iCAD_ALIGNMENT_DXF_PASS__?.openLayerManager?.()},{label:'線型管理員',action:()=>window.__iCAD_ALIGNMENT_DXF_PASS__?.openLinetypeManager?.()},'-',
   {label:'刪除',hint:'Del',action:()=>{eraseActiveSelection('Erase Selection')}},{label:'取消選取',action:selectNone}
 ];}
 return [{label:'重複 '+v31LastExecutableCommand,hint:'Enter',action:v31RepeatLast},'-',{label:'平移',hint:'PAN',action:()=>setMode('PAN')},{label:'視窗縮放',hint:'ZW',action:()=>setMode('ZOOMW')},{label:'全部顯示',hint:'ZE',action:zoomExtents},'-',{label:'快速選取',hint:'QSELECT',action:()=>cmd('QSELECT')},{label:'全選',hint:'Ctrl+A',action:selectAllVisible},'-',{label:'復原',hint:'Ctrl+Z',disabled:!undoStack.length,action:cadUndo},{label:'重做',hint:'Ctrl+Y',disabled:!redoStack.length,action:cadRedo}];
};
const v31MenuProfessionalBase=v31Menu;v31Menu=function(items,title,x,y){v31MenuProfessionalBase(items,title,x,y);menuPopup.classList.add('icad-related-menu')};
window.addEventListener('contextmenu',e=>{
 const status=e.target instanceof Element?e.target.closest('.status .toggle'):null;if(status&&status.id!=='OSNAP'){
   e.preventDefault();e.stopImmediatePropagation();closeOsnapPanel?.();const r=status.getBoundingClientRect();v31Menu(statusContextItemsRelated(status.id),status.textContent.trim()+'設定',Math.max(4,r.right-218),Math.max(4,r.top-250));return;
 }
 const tool=e.target instanceof Element?e.target.closest('.side .tool'):null;if(tool){
   e.preventDefault();e.stopImmediatePropagation();const c=tool.dataset.cmd||'',tip=tool.dataset.tip||c,r=tool.getBoundingClientRect();v31Menu([{label:'執行 '+c,hint:c,action:()=>cmd(c)},{label:'設為目前指令',action:()=>{lastCommand=c;log('Current command: '+c)}}],tip,r.right+3,r.top);return;
 }
 const drawing=e.target instanceof Element?e.target.closest('#wrap'):null;if(drawing){
   e.preventDefault();e.stopImmediatePropagation();if(e.shiftKey){v31OsnapOverrideMenu(e.clientX,e.clientY);return}if(v31RightClickMode==='ENTER'&&mode!=='SELECT'){v31FinishCurrent('right-click');return}if(v31GripSession){v31GripMenu(e.clientX,e.clientY);return}const title=mode==='SELECT'?(selected.size?'編輯選取':'繪圖區'):`${mode} 選項`;v31Menu(v31ContextItems(),title,e.clientX,e.clientY);return;
 }
},true);

// Preserve layer-table and common entity style data in the tested ASCII DXF subset.
const v300DxfEntityProfessionalBase=v300DxfEntity;
v300DxfEntity=function(type,pairs,vertices=[]){const o=v300DxfEntityProfessionalBase(type,pairs,vertices);if(!o)return o;const lt=String(v300DxfGet(pairs,6,'')).toUpperCase();if(lt&&lt!=='BYLAYER')o.linetype=lt;const lw=parseInt(v300DxfGet(pairs,370,'-1'));if(Number.isFinite(lw)&&lw>=0)o.lw=lw/100;const aci=parseInt(v300DxfGet(pairs,62,'256'));if(aci>0&&aci<256&&dxfAciToHex[aci])o.color=dxfAciToHex[aci];return o};
function parseDxfLayerTableProfessional(src){if(typeof window.__iCAD_PARSE_DXF_LAYER_TABLE_V01__==='function')return window.__iCAD_PARSE_DXF_LAYER_TABLE_V01__(src);const pairs=dxfPairs(src),out={};let section='',table='',i=0;while(i<pairs.length){const [c,v]=pairs[i];if(c==='0'&&v==='SECTION'){section=String(pairs[i+1]?.[1]||'').toUpperCase();i+=2;continue}if(c==='0'&&v==='ENDSEC'){section='';table='';i++;continue}if(section==='TABLES'&&c==='0'&&v==='TABLE'){table=String(pairs[i+1]?.[1]||'').toUpperCase();i+=2;continue}if(section==='TABLES'&&c==='0'&&v==='ENDTAB'){table='';i++;continue}if(section==='TABLES'&&table==='LAYER'&&c==='0'&&v==='LAYER'){let j=i+1,b=[];while(j<pairs.length&&pairs[j][0]!=='0'){b.push(pairs[j]);j++}const name=String(v300DxfGet(b,2,'0')).toUpperCase(),flagsN=parseInt(v300DxfGet(b,70,'0'))||0,rawColor=parseInt(v300DxfGet(b,62,'7'))||7,aci=Math.abs(rawColor),lt=String(v300DxfGet(b,6,'CONTINUOUS')).toUpperCase();out[name]={name,color:dxfAciToHex[aci]||'#FFFFFF',visible:rawColor>=0,frozen:(flagsN&1)!==0,locked:(flagsN&4)!==0,linetype:lt,lineweight:.25,plottable:true};i=j;continue}i++}return out}
const v300ImportDxfTextProfessionalBase=v300ImportDxfText;
v300ImportDxfText=function(src,name='import.dxf'){historyPrepare('DXF Import Styled');try{const defs=parseDxfLayerTableProfessional(src);for(const [n,l] of Object.entries(defs))layers.items[n]={...(layers.items[n]||{}),...l};const r=v300ImportDxfTextProfessionalBase(src,name);r.layerDefinitions=Object.keys(defs).length;r.layers=Object.keys(defs);window.__iCAD_ALIGNMENT_DXF_PASS__?.refreshTop?.();return r}catch(err){historyRollback();throw err}};importDxfText=v300ImportDxfText;
v300DxfLayerTable=function(){let s='0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n'+Object.keys(layers.items).length+'\n';for(const [k,l] of Object.entries(layers.items)){const flagsN=(l.frozen?1:0)|(l.locked?4:0),aci=(l.visible===false?-1:1)*dxfHexToAci(l.color);s+=`0\nLAYER\n2\n${k}\n70\n${flagsN}\n62\n${aci}\n6\n${l.linetype||'CONTINUOUS'}\n`}return s+'0\nENDTAB\n0\nENDSEC\n'};
const v300DxfEntityOutProfessionalBase=v300DxfEntityOut;
v300DxfEntityOut=function(o){let s=v300DxfEntityOutProfessionalBase(o);if(!s)return s;const l=dxfLayer(o),lt=String(o.linetype||'BYLAYER').toUpperCase(),lw=Math.max(0,Math.round(Number(o.lw||0.25)*100)),aci=o.color&&String(o.color).toUpperCase()!=='BYLAYER'?dxfHexToAci(o.color):256,tag=`8\n${l}\n`;if(s.includes(tag))s=s.replace(tag,tag+`6\n${lt}\n370\n${lw}\n62\n${aci}\n`);return s};

['GRID','SNAP','ORTHO','POLAR','OTRACK','SELECTMODE'].forEach(id=>{const el=document.getElementById(id);if(!el)return;el.addEventListener('contextmenu',e=>{e.preventDefault();e.stopImmediatePropagation();closeOsnapPanel?.();const r=el.getBoundingClientRect();v31Menu(statusContextItemsRelated(id),el.textContent.trim()+'設定',Math.max(4,r.right-218),Math.max(4,r.top-250))},true)});
window.__iCAD_PROFESSIONAL_PASS__={version:PROFESSIONAL_PASS_VERSION,statusContextItems:statusContextItemsRelated,parseLayerTable:parseDxfLayerTableProfessional};
const title=document.querySelector('.doc-title');if(title)title.textContent='iCAD 3.1　Professional Integration｜DXF 穩定版';const badge=document.querySelector('.badge');if(badge)badge.textContent='3.1: Professional QA';document.title='iCAD 3.1 | Professional Integration + DXF Regression';log(PROFESSIONAL_PASS_VERSION+' ready');
})();
