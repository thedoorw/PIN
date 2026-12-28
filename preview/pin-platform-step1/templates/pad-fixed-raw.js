(function (global) {
  "use strict";

  const registry = global.PINTemplateRegistry;
  if (!registry) throw new Error("Load template-registry.js before pad-fixed-raw.js.");

  function hasRawRuntime() {
    return typeof pinPreviewItems !== "undefined" &&
      typeof pinPreviewPageSize !== "undefined" &&
      typeof state !== "undefined" &&
      typeof render === "function" &&
      typeof makePinCard === "function" &&
      document.querySelector(".a4-scroll") &&
      document.querySelector("#guide");
  }

  registry.register({
    id: "pad-fixed-raw",
    label: "PAD 固定 RAW 雙頁",
    mount(context) {
      if (!hasRawRuntime()) {
        throw new Error("The fixed PAD RAW runtime was not found.");
      }

      const root = context.root;
      if (!(root instanceof Element)) throw new TypeError("Template shell root is required.");

      const originalRecords = pinPreviewItems.slice();
      const originalCardRenderer = makePinCard;
      const originalRender = render;
      let activeOptions = {};

      // ---- 整頁卡片牆（A/B）與雙頁模式 ----
      // A：272px（17格）寬、桌面4欄；B：176px（11格）寬、桌面6欄。
      // 兩類內容共用同一卡片比例（圖 8:5、標題最多兩行），只差尺寸與欄數。
      // 雙頁（spread）保留給適合雙頁的資料類型，不刪能力。
      const LAYOUTS = {
        a: { label: "A 整頁", targetWidth: 272, gap: 20 },
        b: { label: "B 整頁", targetWidth: 176, gap: 16 }
      };
      let wallEl = null, indexEl = null;
      function ensureWall() {
        if (!document.getElementById("pin-wall-style")) {
          const style = document.createElement("style");
          style.id = "pin-wall-style";
          style.textContent = `
            /* 文字四級：導覽 20/24、卡片標題 15/20、選單 13/24、小字 11/16 */
            #pin-index-line { display: flex; justify-content: space-between; gap: 16px;
              margin: 0 auto 20px; padding-bottom: 8px; border-bottom: 1px solid #c9cec4;
              font: 11px/16px Arial,"Noto Sans TC",sans-serif; letter-spacing: .06em; color: #626b64;
              white-space: nowrap; overflow: hidden; }
            body.pin-spread-mode #pin-index-line { position: fixed; z-index: 7; top: 68px; }
            /* 導覽列 48px 凍結（1228-1）：牆面自 48px 起，索引在留白區捲動 */
            #pin-wall { position: fixed; z-index: 6; inset: 48px 0 44px;
              overflow-y: auto; scrollbar-width: none;
              background: #eef0ea; padding: 40px 0 28px; }
            body.pin-wall-mode .a4 { visibility: hidden; }
            #pin-wall::-webkit-scrollbar, .menu::-webkit-scrollbar,
            .settings::-webkit-scrollbar { display: none; }
            .menu, .settings { scrollbar-width: none; }
            .frame[data-menu] { height: 24px; padding: 4px 8px; margin: -4px -8px; border-radius: 8px; } /* 導覽列 48px 凍結：top12 + 24 + 12 */
            .frame[data-menu]:hover { background: #e3e6df; text-decoration: none; }
            .frame.grid { width: 22px; height: 22px; gap: 3px; }
            @media (max-width: 640px) {
              #pin-wall { inset: 48px 0 44px; padding-top: 32px; }
              #pin-index-line { font-size: 10px; margin-bottom: 14px; }
            }
            #pin-wall-grid { display: grid; justify-content: center; margin: 0 auto; }
            #pin-wall .pad-template-card { position: static; }
            #pin-wall-empty { text-align: center; color: #626b64; font: 13px/24px "Noto Sans TC",sans-serif; padding: 48px 0; }
            body.pin-wall-mode .a4-scroll, body.pin-wall-mode .leaf-pages,
            body.pin-wall-mode .leaf .foot a { visibility: hidden; }
            body.guide #pin-wall { background-image:
              linear-gradient(90deg, transparent 15px, #43789635 15px),
              linear-gradient(transparent 15px, #43789635 15px);
              background-size: 16px 16px; }
            body.pin-wall-mode .leaf .foot .nav { visibility: visible; position: fixed; z-index: 8;
              left: 50%; bottom: 10px; transform: translateX(-50%); }
          `;
          document.head.append(style);
        }
        if (!wallEl) {
          wallEl = document.createElement("div");
          wallEl.id = "pin-wall";
          wallEl.innerHTML = "<div id=\"pin-wall-grid\"></div>";
          document.body.append(wallEl);
        }
        if (!indexEl) {
          indexEl = document.createElement("div");
          indexEl.id = "pin-index-line";
          indexEl.innerHTML = "<span id=\"pin-index-left\"></span><span id=\"pin-index-right\"></span>";
        }
        return wallEl;
      }
      function syncIndexLine(layoutId) {
        ensureWall();
        const total = pinPreviewItems.length;
        const pageSize = pinPreviewPageSize;
        const page = Math.floor(state.offset / pageSize) + 1;
        const pages = Math.max(1, Math.ceil(total / pageSize));
        const start = total ? state.offset + 1 : 0;
        const end = Math.min(total, state.offset + pageSize);
        const menu = activeOptions.thinkMenu || {};
        const sourceLabel = (menu.sources || []).find(x => x.id === menu.sourceId)?.label || "";
        const catLabel = (menu.categories || []).find(x => x.id === menu.activeCategory)?.label || "";
        const layoutLabel = layoutId === "spread" ? "雙頁" : LAYOUTS[layoutId].label;
        indexEl.querySelector("#pin-index-left").textContent =
          [sourceLabel, catLabel, total ? String(start).padStart(2,"0") + "–" + String(end).padStart(2,"0") + " / " + total : "0 筆"]
            .filter(Boolean).join(" · ");
        indexEl.querySelector("#pin-index-right").textContent =
          layoutLabel + " · 第 " + page + " / " + pages + " 頁";
        indexEl.style.display = "flex";
      }
      function applyWallLayout(layoutId) {
        const spec = LAYOUTS[layoutId];
        ensureWall();
        document.body.classList.add("pin-wall-mode");
        wallEl.style.display = "block";
        const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
        // 正方形卡：寬高同為整格（A 272=17格、B 176=11格，窄畫面等比縮小）。
        // 整牆置中：內容寬固定後左右留白對稱，索引行與牆同寬對齊。
        const available = Math.max(280, viewportWidth - 64);
        const columns = Math.max(2, Math.floor((available + spec.gap) / (spec.targetWidth + spec.gap)));
        const cardWidth = Math.min(spec.targetWidth,
          (available - spec.gap * (columns - 1)) / columns);
        const cardHeight = cardWidth;
        const contentWidth = columns * cardWidth + spec.gap * (columns - 1);
        const margin = Math.max(16, (viewportWidth - contentWidth) / 2);
        document.body.dataset.pinLayout = layoutId;
        document.body.classList.remove("pin-spread-mode");
        if (indexEl.parentElement !== wallEl) wallEl.prepend(indexEl);
        const grid = wallEl.querySelector("#pin-wall-grid");
        grid.style.width = contentWidth + "px";
        grid.style.gridTemplateColumns = "repeat(" + columns + ", " + cardWidth + "px)";
        grid.style.gap = spec.gap + "px";
        indexEl.style.width = contentWidth + "px";
        indexEl.style.left = ""; indexEl.style.right = "";
        const cards = pinPreviewItems.length
          ? [...document.querySelectorAll(".sheet .pad-template-card")]
          : [];
        grid.replaceChildren(...cards);
        cards.forEach(card => {
          Object.assign(card.style, {
            position: "static", left: "", top: "",
            width: cardWidth + "px", height: cardHeight + "px"
          });
        });
        if (!cards.length) {
          const empty = document.createElement("div");
          empty.id = "pin-wall-empty";
          empty.textContent = "沒有符合條件的內容。";
          grid.replaceChildren(empty);
        }
        wallEl.scrollTop = 0;
        syncIndexLine(layoutId);
      }
      function applyCardLayout() {
        const layoutId = activeOptions.layoutVersion || "a";
        if (layoutId === "a" || layoutId === "b") { applyWallLayout(layoutId); return; }
        document.body.classList.remove("pin-wall-mode");
        document.body.classList.add("pin-spread-mode");
        document.body.dataset.pinLayout = "spread";
        if (wallEl) wallEl.style.display = "none";
        ensureWall();
        if (indexEl.parentElement !== document.body) document.body.append(indexEl);
        indexEl.style.width = "";
        indexEl.style.left = "16px";
        indexEl.style.right = "16px";
        syncIndexLine("spread");
        const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
        const singlePage = document.body.classList.contains("single");
        const gap = Number(activeOptions.cardGapPx ?? 20);
        const rowGap = Number(activeOptions.rowGapPx ?? 20);
        const columns = singlePage ? 2 : 4;
        const fluidContentWidth = Math.min(viewportWidth * Number(activeOptions.contentWidthRatio ?? 0.91), viewportWidth);
        const fluidCardWidth = (fluidContentWidth - gap * (columns - 1)) / columns;
        // 卡片寬度對齊 16px 網格：桌面 17 格 = 272px（高 20 格 = 320px）。
        // 視窗較窄時不超過流體寬度，避免溢出；間距本輪不調整。
        const cardWidth = singlePage
          ? fluidCardWidth
          : Math.min(Number(activeOptions.cardWidthPx ?? 272), fluidCardWidth);
        const contentWidth = cardWidth * columns + gap * (columns - 1);
        const cardHeight = Number(activeOptions.cardHeightPx ?? (singlePage ? 260 : 320));
        const startX = (viewportWidth - contentWidth) / 2;
        const sheetPageWidth = 640;
        // 用 sheet 實際渲染寬度推算縮放（窄畫面 single 模式下
        // clientWidth 猜測與紙面 zoom 不一致，會讓卡片尺寸偏離宣告值）。
        const renderedSheetWidth = Math.min(
          a4.L.sheet.getBoundingClientRect().width || sheetPageWidth,
          a4.R.sheet.getBoundingClientRect().width || sheetPageWidth);
        const scale = Math.min(1, renderedSheetWidth / sheetPageWidth) || 1;

        for (const side of ["L", "R"]) {
          const { sheet, paper } = a4[side];
          const sheetRect = sheet.getBoundingClientRect();
          const cards = [...sheet.querySelectorAll(".pad-template-card")];
          const firstCardTop = cards[0]?.getBoundingClientRect().top ?? sheetRect.top;
          const sideColumnOffset = singlePage ? 0 : (side === "L" ? 0 : 2);
          let bottom = 0;
          cards.forEach((card, i) => {
            const row = Math.floor(i / 2);
            const col = sideColumnOffset + (i % 2);
            const screenLeft = startX + col * (cardWidth + gap);
            const screenTop = firstCardTop + row * (cardHeight + rowGap);
            const left = (screenLeft - sheetRect.left) / scale;
            const top = (screenTop - sheetRect.top) / scale;
            Object.assign(card.style, {
              left: left + "px",
              top: top + "px",
              width: (cardWidth / scale) + "px",
              height: (cardHeight / scale) + "px"
            });
            bottom = Math.max(bottom, top + cardHeight / scale);
          });
          if (cards.length) {
            const sheetHeight = Math.max(0, bottom + 16 / scale);
            sheet.style.height = sheetHeight + "px";
            paper.style.height = (parseFloat(sheet.style.top || "0") + sheetHeight) + "px";
          }
        }
      }


      // ---- THINK 選單：PIN 面板全部控制收進此處 ----
      // 內容分頁、分類、搜尋、舊 PIN 導覽（字樣/設定）都在這裡，
      // host 不再有常駐控制列。狀態與動作由 host 經 options 傳入。
      let thinkRoot = null;
      let thinkEls = null;
      let thinkCategorySignature = "";
      const thinkSearchFocus = { focused: false, start: null, end: null };
      function ensureThinkMenu() {
        if (thinkRoot) return thinkRoot;
        const doc = document;
        if (!doc.getElementById("pin-think-menu-style")) {
          const style = doc.createElement("style");
          style.id = "pin-think-menu-style";
          style.textContent = `
            .menu.r.pin-think-menu { width: min(320px, calc(100vw - 32px)); padding: 0; overflow: hidden auto; }
            .pin-think { font: 13px/24px "Noto Sans TC","Microsoft JhengHei",sans-serif; color: #242b27; }
            .pin-think-head { display: flex; align-items: baseline; gap: 8px; padding: 16px 16px 12px; }
            .pin-think-wordmark { font: 700 20px/24px Arial,sans-serif; letter-spacing: .04em; }
            .pin-think-subtitle { font-size: 11px; color: #626b64; }
            .pin-think-section { padding: 12px 16px; border-top: 1px solid #d8dcd4; }
            .pin-think-label { font-size: 10px; letter-spacing: .14em; color: #626b64; margin: 0 0 8px; }
            .pin-think-search { width: 100%; box-sizing: border-box; font: inherit; font-size: 13px;
              padding: 7px 12px; border: 1px solid #c9cec4; border-radius: 999px; background: #fff; color: inherit; }
            .pin-think-search:focus-visible { outline: 2px solid #242b27; outline-offset: 1px; }
            .pin-think-segmented { display: grid; grid-template-columns: 1fr 1fr; gap: 4px;
              background: #e3e6df; border-radius: 999px; padding: 4px; }
            .menu .pin-think-segmented button { width: auto; text-align: center; white-space: normal;
              padding: 5px 6px; border-radius: 999px; font-size: 12px; line-height: 20px; color: #4a524c; }
            .menu .pin-think-segmented button.active { background: #242b27; color: #f2f0eb; text-decoration: none; }
            .pin-think-segmented .pin-think-count { opacity: .65; font-size: 11px; margin-left: 4px; }
            .pin-think-segmented.layout { grid-template-columns: 1fr 1fr 1fr; }
            .menu .pin-think-cat { display: flex; align-items: center; gap: 8px; width: 100%;
              padding: 6px 8px; border-radius: 8px; font-size: 13px; line-height: 24px; text-align: left; }
            .menu .pin-think-cat:hover { background: #e9ebe4; text-decoration: none; }
            .menu .pin-think-cat.active { background: #242b27; color: #f2f0eb; text-decoration: none; }
            .pin-think-cat .pin-think-cat-label { flex: 1; }
            .pin-think-cat .pin-think-count { font-size: 11px; opacity: .65; }
            .pin-think-cat .pin-think-check { width: 16px; text-align: center; font-size: 12px; }
            .menu .pin-think-settings { display: flex; align-items: center; gap: 8px; width: 100%;
              padding: 6px 8px; border-radius: 8px; font-size: 13px; line-height: 24px; text-align: left; }
            .menu .pin-think-settings:hover { background: #e9ebe4; text-decoration: none; }
            .pin-think-settings .pin-think-cat-label { flex: 1; }
            .pin-think-settings small { display: block; font-size: 11px; line-height: 16px; color: #626b64; }
            .pin-think-foot { padding: 10px 16px 14px; border-top: 1px solid #d8dcd4;
              font-size: 10px; letter-spacing: .08em; color: #626b64; }
          `;
          doc.head.append(style);
        }
        const el = (tag, cls, text) => {
          const node = doc.createElement(tag);
          if (cls) node.className = cls;
          if (text !== undefined) node.textContent = text;
          return node;
        };
        thinkRoot = el("div", "pin-think");
        const head = el("div", "pin-think-head");
        head.append(el("span", "pin-think-wordmark", "PIN"),
                    el("span", "pin-think-subtitle", "個人視覺研究型錄"));
        const searchSection = el("div", "pin-think-section");
        const searchInput = el("input", "pin-think-search");
        searchInput.type = "search";
        searchInput.setAttribute("aria-label", "搜尋");
        const emitSearch = () =>
          activeOptions.thinkActions?.onSearch(searchInput.value);
        searchInput.addEventListener("input", emitSearch);
        searchInput.addEventListener("search", emitSearch);
        searchInput.addEventListener("keydown", e => {
          if (e.key !== "Escape") e.stopPropagation();
        });
        searchSection.append(searchInput);
        const sourceSection = el("div", "pin-think-section");
        sourceSection.append(el("p", "pin-think-label", "內容 CONTENT"));
        const segmented = el("div", "pin-think-segmented");
        segmented.setAttribute("role", "tablist");
        sourceSection.append(segmented);
        const catSection = el("div", "pin-think-section");
        catSection.append(el("p", "pin-think-label", "分類 CATEGORY"));
        const catList = el("div", "pin-think-cats");
        catSection.append(catList);
        const layoutSection = el("div", "pin-think-section");
        layoutSection.append(el("p", "pin-think-label", "排版 LAYOUT"));
        const layoutSeg = el("div", "pin-think-segmented layout");
        const gridBtn = el("button", "pin-think-settings");
        gridBtn.type = "button";
        gridBtn.addEventListener("click", () => {
          const guide = document.querySelector("#guide");
          guide.checked = !guide.checked;
          guide.dispatchEvent(new Event("change", { bubbles: true }));
          syncThinkMenu();
        });
        layoutSection.append(layoutSeg, gridBtn);
        const settingsSection = el("div", "pin-think-section");
        const settingsBtn = el("button", "pin-think-settings");
        settingsBtn.type = "button";
        const settingsText = el("span", "pin-think-cat-label", "網站設定");
        settingsText.append(el("small", "", "外觀 · 管理 · 篩選與備份"));
        settingsBtn.append(settingsText, el("span", "", "›"));
        settingsBtn.addEventListener("click", () =>
          activeOptions.thinkActions?.onOpenSettings());
        settingsSection.append(settingsBtn);
        const foot = el("div", "pin-think-foot", "PAD 面板 · 40 × 60 格");
        thinkRoot.append(head, searchSection, sourceSection, catSection, layoutSection, settingsSection, foot);
        thinkEls = { searchInput, segmented, catList, layoutSeg, gridBtn };
        return thinkRoot;
      }
      function syncThinkMenu() {
        const state = activeOptions.thinkMenu;
        const menuR = document.querySelector("#menuR");
        if (!state || !menuR) return;
        const rootEl = ensureThinkMenu();
        menuR.classList.add("pin-think-menu");
        const { searchInput, segmented, catList, layoutSeg, gridBtn } = thinkEls;
        const searchWasFocused = thinkSearchFocus.focused;
        const selStart = thinkSearchFocus.start;
        const selEnd = thinkSearchFocus.end;
        if (rootEl.parentElement !== menuR) menuR.replaceChildren(rootEl);
        if (searchWasFocused && document.activeElement !== searchInput) {
          searchInput.focus();
          try { searchInput.setSelectionRange(selStart, selEnd); } catch {}
        }
        if (document.activeElement !== searchInput &&
            searchInput.value !== (state.searchValue || "")) {
          searchInput.value = state.searchValue || "";
        }
        searchInput.placeholder = state.searchPlaceholder || "搜尋…";
        segmented.replaceChildren(...state.sources.map(src => {
          const b = document.createElement("button");
          b.type = "button";
          b.setAttribute("role", "tab");
          const active = src.id === state.sourceId;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", String(active));
          b.textContent = src.label;
          const count = document.createElement("span");
          count.className = "pin-think-count";
          count.textContent = src.count ?? "";
          b.append(count);
          b.addEventListener("click", () =>
            activeOptions.thinkActions?.onSource(src.id));
          return b;
        }));
        layoutSeg.replaceChildren(...[["a","A 整頁"],["b","B 整頁"],["spread","雙頁"]].map(([id,label]) => {
          const b = document.createElement("button");
          b.type = "button";
          const active = (state.layout || "a") === id;
          b.classList.toggle("active", active);
          b.setAttribute("aria-pressed", String(active));
          b.textContent = label;
          b.addEventListener("click", () =>
            activeOptions.thinkActions?.onLayout(id));
          return b;
        }));
        const gridOn = document.querySelector("#guide")?.checked === true;
        gridBtn.setAttribute("aria-pressed", String(gridOn));
        gridBtn.replaceChildren();
        const gridLabel = document.createElement("span");
        gridLabel.className = "pin-think-cat-label";
        gridLabel.textContent = "網格線";
        const gridState = document.createElement("span");
        gridState.textContent = gridOn ? "開 ✓" : "關";
        gridBtn.append(gridLabel, gridState);
        const signature = state.sourceId + "|" + state.activeCategory + "|" +
          state.categories.map(c => c.id + ":" + c.count).join(",");
        if (signature !== thinkCategorySignature) {
          thinkCategorySignature = signature;
          catList.replaceChildren(...state.categories.map(cat => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "pin-think-cat";
            const active = cat.id === state.activeCategory;
            b.classList.toggle("active", active);
            b.setAttribute("aria-pressed", String(active));
            const check = document.createElement("span");
            check.className = "pin-think-check";
            check.textContent = active ? "✓" : "";
            const label = document.createElement("span");
            label.className = "pin-think-cat-label";
            label.textContent = cat.label;
            b.append(check, label);
            if (cat.count !== null && cat.count !== undefined) {
              const count = document.createElement("span");
              count.className = "pin-think-count";
              count.textContent = cat.count;
              b.append(count);
            } else {
              const chevron = document.createElement("span");
              chevron.textContent = "›";
              b.append(chevron);
            }
            b.addEventListener("click", () =>
              activeOptions.thinkActions?.onCategory(cat.id));
            return b;
          }));
        }
      }

      render = function (...args) {
        // shell render 會清空 THINK 選單，先記住搜尋焦點與游標，syncThinkMenu 還原，
        // 否則逐字輸入會在第一個字母後失去焦點。
        if (thinkEls) {
          thinkSearchFocus.focused = document.activeElement === thinkEls.searchInput;
          thinkSearchFocus.start = thinkSearchFocus.focused ? thinkEls.searchInput.selectionStart : null;
          thinkSearchFocus.end = thinkSearchFocus.focused ? thinkEls.searchInput.selectionEnd : null;
        }
        originalRender.apply(this, args);
        applyCardLayout();
        syncThinkMenu();
      };
      const guide = document.querySelector("#guide");
      const originalGridVisible = guide.checked;
      let destroyed = false;
      let mounted = false;

      function setGridVisible(value) {
        guide.checked = value;
        document.body.classList.toggle("guide", value);
      }

      function update(next) {
        if (destroyed) throw new Error("Template instance has been destroyed.");
        if (!next || !Array.isArray(next.records)) {
          throw new TypeError("PAD template expects host records.");
        }
        if (typeof next.renderRecord !== "function") {
          throw new TypeError("PAD template expects host renderRecord(group).");
        }

        const options = next.options || {};
        activeOptions = options;
        pinPreviewItems.splice(0, pinPreviewItems.length, ...next.records);
        makePinCard = function (group) {
          const card = next.renderRecord(group, next.actions);
          if (!card || card.nodeType !== 1) {
            throw new TypeError("renderRecord() must return an Element.");
          }
          card.classList.add("pad-template-card");
          return document.adoptNode(card);
        };

        if (Number.isInteger(next.pageIndex) && next.pageIndex >= 0) {
          state.offset = next.pageIndex * pinPreviewPageSize;
        } else if (!mounted) {
          state.offset = 0;
        } else {
          state.offset = 0;
        }

        if (!mounted || Object.prototype.hasOwnProperty.call(options, "gridVisible")) {
          setGridVisible(options.gridVisible === true);
        }
        mounted = true;
        render();
      }

      update(context);
      return {
        update,
        destroy() {
          if (destroyed) return;
          destroyed = true;
          document.body.classList.remove("pin-wall-mode");
          wallEl?.remove(); indexEl?.remove();
          pinPreviewItems.splice(0, pinPreviewItems.length, ...originalRecords);
          makePinCard = originalCardRenderer;
          render = originalRender;
          state.offset = 0;
          setGridVisible(originalGridVisible);
          render();
        }
      };
    }
  });
})(window);
