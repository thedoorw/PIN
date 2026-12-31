import {createRequire} from 'module';
const require=createRequire(import.meta.url);
const G=require('../preview/rec/runtime/geometry_replacement_engine.js');
const L=require('../preview/rec/runtime/layer_component_engine.js');
const {cases}=require('../preview/rec/selftest/proxy-cases.js');
for(const c of cases){
 if(!c.shapes.length) continue;
 const contours=c.shapes.map(s=>({fill:s.fill,points:s.points.map(p=>({x:Math.round(p.x),y:Math.round(p.y)}))}));
 const shapes=G.replaceContours(contours).shapes;
 const {components,summary}=L.groupShapes(shapes);
 console.log(c.name.padEnd(12),summary.shapeCount,'shapes ->',summary.componentCount,'components',JSON.stringify(summary.kindCounts));
 for(const comp of components) console.log('  ',comp.id,comp.kind,comp.memberIds.join(','),JSON.stringify(comp.evidence).slice(0,90));
 // rearrangement: move first component, scale second, recolor/hide checks
 const before=L.applyComponents(shapes,components);
 components[0].transform.dx=40; components[0].transform.dy=-20;
 if(components[1]){components[1].transform.scale=1.5;components[1].transform.rotateDeg=15;components[1].transform.fill='#2456a6';}
 const after=L.applyComponents(shapes,components);
 const moved=after.find(s=>s.componentId===components[0].id);
 console.log('   rearrange:',before.length,'->',after.length,'first bbox x',before[0].bbox?.x,'->',moved.bbox?.x);
 components[0].transform.hidden=true;
 console.log('   hide:',L.applyComponents(shapes,components).length,'shapes remain');
 const dup=L.duplicateComponent(components[components.length-1],'layer-dup');
 console.log('   duplicate:',dup.id,'dx',dup.transform.dx);
}
