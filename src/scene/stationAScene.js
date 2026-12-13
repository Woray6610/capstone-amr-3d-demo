import * as THREE from 'three';
import {
  STATION_A_COLORS,
  STATION_A_DIMENSIONS,
  STATION_A_POSITIONS,
} from '../config/stationAConfig.js';
import { createBeveledBox } from './environment.js';
import { createTextTexture } from './materials.js';

/**
 * Helper: crisp chamfered square Orange Block (bottom sits at local y = 0).
 */
function createOrangeBlockMesh(size, colorHex) {
  const [w, h, d] = size;
  const c = 0.009;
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

  const bevel = 0.0022;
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
    color: colorHex,
    roughness: 0.30,
    metalness: 0.16,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const g = new THREE.Group();
  g.add(mesh);

  // Subtle top recess accent so square block silhouette reads unmistakably from overhead camera
  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.56, 0.003, d * 0.56),
    new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.45, metalness: 0.15 })
  );
  cap.position.y = h + 0.001;
  g.add(cap);
  return g;
}

/**
 * Helper: crisp annular Blue Ring with center through-hole (bottom sits at local y = 0).
 */
function createBlueRingMesh(size, colorHex) {
  const [w, h, d] = size;
  const outerR = Math.min(w, d) / 2;
  const innerR = outerR * 0.46;

  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const bevel = 0.0022;
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: h - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 28,
  });
  geom.rotateX(-Math.PI / 2);
  geom.translate(0, bevel, 0);

  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.26,
    metalness: 0.22,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const g = new THREE.Group();
  g.add(mesh);
  return g;
}

/**
 * Helper: crisp curved 3D cable tube between waypoints.
 */
function createCableMesh(points, radius, colorHex, emissiveHex = 0x000000, emissiveIntensity = 0) {
  const vecs = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(vecs);
  const geom = new THREE.TubeGeometry(curve, 36, radius, 10, false);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: emissiveHex,
    emissiveIntensity,
    roughness: 0.42,
    metalness: 0.12,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = true;
  return { mesh, curve, mat };
}

/**
 * Helper: crisp flat label plate texture.
 */
function createPlateLabel({ text, width = 0.52, height = 0.12, bg = '#0f1c2e', fg = '#e2e8f0', border = '#334155', font = '700 34px "Noto Sans Thai", Inter, sans-serif' }) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = Math.round((640 * height) / width);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = border;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
  ctx.fillStyle = fg;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
  );
  return mesh;
}

/**
 * Build a compact UR3-proportioned tabletop arm matching ur-workbench.png
 * with distinct visual modes for Part-Pick TCP vs Basket-Lift TCP.
 */
function createUR3Arm(materials) {
  const root = new THREE.Group();
  root.name = 'StationA_UR3';

  const spec = STATION_A_DIMENSIONS.ur3;
  const upperLen = spec.upperLength;
  const foreLen = spec.foreLength;

  const darkJointMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    roughness: 0.36,
    metalness: 0.56,
  });
  const silverTubeMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.24,
    metalness: 0.74,
  });
  const urSkyCapMat = new THREE.MeshStandardMaterial({
    color: 0x5bc0f8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.14,
    roughness: 0.28,
    metalness: 0.28,
  });

  function makeJointDrum(radius, width) {
    const g = new THREE.Group();
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, width, 26),
      darkJointMat
    );
    drum.rotation.z = Math.PI / 2;
    drum.castShadow = true;
    g.add(drum);

    for (const sx of [-1, 1]) {
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.88, radius * 0.96, width * 0.18, 24),
        urSkyCapMat
      );
      cap.rotation.z = Math.PI / 2;
      cap.position.x = sx * (width * 0.54);
      cap.castShadow = true;
      g.add(cap);
    }
    return g;
  }

  function makeLink(radius) {
    const g = new THREE.Group();
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 1.03, 1.0, 22),
      silverTubeMat
    );
    tube.position.y = 0.5;
    tube.castShadow = true;
    g.add(tube);

    // White pneumatic air-line visible on real Lab UR3 photo
    const airLine = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, 0.88, 10),
      materials.white
    );
    airLine.position.set(0, 0.5, radius * 1.28);
    g.add(airLine);

    return g;
  }

  // Tapered aluminum base pedestal bolted to workbench (from ur-workbench.png)
  const basePedestal = new THREE.Group();
  const baseCone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, spec.baseFlangeRadius, spec.baseHeight, 28),
    silverTubeMat
  );
  baseCone.position.y = -spec.baseHeight / 2;
  baseCone.castShadow = true;
  basePedestal.add(baseCone);

  const baseRing = new THREE.Mesh(
    new THREE.CylinderGeometry(spec.baseFlangeRadius + 0.014, spec.baseFlangeRadius + 0.014, 0.016, 28),
    materials.gunmetal
  );
  baseRing.position.y = -spec.baseHeight + 0.008;
  basePedestal.add(baseRing);
  root.add(basePedestal);

  const shoulderJoint = makeJointDrum(0.068, 0.14);
  const elbowJoint = makeJointDrum(0.056, 0.12);
  const wristJoint = makeJointDrum(0.044, 0.10);
  root.add(shoulderJoint, elbowJoint, wristJoint);

  const upperLink = makeLink(0.038);
  const foreLink = makeLink(0.032);
  root.add(upperLink, foreLink);

  // End-effector group with visual distinction between Part-Grip mode & Basket-Lift mode
  const gripperGroup = new THREE.Group();
  const wristNeck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.032, 0.075, 20),
    darkJointMat
  );
  wristNeck.position.y = 0.115;
  wristNeck.castShadow = true;
  gripperGroup.add(wristNeck);

  const toolCollarMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });
  const toolCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.022, 22),
    toolCollarMat
  );
  toolCollar.position.y = 0.074;
  gripperGroup.add(toolCollar);

  const actuatorBar = createBeveledBox(0.052, 0.034, 0.25, 0.012, materials.gunmetal);
  actuatorBar.position.y = 0.046;
  gripperGroup.add(actuatorBar);

  // Two parallel sliding jaws (adjust span dynamically for part vs basket mode)
  const jaws = [-1, 1].map((side) => {
    const jaw = new THREE.Group();
    const finger = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.072, 0.014),
      materials.aluminumLight
    );
    finger.position.set(0, 0.018, side * 0.014);
    finger.castShadow = true;
    jaw.add(finger);

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.032, 0.010),
      materials.amberPad
    );
    pad.position.set(0, 0.0, side * 0.005);
    pad.castShadow = true;
    jaw.add(pad);

    gripperGroup.add(jaw);
    return { jaw, side };
  });

  // Subtle warning ring around toolhead when blocking MiR200 in fault test
  const blockHaloMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const blockHalo = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.11, 28), blockHaloMat);
  blockHalo.rotation.x = -Math.PI / 2;
  blockHalo.position.y = 0.02;
  gripperGroup.add(blockHalo);

  root.add(gripperGroup);

  // Pre-allocated IK vectors
  const vBase = new THREE.Vector3();
  const vGrip = new THREE.Vector3();
  const vWrist = new THREE.Vector3();
  const vDelta = new THREE.Vector3();
  const vAxis = new THREE.Vector3();
  const vBend = new THREE.Vector3();
  const vElbow = new THREE.Vector3();
  const vUp = new THREE.Vector3(0, 1, 0);
  const vRight = new THREE.Vector3();
  const vForward = new THREE.Vector3();
  const vLinkDir = new THREE.Vector3();
  const mBasis = new THREE.Matrix4();
  const qTemp = new THREE.Quaternion();
  const unitX = new THREE.Vector3(1, 0, 0);

  function orientLink(linkObj, start, end, hingeAxis) {
    vLinkDir.subVectors(end, start);
    const len = Math.max(0.001, vLinkDir.length());
    vLinkDir.divideScalar(len);
    vForward.crossVectors(hingeAxis, vLinkDir).normalize();
    mBasis.makeBasis(hingeAxis, vLinkDir, vForward);
    linkObj.position.copy(start);
    linkObj.quaternion.setFromRotationMatrix(mBasis);
    linkObj.scale.set(1, len, 1);
  }

  function setPose(armState, timeSec) {
    const isBasketMode = armState.gripMode === 'basket';
    const wristDrop = isBasketMode ? spec.basketWristDrop : spec.partWristDrop;

    vBase.set(armState.basePos.x, armState.basePos.y, armState.basePos.z);
    vGrip.set(armState.gripPos.x, armState.gripPos.y, armState.gripPos.z);
    vWrist.set(armState.gripPos.x, armState.gripPos.y + wristDrop, armState.gripPos.z);

    vDelta.subVectors(vWrist, vBase);
    const rawDist = vDelta.length();
    const maxDist = upperLen + foreLen - 0.015;
    const minDist = Math.abs(upperLen - foreLen) + 0.03;
    const dist = THREE.MathUtils.clamp(rawDist, minDist, maxDist);

    vAxis.copy(vDelta).divideScalar(rawDist || 1);
    vBend.copy(vUp).addScaledVector(vAxis, -vAxis.y);
    if (vBend.lengthSq() < 1e-6) vBend.set(0, 0, 1);
    else vBend.normalize();

    const reach = (upperLen * upperLen - foreLen * foreLen + dist * dist) / (2 * dist);
    const h = Math.sqrt(Math.max(0, upperLen * upperLen - reach * reach));
    vElbow.copy(vBase).addScaledVector(vAxis, reach).addScaledVector(vBend, h);

    const yaw = Math.atan2(vWrist.x - vBase.x, vWrist.z - vBase.z);
    vRight.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

    basePedestal.position.copy(vBase);
    basePedestal.rotation.y = yaw;

    qTemp.setFromUnitVectors(unitX, vRight);
    shoulderJoint.position.copy(vBase);
    shoulderJoint.quaternion.copy(qTemp);
    elbowJoint.position.copy(vElbow);
    elbowJoint.quaternion.copy(qTemp);
    wristJoint.position.copy(vWrist);
    wristJoint.quaternion.copy(qTemp);

    orientLink(upperLink, vBase, vElbow, vRight);
    orientLink(foreLink, vElbow, vWrist, vRight);

    gripperGroup.position.copy(vGrip);
    gripperGroup.rotation.set(0, armState.gripYaw || 0, 0);

    const openZ = isBasketMode ? spec.basketJawOpen : spec.partJawOpen;
    const closedZ = isBasketMode ? spec.basketJawClosed : spec.partJawClosed;
    const innerZ = THREE.MathUtils.lerp(openZ, closedZ, THREE.MathUtils.clamp(armState.jawClosed, 0, 1));
    for (const { jaw, side } of jaws) {
      jaw.position.z = side * innerZ;
    }

    // Distinct tool collar color: mint/cyan in Basket-Lift mode, amber in Part-Pick mode
    if (armState.blockingMir) {
      toolCollarMat.color.setHex(0xef4444);
      toolCollarMat.emissive.setHex(0xdc2626);
      toolCollarMat.emissiveIntensity = 0.9;
      blockHaloMat.opacity = 0.45 + 0.35 * Math.sin(timeSec * 8);
    } else if (isBasketMode) {
      toolCollarMat.color.setHex(0x22d38a);
      toolCollarMat.emissive.setHex(0x059669);
      toolCollarMat.emissiveIntensity = armState.jawClosed > 0.7 ? 0.85 : 0.35;
      blockHaloMat.opacity = 0;
    } else {
      toolCollarMat.color.setHex(0xf59e0b);
      toolCollarMat.emissive.setHex(0xd97706);
      toolCollarMat.emissiveIntensity = armState.jawClosed > 0.7 ? 0.85 : 0.35;
      blockHaloMat.opacity = 0;
    }
  }

  return { root, setPose };
}

/**
 * Build realistic MiR200 autonomous mobile robot matching mir200.jpg.
 * Front (+X) has recessed optical stereo camera & bumper facing the open departure corridor.
 */
function createMiR200(materials) {
  const root = new THREE.Group();
  root.name = 'StationA_MiR200';

  const L = STATION_A_DIMENSIONS.mir200.length; // 0.92 (along X)
  const W = STATION_A_DIMENSIONS.mir200.width;  // 0.60 (along Z)
  const deckY = STATION_A_DIMENSIONS.mir200.deckY; // 0.36

  const topShellMat = new THREE.MeshStandardMaterial({
    color: STATION_A_COLORS.mirTopShell,
    roughness: 0.36,
    metalness: 0.28,
  });
  const lowerTealMat = new THREE.MeshStandardMaterial({
    color: STATION_A_COLORS.mirLowerTeal,
    roughness: 0.40,
    metalness: 0.32,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: STATION_A_COLORS.mirCyanLed,
    emissive: STATION_A_COLORS.mirCyanLed,
    emissiveIntensity: 0.65,
    roughness: 0.20,
  });

  // 1. Lower slate-teal skirt body (y: 0.055 .. 0.19)
  const lowerBody = createBeveledBox(L * 0.94, 0.135, W * 0.94, 0.06, lowerTealMat);
  lowerBody.position.y = 0.055;
  root.add(lowerBody);

  // 2. Signature glowing wrap-around LED strip (y: 0.19 .. 0.228)
  const ledStrip = createBeveledBox(L * 0.97, 0.038, W * 0.97, 0.045, ledMat);
  ledStrip.position.y = 0.19;
  root.add(ledStrip);

  // 3. Dark charcoal-grey MiR200 upper deck shell (y: 0.225 .. 0.360 exact!)
  const upperShell = createBeveledBox(L, deckY - 0.225, W, 0.065, topShellMat);
  upperShell.position.y = 0.225;
  root.add(upperShell);

  // Flat rubberized cargo seating pad on top deck (exact top at y = deckY = 0.36)
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(STATION_A_DIMENSIONS.basket.length + 0.06, 0.004, STATION_A_DIMENSIONS.basket.width + 0.06),
    materials.navyDark
  );
  pad.position.set(0, deckY + 0.002, 0);
  pad.receiveShadow = true;
  root.add(pad);

  // Low-profile corner basket seating stops (keep basket aligned without blocking side sensor beam!)
  const bw = STATION_A_DIMENSIONS.basket.length + 0.02;
  const bd = STATION_A_DIMENSIONS.basket.width + 0.02;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const stop = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.014, 0.012), materials.gunmetal);
      stop.position.set(sx * (bw / 2 - 0.022), deckY + 0.007, sz * (bd / 2 + 0.006));
      root.add(stop);
    }
  }

  // 4. Front (+X) recessed stereo optical panel (clearly marks forward driving nose!)
  const frontRecess = createBeveledBox(0.05, 0.105, 0.26, 0.015, materials.sensorGlass);
  frontRecess.position.set(L / 2 - 0.012, 0.085, 0);
  root.add(frontRecess);

  for (const sz of [-0.065, 0.065]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.024, 0.028), materials.white);
    lens.position.set(L / 2 + 0.012, 0.135, sz);
    root.add(lens);
  }

  // Front direction arrow chevron on top front lip
  const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.006, 0.22), ledMat);
  noseStripe.position.set(L / 2 - 0.06, deckY + 0.003, 0);
  root.add(noseStripe);

  // 5. Corner diagonal safety LiDAR scanner domes (front-right & rear-left like real MiR200)
  for (const [sx, sz] of [[1, 1], [-1, -1]]) {
    const lidar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.062, 20), materials.sensorGlass);
    lidar.position.set(sx * (L / 2 - 0.045), 0.175, sz * (W / 2 - 0.045));
    root.add(lidar);
  }

  // 6. Center drive wheels + corner swivel casters
  const wheels = [];
  for (const sz of [-1, 1]) {
    const driveWheel = new THREE.Group();
    driveWheel.position.set(0, 0.072, sz * (W / 2 - 0.032));
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.044, 22), materials.rubber);
    tire.rotation.x = Math.PI / 2;
    tire.castShadow = true;
    driveWheel.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.048, 16), materials.aluminumLight);
    hub.rotation.x = Math.PI / 2;
    driveWheel.add(hub);
    root.add(driveWheel);
    wheels.push(driveWheel);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 16), materials.rubber);
      caster.rotation.x = Math.PI / 2;
      caster.position.set(sx * (L / 2 - 0.11), 0.042, sz * (W / 2 - 0.07));
      root.add(caster);
    }
  }

  // 7. Side "MiR200" branding plaque on both sides (+Z and -Z)
  const mirTex = createTextTexture({
    text: 'MiR200',
    width: 320,
    height: 96,
    fg: '#e2e8f0',
    font: '800 58px Inter, system-ui, sans-serif',
  });
  const mirBadgeMat = new THREE.MeshBasicMaterial({ map: mirTex, transparent: true });
  for (const sz of [-1, 1]) {
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.095), mirBadgeMat);
    badge.position.set(-0.12, 0.292, sz * (W / 2 + 0.004));
    if (sz < 0) badge.rotation.y = Math.PI;
    root.add(badge);
  }

  function update(mirState, timeSec) {
    root.position.set(mirState.x, mirState.y, mirState.z);
    root.rotation.y = mirState.yaw || 0;

    const wheelRot = -(mirState.distance || 0) / 0.072;
    for (const w of wheels) {
      w.rotation.z = wheelRot;
    }

    if (mirState.statusLabel.includes('ค้างจอด')) {
      ledMat.color.setHex(0xef4444);
      ledMat.emissive.setHex(0xdc2626);
      ledMat.emissiveIntensity = 0.55 + 0.4 * Math.sin(timeSec * 7);
    } else if (mirState.moving || mirState.canDepart) {
      ledMat.color.setHex(0x22d38a);
      ledMat.emissive.setHex(0x10b981);
      ledMat.emissiveIntensity = 0.8;
    } else {
      ledMat.color.setHex(STATION_A_COLORS.mirCyanLed);
      ledMat.emissive.setHex(STATION_A_COLORS.mirCyanLed);
      ledMat.emissiveIntensity = 0.55;
    }
  }

  return { root, update };
}

/**
 * Build Station A solid-walled open-top basket:
 * - Solid opaque walls & reinforced top rim (y = 0 .. 0.16m) so side Photoelectric Sensor hits solid wall
 * - Open top with 3 separated recessed interior pads (P1, P2, P3) for 100% unobstructed overhead QC view
 * - Side lift lugs at y = 0.165m showing the dedicated basket-grip point
 */
function createStationABasket(materials) {
  const root = new THREE.Group();
  root.name = 'StationA_Basket';

  const L = STATION_A_DIMENSIONS.basket.length;       // 0.34
  const W = STATION_A_DIMENSIONS.basket.width;        // 0.25
  const H = STATION_A_DIMENSIONS.basket.wallHeight;   // 0.16
  const floorT = STATION_A_DIMENSIONS.basket.floorThickness; // 0.018
  const wallT = 0.014;

  const wallMat = new THREE.MeshStandardMaterial({
    color: STATION_A_COLORS.basketMint,
    roughness: 0.34,
    metalness: 0.10,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: STATION_A_COLORS.basketMintDark,
    roughness: 0.38,
    metalness: 0.14,
  });

  // 1. Solid base floor (top at y = floorT = 0.018)
  const floorMesh = createBeveledBox(L, floorT, W, 0.012, rimMat);
  floorMesh.position.y = 0;
  root.add(floorMesh);

  // Dark inner anti-slip tray liner for crisp contrast under overhead QC camera
  const liner = new THREE.Mesh(
    new THREE.BoxGeometry(L - wallT * 2 - 0.008, 0.003, W - wallT * 2 - 0.008),
    materials.navyDark
  );
  liner.position.y = floorT - 0.001;
  liner.receiveShadow = true;
  root.add(liner);

  // 2. Solid opaque 4 perimeter walls (target surface for Photoelectric Sensor!)
  for (const sz of [-1, 1]) {
    const longWall = new THREE.Mesh(new THREE.BoxGeometry(L, H, wallT), wallMat);
    longWall.position.set(0, H / 2, sz * (W / 2 - wallT / 2));
    longWall.castShadow = true;
    longWall.receiveShadow = true;
    root.add(longWall);

    // Reinforced solid top rim band (sensor target band)
    const topRim = new THREE.Mesh(new THREE.BoxGeometry(L + 0.008, 0.026, wallT + 0.008), rimMat);
    topRim.position.set(0, H - 0.013, sz * (W / 2 - wallT / 2));
    topRim.castShadow = true;
    root.add(topRim);
  }
  for (const sx of [-1, 1]) {
    const shortWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, H, W - wallT * 2), wallMat);
    shortWall.position.set(sx * (L / 2 - wallT / 2), H / 2, 0);
    shortWall.castShadow = true;
    shortWall.receiveShadow = true;
    root.add(shortWall);

    const shortRim = new THREE.Mesh(new THREE.BoxGeometry(wallT + 0.008, 0.026, W + 0.008), rimMat);
    shortRim.position.set(sx * (L / 2 - wallT / 2), H - 0.013, 0);
    shortRim.castShadow = true;
    root.add(shortRim);
  }

  // 3. Dedicated basket-lift grip tabs on front & back upper rim (distinct from part-pick grip!)
  for (const sz of [-1, 1]) {
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.024, 0.016), materials.amberPad);
    tab.position.set(0, STATION_A_DIMENSIONS.basket.gripHeight - 0.006, sz * (W / 2 + 0.002));
    root.add(tab);
  }

  // 4. Three separated interior slot target pads (P1, P2, P3) inside the open basket
  const slotBorderMats = {};
  for (const [slotId, local] of Object.entries(STATION_A_POSITIONS.basketPartSlotsLocal)) {
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    const padBorder = new THREE.Mesh(new THREE.RingGeometry(0.032, 0.038, 24), ringMat);
    padBorder.rotation.x = -Math.PI / 2;
    padBorder.position.set(local.x, floorT + 0.002, local.z);
    root.add(padBorder);
    slotBorderMats[slotId] = ringMat;
  }

  return { root, slotBorderMats };
}

/**
 * Build Advantech WISE-4012 wireless I/O module matching wise4012.png
 * (circular dark-slate housing, cyan circular accent ring, off-center grey-white antenna, green terminal block).
 */
function createWise4012(materials) {
  const root = new THREE.Group();
  root.name = 'StationA_WISE4012';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: STATION_A_COLORS.wiseSlate,
    roughness: 0.38,
    metalness: 0.25,
  });
  const cyanRingMat = new THREE.MeshStandardMaterial({
    color: STATION_A_COLORS.wiseRingCyan,
    emissive: 0x0284c7,
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });

  // Main circular disk housing (oriented facing +X so visible from Oblique & Side views)
  const disk = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.046, 32), bodyMat);
  disk.rotation.z = Math.PI / 2;
  disk.castShadow = true;
  root.add(disk);

  // Signature cyan bezel ring on outer face (+X)
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.005, 12, 32), cyanRingMat);
  bezel.rotation.y = Math.PI / 2;
  bezel.position.x = 0.024;
  root.add(bezel);

  // Faceplate with "ADVANTECH WISE-4012" text
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 256;
  faceCanvas.height = 256;
  const ctx = faceCanvas.getContext('2d');
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f2942';
  ctx.fillRect(58, 66, 140, 28);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 18px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ADVANTECH', 128, 86);
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 22px Inter, sans-serif';
  ctx.fillText('WISE-4012', 128, 122);
  ctx.font = '600 14px monospace';
  ctx.fillStyle = '#334155';
  ctx.fillText('DI/DO Wi-Fi', 128, 152);
  ctx.fillText('SENSOR INPUT', 128, 174);

  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  const faceMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.056, 30),
    new THREE.MeshBasicMaterial({ map: faceTex })
  );
  faceMesh.rotation.y = Math.PI / 2;
  faceMesh.position.x = 0.0245;
  root.add(faceMesh);

  // Off-center vertical grey-white Wi-Fi antenna on top
  const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.024, 16), bodyMat);
  antBase.position.set(0, 0.072, -0.028);
  root.add(antBase);

  const antMast = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.095, 16), materials.porcelain);
  antMast.position.set(0, 0.132, -0.028);
  antMast.castShadow = true;
  root.add(antMast);

  // Bottom terminal housing + green screw terminal block
  const lowerBlock = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.045, 0.095), bodyMat);
  lowerBlock.position.set(0, -0.068, 0);
  root.add(lowerBlock);

  const greenTerminal = new THREE.Mesh(
    new THREE.BoxGeometry(0.046, 0.020, 0.092),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.45 })
  );
  greenTerminal.position.set(0, -0.094, 0);
  root.add(greenTerminal);

  // Live DI status LED on side
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    emissive: 0x000000,
    emissiveIntensity: 0.1,
    roughness: 0.2,
  });
  const statusLed = new THREE.Mesh(new THREE.SphereGeometry(0.010, 14, 14), ledMat);
  statusLed.position.set(0.027, 0.018, 0.038);
  root.add(statusLed);

  return { root, ledMat };
}

/**
 * Build the complete dedicated Station A 3D scene module.
 */
export function buildStationAScene(materials) {
  const root = new THREE.Group();
  root.name = 'StationA_SceneRoot';
  root.visible = false;

  const T = STATION_A_DIMENSIONS.table;
  const P = STATION_A_POSITIONS;
  const D = STATION_A_DIMENSIONS;

  // -------------------------------------------------------------------------
  // 1. Dedicated Studio Floor Plinth & MiR200 Open Departure Corridor
  // -------------------------------------------------------------------------
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 140),
    materials.backdrop
  );
  backdrop.rotation.x = -Math.PI / 2;
  backdrop.position.y = -0.26;
  backdrop.receiveShadow = true;
  root.add(backdrop);

  const plinth = createBeveledBox(8.2, 0.24, 4.8, 0.14, materials.navy);
  plinth.position.set(0.9, -0.24, -0.45);
  root.add(plinth);

  const floorDeck = createBeveledBox(8.0, 0.04, 4.6, 0.10, materials.floor);
  floorDeck.position.set(0.9, -0.038, -0.45);
  floorDeck.castShadow = false;
  root.add(floorDeck);

  // Subtle lab floor grid lines
  for (let x = -2.5; x <= 4.5; x += 0.5) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.002, 4.3), materials.floorGrid);
    line.position.set(x, 0.002, -0.45);
    root.add(line);
  }
  for (let z = -2.5; z <= 1.5; z += 0.5) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.002, 0.008), materials.floorGrid);
    line.position.set(0.9, 0.002, z);
    root.add(line);
  }

  // Open Departure Corridor behind UR table (Z = -1.14, heading +X)
  const aisleMat = new THREE.MeshStandardMaterial({
    color: 0x16293f,
    roughness: 0.55,
    metalness: 0.15,
  });
  const aisleStrip = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.006, 0.86), aisleMat);
  aisleStrip.position.set(1.55, 0.004, P.mirDock.z);
  aisleStrip.receiveShadow = true;
  root.add(aisleStrip);

  // Side lane guide rails painted on floor
  for (const sz of [-0.43, 0.43]) {
    const border = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.008, 0.025), materials.cyan);
    border.position.set(1.55, 0.005, P.mirDock.z + sz);
    root.add(border);
  }

  // Glowing +X directional chevrons along the open departure lane
  const chevronShape = new THREE.Shape();
  chevronShape.moveTo(-0.08, -0.13);
  chevronShape.lineTo(0.04, -0.13);
  chevronShape.lineTo(0.14, 0);
  chevronShape.lineTo(0.04, 0.13);
  chevronShape.lineTo(-0.08, 0.13);
  chevronShape.lineTo(0.02, 0);
  chevronShape.closePath();
  const chevronGeom = new THREE.ShapeGeometry(chevronShape);
  chevronGeom.rotateX(-Math.PI / 2);

  for (let cx = 0.85; cx <= 3.65; cx += 0.65) {
    const chev = new THREE.Mesh(chevronGeom, materials.cyan);
    chev.position.set(cx, 0.009, P.mirDock.z);
    root.add(chev);
  }

  // MiR200 Dock Pad outline behind UR
  const dockPad = new THREE.Mesh(
    new THREE.BoxGeometry(D.mir200.length + 0.16, 0.008, D.mir200.width + 0.14),
    new THREE.MeshStandardMaterial({ color: 0x102a43, roughness: 0.45 })
  );
  dockPad.position.set(P.mirDock.x, 0.006, P.mirDock.z);
  root.add(dockPad);

  const dockLabel = createPlateLabel({
    text: 'จุดจอด MiR200 (ด้านหลัง UR · ทางออก +X · รอวัดใน Lab)',
    width: 1.55,
    height: 0.18,
    bg: '#0c1a2c',
    fg: '#7dd3fc',
    border: '#0284c7',
    font: '700 28px "Noto Sans Thai", Inter, sans-serif',
  });
  dockLabel.rotation.x = -Math.PI / 2;
  dockLabel.position.set(0.35, 0.011, P.mirDock.z - 0.92);
  root.add(dockLabel);

  // -------------------------------------------------------------------------
  // 2. Aluminum T-Slot Profile Workbench (matching ur-workbench.png)
  // -------------------------------------------------------------------------
  const tableGroup = new THREE.Group();
  const tHalfW = T.width / 2;
  const tHalfD = T.depth / 2;
  const legH = T.topY - T.topThickness;

  // Four 40x40 extruded silver aluminum legs + leveling feet
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lx = sx * (tHalfW - 0.05);
      const lz = T.centerZ + sz * (tHalfD - 0.05);

      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(T.legSize, legH, T.legSize),
        materials.aluminumLight
      );
      leg.position.set(lx, legH / 2, lz);
      leg.castShadow = true;
      leg.receiveShadow = true;
      tableGroup.add(leg);

      // Dark T-slot groove lines on leg faces
      const groove = new THREE.Mesh(
        new THREE.BoxGeometry(T.legSize + 0.003, legH - 0.04, 0.008),
        materials.gunmetal
      );
      groove.position.set(lx, legH / 2, lz);
      tableGroup.add(groove);

      // Circular rubber leveling foot
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.022, 16), materials.rubber);
      foot.position.set(lx, 0.011, lz);
      tableGroup.add(foot);
    }
  }

  // Horizontal aluminum perimeter apron beams + lower equipment shelf rails
  for (const sz of [-1, 1]) {
    const beamX = new THREE.Mesh(
      new THREE.BoxGeometry(T.width - 0.1, 0.042, 0.042),
      materials.aluminumLight
    );
    beamX.position.set(0, legH - 0.022, T.centerZ + sz * (tHalfD - 0.05));
    beamX.castShadow = true;
    tableGroup.add(beamX);
  }
  for (const sx of [-1, 1]) {
    const beamZ = new THREE.Mesh(
      new THREE.BoxGeometry(0.042, 0.042, T.depth - 0.1),
      materials.aluminumLight
    );
    beamZ.position.set(sx * (tHalfW - 0.05), legH - 0.022, T.centerZ);
    beamZ.castShadow = true;
    tableGroup.add(beamZ);
  }

  // Grooved aluminum T-slot tabletop slab (exact top at y = T.topY = 0.78)
  const tabletop = createBeveledBox(T.width, T.topThickness, T.depth, 0.014, materials.aluminumLight);
  tabletop.position.set(0, T.topY - T.topThickness, T.centerZ);
  tableGroup.add(tabletop);

  // Extruded T-slot dark grooves running along X across the tabletop (signature look of ur-workbench.png!)
  for (let gz = T.centerZ - tHalfD + 0.06; gz <= T.centerZ + tHalfD - 0.05; gz += 0.055) {
    const slotLine = new THREE.Mesh(
      new THREE.BoxGeometry(T.width - 0.04, 0.002, 0.007),
      materials.gunmetal
    );
    slotLine.position.set(0, T.topY + 0.001, gz);
    tableGroup.add(slotLine);
  }

  root.add(tableGroup);

  // -------------------------------------------------------------------------
  // 3. Three Tabletop Zones (Left: Empty Basket | Center: QC Fixture | Right: Trays)
  // -------------------------------------------------------------------------

  // 3A. LEFT ZONE (-X): Empty Basket Staging Pad
  const leftPad = new THREE.Mesh(
    new THREE.BoxGeometry(D.basket.length + 0.07, 0.005, D.basket.width + 0.07),
    new THREE.MeshStandardMaterial({ color: 0x13263a, roughness: 0.5 })
  );
  leftPad.position.set(P.emptyBasketSlot.x, T.topY + 0.0025, P.emptyBasketSlot.z);
  leftPad.receiveShadow = true;
  root.add(leftPad);

  // Subtle corner guide ticks for empty basket repeat pickup
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.009, 0.012), materials.mint);
      tick.position.set(
        P.emptyBasketSlot.x + sx * (D.basket.length / 2 + 0.01),
        T.topY + 0.006,
        P.emptyBasketSlot.z + sz * (D.basket.width / 2 + 0.018)
      );
      root.add(tick);
    }
  }

  const leftLabel = createPlateLabel({
    text: 'ซ้าย · ช่องพักตะกร้าเปล่า',
    width: 0.44,
    height: 0.082,
    bg: '#0d1b2a',
    fg: '#6ee7b7',
    border: '#10b981',
    font: '700 38px "Noto Sans Thai", Inter, sans-serif',
  });
  leftLabel.rotation.x = -Math.PI / 2;
  leftLabel.position.set(P.emptyBasketSlot.x, T.topY + 0.006, P.emptyBasketSlot.z + 0.22);
  root.add(leftLabel);

  // 3B. CENTER ZONE (X = 0): Kitting & QC Fixture Jig under Overhead Camera
  const centerPad = new THREE.Mesh(
    new THREE.BoxGeometry(D.basket.length + 0.09, 0.006, D.basket.width + 0.09),
    new THREE.MeshStandardMaterial({ color: 0x0f1f33, roughness: 0.45 })
  );
  centerPad.position.set(P.qcFixtureCenter.x, T.topY + 0.003, P.qcFixtureCenter.z);
  centerPad.receiveShadow = true;
  root.add(centerPad);

  // Corner physical fixture L-guides (guarantee repeatable camera framing)
  const fxW = D.basket.length + 0.016;
  const fxD = D.basket.width + 0.016;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const g1 = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.024, 0.014), materials.gunmetal);
      g1.position.set(
        P.qcFixtureCenter.x + sx * (fxW / 2 - 0.022),
        T.topY + 0.012,
        P.qcFixtureCenter.z + sz * (fxD / 2 + 0.007)
      );
      root.add(g1);
      const g2 = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.024, 0.055), materials.gunmetal);
      g2.position.set(
        P.qcFixtureCenter.x + sx * (fxW / 2 + 0.007),
        T.topY + 0.012,
        P.qcFixtureCenter.z + sz * (fxD / 2 - 0.022)
      );
      root.add(g2);
    }
  }

  // Illuminated QC status frame around center fixture (changes color: cyan scan / mint PASS / red HOLD)
  const qcFrameMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const qcFrameGroup = new THREE.Group();
  for (const sz of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(D.basket.length + 0.11, 0.008, 0.012), qcFrameMat);
    bar.position.set(P.qcFixtureCenter.x, T.topY + 0.006, P.qcFixtureCenter.z + sz * (D.basket.width / 2 + 0.05));
    qcFrameGroup.add(bar);
  }
  for (const sx of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.008, D.basket.width + 0.11), qcFrameMat);
    bar.position.set(P.qcFixtureCenter.x + sx * (D.basket.length / 2 + 0.05), T.topY + 0.006, P.qcFixtureCenter.z);
    qcFrameGroup.add(bar);
  }
  root.add(qcFrameGroup);

  const centerLabel = createPlateLabel({
    text: 'กลาง · แท่นจัดชุด & กล้อง QC',
    width: 0.48,
    height: 0.082,
    bg: '#0d1b2a',
    fg: '#7dd3fc',
    border: '#38bdf8',
    font: '700 36px "Noto Sans Thai", Inter, sans-serif',
  });
  centerLabel.rotation.x = -Math.PI / 2;
  centerLabel.position.set(P.qcFixtureCenter.x, T.topY + 0.006, P.qcFixtureCenter.z + 0.22);
  root.add(centerLabel);

  // 3C. RIGHT ZONE (+X): Separate Compartmentalized Trays (Orange Blocks & Blue Rings)
  function buildDividedTray(centerPos, w, d, cells, accentHex, labelText, labelOffsetZ) {
    const trayGroup = new THREE.Group();
    const base = createBeveledBox(w, 0.014, d, 0.012, materials.navyDark);
    base.position.set(centerPos.x, T.topY, centerPos.z);
    trayGroup.add(base);

    const accentMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.18,
      roughness: 0.35,
    });
    // Perimeter lip around tray
    for (const sz of [-1, 1]) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.018, 0.010), accentMat);
      lip.position.set(centerPos.x, T.topY + 0.014, centerPos.z + sz * (d / 2 - 0.005));
      trayGroup.add(lip);
    }
    for (const sx of [-1, 1]) {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.018, d), accentMat);
      lip.position.set(centerPos.x + sx * (w / 2 - 0.005), T.topY + 0.014, centerPos.z);
      trayGroup.add(lip);
    }

    // Individual cell outline frames for each separated part pocket
    for (const cell of cells) {
      const cellOutline = new THREE.Mesh(
        new THREE.BoxGeometry(0.082, 0.003, 0.082),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
      );
      cellOutline.position.set(cell.x, cell.y + 0.001, cell.z);
      trayGroup.add(cellOutline);
    }

    const lbl = createPlateLabel({
      text: labelText,
      width: 0.34,
      height: 0.070,
      bg: '#0d1b2a',
      fg: '#f8fafc',
      border: '#' + accentHex.toString(16).padStart(6, '0'),
      font: '700 36px "Noto Sans Thai", Inter, sans-serif',
    });
    lbl.rotation.x = -Math.PI / 2;
    lbl.position.set(centerPos.x, T.topY + 0.006, centerPos.z + labelOffsetZ);
    trayGroup.add(lbl);

    root.add(trayGroup);
  }

  buildDividedTray(
    P.blockTrayCenter,
    0.26,
    0.26,
    P.blockTrayCells,
    STATION_A_COLORS.orangeBlock,
    'ถาดบล็อกส้ม',
    0.18
  );
  buildDividedTray(
    P.ringTrayCenter,
    0.13,
    0.30,
    P.ringTrayCells,
    STATION_A_COLORS.blueRing,
    'ถาดแหวนฟ้า',
    -0.20
  );

  // -------------------------------------------------------------------------
  // 4. Overhead QC Camera Mast + FOV Cone + Cable to Router (station-a-layout.png)
  // -------------------------------------------------------------------------
  const camMastH = P.cameraHead.y - P.cameraMastBase.y;
  const mastPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.022, camMastH, 18),
    new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.38, metalness: 0.35 })
  );
  mastPole.position.set(P.cameraMastBase.x, P.cameraMastBase.y + camMastH / 2, P.cameraMastBase.z);
  mastPole.castShadow = true;
  root.add(mastPole);

  const mastFoot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.018, 0.08), materials.gunmetal);
  mastFoot.position.set(P.cameraMastBase.x, T.topY + 0.009, P.cameraMastBase.z);
  root.add(mastFoot);

  // Horizontal cantilever boom from mast top -> overhead camera head
  const boomVec = new THREE.Vector3(
    P.cameraHead.x - P.cameraMastBase.x,
    0,
    P.cameraHead.z - P.cameraMastBase.z
  );
  const boomLen = boomVec.length();
  const boom = new THREE.Mesh(new THREE.BoxGeometry(boomLen, 0.028, 0.028), materials.aluminum);
  boom.position.set(
    (P.cameraMastBase.x + P.cameraHead.x) / 2,
    P.cameraHead.y + 0.02,
    (P.cameraMastBase.z + P.cameraHead.z) / 2
  );
  boom.rotation.y = -Math.atan2(boomVec.z, boomVec.x);
  boom.castShadow = true;
  root.add(boom);

  // Overhead vision camera body pointing straight down (-Y)
  const camHeadGroup = new THREE.Group();
  camHeadGroup.position.set(P.cameraHead.x, P.cameraHead.y, P.cameraHead.z);
  const camBody = createBeveledBox(0.11, 0.068, 0.09, 0.012, new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    roughness: 0.35,
    metalness: 0.25,
  }));
  camBody.position.y = -0.04;
  camHeadGroup.add(camBody);

  const camLens = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.028, 22), materials.sensorGlass);
  camLens.position.y = -0.052;
  camHeadGroup.add(camLens);

  const camLedMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.5,
  });
  const camLed = new THREE.Mesh(new THREE.SphereGeometry(0.010, 12, 12), camLedMat);
  camLed.position.set(0.042, -0.01, 0.046);
  camHeadGroup.add(camLed);
  root.add(camHeadGroup);

  // Translucent Overhead QC Camera FOV Pyramid (down to Center QC Fixture)
  const fovHeight = P.cameraHead.y - 0.06 - (T.topY + 0.04);
  const fovMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const fovCone = new THREE.Mesh(new THREE.ConeGeometry(0.26, fovHeight, 4, 1, true), fovMat);
  fovCone.rotation.y = Math.PI / 4;
  fovCone.position.set(P.qcFixtureCenter.x, T.topY + 0.04 + fovHeight / 2, P.qcFixtureCenter.z);
  root.add(fovCone);

  // Animated horizontal QC scan bar inside FOV
  const scanBarMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const scanBar = new THREE.Mesh(
    new THREE.PlaneGeometry(D.basket.length + 0.04, 0.028),
    scanBarMat
  );
  scanBar.rotation.x = -Math.PI / 2;
  scanBar.position.set(P.qcFixtureCenter.x, T.topY + D.basket.wallHeight + 0.03, P.qcFixtureCenter.z);
  root.add(scanBar);

  // Green camera cable running down the mast & under table to Router (per station-a-layout.png)
  const camCable = createCableMesh(
    [
      [P.cameraMastBase.x, P.cameraHead.y - 0.03, P.cameraMastBase.z],
      [P.cameraMastBase.x - 0.04, 1.05, P.cameraMastBase.z + 0.03],
      [P.cameraMastBase.x - 0.03, 0.42, P.cameraMastBase.z + 0.02],
      [-0.12, 0.04, 0.36],
      [P.routerBox.x - 0.12, 0.03, P.routerBox.z + 0.06],
      [P.routerBox.x, 0.04, P.routerBox.z],
    ],
    0.0055,
    STATION_A_COLORS.cableCameraGreen
  );
  root.add(camCable.mesh);

  // -------------------------------------------------------------------------
  // 5. Under-Table UR Controller Box + Linksys Router + Teach Pendant (Lab Photos)
  // -------------------------------------------------------------------------
  const ctrlGroup = new THREE.Group();
  ctrlGroup.position.set(P.controllerBox.x, P.controllerBox.y, P.controllerBox.z);

  const ctrlMat = new THREE.MeshStandardMaterial({ color: 0x3f4752, roughness: 0.46, metalness: 0.42 });
  const ctrlBody = createBeveledBox(0.42, 0.36, 0.28, 0.016, ctrlMat);
  ctrlBody.position.y = 0.02;
  ctrlGroup.add(ctrlBody);

  // Top carry handle matching ur-controller-router.jpg
  const ctrlHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.022, 0.032), materials.rubber);
  ctrlHandle.position.set(0, 0.405, 0);
  ctrlGroup.add(ctrlHandle);
  for (const sx of [-0.055, 0.055]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.03, 0.032), materials.rubber);
    post.position.set(sx, 0.388, 0);
    ctrlGroup.add(post);
  }

  // Silver inner panel ("UNIVERSAL ROBOTS") + green I/O blocks visible on front face (+Z)
  const ctrlFaceCanvas = document.createElement('canvas');
  ctrlFaceCanvas.width = 512;
  ctrlFaceCanvas.height = 384;
  const cctx = ctrlFaceCanvas.getContext('2d');
  cctx.fillStyle = '#272f3a';
  cctx.fillRect(0, 0, 512, 384);
  cctx.fillStyle = '#cbd5e1';
  cctx.fillRect(16, 20, 224, 128);
  cctx.fillStyle = '#94a3b8';
  cctx.fillRect(256, 20, 240, 175);
  cctx.fillStyle = '#0f172a';
  cctx.font = '800 22px Inter, sans-serif';
  cctx.fillText('UNIVERSAL ROBOTS', 28, 56);
  // Yellow + Green I/O terminal strips
  cctx.fillStyle = '#facc15';
  for (let i = 0; i < 6; i++) cctx.fillRect(28 + i * 24, 80, 12, 52);
  cctx.fillStyle = '#22c55e';
  for (let i = 0; i < 9; i++) cctx.fillRect(58 + i * 20, 165, 14, 38);
  // Ethernet & USB label
  cctx.fillStyle = '#1e293b';
  cctx.font = '700 16px monospace';
  cctx.fillText('ETHERNET / MODBUS', 274, 154);

  const ctrlFaceTex = new THREE.CanvasTexture(ctrlFaceCanvas);
  ctrlFaceTex.colorSpace = THREE.SRGBColorSpace;
  const ctrlFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.37, 0.29),
    new THREE.MeshBasicMaterial({ map: ctrlFaceTex })
  );
  ctrlFace.position.set(0, 0.20, 0.142);
  ctrlGroup.add(ctrlFace);

  // Slightly ajar hinged door on right side (matching ur-controller-router.jpg)
  const ctrlDoor = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.33, 0.36), ctrlMat);
  ctrlDoor.position.set(0.24, 0.20, 0.27);
  ctrlDoor.rotation.y = 0.28;
  ctrlDoor.castShadow = true;
  ctrlGroup.add(ctrlDoor);
  root.add(ctrlGroup);

  // Black 4-Antenna Linksys EA8300 Wi-Fi Router beside Controller
  const routerGroup = new THREE.Group();
  routerGroup.position.set(P.routerBox.x, P.routerBox.y, P.routerBox.z);
  const routerBody = createBeveledBox(0.22, 0.044, 0.17, 0.018, materials.rubber);
  routerBody.position.y = 0.008;
  routerGroup.add(routerBody);
  const routerTopBadge = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.006, 0.095), materials.sensorGlass);
  routerTopBadge.position.set(0, 0.053, 0);
  routerGroup.add(routerTopBadge);
  for (const [ax, az] of [[-0.095, -0.06], [0.095, -0.06], [-0.095, 0.055], [0.095, 0.055]]) {
    const ant = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.145, 0.018), materials.rubber);
    ant.position.set(ax, 0.095, az);
    ant.castShadow = true;
    routerGroup.add(ant);
  }
  const routerLed = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 10), materials.greenLed);
  routerLed.position.set(0, 0.032, 0.088);
  routerGroup.add(routerLed);
  root.add(routerGroup);

  // Blue Ethernet Cable: UR Controller -> Linksys Router (matching ur-controller-router.jpg)
  const ethCable = createCableMesh(
    [
      [P.controllerBox.x + 0.08, 0.14, P.controllerBox.z + 0.14],
      [P.controllerBox.x + 0.18, 0.07, P.controllerBox.z + 0.22],
      [P.routerBox.x - 0.06, 0.04, P.routerBox.z - 0.04],
      [P.routerBox.x, 0.03, P.routerBox.z],
    ],
    0.0055,
    STATION_A_COLORS.cableEthernetBlue
  );
  root.add(ethCable.mesh);

  // Subtle Teach Pendant docked on front-left table leg (nod to ur-workbench.png)
  const pendant = createBeveledBox(0.22, 0.022, 0.15, 0.012, materials.porcelain);
  pendant.position.set(-0.78, 0.60, 0.44);
  pendant.rotation.set(0.85, 0.25, 0);
  root.add(pendant);
  const pendantEstop = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.016, 16), materials.redButton);
  pendantEstop.position.set(-0.71, 0.635, 0.465);
  root.add(pendantEstop);

  // -------------------------------------------------------------------------
  // 6. Advantech WISE-4012 + Photoelectric Sensor Stand + Signal Reference Line
  // -------------------------------------------------------------------------
  const wise4012 = createWise4012(materials);
  wise4012.root.position.set(P.wise4012.x, P.wise4012.y, P.wise4012.z);
  root.add(wise4012.root);

  // Mounting bracket attaching WISE-4012 to workbench rear-right leg
  const wiseBracket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.04), materials.gunmetal);
  wiseBracket.position.set(P.wise4012.x - 0.045, P.wise4012.y, P.wise4012.z);
  root.add(wiseBracket);

  // Symbolic Photoelectric Sensor Stand beside MiR200 dock (clear of +X exit corridor)
  const sensorStandGroup = new THREE.Group();
  const sX = P.photoSensorStand.x;
  const sZ = P.photoSensorStand.z;
  const beamY = P.photoSensorBeamY; // 0.45m (+9cm above MiR200 deck 0.36m)

  const standBase = createBeveledBox(0.18, 0.024, 0.18, 0.015, materials.gunmetal);
  standBase.position.set(sX, 0, sZ);
  sensorStandGroup.add(standBase);

  const standPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.018, beamY + 0.06, 18),
    materials.aluminum
  );
  standPost.position.set(sX, (beamY + 0.06) / 2, sZ);
  standPost.castShadow = true;
  sensorStandGroup.add(standPost);

  // Industrial rectangular photoelectric sensor housing pointing in +Z toward basket wall
  const sensorHead = createBeveledBox(0.052, 0.066, 0.078, 0.008, materials.navyDark);
  sensorHead.position.set(sX, beamY - 0.033, sZ + 0.026);
  sensorStandGroup.add(sensorHead);

  const sensorLens = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 18), materials.sensorGlass);
  sensorLens.rotation.x = Math.PI / 2;
  sensorLens.position.set(sX, beamY, sZ + 0.066);
  sensorStandGroup.add(sensorLens);

  const sensorLedMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.65,
  });
  const sensorLed = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 12), sensorLedMat);
  sensorLed.position.set(sX, beamY + 0.036, sZ + 0.026);
  sensorStandGroup.add(sensorLed);

  // Height reference tick on sensor post showing +9cm clearance above MiR200 deck
  const deckTick = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.006, 0.06), materials.cyan);
  deckTick.position.set(sX, D.mir200.deckY, sZ);
  sensorStandGroup.add(deckTick);

  // Symbolic label plate on sensor stand ("Photoelectric Sensor · รอวัดใน Lab")
  const sensorLabel = createPlateLabel({
    text: 'Photoelectric Sensor (รอวัดใน Lab)',
    width: 0.62,
    height: 0.11,
    bg: '#1c1215',
    fg: '#fda4af',
    border: '#e11d48',
    font: '700 32px "Noto Sans Thai", Inter, sans-serif',
  });
  sensorLabel.position.set(sX, beamY + 0.16, sZ);
  sensorLabel.rotation.y = Math.PI / 2; // Crisp & legible from Side Camera (+X looking -X)
  sensorStandGroup.add(sensorLabel);

  root.add(sensorStandGroup);

  // Optical Beam Cylinder + Hit Dot (dynamically resized to hit solid basket rim or pass over empty deck!)
  const beamMat = new THREE.MeshBasicMaterial({
    color: STATION_A_COLORS.sensorRedBeam,
    transparent: true,
    opacity: 0.55,
  });
  const beamCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.0, 12), beamMat);
  beamCyl.rotation.x = Math.PI / 2;
  root.add(beamCyl);

  const beamGlowMat = new THREE.MeshBasicMaterial({
    color: STATION_A_COLORS.sensorRedBeam,
    transparent: true,
    opacity: 0.16,
  });
  const beamGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 1.0, 12), beamGlowMat);
  beamGlow.rotation.x = Math.PI / 2;
  root.add(beamGlow);

  const beamHitDotMat = new THREE.MeshBasicMaterial({ color: STATION_A_COLORS.sensorConfirmBeam });
  const beamHitDot = new THREE.Mesh(new THREE.SphereGeometry(0.020, 16, 16), beamHitDotMat);
  beamHitDot.visible = false;
  root.add(beamHitDot);

  // Reference Signal Line: Photoelectric Sensor -> WISE-4012 (routed cleanly outside MiR200 lane)
  const sensorWiseCable = createCableMesh(
    [
      [sX, beamY - 0.02, sZ],
      [sX, 0.03, sZ - 0.06],
      [0.65, 0.025, sZ - 0.06],
      [1.06, 0.025, -1.55],
      [1.06, 0.025, -0.52],
      [P.wise4012.x + 0.02, P.wise4012.y - 0.10, P.wise4012.z],
    ],
    0.0065,
    STATION_A_COLORS.cableSignalRed,
    0x9f1239,
    0.25
  );
  root.add(sensorWiseCable.mesh);

  // Traveling signal pulse bead along Sensor -> WISE-4012 cable when confirmed
  const pulseBead = new THREE.Mesh(
    new THREE.SphereGeometry(0.016, 14, 14),
    new THREE.MeshBasicMaterial({ color: 0x22d38a })
  );
  pulseBead.visible = false;
  root.add(pulseBead);

  // -------------------------------------------------------------------------
  // 7. Dynamic Actors: UR3 Arm, MiR200, Basket, and 7 Discrete Parts
  // -------------------------------------------------------------------------
  const ur3 = createUR3Arm(materials);
  root.add(ur3.root);

  const mir200 = createMiR200(materials);
  root.add(mir200.root);

  const basket = createStationABasket(materials);
  root.add(basket.root);

  const partMeshes = {};
  for (let i = 0; i < 4; i++) {
    const id = `block-${i}`;
    const m = createOrangeBlockMesh(D.parts.blockSize, STATION_A_COLORS.orangeBlock);
    partMeshes[id] = m;
    root.add(m);
  }
  for (let i = 0; i < 3; i++) {
    const id = `ring-${i}`;
    const m = createBlueRingMesh(D.parts.ringSize, STATION_A_COLORS.blueRing);
    partMeshes[id] = m;
    root.add(m);
  }

  // -------------------------------------------------------------------------
  // 8. Frame Update Function Driven by evaluateStationASimulation()
  // -------------------------------------------------------------------------
  function applyState(state) {
    const t = state.time;

    // 1. UR3 arm & distinct gripper mode
    ur3.setPose(state.arm, t);

    // 2. MiR200 vehicle & wheels
    mir200.update(state.mir200, t);

    // 3. Basket position & slot highlight rings
    basket.root.position.set(state.basket.pos.x, state.basket.pos.y, state.basket.pos.z);

    for (const [slotId, mat] of Object.entries(basket.slotBorderMats)) {
      const res = state.cameraQc.slotResults[slotId];
      if (state.cameraQc.status === 'PASS') {
        mat.color.setHex(0x22d38a);
        mat.opacity = 0.8;
      } else if (state.cameraQc.status === 'HOLD') {
        mat.color.setHex(res?.ok ? 0x22d38a : 0xef4444);
        mat.opacity = res?.ok ? 0.6 : 0.9;
      } else if (state.cameraQc.status === 'INSPECTING') {
        mat.color.setHex(0x38bdf8);
        mat.opacity = 0.85;
      } else {
        mat.color.setHex(0x38bdf8);
        mat.opacity = 0.35;
      }
    }

    // 4. All 7 parts
    for (const [id, pState] of Object.entries(state.parts)) {
      const mesh = partMeshes[id];
      if (mesh) {
        mesh.position.set(pState.pos.x, pState.pos.y, pState.pos.z);
      }
    }

    // 5. Overhead QC Camera visual feedback (FOV cone, scan bar, fixture frame)
    const qcStatus = state.cameraQc.status;
    if (qcStatus === 'INSPECTING') {
      fovMat.color.setHex(0x38bdf8);
      fovMat.opacity = 0.22;
      scanBarMat.color.setHex(0x38bdf8);
      scanBarMat.opacity = 0.72;
      const sweepZ =
        P.qcFixtureCenter.z -
        D.basket.width / 2 +
        state.cameraQc.scanProgress * D.basket.width;
      scanBar.position.z = sweepZ;
      qcFrameMat.color.setHex(0x38bdf8);
      qcFrameMat.emissive.setHex(0x0284c7);
      qcFrameMat.emissiveIntensity = 0.8;
      camLedMat.color.setHex(0x38bdf8);
      camLedMat.emissive.setHex(0x0284c7);
      camLedMat.emissiveIntensity = 0.9;
    } else if (qcStatus === 'PASS') {
      fovMat.color.setHex(0x22d38a);
      fovMat.opacity = 0.14;
      scanBarMat.opacity = 0.0;
      qcFrameMat.color.setHex(0x22d38a);
      qcFrameMat.emissive.setHex(0x059669);
      qcFrameMat.emissiveIntensity = 0.75;
      camLedMat.color.setHex(0x22d38a);
      camLedMat.emissive.setHex(0x059669);
      camLedMat.emissiveIntensity = 0.85;
    } else if (qcStatus === 'HOLD') {
      fovMat.color.setHex(0xef4444);
      fovMat.opacity = 0.18 + 0.08 * Math.sin(t * 7);
      scanBarMat.opacity = 0.0;
      qcFrameMat.color.setHex(0xef4444);
      qcFrameMat.emissive.setHex(0xdc2626);
      qcFrameMat.emissiveIntensity = 0.85;
      camLedMat.color.setHex(0xef4444);
      camLedMat.emissive.setHex(0xdc2626);
      camLedMat.emissiveIntensity = 0.9;
    } else {
      fovMat.color.setHex(0x38bdf8);
      fovMat.opacity = 0.06;
      scanBarMat.opacity = 0.0;
      qcFrameMat.color.setHex(0x38bdf8);
      qcFrameMat.emissive.setHex(0x0284c7);
      qcFrameMat.emissiveIntensity = 0.25;
      camLedMat.color.setHex(0x64748b);
      camLedMat.emissive.setHex(0x334155);
      camLedMat.emissiveIntensity = 0.2;
    }

    // 6. Photoelectric Sensor Beam & WISE-4012 Signal Feedback
    const ps = state.photoSensor;
    const beamStartZ = sZ + 0.072;
    const beamEndZ = ps.beamEndZ;
    const beamLen = Math.max(0.05, beamEndZ - beamStartZ);
    const beamMidZ = (beamStartZ + beamEndZ) / 2;

    beamCyl.scale.set(1, beamLen, 1);
    beamCyl.position.set(sX, beamY, beamMidZ);
    beamGlow.scale.set(1, beamLen, 1);
    beamGlow.position.set(sX, beamY, beamMidZ);

    if (ps.status === 'CONFIRMED') {
      beamMat.color.setHex(STATION_A_COLORS.sensorConfirmBeam);
      beamMat.opacity = 0.92;
      beamGlowMat.color.setHex(STATION_A_COLORS.sensorConfirmBeam);
      beamGlowMat.opacity = 0.28;
      beamHitDot.visible = true;
      beamHitDot.position.set(sX, beamY, beamEndZ);
      beamHitDotMat.color.setHex(STATION_A_COLORS.sensorConfirmBeam);
      sensorLedMat.color.setHex(0x22d38a);
      sensorLedMat.emissive.setHex(0x10b981);
      sensorLedMat.emissiveIntensity = 0.95;
    } else if (ps.status === 'UNCONFIRMED') {
      const blink = Math.sin(t * 9) > 0;
      beamMat.color.setHex(STATION_A_COLORS.sensorWarnBeam);
      beamMat.opacity = blink ? 0.72 : 0.20;
      beamGlowMat.color.setHex(STATION_A_COLORS.sensorWarnBeam);
      beamGlowMat.opacity = blink ? 0.22 : 0.06;
      beamHitDot.visible = false;
      sensorLedMat.color.setHex(0xef4444);
      sensorLedMat.emissive.setHex(0xdc2626);
      sensorLedMat.emissiveIntensity = blink ? 0.95 : 0.25;
    } else if (ps.status === 'SENSING') {
      beamMat.color.setHex(0xfacc15);
      beamMat.opacity = 0.85;
      beamGlowMat.color.setHex(0xfacc15);
      beamGlowMat.opacity = 0.24;
      beamHitDot.visible = true;
      beamHitDot.position.set(sX, beamY, beamEndZ);
      beamHitDotMat.color.setHex(0xfacc15);
      sensorLedMat.color.setHex(0xfacc15);
      sensorLedMat.emissive.setHex(0xd97706);
      sensorLedMat.emissiveIntensity = 0.8;
    } else {
      // WAIT (empty deck) or DEPARTED: beam shoots cleanly across empty space above MiR200 deck
      beamMat.color.setHex(STATION_A_COLORS.sensorRedBeam);
      beamMat.opacity = 0.42;
      beamGlowMat.color.setHex(STATION_A_COLORS.sensorRedBeam);
      beamGlowMat.opacity = 0.12;
      beamHitDot.visible = false;
      sensorLedMat.color.setHex(ps.status === 'DEPARTED' ? 0x22d38a : 0xf59e0b);
      sensorLedMat.emissive.setHex(ps.status === 'DEPARTED' ? 0x059669 : 0xb45309);
      sensorLedMat.emissiveIntensity = 0.55;
    }

    // WISE-4012 LED & traveling pulse along red signal cable
    if (ps.wiseActive) {
      wise4012.ledMat.color.setHex(0x22d38a);
      wise4012.ledMat.emissive.setHex(0x10b981);
      wise4012.ledMat.emissiveIntensity = 0.95;
      sensorWiseCable.mat.emissive.setHex(0x22d38a);
      sensorWiseCable.mat.emissiveIntensity = 0.45;
      pulseBead.visible = true;
      const u = (t * 0.75) % 1;
      pulseBead.position.copy(sensorWiseCable.curve.getPointAt(u));
    } else {
      wise4012.ledMat.color.setHex(ps.status === 'UNCONFIRMED' ? 0xef4444 : 0x64748b);
      wise4012.ledMat.emissive.setHex(ps.status === 'UNCONFIRMED' ? 0x991b1b : 0x000000);
      wise4012.ledMat.emissiveIntensity = ps.status === 'UNCONFIRMED' ? 0.55 : 0.05;
      sensorWiseCable.mat.emissive.setHex(0x9f1239);
      sensorWiseCable.mat.emissiveIntensity = 0.22;
      pulseBead.visible = false;
    }
  }

  return {
    root,
    applyState,
  };
}
