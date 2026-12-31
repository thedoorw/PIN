(function(global){
'use strict';

const $=id=>document.getElementById(id);
const A4={width:595,height:842};
const ANALYZE_VIEWS=['source','runtime','split','overlay'];
const TECHNICAL_VIEWS=[
  {id:'source',renderer:'source',label:'01 Source／Observation'},
  {id:'boundary',renderer:'source',label:'02 Boundary'},
  {id:'primitive',renderer:'shape',label:'03 Primitive'},
  {id:'topology',renderer:'topology',label:'04 Topology'},
  {id:'grammar',renderer:'grammar',label:'05 Grammar'},
  {id:'fill',renderer:'appearance',label:'06 Fill'},
  {id:'runtime',renderer:'recipe',label:'07 Runtime'},
  {id:'qa',renderer:'qa',label:'08 Difference／QA'}
];
const TECH_VIEW_MAP=Object.fromEntries(TECHNICAL_VIEWS.map(view=>[view.id,view]));
const ui={
  workspace:'daily',
  dailyWorkMode:'analyze',
  dailyAnalyzeView:'source',
  dailyMode:'source',
  dailyLeftCollapsed:false,
  dailyRightCollapsed:false,
  dailyZoomMode:'fit',
  dailyZoom:1,
  technicalSelection:[],
  technicalActiveView:null,
  technicalFocus:false,
  technicalViewportMode:'overview',
  technicalLeftOpen:false,
  technicalRightOpen:false,
  technicalInspectorTab:'object',
  technicalZoom:1,
  technicalPanX:0,
  technicalPanY:0
};
let dailyResizeObserver=null;
const state=()=>global.__readerAPI?.getState?.()||null;

function el(tag,attrs={},html=''){
  const node=document.createElement(tag);
  for(const [key,value] of Object.entries(attrs)){
    if(key==='class')node.className=value;
    else if(key==='dataset')Object.assign(node.dataset,value);
    else if(key==='text')node.textContent=value;
    else node.setAttribute(key,value);
  }
  if(html)node.innerHTML=html;
  return node;
}
function esc(value){return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
function summaryRow(key,value){return `<div class="summary-row"><span>${esc(key)}</span><b>${esc(value)}</b></div>`;}
function proxyClick(id){$(id)?.click();}
function mirrorSelect(source,target){
  if(!source||!target)return;
  target.innerHTML=source.innerHTML;
  target.value=source.value;
  if(target.dataset.mirrorSource===source.id)return;
  target.dataset.mirrorSource=source.id;
  target.addEventListener('change',()=>{
    source.value=target.value;
    source.dispatchEvent(new Event('change',{bubbles:true}));
  });
  source.addEventListener('change',()=>{
    target.innerHTML=source.innerHTML;
    target.value=source.value;
  });
}
function firstDefined(...values){return values.find(value=>value!==undefined&&value!==null);}
function list(value){return Array.isArray(value)?value:[];}
function formatNumber(value){return Number.isFinite(Number(value))?String(Number(value)):'—';}
function formatPercent(value){return Number.isFinite(Number(value))?`${(Number(value)*100).toFixed(1)}%`:'—';}
function textIncludes(value,token){return String(value??'').toLowerCase().includes(token);}
function hasOwn(value,key){return !!value&&Object.prototype.hasOwnProperty.call(value,key);}
function getPath(value,path){return String(path||'').split('.').reduce((node,key)=>node==null?undefined:node[key],value);}
function firstArrayPath(value,paths){
  for(const path of paths){
    const candidate=getPath(value,path);
    if(Array.isArray(candidate))return{items:candidate,path};
  }
  return{items:null,path:null};
}
function explicitStatus(...values){
  const value=values.find(item=>typeof item==='string'&&item.trim());
  return value?value.trim().toUpperCase():null;
}
function normalizeEvidenceState(value,fallback='unresolved'){
  const allowed=['measured','corrected','inferred','unresolved','mixed'];
  const text=String(value??'').toLowerCase();
  return allowed.includes(text)?text:fallback;
}

function buildHeader(){
  const header=document.querySelector('.product-header');
  const controls=header?.querySelector('.header-controls');
  if(!controls||$('workspaceToggle'))return;
  const legacy=el('span',{class:'legacy-workspace-buttons'});
  for(const id of ['analysisWorkspaceBtn','reconstructWorkspaceBtn','generateWorkspaceBtn']){
    const button=$(id);
    if(button)legacy.appendChild(button);
  }
  controls.appendChild(legacy);
  const toggle=el('button',{id:'workspaceToggle',class:'workspace-switch',type:'button'},'進入 AI 校正');
  controls.appendChild(toggle);
  toggle.addEventListener('click',toggleWorkspace);
}
function sideToggle(side){
  const isLeft=side==='left';
  const button=el('button',{
    class:`daily-side-toggle daily-${side}-toggle`,
    type:'button',
    'aria-expanded':'true',
    title:`收合${isLeft?'左側工具':'右側參數'}`
  },isLeft?'‹':'›');
  button.addEventListener('click',()=>setDailySidebar(side,!(isLeft?ui.dailyLeftCollapsed:ui.dailyRightCollapsed)));
  return button;
}
function wrapPaperCanvases(root){
  for(const wrap of root?.querySelectorAll('.daily-canvas-wrap,.generate-canvas-wrap')||[]){
    const canvas=wrap.querySelector(':scope > canvas');
    if(!canvas||canvas.parentElement?.classList.contains('daily-paper-sheet'))continue;
    const sheet=el('div',{class:'daily-paper-sheet'});
    wrap.insertBefore(sheet,canvas);
    sheet.appendChild(canvas);
  }
}
function dailyContextPanel(side){
  return el('section',{class:`daily-context-panel daily-${side}-context`},
    `<h3 id="daily${side==='left'?'Left':'Right'}ContextTitle">—</h3>`+
    `<div id="daily${side==='left'?'Left':'Right'}ContextText" class="note">—</div>`+
    (side==='right'?'<div id="dailyRightContextSummary" class="summary-list"></div>':''));
}
function buildDaily(){
  const operation=$('operationWorkspace');
  const reconstruct=$('reconstructWorkspace');
  const generate=$('generateWorkspace');
  if(!operation||!reconstruct||!generate)return null;

  const daily=el('section',{id:'dailyWorkspace',class:'workspace active'});
  const shell=el('div',{class:'daily-shell',id:'dailyShell'});
  const left=el('aside',{class:'daily-left'});
  const center=el('main',{class:'daily-center'});
  const right=el('aside',{class:'daily-right'});
  const leftContent=el('div',{class:'daily-side-content'});
  const rightContent=el('div',{class:'daily-side-content'});
  left.append(sideToggle('left'),leftContent);
  right.append(sideToggle('right'),rightContent);

  const sourceTools=el('div',{class:'daily-source-tools'},
    '<h2>日常工作區</h2>'+
    '<div class="field"><label>內嵌案例</label><select id="dailyBenchmarkSelect"></select></div>'+
    '<div class="toolbar"><button id="dailyLoadBtn">載入圖片</button><button id="dailyAnalyzeBtn" class="primary">執行分析</button><button id="dailyReanalyzeBtn">重新分析</button></div>'+
    '<div id="dailyStatus" class="operation-status">載入圖片或選擇案例後執行分析。</div>');

  const workNav=el('nav',{class:'daily-work-nav',id:'dailyWorkNav'},
    '<button data-work="analyze" class="active">Analyze</button>'+
    '<button data-work="recipe">Recipe Preview</button>'+
    '<button data-work="generate">Generate</button>');
  const analyzeNav=el('nav',{class:'daily-analyze-nav',id:'dailyAnalyzeNav'},
    '<button data-view="source" class="active">Source</button>'+
    '<button data-view="runtime">Runtime</button>'+
    '<button data-view="split">Split</button>'+
    '<button data-view="overlay">Overlay</button>');
  const modeStack=el('div',{class:'daily-mode-stack'});
  modeStack.append(workNav,analyzeNav);
  const zoom=el('div',{class:'daily-zoom-controls'},
    '<button id="dailyFitBtn" class="active" type="button">適合視窗</button>'+
    '<button id="dailyActualBtn" type="button">100%</button>'+
    '<button id="dailyZoomOutBtn" type="button" aria-label="縮小">−</button>'+
    '<button id="dailyZoomInBtn" type="button" aria-label="放大">＋</button>'+
    '<span id="dailyZoomStatus">Fit</span>');
  const centerToolbar=el('div',{class:'daily-center-toolbar'});
  centerToolbar.append(modeStack,zoom);
  const centerBody=el('div',{class:'daily-center-body'});
  center.append(centerToolbar,centerBody);
  leftContent.append(sourceTools);

  const reconControls=reconstruct.querySelector('.reconstruct-controls');
  const reconMain=reconstruct.querySelector('.reconstruct-main');
  const reconInspector=reconstruct.querySelector('.reconstruct-inspector');
  const genControls=generate.querySelector('.generate-controls');
  const genMain=generate.querySelector('.generate-main');
  const genInspector=generate.querySelector('.generate-inspector');

  const leftStandard=el('div',{class:'daily-side-pane active',id:'dailyStandardControls'});
  const leftGenerate=el('div',{class:'daily-side-pane',id:'dailyGenerateControls'});
  const centerStandard=el('div',{class:'daily-pane active',id:'dailyStandardPane'});
  const centerGenerate=el('div',{class:'daily-pane',id:'dailyGeneratePane'});
  const rightStandard=el('div',{class:'daily-side-pane active',id:'dailyStandardInspector'});
  const rightGenerate=el('div',{class:'daily-side-pane',id:'dailyGenerateInspector'});

  leftStandard.appendChild(dailyContextPanel('left'));
  const recipePlaceholder=el('div',{id:'dailyRecipeControls',class:'recipe-preview-status'},
    '<div class="recipe-preview-status-row"><span>Recipe Preview UI</span><b data-status="recipe-preview-ui">PASS</b></div>'+
    '<div class="recipe-preview-status-row"><span>Parametric Recipe Editing</span><b data-status="parametric-editing">NOT COMPLETED</b></div>'+
    '<p>目前只顯示正式 Recipe／Runtime 結果；參數化幾何編輯、控制點、約束、Undo／Redo 與 Local recompute 尚未完成。</p>');
  leftStandard.appendChild(recipePlaceholder);
  if(reconControls){
    reconControls.id='dailyCompareControls';
    leftStandard.appendChild(reconControls);
  }
  if(genControls)leftGenerate.appendChild(genControls);

  if(reconMain){
    reconMain.classList.add('daily-compare-main');
    const stage=reconMain.querySelector('.compare-stage');
    stage?.classList.add('daily-compare-stage');
    for(const wrap of reconMain.querySelectorAll('.compare-canvas-wrap'))wrap.classList.add('daily-canvas-wrap');
    centerStandard.appendChild(reconMain);
  }
  if(genMain)centerGenerate.appendChild(genMain);

  rightStandard.appendChild(dailyContextPanel('right'));
  if(reconInspector)rightStandard.appendChild(reconInspector);
  if(genInspector)rightGenerate.appendChild(genInspector);

  leftContent.append(leftStandard,leftGenerate);
  centerBody.append(centerStandard,centerGenerate);
  rightContent.append(rightStandard,rightGenerate);
  shell.append(left,center,right);
  daily.appendChild(shell);
  operation.parentNode.insertBefore(daily,operation);

  reconstruct.className='workspace-marker';
  generate.className='workspace-marker';
  reconstruct.removeAttribute('style');
  generate.removeAttribute('style');
  wrapPaperCanvases(centerBody);

  $('dailyLoadBtn').addEventListener('click',()=>proxyClick('operationLoadBtn'));
  $('dailyAnalyzeBtn').addEventListener('click',()=>proxyClick('operationAnalyzeBtn'));
  $('dailyReanalyzeBtn').addEventListener('click',()=>proxyClick('operationReanalyzeBtn'));
  mirrorSelect($('professionalBenchmarkSelect'),$('dailyBenchmarkSelect'));
  for(const button of workNav.querySelectorAll('button'))button.addEventListener('click',()=>setDailyWorkMode(button.dataset.work));
  for(const button of analyzeNav.querySelectorAll('button'))button.addEventListener('click',()=>setDailyAnalyzeView(button.dataset.view));
  $('dailyFitBtn').addEventListener('click',()=>setDailyZoom('fit'));
  $('dailyActualBtn').addEventListener('click',()=>setDailyZoom('actual'));
  $('dailyZoomInBtn').addEventListener('click',()=>stepDailyZoom(1));
  $('dailyZoomOutBtn').addEventListener('click',()=>stepDailyZoom(-1));

  if(global.ResizeObserver){
    dailyResizeObserver=new ResizeObserver(()=>scheduleDailyFit());
    dailyResizeObserver.observe(center);
  }
  return daily;
}
function setDailySidebar(side,collapsed){
  const isLeft=side==='left';
  if(isLeft)ui.dailyLeftCollapsed=collapsed;
  else ui.dailyRightCollapsed=collapsed;
  const shell=$('dailyShell');
  shell?.classList.toggle('left-collapsed',ui.dailyLeftCollapsed);
  shell?.classList.toggle('right-collapsed',ui.dailyRightCollapsed);
  const button=shell?.querySelector(`.daily-${side}-toggle`);
  if(button){
    button.textContent=collapsed?(isLeft?'›':'‹'):(isLeft?'‹':'›');
    button.setAttribute('aria-expanded',String(!collapsed));
    button.title=`${collapsed?'展開':'收合'}${isLeft?'左側工具':'右側參數'}`;
  }
  scheduleDailyFit();
}
function currentFitScale(){
  const wrap=document.querySelector('#dailyWorkspace .daily-pane.active .daily-canvas-wrap, #dailyWorkspace .daily-pane.active .generate-canvas-wrap');
  if(!wrap)return 1;
  return Math.max(.1,Math.min((wrap.clientWidth*.92)/A4.width,(wrap.clientHeight*.88)/A4.height));
}
function setDailyZoom(mode){
  if(mode==='fit')ui.dailyZoomMode='fit';
  else{ui.dailyZoomMode='manual';ui.dailyZoom=1;}
  scheduleDailyFit();
}
function stepDailyZoom(direction){
  if(ui.dailyZoomMode==='fit'){
    ui.dailyZoom=currentFitScale();
    ui.dailyZoomMode='manual';
  }
  ui.dailyZoom=Math.min(4,Math.max(.15,ui.dailyZoom*(direction>0?1.15:1/1.15)));
  scheduleDailyFit();
}
function scheduleDailyFit(){requestAnimationFrame(applyDailyFit);}
function applyDailyFit(){
  if(!$('dailyWorkspace')?.classList.contains('active'))return;
  const sheets=[...document.querySelectorAll('#dailyWorkspace .daily-pane.active .daily-paper-sheet')]
    .filter(sheet=>sheet.closest('section')?.classList.contains('visible')||sheet.closest('#dailyGeneratePane'));
  let shownScale=null;
  for(const sheet of sheets){
    const wrap=sheet.parentElement;
    if(!wrap||wrap.clientWidth<10||wrap.clientHeight<10)continue;
    const fit=Math.max(.1,Math.min((wrap.clientWidth*.92)/A4.width,(wrap.clientHeight*.88)/A4.height));
    const scale=ui.dailyZoomMode==='fit'?fit:ui.dailyZoom;
    shownScale=scale;
    sheet.style.width=`${Math.round(A4.width*scale)}px`;
    sheet.style.height=`${Math.round(A4.height*scale)}px`;
    const canvas=sheet.querySelector('canvas');
    if(canvas){
      const canvasWidth=Math.max(1,canvas.width||A4.width);
      const canvasHeight=Math.max(1,canvas.height||A4.height);
      const inner=Math.min((A4.width*scale)/canvasWidth,(A4.height*scale)/canvasHeight);
      canvas.style.width=`${Math.max(1,Math.round(canvasWidth*inner))}px`;
      canvas.style.height=`${Math.max(1,Math.round(canvasHeight*inner))}px`;
    }
  }
  const zoomStatus=$('dailyZoomStatus');
  if(zoomStatus)zoomStatus.textContent=ui.dailyZoomMode==='fit'?`Fit ${Math.round((shownScale||1)*100)}%`:`${Math.round(ui.dailyZoom*100)}%`;
  $('dailyFitBtn')?.classList.toggle('active',ui.dailyZoomMode==='fit');
  $('dailyActualBtn')?.classList.toggle('active',ui.dailyZoomMode==='manual'&&Math.abs(ui.dailyZoom-1)<.001);
}
function setDailyWorkMode(mode){
  if(!['analyze','recipe','generate'].includes(mode))return;
  ui.dailyWorkMode=mode;
  ui.dailyMode=mode==='analyze'?ui.dailyAnalyzeView:mode;
  updateDailyModeUI();
  renderDaily();
}
function setDailyAnalyzeView(view){
  if(!ANALYZE_VIEWS.includes(view))return;
  ui.dailyAnalyzeView=view;
  ui.dailyWorkMode='analyze';
  ui.dailyMode=view;
  updateDailyModeUI();
  renderDaily();
}
function setDailyMode(mode){
  if(mode==='design'||mode==='recipe')setDailyWorkMode('recipe');
  else if(mode==='generate')setDailyWorkMode('generate');
  else if(ANALYZE_VIEWS.includes(mode))setDailyAnalyzeView(mode);
}
function updateDailyModeUI(){
  for(const button of document.querySelectorAll('#dailyWorkNav button'))button.classList.toggle('active',button.dataset.work===ui.dailyWorkMode);
  for(const button of document.querySelectorAll('#dailyAnalyzeNav button'))button.classList.toggle('active',button.dataset.view===ui.dailyAnalyzeView);
  $('dailyAnalyzeNav')?.classList.toggle('inactive',ui.dailyWorkMode!=='analyze');
  const generate=ui.dailyWorkMode==='generate';
  $('dailyStandardControls')?.classList.toggle('active',!generate);
  $('dailyGenerateControls')?.classList.toggle('active',generate);
  $('dailyStandardPane')?.classList.toggle('active',!generate);
  $('dailyGeneratePane')?.classList.toggle('active',generate);
  $('dailyStandardInspector')?.classList.toggle('active',!generate);
  $('dailyGenerateInspector')?.classList.toggle('active',generate);
  $('generateWorkspace')?.classList.remove('active');
  $('reconstructWorkspace')?.classList.remove('active');
  updateDailyContext(state());
}
function updateDailyContext(currentState){
  const mode=ui.dailyMode;
  const contexts={
    source:{leftTitle:'來源與分析',leftText:'載入圖片、選擇案例並建立本次 Analysis State。',rightTitle:'圖片／量測狀態',rightText:'顯示來源尺寸、分析執行與 Observation 摘要。'},
    runtime:{leftTitle:'Runtime 檢視',leftText:'檢查正式 Recipe Runtime，不改寫幾何權威。',rightTitle:'Recipe／Runtime',rightText:'檢查 Recipe objects、Runtime 狀態與失敗物件。'},
    split:{leftTitle:'Source／Runtime 比較',leftText:'兩張圖使用一致 A4 比例與座標檢查差異。',rightTitle:'Difference／QA',rightText:'檢查 Geometry、Topology、Fill 與 Runtime 指標。'},
    overlay:{leftTitle:'Overlay 比較',leftText:'調整疊合、Wipe、Geometry-only 或 Fill-only 顯示。',rightTitle:'Difference／QA',rightText:'檢查來源與 Runtime 疊合後的差異指標。'},
    recipe:{leftTitle:'Recipe Preview',leftText:'目前只提供正式 Recipe／Runtime 預覽；參數化編輯仍未完成。',rightTitle:'Object／Evidence',rightText:'顯示 Recipe object 與追溯資訊；不宣稱 CAD 式編輯。'},
    generate:{leftTitle:'Generate',leftText:'由 Canonical Recipe 衍生 Variant，不回寫 Reconstruction。',rightTitle:'Variant／Export',rightText:'顯示 Variant QA、History 與輸出。'}
  };
  const context=contexts[mode]||contexts.source;
  if($('dailyLeftContextTitle'))$('dailyLeftContextTitle').textContent=context.leftTitle;
  if($('dailyLeftContextText'))$('dailyLeftContextText').textContent=context.leftText;
  if($('dailyRightContextTitle'))$('dailyRightContextTitle').textContent=context.rightTitle;
  if($('dailyRightContextText'))$('dailyRightContextText').textContent=context.rightText;

  const compare=$('dailyCompareControls');
  const recipe=$('dailyRecipeControls');
  const inspector=document.querySelector('#dailyStandardInspector .reconstruct-inspector');
  if(compare)compare.style.display=['runtime','split','overlay'].includes(mode)?'block':'none';
  if(recipe)recipe.style.display=mode==='recipe'?'block':'none';
  if(inspector)inspector.style.display=mode==='source'?'none':'block';

  const summary=$('dailyRightContextSummary');
  if(!summary)return;
  if(!currentState){
    summary.innerHTML=summaryRow('Analysis','NOT TESTED')+summaryRow('Operation effect','VALIDATION REQUIRED');
    return;
  }
  const professional=currentState.professionalAnalysis;
  const compareMetrics=professional?.designAnalysis?.metrics?.compare||{};
  const observation=currentState.observation||currentState.geometryReasoning?.observation||{};
  const fragmentCount=firstDefined(observation.fragments?.length,observation.observedFragments?.length);
  if(mode==='source'){
    summary.innerHTML=summaryRow('Run',currentState.analysisState?.runId||'—')+
      summaryRow('Image',currentState.seg?`${currentState.seg.width}×${currentState.seg.height}`:'—')+
      summaryRow('Fragments',formatNumber(fragmentCount))+
      summaryRow('Status',professional?.status||'VALIDATION REQUIRED');
  }else if(mode==='runtime'||mode==='recipe'){
    summary.innerHTML=summaryRow('Recipe objects',formatNumber(currentState.recipe?.objects?.length))+
      summaryRow('Runtime',currentState.runtimeResult?.status||'NOT TESTED')+
      summaryRow('Runtime failures',formatNumber(currentState.runtimeResult?.failures?.length))+
      summaryRow('Schema',compareMetrics.schemaStatus||'UNAVAILABLE');
  }else{
    summary.innerHTML=summaryRow('Foreground IoU',formatPercent(compareMetrics.foregroundIoU))+
      summaryRow('Geometry IoU',formatPercent(compareMetrics.geometryIoU))+
      summaryRow('Topology mismatch',formatPercent(compareMetrics.topologyMismatch))+
      summaryRow('QA',global.__readerQA?.status||'NOT TESTED');
  }
}
function renderDaily(){
  const currentState=state();
  updateDailyContext(currentState);
  if(ui.dailyWorkMode==='generate'){
    global.RECGenerateWorkspace?.render?.(global.RECGenerateApp?.model||{});
    scheduleDailyFit();
    return;
  }

  const appUI=global.RECProfessionalApp?.getUIState?.()||{
    compare:{alpha:.55,wipe:.5,zoom:1,panX:0,panY:0,isolate:false},
    evidenceFilter:{measured:true,corrected:true,inferred:true,unresolved:true}
  };
  const stage=document.querySelector('.daily-compare-stage');
  const sections=stage?[...stage.querySelectorAll(':scope > section')]:[];
  const left=sections[0];
  const right=sections[1];
  let compareMode='full-runtime';
  let showLeft=false;
  let showRight=false;
  let split=false;

  if(ui.dailyMode==='source'){
    compareMode='side-by-side';showLeft=true;
  }else if(ui.dailyMode==='runtime'||ui.dailyMode==='recipe'){
    showRight=true;
  }else if(ui.dailyMode==='split'){
    compareMode='side-by-side';showLeft=true;showRight=true;split=true;
  }else if(ui.dailyMode==='overlay'){
    compareMode='overlay';showRight=true;
  }

  if(currentState)global.RECReconstructionWorkspaceRenderer?.render?.(currentState,{...appUI.compare,mode:compareMode,evidenceFilter:appUI.evidenceFilter});
  stage?.classList.toggle('is-split',split);
  left?.classList.toggle('visible',showLeft);
  right?.classList.toggle('visible',showRight);

  const title=$('compareModeTitle');
  const titles={source:'Source',runtime:'Runtime Reconstruction',split:'Source／Runtime Split',overlay:'Source／Runtime Overlay',recipe:'Recipe Preview'};
  if(title)title.textContent=titles[ui.dailyMode]||ui.dailyMode;
  const subtitle=title?.parentElement?.querySelector('.muted');
  if(subtitle)subtitle.textContent=ui.dailyMode==='recipe'
    ?'目前顯示正式 Recipe／Runtime 預覽；參數化 Design Workspace 尚未完成。'
    :'Source 與 Runtime 共用同步座標與選取狀態。';

  if(ui.dailyMode==='recipe'){
    const recipe=global.RECGenerateApp?.model?.current?.generative?.recipe;
    if(recipe&&$('compareRightCanvas'))global.RECGenerateWorkspace?.renderRecipe?.($('compareRightCanvas'),recipe,'full');
    if($('compareRightTitle'))$('compareRightTitle').textContent='Recipe Runtime Preview';
  }
  const status=$('status');
  if($('dailyStatus'))$('dailyStatus').textContent=status?.textContent||'載入圖片或選擇案例後執行分析。';
  scheduleDailyFit();
}

function technicalControlPanel(){
  return el('section',{class:'technical-drawer-section'},
    '<h3>Analysis Run／Viewport</h3>'+
    '<div class="field"><label>Analysis Run</label><select id="technicalRunSelect"><option value="">目前執行結果</option></select></div>'+
    '<label class="toggle-row technical-sync-row"><input id="technicalSyncViewport" type="checkbox"> 雙格比較同步 Zoom／Pan</label>'+
    '<div class="field"><label>Zoom <b id="technicalZoomValue">100%</b></label><input id="technicalZoom" type="range" min="50" max="300" value="100"></div>'+
    '<div class="field"><label>Pan X</label><input id="technicalPanX" type="range" min="-160" max="160" value="0"></div>'+
    '<div class="field"><label>Pan Y</label><input id="technicalPanY" type="range" min="-160" max="160" value="0"></div>'+
    '<div class="toolbar"><button id="technicalViewportReset" type="button">重設視窗</button><button id="technicalDrawerContact" type="button">輸出 Contact Sheet</button></div>');
}
function technicalCard(view){
  const card=el('article',{class:'technical-card',dataset:{view:view.id}},
    '<header>'+
      `<div class="technical-card-title"><b>${view.label}</b><span data-role="status">NOT TESTED</span></div>`+
      '<div class="technical-card-actions"><button type="button" data-action="focus" title="單格放大">放大</button><button type="button" data-action="compare" title="加入雙格比較">比較</button></div>'+
    '</header>'+
    '<div class="technical-card-quality" data-role="quality"><div class="technical-quality-line"><span>Status</span><b>NOT TESTED</b></div><div class="technical-quality-warning">VALIDATION REQUIRED</div></div>'+
    `<div class="technical-canvas-wrap"><canvas id="technicalCanvas-${view.id}"></canvas></div>`);
  card.addEventListener('click',event=>{
    if(event.target.closest('button'))return;
    selectTechnical(view.id,event);
  });
  card.addEventListener('dblclick',event=>{
    if(event.target.closest('button'))return;
    event.preventDefault();
    focusTechnical(view.id);
  });
  card.querySelector('[data-action="focus"]').addEventListener('click',event=>{event.stopPropagation();focusTechnical(view.id);});
  card.querySelector('[data-action="compare"]').addEventListener('click',event=>{event.stopPropagation();compareTechnical(view.id);});
  return card;
}
function buildTechnical(){
  const operation=$('operationWorkspace');
  const shell=operation?.querySelector('.professional-shell');
  const sidebar=shell?.querySelector('.professional-sidebar');
  const main=shell?.querySelector('.professional-main');
  const inspector=shell?.querySelector('.professional-inspector');
  if(!shell||!sidebar||!main||!inspector)return;

  const bar=el('div',{class:'technical-commandbar'},
    '<button id="technicalLeftDrawerBtn" class="drawer-command" type="button">分析控制</button>'+
    '<select id="technicalBenchmarkSelect"></select>'+
    '<button id="technicalLoadBtn">載入圖片</button>'+
    '<button id="technicalAnalyzeBtn" class="primary">執行分析</button>'+
    '<button id="technicalReanalyzeBtn">重新分析</button>'+
    '<button id="technicalGridReset">八視圖總覽</button>'+
    '<button id="technicalExportContact">輸出檢驗板</button>'+
    '<button id="technicalRightDrawerBtn" class="drawer-command" type="button">Object／QA</button>'+
    '<span id="technicalSelectionHint" class="technical-selection-hint">放大＝單格；比較＝選兩格</span>'+
    '<span id="technicalGridStatus" class="status-pill">NOT TESTED</span>');

  const grid=el('section',{class:'technical-grid',id:'technicalViewGrid'});
  for(const view of TECHNICAL_VIEWS)grid.appendChild(technicalCard(view));

  const backdrop=el('div',{class:'technical-drawer-backdrop',id:'technicalDrawerBackdrop'});
  const leftDrawer=el('aside',{class:'technical-drawer technical-left-drawer',id:'technicalLeftDrawer','aria-hidden':'true'});
  const rightDrawer=el('aside',{class:'technical-drawer technical-right-drawer',id:'technicalRightDrawer','aria-hidden':'true'});
  leftDrawer.innerHTML='<header><div><b>分析控制</b><span>Source／Run／Evidence／Viewport</span></div><button id="technicalLeftClose" type="button" aria-label="關閉">×</button></header><div class="technical-drawer-body"></div>';
  const leftBody=leftDrawer.querySelector('.technical-drawer-body');
  leftBody.append(technicalControlPanel(),sidebar);
  rightDrawer.innerHTML='<header><div><b>Object／Evidence／QA Inspector</b><span>只在單格或雙格檢查時按需展開</span></div><button id="technicalRightClose" type="button" aria-label="關閉">×</button></header><div class="technical-inspector-options"><label><input id="technicalAutoInspector" type="checkbox"> 單格／雙格選取物件時自動展開</label></div><nav class="technical-inspector-tabs"><button data-tab="object" class="active">Object</button><button data-tab="evidence">Evidence／Decision</button><button data-tab="qa">QA</button></nav><div class="technical-drawer-body technical-inspector-body"><section id="technicalInspector-object" class="technical-inspector-pane active"></section><section id="technicalInspector-evidence" class="technical-inspector-pane"><div id="technicalEvidenceSummary" class="summary-list"></div><div id="technicalDecisionSummary" class="technical-tree"></div></section><section id="technicalInspector-qa" class="technical-inspector-pane"><div id="technicalQASummary" class="summary-list"></div></section></div>';
  rightDrawer.querySelector('#technicalInspector-object').appendChild(inspector);

  main.classList.add('technical-compat');
  shell.prepend(bar);
  shell.insertBefore(grid,main);
  shell.append(backdrop,leftDrawer,rightDrawer);
  operation.classList.remove('active');

  $('technicalLoadBtn').addEventListener('click',()=>proxyClick('operationLoadBtn'));
  $('technicalAnalyzeBtn').addEventListener('click',()=>proxyClick('operationAnalyzeBtn'));
  $('technicalReanalyzeBtn').addEventListener('click',()=>proxyClick('operationReanalyzeBtn'));
  $('technicalGridReset').addEventListener('click',resetTechnicalGrid);
  $('technicalExportContact').addEventListener('click',exportContactSheet);
  $('technicalDrawerContact').addEventListener('click',exportContactSheet);
  $('technicalLeftDrawerBtn').addEventListener('click',()=>setTechnicalDrawer('left',!ui.technicalLeftOpen));
  $('technicalRightDrawerBtn').addEventListener('click',()=>setTechnicalDrawer('right',!ui.technicalRightOpen));
  $('technicalLeftClose').addEventListener('click',()=>setTechnicalDrawer('left',false));
  $('technicalRightClose').addEventListener('click',()=>setTechnicalDrawer('right',false));
  backdrop.addEventListener('click',closeTechnicalDrawers);
  for(const button of rightDrawer.querySelectorAll('.technical-inspector-tabs button'))button.addEventListener('click',()=>setInspectorTab(button.dataset.tab));

  const zoom=$('technicalZoom');
  const panX=$('technicalPanX');
  const panY=$('technicalPanY');
  zoom.addEventListener('input',()=>{ui.technicalZoom=Number(zoom.value)/100;applyTechnicalViewport();});
  panX.addEventListener('input',()=>{ui.technicalPanX=Number(panX.value);applyTechnicalViewport();});
  panY.addEventListener('input',()=>{ui.technicalPanY=Number(panY.value);applyTechnicalViewport();});
  $('technicalSyncViewport').addEventListener('change',applyTechnicalViewport);
  $('technicalViewportReset').addEventListener('click',resetTechnicalViewport);
  mirrorSelect($('professionalBenchmarkSelect'),$('technicalBenchmarkSelect'));
  applyTechnicalSelection();
}
function setTechnicalDrawer(side,open){
  if(side==='left')ui.technicalLeftOpen=open;
  else ui.technicalRightOpen=open;
  const drawer=$(side==='left'?'technicalLeftDrawer':'technicalRightDrawer');
  drawer?.classList.toggle('open',open);
  drawer?.setAttribute('aria-hidden',String(!open));
  $(side==='left'?'technicalLeftDrawerBtn':'technicalRightDrawerBtn')?.classList.toggle('active',open);
  $('technicalDrawerBackdrop')?.classList.toggle('open',ui.technicalLeftOpen||ui.technicalRightOpen);
}
function closeTechnicalDrawers(){setTechnicalDrawer('left',false);setTechnicalDrawer('right',false);}
function setInspectorTab(tab){
  ui.technicalInspectorTab=tab;
  for(const button of document.querySelectorAll('.technical-inspector-tabs button'))button.classList.toggle('active',button.dataset.tab===tab);
  for(const pane of document.querySelectorAll('.technical-inspector-pane'))pane.classList.toggle('active',pane.id===`technicalInspector-${tab}`);
}
function sourcePixelIsolationRecord(currentState){
  const analysis=currentState?.analysisState;
  const runId=analysis?.runId||null;
  const runtime=analysis?.runtime;
  if(!analysis)return{value:'UNAVAILABLE',status:'UNAVAILABLE',sourcePath:'analysisState.runtime',analysisRunId:null,evidenceState:'unresolved'};
  if(!runtime||explicitStatus(runtime.status)==='UNAVAILABLE')return{value:'UNAVAILABLE',status:'UNAVAILABLE',sourcePath:'analysisState.runtime',analysisRunId:runId,evidenceState:'unresolved'};
  const candidates=[];
  if(hasOwn(runtime,'sourcePixelsUsed')&&typeof runtime.sourcePixelsUsed==='boolean')candidates.push({value:runtime.sourcePixelsUsed?'SOURCE PIXELS USED':'ISOLATED',status:runtime.sourcePixelsUsed?'FAIL':'PASS',sourcePath:'analysisState.runtime.sourcePixelsUsed'});
  if(hasOwn(runtime,'sourcePixelLeakDetected')&&typeof runtime.sourcePixelLeakDetected==='boolean')candidates.push({value:runtime.sourcePixelLeakDetected?'LEAK DETECTED':'NO LEAK DETECTED',status:runtime.sourcePixelLeakDetected?'FAIL':'PASS',sourcePath:'analysisState.runtime.sourcePixelLeakDetected'});
  if(hasOwn(runtime,'sourcePixelIsolationPassed')&&typeof runtime.sourcePixelIsolationPassed==='boolean')candidates.push({value:runtime.sourcePixelIsolationPassed?'ISOLATED':'ISOLATION FAILED',status:runtime.sourcePixelIsolationPassed?'PASS':'FAIL',sourcePath:'analysisState.runtime.sourcePixelIsolationPassed'});
  if(!candidates.length)return{value:'NOT TESTED',status:'NOT TESTED',sourcePath:'analysisState.runtime',analysisRunId:runId,evidenceState:'unresolved'};
  const statuses=[...new Set(candidates.map(item=>item.status))];
  if(statuses.length>1)return{value:'CONFLICT',status:'VALIDATION REQUIRED',sourcePath:candidates.map(item=>item.sourcePath).join(' + '),analysisRunId:runId,evidenceState:'unresolved'};
  return{...candidates[0],analysisRunId:runId,evidenceState:'measured'};
}
function updateTechnicalInspector(currentState){
  const analysis=currentState?.analysisState;
  const professional=currentState?.professionalAnalysis;
  const qa=global.__readerQA||{};
  const selected=currentState?.selectedModelId||analysis?.review?.selectedObjectId||'—';
  const run=analysis?.runId||'—';
  const runSelect=$('technicalRunSelect');
  if(runSelect){runSelect.innerHTML=`<option value="${esc(run)}">${esc(run)}</option>`;runSelect.value=run;}
  const evidence=$('technicalEvidenceSummary');
  if(evidence)evidence.innerHTML=summaryRow('Analysis Run',run)+summaryRow('Selected Object',selected)+summaryRow('Decision revision',analysis?.review?.decisionRevision??0)+summaryRow('Decision hash',analysis?.review?.decisionHash||'—')+summaryRow('Recipe hash',analysis?.review?.recipeHash||'—')+summaryRow('Corrected evidence',analysis?.review?.correctedEvidence?.length??0);
  const trace=$('technicalDecisionSummary');
  const record=selected!=='—'?analysis?.traceIndex?.[selected]||professional?.traceIndex?.[selected]:null;
  if(trace)trace.innerHTML=record
    ?Object.entries(record).map(([key,value])=>`<details><summary>${esc(key)}</summary><div>${esc(Array.isArray(value)?value.map(item=>item?.id||item).join(', '):value?.id||value)}</div></details>`).join('')
    :'<div class="note">選取 Recipe Object 後顯示 Evidence／Decision trace。</div>';
  const isolation=sourcePixelIsolationRecord(currentState);
  const qaSummary=$('technicalQASummary');
  if(qaSummary)qaSummary.innerHTML=summaryRow('QA',qa.status||'NOT TESTED')+summaryRow('Schema',analysis?.designAnalysis?.metrics?.compare?.schemaStatus||'UNAVAILABLE')+summaryRow('Runtime',analysis?.runtime?.status||'NOT TESTED')+summaryRow('Runtime failures',Array.isArray(analysis?.runtime?.failures)?analysis.runtime.failures.length:'NO DATA')+summaryRow('Determinism',analysis?.designAnalysis?.metrics?.compare?.deterministicReplay||'UNAVAILABLE')+summaryRow('Source pixel isolation',isolation.status);
}
function copyCanvas(source,target){
  if(!source||!target||!source.width||!source.height)return false;
  target.width=source.width;
  target.height=source.height;
  const context=target.getContext('2d');
  context.clearRect(0,0,target.width,target.height);
  context.drawImage(source,0,0);
  return true;
}
const TECHNICAL_ANALYSIS_BINDINGS={
  source:{path:'analysisState.observation',timestamp:'observation',defaultEvidence:'measured'},
  boundary:{path:'analysisState.boundary',timestamp:'boundary',defaultEvidence:'measured'},
  primitive:{path:'analysisState.geometryReasoning.primitive',timestamp:'decisions',defaultEvidence:'mixed'},
  topology:{path:'analysisState.topology.models',timestamp:'topology',defaultEvidence:'measured'},
  grammar:{path:'analysisState.grammar.posterlad',timestamp:'grammar',defaultEvidence:'mixed'},
  fill:{path:'analysisState.fill',timestamp:'fill',defaultEvidence:'mixed'},
  runtime:{path:'analysisState.runtime',timestamp:'runtime',defaultEvidence:'measured'},
  qa:{path:'analysisState.difference',timestamp:'professionalAnalysis',defaultEvidence:'measured'}
};
function embeddedRunIds(value){
  if(!value||typeof value!=='object')return[];
  return [...new Set([value.analysisRunId,value.runId,value.provenance?.analysisRunId,value.metadata?.analysisRunId].filter(item=>typeof item==='string'&&item))];
}
function analysisBinding(currentState,viewId){
  if(!currentState)return{module:null,status:'NOT TESTED',sourcePath:TECHNICAL_ANALYSIS_BINDINGS[viewId]?.path||'analysisState',analysisRunId:null,evidenceState:'unresolved',warningState:'NOT_TESTED'};
  const config=TECHNICAL_ANALYSIS_BINDINGS[viewId];
  const analysis=currentState.analysisState;
  if(!analysis)return{module:null,status:'UNAVAILABLE',sourcePath:config.path,analysisRunId:null,evidenceState:'unresolved',warningState:'UNAVAILABLE'};
  const runId=analysis.runId||null;
  const module=getPath(currentState,config.path);
  if(module==null)return{module:null,status:'UNAVAILABLE',sourcePath:config.path,analysisRunId:runId,evidenceState:'unresolved',warningState:'UNAVAILABLE'};
  const foreignRuns=embeddedRunIds(module).filter(id=>runId&&id!==runId);
  if(foreignRuns.length)return{module,status:'RUN MISMATCH',sourcePath:config.path,analysisRunId:runId,evidenceState:'unresolved',warningState:'RUN_MISMATCH',foreignRuns};
  if(!runId)return{module,status:'VALIDATION REQUIRED',sourcePath:config.path,analysisRunId:null,evidenceState:'unresolved',warningState:'VALIDATION_REQUIRED'};
  const moduleStatus=explicitStatus(module.status,module.validation?.status,module.summary?.status);
  const executed=Boolean(analysis.timestamps?.[config.timestamp]);
  const status=moduleStatus||(executed?'VALIDATION REQUIRED':'NOT TESTED');
  return{module,status,sourcePath:config.path,analysisRunId:runId,evidenceState:normalizeEvidenceState(module.evidenceState,config.defaultEvidence),warningState:null};
}
function metricRecord(label,value,binding,sourceSuffix='',status=null,evidenceState=null){
  const available=value!==undefined&&value!==null&&value!=='';
  return{
    label,
    value:available?String(value):'NO DATA',
    status:status||(available?'AVAILABLE':'NO DATA'),
    sourcePath:`${binding.sourcePath}${sourceSuffix||''}`,
    analysisRunId:binding.analysisRunId,
    evidenceState:normalizeEvidenceState(evidenceState,binding.evidenceState)
  };
}
function metricRecordAt(label,value,binding,sourcePath,status=null,evidenceState=null){
  const available=value!==undefined&&value!==null&&value!=='';
  return{
    label,
    value:available?String(value):'NO DATA',
    status:status||(available?'AVAILABLE':'NO DATA'),
    sourcePath,
    analysisRunId:binding.analysisRunId,
    evidenceState:normalizeEvidenceState(evidenceState,binding.evidenceState)
  };
}
function warningRecord(binding,{message=null,dataAvailable=false,noIssue=false}={}){
  if(binding.status==='RUN MISMATCH')return{state:'RUN_MISMATCH',message:'RUN MISMATCH'};
  if(binding.status==='UNAVAILABLE')return{state:'UNAVAILABLE',message:'UNAVAILABLE'};
  if(binding.status==='NOT TESTED')return{state:'NOT_TESTED',message:'Validation not executed'};
  if(binding.status==='FAIL'||binding.status==='PARTIAL'||binding.status==='REVIEW')return{state:binding.status,message:message||binding.status};
  if(message)return{state:'WARNING',message};
  if(binding.status==='VALIDATION REQUIRED')return{state:'VALIDATION_REQUIRED',message:'Validation not executed'};
  if(!dataAvailable)return{state:'NO_DATA',message:'No warning data'};
  if(noIssue&&binding.status==='PASS')return{state:'NONE',message:'No warning detected'};
  return{state:'NO_DATA',message:'No warning data'};
}
function technicalMetrics(currentState,viewId){
  const binding=analysisBinding(currentState,viewId);
  if(!binding.module){
    return{status:binding.status,records:[metricRecord('Module',binding.status,binding,'',binding.status)],warning:warningRecord(binding),binding};
  }
  if(binding.status==='RUN MISMATCH'||!binding.analysisRunId){
    return{status:binding.status,records:[metricRecord('Analysis Run',binding.analysisRunId||'NO DATA',binding,'',binding.status)],warning:warningRecord(binding),binding};
  }
  const module=binding.module;
  let records=[];
  let warningMessage=null;
  let warningDataAvailable=false;
  let noIssue=false;

  if(viewId==='source'){
    const fragments=firstArrayPath(module,['fragments','observedFragments']);
    const endpoints=firstArrayPath(module,['endpoints','observedEndpoints']);
    const uncertainty=module.measurementUncertainty===undefined?undefined:'recorded';
    records=[
      metricRecord('Fragments',fragments.items?.length,binding,fragments.path?`.${fragments.path}`:''),
      metricRecord('Endpoints',endpoints.items?.length,binding,endpoints.path?`.${endpoints.path}`:''),
      metricRecord('Uncertainty',uncertainty,binding,'.measurementUncertainty')
    ];
    const warnings=firstArrayPath(module,['warnings','validation.warnings']);
    const errors=firstArrayPath(module,['errors','validation.errors']);
    warningDataAvailable=!!warnings.items||!!errors.items;
    const count=(warnings.items?.length||0)+(errors.items?.length||0);
    if(count>0)warningMessage=`Observation warnings ${count}`;
    noIssue=warningDataAvailable&&count===0;
  }else if(viewId==='boundary'){
    const summary=module.summary||{};
    records=[
      metricRecord('Contours',firstDefined(summary.contourCount,summary.boundaryContourCount),binding,'.summary.contourCount'),
      metricRecord('Closed／Open',summary.closedContourCount!==undefined||summary.openContourCount!==undefined?`${summary.closedContourCount??'NO DATA'}／${summary.openContourCount??'NO DATA'}`:undefined,binding,'.summary'),
      metricRecord('Holes',firstDefined(summary.holeContourCount,summary.holeCount),binding,'.summary.holeCount')
    ];
    const unresolved=firstArrayPath(module,['unresolved','decisions.unresolved','repair.unresolved']);
    const errors=firstArrayPath(module,['validation.errors','repair.errors']);
    warningDataAvailable=!!unresolved.items||!!errors.items;
    const count=(unresolved.items?.length||0)+(errors.items?.length||0);
    if(count>0)warningMessage=`Boundary unresolved／errors ${count}`;
    noIssue=warningDataAvailable&&count===0;
  }else if(viewId==='primitive'){
    const decisions=firstArrayPath(module,['decisions','decisionSet','hypotheses']);
    const selected=decisions.items?.filter(item=>item.decisionState==='selected'||item.status==='selected').length;
    const rejected=decisions.items?.filter(item=>item.decisionState==='rejected'||item.status==='rejected').length;
    const polygonFallback=decisions.items?.filter(item=>{const type=item.family||item.type||item.geometryType||item.parameters?.type;return(item.decisionState==='selected'||item.status==='selected')&&(textIncludes(type,'polygon')||textIncludes(type,'fallback'));}).length;
    records=[
      metricRecord('Selected',selected,binding,decisions.path?`.${decisions.path}`:''),
      metricRecord('Rejected',rejected,binding,decisions.path?`.${decisions.path}`:''),
      metricRecord('Polygon fallback',polygonFallback,binding,decisions.path?`.${decisions.path}`:'')
    ];
    warningDataAvailable=!!decisions.items;
    if(Number(polygonFallback)>0)warningMessage=`Polygon fallback ${polygonFallback}`;
    noIssue=warningDataAvailable&&Number(polygonFallback)===0;
  }else if(viewId==='topology'){
    const relations=firstArrayPath(module,['relations','edges']);
    const errors=firstArrayPath(module,['summary.invariantFailures','validation.errors','errors']);
    const holes=relations.items?.filter(item=>textIncludes(item.family||item.type,'hole')).length;
    records=[
      metricRecord('Relations',relations.items?.length,binding,relations.path?`.${relations.path}`:''),
      metricRecord('Hole relations',holes,binding,relations.path?`.${relations.path}`:''),
      metricRecord('Invariant failures',errors.items?.length,binding,errors.path?`.${errors.path}`:'')
    ];
    warningDataAvailable=!!errors.items;
    if((errors.items?.length||0)>0)warningMessage=`Invariant failures ${errors.items.length}`;
    noIssue=warningDataAvailable&&errors.items.length===0;
  }else if(viewId==='grammar'){
    const programs=firstArrayPath(module,['grammars','programs','systems']);
    const expanded=programs.items?.reduce((total,item)=>total+(Array.isArray(item.sourceIds)?item.sourceIds.length:Array.isArray(item.members)?item.members.length:0),0);
    const residual=programs.items?.filter(item=>Number(item.residual)>0||item.decisionState==='unresolved'||item.status==='unresolved').length;
    records=[
      metricRecord('Programs',programs.items?.length,binding,programs.path?`.${programs.path}`:''),
      metricRecord('Expanded instances',expanded,binding,programs.path?`.${programs.path}`:''),
      metricRecord('Residual／unresolved',residual,binding,programs.path?`.${programs.path}`:'')
    ];
    warningDataAvailable=!!programs.items;
    if(Number(residual)>0)warningMessage=`Residual／unresolved ${residual}`;
    noIssue=warningDataAvailable&&Number(residual)===0;
  }else if(viewId==='fill'){
    const items=firstArrayPath(module,['items','objects','records']);
    const gradients=items.items?.filter(item=>textIncludes(item.type||item.family||item.parameters?.type,'gradient')||item.style?.gradient).length;
    const unresolved=items.items?.filter(item=>item.evidenceState==='unresolved'||item.status==='unresolved').length;
    records=[
      metricRecord('Fill records',items.items?.length,binding,items.path?`.${items.path}`:''),
      metricRecord('Gradients',gradients,binding,items.path?`.${items.path}`:''),
      metricRecord('Unresolved',unresolved,binding,items.path?`.${items.path}`:'')
    ];
    warningDataAvailable=!!items.items;
    if(Number(unresolved)>0)warningMessage=`Unresolved ${unresolved}`;
    noIssue=warningDataAvailable&&Number(unresolved)===0;
  }else if(viewId==='runtime'){
    const analysis=currentState.analysisState;
    const failures=Array.isArray(module.failures)?module.failures:null;
    const isolation=sourcePixelIsolationRecord(currentState);
    records=[
      metricRecordAt('Recipe objects',analysis.recipe?.objectCount,binding,'analysisState.recipe.objectCount',analysis.recipe?'AVAILABLE':'NO DATA','measured'),
      metricRecord('Runtime failures',failures?.length,binding,'.failures',failures?'AVAILABLE':'NO DATA','measured'),
      metricRecordAt('Source isolation',isolation.status,binding,isolation.sourcePath,isolation.status,isolation.evidenceState)
    ];
    warningDataAvailable=!!failures&&['PASS','FAIL'].includes(isolation.status);
    if((failures?.length||0)>0)warningMessage=`Runtime failures ${failures.length}`;
    else if(isolation.status==='FAIL')warningMessage='Source pixel isolation FAIL';
    else if(isolation.status==='NOT TESTED')warningMessage='Source pixel isolation NOT TESTED';
    else if(isolation.status==='UNAVAILABLE')warningMessage='Source pixel isolation UNAVAILABLE';
    noIssue=warningDataAvailable&&failures.length===0&&isolation.status==='PASS';
  }else{
    const geometry=module.geometry||{};
    const topology=module.topology||{};
    records=[
      metricRecord('Geometry IoU',geometry.foregroundIoU===undefined?undefined:formatPercent(geometry.foregroundIoU),binding,'.geometry.foregroundIoU'),
      metricRecord('Boundary difference',geometry.boundaryDifference===undefined?undefined:formatPercent(geometry.boundaryDifference),binding,'.geometry.boundaryDifference'),
      metricRecord('Topology mismatch',topology.holeMismatch===undefined?undefined:formatPercent(topology.holeMismatch),binding,'.topology.holeMismatch')
    ];
    const errors=firstArrayPath(module,['errors','validation.errors','warnings']);
    warningDataAvailable=!!errors.items;
    if((errors.items?.length||0)>0)warningMessage=`QA warnings／errors ${errors.items.length}`;
    noIssue=warningDataAvailable&&errors.items.length===0;
  }
  const warning=warningRecord(binding,{message:warningMessage,dataAvailable:warningDataAvailable,noIssue});
  return{status:binding.status,records,warning,binding};
}
function qualityHTML(metrics){
  const lines=metrics.records.map(record=>{
    const title=`status=${record.status} | source=${record.sourcePath} | run=${record.analysisRunId||'NO DATA'} | evidence=${record.evidenceState}`;
    return `<div class="technical-quality-line" title="${esc(title)}" data-source-path="${esc(record.sourcePath)}" data-analysis-run-id="${esc(record.analysisRunId||'')}" data-metric-status="${esc(record.status)}" data-evidence-state="${esc(record.evidenceState)}"><span>${esc(record.label)}</span><b>${esc(record.value)}</b></div>`;
  }).join('');
  const warningClass=metrics.warning.state==='NONE'?'ok':(['NO_DATA','NOT_TESTED','UNAVAILABLE','VALIDATION_REQUIRED'].includes(metrics.warning.state)?'neutral':'');
  const warning=`<div class="technical-quality-warning ${warningClass}" data-warning-state="${esc(metrics.warning.state)}">${metrics.warning.state==='NONE'?'':metrics.warning.state==='WARNING'?'⚠ ':''}${esc(metrics.warning.message)}</div>`;
  const meta=`<div class="technical-quality-meta" title="${esc(metrics.binding.sourcePath)}">Run ${esc(metrics.binding.analysisRunId||'NO DATA')} · ${esc(metrics.binding.sourcePath)} · ${esc(metrics.binding.evidenceState)}</div>`;
  return lines+warning+meta;
}
function boundarySummary(currentState){
  return currentState?.analysisState?.boundary?.summary||{};
}
function viewStatus(currentState,viewId){return analysisBinding(currentState,viewId).status;}
function renderTechnicalView(currentState,view,canvas,appUI){
  if(view.id==='boundary'&&copyCanvas($('rawContourCanvas'),canvas)){
    const summary=boundarySummary(currentState);
    const count=firstDefined(summary.contourCount,summary.boundaryContourCount,currentState.boundaryRecipe?.components?.length,0);
    return{status:viewStatus(currentState,'boundary'),count};
  }
  return global.RECAnalysisWorkspaceRenderer?.renderView?.(currentState,canvas,{view:view.renderer,engineering:appUI.engineering,evidenceFilter:appUI.evidenceFilter})||{status:'UNAVAILABLE',count:0};
}
function renderTechnical(){
  const currentState=state();
  const status=$('technicalGridStatus');
  if(!currentState){
    for(const view of TECHNICAL_VIEWS){
      const card=document.querySelector(`.technical-card[data-view="${view.id}"]`);
      const metrics=technicalMetrics(null,view.id);
      const statusNode=card?.querySelector('[data-role="status"]');
      const quality=card?.querySelector('[data-role="quality"]');
      if(statusNode)statusNode.textContent=metrics.status;
      if(quality)quality.innerHTML=qualityHTML(metrics);
    }
    if(status)status.textContent='尚未分析｜8 views｜VALIDATION REQUIRED';
    updateTechnicalInspector(null);
    applyTechnicalViewport();
    return;
  }
  const appUI=global.RECProfessionalApp?.getUIState?.()||{engineering:false,evidenceFilter:{measured:true,corrected:true,inferred:true,unresolved:true}};
  let warningCount=0;
  for(const view of TECHNICAL_VIEWS){
    const canvas=$(`technicalCanvas-${view.id}`);
    renderTechnicalView(currentState,view,canvas,appUI);
    const card=document.querySelector(`.technical-card[data-view="${view.id}"]`);
    const metrics=technicalMetrics(currentState,view.id);
    const statusNode=card?.querySelector('[data-role="status"]');
    const quality=card?.querySelector('[data-role="quality"]');
    if(statusNode)statusNode.textContent=metrics.status;
    if(quality)quality.innerHTML=qualityHTML(metrics);
    if(metrics.warning?.state&&metrics.warning.state!=='NONE')warningCount++;
  }
  if(status)status.textContent=`${currentState.analysisState?.professionalValidation?.status||currentState.professionalAnalysis?.status||'VALIDATION REQUIRED'}｜Run ${currentState.analysisState?.runId||'NO DATA'}｜${warningCount} notices`;
  updateTechnicalInspector(currentState);
  applyTechnicalSelection(false);
}
function selectTechnical(view,event={}){
  ui.technicalActiveView=view;
  const multi=event.shiftKey||event.ctrlKey||event.metaKey;
  if(multi){
    const index=ui.technicalSelection.indexOf(view);
    if(index>=0)ui.technicalSelection.splice(index,1);
    else{
      ui.technicalSelection.push(view);
      if(ui.technicalSelection.length>2)ui.technicalSelection.shift();
    }
  }else{
    ui.technicalSelection=ui.technicalSelection.length===1&&ui.technicalSelection[0]===view?[]:[view];
    ui.technicalFocus=false;
  }
  applyTechnicalSelection();
}
function focusTechnical(view){
  ui.technicalSelection=[view];
  ui.technicalActiveView=view;
  ui.technicalFocus=true;
  applyTechnicalSelection();
}
function compareTechnical(view){
  ui.technicalActiveView=view;
  ui.technicalFocus=false;
  if(ui.technicalSelection.length===0)ui.technicalSelection=[view];
  else if(!ui.technicalSelection.includes(view)){
    ui.technicalSelection.push(view);
    if(ui.technicalSelection.length>2)ui.technicalSelection.shift();
  }
  applyTechnicalSelection();
}
function resetTechnicalGrid(){
  ui.technicalSelection=[];
  ui.technicalActiveView=null;
  ui.technicalFocus=false;
  resetTechnicalViewport();
  applyTechnicalSelection();
}
function resetTechnicalViewport(){
  ui.technicalZoom=1;
  ui.technicalPanX=0;
  ui.technicalPanY=0;
  if($('technicalZoom'))$('technicalZoom').value='100';
  if($('technicalPanX'))$('technicalPanX').value='0';
  if($('technicalPanY'))$('technicalPanY').value='0';
  applyTechnicalViewport();
}
function technicalMode(){
  if(ui.technicalFocus&&ui.technicalSelection.length===1)return'focus';
  if(!ui.technicalFocus&&ui.technicalSelection.length===2)return'compare';
  return'overview';
}
function applyTechnicalSelection(updateSync=true){
  const grid=$('technicalViewGrid');
  const mode=technicalMode();
  for(const card of grid?.querySelectorAll('.technical-card')||[]){
    const selected=ui.technicalSelection.includes(card.dataset.view);
    card.classList.toggle('selected',selected);
    card.querySelector('[data-action="focus"]')?.classList.toggle('active',mode==='focus'&&selected);
    card.querySelector('[data-action="compare"]')?.classList.toggle('active',mode==='compare'&&selected);
  }
  grid?.classList.toggle('focus-mode',mode==='focus');
  grid?.classList.toggle('compare-mode',mode==='compare');
  const sync=$('technicalSyncViewport');
  if(updateSync&&mode!==ui.technicalViewportMode&&sync)sync.checked=mode==='compare';
  ui.technicalViewportMode=mode;
  if(sync)sync.disabled=mode!=='compare';
  const syncRow=document.querySelector('.technical-sync-row');
  syncRow?.classList.toggle('disabled',mode!=='compare');
  for(const id of ['technicalZoom','technicalPanX','technicalPanY'])if($(id))$(id).disabled=mode==='overview';
  updateTechnicalSelectionHint();
  applyTechnicalViewport();
}
function updateTechnicalSelectionHint(){
  const hint=$('technicalSelectionHint');
  if(!hint)return;
  const labels=ui.technicalSelection.map(id=>TECH_VIEW_MAP[id]?.label||id);
  const mode=technicalMode();
  if(mode==='focus')hint.textContent=`單格放大：${labels[0]}｜Esc 返回總覽`;
  else if(mode==='compare')hint.textContent=`雙格比較：${labels.join(' ↔ ')}｜Zoom／Pan 預設同步`;
  else if(labels.length===1)hint.textContent=`已選 ${labels[0]}｜按「放大」，或在另一格按「比較」`;
  else hint.textContent='放大＝單格；比較＝選兩格；八視圖總覽各自 Fit';
}
function applyTechnicalViewport(){
  const mode=technicalMode();
  const sync=mode==='compare'&&$('technicalSyncViewport')?.checked===true;
  const transform=`translate(${ui.technicalPanX}px, ${ui.technicalPanY}px) scale(${ui.technicalZoom})`;
  for(const card of document.querySelectorAll('.technical-card')){
    const canvas=card.querySelector('canvas');
    if(!canvas)continue;
    const selected=ui.technicalSelection.includes(card.dataset.view);
    let apply=false;
    if(mode==='focus')apply=selected;
    else if(mode==='compare')apply=selected&&(sync||card.dataset.view===ui.technicalActiveView);
    canvas.style.transform=apply?transform:'';
    canvas.style.transformOrigin='center center';
  }
  if($('technicalZoomValue'))$('technicalZoomValue').textContent=`${Math.round(ui.technicalZoom*100)}%`;
}
function exportContactSheet(){
  const cards=TECHNICAL_VIEWS.map(view=>({view,canvas:$(`technicalCanvas-${view.id}`)})).filter(item=>item.canvas?.width&&item.canvas?.height);
  if(cards.length!==8){
    if($('technicalGridStatus'))$('technicalGridStatus').textContent='UNAVAILABLE｜請先完成八視圖渲染';
    return;
  }
  const tileWidth=480;
  const tileHeight=360;
  const headerHeight=30;
  const output=document.createElement('canvas');
  output.width=tileWidth*4;
  output.height=(tileHeight+headerHeight)*2;
  const context=output.getContext('2d');
  context.fillStyle='#0d1117';
  context.fillRect(0,0,output.width,output.height);
  context.font='16px system-ui';
  context.textBaseline='middle';
  cards.forEach((item,index)=>{
    const column=index%4;
    const row=Math.floor(index/4);
    const x=column*tileWidth;
    const y=row*(tileHeight+headerHeight);
    context.fillStyle='#161b22';
    context.fillRect(x,y,tileWidth,headerHeight);
    context.fillStyle='#e6edf3';
    context.fillText(item.view.label,x+10,y+headerHeight/2);
    context.fillStyle='#fff';
    context.fillRect(x,y+headerHeight,tileWidth,tileHeight);
    const scale=Math.min(tileWidth/item.canvas.width,tileHeight/item.canvas.height);
    const width=item.canvas.width*scale;
    const height=item.canvas.height*scale;
    context.drawImage(item.canvas,x+(tileWidth-width)/2,y+headerHeight+(tileHeight-height)/2,width,height);
  });
  const link=document.createElement('a');
  link.download=`REC_八視圖檢驗板_${Date.now()}.png`;
  link.href=output.toDataURL('image/png');
  link.click();
  if($('technicalGridStatus'))$('technicalGridStatus').textContent='八視圖檢驗板已輸出';
}
function toggleWorkspace(){
  ui.workspace=ui.workspace==='daily'?'technical':'daily';
  $('dailyWorkspace')?.classList.toggle('active',ui.workspace==='daily');
  $('operationWorkspace')?.classList.toggle('active',ui.workspace==='technical');
  if($('workspaceToggle'))$('workspaceToggle').textContent=ui.workspace==='daily'?'進入 AI 校正':'返回工作區';
  if(ui.workspace==='technical')renderTechnical();
  else{
    closeTechnicalDrawers();
    renderDaily();
    scheduleDailyFit();
  }
}
function bindGlobal(){
  global.addEventListener('rec:analysis-updated',()=>{renderDaily();renderTechnical();syncSelectors();});
  global.addEventListener('rec:selection-changed',()=>{
    renderDaily();
    renderTechnical();
    const detailMode=technicalMode()==='focus'||technicalMode()==='compare';
    if($('technicalAutoInspector')?.checked&&detailMode&&state()?.selectedModelId)setTechnicalDrawer('right',true);
  });
  global.addEventListener('rec:evidence-filter-changed',renderTechnical);
  window.addEventListener('resize',()=>{if(ui.workspace==='technical')renderTechnical();else scheduleDailyFit();});
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    if(ui.technicalLeftOpen||ui.technicalRightOpen)closeTechnicalDrawers();
    else if(ui.workspace==='technical'&&technicalMode()!=='overview')resetTechnicalGrid();
  });
}
function syncSelectors(){
  mirrorSelect($('professionalBenchmarkSelect'),$('dailyBenchmarkSelect'));
  mirrorSelect($('professionalBenchmarkSelect'),$('technicalBenchmarkSelect'));
}
function init(){
  if($('dailyWorkspace'))return;
  document.body.classList.add('rec-ui-ready');
  buildHeader();
  buildDaily();
  buildTechnical();
  bindGlobal();
  setDailyWorkMode('analyze');
  setDailyAnalyzeView('source');
  setTimeout(()=>{
    syncSelectors();
    renderDaily();
    renderTechnical();
    scheduleDailyFit();
  },0);
  global.RECUIWorkspaceController={
    renderDaily,
    renderTechnical,
    setDailyMode,
    setDailyWorkMode,
    setDailyAnalyzeView,
    toggleWorkspace,
    setDailySidebar,
    setTechnicalDrawer,
    applyDailyFit,
    focusTechnical,
    compareTechnical,
    resetTechnicalGrid,
    getTechnicalMetrics:(currentState,viewId)=>technicalMetrics(currentState,viewId),
    getSourcePixelIsolationRecord:currentState=>sourcePixelIsolationRecord(currentState),
    getState:()=>({...ui,technicalSelection:[...ui.technicalSelection]})
  };
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();
})(window);
