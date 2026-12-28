"use strict";
/*
 * PIN 平台內容來源層（PLATFORM-STEP1）
 *
 * PIN 平台裝兩種屬性不同的內容，各有獨立分頁、不混清單：
 *   - pin-works       原本作品（catalog/entries.json，卡片與管理功能在 app.js）
 *   - opendesign-136  OpenDesign 案例（catalog/opendesign-136.json，本檔提供分類與卡片）
 *
 * 每個 source 自己負責：資料載入、分類清單、搜尋欄位、卡片建立。
 * 面板（app.js）只管分頁/模板切換與把當前 source 的 records 交給模板；
 * 模板（pin-gallery / pad-frame）只管排列，不讀 catalog、不分 source。
 */
(function (global) {
  const OD_CATEGORIES = ["全部", "網站", "應用程式", "儀表板", "簡報", "平面及其他", "動態"];

  // 與 OpenDesign-136 固定版原頁相同的分類推導（由 title 關鍵字）。
  function odCategory(title) {
    const t = String(title || "");
    if (/motion|animation|video|showreel/i.test(t)) return "動態";
    if (/dashboard/i.test(t)) return "儀表板";
    if (/app design|game design/i.test(t)) return "應用程式";
    if (/website|webpage|landing/i.test(t)) return "網站";
    if (/presentation|slides|deck/i.test(t)) return "簡報";
    return "平面及其他";
  }

  const make = (tag, cls, value) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (value !== undefined) el.textContent = String(value);
    return el;
  };

  // Prompt detail：在卡片所在的 document 開 dialog，
  // 這樣 PIN 面板與 PAD frame（卡片被 adopt 進 frame）都能顯示。
  function openOpenDesignDetail(item, anchorEl) {
    const doc = (anchorEl && anchorEl.ownerDocument) || document;
    let dialog = doc.querySelector(".od-detail-dialog");
    if (!dialog) {
      dialog = make("dialog", "od-detail-dialog");
      dialog.innerHTML =
        '<div class="od-detail-head"><h2 class="od-detail-title"></h2>' +
        '<button type="button" class="od-detail-close">關閉</button></div>' +
        '<img class="od-detail-img" alt="">' +
        '<p class="od-detail-kicker">SUGGESTED PROMPT / 摘錄</p>' +
        '<p class="od-detail-excerpt"></p>' +
        '<a class="od-detail-source" target="_blank" rel="noopener noreferrer">查看原頁完整 Prompt ↗</a>';
      dialog.querySelector(".od-detail-close").addEventListener("click", () => dialog.close());
      doc.body.append(dialog);
    }
    dialog.querySelector(".od-detail-title").textContent = item.title;
    const img = dialog.querySelector(".od-detail-img");
    img.src = item.img;
    img.alt = item.title;
    dialog.querySelector(".od-detail-excerpt").textContent = item.excerpt || "";
    dialog.querySelector(".od-detail-source").href = item.url;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  // OpenDesign 卡片：沿用 PIN 卡片的結構 class（art/cardbody/name/cardline/card-footer），
  // 讓同一 PAD 模板 adapter 不分 source 都能排版；內容欄位保留 OpenDesign 屬性。
  function buildOpenDesignCard(item) {
    const card = make("article", "card od-card");
    card.dataset.sourceId = "opendesign-136";
    card.dataset.odN = String(item.n);
    const art = make("div", "art");
    const thumb = make("button", "od-thumb");
    thumb.type = "button";
    thumb.setAttribute("aria-label", "查看 Prompt：" + item.title);
    const img = document.createElement("img");
    img.loading = "lazy";
    img.alt = item.title;
    img.src = item.img;
    img.onerror = () => {
      img.remove();
      thumb.append(make("span", "pending", "縮圖無法載入 · 點此查看"));
    };
    thumb.append(img);
    thumb.addEventListener("click", () => openOpenDesignDetail(item, card));
    art.append(thumb);
    card.append(art);

    const body = make("div", "cardbody");
    const title = make("div", "name", item.title);
    title.title = item.title;
    body.append(title);
    const line = make("div", "cardline");
    line.append(make("span", "od-num",
      String(item.n).padStart(3, "0") + " / " + (item.category || odCategory(item.title))));
    body.append(line);

    const footer = make("div", "card-footer od-card-footer");
    const detailBtn = make("button", "od-detail-btn", "查看 Prompt");
    detailBtn.type = "button";
    detailBtn.addEventListener("click", () => openOpenDesignDetail(item, card));
    const link = make("a", "card-source-link", "原作品 ↗");
    link.href = item.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    footer.append(detailBtn, link);
    body.append(footer);
    card.append(body);
    return card;
  }

  const SOURCES = Object.freeze([
    Object.freeze({
      id: "pin-works",
      label: "原本作品",
      catalogUrl: "./catalog/entries.json",
      categories: Object.freeze(["全部", "海報", "字體", "成熟作品", "研究文件"]),
      searchFields: Object.freeze(["id", "title", "description", "credit", "note"])
    }),
    Object.freeze({
      id: "opendesign-136",
      label: "OpenDesign-136",
      catalogUrl: "./catalog/opendesign-136.json",
      categories: Object.freeze(OD_CATEGORIES.slice()),
      searchFields: Object.freeze(["n", "title", "category", "excerpt"])
    })
  ]);

  global.PINContentSources = Object.freeze({
    SOURCES,
    OD_CATEGORIES,
    odCategory,
    buildOpenDesignCard,
    openOpenDesignDetail,
    async loadOpenDesign() {
      const r = await fetch("./catalog/opendesign-136.json", { cache: "no-cache" });
      if (!r.ok) throw new Error("opendesign catalog HTTP " + r.status);
      const data = await r.json();
      if (!data || !Array.isArray(data.items)) throw new Error("OpenDesign 資料格式不符");
      return data.items;
    },
    filterOpenDesign(items, category, term) {
      const q = String(term || "").trim().toLowerCase();
      return items.filter(item =>
        (category === "全部" || (item.category || odCategory(item.title)) === category) &&
        (!q || [item.n, item.title, item.category || odCategory(item.title), item.excerpt]
          .join(" ").toLowerCase().includes(q)));
    }
  });
})(window);
