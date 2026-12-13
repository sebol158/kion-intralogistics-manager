(function () {
  'use strict';

  const KION = (window.KION = window.KION || {});

  const HOURS_PER_REAL_SEC = 0.12; // 1 game hour = 8.33 real seconds at 1x
  const MAX_SIM_DT = 0.05;
  const SERVICE_FEE_PER_DAY = 110;
  const BANKRUPTCY_LIMIT = -15000;

  let uidCounter = 1;
  function nextId(prefix) {
    uidCounter += 1;
    return (prefix || 'id') + '_' + uidCounter + '_' + Math.floor(Math.random() * 1000);
  }

  function cloneSlots(arr) {
    return arr.map(function (item) {
      return Object.assign({}, item);
    });
  }

  function buildRackCells(bay) {
    if (!bay.type) return [];
    const rackSpec = KION.DATA.RACK_TYPES[bay.type];
    const cells = [];
    // Left rack face (col bay.x) accessed from aisle (bay.x + 1)
    // Right rack face (col bay.x + 3) accessed from aisle (bay.x + 2)
    for (let dy = 0; dy < bay.h; dy++) {
      const row = bay.y + dy;
      const sides = [
        { col: bay.x, aisleCol: bay.x + 1, side: 'L' },
        { col: bay.x + 3, aisleCol: bay.x + 2, side: 'R' }
      ];
      for (let s = 0; s < sides.length; s++) {
        const slots = [];
        for (let lv = 1; lv <= rackSpec.levels; lv++) {
          slots.push({
            id: bay.id + '-' + sides[s].side + dy + '-L' + lv,
            bayId: bay.id,
            level: lv,
            col: sides[s].col,
            row: row,
            aisleCol: sides[s].aisleCol,
            aisleRow: row,
            pallet: null,
            reservedBy: null
          });
        }
        cells.push({
          id: bay.id + '-' + sides[s].side + dy,
          bayId: bay.id,
          col: sides[s].col,
          row: row,
          aisleCol: sides[s].aisleCol,
          aisleRow: row,
          slots: slots
        });
      }
    }
    return cells;
  }

  function createEmptyLedger() {
    return {
      contractRevenue: 0,
      spotRevenue: 0,
      slaBonuses: 0,
      storageRevenue: 0,
      retainerRevenue: 0,
      wages: 0,
      leases: 0,
      serviceFees: 0,
      electricity: 0,
      penalties: 0,
      capex: 0,
      assetSales: 0
    };
  }

  function ledgerRevenue(l) {
    return l.contractRevenue + l.spotRevenue + l.slaBonuses + l.storageRevenue + l.retainerRevenue;
  }

  function ledgerOpex(l) {
    return l.wages + l.leases + l.serviceFees + l.electricity + l.penalties;
  }

  function ledgerOperatingProfit(l) {
    return ledgerRevenue(l) - ledgerOpex(l);
  }

  function createSpotOffer(state, forcedVip) {
    const tier = state.careerTier || 1;
    const pool = ['STANDARD', 'RETAIL'];
    if (tier >= 2) pool.push('ECOMMERCE');
    if (tier >= 2 && state.trucks.some(function (t) { return t.maxLoad >= 3.5; })) {
      pool.push('HEAVY');
    }
    const cargoKey = pool[Math.floor(Math.random() * pool.length)];
    const cargo = KION.DATA.CARGO_TYPES[cargoKey];
    const count = 3 + Math.min(5, tier + Math.floor(Math.random() * 3));
    const vipMult = forcedVip ? 1.85 : 1.0;
    const basePerPallet = cargo.basePayout * (forcedVip ? 1.45 : 1.25);
    const payout = Math.round(count * basePerPallet * vipMult);
    const bonus = Math.round(payout * 0.35);
    const slaHours = Math.max(6.5, 9.5 - tier * 0.35);

    return {
      id: nextId('spot'),
      title: (forcedVip ? 'VIP Cross-Dock: ' : 'Spot Cross-Dock: ') + count + '× ' + cargo.shortName,
      cargoType: cargoKey,
      palletCount: count,
      payout: payout,
      bonus: bonus,
      penalty: Math.round(payout * 0.4),
      slaHours: slaHours,
      expiresInHours: forcedVip ? 7.0 : 12.0,
      vip: Boolean(forcedVip)
    };
  }

  function createInitialState(mode) {
    const DATA = KION.DATA;
    const gameMode = mode === 'TUTORIAL' ? 'TUTORIAL' : 'CHALLENGE';

    const bays = DATA.WAREHOUSE_SLOTS.RACK_BAYS.map(function (b) {
      const bay = {
        id: b.id,
        label: b.label,
        rowGroup: b.rowGroup,
        x: b.x,
        y: b.y,
        w: b.w,
        h: b.h,
        type: b.defaultType,
        cells: []
      };
      bay.cells = buildRackCells(bay);
      return bay;
    });

    const chargers = DATA.WAREHOUSE_SLOTS.CHARGER_BAYS.map(function (c) {
      return {
        id: c.id,
        label: c.label,
        x: c.x,
        y: c.y,
        w: c.w,
        h: c.h,
        portCols: c.portCols.slice(),
        portRow: c.portRow,
        type: c.defaultType,
        occupiedBy: [null, null, null]
      };
    });

    const docksIn = DATA.WAREHOUSE_SLOTS.DOCKS_IN.map(function (d) {
      return {
        id: d.id,
        label: d.label,
        col: d.col,
        rows: d.rows.slice(),
        parkCol: d.parkCol,
        parkRow: d.parkRow,
        workCol: d.workCol,
        workRow: d.workRow,
        built: d.defaultBuilt,
        tierReq: d.tierReq,
        trailer: null
      };
    });

    const docksOut = DATA.WAREHOUSE_SLOTS.DOCKS_OUT.map(function (d) {
      return {
        id: d.id,
        label: d.label,
        col: d.col,
        rows: d.rows.slice(),
        parkCol: d.parkCol,
        parkRow: d.parkRow,
        workCol: d.workCol,
        workRow: d.workRow,
        built: d.defaultBuilt,
        tierReq: d.tierReq,
        trailer: null
      };
    });

    const stagingIn = DATA.WAREHOUSE_SLOTS.INBOUND_STAGING.map(function (s) {
      return { id: s.id, x: s.x, y: s.y, pallet: null, reservedBy: null };
    });

    const stagingOut = DATA.WAREHOUSE_SLOTS.OUTBOUND_STAGING.map(function (s) {
      return { id: s.id, x: s.x, y: s.y, pallet: null, reservedBy: null };
    });

    const state = {
      version: 1,
      gameMode: gameMode,
      guidedStep: 0,
      tutorialGraduated: false,
      challengeCompleted: false,
      challengeResult: null,
      cash: 50000,
      day: 1,
      hour: 8.0,
      totalHours: 0,
      speed: gameMode === 'TUTORIAL' ? 0 : 1,
      careerTier: 1,
      ordersCompleted: 0,
      palletsMoved: 0,
      cumulativeOperatingProfit: 0,
      victoryAchieved: false,
      endlessMode: false,
      bankrupt: false,
      stagingRelayEnabled: false,
      gridVersion: 1,
      bays: bays,
      chargers: chargers,
      docksIn: docksIn,
      docksOut: docksOut,
      stagingIn: stagingIn,
      stagingOut: stagingOut,
      trucks: [],
      activeContracts: [],
      availableSpotOrders: [],
      trailerQueueIn: [],
      trailerQueueOut: [],
      tech: {},
      activeEvents: [],
      nextEventInHours: 18.0,
      dailyLedger: createEmptyLedger(),
      totalLedger: createEmptyLedger(),
      dayHistory: [],
      popups: [],
      notifications: [],
      selectedTruckId: null,
      selectedSlot: null,
      tutorialStep: 0,
      tutorialDismissed: false,
      uiDirty: true
    };

    if (gameMode === 'TUTORIAL') {
      state.availableSpotOrders.push({
        id: nextId('spot'),
        title: 'Spot Cross-Dock: 4× STD',
        cargoType: 'STANDARD',
        palletCount: 4,
        payout: 1050,
        bonus: 370,
        penalty: 420,
        slaHours: 9.0,
        expiresInHours: 24.0,
        vip: false
      });
      state.availableSpotOrders.push(createSpotOffer(state, false));
      pushNotification(state, 'Academy Shift initialized! Follow the guided coachmarks to launch operations.', 'info');
    } else {
      state.availableSpotOrders.push(createSpotOffer(state, false));
      state.availableSpotOrders.push(createSpotOffer(state, false));
      pushNotification(state, '7-Day Profit Challenge started! Maximize profit before Day 8 · 08:00 to climb the Ladder.', 'info');
    }
    return state;
  }

  function pushNotification(state, text, tone) {
    state.notifications.unshift({
      id: nextId('ntf'),
      day: state.day,
      hour: state.hour,
      text: text,
      tone: tone || 'info'
    });
    if (state.notifications.length > 18) {
      state.notifications.length = 18;
    }
    state.uiDirty = true;
  }

  function addPopup(state, x, y, text, color) {
    state.popups.push({
      id: nextId('pop'),
      x: x,
      y: y,
      text: text,
      color: color || '#10B981',
      life: 1.6,
      maxLife: 1.6
    });
    if (state.popups.length > 30) {
      state.popups.shift();
    }
  }

  function hasTech(state, techId) {
    return Boolean(state.tech && state.tech[techId]);
  }

  function hasEvent(state, eventId) {
    return state.activeEvents.some(function (ev) {
      return ev.id === eventId && ev.remainingHours > 0;
    });
  }

  function getModelById(modelId) {
    return KION.DATA.EQUIPMENT_CATALOG.find(function (m) {
      return m.id === modelId;
    });
  }

  function getStorageStats(state) {
    let totalSlots = 0;
    let usedSlots = 0;
    let wideFree = 0;
    let wideGroundFree = 0;
    let highBayFree = 0;
    let vnaFree = 0;

    for (let i = 0; i < state.bays.length; i++) {
      const bay = state.bays[i];
      if (!bay.type) continue;
      for (let c = 0; c < bay.cells.length; c++) {
        const cell = bay.cells[c];
        for (let s = 0; s < cell.slots.length; s++) {
          const slot = cell.slots[s];
          totalSlots += 1;
          if (slot.pallet) {
            usedSlots += 1;
          } else if (!slot.reservedBy) {
            if (bay.type === 'WIDE') {
              wideFree += 1;
              if (slot.level === 1) wideGroundFree += 1;
            } else if (bay.type === 'HIGHBAY') {
              highBayFree += 1;
            } else if (bay.type === 'VNA') {
              vnaFree += 1;
            }
          }
        }
      }
    }
    return {
      totalSlots: totalSlots,
      usedSlots: usedSlots,
      freeSlots: totalSlots - usedSlots,
      wideFree: wideFree,
      wideGroundFree: wideGroundFree,
      highBayFree: highBayFree,
      vnaFree: vnaFree
    };
  }

  function canTruckAccessRackSlot(truck, bayType, level) {
    if (bayType === 'WIDE') {
      if (level === 1) return true; // Ground level of Wide-Aisle is reachable by Pallet Trucks too
      return (
        truck.access.indexOf('WIDE') !== -1 ||
        truck.access.indexOf('HIGHBAY') !== -1 ||
        truck.access.indexOf('VNA') !== -1
      );
    }
    if (bayType === 'HIGHBAY') {
      return truck.access.indexOf('HIGHBAY') !== -1 || truck.access.indexOf('VNA') !== -1;
    }
    if (bayType === 'VNA') {
      return truck.access.indexOf('VNA') !== -1;
    }
    return false;
  }

  function canTruckStorePalletInSlot(truck, pallet, bay, slot) {
    const rackSpec = KION.DATA.RACK_TYPES[bay.type];
    if (!rackSpec) return false;
    if (pallet.weight > rackSpec.maxPalletWeight) return false;
    if (truck.maxLoad < pallet.weight) return false;
    return canTruckAccessRackSlot(truck, bay.type, slot.level);
  }

  function findFreeRackSlotForTruckAndPallet(state, truck, pallet) {
    let best = null;
    let bestScore = -1e9;
    for (let i = 0; i < state.bays.length; i++) {
      const bay = state.bays[i];
      if (!bay.type) continue;
      for (let c = 0; c < bay.cells.length; c++) {
        const cell = bay.cells[c];
        for (let s = 0; s < cell.slots.length; s++) {
          const slot = cell.slots[s];
          if (slot.pallet || slot.reservedBy) continue;
          if (!canTruckStorePalletInSlot(truck, pallet, bay, slot)) continue;

          // Prefer saving WIDE slots for HEAVY cargo if HIGHBAY/VNA is available for light pallets
          let score = 0;
          if (pallet.weight <= 2.0) {
            if (bay.type === 'VNA') score += 35;
            else if (bay.type === 'HIGHBAY') score += 25;
            else score += 5;
          } else {
            score += 40;
          }
          // Prefer closer bay and lower level slightly for speed
          const dist = Math.abs(cell.aisleCol - truck.x) + Math.abs(cell.aisleRow - truck.y);
          score -= dist * 0.6 + slot.level * 1.2;
          if (score > bestScore) {
            bestScore = score;
            best = { bay: bay, cell: cell, slot: slot };
          }
        }
      }
    }
    return best;
  }

  function canAnyTruckAndRackStorePallet(state, pallet) {
    for (let t = 0; t < state.trucks.length; t++) {
      const truck = state.trucks[t];
      if (truck.maxLoad < pallet.weight) continue;
      // Check if truck is higher than GROUND or rack has WIDE ground
      for (let b = 0; b < state.bays.length; b++) {
        const bay = state.bays[b];
        if (!bay.type) continue;
        const rackSpec = KION.DATA.RACK_TYPES[bay.type];
        if (pallet.weight > rackSpec.maxPalletWeight) continue;
        for (let c = 0; c < bay.cells.length; c++) {
          const cell = bay.cells[c];
          for (let s = 0; s < cell.slots.length; s++) {
            const slot = cell.slots[s];
            if (slot.pallet || slot.reservedBy) continue;
            if (canTruckAccessRackSlot(truck, bay.type, slot.level)) return true;
          }
        }
      }
    }
    return false;
  }

  function countStoredPalletsByCargo(state, cargoType) {
    let count = 0;
    for (let i = 0; i < state.bays.length; i++) {
      const bay = state.bays[i];
      if (!bay.type) continue;
      for (let c = 0; c < bay.cells.length; c++) {
        const cell = bay.cells[c];
        for (let s = 0; s < cell.slots.length; s++) {
          const p = cell.slots[s].pallet;
          if (p && (!cargoType || p.cargoType === cargoType)) count += 1;
        }
      }
    }
    for (let i = 0; i < state.stagingIn.length; i++) {
      const p = state.stagingIn[i].pallet;
      if (p && (!cargoType || p.cargoType === cargoType)) count += 1;
    }
    return count;
  }

  function getTruckEffectiveBatchSize(state, truck) {
    let b = truck.batchSize || 1;
    if (b > 1 && hasTech(state, 'dematic-wms')) {
      b += 1;
    }
    return b;
  }

  function acquireEquipment(state, modelId, mode) {
    const model = getModelById(modelId);
    if (!model) return { ok: false, reason: 'Unknown model' };
    if (model.tierReq > state.careerTier) {
      return { ok: false, reason: 'Requires Career Tier ' + model.tierReq };
    }
    if (model.requiresTech && !hasTech(state, model.requiresTech)) {
      return { ok: false, reason: 'Requires Dematic iQ WMS upgrade' };
    }

    const isLease = mode === 'LEASE';
    const upfrontCost = isLease ? Math.round(model.buyPrice * 0.15) : model.buyPrice;
    if (state.cash < upfrontCost) {
      return { ok: false, reason: 'Insufficient funds (€' + upfrontCost.toLocaleString() + ' needed)' };
    }

    state.cash -= upfrontCost;
    state.dailyLedger.capex += upfrontCost;
    state.totalLedger.capex += upfrontCost;

    // Spawn cleanly on West/South highway near open apron
    const idx = state.trucks.length;
    const spawnCols = [6.5, 7.5, 5.5, 6.5, 7.5];
    const spawnRows = [6.5, 7.5, 11.5, 12.5, 16.5];
    const sx = spawnCols[idx % spawnCols.length];
    const sy = spawnRows[idx % spawnRows.length];

    const truck = {
      id: nextId('trk'),
      modelId: model.id,
      brand: model.brand,
      name: model.name,
      category: model.category,
      shape: model.shape,
      buyPrice: model.buyPrice,
      leasePerDay: model.leasePerDay,
      wagePerDay: model.wagePerDay,
      maxLoad: model.maxLoad,
      access: model.access.slice(),
      speed: model.speed,
      liftTime: model.liftTime,
      batteryType: model.batteryType,
      batteryCapacitySec: model.batteryCapacitySec,
      wearRate: model.wearRate,
      batchSize: model.batchSize,
      isAgv: model.isAgv,
      ownership: isLease ? 'LEASED' : 'OWNED',
      serviceContract: false,
      role: 'AUTO', // AUTO | INBOUND | RACKING | OUTBOUND
      x: sx,
      y: sy,
      angle: 0,
      battery: 100,
      wear: 0,
      status: 'IDLE', // IDLE | MOVING | WORKING | CHARGING | BROKEN
      statusLabel: 'Ready',
      path: [],
      task: null,
      carriedPallets: [],
      workTimer: 0,
      workTotal: 0,
      chargerRef: null,
      palletsDelivered: 0,
      ageDays: 0
    };

    state.trucks.push(truck);
    state.selectedTruckId = truck.id;
    if (state.tutorialStep === 0) {
      state.tutorialStep = 1;
    }
    state.uiDirty = true;
    if (KION.Audio) KION.Audio.playBuy();
    pushNotification(
      state,
      (isLease ? 'Leased ' : 'Purchased ') + model.name + ' for €' + upfrontCost.toLocaleString() + '.',
      'success'
    );
    return { ok: true, truck: truck };
  }

  function releaseSlotReservationsForTruck(state, truckId) {
    for (let i = 0; i < state.bays.length; i++) {
      const bay = state.bays[i];
      for (let c = 0; c < bay.cells.length; c++) {
        const cell = bay.cells[c];
        for (let s = 0; s < cell.slots.length; s++) {
          const slot = cell.slots[s];
          if (slot.reservedBy === truckId) slot.reservedBy = null;
          if (slot.pallet && slot.pallet.reservedBy === truckId) slot.pallet.reservedBy = null;
        }
      }
    }
    for (let i = 0; i < state.stagingIn.length; i++) {
      const st = state.stagingIn[i];
      if (st.reservedBy === truckId) st.reservedBy = null;
      if (st.pallet && st.pallet.reservedBy === truckId) st.pallet.reservedBy = null;
    }
    for (let i = 0; i < state.stagingOut.length; i++) {
      const st = state.stagingOut[i];
      if (st.reservedBy === truckId) st.reservedBy = null;
      if (st.pallet && st.pallet.reservedBy === truckId) st.pallet.reservedBy = null;
    }
    for (let i = 0; i < state.docksIn.length; i++) {
      const tr = state.docksIn[i].trailer;
      if (!tr) continue;
      for (let p = 0; p < tr.pallets.length; p++) {
        if (tr.pallets[p].reservedBy === truckId) tr.pallets[p].reservedBy = null;
      }
    }
    for (let i = 0; i < state.docksOut.length; i++) {
      const tr = state.docksOut[i].trailer;
      if (!tr) continue;
      if (tr.reservedSlotsBy && tr.reservedSlotsBy[truckId]) {
        delete tr.reservedSlotsBy[truckId];
      }
    }
    for (let i = 0; i < state.chargers.length; i++) {
      const chg = state.chargers[i];
      for (let p = 0; p < chg.occupiedBy.length; p++) {
        if (chg.occupiedBy[p] === truckId) chg.occupiedBy[p] = null;
      }
    }
    const trk = state.trucks.find(function (t) {
      return t.id === truckId;
    });
    if (trk) {
      trk.chargerRef = null;
    }
  }

  function rescueCarriedPallets(state, truck) {
    if (!truck.carriedPallets || truck.carriedPallets.length === 0) return;
    while (truck.carriedPallets.length > 0) {
      const pallet = truck.carriedPallets.pop();
      pallet.reservedBy = null;
      if (pallet.spotOrderId) {
        const freeOutStg = state.stagingOut.find(function (s) {
          return !s.pallet && !s.reservedBy;
        });
        if (freeOutStg) {
          freeOutStg.pallet = pallet;
          continue;
        }
        const matchIn = state.docksIn.find(function (d) {
          return d.built && d.trailer && d.trailer.kind === 'SPOT_IN' && d.trailer.spotOrderId === pallet.spotOrderId;
        });
        if (matchIn) {
          matchIn.trailer.pallets.push(pallet);
          continue;
        }
        const matchOut = state.docksOut.find(function (d) {
          return (
            d.built &&
            d.trailer &&
            d.trailer.kind === 'SPOT_OUT' &&
            d.trailer.spotOrderId === pallet.spotOrderId &&
            d.trailer.loadedPallets.length < d.trailer.requestedCount
          );
        });
        if (matchOut) {
          matchOut.trailer.loadedPallets.push(pallet);
          completeOutboundTrailerIfFull(state, matchOut);
          continue;
        }
      }
      // Try inbound staging or free rack slot
      const freeStg = state.stagingIn.find(function (s) {
        return !s.pallet && !s.reservedBy;
      });
      if (freeStg) {
        freeStg.pallet = pallet;
      } else {
        const freeRack = findFreeRackSlotForTruckAndPallet(state, truck, pallet);
        if (freeRack) {
          freeRack.slot.pallet = pallet;
        }
      }
    }
  }

  function sellOrReturnTruck(state, truckId) {
    const idx = state.trucks.findIndex(function (t) {
      return t.id === truckId;
    });
    if (idx === -1) return { ok: false, reason: 'Truck not found' };
    const truck = state.trucks[idx];
    releaseSlotReservationsForTruck(state, truck.id);
    rescueCarriedPallets(state, truck);

    let refund = 0;
    if (truck.ownership === 'OWNED') {
      const ratio = Math.max(0.5, 0.74 - (truck.wear / 100) * 0.24);
      refund = Math.round(truck.buyPrice * ratio);
      state.cash += refund;
      state.dailyLedger.assetSales += refund;
      state.totalLedger.assetSales += refund;
    }

    state.trucks.splice(idx, 1);
    if (state.selectedTruckId === truckId) state.selectedTruckId = null;
    state.uiDirty = true;
    if (KION.Audio) KION.Audio.playCash();
    pushNotification(
      state,
      truck.ownership === 'OWNED'
        ? 'Sold ' + truck.name + ' for €' + refund.toLocaleString() + '.'
        : 'Returned leased ' + truck.name + ' to KION Financial.',
      'info'
    );
    return { ok: true, refund: refund };
  }

  function repairTruck(state, truckId) {
    const truck = state.trucks.find(function (t) {
      return t.id === truckId;
    });
    if (!truck) return { ok: false, reason: 'Truck not found' };
    if (truck.wear < 5 && truck.status !== 'BROKEN') {
      return { ok: false, reason: 'Equipment is already in top condition' };
    }
    const cost = Math.max(250, Math.round(truck.buyPrice * 0.08));
    if (state.cash < cost) {
      return { ok: false, reason: 'Insufficient cash (€' + cost.toLocaleString() + ' needed)' };
    }
    state.cash -= cost;
    state.dailyLedger.serviceFees += cost;
    state.totalLedger.serviceFees += cost;
    truck.wear = 0;
    if (truck.status === 'BROKEN') {
      truck.status = 'IDLE';
      truck.statusLabel = 'Repaired & Ready';
    }
    state.uiDirty = true;
    if (KION.Audio) KION.Audio.playBuy();
    addPopup(state, truck.x, truck.y - 0.6, 'SERVICED -€' + cost.toLocaleString(), '#F59E0B');
    return { ok: true };
  }

  function toggleServiceContract(state, truckId) {
    const truck = state.trucks.find(function (t) {
      return t.id === truckId;
    });
    if (!truck) return;
    truck.serviceContract = !truck.serviceContract;
    state.uiDirty = true;
  }

  function setTruckRole(state, truckId, role) {
    const truck = state.trucks.find(function (t) {
      return t.id === truckId;
    });
    if (!truck) return;
    truck.role = role;
    state.uiDirty = true;
  }

  function buildOrUpgradeRackBay(state, bayId, rackTypeId) {
    const bay = state.bays.find(function (b) {
      return b.id === bayId;
    });
    const spec = KION.DATA.RACK_TYPES[rackTypeId];
    if (!bay || !spec) return { ok: false, reason: 'Invalid bay or rack type' };
    if (spec.tierReq > state.careerTier) {
      return { ok: false, reason: 'Requires Career Tier ' + spec.tierReq };
    }
    if (bay.type === rackTypeId) {
      return { ok: false, reason: 'Already built as ' + spec.shortName };
    }

    // Check if existing bay has any pallets or reservations
    if (bay.type) {
      for (let c = 0; c < bay.cells.length; c++) {
        for (let s = 0; s < bay.cells[c].slots.length; s++) {
          const slot = bay.cells[c].slots[s];
          if (slot.pallet || slot.reservedBy) {
            return { ok: false, reason: 'Bay must be empty before reconfiguring racks' };
          }
        }
      }
      // Make sure no truck is currently sitting inside this bay's aisle
      for (let t = 0; t < state.trucks.length; t++) {
        const trk = state.trucks[t];
        if (trk.x >= bay.x && trk.x <= bay.x + bay.w && trk.y >= bay.y && trk.y <= bay.y + bay.h) {
          return { ok: false, reason: 'Wait for forklifts to exit ' + bay.label + ' aisle first' };
        }
      }
    }

    let refund = 0;
    if (bay.type) {
      refund = Math.round(KION.DATA.RACK_TYPES[bay.type].cost * 0.4);
    }
    const netCost = spec.cost - refund;
    if (state.cash < netCost) {
      return { ok: false, reason: 'Insufficient funds (€' + netCost.toLocaleString() + ' needed)' };
    }

    state.cash -= netCost;
    state.dailyLedger.capex += netCost;
    state.totalLedger.capex += netCost;
    bay.type = rackTypeId;
    bay.cells = buildRackCells(bay);
    state.gridVersion += 1;
    state.uiDirty = true;
    if (KION.Audio) KION.Audio.playBuy();
    pushNotification(state, bay.label + ' configured with ' + spec.name + ' (' + spec.capacity + ' pallets).', 'success');
    return { ok: true };
  }

  function buildChargerBay(state, chargerId, chargerTypeId) {
    const chg = state.chargers.find(function (c) {
      return c.id === chargerId;
    });
    const spec = KION.DATA.CHARGER_TYPES[chargerTypeId];
    if (!chg || !spec) return { ok: false, reason: 'Invalid charger bay' };
    if (spec.tierReq > state.careerTier) {
      return { ok: false, reason: 'Requires Career Tier ' + spec.tierReq };
    }
    if (chg.type === chargerTypeId) {
      return { ok: false, reason: 'Already configured as ' + spec.shortName };
    }
    if (chg.occupiedBy.some(Boolean)) {
      return { ok: false, reason: 'Wait for charging trucks to undock first' };
    }

    const refund = chg.type ? Math.round(KION.DATA.CHARGER_TYPES[chg.type].cost * 0.4) : 0;
    const netCost = spec.cost - refund;
    if (state.cash < netCost) {
      return { ok: false, reason: 'Insufficient funds (€' + netCost.toLocaleString() + ' needed)' };
    }
    state.cash -= netCost;
    state.dailyLedger.capex += netCost;
    state.totalLedger.capex += netCost;
    chg.type = chargerTypeId;
    state.gridVersion += 1;
    state.uiDirty = true;
    if (KION.Audio) KION.Audio.playBuy();
    pushNotification(state, chg.label + ' upgraded to ' + spec.name + '.', 'success');
    return { ok: true };
  }

  function unlockDock(state, direction, dockId) {
    const list = direction === 'IN' ? state.docksIn : state.docksOut;
    const dock = list.find(function (d) {
      return d.id === dockId;
    });
    if (!dock) return { ok: false, reason: 'Dock not found' };
    if (dock.built) return { ok: false, reason: 'Dock already unlocked' };
    if (dock.tierReq > state.careerTier) {
      return { ok: false, reason: 'Requires Career Tier ' + dock.tierReq };
    }
    const cost = KION.DATA.DOCK_UPGRADES[direction].cost;
    if (state.cash < cost) {
      return { ok: false, reason: 'Insufficient funds (€' + cost.toLocaleString() + ' needed)' };
    }
    state.cash -= cost;
    state.dailyLedger.capex += cost;
    state.totalLedger.capex += cost;
    dock.built = true;
    state.gridVersion += 1;
    dockQueuedTrailers(state);
    state.uiDirty = true;
    if (KION.Audio) KION.Audio.playBuy();
    pushNotification(state, dock.label + ' opened for trailer arrivals!', 'success');
    return { ok: true };
  }

  function purchaseTech(state, techId) {
    const tech = KION.DATA.TECH_UPGRADES.find(function (t) {
      return t.id === techId;
    });
    if (!tech) return { ok: false, reason: 'Unknown upgrade' };
    if (hasTech(state, techId)) return { ok: false, reason: 'Already active' };
    if (tech.tierReq > state.careerTier) {
      return { ok: false, reason: 'Requires Career Tier ' + tech.tierReq };
    }
    if (state.cash < tech.cost) {
      return { ok: false, reason: 'Insufficient funds (€' + tech.cost.toLocaleString() + ' needed)' };
    }
    state.cash -= tech.cost;
    state.dailyLedger.capex += tech.cost;
    state.totalLedger.capex += tech.cost;
    state.tech[techId] = true;
    if (techId === 'still-nexxt-fleet') {
      state.stagingRelayEnabled = true;
    }
    state.uiDirty = true;
    if (KION.Audio) KION.Audio.playMilestone();
    pushNotification(state, 'Activated ' + tech.name + '!', 'success');
    return { ok: true };
  }

  function insertIntoTrailerQueue(queue, trailer, priority) {
    if (!priority) {
      queue.push(trailer);
      return;
    }
    // Place urgent Spot Cross-Dock trailers ahead of regular contract trailers,
    // while keeping earlier Spot trailers in FIFO order.
    let insertIdx = 0;
    while (
      insertIdx < queue.length &&
      queue[insertIdx] &&
      (queue[insertIdx].kind === 'SPOT_IN' || queue[insertIdx].kind === 'SPOT_OUT')
    ) {
      insertIdx += 1;
    }
    queue.splice(insertIdx, 0, trailer);
  }

  function dockQueuedTrailers(state) {
    for (let i = 0; i < state.docksIn.length; i++) {
      const d = state.docksIn[i];
      if (d.built && !d.trailer && state.trailerQueueIn.length > 0) {
        const nextTr = state.trailerQueueIn.shift();
        d.trailer = nextTr;
        nextTr.dockId = d.id;
        state.uiDirty = true;
      }
    }
    for (let i = 0; i < state.docksOut.length; i++) {
      const d = state.docksOut[i];
      if (d.built && !d.trailer && state.trailerQueueOut.length > 0) {
        const nextTr = state.trailerQueueOut.shift();
        d.trailer = nextTr;
        nextTr.dockId = d.id;
        state.uiDirty = true;
      }
    }
  }

  function enqueueOrDockInboundTrailer(state, trailer, opts) {
    const force = Boolean(opts && opts.force);
    const priority = Boolean(opts && opts.priority);
    const openDock = state.docksIn.find(function (d) {
      return d.built && !d.trailer;
    });
    if (openDock) {
      openDock.trailer = trailer;
      trailer.dockId = openDock.id;
      addPopup(state, openDock.parkCol + 0.5, openDock.parkRow - 0.6, 'INBOUND ARRIVED', '#3B82F6');
      return true;
    }
    if (force || state.trailerQueueIn.length < 4) {
      insertIntoTrailerQueue(state.trailerQueueIn, trailer, priority);
      return true;
    }
    return false;
  }

  function enqueueOrDockOutboundTrailer(state, trailer, opts) {
    const force = Boolean(opts && opts.force);
    const priority = Boolean(opts && opts.priority);
    const openDock = state.docksOut.find(function (d) {
      return d.built && !d.trailer;
    });
    if (openDock) {
      openDock.trailer = trailer;
      trailer.dockId = openDock.id;
      addPopup(state, openDock.parkCol - 0.5, openDock.parkRow - 0.6, 'OUTBOUND DOCKED', '#10B981');
      return true;
    }
    if (force || state.trailerQueueOut.length < 4) {
      insertIntoTrailerQueue(state.trailerQueueOut, trailer, priority);
      return true;
    }
    return false;
  }

  function createContractInboundTrailer(contract) {
    const cargo = KION.DATA.CARGO_TYPES[contract.cargoType];
    const pallets = [];
    for (let i = 0; i < contract.inboundPallets; i++) {
      pallets.push({
        id: nextId('plt'),
        cargoType: contract.cargoType,
        weight: cargo.weight,
        contractId: contract.id,
        spotOrderId: null,
        reservedBy: null,
        ageHours: 0
      });
    }
    return {
      id: nextId('trlIn'),
      kind: 'CONTRACT_IN',
      contractId: contract.id,
      label: contract.client.split(' ')[0] + ' Inbound',
      cargoType: contract.cargoType,
      totalPallets: pallets.length,
      pallets: pallets,
      demurrageTimer: contract.demurrageHours,
      maxTimer: contract.demurrageHours,
      latePenalty: Math.round(contract.latePenalty * 0.65),
      penalized: false
    };
  }

  function createContractOutboundTrailer(contract, count) {
    return {
      id: nextId('trlOut'),
      kind: 'CONTRACT_OUT',
      contractId: contract.id,
      label: contract.client.split(' ')[0] + ' Outbound',
      cargoType: contract.cargoType,
      requestedCount: count,
      loadedPallets: [],
      reservedSlotsBy: {},
      slaTimer: contract.slaHours,
      maxTimer: contract.slaHours,
      payoutPerPallet: contract.payoutPerPallet,
      slaBonusRate: contract.slaBonusRate,
      latePenalty: contract.latePenalty,
      penalized: false
    };
  }

  function signContract(state, templateId) {
    const tpl = KION.DATA.CONTRACT_TEMPLATES.find(function (c) {
      return c.id === templateId;
    });
    if (!tpl) return { ok: false, reason: 'Contract not found' };
    if (tpl.tierReq > state.careerTier) {
      return { ok: false, reason: 'Requires Career Tier ' + tpl.tierReq };
    }
    if (state.activeContracts.some(function (c) { return c.templateId === templateId; })) {
      return { ok: false, reason: 'Contract is already active' };
    }
    if (state.activeContracts.length >= 4) {
      return { ok: false, reason: 'Max 4 concurrent 3PL contracts' };
    }

    const contract = {
      id: nextId('ctr'),
      templateId: tpl.id,
      client: tpl.client,
      title: tpl.title,
      cargoType: tpl.cargoType,
      dailyRetainer: tpl.dailyRetainer,
      payoutPerPallet: tpl.payoutPerPallet,
      slaBonusRate: tpl.slaBonusRate,
      latePenalty: tpl.latePenalty,
      inboundIntervalHours: tpl.inboundIntervalHours,
      inboundPallets: tpl.inboundPallets,
      outboundIntervalHours: tpl.outboundIntervalHours,
      outboundPallets: tpl.outboundPallets,
      demurrageHours: tpl.demurrageHours,
      slaHours: tpl.slaHours,
      remainingDays: tpl.durationDays,
      nextInboundIn: tpl.inboundIntervalHours,
      nextOutboundIn: tpl.outboundIntervalHours * 0.85,
      palletsFulfilled: 0,
      revenueEarned: 0
    };

    state.activeContracts.push(contract);
    enqueueOrDockInboundTrailer(state, createContractInboundTrailer(contract));

    if (state.tutorialStep === 1) {
      state.tutorialStep = 2;
    }
    state.uiDirty = true;
    if (KION.Audio) KION.Audio.playBuy();
    pushNotification(state, 'Signed ' + tpl.title + ' with ' + tpl.client + '. First inbound trailer dispatched!', 'success');
    return { ok: true, contract: contract };
  }

  function cancelContract(state, contractId) {
    const idx = state.activeContracts.findIndex(function (c) {
      return c.id === contractId;
    });
    if (idx === -1) return;
    const c = state.activeContracts[idx];
    state.activeContracts.splice(idx, 1);
    state.uiDirty = true;
    pushNotification(state, 'Ended contract: ' + c.title + '.', 'info');
  }

  function acceptSpotOrder(state, spotId) {
    const idx = state.availableSpotOrders.findIndex(function (s) {
      return s.id === spotId;
    });
    if (idx === -1) return { ok: false, reason: 'Spot offer expired' };

    const hasOpenIn = state.docksIn.some(function (d) { return d.built && !d.trailer; });
    const hasOpenOut = state.docksOut.some(function (d) { return d.built && !d.trailer; });
    if ((!hasOpenIn && state.trailerQueueIn.length >= 6) || (!hasOpenOut && state.trailerQueueOut.length >= 6)) {
      return { ok: false, reason: 'Dock queues full — clear a trailer before accepting another Cross-Dock' };
    }

    const spot = state.availableSpotOrders[idx];
    state.availableSpotOrders.splice(idx, 1);

    const cargo = KION.DATA.CARGO_TYPES[spot.cargoType];
    const pallets = [];
    for (let i = 0; i < spot.palletCount; i++) {
      pallets.push({
        id: nextId('plt'),
        cargoType: spot.cargoType,
        weight: cargo.weight,
        contractId: null,
        spotOrderId: spot.id,
        reservedBy: null,
        ageHours: 0
      });
    }

    const trlIn = {
      id: nextId('trlIn'),
      kind: 'SPOT_IN',
      spotOrderId: spot.id,
      label: spot.vip ? 'VIP Cross-Dock In' : 'Cross-Dock In',
      cargoType: spot.cargoType,
      totalPallets: pallets.length,
      pallets: pallets,
      demurrageTimer: spot.slaHours,
      maxTimer: spot.slaHours,
      latePenalty: Math.round(spot.penalty * 0.5),
      penalized: false
    };

    const trlOut = {
      id: nextId('trlOut'),
      kind: 'SPOT_OUT',
      spotOrderId: spot.id,
      label: spot.vip ? 'VIP Cross-Dock Out' : 'Cross-Dock Out',
      cargoType: spot.cargoType,
      requestedCount: spot.palletCount,
      loadedPallets: [],
      reservedSlotsBy: {},
      slaTimer: spot.slaHours,
      maxTimer: spot.slaHours,
      spotPayout: spot.payout,
      spotBonus: spot.bonus,
      latePenalty: spot.penalty,
      penalized: false
    };

    // Always dock or priority-queue BOTH halves atomically so a pair can never be split
    enqueueOrDockInboundTrailer(state, trlIn, { force: true, priority: true });
    enqueueOrDockOutboundTrailer(state, trlOut, { force: true, priority: true });

    if (state.tutorialStep === 1) {
      state.tutorialStep = 2;
    }
    state.uiDirty = true;
    if (KION.Audio) KION.Audio.playBuy();
    pushNotification(state, 'Accepted ' + spot.title + '! Direct Inbound -> Outbound cross-dock active.', 'success');
    return { ok: true };
  }

  function getReservedCountOnOutboundTrailer(tr) {
    let total = tr.loadedPallets.length;
    if (tr.reservedSlotsBy) {
      const keys = Object.keys(tr.reservedSlotsBy);
      for (let i = 0; i < keys.length; i++) {
        total += tr.reservedSlotsBy[keys[i]];
      }
    }
    return total;
  }

  function countOutboundStagingForSpot(state, spotOrderId) {
    let n = 0;
    for (let i = 0; i < state.stagingOut.length; i++) {
      const p = state.stagingOut[i].pallet;
      if (p && p.spotOrderId === spotOrderId) n += 1;
    }
    for (let i = 0; i < state.stagingIn.length; i++) {
      const p = state.stagingIn[i].pallet;
      if (p && p.spotOrderId === spotOrderId) n += 1;
    }
    return n;
  }

  function reconcileCrossDocks(state) {
    if (!state || !Array.isArray(state.docksIn) || !Array.isArray(state.docksOut)) return;

    // 1. Fill any open built docks from waiting queues first
    dockQueuedTrailers(state);

    // 2. Clean stale truck reservations on docks and staging slots
    const activeTrucks = Object.create(null);
    for (let i = 0; i < state.trucks.length; i++) {
      const trk = state.trucks[i];
      if (trk.status === 'MOVING' || trk.status === 'WORKING') {
        activeTrucks[trk.id] = trk;
      }
    }

    for (let i = 0; i < state.docksOut.length; i++) {
      const dock = state.docksOut[i];
      const tr = dock.trailer;
      if (!tr || !tr.reservedSlotsBy) continue;
      const keys = Object.keys(tr.reservedSlotsBy);
      for (let k = 0; k < keys.length; k++) {
        const tid = keys[k];
        const trk = activeTrucks[tid];
        if (!trk || !trk.task || trk.task.dockOutId !== dock.id) {
          delete tr.reservedSlotsBy[tid];
        }
      }
    }

    function cleanStagingList(list) {
      for (let i = 0; i < list.length; i++) {
        const st = list[i];
        if (st.reservedBy) {
          const trk = activeTrucks[st.reservedBy];
          if (!trk || !trk.task || trk.task.stagingId !== st.id) {
            st.reservedBy = null;
          }
        }
        if (st.pallet && st.pallet.reservedBy) {
          const trk = activeTrucks[st.pallet.reservedBy];
          if (!trk || !trk.task || trk.task.palletId !== st.pallet.id) {
            st.pallet.reservedBy = null;
          }
        }
      }
    }
    cleanStagingList(state.stagingOut);
    cleanStagingList(state.stagingIn);

    for (let i = 0; i < state.docksIn.length; i++) {
      const tr = state.docksIn[i].trailer;
      if (!tr || !Array.isArray(tr.pallets)) continue;
      for (let p = 0; p < tr.pallets.length; p++) {
        const plt = tr.pallets[p];
        if (plt.reservedBy) {
          const trk = activeTrucks[plt.reservedBy];
          if (!trk || !trk.task || trk.task.palletId !== plt.id) {
            plt.reservedBy = null;
          }
        }
      }
    }

    // 3. Rescue any stray Cross-Dock pallets previously stranded in racks into stagingOut
    for (let b = 0; b < state.bays.length; b++) {
      const bay = state.bays[b];
      if (!bay.type) continue;
      for (let c = 0; c < bay.cells.length; c++) {
        const cell = bay.cells[c];
        for (let s = 0; s < cell.slots.length; s++) {
          const slot = cell.slots[s];
          if (slot.pallet && slot.pallet.spotOrderId && !slot.pallet.reservedBy) {
            const freeOut = state.stagingOut.find(function (st) {
              return !st.pallet && !st.reservedBy;
            });
            if (freeOut) {
              freeOut.pallet = slot.pallet;
              slot.pallet = null;
              state.uiDirty = true;
            }
          }
        }
      }
    }

    // 4. Inventory all existing SPOT_OUT trailers and all existing Cross-Dock pallet supply
    const spotOutById = Object.create(null);
    for (let i = 0; i < state.docksOut.length; i++) {
      const tr = state.docksOut[i].trailer;
      if (tr && tr.kind === 'SPOT_OUT' && tr.spotOrderId) {
        spotOutById[tr.spotOrderId] = tr;
      }
    }
    for (let i = 0; i < state.trailerQueueOut.length; i++) {
      const tr = state.trailerQueueOut[i];
      if (tr && tr.kind === 'SPOT_OUT' && tr.spotOrderId) {
        spotOutById[tr.spotOrderId] = tr;
      }
    }

    const spotSupply = Object.create(null);
    function addSupply(pallet) {
      if (!pallet || !pallet.spotOrderId) return;
      const id = pallet.spotOrderId;
      if (!spotSupply[id]) {
        spotSupply[id] = { count: 0, cargoType: pallet.cargoType || 'STANDARD' };
      }
      spotSupply[id].count += 1;
    }

    for (let i = 0; i < state.docksIn.length; i++) {
      const tr = state.docksIn[i].trailer;
      if (tr && tr.kind === 'SPOT_IN' && Array.isArray(tr.pallets)) {
        for (let p = 0; p < tr.pallets.length; p++) addSupply(tr.pallets[p]);
      }
    }
    for (let i = 0; i < state.trailerQueueIn.length; i++) {
      const tr = state.trailerQueueIn[i];
      if (tr && tr.kind === 'SPOT_IN' && Array.isArray(tr.pallets)) {
        for (let p = 0; p < tr.pallets.length; p++) addSupply(tr.pallets[p]);
      }
    }
    for (let i = 0; i < state.stagingOut.length; i++) addSupply(state.stagingOut[i].pallet);
    for (let i = 0; i < state.stagingIn.length; i++) addSupply(state.stagingIn[i].pallet);
    for (let i = 0; i < state.trucks.length; i++) {
      const carried = state.trucks[i].carriedPallets;
      if (!Array.isArray(carried)) continue;
      for (let p = 0; p < carried.length; p++) addSupply(carried[p]);
    }
    for (let b = 0; b < state.bays.length; b++) {
      const bay = state.bays[b];
      if (!bay.type) continue;
      for (let c = 0; c < bay.cells.length; c++) {
        const slots = bay.cells[c].slots;
        for (let s = 0; s < slots.length; s++) addSupply(slots[s].pallet);
      }
    }

    // 5. Heal orphaned/impossible docked SPOT_OUT trailers (missing paired SPOT_IN)
    for (let i = 0; i < state.docksOut.length; i++) {
      const dock = state.docksOut[i];
      const tr = dock.trailer;
      if (!tr || tr.kind !== 'SPOT_OUT') continue;
      const loaded = tr.loadedPallets.length;
      const remaining = tr.requestedCount - loaded;
      const avail = spotSupply[tr.spotOrderId] ? spotSupply[tr.spotOrderId].count : 0;

      if (remaining <= 0) {
        completeOutboundTrailerIfFull(state, dock);
      } else if (avail === 0 && loaded === 0) {
        let refunded = 0;
        if (tr.penalized && tr.latePenalty > 0) {
          refunded = tr.latePenalty;
          state.cash += refunded;
          state.cumulativeOperatingProfit += refunded;
          state.dailyLedger.penalties = Math.max(0, state.dailyLedger.penalties - refunded);
          state.totalLedger.penalties = Math.max(0, state.totalLedger.penalties - refunded);
        }
        delete spotOutById[tr.spotOrderId];
        dock.trailer = null;
        pushNotification(
          state,
          'Cleared stalled Cross-Dock on ' + dock.id + ' (missing inbound pair)' +
            (refunded > 0 ? ' & refunded €' + refunded.toLocaleString() : '') + '.',
          'info'
        );
        state.uiDirty = true;
      } else if (avail < remaining) {
        tr.requestedCount = loaded + avail;
        if (loaded >= tr.requestedCount) {
          completeOutboundTrailerIfFull(state, dock);
        }
        state.uiDirty = true;
      }
    }

    // Clean orphaned queued SPOT_OUT trailers
    for (let i = state.trailerQueueOut.length - 1; i >= 0; i--) {
      const tr = state.trailerQueueOut[i];
      if (!tr || tr.kind !== 'SPOT_OUT') continue;
      const loaded = tr.loadedPallets.length;
      const avail = spotSupply[tr.spotOrderId] ? spotSupply[tr.spotOrderId].count : 0;
      if (avail === 0 && loaded === 0) {
        delete spotOutById[tr.spotOrderId];
        state.trailerQueueOut.splice(i, 1);
        state.uiDirty = true;
      } else if (loaded + avail < tr.requestedCount) {
        tr.requestedCount = loaded + avail;
        state.uiDirty = true;
      }
    }

    // 6. Re-dispatch replacement SPOT_OUT for any orphaned Cross-Dock pallets (e.g. stranded in OUT staging)
    const supplyIds = Object.keys(spotSupply);
    for (let i = 0; i < supplyIds.length; i++) {
      const sid = supplyIds[i];
      if (spotOutById[sid]) continue;
      const info = spotSupply[sid];
      if (!info || info.count <= 0) continue;
      const cargoKey = KION.DATA.CARGO_TYPES[info.cargoType] ? info.cargoType : 'STANDARD';
      const cargo = KION.DATA.CARGO_TYPES[cargoKey];
      const payout = Math.round(info.count * cargo.basePayout * 1.25);
      const bonus = Math.round(payout * 0.35);
      const recoveredOut = {
        id: nextId('trlOut'),
        kind: 'SPOT_OUT',
        spotOrderId: sid,
        label: 'Cross-Dock Out',
        cargoType: cargoKey,
        requestedCount: info.count,
        loadedPallets: [],
        reservedSlotsBy: {},
        slaTimer: 8.5,
        maxTimer: 8.5,
        spotPayout: payout,
        spotBonus: bonus,
        latePenalty: Math.round(payout * 0.4),
        penalized: false
      };
      spotOutById[sid] = recoveredOut;
      enqueueOrDockOutboundTrailer(state, recoveredOut, { force: true, priority: true });
      pushNotification(
        state,
        'Dispatched replacement Cross-Dock Out trailer for ' + info.count + '× ' + cargo.shortName + ' staged pallets.',
        'success'
      );
      state.uiDirty = true;
    }

    // 7. Prioritize queued paired SPOT trailers whose counterpart is already docked/staged
    for (let i = 0; i < state.docksOut.length; i++) {
      const trOut = state.docksOut[i].trailer;
      if (!trOut || trOut.kind !== 'SPOT_OUT') continue;
      const qIdx = state.trailerQueueIn.findIndex(function (t) {
        return t && t.kind === 'SPOT_IN' && t.spotOrderId === trOut.spotOrderId;
      });
      if (qIdx > 0) {
        const pairIn = state.trailerQueueIn.splice(qIdx, 1)[0];
        state.trailerQueueIn.unshift(pairIn);
      }
    }
    for (let i = 0; i < state.trailerQueueOut.length; i++) {
      const trOut = state.trailerQueueOut[i];
      if (!trOut || trOut.kind !== 'SPOT_OUT') continue;
      const hasStagedOrDockedIn =
        countOutboundStagingForSpot(state, trOut.spotOrderId) > 0 ||
        state.docksIn.some(function (d) {
          return d.built && d.trailer && d.trailer.kind === 'SPOT_IN' && d.trailer.spotOrderId === trOut.spotOrderId;
        });
      if (hasStagedOrDockedIn && i > 0) {
        state.trailerQueueOut.splice(i, 1);
        state.trailerQueueOut.unshift(trOut);
      }
    }

    dockQueuedTrailers(state);
  }

  function reconcileChargers(state) {
    if (!state || !Array.isArray(state.chargers) || !Array.isArray(state.trucks)) return;
    const claimed = Object.create(null);
    for (let i = 0; i < state.chargers.length; i++) {
      const chg = state.chargers[i];
      if (!Array.isArray(chg.occupiedBy)) chg.occupiedBy = [null, null, null];
      for (let p = 0; p < chg.occupiedBy.length; p++) {
        chg.occupiedBy[p] = null;
      }
    }

    function claimPort(trk) {
      const ref = trk.chargerRef;
      if (!ref || typeof ref.portIdx !== 'number') return false;
      const chg = state.chargers.find(function (c) {
        return c.id === ref.chargerId;
      });
      if (!chg || !chg.type || ref.portIdx < 0 || ref.portIdx >= chg.portCols.length) return false;
      const key = chg.id + ':' + ref.portIdx;
      if (claimed[key]) return false;
      claimed[key] = trk.id;
      chg.occupiedBy[ref.portIdx] = trk.id;
      return true;
    }

    // Pass 1: priority to trucks already docked & CHARGING
    for (let i = 0; i < state.trucks.length; i++) {
      const trk = state.trucks[i];
      if (trk.status === 'CHARGING') {
        if (!claimPort(trk)) {
          trk.chargerRef = null;
          trk.task = null;
          trk.path = [];
          trk.status = 'IDLE';
          trk.statusLabel = 'Ready';
        }
      }
    }

    // Pass 2: validate trucks en-route to CHARGE and clear stale refs elsewhere
    for (let i = 0; i < state.trucks.length; i++) {
      const trk = state.trucks[i];
      if (trk.status === 'MOVING' && trk.task && trk.task.type === 'CHARGE') {
        if (!claimPort(trk)) {
          trk.chargerRef = null;
          trk.task = null;
          trk.path = [];
          trk.status = 'IDLE';
          trk.statusLabel = 'Ready';
        }
      } else if (trk.status !== 'CHARGING') {
        trk.chargerRef = null;
      }
    }
  }

  function isChargerPortPhysicallyBlocked(state, px, py, excludeTruckId) {
    for (let i = 0; i < state.trucks.length; i++) {
      const other = state.trucks[i];
      if (other.id === excludeTruckId) continue;
      if (Math.floor(other.x) === px && Math.floor(other.y) === py) return true;
      if (Math.hypot(other.x - (px + 0.5), other.y - (py + 0.5)) < 0.65) return true;
    }
    return false;
  }

  function countFreeChargerPorts(state, truckId) {
    let free = 0;
    for (let i = 0; i < state.chargers.length; i++) {
      const chg = state.chargers[i];
      if (!chg.type) continue;
      for (let p = 0; p < chg.portCols.length; p++) {
        if (chg.occupiedBy[p] && chg.occupiedBy[p] !== truckId) continue;
        if (isChargerPortPhysicallyBlocked(state, chg.portCols[p], chg.portRow, truckId)) continue;
        free += 1;
      }
    }
    return free;
  }

  function findBestChargerForTruck(state, truck) {
    let best = null;
    let bestScore = -1e9;
    for (let i = 0; i < state.chargers.length; i++) {
      const chg = state.chargers[i];
      if (!chg.type) continue;
      const spec = KION.DATA.CHARGER_TYPES[chg.type];
      for (let p = 0; p < chg.portCols.length; p++) {
        if (chg.occupiedBy[p] && chg.occupiedBy[p] !== truck.id) continue;
        const px = chg.portCols[p];
        const py = chg.portRow;
        if (isChargerPortPhysicallyBlocked(state, px, py, truck.id)) continue;
        const dist = Math.abs(px + 0.5 - truck.x) + Math.abs(py + 0.5 - truck.y);
        let score = -dist;
        if (truck.batteryType === 'LIION' && chg.type === 'LIION') score += 50;
        if (chg.type === 'LIION') score += spec.chargeMultiplier * 5;
        if (score > bestScore) {
          bestScore = score;
          best = { charger: chg, portIdx: p, col: px, row: py, spec: spec };
        }
      }
    }
    return best;
  }

  function hasMatchingRackWork(state, truck) {
    const canRack =
      truck.access.indexOf('WIDE') !== -1 ||
      truck.access.indexOf('HIGHBAY') !== -1 ||
      truck.access.indexOf('VNA') !== -1;
    return canRack;
  }

  function tryAssignCharging(state, truck, isOpportunity) {
    if (truck.battery >= 99.5) return false;
    const target = findBestChargerForTruck(state, truck);
    if (!target) return false;
    if (isOpportunity) {
      if (target.charger.type === 'LIION') {
        const liionOk =
          (truck.batteryType === 'LIION' && truck.battery < 78) || truck.battery < 50;
        if (!liionOk) return false;
      } else {
        const freePorts = countFreeChargerPorts(state, truck.id);
        if (!(truck.battery < 50 && (freePorts >= 2 || state.trucks.length <= 2))) {
          return false;
        }
      }
    }

    const path = KION.Pathfinding.findPath(
      state.grid,
      truck.x,
      truck.y,
      target.col,
      target.row,
      truck.access
    );
    if (!path) return false;

    target.charger.occupiedBy[target.portIdx] = truck.id;
    truck.chargerRef = { chargerId: target.charger.id, portIdx: target.portIdx, type: target.charger.type };
    truck.task = {
      type: 'CHARGE',
      phase: 'TO_CHARGER',
      isOpportunity: Boolean(isOpportunity),
      startBattery: truck.battery,
      targetX: target.col + 0.5,
      targetY: target.row + 0.5
    };
    truck.path = path;
    truck.status = 'MOVING';
    truck.statusLabel = isOpportunity ? 'Fast Top-Up' : 'Low Battery -> Charger';
    return true;
  }

  function tryParkOffChargerApron(state, truck, waitingForCharger) {
    const spots = [
      { x: 7, y: 16 }, { x: 11, y: 16 }, { x: 15, y: 16 }, { x: 19, y: 16 }, { x: 23, y: 16 },
      { x: 6, y: 16 }, { x: 24, y: 16 }, { x: 25, y: 16 },
      { x: 6, y: 9 }, { x: 7, y: 9 }, { x: 24, y: 9 }, { x: 25, y: 9 },
      { x: 6, y: 8 }, { x: 7, y: 8 }, { x: 24, y: 8 }, { x: 25, y: 8 }
    ];
    let best = null;
    let bestDist = 1e9;
    for (let i = 0; i < spots.length; i++) {
      const sp = spots[i];
      const cx = sp.x + 0.5;
      const cy = sp.y + 0.5;
      let occupied = false;
      for (let t = 0; t < state.trucks.length; t++) {
        const other = state.trucks[t];
        if (other.id === truck.id) continue;
        if (Math.hypot(other.x - cx, other.y - cy) < 0.75) {
          occupied = true;
          break;
        }
        if (
          other.task &&
          other.task.type === 'PARK_STANDBY' &&
          Math.hypot(other.task.targetX - cx, other.task.targetY - cy) < 0.6
        ) {
          occupied = true;
          break;
        }
      }
      if (occupied) continue;
      const d = Math.abs(cx - truck.x) + Math.abs(cy - truck.y);
      if (d < bestDist) {
        bestDist = d;
        best = sp;
      }
    }
    if (!best) return false;
    const tx = best.x + 0.5;
    const ty = best.y + 0.5;
    if (Math.hypot(truck.x - tx, truck.y - ty) < 0.35) {
      truck.statusLabel = waitingForCharger ? 'Waiting for Charger' : 'Ready';
      return false;
    }
    const path = KION.Pathfinding.findPath(state.grid, truck.x, truck.y, best.x, best.y, truck.access);
    if (!path) return false;
    truck.task = {
      type: 'PARK_STANDBY',
      waitingForCharger: Boolean(waitingForCharger),
      targetX: tx,
      targetY: ty
    };
    truck.path = path;
    truck.status = 'MOVING';
    truck.statusLabel = waitingForCharger ? 'Queuing for Charger' : 'Clearing Charger';
    return true;
  }

  function collectCargoCandidates(state, truck) {
    const candidates = [];
    const role = truck.role || 'AUTO';
    const techBonus = hasTech(state, 'still-nexxt-fleet') ? 1.15 : 1.0;

    // 2. CROSS_DOCK from Staging -> Outbound Dock (checks stagingOut and any rescued Cross-Dock pallets in stagingIn)
    if (role === 'AUTO' || role === 'INBOUND' || role === 'OUTBOUND') {
      const stagingPools = [state.stagingOut, state.stagingIn];
      for (let d = 0; d < state.docksOut.length; d++) {
        const dockOut = state.docksOut[d];
        if (!dockOut.built || !dockOut.trailer || dockOut.trailer.kind !== 'SPOT_OUT') continue;
        const trOut = dockOut.trailer;
        const needed = trOut.requestedCount - getReservedCountOnOutboundTrailer(trOut);
        if (needed <= 0) continue;

        for (let poolIdx = 0; poolIdx < stagingPools.length; poolIdx++) {
          const pool = stagingPools[poolIdx];
          for (let s = 0; s < pool.length; s++) {
            const st = pool[s];
            const p = st.pallet;
            if (!p || p.reservedBy || p.spotOrderId !== trOut.spotOrderId) continue;
            if (truck.maxLoad < p.weight) continue;
            const dist = Math.abs(st.x + 0.5 - truck.x) + Math.abs(st.y + 0.5 - truck.y);
            candidates.push({
              score: (145 - trOut.slaTimer * 4 - dist * 1.4) * techBonus,
              kind: 'STAGE_TO_OUTBOUND',
              stagingSlot: st,
              pallet: p,
              dockOut: dockOut
            });
          }
        }
      }
    }

    // 3. CROSS_DOCK direct from Inbound Dock SPOT_IN -> Outbound Dock SPOT_OUT (or Outbound Staging)
    if (role === 'AUTO' || role === 'INBOUND' || role === 'OUTBOUND') {
      for (let dIn = 0; dIn < state.docksIn.length; dIn++) {
        const dockIn = state.docksIn[dIn];
        if (!dockIn.built || !dockIn.trailer || dockIn.trailer.kind !== 'SPOT_IN') continue;
        const trIn = dockIn.trailer;

        const matchingDockOut = state.docksOut.find(function (do_) {
          return do_.built && do_.trailer && do_.trailer.spotOrderId === trIn.spotOrderId;
        });

        for (let pIdx = 0; pIdx < trIn.pallets.length; pIdx++) {
          const pallet = trIn.pallets[pIdx];
          if (pallet.reservedBy) continue;
          if (truck.maxLoad < pallet.weight) continue;

          if (matchingDockOut) {
            const needed =
              matchingDockOut.trailer.requestedCount -
              getReservedCountOnOutboundTrailer(matchingDockOut.trailer);
            if (needed <= 0) continue;
            const dist = Math.abs(dockIn.workCol - truck.x) + Math.abs(dockIn.workRow - truck.y);
            candidates.push({
              score: (135 - matchingDockOut.trailer.slaTimer * 4 - dist * 1.3) * techBonus,
              kind: 'CROSS_DOCK_DIRECT',
              dockIn: dockIn,
              dockOut: matchingDockOut,
              pallet: pallet
            });
            break;
          } else {
            // Paired outbound trailer is still queued; stage in Outbound Staging if free
            const freeOutStg = state.stagingOut.find(function (s) {
              return !s.pallet && !s.reservedBy;
            });
            if (freeOutStg) {
              const dist = Math.abs(dockIn.workCol - truck.x) + Math.abs(dockIn.workRow - truck.y);
              candidates.push({
                score: (110 - trIn.demurrageTimer * 3 - dist * 1.3) * techBonus,
                kind: 'CROSS_DOCK_TO_STAGE',
                dockIn: dockIn,
                stagingSlot: freeOutStg,
                pallet: pallet
              });
              break;
            }
          }
        }
      }
    }

    // 4. OUTBOUND PICKING (Rack -> Outbound Dock)
    if (role === 'AUTO' || role === 'OUTBOUND') {
      const batchCap = getTruckEffectiveBatchSize(state, truck);
      for (let dOut = 0; dOut < state.docksOut.length; dOut++) {
        const dockOut = state.docksOut[dOut];
        if (!dockOut.built || !dockOut.trailer || dockOut.trailer.kind !== 'CONTRACT_OUT') continue;
        const trOut = dockOut.trailer;
        const remainingNeeded = trOut.requestedCount - getReservedCountOnOutboundTrailer(trOut);
        if (remainingNeeded <= 0) continue;

        // Collect all reachable matching pallets in racks
        const matchingPicks = [];
        for (let b = 0; b < state.bays.length; b++) {
          const bay = state.bays[b];
          if (!bay.type) continue;
          for (let c = 0; c < bay.cells.length; c++) {
            const cell = bay.cells[c];
            for (let s = 0; s < cell.slots.length; s++) {
              const slot = cell.slots[s];
              const p = slot.pallet;
              if (!p || p.reservedBy || p.spotOrderId) continue;
              if (p.cargoType !== trOut.cargoType) continue;
              if (truck.maxLoad < p.weight) continue;
              if (!canTruckAccessRackSlot(truck, bay.type, slot.level)) continue;
              const dToSlot = Math.abs(cell.aisleCol - truck.x) + Math.abs(cell.aisleRow - truck.y);
              matchingPicks.push({
                bay: bay,
                cell: cell,
                slot: slot,
                pallet: p,
                dist: dToSlot + (p.contractId === trOut.contractId ? -4 : 0)
              });
            }
          }
        }

        if (matchingPicks.length > 0) {
          matchingPicks.sort(function (a, b) {
            return a.dist - b.dist;
          });
          const pickCount = Math.min(batchCap, remainingNeeded, matchingPicks.length);
          const batchPicks = matchingPicks.slice(0, pickCount);
          const batchBonus = pickCount > 1 ? pickCount * 16 : 0;
          const urgency = Math.max(0, 10 - trOut.slaTimer) * 5.5;
          candidates.push({
            score: (105 + urgency + batchBonus - batchPicks[0].dist * 1.1) * techBonus,
            kind: 'PICK_OUTBOUND',
            dockOut: dockOut,
            picks: batchPicks
          });
        }
      }
    }

    // 5. PUTAWAY FROM INBOUND STAGING -> RACKS (High priority for Rack Trucks!)
    if (role === 'AUTO' || role === 'RACKING' || role === 'INBOUND') {
      for (let s = 0; s < state.stagingIn.length; s++) {
        const st = state.stagingIn[s];
        const pallet = st.pallet;
        if (!pallet || pallet.reservedBy || pallet.spotOrderId) continue;
        const dest = findFreeRackSlotForTruckAndPallet(state, truck, pallet);
        if (!dest) continue;
        const dist = Math.abs(st.x + 0.5 - truck.x) + Math.abs(st.y + 0.5 - truck.y);
        candidates.push({
          score: (118 - dist * 1.1) * techBonus,
          kind: 'STAGING_TO_RACK',
          stagingSlot: st,
          pallet: pallet,
          dest: dest
        });
      }
    }

    // 6. PUTAWAY FROM INBOUND DOCK -> RACKS (or Inbound Staging if relay active)
    if (role === 'AUTO' || role === 'INBOUND' || role === 'RACKING') {
      const hasRackFleet = state.trucks.some(function (t) {
        return hasMatchingRackWork(state, t) && t.status !== 'BROKEN';
      });
      const relayAllowed = state.stagingRelayEnabled || hasTech(state, 'still-nexxt-fleet');

      for (let dIn = 0; dIn < state.docksIn.length; dIn++) {
        const dockIn = state.docksIn[dIn];
        if (!dockIn.built || !dockIn.trailer || dockIn.trailer.kind !== 'CONTRACT_IN') continue;
        const trIn = dockIn.trailer;

        for (let pIdx = 0; pIdx < trIn.pallets.length; pIdx++) {
          const pallet = trIn.pallets[pIdx];
          if (pallet.reservedBy) continue;
          const dist = Math.abs(dockIn.workCol - truck.x) + Math.abs(dockIn.workRow - truck.y);
          const demurrageUrgency = Math.max(0, 10 - trIn.demurrageTimer) * 5.0;

          const dest = findFreeRackSlotForTruckAndPallet(state, truck, pallet);
          if (dest) {
            candidates.push({
              score: (98 + demurrageUrgency - dist * 1.2) * techBonus,
              kind: 'DOCK_TO_RACK',
              dockIn: dockIn,
              pallet: pallet,
              dest: dest
            });
            break;
          } else if (
            truck.access.length === 1 &&
            truck.access[0] === 'GROUND' &&
            relayAllowed &&
            hasRackFleet &&
            canAnyTruckAndRackStorePallet(state, pallet)
          ) {
            const freeInStg = state.stagingIn.find(function (s) {
              return !s.pallet && !s.reservedBy;
            });
            if (freeInStg) {
              candidates.push({
                score: (88 + demurrageUrgency - dist * 1.2) * techBonus,
                kind: 'DOCK_TO_STAGING',
                dockIn: dockIn,
                pallet: pallet,
                stagingSlot: freeInStg
              });
              break;
            }
          }
        }
      }
    }

    candidates.sort(function (a, b) {
      return b.score - a.score;
    });
    return candidates;
  }

  function dispatchTaskForTruck(state, truck) {
    if (truck.status !== 'IDLE') return;

    // 1. Low battery -> seek free charger port
    if (truck.battery < 25) {
      if (tryAssignCharging(state, truck, false)) return;
      // Do not send critically drained trucks on new cargo hauls when all chargers are busy
      if (truck.battery <= 14) {
        if (truck.y >= 17.0 && truck.x >= 7.5 && truck.x <= 24.5) {
          tryParkOffChargerApron(state, truck, true);
        } else {
          truck.statusLabel = 'Waiting for Charger';
        }
        return;
      }
    }

    // 2-6. Normal cargo work
    const candidates = collectCargoCandidates(state, truck);
    for (let i = 0; i < candidates.length; i++) {
      if (startTask(state, truck, candidates[i])) {
        return;
      }
    }

    // 7. No immediate cargo work -> idle opportunity/top-up charging
    if ((truck.batteryType === 'LIION' && truck.battery < 78) || truck.battery < 50) {
      if (tryAssignCharging(state, truck, true)) return;
    }

    // 8. Never leave an idle finished truck parked inside charger stalls or apron
    if (truck.y >= 17.05 && truck.x >= 7.5 && truck.x <= 24.5) {
      tryParkOffChargerApron(state, truck, truck.battery < 25);
    }
  }

  function startTask(state, truck, cand) {
    if (cand.kind === 'DOCK_TO_RACK') {
      const path = KION.Pathfinding.findPath(
        state.grid,
        truck.x,
        truck.y,
        cand.dockIn.workCol,
        cand.dockIn.workRow,
        truck.access
      );
      if (!path) return false;
      cand.pallet.reservedBy = truck.id;
      cand.dest.slot.reservedBy = truck.id;
      truck.task = {
        type: 'DOCK_TO_RACK',
        phase: 'TO_PICKUP',
        dockId: cand.dockIn.id,
        palletId: cand.pallet.id,
        dest: {
          bayId: cand.dest.bay.id,
          slotId: cand.dest.slot.id,
          aisleCol: cand.dest.cell.aisleCol,
          aisleRow: cand.dest.cell.aisleRow,
          level: cand.dest.slot.level
        }
      };
      truck.path = path;
      truck.status = 'MOVING';
      truck.statusLabel = 'Inbound Unload -> ' + cand.dest.bay.id;
      return true;
    }

    if (cand.kind === 'DOCK_TO_STAGING') {
      const path = KION.Pathfinding.findPath(
        state.grid,
        truck.x,
        truck.y,
        cand.dockIn.workCol,
        cand.dockIn.workRow,
        truck.access
      );
      if (!path) return false;
      cand.pallet.reservedBy = truck.id;
      cand.stagingSlot.reservedBy = truck.id;
      truck.task = {
        type: 'DOCK_TO_STAGING',
        phase: 'TO_PICKUP',
        dockId: cand.dockIn.id,
        palletId: cand.pallet.id,
        stagingId: cand.stagingSlot.id,
        stagingX: cand.stagingSlot.x,
        stagingY: cand.stagingSlot.y
      };
      truck.path = path;
      truck.status = 'MOVING';
      truck.statusLabel = 'Relay Unload -> Staging';
      return true;
    }

    if (cand.kind === 'STAGING_TO_RACK') {
      const path = KION.Pathfinding.findPath(
        state.grid,
        truck.x,
        truck.y,
        cand.stagingSlot.x,
        cand.stagingSlot.y,
        truck.access
      );
      if (!path) return false;
      cand.pallet.reservedBy = truck.id;
      cand.dest.slot.reservedBy = truck.id;
      truck.task = {
        type: 'STAGING_TO_RACK',
        phase: 'TO_PICKUP',
        stagingId: cand.stagingSlot.id,
        palletId: cand.pallet.id,
        dest: {
          bayId: cand.dest.bay.id,
          slotId: cand.dest.slot.id,
          aisleCol: cand.dest.cell.aisleCol,
          aisleRow: cand.dest.cell.aisleRow,
          level: cand.dest.slot.level
        }
      };
      truck.path = path;
      truck.status = 'MOVING';
      truck.statusLabel = 'Putaway -> ' + cand.dest.bay.id;
      return true;
    }

    if (cand.kind === 'CROSS_DOCK_DIRECT') {
      const path = KION.Pathfinding.findPath(
        state.grid,
        truck.x,
        truck.y,
        cand.dockIn.workCol,
        cand.dockIn.workRow,
        truck.access
      );
      if (!path) return false;
      cand.pallet.reservedBy = truck.id;
      cand.dockOut.trailer.reservedSlotsBy[truck.id] =
        (cand.dockOut.trailer.reservedSlotsBy[truck.id] || 0) + 1;
      truck.task = {
        type: 'CROSS_DOCK_DIRECT',
        phase: 'TO_PICKUP',
        dockInId: cand.dockIn.id,
        dockOutId: cand.dockOut.id,
        palletId: cand.pallet.id
      };
      truck.path = path;
      truck.status = 'MOVING';
      truck.statusLabel = 'Cross-Dock -> ' + cand.dockOut.id;
      return true;
    }

    if (cand.kind === 'CROSS_DOCK_TO_STAGE') {
      const path = KION.Pathfinding.findPath(
        state.grid,
        truck.x,
        truck.y,
        cand.dockIn.workCol,
        cand.dockIn.workRow,
        truck.access
      );
      if (!path) return false;
      cand.pallet.reservedBy = truck.id;
      cand.stagingSlot.reservedBy = truck.id;
      truck.task = {
        type: 'CROSS_DOCK_TO_STAGE',
        phase: 'TO_PICKUP',
        dockInId: cand.dockIn.id,
        palletId: cand.pallet.id,
        stagingId: cand.stagingSlot.id,
        stagingX: cand.stagingSlot.x,
        stagingY: cand.stagingSlot.y
      };
      truck.path = path;
      truck.status = 'MOVING';
      truck.statusLabel = 'Cross-Dock -> Out Staging';
      return true;
    }

    if (cand.kind === 'STAGE_TO_OUTBOUND') {
      const path = KION.Pathfinding.findPath(
        state.grid,
        truck.x,
        truck.y,
        cand.stagingSlot.x,
        cand.stagingSlot.y,
        truck.access
      );
      if (!path) return false;
      cand.pallet.reservedBy = truck.id;
      cand.dockOut.trailer.reservedSlotsBy[truck.id] =
        (cand.dockOut.trailer.reservedSlotsBy[truck.id] || 0) + 1;
      truck.task = {
        type: 'STAGE_TO_OUTBOUND',
        phase: 'TO_PICKUP',
        stagingId: cand.stagingSlot.id,
        dockOutId: cand.dockOut.id,
        palletId: cand.pallet.id
      };
      truck.path = path;
      truck.status = 'MOVING';
      truck.statusLabel = 'Load Cross-Dock -> ' + cand.dockOut.id;
      return true;
    }

    if (cand.kind === 'PICK_OUTBOUND') {
      const first = cand.picks[0];
      const path = KION.Pathfinding.findPath(
        state.grid,
        truck.x,
        truck.y,
        first.cell.aisleCol,
        first.cell.aisleRow,
        truck.access
      );
      if (!path) return false;

      const queue = [];
      for (let i = 0; i < cand.picks.length; i++) {
        const pk = cand.picks[i];
        pk.pallet.reservedBy = truck.id;
        queue.push({
          bayId: pk.bay.id,
          slotId: pk.slot.id,
          aisleCol: pk.cell.aisleCol,
          aisleRow: pk.cell.aisleRow,
          level: pk.slot.level,
          palletId: pk.pallet.id
        });
      }
      cand.dockOut.trailer.reservedSlotsBy[truck.id] =
        (cand.dockOut.trailer.reservedSlotsBy[truck.id] || 0) + queue.length;

      truck.task = {
        type: 'PICK_OUTBOUND',
        phase: 'TO_PICKUP',
        dockOutId: cand.dockOut.id,
        pickQueue: queue,
        pickIndex: 0
      };
      truck.path = path;
      truck.status = 'MOVING';
      truck.statusLabel =
        queue.length > 1
          ? 'Batch Pick (' + queue.length + ') -> ' + cand.dockOut.id
          : 'Pick ' + first.bay.id + ' -> ' + cand.dockOut.id;
      return true;
    }

    return false;
  }

  function findRackSlotById(state, bayId, slotId) {
    const bay = state.bays.find(function (b) {
      return b.id === bayId;
    });
    if (!bay) return null;
    for (let c = 0; c < bay.cells.length; c++) {
      const cell = bay.cells[c];
      for (let s = 0; s < cell.slots.length; s++) {
        if (cell.slots[s].id === slotId) return cell.slots[s];
      }
    }
    return null;
  }

  function completeInboundTrailerIfEmpty(state, dock) {
    const tr = dock.trailer;
    if (!tr) return;
    if (tr.pallets.length > 0) return;

    if (tr.kind === 'CONTRACT_IN') {
      const handlingFee = tr.totalPallets * 45;
      state.cash += handlingFee;
      state.cumulativeOperatingProfit += handlingFee;
      state.dailyLedger.contractRevenue += handlingFee;
      state.totalLedger.contractRevenue += handlingFee;
      addPopup(state, dock.workCol, dock.workRow - 0.5, 'UNLOADED +€' + handlingFee.toLocaleString(), '#3B82F6');
    }

    dock.trailer = null;
    if (state.trailerQueueIn.length > 0) {
      const nextTr = state.trailerQueueIn.shift();
      dock.trailer = nextTr;
      nextTr.dockId = dock.id;
    }
    state.uiDirty = true;
  }

  function completeOutboundTrailerIfFull(state, dock) {
    const tr = dock.trailer;
    if (!tr) return;
    if (tr.loadedPallets.length < tr.requestedCount) return;

    const wmsMult = hasTech(state, 'dematic-wms') ? 1.12 : 1.0;
    const surgeMult =
      hasEvent(state, 'RETAIL_SURGE') &&
      (tr.cargoType === 'RETAIL' || tr.cargoType === 'ECOMMERCE')
        ? 1.3
        : 1.0;

    let basePay = 0;
    let bonus = 0;

    if (tr.kind === 'CONTRACT_OUT') {
      basePay = Math.round(tr.loadedPallets.length * tr.payoutPerPallet * wmsMult * surgeMult);
      if (tr.slaTimer > 0) {
        bonus = Math.round(basePay * tr.slaBonusRate);
      }
      state.cash += basePay + bonus;
      state.cumulativeOperatingProfit += basePay + bonus;
      state.dailyLedger.contractRevenue += basePay;
      state.totalLedger.contractRevenue += basePay;
      state.dailyLedger.slaBonuses += bonus;
      state.totalLedger.slaBonuses += bonus;

      const ctr = state.activeContracts.find(function (c) {
        return c.id === tr.contractId;
      });
      if (ctr) {
        ctr.palletsFulfilled += tr.loadedPallets.length;
        ctr.revenueEarned += basePay + bonus;
      }
    } else if (tr.kind === 'SPOT_OUT') {
      basePay = Math.round(tr.spotPayout * wmsMult * surgeMult);
      if (tr.slaTimer > 0) {
        bonus = Math.round(tr.spotBonus);
      }
      state.cash += basePay + bonus;
      state.cumulativeOperatingProfit += basePay + bonus;
      state.dailyLedger.spotRevenue += basePay;
      state.totalLedger.spotRevenue += basePay;
      state.dailyLedger.slaBonuses += bonus;
      state.totalLedger.slaBonuses += bonus;
    }

    state.ordersCompleted += 1;
    if (state.tutorialStep === 2) {
      state.tutorialStep = 3;
      pushNotification(state, 'First trailer fulfilled! Keep growing your KION fleet and expanding bays.', 'success');
    }

    if (KION.Audio) KION.Audio.playCash();
    addPopup(
      state,
      dock.parkCol - 0.3,
      dock.parkRow - 0.6,
      '+€' + (basePay + bonus).toLocaleString() + (bonus > 0 ? ' SLA!' : ''),
      '#10B981'
    );

    dock.trailer = null;
    if (state.trailerQueueOut.length > 0) {
      const nextTr = state.trailerQueueOut.shift();
      dock.trailer = nextTr;
      nextTr.dockId = dock.id;
    }
    checkCareerProgression(state);
    state.uiDirty = true;
  }

  function finishWorkPhase(state, truck) {
    const t = truck.task;
    if (!t) {
      truck.status = 'IDLE';
      truck.statusLabel = 'Ready';
      return;
    }

    if (t.type === 'DOCK_TO_RACK') {
      if (t.phase === 'DO_PICKUP') {
        const dock = state.docksIn.find(function (d) { return d.id === t.dockId; });
        let pallet = null;
        if (dock && dock.trailer) {
          const idx = dock.trailer.pallets.findIndex(function (p) { return p.id === t.palletId; });
          if (idx !== -1) {
            pallet = dock.trailer.pallets.splice(idx, 1)[0];
            completeInboundTrailerIfEmpty(state, dock);
          }
        }
        if (!pallet) {
          releaseSlotReservationsForTruck(state, truck.id);
          truck.task = null;
          truck.status = 'IDLE';
          return;
        }
        truck.carriedPallets.push(pallet);
        const path = KION.Pathfinding.findPath(
          state.grid,
          truck.x,
          truck.y,
          t.dest.aisleCol,
          t.dest.aisleRow,
          truck.access
        );
        if (!path) {
          rescueCarriedPallets(state, truck);
          releaseSlotReservationsForTruck(state, truck.id);
          truck.task = null;
          truck.status = 'IDLE';
          return;
        }
        t.phase = 'TO_DROPOFF';
        truck.path = path;
        truck.status = 'MOVING';
        truck.statusLabel = 'Putaway -> ' + t.dest.bayId;
        if (KION.Audio) KION.Audio.playPalletLift();
        return;
      }

      if (t.phase === 'DO_DROPOFF') {
        const slot = findRackSlotById(state, t.dest.bayId, t.dest.slotId);
        const pallet = truck.carriedPallets.pop();
        if (slot && pallet) {
          pallet.reservedBy = null;
          slot.reservedBy = null;
          slot.pallet = pallet;
          truck.palletsDelivered += 1;
          state.palletsMoved += 1;
          if (state.tutorialStep === 2) {
            addPopup(state, t.dest.aisleCol + 0.5, t.dest.aisleRow - 0.3, 'STORED', '#3B82F6');
          }
        }
        if (KION.Audio) KION.Audio.playPalletDrop();
        truck.task = null;
        truck.status = 'IDLE';
        truck.statusLabel = 'Ready';
        state.uiDirty = true;
        return;
      }
    }

    if (t.type === 'DOCK_TO_STAGING') {
      if (t.phase === 'DO_PICKUP') {
        const dock = state.docksIn.find(function (d) { return d.id === t.dockId; });
        let pallet = null;
        if (dock && dock.trailer) {
          const idx = dock.trailer.pallets.findIndex(function (p) { return p.id === t.palletId; });
          if (idx !== -1) {
            pallet = dock.trailer.pallets.splice(idx, 1)[0];
            completeInboundTrailerIfEmpty(state, dock);
          }
        }
        if (!pallet) {
          releaseSlotReservationsForTruck(state, truck.id);
          truck.task = null;
          truck.status = 'IDLE';
          return;
        }
        truck.carriedPallets.push(pallet);
        const path = KION.Pathfinding.findPath(
          state.grid,
          truck.x,
          truck.y,
          t.stagingX,
          t.stagingY,
          truck.access
        );
        t.phase = 'TO_DROPOFF';
        truck.path = path || [{ x: t.stagingX + 0.5, y: t.stagingY + 0.5 }];
        truck.status = 'MOVING';
        truck.statusLabel = 'To Inbound Staging';
        if (KION.Audio) KION.Audio.playPalletLift();
        return;
      }

      if (t.phase === 'DO_DROPOFF') {
        const stg = state.stagingIn.find(function (s) { return s.id === t.stagingId; });
        const pallet = truck.carriedPallets.pop();
        if (stg && pallet) {
          pallet.reservedBy = null;
          stg.reservedBy = null;
          stg.pallet = pallet;
          truck.palletsDelivered += 1;
          state.palletsMoved += 1;
        }
        if (KION.Audio) KION.Audio.playPalletDrop();
        truck.task = null;
        truck.status = 'IDLE';
        truck.statusLabel = 'Ready';
        return;
      }
    }

    if (t.type === 'STAGING_TO_RACK') {
      if (t.phase === 'DO_PICKUP') {
        const stg = state.stagingIn.find(function (s) { return s.id === t.stagingId; });
        let pallet = null;
        if (stg && stg.pallet) {
          pallet = stg.pallet;
          stg.pallet = null;
        }
        if (!pallet) {
          releaseSlotReservationsForTruck(state, truck.id);
          truck.task = null;
          truck.status = 'IDLE';
          return;
        }
        truck.carriedPallets.push(pallet);
        const path = KION.Pathfinding.findPath(
          state.grid,
          truck.x,
          truck.y,
          t.dest.aisleCol,
          t.dest.aisleRow,
          truck.access
        );
        t.phase = 'TO_DROPOFF';
        truck.path = path || [{ x: t.dest.aisleCol + 0.5, y: t.dest.aisleRow + 0.5 }];
        truck.status = 'MOVING';
        truck.statusLabel = 'Putaway -> ' + t.dest.bayId;
        if (KION.Audio) KION.Audio.playPalletLift();
        return;
      }

      if (t.phase === 'DO_DROPOFF') {
        const slot = findRackSlotById(state, t.dest.bayId, t.dest.slotId);
        const pallet = truck.carriedPallets.pop();
        if (slot && pallet) {
          pallet.reservedBy = null;
          slot.reservedBy = null;
          slot.pallet = pallet;
          truck.palletsDelivered += 1;
          state.palletsMoved += 1;
        }
        if (KION.Audio) KION.Audio.playPalletDrop();
        truck.task = null;
        truck.status = 'IDLE';
        truck.statusLabel = 'Ready';
        return;
      }
    }

    if (t.type === 'CROSS_DOCK_DIRECT') {
      if (t.phase === 'DO_PICKUP') {
        const dockIn = state.docksIn.find(function (d) { return d.id === t.dockInId; });
        const dockOut = state.docksOut.find(function (d) { return d.id === t.dockOutId; });
        let pallet = null;
        if (dockIn && dockIn.trailer) {
          const idx = dockIn.trailer.pallets.findIndex(function (p) { return p.id === t.palletId; });
          if (idx !== -1) {
            pallet = dockIn.trailer.pallets.splice(idx, 1)[0];
            completeInboundTrailerIfEmpty(state, dockIn);
          }
        }
        if (
          !pallet ||
          !dockOut ||
          !dockOut.trailer ||
          dockOut.trailer.kind !== 'SPOT_OUT' ||
          dockOut.trailer.spotOrderId !== pallet.spotOrderId
        ) {
          if (pallet) {
            truck.carriedPallets.push(pallet);
            rescueCarriedPallets(state, truck);
          }
          releaseSlotReservationsForTruck(state, truck.id);
          truck.task = null;
          truck.status = 'IDLE';
          truck.statusLabel = 'Ready';
          return;
        }
        truck.carriedPallets.push(pallet);
        const path = KION.Pathfinding.findPath(
          state.grid,
          truck.x,
          truck.y,
          dockOut.workCol,
          dockOut.workRow,
          truck.access
        );
        t.phase = 'TO_DROPOFF';
        truck.path = path || [{ x: dockOut.workCol + 0.5, y: dockOut.workRow + 0.5 }];
        truck.status = 'MOVING';
        truck.statusLabel = 'Cross-Dock -> ' + dockOut.id;
        if (KION.Audio) KION.Audio.playPalletLift();
        return;
      }

      if (t.phase === 'DO_DROPOFF') {
        const dockOut = state.docksOut.find(function (d) { return d.id === t.dockOutId; });
        const pallet = truck.carriedPallets.pop();
        if (
          dockOut &&
          dockOut.trailer &&
          dockOut.trailer.kind === 'SPOT_OUT' &&
          pallet &&
          dockOut.trailer.spotOrderId === pallet.spotOrderId
        ) {
          pallet.reservedBy = null;
          if (dockOut.trailer.reservedSlotsBy && dockOut.trailer.reservedSlotsBy[truck.id]) {
            dockOut.trailer.reservedSlotsBy[truck.id] = Math.max(0, dockOut.trailer.reservedSlotsBy[truck.id] - 1);
          }
          dockOut.trailer.loadedPallets.push(pallet);
          truck.palletsDelivered += 1;
          state.palletsMoved += 1;
          completeOutboundTrailerIfFull(state, dockOut);
        } else if (pallet) {
          truck.carriedPallets.push(pallet);
          rescueCarriedPallets(state, truck);
          releaseSlotReservationsForTruck(state, truck.id);
        }
        if (KION.Audio) KION.Audio.playPalletDrop();
        truck.task = null;
        truck.status = 'IDLE';
        truck.statusLabel = 'Ready';
        return;
      }
    }

    if (t.type === 'CROSS_DOCK_TO_STAGE') {
      if (t.phase === 'DO_PICKUP') {
        const dockIn = state.docksIn.find(function (d) { return d.id === t.dockInId; });
        let pallet = null;
        if (dockIn && dockIn.trailer) {
          const idx = dockIn.trailer.pallets.findIndex(function (p) { return p.id === t.palletId; });
          if (idx !== -1) {
            pallet = dockIn.trailer.pallets.splice(idx, 1)[0];
            completeInboundTrailerIfEmpty(state, dockIn);
          }
        }
        if (!pallet) {
          releaseSlotReservationsForTruck(state, truck.id);
          truck.task = null;
          truck.status = 'IDLE';
          truck.statusLabel = 'Ready';
          return;
        }
        truck.carriedPallets.push(pallet);
        const path = KION.Pathfinding.findPath(
          state.grid,
          truck.x,
          truck.y,
          t.stagingX,
          t.stagingY,
          truck.access
        );
        t.phase = 'TO_DROPOFF';
        truck.path = path || [{ x: t.stagingX + 0.5, y: t.stagingY + 0.5 }];
        truck.status = 'MOVING';
        truck.statusLabel = 'Cross-Dock -> Out Staging';
        if (KION.Audio) KION.Audio.playPalletLift();
        return;
      }

      if (t.phase === 'DO_DROPOFF') {
        const stg = state.stagingOut.find(function (s) { return s.id === t.stagingId; });
        const pallet = truck.carriedPallets.pop();
        if (stg && !stg.pallet && pallet) {
          pallet.reservedBy = null;
          stg.reservedBy = null;
          stg.pallet = pallet;
          truck.palletsDelivered += 1;
          state.palletsMoved += 1;
        } else if (pallet) {
          if (stg && stg.reservedBy === truck.id) stg.reservedBy = null;
          truck.carriedPallets.push(pallet);
          rescueCarriedPallets(state, truck);
          releaseSlotReservationsForTruck(state, truck.id);
        }
        if (KION.Audio) KION.Audio.playPalletDrop();
        truck.task = null;
        truck.status = 'IDLE';
        truck.statusLabel = 'Ready';
        return;
      }
    }

    if (t.type === 'STAGE_TO_OUTBOUND') {
      if (t.phase === 'DO_PICKUP') {
        const stg =
          state.stagingOut.find(function (s) { return s.id === t.stagingId; }) ||
          state.stagingIn.find(function (s) { return s.id === t.stagingId; });
        const dockOut = state.docksOut.find(function (d) { return d.id === t.dockOutId; });
        let pallet = null;
        if (stg && stg.pallet) {
          pallet = stg.pallet;
          stg.pallet = null;
        }
        if (
          !pallet ||
          !dockOut ||
          !dockOut.trailer ||
          dockOut.trailer.kind !== 'SPOT_OUT' ||
          dockOut.trailer.spotOrderId !== pallet.spotOrderId
        ) {
          if (pallet) {
            pallet.reservedBy = null;
            if (stg && !stg.pallet) {
              stg.pallet = pallet;
            } else {
              truck.carriedPallets.push(pallet);
              rescueCarriedPallets(state, truck);
            }
          }
          releaseSlotReservationsForTruck(state, truck.id);
          truck.task = null;
          truck.status = 'IDLE';
          truck.statusLabel = 'Ready';
          return;
        }
        truck.carriedPallets.push(pallet);
        const path = KION.Pathfinding.findPath(
          state.grid,
          truck.x,
          truck.y,
          dockOut.workCol,
          dockOut.workRow,
          truck.access
        );
        t.phase = 'TO_DROPOFF';
        truck.path = path || [{ x: dockOut.workCol + 0.5, y: dockOut.workRow + 0.5 }];
        truck.status = 'MOVING';
        truck.statusLabel = 'Load Outbound -> ' + dockOut.id;
        if (KION.Audio) KION.Audio.playPalletLift();
        return;
      }

      if (t.phase === 'DO_DROPOFF') {
        const dockOut = state.docksOut.find(function (d) { return d.id === t.dockOutId; });
        const pallet = truck.carriedPallets.pop();
        if (
          dockOut &&
          dockOut.trailer &&
          dockOut.trailer.kind === 'SPOT_OUT' &&
          pallet &&
          dockOut.trailer.spotOrderId === pallet.spotOrderId
        ) {
          pallet.reservedBy = null;
          if (dockOut.trailer.reservedSlotsBy && dockOut.trailer.reservedSlotsBy[truck.id]) {
            dockOut.trailer.reservedSlotsBy[truck.id] = Math.max(0, dockOut.trailer.reservedSlotsBy[truck.id] - 1);
          }
          dockOut.trailer.loadedPallets.push(pallet);
          truck.palletsDelivered += 1;
          state.palletsMoved += 1;
          completeOutboundTrailerIfFull(state, dockOut);
        } else if (pallet) {
          truck.carriedPallets.push(pallet);
          rescueCarriedPallets(state, truck);
          releaseSlotReservationsForTruck(state, truck.id);
        }
        if (KION.Audio) KION.Audio.playPalletDrop();
        truck.task = null;
        truck.status = 'IDLE';
        truck.statusLabel = 'Ready';
        return;
      }
    }

    if (t.type === 'PICK_OUTBOUND') {
      if (t.phase === 'DO_PICKUP') {
        const item = t.pickQueue[t.pickIndex];
        const slot = item ? findRackSlotById(state, item.bayId, item.slotId) : null;
        if (slot && slot.pallet) {
          const pallet = slot.pallet;
          slot.pallet = null;
          truck.carriedPallets.push(pallet);
          if (KION.Audio) KION.Audio.playPalletLift();
        }
        t.pickIndex += 1;
        if (t.pickIndex < t.pickQueue.length) {
          const nextItem = t.pickQueue[t.pickIndex];
          const nextPath = KION.Pathfinding.findPath(
            state.grid,
            truck.x,
            truck.y,
            nextItem.aisleCol,
            nextItem.aisleRow,
            truck.access
          );
          t.phase = 'TO_PICKUP';
          truck.path = nextPath || [{ x: nextItem.aisleCol + 0.5, y: nextItem.aisleRow + 0.5 }];
          truck.status = 'MOVING';
          truck.statusLabel = 'Batch Pick (' + (t.pickIndex + 1) + '/' + t.pickQueue.length + ')';
          return;
        }

        const dockOut = state.docksOut.find(function (d) { return d.id === t.dockOutId; });
        if (!dockOut) {
          rescueCarriedPallets(state, truck);
          releaseSlotReservationsForTruck(state, truck.id);
          truck.task = null;
          truck.status = 'IDLE';
          return;
        }
        const dropPath = KION.Pathfinding.findPath(
          state.grid,
          truck.x,
          truck.y,
          dockOut.workCol,
          dockOut.workRow,
          truck.access
        );
        t.phase = 'TO_DROPOFF';
        truck.path = dropPath || [{ x: dockOut.workCol + 0.5, y: dockOut.workRow + 0.5 }];
        truck.status = 'MOVING';
        truck.statusLabel = 'Ship (' + truck.carriedPallets.length + ') -> ' + dockOut.id;
        return;
      }

      if (t.phase === 'TO_DROPOFF' || t.phase === 'DO_DROPOFF') {
        const dockOut = state.docksOut.find(function (d) { return d.id === t.dockOutId; });
        if (dockOut && dockOut.trailer) {
          if (dockOut.trailer.reservedSlotsBy && dockOut.trailer.reservedSlotsBy[truck.id]) {
            delete dockOut.trailer.reservedSlotsBy[truck.id];
          }
          while (truck.carriedPallets.length > 0) {
            const p = truck.carriedPallets.pop();
            p.reservedBy = null;
            dockOut.trailer.loadedPallets.push(p);
            truck.palletsDelivered += 1;
            state.palletsMoved += 1;
          }
          completeOutboundTrailerIfFull(state, dockOut);
        } else {
          rescueCarriedPallets(state, truck);
        }
        if (KION.Audio) KION.Audio.playPalletDrop();
        truck.task = null;
        truck.status = 'IDLE';
        truck.statusLabel = 'Ready';
        return;
      }
    }
  }

  function updateTruck(state, truck, realDtSim) {
    if (truck.status === 'BROKEN') {
      truck.statusLabel = 'BROKEN — Repair Needed';
      return;
    }

    if (truck.status === 'IDLE') {
      // Gentle standby drain down to 15% floor while waiting idle
      if (truck.battery > 15) {
        truck.battery = Math.max(15, truck.battery - (realDtSim / truck.batteryCapacitySec) * 1.5);
      }
      dispatchTaskForTruck(state, truck);
      return;
    }

    if (truck.status === 'CHARGING') {
      const chg = state.chargers.find(function (c) {
        return truck.chargerRef && c.id === truck.chargerRef.chargerId;
      });
      if (!chg || !chg.type || !truck.chargerRef || chg.occupiedBy[truck.chargerRef.portIdx] !== truck.id) {
        truck.chargerRef = null;
        truck.task = null;
        truck.status = 'IDLE';
        truck.statusLabel = 'Ready';
        return;
      }

      const chgType = KION.DATA.CHARGER_TYPES[chg.type] || KION.DATA.CHARGER_TYPES.LEAD;
      let rateMult = chgType.chargeMultiplier;
      if (truck.batteryType === 'LEAD' && rateMult > 1.2) {
        rateMult = 1.15; // Lead-acid batteries can't accept full Li-Ion fast amps
      }
      if (hasTech(state, 'kion-liion-energy')) {
        rateMult *= 1.25;
      }

      const chargeRatePerSec = (100 / 32) * rateMult; // ~32s full Lead charge, ~11s Li-Ion fast charge at 1x
      const prevBatt = truck.battery;
      const gain = Math.min(100 - truck.battery, chargeRatePerSec * realDtSim);
      truck.battery += gain;

      // Electricity cost
      let kwhPrice = 0.08 * gain; // €8 full charge baseline
      if (hasTech(state, 'kion-liion-energy')) kwhPrice *= 0.65;
      if (hasEvent(state, 'GRID_PEAK_TARIFF')) kwhPrice *= 1.8;
      state.cash -= kwhPrice;
      state.cumulativeOperatingProfit -= kwhPrice;
      state.dailyLedger.electricity += kwhPrice;
      state.totalLedger.electricity += kwhPrice;

      truck.statusLabel = 'Charging ' + Math.round(truck.battery) + '%';

      // If opportunity charging, only preempt after meaningful gain (>= +10% or >= 85%) and only if this truck actually has compatible cargo work
      const fullEnough = truck.battery >= 99.8;
      const gainedSincePlug =
        truck.battery -
        (truck.task && typeof truck.task.startBattery === 'number' ? truck.task.startBattery : 0);
      const abortOpp = Boolean(
        truck.task &&
        truck.task.isOpportunity &&
        truck.battery >= 65 &&
        (gainedSincePlug >= 10 || truck.battery >= 85) &&
        collectCargoCandidates(state, truck).length > 0
      );

      if (fullEnough || abortOpp || prevBatt >= 99.9) {
        if (fullEnough || prevBatt >= 99.9) {
          truck.battery = 100;
        }
        chg.occupiedBy[truck.chargerRef.portIdx] = null;
        truck.chargerRef = null;
        truck.task = null;
        truck.status = 'IDLE';
        truck.statusLabel = 'Charged 100%';
        dispatchTaskForTruck(state, truck);
      }
      return;
    }

    if (truck.status === 'WORKING') {
      truck.workTimer -= realDtSim;
      truck.battery = Math.max(0, truck.battery - (realDtSim / truck.batteryCapacitySec) * 75);
      if (truck.workTimer <= 0) {
        finishWorkPhase(state, truck);
      }
      return;
    }

    if (truck.status === 'MOVING') {
      if (!truck.path || truck.path.length === 0) {
        onReachPathEnd(state, truck);
        return;
      }

      const target = truck.path[0];
      const dx = target.x - truck.x;
      const dy = target.y - truck.y;
      const dist = Math.hypot(dx, dy);

      let effSpeed = truck.speed;
      if (truck.wear >= 75) effSpeed *= 0.7;
      if (truck.battery <= 0.5) effSpeed *= 0.45; // Crawl to charger if completely drained
      if (hasTech(state, 'linde-safety-guard')) {
        effSpeed *= 1.12;
      } else {
        // Subtle proximity slowdown in tight spaces when another truck is very close
        for (let i = 0; i < state.trucks.length; i++) {
          const other = state.trucks[i];
          if (other.id === truck.id) continue;
          const od = Math.hypot(other.x - truck.x, other.y - truck.y);
          if (od < 1.15) {
            effSpeed *= 0.78;
            break;
          }
        }
      }

      const step = effSpeed * realDtSim;
      if (!(truck.task && truck.task.type === 'PARK_STANDBY' && truck.task.waitingForCharger)) {
        truck.battery = Math.max(0, truck.battery - (realDtSim / truck.batteryCapacitySec) * 65);
      }

      // Wear accrual
      const wearMult = truck.serviceContract ? 0.35 : 1.0;
      truck.wear = Math.min(100, truck.wear + realDtSim * truck.wearRate * 0.08 * wearMult);
      if (truck.serviceContract && truck.wear > 45) {
        truck.wear = 45; // Prevent breakdowns under KION Service Contract
      }
      if (truck.wear >= 100 && !truck.serviceContract && truck.carriedPallets.length === 0) {
        releaseSlotReservationsForTruck(state, truck.id);
        truck.task = null;
        truck.path = [];
        truck.status = 'BROKEN';
        truck.statusLabel = 'BROKEN — Repair Needed';
        if (KION.Audio) KION.Audio.playAlert();
        pushNotification(state, truck.name + ' broke down from unserviced wear! Repair in My Trucks.', 'danger');
        addPopup(state, truck.x, truck.y - 0.5, 'BREAKDOWN!', '#EF4444');
        return;
      }

      if (dist <= step || dist < 0.04) {
        truck.x = target.x;
        truck.y = target.y;
        truck.path.shift();
        if (truck.path.length === 0) {
          onReachPathEnd(state, truck);
        }
      } else {
        truck.x += (dx / dist) * step;
        truck.y += (dy / dist) * step;
        truck.angle = Math.atan2(dy, dx);
      }
    }
  }

  function onReachPathEnd(state, truck) {
    const t = truck.task;
    if (!t) {
      truck.status = 'IDLE';
      truck.statusLabel = 'Ready';
      return;
    }

    if (t.type === 'PARK_STANDBY') {
      truck.task = null;
      truck.status = 'IDLE';
      truck.statusLabel = t.waitingForCharger ? 'Waiting for Charger' : 'Ready';
      return;
    }

    if (t.type === 'CHARGE') {
      const chg = state.chargers.find(function (c) {
        return truck.chargerRef && c.id === truck.chargerRef.chargerId;
      });
      if (!chg || !chg.type || !truck.chargerRef || chg.occupiedBy[truck.chargerRef.portIdx] !== truck.id) {
        truck.chargerRef = null;
        truck.task = null;
        truck.status = 'IDLE';
        truck.statusLabel = 'Ready';
        return;
      }
      truck.x = t.targetX;
      truck.y = t.targetY;
      truck.status = 'CHARGING';
      truck.angle = Math.PI / 2;
      truck.statusLabel = 'Charging ' + Math.round(truck.battery) + '%';
      return;
    }

    let dur = truck.liftTime;
    if (t.phase === 'TO_PICKUP') {
      t.phase = 'DO_PICKUP';
      if (t.type === 'PICK_OUTBOUND' && t.pickQueue && t.pickQueue[t.pickIndex]) {
        dur *= 1 + (t.pickQueue[t.pickIndex].level - 1) * 0.25;
      }
      truck.workTimer = dur;
      truck.workTotal = dur;
      truck.status = 'WORKING';
      truck.statusLabel = 'Lifting Pallet';
      return;
    }

    if (t.phase === 'TO_DROPOFF') {
      t.phase = 'DO_DROPOFF';
      if (t.dest && t.dest.level) {
        dur *= 1 + (t.dest.level - 1) * 0.25;
      }
      truck.workTimer = dur;
      truck.workTotal = dur;
      truck.status = 'WORKING';
      truck.statusLabel = 'Placing Pallet';
      if (KION.Audio && Math.random() < 0.25) KION.Audio.playBackupBeep();
      return;
    }

    finishWorkPhase(state, truck);
  }

  function checkCareerProgression(state) {
    const tiers = KION.DATA.CAREER_TIERS;
    for (let i = state.careerTier; i < tiers.length; i++) {
      const next = tiers[i];
      const meetsProfit = state.cumulativeOperatingProfit >= next.reqCumProfit;
      const meetsOrders = state.ordersCompleted >= next.reqOrdersCompleted;
      const meetsDaily =
        !next.reqDailyProfit || ledgerOperatingProfit(state.dailyLedger) >= next.reqDailyProfit;

      if (meetsProfit && meetsOrders && meetsDaily) {
        state.careerTier = next.tier;
        if (next.tier === 5 && !state.victoryAchieved) {
          state.victoryAchieved = true;
        }
        if (KION.Audio) KION.Audio.playMilestone();
        pushNotification(
          state,
          'Milestone Unlocked: Tier ' + next.tier + ' — ' + next.name + '!',
          'success'
        );
        state.uiDirty = true;
      } else {
        break;
      }
    }
  }

  function triggerRandomEvent(state) {
    if (!state.trucks || state.trucks.length === 0) return;
    const pool = KION.DATA.DYNAMIC_EVENTS.filter(function (ev) {
      if (state.day < ev.minDay || hasEvent(state, ev.id)) return false;
      if (ev.id === 'SAFETY_AUDIT' && state.palletsMoved < 6) return false;
      return true;
    });
    if (pool.length === 0) return;
    const picked = pool[Math.floor(Math.random() * pool.length)];

    if (picked.id === 'VIP_CROSSDOCK') {
      const vipOffer = createSpotOffer(state, true);
      state.availableSpotOrders.unshift(vipOffer);
      if (state.availableSpotOrders.length > 4) state.availableSpotOrders.length = 4;
    } else if (picked.id === 'SAFETY_AUDIT') {
      state.cash += 2800;
      state.cumulativeOperatingProfit += 2800;
      state.dailyLedger.slaBonuses += 2800;
      state.totalLedger.slaBonuses += 2800;
    }

    state.activeEvents.push({
      id: picked.id,
      title: picked.title,
      desc: picked.desc,
      type: picked.type,
      remainingHours: picked.durationHours
    });
    if (KION.Audio) {
      if (picked.type === 'warning') KION.Audio.playAlert();
      else KION.Audio.playMilestone();
    }
    pushNotification(state, picked.title + ': ' + picked.desc, picked.type === 'warning' ? 'warning' : 'info');
    state.uiDirty = true;
  }

  function stepHourlyEconomy(state, deltaHours) {
    // 1. Wages, Lease Fees, Service Contracts
    let hourlyWages = 0;
    let hourlyLeases = 0;
    let hourlyService = 0;
    for (let i = 0; i < state.trucks.length; i++) {
      const trk = state.trucks[i];
      hourlyWages += trk.wagePerDay / 24;
      if (trk.ownership === 'LEASED') {
        hourlyLeases += trk.leasePerDay / 24;
      }
      if (trk.serviceContract) {
        hourlyService += SERVICE_FEE_PER_DAY / 24;
      }
    }

    const wCost = hourlyWages * deltaHours;
    const lCost = hourlyLeases * deltaHours;
    const sCost = hourlyService * deltaHours;
    state.cash -= wCost + lCost + sCost;
    state.cumulativeOperatingProfit -= wCost + lCost + sCost;
    state.dailyLedger.wages += wCost;
    state.dailyLedger.leases += lCost;
    state.dailyLedger.serviceFees += sCost;
    state.totalLedger.wages += wCost;
    state.totalLedger.leases += lCost;
    state.totalLedger.serviceFees += sCost;

    // 2. Passive Storage Revenue + Active Contract Retainers
    let hourlyStorage = 0;
    for (let b = 0; b < state.bays.length; b++) {
      const bay = state.bays[b];
      if (!bay.type) continue;
      for (let c = 0; c < bay.cells.length; c++) {
        for (let s = 0; s < bay.cells[c].slots.length; s++) {
          const p = bay.cells[c].slots[s].pallet;
          if (p) {
            hourlyStorage += KION.DATA.CARGO_TYPES[p.cargoType].storageFeePerHour;
          }
        }
      }
    }
    const stRev = hourlyStorage * deltaHours;
    state.cash += stRev;
    state.cumulativeOperatingProfit += stRev;
    state.dailyLedger.storageRevenue += stRev;
    state.totalLedger.storageRevenue += stRev;

    let hourlyRetainer = 0;
    for (let i = 0; i < state.activeContracts.length; i++) {
      hourlyRetainer += state.activeContracts[i].dailyRetainer / 24;
    }
    const retRev = hourlyRetainer * deltaHours;
    state.cash += retRev;
    state.cumulativeOperatingProfit += retRev;
    state.dailyLedger.retainerRevenue += retRev;
    state.totalLedger.retainerRevenue += retRev;

    // 3. Contract Trailer Schedules
    for (let i = state.activeContracts.length - 1; i >= 0; i--) {
      const ctr = state.activeContracts[i];
      ctr.remainingDays -= deltaHours / 24;
      ctr.nextInboundIn -= deltaHours;
      ctr.nextOutboundIn -= deltaHours;

      if (ctr.nextInboundIn <= 0 && ctr.remainingDays > 0.25) {
        ctr.nextInboundIn = ctr.inboundIntervalHours;
        enqueueOrDockInboundTrailer(state, createContractInboundTrailer(ctr));
      }

      if (ctr.nextOutboundIn <= 0) {
        ctr.nextOutboundIn = ctr.outboundIntervalHours;
        const storedCount = countStoredPalletsByCargo(state, ctr.cargoType);
        if (storedCount > 0) {
          const req = Math.min(storedCount, ctr.outboundPallets);
          enqueueOrDockOutboundTrailer(state, createContractOutboundTrailer(ctr, req));
        }
      }

      if (ctr.remainingDays <= 0) {
        // Spawn a clearance outbound trailer if pallets remain
        const leftover = countStoredPalletsByCargo(state, ctr.cargoType);
        if (leftover > 0) {
          enqueueOrDockOutboundTrailer(state, createContractOutboundTrailer(ctr, Math.min(leftover, 8)));
        }
        state.activeContracts.splice(i, 1);
        pushNotification(state, 'Contract completed: ' + ctr.title + '. Renew or pick a higher-tier contract!', 'info');
        state.uiDirty = true;
      }
    }

    // 4. Dock & Trailer Timers
    for (let i = 0; i < state.docksIn.length; i++) {
      const tr = state.docksIn[i].trailer;
      if (!tr) continue;
      tr.demurrageTimer -= deltaHours;
      if (tr.demurrageTimer <= 0 && !tr.penalized) {
        tr.penalized = true;
        state.cash -= tr.latePenalty;
        state.cumulativeOperatingProfit -= tr.latePenalty;
        state.dailyLedger.penalties += tr.latePenalty;
        state.totalLedger.penalties += tr.latePenalty;
        if (KION.Audio) KION.Audio.playAlert();
        addPopup(state, state.docksIn[i].parkCol + 0.5, state.docksIn[i].parkRow - 0.5, 'DEMURRAGE -€' + tr.latePenalty, '#EF4444');
        pushNotification(state, 'Demurrage fee -€' + tr.latePenalty + ' on ' + state.docksIn[i].id + '!', 'warning');
      }
    }

    for (let i = 0; i < state.docksOut.length; i++) {
      const tr = state.docksOut[i].trailer;
      if (!tr) continue;
      tr.slaTimer -= deltaHours;
      if (tr.slaTimer <= 0 && !tr.penalized) {
        tr.penalized = true;
        state.cash -= tr.latePenalty;
        state.cumulativeOperatingProfit -= tr.latePenalty;
        state.dailyLedger.penalties += tr.latePenalty;
        state.totalLedger.penalties += tr.latePenalty;
        if (KION.Audio) KION.Audio.playAlert();
        addPopup(state, state.docksOut[i].parkCol - 0.5, state.docksOut[i].parkRow - 0.5, 'LATE SLA -€' + tr.latePenalty, '#EF4444');
        pushNotification(state, 'Missed SLA penalty -€' + tr.latePenalty + ' on ' + state.docksOut[i].id + '!', 'warning');
      }
    }

    // 5. Spot Offer Expiry & Replenishment
    const isGuidedTutorial = state.gameMode === 'TUTORIAL' && !state.tutorialGraduated;
    for (let i = state.availableSpotOrders.length - 1; i >= 0; i--) {
      if (isGuidedTutorial) {
        state.availableSpotOrders[i].expiresInHours = Math.max(12, state.availableSpotOrders[i].expiresInHours);
      } else {
        state.availableSpotOrders[i].expiresInHours -= deltaHours;
        if (state.availableSpotOrders[i].expiresInHours <= 0) {
          state.availableSpotOrders.splice(i, 1);
          state.uiDirty = true;
        }
      }
    }
    if (state.availableSpotOrders.length < 2 && (isGuidedTutorial || Math.random() < deltaHours * 0.35)) {
      state.availableSpotOrders.push(createSpotOffer(state, false));
      state.uiDirty = true;
    }

    // 6. Active Events & Trigger
    for (let i = state.activeEvents.length - 1; i >= 0; i--) {
      state.activeEvents[i].remainingHours -= deltaHours;
      if (state.activeEvents[i].remainingHours <= 0) {
        state.activeEvents.splice(i, 1);
        state.uiDirty = true;
      }
    }
    state.nextEventInHours -= deltaHours;
    if (state.nextEventInHours <= 0) {
      state.nextEventInHours = 16 + Math.random() * 14;
      if (state.day >= 2 && !isGuidedTutorial) {
        triggerRandomEvent(state);
      }
    }

    // 7. Bankruptcy Check
    if (state.cash < BANKRUPTCY_LIMIT && !state.bankrupt) {
      state.bankrupt = true;
      state.speed = 0;
      if (KION.Audio) KION.Audio.playAlert();
      state.uiDirty = true;
    }
  }

  function step(state, realDt) {
    // Always animate popups even when paused
    const clampDt = Math.min(MAX_SIM_DT, Math.max(0, realDt));
    for (let i = state.popups.length - 1; i >= 0; i--) {
      state.popups[i].life -= clampDt;
      state.popups[i].y -= clampDt * 0.45;
      if (state.popups[i].life <= 0) {
        state.popups.splice(i, 1);
      }
    }

    if (!state.grid || state.grid.version !== state.gridVersion) {
      state.grid = KION.Pathfinding.createGrid(state);
    }

    if (state.speed === 0 || state.bankrupt) return;

    const simSec = clampDt * state.speed;
    const deltaHours = simSec * HOURS_PER_REAL_SEC;

    state.hour += deltaHours;
    state.totalHours += deltaHours;

    while (state.hour >= 24) {
      state.hour -= 24;
      state.day += 1;
      for (let i = 0; i < state.trucks.length; i++) {
        state.trucks[i].ageDays += 1;
      }
      const summary = {
        day: state.day - 1,
        revenue: Math.round(ledgerRevenue(state.dailyLedger)),
        opex: Math.round(ledgerOpex(state.dailyLedger)),
        netProfit: Math.round(ledgerOperatingProfit(state.dailyLedger))
      };
      state.dayHistory.unshift(summary);
      if (state.dayHistory.length > 14) state.dayHistory.length = 14;
      state.dailyLedger = createEmptyLedger();
      checkCareerProgression(state);
      saveModeState(state);
      state.uiDirty = true;
    }

    // Reconcile charger & cross-dock reservations and step trucks
    reconcileChargers(state);
    reconcileCrossDocks(state);
    for (let i = 0; i < state.trucks.length; i++) {
      updateTruck(state, state.trucks[i], simSec);
    }

    // Step economy & trailers
    stepHourlyEconomy(state, deltaHours);

    // 7-Day Challenge completion check
    if (
      state.gameMode === 'CHALLENGE' &&
      !state.challengeCompleted &&
      !state.endlessMode &&
      state.totalHours >= KION.DATA.CHALLENGE_CONFIG.DURATION_HOURS
    ) {
      state.day = 8;
      state.hour = 8.0;
      state.speed = 0;
      state.challengeCompleted = true;
      state.challengeResult = recordLeaderboardRun(state);
      if (KION.Audio) KION.Audio.playMilestone();
      pushNotification(
        state,
        '7-Day Profit Challenge Finished! Grade ' + state.challengeResult.entry.grade + ' (Rank #' + state.challengeResult.rank + ').',
        'success'
      );
      state.uiDirty = true;
      saveModeState(state);
    }
  }

  const SAVE_KEY = 'kion_warehouse_save_v1';

  function computeGrade(profit) {
    const grades = KION.DATA.CHALLENGE_CONFIG.GRADES;
    for (let i = 0; i < grades.length; i++) {
      if (profit >= grades[i].minProfit) return grades[i].grade;
    }
    return 'C';
  }

  function cloneSeedLeaderboard() {
    return KION.DATA.DEFAULT_LEADERBOARD.map(function (item) {
      return Object.assign({}, item);
    });
  }

  function createEmptyEnvelope() {
    return {
      envelopeVersion: 2,
      playerName: 'Logistics Mgr',
      tutorialCompleted: false,
      tutorialSave: null,
      challengeSave: null,
      leaderboard: cloneSeedLeaderboard()
    };
  }

  function readRawStorage() {
    try {
      let raw = null;
      if (window.AppleHost && typeof window.AppleHost.loadState === 'function') {
        raw = window.AppleHost.loadState();
      }
      if (!raw && window.AndroidHost && typeof window.AndroidHost.loadState === 'function') {
        raw = window.AndroidHost.loadState();
      }
      if (!raw) {
        raw = localStorage.getItem(SAVE_KEY);
      }
      return raw || null;
    } catch (_) {
      return null;
    }
  }

  function writeRawStorage(serialized) {
    try {
      localStorage.setItem(SAVE_KEY, serialized);
    } catch (_) {}
    try {
      if (window.AppleHost && typeof window.AppleHost.saveState === 'function') {
        window.AppleHost.saveState(serialized);
      }
    } catch (_) {}
    try {
      if (window.AndroidHost && typeof window.AndroidHost.saveState === 'function') {
        window.AndroidHost.saveState(serialized);
      }
    } catch (_) {}
  }

  function sortLeaderboardList(list) {
    list.sort(function (a, b) {
      if (b.profit !== a.profit) return b.profit - a.profit;
      return (b.orders || 0) - (a.orders || 0);
    });
    if (list.length > 20) list.length = 20;
    return list;
  }

  function loadEnvelope() {
    const raw = readRawStorage();
    if (!raw) return createEmptyEnvelope();
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.envelopeVersion === 2) {
        if (!Array.isArray(parsed.leaderboard) || parsed.leaderboard.length === 0) {
          parsed.leaderboard = cloneSeedLeaderboard();
        }
        sortLeaderboardList(parsed.leaderboard);
        return parsed;
      }
      // Migrate legacy v1 save into challengeSave
      if (parsed && parsed.version === 1 && Array.isArray(parsed.bays)) {
        parsed.gameMode = parsed.gameMode || 'CHALLENGE';
        const env = createEmptyEnvelope();
        env.challengeSave = JSON.stringify(parsed);
        saveEnvelope(env);
        return env;
      }
    } catch (_) {}
    return createEmptyEnvelope();
  }

  function saveEnvelope(env) {
    try {
      const serialized = JSON.stringify(env);
      writeRawStorage(serialized);
      return true;
    } catch (_) {
      return false;
    }
  }

  function sanitizePlayerName(name) {
    const clean = String(name || '').trim().slice(0, 18);
    return clean || 'Logistics Mgr';
  }

  function getPlayerName() {
    return loadEnvelope().playerName || 'Logistics Mgr';
  }

  function setPlayerName(name) {
    const env = loadEnvelope();
    env.playerName = sanitizePlayerName(name);
    saveEnvelope(env);
    return env.playerName;
  }

  function isTutorialCompleted() {
    return Boolean(loadEnvelope().tutorialCompleted);
  }

  function markTutorialCompleted() {
    const env = loadEnvelope();
    env.tutorialCompleted = true;
    saveEnvelope(env);
  }

  function getLeaderboard() {
    const env = loadEnvelope();
    return sortLeaderboardList(env.leaderboard).map(function (row) {
      return Object.assign({}, row);
    });
  }

  function recordLeaderboardRun(state, overrideName) {
    const env = loadEnvelope();
    const profit = Math.round(state.cumulativeOperatingProfit || 0);
    const name = overrideName ? sanitizePlayerName(overrideName) : (env.playerName || 'Logistics Mgr');
    env.playerName = name;

    const entry = {
      id: nextId('lb'),
      name: name,
      facility: (state.trucks ? state.trucks.length : 0) + ' Trucks · T' + (state.careerTier || 1),
      profit: profit,
      orders: state.ordersCompleted || 0,
      pallets: state.palletsMoved || 0,
      grade: computeGrade(profit),
      isPlayer: true,
      day: state.day || 8
    };

    env.leaderboard.push(entry);
    sortLeaderboardList(env.leaderboard);
    saveEnvelope(env);

    const rankIdx = env.leaderboard.findIndex(function (r) {
      return r.id === entry.id;
    });
    return {
      entry: Object.assign({}, entry),
      rank: rankIdx === -1 ? env.leaderboard.length : rankIdx + 1,
      totalEntries: env.leaderboard.length
    };
  }

  function updateLeaderboardEntryName(entryId, newName) {
    const clean = sanitizePlayerName(newName);
    const env = loadEnvelope();
    env.playerName = clean;
    for (let i = 0; i < env.leaderboard.length; i++) {
      if (env.leaderboard[i].id === entryId) {
        env.leaderboard[i].name = clean;
      }
    }
    saveEnvelope(env);
    return clean;
  }

  function saveModeState(state) {
    try {
      if (!state) return false;
      const env = loadEnvelope();
      const copy = Object.assign({}, state);
      delete copy.grid;
      delete copy.popups;
      const serialized = JSON.stringify(copy);
      if (state.gameMode === 'TUTORIAL') {
        env.tutorialSave = serialized;
      } else {
        env.challengeSave = serialized;
      }
      return saveEnvelope(env);
    } catch (_) {
      return false;
    }
  }

  function loadModeState(mode) {
    try {
      const env = loadEnvelope();
      const raw = mode === 'TUTORIAL' ? env.tutorialSave : env.challengeSave;
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.bays)) return null;
      parsed.gameMode = mode === 'TUTORIAL' ? 'TUTORIAL' : 'CHALLENGE';
      if (typeof parsed.guidedStep !== 'number') parsed.guidedStep = 0;
      parsed.tutorialGraduated = Boolean(parsed.tutorialGraduated);
      parsed.challengeCompleted = Boolean(parsed.challengeCompleted);
      parsed.popups = [];
      parsed.gridVersion = (parsed.gridVersion || 1) + 1;
      parsed.grid = KION.Pathfinding.createGrid(parsed);
      reconcileChargers(parsed);
      reconcileCrossDocks(parsed);
      parsed.uiDirty = true;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function getSavedModeSummary(mode) {
    const parsed = loadModeState(mode);
    if (!parsed) return null;
    return {
      exists: true,
      day: parsed.day || 1,
      hour: parsed.hour || 8,
      cash: Math.round(parsed.cash || 0),
      profit: Math.round(parsed.cumulativeOperatingProfit || 0),
      fleet: parsed.trucks ? parsed.trucks.length : 0,
      guidedStep: parsed.guidedStep || 0,
      tutorialGraduated: Boolean(parsed.tutorialGraduated),
      challengeCompleted: Boolean(parsed.challengeCompleted)
    };
  }

  function clearModeState(mode) {
    try {
      const env = loadEnvelope();
      if (mode === 'TUTORIAL') env.tutorialSave = null;
      else if (mode === 'CHALLENGE') env.challengeSave = null;
      else {
        env.tutorialSave = null;
        env.challengeSave = null;
      }
      saveEnvelope(env);
    } catch (_) {}
  }

  function saveState(state) {
    return saveModeState(state);
  }

  function loadState(mode) {
    return loadModeState(mode || 'CHALLENGE');
  }

  function clearSavedState(mode) {
    clearModeState(mode || 'CHALLENGE');
  }

  KION.Sim = {
    createInitialState: createInitialState,
    step: step,
    acquireEquipment: acquireEquipment,
    sellOrReturnTruck: sellOrReturnTruck,
    repairTruck: repairTruck,
    toggleServiceContract: toggleServiceContract,
    setTruckRole: setTruckRole,
    buildOrUpgradeRackBay: buildOrUpgradeRackBay,
    buildChargerBay: buildChargerBay,
    unlockDock: unlockDock,
    purchaseTech: purchaseTech,
    signContract: signContract,
    cancelContract: cancelContract,
    acceptSpotOrder: acceptSpotOrder,
    getStorageStats: getStorageStats,
    getModelById: getModelById,
    ledgerRevenue: ledgerRevenue,
    ledgerOpex: ledgerOpex,
    ledgerOperatingProfit: ledgerOperatingProfit,
    computeGrade: computeGrade,
    getPlayerName: getPlayerName,
    setPlayerName: setPlayerName,
    isTutorialCompleted: isTutorialCompleted,
    markTutorialCompleted: markTutorialCompleted,
    getLeaderboard: getLeaderboard,
    recordLeaderboardRun: recordLeaderboardRun,
    updateLeaderboardEntryName: updateLeaderboardEntryName,
    saveModeState: saveModeState,
    loadModeState: loadModeState,
    getSavedModeSummary: getSavedModeSummary,
    clearModeState: clearModeState,
    saveState: saveState,
    loadState: loadState,
    clearSavedState: clearSavedState
  };
})();
