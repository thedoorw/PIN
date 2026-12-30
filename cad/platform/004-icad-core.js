
const $=s=>document.querySelector(s);
const wrap=$('#wrap'), canvas=$('#cad'), ctx=canvas.getContext('2d');
const cx=$('#cx'), cy=$('#cy'), pick=$('#pick'), selbox=$('#selbox'), coord=$('#coord'), hist=$('#history'), note=$('#note'), cmdInput=$('#cmd'), snapmark=$('#snapmark'), snaplabel=$('#snaplabel'), trackx=$('#trackx'), tracky=$('#tracky'), tip=$('#tooltip'), hoverglow=$('#hoverglow'), ucs=$('.ucs'), bitmapFile=$('#bitmapFile'), svgFile=$('#svgFile'), cadFile=$('#cadFile'), dxfFile=$('#dxfFile'), menuPopup=$('#menupopup'), osnapPanel=$('#osnapPanel'), recipeFile=$('#recipeFile');
const app=$('.app');
let W=0,H=0,dpr=window.devicePixelRatio||1, modelView={x:120,y:90,s:1}, layoutView={x:120,y:90,s:1}, view=modelView, grid=20, mode='SELECT', lastCommand='SELECT';
let navigationState={version:1,ucs:{origin:{x:0,y:0},xAxis:{x:1,y:0},yAxis:{x:0,y:1},name:'WORLD'},ucsPrevious:[],viewHistory:{MODEL:[],LAYOUT:[],VIEWPORT:{}},viewMeta:{lastReason:'',lastAt:0},ucsFollow:0,ucsIcon:{visible:true,atOrigin:false}};
let flags={GRID:false,SNAP:true,ORTHO:false,POLAR:false,OSNAP:true,OTRACK:true};
let objects=[], selected=new Set(), temp=null, ghost=null, basePoint=null, opBase=null, mirrorP1=null, offsetTarget=null, trimBoundary=null, extendBoundary=null, filletFirst=null, chamferFirst=null, matchSource=null, blendFirst=null, polyPoints=null, arcPoints=null, dimPoints=null, mouse={x:0,y:0,w:{x:0,y:0}}, drag=null, pan=null, selectFirst=null, hoverIndex=-1;
let polygonCommandState={stage:'IDLE',sideCount:null,mode:'INSCRIBED',center:null,orientation:0,radius:0};
let undoStack=[],redoStack=[],historyPending=null;const HISTORY_LIMIT=500;let lastSelectionSnapshot=[],lastCreatedIndex=-1,selectionCycle={x:NaN,y:NaN,indices:[],cursor:0,time:0};
function historyState(){return {objects:cloneObj(objects),selected:[...selected],modelView:{...modelView},layoutView:{...layoutView},currentSpace,activeViewportIndex,layers:cloneObj(layers),blockDefinitions:cloneObj(blockDefinitions),objectDefaults:cloneObj({color:state.color,lw:state.lw,linetype:state.linetype})}}
function historySignature(st){try{return JSON.stringify({objects:st.objects,layers:st.layers,blockDefinitions:st.blockDefinitions,objectDefaults:st.objectDefaults})}catch(e){return String(st.objects?.length||0)}}
function historyDirtySnapshot(){const d=window.__iCAD_DOCUMENT_MANAGER_V01__?.activeDocument;return d?{dirty:!!d.dirty,persistenceState:d.persistenceState,lastDirtyReason:d.lastDirtyReason||''}:null} function historyRestoreDirtySnapshot(q){const m=window.__iCAD_DOCUMENT_MANAGER_V01__,d=m?.activeDocument;if(!d||!q)return false;d.dirty=!!q.dirty;d.persistenceState=q.persistenceState||(d.dirty?'DIRTY':(d.isUntitled?'UNTITLED':'CLEAN'));d.lastDirtyReason=d.dirty?(q.lastDirtyReason||'history-state'):'';d.updatedAt=new Date().toISOString();m.refreshUi?.();return true} function historyPrepare(label='Edit'){if(historyPending)return;try{const st=historyState();historyPending={label,state:st,sig:historySignature(st),dirtyState:historyDirtySnapshot()}}catch(e){historyPending=null}}
function historyCommit(){if(!historyPending)return;let now;try{now=historyState()}catch(e){historyPending=null;return}if(historySignature(now)!==historyPending.sig){undoStack.push(historyPending);if(undoStack.length>HISTORY_LIMIT)undoStack.splice(0,undoStack.length-HISTORY_LIMIT);redoStack=[];window.__iCAD_DOCUMENT_MANAGER_V01__?.markDirty?.('history-commit')}historyPending=null}
function historyRollback(){if(!historyPending)return false;const pending=historyPending;historyPending=null;restoreHistoryState(pending.state);window.__iCAD_DOCUMENT_MANAGER_V01__?.captureActive?.();historyRestoreDirtySnapshot(pending.dirtyState);return true}
function restoreHistoryState(st){objects=cloneObj(st.objects||[]);if(st.layers)layers=cloneObj(st.layers);if(st.blockDefinitions)blockDefinitions=cloneObj(st.blockDefinitions);if(st.objectDefaults)Object.assign(state,st.objectDefaults);selected=new Set((st.selected||[]).filter(i=>i>=0&&i<objects.length));modelView={...(st.modelView||modelView)};layoutView={...(st.layoutView||layoutView)};view=currentSpace==='LAYOUT'?layoutView:modelView;activeViewportIndex=st.activeViewportIndex||0;resetTransient();updateTopbarProps?.();draw()}
function cadUndo(){if(!undoStack.length){log('UNDO: nothing to undo');return false}redoStack.push({label:'Redo',state:historyState(),sig:'',dirtyState:historyDirtySnapshot()});const item=undoStack.pop();restoreHistoryState(item.state);window.__iCAD_DOCUMENT_MANAGER_V01__?.captureActive?.();historyRestoreDirtySnapshot(item.dirtyState);log('UNDO: '+item.label);return true}
function cadRedo(){if(!redoStack.length){log('REDO: nothing to redo');return false}undoStack.push({label:'Undo',state:historyState(),sig:'',dirtyState:historyDirtySnapshot()});const item=redoStack.pop();restoreHistoryState(item.state);window.__iCAD_DOCUMENT_MANAGER_V01__?.captureActive?.();historyRestoreDirtySnapshot(item.dirtyState);log('REDO');return true}
function rememberSelection(){lastSelectionSnapshot=[...selected]}
function selectPreviousSet(){selected=new Set(lastSelectionSnapshot.filter(i=>i>=0&&i<objects.length));draw();log('SELECT PREVIOUS: '+selected.size)}
function selectLastObject(){selected.clear();if(objects.length){selected.add(objects.length-1);lastCreatedIndex=objects.length-1}draw();log('SELECT LAST: '+selected.size)}
function hitAll(p,tol=(currentSpace==='LAYOUT'&&viewportEdit)?10/Math.max(.001,layoutView.s*view.s):7/view.s){const found=[];for(let i=objects.length-1;i>=0;i--){const top=objects[i];const save=objects;objects=[top];const h=hit(p,tol);objects=save;if(h===0)found.push(i)}return found}
function cyclePick(p){const now=Date.now(),same=Number.isFinite(selectionCycle.x)&&dist(p,{x:selectionCycle.x,y:selectionCycle.y})<5/view.s&&now-selectionCycle.time<1200;if(!same){selectionCycle={x:p.x,y:p.y,indices:hitAll(p),cursor:0,time:now}}else{selectionCycle.cursor=(selectionCycle.cursor+1)%Math.max(1,selectionCycle.indices.length);selectionCycle.time=now}return selectionCycle.indices[selectionCycle.cursor]??-1}

let offsetDistance=20, offsetThrough=false, trimAll=false, extendAll=false, filletRadius=20, chamferDistance=20, osnapMode='PERSISTENT', previousView=null, lastMiddleClick=0;
const yuanOsnapPreset={ENDPOINT:true,MIDPOINT:true,CENTER:true,NODE:true,QUADRANT:true,INTERSECTION:true,EXTENSION:true,PERP:true,GEOCENTER:false,INSERTSNAP:false,TANGENT:false,NEAREST:false,APPINT:false,PARALLEL:false};
let osnapSettings={...yuanOsnapPreset};
let polarSettings={angle:45};
/* Drafting Precision v0.1 — app/user settings follow AutoCAD Registry-like semantics;
   document settings follow Drawing-saved semantics. Geometry remains WCS authority. */
let draftingAppSettings={version:1,aperturePx:12,autosnapBits:63,polarMode:0,snapType:'GRID'};
let draftingDocumentSettings={version:1,snapX:20,snapY:20,gridX:20,gridY:20};
let draftingTransient={cycleOffset:0,lastCandidateSignature:'',extensionSources:[],parallelSources:[],lastResolved:null,temporaryTrackingArmed:false,temporaryTrackingPoint:null,fromOverride:{active:false,stage:'BASE',base:null}};
let osnapTrackPoints=[];
let state={color:'BYLAYER',lw:'BYLAYER',linetype:'CONTINUOUS',ltscale:1,fill:'#ffffff',textSize:22,textAlign:'left',textFont:'Arial',dimPrecision:2};
let currentSpace='MODEL', viewportEdit=false, activeViewportIndex=0, viewportRenderTarget=null;
let layoutGripDrag=null, viewportGripDrag=null, modelGripDrag=null;
let selectedViewportIndex=-1,viewportGripHot=false;
let titleBlockDefaults={project:'PROJECT',date:new Date().toISOString().slice(0,10),scale:'VIEWPORT',revision:'A',author:'iCAD',sheet:'A4-01',status:'PLOT READY'};
let gripSettings={model:true,layout:true,viewport:true,hot:8}; let modelGripHover=null;
let textStyles={current:'Standard',items:{Standard:{name:'Standard',font:'Arial',height:0,size:22,lastHeight:22,widthFactor:1,oblique:0,align:'left'},Title:{name:'Title',font:'Arial',size:36,align:'center'},Caption:{name:'Caption',font:'Arial',size:14,align:'left'}}};
let dimStyles={current:'Standard',items:{Standard:{name:'Standard',precision:2,textSize:22,arrowSize:6,color:'BYLAYER'},Poster:{name:'Poster',precision:1,textSize:16,arrowSize:5,color:'BYLAYER'},Detail:{name:'Detail',precision:3,textSize:12,arrowSize:4,color:'BYLAYER'}}};
let sheetSet={name:'iCAD Sheet Set',revision:'A',exports:[],lastReport:''};
let blockDefinitions={current:'',items:{}};
let pendingBlockInsertName='';
let blockAttributeSync=true;
let geometryTolerance=0.001, joinTolerance=0.5, lastGeomReport=null;
const paperSizes={A0:[841,1189],A1:[594,841],A2:[420,594],A3:[297,420],A4:[210,297],A5:[148,210],B2:[500,707],B1:[707,1000]};
let paper={name:'A4',w:210,h:297,orientation:'PORTRAIT',dpi:300,visible:true,bg:'#000000',bleed:3,margin:10,gridVisible:false,gridCols:6,gridRows:8,gridGap:5,exportBleed:false};
let layouts={current:'A4',items:{A4:{name:'A4',paper:null,viewports:[],layoutObjects:[]}}};
let plotSettings={viewportFrame:true,cropMarks:false,registrationMarks:false,preview:false,exportGuides:false};
let plotStyle={mode:'COLOR',profile:'SCREEN',monochrome:false,grayscale:false,hairline:false,minLineweight:0.12,lineweightScale:1,inkLimit:100,strokeOverprint:false};
let layers={current:'0',items:{'0':{name:'0',color:'#ffffff',visible:true,locked:false},REF:{name:'REF',color:'#7fc7ff',visible:true,locked:false},TRACE:{name:'TRACE',color:'#77dd88',visible:true,locked:false},DIM:{name:'DIM',color:'#ffe27a',visible:true,locked:false}}};
const icadStorage=(()=>{const mem=new Map();let nativeStore=null;try{nativeStore=window.localStorage;const probe='__icad_storage_probe__';nativeStore.setItem(probe,'1');nativeStore.removeItem(probe)}catch(e){nativeStore=null}return {getItem(key){key=String(key);try{return nativeStore?nativeStore.getItem(key):(mem.has(key)?mem.get(key):null)}catch(e){return mem.has(key)?mem.get(key):null}},setItem(key,value){key=String(key);value=String(value);try{if(nativeStore)nativeStore.setItem(key,value);else mem.set(key,value)}catch(e){mem.set(key,value)}},removeItem(key){key=String(key);try{if(nativeStore)nativeStore.removeItem(key);else mem.delete(key)}catch(e){mem.delete(key)}},clear(){try{if(nativeStore)nativeStore.clear();else mem.clear()}catch(e){mem.clear()}},key(index){try{return nativeStore?nativeStore.key(index):(Array.from(mem.keys())[index]??null)}catch(e){return Array.from(mem.keys())[index]??null}},get length(){try{return nativeStore?nativeStore.length:mem.size}catch(e){return mem.size}},isPersistent(){return !!nativeStore}}})();
function icadStorageGet(key,fallback=null){try{const v=icadStorage.getItem(key);return v===null?fallback:v}catch(e){return fallback}}
function icadStorageSet(key,value){try{icadStorage.setItem(key,value);return true}catch(e){return false}}
function icadStorageRemove(key){try{icadStorage.removeItem(key);return true}catch(e){return false}}
const storageKeys={
  home:'icad.homeUrl',legacyHome:'draftcad.homeUrl',
  compact:'icad.compactMode',legacyCompact:'draftcad.compactMode',
  autosaveEnabled:'icad.autosaveEnabled',legacyAutosaveEnabled:'draftcad.autosaveEnabled',
  autosave:'icad.autosave.v1',legacyAutosave:'draftcad.autosave.v1',
  cadStatus:'icad.cadStatus.v0983',osnapSettings:'icad.osnapSettings.v0983'
};
let autosaveEnabled=(icadStorageGet(storageKeys.autosaveEnabled,icadStorageGet(storageKeys.legacyAutosaveEnabled,'true')))!=='false', autosaveTimer=null, lastAutosaveHash='', autosaveKey=storageKeys.autosave;
let homeUrl=icadStorageGet(storageKeys.home,icadStorageGet(storageKeys.legacyHome,location.href)), compactMode=icadStorageGet(storageKeys.compact,icadStorageGet(storageKeys.legacyCompact,'ON'));
let bitmapPendingData=null, bitmapPendingName='', bitmapDefaultOpacity=.55, bitmapFitMode='STRETCH', bitmapPendingNatural={w:0,h:0}, bitmapReloadTarget=null, imageFrameVisible=true;
let svgImportOptions={scale:1,layer:'SVG',cleanup:true,mode:'CURRENT',fitPaper:false};
let lastSvgImportReport={count:0,name:'',warnings:[],types:{}};
let posterGrammar={
  style:'POSTERLAD',palette:'POSTERLAD',composition:'BAUHAUS_GRID',variant:1,seed:7901,count:12,target:'LAYOUT',lastPosterId:'',lastSet:[],lastContactSheet:'',currentPick:'',
  locks:{palette:false,composition:false,style:false},variantRatings:{},variantNotes:{},
  contactSheet:{cols:3,showLabels:true,showRatings:true,margin:8,gap:5},
  guides:{grid:false,axis:false,thirds:false,diagonal:false,safe:false,bleed:false},
  palettes:{
    POSTERLAD:['#f24b2f','#ffd641','#1476c8','#101318','#f5efe1','#38b56a'],
    BAUHAUS:['#e53935','#fdd835','#1565c0','#111111','#f7f1df','#ffffff'],
    NINETIES:['#ff3b8f','#00a6ff','#ffd500','#2ed573','#1b1b1b','#fff6db'],
    MUSEUM:['#f6f1e7','#1b1b1b','#b5493a','#2f6f8f','#d8c7a4','#6a7f5f'],
    PAPER:['#f4f1e8','#cfe2f3','#c9daf8','#d9c9a5','#222222','#ffffff'],
    MONO:['#000000','#ffffff','#d8d8d8','#777777','#222222','#f4f4f4']
  },
  compositions:['BAUHAUS_GRID','ORBIT','STACK','DIAGONAL_SPLIT','LADDER','POSTERLAD'],
  styles:{POSTERLAD:{density:.46,rhythm:'mixed',caption:'PosterLad-like geometric rhythm'},BAUHAUS:{density:.42,rhythm:'grid'},MINIMAL:{density:.28,rhythm:'quiet'},BOLD:{density:.58,rhythm:'heavy'}},
  motif:'CIRCLE_STACK',
  motifs:{CIRCLE_STACK:{label:'Circle Stack'},ARC_WINDOW:{label:'Arc Window'},BARS:{label:'Rhythm Bars'},DOT_FIELD:{label:'Dot Field'},FRAME_CUT:{label:'Frame Cut'},LADDER_MARK:{label:'Ladder Mark'}},
  curation:{minRating:4,lastCurated:[],lastMatrix:'',lastDuplicate:'',mode:'RATED',notes:''},
  refinement:{contrast:'HIGH',edgeMargin:2,normalizeLineweight:true,solidFill:true,lastReport:''},
  production:{packName:'Poster_PrintPack',proofName:'Poster_ProofSheet',minRating:4,includeFavorites:true,includeManifest:true,pressReady:true,labelMode:'PROOF',lastPack:'',lastProof:'',lastManifest:'',currentPreset:'POSTERLAD_BOLD'},
  release:{seriesName:'iCAD Poster Series',edition:'OPEN EDITION',galleryName:'Poster_GallerySheet',archiveName:'Poster_ArchivePack',coverName:'Poster_ArchiveCover',catalogId:'ICAD-'+new Date().toISOString().slice(0,10).replace(/-/g,''),status:'DRAFT',lastGallery:'',lastArchive:'',lastManifest:'',releaseNotes:''},
  packageIndex:{lastHTMLGallery:'',lastPackageIndex:'',lastPackageJSON:'',lastWorkflowQA:'',htmlGalleryName:'index.html',readmeName:'README_iCAD_Package.md',manifestName:'package_manifest.json'},
  stylePresets:{
    POSTERLAD_BOLD:{label:'PosterLad Bold',style:'POSTERLAD',palette:'POSTERLAD',composition:'POSTERLAD',contrast:'HIGH',density:.48},
    BAUHAUS_CLEAN:{label:'Bauhaus Clean',style:'BAUHAUS',palette:'BAUHAUS',composition:'BAUHAUS_GRID',contrast:'HIGH',density:.42},
    NINETIES_POP:{label:'Nineties Pop',style:'BOLD',palette:'NINETIES',composition:'ORBIT',contrast:'HIGH',density:.56},
    MUSEUM_SOFT:{label:'Museum Soft',style:'MINIMAL',palette:'MUSEUM',composition:'STACK',contrast:'SOFT',density:.32},
    PAPER_MINIMAL:{label:'Paper Minimal',style:'MINIMAL',palette:'PAPER',composition:'LADDER',contrast:'SOFT',density:.28},
    MONO_PROOF:{label:'Mono Proof',style:'MINIMAL',palette:'MONO',composition:'DIAGONAL_SPLIT',contrast:'MONO',density:.36}
  }
};

const POSTERLAD_IMPORT_JSON_V01 = {
  "metadata": {
    "database": "PosterLad_Grammar_Database",
    "version": "0.1",
    "appendix": "Appendix A",
    "source_style": "PosterLad-like geometric abstract poster grammar",
    "purpose": "Importable style grammar database for generating editable geometric poster compositions",
    "style_identity": {
      "name": "PosterLad-like Geometric Poster",
      "version": "0.1",
      "description": "A geometric poster grammar based on simple geometric forms, vivid palettes, strong figure-ground relationships, playful symbols, and bold abstract composition."
    }
  },
  "principles": {
    "geometry": "simple_geometric_forms",
    "color": "vivid_striking_palette",
    "composition": "bold_clear_structure",
    "meaning": "visual_pleasure_over_literal_message",
    "output": "editable_geometric_poster",
    "core_rules": [
      "Use simple geometric forms as the primary visual language.",
      "Begin with a clear composition category before placing units.",
      "Maintain one dominant visual weight or main shape.",
      "Use vivid colors with controlled black or dark structure.",
      "Use small symbols as counterweights rather than decoration noise.",
      "Allow selective cropping for stronger poster tension.",
      "Keep color count limited and intentional.",
      "Preserve clear figure-ground contrast.",
      "Use repetition, rhythm, and offset to create playful structure.",
      "Avoid texture dependency; geometry and color should carry the style."
    ]
  },
  "composition_categories": [
    {
      "id": "central_mass",
      "description": "A large circle, ellipse, rectangle, black mass, or combined geometric form anchors the composition.",
      "common_features": [
        "Main shape placed near center or slightly above center.",
        "Main shape occupies a large portion of the canvas.",
        "Secondary units are fewer and used as balance or accents.",
        "Background remains visibly active as breathing space."
      ],
      "parameters": {
        "center_bias": [
          0.45,
          0.55
        ],
        "main_shape_area_ratio": [
          0.35,
          0.6
        ],
        "secondary_units": [
          3,
          8
        ],
        "background_ratio": [
          0.3,
          0.55
        ],
        "black_usage": "medium_to_high",
        "density": "medium"
      }
    },
    {
      "id": "diagonal_motion",
      "description": "Forms move along a diagonal axis using bars, cut blocks, circles, and small accent units.",
      "common_features": [
        "Dominant visual direction between 20 and 45 degrees.",
        "Forms move from lower-left to upper-right or upper-left to lower-right.",
        "Long bars and chamfered blocks create motion.",
        "Small circles and symbols reinforce rhythm."
      ],
      "parameters": {
        "axis_angle": [
          20,
          45
        ],
        "main_axis_weight": [
          0.55,
          0.75
        ],
        "off_axis_units": [
          2,
          6
        ],
        "crop_allowed": true,
        "density": "medium_high"
      }
    },
    {
      "id": "circle_cluster",
      "description": "Large and small circles create rhythm, focus, and visual beats.",
      "common_features": [
        "One to three large circles act as major masses.",
        "Small circles act as rhythm points.",
        "Circles may overlap, touch, or align along an axis.",
        "Often paired with bars or rectangles for contrast."
      ],
      "parameters": {
        "large_circles": [
          1,
          3
        ],
        "small_circles": [
          3,
          12
        ],
        "allow_overlap": true,
        "allow_tangent": true,
        "circle_area_ratio": [
          0.25,
          0.55
        ],
        "density": "medium"
      }
    },
    {
      "id": "rect_stack",
      "description": "Rectangles, bars, and blocks stack horizontally, vertically, or with offset rhythm.",
      "common_features": [
        "Strong rectangular order.",
        "Can feel architectural or rhythmic.",
        "Often contrasted with circular units.",
        "Works well with black structural bars."
      ],
      "parameters": {
        "stack_direction": [
          "vertical",
          "horizontal",
          "mixed"
        ],
        "rect_count": [
          4,
          12
        ],
        "offset_ratio": [
          0.05,
          0.25
        ],
        "black_bar_ratio": [
          0.1,
          0.35
        ],
        "density": "medium_high"
      }
    },
    {
      "id": "frame_within_frame",
      "description": "An outer frame, inner frame, window, or arched frame creates a composition within the composition.",
      "common_features": [
        "Outer margin is visually clear.",
        "Interior space contains denser composition.",
        "Frames may be rectangular, rounded, or arched.",
        "Useful for structured, gallery-like, or architectural layouts."
      ],
      "parameters": {
        "outer_margin_ratio": [
          0.08,
          0.18
        ],
        "inner_frame_area_ratio": [
          0.55,
          0.8
        ],
        "frame_weight": [
          "thin",
          "medium",
          "bold"
        ],
        "inner_density": "medium_high",
        "outer_density": "low"
      }
    },
    {
      "id": "left_right_offset",
      "description": "The main visual mass is shifted left or right, balanced by smaller symbols or counterweight forms.",
      "common_features": [
        "Main shape sits near 35 percent or 65 percent of horizontal position.",
        "Opposite side keeps visible white space.",
        "Small symbols balance main mass.",
        "Creates asymmetry without losing stability."
      ],
      "parameters": {
        "main_x_position": [
          0.32,
          0.68
        ],
        "main_shape_area_ratio": [
          0.3,
          0.55
        ],
        "counterweight_units": [
          2,
          7
        ],
        "white_space_side_ratio": [
          0.25,
          0.45
        ],
        "density": "medium"
      }
    },
    {
      "id": "top_bottom_weight",
      "description": "Visual weight is concentrated near the top or bottom, with the opposite zone left quieter.",
      "common_features": [
        "Top-heavy or bottom-heavy placement.",
        "Empty zone creates tension or floating effect.",
        "Small symbols may appear in the quiet zone.",
        "Useful for minimal but strong posters."
      ],
      "parameters": {
        "weight_zone": [
          "top",
          "bottom"
        ],
        "main_y_position": [
          0.25,
          0.75
        ],
        "main_shape_area_ratio": [
          0.3,
          0.55
        ],
        "empty_zone_ratio": [
          0.25,
          0.5
        ],
        "density": "low_medium"
      }
    },
    {
      "id": "big_block_small_symbol",
      "description": "One large color block dominates the poster while small symbols provide playfulness and counterweight.",
      "common_features": [
        "Large color block occupies a major portion of the canvas.",
        "Small symbols are few but visually sharp.",
        "High contrast between mass and symbols.",
        "Good for bold playful geometric posters."
      ],
      "parameters": {
        "big_block_area_ratio": [
          0.35,
          0.7
        ],
        "symbol_count": [
          3,
          15
        ],
        "symbol_scale_ratio": [
          0.02,
          0.1
        ],
        "contrast": "high",
        "density": "medium"
      }
    },
    {
      "id": "mosaic_grid",
      "description": "The poster is divided into cells, each containing different geometric units.",
      "common_features": [
        "Grid-based composition.",
        "Cells contain circles, semicircles, bars, triangles, checker cells, or arc windows.",
        "High variation within clear structure.",
        "Suitable for generating many variants."
      ],
      "parameters": {
        "grid": [
          [
            4,
            5
          ],
          [
            5,
            7
          ],
          [
            6,
            8
          ],
          [
            8,
            10
          ]
        ],
        "cell_fill_probability": [
          0.55,
          0.85
        ],
        "unit_rotation_options": [
          0,
          90,
          180,
          270
        ],
        "allow_cell_crop": true,
        "density": "high"
      }
    },
    {
      "id": "rhythm_bands",
      "description": "Bars, stripes, waves, and dots create musical or rhythmic movement.",
      "common_features": [
        "Repeated bands or lines establish rhythm.",
        "Black-and-white contrast often appears.",
        "Accent dots behave like beats.",
        "Works horizontally, vertically, diagonally, or as curves."
      ],
      "parameters": {
        "band_count": [
          3,
          12
        ],
        "band_direction": [
          "horizontal",
          "vertical",
          "diagonal",
          "curved"
        ],
        "accent_dots": [
          1,
          5
        ],
        "black_usage": "high",
        "density": "medium_high"
      }
    },
    {
      "id": "organic_burst",
      "description": "Geometric units radiate from an origin like a bouquet, plant, sound wave, or burst.",
      "common_features": [
        "Origin often placed at bottom center or near center.",
        "Capsules, ellipses, arcs, dots, and short bars radiate outward.",
        "Still geometric rather than illustrative.",
        "Creates organic movement with controlled geometry."
      ],
      "parameters": {
        "origin_position": [
          "bottom_center",
          "center",
          "lower_left",
          "lower_right"
        ],
        "branch_count": [
          4,
          12
        ],
        "unit_types": [
          "ellipse",
          "capsule",
          "circle",
          "thick_bar",
          "arc_window"
        ],
        "spread_angle": [
          60,
          160
        ],
        "density": "medium"
      }
    },
    {
      "id": "urban_structure",
      "description": "Rectangular grids, windows, columns, stair shapes, and chamfered blocks create architectural rhythm.",
      "common_features": [
        "Strong vertical or horizontal structure.",
        "Window-like units and stacked blocks appear.",
        "Accent colors are controlled.",
        "Dark structure creates architectural weight."
      ],
      "parameters": {
        "grid_bias": "architectural",
        "vertical_weight": [
          0.45,
          0.75
        ],
        "rect_count": [
          6,
          18
        ],
        "window_units": [
          3,
          12
        ],
        "accent_color_ratio": [
          0.08,
          0.22
        ],
        "density": "medium_high"
      }
    }
  ],
  "unit_categories": [
    {
      "id": "circle",
      "geometry": "circle",
      "roles": [
        "main_shape",
        "accent",
        "rhythm_dot"
      ],
      "scale": [
        "small",
        "medium",
        "large"
      ],
      "rotation": false,
      "crop_allowed": true
    },
    {
      "id": "half_circle",
      "geometry": "semicircle",
      "roles": [
        "cell_unit",
        "window",
        "directional_shape"
      ],
      "scale": [
        "small",
        "medium",
        "large"
      ],
      "rotation": [
        0,
        90,
        180,
        270
      ],
      "crop_allowed": true
    },
    {
      "id": "quarter_circle",
      "geometry": "quarter_circle",
      "roles": [
        "corner_unit",
        "mosaic_unit",
        "flow_connector"
      ],
      "scale": [
        "small",
        "medium"
      ],
      "rotation": [
        0,
        90,
        180,
        270
      ],
      "crop_allowed": true
    },
    {
      "id": "arc_window",
      "geometry": "rect_plus_semicircle",
      "roles": [
        "architecture",
        "frame",
        "motif"
      ],
      "scale": [
        "medium",
        "large"
      ],
      "rotation": [
        0,
        180
      ],
      "crop_allowed": false
    },
    {
      "id": "rectangle_block",
      "geometry": "rectangle",
      "roles": [
        "mass",
        "background_block",
        "stack"
      ],
      "scale": [
        "small",
        "medium",
        "large"
      ],
      "rotation": [
        0,
        90
      ],
      "crop_allowed": true,
      "aspect_ratio": [
        0.25,
        4.0
      ]
    },
    {
      "id": "thick_bar",
      "geometry": "line_with_weight",
      "roles": [
        "rhythm",
        "divider",
        "direction"
      ],
      "scale": [
        "small",
        "medium",
        "large"
      ],
      "rotation": [
        0,
        90,
        15,
        30,
        45,
        -15,
        -30,
        -45
      ],
      "crop_allowed": true,
      "stroke_weight_ratio": [
        0.01,
        0.08
      ]
    },
    {
      "id": "dot_array",
      "geometry": "repeated_circles",
      "roles": [
        "texture",
        "rhythm",
        "counterweight"
      ],
      "scale": [
        "small",
        "medium"
      ],
      "rotation": false,
      "crop_allowed": false,
      "dot_count": [
        4,
        36
      ],
      "grid_mode": [
        "linear",
        "matrix",
        "scattered"
      ]
    },
    {
      "id": "stair_shape",
      "geometry": "stepped_polygon",
      "roles": [
        "urban",
        "rhythm",
        "edge_shape"
      ],
      "scale": [
        "small",
        "medium",
        "large"
      ],
      "rotation": [
        0,
        90,
        180,
        270
      ],
      "crop_allowed": true,
      "steps": [
        2,
        6
      ]
    },
    {
      "id": "chamfer_block",
      "geometry": "rect_with_cut_corner",
      "roles": [
        "mass",
        "directional_block",
        "urban"
      ],
      "scale": [
        "medium",
        "large"
      ],
      "rotation": [
        0,
        90,
        180,
        270
      ],
      "crop_allowed": true,
      "cut_ratio": [
        0.1,
        0.35
      ]
    },
    {
      "id": "concentric_circle",
      "geometry": "nested_circles",
      "roles": [
        "target",
        "focus",
        "music_rhythm"
      ],
      "scale": [
        "medium",
        "large"
      ],
      "rotation": false,
      "crop_allowed": true,
      "ring_count": [
        2,
        5
      ],
      "stroke_or_fill": [
        "stroke",
        "alternating_fill"
      ]
    },
    {
      "id": "triangle",
      "geometry": "triangle",
      "roles": [
        "direction",
        "mosaic_unit",
        "accent"
      ],
      "scale": [
        "small",
        "medium"
      ],
      "rotation": [
        0,
        90,
        180,
        270
      ],
      "crop_allowed": true
    },
    {
      "id": "capsule",
      "geometry": "rounded_rectangle",
      "roles": [
        "organic",
        "stack",
        "soft_block"
      ],
      "scale": [
        "small",
        "medium",
        "large"
      ],
      "rotation": [
        0,
        90,
        15,
        -15,
        30,
        -30
      ],
      "crop_allowed": true,
      "aspect_ratio": [
        1.5,
        5.0
      ]
    },
    {
      "id": "checker_cell",
      "geometry": "subdivided_square",
      "roles": [
        "mosaic",
        "pattern",
        "density"
      ],
      "scale": [
        "small",
        "medium"
      ],
      "rotation": [
        0,
        90,
        180,
        270
      ],
      "crop_allowed": false,
      "subdivision": [
        [
          2,
          2
        ],
        [
          3,
          3
        ],
        [
          4,
          4
        ]
      ],
      "color_mode": [
        "two_color",
        "multi_color"
      ]
    },
    {
      "id": "starburst",
      "geometry": "radial_lines_or_polygon",
      "roles": [
        "symbol",
        "accent",
        "energy"
      ],
      "scale": [
        "small",
        "medium"
      ],
      "rotation": [
        0,
        90,
        180,
        270
      ],
      "crop_allowed": false,
      "ray_count": [
        4,
        12
      ]
    },
    {
      "id": "wave_ribbon",
      "geometry": "sine_polyline_or_thick_path",
      "roles": [
        "flow",
        "music",
        "motion"
      ],
      "scale": [
        "medium",
        "large"
      ],
      "rotation": [
        0,
        90,
        15,
        -15
      ],
      "crop_allowed": true,
      "wave_count": [
        1,
        5
      ],
      "amplitude_ratio": [
        0.05,
        0.25
      ]
    }
  ],
  "palette_presets": [
    {
      "id": "POSTERLAD_BOLD",
      "background": "#F5EFE1",
      "colors": [
        "#101318",
        "#F24B2F",
        "#FFD641",
        "#1476C8",
        "#38B56A",
        "#F58AB8"
      ],
      "roles": {
        "background": "#F5EFE1",
        "structure": "#101318",
        "main": "#F24B2F",
        "secondary": "#1476C8",
        "accent": [
          "#FFD641",
          "#38B56A",
          "#F58AB8"
        ]
      },
      "black_ratio": [
        0.08,
        0.25
      ],
      "high_chroma_ratio": [
        0.35,
        0.6
      ]
    },
    {
      "id": "BAUHAUS_CLEAN",
      "background": "#F7F1DF",
      "colors": [
        "#111111",
        "#E53935",
        "#FDD835",
        "#1565C0",
        "#FFFFFF"
      ],
      "roles": {
        "background": "#F7F1DF",
        "structure": "#111111",
        "main": "#E53935",
        "secondary": "#1565C0",
        "accent": "#FDD835"
      },
      "black_ratio": [
        0.1,
        0.3
      ],
      "high_chroma_ratio": [
        0.3,
        0.55
      ]
    },
    {
      "id": "NINETIES_POP",
      "background": "#FFF6DB",
      "colors": [
        "#1B1B1B",
        "#FF3B8F",
        "#00A6FF",
        "#FFD500",
        "#2ED573",
        "#FF7A00"
      ],
      "roles": {
        "background": "#FFF6DB",
        "structure": "#1B1B1B",
        "main": "#FF3B8F",
        "secondary": "#00A6FF",
        "accent": [
          "#FFD500",
          "#2ED573",
          "#FF7A00"
        ]
      },
      "black_ratio": [
        0.05,
        0.18
      ],
      "high_chroma_ratio": [
        0.4,
        0.7
      ]
    },
    {
      "id": "MONO_ORANGE_ACCENT",
      "background": "#F4F1E8",
      "colors": [
        "#000000",
        "#FFFFFF",
        "#D8D8D8",
        "#F05A28"
      ],
      "roles": {
        "background": "#F4F1E8",
        "structure": "#000000",
        "main": "#000000",
        "secondary": "#FFFFFF",
        "accent": "#F05A28"
      },
      "black_ratio": [
        0.2,
        0.45
      ],
      "high_chroma_ratio": [
        0.03,
        0.12
      ]
    },
    {
      "id": "MUSEUM_SOFT",
      "background": "#F6F1E7",
      "colors": [
        "#1B1B1B",
        "#B5493A",
        "#2F6F8F",
        "#D8C7A4",
        "#6A7F5F"
      ],
      "roles": {
        "background": "#F6F1E7",
        "structure": "#1B1B1B",
        "main": "#B5493A",
        "secondary": "#2F6F8F",
        "accent": [
          "#D8C7A4",
          "#6A7F5F"
        ]
      },
      "black_ratio": [
        0.08,
        0.2
      ],
      "high_chroma_ratio": [
        0.15,
        0.35
      ]
    },
    {
      "id": "URBAN_STRUCTURE",
      "background": "#EFE7D8",
      "colors": [
        "#1A1A1A",
        "#C33A2B",
        "#2E6EA6",
        "#D6B23F",
        "#7D8B7A",
        "#C97A5D"
      ],
      "roles": {
        "background": "#EFE7D8",
        "structure": "#1A1A1A",
        "main": "#C33A2B",
        "secondary": "#2E6EA6",
        "accent": [
          "#D6B23F",
          "#7D8B7A",
          "#C97A5D"
        ]
      },
      "black_ratio": [
        0.12,
        0.32
      ],
      "high_chroma_ratio": [
        0.2,
        0.45
      ]
    }
  ],
  "layout_parameters": {
    "white_space": {
      "minimal_dense": [
        0.18,
        0.3
      ],
      "balanced": [
        0.3,
        0.48
      ],
      "quiet_minimal": [
        0.48,
        0.68
      ]
    },
    "main_shape_area_ratio": {
      "small_focus": [
        0.18,
        0.3
      ],
      "standard_focus": [
        0.3,
        0.5
      ],
      "dominant_focus": [
        0.5,
        0.7
      ]
    },
    "visual_center_positions": {
      "true_center": [
        0.5,
        0.5
      ],
      "upper_center": [
        0.5,
        0.38
      ],
      "lower_center": [
        0.5,
        0.64
      ],
      "left_offset": [
        0.36,
        0.5
      ],
      "right_offset": [
        0.64,
        0.5
      ],
      "diagonal_low_high": [
        [
          0.3,
          0.7
        ],
        [
          0.7,
          0.3
        ]
      ],
      "diagonal_high_low": [
        [
          0.3,
          0.3
        ],
        [
          0.7,
          0.7
        ]
      ]
    },
    "density_levels": {
      "low": {
        "unit_count": [
          3,
          8
        ],
        "overlap": "low",
        "recommended_for": [
          "minimalist",
          "central_mass",
          "top_bottom_weight"
        ]
      },
      "medium": {
        "unit_count": [
          8,
          18
        ],
        "overlap": "medium",
        "recommended_for": [
          "circle_cluster",
          "organic_burst",
          "big_block_small_symbol"
        ]
      },
      "high": {
        "unit_count": [
          18,
          60
        ],
        "overlap": "controlled",
        "recommended_for": [
          "mosaic_grid",
          "urban_structure",
          "rhythm_bands"
        ]
      }
    },
    "small_symbol_positions": {
      "corner_accent": [
        [
          0.12,
          0.12
        ],
        [
          0.88,
          0.12
        ],
        [
          0.12,
          0.88
        ],
        [
          0.88,
          0.88
        ]
      ],
      "edge_rhythm": [
        "top_edge",
        "bottom_edge",
        "left_edge",
        "right_edge"
      ],
      "near_main_shape": "within_0.1_to_0.25_canvas_distance",
      "counterweight_zone": "opposite_side_of_main_mass",
      "metadata_zone": [
        "bottom_left",
        "bottom_center",
        "bottom_right"
      ]
    },
    "color_ratios": {
      "background": [
        0.3,
        0.55
      ],
      "main_color": [
        0.2,
        0.4
      ],
      "secondary_color": [
        0.12,
        0.28
      ],
      "accent_colors": [
        0.05,
        0.18
      ],
      "black_or_dark": [
        0.05,
        0.25
      ]
    },
    "black_usage_rules": {
      "low": {
        "ratio": [
          0.03,
          0.08
        ],
        "use": [
          "small_symbols",
          "thin_lines",
          "metadata"
        ]
      },
      "medium": {
        "ratio": [
          0.08,
          0.18
        ],
        "use": [
          "bars",
          "outline",
          "counterweight"
        ]
      },
      "high": {
        "ratio": [
          0.18,
          0.35
        ],
        "use": [
          "main_mass",
          "rhythm_bands",
          "strong_contrast"
        ]
      }
    },
    "high_chroma_rules": {
      "recommended_total_ratio": [
        0.3,
        0.6
      ],
      "single_accent_ratio": [
        0.03,
        0.12
      ],
      "max_dominant_colors": 3,
      "max_total_colors": 6
    }
  },
  "composition_presets": [
    {
      "id": "POSTERLAD_CENTER_BOLD",
      "composition": "central_mass",
      "palette": "POSTERLAD_BOLD",
      "main_units": [
        "circle",
        "rectangle_block",
        "ellipse"
      ],
      "secondary_units": [
        "dot_array",
        "thick_bar",
        "starburst"
      ],
      "main_shape_area_ratio": [
        0.38,
        0.58
      ],
      "white_space_ratio": [
        0.28,
        0.45
      ],
      "black_ratio": [
        0.08,
        0.22
      ],
      "density": "medium",
      "visual_center": [
        0.5,
        0.48
      ]
    },
    {
      "id": "POSTERLAD_MOSAIC_GRID",
      "composition": "mosaic_grid",
      "palette": "NINETIES_POP",
      "main_units": [
        "circle",
        "half_circle",
        "quarter_circle",
        "rectangle_block",
        "checker_cell",
        "triangle",
        "arc_window"
      ],
      "secondary_units": [
        "dot_array",
        "starburst",
        "thick_bar"
      ],
      "grid_options": [
        [
          4,
          5
        ],
        [
          5,
          7
        ],
        [
          6,
          8
        ]
      ],
      "cell_fill_probability": [
        0.6,
        0.82
      ],
      "rotation_options": [
        0,
        90,
        180,
        270
      ],
      "white_space_ratio": [
        0.18,
        0.35
      ],
      "density": "high",
      "visual_center": [
        0.5,
        0.5
      ]
    },
    {
      "id": "POSTERLAD_DIAGONAL_POP",
      "composition": "diagonal_motion",
      "palette": "POSTERLAD_BOLD",
      "main_units": [
        "thick_bar",
        "chamfer_block",
        "circle"
      ],
      "secondary_units": [
        "dot_array",
        "triangle",
        "starburst"
      ],
      "axis_angle": [
        25,
        40
      ],
      "main_axis_weight": [
        0.55,
        0.75
      ],
      "crop_allowed": true,
      "white_space_ratio": [
        0.24,
        0.42
      ],
      "density": "medium_high",
      "visual_center": [
        0.52,
        0.48
      ]
    },
    {
      "id": "MONO_RHYTHM_ORANGE",
      "composition": "rhythm_bands",
      "palette": "MONO_ORANGE_ACCENT",
      "main_units": [
        "thick_bar",
        "wave_ribbon",
        "concentric_circle"
      ],
      "secondary_units": [
        "circle",
        "dot_array"
      ],
      "band_count": [
        4,
        10
      ],
      "accent_dots": [
        1,
        4
      ],
      "black_ratio": [
        0.25,
        0.45
      ],
      "accent_ratio": [
        0.03,
        0.1
      ],
      "white_space_ratio": [
        0.22,
        0.42
      ],
      "density": "medium_high",
      "visual_center": [
        0.5,
        0.5
      ]
    },
    {
      "id": "ORGANIC_GEOMETRY_BURST",
      "composition": "organic_burst",
      "palette": "MUSEUM_SOFT",
      "main_units": [
        "capsule",
        "ellipse",
        "circle"
      ],
      "secondary_units": [
        "thick_bar",
        "dot_array",
        "arc_window"
      ],
      "origin_position": "bottom_center",
      "spread_angle": [
        80,
        150
      ],
      "branch_count": [
        5,
        12
      ],
      "white_space_ratio": [
        0.32,
        0.52
      ],
      "density": "medium",
      "visual_center": [
        0.5,
        0.58
      ]
    },
    {
      "id": "URBAN_RECT_STRUCTURE",
      "composition": "urban_structure",
      "palette": "URBAN_STRUCTURE",
      "main_units": [
        "rectangle_block",
        "arc_window",
        "stair_shape",
        "chamfer_block"
      ],
      "secondary_units": [
        "circle",
        "thick_bar",
        "dot_array"
      ],
      "vertical_weight": [
        0.45,
        0.75
      ],
      "rect_count": [
        8,
        18
      ],
      "accent_ratio": [
        0.08,
        0.22
      ],
      "white_space_ratio": [
        0.22,
        0.42
      ],
      "density": "medium_high",
      "visual_center": [
        0.5,
        0.52
      ]
    },
    {
      "id": "MINIMAL_OFFSET_SYMBOL",
      "composition": "left_right_offset",
      "palette": "MUSEUM_SOFT",
      "main_units": [
        "circle",
        "ellipse",
        "rectangle_block"
      ],
      "secondary_units": [
        "circle",
        "starburst",
        "thick_bar"
      ],
      "main_x_position": [
        0.34,
        0.66
      ],
      "main_shape_area_ratio": [
        0.28,
        0.48
      ],
      "symbol_count": [
        2,
        6
      ],
      "white_space_ratio": [
        0.45,
        0.68
      ],
      "density": "low",
      "visual_center": [
        0.42,
        0.5
      ]
    }
  ],
  "motif_presets": [
    {
      "id": "CIRCLE_STACK",
      "units": [
        "circle",
        "circle",
        "circle"
      ],
      "arrangement": "vertical_overlap",
      "scale_sequence": [
        1.0,
        0.72,
        0.48
      ],
      "overlap_ratio": [
        0.1,
        0.35
      ],
      "color_mode": "alternating_palette",
      "roles": [
        "main_shape",
        "side_weight"
      ]
    },
    {
      "id": "ARC_WINDOW",
      "units": [
        "rectangle_block",
        "half_circle"
      ],
      "arrangement": "semicircle_on_rect",
      "scale_sequence": [
        1.0,
        1.0
      ],
      "color_mode": "single_or_two_color",
      "roles": [
        "urban",
        "frame",
        "architecture"
      ]
    },
    {
      "id": "RHYTHM_BARS",
      "units": [
        "thick_bar"
      ],
      "repeat": [
        3,
        9
      ],
      "arrangement": "parallel_or_offset",
      "spacing_ratio": [
        0.05,
        0.18
      ],
      "rotation": [
        0,
        90,
        15,
        -15,
        30,
        -30
      ],
      "scale_sequence": [
        1.0,
        1.0,
        1.0
      ],
      "color_mode": "black_or_palette_sequence",
      "roles": [
        "rhythm",
        "structure",
        "music"
      ]
    },
    {
      "id": "DOT_FIELD",
      "units": [
        "circle"
      ],
      "repeat": [
        6,
        36
      ],
      "arrangement": "grid_or_scattered_or_edge_line",
      "scale_sequence": [
        0.5,
        1.4
      ],
      "color_mode": "single_accent_or_multi",
      "roles": [
        "texture",
        "counterweight",
        "light_density"
      ]
    },
    {
      "id": "FRAME_CUT",
      "units": [
        "rectangle_block",
        "chamfer_block"
      ],
      "arrangement": "outer_frame_inner_cut",
      "frame_ratio": [
        0.08,
        0.18
      ],
      "scale_sequence": [
        1.0,
        0.72
      ],
      "color_mode": "dark_frame_or_color_frame",
      "roles": [
        "frame",
        "poster_boundary",
        "focus"
      ]
    },
    {
      "id": "LADDER_MARK",
      "units": [
        "rectangle_block",
        "thick_bar"
      ],
      "repeat": [
        3,
        8
      ],
      "arrangement": "stepped_vertical",
      "step_offset_ratio": [
        0.08,
        0.2
      ],
      "scale_sequence": [
        1.0,
        0.92,
        0.84
      ],
      "color_mode": "single_dark_or_palette",
      "roles": [
        "urban",
        "rhythm",
        "edge_weight"
      ]
    },
    {
      "id": "TARGET_DOT",
      "units": [
        "concentric_circle",
        "circle"
      ],
      "arrangement": "centered",
      "ring_count": [
        2,
        5
      ],
      "scale_sequence": [
        1.0,
        0.65
      ],
      "color_mode": "alternating_black_palette",
      "roles": [
        "focus",
        "symbol",
        "music_accent"
      ]
    },
    {
      "id": "CAPSULE_BURST",
      "units": [
        "capsule",
        "ellipse",
        "circle"
      ],
      "repeat": [
        5,
        14
      ],
      "arrangement": "radial_from_origin",
      "spread_angle": [
        70,
        160
      ],
      "scale_sequence": [
        1.0,
        0.85,
        0.6
      ],
      "color_mode": "multi_palette",
      "roles": [
        "organic",
        "playful",
        "growth"
      ]
    }
  ],
  "generation_rules": [
    {
      "id": "start_with_composition",
      "description": "Select a composition category before selecting motif or unit placement."
    },
    {
      "id": "limit_color_count",
      "description": "Use three to six active colors, excluding the background."
    },
    {
      "id": "maintain_one_main_weight",
      "description": "Keep one clear visual mass or focus area instead of evenly distributing all objects."
    },
    {
      "id": "use_black_as_structure",
      "description": "Use black or dark colors for structure, rhythm, contrast, or counterweight."
    },
    {
      "id": "use_small_symbols_as_counterweight",
      "description": "Use small circles, starbursts, dots, and short bars to balance main mass rather than as random decoration."
    },
    {
      "id": "allow_crop_for_boldness",
      "description": "Permit large shapes to crop against the canvas edge when the composition requires tension."
    },
    {
      "id": "avoid_texture_dependency",
      "description": "Rely on geometry, color, and composition instead of paper texture or surface effects."
    },
    {
      "id": "preserve_geometric_editability",
      "description": "Keep output as editable geometric objects."
    }
  ],
  "qa_metrics": {
    "balance_score": {
      "inputs": [
        "main_shape_position",
        "black_mass",
        "symbol_counterweight"
      ],
      "target": [
        0.45,
        0.65
      ]
    },
    "color_score": {
      "inputs": [
        "color_count",
        "high_chroma_ratio",
        "black_ratio"
      ],
      "target": "3_to_6_colors_with_controlled_black"
    },
    "density_score": {
      "inputs": [
        "unit_count",
        "overlap_count",
        "white_space_ratio"
      ],
      "target": "clear_main_shape_plus_controlled_rhythm"
    },
    "posterlad_likeness_score": {
      "inputs": [
        "simple_geometry",
        "bold_palette",
        "clear_composition",
        "playful_symbol_use",
        "strong_figure_ground"
      ],
      "target": "geometric_visual_pleasure"
    }
  }
};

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
let posterGrammarDatabase=normalizePosterImportToDatabase(POSTERLAD_IMPORT_JSON_V01);

let grammarDatabaseSystem={version:'0.93',active:'POSTERLAD',databases:posterGrammarDatabase.artists||{},lastImport:null,mode:'STYLE_GRAMMAR_BRIDGE'};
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
  grammarDatabaseSystem.databases=posterGrammarDatabase.artists||{};
  grammarDatabaseSystem.active=posterGrammarDatabase.current||grammarDatabaseSystem.active||'POSTERLAD';
  return grammarDatabaseSystem;
}
function grammarSystemKeys(){grammarSystemSync();return Object.keys(grammarDatabaseSystem.databases||{})}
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
  posterGrammarDatabase={...posterGrammarDatabase,...normalized,artists:{...(posterGrammarDatabase.artists||{}),...(normalized.artists||{})},current:key,rawImport:incoming};
  grammarDatabaseSystem.lastImport={key,importedAt:new Date().toISOString(),source:posterGrammarDatabase.source||'style import'};
  grammarSystemSync();
  syncPosterDatabaseToGrammar();
  grammarSelect(key,true);
  return true;
}


/* V0.98 Built-in Style Grammar Starter Packs */


function registerBuiltinStyleGrammarV097(key){
  const data=ICAD_V097_BUILTIN_STYLE_GRAMMARS[key];
  if(!data)return false;
  const normalized=normalizeStyleImportToDatabase(data);
  const styleKey=normalized.current||inferGrammarKeyFromImport(data)||key;
  posterGrammarDatabase={...posterGrammarDatabase,artists:{...(posterGrammarDatabase.artists||{}),...(normalized.artists||{})}};
  grammarDatabaseSystem.lastImport={key:styleKey,importedAt:new Date().toISOString(),source:'V0.98 built-in starter style grammar pack'};
  grammarSystemSync();
  return styleKey;
}
function preloadBuiltinStyleGrammarPacksV097(verbose=false){
  const previous=posterGrammarDatabase.current||'POSTERLAD';
  const loaded=[];
  Object.keys(ICAD_V097_BUILTIN_STYLE_GRAMMARS).forEach(k=>{const r=registerBuiltinStyleGrammarV097(k);if(r)loaded.push(r)});
  posterGrammarDatabase.current=(posterGrammarDatabase.artists&&posterGrammarDatabase.artists[previous])?previous:'POSTERLAD';
  grammarSystemSync();
  if(verbose)log(`STYLEPACKS V0.98: loaded ${loaded.join(' / ')}; active remains ${posterGrammarDatabase.current}`);
  return loaded;
}
// V0.98: non-PosterLad built-in style packs are paused by default.
function builtinStyleGrammarPanelV097(){
  preloadBuiltinStyleGrammarPacksV097(false);
  const lines=Object.keys(ICAD_V097_BUILTIN_STYLE_GRAMMARS).map(k=>{
    const db=grammarDatabaseSystem.databases[k]||{};
    const p=(db.palettes||[]).length,c=(db.compositions||[]).length,m=(db.motifs||[]).length;
    return `${k}: ${db.label||k} · palettes ${p} / compositions ${c} / motifs ${m}`;
  });
  showHelpPanel('iCAD V0.98 Built-in Style Grammar Packs',[{heading:'Loaded Starter Packs',lines},{heading:'Commands',lines:['`STYLEPACKS` opens this panel.','`GRAMMAR LIST` shows PosterLad plus built-in style packs.','`GRAMMAR BAUHAUS` / `GRAMMAR SWISS_POSTER` / `GRAMMAR JAPANESE_MINIMAL` switches active style.','`MAKEPOSTER` generates from the active grammar.','`PLADBOARD 12` creates a 12-variant board using the active grammar bridge.']},{heading:'Boundary',lines:['These are starter grammar packs for multi-style smoke testing and editable poster generation. They are not full historical research databases yet.']}]);
  log(`STYLEPACKS V0.98: ${lines.length} built-in style packs ready`);
}
function grammarBuiltInSmokeV097(){
  preloadBuiltinStyleGrammarPacksV097(false);
  const required=['POSTERLAD','BAUHAUS','SWISS_POSTER','JAPANESE_MINIMAL'];
  const rows=required.map(k=>{
    const db=grammarDatabaseSystem.databases[k];
    if(!db)return `${k}: missing`;
    return `${k}: ready · palettes ${(db.palettes||[]).length}, compositions ${(db.compositions||[]).length}, motifs ${(db.motifs||[]).length}, quickStart ${db.quickStart?'yes':'no'}`;
  });
  showHelpPanel('iCAD V0.98 Built-in Grammar Smoke QA',[{heading:'Required Packs',lines:rows},{heading:'Recommended Test',lines:['`GRAMMAR LIST`','`GRAMMAR BAUHAUS` → `MAKEPOSTER`','`GRAMMAR SWISS_POSTER` → `MAKEPOSTER`','`GRAMMAR JAPANESE_MINIMAL` → `MAKEPOSTER`','`GRAMMAR POSTERLAD` to return to the base style.']}]);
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
function __iCADCommandTooltip(label,command){const token=__iCADCommandToken(command),raw=String(label||'').trim();if(!token)return raw;if(token==='TT'&&/Temporary Tracking Point/.test(raw))return `${raw} / ${token}`;let name=(raw.split(/\s*\/\s*/)[0]||'').replace(/\s*\([^)]*\)\s*$/,'').trim();if(!/[\u3400-\u9fff]/.test(name))name=__ICAD_TOOLTIP_COMMAND_ZH[token]||name||token;return `${name} / ${token}`}
function __iCADTooltipCommandFromElement(el,raw){const direct=el?.dataset?.cmd||el?.dataset?.passCmd||el?.dataset?.ui20History||'';if(direct)return __iCADCommandToken(direct);const rhs=String(raw||'').split(/\s*\/\s*/)[1]||'';const m=rhs.trim().match(/^([A-Z][A-Z0-9_]*(?:\s+AS)?)(?=$|[\s·、,(（])/);return m?m[1].replace(/\s+/g,''):''}
function __iCADTooltipText(el){const raw=String(el?.dataset?.tip||'').trim(),command=__iCADTooltipCommandFromElement(el,raw);return command?__iCADCommandTooltip(raw,command):raw}
function topCommandFor(label,gi,ii){
  const key=String(label||'').toUpperCase();
  const map={'▣':'SAVE','◫':'OPEN','□':'RECT','▤':'PROPERTIES','↶':'ZOOMP','↷':'ZOOME','⛃':'PAPERFIT','⌖':'QA','✎':'LINE','⇤':'ALIGNLEFT','⇥':'ALIGNRIGHT','↔':'DISTH','↕':'DISTV','◧':'FILL','●':'COLORPANEL','⊙':'LINEWEIGHT','☰':'LAYER INFO','☀':'COLORPANEL','☼':'LINEWEIGHT','🔒':'LOCK','155':'COLOR #1e8dd6','CON...NUOU':'LINETYPE CONTINUOUS','LTS':'LTSCALE','TXT':'TEXTSIZE','DIM':'DIMSTYLE','A4':'PAPER A4','SVG':'EXPORTSVG','PNG':'PNG300','PLAD':'PLAD','PDB':'POSTERDB','CTL':'PLADCONTROL','PG':'POSTERGRAMMAR','PAL':'POSTERPALETTE','CMP':'COMPOSITION','POST':'MAKEPOSTER','VAR':'VARIATE','VM':'VARIANTMAN','CS':'CONTACTSHEET','PICK':'PICKVARIANT','CUR':'CURATESET','MTF':'MOTIF','REF':'POSTERREFINE','MAT':'MATRIXBOARD','PQA':'POSTERQA','PRD':'PRODUCTIONMAN','PACK':'PRINTPACK','PRE':'STYLEPRESET','PROOF':'PROOFSHEET','FIN':'FINALIZEPOSTER','REL':'RELEASEMAN','GAL':'GALLERYSHEET','ARC':'ARCHIVEPACK','CAT':'CATALOG'};
  if(label==='ByLayer'&&gi===2&&ii===0)return 'COLOR BYLAYER';
  if(label==='ByLayer'&&gi===2&&ii===2)return 'LINEWEIGHT BYLAYER';
  return map[label]||'PROPERTIES';
}
function topTipFor(label,cmd){return __iCADCommandTooltip(label,cmd)}
function __iCADClassicBuildTop(){let html='';for(let gi=0;gi<topGroups.length;gi++){const g=topGroups[gi];html+='<span class="group">';for(let ii=0;ii<g.length;ii++){const it=g[ii],cmd=topCommandFor(it,gi,ii),tipText=topTipFor(it,cmd);if(String(it).includes('ByLayer')||String(it).includes('CON')) html+=`<button class="drop classic-cmd" data-cmd="${cmd}" data-tip="${tipText}">${it}</button>`; else if(it==='155') html+=`<button class="colorchip classic-cmd" data-cmd="${cmd}" data-tip="${tipText}"><span class="chip" id="TOP_COLOR_CHIP"></span><span id="TOP_COLOR_TEXT">155</span></button>`; else if(['LTS','TXT','DIM','A4','PLAD','PDB','CTL','PG','PAL','CMP','POST','VAR','VM','CS','PICK','CUR','MTF','REF','MAT','PQA'].includes(it)) html+=`<button class="drop narrow classic-cmd" data-cmd="${cmd}" data-tip="${tipText}">${it}</button>`; else html+=`<button class="ico classic-cmd" data-cmd="${cmd}" data-tip="${tipText}" aria-label="${tipText}">${it}</button>`}html+='</span>'}$('#topbar').innerHTML=html;setTimeout(updateTopbarProps,0)}

/* iCAD Core Consolidation: one top-toolbar renderer registry. */
const __iCADTopRenderers=[];
function __iCADRegisterTopRenderer(name,fn){if(typeof fn!=='function')throw Error('top renderer requires function');__iCADTopRenderers.push({name:String(name),fn});return fn}
function __iCADCurrentTopRenderer(){return __iCADTopRenderers.length?__iCADTopRenderers[__iCADTopRenderers.length-1].fn:__iCADClassicBuildTop}
function buildTop(...args){return __iCADCurrentTopRenderer()(...args)}
window.__iCAD_TOP_RENDERER_REGISTRY__={register:__iCADRegisterTopRenderer,current:()=>__iCADTopRenderers.at(-1)?.name||'classic',list:()=>__iCADTopRenderers.map(x=>x.name)};

function buildSide(sel,a,b,ca,cb){let h='<div class="vsep"></div>';for(let i=0;i<Math.max(a.length,b.length);i++){const l=a[i],r=b[i],row=i+1;if(l)h+=btn(l,ca,1,row);else h+=`<div style="grid-column:1;grid-row:${row}"></div>`;if(r)h+=btn(r,cb,3,row);else h+=`<div style="grid-column:3;grid-row:${row}"></div>`;}$(sel).innerHTML=h}
function btn(d,c,col,row){const active=SIDE_TOOL_COMMANDS.has(d[0]),tipText=__iCADCommandTooltip(d[2],d[0]);return `<button class="tool ${c} ${active?'':'off'}" style="grid-column:${col};grid-row:${row}" data-cmd="${d[0]}" data-tip="${tipText}" aria-label="${tipText}"><span>${d[1]}</span></button>`}
buildTop(); buildSide('#leftTools',leftDraw,leftModify,'draw','modify'); buildSide('#rightTools',rightA,rightB,'dim','prop');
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
let __iCADTooltipTimer=0,__iCADTooltipTarget=null,__iCADTooltipPoint={clientX:0,clientY:0};
function __iCADHideTooltip(){if(__iCADTooltipTimer){clearTimeout(__iCADTooltipTimer);__iCADTooltipTimer=0}__iCADTooltipTarget=null;tip.style.display='none'}
document.body.addEventListener('mouseover',e=>{const t=e.target.closest('[data-tip]');if(!t||t===__iCADTooltipTarget)return;if(__iCADTooltipTimer)clearTimeout(__iCADTooltipTimer);__iCADTooltipTarget=t;__iCADTooltipPoint={clientX:e.clientX,clientY:e.clientY};tip.style.display='none';__iCADTooltipTimer=setTimeout(()=>{__iCADTooltipTimer=0;const current=__iCADTooltipTarget;if(!current||!current.isConnected)return;tip.textContent=__iCADTooltipText(current);tip.style.display='block';placeTip(__iCADTooltipPoint)},__ICAD_TOOLTIP_HOVER_DELAY_MS)});
document.body.addEventListener('mousemove',e=>{if(!__iCADTooltipTarget)return;__iCADTooltipPoint={clientX:e.clientX,clientY:e.clientY};if(tip.style.display==='block')placeTip(__iCADTooltipPoint)});
document.body.addEventListener('mouseout',e=>{const t=e.target.closest('[data-tip]');if(!t)return;if(e.relatedTarget&&t.contains(e.relatedTarget))return;if(t===__iCADTooltipTarget)__iCADHideTooltip()});
function resize(){W=wrap.clientWidth;H=wrap.clientHeight;canvas.width=W*dpr;canvas.height=H*dpr;canvas.style.width=W+'px';canvas.style.height=H+'px';ctx.setTransform(dpr,0,0,dpr,0,0);updateCompactMode();draw()}let resizeRaf=0;function scheduleResize(){cancelAnimationFrame(resizeRaf);resizeRaf=requestAnimationFrame(()=>{resizeRaf=0;resize()})}addEventListener('resize',scheduleResize,{passive:true});
function scr(p){if(viewportRenderTarget)return viewportModelScr(p,viewportRenderTarget);if(currentSpace==='LAYOUT'&&viewportEdit)return viewportModelScr(p,currentViewport());return{x:p.x*view.s+view.x,y:p.y*view.s+view.y}}function wrd(x,y){if(currentSpace==='LAYOUT'&&viewportEdit)return viewportModelWrd(x,y,currentViewport());return{x:(x-view.x)/view.s,y:(y-view.y)/view.s}}function dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}function spaceLabel(){return viewportEdit?'MSPACE':currentSpace}function log(t){hist.textContent='指令: '+t;note.textContent=t}
function snapGrid(p){if(!flags.SNAP)return p;return typeof navGridPoint==='function'?navGridPoint(p):{x:Math.round(p.x/grid)*grid,y:Math.round(p.y/grid)*grid}}

const osnapLabels={ENDPOINT:'端點',MIDPOINT:'中點',CENTER:'中心點',NODE:'節點',QUADRANT:'四分點',INTERSECTION:'交點',EXTENSION:'延伸',PERP:'垂直點',GEOCENTER:'幾何中心',INSERTSNAP:'插入點',TANGENT:'相切點',NEAREST:'最近點',APPINT:'外觀交點',PARALLEL:'平行'};
const osnapTypeMap={END:'ENDPOINT',MID:'MIDPOINT',CEN:'CENTER',NODE:'NODE',QUAD:'QUADRANT',INT:'INTERSECTION',EXT:'EXTENSION',PERP:'PERP',TAN:'TANGENT',NEA:'NEAREST',APP:'APPINT',PAR:'PARALLEL',INS:'INSERTSNAP',GCE:'GEOCENTER'};
function loadCadTrackingSettings(){
  try{
    const saved=JSON.parse(icadStorage.getItem(storageKeys.cadStatus)||'{}');
    if(saved.flags){for(const k of ['OSNAP','POLAR','OTRACK'])if(typeof saved.flags[k]==='boolean')flags[k]=saved.flags[k]}
    if(saved.polarSettings)Object.assign(polarSettings,saved.polarSettings);
    if(saved.draftingAppSettings)Object.assign(draftingAppSettings,saved.draftingAppSettings);
    if(Number.isFinite(Number(draftingAppSettings.polarAngle)))polarSettings.angle=Number(draftingAppSettings.polarAngle);
    /* One-shot Object Snap modifiers are transient and never survive reload. */
    osnapMode='PERSISTENT';
  }catch(e){}
  try{const saved=JSON.parse(icadStorage.getItem(storageKeys.osnapSettings)||'{}');osnapSettings={...yuanOsnapPreset,...saved}}catch(e){osnapSettings={...yuanOsnapPreset}}
  draftingAppSettings.aperturePx=Math.max(1,Math.min(50,Number(draftingAppSettings.aperturePx)||12));
  polarSettings.angle=Math.max(.0001,Number(polarSettings.angle)||45);draftingAppSettings.polarAngle=polarSettings.angle;
  if(typeof snapMagnetConfig!=='undefined'){snapMagnetConfig.acquirePx=draftingAppSettings.aperturePx;snapMagnetConfig.releasePx=Math.max(draftingAppSettings.aperturePx+4,Math.round(draftingAppSettings.aperturePx*1.5))}
}
function saveCadTrackingSettings(){try{
  draftingAppSettings.polarAngle=Math.max(.0001,Number(polarSettings.angle)||45);
  const overrideState=window.__iCAD_OSNAP_OVERRIDE_PERSISTENCE_STATE__?.(),persistentOsnap=overrideState?.active?!!overrideState.flagsOSNAP:!!flags.OSNAP;
  icadStorage.setItem(storageKeys.cadStatus,JSON.stringify({flags:{OSNAP:persistentOsnap,POLAR:!!flags.POLAR,OTRACK:!!flags.OTRACK},polarSettings:{angle:draftingAppSettings.polarAngle},draftingAppSettings,osnapMode:'PERSISTENT'}));
  icadStorage.setItem(storageKeys.osnapSettings,JSON.stringify(osnapSettings))
}catch(e){}}
function updateStatusToggles(){['GRID','SNAP','ORTHO','POLAR','OSNAP','OTRACK'].forEach(k=>$('#'+k)?.classList.toggle('active',!!flags[k]));document.querySelector('.polar-split')?.classList.toggle('active',!!flags.POLAR);document.querySelector('.osnap-split')?.classList.toggle('active',!!flags.OSNAP);}
function osnapSettingAllows(type){const k=osnapTypeMap[type]||type;return !!osnapSettings[k]}
function resetOsnapToYuanPreset(){osnapSettings={...yuanOsnapPreset};osnapMode='PERSISTENT';flags.OSNAP=true;saveCadTrackingSettings();updateStatusToggles();renderOsnapPanel();log('OSNAP preset: Yuan CAD')}
function renderOsnapPanel(x=null,y=null){
  if(!osnapPanel)return;
  const keys=['ENDPOINT','MIDPOINT','CENTER','NODE','QUADRANT','INTERSECTION','EXTENSION','PERP','GEOCENTER','INSERTSNAP','TANGENT','NEAREST','APPINT','PARALLEL'];
  osnapPanel.innerHTML=`<div class="panel-title">物件鎖點設定｜常駐 OSNAP</div><div class="panel-grid">${keys.map(k=>`<label><input type="checkbox" data-osnap-key="${k}" ${osnapSettings[k]?'checked':''}> ${osnapLabels[k]||k}</label>`).join('')}</div><div class="panel-actions"><button data-osnap-act="yuan">Yuan</button><button data-osnap-act="all">全選</button><button data-osnap-act="none">清除</button><button data-osnap-act="close">關閉</button></div>`;
  osnapPanel.querySelectorAll('[data-osnap-key]').forEach(ch=>ch.addEventListener('change',()=>{osnapSettings[ch.dataset.osnapKey]=ch.checked;osnapMode='PERSISTENT';flags.OSNAP=true;saveCadTrackingSettings();updateStatusToggles();log('OSNAP setting: '+Object.keys(osnapSettings).filter(k=>osnapSettings[k]).join(' / '))}));
  osnapPanel.querySelectorAll('[data-osnap-act]').forEach(b=>b.addEventListener('click',()=>{const a=b.dataset.osnapAct;if(a==='yuan')resetOsnapToYuanPreset();if(a==='all'){Object.keys(osnapSettings).forEach(k=>osnapSettings[k]=true);saveCadTrackingSettings();renderOsnapPanel();log('OSNAP: all persistent modes on')}if(a==='none'){Object.keys(osnapSettings).forEach(k=>osnapSettings[k]=false);saveCadTrackingSettings();renderOsnapPanel();log('OSNAP: persistent modes cleared')}if(a==='close')closeOsnapPanel()}));
  if(x!==null&&y!==null){osnapPanel.style.left=Math.max(4,Math.min(x,window.innerWidth-270))+'px';osnapPanel.style.top=Math.max(4,Math.min(y,window.innerHeight-360))+'px'}
  osnapPanel.style.display='block';
}
function openOsnapPanel(e){e?.preventDefault?.();e?.stopPropagation?.();renderOsnapPanel(e?.clientX||window.innerWidth-290,e?.clientY||window.innerHeight-260)}
function closeOsnapPanel(){if(osnapPanel)osnapPanel.style.display='none'}
function temporaryTrackingCanArm(){try{const C=window.__iCAD_COMMAND_INTERACTION_V05__||window.__iCAD_COMMAND_INTERACTION_V01__,st=C?.state,p=st?.prompt,t=String(p?.inputType||'').toLowerCase();if(st?.active)return ['point','point-or-angle','distance-or-point','angle-or-point'].includes(t);return typeof v31ExpectsPoint==='function'&&v31ExpectsPoint()}catch(e){return false}}
function clearTemporaryTrackingPoint(reason='clear'){const had=!!draftingTransient.temporaryTrackingArmed||!!draftingTransient.temporaryTrackingPoint;draftingTransient.temporaryTrackingArmed=false;draftingTransient.temporaryTrackingPoint=null;osnapTrackPoints=osnapTrackPoints.filter(t=>!t.temporary);if(had){showTrackGuides?.(null)}return had}
function beginTemporaryTrackingPoint(){if(!temporaryTrackingCanArm()){clearTemporaryTrackingPoint('not-point-prompt');log('TT: available only while a command is requesting a point');return false}clearTemporaryTrackingPoint('rearm');draftingTransient.temporaryTrackingArmed=true;log('TT: specify temporary tracking point');return true}
function acceptTemporaryTrackingPoint(p){if(!draftingTransient.temporaryTrackingArmed||!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))return false;const q={x:Number(p.x),y:Number(p.y)};draftingTransient.temporaryTrackingArmed=false;draftingTransient.temporaryTrackingPoint=cloneObj(q);osnapTrackPoints=osnapTrackPoints.filter(t=>!t.temporary);osnapTrackPoints.push({key:`TT|${q.x.toFixed(6)},${q.y.toFixed(6)}`,p:cloneObj(q),type:'TT',entity:-1,at:Date.now(),temporary:true});temp=null;ghost=null;showTrackGuides?.(null);draw?.();log(`TT: temporary tracking point ${q.x.toFixed(4)}, ${q.y.toFixed(4)}`);return true}
function rememberOsnapTrack(s){
  if(!s?.pt)return;draftingRegisterExtensionSource(s);if(!flags.OTRACK)return;const p=s.pt,key=`${p.x.toFixed(6)},${p.y.toFixed(6)}`;const now=Date.now(),old=osnapTrackPoints.find(t=>t.key===key);if(old){old.at=now;old.type=s.type;return}osnapTrackPoints.push({key,p:cloneObj(p),type:s.type,entity:s.entity,at:now});if(osnapTrackPoints.length>7)osnapTrackPoints.shift()
}
function applyObjectTrack(p){
  const temporaryActive=!!draftingTransient.temporaryTrackingPoint;if((!flags.OTRACK&&!temporaryActive)||!osnapTrackPoints.length)return null;let best=null,bd=Math.max(2,Number(draftingAppSettings.aperturePx)||12)/Math.max(.001,view.s),now=Date.now();osnapTrackPoints=osnapTrackPoints.filter(t=>now-t.at<18000);
  const consider=(pt,type,axis,origin,d)=>{if(d<bd){bd=d;best={pt,type,axis,origin}}};
  for(const t of osnapTrackPoints){const dx=Math.abs(p.x-t.p.x),dy=Math.abs(p.y-t.p.y);consider({x:t.p.x,y:p.y},'OTRACK X','x',t.p,dx);consider({x:p.x,y:t.p.y},'OTRACK Y','y',t.p,dy);
    if(flags.POLAR&&(Number(draftingAppSettings.polarMode)||0)&2){const u0=currentSpace==='LAYOUT'&&!viewportEdit?t.p:navWorldToUcs(t.p),u=currentSpace==='LAYOUT'&&!viewportEdit?p:navWorldToUcs(p),inc=Math.max(.0001,Number(polarSettings.angle)||45),a=Math.atan2(u.y-u0.y,u.x-u0.x),deg=a*180/Math.PI,near=Math.round(deg/inc)*inc,r=Math.hypot(u.x-u0.x,u.y-u0.y),rad=near*Math.PI/180,qU={x:u0.x+Math.cos(rad)*r,y:u0.y+Math.sin(rad)*r},q=currentSpace==='LAYOUT'&&!viewportEdit?qU:navUcsToWorld(qU),d=dist(p,q);consider(q,`OTRACK ${((near%360)+360)%360}°`,'polar',t.p,d)}
  }return best
}
function applyPolarTrack(p){if(typeof navPolarTrack==='function')return navPolarTrack(p);if(!flags.POLAR||!basePoint)return null;const dx=p.x-basePoint.x,dy=p.y-basePoint.y,r=Math.hypot(dx,dy);if(r<1e-6)return null;const inc=Math.max(1,Number(polarSettings.angle)||45),ang=Math.atan2(dy,dx),deg=(ang*180/Math.PI+360)%360,near=Math.round(deg/inc)*inc,diff=Math.abs(((deg-near+540)%360)-180);if(diff>7.5)return null;const a=near*Math.PI/180;return {pt:{x:basePoint.x+Math.cos(a)*r,y:basePoint.y+Math.sin(a)*r},type:`POLAR ${near%360}°`,angle:near%360}}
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
function resolveColor(v,o=null,context=null){const r=window.__iCAD_EFFECTIVE_PROPERTY_RESOLVER__;if(r)return r.resolveEffectiveColor(o||{color:v,layer:layers.current},context||o?._blockContext||null,{value:v});const n=normalizeColor(v);if(n&&n!=='BYLAYER'&&n!=='BYBLOCK')return n;if(o){const l=layerRecord(ensureObjectLayer(o));return l.color||'#ffffff'}const l=layerRecord(layers.current||'0');return l.color||'#ffffff'}
function objectColor(o){
  const c=resolveColor(o?.color||'BYLAYER',o);
  if(viewportRenderTarget&&currentSpace==='LAYOUT'&&/^#(?:fff|ffffff)$/i.test(String(c)))return '#111111';
  return c;
}
function resolveLineweight(o,context=null){const r=window.__iCAD_EFFECTIVE_PROPERTY_RESOLVER__;if(r)return r.resolveEffectiveLineweight(o,context||o?._blockContext||null);let v=o?.lw;if(v==='BYLAYER'||v==='BYBLOCK'||v===undefined||v===null){v=layerRecord(ensureObjectLayer(o)).lineweight||1}v=parseFloat(v);return Number.isFinite(v)&&v>0?v:1}
function resolveLineType(o,context=null){const r=window.__iCAD_EFFECTIVE_PROPERTY_RESOLVER__;if(r)return r.resolveEffectiveLinetype(o,context||o?._blockContext||null);let v=String(o?.linetype||state.linetype||'CONTINUOUS').toUpperCase();if(v==='BYLAYER'||v==='BYBLOCK')v=layerRecord(ensureObjectLayer(o)).linetype||'CONTINUOUS';return v}
function lineTypeDash(type,scale=1){const k=Math.max(1,scale||1);type=String(type||'CONTINUOUS').toUpperCase();if(['DASH','DASHED'].includes(type))return [8*k,5*k];if(['DOT','DOTTED'].includes(type))return [1*k,5*k];if(['CENTER','CENTER2'].includes(type))return [14*k,4*k,3*k,4*k];if(['PHANTOM'].includes(type))return [16*k,4*k,3*k,4*k,3*k,4*k];return []}
function effectiveLtscale(){const n=Number(state?.ltscale);return Number.isFinite(n)&&n>0?n:1}
function applyLineType(rc,o,scale=1){const dash=lineTypeDash(resolveLineType(o),scale*effectiveLtscale());rc.setLineDash(dash)}
function updateTopbarProps(){
  const col=resolveColor(state.color||'BYLAYER');
  const chip=$('#TOP_COLOR_CHIP'),txt=$('#TOP_COLOR_TEXT');
  if(chip)chip.style.background=col;
  if(txt)txt.textContent=(String(state.color).toUpperCase()==='BYLAYER')?'ByL':col.replace('#','').slice(0,3).toUpperCase();
}
function applyDefaults(o){if(!o)return o;if(!o.color)o.color=state.color||'BYLAYER';if(o.lw===undefined||o.lw===null)o.lw=state.lw||'BYLAYER';if(!o.linetype)o.linetype=state.linetype||'BYLAYER';ensureObjectLayer(o);return o}
function currentPropertyTx(label,fn){historyPrepare(label);try{fn();historyCommit()}catch(e){historyRollback();throw e}updateTopbarProps();draw()}
function setCurrentColor(v){const c=normalizeColor(v);if(!c){log(`COLOR current ${state.color}. Use COLOR RED / #336699 / BYLAYER`);return false}if(String(state.color)===String(c))return true;currentPropertyTx('Current Color',()=>{state.color=c});log('COLOR current: '+c);return true}
function setCurrentLineweight(v){let next;if(!v||String(v).toUpperCase()==='BYLAYER')next='BYLAYER';else{const n=parseFloat(v);if(!Number.isFinite(n)||n<0){log('LINEWEIGHT: use LW 0 / 0.25 / 0.5 / 1 / 2 / 3 / BYLAYER');return false}next=Math.min(20,n)}if(String(state.lw)===String(next))return true;currentPropertyTx('Current Lineweight',()=>{state.lw=next});log('LINEWEIGHT current: '+state.lw);return true}
function setCurrentLineType(v){let u=String(v||'').toUpperCase();if(!u){log(`LINETYPE current ${state.linetype}. Use CONTINUOUS / DASHED / CENTER / DOT / PHANTOM / BYLAYER`);return false}let next;if(u==='BYLAYER')next='BYLAYER';else if(['CONTINUOUS','DASHED','DASH','CENTER','DOT','DOTTED','PHANTOM'].includes(u))next=(u==='DASH'?'DASHED':u==='DOTTED'?'DOT':u);else{log('LINETYPE: use CONTINUOUS / DASHED / CENTER / DOT / PHANTOM');return false}if(String(state.linetype)===String(next))return true;currentPropertyTx('Current Linetype',()=>{state.linetype=next});log('LINETYPE current: '+state.linetype);return true}
function propertiesInfo(){
  const sel=[...selected].filter(i=>objects[i]);
  if(!sel.length){log(`PROPERTIES current: layer ${layers.current}, color ${state.color}, lw ${state.lw}, linetype ${state.linetype}, space ${spaceLabel()}`);return}
  const types=[...new Set(sel.map(i=>objects[i].type))].join('/');
  const layersUsed=[...new Set(sel.map(i=>ensureObjectLayer(objects[i])))].join('/');
  log(`PROPERTIES selected ${sel.length}: ${types}, layer ${layersUsed}, current color ${state.color}, lw ${state.lw}, linetype ${state.linetype}`);
}

function isLayoutObjectEditing(){return currentSpace==='LAYOUT'&&!viewportEdit}
function currentLayoutObjects(){const lay=getActiveLayout();if(!Array.isArray(lay.layoutObjects))lay.layoutObjects=[];return lay.layoutObjects}
function activeEditObjects(){return isLayoutObjectEditing()?currentLayoutObjects():objects}
function activeObjectAt(i){return activeEditObjects()[i]}
function activeObjectCount(){return activeEditObjects().length}
function activeSelectionLabel(){return isLayoutObjectEditing()?'layout object':'object'}
function activeHit(p){return isLayoutObjectEditing()?hitLayoutObject(p):hit(p)}
function activeSelectedObjects(){const arr=activeEditObjects();return [...selected].filter(i=>arr[i]).map(i=>arr[i])}
function eraseObjectProtected(o){if(!o)return true;const lr=layerRecord(ensureObjectLayer(o));return isObjectLocked(o)||lr?.frozen===true||lr?.visible===false}
function eraseActiveSelection(label='ERASE'){
 const arr=activeEditObjects(),ids=[...new Set([...selected].map(Number).filter(i=>Number.isInteger(i)&&i>=0&&i<arr.length))],erasable=[],blocked=[];
 for(const i of ids){const o=arr[i];(eraseObjectProtected(o)?blocked:erasable).push(i)}
 if(!erasable.length){if(blocked.length)log(`ERASE: ${blocked.length} protected object(s) not erased`);else log('ERASE: no objects selected');draw();return{erased:0,blocked:blocked.length}}
 historyPrepare(label);
 for(const i of erasable.sort((a,b)=>b-a))arr.splice(i,1);
 selected.clear();selectionCycle={x:NaN,y:NaN,indices:[],cursor:0,time:0};modelGripHover=null;modelGripDrag=null;layoutGripDrag=null;v31GripSession=null;
 if(typeof v313ClearHot==='function')v313ClearHot();
 if(lastCreatedIndex>=arr.length)lastCreatedIndex=arr.length-1;
 historyCommit();draw();log(`ERASE: ${erasable.length} erased${blocked.length?` / ${blocked.length} protected`:''}`);
 return{erased:erasable.length,blocked:blocked.length}
}
function eraseSelectHit(i){
 const arr=activeEditObjects();if(!Number.isInteger(i)||i<0||i>=arr.length){log('ERASE: select objects / Enter to finish');return false}
 if(eraseObjectProtected(arr[i])){log('ERASE: object or layer protected');return false}
 selected.add(i);draw();log(`ERASE: ${selected.size} selected / Enter or Space to erase`);return true
}
function propertyAdapter(){return window.__iCAD_PROPERTIES_ADAPTER_V01__||window.__iCAD_OBJECT_MANAGEMENT_V01__?.propertiesAdapter||null}
function applyCurrentPropertiesToSelected(){const a=propertyAdapter();if(!a){log('APPLYPROP: canonical PropertiesAdapter unavailable');return false}const r=a.applyMany({color:state.color,lineweight:state.lw,linetype:state.linetype});log(r.ok?`APPLYPROP: ${r.objects} ${activeSelectionLabel()}(s) updated`:`APPLYPROP: ${r.error}`);return !!r.ok}
function makeSelectedByLayer(){if(!selected.size){if(state.color==='BYLAYER'&&state.linetype==='BYLAYER'&&state.lw==='BYLAYER')return true;currentPropertyTx('Current ByLayer',()=>{state.color='BYLAYER';state.linetype='BYLAYER';state.lw='BYLAYER'});log('BYLAYER: current color/linetype/lineweight set to ByLayer');return true}const a=propertyAdapter();if(!a){log('BYLAYER: canonical PropertiesAdapter unavailable');return false}const r=a.applyMany({color:'BYLAYER',linetype:'BYLAYER',lineweight:'BYLAYER'});log(r.ok?`BYLAYER: ${r.objects} ${activeSelectionLabel()}(s) set to ByLayer`:`BYLAYER: ${r.error}`);return !!r.ok}
function setSelectedColor(v){const c=normalizeColor(v);if(!c){log('SELCOLOR: use RED / #336699 / BYLAYER');return false}const a=propertyAdapter();if(!a){log('SELCOLOR: canonical PropertiesAdapter unavailable');return false}const r=a.apply('color',c);log(r.ok?`SELCOLOR ${c}: ${r.changed} property change(s)`:`SELCOLOR: ${r.error}`);return !!r.ok}
function setSelectedLineweight(v){const next=(!v||String(v).toUpperCase()==='BYLAYER')?'BYLAYER':Number(v);if(next!=='BYLAYER'&&(!Number.isFinite(next)||next<0)){log('SELLW: use 0 / 0.25 / 0.5 / 1 / BYLAYER');return false}const a=propertyAdapter();if(!a){log('SELLW: canonical PropertiesAdapter unavailable');return false}const r=a.apply('lineweight',next);log(r.ok?`SELLW ${next}: ${r.changed} property change(s)`:`SELLW: ${r.error}`);return !!r.ok}
function setTextSize(v){const n=parseFloat(v);if(!Number.isFinite(n)||n<=0){log(`TEXTSIZE current ${state.textSize||22}`);return}state.textSize=Math.min(500,n);const arr=activeEditObjects();let c=0;selected.forEach(i=>{if(arr[i]&&(arr[i].type==='text'||arr[i].type==='mtext'||arr[i].type==='leader'||arr[i].type==='dimension')){arr[i].size=state.textSize;c++}});draw();log(`TEXTSIZE ${state.textSize}${c?` applied to ${c}`:''}`)}
function setTextAlign(v){const a=String(v||'').toLowerCase();if(!['left','center','right'].includes(a)){log(`TEXTALIGN current ${state.textAlign||'left'}; use LEFT / CENTER / RIGHT`);return}state.textAlign=a;const arr=activeEditObjects();let n=0;selected.forEach(i=>{if(arr[i]&&(arr[i].type==='text'||arr[i].type==='mtext')){arr[i].align=a;n++}});draw();log(`TEXTALIGN ${a.toUpperCase()}${n?` applied to ${n}`:''}`)}
function setTextFont(v){let f=String(v||'').trim();if(!f){log(`TEXTFONT current ${state.textFont||'Arial'}`);return}f=f.replace(/^['\"]|['\"]$/g,'');state.textFont=f;const arr=activeEditObjects();let n=0;selected.forEach(i=>{if(arr[i]&&(arr[i].type==='text'||arr[i].type==='mtext'||arr[i].type==='leader'||arr[i].type==='dimension')){arr[i].font=f;n++}});draw();log(`TEXTFONT ${f}${n?` applied to ${n}`:''}`)}
function editSelectedText(){const arr=activeEditObjects(),idx=[...selected].filter(i=>arr[i]&&(['text','mtext','leader','dimension'].includes(arr[i].type)));if(!idx.length){log('TEXTEDIT: select text, mtext, leader or dimension');return}const o=arr[idx[0]],t=prompt('Edit text',o.text||'');if(t!==null){o.text=t;draw();log('TEXTEDIT updated')}}
function setDimPrecision(v){const n=parseInt(v);if(!Number.isFinite(n)||n<0||n>6){log(`DIMPREC current ${state.dimPrecision??2}`);return}state.dimPrecision=n;draw();log(`DIMPREC ${n}`)}

function addSelectionWithGroup(i){const arr=activeEditObjects(),o=arr[i];if(!o){selected.add(i);return}if(o.group){arr.forEach((x,idx)=>{if(x&&x.group===o.group)selected.add(idx)});return}selected.add(i)}
function selectedBBox(){const arr=activeEditObjects();const boxes=[...selected].filter(i=>arr[i]).map(i=>bbox(arr[i]));if(!boxes.length)return null;return boxes.reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)}))}
function alignSelected(kind){const arr=activeEditObjects(),bb=selectedBBox();if(!bb){log('ALIGN: select objects first');return}let n=0;selected.forEach(i=>{const o=arr[i];if(!o||isObjectLocked(o))return;const b=bbox(o);let dx=0,dy=0;if(kind==='LEFT')dx=bb.minx-b.minx;if(kind==='CENTER')dx=(bb.minx+bb.maxx)/2-(b.minx+b.maxx)/2;if(kind==='RIGHT')dx=bb.maxx-b.maxx;if(kind==='TOP')dy=bb.miny-b.miny;if(kind==='MIDDLE')dy=(bb.miny+bb.maxy)/2-(b.miny+b.maxy)/2;if(kind==='BOTTOM')dy=bb.maxy-b.maxy;moveObj(o,dx,dy);n++});draw();log(`ALIGN ${kind}: ${n} ${activeSelectionLabel()}(s)`)}
function distributeSelected(axis){const arrObj=activeEditObjects();const arr=[...selected].filter(i=>arrObj[i]).map(i=>({i,b:bbox(arrObj[i])}));if(arr.length<3){log('DISTRIBUTE: select 3+ objects');return}arr.sort((a,b)=>axis==='H'?((a.b.minx+a.b.maxx)-(b.b.minx+b.b.maxx)):((a.b.miny+a.b.maxy)-(b.b.miny+b.b.maxy)));const first=arr[0].b,last=arr[arr.length-1].b;const start=axis==='H'?(first.minx+first.maxx)/2:(first.miny+first.maxy)/2,end=axis==='H'?(last.minx+last.maxx)/2:(last.miny+last.maxy)/2,step=(end-start)/(arr.length-1);let n=0;arr.forEach((it,k)=>{const o=arrObj[it.i];if(isObjectLocked(o))return;const center=axis==='H'?(it.b.minx+it.b.maxx)/2:(it.b.miny+it.b.maxy)/2;const d=start+step*k-center;moveObj(o,axis==='H'?d:0,axis==='V'?d:0);n++});draw();log(`DISTRIBUTE ${axis}: ${n} ${activeSelectionLabel()}(s)`)}
function groupSelected(){const arr=activeEditObjects(),idx=[...selected].filter(i=>arr[i]);if(idx.length<2){log('GROUP: select 2+ objects');return}const id='G'+Date.now().toString(36);idx.forEach(i=>arr[i].group=id);draw();log(`GROUP: ${idx.length} ${activeSelectionLabel()}(s) grouped`)}
function ungroupSelected(){const arr=activeEditObjects();let groups=new Set([...selected].map(i=>arr[i]?.group).filter(Boolean)),n=0;arr.forEach(o=>{if(o&&groups.has(o.group)){delete o.group;n++}});draw();log(`UNGROUP: ${n} ${activeSelectionLabel()}(s)`)}
function setFillSelected(v){const c=normalizeColor(v||state.fill);if(!c||c==='BYLAYER'){log('FILL: use FILL RED / #336699 / NONE');return}state.fill=c;const arr=activeEditObjects();let n=0;selected.forEach(i=>{const o=arr[i];if(o&&!isObjectLocked(o)){o.fillColor=c;o.fill=true;n++}});draw();log(`FILL ${c}: ${n} ${activeSelectionLabel()}(s)`)}
function clearFillSelected(){const arr=activeEditObjects();let n=0;selected.forEach(i=>{const o=arr[i];if(o&&!isObjectLocked(o)){delete o.fillColor;o.fill=false;o.hatch=false;o.gradient=false;n++}});draw();log(`NOFILL: ${n} ${activeSelectionLabel()}(s)`)}
function applyPalette(name){const key=String(name||'').toUpperCase();if(!key){log('PALETTE: '+Object.keys(posterPalettes).join(' / '));return}const pal=posterPalettes[key];if(!pal){log('PALETTE: use '+Object.keys(posterPalettes).join(' / '));return}state.color=pal[0];state.fill=pal[1]||pal[0];updateTopbarProps();log(`PALETTE ${key}: current color ${state.color}, fill ${state.fill}`)}

function ltscaleStub(v=''){const raw=String(v??'').trim(),cur=effectiveLtscale();if(!raw){log(`LTSCALE current: ${cur}`);return cur}const n=Number(raw);if(!Number.isFinite(n)||n<=0){log('LTSCALE: enter a positive scale');return false}if(Math.abs(n-cur)<1e-12)return true;historyPrepare('Linetype Scale');try{state.ltscale=n;historyCommit()}catch(e){historyRollback();throw e}draw();log(`LTSCALE: ${n}`);return true}
function textStyleStub(){log(`TEXTSTYLE: current text size ${state.textSize||22}; use TEXTSIZE 18`) }
function dimStyleStub(){log('DIMSTYLE: dimension style reserved; MEASURE is active')}
function dimFmt(v){const p=Number.isFinite(state.dimPrecision)?state.dimPrecision:2;return Number(v||0).toFixed(p).replace(/\.0+$/,'').replace(/(\.\d*?)0+$/,'$1')}
function dimTextSize(o){return o.size||state.textSize||22}
function dimColor(o){return o.color||state.color||'BYLAYER'}
function isDimensionMode(m){return ['DIMLINEAR','DIMALIGNED','DIMANGULAR','DIMRADIUS','DIMDIAMETER','LEADER','CENTERMARK'].includes(m)}
function makeDimObject(kind,a,b,p,extra={}){return applyDefaults({type:'dimension',dim:kind,a:cloneObj(a),b:b?cloneObj(b):null,p:p?cloneObj(p):null,color:state.color,lw:state.lw,linetype:state.linetype,size:state.textSize||22,precision:state.dimPrecision??2,layer:layers.current,...extra})}
function perpUnit(a,b){const dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)||1;return {ux:dx/l,uy:dy/l,nx:-dy/l,ny:dx/l,l}}
function arrowHead(rc,tip,from,size=6){const ang=Math.atan2(tip.y-from.y,tip.x-from.x),a1=ang+Math.PI*.82,a2=ang-Math.PI*.82;rc.beginPath();rc.moveTo(tip.x,tip.y);rc.lineTo(tip.x+Math.cos(a1)*size,tip.y+Math.sin(a1)*size);rc.moveTo(tip.x,tip.y);rc.lineTo(tip.x+Math.cos(a2)*size,tip.y+Math.sin(a2)*size);rc.stroke()}
function drawTextAt(rc,text,p,size,color,align='center',font='Arial',angle=0){rc.save();rc.translate(p.x,p.y);rc.rotate(angle||0);rc.fillStyle=color;rc.font=`${Math.max(1,size)}px ${font||'Arial'}`;rc.textAlign=align;rc.textBaseline='middle';rc.fillText(String(text),0,0);rc.restore()}
function textAnchorOffset(text,size,align='left'){const w=String(text||'').length*size*.58;if(align==='center')return {neg:w/2,w};if(align==='right')return {neg:w,w};return {neg:0,w}}
function drawDimensionObject(o,hi=false){const col=hi?'#66aeea':objectColor(o), lw=Math.max(.5,resolveLineweight(o)*view.s), sz=(o.size||state.textSize||22)*view.s, arrow=Math.max(4,Math.min(10,sz*.45));ctx.save();ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=lw;ctx.setLineDash([]);if(o.dim==='linear'){const a=o.a,b=o.b,p=o.p||b,axis=o.axis||((Math.abs(b.x-a.x)>=Math.abs(b.y-a.y))?'H':'V');let A,B,ta;if(axis==='H'){A=scr({x:a.x,y:p.y});B=scr({x:b.x,y:p.y});let sa=scr(a),sb=scr(b);ctx.beginPath();ctx.moveTo(sa.x,sa.y);ctx.lineTo(A.x,A.y);ctx.moveTo(sb.x,sb.y);ctx.lineTo(B.x,B.y);ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.stroke();ta={x:(A.x+B.x)/2,y:A.y-sz*.65};drawTextAt(ctx,o.text||dimFmt(Math.abs(b.x-a.x)),ta,sz,col,'center',o.font||state.textFont)}else{A=scr({x:p.x,y:a.y});B=scr({x:p.x,y:b.y});let sa=scr(a),sb=scr(b);ctx.beginPath();ctx.moveTo(sa.x,sa.y);ctx.lineTo(A.x,A.y);ctx.moveTo(sb.x,sb.y);ctx.lineTo(B.x,B.y);ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.stroke();ta={x:A.x+sz*.65,y:(A.y+B.y)/2};drawTextAt(ctx,o.text||dimFmt(Math.abs(b.y-a.y)),ta,sz,col,'center',o.font||state.textFont,-Math.PI/2)}arrowHead(ctx,A,B,arrow);arrowHead(ctx,B,A,arrow)}
else if(o.dim==='aligned'){const a=o.a,b=o.b,p=o.p||b,u=perpUnit(a,b),off=(p.x-a.x)*u.nx+(p.y-a.y)*u.ny,d1={x:a.x+u.nx*off,y:a.y+u.ny*off},d2={x:b.x+u.nx*off,y:b.y+u.ny*off};let A=scr(d1),B=scr(d2),SA=scr(a),SB=scr(b);ctx.beginPath();ctx.moveTo(SA.x,SA.y);ctx.lineTo(A.x,A.y);ctx.moveTo(SB.x,SB.y);ctx.lineTo(B.x,B.y);ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.stroke();arrowHead(ctx,A,B,arrow);arrowHead(ctx,B,A,arrow);drawTextAt(ctx,o.text||dimFmt(u.l),{x:(A.x+B.x)/2,y:(A.y+B.y)/2-sz*.55},sz,col,'center',o.font||state.textFont,Math.atan2(B.y-A.y,B.x-A.x))}
else if(o.dim==='angle'){const v=o.v||o.a,a=o.a,b=o.b,p=o.p||a,r=Math.max(8,dist(v,p)),aa=Math.atan2(a.y-v.y,a.x-v.x),bb=Math.atan2(b.y-v.y,b.x-v.x);let end=bb,start=aa;while(end<start)end+=Math.PI*2;const V=scr(v),A=scr({x:v.x+Math.cos(start)*r,y:v.y+Math.sin(start)*r}),B=scr({x:v.x+Math.cos(end)*r,y:v.y+Math.sin(end)*r});ctx.beginPath();ctx.moveTo(V.x,V.y);ctx.lineTo(scr(a).x,scr(a).y);ctx.moveTo(V.x,V.y);ctx.lineTo(scr(b).x,scr(b).y);ctx.arc(V.x,V.y,r*view.s,start,end);ctx.stroke();const ang=(end-start)*180/Math.PI,mid=(start+end)/2;drawTextAt(ctx,o.text||`${dimFmt(ang)}°`,{x:V.x+Math.cos(mid)*r*view.s*1.15,y:V.y+Math.sin(mid)*r*view.s*1.15},sz,col,'center',o.font||state.textFont)}
else if(o.dim==='radius'||o.dim==='diameter'){const c=o.c||o.a,r=o.r||dist(c,o.p||o.b),p=o.p||{x:c.x+r,y:c.y},C=scr(c),P=scr(p);ctx.beginPath();ctx.moveTo(C.x,C.y);ctx.lineTo(P.x,P.y);ctx.stroke();arrowHead(ctx,P,C,arrow);const label=o.text||(o.dim==='diameter'?`Ø${dimFmt(r*2)}`:`R${dimFmt(r)}`);drawTextAt(ctx,label,{x:(C.x+P.x)/2+sz*.25,y:(C.y+P.y)/2-sz*.25},sz,col,'left',o.font||state.textFont)}ctx.restore()}
function drawLeaderObject(o,hi=false){const col=hi?'#66aeea':objectColor(o),sz=(o.size||state.textSize||22)*view.s,a=scr(o.a),b=scr(o.b);ctx.save();ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=Math.max(.5,resolveLineweight(o)*view.s);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(b.x+sz*2,b.y);ctx.stroke();arrowHead(ctx,a,b,Math.max(5,sz*.42));drawTextAt(ctx,o.text||'NOTE',{x:b.x+sz*2.2,y:b.y-sz*.15},sz,col,'left',o.font||state.textFont);ctx.restore()}
function drawCenterMarkObject(o,hi=false){window.__iCAD_DIMENSION_V01__?.recomputeCenterMark?.(o,true);const col=hi?'#66aeea':objectColor(o),c=scr(o.c),r=Math.max(5,Math.min(16,(o.r||20)*view.s*.25));ctx.save();ctx.strokeStyle=col;ctx.lineWidth=Math.max(.5,resolveLineweight(o)*view.s);ctx.beginPath();ctx.moveTo(c.x-r,c.y);ctx.lineTo(c.x+r,c.y);ctx.moveTo(c.x,c.y-r);ctx.lineTo(c.x,c.y+r);ctx.stroke();ctx.restore()}
function dimensionBBox(o){let pts=[];['a','b','p','c','v'].forEach(k=>{if(o[k])pts.push(o[k])});if(o.dim==='radius'||o.dim==='diameter'){const c=o.c||o.a,r=o.r||0;pts.push({x:c.x-r,y:c.y-r},{x:c.x+r,y:c.y+r})}if(!pts.length)return {minx:0,miny:0,maxx:0,maxy:0};return {minx:Math.min(...pts.map(p=>p.x))-10,miny:Math.min(...pts.map(p=>p.y))-10,maxx:Math.max(...pts.map(p=>p.x))+10,maxy:Math.max(...pts.map(p=>p.y))+10}}
function hitDimension(o,p,tol=7/view.s){const b=dimensionBBox(o);return p.x>=b.minx-tol&&p.x<=b.maxx+tol&&p.y>=b.miny-tol&&p.y<=b.maxy+tol}
function updateDimensionPreview(p){if(!isDimensionMode(mode)||!dimPoints)return false;const pts=dimPoints;if((mode==='DIMLINEAR'||mode==='DIMALIGNED')&&pts.length===2){const axis=Math.abs(pts[1].x-pts[0].x)>=Math.abs(pts[1].y-pts[0].y)?'H':'V';temp=makeDimObject(mode==='DIMLINEAR'?'linear':'aligned',pts[0],pts[1],p,{axis});draw();return true}if(mode==='DIMANGULAR'&&pts.length===2){temp=makeDimObject('angle',pts[1],p,p,{v:pts[0],a:pts[1],b:p});draw();return true}if(mode==='LEADER'&&pts.length===1){temp={type:'leader',a:cloneObj(pts[0]),b:cloneObj(p),text:'NOTE',color:state.color,lw:state.lw,linetype:state.linetype,size:state.textSize||22,layer:layers.current};draw();return true}return false}
function dimensionAtPoint(p){if(mode==='CENTERMARK'){const i=hit(p),o=objects[i];if(i<0||!o||!['circle','arc'].includes(o.type)){log('CENTERMARK: select circle / arc');return}const ad=o.type==='arc'?arcData(o):null,c=o.type==='circle'?o.c:ad?.c,r=o.type==='circle'?o.r:ad?.r;if(!c){log('CENTERMARK: invalid arc');return}objects.push(applyDefaults({type:'centermark',c:cloneObj(c),r,color:state.color,lw:state.lw,linetype:state.linetype,layer:layers.current}));selected.clear();selected.add(objects.length-1);draw();log('CENTERMARK placed');return}
  if(mode==='DIMRADIUS'||mode==='DIMDIAMETER'){const i=hit(p),o=objects[i];if(i<0||!o||!['circle','arc'].includes(o.type)){log(`${mode}: select circle / arc`);return}const ad=o.type==='arc'?arcData(o):null,c=o.type==='circle'?o.c:ad?.c,r=o.type==='circle'?o.r:ad?.r;if(!c){log(`${mode}: invalid arc`);return}const pp={x:c.x+r*.92,y:c.y-r*.38};objects.push(applyDefaults({type:'dimension',dim:mode==='DIMDIAMETER'?'diameter':'radius',c:cloneObj(c),r,p:pp,color:state.color,lw:state.lw,linetype:state.linetype,size:state.textSize||22,layer:layers.current}));selected.clear();selected.add(objects.length-1);draw();log(`${mode} placed`);return}
  if(!dimPoints)dimPoints=[];dimPoints.push(cloneObj(p));
  if(mode==='DIMLINEAR'||mode==='DIMALIGNED'){if(dimPoints.length===1){log(`${mode}: specify second extension point`);return}if(dimPoints.length===2){log(`${mode}: specify dimension line location`);return}const a=dimPoints[0],b=dimPoints[1],q=dimPoints[2],axis=Math.abs(b.x-a.x)>=Math.abs(b.y-a.y)?'H':'V';objects.push(makeDimObject(mode==='DIMLINEAR'?'linear':'aligned',a,b,q,{axis}));selected.clear();selected.add(objects.length-1);dimPoints=null;temp=null;draw();log(`${mode} placed`);return}
  if(mode==='DIMANGULAR'){if(dimPoints.length===1){log('DIMANGULAR: specify first arm point');return}if(dimPoints.length===2){log('DIMANGULAR: specify second arm point');return}const v=dimPoints[0],a=dimPoints[1],b=dimPoints[2],p3={x:v.x+(a.x-v.x+b.x-v.x)/2,y:v.y+(a.y-v.y+b.y-v.y)/2};objects.push(makeDimObject('angle',a,b,p3,{v:cloneObj(v),a:cloneObj(a),b:cloneObj(b)}));selected.clear();selected.add(objects.length-1);dimPoints=null;temp=null;draw();log('DIMANGULAR placed');return}
  if(mode==='LEADER'){if(dimPoints.length===1){log('LEADER: specify landing point');return}const txt=prompt('Leader text','NOTE')||'NOTE';objects.push(applyDefaults({type:'leader',a:cloneObj(dimPoints[0]),b:cloneObj(dimPoints[1]),text:txt,color:state.color,lw:state.lw,linetype:state.linetype,size:state.textSize||22,layer:layers.current}));selected.clear();selected.add(objects.length-1);dimPoints=null;temp=null;draw();log('LEADER placed');return}
}


function safeBlockName(name){let n=String(name||'').trim().replace(/[^\w\-一-龥]/g,'_');return n||('BLOCK_'+(Object.keys(blockDefinitions.items||{}).length+1))}
function getBlockDefinition(name){const key=String(name||blockDefinitions.current||'').trim();return key&&blockDefinitions.items?blockDefinitions.items[key]:null}
function blockDefBBox(def){if(!def||!Array.isArray(def.objects)||!def.objects.length)return {minx:-25,miny:-18,maxx:25,maxy:18};return def.objects.map(bbox).reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)}))}
function normalizeBlockObject(o,base){const n=cloneObj(o);moveObj(n,-base.x,-base.y);delete n.group;delete n.locked;return n}
function createBlockDefinitionFromSelection(name){const idx=[...selected].filter(i=>objects[i]&&!isObjectLocked(objects[i]));if(!idx.length){log('BMAKE: select model objects first, then BMAKE name');return null}const key=safeBlockName(name||prompt('Block name',blockDefinitions.current||'BLOCK_1')||'');if(!key){log('BMAKE: cancelled');return null}const boxes=idx.map(i=>bbox(objects[i]));const b=boxes.reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)}));const base={x:(b.minx+b.maxx)/2,y:(b.miny+b.maxy)/2};const members=idx.map(i=>normalizeBlockObject(objects[i],base));const def={name:key,base:{x:0,y:0},createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),objects:members,attributes:[],sourceCount:members.length};blockDefinitions.items[key]=def;blockDefinitions.current=key;log(`BMAKE ${key}: ${members.length} object(s) stored as CAD block definition`);return def}
function insertBlockReference(name,p,scale=1){const key=safeBlockName(name||pendingBlockInsertName||blockDefinitions.current);const def=getBlockDefinition(key);if(!def){log('INSERTBLOCK: no such block. Use BMAKE name first');return null}const b=blockDefBBox(def),w=Math.max(8,b.maxx-b.minx)*Math.abs(scale||1),h=Math.max(8,b.maxy-b.miny)*Math.abs(scale||1);const attrs={};(def.attributes||[]).forEach(a=>attrs[a.tag]=a.defaultValue||a.value||'');const o=applyDefaults({type:'block',name:key,p:cloneObj(p),w,h,scale:scale||1,rotation:0,attrs,color:state.color,lw:state.lw,linetype:state.linetype,layer:layers.current});objects.push(o);selected.clear();selected.add(objects.length-1);draw();log(`INSERTBLOCK ${key}: placed block reference`);return o}
function blockChildWorld(block,child){const sc=Number.isFinite(block.scale)?block.scale:1;const o=cloneObj(child);const xf=p=>({x:block.p.x+p.x*sc,y:block.p.y+p.y*sc});['a','b','c','m','p','v'].forEach(k=>{if(o[k])o[k]=xf(o[k])});if(o.pts)o.pts=o.pts.map(xf);if(o.r)o.r*=Math.abs(sc);if(o.r1)o.r1*=Math.abs(sc);if(o.r2)o.r2*=Math.abs(sc);if(o.rx)o.rx*=sc;if(o.ry)o.ry*=sc;if(o.size)o.size*=Math.abs(sc);return o}
function blockWorldObjects(block){const def=getBlockDefinition(block.name);if(!def||!Array.isArray(def.objects))return [];return def.objects.map(o=>blockChildWorld(block,o))}
function drawBlockReference(o,hi=false){const def=getBlockDefinition(o.name);if(def&&def.objects&&def.objects.length){ctx.save();for(const child of blockWorldObjects(o))drawObj(child,hi);ctx.restore();const b=bbox(o),a=scr({x:b.minx,y:b.miny}),c=scr({x:b.maxx,y:b.maxy});ctx.save();ctx.strokeStyle=hi?'#66aeea':'rgba(180,220,255,.55)';ctx.setLineDash([4,3]);ctx.lineWidth=1;ctx.strokeRect(a.x,a.y,c.x-a.x,c.y-a.y);ctx.setLineDash([]);ctx.fillStyle=hi?'#66aeea':'#9fd0ff';ctx.font=`${11*Math.max(.8,view.s)}px Arial`;ctx.fillText(o.name||'BLOCK',a.x+4,a.y+13);const attrs=o.attrs||{};let yy=a.y+26;Object.keys(attrs).slice(0,4).forEach(k=>{ctx.fillText(`${k}: ${attrs[k]}`,a.x+4,yy);yy+=12});ctx.restore();return true}return false}
function blockListSummary(){const names=Object.keys(blockDefinitions.items||{});if(!names.length)return 'No block definitions';return names.map(n=>{const d=blockDefinitions.items[n];const refs=objects.filter(o=>o&&o.type==='block'&&o.name===n).length;return `${n}: ${d.objects?.length||0} obj / ${d.attributes?.length||0} att / ${refs} ref`}).join(' | ')}
function blockManagerPanel(){showHelpPanel('iCAD V0.98 Block Manager',[{heading:'Block Definitions',lines:[blockListSummary()]},{heading:'Commands',lines:['`BMAKE name` create block definition from selected model objects.','`INSERTBLOCK name` / `BINSERT name` insert a block reference.','`BLOCKATTR block tag default` add an attribute definition.','`ATTEDIT tag value` edit selected block attribute.','`ATTSYNC` sync selected/all block attributes from definitions.','`EXPLODE` expands a block reference into regular CAD geometry.','`BLOCKPURGE` removes unused block definitions.']},{heading:'Boundary',lines:['This is CAD Block / Xref workflow, not Illustrator Symbol Library.']}]);log('BLOCKMAN: '+blockListSummary())}
function addBlockAttribute(args,rest){const name=safeBlockName(args[0]||blockDefinitions.current);const tag=String(args[1]||'').trim().toUpperCase();const defaultValue=args.length>2?args.slice(2).join(' '):'';const def=getBlockDefinition(name);if(!def){log('BLOCKATTR: use BLOCKATTR blockName TAG default');return}if(!tag){log('BLOCKATTR: enter attribute tag');return}def.attributes=def.attributes||[];const old=def.attributes.find(a=>a.tag===tag);if(old)old.defaultValue=defaultValue;else def.attributes.push({tag,defaultValue});def.updatedAt=new Date().toISOString();syncBlockAttributes(name);log(`BLOCKATTR ${name}.${tag} = ${defaultValue}`)}
function syncBlockAttributes(name=''){let n=0;objects.forEach(o=>{if(o&&o.type==='block'&&(!name||o.name===name)){const def=getBlockDefinition(o.name);if(def){o.attrs=o.attrs||{};(def.attributes||[]).forEach(a=>{if(o.attrs[a.tag]===undefined)o.attrs[a.tag]=a.defaultValue||''});n++}}});draw();log(`ATTSYNC: ${n} block reference(s) synchronized`)}
function editBlockAttribute(args,rest){const arr=[...selected].map(i=>objects[i]).filter(o=>o&&o.type==='block');if(!arr.length){log('ATTEDIT: select a block reference first');return}const tag=String(args[0]||'').trim().toUpperCase();const val=args.slice(1).join(' ');if(!tag){log('ATTEDIT: use ATTEDIT TAG value');return}arr.forEach(o=>{o.attrs=o.attrs||{};o.attrs[tag]=val});draw();log(`ATTEDIT ${tag}: ${arr.length} block reference(s) updated`)}
function purgeUnusedBlocks(){const used=new Set(objects.filter(o=>o&&o.type==='block').map(o=>o.name));let removed=0;Object.keys(blockDefinitions.items||{}).forEach(n=>{if(!used.has(n)){delete blockDefinitions.items[n];removed++}});if(!blockDefinitions.items[blockDefinitions.current])blockDefinitions.current=Object.keys(blockDefinitions.items||{})[0]||'';log(`BLOCKPURGE: ${removed} unused definition(s) removed`)}
function blockQaStatus(){const defs=Object.keys(blockDefinitions.items||{}).length,refs=objects.filter(o=>o&&o.type==='block').length,missing=objects.filter(o=>o&&o.type==='block'&&!getBlockDefinition(o.name)).length;log(`BLOCKQA V0.98: ${defs} definition(s), ${refs} reference(s), ${missing} missing definition(s), current ${blockDefinitions.current||'none'}`)}

function resetTransient(keepModeState=false){basePoint=null;opBase=null;mirrorP1=null;offsetTarget=null;filletFirst=null;chamferFirst=null;polyPoints=null;arcPoints=null;dimPoints=null;temp=null;ghost=null;drag=null;selectFirst=null;selbox.style.display='none';if(!keepModeState){trimBoundary=null;extendBoundary=null;trimAll=false;extendAll=false;offsetThrough=false;resetPolygonCommandState(mode==='POLYGON')};if(typeof draftingClearTransient==='function')draftingClearTransient('resetTransient')}
function __iCADBaseSetMode(m){if(m==='ERASE'&&selected.size){mode='ERASE';lastCommand='ERASE';resetTransient();const r=eraseActiveSelection('ERASE');mode='SELECT';document.querySelectorAll('[data-cmd]').forEach(b=>b.classList.toggle('active',false));log(r.erased?`ERASE complete · ${r.erased} object(s)`:'ERASE: no erasable objects');return}mode=m;lastCommand=m;resetTransient();document.querySelectorAll('[data-cmd]').forEach(b=>b.classList.toggle('active',b.dataset.cmd===m));if(m==='OFFSET')log(`OFFSET: distance ${offsetDistance}. Select object or type distance / T`);else if(m==='TRIM')log('TRIM: select cutting edge or type TR ALL');else if(m==='EXTEND')log('EXTEND: select boundary edge or type EX ALL');else if(m==='IMAGEATTACH'){log(bitmapPendingData?'IMAGEATTACH: specify first corner':'IMAGEATTACH: choose bitmap file');setTimeout(()=>{if(!bitmapPendingData)bitmapFile?.click()},0)}else if(m==='MATCHPROP')log('MATCHPROP: select source object, then target')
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
 const run=(i,v)=>i<0?__iCADBaseSetMode(v):__iCADModeModules[i].fn(v,n=>run(i-1,n));
 return run(limit-1,value);
}
function __iCADModeSnapshot(){const count=__iCADModeModules.length;return value=>__iCADDispatchMode(value,count)}
function setMode(value){return __iCADDispatchMode(value)}
window.__iCAD_LEGACY_MODE_REGISTRY__={list:()=>__iCADModeModules.map(x=>x.name),count:()=>__iCADModeModules.length,snapshot:__iCADModeSnapshot};

document.body.addEventListener('click',e=>{const b=e.target.closest('[data-cmd]');if(!b)return;const c=b.dataset.cmd;if(b.classList.contains('classic-cmd')||b.dataset.run==='cmd'||DIRECT_ROUTE_COMMANDS.has(c)){cmd(c);return}if(['GRID2','SNAP2','ORTHO2','OSNAP2'].includes(c)){toggle(c.replace('2',''));return}if(['ENDPOINT','MIDPOINT','CENTER','QUADRANT','NODE','NEAREST','INTERSECTION','APPINT','EXTENSION','TANGENT','PERP','PARALLEL','INSERTSNAP'].includes(c)){v31SetOsnapOverride(c);return}if(c==='FROM'){cmd('FROM');return}if(c==='TT'){cmd('TT');return}if(c==='OTRACK'){toggle('OTRACK');return}if(c==='NON'){cmd('NON');return}if(c==='OSNAPSET'){e.preventDefault();e.stopPropagation();cmd('OSNAPSET');return}if(c==='LOCK'){toggleLockSelected();return}if(c==='FRONT'){bringFront();return}if(c==='FORWARD'){bringForward();return}if(c==='BACK'){sendBack();return}if(c==='BACKWARD'){sendBackward();return}if(c==='ZOOME'){zoomExtents();return}if(c==='ZOOMP'){zoomPrevious();return}if(c==='PAN'){setMode('PAN');return}if(c==='QSELECT')setMode('SELECT');else setMode(c)});

function isFullscreen(){return false}
function toggle(k){
 const key=String(k||'').toUpperCase();flags[key]=!flags[key];if(key==='ORTHO'&&flags.ORTHO)flags.POLAR=false;if(key==='POLAR'&&flags.POLAR)flags.ORTHO=false;if(key==='OSNAP'&&flags.OSNAP)osnapMode='PERSISTENT';if(key==='OTRACK'&&!flags.OTRACK){osnapTrackPoints=osnapTrackPoints.filter(t=>t.temporary);showTrackGuides?.(null)}updateStatusToggles();saveCadTrackingSettings();if(['GRID','SNAP','ORTHO'].includes(key))window.__iCAD_DOCUMENT_MANAGER_V01__?.markDirty?.('drafting-setting-'+key.toLowerCase());draw();log(`${key}: ${flags[key]?'ON':'OFF'}`)
}
function normalizeUrl(raw){
  raw=String(raw||'').trim();
  if(!raw)return homeUrl||location.href;
  if(/^https?:\/\//i.test(raw))return raw;
  if(raw.startsWith('//'))return location.protocol+raw;
  if(raw.startsWith('/'))return location.origin+raw;
  if(raw.includes('.')&&!raw.includes(' '))return 'https://'+raw;
  try{return new URL(raw,location.href).href}catch(e){return raw}
}
function setHomeUrl(raw){homeUrl=normalizeUrl(raw||location.href);icadStorage.setItem(storageKeys.home,homeUrl);log('HOMEURL set: '+homeUrl)}
function openUrl(raw){const url=normalizeUrl(raw||homeUrl);window.open(url,'_blank','noopener');log('Open URL: '+url)}
function promptOpenUrl(){const u=prompt('Open URL',homeUrl||'https://');if(u)openUrl(u)}
function openHomeUrl(){openUrl(homeUrl||location.href)}
function goBackPage(){history.length>1?history.back():log('Browser Back: no previous page')}
function reloadPage(){location.reload()}
function updateCompactMode(){
  const auto=(window.innerHeight<=760||window.innerWidth<=1180);
  const ultraAuto=(window.innerHeight<=660||window.innerWidth<=1040);
  const forcedUltra=(window.innerWidth<=940||window.innerHeight<=620);
  const ultra=compactMode==='ULTRA'||forcedUltra||(compactMode==='AUTO'&&ultraAuto);
  const compact=!ultra&&(compactMode==='ON'||(compactMode==='AUTO'&&auto));
  app?.classList.toggle('compact-tools',compact);
  app?.classList.toggle('ultra-compact-tools',ultra);
  const b=$('#COMPACT');
  if(b){
    b.classList.toggle('active',compact||ultra);
    b.textContent=compactMode==='AUTO'?(ultra?'極簡A':compact?'緊縮A':'自動'):(compactMode==='ULTRA'?'極簡':compactMode);
  }
}
function setCompactMode(v){
  v=String(v||'').toUpperCase();
  if(!['ON','OFF','AUTO','ULTRA'].includes(v)){
    compactMode=compactMode==='AUTO'?'ON':compactMode==='ON'?'ULTRA':compactMode==='ULTRA'?'OFF':'AUTO';
  }else compactMode=v;
  icadStorage.setItem(storageKeys.compact,compactMode);updateCompactMode();log('Compact Toolbar: '+compactMode);draw();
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
function closeMenuPopup(){const ctx={popup:menuPopup};__iCADRunMenuLifecycle('beforeClose',ctx);if(menuPopup){menuPopup.classList.remove('help');menuPopup.style.display='none';menuPopup.innerHTML=''}document.querySelectorAll('.menubar span').forEach(x=>x.classList.remove('menu-active'));__iCADRunMenuLifecycle('afterClose',ctx)}
function runMenuCommand(cmdText){
  closeMenuPopup();
  if(cmdText==='OPENURL_PROMPT'){promptOpenUrl();return}
  if(cmdText==='HOMEURL_PROMPT'){const u=prompt('Set iCAD Home URL',homeUrl||location.href);if(u)setHomeUrl(u);return}
  if(cmdText==='IMGOPACITY_PROMPT'){const v=prompt('Image opacity 0-100','50');if(v!==null)cmd('IMGOPACITY '+v);return}
  cmd(cmdText);
}
function openMenuPopup(label,el){
  if(!menuPopup)return;
  const menuCtx={label,el,popup:menuPopup};__iCADRunMenuLifecycle('beforeOpen',menuCtx);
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
  log(label+': menu ready');__iCADRunMenuLifecycle('afterOpen',menuCtx);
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
  compactMode=icadStorageGet(storageKeys.compact,icadStorageGet(storageKeys.legacyCompact,compactMode||'ON'));
  initToolbarWheelScroll();
  initMenuDropdowns();
  $('#WEBBACK')?.addEventListener('click',goBackPage);
  $('#WEBHOME')?.addEventListener('click',openHomeUrl);
  $('#BRANDHOME')?.addEventListener('click',openHomeUrl);
  $('#WEBOPEN')?.addEventListener('click',promptOpenUrl);
  $('#COMPACT')?.addEventListener('click',()=>setCompactMode());
  updateTopbarProps();
}



function finishOpenDrawCommand(reason='end'){
  if(mode==='LINE'&&basePoint){basePoint=null;temp=null;draw();log('LINE '+reason);return true}
  if(['PLINE','SPLINE','REVISION','SKETCH'].includes(mode)&&polyPoints&&polyPoints.length>1){
    objects.push(applyDefaults({type:mode.toLowerCase(),pts:polyPoints.slice(),color:state.color,lw:state.lw,linetype:state.linetype,layer:layers.current}));
    polyPoints=null;basePoint=null;temp=null;draw();log(mode+' '+reason);return true
  }
  return false
}
function undoOpenDrawVertex(){
  if(mode==='LINE'&&basePoint){basePoint=null;temp=null;draw();log('LINE: last segment cancelled');return true}
  if(['PLINE','SPLINE','REVISION','SKETCH'].includes(mode)&&polyPoints&&polyPoints.length){
    polyPoints.pop();
    if(polyPoints.length){basePoint=polyPoints[polyPoints.length-1];temp=null;log(mode+': vertex removed')}else{polyPoints=null;basePoint=null;temp=null;log(mode+': cancelled')}
    draw();return true
  }
  return false
}
function cancelActiveCommandToSelect(msg='Cancel'){
  closeMenuPopup();
  const rolledBack=historyRollback();
  selected.clear();resetTransient();setMode('SELECT');draw();log(msg+(rolledBack?' · transaction rolled back':''));
}
function cadStabilityQaPanel(){
  const rail=getComputedStyle(document.querySelector('.main')).gridTemplateColumns;
  const top=getComputedStyle(app).gridTemplateRows;
  const lines=[`Version: V1.10 Core CAD Completion Alpha`,`Grid rows: ${top}`,`Rail columns: ${rail}`,`Left/right target: 57px / 57px unified rail shell`,`Toolbar cell target: 23px square; visual button 21px square`,`Command/status target: 46px / 26px`,`Mode: ${mode}; selected: ${selected.size}; objects: ${objects.length}`,`CAD first pass: ESC reset, Enter/Space draw finish, C closes PLINE, U removes open draw vertex, LINE continues from last end.`];
  showHelpPanel('iCAD V0.98.4 CAD Stability / Toolbar Metrics QA',[{heading:'AutoCAD Reference Calibration',lines:lines.slice(0,6)},{heading:'CAD Stability First Pass',lines:lines.slice(6)},{heading:'Boundary',lines:['AutoCAD SVG is used only as a dimensional ruler for density, not as icon/brand copying.','Other starter style packs remain paused; PosterLad is the active style direction.']}]);
  log('CADSTABLEQA V0.98.4: unified toolbar metrics + OSNAP / OTRACK / POLAR ready');
}
function pauseNonPosterLadStylePacks(){
  const keys=grammarSystemKeys().filter(k=>k!=='POSTERLAD');
  showHelpPanel('iCAD V0.98 Style Scope',[{heading:'Active Scope',lines:['PosterLad remains the only active style development direction.','Bauhaus / Swiss Poster / Japanese Minimal starter packs may remain inside the registry only as paused smoke-test material.','No new package, document, or mainline work will expand non-PosterLad styles.']},{heading:'Loaded but Paused',lines:keys.length?keys:['No non-PosterLad grammar currently loaded.']},{heading:'Work Direction',lines:['Use `PLAD`, `POSTERDB`, `MAKEPOSTER`, `VARIATE`, `PLADBOARD 12` for current creative testing.']}]);
  log('STYLEPAUSE V0.98: non-PosterLad style work paused');
}
function posterLadWorkflowPanel(){
  showHelpPanel('PosterLad：功能操作方式與作品關係',[{heading:'作品關係',lines:['PosterLad 在 iCAD 中不是濾鏡，而是一組可編輯幾何海報語法。','作品由四層關係構成：色盤 Palette、構圖 Composition、母題 Motif、變體 Variant。','生成結果仍是可選取、可移動、可修改的 iCAD 幾何物件。']},{heading:'基本流程',lines:['`PLAD`：載入 PosterLad 工作狀態。','`POSTERDB`：查看目前資料庫、色盤、構圖、母題。','`PLADPALETTE LIST`：看色盤；`PLADPALETTE POSTERLAD_BOLD` 切換色盤。','`PLADCOMPOSITION LIST`：看構圖；`PLADCOMPOSITION POSTERLAD_MOSAIC_GRID` 切換構圖。','`PLADMOTIF LIST`：看母題；`PLADMOTIF CIRCLE_STACK` 切換母題。','`MAKEPOSTER`：依目前設定生成一張作品。','`VARIATE`：保留語法方向，產生下一張變體。','`PLADBOARD 12`：一次做 12 張，用來挑方向。']},{heading:'創作判斷',lines:['色盤決定情緒與視覺張力。','構圖決定作品骨架與視線路徑。','母題決定局部節奏與符號感。','變體用來探索，不是最終答案；挑出一張後再回到 CAD 工具修。']},{heading:'目前範圍',lines:['V0.98 暫停其他風格深化，先把 CAD 穩定與 PosterLad 工作流做深。']}]);
  log('PLADWORKFLOW V0.98: PosterLad workflow panel opened');
}

function closePolylineFromCommand(){if(!polyPoints||polyPoints.length<2){log('PLINE: need 2+ points before Close');return true}let pts=polyPoints.slice();if(dist(pts[0],pts[pts.length-1])>1e-6)pts.push(cloneObj(pts[0]));objects.push(applyDefaults({type:'pline',pts,color:state.color,lw:state.lw,linetype:state.linetype,layer:layers.current,closed:true}));polyPoints=null;basePoint=null;temp=null;draw();log('PLINE closed');return true}

/* V2.00 Geometry Platform Beta: DXF import + consolidated platform QA. */
let lastDxfImportReport={status:'NONE',entities:0,imported:0,skipped:0,types:{},warnings:[]};
function dxfPairs(src){const lines=String(src||'').replace(/\r/g,'').split('\n');const a=[];for(let i=0;i+1<lines.length;i+=2)a.push([String(lines[i]).trim(),String(lines[i+1]).trim()]);return a}
function dxfNum(v,fb=0){const n=Number(v);return Number.isFinite(n)?n:fb}
function dxfEntityFromPairs(type,pairs){const get=(c,fb='')=>{const q=pairs.find(x=>x[0]===String(c));return q?q[1]:fb};const all=c=>pairs.filter(x=>x[0]===String(c)).map(x=>x[1]);const layer=get(8,'0');
  if(type==='LINE')return applyDefaults({type:'line',a:{x:dxfNum(get(10)),y:-dxfNum(get(20))},b:{x:dxfNum(get(11)),y:-dxfNum(get(21))},layer});
  if(type==='CIRCLE')return applyDefaults({type:'circle',c:{x:dxfNum(get(10)),y:-dxfNum(get(20))},r:Math.abs(dxfNum(get(40))),layer});
  if(type==='ARC'){const c={x:dxfNum(get(10)),y:-dxfNum(get(20))},r=Math.abs(dxfNum(get(40))),a0=dxfNum(get(50))*Math.PI/180,a1=dxfNum(get(51))*Math.PI/180;const p=t=>({x:c.x+r*Math.cos(t),y:c.y-r*Math.sin(t)});let mid=a0+(((a1-a0)%(Math.PI*2)+Math.PI*2)%(Math.PI*2))/2;return applyDefaults({type:'arc',a:p(a0),m:p(mid),b:p(a1),layer})}
  if(type==='LWPOLYLINE'){const xs=all(10).map(Number),ys=all(20).map(Number),pts=[];for(let i=0;i<Math.min(xs.length,ys.length);i++)if(Number.isFinite(xs[i])&&Number.isFinite(ys[i]))pts.push({x:xs[i],y:-ys[i]});if(pts.length<2)return null;const closed=(parseInt(get(70,'0'))&1)===1;if(closed&&dist(pts[0],pts[pts.length-1])>geometryTolerance)pts.push(cloneObj(pts[0]));return applyDefaults({type:closed?'polygon':'pline',pts,closed,layer})}
  return null}
function importDxfText(src){const pairs=dxfPairs(src);const supported=new Set(['LINE','CIRCLE','ARC','LWPOLYLINE']);let imported=0,skipped=0,entities=0,types={},warnings=[];historyPrepare('DXF Import');for(let i=0;i<pairs.length;i++){if(pairs[i][0]!=='0'||!supported.has(pairs[i][1]))continue;const type=pairs[i][1];entities++;let j=i+1,ep=[];while(j<pairs.length&&pairs[j][0]!=='0'){ep.push(pairs[j]);j++}i=j-1;try{const o=dxfEntityFromPairs(type,ep);if(o){if(!layers.items[o.layer])layers.items[o.layer]={name:o.layer,color:'#ffffff',visible:true,locked:false};objects.push(o);imported++;types[type]=(types[type]||0)+1}else skipped++}catch(e){skipped++;warnings.push(type+': '+e.message)}}historyCommit();selected.clear();if(imported){for(let k=Math.max(0,objects.length-imported);k<objects.length;k++)selected.add(k);zoomExtents()}draw();lastDxfImportReport={status:imported?'OK':'EMPTY',entities,imported,skipped,types,warnings};log(`DXFIN: imported ${imported}/${entities}, skipped ${skipped}`);return lastDxfImportReport}
function startDxfImport(){if(!dxfFile){log('DXFIN: file input unavailable');return}dxfFile.value='';dxfFile.onchange=()=>{const f=dxfFile.files&&dxfFile.files[0];if(!f)return;const r=new FileReader();r.onload=()=>importDxfText(r.result);r.onerror=()=>log('DXFIN: read error');r.readAsText(f)};dxfFile.click()}
function dxfImportQaPanel(){const r=lastDxfImportReport;showHelpPanel('iCAD V2.00 DXF Import QA',[{heading:'Last DXF Import',lines:[`Status: ${r.status}`,`Entities: ${r.entities}`,`Imported: ${r.imported}`,`Skipped: ${r.skipped}`,`Types: ${Object.entries(r.types||{}).map(([k,v])=>k+' '+v).join(', ')||'none'}`]},{heading:'Supported in V2.00 Beta',lines:['LINE','CIRCLE','ARC','LWPOLYLINE','Layer names (group code 8)']},{heading:'Boundary',lines:['This is an ASCII DXF bridge, not a full DXF implementation.','Unsupported entities are skipped without aborting the drawing.']}])}
function v2PlatformQa(){const g=typeof geometryAudit==='function'?geometryAudit():{objects:objects.length,invalid:0,zeroLen:0};const layerNames=Object.keys(layers.items||{}),blockDefs=Object.keys(blockDefinitions.items||{});const recipeCount=objects.filter(o=>o&&o.sourceRecipeId).length;const locked=objects.filter(o=>o&&isObjectLocked(o)).length;showHelpPanel('iCAD V2.00 Geometry Platform QA',[{heading:'CAD Core',lines:[`Objects: ${objects.length}`,`Invalid: ${g.invalid||0}`,`Zero-length: ${g.zeroLen||0}`,`Undo states: ${undoStack.length}`,`Redo states: ${redoStack.length}`]},{heading:'Managers',lines:[`Layers: ${layerNames.length} / current ${layers.current}`,`Block definitions: ${blockDefs.length}`,`Locked objects: ${locked}`,`Layouts: ${Object.keys(layouts.items||{}).length}`]},{heading:'Automation Bridge',lines:[`Recipe-origin objects: ${recipeCount}`,`Last Auto Optimize: ${lastAutoDrawReport.status}`,`Last DXF Import: ${lastDxfImportReport.status} / ${lastDxfImportReport.imported} imported`,`SVG import count: ${lastSvgImportReport.count||0}`]},{heading:'V2.00 Commands',lines:['`V2QA` platform status','`DXFIN` import ASCII DXF','`DXFINQA` last DXF report','`AUTODRAW` Recipe → CAD','`AUTOOPTIMIZE ALL` clean geometry','`LAYMAN` / `BLOCKMAN` managers','`EXPORTDXF` / `EXPORTSVG` exchange output','`PREFLIGHT` consolidated drawing QA']},{heading:'Scope',lines:['PosterLad remains paused.','V2.00 Beta prioritizes a stable geometry platform and import/export bridges.']}]);log(`V2QA: objects ${objects.length}, layers ${layerNames.length}, blocks ${blockDefs.length}`)}

function selectAllVisible(){selected.clear();objects.forEach((o,i)=>{if(isObjectVisible(o))selected.add(i)});rememberSelection();draw();log('SELECTALL: '+selected.size)}
function selectNone(){rememberSelection();selected.clear();draw();log('SELECTNONE')}
function selectInvert(){const next=new Set();objects.forEach((o,i)=>{if(isObjectVisible(o)&&!selected.has(i))next.add(i)});rememberSelection();selected=next;draw();log('SELECTINVERT: '+selected.size)}
function selectByType(type){const t=String(type||'').trim().toLowerCase();if(!t){log('SELECTTYPE: specify entity type');return}selected.clear();objects.forEach((o,i)=>{if(isObjectVisible(o)&&String(o.type||'').toLowerCase()===t)selected.add(i)});rememberSelection();draw();log('SELECTTYPE '+t.toUpperCase()+': '+selected.size)}
function selectByLayerName(name){const n=String(name||'').trim();if(!n){log('SELECTLAYER: specify layer name');return}selected.clear();objects.forEach((o,i)=>{if(isObjectVisible(o)&&String(o.layer||'0').toUpperCase()===n.toUpperCase())selected.add(i)});rememberSelection();draw();log('SELECTLAYER '+n+': '+selected.size)}
function selectionQa(){
 const byType={},byLayer={};let hidden=0,locked=0;
 objects.forEach((o,i)=>{if(!isObjectVisible(o))hidden++;if(isObjectLocked(o))locked++;if(selected.has(i)){const t=String(o.type||'unknown').toUpperCase(),l=String(o.layer||'0');byType[t]=(byType[t]||0)+1;byLayer[l]=(byLayer[l]||0)+1}});
 log(`V2.20 SELECT QA | selected=${selected.size} visible=${objects.length-hidden}/${objects.length} locked=${locked} | types=${Object.entries(byType).map(([k,v])=>k+':'+v).join(',')||'none'} | layers=${Object.entries(byLayer).map(([k,v])=>k+':'+v).join(',')||'none'}`)
}
function osnapQa(){const on=Object.keys(osnapSettings).filter(k=>osnapSettings[k]);log(`V2.20 OSNAP QA | master=${flags.OSNAP?'ON':'OFF'} mode=${osnapMode} persistent=${on.join(',')||'none'} OTRACK=${flags.OTRACK?'ON':'OFF'} POLAR=${flags.POLAR?'ON':'OFF'} angle=${polarSettings.angle}`)}
function v220Qa(){selectionQa();osnapQa();log('V2.20 QA: Selection + OSNAP commands ready')}
function __iCADMenuEl(key){return document.querySelector('.menubar [data-menu-key="'+String(key||'').toUpperCase()+'"]')}
function __iCADBaseCommand(c){
  const raw=String(c||'').trim();
  if(!raw)return;
  const upper=raw.toUpperCase();
  const parts=raw.split(/\s+/), head=(parts[0]||'').toUpperCase(), arg=parts[1], argUpper=(arg||'').toUpperCase();
  const rest=raw.slice(parts[0].length).trim();
  if(['UNDO','U'].includes(head)&&!(['PLINE','SPLINE','REVISION','SKETCH','LINE'].includes(mode)&&((polyPoints&&polyPoints.length)||basePoint))){cadUndo();return}
  if(['REDO','RDO'].includes(head)){cadRedo();return}
  if(['SELECTPREVIOUS','SELPREV','PREVIOUS'].includes(head)){selectPreviousSet();return}
  if(['SELECTLAST','SELLAST','LAST'].includes(head)){selectLastObject();return}
  if(['CORECADQA','V110QA','HISTORYQA'].includes(head)){showHelpPanel('iCAD V1.10 Core CAD QA',[{heading:'Modify Core',lines:['JOIN / BREAK / BREAKPOINT / FILLET / CHAMFER / MIRROR / ARRAY / ARRAYPOLAR / STRETCH are active.']},{heading:'History',lines:['UNDO / REDO and Ctrl+Z / Ctrl+Y restore geometry snapshots.','Up to 80 edit states are retained in memory.']},{heading:'Selection',lines:['SELECTPREVIOUS restores the previous selection set.','SELECTLAST selects the most recently created object.','Repeated clicking cycles overlapping objects.']},{heading:'PosterLad Readiness',lines:['After basic CAD testing, use PLADWORKFLOW, PLAD, MAKEPOSTER, VARIATE, PLADBOARD 12.']}]);return}
  if(['JOIN','BREAK','BREAKPOINT','FILLET','CHAMFER','MIRROR','ARRAY','ARRAYPOLAR','STRETCH','TRIM','EXTEND','OFFSET','MOVE','COPY','ROTATE','SCALE','EXPLODE','DIVIDE'].includes(head)){historyPrepare(head);setTimeout(historyCommit,0)}
  if(['C','CLOSE'].includes(head)&&['PLINE','SPLINE','REVISION','SKETCH'].includes(mode)&&polyPoints){closePolylineFromCommand();return}
  if(['U','UNDO'].includes(head)&&undoOpenDrawVertex())return;
  if(['MODEL','MODELSPACE'].includes(head)){switchToModelSpace();return}
  if(head==='LAYOUT'){handleLayoutCommand(parts.slice(1));return}
  if(['LAYOUTLIST','LAYOUTINFO'].includes(head)){layoutInfo();return}
  if(['LAYOUTNEW'].includes(head)){handleLayoutCommand(['NEW',arg||('Layout'+(layoutNames().length+1))]);return}
  if(['LAYOUTSET'].includes(head)){handleLayoutCommand(['SET',arg]);return}
  if(['PAPERSPACE','PSPACE','PS'].includes(head)){if(viewportEdit)exitViewportEdit();else switchToLayoutSpace();return}
  if(['MSPACE','MS'].includes(head)){if(currentSpace!=='LAYOUT')switchToLayoutSpace();enterViewportEdit(activeViewportIndex);return}
  if(['VPORT','VIEWPORT','MVIEW'].includes(head)){handleViewportCommand(parts.slice(1));return}
  if(['VPORT2'].includes(head)){setViewportTiling(2);return}
  if(['VPORT3'].includes(head)){setViewportTiling(3);return}
  if(['VPORT4'].includes(head)){setViewportTiling(4);return}
  if(['VPORTADD','VPADD'].includes(head)){addViewport();return}
  if(['VPORTDEL','VPDEL'].includes(head)){deleteActiveViewport();return}
  if(['VPLOCK','VPORTLOCK'].includes(head)){setActiveViewportLock(boolFromArg(arg,true));return}
  if(['VPUNLOCK','VPORTUNLOCK'].includes(head)){setActiveViewportLock(false);return}
  if(['VPSCALE','VPORTSCALE'].includes(head)){setActiveViewportScale(arg);return}
  if(['VPFRAME','VPORTFRAME'].includes(head)){setViewportFrame(boolFromArg(arg,true));return}
  if(['VPORTFIT','VIEWPORTFIT'].includes(head)){fitActiveViewportToModel();return}
  if(['PLOTQA','EXPORTQA','EXPORTCHECK','PLOTCHECK'].includes(head)){plotQaStatus();return}
  if(['PLOTPREVIEW','PREVIEWPLOT'].includes(head)){setPlotPreview(boolFromArg(arg,!plotSettings.preview));return}
  if(['CROPMARKS','TRIMMARKS'].includes(head)){setCropMarks(boolFromArg(arg,!plotSettings.cropMarks));return}
  if(['REGMARKS','REGISTRATIONMARKS'].includes(head)){setRegistrationMarks(boolFromArg(arg,!plotSettings.registrationMarks));return}
  if(['CADSTABLEQA','CADQA','DENSITYQA','DENSITYCALIBRATION','AUTOCADDENSITYQA'].includes(head)){cadStabilityQaPanel();return}
  if(head==='OSNAPQA'){log('OSNAPQA V0.98.4: OSNAP '+(flags.OSNAP?'ON':'OFF')+', OTRACK '+(flags.OTRACK?'ON':'OFF')+', POLAR '+(flags.POLAR?'ON':'OFF')+', persistent '+Object.keys(osnapSettings).filter(k=>osnapSettings[k]).join('/'));return}
  if(head==='OSNAPSET'){renderOsnapPanel(window.innerWidth-290,window.innerHeight-280);return}
  if(['STYLEPAUSE','STYLEPACKSPAUSED','NONPOSTERLADPAUSE'].includes(head)){pauseNonPosterLadStylePacks();return}
  if(['PLADWORKFLOW','POSTERLADWORKFLOW','PLADGUIDE','POSTERLADGUIDE'].includes(head)){posterLadWorkflowPanel();return}
  if(['STYLEPACKS','BUILTINGRAMMARS','GRAMMARBUILTINS','STYLEPACKQAINFO'].includes(head)){pauseNonPosterLadStylePacks();return}
  if(['LOADBUILTINGRAMMARS','LOADSTYLEPACKS','RESETSTYLEPACKS'].includes(head)){log('STYLEPACKS V0.98: non-PosterLad style loading is paused; PosterLad remains active');return}
  if(['STYLEPACKQA','BUILTINGRAMMARQA','GRAMMARBUILTINQA'].includes(head)){pauseNonPosterLadStylePacks();return}
  if(head==='BAUHAUS'||head==='SWISS'||head==='SWISSPOSTER'||head==='JAPANESE'||head==='JAPANESEMINIMAL'){log('STYLEPACKS V0.98: non-PosterLad styles are paused; use GRAMMAR POSTERLAD / PLAD');return}
    if(['GDB','GRAMMARDB','STYLEDB','GRAMMARHUB','STYLEGRAMMARDB'].includes(head)){grammarHubPanel();return}
  if(['GRAMMARQA','STYLEDBQA','GDBQA'].includes(head)){grammarDbQaPanel();return}
  if(['GRAMMARSMOKE','GDBSMOKE','STYLESMOKE','IMPORTSMOKETEST'].includes(head)){grammarSmokeCommand(parts.slice(1),rest);return}
  if(['GRAMMARINFO','GDBINFO','STYLEINFO'].includes(head)){grammarInfoPanel(rest||arg);return}
  if(['EXPORTACTIVEGRAMMAR','EXPORTGRAMMARACTIVE','GRAMMAREXPORTACTIVE'].includes(head)){exportActiveGrammarDatabase();return}
  if(['GRAMMAR','STYLEGRAMMAR','LOADGRAMMAR'].includes(head)){grammarCommand(parts.slice(1),rest);return}
  if(['IMPORTGRAMMARDB','LOADGRAMMARDB','PASTEGRAMMARDB'].includes(head)){promptGrammarDbImport();return}
  if(['EXPORTGRAMMARDB','GRAMMARDBJSON','EXPORTSTYLEGRAMMARS'].includes(head)){exportGrammarDatabaseSystem();return}
  if(['PLAD','POSTERLAD','POSTERLADSTART','POSTERLADFIRST'].includes(head)){applyPosterLadQuickStart(parts.slice(1));return}
  if(['PLADIMPORTV01','LOADPLADV01','POSTERDBRESET','RESETPOSTERDB'].includes(head)){loadPosterLadImportV01();return}
  if(['PLADDBQA','POSTERDBQA','GRAMMARDBQA','IMPORTDBQA'].includes(head)){posterDbImportQaPanel();return}
  if(['UIPOLISHQA','TOOLBARQA','RAILQA','TOOLBARMETRICSQA','TOPTOOLBARQA','SHELLQA'].includes(head)){toolbarPolishQaPanel();return}
  if(['PLADPALETTE','POSTERLADPALETTE','DBPALETTE'].includes(head)){posterDbSelectPalette(rest||arg);return}
  if(['PLADCOMPOSITION','PLADCOMP','POSTERLADCOMPOSITION','DBCOMPOSITION'].includes(head)){posterDbSelectComposition(rest||arg);return}
  if(['PLADMOTIF','POSTERLADMOTIF','DBMOTIF'].includes(head)){posterDbSelectMotif(rest||arg);return}
  if(['EXPORTPOSTERDB','POSTERDBJSON','PLADDBJSON'].includes(head)){exportPosterGrammarDatabase();return}
  if(['IMPORTPOSTERDB','LOADPOSTERDB','PASTEPOSTERDB'].includes(head)){promptPosterDbImport();return}
  if(['POSTERDB','POSTERDATABASE','GRAMMARDB','PLADDB'].includes(head)){posterDatabasePanel();return}
  if(['PLADGENQA','POSTERGENQA','DBGENQA','GENERATIONQA'].includes(head)){posterDbGenerationQaPanel();return}
  if(['PLADBRANCHQA','POSTERBRANCHQA','COMPOSITIONBRANCHQA'].includes(head)){posterDbBranchQaPanel();return}
  if(['PLADCONTROL','PLADCTRL','POSTERCONTROL','DBCONTROL'].includes(head)){posterDbControlPanel(rest);return}
  if(['PLADINTENSITY','POSTERINTENSITY','DBINTENSITY'].includes(head)){posterDbSetIntensity(argUpper||rest.toUpperCase());return}
  if(['PLADBALANCE','POSTERBALANCE','DBBALANCE'].includes(head)){posterDbSetBalance(argUpper||rest.toUpperCase());return}
  if(['PLADCAPTION','POSTERCAPTION','DBCAPTION'].includes(head)){posterDbSetCaption(argUpper||rest.toUpperCase());return}
  if(['PLADRATIOQA','RATIOQA','POSTERRATIOQA','DBRATIOQA'].includes(head)){posterDbRatioQaPanel();return}
  if(['PLADBOARD','POSTERLADBOARD','DBBOARD'].includes(head)){posterDbBoard(parseInt(arg)||12);return}
  if(['POSTERGRAMMAR','PGRAMMAR','GRAMMAR'].includes(head)){posterGrammarPanel();return}
  if(['POSTERSTYLE','PSTYLE2','PSTYLECAD'].includes(head)){handlePosterStyle(parts.slice(1),rest);return}
  if(['POSTERPALETTE','PPALETTE','PALPOSTER'].includes(head)){handlePosterPalette(parts.slice(1),rest);return}
  if(['COMPOSITION','COMPOSE','POSTERCOMPOSITION'].includes(head)){handlePosterComposition(parts.slice(1),rest);return}
  if(['MAKEPOSTER','POSTERMAKE','POSTERDRAFT'].includes(head)){makePoster(rest||arg);return}
  if(['VARIATE','VARIANT','NEXTVARIANT'].includes(head)){variatePoster(parseInt(arg));return}
  if(['SHUFFLE','SHUFFLELAYOUT','SHUFFLEPOSTER'].includes(head)){shufflePoster();return}
  if(['POSTERSET','PSET','MAKEPOSTERSET'].includes(head)){makePosterSet(parseInt(arg)||posterGrammar.count);return}

  if(['VARIANTMAN','VARMAN','POSTERVARIANTS'].includes(head)){posterVariantManager();return}
  if(['CONTACTSHEET','CONTACT','POSTERCONTACT','CONTACTBOARD'].includes(head)){makeContactSheet(parseInt(arg)||0);return}
  if(['PICKVARIANT','PICKPOSTER','USEVARIANT'].includes(head)){pickVariant(arg||rest);return}
  if(['RATEVARIANT','POSTERRATE','RATEPOSTER'].includes(head)){rateVariant(arg,parts[2]);return}
  if(['FAVORITE','FAVVARIANT','STARVARIANT'].includes(head)){rateVariant(arg||'',5);return}
  if(['EXPORTBOARD','POSTERBOARD','BOARDMANIFEST'].includes(head)){exportPosterBoardManifest();return}
  if(['CURATESET','POSTERCURATE','CURATION'].includes(head)){curatePosterSet(parseInt(arg)||posterGrammar.curation.minRating||4);return}
  if(['EXPORTFAVORITES','EXPORTFAVES','FAVMANIFEST'].includes(head)){exportFavoriteManifest(parseInt(arg)||posterGrammar.curation.minRating||4);return}
  if(['DUPVARIANT','DUPPOSTER','VARIANTDUP'].includes(head)){duplicateCurrentVariant(rest||arg);return}
  if(['COMPAREVARIANTS','VARIANTCOMPARE','RANKVARIANTS'].includes(head)){compareVariantsPanel();return}
  if(['MATRIXBOARD','POSTERMATRIX','VARIANTMATRIX'].includes(head)){makePosterMatrixBoard(parseInt(arg)||0);return}
  if(['MOTIF','POSTERMOTIF','MOTIFMAN'].includes(head)){posterMotifPanel(rest);return}
  if(['ADDMOTIF','MOTIFADD','PLACEMOTIF'].includes(head)){addPosterMotif(rest||arg);return}
  if(['POSTERREFINE','REFINEPOSTER','PREFINE'].includes(head)){posterRefine(rest||arg);return}
  if(['PALREFINE','PALETTEREFINE','POSTERPALETTEREFINE'].includes(head)){posterPaletteRefine(argUpper||'INFO');return}
  if(['MOTIFQA','POSTERMOTIFQA'].includes(head)){posterMotifQa();return}
  if(['POSTERSEED','SEEDPOSTER'].includes(head)){setPosterSeed(arg);return}
  if(['POSTERLOCK','LOCKPOSTER'].includes(head)){setPosterLock(argsToRest(parts.slice(1)));return}
  if(['POSTERREMIX','REMIXPOSTER'].includes(head)){posterRemix(parseInt(arg)||posterGrammar.count||12);return}
  if(['PRODUCTIONMAN','PRODMAN','POSTERPRODUCTION'].includes(head)){posterProductionManager();return}
  if(['STYLEPRESET','POSTERPRESET','PRESETSTYLE'].includes(head)){handleStylePreset(parts.slice(1),rest);return}
  if(['SAVEPRESET','STYLEPRESETSAVE','POSTERPRESETSAVE'].includes(head)){saveCurrentStylePreset(rest||arg);return}
  if(['EXPORTPRESETJSON','EXPORTSTYLEPRESET','PRESETMANIFEST'].includes(head)){exportStylePresetManifest();return}
  if(['PRINTPACK','POSTERPACK','PACKPRINT'].includes(head)){makePrintPack(parseInt(arg)||posterGrammar.production.minRating||4);return}
  if(['EXPORTPACK','PACKMANIFEST','PRINTPACKMANIFEST'].includes(head)){exportPrintPackManifest(parseInt(arg)||posterGrammar.production.minRating||4);return}
  if(['PROOFSHEET','POSTERPROOF','PROOFBOARD'].includes(head)){makeProofSheet(parseInt(arg)||posterGrammar.production.minRating||4);return}
  if(['POSTERLABELS','PROOFLABELS','LABELPOSTERS'].includes(head)){addPosterProductionLabels(rest||arg);return}
  if(['FINALIZEPOSTER','FINALPOSTER','POSTERFINAL'].includes(head)){finalizePoster(rest||arg);return}
  if(['PRODUCTIONQA','PACKQA','PRINTPACKQA','POSTERFINALQA'].includes(head)){productionQaPanel();return}
  if(['PACKSTATUS','PRODUCTIONSTATUS'].includes(head)){productionStatus();return}
  if(['RELEASEMAN','RELEASEMANAGER','PUBLISHMAN','POSTERRELEASE'].includes(head)){posterReleaseManager();return}
  if(['SERIESNAME','RELEASENAME','POSTERSERIES'].includes(head)){setPosterSeriesName(rest||arg);return}
  if(['GALLERYSHEET','GALLERYBOARD','PORTFOLIOSHEET'].includes(head)){makeGallerySheet(parseInt(arg)||posterGrammar.production.minRating||4);return}
  if(['ARCHIVEPACK','ARCHIVE','RELEASEPACK'].includes(head)){makeArchivePack(parseInt(arg)||posterGrammar.production.minRating||4);return}
  if(['EXPORTARCHIVE','ARCHIVEMANIFEST','EXPORTRELEASE'].includes(head)){exportArchiveManifest(parseInt(arg)||posterGrammar.production.minRating||4);return}
  if(['CATALOG','POSTERCATALOG','CATALOGMAN'].includes(head)){posterCatalogPanel();return}
  if(['RELEASEQA','PUBLISHQA','ARCHIVEQA'].includes(head)){releaseQaPanel();return}
  if(['POSTERFLOWQA','WORKFLOWQA','POSTERWORKFLOWQA','SMOKETEST','ICADTEST'].includes(head)){posterWorkflowQaPanel();return}
  if(['EXPORTGALLERYHTML','HTMLGALLERY','GALLERYHTML','INDEXHTML'].includes(head)){exportGalleryHTML(parseInt(arg)||posterGrammar.production.minRating||4);return}
  if(['PACKAGEINDEX','PACKINDEX','READMEINDEX'].includes(head)){exportPackageIndex('md',parseInt(arg)||posterGrammar.production.minRating||4);return}
  if(['EXPORTPACKAGEJSON','PACKAGEJSON','PACKAGEMANIFEST'].includes(head)){exportPackageIndex('json',parseInt(arg)||posterGrammar.production.minRating||4);return}
  if(['ARCHIVECOVER','RELEASECOVER'].includes(head)){makeArchiveCover();return}
  if(['EDITIONLABEL','EDITION','POSTEREDITION'].includes(head)){setEditionLabel(rest||arg);return}
  if(['BALANCEQA','BALANCE','OPTICALQA'].includes(head)){posterBalanceQa();return}
  if(['COLORQA','PALETTEQA'].includes(head)){posterColorQa();return}
  if(['DENSITYQA','DENSITY'].includes(head)){posterDensityQa();return}
  if(['WHITESPACEQA','WHITEQA','WHITESPACE'].includes(head)){posterWhitespaceQa();return}
  if(['POSTERQA','POSTERCHECK','GEORHYTHM'].includes(head)){posterQaStatus();return}
  if(['PGRID','POSTERGRID'].includes(head)){togglePosterGuide('grid',arg);return}
  if(['AXIS','CENTERAXIS'].includes(head)){togglePosterGuide('axis',arg);return}
  if(['THIRDS','THIRDSGRID'].includes(head)){togglePosterGuide('thirds',arg);return}
  if(['DIAG','DIAGONALGUIDE'].includes(head)){togglePosterGuide('diagonal',arg);return}
  if(['SAFEFRAME','SAFEGUIDE'].includes(head)){togglePosterGuide('safe',arg);return}
  if(['BLEEDFRAME','BLEEDGUIDE'].includes(head)){togglePosterGuide('bleed',arg);return}
  if(['V2QA','PLATFORMQA','GEOMETRYPLATFORMQA'].includes(head)){v2PlatformQa();return}
  if(['DXFIN','IMPORTDXF','DXFOPEN'].includes(head)){startDxfImport();return}
  if(['DXFINQA','DXFIMPORTQA'].includes(head)){dxfImportQaPanel();return}
  if(['IMPORTRECIPE','RECIPEIMPORT','LOADRECIPE','POSTERRECIPE'].includes(head)){startRecipeImport(argUpper||'APPEND');return}
  if(['AUTODRAW','AUTODRAWIMPORT','IMPORTAUTO'].includes(head)){startAutoDrawImport(argUpper||'APPEND');return}
  if(['AUTOOPTIMIZE','GEOMOPTIMIZE','OPTIMIZEGEOMETRY'].includes(head)){autoGeometryOptimize(argUpper||'RECIPE');return}
  if(['AUTODRAWQA','AUTOOPTIMIZEQA','GEOMOPTQA'].includes(head)){autoDrawQaPanel();return}
  if(['PREFLIGHTRECIPE','RECIPEPREFLIGHT','VALIDATERECIPE'].includes(head)){startRecipePreflight();return}
  if(['REPAIRRECIPE','NORMALIZERECIPEFILE','FIXRECIPE'].includes(head)){startRecipeRepair();return}
  if(['EXPORTNORMALIZEDRECIPE','NORMALIZERECIPE','RECIPEFIXLAST'].includes(head)){exportNormalizedLastRecipe();return}
  if(['RECIPEMAP','RECIPESTATS','RECIPEAUDIT'].includes(head)){recipeMapPanel();return}
  if(['RECIPEERRORS','RECIPEWARNINGS'].includes(head)){recipeIssuesPanel();return}
  if(['EXPORTRECIPE','RECIPEEXPORT','SAVERECIPE'].includes(head)){exportPosterRecipe();return}
  if(['RECIPESELECT','SELECTRECIPE','RECIPESEL'].includes(head)){selectRecipeSource(rest||arg);return}
  if(['RECIPECLEAR','CLEARRECIPE'].includes(head)){clearRecipeObjects();return}
  if(['RECIPEQA','POSTERRECIPEQA','IMPORTRECIPEQA'].includes(head)){recipeQaPanel();return}
  if(['RECIPEINFO','LASTRECIPE'].includes(head)){recipeInfoPanel();return}
  if(['SVGIMPORT','IMPORTSVG','SVGIN','SVGOPEN'].includes(head)){startSvgImport();return}
  if(['SVGPASTE','PASTESVG'].includes(head)){pasteSvgImport();return}
  if(['SVGOPTIONS','SVGSET','SVGUNITS'].includes(head)){handleSvgOptions(parts.slice(1),rest);return}
  if(['SVGQA','IMPORTQA','VECTORQA','VECTORCHECK'].includes(head)){svgImportQaStatus();return}
  if(['SVGCLEAN','VECTORCLEAN','IMPORTCLEAN'].includes(head)){svgVectorCleanup();return}
  if(['VECTORMAN','VECTORIMPORTMAN','IMPORTMAN'].includes(head)){vectorImportPanel();return}
  if(['SVGFIT','VECTORFIT','FITPAPER'].includes(head)){fitSelectedToPaperSafe();return}
  if(['PLOTSTYLE','PSTYLE','CTB'].includes(head)){handlePlotStyle(parts.slice(1));return}
  if(['PLOTBLACK','PLOTMONO','MONOPLOT'].includes(head)){handlePlotStyle(['MONO']);return}
  if(['PLOTGRAY','PLOTGREY','GRAYPLOT','GREYPLOT'].includes(head)){handlePlotStyle(['GRAY']);return}
  if(['LAYMAN','LAYERMANAGER','LAYERPANEL'].includes(head)){layerManagerPanel();return}
  if(['LAYERQA','LAYQA'].includes(head)){layerQaStatus();return}
  if(['SELECTLAYER','LAYSEL','LSELECT'].includes(head)){selectByLayer(rest||arg);return}
  if(['OBJECTLIST','OBJLIST','LOLIST'].includes(head)){objectListPanel();return}
  if(['SHEETREPORT','LAYOUTREPORT','REPORT'].includes(head)){sheetReportPanel();return}
  if(['OVERKILL','CLEANUP','DUPCHECK'].includes(head)){overkillDuplicates();return}
  if(['PNGALL300','PLOTALL','EXPORTALL','EXPORTALLPNG'].includes(head)){exportAllLayoutsPNG(parseInt(arg)||300);return}
  if(['BLOCKMAN','BLOCKMANAGER','BMAN'].includes(head)){blockManagerPanel();return}
  if(['BLOCKLIST','BLIST','BLOCKS'].includes(head)){log('BLOCKLIST: '+blockListSummary());return}
  if(['BMAKE','BLOCKDEF','MAKEBLOCK','CREATEBLOCK'].includes(head)){createBlockDefinitionFromSelection(rest||arg);return}
  if(['INSERTBLOCK','BINSERT','INSERTREF'].includes(head)){pendingBlockInsertName=safeBlockName(rest||arg||blockDefinitions.current);setMode('INSERT');log('INSERTBLOCK: click insertion point for '+(pendingBlockInsertName||'current block'));return}
  if(['BLOCKATTR','ATTDEF','ATTRIBUTEDEF'].includes(head)){addBlockAttribute(parts.slice(1),rest);return}
  if(['ATTSYNC','BLOCKSYNC'].includes(head)){syncBlockAttributes(rest||arg||'');return}
  if(['ATTEDIT','EATTEDIT'].includes(head)){editBlockAttribute(parts.slice(1),rest);return}
  if(['BLOCKPURGE','BPURGE'].includes(head)){purgeUnusedBlocks();return}
  if(['BLOCKQA','BQA'].includes(head)){blockQaStatus();return}

  if(['MANAGER','MANAGERS','DASHBOARD'].includes(head)){managerHubPanel();return}
  if(['PROPMAN','PROPERTYMANAGER','PROPERTIESMANAGER'].includes(head)){propertyManagerPanel();return}
  if(['TEXTSTYLE','TSTYLE','TEXTMAN'].includes(head)){handleTextStyle(parts.slice(1),rest);return}
  if(['DIMSTYLE','DSTYLE','DIMMAN'].includes(head)){handleDimStyle(parts.slice(1),rest);return}
  if(['TITLETEMPLATE','TBTEMPLATE','TITLEMAN'].includes(head)){titleTemplateManager(parts.slice(1),rest);return}
  if(['SHEETSET','SHEETMAN','SSET'].includes(head)){sheetSetPanel(parts.slice(1),rest);return}
  if(['BATCHQA','BATCHPLOTQA'].includes(head)){batchExportReport();return}
  if(['PREFLIGHT','PREFLIGHTQA','PRINTQA'].includes(head)){preflightReport();return}
  if(['EXPORTMANIFEST','MANIFEST'].includes(head)){exportManifestJson();return}
  if(['GEOMREPAIR','REPAIR','AUDITFIX'].includes(head)){geometryRepair(argUpper==='ALL'||rest.toUpperCase()==='ALL');return}
  if(['JOINALL','PEDITJOIN','JOINLINES'].includes(head)){joinAllLines(parseFloat(arg));return}
  if(['CLOSEGAPS','GAPCLOSE'].includes(head)){closeGaps(parseFloat(arg));return}
  if(['POLYSIMPLIFY','SIMPLIFY','CLEANVERTEX'].includes(head)){simplifyPolylines(argUpper==='ALL'||rest.toUpperCase()==='ALL');return}
  if(['FLATTEN','FLATSHOT2D'].includes(head)){flattenDrawing();return}
  if(['MODELGRIPQA','MGRIPQA'].includes(head)){modelGripQaStatus();return}
  if(['GRIPMODE'].includes(head)){setGripMode(argsToRest(parts.slice(1)));return}

  if(['GRIPQA','GRIPINFO'].includes(head)){gripQaStatus();return}
  if(['TITLEFIELDS','TBFIELDS','TITLEFIELD'].includes(head)){handleTitleFields(parts.slice(1),rest);return}
  if(['TBUPDATE','TITLEUPDATE','UPDATETITLEBLOCK'].includes(head)){updateTitleBlockObjects();return}
  if(['PAPERIMAGE','PAPERLOGO','LOGO'].includes(head)){startPaperImageAttach();return}
  if(['VPCYCLE','VPORTCYCLE'].includes(head)){cycleViewport();return}
  if(['VPSELECT','VPORTSELECT'].includes(head)){selectViewport(parseInt(arg));return}
  if(['LOBJECTS','LAYOUTOBJECTS','PAPEROBJECTS'].includes(head)){layoutObjectsInfo();return}
  if(['LAYOUTCLEAR','CLEARLAYOUTOBJECTS'].includes(head)){clearLayoutObjects();return}
  if(['PAPERTEXT','PTEXT'].includes(head)){switchToLayoutSpace();setMode('TEXT');log('PAPERTEXT: click paper-space text point');return}
  if(['PAPERMTEXT','PMTEXT'].includes(head)){switchToLayoutSpace();setMode('MTEXT');log('PAPERMTEXT: click paper-space mtext point');return}
  if(['PAPERLINE','PLINEPAPER'].includes(head)){switchToLayoutSpace();setMode('LINE');log('PAPERLINE: draw line in Layout Space');return}
  if(['PAPERRECT','PRECT'].includes(head)){switchToLayoutSpace();setMode('RECT');log('PAPERRECT: draw rectangle in Layout Space');return}
  if(['PAPERDIM','PDIM'].includes(head)){switchToLayoutSpace();setMode('DIMLINEAR');log('PAPERDIM: place Layout dimension');return}
  if(['TITLEBLOCK','TBLOCK'].includes(head)){addTitleBlock(rest);return}
  if(['STAMP','PLOTSTAMP'].includes(head)){addPlotStamp(rest);return}
  if(['PLOTPRESET','EXPORTPRESET'].includes(head)){applyPlotPreset(argUpper||'INFO');return}
  if(['VPMOVE','VIEWPORTMOVE'].includes(head)){moveActiveViewport(parseFloat(parts[1]),parseFloat(parts[2]));return}
  if(['VPSIZE','VIEWPORTSIZE'].includes(head)){sizeActiveViewport(parseFloat(parts[1]),parseFloat(parts[2]));return}
  if(['VPFITFRAME','VPSAFE'].includes(head)){fitViewportFrameToSafe();return}
  if(['LAYOUTMANAGER','LMAN'].includes(head)){layoutManagerInfo();return}

  if(['COLOR','COLOUR','COL','CECOLOR'].includes(head)){setCurrentColor(rest||arg);return}
  if(['COLORPANEL','COLORINFO'].includes(head)){propertiesInfo();log(`COLOR current ${state.color}; palettes: ${Object.keys(posterPalettes).join(' / ')}`);return}
  if(['SELCOLOR','OBJECTCOLOR'].includes(head)){setSelectedColor(rest||arg);return}
  if(['LINEWEIGHT','LWEIGHT','LW'].includes(head)){setCurrentLineweight(rest||arg);return}
  if(['SELLW','OBJECTLW'].includes(head)){setSelectedLineweight(rest||arg);return}
  if(['LINETYPE','LTYPE','LT'].includes(head)){setCurrentLineType(rest||arg);return}
  if(['BYLAYER','MAKEBYLAYER','SETBYLAYER'].includes(head)){makeSelectedByLayer();return}
  if(['APPLYPROP','APPLYP','PROPAPPLY'].includes(head)){applyCurrentPropertiesToSelected();return}
  if(['PROPERTIES','PROPS','PROP','CHPROP'].includes(head)){propertiesInfo();return}
  if(['ALIGNLEFT','ALEFT'].includes(head)){alignSelected('LEFT');return}
  if(['ALIGNCENTER','ACENTER','ALIGNCENTRE'].includes(head)){alignSelected('CENTER');return}
  if(['ALIGNRIGHT','ARIGHT'].includes(head)){alignSelected('RIGHT');return}
  if(['ALIGNTOP','ATOP'].includes(head)){alignSelected('TOP');return}
  if(['ALIGNMIDDLE','AMIDDLE','ALIGNMID'].includes(head)){alignSelected('MIDDLE');return}
  if(['ALIGNBOTTOM','ABOTTOM'].includes(head)){alignSelected('BOTTOM');return}
  if(['DISTH','DISTRIBUTEH','DISTRIBUTE-H'].includes(head)){distributeSelected('H');return}
  if(['DISTV','DISTRIBUTEV','DISTRIBUTE-V'].includes(head)){distributeSelected('V');return}
  if(['GROUP','GROUPOBJ'].includes(head)){groupSelected();return}
  if(['UNGROUP','UNGRP'].includes(head)){ungroupSelected();return}
  if(['FILL','FILLCOLOR'].includes(head)){setFillSelected(rest||arg);return}
  if(['NOFILL','FILLNONE','CLEARFILL'].includes(head)){clearFillSelected();return}
  if(['SELECTALL','SELALL','ALL'].includes(head)){selectAllVisible();return}
  if(['SELECTNONE','SELNONE','DESELECT','NONESEL'].includes(head)){selectNone();return}
  if(['SELECTINVERT','SELINV','INVERTSELECTION'].includes(head)){selectInvert();return}
  if(['SELECTTYPE','SELTYPE'].includes(head)){selectByType(rest||arg);return}
  if(['SELECTLAYER','SELLAYER'].includes(head)){selectByLayerName(rest||arg);return}
  if(['SELECTQA','SELECTIONQA'].includes(head)){selectionQa();return}
  if(['OSNAPQA','SNAPQA'].includes(head)){osnapQa();return}
  if(['V220QA','SELECTIONSNAPQA'].includes(head)){v220Qa();return}
  if(['PALETTE','PAL','POSTERPALETTE'].includes(head)){applyPalette(rest||arg);return}
  if(['TEXTSIZE','TSIZE','TXTSIZE'].includes(head)){setTextSize(rest||arg);return}
  if(['TEXTALIGN','TALIGN'].includes(head)){setTextAlign(rest||arg);return}
  if(['TEXTFONT','TFONT'].includes(head)){setTextFont(rest||arg);return}
  if(['TEXTEDIT','TEDIT','ED'].includes(head)){editSelectedText();return}
  if(['DIMPREC','DIMPRECISION'].includes(head)){setDimPrecision(rest||arg);return}
  if(head==='BLOCK'&&rest){createBlockDefinitionFromSelection(rest);return}
  if(head==='INSERT'&&rest){pendingBlockInsertName=safeBlockName(rest);setMode('INSERT');log('INSERT: click insertion point for '+pendingBlockInsertName);return}
  if(['LTSCALE','LTS'].includes(head)){ltscaleStub(rest||arg);return}
  if(['TEXTSTYLESTUB'].includes(head)){textStyleStub();return}
  if(['DIMSTYLESTUB'].includes(head)){dimStyleStub();return}
  if(['DIMLINEAR','DLI','DIMLIN'].includes(head)){setMode('DIMLINEAR');return}
  if(['DIMALIGNED','DAL'].includes(head)){setMode('DIMALIGNED');return}
  if(['DIMANGULAR','DAN'].includes(head)){setMode('DIMANGULAR');return}
  if(['DIMRADIUS','DRA'].includes(head)){setMode('DIMRADIUS');return}
  if(['DIMDIAMETER','DDI'].includes(head)){setMode('DIMDIAMETER');return}
  if(['LEADER','LE'].includes(head)){setMode('LEADER');return}
  if(['CENTERMARK','CMARK'].includes(head)){setMode('CENTERMARK');return}

  if((mode==='PLINE'||mode==='SPLINE'||mode==='REVISION'||mode==='SKETCH')&&(head==='C'||head==='CLOSE'))return closePolylineFromCommand();
  if((head==='O'||head==='OFFSET')&&arg){setMode('OFFSET');if(argUpper==='T'||argUpper==='THROUGH'){offsetThrough=true;log('OFFSET Through: select object, then through point');return}let n=parseFloat(arg);if(Number.isFinite(n)&&n>0){offsetDistance=n;offsetThrough=false;log(`OFFSET distance set: ${offsetDistance}. Select object`);return}}
  if(mode==='OFFSET'&&(head==='T'||head==='THROUGH')){offsetThrough=true;log('OFFSET Through: select object, then through point');return}
  if(mode==='OFFSET'){let n=parseFloat(head);if(Number.isFinite(n)&&n>0){offsetDistance=n;offsetThrough=false;log(`OFFSET distance set: ${offsetDistance}. Select object`);return}}
  if((head==='TR'||head==='TRIM')&&argUpper==='ALL'){setMode('TRIM');trimAll=true;trimBoundary='ALL';log('TRIM ALL: select object to trim');return}
  if((head==='EX'||head==='EXTEND')&&argUpper==='ALL'){setMode('EXTEND');extendAll=true;extendBoundary='ALL';log('EXTEND ALL: select object to extend');return}
  if(['DIST','DI','MEASURE'].includes(head)){setMode('MEASURE');return}
  if(head==='AREA'){setMode('AREA');return}
  if(['MATCHPROP','MA','MP','COPYPROP','CPROP'].includes(head)){setMode('MATCHPROP');return}
  if(['PAPER','ARTBOARD','SHEET'].includes(head)){handlePaperCommand(parts.slice(1),rest);return}
  if(['PORTRAIT','LANDSCAPE'].includes(head)){setPaperOrientation(head);return}
  if(['PAPERINFO','ARTBOARDINFO','SHEETINFO'].includes(head)){paperInfo();return}
  if(['BLEED','PAPERBLEED'].includes(head)){setPaperBleed(arg);return}
  if(['MARGIN','SAFE','SAFEAREA','PAPERMARGIN'].includes(head)){setPaperMargin(arg);return}
  if(['GRIDPAPER','PAPERGRID','LAYOUTGRID','POSTERGRID'].includes(head)){setPaperGrid(parts.slice(1));return}
  if(['PAPERBG','PAPERBACKGROUND','ARTBOARDBG'].includes(head)){setPaperBackground(rest||arg);return}
  if(['LAYER','LA'].includes(head)){handleLayerCommand(parts.slice(1),rest);return}
  if(['EXPORTPAPERPNG','PAPERPNG','RASTERPNG'].includes(head)){handlePaperPngCommand(parts.slice(1));return}
  if(['EXPORTPAPERJPG','PAPERJPG','RASTERJPG'].includes(head)){handlePaperJpgCommand(parts.slice(1));return}
  if(['QA','CHECK','ICADCHECK','STABILITYCHECK'].includes(head)){qaStatus();return}
  if(['GEOMQA','GEOMCHECK','GEOMETRYCHECK','GEOMETRYQA'].includes(head)){geometryQaStatus();return}
  if(['TOOLBARUSABILITY','TOOLBARFIT','UIREALQA','BROWSERLAYOUTQA'].includes(head)){toolbarUsabilityQaPanel();return}
  if(['DELIVERYRULES','HANDOFFRULES','NOPREVIEW','PACKAGEONLY','DELIVERYQA'].includes(head)){showDeliveryRules();return}
  if(['HELP','ICADHELP','QUICKHELP','SHORTCUTS','COMMANDS'].includes(head)){showQuickHelp();return}
  if(['ABOUT','RELEASE','RELEASEINFO','VERSION'].includes(head)){showReleaseInfo();return}
  if(['RELEASECHECK','FINALCHECK','CREATIVECHECK'].includes(head)){releaseCheck();return}
  if(['POLYCLEAN','POLYFIX','CLEANPLINE'].includes(head)){cleanSelectedPolylines(argUpper==='ALL');return}
  if(['JOINTOL','JOINTOLERANCE'].includes(head)){setJoinTolerance(arg);return}
  if(['ZPAPER','ZOOMPAPER','PAPERFIT'].includes(head)){zoomPaper();return}
  if(['PNG150','PAPERPNG150'].includes(head)){exportPaperPNG(150,{includeBleed:false});return}
  if(['PNG300','PAPERPNG300'].includes(head)){exportPaperPNG(300,{includeBleed:false});return}
  if(['PNG600','PAPERPNG600'].includes(head)){exportPaperPNG(600,{includeBleed:false});return}
  if(['PNGBLEED150','PAPERPNGBLEED150','PNG150BLEED'].includes(head)){exportPaperPNG(150,{includeBleed:true});return}
  if(['PNGBLEED300','PAPERPNGBLEED300','PNG300BLEED'].includes(head)){exportPaperPNG(300,{includeBleed:true});return}
  if(['PNGBLEED600','PAPERPNGBLEED600','PNG600BLEED'].includes(head)){exportPaperPNG(600,{includeBleed:true});return}
  if(['JPG150','PAPERJPG150'].includes(head)){exportPaperJPG(150,{includeBleed:false});return}
  if(['JPG300','PAPERJPG300'].includes(head)){exportPaperJPG(300,{includeBleed:false});return}
  if(['JPG600','PAPERJPG600'].includes(head)){exportPaperJPG(600,{includeBleed:false});return}
  if(['IMAGEATTACH','XREFIMG','ATTACHIMAGE','BITMAP'].includes(head)){startBitmapAttach();return}
  if((head==='IMGOPACITY'||head==='IMAGEOPACITY')&&arg){setImageOpacity(parseFloat(arg));return}
  if((head==='IMGFIT'||head==='IMAGEFIT')&&arg){setImageFit(argUpper);return}
  if((head==='IMAGEFRAME'||head==='IMGFRAME')&&arg){setImageFrame(argUpper);return}
  if(head==='IMGLOCK'||head==='IMAGELOCK'){toggleSelectedImageLock();return}
  if(head==='IMGRELINK'||head==='IMAGERELINK'||head==='XREFRELINK'){relinkSelectedImage();return}
  if(head==='IMGLIST'||head==='IMAGESTATUS'){listImageReferences();return}
  if(['FS','FULLSCREEN','PRESENT','IMMERSIVE'].includes(head)){log('Fullscreen function removed');return}
  if(head==='COMPACT'||head==='SMALLSCREEN'){setCompactMode(argUpper||'');return}
  if(head==='ULTRA'||head==='ULTRACOMPACT'){setCompactMode('ULTRA');return}
  if(head==='INSERTMENU'){openMenuPopup('插入(I)',__iCADMenuEl('INSERT'));return}
  if(head==='VIEWMENU'){openMenuPopup('檢視(V)',__iCADMenuEl('VIEW'));return}
  if(head==='HELPMENU'){const found=__iCADMenuEl('HELP');openMenuPopup('說明(H)',found);return}
  if(head==='FILEMENU'){openMenuPopup('檔案(F)',__iCADMenuEl('FILE'));return}
  if(head==='DRAWMENU'){openMenuPopup('繪製(D)',__iCADMenuEl('DRAW'));return}
  if(head==='POSTERMENU'){const found=__iCADMenuEl('POSTER');openMenuPopup('海報(P)',found);return}
  if(head==='MODIFYMENU'){const found=__iCADMenuEl('MODIFY');openMenuPopup('修改(M)',found);return}
  if(head==='MENUCLOSE'){closeMenuPopup();return}
  if(head==='MENU'){const target=rest||'檢視(V)',keyMap={'檔案(F)':'FILE','編輯(E)':'EDIT','檢視(V)':'VIEW','插入(I)':'INSERT','格式(O)':'FORMAT','工具(T)':'TOOLS','繪製(D)':'DRAW','標註(N)':'DIM','海報(P)':'POSTER','修改(M)':'MODIFY','視窗(W)':'WINDOW','說明(H)':'HELP'};const found=__iCADMenuEl(keyMap[target])||[...document.querySelectorAll('.menubar [data-menu-key]')].find(s=>(s.textContent||'')===target);openMenuPopup(found?.textContent||target,found);return}
  if(['SAVEJSON','SAVEASJSON','QSAVE','SAVE'].includes(head)){saveDraftJSON();return}
  if(['OPENJSON','LOADJSON','OPEN'].includes(head)){openDraftJSON();return}
  if(['EXPORTPNG','PNGOUT'].includes(head)){exportPNG();return}
  if(['EXPORTSVG','SVGOUT'].includes(head)){exportSVG();return}
  if(['EXPORTDXF','DXFOUT','DXF'].includes(head)){exportDXF();return}
  if(head==='AUTOSAVE'){handleAutosaveCommand(argUpper||'STATUS');return}
  if(['RECOVER','AUTORECOVER','RESTOREAUTOSAVE'].includes(head)){recoverAutosaveDraft(true);return}
  if(['CLEARAUTOSAVE','AUTOSAVECLEAR'].includes(head)){clearAutosaveDraft();return}
  if(head==='HOMEURL'||head==='SETHOME'){setHomeUrl(rest);return}
  if(['OPENURL','GOTO','NAVOPEN','WEBOPEN'].includes(head)){openUrl(rest);return}
  if(['NAVHOME','WEBHOME','GOHOME'].includes(head)){openHomeUrl();return}
  if(['NAVBACK','WEBBACK','BACKPAGE'].includes(head)){goBackPage();return}
  if(['NAVRELOAD','WEBRELOAD','RELOADPAGE'].includes(head)){reloadPage();return}
  if(['V230QA','KERNEL230QA'].includes(head)){v230QaPanel();return}
  if(['KERNELCROSSQA','CROSSQA','INTERSECTQA'].includes(head)){kernelCrossQaPanel(argUpper||'SELECTED');return}
  if(['INTERSECTIONMARKS','INTMARKS','MARKINTERSECTIONS'].includes(head)){createIntersectionMarks(argUpper||'SELECTED');return}
  if(['SPLITLINES','SPLITCROSSINGS'].includes(head)){splitLinesAtIntersections(argUpper||'SELECTED');return}
  if(head==='GEOMCOREQA'||head==='KERNELQA'){geometryKernelQa();return}
  const map={L:'LINE',LINE:'LINE',PL:'PLINE',PLINE:'PLINE',XL:'XLINE',XLINE:'XLINE',A:'ARC',ARC:'ARC',POL:'POLYGON',POLYGON:'POLYGON',EL:'ELLIPSE',ELLIPSE:'ELLIPSE',EA:'ELLIPSEARC',ELLIPSEARC:'ELLIPSEARC',SPL:'SPLINE',SPLINE:'SPLINE',DO:'DONUT',DONUT:'DONUT',B:'BLOCK',BLOCK:'BLOCK',I:'INSERT',INSERT:'INSERT',IM:'IMAGE',IMAGE:'IMAGE',WIPEOUT:'WIPEOUT',BO:'BOUNDARY',BOUNDARY:'BOUNDARY',REG:'REGION',REGION:'REGION',REV:'REVISION',REVCLOUD:'REVISION',REVISION:'REVISION',SK:'SKETCH',SKETCH:'SKETCH',REC:'RECT',RECT:'RECT',C:'CIRCLE',CIRCLE:'CIRCLE',H:'HATCH',HATCH:'HATCH',G:'GRADIENT',GRADIENT:'GRADIENT',T:'TEXT',TEXT:'TEXT',TABLE:'TABLE',M:'MOVE',MOVE:'MOVE',CO:'COPY',COPY:'COPY',O:'OFFSET',OFFSET:'OFFSET',RO:'ROTATE',ROTATE:'ROTATE',MI:'MIRROR',MIRROR:'MIRROR',ST:'STRETCH',STRETCH:'STRETCH',SC:'SCALE',SCALE:'SCALE',TR:'TRIM',TRIM:'TRIM',EX:'EXTEND',EXTEND:'EXTEND',F:'FILLET',FILLET:'FILLET',CHA:'CHAMFER',CHAMFER:'CHAMFER',BR:'BREAK',BREAK:'BREAK',BPT:'BREAKPOINT',BREAKPOINT:'BREAKPOINT',LEN:'LENGTHEN',LENGTHEN:'LENGTHEN',AR:'ARRAY',ARRAY:'ARRAY',ARP:'ARRAYPOLAR',ARRAYPOLAR:'ARRAYPOLAR',AL:'ALIGN',ALIGN:'ALIGN',PR:'PROPERTIES',PROPERTIES:'PROPERTIES',UN:'UNGROUP',UNGROUP:'UNGROUP',MA:'MATCHPROP',MATCHPROP:'MATCHPROP',MP:'MATCHPROP',COPYPROP:'MATCHPROP',CPROP:'MATCHPROP',DI:'MEASURE',DIST:'MEASURE',MEASURE:'MEASURE',DR:'DRAWORDER',DRAWORDER:'DRAWORDER',FRONT:'FRONT',FORWARD:'FORWARD',BACK:'BACK',BACKWARD:'BACKWARD',LOCK:'LOCK',ZOOME:'ZOOME',ZE:'ZOOME',ZOOMP:'ZOOMP',ZP:'ZOOMP',ZOOMW:'ZOOMW',ZW:'ZOOMW',J:'JOIN',JOIN:'JOIN',DIV:'DIVIDE',DIVIDE:'DIVIDE',BLEND:'BLEND',X:'EXPLODE',EXPLODE:'EXPLODE',E:'ERASE',ERASE:'ERASE',DEL:'ERASE',S:'SELECT',SELECT:'SELECT',ESC:'SELECT'};
  if(map[upper])setMode(map[upper]);else log('Unknown: '+raw)
}

/* iCAD Core Consolidation: flat legacy command-module registry.
   Historical command modules register once; dispatch order preserves the old wrapper stack
   without retaining nested cmd=function closures. */
const __ICAD_CMD_PASS=Symbol('ICAD_CMD_PASS');
const __iCADCommandModules=[];
function __iCADRegisterCommandModule(name,fn){
 if(typeof fn!=='function')throw Error('command module requires function');
 const base=String(name||('command-'+__iCADCommandModules.length));let label=base,n=2;while(__iCADCommandModules.some(x=>x.name===label))label=base+'#'+n++;
 __iCADCommandModules.push({name:label,fn});
 return fn;
}
function __iCADDispatchCommand(raw,count=__iCADCommandModules.length){
 for(let i=Math.min(count,__iCADCommandModules.length)-1;i>=0;i--){
  const out=__iCADCommandModules[i].fn(raw);
  if(out!==__ICAD_CMD_PASS)return out;
 }
 return __iCADBaseCommand(raw);
}
function __iCADCommandSnapshot(){const count=__iCADCommandModules.length;return raw=>__iCADDispatchCommand(raw,count)}
function cmd(raw){const core=window.__iCAD_CORE_V1__;return core?.command?.dispatch?core.command.dispatch(raw):__iCADDispatchCommand(raw)}
window.__iCAD_LEGACY_COMMAND_REGISTRY__={list:()=>__iCADCommandModules.map(x=>x.name),count:()=>__iCADCommandModules.length,snapshot:__iCADCommandSnapshot};



/* V2.30 Geometry Kernel Cross Operations */
let lastKernelCrossReport={scope:'NONE',pairs:0,intersections:0,unsupported:0,marked:0,splitLines:0,at:new Date().toISOString()};
function v230PointKey(p,tol=Math.max(geometryTolerance,1e-6)){const q=Math.max(tol,1e-6);return `${Math.round(p.x/q)}:${Math.round(p.y/q)}`}
function v230UniquePoints(pts,tol=Math.max(geometryTolerance*10,1e-5)){const m=new Map();for(const p of pts||[]){if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;const k=v230PointKey(p,tol);if(!m.has(k))m.set(k,{x:p.x,y:p.y})}return [...m.values()]}
function v230PrimitiveSegments(o){return objSegments(o).map(s=>({a:s.a,b:s.b}))}
function v230LineLike(o){return ['line','pline','polygon','rect','spline','revision','sketch','boundary','region'].includes(String(o?.type||'').toLowerCase())}
function v230EntityIntersections(a,b){
  if(!a||!b)return {points:[],supported:false};
  const ta=String(a.type||'').toLowerCase(),tb=String(b.type||'').toLowerCase(),out=[];
  const ad=ta==='arc'?arcData(a):null,bd=tb==='arc'?arcData(b):null;
  if(ta==='circle'&&tb==='circle')out.push(...circleCircleIntersections(a.c,a.r,b.c,b.r));
  else if((ta==='circle'||ta==='arc')&&(tb==='circle'||tb==='arc')){
    const ca=ta==='circle'?{c:a.c,r:a.r}:ad, cb=tb==='circle'?{c:b.c,r:b.r}:bd;
    if(!ca||!cb)return {points:[],supported:false};
    for(const p of circleCircleIntersections(ca.c,ca.r,cb.c,cb.r)){
      if(ta==='arc'&&!angleOnArc(p,ad))continue;if(tb==='arc'&&!angleOnArc(p,bd))continue;out.push(p)
    }
  } else if((ta==='circle'||ta==='arc')&&v230LineLike(b)){
    const ca=ta==='circle'?{c:a.c,r:a.r}:ad;if(!ca)return {points:[],supported:false};
    for(const s of v230PrimitiveSegments(b))for(const p of lineCircleIntersections(s.a,s.b,ca.c,ca.r,true))if(ta!=='arc'||angleOnArc(p,ad))out.push({x:p.x,y:p.y})
  } else if(v230LineLike(a)&&(tb==='circle'||tb==='arc')){
    const cb=tb==='circle'?{c:b.c,r:b.r}:bd;if(!cb)return {points:[],supported:false};
    for(const s of v230PrimitiveSegments(a))for(const p of lineCircleIntersections(s.a,s.b,cb.c,cb.r,true))if(tb!=='arc'||angleOnArc(p,bd))out.push({x:p.x,y:p.y})
  } else if(v230LineLike(a)&&v230LineLike(b)){
    for(const sa of v230PrimitiveSegments(a))for(const sb of v230PrimitiveSegments(b)){const p=lineInt(sa.a,sa.b,sb.a,sb.b,true,true);if(p)out.push({x:p.x,y:p.y})}
  } else return {points:[],supported:false};
  return {points:v230UniquePoints(out),supported:true};
}
function v230ScopeIndices(scope='SELECTED'){
  const s=String(scope||'SELECTED').toUpperCase();
  if(s==='ALL'||s==='DRAWING')return objects.map((o,i)=>isObjectVisible(o)?i:-1).filter(i=>i>=0);
  const arr=[...selected].filter(i=>objects[i]&&isObjectVisible(objects[i]));
  return arr.length?arr:objects.map((o,i)=>isObjectVisible(o)?i:-1).filter(i=>i>=0);
}
function kernelCrossAudit(scope='SELECTED'){
  const idx=v230ScopeIndices(scope);let pairs=0,intersections=0,unsupported=0;const pts=[];
  for(let a=0;a<idx.length;a++)for(let b=a+1;b<idx.length;b++){pairs++;const r=v230EntityIntersections(objects[idx[a]],objects[idx[b]]);if(!r.supported)unsupported++;else{intersections+=r.points.length;pts.push(...r.points)}}
  const report={scope:String(scope||'SELECTED').toUpperCase(),objects:idx.length,pairs,intersections,uniqueIntersections:v230UniquePoints(pts).length,unsupported,at:new Date().toISOString()};
  lastKernelCrossReport={...lastKernelCrossReport,...report};return report;
}
function kernelCrossQaPanel(scope='SELECTED'){
  const r=kernelCrossAudit(scope);showHelpPanel('iCAD V2.30 Geometry Kernel Cross QA',[{heading:'Cross Operations',lines:[`Scope: ${r.scope}`,`Objects: ${r.objects}`,`Pairs tested: ${r.pairs}`,`Raw intersections: ${r.intersections}`,`Unique intersections: ${r.uniqueIntersections}`,`Unsupported pairs: ${r.unsupported}`]},{heading:'Exact Pair Support',lines:['Line / Polyline / Polygon / Rectangle × same','Line-like × Circle / Arc','Circle × Circle','Circle × Arc','Arc × Arc']},{heading:'Commands',lines:['`KERNELCROSSQA SELECTED` audits selected geometry.','`KERNELCROSSQA ALL` audits the drawing.','`INTERSECTIONMARKS SELECTED|ALL` creates editable point markers.','`SPLITLINES SELECTED|ALL` splits lines at exact crossings.','All mutations are one Undo transaction.']},{heading:'Boundary',lines:['Ellipse and spline intersections remain approximation/unsupported in this pass.','PosterLad remains paused.']}]);log(`KERNELCROSSQA: ${r.pairs} pairs, ${r.uniqueIntersections} unique intersections`)
}
function createIntersectionMarks(scope='SELECTED'){
  const idx=v230ScopeIndices(scope),pts=[];for(let a=0;a<idx.length;a++)for(let b=a+1;b<idx.length;b++){const r=v230EntityIntersections(objects[idx[a]],objects[idx[b]]);if(r.supported)pts.push(...r.points)}
  const unique=v230UniquePoints(pts);if(!unique.length){log('INTERSECTIONMARKS: no intersections');return}
  historyPrepare('Intersection Marks');ensureRecipeLayer('KERNEL_QA','#ffd660');for(const p of unique)objects.push(applyDefaults({type:'point',p,layer:'KERNEL_QA',color:'#ffd660',source:'kernel_cross'}));historyCommit();lastKernelCrossReport.marked=unique.length;draw();log(`INTERSECTIONMARKS: ${unique.length} point(s) created on KERNEL_QA`)
}
function splitLinesAtIntersections(scope='SELECTED'){
  const target=v230ScopeIndices(scope).filter(i=>objects[i]?.type==='line');if(!target.length){log('SPLITLINES: no line targets');return}
  historyPrepare('Split Lines at Intersections');let made=0,changed=0;
  for(const i of [...target].sort((a,b)=>b-a)){
    const o=objects[i];if(!o)continue;const hits=[];
    for(let j=0;j<objects.length;j++){if(j===i||!isObjectVisible(objects[j]))continue;const r=v230EntityIntersections(o,objects[j]);if(r.supported)for(const p of r.points){const t=paramOnSegment(o.a,o.b,p);if(t>geometryTolerance&&t<1-geometryTolerance)hits.push({p,t})}}
    const uniq=hits.sort((a,b)=>a.t-b.t).filter((h,k,a)=>!k||Math.abs(h.t-a[k-1].t)>1e-7);if(!uniq.length)continue;
    const pts=[cloneObj(o.a),...uniq.map(h=>cloneObj(h.p)),cloneObj(o.b)],parts=[];for(let k=1;k<pts.length;k++)if(dist(pts[k-1],pts[k])>geometryTolerance)parts.push(styledEntity(o,{type:'line',a:pts[k-1],b:pts[k]}));
    if(parts.length>1){objects.splice(i,1,...parts);changed++;made+=parts.length}
  }
  historyCommit();selected.clear();draw();lastKernelCrossReport.splitLines=changed;log(`SPLITLINES: ${changed} line(s) split into ${made} segment(s)`)
}
function v230QaPanel(){const c=kernelCrossAudit('SELECTED');const g=typeof geometryAudit==='function'?geometryAudit():geometryQaReport();showHelpPanel('iCAD V2.30 Geometry Kernel Cross Operations',[{heading:'Kernel',lines:[`Selected/audited objects: ${c.objects}`,`Pairs: ${c.pairs}`,`Unique intersections: ${c.uniqueIntersections}`,`Unsupported pairs: ${c.unsupported}`]},{heading:'Geometry Integrity',lines:[`Objects: ${objects.length}`,`Invalid: ${g.invalid||0}`,`Zero-length: ${g.zeroLen||0}`,`Undo states: ${undoStack.length}`]},{heading:'New V2.30 Tools',lines:['KERNELCROSSQA','INTERSECTIONMARKS','SPLITLINES','Exact line/circle/arc pair solving']},{heading:'Next',lines:['Extend exact solver coverage to ellipse and spline.','Continue DXF mapping and Auto Drawing SDK integration after kernel verification.']}]);log('V230QA complete')}


/* iCAD Core Consolidation: centralized keyboard arbitration.
   Two controlled DOM phase endpoints preserve capture-vs-bubble semantics while all
   global key behavior lives in one registry instead of independent listeners. */
const __iCADInputRouter=(()=>{
 const handlers=new Map();let order=0,installed=false;
 const list=phase=>[...handlers.values()].filter(x=>x.phase===phase).sort((a,b)=>(b.priority||0)-(a.priority||0)||(a.order||0)-(b.order||0));
 function dispatch(phase,e){
  for(const h of list(phase)){
   const beforeDefault=e.defaultPrevented,beforeCancel=e.cancelBubble;let out;
   try{out=h.fn(e)}catch(err){console.error('[iCAD input] '+h.name,err);continue}
   if(out===true||(!beforeDefault&&e.defaultPrevented)||(!beforeCancel&&e.cancelBubble))return;
  }
 }
 function install(){if(installed)return;window.addEventListener('keydown',e=>dispatch('capture',e),true);document.addEventListener('keydown',e=>dispatch('bubble',e),false);installed=true}
 function register(name,fn,phase='capture',priority=0){if(typeof fn!=='function')throw Error('input handler requires function');install();const key=String(name);handlers.set(key,{name:key,fn,phase:phase==='bubble'?'bubble':'capture',priority:Number(priority)||0,order:++order});return()=>handlers.delete(key)}
 function unregister(name){return handlers.delete(String(name))}
 function state(){return{installed,handlerCount:handlers.size,capture:list('capture').map(x=>x.name),bubble:list('bubble').map(x=>x.name)}}
 return{register,unregister,state};
})();
window.__iCAD_INPUT_ROUTER_V1__=__iCADInputRouter;
cmdInput.addEventListener('keydown',e=>{if(e.key==='Enter'){cmd(cmdInput.value);cmdInput.value=''}});
__iCADInputRouter.register('legacy-key-4957',e=>{if(e.target===cmdInput)return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();if(e.shiftKey)cadRedo();else cadUndo();return}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();cadRedo();return}if(e.key==='Escape'){cancelActiveCommandToSelect('ESC: command cancelled');return}if(e.key==='Enter'){if(finishOpenDrawCommand('end'))return;if((mode==='MOVE'||mode==='COPY'||mode==='ROTATE'||mode==='SCALE'||mode==='STRETCH'||mode==='ARRAY'||mode==='ALIGN')&&opBase){opBase=null;ghost=null;draw();log(mode+' cancel');return}if(mode==='MIRROR'&&mirrorP1){mirrorP1=null;ghost=null;draw();log('MIRROR cancel');return}setMode('SELECT');return}if(e.key===' '&&!e.shiftKey){e.preventDefault();if(mode==='SELECT')setMode(lastCommand);else finishOpenDrawCommand('end');return}if((e.key==='Backspace'||e.key.toUpperCase()==='U')&&undoOpenDrawVertex()){e.preventDefault();return}if(e.key.length===1&&!e.ctrlKey&&!e.metaKey){cmdInput.focus();cmdInput.value=e.key.toUpperCase();e.preventDefault()}},'bubble',0);
function updateUCS(){ucs.style.left='19px';ucs.style.top=(H+6)+'px';ucs.style.display='block'}
function drawGrid(){if(!flags.GRID)return;ctx.save();ctx.strokeStyle='#151515';ctx.lineWidth=1;const a=wrd(0,0),b=wrd(W,H);for(let x=Math.floor(a.x/grid)*grid;x<b.x;x+=grid){let s=scr({x,y:0}).x;ctx.beginPath();ctx.moveTo(s,0);ctx.lineTo(s,H);ctx.stroke()}for(let y=Math.floor(a.y/grid)*grid;y<b.y;y+=grid){let s=scr({x:0,y}).y;ctx.beginPath();ctx.moveTo(0,s);ctx.lineTo(W,s);ctx.stroke()}ctx.strokeStyle='#363636';ctx.beginPath();let o=scr({x:0,y:0});ctx.moveTo(o.x,0);ctx.lineTo(o.x,H);ctx.moveTo(0,o.y);ctx.lineTo(W,o.y);ctx.stroke();ctx.restore()}
function arcData(o){
  const a=o.a,m=o.m,b=o.b;
  const d=2*(a.x*(m.y-b.y)+m.x*(b.y-a.y)+b.x*(a.y-m.y));
  if(Math.abs(d)<1e-6)return null;
  const ux=((a.x*a.x+a.y*a.y)*(m.y-b.y)+(m.x*m.x+m.y*m.y)*(b.y-a.y)+(b.x*b.x+b.y*b.y)*(a.y-m.y))/d;
  const uy=((a.x*a.x+a.y*a.y)*(b.x-m.x)+(m.x*m.x+m.y*m.y)*(a.x-b.x)+(b.x*b.x+b.y*b.y)*(m.x-a.x))/d;
  const c={x:ux,y:uy}, r=dist(c,a), aa=Math.atan2(a.y-c.y,a.x-c.x), ma=Math.atan2(m.y-c.y,m.x-c.x), ba=Math.atan2(b.y-c.y,b.x-c.x);
  function norm(x){while(x<0)x+=Math.PI*2;while(x>=Math.PI*2)x-=Math.PI*2;return x}
  const A=norm(aa), M=norm(ma), B=norm(ba);
  const ccw = A<B ? (M>A && M<B) : (M>A || M<B);
  return {c,r,aa,ba,ccw};
}
function resetPolygonCommandState(active=false){polygonCommandState={stage:active?'SIDES':'IDLE',sideCount:null,mode:'INSCRIBED',center:null,orientation:0,radius:0}}
function polygonModeName(value){return String(value||'INSCRIBED').toUpperCase()==='CIRCUMSCRIBED'?'CIRCUMSCRIBED':'INSCRIBED'}
function regularPolygonVertices(center,sideCount,radius,polygonMode='INSCRIBED',orientation=0){
  const n=Number(sideCount),inputRadius=Number(radius),kind=polygonModeName(polygonMode),a0=Number(orientation);
  if(!center||!Number.isInteger(n)||n<3||!Number.isFinite(inputRadius)||inputRadius<=0||!Number.isFinite(a0))return [];
  const circumradius=kind==='CIRCUMSCRIBED'?inputRadius/Math.cos(Math.PI/n):inputRadius,step=Math.PI*2/n,pts=[];
  for(let i=0;i<n;i++){const a=a0+i*step;pts.push({x:center.x+Math.cos(a)*circumradius,y:center.y+Math.sin(a)*circumradius})}
  return pts
}
function regularPolygon(c,p,n,polygonMode='INSCRIBED'){const r=dist(c,p),a0=Math.atan2(p.y-c.y,p.x-c.x);return regularPolygonVertices(c,n,r,polygonMode,a0)}
function polygonPreviewObject(point){
  const s=polygonCommandState,c=s.center||basePoint;if(mode!=='POLYGON'||s.stage!=='RADIUS'||!c||!point)return null;
  const radius=dist(c,point);if(!(radius>geometryTolerance))return null;
  const orientation=Math.atan2(point.y-c.y,point.x-c.x),pts=regularPolygonVertices(c,s.sideCount,radius,s.mode,orientation);if(!pts.length)return null;
  return {type:'polygon',pts,closed:true,sideCount:s.sideCount,polygonMode:s.mode,radius,orientation,color:state.color,lw:state.lw,linetype:state.linetype,layer:layers.current}
}
function polygonAcceptSideCount(value){
  const text=String(value??'').trim();if(!/^\d+$/.test(text)){log('POLYGON: number of sides must be an integer of 3 or greater');return false}
  const n=Number(text);if(!Number.isSafeInteger(n)||n<3){log('POLYGON: number of sides must be an integer of 3 or greater');return false}
  polygonCommandState.sideCount=n;polygonCommandState.stage='CENTER';log(`POLYGON ${n}: specify center point`);v31UpdateDyn?.();return true
}
function polygonSelectMode(value){
  const u=String(value||'').trim().toUpperCase();let kind=null;if(['I','INSCRIBED'].includes(u))kind='INSCRIBED';if(['C','CIRCUMSCRIBED'].includes(u))kind='CIRCUMSCRIBED';
  if(!kind){log('POLYGON: choose Inscribed [I] or Circumscribed [C]');return false}
  polygonCommandState.mode=kind;polygonCommandState.stage='RADIUS';temp=polygonPreviewObject(mouse.w);draw();log(`POLYGON ${kind}: specify radius`);v31UpdateDyn?.();return true
}
function polygonHandleCommandInput(value){
  if(mode!=='POLYGON')return false;const text=String(value??'').trim(),s=polygonCommandState;
  if(s.stage==='SIDES'){polygonAcceptSideCount(text);return true}
  if(s.stage==='CENTER'){if(!text){log('POLYGON: specify center point');return true}return false}
  if(s.stage==='MODE'){polygonSelectMode(text);return true}
  if(s.stage==='RADIUS'){
    const u=text.toUpperCase();if(['I','INSCRIBED','C','CIRCUMSCRIBED'].includes(u)){polygonSelectMode(u);return true}
    if(!text){log('POLYGON: radius must be greater than 0');return true}
    if(/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)&&!(Number(text)>0)){log('POLYGON: radius must be greater than 0');return true}
    return false
  }
  return false
}

/* iCAD ARRAY v0.1 canonical associative object engine.
   One renderer / one Stable-ID allocator / one Command Interaction Controller.
   ARRAYPATH reuses the shared Curve Geometry Service; SPLINE path is deferred. */
const ICAD_ARRAY_LIMITS={MAX_ITEMS:1000,PREVIEW_ITEMS:500};
let icadArrayAssociativity=1;
function icadArraySetAssociativity(v){icadArrayAssociativity=Number(v)?1:0;try{icadStorage.setItem('icad.arrayAssociativity',String(icadArrayAssociativity))}catch(e){}return icadArrayAssociativity}
try{icadArrayAssociativity=Number(icadStorage.getItem('icad.arrayAssociativity')??1)?1:0}catch(e){icadArrayAssociativity=1}
function icadArraySourceRecord(o,i){const q=cloneObj(o),sourceEntityId=String(q.entityId||'');delete q.entityId;delete q.arrayParentId;delete q.arrayMemberKey;return{sourceKey:`S${i}`,sourceEntityId,object:q}}
function icadArrayCount(o){if(!o||o.type!=='array')return 0;const p=o.params||{},srcN=o.sources?.length||0;if(o.arrayType==='RECT')return Math.max(1,p.rows|0)*Math.max(1,p.columns|0)*srcN;if(o.arrayType==='POLAR')return Math.max(1,p.itemCount|0)*Math.max(1,p.rows|0)*srcN;if(o.arrayType==='PATH'){const requested=Math.max(1,p.itemCount|0),rows=Math.max(1,p.rows|0);if(String(p.method||'DIVIDE').toUpperCase()==='MEASURE'){const G=window.__iCAD_CURVE_GEOMETRY_V05__,path=icadArrayPathObject(o),L=Number(G?.length?.(path)),spacing=Math.abs(Number(p.spacing)||0);if(L>0&&spacing>0){const closed=icadArrayPathClosed(path),available=closed?Math.max(1,Math.ceil((L-1e-9)/spacing)):Math.max(1,Math.floor((L+1e-9)/spacing)+1),used=p.fillEntirePath===false?Math.min(requested,available):available;return used*rows*srcN}}return requested*rows*srcN}return 0}
function icadArrayPathObject(o){if(!o||o.arrayType!=='PATH')return null;const id=o.params?.pathEntityId;if(id){const live=objects.find(x=>x?.entityId===id);if(live&&live!==o)return live}return o.params?.pathSnapshot||null}
function icadArrayPathSupported(path){if(!path)return false;const t=String(path.type||'').toLowerCase();if(t==='spline')return false;if(t==='pline'&&path.closed&&Array.isArray(path.plineSegments)&&path.plineSegments.some(x=>x.kind==='ARC'))return false;return ['line','pline','arc','circle','ellipse','ellipsearc'].includes(t)}
function icadArrayPathClosed(path){const t=String(path?.type||'').toLowerCase();return t==='circle'||t==='ellipse'||!!path?.closed}
function icadArrayMemberKey(o,pos,sourceKey){return `${String(o.entityId||'ARRAY')}:${pos}:${sourceKey}`}
function icadArrayMembers(o,opt={}){if(!o||o.type!=='array'||!Array.isArray(o.sources))return[];const max=Math.max(1,Math.min(ICAD_ARRAY_LIMITS.MAX_ITEMS,Number(opt.limit)||ICAD_ARRAY_LIMITS.MAX_ITEMS)),out=[],p=o.params||{},base=o.basePoint||{x:0,y:0};let pos=0;
 const emit=(src,q,key)=>{if(out.length>=max)return false;q.arrayParentId=o.entityId||'';q.arrayMemberKey=icadArrayMemberKey(o,key,src.sourceKey);delete q.entityId;out.push(q);return true};
 if(o.arrayType==='RECT'){const rows=Math.max(1,p.rows|0),cols=Math.max(1,p.columns|0),rs=Number(p.rowSpacing)||0,cs=Number(p.columnSpacing)||0;for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)for(const src of o.sources){const q=cloneObj(src.object);moveObj(q,cs*c,rs*r);if(!emit(src,q,`R${r}C${c}`))return out}}
 else if(o.arrayType==='POLAR'){const n=Math.max(1,p.itemCount|0),center=p.center||base,fill=Number.isFinite(Number(p.fillAngle))?Number(p.fillAngle):360,rows=Math.max(1,p.rows|0),rs=Number(p.rowSpacing)||0;let step;if(String(p.angleMode||'FILL').toUpperCase()==='BETWEEN')step=Number(p.angleBetween)||0;else step=n<=1?0:(Math.abs(Math.abs(fill)-360)<1e-9?fill/n:fill/(n-1));for(let k=0;k<n;k++){const a=step*k*Math.PI/180,rb=rotatePoint(base,center,a),rv={x:rb.x-center.x,y:rb.y-center.y},rm=Math.hypot(rv.x,rv.y),radial=rm>1e-12?{x:rv.x/rm,y:rv.y/rm}:{x:Math.cos(a),y:Math.sin(a)};for(let r=0;r<rows;r++)for(const src of o.sources){let q=cloneObj(src.object);if(p.rotateItems!==false)q=rotateObj(q,center,a);else moveObj(q,rb.x-base.x,rb.y-base.y);if(r&&Math.abs(rs)>1e-12)moveObj(q,radial.x*rs*r,radial.y*rs*r);if(!emit(src,q,`I${k}R${r}`))return out}}}
 else if(o.arrayType==='PATH'){const G=window.__iCAD_CURVE_GEOMETRY_V05__,path=icadArrayPathObject(o);if(!G||!icadArrayPathSupported(path))return out;const L=Number(G.length(path));if(!(L>0))return out;const method=String(p.method||'DIVIDE').toUpperCase(),n=Math.max(1,p.itemCount|0),spacing=Math.abs(Number(p.spacing)||0),rows=Math.max(1,p.rows|0),rs=Number(p.rowSpacing)||0,distances=[],closedPath=icadArrayPathClosed(path);if(method==='MEASURE'){const d=spacing>0?spacing:L;for(let d0=0;(closedPath?d0<L-1e-8:d0<=L+1e-8)&&distances.length<ICAD_ARRAY_LIMITS.MAX_ITEMS;d0+=d)distances.push(Math.min(d0,L));if(!distances.length)distances.push(0);if(p.fillEntirePath===false&&Number.isFinite(Number(p.itemCount))&&p.itemCount>0)distances.splice(Math.min(distances.length,p.itemCount))}else{for(let k=0;k<n;k++)distances.push(n<=1?0:(closedPath?L*k/n:L*k/(n-1)))}const pathTan=d=>{const h=Math.max(1e-6,L*1e-5),a=G.pointAtLength(path,Math.max(0,d-h)),b=G.pointAtLength(path,Math.min(L,d+h)),v={x:b.x-a.x,y:b.y-a.y},m=Math.hypot(v.x,v.y);return m>1e-12?{x:v.x/m,y:v.y/m}:{x:1,y:0}},t0=pathTan(0),a0=Math.atan2(t0.y,t0.x),ref=Number(p.tangentDirectionAngle),firstRot=Number.isFinite(ref)?a0-ref:0;for(let k=0;k<distances.length;k++){const pt=G.pointAtLength(path,distances[k]),tan=pathTan(distances[k]),tanAngle=Math.atan2(tan.y,tan.x),alignRot=p.alignItems!==false?tanAngle-a0:0,rot=firstRot+alignRot,normal={x:-tan.y,y:tan.x};for(let r=0;r<rows;r++){const rowPt={x:pt.x+normal.x*rs*r,y:pt.y+normal.y*rs*r};for(const src of o.sources){let q=cloneObj(src.object);moveObj(q,rowPt.x-base.x,rowPt.y-base.y);if(Math.abs(rot)>1e-12)q=rotateObj(q,rowPt,rot);if(!emit(src,q,`P${k}R${r}`))return out}}}}
 return out}
function icadArrayBBox(o){const ms=icadArrayMembers(o);if(!ms.length){const p=o.basePoint||{x:0,y:0};return{minx:p.x,miny:p.y,maxx:p.x,maxy:p.y}}let b=null;for(const m of ms){const q=bbox(m);if(!q)continue;b=b?{minx:Math.min(b.minx,q.minx),miny:Math.min(b.miny,q.miny),maxx:Math.max(b.maxx,q.maxx),maxy:Math.max(b.maxy,q.maxy)}:q}return b}
function icadArrayHit(o,p,tol){for(const m of icadArrayMembers(o,{limit:ICAD_ARRAY_LIMITS.MAX_ITEMS})){const save=objects;objects=[m];let h=-1;try{h=hit(p,tol)}finally{objects=save}if(h===0)return true}return false}
function icadArrayTransform(o,kind,a,b){if(!o||o.type!=='array')return o;const applyPoint=(pt)=>kind==='MOVE'?{x:pt.x+a,y:pt.y+b}:kind==='ROTATE'?rotatePoint(pt,a,b):scalePoint(pt,a,b);for(const src of o.sources||[]){let q=src.object;if(kind==='MOVE')moveObj(q,a,b);else if(kind==='ROTATE')src.object=rotateObj(q,a,b);else if(kind==='SCALE')src.object=scaleObj(q,a,b)}if(o.basePoint)o.basePoint=applyPoint(o.basePoint);if(o.params?.center)o.params.center=applyPoint(o.params.center);if(o.params?.pathSnapshot){let q=o.params.pathSnapshot;if(kind==='MOVE')moveObj(q,a,b);else if(kind==='ROTATE')o.params.pathSnapshot=rotateObj(q,a,b);else if(kind==='SCALE')o.params.pathSnapshot=scaleObj(q,a,b)}if(kind==='SCALE'&&o.arrayType==='RECT'){o.params.rowSpacing*=Math.abs(b);o.params.columnSpacing*=Math.abs(b)}if(kind==='SCALE'&&(o.arrayType==='POLAR'||o.arrayType==='PATH'))o.params.rowSpacing=(Number(o.params.rowSpacing)||0)*Math.abs(b);if(kind==='SCALE'&&o.arrayType==='PATH')o.params.spacing*=Math.abs(b);if(kind==='ROTATE'&&o.arrayType==='PATH'&&Number.isFinite(Number(o.params.tangentDirectionAngle)))o.params.tangentDirectionAngle=Number(o.params.tangentDirectionAngle)+b;return o}
function icadArrayCreate(type,sourceObjects,basePoint,params={},associative=icadArrayAssociativity){const sources=sourceObjects.map(icadArraySourceRecord);const o=applyDefaults({type:'array',arrayVersion:1,arrayType:String(type).toUpperCase(),associative:!!associative,basePoint:cloneObj(basePoint),params:cloneObj(params),sources,memberIdentityStrategy:'ARRAY_STABLE_ID/POSITION/SOURCE_KEY',dxfPolicy:'EXPLODE_ON_EXPORT'});return o}
function icadArrayMaterialize(o){return icadArrayMembers(o).map(q=>{delete q.arrayParentId;delete q.arrayMemberKey;return applyDefaults(q)})}
function icadArrayCommit(sourceIndices,type,basePoint,params,associative){const ids=[...new Set(sourceIndices)].filter(i=>objects[i]&&!isObjectLocked(objects[i])).sort((a,b)=>a-b);if(!ids.length)return{ok:false,error:'No editable source objects.'};const sources=ids.map(i=>objects[i]);const probe=icadArrayCreate(type,sources,basePoint,params,associative),count=icadArrayCount(probe);if(count<1||count>ICAD_ARRAY_LIMITS.MAX_ITEMS)return{ok:false,error:`Array item geometry count ${count} exceeds safety limit ${ICAD_ARRAY_LIMITS.MAX_ITEMS}.`};historyPrepare('ARRAY');selected.clear();if(associative){for(let k=ids.length-1;k>=0;k--)objects.splice(ids[k],1);objects.push(probe);v300EnsureStableIds(objects);selected.add(objects.length-1);lastCreatedIndex=objects.length-1}else{const members=icadArrayMaterialize(probe),sourceCount=sources.length,first=members.slice(0,sourceCount),copies=members.slice(sourceCount);for(let j=0;j<ids.length;j++){const id=ids[j],stableId=objects[id].entityId,q=first[j];if(q){q.entityId=stableId;objects[id]=q}selected.add(id)}for(const m of copies)objects.push(m);v300EnsureStableIds(objects);for(let i=objects.length-copies.length;i<objects.length;i++)if(i>=0)selected.add(i);lastCreatedIndex=copies.length?objects.length-1:Math.max(...ids)}historyCommit();draw();return{ok:true,count,associative:!!associative}}
function icadArrayEditCandidate(o,patch){if(!o||o.type!=='array'||!o.associative)return{ok:false,error:'Select an associative array.'};const next=cloneObj(o);next.params={...(next.params||{}),...(patch.params||{})};if(patch.basePoint){const dx=patch.basePoint.x-next.basePoint.x,dy=patch.basePoint.y-next.basePoint.y;for(const src of next.sources||[])moveObj(src.object,dx,dy);next.basePoint=cloneObj(patch.basePoint)}const count=icadArrayCount(next);if(count<1||count>ICAD_ARRAY_LIMITS.MAX_ITEMS)return{ok:false,error:`Array item geometry count ${count} exceeds safety limit ${ICAD_ARRAY_LIMITS.MAX_ITEMS}.`};return{ok:true,count,object:next}}
function icadArrayEdit(index,patch){const c=icadArrayEditCandidate(objects[index],patch);if(!c.ok)return c;historyPrepare('ARRAYEDIT');objects[index]=c.object;historyCommit();selected=new Set([index]);draw();return{ok:true,count:c.count}}
function icadArrayExplodeAt(index){const o=objects[index];if(!o||o.type!=='array')return false;const parts=icadArrayMaterialize(o);historyPrepare('EXPLODE ARRAY');objects.splice(index,1,...parts);v300EnsureStableIds(objects);selected.clear();for(let i=index;i<index+parts.length;i++)selected.add(i);lastCreatedIndex=index+parts.length-1;historyCommit();draw();return true}
window.__iCAD_ARRAY_V01__={version:'iCAD ARRAY Canonical Engine v0.1',limits:ICAD_ARRAY_LIMITS,get associativity(){return icadArrayAssociativity},setAssociativity:icadArraySetAssociativity,members:icadArrayMembers,count:icadArrayCount,bbox:icadArrayBBox,hit:icadArrayHit,create:icadArrayCreate,commit:icadArrayCommit,edit:icadArrayEdit,editCandidate:icadArrayEditCandidate,explodeAt:icadArrayExplodeAt,pathSupported:icadArrayPathSupported,materialize:icadArrayMaterialize};

function drawObj(o,hi=false){if(!isObjectVisible(o))return;applyDefaults(o);if(window.__iCAD_BLOCK_ATTRIBUTE_V01__?.isStandalone?.(o)){window.__iCAD_BLOCK_ATTRIBUTE_V01__.drawStandalone(o,hi);return;}if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)){window.__iCAD_ANNOTATION_V01__.draw(o,hi);return;}if(o.type==='array'&&window.__iCAD_ARRAY_V01__){for(const m of icadArrayMembers(o,{limit:ICAD_ARRAY_LIMITS.MAX_ITEMS}))drawObj(m,hi);return;}const objCol=objectColor(o);ctx.save();if(isObjectLocked(o)){ctx.globalAlpha=.55;ctx.setLineDash([3,3])}ctx.lineWidth=Math.max(.5,resolveLineweight(o)*view.s);ctx.strokeStyle=hi?'#66aeea':objCol;ctx.fillStyle=objCol;applyLineType(ctx,o,view.s);ctx.beginPath();if(o.type==='hatch'&&window.__iCAD_HATCH_REVCLOUD_V04__){window.__iCAD_HATCH_REVCLOUD_V04__.drawHatch(o,hi);ctx.restore();return}if(o.type==='revcloud'&&window.__iCAD_HATCH_REVCLOUD_V04__){window.__iCAD_HATCH_REVCLOUD_V04__.drawRevcloud(o,hi);ctx.restore();return}if(o.type==='line'){let a=scr(o.a),b=scr(o.b);ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()}if(o.type==='xline'){let a=scr(o.a),b=scr(o.b),dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;dx/=len;dy/=len;ctx.moveTo(a.x-dx*3000,a.y-dy*3000);ctx.lineTo(a.x+dx*3000,a.y+dy*3000);ctx.stroke()}if(o.type==='pline'||o.type==='polygon'){if(o.type==='pline'&&Array.isArray(o.plineSegments)&&o.plineSegments.length){const first=o.plineSegments[0]?.a||o.pts?.[0];if(first){let p0=scr(first);ctx.moveTo(p0.x,p0.y);for(const seg of o.plineSegments){if(seg.kind==='ARC'&&seg.a&&seg.m&&seg.b){const ad=arcData(seg);if(ad){const c=scr(ad.c);ctx.arc(c.x,c.y,ad.r*view.s,ad.aa,ad.ba,!ad.ccw)}else{const p=scr(seg.b);ctx.lineTo(p.x,p.y)}}else if(seg.b){const p=scr(seg.b);ctx.lineTo(p.x,p.y)}}if(o.closed)ctx.closePath();ctx.stroke()}}else if(o.pts&&o.pts.length){let p0=scr(o.pts[0]);ctx.moveTo(p0.x,p0.y);for(let j=1;j<o.pts.length;j++){let p=scr(o.pts[j]);ctx.lineTo(p.x,p.y)}if(o.closed||o.type==='polygon')ctx.closePath();ctx.stroke()}}if(o.type==='spline'){const q=window.__iCAD_CURVE_GEOMETRY_V05__?.sample?.(o,192)||o.pts||[];if(q.length){let p0=scr(q[0]);ctx.moveTo(p0.x,p0.y);for(let j=1;j<q.length;j++){let p=scr(q[j]);ctx.lineTo(p.x,p.y)}if(o.closed)ctx.closePath();ctx.stroke()}}if(o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){if(o.pts&&o.pts.length){let p0=scr(o.pts[0]);ctx.moveTo(p0.x,p0.y);for(let j=1;j<o.pts.length;j++){let p=scr(o.pts[j]);ctx.lineTo(p.x,p.y)}if(o.type==='revision'){ctx.setLineDash([4,4])}if(o.type==='region'){ctx.globalAlpha=.18;ctx.fill();ctx.globalAlpha=1}ctx.stroke();ctx.setLineDash([])}}if(o.type==='arc'){let ad=arcData(o);if(ad){let c=scr(ad.c);ctx.arc(c.x,c.y,ad.r*view.s,ad.aa,ad.ba,!ad.ccw);ctx.stroke()}else{let a=scr(o.a),m=scr(o.m),b=scr(o.b);ctx.moveTo(a.x,a.y);ctx.lineTo(m.x,m.y);ctx.lineTo(b.x,b.y);ctx.stroke()}}if(o.type==='rect'){let a=scr(o.a),b=scr(o.b);ctx.rect(a.x,a.y,b.x-a.x,b.y-a.y);ctx.stroke()}if(o.type==='circle'){let c=scr(o.c);ctx.arc(c.x,c.y,o.r*view.s,0,Math.PI*2);ctx.stroke()}if(o.type==='donut'){let c=scr(o.c);ctx.arc(c.x,c.y,o.r2*view.s,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.arc(c.x,c.y,o.r1*view.s,0,Math.PI*2);ctx.stroke()}if(o.type==='ellipse'){let c=scr(o.c);ctx.ellipse(c.x,c.y,Math.abs(o.rx)*view.s,Math.abs(o.ry)*view.s,Number(o.rotation)||0,0,Math.PI*2);ctx.stroke()}if(o.type==='ellipsearc'){let c=scr(o.c),iv=window.__iCAD_CURVE_GEOMETRY_V05__?.ellipseInterval?.(o)||{start:0,end:Math.PI*2,ccw:true};ctx.ellipse(c.x,c.y,Math.abs(o.rx)*view.s,Math.abs(o.ry)*view.s,Number(o.rotation)||0,iv.start,iv.end,!iv.ccw);ctx.stroke()}if(o.type==='point'){let p=scr(o.p),r=5;ctx.moveTo(p.x-r,p.y);ctx.lineTo(p.x+r,p.y);ctx.moveTo(p.x,p.y-r);ctx.lineTo(p.x,p.y+r);ctx.stroke()}if(o.type==='text'||o.type==='mtext'){let p=scr(o.p),size=(o.size||state.textSize||22)*view.s;ctx.font=`${size}px ${o.font||state.textFont||'Arial'}`;ctx.textAlign=o.align||state.textAlign||'left';ctx.textBaseline='alphabetic';const lines=String(o.text||'').split('\n');for(let li=0;li<lines.length;li++)ctx.fillText(lines[li],p.x,p.y+li*size*1.25);ctx.textAlign='left'}if(o.type==='table'){let a=scr(o.a),b=scr(o.b),cols=o.cols||3,rows=o.rows||3;let w=(b.x-a.x)/cols,h=(b.y-a.y)/rows;for(let ii=0;ii<=cols;ii++){ctx.moveTo(a.x+w*ii,a.y);ctx.lineTo(a.x+w*ii,b.y)}for(let jj=0;jj<=rows;jj++){ctx.moveTo(a.x,a.y+h*jj);ctx.lineTo(b.x,a.y+h*jj)}ctx.stroke()}if(o.type==='image'||o.type==='wipeout'){drawImageOrWipeout(o,hi)}if(o.type==='block'){if(!drawBlockReference(o,hi)){let p=scr(o.p),w=(o.w||50)*view.s,h=(o.h||35)*view.s;ctx.strokeRect(p.x-w/2,p.y-h/2,w,h);ctx.moveTo(p.x-w/2,p.y-h/2);ctx.lineTo(p.x+w/2,p.y+h/2);ctx.moveTo(p.x+w/2,p.y-h/2);ctx.lineTo(p.x-w/2,p.y+h/2);ctx.stroke();ctx.font=`${12*view.s}px Arial`;ctx.fillText(o.name||'BLOCK',p.x-w/2+4,p.y+h/2+14)}}if(o.type==='dimension')drawDimensionObject(o,hi);if(o.type==='leader')drawLeaderObject(o,hi);if(o.type==='centermark')drawCenterMarkObject(o,hi);if(o.hatch||o.gradient||o.fill||o.fillColor)drawPattern(o);ctx.restore()}

function bitmapImage(src){
  if(!src)return null;
  let img=bitmapCache.get(src);
  if(!img){img=new Image();img.onload=()=>draw();img.src=src;bitmapCache.set(src,img)}
  return img;
}
function imageDisplayRect(o,x,y,w,h,img){
  const fit=(o.fit||bitmapFitMode||'STRETCH').toUpperCase();
  const iw=(o.naturalW||img?.naturalWidth||0), ih=(o.naturalH||img?.naturalHeight||0);
  if(!iw||!ih||fit==='STRETCH')return {x,y,w,h};
  const boxRatio=w/(h||1), imgRatio=iw/ih;
  let dw=w,dh=h,dx=x,dy=y;
  if(fit==='FIT'){
    if(imgRatio>boxRatio){dw=w;dh=w/imgRatio;dy=y+(h-dh)/2}else{dh=h;dw=h*imgRatio;dx=x+(w-dw)/2}
  }else if(fit==='FILL'){
    if(imgRatio>boxRatio){dh=h;dw=h*imgRatio;dx=x+(w-dw)/2}else{dw=w;dh=w/imgRatio;dy=y+(h-dh)/2}
  }
  return {x:dx,y:dy,w:dw,h:dh};
}
function drawImageOrWipeout(o,hi=false){
  let a=scr(o.a),b=scr(o.b),x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),w=Math.abs(b.x-a.x),h=Math.abs(b.y-a.y);
  if(o.type==='wipeout'){
    ctx.fillStyle='#000';ctx.fillRect(x,y,w,h);ctx.setLineDash([2,3]);ctx.strokeRect(x,y,w,h);ctx.setLineDash([]);ctx.fillStyle='#ddd';ctx.font=`${12*view.s}px Arial`;ctx.fillText('WIPEOUT',x+5,y+16);return;
  }
  const img=bitmapImage(o.src), alpha=Number.isFinite(o.opacity)?o.opacity:bitmapDefaultOpacity;
  let r={x,y,w,h};
  if(img&&img.complete&&img.naturalWidth){
    if(!o.naturalW){o.naturalW=img.naturalWidth;o.naturalH=img.naturalHeight}
    r=imageDisplayRect(o,x,y,w,h,img);
    ctx.save();ctx.globalAlpha=alpha;ctx.drawImage(img,r.x,r.y,r.w,r.h);ctx.restore();
  }else{
    ctx.fillStyle='rgba(80,150,210,.12)';ctx.fillRect(x,y,w,h);
  }
  const showFrame=imageFrameVisible||hi;
  if(showFrame){
    ctx.save();
    ctx.setLineDash(o.locked?[6,3]:[]);
    ctx.lineWidth=o.locked?Math.max(1,1.5*view.s):Math.max(1,view.s);
    ctx.strokeStyle=o.locked?'#8fd0ff':'#d6f1ff';
    ctx.strokeRect(x,y,w,h);
    if((o.fit||bitmapFitMode||'STRETCH').toUpperCase()!=='STRETCH'&&r){ctx.setLineDash([2,3]);ctx.strokeStyle='rgba(210,241,255,.55)';ctx.strokeRect(r.x,r.y,r.w,r.h)}
    ctx.setLineDash([]);ctx.restore();
    ctx.font=`${12*view.s}px Arial`;ctx.fillStyle='#8fd0ff';
    const tag=o.locked?'🔒 ':'◇ ';
    ctx.fillText(o.name?`${tag}XREFIMG: ${o.name}`:`${tag}IMAGE`,x+5,y+16);
    ctx.fillText(`${Math.round(alpha*100)}% ${(o.fit||bitmapFitMode||'STRETCH').toUpperCase()}`,x+5,y+31);
  }
}
function startBitmapAttach(){setMode('IMAGEATTACH')}
function placeBitmapAtPoint(p){
  if(!bitmapPendingData){bitmapFile?.click();log('IMAGEATTACH: choose bitmap file');return}
  if(!basePoint){basePoint=p;temp=null;log('IMAGEATTACH: specify opposite corner');return}
  objects.push({type:'image',a:cloneObj(basePoint),b:cloneObj(p),src:bitmapPendingData,name:bitmapPendingName||'bitmap reference',opacity:bitmapDefaultOpacity,locked:true,color:state.color,lw:1,externalRef:true,layer:'REF',fit:bitmapFitMode,naturalW:bitmapPendingNatural.w||0,naturalH:bitmapPendingNatural.h||0});
  selected.clear();selected.add(objects.length-1);basePoint=null;temp=null;draw();log(`IMAGEATTACH placed: ${bitmapFitMode}, locked reference`);
}
function setImageOpacity(v){
  if(!Number.isFinite(v)){log('IMGOPACITY: enter 0-100');return}
  let op=Math.max(0,Math.min(1,v>1?v/100:v)), changed=0;
  selected.forEach(i=>{if(objects[i]&&objects[i].type==='image'){objects[i].opacity=op;changed++}});
  if(!changed){bitmapDefaultOpacity=op;log(`Default bitmap opacity ${(op*100).toFixed(0)}%`)}else{draw();log(`Image opacity ${(op*100).toFixed(0)}%`)}
}
function setImageFit(modeArg){
  let m=(modeArg||'').toUpperCase();
  if(!m){log(`IMGFIT: ${bitmapFitMode}. Use STRETCH / FIT / FILL`);return}
  if(!['STRETCH','FIT','FILL'].includes(m)){log('IMGFIT: use STRETCH / FIT / FILL');return}
  let changed=0;
  selected.forEach(i=>{if(objects[i]&&objects[i].type==='image'){objects[i].fit=m;changed++}});
  if(!changed){bitmapFitMode=m;log(`Default bitmap fit mode: ${m}`)}else{draw();log(`Image fit mode: ${m}`)}
}
function toggleSelectedImageLock(){
  let changed=0;
  selected.forEach(i=>{if(objects[i]&&objects[i].type==='image'){objects[i].locked=!objects[i].locked;changed++}});
  if(changed){draw();log('Image reference lock toggled')}else log('IMGLOCK: select image reference')
}
function setImageFrame(arg){
  let v=(arg||'').toUpperCase();
  if(!v){log(`IMAGEFRAME: ${imageFrameVisible?'ON':'OFF'}. Use ON / OFF`);return}
  if(['ON','1','TRUE'].includes(v))imageFrameVisible=true;
  else if(['OFF','0','FALSE'].includes(v))imageFrameVisible=false;
  else {log('IMAGEFRAME: use ON / OFF');return}
  draw();log(`IMAGEFRAME ${imageFrameVisible?'ON':'OFF'}`);
}
function imageRefIndexes(){return objects.map((o,i)=>o&&o.type==='image'?i:-1).filter(i=>i>-1)}
function selectedImageIndexes(){return [...selected].filter(i=>objects[i]&&objects[i].type==='image')}
function listImageReferences(){
  const imgs=imageRefIndexes();
  if(!imgs.length){log('IMGLIST: no image references');return}
  const locked=imgs.filter(i=>objects[i].locked).length;
  const names=imgs.slice(0,3).map(i=>objects[i].name||'bitmap').join(', ');
  log(`IMGLIST: ${imgs.length} image reference(s), ${locked} locked. ${names}${imgs.length>3?'...':''}`);
}
function relinkSelectedImage(){
  const imgs=selectedImageIndexes();
  if(!imgs.length){log('IMGRELINK: select one image reference');return}
  bitmapReloadTarget=imgs[0];
  bitmapFile.value='';
  bitmapFile?.click();
  log('IMGRELINK: choose replacement bitmap');
}
bitmapFile?.addEventListener('change',e=>{
  const f=e.target.files&&e.target.files[0]; if(!f)return;
  const reader=new FileReader();
  reader.onload=ev=>{
    const data=ev.target.result;
    const img=new Image();
    img.onload=()=>{
      bitmapCache.set(data,img);
      if(bitmapReloadTarget!==null&&objects[bitmapReloadTarget]&&objects[bitmapReloadTarget].type==='image'){
        const o=objects[bitmapReloadTarget];
        o.src=data;o.name=f.name;o.naturalW=img.naturalWidth;o.naturalH=img.naturalHeight;o.externalRef=true;
        selected.clear();selected.add(bitmapReloadTarget);bitmapReloadTarget=null;draw();log(`IMGRELINK: ${f.name} relinked`);return;
      }
      bitmapPendingNatural={w:img.naturalWidth,h:img.naturalHeight};draw();
    };
    img.src=data;
    if(bitmapReloadTarget!==null){
      // Relink uses the same file input but keeps the existing image frame, opacity and fit.
      return;
    }
    bitmapPendingData=data;bitmapPendingName=f.name;bitmapPendingNatural={w:0,h:0};
    setMode('IMAGEATTACH');log(`IMAGEATTACH: ${f.name} loaded. Specify first corner`)
  };
  reader.readAsDataURL(f);
});



function ensureSvgLayer(){const key=(svgImportOptions.layer||'SVG').toUpperCase();if(!layers.items[key])layers.items[key]={name:key,color:'#cfe2f3',visible:true,locked:false};return key}
function startSvgImport(){if(!svgFile){log('SVGIMPORT: file input unavailable');return}svgFile.value='';svgFile.click();log('SVGIMPORT: choose SVG file')}
function pasteSvgImport(){if(!navigator.clipboard||!navigator.clipboard.readText){log('SVGPASTE: clipboard unavailable in this browser');return}navigator.clipboard.readText().then(t=>{if(!String(t||'').includes('<svg')){log('SVGPASTE: clipboard does not contain SVG text');return}importSvgText(t,'clipboard.svg')}).catch(err=>log('SVGPASTE: '+err.message))}
function parseSvgNum(v,def=0){const n=parseFloat(String(v||'').replace(/[a-z%]+$/ig,''));return Number.isFinite(n)?n:def}
function parseSvgStyle(el){const st={};String(el.getAttribute('style')||'').split(';').forEach(p=>{const [k,v]=p.split(':');if(k&&v)st[k.trim().toLowerCase()]=v.trim()});const get=(k,def='')=>el.getAttribute(k)??st[k]??def;return {stroke:get('stroke',''),fill:get('fill',''),lw:parseSvgNum(get('stroke-width','1'),1)}}
function svgColorValue(v,fallback){v=String(v||'').trim();if(!v||v==='none'||v==='transparent')return fallback;if(v==='currentColor')return fallback;if(/^#[0-9a-f]{3}$/i.test(v)){return '#'+v[1]+v[1]+v[2]+v[2]+v[3]+v[3]}if(/^#[0-9a-f]{6}$/i.test(v))return v;if(/^rgb\(/i.test(v))return v;return fallback}
function svgMatrixMultiply(a,b){return {a:a.a*b.a+a.c*b.b,b:a.b*b.a+a.d*b.b,c:a.a*b.c+a.c*b.d,d:a.b*b.c+a.d*b.d,e:a.a*b.e+a.c*b.f+a.e,f:a.b*b.e+a.d*b.f+a.f}}
function svgParseTransform(t){let m={a:1,b:0,c:0,d:1,e:0,f:0};String(t||'').replace(/(matrix|translate|scale)\(([^)]*)\)/ig,(all,kind,body)=>{const n=(body.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/ig)||[]).map(Number);let x={a:1,b:0,c:0,d:1,e:0,f:0};kind=kind.toLowerCase();if(kind==='matrix'&&n.length>=6)x={a:n[0],b:n[1],c:n[2],d:n[3],e:n[4],f:n[5]};if(kind==='translate')x={a:1,b:0,c:0,d:1,e:n[0]||0,f:n.length>1?n[1]:0};if(kind==='scale')x={a:n[0]||1,b:0,c:0,d:n.length>1?n[1]:n[0]||1,e:0,f:0};m=svgMatrixMultiply(m,x);return all});return m}
function svgApplyMatrix(p,m){const s=svgImportOptions.scale||1;return {x:(p.x*m.a+p.y*m.c+m.e)*s,y:(p.x*m.b+p.y*m.d+m.f)*s}}
function svgObjDefaults(el,mat){const st=parseSvgStyle(el),stroke=svgColorValue(st.stroke,resolveColor(state.color)),fill=svgColorValue(st.fill,null);return {color:stroke||state.color,lw:Math.max(.1,st.lw*(svgImportOptions.scale||1)),linetype:state.linetype||'BYLAYER',layer:ensureSvgLayer(),source:'svg',fillColor:fill||undefined,fill:!!fill}}
function svgPoints(str,mat){const nums=(String(str||'').match(/-?\d*\.?\d+(?:e[-+]?\d+)?/ig)||[]).map(Number),pts=[];for(let i=0;i+1<nums.length;i+=2)pts.push(svgApplyMatrix({x:nums[i],y:nums[i+1]},mat));return pts}
function svgPathToPolylines(d,mat){const tokens=String(d||'').match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g)||[];let i=0,cmd='',cur={x:0,y:0},start=null,pts=[],out=[];const isCmd=t=>/^[a-zA-Z]$/.test(t);const num=()=>parseFloat(tokens[i++]);const flush=()=>{if(pts.length>1)out.push(pts.map(p=>svgApplyMatrix(p,mat)));pts=[]};while(i<tokens.length){if(isCmd(tokens[i]))cmd=tokens[i++];const rel=cmd===cmd.toLowerCase(),C=cmd.toUpperCase();if(C==='M'){flush();cur={x:num(),y:num()};if(rel&&start){cur.x+=start.x;cur.y+=start.y}start={...cur};pts=[{...cur}];cmd=rel?'l':'L'}else if(C==='L'){while(i<tokens.length&&!isCmd(tokens[i])){let p={x:num(),y:num()};if(rel){p.x+=cur.x;p.y+=cur.y}cur=p;pts.push({...cur})}}else if(C==='H'){while(i<tokens.length&&!isCmd(tokens[i])){let x=num();if(rel)x+=cur.x;cur={x,y:cur.y};pts.push({...cur})}}else if(C==='V'){while(i<tokens.length&&!isCmd(tokens[i])){let y=num();if(rel)y+=cur.y;cur={x:cur.x,y};pts.push({...cur})}}else if(C==='C'){while(i+5<tokens.length&&!isCmd(tokens[i])){i+=4;let p={x:num(),y:num()};if(rel){p.x+=cur.x;p.y+=cur.y}cur=p;pts.push({...cur})}}else if(C==='Q'){while(i+3<tokens.length&&!isCmd(tokens[i])){i+=2;let p={x:num(),y:num()};if(rel){p.x+=cur.x;p.y+=cur.y}cur=p;pts.push({...cur})}}else if(C==='Z'){if(start){pts.push({...start});flush();cur={...start}}}else{while(i<tokens.length&&!isCmd(tokens[i]))i++}}flush();return out}
function svgElementToObjects(el,mat,out){if(el.nodeType!==1)return;const tag=el.tagName.toLowerCase();const local=svgMatrixMultiply(mat,svgParseTransform(el.getAttribute('transform'))),defs=svgObjDefaults(el,local);const add=o=>{out.push(applyDefaults({...defs,...o}))};
  if(tag==='line'){add({type:'line',a:svgApplyMatrix({x:parseSvgNum(el.getAttribute('x1')),y:parseSvgNum(el.getAttribute('y1'))},local),b:svgApplyMatrix({x:parseSvgNum(el.getAttribute('x2')),y:parseSvgNum(el.getAttribute('y2'))},local)})}
  else if(tag==='rect'){const x=parseSvgNum(el.getAttribute('x')),y=parseSvgNum(el.getAttribute('y')),w=parseSvgNum(el.getAttribute('width')),h=parseSvgNum(el.getAttribute('height'));add({type:'rect',a:svgApplyMatrix({x,y},local),b:svgApplyMatrix({x:x+w,y:y+h},local)})}
  else if(tag==='circle'){const c=svgApplyMatrix({x:parseSvgNum(el.getAttribute('cx')),y:parseSvgNum(el.getAttribute('cy'))},local),r=parseSvgNum(el.getAttribute('r'))*(svgImportOptions.scale||1);add({type:'circle',c,r:Math.max(.1,r)})}
  else if(tag==='ellipse'){const c=svgApplyMatrix({x:parseSvgNum(el.getAttribute('cx')),y:parseSvgNum(el.getAttribute('cy'))},local),rx=parseSvgNum(el.getAttribute('rx'))*(svgImportOptions.scale||1),ry=parseSvgNum(el.getAttribute('ry'))*(svgImportOptions.scale||1);add({type:'ellipse',c,rx,ry})}
  else if(tag==='polyline'||tag==='polygon'){const pts=svgPoints(el.getAttribute('points'),local);if(pts.length>1){if(tag==='polygon'&&dist(pts[0],pts[pts.length-1])>1e-6)pts.push(cloneObj(pts[0]));add({type:tag==='polygon'?'polygon':'pline',pts,closed:tag==='polygon'})}}
  else if(tag==='path'){const arr=svgPathToPolylines(el.getAttribute('d'),local);arr.forEach(pts=>{if(pts.length>1)add({type:'pline',pts,closed:dist(pts[0],pts[pts.length-1])<1e-6})})}
  else if(tag==='text'){const p=svgApplyMatrix({x:parseSvgNum(el.getAttribute('x')),y:parseSvgNum(el.getAttribute('y'))},local);const size=parseSvgNum(el.getAttribute('font-size'),state.textSize||22)*(svgImportOptions.scale||1);add({type:'text',p,text:el.textContent||'SVG TEXT',size,font:el.getAttribute('font-family')||state.textFont||'Arial',align:'left'})}
  if(['svg','g','defs','symbol','a'].includes(tag)||el.children.length){[...el.children].forEach(ch=>{if(ch.tagName&&ch.tagName.toLowerCase()!=='defs')svgElementToObjects(ch,local,out)})}
}
function importSvgText(txt,name='import.svg'){
  try{const doc=new DOMParser().parseFromString(txt,'image/svg+xml');const root=doc.documentElement;if(!root||root.tagName.toLowerCase()==='parsererror'){log('SVGIMPORT: parse error');return}ensureSvgLayer();const out=[];svgElementToObjects(root,{a:1,b:0,c:0,d:1,e:0,f:0},out);const arr=activeEditObjects();const start=arr.length;out.forEach(o=>arr.push(o));selected.clear();for(let i=start;i<arr.length;i++)selected.add(i);if(svgImportOptions.cleanup)svgVectorCleanup(false);lastSvgImportReport={count:out.length,name,warnings:[],types:{}};out.forEach(o=>lastSvgImportReport.types[o.type]=(lastSvgImportReport.types[o.type]||0)+1);draw();log(`SVGIMPORT: ${out.length} vector object(s) imported from ${name} into ${isLayoutObjectEditing()?'Layout':'Model'} Space`)}catch(err){log('SVGIMPORT: '+err.message)}
}
svgFile?.addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];if(!f)return;const r=new FileReader();r.onload=ev=>importSvgText(String(ev.target.result||''),f.name);r.readAsText(f)});
function handleSvgOptions(args=[],rest=''){const a=String(args[0]||'INFO').toUpperCase(),b=args[1];if(['INFO','?'].includes(a)){vectorImportPanel();return}if(['SCALE'].includes(a)){const n=parseFloat(b);if(!Number.isFinite(n)||n<=0){log(`SVGOPTIONS SCALE ${svgImportOptions.scale}`);return}svgImportOptions.scale=n;log('SVGOPTIONS SCALE '+n);return}if(['LAYER'].includes(a)){svgImportOptions.layer=String(b||'SVG').toUpperCase();ensureSvgLayer();log('SVGOPTIONS LAYER '+svgImportOptions.layer);return}if(['CLEANUP','CLEAN'].includes(a)){svgImportOptions.cleanup=boolFromArg(b,!svgImportOptions.cleanup);log('SVGOPTIONS CLEANUP '+(svgImportOptions.cleanup?'ON':'OFF'));return}if(['FIT','FITPAPER'].includes(a)){svgImportOptions.fitPaper=boolFromArg(b,!svgImportOptions.fitPaper);log('SVGOPTIONS FITPAPER '+(svgImportOptions.fitPaper?'ON':'OFF'));return}log('SVGOPTIONS: SCALE / LAYER / CLEANUP / FITPAPER')}
function svgImportQaStatus(){const arr=activeEditObjects(),svg=arr.filter(o=>o&&o.source==='svg'),types={};svg.forEach(o=>types[o.type]=(types[o.type]||0)+1);const detail=Object.keys(types).map(k=>`${k}:${types[k]}`).join(' | ')||'none';log(`VECTORQA V0.98: svg objects ${svg.length}/${arr.length}, last ${lastSvgImportReport.name||'none'} ${lastSvgImportReport.count||0}, scale ${svgImportOptions.scale}, layer ${svgImportOptions.layer}, ${detail}`)}
function svgVectorCleanup(redraw=true){const arr=activeEditObjects();let removed=0,cleaned=0;for(let i=arr.length-1;i>=0;i--){const o=arr[i];if(!o)continue;if(o.type==='line'&&dist(o.a,o.b)<=geometryTolerance){arr.splice(i,1);removed++;continue}if((o.type==='pline'||o.type==='polygon')&&o.pts){const before=o.pts.length;o.pts=cleanPolylinePoints(o.pts,!!o.closed||dist(o.pts[0],o.pts[o.pts.length-1])<geometryTolerance,geometryTolerance);if(o.pts.length<2){arr.splice(i,1);removed++;continue}if(o.pts.length!==before)cleaned++}}if(redraw!==false){draw();log(`SVGCLEAN: removed ${removed}, simplified ${cleaned} vector object(s)`)}}
function vectorImportPanel(){showHelpPanel('iCAD V0.98 SVG Import / Vector Cleanup',[
  {heading:'Boundary',lines:['This is CAD vector import / cleanup, not Illustrator Pathfinder, Brush, Appearance, or Pen Tool.','SVG paths are converted conservatively into CAD linework / polylines for poster and layout use.']},
  {heading:'Import',lines:['`SVGIMPORT` / `SVGIN` choose an SVG file.','`SVGPASTE` import SVG text from clipboard.','Import target follows current edit space: Model Space or Layout Paper Space.']},
  {heading:'Options',lines:['`SVGOPTIONS SCALE 0.5` set import scale.','`SVGOPTIONS LAYER SVG` set import layer.','`SVGOPTIONS CLEANUP ON / OFF` toggle auto cleanup.','`SVGQA` / `VECTORQA` show import report.']},
  {heading:'Cleanup / Fit',lines:['`SVGCLEAN` removes zero-length linework and simplifies imported polylines.','`SVGFIT` fits selected imported vectors to current Layout safe area.','`GEOMQA` and `PREFLIGHT` remain the final CAD checks.']}
]);log('VECTORMAN: SVG Import / Vector Cleanup panel opened')}
function fitSelectedToPaperSafe(){if(currentSpace!=='LAYOUT'||viewportEdit){log('SVGFIT: switch to Layout / Paper Space first');return}const arr=currentLayoutObjects(),idx=[...selected].filter(i=>arr[i]);if(!idx.length){log('SVGFIT: select imported layout objects first');return}const boxes=idx.map(i=>bbox(arr[i]));const b=boxes.reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)}));const d=paperDims(),m=Math.max(0,paper.margin||0),tw=Math.max(1,d.w-m*2),th=Math.max(1,d.h-m*2),bw=Math.max(1,b.maxx-b.minx),bh=Math.max(1,b.maxy-b.miny),s=Math.min(tw/bw,th/bh),target={x:m+tw/2,y:m+th/2},center={x:(b.minx+b.maxx)/2,y:(b.miny+b.maxy)/2};idx.forEach(i=>{arr[i]=scaleObj(arr[i],center,s);moveObj(arr[i],target.x-center.x,target.y-center.y)});draw();log(`SVGFIT: ${idx.length} object(s) fitted to paper safe area`)}





function grammarSelect(name='',quiet=false){
  grammarSystemSync();
  const key=grammarKeyFromText(name||grammarDatabaseSystem.active||posterGrammarDatabase.current||'POSTERLAD');
  const keys=grammarSystemKeys();
  if(!name||key==='LIST'||key==='INFO'||key==='?'){
    const rows=keys.map(k=>{const d=grammarDatabaseSystem.databases[k]||{};return `${k}: ${d.label||k} · ${(d.palettes||[]).length} palettes · ${(d.compositions||[]).length} presets · ${(d.motifs||[]).length} motifs`});
    showHelpPanel('iCAD V0.98 Grammar Database List',[{heading:'Available Style Grammars',lines:rows.length?rows:['No grammar databases loaded.']},{heading:'Use',lines:['`GRAMMAR POSTERLAD` selects the current grammar.','`IMPORTGRAMMARDB` pastes a strict JSON style template from the Style Grammar Template Builder.','`EXPORTGRAMMARDB` exports all loaded grammars.']}]);
    log('GRAMMAR LIST: '+(keys.join(' / ')||'none'));return false;
  }
  if(!grammarDatabaseSystem.databases[key]){log(`GRAMMAR: ${key} not found. Use GRAMMAR LIST`);return false}
  posterGrammarDatabase.current=key;grammarDatabaseSystem.active=key;
  const db=posterDbCurrent(),q=db.quickStart||{};
  posterGrammar.style=q.style||key;
  if(!posterGrammar.styles[posterGrammar.style])posterGrammar.styles[posterGrammar.style]={density:db.compositions?.[0]?.density||.44,rhythm:'database',caption:db.label||key};
  if(q.palette)posterDbSelectPalette(q.palette,true); else if(db.palettes?.[0]?.name)posterDbSelectPalette(db.palettes[0].name,true);
  if(q.composition)posterDbSelectComposition(q.composition,true); else if(db.compositions?.[0]?.name)posterDbSelectComposition(db.compositions[0].name,true);
  if(q.motif)posterDbSelectMotif(q.motif,true); else if(db.motifs?.[0])posterDbSelectMotif(db.motifs[0].name||db.motifs[0],true);
  if(!quiet)log(`GRAMMAR ${key}: active · palette ${posterGrammar.palette} · composition ${posterGrammar.databaseComposition||posterGrammar.composition}`);
  return true;
}
function grammarHubPanel(){
  grammarSystemSync();
  const rows=grammarSystemKeys().map(k=>{const d=grammarDatabaseSystem.databases[k]||{};return `${k}: ${d.label||k} · palettes ${(d.palettes||[]).length}, compositions ${(d.compositions||[]).length}, motifs ${(d.motifs||[]).length}`});
  const db=posterDbCurrent();
  showHelpPanel('iCAD V0.98 Grammar Database System',[{heading:'Purpose',lines:['This is the multi-style grammar layer above PosterLad. PosterLad remains the first loaded database, but future Bauhaus / Swiss Poster / Japanese Minimal JSON can be imported without redesigning the iCAD UI.']},{heading:'Active Grammar',lines:[`Active: ${posterGrammarDatabase.current}`,`Label: ${db.label||posterGrammarDatabase.current}`,`Palette: ${posterGrammar.palette}`,`Composition: ${posterGrammar.databaseComposition||posterGrammar.composition}`,`Motif: ${posterGrammar.databaseMotif||posterGrammar.motif}`]},{heading:'Loaded Grammars',lines:rows.length?rows:['No grammar database loaded.']},{heading:'Commands',lines:['`GDB` / `GRAMMARDB` opens this panel.','`GRAMMAR LIST` shows loaded style grammars.','`GRAMMAR POSTERLAD` selects a grammar.','`IMPORTGRAMMARDB` imports a strict iCAD Import JSON from the template-builder window.','`EXPORTGRAMMARDB` exports the full grammar database system.','PosterLad commands remain available: `PLAD`, `POSTERDB`, `PLADCOMPOSITION`, `MAKEPOSTER`.']}]);
  log('GDB V0.98: Grammar Database System panel opened');
}
function grammarDbQaPanel(){
  grammarSystemSync();
  const keys=grammarSystemKeys();
  const issues=[];
  if(!keys.length)issues.push('no grammar databases');
  if(!posterGrammarDatabase.current)issues.push('no active grammar');
  const rows=keys.map(k=>{const d=grammarDatabaseSystem.databases[k]||{};const ok=(d.palettes||[]).length&&(d.compositions||[]).length&&(d.motifs||[]).length;return `${ok?'OK':'CHECK'} ${k}: palettes ${(d.palettes||[]).length}, composition presets ${(d.compositions||[]).length}, motifs ${(d.motifs||[]).length}, qa ${d.qaMetrics?Object.keys(d.qaMetrics).length:0}`});
  showHelpPanel('iCAD V0.98 Grammar Database QA',[{heading:'System Status',lines:[`Active: ${posterGrammarDatabase.current}`,`Loaded grammars: ${keys.length}`,`Status: ${issues.length?issues.join('; '):'ready'}`]},{heading:'Database Checks',lines:rows},{heading:'Next',lines:['Use `IMPORTGRAMMARDB` when the style-template window finishes a new JSON appendix.','Use `GRAMMAR style_id` to switch style, then use `MAKEPOSTER` / `PLADBOARD 12`.']}]);
  log(`GRAMMARQA V0.98: ${issues.length?issues.join('; '):'ready'} · ${keys.length} grammar(s)`);
}
function exportGrammarDatabaseSystem(){
  grammarSystemSync();
  const payload={app:'iCAD',version:'V0.98',type:'grammar-database-system',exportedAt:new Date().toISOString(),active:posterGrammarDatabase.current,grammarDatabaseSystem:safeCloneForSave(grammarDatabaseSystem),posterGrammarDatabase:safeCloneForSave(posterGrammarDatabase),currentGrammar:{style:posterGrammar.style,palette:posterGrammar.palette,composition:posterGrammar.composition,databaseComposition:posterGrammar.databaseComposition,motif:posterGrammar.motif,databaseMotif:posterGrammar.databaseMotif}};
  downloadText('iCAD_Grammar_Database_System_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.json',JSON.stringify(payload,null,2),'application/json');
  log('EXPORTGRAMMARDB V0.98: grammar database system JSON exported');
}
function promptGrammarDbImport(){
  const txt=prompt('Paste strict iCAD Style Grammar Import JSON',JSON.stringify(POSTERLAD_IMPORT_JSON_V01,null,2));
  if(!txt){log('IMPORTGRAMMARDB: cancelled');return}
  try{const data=JSON.parse(txt);if(importStyleGrammarDatabaseObject(data))log(`IMPORTGRAMMARDB V0.98: loaded ${posterGrammarDatabase.current}; ${posterDbCountsLine()}`)}catch(err){log('IMPORTGRAMMARDB: '+err.message)}
}

function grammarCommand(args=[],rest=''){
  grammarSystemSync();
  const sub=String(args[0]||'LIST').trim().toUpperCase();
  if(!sub||['LIST','LS','?'].includes(sub)){grammarSelect('LIST');return}
  if(['ACTIVE','CURRENT','INFO','STATUS'].includes(sub)){grammarInfoPanel(args[1]||posterGrammarDatabase.current);return}
  if(['REMOVE','DELETE','PURGE'].includes(sub)){grammarRemove(args[1]);return}
  if(['CLONE','SMOKECLONE','TESTCLONE'].includes(sub)){grammarSmokeClone(args[1]||posterGrammarDatabase.current,args[2]||'SMOKE_TEST_STYLE',false);return}
  grammarSelect(rest||args.join(' '));
}
function grammarDbStatsForKey(key){
  grammarSystemSync();
  const k=grammarKeyFromText(key||posterGrammarDatabase.current);
  const d=grammarDatabaseSystem.databases[k]||{};
  const palettes=d.palettes||[],comps=d.compositions||[],motifs=d.motifs||[],q=d.quickStart||{};
  const paletteNames=new Set(palettes.map(p=>String(p.name||'').toUpperCase()));
  const compNames=new Set(comps.map(c=>String(c.name||'').toUpperCase()));
  const motifNames=new Set(motifs.map(m=>String((typeof m==='string'?m:m.name)||'').toUpperCase()));
  const issues=[]; const warnings=[];
  if(!palettes.length)issues.push('no palette presets');
  if(!comps.length)issues.push('no composition presets');
  if(!motifs.length)warnings.push('no motif presets');
  if(q.palette&&!paletteNames.has(String(q.palette).toUpperCase()))warnings.push(`quickStart palette missing: ${q.palette}`);
  if(q.composition&&!compNames.has(String(q.composition).toUpperCase()))warnings.push(`quickStart composition missing: ${q.composition}`);
  if(q.motif&&!motifNames.has(String(q.motif).toUpperCase()))warnings.push(`quickStart motif missing: ${q.motif}`);
  comps.slice(0,40).forEach(c=>{if(c.palette&&!paletteNames.has(String(c.palette).toUpperCase()))warnings.push(`${c.name||c.composition}: palette not found ${c.palette}`)});
  return {key:k,db:d,palettes,comps,motifs,quickStart:q,issues,warnings,ready:!issues.length};
}
function grammarInfoPanel(name=''){
  grammarSystemSync();
  const key=grammarKeyFromText(name||posterGrammarDatabase.current);
  const s=grammarDbStatsForKey(key);
  if(!s.db||!grammarDatabaseSystem.databases[key]){log(`GRAMMARINFO: ${key} not found`);return}
  const q=s.quickStart||{};
  showHelpPanel('iCAD V0.98 Active Grammar Info',[
    {heading:'Active / Requested Grammar',lines:[`Key: ${key}`,`Active: ${posterGrammarDatabase.current}`,`Label: ${s.db.label||key}`,`Description: ${s.db.description||'no description'}`]},
    {heading:'Counts',lines:[`Palettes: ${s.palettes.length}`,`Composition presets: ${s.comps.length}`,`Motifs: ${s.motifs.length}`,`Generation rules: ${(s.db.generationRules||[]).length}`,`QA metrics: ${s.db.qaMetrics?Object.keys(s.db.qaMetrics).length:0}`]},
    {heading:'Quick Start',lines:[`Style: ${q.style||key}`,`Palette: ${q.palette||'none'}`,`Composition: ${q.composition||'none'}`,`Motif: ${q.motif||'none'}`]},
    {heading:'Smoke Status',lines:[`Ready for MAKEPOSTER: ${s.ready?'YES':'CHECK'}`,`Issues: ${s.issues.length?s.issues.join(' / '):'none'}`,`Warnings: ${s.warnings.length?s.warnings.slice(0,8).join(' / '):'none'}`]},
    {heading:'Commands',lines:['`GRAMMAR LIST` shows all loaded grammars.','`GRAMMAR style_id` selects a grammar.','`GRAMMARSMOKE` runs import/switch/generate readiness checks.','`GRAMMARSMOKE CLONE` creates a non-art smoke-test clone for multi-style switching.','`EXPORTACTIVEGRAMMAR` exports only the active grammar.']}
  ]);
  log(`GRAMMARINFO V0.98: ${key} · ${s.ready?'ready':'check'} · ${s.palettes.length}/${s.comps.length}/${s.motifs.length}`);
}
function grammarSmokeReport(){
  grammarSystemSync();
  const keys=grammarSystemKeys();
  const rows=[]; const issues=[]; const warnings=[];
  keys.forEach(k=>{const s=grammarDbStatsForKey(k);rows.push(`${s.ready?'OK':'CHECK'} ${k}: palettes ${s.palettes.length}, compositions ${s.comps.length}, motifs ${s.motifs.length}${s.warnings.length?' · warn '+s.warnings.length:''}`);s.issues.forEach(x=>issues.push(`${k}: ${x}`));s.warnings.forEach(x=>warnings.push(`${k}: ${x}`));});
  const active=posterGrammarDatabase.current||grammarDatabaseSystem.active||'none';
  if(!keys.includes(active))issues.push(`active grammar not in registry: ${active}`);
  return {keys,rows,issues,warnings,active,checkedAt:new Date().toISOString()};
}
function grammarSmokePanel(){
  const r=grammarSmokeReport();
  showHelpPanel('iCAD V0.98 Grammar Import Smoke Test',[
    {heading:'Purpose',lines:['V0.98 verifies the full multi-style pipeline without changing the stable V0.91/V0.92 side toolbar UI.','Smoke path: strict JSON import → registry → active grammar switch → palette/composition/motif resolution → MAKEPOSTER / PLADBOARD readiness.']},
    {heading:'Registry',lines:[`Active: ${r.active}`,`Loaded grammars: ${r.keys.length}`,`Checked: ${r.checkedAt}`]},
    {heading:'Per-Grammar Checks',lines:r.rows.length?r.rows:['No grammar databases loaded.']},
    {heading:'Issues / Warnings',lines:[`Issues: ${r.issues.length?r.issues.join(' / '):'none'}`,`Warnings: ${r.warnings.length?r.warnings.slice(0,10).join(' / '):'none'}`]},
    {heading:'Smoke Commands',lines:['`IMPORTGRAMMARDB` paste a strict Style Grammar JSON.','`GRAMMAR LIST` confirm the new style appears.','`GRAMMAR style_id` switch active grammar.','`GRAMMAR ACTIVE` inspect current grammar.','`MAKEPOSTER` generate from active grammar.','`PLADBOARD 12` create variant board.','`GRAMMARSMOKE CLONE` creates `SMOKE_TEST_STYLE` from the active grammar only for registry/switch testing.']}
  ]);
  log(`GRAMMARSMOKE V0.98: ${r.issues.length?'check':'pass'} · ${r.keys.length} grammar(s)`);
}
function grammarSmokeCommand(args=[],rest=''){
  const sub=String(args[0]||'').toUpperCase();
  if(['CLONE','SMOKECLONE','TESTCLONE'].includes(sub)){grammarSmokeClone(args[1]||posterGrammarDatabase.current,args[2]||'SMOKE_TEST_STYLE',false);return}
  if(['INFO','ACTIVE'].includes(sub)){grammarInfoPanel(args[1]||posterGrammarDatabase.current);return}
  grammarSmokePanel();
}
function grammarSmokeClone(sourceKey='',targetKey='SMOKE_TEST_STYLE',quiet=false){
  grammarSystemSync();
  const srcKey=grammarKeyFromText(sourceKey||posterGrammarDatabase.current||'POSTERLAD');
  const dstKey=grammarKeyFromText(targetKey||'SMOKE_TEST_STYLE');
  const srcDb=grammarDatabaseSystem.databases[srcKey]||posterDbCurrent();
  if(!srcDb){log(`GRAMMARSMOKE CLONE: source ${srcKey} not found`);return false}
  const clone=safeCloneForSave(srcDb);
  const prefix=dstKey+'_';
  const palMap={};
  clone.label=`${clone.label||srcKey} · Smoke Test Clone`;
  clone.description='V0.98 non-art smoke-test clone for validating multi-style registry, switching, export, and generation pipeline. It is not a real style grammar.';
  clone.metadata={...(clone.metadata||{}),smoke_test_clone:true,source_key:srcKey,target_key:dstKey,createdAt:new Date().toISOString()};
  clone.palettes=(clone.palettes||[]).map((p,i)=>{const oldName=p.name||`PALETTE_${i+1}`;const newName=prefix+grammarKeyFromText(oldName);palMap[String(oldName).toUpperCase()]=newName;return {...p,name:newName,label:(p.label||oldName)+' · smoke'};});
  clone.compositions=(clone.compositions||[]).map((c,i)=>{const oldName=c.name||`COMPOSITION_${i+1}`;return {...c,name:prefix+grammarKeyFromText(oldName),palette:palMap[String(c.palette||'').toUpperCase()]||clone.palettes?.[0]?.name||c.palette};});
  clone.motifs=(clone.motifs||[]).map((m,i)=>{if(typeof m==='string')return prefix+grammarKeyFromText(m);const oldName=m.name||`MOTIF_${i+1}`;return {...m,name:prefix+grammarKeyFromText(oldName),generatorName:m.generatorName||oldName};});
  clone.quickStart={...(clone.quickStart||{}),style:dstKey,palette:clone.palettes?.[0]?.name||'',composition:clone.compositions?.[0]?.name||'',motif:(typeof clone.motifs?.[0]==='string'?clone.motifs[0]:clone.motifs?.[0]?.name)||''};
  posterGrammarDatabase.artists=posterGrammarDatabase.artists||{};
  posterGrammarDatabase.artists[dstKey]=clone;
  posterGrammarDatabase.current=dstKey;
  grammarDatabaseSystem.lastImport={key:dstKey,importedAt:new Date().toISOString(),source:`V0.98 smoke clone from ${srcKey}`};
  grammarSystemSync();syncPosterDatabaseToGrammar();grammarSelect(dstKey,true);
  if(!quiet)log(`GRAMMARSMOKE CLONE V0.98: ${srcKey} → ${dstKey}; now active`);
  return true;
}
function grammarRemove(name=''){
  grammarSystemSync();
  const key=grammarKeyFromText(name||'');
  if(!key){log('GRAMMAR REMOVE: specify style id');return false}
  if(key==='POSTERLAD'){log('GRAMMAR REMOVE: POSTERLAD is protected as the built-in base grammar');return false}
  if(!grammarDatabaseSystem.databases[key]){log(`GRAMMAR REMOVE: ${key} not found`);return false}
  delete posterGrammarDatabase.artists[key];
  if(posterGrammarDatabase.current===key)posterGrammarDatabase.current='POSTERLAD';
  grammarSystemSync();grammarSelect(posterGrammarDatabase.current,true);
  log(`GRAMMAR REMOVE V0.98: ${key} removed; active ${posterGrammarDatabase.current}`);
  return true;
}
function exportActiveGrammarDatabase(){
  grammarSystemSync();
  const key=posterGrammarDatabase.current||grammarDatabaseSystem.active||'POSTERLAD';
  const db=grammarDatabaseSystem.databases[key];
  if(!db){log('EXPORTACTIVEGRAMMAR: no active grammar database');return}
  const payload={app:'iCAD',version:'V0.98',type:'active-style-grammar-database',exportedAt:new Date().toISOString(),active:key,grammarDatabase:{current:key,artists:{[key]:safeCloneForSave(db)}},currentGrammar:{style:posterGrammar.style,palette:posterGrammar.palette,composition:posterGrammar.composition,databaseComposition:posterGrammar.databaseComposition,motif:posterGrammar.motif,databaseMotif:posterGrammar.databaseMotif},smokeReport:grammarSmokeReport()};
  downloadText('iCAD_Active_Grammar_'+key+'_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.json',JSON.stringify(payload,null,2),'application/json');
  log(`EXPORTACTIVEGRAMMAR V0.98: ${key} exported`);
}
function posterDbCurrent(){return posterGrammarDatabase.artists[posterGrammarDatabase.current]||posterGrammarDatabase.artists.POSTERLAD}
function posterDbPaletteKey(name){return String(name||'').trim().toUpperCase()}
function posterDbCompositionKey(name){return String(name||'').trim().toUpperCase()}
function posterDbMotifKey(name){return String(name||'').trim().toUpperCase()}
function syncPosterDatabaseToGrammar(){
  const db=posterDbCurrent();
  (db.palettes||[]).forEach(p=>{if(p&&p.name&&Array.isArray(p.colors))posterGrammar.palettes[p.name]=(p.generatorColors||p.colors).slice()});
  (db.compositions||[]).forEach(c=>{const key=c.composition||c.name;if(key&&!posterGrammar.compositions.includes(key))posterGrammar.compositions.push(key)});
  (db.motifs||[]).forEach(m=>{const key=typeof m==='string'?m:m.name;if(key&&!posterGrammar.motifs[key])posterGrammar.motifs[key]={label:(m.label||key)}});
}
function applyPosterLadQuickStart(args=[]){
  syncPosterDatabaseToGrammar();
  const db=posterDbCurrent(),q=db.quickStart||{};
  posterGrammar.style=q.style||'POSTERLAD';
  posterDbSelectPalette(q.palette||'POSTERLAD_BOLD',true);
  posterDbSelectComposition(q.composition||'POSTERLAD_CENTER_BOLD',true);
  posterDbSelectMotif(q.motif||'CIRCLE_STACK',true);
  if(Array.isArray(args)&&args.length){
    const key=argsToRest(args).toUpperCase();
    if(key)posterDbSelectComposition(key,true);
  }
  posterGrammar.target='LAYOUT';
  if(q.paper)paper.name=q.paper;if(q.orientation)setPaperOrientation(q.orientation);
  switchToLayoutSpace();ensureDefaultViewport();state.color=posterPalette()[0];state.fill=posterPalette()[1]||posterPalette()[0];updateTopbarProps();
  log(`PLAD V0.98: PosterLad ready · palette ${posterGrammar.palette} · composition ${posterGrammar.composition} · intensity ${posterDbControls().intensity}. Use PLADCONTROL / MAKEPOSTER / VARIATE / POSTERSET 12`);
}
function posterDatabasePanel(){
  syncPosterDatabaseToGrammar();
  const db=posterDbCurrent();
  const paletteLines=(db.palettes||[]).map(p=>`${p.name}: ${p.colors.join(' / ')} · bg ${Math.round((p.usage?.background||0)*100)}% · main ${Math.round((p.usage?.main||0)*100)}% · accent ${Math.round((p.usage?.accent||0)*100)}%`);
  const compLines=(db.compositions||[]).map(c=>`${c.name} → ${c.composition}: ${c.family}, whitespace ${Math.round((c.whitespace||0)*100)}%, density ${Math.round((c.density||0)*100)}%, ${c.motion}`);
  const motifLines=(db.motifs||[]).map(m=>typeof m==='string'?m:`${m.name}: ${m.label} · ${m.geometry.join('/')} · ${m.role}`);
  showHelpPanel('iCAD V0.98 PosterLad Grammar Database',[
    {heading:'Purpose',lines:['This is the visible database interface for PosterLad-like composition and palette generation. It is a replaceable JSON grammar, not a fixed hard-coded style.']},
    {heading:'Current',lines:[`Artist: ${posterGrammarDatabase.current}`,`Palette: ${posterGrammar.palette}`,`Composition: ${posterGrammar.composition}`,`Motif: ${posterGrammar.motif}`,`Intensity: ${posterDbControls().intensity}`,`Balance: ${posterDbControls().balance}`,`Database: ${posterGrammarDatabase.version}`]},
    {heading:'Fast Workflow',lines:['`PLAD` → `MAKEPOSTER` → `VARIATE` → `POSTERSET 12` → `CONTACTSHEET` → `RATEVARIANT 3 5`.']},
    {heading:'Palettes',lines:paletteLines},
    {heading:'Compositions',lines:compLines},
    {heading:'Motifs',lines:motifLines},
    {heading:'Database Commands',lines:['`PLADPALETTE LIST` / `PLADPALETTE BAUHAUS_CLEAN`','`PLADCOMPOSITION LIST` / `PLADCOMPOSITION POSTERLAD_MOSAIC_GRID`','`PLADMOTIF LIST` / `PLADMOTIF BARS`','`PLADCONTROL` opens generation controls.','`PLADRATIOQA` compares output with DB targets.','`EXPORTPOSTERDB` exports current grammar JSON.','`IMPORTPOSTERDB` lets you paste JSON from the PosterLad analysis window.']},
    {heading:'Deferred',lines:['Production / Release / Archive are still available as commands, but remain hidden from the main toolbar until composition, color and imaging become smooth.']}
  ]);
  log('POSTERDB V0.98: PosterLad database panel opened');
}
function posterDbSelectPalette(name='',quiet=false){
  const db=posterDbCurrent(),key=posterDbPaletteKey(name);
  if(!key||key==='LIST'||key==='INFO'||key==='?'){
    const rows=(db.palettes||[]).map(p=>`${p.name}: ${p.label||''} · ${p.colors.join(' / ')}`);
    showHelpPanel('iCAD V0.98 PosterLad Palettes',[{heading:'Palettes',lines:rows},{heading:'Use',lines:['`PLADPALETTE POSTERLAD_BOLD`','`PLADPALETTE BAUHAUS_CLEAN`']}]);
    log('PLADPALETTE: '+(db.palettes||[]).map(p=>p.name).join(' / '));return;
  }
  const p=(db.palettes||[]).find(x=>posterDbPaletteKey(x.name)===key)||null;
  if(!p){log('PLADPALETTE: not found. Use PLADPALETTE LIST');return}
  const genColors=(p.generatorColors||p.colors||[]).slice();posterGrammar.palettes[p.name]=genColors;posterGrammar.palette=p.name;state.color=genColors[0];state.fill=genColors[1]||genColors[0];updateTopbarProps();
  if(!quiet)log(`PLADPALETTE ${p.name}: ${genColors.join(' / ')}`);
}
function posterDbSelectComposition(name='',quiet=false){
  const db=posterDbCurrent(),key=posterDbCompositionKey(name);
  if(!key||key==='LIST'||key==='INFO'||key==='?'){
    const rows=(db.compositions||[]).map(c=>`${c.name} → ${c.composition}: ${c.family}; ${c.motion}`);
    showHelpPanel('iCAD V0.98 PosterLad Compositions',[{heading:'Compositions',lines:rows},{heading:'Use',lines:['`PLADCOMPOSITION POSTERLAD_CENTER_BOLD`','`PLADCOMPOSITION POSTERLAD_MOSAIC_GRID`']}]);
    log('PLADCOMPOSITION: '+(db.compositions||[]).map(c=>c.name).join(' / '));return;
  }
  const c=(db.compositions||[]).find(x=>posterDbCompositionKey(x.name)===key||posterDbCompositionKey(x.composition)===key||posterDbCompositionKey(x.sourceComposition)===key)||null;
  if(!c){log('PLADCOMPOSITION: not found. Use PLADCOMPOSITION LIST');return}
  if(c.palette)posterDbSelectPalette(c.palette,true);
  const comp=c.composition||c.name;if(!posterGrammar.compositions.includes(comp))posterGrammar.compositions.push(comp);posterGrammar.composition=comp;posterGrammar.databaseComposition=c.name;
  if(!quiet)log(`PLADCOMPOSITION ${c.name}: ${c.sourceComposition||c.family} → ${comp}, palette ${c.palette||posterGrammar.palette}`);
}
function posterDbSelectMotif(name='',quiet=false){
  const db=posterDbCurrent(),key=posterDbMotifKey(name);
  if(!key||key==='LIST'||key==='INFO'||key==='?'){
    const rows=(db.motifs||[]).map(m=>typeof m==='string'?m:`${m.name}: ${m.label} · ${m.geometry.join('/')} · ${m.role}`);
    showHelpPanel('iCAD V0.98 PosterLad Motifs',[{heading:'Motifs',lines:rows},{heading:'Use',lines:['`PLADMOTIF CIRCLE_STACK`','`PLADMOTIF BARS`']}]);
    log('PLADMOTIF: '+(db.motifs||[]).map(m=>typeof m==='string'?m:m.name).join(' / '));return;
  }
  const m=(db.motifs||[]).find(x=>posterDbMotifKey(typeof x==='string'?x:x.name)===key||posterDbMotifKey(x.generatorName)===key)||null;
  if(!m){log('PLADMOTIF: not found. Use PLADMOTIF LIST');return}
  const name2=typeof m==='string'?m:(m.generatorName||m.name);posterGrammar.motif=name2;posterGrammar.databaseMotif=typeof m==='string'?m:m.name;if(!posterGrammar.motifs[name2])posterGrammar.motifs[name2]={label:(m.label||name2)};
  if(!quiet)log(`PLADMOTIF ${typeof m==='string'?m:m.name} → ${name2}`);
}
function exportPosterGrammarDatabase(){
  const payload={app:'iCAD',version:'V0.98',exportedAt:new Date().toISOString(),posterGrammarDatabase:safeCloneForSave(posterGrammarDatabase),currentGrammar:{style:posterGrammar.style,palette:posterGrammar.palette,composition:posterGrammar.composition,motif:posterGrammar.motif},rawImport:posterGrammarDatabase.rawImport||null};
  downloadText('iCAD_PosterLad_Grammar_DB_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.json',JSON.stringify(payload,null,2),'application/json');
  log('EXPORTPOSTERDB V0.98: current PosterLad grammar database JSON exported');
}
function importPosterGrammarDatabaseObject(data){
  const incoming=data?.posterGrammarDatabase||data;
  const normalized=normalizePosterImportToDatabase(incoming);
  if(!normalized||!normalized.artists){log('IMPORTPOSTERDB: JSON must include Appendix A schema or posterGrammarDatabase.artists');return false}
  posterGrammarDatabase={...posterGrammarDatabase,...normalized,artists:{...posterGrammarDatabase.artists,...(normalized.artists||{})}};
  posterGrammarDatabase.current=normalized.current||posterGrammarDatabase.current||'POSTERLAD';
  grammarSystemSync();
  syncPosterDatabaseToGrammar();
  const db=posterDbCurrent();
  const q=db.quickStart||{};
  if(q.palette)posterDbSelectPalette(q.palette,true);
  if(q.composition)posterDbSelectComposition(q.composition,true);
  if(q.motif)posterDbSelectMotif(q.motif,true);
  return true;
}
function promptPosterDbImport(){
  const txt=prompt('Paste iCAD Import JSON or posterGrammarDatabase JSON',JSON.stringify(POSTERLAD_IMPORT_JSON_V01,null,2));
  if(!txt){log('IMPORTPOSTERDB: cancelled');return}
  try{
    const data=JSON.parse(txt);
    if(importPosterGrammarDatabaseObject(data))log(`IMPORTPOSTERDB V0.98: loaded ${posterGrammarDatabase.current}; ${posterDbCountsLine()}`);
  }catch(err){log('IMPORTPOSTERDB: '+err.message)}
}
function loadPosterLadImportV01(){
  if(importPosterGrammarDatabaseObject(POSTERLAD_IMPORT_JSON_V01))log(`PLADIMPORTV01: embedded Appendix A v0.1 loaded; ${posterDbCountsLine()}`);
}
function posterDbCountsLine(){
  const db=posterDbCurrent();
  return `${(db.compositionCategories||[]).length} categories / ${(db.unitCategories||[]).length} units / ${(db.palettes||[]).length} palettes / ${(db.compositions||[]).length} presets / ${(db.motifs||[]).length} motifs`;
}
function posterDbImportQaPanel(){
  const db=posterDbCurrent(),raw=posterGrammarDatabase.rawImport||{};
  const issues=[];
  if((db.palettes||[]).length<1)issues.push('no palettes');
  if((db.compositions||[]).length<1)issues.push('no composition presets');
  if((db.motifs||[]).length<1)issues.push('no motifs');
  if(!(db.qaMetrics&&Object.keys(db.qaMetrics).length))issues.push('no qa metrics');
  const lines=[`Database: ${posterGrammarDatabase.version}`,`Source: ${posterGrammarDatabase.source}`,`Current artist: ${posterGrammarDatabase.current}`,`Counts: ${posterDbCountsLine()}`,`Raw schema keys: ${Object.keys(raw).join(', ')||'internal only'}`,`Status: ${issues.length?issues.join('; '):'ready for iCAD MAKEPOSTER / PLADBOARD'}`];
  showHelpPanel('iCAD V0.98 PosterLad Import JSON QA',[{heading:'Import Status',lines},{heading:'Mapped Palettes',lines:(db.palettes||[]).map(p=>`${p.name}: generator ${p.colors.join(' / ')}; source ${(p.sourceColors||[]).join(' / ')}`)},{heading:'Mapped Composition Presets',lines:(db.compositions||[]).map(c=>`${c.name}: ${c.sourceComposition||c.family} → ${c.composition}, palette ${c.palette||'current'}, density ${Math.round((c.density||0)*100)}%`)},{heading:'Commands',lines:['`PLADIMPORTV01` reloads embedded Appendix A v0.1.','`IMPORTPOSTERDB` accepts strict JSON from the style-template window.','`EXPORTPOSTERDB` exports current normalized iCAD grammar DB.','`PLAD` applies quick start after import.']}]);
  log(`PLADDBQA V0.98: ${issues.length?issues.join('; '):'ready'} · ${posterDbCountsLine()}`);
}

function posterDbPaletteMeta(name=''){
  const db=posterDbCurrent(),key=posterDbPaletteKey(name||posterGrammar.palette);
  return (db.palettes||[]).find(p=>posterDbPaletteKey(p.name)===key)||null;
}
function posterDbCompositionMeta(name=''){
  const db=posterDbCurrent();
  const key=posterDbCompositionKey(name||posterGrammar.databaseComposition||posterGrammar.composition);
  return (db.compositions||[]).find(c=>posterDbCompositionKey(c.name)===key||posterDbCompositionKey(c.composition)===key)||null;
}
function posterDbMotifMeta(name=''){
  const db=posterDbCurrent(),key=posterDbMotifKey(name||posterGrammar.motif);
  return (db.motifs||[]).find(m=>posterDbMotifKey(typeof m==='string'?m:m.name)===key||posterDbMotifKey(m.generatorName)===key)||null;
}
function posterDbCompositionCycleNames(){
  const db=posterDbCurrent(),rows=(db.compositions||[]).map(c=>c.name||c.composition).filter(Boolean);
  return rows.length?rows:posterGrammar.compositions.slice();
}
function posterDbPresetInfo(comp=''){
  const preferred=posterGrammar.databaseComposition||comp||posterGrammar.composition;
  return {palette:posterDbPaletteMeta(),composition:posterDbCompositionMeta(preferred),motif:posterDbMotifMeta()};
}
function posterDbUsageLines(){
  const p=posterDbPaletteMeta(),c=posterDbCompositionMeta(),m=posterDbMotifMeta(),rules=c?.rules||{};
  return [
    `Palette: ${p?.name||posterGrammar.palette} · ${p?.label||'current'} · ${(p?.colors||posterPalette()).join(' / ')}`,
    `Composition preset: ${c?.name||posterGrammar.databaseComposition||posterGrammar.composition} → ${c?.composition||posterGrammar.composition}`,
    `Density target: ${Math.round((c?.density||0)*100)||'n/a'}% · whitespace target: ${Math.round((c?.whitespace||0)*100)||'n/a'}%`,
    `Accent count: ${Array.isArray(rules.accentCount)?rules.accentCount.join('–'):'default'} · safe margin: ${Math.round((rules.safeMargin||0)*100)||'default'}%`,
    `Motif: ${(typeof m==='string'?m:m?.name)||posterGrammar.motif} · ${(typeof m==='string'?'':m?.role)||'current CAD motif'}`
  ];
}
function posterDbGenerationQaPanel(){
  const lines=posterDbUsageLines();
  const s=posterStats();
  showHelpPanel('iCAD V0.98 PosterLad DB-Driven Generator QA',[
    {heading:'Current DB Inputs',lines},
    {heading:'Generated Poster Stats',lines:[`Objects: ${s.count}`,`Density estimate: ${(s.density*100).toFixed(1)}%`,`Optical center: ${s.cx.toFixed(1)}, ${s.cy.toFixed(1)}`,`Palette key: ${posterGrammar.palette}`,`Composition key: ${posterGrammar.composition}`,`Motif key: ${posterGrammar.motif}`]},
    {heading:'Main Route',lines:['`PLAD` selects the PosterLad starter database.','`PLADPALETTE name` selects color system.','`PLADCOMPOSITION name` selects composition preset and its rules.','`PLADMOTIF name` selects the motif layer.','`MAKEPOSTER` now adds a DB-driven motif/accent layer based on the selected preset.']}
  ]);
  log('PLADGENQA V0.98: DB-driven generator inputs displayed');
}

function posterDbControls(){
  const db=posterDbCurrent();
  const defaults={intensity:'BALANCED',balance:'CENTER_OFFSET',densityBias:1,accentMultiplier:1,motifScale:1,safeMarginOverride:null,caption:true};
  db.controls={...defaults,...(db.controls||{})};
  return db.controls;
}
function posterDbSetIntensity(name='',quiet=false){
  const key=String(name||'').trim().toUpperCase();
  const presets={
    QUIET:{intensity:'QUIET',densityBias:.82,accentMultiplier:.70,motifScale:.88},
    LIGHT:{intensity:'LIGHT',densityBias:.90,accentMultiplier:.82,motifScale:.92},
    BALANCED:{intensity:'BALANCED',densityBias:1,accentMultiplier:1,motifScale:1},
    BOLD:{intensity:'BOLD',densityBias:1.18,accentMultiplier:1.25,motifScale:1.10},
    DENSE:{intensity:'DENSE',densityBias:1.32,accentMultiplier:1.55,motifScale:1.16}
  };
  if(!key||key==='INFO'||key==='LIST'||key==='?'){
    showHelpPanel('iCAD V0.98 PosterLad Intensity',[{heading:'Intensity Presets',lines:['QUIET: more whitespace, fewer accents','LIGHT: slightly open','BALANCED: default','BOLD: stronger mass and more accents','DENSE: heavy experimental poster field']},{heading:'Use',lines:['`PLADINTENSITY QUIET`','`PLADINTENSITY BOLD`','Then run `MAKEPOSTER` or `VARIATE`.']}]);
    log('PLADINTENSITY: QUIET / LIGHT / BALANCED / BOLD / DENSE');return;
  }
  if(!presets[key]){log('PLADINTENSITY: use QUIET / LIGHT / BALANCED / BOLD / DENSE');return}
  Object.assign(posterDbControls(),presets[key]);
  if(!quiet)log(`PLADINTENSITY ${key}: density ${posterDbControls().densityBias}, accents ×${posterDbControls().accentMultiplier}`);
}
function posterDbSetBalance(name='',quiet=false){
  const key=String(name||'').trim().toUpperCase();
  const allowed=['CENTER','CENTER_OFFSET','LEFT','RIGHT','UP','DOWN','UPPER_LEFT','UPPER_RIGHT','LOWER_LEFT','LOWER_RIGHT'];
  if(!key||key==='INFO'||key==='LIST'||key==='?'){
    showHelpPanel('iCAD V0.98 PosterLad Balance',[{heading:'Balance Presets',lines:allowed},{heading:'Use',lines:['`PLADBALANCE LEFT`','`PLADBALANCE UPPER_RIGHT`','Then run `MAKEPOSTER` or `VARIATE`.']}]);
    log('PLADBALANCE: '+allowed.join(' / '));return;
  }
  if(!allowed.includes(key)){log('PLADBALANCE: '+allowed.join(' / '));return}
  posterDbControls().balance=key;
  if(!quiet)log(`PLADBALANCE ${key}`);
}
function posterDbSetCaption(v='',quiet=false){
  const key=String(v||'').trim().toUpperCase();
  if(!key||key==='INFO'||key==='?'){log(`PLADCAPTION: ${posterDbControls().caption?'ON':'OFF'}`);return}
  posterDbControls().caption=boolFromArg(key,posterDbControls().caption);
  if(!quiet)log(`PLADCAPTION ${posterDbControls().caption?'ON':'OFF'}`);
}
function posterDbControlPanel(rest=''){
  const parts=String(rest||'').trim().split(/\s+/).filter(Boolean);
  if(parts.length>=2){
    const k=parts[0].toUpperCase(),v=parts.slice(1).join(' ');
    if(k==='INTENSITY'){posterDbSetIntensity(v);return}
    if(k==='BALANCE'){posterDbSetBalance(v);return}
    if(k==='CAPTION'){posterDbSetCaption(v);return}
    const c=posterDbControls(),num=parseFloat(v);
    if(k==='DENSITY'&&Number.isFinite(num)){c.densityBias=Math.max(.45,Math.min(1.8,num));log(`PLADCONTROL DENSITY ${c.densityBias}`);return}
    if(k==='ACCENT'&&Number.isFinite(num)){c.accentMultiplier=Math.max(0,Math.min(3,num));log(`PLADCONTROL ACCENT ${c.accentMultiplier}`);return}
    if(k==='MOTIF'&&Number.isFinite(num)){c.motifScale=Math.max(.35,Math.min(2,num));log(`PLADCONTROL MOTIF ${c.motifScale}`);return}
    if(k==='SAFE'&&Number.isFinite(num)){c.safeMarginOverride=Math.max(0,Math.min(.25,num>1?num/100:num));log(`PLADCONTROL SAFE ${Math.round(c.safeMarginOverride*100)}%`);return}
  }
  const c=posterDbControls();
  showHelpPanel('iCAD V0.98 PosterLad Generation Controls',[{heading:'Current Controls',lines:[`Intensity: ${c.intensity}`,`Balance: ${c.balance}`,`Density bias: ${c.densityBias}`,`Accent multiplier: ${c.accentMultiplier}`,`Motif scale: ${c.motifScale}`,`Safe margin override: ${c.safeMarginOverride===null?'database rule':Math.round(c.safeMarginOverride*100)+'%'}`,`Caption: ${c.caption?'ON':'OFF'}`]},{heading:'Fast Commands',lines:['`PLADINTENSITY QUIET / LIGHT / BALANCED / BOLD / DENSE`','`PLADBALANCE LEFT / RIGHT / UPPER_RIGHT / CENTER_OFFSET`','`PLADCONTROL DENSITY 1.2`','`PLADCONTROL ACCENT 0.8`','`PLADCONTROL MOTIF 1.1`','`PLADCONTROL SAFE 12`','`PLADCAPTION OFF`']},{heading:'Workflow',lines:['Use these controls before `MAKEPOSTER`, `VARIATE`, or `POSTERSET 12`. They remain saved inside PosterLad Grammar Database JSON.']}]);
  log('PLADCONTROL V0.98: generation control panel opened');
}
function posterDbControlShift(ctrl,safe){
  const k=String(ctrl.balance||'CENTER_OFFSET').toUpperCase();
  const x=.065*safe.w,y=.050*safe.h;
  const map={CENTER:[0,0],CENTER_OFFSET:[x*.45,-y*.35],LEFT:[-x,0],RIGHT:[x,0],UP:[0,-y],DOWN:[0,y],UPPER_LEFT:[-x,-y],UPPER_RIGHT:[x,-y],LOWER_LEFT:[-x,y],LOWER_RIGHT:[x,y]};
  const v=map[k]||map.CENTER_OFFSET;return {dx:v[0],dy:v[1]};
}
function applyPosterDbControlsToObjects(objs,ctx){
  const ctrl=posterDbControls(),center={x:ctx.safe.x+ctx.safe.w/2,y:ctx.safe.y+ctx.safe.h/2};
  const scale=Math.max(.55,Math.min(1.55,Number(ctrl.densityBias||1)*Number(ctrl.motifScale||1)));
  const shift=posterDbControlShift(ctrl,ctx.safe);
  objs.forEach((o,idx)=>{
    if(!o||o.role==='background'||o.role==='caption'||o.role==='db-caption')return;
    if(idx>0&&Math.abs(scale-1)>.01){const so=scaleObj(o,center,scale);Object.assign(o,so)}
    if(shift.dx||shift.dy)moveObj(o,shift.dx,shift.dy);
  });
}
function posterDbRatioQaPanel(){
  const p=posterDbPaletteMeta(),c=posterDbCompositionMeta(),ctrl=posterDbControls(),s=posterStats();
  const targetDensity=c?.density||0,targetWhite=c?.whitespace||0;
  const densityDelta=targetDensity?((s.density-targetDensity)*100).toFixed(1):'n/a';
  const whiteActual=Math.max(0,1-s.density),whiteDelta=targetWhite?((whiteActual-targetWhite)*100).toFixed(1):'n/a';
  const colorLines=Object.entries(s.colors).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([col,area])=>`${col}: ${(area/Math.max(1,s.area)*100).toFixed(1)}%`);
  const use=p?.usage||{};
  showHelpPanel('iCAD V0.98 PosterLad Ratio QA',[{heading:'Density / Whitespace',lines:[`Actual density: ${(s.density*100).toFixed(1)}%`,`Target density: ${targetDensity?Math.round(targetDensity*100)+'%':'n/a'}`,`Density delta: ${densityDelta}%`,`Actual open area: ${(whiteActual*100).toFixed(1)}%`,`Target whitespace: ${targetWhite?Math.round(targetWhite*100)+'%':'n/a'}`,`Whitespace delta: ${whiteDelta}%`]},{heading:'Palette Ratio',lines:[`Palette preset: ${p?.name||posterGrammar.palette}`,`DB usage target: background ${Math.round((use.background||0)*100)}%, main ${Math.round((use.main||0)*100)}%, secondary ${Math.round((use.secondary||0)*100)}%, accent ${Math.round((use.accent||0)*100)}%, black ${Math.round((use.black||0)*100)}%`,...(colorLines.length?colorLines:['No poster colors yet. Run MAKEPOSTER first.'])]},{heading:'Controls',lines:[`Intensity: ${ctrl.intensity}`,`Balance: ${ctrl.balance}`,`Density bias: ${ctrl.densityBias}`,`Accent multiplier: ${ctrl.accentMultiplier}`,`Motif scale: ${ctrl.motifScale}`]}]);
  log(`PLADRATIOQA V0.98: density ${(s.density*100).toFixed(1)}%, target ${targetDensity?Math.round(targetDensity*100)+'%':'n/a'}`);
}


function posterDbBranchQaPanel(){
  const db=posterDbCurrent();
  const rows=(db.compositions||[]).map(c=>`${c.name}: ${c.sourceComposition||c.family} → ${c.composition}${['mosaic_grid','rhythm_bands','urban_structure'].includes(String(c.sourceComposition||c.family).toLowerCase())?' · V0.98 direct branch':' · mapped/fallback'}`);
  showHelpPanel('iCAD V0.98 PosterLad Composition Branch QA',[{heading:'Composition Branches',lines:rows},{heading:'Direct V0.98 Branches',lines:['`POSTERLAD_MOSAIC_GRID` uses cell grid units: circle, half-circle, quarter-circle, checker, triangle, arc-window.','`MONO_RHYTHM_ORANGE` uses band / wave / accent-dot rhythm branch.','`URBAN_RECT_STRUCTURE` uses rectangle, window, arc-window, stair and chamfer structural branch.']}]);
  log('PLADBRANCHQA V0.98: composition branch expansion ready');
}


function toolbarUsabilityQaPanel(){
  const rows=[
    `Version: V0.98 Toolbar Usability Correction / Browser-Safe Layout Pass`,
    `Width / Height: ${window.innerWidth} × ${window.innerHeight}`,
    `Compact mode setting: ${compactMode}`,
    `Actual class: ${app?.classList.contains('ultra-compact-tools')?'ULTRA':app?.classList.contains('compact-tools')?'COMPACT':'STANDARD'}`,
    `Top rows: title/menu/classic bar are clipped by overflow, not wrapped`,
    `Right rail: OSNAP + Draw Order remains priority; annotation tools are secondary`,
    `Delivery: package-only; do not show HTML preview in ChatGPT`
  ];
  showHelpPanel('iCAD V0.98.2 Toolbar Usability QA',[{heading:'Browser Layout Status',lines:rows},{heading:'Commands',lines:['`COMPACT ON` regular compact density.','`COMPACT ULTRA` narrow-screen density.','`COMPACT AUTO` follows browser size.','`TOOLBARFIT` / `UIREALQA` opens this panel.']}]);
  log('TOOLBARFIT V0.98.2: browser-safe toolbar layout checked');
}

function toolbarPolishQaPanel(){
  const side=document.querySelector('.side'),left=document.querySelector('.side.left'),right=document.querySelector('.side.right'),classic=document.querySelector('.classicbar'),main=document.querySelector('.main');
  const lines=[
    `Version: V1.10 Core CAD Completion Alpha`,
    `Mode: ${compactMode}`,
    `Title/Menu/Toolbar rows: ${getComputedStyle(app).gridTemplateRows}`,
    `Main rail widths: ${main?getComputedStyle(main).gridTemplateColumns:'n/a'}`,
    `Classicbar height: ${classic?getComputedStyle(classic).height:'n/a'}`,
    `Side rail grid: ${side?getComputedStyle(side).gridTemplateColumns:'n/a'}`,
    `Top toolbar target: 29px shell = 21px button + 3px top + 3px bottom + 2px borders`,
    `Vertical single-column target: 29px visual metric = 23px cell + 3px left + 3px right`,
    `Seam rule: classicbar bottom, left rail top, right rail top, and canvas top share one continuous edge`,
    `Left tools overflow: ${left?left.scrollHeight+' / '+left.clientHeight:'n/a'}`,
    `Right tools overflow: ${right?right.scrollHeight+' / '+right.clientHeight:'n/a'}`,
    'Rule: toolbar cell is square; horizontal toolbar height matches one vertical toolbar column metric; left and right double rails use equal columns and equal background shell.',
    'Titlebar and menubar keep their own AutoCAD-like heights; they are not forced to match toolbar height.'
  ];
  showHelpPanel('iCAD V0.99 Toolbar Corner / Seam QA',[{heading:'CAD Shell Metrics',lines},{heading:'Commands',lines:['`TOOLBARMETRICSQA` / `TOPTOOLBARQA` / `SHELLQA` opens this check panel.','`COMPACT AUTO / ON / ULTRA / OFF` changes density.','`OSNAPQA` checks OSNAP / OTRACK / POLAR state.','`PLAD` and `POSTERDB` remain the main PosterLad entry points.']}]);
  log('TOOLBARMETRICSQA V0.99: toolbar corner centering and top/side seam checked');
}

function posterDbBoard(count=12){
  applyPosterLadQuickStart([]);
  makePosterSet(Math.max(1,Math.min(48,parseInt(count)||12)));
  try{makeContactSheet(0)}catch(err){log('PLADBOARD: poster set created; CONTACTSHEET failed: '+err.message);return}
  log(`PLADBOARD V0.98: generated ${count||12} PosterLad variants and contact sheet`);
}

function pgFrame(x,y,w,h,color,id,opt={}){return posterObj({type:'rect',a:{x,y},b:{x:x+w,y:y+h},fill:false,color,lw:opt.lw??1.1,...opt},id)}
function pgArc(a,m,b,color,id,opt={}){return posterObj({type:'arc',a,m,b,color,lw:opt.lw??1.4,...opt},id)}
function posterDbAccentCount(rules={},rnd=Math.random){
  const r=Array.isArray(rules.accentCount)?rules.accentCount:[3,7];
  const min=Math.max(0,parseInt(r[0])||3),max=Math.max(min,parseInt(r[1])||7);
  return min+Math.floor(rnd()*(max-min+1));
}
function applyPosterDbGenerationLayer(objs,ctx){
  const dbComp=ctx.dbInfo?.composition,dbMotif=ctx.dbInfo?.motif,rules=dbComp?.rules||{},motifName=(typeof dbMotif==='string'?dbMotif:(dbMotif?.generatorName||dbMotif?.name))||posterGrammar.motif||'CIRCLE_STACK';
  const ctrl=posterDbControls();
  const accentCount=Math.max(0,Math.round(posterDbAccentCount(rules,ctx.rnd)*Number(ctrl.accentMultiplier||1))),safeMargin=Number.isFinite(ctrl.safeMarginOverride)?ctrl.safeMarginOverride:(Number.isFinite(rules.safeMargin)?rules.safeMargin:.08);
  const sx=ctx.safe.x+ctx.safe.w*safeMargin,sy=ctx.safe.y+ctx.safe.h*safeMargin,sw=ctx.safe.w*(1-safeMargin*2),sh=ctx.safe.h*(1-safeMargin*2),cx=sx+sw/2,cy=sy+sh/2;
  const pick=ctx.pick,pal=ctx.pal,ink=ctx.ink,id=ctx.id,rnd=ctx.rnd;
  const radiusBase=Math.min(sw,sh)*Number(ctrl.motifScale||1);
  if(motifName==='CIRCLE_STACK'){
    const x=sx+sw*(.18+rnd()*.58),y=sy+sh*(.18+rnd()*.58);
    for(let i=0;i<Math.max(3,Math.min(7,accentCount));i++)objs.push(pgCircle(x+sw*(rnd()-.5)*.12,y+sh*(i*.045-.12),radiusBase*(.025+rnd()*.035),pick(i+3),id,{role:'db-motif circle-stack',lw:.12}));
  }else if(motifName==='ARC_WINDOW'){
    const x=sx+sw*(.12+rnd()*.50),y=sy+sh*(.18+rnd()*.42),w=sw*(.16+rnd()*.12),h=sh*(.16+rnd()*.12),col=pick(2);
    objs.push(pgFrame(x,y,w,h,ink,id,{role:'db-motif arc-window frame',lw:1.1}));
    objs.push(pgArc({x:x,y:y+h*.48},{x:x+w*.5,y:y-h*.30},{x:x+w,y:y+h*.48},col,id,{role:'db-motif arc-window arc',lw:2.2}));
    objs.push(pgCircle(x+w*.52,y+h*.52,Math.min(w,h)*.18,pick(4),id,{role:'db-motif arc-window point',lw:.12}));
  }else if(motifName==='BARS'){
    const y=sy+sh*(.18+rnd()*.62),len=sw*(.20+rnd()*.38);
    for(let i=0;i<accentCount;i++){const yy=y+i*sh*.025;objs.push(pgLine(sx+sw*(.10+rnd()*.25),yy,sx+sw*(.10+rnd()*.25)+len,yy+sh*(rnd()-.5)*.04,pick(i+2),id,{role:'db-motif bars',lw:1.2+rnd()*1.8}))}
  }else if(motifName==='DOT_FIELD'){
    const cols=Math.max(3,Math.ceil(Math.sqrt(accentCount*2))),rows=Math.max(2,Math.ceil(accentCount/cols)+1),x0=sx+sw*(.08+rnd()*.50),y0=sy+sh*(.12+rnd()*.50),step=radiusBase*.045;
    let n=0;for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){if(n++>=accentCount*2)break;if(rnd()>.30)objs.push(pgCircle(x0+c*step,y0+r*step,step*(.10+rnd()*.18),pick(c+r+2),id,{role:'db-motif dot-field',lw:.08}))}
  }else if(motifName==='FRAME_CUT'){
    const x=sx+sw*(.06+rnd()*.12),y=sy+sh*(.06+rnd()*.12),w=sw*(.70+rnd()*.18),h=sh*(.60+rnd()*.22);
    objs.push(pgFrame(x,y,w,h,ink,id,{role:'db-motif frame-cut outer',lw:1.5}));
    objs.push(pgFrame(x+w*.08,y+h*.10,w*.72,h*.66,pick(2),id,{role:'db-motif frame-cut inner',lw:1.0}));
    objs.push(pgLine(x,y+h*.82,x+w,y+h*.18,pick(3),id,{role:'db-motif frame-cut diagonal',lw:1.3}));
  }else if(motifName==='LADDER_MARK'){
    const x=sx+sw*(.12+rnd()*.55),y=sy+sh*(.10+rnd()*.50),h=sh*(.28+rnd()*.28),gap=h/Math.max(3,accentCount);
    objs.push(pgLine(x,y,x,y+h,ink,id,{role:'db-motif ladder spine',lw:1.1}));
    for(let i=0;i<accentCount;i++){const yy=y+i*gap;objs.push(pgLine(x-sw*.035,yy,x+sw*(.08+rnd()*.12),yy+sh*(rnd()-.5)*.025,pick(i+1),id,{role:'db-motif ladder rung',lw:1.0+rnd()*1.4}))}
  }else if(motifName==='TARGET_DOT'){
    const x=sx+sw*(.22+rnd()*.56),y=sy+sh*(.18+rnd()*.58),r0=radiusBase*(.07+rnd()*.06);
    for(let i=0;i<Math.max(2,Math.min(5,accentCount));i++)objs.push(pgCircle(x,y,r0*(1-i*.16),i%2?pick(i+2):ink,id,{role:'db-motif target-dot',lw:i%2?.25:1.0,fill:i%2===0?false:true}));
  }else if(motifName==='CAPSULE_BURST'){
    const ox=sx+sw*(.30+rnd()*.40),oy=sy+sh*(.58+rnd()*.20),n=Math.max(5,Math.min(14,accentCount+4));
    for(let i=0;i<n;i++){const a=(-80+i*(160/Math.max(1,n-1)))*(Math.PI/180),len=radiusBase*(.08+rnd()*.13),x=ox+Math.cos(a)*len*2.2,y=oy+Math.sin(a)*len*1.5;objs.push(pgEllipse(x,y,len*.40,len*.14,pick(i+1),id,{role:'db-motif capsule-burst',lw:.12}))}
  }else{
    for(let i=0;i<accentCount;i++)objs.push(pgCircle(sx+rnd()*sw,sy+rnd()*sh,radiusBase*(.012+rnd()*.026),pick(i+2),id,{role:'db-motif generic-accent',lw:.08}));
  }
  if(ctrl.caption!==false)objs.push(posterObj({type:'text',p:{x:sx,y:sy+sh+Math.max(3,ctx.d.h*.018)},text:`DB: ${dbComp?.name||ctx.comp} · ${motifName}`,size:Math.max(2.8,Math.min(5.2,ctx.d.w*.017)),font:state.textFont||'Arial',align:'left',color:ink,lw:.15,role:'db-caption'},id));
}
function posterPaletteNames(){return Object.keys(posterGrammar.palettes||{})}
function posterPalette(){return posterGrammar.palettes[posterGrammar.palette]||posterGrammar.palettes.POSTERLAD}
function posterEnsureLayer(){if(!layers.items.POSTER)layers.items.POSTER={name:'POSTER',color:'#ffffff',visible:true,locked:false};return 'POSTER'}
function posterRand(seed){let t=(seed||1)>>>0;return function(){t+=0x6D2B79F5;let r=Math.imul(t^t>>>15,1|t);r^=r+Math.imul(r^r>>>7,61|r);return ((r^r>>>14)>>>0)/4294967296}}
function posterObj(o,id){return applyDefaults({...o,source:'posterGrammar',posterId:id,layer:'POSTER',color:o.color||'#111111',lw:o.lw??.35,linetype:'CONTINUOUS',posterSolid:true})}
function pgRect(x,y,w,h,fill,id,opt={}){return posterObj({type:'rect',a:{x,y},b:{x:x+w,y:y+h},fill:true,fillColor:fill,color:opt.stroke||fill,lw:opt.lw??.2,...opt},id)}
function pgCircle(x,y,r,fill,id,opt={}){return posterObj({type:'circle',c:{x,y},r,fill:true,fillColor:fill,color:opt.stroke||fill,lw:opt.lw??.2,...opt},id)}
function pgEllipse(x,y,rx,ry,fill,id,opt={}){return posterObj({type:'ellipse',c:{x,y},rx,ry,fill:true,fillColor:fill,color:opt.stroke||fill,lw:opt.lw??.2,...opt},id)}
function pgLine(x1,y1,x2,y2,color,id,opt={}){return posterObj({type:'line',a:{x:x1,y:y1},b:{x:x2,y:y2},color,lw:opt.lw??2.5,...opt},id)}
function pgPoly(pts,fill,id,opt={}){return posterObj({type:'polygon',pts:[...pts.map(p=>({x:p.x,y:p.y})),{x:pts[0].x,y:pts[0].y}],closed:true,fill:true,fillColor:fill,color:opt.stroke||fill,lw:opt.lw??.2,...opt},id)}

function pgUnitPoly(cx,cy,r,sides,fill,id,opt={}){const pts=[];const rot=Number(opt.rotation||0)*Math.PI/180;for(let i=0;i<sides;i++){const a=rot+i*Math.PI*2/sides;pts.push({x:cx+Math.cos(a)*r,y:cy+Math.sin(a)*r})}return pgPoly(pts,fill,id,opt)}
function pgSemiCircle(cx,cy,r,fill,id,opt={}){const pts=[];const rot=Number(opt.rotation||0)*Math.PI/180;for(let i=0;i<=12;i++){const a=rot+Math.PI*i/12;pts.push({x:cx+Math.cos(a)*r,y:cy+Math.sin(a)*r})}pts.push({x:cx,y:cy});return pgPoly(pts,fill,id,opt)}
function pgQuarterCircle(cx,cy,r,fill,id,opt={}){const pts=[{x:cx,y:cy}],rot=Number(opt.rotation||0)*Math.PI/180;for(let i=0;i<=8;i++){const a=rot+Math.PI*.5*i/8;pts.push({x:cx+Math.cos(a)*r,y:cy+Math.sin(a)*r})}return pgPoly(pts,fill,id,opt)}
function pgChamferBlock(x,y,w,h,cut,fill,id,opt={}){cut=Math.max(0,Math.min(Math.min(w,h)*.48,cut||Math.min(w,h)*.22));return pgPoly([{x:x+cut,y},{x:x+w,y},{x:x+w,y:y+h-cut},{x:x+w-cut,y:y+h},{x,y:y+h},{x,y:y+cut}],fill,id,opt)}
function pgStairShape(x,y,w,h,steps,fill,id,opt={}){steps=Math.max(2,Math.min(8,parseInt(steps)||4));const pts=[{x,y:y+h}],sx=w/steps,sy=h/steps;for(let i=0;i<steps;i++){pts.push({x:x+i*sx,y:y+h-i*sy});pts.push({x:x+(i+1)*sx,y:y+h-i*sy})}pts.push({x:x+w,y});pts.push({x,y});return pgPoly(pts,fill,id,opt)}
function pgCapsule(cx,cy,w,h,fill,id,opt={}){return pgEllipse(cx,cy,w/2,h/2,fill,id,{...opt,role:opt.role||'capsule-as-ellipse'})}
function pgNestedCircles(cx,cy,r,count,fill,id,opt={}){const arr=[];for(let i=0;i<count;i++)arr.push(pgCircle(cx,cy,r*(1-i/(count+1)),i%2?fill:(opt.alt||opt.ink||fill),id,{...opt,fill:i%2===1,lw:opt.lw??1.0,role:opt.role||'nested-circles'}));return arr}
function pgWaveLine(x,y,w,amp,waves,color,id,opt={}){const pts=[];const n=32;for(let i=0;i<=n;i++){const t=i/n;pts.push({x:x+w*t,y:y+Math.sin(t*Math.PI*2*(waves||2))*amp})}return posterObj({type:'pline',pts,color,lw:opt.lw??2.4,role:opt.role||'wave-ribbon',...opt},id)}
function posterDrawUnit(unit,x,y,w,h,col,id,ctx,opt={}){const u=String(unit||'rectangle_block').toLowerCase(),rnd=ctx.rnd||Math.random,rot=(opt.rotation||0);if(u==='circle'||u==='small_circle')return [pgCircle(x+w/2,y+h/2,Math.min(w,h)*.42,col,id,{role:'unit circle',lw:.12})];if(u==='half_circle')return [pgSemiCircle(x+w/2,y+h*.58,Math.min(w,h)*.42,col,id,{role:'unit half_circle',rotation:rot,lw:.12})];if(u==='quarter_circle')return [pgQuarterCircle(x+w*.18,y+h*.82,Math.min(w,h)*.72,col,id,{role:'unit quarter_circle',rotation:rot,lw:.12})];if(u==='triangle')return [pgUnitPoly(x+w/2,y+h/2,Math.min(w,h)*.46,3,col,id,{role:'unit triangle',rotation:rot,lw:.12})];if(u==='checker_cell'){const arr=[];const nx=2+Math.floor(rnd()*2),ny=nx,cw=w/nx,ch=h/ny;for(let r=0;r<ny;r++)for(let c=0;c<nx;c++)if((r+c)%2===0)arr.push(pgRect(x+c*cw,y+r*ch,cw,ch,col,id,{role:'unit checker_cell',lw:.06}));return arr}if(u==='arc_window')return [pgFrame(x+w*.18,y+h*.28,w*.64,h*.56,ctx.ink,id,{role:'unit arc_window frame',lw:.7}),pgArc({x:x+w*.18,y:y+h*.45},{x:x+w*.5,y:y+h*.08},{x:x+w*.82,y:y+h*.45},col,id,{role:'unit arc_window arc',lw:1.3})];if(u==='stair_shape')return [pgStairShape(x+w*.12,y+h*.10,w*.76,h*.80,3+Math.floor(rnd()*3),col,id,{role:'unit stair_shape',lw:.12})];if(u==='chamfer_block')return [pgChamferBlock(x+w*.10,y+h*.12,w*.80,h*.72,Math.min(w,h)*.22,col,id,{role:'unit chamfer_block',lw:.12})];if(u==='concentric_circle')return pgNestedCircles(x+w/2,y+h/2,Math.min(w,h)*.42,3,col,id,{role:'unit concentric_circle',ink:ctx.ink,alt:ctx.ink});if(u==='capsule')return [pgCapsule(x+w/2,y+h/2,w*.82,h*.34,col,id,{role:'unit capsule',lw:.12})];if(u==='starburst'){const arr=[];const cx=x+w/2,cy=y+h/2,rr=Math.min(w,h)*.42;for(let i=0;i<8;i++){const a=i*Math.PI*2/8;arr.push(pgLine(cx,cy,cx+Math.cos(a)*rr,cy+Math.sin(a)*rr,col,id,{role:'unit starburst',lw:.7}))}return arr}if(u==='wave_ribbon')return [pgWaveLine(x+w*.08,y+h*.50,w*.84,h*.15,2,col,id,{role:'unit wave_ribbon',lw:1.4})];return [pgRect(x+w*.10,y+h*.15,w*.80,h*.70,col,id,{role:'unit rectangle_block',lw:.12})]}
function posterDbBranchKind(ctx){return String(ctx.dbInfo?.composition?.sourceComposition||ctx.dbInfo?.composition?.family||'').toLowerCase()}
function addPosterMosaicBranch(objs,ctx){const raw=ctx.dbInfo?.composition?.rules?.raw||{},opts=raw.grid_options||[[4,5],[5,7],[6,8]],g=opts[Math.floor(ctx.rnd()*opts.length)]||[4,5],cols=g[0]||4,rows=g[1]||5,prob=rangeAvg(raw.cell_fill_probability,.70),units=(raw.main_units||['circle','half_circle','rectangle_block','triangle','checker_cell']);const sx=ctx.safe.x,sy=ctx.safe.y,sw=ctx.safe.w,sh=ctx.safe.h,gap=Math.min(sw/cols,sh/rows)*.08,cw=sw/cols,ch=sh/rows;objs.push(pgFrame(sx,sy,sw,sh,ctx.ink,ctx.id,{role:'branch mosaic outer-grid',lw:.45}));for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){if(ctx.rnd()>prob)continue;const unit=units[Math.floor(ctx.rnd()*units.length)],x=sx+c*cw+gap,y=sy+r*ch+gap,w=cw-gap*2,h=ch-gap*2,col=ctx.pick(r+c+1),rot=([0,90,180,270])[Math.floor(ctx.rnd()*4)];objs.push(...posterDrawUnit(unit,x,y,w,h,col,ctx.id,ctx,{rotation:rot}))}}
function addPosterRhythmBandsBranch(objs,ctx){const raw=ctx.dbInfo?.composition?.rules?.raw||{},n0=raw.band_count||[4,10],n=Math.max(3,Math.min(14,Math.round(rangeAvg(n0,7)+ctx.rnd()*3-1))),sx=ctx.safe.x,sy=ctx.safe.y,sw=ctx.safe.w,sh=ctx.safe.h,diag=ctx.rnd()>.45;for(let i=0;i<n;i++){const y=sy+sh*(.12+i/(n+1)*.76),lw=1.2+ctx.rnd()*3.2,col=i%3===0?ctx.ink:ctx.pick(i+1);if(diag)objs.push(pgLine(sx+sw*.02,y,sx+sw*.98,y+sh*(ctx.rnd()-.5)*.22,col,ctx.id,{role:'branch rhythm band diagonal',lw}));else objs.push(pgLine(sx+sw*(.08+ctx.rnd()*.12),y,sx+sw*(.78+ctx.rnd()*.14),y,col,ctx.id,{role:'branch rhythm band horizontal',lw}))}const dots=raw.accent_dots||[1,5],dc=Math.max(1,Math.min(7,Math.round(rangeAvg(dots,3)+ctx.rnd()*2)));for(let i=0;i<dc;i++)objs.push(pgCircle(sx+sw*(.18+ctx.rnd()*.64),sy+sh*(.18+ctx.rnd()*.64),Math.min(sw,sh)*(.025+ctx.rnd()*.04),ctx.pick(i+4),ctx.id,{role:'branch rhythm accent-dot',lw:.12}));objs.push(pgWaveLine(sx+sw*.10,sy+sh*(.70+ctx.rnd()*.12),sw*.78,sh*.04,2+Math.floor(ctx.rnd()*3),ctx.pick(2),ctx.id,{role:'branch rhythm wave',lw:1.6}))}
function addPosterUrbanStructureBranch(objs,ctx){const raw=ctx.dbInfo?.composition?.rules?.raw||{},sx=ctx.safe.x,sy=ctx.safe.y,sw=ctx.safe.w,sh=ctx.safe.h,nr=raw.rect_count||[8,18],n=Math.max(6,Math.min(22,Math.round(rangeAvg(nr,12)+ctx.rnd()*5-2))),baseY=sy+sh*.10;for(let i=0;i<n;i++){const w=sw*(.06+ctx.rnd()*.13),h=sh*(.14+ctx.rnd()*.46),x=sx+ctx.rnd()*(sw-w),y=baseY+ctx.rnd()*(sh*.72-h),col=i%4===0?ctx.ink:ctx.pick(i+1);if(i%5===0)objs.push(pgChamferBlock(x,y,w,h,Math.min(w,h)*.24,col,ctx.id,{role:'branch urban chamfer_block',lw:.12}));else objs.push(pgRect(x,y,w,h,col,ctx.id,{role:'branch urban rectangle',lw:.12}));if(i%3===0)objs.push(pgFrame(x+w*.18,y+h*.18,w*.64,h*.26,ctx.ink,ctx.id,{role:'branch urban window',lw:.45}))}for(let i=0;i<4;i++){const x=sx+sw*(.12+i*.19+ctx.rnd()*.04),y=sy+sh*(.08+ctx.rnd()*.18),w=sw*.11,h=sh*.12;objs.push(pgArc({x:x,y:y+h*.55},{x:x+w*.5,y:y-h*.15},{x:x+w,y:y+h*.55},ctx.pick(i+3),ctx.id,{role:'branch urban arc-window',lw:1.5}))}objs.push(pgStairShape(sx+sw*.08,sy+sh*.70,sw*.22,sh*.18,4,ctx.pick(5),ctx.id,{role:'branch urban stair_shape',lw:.12}));objs.push(pgLine(sx+sw*.05,sy+sh*.88,sx+sw*.95,sy+sh*.88,ctx.ink,ctx.id,{role:'branch urban ground-line',lw:1.2}))}
function addPosterCompositionBranchExpansion(objs,ctx){const kind=posterDbBranchKind(ctx);if(kind==='mosaic_grid'){addPosterMosaicBranch(objs,ctx);return true}if(kind==='rhythm_bands'){addPosterRhythmBandsBranch(objs,ctx);return true}if(kind==='urban_structure'){addPosterUrbanStructureBranch(objs,ctx);return true}return false}

function posterSafeRect(){const d=paperDims(),m=Math.max(0,paper.margin||0);return {x:m,y:m,w:Math.max(1,d.w-m*2),h:Math.max(1,d.h-m*2),d}}
function clearPosterGrammarObjects(redraw=true){const arr=currentLayoutObjects();let n=0;for(let i=arr.length-1;i>=0;i--){if(arr[i]&&arr[i].source==='posterGrammar'){arr.splice(i,1);n++}}if(redraw){selected.clear();draw();log(`POSTERGRAMMAR: cleared ${n} poster object(s)`)}return n}
function posterCompositionObjects(comp,variant=1,seed=posterGrammar.seed){posterEnsureLayer();syncPosterDatabaseToGrammar();const pal=posterPalette(),safe=posterSafeRect(),d=safe.d,rnd=posterRand(seed+variant*997),id='PG'+Date.now().toString(36)+'_'+variant;const dbInfo=posterDbPresetInfo(comp),paletteMeta=dbInfo.palette;const objs=[];const bg=paletteMeta?.background||paletteMeta?.roles?.background||pal[4]||'#f5efe1',ink=pal[3]||'#111111';objs.push(pgRect(0,0,d.w,d.h,bg,id,{role:'background',lw:0,color:bg,dbPalette:paletteMeta?.name||posterGrammar.palette}));const sx=safe.x,sy=safe.y,sw=safe.w,sh=safe.h,cx=sx+sw/2,cy=sy+sh/2;const pick=i=>pal[(i+variant)%pal.length]||pal[0];
  comp=String(comp||posterGrammar.composition||'BAUHAUS_GRID').toUpperCase();
  const dbBranchExpanded=addPosterCompositionBranchExpansion(objs,{id,comp,variant,seed,pal,safe,d,rnd,pick,ink,dbInfo});
  if(dbBranchExpanded){
    // V0.98 uses the imported Appendix A composition branch directly before generic generator fallback.
  }else if(comp==='ORBIT'){
    objs.push(pgCircle(cx,cy,Math.min(sw,sh)*.34,pick(0),id));
    objs.push(pgCircle(cx+sw*.18,cy-sh*.10,Math.min(sw,sh)*.18,pick(1),id));
    objs.push(pgEllipse(cx-sw*.20,cy+sh*.18,sw*.18,sh*.07,pick(2),id));
    for(let i=0;i<7;i++){let a=i*Math.PI*2/7+rnd()*.22,rr=Math.min(sw,sh)*(.28+rnd()*.16);objs.push(pgCircle(cx+Math.cos(a)*rr,cy+Math.sin(a)*rr,Math.min(sw,sh)*(.025+rnd()*.03),pick(i+2),id))}
    objs.push(pgLine(sx,cy+sh*.31,sx+sw,cy-sh*.22,ink,id,{lw:1.8}));
  }else if(comp==='STACK'){
    const n=5+Math.floor(rnd()*3),gap=sw*.025,h=(sh-gap*(n-1))/n;for(let i=0;i<n;i++){let w=sw*(.48+rnd()*.45),x=sx+(i%2?sw-w:0)*rnd();objs.push(pgRect(x,sy+i*(h+gap),w,h,pick(i),id,{lw:.15}))}
    objs.push(pgCircle(sx+sw*.78,sy+sh*.22,sw*.11,pick(4),id));objs.push(pgLine(sx+sw*.08,sy+sh*.88,sx+sw*.92,sy+sh*.08,ink,id,{lw:2.2}));
  }else if(comp==='DIAGONAL_SPLIT'){
    objs.push(pgPoly([{x:0,y:0},{x:d.w,y:0},{x:0,y:d.h}],pick(0),id));objs.push(pgPoly([{x:d.w,y:0},{x:d.w,y:d.h},{x:0,y:d.h}],pick(1),id));
    objs.push(pgCircle(cx-sw*.20,cy,Math.min(sw,sh)*.18,pick(2),id));objs.push(pgRect(cx,sy+sh*.18,sw*.32,sh*.52,pick(3),id));objs.push(pgLine(sx,sy+sh*.12,sx+sw,sy+sh*.84,ink,id,{lw:3}));
  }else if(comp==='LADDER'){
    const cols=4,gw=sw/cols;for(let i=0;i<cols;i++){objs.push(pgRect(sx+i*gw+gw*.10,sy+sh*(.08+rnd()*.12),gw*.62,sh*(.64+rnd()*.18),pick(i),id))}
    for(let j=0;j<6;j++){let y=sy+sh*(.12+j*.14);objs.push(pgLine(sx+sw*.10,y,sx+sw*.90,y+Math.sin(j+variant)*sh*.04,ink,id,{lw:1.2+j*.2}))}
    objs.push(pgCircle(cx,sy+sh*.16,sw*.08,pick(5),id));
  }else if(comp==='POSTERLAD'){
    objs.push(pgRect(sx+sw*.05,sy+sh*.08,sw*.36,sh*.22,pick(0),id));objs.push(pgCircle(sx+sw*.63,sy+sh*.22,sw*.16,pick(1),id));objs.push(pgEllipse(sx+sw*.28,sy+sh*.58,sw*.22,sh*.10,pick(2),id));objs.push(pgRect(sx+sw*.56,sy+sh*.52,sw*.34,sh*.28,pick(3),id));
    objs.push(pgPoly([{x:sx+sw*.08,y:sy+sh*.82},{x:sx+sw*.70,y:sy+sh*.72},{x:sx+sw*.88,y:sy+sh*.92},{x:sx+sw*.18,y:sy+sh*.94}],pick(5),id));
    objs.push(pgLine(sx+sw*.12,sy+sh*.42,sx+sw*.92,sy+sh*.36,ink,id,{lw:2.4}));objs.push(pgLine(sx+sw*.45,sy+sh*.08,sx+sw*.36,sy+sh*.92,ink,id,{lw:1.4}));
  }else{
    const cols=3,rows=4,gw=sw/cols,gh=sh/rows;for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){if(rnd()>.38){let x=sx+c*gw+gw*.08,y=sy+r*gh+gh*.08,w=gw*(.45+rnd()*.42),h=gh*(.38+rnd()*.48);if(rnd()>.52)objs.push(pgRect(x,y,w,h,pick(r+c),id));else objs.push(pgCircle(x+w/2,y+h/2,Math.min(w,h)*.48,pick(r+c),id));}}
    objs.push(pgLine(sx,sy+sh*.66,sx+sw,sy+sh*.36,ink,id,{lw:2.3}));objs.push(pgRect(sx+sw*.08,sy+sh*.08,sw*.20,sh*.08,pick(2),id));
  }
  applyPosterDbGenerationLayer(objs,{id,comp,variant,seed,pal,safe,d,rnd,pick,ink,dbInfo});
  applyPosterDbControlsToObjects(objs,{id,comp,variant,seed,pal,safe,d,rnd,pick,ink,dbInfo});
  const dbLabel=dbInfo.composition?.name||posterGrammar.databaseComposition||comp;
  objs.push(posterObj({type:'text',p:{x:sx,y:d.h-Math.max(5,(paper.margin||10)*.35)},text:`${posterGrammar.style} / ${dbLabel} / ${posterGrammar.palette} / V${variant}`,size:Math.max(3,Math.min(7,d.w*.022)),font:state.textFont||'Arial',align:'left',color:ink,lw:.2,role:'caption'},id));
  return {id,objects:objs,preset:dbLabel,motif:posterGrammar.motif};}
function makePoster(arg=''){switchToLayoutSpace();syncPosterDatabaseToGrammar();const a=String(arg||'').trim().toUpperCase();if(a){const db=posterDbCurrent(),hit=(db.compositions||[]).find(c=>posterDbCompositionKey(c.name)===a||posterDbCompositionKey(c.composition)===a);if(hit)posterDbSelectComposition(hit.name,true);else if(posterGrammar.compositions.includes(a))posterGrammar.composition=a;if(posterGrammar.styles[a])posterGrammar.style=a;}clearPosterGrammarObjects(false);const gen=posterCompositionObjects(posterGrammar.composition,posterGrammar.variant,posterGrammar.seed);const arr=currentLayoutObjects();const start=arr.length;gen.objects.forEach(o=>arr.push(o));selected.clear();for(let i=start;i<arr.length;i++)selected.add(i);posterGrammar.lastPosterId=gen.id;posterGrammar.lastGeneratedPreset=gen.preset||posterGrammar.databaseComposition||posterGrammar.composition;draw();log(`MAKEPOSTER V0.98 DB: ${posterGrammar.style} / ${posterGrammar.lastGeneratedPreset} → ${posterGrammar.composition} / palette ${posterGrammar.palette} / motif ${posterGrammar.motif} / V${posterGrammar.variant} (${gen.objects.length} objects)`)}
function variatePoster(n){if(Number.isFinite(n)&&n>0)posterGrammar.variant=n;else posterGrammar.variant=(posterGrammar.variant||1)+1;makePoster('')}
function shufflePoster(){const comps=posterGrammar.compositions, pals=posterPaletteNames();posterGrammar.composition=comps[Math.floor(Math.random()*comps.length)];posterGrammar.palette=pals[Math.floor(Math.random()*pals.length)];posterGrammar.seed=Math.floor(Math.random()*999999);posterGrammar.variant=(posterGrammar.variant||1)+1;makePoster('');log(`SHUFFLE: ${posterGrammar.composition}, ${posterGrammar.palette}, seed ${posterGrammar.seed}`)}
function makePosterSet(count=12){count=Math.max(1,Math.min(48,parseInt(count)||posterGrammar.count||12));syncPosterDatabaseToGrammar();syncActiveLayoutPaper();posterGrammar.lastSet=[];const basePaper=clonePaperState();const comps=posterDbCompositionCycleNames();const oldComp=posterGrammar.composition,oldDbComp=posterGrammar.databaseComposition;for(let i=1;i<=count;i++){const name='Poster_'+String(i).padStart(2,'0');layouts.items[name]={name,paper:JSON.parse(JSON.stringify(basePaper)),viewports:[],layoutObjects:[],titleFields:{...titleBlockDefaults,sheet:name,status:'POSTER STUDY'}};layouts.current=name;applyActiveLayoutPaper();ensureDefaultViewport();const preset=comps[(i-1)%comps.length];posterDbSelectComposition(preset,true);const gen=posterCompositionObjects(posterGrammar.composition,i,posterGrammar.seed+i*31);layouts.items[name].layoutObjects=gen.objects;posterGrammar.lastSet.push(name)}posterGrammar.composition=oldComp;posterGrammar.databaseComposition=oldDbComp;layouts.current=posterGrammar.lastSet[0];applyActiveLayoutPaper();activeViewportIndex=0;switchToLayoutSpace(true);log(`POSTERSET V0.98 DB: ${count} Layout variants created from ${comps.length} DB composition preset(s) (${posterGrammar.lastSet[0]}…${posterGrammar.lastSet[posterGrammar.lastSet.length-1]})`)}
function handlePosterStyle(args=[],rest=''){const a=String(args[0]||'').toUpperCase();if(!a||['INFO','?','LIST'].includes(a)){posterGrammarPanel();return}if(!posterGrammar.styles[a]){log('POSTERSTYLE: use '+Object.keys(posterGrammar.styles).join(' / '));return}posterGrammar.style=a;log('POSTERSTYLE '+a)}
function handlePosterPalette(args=[],rest=''){const a=String(args[0]||'').toUpperCase();if(!a||['INFO','?','LIST'].includes(a)){posterGrammarPanel();return}if(a==='APPLY'){applyPosterPaletteToSelection();return}if(!posterGrammar.palettes[a]){log('POSTERPALETTE: use '+posterPaletteNames().join(' / ')+' / APPLY');return}posterGrammar.palette=a;state.color=posterPalette()[0];state.fill=posterPalette()[1]||posterPalette()[0];updateTopbarProps();log('POSTERPALETTE '+a)}
function handlePosterComposition(args=[],rest=''){const a=String(args[0]||'').toUpperCase();if(!a||['INFO','?','LIST'].includes(a)){posterGrammarPanel();return}if(!posterGrammar.compositions.includes(a)){log('COMPOSITION: use '+posterGrammar.compositions.join(' / '));return}posterGrammar.composition=a;log('COMPOSITION '+a)}
function applyPosterPaletteToSelection(){const pal=posterPalette(),arr=activeEditObjects();let n=0;[...selected].forEach((i,k)=>{const o=arr[i];if(o&&!isObjectLocked(o)){o.fillColor=pal[k%pal.length];o.color=o.fillColor;o.fill=true;o.posterSolid=true;n++}});draw();log(`POSTERPALETTE APPLY: ${n} selected object(s) colored with ${posterGrammar.palette}`)}
function togglePosterGuide(key,arg){if(!(key in posterGrammar.guides))return;const v=arg?boolFromArg(arg,!posterGrammar.guides[key]):!posterGrammar.guides[key];posterGrammar.guides[key]=!!v;draw();log(`${key.toUpperCase()} guide ${v?'ON':'OFF'}`)}
function drawPosterGrammarGuides(){if(currentSpace!=='LAYOUT'||viewportEdit)return;const g=posterGrammar.guides||{},d=paperDims(),m=paper.margin||0,b=paper.bleed||0;ctx.save();ctx.lineWidth=1;ctx.setLineDash([5,4]);function L(a,b){const A=layoutScr(a),B=layoutScr(b);ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.stroke()}ctx.strokeStyle='rgba(255,214,96,.35)';if(g.grid){const cols=6,rows=8;for(let i=1;i<cols;i++)L({x:d.w*i/cols,y:0},{x:d.w*i/cols,y:d.h});for(let j=1;j<rows;j++)L({x:0,y:d.h*j/rows},{x:d.w,y:d.h*j/rows})}ctx.strokeStyle='rgba(102,174,234,.55)';if(g.axis){L({x:d.w/2,y:0},{x:d.w/2,y:d.h});L({x:0,y:d.h/2},{x:d.w,y:d.h/2})}ctx.strokeStyle='rgba(118,212,118,.45)';if(g.thirds){L({x:d.w/3,y:0},{x:d.w/3,y:d.h});L({x:d.w*2/3,y:0},{x:d.w*2/3,y:d.h});L({x:0,y:d.h/3},{x:d.w,y:d.h/3});L({x:0,y:d.h*2/3},{x:d.w,y:d.h*2/3})}ctx.strokeStyle='rgba(255,255,255,.28)';if(g.diagonal){L({x:0,y:0},{x:d.w,y:d.h});L({x:d.w,y:0},{x:0,y:d.h})}ctx.setLineDash([3,3]);if(g.safe){ctx.strokeStyle='rgba(255,255,255,.45)';let a=layoutScr({x:m,y:m}),c=layoutScr({x:d.w-m,y:d.h-m});ctx.strokeRect(a.x,a.y,c.x-a.x,c.y-a.y)}if(g.bleed&&b){ctx.strokeStyle='rgba(255,90,90,.45)';let a=layoutScr({x:-b,y:-b}),c=layoutScr({x:d.w+b,y:d.h+b});ctx.strokeRect(a.x,a.y,c.x-a.x,c.y-a.y)}ctx.restore()}
function posterObjects(){return currentLayoutObjects().filter(o=>o&&o.source==='posterGrammar')}
function posterApproxArea(o){const b=bbox(o),a=Math.max(0,b.maxx-b.minx)*Math.max(0,b.maxy-b.miny);if(o.type==='circle')return Math.PI*o.r*o.r;if(o.type==='ellipse')return Math.PI*Math.abs(o.rx*o.ry);if(o.type==='line')return Math.max(resolveLineweight(o),1)*dist(o.a,o.b);return a}
function posterStats(){const objs=posterObjects(),d=paperDims(),paperArea=d.w*d.h;let area=0,cx=0,cy=0,colors={};objs.forEach(o=>{if(o.role==='background')return;const a=posterApproxArea(o);area+=a;const b=bbox(o),mx=(b.minx+b.maxx)/2,my=(b.miny+b.maxy)/2;cx+=mx*a;cy+=my*a;const col=String(o.fillColor||o.color||'none').toUpperCase();colors[col]=(colors[col]||0)+a});return {count:objs.length,area,paperArea,density:paperArea?area/paperArea:0,cx:area?cx/area:d.w/2,cy:area?cy/area:d.h/2,colors,d}}
function posterBalanceQa(){const s=posterStats(),dx=((s.cx-s.d.w/2)/(s.d.w||1))*100,dy=((s.cy-s.d.h/2)/(s.d.h||1))*100;log(`BALANCEQA: optical center ΔX ${dx.toFixed(1)}%, ΔY ${dy.toFixed(1)}%, density ${(s.density*100).toFixed(1)}%, objects ${s.count}`)}
function posterColorQa(){const s=posterStats(),entries=Object.entries(s.colors).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([c,a])=>`${c}:${(a/Math.max(1,s.area)*100).toFixed(0)}%`);log(`COLORQA ${posterGrammar.palette}: ${entries.join(' | ')||'no poster colors'}`)}
function posterDensityQa(){const s=posterStats();let note=s.density<.22?'quiet/minimal':s.density>.62?'dense/bold':'balanced';log(`DENSITYQA: ${(s.density*100).toFixed(1)}% visual density (${note}), ${s.count} poster grammar objects`) }
function posterWhitespaceQa(){const s=posterStats();log(`WHITESPACEQA: ${(Math.max(0,1-s.density)*100).toFixed(1)}% estimated open area`) }
function posterQaStatus(){const s=posterStats();log(`POSTERQA V0.98: style ${posterGrammar.style}, composition ${posterGrammar.composition}, palette ${posterGrammar.palette}, variant ${posterGrammar.variant}, objects ${s.count}, density ${(s.density*100).toFixed(1)}%`) }
function posterGrammarPanel(){showHelpPanel('iCAD V0.98 Poster Variation Manager / Contact Sheet',[
  {heading:'Boundary',lines:['This pass builds a CAD-based poster grammar toolset, not Illustrator Pathfinder, Brush, Appearance, or free Pen Tool.','Poster Assist uses Layout objects, CAD geometry, palettes, variants, and QA checks.']},
  {heading:'Create',lines:['`MAKEPOSTER` generate one geometric abstract poster in current Layout.','`VARIATE` generate next variant on the same Layout.','`SHUFFLE` randomize composition / palette / seed.','`POSTERSET 12` create 12 Layout variants for testing and selection. `VARIANTMAN` reviews them. `CONTACTSHEET` creates a comparison sheet. `PICKVARIANT 3` and `RATEVARIANT 3 5` support selection.']},
  {heading:'Grammar',lines:[`Current style: ${posterGrammar.style}`,`Current palette: ${posterGrammar.palette} (${posterPalette().join(', ')})`,`Current composition: ${posterGrammar.composition}`,'`POSTERSTYLE POSTERLAD / BAUHAUS / MINIMAL / BOLD`','`POSTERPALETTE POSTERLAD / BAUHAUS / NINETIES / MUSEUM / PAPER / MONO`','`COMPOSITION BAUHAUS_GRID / ORBIT / STACK / DIAGONAL_SPLIT / LADDER / POSTERLAD`']},
  {heading:'Guides / QA',lines:['`PGRID` / `AXIS` / `THIRDS` / `DIAG` / `SAFEFRAME` / `BLEEDFRAME` toggle poster guides.','`BALANCEQA` checks optical center.','`COLORQA` checks color ratio.','`DENSITYQA` and `WHITESPACEQA` estimate visual density and open area.','`POSTERQA` summarizes the current poster grammar state.']},
  {heading:'V0.98 Curation / Motif / Refinement',lines:['`COMPAREVARIANTS` ranks variants for review.','`CURATESET 4` creates a curated board from rated 4+ variants.','`MOTIF` opens the motif library; `ADDMOTIF` places CAD motif geometry.','`POSTERREFINE` normalizes poster objects for final review.','`MATRIXBOARD` creates a matrix comparison board.','`EXPORTFAVORITES` exports a favorite manifest.']}
]);log('POSTERGRAMMAR: panel opened')}

function safeCloneForSave(o){return JSON.parse(JSON.stringify(o))}

function posterVariantNames(){
  const set=(posterGrammar.lastSet||[]).filter(n=>layouts.items&&layouts.items[n]);
  if(set.length)return set;
  return layoutNames().filter(n=>/^Poster_\d+/i.test(n)&&layouts.items[n]).sort();
}
function posterVariantByArg(v){
  const names=posterVariantNames();
  if(!v)return layouts.current;
  const s=String(v).trim();
  const n=parseInt(s);
  if(Number.isFinite(n)&&n>=1&&n<=names.length)return names[n-1];
  if(layouts.items[s])return s;
  const found=names.find(x=>x.toUpperCase()===s.toUpperCase());
  return found||layouts.current;
}
function posterLayoutObjects(name){const lay=layouts.items&&layouts.items[name];return lay&&Array.isArray(lay.layoutObjects)?lay.layoutObjects:[]}
function posterVariantStats(name){
  const old=layouts.current;layouts.current=name;const st=posterStats();layouts.current=old;return st;
}
function posterVariantManager(){
  const names=posterVariantNames();
  const lines=names.length?names.slice(0,30).map((n,i)=>{const r=posterGrammar.variantRatings[n]||0;const st=posterVariantStats(n);return `${i+1}. ${n}${n===layouts.current?' *':''}　★${r}　objects ${st.count}　density ${(st.density*100).toFixed(0)}%`; }):['No poster set yet. Use `POSTERSET 12` first.'];
  showHelpPanel('iCAD V0.98 Variant Manager',[
    {heading:'Current Set',lines},
    {heading:'Commands',lines:['`CONTACTSHEET` builds a comparison layout from current poster set.','`PICKVARIANT 3` jumps to Poster_03.','`RATEVARIANT 3 5` gives Poster_03 five stars.','`FAVORITE 3` is shortcut for five stars.','`POSTERLOCK PALETTE ON` keeps palette while remixing.','`POSTERREMIX 12` creates a new locked/unlocked study set.','`EXPORTBOARD` exports a JSON board manifest for selection review.','`COMPAREVARIANTS` ranks variants, `CURATESET 4` builds favorite board, `EXPORTFAVORITES` exports rated picks.']}
  ]);
  log(`VARIANTMAN: ${names.length} variant(s), current ${layouts.current}`);
}
function scaleClonePosterObj(o,fromD,to){
  const sx=to.w/(fromD.w||1), sy=to.h/(fromD.h||1), sc=Math.min(sx,sy);
  const map=p=>({x:to.x+p.x*sx,y:to.y+p.y*sy});
  const c=cloneObj(o);c.source='posterContactSheet';c.contactFrom=o.layout||'';c.posterSolid=!!o.posterSolid;c.lw=Math.max(.08,(o.lw||.35)*sc);c.locked=false;
  if(c.a)c.a=map(c.a); if(c.b)c.b=map(c.b); if(c.p)c.p=map(c.p); if(c.c)c.c=map(c.c); if(c.m)c.m=map(c.m); if(c.v)c.v=map(c.v);
  if(c.pts)c.pts=c.pts.map(map);
  if(Number.isFinite(c.r))c.r*=sc; if(Number.isFinite(c.r1))c.r1*=sc; if(Number.isFinite(c.r2))c.r2*=sc;
  if(Number.isFinite(c.rx))c.rx*=sx; if(Number.isFinite(c.ry))c.ry*=sy;
  if(Number.isFinite(c.size))c.size*=sc;
  c.layout=layouts.current;return c;
}
function makeContactSheet(count=0){
  const names=posterVariantNames();
  if(!names.length){log('CONTACTSHEET: create variants first with POSTERSET 12');return}
  const use=count?names.slice(0,Math.max(1,Math.min(count,names.length))):names;
  syncActiveLayoutPaper();
  const oldCurrent=layouts.current, basePaper=clonePaperState(), fromD=paperDims();
  const cols=Math.max(1,posterGrammar.contactSheet.cols||3), rows=Math.ceil(use.length/cols);
  const gap=posterGrammar.contactSheet.gap||5, margin=posterGrammar.contactSheet.margin||8;
  const sheetW=Math.max(basePaper.w, cols*70 + margin*2 + gap*(cols-1));
  const aspect=fromD.h/(fromD.w||1), tileW=(sheetW-margin*2-gap*(cols-1))/cols, tileH=tileW*aspect;
  const labelH=posterGrammar.contactSheet.showLabels?10:0;
  const sheetH=Math.max(basePaper.h, margin*2+rows*(tileH+labelH)+gap*(rows-1));
  const name='Poster_ContactSheet';
  layouts.items[name]={name,paper:{...basePaper,name:'CUSTOM',w:sheetW,h:sheetH,orientation:sheetW>sheetH?'LANDSCAPE':'PORTRAIT'},viewports:[],layoutObjects:[],titleFields:{...titleBlockDefaults,sheet:name,status:'VARIANT REVIEW'}};
  layouts.current=name;applyActiveLayoutPaper();
  const arr=layouts.items[name].layoutObjects;
  arr.push(posterObj({type:'rect',a:{x:0,y:0},b:{x:sheetW,y:sheetH},fill:true,fillColor:'#111111',color:'#111111',lw:0,role:'contact-bg'},'CONTACT'));
  use.forEach((lname,i)=>{
    const col=i%cols,row=Math.floor(i/cols),x=margin+col*(tileW+gap),y=margin+row*(tileH+labelH+gap);
    arr.push(posterObj({type:'rect',a:{x,y},b:{x:x+tileW,y:y+tileH},fill:false,color:'#d6d6d6',lw:.25,role:'contact-frame'},'CONTACT'));
    const src=posterLayoutObjects(lname).filter(o=>o&&o.source==='posterGrammar');
    src.forEach(o=>arr.push(scaleClonePosterObj(o,fromD,{x,y,w:tileW,h:tileH})));
    if(posterGrammar.contactSheet.showLabels){
      const rating=posterGrammar.variantRatings[lname]||0;
      arr.push(posterObj({type:'text',p:{x,y:y+tileH+labelH*.7},text:`${i+1}. ${lname}  ★${rating}`,size:Math.max(2.6,Math.min(4.5,tileW*.035)),font:state.textFont||'Arial',align:'left',color:'#f4f1e8',lw:.1,role:'contact-label'},'CONTACT'));
    }
  });
  posterGrammar.lastContactSheet=name;posterGrammar.currentPick=oldCurrent;
  activeViewportIndex=0;switchToLayoutSpace(true);log(`CONTACTSHEET: ${use.length} variants arranged in ${cols} columns`);
}
function pickVariant(v){
  const name=posterVariantByArg(v);
  if(!name||!layouts.items[name]){log('PICKVARIANT: not found');return}
  posterGrammar.currentPick=name;switchLayoutByName(name);log(`PICKVARIANT: ${name}`);
}
function rateVariant(v,score){
  const names=posterVariantNames();
  let name,rate;
  if(score===undefined&&v!==undefined&&layouts.items[layouts.current]){name=layouts.current;rate=parseInt(v)}
  else{name=posterVariantByArg(v);rate=parseInt(score)}
  if(!name||!layouts.items[name]){log('RATEVARIANT: variant not found');return}
  if(!Number.isFinite(rate))rate=5;rate=Math.max(0,Math.min(5,rate));posterGrammar.variantRatings[name]=rate;log(`RATEVARIANT: ${name} ★${rate}`);
}
function exportPosterBoardManifest(){
  const names=posterVariantNames();
  const items=names.map((n,i)=>{const st=posterVariantStats(n);return {index:i+1,name:n,rating:posterGrammar.variantRatings[n]||0,density:+(st.density*100).toFixed(1),objects:st.count,colors:Object.keys(st.colors).slice(0,8)}});
  const payload={app:'iCAD',version:'V0.98',type:'poster-board-manifest',createdAt:new Date().toISOString(),style:posterGrammar.style,palette:posterGrammar.palette,composition:posterGrammar.composition,seed:posterGrammar.seed,currentPick:posterGrammar.currentPick||layouts.current,contactSheet:posterGrammar.lastContactSheet,items};
  downloadText('iCAD_poster_board_manifest_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.json',JSON.stringify(payload,null,2),'application/json');
  log(`EXPORTBOARD: ${items.length} variant entries exported`);
}
function setPosterSeed(v){
  if(!v||String(v).toUpperCase()==='RANDOM'){posterGrammar.seed=Math.floor(Math.random()*999999);log('POSTERSEED RANDOM: '+posterGrammar.seed);return}
  const n=parseInt(v);if(!Number.isFinite(n)){log(`POSTERSEED current ${posterGrammar.seed}`);return}posterGrammar.seed=n;log('POSTERSEED '+n);
}
function setPosterLock(rest=''){
  const p=String(rest||'').trim().split(/\s+/),key=(p[0]||'').toLowerCase(),val=p[1];
  if(!key||!(key in posterGrammar.locks)){log(`POSTERLOCK: palette ${posterGrammar.locks.palette?'ON':'OFF'}, composition ${posterGrammar.locks.composition?'ON':'OFF'}, style ${posterGrammar.locks.style?'ON':'OFF'}`);return}
  posterGrammar.locks[key]=boolFromArg(val,!posterGrammar.locks[key]);log(`POSTERLOCK ${key.toUpperCase()} ${posterGrammar.locks[key]?'ON':'OFF'}`);
}
function posterRemix(count=12){
  const comps=posterGrammar.compositions,pals=posterPaletteNames(),styles=Object.keys(posterGrammar.styles||{});
  const old={composition:posterGrammar.composition,palette:posterGrammar.palette,style:posterGrammar.style};
  count=Math.max(1,Math.min(48,count||12));syncActiveLayoutPaper();posterGrammar.lastSet=[];const basePaper=clonePaperState();
  for(let i=1;i<=count;i++){
    if(!posterGrammar.locks.composition)posterGrammar.composition=comps[(i-1+Math.floor(Math.random()*comps.length))%comps.length];
    if(!posterGrammar.locks.palette)posterGrammar.palette=pals[(i-1+Math.floor(Math.random()*pals.length))%pals.length];
    if(!posterGrammar.locks.style)posterGrammar.style=styles[(i-1+Math.floor(Math.random()*styles.length))%styles.length];
    const name='Poster_'+String(i).padStart(2,'0');layouts.items[name]={name,paper:JSON.parse(JSON.stringify(basePaper)),viewports:[],layoutObjects:[],titleFields:{...titleBlockDefaults,sheet:name,status:'POSTER REMIX'}};layouts.current=name;applyActiveLayoutPaper();ensureDefaultViewport();const gen=posterCompositionObjects(posterGrammar.composition,i,posterGrammar.seed+i*131);layouts.items[name].layoutObjects=gen.objects;posterGrammar.lastSet.push(name);
  }
  posterGrammar.composition=old.composition;posterGrammar.palette=old.palette;posterGrammar.style=old.style;
  layouts.current=posterGrammar.lastSet[0];applyActiveLayoutPaper();activeViewportIndex=0;switchToLayoutSpace(true);log(`POSTERREMIX: ${count} variants created with locks P:${posterGrammar.locks.palette?'ON':'OFF'} C:${posterGrammar.locks.composition?'ON':'OFF'} S:${posterGrammar.locks.style?'ON':'OFF'}`);
}


function posterCurationNames(minRating=4){
  const names=posterVariantNames();
  return names.filter(n=>(posterGrammar.variantRatings[n]||0)>=minRating);
}
function compareVariantsPanel(){
  const names=posterVariantNames();
  const rows=names.map((n,i)=>{const st=posterVariantStats(n),r=posterGrammar.variantRatings[n]||0;return {n,i,r,st}}).sort((a,b)=>(b.r-a.r)||(Math.abs(.42-b.st.density)-Math.abs(.42-a.st.density)));
  const lines=rows.length?rows.slice(0,36).map(x=>`${x.i+1}. ${x.n}${x.n===layouts.current?' *':''}　★${x.r}　density ${(x.st.density*100).toFixed(1)}%　colors ${Object.keys(x.st.colors).length}　objects ${x.st.count}`):['No variants. Use `POSTERSET 12` first.'];
  showHelpPanel('iCAD V0.98 Variant Compare / Curation',[
    {heading:'Ranked Variants',lines},
    {heading:'Commands',lines:['`RATEVARIANT 3 5` give Poster_03 five stars.','`CURATESET 4` builds a curated contact sheet from variants rated 4+.','`DUPVARIANT MyPoster` duplicates current Layout for manual refinement.','`POSTERREFINE` normalizes palette / lineweight / fills for selected or current poster.','`EXPORTFAVORITES` exports a JSON manifest of rated favorites.']}
  ]);
  log(`COMPAREVARIANTS: ${rows.length} variant(s) ranked`);
}
function duplicateCurrentVariant(name=''){
  syncActiveLayoutPaper();
  const src=layouts.items&&layouts.items[layouts.current];
  if(!src){log('DUPVARIANT: no current layout');return}
  const base=String(name||'').trim()||('Curated_'+new Date().toISOString().replace(/[-:T.]/g,'').slice(0,12));
  const key=sanitizeLayoutName(base);
  layouts.items[key]=JSON.parse(JSON.stringify(src));
  layouts.items[key].name=key;
  if(layouts.items[key].titleFields){layouts.items[key].titleFields.sheet=key;layouts.items[key].titleFields.status='CURATED COPY'}
  layouts.current=key;posterGrammar.curation.lastDuplicate=key;applyActiveLayoutPaper();activeViewportIndex=0;switchToLayoutSpace(true);log('DUPVARIANT: '+key+' created from current layout');
}
function curatePosterSet(minRating=4){
  minRating=Math.max(0,Math.min(5,parseInt(minRating)||4));
  const chosen=posterCurationNames(minRating);
  if(!chosen.length){log(`CURATESET: no variants rated ${minRating}+; use RATEVARIANT first`);return}
  posterGrammar.curation.minRating=minRating;posterGrammar.curation.lastCurated=chosen.slice();
  const oldSet=posterGrammar.lastSet;posterGrammar.lastSet=chosen.slice();makeContactSheet(chosen.length);posterGrammar.lastSet=oldSet;
  const lay=layouts.items[posterGrammar.lastContactSheet];if(lay){lay.name='Poster_Curated';layouts.items.Poster_Curated=lay;delete layouts.items[posterGrammar.lastContactSheet];posterGrammar.lastContactSheet='Poster_Curated';layouts.current='Poster_Curated';applyActiveLayoutPaper();}
  log(`CURATESET: ${chosen.length} favorite variant(s) rated ${minRating}+ arranged in Poster_Curated`);
}
function exportFavoriteManifest(minRating=4){
  minRating=Math.max(0,Math.min(5,parseInt(minRating)||4));
  const names=posterCurationNames(minRating);
  const items=names.map((n,i)=>{const st=posterVariantStats(n);return {index:i+1,name:n,rating:posterGrammar.variantRatings[n]||0,note:posterGrammar.variantNotes[n]||'',density:+(st.density*100).toFixed(1),objects:st.count,colors:Object.keys(st.colors).slice(0,10)}});
  const payload={app:'iCAD',version:'V0.98',type:'poster-favorites-manifest',createdAt:new Date().toISOString(),minRating,style:posterGrammar.style,palette:posterGrammar.palette,composition:posterGrammar.composition,seed:posterGrammar.seed,curatedLayout:posterGrammar.lastContactSheet,items};
  downloadText('iCAD_poster_favorites_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.json',JSON.stringify(payload,null,2),'application/json');
  log(`EXPORTFAVORITES: ${items.length} favorite variant(s) exported`);
}
function posterMotifNames(){return Object.keys(posterGrammar.motifs||{})}
function posterMotifPanel(arg=''){
  const a=String(arg||'').trim().toUpperCase();
  if(a&&posterGrammar.motifs[a]){posterGrammar.motif=a;log('MOTIF current: '+a);return}
  showHelpPanel('iCAD V0.98 Motif Library',[
    {heading:'Current Motif',lines:[`Current: ${posterGrammar.motif}`,`Available: ${posterMotifNames().join(' / ')}`]},
    {heading:'Commands',lines:['`MOTIF CIRCLE_STACK / ARC_WINDOW / BARS / DOT_FIELD / FRAME_CUT / LADDER_MARK` sets current motif.','`ADDMOTIF` places current motif into the active Layout poster.','`MOTIFQA` counts motif objects in the current Layout.','Motifs are CAD geometry groups, not Illustrator symbols or brushes.']}
  ]);
  log('MOTIF: '+posterGrammar.motif);
}
function addPosterMotif(arg=''){
  switchToLayoutSpace();
  const key=String(arg||posterGrammar.motif||'CIRCLE_STACK').trim().toUpperCase();
  if(!posterGrammar.motifs[key]){log('ADDMOTIF: use '+posterMotifNames().join(' / '));return}
  posterGrammar.motif=key;
  const safe=posterSafeRect(),d=safe.d,pal=posterPalette(),id='MOTIF_'+Date.now().toString(36),arr=currentLayoutObjects();
  const sx=safe.x,sy=safe.y,sw=safe.w,sh=safe.h,cx=sx+sw/2,cy=sy+sh/2;
  const before=arr.length;
  const add=o=>arr.push(posterObj({...o,role:'motif',motif:key},id));
  if(key==='CIRCLE_STACK'){
    add({type:'circle',c:{x:cx-sw*.18,y:cy-sh*.05},r:Math.min(sw,sh)*.18,fill:true,fillColor:pal[0],color:pal[0],lw:.2});
    add({type:'circle',c:{x:cx+sw*.08,y:cy-sh*.02},r:Math.min(sw,sh)*.13,fill:true,fillColor:pal[1],color:pal[1],lw:.2});
    add({type:'rect',a:{x:cx-sw*.3,y:cy+sh*.14},b:{x:cx+sw*.28,y:cy+sh*.2},fill:true,fillColor:pal[3],color:pal[3],lw:.2});
  }else if(key==='ARC_WINDOW'){
    add({type:'rect',a:{x:sx+sw*.16,y:sy+sh*.18},b:{x:sx+sw*.84,y:sy+sh*.78},fill:true,fillColor:pal[4]||'#f5efe1',color:pal[3]||'#111',lw:.6});
    add({type:'circle',c:{x:cx,y:sy+sh*.48},r:sw*.25,fill:true,fillColor:pal[2],color:pal[2],lw:.2});
    add({type:'rect',a:{x:sx+sw*.16,y:sy+sh*.48},b:{x:sx+sw*.84,y:sy+sh*.78},fill:true,fillColor:pal[4]||'#f5efe1',color:pal[4]||'#f5efe1',lw:0});
  }else if(key==='BARS'){
    for(let i=0;i<6;i++)add({type:'rect',a:{x:sx+sw*(.18+i*.09),y:sy+sh*(.22+(i%2)*.08)},b:{x:sx+sw*(.22+i*.09),y:sy+sh*(.75-(i%3)*.06)},fill:true,fillColor:pal[i%pal.length],color:pal[i%pal.length],lw:.15});
  }else if(key==='DOT_FIELD'){
    for(let y=0;y<5;y++)for(let x=0;x<6;x++)add({type:'circle',c:{x:sx+sw*(.2+x*.105),y:sy+sh*(.24+y*.1)},r:Math.min(sw,sh)*(.018+((x+y)%3)*.007),fill:true,fillColor:pal[(x+y)%pal.length],color:pal[(x+y)%pal.length],lw:.1});
  }else if(key==='FRAME_CUT'){
    add({type:'rect',a:{x:sx+sw*.1,y:sy+sh*.12},b:{x:sx+sw*.9,y:sy+sh*.86},fill:false,color:pal[3],lw:1.2});
    add({type:'rect',a:{x:sx+sw*.18,y:sy+sh*.22},b:{x:sx+sw*.62,y:sy+sh*.54},fill:true,fillColor:pal[0],color:pal[0],lw:.2});
    add({type:'circle',c:{x:sx+sw*.68,y:sy+sh*.58},r:Math.min(sw,sh)*.12,fill:true,fillColor:pal[1],color:pal[1],lw:.2});
  }else if(key==='LADDER_MARK'){
    for(let i=0;i<5;i++)add({type:'rect',a:{x:sx+sw*(.28+i*.055),y:sy+sh*(.22+i*.08)},b:{x:sx+sw*(.68+i*.055),y:sy+sh*(.25+i*.08)},fill:true,fillColor:pal[i%pal.length],color:pal[i%pal.length],lw:.15});
    add({type:'line',a:{x:sx+sw*.27,y:sy+sh*.2},b:{x:sx+sw*.5,y:sy+sh*.7},color:pal[3],lw:.8});
    add({type:'line',a:{x:sx+sw*.71,y:sy+sh*.25},b:{x:sx+sw*.86,y:sy+sh*.75},color:pal[3],lw:.8});
  }
  selected.clear();for(let i=before;i<arr.length;i++)selected.add(i);draw();log(`ADDMOTIF ${key}: ${arr.length-before} CAD geometry object(s) added`);
}
function posterRefine(arg=''){
  const mode=String(arg||posterGrammar.refinement.contrast||'HIGH').trim().toUpperCase();
  if(['HIGH','SOFT','MONO'].includes(mode))posterGrammar.refinement.contrast=mode;
  const pal=posterPalette(),arr=currentLayoutObjects();
  const idx=[...selected].filter(i=>arr[i]).length?[...selected].filter(i=>arr[i]):arr.map((o,i)=>o&&o.source==='posterGrammar'?i:-1).filter(i=>i>=0);
  let n=0;idx.forEach((i,k)=>{const o=arr[i];if(!o||isObjectLocked(o))return;if(posterGrammar.refinement.solidFill&&(o.type==='rect'||o.type==='circle'||o.type==='ellipse'||o.type==='polygon'||o.type==='pline')){o.fill=true;o.posterSolid=true;o.fillColor=o.fillColor||pal[k%pal.length]}if(posterGrammar.refinement.normalizeLineweight)o.lw=Math.max(.08,Math.min(1.2,o.lw||.35));if(mode==='MONO'){o.color=k%2?'#ffffff':'#000000';if(o.fill)o.fillColor=o.color}else if(mode==='SOFT'){if(o.fill)o.fillColor=pal[(k+4)%pal.length]||o.fillColor;o.color=o.fillColor||o.color}else{o.color=o.fillColor||o.color||pal[k%pal.length]}o.refined=true;n++});
  posterGrammar.refinement.lastReport=`${n} objects refined / ${mode}`;draw();log('POSTERREFINE: '+posterGrammar.refinement.lastReport);
}
function posterPaletteRefine(arg='INFO'){
  const a=String(arg||'INFO').toUpperCase();
  if(['INFO','?','LIST'].includes(a)){showHelpPanel('iCAD V0.98 Palette Refinement',[{heading:'Current',lines:[`Palette: ${posterGrammar.palette}`,`Contrast mode: ${posterGrammar.refinement.contrast}`,`Colors: ${posterPalette().join(' / ')}`]},{heading:'Commands',lines:['`PALREFINE HIGH` high contrast poster colors.','`PALREFINE SOFT` paper / museum softer relation.','`PALREFINE MONO` monochrome refinement.','Then run `POSTERREFINE` to apply to selected/current poster objects.']}]);log('PALREFINE: '+posterGrammar.refinement.contrast);return}
  if(!['HIGH','SOFT','MONO'].includes(a)){log('PALREFINE: use HIGH / SOFT / MONO');return}
  posterGrammar.refinement.contrast=a;posterRefine(a);
}
function posterMotifQa(){const objs=currentLayoutObjects().filter(o=>o&&o.role==='motif');const by={};objs.forEach(o=>{by[o.motif||'UNKNOWN']=(by[o.motif||'UNKNOWN']||0)+1});log(`MOTIFQA: ${objs.length} motif object(s) | ${Object.entries(by).map(([k,v])=>k+':'+v).join(' | ')||'none'}`)}
function makePosterMatrixBoard(count=0){
  const names=posterVariantNames();if(!names.length){log('MATRIXBOARD: create variants first with POSTERSET or POSTERREMIX');return}
  const use=count?names.slice(0,Math.max(1,Math.min(count,names.length))):names;
  const oldCols=posterGrammar.contactSheet.cols;posterGrammar.contactSheet.cols=Math.min(4,Math.max(2,Math.ceil(Math.sqrt(use.length))));
  const oldSet=posterGrammar.lastSet;posterGrammar.lastSet=use;makeContactSheet(use.length);posterGrammar.contactSheet.cols=oldCols;posterGrammar.lastSet=oldSet;
  const oldName=posterGrammar.lastContactSheet,newName='Poster_MatrixBoard';if(layouts.items[oldName]){layouts.items[newName]=layouts.items[oldName];layouts.items[newName].name=newName;delete layouts.items[oldName];layouts.current=newName;posterGrammar.curation.lastMatrix=newName;posterGrammar.lastContactSheet=newName;applyActiveLayoutPaper();}
  log(`MATRIXBOARD: ${use.length} variants arranged as ${newName}`);
}


function productionLayoutNames(minRating=posterGrammar.production.minRating||4){
  let names=[];
  if(posterGrammar.production.includeFavorites){names=posterCurationNames(minRating)}
  if(!names.length)names=posterVariantNames();
  if(!names.length&&layouts.current)names=[layouts.current];
  return names.filter(n=>layouts.items[n]);
}
function stylePresetNames(){return Object.keys(posterGrammar.stylePresets||{})}
function applyStylePreset(key=''){
  const k=String(key||posterGrammar.production.currentPreset||'POSTERLAD_BOLD').trim().toUpperCase();
  const p=posterGrammar.stylePresets[k];
  if(!p){log('STYLEPRESET: use '+stylePresetNames().join(' / '));return false}
  posterGrammar.production.currentPreset=k;
  if(p.style)posterGrammar.style=p.style;
  if(p.palette)posterGrammar.palette=p.palette;
  if(p.composition)posterGrammar.composition=p.composition;
  if(p.contrast)posterGrammar.refinement.contrast=p.contrast;
  if(Number.isFinite(p.density)&&posterGrammar.styles[posterGrammar.style])posterGrammar.styles[posterGrammar.style].density=p.density;
  log(`STYLEPRESET ${k}: ${p.style} / ${p.palette} / ${p.composition} / ${p.contrast}`);
  return true;
}
function handleStylePreset(args=[],rest=''){
  const a=String(args[0]||'').trim().toUpperCase();
  if(!a||['INFO','?','LIST'].includes(a)){
    const rows=stylePresetNames().map(k=>{const p=posterGrammar.stylePresets[k];return `${k}${k===posterGrammar.production.currentPreset?'*':''}: ${p.label||k} / ${p.style} / ${p.palette} / ${p.composition}`});
    showHelpPanel('iCAD V0.98 Style Preset Manager',[{heading:'Current',lines:[`Preset: ${posterGrammar.production.currentPreset}`,`Style: ${posterGrammar.style}`,`Palette: ${posterGrammar.palette}`,`Composition: ${posterGrammar.composition}`,`Refine: ${posterGrammar.refinement.contrast}`]},{heading:'Presets',lines:rows},{heading:'Commands',lines:['`STYLEPRESET POSTERLAD_BOLD` apply preset.','`SAVEPRESET MyPreset` save current grammar as a custom preset.','`EXPORTPRESETJSON` export preset manifest.','Presets control CAD poster grammar, not Illustrator appearance stacks.']}]);
    log('STYLEPRESET: '+posterGrammar.production.currentPreset);return;
  }
  applyStylePreset(a);
}
function saveCurrentStylePreset(name=''){
  const key=String(name||prompt('Preset name','CUSTOM_PRESET')||'').trim().toUpperCase().replace(/[^A-Z0-9_\-]/g,'_');
  if(!key){log('SAVEPRESET: enter preset name');return}
  posterGrammar.stylePresets[key]={label:key.replace(/_/g,' '),style:posterGrammar.style,palette:posterGrammar.palette,composition:posterGrammar.composition,contrast:posterGrammar.refinement.contrast,density:posterGrammar.styles[posterGrammar.style]?.density||.42,createdAt:new Date().toISOString()};
  posterGrammar.production.currentPreset=key;
  log('SAVEPRESET: '+key+' saved');
}
function exportStylePresetManifest(){
  const payload={app:'iCAD',version:'V0.98',type:'poster-style-presets',createdAt:new Date().toISOString(),current:posterGrammar.production.currentPreset,style:posterGrammar.style,palette:posterGrammar.palette,composition:posterGrammar.composition,presets:posterGrammar.stylePresets};
  downloadText('iCAD_poster_style_presets_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.json',JSON.stringify(payload,null,2),'application/json');
  log('EXPORTPRESETJSON: style preset manifest exported');
}
function productionStatsForLayout(name){
  const lay=layouts.items[name],objs=(lay?.layoutObjects||[]).filter(o=>o&&o.source==='posterGrammar');
  const colors={};let filled=0;
  objs.forEach(o=>{const c=o.fillColor||o.color||'BYLAYER';colors[c]=(colors[c]||0)+1;if(o.fill||o.fillColor)filled++});
  return {name,objects:objs.length,filled,colors:Object.keys(colors),rating:posterGrammar.variantRatings[name]||0,note:posterGrammar.variantNotes[name]||''};
}
function posterProductionManager(){
  const names=productionLayoutNames();
  const rows=names.map((n,i)=>{const s=productionStatsForLayout(n);return `${i+1}. ${n} / rating ${s.rating} / objects ${s.objects} / colors ${s.colors.slice(0,5).join(', ')}`});
  showHelpPanel('iCAD V0.98 Poster Production Manager',[{heading:'Production Target',lines:[`Pack: ${posterGrammar.production.packName}`,`Preset: ${posterGrammar.production.currentPreset}`,`Min rating: ${posterGrammar.production.minRating}`,`Press ready: ${posterGrammar.production.pressReady?'YES':'NO'}`,`Layouts: ${names.length}`]},{heading:'Candidate Layouts',lines:rows.length?rows:['No variants yet. Use POSTERSET / POSTERREMIX first.']},{heading:'Commands',lines:['`STYLEPRESET POSTERLAD_BOLD` apply a production preset.','`PRINTPACK 4` build print pack from variants rated 4+.','`PROOFSHEET 4` build proof sheet for review.','`FINALIZEPOSTER` mark current layout as final / press-ready.','`EXPORTPACK` export print pack manifest.','`PRODUCTIONQA` run production QA.']}]);
  log(`PRODUCTIONMAN: ${names.length} candidate layout(s), pack ${posterGrammar.production.packName}`);
}
function makeProofSheet(minRating=posterGrammar.production.minRating||4){
  minRating=Math.max(0,Math.min(5,parseInt(minRating)||posterGrammar.production.minRating||4));
  const names=productionLayoutNames(minRating);
  if(!names.length){log('PROOFSHEET: no poster variants. Use POSTERSET first.');return}
  const oldSet=posterGrammar.lastSet,oldCols=posterGrammar.contactSheet.cols;
  posterGrammar.lastSet=names.slice();posterGrammar.contactSheet.cols=Math.min(4,Math.max(2,Math.ceil(Math.sqrt(names.length))));
  makeContactSheet(names.length);
  posterGrammar.contactSheet.cols=oldCols;posterGrammar.lastSet=oldSet;
  const oldName=posterGrammar.lastContactSheet,newName=posterGrammar.production.proofName||'Poster_ProofSheet';
  if(layouts.items[oldName]){layouts.items[newName]=layouts.items[oldName];layouts.items[newName].name=newName;delete layouts.items[oldName];layouts.current=newName;posterGrammar.lastContactSheet=newName;posterGrammar.production.lastProof=newName;applyActiveLayoutPaper();}
  addPosterProductionLabels('PROOF');
  log(`PROOFSHEET: ${names.length} candidate(s) arranged in ${newName}`);
}
function addPosterProductionLabels(mode='PROOF'){
  switchToLayoutSpace();
  const lay=getActiveLayout(),arr=currentLayoutObjects(),d=paperDims(),label=String(mode||posterGrammar.production.labelMode||'PROOF').toUpperCase();
  // Remove previous production labels on this layout.
  for(let i=arr.length-1;i>=0;i--)if(arr[i]&&arr[i].source==='productionLabel')arr.splice(i,1);
  const txt=`${label} / ${layouts.current} / ${posterGrammar.production.currentPreset} / ${new Date().toISOString().slice(0,10)}`;
  arr.push(applyDefaults({type:'text',p:{x:paper.margin||10,y:d.h-(paper.margin||10)*.45},text:txt,size:5,font:'Arial',align:'left',color:'#666666',lw:.15,layer:'DIM',source:'productionLabel'}));
  arr.push(applyDefaults({type:'text',p:{x:d.w-(paper.margin||10),y:d.h-(paper.margin||10)*.45},text:`rating ${posterGrammar.variantRatings[layouts.current]||'-'} / bleed ${paper.bleed}mm / ${plotStyleSummary()}`,size:5,font:'Arial',align:'right',color:'#666666',lw:.15,layer:'DIM',source:'productionLabel'}));
  draw();log(`POSTERLABELS: ${label} labels added to ${layouts.current}`);
}
function finalizePoster(label=''){
  switchToLayoutSpace();
  const lay=getActiveLayout();
  if(!lay.titleFields)lay.titleFields={...titleBlockDefaults};
  lay.titleFields.status='FINAL / PLOT READY';
  lay.titleFields.sheet=label||layouts.current;
  titleBlockDefaults.status='FINAL / PLOT READY';titleBlockDefaults.sheet=label||layouts.current;
  if(typeof applyPlotPreset==='function')applyPlotPreset('PRESS');
  plotStyle.profile='PRESS';plotStyle.mode=plotStyle.mode||'COLOR';plotStyle.hairline=false;plotStyle.minLineweight=Math.max(.08,plotStyle.minLineweight||.12);
  addPosterProductionLabels('FINAL');
  if(typeof updateTitleBlockObjects==='function')updateTitleBlockObjects();
  posterGrammar.production.lastPack=posterGrammar.production.lastPack||layouts.current;
  log(`FINALIZEPOSTER: ${layouts.current} marked FINAL / PRESS READY`);
}
function makePrintPack(minRating=posterGrammar.production.minRating||4){
  minRating=Math.max(0,Math.min(5,parseInt(minRating)||posterGrammar.production.minRating||4));
  posterGrammar.production.minRating=minRating;
  if(typeof applyPlotPreset==='function')applyPlotPreset('PRESS');
  plotStyle.profile='PRESS';plotSettings.cropMarks=true;plotSettings.registrationMarks=true;plotSettings.viewportFrame=false;
  const names=productionLayoutNames(minRating);
  if(!names.length){log('PRINTPACK: no variants. Use POSTERSET / CURATESET first.');return}
  const oldSet=posterGrammar.lastSet,oldCols=posterGrammar.contactSheet.cols;
  posterGrammar.lastSet=names.slice();posterGrammar.contactSheet.cols=Math.min(4,Math.max(2,Math.ceil(Math.sqrt(names.length))));
  makeContactSheet(names.length);
  posterGrammar.contactSheet.cols=oldCols;posterGrammar.lastSet=oldSet;
  const oldName=posterGrammar.lastContactSheet,newName=posterGrammar.production.packName||'Poster_PrintPack';
  if(layouts.items[oldName]){layouts.items[newName]=layouts.items[oldName];layouts.items[newName].name=newName;delete layouts.items[oldName];layouts.current=newName;posterGrammar.lastContactSheet=newName;posterGrammar.production.lastPack=newName;applyActiveLayoutPaper();}
  addPosterProductionLabels('PRINTPACK');
  productionQaPanel(false);
  log(`PRINTPACK: ${names.length} poster layout(s) packed into ${newName}`);
}
function printPackManifest(minRating=posterGrammar.production.minRating||4){
  const names=productionLayoutNames(minRating);
  const items=names.map((n,i)=>{const meta=layoutThumbnailMetadata(n);return {index:i+1,...meta}});
  return {app:'iCAD',version:'V0.98',manifestVersion:'0.84',type:'poster-print-pack-manifest',createdAt:new Date().toISOString(),packName:posterGrammar.production.packName,preset:posterGrammar.production.currentPreset,minRating,pressReady:posterGrammar.production.pressReady,style:posterGrammar.style,palette:posterGrammar.palette,composition:posterGrammar.composition,seed:posterGrammar.seed,plotStyle,plotSettings,paper,contactSheet:posterGrammar.lastContactSheet,proofSheet:posterGrammar.production.lastProof,thumbnailMetadata:items.map(i=>i.thumbnail),workflowQa:posterWorkflowQaReport(),items};
}
function exportPrintPackManifest(minRating=posterGrammar.production.minRating||4){
  const payload=printPackManifest(minRating);posterGrammar.production.lastManifest=payload.createdAt;
  downloadText('iCAD_poster_print_pack_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.json',JSON.stringify(payload,null,2),'application/json');
  log(`EXPORTPACK: ${payload.items.length} item(s) exported in print pack manifest`);
}
function productionQaPanel(show=true){
  const names=productionLayoutNames();const issues=[];
  if(!names.length)issues.push('no poster variants');
  if((paper.dpi||300)<300)issues.push('dpi below 300');
  if((paper.bleed||0)<3)issues.push('bleed below 3mm for press');
  if(posterGrammar.production.pressReady&&!plotSettings.cropMarks)issues.push('crop marks OFF');
  if(posterGrammar.production.pressReady&&!plotSettings.registrationMarks)issues.push('registration marks OFF');
  if(plotSettings.viewportFrame)issues.push('viewport frame ON for final output');
  const low=names.filter(n=>(posterGrammar.variantRatings[n]||0)<posterGrammar.production.minRating);
  if(posterGrammar.production.includeFavorites&&low.length===names.length&&names.length>1)issues.push('no rated favorites meet min rating');
  const lines=[issues.length?`Needs review: ${issues.join('; ')}`:'Ready: production QA passed.',`Candidates: ${names.length}`,`Preset: ${posterGrammar.production.currentPreset}`,`Paper: ${paper.name} ${paper.orientation} / ${paper.dpi}dpi / bleed ${paper.bleed}mm`,plotStyleSummary(),`Crop ${plotSettings.cropMarks?'ON':'OFF'} / Reg ${plotSettings.registrationMarks?'ON':'OFF'} / Frame ${plotSettings.viewportFrame?'ON':'OFF'}`];
  if(show)showHelpPanel('iCAD V0.98 Production QA', [{heading:'Result',lines},{heading:'Next Commands',lines:['`PRINTPACK 4` build final print pack.','`PROOFSHEET 4` build proof sheet.','`FINALIZEPOSTER` mark current layout final.','`EXPORTPACK` export print pack manifest.']}]);
  log(`PRODUCTIONQA: ${issues.length?issues.join('; '):'ready'} / ${names.length} candidate(s)`);
  return {issues,names};
}
function productionStatus(){const q=productionQaPanel(false);log(`PACKSTATUS: pack ${posterGrammar.production.packName}, preset ${posterGrammar.production.currentPreset}, candidates ${q.names.length}, issues ${q.issues.length}`)}

function posterReleaseState(){
  if(!posterGrammar.release)posterGrammar.release={seriesName:'iCAD Poster Series',edition:'OPEN EDITION',galleryName:'Poster_GallerySheet',archiveName:'Poster_ArchivePack',coverName:'Poster_ArchiveCover',catalogId:'ICAD-'+new Date().toISOString().slice(0,10).replace(/-/g,''),status:'DRAFT',lastGallery:'',lastArchive:'',lastManifest:'',releaseNotes:''};
  posterGrammar.release={seriesName:'iCAD Poster Series',edition:'OPEN EDITION',galleryName:'Poster_GallerySheet',archiveName:'Poster_ArchivePack',coverName:'Poster_ArchiveCover',catalogId:'ICAD-'+new Date().toISOString().slice(0,10).replace(/-/g,''),status:'DRAFT',lastGallery:'',lastArchive:'',lastManifest:'',releaseNotes:'',...posterGrammar.release};
  return posterGrammar.release;
}
function posterReleaseCandidates(minRating=posterGrammar.production.minRating||4){
  const names=productionLayoutNames(minRating).filter(n=>layouts.items[n]);
  const unique=[];names.forEach(n=>{if(!unique.includes(n)&&!/^Poster_(ContactSheet|ProofSheet|PrintPack|Curated|MatrixBoard|GallerySheet|ArchivePack|ArchiveCover)/.test(n))unique.push(n)});
  return unique.length?unique:names;
}
function setPosterSeriesName(name=''){
  const rel=posterReleaseState();const v=String(name||prompt('Series name',rel.seriesName)||'').trim();
  if(!v){log('SERIESNAME: enter a series name');return}
  rel.seriesName=v;sheetSet.name=v;titleBlockDefaults.project=v;log('SERIESNAME: '+v);
}
function setEditionLabel(label=''){
  const rel=posterReleaseState();const v=String(label||prompt('Edition label',rel.edition)||'').trim();
  if(!v){log('EDITIONLABEL: enter edition label');return}
  rel.edition=v;log('EDITIONLABEL: '+v);
}
function posterCatalogRows(minRating=posterGrammar.production.minRating||4){
  const rel=posterReleaseState();return posterReleaseCandidates(minRating).map((n,i)=>{const s=productionStatsForLayout(n);return `${String(i+1).padStart(2,'0')} / ${n} / ★${s.rating||'-'} / ${s.objects} objects / ${s.colors.length} colors / ${rel.edition}`});
}
function posterCatalogPanel(){
  const rel=posterReleaseState();const rows=posterCatalogRows();
  showHelpPanel('iCAD V0.98 Poster Catalog',[
    {heading:'Release',lines:[`Series: ${rel.seriesName}`,`Catalog ID: ${rel.catalogId}`,`Edition: ${rel.edition}`,`Status: ${rel.status}`,`Gallery: ${rel.lastGallery||'-'}`,`Archive: ${rel.lastArchive||'-'}`]},
    {heading:'Catalog Items',lines:rows.length?rows:['No release candidates yet. Use POSTERSET / RATEVARIANT / PRINTPACK first.']},
    {heading:'Commands',lines:['`SERIESNAME My Series` sets the release series name.','`GALLERYSHEET 4` builds a portfolio/gallery sheet from rated variants.','`ARCHIVEPACK 4` builds an archive pack board.','`EXPORTARCHIVE` exports release/archive manifest JSON.','`RELEASEQA` checks release readiness.']}
  ]);
  log(`CATALOG: ${rows.length} release candidate(s), ${rel.seriesName}`);
}
function makeGallerySheet(minRating=posterGrammar.production.minRating||4){
  const rel=posterReleaseState();minRating=Math.max(0,Math.min(5,parseInt(minRating)||posterGrammar.production.minRating||4));
  const names=posterReleaseCandidates(minRating);if(!names.length){log('GALLERYSHEET: no candidates. Use POSTERSET / RATEVARIANT first.');return}
  const oldSet=posterGrammar.lastSet,oldCols=posterGrammar.contactSheet.cols;
  posterGrammar.lastSet=names.slice();posterGrammar.contactSheet.cols=Math.min(4,Math.max(2,Math.ceil(Math.sqrt(names.length))));
  makeContactSheet(names.length);
  posterGrammar.contactSheet.cols=oldCols;posterGrammar.lastSet=oldSet;
  const oldName=posterGrammar.lastContactSheet,newName=rel.galleryName||'Poster_GallerySheet';
  if(layouts.items[oldName]){layouts.items[newName]=layouts.items[oldName];layouts.items[newName].name=newName;delete layouts.items[oldName];layouts.current=newName;rel.lastGallery=newName;posterGrammar.lastContactSheet=newName;applyActiveLayoutPaper();}
  addPosterProductionLabels('GALLERY');
  const arr=currentLayoutObjects(),d=paperDims();
  arr.push(applyDefaults({type:'text',p:{x:paper.margin||10,y:(paper.margin||10)*.9},text:rel.seriesName,size:8,font:'Arial',align:'left',color:'#111111',lw:.15,layer:'DIM',source:'releaseLabel'}));
  arr.push(applyDefaults({type:'text',p:{x:d.w-(paper.margin||10),y:(paper.margin||10)*.9},text:`${rel.catalogId} / ${rel.edition}`,size:5,font:'Arial',align:'right',color:'#666666',lw:.15,layer:'DIM',source:'releaseLabel'}));
  draw();log(`GALLERYSHEET: ${names.length} poster(s) arranged in ${newName}`);
}
function makeArchiveCover(){
  const rel=posterReleaseState();syncActiveLayoutPaper();
  const name=rel.coverName||'Poster_ArchiveCover';layouts.items[name]={name,paper:clonePaperState(),viewports:[],layoutObjects:[],titleFields:{...titleBlockDefaults,project:rel.seriesName,sheet:name,status:'ARCHIVE COVER'}};
  layouts.current=name;applyActiveLayoutPaper();switchToLayoutSpace(false);
  const arr=currentLayoutObjects(),d=paperDims(),m=paper.margin||10;
  arr.length=0;
  arr.push(applyDefaults({type:'rect',a:{x:m,y:m},b:{x:d.w-m,y:d.h-m},color:'#111111',lw:.5,linetype:'CONTINUOUS',layer:'DIM',source:'archiveCover'}));
  arr.push(applyDefaults({type:'text',p:{x:m*1.5,y:d.h*.36},text:rel.seriesName,size:14,font:'Arial',align:'left',color:'#111111',lw:.2,layer:'DIM',source:'archiveCover'}));
  arr.push(applyDefaults({type:'text',p:{x:m*1.5,y:d.h*.36+14},text:`${rel.catalogId} / ${rel.edition}`,size:6,font:'Arial',align:'left',color:'#555555',lw:.15,layer:'DIM',source:'archiveCover'}));
  arr.push(applyDefaults({type:'text',p:{x:m*1.5,y:d.h-m*2},text:`Generated by iCAD V0.98 / ${new Date().toISOString().slice(0,10)}`,size:5,font:'Arial',align:'left',color:'#777777',lw:.15,layer:'DIM',source:'archiveCover'}));
  rel.lastArchive=name;draw();log('ARCHIVECOVER: '+name+' created');
}
function makeArchivePack(minRating=posterGrammar.production.minRating||4){
  const rel=posterReleaseState();minRating=Math.max(0,Math.min(5,parseInt(minRating)||posterGrammar.production.minRating||4));
  makeGallerySheet(minRating);
  const gallery=rel.lastGallery||posterGrammar.lastContactSheet;
  makeArchiveCover();
  rel.lastArchive=rel.archiveName||'Poster_ArchivePack';rel.status='ARCHIVE READY';
  posterGrammar.production.lastPack=gallery||posterGrammar.production.lastPack;
  log(`ARCHIVEPACK: cover + gallery prepared; archive ${rel.lastArchive}, candidates ${posterReleaseCandidates(minRating).length}`);
}
function archiveManifest(minRating=posterGrammar.production.minRating||4){
  const rel=posterReleaseState();const items=posterReleaseCandidates(minRating).map((n,i)=>{const meta=layoutThumbnailMetadata(n);return {index:i+1,...meta,status:layouts.items[n]?.titleFields?.status||'',edition:rel.edition}});
  return {app:'iCAD',version:'V0.98',manifestVersion:'0.84',type:'poster-release-archive-manifest',createdAt:new Date().toISOString(),seriesName:rel.seriesName,catalogId:rel.catalogId,edition:rel.edition,status:rel.status,gallerySheet:rel.lastGallery,archivePack:rel.lastArchive,cover:rel.coverName,production:posterGrammar.production,style:posterGrammar.style,palette:posterGrammar.palette,composition:posterGrammar.composition,seed:posterGrammar.seed,plotStyle,plotSettings,paper,refinement:releaseManifestRefinement(minRating),items};
}
function exportArchiveManifest(minRating=posterGrammar.production.minRating||4){
  const rel=posterReleaseState(),payload=archiveManifest(minRating);rel.lastManifest=payload.createdAt;rel.status='MANIFEST EXPORTED';
  downloadText('iCAD_poster_release_archive_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.json',JSON.stringify(payload,null,2),'application/json');
  log(`EXPORTARCHIVE: ${payload.items.length} item(s), ${rel.seriesName}`);
}
function releaseQaPanel(show=true){
  const rel=posterReleaseState(),prod=productionQaPanel(false),names=posterReleaseCandidates();const issues=[];
  if(!rel.seriesName||rel.seriesName==='iCAD Poster Series')issues.push('series name still generic');
  if(!names.length)issues.push('no release candidates');
  if(!rel.lastGallery)issues.push('gallery sheet not generated');
  if(!rel.lastArchive)issues.push('archive pack not generated');
  if(!rel.lastManifest)issues.push('archive manifest not exported');
  if(prod.issues.length)issues.push('production QA: '+prod.issues.join(', '));
  const lines=[issues.length?`Needs review: ${issues.join('; ')}`:'Ready: release/archive QA passed.',`Series: ${rel.seriesName}`,`Catalog ID: ${rel.catalogId}`,`Edition: ${rel.edition}`,`Candidates: ${names.length}`,`Gallery: ${rel.lastGallery||'-'}`,`Archive: ${rel.lastArchive||'-'}`,`Manifest: ${rel.lastManifest||'-'}`];
  if(show)showHelpPanel('iCAD V0.98 Release QA',[{heading:'Result',lines},{heading:'Next Commands',lines:['`SERIESNAME My Series` set final name.','`GALLERYSHEET 4` make portfolio comparison sheet.','`ARCHIVEPACK 4` create archive cover + gallery.','`EXPORTARCHIVE` export release manifest.']}]);
  log(`RELEASEQA: ${issues.length?issues.join('; '):'ready'} / ${names.length} candidate(s)`);
  return {issues,names};
}
function posterReleaseManager(){
  const rel=posterReleaseState(),rows=posterCatalogRows();
  showHelpPanel('iCAD V0.98 Poster Release Manager',[
    {heading:'Release State',lines:[`Series: ${rel.seriesName}`,`Catalog ID: ${rel.catalogId}`,`Edition: ${rel.edition}`,`Status: ${rel.status}`,`Gallery: ${rel.lastGallery||'-'}`,`Archive: ${rel.lastArchive||'-'}`,`Manifest: ${rel.lastManifest||'-'}`]},
    {heading:'Release Items',lines:rows.length?rows:['No release candidates yet.']},
    {heading:'Commands',lines:['`CATALOG` opens release catalog.','`SERIESNAME name` names the poster series.','`EDITIONLABEL OPEN EDITION` sets edition label.','`GALLERYSHEET 4` creates portfolio sheet.','`ARCHIVEPACK 4` creates archive cover/gallery state.','`EXPORTARCHIVE` exports release manifest.','`RELEASEQA` checks readiness.']}
  ]);
  log(`RELEASEMAN: ${rows.length} item(s), ${rel.status}`);
}


function packageIndexState(){
  if(!posterGrammar.packageIndex)posterGrammar.packageIndex={lastHTMLGallery:'',lastPackageIndex:'',lastPackageJSON:'',lastWorkflowQA:'',htmlGalleryName:'index.html',readmeName:'README_iCAD_Package.md',manifestName:'package_manifest.json'};
  posterGrammar.packageIndex={lastHTMLGallery:'',lastPackageIndex:'',lastPackageJSON:'',lastWorkflowQA:'',htmlGalleryName:'index.html',readmeName:'README_iCAD_Package.md',manifestName:'package_manifest.json',...posterGrammar.packageIndex};
  return posterGrammar.packageIndex;
}
function layoutThumbnailMetadata(name){
  const lay=layouts.items[name]||{},p=lay.paper||paper,s=productionStatsForLayout(name),lo=lay.layoutObjects||[];
  const bboxInfo=lo.length?lo.map(bbox).reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)})):null;
  return {name,rating:s.rating,note:s.note,objectCount:s.objects,layoutObjectCount:lo.length,filled:s.filled,colors:s.colors.slice(0,12),paper:p.name,orientation:p.orientation,thumbnail:{kind:'metadata-placeholder',source:'layout-objects',swatches:s.colors.slice(0,8),bbox:bboxInfo}};
}
function posterWorkflowQaReport(){
  const rel=posterReleaseState(),pkg=packageIndexState(),names=posterVariantNames(),candidates=posterReleaseCandidates(posterGrammar.production.minRating||4);
  const checks=[
    ['MAKEPOSTER',typeof makePoster==='function'],['POSTERSET',typeof makePosterSet==='function'],['CONTACTSHEET',typeof makeContactSheet==='function'],['CURATESET',typeof curatePosterSet==='function'],['PRINTPACK',typeof makePrintPack==='function'],['GALLERYSHEET',typeof makeGallerySheet==='function'],['ARCHIVEPACK',typeof makeArchivePack==='function'],['EXPORTARCHIVE',typeof exportArchiveManifest==='function'],['EXPORTGALLERYHTML',typeof exportGalleryHTML==='function'],['PACKAGEINDEX',typeof exportPackageIndex==='function'],['SAVEJSON',typeof saveDraftJSON==='function'],['AUTOSAVE',typeof autosavePayload==='function'],['PNG/JPG',typeof exportPaperPNG==='function'&&typeof exportPaperJPG==='function'],['SVG/DXF',typeof exportSVG==='function'&&typeof exportDXF==='function']
  ];
  const missing=checks.filter(x=>!x[1]).map(x=>x[0]);
  const payload=drawingPayload(),pg=(payload.settings&&payload.settings.posterGrammar)||{};
  const requiredPersist=['variantRatings','variantNotes','production','release','packageIndex','stylePresets','curation','refinement','contactSheet','palettes','composition','palette','style'];
  const missingPersist=requiredPersist.filter(k=>pg[k]===undefined);
  const issues=[]; const warnings=[];
  if(missing.length)issues.push('missing command functions: '+missing.join(', '));
  if(missingPersist.length)issues.push('JSON persistence missing: '+missingPersist.join(', '));
  if(!names.length)warnings.push('no poster variants yet; run POSTERSET 12 for end-to-end workflow test');
  if(names.length&&!Object.keys(posterGrammar.variantRatings||{}).length)warnings.push('variants exist but ratings are empty; run RATEVARIANT / FAVORITE');
  if(candidates.length&&!posterGrammar.production.lastPack)warnings.push('release candidates exist but PRINTPACK not generated');
  if(!rel.lastGallery)warnings.push('gallery sheet not generated');
  if(!rel.lastArchive)warnings.push('archive pack not generated');
  if(!rel.lastManifest)warnings.push('archive manifest not exported');
  return {version:'V0.98',testedAt:new Date().toISOString(),checks:checks.map(([name,pass])=>({name,pass})),issues,warnings,workflow:{variants:names.length,candidates:candidates.length,currentLayout:layouts.current,seriesName:rel.seriesName,edition:rel.edition,productionPack:posterGrammar.production.lastPack||'',gallerySheet:rel.lastGallery||'',archivePack:rel.lastArchive||'',archiveManifest:rel.lastManifest||'',htmlGallery:pkg.lastHTMLGallery||'',packageIndex:pkg.lastPackageIndex||'',packageJSON:pkg.lastPackageJSON||''},persistence:{version:payload.version,posterGrammarKeys:Object.keys(pg),autosaveVersion:autosavePayload().version},exports:{json:true,autosave:true,png:typeof exportPaperPNG==='function',jpg:typeof exportPaperJPG==='function',svg:typeof exportSVG==='function',dxf:typeof exportDXF==='function'}};
}
function posterWorkflowQaPanel(){
  const r=posterWorkflowQaReport();packageIndexState().lastWorkflowQA=r.testedAt;
  const checkLines=r.checks.map(c=>`${c.pass?'PASS':'FAIL'} / ${c.name}`);
  showHelpPanel('iCAD V0.98 Poster Workflow QA',[
    {heading:'Result',lines:[r.issues.length?`Needs fix: ${r.issues.join('; ')}`:'Core command functions and persistence fields are present.',r.warnings.length?`Warnings: ${r.warnings.join('; ')}`:'No workflow warnings for current state.']},
    {heading:'Workflow State',lines:[`Variants: ${r.workflow.variants}`,`Candidates: ${r.workflow.candidates}`,`Current Layout: ${r.workflow.currentLayout}`,`Series: ${r.workflow.seriesName}`,`Gallery: ${r.workflow.gallerySheet||'-'}`,`Archive: ${r.workflow.archivePack||'-'}`,`HTML Gallery: ${r.workflow.htmlGallery||'-'}`]},
    {heading:'Command Smoke Test',lines:checkLines},
    {heading:'Recommended Sequence',lines:['`MAKEPOSTER` → `POSTERSET 12` → `RATEVARIANT 3 5` → `CONTACTSHEET` → `CURATESET 4` → `PRINTPACK 4` → `GALLERYSHEET 4` → `ARCHIVEPACK 4` → `EXPORTARCHIVE` → `EXPORTGALLERYHTML` → `PACKAGEINDEX`']}
  ]);
  log(`POSTERFLOWQA: ${r.issues.length?'issues '+r.issues.length:'pass'} / warnings ${r.warnings.length}`);
  return r;
}
function releaseManifestRefinement(minRating=posterGrammar.production.minRating||4){
  const names=posterReleaseCandidates(minRating),qa=posterWorkflowQaReport();
  return {manifestVersion:'0.84',pass:'Stabilization / Poster Workflow QA / HTML Gallery Pack',qa:{issues:qa.issues,warnings:qa.warnings,checkedAt:qa.testedAt},thumbnailMetadata:names.map(layoutThumbnailMetadata),htmlGalleryCommand:'EXPORTGALLERYHTML',packageIndexCommand:'PACKAGEINDEX',packageManifestCommand:'EXPORTPACKAGEJSON'};
}
function galleryHtmlDocument(minRating=posterGrammar.production.minRating||4){
  const rel=posterReleaseState(),names=posterReleaseCandidates(minRating),qa=posterWorkflowQaReport(),items=names.map(layoutThumbnailMetadata),esc=svgEsc;
  const cards=items.map((it,i)=>`<article class="card"><div class="thumb">${(it.colors.length?it.colors:['#222']).slice(0,6).map(c=>`<span style="background:${esc(c)}"></span>`).join('')}</div><h2>${String(i+1).padStart(2,'0')} ${esc(it.name)}</h2><p>★ ${it.rating||'-'} · ${it.objectCount} poster objects · ${it.colors.length} colors</p><p>${esc(it.paper)} / ${esc(it.orientation)} / ${esc(it.note||'')}</p></article>`).join('\n');
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(rel.seriesName)} - iCAD Gallery</title><style>body{margin:0;background:#111;color:#eee;font:14px/1.5 Arial,'Microsoft JhengHei',sans-serif}header{padding:32px 36px;border-bottom:1px solid #333}h1{margin:0 0 6px;font-size:28px}.meta{color:#aaa}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:18px;padding:24px 36px}.card{background:#1b1b1b;border:1px solid #333;padding:14px}.card h2{font-size:15px;margin:10px 0 4px}.card p{margin:3px 0;color:#bbb}.thumb{height:130px;display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:1fr;border:1px solid #444;background:#000}.thumb span{display:block}.qa{padding:0 36px 32px;color:#999;font-size:12px}

/* V0.98 Toolbar Rail Restore / Seam Stabilization + Grammar DB Foundation
   Restore visible side rail panels after V0.98 over-darkened empty rail background. */
:root{--side:#344357;--side2:#2e3c4e;--sideEdge:#1b2633;--canvas:#000}
.app{background:#111820}
.classicbar{border-bottom:1px solid #111820;box-shadow:0 1px 0 rgba(255,255,255,.05)}
.main{grid-template-columns:60px 1fr 62px;background:var(--side);border-top:0;column-gap:0}
.side{background:linear-gradient(180deg,var(--side),var(--side2));grid-template-columns:23px 1px 23px;grid-auto-rows:22px;gap:2px;padding:3px 4px 4px 4px;overflow:hidden;box-shadow:inset 0 1px rgba(255,255,255,.05)}
.left{border-right:1px solid var(--sideEdge)}
.right{border-left:1px solid var(--sideEdge)}
.tool{width:22px;height:22px;min-width:22px;font-size:12px;background:linear-gradient(#43566f,#34475e);border-color:#657f9d;box-shadow:inset 0 1px rgba(255,255,255,.10),0 0 0 1px rgba(0,0,0,.18)}
.tool.off{opacity:.82;background:linear-gradient(#3c4d63,#304054)}
.vsep{grid-row:1 / span 90;background:rgba(196,220,244,.24);opacity:.62}
.canvasWrap{background:#000;border-left:1px solid #05080c;border-right:1px solid #05080c}
.compact-tools .main{grid-template-columns:56px 1fr 58px;background:var(--side)}
.compact-tools .side{background:linear-gradient(180deg,var(--side),var(--side2));grid-template-columns:21px 1px 21px;grid-auto-rows:20px;gap:1px;padding:3px 4px 4px 4px}
.compact-tools .tool{width:20px;height:20px;min-width:20px;font-size:11px}
.ultra-compact-tools .main{grid-template-columns:52px 1fr 54px;background:var(--side)}
.ultra-compact-tools .side{background:linear-gradient(180deg,#324154,#2a3748);grid-template-columns:19px 1px 19px;grid-auto-rows:18px;gap:1px;padding:2px 4px 4px 4px}
.ultra-compact-tools .tool{width:18px;height:18px;min-width:18px;font-size:10px}



/* V0.98 Package-Only Delivery / Handoff Rule Integration
   Goal: closer AutoCAD-like compact rails without changing the left/right tool architecture. */
:root{--title:#202833;--menu:#222a33;--tb:#334153;--side:#344357;--side2:#2d3b4d;--sideEdge:#182332;--canvas:#000}
html,body{font:11px/1.20 Arial,"Microsoft JhengHei",sans-serif}
.app{grid-template-rows:23px 21px 24px 1fr 45px 23px;background:#111820}
.titlebar{height:23px;grid-template-columns:170px 1fr 158px;padding:0 5px}
.a-logo{font-size:18px}.doc-title{font-size:12px}.titlebtn{height:19px;min-width:22px;font-size:11px}.titlebtn.primary{min-width:34px}
.menubar{height:21px;gap:19px;padding:0 7px;font-size:11px}
.classicbar{height:24px;min-height:24px;max-height:24px;padding:2px 4px;gap:2px;overflow:hidden}
.group{height:20px;gap:2px;padding-right:5px;margin-right:3px}
.ico,.drop,.colorchip{height:20px;min-height:20px;font-size:11px}.ico{width:20px;min-width:20px}.drop{min-width:96px;padding:0 4px}.drop.narrow{min-width:45px}.chip{width:12px;height:12px}
.main{grid-template-columns:54px 1fr 54px;background:var(--side);border-top:0;column-gap:0}
.side{background:linear-gradient(180deg,var(--side),var(--side2));grid-template-columns:20px 1px 20px;grid-auto-rows:20px;gap:1px;padding:2px 3px 3px 3px;align-content:start;overflow:hidden;box-shadow:inset 0 1px rgba(255,255,255,.05)}
.left{border-right:1px solid var(--sideEdge)}.right{border-left:1px solid var(--sideEdge)}
.tool{width:20px;height:20px;min-width:20px;font-size:10.5px;line-height:1;background:linear-gradient(#43566f,#34475e);border-color:#66809d;box-shadow:inset 0 1px rgba(255,255,255,.10),0 0 0 1px rgba(0,0,0,.18)}
.tool span{display:block;transform:translateY(-.2px)}
.tool.off{opacity:.76;background:linear-gradient(#3b4c62,#2f3f52)}
.vsep{grid-row:1 / span 110;background:rgba(196,220,244,.22);opacity:.52}
.canvasWrap{background:#000;border-left:1px solid #05080c;border-right:1px solid #05080c}
.command{grid-template-rows:23px 22px}.cmdhist{padding:0 6px}.cmdrow{padding:1px 5px}.cmdinput{height:18px}.status{height:23px;padding:2px 4px}.layouttab,.toggle{height:18px;font-size:10.5px}.toggle{min-width:30px}.coord{font-size:11px}
.ucs{bottom:20px;transform:scale(.82);transform-origin:left bottom}.note{right:8px;top:7px;padding:2px 7px}.badge{right:6px;bottom:6px;padding:1px 5px}
.compact-tools .main{grid-template-columns:52px 1fr 52px}.compact-tools .side{grid-template-columns:19px 1px 19px;grid-auto-rows:19px;gap:1px;padding:2px 3px 3px 3px}.compact-tools .tool{width:19px;height:19px;min-width:19px;font-size:10px}.compact-tools .classicbar{height:23px;min-height:23px;max-height:23px}.compact-tools .ico,.compact-tools .drop,.compact-tools .colorchip{height:19px}.compact-tools .ico{width:19px;min-width:19px}
.ultra-compact-tools .main{grid-template-columns:48px 1fr 48px}.ultra-compact-tools .side{grid-template-columns:18px 1px 18px;grid-auto-rows:18px;gap:1px;padding:1px 2px 2px 2px}.ultra-compact-tools .tool{width:18px;height:18px;min-width:18px;font-size:9.5px}.ultra-compact-tools .classicbar{height:22px;min-height:22px;max-height:22px}.ultra-compact-tools .ico,.ultra-compact-tools .drop,.ultra-compact-tools .colorchip{height:18px}.ultra-compact-tools .ico{width:18px;min-width:18px}



/* V0.98 CAD Stability Jump / AutoCAD Density Calibration Pass
   Density calibration uses AutoCAD screenshot SVG only as a dimensional ruler:
   side rails 57/60px, button cell 23px, top tool row 23px, command 46px.
   No icon or brand copying. HTML remains package-only. */
.app{grid-template-rows:24px 19px 23px 1fr 46px 26px;background:#07090d}
.titlebar{height:24px;grid-template-columns:62px minmax(0,1fr) 124px;padding:0 4px;background:#202833;overflow:hidden}
.brand{gap:4px}.home-logo{width:23px;height:21px;min-width:23px;border:1px solid #61738a;background:#334153;color:#eaf3ff;border-radius:2px;font-size:14px;line-height:1;display:grid;place-items:center;padding:0}.home-logo:hover{background:#587393;border-color:#9ccdf6}.brand-caret{font-size:11px;color:#d9e7f5}
.a-logo{display:none}.doc-title{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.menubar{height:19px;line-height:19px;gap:clamp(8px,1.1vw,18px);padding:0 7px;font-size:11px;white-space:nowrap;overflow:hidden}
.menubar span{line-height:19px}
.classicbar{height:23px;min-height:23px;max-height:23px;padding:1px 4px;gap:2px;background:#334153;border-bottom:1px solid #101820}
.classicbar .group{height:21px;gap:2px;padding-right:5px;margin-right:3px}
.ico,.drop,.colorchip{height:20px;min-height:20px}.ico{width:20px;min-width:20px;font-size:11px}.drop{min-width:92px;font-size:11px}.drop.narrow{min-width:43px}.chip{width:12px;height:12px}
.main{grid-template-columns:57px minmax(0,1fr) 60px;background:#000;column-gap:0;border-top:4px solid #0a0f16}
.side{background:transparent;grid-template-columns:23px 5px 23px;grid-auto-rows:23px;gap:0;padding:0 3px 0 3px;align-content:start;overflow:hidden;box-shadow:none;border:0}
.left{border-right:1px solid #111923}.right{border-left:1px solid #111923}
.side .tool{width:21px;height:21px;min-width:21px;margin:1px;align-self:start;justify-self:start;font-size:10.5px;background:linear-gradient(#43566f,#34475e);border-color:#6b83a0;box-shadow:inset 0 1px rgba(255,255,255,.12),0 0 0 1px rgba(0,0,0,.22)}
.side .tool.off{opacity:.78;background:linear-gradient(#3b4c62,#2f3f52)}
.vsep{grid-column:2;width:1px;margin-left:2px;grid-row:1 / span 23;background:rgba(196,220,244,.28);opacity:.55;align-self:start}
.canvasWrap{border-left:1px solid #05080c;border-right:1px solid #05080c;background:#000}
.command{grid-template-rows:23px 23px}.cmdhist{padding:0 7px}.cmdinput{height:18px}.status{height:26px;padding:3px 5px}.layouttab,.toggle{height:19px;font-size:10.5px}.coord{font-size:11px}
.compact-tools .main{grid-template-columns:55px minmax(0,1fr) 58px}.compact-tools .side{grid-template-columns:22px 4px 22px;grid-auto-rows:22px;padding:0 3px}.compact-tools .side .tool{width:20px;height:20px;min-width:20px;font-size:10px}.compact-tools .vsep{grid-row:1 / span 23}
.ultra-compact-tools .main{grid-template-columns:51px minmax(0,1fr) 53px}.ultra-compact-tools .side{grid-template-columns:20px 3px 20px;grid-auto-rows:20px;padding:0 3px}.ultra-compact-tools .side .tool{width:18px;height:18px;min-width:18px;font-size:9px}.ultra-compact-tools .vsep{grid-row:1 / span 23;margin-left:1px}
.pickbox{width:10px;height:10px;transform:translate(-5px,-5px)}
.note{top:8px;right:8px}.badge{right:6px;bottom:6px}
@media (max-width:940px){.main{grid-template-columns:51px minmax(0,1fr) 53px}.side{grid-template-columns:20px 3px 20px;grid-auto-rows:20px;padding:0 3px}.side .tool{width:18px;height:18px;min-width:18px;font-size:9px}}



/* V0.98.4 Unified CAD Shell / Toolbar Metrics Hotfix
   User rule: toolbar layer uses square cells.
   - horizontal single-row toolbar height follows one vertical toolbar column metric
   - top / left / right toolbar buttons share the same visual size
   - left and right double rails are equal width
   - titlebar and menubar keep AutoCAD-like separate heights, but retain complete background bands */
:root{
  --icad-toolbar-cell:23px;
  --icad-toolbar-button:21px;
  --icad-toolbar-gap:5px;
  --icad-toolbar-pad-x:3px;
  --icad-rail-total:57px;
  --icad-title-h:24px;
  --icad-menu-h:19px;
  --icad-toolbar-h:25px;
  --icad-command-h:46px;
  --icad-status-h:26px;
  --icad-shell-top:#202833;
  --icad-shell-menu:#222a33;
  --icad-shell-toolbar:#334153;
  --icad-shell-rail:#344357;
  --icad-shell-rail2:#2d3b4d;
  --icad-shell-line:#162232;
}
.app{grid-template-rows:var(--icad-title-h) var(--icad-menu-h) var(--icad-toolbar-h) 1fr var(--icad-command-h) var(--icad-status-h);background:#07090d}
.titlebar{height:var(--icad-title-h);grid-template-columns:70px minmax(0,1fr) 70px;background:var(--icad-shell-top);border-bottom:1px solid #0f1824;padding:0 4px;overflow:hidden}
.home-logo,.titlebtn.primary{width:32px;height:20px;min-width:32px;padding:0;border:1px solid #61738a;background:#334153;color:#eaf3ff;border-radius:2px;display:grid;place-items:center}
.menubar{height:var(--icad-menu-h);line-height:var(--icad-menu-h);gap:clamp(13px,1.45vw,23px);padding:0 9px;background:var(--icad-shell-menu);border-bottom:1px solid #111820;font-size:11.5px;letter-spacing:.05px;white-space:nowrap;overflow:hidden;flex-wrap:nowrap}
.menubar span{height:var(--icad-menu-h);line-height:var(--icad-menu-h);flex:0 0 auto;white-space:nowrap}
.classicbar{height:var(--icad-toolbar-h);min-height:var(--icad-toolbar-h);max-height:var(--icad-toolbar-h);padding:1px 4px;gap:2px;overflow:hidden;background:linear-gradient(180deg,#35455a,#304054);border-top:1px solid rgba(255,255,255,.08);border-bottom:1px solid var(--icad-shell-line);box-shadow:inset 0 1px rgba(255,255,255,.07),0 1px 0 rgba(0,0,0,.55)}
.classicbar .group{height:var(--icad-toolbar-button);gap:2px;padding-right:5px;margin-right:3px;align-items:center;border-right:1px solid rgba(255,255,255,.22)}
.classicbar .group:last-child{border-right:0;margin-right:0;padding-right:0}
.classicbar .ico,.classicbar .drop,.classicbar .colorchip{height:var(--icad-toolbar-button);min-height:var(--icad-toolbar-button);font-size:11px;line-height:1}
.classicbar .ico{width:var(--icad-toolbar-button);min-width:var(--icad-toolbar-button)}
.classicbar .drop{min-width:96px;padding:0 5px}
.classicbar .drop.narrow{min-width:45px}
.classicbar .colorchip{padding:0 4px;align-items:center}
.classicbar .chip{width:12px;height:12px}
.main{grid-template-columns:var(--icad-rail-total) minmax(0,1fr) var(--icad-rail-total);background:linear-gradient(90deg,var(--icad-shell-rail) 0 var(--icad-rail-total),#000 var(--icad-rail-total),#000 calc(100% - var(--icad-rail-total)),var(--icad-shell-rail) calc(100% - var(--icad-rail-total)));border-top:0;column-gap:0}
.side{background:linear-gradient(180deg,var(--icad-shell-rail),var(--icad-shell-rail2));grid-template-columns:var(--icad-toolbar-cell) var(--icad-toolbar-gap) var(--icad-toolbar-cell);grid-auto-rows:var(--icad-toolbar-cell);gap:0;padding:2px var(--icad-toolbar-pad-x) 3px var(--icad-toolbar-pad-x);align-content:start;overflow:hidden;border-top:1px solid rgba(255,255,255,.06);box-shadow:inset 0 1px rgba(255,255,255,.055)}
.left{border-right:1px solid #172231}.right{border-left:1px solid #172231}
.side .tool{width:var(--icad-toolbar-button);height:var(--icad-toolbar-button);min-width:var(--icad-toolbar-button);margin:1px;align-self:start;justify-self:start;font-size:10.5px;line-height:1;background:linear-gradient(#43566f,#34475e);border-color:#6b83a0;box-shadow:inset 0 1px rgba(255,255,255,.12),0 0 0 1px rgba(0,0,0,.22)}
.side .tool.off{opacity:.80;background:linear-gradient(#3b4c62,#2f3f52)}
.vsep{grid-column:2;width:1px;margin-left:2px;grid-row:1 / span 120;background:rgba(196,220,244,.22);opacity:.58;align-self:stretch}
.canvasWrap{border-top:1px solid #05080c;border-left:1px solid #05080c;border-right:1px solid #05080c;background:#000}
.command{height:var(--icad-command-h);grid-template-rows:23px 23px}.status{height:var(--icad-status-h);padding:3px 5px}.status #POLAR,.status #OTRACK{min-width:46px}.status #OSNAP{min-width:58px}
.compact-tools .classicbar{height:24px;min-height:24px;max-height:24px;padding:1px 4px}
.compact-tools .classicbar .ico,.compact-tools .classicbar .drop,.compact-tools .classicbar .colorchip{height:20px;min-height:20px}.compact-tools .classicbar .ico{width:20px;min-width:20px}.compact-tools .main{grid-template-columns:53px minmax(0,1fr) 53px;background:linear-gradient(90deg,var(--icad-shell-rail) 0 53px,#000 53px,#000 calc(100% - 53px),var(--icad-shell-rail) calc(100% - 53px))}.compact-tools .side{grid-template-columns:21px 5px 21px;grid-auto-rows:21px;padding:2px 3px 3px}.compact-tools .side .tool{width:19px;height:19px;min-width:19px;font-size:10px}
.ultra-compact-tools .classicbar{height:22px;min-height:22px;max-height:22px;padding:1px 3px}.ultra-compact-tools .classicbar .ico,.ultra-compact-tools .classicbar .drop,.ultra-compact-tools .classicbar .colorchip{height:18px;min-height:18px}.ultra-compact-tools .classicbar .ico{width:18px;min-width:18px}.ultra-compact-tools .main{grid-template-columns:49px minmax(0,1fr) 49px;background:linear-gradient(90deg,#324154 0 49px,#000 49px,#000 calc(100% - 49px),#324154 calc(100% - 49px))}.ultra-compact-tools .side{grid-template-columns:20px 3px 20px;grid-auto-rows:20px;padding:1px 3px 2px}.ultra-compact-tools .side .tool{width:18px;height:18px;min-width:18px;font-size:9px}.ultra-compact-tools .status #OSNAP{min-width:48px}.ultra-compact-tools .status #OTRACK,.ultra-compact-tools .status #POLAR{min-width:38px;font-size:9px}
@media (max-width:940px){.main{grid-template-columns:49px minmax(0,1fr) 49px;background:linear-gradient(90deg,#324154 0 49px,#000 49px,#000 calc(100% - 49px),#324154 calc(100% - 49px))}.side{grid-template-columns:20px 3px 20px;grid-auto-rows:20px;padding:1px 3px 2px}.side .tool{width:18px;height:18px;min-width:18px;font-size:9px}.classicbar{height:22px;min-height:22px;max-height:22px;padding:1px 3px}.classicbar .ico,.classicbar .drop,.classicbar .colorchip{height:18px;min-height:18px}.classicbar .ico{width:18px;min-width:18px}.titlebar{grid-template-columns:40px minmax(0,1fr) 40px}.home-logo,.titlebtn.primary{width:30px;min-width:30px;height:19px}.menubar{gap:10px;font-size:10.5px;padding:0 6px}}

</style></head><body><header><h1>${esc(rel.seriesName)}</h1><div class="meta">${esc(rel.catalogId)} · ${esc(rel.edition)} · iCAD V0.98 · ${new Date().toISOString().slice(0,10)}</div></header><main class="grid">${cards||'<p>No release candidates. Run POSTERSET / RATEVARIANT / GALLERYSHEET first.</p>'}</main><section class="qa">Workflow QA: ${qa.issues.length?'Issues: '+esc(qa.issues.join('; ')):'PASS'}${qa.warnings.length?' / Warnings: '+esc(qa.warnings.join('; ')):''}</section>














<!-- iCAD TRIM & EXTEND AutoCAD Alignment v0.1 | Parent SHA-256 270077213f5f3ae3e3bc60b6823e447d61a280b39a0a4fb043284e898165be2a | MASTER_GRID_RUNTIME_DELTA=0 | GEOMETRY_BRAIN_DELTA=0 -->




</body></html>`;
}
function exportGalleryHTML(minRating=posterGrammar.production.minRating||4){
  const pkg=packageIndexState(),rel=posterReleaseState(),html=galleryHtmlDocument(minRating),ts=new Date().toISOString();
  pkg.lastHTMLGallery=ts;rel.status=rel.status==='DRAFT'?'HTML GALLERY EXPORTED':rel.status;
  downloadText(pkg.htmlGalleryName||'index.html',html,'text/html');
  log(`EXPORTGALLERYHTML: ${posterReleaseCandidates(minRating).length} item(s) exported to ${pkg.htmlGalleryName||'index.html'}`);
}
function packageIndexPayload(minRating=posterGrammar.production.minRating||4){
  const rel=posterReleaseState(),pkg=packageIndexState(),qa=posterWorkflowQaReport(),items=posterReleaseCandidates(minRating).map(layoutThumbnailMetadata);
  return {app:'iCAD',version:'V0.98',type:'poster-package-index',createdAt:new Date().toISOString(),seriesName:rel.seriesName,catalogId:rel.catalogId,edition:rel.edition,status:rel.status,minRating,files:{htmlGallery:pkg.htmlGalleryName,readme:pkg.readmeName,packageManifest:pkg.manifestName,archiveManifest:'iCAD_poster_release_archive_*.json',printPackManifest:'iCAD_poster_print_pack_*.json'},commands:['POSTERFLOWQA','EXPORTARCHIVE','EXPORTGALLERYHTML','PACKAGEINDEX','EXPORTPACKAGEJSON'],workflowQa:qa,items};
}
function packageIndexMarkdown(payload){
  const lines=[];lines.push(`# ${payload.seriesName}`,'',`Catalog: ${payload.catalogId}`,`Edition: ${payload.edition}`,`Generated by iCAD ${payload.version} at ${payload.createdAt}`,'',`Status: ${payload.status}`,'',`Workflow QA: ${payload.workflowQa.issues.length?'Needs fix - '+payload.workflowQa.issues.join('; '):'PASS'}`);if(payload.workflowQa.warnings.length)lines.push(`Warnings: ${payload.workflowQa.warnings.join('; ')}`);lines.push('','## Files',...Object.entries(payload.files).map(([k,v])=>`- ${k}: ${v}`),'','## Commands',...payload.commands.map(c=>`- \`${c}\``),'','## Items');payload.items.forEach(it=>lines.push(`- ${it.name}: rating ${it.rating||'-'}, ${it.objectCount} poster objects, ${it.colors.length} colors, ${it.paper} ${it.orientation}`));return lines.join('\n');
}
function exportPackageIndex(kind='md',minRating=posterGrammar.production.minRating||4){
  const pkg=packageIndexState(),payload=packageIndexPayload(minRating),isJson=String(kind||'md').toLowerCase()==='json',ts=new Date().toISOString();
  if(isJson){pkg.lastPackageJSON=ts;downloadText(pkg.manifestName||'package_manifest.json',JSON.stringify(payload,null,2),'application/json');log(`EXPORTPACKAGEJSON: ${payload.items.length} item(s) package manifest exported`);return}
  pkg.lastPackageIndex=ts;downloadText(pkg.readmeName||'README_iCAD_Package.md',packageIndexMarkdown(payload),'text/markdown');log(`PACKAGEINDEX: ${payload.items.length} item(s) README/package index exported`);
}

function drawingPayload(){
  syncActiveLayoutPaper();
  return {app:'iCAD',version:'V0.98',savedAt:new Date().toISOString(),view:safeCloneForSave(view),flags:{GRID:!!flags.GRID,SNAP:!!flags.SNAP,ORTHO:!!flags.ORTHO},state:safeCloneForSave(state),spaces:{currentSpace,viewportEdit:false,activeViewportIndex,modelView:safeCloneForSave(modelView),layoutView:safeCloneForSave(layoutView),layouts:safeCloneForSave(layouts)},settings:{draftingPrecision:safeCloneForSave(draftingDocumentSettings),arrayAssociativity:icadArrayAssociativity,bitmapDefaultOpacity,bitmapFitMode,imageFrameVisible,compactMode,paper:safeCloneForSave(paper),layers:safeCloneForSave(layers),plotSettings:safeCloneForSave(plotSettings),plotStyle:safeCloneForSave(plotStyle),gripSettings:safeCloneForSave(gripSettings),textStyles:safeCloneForSave(textStyles),dimStyles:safeCloneForSave(dimStyles),sheetSet:safeCloneForSave(sheetSet),blockDefinitions:safeCloneForSave(blockDefinitions),blockAttributeSync,svgImportOptions:safeCloneForSave(svgImportOptions),posterGrammar:safeCloneForSave(posterGrammar),posterGrammarDatabase:safeCloneForSave(posterGrammarDatabase),grammarDatabaseSystem:safeCloneForSave(grammarDatabaseSystem),lastSvgImportReport:safeCloneForSave(lastSvgImportReport)},objects:objects.map(safeCloneForSave)};
}
function downloadText(filename,text,mime='text/plain'){
  const blob=new Blob([text],{type:mime});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(url);a.remove()},400);
}
function saveDraftJSON(){
  const name='iCAD_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.json';
  downloadText(name,JSON.stringify(drawingPayload(),null,2),'application/json');
  log('SAVEJSON: iCAD JSON downloaded');
}
function openDraftJSON(){
  if(!cadFile){log('OPENJSON: file input unavailable');return}
  cadFile.value='';cadFile.click();log('OPENJSON: choose iCAD JSON');
}
function loadDraftJSONText(text){
  try{
    const data=JSON.parse(text);
    if(!data||!Array.isArray(data.objects)){log('OPENJSON: invalid iCAD JSON');return}
    objects=data.objects;
    if(data.view)view={...view,...data.view};
    if(data.flags){for(const k of ['GRID','SNAP','ORTHO'])if(typeof data.flags[k]==='boolean')flags[k]=data.flags[k]};
    if(data.state)state={...state,...data.state};
    if(data.settings){
      if(data.settings.draftingPrecision)draftingDocumentSettings={...draftingDocumentSettings,...data.settings.draftingPrecision};
      if(Number.isFinite(Number(data.settings.arrayAssociativity)))icadArraySetAssociativity(Number(data.settings.arrayAssociativity));
      if(Number.isFinite(data.settings.bitmapDefaultOpacity))bitmapDefaultOpacity=data.settings.bitmapDefaultOpacity;
      if(data.settings.bitmapFitMode)bitmapFitMode=data.settings.bitmapFitMode;
      if(typeof data.settings.imageFrameVisible==='boolean')imageFrameVisible=data.settings.imageFrameVisible;
      if(data.settings.compactMode){compactMode=data.settings.compactMode;icadStorage.setItem(storageKeys.compact,compactMode)}
      if(data.settings.paper)paper={...paper,...data.settings.paper};
      if(data.settings.layers)layers={...layers,...data.settings.layers};
      if(data.settings.plotSettings)plotSettings={...plotSettings,...data.settings.plotSettings};
      if(data.settings.plotStyle)plotStyle={...plotStyle,...data.settings.plotStyle};
      if(data.settings.gripSettings)gripSettings={...gripSettings,...data.settings.gripSettings};
      if(data.settings.textStyles)textStyles=data.settings.textStyles;
      if(data.settings.dimStyles)dimStyles=data.settings.dimStyles;
      if(data.settings.sheetSet)sheetSet={...sheetSet,...data.settings.sheetSet};
      if(data.settings.blockDefinitions)blockDefinitions=data.settings.blockDefinitions;
      if(data.settings.svgImportOptions)svgImportOptions={...svgImportOptions,...data.settings.svgImportOptions};
      if(data.settings.posterGrammarDatabase)posterGrammarDatabase={...posterGrammarDatabase,...data.settings.posterGrammarDatabase,artists:{...posterGrammarDatabase.artists,...(data.settings.posterGrammarDatabase.artists||{})}};
      if(data.settings.grammarDatabaseSystem)grammarDatabaseSystem={...grammarDatabaseSystem,...data.settings.grammarDatabaseSystem,databases:{...(grammarDatabaseSystem.databases||{}),...(data.settings.grammarDatabaseSystem.databases||{})}};
      grammarSystemSync();
      if(data.settings.posterGrammar)posterGrammar={...posterGrammar,...data.settings.posterGrammar,palettes:{...posterGrammar.palettes,...(data.settings.posterGrammar.palettes||{})},guides:{...posterGrammar.guides,...(data.settings.posterGrammar.guides||{})},locks:{...posterGrammar.locks,...(data.settings.posterGrammar.locks||{})},contactSheet:{...posterGrammar.contactSheet,...(data.settings.posterGrammar.contactSheet||{})},motifs:{...posterGrammar.motifs,...(data.settings.posterGrammar.motifs||{})},curation:{...posterGrammar.curation,...(data.settings.posterGrammar.curation||{})},refinement:{...posterGrammar.refinement,...(data.settings.posterGrammar.refinement||{})},production:{...posterGrammar.production,...(data.settings.posterGrammar.production||{})},stylePresets:{...posterGrammar.stylePresets,...(data.settings.posterGrammar.stylePresets||{})},release:{...posterGrammar.release,...(data.settings.posterGrammar.release||{})},packageIndex:{...posterGrammar.packageIndex,...(data.settings.posterGrammar.packageIndex||{})},variantRatings:{...(posterGrammar.variantRatings||{}),...(data.settings.posterGrammar.variantRatings||{})},variantNotes:{...(posterGrammar.variantNotes||{}),...(data.settings.posterGrammar.variantNotes||{})}};
      if(data.settings.lastSvgImportReport)lastSvgImportReport={...lastSvgImportReport,...data.settings.lastSvgImportReport};
      if(typeof data.settings.blockAttributeSync==='boolean')blockAttributeSync=data.settings.blockAttributeSync;
    }
    if(data.spaces){
      if(data.spaces.modelView)modelView={...modelView,...data.spaces.modelView};
      if(data.spaces.layoutView)layoutView={...layoutView,...data.spaces.layoutView};
      if(data.spaces.layouts)layouts=data.spaces.layouts;
      applyActiveLayoutPaper();
      activeViewportIndex=data.spaces.activeViewportIndex||0;
      currentSpace=data.spaces.currentSpace||'MODEL'; viewportEdit=false; view=currentSpace==='LAYOUT'?layoutView:modelView;
    }else if(data.view){modelView={...modelView,...data.view};view=modelView;currentSpace='MODEL';viewportEdit=false;}
    applyActiveLayoutPaper();ensureDefaultViewport();updateSpaceTabs();
    selected.clear();resetTransient();setMode('SELECT');updateCompactMode();draw();
    ['GRID','SNAP','ORTHO','OSNAP'].forEach(k=>$('#'+k)?.classList.toggle('active',!!flags[k]));
    log(`OPENJSON: loaded ${objects.length} object(s)`);
  }catch(err){log('OPENJSON: '+err.message)}
}
cadFile?.addEventListener('change',e=>{
  const f=e.target.files&&e.target.files[0]; if(!f)return;
  const reader=new FileReader();reader.onload=ev=>loadDraftJSONText(String(ev.target.result||''));reader.readAsText(f);
});

const POSTER_RECIPE_SCHEMA_VERSION='0.2';
let pendingRecipeImportMode='APPEND';
let pendingRecipeAction='IMPORT';
let lastRecipePreflight={status:'NONE',name:'',schemaVersion:'',objects:0,typeCounts:{},duplicateIds:[],missingIds:[],unsupportedTypes:[],warnings:[],errors:[],timestamp:''};
let lastRecipeData=null;
let lastRecipeImport={status:'NONE',name:'',mode:'APPEND',schemaVersion:'',imported:0,updated:0,replaced:0,skipped:0,warnings:[],errors:[],objectIds:[],timestamp:'',canvas:null};
let lastRecipeRepair={status:'NONE',name:'',fixedIds:0,fixedDuplicates:0,fixedTypes:0,fixedGeometry:0,warnings:[],timestamp:'',data:null};
const RECIPE_TYPE_ALIASES={box:'rectangle',square:'rectangle',disc:'circle',oval:'ellipse',segment:'line',bar:'thick_bar',path:'polyline',poly:'polygon',label:'text',paragraph:'mtext',dot:'point'};
function recipeStableId(raw,i,used){let id=String(raw?.id||'').trim();if(!id)id='obj_'+String(i+1).padStart(4,'0');let base=id,n=2;while(used.has(id))id=base+'_'+n++;used.add(id);return id}
function normalizeRecipePointValue(p){if(Array.isArray(p))return {x:recipeNum(p[0]),y:recipeNum(p[1])};return {x:recipeNum(p?.x),y:recipeNum(p?.y)}}
function normalizeRecipeObject(raw,i,used,stats){const o=JSON.parse(JSON.stringify(raw||{}));let type=String(o.type||o.kind||'').toLowerCase();if(RECIPE_TYPE_ALIASES[type]){type=RECIPE_TYPE_ALIASES[type];stats.fixedTypes++}o.type=type||'point';delete o.kind;const oldId=String(o.id||'').trim();o.id=recipeStableId(o,i,used);if(!oldId)stats.fixedIds++;else if(o.id!==oldId)stats.fixedDuplicates++;
  o.zIndex=recipeNum(o.zIndex??o.z??i,i);delete o.z;o.visible=o.visible!==false;o.locked=!!o.locked;
  o.style=o.style&&typeof o.style==='object'?o.style:{};if(o.stroke!=null&&o.style.stroke==null)o.style.stroke=o.stroke;if(o.fill!=null&&o.style.fill==null)o.style.fill=o.fill;if(o.strokeWidth!=null&&o.style.strokeWidth==null)o.style.strokeWidth=o.strokeWidth;if(o.opacity!=null&&o.style.opacity==null)o.style.opacity=o.opacity;
  o.style.stroke=recipeColor(o.style.stroke,'BYLAYER');o.style.fill=recipeColor(o.style.fill,'none');o.style.strokeWidth=Math.max(.01,recipeNum(o.style.strokeWidth,1));o.style.opacity=Math.max(0,Math.min(1,recipeNum(o.style.opacity,1)));o.layer=String(o.layer||'RECIPE');
  if(type==='rectangle'||type==='rect'){let x=recipeNum(o.x??o.left),y=recipeNum(o.y??o.top),w=recipeNum(o.width??o.w),h=recipeNum(o.height??o.h);if(w<0){x+=w;w=Math.abs(w);stats.fixedGeometry++}if(h<0){y+=h;h=Math.abs(h);stats.fixedGeometry++}o.type='rectangle';o.x=x;o.y=y;o.width=w;o.height=h}
  else if(type==='circle'){o.center=normalizeRecipePointValue(o.center||o.c||{x:o.cx??o.x,y:o.cy??o.y});o.radius=Math.abs(recipeNum(o.radius??o.r));if(recipeNum(o.radius??o.r)<0)stats.fixedGeometry++}
  else if(type==='ellipse'){o.center=normalizeRecipePointValue(o.center||o.c||{x:o.cx??o.x,y:o.cy??o.y});o.rx=Math.abs(recipeNum(o.rx??(o.width??o.w)/2));o.ry=Math.abs(recipeNum(o.ry??(o.height??o.h)/2))}
  else if(type==='line'||type==='thick_bar'){o.a=normalizeRecipePointValue(o.a||o.start||{x:o.x1,y:o.y1});o.b=normalizeRecipePointValue(o.b||o.end||{x:o.x2,y:o.y2})}
  else if(['polyline','pline','polygon'].includes(type)){o.type=type==='pline'?'polyline':type;o.points=(o.points||o.pts||[]).map(normalizeRecipePointValue);o.closed=o.type==='polygon'||!!o.closed}
  else if(type==='arc'){if(o.center||o.c||o.radius!=null||o.r!=null){o.center=normalizeRecipePointValue(o.center||o.c);o.radius=Math.abs(recipeNum(o.radius??o.r));o.startAngle=recipeNum(o.startAngle??o.start,0);o.endAngle=recipeNum(o.endAngle??o.end,90)}else{o.a=normalizeRecipePointValue(o.a||o.start);o.m=normalizeRecipePointValue(o.m||o.mid);o.b=normalizeRecipePointValue(o.b||o.end)}}
  else if(type==='text'||type==='mtext'){o.position=normalizeRecipePointValue(o.position||o.p||{x:o.x,y:o.y});o.text=String(o.text??o.value??'');o.fontSize=Math.max(.01,recipeNum(o.fontSize??o.size,12))}
  else if(type==='point'){o.position=normalizeRecipePointValue(o.position||o.p||o)}
  return o}
function normalizePosterRecipeData(data,name='poster_recipe.json'){const check=validatePosterRecipe(data),flat=check.objects||[],used=new Set(),stats={fixedIds:0,fixedDuplicates:0,fixedTypes:0,fixedGeometry:0};const objects=flat.map((o,i)=>normalizeRecipeObject(o,i,used,stats));const c=data?.canvas||{};const normalized={schemaVersion:POSTER_RECIPE_SCHEMA_VERSION,metadata:{...(data?.metadata||{}),normalizedBy:'iCAD V1.30',normalizedAt:new Date().toISOString(),sourceFile:name},canvas:{coordinateSpace:String(c.coordinateSpace||c.coordinates||'absolute').toLowerCase(),size:String(c.size||paper.name||'A4').toUpperCase(),width:Math.abs(recipeNum(c.width,paper.w)),height:Math.abs(recipeNum(c.height,paper.h)),orientation:String(c.orientation||paper.orientation||'PORTRAIT').toUpperCase(),background:recipeColor(c.background,paper.bg)},layers:Array.isArray(data?.layers)?data.layers.map(l=>({name:String(l.name||l.id||'RECIPE'),color:recipeColor(l.color,'#ffffff'),visible:l.visible!==false,locked:!!l.locked})):[],objects};return {data:normalized,stats,warnings:check.warnings||[]}}
function repairRecipeObject(data,name='poster_recipe.json'){const r=normalizePosterRecipeData(data,name);lastRecipeData=r.data;lastRecipeRepair={status:'READY',name,fixedIds:r.stats.fixedIds,fixedDuplicates:r.stats.fixedDuplicates,fixedTypes:r.stats.fixedTypes,fixedGeometry:r.stats.fixedGeometry,warnings:r.warnings,timestamp:new Date().toISOString(),data:r.data};downloadJSON(r.data,name.replace(/\.json$/i,'')+'_normalized_v0.2.json');recipeRepairPanel();log('REPAIRRECIPE: normalized '+r.data.objects.length+' object(s)');return true}
function startRecipeRepair(){if(!recipeFile){log('REPAIRRECIPE: file input unavailable');return}pendingRecipeAction='REPAIR';recipeFile.value='';recipeFile.click();log('REPAIRRECIPE: choose Poster Recipe JSON')}
function exportNormalizedLastRecipe(){if(!lastRecipeData){log('NORMALIZERECIPE: no recipe loaded');return}repairRecipeObject(lastRecipeData,'last_recipe.json')}
function recipeRepairPanel(){const r=lastRecipeRepair;showHelpPanel('Poster Recipe Normalize / Repair',[{heading:'Result',lines:[`Status: ${r.status}`,`File: ${r.name||'none'}`,`Generated IDs: ${r.fixedIds}`,`Renamed duplicate IDs: ${r.fixedDuplicates}`,`Mapped type aliases: ${r.fixedTypes}`,`Geometry repairs: ${r.fixedGeometry}`]},{heading:'Warnings',lines:r.warnings?.length?r.warnings:['None']},{heading:'Output',lines:['A normalized Schema v0.2 JSON was downloaded.','The original file is never modified.','Use `IMPORTRECIPE UPDATE` after reviewing stable IDs.']}])}

function recipeNum(v,fallback=0){const n=Number(v);return Number.isFinite(n)?n:fallback}
function recipeColor(v,fallback='BYLAYER'){if(v==null||v==='')return fallback;const s=String(v).trim();if(/^#[0-9a-fA-F]{3,8}$/.test(s)||/^rgba?\(/i.test(s)||s.toUpperCase()==='BYLAYER'||s.toLowerCase()==='none')return s;return fallback}
function recipePoint(p,ctx){if(Array.isArray(p))p={x:p[0],y:p[1]};p=p||{};let x=recipeNum(p.x),y=recipeNum(p.y);if(ctx.normalized){x*=ctx.w;y*=ctx.h}return {x:ctx.ox+x,y:ctx.oy+y}}
function recipeSize(v,total,normalized){const n=recipeNum(v);return normalized?n*total:n}
function rotatePt(p,c,a){const cs=Math.cos(a),sn=Math.sin(a),dx=p.x-c.x,dy=p.y-c.y;return {x:c.x+dx*cs-dy*sn,y:c.y+dx*sn+dy*cs}}
function recipeStyle(src,base={}){const st=src.style||src;return {...base,color:recipeColor(st.stroke??src.stroke??base.color,'BYLAYER'),fill:recipeColor(st.fill??src.fill??base.fill,'none'),lw:Math.max(.01,recipeNum(st.strokeWidth??src.strokeWidth??base.lw,1)),linetype:String(st.linetype??src.linetype??base.linetype??'BYLAYER'),opacity:Math.max(0,Math.min(1,recipeNum(st.opacity??src.opacity??base.opacity,1))),layer:String(src.layer||base.layer||'RECIPE'),groupId:src.groupId||src.group||base.groupId||'',sourceRecipeId:String(src.id||base.sourceRecipeId||'')};}
function ensureRecipeLayer(name,color='#ffffff'){const key=String(name||'RECIPE').trim()||'RECIPE';if(!layers.items[key])layers.items[key]={name:key,color:recipeColor(color,'#ffffff'),visible:true,locked:false};return key}
function recipeArcFromCenter(src,ctx,style){const c=recipePoint(src.center||src.c,ctx),r=recipeSize(src.radius??src.r,Math.min(ctx.w,ctx.h),ctx.normalized);let a0=recipeNum(src.startAngleDeg??src.startAngle??src.start??0),a1=recipeNum(src.endAngleDeg??src.endAngle??src.end??90);const unit=String(src.angleUnit||src.angleUnits||((src.startAngleDeg!=null||src.endAngleDeg!=null)?'deg':'auto')).toLowerCase();if(unit==='deg'||(unit==='auto'&&(Math.abs(a0)>Math.PI*2+0.01||Math.abs(a1)>Math.PI*2+0.01))){a0*=Math.PI/180;a1*=Math.PI/180}const ccw=src.ccw!=null?src.ccw!==false:(src.clockwiseScreen!=null?src.clockwiseScreen!==false:true);let sweep=a1-a0;if(ccw&&sweep<0)sweep+=Math.PI*2;if(!ccw&&sweep>0)sweep-=Math.PI*2;const am=a0+sweep/2;return applyDefaults({...style,type:'arc',a:{x:c.x+r*Math.cos(a0),y:c.y+r*Math.sin(a0)},m:{x:c.x+r*Math.cos(am),y:c.y+r*Math.sin(am)},b:{x:c.x+r*Math.cos(a1),y:c.y+r*Math.sin(a1)}})}
function recipeEntity(src,ctx){const type=String(src.type||src.kind||'').toLowerCase();const style=recipeStyle(src);style.layer=ensureRecipeLayer(style.layer,src.layerColor||src.stroke||'#ffffff');const rot=recipeNum(src.rotation,0)*Math.PI/180;
  if(type==='line'||type==='thick_bar'){let a=recipePoint(src.a||src.start||{x:src.x1,y:src.y1},ctx),b=recipePoint(src.b||src.end||{x:src.x2,y:src.y2},ctx);return applyDefaults({...style,type:'line',a,b,lw:type==='thick_bar'?Math.max(style.lw,recipeSize(src.width??src.thickness??.02,Math.min(ctx.w,ctx.h),ctx.normalized)):style.lw})}
  if(type==='rectangle'||type==='rect'){const x=recipePoint({x:src.x??src.left??0,y:src.y??src.top??0},ctx),w=recipeSize(src.width??src.w,ctx.w,ctx.normalized),h=recipeSize(src.height??src.h,ctx.h,ctx.normalized),c={x:x.x+w/2,y:x.y+h/2};if(rot){const pts=[{x:x.x,y:x.y},{x:x.x+w,y:x.y},{x:x.x+w,y:x.y+h},{x:x.x,y:x.y+h}].map(p=>rotatePt(p,c,rot));return applyDefaults({...style,type:'polygon',pts,closed:true})}return applyDefaults({...style,type:'rect',a:x,b:{x:x.x+w,y:x.y+h}})}
  if(type==='circle'){const c=recipePoint(src.center||src.c||{x:src.cx??src.x,y:src.cy??src.y},ctx),r=recipeSize(src.radius??src.r,Math.min(ctx.w,ctx.h),ctx.normalized);return applyDefaults({...style,type:'circle',c,r:Math.abs(r)})}
  if(type==='ellipse'){const c=recipePoint(src.center||src.c||{x:src.cx??src.x,y:src.cy??src.y},ctx),rx=Math.abs(recipeSize(src.rx??(src.width??src.w)/2,ctx.w,ctx.normalized)),ry=Math.abs(recipeSize(src.ry??(src.height??src.h)/2,ctx.h,ctx.normalized));if(rot){const pts=[];for(let i=0;i<48;i++){const a=i/48*Math.PI*2;pts.push(rotatePt({x:c.x+rx*Math.cos(a),y:c.y+ry*Math.sin(a)},c,rot))}return applyDefaults({...style,type:'polygon',pts,closed:true})}return applyDefaults({...style,type:'ellipse',c,rx,ry})}
  if(type==='polyline'||type==='pline'||type==='polygon'){const pts=(src.points||src.pts||[]).map(p=>recipePoint(p,ctx));return applyDefaults({...style,type:type==='polygon'?'polygon':'pline',pts,closed:type==='polygon'||!!src.closed})}
  if(type==='arc'){if(src.center||src.c||src.radius!=null||src.r!=null)return recipeArcFromCenter(src,ctx,style);return applyDefaults({...style,type:'arc',a:recipePoint(src.a||src.start,ctx),m:recipePoint(src.m||src.mid,ctx),b:recipePoint(src.b||src.end,ctx)})}
  if(type==='spline'){const sourcePoints=src.points||src.pts||[src.p0,src.p1,src.p2,src.p3].filter(Boolean);const pts=(sourcePoints||[]).map(p=>recipePoint(p,ctx));return applyDefaults({...style,type:'spline',pts,closed:!!src.closed,degree:Math.max(1,Math.floor(recipeNum(src.degree,Math.min(3,Math.max(1,pts.length-1)))))})}
  if(type==='text'||type==='mtext'){const p=recipePoint(src.position||src.p||{x:src.x,y:src.y},ctx);return applyDefaults({...style,type:type==='mtext'?'mtext':'text',p,text:String(src.text??src.value??''),size:recipeSize(src.fontSize??src.size??12,ctx.h,ctx.normalized),font:String(src.font||src.fontFamily||'Arial'),align:String(src.align||src.textAlign||'left').toLowerCase(),rotation:rot})}
  if(type==='point'){return applyDefaults({...style,type:'point',p:recipePoint(src.position||src.p||src,ctx)})}
  throw new Error('Unsupported type: '+type);
}
function recipeMergeStyle(parent,child){return {...(parent||{}),...(child||{}),style:{...((parent||{}).style||{}),...((child||{}).style||{})}}}
function recipeTransformPointRaw(p,tr={}){if(Array.isArray(p))p={x:p[0],y:p[1]};p={...(p||{})};let x=recipeNum(p.x),y=recipeNum(p.y),sx=recipeNum(tr.scaleX??tr.scale,1),sy=recipeNum(tr.scaleY??tr.scale,1),a=recipeNum(tr.rotation,0)*Math.PI/180;x*=sx;y*=sy;const cs=Math.cos(a),sn=Math.sin(a),rx=x*cs-y*sn,ry=x*sn+y*cs;return {x:rx+recipeNum(tr.x??tr.translateX,0),y:ry+recipeNum(tr.y??tr.translateY,0)}}
function recipeApplyContainerTransform(o,tr={}){const r={...o};const pointKeys=['a','b','m','c','center','start','end','mid','position','p'];for(const k of pointKeys)if(r[k]!=null)r[k]=recipeTransformPointRaw(r[k],tr);if(Array.isArray(r.points))r.points=r.points.map(p=>recipeTransformPointRaw(p,tr));if(Array.isArray(r.pts))r.pts=r.pts.map(p=>recipeTransformPointRaw(p,tr));if(r.x!=null||r.y!=null){const p=recipeTransformPointRaw({x:r.x,y:r.y},tr);r.x=p.x;r.y=p.y}r.rotation=recipeNum(r.rotation,0)+recipeNum(tr.rotation,0);const sx=Math.abs(recipeNum(tr.scaleX??tr.scale,1)),sy=Math.abs(recipeNum(tr.scaleY??tr.scale,1));if(r.width!=null)r.width=recipeNum(r.width)*sx;if(r.w!=null)r.w=recipeNum(r.w)*sx;if(r.height!=null)r.height=recipeNum(r.height)*sy;if(r.h!=null)r.h=recipeNum(r.h)*sy;if(r.radius!=null)r.radius=recipeNum(r.radius)*(sx+sy)/2;if(r.r!=null)r.r=recipeNum(r.r)*(sx+sy)/2;if(r.rx!=null)r.rx=recipeNum(r.rx)*sx;if(r.ry!=null)r.ry=recipeNum(r.ry)*sy;return r}
function flattenRecipeObjects(data){const roots=data?.objects||data?.entities||data?.scene?.objects||[];const out=[];function walk(list,parentStyle={},parentGroup='',parentTransform={}){for(const raw of list||[]){if(!raw||typeof raw!=='object'){out.push(raw);continue}const type=String(raw.type||raw.kind||'').toLowerCase(),groupId=String(raw.groupId||raw.group||raw.id||parentGroup||'');const merged=recipeMergeStyle(parentStyle,raw);const tr={x:recipeNum(parentTransform.x,0)+recipeNum(raw.transform?.x??raw.transform?.translateX,0),y:recipeNum(parentTransform.y,0)+recipeNum(raw.transform?.y??raw.transform?.translateY,0),rotation:recipeNum(parentTransform.rotation,0)+recipeNum(raw.transform?.rotation,0),scaleX:recipeNum(parentTransform.scaleX??parentTransform.scale,1)*recipeNum(raw.transform?.scaleX??raw.transform?.scale,1),scaleY:recipeNum(parentTransform.scaleY??parentTransform.scale,1)*recipeNum(raw.transform?.scaleY??raw.transform?.scale,1)};if(type==='group'||Array.isArray(raw.children)||Array.isArray(raw.objects)){walk(raw.children||raw.objects,merged,groupId,tr);continue}let item=recipeApplyContainerTransform({...merged,groupId:raw.groupId||raw.group||parentGroup},parentTransform);out.push(item)}}walk(roots);return out}
function validatePosterRecipe(data){const warnings=[],errors=[];if(!data||typeof data!=='object')errors.push('Root must be a JSON object');const ver=String(data?.schemaVersion||data?.schema_version||data?.metadata?.schemaVersion||'');if(ver&&ver!==POSTER_RECIPE_SCHEMA_VERSION&&ver!=='0.1')warnings.push('Schema version '+ver+' differs from supported '+POSTER_RECIPE_SCHEMA_VERSION);const arr=flattenRecipeObjects(data);if(!Array.isArray(data?.objects||data?.entities||data?.scene?.objects))errors.push('objects[] is required');const ids=new Set();arr.forEach((o,i)=>{if(!o||typeof o!=='object'){warnings.push('Object '+i+' is not an object');return}if(!o.type&&!o.kind)warnings.push('Object '+i+' has no type');if(o.id){if(ids.has(String(o.id)))warnings.push('Duplicate id: '+o.id);ids.add(String(o.id))}if(o.visible===false)warnings.push('Object '+(o.id||i)+' is hidden and will be imported hidden')});return {warnings,errors,objects:arr}}
function recipeCanvasContext(data){const c=data.canvas||data.document||{};const normalized=String(c.coordinateSpace||data.coordinateSpace||'normalized').toLowerCase()!=='absolute';let w=recipeNum(c.width,normalized?1:paper.w),h=recipeNum(c.height,normalized?1:paper.h);if(c.size&&paperSizes[String(c.size).toUpperCase()]){const s=paperSizes[String(c.size).toUpperCase()];w=s[0];h=s[1]}if(String(c.orientation||'').toUpperCase()==='LANDSCAPE'&&h>w)[w,h]=[h,w];if(normalized){w=paper.w;h=paper.h}return {w,h,ox:recipeNum(c.origin?.x,0),oy:recipeNum(c.origin?.y,0),normalized,canvas:c}}
function importPosterRecipeObject(data,name='poster_recipe.json',mode='APPEND'){
  recipePreflightObject(data,name);
  mode=String(mode||'APPEND').toUpperCase();if(!['APPEND','REPLACE','UPDATE'].includes(mode))mode='APPEND';
  const check=validatePosterRecipe(data),ctx=recipeCanvasContext(data);lastRecipeData=data;lastRecipeImport={status:'VALIDATING',name,mode,schemaVersion:String(data.schemaVersion||data.schema_version||data.metadata?.schemaVersion||''),imported:0,updated:0,replaced:0,skipped:0,warnings:[...check.warnings],errors:[...check.errors],objectIds:[],timestamp:new Date().toISOString(),canvas:ctx.canvas};if(check.errors.length){lastRecipeImport.status='FAILED';recipeQaPanel();return false}
  historyPrepare('Import Poster Recipe '+mode);
  if(mode==='REPLACE'){const before=objects.length;objects=objects.filter(o=>!o.sourceRecipeId);lastRecipeImport.replaced=before-objects.length}
  const existingById=new Map();objects.forEach((o,i)=>{if(o.sourceRecipeId)existingById.set(String(o.sourceRecipeId),i)});
  const c=data.canvas||{};if(c.size&&paperSizes[String(c.size).toUpperCase()]){paper.name=String(c.size).toUpperCase();paper.w=ctx.w;paper.h=ctx.h}if(c.background)paper.bg=recipeColor(c.background,paper.bg);if(c.orientation)paper.orientation=String(c.orientation).toUpperCase();
  (data.layers||[]).forEach(l=>ensureRecipeLayer(l.name||l.id,l.color));
  const ordered=check.objects.map((o,i)=>({o,i,z:recipeNum(o.zIndex??o.z??i,i)})).sort((a,b)=>a.z-b.z||a.i-b.i);
  for(const item of ordered){try{const ent=recipeEntity(item.o,ctx);ent.zIndex=item.z;ent.visible=item.o.visible!==false;ent.locked=!!item.o.locked;const id=String(ent.sourceRecipeId||'');if(mode==='UPDATE'&&id&&existingById.has(id)){objects[existingById.get(id)]=ent;lastRecipeImport.updated++}else{objects.push(ent);lastRecipeImport.imported++}lastRecipeImport.objectIds.push(id)}catch(err){lastRecipeImport.skipped++;lastRecipeImport.warnings.push('Object '+item.i+': '+err.message)}}
  historyCommit();lastRecipeImport.status=lastRecipeImport.errors.length?'FAILED':(lastRecipeImport.skipped?'PARTIAL':'OK');selected.clear();resetTransient();setMode('SELECT');draw();zoomExtents();log(`IMPORTRECIPE ${mode}: ${lastRecipeImport.imported} new, ${lastRecipeImport.updated} updated, ${lastRecipeImport.skipped} skipped`);return true
}
function startRecipeImport(mode='APPEND'){if(!recipeFile){log('IMPORTRECIPE: file input unavailable');return}pendingRecipeAction='IMPORT';pendingRecipeImportMode=['REPLACE','UPDATE'].includes(String(mode).toUpperCase())?String(mode).toUpperCase():'APPEND';recipeFile.value='';recipeFile.click();log('IMPORTRECIPE '+pendingRecipeImportMode+': choose Poster Recipe JSON')}
function startRecipePreflight(){if(!recipeFile){log('PREFLIGHTRECIPE: file input unavailable');return}pendingRecipeAction='PREFLIGHT';recipeFile.value='';recipeFile.click();log('PREFLIGHTRECIPE: choose Poster Recipe JSON')}
function recipePreflightObject(data,name='poster_recipe.json'){
  const check=validatePosterRecipe(data),arr=check.objects||[],typeCounts={},ids=new Set(),duplicateIds=[],missingIds=[],unsupportedTypes=[];
  const supported=new Set(['rectangle','rect','circle','ellipse','line','thick_bar','polyline','pline','polygon','arc','text','mtext','point']);
  arr.forEach((o,i)=>{const type=String(o?.type||o?.kind||'unknown').toLowerCase();typeCounts[type]=(typeCounts[type]||0)+1;if(!supported.has(type)&&!unsupportedTypes.includes(type))unsupportedTypes.push(type);const id=String(o?.id||'').trim();if(!id)missingIds.push(i);else if(ids.has(id)&&!duplicateIds.includes(id))duplicateIds.push(id);else ids.add(id)});
  const warnings=[...check.warnings];if(missingIds.length)warnings.push(missingIds.length+' object(s) have no stable id; UPDATE roundtrip will be limited');if(unsupportedTypes.length)warnings.push('Unsupported types: '+unsupportedTypes.join(', '));
  lastRecipeData=data;lastRecipePreflight={status:check.errors.length?'FAILED':(warnings.length?'WARNING':'PASS'),name,schemaVersion:String(data.schemaVersion||data.schema_version||data.metadata?.schemaVersion||''),objects:arr.length,typeCounts,duplicateIds,missingIds,unsupportedTypes,warnings,errors:[...check.errors],timestamp:new Date().toISOString()};recipeMapPanel();log('PREFLIGHTRECIPE: '+lastRecipePreflight.status+' / '+arr.length+' object(s)');return !check.errors.length
}
let lastAutoDrawReport={status:'NOT RUN',scope:'RECIPE',before:0,after:0,removedInvalid:0,removedDuplicates:0,simplified:0,joinedChains:0,convertedRects:0,timestamp:''};
function sameAutoStyle(a,b){return (a.layer||'0')===(b.layer||'0')&&(a.color||'BYLAYER')===(b.color||'BYLAYER')&&(a.fill||'none')===(b.fill||'none')&&Math.abs((a.lw||1)-(b.lw||1))<1e-9}
function autoRectFromPline(o,tol){if(!o||!['pline','polygon'].includes(o.type)||!Array.isArray(o.pts))return null;let p=o.pts.slice();if(p.length===5&&dist(p[0],p[4])<=tol)p=p.slice(0,4);if(p.length!==4)return null;const xs=[...new Set(p.map(q=>Math.round(q.x/tol)*tol))],ys=[...new Set(p.map(q=>Math.round(q.y/tol)*tol))];if(xs.length!==2||ys.length!==2)return null;const corners=new Set(p.map(q=>`${Math.round(q.x/tol)},${Math.round(q.y/tol)}`));if(corners.size!==4)return null;return {...o,type:'rect',a:{x:Math.min(...p.map(q=>q.x)),y:Math.min(...p.map(q=>q.y))},b:{x:Math.max(...p.map(q=>q.x)),y:Math.max(...p.map(q=>q.y))},closed:true,pts:undefined}}
function autoGeometryOptimize(scope='RECIPE'){
  scope=String(scope||'RECIPE').toUpperCase();const all=['ALL','DRAWING','GLOBAL'].includes(scope),tol=Math.max(joinTolerance,geometryTolerance,.001);const before=objects.length;historyPrepare('Auto Geometry Optimize');
  let removedInvalid=0,removedDuplicates=0,simplified=0,joinedChains=0,convertedRects=0;
  const isTarget=o=>all||!!o?.sourceRecipeId;
  for(let i=objects.length-1;i>=0;i--){const o=objects[i];if(isTarget(o)&&isZeroObject(o,tol/20)){objects.splice(i,1);removedInvalid++;continue}if(isTarget(o)&&simplifyObjectGeometry(o,tol/20))simplified++}
  const seen=new Map();for(let i=objects.length-1;i>=0;i--){const o=objects[i];if(!isTarget(o))continue;const k=duplicateKey(o);if(!k)continue;if(seen.has(k)){objects.splice(i,1);removedDuplicates++}else seen.set(k,i)}
  const used=new Set(),remove=new Set(),add=[];
  for(let i=0;i<objects.length;i++){if(used.has(i)||!isTarget(objects[i])||objects[i]?.type!=='line')continue;let base=objects[i],pts=[cloneObj(base.a),cloneObj(base.b)],chain=[i];used.add(i);let grown=true;while(grown){grown=false;for(let j=0;j<objects.length;j++){const l=objects[j];if(used.has(j)||!isTarget(l)||l?.type!=='line'||!sameAutoStyle(base,l))continue;if(endpointNear(pts[pts.length-1],l.a,tol)){pts.push(cloneObj(l.b));used.add(j);chain.push(j);grown=true;break}if(endpointNear(pts[pts.length-1],l.b,tol)){pts.push(cloneObj(l.a));used.add(j);chain.push(j);grown=true;break}if(endpointNear(pts[0],l.b,tol)){pts.unshift(cloneObj(l.a));used.add(j);chain.push(j);grown=true;break}if(endpointNear(pts[0],l.a,tol)){pts.unshift(cloneObj(l.b));used.add(j);chain.push(j);grown=true;break}}}
    if(chain.length>1){const clean=simplifyPts(pts,tol/20),closed=clean.length>2&&dist(clean[0],clean[clean.length-1])<=tol;let neo={...base,type:'pline',pts:clean,closed};const rect=autoRectFromPline(neo,tol);if(rect){neo=rect;convertedRects++}add.push(neo);chain.forEach(x=>remove.add(x));joinedChains++}}
  [...remove].sort((a,b)=>b-a).forEach(i=>objects.splice(i,1));objects.push(...add);
  for(let i=0;i<objects.length;i++){if(!isTarget(objects[i]))continue;const r=autoRectFromPline(objects[i],tol);if(r){objects[i]=r;convertedRects++}}
  selected.clear();historyCommit();resetTransient();setMode('SELECT');draw();zoomExtents();lastAutoDrawReport={status:'OK',scope:all?'ALL':'RECIPE',before,after:objects.length,removedInvalid,removedDuplicates,simplified,joinedChains,convertedRects,timestamp:new Date().toISOString()};log(`AUTOOPTIMIZE ${lastAutoDrawReport.scope}: ${before} → ${objects.length}, invalid ${removedInvalid}, duplicate ${removedDuplicates}, joined ${joinedChains}, rect ${convertedRects}`);autoDrawQaPanel();return lastAutoDrawReport
}
function startAutoDrawImport(mode='APPEND'){if(!recipeFile){log('AUTODRAW: file input unavailable');return}pendingRecipeAction='AUTODRAW';pendingRecipeImportMode=['REPLACE','UPDATE'].includes(String(mode).toUpperCase())?String(mode).toUpperCase():'APPEND';recipeFile.value='';recipeFile.click();log('AUTODRAW '+pendingRecipeImportMode+': choose Recipe JSON; import and geometry optimization will run automatically')}
function autoDrawQaPanel(){const r=lastAutoDrawReport;showHelpPanel('iCAD V1.30 Auto Drawing / Geometry Optimizer',[{heading:'Last Optimization',lines:[`Status: ${r.status}`,`Scope: ${r.scope}`,`Objects: ${r.before} → ${r.after}`,`Invalid removed: ${r.removedInvalid}`,`Duplicates removed: ${r.removedDuplicates}`,`Polyline simplifications: ${r.simplified}`,`Line chains joined: ${r.joinedChains}`,`Rectangles recognized: ${r.convertedRects}`]},{heading:'Commands',lines:['`AUTODRAW APPEND` imports a Recipe then optimizes imported geometry.','`AUTODRAW REPLACE` replaces the previous imported scene then optimizes.','`AUTODRAW UPDATE` updates stable IDs then optimizes.','`AUTOOPTIMIZE RECIPE` cleans only Recipe-origin geometry.','`AUTOOPTIMIZE ALL` cleans the entire drawing.','The optimizer is recorded as an Undo transaction.']},{heading:'Current Boundary',lines:['PosterLad generation remains paused.','This version focuses on clean editable CAD geometry after automated import.']}])}
recipeFile?.addEventListener('change',e=>{const f=e.target.files&&e.target.files[0];if(!f)return;const r=new FileReader();r.onload=ev=>{try{const data=JSON.parse(String(ev.target.result||''));if(pendingRecipeAction==='PREFLIGHT')recipePreflightObject(data,f.name);else if(pendingRecipeAction==='REPAIR')repairRecipeObject(data,f.name);else if(pendingRecipeAction==='AUTODRAW'){importPosterRecipeObject(data,f.name,pendingRecipeImportMode);autoGeometryOptimize('RECIPE')}else importPosterRecipeObject(data,f.name,pendingRecipeImportMode)}catch(err){if(pendingRecipeAction==='PREFLIGHT'){lastRecipePreflight={status:'FAILED',name:f.name,schemaVersion:'',objects:0,typeCounts:{},duplicateIds:[],missingIds:[],unsupportedTypes:[],warnings:[],errors:[err.message],timestamp:new Date().toISOString()};recipeMapPanel()}else{lastRecipeImport={status:'FAILED',name:f.name,mode:pendingRecipeImportMode,imported:0,updated:0,replaced:0,skipped:0,warnings:[],errors:[err.message],objectIds:[],timestamp:new Date().toISOString(),canvas:null};log('IMPORTRECIPE: '+err.message);recipeQaPanel()}}};r.readAsText(f)});
function recipeObjectToJson(o,i){const base={id:o.sourceRecipeId||('icad_'+(i+1)),type:o.type,layer:o.layer||'0',groupId:o.groupId||'',zIndex:recipeNum(o.zIndex,i),style:{stroke:o.color||'BYLAYER',fill:o.fill||'none',strokeWidth:o.lw||1,linetype:o.linetype||'BYLAYER',opacity:o.opacity??1},visible:o.visible!==false,locked:!!o.locked};if(o.type==='line')return {...base,start:o.a,end:o.b};if(o.type==='rect')return {...base,type:'rectangle',x:Math.min(o.a.x,o.b.x),y:Math.min(o.a.y,o.b.y),width:Math.abs(o.b.x-o.a.x),height:Math.abs(o.b.y-o.a.y)};if(o.type==='circle')return {...base,center:o.c,radius:o.r};if(o.type==='ellipse')return {...base,center:o.c,rx:o.rx,ry:o.ry};if(['pline','polygon'].includes(o.type))return {...base,type:o.type==='pline'?'polyline':'polygon',points:o.pts||[],closed:!!o.closed};if(o.type==='spline')return {...base,type:'spline',points:o.pts||[],closed:!!o.closed,degree:Math.max(1,Math.floor(recipeNum(o.degree,Math.min(3,Math.max(1,(o.pts||[]).length-1)))))};if(o.type==='arc'){const ad=arcData(o);if(ad){const deg=a=>{let v=a*180/Math.PI;while(v<0)v+=360;while(v>=360)v-=360;return v},start=deg(ad.aa),end=deg(ad.ba),clockwiseScreen=!!ad.ccw,sweepDeg=clockwiseScreen?(end-start+360)%360:(start-end+360)%360;return {...base,type:'arc',center:ad.c,radius:ad.r,startAngleDeg:start,endAngleDeg:end,sweepDeg,clockwiseScreen,angleUnit:'deg'}}return {...base,type:'arc',a:o.a,m:o.m,b:o.b}}if(['text','mtext'].includes(o.type))return {...base,type:o.type,position:o.p,text:o.text||'',fontSize:o.size||12,font:o.font||'Arial',align:o.align||'left',rotation:(o.rotation||0)*180/Math.PI};if(o.type==='point')return {...base,position:o.p};return null}
function exportPosterRecipe(){const arr=objects.map(recipeObjectToJson).filter(Boolean);const data={schemaVersion:POSTER_RECIPE_SCHEMA_VERSION,metadata:{generator:'iCAD',exportedAt:new Date().toISOString()},canvas:{coordinateSpace:'absolute',size:paper.name,width:paper.w,height:paper.h,orientation:paper.orientation,background:paper.bg},layers:Object.values(layers.items||{}).map(l=>({name:l.name,color:l.color,visible:l.visible!==false,locked:!!l.locked})),objects:arr};downloadJSON(data,'iCAD_Poster_Recipe_'+new Date().toISOString().slice(0,10)+'.json');log('EXPORTRECIPE: '+arr.length+' object(s)')}
function selectRecipeSource(query=''){const q=String(query||'').trim();selected.clear();objects.forEach((o,i)=>{if(!q||(o.sourceRecipeId&&String(o.sourceRecipeId).includes(q))||(o.groupId&&String(o.groupId).includes(q)))selected.add(i)});rememberSelection();draw();log('RECIPESELECT: '+selected.size+' object(s)')}
function clearRecipeObjects(){historyPrepare('Clear Recipe Objects');const n=objects.length;objects=objects.filter(o=>!o.sourceRecipeId);historyCommit();selected.clear();draw();log('RECIPECLEAR: '+(n-objects.length)+' removed')}
function recipeQaPanel(){const r=lastRecipeImport;showHelpPanel('Poster Recipe Import QA',[{heading:'Status',lines:[`Status: ${r.status}`,`Mode: ${r.mode||'APPEND'}`,`File: ${r.name||'none'}`,`Schema: ${r.schemaVersion||'unspecified'} / supported ${POSTER_RECIPE_SCHEMA_VERSION}`,`Imported: ${r.imported}`,`Updated: ${r.updated||0}`,`Replaced old: ${r.replaced||0}`,`Skipped: ${r.skipped}`,`Warnings: ${r.warnings.length}`,`Errors: ${r.errors.length}`]},{heading:'Warnings',lines:r.warnings.length?r.warnings:['None']},{heading:'Errors',lines:r.errors.length?r.errors:['None']},{heading:'Commands',lines:['`IMPORTRECIPE APPEND` adds objects.','`IMPORTRECIPE REPLACE` replaces earlier recipe objects.','`IMPORTRECIPE UPDATE` updates matching source IDs.','`EXPORTRECIPE` exports current editable geometry.','`RECIPESELECT id-or-group` selects imported objects.','`RECIPECLEAR` removes imported recipe objects.','Each import is one Undo transaction.']}])}
function recipeInfoPanel(){recipeQaPanel()}

function recipeMapPanel(){const r=lastRecipePreflight;const typeLines=Object.keys(r.typeCounts||{}).length?Object.entries(r.typeCounts).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k}: ${v}`):['None'];showHelpPanel('Poster Recipe Preflight / Mapping',[{heading:'Summary',lines:[`Status: ${r.status}`,`File: ${r.name||'none'}`,`Schema: ${r.schemaVersion||'unspecified'} / supported ${POSTER_RECIPE_SCHEMA_VERSION}`,`Objects: ${r.objects||0}`,`Stable IDs: ${Math.max(0,(r.objects||0)-(r.missingIds||[]).length)}`,`Missing IDs: ${(r.missingIds||[]).length}`,`Duplicate IDs: ${(r.duplicateIds||[]).length}`,`Unsupported types: ${(r.unsupportedTypes||[]).length}`]},{heading:'Object Type Map',lines:typeLines},{heading:'Update Readiness',lines:[(r.missingIds||[]).length?'WARNING: objects without IDs cannot be reliably updated.':'PASS: all objects have stable IDs.',(r.duplicateIds||[]).length?'WARNING: duplicate IDs: '+r.duplicateIds.join(', '):'PASS: no duplicate IDs.',(r.unsupportedTypes||[]).length?'WARNING: unsupported: '+r.unsupportedTypes.join(', '):'PASS: all object types supported.']},{heading:'Commands',lines:['`PREFLIGHTRECIPE` validates without drawing.','`REPAIRRECIPE` downloads a normalized copy with stable IDs and repaired geometry.','`IMPORTRECIPE APPEND` adds a new scene.','`IMPORTRECIPE REPLACE` replaces imported scene objects.','`IMPORTRECIPE UPDATE` updates matching stable IDs.','`RECIPEERRORS` shows warnings and errors only.']}])}
function recipeIssuesPanel(){const p=lastRecipePreflight,r=lastRecipeImport;showHelpPanel('Poster Recipe Issues',[{heading:'Preflight Warnings',lines:p.warnings?.length?p.warnings:['None']},{heading:'Preflight Errors',lines:p.errors?.length?p.errors:['None']},{heading:'Import Warnings',lines:r.warnings?.length?r.warnings:['None']},{heading:'Import Errors',lines:r.errors?.length?r.errors:['None']}])}


function exportPNG(){
  try{
    const url=canvas.toDataURL('image/png');
    const a=document.createElement('a');a.href=url;a.download='iCAD_view_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.png';document.body.appendChild(a);a.click();a.remove();
    log('EXPORTPNG: current canvas view downloaded');
  }catch(err){log('EXPORTPNG: '+err.message)}
}
function svgEsc(v){return String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[m]))}
function drawingBBox(){
  const visible=objects.filter(o=>isObjectVisible(o)&&o.type!=='xline');
  if(!visible.length)return {minx:-100,miny:-100,maxx:100,maxy:100};
  return visible.map(bbox).reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)}));
}
function xlineClipToBox(o,b){const dx=o.b.x-o.a.x,dy=o.b.y-o.a.y,L=Math.hypot(dx,dy);if(!(L>geometryTolerance))return[o.a,o.b];const out=[],push=(x,y)=>{if(Number.isFinite(x)&&Number.isFinite(y)&&x>=b.minx-1e-9&&x<=b.maxx+1e-9&&y>=b.miny-1e-9&&y<=b.maxy+1e-9&&!out.some(p=>Math.hypot(p.x-x,p.y-y)<1e-7))out.push({x,y})};if(Math.abs(dx)>1e-12){for(const x of [b.minx,b.maxx]){const t=(x-o.a.x)/dx;push(x,o.a.y+t*dy)}}if(Math.abs(dy)>1e-12){for(const y of [b.miny,b.maxy]){const t=(y-o.a.y)/dy;push(o.a.x+t*dx,y)}}if(out.length>=2){let best=[out[0],out[1]],bd=-1;for(let i=0;i<out.length;i++)for(let j=i+1;j<out.length;j++){const d=dist(out[i],out[j]);if(d>bd){bd=d;best=[out[i],out[j]]}}return best}const m=Math.max(200,b.maxx-b.minx,b.maxy-b.miny)*2,u={x:dx/L,y:dy/L};return[{x:o.a.x-u.x*m,y:o.a.y-u.y*m},{x:o.a.x+u.x*m,y:o.a.y+u.y*m}]}
function svgObj(o){
  applyDefaults(o); const col=objectColor(o), lw=resolveLineweight(o), dash=lineTypeDash(resolveLineType(o),1).join(' '), common=`stroke="${svgEsc(col)}" stroke-width="${lw}" fill="none" vector-effect="non-scaling-stroke"${dash?` stroke-dasharray="${dash}"`:''}`;
  if(o.type==='line')return `<line x1="${o.a.x}" y1="${o.a.y}" x2="${o.b.x}" y2="${o.b.y}" ${common}/>`;
  if(o.type==='xline'){const [a,b]=xlineClipToBox(o,drawingBBox());return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" ${common} stroke-dasharray="6 4"/>`}
  if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){
    const pts=(o.pts||[]).map(p=>`${p.x},${p.y}`).join(' ');return `<polyline points="${pts}" ${common}/>`;
  }
  if(o.type==='rect'){const x=Math.min(o.a.x,o.b.x),y=Math.min(o.a.y,o.b.y),w=Math.abs(o.b.x-o.a.x),h=Math.abs(o.b.y-o.a.y);return `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${common}/>`}
  if(o.type==='circle')return `<circle cx="${o.c.x}" cy="${o.c.y}" r="${o.r}" ${common}/>`;
  if(o.type==='ellipse')return `<ellipse cx="${o.c.x}" cy="${o.c.y}" rx="${Math.abs(o.rx)}" ry="${Math.abs(o.ry)}" ${common}/>`;
  if(o.type==='arc'){const ad=arcData(o);if(ad){const large=Math.abs(ad.ba-ad.aa)>Math.PI?1:0,sweep=ad.ccw?1:0;return `<path d="M ${o.a.x} ${o.a.y} A ${ad.r} ${ad.r} 0 ${large} ${sweep} ${o.b.x} ${o.b.y}" ${common}/>`}return `<polyline points="${o.a.x},${o.a.y} ${o.m.x},${o.m.y} ${o.b.x},${o.b.y}" ${common}/>`}
  if(o.type==='point')return `<g ${common}><line x1="${o.p.x-3}" y1="${o.p.y}" x2="${o.p.x+3}" y2="${o.p.y}"/><line x1="${o.p.x}" y1="${o.p.y-3}" x2="${o.p.x}" y2="${o.p.y+3}"/></g>`;
  if(o.type==='text'||o.type==='mtext'){const anchor=(o.align==='center'?'middle':o.align==='right'?'end':'start');return `<text x="${o.p.x}" y="${o.p.y}" fill="${svgEsc(col)}" font-size="${o.size||22}" font-family="${svgEsc(o.font||state.textFont||'Arial')}, sans-serif" text-anchor="${anchor}">${svgEsc(o.text||'TEXT')}</text>`}
  if(o.type==='dimension'){const b=dimensionBBox(o);return `<g ${common}><rect x="${b.minx}" y="${b.miny}" width="${b.maxx-b.minx}" height="${b.maxy-b.miny}" stroke-dasharray="3 3"/><text x="${(b.minx+b.maxx)/2}" y="${b.miny-3}" fill="${svgEsc(col)}" font-size="${o.size||state.textSize||22}" text-anchor="middle">${svgEsc(o.text||o.dim||'DIM')}</text></g>`}
  if(o.type==='block'){const body=blockWorldObjects(o).map(svgObj).join('\n');return `<g data-icad-block="${svgEsc(o.name||'BLOCK')}">${body}</g>`}
  if(o.type==='leader')return `<g ${common}><polyline points="${o.a.x},${o.a.y} ${o.b.x},${o.b.y} ${o.b.x+(o.size||22)*2},${o.b.y}"/><text x="${o.b.x+(o.size||22)*2.2}" y="${o.b.y}" fill="${svgEsc(col)}" font-size="${o.size||22}">${svgEsc(o.text||'NOTE')}</text></g>`;
  if(o.type==='centermark')return `<g ${common}><line x1="${o.c.x-(o.r||20)*.25}" y1="${o.c.y}" x2="${o.c.x+(o.r||20)*.25}" y2="${o.c.y}"/><line x1="${o.c.x}" y1="${o.c.y-(o.r||20)*.25}" x2="${o.c.x}" y2="${o.c.y+(o.r||20)*.25}"/></g>`
  if(o.type==='image'&&o.src){const x=Math.min(o.a.x,o.b.x),y=Math.min(o.a.y,o.b.y),w=Math.abs(o.b.x-o.a.x),h=Math.abs(o.b.y-o.a.y);return `<image x="${x}" y="${y}" width="${w}" height="${h}" opacity="${Number.isFinite(o.opacity)?o.opacity:bitmapDefaultOpacity}" href="${svgEsc(o.src)}"/>`}
  return `<!-- unsupported ${svgEsc(o.type)} -->`;
}
function exportSVG(){
  const b=drawingBBox(), pad=20, minx=b.minx-pad, miny=b.miny-pad, w=Math.max(1,b.maxx-b.minx+pad*2), h=Math.max(1,b.maxy-b.miny+pad*2);
  const body=objects.filter(isObjectVisible).map(svgObj).join('\n  ');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${minx} ${miny} ${w} ${h}">\n  <rect x="${minx}" y="${miny}" width="${w}" height="${h}" fill="black"/>\n  ${body}\n</svg>\n`;
  downloadText('iCAD_export_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.svg',svg,'image/svg+xml');
  log('EXPORTSVG: vector draft downloaded');
}


function dxfPair(code,value){return String(code)+'\n'+String(value)+'\n'}
function dxfHeader(){return '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n'}
function dxfFooter(){return '0\nENDSEC\n0\nEOF\n'}
function dxfLayer(o){return (o&&o.type==='image')?'REF':(o&&o.layer?o.layer:ensureObjectLayer(o))}
function dxfLineEnt(a,b,o){return '0\nLINE\n8\n'+dxfLayer(o)+'\n10\n'+a.x+'\n20\n'+a.y+'\n30\n0\n11\n'+b.x+'\n21\n'+b.y+'\n31\n0\n'}
function dxfCircleEnt(c,r,o){return '0\nCIRCLE\n8\n'+dxfLayer(o)+'\n10\n'+c.x+'\n20\n'+c.y+'\n30\n0\n40\n'+r+'\n'}
function dxfPointEnt(p,o){return '0\nPOINT\n8\n'+dxfLayer(o)+'\n10\n'+p.x+'\n20\n'+p.y+'\n30\n0\n'}
function dxfTextEnt(o){return '0\nTEXT\n8\n'+dxfLayer(o)+'\n10\n'+o.p.x+'\n20\n'+o.p.y+'\n30\n0\n40\n'+(o.size||22)+'\n1\n'+String(o.text||'TEXT').replace(/\r?\n/g,' ')+'\n'}
function dxfPolylineEnt(pts,o){let out='0\nPOLYLINE\n8\n'+dxfLayer(o)+'\n66\n1\n70\n0\n';for(const p of pts||[])out+='0\nVERTEX\n8\n'+dxfLayer(o)+'\n10\n'+p.x+'\n20\n'+p.y+'\n30\n0\n';return out+'0\nSEQEND\n'}
function dxfObj(o){
  if(!o)return '';
  if(o.type==='line'||o.type==='xline')return dxfLineEnt(o.a,o.b,o);
  if(o.type==='rect'){let pts=[o.a,{x:o.b.x,y:o.a.y},o.b,{x:o.a.x,y:o.b.y},o.a];return dxfPolylineEnt(pts,o)}
  if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region')return dxfPolylineEnt(o.pts||[],o);
  if(o.type==='circle')return dxfCircleEnt(o.c,o.r,o);
  if(o.type==='ellipse')return dxfPolylineEnt(ellipseApproxPoints(o,64),o);
  if(o.type==='arc'){let ad=arcData(o);return ad?dxfPolylineEnt(arcApproxPoints(o,32),o):dxfPolylineEnt([o.a,o.m,o.b],o)}
  if(o.type==='point')return dxfPointEnt(o.p,o);
  if(o.type==='text'||o.type==='mtext')return dxfTextEnt(o);
  if(o.type==='block')return blockWorldObjects(o).map(dxfObj).join('');
  if(o.type==='image'){let b=bbox(o);let pts=[{x:b.minx,y:b.miny},{x:b.maxx,y:b.miny},{x:b.maxx,y:b.maxy},{x:b.minx,y:b.maxy},{x:b.minx,y:b.miny}];return dxfPolylineEnt(pts,{...o,locked:true})}
  if(o.type==='block'){let b=bbox(o);let pts=[{x:b.minx,y:b.miny},{x:b.maxx,y:b.miny},{x:b.maxx,y:b.maxy},{x:b.minx,y:b.maxy},{x:b.minx,y:b.miny}];return dxfPolylineEnt(pts,o)}
  if(o.type==='dimension'||o.type==='leader'||o.type==='centermark'){let b=bbox(o);let pts=[{x:b.minx,y:b.miny},{x:b.maxx,y:b.miny},{x:b.maxx,y:b.maxy},{x:b.minx,y:b.maxy},{x:b.minx,y:b.miny}];return dxfPolylineEnt(pts,o)}
  return '';
}
function ellipseApproxPoints(o,n=64){let pts=[];for(let i=0;i<=n;i++){let a=i*Math.PI*2/n;pts.push({x:o.c.x+Math.cos(a)*(o.rx||0),y:o.c.y+Math.sin(a)*(o.ry||0)})}return pts}
function arcApproxPoints(o,n=32){let ad=arcData(o);if(!ad)return [o.a,o.m,o.b];let start=ad.aa,end=ad.ba;if(ad.ccw&&end<start)end+=Math.PI*2;if(!ad.ccw&&end>start)end-=Math.PI*2;let pts=[];for(let i=0;i<=n;i++){let a=start+(end-start)*i/n;pts.push({x:ad.c.x+Math.cos(a)*ad.r,y:ad.c.y+Math.sin(a)*ad.r})}return pts}
function exportDXF(){
  try{
    const body=objects.filter(isObjectVisible).map(dxfObj).join('');
    downloadText('iCAD_export_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.dxf',dxfHeader()+body+dxfFooter(),'application/dxf');
    log('EXPORTDXF: DXF R12-style draft downloaded');
  }catch(err){log('EXPORTDXF: '+err.message)}
}
function autosavePayload(){
  const data=drawingPayload();
  data.version='V0.98';data.autosavedAt=new Date().toISOString();
  data.objects=(data.objects||[]).map(o=>{if(o&&o.type==='image'&&o.src&&String(o.src).length>500000){return {...o,src:'',srcOmitted:true,needsRelink:true}}return o});
  return data;
}
function autosaveDraft(reason='timer'){
  if(!autosaveEnabled)return;
  try{
    const txt=JSON.stringify(autosavePayload());
    const sig=String(objects.length)+'|'+txt.length+'|'+(objects[objects.length-1]?.type||'');
    if(sig===lastAutosaveHash&&reason==='timer')return;
    icadStorage.setItem(autosaveKey,txt);
    lastAutosaveHash=sig;
    if(reason!=='timer')log('AUTOSAVE: backup saved');
  }catch(err){console.warn('iCAD autosave failed',err);if(reason!=='timer')log('AUTOSAVE: storage failed, image data may be too large')}
}
function handleAutosaveCommand(arg){
  const a=String(arg||'STATUS').toUpperCase();
  if(['ON','1','TRUE'].includes(a)){autosaveEnabled=true;icadStorage.setItem(storageKeys.autosaveEnabled,'true');startAutosaveTimer();autosaveDraft('manual');log('AUTOSAVE ON');return}
  if(['OFF','0','FALSE'].includes(a)){autosaveEnabled=false;icadStorage.setItem(storageKeys.autosaveEnabled,'false');if(autosaveTimer)clearInterval(autosaveTimer);log('AUTOSAVE OFF');return}
  if(['NOW','SAVE'].includes(a)){autosaveDraft('manual');return}
  const raw=icadStorage.getItem(autosaveKey)||icadStorage.getItem(storageKeys.legacyAutosave);log(`AUTOSAVE ${autosaveEnabled?'ON':'OFF'}${raw?': backup exists':': no backup'}`);
}
function recoverAutosaveDraft(force=false){
  const raw=icadStorage.getItem(autosaveKey)||icadStorage.getItem(storageKeys.legacyAutosave);if(!raw){log('RECOVER: no autosave backup');return false}
  if(!force){if(typeof showAutosaveRecoveryNotice==='function')showAutosaveRecoveryNotice();else log('RECOVER: autosave backup available');return false}
  loadDraftJSONText(raw);log('RECOVER: autosave backup loaded');return true;
}
function clearAutosaveDraft(){icadStorage.removeItem(autosaveKey);icadStorage.removeItem(storageKeys.legacyAutosave);lastAutosaveHash='';log('CLEARAUTOSAVE: backup removed')}
function startAutosaveTimer(){if(autosaveTimer)clearInterval(autosaveTimer);if(autosaveEnabled)autosaveTimer=setInterval(()=>autosaveDraft('timer'),15000)}
function checkAutosaveOnStartup(){
  const raw=icadStorageGet(autosaveKey,icadStorageGet(storageKeys.legacyAutosave,''));if(!raw)return;
  try{const data=JSON.parse(raw);if(data&&Array.isArray(data.objects)&&data.objects.length&&!objects.length){setTimeout(()=>{const ctl=window.__ICAD_DXF_WORKFILE_V1__;if(ctl&&typeof ctl.startupRecoveryCheck==='function')ctl.startupRecoveryCheck(raw);else recoverAutosaveDraft(false)},600)}}catch(e){}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)autosaveDraft('hidden')});
window.addEventListener('beforeunload',()=>autosaveDraft('unload'));


function ensureObjectLayer(o){
  if(!o)return '0';
  if(!o.layer)o.layer=(o.type==='image')?'REF':(layers.current||'0');
  if(!layers.items[o.layer])layers.items[o.layer]={name:o.layer,color:o.color||state.color||'#ffffff',visible:true,locked:false};
  return o.layer;
}
function layerRecord(name){name=String(name||layers.current||'0').toUpperCase();return layers.items[name]||layers.items['0']}
function isObjectVisible(o){const l=layerRecord(ensureObjectLayer(o));return l.visible!==false}
function isObjectLocked(o){const l=layerRecord(ensureObjectLayer(o));return !!(o&&o.locked)||!!(l&&l.locked)}
function layerInfo(){
  const counts={};objects.forEach(o=>{const l=ensureObjectLayer(o);counts[l]=(counts[l]||0)+1});
  const parts=Object.keys(layers.items).map(k=>{const l=layers.items[k],n=counts[k]||0;return `${k}${l.visible===false?' off':''}${l.locked?' locked':''} ${l.color||'#fff'}:${n}`});
  log(`LAYER current ${layers.current} | ${parts.join(' | ')}`);
}
function handleLayerCommand(args,rest){
  const name=(args[0]||'').toUpperCase();
  const second=(args[1]||'').toUpperCase();
  const third=args[2];
  if(!name||['INFO','LIST','?'].includes(name)){layerInfo();return}
  if(['NEW','MAKE'].includes(name)){
    const target=(second||prompt('New layer name','LAYER1')||'').toUpperCase();
    if(!target){log('LAYER NEW: enter name');return}
    if(!layers.items[target])layers.items[target]={name:target,color:resolveColor(state.color),visible:true,locked:false};
    layers.current=target;log('LAYER NEW/current: '+target);return;
  }
  if(['COLOR','COLOUR'].includes(name)){
    const target=(second||layers.current||'0').toUpperCase(), c=normalizeColor(third||args[1]);
    if(!layers.items[target])layers.items[target]={name:target,color:'#ffffff',visible:true,locked:false};
    if(!c||c==='BYLAYER'){log('LAYER COLOR: use LAYER COLOR layerName RED / #336699');return}
    layers.items[target].color=c;draw();updateTopbarProps();log(`LAYER ${target} color ${c}`);return;
  }
  if(['ON','OFF','LOCK','UNLOCK'].includes(name)){
    const target=(second||layers.current||'0').toUpperCase();
    if(!layers.items[target])layers.items[target]={name:target,color:resolveColor(state.color),visible:true,locked:false};
    if(name==='ON')layers.items[target].visible=true;
    if(name==='OFF')layers.items[target].visible=false;
    if(name==='LOCK')layers.items[target].locked=true;
    if(name==='UNLOCK')layers.items[target].locked=false;
    draw();log(`LAYER ${target} ${name}`);return
  }
  if(!layers.items[name])layers.items[name]={name,color:resolveColor(state.color),visible:true,locked:false};
  layers.current=name;updateTopbarProps();log('LAYER current: '+name);
}
function paperDims(){let w=paper.w,h=paper.h;if(paper.orientation==='LANDSCAPE'&&h>w)[w,h]=[h,w];if(paper.orientation==='PORTRAIT'&&w>h)[w,h]=[h,w];return {w,h}}
function clonePaperState(){return JSON.parse(JSON.stringify(paper))}
function syncActiveLayoutPaper(){const lay=getActiveLayout();lay.paper=clonePaperState();return lay.paper}
function applyActiveLayoutPaper(){const lay=getActiveLayout();if(lay.paper)paper={...paper,...JSON.parse(JSON.stringify(lay.paper))};else lay.paper=clonePaperState();return paper}
function layoutNames(){return Object.keys(layouts.items||{})}
function sanitizeLayoutName(name){let s=String(name||'').trim().replace(/[^\w\-一-龥]/g,'_');return s||('Layout'+(layoutNames().length+1))}
function getActiveLayout(){
  if(!layouts.items)layouts.items={};
  if(!layouts.current)layouts.current='A4';
  if(!layouts.items[layouts.current])layouts.items[layouts.current]={name:layouts.current,paper:clonePaperState(),viewports:[],layoutObjects:[],titleFields:{...titleBlockDefaults}};
  const lay=layouts.items[layouts.current];
  if(!Array.isArray(lay.viewports))lay.viewports=[];
  if(!Array.isArray(lay.layoutObjects))lay.layoutObjects=[];
  if(!lay.titleFields)lay.titleFields={...titleBlockDefaults};
  lay.titleFields={...titleBlockDefaults,...lay.titleFields};
  if(!lay.name)lay.name=layouts.current;
  return lay;
}
function defaultViewport(){
  const d=paperDims();
  const w=Math.max(80,Math.round(d.w*0.72));
  const h=Math.max(110,Math.round(d.h*0.66));
  const x=Math.round((d.w-w)/2);
  const y=Math.round((d.h-h)/2);
  return {type:'viewport',name:'Viewport 1',x,y,w,h,view:{x:w/2,y:h/2,s:1},locked:false,auto:true};
}
function ensureDefaultViewport(){
  const lay=getActiveLayout();
  if(!Array.isArray(lay.viewports))lay.viewports=[];
  if(!lay.viewports.length)lay.viewports.push(defaultViewport());
  activeViewportIndex=Math.max(0,Math.min(activeViewportIndex,lay.viewports.length-1));
  return lay.viewports[activeViewportIndex];
}
function resetDefaultViewport(){
  const lay=getActiveLayout(); lay.viewports=[defaultViewport()]; activeViewportIndex=0; updateSpaceTabs(); draw(); log('VPORT: default viewport reset');
}
function currentViewport(){return ensureDefaultViewport()}
function layoutScr(p){return{x:p.x*layoutView.s+layoutView.x,y:p.y*layoutView.s+layoutView.y}}
function layoutWrd(x,y){return{x:(x-layoutView.x)/layoutView.s,y:(y-layoutView.y)/layoutView.s}}
function viewportModelScr(p,vp=currentViewport()){const lp={x:vp.x+p.x*vp.view.s+vp.view.x,y:vp.y+p.y*vp.view.s+vp.view.y};return layoutScr(lp)}
function viewportModelWrd(x,y,vp=currentViewport()){const lp=layoutWrd(x,y);return{x:(lp.x-vp.x-vp.view.x)/vp.view.s,y:(lp.y-vp.y-vp.view.y)/vp.view.s}}
function viewportScreenRect(vp=currentViewport()){const a=layoutScr({x:vp.x,y:vp.y}),b=layoutScr({x:vp.x+vp.w,y:vp.y+vp.h});return{x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(b.x-a.x),h:Math.abs(b.y-a.y)}}
function pointInViewport(p,vp){return p.x>=vp.x&&p.x<=vp.x+vp.w&&p.y>=vp.y&&p.y<=vp.y+vp.h}
function viewportAtPoint(p){const lay=getActiveLayout();ensureDefaultViewport();for(let i=lay.viewports.length-1;i>=0;i--)if(pointInViewport(p,lay.viewports[i]))return i;return -1}
function updateSpaceTabs(){
  const tm=$('#TAB_MODEL'),tl=$('#TAB_LAYOUT');
  if(tm)tm.classList.toggle('active',currentSpace==='MODEL'&&!viewportEdit);
  if(tl){tl.textContent=(layouts.current||'Layout');tl.classList.toggle('active',currentSpace==='LAYOUT');}
  const modelSpace=currentSpace==='MODEL';
  const paperSpace=currentSpace==='LAYOUT'&&!viewportEdit;
  const viewportSpace=currentSpace==='LAYOUT'&&viewportEdit;
  wrap.classList.toggle('icad-model-space',modelSpace);
  wrap.classList.toggle('icad-paper-space',paperSpace);
  wrap.classList.toggle('icad-viewport-edit',viewportSpace);
  const label=viewportEdit?'MSPACE':currentSpace;
  note.dataset.space=label;
  window.__iCAD_LAYOUT_PAPER_SPACE_V01__?.renderTabs?.();
}
function cancelInquiryForSpaceTransition(reason='Space transition'){
  const C=window.__iCAD_COMMAND_INTERACTION_V05__,I=window.__iCAD_INQUIRY_MEASURE_V01__,st=C?.state,cmd=String(st?.session?.command||'').toUpperCase(),stage=String(st?.session?.stage||'').toUpperCase(),attributeWorkflow=cmd==='ATTDEF'||cmd==='EATTEDIT'||cmd==='ATTSYNC'||cmd==='BATTMAN'||cmd==='BURST'||(cmd==='INSERT'&&stage.startsWith('INSERT_ATTR'));
  if(st?.active&&(I?.isCommand?.(cmd)||attributeWorkflow))C.cancel(reason);
}
function switchToModelSpace(){cancelInquiryForSpaceTransition('MODEL switch');selectedViewportIndex=-1;currentSpace='MODEL';viewportEdit=false;view=modelView;selected.clear();resetTransient();updateSpaceTabs();draw();log('MODEL: full model space, paper guides hidden')}
function switchToLayoutSpace(doFit=false){cancelInquiryForSpaceTransition('LAYOUT switch');currentSpace='LAYOUT';viewportEdit=false;view=layoutView;selected.clear();resetTransient();ensureDefaultViewport();updateSpaceTabs();if(doFit)zoomPaper();else{draw();log('LAYOUT: paper space / viewport ready')}}
function enterViewportEdit(idx=activeViewportIndex){cancelInquiryForSpaceTransition('MSPACE switch');selectedViewportIndex=-1;currentSpace='LAYOUT';ensureDefaultViewport();activeViewportIndex=Math.max(0,Math.min(idx,getActiveLayout().viewports.length-1));viewportEdit=true;view=currentViewport().view;selected.clear();resetTransient();updateSpaceTabs();draw();log('MSPACE: editing model through viewport. Esc / PSPACE returns to layout')}
function exitViewportEdit(){if(!viewportEdit)return false;cancelInquiryForSpaceTransition('PSPACE switch');selectedViewportIndex=-1;viewportEdit=false;view=layoutView;selected.clear();resetTransient();updateSpaceTabs();if(typeof u1RefreshTop==='function')u1RefreshTop(true);draw();log('PSPACE: returned to layout / selection cleared');return true}
function fitActiveViewportToModel(){
  ensureDefaultViewport(); const vp=currentViewport();
  const visible=objects.filter(isObjectVisible);
  if(!visible.length){vp.view={x:vp.w/2,y:vp.h/2,s:1}; if(viewportEdit)view=vp.view; draw(); log('VPORTFIT: empty model centered'); return;}
  const b=visible.map(bbox).reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)}));
  const bw=Math.max(1,b.maxx-b.minx),bh=Math.max(1,b.maxy-b.miny),pad=Math.max(4,Math.min(vp.w,vp.h)*.05);
  vp.view.s=Math.max(.001,Math.min(200,Math.min((vp.w-pad*2)/bw,(vp.h-pad*2)/bh)));
  vp.view.x=vp.w/2-((b.minx+b.maxx)/2)*vp.view.s;
  vp.view.y=vp.h/2-((b.miny+b.maxy)/2)*vp.view.s;
  if(viewportEdit)view=vp.view; draw(); log('VPORTFIT: model fitted inside viewport');
}

const ICAD_TABLE_V01={version:'iCAD TABLE Core v0.1',defaultCols:3,defaultRows:3};
function icadTableGridLines(o){if(!o||o.type!=='table'||!o.a||!o.b)return[];const cols=Math.max(1,Math.floor(Number(o.cols)||3)),rows=Math.max(1,Math.floor(Number(o.rows)||3)),minx=Math.min(o.a.x,o.b.x),maxx=Math.max(o.a.x,o.b.x),miny=Math.min(o.a.y,o.b.y),maxy=Math.max(o.a.y,o.b.y),out=[];for(let i=0;i<=cols;i++){const x=minx+(maxx-minx)*i/cols;out.push({type:'line',a:{x,y:miny},b:{x,y:maxy},layer:o.layer,color:o.color,lw:o.lw,linetype:o.linetype,tableSourceId:o.entityId||null})}for(let j=0;j<=rows;j++){const y=miny+(maxy-miny)*j/rows;out.push({type:'line',a:{x:minx,y},b:{x:maxx,y},layer:o.layer,color:o.color,lw:o.lw,linetype:o.linetype,tableSourceId:o.entityId||null})}return out}
function icadTableCreate(a,b,opts={}){if(!a||!b||![a.x,a.y,b.x,b.y].every(Number.isFinite)){log('TABLE: invalid point');return false}if(Math.abs(a.x-b.x)<=geometryTolerance||Math.abs(a.y-b.y)<=geometryTolerance){log('TABLE: table window must have non-zero width and height');return false}const lr=layerRecord(layers.current);if(lr?.locked||lr?.frozen){log(`TABLE: current layer ${layers.current} is ${lr.locked?'locked':'frozen'}`);return false}const arr=activeEditObjects();historyPrepare('TABLE');const o=applyDefaults({type:'table',tableVersion:1,tableMode:'WINDOW',a:cloneObj(a),b:cloneObj(b),cols:3,rows:3,cells:[],layer:layers.current,color:state.color,lw:state.lw,linetype:state.linetype,...(opts.paperSpace?{paperSpace:true,layout:layouts.current}:{})});arr.push(o);if(typeof v300EnsureStableIds==='function')v300EnsureStableIds(arr);selected.clear();selected.add(arr.length-1);lastCreatedIndex=arr.length-1;hoverIndex=-1;historyCommit();draw();log(`${opts.paperSpace?'LAYOUT ':''}TABLE placed · ${o.cols}x${o.rows}`);return true}
ICAD_TABLE_V01.gridLines=icadTableGridLines;ICAD_TABLE_V01.create=icadTableCreate;window.__iCAD_TABLE_V01__=ICAD_TABLE_V01;
function layoutPushObject(o){const arr=currentLayoutObjects();arr.push(applyDefaults({...o,paperSpace:true,layout:layouts.current,layer:o.layer||layers.current}));selected.clear();selected.add(arr.length-1);hoverIndex=-1;draw();return arr.length-1}
function cloneLayoutObject(o){return cloneObj(o)}
function paperDrawingObjectFromTemp(){return temp?cloneLayoutObject(temp):null}
function isLayoutDrawingMode(m){return ['LINE','XLINE','RECT','CIRCLE','DONUT','ELLIPSE','ELLIPSEARC','POLYGON','POINT','TEXT','MTEXT','TABLE','HATCH','GRADIENT','PLINE','SPLINE','REVISION','SKETCH'].includes(m)||isDimensionMode(m)}
function hitLayoutObject(p,tol=7/(layoutView.s||1)){
  const arr=currentLayoutObjects();
  for(let i=arr.length-1;i>=0;i--){const o=arr[i];if(!o||!isObjectVisible(o))continue;
    if(o.type==='line'){if(pointSegDist(p,o.a,o.b)<tol)return i}if(o.type==='xline'){const dx=o.b.x-o.a.x,dy=o.b.y-o.a.y,L=Math.hypot(dx,dy);if(L>geometryTolerance&&Math.abs((p.x-o.a.x)*dy-(p.y-o.a.y)*dx)/L<tol)return i}
    if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){for(let j=1;j<(o.pts||[]).length;j++){if(pointSegDist(p,o.pts[j-1],o.pts[j])<tol)return i}}
    if(o.type==='arc'){if(pointSegDist(p,o.a,o.m)<tol||pointSegDist(p,o.m,o.b)<tol)return i;let ad=arcData(o);if(ad&&Math.abs(dist(p,ad.c)-ad.r)<tol)return i}
    if(o.type==='rect'||o.type==='table'||o.type==='image'||o.type==='wipeout'||o.type==='block'){let b=bbox(o);if(p.x>=b.minx-tol&&p.x<=b.maxx+tol&&p.y>=b.miny-tol&&p.y<=b.maxy+tol)return i}
    if(o.type==='circle'&&Math.abs(dist(p,o.c)-o.r)<tol)return i;
    if(o.type==='ellipse'||o.type==='ellipsearc'){let v=Math.pow((p.x-o.c.x)/(o.rx||1),2)+Math.pow((p.y-o.c.y)/(o.ry||1),2);if(Math.abs(v-1)<tol/Math.max(1,Math.min(Math.abs(o.rx),Math.abs(o.ry))))return i}
    if((o.type==='text'||o.type==='mtext')&&dist(p,o.p)<tol*3)return i;
    if(o.type==='point'&&dist(p,o.p)<tol*1.5)return i;
    if((o.type==='dimension'||o.type==='leader'||o.type==='centermark')&&hitDimension(o,p,tol))return i;
  }
  return -1;
}
function drawLayoutObjects(){const arr=currentLayoutObjects();arr.forEach((o,i)=>drawObj(o,!viewportEdit&&(selected.has(i)||i===hoverIndex)));if(!viewportEdit&&temp)drawObj(temp,true);if(!viewportEdit)drawGhost();if(!viewportEdit)drawLayoutGrips()}
function drawLayoutGrips(){if(viewportEdit)return;const arr=currentLayoutObjects();for(const i of selected){const o=arr[i];if(!o||!isObjectVisible(o))continue;for(const g of layoutObjectGripPoints(o)){let s=layoutScr(g.p),d=document.createElement('div');d.className='grip';d.style.left=s.x+'px';d.style.top=s.y+'px';d.dataset.kind=g.kind||'';wrap.appendChild(d);d.style.display='block'}}}
function layoutObjectGripPoints(o){
  const pts=[];if(!o)return pts;
  const add=(p,kind,key,index)=>{if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))pts.push({p,kind,key,index})};
  if(o.type==='line'){add(o.a,'point','a');add(o.b,'point','b');add({x:(o.a.x+o.b.x)/2,y:(o.a.y+o.b.y)/2},'move')}
  else if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){(o.pts||[]).forEach((p,i)=>add(p,'vertex','pts',i))}
  else if(o.type==='arc'){add(o.a,'point','a');add(o.m,'point','m');add(o.b,'point','b')}
  else if(o.type==='rect'||o.type==='table'||o.type==='image'||o.type==='wipeout'){let b=bbox(o);add({x:b.minx,y:b.miny},'rect-tl');add({x:b.maxx,y:b.miny},'rect-tr');add({x:b.maxx,y:b.maxy},'rect-br');add({x:b.minx,y:b.maxy},'rect-bl');add({x:(b.minx+b.maxx)/2,y:(b.miny+b.maxy)/2},'move')}
  else if(o.type==='circle'){add(o.c,'point','c');add({x:o.c.x+o.r,y:o.c.y},'radius');add({x:o.c.x-o.r,y:o.c.y},'radius');add({x:o.c.x,y:o.c.y+o.r},'radius');add({x:o.c.x,y:o.c.y-o.r},'radius')}
  else if(o.type==='donut'){add(o.c,'point','c');add({x:o.c.x+o.r2,y:o.c.y},'radius2');add({x:o.c.x+o.r1,y:o.c.y},'radius1')}
  else if(o.type==='ellipse'||o.type==='ellipsearc'){add(o.c,'point','c');add({x:o.c.x+o.rx,y:o.c.y},'ellipse-rx');add({x:o.c.x-o.rx,y:o.c.y},'ellipse-rx');add({x:o.c.x,y:o.c.y+o.ry},'ellipse-ry');add({x:o.c.x,y:o.c.y-o.ry},'ellipse-ry')}
  else if(o.type==='text'||o.type==='mtext'||o.type==='point'||o.type==='block'){add(o.p,'point','p')}
  else if(o.type==='dimension'){['a','b','p','c','v'].forEach(k=>add(o[k],'point',k))}
  else if(o.type==='leader'){add(o.a,'point','a');add(o.b,'point','b')}
  else if(o.type==='centermark'){add(o.c,'point','c')}
  return pts;
}
function hitLayoutGrip(p){
  if(currentSpace!=='LAYOUT'||viewportEdit||!selected.size)return null;
  const arr=currentLayoutObjects(),tol=8/Math.max(.001,layoutView.s);
  for(const i of [...selected].reverse()){
    const o=arr[i];if(!o||!isObjectVisible(o)||isObjectLocked(o))continue;
    for(const g of layoutObjectGripPoints(o)){if(dist(p,g.p)<=tol)return {index:i,grip:g}}
  }
  return null;
}
function startLayoutGripDrag(hit,p){layoutGripDrag={index:hit.index,grip:hit.grip,start:cloneObj(p),original:cloneObj(currentLayoutObjects()[hit.index])};log(`GRIP: editing Layout object ${hit.index+1} (${hit.grip.kind})`)}
function updateLayoutGripDrag(p){
  if(!layoutGripDrag)return;const arr=currentLayoutObjects();let o=cloneObj(layoutGripDrag.original),g=layoutGripDrag.grip,dx=p.x-layoutGripDrag.start.x,dy=p.y-layoutGripDrag.start.y;
  if(g.kind==='move'){moveObj(o,dx,dy)}
  else if(g.kind==='point'&&g.key&&o[g.key]){o[g.key]=cloneObj(p)}
  else if(g.kind==='vertex'&&o.pts&&Number.isFinite(g.index)){o.pts[g.index]=cloneObj(p)}
  else if(String(g.kind).startsWith('rect-')){const b=bbox(layoutGripDrag.original);let minx=b.minx,miny=b.miny,maxx=b.maxx,maxy=b.maxy;if(g.kind==='rect-tl'){minx=p.x;miny=p.y}else if(g.kind==='rect-tr'){maxx=p.x;miny=p.y}else if(g.kind==='rect-br'){maxx=p.x;maxy=p.y}else if(g.kind==='rect-bl'){minx=p.x;maxy=p.y}o.a={x:minx,y:miny};o.b={x:maxx,y:maxy}}
  else if(g.kind==='radius'){o.r=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='radius1'){o.r1=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='radius2'){o.r2=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='ellipse-rx'){o.rx=p.x-o.c.x}
  else if(g.kind==='ellipse-ry'){o.ry=p.y-o.c.y}
  arr[layoutGripDrag.index]=o;
}

const gripInteractionConfig={visualPx:7,acquirePx:11,releasePx:15};
function hitModelGrip(p){
  if(!gripSettings.model||!selected.size)return null;
  const raw=snapMagnetState?.raw||p,arr=objects,tol=gripInteractionConfig.acquirePx/Math.max(.001,view.s),release=gripInteractionConfig.releasePx/Math.max(.001,view.s);let best=null,bd=tol;
  if(modelGripHover&&selected.has(modelGripHover.index)&&dist(raw,modelGripHover.grip.p)<=release)return {index:modelGripHover.index,grip:cloneObj(modelGripHover.grip),distance:dist(raw,modelGripHover.grip.p),held:true};
  for(const i of [...selected].reverse()){
    const o=arr[i];if(!o||!isObjectVisible(o)||isObjectLocked(o))continue;
    for(const g of v31GripPoints(o)){const d=dist(raw,g.p);if(d<=bd){bd=d;best={index:i,grip:g,distance:d}}}
  }
  return best;
}
function startModelGripDrag(hit,p){modelGripDrag={index:hit.index,grip:hit.grip,start:cloneObj(p),original:cloneObj(objects[hit.index])};log(`MGRIP: editing Model object ${hit.index+1} (${hit.grip.kind})`)}
function updateModelGripDrag(p){
  if(!modelGripDrag)return;let o=cloneObj(modelGripDrag.original),g=modelGripDrag.grip,dx=p.x-modelGripDrag.start.x,dy=p.y-modelGripDrag.start.y;
  if(g.kind==='move'){moveObj(o,dx,dy)}
  else if(g.kind==='point'&&g.key&&o[g.key]){o[g.key]=cloneObj(p)}
  else if(g.kind==='vertex'&&o.pts&&Number.isFinite(g.index)){o.pts[g.index]=cloneObj(p)}
  else if(String(g.kind).startsWith('rect-')){const b=bbox(modelGripDrag.original);let minx=b.minx,miny=b.miny,maxx=b.maxx,maxy=b.maxy;if(g.kind==='rect-tl'){minx=p.x;miny=p.y}else if(g.kind==='rect-tr'){maxx=p.x;miny=p.y}else if(g.kind==='rect-br'){maxx=p.x;maxy=p.y}else if(g.kind==='rect-bl'){minx=p.x;maxy=p.y}o.a={x:minx,y:miny};o.b={x:maxx,y:maxy}}
  else if(g.kind==='radius'){o.r=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='radius1'){o.r1=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='radius2'){o.r2=Math.max(.5,dist(o.c,p))}
  else if(g.kind==='ellipse-rx'){o.rx=p.x-o.c.x}
  else if(g.kind==='ellipse-ry'){o.ry=p.y-o.c.y}
  objects[modelGripDrag.index]=o;
}
function modelGripQaStatus(){const modelSel=[...selected].filter(i=>objects[i]).length;log(`MODELGRIPQA V0.98: model grip editing ${gripSettings.model?'ON':'OFF'}, selected ${modelSel}, hot ${gripSettings.hot}px; drag blue grips in Model Space or MSPACE`)}

function hitViewportFrame(sx,sy,tol=6){
  if(currentSpace!=='LAYOUT'||viewportEdit)return -1;const lay=getActiveLayout();
  for(let i=lay.viewports.length-1;i>=0;i--){const r=viewportScreenRect(lay.viewports[i]);
    const inside=sx>=r.x-tol&&sx<=r.x+r.w+tol&&sy>=r.y-tol&&sy<=r.y+r.h+tol;
    const near=inside&&(Math.abs(sx-r.x)<=tol||Math.abs(sx-(r.x+r.w))<=tol||Math.abs(sy-r.y)<=tol||Math.abs(sy-(r.y+r.h))<=tol);
    if(near)return i;
  }return -1;
}
function viewportGripPoints(index=selectedViewportIndex){
  const lay=getActiveLayout(),vp=lay.viewports[index];if(!vp)return [];
  const r=viewportScreenRect(vp),mx=r.x+r.w/2,my=r.y+r.h/2;
  return [
   ['tl',r.x,r.y],['top',mx,r.y],['tr',r.x+r.w,r.y],['right',r.x+r.w,my],
   ['br',r.x+r.w,r.y+r.h],['bottom',mx,r.y+r.h],['bl',r.x,r.y+r.h],['left',r.x,my],
   ['move',mx,my]
  ].map(([kind,x,y])=>({kind,x,y}));
}
function drawViewportSelectionGrips(){
  if(currentSpace!=='LAYOUT'||viewportEdit||selectedViewportIndex<0)return;
  const lay=getActiveLayout();if(!lay.viewports[selectedViewportIndex])return;
  viewportGripPoints().forEach(g=>{const d=document.createElement('div');d.className='grip viewport-frame-grip'+(g.kind==='move'?' viewport-move-grip':'');d.style.left=g.x+'px';d.style.top=g.y+'px';d.dataset.kind=g.kind;wrap.appendChild(d);d.style.display='block'});
}
function hitViewportGrip(sx,sy){
  if(currentSpace!=='LAYOUT'||viewportEdit||selectedViewportIndex<0)return null;const tol=8;
  for(const g of viewportGripPoints(selectedViewportIndex))if(Math.hypot(sx-g.x,sy-g.y)<=tol)return {index:selectedViewportIndex,kind:g.kind};
  return null;
}
function startViewportGripDrag(hit){
  const lay=getActiveLayout();activeViewportIndex=hit.index;selectedViewportIndex=hit.index;
  const lp=layoutWrd(mouse.x,mouse.y);
  viewportGripDrag={index:hit.index,kind:hit.kind,start:cloneObj(lp),original:cloneObj(lay.viewports[hit.index])};
  viewportGripHot=true;draw();log(`VPGRIP: ${hit.kind} grip active — move pointer, click to accept, Esc to cancel`)
}
function commitViewportGripEdit(){
  if(!viewportGripDrag)return false;
  viewportGripDrag=null;viewportGripHot=false;historyCommit?.();draw();log('VPGRIP: viewport frame edit accepted');return true
}
function cancelViewportGripEdit(){
  if(!viewportGripDrag)return false;
  const lay=getActiveLayout(),d=viewportGripDrag;
  if(lay.viewports[d.index])Object.assign(lay.viewports[d.index],cloneObj(d.original));
  viewportGripDrag=null;viewportGripHot=false;historyRollback?.();draw();log('VPGRIP: viewport frame edit cancelled');return true
}
function updateViewportGripDrag(){
  if(!viewportGripDrag)return;const lay=getActiveLayout(),vp=lay.viewports[viewportGripDrag.index];if(!vp)return;const p=layoutWrd(mouse.x,mouse.y),o=viewportGripDrag.original,dx=p.x-viewportGripDrag.start.x,dy=p.y-viewportGripDrag.start.y,min=8;let x=o.x,y=o.y,w=o.w,h=o.h,k=viewportGripDrag.kind;
  if(k==='move'){x=o.x+dx;y=o.y+dy}
  else{
   if(k==='left'||k==='tl'||k==='bl'){x=o.x+dx;w=o.w-dx} if(k==='right'||k==='tr'||k==='br'){w=o.w+dx}
   if(k==='top'||k==='tl'||k==='tr'){y=o.y+dy;h=o.h-dy} if(k==='bottom'||k==='bl'||k==='br'){h=o.h+dy}
   if(w<min){if(k==='left'||k==='tl'||k==='bl')x=o.x+o.w-min;w=min}
   if(h<min){if(k==='top'||k==='tl'||k==='tr')y=o.y+o.h-min;h=min}
  }
  vp.x=x;vp.y=y;vp.w=w;vp.h=h;
}
function layoutDimensionAtPoint(p){const arr=currentLayoutObjects();
  if(mode==='CENTERMARK'){const i=hitLayoutObject(p),o=arr[i];if(i<0||!o||!['circle','arc'].includes(o.type)){log('CENTERMARK: select layout circle / arc');return}const ad=o.type==='arc'?arcData(o):null,c=o.type==='circle'?o.c:ad?.c,r=o.type==='circle'?o.r:ad?.r;if(!c){log('CENTERMARK: invalid arc');return}layoutPushObject({type:'centermark',c:cloneObj(c),r,color:state.color,lw:state.lw,linetype:state.linetype,layer:layers.current});log('CENTERMARK placed in Layout');return}
  if(mode==='DIMRADIUS'||mode==='DIMDIAMETER'){const i=hitLayoutObject(p),o=arr[i];if(i<0||!o||!['circle','arc'].includes(o.type)){log(`${mode}: select layout circle / arc`);return}const ad=o.type==='arc'?arcData(o):null,c=o.type==='circle'?o.c:ad?.c,r=o.type==='circle'?o.r:ad?.r;if(!c){log(`${mode}: invalid arc`);return}const pp={x:c.x+r*.92,y:c.y-r*.38};layoutPushObject({type:'dimension',dim:mode==='DIMDIAMETER'?'diameter':'radius',c:cloneObj(c),r,p:pp,color:state.color,lw:state.lw,linetype:state.linetype,size:state.textSize||22,layer:layers.current});log(`${mode} placed in Layout`);return}
  if(!dimPoints)dimPoints=[];dimPoints.push(cloneObj(p));
  if(mode==='DIMLINEAR'||mode==='DIMALIGNED'){if(dimPoints.length===1){log(`${mode}: specify second extension point`);return}if(dimPoints.length===2){log(`${mode}: specify dimension line location`);return}const a=dimPoints[0],b=dimPoints[1],q=dimPoints[2],axis=Math.abs(b.x-a.x)>=Math.abs(b.y-a.y)?'H':'V';layoutPushObject(makeDimObject(mode==='DIMLINEAR'?'linear':'aligned',a,b,q,{axis,paperSpace:true,layout:layouts.current}));dimPoints=null;temp=null;log(`${mode} placed in Layout`);return}
  if(mode==='DIMANGULAR'){if(dimPoints.length===1){log('DIMANGULAR: specify first arm point');return}if(dimPoints.length===2){log('DIMANGULAR: specify second arm point');return}const v=dimPoints[0],a=dimPoints[1],b=dimPoints[2],p3={x:v.x+(a.x-v.x+b.x-v.x)/2,y:v.y+(a.y-v.y+b.y-v.y)/2};layoutPushObject(makeDimObject('angle',a,b,p3,{v:cloneObj(v),a:cloneObj(a),b:cloneObj(b),paperSpace:true,layout:layouts.current}));dimPoints=null;temp=null;log('DIMANGULAR placed in Layout');return}
  if(mode==='LEADER'){if(dimPoints.length===1){log('LEADER: specify landing point');return}const txt=prompt('Leader text','NOTE')||'NOTE';layoutPushObject({type:'leader',a:cloneObj(dimPoints[0]),b:cloneObj(dimPoints[1]),text:txt,color:state.color,lw:state.lw,linetype:state.linetype,size:state.textSize||22,layer:layers.current});dimPoints=null;temp=null;log('LEADER placed in Layout');return}
}
function handleLayoutMouseDown(e,p){
  if(viewportEdit)return false;
  const arr=currentLayoutObjects();
  if(mode==='SELECT'){
    const li=hitLayoutObject(p);
    if(li>=0){selectedViewportIndex=-1;if(!e.shiftKey)selected.clear();addSelectionWithGroup(li);draw();log(`Layout object selected ${selected.size}. Paper Space annotation active`);return true}
    const vi=hitViewportFrame(mouse.x,mouse.y);
    if(vi>=0){activeViewportIndex=vi;selectedViewportIndex=vi;selected.clear();draw();log('Viewport frame selected. Drag grips to resize/move; double-click inside or type MSPACE to edit model');return true}
    if(!e.shiftKey){selected.clear();selectedViewportIndex=-1}draw();log('LAYOUT: paper space. Click viewport border to select frame; double-click inside / MSPACE edits model');return false;
  }
  if(mode==='ZOOMW')return false;
  if(isDimensionMode(mode)){layoutDimensionAtPoint(p);return true}
  if(['LINE','XLINE','RECT','CIRCLE','DONUT','ELLIPSE','ELLIPSEARC','POLYGON'].includes(mode)){
    if(!basePoint){basePoint=p;log('LAYOUT '+mode+': specify next point');return true}
    if(temp)layoutPushObject(temp);if(mode==='LINE')basePoint=temp?.b||p;else basePoint=null;temp=null;log('LAYOUT '+mode+' placed');return true
  }
  if(mode==='IMAGEATTACH'||mode==='IMAGE'){
    if(!bitmapPendingData){bitmapFile?.click();log('PAPERIMAGE: choose bitmap / logo');return true}
    if(!basePoint){basePoint=p;temp=null;log('PAPERIMAGE: specify opposite paper-space corner');return true}
    layoutPushObject({type:'image',a:cloneObj(basePoint),b:cloneObj(p),src:bitmapPendingData,name:bitmapPendingName||'paper image',opacity:bitmapDefaultOpacity,locked:false,color:state.color,lw:1,externalRef:true,fit:bitmapFitMode,naturalW:bitmapPendingNatural.w||0,naturalH:bitmapPendingNatural.h||0,layer:'REF'});
    basePoint=null;temp=null;log('PAPERIMAGE placed in Layout');return true
  }
  if(mode==='POINT'){layoutPushObject({type:'point',p,color:state.color,lw:state.lw,linetype:state.linetype});log('POINT placed in Layout');return true}
  if(mode==='MTEXT'){
    if(!basePoint){basePoint=cloneObj(p);temp=null;log('LAYOUT MTEXT: specify opposite corner [Height/Justify/Line spacing/Rotation/Style/Width]');return true}
    const a=cloneObj(basePoint),b=cloneObj(p),r=icadMTextWorldRect(a,b);basePoint=null;temp=null;if(Math.abs(a.x-b.x)<=geometryTolerance||Math.abs(a.y-b.y)<=geometryTolerance){log('LAYOUT MTEXT: text window must have non-zero width and height');return true}const lr=layerRecord(layers.current);if(lr?.locked||lr?.frozen){log(`LAYOUT MTEXT: current layer ${layers.current} is ${lr.locked?'locked':'frozen'}`);return true}const w=Math.max(20,r.maxx-r.minx),h=Math.max((state.textSize||22)*2,r.maxy-r.miny),rect={minx:r.minx,miny:r.miny,maxx:r.minx+w,maxy:r.miny+h};
    icadOpenMTextEditor(rect,{text:'',font:state.textFont||'Arial',size:state.textSize||22,align:state.textAlign||'left',lineSpacing:1.25,color:state.color,byLayer:true},fmt=>{historyPrepare('MTEXT');layoutPushObject({type:'mtext',p:{x:rect.minx,y:rect.miny+(fmt.size||22)},text:fmt.text,size:fmt.size,font:fmt.font,align:fmt.align,lineSpacing:fmt.lineSpacing,mtextWidth:w,bold:fmt.bold,italic:fmt.italic,underline:fmt.underline,color:fmt.color,lw:state.lw||1,linetype:state.linetype,layer:layers.current});if(typeof v300EnsureStableIds==='function')v300EnsureStableIds(currentLayoutObjects());historyCommit();draw();log('MTEXT placed in Layout')},()=>log('MTEXT cancelled'));return true
  }
  if(mode==='TEXT'){
    const t=prompt('Text','TEXT');if(t){layoutPushObject({type:'text',p,text:t,size:state.textSize||22,font:state.textFont||'Arial',align:state.textAlign||'left',color:state.color,lw:state.lw||1,linetype:state.linetype});log('TEXT placed in Layout')}return true
  }
  if(mode==='TABLE'){if(!basePoint){basePoint=p;log('LAYOUT TABLE: specify opposite corner');return true}else{const a=basePoint;basePoint=null;icadTableCreate(a,p,{paperSpace:true});return true}}
  if(mode==='BOUNDARY'||mode==='HATCH'||mode==='GRADIENT'){const i=hitLayoutObject(p);if(i>-1){selected.clear();selected.add(i);if(mode==='BOUNDARY'&&window.__iCAD_P1__?.makeBoundary){const n=window.__iCAD_P1__.makeBoundary('SELECTED');if(n>0)log('BOUNDARY created in Layout');else log('BOUNDARY: selected Layout object must form a valid closed boundary')}else if(mode==='HATCH'&&window.__iCAD_P1__?.applyHatch){const n=window.__iCAD_P1__.applyHatch();if(n>0)log('HATCH created in Layout');else log('HATCH: selected Layout object must form a valid closed boundary')}else if(mode==='GRADIENT'&&window.__iCAD_P1__?.applyGradient){const n=window.__iCAD_P1__.applyGradient();if(n>0)log('GRADIENT created in Layout');else log('GRADIENT: selected Layout object must form a valid closed boundary')}else log(mode+': drafting boundary/fill authority unavailable')}else log(mode+': select layout closed object');return true}
  if(mode==='ERASE'){eraseSelectHit(hitLayoutObject(p));return true}
  if(mode==='MOVE'||mode==='COPY'||mode==='STRETCH'){
    if(!selected.size){let i=hitLayoutObject(p);if(i>-1){selected.add(i);draw();log(mode+': specify base point for Layout object')}else log(mode+': select Layout object first');return true}
    if(!opBase){opBase=p;ghost=null;log(mode+': specify second point');return true}
    let dx=p.x-opBase.x,dy=p.y-opBase.y;if(mode==='MOVE'||mode==='STRETCH'){selected.forEach(i=>moveObj(arr[i],dx,dy));log(mode+' Layout done')}else{let added=[];selected.forEach(i=>{let o=cloneLayoutObject(arr[i]);moveObj(o,dx,dy);arr.push(o);added.push(arr.length-1)});selected.clear();added.forEach(i=>selected.add(i));log('COPY Layout done')}opBase=null;ghost=null;draw();return true
  }
  if(mode==='ROTATE'||mode==='SCALE'){
    if(!selected.size){let i=hitLayoutObject(p);if(i>-1){selected.add(i);draw();log(mode+': specify base point for Layout object')}else log(mode+': select Layout object first');return true}
    if(!opBase){opBase=p;ghost=null;log(mode+': specify action point');return true}
    if(mode==='ROTATE'){let ang=Math.atan2(p.y-opBase.y,p.x-opBase.x);selected.forEach(i=>{arr[i]=rotateObj(arr[i],opBase,ang)});log('ROTATE Layout done')}
    else{let f=Math.max(.05,dist(opBase,p)/(grid*3));selected.forEach(i=>{arr[i]=scaleObj(arr[i],opBase,f)});log('SCALE Layout done '+f.toFixed(2))}
    opBase=null;ghost=null;draw();return true
  }
  if(mode==='MATCHPROP'){let i=hitLayoutObject(p);if(i<0){log('MATCHPROP: select Layout source or target');return true}if(matchSource===null){matchSource=i;selected.clear();selected.add(i);draw();log('MATCHPROP: select Layout target object')}else{copyProps(arr[matchSource],arr[i]);selected.clear();selected.add(i);matchSource=null;draw();log('MATCHPROP Layout done')}return true}
  if(['OFFSET','TRIM','EXTEND','JOIN','BREAK','BREAKPOINT'].includes(mode)){log('LAYOUT: this geometry edit remains Model-space only. Use MSPACE for model geometry.');return true}
  return false;
}


function makeViewport(x,y,w,h,name='Viewport',auto=false){return {type:'viewport',name,x,y,w:Math.max(8,w),h:Math.max(8,h),view:{x:Math.max(8,w)/2,y:Math.max(8,h)/2,s:1},locked:false,auto}}
function setViewportTiling(count=1){
  count=Math.max(1,Math.min(4,parseInt(count)||1));
  const lay=getActiveLayout(),d=paperDims(),m=Math.max(8,Math.min(20,d.w*.08,d.h*.08)),gap=Math.max(4,Math.min(d.w,d.h)*.025);
  const area={x:m,y:m,w:Math.max(20,d.w-m*2),h:Math.max(20,d.h-m*2)};
  let vps=[];
  if(count===1)vps=[makeViewport(area.x,area.y,area.w,area.h,'Viewport 1',true)];
  if(count===2){const w=(area.w-gap)/2;vps=[makeViewport(area.x,area.y,w,area.h,'Viewport 1',true),makeViewport(area.x+w+gap,area.y,w,area.h,'Viewport 2',true)]}
  if(count===3){const w=(area.w-gap)/2,h=(area.h-gap)/2;vps=[makeViewport(area.x,area.y,w,h,'Viewport 1',true),makeViewport(area.x+w+gap,area.y,w,h,'Viewport 2',true),makeViewport(area.x,area.y+h+gap,area.w,h,'Viewport 3',true)]}
  if(count===4){const w=(area.w-gap)/2,h=(area.h-gap)/2;vps=[makeViewport(area.x,area.y,w,h,'Viewport 1',true),makeViewport(area.x+w+gap,area.y,w,h,'Viewport 2',true),makeViewport(area.x,area.y+h+gap,w,h,'Viewport 3',true),makeViewport(area.x+w+gap,area.y+h+gap,w,h,'Viewport 4',true)]}
  lay.viewports=vps;activeViewportIndex=0;lay.viewports.forEach((_,i)=>{activeViewportIndex=i;fitActiveViewportToModel()});activeViewportIndex=0;updateSpaceTabs();draw();log(`VPORT ${count}: tiled viewport layout created`)
}
function addViewport(){
  const lay=getActiveLayout(),d=paperDims(),n=lay.viewports.length+1,m=Math.max(8,Math.min(18,d.w*.07,d.h*.07));
  const w=Math.max(35,d.w*.42),h=Math.max(35,d.h*.36),x=Math.min(d.w-w-m,m+(n-1)*8),y=Math.min(d.h-h-m,m+(n-1)*8);
  lay.viewports.push(makeViewport(Math.max(m,x),Math.max(m,y),w,h,'Viewport '+n,false));activeViewportIndex=lay.viewports.length-1;fitActiveViewportToModel();updateSpaceTabs();draw();log('VPORTADD: viewport added')
}
function deleteActiveViewport(){
  const lay=getActiveLayout();ensureDefaultViewport();if(lay.viewports.length<=1){log('VPORTDEL: keep at least one viewport');return}
  lay.viewports.splice(activeViewportIndex,1);activeViewportIndex=Math.max(0,Math.min(activeViewportIndex,lay.viewports.length-1));selectedViewportIndex=-1;viewportEdit=false;view=layoutView;updateSpaceTabs();draw();log('VPORTDEL: active viewport deleted')
}
function setActiveViewportLock(v){const vp=currentViewport();vp.locked=!!v;draw();log(`VPLOCK ${vp.locked?'ON':'OFF'}`)}
function setViewportFrame(v){plotSettings.viewportFrame=!!v;draw();log(`VPORTFRAME ${plotSettings.viewportFrame?'ON':'OFF'}`)}
function setActiveViewportScale(v){const n=parseFloat(v);if(!Number.isFinite(n)||n<=0){log(`VPSCALE ${currentViewport().view.s.toFixed(4)}. Use VPSCALE 1 or 0.5`);return}const vp=currentViewport();vp.view.s=Math.max(.001,Math.min(200,n));if(viewportEdit)view=vp.view;draw();log(`VPSCALE ${vp.view.s}`)}
function handleViewportCommand(args=[]){
  const a=String(args[0]||'').toUpperCase(),b=args[1];
  if(['2','3','4'].includes(a)){setViewportTiling(parseInt(a));return}
  if(['ADD','NEW','CREATE'].includes(a)){addViewport();return}
  if(['DEL','DELETE','REMOVE'].includes(a)){deleteActiveViewport();return}
  if(['LOCK','L'].includes(a)){setActiveViewportLock(!(String(b||'ON').toUpperCase()==='OFF'));return}
  if(['UNLOCK','U'].includes(a)){setActiveViewportLock(false);return}
  if(['SCALE','S'].includes(a)){setActiveViewportScale(b);return}
  if(['FRAME'].includes(a)){setViewportFrame(!['OFF','0','FALSE'].includes(String(b||'ON').toUpperCase()));return}
  resetDefaultViewport();fitActiveViewportToModel();
}
function layoutInfo(){const names=layoutNames();const details=names.map(n=>`${n}${n===layouts.current?'*':''}:${(layouts.items[n].viewports||[]).length}vp/${(layouts.items[n].layoutObjects||[]).length}lo`).join(' | ');log(`LAYOUTLIST: ${details}`)}
function switchLayoutByName(name){syncActiveLayoutPaper();const key=sanitizeLayoutName(name);if(!layouts.items[key]){log('LAYOUT SET: not found. Use LAYOUT NEW '+key);return}layouts.current=key;applyActiveLayoutPaper();activeViewportIndex=0;ensureDefaultViewport();switchToLayoutSpace(true);log('LAYOUT SET: '+key)}
function handleLayoutCommand(args=[]){
  const a=String(args[0]||'').toUpperCase();
  if(!a){switchToLayoutSpace(true);return}
  if(['LIST','INFO','?'].includes(a)){layoutInfo();return}
  if(['NEW','CREATE'].includes(a)){syncActiveLayoutPaper();const key=sanitizeLayoutName(args[1]);layouts.items[key]={name:key,paper:clonePaperState(),viewports:[defaultViewport()],layoutObjects:[],titleFields:{...titleBlockDefaults,sheet:key+'-01'}};layouts.current=key;applyActiveLayoutPaper();activeViewportIndex=0;switchToLayoutSpace(true);log('LAYOUT NEW: '+key);return}
  if(['SET','GO','CURRENT'].includes(a)){switchLayoutByName(args[1]);return}
  if(['DUP','DUPLICATE','COPY'].includes(a)){syncActiveLayoutPaper();const key=sanitizeLayoutName(args[1]||((layouts.current||'Layout')+'_copy'));layouts.items[key]=JSON.parse(JSON.stringify(getActiveLayout()));layouts.items[key].name=key;layouts.current=key;applyActiveLayoutPaper();activeViewportIndex=0;switchToLayoutSpace(true);log('LAYOUT DUP: '+key);return}
  if(['RENAME','REN'].includes(a)){const key=sanitizeLayoutName(args[1]);if(!key){log('LAYOUT RENAME: enter new name');return}syncActiveLayoutPaper();layouts.items[key]=getActiveLayout();layouts.items[key].name=key;delete layouts.items[layouts.current];layouts.current=key;updateSpaceTabs();draw();log('LAYOUT RENAME: '+key);return}
  if(['DELETE','DEL'].includes(a)){const names=layoutNames();if(names.length<=1){log('LAYOUT DELETE: keep at least one layout');return}const old=layouts.current;delete layouts.items[old];layouts.current=layoutNames()[0];applyActiveLayoutPaper();activeViewportIndex=0;switchToLayoutSpace(true);log('LAYOUT DELETE: '+old);return}
  switchLayoutByName(args[0]);
}

function colorToRgbValue(c){
  c=String(c||'').trim();
  if(c.toUpperCase()==='BYLAYER')c=resolveColor(c);
  if(namedColors[c.toUpperCase()])c=namedColors[c.toUpperCase()];
  const hex=c.match(/^#?([0-9a-f]{6})$/i);
  if(hex){const n=parseInt(hex[1],16);return {r:(n>>16)&255,g:(n>>8)&255,b:n&255}}
  const rgb=c.match(/rgba?\(([^)]+)\)/i);
  if(rgb){const a=rgb[1].split(',').map(x=>parseFloat(x));return {r:Math.max(0,Math.min(255,a[0]||0)),g:Math.max(0,Math.min(255,a[1]||0)),b:Math.max(0,Math.min(255,a[2]||0))}}
  return {r:255,g:255,b:255};
}
function rgbHex(r,g,b){const h=n=>Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,'0');return '#'+h(r)+h(g)+h(b)}
function grayFromColor(c){const v=colorToRgbValue(c),g=v.r*.299+v.g*.587+v.b*.114;return rgbHex(g,g,g)}
function plotStrokeColor(o){
  const col=objectColor(o);
  const mode=String(plotStyle.mode||'COLOR').toUpperCase();
  if(plotStyle.monochrome||mode==='MONO'||mode==='MONOCHROME')return (paper.bg==='#ffffff'||paper.bg==='transparent')?'#000000':'#ffffff';
  if(plotStyle.grayscale||mode==='GRAY'||mode==='GREY'||mode==='GRAYSCALE')return grayFromColor(col);
  return col;
}
function plotLineweight(o,s){
  const scale=Number.isFinite(plotStyle.lineweightScale)?plotStyle.lineweightScale:1;
  const minlw=Number.isFinite(plotStyle.minLineweight)?plotStyle.minLineweight:0.12;
  let lw=resolveLineweight(o)*scale*s;
  if(plotStyle.hairline)lw=Math.max(.5,0.08*s);
  return Math.max(.5,minlw*s,lw);
}
function plotStyleSummary(){return `${plotStyle.mode||'COLOR'} / ${plotStyle.profile||'SCREEN'} / lw×${plotStyle.lineweightScale} / min ${plotStyle.minLineweight}mm / hairline ${plotStyle.hairline?'ON':'OFF'}`}
function handlePlotStyle(args=[]){
  const a=String(args[0]||'INFO').toUpperCase(),b=args[1];
  if(['INFO','?','LIST'].includes(a)){showHelpPanel('iCAD V0.98 Plot Style',[
    {heading:'Current Plot Style',lines:[plotStyleSummary(),`Viewport frame: ${plotSettings.viewportFrame?'ON':'OFF'}`,`Crop marks: ${plotSettings.cropMarks?'ON':'OFF'}`,`Registration marks: ${plotSettings.registrationMarks?'ON':'OFF'}`]},
    {heading:'Commands',lines:['`PLOTSTYLE COLOR` original object / layer colors.','`PLOTSTYLE MONO` black/white construction export.','`PLOTSTYLE GRAY` grayscale export.','`PLOTSTYLE HAIRLINE ON / OFF` force thin technical line output.','`PLOTSTYLE LWSCALE 0.75` scale lineweights for print.','`PLOTSTYLE MINLW 0.12` set minimum plotted lineweight in mm.','`PLOTSTYLE RESET` restore safe defaults.']}
  ]);log('PLOTSTYLE: '+plotStyleSummary());return}
  if(['COLOR','COLOUR'].includes(a)){plotStyle.mode='COLOR';plotStyle.monochrome=false;plotStyle.grayscale=false;plotStyle.hairline=false;plotStyle.profile='COLOR';draw();log('PLOTSTYLE COLOR');return}
  if(['MONO','BLACK','MONOCHROME','BW'].includes(a)){plotStyle.mode='MONO';plotStyle.monochrome=true;plotStyle.grayscale=false;plotStyle.profile='MONO';draw();log('PLOTSTYLE MONO: export strokes become black/white');return}
  if(['GRAY','GREY','GRAYSCALE','GREYSCALE'].includes(a)){plotStyle.mode='GRAY';plotStyle.monochrome=false;plotStyle.grayscale=true;plotStyle.profile='GRAY';draw();log('PLOTSTYLE GRAY: export strokes become grayscale');return}
  if(['HAIRLINE','HAIR'].includes(a)){plotStyle.hairline=boolFromArg(b,!plotStyle.hairline);draw();log(`PLOTSTYLE HAIRLINE ${plotStyle.hairline?'ON':'OFF'}`);return}
  if(['LWSCALE','LINEWEIGHTSCALE','SCALE'].includes(a)){const n=parseFloat(b);if(!Number.isFinite(n)||n<=0){log(`PLOTSTYLE LWSCALE current ${plotStyle.lineweightScale}`);return}plotStyle.lineweightScale=Math.max(.05,Math.min(20,n));draw();log(`PLOTSTYLE LWSCALE ${plotStyle.lineweightScale}`);return}
  if(['MINLW','MINLINEWEIGHT','MIN'].includes(a)){const n=parseFloat(b);if(!Number.isFinite(n)||n<0){log(`PLOTSTYLE MINLW current ${plotStyle.minLineweight}mm`);return}plotStyle.minLineweight=Math.max(0,Math.min(5,n));draw();log(`PLOTSTYLE MINLW ${plotStyle.minLineweight}mm`);return}
  if(['INK','INKLIMIT'].includes(a)){const n=parseFloat(b);if(!Number.isFinite(n)||n<=0){log(`PLOTSTYLE INKLIMIT current ${plotStyle.inkLimit}%`);return}plotStyle.inkLimit=Math.max(10,Math.min(400,n));log(`PLOTSTYLE INKLIMIT ${plotStyle.inkLimit}%`);return}
  if(['RESET','DEFAULT'].includes(a)){plotStyle={mode:'COLOR',profile:'SCREEN',monochrome:false,grayscale:false,hairline:false,minLineweight:0.12,lineweightScale:1,inkLimit:100,strokeOverprint:false};draw();log('PLOTSTYLE RESET');return}
  log('PLOTSTYLE: use COLOR / MONO / GRAY / HAIRLINE / LWSCALE / MINLW / RESET');
}
function layerObjectCounts(){const counts={};objects.forEach(o=>{const l=ensureObjectLayer(o);counts[l]=(counts[l]||0)+1});currentLayoutObjects().forEach(o=>{const l=ensureObjectLayer(o);counts[l]=(counts[l]||0)+1});return counts}
function layerManagerPanel(){
  const counts=layerObjectCounts();
  const rows=Object.keys(layers.items).sort().map(k=>{const l=layers.items[k];return `\`${k}\` color ${l.color||'#fff'} / ${l.visible===false?'OFF':'ON'} / ${l.locked?'LOCK':'UNLOCK'} / ${counts[k]||0} obj`});
  showHelpPanel('iCAD V0.98 Layer Manager',[
    {heading:'Current Layer',lines:[`Current: ${layers.current}`,`Active edit target: ${activeSelectionLabel()}`,`Model objects: ${objects.length}`,`Layout objects: ${currentLayoutObjects().length}`]},
    {heading:'Layers',lines:rows.length?rows:['No layers']},
    {heading:'Commands',lines:['`LAYER NEW name` 建立並切換圖層。','`LAYER COLOR name RED` 設定圖層顏色。','`LAYER LOCK name` / `LAYER UNLOCK name` 鎖定或解鎖。','`LAYER OFF name` / `LAYER ON name` 隱藏或顯示。','`SELECTLAYER DIM` 選取目前編輯空間中該圖層的物件。','`LAYERQA` 檢查圖層狀態。']}
  ]);
  log('LAYMAN: Layer Manager panel opened');
}
function layerQaStatus(){
  const counts=layerObjectCounts(), names=Object.keys(layers.items), off=names.filter(k=>layers.items[k].visible===false), locked=names.filter(k=>layers.items[k].locked), empty=names.filter(k=>!counts[k]&&k!=='0');
  log(`LAYERQA V0.98: layers ${names.length}, current ${layers.current}, off ${off.length?off.join('/'):'none'}, locked ${locked.length?locked.join('/'):'none'}, empty ${empty.length?empty.join('/'):'none'}`)
}
function selectByLayer(name){
  const target=String(name||layers.current||'0').trim().toUpperCase();
  const arr=activeEditObjects(); selected.clear();
  arr.forEach((o,i)=>{if(ensureObjectLayer(o).toUpperCase()===target)selected.add(i)});
  draw(); log(`SELECTLAYER ${target}: ${selected.size} ${activeSelectionLabel()}(s) selected`);
}
function objectListPanel(){
  const arr=activeEditObjects();
  const lines=arr.slice(0,35).map((o,i)=>{const b=bbox(o);return `#${i} ${o.type} / layer ${ensureObjectLayer(o)} / ${objectColor(o)} / bbox ${dimFmt(b.minx)},${dimFmt(b.miny)}-${dimFmt(b.maxx)},${dimFmt(b.maxy)}${selected.has(i)?' / SELECTED':''}`});
  showHelpPanel('iCAD V0.98 Object List',[
    {heading:'Active Object List',lines:lines.length?lines:['No active objects in this edit space.']},
    {heading:'Scope',lines:[`Space: ${spaceLabel()}`,`List target: ${isLayoutObjectEditing()?'Layout objects':'Model objects'}`,`Total shown: ${Math.min(35,arr.length)} / ${arr.length}`]}
  ]);
  log('OBJECTLIST: panel opened');
}
function sheetReportPanel(){
  syncActiveLayoutPaper();
  const lines=layoutNames().map(n=>{const lay=layouts.items[n],pp=lay.paper||paper;const d=(pp.orientation==='LANDSCAPE'&&pp.h>pp.w)?{w:pp.h,h:pp.w}:{w:pp.w,h:pp.h};return `\`${n}\` ${pp.name||'Paper'} ${pp.orientation||'PORTRAIT'} ${d.w}×${d.h}mm / ${(lay.viewports||[]).length} vp / ${(lay.layoutObjects||[]).length} paper obj`});
  showHelpPanel('iCAD V0.98 Sheet Report',[
    {heading:'Layouts',lines},
    {heading:'Plot',lines:[`Preset: ${plotStyleSummary()}`,`Paper bg: ${paper.bg}`,`DPI: ${paper.dpi}`,`Bleed: ${paper.bleed}mm`, `Viewport frame: ${plotSettings.viewportFrame?'ON':'OFF'}`,`Crop / Reg: ${plotSettings.cropMarks?'ON':'OFF'} / ${plotSettings.registrationMarks?'ON':'OFF'}`]},
    {heading:'Export',lines:['`PLOTQA` 檢查目前 Layout。','`PNGALL300` 逐張輸出所有 Layout 的 PNG。','`PLOTSTYLE MONO` 或 `PLOTSTYLE GRAY` 可在不改原物件色彩下套用輸出樣式。']}
  ]);
  log('SHEETREPORT: panel opened');
}
function duplicateKey(o){
  if(!o)return null; const q=n=>Math.round(Number(n||0)*1000)/1000;
  if(o.type==='line'){const a=[q(o.a.x),q(o.a.y)],b=[q(o.b.x),q(o.b.y)],s1=a.join(','),s2=b.join(',');return 'line:'+[s1,s2].sort().join('|')}
  if(o.type==='rect')return `rect:${q(Math.min(o.a.x,o.b.x))},${q(Math.min(o.a.y,o.b.y))},${q(Math.max(o.a.x,o.b.x))},${q(Math.max(o.a.y,o.b.y))}`;
  if(o.type==='circle')return `circle:${q(o.c.x)},${q(o.c.y)},${q(o.r)}`;
  if(o.type==='text'||o.type==='mtext')return `${o.type}:${q(o.p.x)},${q(o.p.y)}:${String(o.text||'')}`;
  return null;
}
function overkillDuplicates(){
  const arr=activeEditObjects(),seen=new Map(),remove=[];
  arr.forEach((o,i)=>{const k=duplicateKey(o);if(!k)return;if(seen.has(k))remove.push(i);else seen.set(k,i)});
  for(const i of remove.reverse())arr.splice(i,1);
  selected.clear();draw();log(`OVERKILL V0.98: removed ${remove.length} duplicate ${activeSelectionLabel()}(s)`)
}
function exportAllLayoutsPNG(dpi=300){
  dpi=Number.isFinite(dpi)?dpi:300;
  syncActiveLayoutPaper(); const old=layouts.current; let count=0;
  for(const name of layoutNames()){
    layouts.current=name; applyActiveLayoutPaper(); ensureDefaultViewport(); const r=paperRasterCanvas(dpi,{includeBleed:false}); if(!r)continue;
    const a=document.createElement('a'); a.href=r.canvas.toDataURL('image/png'); a.download=`iCAD_${name}_${paper.name}_${paper.orientation}_trim_${r.spec.dpi}dpi_${r.spec.pxW}x${r.spec.pxH}.png`; document.body.appendChild(a); a.click(); a.remove(); count++;
  }
  layouts.current=old; applyActiveLayoutPaper(); updateSpaceTabs(); draw(); log(`PNGALL${dpi}: exported ${count} layout PNG file(s)`);
}


function argsToRest(args){return (args||[]).join(' ').trim()}
function managerHubPanel(){
  showHelpPanel('iCAD V0.98 Manager Hub',[
    {heading:'Core Managers',lines:['`LAYMAN` Layer Manager。','`PROPMAN` Property Manager。','`LMAN` Layout Manager。','`TEXTSTYLE` Text Style Manager。','`DIMSTYLE` Dimension Style Manager。','`TITLETEMPLATE` Title Block Template Manager。','`SHEETSET` Sheet Set Manager。']},
    {heading:'CAD Core QA',lines:['`GEOMQA` 幾何檢查。','`GEOMREPAIR` 修復零長度與無效物件。','`JOINALL` 合併端點相接的線段。','`CLOSEGAPS 1` 關閉小間隙。','`POLYSIMPLIFY` 清理 polyline 重複與共線點。','`PREFLIGHT` 輸出前完整檢查。']},
    {heading:'Direct Editing',lines:['`MODELGRIPQA` 檢查 Model grip editing。','`GRIPMODE MODEL ON/OFF` 控制 Model grips。','Layout 與 Viewport grips 延續 V0.70，可直接拖曳紙空間物件與 viewport frame。']},
    {heading:'Batch Output',lines:['`SHEETREPORT` 查看 Layout 報告。','`BATCHQA` 檢查多 Layout 批次輸出。','`PNGALL300` 批次輸出所有 Layout。','`EXPORTMANIFEST` 匯出 JSON manifest。']}
  ]);
  log('MANAGER V0.98: hub opened');
}
function propertyManagerPanel(){
  const sel=activeSelectedObjects();
  const rows=sel.slice(0,20).map((o,i)=>`#${i+1} ${o.type} / layer ${ensureObjectLayer(o)} / color ${o.color||'BYLAYER'} → ${objectColor(o)} / lw ${o.lw||'BYLAYER'} / lt ${o.linetype||'BYLAYER'}`);
  showHelpPanel('iCAD V0.98 Property Manager',[
    {heading:'Current Properties',lines:[`Layer: ${layers.current}`,`Color: ${state.color}`,`Lineweight: ${state.lw}`,`Linetype: ${state.linetype}`,`Fill: ${state.fill}`,`Text: ${state.textFont} / ${state.textSize} / ${state.textAlign}`]},
    {heading:'Selection',lines:rows.length?rows:['No selected object. Use SELECT, then PROPMAN.']},
    {heading:'Commands',lines:['`COLOR RED` / `COLOR #336699` / `COLOR BYLAYER`。','`LW 2` / `LT DASHED` 設定目前性質。','`APPLYPROP` 套到選取物件。','`MATCHPROP` 複製性質。','`FILL #cfe2f3` / `NOFILL` 管理填色。']}
  ]);
  log('PROPMAN: Property Manager panel opened');
}
function handleTextStyle(args=[],rest=''){
  const a=String(args[0]||'INFO').toUpperCase();
  if(['INFO','LIST','?'].includes(a)){
    const rows=Object.keys(textStyles.items).map(k=>{const s=textStyles.items[k];return `\`${k}\` font ${s.font} / size ${s.size} / align ${s.align}${k===textStyles.current?' / CURRENT':''}`});
    showHelpPanel('iCAD V0.98 Text Style Manager',[{heading:'Text Styles',lines:rows},{heading:'Commands',lines:['`TEXTSTYLE SET Title` 套用文字樣式。','`TEXTSTYLE NEW Label Arial 18 left` 新增樣式。','`TEXTSTYLE UPDATE Standard` 以目前文字設定更新樣式。','`TEXTSIZE 18` / `TEXTFONT Arial` / `TEXTALIGN CENTER` 仍可直接操作。']}]);
    log(`TEXTSTYLE current ${textStyles.current}`);return;
  }
  if(['SET','CURRENT','USE'].includes(a)){
    const name=args[1]||textStyles.current, s=textStyles.items[name]||textStyles.items[String(name).toLowerCase()]||null;
    if(!s){log('TEXTSTYLE SET: style not found');return}
    textStyles.current=s.name;state.textFont=s.font;state.textSize=s.size;state.textAlign=s.align;log(`TEXTSTYLE SET ${s.name}`);return;
  }
  if(['NEW','CREATE'].includes(a)){
    const name=args[1]||prompt('Text style name','Label'); if(!name){log('TEXTSTYLE NEW: enter name');return}
    const font=args[2]||state.textFont||'Arial', size=parseFloat(args[3]||state.textSize||22), align=(args[4]||state.textAlign||'left').toLowerCase();
    textStyles.items[name]={name,font,size:Number.isFinite(size)?size:22,align:['left','center','right'].includes(align)?align:'left'}; textStyles.current=name;
    state.textFont=font;state.textSize=textStyles.items[name].size;state.textAlign=textStyles.items[name].align;log(`TEXTSTYLE NEW ${name}`);return;
  }
  if(['UPDATE','SAVE'].includes(a)){
    const name=args[1]||textStyles.current||'Standard';textStyles.items[name]={name,font:state.textFont||'Arial',size:state.textSize||22,align:state.textAlign||'left'};textStyles.current=name;log(`TEXTSTYLE UPDATE ${name}`);return;
  }
  log('TEXTSTYLE: use LIST / SET name / NEW name font size align / UPDATE name');
}
function handleDimStyle(args=[],rest=''){
  const a=String(args[0]||'INFO').toUpperCase();
  if(['INFO','LIST','?'].includes(a)){
    const rows=Object.keys(dimStyles.items).map(k=>{const s=dimStyles.items[k];return `\`${k}\` precision ${s.precision} / text ${s.textSize} / arrow ${s.arrowSize} / color ${s.color}${k===dimStyles.current?' / CURRENT':''}`});
    showHelpPanel('iCAD V0.98 Dimension Style Manager',[{heading:'DimStyles',lines:rows},{heading:'Commands',lines:['`DIMSTYLE SET Poster` 套用標註樣式。','`DIMSTYLE NEW Detail 3 12 4` 新增 precision/text/arrow 樣式。','`DIMSTYLE UPDATE Standard` 以目前標註設定更新。','`DIMPREC 2` 仍可直接設定標註精度。']}]);
    log(`DIMSTYLE current ${dimStyles.current}`);return;
  }
  if(['SET','CURRENT','USE'].includes(a)){
    const name=args[1]||dimStyles.current, s=dimStyles.items[name]; if(!s){log('DIMSTYLE SET: style not found');return}
    dimStyles.current=s.name;state.dimPrecision=s.precision;state.textSize=s.textSize;state.color=s.color||state.color;log(`DIMSTYLE SET ${s.name}`);return;
  }
  if(['NEW','CREATE'].includes(a)){
    const name=args[1]||prompt('Dim style name','Detail');if(!name){log('DIMSTYLE NEW: enter name');return}
    const precision=parseInt(args[2]||state.dimPrecision||2), textSize=parseFloat(args[3]||state.textSize||22), arrowSize=parseFloat(args[4]||6);
    dimStyles.items[name]={name,precision:Number.isFinite(precision)?precision:2,textSize:Number.isFinite(textSize)?textSize:22,arrowSize:Number.isFinite(arrowSize)?arrowSize:6,color:state.color||'BYLAYER'};dimStyles.current=name;state.dimPrecision=dimStyles.items[name].precision;state.textSize=dimStyles.items[name].textSize;log(`DIMSTYLE NEW ${name}`);return;
  }
  if(['UPDATE','SAVE'].includes(a)){
    const name=args[1]||dimStyles.current||'Standard';dimStyles.items[name]={name,precision:state.dimPrecision??2,textSize:state.textSize||22,arrowSize:6,color:state.color||'BYLAYER'};dimStyles.current=name;log(`DIMSTYLE UPDATE ${name}`);return;
  }
  log('DIMSTYLE: use LIST / SET name / NEW name precision textSize arrowSize / UPDATE name');
}
function titleTemplateManager(args=[],rest=''){
  const a=String(args[0]||'INFO').toUpperCase();
  if(['INFO','LIST','?'].includes(a)){
    showHelpPanel('iCAD V0.98 Title Block Template',[{heading:'Current Fields',lines:Object.keys(titleBlockDefaults).map(k=>`${k}: ${titleBlockDefaults[k]}`)},{heading:'Commands',lines:['`TITLEFIELDS PROJECT My Project` 設定欄位。','`TITLEBLOCK` 建立 field-aware title block。','`TBUPDATE` 更新既有 title block 文字。','`TITLETEMPLATE RESET` 重設預設欄位。']}]);
    log('TITLETEMPLATE: field template panel opened');return;
  }
  if(['RESET','DEFAULT'].includes(a)){titleBlockDefaults={project:'PROJECT',date:new Date().toISOString().slice(0,10),scale:'VIEWPORT',revision:'A',author:'iCAD',sheet:'A4-01',status:'PLOT READY'};log('TITLETEMPLATE RESET');return}
  log('TITLETEMPLATE: use INFO / RESET; edit fields with TITLEFIELDS');
}
function sheetSetPanel(args=[],rest=''){
  const a=String(args[0]||'INFO').toUpperCase();
  if(['NAME','TITLE'].includes(a)){sheetSet.name=args.slice(1).join(' ')||rest||sheetSet.name;log(`SHEETSET NAME ${sheetSet.name}`);return}
  if(['REV','REVISION'].includes(a)){sheetSet.revision=args[1]||sheetSet.revision;titleBlockDefaults.revision=sheetSet.revision;log(`SHEETSET REVISION ${sheetSet.revision}`);return}
  const rows=layoutNames().map((n,i)=>{const lay=layouts.items[n];return `${i+1}. ${n} / ${(lay.viewports||[]).length} viewport(s) / ${(lay.layoutObjects||[]).length} paper obj`});
  showHelpPanel('iCAD V0.98 Sheet Set Manager',[{heading:'Sheet Set',lines:[`Name: ${sheetSet.name}`,`Revision: ${sheetSet.revision}`,`Layouts: ${layoutNames().length}`]},{heading:'Sheets',lines:rows},{heading:'Commands',lines:['`SHEETSET NAME Project Name` 設定 sheet set 名稱。','`SHEETSET REVISION B` 更新 revision 並同步 Title Fields。','`SHEETREPORT` 顯示輸出報告。','`PNGALL300` 批次輸出所有 Layout。','`EXPORTMANIFEST` 匯出 manifest JSON。']}]);
  log('SHEETSET: panel opened');
}
function batchExportReport(){
  const rows=layoutNames().map(n=>{const lay=layouts.items[n],pp=lay.paper||paper;return `${n}: ${(lay.viewports||[]).length} viewport(s), ${(lay.layoutObjects||[]).length} layout obj, ${pp.name||paper.name} ${pp.orientation||paper.orientation}`});
  showHelpPanel('iCAD V0.98 Batch Export QA',[{heading:'Batch Targets',lines:rows},{heading:'Output Settings',lines:[`DPI ${paper.dpi}`,`Bleed ${paper.bleed}mm`,plotStyleSummary(),`Crop ${plotSettings.cropMarks?'ON':'OFF'} / Reg ${plotSettings.registrationMarks?'ON':'OFF'}`]},{heading:'Commands',lines:['`PNGALL300` export all layouts as trim PNG.','`PLOTPRESET PRESS` set press-ready guides.','`EXPORTMANIFEST` save sheet set manifest.']}]);
  log(`BATCHQA: ${layoutNames().length} layout(s), ready for PNGALL${paper.dpi||300}`);
}
function preflightReport(){
  const g=geometryReport(), off=Object.keys(layers.items).filter(k=>layers.items[k].visible===false), locked=Object.keys(layers.items).filter(k=>layers.items[k].locked), issues=[];
  if(g.invalid)issues.push(`${g.invalid} invalid object(s)`); if(g.zeroLen)issues.push(`${g.zeroLen} zero-length object(s)`); if(!getActiveLayout().viewports.length)issues.push('no viewport'); if(off.length)issues.push(`hidden layers: ${off.join('/')}`); if(plotSettings.cropMarks&&paper.bleed<2)issues.push('crop marks with low bleed');
  showHelpPanel('iCAD V0.98 Preflight QA',[{heading:'Result',lines:[issues.length?`Needs review: ${issues.join('; ')}`:'Ready: no critical issues detected.']},{heading:'Geometry',lines:[`Objects ${g.objects}`,`Lines ${g.lines}`,`Polylines ${g.plines}`,`Zero ${g.zeroLen}`,`Invalid ${g.invalid}`,`Join tolerance ${g.joinTolerance}`]},{heading:'Output',lines:[`Paper ${paper.name} ${paper.orientation}`,`DPI ${paper.dpi}`,`Bleed ${paper.bleed}mm`,plotStyleSummary()]},{heading:'Fix Commands',lines:['`GEOMREPAIR` remove invalid / zero-length objects.','`OVERKILL` remove duplicates.','`JOINALL` join connected linework.','`PLOTQA` check current layout.']}]);
  log(`PREFLIGHT V0.98: ${issues.length?issues.join('; '):'ready'}`);
}
function exportManifestJson(){
  syncActiveLayoutPaper();
  const manifest={app:'iCAD',version:'V0.98',createdAt:new Date().toISOString(),sheetSet,plotStyle,paper,layouts:layoutNames().map(n=>{const lay=layouts.items[n],pp=lay.paper||paper;return {name:n,paper:pp.name,orientation:pp.orientation,viewports:(lay.viewports||[]).length,layoutObjects:(lay.layoutObjects||[]).length}})};
  downloadText('iCAD_manifest_'+new Date().toISOString().replace(/[:.]/g,'-').slice(0,19)+'.json',JSON.stringify(manifest,null,2),'application/json');
  log('EXPORTMANIFEST: sheet set manifest downloaded');
}
function isBadPoint(p){return !p||!Number.isFinite(p.x)||!Number.isFinite(p.y)}
function isZeroObject(o,tol=geometryTolerance){
  if(!o)return true;
  if(o.type==='line'||o.type==='xline')return isBadPoint(o.a)||isBadPoint(o.b)||dist(o.a,o.b)<=tol;
  if(o.type==='rect'||o.type==='image'||o.type==='wipeout'||o.type==='table')return isBadPoint(o.a)||isBadPoint(o.b)||Math.abs(o.a.x-o.b.x)<=tol||Math.abs(o.a.y-o.b.y)<=tol;
  if(o.type==='circle')return isBadPoint(o.c)||!Number.isFinite(o.r)||o.r<=tol;
  if(o.type==='ellipse'||o.type==='ellipsearc')return isBadPoint(o.c)||Math.abs(o.rx||0)<=tol||Math.abs(o.ry||0)<=tol;
  if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region')return !(o.pts&&o.pts.length>=2);
  return false;
}
function simplifyPts(pts,tol=geometryTolerance){
  if(!Array.isArray(pts))return [];
  const out=[]; for(const p of pts){if(isBadPoint(p))continue;if(!out.length||dist(out[out.length-1],p)>tol)out.push(cloneObj(p));}
  let changed=true; while(changed&&out.length>2){changed=false; for(let i=1;i<out.length-1;i++){const a=out[i-1],b=out[i],c=out[i+1]; const area=Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)); const len=Math.max(tol,dist(a,c)); if(area/len<=tol){out.splice(i,1);changed=true;break}}}
  return out;
}
function simplifyObjectGeometry(o,tol=geometryTolerance){
  if(!o)return false; let changed=false;
  if(o.pts){const n=simplifyPts(o.pts,tol);changed=n.length!==o.pts.length;o.pts=n;}
  return changed;
}
function geometryRepair(all=false){
  const arr=activeEditObjects(); let removed=0, simplified=0;
  for(let i=arr.length-1;i>=0;i--){const o=arr[i]; if(isZeroObject(o,Math.max(geometryTolerance,.001))){arr.splice(i,1);removed++;continue} if(simplifyObjectGeometry(o,Math.max(geometryTolerance,.001)))simplified++;}
  selected.clear();draw();log(`GEOMREPAIR V0.98: removed ${removed}, simplified ${simplified} ${activeSelectionLabel()}(s)`);
}
function endpointNear(a,b,tol){return dist(a,b)<=tol}
function joinAllLines(tol){tol=Number.isFinite(tol)&&tol>0?tol:joinTolerance; const arr=activeEditObjects(); const used=new Set(); let made=0;
  for(let i=0;i<arr.length;i++){
    if(used.has(i)||!arr[i]||arr[i].type!=='line')continue; let pts=[cloneObj(arr[i].a),cloneObj(arr[i].b)]; used.add(i); let grown=true;
    while(grown){grown=false; for(let j=0;j<arr.length;j++){if(used.has(j)||!arr[j]||arr[j].type!=='line')continue; const l=arr[j];
      if(endpointNear(pts[pts.length-1],l.a,tol)){pts.push(cloneObj(l.b));used.add(j);grown=true;break}
      if(endpointNear(pts[pts.length-1],l.b,tol)){pts.push(cloneObj(l.a));used.add(j);grown=true;break}
      if(endpointNear(pts[0],l.b,tol)){pts.unshift(cloneObj(l.a));used.add(j);grown=true;break}
      if(endpointNear(pts[0],l.a,tol)){pts.unshift(cloneObj(l.b));used.add(j);grown=true;break}
    }}
    if(pts.length>2){arr[i]={...arr[i],type:'pline',pts:simplifyPts(pts,tol/10),closed:dist(pts[0],pts[pts.length-1])<=tol};made++;}
  }
  const remove=[...used].filter(i=>arr[i]&&arr[i].type==='line').sort((a,b)=>b-a); for(const i of remove){arr.splice(i,1)} selected.clear();draw();log(`JOINALL V0.98: made ${made} polyline(s), removed ${remove.length} source line(s), tol ${tol}`);
}
function closeGaps(tol){tol=Number.isFinite(tol)&&tol>0?tol:joinTolerance; const arr=activeEditObjects(); let fixed=0; arr.forEach(o=>{if(o&&o.pts&&o.pts.length>2&&dist(o.pts[0],o.pts[o.pts.length-1])<=tol){o.pts[o.pts.length-1]=cloneObj(o.pts[0]);o.closed=true;fixed++}}); draw();log(`CLOSEGAPS V0.98: closed ${fixed} near-closed polyline(s), tol ${tol}`)}
function simplifyPolylines(all=false){const arr=activeEditObjects();let n=0;arr.forEach((o,i)=>{if(o&&o.pts&&(all||selected.has(i)||!selected.size)){if(simplifyObjectGeometry(o,Math.max(geometryTolerance,.001)))n++}});draw();log(`POLYSIMPLIFY V0.98: simplified ${n} polyline-like object(s)`)}
function flattenDrawing(){const arr=activeEditObjects();let n=0;arr.forEach(o=>{if(!o)return;['a','b','c','m','p','v'].forEach(k=>{if(o[k]&&'z' in o[k]){delete o[k].z;n++}});if(Array.isArray(o.pts))o.pts.forEach(p=>{if(p&&'z' in p){delete p.z;n++}})});draw();log(`FLATTEN V0.98: removed ${n} z-value(s), drawing remains 2D`)}
function setGripMode(rest=''){
  const parts=String(rest||'').trim().split(/\s+/); const target=(parts[0]||'INFO').toUpperCase(), val=parts[1];
  if(['MODEL','M'].includes(target))gripSettings.model=boolFromArg(val,!gripSettings.model);
  else if(['LAYOUT','PAPER','L'].includes(target))gripSettings.layout=boolFromArg(val,!gripSettings.layout);
  else if(['VIEWPORT','VP','VPORT'].includes(target))gripSettings.viewport=boolFromArg(val,!gripSettings.viewport);
  else {log(`GRIPMODE model ${gripSettings.model?'ON':'OFF'}, layout ${gripSettings.layout?'ON':'OFF'}, viewport ${gripSettings.viewport?'ON':'OFF'}, hot ${gripSettings.hot}px`);return}
  draw();log(`GRIPMODE ${target} ${String(val||'').toUpperCase()||'TOGGLE'}`);
}

function setPlotPreview(v){plotSettings.preview=!!v;draw();log(`PLOTPREVIEW ${plotSettings.preview?'ON':'OFF'}`)}
function setCropMarks(v){plotSettings.cropMarks=!!v;draw();log(`CROPMARKS ${plotSettings.cropMarks?'ON':'OFF'}`)}
function setRegistrationMarks(v){plotSettings.registrationMarks=!!v;draw();log(`REGMARKS ${plotSettings.registrationMarks?'ON':'OFF'}`)}
function plotQaStatus(){
  ensureDefaultViewport();const d=paperDims(),lay=getActiveLayout(),vps=lay.viewports||[],issues=[];
  if(!vps.length)issues.push('no viewport');
  if(plotSettings.cropMarks&&(!paper.bleed||paper.bleed<2))issues.push('crop marks usually need bleed');
  if(objects.length&&!objects.some(isObjectVisible))issues.push('all objects hidden');
  const pxW=Math.round(d.w/25.4*(paper.dpi||300)),pxH=Math.round(d.h/25.4*(paper.dpi||300));
  log(`PLOTQA V0.98: layout ${layouts.current}, paper ${paper.name} ${d.w}x${d.h}mm, ${vps.length} viewport(s), ${currentLayoutObjects().length} layout object(s), frame ${plotSettings.viewportFrame?'ON':'OFF'}, crop ${plotSettings.cropMarks?'ON':'OFF'}, bg ${paper.bg}, plotStyle ${plotStyleSummary()}, PNG${paper.dpi||300} ${pxW}x${pxH}, ${issues.length?'issues '+issues.join('; '):'ready'}`)
}
function boolFromArg(arg,def=true){const a=String(arg||'').toUpperCase();if(['OFF','0','FALSE','NO'].includes(a))return false;if(['ON','1','TRUE','YES'].includes(a))return true;return def}


function getTitleFields(){const lay=getActiveLayout();if(!lay.titleFields)lay.titleFields={...titleBlockDefaults};lay.titleFields={...titleBlockDefaults,...lay.titleFields};return lay.titleFields}
function titleFieldsInfo(){const f=getTitleFields();log(`TITLEFIELDS ${layouts.current}: project=${f.project}, date=${f.date}, scale=${f.scale}, revision=${f.revision}, author=${f.author}, sheet=${f.sheet}, status=${f.status}`)}
function handleTitleFields(args=[],rest=''){
  const key=String(args[0]||'').toLowerCase();
  const aliases={proj:'project',project:'project',date:'date',scale:'scale',rev:'revision',revision:'revision',author:'author',sheet:'sheet',status:'status'};
  if(!key||['info','list','?'].includes(key)){titleFieldsInfo();return}
  const k=aliases[key];
  if(!k){log('TITLEFIELDS: use PROJECT / DATE / SCALE / REVISION / AUTHOR / SHEET / STATUS');return}
  const value=String(args.slice(1).join(' ')||prompt('Title field '+k,getTitleFields()[k]||'')||'').trim();
  if(!value){log('TITLEFIELDS: unchanged');return}
  getTitleFields()[k]=value;
  updateTitleBlockObjects(false);
  log(`TITLEFIELDS ${k.toUpperCase()} = ${value}`);
}
function titleTextForField(field){const f=getTitleFields();return f[field]||titleBlockDefaults[field]||''}
function updateTitleBlockObjects(verbose=true){
  const arr=currentLayoutObjects();let n=0;
  arr.forEach(o=>{if(o&&o.titleField){o.text=titleTextForField(o.titleField);n++}});
  draw(); if(verbose)log(`TBUPDATE: ${n} title block field object(s) refreshed`);
}
function startPaperImageAttach(){
  switchToLayoutSpace();
  setMode('IMAGEATTACH');
  log(bitmapPendingData?'PAPERIMAGE: specify first paper-space corner':'PAPERIMAGE: choose bitmap / logo, then place on Layout');
  if(!bitmapPendingData)setTimeout(()=>bitmapFile?.click(),0);
}
function cycleViewport(){const lay=getActiveLayout();ensureDefaultViewport();activeViewportIndex=(activeViewportIndex+1)%lay.viewports.length;draw();log(`VPCYCLE: active viewport ${activeViewportIndex+1}/${lay.viewports.length}`)}
function selectViewport(n){const lay=getActiveLayout();ensureDefaultViewport();if(!Number.isFinite(n)||n<1||n>lay.viewports.length){log(`VPSELECT: use 1-${lay.viewports.length}`);return}activeViewportIndex=n-1;draw();log(`VPSELECT ${n}`)}
function gripQaStatus(){const arr=currentLayoutObjects(),vp=getActiveLayout().viewports.length;log(`GRIPQA V0.98: layout grips ready for ${arr.length} paper object(s); viewport frame grips ready for ${vp} viewport(s); drag selected object grip or viewport frame in Layout Space`)}

function layoutObjectsInfo(){const arr=currentLayoutObjects();const counts={};arr.forEach(o=>{counts[o.type]=(counts[o.type]||0)+1});const detail=Object.keys(counts).map(k=>`${k}:${counts[k]}`).join(' | ')||'empty';log(`LOBJECTS ${layouts.current}: ${arr.length} paper-space object(s) | ${detail}`)}
function clearLayoutObjects(){const arr=currentLayoutObjects();if(!arr.length){log('LAYOUTCLEAR: no paper-space objects');return}if(confirm(`Clear ${arr.length} Layout object(s) on ${layouts.current}?`)){arr.length=0;selected.clear();draw();log('LAYOUTCLEAR: paper-space objects cleared')}}
function addTitleBlock(label=''){
  if(currentSpace!=='LAYOUT')switchToLayoutSpace(true);const arr=currentLayoutObjects(),d=paperDims(),m=Math.max(6,paper.margin||10),h=Math.max(18,Math.min(32,d.h*.09)),y=d.h-m-h,x=m,w=Math.max(40,d.w-m*2),col=state.color||'BYLAYER';
  const f=getTitleFields(); if(label)f.project=String(label).trim();
  const line=(a,b)=>({type:'line',a,b,color:col,lw:state.lw,linetype:state.linetype,layer:'DIM'});
  const text=(field,p,size,align='left')=>({type:'text',p,text:titleTextForField(field),titleField:field,size,font:state.textFont||'Arial',align,color:col,lw:state.lw,layer:'DIM'});
  const objs=[
    {type:'rect',a:{x,y},b:{x:x+w,y:y+h},color:col,lw:state.lw,linetype:state.linetype,layer:'DIM',titleBlock:true},
    line({x:x+w*.58,y},{x:x+w*.58,y:y+h}),line({x:x+w*.78,y},{x:x+w*.78,y:y+h}),line({x:x+w*.58,y:y+h/2},{x:x+w,y:y+h/2}),
    text('project',{x:x+4,y:y+h*.42},Math.max(4,Math.min(9,h*.32))),
    text('sheet',{x:x+w*.60,y:y+h*.34},Math.max(3.5,Math.min(7,h*.25))),
    text('date',{x:x+w*.60,y:y+h*.78},Math.max(3.5,Math.min(7,h*.25))),
    text('scale',{x:x+w*.80,y:y+h*.34},Math.max(3.5,Math.min(7,h*.25))),
    text('revision',{x:x+w*.80,y:y+h*.58},Math.max(3.5,Math.min(7,h*.25))),
    text('status',{x:x+w*.80,y:y+h*.82},Math.max(3.5,Math.min(7,h*.25)))
  ];
  objs.forEach(o=>arr.push(applyDefaults({...o,paperSpace:true,layout:layouts.current,titleBlock:o.titleBlock||!!o.titleField})));
  selected.clear();for(let i=arr.length-objs.length;i<arr.length;i++)selected.add(i);draw();log(`TITLEBLOCK V0.98: ${objs.length} field-aware paper-space object(s) added`)
}
function addPlotStamp(label=''){
  if(currentSpace!=='LAYOUT')switchToLayoutSpace(true);const d=paperDims(),m=Math.max(4,paper.margin||8),txt=String(label||`iCAD ${paper.name} / ${paper.dpi}dpi / ${new Date().toISOString().slice(0,10)}`).trim();layoutPushObject({type:'text',p:{x:m,y:d.h-m},text:txt,size:Math.max(3.5,Math.min(7,(paper.margin||10)*.55)),font:state.textFont||'Arial',align:'left',color:state.color,lw:state.lw,linetype:state.linetype,layer:'DIM'});log('PLOTSTAMP: stamp added')
}
function applyPlotPreset(name){const key=String(name||'INFO').toUpperCase();if(['INFO','?'].includes(key)){log('PLOTPRESET: SCREEN / PRINT / PRESS / TRANSPARENT / PRESENTATION');return}plotStyle.profile=key;if(key==='SCREEN'){paper.dpi=150;plotSettings.cropMarks=false;plotSettings.registrationMarks=false;plotSettings.viewportFrame=true;paper.bg=paper.bg||'#000000'}else if(key==='PRINT'){paper.dpi=300;plotSettings.cropMarks=false;plotSettings.registrationMarks=false;plotSettings.viewportFrame=false;if(paper.bg==='transparent')paper.bg='#ffffff'}else if(key==='PRESS'){paper.dpi=300;paper.bleed=Math.max(3,paper.bleed||0);plotSettings.cropMarks=true;plotSettings.registrationMarks=true;plotSettings.viewportFrame=false;if(paper.bg==='transparent')paper.bg='#ffffff'}else if(key==='TRANSPARENT'){paper.bg='transparent';plotSettings.cropMarks=false;plotSettings.registrationMarks=false;plotSettings.viewportFrame=false}else if(key==='PRESENTATION'){paper.dpi=200;plotSettings.cropMarks=false;plotSettings.registrationMarks=false;plotSettings.viewportFrame=true}else{log('PLOTPRESET: use SCREEN / PRINT / PRESS / TRANSPARENT / PRESENTATION');return}syncActiveLayoutPaper();draw();log(`PLOTPRESET ${key}: dpi ${paper.dpi}, bg ${paper.bg}, crop ${plotSettings.cropMarks?'ON':'OFF'}, reg ${plotSettings.registrationMarks?'ON':'OFF'}, vpframe ${plotSettings.viewportFrame?'ON':'OFF'}`)}
function moveActiveViewport(dx,dy){const vp=currentViewport();if(!Number.isFinite(dx)||!Number.isFinite(dy)){log('VPMOVE: use VPMOVE dx dy, e.g. VPMOVE 5 0');return}vp.x+=dx;vp.y+=dy;draw();log(`VPMOVE ${dx}, ${dy}`)}
function sizeActiveViewport(w,h){const vp=currentViewport();if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0){log(`VPSIZE current ${vp.w.toFixed(1)} x ${vp.h.toFixed(1)}. Use VPSIZE width height`);return}vp.w=Math.max(8,w);vp.h=Math.max(8,h);draw();log(`VPSIZE ${vp.w} x ${vp.h}`)}
function fitViewportFrameToSafe(){const vp=currentViewport(),d=paperDims(),m=Math.max(0,paper.margin||0);vp.x=m;vp.y=m;vp.w=Math.max(8,d.w-m*2);vp.h=Math.max(8,d.h-m*2);fitActiveViewportToModel();draw();log('VPFITFRAME: viewport frame fitted to safe area')}
function layoutManagerInfo(){
  const lay=getActiveLayout(),names=layoutNames(),fields=getTitleFields();
  showHelpPanel('iCAD V0.98 Layout Manager / Sheet Report',[
    {heading:'Current Layout',lines:[`Layout: ${layouts.current}`,`Paper: ${paper.name} ${paper.orientation} ${paperDims().w}×${paperDims().h}mm`,`Viewports: ${(lay.viewports||[]).length} / Layout objects: ${(lay.layoutObjects||[]).length}`]},
    {heading:'Layouts',lines:names.map(n=>`\`${n===layouts.current?'* ':''}${n}\`  ${(layouts.items[n].viewports||[]).length} viewport(s), ${(layouts.items[n].layoutObjects||[]).length} object(s)`)},
    {heading:'Direct Editing',lines:['Drag a selected Layout object grip to reshape it.','Drag a Viewport frame edge or corner to resize it.','Use `GRIPQA` to confirm grip editing status.','Use `VPCYCLE` / `VPSELECT 2` to choose the active viewport.']},
    {heading:'Title Block Fields',lines:[`Project: ${fields.project}`,`Date: ${fields.date}`,`Scale: ${fields.scale}`,`Revision: ${fields.revision}`,`Author: ${fields.author}`,`Sheet: ${fields.sheet}`,`Status: ${fields.status}`,'`TITLEFIELDS PROJECT My Poster` changes a field.','`TBUPDATE` refreshes existing field-aware title blocks.']},
    {heading:'Paper Logo / Bitmap',lines:['`PAPERIMAGE` / `PAPERLOGO` attaches a bitmap directly in Layout Space.','Layout bitmap is saved with JSON and exported with PNG/JPG paper export.']}
  ]);
  log('LAYOUTMANAGER V0.98: panel opened')
}
function setPaperOrientation(o){paper.orientation=(String(o).toUpperCase()==='LANDSCAPE')?'LANDSCAPE':'PORTRAIT';syncActiveLayoutPaper();const lay=getActiveLayout();if(!lay.viewports.length||lay.viewports.every(v=>v.auto))lay.viewports=[defaultViewport()];paperInfo();draw()}
function setPaperBleed(v){
  if(v===undefined||v===''){log(`BLEED ${paper.bleed||0} mm`);return}
  let n=parseFloat(v);if(!Number.isFinite(n)||n<0){log('BLEED: enter 0 / 3 / 5 mm');return}
  paper.bleed=Math.min(100,n);syncActiveLayoutPaper();draw();log(`BLEED ${paper.bleed} mm`)
}
function setPaperMargin(v){
  if(v===undefined||v===''){log(`MARGIN ${paper.margin||0} mm`);return}
  let n=parseFloat(v);if(!Number.isFinite(n)||n<0){log('MARGIN: enter safe area in mm');return}
  paper.margin=Math.min(300,n);syncActiveLayoutPaper();draw();log(`MARGIN / SAFE AREA ${paper.margin} mm`)
}
function setPaperBackground(v){
  let s=String(v||'').trim();if(!s){log(`PAPERBG ${paper.bg||'#000000'}`);return}
  const u=s.toUpperCase();
  if(u==='TRANSPARENT'||u==='NONE')paper.bg='transparent';
  else if(u==='BLACK')paper.bg='#000000';
  else if(u==='WHITE')paper.bg='#ffffff';
  else paper.bg=s;
  syncActiveLayoutPaper();draw();log(`PAPERBG ${paper.bg}`)
}
function setPaperGrid(args){
  const a=(args[0]||'').toUpperCase();
  if(!a){log(`GRIDPAPER ${paper.gridVisible?'ON':'OFF'} ${paper.gridCols} x ${paper.gridRows}, gap ${paper.gridGap} mm`);return}
  if(['ON','1','TRUE'].includes(a)){paper.gridVisible=true;syncActiveLayoutPaper();draw();log('GRIDPAPER ON');return}
  if(['OFF','0','FALSE'].includes(a)){paper.gridVisible=false;syncActiveLayoutPaper();draw();log('GRIDPAPER OFF');return}
  let cols=parseInt(args[0]),rows=parseInt(args[1]),gap=parseFloat(args[2]||paper.gridGap||0);
  if(!Number.isFinite(cols)||!Number.isFinite(rows)||cols<1||rows<1){log('GRIDPAPER: use ON/OFF or cols rows gap, e.g. GRIDPAPER 6 8 5');return}
  paper.gridCols=Math.min(48,Math.max(1,cols));paper.gridRows=Math.min(48,Math.max(1,rows));paper.gridGap=Math.max(0,Math.min(100,Number.isFinite(gap)?gap:0));paper.gridVisible=true;syncActiveLayoutPaper();draw();
  log(`GRIDPAPER ${paper.gridCols} x ${paper.gridRows}, gap ${paper.gridGap} mm`)
}
function paperInfo(){const d=paperDims();const bleed=Math.max(0,paper.bleed||0), outW=d.w+bleed*2,outH=d.h+bleed*2;log(`PAPER ${paper.name} ${paper.orientation}: trim ${d.w} x ${d.h} mm | bleed ${bleed} | safe ${paper.margin||0} | ${Math.round(d.w/25.4*paper.dpi)} x ${Math.round(d.h/25.4*paper.dpi)} px @${paper.dpi}`)}
function drawGuideRect(x,y,w,h,stroke,dash,label){
  const a=layoutScr({x,y}),b=layoutScr({x:x+w,y:y+h});
  ctx.save();ctx.strokeStyle=stroke;ctx.lineWidth=1;if(dash)ctx.setLineDash(dash);ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);ctx.setLineDash([]);
  if(label){ctx.fillStyle=stroke.replace(/rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/,'rgba($1,$2,$3,.9)');ctx.font='12px Arial';ctx.fillText(label,a.x+6,a.y+16)}ctx.restore();
}
function drawPaperGrid(){
  if(!paper.gridVisible)return;
  const d=paperDims(), m=Math.max(0,paper.margin||0), gap=Math.max(0,paper.gridGap||0), cols=Math.max(1,paper.gridCols||1), rows=Math.max(1,paper.gridRows||1);
  const x0=m,y0=m,w=Math.max(1,d.w-2*m),h=Math.max(1,d.h-2*m), cw=(w-gap*(cols-1))/cols, rh=(h-gap*(rows-1))/rows;
  if(cw<=0||rh<=0)return;
  ctx.save();ctx.strokeStyle='rgba(102,174,234,.23)';ctx.lineWidth=1;ctx.setLineDash([2,5]);
  for(let c=0;c<cols;c++){for(let r=0;r<rows;r++){let x=x0+c*(cw+gap),y=y0+r*(rh+gap),a=layoutScr({x,y}),b=layoutScr({x:x+cw,y:y+rh});ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y)}}
  ctx.setLineDash([]);ctx.restore();
}
function drawPaperArtboard(){
  if(!paper.visible)return;
  const d=paperDims();
  const a=layoutScr({x:0,y:0}),b=layoutScr({x:d.w,y:d.h});
  const x0=Math.round(Math.min(a.x,b.x)),y0=Math.round(Math.min(a.y,b.y));
  const x1=Math.round(Math.max(a.x,b.x)),y1=Math.round(Math.max(a.y,b.y));
  const w=Math.max(1,x1-x0),h=Math.max(1,y1-y0);
  ctx.save();
  /* ACAD-like paper space: neutral workspace, crisp integer paper edge, shadow as a separate shape. */
  ctx.fillStyle='#8e8e8e';ctx.fillRect(0,0,W,H);
  ctx.fillStyle='rgba(0,0,0,.22)';ctx.fillRect(x0+2,y0+2,w,h);
  ctx.fillStyle='#ffffff';ctx.fillRect(x0,y0,w,h);
  ctx.lineWidth=1;ctx.strokeStyle='#d3d3d3';ctx.strokeRect(x0+.5,y0+.5,Math.max(0,w-1),Math.max(0,h-1));
  ctx.restore();
  drawPaperGrid();
}
function paperExportSpec(dpi=300,includeBleed=false){
  dpi=Math.max(36,Math.min(600,Number(dpi)||300));paper.dpi=dpi;
  const d=paperDims(), bleed=includeBleed?Math.max(0,paper.bleed||0):0, outW=d.w+bleed*2, outH=d.h+bleed*2;
  const pxW=Math.round(outW/25.4*dpi), pxH=Math.round(outH/25.4*dpi);
  return {dpi,d,bleed,outW,outH,pxW,pxH,origin:{x:-bleed,y:-bleed},scale:pxW/outW};
}
function parseRasterArgs(args){
  let includeBleed=paper.exportBleed||false,dpi=paper.dpi||300,transparent=false;
  for(const raw of args||[]){const a=String(raw).toUpperCase();const n=parseInt(a);if(Number.isFinite(n))dpi=n;if(['BLEED','FULL','WITHBLEED'].includes(a))includeBleed=true;if(['TRIM','NOBLEED'].includes(a))includeBleed=false;if(['TRANSPARENT','CLEAR'].includes(a))transparent=true}
  return {dpi,includeBleed,transparent};
}
function handlePaperPngCommand(args){const o=parseRasterArgs(args);exportPaperPNG(o.dpi,o)}
function handlePaperJpgCommand(args){const o=parseRasterArgs(args);exportPaperJPG(o.dpi,o)}
function measureAtPoint(p){
  if(!basePoint){basePoint=p;temp=null;log('MEASURE: specify second point');return}
  const a=basePoint,b=p,dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),ang=Math.atan2(dy,dx)*180/Math.PI;
  basePoint=null;temp=null;draw();
  log(`DIST ${d.toFixed(3)} | ΔX ${dx.toFixed(3)} | ΔY ${dy.toFixed(3)} | angle ${ang.toFixed(2)}°`);
}
function polygonArea(pts){let a=0;for(let i=0;i<pts.length;i++){let p=pts[i],q=pts[(i+1)%pts.length];a+=p.x*q.y-q.x*p.y}return a/2}
function areaAtPoint(p){let i=hit(p);if(i<0){log('AREA: select closed polyline / rect / circle');return}let o=objects[i], area=null, peri=null;if(o.type==='rect'){let b=bbox(o);area=(b.maxx-b.minx)*(b.maxy-b.miny);peri=2*((b.maxx-b.minx)+(b.maxy-b.miny))}else if(o.type==='circle'){area=Math.PI*o.r*o.r;peri=2*Math.PI*o.r}else if(o.type==='pline'||o.type==='polygon'){let pts=o.pts||[];if(pts.length>2){area=Math.abs(polygonArea(pts));peri=0;for(let j=1;j<pts.length;j++)peri+=dist(pts[j-1],pts[j]);if(dist(pts[0],pts[pts.length-1])>1e-6)peri+=dist(pts[0],pts[pts.length-1])}}if(area===null){log('AREA: unsupported object');return}selected.clear();selected.add(i);draw();log(`AREA ${area.toFixed(3)} | perimeter ${peri.toFixed(3)}`)}
function renderPaperObject(rc,o,s,origin={x:0,y:0}){
  if(!isObjectVisible(o))return;
  applyDefaults(o); const col=plotStrokeColor(o), lw=plotLineweight(o,s);
  function P(p){return {x:(p.x-origin.x)*s,y:(p.y-origin.y)*s}}
  function maybeFill(){if(f1HasFill(o)){rc.save();f1SetCanvasFill(rc,o,bbox(o),P);rc.fill();rc.restore();}}
  rc.save();rc.strokeStyle=col;rc.fillStyle=col;rc.lineWidth=lw;applyLineType(rc,o,s);rc.beginPath();
  if(isObjectLocked(o)){rc.globalAlpha=.55;rc.setLineDash([6,4])}
  if(o.type==='line'){let a=P(o.a),b=P(o.b);rc.moveTo(a.x,a.y);rc.lineTo(b.x,b.y);rc.stroke()}else if(o.type==='xline'){let a=P(o.a),b=P(o.b),dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy)||1,M=Math.max(rc.canvas?.width||1000,rc.canvas?.height||1000)*2;dx/=L;dy/=L;rc.moveTo(a.x-dx*M,a.y-dy*M);rc.lineTo(a.x+dx*M,a.y+dy*M);rc.stroke()}
  else if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){let pts=o.pts||[];if(pts.length){let p0=P(pts[0]);rc.moveTo(p0.x,p0.y);for(let i=1;i<pts.length;i++){let p=P(pts[i]);rc.lineTo(p.x,p.y)}if(o.type==='polygon'||o.closed||o.fillColor||o.fill){rc.closePath();maybeFill()}rc.stroke()}}
  else if(o.type==='block'){for(const child of blockWorldObjects(o))renderPaperObject(rc,child,s,origin)}
  else if(o.type==='image'){let a=P(o.a),b=P(o.b),x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),w=Math.abs(b.x-a.x),h=Math.abs(b.y-a.y);const img=bitmapImage(o.src);if(img&&img.complete&&img.naturalWidth){rc.save();rc.globalAlpha=Number.isFinite(o.opacity)?o.opacity:bitmapDefaultOpacity;rc.drawImage(img,x,y,w,h);rc.restore()}rc.strokeRect(x,y,w,h)}
  else if(o.type==='table'){let a=P(o.a),b=P(o.b),cols=Math.max(1,Math.floor(Number(o.cols)||3)),rows=Math.max(1,Math.floor(Number(o.rows)||3)),minx=Math.min(a.x,b.x),maxx=Math.max(a.x,b.x),miny=Math.min(a.y,b.y),maxy=Math.max(a.y,b.y);rc.beginPath();for(let i=0;i<=cols;i++){const x=minx+(maxx-minx)*i/cols;rc.moveTo(x,miny);rc.lineTo(x,maxy)}for(let j=0;j<=rows;j++){const y=miny+(maxy-miny)*j/rows;rc.moveTo(minx,y);rc.lineTo(maxx,y)}rc.stroke()} else if(o.type==='rect'||o.type==='wipeout'){let a=P(o.a),b=P(o.b),x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),w=Math.abs(b.x-a.x),h=Math.abs(b.y-a.y);rc.beginPath();rc.rect(x,y,w,h);maybeFill();rc.stroke()}
  else if(o.type==='circle'){let c=P(o.c);rc.arc(c.x,c.y,o.r*s,0,Math.PI*2);maybeFill();rc.stroke()}
  else if(o.type==='ellipse'||o.type==='ellipsearc'){let c=P(o.c);rc.ellipse(c.x,c.y,Math.abs(o.rx)*s,Math.abs(o.ry)*s,0,0,Math.PI*2);maybeFill();rc.stroke()}
  else if(o.type==='arc'){let ad=arcData(o);if(ad){let c=P(ad.c);rc.arc(c.x,c.y,ad.r*s,ad.aa,ad.ba,!ad.ccw);rc.stroke()}else{let a=P(o.a),m=P(o.m),b=P(o.b);rc.moveTo(a.x,a.y);rc.lineTo(m.x,m.y);rc.lineTo(b.x,b.y);rc.stroke()}}
  else if(o.type==='point'){let p=P(o.p),r=4;rc.moveTo(p.x-r,p.y);rc.lineTo(p.x+r,p.y);rc.moveTo(p.x,p.y-r);rc.lineTo(p.x,p.y+r);rc.stroke()}
  else if(o.type==='text'||o.type==='mtext'){let p=P(o.p),sz=(o.size||state.textSize||22)*s;rc.font=`${sz}px ${o.font||state.textFont||'Arial'}`;rc.textAlign=o.align||state.textAlign||'left';String(o.text||'TEXT').split('\n').forEach((line,i)=>rc.fillText(line,p.x,p.y+i*sz*1.25));rc.textAlign='left'}
  else if(o.type==='dimension'){const sz=(o.size||state.textSize||22)*s,arrow=Math.max(4,Math.min(10,sz*.45));rc.font=`${sz}px ${o.font||state.textFont||'Arial'}`;if(o.dim==='linear'){const a=o.a,b=o.b,p=o.p||b,axis=o.axis||((Math.abs(b.x-a.x)>=Math.abs(b.y-a.y))?'H':'V');let A,B;if(axis==='H'){A=P({x:a.x,y:p.y});B=P({x:b.x,y:p.y});let SA=P(a),SB=P(b);rc.beginPath();rc.moveTo(SA.x,SA.y);rc.lineTo(A.x,A.y);rc.moveTo(SB.x,SB.y);rc.lineTo(B.x,B.y);rc.moveTo(A.x,A.y);rc.lineTo(B.x,B.y);rc.stroke();arrowHead(rc,A,B,arrow);arrowHead(rc,B,A,arrow);drawTextAt(rc,o.text||dimFmt(Math.abs(b.x-a.x)),{x:(A.x+B.x)/2,y:A.y-sz*.65},sz,col,'center',o.font||state.textFont)}else{A=P({x:p.x,y:a.y});B=P({x:p.x,y:b.y});let SA=P(a),SB=P(b);rc.beginPath();rc.moveTo(SA.x,SA.y);rc.lineTo(A.x,A.y);rc.moveTo(SB.x,SB.y);rc.lineTo(B.x,B.y);rc.moveTo(A.x,A.y);rc.lineTo(B.x,B.y);rc.stroke();arrowHead(rc,A,B,arrow);arrowHead(rc,B,A,arrow);drawTextAt(rc,o.text||dimFmt(Math.abs(b.y-a.y)),{x:A.x+sz*.65,y:(A.y+B.y)/2},sz,col,'center',o.font||state.textFont,-Math.PI/2)}}else if(o.dim==='aligned'){const a=o.a,b=o.b,p=o.p||b,u=perpUnit(a,b),off=(p.x-a.x)*u.nx+(p.y-a.y)*u.ny,d1={x:a.x+u.nx*off,y:a.y+u.ny*off},d2={x:b.x+u.nx*off,y:b.y+u.ny*off};let A=P(d1),B=P(d2),SA=P(a),SB=P(b);rc.beginPath();rc.moveTo(SA.x,SA.y);rc.lineTo(A.x,A.y);rc.moveTo(SB.x,SB.y);rc.lineTo(B.x,B.y);rc.moveTo(A.x,A.y);rc.lineTo(B.x,B.y);rc.stroke();arrowHead(rc,A,B,arrow);arrowHead(rc,B,A,arrow);drawTextAt(rc,o.text||dimFmt(u.l),{x:(A.x+B.x)/2,y:(A.y+B.y)/2-sz*.55},sz,col,'center',o.font||state.textFont,Math.atan2(B.y-A.y,B.x-A.x))}else if(o.dim==='radius'||o.dim==='diameter'){const c=o.c||o.a,r=o.r||dist(c,o.p||o.b),pp=o.p||{x:c.x+r,y:c.y},C=P(c),PP=P(pp);rc.beginPath();rc.moveTo(C.x,C.y);rc.lineTo(PP.x,PP.y);rc.stroke();arrowHead(rc,PP,C,arrow);drawTextAt(rc,o.text||(o.dim==='diameter'?`Ø${dimFmt(r*2)}`:`R${dimFmt(r)}`),{x:(C.x+PP.x)/2+sz*.25,y:(C.y+PP.y)/2-sz*.25},sz,col,'left',o.font||state.textFont)}else if(o.dim==='angle'){let b=dimensionBBox(o),a=P({x:b.minx,y:b.miny}),c=P({x:b.maxx,y:b.maxy});rc.setLineDash([4,4]);rc.strokeRect(a.x,a.y,c.x-a.x,c.y-a.y);rc.setLineDash([]);drawTextAt(rc,o.text||'ANGLE',{x:(a.x+c.x)/2,y:a.y-4},sz,col,'center',o.font||state.textFont)}}
  else if(o.type==='leader'){let a=P(o.a),b=P(o.b),sz=(o.size||state.textSize||22)*s;rc.beginPath();rc.moveTo(a.x,a.y);rc.lineTo(b.x,b.y);rc.lineTo(b.x+sz*2,b.y);rc.stroke();arrowHead(rc,a,b,Math.max(5,sz*.42));rc.font=`${sz}px ${o.font||state.textFont||'Arial'}`;rc.fillText(o.text||'NOTE',b.x+sz*2.2,b.y)}
  else if(o.type==='centermark'){let c=P(o.c),r=Math.max(5,Math.min(16,(o.r||20)*s*.25));rc.moveTo(c.x-r,c.y);rc.lineTo(c.x+r,c.y);rc.moveTo(c.x,c.y-r);rc.lineTo(c.x,c.y+r);rc.stroke()}
  rc.restore();
}
function cloneObjectTransformed(o,fn,scale=1){
  const c=cloneObj(o);
  ['a','b','c','m','p','v'].forEach(k=>{if(c[k])c[k]=fn(c[k])});
  if(c.pts)c.pts=c.pts.map(fn);
  if(Number.isFinite(c.r))c.r*=scale;
  if(Number.isFinite(c.r1))c.r1*=scale;
  if(Number.isFinite(c.r2))c.r2*=scale;
  if(Number.isFinite(c.rx))c.rx*=scale;
  if(Number.isFinite(c.ry))c.ry*=scale;
  return c;
}
function renderPaperLayoutForExport(rc,spec){
  ensureDefaultViewport();
  const lay=getActiveLayout();
  for(const vp of lay.viewports){
    const x=(vp.x-spec.origin.x)*spec.scale,y=(vp.y-spec.origin.y)*spec.scale,w=vp.w*spec.scale,h=vp.h*spec.scale;
    rc.save();rc.beginPath();rc.rect(x,y,w,h);rc.clip();
    objects.forEach(o=>{
      if(!isObjectVisible(o))return;
      const fn=p=>({x:vp.x+p.x*vp.view.s+vp.view.x,y:vp.y+p.y*vp.view.s+vp.view.y});
      renderPaperObject(rc,cloneObjectTransformed(o,fn,vp.view.s),spec.scale,spec.origin);
    });
    rc.restore();
    /* Viewport frame is screen-only/non-plot presentation: never emit it into paper raster/PDF export. */
  }
  currentLayoutObjects().forEach(o=>{if(isObjectVisible(o))renderPaperObject(rc,o,spec.scale,spec.origin)});
}

function drawExportPlotMarks(rc,spec){
  if(!plotSettings.cropMarks&&!plotSettings.registrationMarks)return;
  const d=paperDims(),s=spec.scale,o=spec.origin,len=6,gap=2;
  function P(x,y){return {x:(x-o.x)*s,y:(y-o.y)*s}}
  rc.save();rc.strokeStyle=paper.bg==='#ffffff'?'#000':'#fff';rc.lineWidth=Math.max(1,s*.12);rc.setLineDash([]);
  if(plotSettings.cropMarks){
    const xs=[0,d.w],ys=[0,d.h];
    for(const x of xs)for(const y of ys){const sx=x===0?-1:1,sy=y===0?-1:1;let a=P(x+sx*gap,y),b=P(x+sx*(gap+len),y),c=P(x,y+sy*gap),e=P(x,y+sy*(gap+len));rc.beginPath();rc.moveTo(a.x,a.y);rc.lineTo(b.x,b.y);rc.moveTo(c.x,c.y);rc.lineTo(e.x,e.y);rc.stroke()}
  }
  if(plotSettings.registrationMarks){
    const marks=[P(d.w/2,-Math.max(4,paper.bleed||6)),P(d.w/2,d.h+Math.max(4,paper.bleed||6)),P(-Math.max(4,paper.bleed||6),d.h/2),P(d.w+Math.max(4,paper.bleed||6),d.h/2)];
    for(const m of marks){rc.beginPath();rc.arc(m.x,m.y,Math.max(3,s*1.5),0,Math.PI*2);rc.moveTo(m.x-Math.max(6,s*3),m.y);rc.lineTo(m.x+Math.max(6,s*3),m.y);rc.moveTo(m.x,m.y-Math.max(6,s*3));rc.lineTo(m.x,m.y+Math.max(6,s*3));rc.stroke()}
  }
  rc.restore();
}

function paperRasterCanvas(dpi=300,opts={}){
  const spec=paperExportSpec(dpi,!!opts.includeBleed), limit=180000000;
  if(spec.pxW*spec.pxH>limit){log(`PAPER RASTER: ${spec.pxW}x${spec.pxH} too large; use lower dpi`);return null}
  const c=document.createElement('canvas');c.width=spec.pxW;c.height=spec.pxH;const rc=c.getContext('2d');
  const bg=opts.bg || (opts.transparent?'transparent':(paper.bg||'#000000'));
  if(bg==='transparent'){rc.clearRect(0,0,spec.pxW,spec.pxH)}else{rc.fillStyle=bg;rc.fillRect(0,0,spec.pxW,spec.pxH)}
  renderPaperLayoutForExport(rc,spec);
  drawExportPlotMarks(rc,spec);
  return {canvas:c,spec};
}
function exportPaperPNG(dpi=300,opts={}){
  const r=paperRasterCanvas(dpi,opts);if(!r)return;
  const tag=opts.includeBleed?'_with-bleed':'_trim';
  const trans=opts.transparent||paper.bg==='transparent'?'_transparent':'';
  const a=document.createElement('a');a.href=r.canvas.toDataURL('image/png');a.download=`iCAD_${paper.name}_${paper.orientation}${tag}${trans}_${r.spec.dpi}dpi_${r.spec.pxW}x${r.spec.pxH}.png`;document.body.appendChild(a);a.click();a.remove();
  log(`EXPORTPAPERPNG: ${paper.name} ${r.spec.dpi}dpi ${r.spec.pxW}x${r.spec.pxH}${opts.includeBleed?' with bleed':' trim'} downloaded`)
}
function exportPaperJPG(dpi=300,opts={}){
  const r=paperRasterCanvas(dpi,{...opts,transparent:false,bg:(paper.bg==='transparent'?'#ffffff':paper.bg)});if(!r)return;
  const tag=opts.includeBleed?'_with-bleed':'_trim';
  const a=document.createElement('a');a.href=r.canvas.toDataURL('image/jpeg',.92);a.download=`iCAD_${paper.name}_${paper.orientation}${tag}_${r.spec.dpi}dpi_${r.spec.pxW}x${r.spec.pxH}.jpg`;document.body.appendChild(a);a.click();a.remove();
  log(`EXPORTPAPERJPG: ${paper.name} ${r.spec.dpi}dpi ${r.spec.pxW}x${r.spec.pxH}${opts.includeBleed?' with bleed':' trim'} downloaded`)
}
function zoomPaper(){
  if(currentSpace!=='LAYOUT'){currentSpace='LAYOUT';viewportEdit=false;view=layoutView;ensureDefaultViewport();updateSpaceTabs();}
  const d=paperDims(), bleed=Math.max(0,paper.bleed||0), r={minx:-bleed,miny:-bleed,maxx:d.w+bleed,maxy:d.h+bleed};
  previousView={...layoutView};
  const w=Math.max(1,r.maxx-r.minx),h=Math.max(1,r.maxy-r.miny);
  layoutView.s=Math.max(.05,Math.min(80,Math.min((W-40)/w,(H-40)/h)));
  layoutView.x=W/2-((r.minx+r.maxx)/2)*layoutView.s;layoutView.y=H/2-((r.miny+r.maxy)/2)*layoutView.s;view=layoutView;draw();
  log('PAPERFIT: layout paper fitted to view');
}
function qaStatus(){
  let hidden=0, lockedLayer=0;
  objects.forEach(o=>{const l=layerRecord(ensureObjectLayer(o));if(l.visible===false)hidden++;if(l.locked)lockedLayer++});
  const d=paperDims(), trimPxW=Math.round(d.w/25.4*(paper.dpi||300)), trimPxH=Math.round(d.h/25.4*(paper.dpi||300));
  const g=geometryQaReport();
  const legacyName='Draft'+'CAD';
  const hasDraftCAD=(document.title+document.body.innerText).includes(legacyName);
  const dimCount=objects.filter(o=>o&&['dimension','leader','centermark'].includes(o.type)).length;
  const loCount=currentLayoutObjects().length;
  log(`QA V0.98: space ${spaceLabel()}, viewports ${getActiveLayout().viewports.length}, layoutObjects ${loCount}, vpframe ${plotSettings.viewportFrame?'ON':'OFF'}, crop ${plotSettings.cropMarks?'ON':'OFF'}, plotStyle ${plotStyleSummary()}, dimensions ${dimCount}, props color ${state.color}/lw ${state.lw}/lt ${state.linetype}, objects ${objects.length}, layers ${Object.keys(layers.items).length}, hidden ${hidden}, locked-layer objs ${lockedLayer}, paper ${paper.name} ${d.w}x${d.h}mm, PNG${paper.dpi||300} ${trimPxW}x${trimPxH}, geom zero ${g.zeroLen}, invalid ${g.invalid}, legacy name ${hasDraftCAD?'found':'clean'}`);
}

function setJoinTolerance(v){
  if(v===undefined||v===''){log(`JOINTOL ${joinTolerance} mm`);return}
  const n=parseFloat(v);
  if(!Number.isFinite(n)||n<0){log('JOINTOL: enter tolerance in drawing units / mm');return}
  joinTolerance=Math.min(100,n);
  log(`JOINTOL ${joinTolerance} mm`);
}
function polylineLength(pts){let n=0;for(let i=1;i<(pts||[]).length;i++)n+=dist(pts[i-1],pts[i]);return n}
function cleanPolylinePoints(pts,closed=false,tol=geometryTolerance){
  if(!pts||pts.length<2)return pts||[];
  let src=pts.map(cloneObj);
  if(closed&&dist(src[0],src[src.length-1])<tol)src.pop();
  let out=[];
  for(const p of src){if(!out.length||dist(out[out.length-1],p)>tol)out.push(p)}
  // Remove nearly collinear middle points; keeps geometry visually same while improving Join/Trim stability.
  for(let i=out.length-2;i>0;i--){
    const a=out[i-1],b=out[i],c=out[i+1];
    const area=Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x));
    const base=Math.max(dist(a,c),tol);
    if(area/base<tol){out.splice(i,1)}
  }
  if(closed&&out.length>2)out.push(cloneObj(out[0]));
  return out;
}
function cleanSelectedPolylines(all=false){
  const targets=[];
  objects.forEach((o,i)=>{if((all||selected.has(i))&&o&&(o.type==='pline'||o.type==='polygon')&&isObjectVisible(o)&&!isObjectLocked(o))targets.push(i)});
  if(!targets.length){log('POLYCLEAN: select editable polyline or use POLYCLEAN ALL');return}
  let changed=0, removedPts=0;
  for(const i of targets){
    const o=objects[i], before=o.pts.length, closed=!!o.closed||dist(o.pts[0],o.pts[o.pts.length-1])<geometryTolerance;
    o.pts=cleanPolylinePoints(o.pts,closed,geometryTolerance);
    o.closed=closed;
    removedPts+=Math.max(0,before-o.pts.length);
    changed++;
  }
  selected.clear();targets.forEach(i=>selected.add(i));draw();log(`POLYCLEAN: ${changed} polyline(s), removed ${removedPts} redundant point(s)`);
}
function geometryQaReport(){
  let zeroLen=0, shortSeg=0, openClosedFlags=0, invalid=0, hidden=0, locked=0, plines=0, lines=0;
  const tol=Math.max(geometryTolerance,1e-9);
  objects.forEach(o=>{
    if(!o)return;
    if(!isObjectVisible(o))hidden++;
    if(isObjectLocked(o))locked++;
    if(o.type==='line'){
      lines++;
      const d=dist(o.a,o.b); if(!Number.isFinite(d)||d<=tol)zeroLen++; else if(d<tol*10)shortSeg++;
    }
    if(o.type==='pline'||o.type==='polygon'){
      plines++;
      if(!o.pts||o.pts.length<2){invalid++;return}
      const closedGeom=dist(o.pts[0],o.pts[o.pts.length-1])<=tol;
      if(!!o.closed!==closedGeom&&o.pts.length>2)openClosedFlags++;
      for(let i=1;i<o.pts.length;i++){const d=dist(o.pts[i-1],o.pts[i]);if(!Number.isFinite(d)||d<=tol)zeroLen++; else if(d<tol*10)shortSeg++}
    }
    if(o.type==='circle'&&(!Number.isFinite(o.r)||o.r<=tol))invalid++;
    if((o.type==='ellipse'||o.type==='ellipsearc')&&(!Number.isFinite(o.rx)||!Number.isFinite(o.ry)||Math.abs(o.rx)<=tol||Math.abs(o.ry)<=tol))invalid++;
  });
  return {objects:objects.length,lines,plines,zeroLen,shortSeg,openClosedFlags,invalid,hidden,locked,tol,joinTolerance};
}
function geometryQaStatus(){
  const r=geometryQaReport();lastGeomReport=r;
  log(`GEOMQA V1.10: obj ${r.objects}, line ${r.lines}, pline ${r.plines}, zero ${r.zeroLen}, short ${r.shortSeg}, closed-flag ${r.openClosedFlags}, invalid ${r.invalid}, hidden ${r.hidden}, locked ${r.locked}, tol ${r.tol}, jointol ${r.joinTolerance}`);
}
function showHelpPanel(title,sections){
  if(!menuPopup)return;
  document.querySelectorAll('.menubar span').forEach(x=>x.classList.remove('menu-active'));
  menuPopup.classList.add('help');
  menuPopup.innerHTML='';
  const t=document.createElement('div');t.className='menu-title';t.textContent=title;menuPopup.appendChild(t);
  for(const sec of sections){
    const box=document.createElement('div');box.className='help-section';
    if(sec.heading){const h=document.createElement('div');h.className='help-heading';h.textContent=sec.heading;box.appendChild(h)}
    for(const line of sec.lines||[]){const p=document.createElement('div');p.className='help-line';p.innerHTML=String(line).replace(/`([^`]+)`/g,'<span class="help-code">$1</span>');box.appendChild(p)}
    menuPopup.appendChild(box);
  }
  const close=document.createElement('button');close.textContent='Close';close.addEventListener('click',closeMenuPopup);menuPopup.appendChild(close);
  menuPopup.style.left='8px';menuPopup.style.top='46px';menuPopup.style.display='block';
  const mw=menuPopup.offsetWidth||520,mh=menuPopup.offsetHeight||520;
  menuPopup.style.left=Math.max(4,Math.min(8,window.innerWidth-mw-6))+'px';
  menuPopup.style.top=Math.max(4,Math.min(46,window.innerHeight-mh-6))+'px';
}
function showQuickHelp(){
  showHelpPanel('iCAD V0.98 快速指令表',[
    {heading:'日常檔案',lines:['`SAVE` 儲存 JSON 草稿；`OPEN` 開啟 JSON 草稿；V0.98 會保存 Dimensions / Text / Properties / Layout Objects / Title Fields / Block Definitions / SVG Import settings。','`PNG300` 輸出圖紙裁切版 300dpi；`PNGBLEED300` 輸出含出血。','`JPG300` 輸出圖紙 JPG；`SVGIMPORT` 匯入 SVG；`EXPORTSVG` / `DXFOUT` 匯出交換格式。']},
    {heading:'圖紙 / 海報',lines:['`PAPER A4 / A3 / A2 / A1 / A0` 設定圖紙。','`LANDSCAPE` / `PORTRAIT` 切換橫直式。','`BLEED 3`、`MARGIN 10`、`GRIDPAPER 6 8 5` 設定出血、安全邊界與版面格線。','`PAPERFIT` 將 Layout 圖紙置中顯示；`PAPERINFO` 顯示輸出像素。']},
    {heading:'Classic Toolbar / Properties / Poster Finish',lines:['`MODEL` 進入完整模型空間；`LAYOUT` / `PSPACE` 回到配置空間。','`MSPACE` 或雙擊 Viewport 進入模型；`Esc` 或雙擊 Viewport 外部返回配置。','`VPORT` 重建預設 Viewport；`VPORTFIT` 將模型置入目前 Viewport。`VPCYCLE` / `VPSELECT 2` 選取 Viewport；可直接拖曳 Viewport frame 邊與角。']},
    {heading:'CAD 繪製與修改',lines:['`L` 線、`PL` 聚合線、`REC` 矩形、`C` 圓、`A` 弧、`MTEXT` 多行文字。','`O` Offset、`TR ALL` 修剪、`EX ALL` 延伸、`BR` 切斷、`J` 接合。','`POLYCLEAN` 清理選取 polyline；`GEOMQA` 檢查圖形；`GEOMCOREQA` 檢查 V1.00 幾何核心。']},
    {heading:'Classic Toolbar / 性質',lines:['`COLOR RED / #336699 / BYLAYER` 設定目前顏色。','`LW 0.5 / 1 / 2` 設定目前線寬；`LT DASHED / CENTER` 設定線型。','`PROPERTIES` 顯示目前或選取物件性質；`APPLYPROP` 套用目前性質到選取物件。','`LAYER NEW name`、`LAYER COLOR name RED` 管理圖層。']},
    {heading:'Poster Finish',lines:['`ALIGNLEFT / ALIGNCENTER / ALIGNRIGHT / ALIGNTOP / ALIGNMIDDLE / ALIGNBOTTOM` 對齊選取物件。','`DISTH / DISTV` 水平/垂直分散 3 個以上物件。','`GROUP / UNGROUP` 群組與解群組。','`FILL RED / NOFILL` 設定或清除填色；`PALETTE POSTER / PAPER / MUSEUM` 切換海報色盤。']},
    {heading:'標註 / 文字',lines:['`DIMLINEAR / DIMALIGNED / DIMANGULAR` 建立線性、對齊與角度標註。','`DIMRADIUS / DIMDIAMETER / CENTERMARK` 對圓與弧建立半徑、直徑與中心標記。','`LEADER` 建立引線註記。','`TEXTSIZE / TEXTALIGN / TEXTFONT / TEXTEDIT / DIMPREC` 控制文字與標註顯示。']},
    {heading:'V0.98 PosterLad First / Grammar Database',lines:['`STYLEPAUSE` 查看非 PosterLad 風格暫停狀態；目前主線只保留 PosterLad。','`GRAMMAR POSTERLAD` 回到基準；非 PosterLad 風格暫停，不作為目前主線。','`PLAD` 套用 PosterLad 快速開始。','`POSTERDB` 開啟可見資料庫面板；`PLADDBQA` 檢查 Appendix A 匯入映射；`PLADCONTROL` 調整強度、重心、密度與 motif。','`PLADGENQA` 檢查目前生成規則；`PLADRATIOQA` 比對輸出與資料庫目標。','`PLADPALETTE LIST` / `PLADPALETTE BAUHAUS_CLEAN` 查看或套用色盤。','`PLADCOMPOSITION LIST` / `PLADCOMPOSITION POSTERLAD_MOSAIC_GRID` 查看或套用構圖。','`PLADMOTIF LIST` 查看幾何母題。','`PLADINTENSITY QUIET / BOLD`、`PLADBALANCE LEFT / UPPER_RIGHT` 可在成像前快速調整。','`PLADBOARD 12` 可快速建立 12 張變體與接觸表。','`PLADIMPORTV01` 重載內建 Appendix A v0.1；`EXPORTPOSTERDB` 匯出資料庫 JSON；`IMPORTPOSTERDB` 貼上分析視窗回傳資料。']},
    {heading:'V0.98 Grammar Smoke Test',lines:['`GRAMMARSMOKE` 檢查多風格資料庫註冊、active grammar、quickStart、palette / composition / motif 是否可被 MAKEPOSTER 使用。','`GRAMMAR ACTIVE` 顯示目前 active grammar 的 counts 與 readiness。','`GRAMMARSMOKE CLONE` 建立非藝術風格的 `SMOKE_TEST_STYLE`，用來測試多風格切換，不代表 Bauhaus / Swiss / Japanese Minimal 的正式資料庫。','`EXPORTACTIVEGRAMMAR` 只匯出目前 active grammar，方便 Style Grammar Template Builder 回收測試。']},
    {heading:'V0.98 Poster Generate / Variant / Curation',lines:['`MAKEPOSTER` 依目前 active grammar DB 的色盤、構圖 rules 與 motif layer 產生海報。','`VARIATE` 產生下一張變體。','`POSTERSET 12` 建立 12 張 Layout 變體。','`CONTACTSHEET` 建立接觸表。','`RATEVARIANT 3 5` 將第 3 張評為 5 星。','Production / Release / Archive 指令仍保留，但目前從主工具列退到暫藏區。']},
    {heading:'V0.98 SVG / Vector Import',lines:['`SVGIMPORT / SVGIN` 匯入 SVG 檔；`SVGPASTE` 從剪貼簿匯入 SVG 文字。','`SVGOPTIONS SCALE / LAYER / CLEANUP` 設定匯入倍率、圖層與自動清理。','`SVGCLEAN` 清理零長度線與 polyline 重複點；`SVGQA / VECTORQA` 顯示匯入報告。','`VECTORMAN` 開啟 SVG Import Manager；`SVGFIT` 將選取 Layout vectors 貼齊 Safe Area。']},
    {heading:'V0.98 CAD Core / Managers / Export QA',lines:['`PLOTSTYLE` 開啟輸出樣式面板；`PLOTSTYLE MONO / GRAY / COLOR` 不改物件色彩只改輸出。','`LAYMAN` 開啟 Layer Manager；`LAYERQA` 檢查圖層；`SELECTLAYER DIM` 選取指定圖層。','`SHEETREPORT` 顯示多 Layout / 輸出報告；`OBJECTLIST` 顯示目前編輯空間物件清單。','`OVERKILL` 清除重複線、矩形、圓與文字；`PNGALL300` 批次輸出所有 Layout。']},
    {heading:'V0.98 Layout Manager / Grip Editing',lines:['`LMAN` 開啟 Layout Manager 面板。','`GRIPQA` 檢查 Layout Object / Viewport grip editing。','`TITLEFIELDS PROJECT name`、`TITLEFIELDS REVISION B` 設定標題欄欄位；`TBUPDATE` 更新既有標題欄。','`PAPERIMAGE` / `PAPERLOGO` 在紙空間放置 Logo / bitmap。']},
    {heading:'排版輔助',lines:['`MATCHPROP / MA` 複製性質。','`DIST / MEASURE` 兩點距離與角度。','`AREA` 面積初版。','`LAYER INFO`、`LAYER REF`、`LAYER LOCK / UNLOCK / ON / OFF` 管理圖層。']},
    {heading:'V0.98 交付 / 交接規則',lines:['`DELIVERYRULES` / `HANDOFFRULES` 顯示 iCAD 後續交付規則。','後續改版不在 ChatGPT 對話中顯示 HTML preview；只交付 ZIP 與文件下載。','HTML 檔仍會包含在 package zip 內，避免單獨預覽造成視窗卡頓。']},
    {heading:'視窗與穩定',lines:['`MODEL` / `LAYOUT` 切換模型與配置；`MSPACE` / `PSPACE` 進出 viewport。`VPORT 2 / VPORT 4 / VPORTADD / VPORTDEL / VPLOCK / VPSCALE` 管理 viewport。`PLOTQA` 輸出檢查；`CROPMARKS ON` / `REGMARKS ON` 完稿標記。`COMPACT AUTO / ON / ULTRA / OFF` 工具列密度。','`QA` 綜合檢查；`RECOVER` 恢復自動備份；`AUTOSAVE STATUS` 查看自動備份。']}
  ]);
  log('HELP: quick command guide opened');
}
function showReleaseInfo(){
  showHelpPanel('iCAD V0.98 Grammar Mainline Resume / Built-in Style Pack Pass',[
    {heading:'定位',lines:['iCAD 是 Precision Graphic CAD / Poster Grammar CAD。','V0.98 接續 V0.96 browser-safe toolbar pass，回到 Grammar 主線。','本版加入 Bauhaus / Swiss Poster / Japanese Minimal 三個內建 starter grammar packs，可直接做多風格切換與 MAKEPOSTER smoke test。']},
    {heading:'新指令',lines:['`CADSTABLEQA` 檢查 V0.98 工具列密度與 CAD 穩定狀態。','`PLADWORKFLOW` 開啟 PosterLad 功能操作方式與作品關係。','`STYLEPAUSE` 顯示非 PosterLad 風格暫停狀態。','`MAKEPOSTER` / `PLADBOARD 12` 目前以 PosterLad 為主線。']},
    {heading:'交付規則',lines:['後續 iCAD 改版不在 ChatGPT 對話中顯示 HTML preview。','交付以 package zip 與 markdown 文件為主；HTML 放在 zip 內。','畫面檢查由使用者下載到本機瀏覽器測試，再回傳截圖或問題點。']}
  ]);
  log('RELEASEINFO: iCAD V0.98 built-in style grammar packs active');
}
function showDeliveryRules(){
  showHelpPanel('iCAD V0.98 Delivery / Handoff Rules',[
    {heading:'Core Rule',lines:['不要在 ChatGPT 對話中顯示或嵌入 HTML preview。','只提供下載檔案：package zip、Checklist、Quick Command Guide、Test Report、Handoff Rules。','HTML 檔仍保留在 zip 中，但不單獨作為預覽檔展示。']},
    {heading:'Why',lines:['iCAD 是單一大型 HTML，內含大量 JS / CSS / grammar database。','反覆在 ChatGPT 對話內預覽會讓視窗與上下文越來越重。','本機瀏覽器測試更準確，也更接近實際使用。']},
    {heading:'Next Window Must Follow',lines:['先讀取最新 package / checklist / quick command guide / handoff rules。','不得主動開啟 HTML preview。','除非使用者明確要求，否則不截圖、不嵌入預覽、不貼完整 HTML。']}
  ]);
  log('DELIVERYRULES V0.98: package-only / no-preview handoff rule active');
}function releaseCheck(){
  const d=paperDims(), g=geometryQaReport();
  const visible=objects.filter(o=>isObjectVisible(o)).length;
  const layersCount=Object.keys(layers.items).length;
  const ok=(layersCount>=4 && d.w>0 && d.h>0 && g.invalid===0);
  log(`RELEASECHECK V0.98: ${ok?'ready':'needs QA'}; Grammar DB smoke workflow active, visible ${visible}/${objects.length}, paper ${paper.name} ${d.w}x${d.h}mm, viewports ${getActiveLayout().viewports.length}, layers ${layersCount}, geom invalid ${g.invalid}, zero ${g.zeroLen}`);
}

function pathForObj(o){
  ctx.beginPath();
  if(o.type==='rect'){let a=scr(o.a),b=scr(o.b);ctx.rect(a.x,a.y,b.x-a.x,b.y-a.y);return true}
  if(o.type==='circle'){let c=scr(o.c);ctx.arc(c.x,c.y,o.r*view.s,0,Math.PI*2);return true}
  if(o.type==='ellipse'){let c=scr(o.c);ctx.ellipse(c.x,c.y,Math.abs(o.rx)*view.s,Math.abs(o.ry)*view.s,0,0,Math.PI*2);return true}
  if(o.type==='polygon'||o.type==='pline'){if(!o.pts||o.pts.length<3)return false;let p0=scr(o.pts[0]);ctx.moveTo(p0.x,p0.y);for(let i=1;i<o.pts.length;i++){let p=scr(o.pts[i]);ctx.lineTo(p.x,p.y)}ctx.closePath();return true}
  return false;
}
function drawPattern(o){
  let b=bbox(o); ctx.save();
  if(!pathForObj(o)){ctx.restore();return}
  ctx.clip();
  const a=scr({x:b.minx,y:b.miny}), c=scr({x:b.maxx,y:b.maxy});
  if(o.fillColor){ctx.globalAlpha=o.posterSolid?1:.62;ctx.fillStyle=resolveColor(o.fillColor,o);ctx.fillRect(Math.min(a.x,c.x)-20,Math.min(a.y,c.y)-20,Math.abs(c.x-a.x)+40,Math.abs(c.y-a.y)+40);ctx.globalAlpha=1}
  else if(o.fill){ctx.fillStyle='rgba(255,255,255,.08)';ctx.fillRect(Math.min(a.x,c.x)-20,Math.min(a.y,c.y)-20,Math.abs(c.x-a.x)+40,Math.abs(c.y-a.y)+40)}
  if(o.gradient){let g=ctx.createLinearGradient(a.x,a.y,c.x,c.y);g.addColorStop(0,'rgba(255,255,255,.28)');g.addColorStop(1,'rgba(255,255,255,.02)');ctx.fillStyle=g;ctx.fillRect(Math.min(a.x,c.x)-20,Math.min(a.y,c.y)-20,Math.abs(c.x-a.x)+40,Math.abs(c.y-a.y)+40)}
  if(o.hatch){ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1;let x0=Math.min(a.x,c.x)-80,x1=Math.max(a.x,c.x)+80,y0=Math.min(a.y,c.y)-80,y1=Math.max(a.y,c.y)+80;for(let x=x0-(y1-y0);x<x1+80;x+=10){ctx.beginPath();ctx.moveTo(x,y1);ctx.lineTo(x+(y1-y0),y0);ctx.stroke()}}
  ctx.restore();
}
function __iCADBaseDraw(){
  document.querySelectorAll('.grip').forEach(x=>x.remove());
  ctx.clearRect(0,0,W,H);ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
  if(currentSpace==='LAYOUT')drawLayoutSpace();
  else{drawGrid();updateUCS();objects.forEach((o,i)=>drawObj(o,selected.has(i)||i===hoverIndex));if(temp)drawObj(temp,true);drawGhost();drawGrips();}
}

/* iCAD Core Consolidation: one render entry with ordered middleware. */
const __iCADDrawModules=[];
function __iCADRegisterDrawModule(name,fn){
 if(typeof fn!=='function')throw Error('draw module requires function');
 __iCADDrawModules.push({name:String(name||('draw-'+__iCADDrawModules.length)),fn});
 return fn;
}
function __iCADDispatchDraw(args,count=__iCADDrawModules.length){
 const limit=Math.min(count,__iCADDrawModules.length);
 const run=(i,a)=>i<0?__iCADBaseDraw(...a):__iCADDrawModules[i].fn((...nextArgs)=>run(i-1,nextArgs.length?nextArgs:a),...a);
 return run(limit-1,args);
}
function __iCADDrawSnapshot(){const count=__iCADDrawModules.length;return (...args)=>__iCADDispatchDraw(args,count)}
function draw(...args){return __iCADDispatchDraw(args)}
window.__iCAD_LEGACY_DRAW_REGISTRY__={list:()=>__iCADDrawModules.map(x=>x.name),count:()=>__iCADDrawModules.length,snapshot:__iCADDrawSnapshot};

function drawLayoutSpace(){
  ensureDefaultViewport();
  drawPaperArtboard();
  drawPosterGrammarGuides();
  drawLayoutViewports();
  drawViewportSelectionGrips();
  drawLayoutObjects();
  drawLayoutPlotPreview();
  updateUCS();
  if(viewportEdit)drawGrips();
}
function drawLayoutViewports(){
  const lay=getActiveLayout();
  lay.viewports.forEach((vp,vi)=>{
    const r=viewportScreenRect(vp);
    const isActive=vi===activeViewportIndex;
    const showFrame=viewportEdit||plotSettings.viewportFrame;
    const viewportBg=(viewportEdit&&isActive)?'rgba(0,0,0,.92)':'#ffffff';
    ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.w,r.h);ctx.clip();ctx.fillStyle=viewportBg;ctx.fillRect(r.x,r.y,r.w,r.h);
    viewportRenderTarget=vp;
    objects.forEach((o,i)=>drawObj(o,viewportEdit&&isActive&&(selected.has(i)||i===hoverIndex)));
    if(viewportEdit&&isActive){if(temp)drawObj(temp,true);drawGhost();}
    viewportRenderTarget=null;ctx.restore();
    if(showFrame){ctx.save();ctx.lineWidth=viewportEdit&&isActive?2:1;ctx.strokeStyle=viewportEdit&&isActive?'rgba(148,154,160,.98)':'rgba(168,174,180,.78)';ctx.setLineDash(vp.locked?[6,4]:[]);ctx.strokeRect(r.x,r.y,r.w,r.h);ctx.setLineDash([]);if(viewportEdit&&isActive){ctx.fillStyle='rgba(176,182,188,.96)';ctx.font='12px Arial';ctx.fillText('MSPACE '+(vi+1)+(vp.locked?' LOCK':''),r.x+6,r.y+16);}ctx.restore();}
  });
}


function drawLayoutPlotPreview(){
  if(!plotSettings.preview&&!plotSettings.cropMarks&&!plotSettings.registrationMarks)return;
  const d=paperDims(),bleed=Math.max(0,paper.bleed||0),len=6,gap=2;
  ctx.save();ctx.strokeStyle='rgba(255,214,96,.82)';ctx.lineWidth=1;ctx.setLineDash([]);
  function L(a,b){const A=layoutScr(a),B=layoutScr(b);ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.stroke()}
  if(plotSettings.cropMarks){for(const x of [0,d.w])for(const y of [0,d.h]){const sx=x===0?-1:1,sy=y===0?-1:1;L({x:x+sx*gap,y},{x:x+sx*(gap+len),y});L({x,y:y+sy*gap},{x,y:y+sy*(gap+len)})}}
  if(plotSettings.registrationMarks){const r=Math.max(2,layoutView.s*1.5),marks=[{x:d.w/2,y:-Math.max(4,bleed||6)},{x:d.w/2,y:d.h+Math.max(4,bleed||6)},{x:-Math.max(4,bleed||6),y:d.h/2},{x:d.w+Math.max(4,bleed||6),y:d.h/2}];for(const p of marks){const s=layoutScr(p);ctx.beginPath();ctx.arc(s.x,s.y,r,0,Math.PI*2);ctx.moveTo(s.x-r*2,s.y);ctx.lineTo(s.x+r*2,s.y);ctx.moveTo(s.x,s.y-r*2);ctx.lineTo(s.x,s.y+r*2);ctx.stroke()}}
  if(plotSettings.preview){ctx.fillStyle='rgba(255,214,96,.88)';ctx.font='12px Arial';const p=layoutScr({x:0,y:-Math.max(10,bleed+8)});ctx.fillText(`PLOT PREVIEW ${layouts.current} / ${paper.name} / ${paper.dpi}dpi`,p.x,p.y)}
  ctx.restore();
}

function drawGhost(){if(!ghost)return;ctx.save();ctx.setLineDash([6,4]);ctx.globalAlpha=.72;const arr=Array.isArray(ghost)?ghost:[ghost];arr.forEach(o=>drawObj(o,true));ctx.restore()}
function bbox(o){if(window.__iCAD_BLOCK_ATTRIBUTE_V01__?.isStandalone?.(o)){const q=window.__iCAD_BLOCK_ATTRIBUTE_V01__.boundsStandalone(o);if(q)return q}if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)){const q=window.__iCAD_ANNOTATION_V01__.bounds(o);if(q)return q}if(o?.type==='array'&&window.__iCAD_ARRAY_V01__)return icadArrayBBox(o);if((o?.type==='hatch'||o?.type==='revcloud')&&window.__iCAD_HATCH_REVCLOUD_V04__){const b=window.__iCAD_HATCH_REVCLOUD_V04__.bbox(o);if(b)return b}if(o.type==='dimension'||o.type==='leader'||o.type==='centermark')return dimensionBBox(o);if(o.type==='line')return{minx:Math.min(o.a.x,o.b.x),miny:Math.min(o.a.y,o.b.y),maxx:Math.max(o.a.x,o.b.x),maxy:Math.max(o.a.y,o.b.y)};if(o.type==='pline'||o.type==='polygon'){let xs=o.pts.map(p=>p.x),ys=o.pts.map(p=>p.y);return{minx:Math.min(...xs),miny:Math.min(...ys),maxx:Math.max(...xs),maxy:Math.max(...ys)}}if(o.type==='arc'){let xs=[o.a.x,o.m.x,o.b.x],ys=[o.a.y,o.m.y,o.b.y];let ad=arcData(o);if(ad){xs.push(ad.c.x-ad.r,ad.c.x+ad.r);ys.push(ad.c.y-ad.r,ad.c.y+ad.r)}return{minx:Math.min(...xs),miny:Math.min(...ys),maxx:Math.max(...xs),maxy:Math.max(...ys)}}if(o.type==='rect')return{minx:Math.min(o.a.x,o.b.x),miny:Math.min(o.a.y,o.b.y),maxx:Math.max(o.a.x,o.b.x),maxy:Math.max(o.a.y,o.b.y)};if(o.type==='circle')return{minx:o.c.x-o.r,miny:o.c.y-o.r,maxx:o.c.x+o.r,maxy:o.c.y+o.r};if(o.type==='ellipse'||o.type==='ellipsearc'){const q=window.__iCAD_CURVE_GEOMETRY_V05__?.bbox?.(o);if(q)return q;}if(o.type==='table')return{minx:Math.min(o.a.x,o.b.x),miny:Math.min(o.a.y,o.b.y),maxx:Math.max(o.a.x,o.b.x),maxy:Math.max(o.a.y,o.b.y)};if(o.type==='point')return{minx:o.p.x-3,miny:o.p.y-3,maxx:o.p.x+3,maxy:o.p.y+3};if(o.type==='xline')return{minx:Math.min(o.a.x,o.b.x)-1e6,miny:Math.min(o.a.y,o.b.y)-1e6,maxx:Math.max(o.a.x,o.b.x)+1e6,maxy:Math.max(o.a.y,o.b.y)+1e6};if(o.type==='spline'){const q=window.__iCAD_CURVE_GEOMETRY_V05__?.bbox?.(o);if(q)return q}if(o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){let xs=o.pts.map(p=>p.x),ys=o.pts.map(p=>p.y);return{minx:Math.min(...xs),miny:Math.min(...ys),maxx:Math.max(...xs),maxy:Math.max(...ys)}}if(o.type==='donut')return{minx:o.c.x-o.r2,miny:o.c.y-o.r2,maxx:o.c.x+o.r2,maxy:o.c.y+o.r2};if(o.type==='image'||o.type==='wipeout')return{minx:Math.min(o.a.x,o.b.x),miny:Math.min(o.a.y,o.b.y),maxx:Math.max(o.a.x,o.b.x),maxy:Math.max(o.a.y,o.b.y)};if(o.type==='block'){const def=getBlockDefinition(o.name);if(def&&def.objects&&def.objects.length){const bb=blockWorldObjects(o).map(bbox).reduce((a,b)=>({minx:Math.min(a.minx,b.minx),miny:Math.min(a.miny,b.miny),maxx:Math.max(a.maxx,b.maxx),maxy:Math.max(a.maxy,b.maxy)}));return bb}return{minx:o.p.x-(o.w||50)/2,miny:o.p.y-(o.h||35)/2,maxx:o.p.x+(o.w||50)/2,maxy:o.p.y+(o.h||35)/2};}return{minx:o.p.x,miny:o.p.y-24,maxx:o.p.x+Math.max(80,String(o.text||'').length*12),maxy:o.p.y+40}}
function pointSegDist(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy;if(!l2)return dist(p,a);let t=((p.x-a.x)*dx+(p.y-a.y)*dy)/l2;t=Math.max(0,Math.min(1,t));return dist(p,{x:a.x+t*dx,y:a.y+t*dy})}
function hit(p,tol=7/view.s){
  let imageFallback=-1;
  for(let i=objects.length-1;i>=0;i--){
    const o=objects[i];if(!isObjectVisible(o))continue;if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)&&window.__iCAD_ANNOTATION_V01__.hit(o,p,tol))return i;if(o.type==='array'&&window.__iCAD_ARRAY_V01__?.hit?.(o,p,tol))return i;if((o.type==='hatch'||o.type==='revcloud')&&window.__iCAD_HATCH_REVCLOUD_V04__?.hit?.(o,p,tol))return i;if((o.type==='dimension'||o.type==='leader'||o.type==='centermark')&&hitDimension(o,p,tol))return i;
    if(o.type==='line'){if(pointSegDist(p,o.a,o.b)<tol)return i}
    if(o.type==='pline'||o.type==='polygon'){for(let j=1;j<o.pts.length;j++){if(pointSegDist(p,o.pts[j-1],o.pts[j])<tol)return i}}
    if(o.type==='arc'){if(pointSegDist(p,o.a,o.m)<tol||pointSegDist(p,o.m,o.b)<tol)return i;let ad=arcData(o);if(ad&&Math.abs(dist(p,ad.c)-ad.r)<tol)return i}
    if(o.type==='rect'){let b=bbox(o);if(p.x>=b.minx-tol&&p.x<=b.maxx+tol&&p.y>=b.miny-tol&&p.y<=b.maxy+tol)return i}
    if(o.type==='circle'&&Math.abs(dist(p,o.c)-o.r)<tol)return i;
    if(o.type==='ellipse'||o.type==='ellipsearc'){const q=window.__iCAD_CURVE_GEOMETRY_V05__?.closestPoint?.(o,p);if(q&&q.d<tol)return i}
    if((o.type==='text'||o.type==='mtext')&&dist(p,o.p)<tol*2)return i;
    if(o.type==='point'&&dist(p,o.p)<tol*1.5)return i;
    if(o.type==='xline'){const dx=o.b.x-o.a.x,dy=o.b.y-o.a.y,L=Math.hypot(dx,dy);if(L>geometryTolerance&&Math.abs((p.x-o.a.x)*dy-(p.y-o.a.y)*dx)/L<tol)return i}
    if(o.type==='spline'){const q=window.__iCAD_CURVE_GEOMETRY_V05__?.closestPoint?.(o,p);if(q&&q.d<tol)return i}if(o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){for(let j=1;j<o.pts.length;j++){if(pointSegDist(p,o.pts[j-1],o.pts[j])<tol)return i}}
    if(o.type==='donut'&&(Math.abs(dist(p,o.c)-o.r1)<tol||Math.abs(dist(p,o.c)-o.r2)<tol))return i;
    if(o.type==='image'||o.type==='wipeout'||o.type==='block'){
      let b=bbox(o);
      if(p.x>=b.minx-tol&&p.x<=b.maxx+tol&&p.y>=b.miny-tol&&p.y<=b.maxy+tol){
        if(o.type==='image'&&o.locked){if(imageFallback<0)imageFallback=i;continue}
        return i;
      }
    }
    if(o.type==='table'){let b=bbox(o);if(p.x>=b.minx-tol&&p.x<=b.maxx+tol&&p.y>=b.miny-tol&&p.y<=b.maxy+tol)return i}
  }
  return imageFallback;
}
const snapMagnetConfig={acquirePx:12,releasePx:18,maxEntities:256,maxSegments:160,maxCandidates:640,lockBiasPx:3};
let snapMagnetState={raw:null,effective:null,locked:null,candidates:[],lastReason:'init'};
const snapPriority={END:0,MID:1,CEN:2,INT:3,PERP:4,QUAD:5,NODE:6,INS:7,GCE:8,TAN:9,EXT:10,NEA:11,APP:12,PAR:13};
function snapModeAllowed(type){const k=osnapTypeMap[type]||type;if(osnapMode==='PERSISTENT')return osnapSettingAllows(type);return osnapMode==='ALL'||osnapMode===type||osnapMode===k}
function snapCandidateId(c){return `${c.type}|${c.entity??''}|${c.entity2??''}|${c.subentityId??''}|${c.pt.x.toFixed(6)}|${c.pt.y.toFixed(6)}`}
function clearSnapMagnet(reason='clear'){snapMagnetState.raw=null;snapMagnetState.effective=null;snapMagnetState.locked=null;snapMagnetState.candidates=[];snapMagnetState.lastReason=reason}
function snapEntityNearPointer(o,p,range){const b=bbox(o);if(!b||![b.minx,b.miny,b.maxx,b.maxy].every(Number.isFinite))return true;return p.x>=b.minx-range&&p.x<=b.maxx+range&&p.y>=b.miny-range&&p.y<=b.maxy+range}

function draftingReferencePoint(){
  if(typeof session!=='undefined'&&session?.base&&Number.isFinite(session.base.x)&&Number.isFinite(session.base.y))return session.base;
  if(opBase&&Number.isFinite(opBase.x)&&Number.isFinite(opBase.y))return opBase;
  if(basePoint&&Number.isFinite(basePoint.x)&&Number.isFinite(basePoint.y))return basePoint;
  if(mirrorP1&&Number.isFinite(mirrorP1.x)&&Number.isFinite(mirrorP1.y))return mirrorP1;
  if(Array.isArray(dimPoints)&&dimPoints.length){const q=dimPoints[dimPoints.length-1];if(q&&Number.isFinite(q.x)&&Number.isFinite(q.y))return q}
  return null
}
function draftingArcPoint(ad,a){return{x:ad.c.x+Math.cos(a)*ad.r,y:ad.c.y+Math.sin(a)*ad.r}}
function draftingNormAngle(a){const t=Math.PI*2;while(a<0)a+=t;while(a>=t)a-=t;return a}
function draftingArcMidpoint(ad){let a=draftingNormAngle(ad.aa),b=draftingNormAngle(ad.ba),delta;if(ad.ccw){delta=b-a;if(delta<0)delta+=Math.PI*2}else{delta=a-b;if(delta<0)delta+=Math.PI*2;delta=-delta}return draftingArcPoint(ad,a+delta/2)}
function draftingPolygonCentroid(pts){
  const a=(pts||[]).filter(q=>q&&Number.isFinite(q.x)&&Number.isFinite(q.y));if(a.length<3)return null;let A=0,cx=0,cy=0;for(let i=0;i<a.length;i++){const p=a[i],q=a[(i+1)%a.length],z=p.x*q.y-q.x*p.y;A+=z;cx+=(p.x+q.x)*z;cy+=(p.y+q.y)*z}if(Math.abs(A)<1e-12)return null;return{x:cx/(3*A),y:cy/(3*A)}
}
function draftingTangentPoints(ref,c,r){const dx=ref.x-c.x,dy=ref.y-c.y,d=Math.hypot(dx,dy);if(!(d>r+Math.max(geometryTolerance,1e-9)))return[];const a=Math.atan2(dy,dx),b=Math.acos(r/d);return[draftingArcPoint({c,r},a+b),draftingArcPoint({c,r},a-b)]}
function draftingCurveRelationRoots(o,ref,relation='TANGENT',samples=160){
  const G=window.__iCAD_CURVE_GEOMETRY_V05__,N=Math.max(48,Math.min(320,Number(samples)||160)),eps=Math.max(geometryTolerance*10,1e-8);if(!o||!ref||typeof G?.pointAt!=='function'||typeof G?.tangentAt!=='function')return[];
  const evalAt=t=>{const q=G.pointAt(o,Math.max(0,Math.min(1,t))),u=G.tangentAt(o,Math.max(0,Math.min(1,t)));if(!q||!u)return null;const vx=ref.x-q.x,vy=ref.y-q.y,vm=Math.hypot(vx,vy),um=Math.hypot(u.x,u.y);if(!(vm>eps&&um>eps))return null;const ux=u.x/um,uy=u.y/um,vx1=vx/vm,vy1=vy/vm,value=relation==='PERP'?ux*vx1+uy*vy1:ux*vy1-uy*vx1;return{t,q,value}};
  const roots=[],push=r=>{if(!r?.q||!Number.isFinite(r.value))return;if(Math.abs(r.value)>2e-5)return;if(!roots.some(x=>draftingSamePoint(x.q,r.q,Math.max(eps*50,1e-5))))roots.push(r)};
  let prev=evalAt(0);if(prev&&Math.abs(prev.value)<=2e-5)push(prev);
  for(let i=1;i<=N;i++){const cur=evalAt(i/N);if(!cur){prev=cur;continue}if(Math.abs(cur.value)<=2e-5)push(cur);if(prev&&Number.isFinite(prev.value)&&prev.value*cur.value<0){let lo=prev.t,hi=cur.t,fl=prev.value,best=Math.abs(prev.value)<=Math.abs(cur.value)?prev:cur;for(let k=0;k<42;k++){const mid=(lo+hi)/2,m=evalAt(mid);if(!m)break;if(Math.abs(m.value)<Math.abs(best.value))best=m;if(Math.abs(m.value)<=1e-10){best=m;break}if(fl*m.value<=0)hi=mid;else{lo=mid;fl=m.value}}push(best)}prev=cur}
  return roots
}
function draftingClearTransient(reason='clear'){
  const keepOsnapModifier=reason==='otrack-off';
  if(!keepOsnapModifier&&typeof v312RestoreOsnapOverride==='function')v312RestoreOsnapOverride('drafting-'+reason);
  draftingTransient.cycleOffset=0;draftingTransient.lastCandidateSignature='';draftingTransient.extensionSources=[];draftingTransient.parallelSources=[];draftingTransient.lastResolved=null;draftingTransient.temporaryTrackingArmed=false;draftingTransient.temporaryTrackingPoint=null;if(!keepOsnapModifier)draftingTransient.fromOverride={active:false,stage:'BASE',base:null};osnapTrackPoints=[];clearSnapMagnet?.('drafting-'+reason);showTrackGuides?.(null);
  if(snapmark)snapmark.style.display='none';if(snaplabel)snaplabel.style.display='none'
}
function draftingRegisterExtensionSource(c){if(!c?.sourceGeometry||c.type!=='END')return;const sg=c.sourceGeometry,key=`${c.entity}|${c.subentityId??''}`;let row=null;if(sg.kind==='segment'&&sg.a&&sg.b)row={key,kind:'segment',a:{...sg.a},b:{...sg.b},entity:c.entity,subentityId:c.subentityId,at:Date.now()};else if(sg.kind==='arc'&&sg.object?.a&&sg.object?.m&&sg.object?.b)row={key,kind:'arc',object:{type:'arc',a:{...sg.object.a},m:{...sg.object.m},b:{...sg.object.b}},endpoint:sg.endpoint==='B'?'B':'A',entity:c.entity,subentityId:c.subentityId,at:Date.now()};if(!row)return;draftingTransient.extensionSources=draftingTransient.extensionSources.filter(x=>x.key!==key);draftingTransient.extensionSources.push(row);if(draftingTransient.extensionSources.length>8)draftingTransient.extensionSources.shift()}
function draftingRegisterParallelSource(sg){if(!sg?.a||!sg?.b)return false;const dx=sg.b.x-sg.a.x,dy=sg.b.y-sg.a.y,L=Math.hypot(dx,dy);if(!(L>Math.max(geometryTolerance,1e-9)))return false;let ux=dx/L,uy=dy/L;if(ux<0||(Math.abs(ux)<=1e-12&&uy<0)){ux=-ux;uy=-uy}const key=`${sg.entity}|${sg.subentityId??''}`,row={key,dir:{x:ux,y:uy},entity:sg.entity,subentityId:sg.subentityId,at:Date.now(),metadata:{...(sg.metadata||{})}};draftingTransient.parallelSources=draftingTransient.parallelSources.filter(x=>x.key!==key);draftingTransient.parallelSources.push(row);if(draftingTransient.parallelSources.length>8)draftingTransient.parallelSources.shift();return true}
function draftingSamePoint(a,b,tol=Math.max(geometryTolerance*10,1e-7)){return!!a&&!!b&&Math.hypot(a.x-b.x,a.y-b.y)<=tol}
function draftingEllipseArcAngleEligible(o,a){
  if(!o||o.type!=='ellipsearc')return true;const G=window.__iCAD_CURVE_GEOMETRY_V05__,iv=G?.ellipseInterval?.(o);if(!iv)return false;const TAU=Math.PI*2,n=x=>{x=Number(x)||0;return((x%TAU)+TAU)%TAU},start=n(iv.start),target=n(a),sweep=Math.max(0,Math.min(TAU,Number(iv.sweep)||0)),d=iv.ccw?n(target-start):n(start-target);return d<=sweep+Math.max(geometryTolerance*10,1e-9)
}
function snapCandidateProvider(p,rangePx=snapMagnetConfig.releasePx,context=null){
  if(!flags.OSNAP)return [];
  const screenScale=Math.max(.001,view.s),range=rangePx/screenScale,out=[],scannedEntities=[],segs=[],circles=[],arcs=[],geomEntities=[];let scanned=0;
  const ref=context?.referencePoint||draftingReferencePoint();
  const add=(pt,type,entity=-1,entity2=-1,meta={})=>{if(!pt||!Number.isFinite(pt.x)||!Number.isFinite(pt.y)||!snapModeAllowed(type)||out.length>=snapMagnetConfig.maxCandidates)return;const d=dist(p,pt);if(d>range)return;const c={pt:{x:pt.x,y:pt.y},pointWCS:{x:pt.x,y:pt.y},type,entity,entityId:typeof entity==='number'?(objects[entity]?.entityId||objects[entity]?.id||entity):entity,entity2,subentityId:meta.subentityId??null,priority:snapPriority[type]??50,distance:d,screenDistance:d*screenScale,sourceGeometry:meta.sourceGeometry||null,metadata:meta.metadata||{}};if(!out.some(x=>x.type===c.type&&x.entity===c.entity&&x.entity2===c.entity2&&draftingSamePoint(x.pt,c.pt)))out.push(c)};
  const addSeg=(a,b,entity,subentityId,metadata={})=>{if(a&&b&&segs.length<snapMagnetConfig.maxSegments)segs.push({a,b,entity,subentityId,sourceGeometry:{kind:'segment',a:{...a},b:{...b}},metadata})};
  const pushGeom=(o,entity,prefix='',metadata={})=>{if(!o||geomEntities.length>=96)return;geomEntities.push({object:o,entity,prefix,metadata})};
  const scanGeometry=(o,entity,prefix='',metadata={})=>{
    if(!o)return;
    const sid=x=>prefix?`${prefix}${x}`:x;
    const attrApi=window.__iCAD_BLOCK_ATTRIBUTE_V01__,attrMeasure=attrApi?.measureEntity?.(o);
    if(attrMeasure?.supported&&attrMeasure.point){if(o.invisible!==true)add(attrMeasure.point,'INS',entity,-1,{subentityId:sid(`ATTR:${String(o.tag||o.type||'').toUpperCase()}:INS`),metadata:{...metadata,attribute:true,attributeType:String(o.type||'').toUpperCase(),attributeTag:String(o.tag||'').toUpperCase(),attributeEntityId:o.entityId||null,attributeDefinitionId:o.definitionId||o.attributeDefinitionId||null}});pushGeom(o,entity,prefix,{...metadata,attribute:true});return}
    if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)){for(const q of window.__iCAD_ANNOTATION_V01__.snapPoints(o)||[])add(q.pt,q.type,entity,-1,{subentityId:sid(q.subentityId||q.type||''),metadata:{...metadata,annotation:true}});if(o.type==='leader'&&snapModeAllowed('MID')&&Array.isArray(o.pts))for(let j=1;j<o.pts.length;j++){const a=o.pts[j-1],b=o.pts[j],sg={kind:'segment',a,b};add({x:(a.x+b.x)/2,y:(a.y+b.y)/2},'MID',entity,-1,{subentityId:sid(`LEADER:S${j-1}`),sourceGeometry:sg,metadata:{...metadata,annotation:true}})}pushGeom(o,entity,prefix,metadata);return}
    if(o.type==='line'){
      const sg={kind:'segment',a:o.a,b:o.b};add(o.a,'END',entity,-1,{subentityId:sid('A'),sourceGeometry:sg,metadata});add(o.b,'END',entity,-1,{subentityId:sid('B'),sourceGeometry:sg,metadata});add({x:(o.a.x+o.b.x)/2,y:(o.a.y+o.b.y)/2},'MID',entity,-1,{subentityId:sid('SEG0'),sourceGeometry:sg,metadata});addSeg(o.a,o.b,entity,sid('SEG0'),metadata);pushGeom(o,entity,prefix,metadata);return
    }
    if(o.type==='pline'||o.type==='polygon'){
      const pts=o.pts||[];for(let j=0;j<pts.length;j++)add(pts[j],'END',entity,-1,{subentityId:sid(`V${j}`),metadata});for(let j=1;j<pts.length;j++){const sg={kind:'segment',a:pts[j-1],b:pts[j]};add({x:(pts[j-1].x+pts[j].x)/2,y:(pts[j-1].y+pts[j].y)/2},'MID',entity,-1,{subentityId:sid(`S${j-1}`),sourceGeometry:sg,metadata});addSeg(pts[j-1],pts[j],entity,sid(`S${j-1}`),metadata)}
      const closed=o.type==='polygon'||o.closed===true||(pts.length>2&&draftingSamePoint(pts[0],pts[pts.length-1]));if(closed&&pts.length>2&&!draftingSamePoint(pts[0],pts[pts.length-1])){const sg={kind:'segment',a:pts[pts.length-1],b:pts[0]};add({x:(sg.a.x+sg.b.x)/2,y:(sg.a.y+sg.b.y)/2},'MID',entity,-1,{subentityId:sid('SCLOSE'),sourceGeometry:sg,metadata});addSeg(sg.a,sg.b,entity,sid('SCLOSE'),metadata)}
      if(snapModeAllowed('GCE')&&closed){const c=draftingPolygonCentroid(pts);if(c)add(c,'GCE',entity,-1,{subentityId:sid('GCE'),metadata})}pushGeom(o,entity,prefix,metadata);return
    }
    if(o.type==='arc'){
      const ad=arcData(o);if(ad){const arcSource={type:'arc',a:{...o.a},m:{...o.m},b:{...o.b}};add(o.a,'END',entity,-1,{subentityId:sid('A'),sourceGeometry:{kind:'arc',object:arcSource,endpoint:'A'},metadata});add(o.b,'END',entity,-1,{subentityId:sid('B'),sourceGeometry:{kind:'arc',object:arcSource,endpoint:'B'},metadata});add(draftingArcMidpoint(ad),'MID',entity,-1,{subentityId:sid('MID'),metadata});add(ad.c,'CEN',entity,-1,{subentityId:sid('CEN'),metadata});for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){const q=draftingArcPoint(ad,a);if(angleOnArc(q,ad))add(q,'QUAD',entity,-1,{subentityId:sid(`Q${a}`),metadata})}arcs.push({...ad,entity,object:o,subentityId:sid('ARC'),metadata})}else{addSeg(o.a,o.m,entity,sid('A-M'),metadata);addSeg(o.m,o.b,entity,sid('M-B'),metadata)}pushGeom(o,entity,prefix,metadata);return
    }
    if(o.type==='rect'||o.type==='table'||o.type==='image'){
      const pts=[o.a,{x:o.b.x,y:o.a.y},o.b,{x:o.a.x,y:o.b.y}];for(let j=0;j<4;j++){const q=pts[j],r=pts[(j+1)%4],sg={kind:'segment',a:q,b:r};add(q,'END',entity,-1,{subentityId:sid(`V${j}`),sourceGeometry:sg,metadata});add({x:(q.x+r.x)/2,y:(q.y+r.y)/2},'MID',entity,-1,{subentityId:sid(`S${j}`),sourceGeometry:sg,metadata});if(o.type!=='image')addSeg(q,r,entity,sid(`S${j}`),metadata)}
      if(snapModeAllowed('GCE')&&o.type==='rect')add({x:(o.a.x+o.b.x)/2,y:(o.a.y+o.b.y)/2},'GCE',entity,-1,{subentityId:sid('GCE'),metadata});if(o.type!=='image')pushGeom(o,entity,prefix,metadata);return
    }
    if(o.type==='circle'){
      add(o.c,'CEN',entity,-1,{subentityId:sid('CEN'),metadata});for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5])add({x:o.c.x+Math.cos(a)*o.r,y:o.c.y+Math.sin(a)*o.r},'QUAD',entity,-1,{subentityId:sid(`Q${a}`),metadata});circles.push({c:o.c,r:o.r,entity,object:o,subentityId:sid('CIRCLE'),metadata});pushGeom(o,entity,prefix,metadata);return
    }
    if(o.type==='ellipse'||o.type==='ellipsearc'){
      const G=window.__iCAD_CURVE_GEOMETRY_V05__;add(o.c,'CEN',entity,-1,{subentityId:sid('CEN'),metadata});for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){const q=G?.ellipsePoint?.(o,a);if(o.type!=='ellipsearc'||draftingEllipseArcAngleEligible(o,a))add(q,'QUAD',entity,-1,{subentityId:sid(`Q${a}`),metadata})}if(o.type==='ellipsearc'){add(G?.ellipsePoint?.(o,o.start),'END',entity,-1,{subentityId:sid('A'),metadata});add(G?.ellipsePoint?.(o,o.end),'END',entity,-1,{subentityId:sid('B'),metadata});add(G?.pointAt?.(o,.5),'MID',entity,-1,{subentityId:sid('MID'),metadata})}pushGeom(o,entity,prefix,metadata);return
    }
    if(o.type==='spline'){
      const G=window.__iCAD_CURVE_GEOMETRY_V05__;add(G?.pointAt?.(o,0),'END',entity,-1,{subentityId:sid('A'),metadata});add(G?.pointAt?.(o,1),'END',entity,-1,{subentityId:sid('B'),metadata});const gl=Number(G?.length?.(o)),gm=Number.isFinite(gl)&&gl>0&&typeof G?.pointAtLength==='function'?G.pointAtLength(o,gl/2):G?.pointAt?.(o,.5);add(gm,'MID',entity,-1,{subentityId:sid('MID'),metadata:{...metadata,sharedCurveGeometry:true}});if(o.closed&&snapModeAllowed('GCE')){const c=draftingPolygonCentroid(G?.sample?.(o,48)||[]);if(c)add(c,'GCE',entity,-1,{subentityId:sid('GCE'),metadata})}pushGeom(o,entity,prefix,metadata);return
    }
    if(o.type==='dimension'){const dimNodes=[];const collect=(q,key)=>{if(q&&Number.isFinite(q.x)&&Number.isFinite(q.y))dimNodes.push({q,key})};for(const k of ['a','b','p','c','v','m','textPosition'])collect(o[k],k);if(o.definition)for(const k of ['p1','p2','location','vertex','feature','leaderEnd','datum','startPoint','endPoint','midPoint','center'])collect(o.definition[k],`definition.${k}`);for(const n of dimNodes)add(n.q,'NODE',entity,-1,{subentityId:sid(`DIM:${n.key}`),metadata:{...metadata,dimension:true}});pushGeom(o,entity,prefix,metadata);return}
    if(o.type==='point'){add(o.p,'NODE',entity,-1,{subentityId:sid('NODE'),metadata});pushGeom(o,entity,prefix,metadata);return}
    if(o.type==='text'||o.type==='mtext'){add(o.p,'INS',entity,-1,{subentityId:sid('INS'),metadata});pushGeom(o,entity,prefix,metadata);return}
    pushGeom(o,entity,prefix,metadata)
  };
  for(let entity=0;entity<objects.length&&scanned<snapMagnetConfig.maxEntities;entity++){
    const o=objects[entity];if(!o||!isObjectVisible(o)||!snapEntityNearPointer(o,p,range))continue;scanned++;scannedEntities.push(entity);
    if(o.type==='block'){
      add(o.p,'INS',entity,-1,{subentityId:'INS',metadata:{blockReference:true,blockName:o.name,definitionId:o.definitionId||null}});
      const attrApi=window.__iCAD_BLOCK_ATTRIBUTE_V01__,def=typeof getBlockDefinition==='function'?getBlockDefinition(o.name):null;
      if(attrApi?.worldAttribute&&Array.isArray(def?.attributes)){for(const a of def.attributes){const tag=String(a?.tag||'').toUpperCase();if(!tag)continue;let ref=null,item=a;if(!a?.constant){ref=(o.attributeRefs||[]).find(r=>r?.definitionId===a?.id||String(r?.tag||'').toUpperCase()===tag)||null;if(!ref)continue;item=ref}let aw=null;try{aw=attrApi.worldAttribute(o,item)}catch(_){aw=null}if(!aw?.p||aw.invisible)continue;add(aw.p,'INS',entity,-1,{subentityId:`ATTR:${tag}:INS`,metadata:{blockReference:true,blockName:o.name,definitionId:o.definitionId||null,attribute:true,attributeType:a?.constant?'ATTRIB_CONSTANT':'ATTRIB',attributeTag:tag,attributeEntityId:ref?.entityId||null,attributeDefinitionId:a?.id||ref?.definitionId||null}})}}
      let leaves=[];try{leaves=typeof blockWorldObjects==='function'?(blockWorldObjects(o)||[]):[]}catch(_){leaves=[]}
      for(let bi=0;bi<leaves.length&&bi<256;bi++){const child=leaves[bi];if(!child||!snapEntityNearPointer(child,p,range))continue;scanGeometry(child,entity,`B${bi}:`,{blockReference:true,blockName:o.name,definitionId:o.definitionId||null,childIndex:bi,childEntityId:child.entityId||null})}
      continue
    }
    scanGeometry(o,entity)
  }
  if(snapModeAllowed('INT')||snapModeAllowed('APP')){
    const geoms=geomEntities.slice(0,72);for(let a=0;a<geoms.length;a++)for(let b=a+1;b<geoms.length;b++){if(out.length>=snapMagnetConfig.maxCandidates)break;const A=geoms[a],B=geoms[b],r=typeof v240EntityIntersections==='function'?v240EntityIntersections(A.object,B.object):(typeof v230EntityIntersections==='function'?v230EntityIntersections(A.object,B.object):{points:[],supported:false});if(!r?.supported)continue;for(const q of r.points||[]){const meta={sharedIntersection:true,approximate:!!r.approximate,sourceA:A.metadata,sourceB:B.metadata};if(snapModeAllowed('INT'))add(q,'INT',A.entity,B.entity,{subentityId:`${A.prefix||''}×${B.prefix||''}`,metadata:meta});if(snapModeAllowed('APP'))add(q,'APP',A.entity,B.entity,{subentityId:`${A.prefix||''}×${B.prefix||''}`,metadata:{...meta,planarApparent:true}})}}
  }
  if(snapModeAllowed('EXT')){
    const now=Date.now(),G=window.__iCAD_CURVE_GEOMETRY_V05__;draftingTransient.extensionSources=draftingTransient.extensionSources.filter(x=>now-x.at<18000);for(const sg of draftingTransient.extensionSources){if(sg.kind==='arc'&&sg.object&&typeof G?.curveParameterCandidates==='function'&&typeof G?.pointAtExtended==='function'){const vals=(G.curveParameterCandidates(sg.object,p)||[]).filter(Number.isFinite),tol=Math.max(geometryTolerance*10,1e-7),eligible=sg.endpoint==='A'?vals.filter(t=>t<-tol):vals.filter(t=>t>1+tol);if(eligible.length){const t=sg.endpoint==='A'?Math.max(...eligible):Math.min(...eligible),q=G.pointAtExtended(sg.object,t);add(q,'EXT',sg.entity,-1,{subentityId:sg.subentityId,sourceGeometry:{kind:'arc',object:sg.object,endpoint:sg.endpoint},metadata:{acquired:true,sharedCurveGeometry:true,extensionEndpoint:sg.endpoint}})}continue}if(sg.kind!=='segment'||!sg.a||!sg.b)continue;const dx=sg.b.x-sg.a.x,dy=sg.b.y-sg.a.y,l2=dx*dx+dy*dy;if(l2<=1e-18)continue;const t=((p.x-sg.a.x)*dx+(p.y-sg.a.y)*dy)/l2;if(t<0||t>1)add({x:sg.a.x+t*dx,y:sg.a.y+t*dy},'EXT',sg.entity,-1,{subentityId:sg.subentityId,sourceGeometry:{kind:'segment',a:sg.a,b:sg.b},metadata:{acquired:true}})}
  }
  if(ref&&snapModeAllowed('PERP')){
    for(const sg of segs){const dx=sg.b.x-sg.a.x,dy=sg.b.y-sg.a.y,l2=dx*dx+dy*dy;if(l2<=1e-18)continue;const t=((ref.x-sg.a.x)*dx+(ref.y-sg.a.y)*dy)/l2;if(t>=-geometryTolerance&&t<=1+geometryTolerance)add({x:sg.a.x+t*dx,y:sg.a.y+t*dy},'PERP',sg.entity,-1,{subentityId:sg.subentityId,sourceGeometry:sg.sourceGeometry,metadata:{...sg.metadata,referencePoint:{...ref}}})}
    for(const c of circles){const vx=ref.x-c.c.x,vy=ref.y-c.c.y,ll=Math.hypot(vx,vy);if(ll>1e-12){for(const sign of [1,-1])add({x:c.c.x+sign*vx/ll*c.r,y:c.c.y+sign*vy/ll*c.r},'PERP',c.entity,-1,{subentityId:c.subentityId,metadata:{...c.metadata,referencePoint:{...ref}}})}}
    for(const ad of arcs){const vx=ref.x-ad.c.x,vy=ref.y-ad.c.y,ll=Math.hypot(vx,vy);if(ll>1e-12)for(const sign of [1,-1]){const q={x:ad.c.x+sign*vx/ll*ad.r,y:ad.c.y+sign*vy/ll*ad.r};if(angleOnArc(q,ad))add(q,'PERP',ad.entity,-1,{subentityId:ad.subentityId,metadata:{...ad.metadata,referencePoint:{...ref}}})}}
    for(const ge of geomEntities){const o=ge.object;if(!o||!['ellipse','ellipsearc','spline'].includes(o.type))continue;for(const r of draftingCurveRelationRoots(o,ref,'PERP'))add(r.q,'PERP',ge.entity,-1,{subentityId:`${ge.prefix||''}PERP`,metadata:{...ge.metadata,referencePoint:{...ref},sharedCurveGeometry:true,boundedRelationRoot:true}})}
  }
  if(ref&&snapModeAllowed('TAN')){
    for(const c of circles)for(const q of draftingTangentPoints(ref,c.c,c.r))add(q,'TAN',c.entity,-1,{subentityId:c.subentityId,metadata:{...c.metadata,referencePoint:{...ref},analytic:true}});
    for(const ad of arcs)for(const q of draftingTangentPoints(ref,ad.c,ad.r))if(angleOnArc(q,ad))add(q,'TAN',ad.entity,-1,{subentityId:ad.subentityId,metadata:{...ad.metadata,referencePoint:{...ref},analytic:true}});
    for(const ge of geomEntities){const o=ge.object;if(!o||!['ellipse','ellipsearc','spline'].includes(o.type))continue;for(const r of draftingCurveRelationRoots(o,ref,'TANGENT'))add(r.q,'TAN',ge.entity,-1,{subentityId:`${ge.prefix||''}TAN`,metadata:{...ge.metadata,referencePoint:{...ref},sharedCurveGeometry:true,boundedRelationRoot:true}})}
  }
  if(ref&&snapModeAllowed('PAR')&&!flags.ORTHO){
    const now=Date.now(),tol=Math.max(geometryTolerance*10,1e-9);draftingTransient.parallelSources=draftingTransient.parallelSources.filter(x=>now-x.at<18000);for(const sg of segs){const dx=sg.b.x-sg.a.x,dy=sg.b.y-sg.a.y,l2=dx*dx+dy*dy;if(!(l2>tol*tol))continue;const t=Math.max(0,Math.min(1,((p.x-sg.a.x)*dx+(p.y-sg.a.y)*dy)/l2)),q={x:sg.a.x+t*dx,y:sg.a.y+t*dy};if(dist(p,q)<=range)draftingRegisterParallelSource(sg)}for(const ps of draftingTransient.parallelSources){const vx=p.x-ref.x,vy=p.y-ref.y,t=vx*ps.dir.x+vy*ps.dir.y,q={x:ref.x+ps.dir.x*t,y:ref.y+ps.dir.y*t};add(q,'PAR',ps.entity,-1,{subentityId:ps.subentityId,metadata:{...ps.metadata,acquired:true,parallelDirection:{...ps.dir},parallelOrigin:{...ref},sharedTrackingAuthority:true}})}
  }
  if(snapModeAllowed('NEA')){
    const G=window.__iCAD_CURVE_GEOMETRY_V05__;for(const ge of geomEntities){const o=ge.object;if(!o)continue;let q=null;if(typeof G?.closestPoint==='function')q=G.closestPoint(o,p);if(q?.q)add(q.q,'NEA',ge.entity,-1,{subentityId:`${ge.prefix||''}NEA`,metadata:{...ge.metadata,sharedCurveGeometry:true}});else if(o.type==='point')add(o.p,'NEA',ge.entity,-1,{subentityId:`${ge.prefix||''}NEA`,metadata:ge.metadata})}
  }
  return out
}
function snapCandidateContextPenalty(c){if(['MOVE','COPY','ROTATE','SCALE'].includes(mode)&&opBase&&c.type==='NEA')return 2;if(['LINE','PLINE','POLYGON'].includes(mode)&&['END','INT','MID'].includes(c.type))return -1;return 0}
function snapCandidateTier(c){if(['END','MID','CEN','INT','QUAD','NODE','INS','GCE'].includes(c.type))return 0;if(['PERP','TAN'].includes(c.type))return 1;return 2}
function rankSnapCandidates(candidates){return candidates.slice().sort((a,b)=>{const at=snapCandidateTier(a),bt=snapCandidateTier(b);if(at!==bt)return at-bt;const ad=a.screenDistance,bd=b.screenDistance;if(Math.abs(ad-bd)>.25)return ad-bd;const ap=(snapPriority[a.type]??50)+snapCandidateContextPenalty(a),bp=(snapPriority[b.type]??50)+snapCandidateContextPenalty(b);if(ap!==bp)return ap-bp;return snapCandidateId(a).localeCompare(snapCandidateId(b))})}
function resolveSnapMagnet(p,context=null){
  snapMagnetConfig.acquirePx=Math.max(1,Math.min(50,Number(draftingAppSettings.aperturePx)||12));snapMagnetConfig.releasePx=Math.max(snapMagnetConfig.acquirePx+4,Math.round(snapMagnetConfig.acquirePx*1.5));
  snapMagnetState.raw={x:p.x,y:p.y};if(!flags.OSNAP){clearSnapMagnet('osnap-off');return null}
  const candidates=snapCandidateProvider(p,snapMagnetConfig.releasePx,context),ranked=rankSnapCandidates(candidates),sig=ranked.map(snapCandidateId).join(';');snapMagnetState.candidates=candidates;
  if(sig!==draftingTransient.lastCandidateSignature){draftingTransient.lastCandidateSignature=sig;draftingTransient.cycleOffset=0}
  const locked=snapMagnetState.locked;if(locked&&draftingTransient.cycleOffset===0){const same=candidates.find(c=>snapCandidateId(c)===locked.id);if(same&&same.screenDistance<=snapMagnetConfig.releasePx){snapMagnetState.effective=cloneObj(same.pt);snapMagnetState.locked={...same,id:locked.id};snapMagnetState.lastReason='hysteresis-hold';draftingTransient.lastResolved=snapMagnetState.locked;return snapMagnetState.locked}snapMagnetState.locked=null}
  const eligible=ranked.filter(c=>c.screenDistance<=snapMagnetConfig.acquirePx);if(!eligible.length){snapMagnetState.effective={x:p.x,y:p.y};snapMagnetState.lastReason='no-candidate';draftingTransient.lastResolved=null;return null}
  const idx=((draftingTransient.cycleOffset%eligible.length)+eligible.length)%eligible.length,best={...eligible[idx]};best.id=snapCandidateId(best);snapMagnetState.locked=best;snapMagnetState.effective=cloneObj(best.pt);snapMagnetState.lastReason=idx?'cycled':'acquired';draftingTransient.lastResolved=best;return best
}
function osnap(p){return resolveSnapMagnet(p)}
function cursor(e){const r=wrap.getBoundingClientRect();mouse.x=e.clientX-r.left;mouse.y=e.clientY-r.top;let p=wrd(mouse.x,mouse.y),g=snapGrid(p),s=osnap(p),track=null,polar=null;if(s){g=s.pt;rememberOsnapTrack(s)}else{track=applyObjectTrack(g);if(track){g=track.pt}else{polar=applyPolarTrack(g);if(polar)g=polar.pt}}if(s||track||polar){let info=s||track||polar,sp=scr(g);snapmark.style.left=sp.x+'px';snapmark.style.top=sp.y+'px';snapmark.className='snapmark '+(info.type==='CEN'?'center':'');snapmark.style.display='block';snaplabel.textContent=info.type;snaplabel.style.left=sp.x+'px';snaplabel.style.top=sp.y+'px';snaplabel.style.display='block';showTrackGuides(track||(s?.type==='PAR'&&s.metadata?.parallelDirection?{axis:'parallel',origin:s.metadata.parallelOrigin||s.pt,direction:s.metadata.parallelDirection}:null))}else{snapmark.style.display=snaplabel.style.display='none';showTrackGuides(null)}mouse.w=g;coord.textContent=`${spaceLabel()} ${g.x.toFixed(1)}, ${g.y.toFixed(1)} | ${Math.round(view.s*100)}%`;cx.style.left=(mouse.x-52)+'px';cx.style.top=mouse.y+'px';cy.style.left=mouse.x+'px';cy.style.top=(mouse.y-52)+'px';pick.style.left=mouse.x+'px';pick.style.top=mouse.y+'px';cx.style.display=cy.style.display='block';pick.style.display=((!drawModes.has(mode)||mode==='MTEXT')&&!selectFirst&&mode!=='PAN')?'block':'none';if(mode==='MTEXT'){pick.classList.add('mtext-active');wrap.classList.add('icad-mtext-command-active')}else{pick.classList.remove('mtext-active');wrap.classList.remove('icad-mtext-command-active')}return g}
function updateSelectPreview(p){
  if(!selectFirst)return;
  const dx=mouse.x-selectFirst.sx;
  selbox.style.display='block';
  selbox.classList.toggle('cross',dx<0);
  selbox.style.left=Math.min(selectFirst.sx,mouse.x)+'px';
  selbox.style.top=Math.min(selectFirst.sy,mouse.y)+'px';
  selbox.style.width=Math.abs(dx)+'px';
  selbox.style.height=Math.abs(mouse.y-selectFirst.sy)+'px';
  log(dx<0?'Crossing preview':'Window preview');
}
let cadDrawFramePending=false;
function requestCadDrawFrame(){
 if(cadDrawFramePending)return;
 cadDrawFramePending=true;
 const raf=window.requestAnimationFrame||((fn)=>setTimeout(fn,16));
 raf(()=>{cadDrawFramePending=false;draw()});
}
function finishSelectionBox(p,e={shiftKey:false}){
  if(!selectFirst)return;
  const dx=mouse.x-selectFirst.sx, dy=mouse.y-selectFirst.sy;
  if(Math.hypot(dx,dy)<3){selectFirst=null;selbox.style.display='none';draw();return;}
  const a=selectFirst.sw,b=p,r={minx:Math.min(a.x,b.x),miny:Math.min(a.y,b.y),maxx:Math.max(a.x,b.x),maxy:Math.max(a.y,b.y)},cross=dx<0;
  if(mode==='ZOOMW'){zoomToRect(r);selectFirst=null;selbox.style.display='none';setMode('SELECT');return;}
  if(!e.shiftKey)selected.clear();
  const arr=activeEditObjects();arr.forEach((o,i)=>{if(!o||!isObjectVisible(o))return;let bb=bbox(o);let ok=cross?!(bb.maxx<r.minx||bb.minx>r.maxx||bb.maxy<r.miny||bb.miny>r.maxy):(bb.minx>=r.minx&&bb.maxx<=r.maxx&&bb.miny>=r.miny&&bb.maxy<=r.maxy);if(ok)selected.add(i)});
  log(`${cross?'Crossing':'Window'} selected ${selected.size}`);
  selectFirst=null;selbox.style.display='none';draw();
}

wrap.addEventListener('mousemove',e=>{let p=cursor(e);if(pan){if(viewportEdit){if(currentViewport().locked){pan=null;log('VPLOCK: viewport locked; unlock to pan/zoom');return}view.x=pan.vx+(mouse.x-pan.x)/Math.max(.001,layoutView.s);view.y=pan.vy+(mouse.y-pan.y)/Math.max(.001,layoutView.s)}else{view.x=pan.vx+(mouse.x-pan.x);view.y=pan.vy+(mouse.y-pan.y)}requestCadDrawFrame();return}if(viewportGripDrag){updateViewportGripDrag();requestCadDrawFrame();return}if(layoutGripDrag){updateLayoutGripDrag(mouse.w);requestCadDrawFrame();return}if(modelGripDrag){modelGripHover=null;updateModelGripDrag(mouse.w);requestCadDrawFrame();return}const __gripHoverNow=(mode==='SELECT'&&!(currentSpace==='LAYOUT'&&!viewportEdit))?hitModelGrip(mouse.w):null;const __gripHoverChanged=(modelGripHover?.index!==__gripHoverNow?.index)||(modelGripHover?.grip?.kind!==__gripHoverNow?.grip?.kind)||(modelGripHover?.grip?.key!==__gripHoverNow?.grip?.key)||(modelGripHover?.grip?.index!==__gripHoverNow?.grip?.index)||(modelGripHover?.grip?.segment!==__gripHoverNow?.grip?.segment);if(__gripHoverChanged){modelGripHover=__gripHoverNow?{index:__gripHoverNow.index,grip:cloneObj(__gripHoverNow.grip)}:null;requestCadDrawFrame()}let h=(typeof v312PointInputPhase==='function'&&v312PointInputPhase())?-1:((currentSpace==='LAYOUT'&&!viewportEdit)?hitLayoutObject(mouse.w):hit(mouse.w));if(h!==hoverIndex){hoverIndex=h;requestCadDrawFrame()}if(selectFirst){updateSelectPreview(p);return}if((mode==='MOVE'||mode==='COPY'||mode==='STRETCH')&&opBase&&selected.size){let dx=p.x-opBase.x,dy=p.y-opBase.y;{const arr=activeEditObjects();ghost=[...selected].map(i=>{let o=cloneObj(arr[i]);moveObj(o,dx,dy);return o});requestCadDrawFrame();return}}if(false&&mode==='ARRAY'&&opBase&&selected.size){return}if(false&&mode==='ARRAYPOLAR'&&opBase&&selected.size){return}if(mode==='ALIGN'&&opBase&&selected.size){let dx=p.x-opBase.x,dy=p.y-opBase.y;const arr=activeEditObjects();ghost=[...selected].filter(i=>arr[i]).map(i=>{let o=cloneObj(arr[i]);moveObj(o,dx,dy);return o});requestCadDrawFrame();return}if(mode==='ROTATE'&&opBase&&selected.size){let ang=Math.atan2(p.y-opBase.y,p.x-opBase.x);const arr=activeEditObjects();ghost=[...selected].filter(i=>arr[i]).map(i=>rotateObj(cloneObj(arr[i]),opBase,ang));requestCadDrawFrame();return}if(mode==='MIRROR'&&mirrorP1&&selected.size){ghost=[...selected].map(i=>mirrorObj(cloneObj(objects[i]),mirrorP1,p));requestCadDrawFrame();return}if(mode==='SCALE'&&opBase&&selected.size){let f=Math.max(.05,dist(opBase,p)/(grid*3));const arr=activeEditObjects();ghost=[...selected].filter(i=>arr[i]).map(i=>scaleObj(cloneObj(arr[i]),opBase,f));requestCadDrawFrame();log('SCALE factor '+f.toFixed(2));return}if(mode==='OFFSET'&&offsetTarget!==null){ghost=offsetObj(objects[offsetTarget],p);requestCadDrawFrame();return}if(isDimensionMode(mode)&&dimPoints&&dimPoints.length){updateDimensionPreview(p);return}if(basePoint){let q=p;if(flags.ORTHO){if(typeof navOrthoPoint==='function')q=navOrthoPoint(basePoint,q);else if(Math.abs(q.x-basePoint.x)>Math.abs(q.y-basePoint.y))q.y=basePoint.y;else q.x=basePoint.x}if(mode==='MEASURE')temp={type:'line',a:basePoint,b:q,color:'#ffd660',lw:1};if(mode==='LINE')temp={type:'line',a:basePoint,b:q,color:state.color,lw:state.lw};if(mode==='XLINE')temp={type:'xline',a:basePoint,b:q,color:state.color,lw:state.lw};if(mode==='PLINE')temp={type:'pline',pts:[...(polyPoints||[basePoint]),q],color:state.color,lw:state.lw};if(mode==='SPLINE'||mode==='REVISION'||mode==='SKETCH')temp={type:mode.toLowerCase(),pts:[...(polyPoints||[basePoint]),q],color:state.color,lw:state.lw};if(mode==='RECT')temp={type:'rect',a:basePoint,b:q,color:state.color,lw:state.lw};if(mode==='MTEXT')temp={type:'rect',a:basePoint,b:q,color:'#dce6ef',lw:1};if(mode==='IMAGE'||mode==='WIPEOUT')temp={type:mode.toLowerCase(),a:basePoint,b:q,color:state.color,lw:state.lw};if(mode==='IMAGEATTACH')temp={type:'image',a:basePoint,b:q,src:bitmapPendingData,name:bitmapPendingName||'bitmap reference',opacity:bitmapDefaultOpacity,locked:true,color:state.color,lw:1,externalRef:true,fit:bitmapFitMode,naturalW:bitmapPendingNatural.w||0,naturalH:bitmapPendingNatural.h||0};if(mode==='CIRCLE')temp={type:'circle',c:basePoint,r:dist(basePoint,q),color:state.color,lw:state.lw};if(mode==='DONUT')temp={type:'donut',c:basePoint,r1:Math.max(2,dist(basePoint,q)*.45),r2:Math.max(4,dist(basePoint,q)),color:state.color,lw:state.lw};if(mode==='ELLIPSE')temp={type:'ellipse',c:basePoint,rx:q.x-basePoint.x,ry:q.y-basePoint.y,color:state.color,lw:state.lw};if(mode==='ELLIPSEARC')temp={type:'ellipsearc',c:basePoint,rx:q.x-basePoint.x,ry:q.y-basePoint.y,start:0,end:Math.PI*1.5,color:state.color,lw:state.lw};if(mode==='ARC'&&arcPoints&&arcPoints.length===1)temp={type:'line',a:arcPoints[0],b:q,color:state.color,lw:state.lw};if(mode==='ARC'&&arcPoints&&arcPoints.length===2)temp={type:'arc',a:arcPoints[0],m:arcPoints[1],b:q,color:state.color,lw:state.lw};if(mode==='POLYGON')temp=polygonPreviewObject(q);requestCadDrawFrame()}});
wrap.addEventListener('mouseleave',()=>{cx.style.display=cy.style.display=pick.style.display=snapmark.style.display=snaplabel.style.display='none';if(trackx)trackx.style.display='none';if(tracky)tracky.style.display='none'});
wrap.addEventListener('mousedown',e=>{cursor(e);if(e.button===0&&draftingTransient.temporaryTrackingArmed){acceptTemporaryTrackingPoint(mouse.w);e.preventDefault();e.stopImmediatePropagation();return}const consumeTT=e.button===0&&!!draftingTransient.temporaryTrackingPoint&&temporaryTrackingCanArm();if(consumeTT)setTimeout(()=>clearTemporaryTrackingPoint('point-accepted'),0);if(!['SELECT','PAN','ZOOMW','MEASURE','ZOOMCENTER','UCSORIGIN','UCSOBJECT'].includes(mode)){historyPrepare(mode);setTimeout(historyCommit,0)}if(e.button===1){e.preventDefault();e.stopPropagation();let now=Date.now();if(now-lastMiddleClick<420){pan=null;zoomExtents();lastMiddleClick=0;return}lastMiddleClick=now;navPushView?.('PAN');pan={x:mouse.x,y:mouse.y,vx:view.x,vy:view.y};log('PAN: middle button drag / double click = Zoom Extents');return}if(e.buttons===4||e.altKey||mode==='PAN'){e.preventDefault();navPushView?.('PAN');pan={x:mouse.x,y:mouse.y,vx:view.x,vy:view.y};return}let p=mouse.w;if(currentSpace==='LAYOUT'&&!viewportEdit&&mode==='SELECT'){
  if(viewportGripDrag&&viewportGripHot){e.preventDefault();commitViewportGripEdit();return}
  const vg=hitViewportGrip(mouse.x,mouse.y);if(vg){e.preventDefault();historyPrepare('Viewport Grip Edit');startViewportGripDrag(vg);return}
  const lg=hitLayoutGrip(p);if(lg){startLayoutGripDrag(lg,p);return}
}if(mode==='SELECT'&&!(currentSpace==='LAYOUT'&&!viewportEdit)){const mg=hitModelGrip(p);if(mg){startModelGripDrag(mg,p);return}if(typeof v313ClearHot==='function'&&v313State?.hotGrips?.length){v313ClearHot();draw()}}if(currentSpace==='LAYOUT'&&!viewportEdit&&handleLayoutMouseDown(e,p))return;if(typeof navAcceptPoint==='function'&&navAcceptPoint(p)){return}if(mode==='SELECT'||mode==='ZOOMW'){if(selectFirst){finishSelectionBox(p,e);return}let i=(mode==='SELECT'&&!(currentSpace==='LAYOUT'&&!viewportEdit))?cyclePick(p):-1;if(i>-1){rememberSelection();if(!e.shiftKey)selected.clear();addSelectionWithGroup(i);draw();if(typeof u1RefreshTop==='function')u1RefreshTop(true);log(`Pick selected ${selected.size}${selectionCycle.indices.length>1?' / cycle '+(selectionCycle.cursor+1)+' of '+selectionCycle.indices.length:''}`);return}selectFirst={sx:mouse.x,sy:mouse.y,sw:p};log((mode==='ZOOMW'?'ZOOM WINDOW':'SELECT')+': specify opposite corner / Esc cancel');return}if(mode==='MEASURE'){measureAtPoint(p);return}
if(mode==='AREA'){areaAtPoint(p);return}
if(isDimensionMode(mode)){dimensionAtPoint(p);return}
if(mode==='IMAGEATTACH'){placeBitmapAtPoint(p);return}
if(mode==='POLYGON'){const s=polygonCommandState;if(s.stage==='CENTER'){s.center=cloneObj(p);basePoint=cloneObj(p);s.stage='MODE';temp=null;draw();log('POLYGON: choose Inscribed [I] or Circumscribed [C]');v31UpdateDyn?.();return}if(s.stage==='RADIUS'){const candidate=polygonPreviewObject(p);if(!candidate){temp=null;draw();log('POLYGON: radius must be greater than 0');return}historyPrepare('POLYGON');temp=candidate;objects.push(applyDefaults(temp));lastCreatedIndex=objects.length-1;s.orientation=temp.orientation;s.radius=temp.radius;temp=null;historyCommit();draw();v31EndCommand(`POLYGON ${s.sideCount} ${s.mode} complete`);return}log(s.stage==='SIDES'?'POLYGON: enter number of sides (3 or greater)':'POLYGON: choose Inscribed [I] or Circumscribed [C]');return}if(mode==='LINE'||mode==='XLINE'||mode==='RECT'||mode==='CIRCLE'||mode==='DONUT'||mode==='ELLIPSE'||mode==='ELLIPSEARC'||mode==='IMAGE'||mode==='WIPEOUT'){if(!basePoint){basePoint=p;log(mode+': specify next point')}else{if(temp)objects.push(applyDefaults(temp));lastCreatedIndex=objects.length-1;if(mode==='LINE')basePoint=temp.b;else basePoint=null;temp=null;draw();log(mode+(mode==='LINE'?': specify next point / Enter end':' done'))}return}if(mode==='ARC'){if(!arcPoints){arcPoints=[p];basePoint=p;temp=null;log('ARC: specify second point')}else if(arcPoints.length===1){arcPoints.push(p);basePoint=p;temp=null;log('ARC: specify end point')}else{objects.push({type:'arc',a:arcPoints[0],m:arcPoints[1],b:p,color:state.color,lw:state.lw});lastCreatedIndex=objects.length-1;arcPoints=null;basePoint=null;temp=null;draw();log('ARC done')}return}if(mode==='PLINE'||mode==='SPLINE'||mode==='REVISION'||mode==='SKETCH'){if(!polyPoints){polyPoints=[p];basePoint=p;temp=null;log(mode+': specify next point')}else{polyPoints.push(p);basePoint=p;temp={type:mode.toLowerCase(),pts:polyPoints.slice(),color:state.color,lw:state.lw};draw();log(mode+': specify next point / Enter end')}return}if(mode==='HATCH'||mode==='GRADIENT'){let i=hit(p);if(i>-1){selected.clear();selected.add(i);if(mode==='HATCH'&&window.__iCAD_P1__?.applyHatch){const n=window.__iCAD_P1__.applyHatch();if(n>0){lastCreatedIndex=objects.length-1;log('HATCH created')}else log('HATCH: selected object must form a valid closed boundary')}else if(mode==='GRADIENT'&&window.__iCAD_P1__?.applyGradient){const n=window.__iCAD_P1__.applyGradient();if(n>0){lastCreatedIndex=objects.length-1;log('GRADIENT created')}else log('GRADIENT: selected object must form a valid closed boundary')}else log(mode+': drafting fill authority unavailable')}else log(mode+': select closed object');return}if(mode==='POINT'){objects.push({type:'point',p,color:state.color,lw:state.lw});selected.clear();selected.add(objects.length-1);draw();log('POINT placed');return}if(mode==='MTEXT'){if(!basePoint){basePoint=cloneObj(p);temp=null;log('MTEXT: specify opposite corner [Height/Justify/Line spacing/Rotation/Style/Width]');return}const a=cloneObj(basePoint),b=cloneObj(p),r=icadMTextWorldRect(a,b);basePoint=null;temp=null;if(Math.abs(a.x-b.x)<=geometryTolerance||Math.abs(a.y-b.y)<=geometryTolerance){log('MTEXT: text window must have non-zero width and height');return}const lr=layerRecord(layers.current);if(lr?.locked||lr?.frozen){log(`MTEXT: current layer ${layers.current} is ${lr.locked?'locked':'frozen'}`);return}const w=Math.max(20,r.maxx-r.minx),h=Math.max((state.textSize||22)*2,r.maxy-r.miny),rect={minx:r.minx,miny:r.miny,maxx:r.minx+w,maxy:r.miny+h};icadOpenMTextEditor(rect,{text:'',font:state.textFont||'Arial',size:state.textSize||22,align:state.textAlign||'left',lineSpacing:1.25,color:state.color,byLayer:true},fmt=>{historyPrepare('MTEXT');const o=applyDefaults({type:'mtext',p:{x:rect.minx,y:rect.miny+(fmt.size||22)},text:fmt.text,size:fmt.size,font:fmt.font,align:fmt.align,lineSpacing:fmt.lineSpacing,mtextWidth:w,bold:fmt.bold,italic:fmt.italic,underline:fmt.underline,color:fmt.color,lw:state.lw||1,linetype:state.linetype,layer:layers.current});objects.push(o);if(typeof v300EnsureStableIds==='function')v300EnsureStableIds(objects);selected.clear();selected.add(objects.length-1);historyCommit();draw();log('MTEXT placed')},()=>{log('MTEXT cancelled')});return}if(mode==='TABLE'){if(!basePoint){basePoint=p;log('TABLE: specify opposite corner')}else{const a=basePoint;basePoint=null;icadTableCreate(a,p,{paperSpace:false})}return}if(mode==='BLOCK'){let i=selected.size?[...selected][0]:hit(p);if(i>-1&&!selected.size)selected.add(i);if(selected.size){const def=createBlockDefinitionFromSelection(blockDefinitions.current||'BLOCK_1');if(def){insertBlockReference(def.name,p,1)}draw()}else log('BLOCK: select source object or use BMAKE name');return}if(mode==='INSERT'){insertBlockReference(pendingBlockInsertName||blockDefinitions.current,p,1);return}if(mode==='BOUNDARY'){let i=hit(p);if(i>-1&&window.__iCAD_P1__?.makeBoundary){selected.clear();selected.add(i);const n=window.__iCAD_P1__.makeBoundary('SELECTED');if(n<=0)log('BOUNDARY: selected object must form a valid closed boundary')}else log('BOUNDARY: select closed object');return}if(mode==='REGION'){let i=hit(p);if(i>-1){let o=cloneObj(objects[i]);let b=bbox(o);let pts=o.pts||[ {x:b.minx,y:b.miny},{x:b.maxx,y:b.miny},{x:b.maxx,y:b.maxy},{x:b.minx,y:b.maxy},{x:b.minx,y:b.miny} ];objects.push({type:'region',pts,color:state.color,lw:state.lw,fill:'rgba(255,255,255,.12)'});selected.clear();selected.add(objects.length-1);draw();log('REGION created')}else log('REGION: select closed area');return}if(mode==='MATCHPROP'){let i=hit(p);if(i<0){log('MATCHPROP: select source or target');return}if(matchSource===null){matchSource=i;selected.clear();selected.add(i);draw();log('MATCHPROP: select target object')}else{copyProps(objects[matchSource],objects[i]);selected.clear();selected.add(i);matchSource=null;draw();log('MATCHPROP done')}return}if(false&&(mode==='ARRAY'||mode==='ARRAYPOLAR')){if(!selected.size){let i=hit(p);if(i>-1){selected.add(i);draw();log((mode==='ARRAYPOLAR'?'ARRAYPOLAR':'ARRAY')+': specify spacing point / center')}else log('ARRAY: select object first');return}if(!opBase){opBase=p;ghost=null;log((mode==='ARRAYPOLAR'?'ARRAYPOLAR':'ARRAY')+': specify spacing point / center');return}let arr=(mode==='ARRAYPOLAR')?polarArrayPreview(opBase,p):arrayPreview(opBase,p);objects.push(...arr);selected.clear();for(let k=objects.length-arr.length;k<objects.length;k++)selected.add(k);opBase=null;ghost=null;draw();log(mode==='ARRAYPOLAR'?'Polar Array done':'Array done 3 x 3');return}if(mode==='ALIGN'){if(!selected.size){let i=hit(p);if(i>-1){selected.add(i);draw();log('ALIGN: specify source point')}else log('ALIGN: select object first');return}if(!opBase){opBase=p;ghost=null;log('ALIGN: specify destination point');return}let dx=p.x-opBase.x,dy=p.y-opBase.y;selected.forEach(i=>moveObj(objects[i],dx,dy));opBase=null;ghost=null;draw();log('ALIGN done');return}if(mode==='TEXT'){let t=prompt('Text','TEXT');if(t){objects.push({type:'text',p,text:t,size:state.textSize||22,font:state.textFont||'Arial',align:state.textAlign||'left',color:state.color,lw:state.lw||1,linetype:state.linetype});draw()}return}if(mode==='ERASE'){eraseSelectHit(hit(p));return}if(mode==='MOVE'||mode==='COPY'||mode==='STRETCH'){if(!selected.size){let i=hit(p);if(i>-1){selected.add(i);draw();log(mode+': specify base point')}else log(mode+': select object first');return}if(!opBase){opBase=p;ghost=null;log(mode+': specify second point');return}let dx=p.x-opBase.x,dy=p.y-opBase.y;if(mode==='MOVE'||mode==='STRETCH'){selected.forEach(i=>moveObj(objects[i],dx,dy));log(mode+' done')}else{let added=[];selected.forEach(i=>{let o=cloneObj(objects[i]);moveObj(o,dx,dy);objects.push(o);added.push(objects.length-1)});selected.clear();added.forEach(i=>selected.add(i));log('COPY done')}opBase=null;ghost=null;draw();return}if(mode==='ROTATE'){if(!selected.size){let i=hit(p);if(i>-1){selected.add(i);draw();log('ROTATE: specify base point')}else log('ROTATE: select object first');return}if(!opBase){opBase=p;ghost=null;log('ROTATE: specify rotation angle point');return}let ang=Math.atan2(p.y-opBase.y,p.x-opBase.x);selected.forEach(i=>{objects[i]=rotateObj(objects[i],opBase,ang)});opBase=null;ghost=null;draw();log('ROTATE done');return}if(mode==='SCALE'){if(!selected.size){let i=hit(p);if(i>-1){selected.add(i);draw();log('SCALE: specify base point')}else log('SCALE: select object first');return}if(!opBase){opBase=p;ghost=null;log('SCALE: specify scale point')}else{let f=Math.max(.05,dist(opBase,p)/(grid*3));selected.forEach(i=>{objects[i]=scaleObj(objects[i],opBase,f)});opBase=null;ghost=null;draw();log('SCALE done '+f.toFixed(2))}return}if(mode==='MIRROR'){if(!selected.size){let i=hit(p);if(i>-1){selected.add(i);draw();log('MIRROR: specify first point of mirror line')}else log('MIRROR: select object first');return}if(!mirrorP1){mirrorP1=p;ghost=null;log('MIRROR: specify second point of mirror line');return}selected.forEach(i=>{objects[i]=mirrorObj(objects[i],mirrorP1,p)});mirrorP1=null;ghost=null;draw();log('MIRROR done');return}if(mode==='TRIM'){trimAtPoint(p);draw();return}if(mode==='EXTEND'){extendAtPoint(p);draw();return}if(mode==='FILLET'){filletAtPoint(p);draw();return}if(mode==='CHAMFER'){chamferAtPoint(p);draw();return}if(mode==='LENGTHEN'){lengthenAtPoint(p);draw();return}if(mode==='BREAK'||mode==='BREAKPOINT'){breakAtPoint(p);draw();return}if(mode==='DRAWORDER'){let i=activeHit(p);if(i>-1){selected.clear();selected.add(i);bringFront();}else log('DRAWORDER: select object');draw();return}if(mode==='JOIN'){joinSelectionOrHit(p);draw();return}if(mode==='EXPLODE'){explodeSelectionOrHit(p);draw();return}if(mode==='BLEND'){blendAtPoint(p);draw();return}if(mode==='DIVIDE'){divideAtPoint(p);draw();return}if(mode==='OFFSET'){offsetAtPoint(p);return}log(mode+' 尚未點亮')});
window.addEventListener('mouseup',e=>{if(e.button===1){e.preventDefault();e.stopPropagation();}if(layoutGripDrag){layoutGripDrag=null;draw();log('GRIP: Layout object grip edit done')}if(viewportGripDrag&&!viewportGripHot){viewportGripDrag=null;draw();log('VPGRIP: viewport frame edit done')}if(modelGripDrag){modelGripDrag=null;draw();log('MGRIP: Model object grip edit done')}pan=null});
wrap.addEventListener('auxclick',e=>{if(e.button===1){e.preventDefault();e.stopPropagation();}});
wrap.addEventListener('contextmenu',e=>{if(e.button===1||e.buttons===4)e.preventDefault();});
wrap.addEventListener('dblclick',e=>{
  cursor(e);
  if(currentSpace==='LAYOUT'&&!viewportEdit){const lp=layoutWrd(mouse.x,mouse.y),li=hitLayoutObject(lp),lo=currentLayoutObjects()[li];if(li>=0&&lo?.type==='mtext'){selected.clear();selected.add(li);draw();editSelectedText();return}const vi=viewportAtPoint(lp);if(vi>=0)enterViewportEdit(vi);return}
  const p=mouse.w,i=hit(p),o=objects[i];if(i>=0&&o?.type==='mtext'){selected.clear();selected.add(i);draw();editSelectedText();return}
  if(currentSpace==='LAYOUT'&&viewportEdit){const lp=layoutWrd(mouse.x,mouse.y),vp=currentViewport();if(!pointInViewport(lp,vp))exitViewportEdit()}
});
wrap.addEventListener('wheel',e=>{e.preventDefault();cursor(e);let k=e.deltaY<0?1.12:.89;if(viewportEdit){const vp=currentViewport();if(vp.locked){log('VPLOCK: viewport locked; unlock to zoom');return}navPushView?.('WHEEL',true);const before=viewportModelWrd(mouse.x,mouse.y,vp),lp=layoutWrd(mouse.x,mouse.y);view.s=Math.max(.001,Math.min(200,view.s*k));view.x=lp.x-vp.x-before.x*view.s;view.y=lp.y-vp.y-before.y*view.s;requestCadDrawFrame('wheel');return}navPushView?.('WHEEL',true);let before=wrd(mouse.x,mouse.y);view.s=Math.max(.05,Math.min(60,view.s*k));view.x=mouse.x-before.x*view.s;view.y=mouse.y-before.y*view.s;requestCadDrawFrame('wheel')},{passive:false});
function cloneObj(o){return JSON.parse(JSON.stringify(o))}
function v05MapCurveArrays(o,fn){for(const k of ['controlPoints','fitPoints'])if(Array.isArray(o?.[k]))o[k]=o[k].map(fn)}
function moveObj(o,dx,dy){if(isObjectLocked(o))return;if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o)){window.__iCAD_ANNOTATION_V01__.transform(o,'MOVE',{dx,dy});return;}if(o?.type==='array'&&window.__iCAD_ARRAY_V01__){icadArrayTransform(o,'MOVE',dx,dy);return;}if(o?.type==='dimension'&&window.__iCAD_DIMENSION_V01__?.transformObject){window.__iCAD_DIMENSION_V01__.transformObject(o,'MOVE',{dx,dy});return;}['a','b','c','m','p','v'].forEach(k=>{if(o[k]){o[k].x+=dx;o[k].y+=dy}});if(o.pts)o.pts.forEach(p=>{p.x+=dx;p.y+=dy});v05MapCurveArrays(o,p=>({x:p.x+dx,y:p.y+dy}))}
function rotatePoint(p,c,a){let x=p.x-c.x,y=p.y-c.y,ca=Math.cos(a),sa=Math.sin(a);return{x:c.x+x*ca-y*sa,y:c.y+x*sa+y*ca}}
function rectToPline(o){return{type:'pline',pts:[o.a,{x:o.b.x,y:o.a.y},o.b,{x:o.a.x,y:o.b.y},o.a],color:o.color,lw:o.lw}}
function rotateObj(o,c,a){if(isObjectLocked(o))return o;if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o))return window.__iCAD_ANNOTATION_V01__.transform(o,'ROTATE',{center:c,angle:a});if(o?.type==='array'&&window.__iCAD_ARRAY_V01__)return icadArrayTransform(o,'ROTATE',c,a);if(o?.type==='dimension'&&window.__iCAD_DIMENSION_V01__?.transformObject)return window.__iCAD_DIMENSION_V01__.transformObject(o,'ROTATE',{center:c,angle:a});if(o?.type==='block'){o.p=rotatePoint(o.p,c,a);o.rotation=(Number(o.rotation)||0)+a;return o}if(o.type==='rect')o=rectToPline(o);['a','b','c','m','p','v'].forEach(k=>{if(o[k])o[k]=rotatePoint(o[k],c,a)});if(o.pts)o.pts=o.pts.map(pt=>rotatePoint(pt,c,a));v05MapCurveArrays(o,p=>rotatePoint(p,c,a));if(o.type==='ellipse'||o.type==='ellipsearc')o.rotation=(Number(o.rotation)||0)+a;return o}
function mirrorPoint(p,a,b){let dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy;if(!l2)return{x:p.x,y:p.y};let t=((p.x-a.x)*dx+(p.y-a.y)*dy)/l2;let q={x:a.x+t*dx,y:a.y+t*dy};return{x:2*q.x-p.x,y:2*q.y-p.y}}
function mirrorObj(o,a,b){if(isObjectLocked(o))return o;if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o))return window.__iCAD_ANNOTATION_V01__.transform(o,'MIRROR',{a,b});if(o?.type==='dimension'&&window.__iCAD_DIMENSION_V01__?.transformObject)return window.__iCAD_DIMENSION_V01__.transformObject(o,'MIRROR',{a,b,center:o.p||o.a||{x:0,y:0}});if(o?.type==='block'){const phi=Math.atan2(b.y-a.y,b.x-a.x),old=Number(o.rotation)||0;o.p=mirrorPoint(o.p,a,b);o.rotation=2*phi-old;o.scaleY=-(Number.isFinite(Number(o.scaleY))?Number(o.scaleY):(Number(o.scale)||1));return o}if(o.type==='rect')o=rectToPline(o);let oldC=o.c?cloneObj(o.c):null,oldRot=Number(o.rotation)||0,oldStart=o.start,oldEnd=o.end;['a','b','c','m','p','v'].forEach(k=>{if(o[k])o[k]=mirrorPoint(o[k],a,b)});if(o.pts)o.pts=o.pts.map(pt=>mirrorPoint(pt,a,b));v05MapCurveArrays(o,p=>mirrorPoint(p,a,b));if((o.type==='ellipse'||o.type==='ellipsearc')&&oldC){const major=mirrorPoint({x:oldC.x+Math.cos(oldRot)*Math.abs(o.rx||1),y:oldC.y+Math.sin(oldRot)*Math.abs(o.rx||1)},a,b);o.rotation=Math.atan2(major.y-o.c.y,major.x-o.c.x);if(o.type==='ellipsearc'&&Number.isFinite(oldStart)&&Number.isFinite(oldEnd)){const G=window.__iCAD_CURVE_GEOMETRY_V05__,sp=mirrorPoint(G.ellipsePoint({c:oldC,rx:o.rx,ry:o.ry,rotation:oldRot},oldStart),a,b),ep=mirrorPoint(G.ellipsePoint({c:oldC,rx:o.rx,ry:o.ry,rotation:oldRot},oldEnd),a,b);o.start=G.ellipseParam(o,sp);o.end=G.ellipseParam(o,ep);o.ccw=!(o.ccw!==false)}}return o}


function scalePoint(p,c,f){return{x:c.x+(p.x-c.x)*f,y:c.y+(p.y-c.y)*f}}
function scaleObj(o,c,f){if(isObjectLocked(o))return o;if(window.__iCAD_ANNOTATION_V01__?.isAnnotation?.(o))return window.__iCAD_ANNOTATION_V01__.transform(o,'SCALE',{center:c,factor:f});if(o?.type==='array'&&window.__iCAD_ARRAY_V01__)return icadArrayTransform(o,'SCALE',c,f);if(o?.type==='dimension'&&window.__iCAD_DIMENSION_V01__?.transformObject)return window.__iCAD_DIMENSION_V01__.transformObject(o,'SCALE',{center:c,factor:f});if(o?.type==='block'){const sx=Number(o.scale)||1,sy=Number.isFinite(Number(o.scaleY))?Number(o.scaleY):sx;o.p=scalePoint(o.p,c,f);o.scale=sx*f;o.scaleY=sy*f;o.w=Math.abs((Number(o.w)||0)*f);o.h=Math.abs((Number(o.h)||0)*f);return o}if(o.type==='rect')o=rectToPline(o);['a','b','m','p','v'].forEach(k=>{if(o[k])o[k]=scalePoint(o[k],c,f)});if(o.c){o.c=scalePoint(o.c,c,f); if(o.r)o.r=Math.max(.000001,Math.abs(o.r*f)); if(o.rx)o.rx*=Math.abs(f); if(o.ry)o.ry*=Math.abs(f)}if(o.pts)o.pts=o.pts.map(pt=>scalePoint(pt,c,f));v05MapCurveArrays(o,p=>scalePoint(p,c,f));return o}
function objPath(o){if(o.type==='line')return [cloneObj(o.a),cloneObj(o.b)];if(o.type==='pline')return o.pts.map(cloneObj);return []}
function reversePath(path){return path.slice().reverse()}
function joinSelectionOrHit(p){const i=hit(p);if(i>=0&&!isObjectLocked(objects[i]))selected.add(i);cmd('JOIN');return true}
function explodeSelectionOrHit(p){if(!selected.size){let i=hit(p);if(i>-1)selected.add(i)}let arr=[...selected].sort((a,b)=>b-a), made=[];for(const i of arr){let o=objects[i];if(!o)continue;if(o.type==='array'&&window.__iCAD_ARRAY_V01__){const parts=icadArrayMaterialize(o);objects.splice(i,1);for(const part of parts){objects.push(applyDefaults(part));made.push(objects.length-1)}continue}let parts=[];if(o.type==='pline'||o.type==='polygon'){for(let j=1;j<o.pts.length;j++)parts.push({type:'line',a:o.pts[j-1],b:o.pts[j],color:o.color,lw:o.lw})}else if(o.type==='rect'){let pts=[o.a,{x:o.b.x,y:o.a.y},o.b,{x:o.a.x,y:o.b.y},o.a];for(let j=1;j<pts.length;j++)parts.push({type:'line',a:pts[j-1],b:pts[j],color:o.color,lw:o.lw})}else if(o.type==='table'){parts=icadTableGridLines(o)}else if(o.type==='arc'){parts.push({type:'line',a:o.a,b:o.m,color:o.color,lw:o.lw},{type:'line',a:o.m,b:o.b,color:o.color,lw:o.lw})}else if(o.type==='block'){parts=blockWorldObjects(o)}if(parts.length){objects.splice(i,1);for(const part of parts){objects.push(applyDefaults(part));made.push(objects.length-1)}}}selected.clear();made.forEach(i=>selected.add(i));log(made.length?'EXPLODE done':'EXPLODE: unsupported')}


function circleSegments(o,n=64){let seg=[];for(let i=0;i<n;i++){let a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n;seg.push({a:{x:o.c.x+Math.cos(a)*o.r,y:o.c.y+Math.sin(a)*o.r},b:{x:o.c.x+Math.cos(b)*o.r,y:o.c.y+Math.sin(b)*o.r},kind:'circle'})}return seg}
function arcSegments(o,n=24){let ad=arcData(o);if(!ad)return [{a:o.a,b:o.m,kind:'arc'},{a:o.m,b:o.b,kind:'arc'}];let start=ad.aa,end=ad.ba;if(ad.ccw&&end<start)end+=Math.PI*2;if(!ad.ccw&&end>start)end-=Math.PI*2;let seg=[];for(let i=1;i<=n;i++){let a=start+(end-start)*(i-1)/n,b=start+(end-start)*i/n;seg.push({a:{x:ad.c.x+Math.cos(a)*ad.r,y:ad.c.y+Math.sin(a)*ad.r},b:{x:ad.c.x+Math.cos(b)*ad.r,y:ad.c.y+Math.sin(b)*ad.r},kind:'arc'})}return seg}
function objSegments(o){
  if(!o)return [];
  if(o.type==='line')return [{a:o.a,b:o.b,kind:'line'}];
  if(o.type==='pline'||o.type==='polygon'||o.type==='spline'||o.type==='revision'||o.type==='sketch'||o.type==='boundary'||o.type==='region'){let seg=[];for(let i=1;i<o.pts.length;i++)seg.push({a:o.pts[i-1],b:o.pts[i],kind:'pline',idx:i-1});if((o.closed||o.type==='polygon')&&o.pts.length>2&&dist(o.pts.at(-1),o.pts[0])>1e-9)seg.push({a:o.pts.at(-1),b:o.pts[0],kind:'pline',idx:o.pts.length-1});return seg}
  if(o.type==='rect'){let pts=[o.a,{x:o.b.x,y:o.a.y},o.b,{x:o.a.x,y:o.b.y},o.a];let seg=[];for(let i=1;i<pts.length;i++)seg.push({a:pts[i-1],b:pts[i],kind:'rect'});return seg}
  if(o.type==='circle')return circleSegments(o);
  if(o.type==='arc')return arcSegments(o);
  return [];
}
function entityStyleFrom(o){
  const keys=['color','lw','linetype','layer','fill','fillOpacity','group','locked','opacity'];
  const st={};for(const k of keys)if(o&&o[k]!==undefined)st[k]=cloneObj(o[k]);return st;
}
function styledEntity(o,geom){return Object.assign(geom,entityStyleFrom(o))}
function lineInt(a,b,c,d,finiteA=true,finiteB=true){
  let r={x:b.x-a.x,y:b.y-a.y}, s={x:d.x-c.x,y:d.y-c.y};
  let den=r.x*s.y-r.y*s.x; if(Math.abs(den)<1e-9)return null;
  let qp={x:c.x-a.x,y:c.y-a.y};
  let t=(qp.x*s.y-qp.y*s.x)/den, u=(qp.x*r.y-qp.y*r.x)/den;
  if(finiteA&&(t<-1e-6||t>1+1e-6))return null;
  if(finiteB&&(u<-1e-6||u>1+1e-6))return null;
  return {x:a.x+t*r.x,y:a.y+t*r.y,t,u};
}
function lineCircleIntersections(a,b,c,r,finiteA=true){
  const dx=b.x-a.x,dy=b.y-a.y,fx=a.x-c.x,fy=a.y-c.y;
  const A=dx*dx+dy*dy,B=2*(fx*dx+fy*dy),C=fx*fx+fy*fy-r*r;
  const disc=B*B-4*A*C;if(disc<-1e-9||!A)return [];
  const root=Math.sqrt(Math.max(0,disc)), vals=[(-B-root)/(2*A),(-B+root)/(2*A)];
  return vals.filter((t,i)=>!i||Math.abs(t-vals[0])>1e-7).filter(t=>!finiteA||(t>=-1e-6&&t<=1+1e-6)).map(t=>({x:a.x+dx*t,y:a.y+dy*t,t}));
}
function circleCircleIntersections(c1,r1,c2,r2){
  const dx=c2.x-c1.x,dy=c2.y-c1.y,d=Math.hypot(dx,dy);
  if(d<1e-9||d>r1+r2+1e-6||d<Math.abs(r1-r2)-1e-6)return [];
  const a=(r1*r1-r2*r2+d*d)/(2*d), h2=r1*r1-a*a;
  if(h2<-1e-6)return [];
  const h=Math.sqrt(Math.max(0,h2)), xm=c1.x+a*dx/d, ym=c1.y+a*dy/d, rx=-dy*h/d, ry=dx*h/d;
  const p1={x:xm+rx,y:ym+ry}, p2={x:xm-rx,y:ym-ry};
  return dist(p1,p2)<1e-7?[p1]:[p1,p2];
}
function normAng(a){while(a<0)a+=Math.PI*2;while(a>=Math.PI*2)a-=Math.PI*2;return a}
function angleOnArc(pt,ad){
  let a=normAng(Math.atan2(pt.y-ad.c.y,pt.x-ad.c.x)), s=normAng(ad.aa), e=normAng(ad.ba);
  if(ad.ccw){if(e<s)e+=Math.PI*2;if(a<s)a+=Math.PI*2;return a>=s-1e-6&&a<=e+1e-6}
  if(s<e)s+=Math.PI*2;if(a> s)a-=Math.PI*2;return a<=s+1e-6&&a>=e-1e-6;
}
function boundaryIndexes(targetIndex,allFlag,boundaryIndex){if(allFlag||boundaryIndex==='ALL')return objects.map((o,i)=>i).filter(i=>i!==targetIndex&&isObjectVisible(objects[i]));return boundaryIndex===null?[]:[boundaryIndex].filter(i=>i!==targetIndex&&isObjectVisible(objects[i]))}
function pickedSegment(o,p){let segs=objSegments(o), best=null;for(const s of segs){let d=pointSegDist(p,s.a,s.b);if(!best||d<best.d)best={...s,d}}return best}
function boundaryHits(seg,bo,bi,allowTargetExtend=false){
  const G=window.__iCAD_CURVE_GEOMETRY_V05__;if(G?.intersectionsDetailed){return G.intersectionsDetailed({type:'line',a:seg.a,b:seg.b},bo,{extendA:!!allowTargetExtend,extendB:false,tolerance:Math.max(geometryTolerance,1e-7)}).map(q=>({pt:cloneObj(q.point),t:q.tA,boundary:bi,classification:q.classification,method:q.method}))}
  if(bo.type==='circle')return lineCircleIntersections(seg.a,seg.b,bo.c,bo.r,!allowTargetExtend).map(q=>({pt:{x:q.x,y:q.y},t:q.t,boundary:bi}));
  if(bo.type==='arc'){let ad=arcData(bo);if(ad)return lineCircleIntersections(seg.a,seg.b,ad.c,ad.r,!allowTargetExtend).filter(q=>angleOnArc(q,ad)).map(q=>({pt:{x:q.x,y:q.y},t:q.t,boundary:bi}))}
  let found=[];for(const bs of objSegments(bo)){let q=lineInt(seg.a,seg.b,bs.a,bs.b,!allowTargetExtend,true);if(q)found.push({pt:{x:q.x,y:q.y},t:q.t,boundary:bi})}return found;
}
function segmentIntersectionsWithBoundaries(seg,boundaries,allowTargetExtend=false,endpointHint=null){
  let found=[];
  for(const bi of boundaries){for(const q of boundaryHits(seg,objects[bi],bi,allowTargetExtend)){if(endpointHint==='a'&&q.t>-1e-6)continue;if(endpointHint==='b'&&q.t<1+1e-6)continue;found.push(q)}}
  return found;
}
function paramOnSegment(a,b,p){let dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy||1;return ((p.x-a.x)*dx+(p.y-a.y)*dy)/l2}
function uniqueHits(hits){
  return hits.sort((a,b)=>a.t-b.t).filter((h,i,arr)=>!i||Math.abs(h.t-arr[i-1].t)>1e-6||dist(h.pt,arr[i-1].pt)>1e-4);
}
function nearestIntersectionWithBoundary(target,targetIndex,boundaries,p,allowTargetExtend=false){
  let seg=pickedSegment(target,p); if(!seg)return null;
  let hint=null;if(allowTargetExtend){hint=dist(p,seg.a)<dist(p,seg.b)?'a':'b'}
  let hits=segmentIntersectionsWithBoundaries(seg,boundaries,allowTargetExtend,hint);
  if(!hits.length&&allowTargetExtend)hits=segmentIntersectionsWithBoundaries(seg,boundaries,true,null);
  if(!hits.length)return null;
  let near=hint==='a'?seg.a:hint==='b'?seg.b:p;
  hits.sort((u,v)=>dist(u.pt,near)-dist(v.pt,near));
  return {pt:hits[0].pt,seg,t:hits[0].t};
}
function trimLineAtPoint(i,boundaries,p){
  const o=objects[i], seg={a:o.a,b:o.b};
  let hits=uniqueHits(segmentIntersectionsWithBoundaries(seg,boundaries,false,null)).filter(h=>h.t>=-1e-6&&h.t<=1+1e-6);
  if(!hits.length)return false;
  const pickT=Math.max(0,Math.min(1,paramOnSegment(o.a,o.b,p)));
  if(hits.length>=2){
    let left=null,right=null;
    for(const h of hits){if(h.t<pickT)left=h;else if(h.t>pickT&&!right)right=h}
    if(left&&right){
      const parts=[];
      if(dist(o.a,left.pt)>1e-6)parts.push(styledEntity(o,{type:'line',a:cloneObj(o.a),b:cloneObj(left.pt)}));
      if(dist(right.pt,o.b)>1e-6)parts.push(styledEntity(o,{type:'line',a:cloneObj(right.pt),b:cloneObj(o.b)}));
      if(parts.length){objects.splice(i,1,...parts);selected.clear();for(let k=0;k<parts.length;k++)selected.add(i+k);log('TRIM split line between intersections');return true}
    }
    if(!left&&right){o.a=cloneObj(right.pt);selected.clear();selected.add(i);log('TRIM line start');return true}
    if(left&&!right){o.b=cloneObj(left.pt);selected.clear();selected.add(i);log('TRIM line end');return true}
  }
  const h=hits.sort((a,b)=>dist(a.pt,p)-dist(b.pt,p))[0];
  if(dist(p,o.a)<dist(p,o.b))o.a=cloneObj(h.pt);else o.b=cloneObj(h.pt);
  selected.clear();selected.add(i);log('TRIM done');return true;
}
function trimPolylineAtPoint(i,boundaries,p){
  const o=objects[i];
  if(!o.pts||o.pts.length<2)return false;
  let bestSeg=0,bd=1e99;
  for(let k=1;k<o.pts.length;k++){let d=pointSegDist(p,o.pts[k-1],o.pts[k]);if(d<bd){bd=d;bestSeg=k-1}}
  const a=o.pts[bestSeg], b=o.pts[bestSeg+1], seg={a,b};
  let hits=uniqueHits(segmentIntersectionsWithBoundaries(seg,boundaries,false,null)).filter(h=>h.t>=-1e-6&&h.t<=1+1e-6).sort((u,v)=>u.t-v.t);
  if(!hits.length)return false;
  const pickT=Math.max(0,Math.min(1,paramOnSegment(a,b,p)));
  let left=null,right=null;
  for(const h of hits){if(h.t<pickT)left=h;else if(h.t>pickT&&!right)right=h}
  if(left&&right){
    const partA=o.pts.slice(0,bestSeg+1).concat([cloneObj(left.pt)]);
    const partB=[cloneObj(right.pt)].concat(o.pts.slice(bestSeg+1));
    const parts=[];
    if(partA.length>1&&dist(partA[0],partA[partA.length-1])>1e-6)parts.push(styledEntity(o,{type:'pline',pts:partA,closed:false}));
    if(partB.length>1&&dist(partB[0],partB[partB.length-1])>1e-6)parts.push(styledEntity(o,{type:'pline',pts:partB,closed:false}));
    if(parts.length){objects.splice(i,1,...parts);selected.clear();for(let k=0;k<parts.length;k++)selected.add(i+k);log('TRIM polyline split between intersections');return true}
  }
  const h=hits.sort((u,v)=>dist(u.pt,p)-dist(v.pt,p))[0];
  o.pts[dist(p,a)<dist(p,b)?bestSeg:bestSeg+1]=cloneObj(h.pt);
  selected.clear();selected.add(i);log('TRIM polyline endpoint');return true;
}

function arcSweepData(ad){
  const tau=Math.PI*2, start=normAng(ad.aa), end=normAng(ad.ba);
  let sweep;
  if(ad.ccw){sweep=end-start;if(sweep<0)sweep+=tau}
  else{sweep=start-end;if(sweep<0)sweep+=tau}
  return {start,sweep,ccw:ad.ccw};
}
function arcParamForPoint(pt,ad){
  const sw=arcSweepData(ad), a=normAng(Math.atan2(pt.y-ad.c.y,pt.x-ad.c.x));
  let d=sw.ccw?a-sw.start:sw.start-a;
  while(d<0)d+=Math.PI*2;while(d>=Math.PI*2)d-=Math.PI*2;
  return sw.sweep>geometryTolerance?d/sw.sweep:0;
}
function pointOnCircleAngle(c,r,a){return{x:c.x+Math.cos(a)*r,y:c.y+Math.sin(a)*r}}
function arcFromParams(source,c,r,startAngle,endAngle,ccw){
  const tau=Math.PI*2;
  let sweep=ccw?endAngle-startAngle:startAngle-endAngle;
  while(sweep<0)sweep+=tau;while(sweep>=tau)sweep-=tau;
  if(sweep<=geometryTolerance)return null;
  const midAngle=ccw?startAngle+sweep/2:startAngle-sweep/2;
  return styledEntity(source,{type:'arc',a:pointOnCircleAngle(c,r,startAngle),m:pointOnCircleAngle(c,r,midAngle),b:pointOnCircleAngle(c,r,endAngle)});
}
function curveBoundaryIntersections(target,boundaries){
  const ad=target.type==='arc'?arcData(target):null;
  const c=target.type==='circle'?target.c:ad&&ad.c, r=target.type==='circle'?target.r:ad&&ad.r;
  if(!c||!Number.isFinite(r))return [];
  let pts=[];
  for(const bi of boundaries){
    const bo=objects[bi];
    if(!bo)continue;
    if(bo.type==='circle'||bo.type==='arc'){
      const bd=bo.type==='circle'?{c:bo.c,r:bo.r}:arcData(bo);if(!bd)continue;
      for(const q of circleCircleIntersections(c,r,bd.c,bd.r)){
        if(target.type==='arc'&&!angleOnArc(q,ad))continue;
        if(bo.type==='arc'&&!angleOnArc(q,bd))continue;
        pts.push({pt:q,boundary:bi});
      }
    }else{
      for(const seg of objSegments(bo)){
        for(const q of lineCircleIntersections(seg.a,seg.b,c,r,true)){
          const pt={x:q.x,y:q.y};if(target.type==='arc'&&!angleOnArc(pt,ad))continue;
          pts.push({pt,boundary:bi});
        }
      }
    }
  }
  return pts.filter((h,i,a)=>a.findIndex(x=>dist(x.pt,h.pt)<geometryTolerance*10)===i);
}
function trimCircleAtPoint(i,boundaries,p){
  const o=objects[i], hits=curveBoundaryIntersections(o,boundaries);
  if(hits.length<2)return false;
  const tau=Math.PI*2, pick=normAng(Math.atan2(p.y-o.c.y,p.x-o.c.x));
  const list=hits.map(h=>({...h,a:normAng(Math.atan2(h.pt.y-o.c.y,h.pt.x-o.c.x))})).sort((u,v)=>u.a-v.a);
  let left=list[list.length-1],right=list[0];
  for(let k=0;k<list.length;k++){const cur=list[k],nxt=list[(k+1)%list.length];let a=cur.a,b=nxt.a,pp=pick;if(k===list.length-1)b+=tau;if(pp<a)pp+=tau;if(pp>=a-1e-9&&pp<=b+1e-9){left=cur;right=nxt;break}}
  const keepStart=right.a,keepEnd=left.a;
  const arc=arcFromParams(o,o.c,o.r,keepStart,keepEnd,true);if(!arc)return false;
  objects.splice(i,1,arc);selected.clear();selected.add(i);log('TRIM circle converted to remaining arc');return true;
}
function trimArcAtPoint(i,boundaries,p){
  const o=objects[i],ad=arcData(o);if(!ad)return false;
  let hits=curveBoundaryIntersections(o,boundaries).map(h=>({...h,t:arcParamForPoint(h.pt,ad)})).filter(h=>h.t>geometryTolerance&&h.t<1-geometryTolerance).sort((u,v)=>u.t-v.t);
  if(!hits.length)return false;
  const pickT=Math.max(0,Math.min(1,arcParamForPoint(p,ad))), sw=arcSweepData(ad);
  let left=null,right=null;for(const h of hits){if(h.t<pickT)left=h;else if(h.t>pickT&&!right)right=h}
  const angleAt=t=>sw.ccw?sw.start+sw.sweep*t:sw.start-sw.sweep*t;
  const parts=[];
  if(left&&right){
    const a1=arcFromParams(o,ad.c,ad.r,angleAt(0),angleAt(left.t),sw.ccw);if(a1)parts.push(a1);
    const a2=arcFromParams(o,ad.c,ad.r,angleAt(right.t),angleAt(1),sw.ccw);if(a2)parts.push(a2);
  }else if(!left&&right){const a=arcFromParams(o,ad.c,ad.r,angleAt(right.t),angleAt(1),sw.ccw);if(a)parts.push(a)}
  else if(left&&!right){const a=arcFromParams(o,ad.c,ad.r,angleAt(0),angleAt(left.t),sw.ccw);if(a)parts.push(a)}
  if(!parts.length)return false;
  objects.splice(i,1,...parts);selected.clear();for(let k=0;k<parts.length;k++)selected.add(i+k);log(parts.length>1?'TRIM arc split between intersections':'TRIM arc endpoint');return true;
}

function trimAtPoint(p){
  if(trimBoundary===null&&!trimAll){let i=hit(p);if(i>-1){trimBoundary=i;selected.clear();selected.add(i);log('TRIM: select object to trim / type TR ALL for all edges');}else log('TRIM: select cutting edge');return}
  let i=hit(p); if(i<0||i===trimBoundary){log('TRIM: select object to trim');return}
  if(isObjectLocked(objects[i])){log('TRIM: target object or layer locked');return}
  let boundaries=boundaryIndexes(i,trimAll,trimBoundary), o=objects[i];
  if(o.type==='circle'){if(trimCircleAtPoint(i,boundaries,p))return;log('TRIM circle: two intersections required');return}
  if(o.type==='arc'){if(trimArcAtPoint(i,boundaries,p))return;log('TRIM arc: no usable intersection');return}
  let inter=nearestIntersectionWithBoundary(o,i,boundaries,p,false);
  if(!inter){log('TRIM: no intersection');return}
  if(o.type==='line'){
    if(trimLineAtPoint(i,boundaries,p))return;
  }
  if(o.type==='pline'||o.type==='polygon'){
    if(trimPolylineAtPoint(i,boundaries,p))return;
    let bestSeg=inter.seg.idx??0, a=o.pts[bestSeg], c=o.pts[bestSeg+1];
    o.pts[dist(p,a)<dist(p,c)?bestSeg:bestSeg+1]=cloneObj(inter.pt);
    selected.clear();selected.add(i);log('TRIM polyline done');return;
  }
  log('TRIM: type not supported yet');
}
function polylineEndpointExtension(o,p,boundaries){
  const pts=o.pts||[];if(pts.length<2)return null;
  const atStart=dist(p,pts[0])<=dist(p,pts[pts.length-1]);
  const seg=atStart?{a:pts[1],b:pts[0],idx:0,endpoint:'start'}:{a:pts[pts.length-2],b:pts[pts.length-1],idx:pts.length-2,endpoint:'end'};
  // The segment direction always points toward the endpoint being extended; only t > 1 is valid.
  let hits=[];
  for(const bi of boundaries){
    for(const q of boundaryHits(seg,objects[bi],bi,true)){
      if(q.t>1+1e-6)hits.push(q);
    }
  }
  hits=uniqueHits(hits);
  if(!hits.length)return null;
  const ep=seg.b;hits.sort((a,b)=>dist(a.pt,ep)-dist(b.pt,ep));
  return {pt:hits[0].pt,endpoint:seg.endpoint,boundary:hits[0].boundary};
}
function extendAtPoint(p){
  if(extendBoundary===null&&!extendAll){let i=hit(p);if(i>-1){extendBoundary=i;selected.clear();selected.add(i);log('EXTEND: select object to extend / type EX ALL for all edges');}else log('EXTEND: select boundary edge');return}
  let i=hit(p); if(i<0||i===extendBoundary){log('EXTEND: select object to extend');return}
  if(isObjectLocked(objects[i])){log('EXTEND: target object or layer locked');return}
  let boundaries=boundaryIndexes(i,extendAll,extendBoundary), o=objects[i];
  if(!boundaries.length){log('EXTEND: no boundary selected');return}
  if(o.type==='pline'&&(o.closed||dist(o.pts[0],o.pts[o.pts.length-1])<1e-6)){log('EXTEND: closed polyline cannot be extended');return}
  if(o.type==='line'){
    const nearA=dist(p,o.a)<=dist(p,o.b), seg=nearA?{a:o.b,b:o.a}:{a:o.a,b:o.b};
    let hits=[];for(const bi of boundaries){for(const q of boundaryHits(seg,objects[bi],bi,true)){if(q.t>1+1e-6)hits.push(q)}}
    hits=uniqueHits(hits);if(!hits.length){log('EXTEND: no outward extension found');return}
    hits.sort((u,v)=>dist(u.pt,seg.b)-dist(v.pt,seg.b));
    if(nearA)o.a=cloneObj(hits[0].pt);else o.b=cloneObj(hits[0].pt);
    selected.clear();selected.add(i);draw();log('EXTEND line done to nearest outward boundary');return;
  }
  if(o.type==='pline'){
    const ex=polylineEndpointExtension(o,p,boundaries);if(!ex){log('EXTEND: no outward polyline extension found');return}
    if(ex.endpoint==='start')o.pts[0]=cloneObj(ex.pt);else o.pts[o.pts.length-1]=cloneObj(ex.pt);
    o.pts=cleanPolylinePoints(o.pts,false,geometryTolerance);
    selected.clear();selected.add(i);draw();log('EXTEND polyline endpoint done to nearest outward boundary');return;
  }
  log('EXTEND: type not supported yet');
}

function lineEndpointNearestIndex(o,p){return dist(p,o.a)<dist(p,o.b)?'a':'b'}
function adjustLineEnd(o,near,newpt){o[near]={x:newpt.x,y:newpt.y}}
function filletAtPoint(p){if(filletFirst===null){let i=hit(p);if(i>-1&&objects[i].type==='line'){filletFirst=i;selected.clear();selected.add(i);log('FILLET: select second line')}else log('FILLET: select first line');return}let j=hit(p);if(j<0||j===filletFirst||objects[j].type!=='line'){log('FILLET: select second line');return}let a=objects[filletFirst],b=objects[j],q=lineInt(a.a,a.b,b.a,b.b,false,false);if(!q){log('FILLET: no corner');return}let ea=lineEndpointNearestIndex(a,q), eb=lineEndpointNearestIndex(b,q);function cutPoint(o){let far=dist(q,o.a)>dist(q,o.b)?o.a:o.b;let L=dist(q,far)||1;return{x:q.x+(far.x-q.x)*Math.min(filletRadius,L*.45)/L,y:q.y+(far.y-q.y)*Math.min(filletRadius,L*.45)/L}}let pa=cutPoint(a),pb=cutPoint(b);adjustLineEnd(a,ea,pa);adjustLineEnd(b,eb,pb);objects.push({type:'arc',a:pa,m:q,b:pb,color:state.color,lw:state.lw});selected.clear();selected.add(objects.length-1);filletFirst=null;log('FILLET done')}
function chamferAtPoint(p){const C=window.__iCAD_COMMAND_INTERACTION_V05__;if(C?.start&&C?.acceptPoint){if(!C.state?.active)C.start('CHAMFER','legacy-pointer');return C.acceptPoint(p,'legacy-pointer')}log('CHAMFER: command controller unavailable');return false}
function reorderSelectedToEdge(edge){
 const front=edge==='FRONT',label=front?'Bring Front':'Send Back',arr=activeEditObjects();
 const ids=[...new Set([...selected].map(Number).filter(i=>Number.isInteger(i)&&i>=0&&i<arr.length))].sort((a,b)=>a-b);
 if(!ids.length){log(label+': select object');return false}
 const picked=new Set(ids),moved=ids.map(i=>arr[i]),keep=arr.filter((_,i)=>!picked.has(i)),next=front?keep.concat(moved):moved.concat(keep);
 const changed=next.some((o,i)=>o!==arr[i]),offset=front?arr.length-moved.length:0;
 if(changed){historyPrepare(front?'DRAWORDER Front':'DRAWORDER Back');arr.splice(0,arr.length,...next)}
 selected.clear();for(let i=0;i<moved.length;i++)selected.add(offset+i);
 if(changed)historyCommit();
 draw();log(label);return changed
}
function bringFront(){return reorderSelectedToEdge('FRONT')}
function sendBack(){return reorderSelectedToEdge('BACK')}
__iCADRegisterCommandModule('drawOrderFrontBackV01',function(raw){
 const h=String(raw||'').trim().split(/\s+/)[0].toUpperCase();
 if(h==='FRONT'){bringFront();return}
 if(h==='BACK'){sendBack();return}
 return __ICAD_CMD_PASS
});
function reorderSelectedOneStep(direction){const arr=activeEditObjects(),ids=[...selected].filter(i=>Number.isInteger(i)&&i>=0&&i<arr.length);if(!ids.length){log(direction==='FORWARD'?'Bring Forward: select object':'Send Backward: select object');return false}let changed=false;historyPrepare(direction==='FORWARD'?'DRAWORDER Forward':'DRAWORDER Backward');if(direction==='FORWARD'){for(const i of ids.sort((a,b)=>b-a)){if(i<arr.length-1&&!selected.has(i+1)){[arr[i],arr[i+1]]=[arr[i+1],arr[i]];selected.delete(i);selected.add(i+1);changed=true}}}else{for(const i of ids.sort((a,b)=>a-b)){if(i>0&&!selected.has(i-1)){[arr[i],arr[i-1]]=[arr[i-1],arr[i]];selected.delete(i);selected.add(i-1);changed=true}}}if(changed)historyCommit();else historyRollback();draw();log(direction==='FORWARD'?'Bring Forward':'Send Backward');return changed}
function bringForward(){return reorderSelectedOneStep('FORWARD')}
function sendBackward(){return reorderSelectedOneStep('BACKWARD')}
function toggleLockSelected(){const arr=activeEditObjects(),ids=[...selected].filter(i=>Number.isInteger(i)&&i>=0&&i<arr.length);if(!ids.length){log('LOCK: select object first');return false}const next=ids.some(i=>!arr[i].locked);historyPrepare(next?'Object Lock':'Object Unlock');for(const i of ids)arr[i].locked=next;historyCommit();draw();log(next?'Locked selected':'Unlocked selected');return true}
function zoomToRect(r,reason='ZOOM_WINDOW'){if(typeof navFitRect==='function')return navFitRect(r,reason);let w=Math.max(1,r.maxx-r.minx),h=Math.max(1,r.maxy-r.miny);if(viewportEdit){const vp=currentViewport();view.s=Math.max(.001,Math.min(200,Math.min((vp.w-8)/w,(vp.h-8)/h)));view.x=vp.w/2-((r.minx+r.maxx)/2)*view.s;view.y=vp.h/2-((r.miny+r.maxy)/2)*view.s;draw();return}view.s=Math.max(.05,Math.min(80,Math.min((W-40)/w,(H-40)/h)));view.x=W/2-((r.minx+r.maxx)/2)*view.s;view.y=H/2-((r.miny+r.maxy)/2)*view.s;draw()}
function zoomExtents(){return typeof navZoomExtents==='function'?navZoomExtents():undefined}
function zoomPrevious(){return typeof navZoomPrevious==='function'?navZoomPrevious():undefined}

function geometryKernelQa(){
  const eps=1e-6;
  const li=lineInt({x:0,y:0},{x:10,y:0},{x:5,y:-5},{x:5,y:5},true,true);
  const lc=lineCircleIntersections({x:-10,y:0},{x:10,y:0},{x:0,y:0},5,true);
  const cc=circleCircleIntersections({x:0,y:0},5,{x:8,y:0},5);
  const base={type:'line',a:{x:0,y:0},b:{x:10,y:0},color:'#123456',lw:2,layer:'QA'};
  const arc={type:'arc',a:{x:5,y:0},m:{x:0,y:5},b:{x:-5,y:0},color:'#654321',lw:2,layer:'QA'};
  const oldThrough=offsetThrough,oldDist=offsetDistance;offsetThrough=false;offsetDistance=3;
  const off=offsetObj(base,{x:0,y:5}), arcOff=offsetObj(arc,{x:0,y:8});offsetThrough=oldThrough;offsetDistance=oldDist;
  const arcDataOff=arcOff?arcData(arcOff):null;
  const pass=!!li&&Math.abs(li.x-5)<eps&&lc.length===2&&cc.length===2&&off&&Math.abs(off.a.y-3)<eps&&off.layer==='QA'&&off.lw===2&&arcDataOff&&Math.abs(arcDataOff.r-8)<eps&&arcOff.layer==='QA';
  log(`GEOMCOREQA V1.02: ${pass?'PASS':'FAIL'} | line-line ${li?'OK':'FAIL'} | line-circle ${lc.length} | circle-circle ${cc.length} | line-offset ${off&&off.layer==='QA'?'OK':'FAIL'} | arc-offset ${arcDataOff&&Math.abs(arcDataOff.r-8)<eps?'OK':'FAIL'}`);
  return pass;
}
function offsetObj(o,through){
  const copy=cloneObj(o);
  function sideAndDistance(a,b,pt){let vx=b.x-a.x,vy=b.y-a.y,len=Math.hypot(vx,vy)||1,nx=-vy/len,ny=vx/len,signed=(pt.x-a.x)*nx+(pt.y-a.y)*ny,side=signed>=0?1:-1,d=offsetThrough?Math.abs(signed):offsetDistance;return{x:nx*d*side,y:ny*d*side,d,side,nx,ny}}
  if(o.type==='line'){let n=sideAndDistance(o.a,o.b,through);copy.a.x+=n.x;copy.a.y+=n.y;copy.b.x+=n.x;copy.b.y+=n.y;return copy}
  if(o.type==='pline'&&o.pts.length>1)return offsetPolyline(o,through);
  if(o.type==='circle'){
    let r=offsetThrough?dist(through,o.c):(o.r+offsetDistance*(dist(through,o.c)>=o.r?1:-1));
    if(r<=geometryTolerance){log('OFFSET: resulting circle radius is zero or negative');return null}
    copy.r=r;return copy
  }
  if(o.type==='arc'){
    const ad=arcData(o);if(!ad){log('OFFSET: degenerate arc cannot be offset');return null}
    const pickedRadius=dist(through,ad.c);
    const r=offsetThrough?pickedRadius:(ad.r+offsetDistance*(pickedRadius>=ad.r?1:-1));
    if(r<=geometryTolerance){log('OFFSET: resulting arc radius is zero or negative');return null}
    const radial=pt=>{const a=Math.atan2(pt.y-ad.c.y,pt.x-ad.c.x);return{x:ad.c.x+Math.cos(a)*r,y:ad.c.y+Math.sin(a)*r}};
    return styledEntity(o,{type:'arc',a:radial(o.a),m:radial(o.m),b:radial(o.b)});
  }
  if(o.type==='rect'){return offsetPolyline(rectToPline(o),through)}
  log('OFFSET: object type not supported yet'); return null;
}
function offsetAtPoint(p){
  if(offsetTarget===null){
    let i=hit(p);
    if(i>-1){if(isObjectLocked(objects[i])){log('OFFSET: object or layer locked');return}offsetTarget=i;selected.clear();selected.add(i);ghost=null;draw();log(offsetThrough?'OFFSET Through: specify through point':'OFFSET: specify side point');}
    else log(`OFFSET: select object / distance ${offsetDistance}`);
    return;
  }
  let o=offsetObj(objects[offsetTarget],p);
  if(o){objects.push(o);selected.clear();selected.add(objects.length-1);log(offsetThrough?'OFFSET Through done: select next object / Esc end':`OFFSET ${offsetDistance} done: select next object / Esc end`)}
  offsetTarget=null;ghost=null;draw();
}
function offsetPolyline(o,through){
  let pts=o.pts.map(cloneObj);if(pts.length<2)return null;
  let closed=dist(pts[0],pts[pts.length-1])<1e-6||o.closed;
  if(closed&&dist(pts[0],pts[pts.length-1])<1e-6)pts.pop();
  let segs=[];for(let i=0;i<pts.length-(closed?0:1);i++){let a=pts[i],b=pts[(i+1)%pts.length],vx=b.x-a.x,vy=b.y-a.y,len=Math.hypot(vx,vy)||1,nx=-vy/len,ny=vx/len;segs.push({a,b,nx,ny,len})}
  if(!segs.length)return null;
  let pick=segs.map((s,i)=>({i,d:pointSegDist(through,s.a,s.b)})).sort((a,b)=>a.d-b.d)[0], ps=segs[pick.i], signed=(through.x-ps.a.x)*ps.nx+(through.y-ps.a.y)*ps.ny, side=signed>=0?1:-1, d=offsetThrough?Math.abs(signed):offsetDistance;
  let shifted=segs.map(s=>({a:{x:s.a.x+s.nx*d*side,y:s.a.y+s.ny*d*side},b:{x:s.b.x+s.nx*d*side,y:s.b.y+s.ny*d*side}}));
  let out=[], miterLimit=Math.max(Math.abs(d)*4,grid*2);
  if(!closed)out.push(shifted[0].a);
  for(let i=0;i<shifted.length-(closed?0:1);i++){
    let cur=shifted[i],next=shifted[(i+1)%shifted.length],q=lineInt(cur.a,cur.b,next.a,next.b,false,false);
    let cand=q?{x:q.x,y:q.y}:null;
    let bad=!cand||dist(cand,cur.b)>miterLimit||dist(cand,next.a)>miterLimit;
    if(bad){
      out.push(cloneObj(cur.b));
      if(closed&&dist(cur.b,next.a)>1e-6)out.push(cloneObj(next.a));
    }else out.push(cand);
  }
  if(!closed)out.push(shifted[shifted.length-1].b); else out.push(cloneObj(out[0]));
  out=cleanupPolyline(out,closed);
  if(closed)out=removeSelfIntersectionSpikes(out);
  return styledEntity(o,{type:'pline',pts:out,closed,offsetMiterLimit:miterLimit});
}

function removeSelfIntersectionSpikes(pts){
  // Conservative QA pass: keep the shape valid and avoid deleting user geometry aggressively.
  // The miter-limit fallback above already removes the most visible concave offset spikes.
  if(!pts||pts.length<5)return pts;
  const closed=dist(pts[0],pts[pts.length-1])<1e-6;
  let out=pts.slice();
  // Remove repeated near-duplicates created by bevel fallback around concave corners.
  for(let i=out.length-2;i>1;i--){
    if(dist(out[i-1],out[i+1])<.001){out.splice(i,1)}
  }
  if(closed&&dist(out[0],out[out.length-1])>1e-6)out.push(cloneObj(out[0]));
  return out;
}
function cleanupPolyline(pts,closed=false,tol=.001){
  let out=[];for(const p of pts){if(!out.length||dist(out[out.length-1],p)>tol)out.push(p)}
  if(closed&&out.length>2){if(dist(out[0],out[out.length-1])>tol)out.push(cloneObj(out[0]));else out[out.length-1]=cloneObj(out[0])}
  return out.filter((p,i,a)=>i===0||i===a.length-1||dist(a[i-1],p)>tol||dist(p,a[i+1])>tol);
}

function lengthenAtPoint(p){
  let i=hit(p); if(i<0){log('LENGTHEN: select line / polyline');return}
  let o=objects[i];
  if(o.type==='line'){
    let da=dist(p,o.a), db=dist(p,o.b), fixed=da<db?o.b:o.a, end=da<db?o.a:o.b;
    let vx=end.x-fixed.x, vy=end.y-fixed.y; end.x=fixed.x+vx*1.25; end.y=fixed.y+vy*1.25; selected.clear(); selected.add(i); log('LENGTHEN done'); return;
  }
  if(o.type==='pline'&&o.pts.length>1){
    let end=o.pts[o.pts.length-1], prev=o.pts[o.pts.length-2], vx=end.x-prev.x, vy=end.y-prev.y; end.x=prev.x+vx*1.25; end.y=prev.y+vy*1.25; selected.clear(); selected.add(i); log('LENGTHEN done'); return;
  }
  log('LENGTHEN: object type not supported yet');
}
function breakAtPoint(p){
  const C=window.__iCAD_COMMAND_INTERACTION_V05__,target=mode==='BREAKPOINT'?'BREAKATPOINT':'BREAK';
  if(!C?.start||!C?.acceptPoint){log(`${target}: formal command controller unavailable`);return false}
  if(!C.state?.active||C.state?.session?.command!==target)C.start(target,'legacy-toolbar-delegate');
  return C.acceptPoint(p,'legacy-toolbar-delegate');
}
function drawGrips(){
  document.querySelectorAll('.grip').forEach(x=>x.remove());
  if(!gripSettings.model)return;
  for(const i of selected){
    const o=objects[i];if(!o||!isObjectVisible(o))continue;
    for(const g of layoutObjectGripPoints(o)){
      let s=scr(g.p),d=document.createElement('div');d.className='grip';d.style.left=s.x+'px';d.style.top=s.y+'px';d.dataset.kind=g.kind||'';wrap.appendChild(d);d.style.display='block'
    }
  }
}



function breakAtPickedPointOnLine(o,p,gap=false){
  const dx=o.b.x-o.a.x,dy=o.b.y-o.a.y,l2=dx*dx+dy*dy||1;
  let t=((p.x-o.a.x)*dx+(p.y-o.a.y)*dy)/l2;t=Math.max(0.02,Math.min(0.98,t));
  let q={x:o.a.x+dx*t,y:o.a.y+dy*t};
  if(!gap)return [{type:'line',a:cloneObj(o.a),b:q,color:o.color,lw:o.lw},{type:'line',a:q,b:cloneObj(o.b),color:o.color,lw:o.lw}];
  const g=Math.min(.08,12/Math.sqrt(l2));
  let q1={x:o.a.x+dx*Math.max(.01,t-g),y:o.a.y+dy*Math.max(.01,t-g)};
  let q2={x:o.a.x+dx*Math.min(.99,t+g),y:o.a.y+dy*Math.min(.99,t+g)};
  return [{type:'line',a:cloneObj(o.a),b:q1,color:o.color,lw:o.lw},{type:'line',a:q2,b:cloneObj(o.b),color:o.color,lw:o.lw}];
}
function divideAtPoint(p){
  let i=hit(p); if(i<0){log('DIVIDE: select line / circle / polyline');return}
  let o=objects[i], pts=[];
  if(o.type==='line')for(let k=1;k<5;k++)pts.push({x:o.a.x+(o.b.x-o.a.x)*k/5,y:o.a.y+(o.b.y-o.a.y)*k/5});
  else if(o.type==='circle')for(let k=0;k<5;k++){let a=k*Math.PI*2/5;pts.push({x:o.c.x+Math.cos(a)*o.r,y:o.c.y+Math.sin(a)*o.r})}
  else if(o.type==='pline'&&o.pts.length>1){for(let j=1;j<o.pts.length;j++){let a=o.pts[j-1],b=o.pts[j];pts.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2})}}
  else {log('DIVIDE: object type not supported yet');return}
  pts.forEach(pt=>objects.push({type:'point',p:pt,color:state.color,lw:1}));selected.clear();for(let k=objects.length-pts.length;k<objects.length;k++)selected.add(k);log('DIVIDE done: nodes placed');
}
function nearestEndpoint(o,p){
  let pts=[]; if(o.type==='line')pts=[o.a,o.b]; else if(o.pts&&o.pts.length)pts=[o.pts[0],o.pts[o.pts.length-1]]; else return null;
  return pts.sort((a,b)=>dist(a,p)-dist(b,p))[0];
}
function blendAtPoint(p){
  const C=window.__iCAD_COMMAND_INTERACTION_V05__;
  if(!C?.start||!C?.acceptPoint){log('BLEND: formal command controller unavailable');return false}
  if(!C.state?.active||C.state?.session?.command!=='BLEND')C.start('BLEND','legacy-toolbar-delegate');
  return C.acceptPoint(p,'legacy-toolbar-delegate');
}


function copyProps(src,tgt){const a=window.__iCAD_PROPERTIES_ADAPTER_V01__||window.__iCAD_OBJECT_MANAGEMENT_V01__?.propertiesAdapter;if(!a?.copyBasic){log('MATCHPROP: canonical PropertiesAdapter unavailable');return false}const r=a.copyBasic(src,tgt);if(!r.ok)log('MATCHPROP: '+r.error);return !!r.ok}
/* V2.10 Selection & OSNAP Completion Layer
   - atomic history for high-risk Modify commands
   - geometry integrity guard and purge
   - command-state reset and consolidated QA
   - keeps UI metrics, PosterLad pause, Recipe bridge and exchange features unchanged */
const ICAD_V210_VERSION='2.10';
let v210Runtime={atomicEdits:0,recoveredErrors:0,purgedInvalid:0,lastCommandReset:'none',lastReport:null};
function v210FinitePoint(p){return !!p&&Number.isFinite(Number(p.x))&&Number.isFinite(Number(p.y))}
function v210ObjectValid(o){
  if(!o||typeof o!=='object'||!o.type)return false;
  const t=String(o.type).toLowerCase();
  if(t==='line')return v210FinitePoint(o.a)&&v210FinitePoint(o.b)&&dist(o.a,o.b)>geometryTolerance;
  if(t==='circle')return v210FinitePoint(o.c)&&Number.isFinite(Number(o.r))&&Number(o.r)>geometryTolerance;
  if(t==='arc')return v210FinitePoint(o.a)&&v210FinitePoint(o.m)&&v210FinitePoint(o.b);
  if(['pline','polyline','polygon','spline'].includes(t))return Array.isArray(o.pts)&&o.pts.length>=2&&o.pts.every(v210FinitePoint);
  if(['rect','rectangle','ellipse','image','text','mtext','point','dimension','leader','block','array'].includes(t))return true;
  return true;
}
function v210IntegrityReport(){
  const counts={},invalid=[];
  objects.forEach((o,i)=>{const t=String(o?.type||'unknown').toLowerCase();counts[t]=(counts[t]||0)+1;if(!v210ObjectValid(o))invalid.push(i)});
  return {objects:objects.length,invalid,counts,selected:[...selected].filter(i=>i>=0&&i<objects.length).length,undo:undoStack.length,redo:redoStack.length,mode};
}
function v210PurgeInvalid(silent=false){
  const before=objects.length,keep=[],map=new Map();
  objects.forEach((o,i)=>{if(v210ObjectValid(o)){map.set(i,keep.length);keep.push(o)}});
  if(keep.length===before){if(!silent)log('PURGEINVALID: no invalid geometry');return 0}
  objects=keep;selected=new Set([...selected].filter(i=>map.has(i)).map(i=>map.get(i)));const removed=before-keep.length;v210Runtime.purgedInvalid+=removed;draw();if(!silent)log(`PURGEINVALID: removed ${removed} invalid object(s)`);return removed;
}
function v210Atomic(label,fn){
  const beforeState=historyState(),beforeSig=historySignature(beforeState);
  try{
    const result=fn();
    v210PurgeInvalid(true);
    const after=historyState(),afterSig=historySignature(after);
    if(afterSig!==beforeSig){undoStack.push({label,state:beforeState,sig:beforeSig});if(undoStack.length>HISTORY_LIMIT)undoStack.splice(0,undoStack.length-HISTORY_LIMIT);redoStack=[];v210Runtime.atomicEdits++}
    historyPending=null;return result;
  }catch(err){
    v210Runtime.recoveredErrors++;
    try{restoreHistoryState(beforeState)}catch(_e){}
    historyPending=null;log(`${label}: recovered from error - ${err?.message||err}`);console.error(err);return false;
  }
}
function v210WrapMutation(name,label){
  try{const original=globalThis[name];if(typeof original!=='function'||original.__v210wrapped)return;const wrapped=function(...args){return v210Atomic(label,()=>original.apply(this,args))};wrapped.__v210wrapped=true;wrapped.__v210original=original;globalThis[name]=wrapped}catch(e){console.warn('V2.10 wrapper skipped',name,e)}
}
['trimAtPoint','extendAtPoint','offsetAtPoint','filletAtPoint','chamferAtPoint'].forEach(n=>v210WrapMutation(n,n.toUpperCase()));
const v210CancelOriginal=cancelActiveCommandToSelect;
cancelActiveCommandToSelect=function(msg='Cancel'){historyPending=null;const r=v210CancelOriginal(msg);v210Runtime.lastCommandReset=new Date().toISOString();return r};
function v210ResetCommandState(){historyPending=null;resetTransient();selected=new Set([...selected].filter(i=>i>=0&&i<objects.length));setMode('SELECT');draw();v210Runtime.lastCommandReset=new Date().toISOString();log('RESETCADSTATE: command state returned to SELECT')}
function v210QaPanel(){
  const r=v210IntegrityReport();v210Runtime.lastReport=r;
  const typeLines=Object.entries(r.counts).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k}: ${v}`);
  showHelpPanel('iCAD V2.20 Selection & OSNAP Completion QA',[
    {heading:'Geometry Integrity',lines:[`Objects: ${r.objects}`,`Invalid: ${r.invalid.length}`,`Selected: ${r.selected}`,`Mode: ${r.mode}`,`Types: ${typeLines.join(' / ')||'none'}`]},
    {heading:'History / Recovery',lines:[`Undo: ${r.undo}`,`Redo: ${r.redo}`,`Atomic modify edits: ${v210Runtime.atomicEdits}`,`Recovered runtime errors: ${v210Runtime.recoveredErrors}`,`Purged invalid objects: ${v210Runtime.purgedInvalid}`]},
    {heading:'Stabilized Commands',lines:['OFFSET / TRIM / EXTEND','JOIN / BREAK','FILLET / CHAMFER','Each completed geometry mutation is stored as one Undo step.','ESC clears pending command state without creating history.']},
    {heading:'Commands',lines:['`V210QA` or `STABILITYQA` opens this report.','`PURGEINVALID` removes invalid or zero-length geometry.','`RESETCADSTATE` clears transient command state.','`V2QA` remains available for platform-level status.']},
    {heading:'Scope',lines:['PosterLad remains paused.','UI shell dimensions and tool rail proportions are unchanged.','V2.10 prioritizes dependable daily CAD operations over new feature count.']}
  ]);log(`V210QA: ${r.objects} objects / ${r.invalid.length} invalid / ${r.undo} undo`)
}
__iCADRegisterCommandModule('v210CmdOriginal',function(raw){
  const text=String(raw||'').trim(),head=text.split(/\s+/)[0].toUpperCase();
  if(['V210QA','STABILITYQA','CORESTABILITYQA'].includes(head)){v210QaPanel();return}
  if(head==='PURGEINVALID'){return v210Atomic('PURGEINVALID',()=>v210PurgeInvalid(false))}
  if(['RESETCADSTATE','COMMANDRESET'].includes(head)){v210ResetCommandState();return}
  return __ICAD_CMD_PASS;});



/* V2.40 Modify Cross-Entity Stabilization */
let lastV240Report={curvePairs:0,curveIntersections:0,splitCurves:0,boundaries:0,openBoundaries:0,selfIntersections:0,projected:0,at:new Date().toISOString()};
function v240Lerp(a,b,t){return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}}
function v240EllipseSamples(o,n=144){
  const type=String(o?.type||'').toLowerCase();if(!['ellipse','ellipsearc'].includes(type)||!o.c)return[];
  const rx=Math.abs(Number(o.rx)||0),ry=Math.abs(Number(o.ry)||0);if(rx<=geometryTolerance||ry<=geometryTolerance)return[];
  const s=type==='ellipsearc'?Number(o.start??0):0,e=type==='ellipsearc'?Number(o.end??Math.PI*2):Math.PI*2;
  let span=e-s;if(type==='ellipsearc'&&span===0)span=Math.PI*2;const pts=[];
  for(let i=0;i<=n;i++){const a=s+span*i/n;pts.push({x:o.c.x+Math.cos(a)*rx,y:o.c.y+Math.sin(a)*ry})}return pts
}
function v240CatmullRom(p0,p1,p2,p3,t){const t2=t*t,t3=t2*t;return{x:.5*((2*p1.x)+(-p0.x+p2.x)*t+(2*p0.x-5*p1.x+4*p2.x-p3.x)*t2+(-p0.x+3*p1.x-3*p2.x+p3.x)*t3),y:.5*((2*p1.y)+(-p0.y+p2.y)*t+(2*p0.y-5*p1.y+4*p2.y-p3.y)*t2+(-p0.y+3*p1.y-3*p2.y+p3.y)*t3)}}
function v240SplineSamples(o,per=18){const pts=o?.pts||[];if(pts.length<2)return pts.map(p=>({...p}));const out=[];for(let i=0;i<pts.length-1;i++){const p0=pts[Math.max(0,i-1)],p1=pts[i],p2=pts[i+1],p3=pts[Math.min(pts.length-1,i+2)];for(let j=0;j<per;j++)out.push(v240CatmullRom(p0,p1,p2,p3,j/per))}out.push({...pts[pts.length-1]});return out}
function v240CurveSamples(o){const t=String(o?.type||'').toLowerCase();if(t==='ellipse'||t==='ellipsearc')return v240EllipseSamples(o);if(t==='spline')return v240SplineSamples(o);return null}
function v240AsPolyline(o){const pts=v240CurveSamples(o);return pts?{...o,type:'pline',pts}:o}
function v240EntityIntersections(a,b){
  const ca=v240CurveSamples(a),cb=v240CurveSamples(b);if(!ca&&!cb)return v230EntityIntersections(a,b);
  const aa=ca?{type:'pline',pts:ca}:a,bb=cb?{type:'pline',pts:cb}:b;
  const r=v230EntityIntersections(aa,bb);return {points:v230UniquePoints(r.points||[],Math.max(geometryTolerance*20,1e-4)),supported:r.supported,approximate:true}
}
function v240CurveAudit(scope='SELECTED'){const idx=v230ScopeIndices(scope);let pairs=0,supported=0,approximate=0,unsupported=0;const pts=[];for(let a=0;a<idx.length;a++)for(let b=a+1;b<idx.length;b++){pairs++;const r=v240EntityIntersections(objects[idx[a]],objects[idx[b]]);if(!r.supported)unsupported++;else{supported++;if(r.approximate)approximate++;pts.push(...r.points)}}const u=v230UniquePoints(pts,Math.max(geometryTolerance*20,1e-4));lastV240Report={...lastV240Report,curvePairs:pairs,curveIntersections:u.length,at:new Date().toISOString()};return{scope:String(scope).toUpperCase(),objects:idx.length,pairs,supported,approximate,unsupported,raw:pts.length,unique:u.length,points:u}}
function v240CurveQa(scope='SELECTED'){const r=v240CurveAudit(scope);showHelpPanel('iCAD V2.50 Curve Cross QA',[{heading:'Coverage',lines:[`Scope: ${r.scope}`,`Objects: ${r.objects}`,`Pairs: ${r.pairs}`,`Supported: ${r.supported}`,`Approximate ellipse/spline pairs: ${r.approximate}`,`Unsupported: ${r.unsupported}`,`Unique intersections: ${r.unique}`]},{heading:'V2.40 Kernel',lines:['Ellipse / Ellipse Arc sampled intersection solver','Spline sampled intersection solver','Projection to Line / Circle / Arc / Ellipse / Polyline / Spline','Curve split for Ellipse / Ellipse Arc / Spline','Closed boundary and self-intersection QA']},{heading:'Commands',lines:['CURVECROSSQA SELECTED|ALL','CURVEINTERSECTIONMARKS SELECTED|ALL','SPLITCURVES SELECTED|ALL','BOUNDARYQA SELECTED|ALL','PROJECTPOINT']},{heading:'Accuracy',lines:['Line / Circle / Arc remain exact where supported by V2.30.','Ellipse and spline intersections use controlled geometric sampling in V2.40.']}]);log(`CURVECROSSQA: ${r.unique} unique intersections / ${r.approximate} approximate pair(s)`)}
function v240CreateCurveMarks(scope='SELECTED'){const r=v240CurveAudit(scope);if(!r.points.length){log('CURVEINTERSECTIONMARKS: no intersections');return}historyPrepare('Curve Intersection Marks');ensureRecipeLayer('KERNEL_QA','#ffd660');for(const p of r.points)objects.push(applyDefaults({type:'point',p,layer:'KERNEL_QA',color:'#ffd660',source:'curve_kernel'}));historyCommit();draw();log(`CURVEINTERSECTIONMARKS: ${r.points.length} point(s)`)}
function v240NearestOnSegment(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,d=dx*dx+dy*dy;if(d<1e-18)return{x:a.x,y:a.y,t:0,d:dist(p,a)};let t=((p.x-a.x)*dx+(p.y-a.y)*dy)/d;t=Math.max(0,Math.min(1,t));const q={x:a.x+dx*t,y:a.y+dy*t};return{...q,t,d:dist(p,q)}}
function v240ProjectToObject(p,o){const t=String(o?.type||'').toLowerCase();let best=null;const take=q=>{if(q&&(!best||q.d<best.d))best=q};if(t==='line')take(v240NearestOnSegment(p,o.a,o.b));else if(t==='circle'){const a=Math.atan2(p.y-o.c.y,p.x-o.c.x);const q={x:o.c.x+Math.cos(a)*o.r,y:o.c.y+Math.sin(a)*o.r};take({...q,d:dist(p,q)})}else if(t==='arc'){const ad=arcData(o);if(ad){let a=Math.atan2(p.y-ad.c.y,p.x-ad.c.x),q={x:ad.c.x+Math.cos(a)*ad.r,y:ad.c.y+Math.sin(a)*ad.r};if(!angleOnArc(q,ad)){const ends=[o.a,o.b];q=dist(p,ends[0])<dist(p,ends[1])?ends[0]:ends[1]}take({...q,d:dist(p,q)})}}else{const pts=v240CurveSamples(o)||(o.pts||null);if(pts)for(let i=1;i<pts.length;i++)take(v240NearestOnSegment(p,pts[i-1],pts[i]));else for(const s of objSegments(o)||[])take(v240NearestOnSegment(p,s.a,s.b))}return best}
function v240ProjectSelected(){if(!selected.size){log('PROJECTPOINT: select one target object first');return}const i=[...selected][0],o=objects[i];if(!o){log('PROJECTPOINT: invalid target');return}const raw=prompt('Point to project: x,y','0,0');if(raw===null)return;const m=raw.split(',').map(Number);if(m.length<2||!m.every(Number.isFinite)){log('PROJECTPOINT: invalid x,y');return}const q=v240ProjectToObject({x:m[0],y:m[1]},o);if(!q){log('PROJECTPOINT: unsupported target');return}historyPrepare('Project Point');ensureRecipeLayer('KERNEL_QA','#76d476');objects.push(applyDefaults({type:'point',p:{x:q.x,y:q.y},layer:'KERNEL_QA',color:'#76d476',source:'projection'}));historyCommit();lastV240Report.projected++;draw();log(`PROJECTPOINT: ${q.x.toFixed(4)}, ${q.y.toFixed(4)} distance ${q.d.toFixed(4)}`)}
function v240SplitCurves(scope='SELECTED'){const targets=v230ScopeIndices(scope).filter(i=>['ellipse','ellipsearc','spline'].includes(String(objects[i]?.type||'').toLowerCase()));if(!targets.length){log('SPLITCURVES: no ellipse / ellipsearc / spline targets');return}historyPrepare('Split Curves');let changed=0,made=0;for(const i of [...targets].sort((a,b)=>b-a)){const o=objects[i],samples=v240CurveSamples(o);if(!samples||samples.length<3)continue;const hits=[];for(let j=0;j<objects.length;j++){if(j===i||!isObjectVisible(objects[j]))continue;const r=v240EntityIntersections(o,objects[j]);for(const p of r.points||[]){let best={k:-1,d:Infinity};for(let k=0;k<samples.length;k++){const d=dist(p,samples[k]);if(d<best.d)best={k,d}}if(best.k>1&&best.k<samples.length-2)hits.push(best.k)}}const cuts=[...new Set(hits)].sort((a,b)=>a-b);if(!cuts.length)continue;const bounds=[0,...cuts,samples.length-1],parts=[];for(let k=1;k<bounds.length;k++){const pts=samples.slice(bounds[k-1],bounds[k]+1);if(pts.length>1)parts.push(styledEntity(o,{type:'pline',pts}))}if(parts.length>1){objects.splice(i,1,...parts);changed++;made+=parts.length}}historyCommit();selected.clear();draw();lastV240Report.splitCurves=changed;log(`SPLITCURVES: ${changed} curve(s) split into ${made} polyline segment(s)`)}
function v240BoundaryInfo(o){const t=String(o?.type||'').toLowerCase();let pts=null,closed=false;if(t==='rect'||t==='circle'||t==='ellipse'||t==='region')closed=true;else if(t==='polygon')closed=true;else if(['pline','spline','boundary'].includes(t)){pts=v240CurveSamples(o)||o.pts||[];closed=pts.length>2&&dist(pts[0],pts[pts.length-1])<=Math.max(joinTolerance,geometryTolerance*10)}else if(t==='ellipsearc'||t==='arc')closed=false;if(!pts&&['polygon','boundary','region'].includes(t))pts=o.pts||[];let self=0;if(pts&&pts.length>3){for(let i=1;i<pts.length;i++)for(let j=i+2;j<pts.length;j++){if(i===1&&j===pts.length-1)continue;const p=lineInt(pts[i-1],pts[i],pts[j-1],pts[j],true,true);if(p)self++}}return{closed,self}}
function v240BoundaryQa(scope='SELECTED'){const idx=v230ScopeIndices(scope);let closed=0,open=0,self=0;const lines=[];for(const i of idx){const r=v240BoundaryInfo(objects[i]);if(r.closed)closed++;else open++;self+=r.self;if(r.self)lines.push(`#${i} ${objects[i].type}: ${r.self} self-intersection(s)`)}lastV240Report={...lastV240Report,boundaries:closed,openBoundaries:open,selfIntersections:self,at:new Date().toISOString()};showHelpPanel('iCAD V2.50 Boundary QA',[{heading:'Boundary Status',lines:[`Scope: ${String(scope).toUpperCase()}`,`Objects: ${idx.length}`,`Closed: ${closed}`,`Open: ${open}`,`Self intersections: ${self}`]},{heading:'Problem Objects',lines:lines.length?lines:['No self-intersections detected in sampled/polyline boundaries.']},{heading:'Use',lines:['Closed boundary detection supports RECT / CIRCLE / ELLIPSE / POLYGON / REGION.','Polyline / spline closure uses geometry tolerance.','Use this QA before HATCH / REGION / Auto Drawing cleanup.']}]);log(`BOUNDARYQA: closed ${closed}, open ${open}, self ${self}`)}
function v240Qa(){const c=v240CurveAudit('SELECTED'),g=typeof geometryAudit==='function'?geometryAudit():geometryQaReport();showHelpPanel('iCAD V2.50 Modify Cross-Entity Stabilization',[{heading:'Curve Kernel',lines:[`Pairs: ${c.pairs}`,`Unique intersections: ${c.unique}`,`Approximate pairs: ${c.approximate}`,`Unsupported: ${c.unsupported}`]},{heading:'Geometry',lines:[`Objects: ${objects.length}`,`Invalid: ${g.invalid||0}`,`Undo: ${undoStack.length}`,`Split curves: ${lastV240Report.splitCurves}`,`Projected points: ${lastV240Report.projected}`]},{heading:'Completed in V2.40',lines:['Ellipse and Ellipse Arc intersection coverage','Spline sampled intersection coverage','Projection utilities','Curve splitting','Closed boundary and self-intersection QA']},{heading:'Next',lines:['Modify cross-entity regression with ellipse/spline.','Selection grip editing and remaining OSNAP modes.','DXF ellipse/spline/text/block mapping.']}]);log('V240QA complete')}
__iCADRegisterCommandModule('v240CmdOriginal',function(raw){const text=String(raw||'').trim(),parts=text.split(/\s+/),head=(parts[0]||'').toUpperCase(),arg=(parts[1]||'SELECTED').toUpperCase();if(['V240QA','KERNEL240QA'].includes(head)){v240Qa();return}if(['CURVECROSSQA','ELLIPSECROSSQA','SPLINECROSSQA'].includes(head)){v240CurveQa(arg);return}if(['CURVEINTERSECTIONMARKS','CURVEMARKS'].includes(head)){v240CreateCurveMarks(arg);return}if(['SPLITCURVES','SPLITELLIPSE','SPLITSPLINE'].includes(head)){v240SplitCurves(arg);return}if(['BOUNDARYQA','CLOSEDBOUNDARYQA'].includes(head)){v240BoundaryQa(arg);return}if(['PROJECTPOINT','PROJECTQA'].includes(head)){v240ProjectSelected();return}return __ICAD_CMD_PASS;});

function toggle(k){const key=String(k||'').toUpperCase();flags[key]=!flags[key];if(key==='ORTHO'&&flags.ORTHO)flags.POLAR=false;if(key==='POLAR'&&flags.POLAR)flags.ORTHO=false;if(key==='OSNAP'&&flags.OSNAP)osnapMode='PERSISTENT';if(key==='OTRACK'&&!flags.OTRACK)draftingClearTransient('otrack-off');updateStatusToggles();saveCadTrackingSettings();if(['GRID','SNAP','ORTHO'].includes(key))window.__iCAD_DOCUMENT_MANAGER_V01__?.markDirty?.('drafting-setting-'+key.toLowerCase());draw();log(`${key}: ${flags[key]?'ON':'OFF'}`)}
function initCadStatusButtons(){loadCadTrackingSettings();updateStatusToggles();['GRID','SNAP','ORTHO','POLAR','OSNAP','OTRACK'].forEach(k=>{const el=$('#'+k);if(el)el.onclick=()=>toggle(k)});const os=$('#OSNAP');if(os)os.addEventListener('contextmenu',openOsnapPanel);const po=$('#POLAR');if(po)po.addEventListener('contextmenu',e=>{e.preventDefault();const v=prompt('Polar angle increment',String(polarSettings.angle||45));if(v!==null){const n=parseFloat(v);if(Number.isFinite(n)&&n>0){polarSettings.angle=n;if(!flags.POLAR)toggle('POLAR');else if(flags.ORTHO)toggle('ORTHO');else{updateStatusToggles();saveCadTrackingSettings();draw()}log('POLAR angle: '+n+'°')}}});document.addEventListener('click',e=>{if(osnapPanel&&osnapPanel.style.display==='block'&&!e.target.closest('.osnap-panel')&&!e.target.closest('#OSNAP'))closeOsnapPanel()});}
initCadStatusButtons();
initChromeControls();
$('#TAB_MODEL')?.addEventListener('click',switchToModelSpace);
$('#TAB_LAYOUT')?.addEventListener('click',()=>switchToLayoutSpace(true));
$('#TAB_ADD_LAYOUT')?.addEventListener('click',()=>handleLayoutCommand(['NEW','Layout'+(layoutNames().length+1)]));
ensureDefaultViewport();updateSpaceTabs();
startAutosaveTimer();
resize();setMode('SELECT');draw();checkAutosaveOnStartup();

/* V2.40 Modify Cross-Entity Stabilization. PosterLad remains paused. */


/* V2.50 Modify Cross-Entity Stabilization */
let lastV250Report={converted:0,normalized:0,invalid:0,scope:'SELECTED'};
function v250Scope(scope='SELECTED'){
  const s=String(scope||'SELECTED').toUpperCase();
  if(s==='ALL') return objects.map((_,i)=>i).filter(i=>isObjectVisible(objects[i]));
  return [...selected].filter(i=>objects[i]&&isObjectVisible(objects[i]));
}
function v250EntityFamily(o){
  const t=String(o?.type||'').toLowerCase();
  if(['line','pline','polyline','polygon','rect','rectangle'].includes(t))return 'LINEAR';
  if(['circle','arc'].includes(t))return 'CIRCULAR';
  if(['ellipse','ellipsearc'].includes(t))return 'ELLIPTIC';
  if(t==='spline')return 'SPLINE';
  return 'OTHER';
}
function v250ModifyCapability(o){
  const f=v250EntityFamily(o);
  const base={MOVE:true,COPY:true,ROTATE:true,SCALE:true,MIRROR:true,ERASE:true};
  if(f==='LINEAR')return {...base,OFFSET:true,TRIM:true,EXTEND:true,JOIN:true,BREAK:true,FILLET:true,CHAMFER:true,STRETCH:true};
  if(f==='CIRCULAR')return {...base,OFFSET:true,TRIM:true,EXTEND:f==='CIRCULAR',JOIN:false,BREAK:true,FILLET:false,CHAMFER:false,STRETCH:false};
  if(f==='ELLIPTIC')return {...base,OFFSET:false,TRIM:'APPROX',EXTEND:false,JOIN:false,BREAK:'APPROX',FILLET:false,CHAMFER:false,STRETCH:false};
  if(f==='SPLINE')return {...base,OFFSET:false,TRIM:'APPROX',EXTEND:false,JOIN:false,BREAK:'APPROX',FILLET:false,CHAMFER:false,STRETCH:false};
  return {...base,OFFSET:false,TRIM:false,EXTEND:false,JOIN:false,BREAK:false,FILLET:false,CHAMFER:false,STRETCH:false};
}
function v250ModifyAudit(scope='SELECTED'){
  const ids=v250Scope(scope), types={}, families={}, capability={}; let invalid=0;
  for(const i of ids){const o=objects[i],t=String(o?.type||'unknown').toUpperCase(),f=v250EntityFamily(o);types[t]=(types[t]||0)+1;families[f]=(families[f]||0)+1;if(typeof objectInvalidReason==='function'&&objectInvalidReason(o))invalid++;const c=v250ModifyCapability(o);for(const [k,v] of Object.entries(c)){const key=k+':'+String(v);capability[key]=(capability[key]||0)+1}}
  return {scope:String(scope).toUpperCase(),count:ids.length,types,families,capability,invalid};
}
function v250NormalizeObject(o){
  if(!o)return o; const n=cloneObj(o),t=String(n.type||'').toLowerCase();
  if((t==='pline'||t==='polyline'||t==='polygon')&&Array.isArray(n.pts)){
    const pts=[]; for(const p of n.pts){if(!p||!Number.isFinite(+p.x)||!Number.isFinite(+p.y))continue;const q={x:+p.x,y:+p.y};if(!pts.length||dist(q,pts[pts.length-1])>geometryTolerance)pts.push(q)}
    if(pts.length>2){let changed=true;while(changed&&pts.length>2){changed=false;for(let i=1;i<pts.length-1;i++){const a=pts[i-1],b=pts[i],c=pts[i+1],cross=Math.abs((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x));if(cross<=geometryTolerance){pts.splice(i,1);changed=true;break}}}}
    n.pts=pts;
  }
  if(t==='circle')n.r=Math.abs(Number(n.r)||0);
  if(t==='arc'){n.r=Math.abs(Number(n.r)||0);if(Number.isFinite(+n.a0))n.a0=+n.a0;if(Number.isFinite(+n.a1))n.a1=+n.a1}
  if(['ellipse','ellipsearc'].includes(t)){n.rx=Math.abs(Number(n.rx)||Number(n.r1)||0);n.ry=Math.abs(Number(n.ry)||Number(n.r2)||0)}
  return n;
}
function v250PrepareModify(scope='SELECTED'){
  const ids=v250Scope(scope); if(!ids.length){log('PREPAREMODIFY: no objects');return}
  historyPrepare('Prepare Modify'); let normalized=0,converted=0; const replacements=[];
  for(const i of ids){const o=objects[i],t=String(o?.type||'').toLowerCase();if(['ellipse','ellipsearc','spline'].includes(t)){const pts=v240CurveSamples(o);if(pts&&pts.length>1){replacements.push([i,styledEntity(o,{type:'pline',pts,closed:t==='ellipse'})]);converted++}}else{const n=v250NormalizeObject(o);if(JSON.stringify(n)!==JSON.stringify(o)){replacements.push([i,n]);normalized++}}}
  for(const [i,n] of replacements)objects[i]=n; historyCommit(); draw(); lastV250Report={converted,normalized,invalid:0,scope:String(scope).toUpperCase()};
  log(`PREPAREMODIFY: converted ${converted}, normalized ${normalized}`);
}
function v250PurgeAndNormalize(scope='ALL'){
  const ids=new Set(v250Scope(scope)); if(!ids.size){log('MODIFYREPAIR: no objects');return}historyPrepare('Modify Repair');let normalized=0,invalid=0;const next=[];
  for(let i=0;i<objects.length;i++){let o=objects[i];if(ids.has(i)){o=v250NormalizeObject(o);normalized++;if(typeof objectInvalidReason==='function'&&objectInvalidReason(o)){invalid++;continue}}next.push(o)}objects=next;selected.clear();historyCommit();draw();lastV250Report={converted:0,normalized,invalid,scope:String(scope).toUpperCase()};log(`MODIFYREPAIR: normalized ${normalized}, removed ${invalid}`)
}
function v250Qa(scope='SELECTED'){
  const r=v250ModifyAudit(scope); const fam=Object.entries(r.families).map(([k,v])=>`${k}: ${v}`);const typ=Object.entries(r.types).map(([k,v])=>`${k}: ${v}`);
  showHelpPanel('iCAD V2.50 Modify Cross-Entity QA',[{heading:'Selection',lines:[`Scope: ${r.scope}`,`Objects: ${r.count}`,`Invalid: ${r.invalid}`,...fam]},{heading:'Entity Types',lines:typ.length?typ:['None']},{heading:'Interoperability',lines:['Linear and circular entities use native modify paths.','Ellipse / Ellipse Arc / Spline can be explicitly converted to editable polylines with PREPAREMODIFY.','Conversion is transactional and can be undone once.','No silent conversion occurs during normal commands.']},{heading:'Commands',lines:['MODCROSSQA SELECTED|ALL','PREPAREMODIFY SELECTED|ALL','MODIFYREPAIR SELECTED|ALL','V250QA']},{heading:'Last Repair',lines:[`Converted: ${lastV250Report.converted}`,`Normalized: ${lastV250Report.normalized}`,`Removed invalid: ${lastV250Report.invalid}`]}]);log('V250QA complete')
}
__iCADRegisterCommandModule('v250CmdOriginal',function(raw){const text=String(raw||'').trim(),parts=text.split(/\s+/),head=(parts[0]||'').toUpperCase(),arg=(parts[1]||'SELECTED').toUpperCase();if(['V250QA','MODSTABILITYQA'].includes(head)){v250Qa(arg);return}if(['MODCROSSQA','MODIFYCROSSQA'].includes(head)){v250Qa(arg);return}if(['PREPAREMODIFY','CURVETOPLINE'].includes(head)){v250PrepareModify(arg);return}if(['MODIFYREPAIR','NORMALIZEMODIFY'].includes(head)){v250PurgeAndNormalize(arg);return}return __ICAD_CMD_PASS;});

