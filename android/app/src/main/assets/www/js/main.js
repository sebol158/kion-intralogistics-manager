(function () {
  'use strict';

  const KION = (window.KION = window.KION || {});

  function fmtEuro(val) {
    const n = Math.round(val);
    const sign = n < 0 ? '-' : '';
    return sign + '€' + Math.abs(n).toLocaleString('en-US');
  }

  function boot() {
    const canvas = document.getElementById('warehouse-canvas');
    if (!canvas) return;

    const startScreen = document.getElementById('start-screen');
    const nameInput = document.getElementById('input-manager-name');
    const startMuteBtn = document.getElementById('btn-start-mute');
    const startTutBtn = document.getElementById('btn-start-tutorial');
    const resumeTutBtn = document.getElementById('btn-resume-tutorial');
    const tutSaveMeta = document.getElementById('tutorial-save-meta');
    const tutStatusBadge = document.getElementById('tutorial-status-badge');
    const startChalBtn = document.getElementById('btn-start-challenge');
    const resumeChalBtn = document.getElementById('btn-resume-challenge');
    const chalSaveMeta = document.getElementById('challenge-save-meta');
    const startLadderBody = document.getElementById('start-ladder-body');
    const menuBtn = document.getElementById('btn-menu');

    let inMenu = Boolean(startScreen);
    let state = KION.Sim.createInitialState('CHALLENGE');
    let ui = null;
    let tutorial = null;

    const renderer = KION.Renderer.createRenderer(canvas, function (sel) {
      if (ui) ui.onCanvasSelect(sel);
    });

    function syncMuteButtons() {
      const text = KION.Audio && KION.Audio.isMuted() ? 'Sound: OFF' : 'Sound: ON';
      if (startMuteBtn) startMuteBtn.textContent = text;
      const inGameMute = document.getElementById('btn-mute');
      if (inGameMute) inGameMute.textContent = text;
    }

    function renderStartScreen() {
      if (!startScreen) return;
      if (nameInput) nameInput.value = KION.Sim.getPlayerName();
      syncMuteButtons();

      const tutDone = KION.Sim.isTutorialCompleted();
      if (tutStatusBadge) {
        tutStatusBadge.textContent = tutDone ? 'Academy Completed' : 'Recommended First';
        tutStatusBadge.className = 'mode-status-tag' + (tutDone ? ' done' : '');
      }

      const tutSum = KION.Sim.getSavedModeSummary('TUTORIAL');
      if (resumeTutBtn && tutSaveMeta) {
        if (tutSum) {
          resumeTutBtn.classList.remove('hidden');
          tutSaveMeta.textContent =
            'Saved: ' +
            (tutSum.tutorialGraduated ? 'Free Practice' : 'Step ' + (tutSum.guidedStep + 1) + ' / 9') +
            ' · Cash ' + fmtEuro(tutSum.cash) + ' · Fleet ' + tutSum.fleet;
        } else {
          resumeTutBtn.classList.add('hidden');
          tutSaveMeta.textContent = '';
        }
      }

      const chalSum = KION.Sim.getSavedModeSummary('CHALLENGE');
      if (resumeChalBtn && chalSaveMeta) {
        if (chalSum) {
          resumeChalBtn.classList.remove('hidden');
          chalSaveMeta.textContent =
            'Saved: Day ' + chalSum.day + ' · Profit ' + fmtEuro(chalSum.profit) +
            ' · Cash ' + fmtEuro(chalSum.cash) + ' · Fleet ' + chalSum.fleet;
        } else {
          resumeChalBtn.classList.add('hidden');
          chalSaveMeta.textContent = '';
        }
      }

      if (startLadderBody && ui) {
        startLadderBody.innerHTML = ui.buildLeaderboardTableHTML(KION.Sim.getLeaderboard(), null);
      }
    }

    function launchMode(mode, resumeSaved) {
      if (KION.Audio) KION.Audio.unlock();
      if (nameInput) KION.Sim.setPlayerName(nameInput.value);

      let loaded = null;
      if (resumeSaved) {
        loaded = KION.Sim.loadModeState(mode);
      } else {
        KION.Sim.clearModeState(mode);
      }
      state = loaded || KION.Sim.createInitialState(mode);
      inMenu = false;

      if (startScreen) startScreen.classList.add('hidden');
      if (ui) {
        ui.closeModal();
        ui.setTab('shop');
        ui.renderAll();
      }
      renderer.resize();
      renderer.fitView();
      if (tutorial) tutorial.sync(true);
    }

    function returnToStartScreen() {
      if (!inMenu && state) {
        KION.Sim.saveModeState(state);
      }
      inMenu = true;
      if (tutorial) tutorial.hide();
      if (ui) ui.closeModal();
      renderStartScreen();
      if (startScreen) startScreen.classList.remove('hidden');
    }

    function restartActiveMode() {
      const mode = state && state.gameMode ? state.gameMode : 'CHALLENGE';
      KION.Sim.clearModeState(mode);
      state = KION.Sim.createInitialState(mode);
      renderer.fitView();
      if (ui) {
        ui.closeModal();
        ui.setTab('shop');
        ui.renderAll();
        ui.showToast(
          mode === 'TUTORIAL'
            ? 'Restarted Guided Academy with €50,000.'
            : 'Started a fresh 7-Day Profit Challenge with €50,000.'
        );
      }
      if (tutorial) tutorial.sync(true);
    }

    ui = KION.UI.createUI(
      function () { return state; },
      restartActiveMode,
      function () { renderer.fitView(); },
      function (factor) { renderer.zoomBy(factor); }
    );
    ui.setGoMenuCallback(returnToStartScreen);

    if (KION.Tutorial) {
      tutorial = KION.Tutorial.createTutorialController({
        getState: function () { return state; },
        getActiveTab: function () { return ui ? ui.getActiveTab() : 'shop'; },
        onGraduateToChallenge: function () {
          launchMode('CHALLENGE', false);
        },
        onExitToMenu: returnToStartScreen,
        onForceUIUpdate: function () {
          if (ui) ui.renderAll();
        }
      });
    }

    if (nameInput) {
      nameInput.addEventListener('change', function () {
        KION.Sim.setPlayerName(nameInput.value);
      });
    }
    if (startMuteBtn) {
      startMuteBtn.addEventListener('click', function () {
        if (KION.Audio) {
          KION.Audio.toggleMute();
          syncMuteButtons();
        }
      });
    }
    if (startTutBtn) {
      startTutBtn.addEventListener('click', function () {
        launchMode('TUTORIAL', false);
      });
    }
    if (resumeTutBtn) {
      resumeTutBtn.addEventListener('click', function () {
        launchMode('TUTORIAL', true);
      });
    }
    if (startChalBtn) {
      startChalBtn.addEventListener('click', function () {
        launchMode('CHALLENGE', false);
      });
    }
    if (resumeChalBtn) {
      resumeChalBtn.addEventListener('click', function () {
        launchMode('CHALLENGE', true);
      });
    }
    if (menuBtn) {
      menuBtn.addEventListener('click', function () {
        returnToStartScreen();
      });
    }

    KION.flushSave = function () {
      if (!inMenu && state) {
        KION.Sim.saveModeState(state);
      }
    };

    KION.handleAndroidBack = function () {
      if (inMenu) return false;

      const modal = document.getElementById('game-modal');
      if (modal && !modal.classList.contains('hidden')) {
        if (state && !state.bankrupt && !(state.gameMode === 'CHALLENGE' && state.challengeCompleted && !state.endlessMode)) {
          ui.closeModal();
          return true;
        }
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
      returnToStartScreen();
      return true;
    };

    const stageEl = canvas.parentElement;
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(function () {
        renderer.resize();
        if (tutorial) tutorial.sync(false);
      });
      ro.observe(stageEl);
    }
    window.addEventListener('resize', function () {
      renderer.resize();
      if (tutorial) tutorial.sync(false);
    });

    renderer.resize();
    renderer.fitView();
    ui.renderAll();
    renderStartScreen();

    window.addEventListener('beforeunload', function () {
      if (!inMenu && state) {
        KION.Sim.saveModeState(state);
      }
    });

    let lastTs = performance.now();
    let uiAccum = 0;
    let saveAccum = 0;

    function frame(ts) {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      if (!inMenu) {
        KION.Sim.step(state, dt);
        renderer.render(state, dt);

        uiAccum += dt;
        if (uiAccum >= 0.25 || state.uiDirty) {
          uiAccum = 0;
          ui.tickUI();
        }

        if (tutorial) {
          tutorial.sync(false);
        }

        saveAccum += dt;
        if (saveAccum >= 10) {
          saveAccum = 0;
          KION.Sim.saveModeState(state);
        }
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
