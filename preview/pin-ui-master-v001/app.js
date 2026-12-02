"use strict";

// PIN UI Master v005. Public-only, browser-operable design draft.
// Private document states are simulated; there is no Google OAuth or API call.
const parameters = new URLSearchParams(window.location.search);
const editorialGrid = parameters.get("grid") === "10" ? "10" : "12";
document.documentElement.dataset.editorialGrid = editorialGrid;
document.documentElement.dataset.composition = parameters.get("composition") === "index" ? "index" : "plate";
document.documentElement.dataset.study = parameters.get("study") === "1" ? "1" : "0";
document.documentElement.dataset.showGuides = parameters.get("guides") === "1" ? "true" : "false";

const state = {
  scene: "body",
  activePane: "left",
  mode: "spread",
  docState: "signed-out",
  views: { left: "collection", right: "research" },
};

const sceneNames = ["cover", "body", "back"];
const paneViews = {
  left: ["collection", "work", "recipe"],
  right: ["research", "dialogue", "timeline"],
};
const docStates = ["signed-out", "ready", "denied"];

function openScene(name) {
  if (!sceneNames.includes(name)) return;
  state.scene = name;

  for (const scene of sceneNames) {
    const section = document.getElementById("scene-" + scene);
    const active = scene === name;
    section.hidden = !active;
    section.classList.toggle("is-active", active);
  }
  for (const button of document.querySelectorAll("[data-scene]")) {
    if (button.closest(".scene-nav")) {
      if (button.dataset.scene === name) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
  }
  document.querySelector(".scene-return").hidden = name === "body";
  document.title = "PIN — " + ({ cover: "封面", body: "雙頁", back: "封底" })[name] + " / UI Master v005";
}

function chooseView(pane, name) {
  if (!Object.hasOwn(paneViews, pane) || !paneViews[pane].includes(name)) return;
  const source = document.getElementById("view-" + name);
  const target = document.getElementById(pane + "-content");
  if (!source || !target) return;

  state.views[pane] = name;
  target.replaceChildren(source.content.cloneNode(true));
  if (document.documentElement.dataset.showGuides === "true") {
    const host = target.querySelector(".folio-content");
    if (host) {
      const guides = document.createElement("div");
      guides.className = "grid-guides";
      guides.setAttribute("aria-hidden", "true");
      for (let index = 0; index < Number(editorialGrid) / 2; index++) guides.append(document.createElement("span"));
      host.prepend(guides);
    }
  }
  for (const button of document.querySelectorAll('[data-pane="' + pane + '"][data-view]')) {
    button.setAttribute("aria-pressed", String(button.dataset.view === name));
  }
  // Only this page moves to its newly selected content; the other page is untouched.
  document.getElementById(pane + "-scroll").scrollTop = 0;
  if (pane === "right" && name === "research") chooseDocumentState(state.docState);
}

function chooseDocumentState(name) {
  if (!docStates.includes(name)) return;
  state.docState = name;
  const target = document.getElementById("doc-state-content");
  const source = document.getElementById("doc-state-" + name);
  if (!target || !source) return;
  target.replaceChildren(source.content.cloneNode(true));
  for (const button of document.querySelectorAll("[data-doc-state]")) {
    button.setAttribute("aria-pressed", String(button.dataset.docState === name));
  }
}

function chooseMode(mode) {
  if (mode !== "spread" && mode !== "focus") return;
  state.mode = mode;
  document.getElementById("notebook").dataset.mode = mode;
  for (const button of document.querySelectorAll("button[data-mode]")) {
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  }
}

function chooseActivePane(pane) {
  if (!(pane in state.views)) return;
  state.activePane = pane;
  document.getElementById("notebook").dataset.activePane = pane;
  for (const button of document.querySelectorAll("[data-show-pane]")) {
    const selected = button.dataset.showPane === pane;
    button.setAttribute("aria-pressed", String(selected));
  }
}

document.addEventListener("click", (event) => {
  const sceneButton = event.target.closest("button[data-scene]");
  if (sceneButton) {
    openScene(sceneButton.dataset.scene);
    const next = sceneButton.dataset.scene === "body"
      ? document.querySelector('.scene-nav [data-scene="body"]')
      : document.querySelector(".scene-return button");
    next?.focus();
    return;
  }

  const viewButton = event.target.closest("button[data-pane][data-view]");
  if (viewButton) return chooseView(viewButton.dataset.pane, viewButton.dataset.view);

  const modeButton = event.target.closest("button[data-mode]");
  if (modeButton) return chooseMode(modeButton.dataset.mode);

  const paneButton = event.target.closest("button[data-show-pane]");
  if (paneButton) return chooseActivePane(paneButton.dataset.showPane);

  const docButton = event.target.closest("button[data-doc-state]");
  if (docButton) return chooseDocumentState(docButton.dataset.docState);
});

document.getElementById("print-spread").addEventListener("click", () => window.print());

chooseView("left", "collection");
chooseView("right", "research");
chooseActivePane("left");
chooseMode("spread");
openScene("body");
