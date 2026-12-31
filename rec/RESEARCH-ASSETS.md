# 設計家風格研究資產
建立：2026-12-30 使用者定「成為我的研究資產」

## 記錄格式（每位設計家）
- 風格語言
- 幾何可拆程度
- REC 可萃取部分
- 缺的模組
- 測試清單與結果

## 已建檔
1. PosterLad — 幾何抽象、格線同心圓色塊；清單 posterlad-archive/test-list.md；自動擷取 7/7，幾何取代進行中

## 技術研究：圖層拆解（2026-12-30，使用者定：擁有技術、不接 Google）
- Nano Banana 3（Google，2026-12-08）：平面圖拆 3–6 層對齊 RGBA＋背景補畫；生成式推測、非像素還原、API 付費。只作能力參照，不接。
- Qwen-Image-Layered（開源權重 Apache-2.0，CVPR 2026）：端到端擴散模型拆可變層數 RGBA、可遞迴拆、可匯出 PSD；同等能力可自架擁有，但 20B 級模型需 GPU，瀏覽器/VM 跑不動。
- 管線組裝路線（training-free）：SAM 分割＋Depth Anything 深度排序＋擴散 inpainting 補遮擋，元件皆開源；仍需 GPU 較小。
- REC 解析路線（自有）：平面幾何設計域內，色層剝離＋遮擋順序推理＋幾何擬合補全被擋形狀（圓被矩形擋住→擬合完整圓），瀏覽器可跑、結果精確可量測。PosterLad 類風格適用，照片類不適用。

## REC 同類技術盤點（2026-12-30 使用者要求重新思考）
- 成熟產品（描圖級）：Vectorizer.AI、Recraft、Adobe Image Trace、Figma Vectorize、Vector Magic——輸出乾淨貝茲路徑/可編輯圖層，但不辨識語意幾何（圓/環/弧參數）、不歸納產生規律、無配方。
- 研究級（最接近 REC）：AmodalSVG（VLM 語意剝層＋inpainting 補全＋分層向量化，code 未釋出）、HALO（遮擋圖＋生成補全＋向量路徑）、Pixel2Primitives（SAM+VLM 幾何還原）、Qwen-Image-Layered（RGBA 拆層）。皆需 GPU/VLM、針對自然影像、非參數配方。
- 結論：世界上沒有成熟完整的 REC 等價物（海報幾何→語意參數→產生器配方→CAD）。REC 差異化成立；可借鑑 AmodalSVG 剝層順序與 HALO 遮擋圖概念，引擎維持解析路線、技術自己擁有。

## PosterLad 量測更新（2026-12-31）
75 件全量：IoU 中位數 0.9847 全 ≥0.9；grammar 產生場中位數 6；
最弱 Now/Curves/Maze。風格語言：平色幾何、強對稱與重複、
同心/條紋/格線產生規律，REC 形狀級與構成級皆可萃取。
