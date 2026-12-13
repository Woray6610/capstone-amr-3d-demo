import * as THREE from 'three';
import { DIMENSIONS } from '../config/simulationConfig.js';
import { createBeveledBox } from './environment.js';
import { createTextTexture } from './materials.js';

/**
 * Build a perforated industrial logistics basket with bottom runners, open lattice side walls,
 * corner posts, reinforced top rim, ID tag ("B01" / "B02"), and a center cross-handle
 * located at exact y = DIMENSIONS.basket.gripHeight (0.375m above basket bottom y = 0).
 */
export function createBasket(id, materials) {
  const root = new THREE.Group();
  root.name = `Basket_${id}`;

  const L = DIMENSIONS.basket.length;      // 0.54 (X)
  const W = DIMENSIONS.basket.width;       // 0.40 (Z)
  const H = DIMENSIONS.basket.wallHeight;  // 0.29 (Y)
  const gripY = DIMENSIONS.basket.gripHeight; // 0.375
  const handleZ = DIMENSIONS.basket.handleThicknessZ; // 0.046
  const handleY = DIMENSIONS.basket.handleHeightY;    // 0.038

  // 1. Solid ribbed base plate (bottom sits cleanly at y = 0.000)
  const basePlate = createBeveledBox(L, 0.038, W, 0.015, materials.mint);
  basePlate.position.y = 0;
  root.add(basePlate);

  // Subtle darker floor pad inside the basket
  const innerFloor = new THREE.Mesh(
    new THREE.BoxGeometry(L - 0.06, 0.008, W - 0.06),
    materials.mintDark
  );
  innerFloor.position.y = 0.04;
  root.add(innerFloor);

  // 2. Corner vertical posts
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.036, H, 0.036), materials.mint);
      post.position.set(sx * (L / 2 - 0.018), H / 2, sz * (W / 2 - 0.018));
      post.castShadow = true;
      post.receiveShadow = true;
      root.add(post);
    }
  }

  // 3. Horizontal wall rails (lower, middle, reinforced top lip)
  const railHeights = [0.095, 0.188, H - 0.018];
  for (const ry of railHeights) {
    const hBar = ry > 0.25 ? 0.036 : 0.026;
    for (const sz of [-1, 1]) {
      const longRail = new THREE.Mesh(new THREE.BoxGeometry(L, hBar, 0.028), materials.mint);
      longRail.position.set(0, ry, sz * (W / 2 - 0.014));
      longRail.castShadow = true;
      root.add(longRail);
    }
    for (const sx of [-1, 1]) {
      const shortRail = new THREE.Mesh(new THREE.BoxGeometry(0.028, hBar, W), materials.mint);
      shortRail.position.set(sx * (L / 2 - 0.014), ry, 0);
      shortRail.castShadow = true;
      root.add(shortRail);
    }
  }

  // 4. Open lattice vertical ribs (gives the unmistakable perforated crate silhouette)
  for (let i = -3; i <= 3; i++) {
    const rx = i * 0.068;
    for (const sz of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.02, H - 0.04, 0.022), materials.mint);
      rib.position.set(rx, H / 2 + 0.01, sz * (W / 2 - 0.014));
      rib.castShadow = true;
      root.add(rib);
    }
  }
  for (let i = -2; i <= 2; i++) {
    const rz = i * 0.068;
    for (const sx of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.022, H - 0.04, 0.02), materials.mint);
      rib.position.set(sx * (L / 2 - 0.014), H / 2 + 0.01, rz);
      rib.castShadow = true;
      root.add(rib);
    }
  }

  // 5. Center top cross-handle assembly (exact gripping target!)
  const uprightHeight = gripY - H + 0.02;
  for (const sx of [-1, 1]) {
    const upright = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, uprightHeight, handleZ),
      materials.mintDark
    );
    upright.position.set(sx * 0.195, H - 0.01 + uprightHeight / 2, 0);
    upright.castShadow = true;
    root.add(upright);
  }

  // Handle cross-bar centered at EXACT y = gripY (0.375), z thickness = handleZ (0.046 => faces at ±0.023)
  const gripBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.425, handleY, handleZ),
    materials.mint
  );
  gripBar.position.set(0, gripY, 0);
  gripBar.castShadow = true;
  root.add(gripBar);

  // Subtle center grip zone marker band on handle (visual target for gripper pads!)
  const gripZoneBand = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, handleY + 0.002, handleZ + 0.001),
    materials.mintDark
  );
  gripZoneBand.position.set(0, gripY, 0);
  root.add(gripZoneBand);

  // 6. Small front ID tag ("B01" / "B02")
  const tagPlate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.068, 0.012), materials.navyDark);
  tagPlate.position.set(0, 0.188, W / 2 + 0.004);
  root.add(tagPlate);

  const tagTex = createTextTexture({
    text: id,
    width: 160,
    height: 80,
    fg: '#e2e8f0',
    font: '700 46px Inter, system-ui, sans-serif',
  });
  const tagFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.125, 0.06),
    new THREE.MeshBasicMaterial({ map: tagTex, transparent: true })
  );
  tagFace.position.set(0, 0.188, W / 2 + 0.012);
  root.add(tagFace);

  return {
    root,
    setPosition(pos) {
      root.position.set(pos.x, pos.y, pos.z);
      root.rotation.y = pos.yaw;
    },
  };
}
