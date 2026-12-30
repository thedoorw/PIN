
(()=>{'use strict';
const UI9='iCAD 3.2 F1 UI Polish v9';
const cascadeDefs={
 '匯入…':[
  {label:'DWG 圖面…',hint:'DWGIN',command:'DWGIN'},
  {label:'DXF 圖面…',hint:'DXFIN',command:'DXFIN'},
  {label:'SVG 向量…',hint:'SVGIMPORT',command:'SVGIMPORT'},
  '-',
  {label:'Auto Drawing Recipe…',hint:'Recipe',action:()=>document.querySelector('.icad-ad-load')?.click()}
 ],
 '匯出…':[
  {label:'DXF 圖面…',hint:'DXFOUT',command:'EXPORTDXF'},
  {label:'SVG 向量…',hint:'SVGOUT',command:'EXPORTSVG'},
  '-',
  {label:'PNG 圖紙 300 dpi…',hint:'PNG300',command:'PNG300'},
  {label:'JPG 圖紙 300 dpi…',hint:'JPG300',command:'JPG300'},
  '-',
  {label:'Auto Drawing Recipe…',hint:'EXPORTRECIPE',command:'EXPORTRECIPE'}
 ],
 '頁面設定…':[
  {label:'圖紙 A4',hint:'PAPER A4',command:'PAPER A4'},
  {label:'圖紙 A3',hint:'PAPER A3',command:'PAPER A3'},
  {label:'圖紙 A2',hint:'PAPER A2',command:'PAPER A2'},
  '-',
  {label:'直式',hint:'PORTRAIT',command:'PORTRAIT'},
  {label:'橫式',hint:'LANDSCAPE',command:'LANDSCAPE'},
  '-',
  {label:'出血 3 mm',hint:'BLEED 3',command:'BLEED 3'},
  {label:'無出血',hint:'BLEED 0',command:'BLEED 0'},
  {label:'安全邊界 10 mm',hint:'MARGIN 10',command:'MARGIN 10'},
  {label:'版面網格 6×8',hint:'GRIDPAPER',command:'GRIDPAPER 6 8 5'},
  '-',
  {label:'頁面設定管理…',hint:'PAGESETUP',command:'PAGESETUP'}
 ]
};
let submenu=null,hideTimer=0,activeButton=null;
function ensureSubmenu(){
 if(submenu?.isConnected)return submenu;
 submenu=document.createElement('div');submenu.id='icadFileSubmenuV9';submenu.className='menupopup icad-file-submenu-v9';submenu.setAttribute('role','menu');document.body.appendChild(submenu);
 submenu.addEventListener('mouseenter',cancelHide);submenu.addEventListener('mouseleave',scheduleHide);
 return submenu;
}
function cancelHide(){if(hideTimer){clearTimeout(hideTimer);hideTimer=0}}
function hideCascade(){cancelHide();if(submenu){submenu.style.display='none';submenu.innerHTML=''}if(activeButton)activeButton.classList.remove('cascade-active');activeButton=null}
function scheduleHide(){cancelHide();hideTimer=setTimeout(hideCascade,150)}
function runCascadeItem(item){hideCascade();if(item.action){closeMenuPopup();item.action();return}if(item.command)runMenuCommand(item.command)}
function renderCascade(button,label){
 cancelHide();const items=cascadeDefs[label];if(!items)return;
 const sub=ensureSubmenu();sub.innerHTML='';
 for(const item of items){
  if(item==='-'){const d=document.createElement('div');d.className='divider';sub.appendChild(d);continue}
  const b=document.createElement('button');b.type='button';
  const name=document.createElement('span');name.textContent=item.label;
  const hint=document.createElement('span');hint.className='cmdhint';hint.textContent=item.hint||'';
  b.append(name,hint);b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();runCascadeItem(item)});sub.appendChild(b);
 }
 if(activeButton&&activeButton!==button)activeButton.classList.remove('cascade-active');activeButton=button;button.classList.add('cascade-active');
 sub.style.left='0px';sub.style.top='0px';sub.style.display='block';
 const br=button.getBoundingClientRect(),pr=document.getElementById('menupopup')?.getBoundingClientRect()||br;
 const sw=sub.offsetWidth||226,sh=sub.offsetHeight||260;
 let left=pr.right-1;if(left+sw>innerWidth-5)left=pr.left-sw+1;
 let top=Math.min(br.top,innerHeight-sh-5);top=Math.max(4,top);
 sub.style.left=Math.round(left)+'px';sub.style.top=Math.round(top)+'px';
}
function bindFileCascade(){
 const popup=document.getElementById('menupopup');if(!popup?.classList.contains('icad-file-menu-v9'))return;
 [...popup.querySelectorAll('button')].forEach(btn=>{
  const label=btn.dataset.menuLabel||'';
  btn.onmouseenter=()=>{cancelHide();if(cascadeDefs[label])renderCascade(btn,label);else hideCascade()};
  if(cascadeDefs[label])btn.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();renderCascade(btn,label)},true);
 });
 popup.onmouseenter=cancelHide;popup.onmouseleave=e=>{if(!e.relatedTarget?.closest?.('#icadFileSubmenuV9'))scheduleHide()};
}
const v8=window.__iCAD_UI_POLISH_V8__;
if(v8?.fileItems){const page=v8.fileItems.find(x=>Array.isArray(x)&&x[1]==='PAGESETUP');if(page)page[2]='›';v8.applyFileMenu?.()}
window.__iCAD_MENU_LIFECYCLE_V1__?.register('ui-v9-file-cascade',{
 beforeOpen(){hideCascade()},
 afterOpen({label,popup}){if(popup){popup.classList.toggle('icad-file-menu-v9',label==='檔案(F)');if(label==='檔案(F)')bindFileCascade()}},
 beforeClose(){hideCascade()}
});
__iCADInputRouter.register('legacy-key-12617',e=>{if(e.key==='Escape')hideCascade()},'capture',1000);

// Neutral gray AutoCAD-style grid: black canvas, subtle minor lines, stronger major lines.
drawGrid=function(){
 if(!flags.GRID)return;ctx.save();const a=wrd(0,0),b=wrd(W,H),step=Math.max(.0001,grid),ix0=Math.floor(a.x/step)-1,ix1=Math.ceil(b.x/step)+1,iy0=Math.floor(a.y/step)-1,iy1=Math.ceil(b.y/step)+1;
 ctx.lineWidth=1;ctx.strokeStyle='#17191c';ctx.beginPath();for(let i=ix0;i<=ix1;i++){if(((i%5)+5)%5===0)continue;const x=scr({x:i*step,y:0}).x+.5;ctx.moveTo(x,0);ctx.lineTo(x,H)}for(let i=iy0;i<=iy1;i++){if(((i%5)+5)%5===0)continue;const y=scr({x:0,y:i*step}).y+.5;ctx.moveTo(0,y);ctx.lineTo(W,y)}ctx.stroke();
 ctx.strokeStyle='#30343a';ctx.lineWidth=1.2;ctx.beginPath();for(let i=ix0;i<=ix1;i++){if(((i%5)+5)%5!==0)continue;const x=scr({x:i*step,y:0}).x+.5;ctx.moveTo(x,0);ctx.lineTo(x,H)}for(let i=iy0;i<=iy1;i++){if(((i%5)+5)%5!==0)continue;const y=scr({x:0,y:i*step}).y+.5;ctx.moveTo(0,y);ctx.lineTo(W,y)}ctx.stroke();ctx.restore();
};
const title=document.querySelector('.doc-title');if(title)title.textContent='iCAD 3.2　F1 Professional Fill System｜UI Polish v9';
const badge=document.querySelector('.badge');if(badge)badge.textContent='3.2: F1 UI9';
document.title='iCAD 3.2 | F1 Professional Fill System | UI Polish v9';
window.__iCAD_UI_POLISH_V9__={version:UI9,cascadeDefs,bindFileCascade,renderCascade,hideCascade,gridColors:{minor:'#17191c',major:'#30343a'}};
draw();log(UI9+' ready · cascading File menu · neutral gray grid');
})();
