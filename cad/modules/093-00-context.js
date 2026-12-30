// 093 command-interaction context (split of 093-command-interaction-v01.js).
// CI is the module-local registry: forward references and mutable session
// state route through it (same pattern as the core C registry), backward
// references use named imports. Parts evaluate in original statement order.
// The original IIFE early-return guards live here as `active`: when false,
// every part's executable statements are skipped, declarations are inert.
export const CI = {};
export const core = window.__iCAD_CORE_V1__;
export const commandEl = document.querySelector('.command');
export const historyEl = document.getElementById('history');
export const inputEl = document.getElementById('cmd');
export const historyToggle = document.getElementById('COMMAND_HISTORY_TOGGLE');
export let active = true;
if (window.__iCAD_COMMAND_INTERACTION_V05__) active = false;
else if (!core?.command?.register || !core?.mode?.after || !core?.input?.registerKeydown) {
  console.error('[iCAD Command Interaction] Core Bus unavailable');
  active = false;
} else if (!commandEl || !historyEl || !inputEl) {
  console.error('[iCAD Command Interaction] Command Line DOM unavailable');
  active = false;
}
