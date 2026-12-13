import * as THREE from 'three';
import {
  KITTING_OBJECTS,
  KITTING_PRESET,
  PART_GRIPPER_SPEC,
  TRAY_SLOTS_LOCAL,
} from '../config/kittingConfig.js';
import { createBasket } from './basket.js';
import { createBeveledBox } from './environment.js';
import { createTextTexture } from './materials.js';
import { createRobotArm } from './robotArm.js';

/**
 * Create a distinguishable Ring part (annular cylinder with opposed side flats & bevel)
 * so its silhouette is unmistakably different from the chamfered square Block even in grayscale.
 * Bottom rests at local y = 0; mesh center is at y = h / 2.
 */
function createRingPartMesh(size, colorHex) {
  const [w, h, d] = size; // [0.072, 0.032, 0.072]
  const outerR = Math.min(w, d) / 2; // 0.036
  const innerR = outerR * 0.48;
  const flatHalf = outerR * 0.90;

  // 2D shape: circle clipped on +Z/-Z (or +X/-X) opposed flats with center hole
  const shape = new THREE.Shape();
  const segs = 36;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const x = Math.cos(a) * outerR;
    const y = THREE.MathUtils.clamp(Math.sin(a) * outerR, -flatHalf, flatHalf);
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const bevel = 0.0025;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: h - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geom.rotateX(-Math.PI / 2);
  geom.translate(0, bevel, 0);

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.28,
    metalness: 0.25,
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const group = new THREE.Group();
  group.add(mesh);
  return group;
}

/**
 * Create a distinguishable Chamfered Square Block part with top recessed groove.
 * Bottom rests at local y = 0; mesh center is at y = h / 2.
 */
function createBlockPartMesh(size, colorHex, accentMat) {
  const [w, h, d] = size; // [0.072, 0.034, 0.072]
  const c = 0.011; // crisp 45-degree corner chamfer
  const hw = w / 2;
  const hd = d / 2;

  const shape = new THREE.Shape();
  shape.moveTo(-hw + c, -hd);
  shape.lineTo(hw - c, -hd);
  shape.lineTo(hw, -hd + c);
  shape.lineTo(hw, hd - c);
  shape.lineTo(hw - c, hd);
  shape.lineTo(-hw + c, hd);
  shape.lineTo(-hw, hd - c);
  shape.lineTo(-hw, -hd + c);
  shape.closePath();

  const bevel = 0.0025;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: h - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geom.rotateX(-Math.PI / 2);
  geom.translate(0, bevel, 0);

  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.34,
    metalness: 0.18,
  });

  const body = new THREE.Mesh(geom, mat);
  body.castShadow = true;
  body.receiveShadow = true;

  const group = new THREE.Group();
  group.add(body);

  // Small top square boss / alignment notch so block reads solid even in monochrome
  const boss = new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, 0.004, d * 0.44), accentMat);
  boss.position.y = h + 0.0015;
  group.add(boss);

  return group;
}

/**
 * Build the complete Station A Kitting + Overhead QC Camera + Carrier Tray + Parts scene module.
 * Reuses createBasket(), createRobotArm(), createBeveledBox(), and shared studio materials.
 */
export function buildKittingScene(materials) {
  const root = new THREE.Group();
  root.name = 'KittingQCScene';
  root.visible = false;

  // -------------------------------------------------------------------------
  // 1. Feed Table (-Z side of Station A) + Ring & Block Feed Nests
  // -------------------------------------------------------------------------
  const feedTableSpec = KITTING_OBJECTS['feed-table'];
  const [ftW, ftH, ftD] = feedTableSpec.size;
  const feedTable = new THREE.Group();
  feedTable.name = 'FeedTable';
  feedTable.position.set(...feedTableSpec.position);

  const deckH = 0.075;
  const topDeck = createBeveledBox(ftW, deckH, ftD, 0.035, materials.aluminum);
  topDeck.position.y = ftH - deckH;
  feedTable.add(topDeck);

  const topMat = new THREE.Mesh(
    new THREE.BoxGeometry(ftW - 0.10, 0.012, ftD - 0.10),
    materials.navyDark
  );
  topMat.position.y = ftH - 0.004;
  topMat.receiveShadow = true;
  feedTable.add(topMat);

  const legH = ftH - deckH;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lx = sx * (ftW / 2 - 0.08);
      const lz = sz * (ftD / 2 - 0.08);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, legH, 0.06), materials.aluminum);
      leg.position.set(lx, legH / 2, lz);
      leg.castShadow = true;
      leg.receiveShadow = true;
      feedTable.add(leg);

      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.03, 14), materials.rubber);
      foot.position.set(lx, 0.015, lz);
      feedTable.add(foot);
    }
  }
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(ftW - 0.18, 0.04, 0.04), materials.gunmetal);
  crossbar.position.y = 0.20;
  feedTable.add(crossbar);
  root.add(feedTable);

  // Build Part Nests (feed-ring & feed-block) with clean slot guides and labels
  function buildPartNest(spec, labelText, accentHex) {
    const nest = new THREE.Group();
    nest.position.set(...spec.position);

    const plate = createBeveledBox(0.24, 0.014, 0.44, 0.014, materials.gunmetal);
    plate.position.y = 0;
    nest.add(plate);

    const accentBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.20, 0.006, 0.016),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(accentHex), roughness: 0.35 })
    );
    accentBar.position.set(0, 0.015, 0.195);
    nest.add(accentBar);

    for (const off of spec.partOffsets) {
      const pocket = new THREE.Mesh(
        new THREE.BoxGeometry(0.095, 0.005, 0.095),
        materials.navyDark
      );
      pocket.position.set(off[0], 0.014, off[2]);
      nest.add(pocket);
    }

    const lblTex = createTextTexture({
      text: labelText,
      width: 256,
      height: 64,
      fg: '#e2e8f0',
      font: '700 32px Inter, Noto Sans Thai, sans-serif',
    });
    const lbl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.20, 0.05),
      new THREE.MeshBasicMaterial({ map: lblTex, transparent: true })
    );
    lbl.rotation.x = -Math.PI / 2;
    lbl.position.set(0, 0.017, -0.19);
    nest.add(lbl);

    root.add(nest);
  }

  buildPartNest(KITTING_OBJECTS['feed-ring'], 'RING · แหวน', KITTING_PRESET.parts.ring.color);
  buildPartNest(KITTING_OBJECTS['feed-block'], 'BLOCK · บล็อก', KITTING_PRESET.parts.block.color);

  // -------------------------------------------------------------------------
  // 2. Fixed UR Arm at Station A (ur-a) + Pedestal + Dedicated Part-Gripper
  // -------------------------------------------------------------------------
  const urASpec = KITTING_OBJECTS['ur-a'];
  const [pedW, pedH, pedD] = urASpec.pedestalSize;
  const pedA = new THREE.Group();
  pedA.name = 'Pedestal_UR_A';
  pedA.position.set(...urASpec.position);

  const pedBase = createBeveledBox(pedW + 0.08, 0.11, pedD + 0.08, 0.05, materials.navy);
  pedA.add(pedBase);

  const pedBody = createBeveledBox(pedW * 0.78, pedH - 0.17, pedD * 0.78, 0.04, materials.aluminum);
  pedBody.position.y = 0.11;
  pedA.add(pedBody);

  const pedCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.10, 24), materials.navy);
  pedCollar.position.y = pedH + 0.04;
  pedCollar.castShadow = true;
  pedA.add(pedCollar);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 10), materials.bolt);
    b.position.set(Math.cos(a) * 0.15, pedH + 0.095, Math.sin(a) * 0.15);
    pedA.add(b);
  }
  root.add(pedA);

  const urArmA = createRobotArm({
    name: 'UR_at_A',
    materials,
    gripperConfig: {
      isPartGripper: true,
      wristDrop: PART_GRIPPER_SPEC.wristDrop,
      jawOpenInnerZ: PART_GRIPPER_SPEC.jawOpenInnerZ,
      jawClosedInnerZ: PART_GRIPPER_SPEC.jawClosedInnerZ,
    },
  });
  root.add(urArmA.root);

  // -------------------------------------------------------------------------
  // 3. Carrier Tray (reuses createBasket + adds 3-pocket tray-insert & qc-frame)
  // -------------------------------------------------------------------------
  const trayCarrier = createBasket('K01', materials);
  trayCarrier.root.name = 'KittingTrayCarrier';

  const insertSpec = KITTING_OBJECTS['tray-insert'];
  const [insW, insH, insD] = insertSpec.size; // [0.46, 0.025, 0.30]
  const insertGroup = new THREE.Group();
  insertGroup.name = 'TrayInsert';
  insertGroup.position.set(...insertSpec.localPosition);

  const insertPlate = createBeveledBox(insW, insH, insD, 0.012, materials.gunmetal);
  insertPlate.position.y = -insH / 2;
  insertGroup.add(insertPlate);

  // 3 recessed pocket wells (S1, S2, S3) positioned at exact preset slot offsets relative to tray root!
  const slotIndicatorMats = {};
  for (const slotId of ['S1', 'S2', 'S3']) {
    const slotRootPos = TRAY_SLOTS_LOCAL[slotId];
    const lx = slotRootPos.x - insertSpec.localPosition[0];
    const ly = slotRootPos.y - insertSpec.localPosition[1]; // exact top of insert (+0.0125)
    const lz = slotRootPos.z - insertSpec.localPosition[2];

    const wellMat = new THREE.MeshStandardMaterial({
      color: 0x0f1a2a,
      roughness: 0.6,
      metalness: 0.2,
    });
    const well = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.004, 0.098), wellMat);
    well.position.set(lx, ly - 0.001, lz);
    insertGroup.add(well);

    // Subtle glowing perimeter frame per pocket (highlights pass/fail during/after QC)
    const borderMat = new THREE.MeshBasicMaterial({
      color: 0x64748b,
      transparent: true,
      opacity: 0.7,
    });
    slotIndicatorMats[slotId] = borderMat;
    const edgeThick = 0.007;
    const span = 0.104;
    for (const s of [-1, 1]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(span, 0.003, edgeThick), borderMat);
      hBar.position.set(lx, ly + 0.0015, lz + s * (span / 2));
      insertGroup.add(hBar);
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(edgeThick, 0.003, span), borderMat);
      vBar.position.set(lx + s * (span / 2), ly + 0.0015, lz);
      insertGroup.add(vBar);
    }

    // Crisp slot label ("S1", "S2", "S3") printed in front of each pocket
    const sTex = createTextTexture({
      text: slotId,
      width: 96,
      height: 48,
      fg: '#cbd5e1',
      font: '700 32px Inter, sans-serif',
    });
    const sLbl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.06, 0.03),
      new THREE.MeshBasicMaterial({ map: sTex, transparent: true })
    );
    sLbl.rotation.x = -Math.PI / 2;
    sLbl.position.set(lx, ly + 0.003, lz - 0.072);
    insertGroup.add(sLbl);
  }

  // QC Inspection Region Frame (parented to tray-insert; visible ONLY when inspecting parked tray!)
  const qcFrameGroup = new THREE.Group();
  qcFrameGroup.name = 'QCInspectionFrame';
  qcFrameGroup.visible = false;
  const qcFrameMat = new THREE.MeshBasicMaterial({
    color: 0x22a8f5,
    transparent: true,
    opacity: 0.9,
  });
  const qcW = insW + 0.03;
  const qcD = 0.145;
  const qcCenterZ = TRAY_SLOTS_LOCAL.S2.z - insertSpec.localPosition[2];
  const qcY = insH / 2 + 0.006;
  const cornerLen = 0.075;
  const barT = 0.010;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * (qcW / 2);
      const cz = qcCenterZ + sz * (qcD / 2);
      const bx = new THREE.Mesh(new THREE.BoxGeometry(cornerLen, 0.005, barT), qcFrameMat);
      bx.position.set(cx - sx * (cornerLen / 2), qcY, cz);
      qcFrameGroup.add(bx);
      const bz = new THREE.Mesh(new THREE.BoxGeometry(barT, 0.005, cornerLen * 0.72), qcFrameMat);
      bz.position.set(cx, qcY, cz - sz * (cornerLen * 0.36));
      qcFrameGroup.add(bz);
    }
  }
  // Scan sweep line inside QC frame
  const scanLineMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
  });
  const scanLine = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.006, qcD - 0.01), scanLineMat);
  scanLine.position.set(0, qcY + 0.004, qcCenterZ);
  qcFrameGroup.add(scanLine);

  insertGroup.add(qcFrameGroup);
  trayCarrier.root.add(insertGroup);

  // Container attached to trayCarrier root for parts that are seated in slots (local coordinates!)
  const trayPartsGroup = new THREE.Group();
  trayPartsGroup.name = 'TraySeatedParts';
  trayCarrier.root.add(trayPartsGroup);

  root.add(trayCarrier.root);

  // -------------------------------------------------------------------------
  // 4. Overhead Vision QC Camera + Stand (qc-camera)
  // -------------------------------------------------------------------------
  const camSpec = KITTING_OBJECTS['qc-camera'];
  const [camX, camY, camZ] = camSpec.position;
  const [baseX, baseY, baseZ] = camSpec.mountBase;
  const [tgtX, tgtY, tgtZ] = camSpec.target;

  const camRig = new THREE.Group();
  camRig.name = 'QCCameraRig';

  // Vertical aluminum stand post at mountBase
  const postH = camY + 0.08;
  const mountPlate = createBeveledBox(0.24, 0.05, 0.24, 0.025, materials.navy);
  mountPlate.position.set(baseX, baseY, baseZ);
  camRig.add(mountPlate);

  const standPost = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, postH, 18), materials.aluminum);
  standPost.position.set(baseX, postH / 2, baseZ);
  standPost.castShadow = true;
  camRig.add(standPost);

  // Horizontal boom arm from stand post top to camera position
  const boomDx = camX - baseX;
  const boomDz = camZ - baseZ;
  const boomLen = Math.hypot(boomDx, boomDz);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(boomLen + 0.06, 0.044, 0.044), materials.aluminumLight);
  boom.position.set((baseX + camX) / 2, camY + 0.06, (baseZ + camZ) / 2);
  boom.rotation.y = -Math.atan2(boomDz, boomDx);
  boom.castShadow = true;
  camRig.add(boom);

  // Camera housing + lens pointing directly at target
  const camHead = new THREE.Group();
  camHead.position.set(camX, camY, camZ);
  const camBody = createBeveledBox(0.14, 0.09, 0.14, 0.018, materials.navy);
  camBody.position.y = -0.02;
  camHead.add(camBody);

  const lensBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.055, 22), materials.gunmetal);
  lensBarrel.position.y = -0.048;
  camHead.add(lensBarrel);

  const lensGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 20), materials.sensorGlass);
  lensGlass.position.y = -0.075;
  camHead.add(lensGlass);

  // Vision ring-light LED around lens (changes color: idle cyan -> scanning pulse -> pass mint / fail red)
  const camRingMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.6,
    roughness: 0.2,
  });
  const camRing = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.010, 12, 24), camRingMat);
  camRing.rotation.x = Math.PI / 2;
  camRing.position.y = -0.065;
  camHead.add(camRing);
  camRig.add(camHead);

  // Subtle inspection light cone from lens down to tray (visible ONLY during inspection!)
  const coneH = Math.max(0.2, camY - 0.07 - tgtY);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.10,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const qcCone = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.28, coneH, 24, 1, true), coneMat);
  qcCone.position.set(tgtX, tgtY + coneH / 2, tgtZ);
  qcCone.visible = false;
  camRig.add(qcCone);

  root.add(camRig);

  // -------------------------------------------------------------------------
  // 5. Four Physical Parts (2 Rings + 2 Blocks) that switch cleanly between World & Tray-Local
  // -------------------------------------------------------------------------
  const worldPartsGroup = new THREE.Group();
  worldPartsGroup.name = 'WorldParts';
  root.add(worldPartsGroup);

  const partDefinitions = [
    { id: 'ring-0', type: 'ring', spec: KITTING_PRESET.parts.ring },
    { id: 'ring-1', type: 'ring', spec: KITTING_PRESET.parts.ring },
    { id: 'block-0', type: 'block', spec: KITTING_PRESET.parts.block },
    { id: 'block-1', type: 'block', spec: KITTING_PRESET.parts.block },
  ];

  const partMeshes = {};
  for (const def of partDefinitions) {
    const mesh =
      def.type === 'ring'
        ? createRingPartMesh(def.spec.size, def.spec.color)
        : createBlockPartMesh(def.spec.size, def.spec.color, materials.aluminumLight);
    mesh.name = `Part_${def.id}`;
    worldPartsGroup.add(mesh);
    partMeshes[def.id] = mesh;
  }

  /**
   * Apply evaluated kitting state to all meshes (deterministic for any scrubbed time `t`).
   */
  function applyKittingVisuals(kState) {
    // 1. Update tray carrier pose (uses exact basket root position + yaw)
    trayCarrier.setPosition(kState.trayPose);

    // 2. Update UR_at_A arm + part-gripper
    urArmA.setPose(
      kState.urA.basePos,
      kState.urA.gripPos,
      kState.urA.jawClosed,
      kState.urA.yaw
    );

    // 3. Update each of the 4 parts: parent to trayPartsGroup in local coords when seated on tray,
    //    or to worldPartsGroup when on feed nest or held by UR_at_A gripper!
    for (const partState of kState.parts) {
      const mesh = partMeshes[partState.id];
      if (!mesh) continue;
      if (partState.parent === 'tray') {
        if (mesh.parent !== trayPartsGroup) trayPartsGroup.add(mesh);
        mesh.position.set(partState.pos.x, partState.pos.y, partState.pos.z);
        mesh.rotation.set(0, partState.yaw || 0, 0);
      } else {
        if (mesh.parent !== worldPartsGroup) worldPartsGroup.add(mesh);
        mesh.position.set(partState.pos.x, partState.pos.y, partState.pos.z);
        mesh.rotation.set(0, partState.yaw || 0, 0);
      }
    }

    // 4. Update QC Inspection Region Frame & Overhead Camera Ring Light
    const qc = kState.qc;
    // Frame shows ONLY when inspecting the parked tray at A (or showing hold/pass highlight while parked at A)
    qcFrameGroup.visible = qc.showFrame;
    qcCone.visible = qc.isInspecting;

    if (qc.isInspecting) {
      qcFrameMat.color.setHex(0x38bdf8);
      camRingMat.color.setHex(0x38bdf8);
      camRingMat.emissive.setHex(0x38bdf8);
      camRingMat.emissiveIntensity = 1.15;
      scanLine.visible = true;
      scanLine.position.x = THREE.MathUtils.lerp(-qcW * 0.44, qcW * 0.44, qc.scanProgress);
    } else if (qc.status === 'PASS') {
      qcFrameMat.color.setHex(0x22d38a);
      camRingMat.color.setHex(0x22d38a);
      camRingMat.emissive.setHex(0x22d38a);
      camRingMat.emissiveIntensity = 1.0;
      scanLine.visible = false;
    } else if (qc.status === 'HOLD') {
      qcFrameMat.color.setHex(0xef4444);
      camRingMat.color.setHex(0xef4444);
      camRingMat.emissive.setHex(0xef4444);
      camRingMat.emissiveIntensity = 1.1;
      scanLine.visible = false;
    } else {
      camRingMat.color.setHex(0x38bdf8);
      camRingMat.emissive.setHex(0x38bdf8);
      camRingMat.emissiveIntensity = 0.35;
      scanLine.visible = false;
    }

    // Per-slot pocket border color (gives instant visual cue for S3 missing fault)
    for (const slotId of ['S1', 'S2', 'S3']) {
      const m = slotIndicatorMats[slotId];
      if (!m) continue;
      if (qc.status === 'PASS') {
        m.color.setHex(0x22d38a);
      } else if (qc.status === 'HOLD' && qc.missingSlots.includes(slotId)) {
        m.color.setHex(0xef4444);
      } else if (qc.isInspecting) {
        m.color.setHex(0x38bdf8);
      } else {
        m.color.setHex(0x64748b);
      }
    }
  }

  return {
    root,
    trayCarrier,
    urArmA,
    applyKittingVisuals,
  };
}
