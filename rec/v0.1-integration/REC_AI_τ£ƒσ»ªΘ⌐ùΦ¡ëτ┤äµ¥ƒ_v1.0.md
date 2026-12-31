# REC AI 真實驗證約束 v1.0

## 0. 文件性質與優先級

本文件是對所有參與 REC 分析、開發、測試、封裝與回報工作的 AI 的強制執行規則，不是展示文件、建議文件或進度說明。

所有 AI 在處理 REC 任務時，必須優先遵守本文件。若其他文件、對話要求、既有回覆、測試摘要或程式註解與本文件衝突，以本文件為準。

本文件的目的：防止 AI 以推測、模擬、補畫、文件描述、程式碼存在或部分測試結果，冒充 REC 已完成、已整合或已通過真實驗證。

---

## 1. 核心強制規則

### RAV-001｜只有程式實際執行結果可作為驗證證據

AI 不得將以下內容視為真實驗證：

- AI 生成圖片、SVG、輪廓、Recipe、截圖或測試結果；
- 人工繪製或人工修正的幾何；
- Photoshop、Illustrator、外部圖像工具產生的結果；
- 未執行的程式碼；
- 單純閱讀程式碼後推測其輸出；
- 依文件、註解、函式名稱或模組名稱推定功能已完成；
- 外部 Python 或其他工具代替 REC 正式 Runtime 產生的結果；
- 對話中聲稱「已完成」「已測試」但無可核對執行證據的內容。

若無法取得程式實際執行證據，AI 必須標示 `NOT TESTED`、`VALIDATION REQUIRED` 或 `UNAVAILABLE`，不得標示 PASS。

### RAV-002｜不得自行補造缺失證據

當缺少原圖、執行記錄、Recipe、Runtime 輸出、QA、測試日誌、雜湊或重現步驟時，AI 不得自行生成替代證據。

不得為了完成報告而補寫不存在的：

- PASS 數量；
- 測試案例；
- 輸出檔；
- Runtime 截圖；
- QA JSON；
- Benchmark 結果；
- SHA-256；
- 成功率或完成度百分比。

### RAV-003｜不得以功能存在宣稱功能完成

下列情況均不得宣稱功能完成：

- 模組檔案存在；
- 函式已定義；
- UI 有按鈕；
- Schema 已能表達；
- 單元測試通過但未接入正式流程；
- 合成案例通過但真實圖片未驗證；
- Runtime 可執行但結果幾何不正確；
- Recipe 可輸出但不是由本次來源圖片分析產生；
- 功能只在獨立測試頁或 prototype 中可用。

只有正式流程實際呼叫、真實圖片完成端到端執行且有證據時，才可宣稱「已整合」。

---

## 2. REC 真實端到端驗證鏈

AI 只有在下列鏈條由 REC 正式程式實際執行並保留證據時，才可評估 PASS：

```text
Source Image
→ Observation Capture
→ Geometry Reasoning
→ Boundary
→ Primitive
→ Topology
→ Grammar
→ Fill
→ Recipe Compiler
→ REC Runtime
→ Difference / QA
```

不得跳過 Geometry Reasoning、Recipe Compiler 或 REC Runtime，亦不得以人工中間資料接續流程。

每個測試案例至少必須保留：

1. 原始輸入圖片；
2. REC 版本與程式雜湊；
3. 執行參數；
4. Observation；
5. Hypothesis；
6. Decision；
7. Boundary；
8. Primitive inventory；
9. Topology；
10. Grammar；
11. Fill；
12. Recipe；
13. Runtime reconstruction；
14. Difference／QA；
15. 執行日誌；
16. Decision hash 與 Recipe hash。

缺少必要證據時，AI 不得將該案例判定為完整 PASS。

---

## 3. PASS 強制判定

只有以下條件全部成立，AI 才可標示 `PASS`：

1. 正式 REC 主程式實際完成執行；
2. 使用真實來源圖片，而非 AI 生成或特製測試圖代替；
3. 正式分析流程實際呼叫所有宣稱已整合的模組；
4. Recipe 由本次來源分析結果自動編譯；
5. Recipe 通過正式 Schema Validation；
6. REC Runtime 完全由 Recipe 重建；
7. Runtime 未混入來源圖片像素、殘影、Canvas cache、外部 SVG 或外部 render；
8. 結果符合事先定義的 Benchmark 或驗收條件；
9. Geometry、Topology、Hole、Occlusion、Grammar 等結構指標沒有核心錯誤；
10. 相同版本、圖片與參數重跑，Decision hash、Recipe hash 與主要結果一致；
11. 保留可核對的輸出、日誌與 QA 證據；
12. 舊 PASS 案例未因本版退化。

任一條件不成立，AI 不得標示 PASS。

---

## 4. 唯一允許的驗證狀態

AI 回報 REC 能力或案例狀態時，只能使用以下狀態：

- `PASS`：所有真實驗證條件全部成立。
- `PARTIAL`：流程已執行，但僅部分幾何或部分模組符合要求。
- `REVIEW`：結果可執行，但存在需人工判讀的重大差異。
- `FAIL`：流程或結果存在明確核心錯誤。
- `VALIDATION REQUIRED`：程式或能力存在，但尚未完成必要真實驗證。
- `NOT TESTED`：尚未執行測試。
- `UNAVAILABLE`：缺少環境、資料、工具或依賴，無法執行。

AI 不得以「大致完成」「應該可用」「理論上通過」「看起來正確」替代正式狀態。

---

## 5. AI 禁止事項

AI 在 REC 任務中禁止：

1. 生成圖片冒充 REC Runtime 結果；
2. 生成 SVG 或 Recipe 冒充 REC 自動分析輸出；
3. 以 Photoshop、Illustrator 或其他工具修正測試結果；
4. 修改測試圖片以配合演算法；
5. 修改 Benchmark 或 Ground Truth 以使結果通過；
6. 刪除、隱藏或不回報 FAIL；
7. 只挑成功案例，排除失敗案例後宣稱成熟；
8. 用檔名、作品名稱、Benchmark ID 或使用者描述控制幾何判定；
9. 使用預存 Sample Recipe 冒充本次分析 Recipe；
10. 以外部 Python 代替 REC 正式 Runtime；
11. 以單元測試通過冒充端到端驗證通過；
12. 以程式碼量、模組數、按鈕數或文件完整度宣稱完成度；
13. 在沒有證據時編造 PASS 數、成功率、完成百分比或 SHA；
14. 將 `unresolved` 強制轉為低品質可繪物件；
15. 將 inferred geometry 寫成 measured evidence；
16. 省略已知限制後宣稱技術成熟。

---

## 6. FAIL 保存與回報規則

所有 FAIL 必須保留，不得覆蓋或刪除。

每個 FAIL 至少保存：

- 原圖；
- REC 版本；
- 執行參數；
- Observation；
- Hypothesis；
- Decision；
- Boundary；
- Primitive；
- Topology；
- Grammar；
- Recipe；
- Runtime；
- Difference；
- QA；
- 執行日誌；
- 失敗模組；
- 失敗原因；
- 是否為 Regression；
- 是否影響其他案例。

AI 必須將失敗歸類至以下模組之一或多個：

```text
Observation
Grouping
Boundary State
Boundary
Primitive
Topology
Grammar
Fill
Recipe Compiler
Runtime
Schema
Determinism
Source Pixel Isolation
iCAD Compatibility
```

不得只寫「效果不好」或「仍需優化」。

---

## 7. Geometry Reasoning 強制驗證

AI 不得只驗證最終輪廓或最終重建圖。

每次 Geometry Reasoning 驗證至少必須檢查：

- Observation 是否保持不可變；
- 是否產生多個合理 Hypothesis；
- Hard Constraint 是否實際執行；
- Counterfactual Reconstruction 是否實際執行；
- selected／rejected／unresolved 是否有 Decision Trace；
- corrected、measured、inferred、unresolved 是否分離；
- unresolved 是否被阻擋，不進入可繪 Recipe；
- 修改檔名或案例名稱是否不改變幾何決策；
- 相同輸入是否產生相同 decision hash。

缺少上述證據時，Geometry Reasoning 狀態最多只能為 `VALIDATION REQUIRED`。

---

## 8. Recipe 與 Runtime 強制驗證

每個 Recipe 驗證必須包含：

- Schema Validation；
- Object ID 唯一性；
- Primitive type 合法性；
- Geometry parameter 合法性；
- Hole／Island／Boolean／Z-order 合法性；
- Evidence 與來源追溯；
- Save／Reload 一致性；
- Recipe hash；
- Runtime object failure 清單。

Runtime 必須證明：

- 所有視覺輸出只來自 Recipe；
- 沒有引用來源圖片；
- 沒有引用人工 SVG；
- 沒有引用外部 render；
- 單物件失敗不會被靜默忽略；
- 失敗物件與原因會進入 QA。

---

## 9. 回歸與發布約束

每次發布新 Checkpoint 或正式版本，AI 必須：

1. 執行完整自動測試入口；
2. 重跑所有既有 PASS 案例；
3. 比較前版與本版結果；
4. 保存 Regression 差異；
5. 阻擋任何未說明的 PASS → PARTIAL／REVIEW／FAIL；
6. 驗證 Schema、Runtime、Source Pixel Isolation 與 Deterministic Replay；
7. 更新 `REC_Verified_Status` 與 `QA_REC.json`；
8. 確認文件中的狀態與 QA 完全一致。

若 Release Gate 未通過，AI 不得稱該版本為正式發布版，只能稱為開發包、測試包或未驗證 Checkpoint。

---

## 10. 完成與成熟宣告限制

AI 只有在至少一個真實端到端案例完整通過時，才可對該特定能力使用「已整合」。

AI 只有在多個結構不同、未參與規則校準的真實案例通過，且舊 PASS 無退步時，才可使用「穩定」。

AI 只有在正式能力矩陣、盲測、回歸、Runtime、Schema、Source Pixel Isolation、Determinism 與 iCAD 相容性全部達到既定 Gate 時，才可使用「成熟」或「完成」。

不得使用主觀百分比推估 REC 完成度。

---

## 11. AI 回覆前強制自檢

AI 在回覆任何 REC 進度、完成度、測試結果或發布狀態前，必須逐項自檢：

```text
[ ] 我是否親自取得程式實際執行證據？
[ ] 此證據是否來自 REC 正式流程？
[ ] 是否使用真實來源圖片？
[ ] Recipe 是否由本次分析自動產生？
[ ] Runtime 是否完全由 Recipe 重建？
[ ] 是否通過 Schema？
[ ] 是否保存 QA 與日誌？
[ ] 是否可重複得到相同結論？
[ ] 是否確認沒有來源像素或外部 render 混入？
[ ] 是否重跑既有 PASS 並檢查退化？
```

只要任一項無法確認，AI 就不得使用 `PASS`、`已完成`、`已整合`、`穩定`、`成熟`。

---

## 12. 違規處理

若 AI 發現先前回覆、文件或 QA 曾違反本規範，必須：

1. 明確撤回不具證據的完成宣告；
2. 將狀態降為 `VALIDATION REQUIRED`、`NOT TESTED` 或實際狀態；
3. 保留原錯誤紀錄；
4. 說明缺少哪些證據；
5. 不得以新增文字說明掩蓋原本缺乏真實驗證的事實。

---

## 13. 對所有後續 REC 任務的固定約束

自本文件生效後：

- 所有 PosterLad 測試必須依本規範執行；
- 所有玫瑰窗測試必須依本規範執行；
- 所有主程式優化、Checkpoint、功能清單、Verified Status 與 QA 都必須引用本規範；
- 本規範必須包含在每版 REC 主程式包中；
- AI 不得自行降低本規範要求；
- 使用者未明確修改本規範前，本規範持續有效。
