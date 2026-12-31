# REC v0.8.x｜UI 第二輪第三次修改版 Verified Status

- 版本號：`v0.8.x`（未變更）
- production pipeline：`rec-ultimate-production-v3-semantic-authority`
- 整體狀態：`PARTIAL / VALIDATION REQUIRED`
- releaseBlocked：`true`
- formalPassEligible：`false`

## 本次執行檔修改範圍

- `css/rec-ui-workspace.css`
- `js/rec-ui-workspace-controller.js`
- `js/analysis-workspace-renderer.js`
- `js/reconstruction-workspace-renderer.js`

新增第三次修改 UI smoke 工具與證據文件。

本輪未修改：

- Geometry／Topology／Grammar 核心演算法
- Recipe Schema
- Runtime authority
- Production path
- 版本號

## Recipe Preview

### 已完成並通過 UI smoke

```text
Recipe Preview UI：PASS
```

### 尚未完成

```text
Parametric Recipe Editing：NOT COMPLETED
```

未完成內容包括：物件拖曳、控制點、幾何約束、Undo／Redo、Local recompute、即時 Recipe 更新與 Runtime／QA 閉環。

## 八視圖品質狀態可信度

### 已完成並通過 UI smoke

- 移除預設 `No reported warning`。
- 只有驗證已執行、警告資料存在且零異常時，才顯示 `No warning detected`。
- 缺資料顯示 `NO DATA／No warning data`。
- 驗證未執行顯示 `NOT TESTED／Validation not executed`。
- 模組不存在顯示 `UNAVAILABLE`。
- Run 不一致顯示 `RUN MISMATCH`，阻擋正常品質結論。

## Source Pixel Isolation

已建立並通過 UI 狀態真值表 smoke：

- `sourcePixelsUsed: true → FAIL`
- `sourcePixelsUsed: false → PASS`
- `sourcePixelLeakDetected: true → FAIL`
- `sourcePixelLeakDetected: false → PASS`
- `sourcePixelIsolationPassed: true → PASS`
- `sourcePixelIsolationPassed: false → FAIL`
- 欄位缺失：`NOT TESTED`
- Runtime 模組缺失：`UNAVAILABLE`
- 欄位互相矛盾：`VALIDATION REQUIRED / CONFLICT`

此 smoke 驗證的是顯示與判定邏輯，不是重新執行真實來源像素隔離測試。

## 單一 Analysis State 綁定

八視圖品質資料改為固定讀取：

1. `analysisState.observation`
2. `analysisState.boundary`
3. `analysisState.geometryReasoning.primitive`
4. `analysisState.topology.models`
5. `analysisState.grammar.posterlad`
6. `analysisState.fill`
7. `analysisState.runtime`
8. `analysisState.difference`

每項指標保存：

- `value`
- `status`
- `sourcePath`
- `analysisRunId`
- `evidenceState`

目前完成的是 UI Adapter 與 Run Guard。所有分析模組產生端全面統一資料契約，仍屬後續核心資料流工作，不得由本輪 UI 修改宣稱完成。

## UI 驗證結果

- UI layout／interaction／status contract smoke：`PASS`
- 測試尺寸：`1366×768`、`1920×1080`
- Browser JavaScript errors：`0`
- 左右側欄等寬與收合擴張：`PASS`
- Recipe 狀態拆分：`PASS`
- 八視圖 `4×2`、抽屜、單格與雙格：`PASS`
- Source Pixel Isolation 真值表：`PASS`
- Analysis／Reconstruction 雙 Renderer 顯示契約：`20/20 PASS`
- 警告狀態分離：`PASS`
- Run mismatch guard：`PASS`
- Metric provenance contract：`PASS`
- JavaScript syntax：`157/157 PASS`
- First Pass：`7/7 PASS`

以上 `PASS` 只代表 UI、狀態契約與基礎互動 smoke。

## 未執行／不得宣稱完成

- 真實圖片分析後八視圖數據正確性：`VALIDATION REQUIRED`
- 真實圖片分析後抽屜、選取、縮放與跨工作區追蹤：`VALIDATION REQUIRED`
- 參數化 Recipe Editor：`NOT COMPLETED`
- Recipe 修改後 Local recompute 與 Runtime／QA 閉環：`NOT COMPLETED`
- iCAD round-trip：`NOT TESTED`
- 本輪標準 10 圖回歸：`NOT RUN`

## 結論

本包可稱為 **REC v0.8.x UI 第二輪第三次修改實測包**。UI 狀態可信度與單一 Analysis State 綁定 smoke 為 `PASS`；整體 REC 仍是 `PARTIAL / VALIDATION REQUIRED`。

證據：

- `QA_REC_v0.8.x.json`
- `validation-evidence/current/ui/REC_UI_Third_Modification_Smoke.json`
- `validation-evidence/current/ui/REC_UI_Source_Isolation_Display_Contract.json`
- `validation-evidence/current/first-pass/REC_First_Pass_Test_Report.json`
