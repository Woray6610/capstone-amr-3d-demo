import * as THREE from 'three';
import { DIMENSIONS, POSITIONS } from '../config/simulationConfig.js';
import { LOOPS } from '../animation/routes.js';
import { createStationPlaqueTexture, createTextTexture } from './materials.js';

/**
 * Helper to create a softly beveled rectangular slab using ExtrudeGeometry for crisp studio highlights.
 */
export function createBeveledBox(w, h, d, radius = 0.03, material) {
  const r = Math.min(radius, w * 0.4, d * 0.4);
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hd = d / 2;
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const bevelSize = Math.min(r * 0.45, h * 0.25, 0.025);
  const depth = Math.max(0.002, h - bevelSize * 2);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0.001,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geom.rotateX(-Math.PI / 2);
  geom.translate(0, bevelSize, 0);

  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Build the studio platform, tiled floor, color-coded one-way loops with chevrons,
 * dock pads, Station A/C racks, C UR pedestal, plaques, and Station A & B sensors.
 */
export function buildEnvironment(materials) {
  const group = new THREE.Group();
  group.name = 'Environment';

  // Subgroups so kitting-only mode can cleanly toggle transport routes/docks & Station C
  const transportOnlyGroup = new THREE.Group();
  transportOnlyGroup.name = 'TransportRoutesAndDocks';
  group.add(transportOnlyGroup);

  const stationCGroup = new THREE.Group();
  stationCGroup.name = 'StationCEnvironment';
  group.add(stationCGroup);

  // 1. Studio infinite backdrop plane beneath the raised bench platform
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 160),
    materials.backdrop
  );
  backdrop.rotation.x = -Math.PI / 2;
  backdrop.position.y = -DIMENSIONS.floorThickness - 0.01;
  backdrop.receiveShadow = true;
  group.add(backdrop);

  // 2. Raised studio platform (dark navy plinth + blue-slate top deck)
  const plinth = createBeveledBox(
    DIMENSIONS.floorWidth,
    DIMENSIONS.floorThickness,
    DIMENSIONS.floorDepth,
    0.16,
    materials.navy
  );
  plinth.position.set(0, -DIMENSIONS.floorThickness, 0.12);
  group.add(plinth);

  const deck = createBeveledBox(
    DIMENSIONS.floorWidth - 0.26,
    0.06,
    DIMENSIONS.floorDepth - 0.26,
    0.11,
    materials.floor
  );
  deck.position.set(0, -0.055, 0.12);
  deck.castShadow = false;
  group.add(deck);

  // Subtle floor tile joints (like an industrial lab floor)
  const gridGroup = new THREE.Group();
  for (let x = -6; x <= 6; x += 1) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.004, DIMENSIONS.floorDepth - 0.52), materials.floorGrid);
    bar.position.set(x, 0.003, 0.12);
    bar.receiveShadow = true;
    gridGroup.add(bar);
  }
  for (let z = -3; z <= 3; z += 1) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(DIMENSIONS.floorWidth - 0.52, 0.004, 0.012), materials.floorGrid);
    bar.position.set(0, 0.003, z);
    bar.receiveShadow = true;
    gridGroup.add(bar);
  }
  group.add(gridGroup);

  // 3. Color-coded route tracks & directional chevrons
  function addTrackSegment(x1, z1, x2, z2, width, mat) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.014, width), mat);
    seg.position.set((x1 + x2) / 2, 0.01, (z1 + z2) / 2);
    seg.rotation.y = -Math.atan2(dz, dx);
    seg.receiveShadow = true;
    transportOnlyGroup.add(seg);
  }

  function addLeg(route, mat) {
    const pathSegments = 64;
    const ribbon = [];
    const faces = [];
    for (let i = 0; i <= pathSegments; i++) {
      const { x, z, yaw } = route.pose(i / pathSegments);
      const normalX = Math.sin(yaw) * 0.045;
      const normalZ = Math.cos(yaw) * 0.045;
      ribbon.push(x - normalX, 0.019, z - normalZ, x + normalX, 0.019, z + normalZ);
      if (i < pathSegments) {
        const vertex = i * 2;
        faces.push(vertex, vertex + 1, vertex + 2, vertex + 1, vertex + 3, vertex + 2);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(ribbon, 3));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    const marking = new THREE.Mesh(geometry, mat);
    marking.receiveShadow = true;
    transportOnlyGroup.add(marking);

    // Position and orient every arrow using the tangent that the vehicle follows.
    for (const fraction of [0.23, 0.50, 0.77]) {
      const { x, z, yaw } = route.pose(fraction);
      const dx = Math.cos(yaw);
      const dz = -Math.sin(yaw);
      for (const side of [-1, 1]) {
        addTrackSegment(x - dx * 0.13 - dz * side * 0.17,
          z - dz * 0.13 + dx * side * 0.17, x + dx * 0.20, z + dz * 0.20, 0.062, mat);
      }
    }
  }

  for (const [loop, mat] of [[LOOPS.mobile, materials.amber], [LOOPS.transport, materials.cyan]]) {
    addLeg(loop.lower, mat);
    addLeg(loop.upper, mat);
  }

  // 4. Dock Pads (A/M1, B/M1, B/Transport, C/Transport)
  function addDockPad(pos, accentMat, w = 1.62, d = 1.14) {
    const pad = createBeveledBox(w, 0.036, d, 0.08, materials.navy);
    const dock = new THREE.Group();
    dock.position.set(pos.x, 0, pos.z);
    dock.rotation.y = Math.PI / 2;
    pad.position.y = 0.002;
    pad.castShadow = false;
    dock.add(pad);

    for (const side of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w - 0.18, 0.012, 0.045), accentMat);
      stripe.position.set(0, 0.04, side * (d / 2 - 0.07));
      dock.add(stripe);
    }

    // Corner alignment fiducial dots
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.014, 12), materials.bolt);
        bolt.position.set(sx * (w / 2 - 0.11), 0.04, sz * (d / 2 - 0.13));
        dock.add(bolt);
      }
    }
    transportOnlyGroup.add(dock);
  }

  addDockPad(POSITIONS.dockA, materials.amber, 1.66, 1.16);
  addDockPad(POSITIONS.dockBM1, materials.amber, 1.66, 1.16);
  addDockPad(POSITIONS.dockBTransport, materials.cyan, 1.48, 1.08);
  addDockPad(POSITIONS.dockCTransport, materials.cyan, 1.48, 1.08);

  // Dynamic confirmation halo ring on B transport dock (controlled by timeline!)
  const confirmRingMat = new THREE.MeshBasicMaterial({
    color: 0x22d38a,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
  });
  const confirmRing = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.72, 40), confirmRingMat);
  confirmRing.rotation.x = -Math.PI / 2;
  confirmRing.position.set(POSITIONS.dockBTransport.x, 0.048, POSITIONS.dockBTransport.z);
  transportOnlyGroup.add(confirmRing);

  // 5. Station A Pickup Rack & Station C Unload Rack
  function addWorkTable(pos, width, slots) {
    const tGroup = new THREE.Group();
    tGroup.position.set(pos.x, 0, pos.z);
    tGroup.rotation.y = -Math.PI / 2;

    // Top aluminum frame deck
    const deckH = 0.09;
    const topDeck = createBeveledBox(width, deckH, DIMENSIONS.tableDepth, 0.04, materials.aluminum);
    topDeck.position.set(0, DIMENSIONS.tableHeight - deckH, 0);
    tGroup.add(topDeck);

    // Recessed dark anti-slip mat insert
    const matInsert = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.12, 0.014, DIMENSIONS.tableDepth - 0.12),
      materials.navyDark
    );
    matInsert.position.set(0, DIMENSIONS.tableHeight - 0.005, 0);
    matInsert.receiveShadow = true;
    tGroup.add(matInsert);

    // Slot corner guides on table surface so basket placement reads crisp & intentional
    for (const slot of slots) {
      const lx = slot.z - pos.z;
      const bw = DIMENSIONS.basket.length + 0.05;
      const bd = DIMENSIONS.basket.width + 0.05;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const g1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 0.018), materials.aluminumLight);
          g1.position.set(lx + sx * (bw / 2 - 0.03), DIMENSIONS.tableHeight + 0.006, sz * (bd / 2));
          tGroup.add(g1);
          const g2 = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.08), materials.aluminumLight);
          g2.position.set(lx + sx * (bw / 2), DIMENSIONS.tableHeight + 0.006, sz * (bd / 2 - 0.03));
          tGroup.add(g2);
        }
      }
    }

    // 4 aluminum extrusion legs + rubber leveling feet + lower tie rail
    const legH = DIMENSIONS.tableHeight - deckH;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const lx = sx * (width / 2 - 0.10);
        const lz = sz * (DIMENSIONS.tableDepth / 2 - 0.11);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.072, legH, 0.072), materials.aluminum);
        leg.position.set(lx, legH / 2, lz);
        leg.castShadow = true;
        leg.receiveShadow = true;
        tGroup.add(leg);

        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.035, 16), materials.rubber);
        foot.position.set(lx, 0.0175, lz);
        tGroup.add(foot);
      }
    }

    // Crossbar
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.22, 0.045, 0.045), materials.gunmetal);
    crossbar.position.set(0, 0.22, 0);
    tGroup.add(crossbar);

    return tGroup;
  }

  group.add(addWorkTable(POSITIONS.tableA, DIMENSIONS.tableAWidth, POSITIONS.pickupSlots));
  stationCGroup.add(addWorkTable(POSITIONS.tableC, DIMENSIONS.tableCWidth, POSITIONS.unloadSlots));

  // 6. Fixed UR Pedestal at Station C
  const ped = new THREE.Group();
  ped.position.set(POSITIONS.pedestalC.x, 0, POSITIONS.pedestalC.z);

  const pedBase = createBeveledBox(0.72, 0.14, 0.72, 0.06, materials.navy);
  ped.add(pedBase);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 12), materials.bolt);
      bolt.position.set(sx * 0.26, 0.145, sz * 0.26);
      ped.add(bolt);
    }
  }
  const pedColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.76, 28), materials.aluminum);
  pedColumn.position.y = 0.14 + 0.38;
  pedColumn.castShadow = true;
  pedColumn.receiveShadow = true;
  ped.add(pedColumn);

  const pedCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.10, 28), materials.navy);
  pedCollar.position.y = 0.95;
  pedCollar.castShadow = true;
  ped.add(pedCollar);

  // Flange ring with bolts on pedestal top
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.022, 10), materials.bolt);
    b.position.set(Math.cos(a) * 0.21, 1.005, Math.sin(a) * 0.21);
    ped.add(b);
  }
  stationCGroup.add(ped);

  // 7. Station B Transfer Confirmation Sensor Post (Interactive Beacon!)
  const sensorBGroup = new THREE.Group();
  sensorBGroup.position.set(POSITIONS.sensorB.x, 0, POSITIONS.sensorB.z);

  const sBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 20), materials.navy);
  sBase.position.y = 0.025;
  sensorBGroup.add(sBase);

  const sPost = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.56, 20), materials.gunmetal);
  sPost.position.y = 0.31;
  sPost.castShadow = true;
  sensorBGroup.add(sPost);

  const sHousing = createBeveledBox(0.22, 0.19, 0.22, 0.035, materials.aluminum);
  sHousing.position.y = 0.55;
  sensorBGroup.add(sHousing);

  // Optical lens facing Station B transport dock
  const sLens = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.03, 18), materials.sensorGlass);
  sLens.rotation.x = Math.PI / 2;
  sLens.position.set(-0.04, 0.65, -0.105);
  sensorBGroup.add(sLens);

  const sensorBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.15,
  });
  const sensorBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.085, 22), sensorBeaconMat);
  sensorBeacon.position.y = 0.78;
  sensorBGroup.add(sensorBeacon);

  const sensorCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), sensorBeaconMat);
  sensorCap.position.y = 0.822;
  sensorBGroup.add(sensorCap);

  const sensorLight = new THREE.PointLight(0x22d38a, 0, 2.6, 2);
  sensorLight.position.y = 0.92;
  sensorBGroup.add(sensorLight);

  transportOnlyGroup.add(sensorBGroup);

  // 8. Station A Basket Presence Sensor Post
  const sensorAGroup = new THREE.Group();
  sensorAGroup.position.set(POSITIONS.sensorA.x, 0, POSITIONS.sensorA.z);
  const saPost = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.84, 16), materials.gunmetal);
  saPost.position.y = 0.42;
  saPost.castShadow = true;
  sensorAGroup.add(saPost);
  const saHead = createBeveledBox(0.14, 0.12, 0.14, 0.02, materials.navy);
  saHead.position.y = 0.78;
  sensorAGroup.add(saHead);
  const saLedMat = new THREE.MeshStandardMaterial({
    color: 0x22d38a,
    emissive: 0x22d38a,
    emissiveIntensity: 0.8,
    roughness: 0.2,
  });
  const saLed = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 12), saLedMat);
  saLed.position.y = 0.92;
  sensorAGroup.add(saLed);
  group.add(sensorAGroup);

  // 9. Floor Signage Plaques (A PICKUP, B TRANSFER, C UNLOAD)
  function addPlaque(letter, title, accentHex, x, z, parent = group) {
    const base = createBeveledBox(2.45, 0.06, 0.62, 0.06, materials.navy);
    base.position.set(x, 0.004, z);
    base.castShadow = false;
    parent.add(base);

    const tex = createStationPlaqueTexture(letter, title, accentHex);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(2.36, 0.56),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    face.rotation.x = -Math.PI / 2;
    face.position.set(x, 0.068, z);
    parent.add(face);
  }

  addPlaque('A', 'PICKUP', '#f59e0b', -4.38, 2.62, group);
  addPlaque('B', 'TRANSFER', '#22d38a', -0.10, 2.62, transportOnlyGroup);
  addPlaque('C', 'UNLOAD', '#22a8f5', 4.52, 2.62, stationCGroup);

  // Stage title
  const titleTex = createTextTexture({
    text: 'CAPSTONE / BASKET FLOW',
    width: 1024,
    height: 128,
    fg: '#cbd5e1',
    font: '600 54px Inter, system-ui, sans-serif',
    letterSpacing: 12,
  });
  const titleMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 0.68),
    new THREE.MeshBasicMaterial({ map: titleTex, transparent: true, opacity: 0.9 })
  );
  titleMesh.rotation.x = -Math.PI / 2;
  titleMesh.position.set(0.05, 0.012, 3.28);
  group.add(titleMesh);

  return {
    group,
    setSensorBConfirmed(confirmed, pulsePhase = 0) {
      if (confirmed) {
        sensorBeaconMat.color.setHex(0x22d38a);
        sensorBeaconMat.emissive.setHex(0x22d38a);
        sensorBeaconMat.emissiveIntensity = 1.25 + 0.35 * Math.sin(pulsePhase * 8);
        sensorLight.intensity = 2.4;
        confirmRingMat.opacity = 0.55 + 0.25 * Math.sin(pulsePhase * 6);
        const s = 1.0 + 0.08 * Math.sin(pulsePhase * 6);
        confirmRing.scale.set(s, s, 1);
      } else {
        sensorBeaconMat.color.setHex(0x38bdf8);
        sensorBeaconMat.emissive.setHex(0x38bdf8);
        sensorBeaconMat.emissiveIntensity = 0.32;
        sensorLight.intensity = 0;
        confirmRingMat.opacity = 0;
        confirmRing.scale.set(1, 1, 1);
      }
    },
    setSensorADetected(detected) {
      saLedMat.color.setHex(detected ? 0x22d38a : 0x64748b);
      saLedMat.emissive.setHex(detected ? 0x22d38a : 0x334155);
      saLedMat.emissiveIntensity = detected ? 0.85 : 0.2;
    },
    setTransportVisible(visible) {
      transportOnlyGroup.visible = visible;
      stationCGroup.visible = visible;
    },
  };
}
