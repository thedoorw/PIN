(function (global) {
  "use strict";

  const registry = global.PINTemplateRegistry;
  if (!registry) throw new Error("Load template-registry.js first.");

  registry.register({
    id: "pin-gallery",
    label: "PIN 作品卡片",
    mount(context) {
      const root = context.root;
      if (!(root instanceof Element)) throw new TypeError("Template root is required.");

      function update(next) {
        const fragment = document.createDocumentFragment();
        const records = next.records || [];
        for (const group of records) {
          fragment.append(next.renderRecord(group, next.actions));
        }
        if (!records.length && next.emptyNode) fragment.append(next.emptyNode);
        root.replaceChildren(fragment);
        root.classList.add("grid");
      }

      update(context);
      return {
        update,
        destroy() {
          root.replaceChildren();
        }
      };
    }
  });
})(window);
