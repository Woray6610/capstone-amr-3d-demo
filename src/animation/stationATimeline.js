import {
  STATION_A_DIMENSIONS,
  STATION_A_POSITIONS,
  STATION_A_RECIPES,
  STATION_A_TIMING,
} from '../config/stationAConfig.js';

/**
 * Pure single-clock deterministic evaluator for:
 * "สถานี A · จัดชุดและรับตะกร้าขึ้น MiR200"
 *
 * Evaluates exact poses & states for:
 * - UR3 arm (with distinct part-grip vs basket-lift modes & TCP offsets)
 * - Empty -> Loaded Basket (Left staging -> Center QC fixture -> Rear MiR200 deck)
 * - 7 discrete raw parts (4 Orange Blocks + 3 Blue Rings) with zero-jump handoffs
 * - Separated status pipelines:
 *   1) Overhead Camera QC on table (PASS / HOLD computed from actual basket slots)
 *   2) Side Photoelectric Sensor -> WISE-4012 confirming solid basket wall on MiR200
 * - Dual-condition MiR200 departure interlock (armClear && photoSensor.confirmed)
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

export function getStationATotalDuration({ fault = 'none' } = {}) {
  if (fault === 'qcFail') {
    return STATION_A_TIMING.qcFailDuration;
  }
  return STATION_A_TIMING.totalDuration;
}

export function evaluateStationASimulation(rawTime, options = {}) {
  const setKey = options.setKey === 'B' ? 'B' : 'A';
  const fault = ['qcFail', 'armNotClear', 'sensorUnconfirmed'].includes(options.fault)
    ? options.fault
    : 'none';

  const recipe = STATION_A_RECIPES[setKey];
  const T = STATION_A_TIMING;
  const P = STATION_A_POSITIONS;
  const D = STATION_A_DIMENSIONS;

  const totalDuration = getStationATotalDuration({ fault });
  const t = Math.max(0, Math.min(totalDuration, rawTime));

  // -------------------------------------------------------------------------
  // 1. Part Pick Assignments from Shared Right-Side Material Trays
  // -------------------------------------------------------------------------
  const partSpecs = [
    { id: 'block-0', type: 'block', restPos: P.blockTrayCells[0] },
    { id: 'block-1', type: 'block', restPos: P.blockTrayCells[1] },
    { id: 'block-2', type: 'block', restPos: P.blockTrayCells[2] },
    { id: 'block-3', type: 'block', restPos: P.blockTrayCells[3] },
    { id: 'ring-0', type: 'ring', restPos: P.ringTrayCells[0] },
    { id: 'ring-1', type: 'ring', restPos: P.ringTrayCells[1] },
    { id: 'ring-2', type: 'ring', restPos: P.ringTrayCells[2] },
  ];

  const slotNames = ['P1', 'P2', 'P3'];
  const usedBlockIdx = { count: 0 };
  const usedRingIdx = { count: 0 };

  const picks = slotNames.map((slotName, idx) => {
    const neededType = recipe.slots[slotName];
    const partId =
      neededType === 'block'
        ? `block-${usedBlockIdx.count++}`
        : `ring-${usedRingIdx.count++}`;
    const spec = partSpecs.find((p) => p.id === partId);
    const skipped = fault === 'qcFail' && idx === 2; // Omit P3 on QC-fail test
    return {
      idx,
      slotName,
      partId,
      type: neededType,
      trayPos: spec.restPos,
      slotLocal: P.basketPartSlotsLocal[slotName],
      startTime: T.partStart[idx],
      skipped,
    };
  });

  // -------------------------------------------------------------------------
  // 2. Build UR3 End-Effector Trajectory & Distinct Grip Modes
  // -------------------------------------------------------------------------
  const basketGripY = D.basket.gripHeight; // 0.165m above basket bottom
  const partGripY = D.parts.gripCenterY;   // 0.018m above slot/tray floor

  const leftBasketGrip = offsetY(P.emptyBasketSlot, basketGripY);
  const centerBasketGrip = offsetY(P.qcFixtureCenter, basketGripY);
  const mirBasketSeat = {
    x: P.mirDock.x + P.mirBasketLocalOffset.x,
    y: P.mirBasketLocalOffset.y,
    z: P.mirDock.z + P.mirBasketLocalOffset.z,
  };
  const mirBasketGrip = offsetY(mirBasketSeat, basketGripY);

  // Keyframe arrays: [time, vec3] and [time, jawClosed 0..1]
  const armKeys = [
    [0.0, P.urHomePose],
    [T.basketPickStart, P.urHomePose],
    // Phase 1: Pick empty basket from Left staging -> Center QC fixture
    [T.basketHoverLeft, offsetY(leftBasketGrip, 0.24)],
    [T.basketDescendLeft, leftBasketGrip],
    [T.basketGripLeft, leftBasketGrip],
    [T.basketLiftLeft, offsetY(leftBasketGrip, 0.25)],
    [T.basketCarryCenter, offsetY(centerBasketGrip, 0.25)],
    [T.basketLowerCenter, centerBasketGrip],
    [T.basketReleaseCenter, centerBasketGrip],
    [T.basketRetractCenter, offsetY(centerBasketGrip, 0.24)],
  ];

  const jawKeys = [
    [0.0, 0],
    [T.basketDescendLeft, 0],
    [T.basketGripLeft, 1],
    [T.basketLowerCenter, 1],
    [T.basketReleaseCenter, 0],
  ];

  // Phase 2: Pick 3 parts from Right trays -> Basket slots P1, P2, P3
  const O = T.partOffsets;
  for (const pk of picks) {
    const t0 = pk.startTime;
    if (pk.skipped) {
      // On QC fail, skip 3rd part cleanly and move early to QC-clear pose
      armKeys.push([t0 + 0.6, P.urQcClearPose]);
      jawKeys.push([t0 + 0.6, 0]);
      continue;
    }
    const trayGrip = offsetY(pk.trayPos, partGripY);
    const slotWorld = {
      x: P.qcFixtureCenter.x + pk.slotLocal.x,
      y: P.qcFixtureCenter.y + pk.slotLocal.y,
      z: P.qcFixtureCenter.z + pk.slotLocal.z,
    };
    const slotGrip = offsetY(slotWorld, partGripY);
    // Clear basket rim (wallHeight = 0.16) cleanly by hovering 0.28m above slot floor
    const trayHover = offsetY(trayGrip, 0.20);
    const slotHover = offsetY(slotWorld, D.basket.wallHeight + 0.13);

    armKeys.push(
      [t0 + O.hoverTray, trayHover],
      [t0 + O.descendTray, trayGrip],
      [t0 + O.grip, trayGrip],
      [t0 + O.liftTray, trayHover],
      [t0 + O.carrySlot, slotHover],
      [t0 + O.descendSlot, slotGrip],
      [t0 + O.release, slotGrip],
      [t0 + O.liftSlot, slotHover]
    );
    jawKeys.push(
      [t0 + O.descendTray, 0],
      [t0 + O.grip, 1],
      [t0 + O.descendSlot, 1],
      [t0 + O.release, 0]
    );
  }

  // Phase 3: Retract completely out of overhead QC camera frame
  armKeys.push(
    [T.qcRetractEnd, P.urQcClearPose],
    [T.qcInspectEnd, P.urQcClearPose]
  );
  jawKeys.push([T.qcInspectEnd, 0]);

  const qcWillPass = fault !== 'qcFail';

  if (qcWillPass) {
    // Phase 4: Lift loaded basket from Center QC fixture -> rear MiR200
    const swingMid = {
      x: -0.22,
      y: P.qcFixtureCenter.y + basketGripY + 0.28,
      z: -0.56,
    };
    armKeys.push(
      [T.loadStart, P.urQcClearPose],
      [T.loadHoverCenter, offsetY(centerBasketGrip, 0.25)],
      [T.loadDescendCenter, centerBasketGrip],
      [T.loadGripCenter, centerBasketGrip],
      [T.loadLiftCenter, offsetY(centerBasketGrip, 0.28)],
      [T.loadSwingRear - 0.55, swingMid],
      [T.loadSwingRear, offsetY(mirBasketGrip, 0.28)],
      [T.loadLowerMir, mirBasketGrip],
      [T.loadReleaseMir, mirBasketGrip],
      [T.loadLiftMir, offsetY(mirBasketGrip, 0.24)]
    );
    jawKeys.push(
      [T.loadDescendCenter, 0],
      [T.loadGripCenter, 1],
      [T.loadLowerMir, 1],
      [T.loadReleaseMir, 0]
    );

    // Phase 5: Arm retract clear of MiR200 OR stall over MiR200 in 'armNotClear' fault test
    if (fault === 'armNotClear') {
      armKeys.push(
        [T.armClearEnd, P.urMirBlockingPose],
        [T.totalDuration, P.urMirBlockingPose]
      );
    } else {
      armKeys.push(
        [T.armClearEnd, P.urMirClearPose],
        [T.totalDuration, P.urMirClearPose]
      );
    }
    jawKeys.push([T.totalDuration, 0]);
  } else {
    armKeys.push([T.qcFailDuration, P.urQcClearPose]);
    jawKeys.push([T.qcFailDuration, 0]);
  }

  const gripPos = sampleTrack(t, armKeys);
  const jawClosed = sampleScalar(t, jawKeys);
  const gripMode =
    t >= T.partStart[0] - 0.05 && t < T.loadStart - 0.05 ? 'part' : 'basket';

  // -------------------------------------------------------------------------
  // 3. MiR200 Pose & Dual-Condition Interlock Evaluation
  // -------------------------------------------------------------------------
  const basketPlacedOnMir = qcWillPass && t >= T.loadReleaseMir;
  const armClearedMir = qcWillPass && fault !== 'armNotClear' && t >= T.armClearEnd;
  const sensorTriggered =
    basketPlacedOnMir && fault !== 'sensorUnconfirmed' && t >= T.sensorConfirmTime;

  const canMirDepart = qcWillPass && basketPlacedOnMir && armClearedMir && sensorTriggered;

  let mirX = P.mirDock.x;
  let mirMoving = false;
  if (canMirDepart && t >= T.mirDepartStart) {
    const u = smoothstep(T.mirDepartStart, T.mirDepartEnd, t);
    mirX = lerp(P.mirDock.x, P.mirDepartureEnd.x, u);
    mirMoving = t > T.mirDepartStart && t < T.mirDepartEnd;
  }
  const mirDistance = Math.abs(mirX - P.mirDock.x);
  const mirPose = {
    x: mirX,
    y: P.mirDock.y,
    z: P.mirDock.z,
    yaw: P.mirDock.yaw,
    moving: mirMoving,
    distance: mirDistance,
  };

  // -------------------------------------------------------------------------
  // 4. Basket World Pose (Zero-Jump Ownership)
  // -------------------------------------------------------------------------
  let basketPos;
  let basketLocation = 'EMPTY_STAGING';
  if (t < T.basketGripLeft) {
    basketPos = { ...P.emptyBasketSlot };
    basketLocation = 'EMPTY_STAGING';
  } else if (t < T.basketReleaseCenter) {
    basketPos = offsetY(gripPos, -basketGripY);
    basketLocation = 'UR_TO_QC';
  } else if (!qcWillPass || t < T.loadGripCenter) {
    basketPos = { ...P.qcFixtureCenter };
    basketLocation = 'CENTER_QC';
  } else if (t < T.loadReleaseMir) {
    basketPos = offsetY(gripPos, -basketGripY);
    basketLocation = 'UR_TO_MIR';
  } else {
    basketPos = {
      x: mirPose.x + P.mirBasketLocalOffset.x,
      y: P.mirBasketLocalOffset.y,
      z: mirPose.z + P.mirBasketLocalOffset.z,
    };
    basketLocation = mirX > P.mirDock.x + 0.08 ? 'MIR_DEPARTED' : 'ON_MIR_DOCK';
  }

  // -------------------------------------------------------------------------
  // 5. All 7 Discrete Parts World Positions & Actual Basket Slot Contents
  // -------------------------------------------------------------------------
  const actualSlots = { P1: null, P2: null, P3: null };
  const partsState = {};

  for (const spec of partSpecs) {
    partsState[spec.id] = {
      id: spec.id,
      type: spec.type,
      pos: { ...spec.restPos },
      owner: 'TRAY',
    };
  }

  for (const pk of picks) {
    if (pk.skipped) continue;
    const tGrip = pk.startTime + O.grip;
    const tRelease = pk.startTime + O.release;
    if (t >= tRelease) {
      partsState[pk.partId] = {
        id: pk.partId,
        type: pk.type,
        pos: {
          x: basketPos.x + pk.slotLocal.x,
          y: basketPos.y + pk.slotLocal.y,
          z: basketPos.z + pk.slotLocal.z,
        },
        owner: `BASKET_${pk.slotName}`,
      };
      actualSlots[pk.slotName] = pk.type;
    } else if (t >= tGrip) {
      partsState[pk.partId] = {
        id: pk.partId,
        type: pk.type,
        pos: offsetY(gripPos, -partGripY),
        owner: 'UR_GRIPPER',
      };
    }
  }

  // -------------------------------------------------------------------------
  // 6. Pipeline A: Overhead Camera QC Evaluation (Computed from actualSlots!)
  // -------------------------------------------------------------------------
  const slotResults = {};
  let matchedCount = 0;
  let actualBlockCount = 0;
  let actualRingCount = 0;
  const missingSlots = [];

  for (const s of slotNames) {
    const expected = recipe.slots[s];
    const actual = actualSlots[s];
    if (actual === 'block') actualBlockCount++;
    if (actual === 'ring') actualRingCount++;
    const ok = actual === expected;
    if (ok) matchedCount++;
    if (!actual) missingSlots.push(s);
    slotResults[s] = { expected, actual, ok };
  }

  let cameraQc;
  if (t < T.qcInspectStart) {
    cameraQc = {
      status: 'WAIT',
      scanProgress: 0,
      badgeText: 'กล้อง QC บนโต๊ะ: รอจัดชุด',
      reason: 'รอ UR จัดชิ้นงานลงตะกร้าและหลบกรอบภาพ',
      matchedCount,
      slotResults,
    };
  } else if (t < T.qcInspectEnd) {
    const scanProgress = (t - T.qcInspectStart) / (T.qcInspectEnd - T.qcInspectStart);
    cameraQc = {
      status: 'INSPECTING',
      scanProgress,
      badgeText: 'กล้อง QC บนโต๊ะ: กำลังตรวจ...',
      reason: `กำลังตรวจชนิดและจำนวนเทียบสูตร ${recipe.shortLabel}`,
      matchedCount,
      slotResults,
    };
  } else if (matchedCount === 3) {
    cameraQc = {
      status: 'PASS',
      scanProgress: 1,
      badgeText: `กล้อง QC บนโต๊ะ: PASS (3/3)`,
      reason: `ผ่าน QC · ตรงสูตร ${recipe.label}`,
      matchedCount,
      slotResults,
    };
  } else {
    const missText = missingSlots.length > 0 ? `ขาดช่อง ${missingSlots.join(', ')}` : 'ชนิดชิ้นงานไม่ตรงสูตร';
    cameraQc = {
      status: 'HOLD',
      scanProgress: 1,
      badgeText: `กล้อง QC บนโต๊ะ: HOLD (${matchedCount}/3)`,
      reason: `QC ไม่ผ่าน: พบ ${actualBlockCount} บล็อก / ${actualRingCount} แหวน (${missText}) — ค้างตะกร้าที่แท่นกลาง`,
      matchedCount,
      slotResults,
    };
  }

  // -------------------------------------------------------------------------
  // 7. Pipeline B: Side Photoelectric Sensor -> WISE-4012 Evaluation
  // -------------------------------------------------------------------------
  // Beam travels along +Z from photoSensorStand.z (-1.72) at height photoSensorBeamY (0.45m)
  const basketHalfX = D.basket.length / 2;
  const basketInBeamX = Math.abs(basketPos.x - P.photoSensorStand.x) <= basketHalfX + 0.015;
  const basketInBeamZ = Math.abs(basketPos.z - P.mirDock.z) <= 0.14;
  const basketInBeamY =
    P.photoSensorBeamY >= basketPos.y &&
    P.photoSensorBeamY <= basketPos.y + D.basket.wallHeight;
  const basketPhysicallyInBeam =
    basketPlacedOnMir && basketInBeamX && basketInBeamZ && basketInBeamY;

  let photoSensor;
  if (!basketPlacedOnMir) {
    photoSensor = {
      status: 'WAIT',
      confirmed: false,
      beamHit: false,
      beamEndZ: P.mirDock.z + D.mir200.width / 2 + 0.08, // shoots cleanly across empty deck
      wiseActive: false,
      badgeText: 'เซนเซอร์บนรถ: รอตะกร้า',
      detail: 'พื้นบรรทุก MiR200 ว่าง — แนวแสงสูงกว่าผิวรถ (+9 cm)',
    };
  } else if (mirX > P.mirDock.x + basketHalfX + 0.04) {
    photoSensor = {
      status: 'DEPARTED',
      confirmed: true,
      beamHit: false,
      beamEndZ: P.mirDock.z + D.mir200.width / 2 + 0.08,
      wiseActive: true,
      badgeText: 'เซนเซอร์บนรถ: รถออกแล้ว',
      detail: 'ยืนยันตะกร้าและส่งสัญญาณเข้า WISE-4012 แล้ว — MiR200 ออกจากจุดจอด',
    };
  } else if (fault === 'sensorUnconfirmed') {
    photoSensor = {
      status: 'UNCONFIRMED',
      confirmed: false,
      beamHit: false,
      beamEndZ: P.mirDock.z - D.basket.width / 2,
      wiseActive: false,
      badgeText: 'เซนเซอร์บนรถ: ไม่ยืนยัน (HOLD)',
      detail: 'Photoelectric Sensor ยังไม่ยืนยันตะกร้า — WISE-4012 ไม่ส่งสัญญาณออกรถ',
    };
  } else if (t < T.sensorConfirmTime) {
    photoSensor = {
      status: 'SENSING',
      confirmed: false,
      beamHit: basketPhysicallyInBeam,
      beamEndZ: basketPos.z - D.basket.width / 2,
      wiseActive: false,
      badgeText: 'เซนเซอร์บนรถ: กำลังตรวจ...',
      detail: 'แนวแสงตัดขอบทึบของตะกร้า — รอ debounce ยืนยันเข้า WISE-4012',
    };
  } else {
    photoSensor = {
      status: 'CONFIRMED',
      confirmed: true,
      beamHit: basketPhysicallyInBeam,
      beamEndZ: basketPos.z - D.basket.width / 2,
      wiseActive: true,
      badgeText: 'เซนเซอร์บนรถ: ยืนยันแล้ว',
      detail: 'Photoelectric Sensor ตรวจขอบทึบตะกร้าครบ → ส่งสัญญาณเข้า WISE-4012',
    };
  }

  // -------------------------------------------------------------------------
  // 8. Human-Readable Timeline Phase & Interlock Wait Message
  // -------------------------------------------------------------------------
  let phase;
  if (t < T.basketReleaseCenter) {
    phase = {
      code: 'STAGE_EMPTY_BASKET',
      tone: 'amber',
      label: 'ขั้น 1: UR3 หยิบตะกร้าเปล่าจากช่องพักซ้ายมาวางที่แท่นกลาง (หัวจับตะกร้า)',
    };
  } else if (t < T.qcRetractEnd - 0.4) {
    const activePick =
      picks.find((pk) => !pk.skipped && t >= pk.startTime && t < pk.startTime + T.partDuration) ||
      picks[picks.length - 1];
    const partThai = activePick.type === 'block' ? 'บล็อกสีส้ม' : 'แหวนสีน้ำเงิน';
    phase = {
      code: `KIT_PART_${activePick.slotName}`,
      tone: 'amber',
      label: `ขั้น 1 (${recipe.shortLabel}): UR3 หยิบ${partThai}จากถาดขวาลงช่อง ${activePick.slotName}`,
    };
  } else if (t < T.qcInspectStart) {
    phase = {
      code: 'UR_CLEAR_CAMERA',
      tone: 'cyan',
      label: 'ขั้น 2: UR3 หลบออกจากกรอบภาพกล้องตรวจ QC เหนือแท่นกลาง',
    };
  } else if (t < T.qcInspectEnd) {
    phase = {
      code: 'CAMERA_QC_INSPECT',
      tone: 'cyan',
      label: `ขั้น 2: กล้องเหนือแท่นกลางกำลังตรวจชนิดและจำนวน (${recipe.shortLabel})`,
    };
  } else if (!qcWillPass) {
    phase = {
      code: 'QC_HOLD_ON_TABLE',
      tone: 'red',
      label: cameraQc.reason,
    };
  } else if (t < T.loadReleaseMir) {
    phase = {
      code: 'LOAD_BASKET_TO_MIR200',
      tone: 'amber',
      label: 'ขั้น 3: QC ผ่าน + MiR200 ว่างพร้อมรับ → UR3 ยกทั้งตะกร้าวางบนรถด้านหลัง',
    };
  } else if (fault === 'armNotClear' && t >= T.loadLiftMir) {
    phase = {
      code: 'HOLD_WAIT_ARM_CLEAR',
      tone: 'red',
      label: 'ค้างจอด: รอแขน UR3 ถอนพ้นเขตตัวรถ (เซนเซอร์บนรถยืนยันตะกร้าแล้ว แต่เงื่อนไขแขนไม่ครบ)',
    };
  } else if (fault === 'sensorUnconfirmed' && t >= T.armClearEnd) {
    phase = {
      code: 'HOLD_WAIT_SENSOR',
      tone: 'red',
      label: 'ค้างจอด: รอ Photoelectric Sensor ยืนยันตะกร้าบนรถ (แขน UR3 พ้นรถแล้ว แต่สัญญาณ WISE ยังไม่มา)',
    };
  } else if (t < T.mirDepartStart) {
    phase = {
      code: 'INTERLOCK_CHECK',
      tone: 'mint',
      label: 'ขั้น 4: ตรวจ 2 เงื่อนไขครบ — แขน UR3 พ้นรถ + Photoelectric Sensor ยืนยันตะกร้าเข้า WISE-4012',
    };
  } else if (t < T.mirDepartEnd) {
    phase = {
      code: 'MIR200_DEPARTING',
      tone: 'mint',
      label: 'ขั้น 5: เงื่อนไขครบทั้ง 2 ข้อ → MiR200 วิ่งออกทางเดินเปิดข้างหน้า (+X)',
    };
  } else {
    phase = {
      code: 'CYCLE_COMPLETE',
      tone: 'mint',
      label: `จบรอบสถานี A (${recipe.shortLabel}): QC ผ่าน, เซนเซอร์ยืนยัน, MiR200 นำตะกร้าออกแล้ว`,
    };
  }

  let mirStatusLabel = 'จอดพร้อมรับ (พื้นว่าง)';
  if (basketLocation === 'UR_TO_MIR') mirStatusLabel = 'กำลังวางตะกร้าลงรถ';
  else if (fault === 'armNotClear' && basketPlacedOnMir) mirStatusLabel = 'ค้างจอด · รอแขน UR พ้นรถ';
  else if (fault === 'sensorUnconfirmed' && basketPlacedOnMir) mirStatusLabel = 'ค้างจอด · รอเซนเซอร์ยืนยัน';
  else if (mirMoving) mirStatusLabel = 'กำลังวิ่งออก (+X)';
  else if (basketLocation === 'MIR_DEPARTED') mirStatusLabel = 'ออกจากสถานี A แล้ว';
  else if (basketPlacedOnMir) mirStatusLabel = 'พร้อมออก (Interlock ครบ)';

  return {
    time: t,
    totalDuration,
    setKey,
    recipe,
    fault,
    arm: {
      basePos: P.urShoulder,
      gripPos,
      jawClosed,
      gripMode,
      gripYaw: 0,
      clearOfCamera: t >= T.qcRetractEnd && t < T.loadStart,
      clearOfMir: armClearedMir,
      blockingMir: fault === 'armNotClear' && basketPlacedOnMir,
    },
    basket: {
      pos: basketPos,
      location: basketLocation,
      visible: true,
    },
    parts: partsState,
    mir200: {
      ...mirPose,
      deckEmpty: !basketPlacedOnMir,
      statusLabel: mirStatusLabel,
      canDepart: canMirDepart,
    },
    cameraQc,
    photoSensor,
    interlock: {
      qcPassed: cameraQc.status === 'PASS',
      armClear: armClearedMir,
      sensorConfirmed: photoSensor.confirmed,
      canDepart: canMirDepart,
    },
    phase,
  };
}
