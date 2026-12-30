// 093 command interaction barrel (split 2026-12-30).
// Parts evaluate in the original IIFE statement order. Forward references
// and mutable session state route through the CI registry and the guard
// `active` flag in 093-00-context.js; backward references are named imports.
import './093-01-shell-options.js';
import './093-02-prompt-session.js';
import './093-03-dim-draw-offset.js';
import './093-04-trim-modify.js';
import './093-05-hatch-selection-draw.js';
import './093-06-dispatch-accept.js';
import './093-07-dispatch-submit.js';
import './093-08-input-register.js';
