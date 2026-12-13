import * as THREE from 'three';

/**
 * Reusable Hybrid-Style Industrial Craft Details (zero-bloat, high visual clarity):
 * 1. Industrial 3-Tier Andon Signal Tower (Stack Light: Green / Amber / Red)
 * 2. High-contrast Safety Hazard Floor Frame (with polygonOffset to prevent z-fighting!)
 */

export function createStackLight(materials) {
  const group = new THREE.Group();

  const foot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.08, 0.05, 16),
    materials.gunmetal
  );
  foot.position.y = 0.025;
  foot.castShadow = true;
  group.add(foot);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.024, 1.08, 14),
    materials.aluminumLight
  );
  pole.position.y = 0.59;
  pole.castShadow = true;
  group.add(pole);

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.046, 0.042, 0.05, 16),
    materials.navyDark
  );
  collar.position.y = 1.14;
  group.add(collar);

  const makeTier = (y, hex) => {
    const mat = new THREE.MeshStandardMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: 0.10,
      roughness: 0.22,
      metalness: 0.08,
    });
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.085, 18), mat);
    lens.position.y = y;
    group.add(lens);

    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.046, 0.012, 18),
      materials.navyDark
    );
    ring.position.y = y + 0.046;
    group.add(ring);
    return mat;
  };

  // Bottom: Green (OK/Deliver), Middle: Amber (Working/Scan), Top: Red (HOLD/Fault)
  const greenMat = makeTier(1.21, 0x22c55e);
  const amberMat = makeTier(1.305, 0xf59e0b);
  const redMat = makeTier(1.40, 0xef4444);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.046, 0.028, 18),
    materials.navyDark
  );
  cap.position.y = 1.46;
  group.add(cap);

  function setState(mode, t = 0) {
    greenMat.emissiveIntensity = 0.08;
    amberMat.emissiveIntensity = 0.08;
    redMat.emissiveIntensity = 0.08;

    if (mode === 'hold') {
      redMat.emissiveIntensity = 1.15 + 0.85 * Math.sin(t * 9.0);
    } else if (mode === 'ok') {
      greenMat.emissiveIntensity = 1.10;
    } else if (mode === 'busy') {
      amberMat.emissiveIntensity = 0.95 + 0.35 * Math.sin(t * 5.0);
    } else {
      greenMat.emissiveIntensity = 0.32;
    }
  }

  return { group, setState };
}

/**
 * Create a crisp hazard/safety striped floor border texture (Hybrid Style: clean industrial contrast).
 */
function createStripeTexture(colorA = '#f59e0b', colorB = '#1e293b') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const ctx = c.getContext('2d');
  ctx.fillStyle = colorB;
  ctx.fillRect(0, 0, 256, 32);
  ctx.fillStyle = colorA;
  for (let x = -32; x < 288; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 32);
    ctx.lineTo(x + 16, 32);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x + 16, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSafetyZoneBorder(width, depth, colorA = '#f59e0b', colorB = '#0f172a', thickness = 0.055) {
  const group = new THREE.Group();
  const makeStrip = (len, isZ) => {
    const tex = createStripeTexture(colorA, colorB);
    tex.repeat.set(Math.max(2, Math.round(len * 2.2)), 1);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, thickness), mat);
    m.rotation.x = -Math.PI / 2;
    if (isZ) m.rotation.z = Math.PI / 2;
    return m;
  };

  const north = makeStrip(width, false);
  north.position.set(0, 0.014, -depth / 2);
  const south = makeStrip(width, false);
  south.position.set(0, 0.014, depth / 2);
  const west = makeStrip(depth, true);
  west.position.set(-width / 2, 0.014, 0);
  const east = makeStrip(depth, true);
  east.position.set(width / 2, 0.014, 0);

  group.add(north, south, west, east);
  return group;
}
