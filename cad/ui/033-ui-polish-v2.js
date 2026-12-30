

(()=>{'use strict';
const UI2='iCAD 3.2 F1 UI Polish v2';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function reorderTop(){
 const top=document.getElementById('topbar');if(!top)return;
 const layer=document.getElementById('TOP_LAYER_SELECT')?.closest('.u1-property-group');
 const color=document.getElementById('TOP_COLOR_SELECT')?.closest('.u1-property-group');
 const lt=document.getElementById('TOP_LTYPE_SELECT')?.closest('.u1-property-group');
 const lw=document.getElementById('TOP_LW_SELECT')?.closest('.u1-property-group');
 const lm=document.getElementById('TOP_LTYPE_MANAGER');
 if(layer&&color&&lt&&lw&&lm){
   let shell=top.querySelector('.ui-ltype-manager-standalone');
   if(!shell){shell=document.createElement('span');shell.className='icad-top-group ui-ltype-manager-standalone'}
   if(lm.parentElement!==shell)shell.appendChild(lm);
   if(layer.nextElementSibling!==shell||shell.nextElementSibling!==color||color.nextElementSibling!==lt||lt.nextElementSibling!==lw){layer.after(shell);shell.after(color);color.after(lt);lt.after(lw)}
 }
 top.querySelectorAll('[data-pass-menu="viewport"],[data-pass-cmd="MA"],[data-pass-menu="zoom"],[data-pass-menu="measure"]').forEach(b=>{b.classList.remove('wide');b.classList.add('medium')});
}
function selectedObjects(){const a=activeEditObjects?.()||objects||[];return [...selected].map(i=>a[i]).filter(Boolean)}
function common(list,key,def=''){if(!list.length)return def;const v=list[0]?.[key];return list.every(o=>String(o?.[key])===String(v))?v:'__MIXED__'}
function geomSummary(o){if(!o)return '';const t=String(o.type||'').toUpperCase();if(t==='LINE')return `(${Number(o.a?.x||0).toFixed(2)}, ${Number(o.a?.y||0).toFixed(2)}) → (${Number(o.b?.x||0).toFixed(2)}, ${Number(o.b?.y||0).toFixed(2)})`;if(t==='CIRCLE')return `中心 (${Number(o.c?.x||o.center?.x||0).toFixed(2)}, ${Number(o.c?.y||o.center?.y||0).toFixed(2)})；R ${Number(o.r||o.radius||0).toFixed(2)}`;if(Array.isArray(o.pts))return `${o.pts.length} 個頂點${o.closed?'；閉合':''}`;return '依圖元類型編輯'}
function ensurePanel(){let p=document.getElementById('icadPropertiesPanel');if(p)return p;p=document.createElement('div');p.id='icadPropertiesPanel';document.body.appendChild(p);return p}
function fillSpec(o){try{return window.__iCAD_F1__?.normalizeFill?.(o?.fillStyle||o?.fillColor||o?.fill||'none')||{type:'none',opacity:1}}catch(e){return {type:'none',opacity:1}}}
function option(v,label,current){return `<option value="${esc(v)}" ${String(current).toUpperCase()===String(v).toUpperCase()?'selected':''}>${esc(label)}</option>`}
function renderProperties(){
 const list=selectedObjects(),p=ensurePanel();if(!list.length){p.style.display='none';log('PROPERTIES: no selection');return}
 const one=list[0],layersList=Object.keys(layers.items||{}),layer=common(list,'layer','0'),color=common(list,'color','BYLAYER'),lt=common(list,'linetype','BYLAYER'),lw=common(list,'lw','BYLAYER');
 const specs=list.map(fillSpec),fillType=specs.every(x=>x.type===specs[0].type)?specs[0].type:'__MIXED__',opacity=specs.every(x=>x.opacity===specs[0].opacity)?Math.round((specs[0].opacity??1)*100):'';
 p.innerHTML=`<div class="pp-head"><span>性質</span><span class="grow"></span><span>${list.length} 個物件</span><button data-close>×</button></div><div class="pp-body">
 <section class="pp-section"><h4>一般</h4><div class="pp-grid">
 <label>物件類型</label><div class="pp-value"><input readonly value="${esc(list.every(o=>o.type===one.type)?String(one.type||'').toUpperCase():'多種類型')}"></div>
 <label>圖層</label><div class="pp-value"><select data-prop="layer">${layer==='__MIXED__'?'<option value="__MIXED__">*多重值*</option>':''}${layersList.map(n=>option(n,n,layer)).join('')}</select></div>
 <label>顏色</label><div class="pp-value"><select data-prop="color">${option('BYLAYER','ByLayer',color)}${option('#FFFFFF','白色',color)}${option('#FF0000','紅色',color)}${option('#FFFF00','黃色',color)}${option('#00FF00','綠色',color)}${option('#00FFFF','青色',color)}${option('#0000FF','藍色',color)}${option('#FF00FF','洋紅',color)}</select></div>
 <label>線型</label><div class="pp-value"><select data-prop="linetype">${['BYLAYER','CONTINUOUS','DASHED','CENTER','DOT','PHANTOM'].map(v=>option(v,v==='BYLAYER'?'ByLayer':v,lt)).join('')}</select></div>
 <label>線寬</label><div class="pp-value"><select data-prop="lw">${['BYLAYER','0.00','0.13','0.18','0.25','0.35','0.50','0.70','1.00'].map(v=>option(v,v==='BYLAYER'?'ByLayer':v+' mm',lw)).join('')}</select></div>
 </div></section>
 <section class="pp-section"><h4>幾何</h4><div class="pp-grid"><label>摘要</label><div class="pp-value"><input readonly value="${esc(list.length===1?geomSummary(one):'多重選取')}"></div><label>閉合</label><div class="pp-value"><input readonly value="${esc(list.every(o=>!!o.closed===!!one.closed)?(one.closed?'是':'否'):'多重值')}"></div></div></section>
 <section class="pp-section"><h4>填滿</h4><div class="pp-grid">
 <label>填滿類型</label><div class="pp-value"><select data-prop="fillType">${fillType==='__MIXED__'?'<option value="__MIXED__">*多重值*</option>':''}${option('none','無',fillType)}${option('solid','實色',fillType)}${option('linear','線性漸層',fillType)}${option('radial','放射漸層',fillType)}${option('pattern','圖案',fillType)}</select></div>
 <label>不透明度</label><div class="pp-value"><input data-prop="opacity" type="number" min="0" max="100" step="1" value="${esc(opacity)}"></div>
 <label>Stable ID</label><div class="pp-value"><input readonly value="${esc(list.length===1?(one.sourceRecipeId||one.stableId||one.id||'—'):'多重選取')}"></div>
 <label>Recipe 來源</label><div class="pp-value"><input readonly value="${esc(list.length===1?(one.sourceDocumentId||one.recipeDocumentId||one.sourceRecipeId?'Recipe entity':'手動圖元'):'多重選取')}"></div>
 </div></section></div><div class="pp-foot"><button data-refresh>重新整理</button><button class="primary" data-close>關閉</button></div>`;
 p.style.display='flex';p.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>p.style.display='none');p.querySelector('[data-refresh]').onclick=renderProperties;
 p.querySelectorAll('[data-prop]').forEach(el=>el.onchange=()=>applyPropertyChange(el.dataset.prop,el.value));
}
function applyPropertyChange(key,val){const arr=activeEditObjects?.()||objects||[],ids=[...selected].filter(i=>arr[i]);if(!ids.length)return false;if(['layer','color','linetype','lw'].includes(key)){const a=window.__iCAD_PROPERTIES_ADAPTER_V01__||window.__iCAD_OBJECT_MANAGEMENT_V01__?.propertiesAdapter,r=a?.apply?.(key==='lw'?'lineweight':key,val);if(!r?.ok){log('PROPERTIES '+key+': '+(r?.error||'canonical adapter unavailable'));renderProperties();return false}renderProperties();log(`PROPERTIES ${key}: ${r.changed} changed`);return true}historyPrepare('Properties '+key);let changed=0;try{for(const i of ids){const o=arr[i];if(!o||isObjectLocked?.(o))continue;if(key==='opacity'){const fs=fillSpec(o);if(fs.type!=='none'){fs.opacity=Math.max(0,Math.min(1,(Number(val)||0)/100));o.fillStyle=fs;o.opacity=fs.opacity;o.posterSolid=fs.opacity>=.999;changed++}}else if(key==='fillType'){if(val==='__MIXED__')continue;if(val==='none'){o.fillStyle={type:'none',opacity:1};o.fill=false;o.gradient=false;o.hatch=false}else if(val==='solid'){const fs=window.__iCAD_F1__.normalizeFill({type:'solid',color:o.fillColor||'#FFFFFF',opacity:o.opacity??1});o.fillStyle=fs;o.fill=true;o.fillColor=fs.color;o.gradient=false;o.hatch=false}else if(val==='linear'||val==='radial'){const old=fillSpec(o),fs=window.__iCAD_F1__.normalizeFill({type:val,angle:old.angle||0,stops:old.stops?.length>=2?old.stops:[{offset:0,color:'#FFFFFF'},{offset:1,color:'#000000'}],opacity:old.opacity??1});o.fillStyle=fs;o.fill=true;o.gradient=true;o.gradientType=val;o.gradientStops=fs.stops;o.hatch=false}else if(val==='pattern'){const fs=window.__iCAD_F1__.normalizeFill({type:'pattern',pattern:'ANSI31',angle:45,scale:1,color:'#FFFFFF',opacity:o.opacity??1});o.fillStyle=fs;o.fill=true;o.hatch=true;o.gradient=false}changed++}}if(changed)historyCommit();else historyRollback()}catch(e){historyRollback();log('PROPERTIES error: '+e.message);return false}draw();updateTopbarProps?.();renderProperties();log(`PROPERTIES ${key}: ${changed} changed`);return changed>0}
__iCADRegisterCommandModule('prevCmd',function(raw){const h=String(raw||'').trim().split(/\s+/)[0].toUpperCase();if(['PROPERTIES','PROP','PR'].includes(h)){renderProperties();return}return __ICAD_CMD_PASS;});
window.__iCADRegisterTopbarEnsure('ui-v2',reorderTop);reorderTop();
const oldTitle=document.querySelector('.doc-title');if(oldTitle)oldTitle.textContent='iCAD 3.2　F1 Professional Fill System｜UI Polish v2';const badge=document.querySelector('.badge');if(badge)badge.textContent='3.2: F1 UI2';document.title='iCAD 3.2 | F1 Professional Fill System | UI Polish v2';
window.__iCAD_UI_POLISH_V2__={version:UI2,reorderTop,openProperties:renderProperties};log(UI2+' ready');
})();

