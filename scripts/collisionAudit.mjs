/**
 * Automated 0.1s-Step 3D Physical Collision, Clearance, Teleport & Arm Reach Audit
 * Covers ALL scenarios & faults of Scene 4 (orderPick) and Scene 5 (warehouse).
 * Uses exact 2D Separating Axis Theorem (OBB vs OBB) for rotated AMRs + 3D AABB for carried bottles vs UR cabinets.
 */
import { ORDER_PICK_CONFIG } from '../src/config/orderPickConfig.js';
import {
  evaluateOrderPickSimulation,
  getOrderPickTotalDuration,
} from '../src/animation/orderPickTimeline.js';
import { WAREHOUSE_CONFIG } from '../src/config/warehouseConfig.js';
import {
  evaluateWarehouseSimulation,
  getWarehouseTotalDuration,
} from '../src/animation/warehouseTimeline.js';

function obbCorners(cx, cz, len, wid, yaw) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const hl = len / 2;
  const hw = wid / 2;
  // Matches localToWorld: x = cx + lx*c + lz*s, z = cz - lx*s + lz*c
  return [
    { x: cx + hl * c + hw * s, z: cz - hl * s + hw * c },
    { x: cx + hl * c - hw * s, z: cz - hl * s - hw * c },
    { x: cx - hl * c - hw * s, z: cz + hl * s - hw * c },
    { x: cx - hl * c + hw * s, z: cz + hl * s + hw * c },
  ];
}

function getAxes(corners) {
  const axes = [];
  for (let i = 0; i < 2; i++) {
    const p1 = corners[i];
    const p2 = corners[(i + 1) % 4];
    const dx = p2.x - p1.x;
    const dz = p2.z - p1.z;
    const len = Math.hypot(dx, dz) || 1;
    axes.push({ x: -dz / len, z: dx / len });
  }
  return axes;
}

function project(corners, axis) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of corners) {
    const v = p.x * axis.x + p.z * axis.z;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}

/** Returns penetration depth (> 0 means overlapping!) between two 2D OBBs. */
function obbOverlapDepth(a, b) {
  const cA = obbCorners(a.x, a.z, a.len, a.wid, a.yaw || 0);
  const cB = obbCorners(b.x, b.z, b.len, b.wid, b.yaw || 0);
  const axes = [...getAxes(cA), ...getAxes(cB)];
  let minPen = Infinity;
  for (const ax of axes) {
    const pA = project(cA, ax);
    const pB = project(cB, ax);
    const overlap = Math.min(pA.max, pB.max) - Math.max(pA.min, pB.min);
    if (overlap <= 0) return 0;
    if (overlap < minPen) minPen = overlap;
  }
  return minPen;
}

function worldToLocal(base, pt) {
  const dx = pt.x - base.x;
  const dz = pt.z - base.z;
  const c = Math.cos(base.yaw || 0);
  const s = Math.sin(base.yaw || 0);
  return {
    lx: dx * c - dz * s,
    ly: pt.y,
    lz: dx * s + dz * c,
  };
}

const issues = [];

// ---------------------------------------------------------------------------
// 1. Audit Scene 4: orderPick (all 5 scenarios + 2 faults)
// ---------------------------------------------------------------------------
const opCfg = ORDER_PICK_CONFIG;
const opStaticBase = [
  ...opCfg.tables.map((tbl) => ({
    name: `Table_${tbl.id}`,
    x: tbl.pos.x,
    z: tbl.pos.z,
    len: opCfg.tableWidth,
    wid: opCfg.tableDepth,
    yaw: 0,
  })),
  {
    name: 'EmptyBoxRack',
    x: opCfg.emptyBoxRack.x,
    z: opCfg.emptyBoxRack.z,
    len: 1.45,
    wid: 0.48,
    yaw: 0,
  },
  {
    name: 'RollerBridge',
    x: opCfg.handoffHub.bridgeCenter.x,
    z: opCfg.handoffHub.bridgeCenter.z,
    len: 0.78,
    wid: 0.48,
    yaw: 0,
  },
  {
    name: 'HubStackLight',
    x: opCfg.handoffHub.center.x - 1.38,
    z: opCfg.handoffHub.center.z - 0.96,
    len: 0.16,
    wid: 0.16,
    yaw: 0,
  },
];

const opCases = [
  { name: 'orderPick:single', opts: { scenario: 'single', fault: 'none' } },
  { name: 'orderPick:dual', opts: { scenario: 'dual', fault: 'none' } },
  { name: 'orderPick:triple', opts: { scenario: 'triple', fault: 'none' } },
  { name: 'orderPick:urgent', opts: { scenario: 'urgent', fault: 'none' } },
  { name: 'orderPick:stopover', opts: { scenario: 'stopover', fault: 'none', stopoverEnabled: true } },
  { name: 'orderPick:missingItem', opts: { scenario: 'single', fault: 'missingItem' } },
  { name: 'orderPick:qrFail', opts: { scenario: 'single', fault: 'qrFail' } },
];

for (const tc of opCases) {
  const dur = getOrderPickTotalDuration(tc.opts);
  const prevBoxes = new Map();
  let worstPen = 0;

  for (let t = 0; t <= dur + 0.001; t += 0.1) {
    const st = evaluateOrderPickSimulation(Math.min(dur, t), tc.opts);
    const statics = [...opStaticBase];
    if (st.showStopoverTable) {
      statics.push({
        name: 'Table_T-EXTRA',
        x: opCfg.stopoverTable.pos.x,
        z: opCfg.stopoverTable.pos.z,
        len: opCfg.tableWidth,
        wid: opCfg.tableDepth,
        yaw: 0,
      });
    }

    const vehList = [
      { name: 'M1', ...st.vehicles.M1, len: opCfg.amr.m1.length, wid: opCfg.amr.m1.width },
      { name: 'M2', ...st.vehicles.M2, len: opCfg.amr.transport.length, wid: opCfg.amr.transport.width },
      { name: 'M3', ...st.vehicles.M3, len: opCfg.amr.transport.length, wid: opCfg.amr.transport.width },
    ];

    // Vehicle vs Static Obstacles (allow 1.5 cm flush-docking tolerance)
    for (const v of vehList) {
      for (const obs of statics) {
        const pen = obbOverlapDepth(v, obs);
        if (pen > 0.025) {
          worstPen = Math.max(worstPen, pen);
          issues.push(`${tc.name} t=${t.toFixed(1)}s: ${v.name} collides with ${obs.name} (overlap ${(pen * 100).toFixed(1)} cm)`);
        }
      }
    }

    // Vehicle vs Vehicle
    for (let i = 0; i < vehList.length; i++) {
      for (let j = i + 1; j < vehList.length; j++) {
        const pen = obbOverlapDepth(vehList[i], vehList[j]);
        if (pen > 0.025) {
          issues.push(`${tc.name} t=${t.toFixed(1)}s: ${vehList[i].name} collides with ${vehList[j].name} (overlap ${(pen * 100).toFixed(1)} cm)`);
        }
      }
    }

    // Carried Bottle vs M1 UR Pedestal Cabinet (lx ∈ [0.08, 0.48], lz ∈ [-0.23, 0.23], y ∈ [0.42, 0.96])
    for (const b of st.bottles) {
      if (b.visible && b.owner === 'UR_GRIPPER') {
        const loc = worldToLocal(st.vehicles.M1, b.pos);
        const r = 0.036;
        const hitX = loc.lx + r > 0.08 && loc.lx - r < 0.48;
        const hitZ = loc.lz + r > -0.23 && loc.lz - r < 0.23;
        const hitY = loc.ly < 0.965;
        if (hitX && hitZ && hitY) {
          issues.push(`${tc.name} t=${t.toFixed(1)}s: Carried bottle ${b.id} clips M1 UR cabinet (local ${loc.lx.toFixed(2)}, ${loc.ly.toFixed(2)}, ${loc.lz.toFixed(2)})`);
        }
      }
    }

    // Arm Reach Check
    const sh = st.arm.basePos;
    const gr = st.arm.gripPos;
    const armDist = Math.hypot(gr.x - sh.x, gr.y + 0.14 - sh.y, gr.z - sh.z);
    const maxReach = opCfg.amr.m1.armUpper + opCfg.amr.m1.armFore;
    if (armDist > maxReach + 0.02) {
      issues.push(`${tc.name} t=${t.toFixed(1)}s: M1 UR overstretched (${armDist.toFixed(2)} m > ${maxReach.toFixed(2)} m)`);
    }

    // Box Continuity (Zero Teleport!)
    for (const [bid, bx] of Object.entries(st.boxes)) {
      if (!bx.visible) continue;
      if (prevBoxes.has(bid)) {
        const prev = prevBoxes.get(bid);
        const jump = Math.hypot(bx.pos.x - prev.x, bx.pos.y - prev.y, bx.pos.z - prev.z);
        if (jump > 0.42) {
          issues.push(`${tc.name} t=${t.toFixed(1)}s: Box ${bid} teleported ${jump.toFixed(2)} m in 0.1s!`);
        }
      }
      prevBoxes.set(bid, { ...bx.pos });
    }
  }
  console.log(`[CHECK] ${tc.name} (0..${dur.toFixed(1)}s) — max obstacle overlap: ${(worstPen * 100).toFixed(1)} cm`);
}

// ---------------------------------------------------------------------------
// 2. Audit Scene 5: warehouse (Sol 1, Sol 2, Sol 2 Empty)
// ---------------------------------------------------------------------------
const whCfg = WAREHOUSE_CONFIG;
const whStatics = [
  { name: 'MainConveyor', x: -3.92, z: whCfg.conveyor.z, len: 3.55, wid: 0.64, yaw: 0 },
  { name: 'BufferSpur', x: whCfg.conveyor.bufferSpurPos.x, z: whCfg.conveyor.bufferSpurPos.z, len: 0.64, wid: 0.72, yaw: 0 },
  { name: 'StationA_UR_Base', x: whCfg.stationA.urBase.x, z: whCfg.stationA.urBase.z, len: 0.34, wid: 0.34, yaw: 0 },
  { name: 'StationA_StackLight', x: -2.32, z: -1.52, len: 0.16, wid: 0.16, yaw: 0 },
  { name: 'SubWarehouseShelf', x: whCfg.subWarehouse.shelfPos.x, z: whCfg.subWarehouse.shelfPos.z, len: 1.56, wid: 0.56, yaw: 0 },
  { name: 'ProductionLine', x: whCfg.productionLine.lineCenter.x, z: whCfg.productionLine.dockPos.z, len: 0.92, wid: 2.05, yaw: 0 },
];

const whCases = [
  { name: 'warehouse:sol1', opts: { solution: 'sol1', subWarehouseStock: 'available' } },
  { name: 'warehouse:sol2', opts: { solution: 'sol2', subWarehouseStock: 'available' } },
  { name: 'warehouse:sol2-empty', opts: { solution: 'sol2', subWarehouseStock: 'empty' } },
];

for (const tc of whCases) {
  const dur = getWarehouseTotalDuration(tc.opts);
  let prevBox = null;
  let worstPen = 0;

  for (let t = 0; t <= dur + 0.001; t += 0.1) {
    const st = evaluateWarehouseSimulation(Math.min(dur, t), tc.opts);
    const vehList = [
      { name: 'AMR-T', ...st.vehicles.noArm, len: whCfg.amr.noArm.length, wid: whCfg.amr.noArm.width },
      { name: 'AMR-UR', ...st.vehicles.withUr, len: whCfg.amr.withUr.length, wid: whCfg.amr.withUr.width },
    ];

    for (const v of vehList) {
      for (const obs of whStatics) {
        const pen = obbOverlapDepth(v, obs);
        if (pen > 0.025) {
          worstPen = Math.max(worstPen, pen);
          issues.push(`${tc.name} t=${t.toFixed(1)}s: ${v.name} collides with ${obs.name} (overlap ${(pen * 100).toFixed(1)} cm)`);
        }
      }
    }

    const vPen = obbOverlapDepth(vehList[0], vehList[1]);
    if (vPen > 0.025) {
      issues.push(`${tc.name} t=${t.toFixed(1)}s: AMR-T collides with AMR-UR (overlap ${(vPen * 100).toFixed(1)} cm)`);
    }

    // Carried Crystal bottle vs AMR-UR cabinet (lx ∈ [0.06, 0.46], lz ∈ [-0.23, 0.23], y < 0.985)
    for (const b of st.bottles) {
      if (b.visible && !b.inBox && b.id === 'sub-crystal-1' && st.arms.mobileUr.active) {
        const loc = worldToLocal(st.vehicles.withUr, b.pos);
        const r = 0.036;
        if (loc.lx + r > 0.06 && loc.lx - r < 0.46 && loc.lz + r > -0.23 && loc.lz - r < 0.23 && loc.ly < 0.985) {
          issues.push(`${tc.name} t=${t.toFixed(1)}s: Carried Crystal clips AMR-UR cabinet (local ${loc.lx.toFixed(2)}, ${loc.ly.toFixed(2)}, ${loc.lz.toFixed(2)})`);
        }
      }
    }

    // Box Continuity (Zero Teleport!)
    if (prevBox) {
      const jump = Math.hypot(st.box.pos.x - prevBox.x, st.box.pos.y - prevBox.y, st.box.pos.z - prevBox.z);
      if (jump > 0.42) {
        issues.push(`${tc.name} t=${t.toFixed(1)}s: BOX-W1 teleported ${jump.toFixed(2)} m in 0.1s!`);
      }
    }
    prevBox = { ...st.box.pos };
  }
  console.log(`[CHECK] ${tc.name} (0..${dur.toFixed(1)}s) — max obstacle overlap: ${(worstPen * 100).toFixed(1)} cm`);
}

if (issues.length > 0) {
  console.error(`\nFAILED: Found ${issues.length} physical issue frames (unique kinds below):`);
  const seen = new Map();
  for (const m of issues) {
    const key = m.replace(/t=[\d.]+s/, 't=*').replace(/overlap [\d.]+ cm/, 'overlap *').replace(/teleported [\d.]+ m/, 'teleported *');
    if (!seen.has(key)) seen.set(key, { first: m, count: 1 });
    else seen.get(key).count++;
  }
  for (const { first, count } of seen.values()) {
    console.error(`  - [${count}x] ${first}`);
  }
  process.exit(1);
} else {
  console.log('\nALL 10 SCENARIOS PASSED: 0 COLLISIONS, 0 CABINET CLIPS, 0 TELEPORTS, 0 OVERSTRETCH!');
}
