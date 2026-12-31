// Ambient declarations for the CAD preview (type checking only; this
// file emits nothing and is never loaded by the browser).
//
// Window: the public __iCAD*/iCAD* API surface installed by modules on
// window (see state.js header). Each entry is `any` because module
// APIs are plain objects whose shape is owned by the installing
// module; declaring the names here is what lets tsc verify that
// window.X references at least use a name some module actually
// installs (a typo'd name still errors).
interface Window {
  __ICAD_DXF_WORKFILE_V1__: any;
  __iCADRegisterTopbarEnsure: any;
  __iCADTopbarEnsurePipeline: any;
  __iCAD_A1__: any;
  __iCAD_AD1__: any;
  __iCAD_AD_V1_LAST_QA__: any;
  __iCAD_ALIGNMENT_DXF_PASS__: any;
  __iCAD_ANNOTATION_V01__: any;
  __iCAD_ARRAY_V01__: any;
  __iCAD_AUTOSNAP_MAGNET_V01__: any;
  __iCAD_A_CLASS_ADAPTER_V1__: any;
  __iCAD_BLOCK_ATTRIBUTE_MANAGEMENT_V01__: any;
  __iCAD_BLOCK_ATTRIBUTE_V01__: any;
  __iCAD_BLOCK_CORE_V01__: any;
  __iCAD_BLOCK_SERVICE_V01__: any;
  __iCAD_BOTTOM_COMMAND_HISTORY_R4__: any;
  __iCAD_C1__: any;
  __iCAD_COMMAND_ALIAS_RECONCILIATION_V01__: any;
  __iCAD_COMMAND_INTERACTION_ARRAY_V01__: any;
  __iCAD_COMMAND_INTERACTION_V01__: any;
  __iCAD_COMMAND_INTERACTION_V02__: any;
  __iCAD_COMMAND_INTERACTION_V03__: any;
  __iCAD_COMMAND_INTERACTION_V04__: any;
  __iCAD_COMMAND_INTERACTION_V05__: any;
  __iCAD_CORE_V1__: any;
  __iCAD_CURVE_GEOMETRY_V05__: any;
  __iCAD_CUSTOM_TOOLBAR_V01__: any;
  __iCAD_DIMENSION_V01__: any;
  __iCAD_DOCUMENT_MANAGER_V01__: any;
  __iCAD_DOCUMENT_MANAGER_V02__: any;
  __iCAD_DOCUMENT_NAVIGATION_LAST_GATE__: any;
  __iCAD_DOCUMENT_NAVIGATION_V01__: any;
  __iCAD_DRAFTING_PRECISION_V01__: any;
  __iCAD_DRAWING_GEOMETRY_CLEANUP_PRERUNTIME_V01__: any;
  __iCAD_DXF_BOUNDARIES_V01__: any;
  __iCAD_DXF_DIM_STYLE_TABLE_V01__: any;
  __iCAD_DXF_PROPERTY_CODES_V01__: any;
  __iCAD_DXF_TEXT_STYLE_TABLE_V01__: any;
  __iCAD_EFFECTIVE_PROPERTY_RESOLVER__: any;
  __iCAD_ERROR_CHANNEL_V1__: any;
  __iCAD_EXPLODE_CORE_V01__: any;
  __iCAD_EXPLODE_LAST_REPORT__: any;
  __iCAD_F1_LAST_REPORT__: any;
  __iCAD_F1__: any;
  __iCAD_FILE_DRAWING_LIFECYCLE_V01__: any;
  __iCAD_GEOMETRY_OPTIONS__: any;
  __iCAD_HATCH_REVCLOUD_V04__: any;
  __iCAD_ICON_REGISTRY_V1__: any;
  __iCAD_INPUT_ROUTER_V1__: any;
  __iCAD_INQUIRY_MEASURE_V01__: any;
  __iCAD_KEYBOARD_V01__: any;
  __iCAD_LAYER_SERVICE_V01__: any;
  __iCAD_LAYOUT_LAST_GATE__: any;
  __iCAD_LAYOUT_PAPER_SPACE_V01__: any;
  __iCAD_LEGACY_COMMAND_REGISTRY__: any;
  __iCAD_LEGACY_DRAW_REGISTRY__: any;
  __iCAD_LEGACY_MODE_REGISTRY__: any;
  __iCAD_M1__: any;
  __iCAD_M2__: any;
  __iCAD_MENU_LIFECYCLE_V1__: any;
  __iCAD_MODIFY_SYSTEM_STATE__: any;
  __iCAD_OBJECT_MANAGEMENT_LAST_GATE__: any;
  __iCAD_OBJECT_MANAGEMENT_V01__: any;
  __iCAD_OSNAP_CONTEXT_FIX__: any;
  __iCAD_OSNAP_OVERRIDE_PERSISTENCE_STATE__: any;
  __iCAD_P1__: any;
  __iCAD_PARSE_DXF_LAYER_TABLE_V01__: any;
  __iCAD_PLOT_LAST_FAST_GATE__: any;
  __iCAD_PLOT_LAST_FEATURE_GATE__: any;
  __iCAD_PLOT_LAST_OUTPUT_INVARIANT__: any;
  __iCAD_PLOT_LAST_PREVIEW_INVARIANT__: any;
  __iCAD_PLOT_PRINT_PAGE_SETUP_V01__: any;
  __iCAD_PROFESSIONAL_PASS__: any;
  __iCAD_PROPERTIES_ADAPTER_V01__: any;
  __iCAD_PROPERTY_DROPDOWN_V011715__: any;
  __iCAD_QUICK_PROPERTIES_PRERUNTIME_V01__: any;
  __iCAD_R2_RASTER_REFERENCE__: any;
  __iCAD_R3_RA_RECIPE_V11_LAST_QA__: any;
  __iCAD_R3_RA_RECIPE_V11__: any;
  __iCAD_SELECTION_CORE__: any;
  __iCAD_STATUSBAR_CONTROLS_V02__: any;
  __iCAD_STATUSBAR_ICON_PATCH_V01__: any;
  __iCAD_SYSTEM_ICON_OVERRIDE_V01__: any;
  __iCAD_TABLE_V01__: any;
  __iCAD_TOP_RENDERER_REGISTRY__: any;
  __iCAD_U1__: any;
  __iCAD_UI11_ICON_REGISTRY__: any;
  __iCAD_UI_PIPELINE_V1__: any;
  __iCAD_UI_POLISH_V10__: any;
  __iCAD_UI_POLISH_V11__: any;
  __iCAD_UI_POLISH_V13__: any;
  __iCAD_UI_POLISH_V14__: any;
  __iCAD_UI_POLISH_V15__: any;
  __iCAD_UI_POLISH_V16__: any;
  __iCAD_UI_POLISH_V17__: any;
  __iCAD_UI_POLISH_V18__: any;
  __iCAD_UI_POLISH_V19__: any;
  __iCAD_UI_POLISH_V1__: any;
  __iCAD_UI_POLISH_V20__: any;
  __iCAD_UI_POLISH_V2__: any;
  __iCAD_UI_POLISH_V3__: any;
  __iCAD_UI_POLISH_V4__: any;
  __iCAD_UI_POLISH_V5__: any;
  __iCAD_UI_POLISH_V6__: any;
  __iCAD_UI_POLISH_V7__: any;
  __iCAD_UI_POLISH_V8__: any;
  __iCAD_UI_POLISH_V9__: any;
  __iCAD_UI_STARTUP_GATE_V2__: any;
  __iCAD_V310_LAST_REPORT__: any;
  __iCAD_V310_QA__: any;
  __iCAD_V312_ALIGNMENT_QA__: any;
  __iCAD_V312_LAST_REPORT__: any;
  __iCAD_V313_ALIGNMENT_QA__: any;
  __iCAD_V313_LAST_REPORT__: any;
  __iCAD_V31_ALIGNMENT_QA__: any;
  __iCAD_V31_LAST_REPORT__: any;
  __iCAD_VIEW_REGEN_V01__: any;
  __iCAD_WINDOW_CONTROLS_V01__: any;
  iCADAutoDrawing: any;
  iCADAutoDrawingSDK: any;
  iCADDwgBridge: any;
  showOpenFilePicker: any;
  showSaveFilePicker: any;
}

// Optional global hooks: typeof-guarded extension points with no
// in-tree implementation. Declared as possibly-undefined so the
// `typeof X === 'function'` guards type-check with their existing
// fallback semantics unchanged.
declare const geometryAudit: ((...args: any[]) => any) | undefined;
declare const clearCadTrackingState: ((...args: any[]) => any) | undefined;
declare const objectInvalidReason: ((...args: any[]) => any) | undefined;
declare const session: any;

// Chrome-only performance.memory (call sites guard with ?.).
interface Performance {
  memory?: any;
}

// ---------------------------------------------------------------------------
// DOM narrowing (tsc checkJs): querySelector/getElementById/event.target
// yield Element/EventTarget/Event, but this codebase's DOM is built by
// its own modules, so the element/event kind at each site is known to the
// author and not recoverable by tsc. Casting all ~350 sites would churn
// product code for no runtime gain, so the members actually used are
// declared once here by interface merging, with lib.dom's own types
// copied verbatim wherever a subclass already declares the member
// (merging requires identical types, which also keeps assignments
// checked: e.g. checked/disabled/hidden must stay boolean, style stays
// CSSStyleDeclaration, dataset stays DOMStringMap, handler signatures
// stay GlobalEventHandlers', closest keeps its generic overloads).
//
// Tradeoff, deliberately bounded:
// - Only the 41 member names the code uses are added; there is no index
//   signature, so a typo'd or invented property still errors (TS2339).
// - What is given up is element/event *kind* checking: tsc can no
//   longer tell that .value was read off a <div>, or .key off a click
//   event. That was already unenforceable here without per-site casts.
// - value/type are `any`, the sole imprecise members: subclasses
//   disagree (input/select value:string vs meter/progress/li
//   value:number; button type:"submit"|"reset"|"button" vs select
//   readonly type:string), and no single precise supertype merges with
//   all of them. `any` is the only declaration that does; the property
//   name is still checked, its value type is not.
// - EventTarget.matches is NOT declared: MediaQueryList.matches:boolean
//   conflicts with Element.matches(selectors). Its single call site
//   uses a local JSDoc cast to Element instead.
// ---------------------------------------------------------------------------
interface Element {
  // Form-control members (HTMLInputElement/HTMLSelectElement/etc.).
  value: any; // see tradeoff note above
  type: any; // see tradeoff note above
  checked: boolean;
  disabled: boolean;
  readonly options: HTMLCollectionOf<HTMLOptionElement>;
  files: FileList | null;
  accept: string;
  multiple: boolean;
  placeholder: string;
  select(): void;
  setSelectionRange(start: number | null, end: number | null, direction?: "forward" | "backward" | "none"): void;
  // HTMLElement / HTMLOrSVGElement / ElementCSSInlineStyle members.
  readonly dataset: DOMStringMap;
  readonly style: CSSStyleDeclaration;
  tabIndex: number;
  blur(): void;
  focus(options?: FocusOptions): void;
  click(): void;
  hidden: boolean;
  innerText: string;
  readonly offsetHeight: number;
  readonly offsetParent: Element | null;
  readonly offsetWidth: number;
  // GlobalEventHandlers members actually assigned in-tree.
  onclick: ((this: GlobalEventHandlers, ev: MouseEvent) => any) | null;
  onchange: ((this: GlobalEventHandlers, ev: Event) => any) | null;
  oninput: ((this: GlobalEventHandlers, ev: Event) => any) | null;
  onkeydown: ((this: GlobalEventHandlers, ev: KeyboardEvent) => any) | null;
  // SVG members (SVGSVGElement.viewBox, SVGGraphicsElement.getBBox).
  readonly viewBox: SVGAnimatedRect;
  getBBox(options?: SVGBoundingBoxOptions): DOMRect;
  // CAD expando: grip-pool marker set on pooled grip elements
  // (modules/021-selection-core-pass.js), read to spare them from
  // the per-frame .grip sweep. Optional; absence means not pooled.
  _gripPool?: boolean;
}

interface EventTarget {
  // Delegated handlers call e.target.closest(...); overloads copied
  // verbatim from lib.dom's Element.closest so merging stays exact.
  closest<K extends keyof HTMLElementTagNameMap>(selector: K): HTMLElementTagNameMap[K] | null;
  closest<K extends keyof SVGElementTagNameMap>(selector: K): SVGElementTagNameMap[K] | null;
  closest<K extends keyof MathMLElementTagNameMap>(selector: K): MathMLElementTagNameMap[K] | null;
  closest<E extends Element = Element>(selectors: string): E | null;
  // File-input change handlers read e.target.files.
  files: FileList | null;
  // Change/input handlers read e.target.value / e.target.checked.
  // (These surfaced only once Element.onchange/oninput above became
  // typed: previously the handler parameter was error-recovery any.)
  value: any; // see tradeoff note above
  checked: boolean;
}

interface Event {
  // KeyboardEvent members.
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  // MouseEvent members.
  readonly clientX: number;
  readonly clientY: number;
  readonly button: number;
  // WheelEvent members.
  readonly deltaX: number;
  readonly deltaY: number;
  // DragEvent member.
  readonly dataTransfer: DataTransfer | null;
}
