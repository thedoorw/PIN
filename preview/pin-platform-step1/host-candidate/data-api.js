"use strict";
/* PIN 資料層 API 抽象（2026-12-28）
 * 統一索引八欄：編號 id、類型 type、標題 title、分類 category、
 * 圖片 image、來源 source、說明 description、狀態 status。
 * 讀取路徑：
 *   1. staticCatalog：repo 內公開 JSON（entries.json / opendesign-136.json），現行路徑。
 *   2. sheetIndex：Google 試算表索引（八欄表頭），需 OAuth 授權後讀取，
 *      私人資料與憑證不進公開分支；未設定 spreadsheetId 時不啟用。
 * 圖片策略：硬碟保留原圖；repo 只放縮圖（image 指向縮圖），
 *   source 指向原始來源；原圖不進公開 repo。
 */
(function (global) {
  const FIELDS = Object.freeze(["id","type","title","category","image","source","description","status"]);
  const SHEET_HEADERS = Object.freeze(["編號","類型","標題","分類","圖片","來源","說明","狀態"]);

  function normalize(row, fallbackType) {
    const get = (...keys) => {
      for (const k of keys) if (row && row[k] !== undefined && row[k] !== "") return row[k];
      return "";
    };
    return {
      id: String(get("id","編號","n") || ""),
      type: String(get("type","類型") || fallbackType || ""),
      title: String(get("title","標題") || ""),
      category: String(get("category","分類") || (Array.isArray(row?.styleTags) ? row.styleTags.join(" · ") : "")),
      image: String(get("image","圖片","img") || ""),
      source: String(get("source","來源","url") || ""),
      description: String(get("description","說明","excerpt") || ""),
      status: String(get("status","狀態","testStatus") || "")
    };
  }

  async function fetchJson(url) {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok) throw new Error(url + " HTTP " + r.status);
    return r.json();
  }

  const staticCatalog = {
    async loadWorks() {
      const data = await fetchJson("./catalog/entries.json");
      if (!data || !Array.isArray(data.items)) throw new Error("作品資料格式不符");
      return data.items;
    },
    async loadOpenDesign() {
      const data = await fetchJson("./catalog/opendesign-136.json");
      if (!data || !Array.isArray(data.items)) throw new Error("OpenDesign 資料格式不符");
      return data.items;
    }
  };

  // 試算表索引讀取：呼叫端在 Google OAuth 授權後傳入 accessToken 與 spreadsheetId。
  // 本輪只建立路徑與欄位對映，未接通正式試算表（PARTIAL）。
  const sheetIndex = {
    headers: SHEET_HEADERS,
    async load({ spreadsheetId, sheetName = "PIN 索引", accessToken }) {
      if (!spreadsheetId || !accessToken) throw new Error("試算表索引尚未設定或未授權");
      const range = encodeURIComponent("'" + sheetName.replaceAll("'", "''") + "'!A:H");
      const r = await fetch(
        "https://sheets.googleapis.com/v4/spreadsheets/" + spreadsheetId + "/values/" + range,
        { headers: { Authorization: "Bearer " + accessToken } });
      if (!r.ok) throw new Error("Sheets HTTP " + r.status);
      const data = await r.json();
      const [head, ...rows] = data.values || [];
      return rows.map(cells => {
        const row = {};
        (head || SHEET_HEADERS).forEach((h, i) => { row[h] = cells[i] || ""; });
        return normalize(row);
      });
    }
  };

  global.PINDataApi = Object.freeze({
    FIELDS, SHEET_HEADERS, normalize, staticCatalog, sheetIndex,
    loadWorks: () => staticCatalog.loadWorks(),
    loadOpenDesign: () => staticCatalog.loadOpenDesign()
  });
})(window);
