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

      function applyCardLayout() {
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

      render = function (...args) {
        originalRender.apply(this, args);
        applyCardLayout();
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
