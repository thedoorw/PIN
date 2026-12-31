(function(global){
'use strict';
const P={VERSION:'RECPageLayoutDetector/1.0',A4_RATIO:210/297};
const round=v=>Math.round(v*10000)/10000;
P.detect=function(width,height,opts={}){
 width=Math.max(1,+width||1);height=Math.max(1,+height||1);
 const portrait=height>=width,ratio=Math.min(width,height)/Math.max(width,height),error=Math.abs(ratio-P.A4_RATIO)/P.A4_RATIO;
 const margin=Math.max(6,Math.round(Math.min(width,height)*(opts.marginRatio||0.018)));
 const arm=Math.max(14,Math.round(Math.min(width,height)*(opts.armRatio||0.055)));
 const boundary={x:margin,y:margin,width:Math.max(1,width-margin*2),height:Math.max(1,height-margin*2)};
 const x1=boundary.x,y1=boundary.y,x2=boundary.x+boundary.width,y2=boundary.y+boundary.height;
 const cornerMarks=[
  {corner:'top-left',points:[[x1+arm,y1],[x1,y1],[x1,y1+arm]]},
  {corner:'top-right',points:[[x2-arm,y1],[x2,y1],[x2,y1+arm]]},
  {corner:'bottom-left',points:[[x1,y2-arm],[x1,y2],[x1+arm,y2]]},
  {corner:'bottom-right',points:[[x2-arm,y2],[x2,y2],[x2,y2-arm]]}
 ];
 const isA4=portrait&&error<=(opts.tolerance||0.055);
 return{version:P.VERSION,pageFormat:isA4?'A4':'CUSTOM',orientation:portrait?'PORTRAIT':'LANDSCAPE',status:isA4?'DETECTED':'REFERENCE_ONLY',confidence:round(Math.max(0,1-error/0.12)*(portrait?1:.65)),aspectRatio:round(width/height),a4Ratio:round(P.A4_RATIO),ratioError:round(error),pageBoundary:boundary,cornerMarks,display:{enabled:true,style:'four-corner-L',includeInGeometry:false,includeInRecipeObjects:false}};
};
P.draw=function(ctx,layout,opts={}){
 if(!ctx||!layout?.display?.enabled)return;
 ctx.save();ctx.strokeStyle=opts.strokeStyle||'#58a6ff';ctx.lineWidth=opts.lineWidth||Math.max(2,Math.round(Math.min(ctx.canvas.width,ctx.canvas.height)/350));ctx.globalAlpha=opts.alpha||.92;ctx.lineCap='square';
 for(const mark of layout.cornerMarks||[]){const p=mark.points||[];if(p.length<3)continue;ctx.beginPath();ctx.moveTo(p[0][0],p[0][1]);ctx.lineTo(p[1][0],p[1][1]);ctx.lineTo(p[2][0],p[2][1]);ctx.stroke();}
 ctx.restore();
};
global.RECPageLayoutDetector=P;
})(window);
