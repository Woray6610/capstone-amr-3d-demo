import * as THREE from 'three';
import {
  ORDER_PICK_CATALOG,
  ORDER_PICK_CONFIG,
} from '../config/orderPickConfig.js';
import { createBeveledBox } from './environment.js';
import { createTextTexture } from './materials.js';
import { createSafetyZoneBorder, createStackLight } from './industrialDetails.js';

function createLabelPlane({
  text,
  subtext = '',
  width = 1.4,
  height = 0.28,
  bg = '#0f1c2e',
  fg = '#f8fafc',
  subFg = '#94a3b8',
  border = '#38bdf8',
  fontSize = 40,
}) {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = Math.max(96, Math.round((720 * height) / width));
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fg;
  ctx.font = `700 ${fontSize}px "Noto Sans Thai", Inter, sans-serif`;
  if (subtext) {
    ctx.fillText(text, canvas.width / 2, canvas.height * 0.37);
    ctx.fillStyle = subFg;
    ctx.font = `600 ${Math.round(fontSize * 0.62)}px "Noto Sans Thai", Inter, sans-serif`;
    ctx.fillText(subtext, canvas.width / 2, canvas.height * 0.74);
  } else {
    ctx.fillText(text, canvas.width / 2, canvas.height * 0.52);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
  );
}

function createQrPlaqueMesh(tableId, skuName, accentHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 320, 176);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 310, 166);

  const qx = 18;
  const qy = 20;
  const cell = 14;
  ctx.fillStyle = '#0f172a';
  const drawFinder = (cx, cy) => {
    ctx.fillRect(qx + cx * cell, qy + cy * cell, cell * 3, cell * 3);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(qx + (cx + 0.55) * cell, qy + (cy + 0.55) * cell, cell * 1.9, cell * 1.9);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(qx + (cx + 1) * cell, qy + (cy + 1) * cell, cell, cell);
  };
  drawFinder(0, 0);
  drawFinder(6, 0);
  drawFinder(0, 6);

  let seed = tableId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 13);
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const inFinder = (r < 3 && c < 3) || (r < 3 && c >= 6) || (r >= 6 && c < 3);
      if (inFinder) continue;
      seed = (seed * 31 + r * 7 + c * 11) % 97;
      if (seed % 2 === 0) ctx.fillRect(qx + c * cell, qy + r * cell, cell - 1, cell - 1);
    }
  }

  ctx.fillStyle = '#0f172a';
  ctx.font = '800 42px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(tableId, 162, 66);
  ctx.fillStyle = '#334155';
  ctx.font = '700 26px "Noto Sans Thai", Inter, sans-serif';
  ctx.fillText(skuName, 162, 108);
  ctx.fillStyle = '#0284c7';
  ctx.font = '700 18px monospace';
  ctx.fillText('QR REF', 162, 144);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const group = new THREE.Group();
  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.16, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
  );
  group.add(backing);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.15), new THREE.MeshBasicMaterial({ map: tex }));
  face.rotation.y = Math.PI / 2;
  face.position.x = 0.010;
  group.add(face);
  return group;
}

function createCatalogObjectMesh(sku) {
  const spec = ORDER_PICK_CATALOG[sku] || ORDER_PICK_CATALOG.obj3;
  const g = new THREE.Group();

  if (spec.shape === 'bottle') {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: spec.bodyColor,
      roughness: 0.18,
      metalness: 0.08,
      transparent: true,
      opacity: 0.88,
    });
    const labelMat = new THREE.MeshStandardMaterial({
      color: spec.labelColor,
      emissive: spec.labelColor,
      emissiveIntensity: 0.16,
      roughness: 0.34,
    });
    const accentMat = new THREE.MeshStandardMaterial({ color: spec.accentColor, roughness: 0.35 });
    const capMat = new THREE.MeshStandardMaterial({ color: spec.capColor, roughness: 0.28 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.034, 0.145, 18), bodyMat);
    body.position.y = 0.0725;
    body.castShadow = true;
    g.add(body);

    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0355, 0.0355, 0.068, 18), labelMat);
    label.position.y = 0.078;
    g.add(label);

    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.0362, 0.0362, 0.014, 18), accentMat);
    stripe.position.y = 0.095;
    g.add(stripe);

    const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.033, 0.042, 16), bodyMat);
    shoulder.position.y = 0.166;
    g.add(shoulder);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.028, 14), bodyMat);
    neck.position.y = 0.198;
    g.add(neck);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.018, 14), capMat);
    cap.position.y = 0.218;
    cap.castShadow = true;
    g.add(cap);
  } else {
    const packMat = new THREE.MeshStandardMaterial({ color: spec.bodyColor, roughness: 0.34, metalness: 0.14 });
    const bandMat = new THREE.MeshStandardMaterial({ color: spec.accentColor, roughness: 0.35 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.11, 0.082), packMat);
    box.position.y = 0.055;
    box.castShadow = true;
    g.add(box);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.024, 0.085), bandMat);
    band.position.y = 0.075;
    g.add(band);
  }

  return g;
}

function createOrderBoxMesh(boxId, colorHex, materials) {
  const g = new THREE.Group();
  const B = ORDER_PICK_CONFIG.box;
  const wallT = 0.014;

  const boxMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.38, metalness: 0.12 });
  const floor = createBeveledBox(B.length, B.floorT, B.width, 0.012, boxMat);
  g.add(floor);

  const liner = new THREE.Mesh(
    new THREE.BoxGeometry(B.length - wallT * 2 - 0.006, 0.004, B.width - wallT * 2 - 0.006),
    materials.navyDark
  );
  liner.position.y = B.floorT;
  g.add(liner);

  for (const sz of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(B.length, B.height, wallT), boxMat);
    w.position.set(0, B.height / 2, sz * (B.width / 2 - wallT / 2));
    w.castShadow = true;
    g.add(w);
  }
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(wallT, B.height, B.width - wallT * 2), boxMat);
    w.position.set(sx * (B.length / 2 - wallT / 2), B.height / 2, 0);
    w.castShadow = true;
    g.add(w);
  }

  const tex = createTextTexture({
    text: boxId,
    width: 220,
    height: 84,
    bg: '#0f172a',
    fg: '#f8fafc',
    font: '800 44px Inter, sans-serif',
  });
  const tagMat = new THREE.MeshBasicMaterial({ map: tex });
  for (const sz of [-1, 1]) {
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.068), tagMat);
    tag.position.set(0, B.height * 0.54, sz * (B.width / 2 + 0.004));
    if (sz < 0) tag.rotation.y = Math.PI;
    g.add(tag);
  }
  return g;
}

/**
 * Upgraded AMR with crisp top-view ID badge (legible from Overview!) and proper M1 front-UR layout.
 */
function createFleetAMR({ id, isLarge, accentHex, materials }) {
  const root = new THREE.Group();
  const dims = isLarge ? ORDER_PICK_CONFIG.amr.m1 : ORDER_PICK_CONFIG.amr.transport;
  const L = dims.length;
  const W = dims.width;
  const deckY = dims.deckY;

  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });

  const lower = createBeveledBox(L * 0.94, 0.14, W * 0.94, 0.06, materials.navy);
  lower.position.y = 0.055;
  root.add(lower);

  const led = createBeveledBox(L * 0.98, 0.044, W * 0.98, 0.04, accentMat);
  led.position.y = 0.195;
  root.add(led);

  const upperMat = isLarge
    ? new THREE.MeshStandardMaterial({ color: 0xdce6f2, roughness: 0.28, metalness: 0.16 })
    : new THREE.MeshStandardMaterial({ color: 0x4b5763, roughness: 0.36, metalness: 0.26 });
  const upper = createBeveledBox(L, deckY - 0.235, W, 0.06, upperMat);
  upper.position.y = 0.235;
  root.add(upper);

  const cargoX = isLarge ? dims.cargoOffsetX : 0;
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(ORDER_PICK_CONFIG.box.length + 0.06, 0.008, ORDER_PICK_CONFIG.box.width + 0.06),
    materials.navyDark
  );
  pad.position.set(cargoX, deckY + 0.002, 0);
  root.add(pad);

  // Front-mounted UR pedestal cabinet on M1 (+0.28 facing tables!)
  if (isLarge) {
    const cabH = dims.shoulderY - deckY - 0.10;
    const cab = createBeveledBox(0.40, cabH, 0.46, 0.03, materials.gunmetal);
    cab.position.set(dims.urOffsetX, deckY, 0);
    root.add(cab);
  }

  // Front nose optical recess (+X)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.24), materials.sensorGlass);
  nose.position.set(L / 2 - 0.01, 0.12, 0);
  root.add(nose);

  const wheels = [];
  for (const sx of [-0.34, 0.34]) {
    for (const sz of [-1, 1]) {
      const wg = new THREE.Group();
      wg.position.set(sx, 0.075, sz * (W / 2 - 0.03));
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 18), materials.rubber);
      tire.rotation.x = Math.PI / 2;
      wg.add(tire);
      root.add(wg);
      wheels.push(wg);
    }
  }

  // Side ID badges + HIGH-CONTRAST TOP ID BADGE (clearly legible from Overview camera!)
  const idTex = createTextTexture({
    text: isLarge ? 'M1 · UR' : id,
    width: 280,
    height: 112,
    bg: '#0f172a',
    fg: '#f8fafc',
    font: '800 62px Inter, sans-serif',
  });
  const idMat = new THREE.MeshBasicMaterial({ map: idTex });
  for (const sz of [-1, 1]) {
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.14), idMat);
    badge.position.set(0, 0.29, sz * (W / 2 + 0.006));
    if (sz < 0) badge.rotation.y = Math.PI;
    root.add(badge);
  }
  const topBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.40, 0.16), idMat);
  topBadge.rotation.x = -Math.PI / 2;
  topBadge.position.set(isLarge ? 0.44 : 0.32, deckY + 0.010, 0);
  root.add(topBadge);

  // Active / Hold Floor Ring
  const ringMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(L * 0.56, L * 0.66, 36), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.016;
  root.add(ring);

  function update(vState, isActive, isHold, timeSec) {
    root.position.set(vState.x, 0, vState.z);
    root.rotation.y = vState.yaw || 0;
    const rot = -(vState.dist || 0) / 0.075;
    for (const w of wheels) w.rotation.z = rot;

    if (isHold && isLarge) {
      ringMat.color.setHex(0xef4444);
      ringMat.opacity = 0.65 + 0.30 * Math.sin(timeSec * 8);
      accentMat.color.setHex(0xef4444);
      accentMat.emissive.setHex(0xdc2626);
      accentMat.emissiveIntensity = 0.95;
    } else if (isActive) {
      ringMat.color.setHex(accentHex);
      ringMat.opacity = 0.45 + 0.35 * Math.sin(timeSec * 6);
      accentMat.color.setHex(accentHex);
      accentMat.emissive.setHex(accentHex);
      accentMat.emissiveIntensity = 0.85;
    } else {
      ringMat.opacity = 0.0;
      accentMat.color.setHex(accentHex);
      accentMat.emissive.setHex(accentHex);
      accentMat.emissiveIntensity = 0.28;
    }
  }

  return { root, update };
}

/**
 * Realistic UR5e/UR10e-proportioned mobile arm (upper 0.56 m + fore 0.50 m = 1.06 m) + Wrist Camera.
 */
function createMobileURWithCamera(materials) {
  const root = new THREE.Group();
  const upperLen = ORDER_PICK_CONFIG.amr.m1.armUpper;
  const foreLen = ORDER_PICK_CONFIG.amr.m1.armFore;
  const wristDrop = 0.16;

  const jointMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.55 });
  const linkMat = new THREE.MeshStandardMaterial({ color: 0xdce6f2, roughness: 0.25, metalness: 0.65 });
  const capMat = materials.urBlueCap;

  const makeJoint = (r, w) => {
    const g = new THREE.Group();
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 22), jointMat);
    drum.rotation.z = Math.PI / 2;
    drum.castShadow = true;
    g.add(drum);
    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.86, r * 0.94, w * 0.18, 20), capMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = sx * (w * 0.52);
      g.add(cap);
    }
    return g;
  };

  const makeLink = (r) => {
    const g = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.03, 1.0, 18), linkMat);
    tube.position.y = 0.5;
    tube.castShadow = true;
    g.add(tube);
    return g;
  };

  const baseStem = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.082, 0.14, 20), linkMat);
  root.add(baseStem);

  const jShoulder = makeJoint(0.072, 0.14);
  const jElbow = makeJoint(0.060, 0.12);
  const jWrist = makeJoint(0.048, 0.10);
  const lUpper = makeLink(0.040);
  const lFore = makeLink(0.032);
  root.add(jShoulder, jElbow, jWrist, lUpper, lFore);

  const toolGroup = new THREE.Group();
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.075, 16), jointMat);
  neck.position.y = 0.12;
  toolGroup.add(neck);

  const camHousing = createBeveledBox(0.09, 0.04, 0.044, 0.008, materials.navyDark);
  camHousing.position.set(0.055, 0.095, 0);
  toolGroup.add(camHousing);
  const camLedMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.7,
  });
  const camLens = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.032), camLedMat);
  camLens.position.set(0.102, 0.095, 0);
  toolGroup.add(camLens);

  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.026, 0.13), materials.gunmetal);
  rail.position.y = 0.068;
  toolGroup.add(rail);

  const jaws = [-1, 1].map((side) => {
    const j = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.074, 0.014), materials.amberPad);
    j.position.set(0, 0.024, side * 0.042);
    toolGroup.add(j);
    return { j, side };
  });
  root.add(toolGroup);

  const scanBeamMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });
  const scanBeam = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.0, 4, 1, true), scanBeamMat);
  scanBeam.visible = false;
  root.add(scanBeam);

  const scanLineMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const scanLine = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 1.0, 10), scanLineMat);
  scanLine.visible = false;
  root.add(scanLine);

  const vBase = new THREE.Vector3();
  const vGrip = new THREE.Vector3();
  const vWrist = new THREE.Vector3();
  const vDelta = new THREE.Vector3();
  const vAxis = new THREE.Vector3();
  const vBend = new THREE.Vector3();
  const vElbow = new THREE.Vector3();
  const vUp = new THREE.Vector3(0, 1, 0);
  const vRight = new THREE.Vector3();
  const vFwd = new THREE.Vector3();
  const vDir = new THREE.Vector3();
  const mBasis = new THREE.Matrix4();
  const qTemp = new THREE.Quaternion();
  const unitX = new THREE.Vector3(1, 0, 0);
  const unitY = new THREE.Vector3(0, 1, 0);

  function orientLink(obj, a, b, hinge) {
    vDir.subVectors(b, a);
    const len = Math.max(0.001, vDir.length());
    vDir.divideScalar(len);
    vFwd.crossVectors(hinge, vDir).normalize();
    mBasis.makeBasis(hinge, vDir, vFwd);
    obj.position.copy(a);
    obj.quaternion.setFromRotationMatrix(mBasis);
    obj.scale.set(1, len, 1);
  }

  function update(armState, scanState) {
    vBase.set(armState.basePos.x, armState.basePos.y, armState.basePos.z);
    vGrip.set(armState.gripPos.x, armState.gripPos.y, armState.gripPos.z);
    vWrist.set(armState.gripPos.x, armState.gripPos.y + wristDrop, armState.gripPos.z);

    vDelta.subVectors(vWrist, vBase);
    const rawD = vDelta.length();
    const dist = THREE.MathUtils.clamp(rawD, 0.12, upperLen + foreLen - 0.015);
    vAxis.copy(vDelta).divideScalar(rawD || 1);
    vBend.copy(vUp).addScaledVector(vAxis, -vAxis.y);
    if (vBend.lengthSq() < 1e-6) vBend.set(0, 0, 1);
    else vBend.normalize();

    const reach = (upperLen * upperLen - foreLen * foreLen + dist * dist) / (2 * dist);
    const h = Math.sqrt(Math.max(0, upperLen * upperLen - reach * reach));
    vElbow.copy(vBase).addScaledVector(vAxis, reach).addScaledVector(vBend, h);

    const yaw = Math.atan2(vWrist.x - vBase.x, vWrist.z - vBase.z);
    vRight.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

    baseStem.position.set(vBase.x, vBase.y - 0.07, vBase.z);
    qTemp.setFromUnitVectors(unitX, vRight);
    jShoulder.position.copy(vBase);
    jShoulder.quaternion.copy(qTemp);
    jElbow.position.copy(vElbow);
    jElbow.quaternion.copy(qTemp);
    jWrist.position.copy(vWrist);
    jWrist.quaternion.copy(qTemp);

    orientLink(lUpper, vBase, vElbow, vRight);
    orientLink(lFore, vElbow, vWrist, vRight);

    toolGroup.position.copy(vGrip);
    if (scanState?.active && scanState.targetPos) {
      const lookYaw = Math.atan2(-(scanState.targetPos.z - vGrip.z), scanState.targetPos.x - vGrip.x);
      toolGroup.rotation.set(0, lookYaw, 0);
    } else {
      toolGroup.rotation.set(0, yaw, 0);
    }

    const jZ = THREE.MathUtils.lerp(0.056, 0.032, THREE.MathUtils.clamp(armState.jawClosed, 0, 1));
    for (const { j, side } of jaws) j.position.z = side * jZ;

    if (scanState?.active && scanState.targetPos) {
      const start = new THREE.Vector3(vGrip.x, vGrip.y + 0.095, vGrip.z);
      const end = new THREE.Vector3(scanState.targetPos.x, scanState.targetPos.y, scanState.targetPos.z);
      const diff = new THREE.Vector3().subVectors(end, start);
      const len = Math.max(0.05, diff.length());
      const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
      const dir = diff.clone().divideScalar(len);

      const beamHex = scanState.ok ? 0x22d3ee : 0xef4444;
      scanBeamMat.color.setHex(beamHex);
      scanLineMat.color.setHex(beamHex);
      camLedMat.color.setHex(beamHex);
      camLedMat.emissive.setHex(beamHex);

      scanLine.visible = true;
      scanLine.position.copy(mid);
      scanLine.quaternion.setFromUnitVectors(unitY, dir);
      scanLine.scale.set(1, len, 1);

      scanBeam.visible = true;
      scanBeam.position.copy(mid);
      scanBeam.quaternion.setFromUnitVectors(unitY, dir.clone().negate());
      scanBeam.scale.set(1, len, 1);
    } else {
      scanLine.visible = false;
      scanBeam.visible = false;
      camLedMat.color.setHex(0x38bdf8);
      camLedMat.emissive.setHex(0x0284c7);
    }
  }

  return { root, update };
}

export function buildOrderPickScene(materials) {
  const root = new THREE.Group();
  root.name = 'OrderPick_SceneRoot';
  root.visible = false;

  const cfg = ORDER_PICK_CONFIG;

  // 1. Studio Floor Plinth
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 160),
    materials.backdrop
  );
  backdrop.rotation.x = -Math.PI / 2;
  backdrop.position.y = -0.32;
  backdrop.receiveShadow = true;
  root.add(backdrop);

  const plinth = createBeveledBox(14.4, 0.30, 8.2, 0.16, materials.navy);
  plinth.position.set(0.0, -0.30, -0.1);
  root.add(plinth);

  const floorDeck = createBeveledBox(14.1, 0.04, 7.9, 0.12, materials.floor);
  floorDeck.position.set(0.0, -0.038, -0.1);
  floorDeck.castShadow = false;
  root.add(floorDeck);

  for (let x = -6; x <= 6; x += 1) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.003, 7.5), materials.floorGrid);
    l.position.set(x, 0.002, -0.1);
    root.add(l);
  }
  for (let z = -3; z <= 3; z += 1) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(13.7, 0.003, 0.012), materials.floorGrid);
    l.position.set(0.0, 0.002, z);
    root.add(l);
  }

  // 2. Left Zone: "โซนหยิบสินค้า (T1–T5)" (renamed so it NEVER collides with "จุดส่ง A"!)
  const pickZone = new THREE.Mesh(
    new THREE.BoxGeometry(3.15, 0.006, 6.2),
    new THREE.MeshStandardMaterial({ color: 0x10282a, roughness: 0.55 })
  );
  pickZone.position.set(-4.80, 0.004, 0.0);
  root.add(pickZone);

  // Elevated upright sign above picking zone (cleared high above T1 bottles & UR arm in Close-up!)
  const pickZoneSign = createLabelPlane({
    text: 'โซนหยิบสินค้า (T1–T5)',
    subtext: 'ระยะโต๊ะ/จอด: รอวัดใน Lab',
    width: 2.35,
    height: 0.44,
    bg: '#0b2226',
    fg: '#5eead4',
    subFg: '#99f6e4',
    border: '#14b8a6',
    fontSize: 40,
  });
  pickZoneSign.position.set(-5.30, 1.78, -2.95);
  pickZoneSign.rotation.y = Math.PI / 8;
  root.add(pickZoneSign);

  // Empty Box Dispenser Rack (origin for BOX-2 / BOX-3 in multi-order scenarios, deck-height 0.42 m)
  const rackPos = cfg.emptyBoxRack;
  const boxRack = createBeveledBox(1.45, 0.40, 0.48, 0.02, materials.gunmetal);
  boxRack.position.set(rackPos.x, 0, rackPos.z);
  root.add(boxRack);
  // Roller lip at y = 0.42 m flush to M1 rear cargo deck when docked!
  for (let i = 0; i < 4; i++) {
    const r = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 1.34, 12),
      materials.aluminumLight
    );
    r.rotation.z = Math.PI / 2;
    r.position.set(rackPos.x, 0.408, rackPos.z - 0.16 + i * 0.11);
    root.add(r);
  }
  const rackSign = createLabelPlane({
    text: 'จุดจ่ายกล่องเปล่า',
    width: 1.25,
    height: 0.22,
    bg: '#0f172a',
    fg: '#fde68a',
    border: '#f59e0b',
    fontSize: 40,
  });
  rackSign.position.set(rackPos.x, 0.78, rackPos.z - 0.26);
  root.add(rackSign);

  // 3. Center Zone: Handoff Hub + Powered Roller Transfer Bridge!
  const hubC = cfg.handoffHub.center;
  const hubPad = new THREE.Mesh(
    new THREE.BoxGeometry(3.15, 0.008, 2.05),
    new THREE.MeshStandardMaterial({ color: 0x17253d, roughness: 0.48 })
  );
  hubPad.position.set(hubC.x, 0.005, hubC.z);
  root.add(hubPad);

  const hubBorderMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 });
  const hubRing = new THREE.Mesh(new THREE.RingGeometry(1.46, 1.56, 4), hubBorderMat);
  hubRing.rotation.x = -Math.PI / 2;
  hubRing.rotation.z = Math.PI / 4;
  hubRing.position.set(hubC.x, 0.012, hubC.z);
  root.add(hubRing);

  // Powered Roller Transfer Bridge physically bridging M1 rear cargo (-0.96) <-> M2/M3 deck (+0.58)
  const bridgeGroup = new THREE.Group();
  const bridgeLen = 0.78;
  const bridgeW = 0.48;
  const bridgeY = cfg.amr.m1.deckY;
  for (const sx of [-0.32, 0.32]) {
    for (const sz of [-0.20, 0.20]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, bridgeY - 0.06, 0.04), materials.gunmetal);
      leg.position.set(hubC.x + sx, (bridgeY - 0.06) / 2, hubC.z + sz);
      bridgeGroup.add(leg);
    }
  }
  for (const sz of [-bridgeW / 2, bridgeW / 2]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(bridgeLen, 0.065, 0.035), materials.aluminum);
    rail.position.set(hubC.x, bridgeY - 0.025, hubC.z + sz);
    bridgeGroup.add(rail);
  }
  const bridgeRollers = [];
  for (let rx = -0.32; rx <= 0.32; rx += 0.105) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, bridgeW - 0.04, 12), materials.aluminumLight);
    r.rotation.x = Math.PI / 2;
    r.position.set(hubC.x + rx, bridgeY - 0.020, hubC.z);
    bridgeGroup.add(r);
    bridgeRollers.push(r);
  }
  const bridgeGlowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.0 });
  const bridgeGlow = new THREE.Mesh(new THREE.BoxGeometry(bridgeLen, 0.012, bridgeW + 0.08), bridgeGlowMat);
  bridgeGlow.position.set(hubC.x, bridgeY + 0.005, hubC.z);
  bridgeGroup.add(bridgeGlow);
  root.add(bridgeGroup);

  // Elevated upright sign behind Hub + Safety Zone Floor Border + Live Industrial Stack Light!
  const hubSafetyBorder = createSafetyZoneBorder(3.22, 2.12, '#38bdf8', '#0f172a', 0.05);
  hubSafetyBorder.position.set(hubC.x, 0, hubC.z);
  root.add(hubSafetyBorder);

  const hubStackLight = createStackLight(materials);
  hubStackLight.group.position.set(hubC.x - 1.38, 0, hubC.z - 0.96); // Safely outside M1/M2/M3 & North Bypass!
  root.add(hubStackLight.group);

  const hubSign = createLabelPlane({
    text: 'จุดรวมของ · สะพานส่งต่อกล่อง (M1 → M2/M3)',
    subtext: 'รอยืนยันวิธีส่งต่อใน Lab',
    width: 2.55,
    height: 0.44,
    bg: '#101d32',
    fg: '#7dd3fc',
    subFg: '#fda4af',
    border: '#38bdf8',
    fontSize: 32,
  });
  hubSign.position.set(hubC.x, 1.34, hubC.z - 1.18);
  root.add(hubSign);

  // 4. Right Zone: Destinations A, B, C (clarifies User Pickup vs Factory Conveyor!)
  const destHighlights = {};
  for (const dest of Object.values(cfg.destinations)) {
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 0.009, 1.32),
      new THREE.MeshStandardMaterial({ color: 0x132234, roughness: 0.5 })
    );
    pad.position.set(dest.dockPos.x + 0.22, 0.006, dest.pos.z);
    root.add(pad);

    const hlMat = new THREE.MeshBasicMaterial({
      color: dest.hex,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
    });
    const hlRing = new THREE.Mesh(new THREE.RingGeometry(0.64, 0.75, 32), hlMat);
    hlRing.rotation.x = -Math.PI / 2;
    hlRing.position.set(dest.dockPos.x, 0.013, dest.pos.z);
    root.add(hlRing);
    destHighlights[dest.id] = hlMat;

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.92, 14), materials.aluminum);
    post.position.set(dest.pos.x + 0.45, 0.46, dest.pos.z);
    root.add(post);

    const sign = createLabelPlane({
      text: dest.label,
      subtext: 'จุดส่งมอบ (ผู้รับหยิบเอง)',
      width: 1.48,
      height: 0.42,
      bg: '#0f172a',
      fg: '#ffffff',
      subFg: '#cbd5e1',
      border: dest.color,
      fontSize: 48,
    });
    sign.position.set(dest.pos.x + 0.45, 1.12, dest.pos.z);
    sign.rotation.y = -Math.PI / 6;
    root.add(sign);
  }

  // 5. Contextual Urgent Drop Zone Group (VISIBLE ONLY IN SCENARIO 4!)
  const urgentZoneGroup = new THREE.Group();
  const uz = cfg.urgentZone;
  const uzW = uz.maxX - uz.minX;
  const uzD = uz.maxZ - uz.minZ;
  const uzCx = (uz.minX + uz.maxX) / 2;
  const uzCz = (uz.minZ + uz.maxZ) / 2;

  const urgentZoneMat = new THREE.MeshStandardMaterial({
    color: 0x3b0764,
    emissive: 0xa21caf,
    emissiveIntensity: 0.26,
    transparent: true,
    opacity: 0.58,
    roughness: 0.5,
  });
  const urgentZoneMesh = new THREE.Mesh(new THREE.BoxGeometry(uzW, 0.012, uzD), urgentZoneMat);
  urgentZoneMesh.position.set(uzCx, 0.007, uzCz);
  urgentZoneMesh.name = 'UrgentDropZoneSurface';
  urgentZoneGroup.add(urgentZoneMesh);

  const uzBorderMat = new THREE.MeshBasicMaterial({ color: 0xe879f9, transparent: true, opacity: 0.92 });
  for (const sz of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(uzW, 0.018, 0.036), uzBorderMat);
    bar.position.set(uzCx, 0.013, uzCz + sz * (uzD / 2));
    urgentZoneGroup.add(bar);
  }
  for (const sx of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.018, uzD), uzBorderMat);
    bar.position.set(uzCx + sx * (uzW / 2), 0.013, uzCz);
    urgentZoneGroup.add(bar);
  }

  // Elevated plaque above northern edge of Urgent Zone so Bottom HUD NEVER covers it!
  const urgentZoneSign = createLabelPlane({
    text: 'พื้นที่คลิกจุดรับด่วน (นอก A/B/C)',
    width: 2.25,
    height: 0.30,
    bg: '#2e1065',
    fg: '#f5d0fe',
    border: '#e879f9',
    fontSize: 38,
  });
  urgentZoneSign.position.set(uzCx, 0.56, uz.minZ - 0.08);
  urgentZoneGroup.add(urgentZoneSign);

  const urgentPinGroup = new THREE.Group();
  const pinMat = new THREE.MeshStandardMaterial({
    color: 0xe879f9,
    emissive: 0xd946ef,
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });
  const pinRing = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.42, 32),
    new THREE.MeshBasicMaterial({ color: 0xf0abfc, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
  );
  pinRing.rotation.x = -Math.PI / 2;
  pinRing.position.y = 0.022;
  urgentPinGroup.add(pinRing);

  const pinCone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 18), pinMat);
  pinCone.rotation.x = Math.PI;
  pinCone.position.y = 0.32;
  urgentPinGroup.add(pinCone);

  const pinHead = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 20), pinMat);
  pinHead.position.y = 0.56;
  urgentPinGroup.add(pinHead);

  const pinLabel = createLabelPlane({
    text: 'จุดส่งด่วน',
    width: 0.88,
    height: 0.22,
    bg: '#3b0764',
    fg: '#fdf4ff',
    border: '#e879f9',
    fontSize: 48,
  });
  pinLabel.position.y = 0.90;
  urgentPinGroup.add(pinLabel);
  urgentZoneGroup.add(urgentPinGroup);

  urgentZoneGroup.visible = false;
  root.add(urgentZoneGroup);

  // 6. Picking Tables T1–T5 + Contextual Stopover Table T-EXTRA
  const tableHighlights = {};
  let t2EmptyBadge = null;

  function buildPickingTable(tbl, isExtra = false) {
    const tg = new THREE.Group();
    const spec = ORDER_PICK_CATALOG[tbl.sku] || ORDER_PICK_CATALOG.obj3;
    const h = cfg.tableHeight;
    const w = cfg.tableWidth;
    const d = cfg.tableDepth;

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, h - 0.04, 0.04), materials.aluminumLight);
        leg.position.set(tbl.pos.x + sx * (w / 2 - 0.05), (h - 0.04) / 2, tbl.pos.z + sz * (d / 2 - 0.05));
        leg.castShadow = true;
        tg.add(leg);
      }
    }
    const top = createBeveledBox(w, 0.042, d, 0.014, materials.aluminum);
    top.position.set(tbl.pos.x, h - 0.042, tbl.pos.z);
    tg.add(top);

    const skuMat = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.07, 0.004, d - 0.07),
      new THREE.MeshStandardMaterial({ color: 0x162235, roughness: 0.55 })
    );
    skuMat.position.set(tbl.pos.x, h + 0.001, tbl.pos.z);
    tg.add(skuMat);

    const qrPlaque = createQrPlaqueMesh(tbl.id, spec.shortName, spec.badgeHex);
    if (isExtra) {
      qrPlaque.rotation.y = -Math.PI / 2;
      qrPlaque.position.set(tbl.pos.x, h - 0.10, tbl.pos.z + d / 2 + 0.016);
    } else {
      qrPlaque.position.set(tbl.pos.x + w / 2 + 0.016, h - 0.10, tbl.pos.z);
    }
    tg.add(qrPlaque);

    // Upright legible side/back table badge (not crushed flat on the floor!)
    const tblSign = createLabelPlane({
      text: tbl.label,
      width: isExtra ? 1.65 : 0.92,
      height: isExtra ? 0.28 : 0.22,
      bg: '#0f172a',
      fg: '#f8fafc',
      border: spec.badgeHex,
      fontSize: isExtra ? 36 : 46,
    });
    if (isExtra) {
      tblSign.position.set(tbl.pos.x, h + 0.42, tbl.pos.z - d / 2);
    } else {
      tblSign.position.set(tbl.pos.x - w / 2 - 0.12, h + 0.26, tbl.pos.z);
      tblSign.rotation.y = Math.PI / 4;
    }
    tg.add(tblSign);

    if (tbl.id === 'T2') {
      t2EmptyBadge = createLabelPlane({
        text: 'T2 หมดชั่วคราว!',
        subtext: 'แวะโต๊ะเสริมเก็บ Crystal',
        width: 1.15,
        height: 0.32,
        bg: '#450a0a',
        fg: '#fecdd3',
        subFg: '#fda4af',
        border: '#ef4444',
        fontSize: 44,
      });
      t2EmptyBadge.position.set(tbl.pos.x, h + 0.36, tbl.pos.z);
      t2EmptyBadge.rotation.y = Math.PI / 5;
      t2EmptyBadge.visible = false;
      tg.add(t2EmptyBadge);
    }

    const hlMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    });
    const hlBorder = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 4), hlMat);
    hlBorder.rotation.x = -Math.PI / 2;
    hlBorder.rotation.z = Math.PI / 4;
    hlBorder.position.set(tbl.pos.x, 0.015, tbl.pos.z);
    tg.add(hlBorder);
    tableHighlights[tbl.id] = hlMat;

    root.add(tg);
    return tg;
  }

  for (const tbl of cfg.tables) buildPickingTable(tbl, false);
  const stopoverTableGroup = buildPickingTable(cfg.stopoverTable, true);
  stopoverTableGroup.visible = false;

  // 7. Dynamic Actors + 3D HOLD Alert Beacon above M1
  const amrM1 = createFleetAMR({ id: 'M1', isLarge: true, accentHex: 0x22c55e, materials });
  const amrM2 = createFleetAMR({ id: 'M2', isLarge: false, accentHex: 0x38bdf8, materials });
  const amrM3 = createFleetAMR({ id: 'M3', isLarge: false, accentHex: 0xf59e0b, materials });
  root.add(amrM1.root, amrM2.root, amrM3.root);

  const mobileUR = createMobileURWithCamera(materials);
  root.add(mobileUR.root);

  const holdBeacon = createLabelPlane({
    text: 'HOLD · ค้างก่อนขั้นส่ง',
    width: 1.55,
    height: 0.32,
    bg: '#7f1d1d',
    fg: '#ffffff',
    border: '#f87171',
    fontSize: 46,
  });
  holdBeacon.visible = false;
  root.add(holdBeacon);

  const boxMeshes = {
    'BOX-1': createOrderBoxMesh('BOX-1', 0x22c55e, materials),
    'BOX-2': createOrderBoxMesh('BOX-2', 0xf59e0b, materials),
    'BOX-3': createOrderBoxMesh('BOX-3', 0x38bdf8, materials),
  };
  for (const bm of Object.values(boxMeshes)) {
    bm.visible = false;
    root.add(bm);
  }

  const bottleMeshes = new Map();
  const routeLinesGroup = new THREE.Group();
  root.add(routeLinesGroup);
  let lastRouteSig = '';

  function syncVisualRoutes(routes) {
    const sig = JSON.stringify(routes);
    if (sig === lastRouteSig) return;
    lastRouteSig = sig;

    while (routeLinesGroup.children.length > 0) {
      const child = routeLinesGroup.children[0];
      routeLinesGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
    }

    for (const rt of routes) {
      if (!rt.points || rt.points.length < 2) continue;
      const pts3 = rt.points.map((p) => new THREE.Vector3(p.x, 0.022, p.z));
      const curve = new THREE.CatmullRomCurve3(pts3, false, 'catmullrom', 0.05);
      const radius = rt.urgent ? 0.042 : 0.026;
      const tubeGeom = new THREE.TubeGeometry(curve, 36, radius, 8, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: rt.color,
        transparent: true,
        opacity: rt.urgent ? 0.92 : 0.65,
      });
      routeLinesGroup.add(new THREE.Mesh(tubeGeom, tubeMat));
    }
  }

  function applyState(state) {
    const t = state.time;

    // Contextual visibility (zero clutter from inactive modes!)
    stopoverTableGroup.visible = state.showStopoverTable;
    urgentZoneGroup.visible = state.showUrgentZone;
    if (t2EmptyBadge) t2EmptyBadge.visible = state.t2TemporarilyEmpty;

    // Update 3 AMRs
    const m1Active =
      state.vehicles.M1.moving ||
      state.cameraScan.active ||
      state.phase.code.startsWith('UR_PICK') ||
      state.isHandoffActive;
    const m2Active =
      state.vehicles.M2.moving ||
      (state.isHandoffActive && state.handoffInfo?.receiver === 'M2');
    const m3Active =
      state.vehicles.M3.moving ||
      (state.isHandoffActive && state.handoffInfo?.receiver === 'M3');

    amrM1.update(state.vehicles.M1, m1Active, state.isHold, t);
    amrM2.update(state.vehicles.M2, m2Active, false, t);
    amrM3.update(state.vehicles.M3, m3Active, false, t);

    // Update Industrial Signal Tower (Stack Light) at Hub
    const towerMode = state.isHold
      ? 'hold'
      : state.phase?.code === 'DELIVERY_COMPLETE' || (state.activeDeliveringAmrs?.length || 0) > 0
      ? 'ok'
      : 'busy';
    hubStackLight.setState(towerMode, t);

    // 3D Red HOLD Beacon floating clearly above M1!
    holdBeacon.visible = state.isHold;
    if (state.isHold) {
      holdBeacon.position.set(
        state.vehicles.M1.x,
        1.78 + 0.06 * Math.sin(t * 7),
        state.vehicles.M1.z
      );
    }

    mobileUR.update(state.arm, state.cameraScan);

    // Powered Roller Bridge feedback
    if (state.isHandoffActive) {
      for (const r of bridgeRollers) r.rotation.y = t * 6.0;
      bridgeGlowMat.opacity = 0.35 + 0.25 * Math.sin(t * 8);
      hubBorderMat.color.setHex(0x22d3ee);
      hubBorderMat.opacity = 0.85;
    } else {
      bridgeGlowMat.opacity = 0.0;
      hubBorderMat.color.setHex(state.highlightHub ? 0xf59e0b : 0x38bdf8);
      hubBorderMat.opacity = state.highlightHub ? 0.7 : 0.25;
    }

    // Boxes
    for (const [bId, mesh] of Object.entries(boxMeshes)) {
      const bState = state.boxes[bId];
      if (!bState || !bState.visible) {
        mesh.visible = false;
      } else {
        mesh.visible = true;
        mesh.position.set(bState.pos.x, bState.pos.y, bState.pos.z);
        mesh.rotation.y = bState.yaw || 0;
      }
    }

    // Bottles (defensive hide-all first!)
    for (const m of bottleMeshes.values()) m.visible = false;
    for (const b of state.bottles) {
      let mesh = bottleMeshes.get(b.id);
      if (!mesh) {
        mesh = createCatalogObjectMesh(b.sku);
        bottleMeshes.set(b.id, mesh);
        root.add(mesh);
      }
      mesh.visible = b.visible;
      if (b.visible) mesh.position.set(b.pos.x, b.pos.y, b.pos.z);
    }

    // Table & Destination Highlights
    for (const [tid, mat] of Object.entries(tableHighlights)) {
      if (state.activeTableId === tid) {
        mat.color.setHex(state.isHold ? 0xef4444 : 0x22d3ee);
        mat.opacity = 0.55 + 0.35 * Math.sin(t * 7);
      } else {
        mat.opacity = 0.0;
      }
    }

    for (const [did, mat] of Object.entries(destHighlights)) {
      const arrived = state.orderSummaries.some((o) => o.destId === did && o.statusText.includes('ถึง'));
      mat.opacity = arrived || state.activeDestId === did ? 0.65 + 0.25 * Math.sin(t * 5) : 0.22;
    }

    // Urgent Pin animation
    if (state.showUrgentZone && state.urgentPin) {
      urgentPinGroup.position.set(state.urgentPin.x, 0, state.urgentPin.z);
      pinHead.position.y = 0.56 + 0.05 * Math.sin(t * 5);
      pinCone.position.y = 0.32 + 0.05 * Math.sin(t * 5);
    }

    syncVisualRoutes(state.visualRoutes);
  }

  return {
    root,
    urgentZoneMesh,
    applyState,
  };
}
