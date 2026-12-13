import {
  KITTING_ANCHORS,
  KITTING_OBJECTS,
  KITTING_PRESET,
  KITTING_TIMING,
  TRAY_SLOTS_LOCAL,
} from '../config/kittingConfig.js';
import { DIMENSIONS, POSITIONS, TIMING } from '../config/simulationConfig.js';
import { LOOPS, localPoint } from './routes.js';

/**
 * Single-clock deterministic evaluator for "UR จัดชุด A/B + ตรวจด้วยกล้อง".
 * Given (rawTime, { order, fault, transportEnabled }), computes:
 * - UR_at_A arm + part-gripper pose
 * - Exact positions & parent ownership of all 4 parts (feed nest -> UR_at_A gripper -> tray-local S1..S3)
 * - Simulated QC inspection comparing ACTUAL slot contents against the selected order recipe
 * - Optional AMR transport (M1 -> B -> M2 -> C -> UR_at_C) ONLY when transportEnabled && QC === PASS
 */

function smoothstep(edge0, edge1, x) {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const u = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return u * u * (3 - 2 * u);
}

function lerp(a, b, u) {
  return a + (b - a) * u;
}

function lerpVec3(a, b, u) {
  return {
    x: lerp(a.x, b.x, u),
    y: lerp(a.y, b.y, u),
    z: lerp(a.z, b.z, u),
  };
}

function offsetY(p, dy) {
  return { x: p.x, y: p.y + dy, z: p.z };
}

function sampleTrack(t, keys) {
  if (t <= keys[0][0]) return { ...keys[0][1] };
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, p0] = keys[i];
    const [t1, p1] = keys[i + 1];
    if (t <= t1) {
      return lerpVec3(p0, p1, smoothstep(t0, t1, t));
    }
  }
  return { ...keys[keys.length - 1][1] };
}

function sampleScalar(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (t <= t1) {
      return lerp(v0, v1, smoothstep(t0, t1, t));
    }
  }
  return keys[keys.length - 1][1];
}

function isMoving(t, ranges) {
  return ranges.some(([a, b]) => t > a && t < b);
}

/**
 * Convert a local point (x, y, z) on the tray carrier to world coordinates
 * given tray root world position & yaw (Three.js rotation.y).
 */
function trayLocalToWorld(trayPose, local) {
  const cos = Math.cos(trayPose.yaw);
  const sin = Math.sin(trayPose.yaw);
  return {
    x: trayPose.x + local.x * cos + local.z * sin,
    y: trayPose.y + local.y,
    z: trayPose.z - local.x * sin + local.z * cos,
  };
}

/**
 * Total duration depends on whether AMR transport is enabled AND will actually run (i.e. fault === 'none').
 * When fault === 'missingS3' even with transportEnabled, tray holds at A and never transports.
 */
export function getKittingTotalDuration({ fault, transportEnabled }) {
  if (transportEnabled && fault === 'none') {
    return KITTING_TIMING.totalWithTransportDuration;
  }
  return KITTING_TIMING.kittingOnlyDuration;
}

export function evaluateKittingSimulation(rawTime, options) {
  const orderKey = options.order === 'B' ? 'B' : 'A';
  const faultKey = options.fault === 'missingS3' ? 'missingS3' : 'none';
  const transportEnabled = Boolean(options.transportEnabled);

  const totalDuration = getKittingTotalDuration({ fault: faultKey, transportEnabled });
  const t = Math.max(0, Math.min(totalDuration, rawTime));

  const recipe = KITTING_PRESET.orders[orderKey]; // { S1, S2, S3 }
  const tableYaw = -Math.PI / 2;
  const parkedTrayPose = { ...KITTING_ANCHORS.stationATray, yaw: tableYaw };

  // Feed nest world positions (top of feed nest plate = y 0.72 + 0.014 = 0.734)
  const nestPlateTopY = 0.72 + 0.014;
  const feedRingSpec = KITTING_OBJECTS['feed-ring'];
  const feedBlockSpec = KITTING_OBJECTS['feed-block'];

  const feedRestPositions = {
    'ring-0': {
      x: feedRingSpec.position[0] + feedRingSpec.partOffsets[0][0],
      y: nestPlateTopY,
      z: feedRingSpec.position[2] + feedRingSpec.partOffsets[0][2],
    },
    'ring-1': {
      x: feedRingSpec.position[0] + feedRingSpec.partOffsets[1][0],
      y: nestPlateTopY,
      z: feedRingSpec.position[2] + feedRingSpec.partOffsets[1][2],
    },
    'block-0': {
      x: feedBlockSpec.position[0] + feedBlockSpec.partOffsets[0][0],
      y: nestPlateTopY,
      z: feedBlockSpec.position[2] + feedBlockSpec.partOffsets[0][2],
    },
    'block-1': {
      x: feedBlockSpec.position[0] + feedBlockSpec.partOffsets[1][0],
      y: nestPlateTopY,
      z: feedBlockSpec.position[2] + feedBlockSpec.partOffsets[1][2],
    },
  };

  const partHeights = {
    ring: KITTING_PRESET.parts.ring.size[1],   // 0.032
    block: KITTING_PRESET.parts.block.size[1], // 0.034
  };

  // Assign concrete part IDs to S1, S2, S3 based on selected order A or B
  let ringIdx = 0;
  let blockIdx = 0;
  const pickPlan = ['S1', 'S2', 'S3'].map((slotId, index) => {
    const partType = recipe[slotId];
    const partId = partType === 'ring' ? `ring-${ringIdx++}` : `block-${blockIdx++}`;
    const skipped = faultKey === 'missingS3' && slotId === 'S3';
    const startT = KITTING_TIMING.slotStart[index];
    return {
      slotId,
      partType,
      partId,
      skipped,
      startT,
      feedPos: feedRestPositions[partId],
      slotLocal: TRAY_SLOTS_LOCAL[slotId],
      slotWorld: trayLocalToWorld(parkedTrayPose, TRAY_SLOTS_LOCAL[slotId]),
      halfH: partHeights[partType] / 2,
    };
  });

  // -------------------------------------------------------------------------
  // 1. UR_at_A (Kitting Arm) TCP & Part-Gripper Jaws
  // -------------------------------------------------------------------------
  const urASpec = KITTING_OBJECTS['ur-a'];
  const urABase = { x: urASpec.position[0], y: urASpec.shoulderY, z: urASpec.position[2] };
  // Stowed rest position completely clear of the overhead QC camera FOV!
  const urARestTcp = { x: urASpec.position[0] + 0.14, y: 1.24, z: urASpec.position[2] - 0.18 };

  const armKeys = [[0, urARestTcp], [KITTING_TIMING.selectEnd, urARestTcp]];
  const jawKeys = [[0, 0], [KITTING_TIMING.selectEnd, 0]];
  const O = KITTING_TIMING.slotOffsets;

  for (const job of pickPlan) {
    if (job.skipped) continue;
    const t0 = job.startT;
    // TCP targets exact part center height (feedPos.y + halfH, slotWorld.y + halfH)
    const feedTcp = offsetY(job.feedPos, job.halfH);
    const slotTcp = offsetY(job.slotWorld, job.halfH);
    const hoverFeed = offsetY(feedTcp, 0.24);
    const hoverSlot = offsetY(slotTcp, 0.28);
    const midArc = {
      x: lerp(feedTcp.x, slotTcp.x, 0.5),
      y: Math.max(hoverFeed.y, hoverSlot.y) + 0.10,
      z: lerp(feedTcp.z, slotTcp.z, 0.5),
    };

    armKeys.push(
      [t0 + O.hoverFeed, hoverFeed],
      [t0 + O.descendFeed, feedTcp],
      [t0 + O.grip, feedTcp],
      [t0 + O.liftFeed, hoverFeed],
      [t0 + (O.liftFeed + O.carrySlot) * 0.5, midArc],
      [t0 + O.carrySlot, hoverSlot],
      [t0 + O.descendSlot, slotTcp],
      [t0 + O.release, slotTcp],
      [t0 + O.liftSlot, hoverSlot]
    );

    jawKeys.push(
      [t0 + O.descendFeed, 0],
      [t0 + O.grip, 1],
      [t0 + O.descendSlot, 1],
      [t0 + O.release, 0]
    );
  }

  // Retract UR_at_A out of QC camera view before inspection starts
  armKeys.push([KITTING_TIMING.armRetractEnd, urARestTcp], [totalDuration, urARestTcp]);
  jawKeys.push([KITTING_TIMING.armRetractEnd, 0], [totalDuration, 0]);

  const urAGripTcp = sampleTrack(t, armKeys);
  const urAJawClosed = sampleScalar(t, jawKeys);

  // -------------------------------------------------------------------------
  // 2. Evaluate Actual Part Ownership & Live Tray Slot Contents
  // -------------------------------------------------------------------------
  const actualSlots = { S1: null, S2: null, S3: null };
  const assignedPartIds = new Set();
  const partStates = [];

  for (const job of pickPlan) {
    assignedPartIds.add(job.partId);
    const t0 = job.startT;
    const tGrip = t0 + O.grip;
    const tRelease = t0 + O.descendSlot;

    if (job.skipped || t < tGrip) {
      // Resting in feed nest on feed-table (world coords)
      partStates.push({
        id: job.partId,
        type: job.partType,
        parent: 'world',
        pos: { ...job.feedPos },
        yaw: 0,
      });
    } else if (t < tRelease) {
      // Held by UR_at_A part-gripper (EXACT TCP coupling: bottom = TCP.y - halfH)
      partStates.push({
        id: job.partId,
        type: job.partType,
        parent: 'world',
        pos: offsetY(urAGripTcp, -job.halfH),
        yaw: 0,
      });
    } else {
      // Seated in tray pocket in TRAY LOCAL coordinates! Moves rigidly with tray forever after.
      actualSlots[job.slotId] = job.partType;
      partStates.push({
        id: job.partId,
        type: job.partType,
        parent: 'tray',
        pos: { ...job.slotLocal },
        yaw: 0,
      });
    }
  }

  // Remaining unassigned 4th part stays in its feed nest
  for (const [pid, pos] of Object.entries(feedRestPositions)) {
    if (!assignedPartIds.has(pid)) {
      partStates.push({
        id: pid,
        type: pid.startsWith('ring') ? 'ring' : 'block',
        parent: 'world',
        pos: { ...pos },
        yaw: 0,
      });
    }
  }

  // -------------------------------------------------------------------------
  // 3. Simulated Vision QC Check (Compares actualSlots vs recipe!)
  // -------------------------------------------------------------------------
  const missingSlots = [];
  const mismatchSlots = [];
  for (const slotId of ['S1', 'S2', 'S3']) {
    if (actualSlots[slotId] === null) {
      missingSlots.push(slotId);
    } else if (actualSlots[slotId] !== recipe[slotId]) {
      mismatchSlots.push(slotId);
    }
  }
  const actualMatchesRecipe = missingSlots.length === 0 && mismatchSlots.length === 0;

  const isInspecting = t >= KITTING_TIMING.inspectStart && t < KITTING_TIMING.inspectEnd;
  const inspectionDone = t >= KITTING_TIMING.inspectEnd;
  const qcStatus = !inspectionDone
    ? isInspecting
      ? 'INSPECTING'
      : 'PENDING'
    : actualMatchesRecipe
    ? 'PASS'
    : 'HOLD';

  const scanProgress = isInspecting
    ? (t - KITTING_TIMING.inspectStart) / (KITTING_TIMING.inspectEnd - KITTING_TIMING.inspectStart)
    : 0;

  // -------------------------------------------------------------------------
  // 4. Optional AMR Transport Phase (M1 -> B -> M2 -> C -> UR_at_C)
  //    Runs ONLY if transportEnabled && qcStatus === 'PASS' (never runs on QC_HOLD!)
  // -------------------------------------------------------------------------
  const { mobile, transport } = LOOPS;
  const K = TIMING.keys;
  const gripY = DIMENSIONS.basket.gripHeight; // 0.375

  // Default stationary poses at A (M1) and B (M2) before transport starts
  let m1Pos = mobile.lower.pose(0);
  let m2Pos = transport.lower.pose(0);
  let m1Dist = 0;
  let m2Dist = 0;
  let m1Moving = false;
  let m2Moving = false;
  let m2Confirmed = false;
  let sensorBConfirmed = false;

  const m1ShoulderBase = () =>
    localPoint(m1Pos, DIMENSIONS.m1.cabinetOffsetX, DIMENSIONS.m1.shoulderOffsetY, DIMENSIONS.m1.cabinetOffsetZ);
  let m1RestTcp = localPoint(m1Pos, 0.34, 1.44, -0.16);
  let m1GripTcp = { ...m1RestTcp };
  let m1JawClosed = 0;

  const cShoulderPos = {
    x: POSITIONS.pedestalC.x,
    y: POSITIONS.pedestalCShoulderY,
    z: POSITIONS.pedestalC.z,
  };
  const cRestTcp = {
    x: POSITIONS.pedestalC.x + 0.35,
    y: 1.46,
    z: POSITIONS.pedestalC.z + 0.16,
  };
  let cGripTcp = { ...cRestTcp };
  let cJawClosed = 0;

  let trayPose = { ...parkedTrayPose };
  let carrierLabel = 'STATION_A';

  const runTransport = transportEnabled && actualMatchesRecipe && t >= KITTING_TIMING.transportStart;

  if (runTransport) {
    // Map transport local clock `lt` to the exact proven A -> B -> C keyframe cadence (shifted by aWaitEnd)
    const lt = t - KITTING_TIMING.transportStart + K.aWaitEnd;

    const m1Outbound = smoothstep(K.moveABStart, K.moveABEnd, lt);
    const m1Return = smoothstep(K.moveReturnStart, K.m1ReturnAEnd, lt);
    m1Pos = lt < K.moveReturnStart ? mobile.lower.pose(m1Outbound) : mobile.upper.pose(m1Return);
    m1Moving = isMoving(lt, [[K.moveABStart, K.moveABEnd], [K.moveReturnStart, K.m1ReturnAEnd]]);
    m1Dist = m1Outbound * mobile.lower.length + m1Return * mobile.upper.length;

    const m2Progress = smoothstep(K.moveReturnStart, K.moveBCEnd, lt);
    m2Pos = transport.lower.pose(m2Progress);
    m2Moving = isMoving(lt, [[K.moveReturnStart, K.moveBCEnd]]);
    m2Dist = transport.lower.length * m2Progress;

    const m1CargoPos = localPoint(m1Pos, DIMENSIONS.m1.cargoOffsetX, DIMENSIONS.amrDeckY, 0);
    const bTransferDeckPos = offsetY(KITTING_ANCHORS.stationBDockM2, DIMENSIONS.amrDeckY);
    const m2DeckPos = offsetY(m2Pos, DIMENSIONS.amrDeckY);

    m1RestTcp = localPoint(m1Pos, 0.34, 1.44, -0.16);
    const aHandlePos = offsetY(KITTING_ANCHORS.stationATray, gripY);
    const m1DeckHandlePos = offsetY(m1CargoPos, gripY);
    const bDestHandlePos = offsetY(bTransferDeckPos, gripY);

    const aMidArc = {
      x: lerp(aHandlePos.x, m1DeckHandlePos.x, 0.5),
      y: Math.max(aHandlePos.y, m1DeckHandlePos.y) + 0.42,
      z: lerp(aHandlePos.z, m1DeckHandlePos.z, 0.5),
    };
    const bMidArc = {
      x: lerp(m1DeckHandlePos.x, bDestHandlePos.x, 0.5),
      y: m1DeckHandlePos.y + 0.50,
      z: lerp(m1DeckHandlePos.z, bDestHandlePos.z, 0.5),
    };

    m1GripTcp = sampleTrack(lt, [
      [0, m1RestTcp],
      [K.aWaitEnd, m1RestTcp],
      [K.aHover, offsetY(aHandlePos, 0.30)],
      [K.aDescend, aHandlePos],
      [K.aGrip, aHandlePos],
      [K.aLift, offsetY(aHandlePos, 0.36)],
      [(K.aLift + K.aCarryM1) * 0.5, aMidArc],
      [K.aCarryM1, offsetY(m1DeckHandlePos, 0.36)],
      [K.aLowerM1, m1DeckHandlePos],
      [K.aReleaseM1, m1DeckHandlePos],
      [K.aReleaseM1 + 0.45, offsetY(m1DeckHandlePos, 0.28)],
      [K.aRetract, m1RestTcp],
      [K.bInterlockEnd, m1RestTcp],
      [K.bHoverM1, offsetY(m1DeckHandlePos, 0.32)],
      [K.bDescendM1, m1DeckHandlePos],
      [K.bGripM1, m1DeckHandlePos],
      [K.bLiftM1, offsetY(m1DeckHandlePos, 0.44)],
      [(K.bLiftM1 + K.bCarryDest) * 0.5, bMidArc],
      [K.bCarryDest, offsetY(bDestHandlePos, 0.44)],
      [K.bLowerDest, bDestHandlePos],
      [K.bReleaseDest, bDestHandlePos],
      [K.bReleaseDest + 0.42, offsetY(bDestHandlePos, 0.32)],
      [K.bRetract, m1RestTcp],
      [TIMING.roundDuration, m1RestTcp],
    ]);

    m1JawClosed = sampleScalar(lt, [
      [0, 0],
      [K.aDescend, 0],
      [K.aGrip, 1],
      [K.aLowerM1, 1],
      [K.aReleaseM1, 0],
      [K.bDescendM1, 0],
      [K.bGripM1, 1],
      [K.bLowerDest, 1],
      [K.bReleaseDest, 0],
      [TIMING.roundDuration, 0],
    ]);

    const cDeckHandlePos = {
      x: KITTING_ANCHORS.stationCDockM2.x,
      y: DIMENSIONS.amrDeckY + gripY,
      z: KITTING_ANCHORS.stationCDockM2.z,
    };
    const cUnloadHandlePos = offsetY(KITTING_ANCHORS.stationCTray, gripY);
    const cMidArc = {
      x: lerp(cDeckHandlePos.x, cUnloadHandlePos.x, 0.5),
      y: Math.max(cDeckHandlePos.y, cUnloadHandlePos.y) + 0.42,
      z: lerp(cDeckHandlePos.z, cUnloadHandlePos.z, 0.5),
    };

    cGripTcp = sampleTrack(lt, [
      [0, cRestTcp],
      [K.moveBCEnd, cRestTcp],
      [K.cHover, offsetY(cDeckHandlePos, 0.34)],
      [K.cDescend, cDeckHandlePos],
      [K.cGrip, cDeckHandlePos],
      [K.cLift, offsetY(cDeckHandlePos, 0.44)],
      [(K.cLift + K.cCarryTable) * 0.5, cMidArc],
      [K.cCarryTable, offsetY(cUnloadHandlePos, 0.36)],
      [K.cLowerTable, cUnloadHandlePos],
      [K.cReleaseTable, cUnloadHandlePos],
      [K.cReleaseTable + 0.25, offsetY(cUnloadHandlePos, 0.28)],
      [K.cRetract, cRestTcp],
      [TIMING.roundDuration, cRestTcp],
    ]);

    cJawClosed = sampleScalar(lt, [
      [0, 0],
      [K.cDescend, 0],
      [K.cGrip, 1],
      [K.cLowerTable, 1],
      [K.cReleaseTable, 0],
      [TIMING.roundDuration, 0],
    ]);

    // Tray carrier ownership (EXACT same zero-jump handle coupling as original basket!)
    if (lt < K.aGrip) {
      trayPose = { ...parkedTrayPose };
      carrierLabel = 'STATION_A';
    } else if (lt < K.aLowerM1) {
      trayPose = { ...offsetY(m1GripTcp, -gripY), yaw: m1Pos.yaw };
      carrierLabel = 'M1_GRIPPER';
    } else if (lt < K.bGripM1) {
      trayPose = { ...m1CargoPos, yaw: m1Pos.yaw };
      carrierLabel = 'M1_DECK';
    } else if (lt < K.bLowerDest) {
      trayPose = { ...offsetY(m1GripTcp, -gripY), yaw: m1Pos.yaw };
      carrierLabel = 'M1_GRIPPER';
    } else if (lt < K.cGrip) {
      trayPose = { ...m2DeckPos, yaw: m2Pos.yaw + Math.PI };
      carrierLabel = 'M2_DECK';
    } else if (lt < K.cLowerTable) {
      trayPose = { ...offsetY(cGripTcp, -gripY), yaw: tableYaw };
      carrierLabel = 'C_GRIPPER';
    } else {
      trayPose = { ...KITTING_ANCHORS.stationCTray, yaw: tableYaw };
      carrierLabel = 'STATION_C';
    }

    sensorBConfirmed = lt >= K.bReleaseDest && lt < K.moveReturnStart + 0.6;
    m2Confirmed = lt >= K.bLowerDest && lt < K.cLift;
  }

  // QC inspection frame only highlights while the tray is parked at Station A under the camera!
  const trayParkedAtA = carrierLabel === 'STATION_A';
  const showQcFrame = trayParkedAtA && (isInspecting || qcStatus === 'PASS' || qcStatus === 'HOLD');

  const phase = resolveKittingPhase({
    t,
    orderKey,
    qcStatus,
    missingSlots,
    transportEnabled,
    carrierLabel,
    actualMatchesRecipe,
    K,
  });

  return {
    time: t,
    totalDuration,
    order: orderKey,
    fault: faultKey,
    transportEnabled,
    trayPose,
    carrierLabel,
    urA: {
      basePos: urABase,
      gripPos: urAGripTcp,
      jawClosed: urAJawClosed,
      yaw: 0,
    },
    parts: partStates,
    actualSlots,
    recipe,
    qc: {
      status: qcStatus,
      isInspecting,
      showFrame: showQcFrame,
      scanProgress,
      missingSlots,
      mismatchSlots,
      badgeText:
        qcStatus === 'PASS'
          ? 'QC ผ่าน'
          : qcStatus === 'HOLD'
          ? `QC ค้าง • ขาด ${missingSlots.join(', ') || 'ไม่ตรงสูตร'}`
          : qcStatus === 'INSPECTING'
          ? 'กำลังตรวจจำลอง...'
          : 'รอตรวจด้วยกล้อง (จำลอง)',
    },
    vehicles: {
      M1: { pos: m1Pos, moving: m1Moving, distance: m1Dist },
      M2: { pos: m2Pos, moving: m2Moving, confirmed: m2Confirmed, distance: m2Dist },
    },
    arms: {
      mobile: { basePos: m1ShoulderBase(), gripPos: m1GripTcp, jawClosed: m1JawClosed, yaw: m1Pos.yaw },
      fixedC: { basePos: cShoulderPos, gripPos: cGripTcp, jawClosed: cJawClosed, yaw: tableYaw },
    },
    sensors: {
      stationA: trayParkedAtA,
      stationBConfirmed: sensorBConfirmed,
    },
    phase,
  };
}

function resolveKittingPhase({
  t,
  orderKey,
  qcStatus,
  missingSlots,
  transportEnabled,
  carrierLabel,
  actualMatchesRecipe,
  K,
}) {
  const orderFormula = orderKey === 'A' ? 'แหวน–บล็อก–แหวน' : 'บล็อก–แหวน–บล็อก';

  if (t < KITTING_TIMING.selectEnd) {
    return {
      code: 'SELECT_ORDER',
      label: `สถานี A: เลือกออเดอร์ ${orderKey} (${orderFormula}) พร้อมจัดชุดลง S1–S3`,
      tone: 'amber',
    };
  }
  if (t < KITTING_TIMING.armRetractEnd) {
    return {
      code: 'PICK_AND_KIT',
      label: `สถานี A: แขน UR ประจำ A หยิบชิ้นส่วนลงช่อง S1–S3 ตามออเดอร์ ${orderKey}`,
      tone: 'amber',
    };
  }
  if (t < KITTING_TIMING.inspectEnd) {
    return {
      code: 'INSPECT',
      label: 'สถานี A: กล้องมุมบนจำลองกำลังตรวจชนิดและจำนวนในช่อง S1–S3',
      tone: 'cyan',
    };
  }
  if (qcStatus === 'HOLD') {
    const missText = missingSlots.join(', ');
    return {
      code: 'QC_HOLD',
      label: `QC ค้าง • ขาด ${missText} (ตรวจจำลอง) — ค้างถาดที่ A และไม่สั่ง AMR ออกวิ่ง`,
      tone: 'red',
    };
  }
  if (!transportEnabled || t < KITTING_TIMING.transportStart) {
    return {
      code: 'QC_PASS',
      label: transportEnabled
        ? `QC ผ่าน (ตรวจจำลอง) — ชุดออเดอร์ ${orderKey} ครบ พร้อมให้ M1 ยกถาด`
        : `QC ผ่าน (ตรวจจำลอง) — ชุดออเดอร์ ${orderKey} ครบที่สถานี A (จบขั้นจัดชุด)`,
      tone: 'mint',
    };
  }

  // Transport active (transportEnabled && actualMatchesRecipe)
  if (actualMatchesRecipe) {
    const lt = t - KITTING_TIMING.transportStart + K.aWaitEnd;
    if (lt < K.moveABEnd) {
      return {
        code: 'M1_LOAD_AND_MOVE',
        label: 'A → B: M1 ยกถาดที่ผ่าน QC ขึ้นรถและวิ่งไปสถานี B',
        tone: 'amber',
      };
    }
    if (lt < K.bConfirmHoldEnd) {
      return {
        code: 'HANDOFF_TO_M2',
        label: 'สถานี B: M1 และ M2 จอดนิ่ง แขนบน M1 ส่งถาดให้ M2',
        tone: 'mint',
      };
    }
    if (carrierLabel === 'STATION_C') {
      return {
        code: 'M2_MOVE_AND_UNLOAD',
        label: `สถานี C: แขน UR ประจำ C ยกถาดชุดออเดอร์ ${orderKey} ลงโต๊ะปลายทางสำเร็จ`,
        tone: 'cyan',
      };
    }
    return {
      code: 'M2_MOVE_AND_UNLOAD',
      label: 'B → C: M2 พาถาดไปสถานี C แล้วแขน UR ประจำ C ยกถาดลงโต๊ะ',
      tone: 'cyan',
    };
  }

  return { code: 'QC_HOLD', label: 'ค้างถาดที่ A', tone: 'red' };
}
