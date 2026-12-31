/**
 * @file iCAD entry point (ES module).
 *
 * Load-order contract: imports execute in the original classic-script
 * sequence — core barrel first (installs state S, registry R, globals G,
 * core-internal C and the public window API), then every module in the
 * order the single-file build used. Do not reorder: later modules wrap
 * registry entries (R) installed by earlier ones.
 *
 * The startup gate stays a classic script in index.html: it must hide
 * the UI before first paint, and module scripts are deferred.
 */
// iCAD main entry (ES module). Imports execute in original load order:
// core first, then every module in the sequence the classic scripts used.
// The startup gate stays a classic script in index.html: it must hide the
// UI before first paint, and module scripts are deferred by definition.
import './platform/core/core.js';
import './modules/005-poster-native-grammar-registry-047.js';
import './modules/006-workspace-stabilization-v310.js';
import './modules/008-acad-alignment-1.js';
import './modules/010-acad-alignment-2.js';
import './modules/012-acad-alignment-completion.js';
import './modules/013-auto-drawing-recipe-sdk.js';
import './modules/015-alignment-dxf-pass.js';
import './modules/017-osnap-context-fix.js';
import './modules/019-professional-global-pass.js';
import './modules/021-selection-core-pass.js';
import './modules/022-geometry-options-pass1.js';
import './modules/023-m2-polyline-mixed-corners.js';
import './ui/025-u1-property-toolbar.js';
import './modules/026-a1-text-annotation.js'; // barrel: 026-01..03 in original order
import './modules/027-c1-core-closure.js';
import './modules/028-ad1-completion.js';
import './modules/029-f1-professional-fill.js';
import './ui/031-ui-polish-v1-v17.js';
import './modules/062-r2-raster-reference.js';
import './modules/063-r3-ra-recipe-v11-compatibility.js';
import './ui/065-ui-polish-v18-v20.js';
import './ui/070-bottom-command-history-r4.js';
import './ui/073-statusbar-controls-v02.js';
import './platform/074-core-architecture-consolidation-v2.js';
import './ui/077-custom-toolbar-v01.js';
import './modules/078-viewport-grip-v011712.js';
import './ui/084-v011715-property-dropdown-renderer.js';
import './modules/085-dxf-workfile-phase1.js';
import './ui/087-title-fullscreen-exit-v01.js';
import './modules/089-multi-document-window-v02.js';
import './modules/090-hatch-revcloud-v04-engine.js';
import './modules/091-curve-geometry-v05.js';
import './modules/093-command-interaction-v01.js'; // barrel: 093-01..08 in original order
import './modules/094-object-management-v01.js';
import './modules/095-block-attribute-v01.js';
import './modules/096-block-core-v01.js';
import './modules/097-annotation-v01.js';
import './modules/099-document-navigation-v01.js';
import './modules/101-layout-paper-space-v01.js';
import './modules/103-plot-print-page-setup-v01.js';
import './modules/105-drafting-precision-v01.js';
import './modules/106-inquiry-measure-v01.js';
import './modules/107-block-attribute-management-v01.js';
import './modules/108-explode-core-autocad-alignment-v01.js';
import './platform/109-breakpoint-canonical-entry-v01.js';
import './platform/110-drawing-geometry-cleanup-preruntime-v01.js';
import './platform/111-command-alias-reconciliation-v01.js';
import './platform/112-quick-properties-preruntime-v01.js';
import './modules/113-dwg-libredwg-bridge.js'; // DWG read-only import (LibreDWG WASM lazy worker)
import './modules/114-dxf-boundaries.js'; // *D dimension blocks + custom LTYPE patterns
import './modules/115-keyboard-accessibility-v01.js'; // clipboard/F-keys/menubar/canvas/modal focus (appendix 19)
