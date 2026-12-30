
(()=>{
  __iCADInputRouter.register('viewport-frame-esc-v011712',e=>{
    if(e.key!=='Escape')return;
    if(currentSpace==='LAYOUT'&&!viewportEdit){
      if(viewportGripDrag){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();cancelViewportGripEdit();return;}
      if(selectedViewportIndex>=0){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();selectedViewportIndex=-1;selected.clear();draw();log('ESC: viewport selection cleared');return;}
    }
  },'capture',1200);
})();
