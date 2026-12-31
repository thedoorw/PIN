# iCAD 模組化（v0.11.7.15 拆分版）

原版單檔 `iCAD.html`（2.4 MB、18,819 行）拆為平台核心＋模組，介面與 Recipe 輸出不變。

## 結構

- `index.html`（17 KB）：DOM 外殼＋依原順序載入全部模組。classic script（無 defer/async/module），執行時點與原 inline 相同。
- `platform/`：啟動閘門、架構整合、命令別名、pre-runtime；核心在 `platform/core/`（見下）。
- `modules/`（53 檔）：功能模組——Recipe SDK（`013-auto-drawing-recipe-sdk.js`）、幾何、標註、版面列印、DXF、圖塊、文件、選取等。
- `ui/`（50 檔）：UI polish v1–v20、工具列、狀態列、屬性面板。
- `styles/`（2 檔）：外殼基礎樣式與工具列尺度。
- `manifest.json`：112 個區塊的順序、原行號、領域、位元組數與 SHA-256，是載入順序合約。

檔名前綴三位數字＝原載入順序。**順序不可任意調換**：後載入模組以註冊表（`__iCADRegisterCommandModule` 等）與覆寫方式疊加在先前模組上，這是原程式的既有架構，拆分完整保留。

## 功能邊界盤點（依領域）

| 領域 | 檔數 | 大小 |
|---|---|---|
| platform-core | 7 | 682 KB |
| command | 2 | 293 KB |
| ui-polish | 37 | 178 KB |
| geometry | 4 | 167 KB |
| annotation | 2 | 151 KB |
| layout-plot | 8 | 111 KB |
| alignment | 5 | 105 KB |
| recipe | 5 | 103 KB |
| documents | 4 | 86 KB |
| workspace | 1 | 70 KB |
| shell | 2 | 65 KB |
| toolbar | 3 | 56 KB |
| blocks | 3 | 54 KB |
| objects | 1 | 49 KB |
| dxf-io | 3 | 48 KB |
| drafting | 3 | 40 KB |
| feature | 2 | 39 KB |
| properties | 5 | 36 KB |
| fill | 2 | 34 KB |
| statusbar | 2 | 25 KB |
| selection | 4 | 25 KB |
| professional-pass | 2 | 12 KB |
| completion | 2 | 11 KB |
| shell-ui | 2 | 4 KB |
| command-ui | 1 | 1 KB |

## 核心拆分（第二輪，2026-12-30）

核心 `004-icad-core.js`（634 KB、6,662 行、975 個頂層敘述、822 個函數）已拆為 `platform/core/` 下 10 個子模組（24–92 KB），index 依序載入並 preload：

| 子模組 | 內容 |
|---|---|
| 004-01 state-history-grammar-data | 狀態、歷史、Poster grammar 與匯入資料 |
| 004-02 grammar-shell-mode | Grammar DB、外殼工具列、模式控制 |
| 004-03 dxf-command-kernel | DXF、命令分派、幾何核心、鍵盤 |
| 004-04 array-image-svg | ARRAY、影像、SVG |
| 004-05 posterdb-controls | PosterDB 控制 |
| 004-06 poster-production | 海報生產、輸出包 |
| 004-07 file-recipe | 檔案、Recipe 匯入匯出 |
| 004-08 viewport-layout | Viewport、版面 |
| 004-09 render-input | 渲染入口、指標輸入 |
| 004-10 selection-modify-init | 選取、修改層、啟動初始化 |

相依分析結論：核心本來就依相依順序撰寫（初始化在最後），所有切點經傳遞閉包檢查皆安全——沒有頂層執行碼同步引用後段宣告。拆分拼接與原核心 byte-identical，僅兩處 async 間隙修正：

1. `layerRecord` 由 004-07 移到 004-02：`buildTop()` 用 `setTimeout(updateTopbarProps,0)`，原單檔時 timer 在核心執行完才觸發，拆檔後可能在子模組之間先觸發而找不到 `layerRecord`（驗證時實際抓到，已修）。
2. `resize()` 的 `draw()` 加 `typeof` 守衛：resize 事件可能在 004-09 載入前觸發。

舊路徑 `platform/004-icad-core.js` 只剩說明 stub，避免舊連結載到過期複本。

## 誠實邊界

- 第一輪是**逐字拆檔**：每個 script/style 區塊內容與原版 byte-for-byte 相同，只改存放位置。模組現在可各自編輯、各自檢查語法、各自看 diff。
- 核心子模組仍共享全域作用域（classic script），不是 ES module 的封裝邊界；改名或刪除宣告前要查跨檔引用。真正的封裝需要逐模組改介面，是更後面的輪次。
- ui-polish 37 檔已合併（2026-12-30 第三輪）：盤點確認每層 JS 都是 IIFE、CSS 被後層覆寫的宣告僅 34/1998，依原載入順序串接為 `ui/030/031-ui-polish-v1-v17.css/js` 與 `ui/064/065-ui-polish-v18-v20.css/js`（v17 與 v18 之間隔著 modules 061–063，故分兩包）；每層保留 banner 註解，舊 per-version 檔退役為 stub。等價驗證 2 次零錯誤、19 個 `__iCAD_UI_POLISH_V*__` 標記全在、截圖與原版相同。

## 等價驗證（2026-12-30，Playwright 1280×800）

原版與拆分版各以全新瀏覽器環境載入，全部一致：

- 啟動完成（`icad-ui-ready`）、零 console/page/network 錯誤
- `window.__iCAD*` API 124 個、命令註冊表 36 個、mode/draw 註冊表清單相同
- DOM 節點數 983 相同、`.app` 幾何相同
- Recipe 匯入（line/circle/rectangle，SDK `importRecipe` REPLACE）狀態 OK，`exportDocument` 輸出除時間戳外完全相同
- 匯入後截圖 SHA-256 完全相同
- 112 個拆出檔案逐一雜湊與原區塊相同；把外部引用換回 inline 可重組出與原版 byte-identical 的檔案

重跑拆分：先 `tools/split-icad.py iCAD.html preview/cad`，再 `node tools/split-core.mjs`、`node tools/merge-ui-polish.mjs`（在 CAD 工作目錄；相依分析 `node tools/analyze-core2.mjs <core.js>`）。
重跑驗證：`node tools/verify-equivalence.mjs`。

## 加新模組

1. 新檔放 `modules/`，檔名用下一個順序號（113 起）。
2. 在 `index.html` 尾端（`</body>` 前）加 `<script src="modules/113-....js"></script>`。
3. 用既有註冊表接入：`__iCADRegisterCommandModule(name, fn)`，不要覆寫核心函數。
4. 更新 `manifest.json`（或重跑拆分後手動補登）。

## ES module 重組（2026-12-30 第四輪）

全部 JS 已轉 ES module：`index.html` 只剩 startup gate（classic，首繪前隱藏 UI）＋單一 `<script type="module" src="main.js">`，main.js 依原載入順序 import 核心與 48 個模組。

- 核心合併為單一 module `platform/core/core.js`（原 10 子模組退役 stub），保留 hoisting/TDZ 語意、避開循環 import。
- 跨檔名字路由：共享可變狀態進 `S`（121 名，`platform/core/state.js`）、被覆寫函數進註冊表 `R`（126 名，核心內部呼叫走 `R.name()`）、module 平凡宣告進 `G`（56 名）、核心未被寫入宣告 803 名走 named export/import。
- window 橋接已拆，只保留 30 條 `__iCAD*`/`iCAD*` 公開 API；apiKeys 124 與原版相同。
- codemod：`tools/esm-codemod.mjs`＋`tools/esm-codemod-stage2.mjs`（作用域感知、可重跑）；每批等價驗證 11/11 PASS、截圖 SHA 與原版相同。
- 邊界（已於第五輪處理，見下）：core.js 單檔子模組再拆、深層互動驗證。

## 核心子模組再拆＋深層互動驗證（2026-12-30 第五輪）

- 深層互動驗證 `tools/verify-interactions.mjs`：原版與 preview 同序列驅動 19 步（新建、LINE/CIRCLE/RECT/PLINE、選取、MOVE/COPY、UNDO/REDO、ERASE、圖層、ZOOME/PAN、Recipe roundtrip、DXF export 下載內容、PLOT overlay），逐步對照 SDK export 狀態、history、截圖，19/19 PASS、零錯誤。實際列印/PDF 對話框無法程式觸發，標 NOT TESTED（PLOT overlay 開啟已驗）。
- 已知差異（原版既有，非重組造成）：原版 init resize() 在最終 layout 前執行，canvas 高度 stale 622px（wrap 實際 649px）；ESM deferred init 取得正確 649px。驗證腳本先觸發 window resize 使兩邊收斂再對照；使用者手動 resize 後兩邊一致。
- core.js（682KB）依原 004-01..10 邊界拆回 10 個 ES 子模組（26–100KB），`core.js` 改 barrel（21KB）：依序 import 子模組、安裝 window bridge、re-export 803 名。相依分析（`tools/analyze-core-split.mjs`）：零 top-level 前向引用；backward 引用走 named import（import 只指向較早段，評估順序與單檔完全一致），forward 引用/跨段賦值（僅 toggle）/bridge setter 走 `state.js` 新增的內部 registry `C`（277 名，不被外部 wrap，保裸識別字語意）。codemod：`tools/split-core-esm.mjs`（副本 esm-work2 先行，等價 11/11＋互動 19/19 PASS 後套用）。

## 型別標註（2026-12-30 第六輪）

介面層 JSDoc（只加註解、零行為改變）：`platform/core/state.js` 產生 typedef `ICADState`（S 121 名，32 名 any）、`ICADRegistry`（R 126 名函數簽名）、`ICADGlobals`（G 56 名）、`ICADCoreInternal`（C 288 名）；`core.js`/`main.js` 架構與載入順序合約檔頭；Recipe SDK（modules/013）公開 API typedef（ICADRecipe/ICADImportOptions/ICADImportReport）。產生器 `tools/gen-jsdoc.mjs` 可重跑。`jsconfig.json` 已加（checkJs 只涵蓋 state.js/main.js），環境無 tsc 未實跑檢查。等價 11/11＋互動 19/19 PASS。

## 改名註記（2026-12-30）

顯示名改為 **CAD**（頁面標題、品牌區、doc-title 最終值 CAD 3.2 R3）。內部識別字保留 iCAD：`window.__iCAD*` API、Recipe kind `icad-auto-drawing-recipe`、localStorage 鍵名、變數/函數名、CSS class/id——改了會斷外部相容與 REC 合約。ui-polish 中間層版本字串（UI_VERSION 等）保留不改。

## 圖示規格化第一批（2026-12-30，零形變）

依 `ICON-AUDIT.md`：重複漸層 defs 49 處刪 48，單一共用定義保留在品牌 logo svg（index.html／ui/031 solidHome），唯一消費者 GRADIENT 圖示以 url(#icadGradIc) 引用（隱藏 svg 共用定義會使漸層邊緣 AA 差 2px，故不用）。class 派 51 圖示（CMD 41＋TOP 10）＋UNDO/REDO＋M_LOGO 顏色改規格：主色 .i stroke:currentColor（color:var(--icon-main)）、強調 .a/.d/.af 用 --icon-accent、鎖點 .y/.yf 用 --icon-snap、實心主色 .if 用 var(--icon-main)（不用 currentColor，避免繼承 stroke 的 currentColor 解析被改動）；PLINE/複製性質/圖層性質管理員的寫死 fill 改 af/if class。形狀、尺寸、線寬、位置全不變。寫死派 22（OSNAP/DIM 等）留第二批。驗證：等價 11/11、互動 19/19、啟動截圖 SHA 與改前相同（bbcee5ba…）。

## 全域錯誤兜底＋空 catch 分類（2026-12-30，健康度修復第一項，未 push）

錯誤通道 `window.__iCAD_ERROR_CHANNEL_V1__`（report/list/clear）裝在最早載入的 startup gate（platform/003），涵蓋模組載入期錯誤。window error＋unhandledrejection 進統一通道：記錄上限 50、console 保留完整 stack、指令列提示「發生錯誤，圖面已保留」（不彈窗、不 preventDefault）。空 catch AST 實測 85 處分類：(a) 合理忽略 61（加註解）、(b) 應記錄 18（report console.warn 帶上下文）、(c) 應通知 6（notify:true）；分類表在 `HEALTH-AUDIT.md` 附錄，codemod `tools/classify-empty-catch.mjs`。正常路徑零改變。驗證：等價 11/11、互動 19/19、錯誤注入 10/10（`tools/verify-error-channel.mjs`），啟動截圖 bytes 前後同 53878。apiKeys 124→125（新增錯誤通道 API，刻意新增）。

## 胖模組拆分 093/026（2026-12-30，健康度修復第二項，未 push）

先格式化（js-beautify）兩檔並驗證零改變（等價 11/11、互動 PASS），再依核心拆分模式拆分：backward 引用走 named import、forward 引用／可變 let／被重賦值函數走模組本地 registry、頂層敘述評估順序與原 IIFE 完全一致。codemod `tools/split-fat-module.mjs`（作用域精確改寫）、分析 `tools/analyze-fat2.mjs`；原檔備份 `backup-pre-split/`。

- 026（132KB→barrel 0.4KB）：原為 A1＋P1 兩個 IIFE。A1 拆 `026-01-a1-styles-text-dxf.js`（49KB，樣式/文字/DXF）＋`026-02-d1-dimension.js`（56KB，D1 標註子系統）；P1 整段逐字移 `026-03-p1-drafting-systems.js`（56KB，與 A1 無共享 locals）。registry `AX`（`026-00-context.js`）僅 2 名（a1DimLabel、a1SyncAssociative，被 D1 重賦值）。無跨界 forward 引用。
- 093（302KB→barrel 0.6KB）：單一 IIFE 336 敘述拆 8 子模組（31–60KB）：01 shell/options、02 prompt/session、03 dim/draw/offset、04 trim/modify、05 hatch/selection/draw、06 dispatch-accept、07 dispatch-submit、08 input/register。registry `CI`＋守衛 `active`＋core/DOM 元素在 `093-00-context.js`：原 IIFE 三處 early-return（V05 重複載入、Core Bus 缺失、命令列 DOM 缺失）改為 active=false 時各子模組 executable 敘述全跳過、宣告 inert。CI 僅 12 名（5 個 let session/internalMode/lastPromptSignature/historyPanel/priorPanel＋7 個 forward 函數）。
- main.js 載入順序不變（barrel 同名同位置，子模組依原敘述順序評估）。
- 驗證：每拆完一個先驗再拆下一個；等價 11/11、互動 19/19、錯誤注入 10/10、截圖不變，雙邊零錯誤。
- 剩餘胖模組：core 004-09（100KB）、004-02（95KB）、004-07/08（83KB）、ui/031（82KB）、006（76KB）、091（75KB）。

## DWG 唯讀匯入（2026-12-30）
LibreDWG WASM（@mlightcad/libredwg-web 0.10.4, GPL-3.0）vendored 於 vendor/libredwg/（8.4MB，wasm 7.9MB）。
modules/113-dwg-libredwg-bridge.js 設定 window.iCADDwgBridge，開 .dwg 才 lazy load Worker（113-dwg-worker.js）隔離解析，
DWG→DXF 文字餵既有 DXF 匯入核心。寫出 DWG 不支援。c1 DXF audit 正則容忍標準 DXF 的空白/CRLF。
實測：R13–2018 九樣本全解析；example_2000 DWGIN 匯入 30 物件。

## Recipe schema 1.2（2026-12-30）
格式名不變 `icad-auto-drawing-recipe`，schemaVersion 1.1→1.2、SDK 1.3.0。新增四型：`hatch`{loops:[{points,role,depth}],pattern,patternType,angle,scale,spacing,origin,gradientColor2,transparency,islandMode}、`array`{arrayType:RECT|POLAR|PATH,associative,basePoint,params,sources:[{sourceKey,object}]}、`dimension`{dim:linear|aligned|angle|radius|diameter|arcLength|ordinate,definition|a/b/p/c/v,dimStyle,text/textOverride,size,arrowSize,precision}、`leader`{points,text,height,arrowSize,arrowEnabled,leaderPathType,landingLength,dimStyle}。正規化/驗證在 modules/013＋028（實際生效 preflight），匯入/匯出在 core 004-07 recipeEntity/recipeObjectToJson。相容：0.1/0.2/1.0/1.1 仍匯入並正規化至 1.2；匯出恆 1.2。驗證 `tools/verify-recipe-v12.mjs` 16/16（roundtrip 新舊版、壞型別 preflight 拒絕）。

## 健康度收尾：近上限拆分＋盲區第二批＋fallback catch（2026-12-30，未 push）

- 近上限模組全拆至 ≤70KB：core 004-09/02/07/08/04（04 盤點時 73KB 一併）、ui/031、modules/006、091，各拆 barrel＋2 parts（＋context registry）；工具 `tools/split-top-level-module.mjs`＋`tools/split-configs/`，備份 `backup-pre-split2/`。拆後非 vendor JS 100 檔、最大 64.4KB。未做全檔格式化（保留 statement 文字、只依邊界拆）。006 exported mutable `v300LastQa` barrel 為 snapshot（無外部 importer）。
- 互動驗證 53→73 步（70 斷言）：JOIN/BREAK/STRETCH/DIVIDE/BLEND、grip 拖曳、ATTDEF/WBLOCK、DIMORDINATE/ARC/CONTINUE/BASELINE、ARRAYPATH、UCS/OSNAP/GRID、圖紙空間、多文件、PNG/SVG 匯出、MATCHPROP。抓修 grip 裸引用 bug（`v31GripPoints` 等 6 處改走 R/G）。
- 非空 fallback catch 56 處分類：(a) 43、(b) 11 接錯誤通道記錄、(c) 2（historyPrepare/Commit）notify。分類表與總評（B+→A-）見 `HEALTH-AUDIT.md` 附錄六。
- 驗證：等價 11/11、錯誤注入 10/10、互動 state/extra/assert 全 PASS（截圖 72/73 byte-identical，1 步 AA flake）、啟動截圖 53,878 bytes 不變。

## 鍵盤完整性收尾（2026-12-31，未 push）

新模組 `modules/115-keyboard-accessibility-v01.js`（main.js 最後 import，不改既有模組）：Ctrl+C/X/V 剪貼簿＋COPYCLIP/CUTCLIP/PASTECLIP/PASTEORIG 命令（先前無此命令，僅 SVGPASTE）、有文件時 Ctrl+N/O 與 F1/F2/F11、F4/F5/F6 明示不可用（無 tablet/等角/動態 UCS 子系統）、menubar roving tabindex＋選單鍵盤操作＋Alt+字母、canvas tabindex=0、aria-modal 對話框通用 focus trap/初始焦點/焦點回傳。詳見 HEALTH-AUDIT 附錄十九。一般按鈕 Space/Enter 與 CAD 重複慣例衝突未改，待使用者裁決。
