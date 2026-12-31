// REC v0.1-整合 ES module entry (full ESM chain)
import Geometry from './rec-current-geometry.mjs';
import Layer from './rec-current-layer.mjs';
import Composition from './rec-current-composition.mjs';
import Adapter from './rec-engine-adapter.mjs';
import AnalysisState from './analysis-state.mjs';
export { Geometry, Layer, Composition, Adapter, AnalysisState };
export const analyzeContours = Adapter.analyzeContours;
export const lowConfidence = Adapter.lowConfidence;
export const adjudicate = Adapter.adjudicate;
export default Adapter;
