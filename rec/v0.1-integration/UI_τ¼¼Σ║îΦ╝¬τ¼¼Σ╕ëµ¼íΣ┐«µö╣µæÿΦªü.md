# REC UI 第二輪｜第三次修改摘要

## 本次目的

本輪只修正 UI 狀態可信度、文件矛盾與八視圖 Analysis State 綁定，不擴充幾何核心或 Recipe 編輯能力。

## 已修改

### 1. 文件敘述修正

交接摘要不再寫「未修改 `REC_v0.8.x.html`」。本輪固定只聲明以下權威未改：

- Geometry／Topology／Grammar 核心演算法
- Recipe Schema
- Runtime authority
- Production path
- 版本號

### 2. Recipe Preview 狀態拆分

日常工作區明確顯示：

```text
Recipe Preview UI：PASS
Parametric Recipe Editing：NOT COMPLETED
```

`Recipe Preview` 仍只代表 Recipe／Runtime 預覽骨架，不代表已具備物件拖曳、控制點、約束、Undo／Redo、Local recompute 或即時 Runtime／QA 閉環。

### 3. 品質警告狀態改為不可混淆

移除預設文字 `No reported warning`，改成下列正式狀態：

- `No warning detected`：驗證確實執行、警告資料存在，且結果為零。
- `No warning data`／`NO DATA`：沒有可判定警告的資料。
- `Validation not executed`／`NOT TESTED`：驗證尚未執行。
- `UNAVAILABLE`：對應模組不存在或無法提供。
- `RUN MISMATCH`：資料所屬 run 與目前 Analysis State 不一致，阻擋正常結論。

缺欄位、空資料或未執行驗證不再以綠色正常狀態顯示。

### 4. Source Pixel Isolation 真值表

固定依欄位語意判定：

```text
sourcePixelsUsed = true          → FAIL
sourcePixelsUsed = false         → PASS
sourcePixelLeakDetected = true   → FAIL
sourcePixelLeakDetected = false  → PASS
sourcePixelIsolationPassed = true  → PASS
sourcePixelIsolationPassed = false → FAIL
欄位缺失                            → NOT TESTED
Runtime 模組缺失                    → UNAVAILABLE
互相矛盾的欄位                      → VALIDATION REQUIRED / CONFLICT
```

不再合併顯示 `FAIL / NOT TESTED`。

### 5. 八視圖品質資料綁定單一 Analysis State

八視圖品質指標只讀取目前 `analysisState` 的固定路徑：

```text
Source      → analysisState.observation
Boundary    → analysisState.boundary
Primitive   → analysisState.geometryReasoning.primitive
Topology    → analysisState.topology.models
Grammar     → analysisState.grammar.posterlad
Fill        → analysisState.fill
Runtime     → analysisState.runtime
Difference  → analysisState.difference
```

每項 UI 指標保存並輸出：

```text
value
status
sourcePath
analysisRunId
evidenceState
```

不同 run 的資料不得混合顯示；缺少 run ID 時維持 `VALIDATION REQUIRED`。

## 未修改

- Geometry／Topology／Grammar 核心演算法
- Recipe Schema
- Runtime authority
- Production path
- 版本號

## 驗證

- `1366×768`、`1920×1080` UI layout／interaction／status contract smoke：`PASS`
- Source Pixel Isolation 真值表：`PASS`
- Analysis／Reconstruction 雙 Renderer 顯示契約：`20/20 PASS`
- `NO DATA／NOT TESTED／UNAVAILABLE／No warning detected` 分離：`PASS`
- `RUN MISMATCH` 阻擋：`PASS`
- 指標 `sourcePath／analysisRunId／status／evidenceState` 契約：`PASS`
- JavaScript syntax：`157/157 PASS`
- First Pass：`7/7 PASS`

以上 `PASS` 只代表 UI、狀態契約與基礎互動。真實圖片分析後的八視圖資料正確性與完整工作閉環仍為 `VALIDATION REQUIRED`。
