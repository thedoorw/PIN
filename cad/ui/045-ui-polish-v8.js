
(()=>{'use strict';
const UI8='iCAD 3.2 F1 UI Polish v8';
const fileItems=[
 ['新建…','NEW'],
 ['開啟…','OPEN'],
 ['最近檔案…','RECENT'],
 '-',
 ['儲存','SAVE'],
 ['另存新檔…','SAVEAS'],
 '-',
 ['匯入…','FILEIMPORT','›'],
 ['匯出…','FILEEXPORT','›'],
 '-',
 ['頁面設定…','PAGESETUP'],
 ['列印…','PLOT'],
 '-',
 ['關閉圖面','CLOSE'],
 ['全部關閉','CLOSEALL'],
 '-',
 ['結束','EXITAPP']
];
function fileAnchor(){const el=__iCADMenuEl('FILE');const r=el?.getBoundingClientRect?.()||{left:4,bottom:44};return{x:r.left+72,y:r.bottom+2}}
function openFileImportMenu(){
 const p=fileAnchor();
 v31Menu([
  {label:'DWG 圖面…',hint:'DWGIN',action:()=>cmd('DWGIN')},
  {label:'DXF 圖面…',hint:'DXFIN',action:()=>cmd('DXFIN')},
  {label:'SVG 向量…',hint:'SVGIMPORT',action:()=>cmd('SVGIMPORT')},
  '-',
  {label:'Auto Drawing Recipe…',hint:'Recipe',action:()=>{const b=document.querySelector('.icad-ad-load');if(b)b.click();else cmd('IMPORTRECIPE')}}
 ],'匯入',p.x,p.y);
}
function openFileExportMenu(){
 const p=fileAnchor();
 v31Menu([
  {label:'DXF 圖面…',hint:'DXFOUT',action:()=>cmd('EXPORTDXF')},
  {label:'SVG 向量…',hint:'SVGOUT',action:()=>cmd('EXPORTSVG')},
  '-',
  {label:'PNG 圖紙 300 dpi…',hint:'PNG300',action:()=>cmd('PNG300')},
  {label:'JPG 圖紙 300 dpi…',hint:'JPG300',action:()=>cmd('JPG300')},
  '-',
  {label:'Auto Drawing Recipe…',hint:'EXPORTRECIPE',action:()=>cmd('EXPORTRECIPE')}
 ],'匯出',p.x,p.y);
}
function exitIcad(){
 if(!confirm('結束 iCAD？請先確認圖面已儲存。'))return;
 log('EXIT: close requested');
 window.close();
 setTimeout(()=>{if(!window.closed)showHelpPanel('結束 iCAD',[{heading:'瀏覽器限制',lines:['瀏覽器未允許程式直接關閉此分頁。','請使用 Ctrl+W 或分頁的關閉按鈕。']}])},80);
}
function applyFileMenu(){
 if(typeof menuDefs!=='undefined'&&menuDefs['檔案(F)'])menuDefs['檔案(F)']=fileItems.map(x=>Array.isArray(x)?[...x]:x);
}
window.__iCAD_MENU_LIFECYCLE_V1__?.register('ui-v8-file-class',{afterOpen({label,popup}){if(popup)popup.classList.toggle('icad-file-menu-v8',label==='檔案(F)')}});
__iCADRegisterCommandModule('previousCmd',function(raw){
 const h=String(raw||'').trim().split(/\s+/)[0].toUpperCase();
 if(h==='FILEIMPORT'){openFileImportMenu();return}
 if(h==='FILEEXPORT'){openFileExportMenu();return}
 if(h==='EXITAPP'){exitIcad();return}
 return __ICAD_CMD_PASS;
});
applyFileMenu();
const title=document.querySelector('.doc-title');if(title)title.textContent='iCAD 3.2　F1 Professional Fill System｜UI Polish v8';
const badge=document.querySelector('.badge');if(badge)badge.textContent='3.2: F1 UI8';
document.title='iCAD 3.2 | F1 Professional Fill System | UI Polish v8';
window.__iCAD_UI_POLISH_V8__={version:UI8,fileItems,applyFileMenu,openFileImportMenu,openFileExportMenu};
log(UI8+' ready · compact File menu');
})();
