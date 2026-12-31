# REC v0.1-整理 盤點（2026-12-30）

## 相依盤點
- js/ 原 162 檔；HTML 載入 138；未載入 24（其中 4 為新接入引擎
  rec-current-*＋adapter，已接線載入）。
- 資料移出：benchmark-data 兩檔 2.8MB 移至 data/，HTML 路徑已更新。
  js/ 由約 4.4MB 降至 1.6MB，160 檔。

## 刪除候選（20 檔，未載入，未刪——等使用者確認）
geometry-reasoning-contract-self-test、rec-boolean-normalizer、
rec-complex-boolean-engine、rec-design-history、rec-failure-classifier、
rec-geometry-dsl（v2 為現役）、rec-gradient-paint-engine、
rec-icad-roundtrip-adapter、rec-incremental-constraint-solver、
rec-interactive-geometry-editor、rec-organic-grammar-engine
（v2 為現役）、rec-parameter-dependency-graph、rec-recipe-sync-engine、
rec-robust-geometry-kernel、rec-segmented-spline-engine、
rec-structural-phenomena-matrix、rec-technical-integration-controller、
rec-technical-status、rec-topology-validation-engine、
rec-variant-comparison。
判定依據：HTML 未載入＝非現役；刪前需再查動態引用。

## 多代引擎現役判定（載入中）
- geometry：kernel＋decision＋hypothesis＋integrated＋shared-core
  並存載入，需逐一查引用定權威，下一階段。
- grammar：posterlad（權威）＋organic-v2＋candidate＋composition。
- topology：boolean-compiler＋graph-v2＋reasoning。
- boundary：engine＋grammar＋tree。

## 碎片合併計畫
87 檔 <20 行：依領域合併（rec-* 小模組按 geometry/grammar/
topology/evidence 分組），每組合併後跑 standard-10＋八視圖驗證。
ES module 轉換在合併後進行（CAD 路線：先合併、後 ESM）。

## 第二階段（2026-12-30）
- 輪廓擷取改善：量化 16 色＋近色合併（距離<42）。
  Basics 23→8 輪廓、IoU 0.385→0.863；Maze 96→37 輪廓、
  IoU 0.156→0.269、agreement 0.261→0.877；
  Polychrome IoU 0.913→0.975、Gradience 0.836→0.987。
  Reflections 輪廓 43→167（色數增加副作用，待自適應色數）。
- 權威判定：Primitive/Topology/Grammar 以現行引擎
  （rec-current-*）為權威；v0.8 geometry/grammar/topology
  多為 11–81 行 stub，保留供 UI 指標，逐步退役。
  shared-geometry-core 引用 0，加入刪除候選（共 21 檔）。
- 碎片合併與 ESM：下一階段，先合併 self-test 與 stub 群。

## 第三階段（2026-12-31）
- 自適應色數：輪廓 >80 自動強合併。Reflections 167→13 輪廓、
  7.0s→0.56s、agreement 1（IoU 0.9996→0.8395 取捨明示）。
- 碎片合併：self-test 兩檔合併為 rec-self-tests.js，
  原檔存 archive-v08/merged-originals/；js 160→159 檔。
- ESM 入口：js/rec-engine.mjs（引擎 UMD 過渡期）。
- 下一階段：stub 群合併（grammar/topology）、Maze 筆畫拆解強化。
