(function () {
  'use strict';

  const KION = (window.KION = window.KION || {});

  function boot() {
    const canvas = document.getElementById('warehouse-canvas');
    if (!canvas) return;

    let state = KION.Sim.loadState() || KION.Sim.createInitialState();
    let ui = null;

    const renderer = KION.Renderer.createRenderer(canvas, function (sel) {
      if (ui) ui.onCanvasSelect(sel);
    });

    function resetGame() {
      KION.Sim.clearSavedState();
      state = KION.Sim.createInitialState();
      renderer.fitView();
      if (ui) {
        ui.setTab('shop');
        ui.renderAll();
        ui.showToast('Started a fresh KION depot with €50,000.');
      }
    }

    ui = KION.UI.createUI(
      function () { return state; },
      resetGame,
      function () { renderer.fitView(); },
      function (factor) { renderer.zoomBy(factor); }
    );

    KION.flushSave = function () {
      KION.Sim.saveState(state);
    };

    KION.handleAndroidBack = function () {
      const modal = document.getElementById('game-modal');
      if (modal && !modal.classList.contains('hidden')) {
        return false;
      }
      if (state.selectedTruckId || state.selectedSlot) {
        state.selectedTruckId = null;
        state.selectedSlot = null;
        ui.tickUI();
        return true;
      }
      const ws = document.querySelector('.workspace');
      if (ws && ws.classList.contains('map-expanded')) {
        ws.classList.remove('map-expanded');
        const expandBtn = document.getElementById('btn-expand-map');
        if (expandBtn) expandBtn.textContent = 'Expand Map';
        renderer.resize();
        renderer.fitView();
        return true;
      }
      return false;
    };

    const stageEl = canvas.parentElement;
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(function () {
        renderer.resize();
      });
      ro.observe(stageEl);
    }
    window.addEventListener('resize', function () {
      renderer.resize();
    });

    renderer.resize();
    renderer.fitView();
    ui.renderAll();

    window.addEventListener('beforeunload', function () {
      KION.Sim.saveState(state);
    });

    let lastTs = performance.now();
    let uiAccum = 0;
    let saveAccum = 0;

    function frame(ts) {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      KION.Sim.step(state, dt);
      renderer.render(state, dt);

      uiAccum += dt;
      if (uiAccum >= 0.25 || state.uiDirty) {
        uiAccum = 0;
        ui.tickUI();
      }

      saveAccum += dt;
      if (saveAccum >= 10) {
        saveAccum = 0;
        KION.Sim.saveState(state);
      }

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
