# REC v0.1-整合 完整階段報告（2026-12-30）

## 已接通（八視圖）
Source/Observation（匯入）→ Boundary（輪廓）→ Primitive（幾何取代）
→ Topology（圖層/遮擋）→ Grammar（產生規律歸納）→ Fill（stroke/fill
角色）→ Runtime（元件重排）→ Difference/QA（重組一致率）。
adapter 將現行引擎寫入 analysisState，指標帶出處合約。
AI 裁決迴路：lowConfidence 清單＋adjudicate 寫回
humanCorrections/decisionTrace，可操作已驗證。

## 合成代理量測（非原作）
六件 Primitive 全取代 IoU 0.9978–1；Topology 元件數與舊量測一致；
Grammar 歸納場成立；Fill PASS。

## PosterLad standard-10 真海報量測（本機，未公開原圖）
管線：量化分色→連通元件輪廓→adapter 八視圖，十件全跑通，
每件 0.3–1.4 秒。結果見 STANDARD10-RESULTS.json。
- 強：Arial IoU 0.974、Rotations 0.981、Reflections 0.951
  （agreement 1.0）、Polychrome 82/95 取代 IoU 0.913。
- 弱：Maze 14/96、Basics 8/23——輪廓擷取是瓶頸：
  量化分色把連通牆與大色塊切碎，FREEFORM 暴增。
  這不是幾何引擎問題，是輸入層問題；VTracer 輪廓
  （瀏覽器端）品質高於本機量化擷取，下一步接它。
- agreement 多數偏低：可見色區重建形狀互相重疊，
  指標需改以原圖像素比對，列為下一輪修正，不灌分。

## 誠實邊界
- 八視圖 UI 渲染接線未做（adapter 與狀態層已通，畫面層待接）。
- Fill 為角色分類，未含漸層分析。
- 真海報拆解「正確完整」尚未證明：形狀級部分成立，
  構成級在真圖上未驗證完成。持續優化方向：
  VTracer 輪廓輸入、像素級 agreement、同色拆分。

## 2026-12-31 上午進展
- 面積加權 IoU 上線：standard-10 十件 IoU 0.935–0.987
  （Maze 0.269→0.935，公平指標；非灌分，碎片面積小）。
- 碎片歸類：小 FREEFORM 標 detail，不計為結構失敗。
- stub 合併：grammar/topology/boundary/geometry 四群，
  js 162→145 檔、script 140→129，原檔存 archive。
- 八視圖畫面頁 eight-view.html 完成（合成代理示範）。
- 真海報八視圖模式：eight-view.html?poster=pl050（本機輪廓資料）。
- 健康度重評：B → B+（js 145 檔、資料移出、權威定版、
  stub 四群合併、ESM 入口、面積加權指標）。
  扣分：tiny 模組仍 80、script 129 未全 ESM、21 刪除候選未清。
## 里程碑清單（本機累積，未 push）
v0.1-integration/ 全目錄＋tests/ 新檔；push 前依不盲簽
先列檔數/大小/卡數等使用者決定。
- 對稱/重複形狀/角點分組偵測補齊（基準差距三項全補）。
- tiny 合併 50 檔：js 145→96、script 129→80。
- 健康度 B+ → A-（模組數與載入大幅收斂；扣分：ESM 未全轉、
  21 刪除候選未清、八視圖真海報畫面驗證未截圖）。
- ESM 全鏈完成：rec-engine.mjs import 五模組實測 OK
  （RECTANGLE IoU 1）。八視圖截圖驗證待預覽通道。
- Recipe 配方輸出完成：exportRecipe 匯出形狀參數/元件/圖層順序/
  產生場/對稱/角點/裁決；PL-050 真海報配方已產出
  （9 形狀、8 元件，本機 data/pl050-recipe.json）。
  四層（描邊/形狀/構成/配方）全通。
- posterlad-75 全量量測：75/75 跑通，面積加權 IoU 中位數 0.9847，
  全部 ≥0.9，最弱 PL-005 Now 0.9199、Curves 0.935、Maze 0.935。
  結果 POSTERLAD75-RESULTS.json（本機，未公開原圖）。
- agreement 低件分析：19 件 <0.7 但 IoU 多 >0.98，
  是重組指標對重疊補全形狀的定義問題，非拆解失敗；
  下一階段改像素級 agreement。
- grammar 歸納：47/75 為 0，重複形狀群已納入產生場，重測中。
- grammar 重測：歸納為 0 的件數下降（見報告數字），IoU 不變。

## 2026-12-31 新視窗接續：像素 agreement＋弱件＋八視圖驗證
- 輪廓抽取補 holes（環/邊框內部、色塊內遮擋形狀）：Curves 大色塊
  不再誤判矩形，IoU 0.935→0.9944；重組一致率全量中位數
  0.9901→0.9983、最低 0.0463→0.6286。
- 細線（1-2px 共線輪廓）辨識為 LINE_SEGMENT、L/U/邊框退化輪廓
  重建為正交 STROKE_PATH：Now 0.9199→0.9524、Maze 0.9353→0.9759
  （取代 9/37→36/37）、Curves 取代 25/40→31/40。
- 像素級 agreement 改顏色＋圖層順序感知（topmost fill 比對、holes
  兩側排除、畫布尺寸傳入不寫死 500）：posterlad-75 中位數 0.9939、
  最低 0.9526；coverageAgreement 保留舊二值指標。
- 全量回歸：75/75，面積加權 IoU 中位數 0.9847→0.9872、最低
  0.9199→0.9260（新最弱 Reflections；其 -0.035 與 United -0.019
  是 holes 誠實計入，非退步）、取代總數 2465→2639/3377、
  grammar 為 0 仍 4 件。standard-10 與 smoke/integration/
  composition/layer/proxy 測試全 PASS。
- 八視圖：繪圖參數名修正（center/radius 等）、holes evenodd、
  真海報模式重繪畫布、mono 跳過近白背景、Difference 顯示像素
  agreement。瀏覽器截圖 BLOCKED（VM Chrome WebGL domain policy），
  改 Node 狀態＋PIL 渲染八面板驗證（合成代理＋PL-050 本機輪廓，
  八面板皆非空白），圖在 v0.1-integration/evidence/，誠實標示
  非瀏覽器截圖；預覽通道恢復後再補真截圖。
- 本機未 push（中午前不推照舊）；待決不變：21 檔刪除、push 與否。
- 下一階段自動接續：新最弱 Reflections 0.926／United 0.9513 診斷優化。
- 續攻新最弱：多邊形明顯優於語意/筆畫擬合時優先多邊形
  （Reflections 0.926→0.9948、Now 再升至 0.9945）；新增
  ROUNDED_RECTANGLE 候選（United 0.9513→0.9803）。
  全量重測：75/75，IoU 中位數 0.9901、最低 0.9756
  （Rotations），像素 agreement 中位數見 POSTERLAD75-RESULTS.json，
  既有測試全 PASS。本機未 push。

## 2026-12-31 續：Rotations/Rhythm＋grammar 為 0 處理
- 多邊形簡化目標 IoU 0.97→0.99、頂點預算 32（預算只管語意
  多邊形，FREEFORM outline 保持高保真）：Rotations 0.9756→0.9899、
  Rhythm 0.9787→0.9989。
- grammar：重複形狀分組忽略顏色（同尺寸不同色＝同一規則＋色盤
  參數）、陣列尺寸分桶＋2D 格陣列、BAND_FIELD 寬帶歸納、
  composition bbox 修正（polygon/ellipse/stroke）。
  原 grammar 為 0 四件全脫零：Ballen 0→2、Tubes 0→1、
  Rainbow Ribbon 0→4、Parallela 0→1。現剩 Spots 1 件為 0
  （有機散點無重複規則，誠實標示；先前靠 size=0 分組灌出 1）。
- 全量回歸：75/75，IoU 中位數 0.9901→0.9965、最低
  0.9756→0.9818（United，圓角半徑候選加密後再小升），
  像素 agreement 中位數 0.9971，grammar 中位數 6→8。
  取代總數 2639→2587（細多邊形頂點逾 16 改列 FREEFORM，
  IoU 換取捨，明示）。既有測試全 PASS。本機未 push。

## 2026-12-31 續：United/Fortuna＋Spots 散點
- 逐角半徑圓角矩形（cornerRadii 擬合）：United 0.9831→0.9900，
  大色塊 IoU 0.9678→0.9804。
- 邊框筆畫：中心線合併、正交比例門檻（曲線筆畫不再誤判邊框）、
  分數改點覆蓋率×面積比（舊 0.97 封頂是灌水）：Fortuna 誠實
  0.9836（舊 0.9862 含灌水）、Maze 0.9955→0.9972、Now 0.9950。
- SCATTER_FIELD 散點歸納（嚴格門檻）：Spots grammar 0→1，
  posterlad-75 grammar 為 0 全清（1→0）。
- 全量：75/75，IoU 中位數 0.9965→0.9968、最低 0.9818→0.9836，
  像素 agreement 中位數 0.9971，測試全 PASS。本機未 push。

## 2026-12-31 續：Fuerte/Purple_Glow
- 多邊形頂點上限 16→20、高保真 outline 優先規則、近完美多邊形
  邊際放寬：Fuerte 0.9889→0.9951、Purple_Glow 0.9893→0.9961
  （像素 agreement 0.9596→0.9817）。
- 全量：75/75，IoU 中位數 0.9968→0.9977、最低 0.9836（Fortuna），
  低於 0.99 剩 2 件（Fortuna、Rotations），測試全 PASS。本機未 push。

## 2026-12-31 續：Fortuna/Rotations，75 件全過 0.99
- 邊框對角尖端線段納入重建；弱語意擬合（<0.95）且高保真
  outline（<=48 點、>=0.97）明顯更好時選 outline。
  Fortuna 0.9836→0.9923、Rotations 0.9899→0.9978。
- 全量：75/75，IoU 中位數 0.9977、最低 0.9900（United），
  全部 >=0.99；像素 agreement 中位數見結果檔，測試全 PASS。
  本機未 push。下一階段：United/Basics 等 0.990-0.992 區間與
  配方/構成級驗證。

## 2026-12-31 里程碑 push 準備
- 使用者批准刪除 21 檔死碼（96,094 bytes，js 102→81 檔；
  shared-geometry-core 一併移除 HTML 載入標籤，查無使用）並
  push REC 里程碑到 PIN PAD rec/（由 M 以 token 推）。
- 刪除後全量回歸不退步：75/75，IoU 中位數 0.9977、最低
  0.9900，測試全 PASS，HTML 引用完整、js 語法全過。
- push manifest：workspace/REC/PUSH-MANIFEST-20261231.json
  （path 以 rec/ 開頭、file 本機絕對路徑；不含 PosterLad 原圖、
  benchmark 嵌入圖片、大型證據）。

## 2026-12-31 新設計家通用性驗證
- Tony Sjöman、Evan Hecox 建檔 RESEARCH-ASSETS，各 4 件
  本機裁切量測（不公開原圖）：Tony IoU 0.9875–0.9985、
  取代 59%；Evan IoU 0.9947–0.9996、取代 77%；
  PosterLad 取代 83%。形狀級成立、語意級部分、構成/配方
  未驗證。缺模組：透視校正、半透明分解、TYPE_BLOCK 歸納、
  紋理遮罩、建築/字形產生器。
- 拱門候選 ARCH_* 完成，合成 IoU 0.9995，測試全 PASS。
  本機未 push（research-data 原圖不進 manifest）。

## 2026-12-31 TYPE_BLOCK 與構成/配方驗證
- induceTypeBlocks：字形行聚類，合成信心 1，Evan 海報二
  2 行、Tony 無誤判；接入 grammar 與 recipe fields。
- 構成/配方驗證測試全 PASS：遮擋補全、圖層順序、重組
  agreement、配方匯出、變體縮放換色一致率 1.0000。
- Tony/Evan 配方 agreement 0.9982–1，產生場 0–2（稀疏，
  明示未成立）。本機未 push。

## 2026-12-31 建築量體/字形產生器
- induceMassingField / induceGlyphField 接入 recipe fields；
  Tony/Evan 8 件產生場總數 1–3/件，測試全 PASS，
  PosterLad 弱件不退步。本機未 push。

## 2026-12-31 紋理遮罩與透視校正評估
- 紋理遮罩兩模式 A/B 完成，結論選用非預設。
- 透視校正工具完成，合成 agreement 0.9952，Tony 裁切
  IoU 提升。測試全 PASS。本機未 push。

## 2026-12-31 紋理自動選模與四角偵測評估
- auto 選模每件最佳/近最佳；四角 Hough 原型合成接近、
  實景失敗，明示。測試全 PASS。本機未 push。

## 2026-12-31 OpenCV 四角偵測（隔離 vendor-test）
- 合成四角誤差約 2px；Tony 3/6 偵測面板、3/6 null
  （充滿畫面）；Evan 6/6。
- 偵測四角校正量測：TS-02 IoU 0.9995（裁切 0.9953）、
  TS-01 0.9985（裁切 0.9953）。測試全 PASS。本機未 push。
