/**
 * Scene 5 — "Warehouse · ส่งกล่องตามออเดอร์" (Upgraded)
 * - True UR10e reach (1.30 m) at Station A & realistic 1.14 m mobile UR on AMR-UR
 * - Consistent AMR-UR hardware identity with Wrist Camera + QR scan at Sub-Warehouse
 * - Side Buffer / Reject Spur off Station A so Out-of-Stock boxes NEVER block the main conveyor!
 * - Matching-height Production Line roller infeed (0.40 m) for realistic unloading
 * - Safe-Frame cameras so zero HUD elements obscure Main WH, Standby AMRs, Sub-WH, or Production Line
 */

export const WAREHOUSE_META = {
  id: 'warehouse',
  menuLabel: 'Warehouse · ส่งกล่องตามออเดอร์',
  title: 'Warehouse · ส่งกล่องตามออเดอร์',
  badgeText: 'ฉากจำลองการประยุกต์ใช้ในโรงงาน',
  configPath: 'src/config/warehouseConfig.js',
};

export const WAREHOUSE_ORDER = {
  id: 'WH-ORD-01',
  boxId: 'BOX-W1',
  label: 'สิงห์ 2 + Crystal 1',
  destination: 'จุดส่ง · ไลน์ผลิต',
  required: { singha: 2, crystal: 1, total: 3 },
};

export const WAREHOUSE_CONFIG = {
  conveyor: {
    startX: -5.45,
    endX: -2.45,
    z: -0.60,
    topY: 0.72,
    width: 0.60,
    gateX: -3.75,
    // Side Buffer / Reject Spur for Out-of-Stock boxes (prevents Head-of-Line blocking!)
    bufferSpurPos: { x: -2.45, y: 0.72, z: 0.28 },
  },

  stationA: {
    urBase: { x: -1.80, y: 0, z: -1.26 },
    urShoulderY: 1.16,
    urUpper: 0.68, // True UR10e total reach = 1.30 m (max reach needed here <= 0.96 m!)
    urFore: 0.62,
    amrDock: { x: -1.18, z: -0.60, yaw: 0 },
    pickupPoint: { x: -2.45, y: 0.72, z: -0.60 },
  },

  standby: {
    amrNoArm: { x: -1.72, z: 1.75, yaw: Math.PI / 2 },
    amrWithUr: { x: -0.25, z: 1.75, yaw: Math.PI / 2 },
  },

  subWarehouse: {
    shelfPos: { x: 1.65, y: 0, z: -3.05 },
    shelfTopY: 0.76,
    dockPos: { x: 1.65, z: -2.02, yaw: 0 },
    qrCode: 'QR-SUB-CRYSTAL',
    crystalSlots: [
      { x: 1.35, y: 0.76, z: -2.92 },
      { x: 1.65, y: 0.76, z: -2.92 },
      { x: 1.95, y: 0.76, z: -2.92 },
    ],
  },

  productionLine: {
    dockPos: { x: 4.92, z: -0.60, yaw: 0 },
    dockPosSol2: { x: 4.70, z: -0.60, yaw: Math.PI }, // Diagonal clears Production Line even during 180° stationary pivot!
    lineCenter: { x: 5.95, z: -0.60 },
    infeedHeight: 0.40, // Matches AMR deck height (0.40–0.42 m) for smooth roller transfer!
  },

  amr: {
    noArm: { length: 1.04, width: 0.66, deckY: 0.40 },
    withUr: {
      length: 1.34,
      width: 0.78,
      deckY: 0.42,
      urOffsetX: 0.26,     // Front-mounted UR (consistent with Scene 4 M1!)
      cargoOffsetX: -0.32, // Rear cargo bay
      shoulderY: 1.08,
      armUpper: 0.60,      // Realistic 1.14 m reach
      armFore: 0.54,
    },
  },

  box: {
    length: 0.46,
    width: 0.32,
    height: 0.17,
    floorT: 0.016,
    gripHeight: 0.145, // Deep side-wall grip (6.5 cm wall contact, cross-rail +7 cm clear of bottle caps!)
    slotOffsets: [
      { x: -0.13, z: 0.0 },
      { x: 0.0, z: 0.0 },
      { x: 0.13, z: 0.0 },
    ],
  },

  routes: {
    direct: [
      { x: -1.18, z: -0.60 },
      { x: 4.85, z: -0.60 },
    ],
    detour: [
      { x: -1.18, z: -0.60 },
      { x: -0.10, z: -0.60 },
      { x: -0.10, z: -2.02 },
      { x: 1.65, z: -2.02 },
      { x: 3.35, z: -2.02 },
      { x: 3.35, z: -0.60 },
      { x: 4.85, z: -0.60 },
    ],
  },
};

export const WAREHOUSE_CAMERAS = {
  // Safe-Frame Overview: Main WH, Station A, Standby AMRs, Sub-WH, AND Production Line 100% clear of HUD!
  whOverview: {
    position: [0.15, 13.6, 12.6],
    target: [0.05, 0.20, -0.40],
    fov: 38,
  },
  // Close-up: Station A conveyor + Fixed UR lifting whole BOX-W1 + Buffer Spur
  whStationAClose: {
    position: [-1.45, 2.85, 2.55],
    target: [-1.85, 0.72, -0.68],
    fov: 35,
  },
  // Upgraded 3/4 Close-up: sees FULL Sub-Warehouse sign + Crystal shelf + AMR-UR + QR scan + pick!
  whSubWarehouseClose: {
    position: [3.55, 2.85, 0.55],
    target: [1.55, 0.72, -2.42],
    fov: 36,
  },
};

export const WAREHOUSE_TIMING = {
  conveyorStart: 0.4,
  gateScanStart: 1.7,
  gateScanEnd: 2.7,
  conveyorEnd: 3.4,
  bufferDivertEnd: 4.8,
  dispatchDecisionEnd: 5.2,
  outOfStockDuration: 8.5,

  amrDockStart: 5.2,
  amrDockEnd: 7.6,

  loadStart: 7.8,
  loadHoverConv: 8.4,
  loadDescendConv: 8.9,
  loadGripConv: 9.2,
  loadLiftConv: 9.7,
  loadCarryAmr: 10.4,
  loadLowerAmr: 10.9,
  loadReleaseAmr: 11.2,
  loadRetract: 11.7,

  sol1DepartStart: 11.9,
  sol1ArriveEnd: 16.4,
  sol1UnloadStart: 16.5,
  sol1UnloadEnd: 17.8,
  sol1TotalDuration: 19.2,

  sol2ToSubStart: 11.9,
  sol2ToSubEnd: 15.0,
  // Quick wrist-camera QR scan at Sub-Warehouse (consistent with Scene 4!)
  sol2QrScanStart: 15.1,
  sol2QrScanEnd: 16.2,
  sol2PickStart: 16.3,
  sol2PickHoverShelf: 16.85,
  sol2PickDescendShelf: 17.35,
  sol2PickGrip: 17.65,
  sol2PickLiftShelf: 18.10,
  sol2PickSwingClear: 18.55,
  sol2PickCarryBox: 19.00,
  sol2PickLowerBox: 19.45,
  sol2PickRelease: 19.75,
  sol2PickRetract: 20.30,
  sol2VerifyCompleteEnd: 21.1,
  sol2ToLineStart: 21.1,
  sol2ToLineEnd: 25.4,
  sol2UnloadStart: 25.5,
  sol2UnloadEnd: 26.8,
  sol2TotalDuration: 28.2,
};
