import rawPreset from './presets/ur-kitting-qc.preset.json';
import { CAMERAS, POSITIONS } from './simulationConfig.js';

/**
 * Runtime loader & resolver for the "UR จัดชุด A/B + ตรวจด้วยกล้อง" preset.
 * Resolves `reuse` references against `simulationConfig.js` so both scenes share exact anchors.
 */

const REUSE_ANCHORS = {
  'POSITIONS.tableA': POSITIONS.tableA,
  'POSITIONS.pickupSlots[0]': POSITIONS.pickupSlots[0],
  'POSITIONS.dockA': POSITIONS.dockA,
  'POSITIONS.dockBM1': POSITIONS.dockBM1,
  'POSITIONS.dockBTransport': POSITIONS.dockBTransport,
  'POSITIONS.dockCTransport': POSITIONS.dockCTransport,
  'POSITIONS.tableC': POSITIONS.tableC,
  'POSITIONS.unloadSlots[0]': POSITIONS.unloadSlots[0],
  'POSITIONS.pedestalC': POSITIONS.pedestalC,
};

const REUSE_CAMERAS = {
  'CAMERAS.overview': CAMERAS.overview,
  'CAMERAS.stationB': CAMERAS.stationB,
};

function toVecObj(arr) {
  return { x: arr[0], y: arr[1], z: arr[2] };
}

function resolveAnchor(entry) {
  if (entry.reuse && REUSE_ANCHORS[entry.reuse]) {
    return { ...REUSE_ANCHORS[entry.reuse] };
  }
  return toVecObj(entry.position);
}

function resolveCamera(entry) {
  if (entry.reuse && REUSE_CAMERAS[entry.reuse]) {
    const c = REUSE_CAMERAS[entry.reuse];
    return {
      position: [...c.position],
      target: [...c.target],
      fov: c.fov,
    };
  }
  return {
    position: [...entry.position],
    target: [...entry.target],
    fov: entry.fov,
  };
}

export const KITTING_PRESET = rawPreset;

export const KITTING_CAMERAS = {
  stationAKitting: resolveCamera(rawPreset.cameras.stationAKitting),
  transportOverview: resolveCamera(rawPreset.cameras.transportOverview),
  stationBHandoff: resolveCamera(rawPreset.cameras.stationBHandoff),
};

export const KITTING_ANCHORS = Object.fromEntries(
  Object.entries(rawPreset.anchors).map(([k, v]) => [k, resolveAnchor(v)])
);

export const KITTING_OBJECTS = Object.fromEntries(
  rawPreset.addObjects.map((obj) => [obj.id, obj])
);

// Separate part-gripper jaw parameters (independent from DIMENSIONS.arm basket-handle gripper!)
export const PART_GRIPPER_SPEC = {
  wristDrop: 0.21,
  jawOpenInnerZ: 0.064,
  // Half of part width (0.072 / 2 = 0.036) => flush side-face contact at part center height
  jawClosedInnerZ: 0.036,
};

// Local slot pocket floors relative to tray-carrier root (from preset JSON)
export const TRAY_SLOTS_LOCAL = {
  S1: toVecObj(rawPreset.tray.slots.S1),
  S2: toVecObj(rawPreset.tray.slots.S2),
  S3: toVecObj(rawPreset.tray.slots.S3),
};

// Illustrative single-clock timestamps for the kitting + QC + optional AMR transport scene
export const KITTING_TIMING = {
  // Phase 1: Order selection pause
  selectEnd: 0.8,

  // Phase 2: 3 pick-and-place cycles (S1, S2, S3)
  // Each slot takes 3.2s: hoverFeed(0.5), descendFeed(0.35), grip(0.25), liftFeed(0.35),
  // carrySlot(0.55), descendSlot(0.35), release(0.25), liftSlot(0.35), transition(0.25)
  slotStart: [0.8, 4.0, 7.2],
  slotDuration: 3.2,
  slotOffsets: {
    hoverFeed: 0.50,
    descendFeed: 0.85,
    grip: 1.10,
    liftFeed: 1.45,
    carrySlot: 2.00,
    descendSlot: 2.35,
    release: 2.60,
    liftSlot: 2.95,
    done: 3.20,
  },

  // Arm retracts clear of the overhead QC camera frame
  armRetractEnd: 11.2,

  // Phase 3: Simulated camera QC inspection
  inspectStart: 11.4,
  inspectEnd: 13.4,

  // Phase 4: Terminal duration when transport disabled or QC fails
  kittingOnlyDuration: 15.0,

  // Phase 5 (when transportEnabled && QC_PASS): reuse A->B->C transport cadence after QC passes
  transportStart: 14.0,
  // Offsets added to transportStart (mirrors TIMING.keys from simulationConfig.js)
  transportDuration: 26.5,
  totalWithTransportDuration: 40.5,
};
