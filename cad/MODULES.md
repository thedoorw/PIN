# iCAD 模組化（v0.11.7.15 拆分版）

原版單檔 `iCAD.html`（2.4 MB、18,819 行）拆為平台核心＋模組，介面與 Recipe 輸出不變。

## 結構

- `index.html`（17 KB）：DOM 外殼＋依原順序載入全部模組。classic script（無 defer/async/module），執行時點與原 inline 相同。
- `platform/`（7 檔）：啟動閘門、核心（`004-icad-core.js`，文件狀態／幾何／渲染／命令／Recipe 核心）、架構整合、命令別名、pre-runtime。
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

## 誠實邊界

- 這一輪是**逐字拆檔**：每個 script/style 區塊內容與原版 byte-for-byte 相同，只改存放位置。模組現在可各自編輯、各自檢查語法、各自看 diff。
- 核心 `004-icad-core.js` 仍是 634 KB 單檔：狀態、幾何、渲染、命令、Recipe 核心在同一作用域互相引用，且依賴函數提升（hoisting）。再往內拆需要先做相依分析，逐段驗證，不能直接切，否則會靜默改變行為。列為下一輪。
- ui-polish 37 檔是歷次疊加的修正層，順序即語意；合併它們同樣需要逐層驗證，不在本輪。

## 等價驗證（2026-12-30，Playwright 1280×800）

原版與拆分版各以全新瀏覽器環境載入，全部一致：

- 啟動完成（`icad-ui-ready`）、零 console/page/network 錯誤
- `window.__iCAD*` API 124 個、命令註冊表 36 個、mode/draw 註冊表清單相同
- DOM 節點數 983 相同、`.app` 幾何相同
- Recipe 匯入（line/circle/rectangle，SDK `importRecipe` REPLACE）狀態 OK，`exportDocument` 輸出除時間戳外完全相同
- 匯入後截圖 SHA-256 完全相同
- 112 個拆出檔案逐一雜湊與原區塊相同；把外部引用換回 inline 可重組出與原版 byte-identical 的檔案

重跑拆分：`tools/split-icad.py iCAD.html preview/cad`（在 CAD 工作目錄）。
重跑驗證：`node tools/verify-equivalence.mjs`。

## 加新模組

1. 新檔放 `modules/`，檔名用下一個順序號（113 起）。
2. 在 `index.html` 尾端（`</body>` 前）加 `<script src="modules/113-....js"></script>`。
3. 用既有註冊表接入：`__iCADRegisterCommandModule(name, fn)`，不要覆寫核心函數。
4. 更新 `manifest.json`（或重跑拆分後手動補登）。
