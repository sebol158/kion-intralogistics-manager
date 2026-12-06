(function () {
  'use strict';

  const KION = (window.KION = window.KION || {});

  function createTutorialController(opts) {
    const getState = opts.getState;
    const getActiveTab = opts.getActiveTab;
    const onGraduateToChallenge = opts.onGraduateToChallenge;
    const onExitToMenu = opts.onExitToMenu;
    const onForceUIUpdate = opts.onForceUIUpdate;

    const overlay = document.getElementById('tutorial-coach-overlay');
    const maskTop = overlay ? overlay.querySelector('.coach-mask-top') : null;
    const maskBottom = overlay ? overlay.querySelector('.coach-mask-bottom') : null;
    const maskLeft = overlay ? overlay.querySelector('.coach-mask-left') : null;
    const maskRight = overlay ? overlay.querySelector('.coach-mask-right') : null;
    const ring = document.getElementById('coach-spotlight-ring');
    const clickBadge = document.getElementById('coach-click-badge');
    const card = document.getElementById('coach-card');
    const stepTag = document.getElementById('coach-step-tag');
    const titleEl = document.getElementById('coach-title');
    const actionEl = document.getElementById('coach-action');
    const whyEl = document.getElementById('coach-why');
    const actionsEl = document.getElementById('coach-actions');
    const exitBtn = document.getElementById('btn-coach-exit');

    let lastStepKey = '';
    let lastObservedSpotCount = null;

    if (exitBtn) {
      exitBtn.addEventListener('click', function () {
        if (onExitToMenu) onExitToMenu();
      });
    }

    function hideOverlay() {
      if (overlay) {
        overlay.classList.add('hidden');
        overlay.style.display = 'none';
      }
      lastStepKey = '';
    }

    function isMenuVisible() {
      const menu = document.getElementById('start-screen');
      return menu && !menu.classList.contains('hidden');
    }

    function advanceStep(state, nextIdx) {
      if (state.guidedStep >= nextIdx) return;
      state.guidedStep = nextIdx;
      state.uiDirty = true;
      const spec = KION.DATA.TUTORIAL_STEPS[nextIdx];
      if (spec && spec.pauseSim) {
        state.speed = 0;
      }
      if (nextIdx === 8 && KION.Sim && typeof KION.Sim.markTutorialCompleted === 'function') {
        KION.Sim.markTutorialCompleted();
      }
      if (KION.Audio) KION.Audio.playBuy();
      if (onForceUIUpdate) onForceUIUpdate();
    }

    function checkAutoAdvance(state) {
      const step = state.guidedStep || 0;
      const tab = getActiveTab ? getActiveTab() : 'shop';

      if (step === 1 && state.trucks.length >= 1) {
        advanceStep(state, 2);
        return;
      }
      if (step === 2 && (tab === 'contracts' || state.activeContracts.length >= 1)) {
        advanceStep(state, state.activeContracts.length >= 1 ? 4 : 3);
        return;
      }
      if (step === 3 && state.activeContracts.length >= 1) {
        advanceStep(state, 4);
        return;
      }
      if (step === 4 && state.palletsMoved >= 2) {
        lastObservedSpotCount = state.availableSpotOrders.length;
        advanceStep(state, 5);
        return;
      }
      if (step === 5) {
        const hasSpotTrailer =
          state.docksIn.some(function (d) { return d.trailer && d.trailer.kind === 'SPOT_IN'; }) ||
          state.docksOut.some(function (d) { return d.trailer && d.trailer.kind === 'SPOT_OUT'; }) ||
          state.trailerQueueIn.some(function (t) { return t && t.kind === 'SPOT_IN'; }) ||
          state.trailerQueueOut.some(function (t) { return t && t.kind === 'SPOT_OUT'; }) ||
          (lastObservedSpotCount !== null && state.availableSpotOrders.length < lastObservedSpotCount);
        if (hasSpotTrailer) {
          advanceStep(state, 6);
          return;
        }
      }
      if (step === 6 && state.trucks.length >= 2) {
        advanceStep(state, 7);
        return;
      }
      if (step === 7 && state.trucks.some(function (t) { return t.serviceContract; })) {
        advanceStep(state, 8);
        return;
      }
    }

    function resolveTargetAndCopy(state) {
      const step = Math.max(0, Math.min(8, state.guidedStep || 0));
      const spec = KION.DATA.TUTORIAL_STEPS[step];
      const tab = getActiveTab ? getActiveTab() : 'shop';

      let targetEl = null;
      let actionText = spec.actionText;
      let observationMode = false;
      let showNext = false;
      let showGraduate = false;

      if (step === 0) {
        targetEl = document.getElementById('canvas-viewport');
        showNext = true;
      } else if (step === 1) {
        if (tab !== 'shop') {
          targetEl = document.getElementById('tab-shop');
          actionText = 'Click the "KION Shop" tab to view Baoli, STILL, and Linde forklifts.';
        } else {
          targetEl =
            document.getElementById('lease-baoli-kbe25') ||
            document.getElementById('buy-baoli-kbe25') ||
            document.querySelector('#drawer-content .btn-secondary:not(:disabled)') ||
            document.querySelector('#drawer-content .btn-primary:not(:disabled)');
        }
      } else if (step === 2) {
        targetEl = document.getElementById('tab-contracts');
      } else if (step === 3) {
        if (tab !== 'contracts') {
          targetEl = document.getElementById('tab-contracts');
        } else {
          targetEl =
            document.getElementById('sign-local-europallet') ||
            document.querySelector('#drawer-content button[id^="sign-"]:not(:disabled)');
        }
      } else if (step === 4) {
        if (state.speed === 0) {
          targetEl = document.getElementById('btn-speed-2');
          actionText = spec.actionTextStart;
        } else {
          observationMode = true;
          targetEl = document.getElementById('canvas-viewport');
          actionText = spec.actionTextWatch + ' (' + Math.min(2, state.palletsMoved) + '/2 pallets stored)';
        }
      } else if (step === 5) {
        if (tab !== 'contracts') {
          targetEl = document.getElementById('tab-contracts');
          actionText = 'Switch to "3PL & Orders" to accept an urgent Spot Cross-Dock order.';
        } else {
          targetEl =
            document.querySelector('#drawer-content button[id^="accept-spot-"]:not(:disabled)') ||
            document.getElementById('tab-contracts');
        }
      } else if (step === 6) {
        if (tab !== 'shop') {
          targetEl = document.getElementById('tab-shop');
          actionText = 'Open "KION Shop" to add your second high-speed Li-Ion forklift.';
        } else {
          targetEl =
            document.getElementById('lease-linde-t20sp') ||
            document.getElementById('buy-linde-t20sp') ||
            document.querySelector('#drawer-content button[id^="lease-"]:not(:disabled)') ||
            document.querySelector('#drawer-content button[id^="buy-"]:not(:disabled)');
        }
      } else if (step === 7) {
        if (tab !== 'fleet') {
          targetEl = document.getElementById('tab-fleet');
          actionText = 'Open "My Trucks" to protect your forklifts from breakdowns.';
        } else {
          targetEl =
            document.querySelector('#drawer-content button[data-svc-btn]') ||
            document.getElementById('tab-fleet');
        }
      } else if (step === 8) {
        if (tab !== 'tech') {
          targetEl = document.getElementById('tab-tech');
          actionText = 'Click the "Tech & P&L" tab to inspect your Profit & Loss ledger and KION software upgrades.';
        } else {
          targetEl = document.querySelector('#drawer-content .ledger-table') || document.getElementById('drawer-content');
          showGraduate = true;
        }
      }

      return {
        step: step,
        spec: spec,
        targetEl: targetEl,
        actionText: actionText,
        observationMode: observationMode,
        showNext: showNext,
        showGraduate: showGraduate
      };
    }

    function setRect(el, left, top, width, height) {
      if (!el) return;
      el.style.left = Math.max(0, Math.round(left)) + 'px';
      el.style.top = Math.max(0, Math.round(top)) + 'px';
      el.style.width = Math.max(0, Math.round(width)) + 'px';
      el.style.height = Math.max(0, Math.round(height)) + 'px';
    }

    function positionCard(cutRect, vw, vh, observationMode) {
      if (!card) return;
      const cw = Math.min(360, vw - 16);
      card.style.width = cw + 'px';
      const ch = card.offsetHeight || 220;

      if (observationMode) {
        card.style.left = '12px';
        card.style.top = Math.max(8, (cutRect ? cutRect.top : 56) + 10) + 'px';
        return;
      }

      if (!cutRect) {
        card.style.left = Math.max(8, Math.round((vw - cw) * 0.5)) + 'px';
        card.style.top = Math.max(8, Math.round((vh - ch) * 0.5)) + 'px';
        return;
      }

      const margin = 12;
      const spaceLeft = cutRect.left - margin;
      const spaceRight = vw - (cutRect.right + margin);
      const spaceTop = cutRect.top - margin;
      const spaceBottom = vh - (cutRect.bottom + margin);

      let x = 8;
      let y = 8;

      if (spaceLeft >= cw + 8) {
        x = cutRect.left - cw - margin;
        y = Math.max(8, Math.min(vh - ch - 8, cutRect.top));
      } else if (spaceRight >= cw + 8) {
        x = cutRect.right + margin;
        y = Math.max(8, Math.min(vh - ch - 8, cutRect.top));
      } else if (spaceBottom >= ch + 8) {
        x = Math.max(8, Math.min(vw - cw - 8, cutRect.left));
        y = cutRect.bottom + margin;
      } else if (spaceTop >= ch + 8) {
        x = Math.max(8, Math.min(vw - cw - 8, cutRect.left));
        y = cutRect.top - ch - margin;
      } else {
        // Fallback for compact mobile viewports: pick larger vertical half away from target center
        x = Math.max(8, Math.round((vw - cw) * 0.5));
        const targetMidY = (cutRect.top + cutRect.bottom) * 0.5;
        y = targetMidY > vh * 0.5 ? 8 : Math.max(8, vh - ch - 8);
      }

      x = Math.max(8, Math.min(vw - cw - 8, x));
      y = Math.max(8, Math.min(vh - ch - 8, y));
      card.style.left = Math.round(x) + 'px';
      card.style.top = Math.round(y) + 'px';
    }

    function sync(forceScroll) {
      const state = getState ? getState() : null;
      if (!overlay || !state || state.gameMode !== 'TUTORIAL' || state.tutorialGraduated || isMenuVisible()) {
        hideOverlay();
        return;
      }

      checkAutoAdvance(state);
      const info = resolveTargetAndCopy(state);

      // Pause enforcement for action steps
      if (info.spec.pauseSim && info.step !== 4 && state.speed !== 0) {
        state.speed = 0;
      }

      overlay.classList.remove('hidden');
      overlay.style.display = 'block';

      const stepKey = info.step + ':' + (getActiveTab ? getActiveTab() : '') + ':' + (info.targetEl ? info.targetEl.id || info.targetEl.className : '') + ':' + (info.observationMode ? 'obs' : 'act');
      const stepChanged = stepKey !== lastStepKey;

      if (stepChanged || forceScroll) {
        lastStepKey = stepKey;
        if (info.targetEl && typeof info.targetEl.scrollIntoView === 'function') {
          const drawerBody = document.getElementById('drawer-content');
          if (drawerBody && drawerBody.contains(info.targetEl)) {
            info.targetEl.scrollIntoView({ block: 'nearest', behavior: 'auto' });
          }
        }
        if (actionsEl) {
          actionsEl.innerHTML = '';
          if (info.showNext) {
            const nextBtn = document.createElement('button');
            nextBtn.id = 'btn-coach-next';
            nextBtn.className = 'btn btn-primary btn-sm';
            nextBtn.textContent = 'Next Step →';
            nextBtn.addEventListener('click', function () {
              advanceStep(state, 1);
            });
            actionsEl.appendChild(nextBtn);
          }
          if (info.showGraduate) {
            const gradBtn = document.createElement('button');
            gradBtn.id = 'btn-coach-graduate';
            gradBtn.className = 'btn btn-success btn-sm';
            gradBtn.textContent = 'Complete Academy & Start Challenge →';
            gradBtn.addEventListener('click', function () {
              if (KION.Sim && typeof KION.Sim.markTutorialCompleted === 'function') {
                KION.Sim.markTutorialCompleted();
              }
              if (onGraduateToChallenge) onGraduateToChallenge();
            });

            const freeBtn = document.createElement('button');
            freeBtn.id = 'btn-coach-sandbox';
            freeBtn.className = 'btn btn-sm';
            freeBtn.textContent = 'Continue Free Practice';
            freeBtn.addEventListener('click', function () {
              if (KION.Sim && typeof KION.Sim.markTutorialCompleted === 'function') {
                KION.Sim.markTutorialCompleted();
              }
              state.tutorialGraduated = true;
              state.speed = 1;
              hideOverlay();
              if (onForceUIUpdate) onForceUIUpdate();
            });

            actionsEl.appendChild(gradBtn);
            actionsEl.appendChild(freeBtn);
          }
        }
      }

      if (stepTag) {
        stepTag.textContent = 'STEP ' + info.spec.stepNum + ' / ' + KION.DATA.TUTORIAL_STEPS.length + ' · ' + info.spec.category;
      }
      if (titleEl) titleEl.textContent = info.spec.title;
      if (actionEl) actionEl.textContent = info.actionText;
      if (whyEl) whyEl.textContent = info.spec.whyText;

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let cutRect = null;

      if (info.targetEl) {
        const raw = info.targetEl.getBoundingClientRect();
        if (raw.width > 0 && raw.height > 0) {
          const pad = info.step === 0 || info.observationMode ? 0 : 6;
          cutRect = {
            left: Math.max(0, raw.left - pad),
            top: Math.max(0, raw.top - pad),
            right: Math.min(vw, raw.right + pad),
            bottom: Math.min(vh, raw.bottom + pad)
          };
          cutRect.width = Math.max(0, cutRect.right - cutRect.left);
          cutRect.height = Math.max(0, cutRect.bottom - cutRect.top);
        }
      }

      const showMasks = Boolean(!info.observationMode && cutRect);
      [maskTop, maskBottom, maskLeft, maskRight].forEach(function (m) {
        if (!m) return;
        m.style.display = showMasks ? 'block' : 'none';
      });

      if (showMasks && cutRect) {
        setRect(maskTop, 0, 0, vw, cutRect.top);
        setRect(maskBottom, 0, cutRect.bottom, vw, vh - cutRect.bottom);
        setRect(maskLeft, 0, cutRect.top, cutRect.left, cutRect.height);
        setRect(maskRight, cutRect.right, cutRect.top, vw - cutRect.right, cutRect.height);
      }

      if (ring) {
        if (cutRect && !info.observationMode && info.step !== 0) {
          ring.style.display = 'block';
          setRect(ring, cutRect.left, cutRect.top, cutRect.width, cutRect.height);
        } else {
          ring.style.display = 'none';
        }
      }

      if (clickBadge) {
        if (cutRect && !info.observationMode && !info.showNext && !info.showGraduate) {
          clickBadge.style.display = 'inline-block';
          const badgeW = 92;
          const bx = Math.max(8, Math.min(vw - badgeW - 8, cutRect.left));
          const by = cutRect.top >= 28 ? cutRect.top - 24 : Math.min(vh - 24, cutRect.bottom + 4);
          clickBadge.style.left = Math.round(bx) + 'px';
          clickBadge.style.top = Math.round(by) + 'px';
        } else {
          clickBadge.style.display = 'none';
        }
      }

      positionCard(cutRect, vw, vh, info.observationMode);
    }

    return {
      sync: sync,
      hide: hideOverlay
    };
  }

  KION.Tutorial = {
    createTutorialController: createTutorialController
  };
})();
