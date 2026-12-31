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
      let cargoStudy = false;
      let previousStampMode = false;
      function syncCargoStudy() {
        const menu = document.querySelector('#menuL');
        const button = document.createElement('button');
        button.textContent = cargoStudy ? '返回作品索引' : 'CARGO G937 / 版型研究';
        button.onclick = () => { cargoStudy = !cargoStudy; menu.hidden = true; document.querySelector('[data-menu=L]').setAttribute('aria-expanded','false'); render(); a4.L.sc.scrollTop = 0; };
        menu.append(button);
        if (!cargoStudy) return;
        const {sheet,paper} = a4.L;
        sheet.replaceChildren();
        const unitHeight = 685;
        sheet.style.height = (unitHeight * 2) + 'px';
        paper.style.height = (unitHeight * 2 + parseFloat(sheet.style.top || '0')) + 'px';
        const study = document.createElement('article');
        study.style.cssText = 'position:absolute;inset:0;font:14px/20px Arial,sans-serif;color:inherit';
        for (let i = 0; i < 2; i++) {
          const unit = document.createElement('section');
          unit.style.cssText = 'position:absolute;left:0;right:0;top:' + (i * unitHeight) + 'px;height:' + unitHeight + 'px';
          unit.innerHTML = `<div aria-label="大圖位置" style="position:absolute;left:6px;top:0;width:628px;height:453px;border:1px solid currentColor"></div><div style="position:absolute;left:6px;top:469px;width:300px">Project Name 0${i+1}</div><div style="position:absolute;left:320px;top:469px;width:314px">CARGO G937<br>橫向大圖與雙欄文字配置。<br>Layout study / 0${i+1}</div>`;
          study.append(unit);
        }
        sheet.append(study);
        document.querySelector('#labelL').textContent = 'CARGO G937 / Group 01';
        document.querySelector('#fl').textContent = '01';
      }

      function applyCardLayout() {
        const stampMode = activeOptions.thinkMenu?.sourceId === "opendesign-136";
        let typeStyle = document.getElementById("pad-stamp-type");
        if (!typeStyle) {
          typeStyle = document.createElement("style");
          typeStyle.id = "pad-stamp-type";
          typeStyle.textContent = `body.pad-stamp-type .frame small, body.pad-stamp-type .leaf .foot, body.pad-stamp-type .leaf .foot a, body.pad-stamp-type .leaf .foot button, body.pad-stamp-type .leaf .foot span {font-size:12px!important;line-height:16px!important;}`;
          document.head.append(typeStyle);
        }
        document.body.classList.toggle("pad-stamp-type",stampMode);
        let gridStyle = document.getElementById("pad-full-grid-study");
        if (!gridStyle) {
          gridStyle = document.createElement("style");
          gridStyle.id = "pad-full-grid-study";
          gridStyle.textContent = `
            body.pad-stamp-type main {height:100dvh;}
            body.pad-stamp-type .pad-topbar-mask {height:calc(48px + var(--pad-grid-remainder,0px));}
            body.pad-stamp-type .frame.l, body.pad-stamp-type .frame.r {top:13px;}
            body.pad-stamp-type .frame.grid {top:calc(8px + var(--pad-grid-remainder,0px));}
            body.pad-stamp-type {background:linear-gradient(90deg,var(--left) 50%,var(--right) 50%);}
            body.pad-stamp-type.single[data-side=L] {background:var(--left);}
            body.pad-stamp-type.single[data-side=R] {background:var(--right);}
            body.pad-stamp-type .leaf .foot {bottom:8px;height:16px;min-height:0!important;line-height:16px;}
            body.pad-stamp-type .menu, body.pad-stamp-type .settings {z-index:12;}
            body.pad-stamp-type .nav {bottom:0;height:32px;font-size:14px;line-height:32px!important;}
            body.pad-stamp-type .a4-scroll {top:calc(48px + var(--pad-grid-remainder,0px));bottom:32px;}
            body.pad-stamp-type.guide .sheet:after {display:none;}
            body.pad-stamp-type.guide .a4-paper {outline:none;}
            body.pad-stamp-type.guide .leaf:after {content:"";position:absolute;inset:calc(48px + var(--pad-grid-remainder,0px)) 0 32px;z-index:6;pointer-events:none;background-image:linear-gradient(90deg,transparent calc(var(--pad-cell,16px) - 1px),#43789635 0),linear-gradient(transparent 15px,#43789635 15px);background-size:var(--pad-cell,16px) 16px;background-position:center top;box-shadow:0 -1px 0 #43789635;}
            body.pad-stamp-type.guide .pad-topbar-mask {background:transparent;}
            @media print {body.pad-stamp-type.guide .leaf:after {display:none;}}
          `;
          document.head.append(gridStyle);
        }
        document.documentElement.style.setProperty("--pad-grid-remainder",(window.innerHeight % 16)+"px");
        const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
        const singlePage = document.body.classList.contains("single");
        const gap = Number(activeOptions.cardGapPx ?? 20);
        const rowGap = Number(activeOptions.rowGapPx ?? 20);
        const columns = singlePage ? 2 : 4;
        const fluidContentWidth = Math.min(viewportWidth * Number(activeOptions.contentWidthRatio ?? 0.91), viewportWidth);
        const fluidCardWidth = (fluidContentWidth - gap * (columns - 1)) / columns;
        // 卡片寬度對齊 16px 網格：桌面 17 格 = 272px（高 17 格 = 272px）。
        // 視窗較窄時不超過流體寬度，避免溢出；間距本輪不調整。
        const cardWidth = singlePage
          ? fluidCardWidth
          : Math.min(Number(activeOptions.cardWidthPx ?? 272), fluidCardWidth);
        const contentWidth = cardWidth * columns + gap * (columns - 1);
        const cardHeight = Number(activeOptions.cardHeightPx ?? (singlePage ? 260 : 272));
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
          if (activeOptions.thinkMenu?.sourceId === "opendesign-136") {
            sheet.style.top = "16px";
            cards.forEach((card, i) => {
              Object.assign(card.style, {
                left: (16 + (i % 3) * 208) + "px",
                top: (Math.floor(i / 3) * 208) + "px",
                width: "192px", height: "192px",
                borderRadius: "0", boxShadow: "none", border: "0", background: "transparent"
              });
              card.style.fontSize = "12px";
              card.style.lineHeight = "16px";
              card.querySelectorAll(".cardbody, .name, .cardline, .catalog-meta, .catalog-meta strong, .catalog-meta .id, .catalog-meta .tags, .catalog-meta .source, .cardbody *").forEach(el => {
                el.style.fontSize = "12px";
                el.style.lineHeight = "16px";
              });
              const body = card.querySelector(".cardbody, .catalog-meta");
              if (body) {
                Object.assign(body.style,{padding:"8px 0 0",display:"grid",gridTemplateColumns:"minmax(0,1fr)",gridTemplateRows:"24px 16px",gap:"0",height:"48px",flex:"0 0 48px",minHeight:"0",boxSizing:"border-box"});
                const name=body.querySelector(".name");
                const line=body.querySelector(".cardline");
                const footer=body.querySelector(".card-footer");
                if(name){
                  name.textContent=name.textContent.replace(/\bdesign\b/gi,"").replace(/\s+/g," ").trim();
                  name.removeAttribute("title");
                  name.setAttribute("role","button");
                  name.tabIndex=0;
                  name.style.cursor="pointer";
                  name.onclick=()=>card.querySelector(".od-thumb")?.click();
                  name.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();name.click();}};
                  Object.assign(name.style,{margin:"0",minHeight:"0",maxHeight:"24px",height:"24px",fontSize:"14px",lineHeight:"24px",display:"block",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"});
                }
                if(line) Object.assign(line.style,{margin:"0",minHeight:"0",height:"16px",overflow:"hidden",whiteSpace:"nowrap"});
                if(footer) footer.remove();
              }
              const art = card.querySelector(".art");
              if (art) Object.assign(art.style, {flex: "0 0 75%", borderRadius: "0", border: "1px solid #555", boxSizing: "border-box"});
            });
            if (cards.length) {
              const height = Math.ceil(cards.length / 3) * 208;
              sheet.style.height = height + "px";
              paper.style.height = (parseFloat(sheet.style.top || "0") + height) + "px";
            }
            continue;
          }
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
        thinkRoot.append(head, searchSection, sourceSection, catSection, settingsSection, foot);
        thinkEls = { searchInput, segmented, catList };
        return thinkRoot;
      }
      function syncThinkMenu() {
        const state = activeOptions.thinkMenu;
        const menuR = document.querySelector("#menuR");
        if (!state || !menuR) return;
        const rootEl = ensureThinkMenu();
        menuR.classList.add("pin-think-menu");
        const { searchInput, segmented, catList } = thinkEls;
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
        syncCargoStudy();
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
          const stamp = options.thinkMenu?.sourceId === "opendesign-136";
          if (stamp && !previousStampMode) setGridVisible(true);
          else if (!stamp) setGridVisible(options.gridVisible === true);
          previousStampMode = stamp;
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
