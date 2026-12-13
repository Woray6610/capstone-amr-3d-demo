import * as THREE from 'three';
import { COLORS } from '../config/simulationConfig.js';

/**
 * Shared PBR materials and procedural crisp canvas textures for plates, signage, and HMI panels.
 */
export function createMaterials() {
  const mat = {
    navy: new THREE.MeshStandardMaterial({
      color: COLORS.navy,
      roughness: 0.42,
      metalness: 0.32,
    }),
    navyDark: new THREE.MeshStandardMaterial({
      color: COLORS.navyDark,
      roughness: 0.5,
      metalness: 0.35,
    }),
    floor: new THREE.MeshStandardMaterial({
      color: COLORS.floor,
      roughness: 0.62,
      metalness: 0.14,
    }),
    backdrop: new THREE.MeshStandardMaterial({
      color: 0x0a111d,
      roughness: 0.92,
      metalness: 0.05,
    }),
    floorGrid: new THREE.MeshStandardMaterial({
      color: COLORS.floorGrid,
      roughness: 0.55,
      metalness: 0.15,
    }),
    porcelain: new THREE.MeshStandardMaterial({
      color: COLORS.porcelain,
      roughness: 0.28,
      metalness: 0.14,
    }),
    aluminum: new THREE.MeshStandardMaterial({
      color: COLORS.aluminum,
      roughness: 0.34,
      metalness: 0.68,
    }),
    aluminumLight: new THREE.MeshStandardMaterial({
      color: COLORS.aluminumLight,
      roughness: 0.28,
      metalness: 0.72,
    }),
    gunmetal: new THREE.MeshStandardMaterial({
      color: COLORS.gunmetal,
      roughness: 0.36,
      metalness: 0.62,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: COLORS.rubber,
      roughness: 0.82,
      metalness: 0.05,
    }),
    sensorGlass: new THREE.MeshStandardMaterial({
      color: COLORS.sensorGlass,
      roughness: 0.14,
      metalness: 0.6,
    }),
    amber: new THREE.MeshStandardMaterial({
      color: COLORS.amber,
      emissive: COLORS.amber,
      emissiveIntensity: 0.26,
      roughness: 0.3,
      metalness: 0.22,
    }),
    amberPad: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.18,
      roughness: 0.52,
      metalness: 0.12,
    }),
    cyan: new THREE.MeshStandardMaterial({
      color: COLORS.cyan,
      emissive: COLORS.cyan,
      emissiveIntensity: 0.24,
      roughness: 0.28,
      metalness: 0.22,
    }),
    urBlueCap: new THREE.MeshStandardMaterial({
      color: 0x38b6ff,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.18,
      roughness: 0.26,
      metalness: 0.32,
    }),
    mint: new THREE.MeshStandardMaterial({
      color: COLORS.mint,
      emissive: COLORS.mint,
      emissiveIntensity: 0.14,
      roughness: 0.34,
      metalness: 0.12,
    }),
    mintDark: new THREE.MeshStandardMaterial({
      color: 0x169c66,
      emissive: 0x10b981,
      emissiveIntensity: 0.08,
      roughness: 0.42,
      metalness: 0.14,
    }),
    white: new THREE.MeshStandardMaterial({
      color: COLORS.white,
      roughness: 0.35,
      metalness: 0.1,
    }),
    bolt: new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.25,
      metalness: 0.85,
    }),
    redButton: new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.3,
      roughness: 0.3,
      metalness: 0.15,
    }),
    greenLed: new THREE.MeshStandardMaterial({
      color: 0x22d38a,
      emissive: 0x22d38a,
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.1,
    }),
  };

  return mat;
}

/**
 * Create a crisp high-DPI canvas texture for flat plates, ID badges, and floor labels.
 */
export function createTextTexture({
  text,
  width = 512,
  height = 128,
  bg = null,
  fg = '#f1f5f9',
  font = '600 56px Inter, system-ui, sans-serif',
  letterSpacing = 0,
  align = 'center',
}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }

  ctx.fillStyle = fg;
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = align;

  const y = height / 2;
  if (letterSpacing > 0 && align === 'center') {
    const chars = [...text];
    const totalW =
      chars.reduce((acc, ch) => acc + ctx.measureText(ch).width, 0) +
      letterSpacing * Math.max(0, chars.length - 1);
    let x = (width - totalW) / 2;
    ctx.textAlign = 'left';
    for (const ch of chars) {
      ctx.fillText(ch, x, y);
      x += ctx.measureText(ch).width + letterSpacing;
    }
  } else {
    const x = align === 'center' ? width / 2 : 16;
    ctx.fillText(text, x, y);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Create a clean station floor plaque texture ("A | PICKUP", "B | TRANSFER", "C | UNLOAD").
 */
export function createStationPlaqueTexture(letter, title, accentHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  // Dark navy plaque background with subtle border
  ctx.fillStyle = '#142134';
  ctx.fillRect(0, 0, 640, 160);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 632, 152);

  // Colored letter key badge
  const bx = 26;
  const by = 28;
  const bw = 96;
  const bh = 104;
  ctx.fillStyle = accentHex;
  roundRect(ctx, bx, by, bw, bh, 12);
  ctx.fill();

  // Letter inside badge
  ctx.fillStyle = '#0d1624';
  ctx.font = '800 66px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, bx + bw / 2, by + bh / 2 + 2);

  // Title text
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 46px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, 154, 82);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Create a detailed miniature HMI screen texture for M1's UR controller cabinet.
 */
export function createHmiTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#09111c';
  ctx.fillRect(0, 0, 256, 256);

  // Header bar
  ctx.fillStyle = '#132338';
  ctx.fillRect(10, 10, 236, 36);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 18px monospace';
  ctx.fillText('UR-AMR CTRL', 20, 34);

  // Status blocks
  ctx.fillStyle = '#22d38a';
  ctx.fillRect(18, 62, 14, 14);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 15px monospace';
  ctx.fillText('INTERLOCK OK', 42, 74);

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(18, 92, 14, 14);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('LANE A <-> B', 42, 104);

  // Mini telemetry bars
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 130, 220, 96);
  const heights = [42, 60, 35, 72, 54, 66, 48];
  heights.forEach((h, i) => {
    ctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#22d38a';
    ctx.fillRect(30 + i * 28, 214 - h, 18, h);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
