// REC layer workspace: geometry shapes -> layer components -> rearrangement.
// Listens for rec:geometry-replaced, groups shapes into components
// (concentric / stripe field / grid cells / cluster / single), and lets the
// user drag, scale, rotate, recolor, reorder, hide and duplicate components.
// Export is rearranged parameters (SVG + JSON), not a flattened trace.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let state = null; // {width,height,shapes,components,selectedId}

  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function rearrangedShapes() {
    return window.RECLayerComponents.applyComponents(state.shapes, state.components);
  }
  function renderPreview() {
    const G = window.RAGeometryReplacement;
    const shapes = rearrangedShapes();
    // Group SVG per component so dragging targets the whole component.
    const byComponent = new Map();
    for (const s of shapes) {
      if (!byComponent.has(s.componentId)) byComponent.set(s.componentId, []);
      byComponent.get(s.componentId).push(s);
    }
    const groups = [...byComponent.entries()].map(([id, members]) =>
      `<g data-component="${id}" style="cursor:move;${id === state.selectedId ? 'outline:none;filter:drop-shadow(0 0 3px #2456a6)' : ''}">` +
      members.map(m => G.shapeToSvg(m)).join('') + '</g>').join('');
    $('layerPreview').innerHTML =
      `<svg viewBox="0 0 ${state.width} ${state.height}" style="width:100%;height:auto;background:#fff;touch-action:none">${groups}</svg>`;
    const svg = $('layerPreview').querySelector('svg');
    svg.querySelectorAll('g[data-component]').forEach(g => {
      g.addEventListener('pointerdown', event => startDrag(event, g.dataset.component, svg));
    });
  }
  function startDrag(event, componentId, svg) {
    event.preventDefault();
    select(componentId);
    const component = state.components.find(c => c.id === componentId);
    const rect = svg.getBoundingClientRect();
    const scaleX = state.width / rect.width, scaleY = state.height / rect.height;
    const startX = event.clientX, startY = event.clientY;
    const origDx = component.transform.dx, origDy = component.transform.dy;
    const move = e => {
      component.transform.dx = Math.round(origDx + (e.clientX - startX) * scaleX);
      component.transform.dy = Math.round(origDy + (e.clientY - startY) * scaleY);
      renderPreview(); syncControls();
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      renderList();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  function renderList() {
    const list = $('layerList');
    list.innerHTML = '';
    const sorted = [...state.components].sort((a, b) => a.order - b.order);
    for (const c of sorted) {
      const row = document.createElement('div');
      row.className = 'small';
      row.style.cssText = 'padding:4px 6px;border:1px solid var(--line,#ccc);border-radius:6px;margin:4px 0;cursor:pointer' +
        (c.id === state.selectedId ? ';background:rgba(36,86,166,.12)' : '') +
        (c.transform.hidden ? ';opacity:.45' : '');
      const t = c.transform;
      const moved = (t.dx || t.dy || t.scale !== 1 || t.rotateDeg || t.fill)
        ? `（dx ${t.dx}, dy ${t.dy}, ×${t.scale}, ${t.rotateDeg}°${t.fill ? ', ' + t.fill : ''}）` : '';
      row.textContent = `${c.order + 1}. ${c.name}｜${c.memberIds.length} 件｜${c.types.join('/')}｜${c.fills.join(' ')}${moved}`;
      row.addEventListener('click', () => select(c.id));
      list.appendChild(row);
    }
    const sum = state.components.reduce((acc, c) => (acc[c.kind] = (acc[c.kind] || 0) + 1, acc), {});
    $('layerStatus').textContent =
      `${state.shapes.length} 件幾何 → ${state.components.length} 個圖層元件（` +
      Object.entries(sum).map(([k, n]) => `${k}×${n}`).join('、') +
      '）。點選元件後可拖移，或用下方控制縮放／旋轉／換色／排序。';
  }
  function selected() {
    return state?.components.find(c => c.id === state.selectedId) || null;
  }
  function syncControls() {
    const c = selected();
    const disabled = !c;
    for (const id of ['layerScale', 'layerRotate', 'layerColor', 'layerHide',
      'layerUp', 'layerDown', 'layerDuplicate', 'layerReset']) $(id).disabled = disabled;
    if (!c) return;
    $('layerScale').value = c.transform.scale;
    $('layerRotate').value = c.transform.rotateDeg;
    $('layerHide').checked = !!c.transform.hidden;
    if (c.transform.fill) $('layerColor').value = c.transform.fill;
    $('layerSelectedName').textContent = c.name;
  }
  function select(id) {
    state.selectedId = id;
    renderList(); renderPreview(); syncControls();
  }
  function refresh() { renderList(); renderPreview(); syncControls(); }

  document.addEventListener('rec:geometry-replaced', event => {
    const detail = event.detail;
    if (!detail?.shapes?.length || !window.RECLayerComponents) return;
    const grouped = window.RECLayerComponents.groupShapes(detail.shapes);
    state = { width: detail.width, height: detail.height, shapes: detail.shapes,
      components: grouped.components, selectedId: grouped.components[0]?.id || null };
    window.REC_LAYERS_LAST = grouped;
    for (const id of ['layerDownloadSvg', 'layerDownloadJson']) $(id).disabled = false;
    refresh();
    if (window.RECComposition) {
      try {
        const comp = window.RECComposition.analyzeComposition(detail.shapes);
        window.REC_COMPOSITION_LAST = comp;
        const completed = comp.layers.filter(l => l.completed);
        $('compStatus').textContent =
          `圖層順序（前→後）：${comp.layerOrder.join(' → ')}；補全 ${completed.length} 件` +
          (completed.length ? `（${completed.map(l => `${l.id}:${l.visibleType}→${l.finalType}`).join('、')}）` : '') +
          `；同心場 ${comp.concentricFields.length} 組` +
          comp.concentricFields.map(f => `（半徑 ${f.radius.start}+${f.radius.step}×${f.radius.count}${f.arithmetic ? ' 等差' : ''}）`).join('') +
          `；重組一致率 ${comp.recompositeAgreement}`;
        $('compDownloadJson').disabled = false;
      } catch (err) {
        $('compStatus').textContent = '構成分析失敗：' + err.message;
      }
    }
  });

  $('layerScale').addEventListener('input', e => {
    const c = selected(); if (!c) return;
    c.transform.scale = Number(e.target.value); renderPreview(); renderList();
  });
  $('layerRotate').addEventListener('input', e => {
    const c = selected(); if (!c) return;
    c.transform.rotateDeg = Number(e.target.value); renderPreview(); renderList();
  });
  $('layerColor').addEventListener('input', e => {
    const c = selected(); if (!c) return;
    c.transform.fill = e.target.value; renderPreview(); renderList();
  });
  $('layerHide').addEventListener('change', e => {
    const c = selected(); if (!c) return;
    c.transform.hidden = e.target.checked; refresh();
  });
  const reorder = delta => {
    const c = selected(); if (!c) return;
    const sorted = [...state.components].sort((a, b) => a.order - b.order);
    const idx = sorted.indexOf(c), swap = sorted[idx + delta];
    if (!swap) return;
    [c.order, swap.order] = [swap.order, c.order];
    refresh();
  };
  $('layerUp').addEventListener('click', () => reorder(1));
  $('layerDown').addEventListener('click', () => reorder(-1));
  $('layerDuplicate').addEventListener('click', () => {
    const c = selected(); if (!c) return;
    const copy = window.RECLayerComponents.duplicateComponent(
      c, `layer-copy-${state.components.length + 1}`);
    state.components.push(copy);
    state.components.sort((a, b) => a.order - b.order)
      .forEach((comp, i) => { comp.order = i; });
    state.selectedId = copy.id;
    refresh();
  });
  $('layerReset').addEventListener('click', () => {
    const c = selected(); if (!c) return;
    c.transform = { dx: 0, dy: 0, scale: 1, rotateDeg: 0, fill: null, hidden: false };
    refresh();
  });
  $('layerDownloadSvg').addEventListener('click', () => {
    if (!state) return;
    download('rec-rearranged.svg',
      window.RAGeometryReplacement.shapesToSvg(rearrangedShapes(), state.width, state.height),
      'image/svg+xml');
  });
  $('compDownloadJson').addEventListener('click', () => {
    if (window.REC_COMPOSITION_LAST) {
      download('rec-composition.json', JSON.stringify(window.REC_COMPOSITION_LAST, null, 2), 'application/json');
    }
  });
  $('layerDownloadJson').addEventListener('click', () => {
    if (!state) return;
    download('rec-layers.json', JSON.stringify({
      kind: 'rec-layer-rearrangement', version: window.RECLayerComponents.VERSION,
      classification: 'CANDIDATE_COMPONENTS_REQUIRES_REVIEW',
      width: state.width, height: state.height,
      components: state.components, shapes: rearrangedShapes()
    }, null, 2), 'application/json');
  });
})();
