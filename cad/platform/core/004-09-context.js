// 004-09 render-input context.
// Module-local registry: forward references and mutable declarations route
// through it; backward references use named imports. Parts evaluate in
// original statement order via the barrel.
export const RI = {};
