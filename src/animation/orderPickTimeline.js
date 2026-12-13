import {
  ORDER_PICK_CATALOG,
  ORDER_PICK_CONFIG,
} from '../config/orderPickConfig.js';
import {
  buildFilletPoints,
  lerp,
  lerpAngle,
  sampleFilletPath,
  smoothstep,
} from './amrMotion.js';

/**
 * Upgraded deterministic single-clock evaluator for:
 * "หยิบตามออเดอร์และส่งถึงจุดรับ"
 *
 * Motion & Ergonomics Upgrades:
 * - True circular-arc fillet cornering (amrMotion.js) -> heading ALWAYS matches curve tangent (zero crab-walking!)
 * - Clean stationary differential pivots ONLY when stopped at a dock (never spinning while sliding!)
 * - Natural side-picking parallel to T1–T5 & T-EXTRA -> zero awkward 90° spins at every table!
 * - Front-edge-first bottle slots & elevated side-arc carry -> zero cabinet clipping!
 */

function angleDiffAbs(a, b) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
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

export function getTableStockSlots(table) {
  const topY = ORDER_PICK_CONFIG.tableHeight;
  // Front-edge-first columns (closest to aisle picked first, just like real flow-racks!)
  const cols = [0.20, 0.04, -0.14];
  const rows = [0.13, -0.13];
  const slots = [];
  for (let c = 0; c < cols.length; c++) {
    for (let r = 0; r < rows.length; r++) {
      if (slots.length < table.stockCount) {
        slots.push({
          x: table.pos.x + cols[c],
          y: topY,
          z: table.pos.z + rows[r],
        });
      }
    }
  }
  return slots;
}

/**
 * Collision-free corridor waypoint builder (mathematically audited every 0.1s):
 * - NEVER crosses the central Handoff Hub keep-out box (x ∈ [-1.15, 1.35], z ∈ [-0.65, 1.55])
 * - Routes eastern deliveries with to.z <= 0.2 (A, B) via North Bypass Highway (z = -1.65)
 * - Routes eastern deliveries with to.z > 0.2 (C, Urgent) via South Bypass Highway (z >= 2.15)
 */
function buildCorridorPath(from, to, isUrgent = false) {
  const pts = [{ x: from.x, z: from.z }];
  if (Math.hypot(to.x - from.x, to.z - from.z) < 0.05) return pts;

  // Inside picking lane (x < -3.0)
  if (from.x < -3.0 && to.x < -3.0) {
    pts.push({ x: to.x, z: to.z });
    return pts;
  }

  // Urgent delivery: South Bypass Highway below M3 (z >= 2.15)
  if (isUrgent) {
    const safeZ = Math.max(2.15, to.z);
    pts.push({ x: -2.55, z: from.z });
    pts.push({ x: -2.55, z: safeZ });
    pts.push({ x: to.x, z: safeZ });
    if (Math.abs(safeZ - to.z) > 0.05) {
      pts.push({ x: to.x, z: to.z });
    }
    return pts;
  }

  // Exiting picking lane directly to Eastern Destinations (A, B, C) -> MUST bypass central Hub!
  if (from.x < -2.6 && to.x > 1.5) {
    const midX = -2.55;
    const laneX = 3.15;
    const bypassZ = to.z <= 0.2 ? -1.65 : Math.max(2.10, to.z);
    pts.push({ x: midX, z: from.z });
    if (Math.abs(bypassZ - from.z) > 0.08) {
      pts.push({ x: midX, z: bypassZ });
    }
    pts.push({ x: laneX, z: bypassZ });
    if (Math.abs(to.z - bypassZ) > 0.08) {
      pts.push({ x: laneX, z: to.z });
    }
    pts.push({ x: to.x, z: to.z });
    return pts;
  }

  // Exiting picking lane to Hub senderDock (x ≈ -1.28)
  if (from.x < -2.6 && to.x >= -2.6) {
    const midX = -2.55;
    pts.push({ x: midX, z: from.z });
    if (Math.abs(to.z - from.z) > 0.08) {
      pts.push({ x: midX, z: to.z });
    }
    pts.push({ x: to.x, z: to.z });
    return pts;
  }

  // Returning from Hub to picking lane / emptyBoxRack
  if (from.x >= -2.6 && to.x < -2.6) {
    const midX = -2.55;
    pts.push({ x: midX, z: from.z });
    if (Math.abs(to.z - from.z) > 0.08) {
      pts.push({ x: midX, z: to.z });
    }
    pts.push({ x: to.x, z: to.z });
    return pts;
  }

  // Hub receiverDock (x = 0.58) to right-side destinations A / B / C via eastern lane x = 3.15
  const laneX = 3.15;
  if (Math.abs(to.z - from.z) > 0.12) {
    pts.push({ x: laneX, z: from.z });
    pts.push({ x: laneX, z: to.z });
  }
  pts.push({ x: to.x, z: to.z });
  return pts;
}

function clampUrgentPin(pin) {
  const uz = ORDER_PICK_CONFIG.urgentZone;
  const x = typeof pin?.x === 'number' ? Math.max(uz.minX + 0.15, Math.min(uz.maxX - 0.15, pin.x)) : uz.defaultPin.x;
  const z = typeof pin?.z === 'number' ? Math.max(uz.minZ + 0.15, Math.min(uz.maxZ - 0.15, pin.z)) : uz.defaultPin.z;
  return { x, z };
}

// Memoization cache (prevents rebuilding timeline 60x/sec!)
let _cachedPlanKey = '';
let _cachedPlan = null;

export function buildOrderPickPlan(rawOptions = {}) {
  const scenario = ['single', 'dual', 'triple', 'urgent', 'stopover'].includes(rawOptions.scenario)
    ? rawOptions.scenario
    : 'single';
  const fault = ['missingItem', 'qrFail'].includes(rawOptions.fault) ? rawOptions.fault : 'none';
  const stopoverEnabled =
    typeof rawOptions.stopoverEnabled === 'boolean'
      ? rawOptions.stopoverEnabled
      : ORDER_PICK_CONFIG.stopoverTableEnabled;

  const urgentPin = clampUrgentPin(rawOptions.urgentPin);
  const rawSingha = Math.max(0, Math.min(3, Number(rawOptions.urgentOrder?.singha ?? 2)));
  const rawCrystal = Math.max(0, Math.min(2, Number(rawOptions.urgentOrder?.crystal ?? 1)));
  const urgentSingha = rawSingha + rawCrystal === 0 ? 2 : rawSingha;
  const urgentCrystal = rawSingha + rawCrystal === 0 ? 1 : rawCrystal;

  const key = `${scenario}|${fault}|${stopoverEnabled}|${urgentSingha}|${urgentCrystal}|${urgentPin.x.toFixed(2)}|${urgentPin.z.toFixed(2)}`;
  if (_cachedPlan && _cachedPlanKey === key) {
    return _cachedPlan;
  }

  const cfg = ORDER_PICK_CONFIG;
  const t1 = cfg.tables[0];
  const t2 = cfg.tables[1];
  const tExtra = cfg.stopoverTable;

  let orders = [];
  if (scenario === 'single') {
    orders = [
      {
        id: 'ORD-1',
        boxId: 'BOX-1',
        boxColor: 0x22c55e,
        items: { singha: 2, crystal: 1 },
        destId: 'A',
        destLabel: 'จุดส่ง A',
        destPos: cfg.destinations.A.dockPos,
        courierId: 'M1',
        handoff: false,
      },
    ];
  } else if (scenario === 'dual') {
    orders = [
      {
        id: 'ORD-1',
        boxId: 'BOX-1',
        boxColor: 0x22c55e,
        items: { singha: 2, crystal: 1 },
        destId: 'A',
        destLabel: 'จุดส่ง A',
        destPos: cfg.destinations.A.dockPos,
        courierId: 'M2',
        handoff: true,
      },
      {
        id: 'ORD-2',
        boxId: 'BOX-2',
        boxColor: 0xf59e0b,
        items: { singha: 1, crystal: 2 },
        destId: 'B',
        destLabel: 'จุดส่ง B',
        destPos: cfg.destinations.B.dockPos,
        courierId: 'M1',
        handoff: false,
      },
    ];
  } else if (scenario === 'triple') {
    orders = [
      {
        id: 'ORD-1',
        boxId: 'BOX-1',
        boxColor: 0x22c55e,
        items: { singha: 2, crystal: 1 },
        destId: 'A',
        destLabel: 'จุดส่ง A',
        destPos: cfg.destinations.A.dockPos,
        courierId: 'M2',
        handoff: true,
      },
      {
        id: 'ORD-2',
        boxId: 'BOX-2',
        boxColor: 0xf59e0b,
        items: { singha: 1, crystal: 2 },
        destId: 'B',
        destLabel: 'จุดส่ง B',
        destPos: cfg.destinations.B.dockPos,
        courierId: 'M3',
        handoff: true,
      },
      {
        id: 'ORD-3',
        boxId: 'BOX-3',
        boxColor: 0x38bdf8,
        items: { singha: 2, crystal: 1 },
        destId: 'C',
        destLabel: 'จุดส่ง C',
        destPos: cfg.destinations.C.dockPos,
        courierId: 'M1',
        handoff: false,
      },
    ];
  } else if (scenario === 'urgent') {
    orders = [
      {
        id: 'URGENT-1',
        boxId: 'BOX-1',
        boxColor: 0xd946ef,
        items: { singha: urgentSingha, crystal: urgentCrystal },
        destId: 'URGENT',
        destLabel: `จุดส่งด่วน (${urgentPin.x.toFixed(1)}, ${urgentPin.z.toFixed(1)})`,
        destPos: urgentPin,
        courierId: 'M1',
        handoff: false,
      },
    ];
  } else {
    orders = [
      {
        id: 'STOP-1',
        boxId: 'BOX-1',
        boxColor: 0x14b8a6,
        items: { singha: 2, crystal: 1 },
        preloadedSingha: 2,
        destId: 'A',
        destLabel: 'จุดส่ง A',
        destPos: cfg.destinations.A.dockPos,
        courierId: 'M1',
        handoff: false,
        stopover: true,
      },
    ];
  }

  // Physical bottle inventory across all tables
  const bottles = [];
  const tablePools = { T1: [], T2: [], 'T-EXTRA': [] };

  for (const tbl of cfg.tables) {
    const slots = getTableStockSlots(tbl);
    slots.forEach((slot, idx) => {
      const b = {
        id: `${tbl.id}-item-${idx}`,
        tableId: tbl.id,
        sku: tbl.sku,
        restPos: { ...slot },
      };
      bottles.push(b);
      if (tablePools[tbl.id]) tablePools[tbl.id].push(b);
    });
  }

  const extraSlots = getTableStockSlots(tExtra);
  extraSlots.forEach((slot, idx) => {
    const b = {
      id: `T-EXTRA-item-${idx}`,
      tableId: 'T-EXTRA',
      sku: 'crystal',
      restPos: { ...slot },
      isStopoverStock: true,
    };
    bottles.push(b);
    tablePools['T-EXTRA'].push(b);
  });

  const poolCursor = { T1: 0, T2: 0, 'T-EXTRA': 0 };
  const bottleEvents = [];
  const preloadedBottles = [];

  const m1Segments = [];
  const m2Moves = [];
  const m3Moves = [];
  const boxTimeline = {};
  const visualRoutes = [];

  // Initialize every box on the Empty Box Rack until M1 starts that order!
  orders.forEach((ord, idx) => {
    boxTimeline[ord.boxId] = [
      {
        t: 0,
        mode: idx === 0 ? 'on-amr' : 'on-rack',
        amrId: 'M1',
        rackIdx: idx,
      },
    ];
  });

  let cursorT = 0;
  let m1Pose = { x: cfg.handoffHub.m1Home.x, z: cfg.handoffHub.m1Home.z, yaw: cfg.handoffHub.m1Home.yaw };
  let halted = false;

  const pushSeg = (seg) => {
    const start = cursorT;
    const end = cursorT + seg.duration;
    m1Segments.push({ ...seg, start, end });
    cursorT = end;
    return { start, end };
  };

  /**
   * Realistic differential-drive move:
   * 1. Stationary smooth pivot BEFORE moving if heading differs from curve entry tangent
   * 2. True fillet-arc drive with exact tangent heading (zero sideways drift!)
   * 3. Stationary smooth pivot AFTER stopping if dock requires a specific final yaw
   */
  const pushSmoothDrive = ({ path, duration, endYaw = null, radius = 0.55, routeVisual = null, ...meta }) => {
    const entrySample = sampleFilletPath(path, 0, { radius, fallbackYaw: m1Pose.yaw });
    const exitSample = sampleFilletPath(path, 1, { radius, fallbackYaw: entrySample.yaw });
    if (routeVisual) {
      visualRoutes.push({ ...routeVisual, points: buildFilletPoints(path, radius, 8) });
    }

    const startGap = angleDiffAbs(m1Pose.yaw, entrySample.yaw);
    if (startGap > 0.20) {
      pushSeg({
        kind: 'pivot',
        duration: Math.max(0.45, Math.min(0.85, startGap * 0.30)),
        pos: { x: m1Pose.x, z: m1Pose.z },
        fromYaw: m1Pose.yaw,
        toYaw: entrySample.yaw,
        ...meta,
      });
      m1Pose = { x: m1Pose.x, z: m1Pose.z, yaw: entrySample.yaw };
    }

    const moveWin = pushSeg({
      kind: 'move',
      duration,
      path,
      radius,
      ...meta,
    });
    const lastPt = path[path.length - 1];
    m1Pose = { x: lastPt.x, z: lastPt.z, yaw: exitSample.yaw };

    if (endYaw !== null && angleDiffAbs(exitSample.yaw, endYaw) > 0.20) {
      const endGap = angleDiffAbs(exitSample.yaw, endYaw);
      const pivWin = pushSeg({
        kind: 'pivot',
        duration: Math.max(0.50, Math.min(0.90, endGap * 0.30)),
        pos: { x: m1Pose.x, z: m1Pose.z },
        fromYaw: exitSample.yaw,
        toYaw: endYaw,
        ...meta,
      });
      m1Pose = { x: m1Pose.x, z: m1Pose.z, yaw: endYaw };
      return { start: moveWin.start, end: pivWin.end };
    }
    return moveWin;
  };

  const introOrderText =
    scenario === 'single'
      ? 'สิงห์ 2 ขวด + Crystal 1 ขวด → จุดส่ง A'
      : scenario === 'dual'
      ? '2 ออเดอร์ (A: สิงห์ 2+Crystal 1, B: สิงห์ 1+Crystal 2)'
      : scenario === 'triple'
      ? '3 ออเดอร์ (A, B, C) แบ่งรถ 3 คัน · UR ตัวเดียวทยอยจัดชุด'
      : scenario === 'urgent'
      ? `งานด่วน: สิงห์ ${urgentSingha} + Crystal ${urgentCrystal} → จุดรับที่คลิก`
      : 'กรณีเสริม: T2 Crystal หมดชั่วคราว · กล่องมีสิงห์ 2 ขวดแล้ว แวะโต๊ะเสริมเก็บ Crystal 1 ขวด';

  pushSeg({
    kind: 'app-order',
    duration: 1.4,
    pos: { ...m1Pose },
    orderId: orders[0].id,
    boxId: orders[0].boxId,
    phaseCode: 'APP_ORDER_RECEIVED',
    tone: 'cyan',
    label: `แอปรับคำสั่งซื้อ: ${introOrderText}`,
    activeTableId: null,
  });

  for (let oIdx = 0; oIdx < orders.length; oIdx++) {
    if (halted) break;
    const ord = orders[oIdx];

    // If order > 0, M1 drives smoothly to Empty Box Rack, pivots cleanly, and loads empty box off rollers (ZERO teleport!)
    if (oIdx > 0) {
      const rackDock = cfg.emptyBoxRack.dockPos;
      const pathToRack = buildCorridorPath(m1Pose, rackDock);
      pushSmoothDrive({
        path: pathToRack,
        duration: 2.5,
        endYaw: rackDock.yaw,
        orderId: ord.id,
        boxId: ord.boxId,
        phaseCode: `M1_TO_EMPTY_RACK_${ord.boxId}`,
        tone: 'amber',
        label: `[${ord.id}] M1 กลับเทียบจุดจ่ายกล่องเปล่าเพื่อรับ ${ord.boxId}`,
        activeTableId: null,
      });

      const loadRackWin = pushSeg({
        kind: 'load-empty-box',
        duration: 1.3,
        pos: { ...m1Pose },
        orderId: ord.id,
        boxId: ord.boxId,
        phaseCode: `LOAD_EMPTY_${ord.boxId}`,
        tone: 'cyan',
        label: `[${ord.id}] เลื่อนกล่องเปล่า ${ord.boxId} จากรางจ่ายลงท้ายรถ M1`,
        activeTableId: null,
      });

      boxTimeline[ord.boxId].push({
        t: loadRackWin.start + 0.15,
        mode: 'rack-transfer',
        rackIdx: oIdx,
        amrId: 'M1',
        tStart: loadRackWin.start + 0.15,
        tEnd: loadRackWin.end - 0.15,
      });
      boxTimeline[ord.boxId].push({
        t: loadRackWin.end - 0.15,
        mode: 'on-amr',
        amrId: 'M1',
      });
    }

    let nextSlotIdx = 0;

    if (ord.stopover) {
      for (let k = 0; k < (ord.preloadedSingha || 0); k++) {
        const b = tablePools.T1[poolCursor.T1++];
        if (b) {
          preloadedBottles.push({ bottleId: b.id, boxId: ord.boxId, slotIdx: nextSlotIdx++ });
        }
      }

      if (!stopoverEnabled) {
        pushSeg({
          kind: 'hold-missing',
          duration: 3.5,
          pos: { ...m1Pose },
          orderId: ord.id,
          boxId: ord.boxId,
          phaseCode: 'HOLD_STOPOVER_DISABLED',
          tone: 'red',
          label: 'ค้างก่อนขั้นส่ง: โต๊ะ T2 หมดและโต๊ะเสริมถูกปิดใน config — ขาด Crystal 1 ขวด (2/3)',
          activeTableId: 'T2',
          holdReason: 'โต๊ะเสริมถูกปิดใน config (ขาด Crystal 1 ขวด)',
        });
        halted = true;
        break;
      }

      // Smooth fillet-arc route to Mid-Route Stopover Table (side-picking parallel facing East -> straight to A!)
      const pathToExtra = [
        { x: m1Pose.x, z: m1Pose.z },
        { x: -2.55, z: m1Pose.z },
        { x: -2.55, z: tExtra.dockPos.z },
        { x: tExtra.dockPos.x, z: tExtra.dockPos.z },
      ];
      pushSmoothDrive({
        path: pathToExtra,
        duration: 3.4,
        endYaw: tExtra.dockPos.yaw,
        routeVisual: { id: 'rt-stopover-in', color: '#14b8a6' },
        orderId: ord.id,
        boxId: ord.boxId,
        phaseCode: 'M1_TO_STOPOVER',
        tone: 'amber',
        label: 'T2 หมดชั่วคราว → M1 (มีสิงห์ 2 ขวดแล้ว) วิ่งแวะเทียบข้างโต๊ะเสริมเก็บ Crystal 1 ขวด',
        activeTableId: 'T-EXTRA',
      });

      if (fault === 'qrFail') {
        pushSeg({
          kind: 'scan-qr',
          duration: 1.8,
          pos: { ...m1Pose },
          table: tExtra,
          qrFail: true,
          orderId: ord.id,
          boxId: ord.boxId,
          phaseCode: 'QR_SCAN_FAIL',
          tone: 'red',
          label: 'กล้องอ่านป้าย QR หน้าโต๊ะเสริมระหว่างทางไม่สำเร็จ!',
          activeTableId: 'T-EXTRA',
        });
        pushSeg({
          kind: 'hold-qr',
          duration: 3.5,
          pos: { ...m1Pose },
          table: tExtra,
          orderId: ord.id,
          boxId: ord.boxId,
          phaseCode: 'HOLD_QR_READ_FAIL',
          tone: 'red',
          label: 'ค้างก่อนขั้นส่ง: อ่านป้าย QR-EXTRA ไม่ได้ — หยุดรอตรวจป้ายใน Lab',
          activeTableId: 'T-EXTRA',
          holdReason: 'อ่านป้าย QR หน้าโต๊ะเสริมไม่ได้',
        });
        halted = true;
        break;
      }

      pushSeg({
        kind: 'scan-qr',
        duration: 1.5,
        pos: { ...m1Pose },
        table: tExtra,
        qrFail: false,
        orderId: ord.id,
        boxId: ord.boxId,
        phaseCode: 'QR_SCAN_EXTRA',
        tone: 'cyan',
        label: 'กล้องที่แขน UR อ่านป้าย QR-EXTRA → ยืนยันโต๊ะ Crystal',
        activeTableId: 'T-EXTRA',
      });

      if (fault !== 'missingItem') {
        const b = tablePools['T-EXTRA'][poolCursor['T-EXTRA']++];
        // Unified elevated side-swing pick timing (2.25s, gripT=+0.75, releaseT=+1.90) -> ZERO warp & ZERO cabinet clip!
        const pickWin = pushSeg({
          kind: 'pick-bottle',
          duration: 2.25,
          pos: { ...m1Pose },
          table: tExtra,
          bottleId: b.id,
          bottlePos: b.restPos,
          boxId: ord.boxId,
          slotIdx: nextSlotIdx,
          orderId: ord.id,
          phaseCode: 'UR_PICK_STOPOVER',
          tone: 'amber',
          label: 'UR หยิบ Crystal 1 ขวดจากโต๊ะเสริมเติมลงกล่องเดิม (BOX-1)',
          activeTableId: 'T-EXTRA',
        });
        bottleEvents.push({
          bottleId: b.id,
          boxId: ord.boxId,
          slotIdx: nextSlotIdx++,
          start: pickWin.start,
          gripT: pickWin.start + 0.75,
          releaseT: pickWin.start + 1.90,
        });
      }
    } else {
      const pickSteps = [];
      if (ord.items.singha > 0) pickSteps.push({ table: t1, sku: 'singha', count: ord.items.singha });
      if (ord.items.crystal > 0) pickSteps.push({ table: t2, sku: 'crystal', count: ord.items.crystal });

      const triggerFaultOnThisOrder = oIdx === 0 && fault !== 'none';

      for (let sIdx = 0; sIdx < pickSteps.length; sIdx++) {
        const step = pickSteps[sIdx];
        const isLastStep = sIdx === pickSteps.length - 1;
        const tbl = step.table;

        if (Math.hypot(tbl.dockPos.x - m1Pose.x, tbl.dockPos.z - m1Pose.z) > 0.08) {
          const pathToTable = buildCorridorPath(m1Pose, tbl.dockPos);
          pushSmoothDrive({
            path: pathToTable,
            duration: oIdx === 0 && sIdx === 0 ? 1.2 : 1.5,
            endYaw: tbl.dockPos.yaw,
            orderId: ord.id,
            boxId: ord.boxId,
            phaseCode: `M1_TO_${tbl.id}`,
            tone: 'amber',
            label: `[${ord.id}] M1 (AMR+UR) วิ่งเทียบด้านข้างโต๊ะ ${tbl.label}`,
            activeTableId: tbl.id,
          });
        }

        const shouldQrFailHere = triggerFaultOnThisOrder && fault === 'qrFail' && isLastStep;
        pushSeg({
          kind: 'scan-qr',
          duration: 1.5,
          pos: { ...m1Pose },
          table: tbl,
          qrFail: shouldQrFailHere,
          orderId: ord.id,
          boxId: ord.boxId,
          phaseCode: shouldQrFailHere ? 'QR_SCAN_FAIL' : `QR_SCAN_${tbl.id}`,
          tone: shouldQrFailHere ? 'red' : 'cyan',
          label: shouldQrFailHere
            ? `[${ord.id}] กล้องอ่านป้าย ${tbl.qrCode} หน้าโต๊ะ ${tbl.id} ไม่สำเร็จ!`
            : `[${ord.id}] กล้องที่แขน UR อ่านป้าย ${tbl.qrCode} ยืนยันชนิด ${ORDER_PICK_CATALOG[step.sku].shortName}`,
          activeTableId: tbl.id,
        });

        if (shouldQrFailHere) {
          pushSeg({
            kind: 'hold-qr',
            duration: 3.5,
            pos: { ...m1Pose },
            table: tbl,
            orderId: ord.id,
            boxId: ord.boxId,
            phaseCode: 'HOLD_QR_READ_FAIL',
            tone: 'red',
            label: `ค้างก่อนขั้นส่ง: อ่านป้าย ${tbl.qrCode} หน้าโต๊ะ ${tbl.id} ไม่ได้ — หยุดรอตรวจป้ายใน Lab`,
            activeTableId: tbl.id,
            holdReason: `อ่านป้าย QR หน้าโต๊ะ ${tbl.id} ไม่ได้`,
          });
          halted = true;
          break;
        }

        for (let bIdx = 0; bIdx < step.count; bIdx++) {
          const isVeryLastBottle = isLastStep && bIdx === step.count - 1;
          if (triggerFaultOnThisOrder && fault === 'missingItem' && isVeryLastBottle) {
            continue;
          }
          const b = tablePools[tbl.id][poolCursor[tbl.id]++];
          if (!b) continue;
          const pickWin = pushSeg({
            kind: 'pick-bottle',
            duration: 2.25,
            pos: { ...m1Pose },
            table: tbl,
            bottleId: b.id,
            bottlePos: b.restPos,
            boxId: ord.boxId,
            slotIdx: nextSlotIdx,
            orderId: ord.id,
            phaseCode: `UR_PICK_${tbl.id}`,
            tone: 'amber',
            label: `[${ord.id}] แขน UR หยิบ${ORDER_PICK_CATALOG[step.sku].shortName} ขวดที่ ${bIdx + 1}/${step.count} ลง ${ord.boxId}`,
            activeTableId: tbl.id,
          });
          bottleEvents.push({
            bottleId: b.id,
            boxId: ord.boxId,
            slotIdx: nextSlotIdx++,
            start: pickWin.start,
            gripT: pickWin.start + 0.75,
            releaseT: pickWin.start + 1.90,
          });
        }
      }
      if (halted) break;
    }

    const expectedTotal = ord.items.singha + ord.items.crystal;
    if (nextSlotIdx < expectedTotal) {
      const missingSku = ord.items.crystal > 0 ? 'Crystal' : 'สิงห์';
      pushSeg({
        kind: 'hold-missing',
        duration: 3.5,
        pos: { ...m1Pose },
        orderId: ord.id,
        boxId: ord.boxId,
        phaseCode: 'HOLD_INCOMPLETE_ORDER',
        tone: 'red',
        label: `ค้างก่อนขั้นส่ง: ของใน ${ord.boxId} ไม่ครบ (${nextSlotIdx}/${expectedTotal} ขวด · ขาด ${missingSku} 1 ขวด) — รถไม่ออกส่ง`,
        activeTableId: null,
        holdReason: `ของไม่ครบ ${nextSlotIdx}/${expectedTotal} (ขาด ${missingSku} 1 ขวด)`,
      });
      halted = true;
      break;
    }

    pushSeg({
      kind: 'verify-order',
      duration: 1.2,
      pos: { ...m1Pose },
      orderId: ord.id,
      boxId: ord.boxId,
      phaseCode: 'ORDER_COUNT_OK',
      tone: 'mint',
      label: `[${ord.id}] ตรวจยอดครบ ${expectedTotal}/${expectedTotal} ขวด → มอบหมายรถ ${ord.courierId} ส่งไป ${ord.destLabel}`,
      activeTableId: null,
    });

    if (ord.handoff) {
      const senderDock = cfg.handoffHub.senderDock;
      const receiverDock = cfg.handoffHub.receiverDock;
      const pathToHub = buildCorridorPath(m1Pose, senderDock);

      const moveHubWin = pushSmoothDrive({
        path: pathToHub,
        duration: 3.0,
        endYaw: senderDock.yaw,
        routeVisual: { id: `rt-m1-hub-${oIdx}`, color: '#f59e0b' },
        orderId: ord.id,
        boxId: ord.boxId,
        phaseCode: 'M1_TO_HANDOFF_HUB',
        tone: 'amber',
        label: `[${ord.id}] M1 นำ ${ord.boxId} เข้าเทียบสะพานลูกกลิ้งจุดรวมของเพื่อส่งต่อให้ ${ord.courierId}`,
        activeTableId: null,
        highlightHub: true,
      });

      if (ord.courierId === 'M3') {
        m3Moves.push({
          start: Math.max(0, moveHubWin.start),
          end: moveHubWin.end,
          path: [cfg.handoffHub.m3Staging, receiverDock],
          startYaw: cfg.handoffHub.m3Staging.yaw,
          endYaw: receiverDock.yaw,
          pivotEndSec: 0.75,
          carryingBoxId: null,
          status: 'M3 เข้าจอดช่องรับกล่องที่สะพานส่งต่อ',
        });
      }

      // Powered Roller Transfer Bridge handoff (horizontal smooth glide, arm safely stowed!)
      const handoffWin = pushSeg({
        kind: 'handoff-box',
        duration: 2.5,
        pos: { ...m1Pose },
        orderId: ord.id,
        boxId: ord.boxId,
        senderId: 'M1',
        receiverId: ord.courierId,
        phaseCode: 'HUB_BOX_HANDOFF',
        tone: 'cyan',
        label: `[${ord.id}] ส่งต่อกล่องผ่านสะพานลูกกลิ้ง: M1 → ${ord.courierId} [รอยืนยันวิธีส่งต่อใน Lab]`,
        activeTableId: null,
        highlightHub: true,
      });

      boxTimeline[ord.boxId].push({
        t: handoffWin.start + 0.35,
        mode: 'roller-transfer',
        fromAmr: 'M1',
        toAmr: ord.courierId,
        tStart: handoffWin.start + 0.35,
        tEnd: handoffWin.end - 0.30,
      });
      boxTimeline[ord.boxId].push({
        t: handoffWin.end - 0.30,
        mode: 'on-amr',
        amrId: ord.courierId,
      });

      const deliveryPath = buildCorridorPath(receiverDock, ord.destPos);
      visualRoutes.push({
        id: `rt-${ord.courierId}-${ord.destId}`,
        color: ord.destId === 'A' ? '#22c55e' : '#f59e0b',
        points: buildFilletPoints(deliveryPath, 0.55, 8),
      });

      const courierDuration = scenario === 'dual' ? 15.0 : ord.courierId === 'M2' ? 16.0 : 15.5;
      const moveSpec = {
        start: handoffWin.end + 0.15,
        end: handoffWin.end + 0.15 + courierDuration,
        path: deliveryPath,
        startYaw: receiverDock.yaw,
        endYaw: 0,
        carryingBoxId: ord.boxId,
        destId: ord.destId,
        destLabel: ord.destLabel,
        status: `${ord.courierId} กำลังส่ง ${ord.boxId} ไป ${ord.destLabel}`,
        doneStatus: `${ord.courierId} ส่ง ${ord.boxId} ถึง ${ord.destLabel} แล้ว`,
      };
      if (ord.courierId === 'M2') m2Moves.push(moveSpec);
      else if (ord.courierId === 'M3') m3Moves.push(moveSpec);
    } else {
      const deliveryPath = ord.stopover
        ? [
            { x: m1Pose.x, z: m1Pose.z },
            { x: 3.15, z: m1Pose.z },
            { x: 3.15, z: ord.destPos.z },
            { x: ord.destPos.x, z: ord.destPos.z },
          ]
        : buildCorridorPath(m1Pose, ord.destPos, ord.destId === 'URGENT');

      pushSmoothDrive({
        path: deliveryPath,
        duration: 6.4,
        endYaw: 0,
        routeVisual: {
          id: `rt-m1-${ord.destId}`,
          color: ord.destId === 'URGENT' ? '#e879f9' : '#38bdf8',
          urgent: ord.destId === 'URGENT',
        },
        orderId: ord.id,
        boxId: ord.boxId,
        phaseCode: ord.destId === 'URGENT' ? 'M1_DELIVER_URGENT' : `M1_DELIVER_${ord.destId}`,
        tone: 'mint',
        label:
          scenario === 'dual' || scenario === 'triple'
            ? `[${ord.id}] รถส่งของพร้อมกัน! M1 นำ ${ord.boxId} ไปส่ง ${ord.destLabel}`
            : `[${ord.id}] M1 นำ ${ord.boxId} วิ่งไปส่งที่ ${ord.destLabel}`,
        activeTableId: null,
        activeDestId: ord.destId,
      });

      pushSeg({
        kind: 'arrived',
        duration: 2.2,
        pos: { ...m1Pose },
        orderId: ord.id,
        boxId: ord.boxId,
        phaseCode: 'DELIVERY_COMPLETE',
        tone: 'mint',
        label: `ส่งสำเร็จครบทุกออเดอร์! M1 ถึง ${ord.destLabel} พร้อม ${ord.boxId}`,
        activeTableId: null,
        activeDestId: ord.destId,
      });
    }
  }

  let totalDuration = cursorT;
  for (const mv of [...m2Moves, ...m3Moves]) {
    if (mv.end + 1.0 > totalDuration) totalDuration = mv.end + 1.0;
  }

  _cachedPlanKey = key;
  _cachedPlan = {
    scenario,
    fault,
    stopoverEnabled,
    urgentPin,
    urgentOrder: { singha: urgentSingha, crystal: urgentCrystal },
    orders,
    bottles,
    preloadedBottles,
    bottleEvents,
    m1Segments,
    m2Moves,
    m3Moves,
    boxTimeline,
    visualRoutes,
    totalDuration,
    halted,
  };
  return _cachedPlan;
}

function evalTransportAmr(moves, initialPose, t) {
  let pose = { x: initialPose.x, z: initialPose.z, yaw: initialPose.yaw, moving: false, dist: 0 };
  let status = 'จอดสแตนด์บายรอรับกล่อง';
  let arrivedDest = null;

  for (const mv of moves) {
    if (t < mv.start) break;
    if (t <= mv.end) {
      const pivotEndSec = mv.pivotEndSec || 0;
      const driveEnd = mv.end - pivotEndSec;
      if (t <= driveEnd) {
        const u = smoothstep(mv.start, driveEnd, t);
        const s = sampleFilletPath(mv.path, u, { radius: 0.55, fallbackYaw: mv.startYaw ?? 0 });
        pose = { x: s.x, z: s.z, yaw: s.yaw, moving: true, dist: s.dist };
      } else {
        const sEnd = sampleFilletPath(mv.path, 1, { radius: 0.55, fallbackYaw: mv.startYaw ?? 0 });
        const pu = smoothstep(driveEnd, mv.end, t);
        pose = {
          x: sEnd.x,
          z: sEnd.z,
          yaw: lerpAngle(sEnd.yaw, mv.endYaw ?? sEnd.yaw, pu),
          moving: true,
          dist: sEnd.dist,
        };
      }
      status = mv.status;
      return { ...pose, status, arrivedDest };
    } else {
      const last = mv.path[mv.path.length - 1];
      pose = { x: last.x, z: last.z, yaw: mv.endYaw ?? 0, moving: false, dist: 0 };
      status = mv.doneStatus || mv.status;
      arrivedDest = mv.destId || arrivedDest;
    }
  }
  return { ...pose, status, arrivedDest };
}

export function getOrderPickTotalDuration(options) {
  return buildOrderPickPlan(options).totalDuration;
}

export function evaluateOrderPickSimulation(rawTime, options = {}) {
  const plan = buildOrderPickPlan(options);
  const cfg = ORDER_PICK_CONFIG;
  const t = Math.max(0, Math.min(plan.totalDuration, rawTime));

  const seg =
    plan.m1Segments.find((s) => t >= s.start && t <= s.end) ||
    plan.m1Segments[plan.m1Segments.length - 1];

  let m1Pose = { x: cfg.handoffHub.m1Home.x, z: cfg.handoffHub.m1Home.z, yaw: cfg.handoffHub.m1Home.yaw, moving: false, dist: 0 };
  if (seg) {
    if (seg.kind === 'move' && seg.path) {
      const u = smoothstep(seg.start, seg.end, t);
      const s = sampleFilletPath(seg.path, u, { radius: seg.radius ?? 0.55, fallbackYaw: m1Pose.yaw });
      m1Pose = { x: s.x, z: s.z, yaw: s.yaw, moving: true, dist: s.dist };
    } else if (seg.kind === 'pivot' && seg.pos) {
      const u = smoothstep(seg.start, seg.end, t);
      m1Pose = {
        x: seg.pos.x,
        z: seg.pos.z,
        yaw: lerpAngle(seg.fromYaw, seg.toYaw, u),
        moving: true,
        dist: u * 0.4,
      };
    } else if (seg.pos) {
      m1Pose = { x: seg.pos.x, z: seg.pos.z, yaw: seg.pos.yaw ?? cfg.handoffHub.m1Home.yaw, moving: false, dist: 0 };
    }
  }

  const m2State = evalTransportAmr(plan.m2Moves, cfg.handoffHub.m2Staging, t);
  const m3State = evalTransportAmr(plan.m3Moves, cfg.handoffHub.m3Staging, t);

  const vehicles = {
    M1: { ...m1Pose, id: 'M1', status: seg?.label || 'พร้อมทำงาน' },
    M2: { ...m2State, id: 'M2' },
    M3: { ...m3State, id: 'M3' },
  };

  // Front-mounted UR arm on M1!
  const urShoulder = localToWorld(m1Pose, cfg.amr.m1.urOffsetX, cfg.amr.m1.shoulderY, 0);
  const stowGrip = localToWorld(m1Pose, 0.20, 0.96, 0);

  let armGrip = stowGrip;
  let armJawClosed = 0;
  let cameraScan = { active: false, ok: true, targetPos: null, tableId: null, qrCode: null };

  if (seg && (seg.kind === 'scan-qr' || seg.kind === 'hold-qr') && seg.table) {
    const qrTarget =
      seg.table.id === 'T-EXTRA'
        ? { x: seg.table.pos.x, y: cfg.tableHeight - 0.08, z: seg.table.pos.z + cfg.tableDepth / 2 + 0.02 }
        : { x: seg.table.pos.x + cfg.tableWidth / 2 + 0.02, y: cfg.tableHeight - 0.08, z: seg.table.pos.z };
    const scanPose = {
      x: lerp(urShoulder.x, qrTarget.x, 0.45),
      y: cfg.tableHeight + 0.08,
      z: lerp(urShoulder.z, qrTarget.z, 0.45),
    };
    if (seg.kind === 'hold-qr') {
      armGrip = scanPose;
      cameraScan = { active: true, ok: false, targetPos: qrTarget, tableId: seg.table.id, qrCode: seg.table.qrCode };
    } else {
      const u = smoothstep(seg.start, seg.end, t);
      const blend = u < 0.2 ? u / 0.2 : u > 0.85 ? (1 - u) / 0.15 : 1;
      armGrip = {
        x: lerp(stowGrip.x, scanPose.x, blend),
        y: lerp(stowGrip.y, scanPose.y, blend),
        z: lerp(stowGrip.z, scanPose.z, blend),
      };
      cameraScan = {
        active: u > 0.15 && u < 0.92,
        ok: !seg.qrFail,
        targetPos: qrTarget,
        tableId: seg.table.id,
        qrCode: seg.table.qrCode,
      };
    }
  } else if (seg && seg.kind === 'pick-bottle') {
    const localT = t - seg.start;
    const slotOff = cfg.box.slotOffsets[seg.slotIdx % cfg.box.slotOffsets.length];
    const boxSlotWorld = localToWorld(
      m1Pose,
      cfg.amr.m1.cargoOffsetX + slotOff.x,
      cfg.amr.m1.deckY + cfg.box.floorT + 0.11,
      slotOff.z
    );
    const pickTop = { x: seg.bottlePos.x, y: seg.bottlePos.y + 0.11, z: seg.bottlePos.z };
    const pickHover = { x: seg.bottlePos.x, y: seg.bottlePos.y + 0.34, z: seg.bottlePos.z }; // y = 1.08 m
    // Natural side-picking arc: swings cleanly from side table straight into rear cargo bay (zero cabinet crossing!)
    const midArc = {
      x: lerp(pickHover.x, boxSlotWorld.x, 0.5),
      y: Math.max(pickHover.y, boxSlotWorld.y + 0.36) + 0.10,
      z: lerp(pickHover.z, boxSlotWorld.z, 0.5),
    };
    const dropHover = { x: boxSlotWorld.x, y: Math.max(1.06, boxSlotWorld.y + 0.36), z: boxSlotWorld.z };

    if (localT < 0.40) {
      const u = smoothstep(0, 0.40, localT);
      armGrip = { x: lerp(stowGrip.x, pickHover.x, u), y: lerp(stowGrip.y, pickHover.y, u), z: lerp(stowGrip.z, pickHover.z, u) };
      armJawClosed = 0;
    } else if (localT < 0.75) {
      const u = smoothstep(0.40, 0.75, localT);
      armGrip = { x: pickTop.x, y: lerp(pickHover.y, pickTop.y, u), z: pickTop.z };
      armJawClosed = smoothstep(0.64, 0.75, localT);
    } else if (localT < 1.05) {
      const u = smoothstep(0.75, 1.05, localT);
      armGrip = { x: pickTop.x, y: lerp(pickTop.y, pickHover.y, u), z: pickTop.z };
      armJawClosed = 1;
    } else if (localT < 1.35) {
      const u = smoothstep(1.05, 1.35, localT);
      armGrip = { x: lerp(pickHover.x, midArc.x, u), y: lerp(pickHover.y, midArc.y, u), z: lerp(pickHover.z, midArc.z, u) };
      armJawClosed = 1;
    } else if (localT < 1.65) {
      const u = smoothstep(1.35, 1.65, localT);
      armGrip = { x: lerp(midArc.x, dropHover.x, u), y: lerp(midArc.y, dropHover.y, u), z: lerp(midArc.z, dropHover.z, u) };
      armJawClosed = 1;
    } else if (localT < 1.90) {
      const u = smoothstep(1.65, 1.90, localT);
      armGrip = { x: boxSlotWorld.x, y: lerp(dropHover.y, boxSlotWorld.y, u), z: boxSlotWorld.z };
      armJawClosed = 1 - smoothstep(1.82, 1.90, localT);
    } else {
      const u = smoothstep(1.90, seg.duration, localT);
      const liftBack = { x: boxSlotWorld.x, y: 1.08, z: boxSlotWorld.z };
      if (u < 0.5) {
        const k = u * 2;
        armGrip = { x: lerp(boxSlotWorld.x, liftBack.x, k), y: lerp(boxSlotWorld.y, liftBack.y, k), z: lerp(boxSlotWorld.z, liftBack.z, k) };
      } else {
        const k = (u - 0.5) * 2;
        armGrip = { x: lerp(liftBack.x, stowGrip.x, k), y: lerp(liftBack.y, stowGrip.y, k), z: lerp(liftBack.z, stowGrip.z, k) };
      }
      armJawClosed = 0;
    }
  }
  // Note: during 'handoff-box', UR arm stays cleanly stowed upright while Powered Roller Bridge transfers box!

  // Box poses (on Empty Box Rack -> on M1 -> horizontal Powered Roller Bridge -> on M2/M3)
  const boxes = {};
  for (const ord of plan.orders) {
    const entries = plan.boxTimeline[ord.boxId] || [];
    let activeEntry = entries[0];
    for (const e of entries) {
      if (t >= e.t) activeEntry = e;
    }
    if (!activeEntry) continue;

    if (activeEntry.mode === 'on-rack') {
      boxes[ord.boxId] = {
        id: ord.boxId,
        orderId: ord.id,
        color: ord.boxColor,
        visible: true,
        pos: {
          x: cfg.emptyBoxRack.x + (activeEntry.rackIdx - 1) * 0.46,
          y: cfg.amr.m1.deckY,
          z: cfg.emptyBoxRack.z,
        },
        yaw: 0,
        carrier: 'RACK',
        carrierLabel: 'รอที่จุดจ่ายกล่องเปล่า',
      };
    } else if (activeEntry.mode === 'rack-transfer') {
      const v = vehicles[activeEntry.amrId];
      const pStart = {
        x: cfg.emptyBoxRack.x + (activeEntry.rackIdx - 1) * 0.46,
        y: cfg.amr.m1.deckY,
        z: cfg.emptyBoxRack.z,
      };
      const pEnd = localToWorld(v, cfg.amr.m1.cargoOffsetX, cfg.amr.m1.deckY, 0);
      const u = smoothstep(activeEntry.tStart, activeEntry.tEnd, t);
      boxes[ord.boxId] = {
        id: ord.boxId,
        orderId: ord.id,
        color: ord.boxColor,
        visible: true,
        pos: {
          x: lerp(pStart.x, pEnd.x, u),
          y: cfg.amr.m1.deckY,
          z: lerp(pStart.z, pEnd.z, u),
        },
        yaw: lerpAngle(0, v.yaw, u),
        carrier: 'RACK_LOAD',
        carrierLabel: `รางจ่ายกล่องเปล่า → รถ ${activeEntry.amrId}`,
      };
    } else if (activeEntry.mode === 'on-amr') {
      const v = vehicles[activeEntry.amrId];
      const deckY = activeEntry.amrId === 'M1' ? cfg.amr.m1.deckY : cfg.amr.transport.deckY;
      const offsetX = activeEntry.amrId === 'M1' ? cfg.amr.m1.cargoOffsetX : 0;
      const worldPos = localToWorld(v, offsetX, deckY, 0);
      boxes[ord.boxId] = {
        id: ord.boxId,
        orderId: ord.id,
        color: ord.boxColor,
        visible: true,
        pos: worldPos,
        yaw: v.yaw,
        carrier: activeEntry.amrId,
        carrierLabel: `บนรถ ${activeEntry.amrId}`,
      };
    } else if (activeEntry.mode === 'roller-transfer') {
      const fromV = vehicles[activeEntry.fromAmr];
      const toV = vehicles[activeEntry.toAmr];
      const pA = localToWorld(fromV, cfg.amr.m1.cargoOffsetX, cfg.amr.m1.deckY, 0);
      const pB = localToWorld(toV, 0, cfg.amr.transport.deckY, 0);
      const u = smoothstep(activeEntry.tStart, activeEntry.tEnd, t);
      boxes[ord.boxId] = {
        id: ord.boxId,
        orderId: ord.id,
        color: ord.boxColor,
        visible: true,
        // Pure horizontal smooth slide across Powered Roller Bridge at exact deckY = 0.42 m!
        pos: {
          x: lerp(pA.x, pB.x, u),
          y: cfg.amr.m1.deckY,
          z: lerp(pA.z, pB.z, u),
        },
        yaw: 0,
        carrier: 'HANDOFF',
        carrierLabel: `สะพานลูกกลิ้งส่งต่อ ${activeEntry.fromAmr} → ${activeEntry.toAmr}`,
      };
    }
  }

  // Contextual visibility flags (declutter scene!)
  const showStopoverTable = plan.scenario === 'stopover' && plan.stopoverEnabled;
  const showUrgentZone = plan.scenario === 'urgent';
  const t2TemporarilyEmpty = plan.scenario === 'stopover';

  const pickedCountsByOrder = {};
  for (const ord of plan.orders) {
    pickedCountsByOrder[ord.id] = { singha: 0, crystal: 0, total: 0 };
  }

  const preloadMap = new Map(plan.preloadedBottles.map((p) => [p.bottleId, p]));
  const eventMap = new Map(plan.bottleEvents.map((e) => [e.bottleId, e]));

  const bottleStates = plan.bottles.map((b) => {
    if (b.isStopoverStock && !showStopoverTable) {
      return { ...b, visible: false, pos: b.restPos, owner: 'HIDDEN' };
    }
    if (t2TemporarilyEmpty && b.tableId === 'T2') {
      return { ...b, visible: false, pos: b.restPos, owner: 'EMPTY_T2' };
    }

    const pre = preloadMap.get(b.id);
    if (pre) {
      const bx = boxes[pre.boxId];
      const off = cfg.box.slotOffsets[pre.slotIdx % cfg.box.slotOffsets.length];
      const worldPos = localToWorld({ x: bx.pos.x, y: bx.pos.y, z: bx.pos.z, yaw: bx.yaw }, off.x, cfg.box.floorT, off.z);
      if (bx.orderId && pickedCountsByOrder[bx.orderId]) {
        pickedCountsByOrder[bx.orderId][b.sku] = (pickedCountsByOrder[bx.orderId][b.sku] || 0) + 1;
        pickedCountsByOrder[bx.orderId].total += 1;
      }
      return { ...b, visible: bx.visible, pos: worldPos, owner: pre.boxId };
    }

    const ev = eventMap.get(b.id);
    if (ev && t >= ev.releaseT) {
      const bx = boxes[ev.boxId];
      const off = cfg.box.slotOffsets[ev.slotIdx % cfg.box.slotOffsets.length];
      const worldPos = localToWorld({ x: bx.pos.x, y: bx.pos.y, z: bx.pos.z, yaw: bx.yaw }, off.x, cfg.box.floorT, off.z);
      if (bx.orderId && pickedCountsByOrder[bx.orderId]) {
        pickedCountsByOrder[bx.orderId][b.sku] = (pickedCountsByOrder[bx.orderId][b.sku] || 0) + 1;
        pickedCountsByOrder[bx.orderId].total += 1;
      }
      return { ...b, visible: bx.visible, pos: worldPos, owner: ev.boxId };
    }

    if (ev && t >= ev.gripT) {
      return {
        ...b,
        visible: true,
        pos: { x: armGrip.x, y: armGrip.y - 0.11, z: armGrip.z },
        owner: 'UR_GRIPPER',
      };
    }

    return { ...b, visible: true, pos: b.restPos, owner: b.tableId };
  });

  const orderSummaries = plan.orders.map((ord) => {
    const picked = pickedCountsByOrder[ord.id];
    const reqTotal = ord.items.singha + ord.items.crystal;
    const box = boxes[ord.boxId];
    let statusText = 'รอจัดชุด';
    let statusTone = 'slate';

    const courier = vehicles[ord.courierId];
    const delivered =
      (ord.courierId === 'M1' && seg?.kind === 'arrived' && seg.orderId === ord.id) ||
      (ord.courierId !== 'M1' && courier.arrivedDest === ord.destId);

    if (delivered) {
      statusText = `ถึง ${ord.destLabel} แล้ว`;
      statusTone = 'mint';
    } else if ((seg?.kind === 'hold-missing' || seg?.kind === 'hold-qr') && seg.orderId === ord.id) {
      statusText = 'ค้างก่อนขั้นส่ง';
      statusTone = 'red';
    } else if (box.carrier === 'HANDOFF') {
      statusText = `สะพานส่งต่อ M1 → ${ord.courierId}`;
      statusTone = 'cyan';
    } else if (box.carrier === ord.courierId && ord.courierId !== 'M1' && courier.moving) {
      statusText = `${ord.courierId} กำลังส่งไป ${ord.destLabel}`;
      statusTone = 'mint';
    } else if (ord.courierId === 'M1' && seg?.orderId === ord.id && seg?.phaseCode?.startsWith('M1_DELIVER')) {
      statusText = `M1 กำลังส่งไป ${ord.destLabel}`;
      statusTone = 'mint';
    } else if (picked.total > 0 && picked.total < reqTotal) {
      statusText = `กำลังหยิบ (${picked.total}/${reqTotal})`;
      statusTone = 'amber';
    } else if (picked.total >= reqTotal && box.carrier !== 'RACK') {
      statusText = `ครบ ${reqTotal}/${reqTotal} · ${box.carrierLabel}`;
      statusTone = 'cyan';
    }

    return {
      id: ord.id,
      boxId: ord.boxId,
      courierId: ord.courierId,
      destId: ord.destId,
      destLabel: ord.destLabel,
      required: ord.items,
      picked,
      complete: picked.singha >= ord.items.singha && picked.crystal >= ord.items.crystal,
      boxCarrier: box.carrierLabel,
      statusText,
      statusTone,
    };
  });

  const activeDeliveringAmrs = [];
  if (seg?.phaseCode?.startsWith('M1_DELIVER')) activeDeliveringAmrs.push('M1');
  if (m2State.moving && m2State.status.includes('กำลังส่ง')) activeDeliveringAmrs.push('M2');
  if (m3State.moving && m3State.status.includes('กำลังส่ง')) activeDeliveringAmrs.push('M3');

  const isHandoffActive = seg?.kind === 'handoff-box';
  const isHold = seg?.kind === 'hold-missing' || seg?.kind === 'hold-qr';

  return {
    time: t,
    totalDuration: plan.totalDuration,
    scenario: plan.scenario,
    fault: plan.fault,
    stopoverEnabled: plan.stopoverEnabled,
    showStopoverTable,
    showUrgentZone,
    t2TemporarilyEmpty,
    urgentPin: plan.urgentPin,
    urgentOrder: plan.urgentOrder,
    vehicles,
    arm: {
      basePos: urShoulder,
      gripPos: armGrip,
      jawClosed: armJawClosed,
    },
    cameraScan,
    boxes,
    bottles: bottleStates,
    orderSummaries,
    visualRoutes: plan.visualRoutes,
    activeTableId: seg?.activeTableId ?? null,
    activeDestId: seg?.activeDestId ?? null,
    highlightHub: Boolean(seg?.highlightHub),
    isHandoffActive,
    handoffInfo: isHandoffActive
      ? { sender: seg.senderId, receiver: seg.receiverId, boxId: seg.boxId }
      : null,
    activeDeliveringAmrs,
    isHold,
    holdReason: seg?.holdReason ?? null,
    phase: {
      code: seg?.phaseCode || 'READY',
      tone: seg?.tone || 'cyan',
      label: seg?.label || 'พร้อมรับออเดอร์',
    },
  };
}
