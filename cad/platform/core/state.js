// iCAD shared state (S), overridable-function registry (R), and shared
// module globals (G). S: let/var bindings assigned across files. R: functions
// replaced/wrapped across files. G: plain top-level declarations of migrated
// modules that other modules read (registered by their declaring module;
// routing through G avoids circular imports and preserves load order).
export const S = {};
export const R = {};
export const G = {};
