import { DIMENSIONS, POSITIONS, TIMING } from '../config/simulationConfig.js';
import { LOOPS, localPoint } from './routes.js';

/**
 * Pure single-clock simulation evaluator.
 * Given any time `t` in [0, TIMING.totalDuration], returns exact positions & states for:
 * - Vehicles M1, M2, M3
 * - Mobile UR arm (on M1) and Fixed UR arm (at C) — target TCP & jaw closure [0..1]
 * - Baskets 01 & 02 — strictly coupled to either table, AMR deck, or gripper TCP with ZERO jump
 * - Station A & B confirmation sensors and human-readable flow phase metadata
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

export function evaluateSimulation(rawTime) {
  const total = TIMING.totalDuration;
  const tWrap = ((rawTime % total) + total) % total;
  const roundIndex = tWrap < TIMING.roundDuration ? 0 : 1; // 0 = Round 1 (M2), 1 = Round 2 (M3)
  const t = tWrap - roundIndex * TIMING.roundDuration;
  const K = TIMING.keys;

  const recipientId = roundIndex === 0 ? 'M2' : 'M3';
  const returningId = roundIndex === 0 ? 'M3' : 'M2';

  // -------------------------------------------------------------------------
  // 1. Vehicle trajectories: M1 uses the left loop; M2 and M3 share the right loop.
  // -------------------------------------------------------------------------
  const m1Outbound = smoothstep(K.moveABStart, K.moveABEnd, t);
  const m1Return = smoothstep(K.moveReturnStart, K.m1ReturnAEnd, t);
  const { mobile, transport } = LOOPS;
  const m1Pos = t < K.moveReturnStart ? mobile.lower.pose(m1Outbound) : mobile.upper.pose(m1Return);
  const transportProgress = smoothstep(K.moveReturnStart, K.moveBCEnd, t);
  const activeTransportPos = transport.lower.pose(transportProgress);
  const returningTransportPos = transport.upper.pose(transportProgress);
  const transportMoving = isMoving(t, [[K.moveReturnStart, K.moveBCEnd]]);

  // -------------------------------------------------------------------------
  // 2. Key Cargo Anchor Positions
  // -------------------------------------------------------------------------
  const gripY = DIMENSIONS.basket.gripHeight; // 0.375
  const pickupPos = POSITIONS.pickupSlots[roundIndex];
  const unloadPos = POSITIONS.unloadSlots[roundIndex];
  const m1CargoPos = localPoint(m1Pos, DIMENSIONS.m1.cargoOffsetX, DIMENSIONS.amrDeckY, 0);
  const bTransferDeckPos = offsetY(POSITIONS.dockBTransport, DIMENSIONS.amrDeckY);
  const activeTransportDeckPos = offsetY(activeTransportPos, DIMENSIONS.amrDeckY);

  // -------------------------------------------------------------------------
  // 3. Mobile UR Arm (on M1) TCP & Gripper Jaws — Single Source of Truth
  // -------------------------------------------------------------------------
  const m1ShoulderPos = localPoint(m1Pos,
    DIMENSIONS.m1.cabinetOffsetX, DIMENSIONS.m1.shoulderOffsetY, DIMENSIONS.m1.cabinetOffsetZ);
  const m1RestTcp = localPoint(m1Pos, 0.34, 1.44, -0.16);

  const aHandlePos = offsetY(pickupPos, gripY);
  const m1DeckHandlePos = offsetY(m1CargoPos, gripY);
  const bDestHandlePos = offsetY(bTransferDeckPos, gripY);

  // Mid-air arc waypoints for smooth natural robotic trajectories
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

  const m1GripTcp = sampleTrack(t, [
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

    // Travel A -> B in stowed rest pose
    [K.bInterlockEnd, m1RestTcp],

    // Station B Transfer (M1 deck -> Recipient AMR deck)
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

  // Smooth jaw closure (0 = open, 1 = flush clamp)
  const m1JawClosed = sampleScalar(t, [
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

  // -------------------------------------------------------------------------
  // 4. Fixed UR Arm (at Station C) TCP & Gripper Jaws
  // -------------------------------------------------------------------------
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
  const cDeckHandlePos = {
    x: POSITIONS.dockCTransport.x,
    y: DIMENSIONS.amrDeckY + gripY,
    z: POSITIONS.dockCTransport.z,
  };
  const cUnloadHandlePos = offsetY(unloadPos, gripY);
  const cMidArc = {
    x: lerp(cDeckHandlePos.x, cUnloadHandlePos.x, 0.5),
    y: Math.max(cDeckHandlePos.y, cUnloadHandlePos.y) + 0.42,
    z: lerp(cDeckHandlePos.z, cUnloadHandlePos.z, 0.5),
  };

  const cGripTcp = sampleTrack(t, [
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

  const cJawClosed = sampleScalar(t, [
    [0, 0],
    [K.cDescend, 0],
    [K.cGrip, 1],
    [K.cLowerTable, 1],
    [K.cReleaseTable, 0],
    [TIMING.roundDuration, 0],
  ]);

  // -------------------------------------------------------------------------
  // 5. Basket Positions — Strictly Coupled (ZERO jump across handoffs!)
  // -------------------------------------------------------------------------
  let activeBasketPos;
  const tableYaw = -Math.PI / 2;
  let activeBasketYaw = tableYaw;
  let basketCarrier = 'STATION_A';

  if (t < K.aGrip) {
    // Resting on Station A pickup table
    activeBasketPos = { ...pickupPos };
    basketCarrier = 'STATION_A';
  } else if (t < K.aLowerM1) {
    // Carried by M1's UR gripper (EXACT TCP coupling)
    activeBasketPos = offsetY(m1GripTcp, -gripY);
    activeBasketYaw = m1Pos.yaw;
    basketCarrier = 'M1_GRIPPER';
  } else if (t < K.bGripM1) {
    // Riding securely on M1's cargo deck (stationary at A, driving A->B, parked at B)
    activeBasketPos = { ...m1CargoPos };
    activeBasketYaw = m1Pos.yaw;
    basketCarrier = 'M1_DECK';
  } else if (t < K.bLowerDest) {
    // Transferred by M1's UR gripper from M1 deck to Recipient AMR deck (EXACT TCP coupling)
    activeBasketPos = offsetY(m1GripTcp, -gripY);
    activeBasketYaw = m1Pos.yaw;
    basketCarrier = 'M1_GRIPPER';
  } else if (t < K.cGrip) {
    // Placed on Recipient AMR at B, confirmed by sensor, riding B -> C
    activeBasketPos = { ...activeTransportDeckPos };
    // The handle stays aligned across the handoff while the recipient faces the opposite way.
    activeBasketYaw = activeTransportPos.yaw + Math.PI;
    basketCarrier = `${recipientId}_DECK`;
  } else if (t < K.cLowerTable) {
    // Unloaded by Fixed UR arm at C (EXACT TCP coupling)
    activeBasketPos = offsetY(cGripTcp, -gripY);
    basketCarrier = 'C_GRIPPER';
  } else {
    // Resting on Station C outfeed table
    activeBasketPos = { ...unloadPos };
    basketCarrier = 'STATION_C';
  }

  // Inactive basket sits cleanly at its resting slot (Basket 02 waits at A in Round 1; Basket 01 stays at C in Round 2)
  const activeBasket = { ...activeBasketPos, yaw: activeBasketYaw };
  const basketPositions =
    roundIndex === 0
      ? [activeBasket, { ...POSITIONS.pickupSlots[1], yaw: tableYaw }]
      : [{ ...POSITIONS.unloadSlots[0], yaw: tableYaw }, activeBasket];

  // -------------------------------------------------------------------------
  // 6. Sensor & Status Readout Metadata
  // -------------------------------------------------------------------------
  const sensorADetected = roundIndex === 0 ? true : t < K.aLift;
  const sensorBConfirmed = t >= K.bReleaseDest && t < K.moveReturnStart + 0.6;
  const recipientLoaded = t >= K.bLowerDest && t < K.cLift;

  const phase = resolvePhaseInfo(t, K, recipientId, returningId, roundIndex);

  const transportVehicle = {
    pos: activeTransportPos, confirmed: recipientLoaded, moving: transportMoving,
    distance: (roundIndex === 0 ? 0 : transport.upper.length) + transport.lower.length * transportProgress,
  };
  const returningVehicle = {
    pos: returningTransportPos, confirmed: false, moving: transportMoving,
    distance: (roundIndex === 0 ? 0 : transport.lower.length) + transport.upper.length * transportProgress,
  };

  return {
    time: tWrap,
    localTime: t,
    round: roundIndex + 1,
    recipientId,
    returningId,
    vehicles: {
      M1: {
        pos: m1Pos,
        moving: isMoving(t, [[K.moveABStart, K.moveABEnd], [K.moveReturnStart, K.m1ReturnAEnd]]),
        distance: (roundIndex + m1Outbound) * mobile.lower.length + (roundIndex + m1Return) * mobile.upper.length,
      },
      M2: roundIndex === 0 ? transportVehicle : returningVehicle,
      M3: roundIndex === 0 ? returningVehicle : transportVehicle,
    },
    arms: {
      mobile: { basePos: m1ShoulderPos, gripPos: m1GripTcp, jawClosed: m1JawClosed, yaw: m1Pos.yaw },
      fixedC: { basePos: cShoulderPos, gripPos: cGripTcp, jawClosed: cJawClosed, yaw: tableYaw },
    },
    baskets: basketPositions,
    basketCarrier,
    sensors: {
      stationA: sensorADetected,
      stationBConfirmed: sensorBConfirmed,
    },
    phase,
  };
}

function isMoving(t, ranges) {
  return ranges.some(([a, b]) => t > a && t < b);
}

function resolvePhaseInfo(t, K, recipientId, returningId, roundIndex) {
  const basketLabel = roundIndex === 0 ? 'B01' : 'B02';
  if (t < K.aWaitEnd) {
    return { code: 'WAIT_BASKET_A', label: `สถานี A: ตรวจพบตะกร้า ${basketLabel} พร้อมหยิบ`, tone: 'amber' };
  }
  if (t < K.aRetract) {
    return { code: 'PICK_AND_LOAD', label: `สถานี A: แขน UR บน M1 คีบ ${basketLabel} วางบนตัวรถ`, tone: 'amber' };
  }
  if (t < K.moveABEnd) {
    return { code: 'MOVE_A_TO_B', label: `M1 ขนตะกร้า ${basketLabel} จาก A → B ทางด้านล่างของวงสีส้ม`, tone: 'amber' };
  }
  if (t < K.bInterlockEnd) {
    return { code: 'WAIT_RECIPIENT_B', label: `สถานี B: ยืนยัน M1 และ ${recipientId} จอดนิ่งพร้อมรับส่ง`, tone: 'cyan' };
  }
  if (t < K.bReleaseDest) {
    return { code: 'TRANSFER_AT_B', label: `สถานี B: มือคีบยก ${basketLabel} จาก M1 วางบน ${recipientId}`, tone: 'mint' };
  }
  if (t < K.bConfirmHoldEnd) {
    return { code: 'B_CONFIRMED', label: `สถานี B: เซนเซอร์ยืนยันตะกร้าบน ${recipientId} แล้ว อนุญาตออกรถ`, tone: 'mint' };
  }
  if (t < K.moveBCEnd) {
    return { code: 'SWAP_STATIONS', label: `${recipientId} ขนตะกร้า B → C ทางล่าง · ${returningId} วิ่ง C → B ทางบน · M1 กลับ A`, tone: 'cyan' };
  }
  if (t < K.cReleaseTable) {
    return { code: 'UNLOAD_AT_C', label: `สถานี C: แขน UR ประจำ C ยกตะกร้า ${basketLabel} ลงโต๊ะรับปลายทาง`, tone: 'cyan' };
  }
  return { code: 'STATIONS_READY', label: `${recipientId} จอดที่ C · ${returningId} จอดพร้อมรับที่ B`, tone: 'cyan' };
}
