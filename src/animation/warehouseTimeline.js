import {
  WAREHOUSE_CONFIG,
  WAREHOUSE_ORDER,
  WAREHOUSE_TIMING,
} from '../config/warehouseConfig.js';
import {
  lerp,
  lerpAngle,
  sampleFilletPath,
  smoothstep,
} from './amrMotion.js';

/**
 * Upgraded deterministic evaluator for "Warehouse · ส่งกล่องตามออเดอร์":
 * - True circular-arc fillet cornering (amrMotion.js) -> heading ALWAYS matches curve tangent (zero crab-walking!)
 * - Clean stationary differential pivots ONLY when stopped at Station A / Production Line dock
 * - Pneumatic side pusher + diverter chute onto Buffer Spur on Out-of-Stock (no conveyor deadlock!)
 * - Flush Production Line roller unload for both AMR-T (Sol 1) and AMR-UR (Sol 2)
 */

function lerpVec3(a, b, u) {
  return { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), z: lerp(a.z, b.z, u) };
}

function sampleTrack(t, keys) {
  if (t <= keys[0][0]) return { ...keys[0][1] };
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, p0] = keys[i];
    const [t1, p1] = keys[i + 1];
    if (t <= t1) return lerpVec3(p0, p1, smoothstep(t0, t1, t));
  }
  return { ...keys[keys.length - 1][1] };
}

function sampleScalar(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (t <= t1) return lerp(v0, v1, smoothstep(t0, t1, t));
  }
  return keys[keys.length - 1][1];
}

/**
 * Drive smoothly along a fillet-arc curve, followed by an optional clean stationary pivot at the dock.
 */
function sampleDriveWithDockPivot(pts, t, tStart, tEnd, { endYaw = null, pivotSec = 0.65, radius = 0.52, fallbackYaw = 0 } = {}) {
  const driveEnd = endYaw !== null ? Math.max(tStart + 0.2, tEnd - pivotSec) : tEnd;
  if (t <= driveEnd) {
    const u = smoothstep(tStart, driveEnd, t);
    return sampleFilletPath(pts, u, { radius, fallbackYaw });
  }
  const sEnd = sampleFilletPath(pts, 1, { radius, fallbackYaw });
  const pu = smoothstep(driveEnd, tEnd, t);
  return {
    x: sEnd.x,
    z: sEnd.z,
    yaw: lerpAngle(sEnd.yaw, endYaw, pu),
    dist: sEnd.dist,
  };
}

function localToWorld(base, lx, ly, lz) {
  const c = Math.cos(base.yaw);
  const s = Math.sin(base.yaw);
  return {
    x: base.x + lx * c + lz * s,
    y: (base.y ?? 0) + ly,
    z: base.z - lx * s + lz * c,
  };
}

export function getWarehouseTotalDuration({ solution = 'sol1', subWarehouseStock = 'available' } = {}) {
  if (solution === 'sol2' && subWarehouseStock === 'empty') {
    return WAREHOUSE_TIMING.outOfStockDuration;
  }
  return solution === 'sol2'
    ? WAREHOUSE_TIMING.sol2TotalDuration
    : WAREHOUSE_TIMING.sol1TotalDuration;
}

export function evaluateWarehouseSimulation(rawTime, options = {}) {
  const solution = options.solution === 'sol2' ? 'sol2' : 'sol1';
  const subWarehouseStock = options.subWarehouseStock === 'empty' ? 'empty' : 'available';
  const isOutOfStockHold = solution === 'sol2' && subWarehouseStock === 'empty';

  const cfg = WAREHOUSE_CONFIG;
  const T = WAREHOUSE_TIMING;
  const totalDuration = getWarehouseTotalDuration({ solution, subWarehouseStock });
  const t = Math.max(0, Math.min(totalDuration, rawTime));

  const dock = cfg.stationA.amrDock;
  const lineDock = cfg.productionLine.dockPos;
  const lineDockSol2 = cfg.productionLine.dockPosSol2;
  const subDock = cfg.subWarehouse.dockPos;

  let amrNoArm = { ...cfg.standby.amrNoArm, moving: false, dist: 0, selected: false };
  let amrWithUr = { ...cfg.standby.amrWithUr, moving: false, dist: 0, selected: false };

  if (solution === 'sol1') {
    amrNoArm.selected = t >= T.gateScanEnd;
    // Exit standby straight north first -> 100% clear of BOTH Buffer Spur & parked AMR-UR!
    const pathToDock = [
      { x: cfg.standby.amrNoArm.x, z: cfg.standby.amrNoArm.z },
      { x: cfg.standby.amrNoArm.x, z: 0.72 },
      { x: dock.x, z: 0.72 },
      { x: dock.x, z: dock.z },
    ];
    if (t >= T.amrDockStart && t < T.amrDockEnd) {
      const s = sampleDriveWithDockPivot(pathToDock, t, T.amrDockStart, T.amrDockEnd, {
        endYaw: dock.yaw,
        pivotSec: 0.65,
        radius: 0.45,
        fallbackYaw: cfg.standby.amrNoArm.yaw,
      });
      amrNoArm = { x: s.x, z: s.z, yaw: s.yaw, moving: true, dist: s.dist, selected: true };
    } else if (t >= T.amrDockEnd && t < T.sol1DepartStart) {
      amrNoArm = { x: dock.x, z: dock.z, yaw: dock.yaw, moving: false, dist: 0, selected: true };
    } else if (t >= T.sol1DepartStart) {
      const u = smoothstep(T.sol1DepartStart, T.sol1ArriveEnd, t);
      const directPts = [
        { x: dock.x, z: dock.z },
        { x: lineDock.x, z: lineDock.z },
      ];
      const s = sampleFilletPath(directPts, u, { radius: 0.55, fallbackYaw: 0 });
      amrNoArm = {
        x: s.x,
        z: s.z,
        yaw: s.yaw,
        moving: t > T.sol1DepartStart && t < T.sol1ArriveEnd,
        dist: s.dist,
        selected: true,
      };
    }
  } else if (!isOutOfStockHold) {
    amrWithUr.selected = t >= T.gateScanEnd;
    // Exit standby straight north first -> 100% clear of BOTH parked AMR-T & Buffer Spur!
    const pathToDock = [
      { x: cfg.standby.amrWithUr.x, z: cfg.standby.amrWithUr.z },
      { x: cfg.standby.amrWithUr.x, z: 0.45 },
      { x: dock.x, z: 0.45 },
      { x: dock.x, z: dock.z },
    ];
    const legToSub = [
      { x: dock.x, z: dock.z },
      { x: -0.10, z: dock.z },
      { x: -0.10, z: subDock.z },
      { x: subDock.x, z: subDock.z },
    ];
    const legToLine = [
      { x: subDock.x, z: subDock.z },
      { x: 3.35, z: subDock.z },
      { x: 3.35, z: lineDockSol2.z },
      { x: lineDockSol2.x, z: lineDockSol2.z },
    ];

    if (t >= T.amrDockStart && t < T.amrDockEnd) {
      const s = sampleDriveWithDockPivot(pathToDock, t, T.amrDockStart, T.amrDockEnd, {
        endYaw: dock.yaw,
        pivotSec: 0.65,
        radius: 0.45,
        fallbackYaw: cfg.standby.amrWithUr.yaw,
      });
      amrWithUr = { x: s.x, z: s.z, yaw: s.yaw, moving: true, dist: s.dist, selected: true };
    } else if (t >= T.amrDockEnd && t < T.sol2ToSubStart) {
      amrWithUr = { x: dock.x, z: dock.z, yaw: dock.yaw, moving: false, dist: 0, selected: true };
    } else if (t >= T.sol2ToSubStart && t < T.sol2ToSubEnd) {
      const u = smoothstep(T.sol2ToSubStart, T.sol2ToSubEnd, t);
      const s = sampleFilletPath(legToSub, u, { radius: 0.55, fallbackYaw: dock.yaw });
      amrWithUr = { x: s.x, z: s.z, yaw: s.yaw, moving: true, dist: s.dist, selected: true };
    } else if (t >= T.sol2ToSubEnd && t < T.sol2ToLineStart) {
      amrWithUr = { x: subDock.x, z: subDock.z, yaw: subDock.yaw, moving: false, dist: 0, selected: true };
    } else if (t >= T.sol2ToLineStart) {
      // Smooth fillet drive to Production Line, stop cleanly, then 0.85s stationary differential pivot (0 -> PI) to back flush!
      const s = sampleDriveWithDockPivot(legToLine, t, T.sol2ToLineStart, T.sol2ToLineEnd, {
        endYaw: lineDockSol2.yaw,
        pivotSec: 0.85,
        radius: 0.55,
        fallbackYaw: subDock.yaw,
      });
      amrWithUr = {
        x: s.x,
        z: s.z,
        yaw: s.yaw,
        moving: t > T.sol2ToLineStart && t < T.sol2ToLineEnd,
        dist: s.dist,
        selected: true,
      };
    }
  }

  // Fixed Pedestal UR at Station A (UR10e 1.30 m reach)
  const fixedBase = { x: cfg.stationA.urBase.x, y: cfg.stationA.urShoulderY, z: cfg.stationA.urBase.z };
  const fixedHome = { x: -1.80, y: 1.28, z: -0.92 };
  const convGrip = {
    x: cfg.stationA.pickupPoint.x,
    y: cfg.stationA.pickupPoint.y + cfg.box.gripHeight,
    z: cfg.stationA.pickupPoint.z,
  };

  const targetAmrDeckY = solution === 'sol1' ? cfg.amr.noArm.deckY : cfg.amr.withUr.deckY;
  const targetAmrOffsetX = solution === 'sol1' ? 0 : cfg.amr.withUr.cargoOffsetX;
  const dockCargoWorld = localToWorld(
    { x: dock.x, y: 0, z: dock.z, yaw: dock.yaw },
    targetAmrOffsetX,
    targetAmrDeckY,
    0
  );
  const amrBoxGrip = {
    x: dockCargoWorld.x,
    y: dockCargoWorld.y + cfg.box.gripHeight,
    z: dockCargoWorld.z,
  };

  let fixedGrip = fixedHome;
  let fixedJawClosed = 0;
  let fixedUrActive = false;

  if (!isOutOfStockHold && t >= T.loadStart && t <= T.loadRetract) {
    fixedUrActive = true;
    fixedGrip = sampleTrack(t, [
      [T.loadStart, fixedHome],
      [T.loadHoverConv, { x: convGrip.x, y: convGrip.y + 0.34, z: convGrip.z }],
      [T.loadDescendConv, convGrip],
      [T.loadGripConv, convGrip],
      [T.loadLiftConv, { x: convGrip.x, y: convGrip.y + 0.34, z: convGrip.z }],
      [T.loadCarryAmr, { x: amrBoxGrip.x, y: Math.max(convGrip.y + 0.34, amrBoxGrip.y + 0.34), z: amrBoxGrip.z }],
      [T.loadLowerAmr, amrBoxGrip],
      [T.loadReleaseAmr, amrBoxGrip],
      [T.loadRetract, fixedHome],
    ]);
    fixedJawClosed = sampleScalar(t, [
      [T.loadStart, 0],
      [T.loadDescendConv, 0],
      [T.loadGripConv, 1],
      [T.loadLowerAmr, 1],
      [T.loadReleaseAmr, 0],
      [T.loadRetract, 0],
    ]);
  }

  // Mobile UR Arm on AMR-UR (front-mounted, with Wrist Camera QR Scan at Sub-Warehouse!)
  const mobileBase = localToWorld(amrWithUr, cfg.amr.withUr.urOffsetX, cfg.amr.withUr.shoulderY, 0);
  const mobileStow = localToWorld(amrWithUr, 0.16, 0.96, 0);
  const shelfCrystalPos = cfg.subWarehouse.crystalSlots[1];
  const subQrTarget = { x: cfg.subWarehouse.shelfPos.x, y: cfg.subWarehouse.shelfTopY - 0.08, z: cfg.subWarehouse.shelfPos.z + 0.27 };
  const subBoxSlot2 = localToWorld(
    { x: subDock.x, y: 0, z: subDock.z, yaw: subDock.yaw },
    cfg.amr.withUr.cargoOffsetX + cfg.box.slotOffsets[2].x,
    cfg.amr.withUr.deckY + cfg.box.floorT + 0.11,
    cfg.box.slotOffsets[2].z
  );

  let mobileGrip = mobileStow;
  let mobileJawClosed = 0;
  let mobileUrActive = false;
  let subQrScan = { active: false, targetPos: subQrTarget };

  if (solution === 'sol2' && !isOutOfStockHold) {
    if (t >= T.sol2QrScanStart && t <= T.sol2QrScanEnd) {
      mobileUrActive = true;
      const u = smoothstep(T.sol2QrScanStart, T.sol2QrScanEnd, t);
      const blend = u < 0.2 ? u / 0.2 : u > 0.85 ? (1 - u) / 0.15 : 1;
      const scanPos = {
        x: lerp(mobileBase.x, subQrTarget.x, 0.45),
        y: cfg.subWarehouse.shelfTopY + 0.10,
        z: lerp(mobileBase.z, subQrTarget.z, 0.45),
      };
      mobileGrip = lerpVec3(mobileStow, scanPos, blend);
      subQrScan = { active: u > 0.15 && u < 0.92, targetPos: subQrTarget };
    } else if (t >= T.sol2PickStart && t <= T.sol2PickRetract) {
      mobileUrActive = true;
      const shelfGrip = { x: shelfCrystalPos.x, y: shelfCrystalPos.y + 0.11, z: shelfCrystalPos.z };
      const shelfHover = { x: shelfCrystalPos.x, y: shelfCrystalPos.y + 0.44, z: shelfCrystalPos.z }; // y = 1.20 m
      // West-side elevated swing waypoint clears AMR-UR pedestal cabinet (x ∈ [1.71, 2.11], top = 0.98) by > 18 cm!
      const swingClear = { x: 1.44, y: 1.20, z: -2.48 };
      const boxHover = { x: subBoxSlot2.x, y: 1.18, z: subBoxSlot2.z };

      mobileGrip = sampleTrack(t, [
        [T.sol2PickStart, mobileStow],
        [T.sol2PickHoverShelf, shelfHover],
        [T.sol2PickDescendShelf, shelfGrip],
        [T.sol2PickGrip, shelfGrip],
        [T.sol2PickLiftShelf, shelfHover],
        [T.sol2PickSwingClear, swingClear],
        [T.sol2PickCarryBox, boxHover],
        [T.sol2PickLowerBox, subBoxSlot2],
        [T.sol2PickRelease, subBoxSlot2],
        [T.sol2PickRetract, mobileStow],
      ]);
      mobileJawClosed = sampleScalar(t, [
        [T.sol2PickStart, 0],
        [T.sol2PickDescendShelf, 0],
        [T.sol2PickGrip, 1],
        [T.sol2PickLowerBox, 1],
        [T.sol2PickRelease, 0],
        [T.sol2PickRetract, 0],
      ]);
    }
  }

  // Single Order Box (BOX-W1) Trajectory (Pusher Diverter to Buffer Spur + Flush Production Line Unload!)
  let boxPos;
  let boxYaw = 0;
  let boxHolder = 'สายพานคลังหลัก';
  let pusherExtend = 0;
  let lineUnloading = false;

  const lineTargetPos = {
    x: cfg.productionLine.lineCenter.x,
    y: cfg.productionLine.infeedHeight,
    z: cfg.productionLine.dockPos.z,
  };

  if (t < T.conveyorEnd) {
    const u = smoothstep(T.conveyorStart, T.conveyorEnd, t);
    boxPos = {
      x: lerp(cfg.conveyor.startX, cfg.conveyor.endX, u),
      y: cfg.conveyor.topY,
      z: cfg.conveyor.z,
    };
    boxHolder = 'ไหลตามสายพานคลังหลัก';
  } else if (isOutOfStockHold) {
    // Pneumatic Side Pusher physically pushes BOX-W1 through open side chute across diverter rollers onto Buffer Spur!
    const u = smoothstep(T.conveyorEnd, T.bufferDivertEnd, t);
    boxPos = lerpVec3(cfg.stationA.pickupPoint, cfg.conveyor.bufferSpurPos, u);
    pusherExtend =
      t < T.bufferDivertEnd
        ? u
        : 1 - smoothstep(T.bufferDivertEnd, T.bufferDivertEnd + 0.75, t);
    boxHolder = 'ตัวดันเบี่ยงพักที่ช่อง Buffer (สายพานหลักยังว่าง)';
  } else if (t < T.loadGripConv) {
    boxPos = { ...cfg.stationA.pickupPoint };
    boxHolder = 'จุดรับปลายสายพาน Station A';
  } else if (t < T.loadReleaseAmr) {
    boxPos = { x: fixedGrip.x, y: fixedGrip.y - cfg.box.gripHeight, z: fixedGrip.z };
    boxHolder = 'UR ตั้งโต๊ะ (Station A) ยกทั้งกล่อง';
  } else if (solution === 'sol1' && t >= T.sol1UnloadStart) {
    const deckStart = localToWorld(amrNoArm, 0, cfg.amr.noArm.deckY, 0);
    const u = smoothstep(T.sol1UnloadStart, T.sol1UnloadEnd, t);
    boxPos = lerpVec3(deckStart, lineTargetPos, u);
    boxYaw = 0;
    lineUnloading = t < T.sol1UnloadEnd;
    boxHolder = u >= 0.99 ? 'บนรางรับกล่อง · ไลน์ผลิต' : 'เลื่อนกล่องลงรางรับไลน์ผลิต';
  } else if (solution === 'sol2' && t >= T.sol2UnloadStart) {
    const deckStart = localToWorld(amrWithUr, cfg.amr.withUr.cargoOffsetX, cfg.amr.withUr.deckY, 0);
    const u = smoothstep(T.sol2UnloadStart, T.sol2UnloadEnd, t);
    boxPos = lerpVec3(deckStart, lineTargetPos, u);
    boxYaw = lerpAngle(amrWithUr.yaw, 0, u);
    lineUnloading = t < T.sol2UnloadEnd;
    boxHolder = u >= 0.99 ? 'บนรางรับกล่อง · ไลน์ผลิต' : 'เลื่อนกล่องลงรางรับไลน์ผลิต';
  } else {
    const carrierAmr = solution === 'sol1' ? amrNoArm : amrWithUr;
    const deckY = solution === 'sol1' ? cfg.amr.noArm.deckY : cfg.amr.withUr.deckY;
    const offX = solution === 'sol1' ? 0 : cfg.amr.withUr.cargoOffsetX;
    boxPos = localToWorld(carrierAmr, offX, deckY, 0);
    boxYaw = carrierAmr.yaw;
    boxHolder = solution === 'sol1' ? 'บน AMR-T (ไม่มีแขน)' : 'บน AMR-UR (ติดแขน)';
  }

  // Physical Bottles synchronized 1:1 with BOX-W1 & Sub-Warehouse shelf
  const boxWorldBase = { x: boxPos.x, y: boxPos.y, z: boxPos.z, yaw: boxYaw };
  const slotWorld = (idx) =>
    localToWorld(boxWorldBase, cfg.box.slotOffsets[idx].x, cfg.box.floorT, cfg.box.slotOffsets[idx].z);

  const bottles = [
    { id: 'wh-singha-1', sku: 'singha', visible: true, pos: slotWorld(0), inBox: true },
    { id: 'wh-singha-2', sku: 'singha', visible: true, pos: slotWorld(1), inBox: true },
  ];

  if (solution === 'sol1') {
    bottles.push({ id: 'wh-crystal-main', sku: 'crystal', visible: true, pos: slotWorld(2), inBox: true });
    cfg.subWarehouse.crystalSlots.forEach((p, idx) => {
      bottles.push({ id: `sub-crystal-${idx}`, sku: 'crystal', visible: true, pos: { ...p }, inBox: false });
    });
  } else {
    cfg.subWarehouse.crystalSlots.forEach((p, idx) => {
      if (subWarehouseStock === 'empty') {
        bottles.push({ id: `sub-crystal-${idx}`, sku: 'crystal', visible: false, pos: { ...p }, inBox: false });
        return;
      }
      if (idx !== 1) {
        bottles.push({ id: `sub-crystal-${idx}`, sku: 'crystal', visible: true, pos: { ...p }, inBox: false });
      } else if (t >= T.sol2PickRelease) {
        bottles.push({ id: 'sub-crystal-1', sku: 'crystal', visible: true, pos: slotWorld(2), inBox: true });
      } else if (t >= T.sol2PickGrip) {
        bottles.push({
          id: 'sub-crystal-1',
          sku: 'crystal',
          visible: true,
          pos: { x: mobileGrip.x, y: mobileGrip.y - 0.11, z: mobileGrip.z },
          inBox: false,
        });
      } else {
        bottles.push({ id: 'sub-crystal-1', sku: 'crystal', visible: true, pos: { ...p }, inBox: false });
      }
    });
  }

  const inBoxSingha = bottles.filter((b) => b.inBox && b.sku === 'singha').length;
  const inBoxCrystal = bottles.filter((b) => b.inBox && b.sku === 'crystal').length;
  const inBoxTotal = inBoxSingha + inBoxCrystal;

  const gateScanning = t >= T.gateScanStart && t <= T.gateScanEnd;
  const scanned = t >= T.gateScanEnd;

  let selectedAmrText = 'รอเช็กยอดบนสายพาน';
  let dispatchReason = 'กำลังรับกล่องจากสายพานเพื่อเช็กความครบของออเดอร์';
  let completenessBadge = `ในกล่อง ${inBoxTotal}/3`;
  let completenessTone = 'slate';

  if (scanned) {
    if (solution === 'sol1') {
      completenessBadge = 'ครบ 3/3';
      completenessTone = 'confirmed';
      selectedAmrText = 'AMR-T (ไม่มีแขน)';
      dispatchReason = 'กล่องครบ 3/3 จากคลังหลักแล้ว → ใช้รถไม่มีแขนวิ่งตรงไปไลน์ผลิต';
    } else if (isOutOfStockHold) {
      completenessBadge = 'รอสินค้า (คลังย่อยหมด)';
      completenessTone = 'hold';
      selectedAmrText = 'ค้างการปล่อยรถ (HOLD)';
      dispatchReason = 'ขาด Crystal 1 และคลังย่อยหมด → แยกพักที่ช่อง Buffer เพื่อไม่ขวางสายพานหลัก';
    } else if (inBoxTotal < 3) {
      completenessBadge = 'ครบ 2/3 · ขาด Crystal 1';
      completenessTone = 'inspecting';
      selectedAmrText = 'AMR-UR (ติดแขน UR)';
      dispatchReason = 'ขาด Crystal 1 (มีที่คลังย่อย) → เลือกรถติด UR ตั้งแต่ก่อนโหลดเพื่อแวะหยิบเติม';
    } else {
      completenessBadge = 'ครบ 3/3 (เติมแล้ว)';
      completenessTone = 'confirmed';
      selectedAmrText = 'AMR-UR (ติดแขน UR)';
      dispatchReason = 'เติม Crystal 1 ขวดลงกล่องเดิมครบ 3/3 แล้ว → วิ่งส่งที่ไลน์ผลิต';
    }
  }

  let activeArmRole = 'รอคำสั่ง';
  if (fixedUrActive) activeArmRole = 'UR ตั้งโต๊ะ (Station A) · ยกทั้งกล่อง';
  else if (subQrScan.active) activeArmRole = 'กล้องแขน UR บนรถ · สแกน QR คลังย่อย';
  else if (mobileUrActive) activeArmRole = 'UR บนรถ (AMR-UR) · หยิบ Crystal เติม';

  let phase;
  if (t < T.gateScanStart) {
    phase = {
      code: 'CONVEYOR_FEED',
      tone: 'cyan',
      label:
        solution === 'sol1'
          ? 'ขั้น 1: คลังหลักส่งกล่อง BOX-W1 (จัดครบสิงห์ 2 + Crystal 1) ออกมาตามสายพาน'
          : 'ขั้น 1: คลังหลักส่งกล่อง BOX-W1 (มีสิงห์ 2 ขวด · ขาด Crystal 1) ออกมาตามสายพาน',
    };
  } else if (t < T.conveyorEnd) {
    phase = {
      code: 'SCAN_BOX_COMPLETENESS',
      tone: 'cyan',
      label:
        solution === 'sol1'
          ? 'ขั้น 2: ตรวจยอดบนสายพาน → “ครบ 3/3” มอบหมาย AMR ไม่มีแขน'
          : isOutOfStockHold
          ? 'ขั้น 2: พบ “2/3 · ขาด Crystal 1” และเช็กสต็อกคลังย่อยพบว่าสินค้าหมด!'
          : 'ขั้น 2: พบ “2/3 · ขาด Crystal 1 · มีที่คลังย่อย” → เลือก AMR ติด UR ก่อนโหลด',
    };
  } else if (isOutOfStockHold) {
    phase = {
      code: 'HOLD_WAIT_STOCK',
      tone: 'red',
      label: 'รอสินค้า: แยกกล่อง 2/3 พักที่ช่อง Buffer ข้างสายพาน (สายพานหลักไม่ตัน) และค้างก่อนขั้นส่ง',
    };
  } else if (t < T.amrDockEnd) {
    phase = {
      code: solution === 'sol1' ? 'DISPATCH_AMR_NO_ARM' : 'DISPATCH_AMR_WITH_UR',
      tone: 'amber',
      label:
        solution === 'sol1'
          ? 'ขั้น 2–3: AMR ไม่มีแขน (AMR-T) เข้าจอดเทียบจุดโหลด Station A'
          : 'ขั้น 2: AMR ติด UR (AMR-UR) ที่เลือกไว้ก่อนโหลด เข้าจอดเทียบ Station A',
    };
  } else if (t < T.loadRetract) {
    phase = {
      code: 'STATION_A_UR_LOAD_BOX',
      tone: 'amber',
      label:
        solution === 'sol1'
          ? 'ขั้น 3: UR ตั้งโต๊ะที่ Station A ยกทั้งกล่อง BOX-W1 ขึ้นรถ AMR ไม่มีแขน'
          : 'ขั้น 3: UR ตั้งโต๊ะที่ Station A ยกทั้งกล่อง BOX-W1 (2/3) ขึ้นรถ AMR ติด UR',
    };
  } else if (solution === 'sol1') {
    if (t < T.sol1ArriveEnd) {
      phase = {
        code: 'DIRECT_TO_PRODUCTION_LINE',
        tone: 'mint',
        label: 'ขั้น 4: AMR ไม่มีแขนวิ่งเส้นทางตรงจาก Station A ไปจุดส่งที่ไลน์ผลิต',
      };
    } else if (t < T.sol1UnloadEnd) {
      phase = {
        code: 'LINE_UNLOAD_BOX',
        tone: 'cyan',
        label: 'ขั้น 4: ถ่ายกล่อง BOX-W1 จาก AMR ไม่มีแขนลงสายพานรับของไลน์ผลิต',
      };
    } else {
      phase = {
        code: 'DELIVERED_PRODUCTION_LINE',
        tone: 'mint',
        label: 'ส่งถึงจุดรับ (ไลน์ผลิต) แล้ว! BOX-W1 ครบ 3/3 วางบนสายพานรับเรียบร้อย',
      };
    }
  } else {
    if (t < T.sol2ToSubEnd) {
      phase = {
        code: 'DETOUR_TO_SUB_WAREHOUSE',
        tone: 'amber',
        label: 'ขั้น 4: AMR ติด UR พากล่องเดิม (BOX-W1 · 2/3) แวะคลังย่อยเพื่อเติม Crystal',
      };
    } else if (t < T.sol2PickStart) {
      phase = {
        code: 'SUB_WH_QR_SCAN',
        tone: 'cyan',
        label: 'ขั้น 4: กล้องที่แขน UR สแกนป้าย QR-SUB-CRYSTAL ยืนยันชั้นเก็บ Crystal',
      };
    } else if (t < T.sol2PickRetract) {
      phase = {
        code: 'MOBILE_UR_TOPUP_CRYSTAL',
        tone: 'cyan',
        label: 'ขั้น 4: แขน UR บนรถหยิบ Crystal 1 ขวดจากคลังย่อยเติมลงกล่องเดิม (BOX-W1)',
      };
    } else if (t < T.sol2ToLineStart) {
      phase = {
        code: 'COUNT_UPDATED_3_OF_3',
        tone: 'mint',
        label: 'ขั้น 5: ยอดเปลี่ยนเป็น “ครบ 3/3” (สิงห์ 2 + Crystal 1) → ปล่อยรถไปไลน์ผลิต',
      };
    } else if (t < T.sol2ToLineEnd) {
      phase = {
        code: 'DELIVER_TO_PRODUCTION_LINE',
        tone: 'mint',
        label: 'ขั้น 5: AMR ติด UR นำกล่องที่เติมครบ 3/3 วิ่งจากคลังย่อยไปเทียบท้ายรถที่ไลน์ผลิต',
      };
    } else if (t < T.sol2UnloadEnd) {
      phase = {
        code: 'LINE_UNLOAD_BOX',
        tone: 'cyan',
        label: 'ขั้น 5: ถ่ายกล่อง BOX-W1 (3/3) จากท้ายรถ AMR ติด UR ลงสายพานรับของไลน์ผลิต',
      };
    } else {
      phase = {
        code: 'DELIVERED_PRODUCTION_LINE',
        tone: 'mint',
        label: 'ส่งถึงจุดรับ (ไลน์ผลิต) แล้ว! แวะคลังย่อยเติม Crystal ครบ 3/3 และลงสายพานรับเรียบร้อย',
      };
    }
  }

  return {
    time: t,
    totalDuration,
    solution,
    subWarehouseStock,
    isOutOfStockHold,
    order: WAREHOUSE_ORDER,
    counts: {
      singha: inBoxSingha,
      crystal: inBoxCrystal,
      total: inBoxTotal,
      required: WAREHOUSE_ORDER.required,
    },
    gateScanning,
    completenessBadge,
    completenessTone,
    selectedAmrText,
    dispatchReason,
    activeArmRole,
    box: {
      id: WAREHOUSE_ORDER.boxId,
      pos: boxPos,
      yaw: boxYaw,
      holder: boxHolder,
    },
    bottles,
    vehicles: {
      noArm: amrNoArm,
      withUr: amrWithUr,
    },
    arms: {
      fixedA: { basePos: fixedBase, gripPos: fixedGrip, jawClosed: fixedJawClosed, active: fixedUrActive },
      mobileUr: { basePos: mobileBase, gripPos: mobileGrip, jawClosed: mobileJawClosed, active: mobileUrActive },
    },
    subQrScan,
    pusherExtend,
    lineUnloading,
    activeRoute: solution === 'sol1' ? 'direct' : 'detour',
    delivered: phase.code === 'DELIVERED_PRODUCTION_LINE',
    phase,
  };
}
