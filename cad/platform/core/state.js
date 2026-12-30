// iCAD shared state (S), overridable-function registry (R), and shared
// module globals (G). S: let/var bindings assigned across files. R: functions
// replaced/wrapped across files. G: plain top-level declarations of migrated
// modules that other modules read (registered by their declaring module;
// routing through G avoids circular imports and preserves load order).
export const S = {};
export const R = {};
export const G = {};
// C: core-internal registry for forward references between core sub-modules
// (004-01..004-10), cross-chunk assignments, and window-bridge setters.
// Unlike R it is never wrapped by external modules, preserving the bare
// identifier semantics of the former single core module.
export const C = {};
