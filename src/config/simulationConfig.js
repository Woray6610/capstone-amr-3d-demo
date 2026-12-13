/**
 * Capstone AMR 3D Simulation — Editable Configuration
 * All positions, dimensions, colors, camera presets, and timings live here.
 * Coordinates use Three.js Y-up (X: A -> B -> C, Y: height, Z: upper leg -> lower leg).
 * Note: Distances, docking angles, and cycle timings are illustrative for explaining the system flow.
 */

export const COLORS = {
  background: 0x0b1220,
  fog: 0x0b1220,
  navy: 0x152236,
  navyDark: 0x0d1624,
  floor: 0x26384d,
  floorGrid: 0x354b63,
  porcelain: 0xdce6f2,
  aluminum: 0x7b90a6,
  aluminumLight: 0xa4b6c8,
  gunmetal: 0x2a3646,
  rubber: 0x141a22,
  sensorGlass: 0x0a131f,
  amber: 0xf59e0b,      // A -> B -> A loop, M1 accent, gripper grip pads
  cyan: 0x22a8f5,       // B -> C -> B loop, M2/M3 accent, UR joint caps
  mint: 0x22d38a,       // Baskets & Station B transfer confirmation
  redLed: 0xef4444,
  white: 0xf1f5f9,
};

export const DIMENSIONS = {
  floorWidth: 14.2,
  floorDepth: 7.4,
  floorThickness: 0.36,

  tableHeight: 0.72,
  tableDepth: 0.78,
  tableAWidth: 1.88,
  tableCWidth: 1.80,

  amrDeckY: 0.45,
  m1: {
    length: 1.50,
    width: 0.88,
    cargoOffsetX: 0.42,
    cabinetOffsetX: -0.28,
    cabinetOffsetZ: -0.04,
    shoulderOffsetY: 1.38,
  },
  transport: {
    length: 1.28,
    width: 0.82,
  },

  basket: {
    length: 0.54,         // along X
    width: 0.40,          // along Z
    wallHeight: 0.29,
    gripHeight: 0.375,    // vertical center of top cross-handle above basket bottom (y = 0)
    handleThicknessZ: 0.046,
    handleHeightY: 0.038,
  },

  arm: {
    upperLength: 1.05,
    foreLength: 0.96,
    wristDrop: 0.25,      // wrist joint center -> gripper TCP (handle center)
    jawOpenInnerZ: 0.095,
    jawClosedInnerZ: 0.023, // exact half of handleThicknessZ (0.046 / 2) => flush contact
  },
};

export const POSITIONS = {
  // Dock centers on floor (y = 0)
  dockA: { x: -4.56, y: 0, z: 0 },
  dockBM1: { x: -0.68, y: 0, z: 0 },
  dockBTransport: { x: 0.82, y: 0, z: 0 },
  dockCTransport: { x: 4.80, y: 0, z: 0 },

  // Tables
  tableA: { x: -5.92, y: 0, z: 0.36 },
  tableC: { x: 6.16, y: 0, z: 0.36 },

  // Basket resting slots on A and C tables (y = tableHeight)
  pickupSlots: [
    { x: -5.92, y: DIMENSIONS.tableHeight, z: 0.74 }, // Basket 01 (Round 1 -> M2)
    { x: -5.92, y: DIMENSIONS.tableHeight, z: -0.02 }, // Basket 02 (Round 2 -> M3)
  ],
  unloadSlots: [
    { x: 6.16, y: DIMENSIONS.tableHeight, z: 0.74 }, // Basket 01 unload
    { x: 6.16, y: DIMENSIONS.tableHeight, z: -0.02 }, // Basket 02 unload
  ],

  // Fixed UR pedestal at Station C
  pedestalC: { x: 5.79, y: 0, z: -0.75 },
  pedestalCShoulderY: 1.12,

  // Confirmation sensor and photo-eye sit outside the vehicle swept paths.
  sensorB: { x: 0.07, y: 0, z: -1.02 },
  // Photo-eye sensor post at Station A
  sensorA: { x: -6.42, y: 0, z: 0.36 },
};

export const ROUTES = {
  mobile: { left: POSITIONS.dockA, right: POSITIONS.dockBM1, upperZ: -2.38, lowerZ: 1.72, radius: 0.87 },
  transport: { left: POSITIONS.dockBTransport, right: POSITIONS.dockCTransport, upperZ: -2.38, lowerZ: 1.72, radius: 0.87 },
};

export const TIMING = {
  roundDuration: 28.0,
  totalDuration: 56.0, // Two complete rounds: Round 1 -> M2, Round 2 -> M3

  // Local timestamps within each 28s round
  keys: {
    aWaitEnd: 1.0,
    aHover: 2.0,
    aDescend: 2.7,
    aGrip: 3.2,
    aLift: 4.0,
    aCarryM1: 5.2,
    aLowerM1: 5.9,
    aReleaseM1: 6.4,
    aRetract: 7.3,

    moveABStart: 7.5,
    moveABEnd: 10.3,

    // Station B transfer (both vehicles stationary)
    bInterlockEnd: 10.8,
    bHoverM1: 11.5,
    bDescendM1: 12.1,
    bGripM1: 12.6,
    bLiftM1: 13.4,
    bCarryDest: 14.9,
    bLowerDest: 15.7,
    bReleaseDest: 16.2,
    bRetract: 17.0,
    bConfirmHoldEnd: 17.7, // Sensor confirms before either vehicle moves

    // M1 returns to A; both transport AMRs depart together on opposite legs.
    moveReturnStart: 17.7,
    m1ReturnAEnd: 20.5,
    moveBCEnd: 20.4,

    // Station C unload (calm realistic arm sweep)
    cHover: 21.0,
    cDescend: 21.5,
    cGrip: 21.9,
    cLift: 22.5,
    cCarryTable: 23.9,
    cLowerTable: 24.5,
    cReleaseTable: 24.9,
    cRetract: 25.7,

  },

  // Jump points when clicking "ดูการส่งต่อที่ B"
  stationBJumpRound1: 9.8,
  stationBJumpRound2: 37.8,
};

export const CAMERAS = {
  overview: {
    position: [7.6, 12.2, 13.0],
    target: [0.15, 0.0, 0.85],
    fov: 35,
  },
  stationB: {
    position: [3.45, 3.85, 4.20],
    target: [-0.04, 0.74, -0.15],
    fov: 33,
  },
};
