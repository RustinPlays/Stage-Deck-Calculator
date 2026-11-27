/*
 * Stage Deck Calculator — Large Stage Readability Add-on
 * Compatible with RustinPlays/Stage-Deck-Calculator (main, 23 Nov 2026).
 * Add <script src="stage-clean.js"></script> after auto-build.js in index.html.
 * Does not change layouts, deck calculations, materials, or JSON import/export.
 */
(() => {
  'use strict';

  const Model = window.StageCalculatorModel;
  const grid = document.getElementById('stageGrid');
  const exportButton = document.getElementById('exportPngBtn');
  if (!Model || !grid || !exportButton) {
    console.warn('Stage Clean View: calculator was not loaded. Include this script AFTER auto-build.js.');
    return;
  }

  const LAYOUT_KEY = 'stage-deck-calculator-v1';
  const VIEW_KEY = 'stage-deck-visibility-v2';
  const EXPORT_KEY = 'stage-deck-png-visibility-v2';
  const VIEW_MODES = ['clean', 'standard', 'detailed'];
  const validMode = (value, fallback) => VIEW_MODES.includes(value) ? value : fallback;
  let viewMode = validMode(localStorage.getItem(VIEW_KEY), 'clean');
  let exportMode = validMode(localStorage.getItem(EXPORT_KEY), 'clean');
  let hoveredDeckId = null;
  let hoverTimeout;
  let refreshQueued = false;

  const css = document.createElement('style');
  css.id = 'stage-clean-styles';
  css.textContent = `
    .stage-clean-toolbar {
      display: flex; flex-wrap: wrap; align-items: end; gap: 10px 15px;
      margin: 8px 0 0 auto; padding: 0; color: var(--text);
    }
    .stage-clean-toolbar label { display: grid; gap: 5px; font-size: 10px; font-weight: 750; color: var(--muted); }
    .stage-clean-toolbar select, .stage-clean-toolbar button {
      min-height: 32px; border: 1px solid var(--border); border-radius: 6px;
      background: var(--surface-2); color: var(--text); padding: 5px 10px;
      font: 600 11px/1.3 system-ui, sans-serif; cursor: pointer;
    }
    .stage-clean-toolbar button { background: var(--surface); white-space: nowrap; }
    .stage-clean-toolbar button:hover { border-color: var(--border-hover); }
    .stage-clean-toolbar select:focus-visible, .stage-clean-toolbar button:focus-visible {
      outline: 2px solid var(--focus); outline-offset: 2px;
    }
    .stage-clean-note { color: var(--muted); font-size: 10px; line-height: 1.3; padding-top: 8px; }
    .calculator-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }

    /* In the clean and standard views, controls appear on hover or selection —
       not over every single deck on the stage at the same time. */
    :root[data-stage-density="clean"] .stage-add-edge,
    :root[data-stage-density="standard"] .stage-add-edge {
      opacity: 0; visibility: hidden; pointer-events: none;
      transition: opacity 100ms ease;
    }
    :root[data-stage-density="clean"] .stage-add-edge.is-relevant,
    :root[data-stage-density="standard"] .stage-add-edge.is-relevant,
    :root[data-stage-density="clean"] .stage-add-edge:focus-visible,
    :root[data-stage-density="standard"] .stage-add-edge:focus-visible,
    :root[data-stage-placement="on"] .stage-add-edge {
      opacity: 1; visibility: visible; pointer-events: auto;
    }
    :root[data-stage-density="clean"] .stage-add-edge,
    :root[data-stage-density="standard"] .stage-add-edge {
      width: 19px; height: 19px; font-size: 16px; line-height: 15px;
    }
    :root[data-stage-density="clean"] .deck-slot .leg-toggle,
    :root[data-stage-density="clean"] .deck-slot .remove-deck,
    :root[data-stage-density="clean"] .deck-slot .rotate-edge-handle,
    :root[data-stage-density="standard"] .deck-slot .leg-toggle,
    :root[data-stage-density="standard"] .deck-slot .remove-deck,
    :root[data-stage-density="standard"] .deck-slot .rotate-edge-handle {
      opacity: 0; visibility: hidden; pointer-events: none;
    }
    :root[data-stage-density="clean"] .deck-slot:is(:hover, :focus-within, .selected) :is(.leg-toggle, .remove-deck, .rotate-edge-handle),
    :root[data-stage-density="standard"] .deck-slot:is(:hover, :focus-within, .selected) :is(.leg-toggle, .remove-deck, .rotate-edge-handle) {
      opacity: 1; visibility: visible; pointer-events: auto;
    }
    /* Keep truly tiny decks operable via selection controls, not on-deck controls. */
    :root[data-stage-density="clean"] .deck-slot.tiny :is(.leg-toggle, .remove-deck, .rotate-edge-handle),
    :root[data-stage-density="standard"] .deck-slot.tiny :is(.leg-toggle, .remove-deck, .rotate-edge-handle) { display: none; }
    :root[data-stage-density="clean"] .deck-label,
    :root[data-stage-density="standard"] .deck-label {
      left: 50%; top: 50%; transform: translate(-50%, -50%);
      max-width: calc(100% - 6px); text-align: center;
      font-size: clamp(7px, 0.8vw, 11px); line-height: 1.1;
      letter-spacing: -.2px; pointer-events: none;
    }
    :root[data-stage-density="clean"] .deck-slot.tiny .deck-label,
    :root[data-stage-density="standard"] .deck-slot.tiny .deck-label { display: none; }
    :root[data-stage-density="clean"] .support-point {
      width: 6px; height: 6px; font-size: 0; border-width: 1px;
      box-shadow: none; opacity: .85;
    }
    :root[data-stage-density="standard"] .support-point {
      width: 13px; height: 13px; font-size: 6px; border-width: 1px;
      box-shadow: none;
    }
    @media (max-width: 800px) {
      .stage-clean-toolbar { margin-left: 0; width: 100%; }
      .stage-clean-toolbar label { flex: 1 1 128px; }
      .stage-clean-toolbar select { width: 100%; }
    }
    @media print {
      .stage-clean-toolbar, .stage-clean-note, .stage-add-edge, .rotate-edge-handle,
      .leg-toggle, .remove-deck { display: none !important; }
    }
  `;
  document.head.appendChild(css);

  const controls = document.createElement('div');
  controls.className = 'stage-clean-toolbar';
  controls.setAttribute('aria-label', 'Stage visibility and PNG export settings');
  controls.innerHTML = `
    <label>Stage view
      <select id="stageCleanView" aria-label="Stage view">
        <option value="clean">Clean — fewer labels</option>
        <option value="standard">Standard — support counts</option>
        <option value="detailed">Detailed — all controls</option>
      </select>
    </label>
    <label>PNG export view
      <select id="stageCleanPng" aria-label="PNG export view">
        <option value="clean">Clean — recommended</option>
        <option value="standard">Standard — support markers</option>
        <option value="detailed">Detailed — support numbers</option>
      </select>
    </label>
    <button id="stageCleanFit" type="button" title="Zoom out until the stage fits the drawing area">Fit stage</button>
  `;
  const header = document.querySelector('.calculator-header');
  if (header) header.appendChild(controls);
  else grid.closest('.layout-editor')?.prepend(controls);

  const viewSelect = document.getElementById('stageCleanView');
  const exportSelect = document.getElementById('stageCleanPng');
  const fitButton = document.getElementById('stageCleanFit');
  viewSelect.value = viewMode;
  exportSelect.value = exportMode;

  function readLayout() {
    try {
      const stored = localStorage.getItem(LAYOUT_KEY);
      return stored ? Model.normalizeCalculator(JSON.parse(stored)) : Model.createDefaultCalculator();
    } catch (error) {
      console.warn('Stage Clean View: could not read layout', error);
      return Model.createDefaultCalculator();
    }
  }


  // Prep suggestions added without changing the original layout or app files.
  function getPrepDeckType(deck) {
    return Model.DECK_TYPES.find(type => type.id === deck.type)
      || Model.DECK_TYPES.find(type => (type.width === deck.width && type.height === deck.height)
        || (type.width === deck.height && type.height === deck.width));
  }
  // Packing estimates only: use the actual stage system's approved hardware.
  function calculatePrepAccessories(decks, backOpen = false) {
    const isEuro = deck => ['1000x2000', '2000x500'].includes(getPrepDeckType(deck)?.id);
    const euro = decks.filter(isEuro);
    const av = decks.filter(deck => getPrepDeckType(deck) && !isEuro(deck));
    let euroClamps = 0;
    const overlap = (a, b, c, d) => Math.min(b, d) - Math.max(a, c);
    for (let i = 0; i < euro.length; i++) {
      const a = euro[i];
      for (let j = i + 1; j < euro.length; j++) {
        const b = euro[j];
        const vertical = (a.x + a.width === b.x || b.x + b.width === a.x)
          && overlap(a.y, a.y + a.height, b.y, b.y + b.height) > 0;
        const horizontal = (a.y + a.height === b.y || b.y + b.height === a.y)
          && overlap(a.x, a.x + a.width, b.x, b.x + b.width) > 0;
        if (vertical || horizontal) euroClamps++;
      }
    }
    // Intersect skirt coverage with EURO deck edges, merging touching runs on
    // the same straight edge; never combine across a corner or a gap.
    const runs = new Map();
    for (const edge of Model.getSkirtEdges(decks, backOpen)) {
      const horizontal = edge.orientation === 'horizontal';
      const fixed = horizontal ? edge.y1 : edge.x1;
      const start = horizontal ? edge.x1 : edge.y1;
      const end = horizontal ? edge.x2 : edge.y2;
      for (const deck of euro) {
        const dFixed = horizontal ? deck.y : deck.x;
        const dSize = horizontal ? deck.height : deck.width;
        if (fixed !== dFixed && fixed !== dFixed + dSize) continue;
        const dStart = horizontal ? deck.x : deck.y;
        const dEnd = dStart + (horizontal ? deck.width : deck.height);
        const lo = Math.max(start, dStart), hi = Math.min(end, dEnd);
        if (hi <= lo) continue;
        const key = `${edge.orientation}:${fixed}:${fixed === dFixed ? "start" : "end"}`;
        if (!runs.has(key)) runs.set(key, []);
        runs.get(key).push([lo, hi]);
      }
    }
    let skirtBars2m = 0, skirtBars1m = 0;
    const addRun = (start, end) => {
      const length = end - start;
      const fullBars = Math.floor(length / 2000);
      skirtBars2m += fullBars;
      skirtBars1m += Math.ceil((length - fullBars * 2000) / 1000);
    };
    for (const intervals of runs.values()) {
      intervals.sort((a, b) => a[0] - b[0]);
      let [start, end] = intervals[0];
      for (const [lo, hi] of intervals.slice(1)) {
        if (lo <= end) end = Math.max(end, hi);
        else { addRun(start, end); start = lo; end = hi; }
      }
      addRun(start, end);
    }
    const prepRows = [];
    if (av.length) prepRows.push(['AV bolt kit (suggested)', 'Bring']);
    if (euro.length) prepRows.push(
      ['EURO clamps (suggested)', euroClamps],
      ['2 m skirt bars (suggested)', skirtBars2m],
      ['1 m skirt bars (suggested)', skirtBars1m]
    );
    return { euroClamps, skirtBars2m, skirtBars1m, prepRows };
  }


  const prepSection = document.createElement('div');
  prepSection.id = 'stagePrepSuggestions';
  prepSection.hidden = true;
  prepSection.innerHTML = `<h3 style="font-size:13px;margin:12px 0 6px">Prep suggestions</h3>
    <dl class="stage-measurements" aria-label="Suggested prep accessories"></dl>
    <p class="carpet-roll-note">One clamp per EURO-to-EURO edge join. Skirt bars follow exposed EURO edges and back returns. Check short-edge fit and approved joining hardware; take spares.</p>`;
  const materialSummary = document.querySelector('#materialsPopover .material-summary');
  if (materialSummary) {
    const anchor = materialSummary.querySelector('.carpet-roll-note');
    materialSummary.insertBefore(prepSection, anchor || null);
  }
  let previousPrepRows = null;
  function updatePrepBox(rows) {
    const key = JSON.stringify(rows);
    if (key === previousPrepRows) return;
    previousPrepRows = key;
    prepSection.hidden = rows.length === 0;
    prepSection.querySelector('dl').replaceChildren(...rows.map(([label, value]) => {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = String(value);
      row.append(dt, dd);
      return row;
    }));
  }
  // The app and the clean PNG exporter share this mutable model object.
  // Keep original totals intact; extend each calculation with prep estimates.
  const originalCalculateMaterials = Model.calculateMaterials;
  Model.calculateMaterials = function (layout) {
    const materials = originalCalculateMaterials.call(Model, layout);
    const prep = calculatePrepAccessories(layout.decks, layout.skirtBackOpen === true);
    updatePrepBox(prep.prepRows);
    return { ...materials, ...prep };
  };
  const initialPrep = readLayout();
  updatePrepBox(calculatePrepAccessories(initialPrep.decks, initialPrep.skirtBackOpen === true).prepRows);

  function shortSize(deck) {
    const number = value => (value / 1000).toFixed(2).replace(/\.?0+$/, '');
    return `${number(deck.width)}×${number(deck.height)}`;
  }

  function refreshDeckDecorations() {
    const layout = readLayout();
    const decksById = new Map(layout.decks.map(deck => [deck.id, deck]));
    const selectedIds = new Set([...grid.querySelectorAll('.deck-slot.selected')].map(node => node.dataset.deckId));
    grid.querySelectorAll('.deck-slot[data-deck-id]').forEach(slot => {
      const deck = decksById.get(slot.dataset.deckId);
      const label = slot.querySelector('.deck-label');
      if (deck && label) label.textContent = viewMode === 'detailed' ? `${deck.width} × ${deck.height}` : shortSize(deck);
    });
    const addEdges = Model.getDeckAddEdges(layout.decks);
    grid.querySelectorAll('.stage-add-edge').forEach(button => {
      const edge = addEdges[Number(button.dataset.edgeIndex)];
      button.classList.toggle('is-relevant', !!edge && (selectedIds.has(edge.deckId) || hoveredDeckId === edge.deckId));
    });
  }

  function scheduleDecoration() {
    if (refreshQueued) return;
    refreshQueued = true;
    queueMicrotask(() => {
      refreshQueued = false;
      refreshDeckDecorations();
    });
  }

  function setView(next) {
    viewMode = validMode(next, 'clean');
    localStorage.setItem(VIEW_KEY, viewMode);
    document.documentElement.dataset.stageDensity = viewMode;
    viewSelect.value = viewMode;
    refreshDeckDecorations();
  }

  viewSelect.addEventListener('change', () => setView(viewSelect.value));
  exportSelect.addEventListener('change', () => {
    exportMode = validMode(exportSelect.value, 'clean');
    localStorage.setItem(EXPORT_KEY, exportMode);
  });
  grid.addEventListener('pointerover', event => {
    const deck = event.target.closest('.deck-slot[data-deck-id]');
    if (!deck) return;
    clearTimeout(hoverTimeout);
    if (hoveredDeckId !== deck.dataset.deckId) {
      hoveredDeckId = deck.dataset.deckId;
      refreshDeckDecorations();
    }
  });
  grid.addEventListener('pointerout', event => {
    const deck = event.target.closest('.deck-slot[data-deck-id]');
    if (!deck) return;
    const next = event.relatedTarget;
    if (next && deck.contains(next)) return;
    clearTimeout(hoverTimeout);
    hoverTimeout = setTimeout(() => {
      hoveredDeckId = null;
      refreshDeckDecorations();
    }, 340);
  });
  grid.addEventListener('click', event => {
    if (event.target.closest('.stage-add-edge')) delete document.documentElement.dataset.stagePlacement;
  });
  document.querySelectorAll('[data-stage-add-size]').forEach(button => {
    button.addEventListener('click', () => {
      document.documentElement.dataset.stagePlacement = 'on';
      setTimeout(() => { delete document.documentElement.dataset.stagePlacement; }, 12000);
    });
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') delete document.documentElement.dataset.stagePlacement;
  });
  new MutationObserver(scheduleDecoration).observe(grid, { childList: true });
  setView(viewMode);

  function fitStage() {
    const scroll = grid.closest('.grid-scroll');
    const reset = document.getElementById('stageZoomResetBtn');
    const zoomOut = document.getElementById('stageZoomOutBtn');
    if (!scroll || !reset || !zoomOut) return;
    reset.click();
    let attempts = 0;
    while (attempts++ < 9 && !zoomOut.disabled &&
      (grid.offsetWidth > scroll.clientWidth - 72 || grid.offsetHeight > scroll.clientHeight - 72)) {
      zoomOut.click();
    }
    scroll.scrollLeft = Math.max(0, (scroll.scrollWidth - scroll.clientWidth) / 2);
    scroll.scrollTop = Math.max(0, (scroll.scrollHeight - scroll.clientHeight) / 2);
  }
  fitButton.addEventListener('click', fitStage);

  // Handle PNG export in the capture phase so the existing JSON exporter and
  // calculator logic stay untouched, while the crowded original PNG is replaced.
  exportButton.addEventListener('click', event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    exportCleanPng();
  }, true);

  const formatMetres = mm => (mm / 1000).toFixed(2).replace(/\.?0+$/, '');
  const formatArea = area => Number(area).toFixed(2).replace(/\.?0+$/, '');

  function roundedRect(ctx, x, y, w, h, radius, fill, border) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    if (border) { ctx.strokeStyle = border; ctx.lineWidth = 2; ctx.stroke(); }
  }

  function fitText(ctx, text, centerX, y, maxWidth, maxFont = 16, minFont = 9) {
    let font = maxFont;
    do {
      ctx.font = `700 ${font}px "Segoe UI", Arial, sans-serif`;
      if (ctx.measureText(text).width <= maxWidth) {
        ctx.fillText(text, centerX, y);
        return true;
      }
      font -= 1;
    } while (font >= minFont);
    return false;
  }

  function exportCleanPng() {
    const layout = readLayout();
    const overlaps = Model.findOverlaps(layout.decks);
    if (overlaps.length && !window.confirm(`There are ${overlaps.length} overlapping deck pairs. Export anyway?`)) return;
    const materials = Model.calculateMaterials(layout);
    const canvas = document.createElement('canvas');
    canvas.width = 1920;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    if (!ctx) { window.alert('Could not create PNG canvas.'); return; }
    ctx.fillStyle = '#edf4fb';
    ctx.fillRect(0, 0, 1920, 1080);
    const title = [layout.gigName, layout.areaName].filter(Boolean).join(' / ') || 'Stage Deck Layout';
    ctx.fillStyle = '#0c2d50';
    ctx.font = '700 43px "Segoe UI", Arial, sans-serif';
    ctx.fillText(title, 65, 81, 1460);
    ctx.font = '23px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#526d89';
    ctx.fillText(`${materials.deckCount} decks  ·  ${materials.legCount} legs  ·  ${materials.woodCount} wood`, 66, 123);
    ctx.textAlign = 'right';
    ctx.fillText(new Date().toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' }), 1855, 82);
    ctx.textAlign = 'left';

    const panel = { x: 60, y: 180, w: 1255, h: 805 };
    const right = { x: 1340, y: 180, w: 520, h: 805 };
    roundedRect(ctx, panel.x, panel.y, panel.w, panel.h, 20, '#fff', '#c2d4e9');
    roundedRect(ctx, right.x, right.y, right.w, right.h, 20, '#fff', '#c2d4e9');

    if (layout.decks.length) {
      const minX = Math.min(...layout.decks.map(deck => deck.x));
      const minY = Math.min(...layout.decks.map(deck => deck.y));
      const maxX = Math.max(...layout.decks.map(deck => deck.x + deck.width));
      const maxY = Math.max(...layout.decks.map(deck => deck.y + deck.height));
      const widthMm = Math.max(1, maxX - minX);
      const heightMm = Math.max(1, maxY - minY);
      const scale = Math.min((panel.w - 150) / widthMm, (panel.h - 190) / heightMm, .24);
      const left = panel.x + (panel.w - widthMm * scale) / 2;
      const top = panel.y + (panel.h - heightMm * scale) / 2 - 20;
      const sx = x => left + (x - minX) * scale;
      const sy = y => top + (y - minY) * scale;

      layout.decks.forEach(deck => {
        const x = sx(deck.x), y = sy(deck.y);
        const w = deck.width * scale, h = deck.height * scale;
        ctx.fillStyle = '#e1f0ff';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = '#2473b7'; ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);
        if (w >= 46 && h >= 28) {
          ctx.save();
          ctx.beginPath(); ctx.rect(x + 4, y + 2, Math.max(0, w - 8), Math.max(0, h - 4)); ctx.clip();
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#15548d';
          const label = exportMode === 'detailed' ? `${deck.width}×${deck.height}` : shortSize(deck);
          const labelY = y + h / 2 - ((exportMode !== 'clean' && h >= 55) ? 8 : 0);
          fitText(ctx, label, x + w / 2, labelY, w - 10, Math.min(17, Math.max(11, h * .27)), 9);
          if (exportMode !== 'clean' && h >= 55 && w >= 60) {
            ctx.fillStyle = '#577895';
            fitText(ctx, `${deck.legs} legs`, x + w / 2, y + h / 2 + 12, w - 10, 13, 10);
          }
          ctx.restore();
        }
      });

      // Skirting: a clean dashed line is legible at any stage size.
      const edges = Model.getSkirtEdges(layout.decks, layout.skirtBackOpen === true);
      ctx.save();
      ctx.beginPath();
      edges.forEach(edge => { ctx.moveTo(sx(edge.x1), sy(edge.y1)); ctx.lineTo(sx(edge.x2), sy(edge.y2)); });
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; ctx.stroke();
      ctx.setLineDash([9, 5]); ctx.strokeStyle = '#d4483e'; ctx.lineWidth = 3.25; ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Shared support points are intentionally subdued in the clean view.
      materials.supports.forEach(support => {
        if (exportMode === 'clean' && support.legs < 3) return;
        const x = sx(support.x), y = sy(support.y);
        const showNumber = exportMode === 'detailed' && scale * 1000 >= 54;
        const radius = showNumber ? 8.5 : exportMode === 'standard' ? 4.5 : 3.5;
        ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fillStyle = support.blocks > 1 ? '#1f5c9b' : '#fff';
        ctx.fill(); ctx.strokeStyle = '#1c609d'; ctx.lineWidth = 1.5; ctx.stroke();
        if (showNumber) {
          ctx.font = '700 9px "Segoe UI", Arial, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillStyle = support.blocks > 1 ? '#fff' : '#1c609d';
          ctx.fillText(String(support.legs), x, y + .5);
        }
      });

      // Dimension labels outside the stage bounding box.
      const bottom = sy(maxY), stageRight = sx(maxX);
      const dimY = bottom + 43, dimX = stageRight + 43;
      ctx.save(); ctx.strokeStyle = '#7b8fa5'; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(sx(minX), bottom + 12); ctx.lineTo(sx(minX), dimY + 7);
      ctx.moveTo(stageRight, bottom + 12); ctx.lineTo(stageRight, dimY + 7);
      ctx.moveTo(sx(minX), dimY); ctx.lineTo(stageRight, dimY);
      ctx.moveTo(stageRight + 12, sy(minY)); ctx.lineTo(dimX + 7, sy(minY));
      ctx.moveTo(stageRight + 12, bottom); ctx.lineTo(dimX + 7, bottom);
      ctx.moveTo(dimX, sy(minY)); ctx.lineTo(dimX, bottom);
      ctx.stroke();
      ctx.font = '700 19px "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = '#0c2d50'; ctx.textAlign = 'center';
      ctx.fillText(`${formatMetres(widthMm)} m`, (sx(minX) + stageRight) / 2, dimY + 24);
      ctx.translate(dimX + 19, (sy(minY) + bottom) / 2); ctx.rotate(-Math.PI / 2);
      ctx.fillText(`${formatMetres(heightMm)} m`, 0, 0);
      ctx.restore();
    } else {
      ctx.textAlign = 'center'; ctx.fillStyle = '#6d8398';
      ctx.font = '26px "Segoe UI", Arial, sans-serif';
      ctx.fillText('No decks in this layout', panel.x + panel.w / 2, panel.y + panel.h / 2);
      ctx.textAlign = 'left';
    }

    const startX = right.x + 38;
    ctx.textAlign = 'left';
    ctx.font = '700 30px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = '#0c2d50'; ctx.fillText('Materials', startX, right.y + 56);
    const cards = [
      ['Decks', materials.deckCount], ['Legs', materials.legCount],
      ['Wood', materials.woodCount], ['Skirts', materials.skirtCount]
    ];
    cards.forEach(([label, count], index) => {
      const x = startX + index * 112;
      roundedRect(ctx, x, right.y + 84, 103, 112, 10, index === 2 ? '#e1efff' : '#f5f9ff', '#d3e2f2');
      ctx.textAlign = 'center'; ctx.fillStyle = '#174a7d';
      ctx.font = '700 30px "Segoe UI", Arial, sans-serif';
      ctx.fillText(String(count), x + 51, right.y + 139);
      ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
      ctx.fillStyle = '#64809a'; ctx.fillText(label.toUpperCase(), x + 51, right.y + 169);
    });
    const rows = [
      ['Carpet size', `${formatMetres(materials.widthMm)} × ${formatMetres(materials.heightMm)} m`],
      ['Carpet area', `${formatArea(materials.areaSquareMetres)} m²`],
      ['Full perimeter', `${formatMetres(materials.perimeterMm)} m`],
      [layout.skirtBackOpen ? 'Skirts (back open)' : 'Skirts (5 m)', materials.skirtCount],
      ...[
        ['1200 × 1200 decks', materials.typeCounts['1200x1200']],
        ['1800 × 1200 decks', materials.typeCounts['1800x1200']],
        ['2400 × 1200 decks', materials.typeCounts['2400x1200']],
        ['1000 × 2000 decks', materials.typeCounts['1000x2000']],
        ['2000 × 500 decks', materials.typeCounts['2000x500']]
      ].filter(([,count]) => Number(count) > 0),
      ...(materials.fourCount && materials.sixCount ? [
        ['4-leg decks', materials.fourCount], ['6-leg decks', materials.sixCount]
      ] : []),
      ...materials.prepRows
    ];
    const rowStart = right.y + 260;
    const rowSpacing = Math.min(44, (right.h - 305) / Math.max(1, rows.length));
    rows.forEach(([label, value], i) => {
      const y = rowStart + i * rowSpacing;
      ctx.fillStyle = '#5f7690'; ctx.textAlign = 'left';
      ctx.font = '17px "Segoe UI", Arial, sans-serif'; ctx.fillText(label, startX, y, 310);
      ctx.fillStyle = '#143d66'; ctx.textAlign = 'right';
      ctx.font = '700 19px "Segoe UI", Arial, sans-serif';
      ctx.fillText(String(value), right.x + right.w - 38, y, 130);
      ctx.strokeStyle = '#e2ecf6'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(startX, y + 16); ctx.lineTo(right.x + right.w - 38, y + 16); ctx.stroke();
    });
    ctx.textAlign = 'left'; ctx.fillStyle = '#607992';
    ctx.font = '17px "Segoe UI", Arial, sans-serif';
    ctx.fillText('Red dashed line = skirting. Prep quantities are suggestions; check bar fit and approved joins. Take spares.', 65, 1030, 1790);
    ctx.font = '15px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`PNG view: ${exportMode} · Stage Deck Calculator`, 65, 1050);

    canvas.toBlob(blob => {
      if (!blob) { window.alert('Could not create PNG.'); return; }
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const safeTitle = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/[. ]+$/g, '');
      link.href = objectUrl;
      link.download = `${safeTitle}-${new Date().toISOString().slice(0, 10)}.png`;
      document.body.appendChild(link);
      link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 3000);
    }, 'image/png');
  }
})();
