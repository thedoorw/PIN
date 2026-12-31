// Barrel for 004-08-viewport-layout.js split into ordered parts (health close-out).
// Forward/mutable references route through VL; backward references are named imports.

import './004-08a-viewport-panels.js';
import './004-08b-paper-render-help.js';
export {
  colorToRgbValue,
  getTitleFields,
  grayFromColor,
  handleLayoutCommand,
  isBadPoint,
  layerObjectCounts,
  makeViewport,
  plotLineweight,
  plotStrokeColor,
  rgbHex,
  titleFieldsInfo,
  titleTextForField
}
from './004-08a-viewport-panels.js';
export {
  __iCADBaseDraw,
  areaAtPoint,
  cleanPolylinePoints,
  cloneObjectTransformed,
  drawExportPlotMarks,
  drawGuideRect,
  drawPaperArtboard,
  drawPaperGrid,
  geometryQaReport,
  measureAtPoint,
  paperExportSpec,
  paperRasterCanvas,
  parseRasterArgs,
  pathForObj,
  polygonArea,
  polylineLength,
  renderPaperLayoutForExport,
  showHelpPanel
}
from './004-08b-paper-render-help.js';
