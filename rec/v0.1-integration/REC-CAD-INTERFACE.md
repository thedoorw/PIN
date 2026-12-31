# REC → CAD Recipe 介面（v0.1-整合）
REC exportRecipe 輸出 kind=REC_RECIPE：
- shapes[]: id/type/fill/parameters/iou/role
  CIRCLE{cx,cy,r} RING{cx,cy,rOuter,rInner}
  RECTANGLE{x,y,w,h,angle} POLYGON{points}
  ARC_SECTOR/ARC_BAND{cx,cy,rOuter,rInner,start,end}
  LINE_SEGMENT{x1,y1,x2,y2,width} STROKE_PATH{segments}
- components[] 圖層元件、layerOrder 前到後
- fields 產生場（concentric/stripe/grid/array）
CAD 端對接：shapes 轉 CAD entity、components 轉圖層、
fields 轉 ARRAY/參數陣列。待 CAD 視窗確認 schema 1.2 對應。
