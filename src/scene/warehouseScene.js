import * as THREE from 'three';
import { WAREHOUSE_CONFIG } from '../config/warehouseConfig.js';
import { buildFilletPoints } from '../animation/amrMotion.js';
import { createBeveledBox } from './environment.js';
import { createTextTexture } from './materials.js';
import { createSafetyZoneBorder, createStackLight } from './industrialDetails.js';

function createSignPlane({
  text,
  subtext = '',
  width = 1.6,
  height = 0.34,
  bg = '#0f1c2e',
  fg = '#f8fafc',
  subFg = '#94a3b8',
  border = '#38bdf8',
  fontSize = 40,
}) {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = Math.max(100, Math.round((760 * height) / width));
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
  return {
    mesh: new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
    ),
    tex,
  };
}

function createSubQrPlaque() {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 320, 176);
  ctx.strokeStyle = '#0ea5e9';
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
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const inFinder = (r < 3 && c < 3) || (r < 3 && c >= 6) || (r >= 6 && c < 3);
      if (!inFinder && (r * 5 + c * 3) % 2 === 0) {
        ctx.fillRect(qx + c * cell, qy + r * cell, cell - 1, cell - 1);
      }
    }
  }
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 32px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SUB-WH', 162, 62);
  ctx.fillStyle = '#0284c7';
  ctx.font = '700 28px Inter, sans-serif';
  ctx.fillText('Crystal', 162, 106);
  ctx.fillStyle = '#334155';
  ctx.font = '700 18px monospace';
  ctx.fillText('QR REF', 162, 144);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.016), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
  g.add(back);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.15), new THREE.MeshBasicMaterial({ map: tex }));
  face.position.z = 0.010;
  g.add(face);
  return g;
}

function createBottleMesh(sku) {
  const isSingha = sku === 'singha';
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: isSingha ? 0xfef3c7 : 0xe0f2fe,
    roughness: 0.18,
    metalness: 0.08,
    transparent: true,
    opacity: 0.88,
  });
  const labelMat = new THREE.MeshStandardMaterial({
    color: isSingha ? 0xeab308 : 0x0ea5e9,
    emissive: isSingha ? 0xca8a04 : 0x0284c7,
    emissiveIntensity: 0.16,
    roughness: 0.34,
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: isSingha ? 0xdc2626 : 0x0369a1, roughness: 0.35 });
  const capMat = new THREE.MeshStandardMaterial({ color: isSingha ? 0xf8fafc : 0x38bdf8, roughness: 0.25 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.036, 0.15, 18), bodyMat);
  body.position.y = 0.075;
  body.castShadow = true;
  g.add(body);
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0375, 0.0375, 0.072, 18), labelMat);
  label.position.y = 0.08;
  g.add(label);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.0382, 0.0382, 0.015, 18), accentMat);
  stripe.position.y = 0.098;
  g.add(stripe);
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.035, 0.044, 16), bodyMat);
  shoulder.position.y = 0.172;
  g.add(shoulder);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.028, 14), bodyMat);
  neck.position.y = 0.205;
  g.add(neck);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.018, 14), capMat);
  cap.position.y = 0.226;
  cap.castShadow = true;
  g.add(cap);
  return g;
}

/**
 * Upgraded UR Arm:
 * - Fixed UR (isBoxLifter=true): True UR10e reach (1.30 m) + raised Box-Lifter rail (+7 cm above bottle caps)
 *   + deep 7 cm wall clamp paddles!
 * - Mobile UR (isBoxLifter=false): Realistic 1.14 m reach + integrated Wrist Vision Camera & QR scan cone!
 */
function createWarehouseURArm({ upperLen, foreLen, isBoxLifter, materials }) {
  const root = new THREE.Group();
  const wristDrop = isBoxLifter ? 0.25 : 0.16;

  const jointMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.34, metalness: 0.56 });
  const linkMat = new THREE.MeshStandardMaterial({
    color: isBoxLifter ? 0xe2e8f0 : 0xd1fae5,
    roughness: 0.26,
    metalness: 0.62,
  });
  const capMat = isBoxLifter
    ? materials.urBlueCap
    : new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.2, roughness: 0.28 });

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

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.088, 0.16, 20), linkMat);
  root.add(stem);

  const jShoulder = makeJoint(isBoxLifter ? 0.084 : 0.072, isBoxLifter ? 0.16 : 0.14);
  const jElbow = makeJoint(isBoxLifter ? 0.070 : 0.060, isBoxLifter ? 0.14 : 0.12);
  const jWrist = makeJoint(isBoxLifter ? 0.054 : 0.048, isBoxLifter ? 0.11 : 0.10);
  const lUpper = makeLink(isBoxLifter ? 0.046 : 0.038);
  const lFore = makeLink(isBoxLifter ? 0.038 : 0.032);
  root.add(jShoulder, jElbow, jWrist, lUpper, lFore);

  const toolGroup = new THREE.Group();
  const collarMat = new THREE.MeshStandardMaterial({
    color: isBoxLifter ? 0xf59e0b : 0x22d38a,
    emissive: isBoxLifter ? 0xd97706 : 0x059669,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });

  let jaws = [];
  let camLedMat = null;
  let scanBeam = null;
  let scanLine = null;

  if (isBoxLifter) {
    // Raised cross-rail at y = +0.185 above gripHeight (0.145) => y_box = 0.330 (> 7.5 cm clear of bottle caps 0.251!)
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.06, 18), collarMat);
    collar.position.y = 0.21;
    toolGroup.add(collar);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.034, 0.44), materials.gunmetal);
    rail.position.y = 0.175;
    toolGroup.add(rail);

    // Deep vertical side-clamp struts descending from raised rail down to grip 7 cm of box walls!
    jaws = [-1, 1].map((side) => {
      const jawGroup = new THREE.Group();
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.165, 0.020), materials.aluminumLight);
      strut.position.set(0, 0.088, side * 0.012);
      strut.castShadow = true;
      jawGroup.add(strut);

      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.018), materials.amberPad);
      pad.position.set(0, 0.005, side * 0.009);
      pad.castShadow = true;
      jawGroup.add(pad);

      toolGroup.add(jawGroup);
      return { j: jawGroup, side };
    });
  } else {
    // Mobile Bottle Gripper + Wrist-Mounted Vision Camera (consistent with Scene 4 M1!)
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.055, 16), collarMat);
    collar.position.y = 0.115;
    toolGroup.add(collar);

    const camHousing = createBeveledBox(0.088, 0.04, 0.044, 0.008, materials.navyDark);
    camHousing.position.set(0.055, 0.095, 0);
    toolGroup.add(camHousing);
    camLedMat = new THREE.MeshStandardMaterial({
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

    jaws = [-1, 1].map((side) => {
      const j = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.074, 0.014), materials.cyan);
      j.position.set(0, 0.024, side * 0.042);
      toolGroup.add(j);
      return { j, side };
    });

    const scanBeamMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    scanBeam = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.0, 4, 1, true), scanBeamMat);
    scanBeam.visible = false;
    root.add(scanBeam);

    scanLine = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.007, 1.0, 10),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee })
    );
    scanLine.visible = false;
    root.add(scanLine);
  }
  root.add(toolGroup);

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

  function update(armState, qrScanState = null) {
    vBase.set(armState.basePos.x, armState.basePos.y, armState.basePos.z);
    vGrip.set(armState.gripPos.x, armState.gripPos.y, armState.gripPos.z);
    vWrist.set(armState.gripPos.x, armState.gripPos.y + wristDrop, armState.gripPos.z);

    vDelta.subVectors(vWrist, vBase);
    const rawD = vDelta.length();
    const dist = THREE.MathUtils.clamp(rawD, 0.14, upperLen + foreLen - 0.015);
    vAxis.copy(vDelta).divideScalar(rawD || 1);
    vBend.copy(vUp).addScaledVector(vAxis, -vAxis.y);
    if (vBend.lengthSq() < 1e-6) vBend.set(0, 0, 1);
    else vBend.normalize();

    const reach = (upperLen * upperLen - foreLen * foreLen + dist * dist) / (2 * dist);
    const h = Math.sqrt(Math.max(0, upperLen * upperLen - reach * reach));
    vElbow.copy(vBase).addScaledVector(vAxis, reach).addScaledVector(vBend, h);

    const yaw = Math.atan2(vWrist.x - vBase.x, vWrist.z - vBase.z);
    vRight.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

    stem.position.set(vBase.x, vBase.y - 0.08, vBase.z);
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
    if (!isBoxLifter && qrScanState?.active && qrScanState.targetPos) {
      const lookYaw = Math.atan2(-(qrScanState.targetPos.z - vGrip.z), qrScanState.targetPos.x - vGrip.x);
      toolGroup.rotation.set(0, lookYaw, 0);
    } else {
      toolGroup.rotation.set(0, 0, 0);
    }

    const openZ = isBoxLifter ? 0.205 : 0.056;
    const closedZ = isBoxLifter ? 0.160 : 0.032;
    const jZ = THREE.MathUtils.lerp(openZ, closedZ, THREE.MathUtils.clamp(armState.jawClosed, 0, 1));
    for (const { j, side } of jaws) j.position.z = side * jZ;

    collarMat.emissiveIntensity = armState.active ? 0.95 : 0.25;

    if (scanBeam && scanLine) {
      if (qrScanState?.active && qrScanState.targetPos) {
        const start = new THREE.Vector3(vGrip.x, vGrip.y + 0.095, vGrip.z);
        const end = new THREE.Vector3(qrScanState.targetPos.x, qrScanState.targetPos.y, qrScanState.targetPos.z);
        const diff = new THREE.Vector3().subVectors(end, start);
        const len = Math.max(0.05, diff.length());
        const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
        const dir = diff.clone().divideScalar(len);

        scanLine.visible = true;
        scanLine.position.copy(mid);
        scanLine.quaternion.setFromUnitVectors(unitY, dir);
        scanLine.scale.set(1, len, 1);

        scanBeam.visible = true;
        scanBeam.position.copy(mid);
        scanBeam.quaternion.setFromUnitVectors(unitY, dir.clone().negate());
        scanBeam.scale.set(1, len, 1);
        if (camLedMat) camLedMat.emissiveIntensity = 1.0;
      } else {
        scanLine.visible = false;
        scanBeam.visible = false;
        if (camLedMat) camLedMat.emissiveIntensity = 0.5;
      }
    }
  }

  return { root, update };
}

function createWarehouseAMR({ label, topLabel, withUr, accentHex, materials }) {
  const root = new THREE.Group();
  const dims = withUr ? WAREHOUSE_CONFIG.amr.withUr : WAREHOUSE_CONFIG.amr.noArm;
  const L = dims.length;
  const W = dims.width;
  const deckY = dims.deckY;

  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });

  const lower = createBeveledBox(L * 0.94, 0.14, W * 0.94, 0.06, materials.navy);
  lower.position.y = 0.055;
  root.add(lower);

  const led = createBeveledBox(L * 0.98, 0.044, W * 0.98, 0.04, accentMat);
  led.position.y = 0.195;
  root.add(led);

  const upperMat = withUr
    ? new THREE.MeshStandardMaterial({ color: 0xdce6f2, roughness: 0.28, metalness: 0.16 })
    : new THREE.MeshStandardMaterial({ color: 0x4b5763, roughness: 0.36, metalness: 0.28 });
  const upper = createBeveledBox(L, deckY - 0.235, W, 0.06, upperMat);
  upper.position.y = 0.235;
  root.add(upper);

  const cargoX = withUr ? dims.cargoOffsetX : 0;
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(WAREHOUSE_CONFIG.box.length + 0.06, 0.008, WAREHOUSE_CONFIG.box.width + 0.06),
    materials.navyDark
  );
  pad.position.set(cargoX, deckY + 0.002, 0);
  root.add(pad);

  if (withUr) {
    const cabH = dims.shoulderY - deckY - 0.10;
    const cab = createBeveledBox(0.40, cabH, 0.46, 0.03, materials.gunmetal);
    cab.position.set(dims.urOffsetX, deckY, 0);
    root.add(cab);
  }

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

  // Side ID badges + Roof ID badge legible from Overview!
  const idTex = createTextTexture({
    text: label,
    width: 320,
    height: 96,
    bg: '#0f172a',
    fg: '#f8fafc',
    font: '800 44px "Noto Sans Thai", Inter, sans-serif',
  });
  const idMat = new THREE.MeshBasicMaterial({ map: idTex });
  for (const sz of [-1, 1]) {
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.15), idMat);
    badge.position.set(0, 0.29, sz * (W / 2 + 0.006));
    if (sz < 0) badge.rotation.y = Math.PI;
    root.add(badge);
  }
  const topTex = createTextTexture({
    text: topLabel,
    width: 260,
    height: 100,
    bg: '#0f172a',
    fg: '#f8fafc',
    font: '800 54px Inter, sans-serif',
  });
  const topBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16), new THREE.MeshBasicMaterial({ map: topTex }));
  topBadge.rotation.x = -Math.PI / 2;
  topBadge.position.set(withUr ? 0.44 : 0.32, deckY + 0.010, 0);
  root.add(topBadge);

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

  function update(vState, timeSec) {
    root.position.set(vState.x, 0, vState.z);
    root.rotation.y = vState.yaw || 0;
    const rot = -(vState.dist || 0) / 0.075;
    for (const w of wheels) w.rotation.z = rot;
    if (vState.selected) {
      ringMat.opacity = 0.45 + 0.35 * Math.sin(timeSec * 6);
      accentMat.emissiveIntensity = 0.85;
    } else {
      ringMat.opacity = 0.0;
      accentMat.emissiveIntensity = 0.25;
    }
  }

  return { root, update };
}

function createRouteRibbon(points, colorHex, radius = 0.036) {
  const smoothPts = buildFilletPoints(points, 0.55, 8);
  const pts3 = smoothPts.map((p) => new THREE.Vector3(p.x, 0.022, p.z));
  const curve = new THREE.CatmullRomCurve3(pts3, false, 'centripetal', 0.25);
  const geom = new THREE.TubeGeometry(curve, 72, radius, 8, false);
  const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.22 });
  return { mesh: new THREE.Mesh(geom, mat), mat };
}

export function buildWarehouseScene(materials) {
  const root = new THREE.Group();
  root.name = 'Warehouse_SceneRoot';
  root.visible = false;

  const cfg = WAREHOUSE_CONFIG;

  // 1. Factory Floor Plinth
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 160),
    materials.backdrop
  );
  backdrop.rotation.x = -Math.PI / 2;
  backdrop.position.y = -0.32;
  backdrop.receiveShadow = true;
  root.add(backdrop);

  const plinth = createBeveledBox(15.0, 0.30, 8.2, 0.16, materials.navy);
  plinth.position.set(0.0, -0.30, -0.45);
  root.add(plinth);

  const floorDeck = createBeveledBox(14.7, 0.04, 7.9, 0.12, materials.floor);
  floorDeck.position.set(0.0, -0.038, -0.45);
  floorDeck.castShadow = false;
  root.add(floorDeck);

  for (let x = -7; x <= 7; x += 1) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.003, 7.5), materials.floorGrid);
    l.position.set(x, 0.002, -0.45);
    root.add(l);
  }
  for (let z = -4; z <= 3; z += 1) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(14.3, 0.003, 0.012), materials.floorGrid);
    l.position.set(0.0, 0.002, z);
    root.add(l);
  }

  // 2. Main Warehouse Racking & Conveyor
  const rackBlueMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.45, metalness: 0.4 });
  const rackOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4, metalness: 0.25 });
  const cartonMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72 });
  const cartonLightMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.68 });

  for (const rz of [-2.45, 1.20]) {
    const rackGroup = new THREE.Group();
    for (const sx of [-0.62, 0.62]) {
      for (const sz of [-0.46, 0.46]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.25, 0.08), rackBlueMat);
        post.position.set(-6.05 + sx, 1.125, rz + sz);
        post.castShadow = true;
        rackGroup.add(post);
      }
    }
    for (const ly of [0.65, 1.40, 2.10]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 0.98), rackOrangeMat);
      beam.position.set(-6.05, ly, rz);
      rackGroup.add(beam);
      for (const cx of [-0.32, 0.26]) {
        const carton = new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 0.40, 0.58),
          cx < 0 ? cartonMat : cartonLightMat
        );
        carton.position.set(-6.05 + cx, ly + 0.24, rz);
        carton.castShadow = true;
        rackGroup.add(carton);
      }
    }
    root.add(rackGroup);
  }

  const portalArch = new THREE.Group();
  for (const sz of [-0.62, 0.62]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.05, 0.15), rackBlueMat);
    col.position.set(-5.75, 1.025, cfg.conveyor.z + sz);
    portalArch.add(col);
  }
  const headerBeam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 1.44), rackBlueMat);
  headerBeam.position.set(-5.75, 1.98, cfg.conveyor.z);
  portalArch.add(headerBeam);

  const whSign = createSignPlane({
    text: 'คลังหลัก · MAIN WAREHOUSE',
    subtext: 'สายพานจ่ายกล่องตามออเดอร์',
    width: 1.90,
    height: 0.42,
    bg: '#0f172a',
    fg: '#fde68a',
    subFg: '#cbd5e1',
    border: '#f59e0b',
    fontSize: 38,
  });
  whSign.mesh.position.set(-5.55, 2.38, cfg.conveyor.z);
  whSign.mesh.rotation.y = Math.PI / 5;
  portalArch.add(whSign.mesh);
  root.add(portalArch);

  const convLen = 3.55;
  const convMidX = -3.92;
  const convZ = cfg.conveyor.z;
  const convY = cfg.conveyor.topY;

  for (const lx of [-5.4, -3.9, -2.35]) {
    for (const sz of [-0.27, 0.27]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, convY - 0.08, 0.06), materials.gunmetal);
      leg.position.set(lx, (convY - 0.08) / 2, convZ + sz);
      root.add(leg);
    }
  }
  // North guide rail (full length) & South guide rail (open cutout at x = -2.80..-2.15 for Buffer Diverter!)
  const northRail = new THREE.Mesh(new THREE.BoxGeometry(convLen, 0.10, 0.048), materials.aluminum);
  northRail.position.set(convMidX, convY - 0.04, convZ - 0.30);
  northRail.castShadow = true;
  root.add(northRail);

  const southRailLen = 2.90;
  const southRail = new THREE.Mesh(new THREE.BoxGeometry(southRailLen, 0.10, 0.048), materials.aluminum);
  southRail.position.set(-5.70 + southRailLen / 2, convY - 0.04, convZ + 0.30);
  southRail.castShadow = true;
  root.add(southRail);

  // Side Diverter Roller Chute bridging Main Conveyor (-0.30) -> Buffer Spur (+0.02) at exact height convY!
  const diverterRollers = [];
  for (let i = 0; i < 4; i++) {
    const dr = new THREE.Mesh(
      new THREE.CylinderGeometry(0.020, 0.020, 0.56, 12),
      materials.aluminumLight
    );
    dr.rotation.z = Math.PI / 2;
    dr.position.set(cfg.conveyor.bufferSpurPos.x, convY - 0.022, convZ + 0.32 + i * 0.09);
    root.add(dr);
    diverterRollers.push(dr);
  }

  // Pneumatic Side Pusher Cylinder mounted on North rail (physically pushes BOX-W1 onto Buffer Spur!)
  const pusherMount = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.24), materials.gunmetal);
  pusherMount.position.set(cfg.conveyor.bufferSpurPos.x, convY + 0.06, convZ - 0.44);
  pusherMount.castShadow = true;
  root.add(pusherMount);

  const pusherRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.020, 0.020, 0.90, 12),
    materials.aluminumLight
  );
  pusherRod.rotation.x = Math.PI / 2;
  pusherRod.position.set(cfg.conveyor.bufferSpurPos.x, convY + 0.07, convZ - 0.50);
  root.add(pusherRod);

  const pusherPlate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.11, 0.028), materials.amber);
  pusherPlate.position.set(cfg.conveyor.bufferSpurPos.x, convY + 0.07, convZ - 0.24);
  pusherPlate.castShadow = true;
  root.add(pusherPlate);
  const rollers = [];
  for (let rx = -5.55; rx <= -2.25; rx += 0.16) {
    const roller = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, cfg.conveyor.width - 0.04, 14),
      materials.aluminumLight
    );
    roller.rotation.x = Math.PI / 2;
    roller.position.set(rx, convY - 0.025, convZ);
    root.add(roller);
    rollers.push(roller);
  }
  const stopper = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.10, cfg.conveyor.width), materials.amber);
  stopper.position.set(-2.15, convY + 0.03, convZ);
  root.add(stopper);

  // Side Buffer / Reject Spur branching south off Station A (prevents main conveyor deadlock!)
  const bufPos = cfg.conveyor.bufferSpurPos;
  const bufTable = createBeveledBox(0.64, convY - 0.04, 0.72, 0.02, materials.gunmetal);
  bufTable.position.set(bufPos.x, 0, bufPos.z);
  root.add(bufTable);
  const bufTopMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: 0x000000,
    emissiveIntensity: 0.2,
  });
  const bufTop = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.04, 0.66), bufTopMat);
  bufTop.position.set(bufPos.x, convY - 0.02, bufPos.z);
  root.add(bufTop);

  const bufSign = createSignPlane({
    text: 'ช่องพักรอสินค้า (Buffer)',
    subtext: 'เปิดทางสายพานหลักไม่ให้ตัน',
    width: 1.38,
    height: 0.30,
    bg: '#1e1b2e',
    fg: '#fca5a5',
    subFg: '#cbd5e1',
    border: '#ef4444',
    fontSize: 34,
  });
  bufSign.mesh.position.set(bufPos.x - 0.62, 1.04, bufPos.z + 0.25);
  bufSign.mesh.rotation.y = Math.PI / 6;
  bufSign.mesh.visible = false;
  root.add(bufSign.mesh);

  // Inline Scanner Gate
  const gateGroup = new THREE.Group();
  for (const sz of [-0.35, 0.35]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.70, 0.06), materials.gunmetal);
    post.position.set(cfg.conveyor.gateX, convY + 0.31, convZ + sz);
    gateGroup.add(post);
  }
  const gateBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.78), materials.navyDark);
  gateBar.position.set(cfg.conveyor.gateX, convY + 0.64, convZ);
  gateGroup.add(gateBar);

  const gateLaserMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
  });
  const gateLaser = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.60), gateLaserMat);
  gateLaser.rotation.y = Math.PI / 2;
  gateLaser.position.set(cfg.conveyor.gateX, convY + 0.31, convZ);
  gateGroup.add(gateLaser);
  root.add(gateGroup);

  // 3. Station A Loading Zone + Safety Border + Live Stack Light + Elevated Unobstructed Sign!
  const stAPad = new THREE.Mesh(
    new THREE.BoxGeometry(2.55, 0.008, 2.30),
    new THREE.MeshStandardMaterial({ color: 0x16263d, roughness: 0.5 })
  );
  stAPad.position.set(-1.68, 0.005, -0.58);
  root.add(stAPad);

  const stABorder = createSafetyZoneBorder(2.62, 2.38, '#f59e0b', '#0f172a', 0.055);
  stABorder.position.set(-1.68, 0, -0.58);
  root.add(stABorder);

  const stAStackLight = createStackLight(materials);
  stAStackLight.group.position.set(-2.32, 0, -1.52); // Clear of conveyor, UR base, and AMR dock!
  root.add(stAStackLight.group);

  // Elevated mast sign high above UR10e elbow (+46 cm higher) -> NEVER blocked by arm!
  const stAPost = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.88, 12), materials.aluminum);
  stAPost.position.set(-1.80, 0.94, -1.80);
  root.add(stAPost);

  const stALabel = createSignPlane({
    text: 'Station A · โหลดกล่อง (UR ตั้งโต๊ะ)',
    width: 2.15,
    height: 0.34,
    bg: '#0f1c2e',
    fg: '#7dd3fc',
    border: '#38bdf8',
    fontSize: 38,
  });
  stALabel.mesh.position.set(-1.80, 2.02, -1.80);
  root.add(stALabel.mesh);

  const urPed = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.20, cfg.stationA.urShoulderY - 0.14, 24),
    materials.gunmetal
  );
  urPed.position.set(cfg.stationA.urBase.x, (cfg.stationA.urShoulderY - 0.14) / 2, cfg.stationA.urBase.z);
  urPed.castShadow = true;
  root.add(urPed);

  const dockPad = new THREE.Mesh(
    new THREE.BoxGeometry(1.40, 0.010, 0.94),
    new THREE.MeshStandardMaterial({ color: 0x0f2d3e, roughness: 0.45 })
  );
  dockPad.position.set(cfg.stationA.amrDock.x, 0.007, cfg.stationA.amrDock.z);
  root.add(dockPad);

  // 4. Sub-Warehouse / Specialty Crystal Shelf + QR Plaque
  const subPos = cfg.subWarehouse.shelfPos;
  const subPad = new THREE.Mesh(
    new THREE.BoxGeometry(2.10, 0.009, 1.75),
    new THREE.MeshStandardMaterial({ color: 0x0e2a2e, roughness: 0.5 })
  );
  subPad.position.set(subPos.x, 0.005, subPos.z + 0.62);
  root.add(subPad);

  const shelfGroup = new THREE.Group();
  const shelfW = 1.24;
  const shelfD = 0.50;
  const shelfH = cfg.subWarehouse.shelfTopY;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.048, shelfH + 0.40, 0.048), materials.aluminumLight);
      leg.position.set(subPos.x + sx * (shelfW / 2 - 0.04), (shelfH + 0.40) / 2, subPos.z + sz * (shelfD / 2 - 0.04));
      leg.castShadow = true;
      shelfGroup.add(leg);
    }
  }
  const shelfTop = createBeveledBox(shelfW, 0.042, shelfD, 0.014, materials.aluminum);
  shelfTop.position.set(subPos.x, shelfH - 0.042, subPos.z);
  shelfGroup.add(shelfTop);

  const shelfLower = createBeveledBox(shelfW - 0.04, 0.035, shelfD - 0.04, 0.012, materials.navyDark);
  shelfLower.position.set(subPos.x, 0.34, subPos.z);
  shelfGroup.add(shelfLower);

  // QR Plaque mounted on front of Sub-Warehouse shelf (scanned by AMR-UR wrist camera!)
  const subQr = createSubQrPlaque();
  subQr.position.set(subPos.x, shelfH - 0.10, subPos.z + shelfD / 2 + 0.016);
  shelfGroup.add(subQr);

  const subSignOk = createSignPlane({
    text: 'คลังย่อย · ชั้นเก็บ Crystal',
    subtext: 'QR-SUB-CRYSTAL · พร้อมหยิบเติม',
    width: 1.72,
    height: 0.38,
    bg: '#0b252c',
    fg: '#67e8f9',
    subFg: '#5eead4',
    border: '#14b8a6',
    fontSize: 36,
  });
  subSignOk.mesh.position.set(subPos.x, shelfH + 0.82, subPos.z);
  shelfGroup.add(subSignOk.mesh);

  const subSignEmpty = createSignPlane({
    text: 'คลังย่อย · สินค้าหมด!',
    subtext: 'ขาด Crystal · ระบบค้าง “รอสินค้า”',
    width: 1.72,
    height: 0.38,
    bg: '#3f0e16',
    fg: '#fecdd3',
    subFg: '#fda4af',
    border: '#ef4444',
    fontSize: 38,
  });
  subSignEmpty.mesh.position.set(subPos.x, shelfH + 0.82, subPos.z);
  subSignEmpty.mesh.visible = false;
  shelfGroup.add(subSignEmpty.mesh);
  root.add(shelfGroup);

  // 5. Production Line Delivery Point (Matching Height Roller Infeed 0.40 m!)
  const lineDock = cfg.productionLine.dockPos;
  const linePad = new THREE.Mesh(
    new THREE.BoxGeometry(1.65, 0.010, 1.75),
    new THREE.MeshStandardMaterial({ color: 0x112a22, roughness: 0.48 })
  );
  linePad.position.set(lineDock.x + 0.22, 0.006, lineDock.z);
  root.add(linePad);

  const lineRingMat = new THREE.MeshBasicMaterial({
    color: 0x22d38a,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
  });
  const lineRing = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.84, 36), lineRingMat);
  lineRing.rotation.x = -Math.PI / 2;
  lineRing.position.set(lineDock.x, 0.014, lineDock.z);
  root.add(lineRing);

  // Matching-height roller receiving station (0.40 m matches AMR-T 0.38 m & AMR-UR 0.42 m!)
  const infeedH = cfg.productionLine.infeedHeight;
  const lineBase = createBeveledBox(0.92, infeedH - 0.04, 2.05, 0.025, materials.gunmetal);
  lineBase.position.set(cfg.productionLine.lineCenter.x, 0, lineDock.z);
  root.add(lineBase);
  const lineRollers = [];
  for (let lz = -0.85; lz <= 0.85; lz += 0.17) {
    const lr = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.78, 12), materials.aluminumLight);
    lr.rotation.z = Math.PI / 2;
    lr.position.set(cfg.productionLine.lineCenter.x, infeedH - 0.015, lineDock.z + lz);
    root.add(lr);
    lineRollers.push(lr);
  }

  const lineBorder = createSafetyZoneBorder(1.72, 1.84, '#22c55e', '#0f172a', 0.05);
  lineBorder.position.set(lineDock.x + 0.22, 0, lineDock.z);
  root.add(lineBorder);

  const lineSign = createSignPlane({
    text: 'จุดส่ง · ไลน์ผลิต',
    subtext: 'สายพานรับอัตโนมัติ (ระดับเดียวกับ AMR)',
    width: 1.88,
    height: 0.42,
    bg: '#0b261d',
    fg: '#6ee7b7',
    subFg: '#a7f3d0',
    border: '#22c55e',
    fontSize: 40,
  });
  lineSign.mesh.position.set(cfg.productionLine.lineCenter.x, 1.18, lineDock.z);
  lineSign.mesh.rotation.y = -Math.PI / 5;
  root.add(lineSign.mesh);

  // 6. Highlighted Factory Routes
  const directRibbon = createRouteRibbon(cfg.routes.direct, 0x38bdf8, 0.040);
  const detourRibbon = createRouteRibbon(cfg.routes.detour, 0x10b981, 0.040);
  root.add(directRibbon.mesh, detourRibbon.mesh);

  // 7. Dynamic Actors
  const amrNoArm = createWarehouseAMR({
    label: 'AMR-T · ไม่มีแขน',
    topLabel: 'AMR-T',
    withUr: false,
    accentHex: 0x38bdf8,
    materials,
  });
  const amrWithUr = createWarehouseAMR({
    label: 'AMR-UR · ติดแขน',
    topLabel: 'AMR-UR',
    withUr: true,
    accentHex: 0x22d38a,
    materials,
  });
  root.add(amrNoArm.root, amrWithUr.root);

  const fixedUrA = createWarehouseURArm({
    upperLen: cfg.stationA.urUpper,
    foreLen: cfg.stationA.urFore,
    isBoxLifter: true,
    materials,
  });
  const mobileUr = createWarehouseURArm({
    upperLen: cfg.amr.withUr.armUpper,
    foreLen: cfg.amr.withUr.armFore,
    isBoxLifter: false,
    materials,
  });
  root.add(fixedUrA.root, mobileUr.root);

  // Order Box BOX-W1
  const boxGroup = new THREE.Group();
  const B = cfg.box;
  const wallT = 0.015;
  const boxMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.36, metalness: 0.12 });
  const boxFloor = createBeveledBox(B.length, B.floorT, B.width, 0.012, boxMat);
  boxGroup.add(boxFloor);
  const boxLiner = new THREE.Mesh(
    new THREE.BoxGeometry(B.length - wallT * 2 - 0.008, 0.004, B.width - wallT * 2 - 0.008),
    materials.navyDark
  );
  boxLiner.position.y = B.floorT;
  boxGroup.add(boxLiner);
  for (const sz of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(B.length, B.height, wallT), boxMat);
    w.position.set(0, B.height / 2, sz * (B.width / 2 - wallT / 2));
    w.castShadow = true;
    boxGroup.add(w);
  }
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(wallT, B.height, B.width - wallT * 2), boxMat);
    w.position.set(sx * (B.length / 2 - wallT / 2), B.height / 2, 0);
    w.castShadow = true;
    boxGroup.add(w);
  }
  const boxTagTex = createTextTexture({
    text: 'BOX-W1',
    width: 240,
    height: 84,
    bg: '#0f172a',
    fg: '#fde68a',
    font: '800 44px Inter, sans-serif',
  });
  const boxTagMat = new THREE.MeshBasicMaterial({ map: boxTagTex });
  for (const sz of [-1, 1]) {
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.07), boxTagMat);
    tag.position.set(0, B.height * 0.54, sz * (B.width / 2 + 0.004));
    if (sz < 0) tag.rotation.y = Math.PI;
    boxGroup.add(tag);
  }
  root.add(boxGroup);

  const bottleMeshes = new Map();

  function applyState(state) {
    const t = state.time;

    if (t < 3.4) {
      for (const r of rollers) r.rotation.y = t * 5.0;
    }

    // Animate Pneumatic Side Pusher & Diverter Rollers on Out-of-Stock Buffer diversion
    const pushExt = state.pusherExtend || 0;
    const strokeZ = pushExt * 0.72;
    pusherPlate.position.z = convZ - 0.24 + strokeZ;
    pusherRod.position.z = convZ - 0.68 + strokeZ;
    if (pushExt > 0.01) {
      for (const dr of diverterRollers) dr.rotation.x = t * 6.5;
    }

    // Spin Production Line rollers during box unload transfer
    if (state.lineUnloading) {
      for (const lr of lineRollers) lr.rotation.x = -t * 7.0;
    }

    if (state.gateScanning) {
      gateLaserMat.color.setHex(0x38bdf8);
      gateLaserMat.opacity = 0.65;
    } else if (state.isOutOfStockHold && t >= 2.7) {
      gateLaserMat.color.setHex(0xef4444);
      gateLaserMat.opacity = 0.45 + 0.3 * Math.sin(t * 7);
    } else if (t >= 2.7) {
      gateLaserMat.color.setHex(state.solution === 'sol1' ? 0x22d38a : 0xf59e0b);
      gateLaserMat.opacity = 0.28;
    } else {
      gateLaserMat.color.setHex(0x38bdf8);
      gateLaserMat.opacity = 0.10;
    }

    // Buffer Spur alert feedback + Industrial Stack Light live status at Station A!
    const showBufAlert = state.isOutOfStockHold && t >= 3.2;
    bufSign.mesh.visible = showBufAlert;
    bufTopMat.emissive.setHex(showBufAlert ? 0xdc2626 : 0x000000);
    bufTopMat.emissiveIntensity = showBufAlert ? 0.35 + 0.25 * Math.sin(t * 7) : 0.0;

    const stATowerMode = state.isOutOfStockHold && t >= 2.7
      ? 'hold'
      : state.delivered || state.completenessTone === 'confirmed'
      ? 'ok'
      : 'busy';
    stAStackLight.setState(stATowerMode, t);

    const isEmpty = state.subWarehouseStock === 'empty';
    subSignOk.mesh.visible = !isEmpty;
    subSignEmpty.mesh.visible = isEmpty;

    if (state.activeRoute === 'direct') {
      directRibbon.mat.opacity = 0.88;
      detourRibbon.mat.opacity = 0.14;
    } else {
      directRibbon.mat.opacity = 0.14;
      detourRibbon.mat.opacity = state.isOutOfStockHold ? 0.28 : 0.88;
    }

    lineRingMat.opacity = state.delivered ? 0.65 + 0.3 * Math.sin(t * 6) : 0.25;

    amrNoArm.update(state.vehicles.noArm, t);
    amrWithUr.update(state.vehicles.withUr, t);
    fixedUrA.update(state.arms.fixedA);
    mobileUr.update(state.arms.mobileUr, state.subQrScan);

    boxGroup.position.set(state.box.pos.x, state.box.pos.y, state.box.pos.z);
    boxGroup.rotation.y = state.box.yaw || 0;

    for (const mesh of bottleMeshes.values()) mesh.visible = false;
    for (const b of state.bottles) {
      let mesh = bottleMeshes.get(b.id);
      if (!mesh) {
        mesh = createBottleMesh(b.sku);
        bottleMeshes.set(b.id, mesh);
        root.add(mesh);
      }
      mesh.visible = b.visible;
      if (b.visible) mesh.position.set(b.pos.x, b.pos.y, b.pos.z);
    }
  }

  return {
    root,
    applyState,
  };
}
