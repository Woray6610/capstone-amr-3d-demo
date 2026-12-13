/**
 * Station A — "สถานี A · จัดชุดและรับตะกร้าขึ้น MiR200"
 * Dedicated editable configuration for the Station A 3D scene.
 *
 * Coordinate convention (Three.js Y-up, viewed from front of UR at +Z looking toward -Z):
 * - X < 0 (Left):   Empty basket staging slot (ช่องพักตะกร้าเปล่า)
 * - X = 0 (Center): Kitting & overhead QC fixture (แท่นจัดชุด + กล้องตรวจ QC)
 * - X > 0 (Right):  Separate Orange Block tray & Blue Ring tray (ถาดวัตถุดิบแยกชนิด)
 * - Z < 0 (Rear):   MiR200 docking bay & open departure corridor along +X
 *
 * Parameters tagged `status: 'รอวัดใน Lab'` are draft lab placeholders ready to be
 * updated once physical measurements and sensor model specs are confirmed in Lab.
 */

export const STATION_A_META = {
  id: 'stationA',
  menuLabel: 'สถานี A · จัดชุดและรับตะกร้าขึ้น MiR200',
  title: 'สถานี A · จัดชุดและรับตะกร้าขึ้น MiR200',
  configPath: 'src/config/stationAConfig.js',
};

export const STATION_A_RECIPES = {
  A: {
    id: 'A',
    label: 'Set A (บล็อกส้ม 3 ชิ้น)',
    shortLabel: 'Set A',
    slots: { P1: 'block', P2: 'block', P3: 'block' },
    expectedCounts: { block: 3, ring: 0 },
  },
  B: {
    id: 'B',
    label: 'Set B (บล็อกส้ม 2 + แหวนฟ้า 1)',
    shortLabel: 'Set B',
    slots: { P1: 'block', P2: 'block', P3: 'ring' },
    expectedCounts: { block: 2, ring: 1 },
  },
};

export const STATION_A_COLORS = {
  orangeBlock: 0xf97316,
  blueRing: 0x3b82f6,
  basketMint: 0x10b981,
  basketMintDark: 0x047857,
  mirTopShell: 0x4b5763,
  mirLowerTeal: 0x26485c,
  mirCyanLed: 0x22d3ee,
  wiseSlate: 0x2c3e50,
  wiseRingCyan: 0x38bdf8,
  sensorRedBeam: 0xef4444,
  sensorConfirmBeam: 0x22d38a,
  sensorWarnBeam: 0xf59e0b,
  cableSignalRed: 0xe11d48,
  cableEthernetBlue: 0x2563eb,
  cableCameraGreen: 0x22c55e,
};

export const STATION_A_DIMENSIONS = {
  // Aluminum T-slot workbench (UR3 table reference)
  table: {
    width: 1.68,          // X
    depth: 0.98,          // Z
    topY: 0.78,           // รอวัดใน Lab
    topThickness: 0.045,
    centerZ: -0.03,
    legSize: 0.048,
  },

  // Compact UR3-proportioned arm (scaled cleanly for draft tabletop + rear MiR200 reach)
  ur3: {
    baseFlangeRadius: 0.072,
    baseHeight: 0.16,
    upperLength: 0.58,    // รอวัดใน Lab (draft reach adjusted to bridge table -> rear MiR200)
    foreLength: 0.52,     // รอวัดใน Lab
    partWristDrop: 0.145, // Separate TCP drop for part picking (หัวจับชิ้นงาน: รอยืนยันจาก Lab)
    basketWristDrop: 0.165, // Separate TCP drop for basket lifting (หัวจับยกตะกร้า: รอยืนยันจาก Lab)
    partJawOpen: 0.056,
    partJawClosed: 0.030,
    basketJawOpen: 0.115,
    basketJawClosed: 0.072,
  },

  // Station A Basket (solid opaque upper/side rim for photoelectric sensor; open top for QC camera)
  basket: {
    length: 0.34,         // X
    width: 0.25,          // Z
    wallHeight: 0.16,     // Y (solid opaque rim/wall height)
    floorThickness: 0.018,
    gripHeight: 0.165,    // Distinct basket-lift grip point on rim lugs (รอวัดใน Lab)
  },

  // Parts (Orange chamfered block & Blue ring)
  parts: {
    blockSize: [0.060, 0.032, 0.060],
    ringSize: [0.060, 0.030, 0.060],
    gripCenterY: 0.018,   // Distinct part-picking grip height above slot floor
  },

  // MiR200 vehicle dimensions (approx 890 x 580 x 352 mm real spec)
  mir200: {
    length: 0.92,         // along heading (+X)
    width: 0.60,          // across aisle (Z)
    deckY: 0.36,          // รอวัดใน Lab (top cargo deck height)
  },
};

export const STATION_A_POSITIONS = {
  // UR3 mounting point on aluminum workbench (rear-center of tabletop)
  urBase: { x: 0.0, y: STATION_A_DIMENSIONS.table.topY, z: -0.34 },
  urShoulder: {
    x: 0.0,
    y: STATION_A_DIMENSIONS.table.topY + STATION_A_DIMENSIONS.ur3.baseHeight,
    z: -0.34,
  },

  // Left zone (-X): Empty basket staging (ช่องพักตะกร้าเปล่า)
  emptyBasketSlot: { x: -0.56, y: STATION_A_DIMENSIONS.table.topY, z: 0.14 },

  // Center zone (X = 0): Kitting & QC fixture jig directly under overhead camera
  qcFixtureCenter: { x: 0.0, y: STATION_A_DIMENSIONS.table.topY, z: 0.15 },

  // Three separated interior slots inside the basket (local offsets from basket center, visible from top camera)
  basketPartSlotsLocal: {
    P1: { x: -0.095, y: STATION_A_DIMENSIONS.basket.floorThickness, z: 0.0 },
    P2: { x: 0.0, y: STATION_A_DIMENSIONS.basket.floorThickness, z: 0.0 },
    P3: { x: 0.095, y: STATION_A_DIMENSIONS.basket.floorThickness, z: 0.0 },
  },

  // Right zone (+X): Separate raw-material trays (Orange Block tray & Blue Ring tray)
  blockTrayCenter: { x: 0.45, y: STATION_A_DIMENSIONS.table.topY, z: 0.19 },
  ringTrayCenter: { x: 0.61, y: STATION_A_DIMENSIONS.table.topY, z: -0.05 },

  // Individual divided cell offsets inside each tray (top of tray floor = table.topY + 0.014)
  blockTrayCells: [
    { x: 0.39, y: STATION_A_DIMENSIONS.table.topY + 0.014, z: 0.13 },
    { x: 0.51, y: STATION_A_DIMENSIONS.table.topY + 0.014, z: 0.13 },
    { x: 0.39, y: STATION_A_DIMENSIONS.table.topY + 0.014, z: 0.25 },
    { x: 0.51, y: STATION_A_DIMENSIONS.table.topY + 0.014, z: 0.25 },
  ],
  ringTrayCells: [
    { x: 0.61, y: STATION_A_DIMENSIONS.table.topY + 0.014, z: -0.14 },
    { x: 0.61, y: STATION_A_DIMENSIONS.table.topY + 0.014, z: -0.05 },
    { x: 0.61, y: STATION_A_DIMENSIONS.table.topY + 0.014, z: 0.04 },
  ],

  // Overhead QC camera mast & head (mounted on workbench edge, pointing straight down at qcFixtureCenter)
  cameraMastBase: { x: -0.34, y: STATION_A_DIMENSIONS.table.topY, z: 0.42 },
  cameraHead: { x: 0.0, y: 1.66, z: 0.15 }, // รอวัดใน Lab

  // Under/beside table Lab hardware (Controller, Linksys Router, Advantech WISE-4012)
  controllerBox: { x: 0.22, y: 0.0, z: -0.08 },
  routerBox: { x: 0.58, y: 0.0, z: 0.24 },
  wise4012: { x: 0.85, y: 0.54, z: -0.46 },

  // Rear MiR200 docking bay (behind UR, heading +X along open departure corridor)
  mirDock: { x: 0.0, y: 0.0, z: -1.14, yaw: 0 }, // รอวัดใน Lab (heading +X = open aisle)
  mirDepartureEnd: { x: 3.10, y: 0.0, z: -1.14, yaw: 0 },
  // Basket seat on top of MiR200 (local offset from MiR center)
  mirBasketLocalOffset: { x: 0.0, y: STATION_A_DIMENSIONS.mir200.deckY, z: 0.0 },

  // Symbolic Photoelectric Sensor on stand beside MiR200 dock (clear of +X wheel corridor)
  // Aims in +Z at the solid rear wall of the basket on MiR200, above the MiR200 deck surface
  photoSensorStand: { x: 0.0, y: 0.0, z: -1.72 }, // รอวัดใน Lab
  photoSensorBeamY: STATION_A_DIMENSIONS.mir200.deckY + 0.09, // 0.45m (9 cm above MiR200 deck, hits solid basket wall 0.36..0.52m)

  // UR3 safe retract poses
  urHomePose: { x: 0.0, y: 1.18, z: -0.06 },
  urQcClearPose: { x: -0.34, y: 1.24, z: -0.46 }, // Completely clear of overhead QC camera FOV
  urMirClearPose: { x: 0.0, y: 1.24, z: -0.05 }, // Completely clear of MiR200 rear dock envelope
  urMirBlockingPose: { x: 0.0, y: 0.84, z: -1.06 }, // Used for "แขนยังไม่พ้นรถ" interlock fault test
};

/**
 * Editable registry of parameters still pending physical Lab measurement.
 * Displayed in UI/docs so team members know exactly what to verify in Lab.
 */
export const LAB_MEASUREMENTS_PENDING = [
  { key: 'table.topY', label: 'ความสูงโต๊ะอะลูมิเนียม UR3', draftValue: '0.78 m', status: 'รอวัดใน Lab' },
  { key: 'ur3.reach_and_gripper', label: 'ระยะเอื้อม UR3 และหัวจับชิ้นงาน/หัวจับยกตะกร้า', draftValue: 'แยก TCP ชิ้นงาน 0.145 m / ตะกร้า 0.165 m', status: 'รอวัดใน Lab' },
  { key: 'mir200.deckY', label: 'ความสูงพื้นบรรทุก MiR200', draftValue: '0.36 m', status: 'รอวัดใน Lab' },
  { key: 'mirDock', label: 'ระยะจอดและทิศหัวรถ MiR200 หลังโต๊ะ UR', draftValue: 'z = -1.14 m, หัน +X', status: 'รอวัดใน Lab' },
  { key: 'photoSensor', label: 'รุ่น ความสูง และระยะตรวจ Photoelectric Sensor', draftValue: 'สูง 0.45 m (+9 cm เหนือพื้นรถ), ตั้งที่ z = -1.72 m', status: 'รอวัดใน Lab (รอยืนยันรุ่น/ระยะ)' },
  { key: 'cameraHead', label: 'ความสูงและมุมกล้องตรวจ QC เหนือแท่นกลาง', draftValue: 'y = 1.66 m มองลงตรง', status: 'รอวัดใน Lab' },
];

export const STATION_A_CAMERAS = {
  // มุมเฉียง: เห็น 3 โซนบนโต๊ะ + UR3 ยกตะกร้าไปรถด้านหลัง + ทิศออก MiR200 + Controller/Router/WISE
  stationAOblique: {
    position: [2.65, 2.25, 2.55],
    target: [0.10, 0.56, -0.35],
    fov: 35,
  },
  // มุมบน: เห็นผังโต๊ะ 3 โซน (ซ้ายตะกร้าเปล่า, กลาง QC + 3 ชิ้นงานชัดไม่ถูกกล้องบัง, ขวาบล็อกส้ม/แหวนฟ้า) + MiR200 ด้านหลัง
  stationATop: {
    position: [0.0, 3.85, 0.92],
    target: [0.0, 0.72, -0.20],
    fov: 34,
  },
  // มุมข้าง: เห็นพื้นบรรทุก MiR200, แนวตรวจ Photoelectric Sensor สูงกว่าผิวรถตัดขอบทึบตะกร้า, และเส้นไป WISE-4012
  stationASide: {
    position: [2.15, 0.76, -1.26],
    target: [0.0, 0.48, -1.18],
    fov: 28,
  },
};

export const STATION_A_TIMING = {
  // Phase 1: Pick empty basket from Left staging -> Center QC fixture (0.6 .. 4.4s)
  basketPickStart: 0.6,
  basketHoverLeft: 1.2,
  basketDescendLeft: 1.7,
  basketGripLeft: 2.0,
  basketLiftLeft: 2.5,
  basketCarryCenter: 3.2,
  basketLowerCenter: 3.7,
  basketReleaseCenter: 4.0,
  basketRetractCenter: 4.4,

  // Phase 2: Pick 3 parts from Right trays -> Basket P1, P2, P3 (4.5 .. 13.5s, 3.0s each)
  partStart: [4.5, 7.5, 10.5],
  partDuration: 3.0,
  partOffsets: {
    hoverTray: 0.50,
    descendTray: 0.85,
    grip: 1.10,
    liftTray: 1.45,
    carrySlot: 1.95,
    descendSlot: 2.30,
    release: 2.55,
    liftSlot: 2.85,
    done: 3.00,
  },

  // Phase 3: UR retracts clear of camera FOV & Overhead Camera QC inspection (13.5 .. 16.5s)
  qcRetractEnd: 14.3,
  qcInspectStart: 14.5,
  qcInspectEnd: 16.5,

  // Terminal duration if QC fails (basket stays at Center QC fixture)
  qcFailDuration: 18.0,

  // Phase 4: QC PASS -> UR lifts full basket from Center QC fixture -> rear MiR200 (16.8 .. 21.8s)
  loadStart: 16.8,
  loadHoverCenter: 17.4,
  loadDescendCenter: 17.9,
  loadGripCenter: 18.2,
  loadLiftCenter: 18.9,
  loadSwingRear: 20.1,
  loadLowerMir: 20.8,
  loadReleaseMir: 21.2,
  loadLiftMir: 21.8,

  // Phase 5: Arm retract & Photoelectric Sensor confirmation interlock (21.8 .. 24.4s)
  armClearEnd: 23.0,
  sensorCheckStart: 22.0,
  sensorConfirmTime: 23.2,
  interlockHoldEnd: 24.2,

  // Phase 6: MiR200 departure along open corridor (+X) when BOTH armClear && sensorConfirmed
  mirDepartStart: 24.2,
  mirDepartEnd: 28.0,
  totalDuration: 29.0,
};
