# REC 真實操作閉環整合狀態

本版新增 `RECRealWorkflowController`，將現有模組接成第一版可操作閉環：

- Recipe object 選取會寫入共用 selected object，並讀取跨視圖 trace。
- 可修改常用數值參數，Object ID 不可變。
- 修改前先通過 Recipe Runtime schema/geometry validation。
- 依 Recipe reference graph 計算受影響物件。
- 受影響資料局部失效後，Canvas 採 deterministic full redraw；此項標示 PARTIAL，不冒充局部像素重繪。
- Runtime、Schema、Recipe diff、affected IDs 與 QA 立即寫回同一 Analysis State。
- 任何缺少真實圖片端到端證據的能力維持 VALIDATION REQUIRED。

正式狀態：

- 真實圖片八視圖資料正確性：VALIDATION REQUIRED
- 跨視圖 Object 選取與追蹤：PARTIAL
- Recipe 參數化編輯：VALIDATION REQUIRED
- Local recompute：PARTIAL
- Runtime／QA 即時閉環：VALIDATION REQUIRED
- 完整真實操作流程：NOT TESTED

## 本輪實測

- 原 UI 第三次修改 Smoke：PASS。
- 既有 First Pass：PASS。
- 新增整合層 JavaScript syntax：PASS。
- 內嵌 PosterLad 真實操作鏈：UNAVAILABLE（受限 headless 環境執行逾時，未產生可採信結果）。

因此本包不可稱為真實工作流程完成版。
