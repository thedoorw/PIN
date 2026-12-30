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
