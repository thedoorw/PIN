# REC v0.1-整合：AI 圖像分析工具（2026-12-30 使用者定）

全新 REC：AI 操作的圖像分析與拆解工具，人可監督。
平台殼：v0.8.x 八視圖 AI 校正區＋analysisState（本目錄）。
引擎：現行實證引擎逐個接入對應視圖，每接一個以
standard-10 回歸＋PosterLad 實測證明有效，持續優化。
版本維持 v0.1＋說明後綴，完成才升版。
先集中 Muse，里程碑後進 GitHub 供 GPT 使用。

## 接入地圖
| 視圖 | 接入引擎 | 狀態 |
|---|---|---|
| Source/Observation | 影像匯入 | 待接 |
| Boundary | VTracer 輪廓 | adapter 已接（輪廓輸入） |
| Primitive | 幾何取代＋筆畫拆解 | 已接，六代理全取代 IoU≥0.9978 |
| Topology | 圖層元件＋遮擋順序 | 已接（元件數與舊量測一致） |
| Grammar | 產生規律歸納 | 已接（Balanza2/Concerto1/Maze2 場）；v0.8 grammar 對照待驗 |
| Fill | v0.8.x fill-separation 驗證 | 待驗 |
| Runtime | 重排工作區 | 元件層已通，UI 接線待做 |
| Difference/QA | 重組一致率 | 已接；信心報告待做 |

## 驗證
- 每引擎接入後跑 standard-10 回歸與合成代理量測。
- PosterLad 逐件實測證明拆解正確完整（原圖不公開、不上傳第三方）。
- 低信心由 AI 逐視窗裁決，裁決寫回規則。

## 2026-12-30 首輪接入量測（合成代理，非原作）
adapter `js/rec-engine-adapter.js` 將現行引擎寫入 analysisState 八視圖路徑。六代理 Primitive 全取代、IoU 0.9978–1；Topology 元件數與舊量測一致；Fill NOT TESTED；agreement 低者（Concerto 0.6859/Balanza 0.8096）為代理形狀重疊構造所致，非引擎退步。
