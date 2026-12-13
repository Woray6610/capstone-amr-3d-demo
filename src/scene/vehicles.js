import * as THREE from 'three';
import { DIMENSIONS } from '../config/simulationConfig.js';
import { createBeveledBox } from './environment.js';
import { createHmiTexture, createTextTexture } from './materials.js';

/**
 * Build a detailed MiR-inspired AMR vehicle.
 * - M1 (mobileArm: true) includes the rear UR mounting cabinet, HMI display, status LEDs,
 *   E-stop & control buttons, bolted UR flange, and front cargo deck guide rails.
 * - M2 & M3 (mobileArm: false) are low-profile transport AMRs with centered cargo deck guides
 *   and a rear confirmation status beacon.
 */
export function createAMR({ id, accentMat, mobileArm = false, materials }) {
  const root = new THREE.Group();
  root.name = `AMR_${id}`;

  const length = mobileArm ? DIMENSIONS.m1.length : DIMENSIONS.transport.length;
  const width = mobileArm ? DIMENSIONS.m1.width : DIMENSIONS.transport.width;

  // 1. Lower dark chassis skirt (y: 0.055 .. 0.27)
  const lowerChassis = createBeveledBox(length, 0.215, width, 0.11, materials.navy);
  lowerChassis.position.y = 0.055;
  root.add(lowerChassis);

  // 2. Wrap-around LED accent strip (amber for M1, cyan for M2/M3)
  const accentStrip = createBeveledBox(length * 0.992, 0.052, width * 0.985, 0.04, accentMat);
  accentStrip.position.y = 0.262;
  root.add(accentStrip);

  // 3. Porcelain satin upper shell (y: 0.305 .. 0.415)
  const upperShell = createBeveledBox(length, 0.11, width, 0.075, materials.porcelain);
  upperShell.position.y = 0.305;
  root.add(upperShell);

  // 4. Anodized aluminum cargo top deck (top sits exactly at y = DIMENSIONS.amrDeckY = 0.45)
  const deckH = 0.042;
  const cargoDeck = createBeveledBox(length * 0.93, deckH, width * 0.92, 0.04, materials.aluminum);
  cargoDeck.position.y = DIMENSIONS.amrDeckY - deckH;
  root.add(cargoDeck);

  // Anti-slip rubber cargo mat & corner L-guide brackets where the basket seats
  const cargoCenterX = mobileArm ? DIMENSIONS.m1.cargoOffsetX : 0;
  const matW = DIMENSIONS.basket.length + 0.08;
  const matD = DIMENSIONS.basket.width + 0.08;
  const cargoMat = new THREE.Mesh(new THREE.BoxGeometry(matW, 0.008, matD), materials.navyDark);
  cargoMat.position.set(cargoCenterX, DIMENSIONS.amrDeckY - 0.002, 0);
  cargoMat.receiveShadow = true;
  root.add(cargoMat);

  // Physical corner alignment brackets (keep basket visually nested on the AMR deck)
  const gw = DIMENSIONS.basket.length + 0.036;
  const gd = DIMENSIONS.basket.width + 0.036;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.022, 0.018), materials.gunmetal);
      b1.position.set(cargoCenterX + sx * (gw / 2 - 0.032), DIMENSIONS.amrDeckY + 0.011, sz * (gd / 2 + 0.009));
      root.add(b1);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, 0.085), materials.gunmetal);
      b2.position.set(cargoCenterX + sx * (gw / 2 + 0.009), DIMENSIONS.amrDeckY + 0.011, sz * (gd / 2 - 0.032));
      root.add(b2);
    }
  }

  // 5. Four drive wheels with recessed aluminum hubs
  const wheels = [];
  const wheelX = mobileArm ? 0.42 : 0.36;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(sx * wheelX, 0.10, sz * (width * 0.44));

      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.095, 22), materials.rubber);
      tire.rotation.x = Math.PI / 2;
      tire.castShadow = true;
      wheelGroup.add(tire);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.102, 16), materials.aluminumLight);
      hub.rotation.x = Math.PI / 2;
      wheelGroup.add(hub);

      // Spoke rib so wheel rotation is subtly visible
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.016, 0.108), materials.gunmetal);
      wheelGroup.add(spoke);

      root.add(wheelGroup);
      wheels.push(wheelGroup);
    }
  }

  // 6. Front & rear safety LiDAR optical scanner recesses
  for (const sx of [-1, 1]) {
    const lidar = createBeveledBox(0.06, 0.105, 0.26, 0.02, materials.sensorGlass);
    lidar.position.set(sx * (length / 2 - 0.024), 0.16, 0);
    root.add(lidar);
  }

  // 7. Crisp ID nameplates ("M1", "M2", "M3") on front (+Z) and right side (+X) so always legible
  const idTex = createTextTexture({
    text: id,
    width: 256,
    height: 112,
    fg: '#f8fafc',
    font: '800 76px Inter, system-ui, sans-serif',
  });
  const idMat = new THREE.MeshBasicMaterial({ map: idTex, transparent: true });

  // Front (+Z) nameplate — proud of beveled chassis & plate
  const badgePlate = createBeveledBox(0.40, 0.15, 0.024, 0.012, materials.navyDark);
  badgePlate.position.set(mobileArm ? -0.06 : 0, 0.105, width / 2 + 0.014);
  root.add(badgePlate);

  const idFace = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.13), idMat);
  idFace.position.set(mobileArm ? -0.06 : 0, 0.180, width / 2 + 0.036);
  root.add(idFace);

  // Right (+X) side nameplate — clearly legible from oblique front-right camera too
  const sideBadgePlate = createBeveledBox(0.024, 0.135, 0.34, 0.010, materials.navyDark);
  sideBadgePlate.position.set(length / 2 + 0.012, 0.105, mobileArm ? 0.24 : 0.22);
  root.add(sideBadgePlate);

  const sideIdFace = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.11), idMat);
  sideIdFace.rotation.y = Math.PI / 2;
  sideIdFace.position.set(length / 2 + 0.034, 0.172, mobileArm ? 0.24 : 0.22);
  root.add(sideIdFace);

  // Subtle top deck corner ID stamp (great for elevated overview & Station B close-up!)
  const topIdFace = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.10), idMat);
  topIdFace.rotation.x = -Math.PI / 2;
  topIdFace.position.set(mobileArm ? 0.56 : 0.45, DIMENSIONS.amrDeckY + 0.004, width / 2 - 0.12);
  root.add(topIdFace);

  // 8. Corner Status / Confirmation Beacon
  const beaconBaseX = mobileArm ? -0.58 : -0.49;
  const beaconBaseZ = mobileArm ? -0.30 : -0.27;
  const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.065, 18), materials.navy);
  beaconBase.position.set(beaconBaseX, DIMENSIONS.amrDeckY + 0.032, beaconBaseZ);
  root.add(beaconBase);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: mobileArm ? 0xf59e0b : 0x22a8f5,
    emissive: mobileArm ? 0xf59e0b : 0x22a8f5,
    emissiveIntensity: 0.45,
    roughness: 0.22,
    metalness: 0.15,
  });
  const beaconLens = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.065, 18), beaconMat);
  beaconLens.position.set(beaconBaseX, DIMENSIONS.amrDeckY + 0.092, beaconBaseZ);
  root.add(beaconLens);

  // 9. M1 UR Controller Cabinet, HMI Display, Control Buttons & Bolted UR Base Flange
  if (mobileArm) {
    const cab = new THREE.Group();
    cab.position.set(DIMENSIONS.m1.cabinetOffsetX, DIMENSIONS.amrDeckY, DIMENSIONS.m1.cabinetOffsetZ);

    const cabW = 0.58;
    const cabH = 0.72;
    const cabD = 0.66;

    // Main aluminum frame enclosure
    const body = createBeveledBox(cabW, cabH, cabD, 0.045, materials.aluminum);
    cab.add(body);

    // Extruded vertical corner rails
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.048, cabH + 0.01, 0.048), materials.aluminumLight);
        post.position.set(sx * (cabW / 2 - 0.018), cabH / 2, sz * (cabD / 2 - 0.018));
        cab.add(post);
      }
    }

    // Front recessed dark control panel (facing +Z)
    const frontRecess = createBeveledBox(0.46, 0.54, 0.026, 0.014, materials.navy);
    frontRecess.position.set(0, 0.09, cabD / 2 + 0.010);
    cab.add(frontRecess);

    // HMI screen proudly seated on front control panel
    const hmiScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.28),
      new THREE.MeshBasicMaterial({ map: createHmiTexture() })
    );
    hmiScreen.position.set(0, 0.43, cabD / 2 + 0.034);
    cab.add(hmiScreen);

    // Row of industrial pushbuttons / indicators below HMI (like the real lab unit!)
    const btnMats = [materials.redButton, materials.amber, materials.greenLed, materials.cyan];
    btnMats.forEach((bMat, idx) => {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.024, 14), bMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(-0.12 + idx * 0.08, 0.20, cabD / 2 + 0.034);
      cab.add(btn);
    });

    // Side ventilation panel on -X / +X sides
    for (const sx of [-1, 1]) {
      const sidePanel = createBeveledBox(0.025, 0.46, 0.44, 0.015, materials.navyDark);
      sidePanel.position.set(sx * (cabW / 2 + 0.004), 0.12, 0);
      cab.add(sidePanel);
    }

    // Circular bolted UR mounting collar on top of cabinet
    const urBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.11, 28), materials.navy);
    urBase.position.y = cabH + 0.055;
    urBase.castShadow = true;
    cab.add(urBase);

    const urRing = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.05, 24), materials.aluminumLight);
    urRing.position.y = cabH + 0.135;
    cab.add(urRing);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10), materials.bolt);
      bolt.position.set(Math.cos(a) * 0.18, cabH + 0.115, Math.sin(a) * 0.18);
      cab.add(bolt);
    }

    root.add(cab);
  }

  return {
    root,
    setPose(pos, distance) {
      for (const wheel of wheels) wheel.rotation.z = -distance / 0.10;
      root.position.set(pos.x, pos.y, pos.z);
      root.rotation.y = pos.yaw;
    },
    setBeaconState(state) {
      if (state === 'confirmed') {
        beaconMat.color.setHex(0x22d38a);
        beaconMat.emissive.setHex(0x22d38a);
        beaconMat.emissiveIntensity = 1.25;
      } else if (state === 'moving') {
        beaconMat.color.setHex(mobileArm ? 0xf59e0b : 0x38bdf8);
        beaconMat.emissive.setHex(mobileArm ? 0xf59e0b : 0x38bdf8);
        beaconMat.emissiveIntensity = 0.85;
      } else {
        beaconMat.color.setHex(mobileArm ? 0xf59e0b : 0x22a8f5);
        beaconMat.emissive.setHex(mobileArm ? 0xf59e0b : 0x22a8f5);
        beaconMat.emissiveIntensity = 0.3;
      }
    },
  };
}
