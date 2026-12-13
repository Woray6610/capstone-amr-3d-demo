/**
 * Scene 4 — "หยิบตามออเดอร์และส่งถึงจุดรับ" (Order-Picking & Multi-AMR Delivery System Flow)
 * Upgraded configuration:
 * - Renamed picking zone to "โซนหยิบสินค้า (T1–T5)" to avoid colliding with "จุดส่ง A"
 * - Realistic UR5e/UR10e mobile reach (arm mounted on front of M1 facing tables, reach <= 1.06 m)
 * - Powered Roller Handoff Bridge between M1 and M2/M3 (replaces floating box transfer)
 * - Empty Box Dispenser Rack beside picking lane (for dual/triple orders)
 * - Collision-free staging for M3 outside the Urgent Drop Zone
 */

export const ORDER_PICK_META = {
  id: 'orderPick',
  menuLabel: 'หยิบตามออเดอร์และส่งถึงจุดรับ',
  title: 'หยิบตามออเดอร์และส่งถึงจุดรับ · System Flow',
  configPath: 'src/config/orderPickConfig.js',
};

export const ORDER_PICK_CATALOG = {
  singha: {
    sku: 'singha',
    name: 'สิงห์ (ขวด)',
    shortName: 'สิงห์',
    shape: 'bottle',
    bodyColor: 0xfef3c7,
    labelColor: 0xeab308,
    accentColor: 0xdc2626,
    capColor: 0xf8fafc,
    badgeHex: '#eab308',
  },
  crystal: {
    sku: 'crystal',
    name: 'Crystal (ขวด)',
    shortName: 'Crystal',
    shape: 'bottle',
    bodyColor: 0xe0f2fe,
    labelColor: 0x0ea5e9,
    accentColor: 0x0284c7,
    capColor: 0x38bdf8,
    badgeHex: '#38bdf8',
  },
  obj3: {
    sku: 'obj3',
    name: 'น้ำแร่ (Object T3)',
    shortName: 'Object T3',
    shape: 'bottle',
    bodyColor: 0xd1fae5,
    labelColor: 0x10b981,
    accentColor: 0x059669,
    capColor: 0x34d399,
    badgeHex: '#10b981',
  },
  obj4: {
    sku: 'obj4',
    name: 'ชุดอุปกรณ์ (Object T4)',
    shortName: 'Object T4',
    shape: 'pack',
    bodyColor: 0xf97316,
    labelColor: 0xea580c,
    accentColor: 0xffedd5,
    capColor: 0xfdba74,
    badgeHex: '#f97316',
  },
  obj5: {
    sku: 'obj5',
    name: 'กล่องชิ้นงาน (Object T5)',
    shortName: 'Object T5',
    shape: 'pack',
    bodyColor: 0xa855f7,
    labelColor: 0x9333ea,
    accentColor: 0xf3e8ff,
    capColor: 0xd8b4fe,
    badgeHex: '#a855f7',
  },
};

export const ORDER_PICK_CONFIG = {
  stopoverTableEnabled: true,

  // Table dimensions (draft, รอวัดใน Lab)
  tableHeight: 0.74,
  tableWidth: 0.68,
  tableDepth: 0.58,

  // 5 Picking Tables T1–T5 inside "โซนหยิบสินค้า (T1–T5)"
  // M1 drives straight parallel along aisle x = -4.16 (yaw = -PI/2) and side-picks cleanly with UR10e!
  tables: [
    {
      id: 'T1',
      label: 'T1 · สิงห์',
      qrCode: 'QR-T1-SINGHA',
      sku: 'singha',
      pos: { x: -5.30, y: 0, z: -2.20 },
      dockPos: { x: -4.16, z: -2.28, yaw: -Math.PI / 2 },
      stockCount: 6,
      editable: false,
    },
    {
      id: 'T2',
      label: 'T2 · Crystal',
      qrCode: 'QR-T2-CRYSTAL',
      sku: 'crystal',
      pos: { x: -5.30, y: 0, z: -1.10 },
      dockPos: { x: -4.16, z: -1.18, yaw: -Math.PI / 2 },
      stockCount: 6,
      editable: false,
    },
    {
      id: 'T3',
      label: 'T3 · ปรับได้',
      qrCode: 'QR-T3-CUSTOM',
      sku: 'obj3',
      pos: { x: -5.30, y: 0, z: 0.0 },
      dockPos: { x: -4.16, z: -0.08, yaw: -Math.PI / 2 },
      stockCount: 4,
      editable: true,
    },
    {
      id: 'T4',
      label: 'T4 · ปรับได้',
      qrCode: 'QR-T4-CUSTOM',
      sku: 'obj4',
      pos: { x: -5.30, y: 0, z: 1.10 },
      dockPos: { x: -4.16, z: 1.02, yaw: -Math.PI / 2 },
      stockCount: 4,
      editable: true,
    },
    {
      id: 'T5',
      label: 'T5 · ปรับได้',
      qrCode: 'QR-T5-CUSTOM',
      sku: 'obj5',
      pos: { x: -5.30, y: 0, z: 2.20 },
      dockPos: { x: -4.16, z: 2.12, yaw: -Math.PI / 2 },
      stockCount: 4,
      editable: true,
    },
  ],

  // Empty box dispenser rack at north end of picking aisle (diagonal clears rack by 3 cm during 90° pivot!)
  emptyBoxRack: {
    x: -4.16,
    y: 0,
    z: -3.32,
    dockPos: { x: -4.16, z: -2.28, yaw: -Math.PI / 2 },
  },

  // Scenario 5 optional en-route stopover table (M1 side-picks parallel facing East -> straight to A!)
  stopoverTable: {
    id: 'T-EXTRA',
    label: 'โต๊ะเสริมระหว่างทาง · Crystal',
    qrCode: 'QR-EXTRA-CRYSTAL',
    sku: 'crystal',
    pos: { x: 0.75, y: 0, z: -2.95 },
    dockPos: { x: 0.75, z: -2.14, yaw: 0 }, // Side-picking parallel facing +X (13 cm clear of table!)
    stockCount: 4,
  },

  // Central Handoff Hub with Powered Roller Transfer Bridge (zero OBB overlap even during 180° pivot!)
  handoffHub: {
    center: { x: -0.35, z: -0.10 },
    senderDock: { x: -1.54, z: -0.10, yaw: Math.PI },
    receiverDock: { x: 0.66, z: -0.10, yaw: 0 },
    bridgeCenter: { x: -0.35, z: -0.10 },
    m2Staging: { x: 0.66, z: -0.10, yaw: 0 },
    m3Staging: { x: 0.66, z: 0.92, yaw: Math.PI / 2 }, // Faces North ready to pull cleanly into receiverDock!
    m1Home: { x: -4.16, z: -2.28, yaw: -Math.PI / 2 }, // Aligned in picking aisle facing South!
  },

  // Delivery Destinations A, B, C (clearly separated on right side)
  destinations: {
    A: {
      id: 'A',
      label: 'จุดส่ง A',
      color: '#22c55e',
      hex: 0x22c55e,
      pos: { x: 5.35, z: -2.05 },
      dockPos: { x: 4.75, z: -2.05 },
    },
    B: {
      id: 'B',
      label: 'จุดส่ง B',
      color: '#f59e0b',
      hex: 0xf59e0b,
      pos: { x: 5.35, z: -0.10 },
      dockPos: { x: 4.75, z: -0.10 },
    },
    C: {
      id: 'C',
      label: 'จุดส่ง C',
      color: '#38bdf8',
      hex: 0x38bdf8,
      pos: { x: 5.35, z: 1.85 },
      dockPos: { x: 4.75, z: 1.85 },
    },
  },

  // Allowed Urgent Drop Zone (Scenario 4 only; collision-free from M3 staging!)
  urgentZone: {
    minX: 1.25,
    maxX: 3.75,
    minZ: 1.75,
    maxZ: 3.15,
    defaultPin: { x: 2.50, z: 2.45 },
    label: 'พื้นที่รับงานด่วน (คลิกเลือกจุดรับนอก A/B/C)',
  },

  // Realistic AMR dimensions: M1 has front-mounted UR (+0.28) facing tables & rear cargo bay (-0.32)!
  amr: {
    m1: {
      length: 1.32,
      width: 0.78,
      deckY: 0.42,
      urOffsetX: 0.28,       // Front-mounted UR faces tables cleanly (no reaching over own box!)
      cargoOffsetX: -0.32,   // Rear cargo bay sits flush to Roller Bridge when docked at Hub!
      shoulderY: 1.06,
      armUpper: 0.66,        // Exact real UR10e mobile reach = 1.30 m (clean side-picking!)
      armFore: 0.64,
    },
    transport: { length: 1.00, width: 0.64, deckY: 0.42 }, // Matches bridge deck height 0.42 m!
  },

  box: {
    length: 0.44,
    width: 0.32,
    height: 0.16,
    floorT: 0.016,
    slotOffsets: [
      { x: -0.12, z: -0.055 },
      { x: 0.0, z: -0.055 },
      { x: 0.12, z: -0.055 },
      { x: -0.07, z: 0.065 },
      { x: 0.07, z: 0.065 },
    ],
  },
};

export const ORDER_PICK_CAMERAS = {
  // Safe-Frame Overview: entire Lab floor framed cleanly between Top HUDs & Bottom Dock!
  orderOverview: {
    position: [0.15, 13.4, 12.6],
    target: [0.05, 0.10, -0.15],
    fov: 38,
  },
  // Close-up: QR Scan & Picking at T1 / T2
  orderPickClose: {
    position: [-1.75, 2.75, 0.15],
    target: [-4.65, 0.85, -1.65],
    fov: 34,
  },
  // Close-up: Handoff Hub Roller Bridge (M1 sender <-> M2/M3 receiver)
  orderHandoffClose: {
    position: [-0.35, 3.20, 3.85],
    target: [-0.35, 0.48, -0.10],
    fov: 32,
  },
  // Close-up: Destinations A / B / C & Urgent Drop Zone
  orderDeliveryClose: {
    position: [2.25, 5.45, 6.65],
    target: [3.85, 0.30, 0.40],
    fov: 36,
  },
};
