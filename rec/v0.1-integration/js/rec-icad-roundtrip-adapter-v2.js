(function(global){
'use strict';
const VERSION='2.0.0';
const errors=[];

const api={version:VERSION,status:'VALIDATION REQUIRED',errors,featureFlag:'ultimateOptimization',
createEnvelope(recipe){return{kind:'rec-icad-roundtrip-envelope',version:'2.0',recipe,expected:{editable:true,sourcePixelIsolation:true},status:'UNAVAILABLE',errors:[]};},validateResult(r){return{status:r?.imported&&r?.editable?'PASS':'FAIL',errors:r?.errors||[]};}
};
Object.freeze(api);
global.RECICADRoundtripAdapterV2=api;
})(window);
