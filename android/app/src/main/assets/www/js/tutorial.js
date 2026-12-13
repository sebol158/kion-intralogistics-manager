(function () {
  'use strict';

  const KION = (window.KION = window.KION || {});

  function createTutorialController(opts) {
    const safeOpts = opts || {};
    const getState = safeOpts.getState;
    const getActiveTab = safeOpts.getActiveTab;
    const onGraduateToChallenge = safeOpts.onGraduateToChallenge;
    const onExitToMenu = safeOpts.onExitToMenu;
    const onForceUIUpdate = safeOpts.onForceUIUpdate;
    const getLayoutMode = typeof safeOpts.getLayoutMode === 'function' ? safeOpts.getLayoutMode : null;
    const setLayoutMode = typeof safeOpts.setLayoutMode === 'function' ? safeOpts.setLayoutMode : null;
    const closeTransientUI = typeof safeOpts.closeTransientUI === 'function' ? safeOpts.closeTransientUI : null;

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
    let lastStateRef = null;
    let lastObservedSpotCount = null;
    let layoutSwitchAttemptKey = '';
    let layoutResyncRaf = 0;

    if (exitBtn) {
      exitBtn.addEventListener('click', function () {
        if (onExitToMenu) onExitToMenu();
      });
    }

    function hideOverlay() {
      if (layoutResyncRaf && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(layoutResyncRaf);
        layoutResyncRaf = 0;
      }
      layoutSwitchAttemptKey = '';
      lastStepKey = '';
      lastStateRef = null;
      if (overlay) {
        overlay.classList.add('hidden');
        overlay.style.display = 'none';
      }
      if (card) {
        card.style.maxHeight = '';
      }
    }

    function isMenuVisible() {
      const menu = document.getElementById('start-screen');
      return menu && !menu.classList.contains('hidden');
    }

    function clamp(val, min, max) {
      if (max < min) return min;
      return Math.max(min, Math.min(max, val));
    }

    function getSafeInsets() {
      const rootStyle = window.getComputedStyle ? window.getComputedStyle(document.documentElement) : null;
      function readInset(prop) {
        if (!rootStyle) return 0;
        const val = parseFloat(rootStyle.getPropertyValue(prop));
        return Number.isFinite(val) && val > 0 ? val : 0;
      }
      return {
        top: readInset('--sat'),
        right: readInset('--sar'),
        bottom: readInset('--sab'),
        left: readInset('--sal')
      };
    }

    function getTargetRegion(info) {
      if (info.step === 0 || info.observationMode) {
        return 'canvas';
      }
      const el = info.targetEl;
      if (el) {
        if (el.id === 'canvas-viewport') return 'canvas';
        const canvasStage = document.querySelector('.canvas-stage');
        if (canvasStage && canvasStage.contains(el)) return 'canvas';
        const drawerEl = document.querySelector('.drawer');
        if (drawerEl && drawerEl.contains(el)) return 'drawer';
        if (el.id === 'drawer-content' || (el.id && el.id.indexOf('tab-') === 0)) return 'drawer';
      }
      if (
        info.step === 1 ||
        info.step === 2 ||
        info.step === 3 ||
        info.step === 5 ||
        info.step === 6 ||
        info.step === 7 ||
        info.step === 8
      ) {
        return 'drawer';
      }
      return 'other';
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

    function positionCard(cutRect, badgeRect, vw, vh, observationMode, insets) {
      if (!card) return;

      const isMobile = vw <= 960;
      const isCompactLandscape = isMobile && vh <= 540 && vw > vh;
      const isNarrowPortrait = vw <= 420;

      const padX = isNarrowPortrait ? 8 : 10;
      const padY = vh <= 540 ? 8 : 10;
      const safeLeft = Math.round(insets.left + padX);
      const safeRight = Math.round(vw - insets.right - padX);
      const safeTop = Math.round(insets.top + padY);
      const safeBottom = Math.round(vh - insets.bottom - padY);
      const safeW = Math.max(180, safeRight - safeLeft);
      const safeH = Math.max(120, safeBottom - safeTop);

      let baseCw;
      if (isNarrowPortrait) {
        baseCw = Math.min(344, safeW);
      } else if (isCompactLandscape) {
        baseCw = Math.min(296, safeW);
      } else if (isMobile) {
        baseCw = Math.min(356, safeW);
      } else {
        baseCw = Math.min(360, safeW);
      }

      if (card.style.overflowY !== 'auto') {
        card.style.overflowY = 'auto';
      }

      function measureNaturalHeight(w) {
        const finalW = Math.max(180, Math.min(safeW, Math.round(w)));
        const widthPx = finalW + 'px';
        if (card.style.width !== widthPx) {
          card.style.width = widthPx;
        }
        const offH = card.offsetHeight || 0;
        const cliH = card.clientHeight || 0;
        const scrH = card.scrollHeight || 0;
        if (scrH > 0 && cliH > 0) {
          const borderY = Math.max(0, offH - cliH);
          return Math.max(offH, scrH + borderY);
        }
        return offH || 220;
      }

      function applyCardBox(x, y, w, maxH) {
        const finalW = Math.max(180, Math.min(safeW, Math.round(w)));
        const finalMaxH = Math.max(100, Math.min(safeH, Math.floor(maxH)));
        const widthPx = finalW + 'px';
        const maxHPx = finalMaxH + 'px';
        if (card.style.width !== widthPx) card.style.width = widthPx;
        if (card.style.maxHeight !== maxHPx) card.style.maxHeight = maxHPx;
        const actualH = Math.min(measureNaturalHeight(finalW), finalMaxH);
        const finalX = Math.round(clamp(x, safeLeft, safeRight - finalW)) + 'px';
        const finalY = Math.round(clamp(y, safeTop, safeBottom - actualH)) + 'px';
        if (card.style.left !== finalX) card.style.left = finalX;
        if (card.style.top !== finalY) card.style.top = finalY;
      }

      if (observationMode) {
        if (!isMobile) {
          const x = Math.max(safeLeft, (cutRect ? Math.round(cutRect.left) : 0) + 12);
          const y = Math.max(safeTop, (cutRect ? Math.round(cutRect.top) : 56) + 10);
          applyCardBox(x, y, baseCw, safeBottom - y);
          return;
        }

        const drawerEl = document.querySelector('.drawer');
        const drawerRect = drawerEl ? drawerEl.getBoundingClientRect() : null;
        const drawerVisible = Boolean(drawerRect && drawerRect.width > 0 && drawerRect.height > 0);
        const isLandscape = vw > vh;

        if (isLandscape) {
          if (drawerVisible && drawerRect.width >= 180 && drawerRect.left >= (cutRect ? cutRect.right - 24 : vw * 0.4)) {
            const leftBound = Math.max(safeLeft, Math.ceil(drawerRect.left) + 8);
            const rightBound = Math.min(safeRight, Math.floor(drawerRect.right) - 8);
            const topBound = Math.max(safeTop, Math.ceil(drawerRect.top) + 8);
            const colW = Math.max(180, rightBound - leftBound);
            const w = Math.min(baseCw, colW);
            const x = leftBound + Math.round((colW - w) * 0.5);
            applyCardBox(x, topBound, w, safeBottom - topBound);
            return;
          }
          const topBound = Math.max(safeTop, (cutRect ? Math.ceil(cutRect.top) : 44) + 8);
          const w = Math.min(baseCw, Math.max(220, Math.floor(safeW * 0.36)));
          applyCardBox(safeRight - w, topBound, w, Math.min(safeBottom - topBound, Math.max(130, Math.floor(safeH * 0.72))));
          return;
        }

        if (drawerVisible && drawerRect.height >= 140 && drawerRect.top >= (cutRect ? cutRect.bottom - 24 : vh * 0.3)) {
          const topBound = Math.max(safeTop, Math.ceil(drawerRect.top) + 8);
          const availH = safeBottom - topBound;
          const x = safeLeft + Math.round((safeW - baseCw) * 0.5);
          applyCardBox(x, topBound, baseCw, availH);
          return;
        }

        const maxBottomH = Math.max(130, Math.min(240, Math.floor(safeH * 0.42)));
        const obsH = Math.min(measureNaturalHeight(baseCw), maxBottomH);
        const x = safeLeft + Math.round((safeW - baseCw) * 0.5);
        applyCardBox(x, safeBottom - obsH, baseCw, maxBottomH);
        return;
      }

      const naturalH = Math.min(measureNaturalHeight(baseCw), safeH);

      if (!cutRect) {
        const cx = safeLeft + Math.round((safeW - baseCw) * 0.5);
        const cy = safeTop + Math.round((safeH - naturalH) * 0.5);
        applyCardBox(cx, cy, baseCw, safeH);
        return;
      }

      const avoidRect = badgeRect
        ? {
            left: Math.min(cutRect.left, badgeRect.left),
            top: Math.min(cutRect.top, badgeRect.top),
            right: Math.max(cutRect.right, badgeRect.right),
            bottom: Math.max(cutRect.bottom, badgeRect.bottom)
          }
        : cutRect;

      const gap = (vh <= 540 || isNarrowPortrait) ? 8 : 12;
      const spaceLeft = Math.floor(avoidRect.left - gap - safeLeft);
      const spaceRight = Math.floor(safeRight - (avoidRect.right + gap));
      const spaceTop = Math.floor(avoidRect.top - gap - safeTop);
      const spaceBottom = Math.floor(safeBottom - (avoidRect.bottom + gap));
      const minSideW = isCompactLandscape ? 220 : 260;

      if (spaceLeft >= baseCw && spaceLeft >= spaceRight) {
        const x = avoidRect.left - baseCw - gap;
        const y = clamp(cutRect.top, safeTop, safeBottom - naturalH);
        applyCardBox(x, y, baseCw, safeH);
        return;
      }
      if (spaceRight >= baseCw) {
        const x = avoidRect.right + gap;
        const y = clamp(cutRect.top, safeTop, safeBottom - naturalH);
        applyCardBox(x, y, baseCw, safeH);
        return;
      }

      if (isCompactLandscape && Math.max(spaceLeft, spaceRight) >= minSideW) {
        const useLeft = spaceLeft >= spaceRight;
        const sideW = Math.min(baseCw, useLeft ? spaceLeft : spaceRight);
        const sideH = Math.min(measureNaturalHeight(sideW), safeH);
        const x = useLeft ? (avoidRect.left - sideW - gap) : (avoidRect.right + gap);
        const y = clamp(cutRect.top, safeTop, safeBottom - sideH);
        applyCardBox(x, y, sideW, safeH);
        return;
      }

      const centerX = isMobile
        ? safeLeft + Math.round((safeW - baseCw) * 0.5)
        : clamp(cutRect.left, safeLeft, safeRight - baseCw);
      const bestVertSpace = Math.max(spaceTop, spaceBottom);
      const preferTop = spaceTop >= spaceBottom;

      if (bestVertSpace >= naturalH) {
        if (preferTop) {
          applyCardBox(centerX, avoidRect.top - naturalH - gap, baseCw, spaceTop);
        } else {
          applyCardBox(centerX, avoidRect.bottom + gap, baseCw, spaceBottom);
        }
        return;
      }

      if (bestVertSpace >= 108) {
        if (preferTop) {
          const constrainedH = Math.min(naturalH, spaceTop);
          applyCardBox(centerX, avoidRect.top - constrainedH - gap, baseCw, spaceTop);
        } else {
          applyCardBox(centerX, avoidRect.bottom + gap, baseCw, spaceBottom);
        }
        return;
      }

      const targetMidY = (cutRect.top + cutRect.bottom) * 0.5;
      const fallbackMaxH = Math.max(120, Math.min(safeH, Math.floor(safeH * 0.48)));
      const fallbackH = Math.min(naturalH, fallbackMaxH);
      const fy = targetMidY > vh * 0.5 ? safeTop : (safeBottom - fallbackH);
      applyCardBox(centerX, fy, baseCw, fallbackMaxH);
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

      if (closeTransientUI) {
        closeTransientUI();
      }

      overlay.classList.remove('hidden');
      overlay.style.display = 'block';

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const stepKey = info.step + ':' + (getActiveTab ? getActiveTab() : '') + ':' + (info.targetEl ? info.targetEl.id || info.targetEl.className : '') + ':' + (info.observationMode ? 'obs' : 'act');
      const stepChanged = stepKey !== lastStepKey;
      const stateChanged = state !== lastStateRef;

      let didSwitchLayout = false;
      if (vw <= 960 && getLayoutMode && setLayoutMode) {
        const mode = getLayoutMode();
        const region = getTargetRegion(info);
        const needsSplit =
          (region === 'canvas' && mode === 'drawer') ||
          (region === 'drawer' && mode === 'map');
        if (needsSplit) {
          const switchKey = stepKey + ':' + mode;
          if (layoutSwitchAttemptKey !== switchKey) {
            layoutSwitchAttemptKey = switchKey;
            didSwitchLayout = true;
            setLayoutMode('split');
            if (!layoutResyncRaf && typeof window.requestAnimationFrame === 'function') {
              layoutResyncRaf = window.requestAnimationFrame(function () {
                layoutResyncRaf = 0;
                sync(true);
              });
            }
          }
        } else {
          layoutSwitchAttemptKey = '';
        }
      } else {
        layoutSwitchAttemptKey = '';
      }

      const drawerBody = document.getElementById('drawer-content');

      if (stepChanged || forceScroll || didSwitchLayout) {
        lastStepKey = stepKey;
        if (stepChanged && card) {
          card.scrollTop = 0;
        }
        if (
          info.targetEl &&
          drawerBody &&
          info.targetEl !== drawerBody &&
          drawerBody.contains(info.targetEl) &&
          typeof info.targetEl.scrollIntoView === 'function'
        ) {
          info.targetEl.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
        }
      }

      if (stepChanged || stateChanged) {
        lastStateRef = state;
        if (actionsEl) {
          actionsEl.innerHTML = '';
          if (info.showNext) {
            const nextBtn = document.createElement('button');
            nextBtn.id = 'btn-coach-next';
            nextBtn.className = 'btn btn-primary btn-sm';
            nextBtn.textContent = 'Next Step →';
            nextBtn.addEventListener('click', function () {
              const curState = getState ? getState() : state;
              if (curState) advanceStep(curState, 1);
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
              const curState = getState ? getState() : state;
              if (KION.Sim && typeof KION.Sim.markTutorialCompleted === 'function') {
                KION.Sim.markTutorialCompleted();
              }
              if (curState) {
                curState.tutorialGraduated = true;
                curState.speed = 1;
              }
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

      const insets = getSafeInsets();
      let cutRect = null;

      if (info.targetEl) {
        const raw = info.targetEl.getBoundingClientRect();
        if (raw.width > 0 && raw.height > 0) {
          const pad = info.step === 0 || info.observationMode ? 0 : 6;
          let left = Math.max(0, raw.left - pad);
          let top = Math.max(0, raw.top - pad);
          let right = Math.min(vw, raw.right + pad);
          let bottom = Math.min(vh, raw.bottom + pad);

          if (drawerBody && drawerBody.contains(info.targetEl)) {
            const dRect = drawerBody.getBoundingClientRect();
            if (dRect.width > 0 && dRect.height > 0) {
              left = Math.max(left, Math.max(0, Math.ceil(dRect.left)));
              top = Math.max(top, Math.max(0, Math.ceil(dRect.top)));
              right = Math.min(right, Math.min(vw, Math.floor(dRect.right)));
              bottom = Math.min(bottom, Math.min(vh, Math.floor(dRect.bottom)));
            } else {
              left = right;
              top = bottom;
            }
          }

          const width = Math.max(0, right - left);
          const height = Math.max(0, bottom - top);
          if (width >= 4 && height >= 4) {
            cutRect = {
              left: left,
              top: top,
              right: right,
              bottom: bottom,
              width: width,
              height: height
            };
          }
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

      let badgeRect = null;
      if (clickBadge) {
        if (cutRect && !info.observationMode && !info.showNext && !info.showGraduate) {
          clickBadge.style.display = 'inline-block';
          const padX = vw <= 420 ? 8 : 10;
          const padY = vh <= 540 ? 8 : 10;
          const safeLeft = Math.round(insets.left + padX);
          const safeRight = Math.round(vw - insets.right - padX);
          const safeTop = Math.round(insets.top + padY);
          const safeBottom = Math.round(vh - insets.bottom - padY);
          const badgeW = clickBadge.offsetWidth || 92;
          const badgeH = clickBadge.offsetHeight || 20;
          const bx = clamp(cutRect.left, safeLeft, safeRight - badgeW);
          let by;
          if (cutRect.top - badgeH - 4 >= safeTop) {
            by = cutRect.top - badgeH - 4;
          } else if (cutRect.bottom + 4 + badgeH <= safeBottom) {
            by = cutRect.bottom + 4;
          } else {
            by = clamp(cutRect.top + 4, safeTop, safeBottom - badgeH);
          }
          const rx = Math.round(bx);
          const ry = Math.round(by);
          clickBadge.style.left = rx + 'px';
          clickBadge.style.top = ry + 'px';
          badgeRect = {
            left: rx,
            top: ry,
            right: rx + badgeW,
            bottom: ry + badgeH,
            width: badgeW,
            height: badgeH
          };
        } else {
          clickBadge.style.display = 'none';
        }
      }

      positionCard(cutRect, badgeRect, vw, vh, info.observationMode, insets);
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
