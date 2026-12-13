(function () {
  'use strict';

  const KION = (window.KION = window.KION || {});

  const GRID = {
    COLS: 32,
    ROWS: 20,
    TILE: 40,
    WIDTH: 1280,
    HEIGHT: 800
  };

  const BRANDS = {
    BAOLI: {
      id: 'BAOLI',
      name: 'Baoli',
      tagline: 'Economy & Value Segment',
      color: '#0097A7',
      accent: '#4DD0E1',
      textColor: '#E0F7FA'
    },
    STILL: {
      id: 'STILL',
      name: 'STILL',
      tagline: 'Smart Intralogistics & Hamburg Engineering',
      color: '#F36F21',
      accent: '#FFB74D',
      textColor: '#FFF3E0'
    },
    LINDE: {
      id: 'LINDE',
      name: 'Linde MH',
      tagline: 'Precision Hydraulics & High Performance',
      color: '#E1251B',
      accent: '#FF6F61',
      textColor: '#FFEBEE'
    },
    DEMATIC: {
      id: 'DEMATIC',
      name: 'KION iGo / Dematic',
      tagline: 'Autonomous Mobile Robotics & WMS',
      color: '#F59E0B',
      accent: '#FDE68A',
      textColor: '#FFFBEB'
    }
  };

  const CARGO_TYPES = {
    STANDARD: {
      id: 'STANDARD',
      name: 'Standard Euro-Pallet',
      shortName: 'STD',
      weight: 1.2,
      color: '#3B82F6',
      stroke: '#93C5FD',
      basePayout: 210,
      storageFeePerHour: 3.5,
      requiresHeavy: false
    },
    RETAIL: {
      id: 'RETAIL',
      name: 'Retail FMCG Pallet',
      shortName: 'RTL',
      weight: 1.5,
      color: '#10B981',
      stroke: '#6EE7B7',
      basePayout: 250,
      storageFeePerHour: 4.0,
      requiresHeavy: false
    },
    HEAVY: {
      id: 'HEAVY',
      name: 'Heavy Machinery Crate',
      shortName: 'HVY',
      weight: 3.5,
      color: '#F59E0B',
      stroke: '#FCD34D',
      basePayout: 520,
      storageFeePerHour: 8.5,
      requiresHeavy: true
    },
    ECOMMERCE: {
      id: 'ECOMMERCE',
      name: 'E-Commerce Express Tote',
      shortName: 'ECM',
      weight: 0.8,
      color: '#E11D48',
      stroke: '#FDA4AF',
      basePayout: 235,
      storageFeePerHour: 3.0,
      requiresHeavy: false
    }
  };

  const RACK_TYPES = {
    WIDE: {
      id: 'WIDE',
      name: 'Wide-Aisle Heavy Rack',
      shortName: 'Wide-Aisle',
      cost: 8000,
      reconfigRefundRatio: 0.4,
      tierReq: 1,
      levels: 2,
      cellsPerBay: 12,
      capacity: 24,
      maxPalletWeight: 4.5,
      aisleAccess: 'WIDE',
      requiredTruckAccess: 'WIDE',
      groundLevelAllowed: true,
      color: '#F97316',
      desc: '24 pallets (2 levels). Level 1 accessible by Pallet Trucks; Levels 1-2 by Counterbalance+. Supports 3.5t Heavy Freight.'
    },
    HIGHBAY: {
      id: 'HIGHBAY',
      name: 'High-Bay Narrow-Aisle Rack',
      shortName: 'High-Bay',
      cost: 18000,
      reconfigRefundRatio: 0.4,
      tierReq: 2,
      levels: 4,
      cellsPerBay: 12,
      capacity: 48,
      maxPalletWeight: 2.0,
      aisleAccess: 'HIGHBAY',
      requiredTruckAccess: 'HIGHBAY',
      groundLevelAllowed: false,
      color: '#06B6D4',
      desc: '48 pallets (4 levels, max 2.0t). Requires Reach Trucks, Order Pickers, VNA, or Reach AGVs.'
    },
    VNA: {
      id: 'VNA',
      name: 'VNA Ultra-Dense Rack',
      shortName: 'VNA Rail',
      cost: 34000,
      reconfigRefundRatio: 0.4,
      tierReq: 3,
      levels: 7,
      cellsPerBay: 12,
      capacity: 84,
      maxPalletWeight: 2.0,
      aisleAccess: 'VNA',
      requiredTruckAccess: 'VNA',
      groundLevelAllowed: false,
      color: '#EAB308',
      desc: '84 pallets (7 levels, max 2.0t). Wire-guided ultra-dense storage requiring VNA Turret Trucks or Linde R-MATIC.'
    }
  };

  const CHARGER_TYPES = {
    LEAD: {
      id: 'LEAD',
      name: 'Lead-Acid Charger Bank',
      shortName: 'Lead-Acid',
      cost: 5500,
      tierReq: 1,
      ports: 3,
      chargeMultiplier: 1.0,
      supportsOpportunity: false,
      color: '#22C55E',
      desc: '3 standard charging bays (1.0x rate). Reliable baseline power for all electric trucks.'
    },
    LIION: {
      id: 'LIION',
      name: 'KION Li-Ion Fast-Charge Bank',
      shortName: 'Li-Ion Fast',
      cost: 14500,
      tierReq: 2,
      ports: 3,
      chargeMultiplier: 2.8,
      supportsOpportunity: true,
      color: '#E1251B',
      desc: '3 high-amperage Li-Ion bays (2.8x charge speed for Li-Ion trucks + automatic idle opportunity top-ups).'
    }
  };

  const DOCK_UPGRADES = {
    IN: {
      cost: 12000,
      tierReqByIndex: [1, 2, 3]
    },
    OUT: {
      cost: 12000,
      tierReqByIndex: [1, 2, 3]
    }
  };

  const WAREHOUSE_SLOTS = {
    RACK_BAYS: [
      { id: 'A1', label: 'Bay A1', rowGroup: 'NORTH', x: 8, y: 2, w: 4, h: 6, defaultType: 'WIDE' },
      { id: 'A2', label: 'Bay A2', rowGroup: 'NORTH', x: 12, y: 2, w: 4, h: 6, defaultType: null },
      { id: 'A3', label: 'Bay A3', rowGroup: 'NORTH', x: 16, y: 2, w: 4, h: 6, defaultType: null },
      { id: 'A4', label: 'Bay A4', rowGroup: 'NORTH', x: 20, y: 2, w: 4, h: 6, defaultType: null },
      { id: 'B1', label: 'Bay B1', rowGroup: 'SOUTH', x: 8, y: 10, w: 4, h: 6, defaultType: 'WIDE' },
      { id: 'B2', label: 'Bay B2', rowGroup: 'SOUTH', x: 12, y: 10, w: 4, h: 6, defaultType: null },
      { id: 'B3', label: 'Bay B3', rowGroup: 'SOUTH', x: 16, y: 10, w: 4, h: 6, defaultType: null },
      { id: 'B4', label: 'Bay B4', rowGroup: 'SOUTH', x: 20, y: 10, w: 4, h: 6, defaultType: null }
    ],
    CHARGER_BAYS: [
      { id: 'CHG-1', label: 'Charger Bank 1', x: 8, y: 17, w: 4, h: 2, portCols: [8, 9, 10], portRow: 18, defaultType: 'LEAD' },
      { id: 'CHG-2', label: 'Charger Bank 2', x: 12, y: 17, w: 4, h: 2, portCols: [12, 13, 14], portRow: 18, defaultType: null },
      { id: 'CHG-3', label: 'Charger Bank 3', x: 16, y: 17, w: 4, h: 2, portCols: [16, 17, 18], portRow: 18, defaultType: null },
      { id: 'CHG-4', label: 'Charger Bank 4', x: 20, y: 17, w: 4, h: 2, portCols: [20, 21, 22], portRow: 18, defaultType: null }
    ],
    DOCKS_IN: [
      { id: 'IN-1', label: 'Inbound Dock 1', col: 3, rows: [3, 4], parkCol: 1.5, parkRow: 3.5, workCol: 3.3, workRow: 3.5, defaultBuilt: true, tierReq: 1 },
      { id: 'IN-2', label: 'Inbound Dock 2', col: 3, rows: [8, 9], parkCol: 1.5, parkRow: 8.5, workCol: 3.3, workRow: 8.5, defaultBuilt: false, tierReq: 2 },
      { id: 'IN-3', label: 'Inbound Dock 3', col: 3, rows: [13, 14], parkCol: 1.5, parkRow: 13.5, workCol: 3.3, workRow: 13.5, defaultBuilt: false, tierReq: 3 }
    ],
    DOCKS_OUT: [
      { id: 'OUT-1', label: 'Outbound Dock 1', col: 28, rows: [3, 4], parkCol: 29.5, parkRow: 3.5, workCol: 27.7, workRow: 3.5, defaultBuilt: true, tierReq: 1 },
      { id: 'OUT-2', label: 'Outbound Dock 2', col: 28, rows: [8, 9], parkCol: 29.5, parkRow: 8.5, workCol: 27.7, workRow: 8.5, defaultBuilt: false, tierReq: 2 },
      { id: 'OUT-3', label: 'Outbound Dock 3', col: 28, rows: [13, 14], parkCol: 29.5, parkRow: 13.5, workCol: 27.7, workRow: 13.5, defaultBuilt: false, tierReq: 3 }
    ],
    INBOUND_STAGING: [
      { id: 'STG-IN-1', x: 4, y: 2 }, { id: 'STG-IN-2', x: 5, y: 2 },
      { id: 'STG-IN-3', x: 4, y: 5 }, { id: 'STG-IN-4', x: 5, y: 5 },
      { id: 'STG-IN-5', x: 4, y: 7 }, { id: 'STG-IN-6', x: 5, y: 7 },
      { id: 'STG-IN-7', x: 4, y: 10 }, { id: 'STG-IN-8', x: 5, y: 10 },
      { id: 'STG-IN-9', x: 4, y: 12 }, { id: 'STG-IN-10', x: 5, y: 12 },
      { id: 'STG-IN-11', x: 4, y: 15 }, { id: 'STG-IN-12', x: 5, y: 15 }
    ],
    OUTBOUND_STAGING: [
      { id: 'STG-OUT-1', x: 26, y: 2 }, { id: 'STG-OUT-2', x: 27, y: 2 },
      { id: 'STG-OUT-3', x: 26, y: 5 }, { id: 'STG-OUT-4', x: 27, y: 5 },
      { id: 'STG-OUT-5', x: 26, y: 7 }, { id: 'STG-OUT-6', x: 27, y: 7 },
      { id: 'STG-OUT-7', x: 26, y: 10 }, { id: 'STG-OUT-8', x: 27, y: 10 },
      { id: 'STG-OUT-9', x: 26, y: 12 }, { id: 'STG-OUT-10', x: 27, y: 12 },
      { id: 'STG-OUT-11', x: 26, y: 15 }, { id: 'STG-OUT-12', x: 27, y: 15 }
    ]
  };

  const EQUIPMENT_CATALOG = [
    {
      id: 'baoli-ep15',
      brand: 'BAOLI',
      name: 'Baoli EP 15-03',
      category: 'Pallet Truck',
      shape: 'pallet_jack',
      tierReq: 1,
      buyPrice: 6500,
      leasePerDay: 140,
      wagePerDay: 340,
      maxLoad: 1.5,
      access: ['GROUND'],
      speed: 2.5,
      liftTime: 1.4,
      batteryType: 'LEAD',
      batteryCapacitySec: 85,
      wearRate: 1.35,
      batchSize: 1,
      isAgv: false,
      summary: 'Budget entry pallet mover. Moves ground pallets, cross-dock orders, and level-1 Wide-Aisle spots.'
    },
    {
      id: 'baoli-kbe25',
      brand: 'BAOLI',
      name: 'Baoli KBE 25',
      category: 'Counterbalance',
      shape: 'counterbalance',
      tierReq: 1,
      buyPrice: 16500,
      leasePerDay: 320,
      wagePerDay: 400,
      maxLoad: 2.5,
      access: ['GROUND', 'WIDE'],
      speed: 2.8,
      liftTime: 1.5,
      batteryType: 'LEAD',
      batteryCapacitySec: 100,
      wearRate: 1.2,
      batchSize: 1,
      isAgv: false,
      summary: 'Cost-effective 2.5t electric counterbalance truck. Stacks full Wide-Aisle racks up to 2 levels.'
    },
    {
      id: 'linde-t20sp',
      brand: 'LINDE',
      name: 'Linde T20 SP',
      category: 'Fast Pallet Mover',
      shape: 'pallet_stand',
      tierReq: 1,
      buyPrice: 13500,
      leasePerDay: 260,
      wagePerDay: 410,
      maxLoad: 2.0,
      access: ['GROUND'],
      speed: 4.5,
      liftTime: 0.8,
      batteryType: 'LIION',
      batteryCapacitySec: 130,
      wearRate: 0.65,
      batchSize: 1,
      isAgv: false,
      summary: 'Stand-on Li-Ion speedster. Unbeatable for cross-dock sprints, dock unloading, and ground bays.'
    },
    {
      id: 'still-exhs25',
      brand: 'STILL',
      name: 'STILL EXH-S 25',
      category: 'Ride-On Pallet Mover',
      shape: 'pallet_stand',
      tierReq: 1,
      buyPrice: 14500,
      leasePerDay: 280,
      wagePerDay: 410,
      maxLoad: 2.5,
      access: ['GROUND'],
      speed: 4.2,
      liftTime: 0.85,
      batteryType: 'LIION',
      batteryCapacitySec: 155,
      wearRate: 0.68,
      batchSize: 1,
      isAgv: false,
      summary: '2.5t ride-on low-lift mover with long Li-Ion runtime for high-throughput dock staging.'
    },
    {
      id: 'still-rx20',
      brand: 'STILL',
      name: 'STILL RX 20-20',
      category: 'Electric Counterbalance',
      shape: 'counterbalance',
      tierReq: 1,
      buyPrice: 26000,
      leasePerDay: 480,
      wagePerDay: 430,
      maxLoad: 2.0,
      access: ['GROUND', 'WIDE'],
      speed: 3.6,
      liftTime: 1.05,
      batteryType: 'LIION',
      batteryCapacitySec: 145,
      wearRate: 0.62,
      batchSize: 1,
      isAgv: false,
      summary: 'Agile German Li-Ion counterbalance workhorse. Fast acceleration and low maintenance wear.'
    },
    {
      id: 'linde-e25',
      brand: 'LINDE',
      name: 'Linde E25',
      category: 'Twin-Drive Counterbalance',
      shape: 'counterbalance',
      tierReq: 1,
      buyPrice: 29500,
      leasePerDay: 540,
      wagePerDay: 450,
      maxLoad: 2.5,
      access: ['GROUND', 'WIDE'],
      speed: 3.9,
      liftTime: 0.95,
      batteryType: 'LIION',
      batteryCapacitySec: 140,
      wearRate: 0.55,
      batchSize: 1,
      isAgv: false,
      summary: 'Precision dual-pedal Linde E25 counterbalance. Premier Wide-Aisle speed and reliability.'
    },
    {
      id: 'still-fmx17',
      brand: 'STILL',
      name: 'STILL FM-X 17',
      category: 'High-Bay Reach Truck',
      shape: 'reach',
      tierReq: 2,
      buyPrice: 36000,
      leasePerDay: 650,
      wagePerDay: 480,
      maxLoad: 1.7,
      access: ['GROUND', 'WIDE', 'HIGHBAY'],
      speed: 3.3,
      liftTime: 0.95,
      batteryType: 'LIION',
      batteryCapacitySec: 150,
      wearRate: 0.62,
      batchSize: 1,
      isAgv: false,
      summary: 'Narrow-aisle Reach Truck unlocking 4-level High-Bay storage racks for Standard, Retail & E-Com pallets.'
    },
    {
      id: 'linde-r16hd',
      brand: 'LINDE',
      name: 'Linde R16 HD',
      category: 'Heavy-Duty Reach Truck',
      shape: 'reach',
      tierReq: 2,
      buyPrice: 41000,
      leasePerDay: 740,
      wagePerDay: 490,
      maxLoad: 2.0,
      access: ['GROUND', 'WIDE', 'HIGHBAY'],
      speed: 3.65,
      liftTime: 0.82,
      batteryType: 'LIION',
      batteryCapacitySec: 148,
      wearRate: 0.55,
      batchSize: 1,
      isAgv: false,
      summary: 'High-capacity 2.0t Reach Truck with rapid mast extension for brisk High-Bay aisle turns.'
    },
    {
      id: 'linde-e35hl',
      brand: 'LINDE',
      name: 'Linde E35 HL',
      category: 'Heavy 4.0t Counterbalance',
      shape: 'counterbalance_heavy',
      tierReq: 2,
      buyPrice: 46000,
      leasePerDay: 820,
      wagePerDay: 520,
      maxLoad: 4.0,
      access: ['GROUND', 'WIDE'],
      speed: 3.4,
      liftTime: 1.1,
      batteryType: 'LIION',
      batteryCapacitySec: 135,
      wearRate: 0.55,
      batchSize: 1,
      isAgv: false,
      summary: 'Heavy-lift 4.0t electric powerhouse required to handle 3.5t Heavy Machinery contracts.'
    },
    {
      id: 'still-opx20',
      brand: 'STILL',
      name: 'STILL OPX 20 Plus',
      category: 'Multi-Batch Order Picker',
      shape: 'order_picker',
      tierReq: 3,
      buyPrice: 32000,
      leasePerDay: 590,
      wagePerDay: 460,
      maxLoad: 2.0,
      access: ['GROUND', 'WIDE', 'HIGHBAY'],
      speed: 3.7,
      liftTime: 0.85,
      batteryType: 'LIION',
      batteryCapacitySec: 145,
      wearRate: 0.65,
      batchSize: 3,
      isAgv: false,
      summary: 'Carries up to 3 E-Commerce or Retail pallets in a single tour! Massive multiplier on Outbound fulfillment.'
    },
    {
      id: 'still-mxx',
      brand: 'STILL',
      name: 'STILL MX-X',
      category: 'VNA Turret Truck',
      shape: 'vna',
      tierReq: 3,
      buyPrice: 58000,
      leasePerDay: 1020,
      wagePerDay: 540,
      maxLoad: 1.6,
      access: ['GROUND', 'WIDE', 'HIGHBAY', 'VNA'],
      speed: 3.35,
      liftTime: 0.82,
      batteryType: 'LIION',
      batteryCapacitySec: 160,
      wearRate: 0.52,
      batchSize: 1,
      isAgv: false,
      summary: 'Very Narrow Aisle turret stacker serving ultra-dense 7-level VNA racks.'
    },
    {
      id: 'linde-k',
      brand: 'LINDE',
      name: 'Linde K VNA',
      category: 'Man-Up VNA Turret Truck',
      shape: 'vna',
      tierReq: 3,
      buyPrice: 64000,
      leasePerDay: 1100,
      wagePerDay: 550,
      maxLoad: 1.8,
      access: ['GROUND', 'WIDE', 'HIGHBAY', 'VNA'],
      speed: 3.55,
      liftTime: 0.75,
      batteryType: 'LIION',
      batteryCapacitySec: 165,
      wearRate: 0.48,
      batchSize: 1,
      isAgv: false,
      summary: 'Flagship KION VNA turret truck. Lightning cycle times in 7-level VNA, High-Bay, and Wide-Aisle bays.'
    },
    {
      id: 'still-exv-igo',
      brand: 'DEMATIC',
      name: 'STILL EXV iGo AGV',
      category: 'Autonomous Stacker AGV',
      shape: 'agv_stacker',
      tierReq: 4,
      requiresTech: 'dematic-wms',
      buyPrice: 58000,
      leasePerDay: 980,
      wagePerDay: 0,
      maxLoad: 1.8,
      access: ['GROUND', 'WIDE', 'HIGHBAY'],
      speed: 3.15,
      liftTime: 0.9,
      batteryType: 'LIION',
      batteryCapacitySec: 170,
      wearRate: 0.45,
      batchSize: 1,
      isAgv: true,
      summary: 'Unmanned iGo AGV stacker (€0 driver wages!). Operates 24/7 across Wide-Aisle and High-Bay racks.'
    },
    {
      id: 'linde-rmatic',
      brand: 'DEMATIC',
      name: 'Linde R-MATIC AGV',
      category: 'Autonomous Reach/VNA AGV',
      shape: 'agv_reach',
      tierReq: 4,
      requiresTech: 'dematic-wms',
      buyPrice: 84000,
      leasePerDay: 1380,
      wagePerDay: 0,
      maxLoad: 2.0,
      access: ['GROUND', 'WIDE', 'HIGHBAY', 'VNA'],
      speed: 3.45,
      liftTime: 0.8,
      batteryType: 'LIION',
      batteryCapacitySec: 180,
      wearRate: 0.4,
      batchSize: 1,
      isAgv: true,
      summary: 'Apex autonomous intralogistics robot (€0 wages). Full access to Wide-Aisle, High-Bay & 7-level VNA.'
    }
  ];

  const TECH_UPGRADES = [
    {
      id: 'linde-safety-guard',
      brand: 'LINDE',
      name: 'Linde Safety Guard',
      cost: 12000,
      tierReq: 1,
      desc: 'Ultra-wideband proximity zoning eliminates narrow-aisle intersection slowdowns (-25% traffic slowdown eliminated) and boosts aisle speed +12%.'
    },
    {
      id: 'still-nexxt-fleet',
      brand: 'STILL',
      name: 'STILL neXXt / Linde connect',
      cost: 15000,
      tierReq: 1,
      desc: 'Unlocks smart Staging Relay automation (Pallet Movers feed Rack Trucks seamlessly) and improves dispatcher task efficiency +15%.'
    },
    {
      id: 'kion-liion-energy',
      brand: 'LINDE',
      name: 'KION Li-Ion Energy Management',
      cost: 18000,
      tierReq: 2,
      desc: 'Smart peak-shaving & power recovery cuts charging electricity costs by 35% and boosts all charger bay speeds by +25%.'
    },
    {
      id: 'dematic-wms',
      brand: 'DEMATIC',
      name: 'Dematic iQ WMS & iGo Core',
      cost: 38000,
      tierReq: 4,
      desc: 'Unlocks autonomous STILL EXV iGo & Linde R-MATIC AGVs (€0 wages!), adds +1 batch slot to Order Pickers, and raises 3PL payouts +12%.'
    }
  ];

  const CONTRACT_TEMPLATES = [
    {
      id: 'local-europallet',
      client: 'RheinMain Wholesalers',
      title: 'Standard Euro-Pallet 3PL',
      cargoType: 'STANDARD',
      tierReq: 1,
      dailyRetainer: 550,
      payoutPerPallet: 260,
      slaBonusRate: 0.25,
      latePenalty: 420,
      inboundIntervalHours: 8.0,
      inboundPallets: 6,
      outboundIntervalHours: 8.5,
      outboundPallets: 5,
      demurrageHours: 14.0,
      slaHours: 13.0,
      requiredMinLoad: 1.2,
      requiredRackAccess: ['GROUND', 'WIDE'],
      durationDays: 6,
      desc: 'Steady 1.2t Standard pallets. Any Pallet Truck or Counterbalance can handle ground & Wide-Aisle storage.'
    },
    {
      id: 'metro-fmcg',
      client: 'EuroMart Retail AG',
      title: 'Regional FMCG Distribution',
      cargoType: 'RETAIL',
      tierReq: 1,
      dailyRetainer: 750,
      payoutPerPallet: 300,
      slaBonusRate: 0.30,
      latePenalty: 540,
      inboundIntervalHours: 7.5,
      inboundPallets: 7,
      outboundIntervalHours: 8.0,
      outboundPallets: 6,
      demurrageHours: 13.0,
      slaHours: 12.0,
      requiredMinLoad: 1.5,
      requiredRackAccess: ['GROUND', 'WIDE'],
      durationDays: 7,
      desc: 'Higher-volume 1.5t Retail pallets with crisp SLA bonuses for quick turnaround.'
    },
    {
      id: 'frankfurt-ecom',
      client: 'BlitzCommerce Fulfillment',
      title: 'High-Bay E-Commerce Express',
      cargoType: 'ECOMMERCE',
      tierReq: 2,
      dailyRetainer: 1250,
      payoutPerPallet: 295,
      slaBonusRate: 0.38,
      latePenalty: 800,
      inboundIntervalHours: 6.5,
      inboundPallets: 8,
      outboundIntervalHours: 6.5,
      outboundPallets: 8,
      demurrageHours: 11.5,
      slaHours: 10.5,
      requiredMinLoad: 0.8,
      requiredRackAccess: ['HIGHBAY', 'WIDE'],
      durationDays: 8,
      desc: 'Rapid 0.8t E-Commerce totes. High-Bay racks and STILL OPX Order Pickers turn huge SLA bonuses.'
    },
    {
      id: 'aschaffenburg-steel',
      client: 'Kranz Heavy Engineering',
      title: 'Heavy Machinery Industrial 3PL',
      cargoType: 'HEAVY',
      tierReq: 2,
      dailyRetainer: 1700,
      payoutPerPallet: 620,
      slaBonusRate: 0.30,
      latePenalty: 1150,
      inboundIntervalHours: 8.5,
      inboundPallets: 5,
      outboundIntervalHours: 9.0,
      outboundPallets: 4,
      demurrageHours: 14.0,
      slaHours: 13.0,
      requiredMinLoad: 3.5,
      requiredRackAccess: ['WIDE'],
      durationDays: 8,
      desc: '3.5t Heavy crates! Requires Linde E35 HL (4.0t) and Wide-Aisle Heavy Racks. Huge profit per pallet.'
    },
    {
      id: 'continental-retail',
      client: 'NordSud Hypermarkets',
      title: 'VNA National Mega-Retail',
      cargoType: 'RETAIL',
      tierReq: 3,
      dailyRetainer: 2500,
      payoutPerPallet: 360,
      slaBonusRate: 0.35,
      latePenalty: 1350,
      inboundIntervalHours: 6.0,
      inboundPallets: 10,
      outboundIntervalHours: 6.2,
      outboundPallets: 9,
      demurrageHours: 12.0,
      slaHours: 11.0,
      requiredMinLoad: 1.5,
      requiredRackAccess: ['HIGHBAY', 'VNA'],
      durationDays: 10,
      desc: 'Massive pallet flow built for High-Bay and 7-level VNA Turret bays + multiple docks.'
    },
    {
      id: 'prime-same-day',
      client: 'VeloParcel Europe',
      title: 'Same-Day E-Commerce Hub',
      cargoType: 'ECOMMERCE',
      tierReq: 3,
      dailyRetainer: 2800,
      payoutPerPallet: 345,
      slaBonusRate: 0.45,
      latePenalty: 1550,
      inboundIntervalHours: 5.5,
      inboundPallets: 10,
      outboundIntervalHours: 5.5,
      outboundPallets: 10,
      demurrageHours: 11.0,
      slaHours: 9.5,
      requiredMinLoad: 0.8,
      requiredRackAccess: ['HIGHBAY', 'VNA'],
      durationDays: 10,
      desc: 'Relentless express stream. STILL OPX 20 multi-batch pickers and Linde K VNA trucks shine here.'
    },
    {
      id: 'automotive-just-in-time',
      client: 'Bavaria Drivetrain GmbH',
      title: 'Tier-4 Automotive JIT Heavy + Std',
      cargoType: 'HEAVY',
      tierReq: 4,
      dailyRetainer: 3600,
      payoutPerPallet: 720,
      slaBonusRate: 0.40,
      latePenalty: 2000,
      inboundIntervalHours: 6.5,
      inboundPallets: 6,
      outboundIntervalHours: 6.8,
      outboundPallets: 6,
      demurrageHours: 12.0,
      slaHours: 10.5,
      requiredMinLoad: 3.5,
      requiredRackAccess: ['WIDE'],
      durationDays: 12,
      desc: 'High-stakes JIT industrial components requiring Linde E35 HL heavy trucks & Wide-Aisle bays.'
    },
    {
      id: 'pan-european-dematic',
      client: 'AlpenGlobal Logistics',
      title: '24/7 Smart Omnichannel Hub',
      cargoType: 'RETAIL',
      tierReq: 4,
      dailyRetainer: 4500,
      payoutPerPallet: 410,
      slaBonusRate: 0.42,
      latePenalty: 2200,
      inboundIntervalHours: 5.0,
      inboundPallets: 12,
      outboundIntervalHours: 5.0,
      outboundPallets: 12,
      demurrageHours: 11.5,
      slaHours: 10.0,
      requiredMinLoad: 1.5,
      requiredRackAccess: ['VNA', 'HIGHBAY'],
      durationDays: 14,
      desc: 'Flagship volume contract ideal for Dematic iQ WMS, iGo AGVs, VNA Turrets, and Li-Ion fast chargers.'
    }
  ];

  const CAREER_TIERS = [
    {
      tier: 1,
      name: 'Starter Depot',
      subtitle: 'Establish core receiving, Wide-Aisle racking & shipping',
      reqCumProfit: 0,
      reqOrdersCompleted: 0,
      unlocksText: 'Baoli & entry Linde/STILL trucks, Wide-Aisle Racks, 1 In/Out Dock'
    },
    {
      tier: 2,
      name: 'Regional Logistics Hub',
      subtitle: 'Expand into High-Bay storage, Heavy 3.5t freight & Li-Ion fast charging',
      reqCumProfit: 18000,
      reqOrdersCompleted: 4,
      unlocksText: 'High-Bay Racks, Linde E35 HL (4.0t), Reach Trucks, Li-Ion Chargers, Dock #2'
    },
    {
      tier: 3,
      name: 'High-Bay Distribution Center',
      subtitle: 'Deploy VNA Turret trucks and multi-batch Order Pickers at scale',
      reqCumProfit: 75000,
      reqOrdersCompleted: 14,
      unlocksText: '7-Level VNA Racks, Linde K / STILL MX-X, STILL OPX Pickers, Dock #3'
    },
    {
      tier: 4,
      name: 'Heavy & VNA Mega-Hub',
      subtitle: 'Automate intralogistics with Dematic iQ WMS & autonomous iGo AGVs',
      reqCumProfit: 220000,
      reqOrdersCompleted: 30,
      unlocksText: 'Dematic iQ WMS, STILL EXV iGo AGV, Linde R-MATIC AGV, Tier-4 Contracts'
    },
    {
      tier: 5,
      name: 'KION Smart Intralogistics Flagship',
      subtitle: 'Peak profitability & automated warehouse mastery achieved!',
      reqCumProfit: 500000,
      reqOrdersCompleted: 55,
      reqDailyProfit: 25000,
      unlocksText: 'Victory Milestone Reached — Endless Mode & Master Executive Leaderboard'
    }
  ];

  const DYNAMIC_EVENTS = [
    {
      id: 'RETAIL_SURGE',
      title: 'Peak Retail Surge',
      desc: 'Regional supermarkets spiked orders! +30% payout on all Retail & E-Commerce pallets for 18 hours.',
      durationHours: 18,
      type: 'positive',
      minDay: 2
    },
    {
      id: 'VIP_CROSSDOCK',
      title: 'Urgent VIP Cross-Dock Freight',
      desc: 'A high-priority express cross-dock manifest just landed with double spot bonus!',
      durationHours: 8,
      type: 'opportunity',
      minDay: 2
    },
    {
      id: 'GRID_PEAK_TARIFF',
      title: 'Grid Peak Power Tariff',
      desc: 'Regional electricity rates spiked +80% for 12 hours. KION Li-Ion Energy Mgmt mitigates most impact.',
      durationHours: 12,
      type: 'warning',
      minDay: 3
    },
    {
      id: 'SAFETY_AUDIT',
      title: 'KION Fleet Safety Excellence Bonus',
      desc: 'Clean aisle operations earned an immediate €2,800 safety & SLA compliance rebate!',
      durationHours: 6,
      type: 'positive',
      minDay: 2
    }
  ];

  const CHALLENGE_CONFIG = {
    DURATION_DAYS: 7,
    DURATION_HOURS: 168,
    GRADES: [
      { grade: 'S+', minProfit: 120000 },
      { grade: 'S', minProfit: 75000 },
      { grade: 'A', minProfit: 45000 },
      { grade: 'B', minProfit: 20000 },
      { grade: 'C', minProfit: -999999 }
    ]
  };

  const DEFAULT_LEADERBOARD = [
    { id: 'seed-1', name: 'H. Weber', facility: 'Hamburg Flagship', profit: 142500, orders: 34, pallets: 290, grade: 'S+', isSeed: true },
    { id: 'seed-2', name: 'M. Kowalski', facility: 'Rhein-Main Hub', profit: 96800, orders: 25, pallets: 212, grade: 'S', isSeed: true },
    { id: 'seed-3', name: 'C. Rossi', facility: 'Milan Cross-Dock', profit: 64200, orders: 18, pallets: 154, grade: 'A', isSeed: true },
    { id: 'seed-4', name: 'A. Lindqvist', facility: 'Nordic 3PL', profit: 41500, orders: 13, pallets: 108, grade: 'B', isSeed: true },
    { id: 'seed-5', name: 'J. Novak', facility: 'Aschaffenburg', profit: 24900, orders: 9, pallets: 74, grade: 'B', isSeed: true },
    { id: 'seed-6', name: 'S. Dubois', facility: 'Lyon Depot', profit: 12400, orders: 5, pallets: 42, grade: 'C', isSeed: true },
    { id: 'seed-7', name: 'T. Miller', facility: 'Trainee Shift', profit: 4800, orders: 2, pallets: 18, grade: 'C', isSeed: true }
  ];

  const TUTORIAL_STEPS = [
    {
      stepNum: 1,
      category: 'LAYOUT',
      title: 'Welcome to the KION Warehouse Floor',
      actionText: 'Review your depot layout below, then click "Next Step" to begin equipping your shift.',
      whyText: 'Freight enters West docks (IN-1), flows into Wide-Aisle Racks (A1/B1), and ships East (OUT-1). Electric trucks recharge at bottom stalls (CHG-1). Avoiding dock delays prevents heavy demurrage penalties.',
      pauseSim: true
    },
    {
      stepNum: 2,
      category: 'FLEET',
      title: 'Lease Your First Counterbalance Forklift',
      actionText: 'Click "Lease €2,475 down" on the Baoli KBE 25 in KION Shop.',
      whyText: 'A Counterbalance forklift accesses both Level-1 and Level-2 Wide-Aisle racks (all 48 starting slots, vs. 24 for ground-only jacks). Leasing for 15% down preserves €47,525 cash for second trucks and rack expansion.',
      pauseSim: true
    },
    {
      stepNum: 3,
      category: 'CONTRACTS',
      title: 'Open 3PL Client Contracts',
      actionText: 'Switch to the "3PL & Orders" tab on the management panel.',
      whyText: 'Every active forklift draws hourly operator wages and daily lease fees even when parked. You need immediate inbound pallet contracts so your fleet stays utilized and profitable.',
      pauseSim: true
    },
    {
      stepNum: 4,
      category: 'REVENUE',
      title: 'Sign Your First 3PL Contract',
      actionText: 'Click "Sign Contract" on Standard Euro-Pallet 3PL (RheinMain Wholesalers).',
      whyText: '3PL contracts generate three revenue streams: a €550/day retainer, €45/pallet inbound unloading fees, and €260/pallet outbound fulfillment plus a +25% SLA speed bonus.',
      pauseSim: true
    },
    {
      stepNum: 5,
      category: 'OPERATIONS',
      title: 'Start Shift & Watch Live Rack Putaway',
      actionTextStart: 'Click "2x" speed in the top bar to unpause the simulation.',
      actionTextWatch: 'Watch your Baoli KBE 25 unload pallets from IN-1 into Bay A1 (2 pallets completes this step).',
      whyText: 'Stored pallets earn hourly storage rent every hour they rest in your racks until the client outbound trailer arrives at OUT-1.',
      pauseSim: false
    },
    {
      stepNum: 6,
      category: 'CROSS-DOCK',
      title: 'Accept an Urgent Spot Cross-Dock',
      actionText: 'Open "3PL & Orders" (if needed) and click "Accept Cross-Dock" on a Spot Order.',
      whyText: 'Spot Cross-Docks spawn paired IN and OUT trailers at once — forklifts shuttle freight straight across the highway without rack storage for instant cash and a +35% SLA bonus.',
      pauseSim: true
    },
    {
      stepNum: 7,
      category: 'SCALING',
      title: 'Add a High-Speed Li-Ion Pallet Mover',
      actionText: 'Open "KION Shop" and lease (or buy) the 4.5 t/s Linde T20 SP Fast Pallet Mover.',
      whyText: 'Mixing a fast Li-Ion low-lift runner with your Counterbalance clears simultaneous cross-docks and dock unloads rapidly without tying up your rack stacker.',
      pauseSim: true
    },
    {
      stepNum: 8,
      category: 'MAINTENANCE',
      title: 'Activate KION Preventive Service',
      actionText: 'Open "My Trucks" and click "Service €110/d" on one of your active trucks.',
      whyText: 'Heavy use builds mechanical wear; unserviced trucks break down at 100% wear and halt dock throughput. A €110/day KION Service Contract caps wear at 45% permanently.',
      pauseSim: true
    },
    {
      stepNum: 9,
      category: 'GRADUATION',
      title: 'Inspect Live P&L & Upgrade Path',
      actionText: 'Open "Tech & P&L" to view today’s operating statement, then launch the 7-Day Challenge or keep practicing.',
      whyText: 'Track Operating Profit separately from fleet/rack CapEx. Use "Expand" to unlock High-Bay (48t) / VNA (84t) racks & Li-Ion fast chargers, and deploy KION neXXt / Dematic iQ AGVs (€0 driver wages) in Tech.',
      pauseSim: true
    }
  ];

  KION.DATA = {
    GRID,
    BRANDS,
    CARGO_TYPES,
    RACK_TYPES,
    CHARGER_TYPES,
    DOCK_UPGRADES,
    WAREHOUSE_SLOTS,
    EQUIPMENT_CATALOG,
    TECH_UPGRADES,
    CONTRACT_TEMPLATES,
    CAREER_TIERS,
    DYNAMIC_EVENTS,
    CHALLENGE_CONFIG,
    DEFAULT_LEADERBOARD,
    TUTORIAL_STEPS
  };
})();
