// iCAD core sub-module 2/10: 004-02-grammar-shell-mode (split from core.js
// by tools/split-core-esm.mjs; evaluation order preserved, see core.js).
import { S, R, G, C } from './state.js';
import { $, POSTERLAD_IMPORT_JSON_V01, app, bitmapFile, canvas, ctx, dpr, draftingAppSettings, hist, historyPrepare, historyRollback, icadStorage, icadStorageGet, menuPopup, note, osnapPanel, selbox, storageKeys, tip, trackx, tracky, wrap, yuanOsnapPreset } from './004-01-state-history-grammar-data.js';
C.__iCADCommandToken = __iCADCommandToken;
C.__iCADCommandTooltip = __iCADCommandTooltip;
C.__iCADTooltipCommandFromElement = __iCADTooltipCommandFromElement;
C.__iCADTooltipText = __iCADTooltipText;
C.__iCADClassicBuildTop = __iCADClassicBuildTop;
C.__iCADRegisterTopRenderer = __iCADRegisterTopRenderer;
C.__iCADCurrentTopRenderer = __iCADCurrentTopRenderer;
R.buildTop = buildTop;
R.buildSide = buildSide;
C.__iCADHideTooltip = __iCADHideTooltip;
C.dist = dist;
C.log = log;
R.updateStatusToggles = updateStatusToggles;
R.renderOsnapPanel = renderOsnapPanel;
R.openOsnapPanel = openOsnapPanel;
R.resolveLineweight = resolveLineweight;
R.resolveLineType = resolveLineType;
R.updateTopbarProps = updateTopbarProps;
R.applyDefaults = applyDefaults;
R.propertiesInfo = propertiesInfo;
R.editSelectedText = editSelectedText;
R.makeDimObject = makeDimObject;
R.drawDimensionObject = drawDimensionObject;
R.drawLeaderObject = drawLeaderObject;
R.dimensionBBox = dimensionBBox;
R.dimensionAtPoint = dimensionAtPoint;
R.createBlockDefinitionFromSelection = createBlockDefinitionFromSelection;
R.insertBlockReference = insertBlockReference;
R.blockChildWorld = blockChildWorld;
R.blockWorldObjects = blockWorldObjects;
R.drawBlockReference = drawBlockReference;
R.addBlockAttribute = addBlockAttribute;
R.syncBlockAttributes = syncBlockAttributes;
R.editBlockAttribute = editBlockAttribute;
R.resetTransient = resetTransient;
C.__iCADBaseSetMode = __iCADBaseSetMode;
C.__iCADRegisterModeModule = __iCADRegisterModeModule;
C.__iCADDispatchMode = __iCADDispatchMode;
C.__iCADModeSnapshot = __iCADModeSnapshot;
R.setMode = setMode;
R.isFullscreen = isFullscreen;
C.toggle = toggle;
C.__iCADRunMenuLifecycle = __iCADRunMenuLifecycle;
R.cancelActiveCommandToSelect = cancelActiveCommandToSelect;
// ===== platform/core/004-02-grammar-shell-mode.js =====
function rangeAvg(v,fallback=0){return Array.isArray(v)&&v.length>=2?(Number(v[0])+Number(v[1]))/2:(Number.isFinite(Number(v))?Number(v):fallback)}
function densityValue(v){const k=String(v||'medium').toLowerCase();if(k==='low')return .26;if(k==='low_medium')return .34;if(k==='medium')return .44;if(k==='medium_high')return .56;if(k==='high')return .66;return .44}
function mapImportCompositionToGenerator(id){const k=String(id||'').toLowerCase();const map={central_mass:'POSTERLAD',circle_cluster:'ORBIT',rect_stack:'STACK',frame_within_frame:'POSTERLAD',left_right_offset:'POSTERLAD',top_bottom_weight:'STACK',big_block_small_symbol:'POSTERLAD',mosaic_grid:'BAUHAUS_GRID',rhythm_bands:'LADDER',organic_burst:'ORBIT',urban_structure:'STACK',diagonal_motion:'DIAGONAL_SPLIT'};return map[k]||String(id||'POSTERLAD').toUpperCase()}
function mapImportMotifToGenerator(id){const k=String(id||'').toUpperCase();const map={RHYTHM_BARS:'BARS',TARGET_DOT:'TARGET_DOT',CAPSULE_BURST:'CAPSULE_BURST'};return map[k]||k}
function importPaletteGeneratorColors(p){const r=p.roles||{},bg=p.background||r.background||'#F5EFE1',structure=r.structure||r.dark||r.black||'#101318',main=r.main||(p.colors||[])[1]||(p.colors||[])[0]||'#F24B2F',secondary=r.secondary||(p.colors||[])[2]||'#1476C8';const accents=Array.isArray(r.accent)?r.accent:[r.accent].filter(Boolean);const a1=accents[0]||(p.colors||[])[3]||'#FFD641',a2=accents[1]||(p.colors||[])[4]||main;return [main,secondary,a1,structure,bg,a2].map(x=>String(x||'').toUpperCase())}
function normalizePosterImportToDatabase(data){
  if(data&&data.artists)return data;
  const md=data.metadata||{},identity=md.style_identity||{},palettes=(data.palette_presets||[]).map(p=>({name:p.id,label:(p.id||'').replace(/_/g,' '),colors:importPaletteGeneratorColors(p),sourceColors:(p.colors||[]).slice(),background:p.background||p.roles?.background,roles:p.roles||{},usage:{background:rangeAvg(data.layout_parameters?.color_ratios?.background,.42),main:rangeAvg(data.layout_parameters?.color_ratios?.main_color,.30),secondary:rangeAvg(data.layout_parameters?.color_ratios?.secondary_color,.20),accent:rangeAvg(data.layout_parameters?.color_ratios?.accent_colors,.10),black:rangeAvg(p.black_ratio,.14)},black_ratio:p.black_ratio,high_chroma_ratio:p.high_chroma_ratio,notes:`Imported from Appendix A / ${p.id}`}));
  const comps=(data.composition_presets||[]).map(c=>({name:c.id,composition:mapImportCompositionToGenerator(c.composition),sourceComposition:c.composition,palette:c.palette,family:c.composition,whitespace:rangeAvg(c.white_space_ratio,rangeAvg(data.layout_parameters?.white_space?.balanced,.39)),density:densityValue(c.density),balance:Array.isArray(c.visual_center)?`${c.visual_center[0]},${c.visual_center[1]}`:'database',mainShape:(c.main_units||[]).join(' / '),motion:c.composition,rules:{mainScale:c.main_shape_area_ratio||data.layout_parameters?.main_shape_area_ratio?.standard_focus||[.30,.50],accentCount:c.symbol_count||c.accent_dots||c.branch_count||[3,8],safeMargin:rangeAvg(c.white_space_ratio,.36)/3,raw:c}}));
  const motifs=(data.motif_presets||[]).map(m=>({name:m.id,generatorName:mapImportMotifToGenerator(m.id),label:(m.id||'').replace(/_/g,' ').toLowerCase(),geometry:m.units||[],role:Array.isArray(m.roles)?m.roles.join(' / '):String(m.roles||''),scale:m.scale_sequence||m.scale||[1],rotation:m.rotation||[0],arrangement:m.arrangement,color_mode:m.color_mode,raw:m}));
  const defaultComp=comps.find(c=>c.name==='POSTERLAD_CENTER_BOLD')||comps[0]||{name:'POSTERLAD_CENTER_BOLD',composition:'POSTERLAD'};
  const defaultPal=palettes.find(p=>p.name===defaultComp.palette)||palettes[0]||{name:'POSTERLAD_BOLD',colors:['#F24B2F','#1476C8','#FFD641','#101318','#F5EFE1','#38B56A']};
  const db={current:'POSTERLAD',version:'0.90-import-json-v0.1',source:'PosterLad Appendix A iCAD Import JSON',schema:{artist:'style family',palettes:'palette_presets',compositions:'composition_presets',motifs:'motif_presets',rules:'generation_rules + qa_metrics'},importedAt:new Date().toISOString(),rawImport:data,artists:{POSTERLAD:{label:identity.name||'PosterLad-like Geometric Poster',description:identity.description||md.source_style||'PosterLad-like geometric abstract poster grammar',quickStart:{style:'POSTERLAD',palette:defaultPal.name,composition:defaultComp.name,motif:'CIRCLE_STACK',paper:'A4',orientation:'PORTRAIT'},controls:{intensity:'BALANCED',balance:'CENTER_OFFSET',densityBias:1,accentMultiplier:1,motifScale:1,safeMarginOverride:null,caption:true},palettes,compositions:comps,motifs,generationRules:data.generation_rules||[],qaMetrics:data.qa_metrics||{},compositionCategories:data.composition_categories||[],unitCategories:data.unit_categories||[],layoutParameters:data.layout_parameters||{},principles:data.principles||{},metadata:md}}};
  return db;
}
S.posterGrammarDatabase = normalizePosterImportToDatabase(POSTERLAD_IMPORT_JSON_V01);

S.grammarDatabaseSystem = {version:'0.93',active:'POSTERLAD',databases:S.posterGrammarDatabase.artists||{},lastImport:null,mode:'STYLE_GRAMMAR_BRIDGE'};
function grammarKeyFromText(v){return String(v||'').trim().toUpperCase().replace(/[^A-Z0-9]+/g,'_').replace(/^_+|_+$/g,'')||'STYLE_GRAMMAR'}
function inferGrammarKeyFromImport(data){
  const md=data?.metadata||data?.rawImport?.metadata||{};
  const id=md.style_id||md.database||md.source_style||md.style_identity?.name||data?.current||'POSTERLAD';
  const key=grammarKeyFromText(id);
  if(key.includes('POSTERLAD'))return 'POSTERLAD';
  if(key.includes('BAUHAUS'))return 'BAUHAUS';
  if(key.includes('SWISS'))return 'SWISS_POSTER';
  if(key.includes('JAPANESE'))return 'JAPANESE_MINIMAL';
  if(key.includes('NAN'))return 'NAN_INK';
  return key;
}
function grammarSystemSync(){
  S.grammarDatabaseSystem.databases=S.posterGrammarDatabase.artists||{};
  S.grammarDatabaseSystem.active=S.posterGrammarDatabase.current||S.grammarDatabaseSystem.active||'POSTERLAD';
  return S.grammarDatabaseSystem;
}
function grammarSystemKeys(){grammarSystemSync();return Object.keys(S.grammarDatabaseSystem.databases||{})}
function normalizeStyleImportToDatabase(data){
  if(data&&data.artists)return data;
  const key=inferGrammarKeyFromImport(data);
  const normalized=normalizePosterImportToDatabase(data);
  const oldKey=normalized.current||'POSTERLAD';
  if(key!==oldKey){
    const oldArtist=normalized.artists[oldKey]||normalized.artists.POSTERLAD||Object.values(normalized.artists||{})[0];
    normalized.artists={...normalized.artists,[key]:{...oldArtist,label:oldArtist?.label||key,quickStart:{...(oldArtist?.quickStart||{}),style:key}}};
    if(key!=='POSTERLAD'&&normalized.artists.POSTERLAD&&oldKey==='POSTERLAD')delete normalized.artists.POSTERLAD;
    normalized.current=key;
  }
  normalized.version='0.93-style-grammar-import';
  normalized.source=normalized.source||'iCAD Style Grammar Template Import';
  return normalized;
}
function importStyleGrammarDatabaseObject(data){
  const incoming=data?.posterGrammarDatabase||data?.grammarDatabase||data?.styleGrammarDatabase||data;
  const normalized=normalizeStyleImportToDatabase(incoming);
  if(!normalized||!normalized.artists){log('IMPORTGRAMMARDB: JSON must include iCAD Import JSON or grammar database artists');return false}
  const key=normalized.current||inferGrammarKeyFromImport(incoming);
  S.posterGrammarDatabase={...S.posterGrammarDatabase,...normalized,artists:{...(S.posterGrammarDatabase.artists||{}),...(normalized.artists||{})},current:key,rawImport:incoming};
  S.grammarDatabaseSystem.lastImport={key,importedAt:new Date().toISOString(),source:S.posterGrammarDatabase.source||'style import'};
  grammarSystemSync();
  C.syncPosterDatabaseToGrammar();
  C.grammarSelect(key,true);
  return true;
}


/* V0.98 Built-in Style Grammar Starter Packs */


function registerBuiltinStyleGrammarV097(key){
  const data=ICAD_V097_BUILTIN_STYLE_GRAMMARS[key];
  if(!data)return false;
  const normalized=normalizeStyleImportToDatabase(data);
  const styleKey=normalized.current||inferGrammarKeyFromImport(data)||key;
  S.posterGrammarDatabase={...S.posterGrammarDatabase,artists:{...(S.posterGrammarDatabase.artists||{}),...(normalized.artists||{})}};
  S.grammarDatabaseSystem.lastImport={key:styleKey,importedAt:new Date().toISOString(),source:'V0.98 built-in starter style grammar pack'};
  grammarSystemSync();
  return styleKey;
}
function preloadBuiltinStyleGrammarPacksV097(verbose=false){
  const previous=S.posterGrammarDatabase.current||'POSTERLAD';
  const loaded=[];
  Object.keys(ICAD_V097_BUILTIN_STYLE_GRAMMARS).forEach(k=>{const r=registerBuiltinStyleGrammarV097(k);if(r)loaded.push(r)});
  S.posterGrammarDatabase.current=(S.posterGrammarDatabase.artists&&S.posterGrammarDatabase.artists[previous])?previous:'POSTERLAD';
  grammarSystemSync();
  if(verbose)log(`STYLEPACKS V0.98: loaded ${loaded.join(' / ')}; active remains ${S.posterGrammarDatabase.current}`);
  return loaded;
}
// V0.98: non-PosterLad built-in style packs are paused by default.
function builtinStyleGrammarPanelV097(){
  preloadBuiltinStyleGrammarPacksV097(false);
  const lines=Object.keys(ICAD_V097_BUILTIN_STYLE_GRAMMARS).map(k=>{
    const db=S.grammarDatabaseSystem.databases[k]||{};
    const p=(db.palettes||[]).length,c=(db.compositions||[]).length,m=(db.motifs||[]).length;
    return `${k}: ${db.label||k} · palettes ${p} / compositions ${c} / motifs ${m}`;
  });
  C.showHelpPanel('iCAD V0.98 Built-in Style Grammar Packs',[{heading:'Loaded Starter Packs',lines},{heading:'Commands',lines:['`STYLEPACKS` opens this panel.','`GRAMMAR LIST` shows PosterLad plus built-in style packs.','`GRAMMAR BAUHAUS` / `GRAMMAR SWISS_POSTER` / `GRAMMAR JAPANESE_MINIMAL` switches active style.','`MAKEPOSTER` generates from the active grammar.','`PLADBOARD 12` creates a 12-variant board using the active grammar bridge.']},{heading:'Boundary',lines:['These are starter grammar packs for multi-style smoke testing and editable poster generation. They are not full historical research databases yet.']}]);
  log(`STYLEPACKS V0.98: ${lines.length} built-in style packs ready`);
}
function grammarBuiltInSmokeV097(){
  preloadBuiltinStyleGrammarPacksV097(false);
  const required=['POSTERLAD','BAUHAUS','SWISS_POSTER','JAPANESE_MINIMAL'];
  const rows=required.map(k=>{
    const db=S.grammarDatabaseSystem.databases[k];
    if(!db)return `${k}: missing`;
    return `${k}: ready · palettes ${(db.palettes||[]).length}, compositions ${(db.compositions||[]).length}, motifs ${(db.motifs||[]).length}, quickStart ${db.quickStart?'yes':'no'}`;
  });
  C.showHelpPanel('iCAD V0.98 Built-in Grammar Smoke QA',[{heading:'Required Packs',lines:rows},{heading:'Recommended Test',lines:['`GRAMMAR LIST`','`GRAMMAR BAUHAUS` → `MAKEPOSTER`','`GRAMMAR SWISS_POSTER` → `MAKEPOSTER`','`GRAMMAR JAPANESE_MINIMAL` → `MAKEPOSTER`','`GRAMMAR POSTERLAD` to return to the base style.']}]);
  log('STYLEPACKQA V0.98: '+rows.join(' | '));
}

const bitmapCache=new Map();
const drawModes=new Set(['LINE','XLINE','PLINE','RECT','CIRCLE','TEXT','ARC','POLYGON','ELLIPSE','ELLIPSEARC','SPLINE','DONUT','HATCH','GRADIENT','POINT','TABLE','BLOCK','INSERT','IMAGE','IMAGEATTACH','WIPEOUT','BOUNDARY','REGION','REVISION','SKETCH','MEASURE','AREA','DIMLINEAR','DIMALIGNED','DIMANGULAR','DIMRADIUS','DIMDIAMETER','LEADER','CENTERMARK']);
const topGroups=[
  ['▣','◫','↶','↷','⌖'],
  ['✎','□','◧','●','⊙','🔒'],
  ['ByLayer','CON...NUOU','ByLayer'],
  ['A4','SVG','PNG','PLAD','PDB','CTL','POST','VAR','CS']
];

const leftDraw=[
  ['LINE','╱','線 / Line'],['XLINE','╲','建構線 / Xline'],['PLINE','⌁','聚合線 / Polyline'],['POLYGON','⬠','多邊形 / Polygon'],['RECT','▭','矩形 / Rectangle'],['ARC','◜','弧 / Arc'],['CIRCLE','○','圓 / Circle'],['REVISION','☁','Revcloud'],['SPLINE','∿','Spline'],['ELLIPSE','◌','橢圓 / Ellipse'],['ELLIPSEARC','◔','橢圓弧 / Ellipse Arc'],['INSERT','▣+','插入圖塊 / Insert Block'],['BLOCK','▣','建立圖塊 / Create Block'],['POINT','•','點 / Point'],['HATCH','▧','填充線 / Hatch'],['GRADIENT','▧','漸層 / Gradient'],['BOUNDARY','□','邊界 / Boundary'],['TABLE','▦','表格 / Table'],['MTEXT','AT','多行文字 / MText']
];
const leftModify=[
  ['ERASE','⌫','刪除 / Erase'],['COPY','⧉','複製 / Copy'],['MIRROR','⇆','鏡射 / Mirror'],['OFFSET','⇉','Offset'],['ARRAY','▦','Array'],['MOVE','✥','Move'],['ROTATE','↻','旋轉 / Rotate'],['SCALE','⤢','比例 / Scale'],['STRETCH','⤡','拉伸 / Stretch'],['TRIM','✂','修剪 / Trim'],['EXTEND','⟶','延伸 / Extend'],['BREAKPOINT','⌇•','切斷於點 / Break at Point'],['BREAK','⌇','切斷 / Break'],['JOIN','⌘','接合 / Join'],['CHAMFER','╱','倒角 / Chamfer'],['FILLET','╭','圓角 / Fillet'],['BLEND','∿','混成曲線 / Blend Curve'],['EXPLODE','✷','分解 / Explode'],['DIVIDE','÷','等分 / Divide']
];
const rightA=[
  ['TT','＋','暫時追蹤點 / Temporary Tracking Point'],['FROM','↦','鎖點自 / From'],['ENDPOINT','□','鎖端點 / Endpoint'],['MIDPOINT','△','鎖中點 / Midpoint'],['INTERSECTION','×','鎖交點 / Intersection'],['APPINT','※','鎖外觀交點 / Apparent Intersection'],['EXTENSION','↗','鎖點延伸 / Extension'],['CENTER','○','鎖圓心 / Center'],['QUADRANT','◇','鎖圓四分點 / Quadrant'],['TANGENT','⊙','鎖圓切點 / Tangent'],['PERP','⊥','鎖垂直點 / Perpendicular'],['PARALLEL','∥','鎖平行點 / Parallel'],['INSERTSNAP','▣','鎖插入點 / Insertion'],['NODE','•','鎖節點 / Node'],['NEAREST','⌁','鎖最近點 / Nearest'],['NON','×','無鎖點 / None'],['OSNAPSET','⚙','物件鎖點設定 / Object Snap Settings'],['FRONT','▲','置於最上方 / Bring Front'],['BACK','▼','置於最下方 / Send Back']
];
const rightB=[
  ['DIMLINEAR','↔','線性標註 / Linear Dimension'],['DIMALIGNED','⟷','對齊標註 / Aligned Dimension'],['LEADER','↗','引線 / Leader'],['CENTERMARK','＋','中心標記 / Center Mark'],['DIMSTYLE','D','標註樣式 / Dimension Style']
];
// Centralized command metadata: keep UI enablement and direct routing intentionally separate.
const SIDE_TOOL_COMMANDS=new Set(['TT','LINE','XLINE','PLINE','ARC','POLYGON','RECT','CIRCLE','ELLIPSE','ELLIPSEARC','SPLINE','DONUT','HATCH','GRADIENT','TEXT','MTEXT','POINT','TABLE','BLOCK','INSERT','IMAGE','IMAGEATTACH','WIPEOUT','BOUNDARY','REGION','REVISION','SKETCH','ERASE','MOVE','COPY','ROTATE','MIRROR','OFFSET','SCALE','STRETCH','TRIM','EXTEND','FILLET','CHAMFER','JOIN','EXPLODE','LENGTHEN','BREAK','BREAKPOINT','BLEND','DIVIDE','ARRAY','ARRAYPOLAR','ALIGN','ALIGNLEFT','ALIGNCENTER','ALIGNRIGHT','ALIGNTOP','ALIGNMIDDLE','ALIGNBOTTOM','DISTH','DISTV','GROUP','DIMLINEAR','DIMALIGNED','DIMANGULAR','DIMRADIUS','DIMDIAMETER','LEADER','CENTERMARK','MATCHPROP','DRAWORDER','PROPERTIES','UNGROUP','LOCK','FRONT','FORWARD','BACK','BACKWARD','ZOOMW','ZOOME','ZOOMP','PAN','PGRID','AXIS','THIRDS','DIAG','SAFEFRAME','BLEEDFRAME','POSTERPALETTE','POSTERSTYLE','COMPOSITION','MAKEPOSTER','VARIATE','BALANCEQA','POSTERSET','POSTERGRAMMAR','POSTERQA','POSTERREMIX','POSTERLOCK','POSTERSEED','POSTERBOARD','EXPORTBOARD','RATEVARIANT','PICKVARIANT','CONTACTSHEET','VARIANTMAN','CURATESET','MOTIF','POSTERMOTIF','ADDMOTIF','POSTERREFINE','COMPAREVARIANTS','MATRIXBOARD','EXPORTFAVORITES','DUPVARIANT','PALREFINE','MOTIFQA','PRODUCTIONMAN','PRODMAN','STYLEPRESET','POSTERPRESET','SAVEPRESET','EXPORTPRESETJSON','PRINTPACK','POSTERPACK','EXPORTPACK','PACKMANIFEST','PROOFSHEET','POSTERLABELS','FINALIZEPOSTER','PRODUCTIONQA','PACKQA','PACKSTATUS','RELEASEMAN','RELEASEMANAGER','SERIESNAME','GALLERYSHEET','GALLERYBOARD','ARCHIVEPACK','EXPORTARCHIVE','ARCHIVEMANIFEST','CATALOG','POSTERCATALOG','RELEASEQA','PLAD','POSTERDB','PLADGENQA','PLADCONTROL','PLADINTENSITY','PLADBALANCE','PLADRATIOQA','PLADBOARD','PLADMOTIF','POSTERFLOWQA','EXPORTGALLERYHTML','PACKAGEINDEX','EXPORTPACKAGEJSON','ARCHIVECOVER','EDITIONLABEL','EXPORTPOSTERDB']);
const DIRECT_ROUTE_COMMANDS=new Set(['BREAKPOINT','ALIGNLEFT','ALIGNCENTER','ALIGNRIGHT','ALIGNTOP','ALIGNMIDDLE','ALIGNBOTTOM','DISTH','DISTV','GROUP','UNGROUP','PROPERTIES','TEXTSTYLE','DIMSTYLE','DIMLINEAR','DIMALIGNED','DIMANGULAR','DIMRADIUS','DIMDIAMETER','LEADER','CENTERMARK','PGRID','AXIS','THIRDS','DIAG','SAFEFRAME','BLEEDFRAME','POSTERPALETTE','POSTERSTYLE','COMPOSITION','MAKEPOSTER','VARIATE','SHUFFLE','BALANCEQA','COLORQA','DENSITYQA','WHITEQA','POSTERSET','POSTERGRAMMAR','POSTERQA','VARIANTMAN','CONTACTSHEET','PICKVARIANT','RATEVARIANT','EXPORTBOARD','POSTERBOARD','POSTERSEED','POSTERLOCK','POSTERREMIX','CURATESET','MOTIF','POSTERMOTIF','ADDMOTIF','POSTERREFINE','COMPAREVARIANTS','MATRIXBOARD','EXPORTFAVORITES','DUPVARIANT','PALREFINE','MOTIFQA','PRODUCTIONMAN','PRODMAN','STYLEPRESET','POSTERPRESET','SAVEPRESET','EXPORTPRESETJSON','PRINTPACK','POSTERPACK','EXPORTPACK','PACKMANIFEST','PROOFSHEET','POSTERLABELS','FINALIZEPOSTER','PRODUCTIONQA','PACKQA','PACKSTATUS','RELEASEMAN','RELEASEMANAGER','SERIESNAME','GALLERYSHEET','GALLERYBOARD','ARCHIVEPACK','EXPORTARCHIVE','ARCHIVEMANIFEST','CATALOG','POSTERCATALOG','RELEASEQA','PLAD','POSTERDB','IMPORTPOSTERDB','POSTERFLOWQA','EXPORTGALLERYHTML','PACKAGEINDEX','EXPORTPACKAGEJSON','ARCHIVECOVER','EDITIONLABEL']);

const __ICAD_TOOLTIP_HOVER_DELAY_MS=520;
const __ICAD_TOOLTIP_COMMAND_ZH=Object.freeze({REVISION:'修訂雲形線',SPLINE:'雲形曲線',OFFSET:'偏移',ARRAY:'陣列',MOVE:'移動'});
function __iCADCommandToken(command){return String(command||'').trim().split(/\s+/)[0].toUpperCase()}
function __iCADCommandTooltip(label,command){const token=C.__iCADCommandToken(command),raw=String(label||'').trim();if(!token)return raw;if(token==='TT'&&/Temporary Tracking Point/.test(raw))return `${raw} / ${token}`;let name=(raw.split(/\s*\/\s*/)[0]||'').replace(/\s*\([^)]*\)\s*$/,'').trim();if(!/[\u3400-\u9fff]/.test(name))name=__ICAD_TOOLTIP_COMMAND_ZH[token]||name||token;return `${name} / ${token}`}
function __iCADTooltipCommandFromElement(el,raw){const direct=el?.dataset?.cmd||el?.dataset?.passCmd||el?.dataset?.ui20History||'';if(direct)return C.__iCADCommandToken(direct);const rhs=String(raw||'').split(/\s*\/\s*/)[1]||'';const m=rhs.trim().match(/^([A-Z][A-Z0-9_]*(?:\s+AS)?)(?=$|[\s·、,(（])/);return m?m[1].replace(/\s+/g,''):''}
function __iCADTooltipText(el){const raw=String(el?.dataset?.tip||'').trim(),command=C.__iCADTooltipCommandFromElement(el,raw);return command?C.__iCADCommandTooltip(raw,command):raw}
function topCommandFor(label,gi,ii){
  const key=String(label||'').toUpperCase();
  const map={'▣':'SAVE','◫':'OPEN','□':'RECT','▤':'PROPERTIES','↶':'ZOOMP','↷':'ZOOME','⛃':'PAPERFIT','⌖':'QA','✎':'LINE','⇤':'ALIGNLEFT','⇥':'ALIGNRIGHT','↔':'DISTH','↕':'DISTV','◧':'FILL','●':'COLORPANEL','⊙':'LINEWEIGHT','☰':'LAYER INFO','☀':'COLORPANEL','☼':'LINEWEIGHT','🔒':'LOCK','155':'COLOR #1e8dd6','CON...NUOU':'LINETYPE CONTINUOUS','LTS':'LTSCALE','TXT':'TEXTSIZE','DIM':'DIMSTYLE','A4':'PAPER A4','SVG':'EXPORTSVG','PNG':'PNG300','PLAD':'PLAD','PDB':'POSTERDB','CTL':'PLADCONTROL','PG':'POSTERGRAMMAR','PAL':'POSTERPALETTE','CMP':'COMPOSITION','POST':'MAKEPOSTER','VAR':'VARIATE','VM':'VARIANTMAN','CS':'CONTACTSHEET','PICK':'PICKVARIANT','CUR':'CURATESET','MTF':'MOTIF','REF':'POSTERREFINE','MAT':'MATRIXBOARD','PQA':'POSTERQA','PRD':'PRODUCTIONMAN','PACK':'PRINTPACK','PRE':'STYLEPRESET','PROOF':'PROOFSHEET','FIN':'FINALIZEPOSTER','REL':'RELEASEMAN','GAL':'GALLERYSHEET','ARC':'ARCHIVEPACK','CAT':'CATALOG'};
  if(label==='ByLayer'&&gi===2&&ii===0)return 'COLOR BYLAYER';
  if(label==='ByLayer'&&gi===2&&ii===2)return 'LINEWEIGHT BYLAYER';
  return map[label]||'PROPERTIES';
}
function topTipFor(label,cmd){return C.__iCADCommandTooltip(label,C.cmd)}
function __iCADClassicBuildTop(){let html='';for(let gi=0;gi<topGroups.length;gi++){const g=topGroups[gi];html+='<span class="group">';for(let ii=0;ii<g.length;ii++){const it=g[ii],cmd=topCommandFor(it,gi,ii),tipText=topTipFor(it,cmd);if(String(it).includes('ByLayer')||String(it).includes('CON')) html+=`<button class="drop classic-cmd" data-cmd="${cmd}" data-tip="${tipText}">${it}</button>`; else if(it==='155') html+=`<button class="colorchip classic-cmd" data-cmd="${cmd}" data-tip="${tipText}"><span class="chip" id="TOP_COLOR_CHIP"></span><span id="TOP_COLOR_TEXT">155</span></button>`; else if(['LTS','TXT','DIM','A4','PLAD','PDB','CTL','PG','PAL','CMP','POST','VAR','VM','CS','PICK','CUR','MTF','REF','MAT','PQA'].includes(it)) html+=`<button class="drop narrow classic-cmd" data-cmd="${cmd}" data-tip="${tipText}">${it}</button>`; else html+=`<button class="ico classic-cmd" data-cmd="${cmd}" data-tip="${tipText}" aria-label="${tipText}">${it}</button>`}html+='</span>'}$('#topbar').innerHTML=html;setTimeout(R.updateTopbarProps,0)}

/* iCAD Core Consolidation: one top-toolbar renderer registry. */
const __iCADTopRenderers=[];
function __iCADRegisterTopRenderer(name,fn){if(typeof fn!=='function')throw Error('top renderer requires function');__iCADTopRenderers.push({name:String(name),fn});return fn}
function __iCADCurrentTopRenderer(){return __iCADTopRenderers.length?__iCADTopRenderers[__iCADTopRenderers.length-1].fn:C.__iCADClassicBuildTop}
function buildTop(...args){return C.__iCADCurrentTopRenderer()(...args)}
window.__iCAD_TOP_RENDERER_REGISTRY__={register:C.__iCADRegisterTopRenderer,current:()=>__iCADTopRenderers.at(-1)?.name||'classic',list:()=>__iCADTopRenderers.map(x=>x.name)};

function buildSide(sel,a,b,ca,cb){let h='<div class="vsep"></div>';for(let i=0;i<Math.max(a.length,b.length);i++){const l=a[i],r=b[i],row=i+1;if(l)h+=btn(l,ca,1,row);else h+=`<div style="grid-column:1;grid-row:${row}"></div>`;if(r)h+=btn(r,cb,3,row);else h+=`<div style="grid-column:3;grid-row:${row}"></div>`;}$(sel).innerHTML=h}
function btn(d,c,col,row){const active=SIDE_TOOL_COMMANDS.has(d[0]),tipText=C.__iCADCommandTooltip(d[2],d[0]);return `<button class="tool ${c} ${active?'':'off'}" style="grid-column:${col};grid-row:${row}" data-cmd="${d[0]}" data-tip="${tipText}" aria-label="${tipText}"><span>${d[1]}</span></button>`}
R.buildTop(); R.buildSide('#leftTools',leftDraw,leftModify,'draw','modify'); R.buildSide('#rightTools',rightA,rightB,'dim','prop');
document.querySelectorAll('[title]').forEach(el=>{el.dataset.tip=el.getAttribute('title');el.removeAttribute('title')});
function placeTip(e){
  const pad=12;
  tip.style.left='0px'; tip.style.top='0px';
  const w=tip.offsetWidth||120, h=tip.offsetHeight||20;
  let x=e.clientX+pad, y=e.clientY+pad;
  if(x+w>window.innerWidth-4) x=e.clientX-w-pad;
  if(y+h>window.innerHeight-4) y=e.clientY-h-pad;
  tip.style.left=Math.max(4,x)+'px'; tip.style.top=Math.max(4,y)+'px';
}
S.__iCADTooltipTimer = 0;
S.__iCADTooltipTarget = null;
S.__iCADTooltipPoint = {clientX:0,clientY:0};
function __iCADHideTooltip(){if(S.__iCADTooltipTimer){clearTimeout(S.__iCADTooltipTimer);S.__iCADTooltipTimer=0}S.__iCADTooltipTarget=null;tip.style.display='none'}
document.body.addEventListener('mouseover',e=>{const t=e.target.closest('[data-tip]');if(!t||t===S.__iCADTooltipTarget)return;if(S.__iCADTooltipTimer)clearTimeout(S.__iCADTooltipTimer);S.__iCADTooltipTarget=t;S.__iCADTooltipPoint={clientX:e.clientX,clientY:e.clientY};tip.style.display='none';S.__iCADTooltipTimer=setTimeout(()=>{S.__iCADTooltipTimer=0;const current=S.__iCADTooltipTarget;if(!current||!current.isConnected)return;tip.textContent=C.__iCADTooltipText(current);tip.style.display='block';placeTip(S.__iCADTooltipPoint)},__ICAD_TOOLTIP_HOVER_DELAY_MS)});
document.body.addEventListener('mousemove',e=>{if(!S.__iCADTooltipTarget)return;S.__iCADTooltipPoint={clientX:e.clientX,clientY:e.clientY};if(tip.style.display==='block')placeTip(S.__iCADTooltipPoint)});
document.body.addEventListener('mouseout',e=>{const t=e.target.closest('[data-tip]');if(!t)return;if(e.relatedTarget&&t.contains(e.relatedTarget))return;if(t===S.__iCADTooltipTarget)C.__iCADHideTooltip()});
function resize(){S.W=wrap.clientWidth;S.H=wrap.clientHeight;canvas.width=S.W*dpr;canvas.height=S.H*dpr;canvas.style.width=S.W+'px';canvas.style.height=S.H+'px';ctx.setTransform(dpr,0,0,dpr,0,0);updateCompactMode();if(typeof R.draw==='function')R.draw()}S.resizeRaf = 0;function scheduleResize(){cancelAnimationFrame(S.resizeRaf);S.resizeRaf=requestAnimationFrame(()=>{S.resizeRaf=0;resize()})}addEventListener('resize',scheduleResize,{passive:true});
function scr(p){if(S.viewportRenderTarget)return C.viewportModelScr(p,S.viewportRenderTarget);if(S.currentSpace==='LAYOUT'&&S.viewportEdit)return C.viewportModelScr(p,C.currentViewport());return{x:p.x*S.view.s+S.view.x,y:p.y*S.view.s+S.view.y}}function wrd(x,y){if(S.currentSpace==='LAYOUT'&&S.viewportEdit)return C.viewportModelWrd(x,y,C.currentViewport());return{x:(x-S.view.x)/S.view.s,y:(y-S.view.y)/S.view.s}}function dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}function spaceLabel(){return S.viewportEdit?'MSPACE':S.currentSpace}function log(t){hist.textContent='指令: '+t;note.textContent=t}
function snapGrid(p){if(!S.flags.SNAP)return p;return typeof G.navGridPoint==='function'?G.navGridPoint(p):{x:Math.round(p.x/S.grid)*S.grid,y:Math.round(p.y/S.grid)*S.grid}}

const osnapLabels={ENDPOINT:'端點',MIDPOINT:'中點',CENTER:'中心點',NODE:'節點',QUADRANT:'四分點',INTERSECTION:'交點',EXTENSION:'延伸',PERP:'垂直點',GEOCENTER:'幾何中心',INSERTSNAP:'插入點',TANGENT:'相切點',NEAREST:'最近點',APPINT:'外觀交點',PARALLEL:'平行'};
const osnapTypeMap={END:'ENDPOINT',MID:'MIDPOINT',CEN:'CENTER',NODE:'NODE',QUAD:'QUADRANT',INT:'INTERSECTION',EXT:'EXTENSION',PERP:'PERP',TAN:'TANGENT',NEA:'NEAREST',APP:'APPINT',PAR:'PARALLEL',INS:'INSERTSNAP',GCE:'GEOCENTER'};
function loadCadTrackingSettings(){
  try{
    const saved=JSON.parse(icadStorage.getItem(storageKeys.cadStatus)||'{}');
    if(saved.flags){for(const k of ['OSNAP','POLAR','OTRACK'])if(typeof saved.flags[k]==='boolean')S.flags[k]=saved.flags[k]}
    if(saved.polarSettings)Object.assign(S.polarSettings,saved.polarSettings);
    if(saved.draftingAppSettings)Object.assign(draftingAppSettings,saved.draftingAppSettings);
    if(Number.isFinite(Number(draftingAppSettings.polarAngle)))S.polarSettings.angle=Number(draftingAppSettings.polarAngle);
    /* One-shot Object Snap modifiers are transient and never survive reload. */
    S.osnapMode='PERSISTENT';
  }catch(e){/* 合理忽略：可選設定/中繼資料解析，失敗用預設值 */}
  try{const saved=JSON.parse(icadStorage.getItem(storageKeys.osnapSettings)||'{}');S.osnapSettings={...yuanOsnapPreset,...saved}}catch(e){S.osnapSettings={...yuanOsnapPreset}}
  draftingAppSettings.aperturePx=Math.max(1,Math.min(50,Number(draftingAppSettings.aperturePx)||12));
  S.polarSettings.angle=Math.max(.0001,Number(S.polarSettings.angle)||45);draftingAppSettings.polarAngle=S.polarSettings.angle;
  if(typeof C.snapMagnetConfig!=='undefined'){C.snapMagnetConfig.acquirePx=draftingAppSettings.aperturePx;C.snapMagnetConfig.releasePx=Math.max(draftingAppSettings.aperturePx+4,Math.round(draftingAppSettings.aperturePx*1.5))}
}
function saveCadTrackingSettings(){try{
  draftingAppSettings.polarAngle=Math.max(.0001,Number(S.polarSettings.angle)||45);
  const overrideState=window.__iCAD_OSNAP_OVERRIDE_PERSISTENCE_STATE__?.(),persistentOsnap=overrideState?.active?!!overrideState.flagsOSNAP:!!S.flags.OSNAP;
  icadStorage.setItem(storageKeys.cadStatus,JSON.stringify({flags:{OSNAP:persistentOsnap,POLAR:!!S.flags.POLAR,OTRACK:!!S.flags.OTRACK},polarSettings:{angle:draftingAppSettings.polarAngle},draftingAppSettings,osnapMode:'PERSISTENT'}));
  icadStorage.setItem(storageKeys.osnapSettings,JSON.stringify(S.osnapSettings))
}catch(e){window.__iCAD_ERROR_CHANNEL_V1__?.report('004-02-grammar-shell-mode:254',e)}}
function updateStatusToggles(){['GRID','SNAP','ORTHO','POLAR','OSNAP','OTRACK'].forEach(k=>$('#'+k)?.classList.toggle('active',!!S.flags[k]));document.querySelector('.polar-split')?.classList.toggle('active',!!S.flags.POLAR);document.querySelector('.osnap-split')?.classList.toggle('active',!!S.flags.OSNAP);}
function osnapSettingAllows(type){const k=osnapTypeMap[type]||type;return !!S.osnapSettings[k]}
function resetOsnapToYuanPreset(){S.osnapSettings={...yuanOsnapPreset};S.osnapMode='PERSISTENT';S.flags.OSNAP=true;saveCadTrackingSettings();R.updateStatusToggles();R.renderOsnapPanel();log('OSNAP preset: Yuan CAD')}
function renderOsnapPanel(x=null,y=null){
  if(!osnapPanel)return;
  const keys=['ENDPOINT','MIDPOINT','CENTER','NODE','QUADRANT','INTERSECTION','EXTENSION','PERP','GEOCENTER','INSERTSNAP','TANGENT','NEAREST','APPINT','PARALLEL'];
  osnapPanel.innerHTML=`<div class="panel-title">物件鎖點設定｜常駐 OSNAP</div><div class="panel-grid">${keys.map(k=>`<label><input type="checkbox" data-osnap-key="${k}" ${S.osnapSettings[k]?'checked':''}> ${osnapLabels[k]||k}</label>`).join('')}</div><div class="panel-actions"><button data-osnap-act="yuan">Yuan</button><button data-osnap-act="all">全選</button><button data-osnap-act="none">清除</button><button data-osnap-act="close">關閉</button></div>`;
  osnapPanel.querySelectorAll('[data-osnap-key]').forEach(ch=>ch.addEventListener('change',()=>{S.osnapSettings[ch.dataset.osnapKey]=ch.checked;S.osnapMode='PERSISTENT';S.flags.OSNAP=true;saveCadTrackingSettings();R.updateStatusToggles();log('OSNAP setting: '+Object.keys(S.osnapSettings).filter(k=>S.osnapSettings[k]).join(' / '))}));
  osnapPanel.querySelectorAll('[data-osnap-act]').forEach(b=>b.addEventListener('click',()=>{const a=b.dataset.osnapAct;if(a==='yuan')resetOsnapToYuanPreset();if(a==='all'){Object.keys(S.osnapSettings).forEach(k=>S.osnapSettings[k]=true);saveCadTrackingSettings();R.renderOsnapPanel();log('OSNAP: all persistent modes on')}if(a==='none'){Object.keys(S.osnapSettings).forEach(k=>S.osnapSettings[k]=false);saveCadTrackingSettings();R.renderOsnapPanel();log('OSNAP: persistent modes cleared')}if(a==='close')closeOsnapPanel()}));
  if(x!==null&&y!==null){osnapPanel.style.left=Math.max(4,Math.min(x,window.innerWidth-270))+'px';osnapPanel.style.top=Math.max(4,Math.min(y,window.innerHeight-360))+'px'}
  osnapPanel.style.display='block';
}
function openOsnapPanel(e){e?.preventDefault?.();e?.stopPropagation?.();R.renderOsnapPanel(e?.clientX||window.innerWidth-290,e?.clientY||window.innerHeight-260)}
function closeOsnapPanel(){if(osnapPanel)osnapPanel.style.display='none'}
function temporaryTrackingCanArm(){try{const C=window.__iCAD_COMMAND_INTERACTION_V05__||window.__iCAD_COMMAND_INTERACTION_V01__,st=C?.state,p=st?.prompt,t=String(p?.inputType||'').toLowerCase();if(st?.active)return ['point','point-or-angle','distance-or-point','angle-or-point'].includes(t);return typeof v31ExpectsPoint==='function'&&v31ExpectsPoint()}catch(e){return false}}
function clearTemporaryTrackingPoint(reason='clear'){const had=!!S.draftingTransient.temporaryTrackingArmed||!!S.draftingTransient.temporaryTrackingPoint;S.draftingTransient.temporaryTrackingArmed=false;S.draftingTransient.temporaryTrackingPoint=null;S.osnapTrackPoints=S.osnapTrackPoints.filter(t=>!t.temporary);if(had){showTrackGuides?.(null)}return had}
function beginTemporaryTrackingPoint(){if(!temporaryTrackingCanArm()){clearTemporaryTrackingPoint('not-point-prompt');log('TT: available only while a command is requesting a point');return false}clearTemporaryTrackingPoint('rearm');S.draftingTransient.temporaryTrackingArmed=true;log('TT: specify temporary tracking point');return true}
function acceptTemporaryTrackingPoint(p){if(!S.draftingTransient.temporaryTrackingArmed||!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))return false;const q={x:Number(p.x),y:Number(p.y)};S.draftingTransient.temporaryTrackingArmed=false;S.draftingTransient.temporaryTrackingPoint=C.cloneObj(q);S.osnapTrackPoints=S.osnapTrackPoints.filter(t=>!t.temporary);S.osnapTrackPoints.push({key:`TT|${q.x.toFixed(6)},${q.y.toFixed(6)}`,p:C.cloneObj(q),type:'TT',entity:-1,at:Date.now(),temporary:true});S.temp=null;S.ghost=null;showTrackGuides?.(null);R.draw?.();log(`TT: temporary tracking point ${q.x.toFixed(4)}, ${q.y.toFixed(4)}`);return true}
function rememberOsnapTrack(s){
  if(!s?.pt)return;C.draftingRegisterExtensionSource(s);if(!S.flags.OTRACK)return;const p=s.pt,key=`${p.x.toFixed(6)},${p.y.toFixed(6)}`;const now=Date.now(),old=S.osnapTrackPoints.find(t=>t.key===key);if(old){old.at=now;old.type=s.type;return}S.osnapTrackPoints.push({key,p:C.cloneObj(p),type:s.type,entity:s.entity,at:now});if(S.osnapTrackPoints.length>7)S.osnapTrackPoints.shift()
}
function applyObjectTrack(p){
  const temporaryActive=!!S.draftingTransient.temporaryTrackingPoint;if((!S.flags.OTRACK&&!temporaryActive)||!S.osnapTrackPoints.length)return null;let best=null,bd=Math.max(2,Number(draftingAppSettings.aperturePx)||12)/Math.max(.001,S.view.s),now=Date.now();S.osnapTrackPoints=S.osnapTrackPoints.filter(t=>now-t.at<18000);
  const consider=(pt,type,axis,origin,d)=>{if(d<bd){bd=d;best={pt,type,axis,origin}}};
  for(const t of S.osnapTrackPoints){const dx=Math.abs(p.x-t.p.x),dy=Math.abs(p.y-t.p.y);consider({x:t.p.x,y:p.y},'OTRACK X','x',t.p,dx);consider({x:p.x,y:t.p.y},'OTRACK Y','y',t.p,dy);
    if(S.flags.POLAR&&(Number(draftingAppSettings.polarMode)||0)&2){const u0=S.currentSpace==='LAYOUT'&&!S.viewportEdit?t.p:G.navWorldToUcs(t.p),u=S.currentSpace==='LAYOUT'&&!S.viewportEdit?p:G.navWorldToUcs(p),inc=Math.max(.0001,Number(S.polarSettings.angle)||45),a=Math.atan2(u.y-u0.y,u.x-u0.x),deg=a*180/Math.PI,near=Math.round(deg/inc)*inc,r=Math.hypot(u.x-u0.x,u.y-u0.y),rad=near*Math.PI/180,qU={x:u0.x+Math.cos(rad)*r,y:u0.y+Math.sin(rad)*r},q=S.currentSpace==='LAYOUT'&&!S.viewportEdit?qU:G.navUcsToWorld(qU),d=dist(p,q);consider(q,`OTRACK ${((near%360)+360)%360}°`,'polar',t.p,d)}
  }return best
}
function applyPolarTrack(p){if(typeof G.navPolarTrack==='function')return G.navPolarTrack(p);if(!S.flags.POLAR||!S.basePoint)return null;const dx=p.x-S.basePoint.x,dy=p.y-S.basePoint.y,r=Math.hypot(dx,dy);if(r<1e-6)return null;const inc=Math.max(1,Number(S.polarSettings.angle)||45),ang=Math.atan2(dy,dx),deg=(ang*180/Math.PI+360)%360,near=Math.round(deg/inc)*inc,diff=Math.abs(((deg-near+540)%360)-180);if(diff>7.5)return null;const a=near*Math.PI/180;return {pt:{x:S.basePoint.x+Math.cos(a)*r,y:S.basePoint.y+Math.sin(a)*r},type:`POLAR ${near%360}°`,angle:near%360}}
function showTrackGuides(info){if(!trackx||!tracky)return;trackx.style.display=tracky.style.display='none';trackx.style.left='0';trackx.style.width='100%';trackx.style.transform='';trackx.style.transformOrigin='50% 50%';tracky.style.top='0';tracky.style.height='100%';if(!info)return;const pt=scr(info.origin||info.pt);if(info.axis==='x'){tracky.style.left=pt.x+'px';tracky.style.display='block'}else if(info.axis==='y'){trackx.style.top=pt.y+'px';trackx.style.display='block'}else if(info.axis==='parallel'&&info.direction){const d=info.direction,a=Math.atan2(Number(d.y)||0,Number(d.x)||0),span=Math.max(200,Math.hypot(wrap.clientWidth||0,wrap.clientHeight||0)*2);trackx.style.left=(pt.x-span/2)+'px';trackx.style.top=pt.y+'px';trackx.style.width=span+'px';trackx.style.transform=`rotate(${a}rad)`;trackx.style.display='block'}}


const namedColors={WHITE:'#ffffff',BLACK:'#000000',RED:'#ff3b30',GREEN:'#34c759',BLUE:'#0a84ff',CYAN:'#64d2ff',YELLOW:'#ffd60a',MAGENTA:'#ff2d55',ORANGE:'#ff9f0a',GRAY:'#8e8e93',GREY:'#8e8e93',PAPER:'#f4f1e8',INK:'#111111'};
const posterPalettes={
  MONO:['#ffffff','#d9d9d9','#8e8e93','#333333','#000000'],
  BLUEPRINT:['#7fc7ff','#1e8dd6','#0a2a43','#ffffff','#ffd660'],
  POSTER:['#ff3b30','#ff9f0a','#ffd60a','#34c759','#0a84ff','#ff2d55'],
  PAPER:['#f4f1e8','#e7dcc7','#c9daf8','#cfe2f3','#222222'],
  MUSEUM:['#f7f4ec','#ded7c6','#9aa6b2','#2b2b2b','#b4573f']
};
function normalizeColor(v){
  let s=String(v||'').trim(); if(!s)return null;
  const u=s.toUpperCase();
  if(['BYLAYER','BYL'].includes(u))return 'BYLAYER';
  if(['BYBLOCK','BYB'].includes(u))return 'BYBLOCK';
  if(namedColors[u])return namedColors[u];
  if(/^#?[0-9A-F]{6}$/i.test(s))return s.startsWith('#')?s:'#'+s;
  if(/^rgb\(/i.test(s)||/^rgba\(/i.test(s))return s;
  return null;
}
function layerRecord(name){name=String(name||S.layers.current||'0').toUpperCase();return S.layers.items[name]||S.layers.items['0']}
function resolveColor(v,o=null,context=null){const r=window.__iCAD_EFFECTIVE_PROPERTY_RESOLVER__;if(r)return r.resolveEffectiveColor(o||{color:v,layer:S.layers.current},context||o?._blockContext||null,{value:v});const n=normalizeColor(v);if(n&&n!=='BYLAYER'&&n!=='BYBLOCK')return n;if(o){const l=layerRecord(C.ensureObjectLayer(o));return l.color||'#ffffff'}const l=layerRecord(S.layers.current||'0');return l.color||'#ffffff'}
function objectColor(o){
  const c=resolveColor(o?.color||'BYLAYER',o);
  if(S.viewportRenderTarget&&S.currentSpace==='LAYOUT'&&/^#(?:fff|ffffff)$/i.test(String(c)))return '#111111';
  return c;
}
function resolveLineweight(o,context=null){const r=window.__iCAD_EFFECTIVE_PROPERTY_RESOLVER__;if(r)return r.resolveEffectiveLineweight(o,context||o?._blockContext||null);let v=o?.lw;if(v==='BYLAYER'||v==='BYBLOCK'||v===undefined||v===null){v=layerRecord(C.ensureObjectLayer(o)).lineweight||1}v=parseFloat(v);return Number.isFinite(v)&&v>0?v:1}
function resolveLineType(o,context=null){const r=window.__iCAD_EFFECTIVE_PROPERTY_RESOLVER__;if(r)return r.resolveEffectiveLinetype(o,context||o?._blockContext||null);let v=String(o?.linetype||S.state.linetype||'CONTINUOUS').toUpperCase();if(v==='BYLAYER'||v==='BYBLOCK')v=layerRecord(C.ensureObjectLayer(o)).linetype||'CONTINUOUS';return v}
function lineTypeDash(type,scale=1){const k=Math.max(1,scale||1);type=String(type||'CONTINUOUS').toUpperCase();if(['DASH','DASHED'].includes(type))return [8*k,5*k];if(['DOT','DOTTED'].includes(type))return [1*k,5*k];if(['CENTER','CENTER2'].includes(type))return [14*k,4*k,3*k,4*k];if(['PHANTOM'].includes(type))return [16*k,4*k,3*k,4*k,3*k,4*k];if(['HIDDEN','HIDDEN2'].includes(type))return [6*k,4*k];if(['DASHDOT','DASHDOT2'].includes(type))return [12*k,4*k,1*k,4*k];return []}
function effectiveLtscale(){const n=Number(S.state?.ltscale);return Number.isFinite(n)&&n>0?n:1}
function applyLineType(rc,o,scale=1){const dash=lineTypeDash(R.resolveLineType(o),scale*effectiveLtscale());rc.setLineDash(dash)}
function updateTopbarProps(){
  const col=resolveColor(S.state.color||'BYLAYER');
  const chip=$('#TOP_COLOR_CHIP'),txt=$('#TOP_COLOR_TEXT');
  if(chip)chip.style.background=col;
  if(txt)txt.textContent=(String(S.state.color).toUpperCase()==='BYLAYER')?'ByL':col.replace('#','').slice(0,3).toUpperCase();
}
function applyDefaults(o){if(!o)return o;if(!o.color)o.color=S.state.color||'BYLAYER';if(o.lw===undefined||o.lw===null)o.lw=S.state.lw||'BYLAYER';if(!o.linetype)o.linetype=S.state.linetype||'BYLAYER';C.ensureObjectLayer(o);return o}
function currentPropertyTx(label,fn){historyPrepare(label);try{fn();R.historyCommit()}catch(e){historyRollback();throw e}R.updateTopbarProps();R.draw()}
function setCurrentColor(v){const c=normalizeColor(v);if(!c){log(`COLOR current ${S.state.color}. Use COLOR RED / #336699 / BYLAYER`);return false}if(String(S.state.color)===String(c))return true;currentPropertyTx('Current Color',()=>{S.state.color=c});log('COLOR current: '+c);return true}
function setCurrentLineweight(v){let next;if(!v||String(v).toUpperCase()==='BYLAYER')next='BYLAYER';else{const n=parseFloat(v);if(!Number.isFinite(n)||n<0){log('LINEWEIGHT: use LW 0 / 0.25 / 0.5 / 1 / 2 / 3 / BYLAYER');return false}next=Math.min(20,n)}if(String(S.state.lw)===String(next))return true;currentPropertyTx('Current Lineweight',()=>{S.state.lw=next});log('LINEWEIGHT current: '+S.state.lw);return true}
function setCurrentLineType(v){let u=String(v||'').toUpperCase();if(!u){log(`LINETYPE current ${S.state.linetype}. Use CONTINUOUS / DASHED / CENTER / DOT / PHANTOM / BYLAYER`);return false}let next;if(u==='BYLAYER')next='BYLAYER';else if(['CONTINUOUS','DASHED','DASH','CENTER','DOT','DOTTED','PHANTOM'].includes(u))next=(u==='DASH'?'DASHED':u==='DOTTED'?'DOT':u);else{log('LINETYPE: use CONTINUOUS / DASHED / CENTER / DOT / PHANTOM');return false}if(String(S.state.linetype)===String(next))return true;currentPropertyTx('Current Linetype',()=>{S.state.linetype=next});log('LINETYPE current: '+S.state.linetype);return true}
function propertiesInfo(){
  const sel=[...S.selected].filter(i=>S.objects[i]);
  if(!sel.length){log(`PROPERTIES current: layer ${S.layers.current}, color ${S.state.color}, lw ${S.state.lw}, linetype ${S.state.linetype}, space ${spaceLabel()}`);return}
  const types=[...new Set(sel.map(i=>S.objects[i].type))].join('/');
  const layersUsed=[...new Set(sel.map(i=>C.ensureObjectLayer(S.objects[i])))].join('/');
  log(`PROPERTIES selected ${sel.length}: ${types}, layer ${layersUsed}, current color ${S.state.color}, lw ${S.state.lw}, linetype ${S.state.linetype}`);
}

function isLayoutObjectEditing(){return S.currentSpace==='LAYOUT'&&!S.viewportEdit}
function currentLayoutObjects(){const lay=R.getActiveLayout();if(!Array.isArray(lay.layoutObjects))lay.layoutObjects=[];return lay.layoutObjects}
function activeEditObjects(){return isLayoutObjectEditing()?currentLayoutObjects():S.objects}
function activeObjectAt(i){return activeEditObjects()[i]}
function activeObjectCount(){return activeEditObjects().length}
function activeSelectionLabel(){return isLayoutObjectEditing()?'layout object':'object'}
function activeHit(p){return isLayoutObjectEditing()?C.hitLayoutObject(p):C.hit(p)}
function activeSelectedObjects(){const arr=activeEditObjects();return [...S.selected].filter(i=>arr[i]).map(i=>arr[i])}
function eraseObjectProtected(o){if(!o)return true;const lr=layerRecord(C.ensureObjectLayer(o));return R.isObjectLocked(o)||lr?.frozen===true||lr?.visible===false}
function eraseActiveSelection(label='ERASE'){
 const arr=activeEditObjects(),ids=[...new Set([...S.selected].map(Number).filter(i=>Number.isInteger(i)&&i>=0&&i<arr.length))],erasable=[],blocked=[];
 for(const i of ids){const o=arr[i];(eraseObjectProtected(o)?blocked:erasable).push(i)}
 if(!erasable.length){if(blocked.length)log(`ERASE: ${blocked.length} protected object(s) not erased`);else log('ERASE: no objects selected');R.draw();return{erased:0,blocked:blocked.length}}
 historyPrepare(label);
 for(const i of erasable.sort((a,b)=>b-a))arr.splice(i,1);
 S.selected.clear();S.selectionCycle={x:NaN,y:NaN,indices:[],cursor:0,time:0};S.modelGripHover=null;S.modelGripDrag=null;S.layoutGripDrag=null;S.v31GripSession=null;
 if(typeof v313ClearHot==='function')v313ClearHot();
 if(S.lastCreatedIndex>=arr.length)S.lastCreatedIndex=arr.length-1;
 R.historyCommit();R.draw();log(`ERASE: ${erasable.length} erased${blocked.length?` / ${blocked.length} protected`:''}`);
 return{erased:erasable.length,blocked:blocked.length}
}
function eraseSelectHit(i){
 const arr=activeEditObjects();if(!Number.isInteger(i)||i<0||i>=arr.length){log('ERASE: select objects / Enter to finish');return false}
 if(eraseObjectProtected(arr[i])){log('ERASE: object or layer protected');return false}
 S.selected.add(i);R.draw();log(`ERASE: ${S.selected.size} selected / Enter or Space to erase`);return true
}
function propertyAdapter(){return window.__iCAD_PROPERTIES_ADAPTER_V01__||window.__iCAD_OBJECT_MANAGEMENT_V01__?.propertiesAdapter||null}
function applyCurrentPropertiesToSelected(){const a=propertyAdapter();if(!a){log('APPLYPROP: canonical PropertiesAdapter unavailable');return false}const r=a.applyMany({color:S.state.color,lineweight:S.state.lw,linetype:S.state.linetype});log(r.ok?`APPLYPROP: ${r.objects} ${activeSelectionLabel()}(s) updated`:`APPLYPROP: ${r.error}`);return !!r.ok}
function makeSelectedByLayer(){if(!S.selected.size){if(S.state.color==='BYLAYER'&&S.state.linetype==='BYLAYER'&&S.state.lw==='BYLAYER')return true;currentPropertyTx('Current ByLayer',()=>{S.state.color='BYLAYER';S.state.linetype='BYLAYER';S.state.lw='BYLAYER'});log('BYLAYER: current color/linetype/lineweight set to ByLayer');return true}const a=propertyAdapter();if(!a){log('BYLAYER: canonical PropertiesAdapter unavailable');return false}const r=a.applyMany({color:'BYLAYER',linetype:'BYLAYER',lineweight:'BYLAYER'});log(r.ok?`BYLAYER: ${r.objects} ${activeSelectionLabel()}(s) set to ByLayer`:`BYLAYER: ${r.error}`);return !!r.ok}
function setSelectedColor(v){const c=normalizeColor(v);if(!c){log('SELCOLOR: use RED / #336699 / BYLAYER');return false}const a=propertyAdapter();if(!a){log('SELCOLOR: canonical PropertiesAdapter unavailable');return false}const r=a.apply('color',c);log(r.ok?`SELCOLOR ${c}: ${r.changed} property change(s)`:`SELCOLOR: ${r.error}`);return !!r.ok}
function setSelectedLineweight(v){const next=(!v||String(v).toUpperCase()==='BYLAYER')?'BYLAYER':Number(v);if(next!=='BYLAYER'&&(!Number.isFinite(next)||next<0)){log('SELLW: use 0 / 0.25 / 0.5 / 1 / BYLAYER');return false}const a=propertyAdapter();if(!a){log('SELLW: canonical PropertiesAdapter unavailable');return false}const r=a.apply('lineweight',next);log(r.ok?`SELLW ${next}: ${r.changed} property change(s)`:`SELLW: ${r.error}`);return !!r.ok}
function setTextSize(v){const n=parseFloat(v);if(!Number.isFinite(n)||n<=0){log(`TEXTSIZE current ${S.state.textSize||22}`);return}S.state.textSize=Math.min(500,n);const arr=activeEditObjects();let c=0;S.selected.forEach(i=>{if(arr[i]&&(arr[i].type==='text'||arr[i].type==='mtext'||arr[i].type==='leader'||arr[i].type==='dimension')){arr[i].size=S.state.textSize;c++}});R.draw();log(`TEXTSIZE ${S.state.textSize}${c?` applied to ${c}`:''}`)}
function setTextAlign(v){const a=String(v||'').toLowerCase();if(!['left','center','right'].includes(a)){log(`TEXTALIGN current ${S.state.textAlign||'left'}; use LEFT / CENTER / RIGHT`);return}S.state.textAlign=a;const arr=activeEditObjects();let n=0;S.selected.forEach(i=>{if(arr[i]&&(arr[i].type==='text'||arr[i].type==='mtext')){arr[i].align=a;n++}});R.draw();log(`TEXTALIGN ${a.toUpperCase()}${n?` applied to ${n}`:''}`)}
function setTextFont(v){let f=String(v||'').trim();if(!f){log(`TEXTFONT current ${S.state.textFont||'Arial'}`);return}f=f.replace(/^['\"]|['\"]$/g,'');S.state.textFont=f;const arr=activeEditObjects();let n=0;S.selected.forEach(i=>{if(arr[i]&&(arr[i].type==='text'||arr[i].type==='mtext'||arr[i].type==='leader'||arr[i].type==='dimension')){arr[i].font=f;n++}});R.draw();log(`TEXTFONT ${f}${n?` applied to ${n}`:''}`)}
function editSelectedText(){const arr=activeEditObjects(),idx=[...S.selected].filter(i=>arr[i]&&(['text','mtext','leader','dimension'].includes(arr[i].type)));if(!idx.length){log('TEXTEDIT: select text, mtext, leader or dimension');return}const o=arr[idx[0]],t=prompt('Edit text',o.text||'');if(t!==null){o.text=t;R.draw();log('TEXTEDIT updated')}}
function setDimPrecision(v){const n=parseInt(v);if(!Number.isFinite(n)||n<0||n>6){log(`DIMPREC current ${S.state.dimPrecision??2}`);return}S.state.dimPrecision=n;R.draw();log(`DIMPREC ${n}`)}

function addSelectionWithGroup(i){const arr=activeEditObjects(),o=arr[i];if(!o){S.selected.add(i);return}if(o.group){arr.forEach((x,idx)=>{if(x&&x.group===o.group)S.selected.add(idx)});return}S.selected.add(i)}
function selectedBBox(){const arr=activeEditObjects();const boxes=[...S.selected].filter(i=>arr[i]).map(i=>R.bbox(arr[i]));if(!boxes.length)return null;return boxes.reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)}))}
function alignSelected(kind){const arr=activeEditObjects(),bb=selectedBBox();if(!bb){log('ALIGN: select objects first');return}let n=0;S.selected.forEach(i=>{const o=arr[i];if(!o||R.isObjectLocked(o))return;const b=R.bbox(o);let dx=0,dy=0;if(kind==='LEFT')dx=bb.minx-b.minx;if(kind==='CENTER')dx=(bb.minx+bb.maxx)/2-(b.minx+b.maxx)/2;if(kind==='RIGHT')dx=bb.maxx-b.maxx;if(kind==='TOP')dy=bb.miny-b.miny;if(kind==='MIDDLE')dy=(bb.miny+bb.maxy)/2-(b.miny+b.maxy)/2;if(kind==='BOTTOM')dy=bb.maxy-b.maxy;R.moveObj(o,dx,dy);n++});R.draw();log(`ALIGN ${kind}: ${n} ${activeSelectionLabel()}(s)`)}
function distributeSelected(axis){const arrObj=activeEditObjects();const arr=[...S.selected].filter(i=>arrObj[i]).map(i=>({i,b:R.bbox(arrObj[i])}));if(arr.length<3){log('DISTRIBUTE: select 3+ objects');return}arr.sort((a,b)=>axis==='H'?((a.b.minx+a.b.maxx)-(b.b.minx+b.b.maxx)):((a.b.miny+a.b.maxy)-(b.b.miny+b.b.maxy)));const first=arr[0].b,last=arr[arr.length-1].b;const start=axis==='H'?(first.minx+first.maxx)/2:(first.miny+first.maxy)/2,end=axis==='H'?(last.minx+last.maxx)/2:(last.miny+last.maxy)/2,step=(end-start)/(arr.length-1);let n=0;arr.forEach((it,k)=>{const o=arrObj[it.i];if(R.isObjectLocked(o))return;const center=axis==='H'?(it.b.minx+it.b.maxx)/2:(it.b.miny+it.b.maxy)/2;const d=start+step*k-center;R.moveObj(o,axis==='H'?d:0,axis==='V'?d:0);n++});R.draw();log(`DISTRIBUTE ${axis}: ${n} ${activeSelectionLabel()}(s)`)}
function groupSelected(){const arr=activeEditObjects(),idx=[...S.selected].filter(i=>arr[i]);if(idx.length<2){log('GROUP: select 2+ objects');return}const id='G'+Date.now().toString(36);idx.forEach(i=>arr[i].group=id);R.draw();log(`GROUP: ${idx.length} ${activeSelectionLabel()}(s) grouped`)}
function ungroupSelected(){const arr=activeEditObjects();let groups=new Set([...S.selected].map(i=>arr[i]?.group).filter(Boolean)),n=0;arr.forEach(o=>{if(o&&groups.has(o.group)){delete o.group;n++}});R.draw();log(`UNGROUP: ${n} ${activeSelectionLabel()}(s)`)}
function setFillSelected(v){const c=normalizeColor(v||S.state.fill);if(!c||c==='BYLAYER'){log('FILL: use FILL RED / #336699 / NONE');return}S.state.fill=c;const arr=activeEditObjects();let n=0;S.selected.forEach(i=>{const o=arr[i];if(o&&!R.isObjectLocked(o)){o.fillColor=c;o.fill=true;n++}});R.draw();log(`FILL ${c}: ${n} ${activeSelectionLabel()}(s)`)}
function clearFillSelected(){const arr=activeEditObjects();let n=0;S.selected.forEach(i=>{const o=arr[i];if(o&&!R.isObjectLocked(o)){delete o.fillColor;o.fill=false;o.hatch=false;o.gradient=false;n++}});R.draw();log(`NOFILL: ${n} ${activeSelectionLabel()}(s)`)}
function applyPalette(name){const key=String(name||'').toUpperCase();if(!key){log('PALETTE: '+Object.keys(posterPalettes).join(' / '));return}const pal=posterPalettes[key];if(!pal){log('PALETTE: use '+Object.keys(posterPalettes).join(' / '));return}S.state.color=pal[0];S.state.fill=pal[1]||pal[0];R.updateTopbarProps();log(`PALETTE ${key}: current color ${S.state.color}, fill ${S.state.fill}`)}

function ltscaleStub(v=''){const raw=String(v??'').trim(),cur=effectiveLtscale();if(!raw){log(`LTSCALE current: ${cur}`);return cur}const n=Number(raw);if(!Number.isFinite(n)||n<=0){log('LTSCALE: enter a positive scale');return false}if(Math.abs(n-cur)<1e-12)return true;historyPrepare('Linetype Scale');try{S.state.ltscale=n;R.historyCommit()}catch(e){historyRollback();throw e}R.draw();log(`LTSCALE: ${n}`);return true}
function textStyleStub(){log(`TEXTSTYLE: current text size ${S.state.textSize||22}; use TEXTSIZE 18`) }
function dimStyleStub(){log('DIMSTYLE: dimension style reserved; MEASURE is active')}
function dimFmt(v){const p=Number.isFinite(S.state.dimPrecision)?S.state.dimPrecision:2;return Number(v||0).toFixed(p).replace(/\.0+$/,'').replace(/(\.\d*?)0+$/,'$1')}
function dimTextSize(o){return o.size||S.state.textSize||22}
function dimColor(o){return o.color||S.state.color||'BYLAYER'}
function isDimensionMode(m){return ['DIMLINEAR','DIMALIGNED','DIMANGULAR','DIMRADIUS','DIMDIAMETER','LEADER','CENTERMARK'].includes(m)}
function makeDimObject(kind,a,b,p,extra={}){return R.applyDefaults({type:'dimension',dim:kind,a:C.cloneObj(a),b:b?C.cloneObj(b):null,p:p?C.cloneObj(p):null,color:S.state.color,lw:S.state.lw,linetype:S.state.linetype,size:S.state.textSize||22,precision:S.state.dimPrecision??2,layer:S.layers.current,...extra})}
function perpUnit(a,b){const dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)||1;return {ux:dx/l,uy:dy/l,nx:-dy/l,ny:dx/l,l}}
function arrowHead(rc,tip,from,size=6){const ang=Math.atan2(tip.y-from.y,tip.x-from.x),a1=ang+Math.PI*.82,a2=ang-Math.PI*.82;rc.beginPath();rc.moveTo(tip.x,tip.y);rc.lineTo(tip.x+Math.cos(a1)*size,tip.y+Math.sin(a1)*size);rc.moveTo(tip.x,tip.y);rc.lineTo(tip.x+Math.cos(a2)*size,tip.y+Math.sin(a2)*size);rc.stroke()}
function drawTextAt(rc,text,p,size,color,align='center',font='Arial',angle=0){rc.save();rc.translate(p.x,p.y);rc.rotate(angle||0);rc.fillStyle=color;rc.font=`${Math.max(1,size)}px ${font||'Arial'}`;rc.textAlign=align;rc.textBaseline='middle';rc.fillText(String(text),0,0);rc.restore()}
function textAnchorOffset(text,size,align='left'){const w=String(text||'').length*size*.58;if(align==='center')return {neg:w/2,w};if(align==='right')return {neg:w,w};return {neg:0,w}}
function drawDimensionObject(o,hi=false){const col=hi?'#66aeea':objectColor(o), lw=Math.max(.5,R.resolveLineweight(o)*S.view.s), sz=(o.size||S.state.textSize||22)*S.view.s, arrow=Math.max(4,Math.min(10,sz*.45));ctx.save();ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=lw;ctx.setLineDash([]);if(o.dim==='linear'){const a=o.a,b=o.b,p=o.p||b,axis=o.axis||((Math.abs(b.x-a.x)>=Math.abs(b.y-a.y))?'H':'V');let A,B,ta;if(axis==='H'){A=scr({x:a.x,y:p.y});B=scr({x:b.x,y:p.y});let sa=scr(a),sb=scr(b);ctx.beginPath();ctx.moveTo(sa.x,sa.y);ctx.lineTo(A.x,A.y);ctx.moveTo(sb.x,sb.y);ctx.lineTo(B.x,B.y);ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.stroke();ta={x:(A.x+B.x)/2,y:A.y-sz*.65};drawTextAt(ctx,o.text||dimFmt(Math.abs(b.x-a.x)),ta,sz,col,'center',o.font||S.state.textFont)}else{A=scr({x:p.x,y:a.y});B=scr({x:p.x,y:b.y});let sa=scr(a),sb=scr(b);ctx.beginPath();ctx.moveTo(sa.x,sa.y);ctx.lineTo(A.x,A.y);ctx.moveTo(sb.x,sb.y);ctx.lineTo(B.x,B.y);ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.stroke();ta={x:A.x+sz*.65,y:(A.y+B.y)/2};drawTextAt(ctx,o.text||dimFmt(Math.abs(b.y-a.y)),ta,sz,col,'center',o.font||S.state.textFont,-Math.PI/2)}arrowHead(ctx,A,B,arrow);arrowHead(ctx,B,A,arrow)}
else if(o.dim==='aligned'){const a=o.a,b=o.b,p=o.p||b,u=perpUnit(a,b),off=(p.x-a.x)*u.nx+(p.y-a.y)*u.ny,d1={x:a.x+u.nx*off,y:a.y+u.ny*off},d2={x:b.x+u.nx*off,y:b.y+u.ny*off};let A=scr(d1),B=scr(d2),SA=scr(a),SB=scr(b);ctx.beginPath();ctx.moveTo(SA.x,SA.y);ctx.lineTo(A.x,A.y);ctx.moveTo(SB.x,SB.y);ctx.lineTo(B.x,B.y);ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.stroke();arrowHead(ctx,A,B,arrow);arrowHead(ctx,B,A,arrow);drawTextAt(ctx,o.text||dimFmt(u.l),{x:(A.x+B.x)/2,y:(A.y+B.y)/2-sz*.55},sz,col,'center',o.font||S.state.textFont,Math.atan2(B.y-A.y,B.x-A.x))}
else if(o.dim==='angle'){const v=o.v||o.a,a=o.a,b=o.b,p=o.p||a,r=Math.max(8,dist(v,p)),aa=Math.atan2(a.y-v.y,a.x-v.x),bb=Math.atan2(b.y-v.y,b.x-v.x);let end=bb,start=aa;while(end<start)end+=Math.PI*2;const V=scr(v),A=scr({x:v.x+Math.cos(start)*r,y:v.y+Math.sin(start)*r}),B=scr({x:v.x+Math.cos(end)*r,y:v.y+Math.sin(end)*r});ctx.beginPath();ctx.moveTo(V.x,V.y);ctx.lineTo(scr(a).x,scr(a).y);ctx.moveTo(V.x,V.y);ctx.lineTo(scr(b).x,scr(b).y);ctx.arc(V.x,V.y,r*S.view.s,start,end);ctx.stroke();const ang=(end-start)*180/Math.PI,mid=(start+end)/2;drawTextAt(ctx,o.text||`${dimFmt(ang)}°`,{x:V.x+Math.cos(mid)*r*S.view.s*1.15,y:V.y+Math.sin(mid)*r*S.view.s*1.15},sz,col,'center',o.font||S.state.textFont)}
else if(o.dim==='radius'||o.dim==='diameter'){const c=o.c||o.a,r=o.r||dist(c,o.p||o.b),p=o.p||{x:c.x+r,y:c.y},C=scr(c),P=scr(p);ctx.beginPath();ctx.moveTo(C.x,C.y);ctx.lineTo(P.x,P.y);ctx.stroke();arrowHead(ctx,P,C,arrow);const label=o.text||(o.dim==='diameter'?`Ø${dimFmt(r*2)}`:`R${dimFmt(r)}`);drawTextAt(ctx,label,{x:(C.x+P.x)/2+sz*.25,y:(C.y+P.y)/2-sz*.25},sz,col,'left',o.font||S.state.textFont)}ctx.restore()}
function drawLeaderObject(o,hi=false){const col=hi?'#66aeea':objectColor(o),sz=(o.size||S.state.textSize||22)*S.view.s,a=scr(o.a),b=scr(o.b);ctx.save();ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=Math.max(.5,R.resolveLineweight(o)*S.view.s);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(b.x+sz*2,b.y);ctx.stroke();arrowHead(ctx,a,b,Math.max(5,sz*.42));drawTextAt(ctx,o.text||'NOTE',{x:b.x+sz*2.2,y:b.y-sz*.15},sz,col,'left',o.font||S.state.textFont);ctx.restore()}
function drawCenterMarkObject(o,hi=false){window.__iCAD_DIMENSION_V01__?.recomputeCenterMark?.(o,true);const col=hi?'#66aeea':objectColor(o),c=scr(o.c),r=Math.max(5,Math.min(16,(o.r||20)*S.view.s*.25));ctx.save();ctx.strokeStyle=col;ctx.lineWidth=Math.max(.5,R.resolveLineweight(o)*S.view.s);ctx.beginPath();ctx.moveTo(c.x-r,c.y);ctx.lineTo(c.x+r,c.y);ctx.moveTo(c.x,c.y-r);ctx.lineTo(c.x,c.y+r);ctx.stroke();ctx.restore()}
function dimensionBBox(o){let pts=[];['a','b','p','c','v'].forEach(k=>{if(o[k])pts.push(o[k])});if(o.dim==='radius'||o.dim==='diameter'){const c=o.c||o.a,r=o.r||0;pts.push({x:c.x-r,y:c.y-r},{x:c.x+r,y:c.y+r})}if(!pts.length)return {minx:0,miny:0,maxx:0,maxy:0};return {minx:Math.min(...pts.map(p=>p.x))-10,miny:Math.min(...pts.map(p=>p.y))-10,maxx:Math.max(...pts.map(p=>p.x))+10,maxy:Math.max(...pts.map(p=>p.y))+10}}
function hitDimension(o,p,tol=7/S.view.s){const b=R.dimensionBBox(o);return p.x>=b.minx-tol&&p.x<=b.maxx+tol&&p.y>=b.miny-tol&&p.y<=b.maxy+tol}
function updateDimensionPreview(p){if(!isDimensionMode(S.mode)||!S.dimPoints)return false;const pts=S.dimPoints;if((S.mode==='DIMLINEAR'||S.mode==='DIMALIGNED')&&pts.length===2){const axis=Math.abs(pts[1].x-pts[0].x)>=Math.abs(pts[1].y-pts[0].y)?'H':'V';S.temp=R.makeDimObject(S.mode==='DIMLINEAR'?'linear':'aligned',pts[0],pts[1],p,{axis});R.draw();return true}if(S.mode==='DIMANGULAR'&&pts.length===2){S.temp=R.makeDimObject('angle',pts[1],p,p,{v:pts[0],a:pts[1],b:p});R.draw();return true}if(S.mode==='LEADER'&&pts.length===1){S.temp={type:'leader',a:C.cloneObj(pts[0]),b:C.cloneObj(p),text:'NOTE',color:S.state.color,lw:S.state.lw,linetype:S.state.linetype,size:S.state.textSize||22,layer:S.layers.current};R.draw();return true}return false}
function dimensionAtPoint(p){if(S.mode==='CENTERMARK'){const i=C.hit(p),o=S.objects[i];if(i<0||!o||!['circle','arc'].includes(o.type)){log('CENTERMARK: select circle / arc');return}const ad=o.type==='arc'?C.arcData(o):null,c=o.type==='circle'?o.c:ad?.c,r=o.type==='circle'?o.r:ad?.r;if(!c){log('CENTERMARK: invalid arc');return}S.objects.push(R.applyDefaults({type:'centermark',c:C.cloneObj(c),r,color:S.state.color,lw:S.state.lw,linetype:S.state.linetype,layer:S.layers.current}));S.selected.clear();S.selected.add(S.objects.length-1);R.draw();log('CENTERMARK placed');return}
  if(S.mode==='DIMRADIUS'||S.mode==='DIMDIAMETER'){const i=C.hit(p),o=S.objects[i];if(i<0||!o||!['circle','arc'].includes(o.type)){log(`${S.mode}: select circle / arc`);return}const ad=o.type==='arc'?C.arcData(o):null,c=o.type==='circle'?o.c:ad?.c,r=o.type==='circle'?o.r:ad?.r;if(!c){log(`${S.mode}: invalid arc`);return}const pp={x:c.x+r*.92,y:c.y-r*.38};S.objects.push(R.applyDefaults({type:'dimension',dim:S.mode==='DIMDIAMETER'?'diameter':'radius',c:C.cloneObj(c),r,p:pp,color:S.state.color,lw:S.state.lw,linetype:S.state.linetype,size:S.state.textSize||22,layer:S.layers.current}));S.selected.clear();S.selected.add(S.objects.length-1);R.draw();log(`${S.mode} placed`);return}
  if(!S.dimPoints)S.dimPoints=[];S.dimPoints.push(C.cloneObj(p));
  if(S.mode==='DIMLINEAR'||S.mode==='DIMALIGNED'){if(S.dimPoints.length===1){log(`${S.mode}: specify second extension point`);return}if(S.dimPoints.length===2){log(`${S.mode}: specify dimension line location`);return}const a=S.dimPoints[0],b=S.dimPoints[1],q=S.dimPoints[2],axis=Math.abs(b.x-a.x)>=Math.abs(b.y-a.y)?'H':'V';S.objects.push(R.makeDimObject(S.mode==='DIMLINEAR'?'linear':'aligned',a,b,q,{axis}));S.selected.clear();S.selected.add(S.objects.length-1);S.dimPoints=null;S.temp=null;R.draw();log(`${S.mode} placed`);return}
  if(S.mode==='DIMANGULAR'){if(S.dimPoints.length===1){log('DIMANGULAR: specify first arm point');return}if(S.dimPoints.length===2){log('DIMANGULAR: specify second arm point');return}const v=S.dimPoints[0],a=S.dimPoints[1],b=S.dimPoints[2],p3={x:v.x+(a.x-v.x+b.x-v.x)/2,y:v.y+(a.y-v.y+b.y-v.y)/2};S.objects.push(R.makeDimObject('angle',a,b,p3,{v:C.cloneObj(v),a:C.cloneObj(a),b:C.cloneObj(b)}));S.selected.clear();S.selected.add(S.objects.length-1);S.dimPoints=null;S.temp=null;R.draw();log('DIMANGULAR placed');return}
  if(S.mode==='LEADER'){if(S.dimPoints.length===1){log('LEADER: specify landing point');return}const txt=prompt('Leader text','NOTE')||'NOTE';S.objects.push(R.applyDefaults({type:'leader',a:C.cloneObj(S.dimPoints[0]),b:C.cloneObj(S.dimPoints[1]),text:txt,color:S.state.color,lw:S.state.lw,linetype:S.state.linetype,size:S.state.textSize||22,layer:S.layers.current}));S.selected.clear();S.selected.add(S.objects.length-1);S.dimPoints=null;S.temp=null;R.draw();log('LEADER placed');return}
}


function safeBlockName(name){let n=String(name||'').trim().replace(/[^\w\-一-龥]/g,'_');return n||('BLOCK_'+(Object.keys(S.blockDefinitions.items||{}).length+1))}
function getBlockDefinition(name){const key=String(name||S.blockDefinitions.current||'').trim();return key&&S.blockDefinitions.items?S.blockDefinitions.items[key]:null}
function blockDefBBox(def){if(!def||!Array.isArray(def.objects)||!def.objects.length)return {minx:-25,miny:-18,maxx:25,maxy:18};return def.objects.map(R.bbox).reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)}))}
function normalizeBlockObject(o,base){const n=C.cloneObj(o);R.moveObj(n,-base.x,-base.y);delete n.group;delete n.locked;return n}
function createBlockDefinitionFromSelection(name){const idx=[...S.selected].filter(i=>S.objects[i]&&!R.isObjectLocked(S.objects[i]));if(!idx.length){log('BMAKE: select model objects first, then BMAKE name');return null}const key=safeBlockName(name||prompt('Block name',S.blockDefinitions.current||'BLOCK_1')||'');if(!key){log('BMAKE: cancelled');return null}const boxes=idx.map(i=>R.bbox(S.objects[i]));const b=boxes.reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)}));const base={x:(b.minx+b.maxx)/2,y:(b.miny+b.maxy)/2};const members=idx.map(i=>normalizeBlockObject(S.objects[i],base));const def={name:key,base:{x:0,y:0},createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),objects:members,attributes:[],sourceCount:members.length};S.blockDefinitions.items[key]=def;S.blockDefinitions.current=key;log(`BMAKE ${key}: ${members.length} object(s) stored as CAD block definition`);return def}
function insertBlockReference(name,p,scale=1){const key=safeBlockName(name||S.pendingBlockInsertName||S.blockDefinitions.current);const def=getBlockDefinition(key);if(!def){log('INSERTBLOCK: no such block. Use BMAKE name first');return null}const b=blockDefBBox(def),w=Math.max(8,b.maxx-b.minx)*Math.abs(scale||1),h=Math.max(8,b.maxy-b.miny)*Math.abs(scale||1);const attrs={};(def.attributes||[]).forEach(a=>attrs[a.tag]=a.defaultValue||a.value||'');const o=R.applyDefaults({type:'block',name:key,p:C.cloneObj(p),w,h,scale:scale||1,rotation:0,attrs,color:S.state.color,lw:S.state.lw,linetype:S.state.linetype,layer:S.layers.current});S.objects.push(o);S.selected.clear();S.selected.add(S.objects.length-1);R.draw();log(`INSERTBLOCK ${key}: placed block reference`);return o}
function blockChildWorld(block,child){const sc=Number.isFinite(block.scale)?block.scale:1;const o=C.cloneObj(child);const xf=p=>({x:block.p.x+p.x*sc,y:block.p.y+p.y*sc});['a','b','c','m','p','v'].forEach(k=>{if(o[k])o[k]=xf(o[k])});if(o.pts)o.pts=o.pts.map(xf);if(o.r)o.r*=Math.abs(sc);if(o.r1)o.r1*=Math.abs(sc);if(o.r2)o.r2*=Math.abs(sc);if(o.rx)o.rx*=sc;if(o.ry)o.ry*=sc;if(o.size)o.size*=Math.abs(sc);return o}
function blockWorldObjects(block){const def=getBlockDefinition(block.name);if(!def||!Array.isArray(def.objects))return [];return def.objects.map(o=>R.blockChildWorld(block,o))}
function drawBlockReference(o,hi=false){const def=getBlockDefinition(o.name);if(def&&def.objects&&def.objects.length){ctx.save();for(const child of R.blockWorldObjects(o))R.drawObj(child,hi);ctx.restore();const b=R.bbox(o),a=scr({x:b.minx,y:b.miny}),c=scr({x:b.maxx,y:b.maxy});ctx.save();ctx.strokeStyle=hi?'#66aeea':'rgba(180,220,255,.55)';ctx.setLineDash([4,3]);ctx.lineWidth=1;ctx.strokeRect(a.x,a.y,c.x-a.x,c.y-a.y);ctx.setLineDash([]);ctx.fillStyle=hi?'#66aeea':'#9fd0ff';ctx.font=`${11*Math.max(.8,S.view.s)}px Arial`;ctx.fillText(o.name||'BLOCK',a.x+4,a.y+13);const attrs=o.attrs||{};let yy=a.y+26;Object.keys(attrs).slice(0,4).forEach(k=>{ctx.fillText(`${k}: ${attrs[k]}`,a.x+4,yy);yy+=12});ctx.restore();return true}return false}
function blockListSummary(){const names=Object.keys(S.blockDefinitions.items||{});if(!names.length)return 'No block definitions';return names.map(n=>{const d=S.blockDefinitions.items[n];const refs=S.objects.filter(o=>o&&o.type==='block'&&o.name===n).length;return `${n}: ${d.objects?.length||0} obj / ${d.attributes?.length||0} att / ${refs} ref`}).join(' | ')}
function blockManagerPanel(){C.showHelpPanel('iCAD V0.98 Block Manager',[{heading:'Block Definitions',lines:[blockListSummary()]},{heading:'Commands',lines:['`BMAKE name` create block definition from selected model objects.','`INSERTBLOCK name` / `BINSERT name` insert a block reference.','`BLOCKATTR block tag default` add an attribute definition.','`ATTEDIT tag value` edit selected block attribute.','`ATTSYNC` sync selected/all block attributes from definitions.','`EXPLODE` expands a block reference into regular CAD geometry.','`BLOCKPURGE` removes unused block definitions.']},{heading:'Boundary',lines:['This is CAD Block / Xref workflow, not Illustrator Symbol Library.']}]);log('BLOCKMAN: '+blockListSummary())}
function addBlockAttribute(args,rest){const name=safeBlockName(args[0]||S.blockDefinitions.current);const tag=String(args[1]||'').trim().toUpperCase();const defaultValue=args.length>2?args.slice(2).join(' '):'';const def=getBlockDefinition(name);if(!def){log('BLOCKATTR: use BLOCKATTR blockName TAG default');return}if(!tag){log('BLOCKATTR: enter attribute tag');return}def.attributes=def.attributes||[];const old=def.attributes.find(a=>a.tag===tag);if(old)old.defaultValue=defaultValue;else def.attributes.push({tag,defaultValue});def.updatedAt=new Date().toISOString();R.syncBlockAttributes(name);log(`BLOCKATTR ${name}.${tag} = ${defaultValue}`)}
function syncBlockAttributes(name=''){let n=0;S.objects.forEach(o=>{if(o&&o.type==='block'&&(!name||o.name===name)){const def=getBlockDefinition(o.name);if(def){o.attrs=o.attrs||{};(def.attributes||[]).forEach(a=>{if(o.attrs[a.tag]===undefined)o.attrs[a.tag]=a.defaultValue||''});n++}}});R.draw();log(`ATTSYNC: ${n} block reference(s) synchronized`)}
function editBlockAttribute(args,rest){const arr=[...S.selected].map(i=>S.objects[i]).filter(o=>o&&o.type==='block');if(!arr.length){log('ATTEDIT: select a block reference first');return}const tag=String(args[0]||'').trim().toUpperCase();const val=args.slice(1).join(' ');if(!tag){log('ATTEDIT: use ATTEDIT TAG value');return}arr.forEach(o=>{o.attrs=o.attrs||{};o.attrs[tag]=val});R.draw();log(`ATTEDIT ${tag}: ${arr.length} block reference(s) updated`)}
function purgeUnusedBlocks(){const used=new Set(S.objects.filter(o=>o&&o.type==='block').map(o=>o.name));let removed=0;Object.keys(S.blockDefinitions.items||{}).forEach(n=>{if(!used.has(n)){delete S.blockDefinitions.items[n];removed++}});if(!S.blockDefinitions.items[S.blockDefinitions.current])S.blockDefinitions.current=Object.keys(S.blockDefinitions.items||{})[0]||'';log(`BLOCKPURGE: ${removed} unused definition(s) removed`)}
function blockQaStatus(){const defs=Object.keys(S.blockDefinitions.items||{}).length,refs=S.objects.filter(o=>o&&o.type==='block').length,missing=S.objects.filter(o=>o&&o.type==='block'&&!getBlockDefinition(o.name)).length;log(`BLOCKQA V0.98: ${defs} definition(s), ${refs} reference(s), ${missing} missing definition(s), current ${S.blockDefinitions.current||'none'}`)}

function resetTransient(keepModeState=false){S.basePoint=null;S.opBase=null;S.mirrorP1=null;S.offsetTarget=null;S.filletFirst=null;S.chamferFirst=null;S.polyPoints=null;S.arcPoints=null;S.dimPoints=null;S.temp=null;S.ghost=null;S.drag=null;S.selectFirst=null;selbox.style.display='none';if(!keepModeState){S.trimBoundary=null;S.extendBoundary=null;S.trimAll=false;S.extendAll=false;S.offsetThrough=false;C.resetPolygonCommandState(S.mode==='POLYGON')};if(typeof C.draftingClearTransient==='function')C.draftingClearTransient('resetTransient')}
function __iCADBaseSetMode(m){if(m==='ERASE'&&S.selected.size){S.mode='ERASE';S.lastCommand='ERASE';R.resetTransient();const r=eraseActiveSelection('ERASE');S.mode='SELECT';document.querySelectorAll('[data-cmd]').forEach(b=>b.classList.toggle('active',false));log(r.erased?`ERASE complete · ${r.erased} object(s)`:'ERASE: no erasable objects');return}S.mode=m;S.lastCommand=m;R.resetTransient();document.querySelectorAll('[data-cmd]').forEach(b=>b.classList.toggle('active',b.dataset.cmd===m));if(m==='OFFSET')log(`OFFSET: distance ${S.offsetDistance}. Select object or type distance / T`);else if(m==='TRIM')log('TRIM: select cutting edge or type TR ALL');else if(m==='EXTEND')log('EXTEND: select boundary edge or type EX ALL');else if(m==='IMAGEATTACH'){log(S.bitmapPendingData?'IMAGEATTACH: specify first corner':'IMAGEATTACH: choose bitmap file');setTimeout(()=>{if(!S.bitmapPendingData)bitmapFile?.click()},0)}else if(m==='MATCHPROP')log('MATCHPROP: select source object, then target')
else if(m==='MEASURE')log('MEASURE: specify first point')
else if(m==='AREA')log('AREA: select closed object')
else if(m==='DIMLINEAR')log('DIMLINEAR: specify first extension point')
else if(m==='DIMALIGNED')log('DIMALIGNED: specify first extension point')
else if(m==='DIMANGULAR')log('DIMANGULAR: specify vertex point')
else if(m==='DIMRADIUS')log('DIMRADIUS: select circle / arc')
else if(m==='DIMDIAMETER')log('DIMDIAMETER: select circle / arc')
else if(m==='LEADER')log('LEADER: specify arrow point')
  else if(m==='CENTERMARK')log('CENTERMARK: select circle / arc')
  else if(m==='POLYGON')log('POLYGON: enter number of sides (3 or greater)')
  else log(m)}

/* iCAD Core Consolidation: one mode controller with ordered middleware. */
const __iCADModeModules=[];
function __iCADRegisterModeModule(name,fn){
 if(typeof fn!=='function')throw Error('mode module requires function');
 __iCADModeModules.push({name:String(name||('mode-'+__iCADModeModules.length)),fn});
 return fn;
}
function __iCADDispatchMode(value,count=__iCADModeModules.length){
 const limit=Math.min(count,__iCADModeModules.length);
 const run=(i,v)=>i<0?C.__iCADBaseSetMode(v):__iCADModeModules[i].fn(v,n=>run(i-1,n));
 return run(limit-1,value);
}
function __iCADModeSnapshot(){const count=__iCADModeModules.length;return value=>C.__iCADDispatchMode(value,count)}
function setMode(value){return C.__iCADDispatchMode(value)}
window.__iCAD_LEGACY_MODE_REGISTRY__={list:()=>__iCADModeModules.map(x=>x.name),count:()=>__iCADModeModules.length,snapshot:C.__iCADModeSnapshot};

document.body.addEventListener('click',e=>{const b=e.target.closest('[data-cmd]');if(!b)return;const c=b.dataset.cmd;if(b.classList.contains('classic-cmd')||b.dataset.run==='cmd'||DIRECT_ROUTE_COMMANDS.has(c)){R.cmd(c);return}if(['GRID2','SNAP2','ORTHO2','OSNAP2'].includes(c)){C.toggle(c.replace('2',''));return}if(['ENDPOINT','MIDPOINT','CENTER','QUADRANT','NODE','NEAREST','INTERSECTION','APPINT','EXTENSION','TANGENT','PERP','PARALLEL','INSERTSNAP'].includes(c)){v31SetOsnapOverride(c);return}if(c==='FROM'){R.cmd('FROM');return}if(c==='TT'){R.cmd('TT');return}if(c==='OTRACK'){C.toggle('OTRACK');return}if(c==='NON'){R.cmd('NON');return}if(c==='OSNAPSET'){e.preventDefault();e.stopPropagation();R.cmd('OSNAPSET');return}if(c==='LOCK'){C.toggleLockSelected();return}if(c==='FRONT'){C.bringFront();return}if(c==='FORWARD'){C.bringForward();return}if(c==='BACK'){C.sendBack();return}if(c==='BACKWARD'){C.sendBackward();return}if(c==='ZOOME'){C.zoomExtents();return}if(c==='ZOOMP'){C.zoomPrevious();return}if(c==='PAN'){R.setMode('PAN');return}if(c==='QSELECT')R.setMode('SELECT');else R.setMode(c)});

function isFullscreen(){return false}
function toggle(k){
 const key=String(k||'').toUpperCase();S.flags[key]=!S.flags[key];if(key==='ORTHO'&&S.flags.ORTHO)S.flags.POLAR=false;if(key==='POLAR'&&S.flags.POLAR)S.flags.ORTHO=false;if(key==='OSNAP'&&S.flags.OSNAP)S.osnapMode='PERSISTENT';if(key==='OTRACK'&&!S.flags.OTRACK){S.osnapTrackPoints=S.osnapTrackPoints.filter(t=>t.temporary);showTrackGuides?.(null)}R.updateStatusToggles();saveCadTrackingSettings();if(['GRID','SNAP','ORTHO'].includes(key))window.__iCAD_DOCUMENT_MANAGER_V01__?.markDirty?.('drafting-setting-'+key.toLowerCase());R.draw();log(`${key}: ${S.flags[key]?'ON':'OFF'}`)
}
function normalizeUrl(raw){
  raw=String(raw||'').trim();
  if(!raw)return S.homeUrl||location.href;
  if(/^https?:\/\//i.test(raw))return raw;
  if(raw.startsWith('//'))return location.protocol+raw;
  if(raw.startsWith('/'))return location.origin+raw;
  if(raw.includes('.')&&!raw.includes(' '))return 'https://'+raw;
  try{return new URL(raw,location.href).href}catch(e){return raw}
}
function setHomeUrl(raw){S.homeUrl=normalizeUrl(raw||location.href);icadStorage.setItem(storageKeys.home,S.homeUrl);log('HOMEURL set: '+S.homeUrl)}
function openUrl(raw){const url=normalizeUrl(raw||S.homeUrl);window.open(url,'_blank','noopener');log('Open URL: '+url)}
function promptOpenUrl(){const u=prompt('Open URL',S.homeUrl||'https://');if(u)openUrl(u)}
function openHomeUrl(){openUrl(S.homeUrl||location.href)}
function goBackPage(){history.length>1?history.back():log('Browser Back: no previous page')}
function reloadPage(){location.reload()}
function updateCompactMode(){
  const auto=(window.innerHeight<=760||window.innerWidth<=1180);
  const ultraAuto=(window.innerHeight<=660||window.innerWidth<=1040);
  const forcedUltra=(window.innerWidth<=940||window.innerHeight<=620);
  const ultra=S.compactMode==='ULTRA'||forcedUltra||(S.compactMode==='AUTO'&&ultraAuto);
  const compact=!ultra&&(S.compactMode==='ON'||(S.compactMode==='AUTO'&&auto));
  app?.classList.toggle('compact-tools',compact);
  app?.classList.toggle('ultra-compact-tools',ultra);
  const b=$('#COMPACT');
  if(b){
    b.classList.toggle('active',compact||ultra);
    b.textContent=S.compactMode==='AUTO'?(ultra?'極簡A':compact?'緊縮A':'自動'):(S.compactMode==='ULTRA'?'極簡':S.compactMode);
  }
}
function setCompactMode(v){
  v=String(v||'').toUpperCase();
  if(!['ON','OFF','AUTO','ULTRA'].includes(v)){
    S.compactMode=S.compactMode==='AUTO'?'ON':S.compactMode==='ON'?'ULTRA':S.compactMode==='ULTRA'?'OFF':'AUTO';
  }else S.compactMode=v;
  icadStorage.setItem(storageKeys.compact,S.compactMode);updateCompactMode();log('Compact Toolbar: '+S.compactMode);R.draw();
}
function initToolbarWheelScroll(){
  document.querySelectorAll('.side').forEach(side=>{
    side.addEventListener('wheel',e=>{
      if(side.scrollHeight<=side.clientHeight+2)return;
      const dy=Math.abs(e.deltaY)>=Math.abs(e.deltaX)?e.deltaY:e.deltaX;
      if(!dy)return;
      const before=side.scrollTop;
      side.scrollTop+=dy;
      if(side.scrollTop!==before){e.preventDefault();e.stopPropagation();}
    },{passive:false});
  });
}
const menuDefs={
  '檔案(F)':[
    ['開啟 JSON 草稿…','OPENJSON','›'],['儲存 JSON 草稿','SAVEJSON'],['另存 JSON 草稿','SAVEASJSON'],'-', ['匯出目前視窗 PNG','EXPORTPNG'],['匯出圖紙 PNG 300dpi','PNG300'],['匯出含出血 PNG 300dpi','PNGBLEED300'],['匯出圖紙 JPG 300dpi','JPG300'],['輸出檢查','PLOTQA'],['Plot Style 面板','PLOTSTYLE'],['所有 Layout 輸出 PNG','PNGALL300'],['裁切標記 ON','CROPMARKS ON'],['匯出 SVG','EXPORTSVG'],['匯出 DXF','EXPORTDXF'],'-', ['圖紙 A4','PAPER A4'],['圖紙 A3','PAPER A3'],['圖紙 A2','PAPER A2'],['橫式','LANDSCAPE'],['直式','PORTRAIT'],'-', ['出血 3mm','BLEED 3'],['安全邊界 10mm','MARGIN 10'],['版面網格 6×8','GRIDPAPER 6 8 5'],'-', ['自動備份狀態','AUTOSAVE STATUS'],['恢復自動備份','RECOVER'],['清除自動備份','CLEARAUTOSAVE'],['穩定性檢查','QA'],'-', ['回到首頁','NAVHOME'],['開啟網址…','OPENURL_PROMPT'],['重新載入','NAVRELOAD']
  ],
  '編輯(E)':[
    ['刪除','ERASE'],['複製','COPY'],['移動','MOVE'],['接合','JOIN'],['取消 / 選取','SELECT']
  ],
  '檢視(V)':[
    ['模型空間','MODEL'],['配置空間','LAYOUT'],['進入 Viewport','MSPACE'],['重建 Viewport','VPORT'],['2 Viewports','VPORT 2'],['4 Viewports','VPORT 4'],['Viewport Fit','VPORTFIT'],['Viewport Lock','VPLOCK ON'],['Plot QA','PLOTQA'],['Toolbar Usability QA','TOOLBARFIT'],['Toolbar Polish QA','UIPOLISHQA'],'-', ['緊縮工具列：自動','COMPACT AUTO'],['緊縮工具列：開','COMPACT ON'],['極簡工具列','COMPACT ULTRA'],['關閉緊縮','COMPACT OFF'],'-', ['圖紙網格開','GRIDPAPER ON'],['圖紙網格關','GRIDPAPER OFF'],['圖紙資訊','PAPERINFO'],['圖紙滿版縮放','PAPERFIT'],'-', ['影像邊框開','IMAGEFRAME ON'],['影像邊框關','IMAGEFRAME OFF']
  ],
  '插入(I)':[
    ['匯入 SVG 向量…','SVGIMPORT'],['貼上 SVG 文字','SVGPASTE'],['SVG / Vector Manager','VECTORMAN'],['SVG Cleanup','SVGCLEAN'],'-',
    ['點陣圖參考…','IMAGEATTACH'],['重新連結點陣圖…','IMGRELINK'],['列出點陣圖參考','IMGLIST'],['點陣圖透明度…','IMGOPACITY_PROMPT'],['點陣圖 FIT','IMGFIT FIT'],['點陣圖 FILL','IMGFIT FILL'],['點陣圖 STRETCH','IMGFIT STRETCH']
  ],
  '繪製(D)':[
    ['線','LINE'],['聚合線','PLINE'],['矩形','RECT'],['圓','CIRCLE'],['弧','ARC'],['多行文字','MTEXT']
  ],
  '海報(P)':[
    ['PosterLad 快速開始','PLAD'],['匯入 Poster Recipe','IMPORTRECIPE'],['Recipe 檢查','RECIPEQA'],['風格資料庫總管','GDB'],['內建風格包','STYLEPACKS'],['內建風格包 QA','STYLEPACKQA'],['切換 Bauhaus','GRAMMAR BAUHAUS'],['切換 Swiss Poster','GRAMMAR SWISS_POSTER'],['切換 Japanese Minimal','GRAMMAR JAPANESE_MINIMAL'],['風格資料庫 QA','GRAMMARQA'],['風格匯入 Smoke Test','GRAMMARSMOKE'],['建立 Smoke Test Clone','GRAMMARSMOKE CLONE'],['Active Grammar Info','GRAMMAR ACTIVE'],['匯出目前風格資料庫','EXPORTACTIVEGRAMMAR'],['PosterLad 資料庫面板','POSTERDB'],['Import JSON QA','PLADDBQA'],['重載 Appendix A v0.1','PLADIMPORTV01'],['生成控制面板','PLADCONTROL'],['生成規則檢查','PLADGENQA'],['構圖分支 QA','PLADBRANCHQA'],['比例檢查','PLADRATIOQA'],['套用 POSTERLAD_BOLD','PLADPALETTE POSTERLAD_BOLD'],['套用 CENTER_BOLD','PLADCOMPOSITION POSTERLAD_CENTER_BOLD'],'-',
    ['強度：Quiet','PLADINTENSITY QUIET'],['強度：Bold','PLADINTENSITY BOLD'],['重心：左偏','PLADBALANCE LEFT'],['重心：右偏','PLADBALANCE RIGHT'],['快速 12 張看板','PLADBOARD 12'],'-',
    ['產生海報','MAKEPOSTER'],['生成規則 QA','PLADGENQA'],['產生變體','VARIATE'],['建立 12 張變體','POSTERSET 12'],['接觸表','CONTACTSHEET'],['評分變體','RATEVARIANT'],'-',
    ['色盤清單','PLADPALETTE LIST'],['構圖清單','PLADCOMPOSITION LIST'],['母題清單','PLADMOTIF LIST'],['Import JSON QA','PLADDBQA'],['匯出 PosterLad DB JSON','EXPORTPOSTERDB'],['匯入 / 貼上 PosterLad DB','IMPORTPOSTERDB'],['匯出全部風格資料庫','EXPORTGRAMMARDB'],['匯入新風格資料庫','IMPORTGRAMMARDB'],'-',
    ['進階：變體管理','VARIANTMAN'],['進階：精選組','CURATESET'],['進階：比較變體','COMPAREVARIANTS'],['進階：矩陣看板','MATRIXBOARD'],'-',
    ['暫藏：成品管理','PRODUCTIONMAN'],['暫藏：列印包','PRINTPACK'],['暫藏：發布管理','RELEASEMAN'],['暫藏：歸檔包','ARCHIVEPACK']
  ],
  '修改(M)':[
    ['Offset','OFFSET'],['Trim','TRIM'],['Extend','EXTEND'],['Break','BREAK'],['Break at Point','BREAKPOINT'],['Join','JOIN'],['Polyline Clean','POLYCLEAN'],['Geometry QA','GEOMQA']
  ],
  '工具(T)':[
    ['複製性質','MATCHPROP'],['Vector QA','VECTORQA'],['SVG Import QA','SVGQA'],['Fit selected to paper safe area','SVGFIT'],['Object List','OBJECTLIST'],['Sheet Report','SHEETREPORT'],['Overkill duplicates','OVERKILL'],['測量距離','MEASURE'],['面積 stub','AREA'],'-', ['物件鎖定切換','LOCK'],['圖片鎖定切換','IMGLOCK'],['透明度…','IMGOPACITY_PROMPT'],['影像邊框 ON','IMAGEFRAME ON'],['影像邊框 OFF','IMAGEFRAME OFF']
  ],
  '標註(N)':[
    ['線性標註 stub','DIMLINEAR'],['對齊標註 stub','DIMALIGNED'],['標註樣式','DIMSTYLE']
  ],
  '格式(O)':[
    ['Layer Manager','LAYMAN'],['Layer QA','LAYERQA'],['圖層資訊','LAYER INFO'],['目前圖層 0','LAYER 0'],['目前圖層 REF','LAYER REF'],['目前圖層 TRACE','LAYER TRACE'],['目前圖層 DIM','LAYER DIM'],['鎖定目前圖層','LAYER LOCK'],['解鎖目前圖層','LAYER UNLOCK'],['顯示目前圖層','LAYER ON'],['隱藏目前圖層','LAYER OFF'],'-', ['圖紙資訊','PAPERINFO'],['出血 3mm','BLEED 3'],['無出血','BLEED 0'],['安全邊界 10mm','MARGIN 10'],['圖紙網格 6×8','GRIDPAPER 6 8 5'],['背景透明','PAPERBG TRANSPARENT'],['背景黑色','PAPERBG BLACK'],'-', ['ByLayer / 線型設定 stub','PROPERTIES'],['文字樣式','TEXTSTYLE']
  ],
  '視窗(W)':[
    ['最小化目前圖面','DOCMIN'],['最大化 / 還原目前圖面','DOCMAX'],['關閉目前圖面','DOCCLOSE']
  ],
  '說明(H)':[
    ['快速指令表','QUICKHELP'],['版本資訊','RELEASEINFO'],['交接 / 交付規則','DELIVERYRULES'],['第一階段完成檢查','RELEASECHECK'],['穩定性檢查','QA'],['幾何檢查','GEOMQA'],'-', ['設定首頁…','HOMEURL_PROMPT'],['開啟首頁','NAVHOME'],['開啟網址…','OPENURL_PROMPT']
  ]
};
if(!window.__iCAD_MENU_LIFECYCLE_V1__){
  const hooks=new Map();
  window.__iCAD_MENU_LIFECYCLE_V1__={
    register(name,handlers){if(!name||!handlers||typeof handlers!=='object')throw Error('menu lifecycle requires name + handlers');hooks.set(String(name),handlers);return()=>hooks.delete(String(name))},
    run(stage,ctx){for(const [name,h] of hooks){const fn=h?.[stage];if(typeof fn==='function'){try{fn(ctx)}catch(err){console.error('[iCAD menu lifecycle] '+name+' '+stage,err)}}}},
    list(){return[...hooks.keys()]},get size(){return hooks.size}
  };
}
function __iCADRunMenuLifecycle(stage,ctx){window.__iCAD_MENU_LIFECYCLE_V1__?.run?.(stage,ctx)}
function closeMenuPopup(){const ctx={popup:menuPopup};C.__iCADRunMenuLifecycle('beforeClose',ctx);if(menuPopup){menuPopup.classList.remove('help');menuPopup.style.display='none';menuPopup.innerHTML=''}document.querySelectorAll('.menubar span').forEach(x=>x.classList.remove('menu-active'));C.__iCADRunMenuLifecycle('afterClose',ctx)}
function runMenuCommand(cmdText){
  closeMenuPopup();
  if(cmdText==='OPENURL_PROMPT'){promptOpenUrl();return}
  if(cmdText==='HOMEURL_PROMPT'){const u=prompt('Set iCAD Home URL',S.homeUrl||location.href);if(u)setHomeUrl(u);return}
  if(cmdText==='IMGOPACITY_PROMPT'){const v=prompt('Image opacity 0-100','50');if(v!==null)R.cmd('IMGOPACITY '+v);return}
  R.cmd(cmdText);
}
function openMenuPopup(label,el){
  if(!menuPopup)return;
  const menuCtx={label,el,popup:menuPopup};C.__iCADRunMenuLifecycle('beforeOpen',menuCtx);
  document.querySelectorAll('.menubar span').forEach(x=>x.classList.remove('menu-active'));
  el?.classList.add('menu-active');
  const items=menuDefs[label]||[[label+'：保留功能表 stub','SELECT']];
  menuPopup.innerHTML='';
  const title=document.createElement('div');title.className='menu-title';title.textContent=label;menuPopup.appendChild(title);
  for(const item of items){
    if(item==='-'){const d=document.createElement('div');d.className='divider';menuPopup.appendChild(d);continue}
    const btn=document.createElement('button');btn.dataset.menuLabel=item[0];btn.dataset.menuCommand=item[1];
    const name=document.createElement('span');name.textContent=item[0];
    const hint=document.createElement('span');hint.className='cmdhint';hint.textContent=item[1].replace('_PROMPT','…');
    btn.append(name,hint);
    if(item[2]){const arrow=document.createElement('span');arrow.className='arrow';arrow.textContent=item[2];btn.appendChild(arrow)}
    btn.addEventListener('click',ev=>{ev.stopPropagation();runMenuCommand(item[1])});
    menuPopup.appendChild(btn);
  }
  const r=el?el.getBoundingClientRect():{left:8,bottom:48};
  menuPopup.style.left='0px';menuPopup.style.top='0px';menuPopup.style.display='block';
  const mw=menuPopup.offsetWidth||230,mh=menuPopup.offsetHeight||240;
  menuPopup.style.left=Math.max(4,Math.min(r.left,window.innerWidth-mw-6))+'px';
  menuPopup.style.top=Math.max(4,Math.min(r.bottom+2,window.innerHeight-mh-6))+'px';
  log(label+': menu ready');C.__iCADRunMenuLifecycle('afterOpen',menuCtx);
}
function initMenuDropdowns(){
  document.querySelectorAll('.menubar span').forEach(span=>{
    span.style.cursor='pointer';
    span.dataset.tip=(span.textContent||'')+' / Menu';
    span.addEventListener('click',e=>{e.stopPropagation();openMenuPopup(span.textContent||'',span)});
  });
  document.addEventListener('click',e=>{if(!e.target.closest('.menupopup')&&!e.target.closest('.menubar'))closeMenuPopup()});
}
function initChromeControls(){
  S.compactMode=icadStorageGet(storageKeys.compact,icadStorageGet(storageKeys.legacyCompact,S.compactMode||'ON'));
  initToolbarWheelScroll();
  initMenuDropdowns();
  $('#WEBBACK')?.addEventListener('click',goBackPage);
  $('#WEBHOME')?.addEventListener('click',openHomeUrl);
  $('#BRANDHOME')?.addEventListener('click',openHomeUrl);
  $('#WEBOPEN')?.addEventListener('click',promptOpenUrl);
  $('#COMPACT')?.addEventListener('click',()=>setCompactMode());
  R.updateTopbarProps();
}



function finishOpenDrawCommand(reason='end'){
  if(S.mode==='LINE'&&S.basePoint){S.basePoint=null;S.temp=null;R.draw();log('LINE '+reason);return true}
  if(['PLINE','SPLINE','REVISION','SKETCH'].includes(S.mode)&&S.polyPoints&&S.polyPoints.length>1){
    S.objects.push(R.applyDefaults({type:S.mode.toLowerCase(),pts:S.polyPoints.slice(),color:S.state.color,lw:S.state.lw,linetype:S.state.linetype,layer:S.layers.current}));
    S.polyPoints=null;S.basePoint=null;S.temp=null;R.draw();log(S.mode+' '+reason);return true
  }
  return false
}
function undoOpenDrawVertex(){
  if(S.mode==='LINE'&&S.basePoint){S.basePoint=null;S.temp=null;R.draw();log('LINE: last segment cancelled');return true}
  if(['PLINE','SPLINE','REVISION','SKETCH'].includes(S.mode)&&S.polyPoints&&S.polyPoints.length){
    S.polyPoints.pop();
    if(S.polyPoints.length){S.basePoint=S.polyPoints[S.polyPoints.length-1];S.temp=null;log(S.mode+': vertex removed')}else{S.polyPoints=null;S.basePoint=null;S.temp=null;log(S.mode+': cancelled')}
    R.draw();return true
  }
  return false
}
function cancelActiveCommandToSelect(msg='Cancel'){
  closeMenuPopup();
  const rolledBack=historyRollback();
  S.selected.clear();R.resetTransient();R.setMode('SELECT');R.draw();log(msg+(rolledBack?' · transaction rolled back':''));
}
function cadStabilityQaPanel(){
  const rail=getComputedStyle(document.querySelector('.main')).gridTemplateColumns;
  const top=getComputedStyle(app).gridTemplateRows;
  const lines=[`Version: V1.10 Core CAD Completion Alpha`,`Grid rows: ${top}`,`Rail columns: ${rail}`,`Left/right target: 57px / 57px unified rail shell`,`Toolbar cell target: 23px square; visual button 21px square`,`Command/status target: 46px / 26px`,`Mode: ${S.mode}; selected: ${S.selected.size}; objects: ${S.objects.length}`,`CAD first pass: ESC reset, Enter/Space draw finish, C closes PLINE, U removes open draw vertex, LINE continues from last end.`];
  C.showHelpPanel('iCAD V0.98.4 CAD Stability / Toolbar Metrics QA',[{heading:'AutoCAD Reference Calibration',lines:lines.slice(0,6)},{heading:'CAD Stability First Pass',lines:lines.slice(6)},{heading:'Boundary',lines:['AutoCAD SVG is used only as a dimensional ruler for density, not as icon/brand copying.','Other starter style packs remain paused; PosterLad is the active style direction.']}]);
  log('CADSTABLEQA V0.98.4: unified toolbar metrics + OSNAP / OTRACK / POLAR ready');
}
function pauseNonPosterLadStylePacks(){
  const keys=grammarSystemKeys().filter(k=>k!=='POSTERLAD');
  C.showHelpPanel('iCAD V0.98 Style Scope',[{heading:'Active Scope',lines:['PosterLad remains the only active style development direction.','Bauhaus / Swiss Poster / Japanese Minimal starter packs may remain inside the registry only as paused smoke-test material.','No new package, document, or mainline work will expand non-PosterLad styles.']},{heading:'Loaded but Paused',lines:keys.length?keys:['No non-PosterLad grammar currently loaded.']},{heading:'Work Direction',lines:['Use `PLAD`, `POSTERDB`, `MAKEPOSTER`, `VARIATE`, `PLADBOARD 12` for current creative testing.']}]);
  log('STYLEPAUSE V0.98: non-PosterLad style work paused');
}
function posterLadWorkflowPanel(){
  C.showHelpPanel('PosterLad：功能操作方式與作品關係',[{heading:'作品關係',lines:['PosterLad 在 iCAD 中不是濾鏡，而是一組可編輯幾何海報語法。','作品由四層關係構成：色盤 Palette、構圖 Composition、母題 Motif、變體 Variant。','生成結果仍是可選取、可移動、可修改的 iCAD 幾何物件。']},{heading:'基本流程',lines:['`PLAD`：載入 PosterLad 工作狀態。','`POSTERDB`：查看目前資料庫、色盤、構圖、母題。','`PLADPALETTE LIST`：看色盤；`PLADPALETTE POSTERLAD_BOLD` 切換色盤。','`PLADCOMPOSITION LIST`：看構圖；`PLADCOMPOSITION POSTERLAD_MOSAIC_GRID` 切換構圖。','`PLADMOTIF LIST`：看母題；`PLADMOTIF CIRCLE_STACK` 切換母題。','`MAKEPOSTER`：依目前設定生成一張作品。','`VARIATE`：保留語法方向，產生下一張變體。','`PLADBOARD 12`：一次做 12 張，用來挑方向。']},{heading:'創作判斷',lines:['色盤決定情緒與視覺張力。','構圖決定作品骨架與視線路徑。','母題決定局部節奏與符號感。','變體用來探索，不是最終答案；挑出一張後再回到 CAD 工具修。']},{heading:'目前範圍',lines:['V0.98 暫停其他風格深化，先把 CAD 穩定與 PosterLad 工作流做深。']}]);
  log('PLADWORKFLOW V0.98: PosterLad workflow panel opened');
}

function closePolylineFromCommand(){if(!S.polyPoints||S.polyPoints.length<2){log('PLINE: need 2+ points before Close');return true}let pts=S.polyPoints.slice();if(dist(pts[0],pts[pts.length-1])>1e-6)pts.push(C.cloneObj(pts[0]));S.objects.push(R.applyDefaults({type:'pline',pts,color:S.state.color,lw:S.state.lw,linetype:S.state.linetype,layer:S.layers.current,closed:true}));S.polyPoints=null;S.basePoint=null;S.temp=null;R.draw();log('PLINE closed');return true}


export { DIRECT_ROUTE_COMMANDS, SIDE_TOOL_COMMANDS, __ICAD_TOOLTIP_COMMAND_ZH, __ICAD_TOOLTIP_HOVER_DELAY_MS, __iCADModeModules, __iCADTopRenderers, acceptTemporaryTrackingPoint, activeEditObjects, activeHit, activeObjectAt, activeObjectCount, activeSelectedObjects, activeSelectionLabel, addSelectionWithGroup, alignSelected, applyCurrentPropertiesToSelected, applyLineType, applyObjectTrack, applyPalette, applyPolarTrack, arrowHead, beginTemporaryTrackingPoint, bitmapCache, blockDefBBox, blockListSummary, blockManagerPanel, blockQaStatus, btn, builtinStyleGrammarPanelV097, cadStabilityQaPanel, clearFillSelected, clearTemporaryTrackingPoint, closeMenuPopup, closeOsnapPanel, closePolylineFromCommand, currentLayoutObjects, currentPropertyTx, densityValue, dimColor, dimFmt, dimStyleStub, dimTextSize, dist, distributeSelected, drawCenterMarkObject, drawModes, drawTextAt, effectiveLtscale, eraseActiveSelection, eraseObjectProtected, eraseSelectHit, finishOpenDrawCommand, getBlockDefinition, goBackPage, grammarBuiltInSmokeV097, grammarKeyFromText, grammarSystemKeys, grammarSystemSync, groupSelected, hitDimension, importPaletteGeneratorColors, importStyleGrammarDatabaseObject, inferGrammarKeyFromImport, initChromeControls, initMenuDropdowns, initToolbarWheelScroll, isDimensionMode, isLayoutObjectEditing, layerRecord, leftDraw, leftModify, lineTypeDash, loadCadTrackingSettings, log, ltscaleStub, makeSelectedByLayer, mapImportCompositionToGenerator, mapImportMotifToGenerator, menuDefs, namedColors, normalizeBlockObject, normalizeColor, normalizePosterImportToDatabase, normalizeStyleImportToDatabase, normalizeUrl, objectColor, openHomeUrl, openMenuPopup, openUrl, osnapLabels, osnapSettingAllows, osnapTypeMap, pauseNonPosterLadStylePacks, perpUnit, placeTip, posterLadWorkflowPanel, posterPalettes, preloadBuiltinStyleGrammarPacksV097, promptOpenUrl, propertyAdapter, purgeUnusedBlocks, rangeAvg, registerBuiltinStyleGrammarV097, reloadPage, rememberOsnapTrack, resetOsnapToYuanPreset, resize, resolveColor, rightA, rightB, runMenuCommand, safeBlockName, saveCadTrackingSettings, scheduleResize, scr, selectedBBox, setCompactMode, setCurrentColor, setCurrentLineType, setCurrentLineweight, setDimPrecision, setFillSelected, setHomeUrl, setSelectedColor, setSelectedLineweight, setTextAlign, setTextFont, setTextSize, showTrackGuides, snapGrid, spaceLabel, temporaryTrackingCanArm, textAnchorOffset, textStyleStub, toggle, topCommandFor, topGroups, topTipFor, undoOpenDrawVertex, ungroupSelected, updateCompactMode, updateDimensionPreview, wrd };
