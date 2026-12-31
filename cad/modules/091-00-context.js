// 091 curve-geometry context (split of 091-curve-geometry-v05.js).
// CG is the module-local registry: forward references and mutable state
// route through it; backward references use named imports. The original
// IIFE early-return guard lives here as `active`.
export const CG = {};
export const active = !window.__iCAD_CURVE_GEOMETRY_V05__;
