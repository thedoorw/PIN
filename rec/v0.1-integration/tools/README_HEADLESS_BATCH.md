# REC Headless Batch Runner

此工具繞過受管理 Chromium 對 `file://`、`data:` 頁面導航的封鎖，但不繞過 REC 正式分析流程。

執行方式：

```bash
python tools/REC_Headless_Batch_Runner.py \
  --root . \
  --output ./validation-output \
  --workers 3
```

執行原理：

1. Chromium 保持在 `about:blank`。
2. 使用 `page.set_content()` 建立 REC 原始 DOM。
3. 按主程式 HTML 的順序注入正式 JavaScript 模組。
4. 將本地圖片編碼為瀏覽器 `Image` 可讀的 data URL。
5. 呼叫正式 `__readerAPI.loadBatchImageCase()`。
6. 由 REC Recipe Runtime 重建並輸出 QA。

Python 只負責批次調度與 JSON 證據序列化，不執行幾何分析、Recipe 生成或影像重建。

輸出包含：

- `report.json`
- `manifest.executed.json`
- 每件案例的 `result.json`
- 每件案例的 `evidence.compact.json`
- 確定性重跑證據

`evidence.compact.json` 是可核對的壓縮追溯，不包含完整原始 Analysis State，因此不能單獨作為正式成熟版的完整 PASS 證據。

## 強制隔離模式

若個別影像可能讓 Chromium 主執行緒長時間阻塞，使用：

```bash
python tools/REC_Isolated_Batch_Launcher.py \
  --root . \
  --output ./validation-output \
  --parallel 2 \
  --hard-timeout-seconds 90
```

每件圖會使用獨立 Python／Chromium 行程；逾時案例標示 `TIMEOUT`，其餘案例繼續執行。
