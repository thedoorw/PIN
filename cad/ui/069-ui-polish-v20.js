
(()=>{'use strict';
const UI20='iCAD UI Polish v20 compatibility layer';
const UNDO_SVG="<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M19 8c-6-4-12-1-14 4\"/><path class=\"i\" d=\"M5 12l1-6M5 12l6-1\"/></svg>";
const REDO_SVG="<svg class=\"icad-tool-svg\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path class=\"i\" d=\"M5 8c6-4 12-1 14 4\"/><path class=\"i\" d=\"M19 12l-1-6M19 12l-6-1\"/></svg>";
function ui20MTextDialog(initial,onCommit){let back=document.getElementById('UI20_MTEXT_BACKDROP');if(!back){back=document.createElement('div');back.id='UI20_MTEXT_BACKDROP';back.style.cssText='position:fixed;inset:0;z-index:2147483646;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.38)';back.innerHTML='<div style="width:430px;max-width:calc(100vw - 32px);background:#e8eaed;border:1px solid #68727d;box-shadow:0 12px 38px rgba(0,0,0,.55);color:#111;font:13px Arial,Microsoft JhengHei,sans-serif"><div style="height:30px;display:flex;align-items:center;padding:0 9px;background:#f4f5f6;border-bottom:1px solid #a8adb3;font-weight:600">多行文字 <span style="flex:1"></span><button type="button" data-mt-close style="height:22px;min-width:26px;background:transparent;color:#111;border:0">×</button></div><div style="padding:9px"><textarea data-mt-text style="width:100%;height:150px;resize:vertical;border:1px solid #8b929a;background:#fff;color:#111;padding:6px;font:14px/1.35 Arial,Microsoft JhengHei,sans-serif"></textarea><div style="display:flex;justify-content:flex-end;gap:6px;margin-top:8px"><button type="button" data-mt-cancel style="height:25px;padding:0 12px;background:#d9dde2;color:#111;border:1px solid #8b929a">取消</button><button type="button" data-mt-ok style="height:25px;padding:0 12px;background:#4b6f91;color:#fff;border:1px solid #31506c">確定</button></div></div></div>';document.body.appendChild(back)}const ta=back.querySelector('[data-mt-text]');ta.value=String(initial||'');back.style.display='flex';setTimeout(()=>ta.focus(),0);const close=()=>{back.style.display='none';back.onclick=null};back.onclick=e=>{if(e.target===back||e.target.closest('[data-mt-close],[data-mt-cancel]'))close();else if(e.target.closest('[data-mt-ok]')){const v=ta.value;close();onCommit(v)}};ta.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();close()}else if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();const v=ta.value;close();onCommit(v)}}}window.ui20MTextDialog=ui20MTextDialog;

/* iCAD MTEXT in-place editor v0.9.4
   AutoCAD-like core flow: first corner -> opposite corner -> in-place editor.
   One MTEXT object keeps width, line spacing and object-level formatting. */
let icadMTextSession=null;
function icadMTextCssColor(c){const v=String(c||'').trim();return /^#[0-9a-f]{6}$/i.test(v)?v:'#eef4f8'}
function icadMTextWorldRect(a,b){return {minx:Math.min(a.x,b.x),miny:Math.min(a.y,b.y),maxx:Math.max(a.x,b.x),maxy:Math.max(a.y,b.y)}}
function icadMTextObjectRect(o){const bb=bbox(o);return {minx:bb.minx,miny:bb.miny,maxx:bb.maxx,maxy:bb.maxy}}
function icadMTextScreenRect(r){const a=scr({x:r.minx,y:r.miny}),b=scr({x:r.maxx,y:r.maxy});const wr=wrap.getBoundingClientRect();return {left:wr.left+Math.min(a.x,b.x),top:wr.top+Math.min(a.y,b.y),width:Math.max(140,Math.abs(b.x-a.x)),height:Math.max(72,Math.abs(b.y-a.y))}}
function icadMTextApplyEditorStyle(ed,fmt){
  const px=Math.max(10,Number(fmt.size)||22)*Math.max(.45,Math.min(2.5,view.s));
  ed.style.fontFamily=fmt.font||'Arial';ed.style.fontSize=px+'px';ed.style.fontWeight=fmt.bold?'700':'400';ed.style.fontStyle=fmt.italic?'italic':'normal';ed.style.textDecoration=fmt.underline?'underline':'none';ed.style.textAlign=fmt.align||'left';ed.style.lineHeight=String(fmt.lineSpacing||1.25);ed.style.color=icadMTextCssColor(fmt.color);
}
function icadMTextClose(commit){
  const ss=icadMTextSession;if(!ss)return;icadMTextSession=null;ss.unregisterKeyboard?.();
  const text=ss.editor.innerText.replace(/\r/g,'').replace(/\n+$/,'');
  const fmt={text,font:ss.font.value,size:Number(ss.size.value)||22,bold:ss.bold.classList.contains('on'),italic:ss.italic.classList.contains('on'),underline:ss.underline.classList.contains('on'),align:ss.align,lineSpacing:Number(ss.spacing.value)||1.25,color:ss.byLayer.checked?'BYLAYER':ss.color.value,byLayer:ss.byLayer.checked};
  ss.root.remove();
  if(commit&&text.trim())ss.onCommit(fmt);else ss.onCancel?.();
  temp=null;basePoint=null;draw();
}
function icadOpenMTextEditor(rectWorld,initial,onCommit,onCancel){
  if(icadMTextSession)icadMTextClose(false);
  const fmt={text:String(initial?.text||''),font:initial?.font||state.textFont||'Arial',size:Number(initial?.size||state.textSize||22),bold:!!initial?.bold,italic:!!initial?.italic,underline:!!initial?.underline,align:initial?.align||state.textAlign||'left',lineSpacing:Number(initial?.lineSpacing||1.25),color:icadMTextCssColor(initial?.color||state.color),byLayer:initial?.byLayer!=null?!!initial.byLayer:String(initial?.color||'').toUpperCase()==='BYLAYER'};
  const sr=icadMTextScreenRect(rectWorld),root=document.createElement('div');root.id='ICAD_MTEXT_EDITOR';root.style.cssText='position:fixed;inset:0;z-index:2147483645;pointer-events:none;font-family:Arial,Microsoft JhengHei,sans-serif';
  root.innerHTML=`<div data-mt-toolbar style="position:fixed;display:flex;align-items:center;gap:3px;padding:4px 5px;background:#d8dde2;border:1px solid #6f7883;box-shadow:0 5px 18px rgba(0,0,0,.42);pointer-events:auto;color:#111;font-size:12px;white-space:nowrap">
    <select data-mt-font title="字型" style="height:25px;width:118px"><option>Arial</option><option>Microsoft JhengHei</option><option>Calibri</option><option>Times New Roman</option><option>monospace</option></select>
    <input data-mt-size title="字高" type="number" min="1" step="0.5" style="height:23px;width:55px" />
    <button data-mt-bold title="粗體" type="button" style="height:25px;min-width:27px"><b>B</b></button><button data-mt-italic title="斜體" type="button" style="height:25px;min-width:27px"><i>I</i></button><button data-mt-under title="底線" type="button" style="height:25px;min-width:27px"><u>U</u></button>
    <span style="width:1px;height:20px;background:#8b949e"></span>
    <button data-mt-align="left" title="靠左" type="button" style="height:25px;min-width:28px">≡</button><button data-mt-align="center" title="置中" type="button" style="height:25px;min-width:28px">≡</button><button data-mt-align="right" title="靠右" type="button" style="height:25px;min-width:28px">≡</button>
    <select data-mt-spacing title="行距" style="height:25px;width:62px"><option value="1">1.0x</option><option value="1.25">1.25x</option><option value="1.5">1.5x</option><option value="2">2.0x</option><option value="2.5">2.5x</option></select>
    <label title="ByLayer" style="display:flex;align-items:center;gap:2px"><input data-mt-bylayer type="checkbox">ByLayer</label><input data-mt-color title="文字顏色" type="color" style="width:29px;height:25px;padding:1px" />
    <button data-mt-cancel type="button" style="height:25px;padding:0 8px">取消</button><button data-mt-ok type="button" style="height:25px;padding:0 10px;background:#4b6f91;color:#fff;border:1px solid #31506c">確定</button>
  </div><div data-mt-box style="position:fixed;border:1px solid #dce6ef;background:rgba(0,0,0,.08);pointer-events:auto;overflow:hidden"><div data-mt-editor contenteditable="true" spellcheck="false" style="width:100%;height:100%;box-sizing:border-box;outline:0;padding:2px 3px;white-space:pre-wrap;overflow:auto;caret-color:#fff"></div></div>`;
  document.body.appendChild(root);
  const toolbar=root.querySelector('[data-mt-toolbar]'),box=root.querySelector('[data-mt-box]'),ed=root.querySelector('[data-mt-editor]'),font=root.querySelector('[data-mt-font]'),size=root.querySelector('[data-mt-size]'),bold=root.querySelector('[data-mt-bold]'),italic=root.querySelector('[data-mt-italic]'),under=root.querySelector('[data-mt-under]'),spacing=root.querySelector('[data-mt-spacing]'),color=root.querySelector('[data-mt-color]'),byLayer=root.querySelector('[data-mt-bylayer]');
  box.style.left=sr.left+'px';box.style.top=sr.top+'px';box.style.width=sr.width+'px';box.style.height=sr.height+'px';
  const tw=Math.min(window.innerWidth-12,690),tx=Math.max(6,Math.min(sr.left,window.innerWidth-tw-6)),ty=Math.max(6,sr.top-37);toolbar.style.left=tx+'px';toolbar.style.top=ty+'px';
  if(![...font.options].some(o=>o.value===fmt.font)){const op=document.createElement('option');op.value=fmt.font;op.textContent=fmt.font;font.appendChild(op)}font.value=fmt.font;size.value=fmt.size;spacing.value=String(fmt.lineSpacing);if(![...spacing.options].some(o=>o.value===spacing.value)){const op=document.createElement('option');op.value=String(fmt.lineSpacing);op.textContent=String(fmt.lineSpacing)+'x';spacing.appendChild(op);spacing.value=op.value}color.value=fmt.color;byLayer.checked=fmt.byLayer;ed.innerText=fmt.text;
  let align=fmt.align;
  const setOn=(b,on)=>{b.classList.toggle('on',on);b.style.background=on?'#7898b4':''};setOn(bold,fmt.bold);setOn(italic,fmt.italic);setOn(under,fmt.underline);
  const sync=()=>{fmt.font=font.value;fmt.size=Number(size.value)||22;fmt.bold=bold.classList.contains('on');fmt.italic=italic.classList.contains('on');fmt.underline=under.classList.contains('on');fmt.align=align;fmt.lineSpacing=Number(spacing.value)||1.25;fmt.color=byLayer.checked?(state.color||'#eef4f8'):color.value;icadMTextApplyEditorStyle(ed,fmt);root.querySelectorAll('[data-mt-align]').forEach(b=>b.style.background=b.dataset.mtAlign===align?'#7898b4':'')};
  [font,size,spacing,color,byLayer].forEach(x=>x.addEventListener('input',sync));bold.onclick=()=>{setOn(bold,!bold.classList.contains('on'));sync()};italic.onclick=()=>{setOn(italic,!italic.classList.contains('on'));sync()};under.onclick=()=>{setOn(under,!under.classList.contains('on'));sync()};root.querySelectorAll('[data-mt-align]').forEach(b=>b.onclick=()=>{align=b.dataset.mtAlign;sync();ed.focus()});root.querySelector('[data-mt-ok]').onclick=()=>icadMTextClose(true);root.querySelector('[data-mt-cancel]').onclick=()=>icadMTextClose(false);
  ed.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();icadMTextClose(false)}else if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();icadMTextClose(true)}});
  icadMTextSession={root,editor:ed,font,size,bold,italic,underline:under,spacing,color,byLayer,get align(){return align},set align(v){align=v},onCommit,onCancel,rectWorld,unregisterKeyboard:null};
  if(window.__iCAD_INPUT_ROUTER_V1__?.register)icadMTextSession.unregisterKeyboard=window.__iCAD_INPUT_ROUTER_V1__.register('mtext-editor-keyboard',e=>{const ss=icadMTextSession;if(!ss||!ss.root.contains(e.target))return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();icadMTextClose(false);return true}if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();e.stopPropagation();icadMTextClose(true);return true}},'capture',10000);
  sync();setTimeout(()=>{ed.focus();const r=document.createRange();r.selectNodeContents(ed);r.collapse(false);const sel=getSelection();sel.removeAllRanges();sel.addRange(r)},0);log('MTEXT: in-place editor active · Ctrl+Enter complete · Esc cancel');
}
window.icadOpenMTextEditor=icadOpenMTextEditor;window.icadMTextWorldRect=icadMTextWorldRect;window.icadMTextObjectRect=icadMTextObjectRect;

const UI096_ICON_OVERRIDES={
  TRIM:`<svg class="icad-tool-svg icad-optical-critical" viewBox="1.5 1.5 21 21" aria-hidden="true" focusable="false"><circle class="a" cx="6.25" cy="8.25" r="1.8"/><circle class="a" cx="6.25" cy="15.75" r="1.8"/><circle class="yf" cx="9.2" cy="12" r="1.05"/><path class="i" d="M7.8 9.2L19.3 15.85M7.8 14.8L19.3 8.15"/><path class="a" d="M8.6 10.65L11.55 12 8.6 13.35"/></svg>`,
  EXTEND:`<svg class="icad-tool-svg icad-optical-critical" viewBox="1.5 1.5 21 21" aria-hidden="true" focusable="false"><path class="i" d="M19.5 4.5V19.5M4.5 15.5H12.5"/><path class="d" d="M12.5 15.5H19.2"/><path class="a" d="M16.3 13.7L19.2 15.5L16.3 17.3"/></svg>`,
  DIVIDE:`<svg class="icad-tool-svg icad-optical-critical" viewBox="1.5 1.5 21 21" aria-hidden="true" focusable="false"><path class="i" d="M4.5 18.5L19.5 5.5"/><path class="y" d="M7.15 17.6L4.65 14.75M11.9 13.5L9.4 10.65M16.65 9.4L14.15 6.55"/></svg>`,
  ROTATE:`<svg class="icad-tool-svg icad-optical-critical" viewBox="1.5 1.5 21 21" aria-hidden="true" focusable="false"><circle class="i" cx="11.5" cy="12.5" r="6"/><path class="a" d="M15.2 6.8A7.3 7.3 0 0 1 19 12.5"/><path class="a" d="M15.1 4.7L15.25 8.25L11.85 7.45"/></svg>`,
  EXPLODE:`<svg class="icad-tool-svg icad-optical-critical" viewBox="1.5 1.5 21 21" aria-hidden="true" focusable="false"><path class="i" d="M5 9V5H9M15 5H19V9M19 15V19H15M9 19H5V15"/><path class="a" d="M12 7.5V10.3M12 13.7V16.5M7.5 12H10.3M13.7 12H16.5"/><circle class="yf" cx="12" cy="12" r=".95"/></svg>`
};
const UI096_SPARSE=new Set(['LINE','XLINE','ARC','SPLINE','ELLIPSEARC','BREAKPOINT','BREAK','BLEND','LEADER']);
const UI096_DENSE=new Set(['TABLE','HATCH','GRADIENT','ARRAY','OSNAPSET','DIMSTYLE']);
const UI096_OSNAP=new Set(['OTRACK','TT','FROM','ENDPOINT','MIDPOINT','INTERSECTION','APPINT','EXTENSION','CENTER','QUADRANT','TANGENT','PERP','PARALLEL','INSERTSNAP','NODE','NEAREST','NON','OSNAPSET']);
function ui096OpticalIcons(){
  const reg=window.__iCAD_ICON_REGISTRY_V1__;
  if(reg?.registerFactoryCommandVariant){for(const [cmd,svg] of Object.entries(UI096_ICON_OVERRIDES)){try{reg.registerFactoryCommandVariant(cmd,svg,`UI096_ICON_OVERRIDES.${cmd}`)}catch(e){}}reg.hydrateSide?.()}
  document.querySelectorAll('.side .tool').forEach(btn=>{
    const cmd=String(btn.dataset.cmd||'').toUpperCase();
    const svg=btn.querySelector('.icad-tool-svg');if(!svg||svg.classList.contains('icad-system-user-asset'))return;
    svg.removeAttribute('data-metric-normalized');svg.dataset.opticalV096='1';
    svg.setAttribute('preserveAspectRatio','xMidYMid meet');
    if(UI096_OSNAP.has(cmd)) svg.setAttribute('viewBox','1.5 1.5 21 21');
    else if(UI096_DENSE.has(cmd)) svg.setAttribute('viewBox','.8 .8 22.4 22.4');
    else if(UI096_SPARSE.has(cmd)) svg.setAttribute('viewBox','2 2 20 20');
    else if(!UI096_ICON_OVERRIDES[cmd]) svg.setAttribute('viewBox','1.5 1.5 21 21');
  });
  document.querySelectorAll('#topbar .icad-overview-icon-button .icad-tool-svg').forEach(svg=>{
    svg.removeAttribute('data-metric-normalized');svg.dataset.opticalV096='1';svg.setAttribute('preserveAspectRatio','xMidYMid meet');
  });
}
const UI098_OSNAP_MAIN=new Set(['OTRACK','TT','FROM','ENDPOINT','MIDPOINT','INTERSECTION','APPINT','EXTENSION','CENTER','QUADRANT','TANGENT','PERP','PARALLEL','INSERTSNAP','NODE','NEAREST','NON','OSNAPSET']);
const UI098_DIM_MAIN=new Set(['DIMLINEAR','DIMALIGNED','LEADER','CENTERMARK','DIMSTYLE']);
function ui098UnionBBox(nodes){
  let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity,ok=false;
  nodes.forEach(n=>{try{const b=n.getBBox();if(!b||(!b.width&&!b.height))return;x1=Math.min(x1,b.x);y1=Math.min(y1,b.y);x2=Math.max(x2,b.x+b.width);y2=Math.max(y2,b.y+b.height);ok=true}catch(e){}});
  return ok?{x:x1,y:y1,width:x2-x1,height:y2-y1}:null;
}
function ui098GridCenterIcons(){
  document.querySelectorAll('.side .tool').forEach(btn=>{
    const cmd=String(btn.dataset.cmd||'').toUpperCase(),svg=btn.querySelector('.icad-tool-svg');if(!svg)return;
    svg.style.removeProperty('--icad-opt-x');svg.style.removeProperty('--icad-opt-y');
    if(!UI098_OSNAP_MAIN.has(cmd)&&!UI098_DIM_MAIN.has(cmd))return;
    const vb=svg.viewBox?.baseVal;if(!vb||!vb.width||!vb.height)return;
    let nodes;
    if(UI098_OSNAP_MAIN.has(cmd)) nodes=[...svg.querySelectorAll('.i,.a,.d')];
    else nodes=[...svg.querySelectorAll('.i,.a,.d,.y,.yf')];
    const b=ui098UnionBBox(nodes);if(!b)return;
    const cx=b.x+b.width/2,cy=b.y+b.height/2,targetX=vb.x+vb.width/2,targetY=vb.y+vb.height/2;
    const rect=svg.getBoundingClientRect(),sx=rect.width/vb.width,sy=rect.height/vb.height;
    let px=Math.round((targetX-cx)*sx),py=Math.round((targetY-cy)*sy);
    px=Math.max(-2,Math.min(2,px));py=Math.max(-2,Math.min(2,py));
    svg.style.setProperty('--icad-opt-x',px+'px');svg.style.setProperty('--icad-opt-y',py+'px');
    svg.dataset.gridCentered='098';svg.dataset.gridDx=String(px);svg.dataset.gridDy=String(py);
  });
}
function ui095ClearCommandVisualState(){
  clearSnapMagnet?.('cancel');modelGripHover=null;if(typeof v313ClearHot==='function')v313ClearHot();
  wrap?.classList.remove('icad-mtext-command-active');pick?.classList.remove('mtext-active');if(pick)pick.style.display='none';
  document.querySelectorAll('.side .tool.active,#topbar button.active').forEach(b=>b.classList.remove('active'));
  const ae=document.activeElement;if(ae&&ae.matches?.('.side .tool,#topbar button'))ae.blur();
}
const ui095CancelBase=cancelActiveCommandToSelect;
cancelActiveCommandToSelect=function(msg='Cancel'){const out=ui095CancelBase(msg);ui095ClearCommandVisualState();return out};
function makeHistoryButton(kind,svg,tip,action){
 const b=document.createElement('button');b.type='button';b.className='icad-top-btn ui20-history-btn icad-overview-icon-button';
 b.dataset.tip=tip;b.setAttribute('aria-label',tip);b.dataset.ui20History=kind;b.innerHTML=svg;
 b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();action()},true);return b
}
function patchHistory(){
 const top=document.getElementById('topbar');if(!top)return;
 let g=top.querySelector('.ui20-history-group');
 const healthy=g&&g.querySelector('[data-ui20-history="UNDO"] svg')&&g.querySelector('[data-ui20-history="REDO"] svg');
 if(!healthy){
   if(g)g.remove();
   const viewport=top.querySelector('.ui11-viewport')?.closest('.icad-top-group');
   const file=top.querySelector('.icad-file-quick');
   const anchor=viewport||file;
   if(!anchor)return;
   g=document.createElement('span');g.className='icad-top-group ui20-history-group';
   g.append(makeHistoryButton('UNDO',UNDO_SVG,'復原 / UNDO',()=>cadUndo()));
   g.append(makeHistoryButton('REDO',REDO_SVG,'重做 / REDO',()=>cadRedo()));
   anchor.after(g);
 }
 const reg=window.__iCAD_ICON_REGISTRY_V1__;
 if(reg?.registerSystemButton){
   try{reg.registerSystemButton({id:'sys:top:UNDO',name:'復原',command:'UNDO',tooltip:'復原 / UNDO',family:'Top Toolbar',toolbar:'Top Toolbar',selector:'[data-ui20-history=\"UNDO\"]',factoryRef:'UI20.UNDO_SVG',factoryIcon:UNDO_SVG})}catch(e){}
   try{reg.registerSystemButton({id:'sys:top:REDO',name:'重做',command:'REDO',tooltip:'重做 / REDO',family:'Top Toolbar',toolbar:'Top Toolbar',selector:'[data-ui20-history=\"REDO\"]',factoryRef:'UI20.REDO_SVG',factoryIcon:REDO_SVG})}catch(e){}
   reg.hydrateTop?.();
 }
 const layer=document.getElementById('TOP_LAYER_MANAGER')?.closest('.icad-top-group');if(layer)layer.classList.add('ui20-properties-start');
}
function patchStatus(){
 const os=document.getElementById('OSNAP'),ot=document.getElementById('OTRACK');if(os)os.setAttribute('aria-label','物件鎖點');if(ot)ot.setAttribute('aria-label','物件追蹤');document.querySelectorAll('.status .toggle,.status .layouttab').forEach(b=>{b.classList.remove('ui20-cjk2','ui20-cjk3','ui20-cjk4');const t=String(b.textContent||'').trim().replace(/[\s▼△▽]+/g,'');const c=[...t].filter(ch=>/[\u3400-\u9fff]/.test(ch)).length;if(c>=2&&c<=4)b.classList.add('ui20-cjk'+c)});
}
function apply(){patchHistory();patchStatus();requestAnimationFrame(()=>{ui096OpticalIcons();requestAnimationFrame(ui098GridCenterIcons)});const h=document.getElementById('history');if(h&&(/UI Polish|Compatibility ready|Auto Drawing Engine|ready ·/.test(h.textContent||'')))h.textContent='指令: Ready.';const hint=document.querySelector('.cmdhint');if(hint)hint.textContent='';}
window.__iCADRegisterTopbarEnsure('ui-v20',apply);
apply();
const title=document.querySelector('.doc-title');if(title)title.textContent='iCAD 3.2 R3';
const badge=document.querySelector('.badge');if(badge)badge.textContent='';
document.title='iCAD 3.2 R3 | UI20 Compatibility';
window.__iCAD_UI_POLISH_V20__={version:UI20,apply,state:()=>({undo:!!document.querySelector('[data-ui20-history="UNDO"]'),redo:!!document.querySelector('[data-ui20-history="REDO"]'),osnapWidth:document.getElementById('OSNAP')?.getBoundingClientRect().width||0,otrackWidth:document.getElementById('OTRACK')?.getBoundingClientRect().width||0,commandFont:getComputedStyle(document.querySelector('.command')).fontSize,sideIcon:getComputedStyle(document.querySelector('.side .tool .icad-tool-svg')).width,menuHeight:document.querySelector('.menubar')?.getBoundingClientRect().height||0,topHeight:document.getElementById('topbar')?.getBoundingClientRect().height||0,rightRail:document.querySelector('.right')?.getBoundingClientRect().width||0,gridCentered:document.querySelectorAll('[data-grid-centered="098"]').length,leftTop:document.querySelector('.left .tool')?.getBoundingClientRect().top||0,rightTop:document.querySelector('.right .tool')?.getBoundingClientRect().top||0})};

})();
