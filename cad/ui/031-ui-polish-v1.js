
(()=>{
'use strict';
const UI_VERSION='iCAD 3.2 F1 UI Polish v1';
if(!window.__iCADTopbarEnsurePipeline){
 const jobs=new Map();let scheduled=false,running=false;
 const topbar=document.getElementById('topbar');
 const observer=topbar?new MutationObserver(()=>schedule()):null;
 const observe=()=>{if(observer&&topbar?.isConnected)observer.observe(topbar,{childList:true,subtree:true})};
 const run=()=>{
  if(running)return;
  scheduled=false;running=true;
  if(observer)observer.disconnect();
  try{for(const [name,fn] of jobs){try{fn()}catch(err){console.error('[iCAD topbar pipeline] '+name,err)}}}
  finally{running=false;observe()}
 };
 function schedule(){if(scheduled||running)return;scheduled=true;requestAnimationFrame(run)}
 observe();
 window.__iCADTopbarEnsurePipeline={register(name,fn){if(name&&typeof fn==='function')jobs.set(name,fn)},run,schedule,observer,state(){return{scheduled,running,jobs:jobs.size}},get size(){return jobs.size}};
}
window.__iCADRegisterTopbarEnsure=(name,fn)=>window.__iCADTopbarEnsurePipeline.register(name,fn);
window.__iCAD_UI_PIPELINE_V1__=window.__iCADTopbarEnsurePipeline;
const h=s=>String(s??'').replace(/[&<>\"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]));
function polishTop(){
 const top=document.getElementById('topbar');if(!top)return;
 const menuBtns=[...top.querySelectorAll('[data-pass-menu]')];
 const zoom=menuBtns.find(b=>b.dataset.passMenu==='zoom');if(zoom){zoom.textContent='縮放 ▾';zoom.classList.remove('wide');zoom.classList.add('medium')}
 for(const key of ['viewport','measure']){const b=menuBtns.find(x=>x.dataset.passMenu===key);if(b){b.classList.remove('wide');b.classList.add('medium')}}
 const ma=top.querySelector('[data-pass-cmd="MATCHPROP"]');if(ma){ma.classList.remove('wide');ma.classList.add('medium')}
 const c=top.querySelector('#TOP_COLOR_SELECT'),lt=top.querySelector('#TOP_LTYPE_SELECT'),lw=top.querySelector('#TOP_LW_SELECT');[c,lt,lw].forEach(x=>x?.closest('.u1-property-group')?.classList.add('ui-equal-property'));
 const lm=top.querySelector('#TOP_LTYPE_MANAGER');if(lm&&lt){const group=lt.closest('.u1-property-group');if(group&&lm.parentElement!==group){group.insertBefore(lm,group.firstChild)}}
 const ls=top.querySelector('#TOP_LAYER_SELECT');if(ls&&!ls.dataset.uiPolished){ls.dataset.uiPolished='1';ls.addEventListener('mousedown',()=>setTimeout(polishLayerSelect,0));ls.addEventListener('change',()=>{if(ls.value==='__MANAGER__'){openLayerManager();setTimeout(()=>{ls.value=layers.current},0)}});new MutationObserver(()=>polishLayerSelect()).observe(ls,{childList:true})}
 polishLayerSelect();
}
function polishLayerSelect(){
 const s=document.getElementById('TOP_LAYER_SELECT');if(!s||s.dataset.busy==='1'||s.options[0]?.value==='__MANAGER__')return;s.dataset.busy='1';
 const old=s.value,opts=[...s.options].filter(o=>o.value!=='__MANAGER__');s.innerHTML='';
 const m=document.createElement('option');m.value='__MANAGER__';m.textContent='⚙ 圖層性質管理員…';s.appendChild(m);
 for(const o of opts){const name=o.value,l=layers.items?.[name]||{},n=document.createElement('option');n.value=name;n.textContent=`${name===layers.current?'✓':'　'} ${l.visible===false?'○':'●'} ${l.frozen?'❄':'☀'} ${l.locked?'🔒':'🔓'}  ${name}`;s.appendChild(n)}
 if([...s.options].some(o=>o.value===old))s.value=old;else if([...s.options].some(o=>o.value===layers.current))s.value=layers.current;s.dataset.busy='0';
}
function tx(label,fn){historyPrepare(label);try{fn();historyCommit()}catch(e){historyRollback();throw e}draw();updateTopbarProps?.()}
function ensureManager(){let b=document.getElementById('uiLayerManagerBackdrop');if(b)return b;b=document.createElement('div');b.id='uiLayerManagerBackdrop';b.innerHTML='<div id="uiLayerManager"></div>';document.body.appendChild(b);b.addEventListener('mousedown',e=>{if(e.target===b)b.style.display='none'});return b}
function rows(){const counts=layerObjectCounts?.()||{};return Object.keys(layers.items||{}).sort((a,b)=>a==='0'?-1:b==='0'?1:a.localeCompare(b)).map(name=>{const l=layers.items[name]||{};if(l.transparency==null)l.transparency=0;if(l.description==null)l.description='';return `<tr data-layer="${h(name)}" class="${name===layers.current?'current':''}"><td><input type="radio" name="cur" ${name===layers.current?'checked':''}></td><td><input data-f="name" value="${h(name)}" ${name==='0'?'readonly':''}></td><td><input type="checkbox" data-f="visible" ${l.visible!==false?'checked':''}></td><td><input type="checkbox" data-f="frozen" ${l.frozen?'checked':''}></td><td><input type="checkbox" data-f="locked" ${l.locked?'checked':''}></td><td><input type="color" data-f="color" value="${/^#[0-9a-f]{6}$/i.test(l.color||'')?l.color:'#ffffff'}"></td><td><select data-f="linetype">${['CONTINUOUS','DASHED','CENTER','DOT','PHANTOM'].map(t=>`<option ${String(l.linetype||'CONTINUOUS').toUpperCase()===t?'selected':''}>${t}</option>`).join('')}</select></td><td><input type="number" min="0" step="0.05" data-f="lineweight" value="${Number(l.lineweight??.25)}"></td><td><input type="number" min="0" max="90" step="1" data-f="transparency" value="${Number(l.transparency||0)}"></td><td><input type="checkbox" data-f="plottable" ${l.plottable!==false?'checked':''}></td><td><input data-f="description" value="${h(l.description||'')}"></td><td>${counts[name]||0}</td><td><button data-del ${name==='0'?'disabled':''}>×</button></td></tr>`}).join('')}
function openLayerManager(){
 const b=ensureManager(),p=b.firstElementChild;p.innerHTML=`<div class="head"><strong>圖層性質管理員</strong><button data-close>×</button></div><div class="toolbar"><button data-new title="新增圖層">＋</button><button data-set title="設為目前圖層">✓</button><button data-refresh title="重新整理">↻</button><span class="grow"></span><label>搜尋圖層 <input data-filter type="search" placeholder="名稱或描述"></label><button title="圖層設定">⚙</button></div><div class="body"><table><thead><tr><th style="width:42px">狀態</th><th style="width:130px">名稱</th><th style="width:40px">開</th><th style="width:48px">凍結</th><th style="width:48px">鎖定</th><th style="width:58px">顏色</th><th style="width:96px">線型</th><th style="width:68px">線粗</th><th style="width:70px">透明度</th><th style="width:48px">列印</th><th style="width:150px">描述</th><th style="width:48px">物件</th><th style="width:38px"></th></tr></thead><tbody>${rows()}</tbody></table></div><div class="foot"><span>全部：${Object.keys(layers.items||{}).length} 個圖層｜目前圖層：${h(layers.current)}</span><button data-close>關閉</button></div>`;b.style.display='flex';
 p.querySelectorAll('[data-close]').forEach(x=>x.onclick=()=>b.style.display='none');p.querySelector('[data-refresh]').onclick=openLayerManager;
 p.querySelector('[data-new]').onclick=()=>{let i=1,n='LAYER_'+i;while(layers.items[n])n='LAYER_'+(++i);tx('Layer New',()=>{layers.items[n]=v300LayerDefaults({name:n,color:'#ffffff'});layers.items[n].transparency=0;layers.items[n].description='';layers.current=n});openLayerManager()};
 p.querySelector('[data-set]').onclick=()=>{const n=p.querySelector('input[name=cur]:checked')?.closest('tr')?.dataset.layer;if(n){tx('Layer Current',()=>layers.current=n);openLayerManager()}};
 p.querySelector('[data-filter]').oninput=e=>{const q=e.target.value.toLowerCase();p.querySelectorAll('tbody tr').forEach(r=>{const l=layers.items[r.dataset.layer]||{};r.style.display=!q||r.dataset.layer.toLowerCase().includes(q)||String(l.description||'').toLowerCase().includes(q)?'':'none'})};
 p.querySelectorAll('tbody tr').forEach(r=>{const old=r.dataset.layer;r.querySelector('input[name=cur]').onchange=()=>{tx('Layer Current',()=>layers.current=old);openLayerManager()};r.querySelectorAll('[data-f]').forEach(inp=>inp.onchange=()=>{const l=layers.items[old],k=inp.dataset.f;if(!l)return;if(k==='name'){const nu=String(inp.value||'').trim().toUpperCase();if(!nu||nu===old||layers.items[nu]||old==='0')return openLayerManager();tx('Layer Rename',()=>{layers.items[nu]={...l,name:nu};delete layers.items[old];objects.forEach(o=>{if(String(o.layer||'0').toUpperCase()===old)o.layer=nu});if(layers.current===old)layers.current=nu});return openLayerManager()}if(k==='frozen'&&old===layers.current){inp.checked=false;return}tx('Layer '+k,()=>{if(['visible','frozen','locked','plottable'].includes(k))l[k]=inp.checked;else if(k==='color')l.color=inp.value.toUpperCase();else if(k==='linetype')l.linetype=inp.value;else if(k==='lineweight')l.lineweight=Math.max(0,Number(inp.value)||0);else if(k==='transparency')l.transparency=Math.max(0,Math.min(90,Number(inp.value)||0));else if(k==='description')l.description=String(inp.value||'')});openLayerManager()});r.querySelector('[data-del]').onclick=()=>{if(old==='0'||(counts=>counts[old]||0)(layerObjectCounts?.()||{}))return;tx('Layer Delete',()=>{delete layers.items[old];if(layers.current===old)layers.current='0'});openLayerManager()}})
}
window.__iCAD_ALIGNMENT_DXF_PASS__.openLayerManager=openLayerManager;
const erase=()=>eraseActiveSelection('Erase Selection');
v31ContextItems=function(){if(v31GripSession)return[];if(mode!=='SELECT')return[{label:'完成 '+mode,hint:'Enter',action:()=>v31FinishCurrent('right-click')},{label:'取消 '+mode,hint:'Esc',action:()=>cancelActiveCommandToSelect('Cancel')}];if(selected.size)return[{label:'移動',hint:'M',action:()=>setMode('MOVE')},{label:'複製',hint:'CO',action:()=>setMode('COPY')},{label:'旋轉',hint:'RO',action:()=>setMode('ROTATE')},{label:'比例',hint:'SC',action:()=>setMode('SCALE')},{label:'鏡射',hint:'MI',action:()=>setMode('MIRROR')},'-',{label:'性質',hint:'PR',action:()=>cmd('PROPERTIES')},'-',{label:'刪除',hint:'Del',action:erase},{label:'取消選取',action:selectNone}];return[{label:'重複 '+v31LastExecutableCommand,hint:'Enter',action:v31RepeatLast},'-',{label:'平移',hint:'PAN',action:()=>setMode('PAN')},{label:'視窗縮放',hint:'ZW',action:()=>setMode('ZOOMW')},{label:'全部顯示',hint:'ZE',action:zoomExtents},'-',{label:'快速選取',hint:'QSELECT',action:()=>cmd('QSELECT')},{label:'全選',hint:'Ctrl+A',action:selectAllVisible},'-',{label:'復原',hint:'Ctrl+Z',disabled:!undoStack.length,action:cadUndo},{label:'重做',hint:'Ctrl+Y',disabled:!redoStack.length,action:cadRedo}]};
const uiDrawBase=__iCADDrawSnapshot();__iCADRegisterDrawModule('uiDrawBase',function(__nextDraw,...a){const r=__nextDraw(...a);queueMicrotask(polishLayerSelect);return r});window.__iCADRegisterTopbarEnsure('ui-v1',polishTop);polishTop();
const title=document.querySelector('.doc-title');if(title)title.textContent='iCAD 3.2　F1 Professional Fill System｜UI Polish v1';const badge=document.querySelector('.badge');if(badge)badge.textContent='3.2: F1 UI';document.title='iCAD 3.2 | F1 Professional Fill System | UI Polish v1';
window.__iCAD_UI_POLISH_V1__={version:UI_VERSION,openLayerManager,polishTop};log(UI_VERSION+' ready');
})();
