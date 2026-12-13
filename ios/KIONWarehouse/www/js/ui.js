(function () {
  'use strict';

  const KION = (window.KION = window.KION || {});

  function fmtEuro(val) {
    const n = Math.round(val);
    const sign = n < 0 ? '-' : '';
    return sign + '€' + Math.abs(n).toLocaleString('en-US');
  }

  function fmtClock(day, hour) {
    const h = Math.floor(hour) % 24;
    const m = Math.floor((hour - Math.floor(hour)) * 60);
    const hh = (h < 10 ? '0' : '') + h;
    const mm = (m < 10 ? '0' : '') + m;
    return 'Day ' + day + ' · ' + hh + ':' + mm;
  }

  const TAB_CONTEXT_LABELS = {
    shop: 'KION Shop',
    fleet: 'My Trucks',
    contracts: '3PL & Orders',
    facility: 'Expand',
    tech: 'Tech & P&L'
  };

  function createUI(getState, resetGameFn, fitViewFn, zoomFn) {
    let activeTab = 'shop';
    let brandFilter = 'ALL';
    let toastTimer = null;
    let layoutMode = 'split';
    let layoutFitRaf = null;
    let utilityMenuOpen = false;
    let mobileLegendOpen = false;
    let lastInspectorKey = '';

    const els = {
      cash: document.getElementById('hud-cash'),
      profit: document.getElementById('hud-profit'),
      tierName: document.getElementById('hud-tier-name'),
      tierBar: document.getElementById('hud-tier-bar'),
      tierPct: document.getElementById('hud-tier-pct'),
      storage: document.getElementById('hud-storage'),
      fleet: document.getElementById('hud-fleet'),
      clock: document.getElementById('hud-clock'),
      muteBtn: document.getElementById('btn-mute'),
      topbarMenuBtn: document.getElementById('btn-topbar-menu'),
      topbarUtilityPopover: document.getElementById('topbar-utility-popover'),
      workspace: document.getElementById('workspace') || document.querySelector('.workspace'),
      expandMapBtn: document.getElementById('btn-expand-map'),
      legendWrap: document.getElementById('legend-wrap'),
      legendToggleBtn: document.getElementById('btn-legend-toggle'),
      drawerSheetContext: document.getElementById('drawer-sheet-context'),
      drawerBody: document.getElementById('drawer-content'),
      tutorialCard: document.getElementById('tutorial-card'),
      tutorialSteps: document.getElementById('tutorial-steps'),
      eventBanner: document.getElementById('event-banner'),
      inspectorPill: document.getElementById('inspector-pill'),
      modalBackdrop: document.getElementById('game-modal'),
      modalTitle: document.getElementById('modal-title'),
      modalBody: document.getElementById('modal-body'),
      modalActions: document.getElementById('modal-actions'),
      toast: document.getElementById('toast-msg')
    };

    function showToast(msg) {
      if (!els.toast) return;
      els.toast.textContent = msg;
      els.toast.classList.remove('hidden');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        els.toast.classList.add('hidden');
      }, 2600);
    }

    function syncTabControls(tab) {
      document.querySelectorAll('.tab-btn').forEach(function (btn) {
        const isActive = btn.getAttribute('data-tab') === tab;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      });
      if (els.drawerSheetContext) {
        els.drawerSheetContext.textContent = TAB_CONTEXT_LABELS[tab] || tab;
      }
    }

    function setTab(tab) {
      activeTab = tab;
      syncTabControls(tab);
      renderDrawer();
    }

    function isUtilityMenuOpen() {
      return utilityMenuOpen;
    }

    function closeUtilityMenu() {
      utilityMenuOpen = false;
      if (els.topbarUtilityPopover) {
        els.topbarUtilityPopover.classList.remove('open');
      }
      if (els.topbarMenuBtn) {
        els.topbarMenuBtn.setAttribute('aria-expanded', 'false');
      }
    }

    function openUtilityMenu() {
      if (mobileLegendOpen) closeMobileLegend();
      utilityMenuOpen = true;
      if (els.topbarUtilityPopover) {
        els.topbarUtilityPopover.classList.add('open');
      }
      if (els.topbarMenuBtn) {
        els.topbarMenuBtn.setAttribute('aria-expanded', 'true');
      }
    }

    function toggleUtilityMenu() {
      if (utilityMenuOpen) closeUtilityMenu();
      else openUtilityMenu();
    }

    function isMobileLegendOpen() {
      return mobileLegendOpen;
    }

    function closeMobileLegend() {
      mobileLegendOpen = false;
      if (els.legendWrap) {
        els.legendWrap.classList.remove('open');
      }
      if (els.legendToggleBtn) {
        els.legendToggleBtn.setAttribute('aria-expanded', 'false');
      }
    }

    function toggleMobileLegend() {
      if (mobileLegendOpen) {
        closeMobileLegend();
      } else {
        if (utilityMenuOpen) closeUtilityMenu();
        mobileLegendOpen = true;
        if (els.legendWrap) {
          els.legendWrap.classList.add('open');
        }
        if (els.legendToggleBtn) {
          els.legendToggleBtn.setAttribute('aria-expanded', 'true');
        }
      }
    }

    function getLayoutMode() {
      return layoutMode;
    }

    function setLayoutMode(mode) {
      const next = mode === 'map' || mode === 'drawer' ? mode : 'split';
      const ws = els.workspace || document.getElementById('workspace') || document.querySelector('.workspace');
      const hadExpectedClass = ws ? ws.classList.contains('mode-' + next) : true;
      const changed = next !== layoutMode || !hadExpectedClass;

      layoutMode = next;
      if (ws) {
        ws.classList.remove('mode-split', 'mode-map', 'mode-drawer', 'map-expanded');
        ws.classList.add('mode-' + next);
      }

      document.querySelectorAll('.view-switch-btn').forEach(function (btn) {
        const isActive = btn.getAttribute('data-layout') === next;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });

      if (els.expandMapBtn) {
        const isMap = next === 'map';
        els.expandMapBtn.textContent = isMap ? 'Show Panel' : 'Expand Map';
        els.expandMapBtn.setAttribute('aria-pressed', isMap ? 'true' : 'false');
      }

      if (changed) {
        window.dispatchEvent(new Event('resize'));
        if (next !== 'drawer') {
          if (layoutFitRaf) cancelAnimationFrame(layoutFitRaf);
          layoutFitRaf = requestAnimationFrame(function () {
            layoutFitRaf = null;
            window.dispatchEvent(new Event('resize'));
            if (fitViewFn) fitViewFn();
          });
        }
      }
    }

    function resetMobileUI() {
      closeUtilityMenu();
      closeMobileLegend();
      lastInspectorKey = '';
      setLayoutMode('split');
    }

    // Bind static controls once
    document.querySelectorAll('.tab-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (KION.Audio) KION.Audio.unlock();
        const nextTab = btn.getAttribute('data-tab');
        if (layoutMode === 'map') {
          setLayoutMode('split');
        }
        setTab(nextTab);
      });
    });

    document.querySelectorAll('.view-switch-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (KION.Audio) KION.Audio.unlock();
        const targetLayout = btn.getAttribute('data-layout');
        if (targetLayout) setLayoutMode(targetLayout);
      });
    });

    if (els.topbarMenuBtn) {
      els.topbarMenuBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (KION.Audio) KION.Audio.unlock();
        toggleUtilityMenu();
      });
    }

    if (els.legendToggleBtn) {
      els.legendToggleBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleMobileLegend();
      });
    }

    document.addEventListener('click', function (e) {
      if (utilityMenuOpen && els.topbarUtilityPopover && els.topbarMenuBtn) {
        if (!els.topbarUtilityPopover.contains(e.target) && !els.topbarMenuBtn.contains(e.target)) {
          closeUtilityMenu();
        }
      }
      if (mobileLegendOpen && els.legendWrap) {
        if (!els.legendWrap.contains(e.target)) {
          closeMobileLegend();
        }
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (utilityMenuOpen) closeUtilityMenu();
        if (mobileLegendOpen) closeMobileLegend();
      }
    });

    document.querySelectorAll('.speed-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (KION.Audio) KION.Audio.unlock();
        const state = getState();
        const spd = Number(btn.getAttribute('data-speed'));
        state.speed = spd;
        updateSpeedButtons(spd);
      });
    });

    if (els.muteBtn) {
      els.muteBtn.addEventListener('click', function () {
        if (KION.Audio) {
          const muted = KION.Audio.toggleMute();
          const label = muted ? 'Sound: OFF' : 'Sound: ON';
          els.muteBtn.textContent = label;
          const startMute = document.getElementById('btn-start-mute');
          if (startMute) startMute.textContent = label;
        }
      });
      if (KION.Audio) {
        els.muteBtn.textContent = KION.Audio.isMuted() ? 'Sound: OFF' : 'Sound: ON';
      }
    }

    const fitBtn = document.getElementById('btn-fit-view');
    if (fitBtn) {
      fitBtn.addEventListener('click', function () {
        closeUtilityMenu();
        if (fitViewFn) fitViewFn();
      });
    }

    const zoomInBtn = document.getElementById('btn-zoom-in');
    if (zoomInBtn) {
      zoomInBtn.addEventListener('click', function () {
        if (zoomFn) zoomFn(1.22);
      });
    }

    const zoomOutBtn = document.getElementById('btn-zoom-out');
    if (zoomOutBtn) {
      zoomOutBtn.addEventListener('click', function () {
        if (zoomFn) zoomFn(0.82);
      });
    }

    if (els.expandMapBtn) {
      els.expandMapBtn.addEventListener('click', function () {
        setLayoutMode(layoutMode === 'map' ? 'split' : 'map');
      });
    }

    const newGameBtn = document.getElementById('btn-new-game');
    if (newGameBtn) {
      newGameBtn.addEventListener('click', function () {
        closeUtilityMenu();
        if (resetGameFn) resetGameFn();
      });
    }

    const dismissTutBtn = document.getElementById('btn-dismiss-tutorial');
    if (dismissTutBtn) {
      dismissTutBtn.addEventListener('click', function () {
        const state = getState();
        state.tutorialDismissed = true;
        updateOverlays();
      });
    }

    function updateSpeedButtons(speed) {
      document.querySelectorAll('.speed-btn').forEach(function (btn) {
        btn.classList.toggle('active', Number(btn.getAttribute('data-speed')) === speed);
      });
    }

    function checkContractReadiness(state, tpl) {
      const reasons = [];
      const hasLoadTruck = state.trucks.some(function (t) {
        return t.maxLoad >= tpl.requiredMinLoad && t.status !== 'BROKEN';
      });
      if (!hasLoadTruck) {
        reasons.push('Needs ' + tpl.requiredMinLoad.toFixed(1) + 't+ truck');
      }
      if (tpl.cargoType === 'HEAVY') {
        const hasWide = state.bays.some(function (b) { return b.type === 'WIDE'; });
        const hasWideTruck = state.trucks.some(function (t) {
          return t.maxLoad >= 3.5 && t.access.indexOf('WIDE') !== -1;
        });
        if (!hasWide) reasons.push('Needs Wide-Aisle Rack');
        if (!hasWideTruck) reasons.push('Needs Linde E35 HL (4.0t)');
      } else if (tpl.requiredRackAccess.indexOf('HIGHBAY') !== -1 && tpl.tierReq >= 2) {
        const hasUpperRack = state.bays.some(function (b) {
          return b.type === 'HIGHBAY' || b.type === 'VNA' || b.type === 'WIDE';
        });
        const hasReachOrWide = state.trucks.some(function (t) {
          return (
            t.access.indexOf('HIGHBAY') !== -1 ||
            t.access.indexOf('VNA') !== -1 ||
            t.access.indexOf('WIDE') !== -1
          );
        });
        if (!hasUpperRack) reasons.push('Needs Rack Bay');
        if (!hasReachOrWide) reasons.push('Needs Counterbalance or Reach Truck');
      }
      return reasons;
    }

    function renderShop(state, container) {
      const header = document.createElement('div');
      header.className = 'section-header';
      header.innerHTML = '<h2 class="section-title">KION Multi-Brand Dealership</h2>';
      container.appendChild(header);

      const filterRow = document.createElement('div');
      filterRow.className = 'filter-row';
      const filters = [
        { id: 'ALL', label: 'All Models' },
        { id: 'BAOLI', label: 'Baoli' },
        { id: 'STILL', label: 'STILL' },
        { id: 'LINDE', label: 'Linde MH' },
        { id: 'DEMATIC', label: 'iGo AGVs' }
      ];
      filters.forEach(function (f) {
        const btn = document.createElement('button');
        btn.className = 'chip-btn' + (brandFilter === f.id ? ' active' : '');
        btn.textContent = f.label;
        btn.addEventListener('click', function () {
          brandFilter = f.id;
          renderDrawer();
        });
        filterRow.appendChild(btn);
      });
      container.appendChild(filterRow);

      const list = KION.DATA.EQUIPMENT_CATALOG.filter(function (m) {
        return brandFilter === 'ALL' || m.brand === brandFilter;
      });

      list.forEach(function (m) {
        const brand = KION.DATA.BRANDS[m.brand];
        const tierLocked = m.tierReq > state.careerTier;
        const techLocked = m.requiresTech && !(state.tech && state.tech[m.requiresTech]);
        const locked = tierLocked || techLocked;
        const leaseDown = Math.round(m.buyPrice * 0.15);

        const card = document.createElement('div');
        card.className = 'item-card' + (locked ? ' locked' : '');

        const accessText = m.access
          .map(function (a) {
            return a === 'GROUND' ? 'Gnd' : a === 'WIDE' ? 'Wide' : a === 'HIGHBAY' ? 'HighBay' : 'VNA';
          })
          .join('·');

        card.innerHTML =
          '<div class="card-top">' +
            '<div class="card-title-group">' +
              '<div class="card-title">' + m.name + '</div>' +
              '<div class="card-subtitle">' + m.category + (m.batchSize > 1 ? ' · Batch ×' + m.batchSize : '') + '</div>' +
            '</div>' +
            '<span class="brand-tag" style="background:' + brand.color + '">' + brand.name + '</span>' +
          '</div>' +
          '<div class="specs-grid">' +
            '<div class="spec-cell"><span class="spec-k">Capacity</span><span class="spec-v">' + m.maxLoad.toFixed(1) + ' t</span></div>' +
            '<div class="spec-cell"><span class="spec-k">Speed</span><span class="spec-v">' + m.speed.toFixed(1) + ' t/s</span></div>' +
            '<div class="spec-cell"><span class="spec-k">Access</span><span class="spec-v">' + accessText + '</span></div>' +
            '<div class="spec-cell"><span class="spec-k">Battery</span><span class="spec-v">' + (m.batteryType === 'LIION' ? 'Li-Ion' : 'Lead') + '</span></div>' +
            '<div class="spec-cell"><span class="spec-k">Operator</span><span class="spec-v">' + (m.wagePerDay === 0 ? '€0 AGV' : '€' + m.wagePerDay + '/d') + '</span></div>' +
            '<div class="spec-cell"><span class="spec-k">Lease</span><span class="spec-v">€' + m.leasePerDay + '/d</span></div>' +
          '</div>' +
          '<p class="card-desc">' + m.summary + '</p>';

        const actions = document.createElement('div');
        actions.className = 'card-actions card-actions-shop';

        if (locked) {
          const lockLabel = document.createElement('span');
          lockLabel.className = 'readiness-badge warn';
          lockLabel.textContent = tierLocked
            ? 'Unlocks at Career Tier ' + m.tierReq
            : 'Requires Dematic iQ WMS upgrade';
          actions.appendChild(lockLabel);
        } else {
          const buyBtn = document.createElement('button');
          buyBtn.id = 'buy-' + m.id;
          buyBtn.className = 'btn btn-primary btn-sm';
          buyBtn.textContent = 'Buy ' + fmtEuro(m.buyPrice);
          buyBtn.disabled = state.cash < m.buyPrice;
          buyBtn.addEventListener('click', function () {
            const res = KION.Sim.acquireEquipment(state, m.id, 'BUY');
            if (!res.ok) showToast(res.reason);
            else renderAll();
          });

          const leaseBtn = document.createElement('button');
          leaseBtn.id = 'lease-' + m.id;
          leaseBtn.className = 'btn btn-secondary btn-sm';
          leaseBtn.textContent = 'Lease ' + fmtEuro(leaseDown) + ' down';
          leaseBtn.disabled = state.cash < leaseDown;
          leaseBtn.addEventListener('click', function () {
            const res = KION.Sim.acquireEquipment(state, m.id, 'LEASE');
            if (!res.ok) showToast(res.reason);
            else renderAll();
          });

          actions.appendChild(buyBtn);
          actions.appendChild(leaseBtn);
        }

        card.appendChild(actions);
        container.appendChild(card);
      });
    }

    function renderFleet(state, container) {
      const topRow = document.createElement('div');
      topRow.className = 'section-header';
      topRow.innerHTML = '<h2 class="section-title">Active Fleet (' + state.trucks.length + ')</h2>';

      const relayBtn = document.createElement('button');
      const relayTech = state.tech && state.tech['still-nexxt-fleet'];
      relayBtn.className = 'chip-btn' + (state.stagingRelayEnabled ? ' active' : '');
      relayBtn.textContent = 'Staging Relay: ' + (state.stagingRelayEnabled ? 'ON' : 'OFF');
      relayBtn.title = 'Allow ground Pallet Trucks to unload into West Staging for Reach/Counterbalance putaway';
      relayBtn.addEventListener('click', function () {
        state.stagingRelayEnabled = !state.stagingRelayEnabled;
        showToast(
          state.stagingRelayEnabled
            ? 'Staging Relay enabled' + (relayTech ? ' (+15% STILL neXXt efficiency active)' : '')
            : 'Staging Relay disabled'
        );
        renderDrawer();
      });
      topRow.appendChild(relayBtn);
      container.appendChild(topRow);

      if (state.trucks.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'item-card';
        empty.innerHTML =
          '<div class="card-title">No Equipment Yet</div>' +
          '<p class="card-desc">Head to <strong>KION Shop</strong> to buy or lease your first forklift (e.g. Baoli KBE 25 or Linde T20 SP).</p>';
        const goShop = document.createElement('button');
        goShop.className = 'btn btn-primary btn-sm';
        goShop.textContent = 'Open KION Shop';
        goShop.addEventListener('click', function () { setTab('shop'); });
        empty.appendChild(goShop);
        container.appendChild(empty);
        return;
      }

      state.trucks.forEach(function (trk) {
        const brand = KION.DATA.BRANDS[trk.brand];
        const card = document.createElement('div');
        card.className = 'item-card';
        card.setAttribute('data-truck-card', trk.id);

        const tradeVal =
          trk.ownership === 'OWNED'
            ? Math.round(trk.buyPrice * Math.max(0.5, 0.74 - (trk.wear / 100) * 0.24))
            : 0;
        const repairCost = Math.max(250, Math.round(trk.buyPrice * 0.08));

        card.innerHTML =
          '<div class="card-top">' +
            '<div class="card-title-group">' +
              '<div class="card-title">' + trk.name + '</div>' +
              '<div class="card-subtitle">' +
                (trk.ownership === 'OWNED' ? 'Owned' : 'Leased €' + trk.leasePerDay + '/d') +
                ' · <span data-truck-status="' + trk.id + '">' + trk.statusLabel + '</span>' +
              '</div>' +
            '</div>' +
            '<span class="brand-tag" style="background:' + brand.color + '">' + brand.name + '</span>' +
          '</div>' +
          '<div class="progress-row">' +
            '<div class="progress-labels"><span>Battery (' + (trk.batteryType === 'LIION' ? 'Li-Ion' : 'Lead') + ')</span><span data-truck-batt-txt="' + trk.id + '">' + Math.round(trk.battery) + '%</span></div>' +
            '<div class="bar-track"><div class="bar-fill" data-truck-batt-bar="' + trk.id + '" style="width:' + Math.round(trk.battery) + '%;background:' + (trk.battery < 25 ? '#ef4444' : '#10b981') + '"></div></div>' +
          '</div>' +
          '<div class="progress-row">' +
            '<div class="progress-labels"><span>Mechanical Wear</span><span data-truck-wear-txt="' + trk.id + '">' + Math.round(trk.wear) + '%</span></div>' +
            '<div class="bar-track"><div class="bar-fill" data-truck-wear-bar="' + trk.id + '" style="width:' + Math.round(trk.wear) + '%;background:' + (trk.wear > 70 ? '#ef4444' : '#f59e0b') + '"></div></div>' +
          '</div>';

        const actions = document.createElement('div');
        actions.className = 'card-actions card-actions-fleet';

        const roleSelect = document.createElement('select');
        roleSelect.className = 'role-select';
        [
          ['AUTO', 'Role: Auto'],
          ['INBOUND', 'Inbound & Cross-Dock'],
          ['RACKING', 'Putaway & Racking'],
          ['OUTBOUND', 'Outbound Picking']
        ].forEach(function (opt) {
          const o = document.createElement('option');
          o.value = opt[0];
          o.textContent = opt[1];
          if (trk.role === opt[0]) o.selected = true;
          roleSelect.appendChild(o);
        });
        roleSelect.addEventListener('change', function () {
          KION.Sim.setTruckRole(state, trk.id, roleSelect.value);
        });

        const svcBtn = document.createElement('button');
        svcBtn.setAttribute('data-svc-btn', trk.id);
        svcBtn.className = 'btn btn-sm ' + (trk.serviceContract ? 'btn-success' : '');
        svcBtn.textContent = trk.serviceContract ? 'KION Service: ON' : 'Service €110/d';
        svcBtn.addEventListener('click', function () {
          KION.Sim.toggleServiceContract(state, trk.id);
          renderDrawer();
        });

        const repBtn = document.createElement('button');
        repBtn.className = 'btn btn-sm';
        repBtn.textContent = 'Repair ' + fmtEuro(repairCost);
        repBtn.disabled = trk.wear < 5 && trk.status !== 'BROKEN';
        repBtn.addEventListener('click', function () {
          const res = KION.Sim.repairTruck(state, trk.id);
          if (!res.ok) showToast(res.reason);
          else renderAll();
        });

        const sellBtn = document.createElement('button');
        sellBtn.className = 'btn btn-sm';
        sellBtn.textContent = trk.ownership === 'OWNED' ? 'Sell ' + fmtEuro(tradeVal) : 'Return Lease';
        sellBtn.addEventListener('click', function () {
          KION.Sim.sellOrReturnTruck(state, trk.id);
          renderAll();
        });

        actions.appendChild(roleSelect);
        actions.appendChild(svcBtn);
        actions.appendChild(repBtn);
        actions.appendChild(sellBtn);
        card.appendChild(actions);
        container.appendChild(card);
      });
    }

    function renderContracts(state, container) {
      // 1. Live Docked Trailers
      const dockHeader = document.createElement('div');
      dockHeader.className = 'section-header';
      dockHeader.innerHTML =
        '<h2 class="section-title">Live Docks & Queue</h2>' +
        '<span class="card-subtitle">Queue In: ' + state.trailerQueueIn.length + ' · Out: ' + state.trailerQueueOut.length + '</span>';
      container.appendChild(dockHeader);

      let anyDockTrailer = false;
      state.docksIn.concat(state.docksOut).forEach(function (d) {
        if (!d.built || !d.trailer) return;
        anyDockTrailer = true;
        const tr = d.trailer;
        const isIn = d.id.indexOf('IN-') === 0;
        const cur = isIn ? tr.totalPallets - tr.pallets.length : tr.loadedPallets.length;
        const tot = isIn ? tr.totalPallets : tr.requestedCount;
        const timer = isIn ? tr.demurrageTimer : tr.slaTimer;
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML =
          '<div class="card-top">' +
            '<div class="card-title">' + d.id + ' · ' + tr.label + '</div>' +
            '<span class="readiness-badge ' + (timer <= 1.5 ? 'warn' : 'ok') + '" data-trailer-timer="' + tr.id + '">' +
              (timer > 0 ? timer.toFixed(1) + 'h left' : 'LATE!') +
            '</span>' +
          '</div>' +
          '<div class="progress-row">' +
            '<div class="progress-labels"><span>' + (isIn ? 'Unloaded' : 'Loaded') + '</span><span data-trailer-count="' + tr.id + '">' + cur + '/' + tot + ' pallets</span></div>' +
            '<div class="bar-track"><div class="bar-fill" data-trailer-bar="' + tr.id + '" style="width:' + Math.round((cur / Math.max(1, tot)) * 100) + '%;background:' + KION.DATA.CARGO_TYPES[tr.cargoType].color + '"></div></div>' +
          '</div>';
        container.appendChild(card);
      });
      if (!anyDockTrailer) {
        const none = document.createElement('div');
        none.className = 'feed-item';
        none.textContent = 'No trailers currently docked. Sign a 3PL contract or accept a Spot Cross-Dock below.';
        container.appendChild(none);
      }

      // 2. Active 3PL Contracts
      if (state.activeContracts.length > 0) {
        const actH = document.createElement('div');
        actH.className = 'section-header';
        actH.innerHTML = '<h2 class="section-title">Active 3PL Contracts (' + state.activeContracts.length + '/4)</h2>';
        container.appendChild(actH);

        state.activeContracts.forEach(function (c) {
          const cargo = KION.DATA.CARGO_TYPES[c.cargoType];
          const card = document.createElement('div');
          card.className = 'item-card';
          card.innerHTML =
            '<div class="card-top">' +
              '<div class="card-title-group">' +
                '<div class="card-title">' + c.title + '</div>' +
                '<div class="card-subtitle">' + c.client + ' · ' + c.remainingDays.toFixed(1) + 'd remaining</div>' +
              '</div>' +
              '<span class="brand-tag" style="background:' + cargo.color + '">' + cargo.shortName + '</span>' +
            '</div>' +
            '<div class="specs-grid">' +
              '<div class="spec-cell"><span class="spec-k">Pallet Fee</span><span class="spec-v">' + fmtEuro(c.payoutPerPallet) + '</span></div>' +
              '<div class="spec-cell"><span class="spec-k">Retainer</span><span class="spec-v">' + fmtEuro(c.dailyRetainer) + '/d</span></div>' +
              '<div class="spec-cell"><span class="spec-k">Earned</span><span class="spec-v">' + fmtEuro(c.revenueEarned) + '</span></div>' +
            '</div>';
          const act = document.createElement('div');
          act.className = 'card-actions';
          const endBtn = document.createElement('button');
          endBtn.className = 'btn btn-sm';
          endBtn.textContent = 'End Contract';
          endBtn.addEventListener('click', function () {
            KION.Sim.cancelContract(state, c.id);
            renderDrawer();
          });
          act.appendChild(endBtn);
          card.appendChild(act);
          container.appendChild(card);
        });
      }

      // 3. Urgent Spot Cross-Dock Orders
      const spotH = document.createElement('div');
      spotH.className = 'section-header';
      spotH.innerHTML = '<h2 class="section-title">Spot Cross-Dock Orders</h2>';
      container.appendChild(spotH);

      state.availableSpotOrders.forEach(function (sp) {
        const cargo = KION.DATA.CARGO_TYPES[sp.cargoType];
        const canLift = state.trucks.some(function (t) {
          return t.maxLoad >= cargo.weight && t.status !== 'BROKEN';
        });
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML =
          '<div class="card-top">' +
            '<div class="card-title-group">' +
              '<div class="card-title">' + sp.title + '</div>' +
              '<div class="card-subtitle">Direct In->Out · SLA ' + sp.slaHours.toFixed(1) + 'h · Expires ' + sp.expiresInHours.toFixed(1) + 'h</div>' +
            '</div>' +
            '<span class="brand-tag" style="background:' + cargo.color + '">' + cargo.weight.toFixed(1) + 't</span>' +
          '</div>' +
          '<div class="card-actions">' +
            '<span class="readiness-badge ' + (canLift ? 'ok' : 'warn') + '">' +
              (canLift ? 'Fleet Ready · Pay ' + fmtEuro(sp.payout) + ' (+' + fmtEuro(sp.bonus) + ' SLA)' : 'Needs ' + cargo.weight.toFixed(1) + 't Forklift') +
            '</span>' +
          '</div>';
        const btn = document.createElement('button');
        btn.id = 'accept-spot-' + sp.id;
        btn.className = 'btn btn-success btn-sm';
        btn.textContent = 'Accept Cross-Dock';
        btn.disabled = !canLift;
        btn.addEventListener('click', function () {
          const res = KION.Sim.acceptSpotOrder(state, sp.id);
          if (!res.ok) showToast(res.reason);
          else renderAll();
        });
        card.querySelector('.card-actions').appendChild(btn);
        container.appendChild(card);
      });

      // 4. Signable 3PL Contracts
      const tplH = document.createElement('div');
      tplH.className = 'section-header';
      tplH.innerHTML = '<h2 class="section-title">Available 3PL Client Contracts</h2>';
      container.appendChild(tplH);

      KION.DATA.CONTRACT_TEMPLATES.forEach(function (tpl) {
        const isSigned = state.activeContracts.some(function (c) { return c.templateId === tpl.id; });
        if (isSigned) return;
        const locked = tpl.tierReq > state.careerTier;
        const cargo = KION.DATA.CARGO_TYPES[tpl.cargoType];
        const missing = checkContractReadiness(state, tpl);

        const card = document.createElement('div');
        card.className = 'item-card' + (locked ? ' locked' : '');
        card.innerHTML =
          '<div class="card-top">' +
            '<div class="card-title-group">' +
              '<div class="card-title">' + tpl.title + '</div>' +
              '<div class="card-subtitle">' + tpl.client + ' · ' + tpl.durationDays + ' days</div>' +
            '</div>' +
            '<span class="brand-tag" style="background:' + cargo.color + '">' + cargo.shortName + ' ' + cargo.weight + 't</span>' +
          '</div>' +
          '<div class="specs-grid">' +
            '<div class="spec-cell"><span class="spec-k">Per Pallet</span><span class="spec-v">' + fmtEuro(tpl.payoutPerPallet) + '</span></div>' +
            '<div class="spec-cell"><span class="spec-k">SLA Bonus</span><span class="spec-v">+' + Math.round(tpl.slaBonusRate * 100) + '%</span></div>' +
            '<div class="spec-cell"><span class="spec-k">Retainer</span><span class="spec-v">' + fmtEuro(tpl.dailyRetainer) + '/d</span></div>' +
          '</div>' +
          '<p class="card-desc">' + tpl.desc + '</p>';

        const act = document.createElement('div');
        act.className = 'card-actions';

        if (locked) {
          const b = document.createElement('span');
          b.className = 'readiness-badge warn';
          b.textContent = 'Unlocks at Tier ' + tpl.tierReq;
          act.appendChild(b);
        } else {
          const badge = document.createElement('span');
          badge.className = 'readiness-badge ' + (missing.length === 0 ? 'ok' : 'warn');
          badge.textContent = missing.length === 0 ? 'Equipment Ready' : missing[0];

          const signBtn = document.createElement('button');
          signBtn.id = 'sign-' + tpl.id;
          signBtn.className = 'btn btn-primary btn-sm';
          signBtn.textContent = 'Sign Contract';
          signBtn.disabled = state.activeContracts.length >= 4;
          signBtn.addEventListener('click', function () {
            const res = KION.Sim.signContract(state, tpl.id);
            if (!res.ok) showToast(res.reason);
            else renderAll();
          });
          act.appendChild(badge);
          act.appendChild(signBtn);
        }

        card.appendChild(act);
        container.appendChild(card);
      });
    }

    function renderFacility(state, container) {
      // 1. Storage Rack Bays
      const bayH = document.createElement('div');
      bayH.className = 'section-header';
      bayH.innerHTML = '<h2 class="section-title">Modular Rack Bays (A1–B4)</h2>';
      container.appendChild(bayH);

      state.bays.forEach(function (bay) {
        let used = 0;
        let cap = 0;
        if (bay.type) {
          bay.cells.forEach(function (c) {
            c.slots.forEach(function (s) {
              cap += 1;
              if (s.pallet) used += 1;
            });
          });
        }
        const curSpec = bay.type ? KION.DATA.RACK_TYPES[bay.type] : null;
        const refund = curSpec ? Math.round(curSpec.cost * 0.4) : 0;

        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML =
          '<div class="card-top">' +
            '<div class="card-title-group">' +
              '<div class="card-title">' + bay.label + '</div>' +
              '<div class="card-subtitle">' + (curSpec ? curSpec.name + ' (' + used + '/' + cap + ' used)' : 'Empty Floor Slot') + '</div>' +
            '</div>' +
            (curSpec ? '<span class="brand-tag" style="background:' + curSpec.color + '">' + curSpec.shortName + '</span>' : '<span class="card-subtitle">Open</span>') +
          '</div>';

        const act = document.createElement('div');
        act.className = 'card-actions card-actions-racks';

        ['WIDE', 'HIGHBAY', 'VNA'].forEach(function (typeKey) {
          const spec = KION.DATA.RACK_TYPES[typeKey];
          const netCost = spec.cost - refund;
          const btn = document.createElement('button');
          btn.id = 'build-' + bay.id + '-' + typeKey;
          btn.className = 'btn btn-sm ' + (bay.type === typeKey ? 'btn-success' : '');
          if (bay.type === typeKey) {
            btn.textContent = spec.shortName + ' Active';
            btn.disabled = true;
          } else if (spec.tierReq > state.careerTier) {
            btn.textContent = spec.shortName + ' (T' + spec.tierReq + ')';
            btn.disabled = true;
          } else {
            btn.textContent = spec.shortName + ' ' + fmtEuro(netCost);
            btn.disabled = state.cash < netCost || used > 0;
            btn.addEventListener('click', function () {
              const res = KION.Sim.buildOrUpgradeRackBay(state, bay.id, typeKey);
              if (!res.ok) showToast(res.reason);
              else renderAll();
            });
          }
          act.appendChild(btn);
        });

        card.appendChild(act);
        container.appendChild(card);
      });

      // 2. Docks
      const dockH = document.createElement('div');
      dockH.className = 'section-header';
      dockH.innerHTML = '<h2 class="section-title">Inbound & Outbound Docks</h2>';
      container.appendChild(dockH);

      state.docksIn.forEach(function (d) {
        const card = document.createElement('div');
        card.className = 'item-card';
        const act = document.createElement('div');
        act.className = 'card-actions';
        act.innerHTML = '<div><strong>' + d.label + '</strong><div class="card-subtitle">' + (d.built ? 'Operational' : 'Locked Dock Gate') + '</div></div>';
        if (!d.built) {
          const btn = document.createElement('button');
          btn.className = 'btn btn-primary btn-sm';
          btn.textContent = d.tierReq > state.careerTier ? 'Tier ' + d.tierReq : 'Unlock €12,000';
          btn.disabled = d.tierReq > state.careerTier || state.cash < 12000;
          btn.addEventListener('click', function () {
            const res = KION.Sim.unlockDock(state, 'IN', d.id);
            if (!res.ok) showToast(res.reason);
            else renderAll();
          });
          act.appendChild(btn);
        } else {
          const badge = document.createElement('span');
          badge.className = 'readiness-badge ok';
          badge.textContent = 'Active';
          act.appendChild(badge);
        }
        card.appendChild(act);
        container.appendChild(card);
      });

      state.docksOut.forEach(function (d) {
        const card = document.createElement('div');
        card.className = 'item-card';
        const act = document.createElement('div');
        act.className = 'card-actions';
        act.innerHTML = '<div><strong>' + d.label + '</strong><div class="card-subtitle">' + (d.built ? 'Operational' : 'Locked Shipping Gate') + '</div></div>';
        if (!d.built) {
          const btn = document.createElement('button');
          btn.className = 'btn btn-primary btn-sm';
          btn.textContent = d.tierReq > state.careerTier ? 'Tier ' + d.tierReq : 'Unlock €12,000';
          btn.disabled = d.tierReq > state.careerTier || state.cash < 12000;
          btn.addEventListener('click', function () {
            const res = KION.Sim.unlockDock(state, 'OUT', d.id);
            if (!res.ok) showToast(res.reason);
            else renderAll();
          });
          act.appendChild(btn);
        } else {
          const badge = document.createElement('span');
          badge.className = 'readiness-badge ok';
          badge.textContent = 'Active';
          act.appendChild(badge);
        }
        card.appendChild(act);
        container.appendChild(card);
      });

      // 3. Charger Banks
      const chgH = document.createElement('div');
      chgH.className = 'section-header';
      chgH.innerHTML = '<h2 class="section-title">Charging Banks (CHG-1..4)</h2>';
      container.appendChild(chgH);

      state.chargers.forEach(function (chg) {
        const curSpec = chg.type ? KION.DATA.CHARGER_TYPES[chg.type] : null;
        const refund = curSpec ? Math.round(curSpec.cost * 0.4) : 0;
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML =
          '<div class="card-top">' +
            '<div class="card-title-group">' +
              '<div class="card-title">' + chg.label + '</div>' +
              '<div class="card-subtitle">' + (curSpec ? curSpec.name + ' (3 ports)' : 'Empty Charger Pad') + '</div>' +
            '</div>' +
          '</div>';
        const act = document.createElement('div');
        act.className = 'card-actions card-actions-racks';

        ['LEAD', 'LIION'].forEach(function (key) {
          const spec = KION.DATA.CHARGER_TYPES[key];
          const netCost = spec.cost - refund;
          const btn = document.createElement('button');
          btn.className = 'btn btn-sm ' + (chg.type === key ? 'btn-success' : '');
          if (chg.type === key) {
            btn.textContent = spec.shortName + ' Active';
            btn.disabled = true;
          } else if (spec.tierReq > state.careerTier) {
            btn.textContent = spec.shortName + ' (T' + spec.tierReq + ')';
            btn.disabled = true;
          } else {
            btn.textContent = spec.shortName + ' ' + fmtEuro(netCost);
            btn.disabled = state.cash < netCost;
            btn.addEventListener('click', function () {
              const res = KION.Sim.buildChargerBay(state, chg.id, key);
              if (!res.ok) showToast(res.reason);
              else renderAll();
            });
          }
          act.appendChild(btn);
        });
        card.appendChild(act);
        container.appendChild(card);
      });
    }

    function renderTechAndLedger(state, container) {
      // 1. KION Tech Tree
      const techH = document.createElement('div');
      techH.className = 'section-header';
      techH.innerHTML = '<h2 class="section-title">KION Intralogistics Software & Tech</h2>';
      container.appendChild(techH);

      KION.DATA.TECH_UPGRADES.forEach(function (t) {
        const active = Boolean(state.tech && state.tech[t.id]);
        const locked = t.tierReq > state.careerTier;
        const brand = KION.DATA.BRANDS[t.brand];
        const card = document.createElement('div');
        card.className = 'item-card' + (locked && !active ? ' locked' : '');
        card.innerHTML =
          '<div class="card-top">' +
            '<div class="card-title-group">' +
              '<div class="card-title">' + t.name + '</div>' +
              '<div class="card-subtitle">' + (active ? 'Installed & Active' : 'Tier ' + t.tierReq + ' Upgrade') + '</div>' +
            '</div>' +
            '<span class="brand-tag" style="background:' + brand.color + '">' + brand.name + '</span>' +
          '</div>' +
          '<p class="card-desc">' + t.desc + '</p>';

        const act = document.createElement('div');
        act.className = 'card-actions';
        if (active) {
          const ok = document.createElement('span');
          ok.className = 'readiness-badge ok';
          ok.textContent = 'Active';
          act.appendChild(ok);
        } else {
          const btn = document.createElement('button');
          btn.id = 'tech-' + t.id;
          btn.className = 'btn btn-primary btn-sm';
          btn.textContent = locked ? 'Requires Tier ' + t.tierReq : 'Deploy ' + fmtEuro(t.cost);
          btn.disabled = locked || state.cash < t.cost;
          btn.addEventListener('click', function () {
            const res = KION.Sim.purchaseTech(state, t.id);
            if (!res.ok) showToast(res.reason);
            else renderAll();
          });
          act.appendChild(btn);
        }
        card.appendChild(act);
        container.appendChild(card);
      });

      // 2. P&L Financial Ledger
      const pnlH = document.createElement('div');
      pnlH.className = 'section-header';
      pnlH.innerHTML = '<h2 class="section-title">Financial Ledger (Today vs. Total)</h2>';
      container.appendChild(pnlH);

      const d = state.dailyLedger;
      const tot = state.totalLedger;
      const pnlCard = document.createElement('div');
      pnlCard.className = 'item-card';
      pnlCard.innerHTML =
        '<table class="ledger-table">' +
          '<tr><td>3PL & Handling Revenue</td><td>' + fmtEuro(d.contractRevenue + d.retainerRevenue) + ' / ' + fmtEuro(tot.contractRevenue + tot.retainerRevenue) + '</td></tr>' +
          '<tr><td>Cross-Dock & Storage</td><td>' + fmtEuro(d.spotRevenue + d.storageRevenue) + ' / ' + fmtEuro(tot.spotRevenue + tot.storageRevenue) + '</td></tr>' +
          '<tr><td>SLA & Safety Bonuses</td><td>' + fmtEuro(d.slaBonuses) + ' / ' + fmtEuro(tot.slaBonuses) + '</td></tr>' +
          '<tr><td>Operator Wages</td><td>-' + fmtEuro(d.wages) + ' / -' + fmtEuro(tot.wages) + '</td></tr>' +
          '<tr><td>Leases, Service & Power</td><td>-' + fmtEuro(d.leases + d.serviceFees + d.electricity) + ' / -' + fmtEuro(tot.leases + tot.serviceFees + tot.electricity) + '</td></tr>' +
          '<tr><td>Demurrage & Late Penalties</td><td>-' + fmtEuro(d.penalties) + ' / -' + fmtEuro(tot.penalties) + '</td></tr>' +
          '<tr class="ledger-total"><td>Operating Profit (Day / Career)</td><td>' + fmtEuro(KION.Sim.ledgerOperatingProfit(d)) + ' / ' + fmtEuro(state.cumulativeOperatingProfit) + '</td></tr>' +
          '<tr><td>CapEx Invested (Fleet & Racks)</td><td>' + fmtEuro(tot.capex) + '</td></tr>' +
        '</table>';
      container.appendChild(pnlCard);

      // 3. Career Roadmap
      const tierH = document.createElement('div');
      tierH.className = 'section-header';
      tierH.innerHTML = '<h2 class="section-title">Career Progression</h2>';
      container.appendChild(tierH);

      KION.DATA.CAREER_TIERS.forEach(function (t) {
        const unlocked = state.careerTier >= t.tier;
        const row = document.createElement('div');
        row.className = 'feed-item ' + (unlocked ? 'success' : '');
        row.innerHTML =
          '<strong>Tier ' + t.tier + ': ' + t.name + '</strong>' +
          (unlocked ? ' (Unlocked)' : ' — Need ' + fmtEuro(t.reqCumProfit) + ' Career Profit & ' + t.reqOrdersCompleted + ' Orders') +
          '<br><span style="opacity:0.85">' + t.unlocksText + '</span>';
        container.appendChild(row);
      });

      // 4. Activity Log
      const logH = document.createElement('div');
      logH.className = 'section-header';
      logH.innerHTML = '<h2 class="section-title">Control-Tower Log</h2>';
      container.appendChild(logH);

      const feed = document.createElement('div');
      feed.className = 'feed-list';
      state.notifications.slice(0, 8).forEach(function (n) {
        const item = document.createElement('div');
        item.className = 'feed-item ' + n.tone;
        item.textContent = '[' + fmtClock(n.day, n.hour) + '] ' + n.text;
        feed.appendChild(item);
      });
      container.appendChild(feed);
    }

    function renderDrawer() {
      const state = getState();
      const body = els.drawerBody;
      if (!body) return;
      const scrollY = body.scrollTop;
      body.innerHTML = '';

      if (activeTab === 'shop') renderShop(state, body);
      else if (activeTab === 'fleet') renderFleet(state, body);
      else if (activeTab === 'contracts') renderContracts(state, body);
      else if (activeTab === 'facility') renderFacility(state, body);
      else renderTechAndLedger(state, body);

      body.scrollTop = scrollY;
      state.uiDirty = false;
    }

    function updateTelemetry() {
      const state = getState();
      const storage = KION.Sim.getStorageStats(state);
      const dayProfit = KION.Sim.ledgerOperatingProfit(state.dailyLedger);

      if (els.cash) {
        els.cash.textContent = fmtEuro(state.cash);
        els.cash.className = 'metric-value ' + (state.cash < 0 ? 'negative' : '');
      }
      if (els.profit) {
        els.profit.textContent = (dayProfit >= 0 ? '+' : '') + fmtEuro(dayProfit);
        els.profit.className = 'metric-value ' + (dayProfit >= 0 ? 'positive' : 'negative');
      }
      if (els.storage) {
        els.storage.textContent = storage.usedSlots + ' / ' + storage.totalSlots;
      }
      if (els.fleet) {
        els.fleet.textContent = String(state.trucks.length);
      }
      if (els.clock) {
        els.clock.textContent = fmtClock(state.day, state.hour);
      }

      const curTierObj = KION.DATA.CAREER_TIERS[state.careerTier - 1];
      const nextTierObj = KION.DATA.CAREER_TIERS[state.careerTier] || null;
      if (els.tierName) {
        els.tierName.textContent = 'T' + state.careerTier + ' · ' + curTierObj.name;
      }
      if (els.tierBar && els.tierPct) {
        if (!nextTierObj) {
          els.tierBar.style.width = '100%';
          els.tierPct.textContent = 'MAX';
        } else {
          const prevReq = curTierObj.reqCumProfit;
          const span = Math.max(1, nextTierObj.reqCumProfit - prevReq);
          const pct = Math.max(0, Math.min(100, ((state.cumulativeOperatingProfit - prevReq) / span) * 100));
          els.tierBar.style.width = Math.round(pct) + '%';
          els.tierPct.textContent = Math.round(pct) + '%';
        }
      }

      updateSpeedButtons(state.speed);

      // Update in-place Fleet & Trailer live bars without rebuilding buttons
      if (activeTab === 'fleet') {
        state.trucks.forEach(function (trk) {
          const stEl = els.drawerBody.querySelector('[data-truck-status="' + trk.id + '"]');
          if (stEl) stEl.textContent = trk.statusLabel;
          const bTxt = els.drawerBody.querySelector('[data-truck-batt-txt="' + trk.id + '"]');
          if (bTxt) bTxt.textContent = Math.round(trk.battery) + '%';
          const bBar = els.drawerBody.querySelector('[data-truck-batt-bar="' + trk.id + '"]');
          if (bBar) {
            bBar.style.width = Math.round(trk.battery) + '%';
            bBar.style.background = trk.battery < 25 ? '#ef4444' : '#10b981';
          }
          const wTxt = els.drawerBody.querySelector('[data-truck-wear-txt="' + trk.id + '"]');
          if (wTxt) wTxt.textContent = Math.round(trk.wear) + '%';
          const wBar = els.drawerBody.querySelector('[data-truck-wear-bar="' + trk.id + '"]');
          if (wBar) {
            wBar.style.width = Math.round(trk.wear) + '%';
            wBar.style.background = trk.wear > 70 ? '#ef4444' : '#f59e0b';
          }
        });
      }

      if (activeTab === 'contracts') {
        state.docksIn.concat(state.docksOut).forEach(function (d) {
          if (!d.built || !d.trailer) return;
          const tr = d.trailer;
          const isIn = d.id.indexOf('IN-') === 0;
          const cur = isIn ? tr.totalPallets - tr.pallets.length : tr.loadedPallets.length;
          const tot = isIn ? tr.totalPallets : tr.requestedCount;
          const timer = isIn ? tr.demurrageTimer : tr.slaTimer;
          const tEl = els.drawerBody.querySelector('[data-trailer-timer="' + tr.id + '"]');
          if (tEl) {
            tEl.textContent = timer > 0 ? timer.toFixed(1) + 'h left' : 'LATE!';
            tEl.className = 'readiness-badge ' + (timer <= 1.5 ? 'warn' : 'ok');
          }
          const cEl = els.drawerBody.querySelector('[data-trailer-count="' + tr.id + '"]');
          if (cEl) cEl.textContent = cur + '/' + tot + ' pallets';
          const barEl = els.drawerBody.querySelector('[data-trailer-bar="' + tr.id + '"]');
          if (barEl) barEl.style.width = Math.round((cur / Math.max(1, tot)) * 100) + '%';
        });
      }
    }

    function buildLeaderboardTableHTML(rows, highlightLatestPlayerId) {
      let html =
        '<table class="ladder-table">' +
          '<thead><tr>' +
            '<th class="col-rank">Rank</th>' +
            '<th class="col-manager">Manager</th>' +
            '<th class="col-hub">Hub Summary</th>' +
            '<th class="col-orders num">Orders</th>' +
            '<th class="col-grade num">Grade</th>' +
            '<th class="col-profit num">7-Day Profit</th>' +
          '</tr></thead><tbody>';

      rows.forEach(function (r, idx) {
        const rank = idx + 1;
        const rankClass = rank <= 3 ? ' rank-' + rank : '';
        const gradeKey = String(r.grade || 'C').toLowerCase().replace('+', 'p');
        const isCurrentRun = highlightLatestPlayerId && r.id === highlightLatestPlayerId;
        const isPlayer = Boolean(r.isPlayer || isCurrentRun);
        const facilityText = r.facility || '';
        const ordersNum = r.orders || 0;
        const subText = (facilityText ? facilityText + ' · ' : '') + ordersNum + ' ord';
        html +=
          '<tr class="' + (isPlayer ? 'ladder-row-player' : '') + '">' +
            '<td class="col-rank"><span class="rank-badge' + rankClass + '">#' + rank + '</span></td>' +
            '<td class="col-manager">' +
              '<div class="ladder-manager-name">' + r.name + (isCurrentRun ? '<span class="player-tag">THIS RUN</span>' : isPlayer ? '<span class="player-tag">YOU</span>' : '') + '</div>' +
              '<div class="ladder-hub-sub">' + subText + '</div>' +
            '</td>' +
            '<td class="col-hub">' + facilityText + '</td>' +
            '<td class="col-orders num">' + ordersNum + '</td>' +
            '<td class="col-grade num"><span class="grade-badge grade-' + gradeKey + '">' + (r.grade || 'C') + '</span></td>' +
            '<td class="col-profit num">' + fmtEuro(r.profit || 0) + '</td>' +
          '</tr>';
      });
      html += '</tbody></table>';
      return html;
    }

    let modalMode = null;
    let shownChallengeId = null;

    function closeModal() {
      modalMode = null;
      if (els.modalBackdrop) els.modalBackdrop.classList.add('hidden');
      const mc = document.getElementById('modal-card');
      if (mc) mc.classList.remove('wide');
    }

    function openLadderModal(isPostChallenge) {
      const state = getState();
      if (!els.modalBackdrop) return;
      const mc = document.getElementById('modal-card');
      if (mc) mc.classList.add('wide');
      modalMode = isPostChallenge ? 'CHALLENGE_END' : 'LADDER';

      const rows = KION.Sim.getLeaderboard();
      const result = state.challengeResult;
      const profit = Math.round(state.cumulativeOperatingProfit || 0);
      const grade = result && result.entry ? result.entry.grade : KION.Sim.computeGrade(profit);
      const rank = result ? result.rank : null;

      els.modalBackdrop.classList.remove('hidden');
      els.modalTitle.textContent = isPostChallenge
        ? '7-Day Executive Challenge Complete!'
        : 'Executive Profit Challenge · Ladder Board';

      let bodyHtml = '';
      if (isPostChallenge) {
        bodyHtml +=
          '<div class="modal-summary-grid">' +
            '<div class="modal-stat-box"><span class="spec-k">Ladder Rank</span><span class="spec-v">#' + (rank || '-') + ' of ' + rows.length + '</span></div>' +
            '<div class="modal-stat-box"><span class="spec-k">Final 7-Day Profit</span><span class="spec-v">' + fmtEuro(profit) + '</span></div>' +
            '<div class="modal-stat-box"><span class="spec-k">Executive Grade</span><span class="spec-v">' + grade + '</span></div>' +
            '<div class="modal-stat-box"><span class="spec-k">Orders / Pallets</span><span class="spec-v">' + state.ordersCompleted + ' / ' + state.palletsMoved + '</span></div>' +
          '</div>' +
          '<div class="modal-rename-row">' +
            '<input type="text" id="modal-callsign-input" class="callsign-input" maxlength="18" value="' + KION.Sim.getPlayerName().replace(/"/g, '&quot;') + '" placeholder="Manager Callsign" />' +
            '<button class="btn btn-sm btn-secondary" id="modal-rename-save">Update Callsign on Ladder</button>' +
          '</div>';
      } else {
        const projectedProfit = fmtEuro(profit);
        bodyHtml +=
          '<p class="card-desc" style="margin-bottom:10px">Current run operating profit: <strong>' + projectedProfit + '</strong> (' + grade + ' pace) · Complete 7 days (Day 8 · 08:00) to post your score.</p>';
      }

      bodyHtml += '<div class="ladder-table-wrap" id="modal-ladder-wrap">' +
        buildLeaderboardTableHTML(rows, result && result.entry ? result.entry.id : null) +
      '</div>';

      els.modalBody.innerHTML = bodyHtml;
      els.modalActions.innerHTML = '';

      if (isPostChallenge) {
        const renameBtn = document.getElementById('modal-rename-save');
        const renameInput = document.getElementById('modal-callsign-input');
        if (renameBtn && renameInput && result && result.entry) {
          renameBtn.addEventListener('click', function () {
            KION.Sim.updateLeaderboardEntryName(result.entry.id, renameInput.value);
            const mainInput = document.getElementById('input-manager-name');
            if (mainInput) mainInput.value = KION.Sim.getPlayerName();
            const wrap = document.getElementById('modal-ladder-wrap');
            if (wrap) wrap.innerHTML = buildLeaderboardTableHTML(KION.Sim.getLeaderboard(), result.entry.id);
            showToast('Updated callsign to ' + KION.Sim.getPlayerName());
          });
        }

        const retryBtn = document.createElement('button');
        retryBtn.className = 'btn btn-primary';
        retryBtn.id = 'modal-challenge-retry';
        retryBtn.textContent = 'Play New 7-Day Challenge';
        retryBtn.addEventListener('click', function () {
          closeModal();
          if (resetGameFn) resetGameFn();
        });

        const endlessBtn = document.createElement('button');
        endlessBtn.className = 'btn btn-success';
        endlessBtn.id = 'modal-challenge-endless';
        endlessBtn.textContent = 'Continue Endless Mode';
        endlessBtn.addEventListener('click', function () {
          state.endlessMode = true;
          state.speed = 1;
          closeModal();
          updateOverlays();
        });

        const menuBtn = document.createElement('button');
        menuBtn.className = 'btn';
        menuBtn.id = 'modal-challenge-menu';
        menuBtn.textContent = 'Main Menu';
        menuBtn.addEventListener('click', function () {
          closeModal();
          if (typeof goMenuCallback === 'function') goMenuCallback();
        });

        els.modalActions.appendChild(retryBtn);
        els.modalActions.appendChild(endlessBtn);
        els.modalActions.appendChild(menuBtn);
      } else {
        const closeBtn = document.createElement('button');
        closeBtn.className = 'btn btn-primary';
        closeBtn.id = 'modal-ladder-close';
        closeBtn.textContent = 'Close';
        closeBtn.addEventListener('click', closeModal);
        els.modalActions.appendChild(closeBtn);
      }
    }

    let goMenuCallback = null;

    const lbBtn = document.getElementById('btn-leaderboard');
    if (lbBtn) {
      lbBtn.addEventListener('click', function () {
        closeUtilityMenu();
        openLadderModal(false);
      });
    }

    function updateOverlays() {
      const state = getState();

      // Mode Pill in topbar
      const modePill = document.getElementById('mode-pill');
      if (modePill) {
        if (state.gameMode === 'TUTORIAL') {
          modePill.textContent = state.tutorialGraduated ? 'ACADEMY · FREE' : 'ACADEMY';
          modePill.className = 'mode-pill academy';
        } else {
          modePill.textContent = state.endlessMode ? 'ENDLESS' : '7-DAY CHALLENGE';
          modePill.className = 'mode-pill challenge';
        }
      }

      // Challenge Countdown & Next Rival Banner
      const chBanner = document.getElementById('challenge-banner');
      if (chBanner) {
        const prevHidden = chBanner.style.display === 'none';
        const showCh = state.gameMode === 'CHALLENGE';
        if (!showCh) {
          chBanner.style.display = 'none';
        } else {
          chBanner.style.display = 'flex';
          const totalH = KION.DATA.CHALLENGE_CONFIG.DURATION_HOURS;
          const remHours = Math.max(0, totalH - (state.totalHours || 0));
          const remD = Math.floor(remHours / 24);
          const remH = Math.floor(remHours % 24);
          const timeText = state.endlessMode
            ? 'Endless Overtime'
            : state.challengeCompleted
            ? 'Challenge Finished'
            : remD + 'd ' + (remH < 10 ? '0' : '') + remH + 'h remaining';

          const curProfit = Math.round(state.cumulativeOperatingProfit || 0);
          const board = KION.Sim.getLeaderboard();
          let projRank = 1;
          let nextRival = null;
          for (let i = 0; i < board.length; i++) {
            if (curProfit < board[i].profit) {
              projRank += 1;
              nextRival = board[i];
            }
          }
          const pct = nextRival
            ? Math.max(0, Math.min(100, Math.round((curProfit / Math.max(1, nextRival.profit)) * 100)))
            : 100;

          chBanner.innerHTML =
            '<div class="challenge-banner-top">' +
              '<strong class="challenge-banner-title">7-Day Executive Challenge</strong>' +
              '<div class="challenge-stat-group">' +
                '<span>' + timeText + '</span>' +
                '<span>7-Day Profit: <strong>' + fmtEuro(curProfit) + '</strong></span>' +
                '<span>Projected Rank: <strong>#' + projRank + '</strong></span>' +
              '</div>' +
            '</div>' +
            '<div class="challenge-progress-row">' +
              '<span>' + (nextRival ? 'Next Rival: ' + nextRival.name + ' (' + fmtEuro(nextRival.profit) + ')' : 'Top of the Executive Ladder!') + '</span>' +
              '<div class="challenge-progress-track"><div class="challenge-progress-fill" style="width:' + pct + '%"></div></div>' +
              '<span>' + pct + '%</span>' +
            '</div>';
        }
        if (prevHidden !== !showCh) {
          window.dispatchEvent(new Event('resize'));
        }
      }

      // Active Event Banner
      if (els.eventBanner) {
        const prevEvHidden = els.eventBanner.style.display === 'none';
        const nextEvHidden = state.activeEvents.length === 0;
        if (nextEvHidden) {
          els.eventBanner.style.display = 'none';
        } else {
          const ev = state.activeEvents[0];
          els.eventBanner.style.display = 'block';
          els.eventBanner.innerHTML =
            '<div class="tutorial-header">' +
              '<span class="tutorial-title">' + ev.title + '</span>' +
              '<span class="card-subtitle">' + ev.remainingHours.toFixed(1) + 'h left</span>' +
            '</div>' +
            '<div class="card-desc">' + ev.desc + '</div>';
        }
        if (prevEvHidden !== nextEvHidden) {
          window.dispatchEvent(new Event('resize'));
        }
      }

      // Canvas Selection Inspector Pill (in-place updates prevent dropped taps on 250ms ticks)
      if (els.inspectorPill) {
        const selectedTruck = state.selectedTruckId
          ? state.trucks.find(function (t) { return t.id === state.selectedTruckId; })
          : null;

        if (selectedTruck) {
          const key = 'TRUCK:' + selectedTruck.id;
          els.inspectorPill.style.display = 'flex';
          if (lastInspectorKey !== key) {
            lastInspectorKey = key;
            els.inspectorPill.innerHTML =
              '<div class="inspector-info">' +
                '<strong>' + selectedTruck.name + '</strong>' +
                '<span data-insp-status>' + selectedTruck.statusLabel + '</span>' +
                '<span data-insp-batt>Batt ' + Math.round(selectedTruck.battery) + '%</span>' +
                '<span data-insp-plt>Moved ' + selectedTruck.palletsDelivered + ' plt</span>' +
              '</div>' +
              '<div class="inspector-actions">' +
                '<button class="btn btn-sm btn-primary" id="btn-inspect-fleet" type="button">Open Fleet</button>' +
                '<button class="inspector-close-btn" id="btn-inspector-close" type="button" aria-label="Dismiss selection">&times;</button>' +
              '</div>';

            const fleetBtn = document.getElementById('btn-inspect-fleet');
            if (fleetBtn) {
              fleetBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                if (layoutMode === 'map') setLayoutMode('split');
                setTab('fleet');
                const card = els.drawerBody && els.drawerBody.querySelector('[data-truck-card="' + selectedTruck.id + '"]');
                if (card && typeof card.scrollIntoView === 'function') {
                  card.scrollIntoView({ block: 'nearest' });
                }
              });
            }
            const closeBtn = document.getElementById('btn-inspector-close');
            if (closeBtn) {
              closeBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                const st = getState();
                st.selectedTruckId = null;
                st.selectedSlot = null;
                updateOverlays();
              });
            }
          } else {
            const stEl = els.inspectorPill.querySelector('[data-insp-status]');
            if (stEl) stEl.textContent = selectedTruck.statusLabel;
            const battEl = els.inspectorPill.querySelector('[data-insp-batt]');
            if (battEl) battEl.textContent = 'Batt ' + Math.round(selectedTruck.battery) + '%';
            const pltEl = els.inspectorPill.querySelector('[data-insp-plt]');
            if (pltEl) pltEl.textContent = 'Moved ' + selectedTruck.palletsDelivered + ' plt';
          }
        } else if (state.selectedSlot) {
          const key = 'SLOT:' + state.selectedSlot.id;
          els.inspectorPill.style.display = 'flex';
          if (lastInspectorKey !== key) {
            lastInspectorKey = key;
            els.inspectorPill.innerHTML =
              '<div class="inspector-info">' +
                '<strong>Selected: ' + state.selectedSlot.id + '</strong>' +
              '</div>' +
              '<div class="inspector-actions">' +
                '<button class="btn btn-sm btn-primary" id="btn-inspect-open" type="button">Open Expand</button>' +
                '<button class="inspector-close-btn" id="btn-inspector-close" type="button" aria-label="Dismiss selection">&times;</button>' +
              '</div>';

            const openBtn = document.getElementById('btn-inspect-open');
            if (openBtn) {
              openBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                if (layoutMode === 'map') setLayoutMode('split');
                setTab('facility');
              });
            }
            const closeBtn = document.getElementById('btn-inspector-close');
            if (closeBtn) {
              closeBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                const st = getState();
                st.selectedTruckId = null;
                st.selectedSlot = null;
                updateOverlays();
              });
            }
          }
        } else {
          lastInspectorKey = '';
          els.inspectorPill.style.display = 'none';
        }
      }

      // Bankruptcy / Challenge Finish / Tier 5 Modals
      if (els.modalBackdrop) {
        if (state.bankrupt) {
          if (modalMode !== 'BANKRUPT') {
            modalMode = 'BANKRUPT';
            const mc = document.getElementById('modal-card');
            if (mc) mc.classList.remove('wide');
            els.modalBackdrop.classList.remove('hidden');
            els.modalTitle.textContent = 'Depot Insolvent — Bankruptcy';
            els.modalBody.textContent =
              'Cash dropped below -€15,000. Review equipment wages, leases, and SLA turnaround, then start a fresh warehouse shift.';
            els.modalActions.innerHTML = '<button class="btn btn-primary" id="modal-restart">Start New Warehouse</button>';
            document.getElementById('modal-restart').addEventListener('click', function () {
              closeModal();
              if (resetGameFn) resetGameFn();
            });
          }
        } else if (state.gameMode === 'CHALLENGE' && state.challengeCompleted && !state.endlessMode) {
          const cid = state.challengeResult && state.challengeResult.entry ? state.challengeResult.entry.id : 'done';
          if (shownChallengeId !== cid) {
            shownChallengeId = cid;
            openLadderModal(true);
          }
        } else if (state.victoryAchieved && !state.endlessMode) {
          if (modalMode !== 'VICTORY' && modalMode !== 'LADDER') {
            modalMode = 'VICTORY';
            const mc = document.getElementById('modal-card');
            if (mc) mc.classList.remove('wide');
            els.modalBackdrop.classList.remove('hidden');
            els.modalTitle.textContent = 'Tier 5 Achieved: KION Smart Intralogistics Flagship!';
            els.modalBody.textContent =
              'Congratulations! You surpassed €500,000 in operating profit and €25,000/day peak throughput across your KION warehouse network.';
            els.modalActions.innerHTML =
              '<button class="btn btn-success" id="modal-endless">Continue in Endless Mode</button>' +
              '<button class="btn" id="modal-restart-win">Start New Game</button>';
            document.getElementById('modal-endless').addEventListener('click', function () {
              state.endlessMode = true;
              closeModal();
            });
            document.getElementById('modal-restart-win').addEventListener('click', function () {
              closeModal();
              if (resetGameFn) resetGameFn();
            });
          }
        } else if (modalMode !== 'LADDER') {
          closeModal();
        }
      }
    }

    function renderAll() {
      updateTelemetry();
      renderDrawer();
      updateOverlays();
    }

    function tickUI() {
      const state = getState();
      updateTelemetry();
      updateOverlays();
      if (state.uiDirty) {
        renderDrawer();
      }
    }

    return {
      renderAll: renderAll,
      tickUI: tickUI,
      setTab: setTab,
      getActiveTab: function () { return activeTab; },
      setLayoutMode: setLayoutMode,
      getLayoutMode: getLayoutMode,
      isUtilityMenuOpen: isUtilityMenuOpen,
      openUtilityMenu: openUtilityMenu,
      closeUtilityMenu: closeUtilityMenu,
      toggleUtilityMenu: toggleUtilityMenu,
      isMobileLegendOpen: isMobileLegendOpen,
      closeMobileLegend: closeMobileLegend,
      toggleMobileLegend: toggleMobileLegend,
      resetMobileUI: resetMobileUI,
      showToast: showToast,
      buildLeaderboardTableHTML: buildLeaderboardTableHTML,
      openLadderModal: openLadderModal,
      closeModal: closeModal,
      setGoMenuCallback: function (fn) { goMenuCallback = fn; },
      onCanvasSelect: function (sel) {
        if (sel && sel.kind === 'TRUCK') {
          activeTab = 'fleet';
          syncTabControls('fleet');
          renderDrawer();
        } else if (sel && (sel.kind === 'BAY' || sel.kind === 'CHARGER' || sel.kind === 'DOCK_IN' || sel.kind === 'DOCK_OUT')) {
          activeTab = 'facility';
          syncTabControls('facility');
          renderDrawer();
        }
        updateOverlays();
      }
    };
  }

  KION.UI = {
    createUI: createUI
  };
})();
