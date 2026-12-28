(function (global) {
  "use strict";

  const templates = new Map();

  function register(template) {
    if (!template || typeof template.id !== "string" || !template.id) {
      throw new TypeError("A template needs a stable id.");
    }
    if (typeof template.mount !== "function") {
      throw new TypeError("A template needs a mount(context) function.");
    }
    if (templates.has(template.id)) {
      throw new Error("Template already registered: " + template.id);
    }
    templates.set(template.id, Object.freeze(template));
  }

  function mount(id, context) {
    const template = templates.get(id);
    if (!template) throw new Error("Unknown template: " + id);

    const instance = template.mount(context);
    if (!instance || typeof instance.update !== "function" ||
        typeof instance.destroy !== "function") {
      throw new TypeError("Template mount() must return update() and destroy().");
    }

    let destroyed = false;
    return Object.freeze({
      id: template.id,
      update(nextContext) {
        if (destroyed) throw new Error("Template instance has been destroyed.");
        instance.update(nextContext);
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        instance.destroy();
      }
    });
  }

  global.PINTemplateRegistry = Object.freeze({
    register,
    mount,
    ids() { return Array.from(templates.keys()); }
  });
})(window);
