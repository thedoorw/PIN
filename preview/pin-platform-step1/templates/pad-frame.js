(function (global) {
  "use strict";

  const registry = global.PINTemplateRegistry;
  if (!registry) throw new Error("Load template-registry.js before pad-frame.js.");

  registry.register({
    id: "pad-frame",
    label: "PAD 固定 RAW（同源 frame）",
    mount(context) {
      const root = context.root;
      if (!(root instanceof Element)) throw new TypeError("PIN host root is required.");

      const options = context.options || {};
      const frame = document.getElementById(options.frameId || "pad-template-frame");
      if (!(frame instanceof HTMLIFrameElement)) {
        throw new Error("PAD same-origin iframe was not found.");
      }

      let latest = context;
      let childController = null;
      let childDocument = null;
      function onChromePointer(event) {
        if (event.target.closest?.('.frame')) global.dispatchEvent(new Event('pad:chrome-activate'));
      }
      function onChromeKey(event) {
        if ((event.key === 'Enter' || event.key === ' ') && event.target.closest?.('.frame')) global.dispatchEvent(new Event('pad:chrome-activate'));
      }
      const rootHtml = document.documentElement;
      const priorScrollbarGutter = rootHtml.style.scrollbarGutter;
      rootHtml.style.scrollbarGutter = "auto";
      let destroyed = false;
      let lastError = null;

      function getChildRegistry() {
        let childWindow;
        try {
          childWindow = frame.contentWindow;
          if (!childWindow || childWindow.location.origin !== global.location.origin) {
            throw new Error("PAD frame must share the PIN host origin.");
          }
        } catch (error) {
          throw new Error("PAD frame is not same-origin; PIN data was not sent.");
        }

        const childRegistry = childWindow.PINTemplateRegistry;
        if (!childRegistry || !childRegistry.ids().includes("pad-fixed-raw")) {
          throw new Error("The PAD fixed RAW adapter is not ready.");
        }
        return { childWindow, childRegistry };
      }

      function sendToChild() {
        if (destroyed || childController) return;
        try {
          const { childWindow, childRegistry } = getChildRegistry();
          childController = childRegistry.mount("pad-fixed-raw", {
            root: childWindow.document.body,
            records: latest.records || [],
            renderRecord: latest.renderRecord,
            actions: latest.actions,
            options: latest.options || {}
          });
          childDocument = childWindow.document;
          childDocument.addEventListener('pointerdown', onChromePointer, true);
          childDocument.addEventListener('keydown', onChromeKey, true);
          lastError = null;
          frame.removeAttribute("data-template-error");
        } catch (error) {
          lastError = error;
          frame.setAttribute("data-template-error", error.message);
        }
      }

      frame.hidden = false;
      frame.addEventListener("load", sendToChild);
      if (frame.contentDocument && frame.contentDocument.readyState === "complete") {
        sendToChild();
      }

      function update(next) {
        if (destroyed) throw new Error("Template instance has been destroyed.");
        latest = next;
        if (childController) {
          childController.update({
            root: frame.contentDocument.body,
            records: next.records || [],
            renderRecord: next.renderRecord,
            actions: next.actions,
            options: next.options || {}
          });
        } else if (frame.contentDocument && frame.contentDocument.readyState === "complete") {
          sendToChild();
          if (lastError) throw lastError;
        }
      }

      return {
        update,
        destroy() {
          if (destroyed) return;
          destroyed = true;
          frame.removeEventListener("load", sendToChild);
          childDocument?.removeEventListener('pointerdown', onChromePointer, true);
          childDocument?.removeEventListener('keydown', onChromeKey, true);
          childController?.destroy();
          childController = null;
          frame.hidden = true;
          frame.removeAttribute("data-template-error");
          rootHtml.style.scrollbarGutter = priorScrollbarGutter;
        }
      };
    }
  });
})(window);
