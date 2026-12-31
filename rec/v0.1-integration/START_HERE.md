# REC v0.8.x｜UI 第二輪第三次修改版入口

## 啟動

1. 執行 `啟動本機實測伺服器.py`。
2. 以瀏覽器開啟 `REC_v0.8.x.html`。

## 日常工作區

- 左右側欄等寬，維持左 `1`｜中央 `4`｜右 `1`。
- 左右欄可獨立收合；收合後中央重新 Fit。
- 工作模式：`Analyze／Recipe Preview／Generate`。
- Analyze 子檢視：`Source／Runtime／Split／Overlay`。
- `Recipe Preview UI：PASS`。
- `Parametric Recipe Editing：NOT COMPLETED`。
- 中央控制：`適合視窗／100%／縮小／放大`。

## AI 技術校正區

- 唯一切換按鈕：`進入 AI 校正／返回工作區`。
- 八視圖固定為：
  `Source／Observation → Boundary → Primitive → Topology → Grammar → Fill → Runtime → Difference／QA`。
- 八個獨立 Canvas，預設 `4×2`。
- 左右功能為覆蓋式技術抽屜，不永久壓縮八視圖。
- 八視圖品質指標只讀取同一 `analysisState` 的固定路徑。
- 每項指標保存 `sourcePath／analysisRunId／status／evidenceState`。
- Run 不一致時顯示 `RUN MISMATCH`，不輸出正常品質結論。
- 缺資料、未執行與模組不存在分別顯示 `NO DATA／NOT TESTED／UNAVAILABLE`。

## Source Pixel Isolation

- `true／false` 依欄位語意分別判定 PASS 或 FAIL。
- 缺欄位：`NOT TESTED`。
- 無 Runtime 模組：`UNAVAILABLE`。
- 不再顯示合併狀態 `FAIL / NOT TESTED`。

## 技術狀態

```text
UI LAYOUT／STATUS CONTRACT SMOKE：PASS
REAL OPERATION EFFECT：VALIDATION REQUIRED
PARAMETRIC RECIPE EDITING：NOT COMPLETED
```

本包仍是 `PARTIAL / VALIDATION REQUIRED`，不是正式發布版、穩定版或成熟版。
