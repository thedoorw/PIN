// 026 A1/D1 module-local registry (split of 026-a1-text-annotation.js).
// Forward references and reassigned functions route through AX, the same
// pattern as the core C registry: parts evaluate in original order,
// backward references use named imports. Never wrapped externally.
export const AX = {};
