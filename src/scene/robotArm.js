import * as THREE from 'three';
import { DIMENSIONS } from '../config/simulationConfig.js';
import { createBeveledBox } from './environment.js';

/**
 * Create an articulated UR-style robotic arm with coaxial cylindrical joint housings,
 * anodized blue end-caps, machined aluminum collar rings, link dress-pack clips,
 * and a detailed 2-finger parallel actuator gripper with amber rubberized grip pads.
 *
 * Analytic 2-link IK places Shoulder -> Elbow -> Wrist cleanly in the vertical reach plane,
 * while keeping the wrist & parallel gripper strictly vertical and aligned with the X-axis basket handle.
 */
export function createRobotArm({ name, materials, gripperConfig = null }) {
  const root = new THREE.Group();
  root.name = name;

  const upperLen = DIMENSIONS.arm.upperLength;
  const foreLen = DIMENSIONS.arm.foreLength;
  const isPartGripper = Boolean(gripperConfig?.isPartGripper);
  const wristDrop = gripperConfig?.wristDrop ?? DIMENSIONS.arm.wristDrop;
  const jawOpenInnerZ = gripperConfig?.jawOpenInnerZ ?? DIMENSIONS.arm.jawOpenInnerZ;
  const jawClosedInnerZ = gripperConfig?.jawClosedInnerZ ?? DIMENSIONS.arm.jawClosedInnerZ;

  // Helper to build a coaxial UR-style cylindrical joint drum oriented along local X (hinge axis)
  function createJointDrum(radius, width) {
    const g = new THREE.Group();

    const housing = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, width, 28),
      materials.aluminumLight
    );
    housing.rotation.z = Math.PI / 2;
    housing.castShadow = true;
    g.add(housing);

    // Dark bearing collars near each end
    for (const sx of [-1, 1]) {
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.04, radius * 1.04, width * 0.14, 28),
        materials.gunmetal
      );
      collar.rotation.z = Math.PI / 2;
      collar.position.x = sx * (width * 0.36);
      g.add(collar);

      // Iconic UR anodized blue end-cap
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.88, radius * 0.96, width * 0.16, 26),
        materials.urBlueCap
      );
      cap.rotation.z = Math.PI / 2;
      cap.position.x = sx * (width * 0.52);
      cap.castShadow = true;
      g.add(cap);
    }

    return g;
  }

  // Helper to build a link assembly aligned along local +Y of unit length (scaled dynamically to link length)
  function createArmLink(radius) {
    const g = new THREE.Group();

    // Main satin tube (unit length along Y, centered at y = 0.5)
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 1.04, 1.0, 24),
      materials.porcelain
    );
    tube.position.y = 0.5;
    tube.castShadow = true;
    tube.receiveShadow = true;
    g.add(tube);

    // End machined collar rings
    for (const py of [0.10, 0.90]) {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.12, radius * 1.12, 0.06, 24),
        materials.gunmetal
      );
      ring.position.y = py;
      g.add(ring);
    }

    // Cable conduit & twin dress-pack clips running along local +Z side of tube
    const conduit = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, 0.82, 12),
      materials.rubber
    );
    conduit.position.set(0, 0.5, radius * 1.18);
    g.add(conduit);

    for (const py of [0.32, 0.68]) {
      const clip = new THREE.Mesh(
        new THREE.BoxGeometry(radius * 0.9, 0.045, radius * 0.9),
        materials.navyDark
      );
      clip.position.set(0, py, radius * 1.02);
      g.add(clip);
    }

    return g;
  }

  // 1. Base turret (rotates around Y to follow arm azimuth)
  const baseTurret = new THREE.Group();
  const turretStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.135, 0.17, 24),
    materials.aluminum
  );
  turretStem.position.y = -0.08;
  turretStem.castShadow = true;
  baseTurret.add(turretStem);
  root.add(baseTurret);

  // 2. Shoulder, Elbow, Wrist coaxial drums
  const shoulderJoint = createJointDrum(0.118, 0.24);
  const elbowJoint = createJointDrum(0.095, 0.20);
  const wristJoint = createJointDrum(0.072, 0.16);
  root.add(shoulderJoint, elbowJoint, wristJoint);

  // 3. Upper arm & forearm links
  const upperLink = createArmLink(0.068);
  const foreLink = createArmLink(0.054);
  root.add(upperLink, foreLink);

  // 4. Vertical Wrist-3 + Tool Flange + 2-Finger Parallel Gripper Assembly
  // Origin of `gripperGroup` is the EXACT Gripper TCP (center of basket handle when closed!)
  const gripperGroup = new THREE.Group();
  root.add(gripperGroup);

  // Wrist-3 vertical neck from flange up to wristJoint at y = +wristDrop
  const neckHeight = Math.max(0.06, wristDrop - 0.14);
  const flangeY = isPartGripper ? 0.132 : 0.162;
  const wristNeck = new THREE.Mesh(
    new THREE.CylinderGeometry(isPartGripper ? 0.044 : 0.052, isPartGripper ? 0.048 : 0.056, neckHeight, 22),
    materials.aluminum
  );
  wristNeck.position.y = flangeY + neckHeight * 0.5;
  wristNeck.castShadow = true;
  gripperGroup.add(wristNeck);

  // Tool adapter ISO flange + bolt dots
  const toolFlange = new THREE.Mesh(
    new THREE.CylinderGeometry(isPartGripper ? 0.058 : 0.068, isPartGripper ? 0.058 : 0.068, 0.022, 24),
    materials.gunmetal
  );
  toolFlange.position.y = flangeY;
  gripperGroup.add(toolFlange);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const br = isPartGripper ? 0.044 : 0.052;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.026, 8), materials.bolt);
    b.position.set(Math.cos(a) * br, flangeY, Math.sin(a) * br);
    gripperGroup.add(b);
  }

  // Parallel Actuator Body (compact for part-gripper, wider for basket-handle gripper)
  const actW = isPartGripper ? 0.118 : 0.165;
  const actH = isPartGripper ? 0.062 : 0.076;
  const actD = isPartGripper ? 0.176 : 0.245;
  const actY = isPartGripper ? 0.064 : 0.076;
  const actuatorBody = createBeveledBox(actW, actH, actD, 0.014, materials.navy);
  actuatorBody.position.y = actY;
  gripperGroup.add(actuatorBody);

  // Stainless linear slide guide rail along Z on bottom of actuator
  const guideRail = new THREE.Mesh(
    new THREE.BoxGeometry(isPartGripper ? 0.042 : 0.055, 0.015, actD - 0.01),
    materials.aluminumLight
  );
  guideRail.position.y = actY - 0.003;
  gripperGroup.add(guideRail);

  // Gripper status LED strip on actuator (amber when clamped, cyan when open)
  const gripperLedMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.7,
    roughness: 0.2,
  });
  const gripperLed = new THREE.Mesh(
    new THREE.BoxGeometry(isPartGripper ? 0.056 : 0.08, 0.014, actD + 0.006),
    gripperLedMat
  );
  gripperLed.position.y = actY + actH * 0.5;
  gripperGroup.add(gripperLed);

  // Twin parallel sliding jaws (side = -1 -> -Z jaw, side = +1 -> +Z jaw)
  const jaws = [-1, 1].map((side) => {
    const jaw = new THREE.Group();

    if (isPartGripper) {
      // Compact precision parallel finger for small parts (inner pad face at exact local z = 0)
      const carriage = new THREE.Mesh(
        new THREE.BoxGeometry(0.044, 0.022, 0.032),
        materials.gunmetal
      );
      carriage.position.set(0, 0.056, side * 0.018);
      carriage.castShadow = true;
      jaw.add(carriage);

      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.034, 0.070, 0.014),
        materials.aluminumLight
      );
      blade.position.set(0, 0.018, side * 0.017);
      blade.castShadow = true;
      jaw.add(blade);

      // Precision rubberized pad: Z thickness = 0.010, centered at side * 0.005 -> inner face at EXACT local z = 0
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(0.042, 0.028, 0.010),
        materials.amberPad
      );
      pad.position.set(0, 0.0, side * 0.005);
      pad.castShadow = true;
      jaw.add(pad);
    } else {
      // Sliding rail carriage block riding on actuator linear rail
      const carriage = new THREE.Mesh(
        new THREE.BoxGeometry(0.082, 0.028, 0.042),
        materials.gunmetal
      );
      carriage.position.set(0, 0.068, side * 0.026);
      carriage.castShadow = true;
      jaw.add(carriage);

      // Contoured aluminum finger blade descending from carriage to TCP
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.068, 0.098, 0.022),
        materials.aluminumLight
      );
      blade.position.set(0, 0.018, side * 0.027);
      blade.castShadow = true;
      jaw.add(blade);

      // Finger knuckle bolt pin
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.074, 10), materials.bolt);
      pin.rotation.z = Math.PI / 2;
      pin.position.set(0, 0.048, side * 0.027);
      jaw.add(pin);

      // High-visibility amber rubberized grip pad:
      // Thickness along Z = 0.016, centered at side * 0.008 -> inner contact face at EXACT local z = 0!
      // Vertical span: y = -0.030 .. +0.030 (clamps handle centered at y = 0, height 0.038, clears basket rim!)
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(0.086, 0.060, 0.016),
        materials.amberPad
      );
      pad.position.set(0, 0.0, side * 0.008);
      pad.castShadow = true;
      jaw.add(pad);
    }

    gripperGroup.add(jaw);
    return { jaw, side };
  });

  // Reusable math vectors (zero per-frame allocations!)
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

  function orientLink(linkObj, start, end, hingeAxis) {
    vLinkDir.subVectors(end, start);
    const len = Math.max(0.001, vLinkDir.length());
    vLinkDir.divideScalar(len);

    // Local +Y along link, local +X along hingeAxis, local +Z outward in vertical reach plane
    vForward.crossVectors(hingeAxis, vLinkDir).normalize();
    mBasis.makeBasis(hingeAxis, vLinkDir, vForward);
    linkObj.position.copy(start);
    linkObj.quaternion.setFromRotationMatrix(mBasis);
    linkObj.scale.set(1, len, 1);
  }

  /**
   * Solve analytic 2-link IK in vertical plane through base & wrist, and update all joints & jaws.
   * @param {object} basePos  - World {x, y, z} of shoulder center
   * @param {object} gripPos  - World {x, y, z} of Gripper TCP (basket handle center)
   * @param {number} gripClosed - 0 (fully open) .. 1 (exact flush clamp on handle)
   * @param {number} gripYaw - World yaw of the basket handle or stowed gripper
   */
  function setPose(basePos, gripPos, gripClosed, gripYaw) {
    vBase.set(basePos.x, basePos.y, basePos.z);
    vGrip.set(gripPos.x, gripPos.y, gripPos.z);
    vWrist.set(gripPos.x, gripPos.y + wristDrop, gripPos.z);

    vDelta.subVectors(vWrist, vBase);
    const rawDist = vDelta.length();
    const maxDist = upperLen + foreLen - 0.02;
    const minDist = Math.abs(upperLen - foreLen) + 0.04;
    const dist = THREE.MathUtils.clamp(rawDist, minDist, maxDist);

    vAxis.copy(vDelta).divideScalar(rawDist || 1);

    // Elbow-up bend direction perpendicular to vAxis in vertical plane
    vBend.copy(vUp).addScaledVector(vAxis, -vAxis.y);
    if (vBend.lengthSq() < 1e-6) {
      vBend.set(0, 0, 1);
    } else {
      vBend.normalize();
    }

    const reach = (upperLen * upperLen - foreLen * foreLen + dist * dist) / (2 * dist);
    const hSq = Math.max(0, upperLen * upperLen - reach * reach);
    const h = Math.sqrt(hSq);

    vElbow.copy(vBase).addScaledVector(vAxis, reach).addScaledVector(vBend, h);

    // Hinge axis perpendicular to the vertical reach plane (horizontal normal)
    const yaw = Math.atan2(vWrist.x - vBase.x, vWrist.z - vBase.z);
    vRight.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();

    // Base turret tracks yaw
    baseTurret.position.copy(vBase);
    baseTurret.rotation.y = yaw;

    // Coaxial joint drums aligned with hinge axis (local X = vRight)
    qTemp.setFromUnitVectors(new THREE.Vector3(1, 0, 0), vRight);
    shoulderJoint.position.copy(vBase);
    shoulderJoint.quaternion.copy(qTemp);

    elbowJoint.position.copy(vElbow);
    elbowJoint.quaternion.copy(qTemp);

    wristJoint.position.copy(vWrist);
    wristJoint.quaternion.copy(qTemp);

    // Upper & fore links connect joints cleanly
    orientLink(upperLink, vBase, vElbow, vRight);
    orientLink(foreLink, vElbow, vWrist, vRight);

    // Gripper stays strictly vertical and aligned with basket X-handle so jaws close cleanly along Z
    gripperGroup.position.copy(vGrip);
    gripperGroup.rotation.set(0, gripYaw, 0);

    const innerZ = THREE.MathUtils.lerp(
      jawOpenInnerZ,
      jawClosedInnerZ,
      THREE.MathUtils.clamp(gripClosed, 0, 1)
    );
    for (const { jaw, side } of jaws) {
      jaw.position.z = side * innerZ;
    }

    // Subtle LED feedback on actuator body
    if (gripClosed > 0.85) {
      gripperLedMat.color.setHex(0xf59e0b);
      gripperLedMat.emissive.setHex(0xf59e0b);
      gripperLedMat.emissiveIntensity = 0.95;
    } else {
      gripperLedMat.color.setHex(0x38bdf8);
      gripperLedMat.emissive.setHex(0x38bdf8);
      gripperLedMat.emissiveIntensity = 0.55;
    }
  }

  return {
    root,
    setPose,
  };
}
