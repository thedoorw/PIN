(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];
if(!global.RECSVGExporterV2) errors.push('missing dependency: RECSVGExporterV2');
const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
createRequest(scene,opts={}){return{kind:'rec-pdf-export-request',version:'1.0',sceneHash:opts.sceneHash||null,page:scene.document,svg:global.RECSVGExporterV2.export(scene),status:'UNAVAILABLE',reason:'PDF renderer adapter requires external environment'};}
};
Object.freeze(api);
global.RECPDFExportAdapter=api;
})(window);
